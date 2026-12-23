// Domaine Lointain et ciel : matière du relief lointain. Sommets lus dans la texture d'altitude, couleur de la photo aérienne, eau, neige.
import * as THREE from 'three';
import { GLSL_MER } from './eau.js';

export const CASES = 32; // quadrilatères par côté d'un carreau
export const TERRE = 6371e3 * 1.15; // rayon apparent, réfraction comprise

const VS = /* glsl */ `
attribute vec4 carreau; // coin sud-ouest (m depuis l'origine flottante), côté, début du fondu de niveau
uniform sampler2D tH1, tH2, tMasque;
uniform vec4 uZ1, uZ2, uMasque;
uniform vec3 uOeil;
uniform float uTerre;
varying vec2 vP;
varying float vAlt;
vec2 texel(vec2 a, sampler2D t) { vec2 s = vec2(textureSize(t, 0)); return clamp(a, 0., 1.) * (1. - 1. / s) + .5 / s; }
// altitude : grille fine, puis grille large au-delà de son bord
float haut(vec2 p) {
  vec2 a = (p - uZ1.xy) * uZ1.zw, b = (p - uZ2.xy) * uZ2.zw, e = min(a, 1. - a);
  float k = smoothstep(0., .03, min(e.x, e.y));
  float h2 = k < 1. ? texture2D(tH2, texel(b, tH2)).r : 0.;
  float h1 = k > 0. ? texture2D(tH1, texel(a, tH1)).r : 0.;
  return mix(h2, h1, k);
}
`;

const VS_POS = /* glsl */ `
  vec2 g = position.xy * ${CASES}., p = carreau.xy + position.xy * carreau.z;
  float d = distance(vec3(p.x, 0., p.y), vec3(uOeil.x, uOeil.y * .5, uOeil.z));
  // le carreau glisse vers la maille double avant de changer de niveau
  float glisse = clamp((d - carreau.w) / (carreau.w * .25), 0., 1.);
  p -= fract(g * .5) * 2. * carreau.z / ${CASES}. * glisse;
  float h = haut(p);
  vP = p;
  vAlt = h;
  // sous les blocs chargés, le relief grossier s'enfonce : il ne dépasse jamais de leurs crêtes
  h -= texture2D(tMasque, (p - uMasque.xy) * uMasque.z + uMasque.w).r * 90.;
  vec2 q = p - uOeil.xz;
  h -= dot(q, q) / (2. * uTerre) + position.z * 4.; // z = 1 : bas de la jupe
  vec3 transformed = vec3(p.x, h, -p.y);
`;

const FS = /* glsl */ `
uniform sampler2D tN1, tN2, tI1, tI2, tI3, tGrain, tDetail;
uniform vec4 uZ1, uZ2, uZ3; // uZ3 : emprise de la photo fine de la plaine
uniform vec3 uOeil;
uniform float uNeige;
uniform vec2 uOrg;
varying vec2 vP;
varying float vAlt;
vec3 gNorm;
vec4 gMer; // reflet du ciel et du soleil dans l'eau, part d'eau
// même correction de la photo que le relief des blocs (domaine Nature, terrain.js) : les couleurs se raccordent
vec3 corrige(vec3 c) {
  float l = dot(c, vec3(.3, .59, .11));
  c = c * (1. + .9 * exp(-l * 14.)) + vec3(.012, .013, .006);
  l = dot(c, vec3(.3, .59, .11));
  c = mix(vec3(l), c, 1.3);
  c.b = min(c.b, max(c.g * .96, c.r * .9));
  c.r = min(c.r, c.g * 1.16);
  return clamp(c * vec3(1.04, 1.03, .96), .004, .9);
}
vec2 centre(vec2 a, sampler2D t) { vec2 s = vec2(textureSize(t, 0)); return clamp(a, 0., 1.) * (1. - 1. / s) + .5 / s; }

// parcelles, chemins, arbres, éboulis : ce que la photo à 48 m par pixel ne montre pas. Deux échelles croisées pour cacher la répétition.
float detail(vec2 w, vec3 n, float alt) {
  vec3 poids = vec3(smoothstep(.975, .992, n.y) * smoothstep(900., 500., alt), 0., smoothstep(1800., 2300., alt));
  poids.x *= 1. - poids.z;
  poids.y = 1. - poids.x - poids.z;
  vec3 a = texture2D(tDetail, w / 3900.).rgb, b = texture2D(tDetail, vec2(w.y, -w.x) / 5200.).rgb;
  return dot(a + b - 1.004, poids);
}

${GLSL_MER}
`;

const FS_COULEUR = /* glsl */ `
{
  vec2 a = (vP - uZ1.xy) * uZ1.zw, b = (vP - uZ2.xy) * uZ2.zw, e = min(a, 1. - a), w = vP + uOrg;
  float k = smoothstep(0., .03, min(e.x, e.y)), d = length(vViewPosition);
  vec4 n = mix(texture2D(tN2, centre(b, tN2)), texture2D(tN1, centre(a, tN1)), k), g1 = texture2D(tGrain, w / 900.);
  gNorm = vec3(n.x * 2. - 1., 0., n.y * 2. - 1.);
  gNorm.y = sqrt(max(.02, 1. - dot(gNorm.xz, gNorm.xz)));
  gNorm = normalize(gNorm);
  // mer, étangs, lacs. La rive vient d'une distance signée, donc nette même entre deux points de la grille
  float rive = (n.z * 255. - 128.) * mix(50., 10., k), eau = smoothstep(-12., 12., rive);
  if (vAlt < 1. && any(lessThan(b, vec2(0.)))) eau = 1.;
  gMer = vec4(0.);
  vec3 c = vec3(0.);
  // sur la rive, les quatre pixels d'un même carré calculent la terre ET l'eau : sinon le niveau de détail des images lues sous condition n'a pas de sens
  bool rivage = fwidth(eau) > 0.;
  if (eau < 1. || rivage) {
    vec2 f = (vP - uZ3.xy) * uZ3.zw, ef = min(f, 1. - f);
    float fin = smoothstep(0., .04, min(ef.x, ef.y));                          // dans la photo fine, les vraies parcelles remplacent le grain
    vec3 photo = mix(texture2D(tI2, clamp(b, 0., 1.)).rgb, texture2D(tI1, clamp(a, 0., 1.)).rgb, k);
    photo = mix(photo, texture2D(tI3, clamp(f, 0., 1.)).rgb, fin);
    c = corrige(photo);
    c = max(mix(vec3(dot(c, vec3(.3, .59, .11))), c, 1.15), vec3(.004));        // la photo réduite est plus terne que le sol des blocs
    c *= clamp(1. + detail(w, gNorm, vAlt) * mix(1.5, .45, fin), .35, 1.9);
    c *= mix(1., .55 + .45 * n.a / .72, .8); // creux des vallées
    float roche = smoothstep(.80, .62, gNorm.y);
    c = mix(c, vec3(dot(c, vec3(.333))) * vec3(1.08, 1.02, .94) + .02, roche * .35);
    float neige = smoothstep(0., 260., vAlt - uNeige + (g1.g - .5) * 260.) * smoothstep(.55, .8, gNorm.y);
    c = mix(c, vec3(.82, .86, .92), neige);
  }
  if (eau > 0. || rivage) {
    // même eau que celle des blocs. Le fond descend comme dans les blocs (nature_eau.py) ; au-delà de leur portée, les hauts-fonds clairs s'élargissent pour rester visibles
    float r = max(rive, 0.), lac = smoothstep(.66, .60, n.a), prof = .12 + max(r, 18.) * mix(.045, .09, lac) * mix(1., .13, smoothstep(11000., 17000., d));
    vec3 v = normalize(vec3(uOeil.x - vP.x, uOeil.y - vAlt, vP.y - uOeil.z));
    Mer m = mer(vec2(vP.x, -vP.y) + uDec, v, d, min(prof, mix(5.5, 4., lac)), min(r, 60.), lac);
    float f = m.f * (1. - m.mousse);
    c = mix(c, mix(m.eau, vec3(.86, .9, .9), m.mousse) * (1. - f), eau);
    gNorm = normalize(mix(gNorm, m.n, eau));
    gMer = vec4(m.ciel * f + m.soleil * (1. - m.mousse), eau);
  }
  diffuseColor.rgb = c;
}
`;

const NORMALE = 'vec3 normal = normalize((viewMatrix * vec4(gNorm, 0.)).xyz); float faceDirection = 1.; vec3 nonPerturbedNormal = normal;';

/** `U` : uniformes, complétés et partagés avec lointain.js. */
export function matiere(U) {
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff });
  m.customProgramCacheKey = () => 'lointain';
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\n' + VS)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0., 1., 0.);')
      .replace('#include <begin_vertex>', VS_POS);
    s.fragmentShader = s.fragmentShader
      .replace('#include <clipping_planes_pars_fragment>', '#include <clipping_planes_pars_fragment>\n' + FS) // après les fonctions de brume
      .replace('#include <map_fragment>', FS_COULEUR)
      .replace('#include <normal_fragment_begin>', NORMALE)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += gMer.rgb * gMer.a;');
  };
  return m;
}
