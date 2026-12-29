// Les simulations dans le monde du jeu : un travailleur calcule, ce module fait monter l'eau, avancer le feu, trembler l'image et barre les routes.
import * as nappe from './vue/nappe.js';
import * as feu3d from './vue/feu3d.js';
import * as surcouche from './vue/surcouche.js';
import * as coupures from './vue/coupures.js';
import { ici, vaVoir, enVue } from './vue/ou.js';
import { RISQUES, TETE } from './ui/scenarios.js';
import { danger } from './calcul/bilan.js';
import { communeEn } from '../../jeu/src/interface/donnees.js';

/** L'état du scénario affiché. etat : repos, calcul, fini. */
export const E = { J: null, risque: null, commune: null, point: null, id: 0, D: null, lit: null, images: [], duree: 0, t: 0, lecture: false, vitesse: 3600, max: null, feu: null, bilan: null, routes: null, seisme: null, chantier: null, mode: 'reel', etat: 'repos', part: 0, serie: [], vent: [0, 320], suivi: null, demande: null, rue: null, message: '', valeurs: Object.fromEntries(RISQUES.map(r => [r.id, Object.fromEntries(r.champs.map(c => [c.id, c.v]))])) };
globalThis.__R = E;
const dit = () => E.J?.bus.emet('simulation');

// ── travailleurs : un pour la simulation, un pour les projets, pour que l'un n'arrête pas l'autre ──
export function travailleur(recoit) {
  const W = new Worker(__TRAVAILLEUR_RISQUES__), attente = []; let pret = false;
  W.onerror = e => recoit({ type: 'erreur', message: 'Le calcul ne peut pas démarrer (' + (e.message || 'travailleur') + ').' });
  W.onmessage = ({ data: m }) => { if (m.type === 'pret') { pret = true; for (const q of attente.splice(0)) W.postMessage(q); } else recoit(m); };
  W.postMessage({ type: 'base', base: document.baseURI });
  return m => (pret ? W.postMessage(m) : attente.push(m));
}
let envoie = null;
const recoit = m => { if (m.id !== undefined && m.id !== E.id) return; RECOIT[m.type]?.(m); };
export const eauDe = id => ['crue', 'submersion', 'tsunami'].includes(id);

const RECOIT = {
  domaine(m) {
    E.D = m.D; E.lit = m.lit; E.duree = m.duree; E.niveaux = m.niveaux || null; E.suivi = m.suivi; E.t = 0;
    if (eauDe(E.risque.id)) nappe.ouvre(E.J, E.D, { mer: { crue: 0, submersion: 0.75, tsunami: 1 }[E.risque.id] });
    E.lecture = E.risque.id !== 'route';
    dit();
  },
  image(m) {
    if (!E.images.length) { E.plein = new Uint8Array(m.h.length); for (let k = 0; k < m.h.length; k++) if (m.h[k] > 5 || E.D.mer[k]) E.plein[k] = 1; }
    let n = 0; for (let k = 0; k < m.h.length; k++) if (m.h[k] > 10 && !E.plein[k]) n++;
    E.images.push({ t: m.t, h: m.h, v: m.v }); E.serie.push([m.t, (n * E.D.dx * E.D.dx) / 1e6]); E.part = m.part;
  },
  rue(m) { E.rue = m.rue; dit(); },
  fin(m) { E.max = m.max; E.bilan = m.bilan; fini(); if (!E.sansVol) voirPres(); },
  feu(m) {
    E.feu = m; E.bilan = m.bilan; E.duree = m.duree;
    feu3d.ouvre(E.J, E.D, m);
    fini(); if (!E.sansVol) voirPres();
  },
  seisme(m) { E.seisme = m; E.duree = Math.max(8, ...[0, E.D.nx - 1, E.D.nx * (E.D.ny - 1), E.D.nx * E.D.ny - 1].map(k => m.arrivee[k])) + 4; E.mode = 'dommage'; fini(); },
  chantier(m) { E.chantier = m; E.mode = 'reel'; coupures.pose(E.J, m.traces.map(t => ({ ...t, t: -1 })), m.detour?.traces); fini(); if (!E.sansVol) voirPres(); },
  routes(m) { E.routes = m; if (!m.erreur) coupures.pose(E.J, m.traces); dit(); },
  erreur(m) { console.error(m.pile || m.message); E.etat = 'repos'; E.message = m.message.length < 140 ? m.message : 'Le calcul a échoué.'; dit(); },
};
function fini() { E.part = 1; E.etat = 'fini'; habille(); dit(); }

// ── ce que montrent les couleurs ──
const BLEUS = [['#b6d5f8', 0.8], ['#6aabf1', 0.85], ['#257de0', 0.88], ['#1757ac', 0.9], ['#0e3d7e', 0.92]], ORANGES = [['#fbe3c8', 0.75], ['#f7b27a', 0.8], ['#e76624', 0.85], ['#a33a06', 0.9], ['#5e1f00', 0.92]], VIOLETS = [['#3d2a96', 0.88], ['#6a4ce2', 0.85], ['#9887ef', 0.82], ['#c4b9f7', 0.78], ['#e7e2fc', 0.75]];
const TROIS = [['#257de0', 0.8], ['#f47230', 0.85], ['#00b894', 0.8]];
export const heures = s => (s < 90 ? `${Math.round(s)} s` : s < 5400 ? `${Math.round(s / 60)} min` : `${Math.floor(s / 3600)} h${s % 3600 >= 60 ? ' ' + String(Math.floor((s % 3600) / 60)).padStart(2, '0') : ''}`);
const sec = k => (E.plein[k] ? 0 : E.max.h[k]); // hauteur maximale hors eau permanente
/** Chaque mode : { nom, titre, textes, c (couleurs), si(risque), lis(case) → classe, nappe: 0..2 } */
export const MODES = {
  reel: { nom: 'Comme en vrai', si: r => r !== 'seisme' },
  hauteur: { nom: 'Hauteur d’eau', titre: 'Hauteur d’eau à cet instant', note: r => (r === 'tsunami' ? 'En mer : clair, plus haut que la normale ; violet, plus bas.' : ''), si: eauDe, nappe: 1, seuils: [0.5, 1, 2, 4], c: BLEUS, textes: ['moins de 0,5 m', '0,5 à 1 m', '1 à 2 m', '2 à 4 m', 'plus de 4 m'] },
  max: { nom: 'Hauteur la plus forte', titre: 'Hauteur d’eau la plus forte', si: r => eauDe(r) && E.max, c: BLEUS, textes: ['moins de 0,5 m', '0,5 à 1 m', '1 à 2 m', '2 à 4 m', 'plus de 4 m'], lis: k => { const h = sec(k); return h < 0.1 ? 0 : h < 0.5 ? 1 : h < 1 ? 2 : h < 2 ? 3 : h < 4 ? 4 : 5; } },
  danger: { nom: 'Danger pour les gens', titre: 'Danger (hauteur et vitesse)', si: r => eauDe(r) && E.max && E.demande?.methode !== 'statique', c: ORANGES.slice(0, 4), textes: ['gênant', 'enfants et voitures emportés', 'adultes emportés', 'bâtiments menacés'], lis: k => (sec(k) < 0.1 ? 0 : danger(sec(k), E.max.dv[k])) },
  vitesse: { nom: 'Vitesse de l’eau', titre: 'Vitesse de l’eau à cet instant', si: r => eauDe(r) && E.demande?.methode !== 'statique', nappe: 2, seuils: [0.2, 0.5, 1, 2], c: ORANGES, textes: ['lente, moins de 0,2 m/s', '0,2 à 0,5 m/s', 'rapide, 0,5 à 1 m/s', '1 à 2 m/s', 'plus de 2 m/s'] },
  intensite: { nom: 'Puissance du feu', titre: 'Puissance du front (kW/m)', si: r => r === 'incendie', c: ORANGES, textes: ['moins de 500', '500 à 2 000', '2 000 à 4 000, limite au sol', '4 000 à 10 000', 'plus de 10 000, hors de contrôle'], lis: k => { if (E.feu.t[k] === Infinity) return 0; const i = E.feu.I[k]; return i < 500 ? 1 : i < 2000 ? 2 : i < 4000 ? 3 : i < 10000 ? 4 : 5; } },
  arrivee: { nom: 'Heure d’arrivée', titre: 'Arrive avant', si: r => (eauDe(r) && E.max && E.demande?.methode !== 'statique') || r === 'incendie', c: VIOLETS, textes: () => [1, 2, 3, 4, 5].map(i => heures((E.duree * i) / 5)), lis: k => { const t = E.feu ? E.feu.t[k] : sec(k) < 0.1 ? Infinity : E.max.ta[k]; return t < Infinity ? Math.min(5, 1 + Math.floor((t / E.duree) * 5)) : 0; }, temps: k => (E.feu ? E.feu.t[k] : E.max.ta[k]) / 3600 },
  fourchette: { nom: 'Prudent ou sévère', titre: 'Surface brûlée', si: r => r === 'incendie', c: [['#e76624', 0.85], ['#fbd2ac', 0.75]], textes: ['dans les deux hypothèses', 'dans une seule'], lis: k => { const a = E.feu.t[k] < Infinity, b = E.feu.autre[k] < Infinity; return a && b ? 1 : a || b ? 2 : 0; } },
  etat: { nom: 'Carte de l’État', titre: 'Carte officielle (TRI)', si: r => eauDe(r) && E.D?.officiel && E.max, c: BLEUS.slice(0, 4), textes: ['moins de 0,5 m', '0,5 à 1 m', '1 à 2 m', 'plus de 2 m'], lis: k => E.D.officiel[k] },
  ecart: { nom: 'Calcul contre État', titre: 'Zone sous l’eau', si: r => eauDe(r) && E.D?.officiel && E.max, c: TROIS, textes: ['dans les deux', 'dans le calcul seulement', 'dans la carte de l’État seulement'], lis: k => { const a = sec(k) > 0.1, b = E.D.officiel[k] > 0; return a && b ? 1 : a ? 2 : b && !E.plein[k] ? 3 : 0; } },
  dommage: { nom: 'Logements abîmés', titre: 'Logements inutilisables, par quartier de 200 m', si: r => r === 'seisme', c: ORANGES.map(([h], i) => [h, [0.12, 0.6, 0.7, 0.8, 0.85][i]]), textes: ['moins de 1 %', '1 à 3 %', '3 à 10 %', '10 à 25 %', 'plus de 25 %'], lis: k => E.seisme.classe[k], temps: k => E.seisme.arrivee[k] },
  mmi: { nom: 'Force ressentie', titre: 'Intensité (EMS-98)', si: r => r === 'seisme', c: VIOLETS.slice().reverse(), textes: ['moins de V', 'V, fort', 'VI, dégâts légers', 'VII, dégâts', 'VIII et plus'], lis: k => Math.min(5, Math.max(1, Math.round(E.seisme.I[k]) - 3)), temps: k => E.seisme.arrivee[k] },
  allonge: { nom: 'Accès à l’hôpital', titre: 'Trajet vers l’hôpital', si: r => r === 'route' && E.chantier, c: [['#fbe3c8', 0], ['#f7b27a', 0.8], ['#e76624', 0.85], ['#a33a06', 0.9], ['#5e1f00', 0.95]], textes: [null, '1 à 5 min de plus', '5 à 15 min de plus', 'plus de 15 min de plus', 'coupé'], lis: k => E.chantier.allonge[k] },
};
export const modesPossibles = () => (E.D ? Object.entries(MODES).filter(([, m]) => m.si(E.risque.id)) : []);
export function habille(mode = E.mode) {
  if (!E.D) return;
  E.mode = MODES[mode]?.si(E.risque.id) ? mode : modesPossibles()[0][0];
  const M = MODES[E.mode];
  if (eauDe(E.risque.id)) { nappe.visible(!M.lis); nappe.analyse(M.nappe || 0, M.seuils, M.c); }
  if (E.mode === 'reel' && E.feu) surcouche.pose(E.D, 2, (v, k) => { if (E.feu.t[k] < Infinity) { v[0] = E.feu.t[k] / 3600; v[1] = Math.min(1, E.feu.I[k] / 15000); v[3] = 1; } else v[0] = E.duree / 3600 + 1; });
  else if (M.lis) { surcouche.palette(M.c); surcouche.pose(E.D, M.temps ? 3 : 1, (v, k) => { v[2] = M.lis(k); if (M.temps) v[0] = M.temps(k); }); }
  else surcouche.efface();
  dit();
}
export const legende = () => { const M = MODES[E.mode]; if (!E.D || !M?.titre) return null; const T = typeof M.textes === 'function' ? M.textes() : M.textes; return { titre: M.titre, note: M.note?.(E.risque.id) || '', lignes: T.map((t, i) => [t, M.c[i][0]]).filter(l => l[0]) }; };

// ── actions ──
const COTE = ['66017', '66021', '66037', '66168', '66171', '66180', '66182', '66212', '66008', '66016', '66048', '66053', '66148', '66002', '66172', '66189', '66065'];
/** Rectangle du calcul : la commune et ses abords, borné pour rester rapide. */
function cadre() {
  const r = E.risque.id, B = E.commune.boites, x0 = Math.min(...B.map(b => b[0])), x1 = Math.max(...B.map(b => b[2])), y0 = Math.min(...B.map(b => b[1])), y1 = Math.max(...B.map(b => b[3]));
  let cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, m = { crue: 2500, submersion: 1500, tsunami: 1500, incendie: 0, seisme: 1000, route: 5000 }[r], w = Math.max(9000, x1 - x0 + 2 * m), h = Math.max(9000, y1 - y0 + 2 * m);
  if (r === 'incendie') { const V = E.valeurs.incendie, a = ((+V.vient + 180) * Math.PI) / 180; w = h = Math.max(12000, Math.min(30000, 7000 + V.duree * V.vent * 70)); cx = E.point[0] + Math.sin(a) * w * 0.25; cy = E.point[1] + Math.cos(a) * h * 0.25; }
  if (r === 'tsunami') { const e = 714000, g = Math.min(x0 - 1000, e - 14000); w = e - g; cx = (e + g) / 2; h = Math.min(h, 15000); }
  if (r === 'crue') {
    w = Math.min(w, 20000); h = Math.min(h, 16000);
    // une grande commune dépasse le cadre permis : il se cale sur le lieu regardé
    const p = E.lieu, borne = (v, a, b) => Math.min(Math.max(a, b), Math.max(Math.min(a, b), v)); cx = borne(cx, p.x - w / 2 + 2500, p.x + w / 2 - 2500); cy = borne(cy, p.y - h / 2 + 2500, p.y + h / 2 - 2500);
  }
  if (r === 'route') { cx = E.point[0]; cy = E.point[1]; w = h = 24000; }
  return [cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2].map(v => Math.round(v / 50) * 50);
}
export function nettoie() {
  nappe.ferme(E.J); feu3d.ferme(E.J); surcouche.efface(); coupures.vide(E.J);
  Object.assign(E, { D: null, lit: null, images: [], serie: [], max: null, feu: null, bilan: null, routes: null, seisme: null, chantier: null, t: 0, part: 0, lecture: false, etat: 'repos', suivi: null, niveaux: null, rue: null, message: '', fini: false });
}
export const veutPoint = (r = E.risque) => !!r && (!!r.point || !!r.besoinPoint?.(E.valeurs[r.id]));
/** Choisit un risque ; le lieu est celui qu'on regarde. */
export function choisis(id) { arrete(); E.risque = RISQUES.find(r => r.id === id) || null; E.point = null; dit(); }
/** Lance le calcul pour la commune regardée. sansVol : la caméra ne bouge pas (projet). lieu : { x, y } à la place de l'endroit regardé. */
export function lance({ sansVol = false, lieu = null } = {}) {
  const r = E.risque, f = E.valeurs[r.id], p = lieu || ici(), garde = E.point;
  arrete();
  E.point = garde;
  E.lieu = p; E.sansVol = sansVol;
  if (veutPoint() && !E.point) E.point = [p.x, p.y];
  const ou = E.point && veutPoint() ? { x: E.point[0], y: E.point[1] } : p;
  E.commune = communeEn(ou.x, ou.y) || (r.id === 'tsunami' || r.id === 'submersion' ? communeEn(ou.x - 1500, ou.y) : null);
  if (!E.commune) { E.message = 'Ce lieu est hors du département. Déplace la vue, puis relance.'; return dit(); }
  if ((r.id === 'submersion' || r.id === 'tsunami') && !(E.commune.x > 693500 && COTE.includes(E.commune.i))) { E.message = `${E.commune.n} ne touche pas la mer. Va sur la côte, puis relance.`; return dit(); }
  E.demande = r.demande(f, E); E.vitesse = r.id === 'tsunami' ? 120 : r.vitesse; E.etat = 'calcul'; E.lance = true; E.id++; E.mode = 'reel';
  if (r.id === 'incendie') E.vent = [f.vent, +f.vient];
  (envoie ||= travailleur(recoit))({ type: 'calcule', risque: r.id, cadre: cadre(), id: 0, ...E.demande });
  dit();
}
/** Les routes coupées arrivent après le bilan : on arrête aussi un calcul dont l'image est déjà finie. */
export function arrete() { if (E.lance) { E.lance = false; E.id++; envoie?.({ type: 'arrete' }); } nettoie(); dit(); }
export const regle = t => { E.t = Math.min(E.duree, Math.max(0, t)); };
export function lecture(oui = !E.lecture) { if (oui && E.t >= E.duree) E.t = 0; E.lecture = oui; dit(); }

/** L'endroit à regarder : le front du feu à cette heure, sinon une rue du quartier le plus touché. */
export function sujet() {
  if (E.feu) {
    const O = feu3d.ordre(), D = E.D; if (!O?.length) return null;
    const a = ((E.vent[1] + 180) * Math.PI) / 180, vx = Math.sin(a), vy = Math.cos(a); let k = O[0], m = -1e9;
    for (let i = 0, p = Math.max(1, (O.length / 4000) | 0); i < O.length && E.feu.t[O[i]] <= Math.max(E.t, 900); i += p) { const s = (O[i] % D.nx) * vx + ((O[i] / D.nx) | 0) * vy; if (s > m) { m = s; k = O[i]; } }
    return { x: D.x0 + ((k % D.nx) + 0.5) * D.dx, y: D.y0 + (((k / D.nx) | 0) + 0.5) * D.dx, a: Math.atan2(vy, vx) + Math.PI - 0.5 };
  }
  if (E.rue && (E.bilan?.foyer || E.chantier)) return E.rue;
  if (E.bilan?.foyer) return { ...E.bilan.foyer, a: Math.PI / 2 + 0.6 };
  if (E.chantier) { const t = E.chantier.traces[0]; return { x: t.x, y: t.y }; }
  return E.lieu;
}
export function voirPres() { const s = sujet(); if (s) vaVoir(s, E.feu ? { d: 650, e: 20 } : { d: 260, e: 22 }); }
/** Prend du recul, en restant de biais : le relief se lit, ce n'est pas une carte à plat. */
export function voirTout() { const s = sujet(); if (s && enVue()) E.J.explore.vole({ x: s.x, y: s.y, d: E.feu ? 3600 : 2600, e: 0.52 }); }

/** Cote de l'eau à un endroit, à l'heure montrée ; undefined à sec. Les véhicules du jeu s'en servent. */
let imageDe = -1, imageNo = 0;
export function coteEau(x, y) {
  const D = E.D; if (!D || !E.images.length || !E.lit) return undefined;
  const i = Math.floor((x - D.x0) / D.dx), j = Math.floor((y - D.y0) / D.dx); if (i < 0 || j < 0 || i >= D.nx || j >= D.ny) return undefined;
  if (imageDe !== E.t) { imageDe = E.t; const n = E.images.findIndex(q => q.t >= E.t); imageNo = n < 0 ? E.images.length - 1 : n; }
  const k = j * D.nx + i, im = E.images[Math.min(imageNo, E.images.length - 1)]; return im.h[k] > 5 && !E.plein[k] ? E.lit[k] + im.h[k] / 100 : undefined;
}
/** Le sol tremble à l'arrivée des ondes, là où l'on est : amplitude selon l'intensité, dix secondes. */
const calme = matchMedia('(prefers-reduced-motion: reduce)').matches;
function secousse(J, t) {
  const S = E.seisme, D = E.D; if (!S || calme || !E.lecture) return;
  const p = ici(), k = Math.floor((p.y - D.y0) / D.dx) * D.nx + Math.floor((p.x - D.x0) / D.dx), age = E.t - S.arrivee[k]; if (!(age > 0 && age < 10)) return;
  const a = Math.min(1.2, 0.05 * 2 ** (S.I[k] - 5)) * Math.min(1, age * 2) * Math.exp(-age / 3.5), h = enVue() ? J.explore.vue.d / 260 : 0.35, w = t / 1000;
  J.camera.position.x += a * h * (Math.sin(w * 41) + Math.sin(w * 67 + 1)); J.camera.position.y += a * h * 0.7 * Math.sin(w * 53 + 2); J.camera.position.z += a * h * (Math.sin(w * 37 + 4) + Math.sin(w * 71));
  J.camera.updateMatrixWorld();
}

export function init(J) { E.J = J; J.monde.crue = coteEau; }
export function maj(J, dt, t) {
  if (!E.D) return;
  const reel = Math.min(0.2, J.dtReel || dt);
  if (E.lecture) {
    const limite = E.images.length ? E.images.at(-1).t : E.duree;
    E.t = Math.min(limite, E.t + (E.niveaux ? reel * 1.6 : reel * E.vitesse));
    if (E.t >= E.duree && E.etat === 'fini') { E.lecture = false; dit(); }
  }
  if (E.images.length) nappe.montre(E.images, E.lit, E.t);
  nappe.maj(J, dt);
  if (E.feu) feu3d.maj(J, dt, E.mode === 'reel' ? E.t : -1, E.vent);
  surcouche.heure(E.seisme ? E.t : E.t / 3600);
  surcouche.maj(J);
  coupures.maj(J, E.risque.id === 'route' ? 0 : E.t, t);
  secousse(J, t);
}
export { TETE };
