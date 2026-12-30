// Empreinte de tout ce dont dépendent les résultats prêts : le calcul de l'eau et ce qu'il importe, le format des fichiers, le réseau routier, les carreaux et leur index. Le feu, le séisme, les secours, l'évacuation et les autres données
// n'y entrent pas : les changer ne périme rien. Les réglages demandés sont dans le nom de chaque fichier. Les résultats d'une autre version ne sont jamais montrés.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
/** Un fichier et tous ceux qu'il importe, de proche en proche. */
function avecImports(depart, vus = new Set()) {
  const f = resolve(depart); if (vus.has(f)) return vus; vus.add(f);
  for (const [, , r] of readFileSync(f, 'utf8').matchAll(/^\s*(import|export)\b[^'"\n]*['"](\.[^'"]+)['"]/gm)) avecImports(join(dirname(f), r), vus);
  return vus;
}
export const fichiers = risques => { const S = join(risques, 'src'), vus = new Set(); for (const f of ['calcul/travail_eau.js', 'pretes.js', '../../jeu/src/conduite/reseau_prepare.js']) avecImports(join(S, f), vus); return [...vus].sort((a, b) => (a.slice(resolve(risques, '..').length) < b.slice(resolve(risques, '..').length) ? -1 : 1)); };
/** risques : dossier v2/risques ; donnees : dossier des carreaux. */
export function empreinte(risques, donnees = join(risques, 'donnees')) {
  const h = createHash('sha256');
  for (const f of [...fichiers(risques), ...readdirSync(donnees).filter(f => f === 'index.json' || /^\d+_\d+\.bin$/.test(f)).sort().map(f => join(donnees, f))]) h.update(readFileSync(f));
  return h.digest('hex').slice(0, 16);
}
