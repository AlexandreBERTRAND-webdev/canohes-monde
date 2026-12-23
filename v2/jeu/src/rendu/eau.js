// Domaine Nature : eau (mer, étangs, lacs, rivières, canaux, piscines). La mer et les étangs (GLSL_MER) sont les mêmes dans les blocs et dans le lointain.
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

/**
 * Pleine mer, ports et étangs. La MÊME fonction sert aux blocs et au relief lointain (lointain_matiere.js) : c'est ce qui rend leur raccord invisible.
 * Tout dépend de la position dans le monde, de la distance et de la profondeur, jamais du maillage. Périodes : diviseurs de 8 000 m (1 600 m pour `rp`, tournée), voir uDec.
 * À placer après les fonctions de brume. mer(position, vers l'oeil, distance, profondeur, distance au rivage, 0 mer ou 1 étang).
 */
export const GLSL_MER = /* glsl */ `
uniform sampler2D tOndes, tBruit; uniform float uT; uniform vec3 uHaut, uSolDir, uSolCoul; uniform vec2 uDec;
struct Mer { vec3 eau, n, ciel, soleil; float f, mousse; vec4 a, b, c; };                  // couleur propre, normale, reflet du ciel et sa part, éclat du soleil, écume du large, ondes
Mer mer(vec2 p, vec3 v, float d, float prof, float bord, float lac) {
  Mer m; vec2 rp = vec2(.6 * p.x - .8 * p.y, .8 * p.x + .6 * p.y);
  // risées de vent, qui tordent aussi le dessin des vagues : aucun motif répété ne s'aligne vu d'avion
  vec4 ris = texture2D(tBruit, p / 8000. + uT * .00005); vec2 tord = (ris.rg - .5) * 420.;
  float vent = clamp(.5 + (ris.a * .55 + texture2D(tBruit, rp / 1600. - uT * .0003).g * .45 - .5) * 1.5, 0., 1.);
  float pres = 1. - smoothstep(20., 160., d), moyen = smoothstep(80., 500., d), loin = smoothstep(150., 800., d), large = smoothstep(700., 4000., d);
  m.a = texture2D(tOndes, (p + tord) / 40. + uT * vec2(.011, .006)); m.b = texture2D(tOndes, (rp + tord.yx) / 16. - uT * vec2(.013, .018)); m.c = texture2D(tOndes, p / 4. + uT * vec2(-.05, .04));
  // de loin, les petites ondes s'effacent devant la houle, puis devant les risées
  vec4 houle = texture2D(tOndes, (rp - tord) / 228.5714 + uT * vec2(.0021, -.0013)); m.a.xyz = mix(m.a.xyz, vec3(.5, .5, .4), loin * mix(.85, 1., large));
  float force = mix(mix(.35, 1., smoothstep(2., 50., bord)) * (.55 + .9 * vent), .45, lac), h = m.a.z - .4 + (houle.z - .4) * .5 * moyen * (1. - .6 * large);
  vec2 g = (m.a.xy - .5) * 1.1 + (m.b.xy - .5) * .8 * (1. - .8 * loin) + (m.c.xy - .5) * .7 * pres + (houle.xy - .5) * .55 * moyen * (1. - .6 * large);
  m.n = normalize(vec3(g.x * force, 1., g.y * force));
  float voile = 1. - exp(-prof * .95);
  m.eau = mix(mix(vec3(.17, .47, .43), vec3(.16, .25, .17), lac), mix(vec3(.012, .085, .15), vec3(.025, .085, .10), lac), voile);
  m.eau = (m.eau + vec3(.0, .05, .045) * h * (1. - voile * .6) * (1. - lac)) * mix(.80 + .42 * vent, 1., lac);
  m.f = min(.02 + .98 * pow(1. - max(dot(m.n, v), 0.), 5.), mix(.50, .62, loin));
  // une mer ridée ne renvoie jamais l'horizon blanc : la face visible de chaque ride regarde plus haut dans le ciel
  vec3 r = reflect(-v, m.n);
  m.ciel = mix(brumeHorizon(r) * mix(vec3(.70, .84, .96), vec3(.88, .94, .99), loin), uHaut, pow(clamp(r.y * .8 + .10 + (h - .1) * .16 + (vent - .5) * .22 * loin, 0., 1.), .50));
  // chemin de lumière du soleil ou de la lune : plus large au loin, où les rides ne se distinguent plus
  vec3 mi = normalize(v + uSolDir); float s = mix(220., 110., loin), rase = 1. - max(dot(v, mi), 0.); rase *= rase;
  m.soleil = uSolCoul * vec3(1., .89, .69) * mix(.30, .10, loin) * (.25 + 6. * rase * rase) * (s * .5 + 1.) * .08 * pow(max(dot(m.n, mi), 0.), s);
  m.mousse = smoothstep(.80, .92, m.a.z * .6 + m.b.z * .5) * .35 * smoothstep(.35, .65, vent) * smoothstep(30., 60., bord) * (1. - smoothstep(300., 1200., d)) * (1. - lac);
  return m;
}
`;

const FRAG_ENTETE = /* glsl */ `
uniform vec3 uHoriz;
varying vec3 vEau; varying vec3 vMonde;
vec3 gNormEau, gEclat; vec4 gEau; float gLuit, gOmbre;        // normale dans le monde, éclat du soleil ; reflet (couleur, part) ; part du brillant ordinaire, des ombres portées
`;
const OMBRE = 'if ( receiveShadow ) directLight.color *= ombreSoleil();'; // dans brume.js
const FRAG_COULEUR = /* glsl */ `
{
  vec2 p = vMonde.xz + uDec; float d = length(vViewPosition), prof = vEau.r * 8., bord = vEau.g * 60., e = 0., f, a0 = clamp(prof * 1.6, 0., 1.); int typ = int(vEau.b * 8. + .5);
  vec3 v = normalize(cameraPosition - vMonde), eau, ciel; gEclat = vec3(0.); gLuit = gOmbre = 1.;
  if (typ < 2) {
    // mer et étangs : même eau que le lointain. Près du bord, même pente du fond pour les blocs détaillés et légers
    if (typ == 0) prof = mix(min(prof, .12 + bord * .045), prof, smoothstep(45., 60., bord));
    Mer m = mer(p, v, d, prof, bord, float(typ)); vec4 a = m.a, b = m.b, c = m.c;
    eau = m.eau; f = m.f; ciel = m.ciel; e = m.mousse; gNormEau = m.n; gEclat = m.soleil; gLuit = 0.;
    gOmbre = 1. - smoothstep(120., 350., d);                  // seuls les blocs détaillés reçoivent les ombres : elles s'effacent avant leur bord
    if (typ == 1) e = smoothstep(.9, .15, bord + (a.z - .5) * .8) * smoothstep(.35, .6, c.a) * .4;       // fine mousse au bord des étangs
    else if (bord < 59.) {
      // rouleaux : la phase suit la distance au rivage, chaque vague avance vers la plage et se cabre dans les derniers mètres
      float q0 = texture2D(tOndes, p / 50. + uT * .002).z * .7 + texture2D(tOndes, p.yx / 400.).z * 1.6, rouleau = fract(bord / 13. + uT * .075 + q0);
      float creux = smoothstep(.70, .985, rouleau) * smoothstep(40., 14., bord) * smoothstep(1., 5., bord) * (1. - smoothstep(250., 700., d));
      // écume : ourlet au bord, et vagues qui viennent mourir sur la plage
      float dent = c.a * .5 + b.a * .5, fil = texture2D(tOndes, p / 8. + uT * .006).z * .55 + texture2D(tOndes, p.yx / 4. - uT * .009).z * .45, large = smoothstep(34., 9., bord) * smoothstep(.30, .52, texture2D(tOndes, p / 80. - uT * .003).z);
      // front de la vague : crête blanche et nette côté plage, dentelle qui s'étire et se déchire derrière elle
      float crete = smoothstep(.0, .012, rouleau) * (1. - smoothstep(.02, .085, rouleau)), traine = (1. - smoothstep(.05, .62, rouleau)) * smoothstep(.36 + .42 * rouleau, .60 + .42 * rouleau, fil);
      e = max(e, max(crete * smoothstep(.22, .46, dent), traine * .85) * large);
      // dernière lame : elle monte et redescend sur le sable, bordée d'un fil d'écume
      float lame = 1.6 + 1.3 * sin(uT * .45 + q0 * 9.); e = max(e, (1. - smoothstep(.25, .9, abs(bord - lame))) * smoothstep(.30, .52, fil) * .9);
      e = max(e, smoothstep(lame, lame * .35, bord) * smoothstep(.46, .66, fil) * .55);
      eau = mix(eau, vec3(.05, .27, .27), creux * .55) * (1. - .30 * creux * creux); f *= 1. - .7 * creux;                    // face de la vague : plus sombre et plus verte juste avant la crête
    }
  } else {
    // rivières et canaux : fond inégal, bancs de graviers et trous d'eau, pour ne pas voir une nappe d'un seul ton
    bool douce = typ == 2 || typ == 4; vec4 lit = texture2D(tOndes, p / 80.), lit2 = texture2D(tOndes, p.yx / 25.);
    if (typ == 2) prof *= smoothstep(.12, .50, lit.z * .62 + lit2.z * .38) * 1.1 + .30;
    float force = typ == 2 ? .6 : typ == 3 ? .22 : .5, pres = 1. - smoothstep(20., 160., d);
    vec4 a = texture2D(tOndes, p / 40. + uT * vec2(.011, .006)), b = texture2D(tOndes, p.yx / 12.5 - uT * vec2(.017, .023)), c = texture2D(tOndes, p / 4. + uT * vec2(-.05, .04));
    vec2 g = (a.xy - .5) * 1.1 * (typ == 3 ? 0. : 1.) + (b.yx - .5) * .8 * (1. - .6 * smoothstep(200., 900., d)) + (c.xy - .5) * .7 * pres;
    vec3 n = normalize(vec3(g.x * force, 1., g.y * force)); gNormEau = n;
    // couleurs de l'eau selon la profondeur, en lumière linéaire
    vec3 peu, fond; float voile;
    if (typ == 2) { peu = vec3(.125, .150, .090); fond = vec3(.030, .064, .046); voile = 1. - exp(-prof * 1.6); a0 = clamp(prof * 2.2, 0., .90); }
    else if (typ == 3) { peu = vec3(.30, .78, .84); fond = vec3(.07, .47, .62); voile = .5 + .5 * smoothstep(0., 2.2, bord); a0 = 1.; }
    else { peu = vec3(.13, .15, .085); fond = vec3(.036, .060, .036); voile = .35 + .5 * lit2.z; a0 = .30 + .58 * smoothstep(0., .8, bord); }
    eau = mix(peu, fond, voile);
    if (typ == 3) { float r = texture2D(tOndes, p / 2.5 + uT * .06).z * texture2D(tOndes, p.yx / 3.125 - uT * .05).z; eau *= .82 + 1.1 * smoothstep(.22, .5, r); }   // réseau de lumière au fond du bassin
    f = min(.02 + .98 * pow(1. - max(dot(n, v), .0), 5.), typ == 3 ? .35 : .72);
    vec3 r = reflect(-v, n); ciel = mix(uHoriz, uHaut, pow(clamp(r.y, 0., 1.), .55));
    // entre deux berges, le regard rasant ne renvoie pas le ciel mais la rive : arbres, murs, herbes hautes
    if (douce) { float jour = dot(uHoriz, vec3(.3, .59, .11)); ciel = mix(vec3(.115, .125, .070) * jour * (.7 + .6 * lit2.z), ciel * vec3(.94, .98, .93), smoothstep(.04, .42, r.y + (c.x - .5) * .25)); }
    if (douce) gLuit = mix(.34, .07, smoothstep(25., 220., d));   // le soleil fait briller une rivière ; vue de haut ou de loin, elle ne devient pas un ruban blanc
    if (typ == 2) e = smoothstep(.60, .78, c.z * .5 + b.z * .5) * .45 * smoothstep(.45, .12, prof) * smoothstep(0., .1, prof);   // petits remous sur les hauts-fonds
  }
  diffuseColor.rgb = mix(eau, vec3(.86, .9, .9), e);
  diffuseColor.a = clamp(max(max(a0, f * smoothstep(0., .12, prof)), e), 0., 1.) * smoothstep(-.001, .03, prof + (typ > 2 ? 1. : 0.));
  gEau = vec4(ciel, f * (1. - e)); gEclat *= 1. - e;
}
`;

/** Matériau de l'eau des blocs. */
function creeMateriauEau(J) {
  const u = uniformesEau(J),
    m = new THREE.MeshPhongMaterial({ color: 0xffffff, specular: 0xfff2d8, shininess: 220, transparent: true, depthWrite: false });
  m.userData.partage = true;
  m.customProgramCacheKey = () => 'eau';
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 color; varying vec3 vEau; varying vec3 vMonde;')
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0., 1., 0.);')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        // les blocs légers posent l'eau 30 cm trop haut : au large, tout le monde à zéro
        if (color.b < .06) transformed.y = mix(transformed.y, -modelMatrix[3].y / modelMatrix[1].y, smoothstep(.5, 1., color.g));
        vEau = color; vMonde = (modelMatrix * vec4(transformed, 1.)).xyz;`,
      );
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\n' + FRAG_ENTETE)
      .replace('#include <clipping_planes_pars_fragment>', '#include <clipping_planes_pars_fragment>\n' + GLSL_MER) // après les fonctions de brume
      .replace('#include <map_fragment>', FRAG_COULEUR)
      .replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace(OMBRE, 'if ( receiveShadow && gOmbre > 0. ) directLight.color *= mix( 1., ombreSoleil(), gOmbre );'))
      .replace('#include <specularmap_fragment>', 'float specularStrength = gLuit;')
      // le soleil pile dans l'axe : le reflet scintille, il n'éblouit pas (à Collioure, un bassin devenait un rectangle blanc)
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n\treflectedLight.directSpecular = min(reflectedLight.directSpecular, vec3(.4));')
      .replace(
        '#include <normal_fragment_begin>',
        'vec3 normal = normalize((viewMatrix * vec4(gNormEau, 0.)).xyz); float faceDirection = 1.; vec3 nonPerturbedNormal = normal;',
      )
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += gEau.rgb * gEau.a + gEclat; diffuseColor.rgb *= 1. - gEau.a;');
  };
  return m;
}

const PERIODE = 8000; // m : multiple commun des périodes des ondes et des risées
let U = null;
/** Réglages de l'eau, un seul objet pour les blocs et le lointain : mêmes vagues au même instant. */
export function uniformesEau(J) {
  return (U ||= {
    tOndes: { value: textureOndes() },
    tBruit: { value: J.bruit },
    uT: { value: 0 },
    uHoriz: { value: new THREE.Color(0xcfe0ec) },
    uHaut: { value: new THREE.Color(0x3f7fc0) },
    uDec: { value: new THREE.Vector2() },
    uSolDir: { value: J.dirSoleil },
    uSolCoul: { value: J.soleil.color },
  });
}

export function init(J) {
  J.monde.couche('eau', { materiau: creeMateriauEau(J), ombre: false, recoit: true, ordre: 2 });
  J.monde.surBloc(function* (b) {
    for (const o of b.groupe.children.filter(o => o.isMesh && o.name === 'eau')) {
      poseRuisseaux(J.monde, b, o);
      yield;
    }
  });
}

/** Les rubans des ruisseaux sont à plat, à la hauteur de leur berge la plus haute : sur un versant ils flottaient à un mètre du sol. On les repose sur le terrain. */
function poseRuisseaux(M, b, o) {
  const { position: P, color: C } = o.geometry.attributes,
    { position: O, scale: E } = o;
  for (let i = 0; i < P.count; i++) {
    if (Math.round(C.getZ(i) * 8) !== 4) continue; // 4 : ruisseau ou petit canal
    const z = M.solEn(b.x0 + O.x + P.getX(i) * E.x, b.y0 - O.z - P.getZ(i) * E.z) + 0.07;
    if (O.y + P.getY(i) * E.y - z > 0.1) P.setY(i, Math.max(0, Math.min(1, (z - O.y) / E.y)));
  }
}

const bleu = new THREE.Color(0x3a78bd);
export function maj(J, dt, t) {
  if (!U) return;
  const F = J.monde.F;
  U.uT.value = (U.uT.value + (J.dtReel ?? dt)) % 10000;
  U.uDec.value.set(F.x % PERIODE, -(F.y % PERIODE));
  // le ciel vu dans l'eau : couleur du brouillard à l'horizon, bleu au zénith, assombris ensemble le soir et la nuit
  if (J.scene.fog) U.uHoriz.value.copy(J.scene.fog.color);
  const h = U.uHoriz.value,
    l = Math.min(1, (h.r * 0.3 + h.g * 0.59 + h.b * 0.11) / 0.68);
  U.uHaut.value.copy(bleu).multiplyScalar(l).lerp(h, 0.12);
}
