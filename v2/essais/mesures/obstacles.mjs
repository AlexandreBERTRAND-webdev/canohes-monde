// Compare les cases d'obstacle d'un bloc (ce qui arrête la voiture) à ce qui y est dessiné, dans les deux sens.
// Usage : node v2/essais/mesures/obstacles.mjs <adresse du jeu ou dossier de blocs> <sortie> ix_iy [ix_iy ...]     (MAGASINS=<magasins.json> : relève à part ce qui est à moins de 45 m d'une entrée)
// Sort un <bloc>.json : { cases, invisibles : cases pleines sans rien de dessiné à moins d'un mètre, traverse : { clôture, bâtiment : [mètres en tout, mètres sans obstacle, dont au bord d'une rue] },
//   ou : [[sorte, x, y, taille, lieu]] } en Lambert-93, taille en cases ou en mètres d'affilée, lieu : « parking », « magasin » ou vide.
// Une clôture sans obstacle au bord d'une rue est comptée à part : une case d'un mètre n'a pas le droit de mordre sur la chaussée.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { couche, decompresse, ouvre, routes } from '../../jeu/src/noyau/decode.js';

const [source, sortie, ...choix] = process.argv.slice(2),
  LIGNE = /^http/.test(source),
  N = 2000,
  // objets du décor dessinés en grand : rayon en mètres (1,5 sinon)
  GRANDS = { chateau_eau: 12, tour_solaire: 14, lydia: 50, phare: 5, phare_carre: 5, gare_cable: 12, eolienne: 4, pylone: 6, cheminee: 6, abri_chariots: 3, abribus: 3, ponton: 8, antenne: 4, sanisette: 2.5, terrasse: 2 };
mkdirSync(sortie, { recursive: true });
const fiche = LIGNE && (await (await fetch(new URL('blocs.json', source))).json()),
  M66 = process.env.MAGASINS ? JSON.parse(readFileSync(process.env.MAGASINS)).magasins.filter(m => m.entree) : [];
async function fichier(cle, nom) {
  if (!LIGNE) return existsSync(join(source, cle, nom)) ? new Response(readFileSync(join(source, cle, nom))) : null;
  const r = await fetch(new URL(`${fiche.bases[fiche.blocs[cle]]}${cle}/${nom}`, source));
  return r.ok ? r : null;
}

for (const cle of choix) {
  const [ix, iy] = cle.split('_').map(Number),
    X0 = ix * N,
    Y0 = iy * N,
    d = ouvre(await decompresse(await fichier(cle, 'd.bin'))),
    rn = await fichier(cle, 'n.bin'),
    n = rn ? ouvre(await decompresse(rn)) : null,
    M = d.entete,
    D = M.decor || {};
  routes(M, d.tab);
  const vu = new Uint8Array(N * N), // cases où quelque chose est dessiné (ligne 0 au sud)
    parking = new Uint8Array(N * N),
    rue = new Uint8Array(N * N),
    marque = (G, x, y) => x >= 0 && y >= 0 && x < N && y < N && (G[(y | 0) * N + (x | 0)] = 1),
    triangle = (G, a, b, c) => {
      const l = Math.max(Math.hypot(b[0] - a[0], b[1] - a[1]), Math.hypot(c[0] - a[0], c[1] - a[1]), Math.hypot(c[0] - b[0], c[1] - b[1])),
        k = Math.min(400, Math.max(1, Math.ceil(l / 0.6)));
      for (let i = 0; i <= k; i++) for (let j = 0; i + j <= k; j++) marque(G, a[0] + ((b[0] - a[0]) * i + (c[0] - a[0]) * j) / k, a[1] + ((b[1] - a[1]) * i + (c[1] - a[1]) * j) / k);
    },
    trait = (G, x0, y0, x1, y1) => {
      const k = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 0.4) + 1;
      for (let i = 0; i <= k; i++) marque(G, x0 + ((x1 - x0) * i) / k, y0 + ((y1 - y0) * i) / k);
    },
    rond = (G, x, y, r) => {
      for (let a = -Math.ceil(r); a <= r; a++) for (let b = -Math.ceil(r); b <= r; b++) if (a * a + b * b <= r * r) marque(G, x + a, y + b);
    };
  const pieds = []; // pieds des murs de bâtiment : [x0, y0, x1, y1, z]
  const Hh = d.tab(M.ter.h),
    zsol = (x, y) => {
      const u = Math.max(0, Math.min(399.999, x / 5)), v = Math.max(0, Math.min(399.999, y / 5)), i = u | 0, j = v | 0, f = u - i, g = v - j, z = (a, b) => M.ter.z0 + Hh[b * 401 + a] * M.ter.dz;
      return (z(i, j) * (1 - f) + z(i + 1, j) * f) * (1 - g) + (z(i, j + 1) * (1 - f) + z(i + 1, j + 1) * f) * g;
    };
  for (const [f, C] of [[d, M.couches || []], [n, (n && n.entete.couches) || []]])
    for (const c of C) {
      if (!['murs', 'ouvrage', 'plein', 'details', 'chaussee', 'rail'].includes(c.nom)) continue;
      for (const q of couche(c, f.tab)) {
        const P = q.tab.pos,
          nt = P.length / 9,
          loin = new Uint8Array(nt);
        if (c.nom === 'murs' && q.parLots) {
          let k = 0;
          for (const [num, t] of q.cases) (num < 48 && num % 3 === 2 && loin.fill(1, k, k + t)), (k += t);
        }
        for (let i = 0; i < nt; i++) {
          if (loin[i]) continue;
          const t = [0, 3, 6].map(j => [q.o[0] + (q.e[0] * P[i * 9 + j]) / 65535, -(q.o[2] + (q.e[2] * P[i * 9 + j + 2]) / 65535), q.o[1] + (q.e[1] * P[i * 9 + j + 1]) / 65535]);
          if (c.nom === 'chaussee') {
            triangle(q.tab.sty && q.tab.sty[i * 3] >= 192 ? parking : rue, ...t);
            continue;
          }
          triangle(vu, ...t);
          if (c.nom !== 'murs') continue;
          const bas = Math.min(t[0][2], t[1][2], t[2][2]), haut = Math.max(t[0][2], t[1][2], t[2][2]);
          if (haut - bas < 1.5) continue;
          for (let a = 0; a < 3; a++) {
            const p = t[a], s = t[(a + 1) % 3];
            if (Math.hypot(p[0] - s[0], p[1] - s[1]) > 0.8 && Math.min(p[2], s[2]) < bas + 0.05 && Math.max(p[2], s[2]) < zsol(p[0], p[1]) + 0.6) pieds.push([p[0], p[1], s[0], s[1]]);
          }
        }
      }
    }
  const clot = [];
  if (D.clot) {
    const p = d.tab(D.clot.p);
    for (let i = 0; i < p.length; i += 4) clot.push([p[i], p[i + 1], p[i + 2], p[i + 3]].map(v => v / 30 - 20));
    for (const s of clot) trait(vu, ...s);
  }
  if (D.voitures) {
    const v = d.tab(D.voitures);
    for (let i = 0; i < v.length; i += 5) for (let a = -2; a <= 2; a += 0.5) for (const b of [-0.8, 0, 0.8]) marque(vu, v[i] + Math.cos(v[i + 3]) * a - Math.sin(v[i + 3]) * b, v[i + 1] + Math.sin(v[i + 3]) * a + Math.cos(v[i + 3]) * b);
  }
  for (const [g, r] of Object.entries(D.o || {})) {
    const o = d.tab(r);
    for (let i = 0; i < o.length; i += 5) rond(vu, o[i], o[i + 1], GRANDS[g] || 1.5);
  }
  if (M.arbres && M.arbres.n) {
    const x = d.tab(M.arbres.x), y = d.tab(M.arbres.y);
    for (let i = 0; i < M.arbres.n; i++) marque(vu, x[i] / 8, y[i] / 8);
  }
  for (const p of M.peages || []) {
    const [x, y, ang, large] = p;
    for (let a = -10; a <= 10; a += 0.7) for (let b = -large / 2 - 2; b <= large / 2 + 2; b += 0.7) marque(vu, x + Math.cos(ang) * a - Math.sin(ang) * b, y + Math.sin(ang) * a + Math.cos(ang) * b);
  }
  // cases d'obstacle, ligne 0 au sud
  const O = d.tab(M.occ.d),
    occ = new Uint8Array(N * N);
  let cases = 0;
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if ((O[r * 250 + (c >> 3)] >> (7 - (c & 7))) & 1) (occ[(N - 1 - r) * N + c] = 1), cases++;
  const pres = (G, x, y, r = 1) => {
    for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) { const c = (x | 0) + a, l = (y | 0) + b; if (c >= 0 && l >= 0 && c < N && l < N && G[l * N + c]) return true; }
    return false;
  };
  const mag = M66.map(m => [(m.entree[0] + m.entree[2]) / 2 - X0, (m.entree[1] + m.entree[3]) / 2 - Y0]).filter(([x, y]) => x > -50 && y > -50 && x < N + 50 && y < N + 50),
    lieu = (x, y) => (mag.some(([a, b]) => Math.hypot(a - x, b - y) < 45) ? 'magasin' : pres(parking, x, y, 2) ? 'parking' : '');
  const ou = [];
  let invisibles = 0;
  const fait = new Uint8Array(N * N);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const k = y * N + x;
      if (!occ[k] || fait[k] || pres(vu, x, y)) continue;
      const pile = [k], l = [];
      fait[k] = 1;
      while (pile.length) {
        const q = pile.pop(), a = q % N, b = (q / N) | 0;
        l.push(q);
        for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const c = a + i, e = b + j, z = e * N + c; if (c >= 0 && e >= 0 && c < N && e < N && occ[z] && !fait[z] && !pres(vu, c, e)) (fait[z] = 1), pile.push(z); }
      }
      invisibles += l.length;
      const q = l[l.length >> 1];
      ou.push(['invisible', X0 + (q % N) + 0.5, Y0 + ((q / N) | 0) + 0.5, l.length, lieu(q % N, (q / N) | 0)]);
    }
  // ce qui est dessiné et se traverse
  const traverse = {};
  for (const [sorte, S] of [['clôture', clot], ['bâtiment', pieds]]) {
    const t = (traverse[sorte] = [0, 0, 0]), T = new Uint8Array(N * N);
    for (const [x0, y0, x1, y1] of S) {
      const L = Math.hypot(x1 - x0, y1 - y0), m = Math.max(1, Math.ceil(L / 0.5));
      for (let i = 0; i < m; i++) {
        const x = x0 + ((x1 - x0) * (i + 0.5)) / m, y = y0 + ((y1 - y0) * (i + 0.5)) / m;
        if (x < 2 || y < 2 || x > N - 2 || y > N - 2) continue;
        t[0] += L / m;
        if (pres(occ, x, y)) continue;
        t[1] += L / m;
        if (pres(rue, x, y)) t[2] += L / m;
        else T[(y | 0) * N + (x | 0)] = 1;
      }
    }
    // morceaux d'affilée
    const f = new Uint8Array(N * N);
    for (let k = 0; k < N * N; k++) {
      if (!T[k] || f[k]) continue;
      const pile = [k], l = [];
      f[k] = 1;
      while (pile.length) {
        const q = pile.pop(), a = q % N, b = (q / N) | 0;
        l.push(q);
        for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const z = (b + j) * N + a + i; if (T[z] && !f[z]) (f[z] = 1), pile.push(z); }
      }
      const q = l[l.length >> 1];
      if (l.length > 2) ou.push([`${sorte} sans obstacle`, X0 + (q % N) + 0.5, Y0 + ((q / N) | 0) + 0.5, l.length, lieu(q % N, (q / N) | 0)]);
    }
    traverse[sorte] = t.map(v => Math.round(v));
  }
  writeFileSync(join(sortie, cle + '.json'), JSON.stringify({ bloc: cle, cases, invisibles, traverse, ou }));
  const c = {};
  for (const q of ou) if (q[4]) c[`${q[0]} (${q[4]})`] = (c[`${q[0]} (${q[4]})`] || 0) + q[3];
  console.log(cle, 'cases', cases, 'invisibles', invisibles, JSON.stringify(traverse), JSON.stringify(c));
}
