// Couleur de chaque mur de bâtiment dans des blocs déjà calculés (publiés ou sur le disque). Sert à comparer la couleur donnée par le générateur, la couleur vue à l'écran et la photo.
// Usage : node couleurs_jeu.mjs <adresse du jeu ou dossier de blocs> <sortie.csv> ix_iy [ix_iy ...]
// Sortie : une ligne par couleur et par carré de 4 m : x;y (Lambert-93);z;normale (degrés, 0 = nord);r;g;b;type;matière;surface en m2
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { couche, decompresse, ouvre } from '../../jeu/src/noyau/decode.js';

const [source, sortie, ...choix] = process.argv.slice(2), LIGNE = /^http/.test(source), T = [];
let fiche = null;
async function fichier(cle) {
  if (!LIGNE) return existsSync(join(source, cle, 'd.bin')) ? new Response(readFileSync(join(source, cle, 'd.bin'))) : null;
  fiche ??= await (await fetch(new URL('blocs.json', source))).json();
  return fiche.blocs[cle] === undefined ? null : fetch(new URL(`${fiche.bases[fiche.blocs[cle]]}${cle}/d.bin`, source));
}
for (const c of choix) {
  const rep = await fichier(c);
  if (!rep || !rep.ok) { console.error('absent', c); continue; }
  const d = ouvre(await decompresse(rep)), [ix, iy] = c.split('_').map(Number), M = new Map();
  for (const q of d.entete.couches.filter(q => q.nom === 'murs'))
    for (const k of couche(q, d.tab)) {
      const { pos: P, col: C, sty: S } = k.tab;
      for (let t = 0; t < P.length / 9; t++) {
        const s = S[t * 3], type = s % 32;
        if (type > 24) continue;                               // toit
        const p = [0, 1, 2].map(v => [0, 1, 2].map(a => k.o[a] + (k.e[a] * P[(t * 3 + v) * 3 + a]) / 65535)), [a, b, e] = p, u = b.map((v, i) => v - a[i]), w = e.map((v, i) => v - a[i]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...n);
        if (l < 0.4 || Math.abs(n[1]) / l > 0.3) continue;
        const x = ix * 2000 + (a[0] + b[0] + e[0]) / 3, y = iy * 2000 - (a[2] + b[2] + e[2]) / 3, z = (a[1] + b[1] + e[1]) / 3, cap = Math.round((((Math.atan2(n[0], -n[2]) * 180) / Math.PI + 360) % 360) / 10) * 10, i = t * 9;
        let m = 0;
        for (let v = 1; v < 3; v++) if (C[i + v * 3] + C[i + v * 3 + 1] + C[i + v * 3 + 2] > C[i + m * 3] + C[i + m * 3 + 1] + C[i + m * 3 + 2]) m = v;      // le sommet le plus clair : les autres portent l'ombre du toit ou d'un angle
        const cle = [Math.round(x / 4), Math.round(y / 4), cap, C[i + m * 3], C[i + m * 3 + 1], C[i + m * 3 + 2], s >> 5].join(), o = M.get(cle) || M.set(cle, [0, 0, 0, 0, cap, C[i + m * 3], C[i + m * 3 + 1], C[i + m * 3 + 2], type, s >> 5]).get(cle), f = l / 2;
        o[0] += f; o[1] += x * f; o[2] += y * f; o[3] += z * f;
      }
    }
  for (const o of M.values()) T.push([(o[1] / o[0]).toFixed(1), (o[2] / o[0]).toFixed(1), (o[3] / o[0]).toFixed(1), ...o.slice(4), o[0].toFixed(1)].join(';'));
  console.error(c, T.length);
}
writeFileSync(sortie, 'x;y;z;cap;r;g;b;type;matiere;surface\n' + T.join('\n') + '\n');
