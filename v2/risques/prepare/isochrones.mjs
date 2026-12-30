// Habitants par noeud du réseau, et zones à 10, 15 et 20 minutes de route d'un centre de secours (CDC-51), calculés d'avance.
//   node isochrones.mjs <reseau.bin> <donnees>
// Lit secours.json et routes.bin ; écrit population.bin et isochrones.bin (lus par src/preparees.js).
// Temps de route théorique d'un véhicule léger, route libre : ni traitement de l'appel, ni mobilisation, ni embouteillage. Le délai complet se calcule dans l'outil.
import { readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { prepareReseau } from '../../jeu/src/conduite/reseau_prepare.js';
import { gunzip, ouvre } from '../src/calcul/grille.js';
import { temps, creeProche, principal } from '../src/calcul/reseau.js';
import { completeReseau, signature } from '../src/preparees.js';

const ICI = dirname(fileURLToPath(import.meta.url)), [fReseau, S] = process.argv.slice(2), SEUILS = [10, 15, 20], PAS = 100, LOIN = 3; // cases de 100 m ; au plus 300 m de la route
const index = JSON.parse(readFileSync(join(S, 'index.json'))), R = prepareReseau(await gunzip(readFileSync(fReseau))), Q = await completeReseau(R, readFileSync(join(S, 'routes.bin')));

// ── conteneur (même format que prepare/paquet.py) ──
function ecrit(nom, e, tabs) {
  const blob = []; let dec = 0;
  for (const [k, a] of Object.entries(tabs)) { const q = Buffer.from(a.buffer, a.byteOffset, a.byteLength), v = (4 - (q.length % 4)) % 4; e[k] = [dec, a.length, { 1: 'u8', 2: 'u16' }[a.BYTES_PER_ELEMENT]]; blob.push(q, Buffer.alloc(v)); dec += q.length + v; }
  let j = Buffer.from(JSON.stringify(e)); j = Buffer.concat([j, Buffer.alloc((4 - (j.length % 4)) % 4, 32)]); const l = Buffer.alloc(4); l.writeUInt32LE(j.length);
  const f = gzipSync(Buffer.concat([l, j, ...blob]), { level: 9 }); writeFileSync(join(S, nom), f); console.log(`${nom} : ${(f.length / 1e3).toFixed(0)} ko`);
}
const plans = (nom, V) => Object.fromEntries([0, 1, 2].map(p => [nom + p, Uint8Array.from(V, v => ((v < 0 ? -2 * v - 1 : 2 * v) >> (8 * p)) & 255)])), ecarts = V => Array.from(V, (v, i) => v - (i ? V[i - 1] : 0));

// ── habitants des bâtiments (carreaux de grille.py), rattachés au noeud le plus proche ──
const proche = creeProche(R), H = new Map(), loin = {}, bat = []; let total = 0;
for (const nom of index.carreaux) {
  const c = await ouvre(readFileSync(join(S, nom + '.bin'))), bx = c.tab('bx'); if (!bx) continue;
  const by = c.tab('by'), bp = c.tab('bp'), bc = c.tab('bc');
  for (let i = 0; i < bx.length; i++) {
    if (!bp[i]) continue;
    const x = c.e.x0 + bx[i] / 8, y = c.e.y0 + by[i] / 8, h = bp[i], n = proche(x, y); total += h; bat.push(x, y, h, n);
    if (n < 0) loin[bc[i]] = (loin[bc[i]] || 0) + h; else { const k = n * 256 + bc[i]; H.set(k, (H.get(k) || 0) + h); }
  }
}
const K = [...H.keys()].sort((a, b) => a - b), horsRoute = Object.values(loin).reduce((s, v) => s + v, 0);
ecrit('population.bin', { nn: R.nn, ne: R.ne, signature: signature(R), total: Math.round(total / 20), loin: Object.fromEntries(Object.entries(loin).map(([c, v]) => [c, Math.round(v / 2) / 10])), statut: 'estimé', source: 'Insee, Filosofi 2021 au carreau de 200 m, réparti par logement et recalé sur la population de la commune (Licence Ouverte 2.0)' },
  { ...plans('n', ecarts(K.map(k => Math.floor(k / 256)))), c: Uint8Array.from(K, k => k % 256), ...plans('h', K.map(k => H.get(k))) });
console.log(`habitants : ${Math.round(total / 20)}, sur ${new Set(K.map(k => Math.floor(k / 256))).size} noeuds ; à plus de 600 m d'une route : ${Math.round(horsRoute / 20)}`);

// ── temps de route depuis le centre le plus proche ──
const C = JSON.parse(readFileSync(join(S, 'secours.json'))).centres, autoroute = new Uint8Array(R.nn); for (let e = 0; e < R.ne; e++) if (R.nat[e] === 2 || R.nat[e] === 3) autoroute[R.A[e]] = autoroute[R.B[e]] = 1;
const bon = principal(R), departs = C.map(c => { let n = -1, d = 400; for (let i = 0; i < R.nn; i++) { if (!bon[i] || autoroute[i]) continue; const q = Math.hypot(R.X[i] - c.x, R.Y[i] - c.y); if (q < d) { d = q; n = i; } } if (n < 0) throw new Error(`${c.nom} : pas de rue à moins de 400 m`); return n; }), t = temps(Q, departs, null, { facteur: Q.facteur, max: 3600 });
let auNoeud = SEUILS.map(() => 0), moyenne = 0, vus = 0;
for (let i = 0; i < bat.length; i += 4) { const v = bat[i + 3] < 0 ? Infinity : t[bat[i + 3]] / 60; if (v < Infinity) { moyenne += v * bat[i + 2]; vus += bat[i + 2]; } SEUILS.forEach((s, k) => { if (v <= s) auNoeud[k] += bat[i + 2]; }); }

// ── grille de 100 m : chaque case prend le temps de la route la plus proche, hors autoroutes et bretelles ──
const x0 = index.x0, y0 = index.y0, nx = Math.max(...index.carreaux.map(c => +c.split('_')[0] + 1)) * ((index.n * index.pas) / PAS), ny = Math.max(...index.carreaux.map(c => +c.split('_')[1] + 1)) * ((index.n * index.pas) / PAS), g = new Float32Array(nx * ny).fill(-1);
for (let e = 0; e < R.ne; e++) {
  if (R.nat[e] === 2 || R.nat[e] === 3) continue;
  const a = t[R.A[e]], b = t[R.B[e]], d = Q.secondes[e]; let l = 0;
  for (let i = R.D[e]; i < R.D[e + 1] - 1; i++) {
    const dx = R.PX[i + 1] - R.PX[i], dy = R.PY[i + 1] - R.PY[i], L = Math.hypot(dx, dy), n = Math.max(1, Math.ceil(L / 25));
    for (let s = 0; s <= n; s++) {
      const u = Math.floor((R.PX[i] + (dx * s) / n - x0) / PAS), v = Math.floor((R.PY[i] + (dy * s) / n - y0) / PAS), f = Math.min(1, (l + (L * s) / n) / R.L[e]);
      if (u < 0 || v < 0 || u >= nx || v >= ny) continue;
      const q = Math.min(R.sens[e] >= 1 ? a + f * d : Infinity, R.sens[e] <= 1 ? b + (1 - f) * d : Infinity), k = v * nx + u; if (g[k] < 0 || q < g[k]) g[k] = q;
    }
    l += L;
  }
}
// dans le département seulement : remplissage pair-impair, ligne par ligne
const dedans = new Uint8Array(nx * ny), geo = JSON.parse(readFileSync(join(ICI, '../../../dept/departement66.geojson'))).geometry, anneaux = (geo.type === 'Polygon' ? [geo.coordinates] : geo.coordinates).flat();
for (let j = 0; j < ny; j++) {
  const y = y0 + (j + 0.5) * PAS, X = [];
  for (const A of anneaux) for (let i = 0; i < A.length - 1; i++) { const [xa, ya] = A[i], [xb, yb] = A[i + 1]; if (ya > y !== yb > y) X.push(xa + ((y - ya) / (yb - ya)) * (xb - xa)); }
  X.sort((a, b) => a - b); for (let q = 0; q < X.length; q += 2) for (let i = Math.max(0, Math.ceil((X[q] - x0) / PAS - 0.5)); i < nx && x0 + (i + 0.5) * PAS < X[q + 1]; i++) dedans[j * nx + i] = 1;
}
const M = new Uint8Array(nx * ny).fill(255), max = SEUILS.at(-1), voisins = [];
for (let b = -LOIN; b <= LOIN; b++) for (let a = -LOIN; a <= LOIN; a++) if (Math.hypot(a, b) <= LOIN) voisins.push([a, b, Math.hypot(a, b)]);
voisins.sort((p, q) => p[2] - q[2]);
for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
  if (!dedans[j * nx + i]) continue;
  let v = Infinity, d = Infinity;
  for (const [a, b, r] of voisins) { if (r > d) break; const u = i + a, w = j + b; if (u < 0 || w < 0 || u >= nx || w >= ny || g[w * nx + u] < 0) continue; d = r; v = Math.min(v, g[w * nx + u]); }
  if (v <= max * 60) M[j * nx + i] = Math.ceil(v / 15); // quarts de minute, arrondi vers le haut
}
const surface = SEUILS.map(() => 0); for (let i = 0; i < bat.length; i += 4) { const v = M[Math.floor((bat[i + 1] - y0) / PAS) * nx + Math.floor((bat[i] - x0) / PAS)]; SEUILS.forEach((s, k) => { if (v <= s * 4) surface[k] += bat[i + 2]; }); }

// ── contours : bord des cases, puis simplification ──
function contours(s) {
  const D = (i, j) => i >= 0 && j >= 0 && i < nx && j < ny && M[j * nx + i] <= s * 4, sort = new Map(), w = nx + 1, pose = (a, b) => { const L = sort.get(a); if (L) L.push(b); else sort.set(a, [b]); };
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { if (!D(i, j)) continue; const a = j * w + i; if (!D(i, j - 1)) pose(a, a + 1); if (!D(i + 1, j)) pose(a + 1, a + 1 + w); if (!D(i, j + 1)) pose(a + w + 1, a + w); if (!D(i - 1, j)) pose(a + w, a); }
  const anneaux = [];
  for (const [d] of sort) while (sort.get(d)?.length) { const P = [d]; let n = sort.get(d).pop(); while (n !== d) { P.push(n); n = sort.get(n).pop(); } anneaux.push(P.map(k => [k % w, Math.floor(k / w)])); }
  const aire = P => { let a = 0; for (let i = 0; i < P.length; i++) { const [x, y] = P[i], [u, v] = P[(i + 1) % P.length]; a += x * v - u * y; } return Math.abs(a / 2); };
  const serre = P => { if (P.length < 3) return P; const [a, b] = [P[0], P.at(-1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]); let m = 0, k = 0; for (let i = 1; i < P.length - 1; i++) { const d = l ? Math.abs((P[i][0] - a[0]) * (b[1] - a[1]) - (P[i][1] - a[1]) * (b[0] - a[0])) / l : Math.hypot(P[i][0] - a[0], P[i][1] - a[1]); if (d > m) { m = d; k = i; } } return m <= 0.75 ? [a, b] : [...serre(P.slice(0, k + 1)).slice(0, -1), ...serre(P.slice(k))]; };
  return anneaux.filter(P => aire(P) >= 4).map(P => serre([...P, P[0]]).slice(0, -1)).filter(P => P.length > 2);
}
const tabs = { min: M }, part = n => Math.round((n / total) * 1000) / 10;
for (const s of SEUILS) { const L = contours(s); tabs['n' + s] = Uint16Array.from(L, P => P.length); Object.assign(tabs, plans('x' + s, L.flatMap(P => ecarts(P.map(p => p[0])))), plans('y' + s, L.flatMap(P => ecarts(P.map(p => p[1]))))); console.log(`${s} min : ${L.length} contours, ${L.reduce((a, P) => a + P.length, 0)} points, ${(M.reduce((a, v) => a + (v <= s * 4), 0) * PAS * PAS / 1e6).toFixed(0)} km²`); }
const population = Object.fromEntries(SEUILS.map((s, k) => [s, part(surface[k])]));
ecrit('isochrones.bin', { x0, y0, pas: PAS, nx, ny, seuils: SEUILS, population, noeuds: departs, // rue de chaque centre, dans l'ordre de secours.json
  moyenne: Math.round((moyenne / vus) * 10) / 10, statut: 'estimé', marge: '± 20 %', source: 'Réseau et vitesses moyennes de la BD TOPO (IGN), centres du SDIS 66, calcul du projet',
  texte: "Temps de route théorique d'un véhicule léger, sans traitement de l'appel, ni mobilisation, ni embouteillage.", repere: 'Le SDIS 66 annonce plus de 95 % de la population à 15 minutes de route ou moins.' }, tabs);
console.log('part des habitants dans la zone :', SEUILS.map(s => `${s} min ${population[s]} %`).join(', '), '; par le noeud le plus proche :', auNoeud.map(part).join(', '), '; trajet moyen', (moyenne / vus).toFixed(1), 'min');
console.log(population[15] >= 93 ? 'Tout est bon' : 'RATÉ : moins de 93 % à 15 minutes');
process.exit(population[15] >= 93 ? 0 : 1);
