// Un magasin a-t-il la même couleur de près et de loin ? Boîtes de l.bin rangées par bloc, pour magasins_murs.py loin.
// Usage : node v2/essais/mesures/magasins_loin.mjs <sortie.json> <bloc/l.bin> ...   (fflate : npm ci dans v2/jeu)
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from '../../jeu/node_modules/fflate/esm/index.mjs';
import { ouvre } from '../../jeu/src/noyau/decode.js';

const S = {};
for (const f of process.argv.slice(3)) {
  const nom = f.match(/(\d+_\d+)(?!.*\d+_\d+)/)[1],
    [X0, Y0] = nom.split('_').map(v => v * 2000),
    { entete: E, tab } = ouvre(gunzipSync(readFileSync(f)).slice().buffer),
    B = E.boites;
  if (!B) continue;
  const D = Object.fromEntries(['x', 'y', 'a', 'l', 'w', 'h', 'p', 'toit', 'mur'].map(k => [k, B[k] && tab(B[k])]));
  S[nom] = Array.from({ length: B.n }, (_, i) => [X0 + D.x[i] / 4, Y0 + D.y[i] / 4, (D.a[i] * Math.PI) / 256, D.l[i] / 2, D.w[i] / 2, D.h[i] / 4, D.p[i] / 10, ...D.toit.slice(i * 3, i * 3 + 3), ...D.mur.slice(i * 3, i * 3 + 3)]);
}
writeFileSync(process.argv[2], JSON.stringify(S));
