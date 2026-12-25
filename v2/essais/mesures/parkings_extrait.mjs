// Ce qu'un bloc livré contient de parkings, voitures, ombrières, clôtures, arbres et piscines, pour parkings_controle.py : node parkings_extrait.mjs <dossier de blocs> <sortie> bloc...
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'; import { join } from 'node:path';
import { couche, decompresse, ouvre, routes } from '../../jeu/src/noyau/decode.js';
const [src, out, ...L] = process.argv.slice(2); mkdirSync(out, { recursive: true });
for (const b of L) {
  const [ix, iy] = b.split('_').map(Number), X0 = ix * 2000, Y0 = iy * 2000, o = { bloc: b, poids: {} };
  for (const f of ['d.bin', 'n.bin', 'l.bin', 'p.jpg']) try { o.poids[f] = readFileSync(join(src, b, f)).length; } catch { o.poids[f] = 0; }
  const { entete: e, tab } = ouvre(await decompresse(new Response(readFileSync(join(src, b, 'd.bin')))));
  o.cles = Object.keys(e); writeFileSync(join(out, b + '.sol'), tab(e.sol.d)); writeFileSync(join(out, b + '.occ'), tab(e.occ.d));
  const T = e.ter, n = T.n, h = tab(T.h), z = (x, y) => { const f = Math.min(Math.max(x / T.pas, 0), n - 1.0001), g = Math.min(Math.max(y / T.pas, 0), n - 1.0001), i = f | 0, j = g | 0, u = f - i, v = g - j, q = (a, c) => T.z0 + h[c * n + a] * T.dz, A = q(i, j), B = q(i + 1, j), C = q(i + 1, j + 1), D = q(i, j + 1); return u > v ? A + (B - A) * u + (C - B) * v : A + (C - D) * u + (D - A) * v; };
  routes(e, tab); o.routes = (e.routes || []).map(r => ({ p: Array.from(Array.isArray(r.p) && typeof r.p[2] !== 'string' ? r.p : tab(r.p)), l: r.l, n: r.n, niv: r.niv, nom: r.nom }));
  const R2 = v => v && Array.isArray(v) && typeof v[2] === 'string' ? Array.from(tab(v)) : Array.from(v || []);
  o.voitures = R2(e.decor?.voitures); o.objets = {}; for (const [k, v] of Object.entries(e.decor?.o || e.decor?.objets || {})) if (/ombriere|ombriere_portique|ombriere_toit|abri_char|lamp|banc|hydrant|bacs|poteau|pylone/.test(k)) o.objets[k] = R2(v);
  o.decor = Object.keys(e.decor || {}); if (e.decor?.clot) { o.clot = R2(e.decor.clot.p); o.clotg = R2(e.decor.clot.g); }
  if (e.arbres) { const x = R2(e.arbres.x), y = R2(e.arbres.y), H = R2(e.arbres.h); const E=R2(e.arbres.e), Lg=R2(e.arbres.l); o.arbres = x.map((v, i) => [v / 8, y[i] / 8, H[i] / 5, E[i], Lg[i]/10]); }
  o.pk = []; o.bassins = []; o.tri = {};
  for (const f of ['d.bin', 'n.bin']) { const q = f === 'd.bin' ? { entete: e, tab } : ouvre(await decompresse(new Response(readFileSync(join(src, b, f)))));
    for (const d of q.entete.couches || []) for (const t of couche(d, q.tab)) { const { pos, sty, col, idx, index } = t.tab, I = idx || index, N = sty ? sty.length : col ? col.length / 3 : pos.length / 3, m = pos.length / N; o.tri[d.nom] = (o.tri[d.nom] || 0) + (I ? I.length : N) / 3;
      if (d.nom === 'eau' && col) for (let i = 0; i < N; i++) if (Math.round(col[3 * i + 2] / 255 * 8) === 3 && col[3 * i + 1] > 0) o.bassins.push([+(t.o[0] + t.e[0] * pos[m * i] / 65535).toFixed(1), +(-t.o[2] - t.e[2] * pos[m * i + 2] / 65535).toFixed(1)]);
      if (d.nom === 'chaussee' && sty) for (let a = 0; a < sty.length; a += 3) if (sty[a] >= 192) { const P = [0, 1, 2].flatMap(k => { const i = m * (a + k); return [t.o[0] + t.e[0] * pos[i] / 65535, -t.o[2] - t.e[2] * pos[i + 2] / 65535, t.o[1] + t.e[1] * pos[i + 1] / 65535]; }); const c = [0, 1, 2].map(k => (P[k] + P[3 + k] + P[6 + k]) / 3); o.pk.push([...P.map(v => +v.toFixed(3)), sty[a], +(c[2] - z(c[0], c[1])).toFixed(3), col[3 * a], col[3 * a + 1], col[3 * a + 2]]); } } }
  o.zv = []; for (let i = 0; i < o.voitures.length; i += 5) o.zv.push(+(o.voitures[i + 2] - z(o.voitures[i], o.voitures[i + 1])).toFixed(3));
  writeFileSync(join(out, b + '.json'), JSON.stringify(o)); console.log(b, o.pk.length, 'tri parkings', o.voitures.length / 5, 'voitures', Object.entries(o.objets).map(([k, v]) => k + v.length / 5).join(' '), JSON.stringify(o.tri), JSON.stringify(o.poids), o.decor.join());
}
