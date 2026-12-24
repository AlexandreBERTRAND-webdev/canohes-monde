// Triangles d'une couche livrée autour d'un point, pour les dessiner vus de dessus : node sols_triangles.mjs <dossier d'un bloc> <couche> <x> <y> <demi-côté> > tri.json
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { couche, decompresse, ouvre } from '../../jeu/src/noyau/decode.js';
const [dos, nom, X, Y, R] = process.argv.slice(2), [ix, iy] = basename(dos).split('_').map(Number), out = [];
const { entete: e, tab } = ouvre(await decompresse(new Response(readFileSync(dos + '/d.bin'))));
for (const f of ['d.bin', 'n.bin']) {
  const { entete, tab: lis } = f === 'd.bin' ? { entete: e, tab } : ouvre(await decompresse(new Response(readFileSync(dos + '/' + f))));
  for (const d of entete.couches || []) if (d.nom === nom) for (const t of couche(d, lis)) {
    const { pos, sty, uv, col } = t.tab, I = t.tab.idx || t.tab.index, n = sty ? sty.length : col.length / 3, m = pos.length / n, k = I ? I.length : n;
    const p = i => [ix * 2000 + t.o[0] + (t.e[0] * pos[m * i]) / 65535, iy * 2000 - t.o[2] - (t.e[2] * pos[m * i + 2]) / 65535, t.o[1] + (t.e[1] * pos[m * i + 1]) / 65535];
    for (let a = 0; a < k; a += 3) {
      const q = [0, 1, 2].map(j => (I ? I[a + j] : a + j)), P = q.map(p);
      if (Math.abs(P[0][0] - X) < +R && Math.abs(P[0][1] - Y) < +R) out.push([...P.flat().map(v => +v.toFixed(2)), sty ? sty[q[0]] : 0]);
    }
  }
}
process.stdout.write(JSON.stringify(out));
