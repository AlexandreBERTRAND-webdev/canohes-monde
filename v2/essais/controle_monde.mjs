// Contrôle de tout le monde, sans rendu, à partir des d.bin : node v2/essais/controle_monde.mjs <dossier des blocs> <donnees (communes.json)> <rapport.json> [processus]
// Routes : mur en travers, sol qui recouvre, route en l'air, marche, arbre sur la chaussée, eau dessus. Raccords entre blocs : relief et routes. Panneaux d'entrée : bon nom, au bon endroit.
import { fork } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { decompresse, ouvre, routes } from '../jeu/src/noyau/decode.js';
const C = 2000;

async function bloc(dos, c) {
  const b = await decompresse(new Response(readFileSync(join(dos, c, 'd.bin')))),
    { entete: e, tab } = ouvre(b),
    [ix, iy] = c.split('_').map(Number),
    X = ix * C,
    Y = iy * C;
  routes(e, tab);
  const T = e.ter,
    n = T.n,
    H = tab(T.h),
    z = k => T.z0 + T.dz * H[k],
    sol = (x, y) => {
      const fx = Math.min(n - 1.0001, Math.max(0, x / T.pas)), fy = Math.min(n - 1.0001, Math.max(0, y / T.pas)), i = fx | 0, j = fy | 0, u = fx - i, v = fy - j, k = j * n + i;
      return T.z0 + T.dz * ((H[k] * (1 - u) + H[k + 1] * u) * (1 - v) + (H[k + n] * (1 - u) + H[k + n + 1] * u) * v);
    },
    O = tab(e.occ.d), no = e.occ.n,
    plein = (x, y) => { const q = x | 0, r = (no - y) | 0; return q >= 0 && r >= 0 && q < no && r < no && ((O[r * (no >> 3) + (q >> 3)] >> (7 - (q & 7))) & 1) === 1; },
    N = tab(e.sol.d), ns = e.sol.n,
    nature = (x, y) => N[Math.min(ns - 1, Math.max(0, ((C - y) / 2) | 0)) * ns + Math.min(ns - 1, (x / 2) | 0)];
  const bord = { o: [], e: [], s: [], n: [] };
  for (let i = 0; i < n; i++) (bord.o.push(+z(i * n).toFixed(2)), bord.e.push(+z(i * n + n - 1).toFixed(2)), bord.s.push(+z(i).toFixed(2)), bord.n.push(+z((n - 1) * n + i).toFixed(2)));
  // arbres rangés par case de 10 m
  const A = e.arbres || {}, cases = new Map(); let ax, ay, ah, al;
  if (A.n) { ax = tab(A.x); ay = tab(A.y); ah = tab(A.h); al = tab(A.l); for (let i = 0; i < A.n; i++) { const k = ((ax[i] / 80) | 0) * 1000 + ((ay[i] / 80) | 0); (cases.get(k) || cases.set(k, []).get(k)).push(i); } }
  let cap = 0;
  const D = { bloc: c, bord, sorties: [], defauts: [], eb: [], villes: (e.villes || []).map(v => v[0]), rates: e.rates || [], km: 0 },
    note = (genre, r, x, y, v) => D.defauts.push([genre, +(X + x).toFixed(1), +(Y + y).toFixed(1), +(+v).toFixed(2), r.num || r.nom || '', r.n, r.niv, +cap.toFixed(2)]);
  const ponts = e.routes.filter(r => r.niv !== 0 && r.n < 6);
  const surPont = (x, y) => ponts.some(r => { for (let i = 0; i < r.p.length - 3; i += 3) if (Math.abs(r.p[i] - x) < 60 && Math.abs(r.p[i + 1] - y) < 60) { const dx = r.p[i + 3] - r.p[i], dy = r.p[i + 4] - r.p[i + 1], u = Math.max(0, Math.min(1, ((x - r.p[i]) * dx + (y - r.p[i + 1]) * dy) / (dx * dx + dy * dy || 1))); if (Math.hypot(x - r.p[i] - dx * u, y - r.p[i + 1] - dy * u) < r.l / 2 + 1.5) return true; } return false; });
  for (const r of e.routes) {
    if (r.n >= 5) continue;
    const p = r.p;
    for (const k of [0, p.length - 3]) { const x = p[k], y = p[k + 1]; if (Math.min(x, y, C - x, C - y) < 0.03) D.sorties.push([+(X + x).toFixed(2), +(Y + y).toFixed(2), p[k + 2], r.l, r.niv]); }
    let mur = 0, couvre = 0, vide = 0, eau = 0;
    for (let i = 0; i < p.length - 3; i += 3) {
      const dx = p[i + 3] - p[i], dy = p[i + 4] - p[i + 1], dz = p[i + 5] - p[i + 2], L = Math.hypot(dx, dy);
      cap = Math.atan2(dy, dx) + (r.s < 0 ? Math.PI : 0);
      D.km += L / 1000;
      if (L > 0.3 && Math.abs(dz) / L > 0.33) note('pente', r, p[i], p[i + 1], dz / L);
      if (L <= 0.3 && Math.abs(dz) > 0.12) note('marche', r, p[i], p[i + 1], dz);
      const m = Math.max(1, Math.round(L));
      for (let k = 0; k < m; k++) {
        const u = k / m, x = p[i] + dx * u, y = p[i + 1] + dy * u, h = p[i + 2] + dz * u, pas = L / m;
        if (r.niv === 0) {
          const g = sol(x, y);
          mur = plein(x, y) ? mur + pas : 0; if (mur >= 2 && mur - pas < 2 && !surPont(x, y)) note('mur', r, x, y, mur);
          couvre = g > h + 0.12 ? couvre + pas : 0; if (couvre >= 3 && couvre - pas < 3) note('sol dessus', r, x, y, g - h);
          vide = g < h - 1.6 ? vide + pas : 0; if (vide >= 6 && vide - pas < 6 && !surPont(x, y)) note('en l air', r, x, y, h - g);
          eau = nature(x, y) === 13 ? eau + pas : 0; if (eau >= 6 && eau - pas < 6 && !surPont(x, y)) note('eau', r, x, y, h - g);
        }
        if (A.n && k % 2 === 0) { const ci = (x / 10) | 0, cj = (y / 10) | 0; for (let a = -1; a <= 1; a++) for (let b2 = -1; b2 <= 1; b2++) for (const t of cases.get((ci + a) * 1000 + cj + b2) || []) { const tx = ax[t] / 8, ty = ay[t] / 8; if (Math.hypot(tx - x, ty - y) < r.l / 2 - 0.1 && (r.niv === 0 || (r.niv > 0 && sol(tx, ty) + ah[t] / 5 > h))) { if (!D.vus?.has(t)) { (D.vus ||= new Set()).add(t); note(r.niv === 0 ? 'arbre' : 'arbre dans le pont', r, tx, ty, ah[t]); } } } }
      }
    }
  }
  for (const s of e.panneaux?.s || []) for (const q of s[6]) if (q[0] === 'EB10') D.eb.push([+(X + s[0]).toFixed(1), +(Y + s[1]).toFixed(1), q[1]]);
  delete D.vus;
  return D;
}

if (process.env.PART) {
  const [dos, liste] = process.argv.slice(2);
  for (const c of JSON.parse(liste)) { try { process.send(await bloc(dos, c)); } catch (e) { process.send({ bloc: c, erreur: e.message }); } }
  process.disconnect();
} else {
  const [dos, donnees, sortie, np = 3] = process.argv.slice(2),
    tous = readdirSync(dos).filter(c => /^\d+_\d+$/.test(c) && existsSync(join(dos, c, 'd.bin'))),
    B = new Map();
  await Promise.all(Array.from({ length: +np }, (_, k) => new Promise(f => { const w = fork(process.argv[1], [dos, JSON.stringify(tous.filter((_, i) => i % np === k))], { env: { ...process.env, PART: '1' } }); w.on('message', d => B.set(d.bloc, d)); w.on('exit', f); })));
  const D = [], compte = {}, met = (genre, ...v) => { D.push([genre, ...v]); compte[genre] = (compte[genre] || 0) + 1; };
  let km = 0;
  for (const b of B.values()) { if (b.erreur) { met('illisible', b.bloc, b.erreur); continue; } km += b.km; for (const d of b.defauts) met(...d); for (const r of b.rates) met('module raté', b.bloc, r); }
  // raccords : même relief sur le bord commun, routes qui se suivent
  for (const [c, b] of B) {
    if (b.erreur) continue;
    const [i, j] = c.split('_').map(Number);
    for (const [v, a, d, bx, by] of [[B.get(i + 1 + '_' + j), 'e', 'o', i + 1, j], [B.get(i + '_' + (j + 1)), 'n', 's', i, j + 1]]) {
      if (!v || v.erreur) continue;
      let pire = 0, ou = 0, nb = 0;
      b.bord[a].forEach((h, k) => { const q = Math.abs(h - v.bord[d][k]); if (q > 0.25) nb++; if (q > pire) (pire = q), (ou = k); });
      if (pire > 0.25) met('raccord du sol', ...(a === 'e' ? [bx * C, j * C + ou * 5] : [i * C + ou * 5, by * C]), +pire.toFixed(2), nb + ' noeuds', c);
      const loin = s => (a === 'e' ? Math.abs(s[0] - bx * C) < 0.05 : Math.abs(s[1] - by * C) < 0.05);
      for (const [x, y] of [[b, v], [v, b]]) for (const s of x.sorties.filter(loin)) {
        const q = y.sorties.filter(loin).map(t => [Math.hypot(t[0] - s[0], t[1] - s[1]), t]).sort((m, n) => m[0] - n[0])[0];
        if (!q || q[0] > 0.6) met('route coupée au bord', s[0], s[1], q ? +q[0].toFixed(1) : 'rien', c);
        else if (x === b && Math.abs(q[1][2] - s[2]) > 0.05) met('marche au bord', s[0], s[1], +(q[1][2] - s[2]).toFixed(2), c);
      }
    }
  }
  // panneaux d'entrée
  const net = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, ''),
    communes = JSON.parse(readFileSync(join(donnees, 'communes.json'), 'utf8')).map(c => { let x = 0, y = 0; return { nom: c.n, x: c.x, y: c.y, p: c.c.map(a => { x = y = 0; const l = []; for (let k = 0; k < a.length; k += 2) l.push([(x += a[k]), (y += a[k + 1])]); return l; }) }; }),
    dans = (x, y, p) => { let r = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i][1] > y !== p[j][1] > y && x < ((p[j][0] - p[i][0]) * (y - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) r = !r; return r; },
    EB = [...B.values()].flatMap(b => b.eb || []);
  for (const [x, y, nom] of EB) { const c = communes.find(c => c.p.some(p => dans(x, y, p))), m = communes.find(q => net(q.nom) === net(nom)); if (m && c && m !== c && Math.min(...m.p.map(p => Math.min(...p.map(q => Math.hypot(q[0] - x, q[1] - y))))) > 400) met('panneau du mauvais village', x, y, nom, 'dans ' + c.nom); }
  for (const c of communes) if (B.has(Math.floor(c.x / C) + '_' + Math.floor(c.y / C)) && !EB.some(e => net(e[2]) === net(c.nom) && Math.hypot(e[0] - c.x, e[1] - c.y) < 4000)) met('village sans panneau', c.x, c.y, c.nom);
  writeFileSync(sortie, JSON.stringify(D));
  console.log(`${B.size} blocs, ${km.toFixed(0)} km de routes, ${EB.length} panneaux d'entrée`);
  for (const [k, v] of Object.entries(compte).sort((a, b) => b[1] - a[1])) { console.log(`${k} : ${v}`); for (const d of D.filter(d => d[0] === k).sort((a, b) => Math.abs(b[3]) - Math.abs(a[3])).slice(0, 6)) console.log('    ', d.slice(1).join('  ')); }
}
