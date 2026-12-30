// Comparer A et B : même vue, même heure. Ce qui diffère dans les réglages, puis dans les effets.
import * as sim from '../simulation.js';
import { differences } from '../scenario.js';
import { reperes, titreDans } from '../reperes.js';
import { $, bouton, note, marque } from './commun.js';
import { rond, arrondi, entre, fourchette, dec } from './textes.js';
import { bon } from '../evacuer.js';
import { deuxHeures } from './frise.js';

const { E, R } = sim, H = {};
/** Hectares atteints à l'heure t. Les heures d'arrivée se trient une fois. */
const trie = (r, c) => ((r.tri ||= {})[c] ||= Float32Array.from(r.feu[c].filter(t => t < Infinity)).sort());
const brule = (r, t) => ['t', 'autre'].map(c => { const T = trie(r, c); let a = 0, b = T.length; while (a < b) { const m = (a + b) >> 1; if (T[m] <= t) a = m + 1; else b = m; } return (a * r.D.dx * r.D.dx) / 1e4; }).sort((a, b) => a - b);
const inonde = (r, t) => { const Q = r.serie; let k = 0; while (k < Q.length - 1 && Q[k + 1][0] <= t) k++; const a = Q[k], b = Q[Math.min(k + 1, Q.length - 1)]; return a === b ? a[1] : a[1] + (b[1] - a[1]) * Math.min(1, Math.max(0, (t - a[0]) / (b[0] - a[0]))); };
const km = (r, t) => (r.routes?.traces || []).reduce((s, q) => s + (q.t <= t ? q.l : 0), 0) / 1000;
const signe = (n, texte) => (Math.abs(n) < 1e-9 || /^0(,0+)?$/.test(texte) ? 'égal' : `${n > 0 ? '+ ' : '− '}${texte}`), ecart = (a, b) => { const d = arrondi(b) - arrondi(a); return signe(d, Math.abs(d).toLocaleString('fr-FR')); }, dixieme = n => Math.round(n * 10) / 10, minute = t => (t < 90 ? Math.round(t) : t < 5400 ? Math.round(t / 60) * 60 : Math.floor(t / 60) * 60); // sur les valeurs affichées
/** Les lignes : [quoi, valeur dans A, valeur dans B, écart, statut, source]. */
function lignes() {
  const { A, B } = R, t = E.t, X = [], Y = [], uneDec = n => dec(n, 1), ecartEntre = (a, b) => { const [x, y] = [0, 1].map(i => arrondi(b[i]) - arrondi(a[i])), [u, v] = [ecart(a[0], b[0]), ecart(a[1], b[1])]; return x === y ? u : `${u} à ${v}`.replace('égal', '0'); };
  if (A.feu) { const a = brule(A, t), b = brule(B, t); X.push(['Surface brûlée, hectares', ...[a, b].map(q => fourchette(...q)), ecartEntre(a, b), 'estimé', 'calcul de l’outil, sans autre intervention que ce qui est supposé']); }
  else if (A.serie.length) { const a = inonde(A, t), b = inonde(B, t); X.push(['Surface sous l’eau, km²', uneDec(a), uneDec(b), signe(dixieme(b) - dixieme(a), uneDec(Math.abs(dixieme(b) - dixieme(a)))), 'estimé', 'calcul de l’outil']); }
  if (A.routes?.traces || B.routes?.traces) { const a = km(A, t), b = km(B, t); X.push(['Routes coupées, km', uneDec(a), uneDec(b), signe(dixieme(b) - dixieme(a), uneDec(Math.abs(dixieme(b) - dixieme(a)))), 'estimé', 'routes IGN, secteur calculé']); }
  if (A.local && B.local && !A.local.erreur && !B.local.erreur && A.feu) for (const [c, quoi, source] of [['pop', 'Habitants', 'INSEE, carreaux de 200 m'], ['bat', 'Bâtiments', 'bâtiments IGN']]) {
    const [a, b] = [A, B].map(r => [r.local.prudent[c], r.local.severe[c]].sort((x, y) => x - y)); Y.push([`${quoi} à moins de 100 m du feu`, entre(...a), entre(...b), ecartEntre(a, b), 'estimé', source]);
  } else if (A.local && B.local && !A.local.erreur && !B.local.erreur && !A.seisme) {
    const p = [A, B].map(r => r.local.pop), l = [A, B].map(r => r.local.bat ?? r.local.log);
    Y.push(['Habitants dans l’eau', rond(p[0]), rond(p[1]), ecart(...p), 'estimé', 'INSEE, carreaux de 200 m'], ['Bâtiments dans l’eau', rond(l[0]), rond(l[1]), ecart(...l), 'estimé', 'bâtiments IGN']);
  }
  const M = [A, B].map(r => reperes(r).filter(q => !q.evenement)), ids = [...new Set(M.flat().map(q => q.id))], h = q => (q ? sim.heures(q.t) : 'jamais');
  for (const id of ids) { const [a, b] = M.map(L => L.find(q => q.id === id)), n = { batiment: A.feu ? 'Feu à 100 m d’un logement' : 'Premier logement dans l’eau', route: 'Première route coupée', pointe: 'Pointe', secours: 'Secours possibles', renforts: 'Renforts nécessaires', appareil: 'Appareil venu de Nîmes', evacuation: 'Fin de l’évacuation', dernier: 'Dernier départ possible' }[id] || (a || b).nom; Y.push([n, h(a), h(b), a && b ? signe(minute(b.t) - minute(a.t), sim.heures(Math.abs(minute(b.t) - minute(a.t)))) : 'diffère', (a || b).statut, (a || b).source]); }
  const V = [A, B].map(r => (bon(r) && !r.fictif ? r.evac : null)); if (V[0] && V[1]) {
    const m = V.map(q => (q.premier < Infinity ? q.premier - q.sims.retenu.fin : null)), dit = v => (v === null ? 'non atteinte' : `${v < 0 ? '− ' : ''}${sim.heures(Math.abs(v))}`), d = m[0] !== null && m[1] !== null && minute(Math.abs(m[1] - m[0]));
    Y.push(['Marge : du dernier arrivé au danger dans la zone', dit(m[0]), dit(m[1]), d === false ? '' : signe(Math.sign(m[1] - m[0]) * d, sim.heures(d)), 'supposé', 'sans prévoir le trafic']);
    const b = V.map(q => q.sims.retenu.bloques); if (b[0] >= 1 || b[1] >= 1) Y.push(['Personnes bloquées', rond(b[0]), rond(b[1]), ecart(...b), 'supposé', 'sans prévoir le trafic']);
  }
  return { X, Y };
}
const rangee = ([quoi, a, b, e, statut, source]) => $('tr', {}, $('th', { scope: 'row' }, quoi, marque(statut, source)), $('td', {}, a), $('td', {}, b), $('td', {}, e));
const tableau = (legende, L, classe) => $('table', { class: 'r-tableau ' + classe }, $('caption', {}, legende), $('thead', {}, $('tr', {}, ['', 'A', 'B', 'Écart'].map(t => $('th', { scope: 'col' }, t)))), $('tbody', {}, L.map(rangee)));
let vuA = -1;
const aCetteHeure = X => tableau(`À cet instant : ${deuxHeures(E.t).filter(Boolean).reverse().join(', soit ')}`, X, 'r-instant');
export function comparaison() {
  if (!R.A || !R.B) return null;
  const D = differences(R.A.scenario, R.B.scenario, sim.heures, (e, dansB) => titreDans(dansB ? R.B : R.A, e)), { X, Y } = lignes(); vuA = E.t; H.instant = aCetteHeure(X);
  return $('section', { class: 'r-comparaison' },
    $('h3', {}, 'Comparer A et B'),
    $('div', { class: 'r-puces', role: 'group', 'aria-label': 'Scénario montré' }, ['A', 'B'].map(n => bouton(n === 'A' ? 'A : départ' : 'B : changé', () => sim.montre(n), 'r-puce', { 'aria-pressed': String(E.nom === n), 'data-montre': n, 'data-cle': 'montre-' + n }))),
    note('La carte garde la même vue et la même heure quand vous passez de l’un à l’autre.'),
    $('table', { class: 'r-tableau r-reglages' }, $('caption', {}, 'Ce que vous avez changé ', marque('supposé', 'vos réglages')), $('thead', {}, $('tr', {}, ['Réglage', 'A', 'B'].map(t => $('th', { scope: 'col' }, t)))), $('tbody', {}, D.map(([n, a, b]) => $('tr', {}, $('th', { scope: 'row' }, n), $('td', {}, a), $('td', {}, b))))),
    H.instant, Y.length > 0 && tableau('Sur tout le scénario', Y, 'r-entier'));
}
/** Le premier tableau suit la frise. */
export function maj() { if (!H.instant?.isConnected || E.t === vuA || !R.B) return; vuA = E.t; const n = aCetteHeure(lignes().X); H.instant.replaceWith(n); H.instant = n; }
