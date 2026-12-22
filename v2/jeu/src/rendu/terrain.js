// Domaine Nature : matériau du relief. De près, textures de sol mélangées selon la nature (vigne, herbe, sable, roche...) ;
// de loin et en avion, la photo aérienne corrigée prend le relais en fondu. Rien n'est jamais affiché par carrés de 2 m.
import * as THREE from 'three';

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
  [TERRE, 4, 0.45, 1.2, '#a5825c'], // 2 terre nue
  [TERRE, 4, 0.35, 1.2, '#a58760'], // 3 vigne
  [SECHE, 4, 0.35, 1.0, '#8d9156'], // 4 verger
  [FEUILLES, 2.5, 0.12, 1.2, '#6d6243'], // 5 sous-bois feuillu
  [AIGUILLES, 4, 0.12, 1.0, '#75694a'], // 6 sous-bois résineux
  [ROCHE, 8, 0.5, 1.6, '#96918a'], // 7 roche
  [SABLE, 4, 0.25, 0.8, '#d9c8a2'], // 8 sable
  [GRAVIER, 4, 0.25, 0.8, '#b5ac9b'], // 9 cour, gravier, dallage
  [BITUME, 4, 0.2, 0.6, '#77777a'], // 10 bitume
  [ALPAGE, 8, 0.6, 0.8, '#8f9160'], // 11 pelouse alpine
  [HERBE, 4, 0.4, 0.5, '#7d9449'], // 12 prairie
  [GALETS, 2, 0.15, 1.3, '#a39c8c'], // 13 fond d'eau
  [HERBE, 4, 0.12, 0.4, '#6f9a45'], // 14 terrain de sport
  [HERBE, 4, 0.22, 0.5, '#7c9550'], // 15 jardin
  [TERRE, 4, 0.2, 0.5, '#b8794f'], // 16 terre battue
  [GALETS, 1, 0.1, 1.2, '#8d867c'], // 17 ballast
];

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

/** Charge une image et rend ses pixels. */
export async function pixels(url) {
  const im = await new THREE.ImageLoader().loadAsync(url),
    c = document.createElement('canvas');
  c.width = im.width;
  c.height = im.height;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(im, 0, 0);
  return g.getImageData(0, 0, c.width, c.height);
}

/** Tableau de textures des sols : couleur (moyenne ramenée à 0,25) et hauteur du grain dans l'alpha. */
async function tableauSols(J) {
  const [c, h] = await Promise.all([pixels('textures/nature/sols.jpg'), pixels('textures/nature/sols_h.jpg')]);
  const d = new Uint8Array(c.data.buffer.slice(0));
  for (let i = 3; i < d.length; i += 4) d[i] = h.data[i - 3];
  const t = new THREE.DataArrayTexture(d, TAILLE, TAILLE, NB_COUCHES);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.anisotropy = J.qualite.niveau > 1 ? 8 : 4;
  t.needsUpdate = true;
  // la couche de roche seule, pour les rochers posés au sol
  const o = ROCHE * TAILLE * TAILLE * 4,
    r = new Uint8Array(d.buffer.slice(o, o + TAILLE * TAILLE * 4));
  for (let i = 3; i < r.length; i += 4) r[i] = 255;
  const tr = new THREE.DataTexture(r, TAILLE, TAILLE);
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
varying vec3 vLoc; varying vec3 vNorm;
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
uniform sampler2D tNat, tSens; uniform sampler2DArray tSols; uniform vec4 uMat[18]; uniform vec3 uTeinte[18]; uniform vec4 uLim;
float gHaut = .5, gRelief = 0.;
int nature(ivec2 p) { return int(texelFetch(tNat, clamp(p, ivec2(0), ivec2(999)), 0).r * 255. + .5); }
// un sol : grain fin, grain large tourné pour casser la répétition, teinte tirée de la photo floue
vec4 sol(int k, vec2 p, vec2 dx, vec2 dy, vec3 floue) {
  vec4 m = uMat[k]; vec3 dir = uTeinte[k];
  vec4 a = textureGrad(tSols, vec3(p / m.y, m.x), dx / m.y, dy / m.y);
  float g = m.y * 5.; vec4 b = textureGrad(tSols, vec3(p.yx * vec2(1., -1.) / g, m.x), dx.yx * vec2(1., -1.) / g, dy.yx * vec2(1., -1.) / g);
  float lf = dot(floue, vec3(.3, .59, .11)), lt = dot(dir, vec3(.3, .59, .11));
  vec3 t = mix(dir, floue * clamp(mix(lt / max(lf, .01), 1., .55), .6, 1.7), m.z);
  return vec4(a.rgb * 4. * mix(vec3(1.), b.rgb * 4., .55) * t, a.a * .7 + b.a * .3);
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
vec3 solProche(vec2 p, float d, vec3 floue, vec3 dxp, vec3 dyp) {
  vec2 dx = dxp.xy, dy = dyp.xy;
  vec4 bruit = texture(tSols, vec3(p / 25., 9.)), gros = texture(tSols, vec3(p.yx / 100., 1.));
  vec2 q = p + (bruit.ra - vec2(.52, .5)) * 3.4 + (gros.ga - vec2(.52, .5)) * 3.;
  vec2 c = vec2(q.x, 2000. - q.y) / 2. - .5, i = floor(c), f = c - i; ivec2 o = ivec2(i);
  ivec4 n = ivec4(nature(o), nature(o + ivec2(1, 0)), nature(o + ivec2(0, 1)), nature(o + ivec2(1, 1)));
  vec4 w = vec4((1. - f.x) * (1. - f.y), f.x * (1. - f.y), (1. - f.x) * f.y, f.x * f.y);
  if (n.w == n.x) { w.x += w.w; w.w = 0.; } else if (n.w == n.y) { w.y += w.w; w.w = 0.; } else if (n.w == n.z) { w.z += w.w; w.w = 0.; }
  if (n.z == n.x) { w.x += w.z; w.z = 0.; } else if (n.z == n.y) { w.y += w.z; w.z = 0.; }
  if (n.y == n.x) { w.x += w.y; w.y = 0.; }
  vec3 C = vec3(0.); float S = 0., H = 0., R = 0.;
  for (int j = 0; j < 4; j++) if (w[j] > .03) {
    vec4 t = sol(n[j], p, dx, dy, floue); float k = pow(w[j], 1.5) * (.25 + t.a * 1.5); gHaut = t.a; rangs(t.rgb, n[j], q, p, dx, dy, d);
    C += t.rgb * k; H += gHaut * k; R += uMat[n[j]].w * k; S += k; }
  gHaut = H / S; gRelief = R / S;
  return C / S * (.86 + .28 * gros.g / .52);
}
`;

const COULEUR_DETAIL = /* glsl */ `
{
  float d = length(vViewPosition); vec2 uvb = vLoc.xy / 2000.; vec3 n = normalize(vNorm), dxp = dFdx(vLoc), dyp = dFdy(vLoc);
  float proche = 1. - smoothstep(uLim.x, uLim.y, d + (texture(tSols, vec3(vLoc.xy / 100., 1.)).a - .5) * 90.);
  vec3 c = corrige(texture2D(tPhoto, uvb).rgb);
  // photo de loin : un peu de grain pour ne pas voir ses pixels à mi-distance
  c *= mix(1., texture(tSols, vec3(vLoc.xy / 10., 9.)).g * 4. * .27 + .73, .8 * (1. - smoothstep(uLim.y, uLim.y * 3., d)));
  if (d < 2200. && nature(ivec2(vLoc.x / 2., (2000. - vLoc.y) / 2.)) == 3) rangs(c, 3, vLoc.xy, vLoc.xy, dxp.xy, dyp.xy, d);   // les vignes gardent leur vert de loin
  if (proche > .004) {
    vec3 floue = corrige(textureLod(tPhoto, uvb, mix(4.6, 2.2, smoothstep(60., uLim.x, d))).rgb);
    vec3 s = solProche(vLoc.xy, d, floue, dxp * 1.5, dyp * 1.5);              // un peu plus doux que la netteté maximale : pas de grain qui scintille
    float r = smoothstep(.26, .40, 1. - n.y + (gHaut - .5) * .12);
    if (r > .01) { float h = gHaut; vec3 t = rocheTri(vLoc, n, dxp, dyp) * mix(vec3(.30, .28, .255), floue * 1.1, .55); s = mix(s, t, r); gHaut = mix(h, gHaut, r); gRelief = mix(gRelief, 1.8, r); }
    c = mix(c, s, proche);
  }
  diffuseColor.rgb = neige(c, vLoc.z, n, gHaut - .5);
  // le relief du grain n'existe que si un pixel couvre moins d'un grain ; au-delà ce ne serait que du bruit
  gRelief *= proche * (1. - smoothstep(.012, .045, max(length(dxp.xy), length(dyp.xy))));
}
`;

const NORMALE = /* glsl */ `
#ifdef GRAIN
if (gRelief > .01) {
  vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1);
  vec3 gr = sign(det) * (dFdx(gHaut) * r1 + dFdy(gHaut) * r2) * gRelief * .055; normal = normalize(abs(det) * normal - gr);
}
#endif
`;

const SOMMET = s =>
  (s.vertexShader = s.vertexShader
    .replace('#include <common>', '#include <common>\nuniform vec3 uOrg; varying vec3 vLoc; varying vec3 vNorm;')
    .replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\n{ vec4 w = modelMatrix * vec4(position, 1.); vLoc = vec3(w.x - uOrg.x, uOrg.z - w.z, w.y); vNorm = vec3(normal.x, normal.y, normal.z); }',
    ));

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

function chargePhoto(b, cote, u, mat, attente) {
  const im = new Image();
  im.crossOrigin = 'anonymous';
  im.onload = async () => {
    if (b.mort) return;
    let src = im;
    if (cote < 1024) {
      try {
        src = await createImageBitmap(im, { resizeWidth: cote, resizeHeight: cote, resizeQuality: 'high', imageOrientation: 'flipY' });
      } catch {
        src = im;
      }
    }
    const t = new THREE.Texture(src);
    t.colorSpace = THREE.SRGBColorSpace;
    t.flipY = src === im;
    t.anisotropy = 4;
    t.needsUpdate = true;
    if (b.mort) return t.dispose();
    mat.userData.textures.push(t);
    u.tPhoto.value = t;
  };
  im.onerror = () => {
    if (!b.mort && attente < 3) setTimeout(() => chargePhoto(b, cote, u, mat, attente + 1), 3000 * (attente + 1));
  };
  im.src = b.url + 'p.jpg';
}

export async function init(J) {
  const { sols, roche } = await tableauSols(J),
    beige = uni(150, 142, 105),
    riche = J.qualite.niveau > 1;
  const uMat = NATURES.map(n => new THREE.Vector4(n[0], n[1], n[2], n[3])),
    uTeinte = NATURES.map(n => {
      const c = new THREE.Color(n[4]);
      return new THREE.Vector3(c.r, c.g, c.b);
    });
  // limites : début et fin du fondu vers la photo, distance où les rangs dessinés remplacent les rangs plantés
  const uLim = {
    value: new THREE.Vector4(
      ...[
        [120, 260],
        [200, 420],
        [280, 600],
        [320, 700],
      ][J.qualite.niveau],
      [60, 120, 190, 240][J.qualite.niveau],
      0,
    ),
  };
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
      const n = new THREE.DataTexture(b.natures, b.meta.sol.n, b.meta.sol.n, THREE.RedFormat);
      n.minFilter = n.magFilter = THREE.NearestFilter;
      n.unpackAlignment = 1;
      n.needsUpdate = true;
      m.userData.textures.push(n);
      Object.assign(u, { tNat: { value: n }, tSols: { value: sols }, uMat: { value: uMat }, uTeinte: { value: uTeinte }, tSens: { value: beige } });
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
    }
    chargePhoto(b, b.leger ? (riche ? 512 : 256) : 1024, u, m, 0);
    m.customProgramCacheKey = () => (b.leger ? 'relief-leger' : 'relief-detail') + riche;
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, u);
      SOMMET(s);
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
