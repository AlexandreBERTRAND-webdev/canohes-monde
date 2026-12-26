// Domaine Nature : matériau du relief. De près, textures de sol mélangées selon la nature (vigne, herbe, sable, roche...) ;
// de loin et en avion, la photo aérienne corrigée prend le relais en fondu. Rien n'est jamais affiché par carrés de 2 m.
import * as THREE from 'three';
import { image, pixels, prepare as prepareImage, remplit } from '../noyau/images.js';
import { sansFaute } from '../noyau/fichiers.js';

const COTE = 2000,
  NB_COUCHES = 12,
  TAILLE = 512;
// couches de public/textures/nature/sols.jpg (voir v2/generateur/nature_textures.py)
const HERBE = 0,
  SECHE = 1,
  TERRE = 2,
  FEUILLES = 3,
  AIGUILLES = 4,
  ROCHE = 5,
  SABLE = 6,
  GRAVIER = 7,
  BITUME = 8,
  MAIGRE = 9,
  GALETS = 10,
  ALPAGE = 11;

// Par nature de sol (numéros du contrat) : couche, taille du motif en m (diviseur de 2000 / 5), part de la photo dans la teinte, relief du grain, couleur moyenne.
const NATURES = [
  [SECHE, 4, 0.5, 0.6, '#a39a62'], // 0 herbe rase
  [MAIGRE, 5, 0.5, 0.8, '#8f8c58'], // 1 friche, garrigue
  [TERRE, 4, 0.5, 1.0, '#a0896a'], // 2 terre nue
  [TERRE, 4, 0.42, 1.0, '#a18b6b'], // 3 vigne
  [SECHE, 4, 0.35, 1.0, '#8d9156'], // 4 verger
  [FEUILLES, 2, 0.3, 0.7, '#77714c'], // 5 sous-bois feuillu
  [AIGUILLES, 4, 0.3, 0.7, '#766e4d'], // 6 sous-bois résineux
  [ROCHE, 8, 0.5, 1.6, '#96918a'], // 7 roche
  [SABLE, 4, 0.25, 0.8, '#d9c8a2'], // 8 sable
  [GRAVIER, 3, 0.4, 0.8, '#aea48f'], // 9 cour, gravier
  [BITUME, 2, 0.12, 0.2, '#6f7072'], // 10 bitume : grain fin et presque plat, comme la surface des parkings (routes.js)
  [ALPAGE, 8, 0.6, 0.8, '#8f9160'], // 11 pelouse alpine
  [HERBE, 4, 0.45, 0.6, '#828c54'], // 12 prairie
  [GALETS, 2, 0.15, 1.3, '#a39c8c'], // 13 fond d'eau
  [HERBE, 4, 0.15, 0.4, '#70884a'], // 14 terrain de sport
  [HERBE, 4, 0.3, 0.6, '#7e8850'], // 15 jardin
  [TERRE, 4, 0.55, 0.8, '#9b8c72'], // 16 terre battue, bas-côtés et chemins
  [GALETS, 1, 0.1, 1.2, '#8d867c'], // 17 ballast
  [BITUME, 5, 0.35, 0.3, '#b3ada0'], // 18 béton (joints dessinés)
  [BITUME, 3, 0.35, 0.4, '#b0a491'], // 19 dallage, pavés (joints dessinés)
];
// les mêmes nombres pour les bas-côtés (routes.js)
export const MATIERES_NATURE = NATURES.map(n => new THREE.Vector4(n[0], n[1], n[2], n[3])),
  TEINTES_NATURE = NATURES.map(n => {
    const c = new THREE.Color(n[4]);
    return new THREE.Vector3(c.r, c.g, c.b);
  });

const partage = t => {
  t.userData.partage = true;
  return t;
};
const uni = (r, g, b) => {
  const t = new THREE.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1);
  t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return partage(t);
};

const SOLS = ['textures/nature/sols.jpg', 'textures/nature/sols_h.jpg'];
/** Lecture des images des sols, lancée dès l'ouverture de la page. */
export const lisAvance = () => SOLS.forEach(u => prepareImage(u));

/** Tableau de textures des sols : couleur (moyenne ramenée à 0,25) et hauteur du grain dans l'alpha. */
async function tableauSols(J) {
  const lis = async () => {
    const [c, h] = await Promise.all(SOLS.map(u => pixels(u))),
      d = c.data;
    for (let i = 3; i < d.length; i += 4) d[i] = h.data[i - 3];
    // la couche de roche seule, pour les rochers posés au sol
    const o = ROCHE * TAILLE * TAILLE * 4,
      r = new Uint8Array(d.buffer.slice(o, o + TAILLE * TAILLE * 4));
    for (let i = 3; i < r.length; i += 4) r[i] = 255;
    return [
      { data: d, width: TAILLE, height: TAILLE, depth: NB_COUCHES },
      { data: r, width: TAILLE, height: TAILLE },
    ];
  };
  // sans les images : la couleur moyenne de chaque sol, sans grain
  const uniS = [
    { data: new Uint8Array([137, 137, 137, 128]), width: 1, height: 1, depth: 1 },
    { data: new Uint8Array([137, 137, 137, 255]), width: 1, height: 1 },
  ];
  const [s, k] = await sansFaute('sols', lis, uniS, ([a, b]) => (remplit(t, a), remplit(tr, b)));
  const t = new THREE.DataArrayTexture(s.data, s.width, s.height, s.depth);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.anisotropy = J.qualite.niveau > 1 ? 8 : 4;
  t.needsUpdate = true;
  const tr = new THREE.DataTexture(k.data, k.width, k.height);
  tr.colorSpace = THREE.SRGBColorSpace;
  tr.wrapS = tr.wrapT = THREE.RepeatWrapping;
  tr.generateMipmaps = true;
  tr.minFilter = THREE.LinearMipmapLinearFilter;
  tr.magFilter = THREE.LinearFilter;
  tr.needsUpdate = true;
  tr.userData.opaque = true;
  return { sols: partage(t), roche: partage(tr) };
}

const COMMUN = /* glsl */ `
uniform sampler2D tPhoto; uniform float uNeige;
varying vec3 vLoc; varying vec3 vNorm; varying float vBois;
// Photo IGN : on éclaircit les ombres, on retire le voile bleu et les dominantes roses.
vec3 corrige(vec3 c) {
  float l = dot(c, vec3(.3, .59, .11));
  c = c * (1. + .9 * exp(-l * 14.)) + vec3(.012, .013, .006);
  l = dot(c, vec3(.3, .59, .11));
  c = mix(vec3(l), c, 1.3);
  c.b = min(c.b, max(c.g * .96, c.r * .9));
  c.r = min(c.r, c.g * 1.16);
  return clamp(c * vec3(1.04, 1.03, .96), .004, .9);
}
vec3 neige(vec3 c, float alt, vec3 n, float g) { float k = smoothstep(0., 260., alt - uNeige + g * 160.) * smoothstep(.55, .8, n.y); return mix(c, vec3(.82, .86, .92), k); }
`;

const DETAIL = /* glsl */ `
precision highp sampler2DArray;
uniform sampler2D tNat, tSens; uniform sampler2DArray tSols; uniform vec4 uMat[20]; uniform vec3 uTeinte[20]; uniform vec4 uLim;
float gHaut = .5, gRelief = 0.;
int brute(ivec2 p) { return int(texelFetch(tNat, clamp(p, ivec2(0), ivec2(999)), 0).r * 255. + .5); }
int nature(ivec2 p) { return brute(p) & 127; }                // + 128 : le bord d'un sol posé passe par là (naturesBords, noyau/decode.js)
// un sol : grain fin, grain large tourné pour casser la répétition, teinte tirée de la photo floue
vec4 sol(int k, vec2 p, vec2 dx, vec2 dy, vec3 floue) {
  vec4 m = uMat[k]; vec3 dir = uTeinte[k];
  vec4 a = textureGrad(tSols, vec3(p / m.y, m.x), dx / m.y, dy / m.y);
  float g = m.y * 5.; vec4 b = textureGrad(tSols, vec3(p.yx * vec2(1., -1.) / g, m.x), dx.yx * vec2(1., -1.) / g, dy.yx * vec2(1., -1.) / g);
  float lf = dot(floue, vec3(.3, .59, .11)), lt = dot(dir, vec3(.3, .59, .11));
  vec3 t = mix(dir, floue * clamp(mix(lt / max(lf, .01), 1., .55), .6, 1.7), m.z);
  float net = k == 10 ? .34 : k == 18 ? .5 : k == 5 || k == 6 ? .55 : .92;    // litière des bois : moins contrastée, sinon elle fourmille en pente ; enrobé : presque uni, sinon on dirait du gravier
  // Vu de haut, le motif de 4 ou 5 m se répétait en quadrillage : il s'efface dès que ses pixels grandissent des deux côtés à la fois. Au ras du sol, un pixel est long et étroit : devant la voiture, rien ne change.
  float ex = length(dx), ey = length(dy), fin = min(ex, ey); net *= 1. - .75 * smoothstep(.08, .25, fin) * smoothstep(.06, .2, fin / max(max(ex, ey), 1e-6));
  return vec4(mix(vec3(1.), a.rgb * 4., net) * mix(vec3(1.), b.rgb * 4., k == 10 ? .3 : .5) * t, a.a * .7 + b.a * .3);
}
vec3 rocheTri(vec3 p, vec3 n, vec3 dxp, vec3 dyp) {
  vec2 w = abs(n.xz); w /= w.x + w.y + 1e-4; const float e = 8.;
  vec4 a = textureGrad(tSols, vec3(p.xz / e, 5.), dxp.xz / e, dyp.xz / e), b = textureGrad(tSols, vec3(p.yz / e, 5.), dxp.yz / e, dyp.yz / e);
  vec4 g = textureGrad(tSols, vec3(p.xz / 40., 5.), dxp.xz / 40., dyp.xz / 40.);
  gHaut = mix(b.a, a.a, w.y); return mix(b.rgb, a.rgb, w.y) * 4. * mix(vec3(1.), g.rgb * 4., .6);
}
// rangs de vigne, de verger et sillons : bandes sombres dans le sens réel de la parcelle
void rangs(inout vec3 c, int k, vec2 q, vec2 p, vec2 dx, vec2 dy, float d) {
  if (k != 3 && k != 2 && k != 4) return;
  vec2 s = texelFetch(tSens, min(ivec2(max(vec2(q.x, 2000. - q.y) / 4., 0.)), textureSize(tSens, 0) - 1), 0).rg; if (s.x == 0.) return;
  float a = (s.x * 255. - 1.) * .01745329, e = k == 3 ? 2.5 : k == 4 ? 5. : .8; vec2 nr = vec2(-sin(a), cos(a)); float u = dot(p, nr) / e + (k == 3 ? s.y : 0.), f = (abs(dot(dx, nr)) + abs(dot(dy, nr))) / e;
  float b = .5 + .5 * cos(6.28318 * u), net = 1. - smoothstep(.25, .9, f);
  if (k == 3) { float v = mix(.42, smoothstep(.45, .75, b), net) * smoothstep(uLim.z * .55, uLim.z, d); c = mix(c, vec3(.105, .165, .045) * (.8 + .5 * gHaut), v * .85);
    c *= 1. - .16 * net * smoothstep(.2, .9, b) * (1. - smoothstep(uLim.z * .5, uLim.z, d)); }
  else if (k == 2) { c *= 1. + (b - .5) * .3 * net; gHaut += (b - .5) * .7 * net; }
}
// sable : creux et bosses des pas, plaques plus claires ou plus grises, bande mouillée et laisse de mer au ras de l'eau
void plage(inout vec3 c, float part, vec2 p, vec4 bruit, vec4 gros) {
  float pas = texture(tSols, vec3(p / 3.125, 6.)).a * .55 + texture(tSols, vec3(p.yx / 8., 2.)).a * .45, large = texture(tSols, vec3(p / 40., 9.)).g / .52;
  vec3 s = c * (.80 + .40 * pas) * mix(vec3(.93, .95, 1.), vec3(1.07, 1.03, .95), clamp(large * 1.6 - 1.1, 0., 1.)) * (.80 + .20 * gros.g / .52);
  float h = vLoc.z + (bruit.a - .5) * .30 + (gros.a - .5) * .25, laisse = smoothstep(.10, .0, abs(h - .62)) * smoothstep(.50, .72, texture(tSols, vec3(p / 2., 3.)).a);
  s = mix(s, vec3(.17, .13, .085), laisse * .40 * step(vLoc.z, 1.5));
  s *= mix(vec3(1.), vec3(.50, .49, .49), smoothstep(.44, .20, h));
  c = mix(c, s, part); gHaut = mix(gHaut, gHaut * .6 + pas * .6, part); gRelief = mix(gRelief, 1.2, part);
}
// sols posés par l'homme (gravier, bitume, béton, dallage) : leur bord est net et lisse, celui des sols naturels est mélangé et irrégulier
bool pose(int k) { return k == 9 || k == 10 || k > 17; }
float joint(float x, float l, float a) { float d = abs(fract(x + .5) - .5); return clamp((l * .5 - d) / a + .5, 0., 1.) * min(1., l / a); }
void joints(inout vec3 c, int k, vec2 p, vec2 dx, vec2 dy) {
  if (k < 18) return;
  float f = length(dx) + length(dy); vec2 e = k == 18 ? vec2(4., 4.) : vec2(.6, .4); float net = 1. - smoothstep(.25, .8, f / e.y * .5); if (net <= 0.) return;
  float r = floor(p.y / e.y), x = p.x / e.x + (k == 18 ? 0. : .5 * mod(r, 2.)), h = fract(sin(dot(vec2(floor(x), r), vec2(12.9898, 78.233))) * 43758.5453);
  float j = max(joint(x, .014 / e.x, f * .5 / e.x), joint(p.y / e.y, .014 / e.y, f * .5 / e.y));
  c *= 1. + (h - .5) * (k == 18 ? .05 : .22) * net - .40 * j * net; gHaut -= j * net * .3;
}
vec3 solProche(vec2 p, float d, vec3 floue, vec3 dxp, vec3 dyp) {
  vec2 dx = dxp.xy, dy = dyp.xy;
  vec4 bruit = texture(tSols, vec3(p / 25., 9.)), gros = texture(tSols, vec3(p.yx / 100., 1.));
  // 1. part de sols posés autour du point, lissée sur trois pixels de la carte (courbes sans escalier)
  vec2 c = vec2(p.x, 2000. - p.y) / 2., i = floor(c), f = c - i - .5; ivec2 o = ivec2(i); vec3 wx = vec3(.5 * (.5 - f.x) * (.5 - f.x), .75 - f.x * f.x, .5 * (.5 + f.x) * (.5 + f.x)), wy = vec3(.5 * (.5 - f.y) * (.5 - f.y), .75 - f.y * f.y, .5 * (.5 + f.y) * (.5 + f.y));
  float dur = 0.; vec4 D = vec4(0.); int doux = -1; float wd = 0.; int ici = brute(o);
  if (ici < 128) { if (pose(ici)) { dur = 1.; D[ici < 11 ? ici - 9 : ici - 16] = 1.; } else doux = ici; }      // loin d'un bord (presque partout) : une lecture suffit, au lieu de neuf
  else for (int j = 0; j < 9; j++) { ivec2 q = ivec2(j % 3, j / 3); int k = nature(o + q - 1); float w = wx[q.x] * wy[q.y];
    if (pose(k)) { dur += w; D[k < 11 ? k - 9 : k - 16] += w; } else if (w > wd) { wd = w; doux = k; } }
  float a = clamp((length(dx) + length(dy)) * .25, .035, .5); dur = doux < 0 ? 1. : smoothstep(.5 - a, .5 + a, dur + (bruit.a - .5) * .06);
  vec3 C = vec3(0.); float S = 0., H = 0., R = 0., P = 0.;
  // 2. sols naturels : mélangés par leur grain, bord irrégulier ; un sol posé voisin n'y entre pas
  if (dur < .995) {
    vec2 q = p + (bruit.ra - vec2(.52, .5)) * 3.4 + (gros.ga - vec2(.52, .5)) * 3.;
    c = vec2(q.x, 2000. - q.y) / 2. - .5; i = floor(c); f = c - i; o = ivec2(i);
    ivec4 n = ivec4(nature(o), nature(o + ivec2(1, 0)), nature(o + ivec2(0, 1)), nature(o + ivec2(1, 1)));
    for (int j = 0; j < 4; j++) if (pose(n[j])) n[j] = doux;
    vec4 w = vec4((1. - f.x) * (1. - f.y), f.x * (1. - f.y), (1. - f.x) * f.y, f.x * f.y);
    if (n.w == n.x) { w.x += w.w; w.w = 0.; } else if (n.w == n.y) { w.y += w.w; w.w = 0.; } else if (n.w == n.z) { w.z += w.w; w.w = 0.; }
    if (n.z == n.x) { w.x += w.z; w.z = 0.; } else if (n.z == n.y) { w.y += w.z; w.z = 0.; }
    if (n.y == n.x) { w.x += w.y; w.y = 0.; }
    for (int j = 0; j < 4; j++) if (w[j] > .03) {
      vec4 t = sol(n[j], p, dx, dy, floue); float k = pow(w[j], 1.5) * (.25 + t.a * 1.5); gHaut = t.a; rangs(t.rgb, n[j], q, p, dx, dy, d);
      C += t.rgb * k; H += gHaut * k; R += uMat[n[j]].w * k; S += k; if (n[j] == 8) P += k; }
    C *= (1. - dur) / S; H *= (1. - dur) / S; R *= (1. - dur) / S; P /= S;
  }
  // 3. sols posés : une seule matière par point, ou deux à leur frontière
  if (dur > .005) {
    float m = max(max(D.x, D.y), max(D.z, D.w)); vec3 C2 = vec3(0.); float S2 = 0., H2 = 0., R2 = 0.;
    for (int j = 0; j < 4; j++) { float w = smoothstep(-a * 2. - .02, a * 2. + .02, D[j] - m + a * 2.); if (D[j] < .02 || w < .02) continue;
      int k = j < 2 ? j + 9 : j + 16; vec4 t = sol(k, p, dx, dy, floue); gHaut = t.a; joints(t.rgb, k, p, dx, dy); C2 += t.rgb * w; H2 += gHaut * w; R2 += uMat[k].w * w; S2 += w; }
    if (S2 > 0.) { C += C2 * dur / S2; H += H2 * dur / S2; R += R2 * dur / S2; }
  }
  gHaut = H; gRelief = R; C *= .86 + .28 * gros.g / .52;
  if (P > 0.) plage(C, P * (1. - dur), p, bruit, gros);
  return C;
}
`;

const COULEUR_DETAIL = /* glsl */ `
{
  float d = length(vViewPosition); vec2 uvb = vLoc.xy / 2000.; vec3 n = normalize(vNorm), dxp = dFdx(vLoc), dyp = dFdy(vLoc);
  float proche = 1.; vec3 c = vec3(0.);
  // autour de la voiture, le sol dessiné cache entièrement la photo : on ne la lit qu'à partir du fondu. Lectures sous condition, donc dérivées données à la main.
  if (d > uLim.x - 45.) {
    proche -= smoothstep(uLim.x, uLim.y, d + (textureGrad(tSols, vec3(vLoc.xy / 100., 1.), dxp.xy / 100., dyp.xy / 100.).a - .5) * 90.);
    c = corrige(textureGrad(tPhoto, uvb, dxp.xy / 2000., dyp.xy / 2000.).rgb);
    // photo de loin : un peu de grain pour ne pas voir ses pixels à mi-distance
    c *= mix(1., textureGrad(tSols, vec3(vLoc.xy / 10., 9.), dxp.xy / 10., dyp.xy / 10.).g * 4. * .27 + .73, .8 * (1. - smoothstep(uLim.y, uLim.y * 3., d)));
    if (d < 2200. && nature(ivec2(vLoc.x / 2., (2000. - vLoc.y) / 2.)) == 3) rangs(c, 3, vLoc.xy, vLoc.xy, dxp.xy, dyp.xy, d);   // les vignes gardent leur vert de loin
  }
  if (proche > .004) {
    vec3 floue = corrige(textureLod(tPhoto, uvb, mix(4.6, 2.2, smoothstep(60., uLim.x, d))).rgb);
    vec3 s = solProche(vLoc.xy, d, floue, dxp * 1.5, dyp * 1.5);              // un peu plus doux que la netteté maximale : pas de grain qui scintille
    float r = smoothstep(.22, .38, 1. - n.y + (gHaut - .5) * .12);
    if (r > .01) { float h = gHaut; vec3 t = rocheTri(vLoc, n, dxp, dyp) * mix(vec3(.30, .28, .255), floue * 1.1, .55); s = mix(s, t, r); gHaut = mix(h, gHaut, r); gRelief = mix(gRelief, 1.8, r); }
    c = mix(c, s, proche);
  }
  if (vBois > .01) {   // cimes vues de loin : les galets de la texture, très agrandis, font des couronnes rondes
    float h = texture(tSols, vec3(vLoc.xy / 130., 10.)).a * .65 + texture(tSols, vec3(vLoc.yx / 57., 10.)).a * .35;
    c = mix(c, mix(c, vec3(.070, .092, .036), .55) * (.42 + 1.15 * h), smoothstep(.1, .8, vBois)); gHaut = mix(gHaut, h, vBois); }
  diffuseColor.rgb = neige(c, vLoc.z, n, gHaut - .5);
  // le relief du grain n'existe que si un pixel couvre moins d'un grain ; au-delà ce ne serait que du bruit
  gRelief *= proche * (1. - smoothstep(.012, .045, max(length(dxp.xy), length(dyp.xy))));
}
`;

const NORMALE = /* glsl */ `
#ifdef GRAIN
{ // dérivées calculées hors du « if » : dedans, une vraie carte graphique rend n'importe quoi à la limite (ligne blanche au sol)
  vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx); vec2 dh = vec2(dFdx(gHaut), dFdy(gHaut)); float det = dot(sx, r1);
  vec3 nb = abs(det) * normal - sign(det) * (dh.x * r1 + dh.y * r2) * gRelief * .055; if (gRelief > .01 && dot(nb, nb) > 1e-20) normal = normalize(nb);
}
#endif
`;

/** Au loin, le sol des bois se soulève jusqu'au milieu des arbres : une nappe de feuillage continue ferme les trous entre les cimes, sans un triangle de plus. */
const SOMMET = (s, bois) =>
  (s.vertexShader = s.vertexShader
    .replace('#include <common>', '#include <common>\nuniform vec3 uOrg; uniform vec4 uLim; uniform sampler2D tBois; varying vec3 vLoc; varying vec3 vNorm; varying float vBois;')
    .replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      { vec4 w = modelMatrix * vec4(position, 1.); vLoc = vec3(w.x - uOrg.x, uOrg.z - w.z, w.y); vNorm = vec3(normal.x, normal.y, normal.z); vBois = 0.;
      ${bois ? 'float haut = texture2D(tBois, vLoc.xy / 2000.).r * 32.; if (haut > 0.) { haut *= smoothstep(uLim.w, uLim.w * 1.7, distance(w.xyz, cameraPosition)); transformed.y += haut; vBois = clamp(haut * .3, 0., 1.); }' : ''} }`,
    ));

/** Hauteur de la nappe de feuillage (10 m par pixel, ligne 0 = sud) : bois serrés seulement, à plus de 25 m d'une lisière, d'une route ou d'un toit. */
function textureBois(b) {
  const n = 200,
    N = b.meta.sol.n,
    k = N / n,
    M = new Uint8Array(n * n),
    lus = Math.ceil(k / 2) ** 2, // un pixel sur quatre suffit
    A = b.meta.arbres;
  let nb = 0;
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      let c = 0;
      for (let v = 0; v < k; v += 2) for (let u = 0; u < k; u += 2) c += (b.natures[(N - 1 - j * k - v) * N + i * k + u] + 1) >> 1 === 3; // natures 5 et 6 : sous-bois
      if (c >= lus * 0.7) {
        M[j * n + i] = 1;
        nb++;
      }
    }
  if (nb < 40 || !A || !A.n) return null;
  const [H, C] = hauteursBois(b, A, n),
    d = new Uint8Array(n * n);
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      let plein = M[j * n + i];
      for (let v = -2; v <= 2 && plein; v++) for (let u = -2; u <= 2; u++) plein &= M[Math.min(n - 1, Math.max(0, j + v)) * n + Math.min(n - 1, Math.max(0, i + u))];
      const q = ((j / 5) | 0) * (n / 5) + ((i / 5) | 0);
      if (plein && C[q]) d[j * n + i] = Math.min(255, (H[q] / C[q]) * 0.58 * 8);
    }
  const t = new THREE.DataTexture(d, n, n, THREE.RedFormat);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.unpackAlignment = 1;
  t.needsUpdate = true;
  return t;
}
/** Somme des hauteurs et nombre d'arbres par case de 50 m. */
function hauteursBois(b, A, n) {
  const m = n / 5,
    H = new Float32Array(m * m),
    C = new Uint16Array(m * m),
    x = b.tab(A.x),
    y = b.tab(A.y),
    h = b.tab(A.h);
  for (let i = 0; i < A.n; i++) {
    const q = Math.min(m - 1, (y[i] / 400) | 0) * m + Math.min(m - 1, (x[i] / 400) | 0);
    H[q] += h[i] / 5;
    C[q]++;
  }
  return [H, C];
}

/** Texture des rangs : angle de la parcelle, et décalage de phase pour que les rayures tombent sur les rangs instanciés, d'un bloc à l'autre. */
function textureSens(b) {
  const s = b.tab(b.meta.sens.d),
    n = b.meta.sens.n,
    d = new Uint8Array(n * n * 2),
    ph = new Uint8Array(256);
  for (let v = 1; v < 181; v++) ph[v] = Math.round(phaseRang(b.x0, b.y0, ((v - 1) * Math.PI) / 180) * 255);
  for (let i = 0; i < s.length; i++) {
    d[i * 2] = s[i];
    d[i * 2 + 1] = ph[s[i]];
  }
  b.sens = s.slice();
  const t = new THREE.DataTexture(d, n, n, THREE.RGFormat);
  t.minFilter = t.magFilter = THREE.NearestFilter;
  t.unpackAlignment = 1;
  t.needsUpdate = true;
  return t;
}
/** Phase (0..1) des rangs de vigne à l'angle sud-ouest du bloc : les rangs suivent une trame commune à tout le département. */
export const phaseRang = (x0, y0, a) => {
  const u = (-Math.sin(a) * x0 + Math.cos(a) * y0) / 2.5;
  return u - Math.floor(u);
};

// ── couleur moyenne du sol, pour accorder les herbes ──
const LIN = NATURES.map(n => new THREE.Color(n[4]).toArray()),
  N_TEINTES = 128,
  gris = c => c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11;
/** Même correction de la photo que le shader (corrige). */
function corrigeTeinte(r, g, b) {
  let c = [r, g, b],
    l = gris(c);
  const k = 1 + 0.9 * Math.exp(-l * 14);
  c = [c[0] * k + 0.012, c[1] * k + 0.013, c[2] * k + 0.006];
  l = gris(c);
  c = c.map(v => l + (v - l) * 1.3);
  c[2] = Math.min(c[2], Math.max(c[1] * 0.96, c[0] * 0.9));
  c[0] = Math.min(c[0], c[1] * 1.16);
  return [c[0] * 1.04, c[1] * 1.03, c[2] * 0.96].map(v => Math.min(0.9, Math.max(0.004, v)));
}
/** Photo réduite à 16 m par pixel, gardée en mémoire pour les herbes. renversee : première ligne au sud. */
function gardeTeintes(b, im, renversee) {
  const c = document.createElement('canvas');
  c.width = c.height = N_TEINTES;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingQuality = 'high';
  if (renversee) g.setTransform(1, 0, 0, -1, 0, N_TEINTES);
  g.drawImage(im, 0, 0, N_TEINTES, N_TEINTES);
  b.teintes = g.getImageData(0, 0, N_TEINTES, N_TEINTES).data;
}
/** Couleur du sol (lumière linéaire) au point (x, y) d'une nature donnée : même mélange que le shader, sans le grain. */
export function teinteSol(b, x, y, nature) {
  const dir = LIN[nature];
  if (!b || !b.teintes) return dir;
  const n = N_TEINTES,
    o = (Math.min(n - 1, Math.max(0, ((2000 - (y - b.y0)) / 2000) * n) | 0) * n + Math.min(n - 1, Math.max(0, ((x - b.x0) / 2000) * n) | 0)) * 4,
    f = corrigeTeinte(...[0, 1, 2].map(k => (b.teintes[o + k] / 255) ** 2.2)),
    k = Math.min(1.7, Math.max(0.6, (gris(dir) / Math.max(gris(f), 0.01)) * 0.45 + 0.55)),
    p = NATURES[nature][2];
  return dir.map((v, i) => v * (1 - p) + f[i] * k * p);
}

/** Photo du bloc, lue, réduite et retournée hors du fil principal : son arrivée ne fait pas sauter d'image. Rend [image, renversée, teintes si on les veut et si elles sont prêtes]. */
async function litPhoto(url, cote, teintes) {
  const rep = await fetch(url);
  if (!rep.ok) throw new Error('photo ' + rep.status);
  const blob = await rep.blob();
  try {
    const r = await image(blob, { resizeWidth: cote, resizeHeight: cote, resizeQuality: 'high', imageOrientation: 'flipY' }, teintes && N_TEINTES);
    return [r.im, true, r.teintes];
  } catch {
    // navigateur ancien, sans ces options : décodage ordinaire
    const lien = URL.createObjectURL(blob);
    try {
      return [await new THREE.ImageLoader().loadAsync(lien), false];
    } finally {
      URL.revokeObjectURL(lien);
    }
  }
}
async function chargePhoto(b, cote, u, mat, attente, fini) {
  let im, renversee, teintes;
  try {
    [im, renversee, teintes] = await litPhoto(b.url + 'p.jpg', cote, !!fini);
  } catch {
    if (!b.mort && attente < 9) setTimeout(() => chargePhoto(b, cote, u, mat, attente + 1, fini), 3000 * Math.min(5, attente + 1)); // la photo revient quand la connexion revient
    return;
  }
  if (b.mort) return im.close?.();
  fini?.(im, renversee, teintes);
  const t = new THREE.Texture(im);
  t.colorSpace = THREE.SRGBColorSpace;
  t.flipY = !renversee;
  t.anisotropy = 4;
  t.userData.octets = cote * cote * 4 * 1.33;
  t.onUpdate = () => {
    im.close?.(); // une fois sur la carte graphique, l'image décodée ne sert plus
    t.onUpdate = null;
  };
  t.needsUpdate = true;
  mat.userData.textures.push(t);
  u.tPhoto.value = t;
}

/** Par niveau de qualité : début et fin du fondu vers la photo, distance où les rangs dessinés remplacent les rangs plantés. */
export const LIMITES = [
  [120, 260, 60],
  [200, 420, 100],
  [280, 600, 170],
  [320, 700, 210],
];

export async function init(J) {
  const { sols, roche } = await tableauSols(J),
    beige = uni(150, 142, 105),
    riche = J.qualite.niveau > 1;
  const uLim = { value: new THREE.Vector4(...LIMITES[J.qualite.niveau], 0) };
  const uNeige = { value: 1e5 };
  const regle = () => {
    uNeige.value = J.options.neige ? 1500 : 1e5;
  };
  regle();
  J.bus.ecoute('option', regle);
  J.nature = Object.assign(J.nature || {}, { uLim, sols, roche });
  J.monde.relief(b => {
    const m = new THREE.MeshLambertMaterial({ color: 0xffffff }),
      u = { uOrg: { value: b.groupe.position }, tPhoto: { value: beige }, uNeige, uLim };
    m.userData.textures = [];
    if (!b.leger) {
      const n = new THREE.DataTexture(b.naturesBords, b.meta.sol.n, b.meta.sol.n, THREE.RedFormat);
      n.onUpdate = () => { n.image.data = b.naturesBords = null; };   // une fois sur la carte graphique, cette copie ne sert plus
      n.minFilter = n.magFilter = THREE.NearestFilter;
      n.unpackAlignment = 1;
      n.needsUpdate = true;
      m.userData.textures.push(n);
      Object.assign(u, { tNat: { value: n }, tSols: { value: sols }, uMat: { value: MATIERES_NATURE }, uTeinte: { value: TEINTES_NATURE }, tSens: { value: beige } });
      if (b.meta.sens) {
        u.tSens.value = textureSens(b);
        m.userData.textures.push(u.tSens.value);
      } else {
        u.tSens.value = J.nature.sansRang ||= (() => {
          const t = new THREE.DataTexture(new Uint8Array(4), 1, 1);
          t.needsUpdate = true;
          return partage(t);
        })();
      }
      if (riche) m.defines = { GRAIN: '' };
      const bois = textureBois(b);
      u.tBois = { value: bois || beige };
      m.userData.bois = !!bois;
      if (bois) m.userData.textures.push(bois);
    }
    chargePhoto(b, b.leger ? (riche ? 512 : 256) : 1024, u, m, 0, b.leger ? null : (im, renversee, teintes) => {
      if (teintes) b.teintes = teintes;
      else gardeTeintes(b, im, renversee);
      J.bus.emet('photo', b);
    });
    m.customProgramCacheKey = () => (b.leger ? 'relief-leger' : 'relief-detail') + riche + !!m.userData.bois;
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, u);
      SOMMET(s, m.userData.bois);
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\n' + COMMUN + (b.leger ? '' : DETAIL))
        .replace(
          '#include <map_fragment>',
          b.leger ? 'diffuseColor.rgb = neige(corrige(texture2D(tPhoto, vLoc.xy / 2000.).rgb), vLoc.z, normalize(vNorm), 0.);' : COULEUR_DETAIL,
        )
        .replace('#include <normal_fragment_maps>', b.leger ? '' : NORMALE);
    };
    return m;
  });
}
