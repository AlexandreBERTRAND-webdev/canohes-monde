// Les moments clés d'un scénario, pour la frise et le bilan : [{ id, t, nom, statut, source, evenement }], dans l'ordre des heures.
// Un lot ajoute les siens avec `fournit` : l'arrivée réelle des secours (lot 6), la fin de l'évacuation (lot 7).
import { TYPES, titreEvenement } from './scenario.js';
import { dansLeLieu } from './lieu.js';

const SOURCES = new Map();
/** f(r) : la liste des repères de ce résultat (r : R.A ou R.B, voir simulation.js). Un même id remplace le précédent. */
export const fournit = (id, f) => SOURCES.set(id, f);
export const TEMPS_APPEL = 180; // traitement de l'appel, secondes (SDIS)

fournit('batiment', r => (r.local?.premier < Infinity && r.local.premier >= 0 ? [{ t: r.local.premier, nom: r.feu ? 'Feu à 100 m d’un logement' : 'Premier logement dans l’eau', statut: 'estimé', source: 'calcul de l’outil, bâtiments IGN' }] : []));
/** Une route se compte dans le lieu choisi si l'un de ses points y est. */
const ici = q => { for (let i = 0; i < q.p.length; i += 2) if (dansLeLieu(q.x + q.p[i], q.y + q.p[i + 1])) return true; return false; };
fournit('route', r => {
  if (!r.base?.traces) return [];
  if (r.premiereDe !== r.base || r.premiereLieu !== r.scenario.lieu) { r.premiereDe = r.base; r.premiereLieu = r.scenario.lieu; r.premiere = r.base.traces.find(q => q.t >= 0 && ici(q)); }
  const q = r.premiere; return q ? [{ t: q.t, nom: `Première route coupée${q.nom ? ' : ' + q.nom : ''}`, statut: 'estimé', source: 'calcul de l’outil, routes IGN' }] : [];
});
fournit('pointe', r => { if (!r.max || !r.serie.length) return []; let m = r.serie[0]; for (const q of r.serie) if (q[1] > m[1]) m = q; return m[1] > 0 ? [{ t: m[0], nom: 'Pointe : eau la plus étendue', statut: 'estimé', source: 'calcul de l’outil' }] : []; });
fournit('secours', r => (r.secours?.s ? [{ t: TEMPS_APPEL + r.scenario.secours.miseEnRoute * 60 + r.secours.s, nom: `Secours possibles sur place : ${r.secours.nom}`, statut: 'supposé', source: `3 min d’appel, ${r.scenario.secours.miseEnRoute} min de mise en route, ${Math.round(r.secours.s / 60)} min de route libre` }] : []));

export const reperesEvenements = (evenements, noms = []) => { let n = 0; return evenements.map(e => ({ id: e.type, t: e.t, nom: e.type === 'route' ? `Route coupée${noms[n++] ? ' : ' + noms[n - 1] : ''}` : titreEvenement(e), statut: 'supposé', source: TYPES[e.type].effet ? 'votre hypothèse' : 'votre scénario', evenement: e })); };
export function reperes(r) {
  if (!r?.D) return [];
  const L = [...SOURCES].flatMap(([id, f]) => f(r).map(q => ({ id, ...q })));
  return [...L, ...reperesEvenements(r.scenario.evenements, r.routes?.noms)].filter(q => q.t <= r.duree).sort((a, b) => a.t - b.t);
}
