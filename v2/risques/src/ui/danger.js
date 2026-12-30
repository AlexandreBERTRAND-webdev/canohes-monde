// Étape 2 : le danger. Le risque, puis ses réglages, tous avec une valeur par défaut, une unité et des bornes.
import * as sim from '../simulation.js';
import * as carte from '../vue/carte.js';
import { L } from '../lieu.js';
import { S } from '../scenario.js';
import { va } from './panneau.js';
import { RISQUES } from './scenarios.js';
import { $, bouton, titre, consigne, alerte, note, champ, deplie, sources } from './commun.js';

const { E } = sim;
/** Ce que le point veut dire pour chaque risque. */
const POINT = { incendie: ['Placer le départ du feu', 'Départ du feu'], seisme: ['Placer l’épicentre', 'Épicentre'], route: ['Placer la coupure', 'Route visée'] };
export const nomDuPoint = id => POINT[id]?.[1] || 'Point';
const choix = () => [
  $('h2', {}, `Quel danger à ${L.commune?.n || 'cet endroit'} ?`),
  $('div', { class: 'r-tuiles' }, RISQUES.map(r => { const non = sim.impossible(r); return bouton([$('b', {}, r.nom), $('small', {}, non || r.court)], () => sim.choisis(r.id), 'r-tuile', { 'data-risque': r.id, disabled: !!non, style: { borderLeftColor: r.couleur } }); })),
];
function reglages() {
  const r = E.risque, V = E.valeurs[r.id], C = r.champs.filter(c => !c.si || c.si(V)), autres = C.filter(c => c.fin), premiers = C.filter(c => !c.fin), change = () => sim.regleChange(), n = S.evenements.length;
  return [
    titre(r.titre, () => sim.choisis(null), 'Autre danger'), alerte(E.message),
    sim.veutPoint() && [
      $('h3', {}, POINT[r.id][0]), consigne(E.point ? 'Point placé. Touchez la carte ailleurs pour le déplacer.' : 'Touchez la carte à l’endroit voulu.'),
      bouton(E.point ? 'Le ramener au centre de la carte' : 'Le placer au centre de la carte', () => sim.placePoint(carte.centre()), 'r-second r-large', { 'data-cle': 'point' }),
    ],
    premiers.map(c => champ(c, V, change)),
    autres.length > 0 && deplie('Réglages du calcul', autres.map(c => champ(c, V, change))),
    r.id !== 'route' && [$('h3', {}, 'Déroulé'), note(`Début à ${S.heureDebut.replace(/^0/, '').replace(':', ' h ')}. ${n ? `${n} changement${n > 1 ? 's' : ''} prévu${n > 1 ? 's' : ''} en cours de route.` : 'Aucun changement prévu en cours de route.'}`), bouton('Régler l’heure et les changements', () => va('deroule'), 'r-second r-large', { 'data-cle': 'deroule' })],
    sources(r),
  ];
}
export const etape = {
  id: 'danger', nom: 'Danger', faite: () => !!E.risque,
  cle: () => [E.risque?.id, E.message, !!E.point, E.etat, L.commune?.i, E.risque?.champs.filter(c => c.si?.(E.valeurs[E.risque.id])).length, S.evenements.length, S.heureDebut].join(),
  contenu: () => (E.risque ? reglages() : choix()),
  vise: () => E.etat !== 'calcul' && sim.veutPoint(), touche: p => sim.placePoint(p),
};
