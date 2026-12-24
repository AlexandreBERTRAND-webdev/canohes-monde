// Ce que le jeu en ligne montre pour les commerces d'une liste de blocs : enseignes (decor.commerces), vitrines, nature du sol, voitures garées.
// Usage : node v2/essais/mesures/magasins_jeu.mjs <adresse du jeu> <sortie> ix_iy ...   (fflate : npm ci dans v2/jeu)
// Sortie : <bloc>.json { bloc, commerces, vitrines, parkings } et <bloc>.sol (1000 x 1000 octets, 2 m par case, ligne 0 = nord).
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { decompresse, ouvre } from '../../jeu/src/noyau/decode.js';

const [url, sortie, ...blocs] = process.argv.slice(2);
mkdirSync(sortie, { recursive: true });
const { bases, blocs: ou } = await (await fetch(new URL('blocs.json', url))).json();
for (const c of blocs) {
  if (!(c in ou)) {
    console.log(c, 'absent du jeu');
    continue;
  }
  const r = await fetch(new URL(`${bases[ou[c]]}${c}/d.bin`, url)),
    { entete: d, tab } = ouvre(await decompresse(r)),
    o = Object.fromEntries(Object.entries(d.decor?.o || {}).map(([k, v]) => [k, Array.from(tab(v), a => +a.toFixed(2))])),
    v = d.decor?.voitures ? Array.from(tab(d.decor.voitures), a => +a.toFixed(2)) : [];
  writeFileSync(join(sortie, c + '.sol'), Buffer.from(tab(d.sol.d)));
  writeFileSync(join(sortie, c + '.json'), JSON.stringify({ bloc: c, commerces: d.decor?.commerces || [], vitrines: d.bati?.vitrines || [], objets: o, voitures: v }));
  console.log(c, 'commerces', (d.decor?.commerces || []).length, 'vitrines', (d.bati?.vitrines || []).length, 'voitures', v.length / 5, 'objets', Object.keys(o).length);
}
