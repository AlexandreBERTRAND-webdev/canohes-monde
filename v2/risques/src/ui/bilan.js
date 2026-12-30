// Étape 5 : le bilan. Il porte sur la sélection si elle existe, sinon sur la commune, jamais sur tout le rectangle calculé.
import * as sim from '../simulation.js';
import * as coupures from '../vue/coupures.js';
import * as carte from '../vue/carte.js';
import { nomDuLieu, L } from '../lieu.js';
import { $, bouton, titre, note, consigne, rang, deplie, sources } from './commun.js';
import { bilan } from './textes.js';
import { redessine, va } from './panneau.js';
import * as projet from './projet.js';

const { E } = sim;
const PRINCIPALES = { crue: ['hauteur', 'danger', 'reel'], submersion: ['hauteur', 'ecart', 'reel'], tsunami: ['hauteur', 'arrivee', 'reel'], incendie: ['reel', 'arrivee', 'intensite'], seisme: ['dommage', 'mmi'], route: ['reel', 'allonge'] };
let plus = false;
function vues() {
  const M = sim.modesPossibles(), P = PRINCIPALES[E.risque.id] || [], puce = ([id, m]) => bouton(m.nom, () => sim.habille(id), 'r-puce', { 'aria-pressed': String(E.mode === id), 'data-mode': id, 'data-cle': 'vue-' + id }),
    une = P.map(id => M.find(m => m[0] === id)).filter(Boolean).map(puce), suite = M.filter(([id]) => !P.includes(id)), voit = plus || suite.some(([id]) => id === E.mode);
  return M.length > 1 && [$('h3', {}, 'Ce que montre la carte'), $('div', { class: 'r-puces', role: 'group', 'aria-label': 'Ce que montrent les couleurs' }, une, voit ? suite.map(puce) : suite.length > 0 && bouton('Autres vues', () => { plus = true; redessine(); }, 'r-puce r-autres'))];
}
function resultat() {
  const r = E.risque, b = bilan(E);
  return [
    titre(`${r.nom} : ${nomDuLieu()}`),
    projet.enAttente() && bouton('Retour au projet', () => va('projet'), 'r-second'),
    $('p', { class: 'r-phrase' }, b.phrase),
    b.chiffres.length > 0 && $('dl', { class: 'r-chiffres' }, b.chiffres.map(([n, t]) => $('div', {}, $('dt', {}, t), $('dd', {}, n)))),
    b.apart && note(b.apart),
    vues(),
    rang(bouton('Voir le lieu le plus touché', sim.voirPres, 'r-second'), bouton('Voir la commune', () => carte.voirCommune(), 'r-second'), E.routes?.traces?.length > 0 && bouton(coupures.estVisible() ? 'Cacher les routes coupées' : 'Montrer les routes coupées', () => { coupures.visible(!coupures.estVisible()); redessine(); }, 'r-second')),
    deplie('Le bilan en détail', $('ul', {}, b.detail.map(t => $('li', {}, t)))),
    note('Une zone sans couleur n’est pas une zone sans risque.'),
    sources(r), bouton('Fermer cette simulation', () => sim.choisis(null), 'r-lien'),
  ];
}
export const etape = {
  id: 'bilan', nom: 'Bilan', faite: () => E.etat === 'fini',
  cle: () => [E.etat, E.mode, !!E.routes, !!E.bilan, E.local?.nom, !!E.local, L.selection?.nom, plus, projet.enAttente()].join(),
  contenu: () => (E.etat === 'fini' ? resultat() : [$('h2', {}, 'Bilan'), E.etat === 'calcul' ? consigne('Le calcul est en cours. Le bilan s’affichera ici.') : note('Choisissez un danger, puis lancez la simulation.')]),
};
