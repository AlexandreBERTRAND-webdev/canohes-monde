// L'arrivée des secours : quel centre, par quelles routes, en combien de temps, et ce que les routes coupées y changent.
// Calcul pur, sans écran ni réseau : le travailleur l'appelle, essais/test_secours.mjs aussi.
//
// Ce que le calcul suppose :
// - appel, puis mise en route, puis route à la vitesse moyenne de l'IGN, sans bouchon ;
// - une route coupée le reste ; un véhicule qui y est déjà engagé en sort ;
// - un équipage ne connaît que les routes déjà coupées. S'il en trouve une nouvelle devant lui, il repart de là où il est ;
// - il va au plus près quand le point demandé n'a plus de route.
import { temps, remonte, principal } from './reseau.js';

/** Traitement de l'appel, en secondes : moyenne du SDIS 66, données 2023. */
export const APPEL = 180;
/** Marge sur le temps de route : l'écart entre les calculateurs officiels. */
export const MARGE = 0.2;
/** Un véhicule que le feu arrête à moins de cette distance du point demandé est arrivé : il est devant le feu. */
const CONTACT = 1000;
/** Au plus près : jusqu'où un arrêt compte encore comme une arrivée. Le feu se combat à son bord, qui s'éloigne du départ. */
const PRES = { feu: 10000, autre: 2000 };

/** Réseau complété (preparees.js), centres [{ nom, x, y }] et la rue de chacun. */
export function prepareSecours(Q, centres, noeuds) {
  const rue = principal(Q);
  for (let e = 0; e < Q.ne; e++) if (Q.nat[e] === 2 || Q.nat[e] === 3) rue[Q.A[e]] = rue[Q.B[e]] = 0; // on ne s'arrête ni sur une autoroute ni sur une bretelle
  return { Q, rue, centres: centres.map((c, k) => ({ nom: c.nom, x: c.x, y: c.y, n: noeuds[k] })) };
}
/** La rue la plus proche d'un point, à moins de rmax mètres, ou -1. t : seulement parmi les noeuds atteints. */
function rueProche({ Q, rue }, x, y, rmax, t = null) {
  let n = -1, d = rmax;
  for (let i = 0; i < Q.nn; i++) { if (!rue[i] || (t && t[i] === Infinity)) continue; const q = Math.hypot(Q.X[i] - x, Q.Y[i] - y); if (q < d) { d = q; n = i; } }
  return n;
}
const bout = (Q, arc) => (arc & 1 ? Q.A[arc >> 1] : Q.B[arc >> 1]);

/** Le parcours d'un véhicule parti du noeud n à l'heure t. K : coupures triées [{ e, t }] ; devant : coupures du feu près du point, qu'on ne contourne pas (tronçon → heure). */
function parcours(N, n, t, but, P, K, devant) {
  const { Q } = N, coupe = new Uint8Array(Q.ne), arcs = [], heures = [t], refaits = []; let k = 0;
  const ferme = () => { const L = new Set(); for (; k < K.length && K[k].t <= t; k++) { coupe[K[k].e] = 1; L.add(K[k].e); } return L; };
  const rend = fin => { const der = arcs.length ? bout(Q, arcs.at(-1)) : n; return { arcs, heures, refaits, fin, reste: Math.hypot(Q.X[der] - P.x, Q.Y[der] - P.y) }; };
  for (let essai = 0; essai < 60; essai++) {
    ferme();
    const T = temps(Q, [n], coupe, { max: 14400, facteur: Q.facteur }), atteint = T[but] < Infinity, vers = atteint ? but : rueProche(N, P.x, P.y, P.feu ? PRES.feu : PRES.autre, T);
    if (vers < 0) return null;
    const plan = remonte(Q, T, n, vers, coupe, Q.facteur); let refait = false;
    for (let i = 0; i < plan.length && !refait; i++) {
      if (devant.get(plan[i] >> 1) <= t) return rend('contact');
      arcs.push(plan[i]); t += Q.secondes[plan[i] >> 1]; heures.push(t); n = bout(Q, plan[i]);
      const L = ferme(); if (L.size) { const q = plan.slice(i + 1).find(a => L.has(a >> 1)); if (q !== undefined) { refaits.push({ e: q >> 1, t }); refait = true; } }
    }
    if (!refait) return rend(atteint ? 'point' : 'bord');
  }
  return null;
}
/**
 * P : { x, y, appel (s), miseEnRoute (min), indisponibles: [noms], feu (vrai : un feu coupe les routes), coupes: [{ e, t, voulu }] }
 * Rend { depart, libre: { nom, s }, centres: [{ nom, s, t (heure d'arrivée), fin: 'point' | 'contact' | 'bord', reste (m), arcs, heures, refaits }], cause: { e, t } ou null } : au plus cinq centres, du premier arrivé au dernier.
 * Sans arrivée possible : { depart, aucun: 'route' (pas de rue près du point) | 'centre' (aucun centre disponible) | 'coupe' }.
 */
export function arrivee(N, P) {
  const { Q } = N, depart = P.appel + APPEL + P.miseEnRoute * 60, but = rueProche(N, P.x, P.y, 3000); if (but < 0) return { depart, aucun: 'route' };
  const pres = e => Math.min(Math.hypot(Q.X[Q.A[e]] - P.x, Q.Y[Q.A[e]] - P.y), Math.hypot(Q.X[Q.B[e]] - P.x, Q.Y[Q.B[e]] - P.y)) < CONTACT;
  const devant = new Map(), K = []; for (const q of P.coupes) if (P.feu && !q.voulu && pres(q.e)) devant.set(q.e, q.t); else K.push(q); K.sort((a, b) => a.t - b.t);
  const vers = coupe => temps(Q, [but], coupe, { retour: true, max: 14400, facteur: Q.facteur }), range = T => N.centres.filter(c => !P.indisponibles.includes(c.nom) && T[c.n] < Infinity).sort((a, b) => T[a.n] - T[b.n]);
  const T0 = vers(null), L0 = range(T0); if (!L0.length) return { depart, aucun: 'centre' };
  let L1 = []; if (K.length && K[0].t <= depart) { const coupe = new Uint8Array(Q.ne); for (const q of K) if (q.t <= depart) coupe[q.e] = 1; L1 = range(vers(coupe)); }
  const essaie = new Set([...L1.slice(0, 6), ...L0.slice(0, L1.length ? 3 : 6)]), M = [];
  for (const c of essaie) { const p = parcours(N, c.n, depart, but, P, K, devant); if (p) M.push({ nom: c.nom, s: p.heures.at(-1) - depart, t: p.heures.at(-1), ...p }); }
  M.sort((a, b) => a.t - b.t);
  const A = parcours(N, L0[0].n, depart, but, P, [], new Map()), libre = { nom: L0[0].nom, s: A.heures.at(-1) - depart };
  /** La première route du trajet libre trouvée fermée : c'est elle qui explique le changement. */
  const quand = new Map(K.map(q => [q.e, q.t])), i = A.arcs.findIndex((a, k) => quand.get(a >> 1) <= A.heures[k]), m = M[0], meme = m && m.nom === libre.nom && m.arcs.every((a, k) => a === A.arcs[k]);
  const e = i < 0 ? -1 : A.arcs[i] >> 1, cause = i < 0 || meme ? null : { e, t: quand.get(e) };
  if (!m) return { depart, libre, aucun: 'coupe', cause };
  return { depart, libre, centres: M.slice(0, 5), cause };
}
/** Le trajet à dessiner : points [x, y, x, y...] et l'heure de passage à chacun. */
export function trace(Q, { arcs, heures }) {
  const P = [], T = [];
  arcs.forEach((a, k) => {
    const e = a >> 1, n = Q.D[e + 1] - Q.D[e], q = i => (a & 1 ? Q.D[e + 1] - 1 - i : Q.D[e] + i); let l = 0; const long = [0]; for (let i = 1; i < n; i++) long.push((l += Math.hypot(Q.PX[q(i)] - Q.PX[q(i - 1)], Q.PY[q(i)] - Q.PY[q(i - 1)])));
    for (let i = k ? 1 : 0; i < n; i++) { P.push(Q.PX[q(i)], Q.PY[q(i)]); T.push(heures[k] + (heures[k + 1] - heures[k]) * (l ? long[i] / l : 1)); }
  });
  return { p: Float64Array.from(P), h: Float32Array.from(T) };
}
/** Fourchette en minutes entières ; le détail s'additionne toujours. s : secondes de route. */
export function fourchette(s, miseEnRoute) {
  const a = Math.floor((s * (1 - MARGE)) / 60), b = Math.max(1, Math.ceil((s * (1 + MARGE)) / 60)), fixe = APPEL / 60 + miseEnRoute;
  return { appel: APPEL / 60, miseEnRoute, route: [a, b], total: [fixe + a, fixe + b] };
}

// ── avion venu de Nîmes ──
/** Aéroport de Nîmes-Garons, base des avions de la Sécurité civile (Lambert 93). */
export const NIMES = { x: 814050, y: 6296400 };
/** Vitesses maximales, en km/h (Sénat, 2023, voir etude/secours.md, partie 3.5). */
export const AVIONS = { canadair: { nom: 'Canadair', kmh: 330 }, dash: { nom: 'Dash 8', kmh: 650 } };
/** Temps de vol seul, en secondes, et distance en mètres. */
export function vol(type, x, y) { const m = Math.hypot(NIMES.x - x, NIMES.y - y); return { m, s: m / (AVIONS[type].kmh / 3.6) }; }
