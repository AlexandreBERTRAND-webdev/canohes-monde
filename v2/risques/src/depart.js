// Ce qu'on sait d'un départ de feu : sa commune, ses coordonnées, sa végétation. La végétation se lit une fois, puis se garde.
import { communeEn } from '../../jeu/src/interface/donnees.js';
import { grille } from './bilan_lieu.js';
import { decrit } from './vegetation.js';
import { B } from './bus.js';
export { coordonnees } from './coordonnees.js';

const vus = new Map();
/** { commune, texte, source, feu : 'ici' | 'pres' | null, lu, erreur }. Tant que « lu » est faux, la végétation arrive. */
export function infos(d) {
  const c = `${Math.round(d.x)}_${Math.round(d.y)}`; let q = vus.get(c); if (q) return q;
  vus.set(c, (q = { commune: communeEn(d.x, d.y)?.n || '', lu: false }));
  grille().then(C => decrit(C, d.x, d.y)).then(r => Object.assign(q, r, { lu: true }), e => { console.warn('végétation', e.message); q.erreur = true; }).then(() => B.emet('simulation'));
  return q;
}
/** Une lecture ratée se refait au prochain geste. */
export const oublieErreurs = () => { for (const [c, q] of vus) if (q.erreur) vus.delete(c); };
