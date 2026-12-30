// La frise du temps : lire, arrêter, avancer ou reculer d'un pas, tirer le curseur, choisir la vitesse, aller à un moment clé, passer de A à B.
import * as sim from '../simulation.js';
import { S, horloge } from '../scenario.js';
import { reperes } from '../reperes.js';
import { $, bouton } from './commun.js';
import { dec } from './textes.js';
import { va } from './panneau.js';

const { E, R } = sim, H = {};
const FORMES = { lit: 'M7 4l13 8-13 8z', pause: 'M6 4h4v16H6zM14 4h4v16h-4z', avant: 'M5 4h3v16H5zM20 4v16L9 12z', apres: 'M16 4h3v16h-3zM4 4l11 8-11 8z' };
const image = d => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS(s.namespaceURI, 'path'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); p.setAttribute('d', d); s.append(p); return s; };
/** Le temps écoulé en clair, ou le niveau de la mer quand le calcul n'a pas d'heures. */
export const moment = t => (E.niveaux ? `mer à + ${dec(E.niveaux[0] + ((E.niveaux[1] - E.niveaux[0]) * t) / E.duree, 2)} m` : sim.heures(t));
/** Les deux heures : celle du scénario et le temps écoulé. */
export const deuxHeures = t => [E.niveaux ? '' : horloge(S.heureDebut, t, !!E.seisme), moment(t)];
const pose = v => { sim.lecture(false); sim.regle(E.niveaux || E.duree < 7200 ? v : Math.round(v / 60) * 60); };

export function construit() {
  H.recule = bouton([image(FORMES.avant)], () => sim.avance(-1), 'r-pas', { 'aria-label': 'Reculer d’un pas', 'data-cle': 'recule' });
  H.joue = bouton('', () => sim.lecture(), 'r-joue', { 'data-cle': 'joue' });
  H.avance = bouton([image(FORMES.apres)], () => sim.avance(1), 'r-pas', { 'aria-label': 'Avancer d’un pas', 'data-cle': 'avance' });
  H.scenario = $('span', { class: 'r-montre' }, $('small', {}, 'Heure', $('span', { class: 'r-long' }, ' du scénario')), (H.heure = $('b', { class: 'r-heure' })));
  H.ecoule = $('span', { class: 'r-montre' }, (H.motEcoule = $('small', {}, $('span', { class: 'r-long' }, 'Temps '), 'écoulé')), (H.motNiveau = $('small', { hidden: true }, 'Niveau')), (H.duree = $('b', { class: 'r-ecoule' })));
  H.vitesse = $('select', { 'aria-label': 'Vitesse de lecture', 'data-cle': 'vitesse', on: { change: e => { const v = e.target.value; sim.regleRythme(isNaN(v) ? v : +v); } } });
  H.ab = $('span', { class: 'r-ab', role: 'group', 'aria-label': 'Scénario montré', hidden: true }, ['A', 'B'].map(n => (H[n] = bouton(n, () => sim.montre(n), 'r-puce', { 'data-ab': n }))));
  H.change = bouton('Changer à partir de maintenant', () => { sim.lecture(false); va('deroule'); }, 'r-second r-change', { 'data-cle': 'change' });
  const touches = { ArrowLeft: () => sim.avance(-1), ArrowDown: () => sim.avance(-1), ArrowRight: () => sim.avance(1), ArrowUp: () => sim.avance(1), PageDown: () => sim.avance(-10), PageUp: () => sim.avance(10), Home: () => sim.va(0), End: () => sim.va(E.duree) };
  H.curseur = $('input', { type: 'range', min: 0, max: 1000, step: 1, value: 0, 'aria-label': 'Moment du scénario', on: { input: e => pose((e.target.value / 1000) * E.duree), keydown: e => { e.stopPropagation(); if (touches[e.key]) { e.preventDefault(); touches[e.key](); } } } });
  H.traits = $('div', { class: 'r-traits', 'aria-hidden': 'true' });
  H.reperes = $('div', { class: 'r-reperes', role: 'group', 'aria-label': 'Moments clés' });
  return (H.racine = $('div', { class: 'r-temps', role: 'region', 'aria-label': 'Frise du temps', hidden: true },
    $('div', { class: 'r-commandes' }, H.recule, H.joue, H.avance, H.scenario, H.ecoule, H.ab, H.vitesse, H.change), $('div', { class: 'r-rail' }, H.curseur, H.traits), H.reperes));
}
export const haut = () => (H.racine.hidden ? innerHeight : H.racine.getBoundingClientRect().top);
export function dessine() {
  H.racine.hidden = !E.D || E.risque?.id === 'route'; if (H.racine.hidden) return;
  const l = E.lecture ? 'pause' : 'lit'; if (H.vu !== l) { H.vu = l; H.joue.replaceChildren(image(FORMES[l])); H.joue.setAttribute('aria-label', E.lecture ? 'Mettre en pause' : 'Lire la simulation'); }
  const V = sim.RYTHMES(), c = V.map(v => v[0]).join(); if (H.choix !== c) { H.choix = c; H.vitesse.replaceChildren(...V.map(([v, t]) => $('option', { value: v }, t))); } H.vitesse.value = String(E.rythme); maj(); // l'heure écrite suit aussitôt un clic
  H.ab.hidden = !R.B; for (const n of ['A', 'B']) H[n].setAttribute('aria-pressed', String(E.nom === n)); H.ab.title = 'A : scénario de départ. B : avec vos changements.';
  H.scenario.hidden = !!E.niveaux; H.motEcoule.hidden = !!E.niveaux; H.motNiveau.hidden = !E.niveaux; H.change.hidden = !!E.niveaux || E.etat !== 'fini';
  const L = E.etat === 'fini' ? reperes(R[E.nom]) : [], k = L.map(q => q.id + q.t + q.nom).join('|') + E.nom + S.heureDebut + innerWidth + H.racine.clientWidth;
  if (k !== H.cle) { H.cle = k; H.liste = L; pastilles(L); }
}
/** Sans place pour tous, ceux-ci partent d'abord, dans cet ordre ; puis le dernier ; les changements de l'utilisateur en tout dernier. */
const CEDENT = ['foyer', 'route', 'appareil', 'batiment'];
function pastilles(L) {
  // un trait par moment ; son numéro ne s'écrit que s'il a la place
  let x = -100; const l = H.traits.clientWidth || 600;
  H.traits.replaceChildren(...L.map((q, i) => { const p = E.duree ? q.t / E.duree : 0, libre = p * l - x > 20; if (libre) x = p * l; return $('i', { class: q.evenement ? 'r-voulu' : '', style: { left: (p * 100).toFixed(2) + '%' } }, libre && String(i + 1)); }));
  H.reperes.hidden = !L.length;
  H.reperes.replaceChildren(...L.map((q, i) => bouton([$('b', {}, `${i + 1}. ${moment(q.t)} `), q.court || q.nom], () => sim.va(q.t), 'r-repere' + (q.evenement ? ' r-voulu' : ''), { 'data-repere': q.id, title: `${q.nom} (${q.statut} : ${q.source})` })));
  // ceux qui ne tiennent pas sur la ligne se lisent dans « Déroulé »
  const P = [...H.reperes.children]; if (!P.length) return; const y = P[0].offsetTop; if (P.at(-1).offsetTop <= y + 4) return;
  const tous = bouton(`Tous (${L.length})`, () => va('deroule'), 'r-repere', { 'data-repere': 'tous' }); H.reperes.append(tous);
  while (tous.offsetTop > y + 4 && P.length > 1) { const c = CEDENT.find(id => L.some(q => q.id === id && !q.evenement)); let k = c ? L.findLastIndex(q => q.id === c && !q.evenement) : L.findLastIndex(q => !q.evenement); if (k < 0) k = P.length - 1; P[k].remove(); P.splice(k, 1); L = L.toSpliced(k, 1); }
}
export function maj() {
  if (H.racine.hidden) return;
  const [a, b] = deuxHeures(E.t); if (H.heure.textContent !== a) H.heure.textContent = a; if (H.duree.textContent !== b) H.duree.textContent = b;
  H.curseur.setAttribute('aria-valuetext', [b, a].filter(Boolean).join(', '));
  if (!H.curseur.matches(':active')) H.curseur.value = E.duree ? (E.t / E.duree) * 1000 : 0;
}
