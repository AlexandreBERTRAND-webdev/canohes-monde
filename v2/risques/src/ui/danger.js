// Étape 2 : le danger. Le risque, puis ses réglages, tous avec une valeur par défaut, une unité et des bornes.
import * as sim from '../simulation.js';
import * as carte from '../vue/carte.js';
import { L } from '../lieu.js';
import { S } from '../scenario.js';
import { infos, coordonnees } from '../depart.js';
import { va } from './panneau.js';
import { prevoir } from './deroule.js';
import { deuxHeures } from './frise.js';
import { RISQUES } from './scenarios.js';
import { $, bouton, titre, consigne, alerte, note, champ, curseur, rang, marque, deplie, sources } from './commun.js';

const { E } = sim;
/** Ce que le point veut dire pour chaque risque. */
const POINT = { seisme: ['Placer l’épicentre', 'Épicentre'], route: ['Placer la coupure', 'Route visée'] };
export const nomDuPoint = id => POINT[id]?.[1] || 'Point';
const choix = () => [
  $('h2', {}, `Quel danger à ${L.commune?.n || 'cet endroit'} ?`),
  $('div', { class: 'r-tuiles' }, RISQUES.map(r => { const non = sim.impossible(r); return bouton([$('b', {}, r.nom), $('small', {}, non || r.court)], () => sim.choisis(r.id), 'r-tuile', { 'data-risque': r.id, disabled: !!non, style: { borderLeftColor: r.couleur } }); })),
];
const quand = t => { if (!t) return 'au début'; const [a, b] = deuxHeures(t); return `${b} après le début (${a})`; };
const vegetation = q => (q.erreur ? note('La végétation n’a pas pu être lue : vérifiez la connexion, puis déplacez le départ.') : !q.lu ? note('Lecture de la végétation…') : [
  $('p', { class: 'r-vegetation' }, 'Végétation : ', $('b', {}, q.texte), ' ', marque('mesuré', q.source)),
  q.feu === 'pres' && note('Rien ne brûle à cet endroit précis : le feu partira de la végétation la plus proche, à moins de 250 m.'),
  !q.feu && alerte('Rien ne brûle à moins de 250 m : déplacez ce départ.'),
]);
/** Un départ : son numéro, sa commune, ses coordonnées, sa végétation, son heure. */
function depart(d, i, fin) {
  const q = infos(d), pas = 900, max = Math.max(pas, fin - pas), nom = `départ n° ${i + 1}`;
  return $('li', { 'data-depart': i + 1 }, $('b', { class: 'r-depart' }, $('i', { 'aria-hidden': 'true' }, String(i + 1)), `Départ ${i + 1} : ${q.commune}`), $('small', {}, coordonnees(d)), vegetation(q),
    i ? curseur(`Heure du départ ${i + 1}`, d.t, { min: 0, max: Math.max(max, d.t), pas }, '', v => { d.t = v; }, null, quand, () => sim.dateDepart(i, d.t)) : note('Part au début du scénario.'),
    d.t >= fin && alerte('Ce feu part après la fin du scénario : il ne sera pas calculé.'),
    rang(bouton('Déplacer', () => sim.commencePose(i), 'r-second', { 'aria-pressed': String(sim.enPose() === i), 'aria-label': `Déplacer le ${nom}`, 'data-cle': `d${i}-bouge` }), bouton('Effacer', () => sim.effaceDepart(i), 'r-second', { 'aria-label': `Effacer le ${nom}`, 'data-cle': `d${i}-efface` })));
}
/** Où part le feu : le premier départ s'attend tout seul, un toucher suffit. */
function departs() {
  const D = E.departs, n = sim.enPose(), libre = sim.tousLesDeparts().length < sim.MAX_DEPARTS;
  return [
    $('h3', {}, D.length ? 'Départs du feu' : 'Placer le départ du feu'),
    n !== null && [consigne($('b', {}, n < D.length ? `Déplacer le départ ${n + 1}. ` : `Départ ${n + 1}. `), 'Touchez la carte à l’endroit où le feu commence.'),
      rang(bouton('Placer au centre de la carte', () => sim.placePoint(carte.centre()), D.length ? 'r-second' : 'r-second r-fort', { disabled: !E.J, 'data-cle': 'point' }), D.length > 0 && bouton('Annuler', () => sim.commencePose(null), 'r-second', { 'data-cle': 'pose-non' }))],
    D.length > 0 && $('ul', { class: 'r-departs' }, D.map((d, i) => depart(d, i, E.valeurs.incendie.duree * 3600))),
    D.length > 0 && n === null && libre && bouton('Ajouter un autre départ', () => sim.commencePose(D.length), 'r-second r-large', { 'data-cle': 'ajoute-depart' }),
  ];
}
function reglages() {
  const r = E.risque, V = E.valeurs[r.id], C = r.champs.filter(c => !c.si || c.si(V)), autres = C.filter(c => c.fin), premiers = C.filter(c => !c.fin), change = () => sim.regleChange(), n = S.evenements.length;
  return [
    titre(r.titre, () => sim.choisis(null), 'Autre danger'), alerte(E.message),
    r.id === 'incendie' ? departs() : sim.veutPoint() && [
      $('h3', {}, POINT[r.id][0]), consigne(E.point ? 'Point placé. Touchez la carte ailleurs pour le déplacer.' : 'Touchez la carte à l’endroit voulu.'),
      bouton(E.point ? 'Le ramener au centre de la carte' : 'Le placer au centre de la carte', () => sim.placePoint(carte.centre()), 'r-second r-large', { 'data-cle': 'point' }),
    ],
    r.id === 'incendie' && $('h3', {}, 'Vent et sécheresse au départ'),
    premiers.map(c => champ(c, V, change)),
    autres.length > 0 && deplie('Réglages du calcul', autres.map(c => champ(c, V, change))),
    r.id !== 'route' && [$('h3', {}, 'Déroulé'), note(`Début à ${S.heureDebut.replace(/^0/, '').replace(':', ' h ')}. ${n ? `${n} changement${n > 1 ? 's' : ''} prévu${n > 1 ? 's' : ''} en cours de route.` : 'Aucun changement prévu en cours de route.'}`), bouton('Régler l’heure et les changements', () => va('deroule'), 'r-second r-large', { 'data-cle': 'deroule' }),
      r.id === 'incendie' && rang(bouton('Faire tourner le vent', () => prevoir('vent'), 'r-second', { 'data-cle': 'prevoir-vent' }), bouton('Changer la sécheresse', () => prevoir('secheresse'), 'r-second', { 'data-cle': 'prevoir-secheresse' }), bouton('Tracer une ligne d’arrêt', () => prevoir('ligne'), 'r-second', { 'data-cle': 'prevoir-ligne' }))],
    sources(r),
  ];
}
export const etape = {
  id: 'danger', nom: 'Danger', faite: () => !!E.risque,
  cle: () => [E.risque?.id, E.message, !!E.point, ...(E.risque?.id === 'incendie' ? [JSON.stringify(E.departs), sim.enPose(), E.valeurs.incendie.duree, !!E.J, ...E.departs.map(d => { const q = infos(d); return q.lu + '' + q.erreur; })] : []), E.etat, L.commune?.i, E.risque?.champs.filter(c => c.si?.(E.valeurs[E.risque.id])).length, S.evenements.length, S.heureDebut].join(),
  contenu: () => (E.risque ? reglages() : choix()),
  vise: () => E.etat !== 'calcul' && (E.risque?.id === 'incendie' ? sim.enPose() !== null : sim.veutPoint()), touche: p => sim.placePoint(p),
};
