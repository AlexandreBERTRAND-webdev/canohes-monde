// « Planifier un projet » : écran à part, hors des cinq étapes. Poser un bâtiment, une route ou un événement, et lire à quoi il est exposé.
import { communeEn } from '../../../jeu/src/interface/donnees.js';
import * as sim from '../simulation.js';
import * as projet from '../projet.js';
import { choisisCommune } from '../lieu.js';
import { altitude, vaVoir } from '../vue/ou.js';
import { $, bouton, titre, consigne, alerte, note, rang, curseur } from './commun.js';
import { verdict, synthese, NIVEAUX } from './textes.js';
import { redessine, va, monde } from './panneau.js';

const { E } = sim, { P, TYPES } = projet;
let message = '', venu = false, H = {};
/** Une simulation a été ouverte depuis le projet : le bilan propose d'y revenir. */
export const enAttente = () => venu && !!P.actif;

function choix() {
  const d = projet.dernier();
  return [
    $('h2', {}, 'Quel projet voulez-vous poser ?'), alerte(P.message), note('Il se pose au centre de la carte, ou près de la mairie si vous regardez de loin. Vous le déplacez ensuite.'),
    $('div', { class: 'r-tuiles' }, Object.entries(TYPES).map(([id, t]) => bouton($('b', {}, t.nom), () => { message = ''; projet.choisis(id); }, 'r-tuile', { 'data-projet': id }))),
    d && bouton(`Reprendre : ${TYPES[d.type].nom.toLowerCase()}, ${communeEn(d.x, d.y)?.n || 'dernier lieu'}`, () => projet.reprend(d), 'r-second'),
  ];
}
function pose() {
  const A = P.actif, T = TYPES[A.type], b = projet.dejaBati(), tourne = s => () => projet.regle('cap', A.cap + (s * Math.PI) / 12);
  return [
    titre(T.nom, projet.oublie), alerte(P.message),
    consigne(T.trace ? 'Touchez le sol pour poser un bout de la route, puis l’autre.' : 'Touchez le sol pour déplacer le projet.'),
    note('Commune : ', $('b', {}, P.commune?.n || 'hors du département'), `, altitude ${Math.round(altitude(A.x, A.y))} m.`),
    b > 0.15 && $('p', { class: 'r-alerte' }, 'Il y a déjà un bâtiment à cet endroit.'),
    T.taille && curseur(T.taille[0], A.taille, { min: T.taille[3], max: T.taille[4], pas: T.taille[5] }, T.taille[1], n => projet.regle('taille', n)),
    !T.trace && rang(bouton('Tourner à gauche', tourne(1), 'r-second', { 'data-cle': 'tg' }), bouton('Tourner à droite', tourne(-1), 'r-second', { 'data-cle': 'td' })),
    bouton('Voir les risques ici', projet.analyse, 'r-go'),
  ];
}
const ATTEND = { route: 'Lecture des routes et des accès des secours…', incendie: 'Calcul d’un feu poussé par le vent vers le projet…', crue: 'Calcul d’une grande crue…' };
function voir(l) {
  const R = P.R, A = P.actif, id = l.voir;
  venu = true; choisisCommune(P.commune); sim.choisis(id);
  if (id === 'incendie') { E.point = R.feu.depart; Object.assign(E.valeurs.incendie, { vent: 40, vient: String(R.feu.vient), duree: 4, secheresse: 'sec' }); }
  if (id === 'route') E.point = [A.x, A.y];
  if (id === 'seisme') E.valeurs.seisme.cas = '1428';
  if (id === 'crue') E.valeurs.crue.cas = 'moyen';
  if (id === 'submersion') E.valeurs.submersion.cas = l.niveau === 1 ? '2.8' : '2';
  va('danger'); sim.lance({ sansVol: true, lieu: { x: A.x, y: A.y } });
}
function avis() {
  const T = TYPES[P.actif.type], V = verdict(P), S = V.length && synthese(P, V, T);
  H.part = null;
  return [
    titre(`${T.nom} : ${P.commune?.n || ''}`, projet.modifie, 'Déplacer'),
    S && P.etape === 'fini' && $('p', { class: 'r-phrase r-n' + S.niveau }, S.texte),
    P.attend && [$('p', { class: 'r-consigne', role: 'status' }, ATTEND[P.attend] || 'Calcul en cours…'), $('div', { class: 'r-barre' }, (H.part = $('i', {})))],
    $('ul', { class: 'r-verdict' }, V.map(l => $('li', { 'data-v': l.id }, $('b', {}, l.nom), $('span', { class: 'r-niveau r-n' + (l.niveau ?? 'x') }, l.niveau === null ? 'en cours' : NIVEAUX[l.niveau]), $('p', {}, l.texte), l.voir && P.etape === 'fini' && bouton(l.voir === 'route' ? 'Et si la route est coupée ?' : 'Simuler ici', () => voir(l), 'r-lien')))),
    P.etape === 'fini' && [
      S.conseils.map(t => consigne(t)),
      note('« Rien repéré » ne veut pas dire « sans risque ». Cet avis ne remplace ni le plan de prévention des risques, ni la décision de la mairie.'),
      rang(bouton('Voir le projet', () => vaVoir(P.actif, { d: Math.max(110, projet.cotes().l * 1.9), e: 26 }), 'r-second'), bouton(message || 'Copier le lien', copie, 'r-second'), bouton('Autre projet', projet.oublie, 'r-second')),
    ],
  ];
}
async function copie() { try { await navigator.clipboard.writeText(projet.lien()); message = 'Lien copié'; } catch { message = 'Copie refusée'; } redessine(); setTimeout(() => { message = ''; redessine(); }, 2500); }
export const ecran = {
  id: 'projet', nom: 'Planifier un projet',
  cle: () => [P.etape, P.actif?.type, P.attend, JSON.stringify(P.niveaux), P.message, message, P.commune?.i, monde()].join(),
  contenu: () => { venu = false; return !monde() ? [$('h2', {}, 'Planifier un projet'), note('La vue 3D se charge. Vous pourrez poser votre projet dans quelques secondes.')] : !P.actif ? choix() : P.etape === 'pose' ? pose() : avis(); },
  vise: () => P.etape === 'pose',
  maj: () => { if (H.part?.isConnected) H.part.style.width = Math.round(Math.max(0.04, P.part) * 100) + '%'; },
};
