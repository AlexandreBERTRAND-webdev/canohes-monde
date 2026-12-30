// L'aspect du monde. « carte », par défaut : ni ombres portées, ni nuages, lumière neutre et peu de brume, pour lire le terrain. « réel » : le rendu d'origine du monde 3D, au choix.
// À importer avant le démarrage du monde : la première image est déjà la bonne.
import * as ombres from '../../../jeu/src/rendu/ombres.js';
import * as nuages from '../../../jeu/src/rendu/nuages.js';
import * as ciel from '../../../jeu/src/rendu/ciel.js';
let carte = true;
const regle = () => { ombres.REGLAGES.actives = nuages.REGLAGES.actifs = !carte; ciel.REGLAGES.neutre = carte; };
regle();
export const estCarte = () => carte;
export function choisis(J, enCarte) { if (enCarte === carte) return; carte = enCarte; regle(); ombres.regle(J); ciel.refait(J); }
