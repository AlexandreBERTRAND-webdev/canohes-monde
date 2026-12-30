// Flammes et fumée le long du front calculé. Nombre et taille suivent la longueur de flamme de Byram ; la fumée part dans le sens du vent.
import * as THREE from 'three';
const NF = 2600, NS = 700;
let G = null;
const VS = fumee => /* glsl */ `
#include <common>
#include <fog_pars_vertex>
attribute vec4 aP; attribute vec2 aS; uniform float uT; uniform vec2 uVent; varying vec2 vU; varying float vA, vG;
void main() {
  vU = uv; vG = aS.x; float s = aS.x * 6.2832, t; vec3 p = aP.xyz; float r;
  ${fumee
    ? `t = fract(aS.x * 7.3 + uT * .045); r = aP.w * (26. + 210. * t); p.y += 12. + t * 420. * (.5 + aS.y); p.xz += uVent * (t * 16. + t * t * 20.); vA = smoothstep(0., .12, t) * (1. - t) * (1. - t);`
    : `t = fract(aS.x * 13.7 + uT * (1.1 + aS.y)); r = aP.w; vA = 1.;`}
  vec3 d = normalize(cameraPosition - (modelMatrix * vec4(p, 1.)).xyz), x = normalize(vec3(d.z, 0., -d.x)), y = ${fumee ? 'normalize(cross(d, x))' : 'vec3(0., 1., 0.)'};
  ${fumee ? 'float c = cos(s + t), n = sin(s + t); vec2 q = mat2(c, n, -n, c) * position.xy;' : 'vec2 q = vec2(position.x * .55, position.y + .5); p.xz += uVent * .03 * r * q.y;'}
  vec3 transformed = p + (x * q.x + y * q.y) * r * ${fumee ? '1.' : '(.75 + .5 * sin(uT * 7. + s * 5.) * .4 + aS.y * .5)'};
  vec4 mvPosition = modelViewMatrix * vec4(transformed, 1.);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const BRUIT = `float ha(vec2 q) { return fract(sin(dot(q, vec2(127.1, 311.7))) * 43758.5); }
float br(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(ha(i), ha(i + vec2(1., 0.)), f.x), mix(ha(i + vec2(0., 1.)), ha(i + 1.), f.x), f.y); }`;
const FIN = `
  #ifdef USE_FOG
    gl_FragColor.rgb = metBrume(gl_FragColor.rgb);
  #endif
  #if defined( TONE_MAPPING )
    gl_FragColor.rgb = toneMapping(gl_FragColor.rgb);
  #endif
  #include <colorspace_fragment>
}`;
const TETE = `#include <common>
#include <fog_pars_fragment>
uniform float uT, uJour; varying vec2 vU; varying float vA, vG; ${BRUIT}`;
const FF = `${TETE} void main() { vec2 p = vU; float n = br(vec2(p.x * 3. + vG * 40., p.y * 2.6 - uT * 2.4 + vG * 9.)) * .6 + br(vec2(p.x * 7. + vG * 9., p.y * 6. - uT * 4.)) * .4;
  float f = (1. - abs(p.x - .5) * 2. * (.8 + p.y)) * (1.15 - p.y) * 1.5 - n * (.35 + p.y); if (f < .06) discard; f = clamp(f, 0., 1.);
  gl_FragColor = vec4(mix(vec3(1.9, .32, .03), vec3(4.5, 2.4, .7), f * f) , smoothstep(.06, .4, f));${FIN}`;
const FS = `${TETE} void main() { vec2 p = vU - .5; float n = br(vU * 3.2 + vG * 30.) * .6 + br(vU * 7. + vG * 11.) * .4, r = length(p) * 2. + (n - .5) * .7; float a = (1. - smoothstep(.25, 1., r)) * vA * .6; if (a < .004) discard;
  gl_FragColor = vec4(mix(vec3(.16, .14, .125), vec3(.62, .56, .5), clamp(n * .9 + vA * .1, 0., 1.)) * uJour, a);${FIN}`;

function lot(n, fumee, u) {
  const g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1);
  g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv);
  const P = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4), S = new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2);
  P.setUsage(THREE.DynamicDrawUsage);
  let h = 1; const alea = () => (h = (h * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < n * 2; i++) S.array[i] = alea();
  g.setAttribute('aP', P); g.setAttribute('aS', S); g.instanceCount = 0;
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: VS(fumee), fragmentShader: fumee ? FS : FF, uniforms: u, fog: true, transparent: true, depthWrite: false, blending: fumee ? THREE.NormalBlending : THREE.AdditiveBlending, side: THREE.DoubleSide }));
  m.frustumCulled = false; m.renderOrder = fumee ? 8 : 7;
  return m;
}
export function ouvre(J, D, F) {
  ferme(J);
  const u = { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uT: { value: 0 }, uVent: { value: new THREE.Vector2() }, uJour: { value: 1 } };
  // cases rangées par heure d'arrivée : le front du moment est une plage de cette liste
  const ordre = []; for (let k = 0; k < F.t.length; k++) if (F.t[k] < Infinity) ordre.push(k);
  ordre.sort((a, b) => F.t[a] - F.t[b]);
  const g = new THREE.Group(), flammes = lot(NF, false, u), fumee = lot(NS, true, u);
  g.add(fumee, flammes);
  J.scene.add(g);
  G = { g, flammes, fumee, u, D, F, ordre: Uint32Array.from(ordre), dernier: NaN };
}
export function ferme(J) { if (!G) return; J.scene.remove(G.g); for (const m of [G.flammes, G.fumee]) { m.geometry.dispose(); m.material.dispose(); } G = null; }
export const ordre = () => G?.ordre;
/** film : l'heure montrée, ramenée à un film d'une minute ; t : secondes simulées ; vent : [km/h, vient de (degrés)] */
export function maj(J, film, t, vent) {
  if (!G) return;
  const { D, F, u } = G;
  J.monde.versScene(D.x0, D.y0, 0, G.g.position);
  u.uT.value = film;
  const a = ((vent[1] + 180) * Math.PI) / 180;
  u.uVent.value.set(Math.sin(a), -Math.cos(a)).multiplyScalar(vent[0] / 3.6);
  u.uJour.value = Math.min(1.3, J.soleil.intensity * 0.3 + 0.12);
  t = Math.round(t / 20) * 20; if (t === G.dernier) return; // par tranches fixes : la même heure donne le même front, qu'on avance ou qu'on recule
  G.dernier = t;
  const O = G.ordre; let b = O.length, i = 0;
  while (i < b) { const m = (i + b) >> 1; if (F.t[O[m]] <= t) i = m + 1; else b = m; }
  const fin = i, duree = 600; // une case flambe une dizaine de minutes ; la suite est de la braise
  let debut = fin; while (debut > 0 && F.t[O[debut - 1]] > t - duree) debut--;
  let voit = debut; while (voit > 0 && F.t[O[voit - 1]] > t - 4 * duree) voit--;
  const pose = (m, n, d, f, taille) => {
    const N = f - d, P = m.geometry.attributes.aP, par = Math.max(1, Math.min(4, Math.floor(n / Math.max(1, N)))), saut = Math.max(1, (N * par) / n); let q = 0;
    for (let s = 0; s < N * par && q < n; s += saut, q++) {
      const k = O[d + (Math.floor(s / par) % N)], r1 = ((k * 7919 + s * 131) % 997) / 997, r2 = ((k * 104729 + s * 37) % 991) / 991, x = ((k % D.nx) + r1) * D.dx, y = (((k / D.nx) | 0) + r2) * D.dx;
      P.setXYZW(q, x, Math.max(D.z[k], J.monde.solEn(D.x0 + x, D.y0 + y) || 0), -y, taille(k));
    }
    m.geometry.instanceCount = q; P.needsUpdate = true;
  };
  pose(G.flammes, NF, debut, fin, k => Math.max(1.5, F.L[k] * 1.6));
  pose(G.fumee, NS, voit, fin, k => 0.6 + Math.min(1.6, F.L[k] / 8));
}
