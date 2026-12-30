// Les routes coupées d'un résultat : combien, lesquelles, et ce qu'elles isolent. X : { R (réseau préparé), proche(x, y, rmax) → noeud, noeuds(types) → noeuds des établissements }.
import * as routes from './reseau.js';

/** Tracés à dessiner : arêtes → tableaux de points Lambert-93, écarts au premier point. */
export const traces = (R, L) => L.map(e => { const p = new Float32Array((R.D[e + 1] - R.D[e]) * 2), a = R.PX[R.D[e]], b = R.PY[R.D[e]]; for (let i = 0; i < p.length / 2; i++) { p[2 * i] = R.PX[R.D[e] + i] - a; p[2 * i + 1] = R.PY[R.D[e] + i] - b; } return { e, x: a, y: b, p, l: R.L[e], nom: R.noms[R.nom[e]] || R.nums[R.num[e]] || '', imp: R.imp[e] }; });
/** T : tronçons coupés [{ e, t }], du premier au dernier. */
export function coupees({ R, proche, noeuds }, D, T) {
  const L = T.map(q => q.e), coupe = new Uint8Array(R.ne);
  for (const e of L) coupe[e] = 1;
  const H = routes.habitants(D, proche), s = routes.acces(R, H, noeuds(['pompiers']), coupe), h = routes.acces(R, H, noeuds(['hopital']), coupe);
  const net = q => ({ avant: q.avant, isoles: q.isoles, cinq: q.cinq, quinze: q.quinze, total: q.total, m0: q.m0, m1: q.m1 });
  return { troncons: L.length, km: L.reduce((a, e) => a + R.L[e], 0) / 1000, principales: [...new Set(L.filter(e => R.imp[e] <= 3).map(e => R.nums[R.num[e]] || R.noms[R.nom[e]]).filter(Boolean))].slice(0, 12), traces: traces(R, L).map((q, i) => ({ ...q, t: T[i].t })), secours: net(s), hopital: net(h) };
}
