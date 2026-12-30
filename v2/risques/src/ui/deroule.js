// « Déroulé » : l'heure de début, les changements datés (avant de lancer ou en cours) et tous les moments clés. S'ouvre depuis la frise et depuis l'étape Danger.
import * as sim from '../simulation.js';
import * as sc from '../scenario.js';
import * as carte from '../vue/carte.js';
import { reperes, titreDans, SANS_ROUTE } from '../reperes.js';
import { L } from '../lieu.js';
import { $, bouton, titre, note, consigne, alerte, rang, champ, curseur, marque } from './commun.js';
import { deuxHeures } from './frise.js';
import { redessine, va } from './panneau.js';

const { E, R } = sim, { S, TYPES, BROUILLON } = sc;
/** Durée du scénario, connue ou prévue d'après les réglages. */
export const dureePrevue = () => { if (E.etat === 'fini') return E.duree; const V = E.valeurs[E.risque?.id]; return { incendie: () => V.duree * 3600, crue: () => (V.cas === 'orage' ? Math.min(3, V.montee) : V.montee) * 3.2 * 3600, submersion: () => 172800, tsunami: () => 7200, seisme: () => 60 }[E.risque?.id]?.() ?? 0; };
const sansHeures = () => !!E.niveaux || (E.risque?.id === 'submersion' && E.valeurs.submersion.methode === 'statique'), petit = () => E.risque?.id === 'seisme', saut = () => (petit() ? 5 : 900);
const quand = t => { const [a, b] = deuxHeures(t); return a ? `${b} (${a})` : b; };
/** Un changement a bougé : si un résultat existe, le scénario B suit. */
const change = () => { sim.branche(); redessine(); };
/** « secheresse » est un changement de vent qui garde le vent du moment. */
function commence(quoi) {
  const type = quoi === 'secheresse' ? 'vent' : quoi, V = { ...TYPES[type].valeur() }, t = E.etat === 'fini' ? Math.round(E.t) : 0;
  if (type === 'vent') {
    const D = sc.complete(E.risque.demande(E.valeurs.incendie, E)), [force, de] = sc.ventA(D, t), vise = quoi === 'vent' ? de + 180 : de, ecart = v => Math.abs(((+v - vise + 540) % 360) - 180); // par défaut, le vent se retourne
    V.vent = force; V.vient = TYPES.vent.champs[1].choix.map(c => c[0]).sort((x, y) => ecart(x) - ecart(y))[0];
    if (quoi === 'secheresse') V.secheresse = sc.secheresseA(D, t) === 'extreme' ? 'ordinaire' : 'extreme';
  }
  if (type === 'ordre' && L.selection) V.zone = L.selection.nom;
  BROUILLON.actif = { type, t, valeur: V, titre: quoi === 'secheresse' ? 'Changer la sécheresse' : TYPES[type].nom }; BROUILLON.message = ''; sc.dit(); redessine();
}
/** Ouvre directement un changement à prévoir, depuis une autre étape. */
export function prevoir(quoi) { if (sansHeures()) return; va('deroule'); commence(quoi); }
const oublie = () => { BROUILLON.actif = null; sc.dit(); redessine(); };
const complet = b => { const p = TYPES[b.type].pose; return !p || (p === 'point' ? b.valeur.x !== undefined : b.valeur.points.length > 1); };
function valide() {
  const b = BROUILLON.actif; if (!complet(b)) return;
  sc.ajoute(b.type, b.t, b.valeur); BROUILLON.actif = null; change();
}
function formulaire(b) {
  const T = TYPES[b.type], max = dureePrevue(), pas = petit() ? 1 : max > 7200 ? 300 : 60;
  return [
    titre(b.titre, oublie, 'Annuler'), alerte(BROUILLON.message),
    curseur('Quand', b.t, { min: 0, max: Math.floor(max / pas) * pas, pas }, '', v => { b.t = Math.round(v / pas) * pas; }, null, quand),
    T.pose === 'point' && [consigne(b.valeur.x !== undefined ? 'Point placé. Touchez la carte ailleurs pour le déplacer.' : b.type === 'route' ? 'Touchez la route à couper sur la carte.' : 'Touchez la carte à l’endroit voulu.'), bouton('Le placer au centre de la carte', () => touche(carte.centre()), 'r-second r-large', { 'data-cle': 'b-centre' })],
    T.pose === 'ligne' && [consigne(`Touchez la carte pour poser les points de la ligne : ${b.valeur.points.length} posé${b.valeur.points.length > 1 ? 's' : ''}, deux au moins.`), rang(bouton('Point au centre de la carte', () => touche(carte.centre()), 'r-second', { 'data-cle': 'b-centre' }), bouton('Retirer le dernier', () => { b.valeur.points.pop(); sc.dit(); redessine(); }, 'r-second', { disabled: !b.valeur.points.length })), note('Hypothèse : la ligne est tenue. L’outil ne dit pas avec quels moyens.')],
    T.champs.map(c => champ(c, b.valeur, () => {})),
    b.type === 'ordre' && note('L’évacuation est décidée après validation par le commandant des opérations de secours, puis par le maire ou le préfet. L’ordre lance l’évacuation réglée à l’étape Population. Un ordre de mise à l’abri arrête les départs de ceux qui sont encore chez eux.'),
    T.effet && R.A && note('Avant cette heure, rien ne change. Après, un scénario B est calculé ; le scénario A reste disponible.'),
    bouton('Ajouter ce changement', valide, 'r-go', { disabled: !complet(b), 'data-cle': 'b-ajoute' }),
  ];
}
function touche(p) { const b = BROUILLON.actif; if (!b) return; const q = [Math.round(p.x * 10) / 10, Math.round(p.y * 10) / 10]; if (b.type === 'depart') { BROUILLON.message = sim.refus(p, sim.tousLesDeparts()); if (BROUILLON.message) return redessine(); } if (TYPES[b.type].pose === 'ligne') b.valeur.points.push(q); else [b.valeur.x, b.valeur.y] = q; BROUILLON.message = ''; sc.dit(); redessine(); }
const nomDe = e => titreDans(R.B || R.A, e);
const ligne = (e, i) => {
  const d = saut(), bouge = s => () => { sc.deplace(e, Math.min(dureePrevue(), e.t + s)); change(); }, mot = petit() ? '5 s' : '15 min';
  return $('li', { 'data-evenement': e.type }, $('b', {}, quand(e.t)), $('span', {}, nomDe(e)), (R.B || R.A)?.perdusEvac?.some(q => JSON.stringify(q) === JSON.stringify(e)) && alerte('Aucune zone de l’étape Population ne porte ce nom : cet ordre n’agit sur personne.'), nomDe(e) === SANS_ROUTE && alerte('Enlevez cette coupure, puis touchez la chaussée à couper.'),
    $('div', { class: 'r-rang' }, bouton(`${mot} plus tôt`, bouge(-d), 'r-second', { disabled: e.t <= 0, 'data-cle': `e${i}-tot` }), bouton(`${mot} plus tard`, bouge(d), 'r-second', { disabled: e.t >= dureePrevue(), 'data-cle': `e${i}-tard` }), bouton('Enlever', () => { sc.retire(e); change(); }, 'r-second', { 'aria-label': `Enlever : ${sc.titreEvenement(e)}`, 'data-cle': `e${i}-non` })));
};
function liste() {
  const M = E.etat === 'fini' ? reperes(R[E.nom]) : [], T = sc.typesPour(E.risque?.id);
  return [
    titre('Déroulé du scénario', () => va(E.etat === 'fini' ? 'bilan' : 'danger'), 'Fermer'),
    $('label', { class: 'r-champ' }, $('span', {}, 'Heure de début'), $('input', { type: 'time', class: 'r-texte', value: S.heureDebut, required: true, 'data-cle': 'debut', on: { change: e => { if (/^\d\d:\d\d$/.test(e.target.value)) { S.heureDebut = e.target.value; sim.suitReglages(); } } } })),
    E.etat === 'fini' && $('label', { class: 'r-champ' }, $('span', {}, 'Vitesse de lecture'), $('select', { 'data-cle': 'vitesse-deroule', on: { change: e => { const v = e.target.value; sim.regleRythme(isNaN(v) ? v : +v); } } }, sim.RYTHMES().map(([v, t]) => $('option', { value: v, selected: String(E.rythme) === String(v) }, t)))),
    $('h3', {}, 'Changements en cours de route'),
    !E.risque ? note('Choisissez d’abord un danger.') : !T.length ? note('Ce scénario n’a pas de déroulé.') : sansHeures() ? note('Ce calcul montre un niveau de la mer, sans heures. Pour dater des changements, choisissez la méthode « Avec le temps de remplissage » à l’étape Danger.') : [
      S.evenements.length ? $('ul', { class: 'r-evenements' }, S.evenements.map(ligne)) : note(E.etat === 'fini' ? 'Aucun pour l’instant. Un changement part de l’heure montrée par la frise.' : 'Aucun pour l’instant. Vous pouvez en prévoir avant de lancer, ou en ajouter pendant la lecture.'),
      R.B && rang(bouton('Tout enlever, revenir à A', sim.revientA, 'r-second'), bouton('Repartir de B', sim.repartDeB, 'r-second')),
      $('h3', {}, E.etat === 'fini' ? `Changer à partir de ${quand(E.t)}` : 'Prévoir un changement'),
      $('div', { class: 'r-puces' }, T.flatMap(([id, t]) => [[id, t.nom], ...(id === 'vent' ? [['secheresse', 'Changer la sécheresse']] : [])]).map(([id, nom]) => bouton(nom, () => commence(id), 'r-puce', { 'data-type': id, disabled: id === 'depart' && sim.tousLesDeparts().length >= sim.MAX_DEPARTS }))),
    ],
    M.length > 0 && [$('h3', {}, `Moments clés${R.B ? ` du scénario ${E.nom}` : ''}`), $('ul', { class: 'r-moments' }, M.map(q => $('li', {}, bouton([$('b', {}, quand(q.t)), $('span', {}, q.nom)], () => sim.va(q.t), 'r-moment'), marque(q.statut, q.source))))],
  ];
}
let heure = -1;
export const ecran = {
  id: 'deroule', nom: 'Déroulé',
  cle: () => [E.etat, E.rythme, E.nom, !!E.branche, !!R.B, JSON.stringify(S.evenements), S.heureDebut, !!E.local, !!E.routes, R.B?.routes?.noms?.join(), E.secours?.no, R[E.nom]?.evac?.no, JSON.stringify(S.secours), JSON.stringify(BROUILLON.actif), E.risque?.id].join(),
  contenu: () => { heure = E.t; return BROUILLON.actif ? formulaire(BROUILLON.actif) : liste(); },
  vise: () => !!BROUILLON.actif && !!TYPES[BROUILLON.actif.type].pose, touche,
  maj: () => { if (!E.lecture && !BROUILLON.actif && E.t !== heure) redessine(); }, // « changer à partir de » suit la frise arrêtée
};
