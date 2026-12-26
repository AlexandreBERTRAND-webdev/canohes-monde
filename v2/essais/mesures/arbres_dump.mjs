// Arbres et axes des routes de tous les blocs d'un dossier, en Lambert-93 : node v2/essais/mesures/arbres_dump.mjs <dossier de blocs> <sortie.json>   Lu par palmiers_cherche.py.
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { decompresse, ouvre, routes } from '../../jeu/src/noyau/decode.js';
const [source, sortie] = process.argv.slice(2),
  out = {},
  rond = v => Math.round(v * 10) / 10;
for (const b of readdirSync(source)) {
  const f = join(source, b, 'd.bin');
  if (!/^\d+_\d+$/.test(b) || !existsSync(f)) continue;
  const { entete: e, tab } = ouvre(await decompresse(new Response(readFileSync(f)))),
    [ix, iy] = b.split('_').map(Number),
    A = e.arbres;
  if (!A || !A.n) continue;
  routes(e, tab);
  const [x, y, h, l, es] = ['x', 'y', 'h', 'l', 'e'].map(k => tab(A[k]));
  out[b] = {
    arbres: Array.from(x, (_, i) => [rond(ix * 2000 + x[i] / 8), rond(iy * 2000 + y[i] / 8), h[i] / 5, l[i] / 10, es[i]]),
    routes: (e.routes || []).map(r => [r.l, Array.from({ length: r.p.length / 3 }, (_, k) => [rond(ix * 2000 + r.p[3 * k]), rond(iy * 2000 + r.p[3 * k + 1])])]),
  };
}
writeFileSync(sortie, JSON.stringify(out));
