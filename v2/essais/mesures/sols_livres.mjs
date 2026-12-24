// Ce que les blocs livrent vraiment au jeu, pour comparer avant et après : nature du sol, arbres, voitures garées, piscines, poids.
// Usage : node v2/essais/mesures/sols_livres.mjs <dossier des blocs, ou adresse du site d'essai> <sortie> ix_iy ...
// Écrit <bloc>.sol (1000 x 1000 octets, 2 m par pixel, ligne 0 = nord) et livres.json { bloc: { poids, arbres, voitures, bassins, objets } } en Lambert-93.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { couche, decompresse, ouvre } from '../../jeu/src/noyau/decode.js';
const [src, sortie, ...L] = process.argv.slice(2), web = /^https?:/.test(src), F = web && (await (await fetch(src + 'blocs.json')).json()), out = {};
mkdirSync(sortie, { recursive: true });
const lis = async (b, f) => {
  if (!web) return existsSync(join(src, b, f)) ? new Response(readFileSync(join(src, b, f))) : null;
  for (let e = 0; e < 4; e++) {
    const r = await fetch(new URL(F.bases[F.blocs[b]] + b + '/' + f, src)).catch(() => null);
    if (r?.ok) return new Response(await r.arrayBuffer());
    await new Promise(s => setTimeout(s, 2000 * (e + 1)));
  }
  return null;
};
for (const b of L) {
  if (web && !(b in F.blocs)) continue;
  const [ix, iy] = b.split('_').map(Number), C = new Map(), o = { poids: 0, arbres: [], voitures: [], objets: {} };
  for (const f of ['d.bin', 'n.bin', 'l.bin', 'p.jpg']) {
    const r = await lis(b, f);
    if (!r) { if (f === 'd.bin') console.log(b, 'absent'); continue; }
    const brut = await r.arrayBuffer();
    o.poids += brut.byteLength;
    if (f !== 'd.bin' && f !== 'n.bin') continue;
    const { entete: e, tab } = ouvre(await decompresse(new Response(brut)));
    if (f === 'd.bin') {
      writeFileSync(join(sortie, b + '.sol'), tab(e.sol.d));
      const A = e.arbres, v = e.decor?.voitures ? tab(e.decor.voitures) : [];
      if (A) { const x = tab(A.x), y = tab(A.y), h = tab(A.h); o.arbres = Array.from(x, (_, i) => [ix * 2000 + x[i] / 8, iy * 2000 + y[i] / 8, h[i] / 5]); }
      o.voitures = Array.from({ length: v.length / 5 }, (_, i) => [+(ix * 2000 + v[5 * i]).toFixed(1), +(iy * 2000 + v[5 * i + 1]).toFixed(1)]);
      for (const [g, r] of Object.entries(e.decor?.objets || {})) o.objets[g] = Array.isArray(r) && typeof r[2] === 'string' ? r[1] : r.length;
    }
    for (const d of e.couches || []) if (d.nom === 'eau') for (const t of couche(d, tab)) {
      const { pos, col } = t.tab, n = col.length / 3, m = pos.length / n;
      for (let i = 0; i < n; i++) if (Math.round(col[3 * i + 2] / 255 * 8) === 3 && col[3 * i + 1] > 0) {
        const x = ix * 2000 + t.o[0] + t.e[0] * pos[m * i] / 65535, y = iy * 2000 - t.o[2] - t.e[2] * pos[m * i + 2] / 65535; // repère du jeu : y en haut, z vers le sud
        C.set(Math.round(x) + '_' + Math.round(y), [+x.toFixed(1), +y.toFixed(1)]);
      }
    }
  }
  o.bassins = [...C.values()]; out[b] = o;
}
writeFileSync(join(sortie, 'livres.json'), JSON.stringify(out));
console.log(Object.entries(out).map(([b, o]) => `${b} ${(o.poids / 1e6).toFixed(2)} Mo, ${o.arbres.length} arbres, ${o.voitures.length} voitures, ${o.bassins.length} bassins ${JSON.stringify(o.objets)}`).join('\n'));
