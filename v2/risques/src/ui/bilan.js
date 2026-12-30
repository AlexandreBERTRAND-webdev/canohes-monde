// Étape 5 : le bilan. Il porte sur la sélection si elle existe, sinon sur la commune, jamais sur tout le rectangle calculé.
import * as sim from '../simulation.js';
import * as coupures from '../vue/coupures.js';
import * as carte from '../vue/carte.js';
import { nomDuLieu, L } from '../lieu.js';
import { $, bouton, titre, note, consigne, alerte, rang, deplie, sources, marque } from './commun.js';
import { comparaison, maj as majComparaison } from './comparaison.js';
import { enregistrer, cle as clePartage } from './partage.js';
import { bilan, nombre } from './textes.js';
import * as point from './point.js';
import * as etat from '../vue/etat.js';
import { routesDuLieu } from '../routes_lieu.js';
import { redessine, va } from './panneau.js';
import * as projet from './projet.js';
import { S } from '../scenario.js';
import { B } from '../bus.js';

const { E, R } = sim;
const PRINCIPALES = { crue: ['hauteur', 'danger', 'reel'], submersion: ['hauteur', 'ecart', 'reel'], tsunami: ['hauteur', 'arrivee', 'reel'], incendie: ['reel', 'arrivee', 'intensite'], seisme: ['dommage', 'mmi'], route: ['reel', 'allonge'] };
/** Un texte et l'origine de ses chiffres, dans la même balise. */
const avec = (balise, classe, [t, statut, source]) => $(balise, { class: classe }, t, statut && ' ', statut && marque(statut, source));
let plus = false, toutes = false;
/** L'heure de coupure de chaque route du lieu, la première d'abord. */
function coupees() {
  if (E.risque.id === 'route' || !E.routes?.traces) return null; const T = routesDuLieu(E); if (!T.length) return null;
  const long = m => (m < 950 ? `${Math.max(10, Math.round(m / 10) * 10)} m` : `${nombre(Math.round(m / 100) / 10)} km`);
  return [$('h3', {}, `Routes coupées (${T.length})`), $('p', { class: 'r-note' }, eau() ? `Coupée : plus de 30 cm d’eau. ${E.risque.id === 'crue' && sim.auDepart(T[0].t) ? 'Au début : la mer, tenue haute pendant toute la crue, couvre déjà la route. ' : ''}` : 'Coupée : le danger l’atteint. ', marque('estimé', 'calcul de l’outil, routes IGN')),
    $('ul', { class: 'r-coupures' }, (toutes ? T : T.slice(0, 8)).map(q => $('li', {}, $('button', { type: 'button', title: 'Voir cette heure', 'data-route': q.nom, 'data-t': q.t, on: { click: () => { sim.va(Math.min(E.duree, q.t)); carte.va(q); } } }, $('i', { 'aria-hidden': 'true' }), $('b', {}, sim.quand(q.t)), $('span', {}, `${q.nom} `, $('small', {}, long(q.m))))))),
    T.length > 8 && bouton(toutes ? 'Montrer les huit premières' : `Toutes les routes coupées (${T.length})`, () => { toutes = !toutes; redessine(); }, 'r-lien', { 'data-cle': 'toutes-routes' })];
}
const eau = () => sim.eauDe(E.risque.id);
/** La carte officielle de l'État dans ce lieu : son contour à la demande, et la part que le calcul retrouve. */
function officielle() {
  if (!eau() || !E.local || E.local.erreur) return null; const o = E.local.officiel, pc = v => `${Math.round(v * 100)} %`;
  const pourquoi = E.risque.id === 'tsunami' ? 'L’État n’a pas publié de carte de hauteurs d’eau pour un tsunami.' : E.demande.tri ? 'L’État n’a pas dessiné ce scénario dans ce lieu.' : 'Aucune carte officielle ne correspond à ce scénario.';
  return [$('h3', {}, 'Carte de l’État'), ...(o ? [
    $('p', { class: 'r-officiel', 'data-retrouve': o.retrouve }, `Le calcul retrouve ${pc(o.retrouve)} de la zone inondable officielle de ce lieu ; ${pc(o.enTrop)} de l’eau calculée est en dehors. `, marque('estimé', 'calcul de l’outil et carte officielle du TRI')),
    bouton(etat.estVisible() ? 'Cacher le contour de l’État' : 'Montrer le contour de l’État', () => { etat.visible(E.J, !etat.estVisible()); redessine(); B.emet('carte'); }, 'r-second', { 'data-cle': 'contour', 'aria-pressed': String(etat.estVisible()) }),
  ] : [$('p', { class: 'r-officiel' }, `Pas de carte de l’État ici. ${pourquoi} Cela ne veut pas dire qu’il n’y a pas de risque.`)])];
}
function vues() {
  const M = sim.modesPossibles(), P = [...(R.B ? ['ab'] : []), ...(PRINCIPALES[E.risque.id] || [])], puce = ([id, m]) => bouton(m.nom, () => sim.habille(id), 'r-puce', { 'aria-pressed': String(E.mode === id), 'data-mode': id, 'data-cle': 'vue-' + id }),
    une = P.map(id => M.find(m => m[0] === id)).filter(Boolean).map(puce), suite = M.filter(([id]) => !P.includes(id)), voit = plus || suite.some(([id]) => id === E.mode);
  return M.length > 1 && [$('h3', {}, 'Ce que montre la carte'), $('div', { class: 'r-puces', role: 'group', 'aria-label': 'Ce que montrent les couleurs' }, une, voit ? suite.map(puce) : suite.length > 0 && bouton('Autres vues', () => { plus = true; redessine(); }, 'r-puce r-autres'))];
}
function resultat() {
  const r = E.risque, b = bilan(E);
  return [
    titre(`${r.nom} : ${nomDuLieu()}`),
    projet.enAttente() && bouton('Retour au projet', () => va('projet'), 'r-second'),
    $('p', { class: 'r-phrase' }, b.phrase[0]), b.phrase[1] && $('p', { class: 'r-note r-origine' }, marque(b.phrase[1], b.phrase[2])),
    E.local?.erreur && bouton('Refaire le décompte', sim.recompte, 'r-second r-fort', { 'data-cle': 'recompte' }),
    E.routes?.erreur && [alerte('Les routes n’ont pas pu être lues : les routes coupées et les habitants isolés manquent à ce bilan.'), bouton('Relire les routes', sim.relisRoutes, 'r-second r-fort', { 'data-cle': 'relis' })],
    r.id !== 'route' && !E.routes && (!E.seisme || E.scenario.evenements.some(e => e.type === 'route')) && note('Routes coupées : lecture en cours.'),
    b.chiffres.length > 0 && $('dl', { class: 'r-chiffres' }, b.chiffres.map(([n, t, statut, source]) => $('div', {}, $('dt', {}, t, marque(statut, source)), $('dd', {}, n)))),
    b.apart && avec('p', 'r-note', b.apart),
    r.id !== 'route' && bouton('Déroulé : changer un moment du scénario', () => va('deroule'), 'r-second r-large', { 'data-cle': 'vers-deroule' }),
    comparaison(),
    point.fiche(),
    vues(),
    rang(bouton('Voir le lieu le plus touché', sim.voirPres, 'r-second'), bouton('Voir la commune', () => carte.voirCommune(), 'r-second'), E.routes?.traces?.length > 0 && bouton(coupures.estVisible() ? 'Cacher les routes coupées' : 'Montrer les routes coupées', () => { coupures.visible(!coupures.estVisible()); redessine(); }, 'r-second')),
    officielle(),
    coupees(),
    deplie('Le bilan en détail', $('ul', {}, b.detail.map(t => avec('li', '', t)))),
    note('Une zone sans couleur n’est pas une zone sans risque.'),
    enregistrer(),
    sources(r), bouton('Fermer cette simulation', () => sim.choisis(null), 'r-lien'),
  ];
}
export const etape = {
  id: 'bilan', nom: 'Bilan', faite: () => E.etat === 'fini',
  cle: () => [E.etat, E.mode, !!E.routes, !!E.bilan, !!E.local, !!E.routes?.erreur, !!E.local?.erreur, E.nom, !!R.B, !!R.B?.routes, !!R.B?.local, !!R.A?.secours, !!R.B?.secours, JSON.stringify(S.evenements), S.heureDebut, clePartage(), L.selection?.nom, plus, toutes, projet.enAttente(), point.POINT.p?.x, point.POINT.p?.y, etat.estVisible()].join(),
  contenu: () => (E.etat === 'fini' ? resultat() : [$('h2', {}, 'Bilan'), E.etat === 'calcul' ? consigne('Le calcul est en cours. Le bilan s’affichera ici.') : note('Choisissez un danger, puis lancez la simulation.')]),
  maj: () => { if (E.etat === 'fini') { majComparaison(); point.maj(); } },
};
