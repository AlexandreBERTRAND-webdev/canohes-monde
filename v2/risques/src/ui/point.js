// Lire l'eau en un point touché sur la carte : hauteur à l'heure montrée, heure d'arrivée, hauteur la plus forte, courbe. Pour un séisme, on ne lit que le quartier de 200 m, jamais une maison.
import * as sim from '../simulation.js';
import { S, horloge } from '../scenario.js';
import { sonde, hauteur } from '../sonde.js';
import { B } from '../bus.js';
import { $, bouton, note, marque } from './commun.js';
import { dec } from './textes.js';

const { E } = sim, CALCUL = ['estimé', 'calcul de l’outil'], H = {};
/** Le point touché, ou null. */
export const POINT = { p: null };
const oublie = () => { POINT.p = null; sim.lit(null); };
B.ecoute('commune', oublie);
const lisible = () => E.etat === 'fini' && (sim.eauDe(E.risque?.id) || !!E.seisme);
/** Un toucher sur la carte, calcul fini : rend vrai s'il a servi. */
export function touche(p) { if (!lisible()) return false; if (!lis(p)) return false; POINT.p = { x: p.x, y: p.y }; sim.lit(POINT.p); return true; }
const caseSeisme = p => { const D = E.D, i = Math.floor((p.x - D.x0) / D.dx), j = Math.floor((p.y - D.y0) / D.dx); return i < 0 || j < 0 || i >= D.nx || j >= D.ny ? -1 : j * D.nx + i; };
const lis = p => (E.seisme ? (caseSeisme(p) >= 0 ? {} : null) : sonde(E, p.x, p.y));
const quand = t => (E.niveaux ? `quand la mer atteint + ${dec(E.niveaux[0] + ((E.niveaux[1] - E.niveaux[0]) * t) / E.duree)} m` : sim.auDepart(t) ? 'dès le début' : `${sim.heures(t)} après le début, à ${horloge(S.heureDebut, t)}`);
const metres = h => (h < 0.05 ? 'à sec' : `${dec(h, 2)} m`);
const svg = (n, a) => { const e = document.createElementNS('http://www.w3.org/2000/svg', n); for (const k in a) e.setAttribute(k, a[k]); return e; };
const W = 320, HT = 110, G = 34, BAS = 20;
/** La courbe de la hauteur, avec l'heure montrée. */
function courbe(q) {
  const m = Math.max(0.5, q.max), haut = [0.5, 1, 2, 3, 4, 6, 8, 10, 15, 20, 30].find(v => v >= m) || m, X = t => G + ((W - G - 6) * t) / E.duree, Y = h => 6 + (HT - BAS - 6) * (1 - h / haut), s = svg('svg', { viewBox: `0 0 ${W} ${HT}`, class: 'r-courbe', role: 'img', 'aria-label': `Hauteur d’eau pendant le scénario, au plus ${metres(q.max)}` });
  for (const h of [0, haut / 2, haut]) { s.append(svg('line', { x1: G, x2: W - 6, y1: Y(h), y2: Y(h), class: 'r-c-grille' })); const t = svg('text', { x: G - 5, y: Y(h) + 5, 'text-anchor': 'end' }); t.textContent = dec(h, haut < 2 && h && h < haut ? 2 : haut % 2 && h && h < haut ? 1 : haut < 1 && h ? 1 : 0); s.append(t); }
  for (const u of [0, 0.5, 1]) { const t = svg('text', { x: X(E.duree * u), y: HT - 3, 'text-anchor': u ? (u < 1 ? 'middle' : 'end') : 'start' }); t.textContent = E.niveaux ? `+ ${dec(E.niveaux[0] + (E.niveaux[1] - E.niveaux[0]) * u)} m` : sim.heures(E.duree * u); s.append(t); }
  const pts = q.courbe.map(([t, h]) => `${X(t).toFixed(1)},${Y(h).toFixed(1)}`);
  s.append(svg('polygon', { points: `${X(q.courbe[0][0])},${Y(0)} ${pts.join(' ')} ${X(q.courbe.at(-1)[0])},${Y(0)}`, class: 'r-c-aire' }), svg('polyline', { points: pts.join(' '), class: 'r-c-ligne' }), (H.trait = svg('line', { y1: 4, y2: HT - BAS, class: 'r-c-heure' })), (H.rond = svg('circle', { r: 5, class: 'r-c-rond' })));
  H.place = (t, h) => { for (const a of ['x1', 'x2']) H.trait.setAttribute(a, X(t)); H.rond.setAttribute('cx', X(t)); H.rond.setAttribute('cy', Y(h)); };
  return s;
}
const ligne = (nom, valeur, cle) => $('div', {}, $('dt', {}, nom, marque(...CALCUL)), $('dd', cle ? { 'data-point': cle } : {}, valeur));
export function fiche() {
  H.q = null; if (!lisible()) return null;
  const invite = E.seisme ? 'Touchez la carte pour lire l’effet estimé dans un quartier de 200 m.' : 'Touchez l’eau sur la carte pour lire sa hauteur, son heure d’arrivée et sa courbe.', p = POINT.p, q = p && lis(p);
  if (!q) return [$('h3', {}, E.seisme ? 'Un quartier' : 'La hauteur d’eau en un point'), note(invite)];
  const fin = bouton('Oublier ce point', () => { oublie(); }, 'r-lien', { 'data-cle': 'point-non' });
  if (E.seisme) { const k = caseSeisme(p), M = sim.MODES.dommage, c = E.seisme.classe[k]; return [$('h3', {}, 'Le quartier touché'), $('dl', { class: 'r-chiffres r-point' }, ligne('logements inutilisables dans ce carré de 200 m', c ? M.textes[c - 1] : 'non compté', 'dommage'), ligne('intensité ressentie', dec(E.seisme.I[k]))), note(c ? 'Une part estimée pour tout le quartier. Elle ne dit rien d’une maison en particulier.' : 'Moins de dix bâtiments habités dans ce carré : aucun chiffre.'), fin]; }
  if (q.chezElle) return [$('h3', {}, 'Le point touché'), $('p', { 'data-point': 'chezelle' }, 'Mer, étang ou lit de rivière : l’eau y est déjà avant le début.'), fin];
  if (q.sec) return [$('h3', {}, 'Le point touché'), $('p', { 'data-point': 'sec' }, 'Ce point reste à sec pendant tout ce scénario.'), note('Cela ne veut pas dire qu’il est sans risque.'), fin];
  H.q = q; H.vu = '';
  const r = [$('h3', {}, 'Le point touché'), $('dl', { class: 'r-chiffres r-point' }, ligne(E.niveaux ? 'hauteur d’eau à ce niveau' : 'hauteur d’eau à cette heure', '', 'hauteur'), ligne('hauteur la plus forte', metres(q.max), 'max')), $('p', { 'data-point': 'arrivee' }, q.arrivee < Infinity ? `L’eau arrive ${quand(q.arrivee)}. ` : 'L’eau reste sous 10 cm. ', marque(...CALCUL)), courbe(q), note(`Valeur moyenne d’un carré de ${E.D.dx} m.`), fin];
  H.dd = r[1].querySelector('[data-point=hauteur]'); maj(); return r;
}
/** La valeur suit la frise. */
export function maj() { if (!H.q || !H.dd) return; const h = hauteur(E, H.q.k, E.t), t = metres(h); if (H.vu !== t) { H.vu = t; H.dd.textContent = t; } H.place(E.t, h); }
