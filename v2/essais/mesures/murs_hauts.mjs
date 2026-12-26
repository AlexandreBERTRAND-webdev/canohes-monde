// Murs de soutènement posés à l'envers : le terrain tombe derrière le mur, et le mur monte quand même au-dessus de celui qui passe en haut (en vrai : une rambarde ou un parapet).
// Usage : node v2/essais/mesures/murs_hauts.mjs <dossier de blocs> [ix_iy ...] [--liste]
// Un mur compte s'il est de pierre ou enduit, si le sol tombe d'au moins 1 m d'un côté (à 4 m), et s'il dépasse le sol du haut (le plus haut à moins de 5 m : le relief du jeu, un point tous les 5 m, fait un talus au pied du mur) de plus de 1,3 m. Dernier nombre : au bord d'une rue qui domine d'au moins 1,5 m, longueur de mur qui ne dépasse pas de 30 cm (enfoui dans le talus, ou en tas).
// « rue » : l'axe d'une rue est à moins de 8 m du côté haut.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { decompresse, ouvre, routes } from '../../jeu/src/noyau/decode.js';
const args = process.argv.slice(2), source = args[0], liste = args.includes('--liste'), choix = args.slice(1).filter(a => /^\d+_\d+$/.test(a)), S = { m: 0, rue: 0, long: 0, lieux: 0, nue: 0 };
for (const c of choix.length ? choix : readdirSync(source).filter(n => /^\d+_\d+$/.test(n)).sort()) {
  const d = ouvre(await decompresse(new Response(readFileSync(join(source, c, 'd.bin'))))), M = d.entete, C = M.decor?.clot;
  if (!C) continue;
  routes(M, d.tab);
  const T = M.ter, H = d.tab(T.h || T.z), n = T.n, [X0, Y0] = c.split('_').map(v => v * 2000);
  const z = (x, y) => { const fx = Math.min(n - 1.0001, Math.max(0, x / T.pas)), fy = Math.min(n - 1.0001, Math.max(0, y / T.pas)), i = fx | 0, j = fy | 0, u = fx - i, v = fy - j, k = j * n + i; return T.z0 + T.dz * ((H[k] * (1 - u) + H[k + 1] * u) * (1 - v) + (H[k + n] * (1 - u) + H[k + n + 1] * u) * v); }; // prettier-ignore
  const A = []; for (const r of M.routes || []) if (r.n < 5 && !(r.niv < 0)) for (let k = 0; k + 5 < r.p.length; k += 3) A.push(r.p.slice(k, k + 6)); // prettier-ignore
  const axe = (x, y) => { let m = 99; for (const q of A) { if (Math.abs(q[0] - x) > 60 && Math.abs(q[3] - x) > 60) continue; const dx = q[3] - q[0], dy = q[4] - q[1], s = Math.max(0, Math.min(1, ((x - q[0]) * dx + (y - q[1]) * dy) / (dx * dx + dy * dy || 1))); m = Math.min(m, Math.hypot(x - q[0] - s * dx, y - q[1] - s * dy)); } return m; }; // prettier-ignore
  const p = Array.from(d.tab(C.p), v => v / 30 - 20), g = d.tab(C.g), Q = new Map(); if (C.a) for (let k = 0, a = d.tab(C.a); k < a.length; k += 3) Q.set(a[k], [a[k + 1] / 20, a[k + 2] / 20]); let m = 0, rue = 0, long = 0, nue = 0; const N = []; const L = [];
  for (let i = 0; i * 4 < p.length; i++) {
    const [ax, ay, bx, by] = p.slice(i * 4, i * 4 + 4), l = Math.hypot(bx - ax, by - ay), [g0, g1] = Q.get(i) || [0, 0], h = g[i * 4 + 1] / 20 + Math.min(g0, g1), ge = g[i * 4]; if (l < 0.3) continue; const muret = ge === 4 || ge === 0; if (muret) long += l; if (!muret && ge !== 1 && ge !== 6) continue; // prettier-ignore
    const x = (ax + bx) / 2, y = (ay + by) / 2, nx = -(by - ay) / l, ny = (bx - ax) / l, z0 = Math.min(z(ax, ay), z(bx, by)), a = z(x + nx * 4, y + ny * 4), b = z(x - nx * 4, y - ny * 4);
    if (Math.abs(a - b) < 1) continue; const s = a > b ? 1 : -1, haut = Math.max(...[1.2, 2.5, 4, 5].map(k => z(x + s * nx * k, y + s * ny * k))), dep = z0 + h - haut, bord = dep < 0.3 && Math.abs(a - b) > 1.5; if (!bord && (!muret || dep < 1.3 || z0 - Math.min(a, b) < 0.5)) continue; // prettier-ignore
    const e = axe(x + s * nx * 3, y + s * ny * 3), r = e < 6 && e < axe(x - s * nx * 3, y - s * ny * 3); if (bord) { if (r) { nue += l; N.push({ x: Math.round(X0 + x), y: Math.round(Y0 + y), l: +l.toFixed(1), genre: ge, h: +(g[i * 4 + 1] / 20).toFixed(1), terre: [g0, g1], consigne: g[i * 4 + 2], depasse: +dep.toFixed(1), chute: +Math.abs(a - b).toFixed(1) }); } continue; } m += l; if (r) { rue += l; L.push({ x: Math.round(X0 + x), y: Math.round(Y0 + y), l: +l.toFixed(1), h: +h.toFixed(1), depasse: +dep.toFixed(1), chute: +(Math.max(a, b) - Math.min(a, b)).toFixed(1) }); } // prettier-ignore
  }
  const G = []; for (const q of L) { const v = G.find(w => w.some(o => Math.hypot(o.x - q.x, o.y - q.y) < 12)); v ? v.push(q) : G.push([q]); } // prettier-ignore
  S.m += m; S.rue += rue; S.long += long; S.lieux += G.length; S.nue += nue; console.log(c, 'murs', Math.round(long), 'm ; à l’envers', Math.round(m), 'm, dont au bord d’une rue', Math.round(rue), 'm en', G.length, 'lieux ; rue au-dessus d’un vide, mur qui ne dépasse pas de 30 cm', Math.round(nue), 'm');
  if (liste) for (const q of N.filter((_, i) => i % Math.ceil(N.length / 12) === 0)) console.log('    sans protection', JSON.stringify(q));
  if (liste) for (const v of G.sort((a, b) => b.reduce((s, q) => s + q.l, 0) - a.reduce((s, q) => s + q.l, 0)).slice(0, 6)) console.log('   ', v.reduce((s, q) => s + q.l, 0).toFixed(0) + ' m', JSON.stringify(v[v.length >> 1]));
}
console.log('en tout', Object.entries(S).map(([k, v]) => k + ' ' + Math.round(v)).join(', '));
