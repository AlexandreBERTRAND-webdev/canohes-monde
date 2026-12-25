// Réglages du jeu : valeurs de départ, mémoire de l'appareil, annonce aux autres domaines (événement « option »).
import { memoire } from './dom.js';

export const DEFAUTS = {
  vmax: 90,
  aide: true, // suit la route quand on lâche le volant, ralentit avant les virages ; ne retient jamais le joueur
  commande: 'boutons', // sur tablette : boutons, volant ou inclinaison (domaine Véhicules)
  gazAuto: false, // la voiture avance toute seule, l'enfant ne fait que tourner et freiner
  son: true,
  voix: true,
  trafic: true, // false : aucune autre voiture, true : un peu, 'beaucoup'
  heure: null,
  qualite: null,
  simple: true,
  joueurs: true,
};

const BORNES = { vmax: [20, 200], heure: [0, 24], qualite: [0, 3] };
/** Un réglage gardé dans l'appareil peut être abîmé ou venir d'une ancienne version : celui-là ne compte pas. */
function bon(cle, v) {
  if (cle in BORNES) return Number.isFinite(v) && v >= BORNES[cle][0] && v <= BORNES[cle][1];
  if (cle === 'commande') return ['boutons', 'volant', 'inclinaison'].includes(v);
  if (cle === 'trafic') return [false, true, 'beaucoup'].includes(v);
  return !(cle in DEFAUTS) || typeof v === typeof DEFAUTS[cle];
}
const lisGardes = () => Object.fromEntries(Object.entries(memoire.lis('options', {})).filter(([cle, v]) => bon(cle, v)));

/** Lit les réglages mémorisés ; l'adresse l'emporte (&q= pour la qualité). Les autres domaines sont prévenus une fois le monde prêt. */
export function charge(J) {
  const gardes = lisGardes();
  J.options = { ...DEFAUTS, ...J.options, ...gardes };
  if (J.prm.has('essai')) J.options = { ...DEFAUTS, ...J.options, voix: false };
  J.bus.ecoute('pret', () => {
    for (const [cle, valeur] of Object.entries(gardes)) if (cle in DEFAUTS && valeur !== null) applique(J, cle, valeur);
  });
}

function applique(J, cle, valeur) {
  if (cle === 'heure' && valeur !== null) J.regleHeure?.(valeur);
  if (cle === 'qualite' && valeur !== null && !J.prm.has('q')) J.regleQualite?.(valeur);
  J.bus.emet('option', { cle, valeur });
}

/** Change un réglage, le garde dans l'appareil et prévient tout le monde. */
export function regle(J, cle, valeur) {
  J.options[cle] = valeur;
  const gardes = lisGardes();
  memoire.ecris('options', { ...gardes, [cle]: valeur });
  applique(J, cle, valeur);
}
