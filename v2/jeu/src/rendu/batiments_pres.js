// Domaine Bâtiments : ce qui n'existe que tout près du joueur. Fenêtres, portes et volets en vraie géométrie dans des trous percés par le shader,
// tuiles rondes au bord des toits, objets de façade. Deux maillages (deux appels de dessin) se partagent un tampon : les baies et les objets, qui
// portent ombre, et les tuiles, qui n'en portent pas. Chaque case de 25 m, triée par orientation des façades, y loue un morceau quand on approche et
// le rend quand on s'éloigne ; ce qui tourne le dos à la caméra n'est ni construit ni dessiné.
import * as THREE from 'three';
import { Forme, P, BAIES, travee, tuileCanal, objet, cleObjet } from './batiments_formes.js';

const CASE = 25;
// par niveau de qualité : portée des baies et des objets (m), portée des tuiles, sommets réservés, portée de la version fine des baies
const PORTEES = [[22, 0, 30000, 9], [38, 18, 80000, 14], [56, 30, 180000, 22], [75, 45, 280000, 34]];
const FER = [0.1, 0.1, 0.105], NOIR = [0, 0, 0];
// première image et nombre de variantes de chaque type de travée (même liste dans batiments.js)
export const TRAVEES = [[0, 1], [1, 4], [5, 2], [7, 3], [10, 2], [12, 1], [13, 2], [15, 2], [17, 2], [19, 1], [20, 3], [23, 2], [25, 2], [27, 1], [28, 1], [29, 1], [30, 1], [31, 1], [32, 2], [34, 1], [35, 1], [36, 1], [37, 1], [38, 1], [39, 1]];

// ── mêmes tirages que batiments_fs.glsl ──
export function melangeB(a, b) {
  let h = Math.imul(a, 0x9e3779b1) ^ Math.imul(b, 0x85ebca77);
  h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; h = Math.imul(h, 0x297a2d39);
  return (h ^ (h >>> 15)) >>> 0;
}
const ent = (a, b) => Math.trunc(a / b);
function ouverture(type, mel, x, y, n, h, s) {
  const fen = !mel || ent(s, 5) % 5 < 3 ? 1 : 3, grande = (x + ent(s, 17)) % 3 === 0;
  if (type === 20) {
    if (y > 0) { const g = ent(s, 11) % 5; return (mel ? grande : g < 2 || (g === 2 && x === ent(s, 13) % n)) ? 2 : fen; }
    const p = ent(s, 7) % n;
    if (x === p) return mel ? 7 : n > 2 && s % 9 === 0 ? 9 : 6;
    if (n > 1 && x === (p + 1) % n && ent(s, 3) % 10 < (mel ? 5 : 2)) return 8;
    return !mel && n > 3 && s % 2 === 0 && x === (p + 2) % n ? 6 : fen;
  }
  if (type === 23) { if (y > 0) return mel && grande ? 2 : fen; return (x + s) % 3 === 0 || (n < 3 && x === 0) ? (mel ? 4 : 2) : fen; }
  if (!mel || type === 2) return type;
  if (type === 11 || type === 4) return (x + s) % (2 + (ent(s, 7) % 3)) === 0 ? (type === 11 ? 12 : 4) : 11;
  if (type === 5) return h < 0.5 ? 0 : h < 0.8 ? 5 : 11;
  if (type === 18) return h < 0.4 ? 0 : 18;
  return h < 0.22 && n > 2 ? 0 : h < 0.42 ? 5 : type;
}
function imageTravee(type, h, hb) {
  const [v, n] = TRAVEES[type];
  if (type === 1) return h < 0.62 ? v + (hb >= 0.5) : h < 0.86 ? v + 2 : v + 3;
  if (type === 2) return v + (h >= 0.68);
  if (type === 3) return v + (h < 0.55 ? 0 : h < 0.84 ? 1 : 2);
  if (type === 4 || type === 11) return v + (h >= 0.7);
  if (type === 6 || type === 7 || type === 8) return v + (hb >= 0.5);
  if (type === 12) return v + ((hb * 7) % 1 >= 0.5);
  return v + Math.floor(h * n * 0.999);
}

/** Trouve les baies des triangles de façade [t0, t1[ d'une tuile de murs et les range dans les cases du bloc. */
function releveBaies(b, T, t0, t1) {
  const { pos, uv, col, sty, o, e } = T, X = i => b.x0 + o[0] + (e[0] * pos[i * 3]) / 65535, Y = i => b.y0 - o[2] - (e[2] * pos[i * 3 + 2]) / 65535, Z = i => o[1] + (e[1] * pos[i * 3 + 1]) / 65535;
  for (let t = t0; t < t1; t++) {
    const i = t * 3, type = sty[i] & 31;
    if (type < 1 || type > 24) continue;
    const u0 = uv[i * 2] / 64 + 512, v0 = uv[i * 2 + 1] / 64 + 512, bande = Math.floor(u0 / 32), drap = Math.floor(v0 / 8), nb = drap % 32, cadre = drap >= 64;
    const U = k => uv[k * 2] / 64 + 512 - 32 * bande - 2, W = k => uv[k * 2 + 1] / 64 + 512 - 8 * drap - 2;
    const ua = U(i), va = W(i), du1 = U(i + 1) - ua, dv1 = W(i + 1) - va, du2 = U(i + 2) - ua, dv2 = W(i + 2) - va, det = du1 * dv2 - du2 * dv1;
    if (Math.abs(det) < 1e-6) continue;
    const A = [X(i), Y(i), Z(i)], B = [X(i + 1) - A[0], Y(i + 1) - A[1], Z(i + 1) - A[2]], C = [X(i + 2) - A[0], Y(i + 2) - A[1], Z(i + 2) - A[2]];
    // monde = A + du * parU + dv * parV
    const parU = B.map((q, k) => (q * dv2 - C[k] * dv1) / det), parV = B.map((q, k) => (C[k] * du1 - q * du2) / det);
    const larg = Math.hypot(parU[0], parU[1]), haut = parV[2];
    if (larg < 1 || larg > 7 || haut < 1.5 || haut > 6) continue;
    const c = (i + 2) * 3, s = col[c] * 73 + col[c + 1] * 151 + col[c + 2] * 199, hb = (melangeB(s, 77) & 65535) / 65535, mel = bande >= 16;
    const x0 = Math.max(0, Math.floor(Math.min(ua, ua + du1, ua + du2))), x1 = Math.min(nb - 1, Math.floor(Math.max(ua, ua + du1, ua + du2))), y0 = Math.max(0, Math.floor(Math.min(va, va + dv1, va + dv2))), y1 = Math.floor(Math.max(va, va + dv1, va + dv2) - 0.02);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const du = x + 0.5 - ua, dv = y + 0.5 - va, p = (du * dv2 - du2 * dv) / det, q = (du1 * dv - du * dv1) / det;
      if (p < -0.001 || q < -0.001 || p + q > 1.001) continue;                               // le milieu de la travée est dans l'autre triangle
      const g = melangeB(s, x + 64 * y + 4096 * nb), h = (g & 65535) / 65535, choix = ouverture(type, mel, x, y, nb, (g >>> 16) / 65535, s);
      if (!choix) continue;
      const image = imageTravee(choix, h, hb);
      if (!BAIES[image] || !BAIES[image][0]) continue;
      const bas = dv - 0.5, m = [0, 1, 2].map(k => A[k] + du * parU[k] + bas * parV[k]);
      range(b, m[0], m[1], { image, fer: choix === 2 && !(mel && type === 2), cadre, h, x: m[0], y: m[1], z: m[2], tx: parU[0] / larg, ty: parU[1] / larg, sx: larg / 3, sy: haut / 2.9, col: [col[c], col[c + 1], col[c + 2]], menu: bande % 16, mat: sty[i] >> 5 }, 'baies', Math.atan2(-parU[0], parU[1]));
    }
  }
}
/** Range un élément dans sa case et dans le groupe de son orientation : 0 à 3 = est, nord, ouest, sud ; 4 = visible de partout. n : direction vers laquelle il regarde. */
function range(b, x, y, q, liste, n) {
  const k = Math.floor(x / CASE) * 100000 + Math.floor(y / CASE), g = n === null ? 4 : ((Math.round(n / (Math.PI / 2)) % 4) + 4) % 4;
  let c = b.casesBati.get(k);
  if (!c) b.casesBati.set(k, (c = { vues: new Set(), g: [] }));
  if (liste === 'baies') { const cle = q.image + ',' + Math.round(x * 8) + ',' + Math.round(y * 8) + ',' + Math.round(q.z * 4); if (c.vues.has(cle)) return; c.vues.add(cle); }   // milieu posé pile sur la diagonale : compté une fois
  (c.g[g] ||= { baies: [], objets: [], tuiles: [] })[liste].push(q);
}
/** Le groupe g de la case (i, j) peut-il montrer sa face à une caméra en (x, y) ? Marge de quelques mètres pour préparer d'avance ce qui va apparaître. */
function deFace(g, i, j, x, y) {
  if (g === 4) return true;
  const dx = [x - i * CASE, x - (i + 1) * CASE], dy = [y - j * CASE, y - (j + 1) * CASE], [av, co] = g === 0 ? [dx[0], dy] : g === 1 ? [dy[0], dx] : g === 2 ? [-dx[1], dy] : [-dy[1], dx];
  return av + Math.max(Math.abs(co[0]), Math.abs(co[1])) > -7;
}

/** Objets et rangs de tuiles d'un bloc, rangés par case. */
function* rangeObjets(b) {
  const B = b.meta.bati || {}, lis = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Array.isArray(v) ? b.tab(v) : v]));
  if (B.objets) { const o = lis(B.objets); for (let k = 0; k < o.n; k++) { const x = b.x0 + o.x[k] / 32, y = b.y0 + o.y[k] / 32; range(b, x, y, { x, y, z: o.z0 + o.z[k] / 40, cap: (o.c[k] / 65536) * 2 * Math.PI, g: o.g[k], t: o.t[k] / 10, d: o.d[k] }, 'objets', o.g[k] === 6 || o.g[k] === 9 ? null : (o.c[k] / 65536) * 2 * Math.PI); if (k % 3000 === 2999) yield; } }
  if (B.tuiles) { const o = lis(B.tuiles); for (let k = 0; k < o.n; k++) { const c = (o.c[k] / 65536) * 2 * Math.PI, l = o.l[k] / 50, x = b.x0 + o.x[k] / 32, y = b.y0 + o.y[k] / 32;
      range(b, x + (Math.cos(c) * l) / 2, y + (Math.sin(c) * l) / 2, { x, y, z: o.z0 + o.z[k] / 40, c, l, p: (o.p[k] - 128) / 100, k: o.k[k], col: [o.col[k * 3], o.col[k * 3 + 1], o.col[k * 3 + 2]] }, 'tuiles', o.k[k] ? null : c - Math.PI / 2); if (k % 3000 === 2999) yield; } }
}

// ── le tampon commun ──
class Reserve {
  constructor(n, materiau) {
    this.n = n;
    const g = (this.g = new THREE.BufferGeometry()), at = (T, t, nom, norm) => { const a = new THREE.BufferAttribute(new T(n * t), t, norm); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(nom, a); return a.array; };
    this.pos = at(Float32Array, 3, 'position', false); this.nor = at(Int8Array, 4, 'normal', true); this.f = at(Int16Array, 4, 'aF', true); this.i = at(Uint8Array, 4, 'aI', false); this.t = at(Uint8Array, 4, 'aT', true);
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 400);
    this.libres = [[0, n]];
    this.mailles = ['a', 't'].map(genre => {
      const q = genre === 'a' ? g : new THREE.BufferGeometry(); if (q !== g) { for (const [nom, a] of Object.entries(g.attributes)) q.setAttribute(nom, a); q.boundingSphere = g.boundingSphere; }
      const ix = new THREE.BufferAttribute(new Uint32Array(Math.round(n * (genre === 'a' ? 1.6 : 1.1))), 1); ix.setUsage(THREE.DynamicDrawUsage); q.setIndex(ix); q.setDrawRange(0, 0);
      const m = new THREE.Mesh(q, materiau); m.name = 'bati_pres_' + genre; m.frustumCulled = false; m.matrixAutoUpdate = false; return m;
    });
  }
  loue(n) { for (const L of this.libres) if (L[1] - L[0] >= n) { const d = L[0]; L[0] += n; if (L[0] === L[1]) this.libres.splice(this.libres.indexOf(L), 1); return d; } return -1; }
  rend(d, n) {
    const L = this.libres; L.push([d, d + n]); L.sort((a, b) => a[0] - b[0]);
    for (let k = L.length - 1; k > 0; k--) if (L[k - 1][1] === L[k][0]) { L[k - 1][1] = L[k][1]; L.splice(k, 1); }
  }
  envoie(d, n) { for (const a of Object.values(this.g.attributes)) { a.addUpdateRange(d * a.itemSize, n * a.itemSize); a.needsUpdate = true; } }
}

const formes = new Map(), forme = (cle, f) => { let F = formes.get(cle); if (!F) { if (formes.size > 900) formes.clear(); formes.set(cle, (F = f())); } return F; };

/** Morceau en cours : formes posées, avec leur repère. */
class Chantier {
  constructor(ox, oy, oz) { this.o = [ox, oy, oz]; this.L = []; this.n = 0; this.ni = 0; }
  /** Pose F : origine (x, y, z) Lambert, axe du mur (tx, ty), échelles. */
  pose(F, q) { if (F.nb) { this.L.push([F, q]); this.n += F.nb; this.ni += F.i.length; } }
  /** Écrit tout dans la réserve à partir du sommet d. Renvoie les indices. */
  ecris(R, d) {
    const I = new Uint32Array(this.ni); let v = d, j = 0;
    for (const [F, q] of this.L) {
      const { tx, ty, sx = 1, sy = 1, sz = 1 } = q, ox = q.x - this.o[0], oz = -(q.y - this.o[1]), oy = q.z - this.o[2], h = Math.round((q.h || 0) * 32767), col = q.col || NOIR;
      for (let k = 0; k < F.nb; k++, v++) {
        const x = F.p[k * 3] * sx, y = F.p[k * 3 + 1] * sy, z = F.p[k * 3 + 2] * sz, nx = F.n[k * 3], ny = F.n[k * 3 + 1], nz = F.n[k * 3 + 2], a = v * 3, c = v * 4;
        // t = (tx, 0, -ty) le long du mur, n = (ty, 0, tx) vers dehors
        R.pos[a] = ox + tx * x + ty * z; R.pos[a + 1] = oy + y; R.pos[a + 2] = oz - ty * x + tx * z;
        R.nor[c] = 127 * (tx * nx + ty * nz); R.nor[c + 1] = 127 * ny; R.nor[c + 2] = 127 * (-ty * nx + tx * nz);
        for (let m = 0; m < 3; m++) R.f[c + m] = Math.max(-32767, Math.min(32767, F.f[k * 3 + m] * 4095.875));
        R.f[c + 3] = h;
        const s = F.s[k], r = F.c[k * 4]; R.i[c] = q.image || 0; R.i[c + 1] = s + (q.fer && s < 2 ? 16 : 0); R.i[c + 2] = q.menu || 0; R.i[c + 3] = q.mat || 0;
        if (r >= 0) { R.t[c] = r * 255; R.t[c + 1] = F.c[k * 4 + 1] * 255; R.t[c + 2] = F.c[k * 4 + 2] * 255; } else if (s === P.FER) { R.t[c] = FER[0] * 255; R.t[c + 1] = FER[1] * 255; R.t[c + 2] = FER[2] * 255; } else { R.t[c] = col[0]; R.t[c + 1] = col[1]; R.t[c + 2] = col[2]; }
        R.t[c + 3] = Math.max(0, Math.min(1, F.c[k * 4 + 3])) * 255;
      }
      for (let k = 0; k < F.i.length; k++) I[j++] = F.i[k] + v - F.nb;
    }
    return I;
  }
}
function poseBaies(C, c, fin) {
  for (const q of c.baies) C.pose(forme(q.image + (q.cadre ? 100 : 0) + (q.fer ? 200 : 0) + (fin ? 0 : 400), () => travee(q.image, q.cadre, q.fer, !fin)), q);
  for (const o of c.objets) C.pose(forme((fin ? 1e9 : 2e9) + cleObjet(o.g, o.t, o.d, o.cap), () => objet(o.g, o.t, o.d, o.cap, !fin)), { x: o.x, y: o.y, z: o.z, tx: -Math.sin(o.cap), ty: Math.cos(o.cap), h: o.d / 255 });
}
function poseTuiles(C, c) {
  for (const r of c.tuiles) {
    const ux = Math.cos(r.c), uy = Math.sin(r.c), pas = r.k ? 0.34 : 0.21, n = Math.max(1, Math.floor(r.l / pas)), p = Math.round(r.p * 20) / 20, F = forme('t' + r.k + '_' + p, () => tuileCanal(r.k ? -p : p, r.k));
    for (let j = 0; j < n; j++) {
      const s = ((j + 0.5) * r.l) / n, h = melangeB(Math.round(r.x * 8 + r.y * 131), j) / 4294967296, col = r.col;
      // égout : la rue est à droite de la direction du rang ; faîtage : la tuile suit le rang
      if (r.k) C.pose(F, { x: r.x + ux * s, y: r.y + uy * s, z: r.z + r.p * s, tx: -uy, ty: ux, h, col });
      else C.pose(F, { x: r.x + ux * s, y: r.y + uy * s, z: r.z + (h - 0.5) * 0.012, tx: ux, ty: uy, h, col });
    }
  }
}

/** Gestion des cases proches. materiau : variante PRES_BATI ; uOeil : uniforme (x, z, rayon) partagé avec les façades trouées. */
export function creePres(J, materiau, uOeil) {
  const niveau = () => PORTEES[J.qualite.niveau] || PORTEES[1], R = new Reserve(niveau()[2], materiau), pieces = new Map(), blocs = new Map(), O = { x: 0, y: 0, z: 0 }, oeil = { x: 0, y: 0 };
  J.scene.add(...R.mailles); R.mailles[0].castShadow = J.qualite.ombres; for (const m of R.mailles) m.receiveShadow = J.qualite.ombres; 
  let releves = [], voulu = new Map(), refaire = false, origine = false, portee = 0;

  /** Appelé à la construction d'un bloc. tuiles : [{ pos, uv, col, sty, o, e, lots: [[x, y, côté, [[t0, t1], ...]], ...] }] */
  function* bloc(b, tuiles) { b.casesBati = new Map(); b.releves = tuiles.flatMap(T => T.lots.map(l => ({ T, l, fait: false }))); yield* rangeObjets(b); blocs.set(b.cle, b); }
  /** Objets et rangs de tuiles arrivés après coup (n.bin). */
  function objets(b) { return b.casesBati ? rangeObjets(b) : null; }
  function oublie(b) { blocs.delete(b.cle); for (const [k, q] of pieces) if (q.b === b) retire(k, q); }
  function retire(k, q) { if (q.n) R.rend(q.d, q.n); pieces.delete(k); refaire = true; }

  /** Cases à montrer autour de la caméra ; rend au passage le rayon sûr pour percer les murs. */
  function choisit(x, y, h) {
    const [r1, r2, , r3] = niveau(); voulu = new Map(); let sur = r1 - 3; releves = [];
    for (const b of blocs.values()) {
      if (x < b.x0 - r1 || y < b.y0 - r1 || x > b.x0 + 2000 + r1 || y > b.y0 + 2000 + r1) continue;
      for (const q of b.releves) if (!q.fait) { const [lx, ly, lc] = q.l, d = Math.hypot(Math.max(lx - 25 - x, 0, x - lx - lc - 25), Math.max(ly - 25 - y, 0, y - ly - lc - 25)); if (d < r1) { releves.push({ b, q, d }); sur = Math.min(sur, d); } }
      for (let i = Math.floor((x - r1) / CASE); i <= Math.floor((x + r1) / CASE); i++) for (let j = Math.floor((y - r1) / CASE); j <= Math.floor((y + r1) / CASE); j++) {
        const c = b.casesBati.get(i * 100000 + j); if (!c) continue;
        const d = Math.hypot(Math.max(i * CASE - x, 0, x - (i + 1) * CASE), Math.max(j * CASE - y, 0, y - (j + 1) * CASE));
        for (let g = 0; g < 5; g++) for (const [genre, r] of [['a', r1], ['t', r2]]) {
          const q = c.g[g]; if (!q || d >= r || !(genre === 'a' ? q.baies.length + q.objets.length : q.tuiles.length) || !deFace(g, i, j, x, y)) continue;
          const k = b.cle + genre + g + i + '_' + j, p = pieces.get(k); voulu.set(k, { b, c: q, d, genre, fin: d < r3 * (p && p.fin ? 1.25 : 1) });
          if (genre === 'a' && !(p && p.nbB === q.baies.length)) sur = Math.min(sur, d - 1.6);         // une baie déborde un peu de sa case
        }
      }
    }
    if (h > r1) { voulu.clear(); releves = []; sur = 0; }                                    // en vol : rien de tout cela ne se voit
    for (const [k, q] of pieces) { const vu = voulu.has(k); if (q.vu !== vu) { q.vu = vu; refaire = true; } }
    for (const [k, q] of pieces) if (!q.vu && (h > r1 || Math.hypot(q.x - x, q.y - y) > (q.genre === 'a' ? r1 : r2) + 45)) retire(k, q);
    releves.sort((a, b) => a.d - b.d);
    portee = Math.max(0, sur); oeil.x = x; oeil.y = y;
    return [...voulu].sort((a, b) => a[1].d - b[1].d);
  }
  /** Construit ou refait un morceau. L'ancien reste affiché jusqu'à ce que le nouveau soit prêt. Renvoie null si la réserve est pleine. */
  function construit(k, { b, c, genre, fin }) {
    const q = pieces.get(k), nb = genre === 'a' ? c.baies.length + c.objets.length : c.tuiles.length; if (q && q.nb === nb && (genre === 't' || q.fin === fin)) return false; // rien de neuf (n.bin peut ajouter des objets après coup)
    const C = new Chantier(O.x, O.y, O.z); genre === 'a' ? poseBaies(C, c, fin) : poseTuiles(C, c);
    let dep = C.n ? R.loue(C.n) : 0;
    if (dep < 0) { for (const [j, p] of pieces) if (!p.vu) retire(j, p); dep = R.loue(C.n); }
    if (dep < 0) return null;                                                                  // les plus proches sont déjà servies
    if (q) retire(k, q);
    const f = c.baies[0] || c.objets[0] || c.tuiles[0];
    pieces.set(k, { b, genre, d: dep, n: C.n, nb, nbB: c.baies.length, fin, vu: true, I: C.ecris(R, dep), x: f.x, y: f.y });
    if (C.n) R.envoie(dep, C.n); refaire = true; return true;
  }
  function indexe() {
    for (const m of R.mailles) {
      const ix = m.geometry.index, A = ix.array, genre = m.name.slice(-1); let n = 0;
      for (const q of pieces.values()) { if (q.genre !== genre || !q.vu) continue; if (n + q.I.length > A.length) break; A.set(q.I, n); n += q.I.length; }
      ix.clearUpdateRanges(); if (n) { ix.addUpdateRange(0, n); ix.needsUpdate = true; } m.geometry.setDrawRange(0, n);
    }
    refaire = false;
  }
  let liste = [], suivant = 0;
  /** Une image : avance les constructions (ms au plus), replace le maillage, met à jour le rayon des trous. */
  function maj(t, x, y, h, ms) {
    if (!origine || Math.hypot(O.x - x, O.y - y) > 1500) { for (const [k, q] of pieces) retire(k, q); O.x = Math.round(x); O.y = Math.round(y); O.z = 0; origine = true; suivant = 0; }     // repère du tampon : toujours proche, donc précis
    if (t > suivant) { suivant = t + 160; liste = choisit(x, y, h); }
    const fin = performance.now() + ms;
    while (releves.length && performance.now() < fin) { const { b, q } = releves.shift(); for (const [t0, t1] of q.l[3]) releveBaies(b, q.T, t0, t1); q.fait = true; suivant = 0; }
    while (liste.length && performance.now() < fin) { const [k, v] = liste.shift(); if (construit(k, v) === null) break; }
    if (refaire) indexe();
    for (const m of R.mailles) { m.position.set(O.x - J.monde.F.x, O.z, -(O.y - J.monde.F.y)); m.updateMatrix(); m.updateMatrixWorld(true); }
    uOeil.value.set(oeil.x - J.monde.F.x, -(oeil.y - J.monde.F.y), portee);
  }
  return { bloc, objets, oublie, maj, R, get portee() { return portee; }, pieces };
}
