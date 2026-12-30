// Étape 3 : l'arrivée des secours (lot 6). Pour l'instant : les casernes sur la carte, et les habitants que la crise coupe des secours.
import { E } from '../simulation.js';
import * as carte from '../vue/carte.js';
import { $, bouton, note, consigne } from './commun.js';
import { rond } from './textes.js';
import { redessine } from './panneau.js';
export const etape = {
  id: 'secours', nom: 'Secours', cle: () => [carte.couche('pompiers'), !!E.routes, E.etat].join(),
  contenu: () => [
    $('h2', {}, 'Secours'), note('Étape facultative.'),
    bouton(carte.couche('pompiers') ? 'Cacher les casernes' : 'Montrer les casernes', () => { carte.couche('pompiers', !carte.couche('pompiers')); redessine(); }, 'r-second r-large', { 'aria-pressed': String(carte.couche('pompiers')), 'data-cle': 'casernes' }),
    E.routes && !E.routes.erreur && consigne(`Dans le secteur calculé, ${E.routes.secours.isoles < 1 ? 'aucun habitant n’est coupé' : `${rond(E.routes.secours.isoles)} habitants sont coupés`} des casernes par les routes fermées (estimé).`),
    note('Le trajet et le délai d’arrivée ne sont pas encore calculés.'),
  ],
};
