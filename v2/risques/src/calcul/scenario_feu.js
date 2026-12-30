// Scénario d'incendie : de la carte (relief, végétation, bâti) au front de feu.
import { prepare, comportement, front } from './feu.js';
import { combustible, vent as abriForet, SECHERESSES } from './combustibles.js';

/** Vent local : le vent donné est celui de la plaine ; il est plus fort sur les crêtes et plus faible dans les creux. Indice de position (Ryan 1977 ; Liston et Elder 2006) : au plus 30 % en plus ou en moins. */
export function expose(D, versX, versY) {
  const { nx, ny, z } = D,
    P = new Float32Array(nx * ny),
    r = Math.round(300 / D.dx);
  const lu = (i, j) => z[Math.min(ny - 1, Math.max(0, j)) * nx + Math.min(nx - 1, Math.max(0, i))];
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const k = j * nx + i,
        a = Math.round(versX * r),
        b = Math.round(versY * r),
        haut = z[k] - (lu(i - a, j - b) + lu(i + a, j + b) + lu(i - b, j + a) + lu(i + b, j - a)) / 4,
        pente = (z[k] - lu(i - a, j - b)) / 300; // montée face au vent
      P[k] = 1 + Math.max(-0.3, Math.min(0.3, haut / 150)) * 0.7 + Math.max(-0.3, Math.min(0.3, pente)) * 0.3;
    }
  return P;
}

/**
 * o : { vent (km/h à 10 m), vient (degrés, d'où vient le vent), secheresse (clé de SECHERESSES) ou humidites, jeu 'principal'|'severe', brandons, coupe : Uint8Array, cases qui ne brûlent pas et que le feu ne saute pas (ligne d'arrêt supposée tenue) }
 * Rend les grilles v, ux, uy, e, I, L, type utilisées par le front.
 */
export function terrain(D, index, o) {
  const { nx, ny, dx, z } = D,
    N = nx * ny,
    f = () => new Float32Array(N),
    G = { nx, ny, dx, v: f(), ux: f(), uy: f(), e: f(), I: f(), L: f(), type: new Uint8Array(N) },
    H = o.humidites || SECHERESSES[o.secheresse || 'sec'],
    a = ((o.vient + 180) * Math.PI) / 180,
    vx = Math.sin(a),
    vy = Math.cos(a),
    W = o.vent / 3.6,
    P = o.reliefVent === false ? null : expose(D, vx, vy),
    memo = new Map(),
    r = {};
  const pret = nom => memo.get(nom) || memo.set(nom, prepare(nom, H)).get(nom);
  for (let k = 0; k < N; k++) {
    if (D.mer[k] || D.bati[k] > 45 || o.coupe?.[k]) continue;
    const g = D.veg[k],
      c = g >= 100 ? combustible(null, z[k], g - 100) : g ? combustible(index.vegetation[g][0], z[k]) : null;
    if (!c) continue;
    let nom = c[o.jeu || 'principal'];
    if (!nom) continue;
    if (o.debrousse && o.debrousse[k]) nom = c.couvert ? 'TL3' : 'GR1';
    const i = k % nx,
      j = (k / nx) | 0,
      gx = (z[j * nx + Math.min(nx - 1, i + 1)] - z[j * nx + Math.max(0, i - 1)]) / (2 * dx),
      gy = (z[Math.min(ny - 1, j + 1) * nx + i] - z[Math.max(0, j - 1) * nx + i]) / (2 * dx);
    if (gx * gx + gy * gy > 9) continue;
    comportement(pret(nom), W * (P ? P[k] : 1), vx, vy, gx, gy, abriForet(c), o.debrousse?.[k] ? null : c.cime && { ...c.cime, humidite: H.cime || 100 }, H.mort1, r);
    if (r.v < 0.0005) continue; // moins de 2 m à l'heure : le feu s'éteint
    // les maisons et les routes hachent le combustible
    G.v[k] = r.v * (1 - D.bati[k] / 60);
    if (!(G.v[k] > 0)) { G.v[k] = 0; continue; }
    G.ux[k] = r.x;
    G.uy[k] = r.y;
    G.e[k] = r.e;
    G.I[k] = r.I;
    G.L[k] = r.L;
    G.type[k] = r.type;
  }
  return G;
}

/** Portée des sautes de feu retenue, en m par km/h de vent (40 km/h : 200 m). Hypothèse de l'outil : la distance maximale théorique (Albini 1979) est cinq à dix fois plus longue. */
export const SAUT = 5;

/** Le feu entier : tranches = [{ t (s, début), ...réglages de terrain }], une par changement de vent, de sécheresse ou de ligne d'arrêt. departs : cases. sansFeu : rangs des départs autour desquels rien ne brûle. */
export function incendie(D, index, { departs, tranches, duree, saut = 0 }) {
  let t = null,
    I = new Float32Array(D.nx * D.ny),
    L = new Float32Array(I.length),
    type = new Uint8Array(I.length),
    sansFeu = [];
  tranches.forEach((T, q) => {
    const G = terrain(D, index, T),
      fin = Math.min(duree, tranches[q + 1]?.t ?? duree),
      // au départ, la case choisie peut être une route ou un toit : on prend la végétation la plus proche
      dep = q ? [] : departs.map((k, i) => { const m = proche(G, k); if (m < 0) sansFeu.push(i); return m; }).filter(k => k >= 0);
    const r = front({ ...G, mur: T.coupe, departs: dep, avant: t, t0: T.t, tmax: fin, saut: Math.max(1, Math.round((saut || SAUT * T.vent) / D.dx)), seuilSaut: 2500 }).t;
    for (let k = 0; k < r.length; k++)
      if (r[k] < Infinity && !(t && t[k] < Infinity)) {
        // sur les flancs et à l'arrière l'intensité est plus faible : elle suit la vitesse dans la direction de parcours
        I[k] = G.I[k];
        L[k] = G.L[k];
        type[k] = G.type[k];
      }
    t = r;
  });
  return { t, I, L, type, sansFeu };
}
/** Distance, en cases, où un départ cherche de quoi brûler : 11 cases de 25 m. */
export const PRES = 11;
function proche(G, k) {
  const i = k % G.nx, j = (k / G.nx) | 0;
  for (let r = 0; r <= PRES; r++) for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) if (Math.max(Math.abs(a), Math.abs(b)) === r && i + a >= 0 && i + a < G.nx && j + b >= 0 && j + b < G.ny) { const m = k + b * G.nx + a; if (G.v[m] > 0.002) return m; }
  return -1;
}
