// Nappe d'eau d'un calcul : un maillage à la cote de l'eau. Le rivage n'est pas dessiné : il apparaît là où la nappe coupe le relief laser, plus fin que la maille du calcul.
import * as THREE from 'three';

let M = null; // { mesh, D, A, B, u }
const VS = /* glsl */ `
#include <common>
#include <fog_pars_vertex>
uniform highp sampler2D uA, uB; uniform float uMix; uniform vec2 uTaille; uniform float uPas;
varying vec4 vEau; varying vec2 vXy; varying float vMer;
void main() {
  vMer = position.z;
  ivec2 q = ivec2(position.xy);
  vec4 a = texelFetch(uA, q, 0), b = texelFetch(uB, q, 0);
  // r : cote, g : tirant d'eau, b : vitesse, a : 1 mouillé, 0,5 bord prolongé, 0 sec
  vec4 e = a.a < .25 ? b : b.a < .25 ? a : mix(a, b, uMix);
  if (a.a < .25) e.a *= uMix; if (b.a < .25) e.a *= 1. - uMix;
  vEau = e; vXy = (position.xy + .5) * uPas;
  vec3 transformed = vec3(vXy.x, e.r, -vXy.y);
  vec4 mvPosition = modelViewMatrix * vec4(transformed, 1.);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const FS = /* glsl */ `
#include <common>
#include <fog_pars_fragment>
uniform float uTemps, uAnalyse, uMer, uPas; uniform vec2 uTaille; uniform vec3 uSoleil, uClair; uniform vec4 uPal[6]; uniform float uSeuils[5];
varying vec4 vEau; varying vec2 vXy; varying float vMer;
float bruit(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  #define HA(q) fract(sin(dot(q, vec2(127.1, 311.7))) * 43758.5)
  return mix(mix(HA(i), HA(i + vec2(1., 0.)), f.x), mix(HA(i + vec2(0., 1.)), HA(i + 1.), f.x), f.y); }
float houle(vec2 p) { return bruit(p) * .55 + bruit(p * 2.3 + 7.) * .3 + bruit(p * 5.1) * .15; }
void main() {
  if (vEau.a < .3 || vEau.g < .02) discard;
  if (vMer > .5 && uMer < .9) discard; // la mer est déjà dessinée : seule l'eau qui gagne la terre se peint, sauf pour un tsunami, où la vague vient du large
  float d = vEau.g, v = vEau.b, loin = length(vBrume);
  vec3 vue = normalize((vec4(vBrume, 0.) * viewMatrix).xyz);
  vec2 p = vXy / 6. + vec2(uTemps * .35, uTemps * .22);
  float e = .35, f = 1. / (1. + loin / 900.);
  float h0 = houle(p); vec3 n = normalize(vec3((h0 - houle(p + vec2(e, 0.))) * (.5 + min(v, 4.) * .35) * f, 1., -(h0 - houle(p + vec2(0., e))) * (.5 + min(v, 4.) * .35) * f));
  // eau bleue partout, plus sombre quand elle est profonde : sur une carte, une eau brune se confond avec la terre
  vec3 c = mix(vec3(.10, .36, .82), vec3(.02, .12, .42), clamp(d / 4., 0., 1.));
  c *= .55 + .5 * max(dot(n, uSoleil), 0.);
  c *= uClair;
  float fr = .02 + .98 * pow(1. - max(dot(-vue, n), 0.), 5.);
  c = mix(c, brumeHorizon(reflect(vue, n)) * .9, fr * .35);
  c += uClair * pow(max(dot(reflect(vue, n), uSoleil), 0.), 90.) * .6;
  float ecume = smoothstep(1.6, 4., v) * smoothstep(.52, .75, houle(p * 1.7 + uTemps * .6)) * smoothstep(.1, .5, d);
  c = mix(c, uClair * .75, ecume * .7);
  float o = clamp(.72 + d * .3, 0., .96);
  if (uAnalyse > .5) {
    float q = uAnalyse > 1.5 ? v : d; int k = 0;
    for (int i = 0; i < 5; i++) if (q >= uSeuils[i]) k = i + 1;
    c = uPal[k].rgb * (.75 + .35 * dot(n, uSoleil)); o = uPal[k].a;
    // sur la mer elle-même, la profondeur ne dit rien : on montre son niveau pour un tsunami, rien pour une tempête
    if (uMer > 0. && vEau.r - d < -.4) { if (uMer < .9) discard; float ecart = vEau.r - .2; c = ecart > 0. ? vec3(.8, .93, 1.) : vec3(.06, .02, .22); o = .85 * smoothstep(.04, .5, abs(ecart)) * smoothstep(0., 12., min(min(vXy.x, uTaille.x * uPas - vXy.x), min(vXy.y, uTaille.y * uPas - vXy.y)) / uPas); }
  }
  vec2 au = min(vXy, uTaille * uPas - vXy) / uPas; float large = smoothstep(0., 12., min(au.x, au.y)); // le bord du calcul s'efface
  if (uAnalyse < .5) o *= large * (1. - min(1., uMer / .75) * smoothstep(2., 7., d) * (1. - smoothstep(.25, .8, v)));
  gl_FragColor = vec4(c, o * smoothstep(.3, .6, vEau.a + .3));
  #ifdef USE_FOG
    gl_FragColor.rgb = metBrume(gl_FragColor.rgb);
  #endif
  #if defined( TONE_MAPPING )
    gl_FragColor.rgb = toneMapping(gl_FragColor.rgb);
  #endif
  #include <colorspace_fragment>
}`;

/** lit : cote du fond utilisée par le calcul (Float32Array). mer : 1 pour une eau de mer. */
export function ouvre(J, D, { mer = 0 } = {}) {
  ferme(J);
  const { nx, ny } = D,
    pos = new Float32Array(nx * ny * 3),
    ind = new Uint32Array((nx - 1) * (ny - 1) * 6);
  for (let k = 0; k < nx * ny; k++) { pos[k * 3] = k % nx; pos[k * 3 + 1] = (k / nx) | 0; pos[k * 3 + 2] = D.mer?.[k] ? 1 : 0; }
  let q = 0;
  for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) { const k = j * nx + i; ind[q++] = k; ind[q++] = k + 1; ind[q++] = k + nx; ind[q++] = k + 1; ind[q++] = k + nx + 1; ind[q++] = k + nx; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(new THREE.BufferAttribute(ind, 1));
  const tex = () => {
    const t = new THREE.DataTexture(new Uint16Array(nx * ny * 4), nx, ny, THREE.RGBAFormat, THREE.HalfFloatType);
    t.magFilter = t.minFilter = THREE.NearestFilter;
    t.needsUpdate = true;
    return t;
  };
  const A = { t: tex(), n: -1 }, B = { t: tex(), n: -1 };
  const u = { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uA: { value: A.t }, uB: { value: B.t }, uMix: { value: 0 }, uTaille: { value: new THREE.Vector2(nx, ny) }, uPas: { value: D.dx }, uTemps: { value: 0 }, uAnalyse: { value: 0 }, uMer: { value: mer },
    uSoleil: { value: J.dirSoleil }, uClair: { value: new THREE.Color(1, 1, 1) }, uPal: { value: Array.from({ length: 6 }, () => new THREE.Vector4(0, 0, 0, 0)) }, uSeuils: { value: [0.5, 1, 2, 4, 1e9] } };
  const m = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: u, fog: true, transparent: true, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(g, m);
  mesh.name = 'nappe';
  mesh.frustumCulled = false;
  mesh.renderOrder = 5;
  J.scene.add(mesh);
  M = { mesh, D, A, B, u, tampon: new Float32Array(nx * ny), bord: new Uint8Array(nx * ny) };
  return M;
}
export function ferme(J) {
  if (!M) return;
  J.scene.remove(M.mesh);
  M.mesh.geometry.dispose();
  M.mesh.material.dispose();
  M.A.t.dispose();
  M.B.t.dispose();
  M = null;
}
/** Écrit une image du calcul dans une texture. im : { h: Uint16Array (cm), v: Uint8Array (dm/s) } */
function ecris(cote, im, lit) {
  const { nx, ny } = M.D, a = cote.t.image.data, H = THREE.DataUtils.toHalfFloat, S = M.bord, E = M.tampon, N = nx * ny;
  for (let k = 0; k < N; k++) { const h = im.h[k]; S[k] = h > 3 ? 1 : 0; E[k] = lit[k] + h / 100; }
  // la nappe se prolonge de deux cases sous le terrain voisin, à la cote de l'eau : c'est le relief fin qui dessine le bord
  for (let r = 2; r < 5; r++)
    for (let k = 0; k < N; k++) {
      if (S[k]) continue;
      const i = k % nx;
      let s = 0, n = 0;
      for (const [m, ok] of [[k - 1, i > 0], [k + 1, i < nx - 1], [k - nx, k >= nx], [k + nx, k < N - nx]]) if (ok && S[m] && S[m] < r) { s += E[m]; n++; }
      if (n) { E[k] = s / n; S[k] = r; }
    }
  for (let k = 0; k < N; k++) {
    const q = k * 4, s = S[k];
    if (!s) { a[q + 3] = 0; continue; }
    a[q] = H(E[k]);
    a[q + 1] = H(s === 1 ? im.h[k] / 100 : 0.05);
    a[q + 2] = H(s === 1 ? im.v[k] / 10 : 0);
    a[q + 3] = H(s === 1 ? 1 : s < 4 ? 0.6 : 0); // l'anneau du dehors garde une cote juste mais ne se voit pas
  }
  cote.t.needsUpdate = true;
}
/** La mer et ses abords déjà mouillés au départ : au pied d'une falaise, une case à cheval sur la côte est de la mer, pas de l'eau qui monte. */
function marqueLaMer(im) {
  const { nx, ny, mer } = M.D, p = M.mesh.geometry.attributes.position, N = nx * ny; M.marquee = true; if (!mer) return;
  let bord = []; for (let k = 0; k < N; k++) if (mer[k]) bord.push(k);
  for (let r = 0; r < 3; r++) { const suite = []; for (const k of bord) { const i = k % nx; for (const [q, ok] of [[k - 1, i > 0], [k + 1, i < nx - 1], [k - nx, k >= nx], [k + nx, k < N - nx]]) if (ok && !p.array[3 * q + 2] && im.h[q] > 5) { p.array[3 * q + 2] = 1; suite.push(q); } } bord = suite; }
  p.needsUpdate = true;
}
/** images : liste triée par t ; t : heure du calcul (s). */
export function montre(images, lit, t) {
  if (!M || !images.length) return;
  if (!M.marquee) marqueLaMer(images[0]);
  let i = 0, f = images.length - 1;
  while (i < f) { const m = (i + f + 1) >> 1; if (images[m].t <= t) i = m; else f = m - 1; }
  const j = Math.min(images.length - 1, i + 1);
  // chaque image reste dans sa texture : on n'écrit que la nouvelle
  let A = M.A, B = M.B;
  if (B.n === images[i] || A.n === images[j]) [A, B] = [B, A];
  if (A.n !== images[i]) { ecris(A, images[i], lit); A.n = images[i]; }
  if (B.n !== images[j]) { ecris(B, images[j], lit); B.n = images[j]; }
  M.A = A; M.B = B;
  M.u.uA.value = A.t;
  M.u.uB.value = B.t;
  M.u.uMix.value = i === j ? 0 : Math.min(1, Math.max(0, (t - images[i].t) / (images[j].t - images[i].t)));
}
/** mode : 0 aspect réel, 1 hauteur, 2 vitesse ; seuils et couleurs [hexa, opacité]. */
export function analyse(mode, seuils = [], couleurs = []) {
  if (!M) return;
  M.u.uAnalyse.value = mode;
  const c = new THREE.Color();
  if (mode) {
    M.u.uSeuils.value = [0, 1, 2, 3, 4].map(i => seuils[i] ?? 1e9);
    couleurs.forEach(([h, a], i) => { c.set(h); M.u.uPal.value[i].set(c.r, c.g, c.b, a); });
  }
}
export const visible = v => { if (M) M.mesh.visible = v; };
/** film : l'heure montrée, ramenée à un film d'une minute. Les vagues n'en dépendent que d'elle. */
export function maj(J, film) {
  if (!M) return;
  M.u.uTemps.value = film;
  J.monde.versScene(M.D.x0, M.D.y0, 0, M.mesh.position);
  const s = J.soleil;
  M.u.uClair.value.copy(s.color).multiplyScalar(Math.min(1.6, s.intensity * 0.35 + 0.15));
}
