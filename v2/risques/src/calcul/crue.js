// Prépare une crue sur un domaine : débits de pointe le long du réseau de cours d'eau, hydrogramme, lit creusé, rugosité.
import { DI, DJ, aireKm2 } from './grille.js';

/** Coefficient de Manning par couverture du sol (valeurs et sources : etude/methode-inondation.md). */
export function manning(D, lit = 0.067) {
  const n = new Float32Array(D.nx * D.ny);
  const C = [0.05, 0.03, 0.03, 0.03, 0.1, 0.07, 0.04, 0.045, 0.06, 0.06]; // rangs de 100 + couverture (prepare/sol.py)
  for (let k = 0; k < n.length; k++) {
    const v = D.veg[k],
      b = D.bati[k] / 100;
    n[k] = v >= 100 ? C[v - 100] : v ? 0.1 : 0.05;
    // tissu bâti : les murs freinent l'eau bien plus que le goudron
    if (b > 0.15) n[k] = Math.max(n[k], 0.03 + 0.12 * b);
    if (D.aire[k] && aireKm2(D.aire[k]) > 20) n[k] = lit;
  }
  return n;
}

/**
 * Débits de pointe : chaque cours d'eau reçoit le débit que la loi donne pour sa surface drainée. À un confluent, le plus grand garde le sien et les autres se partagent le reste :
 * les pointes n'arrivent pas toutes ensemble. Rend { Q (m³/s par case), apport (ce qui entre dans chaque case), ordre (amont vers aval) }.
 * loi(aire km², x, y) → m³/s ; seuil : surface drainée la plus petite suivie, km².
 */
export function debits(D, loi, seuil = 1, actif = () => true) {
  const { nx, ny, dir, aire, mer } = D,
    N = nx * ny,
    R = [];
  for (let k = 0; k < N; k++) if (aire[k] && !mer[k] && aireKm2(aire[k]) >= seuil) R.push(k);
  R.sort((a, b) => aire[b] - aire[a]);
  const reseau = new Uint8Array(N);
  for (const k of R) reseau[k] = 1;
  const aval = k => {
    const d = dir[k];
    if (d > 7) return -1;
    const i = (k % nx) + DI[d],
      j = ((k / nx) | 0) + DJ[d];
    return i < 0 || j < 0 || i >= nx || j >= ny ? -1 : j * nx + i;
  };
  // tri amont → aval exact (l'aire est codée sur un octet : plusieurs cases de suite ont la même)
  const amont = new Map(),
    degre = new Map();
  for (const k of R) {
    const m = aval(k);
    if (m >= 0 && reseau[m]) {
      if (!amont.has(m)) amont.set(m, []);
      amont.get(m).push(k);
    }
  }
  for (const k of R) degre.set(k, amont.get(k)?.length || 0);
  const ordre = [],
    pile = R.filter(k => !degre.get(k));
  while (pile.length) {
    const k = pile.pop();
    ordre.push(k);
    const m = aval(k);
    if (m >= 0 && reseau[m]) {
      degre.set(m, degre.get(m) - 1);
      if (!degre.get(m)) pile.push(m);
    }
  }
  const Q = new Float32Array(N),
    apport = new Float32Array(N),
    q0 = new Float32Array(N);
  for (const k of ordre) q0[k] = actif(aireKm2(aire[k])) ? loi(aireKm2(aire[k]), D.x0 + ((k % nx) + 0.5) * D.dx, D.y0 + (((k / nx) | 0) + 0.5) * D.dx) : 0;
  const fait = new Uint8Array(N);
  for (let q = ordre.length - 1; q >= 0; q--) {
    const k = ordre[q];
    if (!fait[k]) Q[k] = q0[k];
    const U = (amont.get(k) || []).sort((a, b) => q0[b] - q0[a]);
    if (!U.length) {
      apport[k] = Q[k];
      continue;
    }
    let reste = Q[k];
    U.forEach((u, r) => {
      const somme = U.slice(r).reduce((s, v) => s + q0[v], 0);
      Q[u] = Math.min(q0[u], r ? (reste * q0[u]) / (somme || 1) : reste);
      reste -= Q[u];
      fait[u] = 1;
    });
    apport[k] = Math.max(0, reste);
  }
  return { Q, apport, ordre, aval };
}

/** Hydrogramme de crue : montée en tp secondes, décrue plus lente. 1 à la pointe. */
export const hydrogramme = (t, tp, forme = 4) => (t <= 0 ? 0 : t < tp ? (Math.max(1e-6, t / tp) * Math.exp(1 - t / tp)) ** forme : ((t / tp) * Math.exp(1 - t / tp)) ** (forme / 3));

/**
 * Lit : le relief laser s'arrête à la surface de l'eau et une case de 25 m noie un ruisseau. On rend au lit sa capacité à plein bord (Qb, par défaut une crue de deux ans),
 * et on enlève les barrages que laissent ponts, buses et végétation : l'eau trouve toujours un passage dans la case suivante du cours d'eau.
 */
export function creuse(D, res, plein) {
  const { nx, dx } = D,
    z = Float32Array.from(D.z),
    est = new Float32Array(z.length),
    nord = new Float32Array(z.length);
  const { ordre, aval } = res;
  // Fond qui descend toujours : ni un pont (bosse) ni une gravière (trou) ne doit commander. Régression monotone par la médiane, rivière par rivière, la plus grande d'abord.
  const fond = new Map(),
    amont = new Map();
  for (const k of ordre) {
    const m = aval(k);
    if (m >= 0) amont.set(m, [...(amont.get(m) || []), k]);
  }
  const reseau = new Set(ordre),
    departs = ordre.filter(k => !reseau.has(aval(k))).map(k => [k, -1e9]);
  while (departs.length) {
    // de l'aval vers l'amont, en suivant la plus grande branche
    let [k, bas] = departs.pop();
    const L = [];
    while (k !== undefined) {
      L.push(k);
      const U = (amont.get(k) || []).sort((a, b) => res.Q[b] - res.Q[a] || D.aire[b] - D.aire[a]);
      for (const u of U.slice(1)) departs.push([u, k]);
      k = U[0];
    }
    const B = []; // blocs { valeurs triées, médiane } ; l'altitude croît vers l'amont
    for (const c of L) {
      let b = { v: [z[c]], m: z[c], n: 1 };
      while (B.length && B.at(-1).m > b.m) {
        const a = B.pop(),
          v = a.v.concat(b.v).sort((x, y) => x - y);
        b = { v, m: v[(v.length - 1) >> 1], n: a.n + b.n };
      }
      B.push(b);
    }
    let q = 0;
    const plancher = bas >= 0 ? fond.get(bas) : -1e9;
    for (const b of B) for (let i = 0; i < b.n; i++, q++) fond.set(L[q], Math.max(b.m, plancher) + q * 1e-4);
  }
  for (const k of ordre) {
    // pente lue 500 m plus bas
    let m = k,
      l = 0;
    while (l < 500) {
      const s = aval(m);
      if (s < 0 || !fond.has(s)) break;
      l += s - m === 1 || m - s === 1 || Math.abs(s - m) === nx ? dx : dx * 1.414;
      m = s;
    }
    const pente = Math.max(5e-4, l ? (fond.get(k) - fond.get(m)) / l : 1e-3),
      Qb = plein(k),
      p = Math.min(4, ((Qb * 0.035) / (dx * Math.sqrt(pente))) ** 0.6);
    z[k] = fond.get(k) - p; // remonte aussi un trou isolé
  }
  // le calcul ne connaît que quatre voisins : un pas en diagonale emprunte la plus basse des deux cases de côté
  for (const k of ordre) {
    const m = aval(k);
    if (m < 0) continue;
    const di = (m % nx) - (k % nx),
      dj = ((m / nx) | 0) - ((k / nx) | 0);
    if (di && dj) {
      const a = k + di,
        b = k + dj * nx,
        c = z[a] < z[b] ? a : b;
      z[c] = Math.min(z[c], Math.max(z[k], z[m]));
    }
  }
  // seuils (digues, remblais), sauf dans le lit
  for (let k = 0; k < z.length; k++) {
    est[k] = D.est[k] ? Math.max(D.z[k], D.z[k + 1] ?? -1e9) + D.est[k] / 10 : -1e9;
    nord[k] = D.nord[k] ? Math.max(D.z[k], D.z[k + nx] ?? -1e9) + D.nord[k] / 10 : -1e9;
  }
  for (const k of ordre) {
    const m = aval(k);
    for (const a of [k, m])
      if (a >= 0) {
        est[a] = nord[a] = -1e9;
        if (a % nx) est[a - 1] = -1e9;
        if (a >= nx) nord[a - nx] = -1e9;
      }
  }
  return { z, est, nord };
}
