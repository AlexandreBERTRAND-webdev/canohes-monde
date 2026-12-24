// Clôtures dessinées dans des blocs du jeu, au format des jugements (v2/departement/clotures_juge.py), pour les noter avec clotures_note.py --jeu.
// Usage : node clotures_jeu.mjs <adresse du jeu ou dossier de blocs> <sortie> ix_iy ...
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { decompresse, ouvre } from '../../jeu/src/noyau/decode.js';
const [source, sortie, ...choix] = process.argv.slice(2),
  ligne = /^http/.test(source);
mkdirSync(sortie, { recursive: true });
const fiche = ligne && (await (await fetch(new URL('blocs.json', source))).json());
for (const c of choix) {
  const f = join(source, c, 'd.bin');
  if (!ligne && !existsSync(f)) continue;
  const d = ouvre(await decompresse(ligne ? await fetch(new URL(`${fiche.bases[fiche.blocs[c]]}${c}/d.bin`, source)) : new Response(readFileSync(f)))),
    C = d.entete.decor?.clot;
  const p = C ? Array.from(d.tab(C.p), v => +(v / 30 - 20).toFixed(2)) : [],
    g = C ? Array.from(d.tab(C.g)) : [],
    n = p.length / 4;
  writeFileSync(join(sortie, c + '.json'), JSON.stringify({ s: Array.from({ length: n }, (_, i) => p.slice(i * 4, i * 4 + 4)), g: Array.from({ length: n }, (_, i) => g[i * 4]), h: Array.from({ length: n }, (_, i) => g[i * 4 + 1] / 20) }));
  console.log(c, n);
}
