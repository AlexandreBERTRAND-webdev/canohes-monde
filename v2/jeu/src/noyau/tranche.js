// Temps partagé entre les chantiers de fond (blocs, tuiles d'objets, herbe, ville lointaine, façades proches, trafic qui naît). Chacun avance par petites tranches :
// si tous prenaient leur part à la même image, elle durerait deux fois trop longtemps. J.travail compte ce qui est déjà pris ; noyau/monde.js le remet à zéro.
const ENSEMBLE = 7; // ms par image pour tous les chantiers réunis
/** Fin de la tranche d'un chantier (en ms d'horloge) : `ms` au mieux, moins si d'autres ont déjà beaucoup pris, jamais moins du quart. */
export const finTranche = (J, ms) => performance.now() + Math.max(ms / 4, Math.min(ms, ENSEMBLE - (J.travail || 0)));
/** À la fin de sa tranche, le chantier dit depuis quand il travaillait. */
export const compte = (J, debut) => (J.travail = (J.travail || 0) + performance.now() - debut);
