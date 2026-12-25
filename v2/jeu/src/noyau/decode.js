// Lit les fichiers d'un bloc écrits par v2/generateur/export.py et compact.py (format 3), et ceux d'avant (format 2). Sans DOM ni three.js : sert au travailleur et aux essais.
import { gunzipSync } from 'fflate';

export const TAB = { i8: Int8Array, u8: Uint8Array, i16: Int16Array, u16: Uint16Array, i32: Int32Array, u32: Uint32Array, f32: Float32Array };
export const estRef = v => Array.isArray(v) && (v.length === 3 || v.length === 4) && typeof v[2] === 'string' && v[2] in TAB;

export async function decompresse(rep) {
  if (typeof DecompressionStream !== 'undefined') return new Response(rep.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const u = gunzipSync(new Uint8Array(await rep.arrayBuffer()));
  return u.byteOffset === 0 && u.byteLength === u.buffer.byteLength ? u.buffer : u.slice().buffer;
}

/** En-tête JSON et lecteur de tableaux. tab(référence) défait au besoin la transformation choisie par le générateur (4e élément de la référence). */
export function ouvre(brut) {
  const lj = new DataView(brut).getUint32(0, true),
    entete = JSON.parse(new TextDecoder().decode(new Uint8Array(brut, 4, lj))),
    base = Math.ceil((4 + lj) / 4) * 4;
  return { entete, tab: r => (r[3] ? defait(brut, base + r[0], r) : new TAB[r[2]](brut, base + r[0], r[1])) };
}

/** 1 : octets rangés par rang ; 2 : écarts au précédent ; [3, l] : écarts à la grille de l colonnes ; [4, l] : ou exclusif avec la ligne du dessus. */
function defait(brut, debut, [, n, type, forme]) {
  const T = TAB[type],
    t = T.BYTES_PER_ELEMENT,
    [genre, l] = Array.isArray(forme) ? forme : [forme],
    src = new Uint8Array(brut, debut, n * t),
    A = new T(n);
  if (genre === 4) {
    for (let i = 0; i < n; i++) A[i] = i < l ? src[i] : src[i] ^ A[i - l];
    return A;
  }
  const o = new Uint8Array(A.buffer);
  if (t === 1) o.set(src);
  else for (let k = 0; k < t; k++) for (let i = 0, d = k * n; i < n; i++) o[i * t + k] = src[d + i];
  if (genre === 1) return A;
  const Z = t === 1 ? new Uint8Array(A.buffer) : t === 2 ? new Uint16Array(A.buffer) : new Uint32Array(A.buffer);
  if (genre === 2) for (let i = 0, p = 0; i < n; i++) A[i] = p += (Z[i] >>> 1) ^ -(Z[i] & 1);
  else
    for (let i = 0; i < n; i++) {
      const c = i % l,
        g = c ? A[i - 1] : 0,
        h = i >= l ? A[i - l] : 0;
      A[i] = ((Z[i] >>> 1) ^ -(Z[i] & 1)) + g + h - (c && i >= l ? A[i - l - 1] : 0);
    }
  return A;
}

/** Remet les tracés des routes dans l'en-tête : r.p = [x, y, z, ...] en mètres, r.dv = dévers en millièmes. */
export function routes(entete, tab) {
  const T = entete.traces;
  if (!T) return;
  const [x, y, z, dv] = ['x', 'y', 'z', 'dv'].map(k => tab(T[k]));
  let i = 0,
    j = 0;
  for (const r of entete.routes) {
    const p = new Array(r.p * 3);
    for (let k = 0; k < p.length; k += 3, i++) {
      p[k] = x[i] / 100;
      p[k + 1] = y[i] / 100;
      p[k + 2] = z[i] / 100;
    }
    r.p = p;
    if (r.dv !== undefined) r.dv = Array.from(dv.subarray(j, (j += r.dv)));
  }
  delete entete.traces;
}

/**
 * Remonte une couche serrée (voir compact.py) : une tuile à la fois, en triangles non indexés comme le format 2.
 * Rend [{ nom, i, j, o, e, tab: { pos, col, uv?, sty? }, cases: [[numéro, triangles], ...], parLots }] ; position = o + e * pos / 65535.
 */
export function* couche(d, lis) {
  const F = Object.fromEntries(['r', 'x', 'y', 'z', 'rvb', 'u', 'v', 's', 'c'].map(k => [k, d[k] && lis(d[k])])),
    { r: R, x: X, y: Y, z: Z, rvb: C, u: U, v: V, s: S } = F,
    nx = X.length >> 1,
    na = C.length / 3;
  let pr = 0, // position dans chaque flux
    px = 0,
    pa = 0,
    pc = 0;
  const ecart = (A, i, n) => {
    const v = A[i] | (A[i + n] << 8);
    return (v >>> 1) ^ -(v & 1);
  };
  for (const [i, j, nt, ox, oy, oz, k, nc, parLots] of d.t) {
    const nv = nt * 3,
      pos = new Uint16Array(nv * 3),
      col = new Uint8Array(nv * 3),
      uv = U ? new Int16Array(nv * 2) : null,
      sty = S ? new Uint8Array(nv) : null,
      f = [0, 0, 0];
    for (let t = 0; t < nt; t++) {
      const deb = t * 3;
      for (let c = 0; c < 3; c++) {
        const q = R[pr + deb + c];
        f[c] = q ? deb + c - (q & 127) : -1;
      }
      for (let c = 0; c < 3; c++) {
        const v = deb + c,
          q = R[pr + v],
          o = v * 3;
        if (q && q < 128) {
          const g = f[c];
          pos[o] = pos[g * 3];
          pos[o + 1] = pos[g * 3 + 1];
          pos[o + 2] = pos[g * 3 + 2];
          col[o] = col[g * 3];
          col[o + 1] = col[g * 3 + 1];
          col[o + 2] = col[g * 3 + 2];
          if (uv) {
            uv[v * 2] = uv[g * 2];
            uv[v * 2 + 1] = uv[g * 2 + 1];
          }
          if (sty) sty[v] = sty[g];
          continue;
        }
        let a = f[(c + 1) % 3],
          b = f[(c + 2) % 3],
          m = 0;
        if (a >= 0 && b >= 0 && a < deb && b < deb && a !== b && ((a / 3) | 0) === ((b / 3) | 0)) m = ((a / 3) | 0) * 9 + 3 - a - b;
        else {
          a = c ? v - 1 : v - 3;
          b = -1;
        }
        const pre = (A, n, x) => (a < 0 ? 0 : b < 0 ? A[a * n + x] : A[a * n + x] + A[b * n + x] - A[m * n + x]);
        if (q) for (let x = 0, g = f[c] * 3; x < 3; x++) pos[o + x] = pos[g + x];
        else {
          pos[o] = pre(pos, 3, 0) + ecart(X, px, nx);
          pos[o + 1] = pre(pos, 3, 1) + ecart(Y, px, nx);
          pos[o + 2] = pre(pos, 3, 2) + ecart(Z, px, nx);
          px++;
        }
        for (let x = 0; x < 3; x++) col[o + x] = pre(col, 3, x) + C[pa + x * na];
        if (uv) {
          uv[v * 2] = pre(uv, 2, 0) + ecart(U, pa, na);
          uv[v * 2 + 1] = pre(uv, 2, 1) + ecart(V, pa, na);
        }
        if (sty) sty[v] = pre(sty, 1, 0) + S[pa];
        pa++;
      }
    }
    pr += nv;
    const cases = [];
    for (let c = 0; c < nc; c++, pc += 2) cases.push([F.c[pc], F.c[pc + 1]]);
    const p = 2 ** k,
      [h, w] = d.pas;
    yield { nom: d.nom, i, j, o: [ox * p * h, oy * p * w, oz * p * h], e: [65535 * p * h, 65535 * p * w, 65535 * p * h], tab: { pos, col, ...(uv && { uv }), ...(sty && { sty }) }, cases, parLots: !!parLots };
  }
}

const POSE = Uint8Array.from({ length: 256 }, (_, k) => +(k === 9 || k === 10 || k > 17)); // sols posés par l'homme : gravier, bitume, béton, dallage
/**
 * Copie de la carte des natures (n x n) pour la carte graphique : + 128 aux points dont le voisinage (3 x 3) contient un sol posé ET autre chose.
 * Le dessin du sol (rendu/terrain.js) ne relit ses neuf voisins que là : 8 % des points en montagne, 45 % au centre de Perpignan.
 */
export function naturesBords(N, n) {
  const T = N.slice(), marque = (c0, c1, r0, r1) => { for (let r = Math.max(0, r0); r <= Math.min(n - 1, r1); r++) for (let c = Math.max(0, c0); c <= Math.min(n - 1, c1); c++) T[r * n + c] |= 128; };
  for (let r = 0, i = 0; r < n; r++) for (let c = 0; c < n; c++, i++) { const k = N[i], d = c < n - 1 ? N[i + 1] : k, b = r < n - 1 ? N[i + n] : k;
    if (k !== d && (POSE[k] || POSE[d])) marque(c, c + 1, r - 1, r + 1);
    if (k !== b && (POSE[k] || POSE[b])) marque(c - 1, c + 1, r, r + 1); }
  return T;
}
