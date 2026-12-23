// « Y être » dans chaque village et chaque lieu : node v2/essais/test_villages.mjs <donnees> <dossier de blocs> [...] [--exige-tout]
// Sans rendu, avec le vrai monde et la vraie pose de la voiture. Un village est bon quand la voiture arrive sur une route, à moins de 150 m de la mairie, avec des maisons autour.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ouvreMonde } from './monde_node.mjs';
import { routeProche } from '../jeu/src/vehicules/placement.js';
import { creeVoiture } from '../jeu/src/vehicules/physique.js';
import { fiche } from '../jeu/src/vehicules/catalogue.js';

const args = process.argv.slice(2),
  tout = args.includes('--exige-tout'),
  [donnees, ...dossiers] = args.filter(a => !a.startsWith('--')),
  lit = n => JSON.parse(readFileSync(join(donnees, n), 'utf8'));
const communes = lit('communes.json').map(c => ({ nom: c.n, x: c.x, y: c.y, dep: c.dep, village: true })),
  lieux = lit('lieux.json').map(l => ({ nom: l.nom, x: l.x, y: l.y, dep: l.dep, village: false }));
const { J, va } = await ouvreMonde(dossiers, { rayon: 300 }),
  M = J.monde,
  V = creeVoiture(M);
V.regle?.(fiche('citadine'));

/** Part du sol occupée par des maisons ou des murs, à r mètres à la ronde. */
function bati(x, y, r) {
  let n = 0,
    t = 0;
  for (let i = -r; i <= r; i += 3)
    for (let j = -r; j <= r; j += 3) {
      if (Math.hypot(i, j) > r) continue;
      t++;
      if (M.obstacleEn(x + i, y + j)) n++;
    }
  return n / t;
}

let bons = 0,
  absents = [],
  mauvais = [];
for (const d of [...communes, ...lieux]) {
  const [x, y, cap] = d.dep || [d.x, d.y];
  if (!M.existe(M.cle(x, y))) {
    absents.push(d.nom);
    continue;
  }
  await va(x, y);
  // comme le jeu : une vraie route d'abord ; si elle est à plus de 150 m, le point prévu s'il est sur une piste (Canigou, abbaye Saint-Martin)
  const route = routeProche(M, x, y, cap, { libre: (a, b, c) => V.libreEn(a, b, c) }),
    loin = !route || Math.hypot(route.x - x, route.y - y) > 150,
    p = (loin && M.routeEn(x, y, undefined, 3) && { x, y, z: M.hauteurEn(x, y), cap }) || route,
    ennuis = [];
  if (!p) ennuis.push('aucune route');
  else {
    const e = Math.hypot(p.x - d.x, p.y - d.y);
    if (e > 150) ennuis.push(`à ${Math.round(e)} m du but`);
    if (!M.routeEn(p.x, p.y, p.z, 1)) ennuis.push('hors de la chaussée');
    if (d.village) {
      const b = bati(d.x, d.y, 120);
      if (b < 0.02) ennuis.push(`presque pas de maisons (${(b * 100).toFixed(1)} %)`);
    }
  }
  if (ennuis.length) mauvais.push(`${d.nom} : ${ennuis.join(', ')}`);
  else bons++;
}
console.log(`${bons} arrivées bonnes, ${mauvais.length} à revoir, ${absents.length} absentes de ces blocs`);
for (const m of mauvais) console.log('  à revoir :', m);
if (tout && absents.length) console.log('  absents :', absents.join(', '));
process.exit(mauvais.length || (tout && absents.length) ? 1 : 0);
