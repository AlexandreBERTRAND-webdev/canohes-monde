// Maisons où l'on ne peut pas entrer, et portails qui ne mènent nulle part, dans des blocs calculés.
// Usage : node v2/essais/mesures/acces.mjs <dossier de blocs> [ix_iy ...] [--sortie <dossier>]      Avec --sortie : <bloc>.json, garages et portes (O), portails (P), clôtures (C) en Lambert-93, à passer à acces_planche.py.
// Garage (ou porte cochère) muré : un disque de 1 m de rayon ne peut pas aller de la chaussée à la porte. Porte murée : pareil avec un disque de 35 cm. « par les clôtures » : il y arriverait si l'on ôtait les clôtures ; le reste est fermé par des bâtiments.
// « sur rue » : la chaussée est à moins de 25 m dans l'axe de la porte, sans mur de bâtiment entre les deux. Un portail ouvre dans la clôture un passage libre ; un portillon aussi.
// Portail sans rue : à plus de 12 m de toute chaussée et de tout parking, bords du bloc exclus. Garage perché : son seuil est à plus de 50 cm au-dessus du sol dessiné à 80 cm devant lui.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { couche, decompresse, ouvre } from '../../jeu/src/noyau/decode.js';

const args = process.argv.slice(2), iS = args.indexOf('--sortie'), sortie = iS > 0 ? args.splice(iS, 2)[1] : null, [source, ...choix] = args;
const TER = {
  plaine: '343_3086 348_3092 334_3087 348_3083 333_3087 340_3088 340_3085 341_3091 342_3091 343_3087 343_3088 344_3085 344_3087 345_3085 346_3093 336_3090', perpignan: '345_3088 347_3087 345_3087',
  cote: '350_3089 350_3080 351_3093 353_3079 355_3076', vallespir: '339_3077 336_3076 328_3072 329_3070 330_3068 345_3077 330_3076', conflent: '326_3084 323_3082 324_3080 323_3080 323_3084',
  cerdagne: '310_3077 306_3074 311_3082 312_3071 313_3077 313_3079 297_3078', fenouilledes: '329_3095 337_3093', aspres: '339_3085 339_3080 347_3079' };
const terr = b => Object.keys(TER).find(t => TER[t].split(' ').includes(b)) || 'autre';
const N = 2000, PAS = 0.4, G = N / PAS, C4 = N / 4, S = {};
const disque = r => { const q = Math.floor(r / PAS), o = []; for (let a = -q; a <= q; a++) for (let b = -q; b <= q; b++) if (a * a + b * b <= (r / PAS) ** 2) o.push([a, b]); return o; }; // prettier-ignore

/** Cases touchées par un segment. */
function trait(M, x0, y0, x1, y1) {
  const n = Math.max(2, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / (PAS * 0.4)) + 1);
  for (let k = 0; k < n; k++) { const i = Math.floor((x0 + ((x1 - x0) * k) / (n - 1)) / PAS), j = Math.floor((y0 + ((y1 - y0) * k) / (n - 1)) / PAS); if (i >= 0 && j >= 0 && i < G && j < G) M[j * G + i] = 1; } // prettier-ignore
}
/** Cases dont le centre est dans un triangle. */
function plein(M, t) {
  const [a, b, c] = t, d = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); if (Math.abs(d) < 1e-4) return; // prettier-ignore
  const lim = (k, f) => Math.min(G - 1, Math.max(0, Math.floor(f(a[k], b[k], c[k]) / PAS)));
  for (let j = lim(1, Math.min), J = lim(1, Math.max); j <= J; j++) for (let i = lim(0, Math.min), I = lim(0, Math.max); i <= I; i++) {
    const x = (i + 0.5) * PAS - a[0], y = (j + 0.5) * PAS - a[1], u = (x * (c[1] - a[1]) - y * (c[0] - a[0])) / d, v = (y * (b[0] - a[0]) - x * (b[1] - a[1])) / d;
    if (u >= 0 && v >= 0 && u + v <= 1) M[j * G + i] = 1;
  }
}
/** Cases qu'un disque de rayon r atteint depuis la chaussée sans toucher un obstacle. */
function atteint(obst, rue, r) {
  const D = disque(r), pris = new Uint8Array(G * G), pile = new Int32Array(G * G); let n = 0; // pris : 1 obstacle élargi, 2 atteint
  for (const M of obst) for (let k = 0; k < G * G; k++) if (M[k]) { const j = (k / G) | 0, i = k - j * G; for (const [a, b] of D) { const x = i + a, y = j + b; if (x >= 0 && y >= 0 && x < G && y < G) pris[y * G + x] = 1; } } // prettier-ignore
  for (let k = 0; k < G * G; k++) if (rue[k] && !pris[k]) (pris[k] = 2), (pile[n++] = k);
  const V = r > 0.5 ? [1, -1, G, -G, G + 1, G - 1, 1 - G, -1 - G] : [1, -1, G, -G];
  while (n) { const k = pile[--n], i = k % G; for (const v of V) { const q = k + v; if (q < 0 || q >= G * G || pris[q] || Math.abs((q % G) - i) > 1) continue; pris[q] = 2; pile[n++] = q; } } // prettier-ignore
  return pris;
}

for (const c of choix.length ? choix : readdirSync(source).filter(n => /^\d+_\d+$/.test(n)).sort()) {
  const f = join(source, c, 'd.bin'); if (!existsSync(f)) { console.error('absent', c); continue; } // prettier-ignore
  const d = ouvre(await decompresse(new Response(readFileSync(f)))), M = d.entete, [X0, Y0] = c.split('_').map(v => v * N), H = d.tab(M.ter.h), nz = M.ter.n;
  const zsol = (x, y) => { const fx = Math.min(nz - 1.0001, Math.max(0, x / M.ter.pas)), fy = Math.min(nz - 1.0001, Math.max(0, y / M.ter.pas)), i = fx | 0, j = fy | 0, u = fx - i, v = fy - j, k = j * nz + i; return M.ter.z0 + M.ter.dz * ((H[k] * (1 - u) + H[k + 1] * u) * (1 - v) + (H[k + nz] * (1 - u) + H[k + nz + 1] * u) * v); }; // prettier-ignore
  const clot = new Uint8Array(G * G), murs = new Uint8Array(G * G), rue = new Uint8Array(G * G), O = [], sols = new Map(), parc = new Uint8Array(C4 * C4), chau = new Uint8Array(C4 * C4);
  const p = M.decor?.clot ? Array.from(d.tab(M.decor.clot.p), v => v / 30 - 20) : [], g = M.decor?.clot ? d.tab(M.decor.clot.g) : [];
  for (let i = 0; i < p.length; i += 4) trait(clot, ...p.slice(i, i + 4));
  const pt = (q, i) => { const o = i * 3, a = [0, 1, 2].map(j => q.o[j] + (q.e[j] * q.tab.pos[o + j]) / 65535); return [a[0], -a[2], a[1]]; }; // prettier-ignore
  const range = (t, quoi) => { const c = (k, f) => Math.floor(f(t[0][k], t[1][k], t[2][k]) / 4); for (let i = c(0, Math.min); i <= c(0, Math.max); i++) for (let j = c(1, Math.min); j <= c(1, Math.max); j++) { const k = i + ',' + j; (sols.get(k) || sols.set(k, []).get(k)).push(t); if (quoi && i >= 0 && j >= 0 && i < C4 && j < C4) quoi[j * C4 + i] = 1; } }; // prettier-ignore
  const plat = t => { const e = t[1].map((a, i) => a - t[0][i]), w = t[2].map((a, i) => a - t[0][i]), n = [e[1] * w[2] - e[2] * w[1], e[2] * w[0] - e[0] * w[2], e[0] * w[1] - e[1] * w[0]]; return Math.abs(n[2]) > 0.7 * Math.hypot(...n); }; // prettier-ignore
  for (const q of M.couches.filter(q => ['chaussee', 'trottoir', 'murs'].includes(q.nom))) for (const k of couche(q, d.tab)) {
    const nt = k.tab.pos.length / 9, loin = new Uint8Array(nt); if (q.nom === 'murs' && k.parLots) { let f = 0; for (const [n, l] of k.cases) { if (n < 48 && n % 3 === 2) loin.fill(1, f, f + l); f += l; } } // prettier-ignore
    for (let i = 0; i < nt; i++) {
      if (loin[i]) continue;
      const t = [0, 1, 2].map(v => pt(k, i * 3 + v)), sty = k.tab.sty ? k.tab.sty[i * 3] : 0;
      if (q.nom === 'chaussee') { sty < 192 && plein(rue, t); range(t, sty < 192 ? chau : parc); continue; } // prettier-ignore
      if (q.nom === 'trottoir') { if (plat(t)) range(t); continue; } // prettier-ignore
      if (plat(t)) continue; // toit
      const e1 = t[1].map((a, j) => a - t[0][j]), e2 = t[2].map((a, j) => a - t[0][j]), n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2]], l = Math.hypot(...n), nz3 = Math.abs(e1[0] * e2[1] - e1[1] * e2[0]); if (l < 0.02 || nz3 > 0.2 * l) continue; // prettier-ignore
      const mx = (t[0][0] + t[1][0] + t[2][0]) / 3, my = (t[0][1] + t[1][1] + t[2][1]) / 3; if (Math.min(t[0][2], t[1][2], t[2][2]) - zsol(mx, my) < 2) for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) trait(murs, t[a][0], t[a][1], t[b][0], t[b][1]); // prettier-ignore
      const type = sty % 32; if (![6, 7, 8, 9, 13].includes(type) || !k.tab.uv) continue; // porte, garage, porte cochère, hall
      const uv = [0, 1, 2].map(v => [0, 1].map(a => { const m = a ? 8 : 32; return ((((k.tab.uv[(i * 3 + v) * 2 + a] / 64 + 512) % m) + m) % m) - 2; })), D = (uv[1][0] - uv[0][0]) * (uv[2][1] - uv[0][1]) - (uv[1][1] - uv[0][1]) * (uv[2][0] - uv[0][0]); if (Math.abs(D) < 1e-6) continue; // prettier-ignore
      const U = uv.map(a => a[0]), bary = (u, v) => { const a = u - uv[0][0], b = v - uv[0][1]; return [(a * (uv[2][1] - uv[0][1]) - b * (uv[2][0] - uv[0][0])) / D, ((uv[1][0] - uv[0][0]) * b - (uv[1][1] - uv[0][1]) * a) / D]; }; // prettier-ignore
      for (let u = Math.floor(Math.min(...U) + 1e-3); u < Math.max(...U) - 1e-3; u++) {
        const [a, b] = bary(u + 0.5, 0.45), [a0, b0] = bary(u + 0.5, 0); if (a < -1e-6 || b < -1e-6 || a + b > 1 + 1e-6) continue; // prettier-ignore
        const o = { t: type, x: t[0][0] + a * e1[0] + b * e2[0], y: t[0][1] + a * e1[1] + b * e2[1], z: t[0][2] + a0 * e1[2] + b0 * e2[2], nx: n[0] / l, ny: n[1] / l };
        if (o.x > 0 && o.y > 0 && o.x < N && o.y < N && !O.some(q => q.t === type && Math.hypot(q.x - o.x, q.y - o.y) < 0.15)) O.push(o);
      }
    }
  }
  const en = (R, x, y) => { const i = Math.floor(x / PAS), j = Math.floor(y / PAS); return i >= 0 && j >= 0 && i < G && j < G && R[j * G + i] === 2; }; // prettier-ignore
  const hdess = (x, y, ref) => { let h = zsol(x, y); const g0 = h; for (const t of sols.get(Math.floor(x / 4) + ',' + Math.floor(y / 4)) || []) { const [a, b, e] = t, D = (b[0] - a[0]) * (e[1] - a[1]) - (b[1] - a[1]) * (e[0] - a[0]); if (Math.abs(D) < 1e-6) continue; const u = ((x - a[0]) * (e[1] - a[1]) - (y - a[1]) * (e[0] - a[0])) / D, v = ((y - a[1]) * (b[0] - a[0]) - (x - a[0]) * (b[1] - a[1])) / D; if (u < 0 || v < 0 || u + v > 1) continue; const z = a[2] + u * (b[2] - a[2]) + v * (e[2] - a[2]); if (Math.abs(z - g0) < 1.5) h = Math.max(h, z); } return h; }; // prettier-ignore
  const R = {}; for (const [nom, obst] of [['tout', [clot, murs]], ['murs', [murs]]]) for (const [cle, r] of [['v', 1.0], ['p', 0.35]]) R[nom + cle] = atteint(obst, rue, r); // prettier-ignore
  const SEG = []; for (let i = 0; i < p.length; i += 4) SEG.push({ a: p.slice(i, i + 2), b: p.slice(i + 2, i + 4), g: g[i], h: g[i + 1] / 20 }); // prettier-ignore
  const grille = new Map(); for (const s of SEG) { const n = Math.ceil(Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]) / 2) + 1, vus = new Set(); for (let k = 0; k <= n; k++) { const q = Math.floor((s.a[0] + ((s.b[0] - s.a[0]) * k) / n) / 8) + ',' + Math.floor((s.a[1] + ((s.b[1] - s.a[1]) * k) / n) / 8); if (!vus.has(q)) vus.add(q), (grille.get(q) || grille.set(q, []).get(q)).push(s); } } // prettier-ignore
  const T = (S[c] = { garages: 0, gmures: 0, gclot: 0, grue: 0, gruemures: 0, perches: 0, portes: 0, pmurees: 0, pclot: 0, prue: 0, pruemurees: 0, portails: 0, piliers: 0, portillons: 0, sansrue: 0, voiture: 0 });
  for (const o of O) {
    const v = o.t === 8 || o.t === 9, r = v ? 1.0 : 0.35, cle = v ? 'v' : 'p', va = R_ => [0.3, 0.6, 1.0, 1.5].some(e => en(R_, o.x + o.nx * (r + e), o.y + o.ny * (r + e)));
    o.ok = va(R['tout' + cle]); o.clot = !o.ok && va(R['murs' + cle]); o.d = 99; let mur = false;
    for (let s = 0.6; s < 25; s += 0.25) { const i = Math.floor((o.x + o.nx * s) / PAS), j = Math.floor((o.y + o.ny * s) / PAS); if (i < 0 || j < 0 || i >= G || j >= G) break; if (rue[j * G + i]) { o.d = s; break; } if (s > 1.2 && murs[j * G + i]) mur = true; } // prettier-ignore
    o.rue = o.d < 99 && !mur;
    let best = null; const L = Math.min(25, o.d); // première clôture dans l'axe
    for (const s of new Set([0, 4, 8, 12, 16, 20, 24].flatMap(e => grille.get(Math.floor((o.x + o.nx * e) / 8) + ',' + Math.floor((o.y + o.ny * e) / 8)) || []))) { const ux = s.b[0] - s.a[0], uy = s.b[1] - s.a[1], D = o.nx * uy - o.ny * ux; if (Math.abs(D) < 1e-6) continue; const wx = s.a[0] - o.x, wy = s.a[1] - o.y, e = (wx * uy - wy * ux) / D, f = (wx * o.ny - wy * o.nx) / D; if (e > 0.05 && e < L && f >= 0 && f <= 1 && (!best || e < best.e)) best = { e, g: s.g, h: s.h }; } // prettier-ignore
    if (best) (o.e = best.e), (o.g = best.g), (o.h = best.h);
    if (v) { T.garages++; T.gmures += !o.ok; T.gclot += o.clot; T.grue += o.rue; T.gruemures += o.rue && o.clot; o.dz = o.z - hdess(o.x + o.nx * 0.8, o.y + o.ny * 0.8); T.perches += o.dz > 0.5; } // prettier-ignore
    else { T.portes++; T.pmurees += !o.ok; T.pclot += o.clot; T.prue += o.rue; T.pruemurees += o.rue && o.clot; } // prettier-ignore
  }
  const V = M.decor?.voitures ? Array.from(d.tab(M.decor.voitures)) : [], P = [];
  const loin = (x, y) => { for (let a = -12; a <= 12; a += 0.8) for (let b = -12; b <= 12; b += 0.8) if (a * a + b * b <= 144) { const i = Math.floor((x + a) / PAS), j = Math.floor((y + b) / PAS); if (i < 0 || j < 0 || i >= G || j >= G || rue[j * G + i]) return false; const u = Math.floor((x + a) / 4), w = Math.floor((y + b) / 4); if (parc[w * C4 + u] && !chau[w * C4 + u]) return false; } return true; }; // prettier-ignore
  for (const genre of ['portail', 'piliers', 'portillon']) { const o = M.decor?.o?.[genre] ? Array.from(d.tab(M.decor.o[genre])) : []; // prettier-ignore
    for (let i = 0; i < o.length; i += 5) { const q = { t: genre, x: o[i], y: o[i + 1], cap: o[i + 3], loin: genre !== 'portillon' && loin(o[i], o[i + 1]), voiture: false }; for (let k = 0; k < V.length; k += 5) for (const s of [4.4, 5.6]) if (Math.hypot(V[k] - q.x + Math.cos(q.cap) * s, V[k + 1] - q.y + Math.sin(q.cap) * s) < 0.4) q.voiture = true; P.push(q); T[genre === 'piliers' ? genre : genre + 's']++; T.sansrue += q.loin; T.voiture += q.loin && q.voiture; } } // prettier-ignore
  const pc = (a, b) => ((100 * a) / Math.max(1, b)).toFixed(1) + ' %';
  console.log(c, terr(c), `garages ${T.garages}, murés ${pc(T.gmures, T.garages)} (par les clôtures ${pc(T.gclot, T.garages)}), sur rue ${pc(T.gruemures, T.grue)} | portes ${T.portes}, par les clôtures ${pc(T.pclot, T.portes)}, sur rue ${pc(T.pruemurees, T.prue)} | perchés ${pc(T.perches, T.garages)} | portails ${T.portails} + ${T.piliers}, portillons ${T.portillons}, sans rue ${T.sansrue} (voiture ${T.voiture})`);
  if (sortie) { mkdirSync(sortie, { recursive: true }); const n = (v, k = 2) => (v === undefined ? v : +v.toFixed(k)); writeFileSync(join(sortie, c + '.json'), JSON.stringify({ T, O: O.map(o => ({ ...o, x: n(X0 + o.x), y: n(Y0 + o.y), z: n(o.z), nx: n(o.nx, 3), ny: n(o.ny, 3), d: n(o.d), e: n(o.e), dz: n(o.dz) })), P: P.map(q => ({ ...q, x: n(X0 + q.x), y: n(Y0 + q.y), cap: n(q.cap, 3) })), C: SEG.map(q => [n(X0 + q.a[0]), n(Y0 + q.a[1]), n(X0 + q.b[0]), n(Y0 + q.b[1]), q.g]) })); } // prettier-ignore
}
const Z = {}; for (const [c, t] of Object.entries(S)) for (const k of [terr(c), 'EN TOUT']) { Z[k] ??= { blocs: 0 }; Z[k].blocs++; for (const [a, v] of Object.entries(t)) Z[k][a] = (Z[k][a] || 0) + v; } // prettier-ignore
const f = (a, b) => `${a}/${b} ${((100 * a) / Math.max(1, b)).toFixed(1)}%`.padEnd(20);
console.log('\nterritoire    blocs | garages murés      | par les clôtures   | sur rue, par clôt. | portes par clôtures | portes sur rue     | garages perchés    | portails sans rue');
for (const [k, t] of Object.entries(Z).sort(([a], [b]) => (a === 'EN TOUT') - (b === 'EN TOUT'))) console.log(k.padEnd(13), String(t.blocs).padStart(5), '|', [[t.gmures, t.garages], [t.gclot, t.garages], [t.gruemures, t.grue], [t.pclot, t.portes], [t.pruemurees, t.prue], [t.perches, t.garages], [t.sansrue, t.portails + t.piliers]].map(q => f(...q)).join('| ')); // prettier-ignore
