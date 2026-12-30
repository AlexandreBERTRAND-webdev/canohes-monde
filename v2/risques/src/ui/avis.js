// Un avis posé sur la carte à l'heure où il devient vrai : les moyens locaux ne suffisent probablement plus. Il disparaît quand on revient avant.
import { E, R } from '../simulation.js';
import * as carte from '../vue/carte.js';
import { renforts, RENFORTS } from '../arrivee.js';
import { $ } from './commun.js';
let h = null;
export const construit = () => (h = $('div', { class: 'r-avis', role: 'status', hidden: true }));
export function maj() {
  const q = E.etat === 'fini' && E.feu && !carte.vise() ? renforts(R[E.nom]) : null, t = q && E.t >= q.t ? q.pourquoi : '';
  if (h.dataset.t === t) return; h.dataset.t = t; h.hidden = !t; document.body.classList.toggle('r66-avis', !!t);
  h.replaceChildren(...(t ? [$('b', {}, RENFORTS), $('span', {}, ` : ${t}. Supposé.`)] : []));
}
