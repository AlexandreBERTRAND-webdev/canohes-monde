// Piscines réellement publiées : node bassins_en_ligne.mjs <sortie.json> ix_iy ...   Centre en Lambert-93 et triangles du bassin (couche « eau », type 3 de nature_eau.py).
import { writeFileSync } from 'node:fs';
import { couche, decompresse, ouvre } from '../../jeu/src/noyau/decode.js';
const S = process.env.SITE || 'https://alexandrebertrand-webdev.github.io/canohes-monde-essai/', F = await (await fetch(S + 'blocs.json')).json(), out = {}, [sortie, ...L] = process.argv.slice(2);
for (const b of L) {
  if (!(b in F.blocs)) continue;
  const [ix, iy] = b.split('_').map(Number), C = new Map();
  for (const f of ['d.bin', 'n.bin']) {
    const r = await fetch(new URL(F.bases[F.blocs[b]] + b + '/' + f, S));
    if (!r.ok) continue;
    const { entete, tab } = ouvre(await decompresse(r));
    for (const d of entete.couches || []) if (d.nom === 'eau') for (const t of couche(d, tab)) {
      const { pos, col } = t.tab, n = col.length / 3, m = pos.length / n;
      for (let i = 0; i < n; i++) if (Math.round(col[3 * i + 2] / 255 * 8) === 3 && col[3 * i + 1] > 0) {
        const x = ix * 2000 + t.o[0] + t.e[0] * pos[m * i] / 65535, y = iy * 2000 - t.o[2] - t.e[2] * pos[m * i + 2] / 65535;      // repère du jeu : y en haut, z vers le sud
        C.set(Math.round(x) + '_' + Math.round(y), [+x.toFixed(1), +y.toFixed(1)]);
      }
    }
  }
  out[b] = [...C.values()];
}
writeFileSync(sortie, JSON.stringify(out));
console.log(Object.entries(out).map(([b, v]) => b + ' ' + v.length).join(', '));
