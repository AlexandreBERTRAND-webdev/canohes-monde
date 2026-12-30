// Pièces communes à toutes les étapes : boutons, champs, listes, légende. Aucune étape ne fabrique les siennes.
import { el } from '../../../jeu/src/interface/dom.js';
import { nombre } from './textes.js';
import { AVERTISSEMENT } from './scenarios.js';
export const $ = el;
export const bouton = (texte, f, classe = '', o = {}) => $('button', { type: 'button', class: classe, ...o, on: { click: f } }, texte);
export const titre = (t, retour, mot = 'Changer') => $('header', { class: 'r-titre' }, $('h2', {}, t), retour && bouton(mot, retour, 'r-lien'));
export const consigne = (...t) => $('p', { class: 'r-consigne' }, ...t);
export const alerte = t => t && $('p', { class: 'r-alerte', role: 'alert' }, t);
export const note = (...t) => $('p', { class: 'r-note' }, ...t);
export const rang = (...b) => $('div', { class: 'r-rang' }, ...b);
export const deplie = (mot, ...e) => $('details', { class: 'r-plus' }, $('summary', {}, mot), ...e);
/** D'où vient un chiffre : « mesuré », « officiel », « estimé » ou « supposé », et sa source. Tout chiffre du bilan en porte un. */
export const STATUTS = ['mesuré', 'officiel', 'estimé', 'supposé'];
export const marque = (statut, source) => { if (!STATUTS.includes(statut)) throw new Error('statut inconnu : ' + statut); return $('small', { class: 'r-statut', 'data-statut': statut }, $('b', {}, statut), source && ` · ${source}`); };
/** fin : appelé quand on lâche le curseur ; enMots : n → texte, à la place du nombre et de son unité. */
export function curseur(nom, v, { min, max, pas }, unite, f, aide, enMots, fin) {
  const dit = enMots || (n => `${nombre(n)} ${unite}`.trim()), o = $('output', {}, dit(v)), i = $('input', { type: 'range', min, max, step: pas, 'aria-label': nom, 'aria-valuetext': dit(v), 'data-cle': 'c-' + nom, on: { change: () => fin?.(), input: e => { f(+e.target.value); o.textContent = dit(+e.target.value); i.setAttribute('aria-valuetext', o.textContent); } } });
  i.value = v;
  return $('label', { class: 'r-champ' }, $('span', {}, nom, o), i, aide);
}
export const liste = (nom, v, choix, f, aide) => $('label', { class: 'r-champ' }, $('span', {}, nom), $('select', { 'data-cle': 'l-' + nom, on: { change: e => f(e.target.value) } }, choix.map(([id, t]) => $('option', { value: id, selected: id === v }, t))), aide);
/** Un réglage de scenarios.js. V : les valeurs ; change : appelé quand d'autres champs peuvent apparaître. */
export function champ(c, V, change) {
  const aide = c.aide && $('small', { class: 'r-aide' }, c.aide);
  if (c.type === 'choix') return liste(c.nom, V[c.id], c.choix, v => { V[c.id] = v; change(); }, aide);
  if (c.type === 'case') { const i = $('input', { type: 'checkbox', on: { change: e => { V[c.id] = e.target.checked; change(); } } }); i.checked = V[c.id]; return $('label', { class: 'r-case' }, i, $('span', {}, c.nom)); }
  if (c.type === 'texte') return $('label', { class: 'r-champ' }, $('span', {}, c.nom), $('input', { type: 'text', class: 'r-texte', value: V[c.id], maxlength: c.max, placeholder: c.invite, 'data-cle': 't-' + c.id, on: { input: e => { V[c.id] = e.target.value; }, change } }), aide);
  return curseur(c.nom, V[c.id], c, c.unite, v => { V[c.id] = v; }, aide, null, change);
}
export const sources = r => { const d = deplie('Méthode, limites et sources', $('p', {}, AVERTISSEMENT), $('ul', {}, r.methode.map(t => $('li', {}, t))), $('p', {}, $('b', {}, 'Contrôle. '), r.controle), $('ul', {}, r.sources.map(s => $('li', {}, $('a', { href: s.u, target: '_blank', rel: 'noopener' }, s.t))))); d.classList.add('r-sources'); return d; };
/** L : { titre, note, lignes: [[texte, couleur, signe]] } ; signe : trait (tirets), plein, point, ou rien (aplat). */
export const legende = L => [$('b', {}, L.titre), $('ul', {}, L.lignes.map(([t, c, s]) => $('li', {}, $('i', { class: s ? 'r-s-' + s : '', style: s === 'trait' || s === 'plein' ? { borderTopColor: c } : { background: c } }), t))), L.note && $('small', {}, L.note)];
