// Réglages du jeu : valeurs de départ, mémoire de l'appareil, annonce aux autres domaines (événement « option »).
import { memoire } from './dom.js';

export const DEFAUTS = {
  vmax: 90,
  aide: true,
  commande: 'boutons', // sur tablette : boutons, volant ou inclinaison (domaine Véhicules)
  gazAuto: false, // la voiture avance toute seule, l'enfant ne fait que tourner et freiner
  son: true,
  voix: true,
  trafic: true,
  heure: null,
  qualite: null,
  simple: true,
  joueurs: true,
};

/** Lit les réglages mémorisés ; l'adresse l'emporte (&q= pour la qualité). Les autres domaines sont prévenus une fois le monde prêt. */
export function charge(J) {
  const gardes = memoire.lis('options', {}) || {};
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
  const gardes = memoire.lis('options', {}) || {};
  memoire.ecris('options', { ...gardes, [cle]: valeur });
  applique(J, cle, valeur);
}
