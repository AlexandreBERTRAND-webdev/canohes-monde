// Les moments clés d'un scénario, pour la frise et le bilan : [{ id, t, nom, statut, source, evenement }], dans l'ordre des heures.
// Un lot ajoute les siens avec `fournit` : l'arrivée réelle des secours (lot 6), la fin de l'évacuation (lot 7).
import { TYPES, titreEvenement } from './scenario.js';
import { dansLeLieu } from './lieu.js';

const SOURCES = new Map();
/** f(r) : la liste des repères de ce résultat (r : R.A ou R.B, voir simulation.js). Un même id remplace le précédent. */
export const fournit = (id, f) => SOURCES.set(id, f);
export const TEMPS_APPEL = 180; // traitement de l'appel, secondes (SDIS)

/** Les départs de feu prévus plus tard dans les réglages. Ceux ajoutés en cours de route sont des changements : ils ont déjà leur repère. */
fournit('foyer', r => (r.scenario.danger.type === 'incendie' ? r.scenario.danger.departs.flatMap((d, i) => (d.t > 0 ? [{ t: d.t, nom: `Départ de feu n° ${i + 1}`, statut: 'supposé', source: 'votre scénario' }] : [])) : []));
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

/** court : le mot de la frise, où la phrase entière ne tient pas. */
export const SANS_ROUTE = 'Aucune route à moins de 200 m : rien n’est coupé';
/** Le titre d'un changement, d'après ce que le résultat r en a fait : une coupure posée loin de toute route ne coupe rien. */
export function titreDans(r, e) {
  if (e.type === 'depart' && r?.scenario) { const c = JSON.stringify(e), D = r.scenario.evenements.filter(q => q.type === 'depart'), n = D.findIndex(q => JSON.stringify(q) === c); return n < 0 ? titreEvenement(e) : `Départ de feu n° ${r.scenario.danger.departs.length + n + 1}`; }
  const noms = e.type === 'route' && r?.routes?.noms; if (!noms) return titreEvenement(e);
  const c = JSON.stringify(e), n = r.scenario.evenements.filter(q => q.type === 'route').findIndex(q => JSON.stringify(q) === c);
  return n < 0 ? titreEvenement(e) : noms[n] ? `Route coupée : ${noms[n]}` : SANS_ROUTE;
}
const reperesEvenements = r => r.scenario.evenements.map(e => ({ id: e.type, t: e.t, nom: titreDans(r, e), statut: 'supposé', source: TYPES[e.type].effet ? 'votre hypothèse' : 'votre scénario', evenement: e })).map(q => (q.nom === SANS_ROUTE ? { ...q, court: 'Rien de coupé ici' } : q));
export function reperes(r) {
  if (!r?.D) return [];
  const L = [...SOURCES].flatMap(([id, f]) => f(r).map(q => ({ id, ...q })));
  return [...L, ...reperesEvenements(r)].filter(q => q.t <= r.duree).sort((a, b) => a.t - b.t);
}
