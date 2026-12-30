// Les routes coupées d'un résultat, rangées par nom, dans le lieu choisi : l'heure où chacune est coupée et sur quelle longueur.
import { dansLeLieu } from './lieu.js';

const ici = q => { for (let i = 0; i < q.p.length; i += 2) if (dansLeLieu(q.x + q.p[i], q.y + q.p[i + 1])) return true; return false; };
/** Les tronçons coupés qui passent dans le lieu, dans l'ordre des heures. */
export const tronconsIci = r => (r.routes?.traces || []).filter(ici).sort((a, b) => a.t - b.t);
/** [{ nom, t, m, x, y, imp }], la première coupée d'abord. Les voies sans nom sont réunies sur une seule ligne. */
export function routesDuLieu(r) {
  const T = r.routes?.traces; if (!T) return [];
  if (r.listeDe === T && r.listeLieu === JSON.stringify(r.scenario?.lieu)) return r.liste;
  const M = new Map();
  for (const q of tronconsIci(r)) { const n = q.nom || 'Voies sans nom'; let g = M.get(n); if (!g) { const i = 2 * (q.p.length >> 2); M.set(n, (g = { nom: n, t: q.t, m: 0, imp: q.imp, x: q.x + q.p[i], y: q.y + q.p[i + 1] })); } g.m += q.l; g.imp = Math.min(g.imp, q.imp); }
  r.listeDe = T; r.listeLieu = JSON.stringify(r.scenario?.lieu);
  return (r.liste = [...M.values()].sort((a, b) => a.t - b.t || a.imp - b.imp));
}
