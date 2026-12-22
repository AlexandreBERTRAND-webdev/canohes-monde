// Domaine Lointain et ciel : relief de tout le département et de ses voisins jusqu'à l'horizon (J.sceneLoin), mer au large, raccord avec les blocs chargés.
// Données : donnees/lointain.bin (deux grilles, 100 m et 500 m) et deux images. Maillage à niveaux de détail continus (CDLOD) : un seul appel de dessin,
// les sommets glissent d'un niveau à l'autre, donc ni fente ni saut. J.lointain.solEn(x, y) donne l'altitude partout (undefined hors carte).
import * as THREE from 'three';
import { litConteneur } from './conteneur.js';

const COTE_BLOC = 2000, CASES = 32;                                          // quadrilatères par côté d'un carreau
const TERRE = 6371e3 * 1.15;                                                 // rayon apparent, réfraction comprise
const G = { mat: null, geo: null, zones: null, masque: null, noeuds: 0, suivant: 0, vu: '' };

// ── lecture ──
/** Défait la prédiction du relief écrite par departement/lointain.py. */
function decode(z, tab) {
  const n = z.nx * z.ny, o = tab(z.h), H = new Float32Array(n), W = z.nx, q = new Int32Array(n);
  for (let k = 0; k < n; k++) {
    const v = o[k] | (o[n + k] << 8), r = (v >>> 1) ^ -(v & 1), i = k % W;
    const p = k < W ? (i ? q[k - 1] : 0) : i ? q[k - 1] + q[k - W] - q[k - W - 1] : q[k - W];
    q[k] = p + r;
    H[k] = q[k] * z.dz;
  }
  return { ...z, H, R: tab(z.rive), x1: z.x0 + (z.nx - 1) * z.pas, y1: z.y0 + (z.ny - 1) * z.pas };
}

function lis(z, x, y) {
  const fx = Math.min(z.nx - 1.001, Math.max(0, (x - z.x0) / z.pas)), fy = Math.min(z.ny - 1.001, Math.max(0, (y - z.y0) / z.pas)), i = fx | 0, j = fy | 0, u = fx - i, v = fy - j, k = j * z.nx + i, H = z.H;
  return (H[k] * (1 - u) + H[k + 1] * u) * (1 - v) + (H[k + z.nx] * (1 - u) + H[k + z.nx + 1] * u) * v;
}
const dans = (z, x, y, m = 0) => x >= z.x0 + m && y >= z.y0 + m && x <= z.x1 - m && y <= z.y1 - m;

// ── textures ──
function texHauteur(z) {
  const d = new Uint16Array(z.H.length);
  for (let i = 0; i < d.length; i++) d[i] = THREE.DataUtils.toHalfFloat(z.H[i]);
  const t = new THREE.DataTexture(d, z.nx, z.ny, THREE.RedFormat, THREE.HalfFloatType);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.unpackAlignment = 1;
  t.needsUpdate = true;
  return t;
}

/** Normale (x, z), distance à la rive, et ouverture vers le ciel (creux des vallées plus sombres). */
function texNormale(z) {
  const { nx, ny, H, R, pas } = z, d = new Uint8Array(nx * ny * 4), flou = moyenne(H, nx, ny, Math.round(700 / pas) || 1);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const k = j * nx + i, a = H[k - (i ? 1 : 0)], b = H[k + (i < nx - 1 ? 1 : 0)], c = H[k - (j ? nx : 0)], e = H[k + (j < ny - 1 ? nx : 0)];
    const dx = (b - a) / (2 * pas), dy = (e - c) / (2 * pas), l = Math.hypot(dx, dy, 1), o = k * 4;
    d[o] = 127.5 - (dx / l) * 127.5;
    d[o + 1] = 127.5 + (dy / l) * 127.5;                                      // Z de la scène = - nord
    d[o + 2] = R[k] + 128;
    d[o + 3] = 255 * Math.min(1, Math.max(0, 0.72 + (H[k] - flou[k]) / 520));
  }
  const t = new THREE.DataTexture(d, nx, ny);
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}
function moyenne(H, nx, ny, r) {                                             // moyenne glissante séparable
  const t = new Float32Array(H.length), s = new Float32Array(H.length), n = 2 * r + 1, b = (v, m) => Math.min(m, Math.max(0, v));
  for (let j = 0; j < ny; j++) { let a = 0; for (let i = -r; i <= r; i++) a += H[j * nx + b(i, nx - 1)]; for (let i = 0; i < nx; i++) { t[j * nx + i] = a / n; a += H[j * nx + b(i + r + 1, nx - 1)] - H[j * nx + b(i - r, nx - 1)]; } }
  for (let i = 0; i < nx; i++) { let a = 0; for (let j = -r; j <= r; j++) a += t[b(j, ny - 1) * nx + i]; for (let j = 0; j < ny; j++) { s[j * nx + i] = a / n; a += t[b(j + r + 1, ny - 1) * nx + i] - t[b(j - r, ny - 1) * nx + i]; } }
  return s;
}

/** Image du sol, réduite sur tablette. */
async function texImage(J, nom, max) {
  const im = await new THREE.ImageLoader().loadAsync('donnees/' + nom);
  let src = im;
  if (im.width > max && 'createImageBitmap' in window) try { src = await createImageBitmap(im, { resizeWidth: max, resizeHeight: Math.round((im.height * max) / im.width), resizeQuality: 'high', imageOrientation: 'flipY' }); } catch { src = im; }
  const t = new THREE.Texture(src);
  t.flipY = src === im;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = J.qualite.niveau > 1 ? 8 : 4;
  t.needsUpdate = true;
  return t;
}

// ── matière ──
const VS = /* glsl */ `
attribute vec4 carreau;                                                       // coin sud-ouest (m depuis l'origine flottante), côté, début du fondu de niveau
uniform sampler2D tH1, tH2, tMasque; uniform vec4 uZ1, uZ2, uMasque; uniform vec3 uOeil; uniform float uTerre;
varying vec2 vP; varying float vAlt;
// lecture bilinéaire au centre des texels ; hors de la carte fine, la grille large
float haut(vec2 p) {
  vec2 a = (p - uZ1.xy) * uZ1.zw, b = (p - uZ2.xy) * uZ2.zw, e = min(a, 1. - a); float k = smoothstep(0., .03, min(e.x, e.y));
  float h2 = k < 1. ? texture2D(tH2, clamp(b, 0., 1.) * (1. - 1. / vec2(textureSize(tH2, 0))) + .5 / vec2(textureSize(tH2, 0))).r : 0.;
  float h1 = k > 0. ? texture2D(tH1, a * (1. - 1. / vec2(textureSize(tH1, 0))) + .5 / vec2(textureSize(tH1, 0))).r : 0.;
  return mix(h2, h1, k);
}
`;
const VS_POS = /* glsl */ `
  vec2 g = position.xy * ${CASES}., p = carreau.xy + position.xy * carreau.z; float d = distance(vec3(p.x, 0., p.y), vec3(uOeil.x, uOeil.y * .5, uOeil.z));
  float glisse = clamp((d - carreau.w) / (carreau.w * .25), 0., 1.);          // le carreau glisse vers la maille double avant de changer de niveau
  p -= fract(g * .5) * 2. * carreau.z / ${CASES}. * glisse;
  float h = haut(p); vP = p; vAlt = h;
  // sous les blocs chargés, le relief grossier s'enfonce : il ne dépasse jamais de leurs crêtes
  float m = texture2D(tMasque, (p - uMasque.xy) * uMasque.z + uMasque.w).r; h -= m * 90.;
  vec2 q = p - uOeil.xz; h -= dot(q, q) / (2. * uTerre);
  vec3 transformed = vec3(p.x, h, -p.y);
`;
const FS = /* glsl */ `
uniform sampler2D tN1, tN2, tI1, tI2, tGrain; uniform vec4 uZ1, uZ2; uniform vec3 uOeil, uSoleilDir, uSoleilCoul; uniform float uNeige, uT, uBas; uniform vec2 uOrg;
varying vec2 vP; varying float vAlt; vec3 gNorm; vec4 gMer;
// même correction de la photo que le relief des blocs (domaine Nature, terrain.js) : les couleurs se raccordent
vec3 corrige(vec3 c) {
  float l = dot(c, vec3(.3, .59, .11));
  c = c * (1. + .9 * exp(-l * 14.)) + vec3(.012, .013, .006);
  l = dot(c, vec3(.3, .59, .11)); c = mix(vec3(l), c, 1.3);
  c.b = min(c.b, max(c.g * .96, c.r * .9)); c.r = min(c.r, c.g * 1.16);
  return clamp(c * vec3(1.04, 1.03, .96), .004, .9);
}
vec2 centre(vec2 a, sampler2D t) { vec2 s = vec2(textureSize(t, 0)); return clamp(a, 0., 1.) * (1. - 1. / s) + .5 / s; }
`;
const FS_COULEUR = /* glsl */ `
{
  vec2 a = (vP - uZ1.xy) * uZ1.zw, b = (vP - uZ2.xy) * uZ2.zw, e = min(a, 1. - a); float k = smoothstep(0., .03, min(e.x, e.y)), d = length(vViewPosition);
  vec4 n = mix(texture2D(tN2, centre(b, tN2)), texture2D(tN1, centre(a, tN1)), k);
  vec3 c = corrige(mix(texture2D(tI2, clamp(b, 0., 1.)).rgb, texture2D(tI1, clamp(a, 0., 1.)).rgb, k));
  gNorm = vec3(n.x * 2. - 1., 0., n.y * 2. - 1.); gNorm.y = sqrt(max(.02, 1. - dot(gNorm.xz, gNorm.xz))); gNorm = normalize(gNorm);
  // un peu de matière quand on survole de près une zone sans bloc
  vec2 w = vP + uOrg; vec4 g1 = texture2D(tGrain, w / 900.), g2 = texture2D(tGrain, w.yx / 170.); float pres = 1. - smoothstep(3000., 14000., d);
  c *= 1. + ((g1.r - .5) * .35 + (g2.g - .5) * .5) * pres;
  c *= mix(1., .55 + .45 * n.a / .72, .8);                                                                  // creux des vallées
  float roche = smoothstep(.80, .62, gNorm.y); c = mix(c, vec3(dot(c, vec3(.333))) * vec3(1.08, 1.02, .94) + .02, roche * .35);
  float neige = smoothstep(0., 260., vAlt - uNeige + (g1.g - .5) * 260.) * smoothstep(.55, .8, gNorm.y); c = mix(c, vec3(.82, .86, .92), neige);
  // eau : mer, étangs, lacs. La rive vient d'une distance signée, donc nette même entre deux points de la grille
  float rive = (n.z * 255. - 128.) * mix(50., 10., k), lac = smoothstep(4., 30., vAlt); float eau = smoothstep(-12., 12., rive);
  if (vAlt < 1. && any(lessThan(b, vec2(0.)))) eau = 1.;
  gMer = vec4(0.);
  if (eau > 0.) {
    vec3 v = normalize(vec3(uOeil.x - vP.x, uOeil.y - vAlt, -(uOeil.z - vP.y))); float t = uT * .004;
    vec2 o = (texture2D(tGrain, w / 640. + t).rg + texture2D(tGrain, w.yx / 210. - t * 1.7).ba + texture2D(tGrain, w / 5200. + t * .3).rg * .8 - 1.4) * mix(.13, .05, smoothstep(2000., 30000., d));
    vec3 m = normalize(vec3(o.x, 1., o.y)), r = reflect(-v, m), l = uSoleilDir; r.y = abs(r.y);
    vec3 fond = mix(vec3(.010, .072, .135), vec3(.03, .085, .085), lac), peu = mix(vec3(.05, .25, .27), vec3(.05, .13, .11), lac);
    vec3 te = mix(peu, fond, smoothstep(0., mix(750., 180., lac), rive + (g1.b - .5) * 260.)); te *= .94 + .16 * texture2D(tGrain, w / 9000.).a;
    float f = .02 + .98 * pow(1. - max(dot(m, v), 0.), 5.); f = min(f, .62);
    vec3 ciel = mix(brumeHorizon(r), vec3(.10, .24, .52) * dot(uBrume[3].rgb, vec3(.34)) * 1.3, pow(clamp(r.y, 0., 1.), .5));
    float ec = max(dot(r, l), 0.);
    vec3 s = uSoleilCoul * (pow(ec, 420.) * 5. + pow(ec, 60.) * .35);                                      // chemin de lumière du soleil
    c = mix(c, te * (1. - f), eau); gMer = vec4(ciel * f + s * f * 4., eau); gNorm = normalize(mix(gNorm, m, eau));
  }
  diffuseColor.rgb = c;
}
`;

function matiere(J, T) {
  const z = q => ({ value: new THREE.Vector4(0, 0, 1 / (q.x1 - q.x0), 1 / (q.y1 - q.y0)) }), [p, l] = G.zones;
  const u = (G.U = { ...T, uZ1: z(p), uZ2: z(l), uMasque: { value: new THREE.Vector4(0, 0, 1, 0) }, uOeil: { value: new THREE.Vector3() }, uTerre: { value: TERRE }, uOrg: { value: new THREE.Vector2() },
    uSoleilDir: { value: J.dirSoleil }, uSoleilCoul: { value: new THREE.Color() }, uNeige: { value: 1e5 }, uT: { value: 0 }, uBas: { value: 0 } });
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff });
  m.customProgramCacheKey = () => 'lointain';
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + VS).replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0., 1., 0.);').replace('#include <begin_vertex>', VS_POS);
    // les fonctions de brume sont déclarées avant les nôtres
    s.fragmentShader = s.fragmentShader.replace('#include <clipping_planes_pars_fragment>', '#include <clipping_planes_pars_fragment>\n' + FS).replace('#include <map_fragment>', FS_COULEUR)
      .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize((viewMatrix * vec4(gNorm, 0.)).xyz); float faceDirection = 1.; vec3 nonPerturbedNormal = normal;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += gMer.rgb * gMer.a;');
  };
  return m;
}

// ── maillage ──
function carreauUnite() {
  const g = new THREE.InstancedBufferGeometry(), n = CASES + 1, P = new Float32Array(n * n * 3), I = [];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) P.set([i / CASES, j / CASES, 0], (j * n + i) * 3);
  for (let j = 0; j < CASES; j++) for (let i = 0; i < CASES; i++) { const a = j * n + i; I.push(a, a + 1, a + n + 1, a, a + n + 1, a + n); }
  g.setAttribute('position', new THREE.BufferAttribute(P, 3));
  g.setIndex(I);
  g.setAttribute('carreau', new THREE.InstancedBufferAttribute(new Float32Array(1400 * 4), 4).setUsage(THREE.DynamicDrawUsage));
  g.instanceCount = 0;
  return g;
}

const cadre = new THREE.Frustum(), mp = new THREE.Matrix4(), boite = new THREE.Box3();
const RACINE = 102400, NIVEAUX = 6;                                           // 102,4 km à 3,2 km : mailles de 3,2 km à 100 m

/** Choisit les carreaux visibles : fins près du joueur, deux fois plus gros à chaque doublement de la distance. */
function choisit(J, cam) {
  const F = J.monde.F, A = G.geo.getAttribute('carreau'), ex = cam.position.x + F.x, ey = F.y - cam.position.z, ez = cam.position.y, [, l] = G.zones, portee = [9000, 13000, 22000, 30000][J.qualite.niveau] * (J.qualite.echelleLoin || 1);
  mp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
  cadre.setFromProjectionMatrix(mp, THREE.WebGLCoordinateSystem, cam.reversedDepth);
  let n = 0;
  const visite = (x, y, cote, niv) => {
    const dx = Math.max(x - ex, 0, ex - x - cote), dy = Math.max(y - ey, 0, ey - y - cote), d = Math.hypot(dx, dy, ez * 0.5), loin = Math.hypot(Math.max(Math.abs(x - ex), Math.abs(x + cote - ex)), Math.max(Math.abs(y - ey), Math.abs(y + cote - ey)));
    boite.min.set(x - F.x, -(loin * loin) / (2 * TERRE) - 120, -(y + cote - F.y));
    boite.max.set(x + cote - F.x, 3500, -(y - F.y));
    if (!cadre.intersectsBox(boite)) return;
    const limite = portee * 2 ** (NIVEAUX - 1 - niv) / 2;                     // au-delà, ce niveau suffit
    if (niv < NIVEAUX - 1 && d < limite) { const c = cote / 2; for (let k = 0; k < 4; k++) visite(x + (k & 1) * c, y + (k >> 1) * c, c, niv + 1); return; }
    if (n < 1400) A.setXYZW(n++, x - F.x, y - F.y, cote, portee * 2 ** (NIVEAUX - 1 - niv) * 0.72);
  };
  for (let x = l.x0; x < l.x1; x += RACINE) for (let y = l.y0; y < l.y1; y += RACINE) visite(x, y, RACINE, 0);
  A.needsUpdate = true;
  A.clearUpdateRanges(); A.addUpdateRange(0, n * 4);
  G.geo.instanceCount = G.noeuds = n;
}

// ── raccord avec les blocs ──
/** Un point par coin de bloc : 1 si les quatre blocs autour sont affichés. Entre deux, l'interpolation enfonce doucement le relief grossier. */
function masque(J) {
  const cles = Object.keys(J.monde.IDX.blocs).map(c => c.split('_').map(Number));
  const x0 = Math.min(...cles.map(c => c[0])) - 1, x1 = Math.max(...cles.map(c => c[0])) + 2, y0 = Math.min(...cles.map(c => c[1])) - 1, y1 = Math.max(...cles.map(c => c[1])) + 2, n = Math.max(x1 - x0, y1 - y0) + 1;
  const t = new THREE.DataTexture(new Uint8Array(n * n), n, n, THREE.RedFormat);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.unpackAlignment = 1;
  t.needsUpdate = true;
  G.masque = { t, x0, y0, n };
  return t;
}
function majMasque(J) {
  const { t, x0, y0, n } = G.masque, M = J.monde, la = new Set();
  for (const b of M.legers.values()) if (b.pret) la.add(b.cle);
  for (const b of M.blocs.values()) if (b.pret) la.add(b.cle);
  const vu = [...la].sort().join();
  if (vu === G.vu) return;
  G.vu = vu;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = x0 + i, y = y0 + j;
    t.image.data[j * n + i] = la.has(`${x}_${y}`) && la.has(`${x - 1}_${y}`) && la.has(`${x}_${y - 1}`) && la.has(`${x - 1}_${y - 1}`) ? 255 : 0;
  }
  t.needsUpdate = true;
}

/** Blocs légers : bâtiments en volumes simples, couleurs de toit et de mur tirées de la photo. */
function matiereBatiments() {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  m.userData.partage = true;
  m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <color_vertex>', '#include <color_vertex>\n vColor.rgb = pow(vColor.rgb, vec3(2.2));'); };
  return m;
}

export async function init(J) {
  J.monde.couche('bati', { materiau: matiereBatiments(), ombre: false, recoit: false, ordre: 0 });
  let c;
  try { c = await litConteneur('donnees/lointain.bin'); } catch (e) { console.warn('lointain absent :', e.message); J.lointain = { solEn: () => undefined }; return; }
  const pres = decode(c.entete.pres, c.tab), loin = decode(c.entete.loin, c.tab);
  G.zones = [pres, loin];
  J.lointain = { pret: true, zones: G.zones, solEn: (x, y) => (dans(pres, x, y) ? lis(pres, x, y) : dans(loin, x, y) ? lis(loin, x, y) : undefined), noeuds: () => G.noeuds };
  const max = [1024, 2048, 4096, 4096][J.qualite.niveau], [i1, i2] = await Promise.all([texImage(J, pres.image, max), texImage(J, loin.image, Math.min(max, 2048))]);
  G.mat = matiere(J, { tH1: { value: texHauteur(pres) }, tH2: { value: texHauteur(loin) }, tN1: { value: texNormale(pres) }, tN2: { value: texNormale(loin) }, tI1: { value: i1 }, tI2: { value: i2 }, tGrain: { value: J.bruit }, tMasque: { value: masque(J) } });
  G.geo = carreauUnite();
  const m = new THREE.Mesh(G.geo, G.mat);
  m.name = 'lointain';
  m.frustumCulled = false;
  J.sceneLoin.add(m);
  const neige = () => { G.U.uNeige.value = J.options.neige ? 1500 : 1e5; };
  J.bus.ecoute('option', neige);
  J.bus.ecoute('heure', l => G.U.uSoleilCoul.value.copy(l.soleil));
  if (J.lumiere) G.U.uSoleilCoul.value.copy(J.lumiere.soleil);
  neige();
}

export function maj(J, dt, t) {
  if (!G.mat) return;
  const U = G.U, F = J.monde.F, [p, l] = G.zones;
  U.uT.value = t / 1000;
  U.uZ1.value.x = p.x0 - F.x; U.uZ1.value.y = p.y0 - F.y;
  U.uZ2.value.x = l.x0 - F.x; U.uZ2.value.y = l.y0 - F.y;
  U.uOrg.value.set(F.x % 46800, F.y % 46800);                                // multiple commun des périodes du grain
  const M = G.masque;
  U.uMasque.value.set(M.x0 * COTE_BLOC - F.x, M.y0 * COTE_BLOC - F.y, 1 / (COTE_BLOC * M.n), 0.5 / M.n);
  if (t > G.suivant) { G.suivant = t + 200; majMasque(J); }
}

/** Juste avant le rendu, une fois la caméra placée. */
export function cadreLointain(J, cam) {
  if (!G.mat) return;
  G.U.uOeil.value.set(cam.position.x, cam.position.y, -cam.position.z);
  choisit(J, cam);
}
