// Étape 3 : l'arrivée des secours (lot 6). Pour l'instant : les réglages, les casernes sur la carte, le premier centre possible pour un feu, et les habitants que la crise coupe des secours.
import * as sim from '../simulation.js';
import { S, REGLAGES } from '../scenario.js';
import { preparees } from '../preparees.js';
import { L } from '../lieu.js';
import * as carte from '../vue/carte.js';
import { TEMPS_APPEL } from '../reperes.js';
import { $, bouton, note, champ, deplie, marque } from './commun.js';
import { rond } from './textes.js';
import { redessine } from './panneau.js';

const { E } = sim; let centres = null, demande = false, panne = false;
const lis = () => { if (demande) return; demande = true; preparees('secours.json').then(d => { centres = d.centres; }, () => { panne = true; demande = false; }).finally(redessine); };
const coche = c => { const i = $('input', { type: 'checkbox', 'data-cle': 'i-' + c.nom, on: { change: e => { const I = S.secours.indisponibles.filter(n => n !== c.nom); S.secours.indisponibles = e.target.checked ? [...I, c.nom] : I; sim.suitReglages({ secours: true }); redessine(); } } }); i.checked = S.secours.indisponibles.includes(c.nom); return $('label', { class: 'r-case' }, i, $('span', {}, c.nom)); };
function arrivee() {
  const q = E.secours; if (!q || E.risque?.id !== 'incendie') return null;
  if (q.erreur || q.aucun) return note(q.erreur ? 'Le trajet des secours n’a pas pu être calculé : lecture des routes interrompue.' : 'Aucun centre de secours disponible n’atteint ce point par la route.');
  const min = Math.round((TEMPS_APPEL + S.secours.miseEnRoute * 60 + q.s) / 60);
  return $('p', { class: 'r-consigne' }, `Premier centre possible : ${q.nom}, environ ${min} min après l’appel (3 min d’appel, ${S.secours.miseEnRoute} min de mise en route, ${Math.round(q.s / 60)} min de route libre). `, marque('supposé', 'SDIS 66, routes IGN'));
}
export const etape = {
  id: 'secours', nom: 'Secours', cle: () => [carte.couche('pompiers'), !!E.routes, E.etat, JSON.stringify(S.secours), JSON.stringify(E.secours), !!centres, panne, L.commune?.i].join(),
  contenu: () => {
    if (!panne) lis();
    const pres = (centres || []).map(c => ({ ...c, d: Math.hypot(c.x - L.commune?.x, c.y - L.commune?.y) })).sort((a, b) => a.d - b.d), n = S.secours.indisponibles.length;
    return [
      $('h2', {}, 'Secours'), note('Étape facultative.'), arrivee(),
      champ(REGLAGES.miseEnRoute, S.secours, () => { sim.suitReglages(); redessine(); }),
      deplie(`Centres indisponibles : ${n || 'aucun'}`, panne ? [note('La liste des centres n’a pas pu être lue.'), bouton('Réessayer', () => { panne = false; redessine(); }, 'r-second')] : pres.slice(0, 8).map(coche)),
      bouton(carte.couche('pompiers') ? 'Cacher les casernes' : 'Montrer les casernes', () => { carte.couche('pompiers', !carte.couche('pompiers')); redessine(); }, 'r-second r-large', { 'aria-pressed': String(carte.couche('pompiers')), 'data-cle': 'casernes' }),
      E.routes && !E.routes.erreur && $('p', { class: 'r-consigne' }, `Dans le secteur calculé, ${E.routes.secours.isoles < 1 ? 'aucun habitant n’est coupé' : `${rond(E.routes.secours.isoles)} habitants sont coupés`} des casernes par les routes fermées. `, marque('estimé', 'INSEE et routes IGN')),
      note('Le trajet des secours et l’effet des routes coupées sur leur arrivée ne sont pas encore calculés.'),
    ];
  },
};
