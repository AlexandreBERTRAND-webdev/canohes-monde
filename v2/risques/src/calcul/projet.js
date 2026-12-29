// À quoi un projet posé sur le terrain est exposé : lecture des cartes et des calculs de l'étude sous son emprise. Fonctions pures, vérifiées par essais/test_projet.mjs.
// Niveaux : 3 fort, 2 moyen, 1 faible, 0 rien repéré. « Rien repéré » ne veut jamais dire « sans risque ».
import { aireKm2 } from './grille.js';
import { statique } from './mer.js';
import { incendie } from './scenario_feu.js';
import { combustible } from './combustibles.js';
import { intensite, SEISMES } from './seisme.js';
import { danger } from './bilan.js';

/** Points de l'emprise, au plus tous les 10 m. Rectangle l × p (m) tourné de cap, ou tracé [[x, y], ...]. */
export function emprise({ x, y, cap = 0, l = 10, p = 10, trace }) {
  const R = [];
  if (trace) {
    for (let i = 0; i < trace.length - 1; i++) { const [a, b] = trace[i], [c, d] = trace[i + 1], n = Math.max(1, Math.ceil(Math.hypot(c - a, d - b) / 10)); for (let s = 0; s <= n; s++) R.push([a + ((c - a) * s) / n, b + ((d - b) * s) / n]); }
    return R;
  }
  const n = Math.max(1, Math.ceil(l / 10)), m = Math.max(1, Math.ceil(p / 10)), C = Math.cos(cap), S = Math.sin(cap);
  for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) { const u = (i / n - 0.5) * l, v = (j / m - 0.5) * p; R.push([x + u * C - v * S, y + u * S + v * C]); }
  return R;
}
export function cases(D, P) {
  const V = new Set();
  for (const [x, y] of P) { const i = Math.floor((x - D.x0) / D.dx), j = Math.floor((y - D.y0) / D.dx); if (i >= 0 && j >= 0 && i < D.nx && j < D.ny) V.add(j * D.nx + i); }
  return [...V];
}
const maxi = (T, K) => K.reduce((m, k) => Math.max(m, T[k]), 0);
/** Parcourt les cases à moins de r mètres de l'emprise : f(case, distance en m). */
function autour(D, K, r, f) {
  const m = Math.ceil(r / D.dx), V = new Map();
  for (const k of K) { const i = k % D.nx, j = (k / D.nx) | 0; for (let b = -m; b <= m; b++) for (let a = -m; a <= m; a++) { const x = i + a, y = j + b, d = Math.hypot(a, b) * D.dx; if (x < 0 || y < 0 || x >= D.nx || y >= D.ny || d > r) continue; const q = y * D.nx + x; if (!(V.get(q) <= d)) V.set(q, d); } }
  for (const [q, d] of V) f(q, d);
}

export function relief(D, K) {
  let bas = Infinity, haut = -Infinity, pente = 0;
  for (const k of K) { bas = Math.min(bas, D.z[k]); haut = Math.max(haut, D.z[k]); const gx = ((D.z[k + 1] ?? D.z[k]) - (D.z[k - 1] ?? D.z[k])) / (2 * D.dx), gy = ((D.z[k + D.nx] ?? D.z[k]) - (D.z[k - D.nx] ?? D.z[k])) / (2 * D.dx); pente = Math.max(pente, Math.hypot(gx, gy)); }
  return { bas, haut, pente, eau: K.some(k => D.mer[k]) };
}
/** Classe de hauteur d'eau de l'État (0 à 4) sous le projet, par scénario ; couvert : une carte existe à moins de 2 km. */
export function officiel(D, K, noms) {
  const r = {}; let crue = false, mer = false;
  for (const n of noms) { r[n] = maxi(D['t' + n], K); if (n[1] === '1' ? crue : mer) continue; const T = D['t' + n], i0 = K[0] % D.nx, j0 = (K[0] / D.nx) | 0, m = Math.round(2000 / D.dx); let vu = false; for (let j = Math.max(0, j0 - m); j < Math.min(D.ny, j0 + m) && !vu; j++) for (let i = Math.max(0, i0 - m); i < Math.min(D.nx, i0 + m); i++) if (T[j * D.nx + i]) { vu = true; break; } if (n[1] === '1') crue ||= vu; else mer ||= vu; }
  return { classes: r, crue, mer };
}
export const NIVEAUX_MER = [1.3, 2, 2.4, 2.8];
/** Hauteur d'eau sous le projet pour chaque niveau de la mer, et distance au rivage (m). null si le cadre ne touche pas la mer. */
export function mer(D, K) {
  let d = Infinity;
  const i0 = K[0] % D.nx, j0 = (K[0] / D.nx) | 0;
  for (let k = 0; k < D.mer.length; k++) if (D.mer[k]) d = Math.min(d, Math.hypot((k % D.nx) - i0, ((k / D.nx) | 0) - j0) * D.dx);
  if (d === Infinity) return null;
  return { distance: d, h: NIVEAUX_MER.map(s => maxi(statique(D, s).h, K)) };
}
/** Cours d'eau le plus gênant à moins de 1,5 km : distance, hauteur du projet au-dessus, bassin (km²). */
export function riviere(D, K) {
  const bas = Math.min(...K.map(k => D.z[k])); let r = null;
  autour(D, K.length > 60 ? K.filter((_, i) => i % Math.ceil(K.length / 60) === 0) : K, 1500, (q, d) => { const S = aireKm2(D.aire[q]); if (S < 1) return; const au = bas - D.z[q], note = d / 100 + Math.max(0, au) * 1.5 - Math.log2(S) * 0.6; if (!r || note < r.note) r = { note, distance: d, au, km2: S }; });
  return r;
}
/** Part de bois, landes et garrigues (BD Forêt) à moins de 50 m et de 200 m, et ce qui brûle en général à moins de 50 m. */
export function vegetation(D, index, K) {
  let n50 = 0, b50 = 0, n200 = 0, b200 = 0, s50 = 0;
  autour(D, K, 200, (q, d) => { const g = D.veg[q], bois = g > 0 && g < 100 && !['LA6', 'FP'].includes(index.vegetation[g][0]); n200++; b200 += bois; if (d <= 50) { n50++; b50 += bois; const c = g >= 100 ? combustible(null, D.z[q], g - 100) : g ? combustible(index.vegetation[g][0], D.z[q]) : null; s50 += !!c?.severe && D.bati[q] < 45; } });
  return { bois50: b50 / (n50 || 1), bois200: b200 / (n200 || 1), brule50: s50 / (n50 || 1) };
}
/** Feux partis au vent du projet, tramontane puis marinade : atteignent-ils ses abords (100 m) en quatre heures ? Rend le pire des deux vents. */
export function feu(D, index, K, { vent = 40, duree = 4 * 3600, vents = [320, 110] } = {}) {
  const c = K[K.length >> 1], ci = c % D.nx, cj = (c / D.nx) | 0, R = [];
  const nature = k => { const g = D.veg[k]; return !D.mer[k] && g > 0 && g < 100 && D.bati[k] < 20; };
  for (const vient of vents) {
    const a = (vient * Math.PI) / 180; let dep = -1, loin = 0;
    for (const d of [1500, 1200, 900, 600, 400]) { const i = Math.round(ci + (Math.sin(a) * d) / D.dx), j = Math.round(cj + (Math.cos(a) * d) / D.dx); for (let r = 0; r <= 6 && dep < 0; r++) for (let v = -r; v <= r && dep < 0; v++) for (let u = -r; u <= r; u++) { const x = i + u, y = j + v; if (Math.max(Math.abs(u), Math.abs(v)) === r && x > 0 && y > 0 && x < D.nx && y < D.ny && nature(y * D.nx + x)) { dep = y * D.nx + x; loin = Math.hypot(x - ci, y - cj) * D.dx; break; } } if (dep >= 0) break; }
    if (dep < 0) continue;
    const f = { vient, distance: loin, depart: [D.x0 + ((dep % D.nx) + 0.5) * D.dx, D.y0 + (((dep / D.nx) | 0) + 0.5) * D.dx], atteint: 0, L: 0, I: 0 };
    for (const jeu of ['principal', 'severe']) { const S = incendie(D, index, { departs: [dep], duree, tranches: [{ t: 0, vent, vient, secheresse: 'sec', jeu }] }); let oui = false; autour(D, K, 100, q => { if (S.t[q] <= duree) { oui = true; f.L = Math.max(f.L, S.L[q]); f.I = Math.max(f.I, S.I[q]); } }); f.atteint += oui; }
    R.push(f);
  }
  return R.sort((p, q) => q.atteint - p.atteint || q.I - p.I)[0] || null;
}
export const seismes = (x, y) => Object.fromEntries(Object.entries(SEISMES).map(([n, s]) => [n, intensite(s.mw, Math.hypot(Math.hypot(x - s.x, y - s.y) / 1000, s.prof))]));

/** Les niveaux affichés. R : { relief, officiel, mer, riviere, vegetation, feu, seisme, crue: {h, dv} | null, acces } ; les parties absentes ne comptent pas encore. */
export function niveaux(R) {
  const n = {}, O = R.officiel.classes, r = R.riviere;
  const carte = O['01_01FOR'] || O['01_02MOY'] >= 3 ? 3 : O['01_02MOY'] ? 2 : O['01_04FAI'] ? 1 : 0, calcul = !R.crue ? 0 : R.crue.h > 1 || danger(R.crue.h, R.crue.dv) >= 3 ? 3 : R.crue.h > 0.1 ? 2 : 0;
  const pres = !r ? 0 : r.distance <= 100 && r.au < 3 ? 2 : r.distance <= 500 && r.au < 5 ? 1 : 0;
  n.crue = Math.max(carte, calcul, pres);
  const h = R.mer?.h;
  n.mer = O['03_01FOR'] || (h && (h[0] > 0.1 || h[1] >= 1)) ? 3 : O['03_02MOY'] || (h && h[1] > 0.1) ? 2 : O['03_03MCC'] || O['03_04FAI'] || (h && h[3] > 0.1) ? 1 : 0;
  n.tsunami = R.mer && R.relief.bas < 5 ? (R.mer.distance <= 200 ? 2 : R.mer.distance <= 500 ? 1 : 0) : 0;
  const V = R.vegetation, f = R.feu;
  n.incendie = f?.atteint === 2 && V.brule50 > 0.25 && V.bois200 > 0.1 ? 3 : f?.atteint || V.bois50 > 0.1 ? 2 : V.bois200 > 0 ? 1 : 0;
  n.seisme = R.seisme['1428'] >= 7 ? 2 : 1;
  if (R.acces) n.route = R.acces.coupe || R.acces.hopital === null || R.acces.pompiers === null ? 3 : R.acces.hopital > 1800 || R.acces.pompiers > 900 ? 2 : R.acces.hopital > 1200 ? 1 : 0;
  const p = R.acces?.pendant; // la crue allonge le trajet sans le couper
  if (p && R.acces.hopital !== null && p.hopital !== null) n.route = Math.max(n.route, p.hopital > 1800 && p.hopital > R.acces.hopital + 300 ? 2 : p.hopital > R.acces.hopital + 300 ? 1 : 0);
  return n;
}
