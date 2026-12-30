// Les simulations dans le monde du jeu : un travailleur calcule, ce module fait monter l'eau, avancer le feu, trembler l'image et barre les routes.
import * as nappe from './vue/nappe.js';
import * as feu3d from './vue/feu3d.js';
import * as surcouche from './vue/surcouche.js';
import * as coupures from './vue/coupures.js';
import { ici, vaVoir, enVue } from './vue/ou.js';
import { RISQUES, TETE } from './ui/scenarios.js';
import { danger } from './calcul/bilan.js';
import { auBord, cadre } from './calcul/cadre.js';
import { B } from './bus.js';
import { L } from './lieu.js';
import { decompte } from './bilan_lieu.js';
import * as carte from './vue/carte.js';
import * as etat from './vue/etat.js';
import { divergence, prepareReprise } from './calcul/reprise.js';
import { sonde, hauteur } from './sonde.js';
import { rivage } from './calcul/rivage.js';
import { S, relie, copie, complete, memeCalcul, ventA, vide as videScenario, dit as ditScenario } from './scenario.js';

/** Un résultat : tout ce que le calcul d'un scénario a rendu. `cle` : ce qui a été demandé ; deux résultats de même clé partagent le même danger. */
const neuf = () => ({ no: 0, cle: '', scenario: null, cadre: null, demande: null, D: null, lit: null, images: [], serie: [], duree: 0, niveaux: null, suivi: null, pret: false, plein: null, max: null, feu: null, bilan: null, base: null, routes: null, seisme: null, chantier: null, rue: null, local: null, secours: null });
/** Ce que deux scénarios au même danger ont en commun. */
const DANGER = ['demande', 'cadre', 'D', 'lit', 'images', 'serie', 'duree', 'niveaux', 'suivi', 'pret', 'plein', 'max', 'feu', 'bilan', 'base', 'seisme', 'rue', 'local', 'secours'];
let vu = neuf(), cible = null, numero = 0;
/** Les résultats gardés : A, le scénario de départ ; B, le même changé en cours de route. */
export const R = { A: null, B: null };
/** L'état de l'outil. etat : repos, calcul, fini. nom : le résultat montré (A ou B). branche : { part } pendant le calcul de B. arret : { qui, texte } après un calcul interrompu.
 *  Les champs d'un résultat (D, images, feu, bilan, routes...) se lisent aussi sur E : ce sont ceux du résultat montré. */
export const E = { J: null, risque: null, commune: null, departs: [], id: 0, t: 0, lecture: false, rythme: 'tout', rythmeChoisi: false, mode: 'reel', etat: 'repos', part: 0, nom: 'A', branche: null, arret: null, message: '', valeurs: Object.fromEntries(RISQUES.map(r => [r.id, Object.fromEntries(r.champs.map(c => [c.id, c.v]))])) };
for (const k of Object.keys(vu)) if (k !== 'no') Object.defineProperty(E, k, { enumerable: true, get: () => vu[k], set: v => { vu[k] = v; } });
/** Le premier départ, sous la forme [x, y] : départ du feu, épicentre ou coupure. */
Object.defineProperty(E, 'point', { enumerable: true, get: () => (E.departs[0] ? [E.departs[0].x, E.departs[0].y] : null), set: p => { E.departs = p ? [{ x: Math.round(p[0] * 10) / 10, y: Math.round(p[1] * 10) / 10, t: 0 }, ...E.departs.slice(1)] : []; } });
relie({
  lieu: () => { const q = L.selection; return { commune: L.commune?.i ?? null, selection: q && { type: q.type, nom: q.nom, ...(q.type === 'etablissement' ? { genre: q.genre } : {}), x: Math.round(q.x * 10) / 10, y: Math.round(q.y * 10) / 10, ...(q.type === 'quartier' ? { poly: Array.from(q.poly, v => Math.round(v * 10) / 10) } : {}) } }; },
  danger: () => ({ type: E.risque?.id ?? null, reglages: E.risque ? { ...E.valeurs[E.risque.id] } : {}, departs: E.departs }),
});
globalThis.__R = E; globalThis.__AB = R;
const dit = () => B.emet('simulation');

// ── travailleurs : un pour la simulation, un pour les projets, pour que l'un n'arrête pas l'autre ──
export function travailleur(recoit) {
  let W = null, pret = false, attente = [];
  /** Un travailleur en panne ne répond plus jamais : on le remplace à la demande suivante. */
  const perdu = m => { W?.terminate(); W = null; pret = false; attente = []; recoit({ ...m, type: 'erreur', fatale: true }); };
  const ouvre = () => {
    W = new Worker(__TRAVAILLEUR_RISQUES__);
    W.onerror = e => perdu({ message: 'Le calcul ne peut pas démarrer (' + (e.message || 'travailleur') + ').', reseau: !navigator.onLine });
    W.onmessage = ({ data: m }) => { if (m.type === 'pret') { pret = true; for (const q of attente.splice(0)) W.postMessage(q); } else if (m.fatale) perdu(m); else recoit(m); };
    W.postMessage({ type: 'base', base: document.baseURI });
  };
  return m => { if (!W) { if (m.type === 'arrete') return; ouvre(); } pret ? W.postMessage(m) : attente.push(m); };
}
let envoie = null;
const recoit = m => { if (m.id !== undefined && m.id !== E.id) return; RECOIT[m.type]?.(m, cible); };
const demande = m => (envoie ||= travailleur(recoit))(m);
/** Les résultats qui partagent ce danger. */
const jumeaux = r => [...new Set([r, R.A, R.B])].filter(q => q && q.cle === r.cle);
/** Le point lu sur la carte (ui/point.js), avec sa valeur à l'heure montrée ; null : aucun. */
let lu = null;
export const lit = p => { lu = p; dit(); };
export function pointLu() {
  if (!lu || E.etat !== 'fini') return null; if (E.seisme) return { ...lu, texte: '' }; if (!E.max || !E.images.length) return null;
  if (lu.de !== E.max) { lu.de = E.max; lu.q = sonde(E, lu.x, lu.y); } if (!lu.q || lu.q.chezElle) return { ...lu, texte: '' };
  const h = hauteur(E, lu.q.k, E.t); return { ...lu, texte: h < 0.05 ? 'à sec' : `${h.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} m` };
}
export const eauDe = id => ['crue', 'submersion', 'tsunami'].includes(id);

// r : le résultat en cours de calcul. S'il est aussi celui qu'on regarde, l'image se remplit au fur et à mesure ; un scénario B, lui, ne se montre qu'une fois complet.
const RECOIT = {
  domaine(m, r) {
    Object.assign(r, { D: m.D, lit: m.lit, duree: m.duree, niveaux: m.niveaux || null, suivi: m.suivi, pret: !!m.pret }); // pret : résultat calculé d'avance
    if (r !== vu) return;
    E.t = 0; if (eauDe(E.risque.id)) ouvreEau();
    if (!E.rythmeChoisi || !RYTHMES().some(([v]) => v === E.rythme)) E.rythme = RYTHMES.defaut();
    lecture(E.risque.id !== 'route');
  },
  image(m, r) {
    if (!r.plein) { r.plein = rivage(r.D, r.lit); for (let k = 0; k < m.h.length; k++) if (m.h[k] > 5) r.plein[k] = 1; }
    r.images.push({ t: m.t, h: m.h, v: m.v }); r.serie.push(etendue(r, r.images.at(-1))); E.part = m.part;
  },
  rue(m, r) { for (const q of jumeaux(r)) q.rue = m.rue; dit(); },
  fin(m, r) { r.max = m.max; r.bilan = m.bilan; fini(r); },
  feu(m, r) { r.feu = m; r.bilan = m.bilan; r.duree = m.duree; if (r === vu) feu3d.ouvre(E.J, r.D, m); fini(r); },
  seisme(m, r) { r.seisme = m; r.duree = Math.max(8, ...[0, r.D.nx - 1, r.D.nx * (r.D.ny - 1), r.D.nx * r.D.ny - 1].map(k => m.arrivee[k])) + 4; if (r === vu) E.mode = 'dommage'; fini(r); },
  chantier(m, r) { r.chantier = m; E.mode = 'reel'; coupures.pose(E.J, m.traces.map(t => ({ ...t, t: -1 })), m.detour?.traces); fini(r); if (!E.sansVol) voirPres(); }, // une coupure ne se lit que de près
  // cle : des routes relues, pour le résultat qui les a demandées ; sinon celles du calcul en cours
  routes(m, r) { for (const q of m.cle ? [R.A, R.B].filter(q => q?.cle === m.cle) : jumeaux(r)) { q.base = m; poseRoutes(q); } finAttente(); },
  coupes(m) { const r = [R.A, R.B].find(q => q?.no === m.pour); if (!r || m.no !== r.noCoupes) return; r.routes = m; if (r === vu) montreRoutes(); dit(); },
  prete(m) { E.prete = m.oui ? m.cle : null; dit(); },
  secours(m) { for (const r of [R.A, R.B]) if (r && m.no === r.noSecours) { r.secours = m; dit(); } },
  erreur(m, r) {
    console.error(m.pile || m.message);
    const texte = m.reseau ? 'La connexion s’est coupée pendant la lecture des données : le calcul n’a pas pu finir.' : m.message.length < 140 && !m.pile?.includes('TypeError') ? m.message : 'Le calcul a échoué. Une maille de 50 m demande moins de mémoire.';
    const la = !r || r.bilan || r.seisme || r.chantier; // le résultat est là, seule la suite manque
    if (la || m.fatale) { for (const q of [R.A, R.B]) if (q) sansRoutes(q, texte); finAttente(); }
    if (la) return dit();
    if (r !== vu) { cible = null; E.branche = null; E.arret = { qui: 'B', texte: `${texte} Le scénario A reste affiché.` }; } else { E.lance = false; E.id++; nettoie(); E.arret = { qui: 'A', texte: `${texte} Aucun résultat partiel n’est gardé.` }; }
    dit();
  },
};
/** [heure, km² gagnés par l'eau] d'une image. */
const etendue = (r, im) => { let n = 0; for (let k = 0; k < im.h.length; k++) if (im.h[k] > 10 && !r.plein[k]) n++; return [im.t, (n * r.D.dx * r.D.dx) / 1e6]; };
const ouvreEau = () => nappe.ouvre(E.J, E.D, { mer: { crue: 0, submersion: 0.75, tsunami: 1 }[E.risque.id] });
/** Un résultat est complet. Le premier s'habille sur place ; un scénario B prend l'écran d'un coup, à la même heure. */
function fini(r) {
  if (r === vu) { E.part = 1; E.etat = 'fini'; R.A = r; E.nom = 'A'; if (r.images.length && !r.pret && E.lecture) E.t = 0; /* calculée en direct, l'eau est déjà à son heure la plus tardive : on la rejoue depuis le début */ habille(); } else { R.B = r; E.branche = null; montre('B'); }
  dit(); compte(r); chercheSecours(r); if (r.seisme) poseRoutes(r); /* un séisme n'envoie pas de routes : les seules coupées sont celles du scénario */ apres();
}
/** Ce qu'il reste à faire quand le premier calcul est fini : la suite d'un scénario rouvert. */
let suite = null;
function apres() { if (suite && E.etat === 'fini' && !E.branche) { const f = suite; suite = null; f(); } }
export const ensuite = f => { suite = f; };

// ── routes coupées par le danger, plus celles que l'utilisateur coupe ──
const coupuresDe = r => r.scenario.evenements.filter(e => e.type === 'route');
function poseRoutes(r) {
  const C = coupuresDe(r); r.routes = C.length && !r.base?.erreur ? null : r.base; // tant que ses coupures ne sont pas placées, le bilan dit « lecture en cours »
  if (C.length && !r.base?.erreur) { r.noCoupes = ++numero; demande({ type: 'coupes', pour: r.no, no: r.noCoupes, cadre: r.cadre, base: (r.base?.traces || []).map(t => ({ e: t.e, t: t.t })), points: C.map(e => ({ x: e.valeur.x, y: e.valeur.y, t: e.t })) }); }
  if (r === vu) montreRoutes(); dit();
}
/** Les routes de ce résultat ne viendront pas : on le dit, et le bilan propose de les relire. */
function sansRoutes(r, erreur) { if (r.chantier) return; if (!r.base && !r.seisme) r.base = { erreur }; if (!r.routes && (!r.seisme || coupuresDe(r).length)) r.routes = { erreur }; if (r === vu) montreRoutes(); }
function montreRoutes() { if (E.chantier) return; if (E.routes && !E.routes.erreur) coupures.pose(E.J, E.routes.traces); else coupures.vide(E.J); }
/** Les routes n'ont pas pu être lues : on les redemande sans refaire le danger. */
export function relisRoutes() {
  const r = vu; if (!r.secours?.s) chercheSecours(r);
  if (!r.base?.erreur) return poseRoutes(r); // le danger a ses routes : il ne manque que les coupures de l'utilisateur
  for (const q of jumeaux(r)) q.base = q.routes = null;
  const { x0, y0, nx, ny, dx } = r.D; demande({ type: 'routes', cle: r.cle, cadre: r.cadre, grille: { x0, y0, nx, ny, dx }, heures: r.feu?.t || r.max?.t30 }); dit();
}
/** Le centre de secours qui peut arriver le premier au départ du feu. Le lot 6 le remplacera par des trajets. */
function chercheSecours(r) { const p = r.scenario.danger.departs[0]; if (r.scenario.danger.type !== 'incendie' || !p) return; r.noSecours = ++numero; demande({ type: 'secours', pour: r.no, no: r.noSecours, x: p.x, y: p.y, indisponibles: S.secours.indisponibles }); }
/** Les réglages de secours, de population ou d'heure valent pour A comme pour B : ils ne refont pas le danger. secours : le centre à envoyer peut changer. */
export function suitReglages({ secours = false } = {}) { for (const r of [R.A, R.B]) if (r) { Object.assign(r.scenario, copie({ secours: S.secours, population: S.population, heureDebut: S.heureDebut })); if (secours) chercheSecours(r); } ditScenario(); }
/** Le bilan du lieu choisi (commune ou sélection), refait quand la sélection change. */
async function compte(r) {
  const n = (r.tourLocal = (r.tourLocal || 0) + 1); r.local = null; if (r.chantier) return;
  const l = await decompte(r).catch(e => { console.warn('bilan du lieu', e); return { erreur: true }; });
  if (n === r.tourLocal && (r === R.A || r === R.B)) { r.local = l; if (r === vu) { etat.pose(E.J, l?.contour); approche(r); } dit(); }
}
/** La commune entière d'abord, puis l'endroit où l'eau monte. Une seule fois par lancement, et jamais si l'utilisateur a pris la carte en main. */
let depart = null;
function approche(r) {
  const d = depart; if (!d || !r.local?.zone || r !== R.A) return; depart = null;
  setTimeout(() => { if (vu === r && L.commune === d.commune && !carte.aBouge(d.t) && !carte.estVerticale()) carte.voirBoite(r.local.zone, 2.2); }, Math.max(0, d.t + 3200 - performance.now()));
}
export const recompte = () => { for (const r of [R.A, R.B]) if (r) compte(r); dit(); };
B.ecoute('lieu', () => {
  const Z = L.selection?.poly || L.commune, l = JSON.stringify(S.lieu);
  for (const s of [R.A?.scenario, R.B?.scenario, S.parent]) if (s && JSON.stringify(s.lieu) !== l) s.lieu = JSON.parse(l); // un quartier renommé l'est partout
  if (Z !== E.zone) { E.zone = Z; if (E.etat === 'fini') recompte(); }
});
B.ecoute('commune', () => { suite = null; videScenario(); S.population.zones = []; S.population.destinations = []; /* un quartier et une salle de l'ancienne commune */ if (E.etat !== 'repos') arrete(); E.point = null; E.arret = null; dit(); });

// ── ce que montrent les couleurs ──
const BLEUS = [['#8cc4ff', 0.88], ['#4d9df5', 0.9], ['#1f78e0', 0.92], ['#1557b0', 0.94], ['#0b3a80', 0.95]], ORANGES = [['#fbe3c8', 0.75], ['#f7b27a', 0.8], ['#e76624', 0.85], ['#a33a06', 0.9], ['#5e1f00', 0.92]], VIOLETS = [['#3d2a96', 0.88], ['#6a4ce2', 0.85], ['#9887ef', 0.82], ['#c4b9f7', 0.78], ['#e7e2fc', 0.75]];
const TROIS = [['#257de0', 0.8], ['#f47230', 0.85], ['#00b894', 0.8]];
export const heures = s => (s < 90 ? `${Math.round(s)} s` : s < 5400 ? `${Math.round(s / 60)} min` : `${Math.floor(s / 3600)} h${s % 3600 >= 60 ? ' ' + String(Math.floor((s % 3600) / 60)).padStart(2, '0') : ''}`);
/** Dans les dix premières minutes d'une crue, seule la mer, tenue haute dès le départ, mouille la côte : ce n'est pas une heure de coupure. */
export const auDepart = (t, type = E.risque?.id) => t < (type === 'crue' ? 600 : 60);
/** Une heure en peu de place : le temps écoulé, ou le niveau de la mer quand le calcul n'a pas d'heures. */
export const quand = t => (E.niveaux ? `+ ${(E.niveaux[0] + ((E.niveaux[1] - E.niveaux[0]) * t) / E.duree).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} m` : auDepart(t) ? 'au début' : heures(t));
const sec = k => (E.plein[k] ? 0 : E.max.h[k]); // hauteur maximale hors eau permanente
/** Un point du terrain est-il touché dans ce résultat ? Les cadres de A et de B peuvent différer : on passe par les coordonnées. */
const atteint = r => (x, y) => { const D = r.D, i = Math.floor((x - D.x0) / D.dx), j = Math.floor((y - D.y0) / D.dx); if (i < 0 || j < 0 || i >= D.nx || j >= D.ny) return false; const k = j * D.nx + i; return r.feu ? r.feu.t[k] < Infinity : !r.plein[k] && r.max.h[k] > 0.1; };
let ab = null;
/** Chaque mode : { nom, titre, textes, c (couleurs), si(risque), lis(case) → classe, nappe: 0..2 } */
export const MODES = {
  reel: { nom: 'Vue simple', si: r => r !== 'seisme', titre: r => (r === 'incendie' ? 'Incendie à cet instant' : 'Eau à cet instant'), signes: r => (r === 'incendie' ? [['zone brûlée', '#2b2623'], ['front actif', '#f47230']] : eauDe(r) ? [['eau, plus sombre si profonde', '#2f74d0']] : null) },
  hauteur: { nom: 'Hauteur d’eau', titre: 'Hauteur d’eau à cet instant', note: r => (r === 'tsunami' ? 'En mer : clair, plus haut que la normale ; violet, plus bas.' : ''), si: eauDe, nappe: 1, seuils: [0.5, 1, 2, 4], c: BLEUS, textes: ['moins de 0,5 m', '0,5 à 1 m', '1 à 2 m', '2 à 4 m', 'plus de 4 m'] },
  max: { nom: 'Hauteur la plus forte', titre: 'Hauteur d’eau la plus forte', si: r => eauDe(r) && E.max, c: BLEUS, textes: ['moins de 0,5 m', '0,5 à 1 m', '1 à 2 m', '2 à 4 m', 'plus de 4 m'], lis: k => { const h = sec(k); return h < 0.1 ? 0 : h < 0.5 ? 1 : h < 1 ? 2 : h < 2 ? 3 : h < 4 ? 4 : 5; } },
  danger: { nom: 'Danger pour les gens', titre: 'Danger pour les personnes (hauteur, vitesse)', si: r => eauDe(r) && E.max && E.demande?.methode !== 'statique', c: ORANGES.slice(0, 4), textes: ['gênant', 'enfants et véhicules emportés', 'adultes emportés', 'bâtiments menacés'], lis: k => (sec(k) < 0.1 ? 0 : danger(sec(k), E.max.dv[k])) },
  vitesse: { nom: 'Vitesse de l’eau', titre: 'Vitesse de l’eau à cet instant', si: r => eauDe(r) && E.demande?.methode !== 'statique', nappe: 2, seuils: [0.2, 0.5, 1, 2], c: ORANGES, textes: ['lente, moins de 0,2 m/s', '0,2 à 0,5 m/s', 'rapide, 0,5 à 1 m/s', '1 à 2 m/s', 'plus de 2 m/s'] },
  intensite: { nom: 'Puissance du feu', titre: 'Puissance du front (kW/m)', si: r => r === 'incendie', c: ORANGES, textes: ['moins de 500', '500 à 2 000', '2 000 à 4 000, limite au sol', '4 000 à 10 000', 'plus de 10 000, hors de contrôle'], lis: k => { if (E.feu.t[k] === Infinity) return 0; const i = E.feu.I[k]; return i < 500 ? 1 : i < 2000 ? 2 : i < 4000 ? 3 : i < 10000 ? 4 : 5; } },
  arrivee: { nom: 'Heure d’arrivée', titre: 'Arrive avant', si: r => (eauDe(r) && E.max && E.demande?.methode !== 'statique') || r === 'incendie', c: VIOLETS, textes: () => [1, 2, 3, 4, 5].map(i => heures((E.duree * i) / 5)), lis: k => { const t = E.feu ? E.feu.t[k] : sec(k) < 0.1 ? Infinity : E.max.ta[k]; return t < Infinity ? Math.min(5, 1 + Math.floor((t / E.duree) * 5)) : 0; }, temps: k => (E.feu ? E.feu.t[k] : E.max.ta[k]) / 3600 },
  fourchette: { nom: 'Prudent ou sévère', titre: 'Surface brûlée', si: r => r === 'incendie', c: [['#e76624', 0.85], ['#fbd2ac', 0.75]], textes: ['dans les deux hypothèses', 'dans une seule'], lis: k => { const a = E.feu.t[k] < Infinity, b = E.feu.autre[k] < Infinity; return a && b ? 1 : a || b ? 2 : 0; } },
  etat: { nom: 'Carte de l’État', titre: 'Carte officielle (TRI)', si: r => eauDe(r) && E.D?.officiel && E.max, c: BLEUS.slice(0, 4), textes: ['moins de 0,5 m', '0,5 à 1 m', '1 à 2 m', 'plus de 2 m'], lis: k => E.D.officiel[k] },
  ecart: { nom: 'Calcul contre État', titre: 'Zone sous l’eau', si: r => eauDe(r) && E.D?.officiel && E.max, c: TROIS, textes: ['dans les deux', 'dans le calcul seulement', 'dans la carte de l’État seulement'], lis: k => { const a = sec(k) > 0.1, b = E.D.officiel[k] > 0; return a && b ? 1 : a ? 2 : b && !E.plein[k] ? 3 : 0; } },
  dommage: { nom: 'Logements abîmés', titre: 'Logements inutilisables, par quartier de 200 m', si: r => r === 'seisme', c: ORANGES.map(([h], i) => [h, [0.45, 0.65, 0.75, 0.82, 0.88][i]]), textes: ['moins de 1 %', '1 à 3 %', '3 à 10 %', '10 à 25 %', 'plus de 25 %'], lis: k => E.seisme.classe[k], temps: k => E.seisme.arrivee[k] },
  mmi: { nom: 'Force ressentie', titre: 'Intensité (EMS-98)', si: r => r === 'seisme', c: VIOLETS.slice().reverse(), textes: ['moins de V', 'V, fort', 'VI, dégâts légers', 'VII, dégâts', 'VIII et plus'], lis: k => Math.min(5, Math.max(1, Math.round(E.seisme.I[k]) - 3)), temps: k => E.seisme.arrivee[k] },
  ab: { nom: 'A et B', titre: 'Zone atteinte pendant tout le scénario', si: r => r !== 'route' && r !== 'seisme' && !!R.A && !!R.B, c: TROIS, textes: ['dans A et dans B', 'dans A seulement', 'dans B seulement'], prepare: () => { ab = [atteint(R.A), atteint(R.B)]; }, lis: k => { const x = E.D.x0 + ((k % E.D.nx) + 0.5) * E.D.dx, y = E.D.y0 + (((k / E.D.nx) | 0) + 0.5) * E.D.dx, a = ab[0](x, y), b = ab[1](x, y); return a && b ? 1 : a ? 2 : b ? 3 : 0; } },
  allonge: { nom: 'Accès à l’hôpital', titre: 'Trajet vers l’hôpital', si: r => r === 'route' && E.chantier, c: [['#fbe3c8', 0], ['#f7b27a', 0.8], ['#e76624', 0.85], ['#a33a06', 0.9], ['#5e1f00', 0.95]], textes: [null, '1 à 5 min de plus', '5 à 15 min de plus', 'plus de 15 min de plus', 'coupé'], lis: k => E.chantier.allonge[k] },
};
export const modesPossibles = () => (E.D ? Object.entries(MODES).filter(([, m]) => m.si(E.risque.id)) : []);
export function habille(mode = E.mode) {
  if (!E.D) return;
  E.mode = MODES[mode]?.si(E.risque.id) ? mode : modesPossibles()[0][0];
  const M = MODES[E.mode]; M.prepare?.();
  if (eauDe(E.risque.id)) { nappe.visible(!M.lis); nappe.analyse(M.nappe || 0, M.seuils, M.c); }
  if (E.mode === 'reel' && E.feu) surcouche.pose(E.D, 2, (v, k) => { if (E.feu.t[k] < Infinity) { v[0] = E.feu.t[k] / 3600; v[1] = Math.min(1, E.feu.I[k] / 15000); v[3] = 1; } else v[0] = E.duree / 3600 + 1; });
  else if (M.lis) { surcouche.palette(M.c); surcouche.pose(E.D, M.temps ? 3 : 1, (v, k) => { v[2] = M.lis(k); if (M.temps) v[0] = M.temps(k); }); }
  else surcouche.efface();
  dit();
}
export const legende = () => { const M = MODES[E.mode]; if (!E.D || !M?.titre) return null; if (M.signes) { const S = M.signes(E.risque.id); return S && { titre: M.titre(E.risque.id), lignes: S }; } const T = typeof M.textes === 'function' ? M.textes() : M.textes; return { titre: M.titre, note: M.note?.(E.risque.id) || '', lignes: T.map((t, i) => [t, M.c[i][0]]).filter(l => l[0]) }; };

// ── actions ──
function fermeVues() { etat.pose(E.J, null); nappe.ferme(E.J); feu3d.ferme(E.J); surcouche.efface(); coupures.vide(E.J); imageDe = -1; }
export function nettoie() { fermeVues(); vu = neuf(); cible = null; R.A = R.B = null; enAttente = false; Object.assign(E, { t: 0, part: 0, lecture: false, etat: 'repos', message: '', nom: 'A', branche: null, arret: null }); }
/** Montre A ou B, à la même heure et sous le même angle. */
export function montre(nom) {
  const r = R[nom]; if (!r || r === vu) return; const t = E.t;
  fermeVues(); vu = r; E.nom = nom; E.t = Math.min(t, r.duree);
  if (eauDe(E.risque.id)) ouvreEau(); if (r.feu) feu3d.ouvre(E.J, r.D, r.feu);
  montreRoutes(); etat.pose(E.J, r.local?.contour); habille();
}
export const veutPoint = (r = E.risque) => !!r && (!!r.point || !!r.besoinPoint?.(E.valeurs[r.id]));
export const placePoint = p => { E.point = [p.x, p.y]; E.message = ''; dit(); };
/** Un réglage a changé la liste des réglages. */
export const regleChange = () => { if (!veutPoint()) E.point = null; dit(); };
/** Choisit un risque, pour la commune choisie. */
export function choisis(id) { suite = null; arrete(); videScenario(); E.risque = RISQUES.find(r => r.id === id) || null; E.point = null; dit(); ditScenario(); }
const LITTORAL = ['submersion', 'tsunami'];
/** Pourquoi ce risque ne se joue pas ici, ou '' . */
export const impossible = r => (L.commune && LITTORAL.includes(r.id) && !auBord(L.commune) ? 'Commune sans littoral' : '');
/** Ce qui manque pour lancer, en une phrase, ou ''. */
export function manque() {
  if (!L.commune) return 'Choisissez d’abord une commune.';
  if (!E.risque) return 'Choisissez un danger.';
  if (impossible(E.risque)) return `${L.commune.n} ne touche pas la mer.`;
  if (veutPoint() && !E.point) return { incendie: 'Placez le départ du feu sur la carte.', seisme: 'Placez l’épicentre sur la carte.' }[E.risque.id] || 'Placez la coupure sur la carte.';
  return E.J ? '' : globalThis.__erreur ? 'La vue 3D n’est pas disponible sur ce poste.' : 'La vue 3D se charge.';
}
/** Le rectangle à calculer. Un vent qui tourne ou un autre départ l'agrandit : le feu ne doit pas buter sur le bord. */
function cadreDe(r, d) {
  const o = { lieu: E.lieu, point: E.point, valeurs: E.valeurs[r.id] }, C = cadre(r.id, E.commune, o); if (r.id !== 'incendie') return C;
  for (const p of d.departs) for (const v of d.vents) { const q = cadre(r.id, E.commune, { ...o, point: [p.x, p.y], valeurs: { ...o.valeurs, vent: v.vent, vient: v.vient, duree: Math.max(1, d.duree - v.t) } }); for (const i of [0, 1]) C[i] = Math.max(C[i + 2] - 36000, Math.min(C[i], q[i])); for (const i of [2, 3]) C[i] = Math.min(C[i - 2] + 36000, Math.max(C[i], q[i])); }
  return C.map(v => Math.round(v / 50) * 50);
}
/** Un résultat vide, avec tout ce qu'il faut demander pour le remplir. */
function prepare() {
  const r = neuf(), Q = E.risque, d = complete(Q.demande(E.valeurs[Q.id], E));
  Object.assign(r, { no: ++numero, scenario: copie(), demande: d, cadre: cadreDe(Q, d) }); r.cle = JSON.stringify([Q.id, r.cadre, d]);
  return r;
}
/** Z : ce qui est déjà connu (reprendDe) ; le travailleur ne calcule que la suite. */
function calcule(r, Z = null) {
  if (Z) { Object.assign(r, { images: Z.images, plein: Z.de.plein, D: Z.de.D, serie: Z.de.serie.filter(q => q[0] < Z.message.change) }); r.serie.push(etendue(r, Z.images.at(-1))); }
  cible = r; E.lance = true; E.part = 0; demande({ type: 'calcule', risque: E.risque.id, cadre: r.cadre, id: ++E.id, ...r.demande, ...(Z ? { reprise: Z.message } : {}) });
}
/** Une crue dont seul le débit change en route : tout ce qui précède le changement est repris du résultat qui lui ressemble le plus longtemps, image pour image. null s'il n'y en a pas. */
function reprendDe(r) {
  if (E.risque.id !== 'crue') return null;
  const sans = q => JSON.stringify([q.cadre, { ...q.demande, debitsDates: 0 }]); let de = null, change = 0;
  for (const q of [R.B, R.A]) { if (!q?.max?.t30 || q.images.length < 2 || sans(q) !== sans(r)) continue; const t = divergence(q.demande.debitsDates, r.demande.debitsDates); if (t < q.duree && t > change) { change = t; de = q; } }
  return de && { de, ...prepareReprise(de, change) };
}
/** Lance le calcul pour la commune choisie : un nouveau scénario A. sansVol : la caméra ne bouge pas (projet). lieu : { x, y } à la place de la mairie. */
export function lance(o = {}) {
  if (manque()) return dit();
  const { sansVol = false, lieu = null } = o, r = E.risque, c = L.commune;
  arrete(); S.parent = null;
  Object.assign(E, { commune: c, lieu: lieu || { x: c.x, y: c.y }, sansVol, options: o, etat: 'calcul', mode: eauDe(r.id) ? 'hauteur' : 'reel' });
  vu = prepare(); calcule(vu); depart = !sansVol && eauDe(r.id) ? { t: performance.now(), commune: c } : null;
  if (!sansVol && r.id !== 'route') carte.voirCommune();
  dit(); ditScenario();
}
/** Les réglages ont-ils bougé depuis le scénario A ? */
export const aChange = () => !!R.A && !E.branche && !memeCalcul(S, (R.B || R.A).scenario);
let enAttente = false;
/** Les routes de A sont là, ou ne viendront pas : le scénario B qui les attendait peut se calculer. */
function finAttente() { if (enAttente && R.A?.base) { enAttente = false; E.branche = null; branche(); } }
/** Un réglage ou un changement daté a bougé alors qu'un résultat existe : A reste, un scénario B est calculé à côté. Ce qui ne touche pas au danger (route coupée, ordre, événement) n'attend aucun calcul de danger. */
export function branche() {
  if (E.etat !== 'fini' || !R.A || E.risque.id === 'route') return ditScenario();
  const A = R.A; E.arret = null;
  if (E.branche && !enAttente) { E.id++; demande({ type: 'arrete' }); cible = null; }
  enAttente = false; E.branche = null;
  S.parent = null;
  if (memeCalcul(S, A.scenario)) { R.B = null; if (vu !== A) montre('A'); else habille(); dit(); return ditScenario(); } // plus aucun changement
  if (!A.base && (eauDe(E.risque.id) || E.risque.id === 'incendie')) { enAttente = true; E.branche = { part: 0 }; E.part = 0; dit(); return ditScenario(); } // les routes de A arrivent : on ne les perd pas
  const r = prepare(); r.scenario.parent = S.parent = A.scenario;
  const jumeau = [R.B, A].find(q => q && q.cle === r.cle);
  if (jumeau) { for (const k of DANGER) r[k] = jumeau[k]; R.B = r; montre('B'); poseRoutes(r); if (!r.local) compte(r); } else { const Z = reprendDe(r); R.B = null; if (vu !== A) montre('A'); else habille(); E.branche = { part: 0 }; calcule(r, Z); }
  dit(); ditScenario();
}
/** B devient le scénario de départ : on repart de lui. */
export function repartDeB() { if (!R.B) return; montre('B'); R.A = R.B; R.B = null; R.A.scenario.parent = S.parent = null; E.nom = 'A'; habille(); ditScenario(); }
/** Oublie tous les changements et revient à A. */
export function revientA() { const a = R.A?.scenario; if (!a) return; Object.assign(E.valeurs[E.risque.id], a.danger.reglages); E.departs = copie(a.danger.departs); S.evenements = copie(a.evenements); branche(); }
/** Les routes coupées arrivent après le bilan : on arrête aussi un calcul dont l'image est déjà finie. */
export function arrete() { if (E.lance) { E.lance = false; E.id++; envoie?.({ type: 'arrete' }); } nettoie(); dit(); }
/** L'utilisateur arrête le calcul : rien de partiel ne reste à l'écran, et le bouton pour reprendre est à la même place. */
export function interromps() {
  const p = Math.round(E.part * 100);
  if (enAttente) { enAttente = false; E.branche = null; E.arret = { qui: 'B', texte: 'Scénario B arrêté avant le début de son calcul. Le scénario A reste affiché, sans vos derniers changements.' }; } // rien ne tourne pour B : les routes de A, elles, continuent d'arriver
  else if (E.branche) { E.id++; envoie?.({ type: 'arrete' }); cible = null; E.branche = null; E.arret = { qui: 'B', texte: `Calcul du scénario B arrêté à ${p} %. Le scénario A reste affiché, sans vos derniers changements.` }; }
  else { arrete(); E.arret = { qui: 'A', texte: `Calcul arrêté à ${p} %. Aucun résultat partiel n’est gardé.` }; }
  dit();
}
/** Reprend le calcul interrompu, avec les mêmes réglages. */
export function relance() { const q = E.arret?.qui; E.arret = null; if (q === 'B') branche(); else lance(E.options); }

// ── le temps ──
/** Vitesses proposées : [secondes simulées par seconde, ou « tout » : la durée entière en soixante secondes ; texte]. */
export const RYTHMES = () => (E.niveaux ? [['quart', 'Tout en 15 s'], ['tout', 'Tout en 60 s']] : E.seisme || E.risque?.id === 'seisme' ? [[1, '1 s = 1 s'], ['tout', 'Tout en 60 s']] : [[60, '1 s = 1 min'], [300, '1 s = 5 min'], [1800, '1 s = 30 min'], ['tout', 'Tout en 60 s']]);
RYTHMES.defaut = () => (E.niveaux ? 'quart' : E.risque?.id === 'seisme' ? 1 : 'tout');
export const vitesse = () => (E.rythme === 'tout' ? E.duree / 60 : E.rythme === 'quart' ? E.duree / 15 : E.rythme);
export const regleRythme = v => { E.rythme = v; E.rythmeChoisi = true; dit(); };
/** Un pas de la frise : un centième du scénario environ, en heures rondes. */
export const pas = () => (E.niveaux ? 0.5 : [1, 2, 5, 10, 30, 60, 120, 300, 600, 900, 1200, 1800, 3600].find(p => p >= E.duree / 110) || 3600);
export const regle = t => { E.t = Math.min(E.duree, Math.max(0, t)); };
/** Avance ou recule de n pas, sur les heures rondes. */
export function avance(n) { const p = pas(); E.lecture = false; regle(n > 0 ? (Math.floor(E.t / p + 1e-6) + n) * p : (Math.ceil(E.t / p - 1e-6) + n) * p); dit(); }
/** Va à une heure et s'y arrête. */
export function va(t) { E.lecture = false; regle(t); dit(); }
// ── scénario prêt ? ──
/** Vrai quand le résultat des réglages affichés est déjà calculé : il s'affichera sans attendre. */
let demandee = '';
export function estPret() {
  if (!E.risque || !eauDe(E.risque.id) || !L.commune || manque()) return false;
  const d = complete(E.risque.demande(E.valeurs[E.risque.id], { ...E, commune: L.commune })), P = { risque: E.risque.id, cadre: cadre(E.risque.id, L.commune, { lieu: { x: L.commune.x, y: L.commune.y }, point: null, valeurs: E.valeurs[E.risque.id] }), ...d }, c = JSON.stringify(P);
  if (c !== demandee) { demandee = c; E.prete = null; demande({ type: 'prete', cle: c, demande: P }); }
  return E.prete === c;
}

/** L'heure suit la montre, pas le nombre d'images : sur un appareil lent, une minute reste une minute. */
let montrePrec = 0;
document.addEventListener('visibilitychange', () => { montrePrec = 0; });
export function lecture(oui = !E.lecture) { if (oui && E.t >= E.duree && E.duree) E.t = 0; E.lecture = oui; montrePrec = performance.now(); dit(); }

/** L'endroit à regarder : le front du feu à cette heure, sinon une rue du quartier le plus touché. */
export function sujet() {
  if (E.feu) {
    const O = feu3d.ordre(), D = E.D; if (!O?.length) return null;
    const a = ((ventA(E.demande, E.t)[1] + 180) * Math.PI) / 180, vx = Math.sin(a), vy = Math.cos(a); let k = O[0], m = -1e9;
    for (let i = 0, p = Math.max(1, (O.length / 4000) | 0); i < O.length && E.feu.t[O[i]] <= Math.max(E.t, 900); i += p) { const s = (O[i] % D.nx) * vx + ((O[i] / D.nx) | 0) * vy; if (s > m) { m = s; k = O[i]; } }
    return { x: D.x0 + ((k % D.nx) + 0.5) * D.dx, y: D.y0 + (((k / D.nx) | 0) + 0.5) * D.dx, a: Math.atan2(vy, vx) + Math.PI - 0.5 };
  }
  if (E.local?.foyer) return { ...E.local.foyer, a: Math.PI / 2 + 0.6 }; // dans la commune ou la sélection, jamais chez la voisine
  if (E.rue && E.chantier) return E.rue;
  if (E.chantier) { const t = E.chantier.traces[0]; return { x: t.x, y: t.y }; }
  return E.lieu;
}
export function voirPres() { const s = sujet(); if (s) vaVoir(s, E.feu ? { d: 650, e: 20 } : { d: 260, e: 22 }); }
/** Cote de l'eau à un endroit, à l'heure montrée ; undefined à sec. */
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
  const montre = performance.now(), reel = montrePrec ? Math.min(10, (montre - montrePrec) / 1000) : 0; montrePrec = montre;
  if (E.lecture) {
    const limite = E.images.length ? E.images.at(-1).t : E.duree;
    E.t = Math.min(limite, E.t + reel * vitesse());
    if (E.t >= E.duree && E.etat === 'fini') { E.lecture = false; dit(); }
  }
  if (E.images.length) nappe.montre(E.images, E.lit, E.t);
  const film = E.duree ? (E.t / E.duree) * 60 : 0; // vagues, flammes et fumée suivent l'heure montrée : revenir à une heure redonne la même image
  nappe.maj(J, film);
  if (E.feu) feu3d.maj(J, film, E.mode === 'reel' ? E.t : -1, ventA(E.demande, E.t));
  surcouche.heure(E.seisme ? E.t : E.t / 3600);
  surcouche.maj(J);
  coupures.maj(J, E.risque.id === 'route' ? 0 : E.t, t);
  secousse(J, t);
}
export { TETE };
