// Arbres, buissons et voitures garées réellement publiés : node arbres_en_ligne.mjs <sortie.json> ix_iy ...   Positions Lambert-93, hauteur en m.
import { writeFileSync } from 'node:fs';
import { decompresse, ouvre } from '../../jeu/src/noyau/decode.js';
const S = process.env.SITE || 'https://alexandrebertrand-webdev.github.io/canohes-monde-essai/', F = await (await fetch(S + 'blocs.json')).json(), out = {}, [sortie, ...L] = process.argv.slice(2);
for (const b of L) {
  const { entete: e, tab } = ouvre(await decompresse(await fetch(new URL(F.bases[F.blocs[b]] + b + '/d.bin', S)))), [ix, iy] = b.split('_').map(Number), A = e.arbres, x = tab(A.x), y = tab(A.y), h = tab(A.h), es = tab(A.e), v = e.decor?.voitures ? tab(e.decor.voitures) : [];
  out[b] = { arbres: Array.from(x, (_, i) => [ix * 2000 + x[i] / 8, iy * 2000 + y[i] / 8, h[i] / 5, es[i]]), voitures: Array.from({ length: v.length / 5 }, (_, i) => [ix * 2000 + v[5 * i], iy * 2000 + v[5 * i + 1]]) };
}
writeFileSync(sortie, JSON.stringify(out));
