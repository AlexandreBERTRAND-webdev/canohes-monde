// Mode « Planifier un projet ». Lecture retenue de la demande d'alex du 29/12/2026 (aucune trace plus précise trouvée) : poser un projet dans le monde 3D
// (bâtiment, lotissement, route, équipement, événement) et voir à quels risques il est exposé, avec les données de l'étude.
import { TYPES, fabrique, jette } from './vue/maquettes.js';
import { ici, vaVoir, enVue } from './vue/ou.js';
import { B } from './bus.js';
import { L } from './lieu.js';
import { travailleur } from './simulation.js';
import { TETE } from './ui/scenarios.js';
import { communeEn } from '../../jeu/src/interface/donnees.js';
import { memoire } from '../../jeu/src/interface/dom.js';

/** etape : null (rien), pose (on place), analyse, fini. */
export const P = { etape: null, actif: null, R: null, niveaux: null, attend: null, part: 0, message: '', commune: null, id: 0 };
globalThis.__P = P;
let J, groupe = null, vus = -1, refaire = false, prochain = 0, envoie = null;
const dit = () => B.emet('projet');
export { TYPES };
export const cotes = () => TYPES[P.actif.type].cote(P.actif.taille);

export function choisis(type) {
  const T = TYPES[type], loin = enVue() && J.explore.vue.d > 2500 && L.commune, p = loin ? L.adresse || L.commune : ici(); // vu de loin, le centre de la carte peut tomber dans l'étang : on part de l'adresse ou de la mairie
  oublie();
  P.actif = { type, x: p.x, y: p.y, cap: 0, taille: T.taille?.[2] || 0 };
  if (T.trace) { const a = enVue() ? J.explore.vue.a : J.joueur.cap, u = [Math.sin(a) * 90, -Math.cos(a) * 90]; P.actif.trace = [[p.x - u[0], p.y - u[1]], [p.x + u[0], p.y + u[1]]]; P.actif.bout = 0; }
  else if (enVue()) P.actif.cap = J.explore.vue.a - Math.PI / 2; // façade vers celui qui regarde
  P.etape = 'pose'; change();
  if (enVue()) J.explore.vole({ x: p.x, y: p.y, d: Math.max(110, cotes().l * 1.9, T.trace ? 330 : 0), e: 0.5, a: J.explore.vue.a }, 1.2);
}
function change() { P.R = P.niveaux = null; P.id++; envoie?.({ type: 'arrete' }); if (P.etape !== 'pose') P.etape = 'pose'; P.commune = communeEn(P.actif.x, P.actif.y); refaire = true; garde(); dit(); }
export function regle(cle, v) { P.actif[cle] = v; change(); }
export function place(x, y) {
  const A = P.actif; if (!A || P.etape !== 'pose') return;
  if (A.trace) { A.trace[A.bout] = [x, y]; A.bout = 1 - A.bout; A.x = (A.trace[0][0] + A.trace[1][0]) / 2; A.y = (A.trace[0][1] + A.trace[1][1]) / 2; } else { A.x = x; A.y = y; }
  change();
}
export function modifie() { change(); }
export function oublie() { P.id++; envoie?.({ type: 'arrete' }); enleve(); Object.assign(P, { etape: null, actif: null, R: null, niveaux: null, attend: null, message: '' }); garde(); dit(); }
export function reprend(A) { P.actif = A; P.etape = 'pose'; change(); vaVoir(A, { d: Math.max(110, cotes().l * 1.9), e: 28 }); analyse(); }

const recoit = m => {
  if (m.id !== undefined && m.id !== P.id0) return;
  if (m.type === 'erreur') { P.message = m.message; P.etape = 'pose'; return dit(); }
  if (m.type !== 'projet' || P.etape !== 'analyse') return;
  Object.assign(P, { R: m.R, niveaux: m.niveaux, attend: m.attend, part: m.part });
  if (!m.attend) P.etape = 'fini';
  dit();
};
/** Le numéro du travailleur avance à chaque « calcule » et à chaque « arrete » : on suit le même compte. */
let compte = 0;
export function analyse() {
  const A = P.actif, C = cotes();
  if (!envoie) { const e = travailleur(recoit); envoie = m => { compte++; e(m); }; compte = 0; }
  P.etape = 'analyse'; P.R = P.niveaux = null; P.message = ''; P.attend = 'route'; P.part = 0;
  envoie({ type: 'calcule', risque: 'projet', projet: { x: A.x, y: A.y, cap: A.cap, l: C.l, p: C.p, trace: A.trace }, debits: TETE });
  P.id0 = compte;
  dit();
}
/** Bâtiments existants sous l'emprise, lus dans le bloc du jeu : part de l'emprise déjà bâtie. */
export function dejaBati() { const A = P.actif, C = cotes(), c = Math.cos(A.cap), s = Math.sin(A.cap); if (A.trace || !J.monde.pret(A.x, A.y)) return 0; let n = 0, b = 0; for (let u = -C.l / 2; u <= C.l / 2; u += 3) for (let v = -C.p / 2; v <= C.p / 2; v += 3) { n++; b += !!J.monde.obstacleEn(A.x + u * c - v * s, A.y + u * s + v * c); } return b / n; }

// ── garder et partager ──
const code = A => [A.type, Math.round(A.x), Math.round(A.y), A.cap.toFixed(2), A.taille, ...(A.trace ? A.trace.flat().map(Math.round) : [])].join('_');
export const lien = () => { const u = new URL(location.href); u.search = '?projet=' + code(P.actif); return u.href; };
export function lisLien(t) { if (!t) return null; const [type, ...n] = t.split('_'), [x, y, cap, taille, ...r] = n.map(Number); if (!TYPES[type] || ![x, y, cap, taille].every(Number.isFinite) || (TYPES[type].trace && r.length !== 4)) return null; const g = TYPES[type].taille; return { type, x, y, cap, taille: g ? Math.min(g[4], Math.max(g[3], taille)) : 0, ...(TYPES[type].trace ? { trace: [[r[0], r[1]], [r[2], r[3]]], bout: 0 } : {}) }; }
function garde() { if (!J.prm.has('essai')) memoire.ecris('risques66-projet', P.actif ? code(P.actif) : null); }
export const dernier = () => (J.prm.has('essai') ? null : lisLien(memoire.lis('risques66-projet')));

// ── le modèle dans la scène ──
function enleve() { if (!groupe) return; J.scene.remove(groupe); jette(groupe); groupe = null; }
export function init(jeu) { J = jeu; J.bus.ecoute('toucher', p => { if (P.etape === 'pose') place(p.x, p.y); }); }
export function maj(jeu, dt, t) {
  if (!P.actif) return;
  if (t > prochain) {
    prochain = t + 120;
    // le relief fin arrive avec les blocs : le projet s'y repose
    const b = J.monde.blocEn(P.actif.x, P.actif.y), n = b?.pret ? 2 : J.monde.legers.has(J.monde.cle(P.actif.x, P.actif.y)) ? 1 : 0;
    if (refaire || n !== vus) { vus = n; refaire = false; enleve(); groupe = fabrique(P.actif, (x, y) => J.monde.solEn(x, y) || 0); J.scene.add(groupe); }
  }
  if (groupe) J.monde.versScene(P.actif.x, P.actif.y, groupe.userData.z0, groupe.position);
}
