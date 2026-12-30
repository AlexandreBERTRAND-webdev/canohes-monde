// Empreinte de tout ce dont dépendent les résultats prêts : le calcul de l'eau et les seules fonctions qu'il emploie, le format des fichiers, le réseau routier, les carreaux et leur index.
// Le programme est assemblé sans ses commentaires ni ce qui ne sert pas : changer le feu, le séisme, les secours ou une fonction voisine dans un fichier partagé ne périme rien. Les réglages demandés sont dans le nom de chaque fichier. Les résultats d'une autre version ne sont jamais montrés.
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

/** Le programme dont dépendent les résultats, réduit à ce qui sert. */
export function programme(risques) {
  const esbuild = createRequire(resolve(risques, '../jeu/package.json'))('esbuild'), S = resolve(risques, 'src');
  const r = esbuild.buildSync({
    stdin: { contents: "export { eau } from './calcul/travail_eau.js'; export { traces, coupees } from './calcul/coupees.js'; export { touches, creeProche } from './calcul/reseau.js'; export { creeCarte } from './calcul/grille.js'; export * from './pretes.js'; export { prepareReseau } from '../../jeu/src/conduite/reseau_prepare.js';", resolveDir: S },
    bundle: true, write: false, format: 'esm', treeShaking: true, minifyWhitespace: true, minifySyntax: true, legalComments: 'none', charset: 'utf8', logLevel: 'error',
  });
  return r.outputFiles[0].text;
}
/** risques : dossier v2/risques ; donnees : dossier des carreaux. */
export function empreinte(risques, donnees = join(risques, 'donnees')) {
  const h = createHash('sha256').update(programme(risques));
  for (const f of readdirSync(donnees).filter(f => f === 'index.json' || /^\d+_\d+\.bin$/.test(f)).sort()) h.update(readFileSync(join(donnees, f)));
  return h.digest('hex').slice(0, 16);
}
