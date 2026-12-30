// Routes dans la crise : tronçons coupés, temps d'accès des secours, habitants isolés, détours d'un chantier. Réseau de l'IGN, temps de parcours sans trafic.
import { BAT } from './grille.js';

/** Vitesse moyenne (km/h) : 80 % de la limite, au plus 90. */
export const vitesse = (R, e) => Math.max(8, Math.min(90, (R.lim[e] || 50) * (R.lim[e] <= 50 ? 0.65 : 0.85)));

/** Dijkstra depuis plusieurs noeuds. coupe : Uint8Array par arête ou null ; retour : temps pour REJOINDRE le départ. Rend les secondes par noeud. */
export function temps(R, departs, coupe, { retour = false, max = 5400, facteur = null } = {}) {
  const t = new Float32Array(R.nn).fill(Infinity), T = [], pousse = (c, n) => { let i = T.length; T.push(null); while (i) { const p = (i - 1) >> 1; if (T[p][0] <= c) break; T[i] = T[p]; i = p; } T[i] = [c, n]; };
  const tire = () => { const r = T[0], d = T.pop(); if (T.length) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= T.length) break; if (c + 1 < T.length && T[c + 1][0] < T[c][0]) c++; if (T[c][0] >= d[0]) break; T[i] = T[c]; i = c; } T[i] = d; } return r; };
  for (const n of departs) if (n >= 0) { t[n] = 0; pousse(0, n); }
  while (T.length) {
    const [c, n] = tire();
    if (c > t[n]) continue;
    for (let k = R.S0[n]; k < R.S0[n + 1]; k++) {
      const a = R.S[k], e = a >> 1;
      if (coupe && coupe[e]) continue;
      if (!R.ouvert[retour ? a ^ 1 : a]) continue;
      const m = a & 1 ? R.A[e] : R.B[e], v = Math.fround(c + (R.L[e] / (vitesse(R, e) / 3.6)) * (facteur ? facteur[e] || 1 : 1) + 2);
      if (v < t[m] && v <= max) { t[m] = v; pousse(v, m); }
    }
  }
  return t;
}
/** Noeuds du réseau principal : on peut y arriver et en repartir. Les bouts de voie sans issue (parkings, sens uniques mal saisis) n'en font pas partie. */
export function principal(R) {
  const suit = (n0, retour) => { const v = new Uint8Array(R.nn), F = [n0]; v[n0] = 1; while (F.length) { const n = F.pop(); for (let k = R.S0[n]; k < R.S0[n + 1]; k++) { const a = R.S[k], e = a >> 1; if (!R.ouvert[retour ? a ^ 1 : a]) continue; const m = a & 1 ? R.A[e] : R.B[e]; if (!v[m]) { v[m] = 1; F.push(m); } } } return v; };
  let mieux = null, nb = 0;
  for (let essai = 0; essai < 60 && nb < R.nn / 2; essai++) { const n = Math.floor((R.nn * (essai + 0.5)) / 60), a = suit(n, false), r = suit(n, true); let c = 0; for (let i = 0; i < R.nn; i++) c += a[i] &= r[i]; if (c > nb) { nb = c; mieux = a; } }
  return mieux;
}
/** Noeud le plus proche sur le réseau principal (600 m au plus par défaut). */
export function creeProche(R) {
  const P = 200, G = new Map(), bon = principal(R);
  for (let n = 0; n < R.nn; n++) { if (!bon[n]) continue; const c = Math.floor(R.X[n] / P) * 1e5 + Math.floor(R.Y[n] / P); if (!G.has(c)) G.set(c, []); G.get(c).push(n); }
  return (x, y, rmax = 600) => {
    let m = -1, d = rmax;
    const i = Math.floor(x / P), j = Math.floor(y / P);
    for (let r = 0; r <= Math.ceil(rmax / P) && !(m >= 0 && (r - 1) * P > d); r++)
      for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) { if (Math.max(Math.abs(a), Math.abs(b)) !== r) continue; for (const n of G.get((i + a) * 1e5 + j + b) || []) { const q = Math.hypot(R.X[n] - x, R.Y[n] - y); if (q < d) { d = q; m = n; } } }
    return m;
  };
}
/** Tronçons du cadre touchés, du premier coupé au dernier : [{ e, t }]. dit(k) → moment où la case k coupe la route, ou Infinity. Les ponts ne sont pas jugés : leur tablier est au-dessus du calcul. */
export function touches(R, D, dit) {
  const L = [], x1 = D.x0 + D.nx * D.dx, y1 = D.y0 + D.ny * D.dx;
  for (let e = 0; e < R.ne; e++) {
    const a = R.A[e], b = R.B[e];
    if (Math.max(R.X[a], R.X[b]) < D.x0 || Math.min(R.X[a], R.X[b]) > x1 || Math.max(R.Y[a], R.Y[b]) < D.y0 || Math.min(R.Y[a], R.Y[b]) > y1 || R.niv[e] > 0) continue;
    let t = Infinity;
    for (let i = R.D[e]; i < R.D[e + 1] - 1; i++) {
      const l = Math.hypot(R.PX[i + 1] - R.PX[i], R.PY[i + 1] - R.PY[i]), n = Math.max(1, Math.ceil(l / 12));
      for (let s = 0; s < n; s++) { const x = R.PX[i] + ((R.PX[i + 1] - R.PX[i]) * (s + 0.5)) / n, y = R.PY[i] + ((R.PY[i + 1] - R.PY[i]) * (s + 0.5)) / n, u = Math.floor((x - D.x0) / D.dx), v = Math.floor((y - D.y0) / D.dx); if (u >= 0 && v >= 0 && u < D.nx && v < D.ny) t = Math.min(t, dit(v * D.nx + u)); }
    }
    if (t < Infinity) L.push({ e, t });
  }
  return L.sort((a, b) => a.t - b.t);
}
/** Habitants par noeud routier (bâtiments du domaine) ; H.loin : ceux qui n'ont aucune route à moins de 600 m. */
export function habitants(D, proche) {
  const H = new Map(), B = D.bat; H.loin = 0;
  for (let b = 0; b < B.length; b += BAT.n) { if (!(B[b + BAT.pop] > 0)) continue; const n = proche(B[b], B[b + 1]); if (n >= 0) H.set(n, (H.get(n) || 0) + B[b + BAT.pop]); else H.loin += B[b + BAT.pop]; }
  return H;
}
/** Accès avant et après coupure depuis des lieux (casernes, hôpitaux). facteur : vitesses après ; facteur0 : vitesses avant, les mêmes par défaut. Rend les habitants isolés et ceux dont le trajet s'allonge de plus de 5 et 15 min. */
export function acces(R, H, lieux, coupe, { facteur0 = null, ...options } = {}) {
  const t0 = temps(R, lieux, null, { ...options, facteur: facteur0 || options.facteur || null }), t1 = temps(R, lieux, coupe, options), r = { avant: H.loin || 0, isoles: 0, cinq: 0, quinze: 0, total: 0, m0: 0, m1: 0, t0, t1 };
  let vus = 0;
  for (const [n, p] of H) {
    if (t0[n] === Infinity) { r.avant += p; continue; }
    r.total += p;
    if (t1[n] === Infinity) r.isoles += p;
    else { const d = t1[n] - t0[n]; if (d > 900) r.quinze += p; if (d > 300) r.cinq += p; r.m0 += t0[n] * p; r.m1 += t1[n] * p; vus += p; }
  }
  r.m0 /= vus || 1; r.m1 /= vus || 1;
  return r;
}
/** Arcs suivis de a jusqu'à b, d'après les temps t rendus par temps(R, [a], coupe). */
export function remonte(R, t, a, b, coupe, facteur) {
  const arcs = []; let n = b;
  while (n !== a && arcs.length < 20000) {
    let mieux = -1, tm = Infinity;
    for (let k = R.S0[n]; k < R.S0[n + 1]; k++) { const s = R.S[k], e = s >> 1, o = s ^ 1; if ((coupe && coupe[e]) || !R.ouvert[o]) continue; const p = s & 1 ? R.A[e] : R.B[e], v = t[p] + (R.L[e] / (vitesse(R, e) / 3.6)) * (facteur ? facteur[e] || 1 : 1) + 2; if (t[p] < t[n] && v < tm) { tm = v; mieux = s; } }
    if (mieux < 0) break;
    arcs.push(mieux ^ 1); n = mieux & 1 ? R.A[mieux >> 1] : R.B[mieux >> 1];
  }
  return arcs.reverse();
}
/** Plus court trajet entre deux noeuds : { s, m, arcs }. */
export function trajet(R, a, b, coupe, facteur) {
  const t = temps(R, [a], coupe, { max: 14400, facteur });
  if (t[b] === Infinity) return null;
  const arcs = remonte(R, t, a, b, coupe, facteur);
  return { s: t[b], m: arcs.reduce((m, q) => m + R.L[q >> 1], 0), arcs };
}
/** Le détour qu'impose un tronçon coupé à qui le suivait de bout en bout : { m, s, m0, s0, arcs }, ou null sans autre chemin. coupe : tout ce qui est fermé, ce tronçon compris ; avant : les vitesses d'avant, si elles changent. */
export function detour(R, e, coupe, facteur, avant = facteur) {
  const a = R.A[e], b = R.B[e];
  for (const [de, vers, arc] of [[a, b, 2 * e], [b, a, 2 * e + 1]]) { const p = R.ouvert[arc] && trajet(R, de, vers, coupe, facteur); if (!p) continue; const o = trajet(R, de, vers, null, avant); return { ...p, m0: o?.m || 0, s0: o?.s || 0 }; }
  return null;
}
