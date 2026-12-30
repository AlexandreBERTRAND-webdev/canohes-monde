// Travailleur : lit la carte, lance le calcul choisi, envoie les images au fur et à mesure.
import { creeCarte, gunzip, BAT, aireKm2 } from './calcul/grille.js';
import { crue, demi, PERIODES, pointe, MER_CRUE } from './calcul/scenario_eau.js';
import { submersion, statique, tsunami } from './calcul/mer.js';
import { incendie } from './calcul/scenario_feu.js';
import { seisme } from './calcul/seisme.js';
import { prepareReseau } from '../../jeu/src/conduite/reseau_prepare.js';
import * as routes from './calcul/reseau.js';
import { bilanEau, bilanFeu } from './calcul/bilan.js';
import * as projets from './calcul/projet.js';
import { cle, deballe } from './pretes.js';
import { hydrogramme } from './calcul/crue.js';
import { completeReseau, lisIsochrones } from './preparees.js';
import * as ev from './calcul/evacuation.js';
import { prepareSecours, arrivee, trace as traceSecours } from './calcul/secours.js';

const EMPREINTE = typeof __EMPREINTE_RISQUES__ === 'string' ? __EMPREINTE_RISQUES__ : ''; // posée par outils/assembler.mjs
let carte = null, base = '', R = null, proche = null, tour = 0, dernier = null;
/** Une lecture qui échoue ou qui n'en finit pas se dit : sans cela, le calcul attendrait pour toujours. */
const lit = async nom => { try { const r = await fetch(base + nom, { signal: AbortSignal.timeout(90000) }); if (!r.ok) throw new Error('réponse ' + r.status); return await r.arrayBuffer(); } catch (e) { throw Object.assign(new Error(nom + ' : ' + e.message), { reseau: true }); } };
const envoie = (type, d, t = []) => postMessage({ type, ...d }, t);
const souffle = () => new Promise(f => { const c = new MessageChannel(); c.port1.onmessage = f; c.port2.postMessage(0); });

async function reseau() {
  if (!R) { R = prepareReseau(await gunzip(await lit('donnees/reseau.bin'))); proche = routes.creeProche(R); }
  return R;
}
/** Les routes voisines hors du département, les vitesses de l'IGN et les 41 centres du SDIS : { Q (réseau complété, mêmes numéros que R), rue, centres: [{ nom, x, y, n }] }. */
let prets = null;
const complet = () => (prets ||= Promise.all([reseau(), ...['secours.json', 'routes.bin', 'isochrones.bin'].map(n => lit('risques/donnees/' + n))]).then(async ([, s, r, i]) => prepareSecours(await completeReseau(R, r), JSON.parse(new TextDecoder().decode(s)).centres, (await lisIsochrones(i)).noeuds)).catch(e => { prets = null; throw e; }));
const nomRoute = e => (e < R.ne ? R.noms[R.nom[e]] || R.nums[R.num[e]] : '') || '';
const noeuds = types => carte.index.etablissements.filter(e => types.includes(e[0])).map(e => proche(e[2], e[3], 800)).filter(n => n >= 0);
/** Tracés à dessiner : arêtes → tableaux de points Lambert-93 et altitudes. */
const traces = (L, G = R) => L.map(e => { const p = new Float32Array((G.D[e + 1] - G.D[e]) * 2), a = G.PX[G.D[e]], b = G.PY[G.D[e]]; for (let i = 0; i < p.length / 2; i++) { p[2 * i] = G.PX[G.D[e] + i] - a; p[2 * i + 1] = G.PY[G.D[e] + i] - b; } return { e, x: a, y: b, p, l: G.L[e], nom: nomRoute(e), imp: G.imp[e] }; });

/** Une chaussée près du lieu le plus touché, et son axe : la vue du sol s'y place, loin des murs. vise : point à regarder, sinon l'axe de la rue. */
async function rue(id, x, y, vise = null, dit = null) {
  try { await reseau(); } catch { return; } // la vue de près est un plus : son échec se dira avec les routes
  let m = null, note = 1e9;
  for (let e = 0; e < R.ne; e++) {
    if (R.imp[e] > 5 || R.niv[e] !== 0) continue;
    const i0 = R.D[e], i1 = R.D[e + 1]; if (Math.abs(R.PX[i0] - x) > 1500 || Math.abs(R.PY[i0] - y) > 1500) continue;
    for (let i = i0; i < i1 - 1; i++) {
      const px = (R.PX[i] + R.PX[i + 1]) / 2, py = (R.PY[i] + R.PY[i + 1]) / 2, l = Math.hypot(R.PX[i + 1] - R.PX[i], R.PY[i + 1] - R.PY[i]), d = Math.hypot(px - x, py - y);
      const n = d + Math.max(0, 60 - l) * 2 + (dit && !dit(px, py) ? 600 : 0);
      if (n < note) { note = n; m = { x: px, y: py, a: Math.atan2(R.PY[i + 1] - R.PY[i], R.PX[i + 1] - R.PX[i]) }; }
    }
  }
  if (!m) return;
  if (vise) m.a = Math.atan2(vise[1] - m.y, vise[0] - m.x);
  if (id === tour) envoie('rue', { id, rue: m });
}

async function routesCoupees(D, dit) { const N = await complet(); return coupees(N, D, routes.touches(R, D, dit)); }
/** T : tronçons coupés [{ e, t }], du premier au dernier. */
function coupees({ Q, centres }, D, T) {
  const L = T.map(q => q.e), coupe = new Uint8Array(Q.ne), o = { facteur: Q.facteur };
  for (const e of L) coupe[e] = 1;
  const H = routes.habitants(D, proche), s = routes.acces(Q, H, centres.map(c => c.n), coupe, o), h = routes.acces(Q, H, noeuds(['hopital']), coupe, o);
  const net = q => ({ avant: q.avant, isoles: q.isoles, cinq: q.cinq, quinze: q.quinze, total: q.total, m0: q.m0, m1: q.m1 });
  return { troncons: L.length, km: L.reduce((a, e) => a + R.L[e], 0) / 1000, principales: [...new Set(L.filter(e => R.imp[e] <= 3).map(e => R.nums[R.num[e]] || R.noms[R.nom[e]]).filter(Boolean))].slice(0, 12), traces: traces(L).map((q, i) => ({ ...q, t: T[i].t })), secours: net(s), hopital: net(h) };
}

/** Les routes du résultat. Si leur lecture échoue, le reste du résultat tient : on le dit, et la page peut les redemander (relis). */
async function envoieRoutes(id, D, dit) { try { const r = await routesCoupees(D, dit); if (id === tour) envoie('routes', { id, ...r }); } catch (e) { if (id === tour) envoie('routes', { id, erreur: e.message }); } }
/** Les routes d'un résultat déjà rendu, relues à part. La page renvoie ce qu'il faut : rien n'est gardé ici, donc rien ne se mélange entre A et B. P : { cle, cadre, grille: { x0, y0, nx, ny, dx }, heures: heure de coupure par case } */
async function relis(P) { try { const N = await complet(), D = await carte.domaine(...P.cadre, { couches: ['mer'] }); envoie('routes', { cle: P.cle, ...coupees(N, D, routes.touches(R, P.grille, k => P.heures[k])) }); } catch (e) { envoie('routes', { cle: P.cle, erreur: e.message }); } }
/** Tronçon le plus proche d'un point : [arête, rang du segment], ou [-1, 0] à plus de r0 mètres. */
function troncon(x, y, r0) {
  let e0 = -1, d0 = r0, i0 = 0;
  for (let e = 0; e < R.ne; e++) for (let i = R.D[e]; i < R.D[e + 1] - 1; i++) {
    const ax = R.PX[i], ay = R.PY[i], bx = R.PX[i + 1], by = R.PY[i + 1];
    if (Math.min(ax, bx) > x + r0 || Math.max(ax, bx) < x - r0 || Math.min(ay, by) > y + r0 || Math.max(ay, by) < y - r0) continue;
    const l2 = (bx - ax) ** 2 + (by - ay) ** 2, u = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / (l2 || 1))), d = Math.hypot(ax + u * (bx - ax) - x, ay + u * (by - ay) - y);
    if (d < d0) { d0 = d; e0 = e; i0 = i; }
  }
  return [e0, i0];
}
/** Les routes d'un résultat, plus celles que l'utilisateur coupe : le danger n'est pas recalculé. P : { pour, no, cadre, base: [{ e, t }], points: [{ x, y, t }] } */
async function coupes(P) {
  const qui = { pour: P.pour, no: P.no };
  try {
    const N = await complet(), D = await carte.domaine(...P.cadre, { couches: ['mer'] }), M = new Map(P.base.map(q => [q.e, q.t])), noms = [], voulus = [];
    for (const p of P.points) { const [e] = troncon(p.x, p.y, 200); noms.push(e < 0 ? null : nomRoute(e) || 'voie sans nom'); voulus.push(e); if (e >= 0) M.set(e, Math.min(M.get(e) ?? Infinity, p.t)); }
    envoie('coupes', { ...qui, noms, voulus, detours: detours(N, D, M, voulus), ...coupees(N, D, [...M].map(([e, t]) => ({ e, t })).sort((a, b) => a.t - b.t)) });
  } catch (e) { envoie('coupes', { ...qui, erreur: e.message }); }
}
/** Pour chaque route coupée par l'utilisateur, à l'heure de sa coupure et avec tout ce qui est déjà fermé : le détour et les habitants qu'elle isole à elle seule. M : tronçon → heure. Même ordre que `voulus` ; null si rien n'est coupé. */
function detours({ Q, centres }, D, M, voulus) {
  const H = routes.habitants(D, proche), depuis = centres.map(c => c.n), sans = coupe => routes.temps(Q, depuis, coupe, { facteur: Q.facteur });
  return voulus.map(e => {
    if (e < 0) return null;
    const t = M.get(e), coupe = new Uint8Array(Q.ne); for (const [k, q] of M) if (q <= t) coupe[k] = 1;
    const d = routes.detour(Q, e, coupe, Q.facteur), t1 = sans(coupe); coupe[e] = 0; const t0 = sans(coupe); let isoles = 0; for (const [n, p] of H) if (t1[n] === Infinity && t0[n] < Infinity) isoles += p;
    return { e, t, isoles, ...(d ? { m: d.m, s: d.s, m0: d.m0, s0: d.s0, traces: traces(d.arcs.map(a => a >> 1), Q) } : { sansIssue: true }) };
  });
}
/** L'arrivée des secours en un point (calcul/secours.js). P : la demande de `arrivee`, plus points : [{ x, y, t }], des routes à couper désignées sur la carte. Les trois premiers centres ont leur tracé. */
async function secours(P) {
  const qui = { pour: P.pour, no: P.no };
  try {
    const N = await complet(), coupes = [...(P.coupes || [])]; for (const p of P.points || []) { const [e] = troncon(p.x, p.y, 200); if (e >= 0) coupes.push({ e, t: p.t, voulu: true }); }
    const A = arrivee(N, { appel: 0, miseEnRoute: 5, ...P, coupes }), nomme = q => q && { t: q.t, nom: nomRoute(q.e) || 'une voie sans nom' };
    const centres = (A.centres || []).map(({ arcs, heures, refaits, ...c }, k) => ({ ...c, m: arcs.reduce((s, a) => s + N.Q.L[a >> 1], 0), refaits: refaits.map(nomme), trace: k < 3 ? traceSecours(N.Q, { arcs, heures }) : null }));
    envoie('secours', { ...qui, ...A, x: P.x, y: P.y, cause: nomme(A.cause), centres, nom: centres[0]?.nom, s: centres[0]?.s });
  } catch (e) { envoie('secours', { ...qui, erreur: e.message }); }
}

// ── évacuation ──
const dansPoly = (x, y, p) => { let d = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if (p[i + 1] > y !== p[j + 1] > y && x < ((p[j] - p[i]) * (y - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) d = !d; return d; };
/** Une dizaine de points dans un contour : les gens d'une plage n'y sont pas tous au même endroit. */
function semis(p, z) { const X = p.filter((_, i) => !(i % 2)), Y = p.filter((_, i) => i % 2), x0 = Math.min(...X), y0 = Math.min(...Y), l = Math.max(...X) - x0, h = Math.max(...Y) - y0, L = []; for (let j = 0; j < 5; j++) for (let i = 0; i < 5; i++) { const x = x0 + (l * (i + 0.5)) / 5, y = y0 + (h * (j + 0.5)) / 5; if (dansPoly(x, y, p)) L.push([x, y]); } return L.length ? L : [[z.x, z.y]]; }
/** Qui part : habitants (bâtiments), emplacements de camping l'été, personnes ajoutées. Un lieu ne compte que dans la première zone qui le contient. */
async function partants(P, D) {
  const pris = new Set(), O = [], bilan = P.zones.map(() => ({ habitants: 0, emplacements: 0, campings: 0, inconnus: 0, presents: 0 })), eau = P.genre === 'eau', T = P.grille;
  for (const [i, z] of P.zones.entries()) {
    const met = (x, y, h, e) => O.push({ x, y, h, e, z: i, danger: ev.dangerEn(T, x, y, eau ? 0 : 100), ordre: z.ordre ?? Infinity, abri: z.abri ?? Infinity }), dedans = (x, y, c) => (z.rang >= 0 ? c === z.rang : dansPoly(x, y, z.poly)) && (!z.menace || ev.dangerEn(T, x, y, eau ? 50 : 300) < Infinity);
    if (!z.seul) for (let b = 0; b < D.bat.length; b += BAT.n) { const h = D.bat[b + BAT.pop], x = D.bat[b], y = D.bat[b + 1]; if (!(h > 0) || pris.has(b) || !dedans(x, y, D.bat[b + BAT.commune])) continue; pris.add(b); met(x, y, h, 0); bilan[i].habitants += h; }
    if (!z.seul || z.camping) for (const [k, c] of P.campings.entries()) { if (pris.has('c' + k) || !dedans(c.x, c.y, c.commune)) continue; pris.add('c' + k); if (!(c.emplacements > 0)) { bilan[i].inconnus++; continue; } bilan[i].campings++; if (P.saison !== 'ete') continue; bilan[i].emplacements += c.emplacements; met(c.x, c.y, 0, c.emplacements); }
    if (z.presents > 0) { const S0 = z.seul || !z.poly ? [[z.x, z.y]] : semis(z.poly, z), terre = S0.filter(([x, y]) => !D.mer[Math.floor((y - D.y0) / D.dx) * D.nx + Math.floor((x - D.x0) / D.dx)]), S = terre.length ? terre : S0; for (const [x, y] of S) met(x, y, z.presents / S.length, 0); bilan[i].presents = z.presents; }
  }
  return { O, bilan };
}
const derniereEv = new Map();
/** P : la demande de `evacuer` (src/evacuer.js). Répond { pour, no, ... } ; une demande plus récente pour le même résultat arrête celle-ci. */
async function evacuation(P) {
  const qui = { pour: P.pour, no: P.no }; let t0 = 0; derniereEv.set(P.pour, P.no); const vivant = async () => { await souffle(); return derniereEv.get(P.pour) === P.no; };
  try {
    const { Q } = await complet(); t0 = performance.now(); const [x0, y0, x1, y1] = P.boite, pied = P.mode === 'pied', marge = pied ? 3000 : 100;
    const D = await carte.domaine(x0 - marge, y0 - marge, x1 + marge, y1 + marge, { couches: pied ? ['mer', 'veg', 'aire'] : ['mer'] }); if (!(await vivant())) return;
    const { O, bilan } = await partants(P, D), premier = O.reduce((m, o) => Math.min(m, o.danger), Infinity), exposes = O.reduce((s, o) => s + (o.danger < Infinity ? o.h + o.e * ev.PAR_EMPLACEMENT : 0), 0), tete = { ...qui, bilan, premier, exposes, mode: P.mode };
    if (P.sansHeures) for (const o of O) o.danger = Infinity;
    if (!O.length) return envoie('evacuation', { ...tete, vide: true });
    const L = pied ? await enMarchant(P, D, O) : await enVoiture(P, Q, O, vivant); if (L && (await vivant())) envoie('evacuation', { ...tete, ...L, ms: performance.now() - t0 }); // ms : durée du calcul, réseau déjà lu
  } catch (e) { envoie('evacuation', { ...qui, erreur: e.message }); console.warn('évacuation', e.stack); }
}
/** Les bloqués, réunis par endroit de 400 m : [{ x, y, p, L: [[heure, gens]] }]. */
function amas(B) { const M = new Map(); for (const b of B) { const c = Math.floor(b.x / 400) + '_' + Math.floor(b.y / 400), q = M.get(c); if (!q) M.set(c, { ...b, L: [...b.L] }); else { q.x = (q.x * q.p + b.x * b.p) / (q.p + b.p); q.y = (q.y * q.p + b.y * b.p) / (q.p + b.p); q.p += b.p; q.L.push(...b.L); } } return [...M.values()]; }
async function enVoiture(P, Q, O, vivant) {
  const coupes = [...P.coupes]; for (const p of P.points) { const [e] = troncon(p.x, p.y, 200); if (e >= 0) coupes.push({ e, t: p.t, voulu: true }); } coupes.sort((a, b) => a.t - b.t);
  let loin = 0; const G = ev.regroupe(O.flatMap(o => { const n = proche(o.x, o.y, o.e ? 2000 : 600); if (n < 0) { loin += o.h + o.e * ev.PAR_EMPLACEMENT; return []; } return [{ ...o, n }]; }), 'n'); if (!G.length) return { vide: true, loin };
  const lieu = new Map(); P.cibles.forEach((c, i) => { let vu = 0; for (let n = 0; n < Q.nn; n++) if (Math.hypot(Q.X[n] - c.x, Q.Y[n] - c.y) < ev.ABORDS) { vu++; if (!lieu.has(n)) lieu.set(n, i); } if (!vu) { const n = proche(c.x, c.y, 2000); if (n >= 0 && !lieu.has(n)) lieu.set(n, i); } });
  if (!lieu.size) return { sansLieu: true, loin };
  const E = await ev.evacue(Q, G, [...lieu.keys()], coupes, { part: P.part, preparation: P.preparation * 60, duree: P.duree || 0, souffle: vivant }); if (!E) return null;
  for (const s of Object.values(E.sims)) { const A = P.cibles.map(() => 0); for (const [n, p] of s.parLieu) A[lieu.get(n)] += p; s.parLieu = A; }
  // seules les routes qui portent du monde partent vers l'écran : au moins 1 % des voitures, ou une file de cinq
  const { arcs, nm, m0, flux, file } = E.trafic, seuil = Math.max(3, E.sims.retenu.voitures * 0.01), gardes = [];
  arcs.forEach((a, i) => { let s = 0, w = 0; for (let m = i * nm; m < (i + 1) * nm; m++) { s += flux[m]; w = Math.max(w, file[m]); } if (s >= seuil || w >= 5) gardes.push({ a, i, s, w }); }); gardes.sort((x, y) => y.s - x.s).splice(900);
  const F = new Float32Array(gardes.length * nm), W = new Float32Array(gardes.length * nm); gardes.forEach((g, k) => { F.set(flux.subarray(g.i * nm, (g.i + 1) * nm), k * nm); W.set(file.subarray(g.i * nm, (g.i + 1) * nm), k * nm); });
  const T = traces(gardes.map(g => g.a >> 1), Q), capacite = a => { const [b, h] = Q.classes[Q.classe[a >> 1]].evac; return (b + h) / 2; }, routesVues = gardes.map((g, k) => ({ e: g.a >> 1, sens: g.a & 1 ? -1 : 1, x: T[k].x, y: T[k].y, p: T[k].p, l: T[k].l, nom: T[k].nom, total: g.s, file: g.w, capacite: capacite(g.a) }));
  const nomA = a => nomRoute(a >> 1) || 'une voie sans nom', { trafic, attente, bloques, ...reste } = E;
  return { ...reste, loin, trafic: { m0, nm, flux: F, file: W, routes: routesVues }, attente: attente.slice(0, 5).map(w => ({ nom: nomA(w.a), v: w.v, s: w.s, t: w.t, capacite: capacite(w.a) })), bloques: amas(bloques.map(b => ({ x: Q.X[b.n], y: Q.Y[b.n], p: b.p, L: b.L }))) };
}
/** À pied. Sans lieu désigné : vers la hauteur la plus proche, jamais touchée par le danger. */
async function enMarchant(P, D, O) {
  const T = P.grille, caseDe = (x, y) => { const i = Math.floor((x - D.x0) / D.dx), j = Math.floor((y - D.y0) / D.dx); return i < 0 || j < 0 || i >= D.nx || j >= D.ny ? -1 : j * D.nx + i; }, milieu = k => [D.x0 + ((k % D.nx) + 0.5) * D.dx, D.y0 + (((k / D.nx) | 0) + 0.5) * D.dx];
  const ponts = new Uint8Array(D.nx * D.ny), touche = k => ev.dangerEn(T, ...milieu(k), 0), bx = [D.x0, D.y0, D.x0 + D.nx * D.dx, D.y0 + D.ny * D.dx];
  for (let e = 0; e < R.ne; e++) for (let i = R.D[e]; i < R.D[e + 1] - 1; i++) { const ax = R.PX[i], ay = R.PY[i], x = R.PX[i + 1], y = R.PY[i + 1]; if (Math.max(ax, x) < bx[0] || Math.min(ax, x) > bx[2] || Math.max(ay, y) < bx[1] || Math.min(ay, y) > bx[3]) continue; const n = Math.ceil(Math.hypot(x - ax, y - ay) / 10); for (let s = 0; s <= n; s++) { const k = caseDe(ax + ((x - ax) * s) / (n || 1), ay + ((y - ay) * s) / (n || 1)); if (k >= 0) ponts[k] = 1; } }
  const M = ev.marchable(D, ponts);
  /** Une case de sable ou de quai peut être dite « mer » : on part de la terre la plus proche, à 200 m au plus. */
  const terre = k0 => { if (M[k0]) return k0; const i0 = k0 % D.nx, j0 = (k0 / D.nx) | 0; let m = k0, d = Infinity; for (let b = -8; b <= 8; b++) for (let a = -8; a <= 8; a++) { const i = i0 + a, j = j0 + b, q = a * a + b * b; if (q < d && i >= 0 && j >= 0 && i < D.nx && j < D.ny && M[j * D.nx + i]) { d = q; m = j * D.nx + i; } } return m; };
  const cibles = P.cibles.length ? P.cibles.flatMap(c => { const k = caseDe(c.x, c.y); return k >= 0 ? [terre(k)] : []; }) : ev.hauteurs(D, M, P.hauteur, k => touche(k) < Infinity);
  if (!cibles.length) return { sansLieu: true, loin: 0 };
  const G = ev.regroupe(O.flatMap(o => { const k = caseDe(o.x, o.y); return k < 0 ? [] : [{ ...o, k: terre(k) }]; }), 'k');
  const memo = new Map(), quand = k => { let t = memo.get(k); if (t === undefined) memo.set(k, (t = P.sansHeures ? Infinity : touche(k))); return t; };
  const { chemins, bloques, ...E } = ev.aPied(D, M, G, cibles, { part: P.part, preparation: P.preparation * 60, vitesse: P.marche / 3.6, touche: quand });
  const gros = chemins.sort((a, b) => b.p - a.p).slice(0, 250).map(c => ({ p: c.p, ordre: c.ordre, abri: c.abri, h: Float32Array.from(c.t), xy: Float64Array.from(c.k.flatMap(milieu)) }));
  return { ...E, loin: 0, chemins: gros, bloques: amas(bloques.map(b => { const [x, y] = milieu(b.k); return { x, y, p: b.p, L: [[E.debut, b.p]] }; })) };
}

/** Mer à niveau constant, projetée sur le relief comme sur les cartes de l'État : on montre la montée du niveau, pas une durée. */
async function niveau(id, P) {
  const tri = P.tri ? [P.tri] : [], D = await carte.domaine(...P.cadre, { couches: ['est', 'nord', 'veg', 'bati', 'dir', 'aire', 'mer', 'bas'], tri }), N = D.nx * D.ny, dep = 0.2, n = 24;
  if (id !== tour) return;
  let lit = D.z, h = null;
  const ta = new Float32Array(N).fill(Infinity), t30 = new Float32Array(N).fill(Infinity), zero = new Float32Array(N), depart = statique(D, dep);
  for (let q = 0; q <= n; q++) {
    const s = dep + ((P.pic - dep) * q) / n;
    const r = statique(D, s, true);
    h = r.h;
    if (!q) { lit = r.z; envoie('domaine', { id, D: { x0: D.x0, y0: D.y0, nx: D.nx, ny: D.ny, dx: D.dx, z: D.z, mer: D.mer, officiel: P.tri ? D['t' + P.tri] : null, horsCarte: D.horsCarte }, lit: Float32Array.from(r.z), duree: n, niveaux: [dep, P.pic] }); }
    const u = new Uint16Array(N);
    for (let k = 0; k < N; k++) { u[k] = h[k] * 100; if (h[k] > 0.05 && ta[k] === Infinity) ta[k] = q; if (h[k] > 0.3 && t30[k] === Infinity) t30[k] = q; }
    envoie('image', { id, t: q, h: u, v: new Uint8Array(N), part: q / n });
    await souffle();
    if (id !== tour) return;
  }
  const deja = new Uint8Array(N);
  for (let k = 0; k < N; k++) if (D.mer[k] || D.veg[k] === 103 || depart.h[k] > 0.05) deja[k] = 1;
  const bilan = bilanEau(D, D, lit, h, zero, zero, ta, deja, carte.index, P.tri);
  for (let k = 0; k < N; k++) if (deja[k]) t30[k] = Infinity;
  envoie('fin', { id, max: { h, v: zero, dv: zero, ta, t30 }, bilan });
  const ici = (x, y) => { const k = Math.floor((y - D.y0) / D.dx) * D.nx + Math.floor((x - D.x0) / D.dx); return h[k] > 0.3 && !deja[k]; };
  if (bilan.foyer) await rue(id, bilan.foyer.x, bilan.foyer.y, null, ici);
  await envoieRoutes(id, D, k => t30[k]);
}

/** Débit changé en route : la crue choisie, multipliée par le dernier facteur ; il s'établit en dix minutes. Avant le premier changement, rien ne bouge. */
function debitDate(P) {
  const tp = P.montee * 3600;
  return t => { let f = 1; for (const q of P.debitsDates) if (t > q.t) f += (q.facteur - f) * Math.min(1, (t - q.t) / 600); return hydrogramme(t, tp) * f; };
}
async function eau(id, P) {
  if (P.risque === 'submersion' && P.methode !== 'dynamique') return niveau(id, P);
  const tri = P.tri ? [P.tri] : [];
  const F = await carte.domaine(...P.cadre, { couches: ['est', 'nord', 'veg', 'bati', 'dir', 'aire', 'mer', 'bas'], tri }), D = P.fin || P.risque === 'tsunami' && P.fin ? F : demi(F);
  if (id !== tour) return;
  let S;
  if (P.risque === 'crue') S = crue(D, { periode: P.periode, tp: P.montee ? P.montee * 3600 : 0, petits: P.petits || 0, mer: P.mer ?? MER_CRUE, lit: P.lit || 0.067, debit: P.debitsDates && debitDate(P), loi: P.debits ? (s, x, y, b) => (P.debits[b] ? P.debits[b].q * Math.min(1.3, (s / P.debits[b].s) ** 0.7) : pointe(s, b, x, P.periode)) : undefined });
  else if (P.risque === 'submersion') S = submersion(D, P);
  else S = tsunami(D, P);
  const { E } = S, N = D.nx * D.ny, pasImage = S.duree / (P.images || 110), hm = new Float32Array(N), vm = new Float32Array(N), dv = new Float32Array(N), ta = new Float32Array(N).fill(Infinity), t30 = new Float32Array(N).fill(Infinity);
  const plein = []; for (let k = 0; k < N; k++) if (E.h[k] > 0.05) plein.push(k);
  const suivi = S.kg >= 0 && S.R ? { q: S.pointe, km2: S.grand, tp: S.tp } : null;
  envoie('domaine', { id, D: { x0: D.x0, y0: D.y0, nx: D.nx, ny: D.ny, dx: D.dx, z: D.z, mer: D.mer, officiel: P.tri ? D['t' + P.tri] : null, horsCarte: D.horsCarte }, lit: Float32Array.from(S.lit), duree: S.duree, suivi });
  let suivante = 0, juge = 0, souff = performance.now();
  while (E.t < S.duree) {
    if (E.t >= suivante) { suivante += pasImage; image(); }
    E.avance();
    if (E.t >= juge) { juge += Math.max(60, pasImage / 4); for (let k = 0; k < N; k++) { const h = E.h[k]; if (h < 0.05 || D.mer[k]) continue; if (h > hm[k]) hm[k] = h; if (h > 0.1 && ta[k] === Infinity) ta[k] = E.t; if (h > 0.3 && t30[k] === Infinity) t30[k] = E.t; const v = E.vitesse(k); if (v > vm[k]) vm[k] = v; if (v * h > dv[k]) dv[k] = v * h; } }
    if (performance.now() - souff > 120) { await souffle(); souff = performance.now(); if (id !== tour) return; }
  }
  image();
  function image() {
    const h = new Uint16Array(N), v = new Uint8Array(N);
    for (let k = 0; k < N; k++) { h[k] = Math.min(65535, E.h[k] * 100); if (h[k] > 5) v[k] = Math.min(255, E.vitesse(k) * 10); }
    envoie('image', { id, t: E.t, h, v, part: E.t / S.duree }, [h.buffer, v.buffer]);
  }
  const deja = new Uint8Array(N); // étangs et lit des rivières : l'eau y est chez elle
  for (let k = 0; k < N; k++) if (D.mer[k] || D.veg[k] === 103 || aireKm2(D.aire[k]) > 20) deja[k] = 1;
  for (const k of plein) deja[k] = 1;
  const bilan = bilanEau(D, F, S.lit, hm, vm, dv, ta, deja, carte.index, P.tri);
  dernier = { D, hm, ta };
  for (let k = 0; k < N; k++) if (deja[k]) t30[k] = Infinity; // t30 : heure où une route est coupée (30 cm d'eau)
  envoie('fin', { id, max: { h: hm, v: vm, dv, ta, t30 }, bilan, controle: { entre: E.entre, sorti: E.sorti, pas: E.pas } });
  if (bilan.foyer) await rue(id, bilan.foyer.x, bilan.foyer.y, null, (x, y) => { const k = Math.floor((y - D.y0) / D.dx) * D.nx + Math.floor((x - D.x0) / D.dx); return hm[k] > 0.3 && !deja[k]; });
  await envoieRoutes(id, D, k => t30[k]);
}

/** Cases d'une ligne d'arrêt : deux de large, pour qu'aucun parcours du feu ne passe entre elles. */
function trace(D, points, M) {
  const met = (i, j) => { if (i >= 0 && j >= 0 && i < D.nx && j < D.ny) M[j * D.nx + i] = 1; };
  for (let q = 0; q < points.length - 1; q++) { const [ax, ay] = points[q], [bx, by] = points[q + 1], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / (D.dx / 4))); for (let s = 0; s <= n; s++) { const i = Math.floor((ax + ((bx - ax) * s) / n - D.x0) / D.dx), j = Math.floor((ay + ((by - ay) * s) / n - D.y0) / D.dx); met(i, j); met(i + 1, j); met(i, j + 1); met(i + 1, j + 1); } }
}
/** Le calcul va une heure plus loin que le scénario, pour montrer jusqu'au bout ce que le feu atteint dans l'heure qui suit. */
const SUITE = 3600;
/** Le feu d'un jeu de combustibles, avec tous ses départs et ses changements. Des départs à des heures différentes sont des feux séparés, réunis par la première heure d'arrivée : ajouter un départ ne change rien au premier feu. Rend aussi apres (heures d'arrivée au-delà de la durée, à part) et sansFeu (rangs des départs où rien ne brûle). */
function feuEntier(D, P, jeu, debrousse, duree) {
  const G = new Map(), lignes = P.lignes || [], vents = P.vents.map(v => ({ ...v, t: Math.round(v.t * 3600) })); let S = null; const sansFeu = [];
  for (const [n, d] of P.departs.entries()) { const i = Math.floor((d.x - D.x0) / D.dx), j = Math.floor((d.y - D.y0) / D.dx); if (i < 0 || j < 0 || i >= D.nx || j >= D.ny || d.t >= duree) continue; if (!G.has(d.t)) G.set(d.t, []); G.get(d.t).push({ k: j * D.nx + i, n }); }
  for (const [t0, departs] of G) {
    const T = [...new Set([t0, ...vents.map(v => v.t), ...lignes.map(l => l.t)])].filter(t => t >= t0 && t < duree).sort((a, b) => a - b).map(t => {
      let v = vents[0]; for (const q of vents) if (q.t <= t) v = q;
      let secheresse = P.secheresse; for (const q of vents) if (q.secheresse && q.t <= t) secheresse = q.secheresse;
      const L = lignes.filter(l => l.t <= t), coupe = L.length ? new Uint8Array(D.nx * D.ny) : null; for (const l of L) trace(D, l.points, coupe);
      return { t, vent: v.vent, vient: v.vient, secheresse, jeu, debrousse, coupe };
    });
    const F = incendie(D, carte.index, { departs: departs.map(q => q.k), duree: duree + SUITE, tranches: T });
    for (const i of F.sansFeu) sansFeu.push(departs[i].n);
    if (!S) S = F; else for (let k = 0; k < F.t.length; k++) if (F.t[k] < S.t[k]) for (const c of ['t', 'I', 'L', 'type']) S[c][k] = F[c][k];
  }
  const N = D.nx * D.ny, apres = new Float32Array(N).fill(Infinity); S ||= { t: new Float32Array(N).fill(Infinity), I: new Float32Array(N), L: new Float32Array(N), type: new Uint8Array(N) };
  for (let k = 0; k < N; k++) if (S.t[k] > duree && S.t[k] < Infinity) { apres[k] = S.t[k]; S.t[k] = Infinity; }
  return { ...S, apres, sansFeu };
}
async function feu(id, P) {
  const D = await carte.domaine(...P.cadre, { couches: ['veg', 'bati', 'mer', 'bas'] });
  const duree = P.duree * 3600, depart = [P.departs[0].x, P.departs[0].y];
  let debrousse = null;
  if (P.debrousse) {
    // obligation légale : 50 m autour des constructions
    debrousse = new Uint8Array(D.nx * D.ny);
    for (let b = 0; b < D.bat.length; b += BAT.n) { const c = D.bat[b + BAT.k]; for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) if (c + j * D.nx + i >= 0 && Math.hypot(i, j) <= 2) debrousse[c + j * D.nx + i] = 1; }
  }
  const A = feuEntier(D, P, 'principal', debrousse, duree);
  await souffle();
  if (id !== tour) return;
  const B = feuEntier(D, P, 'severe', debrousse, duree);
  await souffle();
  if (id !== tour) return;
  envoie('domaine', { id, D: { x0: D.x0, y0: D.y0, nx: D.nx, ny: D.ny, dx: D.dx, z: D.z, mer: D.mer, horsCarte: D.horsCarte }, duree });
  const C = P.jeu === 'severe' ? B : A;
  const bilan = { ...bilanFeu(D, C, duree, carte.index), prudent: bilanFeu(D, A, duree, carte.index), severe: bilanFeu(D, B, duree, carte.index) };
  dernier = { D, feu: C.t };
  envoie('feu', { id, t: C.t, I: C.I, L: C.L, ftype: C.type, apres: C.apres, sansFeu: C.sansFeu, autre: P.jeu === 'severe' ? A.t : B.t, duree, bilan });
  { // au sol : une route que le feu atteint vers la moitié du scénario, regard vers le départ
    const a = ((P.vents[0].vient + 180) * Math.PI) / 180; let m = -1, note = Infinity;
    for (let q = 0; q < C.t.length; q++) { const e = Math.abs(C.t[q] - duree * 0.55); if (e < duree * 0.03) { const s = -(((q % D.nx) * D.dx + D.x0 - depart[0]) * Math.sin(a) + ((((q / D.nx) | 0) * D.dx + D.y0 - depart[1]) * Math.cos(a))); if (s < note) { note = s; m = q; } } }
    if (m >= 0) await rue(id, D.x0 + (m % D.nx) * D.dx, D.y0 + ((m / D.nx) | 0) * D.dx, depart);
  }
  await envoieRoutes(id, D, q => C.t[q]);
}

async function terre(id, P) {
  const D = await carte.domaine(...P.cadre, { couches: ['mer'] }), S = seisme(D, P.source);
  if (id !== tour) return;
  envoie('domaine', { id, D: { x0: D.x0, y0: D.y0, nx: D.nx, ny: D.ny, dx: D.dx, z: D.z, mer: D.mer, horsCarte: D.horsCarte }, duree: 60 });
  envoie('seisme', { id, I: S.I, arrivee: S.arrivee, classe: S.classe, communes: [...S.communes].map(([c, t]) => ({ nom: carte.index.communes[c]?.[0], c, ...t })) });
}

/** Chantier ou accident : fermeture ou alternat d'un tronçon choisi sur la carte. */
async function route(id, P) {
  await reseau();
  const D = await carte.domaine(...P.cadre, { couches: ['mer'] });
  const r0 = P.rayon || 60, [e0, i0] = troncon(P.point[0], P.point[1], r0);
  if (e0 < 0) return envoie('erreur', { id, message: `Aucune route à moins de ${r0} m de ce point. Touchez la chaussée.` });
  // l'emprise suit la route des deux côtés jusqu'à la longueur demandée, sur la même voie
  const pris = new Set([e0]), nom = e => R.noms[R.nom[e]] || R.nums[R.num[e]] || '';
  let reste = P.longueur - R.L[e0];
  for (const bout of [R.A[e0], R.B[e0]]) { let n = bout, r = reste / 2; while (r > 0) { let s = -1; for (let k = R.S0[n]; k < R.S0[n + 1]; k++) { const e = R.S[k] >> 1; if (!pris.has(e) && nom(e) === nom(e0) && nom(e)) { s = e; break; } } if (s < 0) break; pris.add(s); r -= R.L[s]; n = R.A[s] === n ? R.B[s] : R.A[s]; } }
  const N = await complet(), { Q } = N, coupe = new Uint8Array(Q.ne), facteur = Q.facteur.slice();
  // un sens unique voisin (autre chaussée) n'est pas touché ; l'alternat ajoute une attente moyenne
  for (const e of pris) if (P.regime === 'ferme') coupe[e] = 1; else facteur[e] *= 1 + (P.regime === 'alternat' ? 45 : 15) / Math.max(5, Q.secondes[e]) / pris.size;
  const H = routes.habitants(D, proche), opt = { facteur, facteur0: Q.facteur };
  const s = routes.acces(Q, H, N.centres.map(c => c.n), coupe, opt), h = routes.acces(Q, H, noeuds(['hopital']), coupe, opt);
  // trajet de part et d'autre : le détour imposé à qui passait ici
  const apres = routes.detour(Q, e0, coupe, facteur, Q.facteur);
  const net = q => ({ avant: q.avant, isoles: q.isoles, cinq: q.cinq, quinze: q.quinze, total: q.total, m0: q.m0, m1: q.m1 }), G = D.nx * D.ny, allonge = new Uint8Array(G);
  for (const [n] of H) { const d = h.t1[n] === Infinity ? 1e9 : h.t1[n] - h.t0[n], u = Math.floor((R.X[n] - D.x0) / D.dx), v = Math.floor((R.Y[n] - D.y0) / D.dx), c = d > 1e8 ? 5 : d > 900 ? 4 : d > 300 ? 3 : d > 60 ? 2 : 0; if (!c || h.t0[n] === Infinity) continue; for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) { const x = u + i, y = v + j; if (x >= 0 && y >= 0 && x < D.nx && y < D.ny && i * i + j * j <= 10) allonge[y * D.nx + x] = Math.max(allonge[y * D.nx + x], c); } }
  if (id !== tour) return;
  envoie('domaine', { id, D: { x0: D.x0, y0: D.y0, nx: D.nx, ny: D.ny, dx: D.dx, z: D.z, mer: D.mer, horsCarte: D.horsCarte }, duree: 0 });
  { const i = i0; envoie('rue', { id, rue: { x: R.PX[i], y: R.PY[i], a: Math.atan2(R.PY[i + 1] - R.PY[i], R.PX[i + 1] - R.PX[i]) } }); }
  envoie('chantier', { id, voie: nom(e0) || 'voie sans nom', regime: P.regime, longueur: [...pris].reduce((q, e) => q + R.L[e], 0), traces: traces([...pris]), detour: apres && P.regime === 'ferme' ? { m: apres.m, s: apres.s, m0: apres.m0, s0: apres.s0, traces: traces(apres.arcs.map(q => q >> 1), Q) } : null, sansIssue: !apres, secours: net(s), hopital: net(h), allonge });
}

/** Tout ce qu'on sait dire d'un projet, du plus rapide au plus long ; chaque partie part dès qu'elle est prête. */
async function projet(id, P) {
  const { x, y } = P.projet, T = carte.index.tri, pts = projets.emprise(P.projet), versMer = x > 690000;
  const D = await carte.domaine(x - 6000, y - 6000, versMer ? Math.max(x + 6000, 712000) : x + 6000, y + 6000, { couches: ['est', 'nord', 'veg', 'bati', 'dir', 'aire', 'mer', 'bas'], tri: T }), K = projets.cases(D, pts);
  if (id !== tour) return;
  if (!K.length || K.every(k => D.z[k] > 3500)) return envoie('erreur', { id, message: 'Ce point est hors du département.' });
  const R = { relief: projets.relief(D, K), officiel: projets.officiel(D, K, T), mer: projets.mer(D, K), riviere: projets.riviere(D, K), vegetation: projets.vegetation(D, carte.index, K), seisme: projets.seismes(x, y) };
  let voisins = 0; for (let b = 0; b < D.bat.length; b += BAT.n) if (Math.hypot(D.bat[b] - x, D.bat[b + 1] - y) < 500) voisins += D.bat[b + BAT.pop];
  R.voisins = voisins;
  const dis = (attend, part = 0) => { if (id === tour) envoie('projet', { id, R, niveaux: projets.niveaux(R), attend, part }); };
  dis('route'); await souffle(); if (id !== tour) return;
  const { Q, centres } = await complet(); if (id !== tour) return;
  const n0 = proche(x, y, 800), lieux = { hopital: noeuds(['hopital']), pompiers: centres.map(c => c.n) }, duree = coupe => Object.fromEntries(Object.entries(lieux).map(([n, L]) => { const t = n0 < 0 ? Infinity : routes.temps(Q, L, coupe, { facteur: Q.facteur })[n0]; return [n, t < Infinity ? t : null]; }));
  R.acces = duree(null); R.acces.route = n0 < 0 ? null : Math.hypot(R0().X[n0] - x, R0().Y[n0] - y);
  dis('incendie'); await souffle(); if (id !== tour) return;
  R.feu = projets.feu(D, carte.index, K);
  // la crue, seulement si un cours d'eau est assez proche et assez bas pour compter
  const r = R.riviere;
  if (!r || r.au > 20 || R.relief.eau) { R.crue = null; R.crueInutile = true; return dis(null); }
  dis('crue'); await souffle(); if (id !== tour) return;
  const d = demi(await carte.domaine(x - 4500, y - 4500, x + 4500, y + 4500, { couches: ['est', 'nord', 'veg', 'bati', 'dir', 'aire', 'mer', 'bas'] })), c = projets.cases(d, pts);
  if (id !== tour) return;
  const S = crue(d, { periode: 100, tp: 0, mer: MER_CRUE, lit: 0.067, loi: P.debits ? (s, X, Y, b) => (P.debits[b] ? P.debits[b].q * Math.min(1.3, (s / P.debits[b].s) ** 0.7) : pointe(s, b, X, 100)) : undefined }), { E } = S, N = d.nx * d.ny, t30 = new Float32Array(N).fill(Infinity), q = { h: 0, dv: 0 };
  let juge = 0, souff = performance.now(), dit = souff;
  while (E.t < S.duree) {
    E.avance();
    if (E.t >= juge) { juge += 120; for (let k = 0; k < N; k++) if (E.h[k] > 0.3 && t30[k] === Infinity && !d.mer[k] && d.veg[k] !== 103 && aireKm2(d.aire[k]) <= 20) t30[k] = E.t; for (const k of c) { q.h = Math.max(q.h, E.h[k]); q.dv = Math.max(q.dv, E.h[k] * E.vitesse(k)); } }
    if (performance.now() - souff > 120) { await souffle(); souff = performance.now(); if (id !== tour) return; if (souff - dit > 1500) { dit = souff; dis('crue', E.t / S.duree); } }
  }
  R.crue = q;
  { const coupe = new Uint8Array(Q.ne); for (const e of routes.touches(R0(), d, k => t30[k])) coupe[e.e] = 1; const a = duree(coupe); R.acces.coupe = (R.acces.hopital !== null && a.hopital === null) || (R.acces.pompiers !== null && a.pompiers === null); R.acces.pendant = a; }
  dis(null);
}
const R0 = () => R;

// ── résultats calculés d'avance : une crue prend une à trois minutes, son résultat se télécharge en une seconde ──
let pretes = null;
const lisPretes = () => (pretes ||= fetch(base + 'donnees/pretes/index.json').then(r => (r.ok ? r.json() : null)).then(q => new Set(q && q.empreinte === EMPREINTE ? q.cles : [])).catch(() => { pretes = null; return new Set(); }));
/** Rejoue le résultat prêt de cette demande. Rend false s'il n'y en a pas ou s'il ne se lit pas : on calcule. */
async function rejoue(id, P) {
  const nom = cle(P); let commence = false;
  try {
    if (!(await lisPretes()).has(nom)) return false;
    let n = 0;
    for await (const m of deballe(await lit('donnees/pretes/' + nom + '.bin'))) {
      if (id !== tour) return true;
      envoie(m.type, { ...m, id, pret: true }); commence = true;
      if (++n % 6 === 0) await souffle();
    }
    return true;
  } catch (e) { if (commence) throw e; console.warn('résultat prêt illisible, on calcule :', e.message); return false; }
}

globalThis.onmessage = async ({ data: P }) => {
  if (P.type === 'base') {
    base = P.base;
    try { carte = creeCarte(JSON.parse(new TextDecoder().decode(await lit('risques/donnees/index.json'))), async n => lit('risques/donnees/' + n + '.bin')); } catch (e) { return envoie('erreur', { fatale: true, reseau: true, message: e.message }); }
    return envoie('pret', { index: { communes: carte.index.communes, etablissements: carte.index.etablissements }, periodes: PERIODES });
  }
  if (P.type === 'arrete') { tour++; return; }
  if (P.type === 'coupes') return coupes(P);
  if (P.type === 'secours') return secours(P);
  if (P.type === 'evacuation') return evacuation(P);
  if (P.type === 'evacuation-arret') return derniereEv.clear();
  if (P.type === 'routes') return relis(P);
  if (P.type !== 'calcule') return;
  const id = (tour = P.id || tour + 1); // la page donne le numéro ; sinon on compte
  try { if (EMPREINTE && P.risque !== 'projet' && (await rejoue(id, P))) return; if (id !== tour) return; await { crue: eau, submersion: eau, tsunami: eau, incendie: feu, seisme: terre, route, projet }[P.risque](id, P); } catch (e) { if (id === tour) envoie('erreur', { id, message: e.message, reseau: !!e.reseau, pile: e.stack }); }
};
