// Domaine Lointain et ciel : brume atmosphérique, courbe de rendu des couleurs et ombres du soleil, communes à TOUTES les matières du jeu.
// On remplace des morceaux de shader de three.js (ShaderChunk) avant la première compilation : les autres domaines n'ont rien à faire,
// une matière normale avec `fog: true` (la valeur par défaut) reçoit la brume dans les deux scènes.
import * as THREE from 'three';

/* Réglages partagés, un seul tableau vu par toutes les matières (three recopie les couleurs et vecteurs, pas les tableaux typés) :
   0 : diffusion de Rayleigh par canal (1/m, au niveau de la mer), 1 = brume active
   1 : diffusion des poussières (1/m), hauteur d'échelle de l'air, hauteur d'échelle des poussières, distance sans brume
   2 : direction horizontale du soleil (x, z), force des ombres de nuages, libre
   3, 4, 5 : couleur de l'horizon A + B cos + C ((1 + cos) / 2)^8, cos = angle avec le soleil (voir atmosphere.js)
   6 : ombres de nuages : décalage (en carreaux), taille d'un carreau en m */
export const brume = new Float32Array(7 * 4);
const uniforme = { value: brume };
for (const s of Object.values(THREE.ShaderLib)) if (s.uniforms) s.uniforms.uBrume = uniforme;
if (THREE.UniformsLib?.fog) THREE.UniformsLib.fog.uBrume = uniforme;

/** Fonctions GLSL de la brume. `m` : du regard au point, repère du monde. */
export const GLSL_BRUME = /* glsl */ `
uniform vec4 uBrume[7];
// couleur de l'air à l'horizon dans une direction : identique au bas du ciel, donc aucune coupure entre la terre et le ciel
vec3 brumeHorizon(vec3 dir) {
  float c = dot(dir.xz, uBrume[2].xy) / max(length(dir.xz), 1e-4);
  float l = .5 + .5 * c; l *= l; l *= l; l *= l;
  return max(uBrume[3].rgb + c * uBrume[4].rgb + l * uBrume[5].rgb, vec3(0.));
}
// quantité d'air traversée entre deux altitudes, l'air se raréfiant avec la hauteur h
float brumeAir(float a, float b, float h) {
  float x = exp(-a / h), d = (b - a) / h;
  return x * (abs(d) < .01 ? 1. - .5 * d : (1. - exp(-d)) / d);
}
// Les premiers kilomètres sont plus clairs que la physique (le ciel du jeu est rendu plus lumineux qu'en vrai, un voile exact bleuirait tout) ;
// au loin on rejoint la vraie densité, pour que les montagnes bleuissent et que la mer se fonde dans le ciel.
vec3 brumeVoile(vec3 m, float alt, out vec3 T) {
  float d = length(m), a = max(alt, 0.), b = max(alt + m.y, 0.);
  T = exp(-d * mix(.62, 1., smoothstep(5000., 60000., d)) * (uBrume[0].rgb * brumeAir(a, b, uBrume[1].y) + uBrume[1].x * brumeAir(a, b, uBrume[1].z)));
  return brumeHorizon(m / d) * (1. - T);
}
`;

const C = THREE.ShaderChunk;
C.fog_pars_vertex = `
#ifdef USE_FOG
  varying vec3 vBrume;
#endif
`;
C.fog_vertex = `
#ifdef USE_FOG
  vBrume = mvPosition.xyz;
#endif
`;
C.fog_pars_fragment = `
#ifdef USE_FOG
  #define vFogDepth ( - vBrume.z )
  uniform vec3 fogColor;
  #ifdef FOG_EXP2
    uniform float fogDensity;
  #else
    uniform float fogNear;
    uniform float fogFar;
  #endif
  varying vec3 vBrume;
  ${GLSL_BRUME}
  // L'éclat du soleil sur un vernis, une vitre ou un mât dépasse ce qu'un pixel sait garder : il devenait un point noir entouré d'un halo blanc. Au loin on le retient
  // davantage, sinon chaque hauban clignote. Un pixel sans valeur devient noir au lieu de se répandre.
  vec3 borneEclat(vec3 c) { return mix(vec3(0.), min(c, vec3(mix(20., 6., smoothstep(30., 200., length(vBrume))))), greaterThan(c, vec3(0.))); }
  vec3 metBrume(vec3 c) {
    if (dot(vBrume, vBrume) < uBrume[1].w * uBrume[1].w) return c;
    vec3 T, m = (vec4(vBrume, 0.) * viewMatrix).xyz, v = brumeVoile(m, cameraPosition.y, T);
    return c * T + v;
  }
  // ombre des nuages sur la terre, vue d'avion seulement : bruit doux répété tous les 64 carreaux, poussé par le vent
  float hacheO(vec2 i) { vec3 p = fract(vec3(mod(i, 64.), 7.) * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
  float bruitO(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f *= f * (3. - 2. * f);
    vec2 h = mix(vec2(hacheO(i), hacheO(i + vec2(0., 1.))), vec2(hacheO(i + vec2(1., 0.)), hacheO(i + 1.)), f.x);
    return mix(h.x, h.y, f.y);
  }
  float ombreNuages() {
    if (uBrume[2].z <= 0.) return 1.;
    vec2 p = ((vec4(vBrume, 0.) * viewMatrix).xz + cameraPosition.xz) / uBrume[6].z + uBrume[6].xy;
    float n = bruitO(p) * .68 + bruitO(p * 3.) * .32;
    return 1. - uBrume[2].z * smoothstep(.60, .74, n);
  }
#endif
`;
// La brume se mélange en lumière linéaire, donc AVANT la courbe de rendu. Les matières qui n'incluent pas ce morceau la reçoivent dans fog_fragment.
C.tonemapping_fragment = `
#ifdef USE_FOG
  #define BRUME_MISE
  gl_FragColor.rgb = metBrume(borneEclat(gl_FragColor.rgb));
#endif
#if defined( TONE_MAPPING )
  gl_FragColor.rgb = toneMapping( gl_FragColor.rgb );
#endif
`;
C.fog_fragment = `
#if defined( USE_FOG ) && ! defined( BRUME_MISE )
  gl_FragColor.rgb = metBrume(gl_FragColor.rgb);
#endif
`;

// ── courbe de rendu et étalonnage : tons moyens fidèles et un peu plus contrastés, épaule douce dans les clairs, ombres un rien bleues, plein soleil doré ──
export const GLSL_COURBE = /* glsl */ `
vec3 CustomToneMapping(vec3 c) {
  c *= toneMappingExposure;
  float l = dot(c, vec3(.2126, .7152, .0722));
  float vif = (max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b))) / (l + .02);
  c = max(mix(vec3(l), c, 1.20 - .12 * clamp(vif, 0., 1.)), vec3(0.));                  // les teintes ternes se réveillent, les vives restent naturelles
  c = c * (c * 2.763 + .564) / (c * (c * 2.710 + .501) + .905);                          // 0,02 donne 0,013 ; 0,18 reste 0,18 ; 1 donne 0,81 ; 2,5 donne 0,98
  l = dot(c, vec3(.2126, .7152, .0722));
  c *= mix(vec3(.950, .995, 1.065), vec3(1.035, 1.003, .945), smoothstep(.02, .55, l));
  return clamp(c, 0., 1.);
}
`;
C.tonemapping_pars_fragment = C.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }', GLSL_COURBE);

// ── reflets du ciel : la lumière ambiante vient déjà du ciel (HemisphereLight) pour toutes les matières ; on n'ajoute qu'une part de celle de l'image ──
C.envmap_physical_pars_fragment = C.envmap_physical_pars_fragment.replace(
  'return PI * envMapColor.rgb * envMapIntensity;',
  'return PI * envMapColor.rgb * envMapIntensity * .25;',
);

// ── ombres : une seule lumière éclaire, plusieurs cartes d'ombre (cascades). Voir ombres.js ──
const DEBUT = '#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )',
  a = C.lights_fragment_begin.indexOf(DEBUT),
  z = C.lights_fragment_begin.indexOf('#if ( NUM_RECT_AREA_LIGHTS > 0 )');
if (a < 0 || z < 0) throw new Error('lights_fragment_begin a changé dans three.js');
C.lights_fragment_begin =
  C.lights_fragment_begin.slice(0, a) +
  `
#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )
  getDirectionalLightInfo( directionalLights[ 0 ], directLight );
  #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
    if ( receiveShadow ) directLight.color *= ombreSoleil();
  #endif
  #ifdef USE_FOG
    directLight.color *= ombreNuages();
  #endif
  RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#endif
` +
  C.lights_fragment_begin.slice(z);

const LU = i => `directionalLightShadows[ ${i} ]`;
const LIT = i =>
  `getShadow( directionalShadowMap[ ${i} ], ${LU(i)}.shadowMapSize, 1., ${LU(i)}.shadowBias, ${LU(i)}.shadowRadius, vDirectionalShadowCoord[ ${i} ] )`;
C.shadowmap_pars_fragment += `
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
  // 0 au bord de la carte, 1 à l'intérieur
  float bordOmbre(vec4 q) { vec2 e = abs(q.xy / q.w - .5); return 1. - smoothstep(.42, .495, max(e.x, e.y)); }
  float ombreSoleil() {
    float p = bordOmbre(vDirectionalShadowCoord[ 0 ]), o = 1.;
    #if NUM_DIR_LIGHT_SHADOWS > 1
      if (p < 1.) { float g = bordOmbre(vDirectionalShadowCoord[ 1 ]); if (g > 0.) o = mix(1., ${LIT(1)}, g); }
    #endif
    if (p > 0.) o = mix(o, ${LIT(0)}, p);
    return mix(1., o, uOmbre);
  }
#endif
`;
C.shadowmap_pars_fragment = C.shadowmap_pars_fragment.replace(
  'float ombreSoleil() {',
  'float ombreSoleil() {\n    float uOmbre = directionalLightShadows[ 0 ].shadowIntensity;',
);
