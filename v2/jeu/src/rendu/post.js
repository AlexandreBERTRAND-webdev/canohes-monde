// Domaine Lointain et ciel : finitions de l'image, sur ordinateur seulement (niveaux 2 et 3) : occlusion ambiante, halo doux des lumières fortes,
// accommodation de l'oeil, courbe de rendu, lissage des bords et netteté.
// Aux niveaux 0 et 1 tout est coupé : les scènes vont droit à l'écran avec le lissage de la carte graphique, et la même courbe est appliquée dans chaque matière.
import * as THREE from 'three';
import { GLSL_COURBE } from './brume.js';

const P = { rt: null, ldr: null, ao: null, ao2: null, oeil: null, neuf: true, halo: [], quad: null, cam: null, m: {}, w: 0, h: 0 };
export const actif = J => (J.qualite.finitions ?? J.qualite.niveau) > 1; // finitions : voir regleQualite (scene.js)

const VS = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const passe = (fs, uniforms, plus = {}) =>
  new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms, depthTest: false, depthWrite: false, toneMapped: false, ...plus });

const PROFONDEUR = /* glsl */ `
uniform sampler2D tProf; uniform vec4 uProj; uniform vec2 uPlan; // 1/P00, 1/P11 ; proche, loin
varying vec2 vUv;
// distance le long du regard ; 1e6 là où la scène proche n'a rien dessiné
float dist(vec2 p) {
  float z = texture2D(tProf, p).r;
  #ifdef INVERSE
    if (z <= 0.) return 1e6; return uPlan.x * uPlan.y / (uPlan.x + z * (uPlan.y - uPlan.x));
  #else
    if (z >= 1.) return 1e6; return uPlan.x * uPlan.y / (uPlan.y - z * (uPlan.y - uPlan.x));
  #endif
}
vec3 point(vec2 p, float d) { return vec3((p * 2. - 1.) * uProj.xy * d, -d); }
`;

// Occlusion ambiante : douze lectures en spirale, un pixel sur deux dans un rayon court (creux, bords de trottoir, bas de caisse), l'autre dans un rayon long (pied des murs,
// sous les arbres) ; le flou mélange les deux. Normale tirée de la profondeur. Rend l'occlusion et la distance (pour le flou).
const OCCLUSION = /* glsl */ `
${PROFONDEUR}
uniform vec2 uPas; uniform float uRayon;
void main() {
  float d = dist(vUv);
  if (d > 220.) { gl_FragColor = vec4(1., 1., 0., 1.); return; }
  vec3 p = point(vUv, d);
  vec2 x = vec2(uPas.x, 0.), y = vec2(0., uPas.y);
  vec3 a = point(vUv + x, dist(vUv + x)) - p, b = p - point(vUv - x, dist(vUv - x));
  vec3 c = point(vUv + y, dist(vUv + y)) - p, e = p - point(vUv - y, dist(vUv - y));
  vec3 n = normalize(cross(abs(a.z) < abs(b.z) ? a : b, abs(c.z) < abs(e.z) ? c : e));
  float large = mod(floor(gl_FragCoord.x) + floor(gl_FragCoord.y), 2.), R = uRayon * mix(.65, 2.6, large);
  float r = clamp(R / (d * uProj.y) * .5, uPas.y * 3., .22), o = 0.;
  float tour = 6.2832 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
  for (int i = 0; i < 12; i++) {
    float k = (float(i) + .5) / 12., t = tour + float(i) * 2.399963;
    vec2 q = vUv + vec2(cos(t) * uProj.y / uProj.x, sin(t)) * r * k;
    vec3 v = point(q, dist(q)) - p;
    float l = length(v) + 1e-4;
    o += max(0., dot(n, v) / l - .08 - d * .0006) * (1. - smoothstep(R * .5, R * 1.6, l));
  }
  gl_FragColor = vec4(1. - min(1., o / 12. * 2.5), d / 255., 0., 1.);
}`;
const FLOU_AO = /* glsl */ `
uniform sampler2D tAo; uniform vec2 uDir; varying vec2 vUv;
void main() {
  vec2 c = texture2D(tAo, vUv).rg;
  float s = c.r, p = 1.;
  for (int i = -3; i <= 3; i++) {
    if (i == 0) continue;
    vec2 q = texture2D(tAo, vUv + uDir * float(i)).rg;
    float w = exp(-abs(q.g - c.g) * 255. / (.15 + c.g * 6.)) * (1. - abs(float(i)) * .2);
    s += q.r * w;
    p += w;
  }
  gl_FragColor = vec4(s / p, c.g, 0., 1.);
}`;
// Halo : on ne garde que ce qui dépasse le blanc, on réduit, on élargit.
const REDUIT = /* glsl */ `
uniform sampler2D tIm; uniform vec2 uPas; uniform float uSeuil; varying vec2 vUv;
vec3 lit(vec2 d) {
  vec3 c = min(texture2D(tIm, vUv + d * uPas).rgb, vec3(24.)); if (!(c.r + c.g + c.b < 80.)) c = vec3(0.);   // un pixel sans valeur ne fait pas de halo
  float l = max(c.r, max(c.g, c.b));
  return c * (uSeuil > 0. ? max(0., l - uSeuil) / max(l, 1e-3) : 1.);
}
void main() {
  vec3 coins = lit(vec2(-1.)) + lit(vec2(1.)) + lit(vec2(-1., 1.)) + lit(vec2(1., -1.));
  gl_FragColor = vec4((lit(vec2(0.)) * 4. + coins) / 8., 1.);
}`;
const ELARGIT = /* glsl */ `
uniform sampler2D tIm, tAutre; uniform vec2 uPas; varying vec2 vUv;
void main() {
  vec3 c = vec3(0.);
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++)
    c += texture2D(tIm, vUv + vec2(i, j) * uPas).rgb * float((2 - abs(i)) * (2 - abs(j)));
  gl_FragColor = vec4(c / 16. * .8 + texture2D(tAutre, vUv).rgb, 1.);
}`;
// Accommodation de l'oeil : luminance moyenne de l'image (64 points, ciel exclu), suivie en douceur dans une image d'un seul pixel. Une rue à l'ombre s'éclaircit.
const OEIL = /* glsl */ `
${PROFONDEUR}
uniform sampler2D tIm, tAvant; uniform float uVite;
void main() {
  float s = 0., n = 0.;
  for (int j = 0; j < 8; j++) for (int i = 0; i < 8; i++) {
    vec2 q = (vec2(i, j) + .5) / 8.;
    float p = dist(q) > 1e5 ? .12 : 1. - .5 * abs(q.x - .5);
    s += log(clamp(dot(texture2D(tIm, q).rgb, vec3(.2126, .7152, .0722)), .004, 4.)) * p;
    n += p;
  }
  float v = exp(s / n), a = texture2D(tAvant, vec2(.5)).r;
  gl_FragColor = vec4(a > 0. ? mix(a, v, uVite) : v, 0., 0., 1.);
}`;
// Lissage des bords (FXAA) et netteté : feuillages et pointillés s'adoucissent, les textures gardent leur grain. La luminance est dans le canal alpha.
const NET = /* glsl */ `
uniform sampler2D tIm; uniform vec2 uPas; varying vec2 vUv;
void main() {
  vec4 m = texture2D(tIm, vUv);
  float a = texture2D(tIm, vUv + vec2(-1., -1.) * uPas).a, b = texture2D(tIm, vUv + vec2(1., -1.) * uPas).a;
  float c = texture2D(tIm, vUv + vec2(-1., 1.) * uPas).a, d = texture2D(tIm, vUv + uPas).a;
  float mn = min(m.a, min(min(a, b), min(c, d))), mx = max(m.a, max(max(a, b), max(c, d))), ecart = mx - mn;
  vec3 col = m.rgb;
  if (ecart > max(.035, mx * .11)) {
    vec2 v = vec2(-((a + b) - (c + d)), (a + c) - (b + d));
    float red = max((a + b + c + d) * .03125, .0078);
    v = clamp(v / (min(abs(v.x), abs(v.y)) + red), -5., 5.) * uPas;
    vec3 A = .5 * (texture2D(tIm, vUv - v / 6.).rgb + texture2D(tIm, vUv + v / 6.).rgb);
    vec3 B = A * .5 + .25 * (texture2D(tIm, vUv - v * .5).rgb + texture2D(tIm, vUv + v * .5).rgb);
    float l = dot(B, vec3(.299, .587, .114));
    col = mix(m.rgb, l < mn || l > mx ? A : B, .75); // un quart de l'image nette : les plaques et les panneaux restent lisibles
  } else {
    vec3 autour = texture2D(tIm, vUv + vec2(uPas.x, 0.)).rgb + texture2D(tIm, vUv - vec2(uPas.x, 0.)).rgb + texture2D(tIm, vUv + vec2(0., uPas.y)).rgb + texture2D(tIm, vUv - vec2(0., uPas.y)).rgb;
    col = clamp(col + (col - autour * .25) * .38, 0., 1.);
  }
  col += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5) / 255.;
  gl_FragColor = vec4(col, 1.);
}`;
const FINALE = /* glsl */ `
${PROFONDEUR}
uniform sampler2D tIm, tAo, tHalo, tOeil; uniform float toneMappingExposure, uAo;
${GLSL_COURBE}
void main() {
  vec3 c = min(texture2D(tIm, vUv).rgb, vec3(64.));
  float ao = texture2D(tAo, vUv).r, d = dist(vUv), l = dot(c, vec3(.3, .59, .11));
  ao = mix(1., ao, uAo * (1. - smoothstep(90., 210., d)));
  // une surface en plein soleil garde sa lumière directe ; dans les creux, la lumière renvoyée par le sol reste chaude
  float o = mix(ao, 1., .45 * smoothstep(.30, 1., l));
  c *= vec3(o, o * mix(.97, 1., o), o * mix(.93, 1., o));
  c += texture2D(tHalo, vUv).rgb * vec3(.150, .135, .115);
  c *= clamp(pow(.17 / max(texture2D(tOeil, vec2(.5)).r, 1e-3), .42), .84, 1.4);
  c = CustomToneMapping(c);
  vec2 v = vUv - .5; c *= 1. - .20 * smoothstep(.22, .80, dot(v, v) * 1.7);  // coins un rien plus sombres
  c = mix(c * 12.92, 1.055 * pow(max(c, vec3(1e-5)), vec3(.41666)) - .055, step(vec3(.0031308), c));
  gl_FragColor = vec4(c, dot(c, vec3(.299, .587, .114)));
}`;

function prepare(J) {
  const inverse = J.renderer.capabilities.reversedDepthBuffer ? { INVERSE: '' } : {},
    v2 = () => ({ value: new THREE.Vector2() });
  const prof = { tProf: { value: null }, uProj: { value: new THREE.Vector4() }, uPlan: v2() };
  P.prof = prof;
  P.m.ao = passe(OCCLUSION, { ...prof, uPas: v2(), uRayon: { value: 1.6 } }, { defines: inverse });
  P.m.flou = passe(FLOU_AO, { tAo: { value: null }, uDir: v2() });
  P.m.reduit = passe(REDUIT, { tIm: { value: null }, uPas: v2(), uSeuil: { value: 0 } });
  P.m.elargit = passe(ELARGIT, { tIm: { value: null }, tAutre: { value: null }, uPas: v2() });
  P.m.fin = passe(
    FINALE,
    {
      ...prof,
      tIm: { value: null },
      tAo: { value: null },
      tHalo: { value: null },
      tOeil: { value: null },
      toneMappingExposure: { value: 1 },
      uAo: { value: 1 },
    },
    { defines: inverse },
  );
  P.m.oeil = passe(OEIL, { ...prof, tIm: { value: null }, tAvant: { value: null }, uVite: { value: 1 } }, { defines: inverse });
  P.m.net = passe(NET, { tIm: { value: null }, uPas: v2() });
  const un = () => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false });
  P.oeil = [un(), un()];
  P.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), P.m.fin);
  P.quad.frustumCulled = false;
  P.sc = new THREE.Scene();
  P.sc.add(P.quad);
  P.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
}

/** Compile les passes de finition à l'avance. */
export function compile(J) {
  if (!P.quad) return null;
  const L = [];
  for (const m of Object.values(P.m)) {
    P.quad.material = m;
    J.renderer.setRenderTarget(m === P.m.net ? null : P.rt);
    L.push(J.renderer.compileAsync(P.sc, P.cam));
  }
  J.renderer.setRenderTarget(null);
  return Promise.all(L);
}

function libere() {
  for (const t of [P.rt, P.ldr, P.ao, P.ao2, ...P.halo])
    if (t) {
      t.depthTexture?.dispose();
      t.dispose();
    }
  P.rt = P.ldr = P.ao = P.ao2 = null;
  P.halo = [];
}

/** (Re)crée les images internes. echelle : résolution dynamique. */
export function taille(J, echelle) {
  libere();
  if (!actif(J)) return;
  if (!P.quad) prepare(J);
  const s = J.renderer.getDrawingBufferSize(new THREE.Vector2()),
    w = Math.max(16, Math.round(s.x * echelle)),
    h = Math.max(16, Math.round(s.y * echelle)),
    lin = { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false };
  P.w = w;
  P.h = h;
  P.rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: 4, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  P.rt.depthTexture = new THREE.DepthTexture(w, h, J.renderer.capabilities.reversedDepthBuffer ? THREE.FloatType : THREE.UnsignedIntType);
  P.rt.depthTexture.minFilter = P.rt.depthTexture.magFilter = THREE.NearestFilter;
  const a = Math.ceil(w / 2),
    b = Math.ceil(h / 2);
  P.ldr = new THREE.WebGLRenderTarget(w, h, lin);
  P.ao = new THREE.WebGLRenderTarget(a, b, lin);
  P.ao2 = new THREE.WebGLRenderTarget(a, b, lin);
  const demi = k => new THREE.WebGLRenderTarget(Math.max(4, Math.ceil(w / k)), Math.max(4, Math.ceil(h / k)), { ...lin, type: THREE.HalfFloatType });
  for (let i = 0, k = 4; i < 4; i++, k *= 2) P.halo.push(demi(k), demi(k));
}

/** Image où dessiner les deux scènes, ou null (droit à l'écran). */
export function debut(J) {
  if (!actif(J) || !P.rt) return null;
  P.rt.resolveDepthBuffer = false; // la profondeur du lointain ne sert à rien
  return P.rt;
}

function trace(r, m, cible, u) {
  for (const k in u) {
    const x = m.uniforms[k];
    if (Array.isArray(u[k])) x.value.set(...u[k]);
    else x.value = u[k];
  }
  P.quad.material = m;
  r.setRenderTarget(cible);
  r.render(P.sc, P.cam);
}

export function fin(J) {
  const r = J.renderer,
    c = J.camera,
    e = c.projectionMatrix.elements,
    pr = P.prof;
  pr.tProf.value = P.rt.depthTexture;
  pr.uProj.value.set(1 / e[0], 1 / e[5], 0, 0);
  pr.uPlan.value.set(c.near, c.far);
  const a = [1 / P.ao.width, 1 / P.ao.height];
  trace(r, P.m.ao, P.ao, { uPas: a });
  trace(r, P.m.flou, P.ao2, { tAo: P.ao.texture, uDir: [a[0], 0] });
  trace(r, P.m.flou, P.ao, { tAo: P.ao2.texture, uDir: [0, a[1]] });
  // halo : 1/4, 1/8, 1/16, 1/32, puis retour
  let src = P.rt.texture,
    sw = P.w,
    sh = P.h;
  for (let i = 0; i < 4; i++) {
    const t = P.halo[i * 2];
    trace(r, P.m.reduit, t, { tIm: src, uPas: [1 / sw, 1 / sh], uSeuil: i ? 0 : 1.6 });
    src = t.texture;
    sw = t.width;
    sh = t.height;
  }
  for (let i = 2; i >= 0; i--) {
    const t = P.halo[i * 2 + 1];
    trace(r, P.m.elargit, t, { tIm: src, tAutre: P.halo[i * 2].texture, uPas: [1 / sw, 1 / sh] });
    src = t.texture;
    sw = t.width;
    sh = t.height;
  }
  // l'oeil s'habitue en une seconde environ ; tout de suite à la première image et quand l'appareil est très lent
  const dt = J.dtReel || 0.016;
  P.oeil.reverse();
  trace(r, P.m.oeil, P.oeil[0], { tIm: P.rt.texture, tAvant: P.oeil[1].texture, uVite: P.neuf || dt > 0.25 ? 1 : 1 - Math.exp(-dt * 1.6) });
  P.neuf = false;
  trace(r, P.m.fin, P.ldr, { tIm: P.rt.texture, tAo: P.ao.texture, tHalo: src, tOeil: P.oeil[0].texture, toneMappingExposure: r.toneMappingExposure });
  trace(r, P.m.net, null, { tIm: P.ldr.texture, uPas: [1 / P.w, 1 / P.h] });
}
