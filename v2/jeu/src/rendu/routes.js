// Domaine Routes : matériaux de la chaussée (enrobé, lignes peintes), du marquage posé, des trottoirs, des ouvrages et des voies ferrées.
// Les lignes longues sont dessinées ici à partir du code de marquage porté par chaque triangle (v2/generateur/routes_marquage.py) :
// elles restent nettes de près, ne scintillent pas de loin et ne coûtent aucun triangle.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { balise, remplit } from '../noyau/images.js';
import { sansFaute } from '../noyau/fichiers.js';
import { init as passages } from './passages.js';
import { MATIERES_NATURE, TEINTES_NATURE } from './terrain.js';

const NB_MATIERES = 8;                                             // couches de textures/routes.jpg, voir MATIERE
const MATIERE = `
#define ENROBE 0.
#define GRAVE 1.
#define PIERRE 2.
#define HERBE 3.
#define TERRE 4.
#define BETON 5.
#define MOELLON 6.
#define DALLES 7.
`;

/** Charge l'image des matières (512 px chacune, empilées) dans une texture en couches, avec mipmaps. */
async function chargeMatieres(J) {
  const n = J.qualite.niveau > 0 ? 512 : 256;
  const lis = async () => { const im = await balise('textures/routes.jpg'), c = document.createElement('canvas'); c.width = n; c.height = n * NB_MATIERES;
    const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0, n, n * NB_MATIERES); URL.revokeObjectURL(im.src);
    return { data: new Uint8Array(g.getImageData(0, 0, n, n * NB_MATIERES).data.buffer), width: n, height: n, depth: NB_MATIERES }; };
  const q = await sansFaute('routes', lis, { data: new Uint8Array([128, 128, 128, 255]), width: 1, height: 1, depth: 1 }, p => remplit(t, p));   // sans l'image : un enrobé uni, avec ses lignes
  const t = new THREE.DataArrayTexture(q.data, q.width, q.height, q.depth);
  Object.assign(t, { format: THREE.RGBAFormat, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, needsUpdate: true });
  t.anisotropy = Math.min(J.renderer.capabilities.getMaxAnisotropy(), J.qualite.tactile ? 4 : 8); t.userData = { partage: true };
  return t;
}

// ── morceaux de shader communs ──
// Loin de la caméra, la voirie est légèrement soulevée : le relief simplifié (mailles de 10 à 50 m) ne la recouvre pas.
const SOMMET_PROJETE = `#include <project_vertex>
  float loin = clamp((length(mvPosition.xyz) - 200.) * .0028, 0., 3.5);
  mvPosition.xyz += (viewMatrix * vec4(0., 1., 0., 0.)).xyz * loin;
  gl_Position = projectionMatrix * mvPosition;`;
const VAR_SOMMET = `uniform vec2 origine; attribute float sty; varying vec3 vMonde; varying vec2 vPlan; varying float vSty;`;
const VAR_FRAG = `precision highp sampler2DArray; uniform sampler2DArray matieres, sols; uniform vec4 natMat[20]; uniform vec3 natTeinte[20]; varying vec3 vMonde; varying vec2 vPlan; varying float vSty; ${MATIERE}
  vec3 lin(vec3 c) { return pow(c, vec3(2.2)); }
  // même correction de la photo et même mélange que le relief (terrain.js) : un bas-côté a la couleur du terrain qu'il touche
  vec3 teinteTerrain(vec3 c, vec3 propre, float part) { float l = dot(c, vec3(.3, .59, .11)); c = c * (1. + .9 * exp(-l * 14.)) + vec3(.012, .013, .006); l = dot(c, vec3(.3, .59, .11)); c = mix(vec3(l), c, 1.3);
    c.b = min(c.b, max(c.g * .96, c.r * .9)); c.r = min(c.r, c.g * 1.16); c = clamp(c * vec3(1.04, 1.03, .96), .004, .9);
    return mix(propre, c * clamp(mix(dot(propre, vec3(.3, .59, .11)) / max(dot(c, vec3(.3, .59, .11)), .01), 1., .55), .6, 1.7), part); }
  vec3 mat(float k, vec2 p) { return texture(matieres, vec3(p, k)).rgb; }
  float gris(float k, vec2 p) { return texture(matieres, vec3(p, k)).r * 2.; }                 // détail autour de 1
  float hach(vec2 p) { vec3 q = fract(p.xyx * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float bruit(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(hach(i), hach(i + vec2(1., 0.)), f.x), mix(hach(i + vec2(0., 1.)), hach(i + vec2(1., 1.)), f.x), f.y); }`;

// Textures de sol du domaine Nature (terrain.js) : les bas-côtés portent la même herbe et la même terre que le terrain qu'ils touchent.
const SOLS = { value: null };

// Le monde est recentré autour du joueur : on rend leur place aux grains et aux taches (modulo 10 km), sinon ils sauteraient.
const ORIGINE = { value: new THREE.Vector2() }, recale = F => ORIGINE.value.set(F.x % 10000 - 5000, 5000 - F.y % 10000);

/** Matériau standard dont l'aspect est calculé par `corps` : GLSL qui remplit `teinte` (sRGB), `rugosite`, `metal`, `lueur`
 *  et `bosse` (hauteur du grain en mètres, sert à incliner la normale de près). */
function materiau(J, cle, tex, { corps, fonctions = '', plat = false, options = {} }) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: !plat, roughness: .92, metalness: 0, ...options }), fin = J.qualite.niveau > 0;
  m.userData.partage = true; if (fin) m.defines.FIN = '';
  m.customProgramCacheKey = () => 'routes-' + cle + (fin ? '-fin' : '');
  m.onBeforeCompile = s => {
    s.uniforms.matieres = { value: tex }; s.uniforms.sols = SOLS; s.uniforms.origine = ORIGINE; s.uniforms.natMat = { value: MATIERES_NATURE }; s.uniforms.natTeinte = { value: TEINTES_NATURE };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + VAR_SOMMET)
      .replace('#include <uv_vertex>', '#include <uv_vertex>\n vPlan = uv / 64.; vSty = sty;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vMonde = (modelMatrix * vec4(position, 1.)).xyz + vec3(origine.x, 0., origine.y);')
      .replace('#include <project_vertex>', SOMMET_PROJETE);
    if (plat) s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0., 1., 0.);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + VAR_FRAG + fonctions)
      .replace('#include <color_fragment>', `vec3 teinte = vColor.rgb, lueur = vec3(0.); float rugosite = .92, metal = 0., bosse = 0.;
        { ${corps}
        }
        diffuseColor.rgb = lin(clamp(teinte, 0., 1.)); totalEmissiveRadiance += lueur;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = rugosite;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metal;')
      .replace('#include <normal_fragment_maps>', (plat ? 'if (vSty > 191.5) normal = normalize(mix(normal, (viewMatrix * vec4(0., 1., 0., 0.)).xyz, .85));      // un parking en pente douce : pas de facettes de 5 m\n' : '') + (fin ? `{ float pres = 1. - clamp(length(vViewPosition) / 28., 0., 1.);                 // grain en relief, seulement de près
        // dérivées calculées hors du « if » : dedans, une vraie carte graphique rend n'importe quoi à la limite (ligne blanche au sol)
        vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx); vec2 db = vec2(dFdx(bosse), dFdy(bosse)); float det = dot(sx, r1) * faceDirection;
        vec3 nb = abs(det) * normal - sign(det) * (db.x * r1 + db.y * r2) * pres; if (pres > 0. && dot(nb, nb) > 1e-20) normal = normalize(nb); }` : ''));
  };
  return m;
}

// ── chaussée ──
const LIGNES = `
  // couverture d'une ligne de largeur l centrée en c, vue par un pixel de largeur a (jamais de scintillement)
  float trait(float x, float c, float l, float a) { float g = max(x - a * .5, c - l * .5), d = min(x + a * .5, c + l * .5); return clamp((d - g) / a, 0., 1.); }
  float cumul(float s, float plein, float per) { return floor(s / per) * plein + min(mod(s, per), plein); }
  // part peinte d'un trait discontinu : plein sur « plein » mètres, période « per »
  float tirets(float s, float plein, float per, float a) { return a > per ? plein / per : clamp((cumul(s + a * .5 + per, plein, per) - cumul(s - a * .5 + per, plein, per)) / a, 0., 1.); }
  float traces(float x, float c) { float d = abs(abs(x - c) - .8); return exp(-d * d * 12.); }
  vec2 hach2(vec2 p) { return vec2(hach(p + 3.7), hach(p.yx * 1.31 + 41.3)); }
  #define PEINTURE vec3(.90, .895, .865)
  // peinture qui a vécu : grain du gravier qui réapparaît, zones plus passées ; le grain est lu par l'appelant, hors de toute condition
  float usure(vec2 p, float loinP, float grain) { return mix(clamp(.70 + .30 * smoothstep(.22, .62, grain * .5 + bruit(p * 1.3) * .30), 0., 1.), .88, loinP) - .10 * smoothstep(.55, .8, bruit(p * .23 + 3.)); }
  float segment(vec2 p, vec2 a, vec2 b) { vec2 q = p - a, d = b - a; return length(q - d * clamp(dot(q, d) / dot(d, d), 0., 1.)); }
  // silhouette assise dans une roue, 1,3 m de haut : repère d'une place handicapée. q en mètres, a = largeur d'un pixel
  float fauteuil(vec2 q, float a) { float d = length(q - vec2(-.06, .52)) - .10;
    d = min(d, segment(q, vec2(-.05, .34), vec2(-.02, -.02)) - .055); d = min(d, segment(q, vec2(-.04, .18), vec2(.22, .16)) - .04); d = min(d, segment(q, vec2(-.02, -.02), vec2(.26, -.04)) - .055); d = min(d, segment(q, vec2(.26, -.04), vec2(.38, -.42)) - .05);
    vec2 w = q - vec2(-.03, -.22); float roue = abs(length(w) - .29) - .04; if (w.x > .02 && w.y > .10) roue = 1.; return clamp(.5 - min(d, roue) / a, 0., 1.); }
  float fonte = 0., fonteT = .2;`;

// Tout ce qui se répète le long d'une rue est tiré au sort par tronçon de quelques mètres (abscisse) et par rue (teinte de l'enrobé, propre à chacune) :
// réparations, tranchées, plaques d'égout, grilles d'eau de pluie. Rien ne revient au même endroit autour de la voiture.
const CORPS_CHAUSSEE = `
  float code = floor(vSty + .5), axe = mod(code, 8.), rive = mod(floor(code / 8.), 8.), famille = floor(code / 64.);
  float x = vPlan.x, s = vPlan.y, demi = vColor.g * 20., t = vColor.r, bord = vColor.b;
  // famille 3 : parking (generateur/decor_parkings.py). Les places sont peintes ici : plan = 8 x (profondeur ramenée à 5 m, rang x 2,5 m - 60), couleur = (âge, largeur / 10, longueur / 10)
  vec2 p = vMonde.xz; bool pl = famille > 2.5, coeur = pl || demi > 19.;   // coeur : carrefour, x y est la distance au bord
  float eb = coeur ? x : demi - abs(x), loinP = clamp(length(vViewPosition) / 90., 0., 1.);
  float tache = bruit(p * .21) * .6 + bruit(p * .037) * .4;
  if (pl) bord = 0.;
  if (famille > 1.5 && !pl) {                                      // autres revêtements
    float g = mix(gris(GRAVE, p * .5), 1., loinP * .5); bosse = g * .008; rugosite = .97;
    if (axe < .5) teinte = mix(vec3(.60, .565, .50), vec3(.50, .46, .39), tache) * mix(.75, 1.12, g * .5);           // grave
    else if (axe < 1.5) { vec3 te = mat(TERRE, p * .25); teinte = te * mix(vec3(.92, .86, .78), vec3(.74, .67, .56), tache); }   // terre
    else if (axe < 2.5) {                                           // voie sans voitures. rive : 0 rue piétonne, 1 piste cyclable en enrobé (la règle), 2 rouge, 3 verte, 4 bleue (là où OpenStreetMap le dit)
      float gE = gris(ENROBE, p * .5), axP = max(fwidth(x), .004), asP = max(fwidth(s), .004);
      if (rive < .5) teinte = mix(vec3(.62, .59, .545), vec3(.54, .51, .465), tache) * mix(.85, 1.12, gE * .5);
      else {
        teinte = rive < 1.5 ? mix(vec3(.43, .42, .405), vec3(.52, .505, .48), tache) : rive < 2.5 ? mix(vec3(.55, .33, .28), vec3(.60, .40, .34), tache) : rive < 3.5 ? mix(vec3(.31, .44, .34), vec3(.38, .50, .39), tache) : mix(vec3(.30, .40, .52), vec3(.38, .47, .57), tache);
        teinte *= mix(.8, 1.15, gE * .5);
        teinte = mix(teinte, PEINTURE, (coeur ? 0. : trait(x, 0., .10, axP)) * tirets(s, 1.5, 5., asP) * usure(p, loinP, gE) * .9); rugosite = .93;
      }
    }
    else teinte = vec3(.64, .63, .60) * mix(.85, 1.1, gris(BETON, p * .25) * .5);
    if (axe < 1.5 && demi < 5.) { float bande = exp(-pow(abs(x) / .42, 2.)), bordH = smoothstep(demi - .75, demi - .05, abs(x) + (bruit(p * 1.7) - .5) * .7);
      vec3 herbe = mat(HERBE, p * .5) * vec3(1.05, 1., .9); teinte = mix(teinte, herbe, bande * smoothstep(.35, .75, bruit(p * .9)) * .75); teinte = mix(teinte, herbe, bordH * .85); }
  } else {
    float ax = max(fwidth(x), .004), as = max(fwidth(s), .004), ae = max(fwidth(eb), .004), rue = floor(t * 255. + .5), age = clamp(t, 0., 1.);
    // enrobé : grain du gravier, grandes nuances, traces de roulement claires et polies, filet sombre d'huile au milieu de la voie
    vec3 neuf = vec3(.300, .286, .264), vieux = vec3(.548, .518, .470); if (pl) { neuf = vec3(.282, .274, .262); vieux = vec3(.500, .484, .456); }   // un parking est moins poussiéreux qu'une petite route : plus gris
    float gravier = gris(GRAVE, p * 1.1), gr = (gravier - 1.) * (1. - min(1., loinP * 2.2)), grain = 1. + (gris(ENROBE, p * .37) - 1.) * .30 * (1. - min(1., loinP * 1.9)) + gr * .85 + .16 * smoothstep(.28, .5, gr);
    float ton = age + (tache - .5) * .30; bosse = (1. + gr) * .0035; rugosite = .92 - .10 * tache;
    if (!coeur) {
      float centre = axe > 3.5 && axe < 4.5 ? demi * .5 : demi > 2.3 && axe < 4. ? demi * .5 : 0., tr = axe < 5. ? traces(abs(x), centre) : 0., hu = axe < 5. ? exp(-pow((abs(x) - centre) / .28, 2.)) : 0.;
      ton += .11 * tr - .12 * hu * (.4 + .6 * tache); rugosite -= .12 * tr; bosse *= 1. - .5 * tr;
      #ifdef FIN
      float net = 1. - smoothstep(.35, .8, loinP);
      if (net > 0. && axe < 5.) {
        // réparation rectangulaire, d'une voie ou plus large, plus sombre ou plus claire, bordée d'un joint de bitume
        float c = floor(s / 26.), u = s - c * 26.; vec2 h1 = hach2(vec2(c, rue)), h2 = hach2(vec2(c + 71., rue)), h3 = hach2(vec2(c + 139., rue));
        if (h1.x < .10 + .55 * age) { vec2 demiP = vec2(mix(.45, 1., h1.y) * demi * .5, mix(.8, 4.6, h2.x * h2.x)), q = abs(vec2(x - (h2.y < .5 ? -1. : 1.) * (demi * .96 - demiP.x), u - mix(6., 20., h3.x))) - demiP;
          float e = max(q.x, q.y), dans = clamp(.5 - e / max(ax, as), 0., 1.), joint = 1. - clamp((abs(e) - .018) / max(ax, as) + .5, 0., 1.);
          ton = mix(ton, ton + (h3.y < .7 ? -.24 : .13), dans * net); rugosite = mix(rugosite, .95, dans); ton -= joint * .30 * net * min(1., .05 / max(ax, as)); }
        // joint de deux bandes d'enrobé, au milieu des vieilles rues
        if (age > .4) ton -= .13 * trait(x + (bruit(vec2(s * .35, rue)) - .5) * .07, .06, .022, ax) * smoothstep(.35, .6, bruit(vec2(s * .09, rue + 5.))) * net;
        // rares fissures fines, dans quelques vieilles rues seulement
        if (age > .47 && h2.x > .80) { float d = abs(x - (h1.y - .5) * demi * 1.3 - (bruit(vec2(s * .7, rue)) - .5) * .5 - (bruit(vec2(s * 3.7, rue + 9.)) - .5) * .11);
          ton -= .34 * clamp(.5 + (.004 - d) / ax, 0., 1.) * min(1., .012 / ax) * smoothstep(0., 3., u - 3.) * smoothstep(0., 3., 21. - u) * net; }
        if (famille > .5) {                                        // en ville : tranchée des réseaux, plaques de fonte, grilles
          float k = floor(s / 34.), v = s - k * 34.; vec2 g1 = hach2(vec2(k + 17., rue)), g2 = hach2(vec2(k + 211., rue));
          if (g1.x < .30) { float w = abs(v - 4.) - mix(.22, .45, g1.y), da = clamp(.5 - w / as, 0., 1.); ton = mix(ton, ton - .20, da * net); ton -= .22 * net * (1. - clamp((abs(w) - .015) / as + .5, 0., 1.)) * min(1., .04 / as); }
          vec2 c0 = vec2(x - (g2.y - .5) * demi * .9, v - 9. - 20. * g2.x); float r = length(c0);
          if (g1.y < .72 && r < .55) { float a = max(ax, as), rond = clamp(.5 - (r - .34) / a, 0., 1.), cercle = 1. - clamp((abs(r - .325) - .018) / a + .5, 0., 1.);
            vec2 m = abs(fract(c0 * 9.) - .5); float relief = smoothstep(.30, .22, max(m.x, m.y)) * step(r, .28) * (1. - smoothstep(.01, .05, a));
            ton -= (1. - rond) * clamp(.5 - (r - .44) / a, 0., 1.) * .16; fonte = rond; fonteT = .20 + .10 * relief - .10 * cercle; bosse = mix(bosse, relief * .006, rond); }
          if (bord > .75) { vec2 e = vec2(eb - .26, mod(s + rue * 1.7, 26.) - 13.) ; vec2 q = abs(e) - vec2(.20, .34); float a = max(ae, as), g = clamp(.5 - max(q.x, q.y) / a, 0., 1.);
            if (g > 0.) { fonte = g; fonteT = mix(.24, .05, smoothstep(.25, .35, abs(fract(e.y * 11.) - .5)) * step(abs(e.x), .16)); } } }
      }
      #endif
    }
    teinte = mix(neuf, vieux, clamp(ton, 0., 1.)) * (ton < 0. ? 1. + ton * .8 : 1.) * grain;
    // bord : terre et gravillons en campagne, caniveau de béton le long d'un trottoir
    if (bord > .75) { float can = clamp((.24 - eb) / ae + .5, 0., 1.), j = coeur ? 0. : trait(mod(s, 1.), .5, .012, as);
      teinte = mix(teinte, vec3(.60, .588, .555) * mix(.80, 1.10, gris(BETON, p * .5) * .5) * (1. - .22 * smoothstep(.12, .0, eb)) * (1. - .45 * j), can * (1. - fonte)); teinte *= 1. - .35 * trait(eb, .245, .014, ae); teinte *= 1. - .10 * smoothstep(.7, .24, eb) * (1. - can); }
    else if (bord > .2) { float b = smoothstep(.5, .0, eb + (bruit(p * 2.3) - .5) * .4 + (bruit(p * .4) - .5) * .3); teinte = mix(teinte, vec3(.52, .47, .39) * mix(.75, 1.15, gris(GRAVE, p * .5) * .5), b * .75); }
    teinte = mix(teinte, vec3(fonteT) * vec3(1., .97, .93) * mix(.8, 1.15, gris(BETON, p) * .5), fonte); rugosite = mix(rugosite, .55, fonte); metal = .5 * fonte;
    // ── peinture : bords nets, usure légère, plus forte dans les traces de roues ──
    float pe = 0.;
    if (pl) {
      if (rive > 1.5) teinte = mat(DALLES, p * .33) * vec3(1.05, 1., .94) * mix(.88, 1.06, tache);
      else if (rive > .5) teinte = vec3(.64, .628, .60) * mix(.86, 1.1, gris(BETON, p * .25) * .5) * mix(.90, 1.05, tache) * (1. - .22 * max(trait(mod(p.x, 5.), 2.5, .016, ax * .02 + fwidth(p.x)), trait(mod(p.y, 5.), 2.5, .016, fwidth(p.y))) * (1. - loinP));
      if (axe > .5 && axe < 2.5) {
        float lar = max(vColor.g * 10., 1.), lon = max(vColor.b * 10., 1.), fx = lon / 5., fy = lar / 2.5, X = x / 8. * fx, Y = (s / 8. + 60.) * fy, aX = max(ax / 8. * fx, .004), aY = max(as / 8. * fy, .004), rang = floor(Y / lar + .002), u = Y - rang * lar - lar * .5;
        bool file = lar > lon;                                     // places en file le long d'une rue
        vec2 h = hach2(vec2(rang, floor(p.x * .05) + floor(p.y * .05) * 7.)); float net = 1. - smoothstep(.4, 1., loinP), huile = exp(-dot(vec2(u, X - lon * mix(.3, .7, h.y)) / vec2(.42, .7), vec2(u, X - lon * mix(.3, .7, h.y)) / vec2(.42, .7)));
        teinte *= 1. - (.10 + .22 * h.x) * huile * (.5 + .5 * tache) * net; rugosite = mix(rugosite, .7, huile * h.x * net);
        pe = trait(abs(u), lar * .5, .10, aY);                     // un trait entre deux places, large de 10 cm
        if (axe > 1.5) { float bleu = clamp((lar * .5 - .12 - abs(u)) / aY + .5, 0., 1.) * clamp((X - .10) / aX + .5, 0., 1.) * clamp((lon - .12 - X) / aX + .5, 0., 1.);
          teinte = mix(teinte, vec3(.145, .315, .60) * mix(.85, 1.12, gravier * .5), bleu * .9 * usure(p + 7., loinP, gravier)); rugosite = mix(rugosite, .7, bleu);
          pe = max(max(pe, trait(X, lon - .05, .10, aX)), fauteuil(vec2(u, X - lon * .45) / 1.05, max(aX, aY))); }
        else if (file) pe = max(pe, trait(X, .05, .10, aX));
        else pe = max(pe * step(.0, X), trait(X, lon, .10, aX));
        pe *= .92; }
    }
    if (!coeur) {
      float T1 = tirets(s, 3., 13., as), T2 = tirets(s, 3., 6.5, as), T3 = tirets(s, 3., 13. / 3., as), T4 = tirets(s, 39., 52., as);
      if (axe > .5 && axe < 1.5) pe = trait(x, 0., .12, ax) * T1;
      else if (axe > 1.5 && axe < 2.5) pe = trait(x, 0., .12, ax) * T3;
      else if (axe > 2.5 && axe < 3.5) pe = trait(x, 0., .13, ax);
      else if (axe > 3.5 && axe < 4.5) pe = trait(x, 0., .14, ax) * T1;
      else if (axe > 4.5 && axe < 5.5) pe = trait(abs(x), demi / 3., .14, ax) * T1;
      else if (axe > 5.5) { pe = trait(x, demi - 4.5, .16, ax) * T1; if (axe > 6.5) pe = max(pe, trait(x, demi - 8., .16, ax) * T1); }
      float bau = axe > 5.5 ? demi - 1. - 3.5 * (axe - 4.) : 0.;                                   // bord droit des voies sur autoroute
      float rg = demi - .2, rd = -demi + .2;
      if (rive > .5 && rive < 1.5) pe = max(pe, trait(abs(x), rg, .16, ax) * T2);
      else if (rive > 1.5 && rive < 2.5) pe = max(pe, trait(x, rg, .16, ax) * T2);
      else if (rive > 2.5 && rive < 3.5) pe = max(pe, trait(x, rd, .16, ax) * T2);
      else if (rive > 3.5 && rive < 4.5) pe = max(pe, max(trait(x, demi - 1., .22, ax), trait(x, bau, .22, ax) * T4));
      else if (rive > 4.5) { float g = axe > 5.5 ? demi - 1. : demi - .25, d = axe > 5.5 ? bau : -demi + .25;
        if (rive < 6.5) pe = max(pe, trait(x, g, .18, ax)); if (rive < 5.5 || rive > 6.5) pe = max(pe, trait(x, d, .18, ax) * T2); }
    }
    if (pe > 0.) { teinte = mix(teinte, PEINTURE, pe * usure(p, loinP, gravier)); rugosite = mix(rugosite, .62, pe); bosse = mix(bosse, .0012 + bosse * .3, pe); }
  }`;

const CORPS_MARQUAGE = `
  vec2 p = vMonde.xz; float loinP = clamp(length(vViewPosition) / 90., 0., 1.), gravier = gris(GRAVE, p * 1.1);
  teinte = mix(vec3(.42, .41, .395), PEINTURE * vColor.r / .93, usure(p, loinP, gravier)); rugosite = .62; bosse = gravier * .001;`;

// ── trottoirs, bordures, murs, ouvrages : un style par matière ──
// Sur un trottoir, vPlan = (distance au bord de la chaussée, abscisse le long du bord) : joints, dalles et raccords suivent la rue.
const SOLS_PIETONS = `
  // pavage à joints décalés : q = position, t = taille d'un élément (rang, longueur), v = écart de ton d'un élément à l'autre
  vec3 paves(vec2 q, vec2 t, vec3 ton, float v, vec2 p, float tache, float loinP) {
    float rang = floor(q.x / t.x), y = q.y + mod(rang, 2.) * t.y * .5, col = floor(y / t.y), ax = max(fwidth(q.x), .003), ay = max(fwidth(q.y), .003), h = hach(vec2(rang, col) + 7.);
    float joint = max(trait(q.x - rang * t.x, 0., .016, ax) + trait(q.x - rang * t.x, t.x, .016, ax), trait(y - col * t.y, 0., .016, ay) + trait(y - col * t.y, t.y, .016, ay));
    float net = 1. - smoothstep(.25, .9, max(ax / t.x, ay / t.y)), gr = gris(BETON, p * .5) - 1.;
    return ton * (1. + (h - .5) * 2. * v * net + gr * .22) * (1. - .42 * min(joint, 1.)) * mix(.88, 1.06, tache); }
  // enrobé clair ou béton, avec reprises, joints, tampons carrés des réseaux et traces d'usage
  vec3 solTrottoir(vec2 p, float d, float s, float tache, float loinP) {
    float quartier = smoothstep(.42, .52, bruit(vMonde.xz * .009 + 3.1)), gr = (gris(GRAVE, p * 1.1) - 1.) * (1. - min(1., loinP * 2.5)), ad = max(fwidth(d), .004), as = max(fwidth(s), .004);
    vec3 enr = vec3(.492, .468, .430) * (1. + (gris(ENROBE, p * .37) - 1.) * .22 + gr * .7), bet = vec3(.635, .61, .565) * (1. + (gris(BETON, p * .25) - 1.) * .22 + gr * .25), c = mix(enr, bet, quartier) * mix(.90, 1.06, tache);
    #ifdef FIN
    float net = 1. - smoothstep(.3, .75, loinP);
    if (net > 0.) {
      c *= 1. - .26 * quartier * net * trait(mod(s, 4.), 2., .014, as) * min(1., .03 / as);                             // joints du béton
      float k = floor(s / 20.), u = s - k * 20., h = hach(vec2(k, 3.) + floor(vMonde.xz / 300.)), h2 = hach(vec2(k, 19.)), h3 = hach(vec2(k, 47.));
      if (h < .38) { float w = abs(u - 10.) - mix(.35, 2.4, h2 * h2), a = clamp(.5 - w / as, 0., 1.); c *= 1. - (h3 < .65 ? .16 : -.09) * a * net; c *= 1. - .22 * net * (1. - clamp((abs(w) - .012) / as + .5, 0., 1.)) * min(1., .03 / as); }
      if (h2 > .45) { vec2 q = abs(vec2(d - .75, u - 3. - 12. * h3)) - vec2(.22, .34); float a = max(ad, as), e = max(q.x, q.y), t = clamp(.5 - e / a, 0., 1.);
        c = mix(c, vec3(.33, .32, .305) * (.85 + .3 * gris(BETON, p) * .5), t * net * .85); c *= 1. - .35 * net * (1. - clamp((abs(e) - .014) / a + .5, 0., 1.)) * min(1., .03 / a); }
    }
    #endif
    return c; }`;
const CORPS_MATIERES = `
  // toutes les dérivées ici, jamais sous une condition sur d : un liseré clair courait le long des trottoirs
  float pasD = max(fwidth(vPlan.x), .004), pasS = max(fwidth(vPlan.y), .004);
  float k = floor(vSty + .5); vec3 nw = cross(dFdx(vViewPosition), dFdy(vViewPosition)); nw = (vec4(nw / max(length(nw), 1e-20), 0.) * viewMatrix).xyz; bool dessus = abs(nw.y) > .55;
  vec2 p = dessus ? vMonde.xz : abs(nw.x) > abs(nw.z) ? vec2(vMonde.z, vMonde.y) : vec2(vMonde.x, vMonde.y);
  float tache = bruit(p * .31) * .6 + bruit(p * .06) * .4, d = vPlan.x, loinP = clamp(length(vViewPosition) / 90., 0., 1.); vec3 c = vColor.rgb * 2.; rugosite = .93;
  if (k > 1.5 && k < 9.5 || k > 11.5 && k < 12.5 || k > 16.5 && k < 17.5) bosse = (k > 8.5 && k < 9.5 ? mat(PIERRE, p * .33).g : k > 11.5 && k < 12.5 ? mat(MOELLON, p * .4).g : k < 3.5 && k > 2.5 ? mat(HERBE, p * .5).g : gris(GRAVE, p * .5) * .5) * .03; else if (k < 12.5 || k > 15.5) bosse = gris(BETON, p * .5) * .003;
  if (k < .5) teinte = vec3(.66, .655, .635) * mix(.86, 1.1, gris(BETON, p * .5) * .5);                                                     // bordure
  else if (k < 7.5) {
    if (k < 1.5) teinte = solTrottoir(p, d, vPlan.y, tache, loinP);
    else if (k < 2.5) teinte = paves(vec2(d, vPlan.y), vec2(.16, .20), vec3(.63, .58, .515), .16, p, tache, loinP);
    else if (k < 3.5) { float sec = smoothstep(.34, .66, bruit(p * .16 + 11.) * .7 + tache * .3);                                               // gazon tondu, grillé par plaques : même herbe que le terrain
      vec3 brin = mix(texture(sols, vec3(p / 4., 0.)).rgb, texture(sols, vec3(p / 5., 9.)).rgb, sec) * 4.; teinte = pow(max(mix(vec3(1.), brin, .92) * mix(vec3(.150, .185, .058), vec3(.300, .275, .110), sec), vec3(0.)), vec3(1. / 2.2)); }
    else if (k < 4.5) teinte = vec3(.72, .69, .63) * mix(.7, 1.2, gris(GRAVE, p * .5) * .5);
    else if (k < 5.5) teinte = mat(TERRE, p * .25) * .8;
    else if (k < 6.5) teinte = vec3(.60, .59, .565) * mix(.85, 1.1, gris(BETON, p * .25) * .5);
    else { float gr = (gris(GRAVE, p * 1.1) - 1.) * (1. - min(1., loinP * 2.5)); teinte = mix(vec3(.43, .422, .408), vec3(.545, .525, .49), smoothstep(.3, .75, tache)) * (1. + (gris(ENROBE, p * .37) - 1.) * .25 + gr * .6); bosse = gr * .003; }   // sol de ruelle
    if (dessus && k > .5 && k < 2.5 && d < .5) { float aa = pasD, pierre = 1. - clamp((d - .15) / aa + .5, 0., 1.);          // pierre de bordure
      teinte = mix(teinte, vec3(.70, .695, .675) * mix(.88, 1.08, gris(BETON, p * .5) * .5), pierre); teinte *= 1. - .30 * trait(d, .155, .014, aa);
      teinte *= 1. - .35 * pierre * trait(mod(vPlan.y, 1.), .5, .012, pasS); }
  } else if (k > 17.5) { teinte = paves(vec2(d, vPlan.y), vec2(.40, .60), vec3(.665, .635, .585), .10, p, tache, loinP);                      // dalles du centre
    if (d < .5) { float aa = pasD; teinte = mix(teinte, vec3(.70, .695, .675) * mix(.88, 1.08, gris(BETON, p * .5) * .5), 1. - clamp((d - .20) / aa + .5, 0., 1.)); teinte *= 1. - .3 * trait(d, .205, .014, aa); }
  } else if (k < 8.5) {                                                                                                                    // accotement : liseré de grave, puis le même sol que le terrain voisin
    float g = gris(GRAVE, p * .5), e = smoothstep(.10, .60, d + (bruit(p * 1.9) - .5) * .7 + (bruit(p * .35) - .5) * .5); int nt = int(vPlan.y + .5);  // nature voisine, voir solVoisin ; calcul repris de sol() et rocheTri() de terrain.js
    vec4 mt = natMat[nt], fin1 = texture(sols, vec3(p / mt.y, mt.x)), large = texture(sols, vec3(p.yx * vec2(1., -1.) / (mt.y * 5.), mt.x)); float photo = step(.012, dot(abs(vColor.rgb - .502), vec3(1.)));                          // gris neutre : pas de photo pour ce bas-côté
    vec3 vu = lin(vColor.rgb), terre = mix(vec3(1.), fin1.rgb * 4., nt == 5 || nt == 6 ? .55 : .92) * mix(vec3(1.), large.rgb * 4., .5) * teinteTerrain(vu, natTeinte[nt], mt.z * photo);
    vec3 rocher = texture(sols, vec3(p / 8., 5.)).rgb * 4. * mix(vec3(1.), texture(sols, vec3(p / 40., 5.)).rgb * 4., .6) * mix(vec3(.30, .28, .255), teinteTerrain(vu, vec3(0.), 1.) * 1.83, .55 * photo);
    terre = mix(terre, rocher, smoothstep(.22, .38, 1. - abs(nw.y) + (fin1.a * .7 + large.a * .3 - .5) * .12)) * (.86 + .54 * texture(sols, vec3(p.yx / 100., 1.)).g);
    terre *= .74; rugosite = 1.;                                                                                                             // le relief ne reçoit pas les reflets du ciel, ce matériau si
    teinte = mix(vec3(.54, .505, .44) * mix(.72, 1.15, g * .5), pow(max(terre, vec3(0.)), vec3(1. / 2.2)), dessus ? e : 1.); }
  else if (k < 9.5) teinte = mat(PIERRE, p * .33) * mix(.85, 1.08, tache);                                                                  // mur de soutènement
  else if (k < 10.5) { float m = gris(BETON, p * .5); teinte = vColor.rgb * mix(.90, 1.06, m * .5); metal = .65; rugosite = .42 + .16 * m * .5; }                        // métal galvanisé
  else if (k < 11.5) { float coul = dessus ? 0. : smoothstep(.45, .8, bruit(vec2(p.x * 1.7, p.y * .12))); teinte = c * .5 * mix(.84, 1.1, gris(BETON, p * .25) * .5) * (1. - .2 * coul) * mix(.9, 1.05, tache); }   // béton brut
  else if (k < 12.5) teinte = mat(MOELLON, p * .4) * c;                                                                                      // pierre de taille
  else if (k < 13.5) teinte = vColor.rgb * mix(.95, 1.03, tache), rugosite = .5;                                                             // peinture, tôle
  else if (k < 14.5) teinte = vColor.rgb * mix(.6, 1.15, bruit(p * .4)), rugosite = .08, metal = .3;                                           // vitre
  else if (k < 15.5) { teinte = vColor.rgb; lueur = lin(vColor.rgb) * .9; }                                                                 // lampe, feu
  else if (k < 16.5) teinte = mix(vec3(.95, .80, .10), vec3(.93), step(.5, fract((p.x + p.y) * .8)));                                        // îlot jaune et blanc
  else if (k < 17.5) { float g = gris(GRAVE, p * .5); teinte = mix(vec3(.55, .51, .46), vec3(.45, .40, .35), tache) * mix(.55, 1.25, g * .5); } // ballast
  else teinte = vColor.rgb;`;

// ── voie ferrée : uv = (latéral, abscisse) sur la plateforme, traverses dessinées ──
const CORPS_RAIL = `
  float k = floor(vSty + .5); vec2 p = vMonde.xz; float tache = bruit(p * .31) * .6 + bruit(p * .06) * .4;
  if (k < .5) { float g = gris(GRAVE, p * .5), aa = max(fwidth(vPlan.y), .004), x = abs(vPlan.x), demi = vColor.g * 20.;
    teinte = mix(vec3(.55, .51, .46), vec3(.43, .385, .34), tache) * mix(.5, 1.28, g * .5); bosse = g * .02;
    float tr = tirets(vPlan.y, .24, .6, aa) * (1. - clamp((x - demi) / max(fwidth(x), .004) + .5, 0., 1.)); vec3 bois = mix(vec3(.55, .54, .52), vec3(.36, .29, .23), vColor.r) * mix(.8, 1.12, gris(BETON, p * .5) * .5);
    teinte = mix(teinte, bois, tr * .92); teinte = mix(teinte, teinte * vec3(.72, .60, .52), exp(-pow((x - demi * .56) / .22, 2.)) * .6); }
  else if (k < 1.5) { float finR = smoothstep(60., 220., length(vViewPosition)); teinte = mix(vec3(.66, .66, .68), vec3(.50, .47, .44), finR); metal = .85 * (1. - finR); rugosite = mix(.28, .9, finR); }                                                                                           // table de roulement polie
  else teinte = vec3(.36, .26, .20);                                                                                                        // rail rouillé`;

// ── gares de péage : pièces de public/ouvrages/peage.glb (outils/blender/peage.py), réunies en un seul maillage par gare ──
const PAS_AUVENT = 5.6, PROF_AUVENT = 13, H_AUVENT = 5.5, PRES_PEAGE = 220;
let pieces = null;
const chargePeage = () => pieces ||= fetch('ouvrages/peage.glb').then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.arrayBuffer(); }).then(d => new GLTFLoader().parseAsync(d, '')).then(g => { const P = {};
  g.scene.traverse(o => { if (o.isMesh) P[o.name] = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry; }); return P; }).catch(e => { console.warn('péage', e.message); pieces = null; return null; });

/** Liste [pièce, x (sens T), y (à gauche), z, demi-tour, échelle x, échelle y] d'une gare : L de large, nb voies, sens de chaque voie. */
function planPeage([, , , L, , nb, prof, sens]) {
  const pas = L / nb, l = [], y = i => i * pas - L / 2;
  for (let i = 0; i <= nb; i++) { l.push(['ilot', 0, y(i), 0, 0]); if (i % 2 === 0 || i === nb) l.push(['poteau', 0, y(i), 0, 0]); }
  for (let i = 0; i < nb; i++) { const s = sens[i] || 1, m = y(i + .5), g = s > 0 ? y(i + 1) : y(i), r = s < 0 ? 1 : 0;      // g : îlot à gauche du conducteur
    l.push(['auvent', 0, m, H_AUVENT, 0, prof / PROF_AUVENT, pas / PAS_AUVENT], ['signal', -s * (prof / 2 - .4), m, H_AUVENT, r]);
    l.push(['borne', -s * 2.1, g - s * .38, 0, r], ['barriere', s * 4.4, g - s * .45, 0, r]);
    if (i % 3 === 1) l.push(['cabine', s * .9, g, 0, r]); }
  return l;
}

/** Réunit les pièces dans une géométrie posée dans le repère du bloc. */
function maillePeage(P, pg, suffixe) {
  const l = planPeage(pg).map(q => [P[q[0] + suffixe] || P[q[0]], ...q.slice(1)]).filter(q => q[0]), n = l.reduce((s, q) => s + q[0].attributes.position.count, 0);
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), sty = new Float32Array(n), m = new THREE.Matrix4(), base = new THREE.Matrix4(), v = new THREE.Vector3(), R = new THREE.Matrix3(); let k = 0;
  base.makeRotationY(pg[2]).setPosition(pg[0], pg[4], -pg[1]);
  for (const [g, x, y, z, demi, ex = 1, ey = 1] of l) { const a = g.attributes, c = a._teinte, st = a._sty;
    m.makeRotationY(demi ? Math.PI : 0).scale(v.set(ex, 1, ey)).setPosition(x, z, -y).premultiply(base); R.getNormalMatrix(m);
    for (let i = 0; i < a.position.count; i++, k++) { v.fromBufferAttribute(a.position, i).applyMatrix4(m).toArray(pos, k * 3); v.fromBufferAttribute(a.normal, i).applyMatrix3(R).normalize().toArray(nor, k * 3);
      col[k * 3] = c.getX(i); col[k * 3 + 1] = c.getY(i); col[k * 3 + 2] = c.getZ(i); sty[k] = st.getX(i); } }
  const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.BufferAttribute(pos, 3)); G.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  G.setAttribute('color', new THREE.BufferAttribute(col, 3)); G.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2)); G.setAttribute('sty', new THREE.BufferAttribute(sty, 1)); return G;
}

/** Pose les gares du bloc quand les pièces sont lues : version détaillée de près, version légère au loin. */
function* posePeages(J, b, mat) {
  chargePeage().then(P => { if (!P || b.mort) return;
    for (const pg of b.meta.peages) { const g = { x: b.x0 + pg[0], y: b.y0 + pg[1] };
      for (const [cle, suffixe] of [['pres', ''], ['loin', '_loin']]) { const o = g[cle] = new THREE.Mesh(maillePeage(P, pg, suffixe), mat);
        o.name = 'peage'; o.castShadow = J.qualite.ombres && !suffixe; o.receiveShadow = J.qualite.ombres; o.matrixAutoUpdate = false; o.updateMatrix(); b.groupe.add(o); }
      g.loin.visible = false; (b.gares ||= []).push(g); } });
}

export async function init(J) {
  const [fx, fy] = J.monde.deScene({ x: 0, y: 0, z: 0 }); recale({ x: fx, y: fy }); J.bus.ecoute('origine', recale);
  SOLS.value = J.nature?.sols || null;
  const tex = await chargeMatieres(J), couche = (nom, o) => J.monde.couche(nom, o);
  const decale = n => ({ polygonOffset: true, polygonOffsetFactor: -n, polygonOffsetUnits: -2 * n });
  const tous = J.materiauxRoutes = [], fait = (...a) => { const m = materiau(...a); tous.push(m); return m; };
  // ordre .25 : après les murs (0), avant le relief (.5, noyau/monde.js). Le sol caché sous une rue ou un parking n'est ainsi jamais peint pour rien.
  couche('chaussee', { materiau: fait(J, 'chaussee', tex, { corps: CORPS_CHAUSSEE, fonctions: LIGNES, plat: true, options: decale(1) }), ombre: false, recoit: true, ordre: .25 });
  couche('marquage', { materiau: fait(J, 'marquage', tex, { corps: CORPS_MARQUAGE, fonctions: LIGNES, plat: true, options: { ...decale(3), depthWrite: false } }), ombre: false, recoit: true, ordre: 2 });
  const matieres = fait(J, 'matieres', tex, { corps: CORPS_MATIERES, fonctions: LIGNES + SOLS_PIETONS, options: { side: THREE.DoubleSide } });
  const lisse = fait(J, 'lisse', tex, { corps: CORPS_MATIERES, fonctions: LIGNES + SOLS_PIETONS, options: { flatShading: false } });       // modèles arrondis (péage)
  couche('trottoir', { materiau: matieres, ombre: false, recoit: true, ordre: .25 });
  couche('bordure', { materiau: matieres, ombre: false, recoit: true, ordre: .25 });       // petites faces : bordures, raccords, cachées au loin
  couche('ouvrage', { materiau: matieres, ombre: true, recoit: true, ordre: 0 });
  J.monde.surBloc(accordeBasCotes);
  passages(J);
  J.monde.surBloc(function* (b) { if (b.meta.peages && b.meta.peages.length) yield* posePeages(J, b, lisse); });
  couche('rail', { materiau: fait(J, 'rail', tex, { corps: CORPS_RAIL, fonctions: LIGNES, options: decale(1) }), ombre: false, recoit: true, ordre: 1 });
}

/** Bas-côtés (style 8) : la nature du terrain voisin (sous-bois, garrigue, cour...), lue dans la carte des natures, va dans la deuxième coordonnée du plan, que ce style n'utilise pas.
 *  Les bandes au ras de la chaussée sont dans la couche « bordure », qui n'arrive que de près : elles passent par le même calcul à leur arrivée, avant l'envoi. */
function* accordeBasCotes(b) {
  if (!b.natures) return;
  b.groupe.addEventListener('childadded', ({ child }) => { if (child.name === 'bordure') solVoisin(b, child); });
  let fait = 0;
  for (const o of b.groupe.children) if (o.name === 'trottoir') { solVoisin(b, o); if ((fait += o.geometry.attributes.position.count) > 20000) { fait = 0; yield; } }
}
function solVoisin(b, o) {
  const { natures } = b, n = b.meta.sol.n, { position: P, uv: U, sty: S } = o.geometry.attributes; if (!S?.array || !U?.array || !P.array) return;
  const p = P.array, u = U.array, s = S.array, ex = o.scale.x / 65535, ez = o.scale.z / 65535, voix = new Uint8Array(256); let ci = -1, cj = -1, nature = 1;
  for (let i = 0; i < s.length; i += 3) { if (s[i] !== 8) continue;                       // un triangle entier porte la même nature
    const c = (o.position.x + (p[i * 3] + p[i * 3 + 3] + p[i * 3 + 6]) / 3 * ex) / 2 | 0, r = (2000 + o.position.z + (p[i * 3 + 2] + p[i * 3 + 5] + p[i * 3 + 8]) / 3 * ez) / 2 | 0;
    if (c !== ci || r !== cj) { voix.fill(0); ci = c; cj = r; nature = 1; let plus = 0;
      for (let j = -2; j <= 2; j++) for (let k = -2; k <= 2; k++) { const q = natures[Math.min(n - 1, Math.max(0, r + j)) * n + Math.min(n - 1, Math.max(0, c + k))];
        if ((q < 16 || q > 17) && q !== 10 && q !== 13 && ++voix[q] > plus) { plus = voix[q]; nature = q; } } }
    u[i * 2 + 1] = u[i * 2 + 3] = u[i * 2 + 5] = nature * 64; }
}

// Portée d'affichage par couche, en m, comptée du bord de la tuile : au-delà, ces pièces font moins d'un pixel. [tablette, bureau]
const PORTEE = { bordure: [110, 300], trottoir: [600, 1300], marquage: [400, 900], rail: [1200, 2600] };
let tour = 0;

/** Reflets du ciel dès que le domaine Lointain et ciel fournit J.envCiel (sinon scene.environment suffit), et portée des petites pièces. */
export function maj(J) {
  SOLS.value ||= J.nature?.sols || null;
  if (J.envCiel && !J.scene.environment && J.materiauxRoutes?.[0]?.envMap !== J.envCiel) for (const m of J.materiauxRoutes) { m.envMap = J.envCiel; m.needsUpdate = true; }
  if (tour++ % 20) return;
  const S = J.joueur, h = S.hauteurSol || 0, k = J.qualite.tactile ? 0 : 1;
  for (const b of J.monde.blocs.values()) { if (!b.pret) continue;
    if (!b.petites) b.petites = b.groupe.children.filter(o => PORTEE[o.name]).map(o => ({ o, x: b.x0 + o.position.x + o.scale.x / 2, y: b.y0 - o.position.z - o.scale.z / 2, rx: Math.abs(o.scale.x) / 2, ry: Math.abs(o.scale.z) / 2, d: PORTEE[o.name][k] }));
    for (const q of b.petites) q.o.visible = Math.hypot(Math.max(0, Math.abs(q.x - S.x) - q.rx), Math.max(0, Math.abs(q.y - S.y) - q.ry), h) < q.d;
    for (const g of b.gares || []) { const loin = Math.hypot(g.x - S.x, g.y - S.y, h) > PRES_PEAGE; g.pres.visible = !loin; g.loin.visible = loin; } }
}
