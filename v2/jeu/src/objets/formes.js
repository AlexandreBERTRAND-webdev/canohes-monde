// Petite forge : formes composées de solides tournés, extrudés ou arrondis, avec leur couleur et leur matière par sommet. Tout est en mètres, l'avant vers +X, le haut vers +Y.
// forme([[solide, { x, y, z, rx, ry, rz, e, col, r, m, lu, grain, teinte }], …]) → { pos, nor, col, mat, tein, idx } à donner à Tas.ajoute().
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { GRAIN } from './matieres.js';

export const boite = (l, h, p, r = 0.02, s = 1) => new RoundedBoxGeometry(l, h, p, s, Math.min(r, l / 2.01, h / 2.01, p / 2.01));
/** Pièce mince (latte, tôle) : arêtes vives, invisibles à cette taille. */
export const latte = (l, h, p) => new THREE.BoxGeometry(l, h, p);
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
