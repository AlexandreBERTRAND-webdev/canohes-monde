// Matériaux de la végétation : modèles lus dans la texture de sommets (près), imposteurs (loin), atlas de feuillages, photographie des imposteurs au démarrage.
// Modèles et imposteurs partagent la même lumière (LUMIERE) : rien ne change de ton quand un arbre passe de l'un à l'autre.
import * as THREE from 'three';
import { pixels, prepare as prepareImage } from '../noyau/images.js';
import { COLONNES, LIGNES, maille } from './arbres_modeles.js';

export const U = { uT: { value: 0 }, uOeil: { value: new THREE.Vector3() }, uVoiture: { value: new THREE.Vector3() }, tModeles: { value: null } };
const VUES = 4,
  PAS_VUE = (27 * Math.PI) / 180, // 4 hauteurs de regard : 0, 27, 54 et 81 degrés
  COL = 16,
  MARGE = 1.18;

// ── atlas ──
/** Réduit de moitié une image RVBA (dernière ligne ou colonne répétée si la taille est impaire). */
function moitie(d, l, h) {
  const a = Math.max(1, l >> 1),
    b = Math.max(1, h >> 1),
    e = new Uint8Array(a * b * 4);
  for (let y = 0; y < b; y++)
    for (let x = 0; x < a; x++) {
      const x1 = Math.min(l - 1, x * 2 + 1),
        y1 = Math.min(h - 1, y * 2 + 1),
        o = (y * 2 * l + x * 2) * 4,
        p = (y * 2 * l + x1) * 4,
        q = (y1 * l + x * 2) * 4,
        r = (y1 * l + x1) * 4,
        s = (y * a + x) * 4;
      for (let k = 0; k < 4; k++) e[s + k] = (d[o + k] + d[p + k] + d[q + k] + d[r + k] + 2) >> 2;
    }
  return [e, a, b];
}
/** Histogramme cumulé de l'opacité d'une case : part[s] = part des pixels plus opaques que s. */
function parts(d, l, h, i, j) {
  const a = l / COLONNES,
    b = h / LIGNES,
    H = new Float64Array(257);
  let n = 0;
  for (let y = Math.floor(j * b); y < Math.floor((j + 1) * b); y++)
    for (let x = Math.floor(i * a); x < Math.floor((i + 1) * a); x++) {
      H[d[(y * l + x) * 4 + 3]]++;
      n++;
    }
  for (let s = 255; s >= 0; s--) H[s] += H[s + 1];
  return s => H[s + 1] / n;
}
/** À chaque réduction on garde la même part de feuilles visibles, sinon les arbres maigrissent au loin. */
function gardeOpacite(d, l, h, vise) {
  const f = d.slice(),
    a = l / COLONNES,
    b = h / LIGNES;
  for (let j = 0; j < LIGNES; j++)
    for (let i = 0; i < COLONNES; i++) {
      const p = parts(d, l, h, i, j);
      let s = 6;
      while (s < 200 && p(s) > vise[j * COLONNES + i]) s++;
      const g = 127 / s;
      for (let y = Math.floor(j * b); y < Math.floor((j + 1) * b); y++)
        for (let x = Math.floor(i * a); x < Math.floor((i + 1) * a); x++) {
          const o = (y * l + x) * 4 + 3;
          f[o] = Math.min(255, d[o] * g);
        }
    }
  return f;
}
const retourne = (d, l, h) => {
  const r = new Uint8Array(d.length); // v = 0 en bas
  for (let y = 0; y < h; y++) r.set(d.subarray(y * l * 4, (y + 1) * l * 4), (h - 1 - y) * l * 4);
  return r;
};

const FEUILLES = ['textures/nature/feuilles.webp', 'textures/nature/feuilles_a.webp'];
/** Lecture des images de feuillage, lancée dès l'ouverture de la page. */
export const prepareFeuilles = fin => FEUILLES.forEach(u => prepareImage(u, { echelle: fin ? 1 : 0.5 }));

/** Atlas de feuillages (couleur et découpe). Rend la texture et la couleur moyenne, en lumière linéaire, de chaque case. */
export async function atlasFeuilles(fin) {
  const [c, a] = await Promise.all(FEUILLES.map(u => pixels(u, { echelle: fin ? 1 : 0.5 })));
  let d = c.data,
    l = c.width,
    h = c.height;
  for (let i = 0; i < d.length; i += 4) d[i + 3] = a.data[i];
  const vise = [],
    L = l,
    H = h;
  for (let j = 0; j < LIGNES; j++) for (let i = 0; i < COLONNES; i++) vise.push(parts(d, l, h, i, j)(127));
  const mips = [{ data: retourne(d, l, h), width: l, height: h }];
  let moyennes = null;
  while (l > 1 || h > 1) {
    [d, l, h] = moitie(d, l, h);
    mips.push({ data: retourne(l / COLONNES >= 12 ? gardeOpacite(d, l, h, vise) : d, l, h), width: l, height: h });
    if (!moyennes && l / COLONNES <= 24) moyennes = moyennesCases(d, l, h);
  }
  const t = new THREE.DataTexture(mips[0].data, L, H);
  t.mipmaps = mips;
  t.colorSpace = THREE.SRGBColorSpace;
  t.generateMipmaps = false;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.anisotropy = fin ? 4 : 2;
  t.needsUpdate = true;
  t.userData.partage = true;
  return { texture: t, moyennes };
}
function moyennesCases(d, l, h) {
  const M = [],
    a = l / COLONNES,
    b = h / LIGNES;
  for (let j = 0; j < LIGNES; j++)
    for (let i = 0; i < COLONNES; i++) {
      const s = [0, 0, 0, 0];
      for (let y = Math.floor(j * b); y < Math.floor((j + 1) * b); y++)
        for (let x = Math.floor(i * a); x < Math.floor((i + 1) * a); x++) {
          const o = (y * l + x) * 4,
            w = d[o + 3];
          for (let k = 0; k < 3; k++) s[k] += w * (d[o + k] / 255) ** 2.2;
          s[3] += w;
        }
      M.push(s.slice(0, 3).map(v => v / (s[3] || 1)));
    }
  return M;
}

// ── lumière des feuillages ──
/** Feuillage éclairé : la lumière contourne la couronne, traverse les feuilles à contre-jour, et une ombre portée n'y est jamais noire. */
function lumiere(s) {
  s.fragmentShader = s.fragmentShader
    .replace(
      '#include <lights_lambert_pars_fragment>',
      THREE.ShaderChunk.lights_lambert_pars_fragment.replace(
        'vec3 irradiance = dotNL * directLight.color;',
        /* glsl */ `float nl = dot(geometryNormal, directLight.direction), dos = saturate(dot(-geometryViewDir, directLight.direction)); dos *= dos;
        vec3 irradiance = (vec3(saturate(nl * .66 + .30)) + vec3(1.10, 1.06, .55) * (.16 * saturate(.35 - nl) + .34 * dos * dos)) * directLight.color;`,
      ),
    )
    .replace(
      '#include <lights_fragment_begin>',
      THREE.ShaderChunk.lights_fragment_begin.replace('directLight.color *= ombreSoleil();', 'directLight.color *= mix(.26, 1., ombreSoleil());'),
    )
    // le ciel éclaire aussi l'intérieur d'une couronne : ses feuilles se renvoient la lumière
    .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.indirectDiffuse *= 1.3;');
}

const COMMUN = /* glsl */ `
uniform float uT; uniform vec3 uOeil, uVoiture; uniform vec4 uFondu;   // début, largeur du fondu, fin, largeur
varying vec3 vTeinte;
// part déjà passée au modèle suivant (0 près, 1 loin)
float passe(float d, float b, float l) { return smoothstep(b - l, b, d); }
// teinte relevée sur la photo aérienne : clarté et part de jaune (4 bits chacune)
vec3 couleurArbre(float c) { float a = floor(c / 16.) / 15., b = mod(c, 16.) / 15.; return vec3(1. + .26 * (b - .45), 1. + .03 * (b - .45), 1. - .30 * (b - .45)) * (.90 + .44 * a); }
`;

const LIT_MODELE = /* glsl */ `
attribute vec4 aP, aQ; uniform highp sampler2D tModeles;     // aP : x, y, z, cap ; aQ : hauteur, largeur, teinte, ligne du modèle (+ épaisseur / 8 pour la vigne)
varying vec2 vFeuille;
vec4 mA, mB, mC;
void litModele() {
  int v = gl_VertexID, y = int(aQ.w) + v / 512, x = (v % 512) * 3;
  mA = texelFetch(tModeles, ivec2(x, y), 0); mB = texelFetch(tModeles, ivec2(x + 1, y), 0); mC = texelFetch(tModeles, ivec2(x + 2, y), 0);
}
vec3 rvb(float c) { return vec3(mod(c, 256.), mod(floor(c / 256.), 256.), floor(c / 65536.)) / 127.5; }
`;
const POSE = /* glsl */ `
litModele();
#ifdef PENTE
  // herbe : le cap et la pente du sol tiennent dans un seul nombre (voir capPente, semis.js)
  float cap = mod(aP.w, 256.) * .0245437; vec2 pente = (vec2(mod(floor(aP.w / 256.), 256.), floor(aP.w / 65536.)) - 128.) / 64.;
#else
  float cap = aP.w;
#endif
float ca = cos(cap), sa = sin(cap), ep = fract(aQ.w) * 8.; mat2 tour = mat2(ca, -sa, sa, ca);
vec3 pied = (modelMatrix * vec4(aP.xyz, 1.)).xyz; float dOeil = distance(pied, uOeil), rang = floor(mC.w) / 255.; bool plein = mB.x == 0. && mB.y == 0. && mB.z == 0.;
vec3 centre = vec3(mA.x * aQ.y, mA.y * aQ.x, mA.z * (ep > 0. ? ep : aQ.y));
// fondus entre modèles : chaque rameau grandit ou rapetisse à son tour, jamais de trame de points
float taille = 1.;
#ifdef FONDU
  float f1 = uFondu.x > 0. ? passe(dOeil, uFondu.x, uFondu.y) : 1., f2 = passe(dOeil, uFondu.z, uFondu.w);
  taille = plein ? step(.5, f1) * step(f2, FIN_PLEIN) : clamp((f1 * 1.3 - rang) / .3, 0., 1.) * (1. - clamp((f2 * 1.3 - rang) / .3, 0., 1.));
#endif
#ifdef EFFACE
  // entre la caméra et la voiture (ou collé à la caméra), un rameau se replie et un tronc disparaît : la voiture reste visible sous les arbres, sans pointillés
  vec3 versV = uVoiture - uOeil; float longV = max(dot(versV, versV), 1e-4);
  if (!plein) { vec3 m = centre; m.xz = tour * m.xz; m += pied - uOeil; taille *= smoothstep(EFFACE, EFFACE * 3.4, length(m)) * smoothstep(EFFACE * .5, EFFACE * 1.25, distance(m, versV * clamp(dot(m, versV) / longV, 0., 1.))); }
  else { vec2 m = pied.xz - uOeil.xz; if (distance(m, versV.xz * clamp(dot(m, versV.xz) / max(dot(versV.xz, versV.xz), 1e-4), 0., 1.)) < .55 + .05 * aQ.y) taille = 0.; }
#endif
bool cache = mA.w < 0. || taille < .02;
`;
const PLACE = /* glsl */ `
vec3 transformed = centre + mB.xyz * sqrt(aQ.x * aQ.y) * taille; transformed.xz = tour * transformed.xz;
#ifdef PENTE
  transformed.y += dot(transformed.xz, pente);
#endif
float souple = fract(mC.w), phase = pied.x * .11 + pied.z * .07, vent = (sin(uT * 1.1 + phase) + .5 * sin(uT * 2.7 + phase * 2.3)) * .012 * aQ.x + sin(uT * 4.3 + phase * 5. + mA.x * 23. + mA.y * 17.) * .012;
transformed.x += vent * souple; transformed.z += vent * .6 * souple;
transformed += aP.xyz; if (cache) transformed = vec3(0., -9999., 0.);
vFeuille = vec2(mod(mA.w, 4096.), floor(mA.w / 4096.)) / 4095.;
#ifdef TEINTE_SOL
  vTeinte = rvb(mB.w) * rvb(aQ.z);
#else
  vTeinte = rvb(mB.w) * couleurArbre(aQ.z);
  // troncs et branches : écorce plus grise que la texture, pied assombri contre le sol, haut dans l'ombre du feuillage
  if (plein) vTeinte *= vec3(.80, .85, .83) * mix(.55, 1., smoothstep(0., .05, mA.y)) * mix(1., .78, smoothstep(.25, .65, mA.y));
#endif
`;

/** Matériau des modèles instanciés, et son double pour les ombres.
 *  fondu = [début, largeur, fin, largeur] ou null ; efface : distance où un rameau se replie devant la caméra ; sol : éclairé comme le sol (herbe) ; roche : texture pleine répétée. */
export function materiauModeles(texture, { fondu = null, efface = 0, sol = false, roche = false, teinteSol = sol, finPlein = 0.98 } = {}) {
  const uFondu = { value: new THREE.Vector4(...(fondu || [0, 1, 1e6, 1])) },
    u = { ...U, uFondu, map: { value: texture } },
    defs = { FIN_PLEIN: finPlein.toFixed(2) };
  if (fondu) defs.FONDU = '';
  if (teinteSol) defs.TEINTE_SOL = '';
  if (sol) defs.PENTE = '';
  const m = new THREE.MeshLambertMaterial({ alphaTest: roche ? 0 : 0.5, side: roche ? THREE.FrontSide : THREE.DoubleSide, alphaToCoverage: !roche });
  m.defines = { ...defs, ...(efface ? { EFFACE: efface.toFixed(2) } : {}) };
  m.userData = { partage: true, uFondu };
  const cle = 'modeles' + [!!fondu, efface, sol, roche, teinteSol, finPlein].join('/');
  m.customProgramCacheKey = () => cle;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\n' + COMMUN + LIT_MODELE)
      .replace(
        '#include <beginnormal_vertex>',
        POSE + 'vec3 objectNormal = vec3(mC.x / aQ.y, mC.y / aQ.x, mC.z / aQ.y); objectNormal.xz = tour * objectNormal.xz;\n#ifdef PENTE\nobjectNormal.xz -= pente * objectNormal.y;\n#endif\nobjectNormal = normalize(objectNormal);',
      )
      .replace('#include <begin_vertex>', PLACE);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D map; varying vec3 vTeinte; varying vec2 vFeuille;')
      .replace('#include <map_fragment>', roche ? 'diffuseColor.rgb = texture2D(map, vFeuille * 4.).rgb * vTeinte;' : 'diffuseColor = texture2D(map, vFeuille); diffuseColor.rgb *= vTeinte;')
      .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); float faceDirection = 1.; vec3 nonPerturbedNormal = normal;');
    if (!roche && !sol) lumiere(s);
  };
  const o = new THREE.MeshDepthMaterial({ alphaTest: roche ? 0 : 0.5, side: THREE.DoubleSide });
  o.defines = defs;
  o.userData = { partage: true };
  o.customProgramCacheKey = () => cle + 'ombre';
  o.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + COMMUN + LIT_MODELE).replace('#include <begin_vertex>', POSE + PLACE);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D map; varying vec2 vFeuille;')
      .replace('#include <map_fragment>', roche ? '' : 'diffuseColor.a = texture2D(map, vFeuille).a;');
  };
  m.userData.ombre = o;
  return m;
}

// ── imposteurs ──
const VS_PHOTO = /* glsl */ `
uniform highp sampler2D tModeles; uniform vec2 taille; uniform int ligne; varying vec2 vF; varying vec3 vT, vN;
void main() {
  int v = gl_VertexID, y = ligne + v / 512, x = (v % 512) * 3; vec4 a = texelFetch(tModeles, ivec2(x, y), 0), b = texelFetch(tModeles, ivec2(x + 1, y), 0), c = texelFetch(tModeles, ivec2(x + 2, y), 0);
  vF = vec2(mod(a.w, 4096.), floor(a.w / 4096.)) / 4095.; vT = vec3(mod(b.w, 256.), mod(floor(b.w / 256.), 256.), floor(b.w / 65536.)) / 127.5;
  vN = (viewMatrix * vec4(normalize(vec3(c.x / taille.y, c.y, c.z / taille.y)), 0.)).xyz;
  gl_Position = a.w < 0. ? vec4(0., 0., -9., 1.) : projectionMatrix * viewMatrix * vec4(a.xyz * vec3(taille.y, taille.x, taille.y) + b.xyz * sqrt(taille.x * taille.y), 1.);
}`;
const FS_PHOTO = `uniform sampler2D map; uniform bool relief; varying vec2 vF; varying vec3 vT, vN;
void main() { vec4 c = texture2D(map, vF); if (c.a < .5) discard; gl_FragColor = vec4(relief ? normalize(vN) * .5 + .5 : pow(clamp(c.rgb * vT, 0., 1.), vec3(1. / 2.2)), 1.); }`;
// réduction : moyenne pondérée par la transparence ; sous la transparence, la couleur du feuillage voisin (pas de liseré sombre)
const FS_REDUIT = /* glsl */ `uniform sampler2D t; uniform vec2 px; varying vec2 vUv;
void main() { vec4 s = vec4(0.), l = vec4(0.);
  for (int i = -5; i <= 5; i++) for (int j = -5; j <= 5; j++) { vec4 c = texture2D(t, vUv + px * (vec2(float(i), float(j)) * 1.5)); l += vec4(c.rgb * c.a, c.a); }
  for (int i = 0; i < 2; i++) for (int j = 0; j < 2; j++) { vec4 c = texture2D(t, vUv + px * (vec2(float(i), float(j)) - .5)); s += vec4(c.rgb * c.a, c.a); }
  gl_FragColor = vec4(s.a > .5 ? s.rgb / s.a : l.a > .01 ? l.rgb / l.a : vec3(.42, .47, .30), s.a / 4.); }`;

/** Photographie chaque modèle fin sous quatre hauteurs de regard : une image de couleur, une image de relief (normales vues par l'appareil). */
export function photographie(J, atlas, arbres, cote) {
  const r = J.renderer,
    ne = arbres.essences.length * arbres.variantes,
    lig = Math.ceil((ne * VUES) / COL),
    grand = cote * 2,
    cible = () => new THREE.WebGLRenderTarget(COL * cote, lig * cote, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false }),
    g = new THREE.WebGLRenderTarget(COL * grand, grand, { magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter }),
    couleur = cible(),
    relief = cible(),
    taille = new THREE.Vector2(1, 1);
  const mat = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      uniforms: { map: { value: atlas }, tModeles: U.tModeles, taille: { value: taille }, ligne: { value: 0 }, relief: { value: false } },
      vertexShader: VS_PHOTO,
      fragmentShader: FS_PHOTO,
    }),
    cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 20),
    m = new THREE.Mesh(maille(arbres.max[0]), mat),
    red = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        depthTest: false,
        depthWrite: false,
        uniforms: { t: { value: g.texture }, px: { value: new THREE.Vector2(1 / g.width, 1 / g.height) } },
        vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
        fragmentShader: FS_REDUIT,
      }),
    );
  m.frustumCulled = red.frustumCulled = false;
  const av = { rt: r.getRenderTarget(), ac: r.autoClear, coul: r.getClearColor(new THREE.Color()), al: r.getClearAlpha(), tm: r.toneMapping, om: r.shadowMap.enabled };
  r.autoClear = false;
  r.toneMapping = THREE.NoToneMapping;
  r.shadowMap.enabled = false;
  r.setClearColor(0x000000, 0);
  for (const [but, estRelief] of [
    [couleur, false],
    [relief, true],
  ]) {
    mat.uniforms.relief.value = estRelief;
    but.scissorTest = false;
    r.setRenderTarget(but);
    r.clear();
    for (let y = 0; y < lig; y++) {
      g.scissorTest = false;
      g.viewport.set(0, 0, g.width, g.height);
      r.setRenderTarget(g);
      r.clear();
      for (let x = 0; x < COL; x++) {
        const j = y * COL + x,
          i = Math.floor(j / VUES),
          k = j % VUES;
        if (i >= ne) break;
        const f = arbres.essences[Math.floor(i / arbres.variantes)].forme,
          a = k * PAS_VUE,
          H = ((Math.cos(a) + f * Math.sin(a)) * MARGE) / 2,
          L = (f * MARGE) / 2;
        taille.set(1, f);
        mat.uniforms.ligne.value = arbres.ligne(Math.floor(i / arbres.variantes), i % arbres.variantes, 0);
        mat.uniformsNeedUpdate = true;
        Object.assign(cam, { left: -L, right: L, top: H, bottom: -H });
        cam.updateProjectionMatrix();
        cam.position.set(0, 0.5 + 5 * Math.sin(a), 5 * Math.cos(a));
        cam.lookAt(0, 0.5, 0);
        g.viewport.set(x * grand, 0, grand, grand);
        r.setRenderTarget(g);
        r.render(m, cam);
      }
      but.viewport.set(0, y * cote, but.width, cote);
      r.setRenderTarget(but);
      r.render(red, cam);
    }
    but.viewport.set(0, 0, but.width, but.height);
  }
  r.setRenderTarget(av.rt);
  r.autoClear = av.ac;
  r.toneMapping = av.tm;
  r.shadowMap.enabled = av.om;
  r.setClearColor(av.coul, av.al);
  g.dispose();
  mat.dispose();
  red.material.dispose();
  red.geometry.dispose();
  m.geometry.dispose();
  for (const c of [couleur, relief]) c.texture.userData.partage = true;
  return { couleur: couleur.texture, relief: relief.texture, lignes: lig, variantes: arbres.variantes };
}

/** Arbres lointains : un rectangle tourné vers l'oeil, image choisie selon la hauteur du regard.
 *  part = [distance, minimum] : au-delà de la distance on n'affiche plus qu'une partie des arbres, élargis d'autant. */
export function materiauImposteur(photo, fondu, part) {
  const uFondu = { value: new THREE.Vector4(...fondu) },
    uPart = { value: new THREE.Vector2(...part) },
    u = { ...U, uFondu, uPart, tImp: { value: photo.couleur }, tRel: { value: photo.relief } };
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff });
  m.userData = { partage: true, uFondu, uPart };
  m.customProgramCacheKey = () => 'imposteur' + photo.lignes;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aP, aQ; uniform vec2 uPart; varying vec2 vImp; varying float vSeuil; flat out vec3 vDr, vV; flat out float vMiroir;\n' + COMMUN)
      .replace(
        '#include <beginnormal_vertex>',
        /* glsl */ `
        vec3 pied = (modelMatrix * vec4(aP.xyz, 1.)).xyz; float dPied = distance(pied, uOeil), hasard = fract(aP.w * 91.7);
        // au loin, une part seulement des arbres ; ceux qui restent s'élargissent pour couvrir la même surface
        float part = clamp(uPart.x / max(dPied, 1.), uPart.y, 1.), reste = part >= 1. ? 1. : clamp((part * 1.15 - aP.w) / (part * .15), 0., 1.);
        float h = aQ.x * 51. * pow(part, -.10) * reste, l = aQ.y * 25.5 * pow(part, -.38) * reste;
        // chaque arbre change de modèle à sa propre distance, un peu avant que son modèle de près ne s'efface, et s'épaissit peu à peu
        float venu = uFondu.x > 0. ? clamp((passe(dPied, uFondu.x, uFondu.y) * 1.3 - hasard) / .3, 0., 1.) : 1.; vSeuil = mix(.98, .40, venu);
        vec3 mil = pied + vec3(0., h * .5, 0.), v = normalize(uOeil - mil);
        float k = clamp(floor(asin(clamp(v.y, 0., 1.)) / ${PAS_VUE.toFixed(5)} + .5), 0., ${VUES - 1}.), el = k * ${PAS_VUE.toFixed(5)};
        vec3 dr = normalize(vec3(v.z, 0., -v.x) + vec3(1e-4, 0., 0.)), ht = cross(v, dr);
        float miroir = fract(aP.w * 37.3) < .5 ? -1. : 1.; vec2 q = position.xy * 2.;
        vec3 place = mil + dr * q.x * l * ${(MARGE / 2).toFixed(3)} + ht * q.y * (h * cos(el) + l * sin(el)) * ${(MARGE / 2).toFixed(3)};
        float c = (floor(aQ.z * 255. + .5) * ${photo.variantes}. + floor(fract(aP.w * 53.1) * ${photo.variantes}.)) * ${VUES}. + k;
        vImp = vec2((mod(c, ${COL}.) + .5 + q.x * miroir * .49) / ${COL}., (floor(c / ${COL}.) + .5 + q.y * .49) / ${photo.lignes}.);
        vDr = dr; vV = v; vMiroir = miroir; vTeinte = couleurArbre(floor(aQ.w * 255. + .5));
        if (venu <= 0. || reste <= 0.) place = vec3(0., -9999., 0.);
        vec3 objectNormal = v;`,
      )
      .replace('#include <defaultnormal_vertex>', 'vec3 transformedNormal = (viewMatrix * vec4(objectNormal, 0.)).xyz;')
      .replace('#include <begin_vertex>', 'vec3 transformed = position;')
      .replace('#include <project_vertex>', 'vec4 mvPosition = viewMatrix * vec4(place, 1.); gl_Position = projectionMatrix * mvPosition;')
      .replace('#include <worldpos_vertex>', 'vec4 worldPosition = vec4(place, 1.);');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D tImp, tRel; varying vec2 vImp; varying float vSeuil; varying vec3 vTeinte; flat in vec3 vDr, vV; flat in float vMiroir;')
      .replace(
        '#include <map_fragment>',
        /* glsl */ `
        { vec2 px = fwidth(vImp) * vec2(textureSize(tImp, 0)); float niv = max(0., log2(max(px.x, px.y) + 1e-4));
          vec4 c = texture2D(tImp, vImp); if (c.a * (1. + niv * .28) < vSeuil) discard; diffuseColor.rgb = pow(c.rgb, vec3(2.2)) * vTeinte; }`,
      )
      .replace(
        '#include <normal_fragment_begin>',
        /* glsl */ `vec3 nr = texture2D(tRel, vImp).xyz * 2. - 1.; float faceDirection = 1.;
        vec3 normal = normalize((viewMatrix * vec4(normalize(vDr * nr.x * vMiroir + cross(vV, vDr) * nr.y + vV * nr.z), 0.)).xyz), nonPerturbedNormal = normal;`,
      );
    lumiere(s);
  };
  return m;
}
