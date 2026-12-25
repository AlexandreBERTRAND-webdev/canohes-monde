// Portes et fenêtres du rez-de-chaussée masquées dans des blocs calculés : par une clôture plantée juste devant, ou par le mur d'un autre bâtiment.
// Usage : node ouvertures_bouchees.mjs <dossier de blocs> <sortie.csv> ix_iy ...     (ETAGES=1 : tous les étages, pas seulement le rez-de-chaussée ; MUR=3 : mur d'en face cherché jusqu'à 3 m)
// Une ouverture = une travée d'un mur dont le type n'est pas « aveugle ». Clôture : parallèle à 25° près, de 5 cm à « PRES » mètres devant, haute d'au moins 1,2 m au-dessus du pied de l'ouverture. Mur : un mur qui regarde l'ouverture, à moins de 1,5 m. Seule la version proche des bâtiments compte.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { couche, decompresse, ouvre } from '../../jeu/src/noyau/decode.js';
const [source, sortie, ...choix] = process.argv.slice(2), PRES = +(process.env.PRES || 1.0), MUR = +(process.env.MUR || 1.5), ETAGES = process.env.ETAGES ? [-1, 0, 1, 2, 3, 4, 5, 6, 7] : [0], L = [], S = {};
const NOMS = 'AVEUGLE FVB PFV FVR BAIE PETITE PORTE_A PORTE_M GARAGE COCHERE VITRINE IMM LOGGIA HALL ECOLE VITRAIL PORTAIL GRANGE PIERRE INDUS RUE MEURTRIERE SERRE COUR OCULUS'.split(' '), PORTES = new Set([6, 7, 8, 9, 10, 13, 16, 17, 19]), HORS = new Set([0, 20, 22, 23]);
for (const c of choix) {
  const f = join(source, c, 'd.bin'); if (!existsSync(f)) { console.error('absent', c); continue; }
  const d = ouvre(await decompresse(new Response(readFileSync(f)))), O = [], G = new Map(), W = new Map(), case_ = (x, y) => `${Math.floor(x / 4)},${Math.floor(y / 4)}`, range = (M, x, y, v) => { const k = case_(x, y); (M.get(k) || M.set(k, []).get(k)).push(v); };
  const C = d.entete.decor?.clot; if (C) { const p = d.tab(C.p), g = d.tab(C.g);
    for (let i = 0; i < p.length / 4; i++) { const [x0, y0, x1, y1] = [0, 1, 2, 3].map(k => p[i * 4 + k] / 30 - 20), l = Math.hypot(x1 - x0, y1 - y0), n = Math.max(1, Math.ceil(l)), q = { x0, y0, t: [(x1 - x0) / (l || 1), (y1 - y0) / (l || 1)], l, genre: g[i * 4], h: g[i * 4 + 1] / 20 }; for (let k = 0; k <= n; k++) range(G, x0 + ((x1 - x0) * k) / n, y0 + ((y1 - y0) * k) / n, q); } }
  for (const q of d.entete.couches.filter(q => q.nom === 'murs')) for (const k of couche(q, d.tab)) {
    const { pos: P, uv: U, sty: Y } = k.tab;
    const loin = new Uint8Array(P.length / 9); if (k.parLots) { let f = 0; for (const [c, l] of k.cases) { if (c % 3 === 2) loin.fill(1, f, f + l); f += l; } }       // boîtes lointaines : jamais montrées de près
    for (let t = 0; t < P.length / 9; t++) {
      if (loin[t]) continue;
      const type = Y[t * 3] % 32; if (type > 24) continue;
      const v = [0, 1, 2].map(i => { const o = (t * 3 + i) * 3, a = [0, 1, 2].map(j => k.o[j] + (k.e[j] * P[o + j]) / 65535); return [a[0], -a[2], a[1], (((U[(t * 3 + i) * 2] / 64 + 512) % 32) + 32) % 32 - 2, (((U[(t * 3 + i) * 2 + 1] / 64 + 512) % 8) + 8) % 8 - 2]; });
      const e1 = v[1].map((a, i) => a - v[0][i]), e2 = v[2].map((a, i) => a - v[0][i]), n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2]], l = Math.hypot(...n); if (l < 0.02) continue;
      n[0] /= l; n[1] /= l; const zb = Math.min(...v.map(a => a[2])), zh = Math.max(...v.map(a => a[2])), lo = v.reduce((a, b) => (Math.hypot(b[0] - v[0][0], b[1] - v[0][1]) > Math.hypot(a[0] - v[0][0], a[1] - v[0][1]) ? b : a)), ll = Math.hypot(lo[0] - v[0][0], lo[1] - v[0][1]);
      for (let s = 0; s <= ll; s += 1) range(W, v[0][0] + ((lo[0] - v[0][0]) * s) / (ll || 1), v[0][1] + ((lo[1] - v[0][1]) * s) / (ll || 1), { x: v[0][0], y: v[0][1], n, zb, zh, v });
      if (HORS.has(type)) continue;
      const D = e1[3] * e2[4] - e1[4] * e2[3]; if (Math.abs(D) < 1e-6) continue;       // ouvertures du rez-de-chaussée (v entre 0 et 1) : milieu de travée
      for (let u = Math.floor(Math.min(...v.map(a => a[3]))); u < Math.max(...v.map(a => a[3])); u++) {
        for (const e of ETAGES) {
        const a = u + 0.5 - v[0][3], b = e + 0.45 - v[0][4], i = (a * e2[4] - b * e2[3]) / D, j = (e1[3] * b - e1[4] * a) / D; if (i < -1e-6 || j < 0 || i + j > 1) continue;
        O.push({ x: v[0][0] + i * e1[0] + j * e2[0], y: v[0][1] + i * e1[1] + j * e2[1], z: v[0][2] + i * e1[2] + j * e2[2], n, type });
        }
      }
    }
  }
  const [ix, iy] = c.split('_').map(Number), T = (S[c] = { ouvertures: O.length, portes: 0, cloture: 0, cloture_porte: 0, mur: 0 });
  for (const o of O) {
    const porte = PORTES.has(o.type); T.portes += porte; let pc = null, pm = null;
    const vus = new Set(); for (const dx of [-4, 0, 4]) for (const dy of [-4, 0, 4]) { const k = case_(o.x + dx, o.y + dy); if (vus.has(k)) continue; vus.add(k);
      for (const g of G.get(k) || []) { if (g.h < 1.2 || Math.abs(g.t[0] * o.n[0] + g.t[1] * o.n[1]) > 0.42) continue; const r = [o.x - g.x0, o.y - g.y0], s = r[0] * g.t[0] + r[1] * g.t[1]; if (s < 0 || s > g.l) continue; const e = -(r[0] - s * g.t[0]) * o.n[0] - (r[1] - s * g.t[1]) * o.n[1]; if (e > 0.05 && e < PRES && (!pc || e < pc[0])) pc = [e, g.genre, g.h]; }
      for (const w of W.get(k) || []) { const p = w.n[0] * o.n[0] + w.n[1] * o.n[1]; if (p > -0.7 || o.z < w.zb || o.z > w.zh - 0.3) continue; const e = ((w.x - o.x) * w.n[0] + (w.y - o.y) * w.n[1]) / p; if (e < 0.05 || e > MUR) continue;
        const X = [o.x + o.n[0] * e, o.y + o.n[1] * e], q = w.v.map(a => (a[0] - w.x) * -w.n[1] + (a[1] - w.y) * w.n[0]), s = (X[0] - w.x) * -w.n[1] + (X[1] - w.y) * w.n[0]; if (s > Math.min(...q) && s < Math.max(...q) && (pm === null || e < pm)) pm = e; } }
    if (pc) { T.cloture++; T.cloture_porte += porte; } if (pm !== null) T.mur++;
    if (pc || pm !== null) L.push([c, (ix * 2000 + o.x).toFixed(1), (iy * 2000 + o.y).toFixed(1), Math.round((Math.atan2(o.n[1], o.n[0]) * 180) / Math.PI), NOMS[o.type], pc ? pc[0].toFixed(2) : '', pc ? pc[1] : '', pc ? pc[2].toFixed(2) : '', pm !== null ? pm.toFixed(2) : ''].join(';'));
  }
  console.log(c, JSON.stringify(T));
}
const t = Object.values(S).reduce((a, b) => { for (const k in b) a[k] = (a[k] || 0) + b[k]; return a; }, {}); console.log('total', JSON.stringify(t));
writeFileSync(sortie, 'bloc;x;y;sens;type;cloture_a;genre;haute;mur_a\n' + L.join('\n') + '\n');
