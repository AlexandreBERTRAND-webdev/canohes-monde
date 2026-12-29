// Routes coupées, détours, limites : rubans posés sur le relief, dont la largeur suit la distance pour rester lisibles.
import * as THREE from 'three';
const lots = new Map();
/** traces : [{ x, y, p: décalages }] ; largeur en pixels environ. */
export function pose(J, nom, traces, couleur, largeur = 4) {
  enleve(J, nom);
  if (!traces?.length) return;
  const P = [], N = [], I = [], F = [], x0 = traces[0].x, y0 = traces[0].y;
  for (const t of traces) {
    const pts = [];
    for (let i = 0; i < t.p.length / 2; i++) { const x = t.x + t.p[2 * i], y = t.y + t.p[2 * i + 1], a = pts.at(-1); if (a) { const l = Math.hypot(x - a[0], y - a[1]), n = Math.ceil(l / 25); for (let s = 1; s < n; s++) pts.push([a[0] + ((x - a[0]) * s) / n, a[1] + ((y - a[1]) * s) / n]); } pts.push([x, y]); }
    const b = P.length / 3;
    pts.forEach(([x, y], i) => {
      const a = pts[Math.max(0, i - 1)], c = pts[Math.min(pts.length - 1, i + 1)], l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1, nx = -(c[1] - a[1]) / l, ny = (c[0] - a[0]) / l, z = Math.max(0, J.monde.solEn(x, y) || 0) + 1.2;
      for (const s of [1, -1]) { P.push(x - x0, z, -(y - y0)); N.push(nx * s, 0, -ny * s); }
      if (i) { const k = b + 2 * i; I.push(k - 2, k - 1, k, k - 1, k + 1, k); }
    });
    F.push([t.t ?? -1, I.length]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setIndex(I);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, uniforms: { uC: { value: new THREE.Color(couleur) }, uL: { value: largeur }, uH: { value: 1 } },
    vertexShader: 'uniform float uL, uH; void main() { vec4 v = modelViewMatrix * vec4(position, 1.); float r = max(3., -v.z * uH * uL * .5); gl_Position = projectionMatrix * modelViewMatrix * vec4(position + normal * r, 1.); }',
    fragmentShader: 'uniform vec3 uC; void main() { gl_FragColor = vec4(uC, .92); }',
  }));
  m.frustumCulled = false; m.renderOrder = 20;
  J.scene.add(m);
  lots.set(nom, { m, x0, y0, F });
}
export function enleve(J, nom) { const l = lots.get(nom); if (!l) return; J.scene.remove(l.m); l.m.geometry.dispose(); l.m.material.dispose(); lots.delete(nom); }
export const montre = (nom, oui) => { const l = lots.get(nom); if (l) l.m.visible = oui; };
/** Ne montre que les tracés dont le moment est passé (tracés rangés par moment). */
export function jusqua(nom, t) { const l = lots.get(nom); if (!l) return; let a = 0, b = l.F.length; while (a < b) { const q = (a + b) >> 1; if (l.F[q][0] <= t) a = q + 1; else b = q; } l.m.geometry.setDrawRange(0, a ? l.F[a - 1][1] : 0); }
/** De près, un ruban passerait devant les yeux. */
export const cache = oui => { for (const { m } of lots.values()) m.material.visible = !oui; };
export function vide(J) { for (const n of [...lots.keys()]) enleve(J, n); }
export function maj(J) { const h = (2 * Math.tan((J.camera.fov * Math.PI) / 360)) / innerHeight; for (const { m, x0, y0 } of lots.values()) { J.monde.versScene(x0, y0, 0, m.position); m.material.uniforms.uH.value = h; } }
