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
export function curseur(nom, v, { min, max, pas }, unite, f, aide) {
  const dit = n => `${nombre(n)} ${unite}`, o = $('output', {}, dit(v)), i = $('input', { type: 'range', min, max, step: pas, 'aria-label': nom, 'aria-valuetext': dit(v), on: { input: e => { f(+e.target.value); o.textContent = dit(+e.target.value); i.setAttribute('aria-valuetext', o.textContent); } } });
  i.value = v;
  return $('label', { class: 'r-champ' }, $('span', {}, nom, o), i, aide);
}
export const liste = (nom, v, choix, f, aide) => $('label', { class: 'r-champ' }, $('span', {}, nom), $('select', { on: { change: e => f(e.target.value) } }, choix.map(([id, t]) => $('option', { value: id, selected: id === v }, t))), aide);
/** Un réglage de scenarios.js. V : les valeurs ; change : appelé quand d'autres champs peuvent apparaître. */
export function champ(c, V, change) {
  const aide = c.aide && $('small', { class: 'r-aide' }, c.aide);
  if (c.type === 'choix') return liste(c.nom, V[c.id], c.choix, v => { V[c.id] = v; change(); }, aide);
  if (c.type === 'case') { const i = $('input', { type: 'checkbox', on: { change: e => { V[c.id] = e.target.checked; } } }); i.checked = V[c.id]; return $('label', { class: 'r-case' }, i, $('span', {}, c.nom)); }
  return curseur(c.nom, V[c.id], c, c.unite, v => { V[c.id] = v; }, aide);
}
export const sources = r => deplie('Méthode, limites et sources', $('p', {}, AVERTISSEMENT), $('ul', {}, r.methode.map(t => $('li', {}, t))), $('p', {}, $('b', {}, 'Contrôle. '), r.controle), $('ul', {}, r.sources.map(s => $('li', {}, $('a', { href: s.u, target: '_blank', rel: 'noopener' }, s.t)))));
/** L : { titre, note, lignes: [[texte, couleur, signe]] } ; signe : trait (tirets), plein, point, ou rien (aplat). */
export const legende = L => [$('b', {}, L.titre), $('ul', {}, L.lignes.map(([t, c, s]) => $('li', {}, $('i', { class: s ? 'r-s-' + s : '', style: s === 'trait' || s === 'plein' ? { borderTopColor: c } : { background: c } }), t))), L.note && $('small', {}, L.note)];
