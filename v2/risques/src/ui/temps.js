// La barre de temps, en attendant la frise à repères (lot 2) : lire, arrêter, tirer le curseur.
import * as sim from '../simulation.js';
import { $, bouton } from './commun.js';
import { dec } from './textes.js';
const { E } = sim, H = {};
const FORMES = { lit: 'M7 4l13 8-13 8z', pause: 'M6 4h4v16H6zM14 4h4v16h-4z' };
const image = d => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS(s.namespaceURI, 'path'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); p.setAttribute('d', d); s.append(p); return s; };
export function construit() {
  H.joue = bouton('', () => sim.lecture(), 'r-joue', { 'data-cle': 'joue' });
  H.heure = $('b', { class: 'r-heure' });
  H.curseur = $('input', { type: 'range', min: 0, max: 1000, step: 5, value: 0, 'aria-label': 'Moment de la simulation', on: { input: e => { sim.lecture(false); sim.regle((e.target.value / 1000) * E.duree); }, keydown: e => e.stopPropagation() } });
  return (H.racine = $('div', { class: 'r-temps', hidden: true }, H.joue, H.heure, H.curseur));
}
export const haut = () => (H.racine.hidden ? innerHeight : H.racine.getBoundingClientRect().top);
export function dessine() {
  H.racine.hidden = !E.D || E.risque?.id === 'route';
  const l = E.lecture ? 'pause' : 'lit'; if (H.vu !== l) { H.vu = l; H.joue.replaceChildren(image(FORMES[l])); H.joue.setAttribute('aria-label', E.lecture ? 'Mettre en pause' : 'Lire la simulation'); }
}
export function maj() {
  if (H.racine.hidden) return;
  H.heure.textContent = E.niveaux ? `Mer à + ${dec(E.niveaux[0] + ((E.niveaux[1] - E.niveaux[0]) * E.t) / E.duree, 2)} m` : sim.heures(E.t);
  H.curseur.setAttribute('aria-valuetext', H.heure.textContent);
  if (document.activeElement !== H.curseur || E.lecture) H.curseur.value = E.duree ? (E.t / E.duree) * 1000 : 0;
}
