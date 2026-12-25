// Triangles de la couche « murs » (murs et toits) autour des bâtiments de magasins de blocs calculés, pour magasins_murs.py.
// Usage : node v2/essais/mesures/magasins_murs.mjs <sortie.json> <boites.json, écrit par magasins_murs.py boites> <bloc/d.bin> ...   (fflate : npm ci dans v2/jeu)
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from '../../jeu/node_modules/fflate/esm/index.mjs';
import { couche, ouvre } from '../../jeu/src/noyau/decode.js';

const S = {},
  boites = JSON.parse(readFileSync(process.argv[3]));
for (const f of process.argv.slice(4)) {
  const nom = f.match(/(\d+_\d+)(?!.*\d+_\d+)/)[1],
    [X0, Y0] = nom.split('_').map(v => v * 2000),
    B = boites[nom] || [],
    { entete: E, tab } = ouvre(gunzipSync(readFileSync(f)).slice().buffer),
    R = (S[nom] = B.map(() => []));
  if (!B.length) continue;
  for (const q of E.couches.filter(q => q.nom === 'murs'))
    for (const k of couche(q, tab)) {
      const { pos, col, sty } = k.tab,
        P = new Float64Array(9);
      for (let t = 0; t < sty.length; t += 3) {
        for (let c = 0; c < 3; c++) {
          const i = (t + c) * 3;
          P[c * 3] = X0 + k.o[0] + (k.e[0] * pos[i]) / 65535;
          P[c * 3 + 1] = Y0 - (k.o[2] + (k.e[2] * pos[i + 2]) / 65535);
          P[c * 3 + 2] = k.o[1] + (k.e[1] * pos[i + 1]) / 65535;
        }
        const x = (P[0] + P[3] + P[6]) / 3,
          y = (P[1] + P[4] + P[7]) / 3;
        for (let b = 0; b < B.length; b++) if (x > B[b][0] && x < B[b][2] && y > B[b][1] && y < B[b][3]) R[b].push([...Array.from(P, v => +v.toFixed(2)), sty[t], col[t * 3 + 6], col[t * 3 + 7], col[t * 3 + 8]]);
      }
    }
}
writeFileSync(process.argv[2], JSON.stringify(S));
