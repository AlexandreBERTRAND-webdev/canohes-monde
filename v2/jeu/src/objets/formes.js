// Petite forge : formes composées de solides tournés, extrudés ou arrondis, avec leur couleur et leur matière par sommet. Tout est en mètres, l'avant vers +X, le haut vers +Y.
// forme([[solide, { x, y, z, rx, ry, rz, e, col, r, m, lu, grain, teinte }], …]) → { pos, nor, col, mat, tein, idx } à donner à Tas.ajoute().
import * as THREE from 'three';
import { GRAIN } from './matieres.js';

/** Boîte aux arêtes adoucies : 44 triangles. Chaque arête relie deux faces dont les normales diffèrent, l'éclairage l'arrondit tout seul. */
export function boite(l, h, p, r = 0.02) {
  const D = [l / 2, h / 2, p / 2],
    b = Math.min(r, D[0] * 0.98, D[1] * 0.98, D[2] * 0.98),
    P = [],
    N = [],
    I = [];
  // sommet du coin (sx, sy, sz) qui appartient à la face d'axe k : numéro = coin x 3 + k
  for (let c = 0; c < 8; c++) {
    const s = [c & 1 ? 1 : -1, c & 2 ? 1 : -1, c & 4 ? 1 : -1];
    for (let k = 0; k < 3; k++) {
      for (let j = 0; j < 3; j++) P.push(s[j] * (j === k ? D[j] : D[j] - b));
      for (let j = 0; j < 3; j++) N.push(j === k ? s[j] : 0);
    }
  }
  const tri = (a, c, d) => {
    const v = i => [0, 1, 2].map(j => P[i * 3 + j]),
      [A, B, C] = [v(a), v(c), v(d)],
      u = B.map((x, j) => x - A[j]),
      w = C.map((x, j) => x - A[j]),
      n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    I.push(a, ...(n[0] * (A[0] + B[0] + C[0]) + n[1] * (A[1] + B[1] + C[1]) + n[2] * (A[2] + B[2] + C[2]) > 0 ? [c, d] : [d, c]));
  };
  const quad = (a, c, d, e) => (tri(a, c, d), tri(a, d, e));
  for (let k = 0; k < 3; k++) {
    const u = 1 << ((k + 1) % 3),
      v = 1 << ((k + 2) % 3);
    for (const c of [0, 1 << k]) quad(c * 3 + k, (c + u) * 3 + k, (c + u + v) * 3 + k, (c + v) * 3 + k);
    // les quatre arêtes parallèles à l'axe k, entre les faces des deux autres axes
    const m = (k + 1) % 3,
      n = (k + 2) % 3;
    for (const c of [0, u, v, u + v]) quad(c * 3 + m, c * 3 + n, (c + (1 << k)) * 3 + n, (c + (1 << k)) * 3 + m);
  }
  for (let c = 0; c < 8; c++) tri(c * 3, c * 3 + 1, c * 3 + 2);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(N), 3));
  g.setIndex(I);
  return g;
}
/** Pièce mince (latte, tôle) : arêtes vives, invisibles à cette taille. */
export const latte = (l, h, p) => new THREE.BoxGeometry(l, h, p);
/** Barreau vertical : quatre faces, sans dessus ni dessous. */
export const lame = (l, h, p) => {
  const g = new THREE.BoxGeometry(l, h, p),
    i = g.index.array;
  g.setIndex([...i.slice(0, 12), ...i.slice(24, 36)]);
  return g;
};
export const tube = (r0, r1, h, n = 10, ouvert = false) => new THREE.CylinderGeometry(r1, r0, h, n, 1, ouvert).translate(0, h / 2, 0);
export const tour = (P, n = 12) =>
  new THREE.LatheGeometry(
    P.map(([x, y]) => new THREE.Vector2(x, y)),
    n,
  );
export const boule = (r, n = 10) => new THREE.SphereGeometry(r, n, Math.max(5, (n * 0.6) | 0));
export const tore = (R, r, n = 20, arc = Math.PI * 2, m = 6) => new THREE.TorusGeometry(R, r, m, n, arc);
/** Tube qui suit une ligne de points. */
export const fil = (P, r, n = 12, m = 6) =>
  new THREE.TubeGeometry(
    new THREE.CatmullRomCurve3(
      P.map(p => new THREE.Vector3(...p)),
      false,
      'catmullrom',
      0.2,
    ),
    n,
    r,
    m,
  );
/** Profil fermé (points x, y) extrudé en épaisseur, centré en z. */
export const profil = (P, ep, biseau = 0.01, trous = []) => {
  const s = new THREE.Shape(P.map(([x, y]) => new THREE.Vector2(x, y)));
  for (const t of trous) s.holes.push(new THREE.Path(t.map(([x, y]) => new THREE.Vector2(x, y))));
  const b = biseau > 0;
  return new THREE.ExtrudeGeometry(s, {
    depth: ep - 2 * biseau,
    bevelEnabled: b,
    bevelSize: biseau,
    bevelThickness: biseau,
    bevelSegments: 1,
    curveSegments: 6,
  }).translate(0, 0, -ep / 2 + biseau);
};
export const disque = (r, n = 20) => new THREE.CircleGeometry(r, n);

const C = new THREE.Color(),
  M4 = new THREE.Matrix4(),
  Q = new THREE.Quaternion(),
  E = new THREE.Euler(),
  V = new THREE.Vector3(),
  S = new THREE.Vector3();

export function forme(L) {
  const G = L.map(([g, o = {}]) => {
    const h = g.clone();
    E.set(o.rx || 0, o.ry || 0, o.rz || 0);
    Q.setFromEuler(E);
    const e = o.e || 1;
    h.applyMatrix4(M4.compose(V.set(o.x || 0, o.y || 0, o.z || 0), Q, Array.isArray(e) ? S.set(...e) : S.set(e, e, e)));
    return [h, o];
  });
  const n = G.reduce((s, [g]) => s + g.attributes.position.count, 0),
    f = {
      pos: new Float32Array(n * 3),
      nor: new Float32Array(n * 3),
      col: new Uint8Array(n * 4),
      mat: new Uint8Array(n * 4),
      tein: new Uint8Array(n),
      idx: null,
    },
    I = [];
  let b = 0;
  for (const [g, o] of G) {
    const k = g.attributes.position.count;
    f.pos.set(g.attributes.position.array, b * 3);
    f.nor.set(g.attributes.normal.array, b * 3);
    C.set(o.col ?? 0x9aa0a4);
    C.convertLinearToSRGB();
    const m = [(o.r ?? 0.6) * 255, (o.m ?? 0) * 255, (o.lu || 0) * 255, GRAIN[o.grain || 'lisse']];
    for (let i = b; i < b + k; i++) {
      f.col[i * 4] = C.r * 255;
      f.col[i * 4 + 1] = C.g * 255;
      f.col[i * 4 + 2] = C.b * 255;
      f.col[i * 4 + 3] = 0;
      f.mat.set(m, i * 4);
      f.tein[i] = o.teinte ? 1 : 0;
    }
    if (g.index) for (const v of g.index.array) I.push(v + b);
    else for (let i = 0; i < k; i++) I.push(b + i);
    b += k;
    g.dispose();
  }
  f.idx = new Uint32Array(I);
  return f;
}
/** Passe une forme en géométrie three.js (pour les maillages instanciés). */
export function enGeometrie(f) {
  const g = new THREE.BufferGeometry(),
    n = f.nor.length / 3,
    N = new Int8Array(n * 4);
  for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) N[i * 4 + j] = f.nor[i * 3 + j] * 127;
  g.setAttribute('position', new THREE.BufferAttribute(f.pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(N, 4, true));
  g.setAttribute('color', new THREE.BufferAttribute(f.col, 4, true));
  g.setAttribute('mat', new THREE.BufferAttribute(f.mat, 4, true));
  g.setIndex(new THREE.BufferAttribute(f.idx, 1));
  g.computeBoundingSphere();
  return g;
}
