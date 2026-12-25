// Arbres et piscines des blocs calculés, lus dans leurs fichiers : node nature_lu.mjs <sortie.json> <dossier de blocs> ...   (dossiers des artefacts « blocs-* »)
// { bloc : { arbres : [[x, y, h, l, essence]], bassins : [[x, y]] } }, positions en Lambert-93, mètres.
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { couche, decompresse, ouvre } from '../../jeu/src/noyau/decode.js';
const [sortie, ...D] = process.argv.slice(2), out = {}, blocs = d => readdirSync(d).flatMap(n => (statSync(d + '/' + n).isDirectory() ? (/^\d+_\d+$/.test(n) ? [d + '/' + n] : blocs(d + '/' + n)) : []));
for (const d of D.flatMap(blocs)) {
  const b = d.split('/').pop(), [ix, iy] = b.split('_').map(Number), C = new Map(), r = (out[b] = { arbres: [], bassins: [] });
  for (const f of ['d.bin', 'n.bin']) {
    if (!existsSync(d + '/' + f)) continue;
    const { entete: e, tab } = ouvre(await decompresse(new Response(readFileSync(d + '/' + f))));
    if (e.arbres?.n) {
      const A = e.arbres, [x, y, h, l, es] = ['x', 'y', 'h', 'l', 'e'].map(k => tab(A[k]));
      r.arbres = Array.from(x, (_, i) => [ix * 2000 + x[i] / 8, iy * 2000 + y[i] / 8, h[i] / 5, l[i] / 10, es[i]]);
    }
    for (const c of e.couches || []) if (c.nom === 'eau') for (const t of couche(c, tab)) {
      const { pos, col } = t.tab, n = col.length / 3, m = pos.length / n;
      for (let i = 0; i < n; i++) if (Math.round(col[3 * i + 2] / 255 * 8) === 3 && col[3 * i + 1] > 0) {
        const x = ix * 2000 + t.o[0] + t.e[0] * pos[m * i] / 65535, y = iy * 2000 - t.o[2] - t.e[2] * pos[m * i + 2] / 65535;      // repère du jeu : y en haut, z vers le sud
        C.set(Math.round(x) + '_' + Math.round(y), [+x.toFixed(1), +y.toFixed(1)]);
      }
    }
  }
  r.bassins = [...C.values()];
}
writeFileSync(sortie, JSON.stringify(out));
console.log(Object.entries(out).map(([b, v]) => `${b} ${v.arbres.length} arbres ${v.bassins.length} bassins`).join('\n'));
