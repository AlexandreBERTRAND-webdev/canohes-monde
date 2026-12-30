// Routes coupées dans le monde : la chaussée se couvre de rouge et de blanc, des barrières ferment chaque bout. Le détour est en bleu.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ici, enVue } from './ou.js';

const VS = 'attribute vec2 aU; uniform float uP; varying vec2 vU; varying float vD; void main() { vec4 v = modelViewMatrix * vec4(position, 1.); float d = length(v.xyz), r = max(3.1, d * uP * 2.2); vU = vec2(aU.x, aU.y * r); vD = d; gl_Position = projectionMatrix * modelViewMatrix * vec4(position + normal * r + vec3(0., .3 + d * .004, 0.), 1.); }';
const FS = 'uniform vec3 uC; uniform float uRaye, uO; varying vec2 vU; varying float vD; void main() { float b = step(.5, fract((vU.x + vU.y) / 5.)); gl_FragColor = vec4(mix(uC, vec3(1.), b * uRaye * (1. - smoothstep(120., 500., vD))), .86 * mix(uO, 1., smoothstep(60., 420., vD))); }';
const L = new Map(); // nom → { m, pts, x0, y0, bouts, libre : ni une route coupée ni un détour, ce ruban a son propre bouton }
let vus = -1, prochain = 0, montre = true, fx = 0, fy = 0;

function ruban(J, nom, traces, couleur, raye, libre = false) {
  enleve(J, nom);
  if (!traces?.length) return;
  const P = [], N = [], U = [], I = [], bouts = [], pts = [], x0 = traces[0].x, y0 = traces[0].y;
  for (const t of traces) {
    const q = []; let s = 0;
    for (let i = 0; i < t.p.length / 2; i++) { const x = t.x + t.p[2 * i], y = t.y + t.p[2 * i + 1], a = q.at(-1); if (a) { const l = Math.hypot(x - a[0], y - a[1]), n = Math.ceil(l / 15), [ax, ay] = a; for (let k = 1; k < n; k++) q.push([ax + ((x - ax) * k) / n, ay + ((y - ay) * k) / n]); } q.push([x, y]); }
    const b = P.length / 3;
    q.forEach(([x, y], i) => {
      const a = q[Math.max(0, i - 1)], c = q[Math.min(q.length - 1, i + 1)], l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1, nx = -(c[1] - a[1]) / l, ny = (c[0] - a[0]) / l;
      if (i) s += Math.hypot(x - q[i - 1][0], y - q[i - 1][1]);
      pts.push(x, y);
      for (const e of [1, -1]) { P.push(x - x0, 0, -(y - y0)); N.push(nx * e, 0, -ny * e); U.push(s, e); }
      if (i) { const k = b + 2 * i; I.push(k - 2, k - 1, k, k - 1, k + 1, k); }
    });
    bouts.push({ t: t.t ?? -1, fin: I.length, a: q[0], b: q.at(-1), va: q[Math.min(1, q.length - 1)], vb: q[Math.max(0, q.length - 2)] });
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('aU', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uC: { value: new THREE.Color(couleur) }, uRaye: { value: raye }, uP: { value: 0.001 }, uO: { value: 1 } }, vertexShader: VS, fragmentShader: FS }));
  m.frustumCulled = false; m.renderOrder = 6; m.visible = libre || montre;
  J.scene.add(m);
  L.set(nom, { m, pts, x0, y0, bouts, libre });
  vus = -1;
}
function enleve(J, nom) { const l = L.get(nom); if (!l) return; J.scene.remove(l.m); l.m.geometry.dispose(); l.m.material.dispose(); L.delete(nom); }
/** Les hauteurs suivent le relief fin quand les blocs arrivent. */
function hauteurs(J, l) { const p = l.m.geometry.attributes.position; for (let i = 0; i < l.pts.length / 2; i++) { const z = Math.max(0, J.monde.solEn(l.pts[2 * i], l.pts[2 * i + 1]) || 0); p.array[6 * i + 1] = p.array[6 * i + 4] = z; } p.needsUpdate = true; }

// ── barrières : deux planches rayées, deux pieds, un panneau « route barrée » ──
let B = null;
function barriere() {
  const G = [], boite = (l, h, e, x, y, z, c) => { const g = new THREE.BoxGeometry(l, h, e); g.translate(x, y, z); const k = new THREE.Color(c), n = g.attributes.position.count; g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n * 3 }, (_, i) => [k.r, k.g, k.b][i % 3]), 3)); G.push(g); };
  const disque = (r, z, c) => { const g = new THREE.CylinderGeometry(r, r, 0.03, 28); g.rotateX(Math.PI / 2); g.translate(0, 1.75, z); const k = new THREE.Color(c), n = g.attributes.position.count; g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n * 3 }, (_, i) => [k.r, k.g, k.b][i % 3]), 3)); G.push(g); };
  for (const y of [0.55, 1.05]) for (let i = 0; i < 12; i++) boite(0.45, 0.26, 0.05, (i - 5.5) * 0.45, y, 0, i % 2 ? '#fff' : '#c8141f');
  for (const x of [-2.2, 0, 2.2]) { boite(0.08, 1.3, 0.08, x, 0.65, -0.07, '#555b66'); boite(0.14, 0.08, 0.9, x, 0.04, 0, '#555b66'); }
  for (const s of [1, -1]) { disque(0.42, 0.03 * s, '#c8141f'); disque(0.28, 0.045 * s, '#fff'); }
  return mergeGeometries(G.map(g => g.toNonIndexed()));
}
const M4 = new THREE.Matrix4(), axe = new THREE.Vector3(0, 1, 0), quat = new THREE.Quaternion(), un = new THREE.Vector3(1, 1, 1), pos = new THREE.Vector3();
function barrieres(J, t) {
  const l = L.get('coupees'); if (!l || !montre) { if (B) B.count = 0; return; }
  if (!B) { B = new THREE.InstancedMesh(barriere(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 }), 80); B.castShadow = true; B.frustumCulled = false; }
  if (!B.parent) J.scene.add(B);
  // un bout partagé par deux tronçons coupés n'est pas une entrée
  const p = ici(), C = new Map(), cle = q => Math.round(q[0]) + '_' + Math.round(q[1]);
  for (const b of l.bouts) { if (b.t > t) continue; for (const [q, v] of [[b.a, b.va], [b.b, b.vb]]) { if (Math.abs(q[0] - p.x) > 700 || Math.abs(q[1] - p.y) > 700) continue; const k = cle(q); C.set(k, C.has(k) ? null : [q, v]); } }
  const S = [...C.values()].filter(Boolean).map(([q, v]) => ({ q, v, d: Math.hypot(q[0] - p.x, q[1] - p.y) })).sort((a, b) => a.d - b.d).slice(0, 80);
  S.forEach(({ q, v }, i) => { const a = Math.atan2(v[1] - q[1], v[0] - q[0]), x = q[0] + Math.cos(a) * 5, y = q[1] + Math.sin(a) * 5; J.monde.versScene(x, y, J.monde.hauteurEn(x, y) || 0, pos); B.setMatrixAt(i, M4.compose(pos, quat.setFromAxisAngle(axe, a + Math.PI / 2), un)); });
  B.count = S.length; B.instanceMatrix.needsUpdate = true;
}

export function pose(J, traces, detour) { ruban(J, 'coupees', traces, '#d5232f', 1); ruban(J, 'detour', detour, '#1f6fe0', 0); }
export function visible(oui) { montre = oui; for (const l of L.values()) if (!l.libre) l.m.visible = oui; prochain = 0; }
/** Un trait posé sur le terrain, qui n'est pas une route : contour de la carte de l'État. Sans tracé, il s'efface. */
export const trait = (J, nom, traces, couleur) => ruban(J, nom, traces, couleur, 0, true);
export const estVisible = () => montre;
/** Un ruban (« coupees », « detour ») est-il posé ? Pour la légende. */
export const combien = n => L.has(n);
export function vide(J) { for (const [n, l] of [...L]) if (!l.libre) enleve(J, n); if (B) { J.scene.remove(B); B.count = 0; } }
/** temps : heure de la simulation ; une route se ferme quand le danger l'atteint. */
export function maj(J, temps, t) {
  if (!L.size) return;
  const loin = enVue() ? Math.min(1, Math.max(0, (J.explore.vue.d - 1500) / 4000)) : 0; // de loin, un trait fin : les routes ne doivent pas cacher l'eau
  const p = ((2 * Math.tan((J.camera.fov * Math.PI) / 360)) / innerHeight) * (1 - 0.6 * loin);
  for (const l of L.values()) { J.monde.versScene(l.x0, l.y0, 0, l.m.position); l.m.material.uniforms.uP.value = p; l.m.material.uniforms.uO.value = enVue() ? 0.75 : 0.25; /* au volant, on doit voir la chaussée et l'eau */ let a = 0, b = l.bouts.length; while (a < b) { const q = (a + b) >> 1; if (l.bouts[q].t <= temps) a = q + 1; else b = q; } l.m.geometry.setDrawRange(0, a ? l.bouts[a - 1].fin : 0); }
  if (t < prochain && fx === J.monde.F.x && fy === J.monde.F.y) return;
  prochain = t + 1200; fx = J.monde.F.x; fy = J.monde.F.y; // l'origine de la scène suit le joueur
  const n = [...J.monde.blocs.values()].filter(b => b.pret).length * 1000 + J.monde.legers.size;
  if (n !== vus) { vus = n; for (const l of L.values()) hauteurs(J, l); }
  barrieres(J, temps);
}
