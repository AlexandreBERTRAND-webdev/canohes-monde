// Empreinte de tout ce dont dépendent les résultats prêts : les calculs, le travailleur, les carreaux (les réglages demandés sont dans le nom de chaque fichier). Les résultats d'une autre version ne sont jamais montrés.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
/** risques : dossier v2/risques ; donnees : dossier des carreaux. */
export function empreinte(risques, donnees = join(risques, 'donnees')) {
  const h = createHash('sha256'), S = join(risques, 'src'), C = join(S, 'calcul');
  for (const f of [...readdirSync(C).sort().map(f => join(C, f)), join(S, 'travailleur.js'), join(S, 'pretes.js'), join(risques, '../jeu/src/conduite/reseau_prepare.js'), ...readdirSync(donnees).sort().map(f => join(donnees, f))]) h.update(readFileSync(f));
  return h.digest('hex').slice(0, 16);
}
