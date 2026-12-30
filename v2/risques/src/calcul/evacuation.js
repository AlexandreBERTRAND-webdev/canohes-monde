// L'évacuation, minute par minute. Rien ici ne touche à la page : ce fichier se teste avec node (essais/test_evacuation.mjs).
// En voiture : des départs étalés, chacun prend le plus court chemin ouvert vers le lieu d'accueil le plus proche, et chaque route ne laisse entrer que ce que son débit permet. Ce qui n'entre pas attend : c'est la file.
// À pied : le plus court chemin sur le relief, sans file.
// Les files sont supposées : aucune donnée ouverte ne permet de prévoir le trafic d'une évacuation dans le département (etude/routes-trafic.md, 3.6).
import { aireKm2 } from './grille.js';

export const MINUTE = 60;
/** Trois hypothèses : [écart sur la part des gens qui partent, voitures par habitant, place dans la plage des débits (0 : prudent, 1 : large)]. Voitures : INSEE, 0,41 si chaque ménage équipé en prend une, 0,58 si toutes partent. */
export const HYPOTHESES = { bas: [-15, 0.41, 1], retenu: [0, 0.5, 0.5], haut: [15, 0.58, 0] };
/** Un camping : trois personnes par emplacement (code du tourisme, article R. 133-33) et une voiture. */
export const PAR_EMPLACEMENT = 3;
/** Une heure plus tôt : le deuxième choix comparé. */
export const AVANCE = 3600;
const HORIZON = 24 * 60; // minutes suivies après l'ordre
const borne = (v, a, b) => Math.min(b, Math.max(a, v));
export const partDe = (part, h) => borne(part + HYPOTHESES[h][0], 5, 100) / 100;

/** Le temps mis pour partir, pour la part u (0 à 1) des gens : la moitié est partie au bout de « preparation », les derniers au bout de 2,6 fois ce temps. */
export const delaiDepart = (u, preparation) => preparation * Math.sqrt(-Math.log(1 - Math.min(0.99, u)) / Math.LN2);

/** On est arrivé dans la rue du lieu d'accueil, à cette distance : ses abords, et non sa seule porte, où une unique rue ferait une file qui n'existe pas. */
export const ABORDS = 300;

/** File de priorité : [clé, valeur, version]. */
function tas() {
  const K = [], V = [], W = [];
  return {
    get n() { return K.length; }, get cle() { return K[0]; },
    pousse(k, v, w = 0) { let i = K.length; K.push(k); V.push(v); W.push(w); while (i) { const p = (i - 1) >> 1; if (K[p] <= k) break; K[i] = K[p]; V[i] = V[p]; W[i] = W[p]; i = p; } K[i] = k; V[i] = v; W[i] = w; },
    tire() { const r = [K[0], V[0], W[0]], k = K.pop(), v = V.pop(), w = W.pop(), n = K.length; if (n) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && K[c + 1] < K[c]) c++; if (K[c] >= k) break; K[i] = K[c]; V[i] = V[c]; W[i] = W[c]; i = c; } K[i] = k; V[i] = v; W[i] = w; } return r; },
  };
}

/**
 * Le plus court chemin de partout vers les lieux d'accueil, tenu à jour quand des routes se ferment ou que des files se forment. T : secondes ; suit : l'arc à prendre, -1 sans chemin ou arrivé.
 * permis : noeuds où l'on cherche (tous par défaut).
 */
export function versAccueil(Q, cibles, permis = null) {
  const { nn, S0, S, A, B, ouvert, secondes } = Q, T = new Float64Array(nn).fill(Infinity), suit = new Int32Array(nn).fill(-1), coupe = new Uint8Array(Q.ne), file = new Float32Array(2 * Q.ne), H = tas(); let filees = [];
  /** On part de l'arrivée : S donne les arcs qui partent de n, leur inverse (^ 1) ceux qui y arrivent. */
  const etend = () => { while (H.n) { const [c, n] = H.tire(); if (c > T[n]) continue; for (let k = S0[n]; k < S0[n + 1]; k++) { const o = S[k] ^ 1, e = o >> 1; if (coupe[e] || !ouvert[o]) continue; const m = o & 1 ? B[e] : A[e]; if (permis && !permis[m]) continue; const v = c + secondes[e] + file[o]; if (v < T[m]) { T[m] = v; suit[m] = o; H.pousse(v, m); } } } };
  const calcule = () => { T.fill(Infinity); suit.fill(-1); for (const n of cibles) { T[n] = 0; H.pousse(0, n); } etend(); };
  calcule();
  /** Tient compte des files du moment. attentes : [[arc, secondes]]. */
  function refait(attentes) { for (const a of filees) file[a] = 0; filees = attentes.map(q => q[0]); for (const [a, s] of attentes) file[a] = s; calcule(); }
  /** Ferme des tronçons. Seuls les noeuds dont le chemin passait par là sont refaits. Rend ceux qui n'ont plus de chemin : [noeud, temps d'avant]. */
  function ferme(E) {
    const touches = [], vu = new Set(), P = [];
    for (const e of E) { if (coupe[e]) continue; coupe[e] = 1; for (const a of [2 * e, 2 * e + 1]) { const n = a & 1 ? B[e] : A[e]; if (suit[n] === a && !vu.has(n)) { vu.add(n); P.push(n); } } }
    while (P.length) { const n = P.pop(); touches.push(n); for (let k = S0[n]; k < S0[n + 1]; k++) { const o = S[k] ^ 1, e = o >> 1, m = o & 1 ? B[e] : A[e]; if (suit[m] === o && !vu.has(m)) { vu.add(m); P.push(m); } } }
    const avant = touches.map(n => T[n]); for (const n of touches) { T[n] = Infinity; suit[n] = -1; }
    for (const n of touches) for (let k = S0[n]; k < S0[n + 1]; k++) { const a = S[k], e = a >> 1; if (coupe[e] || !ouvert[a]) continue; const m = a & 1 ? A[e] : B[e], v = T[m] + secondes[e] + file[a]; if (!vu.has(m) && v < T[n]) { T[n] = v; suit[n] = a; } }
    for (const n of touches) if (T[n] < Infinity) H.pousse(T[n], n);
    etend();
    return touches.flatMap((n, i) => (T[n] === Infinity ? [[n, avant[i]]] : []));
  }
  return { T, suit, coupe, ferme, refait, bout: a => (a & 1 ? A[a >> 1] : B[a >> 1]) };
}
/** Les noeuds utiles : ceux d'un détour raisonnable entre la zone et les lieux d'accueil. Le reste du département ne ferait que ralentir le calcul. */
function utiles(Q, V, noeuds) {
  const { nn, S0, S, A, B, ouvert, secondes } = Q, F = new Float64Array(nn).fill(Infinity), H = tas(); let loin = 0;
  for (const n of noeuds) if (V.T[n] < Infinity) { loin = Math.max(loin, V.T[n]); F[n] = 0; H.pousse(0, n); }
  const max = 2 * loin + 1200, U = new Uint8Array(nn); let nb = 0;
  while (H.n) { const [c, n] = H.tire(); if (c > F[n]) continue; if (c + V.T[n] <= max && !U[n]) { U[n] = 1; nb++; } for (let k = S0[n]; k < S0[n + 1]; k++) { const a = S[k], e = a >> 1; if (V.coupe[e] || !ouvert[a]) continue; const m = a & 1 ? A[e] : B[e], v = c + secondes[e]; if (v < F[m] && v <= max) { F[m] = v; H.pousse(v, m); } } }
  return { U, nb };
}

/** Les voitures d'une hypothèse. V : ses chemins (versAccueil), refaits quand les files changent. Elles voyagent par paquets : un paquet attend son tour, dans l'ordre d'arrivée, devant la route où il veut entrer. */
function convoi(Q, cibles, permis, G, hyp, { part, preparation, decalage, detail }) {
  const p = partDe(part, hyp), [, voit, large] = HYPOTHESES[hyp], N = [], total = G.reduce((s, g) => s + (g.h * voit + g.e) * p, 0), taille = Math.max(1, total / 5000);
  let suite = 0, V = versAccueil(Q, cibles, permis); const but = new Set(cibles);
  G.forEach((g, i) => {
    const t0 = g.ordre - (decalage ? Math.min(AVANCE, g.ordre) : 0); if (!(g.ordre < Infinity)) return;
    const gens = (g.h + g.e * PAR_EMPLACEMENT) * p, v = (g.h * voit + g.e) * p, n = Math.max(1, Math.round(v / taille)); if (!(gens > 0)) return;
    // u : une suite qui remplit régulièrement l'intervalle, pour que deux petites maisons ne partent pas à la même minute
    for (let k = 0; k < n; k++) { suite++; const t = t0 + delaiDepart((suite * 0.6180339887498949) % 1, preparation); N.push({ g: i, n: g.n, t, p: gens / n, v: v / n, reste: t > g.abri, etat: 0, arc: -1, avant: -1, entre: 0, arrive: 0, version: 0 }); }
  });
  const X = N.filter(q => !q.reste), H = tas(), libre = new Map(), R = { hyp, partent: 0, voitures: 0, arrives: 0, route: 0, bloques: 0, rejoints: 0, surpris: 0, fin: 0, dernier: 0, parLieu: new Map(), attente: new Map(), X };
  for (const q of X) { R.partent += q.p; R.voitures += q.v; H.pousse(q.t, q, 0); }
  const debit = a => { const [lo, hi] = Q.classes[Q.classe[a >> 1]].evac; return lo + (hi - lo) * large; };
  const D = detail ? { flux: new Map(), file: new Map() } : null, m0 = detail ? Math.floor(detail.debut / MINUTE) : 0, serie = (M, a, m) => { let s = M.get(a); if (!s || m >= s.length) { const n = new Float32Array(Math.max(128, 2 * (s?.length || 0), m + 1)); if (s) n.set(s); M.set(a, (s = n)); } return s; };
  const note = (M, a, m, v) => { m -= m0; if (m >= 0 && m < HORIZON + 2) serie(M, a, m)[m] += v; }, borneFile = (q, s) => { const a = q.avant >= 0 ? q.avant : q.arc; note(D.file, a, Math.ceil(q.vient / MINUTE), s * q.v); note(D.file, a, Math.ceil(q.entre / MINUTE), -s * q.v); };
  /** Les voitures d'un paquet entrent une à une, au débit de la route : jamais plus que sa capacité, même sur une minute. */
  const passe = (q, s) => { const d = (q.v * 3600) / debit(q.arc), fin = q.entre + d; for (let t = q.entre; t < fin - 1e-6;) { const m = Math.floor(t / MINUTE + 1e-9), u = Math.min(fin, (m + 1) * MINUTE); note(D.flux, q.arc, m, (s * q.v * (u - t)) / d); t = u; } };
  /** Le paquet est au noeud q.n à l'heure t : arrivé, bloqué, ou il demande à entrer sur la route suivante. */
  function decide(q, t) {
    if (but.has(q.n)) { q.etat = 2; R.route -= q.p; R.arrives += q.p; R.parLieu.set(q.n, (R.parLieu.get(q.n) || 0) + q.p); R.fin = Math.max(R.fin, t); return; }
    const a = V.suit[q.n]; if (a < 0) { q.etat = 3; q.fige = t; R.bloques += q.p; return; }
    const e = a >> 1, entre = Math.max(t, libre.get(a) || 0); libre.set(a, entre + (q.v * 3600) / debit(a));
    Object.assign(q, { arc: a, vient: t, entre, arrive: entre + Q.secondes[e] }); H.pousse(q.arrive, q, ++q.version);
    if (D) { passe(q, 1); if (entre > t) borneFile(q, 1); }
    if (entre > t) { const w = R.attente.get(a) || { v: 0, s: 0, t: 0 }, n = ((entre - t) * debit(a)) / 3600; if (n > w.v) Object.assign(w, { v: n, s: entre - t, t }); R.attente.set(a, w); }
  }
  /** Tout ce qui se passe avant l'heure t1. */
  function avance(t1) {
    while (H.n && H.cle < t1) {
      const [t, q, w] = H.tire(); if (w !== q.version || q.etat > 1) continue;
      if (!q.etat) { if (V.T[q.n] === Infinity) { q.etat = 4; q.fige = t; R.bloques += q.p; continue; } q.etat = 1; R.route += q.p; R.dernier = Math.max(R.dernier, t); decide(q, t); continue; } // sans chemin, on reste chez soi : 4
      if (q.arc >= 0) { q.avant = q.arc; q.n = q.arc & 1 ? Q.A[q.arc >> 1] : Q.B[q.arc >> 1]; q.arc = -1; } // sinon il revient d'un demi-tour, il est déjà au carrefour
      decide(q, t);
    }
  }
  /** Des routes viennent de se fermer : ceux qui y étaient ou qui attendaient d'y entrer repartent du carrefour précédent. danger(e) : fermée par le danger, et non par l'utilisateur. */
  function ferme(t, E, danger) {
    V.ferme(E);
    const F = new Set(E); for (const e of E) { libre.delete(2 * e); libre.delete(2 * e + 1); }
    for (const q of X) {
      if (q.etat !== 1 || q.arc < 0 || !F.has(q.arc >> 1) || q.arrive <= t) continue;
      const dessus = q.entre <= t; if (D && !dessus) { passe(q, -1); borneFile(q, -1); q.entre = t; borneFile(q, 1); }
      if (dessus && danger(q.arc >> 1)) R.rejoints += q.p;
      q.n = q.arc & 1 ? Q.B[q.arc >> 1] : Q.A[q.arc >> 1]; q.arc = q.avant = -1; H.pousse(dessus ? 2 * t - q.entre : t, q, ++q.version); // demi-tour : le temps de revenir, puis une nouvelle décision
    }
  }
  /** Les chemins tiennent compte des files de l'heure t : les voitures suivantes prennent une autre route quand elle est plus rapide. */
  let deFiles = false;
  function devie(t) { const F = []; for (const [a, l] of libre) if (l - t > 30) F.push([a, l - t]); if (F.length || deFiles) V.refait(F); deFiles = F.length > 0; }
  /** Une coupure oblige à chercher plus loin que prévu : tout le réseau. */
  const elargit = coupees => { V = versAccueil(Q, cibles); V.ferme(coupees); deFiles = false; };
  return { R, D, m0, ferme, avance, devie, elargit, get fini() { return !H.n; } };
}

/**
 * Évacuation en voiture.
 * Q : réseau complété (preparees.completeReseau). G : [{ n, h (habitants), e (emplacements de camping), danger (heure où le danger touche ce lieu), ordre, abri (heure d'un contre-ordre) }]. cibles : [noeud]. coupes : [{ e, t, voulu }], dans l'ordre.
 * Rend { sims: { bas, retenu, haut, et les mêmes une heure plus tôt : basAvant... }, serie (hypothèse retenue, minute par minute), dernier (après cette heure, 5 % des gens au moins ne peuvent plus sortir), trafic, attente (files, les pires d'abord), bloques : [{ n, p, L: [[heure, gens]] }] }.
 */
export async function evacue(Q, G, cibles, coupes, { part, preparation, duree = 0, souffle = async () => true }) {
  const buts = [...new Set(cibles)], V = versAccueil(Q, buts), debut = Math.min(...G.map(g => g.ordre)), o = { part, preparation }, sims = {};
  const noeudsG = new Set(G.map(g => g.n)), limite = new Map(), voulu = new Map(coupes.map(q => [q.e, !!q.voulu]));
  const { U, nb } = utiles(Q, V, noeudsG); let large = false;
  for (const h of Object.keys(HYPOTHESES)) { sims[h] = convoi(Q, buts, U, G, h, { ...o, detail: h === 'retenu' ? { debut } : null }); sims[h + 'Avant'] = convoi(Q, buts, U, G, h, { ...o, decalage: true }); }
  const L = Object.values(sims), M = sims.retenu, S = { t: [], partir: [], route: [], arrives: [], bloques: [] };
  const pas = nb < 30000 ? 5 : 15, m1 = Math.floor(debut / MINUTE) + 240; // minutes entre deux regards sur les files ; plus rares après quatre heures
  let k = 0, vide = 0; const sansChemin = G.filter(g => V.T[g.n] === Infinity).length;
  for (let m = 0; m <= Math.ceil(debut / MINUTE) + HORIZON; m++) {
    const t = m * MINUTE, F = []; for (const s of L) s.avance(t);
    while (k < coupes.length && coupes[k].t <= t) F.push(coupes[k++].e);
    if (F.length) {
      const V0 = V.ferme(F); for (const [n, avant] of V0) if (noeudsG.has(n) && !limite.has(n)) limite.set(n, Math.max(0, t - avant));
      if (!large && detourLong(V, noeudsG, U)) { large = true; for (const s of L) s.elargit(coupes.slice(0, k).map(q => q.e)); }
      for (const s of L) s.ferme(t, F, e => !voulu.get(e));
    }
    if (m % (m < m1 ? pas : 3 * pas) === 0) for (const s of L) if (!s.fini) s.devie(t);
    if (t >= debut - MINUTE) { const r = M.R; S.t.push(t); S.route.push(r.route); S.arrives.push(r.arrives); S.bloques.push(r.bloques); S.partir.push(Math.max(0, r.partent - r.route - r.arrives)); }
    if (!M.fini) vide = S.t.length + 2;
    if (L.every(s => s.fini) && (k >= coupes.length || t > duree)) break;
    if (m % 20 === 19 && !(await souffle())) return null;
  }
  /** Heure après laquelle une part des gens ne peut plus sortir : leur dernière route se ferme, ou le danger est chez eux. */
  const Z = G.map(g => [Math.min(g.danger, limite.get(g.n) ?? Infinity), g.h + g.e * PAR_EMPLACEMENT]).sort((a, b) => a[0] - b[0]), tout = Z.reduce((s, z) => s + z[1], 0); let dernier = Infinity, s = 0;
  for (const [t, p] of Z) { s += p; if (s >= 0.05 * tout) { dernier = t; break; } }
  const resume = c => { const r = c.R; for (const q of r.X) { const d = G[q.g].danger; if (d < Infinity && (q.etat === 4 || q.t > d)) r.surpris += q.p; } return { partent: r.partent, voitures: r.voitures, arrives: r.arrives, route: r.route, bloques: r.bloques, rejoints: r.rejoints, surpris: r.surpris, fin: r.fin, dernierDepart: r.dernier, parLieu: [...r.parLieu] }; };
  const bloques = new Map(); for (const q of M.R.X) if (q.etat > 2) { const n = q.etat === 4 ? G[q.g].n : q.n; if (!bloques.has(n)) bloques.set(n, []); bloques.get(n).push([q.fige, q.p]); }
  return { sims: Object.fromEntries(Object.entries(sims).map(([n, c]) => [n, resume(c)])), debut, serie: S, dernier, sansChemin, trafic: trafic(Q, M, Math.min(vide, S.t.length)), attente: [...M.R.attente].map(([a, w]) => ({ a, ...w })).sort((x, y) => y.s * y.v - x.s * x.v), bloques: [...bloques].map(([n, L]) => ({ n, p: L.reduce((s, q) => s + q[1], 0), L })) };
}

/** Un des chemins libres sort-il des noeuds utiles ? */
function detourLong(V, noeuds, U) { for (const n of noeuds) if (V.T[n] < Infinity && !U[n]) return true; for (const n of noeuds) for (let q = n, i = 0; V.suit[q] >= 0 && i < 5000; i++) { q = V.bout(V.suit[q]); if (!U[q]) return true; } return false; }

/** Voitures entrées et voitures à l'arrêt, par arc et par minute, depuis la première minute de l'ordre. Une file plus longue que sa route remonte sur celle d'avant. */
function trafic(Q, M, n) {
  const { flux, file } = M.D, seuil = Math.max(1, M.R.voitures * 0.002), arcs = [...new Set([...flux.keys(), ...file.keys()])].filter(a => file.has(a) || flux.get(a).reduce((s, v) => s + v, 0) >= seuil), rang = new Map(arcs.map((a, i) => [a, i])), nm = Math.min(HORIZON + 2, n + 1), F = new Float32Array(arcs.length * nm), W = new Float32Array(arcs.length * nm), place = arcs.map(a => Math.max(1, (Q.L[a >> 1] * Q.classes[Q.classe[a >> 1]].voies) / 7)), avant = arcs.map(() => []);
  const total = arcs.map(a => (flux.get(a) || []).reduce((s, v) => s + v, 0)), deb = a => (a & 1 ? Q.B[a >> 1] : Q.A[a >> 1]), bout = a => (a & 1 ? Q.A[a >> 1] : Q.B[a >> 1]), parBout = new Map(); arcs.forEach((a, i) => { const b = bout(a); if (!parBout.has(b)) parBout.set(b, []); parBout.get(b).push(i); });
  arcs.forEach((a, i) => { avant[i] = (parBout.get(deb(a)) || []).filter(j => arcs[j] !== (a ^ 1)).sort((x, y) => total[y] - total[x]); });
  arcs.forEach((a, i) => { const f = flux.get(a), w = file.get(a); let s = 0; for (let m = 0; m < nm; m++) { if (f) F[i * nm + m] = f[m] || 0; if (w) s += w[m] || 0; W[i * nm + m] = s < 1e-3 ? 0 : s; } });
  for (let m = 0; m < nm; m++) for (let i = 0; i < arcs.length; i++) { let j = i, tour = 0; while (W[j * nm + m] > place[j] && avant[j].length && tour++ < 300) { const plus = W[j * nm + m] - place[j]; W[j * nm + m] = place[j]; j = avant[j][0]; W[j * nm + m] += plus; } }
  return { arcs: Int32Array.from(arcs), m0: M.m0, nm, flux: F, file: W, rang };
}

// ── à pied ──
/** Vitesse sur une pente, par rapport au plat (Tobler, 1993, symétrique : on monte et on descend). */
const allure = pente => Math.max(0.15, Math.exp(-3.5 * Math.abs(pente)));
export const DETOUR = 1.2; // les murs et les jardins qu'on contourne
/** Terrain où l'on marche : ni mer, ni étang, ni grande rivière, sauf sur une route (pont). ponts : cases traversées par une route. Les morceaux de moins de deux hectares, coupés du reste (banc de sable, digue), n'en sont pas. */
export function marchable(D, ponts) {
  const M = new Uint8Array(D.nx * D.ny); for (let k = 0; k < M.length; k++) M[k] = ponts[k] || !(D.mer[k] || D.veg[k] === 103 || aireKm2(D.aire[k]) > 20 || D.z[k] > 3500) ? 1 : 0;
  const vu = new Uint8Array(M.length), min = 20000 / (D.dx * D.dx);
  for (let k0 = 0; k0 < M.length; k0++) { if (!M[k0] || vu[k0]) continue; const P = [k0], C = []; vu[k0] = 1; while (P.length) { const k = P.pop(), i = k % D.nx, j = (k / D.nx) | 0; if (C.length < min) C.push(k); for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const q = k + b * D.nx + a; if (i + a >= 0 && i + a < D.nx && j + b >= 0 && j + b < D.ny && M[q] && !vu[q]) { vu[q] = 1; P.push(q); } } } if (C.length < min) for (const k of C) M[k] = 0; }
  return M;
}
/** Les hauteurs où l'on est à l'abri : au moins « haut » mètres, jamais touchées par le danger, et assez grandes (4 hectares) pour y tenir. */
export function hauteurs(D, M, haut, touche) {
  const N = D.nx * D.ny, vu = new Uint8Array(N), bon = k => M[k] && D.z[k] >= haut && !touche(k), L = [];
  for (let k0 = 0; k0 < N; k0++) {
    if (vu[k0] || !bon(k0)) continue; const P = [k0], C = []; vu[k0] = 1;
    while (P.length) { const k = P.pop(), i = k % D.nx; C.push(k); for (const [q, ok] of [[k + 1, i < D.nx - 1], [k - 1, i > 0], [k + D.nx, k + D.nx < N], [k - D.nx, k >= D.nx]]) if (ok && !vu[q] && bon(q)) { vu[q] = 1; P.push(q); } }
    if (C.length * D.dx * D.dx >= 40000) for (const k of C) L.push(k);
  }
  return L;
}
/** Secondes de marche de chaque case jusqu'au lieu sûr le plus proche, et la case suivante. vitesse : m/s sur le plat. */
export function marche(D, M, cibles, vitesse) {
  const N = D.nx * D.ny, T = new Float64Array(N).fill(Infinity), suit = new Int32Array(N).fill(-1), H = tas();
  for (const k of cibles) { T[k] = 0; H.pousse(0, k); }
  while (H.n) { const [c, k] = H.tire(); if (c > T[k]) continue; const i = k % D.nx, j = (k / D.nx) | 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { if ((!a && !b) || i + a < 0 || j + b < 0 || i + a >= D.nx || j + b >= D.ny) continue; const q = k + b * D.nx + a; if (!M[q]) continue; const l = Math.hypot(a, b) * D.dx, v = c + (l * DETOUR) / (vitesse * allure((D.z[k] - D.z[q]) / l)); if (v < T[q]) { T[q] = v; suit[q] = k; H.pousse(v, q); } } }
  return { T, suit };
}
/**
 * Évacuation à pied. G : [{ k (case), h, e, danger, ordre, abri }]. touche : heure où le danger est sur la case k. Rend la même forme que evacue, sans trafic, avec chemins : [{ p (gens), k : [cases], t : [secondes de marche] }].
 */
export function aPied(D, M, G, cibles, { part, preparation, vitesse, touche }) {
  const { T, suit } = marche(D, M, cibles, vitesse), debut = Math.min(...G.map(g => g.ordre)), U = 40, sims = {};
  const chemin = k => { const C = [k], t = [0]; while (suit[k] >= 0) { const q = suit[k]; t.push(T[C[0]] - T[q]); C.push(q); k = q; } return { C, t }; };
  const chemins = G.map(g => (T[g.k] < Infinity ? chemin(g.k) : null)), delais = Array.from({ length: U }, (_, u) => delaiDepart((u + 0.5) / U, preparation));
  let S = null; const P = Object.keys(HYPOTHESES).flatMap(h => [[h, 0], [h + 'Avant', 1]]);
  for (const [nom, tot] of P) {
    const h = nom.replace('Avant', ''), p = partDe(part, h), r = { partent: 0, voitures: 0, arrives: 0, route: 0, bloques: 0, rejoints: 0, surpris: 0, fin: 0, dernierDepart: 0, parLieu: [] }, E = [];
    G.forEach((g, i) => {
      if (!(g.ordre < Infinity)) return; const t0 = g.ordre - (tot ? Math.min(AVANCE, g.ordre) : 0), gens = ((g.h + g.e * PAR_EMPLACEMENT) * p) / U, c = chemins[i];
      for (const d of delais) { const t = t0 + d; if (t > g.abri) continue; r.partent += gens; if (t > g.danger) r.surpris += gens; if (!c) { r.bloques += gens; E.push([Infinity, Infinity, gens]); continue; } const a = t + T[g.k]; r.arrives += gens; r.fin = Math.max(r.fin, a); r.dernierDepart = Math.max(r.dernierDepart, t); E.push([t, a, gens]); if (t <= g.danger && c.C.some((k, q) => t + c.t[q] > touche(k))) r.rejoints += gens; }
    });
    if (nom === 'retenu') { S = { t: [], partir: [], route: [], arrives: [], bloques: [] }; const n = Math.ceil((r.fin - debut) / MINUTE) + 2; for (let m = -1; m <= Math.max(1, n); m++) { const t = (Math.floor(debut / MINUTE) + m) * MINUTE; if (t < 0) continue; let a = 0, b = 0, c = 0; for (const [x, y, g] of E) if (y <= t) c += g; else if (x <= t) b += g; else a += g; S.t.push(t); S.partir.push(a); S.route.push(b); S.arrives.push(c); S.bloques.push(r.bloques); } }
    sims[nom] = r;
  }
  const Z = G.map((g, i) => { let l = g.danger; const c = chemins[i]; if (!c) l = 0; else c.C.forEach((k, q) => { l = Math.min(l, touche(k) - c.t[q]); }); return [Math.max(0, l), g.h + g.e * PAR_EMPLACEMENT]; }).sort((a, b) => a[0] - b[0]), tout = Z.reduce((s, z) => s + z[1], 0); let dernier = Infinity, s = 0; for (const [t, p] of Z) { s += p; if (s >= 0.05 * tout) { dernier = t; break; } }
  const O = G.flatMap((g, i) => (chemins[i] ? [[T[g.k], g.h + g.e * PAR_EMPLACEMENT, chemins[i].t.length]] : [])).sort((a, b) => a[0] - b[0]), somme = O.reduce((s, o) => s + o[1], 0), quantile = u => { let s = 0; for (const o of O) { s += o[1]; if (s >= u * somme) return o[0]; } return 0; };
  return { sims, debut, serie: S, dernier, sansChemin: chemins.filter(c => !c).length, bloques: G.flatMap((g, i) => (chemins[i] ? [] : [{ k: g.k, p: (g.h + g.e * PAR_EMPLACEMENT) * partDe(part, 'retenu') }])), chemins: G.flatMap((g, i) => (chemins[i] ? [{ p: (g.h + g.e * PAR_EMPLACEMENT) * partDe(part, 'retenu'), ordre: g.ordre, abri: g.abri, k: chemins[i].C, t: chemins[i].t }] : [])), temps: { milieu: quantile(0.5), long: quantile(1) } };
}

// ── qui part ──
/** Regroupe des lieux en au plus un point par noeud (ou par case), par heure d'ordre. */
export function regroupe(P, cle) { const M = new Map(); for (const p of P) { const c = p[cle] + '_' + p.z, q = M.get(c); if (!q) M.set(c, { ...p }); else { q.h += p.h; q.e += p.e; q.danger = Math.min(q.danger, p.danger); } } return [...M.values()]; }
/** Heure où le danger est à moins de « rayon » mètres d'un point ; Infinity s'il n'y vient pas. Z : { x0, y0, nx, ny, dx, t }. */
export function dangerEn(Z, x, y, rayon) {
  if (!Z) return Infinity; const u = (x - Z.x0) / Z.dx, v = (y - Z.y0) / Z.dx, r = rayon / Z.dx, m = Math.ceil(r), i = Math.floor(u), j = Math.floor(v); let t = Infinity;
  for (let b = Math.max(0, j - m); b <= Math.min(Z.ny - 1, j + m); b++) for (let a = Math.max(0, i - m); a <= Math.min(Z.nx - 1, i + m); a++) if ((a - i) ** 2 + (b - j) ** 2 <= r * r + 1e-9 && Z.t[b * Z.nx + a] < t) t = Z.t[b * Z.nx + a];
  return t;
}
