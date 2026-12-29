// Ajoute au jeu un module de plus (mêmes init et maj que les autres) et change les mots de l'écran d'entrée.
import { MODES, MOTS } from '../../jeu/src/interface/depart.js';
import * as sim from './simulation.js';
import * as projet from './projet.js';
import * as vues from './vue/ou.js';
import * as panneau from './ui/panneau.js';

MOTS.titre = 'Risques 66 : les Pyrénées-Orientales en 3D';
MODES.unshift(['exploration', 'Simuler un risque', 'Crue, mer, tsunami, feu, séisme, route coupée', '🌊', 'risques'], ['exploration', 'Planifier un projet', 'Pose un bâtiment, une route, un événement : à quoi est-il exposé ?', '🏗️', 'projet']);

function init(J) {
  // lien direct : ?x=&y=&suite=risques|projet, ou ?projet=type_x_y_cap_taille
  const p = J.prm, partage = projet.lisLien(p.get('projet'));
  if (partage) { Object.assign(J.joueur, { x: partage.x, y: partage.y }); }
  if (!J.choix && (partage || p.has('suite'))) J.choix = { x: J.joueur.x, y: J.joueur.y, mode: 'exploration', suite: partage ? 'projet' : p.get('suite') };
  vues.init(J);
  sim.init(J);
  projet.init(J);
  panneau.construit(J);
  J.bus.ecoute('pret', () => { panneau.ouvre(J.choix?.suite || null); if (partage) projet.reprend(partage); });
}
function maj(J, dt, t) {
  sim.maj(J, dt, t);
  projet.maj(J, dt, t);
  panneau.maj(J, t);
}
(globalThis.__EN_PLUS ||= []).push({ init, maj });
