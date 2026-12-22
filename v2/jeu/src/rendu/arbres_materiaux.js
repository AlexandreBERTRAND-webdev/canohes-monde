// Matériaux de la végétation : feuillage instancié (près), imposteurs (loin), atlas de feuilles et photographie des imposteurs au démarrage.
import * as THREE from 'three';
import { pixels } from './terrain.js';
import { ESSENCES } from './arbres_modeles.js';

export const U = { uT: { value: 0 }, uOeil: { value: new THREE.Vector3() } };
const VUES = 4,
  PAS_VUE = (27 * Math.PI) / 180,
  COL = 8,
  MARGE = 1.16; // 4 hauteurs de regard : 0, 27, 54 et 81 degrés

/** Atlas de feuilles avec ses réductions : à chaque niveau on garde la même part de feuilles visibles, sinon les arbres maigrissent au loin. */
export async function atlasFeuilles() {
  const [c, a] = await Promise.all([pixels('textures/nature/feuilles.jpg'), pixels('textures/nature/feuilles_a.png')]),
    n = c.width,
    cases = 4;
  let d = new Uint8Array(c.data.buffer.slice(0)),
    t = n;
  for (let i = 0; i < d.length; i += 4) d[i + 3] = a.data[i];
  const part = (d, t, i, j, s) => {
    const k = t / cases;
    let v = 0;
    for (let y = j * k; y < (j + 1) * k; y++) for (let x = i * k; x < (i + 1) * k; x++) if (d[(y * t + x) * 4 + 3] > s) v++;
    return v / (k * k);
  };
  const vise = [];
  for (let j = 0; j < cases; j++) for (let i = 0; i < cases; i++) vise.push(part(d, t, i, j, 127));
  // lignes inversées : v = 0 en bas, comme les coordonnées calculées par Forme.uv
  const retourne = (d, t) => {
    const r = new Uint8Array(d.length);
    for (let y = 0; y < t; y++) r.set(d.subarray(y * t * 4, (y + 1) * t * 4), (t - 1 - y) * t * 4);
    return r;
  };
  const mips = [{ data: retourne(d, t), width: t, height: t }];
  while (t > 1) {
    const m = t >> 1,
      e = new Uint8Array(m * m * 4);
    for (let y = 0; y < m; y++)
      for (let x = 0; x < m; x++)
        for (let k = 0; k < 4; k++) {
          const o = (y * 2 * t + x * 2) * 4 + k;
          e[(y * m + x) * 4 + k] = (d[o] + d[o + 4] + d[o + t * 4] + d[o + t * 4 + 4] + 2) >> 2;
        }
    d = e;
    t = m;
    let f = e;
    if (t >= 32) {
      f = e.slice();
      const k = t / cases;
      for (let j = 0; j < cases; j++)
        for (let i = 0; i < cases; i++) {
          let lo = 4,
            hi = 250;
          for (let q = 0; q < 7; q++) {
            const s = (lo + hi) / 2;
            part(e, t, i, j, s) > vise[j * cases + i] ? (lo = s) : (hi = s);
          }
          const g = 127 / ((lo + hi) / 2);
          for (let y = j * k; y < (j + 1) * k; y++)
            for (let x = i * k; x < (i + 1) * k; x++) {
              const o = (y * t + x) * 4 + 3;
              f[o] = Math.min(255, e[o] * g);
            }
        }
    }
    mips.push({ data: retourne(f, t), width: t, height: t });
  }
  const tx = new THREE.DataTexture(mips[0].data, n, n);
  tx.mipmaps = mips;
  tx.colorSpace = THREE.SRGBColorSpace;
  tx.generateMipmaps = false;
  tx.minFilter = THREE.LinearMipmapLinearFilter;
  tx.magFilter = THREE.LinearFilter;
  tx.anisotropy = 2;
  tx.needsUpdate = true;
  tx.userData.partage = true;
  return tx;
}

const OUTILS = /* glsl */ `
uniform float uT; uniform vec3 uOeil; uniform vec4 uFondu;   // début, largeur du fondu, fin, largeur
varying vec3 vTeinte; varying float vPres;
// part des pixels déjà passés au modèle suivant (0 près, 1 loin)
float passe(float d, float b, float l) { return smoothstep(b - l, b, d); }
vec3 couleurArbre(float c) { float a = floor(c / 16.) / 15., b = mod(c, 16.) / 15.; return vec3(1. + .30 * (b - .45), 1. + .05 * (b - .45), 1. - .30 * (b - .45)) * (.80 + .46 * a); }
`;

const SOMMET_PROCHE = /* glsl */ `
float ca = cos(aP.w), sa = sin(aP.w); mat2 tour = mat2(ca, -sa, sa, ca);
vec3 pied = (modelMatrix * vec4(aP.xyz, 1.)).xyz; float dOeil = distance(pied, uOeil), rang = fract(souple.y + fract(aP.x * .371 + aP.z * .737));
bool cache = (uFondu.x > 0. && rang >= passe(dOeil, uFondu.x, uFondu.y)) || rang < passe(dOeil, uFondu.z, uFondu.w);
`;
const PLACE = /* glsl */ `
vec3 transformed = vec3(position.x * aQ.y, position.y * aQ.x, position.z * (aQ.w > 0. ? aQ.w : aQ.y)) + coin * sqrt(aQ.x * aQ.y);
transformed.xz = tour * transformed.xz;
float phase = pied.x * .11 + pied.z * .07; float vent = (sin(uT * 1.1 + phase) + .5 * sin(uT * 2.7 + phase * 2.3)) * .012 * aQ.x + sin(uT * 4.3 + phase * 5. + position.x * 23. + position.y * 17.) * .012;
transformed.x += vent * souple.x; transformed.z += vent * .6 * souple.x;
transformed += aP.xyz; if (cache) transformed = vec3(0., -9999., 0.);
vTeinte = teinte * couleurArbre(aQ.z); vPres = aQ.x < 2.2 ? .5 : 1.;    // vigne et buissons cachent moins : effacés de moins loin
`;

/** Matériau de feuillage instancié, et son double pour les ombres. fondu = [début, largeur, fin, largeur]. */
export function materiauFeuillage(atlas, fondu) {
  const uFondu = { value: new THREE.Vector4(...fondu) },
    u = { ...U, uFondu };
  const attr = '#include <common>\nattribute vec4 aP, aQ; attribute vec3 teinte, coin; attribute vec2 souple;\n' + OUTILS;
  const decoupe = !atlas.userData.opaque,
    m = new THREE.MeshLambertMaterial({ map: atlas, alphaTest: decoupe ? 0.5 : 0, side: decoupe ? THREE.DoubleSide : THREE.FrontSide });
  m.userData.partage = true;
  m.userData.uFondu = uFondu;
  m.customProgramCacheKey = () => 'feuillage' + decoupe;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', attr)
      .replace(
        '#include <beginnormal_vertex>',
        SOMMET_PROCHE +
          'vec3 objectNormal = vec3(normal.x / aQ.y, normal.y / aQ.x, normal.z / aQ.y); objectNormal.xz = tour * objectNormal.xz; objectNormal = normalize(objectNormal);',
      )
      .replace('#include <begin_vertex>', PLACE);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vTeinte; varying float vPres;')
      .replace(
        '#include <map_fragment>',
        // un feuillage collé à la caméra s'efface en pointillé : la voiture reste visible sous les arbres
        `#include <map_fragment>
        if (length(vViewPosition) < vPres * (3.6 + 2.2 * fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(.0671, .00584)))))) discard;
        diffuseColor.rgb *= vTeinte;`,
      )
      .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); float faceDirection = 1.; vec3 nonPerturbedNormal = normal;')
      // lumière qui traverse les feuilles : le côté à l'ombre n'est jamais noir
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n reflectedLight.indirectDiffuse += diffuseColor.rgb * .10;');
  };
  const o = new THREE.MeshDepthMaterial({ map: atlas, alphaTest: decoupe ? 0.5 : 0, side: THREE.DoubleSide });
  o.userData.partage = true;
  o.customProgramCacheKey = () => 'feuillage-ombre' + decoupe;
  o.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', attr).replace('#include <begin_vertex>', SOMMET_PROCHE + PLACE);
  };
  m.userData.ombre = o;
  return m;
}

/** Photographie chaque essence sous quatre hauteurs de regard, puis réduit de moitié en gardant la couleur des feuilles sous la transparence. */
export function photographie(J, atlas, modeles, cote = 128) {
  const r = J.renderer,
    n = ESSENCES.length * VUES,
    lig = Math.ceil(n / COL),
    grand = cote * 2;
  const g = new THREE.WebGLRenderTarget(COL * grand, lig * grand, { magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter }),
    p = new THREE.WebGLRenderTarget(COL * cote, lig * cote, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
  const scene = new THREE.Scene(),
    cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 20),
    taille = new THREE.Vector2(1, 1);
  const mat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { map: { value: atlas }, taille: { value: taille } },
    vertexShader:
      'attribute vec3 teinte, coin; varying vec2 vUv; varying vec3 vT; uniform vec2 taille; void main() { vUv = uv; vT = teinte; gl_Position = projectionMatrix * viewMatrix * vec4(position * vec3(taille.y, taille.x, taille.y) + coin * sqrt(taille.x * taille.y), 1.); }',
    fragmentShader:
      'uniform sampler2D map; varying vec2 vUv; varying vec3 vT; void main() { vec4 c = texture2D(map, vUv); if (c.a < .5) discard; gl_FragColor = vec4(pow(clamp(c.rgb * vT, 0., 1.), vec3(1. / 2.2)), 1.); }',
  });
  const m = new THREE.Mesh(new THREE.BufferGeometry(), mat);
  m.frustumCulled = false;
  scene.add(m);
  const av = { rt: r.getRenderTarget(), ac: r.autoClear, coul: r.getClearColor(new THREE.Color()), al: r.getClearAlpha(), tm: r.toneMapping };
  r.autoClear = false;
  r.toneMapping = THREE.NoToneMapping;
  r.setClearColor(0x000000, 0);
  r.setRenderTarget(g);
  r.clear();
  ESSENCES.forEach((e, i) => {
    m.geometry = modeles[i];
    taille.set(1, e.forme);
    for (let k = 0; k < VUES; k++) {
      const j = i * VUES + k,
        x = (j % COL) * grand,
        y = Math.floor(j / COL) * grand,
        a = k * PAS_VUE,
        H = ((Math.cos(a) + e.forme * Math.sin(a)) * MARGE) / 2,
        L = (e.forme * MARGE) / 2;
      cam.left = -L;
      cam.right = L;
      cam.top = H;
      cam.bottom = -H;
      cam.updateProjectionMatrix();
      cam.position.set(0, 0.5 + 5 * Math.sin(a), 5 * Math.cos(a));
      cam.up.set(0, 1, 0);
      cam.lookAt(0, 0.5, 0);
      cam.updateMatrixWorld();
      g.viewport.set(x, y, grand, grand);
      g.scissor.set(x, y, grand, grand);
      g.scissorTest = true;
      r.setRenderTarget(g);
      r.render(scene, cam);
    }
  });
  // réduction : couleur moyenne pondérée par la transparence, élargie autour du feuillage
  const reduit = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: { t: { value: g.texture }, px: { value: new THREE.Vector2(1 / g.width, 1 / g.height) } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: `uniform sampler2D t; uniform vec2 px; varying vec2 vUv; void main() { vec4 s = vec4(0.), l = vec4(0.); for (int i = -5; i <= 5; i++) for (int j = -5; j <= 5; j++) { vec4 c = texture2D(t, vUv + px * (vec2(float(i), float(j)) * 1.5)); l += vec4(c.rgb * c.a, c.a); }
      for (int i = 0; i < 2; i++) for (int j = 0; j < 2; j++) { vec4 c = texture2D(t, vUv + px * (vec2(float(i), float(j)) - .5)); s += vec4(c.rgb * c.a, c.a); }
      vec3 rgb = s.a > .5 ? s.rgb / s.a : l.a > .01 ? l.rgb / l.a : vec3(.42, .47, .30); gl_FragColor = vec4(rgb, s.a / 4.); }`,
    }),
  );
  reduit.frustumCulled = false;
  const s2 = new THREE.Scene();
  s2.add(reduit);
  r.setRenderTarget(p);
  r.clear();
  r.render(s2, cam);
  r.setRenderTarget(av.rt);
  r.autoClear = av.ac;
  r.toneMapping = av.tm;
  r.setClearColor(av.coul, av.al);
  g.dispose();
  mat.dispose();
  reduit.material.dispose();
  reduit.geometry.dispose();
  p.texture.userData.partage = true;
  p.texture.anisotropy = 2;
  return { texture: p.texture, lignes: lig };
}

/** Arbres lointains : un rectangle tourné vers l'oeil, image choisie selon la hauteur du regard. */
export function materiauImposteur(photo, fondu) {
  const uFondu = { value: new THREE.Vector4(...fondu) },
    u = { ...U, uFondu, tImp: { value: photo.texture } };
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff });
  m.userData.partage = true;
  m.userData.uFondu = uFondu;
  m.customProgramCacheKey = () => 'imposteur';
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aP; attribute vec4 aQ; varying vec2 vImp;\n' + OUTILS)
      .replace(
        '#include <beginnormal_vertex>',
        /* glsl */ `
        float h = aQ.x * .2, l = aQ.y * .1; vec3 pied = (modelMatrix * vec4(aP, 1.)).xyz, mil = pied + vec3(0., h * .5, 0.), v = uOeil - mil; float dOeil = length(v); v /= dOeil;
        // chaque arbre change de modèle à sa propre distance, un peu avant que son modèle de près ne s'efface
        bool absent = uFondu.x > 0. && fract(aQ.w * .61803) >= passe(distance(pied, uOeil), uFondu.x, uFondu.y);
        float k = clamp(floor(asin(clamp(v.y, 0., 1.)) / ${PAS_VUE.toFixed(5)} + .5), 0., ${VUES - 1}.), el = k * ${PAS_VUE.toFixed(5)};
        vec3 dr = normalize(vec3(v.z, 0., -v.x) + vec3(1e-4, 0., 0.)), ht = cross(v, dr);
        float miroir = fract(aP.x * .37 + aP.z * .73) < .5 ? -1. : 1.; vec2 q = position.xy * 2.;
        vec3 place = mil + dr * q.x * l * ${(MARGE / 2).toFixed(3)} + ht * q.y * (h * cos(el) + l * sin(el)) * ${(MARGE / 2).toFixed(3)};
        float c = aQ.z * ${VUES}. + k; vImp = vec2((mod(c, ${COL}.) + .5 + q.x * miroir * .492) / ${COL}., (floor(c / ${COL}.) + .5 + q.y * .492) / ${photo.lignes}.);
        vec3 objectNormal = normalize(dr * q.x * .85 + ht * q.y * .8 + v * .55 + vec3(0., .35, 0.)); vTeinte = couleurArbre(aQ.w);`,
      )
      .replace('#include <begin_vertex>', 'vec3 transformed = place - modelMatrix[3].xyz; if (absent) transformed = vec3(0., -9999., 0.);');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D tImp; varying vec2 vImp; varying vec3 vTeinte;')
      .replace(
        '#include <map_fragment>',
        /* glsl */ `
        { vec2 px = fwidth(vImp) * vec2(textureSize(tImp, 0)); float niv = max(0., log2(max(px.x, px.y) + 1e-4));
          vec4 c = texture2D(tImp, vImp); if (c.a * (1. + niv * .28) < .42) discard; diffuseColor.rgb = pow(c.rgb, vec3(2.2)) * vTeinte; }`,
      )
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n reflectedLight.indirectDiffuse += diffuseColor.rgb * .10;');
  };
  return m;
}
