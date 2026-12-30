// Comparer A et B : même vue, même heure. Ce qui diffère dans les réglages, puis dans les effets.
import * as sim from '../simulation.js';
import { differences } from '../scenario.js';
import { reperes } from '../reperes.js';
import { $, bouton, note, marque } from './commun.js';
import { rond, entre, dec } from './textes.js';
import { deuxHeures } from './frise.js';

const { E, R } = sim, H = {};
/** Hectares atteints à l'heure t. Les heures d'arrivée se trient une fois. */
const trie = (r, c) => ((r.tri ||= {})[c] ||= Float32Array.from(r.feu[c].filter(t => t < Infinity)).sort());
const brule = (r, t) => ['t', 'autre'].map(c => { const T = trie(r, c); let a = 0, b = T.length; while (a < b) { const m = (a + b) >> 1; if (T[m] <= t) a = m + 1; else b = m; } return (a * r.D.dx * r.D.dx) / 1e4; }).sort((a, b) => a - b);
const inonde = (r, t) => { const Q = r.serie; let k = 0; while (k < Q.length - 1 && Q[k + 1][0] <= t) k++; const a = Q[k], b = Q[Math.min(k + 1, Q.length - 1)]; return a === b ? a[1] : a[1] + (b[1] - a[1]) * Math.min(1, Math.max(0, (t - a[0]) / (b[0] - a[0]))); };
const km = (r, t) => (r.routes?.traces || []).reduce((s, q) => s + (q.t <= t ? q.l : 0), 0) / 1000;
const signe = (n, texte) => (Math.abs(n) < 1e-9 || /^0(,0+)?$/.test(texte) ? 'égal' : `${n > 0 ? '+ ' : '− '}${texte}`), ecart = (a, b, f = rond) => signe(b - a, f(Math.abs(b - a)));
/** Les lignes : [quoi, valeur dans A, valeur dans B, écart, statut, source]. */
function lignes() {
  const { A, B } = R, t = E.t, X = [], Y = [], uneDec = n => dec(n, 1), milieu = q => (q[0] + q[1]) / 2;
  if (A.feu) { const a = brule(A, t), b = brule(B, t); X.push(['Surface brûlée, hectares', entre(...a), entre(...b), ecart(milieu(a), milieu(b)), 'estimé', 'calcul de l’outil, sans intervention']); }
  else if (A.serie.length) { const a = inonde(A, t), b = inonde(B, t); X.push(['Surface sous l’eau, km²', uneDec(a), uneDec(b), ecart(a, b, uneDec), 'estimé', 'calcul de l’outil']); }
  if (A.routes?.traces || B.routes?.traces) { const a = km(A, t), b = km(B, t); X.push(['Routes coupées, km', uneDec(a), uneDec(b), ecart(a, b, uneDec), 'estimé', 'routes IGN, secteur calculé']); }
  if (A.local && B.local && !A.local.erreur && !B.local.erreur && !A.seisme) {
    const p = [A, B].map(r => r.local.pop), l = [A, B].map(r => r.local.bat ?? r.local.log);
    Y.push([A.feu ? 'Habitants à moins de 100 m du feu' : 'Habitants dans l’eau', rond(p[0]), rond(p[1]), ecart(...p), 'estimé', 'INSEE, carreaux de 200 m'], [A.feu ? 'Bâtiments à moins de 100 m du feu' : 'Bâtiments dans l’eau', rond(l[0]), rond(l[1]), ecart(...l), 'estimé', 'bâtiments IGN']);
  }
  const M = [A, B].map(r => reperes(r).filter(q => !q.evenement)), ids = [...new Set(M.flat().map(q => q.id))], h = q => (q ? sim.heures(q.t) : 'jamais');
  for (const id of ids) { const [a, b] = M.map(L => L.find(q => q.id === id)), n = { batiment: A.feu ? 'Feu à 100 m d’un logement' : 'Premier logement dans l’eau', route: 'Première route coupée', pointe: 'Pointe', secours: 'Secours possibles' }[id] || (a || b).nom; Y.push([n, h(a), h(b), a && b ? ecart(a.t, b.t, sim.heures) : 'diffère', (a || b).statut, (a || b).source]); }
  return { X, Y };
}
const rangee = ([quoi, a, b, e, statut, source]) => $('tr', {}, $('th', { scope: 'row' }, quoi, marque(statut, source)), $('td', {}, a), $('td', {}, b), $('td', {}, e));
const tableau = (legende, L, classe) => $('table', { class: 'r-tableau ' + classe }, $('caption', {}, legende), $('thead', {}, $('tr', {}, ['', 'A', 'B', 'Écart'].map(t => $('th', { scope: 'col' }, t)))), $('tbody', {}, L.map(rangee)));
let vuA = -1;
const aCetteHeure = X => tableau(`À cet instant : ${deuxHeures(E.t).filter(Boolean).reverse().join(', soit ')}`, X, 'r-instant');
export function comparaison() {
  if (!R.A || !R.B) return null;
  const D = differences(R.A.scenario, R.B.scenario, sim.heures), { X, Y } = lignes(); vuA = E.t; H.instant = aCetteHeure(X);
  return $('section', { class: 'r-comparaison' },
    $('h3', {}, 'Comparer A et B'),
    $('div', { class: 'r-puces', role: 'group', 'aria-label': 'Scénario montré' }, ['A', 'B'].map(n => bouton(n === 'A' ? 'A : départ' : 'B : changé', () => sim.montre(n), 'r-puce', { 'aria-pressed': String(E.nom === n), 'data-montre': n, 'data-cle': 'montre-' + n }))),
    note('La carte garde la même vue et la même heure quand vous passez de l’un à l’autre.'),
    $('table', { class: 'r-tableau r-reglages' }, $('caption', {}, 'Ce que vous avez changé', marque('supposé', 'vos réglages')), $('thead', {}, $('tr', {}, ['Réglage', 'A', 'B'].map(t => $('th', { scope: 'col' }, t)))), $('tbody', {}, D.map(([n, a, b]) => $('tr', {}, $('th', { scope: 'row' }, n), $('td', {}, a), $('td', {}, b))))),
    H.instant, Y.length > 0 && tableau('Sur tout le scénario', Y, 'r-entier'));
}
/** Le premier tableau suit la frise. */
export function maj() { if (!H.instant?.isConnected || E.t === vuA || !R.B) return; vuA = E.t; const n = aCetteHeure(lignes().X); H.instant.replaceWith(n); H.instant = n; }
