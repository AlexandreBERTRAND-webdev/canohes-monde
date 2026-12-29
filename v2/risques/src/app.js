// Outil d'étude des risques : même territoire 3D que le jeu, sans rien du jeu. Un travailleur calcule, cette page montre.
import * as surcouche from './vue/surcouche.js'; // avant toute matière
import * as scene from '../../jeu/src/rendu/scene.js';
import * as monde from '../../jeu/src/noyau/monde.js';
import * as ciel from '../../jeu/src/rendu/ciel.js';
import * as routes from '../../jeu/src/rendu/routes.js';
import * as batiments from '../../jeu/src/rendu/batiments.js';
import * as terrain from '../../jeu/src/rendu/terrain.js';
import * as vegetation from '../../jeu/src/rendu/vegetation.js';
import * as eau from '../../jeu/src/rendu/eau.js';
import * as lointain from '../../jeu/src/rendu/lointain.js';
import * as monuments from '../../jeu/src/objets/monuments.js';
import { bus } from '../../jeu/src/noyau/bus.js';
import { lisSur } from '../../jeu/src/noyau/fichiers.js';
import * as camera from './vue/camera.js';
import * as nappe from './vue/nappe.js';
import * as feu3d from './vue/feu3d.js';
import * as traces from './vue/traces.js';
import { RISQUES } from './ui/scenarios.js';
import { danger } from './calcul/bilan.js';
import * as ui from './ui/ui.js';

const prm = new URLSearchParams(location.search), tactile = matchMedia('(pointer: coarse)').matches, niveau = scene.niveauDepart(prm, tactile), N = scene.NIVEAUX;
const J = (window.__J = {
  prm, bus: bus(), patience: 90000, options: { heure: 10.5, tramontane: true }, charge: true, pause: false, etapes: [], entrees: {}, auto: { actif: false }, objets: {},
  qualite: { niveau, tactile, ombres: niveau > 0, pixel: Math.min(devicePixelRatio || 1, N.pixel[niveau]), rayon: N.rayon[niveau], rayonLeger: N.rayonLeger[niveau] },
  joueur: { mode: 'exploration', x: 690600, y: 6177600, z: 30, cap: Math.PI / 2, v: 0, dir: 0, tangage: 0, roulis: 0, hauteurSol: 3000, auSol: false },
});
if (prm.has('heure')) J.options.heure = +prm.get('heure');
const lisFichier = window.fetch.bind(window);
window.fetch = (a, o) => (o || typeof a !== 'string' || /^\w+:/.test(a) || (!J.charge && a.endsWith('p.jpg')) ? lisFichier(a, o) : lisSur(lisFichier, a, () => {}));

const MODULES = [ciel, lointain, terrain, eau, vegetation, routes, batiments, monuments];
/** L'état du scénario affiché. */
export const E = { J, risque: RISQUES[0], commune: null, communes: [], point: null, id: 0, D: null, lit: null, images: [], duree: 0, t: 0, lecture: false, vitesse: 3600, max: null, feu: null, bilan: null, routes: null, seisme: null, chantier: null, mode: 'hauteur', etat: 'repos', part: 0, serie: [], quatre: false, vent: [0, 320], suivi: null, demande: null };
window.__R = E;

const W = new Worker(__TRAVAILLEUR_RISQUES__);
W.onerror = e => { E.etat = 'erreur'; ui.message('Le calcul ne peut pas démarrer (' + (e.message || 'travailleur') + ').'); };
const attend = {};
W.onmessage = ({ data: m }) => { if (m.type === 'pret') return attend.pret(m); if (m.id !== undefined && m.id !== E.id) return; RECOIT[m.type]?.(m); };

const RECOIT = {
  domaine(m) {
    E.D = m.D; E.lit = m.lit; E.duree = m.duree; E.niveaux = m.niveaux || null; E.suivi = m.suivi; E.t = 0;
    Object.assign(camera.lieu, { x: m.D.x0 + (m.D.nx * m.D.dx) / 2, y: m.D.y0 + (m.D.ny * m.D.dx) / 2, taille: Math.min(16000, Math.max(m.D.nx, m.D.ny) * m.D.dx) });
    if (E.risque.id === 'route') Object.assign(camera.lieu, { x: E.point[0], y: E.point[1], taille: 5000 });
    if (['crue', 'submersion', 'tsunami'].includes(E.risque.id)) nappe.ouvre(J, E.D, { mer: { crue: 0, submersion: 0.75, tsunami: 1 }[E.risque.id] });
    E.lecture = true;
    ui.rafraichis();
  },
  image(m) {
    if (!E.images.length) { E.plein = new Uint8Array(m.h.length); for (let k = 0; k < m.h.length; k++) if (m.h[k] > 5 || E.D.mer[k]) E.plein[k] = 1; }
    let n = 0; for (let k = 0; k < m.h.length; k++) if (m.h[k] > 10 && !E.plein[k]) n++;
    E.images.push({ t: m.t, h: m.h, v: m.v }); E.serie.push([m.t, (n * E.D.dx * E.D.dx) / 1e6]); E.part = m.part;
    ui.frise();
  },
  rue(m) { camera.lieu.rue = m.rue; },
  fin(m) { E.max = m.max; E.bilan = m.bilan; E.part = 1; E.etat = 'fini'; habille(); ui.rafraichis(); },
  feu(m) {
    E.feu = m; E.bilan = m.bilan; E.part = 1; E.etat = 'fini'; E.duree = m.duree;
    feu3d.ouvre(J, E.D, m);
    { let i0 = 1e9, i1 = 0, j0 = 1e9, j1 = 0; for (let k = 0; k < m.t.length; k++) if (m.t[k] < Infinity) { const i = k % E.D.nx, j = (k / E.D.nx) | 0; i0 = Math.min(i0, i); i1 = Math.max(i1, i); j0 = Math.min(j0, j); j1 = Math.max(j1, j); } if (i1 >= i0) Object.assign(camera.lieu, { x: E.D.x0 + ((i0 + i1) / 2) * E.D.dx, y: E.D.y0 + ((j0 + j1) / 2) * E.D.dx, taille: Math.min(16000, Math.max(3500, Math.max(i1 - i0, j1 - j0) * E.D.dx * 1.4)) }); } // la vue d'ensemble cadre le feu
    const T = [...feu3d.ordre()].map(k => m.t[k]), ha = (E.D.dx * E.D.dx) / 1e4; E.serie = Array.from({ length: 121 }, (_, i) => { const t = (m.duree * i) / 120; let a = 0, b = T.length; while (a < b) { const q = (a + b) >> 1; if (T[q] <= t) a = q + 1; else b = q; } return [t, a * ha]; });
    habille(); ui.frise(); ui.rafraichis();
  },
  seisme(m) { E.seisme = m; E.part = 1; E.etat = 'fini'; E.duree = Math.max(8, ...[0, E.D.nx - 1, E.D.nx * (E.D.ny - 1), E.D.nx * E.D.ny - 1].map(k => m.arrivee[k])) + 4; E.mode = 'dommage'; habille(); ui.rafraichis(); },
  chantier(m) { E.chantier = m; E.part = 1; E.etat = 'fini'; E.lecture = false; traces.pose(J, 'chantier', m.traces, '#ec4647', 7); if (m.detour) traces.pose(J, 'detour', m.detour.traces, '#257de0', 5); E.mode = 'allonge'; habille(); ui.rafraichis(); },
  routes(m) { E.routes = m; if (!m.erreur) traces.pose(J, 'coupees', m.traces, '#ec4647', 2.5); traces.montre('coupees', E.voitRoutes !== false); ui.rafraichis(); },
  erreur(m) { console.error(m.pile || m.message); E.etat = 'repos'; ui.message(m.message.length < 120 ? m.message : 'Le calcul a échoué.'); ui.rafraichis(); },
};

// ── habillage : ce que montrent les couleurs ──
const BLEUS = [['#b6d5f8', 0.8], ['#6aabf1', 0.85], ['#257de0', 0.88], ['#1757ac', 0.9], ['#0e3d7e', 0.92]], ORANGES = [['#fbe3c8', 0.75], ['#f7b27a', 0.8], ['#e76624', 0.85], ['#a33a06', 0.9], ['#5e1f00', 0.92]], VIOLETS = [['#3d2a96', 0.88], ['#6a4ce2', 0.85], ['#9887ef', 0.82], ['#c4b9f7', 0.78], ['#e7e2fc', 0.75]];
const TROIS = [['#257de0', 0.8], ['#f47230', 0.85], ['#00b894', 0.8]];
const eauDe = id => ['crue', 'submersion', 'tsunami'].includes(id);
/** Chaque mode : { nom, titre, classes: [[texte, couleur]], pour(risque), lis(k) → classe, nappe: 0..2 } */
export const MODES = {
  reel: { nom: 'Aspect réel', si: r => eauDe(r) || r === 'incendie' },
  hauteur: { nom: 'Hauteur d’eau, à l’instant', titre: 'Hauteur d’eau', note: r => (r === 'tsunami' ? 'En mer : clair, niveau au-dessus de la normale ; violet, au-dessous.' : ''), si: eauDe, nappe: 1, seuils: [0.5, 1, 2, 4], c: BLEUS, textes: ['moins de 0,5 m', '0,5 à 1 m', '1 à 2 m', '2 à 4 m', 'plus de 4 m'] },
  vitesse: { nom: 'Vitesse, à l’instant', titre: 'Vitesse de l’eau', si: r => eauDe(r) && E.demande?.methode !== 'statique', nappe: 2, seuils: [0.2, 0.5, 1, 2], c: ORANGES, textes: ['moins de 0,2 m/s, lente', '0,2 à 0,5 m/s, moyenne', '0,5 à 1 m/s, rapide', '1 à 2 m/s', 'plus de 2 m/s'] },
  max: { nom: 'Hauteur maximale', titre: 'Hauteur maximale atteinte', si: r => eauDe(r) && E.max, c: BLEUS, textes: ['moins de 0,5 m', '0,5 à 1 m', '1 à 2 m', '2 à 4 m', 'plus de 4 m'], lis: k => { const h = sec(k); return h < 0.1 ? 0 : h < 0.5 ? 1 : h < 1 ? 2 : h < 2 ? 3 : h < 4 ? 4 : 5; } },
  danger: { nom: 'Danger pour les personnes', titre: 'Danger (hauteur et vitesse)', si: r => eauDe(r) && E.max && E.demande?.methode !== 'statique', c: ORANGES.slice(0, 4), textes: ['gênant', 'enfants et voitures emportés', 'adultes emportés', 'bâtiments menacés'], lis: k => (sec(k) < 0.1 ? 0 : danger(sec(k), E.max.dv[k])) },
  arrivee: { nom: 'Heure d’arrivée', titre: 'Heure d’arrivée', si: r => (eauDe(r) && E.max && E.demande?.methode !== 'statique') || r === 'incendie', c: VIOLETS, textes: () => [1, 2, 3, 4, 5].map(i => 'avant ' + ui.duree((E.duree * i) / 5)), lis: k => { const t = E.feu ? E.feu.t[k] : sec(k) < 0.1 ? Infinity : E.max.ta[k]; return t < Infinity ? Math.min(5, 1 + Math.floor((t / E.duree) * 5)) : 0; }, temps: k => (E.feu ? E.feu.t[k] : E.max.ta[k]) / 3600 },
  etat: { nom: 'Carte de l’État', titre: 'Carte officielle (TRI)', si: () => E.D?.officiel && E.max, c: BLEUS.slice(0, 4), textes: ['moins de 0,5 m', '0,5 à 1 m', '1 à 2 m', 'plus de 2 m'], lis: k => E.D.officiel[k] },
  ecart: { nom: 'Écart avec la carte de l’État', titre: 'Calcul et carte officielle', si: () => E.D?.officiel && E.max, c: TROIS, textes: ['inondé dans les deux', 'dans le calcul seulement', 'dans la carte de l’État seulement'], lis: k => { const a = sec(k) > 0.1, b = E.D.officiel[k] > 0; return a && b ? 1 : a ? 2 : b && !E.plein[k] ? 3 : 0; } },
  intensite: { nom: 'Puissance du feu', titre: 'Puissance du front (kW/m)', si: r => r === 'incendie', c: ORANGES, textes: ['moins de 500', '500 à 2 000', '2 000 à 4 000, limite des engins au sol', '4 000 à 10 000', 'plus de 10 000, hors de contrôle'], lis: k => { if (E.feu.t[k] === Infinity) return 0; const i = E.feu.I[k]; return i < 500 ? 1 : i < 2000 ? 2 : i < 4000 ? 3 : i < 10000 ? 4 : 5; } },
  fourchette: { nom: 'Fourchette des deux hypothèses', titre: 'Surface parcourue', si: r => r === 'incendie', c: [['#e76624', 0.85], ['#fbd2ac', 0.75]], textes: ['dans les deux hypothèses', 'dans une seule'], lis: k => { const a = E.feu.t[k] < Infinity, b = E.feu.autre[k] < Infinity; return a && b ? 1 : a || b ? 2 : 0; } },
  dommage: { nom: 'Logements inutilisables', titre: 'Part estimée des logements inutilisables, par quartier de 200 m', si: r => r === 'seisme', c: ORANGES.map(([h], i) => [h, [0.45, 0.6, 0.7, 0.8, 0.85][i]]), textes: ['moins de 1 %', '1 à 3 %', '3 à 10 %', '10 à 25 %', 'plus de 25 %'], lis: k => E.seisme.classe[k], temps: k => E.seisme.arrivee[k] },
  mmi: { nom: 'Intensité', titre: 'Intensité calculée (EMS-98), à un demi-degré près', si: r => r === 'seisme', c: VIOLETS.slice().reverse(), textes: ['moins de V', 'V', 'VI', 'VII', 'VIII et plus'], lis: k => Math.min(5, Math.max(1, Math.round(E.seisme.I[k]) - 3)), temps: k => E.seisme.arrivee[k] },
  allonge: { nom: 'Accès à l’hôpital', titre: 'Trajet vers l’hôpital le plus proche', si: r => r === 'route', c: [['#fbe3c8', 0], ['#f7b27a', 0.8], ['#e76624', 0.85], ['#a33a06', 0.9], ['#5e1f00', 0.95]], textes: [null, 'allongé de 1 à 5 min', 'allongé de 5 à 15 min', 'allongé de plus de 15 min', 'coupé'], lis: k => E.chantier.allonge[k] },
};
/** Hauteur maximale hors eau permanente. */
const sec = k => (E.plein[k] ? 0 : E.max.h[k]);
export function habille() {
  if (!E.D) return;
  let M = MODES[E.mode];
  if (!M?.si(E.risque.id)) { E.mode = Object.keys(MODES).find(m => MODES[m].si(E.risque.id)); M = MODES[E.mode]; }
  if (!M) return;
  const f = eauDe(E.risque.id);
  if (f) { nappe.visible(!M.lis); nappe.analyse(M.nappe || 0, M.seuils, M.c); }
  if (E.mode === 'reel' && E.feu) surcouche.pose(E.D, 2, (v, k) => { if (E.feu.t[k] < Infinity) { v[0] = E.feu.t[k] / 3600; v[1] = Math.min(1, E.feu.I[k] / 15000); v[3] = 1; } else v[0] = E.duree / 3600 + 1; });
  else if (M.lis) { surcouche.palette(M.c); surcouche.pose(E.D, M.temps ? 3 : 1, (v, k) => { v[2] = M.lis(k); if (M.temps) v[0] = M.temps(k); }); }
  else surcouche.efface();
  ui.legende();
}

// ── actions ──
export function choisisCommune(c, vole = true) {
  E.commune = c;
  const p = [], q = c.c[0]; let x = q[0], y = q[1]; p.push(0, 0); for (let i = 2; i < q.length; i += 2) { x += q[i]; y += q[i + 1]; p.push(x - q[0], y - q[1]); }
  E.limite = { x: q[0], y: q[1], p };
  if (J.monde && !J.charge) traces.pose(J, 'limite', [E.limite], '#ffffff', 2);
  Object.assign(camera.lieu, { x: c.x, y: c.y, taille: 7000 });
  if (vole) camera.va(c.x, c.y, 5200);
  ui.rafraichis();
}
/** Commune qui contient un point (parité des croisements, tous contours confondus). */
export function communeEn(x, y) {
  return E.communes.find(c => {
    let dedans = false;
    for (const q of c.c) { let ax = q[0], ay = q[1]; const x0 = ax, y0 = ay; for (let i = 2; i <= q.length; i += 2) { const bx = i < q.length ? ax + q[i] : x0, by = i < q.length ? ay + q[i + 1] : y0; if (ay > y !== by > y && x < ax + ((y - ay) * (bx - ax)) / (by - ay)) dedans = !dedans; ax = bx; ay = by; } }
    return dedans;
  });
}
/** Rectangle du calcul : la commune et ses abords, borné pour rester rapide. */
function cadre() {
  const r = E.risque.id, p = E.limite.p; let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (let i = 0; i < p.length; i += 2) { const x = E.limite.x + p[i], y = E.limite.y + p[i + 1]; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  let cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, m = { crue: 2500, submersion: 1500, tsunami: 1500, incendie: 0, seisme: 1000, route: 5000 }[r], w = Math.max(9000, x1 - x0 + 2 * m), h = Math.max(9000, y1 - y0 + 2 * m);
  if (r === 'incendie') { cx = E.point[0]; cy = E.point[1]; const L = Math.min(30000, 7000 + E.valeurs.incendie.duree * E.valeurs.incendie.vent * 70); w = h = Math.max(12000, L); const a = ((+E.valeurs.incendie.vient + 180) * Math.PI) / 180; cx += Math.sin(a) * w * 0.25; cy += Math.cos(a) * h * 0.25; }
  if (r === 'tsunami') { const e = 714000; x0 = Math.min(x0 - 1000, e - 14000); w = e - x0; cx = (e + x0) / 2; h = Math.min(h, 15000); }
  if (r === 'crue') { w = Math.min(w, 20000); h = Math.min(h, 16000); }
  if (r === 'route') { cx = E.point[0]; cy = E.point[1]; w = h = 24000; }
  return [cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2].map(v => Math.round(v / 50) * 50);
}
export const cotiere = c => c && c.x > 693500 && c.y > 6146000 && ['66017', '66021', '66037', '66168', '66171', '66180', '66182', '66212', '66008', '66016', '66048', '66053', '66148', '66002', '66172', '66189', '66065'].includes(c.i);
export function nettoie() {
  nappe.ferme(J); feu3d.ferme(J); surcouche.efface(); for (const n of ['coupees', 'chantier', 'detour']) traces.enleve(J, n);
  camera.lieu.rue = null;
  Object.assign(E, { D: null, lit: null, images: [], serie: [], max: null, feu: null, bilan: null, routes: null, seisme: null, chantier: null, t: 0, part: 0, lecture: false, etat: 'repos', suivi: null, niveaux: null });
}
export function lance() {
  const r = E.risque, f = E.valeurs[r.id];
  if ((r.id === 'incendie' || r.id === 'route' || r.besoinPoint?.(f)) && !E.point) return ui.message(r.point || 'Cliquez sur la carte pour placer l’épicentre.');
  if ((r.id === 'submersion' || r.id === 'tsunami') && !cotiere(E.commune)) return ui.message('Cette commune ne touche ni la mer ni un étang relié. Choisissez une commune du littoral.');
  nettoie();
  E.demande = r.demande(f, E); E.vitesse = r.id === 'tsunami' ? 120 : r.vitesse; E.etat = 'calcul'; E.id++;
  if (r.id === 'incendie') E.vent = [f.vent, +f.vient];
  if (!MODES[E.mode]?.si(r.id)) E.mode = eauDe(r.id) ? 'hauteur' : 'reel';
  W.postMessage({ type: 'calcule', risque: r.id, cadre: cadre(), ...E.demande });
  ui.message(''); ui.rafraichis();
}
export function arrete() { E.id++; W.postMessage({ type: 'arrete' }); nettoie(); ui.rafraichis(); }
export function change(id) { if (E.etat === 'calcul') arrete(); nettoie(); E.risque = RISQUES.find(r => r.id === id); E.point = null; ui.rafraichis(); }
export const regle = t => { E.t = Math.min(E.duree, Math.max(0, t)); };

/** Ce que la caméra regarde : le feu à cette heure, ou le quartier le plus touché. */
camera.lieu.sujet = () => {
  if (E.feu) {
    const O = feu3d.ordre(), D = E.D; if (!O?.length) return null;
    const a = ((E.vent[1] + 180) * Math.PI) / 180, vx = Math.sin(a), vy = Math.cos(a); let k = O[0], m = -1e9;
    for (let i = 0, p = Math.max(1, O.length / 4000 | 0); i < O.length && E.feu.t[O[i]] <= E.t; i += p) { const s = (O[i] % D.nx) * vx + ((O[i] / D.nx) | 0) * vy; if (s > m) { m = s; k = O[i]; } }
    return { x: D.x0 + ((k % D.nx) + 0.5) * D.dx, y: D.y0 + (((k / D.nx) | 0) + 0.5) * D.dx, a: Math.atan2(vy, vx) + Math.PI };
  }
  if (E.bilan?.foyer) return { ...E.bilan.foyer, a: Math.PI / 2 + 0.6 };
  if (E.chantier) { const t = E.chantier.traces[0]; return { x: t.x, y: t.y, a: Math.PI / 2 }; }
  if (E.seisme && E.commune) return { x: E.commune.x, y: E.commune.y, a: Math.PI / 2 };
  if (E.point) return { x: E.point[0], y: E.point[1], a: Math.PI / 2 };
  return null;
};
const coteEau = (x, y) => { const D = E.D; if (!D || !E.images.length || !E.lit) return undefined; const i = Math.floor((x - D.x0) / D.dx), j = Math.floor((y - D.y0) / D.dx); if (i < 0 || j < 0 || i >= D.nx || j >= D.ny) return undefined; const k = j * D.nx + i, im = E.images[Math.min(E.images.length - 1, Math.max(0, E.images.findIndex(q => q.t >= E.t)))]; return im.h[k] > 5 ? E.lit[k] + im.h[k] / 100 : undefined; };

// ── boucle ──
/** Une image. dt : temps de l'écran (s) ; sansTemps : ne fait pas avancer la simulation. */
export function image(dt, t, sansTemps) {
  if (E.lecture && !sansTemps && E.D) {
    const limite = E.images.length ? E.images.at(-1).t : E.duree, av = E.niveaux ? dt * 3 : dt * E.vitesse;
    E.t = Math.min(limite, E.t + av);
    if (E.t >= E.duree && E.etat === 'fini') { E.lecture = false; ui.rafraichis(); }
  }
  camera.maj(dt, coteEau);
  avance(dt, t);
}
function avance(dt, t) {
  J.monde.maj(dt, t);
  for (const m of MODULES) try { m.maj?.(J, dt, t); } catch (e) { if (!J.pannes?.has(m)) { (J.pannes ||= new Set()).add(m); console.error(e); } }
  if (E.images.length) { nappe.montre(E.images, E.lit, E.t); }
  nappe.maj(J, dt);
  if (E.feu) { feu3d.maj(J, dt, E.mode === 'reel' ? E.t : -1, E.vent); }
  surcouche.heure(E.seisme ? E.t : E.t / 3600);
  surcouche.maj(J);
  traces.jusqua('coupees', E.t);
  traces.maj(J);
  traces.cache(!E.quatre && camera.V.plan === 'sol');
}
const VUES = ['ensemble', 'verticale', 'front', 'sol'], cadres = [];
let tourVue = 0;
export function quatre(oui) {
  E.quatre = oui;
  const v = document.getElementById('vues'); v.hidden = !oui;
  if (oui && !cadres.length) for (const n of VUES) { const c = document.createElement('canvas'), f = document.createElement('figure'), l = document.createElement('figcaption'); c.width = 960; c.height = 540; l.textContent = camera.PLANS[n]; f.append(c, l); v.append(f); cadres.push({ c, g: c.getContext('2d'), n }); }
}
export function dessine(dt) {
  if (E.quatre) {
    const q = cadres[tourVue++ % 4], p = camera.plan(q.n, camera.temps());
    if (p) camera.place(p, coteEau);
    surcouche.maj(J);
    scene.rends(J, dt);
    const s = J.renderer.domElement, r = Math.max(q.c.width / s.width, q.c.height / s.height), w = q.c.width / r, h = q.c.height / r;
    q.g.drawImage(s, (s.width - w) / 2, (s.height - h) / 2, w, h, 0, 0, q.c.width, q.c.height);
  } else scene.rends(J, dt);
}

async function demarre() {
  const [communes] = await Promise.all([(await fetch('donnees/communes.json')).json(), new Promise((ok, ko) => { attend.pret = m => { E.index = m.index; ok(); }; W.postMessage({ type: 'base', base: document.baseURI }); setTimeout(() => ko(new Error('le travailleur ne répond pas')), 60000); })]);
  E.communes = communes;
  E.valeurs = Object.fromEntries(RISQUES.map(r => [r.id, Object.fromEntries(r.champs.map(c => [c.id, c.v]))]));
  if (prm.has('risque')) E.risque = RISQUES.find(r => r.id === prm.get('risque')) || E.risque;
  for (const c of E.risque.champs) if (prm.has(c.id)) E.valeurs[E.risque.id][c.id] = c.type === 'nombre' ? +prm.get(c.id) : c.type === 'case' ? prm.get(c.id) === '1' : prm.get(c.id);
  if (prm.has('px')) E.point = [+prm.get('px'), +prm.get('py')];
  choisisCommune(communes.find(c => c.i === (prm.get('commune') || '66136')) || communes[0], false);
  Object.assign(camera.V, { x: E.commune.x, y: E.commune.y, d: 5200 });
  Object.assign(J.joueur, { x: E.commune.x, y: E.commune.y });
  for (const m of [lointain, terrain, eau, vegetation, routes, batiments]) m.lisAvance?.(J);
  scene.init(J);
  J.camera.far = 90000; // on regarde de bien plus haut que le jeu
  J.camera.updateProjectionMatrix();
  await ciel.init(J);
  await monde.init(J);
  J.monde.recale(J.joueur.x, J.joueur.y);
  J.monde.planifie();
  ui.etape('Construction du relief', 40);
  for (const m of MODULES.slice(1)) try { await m.init?.(J); } catch (e) { console.error(e); MODULES.splice(MODULES.indexOf(m), 1); }
  // pas de nuages : ils passeraient entre l'œil et la carte
  for (const S of new Set([J.scene, J.lointain, ...Object.values(J).filter(o => o?.isScene)])) S?.traverse?.(o => { if (o.geometry?.getAttribute?.('lieu') && o.geometry.getAttribute('forme')) o.material.visible = false; });
  camera.init(J, { clic(p, e) { if (E.risque.point || E.risque.besoinPoint?.(E.valeurs[E.risque.id])) { const c = communeEn(p.x, p.y); if (c && c !== E.commune) choisisCommune(c, false); E.point = [p.x, p.y]; ui.message(''); ui.rafraichis(); } } });
  J.bus.ecoute('plan', () => ui.rafraichis());
  ui.construit();
  const t0 = performance.now();
  while (performance.now() - t0 < (prm.has('essai') ? 40000 : 12000)) { const t = performance.now(); camera.maj(0.016); avance(0.016, t); if (J.monde.pret(J.joueur.x, J.joueur.y) && !J.monde.enAttente(900)) break; ui.etape('Construction des quartiers', 60 + Math.min(35, (performance.now() - t0) / 400)); await new Promise(f => setTimeout(f, 6)); }
  traces.pose(J, 'limite', [E.limite], '#ffffff', 2);
  J.charge = false;
  document.getElementById('charge').remove();
  let avant = performance.now();
  const boucle = t => {
    if (!E.film) requestAnimationFrame(boucle);
    const dt = Math.min(0.2, (t - avant) / 1000); avant = t; J.dtReel = dt;
    image(Math.min(0.1, dt), t); dessine(dt); E.apresImage?.(); ui.maj(t);
    J.images = (J.images || 0) + 1;
  };
  requestAnimationFrame(boucle);
  window.__pret = true;
  if (prm.has('auto')) lance();
}
// ce dont les essais et le tournage des films se servent
Object.assign(E, { prepareFiche: ui.prepareFiche, bandeau: ui.bandeau, montreRoutes(oui) { E.voitRoutes = oui; traces.montre('coupees', oui); }, texteHeure: ui.texteHeure, lance, regle, image, dessine, habille, camera, reprend() { E.film = false; }, change });
demarre().catch(e => { console.error(e); window.__erreur = String(e); ui.etape(/webgl/i.test(e.message) ? 'Cet appareil ne peut pas afficher la 3D (WebGL 2 manque).' : 'Chargement impossible : ' + e.message + '. Rechargez la page.', 100); });
