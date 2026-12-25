// Ce que montrent les murs qui regardent une rue dans des blocs déjà calculés : part de mur sans ouverture, de fenêtres, de portes, de garages, de vitrines (version proche seulement).
// Un mur regarde une rue quand l'axe le plus proche est à moins de 12 m et que six mètres devant le mur on s'en est rapproché d'au moins trois.
// Usage : node murs_rue.mjs <dossier des blocs> [ix_iy ...]      Sortie : une ligne par bloc puis par territoire, en m2 et en pour cent.
// Une travée percée compte en entier (3 m de large) : une vraie façade, une ouverture pour 4,2 m, aurait ici près d'un tiers de mur vide.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { couche, decompresse, ouvre, routes } from '../../jeu/src/noyau/decode.js';

const [dossier, ...choix] = process.argv.slice(2), TER = {
  plaine: '343_3086 348_3092 334_3087 348_3083 346_3093', perpignan: '345_3088 347_3087 343_3087 344_3087 345_3087 344_3085 345_3085 343_3088', balneaire: '350_3089 350_3080 351_3093 351_3094', cote_vermeille: '353_3079 355_3076',
  vallespir: '339_3077 336_3076 328_3072', conflent: '326_3084 323_3082 324_3080', cerdagne: '310_3077 306_3074 311_3082 312_3078 313_3078', fenouilledes: '329_3095 337_3093 333_3095', aspres: '339_3085 339_3080 347_3079 340_3085 341_3078 338_3088' };
const ter = b => Object.keys(TER).find(t => TER[t].includes(b)) || 'autre', OU = {};
const cherche = d => { for (const f of readdirSync(d, { withFileTypes: true })) if (f.isDirectory()) { const p = join(d, f.name); if (existsSync(join(p, 'd.bin'))) OU[f.name] = join(p, 'd.bin'); else cherche(p); } };
cherche(dossier);
const GENRES = { vide: [0], fenetre: [1, 2, 3, 4, 5, 18], immeuble: [11, 12], garage: [8, 9], porte: [6, 7, 13], vitrine: [10] }, T = {};
for (const b of choix.length ? choix : Object.keys(OU).sort()) {
  const d = ouvre(await decompresse(new Response(readFileSync(OU[b])))), G = new Map(), R = new Array(32).fill(0);
  routes(d.entete, d.tab);
  const met = (x, y) => { const c = Math.floor(x / 12) + ',' + Math.floor(y / 12); G.get(c)?.push([x, y]) ?? G.set(c, [[x, y]]); };
  for (const r of d.entete.routes) if (!r.niv && r.l >= 3) for (let i = 3; i < r.p.length; i += 3) { const a = r.p.slice(i - 3, i - 1), e = r.p.slice(i, i + 2), n = Math.max(1, Math.trunc(Math.hypot(e[0] - a[0], e[1] - a[1]) / 2)); for (let k = 0; k < n; k++) met(a[0] + ((e[0] - a[0]) * k) / n, a[1] + ((e[1] - a[1]) * k) / n); }
  const dist = (x, y) => { let m = 99; const i = Math.floor(x / 12), j = Math.floor(y / 12); for (let u = i - 1; u <= i + 1; u++) for (let v = j - 1; v <= j + 1; v++) for (const p of G.get(u + ',' + v) || []) m = Math.min(m, Math.hypot(p[0] - x, p[1] - y)); return m; };
  for (const q of d.entete.couches.filter(q => q.nom === 'murs')) for (const k of couche(q, d.tab)) {
    const { pos: P, sty: S } = k.tab; let t = 0;
    for (const [c, nb] of k.cases) for (const f = t + nb; t < f; t++) {
      const type = S[t * 3] % 32;
      if (type > 24 || (k.parLots && c < 48 && c % 3 === 2)) continue;
      const p = [0, 1, 2].map(v => [0, 1, 2].map(a => k.o[a] + (k.e[a] * P[(t * 3 + v) * 3 + a]) / 65535)), u = p[1].map((v, i) => v - p[0][i]), w = p[2].map((v, i) => v - p[0][i]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...n);
      if (l < 0.4 || Math.abs(n[1]) / l > 0.3) continue;
      const x = (p[0][0] + p[1][0] + p[2][0]) / 3, y = -(p[0][2] + p[1][2] + p[2][2]) / 3, h = Math.hypot(n[0], n[2]), d0 = dist(x, y);
      if (d0 < 12 && dist(x + (n[0] / h) * 6, y - (n[2] / h) * 6) < d0 - 3) R[type] += l / 2;
    }
  }
  for (const c of [b, '= ' + ter(b), '= tous']) { T[c] ??= new Array(32).fill(0); R.forEach((v, i) => (T[c][i] += v)); }
}
for (const [c, R] of Object.entries(T).sort(([a], [b]) => (a[0] === '=') - (b[0] === '=') || (a < b ? -1 : 1))) {
  const s = R.reduce((a, v) => a + v, 0);
  console.log(c.padEnd(18), String(Math.round(s)).padStart(8), 'm2', Object.entries(GENRES).map(([g, K]) => g + ' ' + ((100 * K.reduce((a, k) => a + R[k], 0)) / Math.max(1, s)).toFixed(1).padStart(5)).join('  '));
}
