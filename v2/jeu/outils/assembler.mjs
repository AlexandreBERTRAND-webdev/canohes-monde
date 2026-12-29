// Assemble le jeu : node outils/assembler.mjs <dossier du site> <base des blocs | --zones fichier.json> [<dossier des blocs pour lister>]
// SANS_COMPTE=1 : version d'essai à partager, ni compte ni mesure d'audience, on joue sans limite.
import { build } from 'esbuild';
import { cpSync, mkdirSync, readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { empreinte } from '../../risques/prepare/empreinte.mjs';
const ICI = dirname(dirname(fileURLToPath(import.meta.url))), [site = 'dist', base = 'blocs/', liste] = process.argv.slice(2);
mkdirSync(site, { recursive: true });
const opt = { bundle: true, minify: !process.env.LISIBLE, format: 'esm', target: 'es2022', write: false, legalComments: 'none' };
const ver = t => createHash('sha256').update(t).digest('hex').slice(0, 10);
const tr = await build({ ...opt, entryPoints: [join(ICI, 'src/noyau/travailleur.js')], format: 'iife' });
const nomTr = `travailleur-${ver(tr.outputFiles[0].text)}.js`; writeFileSync(join(site, nomTr), tr.outputFiles[0].text);
const jeu = await build({ ...opt, entryPoints: [join(ICI, 'src/main.js')], define: { __TRAVAILLEUR__: JSON.stringify(nomTr), __SANS_COMPTE__: String(process.env.SANS_COMPTE === '1') }, loader: { '.glsl': 'text' } });
const nomJeu = `jeu-${ver(jeu.outputFiles[0].text)}.js`; writeFileSync(join(site, nomJeu), jeu.outputFiles[0].text);
const css = readFileSync(join(ICI, 'css/jeu.css'), 'utf8'), nomCss = `jeu-${ver(css)}.css`; writeFileSync(join(site, nomCss), css);
// Le jeu est la page /jeu/ ; ses fichiers restent à la racine, partagés avec /risques/ : d'où <base href="../">. La version d'essai reste hors des moteurs de recherche.
const HTML = readFileSync(join(ICI, 'index.html'), 'utf8').replaceAll('__CSS__', nomCss), ENTETE = '<meta charset="utf-8">', enSousDossier = cache => HTML.replace(ENTETE, `${ENTETE}\n<base href="../">${cache ? '\n<meta name="robots" content="noindex">' : ''}`);
mkdirSync(join(site, 'jeu'), { recursive: true });
writeFileSync(join(site, 'jeu/index.html'), enSousDossier(process.env.SANS_COMPTE === '1').replaceAll('__JEU__', nomJeu));
if (existsSync(join(ICI, 'public'))) cpSync(join(ICI, 'public'), site, { recursive: true });
if (process.env.DONNEES_COMMUNES && existsSync(process.env.DONNEES_COMMUNES)) cpSync(process.env.DONNEES_COMMUNES, join(site, 'donnees'), { recursive: true });
// les mots de recherche de chaque nom de lieu, tirés ici une fois pour toutes par la même fonction que dans le jeu
{ const f = join(site, 'donnees/noms.json'); if (existsSync(f)) { const { mots } = await import('../src/interface/adresses.js'), d = JSON.parse(readFileSync(f, 'utf8')); d.noms = d.noms.map(n => [...n.slice(0, 5), mots(n[0]).join(' ')]); writeFileSync(f, JSON.stringify(d)); } }
let idx;
if (base === '--zones') { const z = JSON.parse(readFileSync(liste, 'utf8')); idx = { bases: z.bases, blocs: z.blocs }; }
else { idx = { bases: [base], blocs: {} }; for (const d of readdirSync(resolve(liste))) if (existsSync(join(liste, d, 'd.bin'))) idx.blocs[d] = 0; }
writeFileSync(join(site, 'blocs.json'), JSON.stringify(idx)); writeFileSync(join(site, '.nojekyll'), '');
console.log(`${nomJeu} : ${(jeu.outputFiles[0].contents.length / 1024).toFixed(0)} ko, ${Object.keys(idx.blocs).length} blocs`);
// L'outil « Risques 66 » : une page à part, /risques/, qui lit les mêmes blocs. RISQUES_DONNEES : dossier des carreaux de prepare/grille.py (sinon v2/risques/donnees).
let avanceRisques = '';
const RQ = join(ICI, '../risques'), RD = process.env.RISQUES_DONNEES || join(RQ, 'donnees');
if (existsSync(join(RD, 'index.json'))) {
  const sr = join(site, 'risques'); mkdirSync(sr, { recursive: true });
  const tq = await build({ ...opt, entryPoints: [join(RQ, 'src/travailleur.js')], format: 'iife', define: { __EMPREINTE_RISQUES__: JSON.stringify(empreinte(RQ, RD)) } }), nTq = `calcul-${ver(tq.outputFiles[0].text)}.js`; writeFileSync(join(sr, nTq), tq.outputFiles[0].text);
  const rq = await build({ ...opt, entryPoints: [join(RQ, 'src/entree.js')], nodePaths: [join(ICI, 'node_modules')], define: { __TRAVAILLEUR__: JSON.stringify(nomTr), __TRAVAILLEUR_RISQUES__: JSON.stringify('risques/' + nTq), __SANS_COMPTE__: 'true' }, loader: { '.glsl': 'text' } }), nRq = `risques-${ver(rq.outputFiles[0].text)}.js`; writeFileSync(join(sr, nRq), rq.outputFiles[0].text);
  const cq = readFileSync(join(RQ, 'src/ui/risques.css'), 'utf8'), nCq = `risques-${ver(cq)}.css`; writeFileSync(join(sr, nCq), cq);
  // la page est celle du jeu, avec son titre, son programme et une feuille de style en plus
  const page = enSousDossier(true).replace(/<title>.*<\/title>/, '<title>Risques 66 : les Pyrénées-Orientales en 3D</title>')
    .replace(/<meta name="description"[^>]*>/, '<meta name="description" content="Le monde 3D du 66 pour comprendre les risques : crue, mer, tsunami, incendie, séisme, routes coupées, et projets à poser sur le terrain.">').replace(/<link rel="manifest"[^>]*>\n/, '')
    .replace(`<link rel="stylesheet" href="${nomCss}">`, `<link rel="stylesheet" href="${nomCss}">\n<link rel="stylesheet" href="risques/${nCq}">`).replace('Jumeau numérique de la France</span>', 'Risques 66</span>').replaceAll('__JEU__', 'risques/' + nRq);
  writeFileSync(join(sr, 'index.html'), page);
  avanceRisques = `risques/${nRq} risques/${nCq} ${nomCss}`;
  cpSync(RD, join(sr, 'donnees'), { recursive: true });
  console.log(`risques/${nRq} : ${(rq.outputFiles[0].contents.length / 1024).toFixed(0)} ko`);
}
// L'accueil, à la racine : une page légère qui mène à Risques 66 et au jeu. Sans les données de Risques 66, sa carte n'aurait rien au bout : on le dit.
const AC = join(ICI, '../accueil');
cpSync(AC, join(site, 'accueil'), { recursive: true, filter: f => !f.endsWith('.html') });
writeFileSync(join(site, 'index.html'), readFileSync(join(AC, 'index.html'), 'utf8').replace('__AVANCE_JEU__', `${nomJeu} ${nomCss}`).replace('__AVANCE_RISQUES__', avanceRisques));
if (!avanceRisques) console.error('ATTENTION : pas de données de Risques 66, le lien de l’accueil vers /risques/ ne mène à rien');
