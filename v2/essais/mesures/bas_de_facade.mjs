// Ce qui pend d'une maison à moins de 2,2 m au-dessus du passage d'une voiture : volets ouverts, stores, débords, balcons bas.
// Usage : node v2/essais/mesures/bas_de_facade.mjs <dossier de blocs> [ix_iy ...] [--liste]
// Passage : dans une rue de moins de 4,5 m, un mètre de part et d'autre de l'axe ; plus large, chaque file (un quart de la largeur) plus un mètre. Toujours sur l'enrobé dessiné.
// « pend » : le triangle commence à plus de 30 cm du sol et à moins de 2,2 m. « mur » : il part du sol (compté par murs_sur_route.mjs). Les maisons simplifiées du lointain ne comptent pas.
// Un lieu : tout ce qui se touche à moins de 3 m. « heurté » : une case d'obstacle est posée dessous, la voiture s'arrêterait ; sinon elle passe au travers.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { couche, decompresse, ouvre, routes } from '../../jeu/src/noyau/decode.js';

const args = process.argv.slice(2),
  source = args[0],
  liste = args.includes('--liste'),
  choix = args.slice(1).filter(a => /^\d+_\d+$/.test(a)),
  HAUT = 2.2,
  // types de surface des bâtiments (generateur/batiments_maille.py)
  SORTES = { 25: 'génoise', 26: 'garde-corps', 27: 'garde-corps', 28: 'pièce unie (volet, store, appui, dalle)', 31: 'toit' };

function case_(pas) {
  const m = new Map(),
    cle = (x, y) => Math.floor(x / pas) * 100003 + Math.floor(y / pas);
  return {
    met(x0, y0, x1, y1, v) {
      for (let x = Math.floor(x0 / pas); x <= Math.floor(x1 / pas); x++) for (let y = Math.floor(y0 / pas); y <= Math.floor(y1 / pas); y++) { const k = x * 100003 + y, l = m.get(k); l ? l.push(v) : m.set(k, [v]); } // prettier-ignore
    },
    en: (x, y) => m.get(cle(x, y)) || [],
  };
}
async function mesure(cle) {
  const d = ouvre(await decompresse(new Response(readFileSync(join(source, cle, 'd.bin'))))),
    M = d.entete,
    [X0, Y0] = cle.split('_').map(v => v * 2000);
  routes(M, d.tab);
  const A = case_(12),
    S = case_(3),
    R = M.routes || [];
  R.forEach((r, i) => {
    if (r.n >= 5 || r.niv < 0) return; // chemins et tunnels : pas une rue
    for (let k = 0; k + 5 < r.p.length; k += 3) {
      const q = r.p.slice(k, k + 6),
        h = r.l / 2 + 1;
      A.met(Math.min(q[0], q[3]) - h, Math.min(q[1], q[4]) - h, Math.max(q[0], q[3]) + h, Math.max(q[1], q[4]) + h, [i, ...q]);
    }
  });
  const lis = q => {
    const P = new Float32Array(q.tab.pos.length);
    for (let i = 0; i < P.length; i += 3) {
      P[i] = q.o[0] + (q.e[0] * q.tab.pos[i]) / 65535;
      P[i + 1] = -(q.o[2] + (q.e[2] * q.tab.pos[i + 2]) / 65535);
      P[i + 2] = q.o[1] + (q.e[1] * q.tab.pos[i + 1]) / 65535;
    }
    return P;
  };
  const murs = [];
  for (const c of M.couches || []) {
    if (c.nom === 'chaussee')
      for (const q of couche(c, d.tab)) {
        const P = lis(q);
        for (let k = 0; k < P.length; k += 9) {
          if (q.tab.sty && q.tab.sty[k / 3] >= 192) continue; // sol de parking
          const t = P.subarray(k, k + 9);
          S.met(Math.min(t[0], t[3], t[6]), Math.min(t[1], t[4], t[7]), Math.max(t[0], t[3], t[6]), Math.max(t[1], t[4], t[7]), t);
        }
      }
    if (c.nom === 'murs')
      for (const q of couche(c, d.tab)) {
        const P = lis(q);
        let k = 0;
        for (const [num, nt] of q.cases) {
          if (!(num < 48 && num % 3 === 2)) for (let i = k; i < k + nt; i++) murs.push([P.subarray(i * 9, i * 9 + 9), q.tab.sty ? q.tab.sty[i * 3] & 31 : 0]);
          k += nt;
        }
      }
  }
  const enrobe = (x, y, z) => {
    for (const t of S.en(x, y)) {
      const a = (t[3] - t[0]) * (y - t[1]) - (t[4] - t[1]) * (x - t[0]),
        b = (t[6] - t[3]) * (y - t[4]) - (t[7] - t[4]) * (x - t[3]),
        c = (t[0] - t[6]) * (y - t[7]) - (t[1] - t[7]) * (x - t[6]),
        s = a + b + c;
      if (!s || !((a >= 0 && b >= 0 && c >= 0) || (a <= 0 && b <= 0 && c <= 0))) continue;
      const h = (b * t[2] + c * t[5] + a * t[8]) / s;
      if (Math.abs(z - h) < 4) return h;
    }
    return null;
  };
  const O = M.occ && d.tab(M.occ.d),
    occupe = (x, y) => !!O && x >= 0 && y >= 0 && x < 2000 && y < 2000 && !!((O[Math.floor(2000 - y) * 250 + (Math.floor(x) >> 3)] >> (7 - (Math.floor(x) & 7))) & 1);
  const pts = [];
  for (const [t, sorte] of murs) {
    const bas = Math.min(t[2], t[5], t[8]);
    const L = Math.max(Math.hypot(t[3] - t[0], t[4] - t[1]), Math.hypot(t[6] - t[3], t[7] - t[4]), Math.hypot(t[0] - t[6], t[1] - t[7])),
      n = Math.min(60, Math.max(1, Math.ceil(L / 0.3)));
    if (!A.en(t[0], t[1]).length && !A.en(t[3], t[4]).length && !A.en(t[6], t[7]).length) continue;
    for (let i = 0; i <= n; i++)
      for (let j = 0; i + j <= n; j++) {
        const u = i / n,
          v = j / n,
          w = 1 - u - v,
          x = t[0] * w + t[3] * u + t[6] * v,
          y = t[1] * w + t[4] * u + t[7] * v,
          z = t[2] * w + t[5] * u + t[8] * v,
          pres = A.en(x, y);
        if (!pres.length) continue;
        let r = null;
        for (const [k, x0, y0, z0, x1, y1, z1] of pres) {
          const dx = x1 - x0,
            dy = y1 - y0,
            s = Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy || 1e-9))),
            e = Math.hypot(x - x0 - s * dx, y - y0 - s * dy);
          if ((!r || e < r.e) && s > 0 && s < 1 && Math.abs(z0 + s * (z1 - z0) - z) < 4) r = { e, k };
        }
        if (!r) continue;
        const l = R[r.k].l,
          passage = l < 4.5 ? 1 : l / 4 + 1;
        if (r.e > passage) continue;
        const h = enrobe(x, y, z);
        if (h === null || z > h + HAUT || bas < h + 0.3) continue;
        pts.push({ x, y, h: z - h, e: r.e, l, k: r.k, sorte: SORTES[sorte] || 'mur percé ou plein', dur: occupe(x, y) });
      }
  }
  const G = case_(3),
    vu = new Uint8Array(pts.length),
    lieux = [];
  pts.forEach((p, i) => G.met(p.x - 3, p.y - 3, p.x + 3, p.y + 3, i));
  for (let i = 0; i < pts.length; i++) {
    if (vu[i]) continue;
    const pile = [i],
      L = [];
    vu[i] = 1;
    while (pile.length) {
      const a = pts[pile.pop()];
      L.push(a);
      for (const j of G.en(a.x, a.y)) if (!vu[j] && Math.hypot(pts[j].x - a.x, pts[j].y - a.y) < 3) (vu[j] = 1), pile.push(j);
    }
    const b = L.reduce((m, p) => (p.h < m.h ? p : m)),
      N = {};
    for (const p of L) N[p.sorte] = (N[p.sorte] || 0) + 1;
    lieux.push({ x: Math.round(X0 + b.x), y: Math.round(Y0 + b.y), bas: +b.h.toFixed(2), axe: +Math.min(...L.map(p => p.e)).toFixed(2), rue: +b.l.toFixed(1), nom: R[b.k].nom || '', sorte: Object.entries(N).sort((p, q) => q[1] - p[1])[0][0], heurte: L.some(p => p.dur) });
  }
  return lieux;
}

const T = {},
  tous = [];
for (const cle of choix.length ? choix : readdirSync(source).filter(n => /^\d+_\d+$/.test(n))) {
  const L = await mesure(cle);
  tous.push(...L);
  for (const l of L) T[l.sorte] = (T[l.sorte] || 0) + 1;
  console.log(cle, L.length, 'lieux,', L.filter(l => l.rue < 4.5).length, 'en ruelle,', L.filter(l => l.heurte).length, 'heurtés');
  if (liste) for (const l of L) console.log('   ', JSON.stringify(l));
}
console.log('en tout', tous.length, 'lieux,', tous.filter(l => l.rue < 4.5).length, 'en ruelle,', tous.filter(l => l.heurte).length, 'heurtés ;', JSON.stringify(T));
