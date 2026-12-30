// Données préparées (prepare/secours.py, accueil.py, routes.py, isochrones.mjs) : lecture, et réseau du jeu complété (vitesse moyenne, capacité, routes voisines hors du 66).
// Hors de src/calcul : l'empreinte des crues calculées d'avance n'en dépend pas.
import { ouvre } from './calcul/grille.js';
import { vitesse } from './calcul/reseau.js';

/** Secondes perdues à un carrefour en agglomération, calées le 30/12/2026 sur 122 trajets du service d'itinéraire de l'IGN et contrôlées sur 127 autres (essais/controle_routes.mjs). Hors agglomération : rien, la vitesse moyenne le compte déjà. */
const CARREFOUR = 6.5;
const deplie = v => (v & 1 ? -(v + 1) / 2 : v / 2);
/** Entiers rangés par paquet.plans : trois plans d'octets, signe replié. */
export const entiers = (c, nom) => { const [a, b, d] = [0, 1, 2].map(p => c.tab(nom + p)), v = new Int32Array(a.length); for (let i = 0; i < v.length; i++) v[i] = deplie(a[i] | (b[i] << 8) | (d[i] << 16)); return v; };
export const cumule = v => { for (let i = 1; i < v.length; i++) v[i] += v[i - 1]; return v; };

/** Même calcul dans prepare/routes.py. */
export function signature(R) {
  let h = 0x811c9dc5; const mange = v => (h = Math.imul(h ^ v, 16777619) >>> 0);
  for (let i = 0; i < R.nn; i += 101) { mange(Math.round(R.X[i] * 10)); mange(Math.round(R.Y[i] * 10)); }
  for (let e = 0; e < R.ne; e += 101) mange(R.A[e]);
  return h;
}
/** Refuse des données faites pour un autre réseau : mieux vaut une erreur qu'un délai faux. */
function verifie(R, e, fichier) { if (e.nn !== R.nn || e.ne !== R.ne || e.signature !== signature(R)) throw new Error(`${fichier} ne va pas avec ce réseau : relancer v2/risques/prepare/lot3.sh`); }

/**
 * Réseau complété. R : reseau.bin (prepareReseau) ; tampon : routes.bin. Rend un réseau neuf que lisent routes.temps, routes.trajet et routes.creeProche :
 * les noeuds et tronçons du jeu gardent leur numéro (moins de nn0, moins de ne0), les voisins viennent après.
 * vmoy (km/h) ; secondes[e] : temps de parcours, carrefours compris ; facteur : à donner à routes.temps et à routes.trajet pour rouler à ces temps-là ; classe[e] → classes[] { nom, cap, voies, evac } : véhicules par heure et par sens ;
 * origine[e] : 0 IGN, 1 OpenStreetMap, 2 raccord à la frontière. voisins : false pour rester dans le département.
 */
export async function completeReseau(R, tampon, { voisins = true } = {}) {
  const c = await ouvre(tampon), T = c.e; verifie(R, T, 'routes.bin');
  const nv = voisins ? T.nvn : 0, mv = voisins ? T.nve : 0, nn = R.nn + nv, ne = R.ne + mv, suite = (A, n, B, f = v => v) => { const r = new A.constructor(n); r.set(A); for (let i = 0; i < n - A.length; i++) r[A.length + i] = f(B[i], i); return r; };
  const col = n => c.tab(n), Q = { nn, ne, nn0: R.nn, ne0: R.ne, classes: T.classes, statuts: T.statuts, sources: T.sources };
  Q.X = suite(R.X, nn, cumule(entiers(c, 'vx'))); Q.Y = suite(R.Y, nn, cumule(entiers(c, 'vy')));
  Q.A = suite(R.A, ne, cumule(entiers(c, 'va'))); Q.B = suite(R.B, ne, cumule(entiers(c, 'vb'))); Q.L = suite(R.L, ne, entiers(c, 'vl'), v => Math.max(1, v));
  for (const [k, n] of [['lim', 'vlim'], ['imp', 'vimp'], ['nat', 'vnat'], ['sens', 'vsens'], ['niv', 'vniv']]) Q[k] = suite(R[k], ne, col(n));
  Q.vmoy = suite(col('vm'), ne, col('vvm')); Q.classe = suite(col('cap'), ne, col('vcap')); Q.origine = suite(new Uint8Array(R.ne), ne, col('vor'));
  Q.ref = e => (e < R.ne ? R.nums[R.num[e]] : T.refs[c.tab('vref')[e - R.ne]]) || '';
  // tracés
  const np = col('vnp'), px = entiers(c, 'vpx'), py = entiers(c, 'vpy'); let plus = 0; for (let i = 0; i < mv; i++) plus += np[i] + 2;
  Q.D = suite(R.D, ne + 1, np); Q.PX = new Float64Array(R.PX.length + plus); Q.PX.set(R.PX); Q.PY = new Float64Array(Q.PX.length); Q.PY.set(R.PY);
  for (let i = 0, q = 0, k = R.PX.length; i < mv; i++) {
    const e = R.ne + i; let x = Math.round(Q.X[Q.A[e]]), y = Math.round(Q.Y[Q.A[e]]);
    Q.PX[k] = Q.X[Q.A[e]]; Q.PY[k++] = Q.Y[Q.A[e]];
    for (let j = 0; j < np[i]; j++, q++) { x += px[q]; y += py[q]; Q.PX[k] = x; Q.PY[k++] = y; }
    Q.PX[k] = Q.X[Q.B[e]]; Q.PY[k++] = Q.Y[Q.B[e]]; Q.D[e + 1] = k;
  }
  // arcs
  Q.ouvert = new Uint8Array(2 * ne); Q.S0 = new Uint32Array(nn + 1); Q.S = new Uint32Array(2 * ne); Q.facteur = new Float32Array(ne);
  for (let e = 0; e < ne; e++) { Q.ouvert[2 * e] = Q.sens[e] >= 1 ? 1 : 0; Q.ouvert[2 * e + 1] = Q.sens[e] <= 1 ? 1 : 0; Q.S0[Q.A[e] + 1]++; Q.S0[Q.B[e] + 1]++; }
  for (let i = 0; i < nn; i++) Q.S0[i + 1] += Q.S0[i];
  const k = Q.S0.slice(); for (let e = 0; e < ne; e++) { Q.S[k[Q.A[e]]++] = 2 * e; Q.S[k[Q.B[e]]++] = 2 * e + 1; }
  // carrefour : au moins trois routes ; la moitié de l'attente pour chaque tronçon qui y mène. routes.temps ajoute 2 s par tronçon, déjà comprises ici
  Q.secondes = new Float32Array(ne); const croise = n => (Q.S0[n + 1] - Q.S0[n] > 2 ? 0.5 : 0);
  for (let e = 0; e < ne; e++) {
    const ville = e < R.ne ? R.drap[e] & 1 : Q.lim[e] <= 50 && Q.origine[e] < 2;
    Q.secondes[e] = Q.L[e] / (Q.vmoy[e] / 3.6) + (ville ? CARREFOUR * (croise(Q.A[e]) + croise(Q.B[e])) : 0);
    Q.facteur[e] = Math.max(1e-3, (Q.secondes[e] - 2) / (Q.L[e] / (vitesse(Q, e) / 3.6)));
  }
  return Q;
}
/** Véhicules par heure qu'un sens du tronçon peut laisser passer pendant une évacuation : [prudent, large]. */
export const debitEvacuation = (Q, e) => Q.classes[Q.classe[e]].evac;

/** Habitants par noeud du réseau : [{ n (noeud), c (rang de la commune), h }], et loin[c] : habitants à plus de 600 m d'une route. */
export async function lisPopulation(R, tampon) {
  const c = await ouvre(tampon); verifie(R, c.e, 'population.bin');
  const n = cumule(entiers(c, 'n')), q = c.tab('c'), h = entiers(c, 'h');
  return { liste: Array.from(n, (v, i) => ({ n: v, c: q[i], h: h[i] / 20 })), loin: c.e.loin, total: c.e.total, statut: c.e.statut, source: c.e.source };
}
/** Zones atteintes depuis les centres de secours : minutes(x, y) (null : plus de 20 min, ou aucune route à moins de 300 m) ; contours[10 | 15 | 20] : anneaux [x, y, x, y...] à remplir en pair-impair ; noeuds : la rue de chaque centre, dans l'ordre de secours.json. */
export async function lisIsochrones(tampon) {
  const c = await ouvre(tampon), { e } = c, m = c.tab('min'), contours = {};
  for (const s of e.seuils) { const n = c.tab('n' + s), x = entiers(c, 'x' + s), y = entiers(c, 'y' + s), L = []; let k = 0; for (const t of n) { const A = new Float64Array(2 * t); let a = 0, b = 0; for (let i = 0; i < t; i++, k++) { a += x[k]; b += y[k]; A[2 * i] = e.x0 + a * e.pas; A[2 * i + 1] = e.y0 + b * e.pas; } L.push(A); } contours[s] = L; }
  return { ...e, grille: m, contours, minutes: (x, y) => { const i = Math.floor((x - e.x0) / e.pas), j = Math.floor((y - e.y0) / e.pas), v = i < 0 || j < 0 || i >= e.nx || j >= e.ny ? 255 : m[j * e.nx + i]; return v === 255 ? null : v / 4; } };
}
/** Un fichier JSON de donnees/, lu une seule fois ; une lecture ratée pourra être refaite. */
const lus = new Map();
export const preparees = nom => { if (!lus.has(nom)) lus.set(nom, fetch('risques/donnees/' + nom).then(r => { if (!r.ok) throw new Error(nom + ' : ' + r.status); return r.json(); }).catch(e => { lus.delete(nom); throw e; })); return lus.get(nom); };
