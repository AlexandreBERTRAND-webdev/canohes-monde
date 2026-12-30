// Étape 5 : le bilan. Il porte sur la sélection si elle existe, sinon sur la commune, jamais sur tout le rectangle calculé.
import * as sim from '../simulation.js';
import * as coupures from '../vue/coupures.js';
import * as carte from '../vue/carte.js';
import { nomDuLieu, L } from '../lieu.js';
import { $, bouton, titre, note, consigne, alerte, rang, deplie, sources, marque } from './commun.js';
import { comparaison, maj as majComparaison } from './comparaison.js';
import { enregistrer, cle as clePartage } from './partage.js';
import { bilan, hypotheses, parHeure, sansQui } from './textes.js';
import { redessine, va } from './panneau.js';
import * as projet from './projet.js';
import { lignes as lignesSecours } from '../arrivee.js';
import { lignes as lignesEvac } from '../evacuer.js';
import { S } from '../scenario.js';

const { E, R } = sim;
const PRINCIPALES = { crue: ['hauteur', 'danger', 'reel'], submersion: ['hauteur', 'ecart', 'reel'], tsunami: ['hauteur', 'arrivee', 'reel'], incendie: ['front', 'arrivee', 'reel'], seisme: ['dommage', 'mmi'], route: ['reel', 'allonge'] };
/** Un texte et l'origine de ses chiffres, dans la même balise. */
const avec = (balise, classe, [t, statut, source]) => $(balise, { class: classe }, t, statut && ' ', statut && marque(statut, source));
let plus = false;
/** L'incendie heure par heure : toucher une heure y mène. */
function heures() {
  const L = E.feu ? parHeure(E.local) : []; if (!L.length) return null;
  return $('table', { class: 'r-tableau r-heures' }, $('caption', {}, `Heure par heure, depuis le début, ${sansQui(E)} `, marque('estimé', 'calcul de l’outil, INSEE et bâtiments IGN')), $('thead', {}, $('tr', {}, ['Après', 'Hectares brûlés', 'Habitants menacés', 'Bâtiments menacés'].map(t => $('th', { scope: 'col' }, t)))),
    $('tbody', {}, L.map((h, i) => $('tr', {}, $('th', { scope: 'row' }, bouton(sim.heures(h.t), () => sim.va(h.t), 'r-lien', { 'data-cle': `h${i}`, 'aria-label': `Aller à ${sim.heures(h.t)}` })), $('td', {}, h.ha), $('td', {}, h.pop), $('td', {}, h.bat)))));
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
    hypotheses(E).map(t => avec('p', 'r-consigne r-hypothese', t)),
    heures(),
    b.apart && avec('p', 'r-note', b.apart),
    r.id !== 'route' && bouton('Déroulé : changer un moment du scénario', () => va('deroule'), 'r-second r-large', { 'data-cle': 'vers-deroule' }),
    comparaison(),
    ((X) => X.length > 0 && [$('h3', {}, 'Secours et routes'), $('ul', { class: 'r-secours' }, X.map(t => avec('li', '', t)))])(lignesSecours(R[E.nom])),
    ((X) => X.length > 0 && [$('h3', {}, 'Évacuation'), $('ul', { class: 'r-secours r-evac' }, X.map(t => avec('li', '', t)))])(lignesEvac(R[E.nom])),
    vues(),
    rang(bouton('Voir le lieu le plus touché', sim.voirPres, 'r-second'), bouton('Voir la commune', () => carte.voirCommune(), 'r-second'), E.routes?.traces?.length > 0 && bouton(coupures.estVisible() ? 'Cacher les routes coupées' : 'Montrer les routes coupées', () => { coupures.visible(!coupures.estVisible()); redessine(); }, 'r-second')),
    deplie('Le bilan en détail', $('ul', {}, b.detail.map(t => avec('li', '', t)))),
    note('Une zone sans couleur n’est pas une zone sans risque.'),
    enregistrer(),
    sources(r), bouton('Fermer cette simulation', () => sim.choisis(null), 'r-lien'),
  ];
}
export const etape = {
  id: 'bilan', nom: 'Bilan', faite: () => E.etat === 'fini',
  cle: () => [E.etat, E.mode, !!E.routes, !!E.bilan, !!E.local, !!E.routes?.erreur, !!E.local?.erreur, E.nom, !!R.B, !!R.B?.routes, !!R.B?.local, R.A?.secours?.no, R.B?.secours?.no, R.A?.evac?.no, R.B?.evac?.no, JSON.stringify(S.secours), JSON.stringify(S.evenements), S.heureDebut, clePartage(), L.selection?.nom, plus, projet.enAttente()].join(),
  contenu: () => (E.etat === 'fini' ? resultat() : [$('h2', {}, 'Bilan'), E.etat === 'calcul' ? consigne('Le calcul est en cours. Le bilan s’affichera ici.') : note('Choisissez un danger, puis lancez la simulation.')]),
  maj: () => { if (E.etat === 'fini') majComparaison(); },
};
