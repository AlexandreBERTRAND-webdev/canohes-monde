// Domaine Nature : eau (mer, étangs, lacs, rivières, canaux, piscines). Un seul matériau, partagé avec la mer du lointain : creeMateriauEau(J, { large: true }).
import * as THREE from 'three';

const T_ONDES = 256;
/** Ondes répétables : pente x, pente y, hauteur, écume (somme de vagues à fréquences entières). */
function textureOndes() {
  const n = T_ONDES,
    H = new Float32Array(n * n),
    d = new Uint8Array(n * n * 4);
  let g = 7;
  const al = () => (g = (g * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < 46; k++) {
    const f = 2 + Math.floor(al() ** 1.6 * 22),
      a = al() * 6.283,
      kx = Math.round(Math.cos(a) * f),
      ky = Math.round(Math.sin(a) * f),
      am = 1 / Math.pow(Math.hypot(kx, ky) + 1, 1.05),
      ph = al() * 6.283;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) H[j * n + i] += am * (1 - Math.abs(Math.sin(((kx * i + ky * j) / n) * Math.PI + ph)) * 1.3);
  }
  let mn = 1e9,
    mx = -1e9;
  for (const v of H) {
    if (v < mn) mn = v;
    if (v > mx) mx = v;
  }
  const h = (i, j) => (H[((j + n) % n) * n + ((i + n) % n)] - mn) / (mx - mn),
    q = v => Math.max(0, Math.min(255, Math.round(127.5 + v * 1100)));
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const o = (j * n + i) * 4,
        e = al();
      d[o] = q((h(i - 1, j) - h(i + 1, j)) / 2);
      d[o + 1] = q((h(i, j - 1) - h(i, j + 1)) / 2);
      d[o + 2] = h(i, j) * 255;
      d[o + 3] = 255 * Math.max(0, Math.min(1, h(i * 3, j * 3) * 0.75 + e * 0.35));
    }
  const t = new THREE.DataTexture(d, n, n);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.anisotropy = 4;
  t.needsUpdate = true;
  t.userData.partage = true;
  return t;
}

const FRAG_ENTETE = /* glsl */ `
uniform sampler2D tOndes; uniform float uT; uniform vec3 uHoriz, uHaut; uniform vec2 uDec;
varying vec3 vEau; varying vec3 vMonde;
vec3 gNormEau; vec4 gEau;                                     // normale dans le monde ; reflet (couleur, part)
vec4 ondes(vec2 p, float v) { vec4 a = texture2D(tOndes, p + vec2(.031, .017) * v), b = texture2D(tOndes, vec2(-p.y, p.x) * 1.7 - vec2(.023, .037) * v); return vec4(a.xy + vec2(b.y, -b.x) - vec2(.5, .5) + vec2(0., 1.) - vec2(.5), a.zw * .5 + b.zw * .5); }
`;
const FRAG_COULEUR = /* glsl */ `
{
  vec2 p = mod(vMonde.xz + uDec, 400.); float d = length(vViewPosition);
  #ifdef LARGE
  float prof = 8., bord = 60.; int typ = 0;
  #else
  float prof = vEau.r * 8., bord = vEau.g * 60.; int typ = int(vEau.b * 8. + .5);
  #endif
  // rivières et canaux : fond inégal, bancs de graviers et trous d'eau, pour ne pas voir une nappe d'un seul ton
  bool douce = typ == 2 || typ == 4; vec4 lit = texture2D(tOndes, p / 80.), lit2 = texture2D(tOndes, p.yx / 25.);
  if (typ == 2) prof *= smoothstep(.12, .50, lit.z * .62 + lit2.z * .38) * 1.1 + .30;
  // vagues : grandes au large, petites près du bord et sur les plans d'eau
  float force = typ == 0 ? mix(.35, 1., smoothstep(2., 50., bord)) : typ == 1 ? .45 : typ == 2 ? .6 : typ == 3 ? .22 : .5;
  vec4 a = texture2D(tOndes, p / 40. + uT * vec2(.011, .006)), b = texture2D(tOndes, p.yx / 12.5 - uT * vec2(.017, .023)), c = texture2D(tOndes, p / 4. + uT * vec2(-.05, .04));
  float pres = 1. - smoothstep(20., 160., d), loin = smoothstep(150., 800., d), vent = .5;
  if (typ == 0) {                                             // mer : trames croisées et risées de vent, pour que rien ne se répète en quadrillage vu d'avion (périodes entières sur 400 m)
    vec2 rp = vec2(.6 * p.x - .8 * p.y, .8 * p.x + .6 * p.y); b = texture2D(tOndes, rp / 16. - uT * vec2(.013, .018)).yxzw;
    vent = texture2D(tOndes, p.yx / 400. + uT * .0006).z * .6 + texture2D(tOndes, rp / 80. - uT * .001).z * .4;
    a.xyz = mix(a.xyz, vec3(.5, .5, .4), loin * .75); force *= .55 + .9 * vent;
  }
  vec2 g = (a.xy - .5) * 1.1 * (typ == 3 ? 0. : 1.) + (b.yx - .5) * .8 * (1. - .6 * smoothstep(200., 900., d)) + (c.xy - .5) * .7 * pres;
  vec3 n = normalize(vec3(g.x * force, 1., g.y * force)), v = normalize(cameraPosition - vMonde);
  // rouleaux : la phase suit la distance au rivage, chaque vague avance vers la plage et se cabre dans les derniers mètres
  #ifndef LARGE
  float rouleau = 0., creux = 0., q0 = 0.;
  if (typ == 0) {
    q0 = texture2D(tOndes, p / 50. + uT * .002).z * .7 + texture2D(tOndes, p.yx / 400.).z * 1.6; rouleau = fract(bord / 13. + uT * .075 + q0);
    creux = smoothstep(.70, .985, rouleau) * smoothstep(40., 14., bord) * smoothstep(1., 5., bord) * (1. - smoothstep(250., 700., d));
  }
  #endif
  gNormEau = n;
  // couleurs de l'eau selon la profondeur, en lumière linéaire
  vec3 peu = vec3(.17, .47, .43), fond = vec3(.012, .085, .15); float voile = 1. - exp(-prof * .95), a0 = clamp(prof * 1.6, 0., 1.);
  if (typ == 1) { peu = vec3(.16, .25, .17); fond = vec3(.025, .085, .10); }
  else if (typ == 2) { peu = vec3(.125, .150, .090); fond = vec3(.030, .064, .046); voile = 1. - exp(-prof * 1.6); a0 = clamp(prof * 2.2, 0., .90); }
  else if (typ == 3) { peu = vec3(.30, .78, .84); fond = vec3(.07, .47, .62); voile = .5 + .5 * smoothstep(0., 2.2, bord); a0 = 1.; }
  else if (typ == 4) { peu = vec3(.13, .15, .085); fond = vec3(.036, .060, .036); voile = .35 + .5 * lit2.z; a0 = .30 + .58 * smoothstep(0., .8, bord); }
  vec3 eau = mix(peu, fond, voile);
  if (typ == 0) eau = (eau + vec3(.0, .05, .045) * (a.z - .4) * (1. - voile * .6)) * (.80 + .42 * vent);
  if (typ == 3) { float r = texture2D(tOndes, p / 2.5 + uT * .06).z * texture2D(tOndes, p.yx / 3.125 - uT * .05).z; eau *= .82 + 1.1 * smoothstep(.22, .5, r); }   // réseau de lumière au fond du bassin
  float f = .02 + .98 * pow(1. - max(dot(n, v), .0), 5.); f = min(f, typ == 3 ? .35 : typ == 0 ? mix(.50, .62, loin) : .72);
  vec3 r = reflect(-v, n), ciel = mix(uHoriz, uHaut, pow(clamp(r.y, 0., 1.), .55));
  // une mer ridée ne renvoie jamais l'horizon blanc : la face visible de chaque ride regarde plus haut dans le ciel
  if (typ == 0) ciel = mix(uHoriz * mix(vec3(.70, .84, .96), vec3(.88, .94, .99), loin), uHaut, pow(clamp(r.y * .8 + .10 + (a.z - .5) * .16, 0., 1.), .50));
  // entre deux berges, le regard rasant ne renvoie pas le ciel mais la rive : arbres, murs, herbes hautes
  if (douce) { float jour = dot(uHoriz, vec3(.3, .59, .11)); ciel = mix(vec3(.115, .125, .070) * jour * (.7 + .6 * lit2.z), ciel * vec3(.94, .98, .93), smoothstep(.04, .42, r.y + (c.x - .5) * .25)); }
  // écume : ourlet au bord, et vagues qui viennent mourir sur la plage
  float e = 0.;
  if (typ == 0) {
    #ifndef LARGE
    float dent = c.a * .5 + b.a * .5, fil = texture2D(tOndes, p / 8. + uT * .006).z * .55 + texture2D(tOndes, p.yx / 4. - uT * .009).z * .45, large = smoothstep(34., 9., bord) * smoothstep(.30, .52, texture2D(tOndes, p / 80. - uT * .003).z);
    // front de la vague : crête blanche et nette côté plage, dentelle qui s'étire et se déchire derrière elle
    float crete = smoothstep(.0, .012, rouleau) * (1. - smoothstep(.02, .085, rouleau)), traine = (1. - smoothstep(.05, .62, rouleau)) * smoothstep(.36 + .42 * rouleau, .60 + .42 * rouleau, fil);
    e = max(crete * smoothstep(.22, .46, dent), traine * .85) * large;
    // dernière lame : elle monte et redescend sur le sable, bordée d'un fil d'écume
    float lame = 1.6 + 1.3 * sin(uT * .45 + q0 * 9.); e = max(e, (1. - smoothstep(.25, .9, abs(bord - lame))) * smoothstep(.30, .52, fil) * .9);
    e = max(e, smoothstep(lame, lame * .35, bord) * smoothstep(.46, .66, fil) * .55);
    eau = mix(eau, vec3(.05, .27, .27), creux * .55) * (1. - .30 * creux * creux); f *= 1. - .7 * creux;                    // face de la vague : plus sombre et plus verte juste avant la crête
    #endif
    e = max(e, smoothstep(.80, .92, a.z * .6 + b.z * .5) * .35 * smoothstep(30., 60., bord) * (1. - smoothstep(300., 1200., d)));
  } else if (typ == 1) e = smoothstep(.9, .15, bord + (a.z - .5) * .8) * smoothstep(.35, .6, c.a) * .4;   // fine mousse au bord des étangs
  else if (typ == 2) e = smoothstep(.60, .78, c.z * .5 + b.z * .5) * .45 * smoothstep(.45, .12, prof) * smoothstep(0., .1, prof);   // petits remous sur les hauts-fonds
  gEau = vec4(ciel, f);
  diffuseColor.rgb = mix(eau, vec3(.86, .9, .9), e);
  diffuseColor.a = clamp(max(max(a0, f * smoothstep(0., .12, prof)), e), 0., 1.) * smoothstep(-.001, .03, prof + (typ > 2 ? 1. : 0.));
  gEau.a *= 1. - e;
}
`;

/** Matériau de l'eau. options.large : mer du lointain, sans données par sommet (toujours profonde, sans écume de bord). */
export function creeMateriauEau(J, { large = false } = {}) {
  const u = uniformes(J),
    m = new THREE.MeshPhongMaterial({ color: 0xffffff, specular: 0xfff2d8, shininess: 220, transparent: true, depthWrite: large });
  m.userData.partage = true;
  if (large) m.defines = { LARGE: '' };
  m.customProgramCacheKey = () => 'eau' + large;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\n' + (large ? '' : 'attribute vec3 color; ') + 'varying vec3 vEau; varying vec3 vMonde;')
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0., 1., 0.);')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n vEau = ${large ? 'vec3(1., 1., 0.)' : 'color'}; vMonde = (modelMatrix * vec4(position, 1.)).xyz;`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\n' + FRAG_ENTETE)
      .replace('#include <map_fragment>', FRAG_COULEUR)
      .replace(
        '#include <normal_fragment_begin>',
        'vec3 normal = normalize((viewMatrix * vec4(gNormEau, 0.)).xyz); float faceDirection = 1.; vec3 nonPerturbedNormal = normal;',
      )
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += gEau.rgb * gEau.a; diffuseColor.rgb *= 1. - gEau.a;');
  };
  return m;
}

let U = null;
function uniformes(J) {
  return (U ||= {
    tOndes: { value: textureOndes() },
    uT: { value: 0 },
    uHoriz: { value: new THREE.Color(0xcfe0ec) },
    uHaut: { value: new THREE.Color(0x3f7fc0) },
    uDec: { value: new THREE.Vector2() },
  });
}

export function init(J) {
  J.nature = Object.assign(J.nature || {}, { creeMateriauEau: o => creeMateriauEau(J, o) });
  J.monde.couche('eau', { materiau: creeMateriauEau(J), ombre: false, recoit: true, ordre: 2 });
}

const bleu = new THREE.Color(0x3a78bd);
export function maj(J, dt, t) {
  if (!U) return;
  const F = J.monde.F;
  U.uT.value = (U.uT.value + (J.dtReel ?? dt)) % 10000;
  U.uDec.value.set(F.x % 400, -(F.y % 400));
  // le ciel vu dans l'eau : couleur du brouillard à l'horizon, bleu au zénith, assombris ensemble le soir et la nuit
  if (J.scene.fog) U.uHoriz.value.copy(J.scene.fog.color);
  const h = U.uHoriz.value,
    l = Math.min(1, (h.r * 0.3 + h.g * 0.59 + h.b * 0.11) / 0.68);
  U.uHaut.value.copy(bleu).multiplyScalar(l).lerp(h, 0.12);
}
