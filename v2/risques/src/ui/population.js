// Étape 4 : la population, évacuation ou mise à l'abri (lot 7). Pour l'instant : ses réglages, avec leurs valeurs par défaut, et ce que l'on sait des habitants du lieu.
import { L } from '../lieu.js';
import * as sim from '../simulation.js';
import { S, REGLAGES } from '../scenario.js';
import { preparees } from '../preparees.js';
import { $, note, champ, liste, marque, bouton } from './commun.js';
import { nombre } from './textes.js';
import { redessine, va } from './panneau.js';

const { E } = sim;
let salles = null, demande = false, panne = false;
const lis = () => { if (demande) return; demande = true; preparees('accueil.json').then(d => { salles = d.salles.liste.filter(s => s.nom); }, () => { panne = true; demande = false; }).finally(redessine); };
const change = () => { sim.suitReglages(); redessine(); };
function reglages() {
  const P = S.population, q = L.selection, z = P.zones[0], autour = (salles || []).map(s => ({ ...s, d: Math.hypot(s.x - L.commune.x, s.y - L.commune.y) })).sort((a, b) => a.d - b.d).slice(0, 15), d = P.destinations[0];
  return [
    liste('Qui est concerné', z ? 'zone' : 'tous', [['tous', `Toute la commune de ${L.commune.n}`], ...(z || q ? [['zone', z?.nom || q.nom]] : [])], v => { P.zones = v === 'zone' && q ? [{ nom: q.nom, x: q.x, y: q.y, poly: Array.from(q.poly) }] : []; change(); }, !q && !z && $('small', { class: 'r-aide' }, 'Pour un quartier ou un établissement, choisissez-le à l’étape Lieu.')),
    liste('Où aller', d?.nom || '', [['', E.risque?.id === 'tsunami' ? 'À pied, vers une hauteur (plus de 5 m)' : 'Sur place, à l’abri'], ...(d && !autour.some(s => s.nom === d.nom) ? [[d.nom, d.nom]] : []), ...autour.map(s => [s.nom, `${s.nom}, à ${nombre(Math.round(s.d / 100) / 10)} km de la mairie`])], v => { const s = autour.find(s => s.nom === v); P.destinations = s ? [{ nom: s.nom, x: s.x, y: s.y }] : []; change(); }, $('small', { class: 'r-aide' }, panne ? 'La liste des salles n’a pas pu être lue.' : 'Salles et gymnases les plus proches. Aucun n’est un lieu d’accueil tant que la mairie ne l’a pas confirmé.')),
    panne && bouton('Relire la liste des salles', () => { panne = false; redessine(); }, 'r-second'),
    champ(REGLAGES.saison, P, change), champ(REGLAGES.part, P, change),
    bouton('Prévoir l’heure de l’ordre', () => va('deroule'), 'r-second r-large', { 'data-cle': 'ordre' }),
  ];
}
export const etape = {
  id: 'population', nom: 'Population', cle: () => [L.commune?.i, E.risque?.id, L.selection?.nom, JSON.stringify(S.population), !!salles, panne].join(),
  contenu: () => {
    if (L.commune && !panne) lis();
    return [
      $('h2', {}, 'Population'), note('Étape facultative.'),
      L.commune && $('p', { class: 'r-consigne' }, `${L.commune.n} : ${nombre(L.commune.h || 0)} habitants permanents. `, marque('officiel', 'INSEE, population municipale')),
      L.commune && E.risque?.id === 'tsunami' && $('p', { class: 'r-consigne', 'data-cle': 'a-pied' }, 'Tsunami : on quitte le rivage à pied, tout de suite, vers une hauteur à plus de 5 m d’altitude. ', marque('officiel', 'altitude de la zone à évacuer de l’État')),
      L.commune && reglages(),
      note('Ces réglages sont gardés avec le scénario. L’évacuation elle-même n’est pas encore calculée.'),
    ];
  },
};
