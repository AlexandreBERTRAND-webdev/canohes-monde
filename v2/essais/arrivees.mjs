// Cherche les plus beaux points d'arrivée autour d'un lieu : node v2/essais/arrivees.mjs <dossier des blocs> <demandes.json> <sortie.json>
// demandes : [{ cle, x, y, r, but: 'village' | 'eau' | 'cible', cx?, cy?, h? }]. Pour chaque point de route (tous les 6 m, dans le sens de circulation), on lance des rayons
// depuis la caméra : maisons à bonne distance, eau visible, ou cible en vue ; on écarte ce qui est sous les arbres, face à un mur ou dos à un mur.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { decompresse, ouvre, routes } from '../jeu/src/noyau/decode.js';
const [dos, demandes, sortie] = process.argv.slice(2),
  C = 2000,
  blocs = new Map();
async function bloc(ix, iy) {
  const c = ix + '_' + iy;
  if (blocs.has(c)) return blocs.get(c);
  let B = null;
  if (existsSync(`${dos}/${c}/d.bin`)) {
    const { entete: e, tab } = ouvre(await decompresse(new Response(readFileSync(`${dos}/${c}/d.bin`))));
    routes(e, tab);
    const A = e.arbres || {},
      cases = new Map();
    if (A.n) {
      const [ax, ay, ah, al] = ['x', 'y', 'h', 'l'].map(k => tab(A[k]));
      for (let i = 0; i < A.n; i++) {
        const k = ((ax[i] / 32) | 0) * 1000 + ((ay[i] / 32) | 0);
        const v = [ax[i] / 8, ay[i] / 8, ah[i] / 5, al[i] / 10];
        (cases.get(k) || cases.set(k, []).get(k)).push(v);
      }
    }
    B = { x0: ix * C, y0: iy * C, T: e.ter, H: tab(e.ter.h), N: tab(e.sol.d), ns: e.sol.n, O: tab(e.occ.d), no: e.occ.n, cases, routes: e.routes };
  }
  blocs.set(c, B);
  return B;
}
const en = (x, y) => blocs.get(Math.floor(x / C) + '_' + Math.floor(y / C));
function sol(x, y) {
  const b = en(x, y);
  if (!b) return -99;
  const { T, H } = b, n = T.n, i = Math.min(n - 2, ((x - b.x0) / T.pas) | 0), j = Math.min(n - 2, ((y - b.y0) / T.pas) | 0), u = (x - b.x0) / T.pas - i, v = (y - b.y0) / T.pas - j, k = j * n + i;
  return T.z0 + T.dz * ((H[k] * (1 - u) + H[k + 1] * u) * (1 - v) + (H[k + n] * (1 - u) + H[k + n + 1] * u) * v);
}
function plein(x, y) {
  const b = en(x, y);
  if (!b) return false;
  const q = (x - b.x0) | 0, r = (b.no - (y - b.y0)) | 0;
  return q >= 0 && r >= 0 && q < b.no && r < b.no && ((b.O[r * (b.no >> 3) + (q >> 3)] >> (7 - (q & 7))) & 1) === 1;
}
function nature(x, y) {
  const b = en(x, y);
  return b ? b.N[Math.min(b.ns - 1, Math.max(0, ((C - (y - b.y0)) / 2) | 0)) * b.ns + Math.min(b.ns - 1, ((x - b.x0) / 2) | 0)] : 0;
}
function arbre(x, y, z) {
  const b = en(x, y);
  if (!b) return false;
  const X = x - b.x0, Y = y - b.y0, ci = (X / 4) | 0, cj = (Y / 4) | 0;
  for (let a = -1; a <= 1; a++) for (let c = -1; c <= 1; c++) for (const t of b.cases.get((ci + a) * 1000 + cj + c) || []) if (Math.hypot(t[0] - X, t[1] - Y) < t[3] * 0.45 && z > sol(x, y) + t[2] * 0.25 && z < sol(x, y) + t[2]) return true;
  return false;
}
/** Un rayon à plat depuis la caméra : ce qu'il rencontre et à quelle distance ; mètres d'eau vus en route. */
function rayon(x, y, z, a, fin) {
  let eau = 0, pente = -9;
  const c = Math.cos(a), s = Math.sin(a);
  for (let d = 3; d < fin; d += d < 60 ? 1.5 : 4) {
    const X = x + c * d, Y = y + s * d, g = sol(X, Y), p = (g - z) / d;
    if (p > 0.35) return ['relief', d, eau];
    if (plein(X, Y) && g + 5 > z) return ['maison', d, eau];
    if (d > 9 && arbre(X, Y, z)) return ['arbre', d, eau];
    if (p >= pente - 0.004 && (nature(X, Y) === 13 || g < -0.15)) eau += d < 60 ? 1.5 : 4;
    pente = Math.max(pente, p);
  }
  return ['rien', fin, eau];
}
const res = [];
for (const q of JSON.parse(readFileSync(demandes, 'utf8'))) {
  const R = q.r + 420;
  for (let i = Math.floor((q.x - R) / C); i <= Math.floor((q.x + R) / C); i++) for (let j = Math.floor((q.y - R) / C); j <= Math.floor((q.y + R) / C); j++) await bloc(i, j);
  const L = [];
  for (const b of blocs.values()) {
    if (!b) continue;
    for (const r of b.routes) {
      if (r.niv !== 0 || r.n > (q.piste || 3) || r.l < 3) continue;
      const p = r.p;
      let S = 0, prochain = 9, total = 0;
      for (let i = 0; i < p.length - 3; i += 3) total += Math.hypot(p[i + 3] - p[i], p[i + 4] - p[i + 1]);
      for (let i = 0; i < p.length - 3; i += 3) {
        const dx = p[i + 3] - p[i], dy = p[i + 4] - p[i + 1], l = Math.hypot(dx, dy);
        for (; prochain < S + l && prochain < total - 6; prochain += 6) {
          const u = (prochain - S) / l, x = b.x0 + p[i] + dx * u, y = b.y0 + p[i + 1] + dy * u, zr = p[i + 2] + (p[i + 5] - p[i + 2]) * u, loin = Math.hypot(x - q.x, y - q.y);
          if (loin > q.r) continue;
          for (const sens of r.s ? [Math.sign(r.s)] : [1, -1]) {
            const cap = Math.atan2(dy, dx) + (sens < 0 ? Math.PI : 0), z = zr + 2.6, ax = x - Math.cos(cap) * 8, ay = y - Math.sin(cap) * 8;
            let derriere = 0;
            for (let d = 2; d < 10; d++) if (plein(x - Math.cos(cap) * d, y - Math.sin(cap) * d) || arbre(x - Math.cos(cap) * d, y - Math.sin(cap) * d, zr + 3)) derriere++;
            let note = -loin / (q.r * 0.6) * (q.poids || 8) - derriere * 5, eau = 0, bien = 0, pres = 0, bois = 0;
            for (let k = -20; k <= 20; k++) {
              const [quoi, d, e] = rayon(ax, ay, z, cap + (k * Math.PI) / 90, q.but === 'eau' ? 400 : 160);
              eau += Math.min(e, 160);
              if (quoi === 'maison') d < 15 ? pres++ : bien++;
              if (quoi === 'arbre' && d < 28) bois++;
              if (quoi === 'relief' && d < 30) bois++;
            }
            if (q.but === 'village') note += bien * 1.6 - pres * 0.9 - bois * 0.8;
            else if (q.but === 'eau') note += eau / 60 + bien * 0.15 - pres - bois;
            else {
              const D = Math.hypot(q.cx - x, q.cy - y), a = Math.atan2(q.cy - y, q.cx - x), ecart = Math.abs(Math.atan2(Math.sin(a - cap), Math.cos(a - cap))), zc = sol(q.cx, q.cy) + (q.h || 8);
              if (ecart > 0.42) continue;
              let vue = 1;
              for (let d = 4; d < D - 25; d += D > 600 ? 8 : 2) { const X = ax + Math.cos(a) * d, Y = ay + Math.sin(a) * d, h = z + ((zc - z) * d) / D; if (sol(X, Y) > h || (plein(X, Y) && sol(X, Y) + 7 > h) || (d < 300 && arbre(X, Y, h))) { vue = 0; break; } }
              note += (vue ? 60 : 0) - ecart * 25 - bois * 0.7 - pres;
            }
            L.push({ note: +note.toFixed(1), x: +x.toFixed(1), y: +y.toFixed(1), cap: +Math.atan2(Math.sin(cap), Math.cos(cap)).toFixed(3), loin: Math.round(loin), rue: r.nom || r.num || '', eau: Math.round(eau), bien, pres, bois, derriere });
          }
        }
        S += l;
      }
    }
  }
  L.sort((a, b) => b.note - a.note);
  const garde = [];
  for (const l of L) if (garde.length < (q.n || 3) && garde.every(g => Math.hypot(g.x - l.x, g.y - l.y) > (q.ecart || 25))) garde.push(l);
  garde.forEach((g, k) => res.push({ nom: `${q.cle} ${k + 1}`, genre: 'point', ...g }));
  console.log(q.cle, garde.map(g => `${g.note} ${g.rue} a ${g.loin} m, eau ${g.eau}, maisons ${g.bien}, bois ${g.bois}`).join(' ; '));
}
writeFileSync(sortie, JSON.stringify(res));
