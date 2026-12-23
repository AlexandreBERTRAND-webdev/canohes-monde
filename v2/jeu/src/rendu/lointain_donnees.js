// Domaine Lointain et ciel : lecture du relief et des images du lointain (écrits par v2/departement/lointain.py), mise en textures.
import * as THREE from 'three';
import { aPart } from '../noyau/a_part.js';
import { image } from '../noyau/images.js';

/** Défait la prédiction du relief écrite par departement/lointain.py. */
export function decode(z, tab) {
  const n = z.nx * z.ny,
    W = z.nx,
    o = tab(z.h),
    H = new Float32Array(n),
    q = new Int32Array(n);
  for (let k = 0; k < n; k++) {
    const v = o[k] | (o[n + k] << 8),
      reste = (v >>> 1) ^ -(v & 1),
      i = k % W;
    let p = 0;
    if (k < W) p = i ? q[k - 1] : 0;
    else p = i ? q[k - 1] + q[k - W] - q[k - W - 1] : q[k - W];
    q[k] = p + reste;
    H[k] = q[k] * z.dz;
  }
  return { ...z, H, R: tab(z.rive), x1: z.x0 + (z.nx - 1) * z.pas, y1: z.y0 + (z.ny - 1) * z.pas };
}

/** Altitude interpolée. */
export function lis(z, x, y) {
  const fx = Math.min(z.nx - 1.001, Math.max(0, (x - z.x0) / z.pas)),
    fy = Math.min(z.ny - 1.001, Math.max(0, (y - z.y0) / z.pas));
  const i = fx | 0,
    j = fy | 0,
    u = fx - i,
    v = fy - j,
    k = j * z.nx + i,
    H = z.H;
  return (H[k] * (1 - u) + H[k + 1] * u) * (1 - v) + (H[k + z.nx] * (1 - u) + H[k + z.nx + 1] * u) * v;
}

export const dans = (z, x, y) => x >= z.x0 && y >= z.y0 && x <= z.x1 && y <= z.y1;

export function texHauteur(z) {
  const d = new Uint16Array(z.H.length);
  for (let i = 0; i < d.length; i++) d[i] = THREE.DataUtils.toHalfFloat(z.H[i]);
  const t = new THREE.DataTexture(d, z.nx, z.ny, THREE.RedFormat, THREE.HalfFloatType);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.unpackAlignment = 1;
  t.needsUpdate = true;
  return t;
}

/** Se suffit à elle-même (voir a_part.js). Normale (x, z), distance à la rive, et ouverture vers le ciel (creux des vallées plus sombres) ; dans l'eau, ce dernier canal dit mer (0,72) ou étang (0,55). */
function normales(z) {
  /** Points de la mer : l'eau reliée au bord de la carte. Le reste de l'eau (étangs, lacs) est plus vert. */
  function mer({ nx, ny, H, R }) {
    const m = new Uint8Array(nx * ny),
      pile = new Int32Array(nx * ny);
    let n = 0;
    const pose = k => {
      if (m[k] || R[k] <= 0 || H[k] >= 1) return;
      m[k] = 1;
      pile[n++] = k;
    };
    for (let i = 0; i < nx; i++) pose(i), pose((ny - 1) * nx + i);
    for (let j = 0; j < ny; j++) pose(j * nx), pose(j * nx + nx - 1);
    while (n) {
      const k = pile[--n],
        i = k % nx;
      if (i) pose(k - 1);
      if (i < nx - 1) pose(k + 1);
      if (k >= nx) pose(k - nx);
      if (k < nx * (ny - 1)) pose(k + nx);
    }
    return m;
  }
  /** Moyenne glissante sur (2r + 1)² points, en deux passes. */
  function moyenne(H, nx, ny, r) {
    const t = new Float32Array(H.length),
      s = new Float32Array(H.length);
    for (let j = 0; j < ny; j++) glisse(H, t, j * nx, 1, nx, r);
    for (let i = 0; i < nx; i++) glisse(t, s, i, nx, ny, r);
    return s;
  }
  function glisse(src, dst, debut, pas, n, r) {
    const lu = i => src[debut + Math.min(n - 1, Math.max(0, i)) * pas];
    let a = 0;
    for (let i = -r; i <= r; i++) a += lu(i);
    for (let i = 0; i < n; i++) {
      dst[debut + i * pas] = a / (2 * r + 1);
      a += lu(i + r + 1) - lu(i - r);
    }
  }
  const { nx, ny, H, R, pas } = z,
    d = new Uint8Array(nx * ny * 4),
    large = mer(z),
    flou = moyenne(H, nx, ny, Math.round(700 / pas) || 1);
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const k = j * nx + i,
        o = k * 4;
      const dx = (H[k + (i < nx - 1 ? 1 : 0)] - H[k - (i ? 1 : 0)]) / (2 * pas),
        dy = (H[k + (j < ny - 1 ? nx : 0)] - H[k - (j ? nx : 0)]) / (2 * pas);
      const l = Math.hypot(dx, dy, 1);
      d[o] = 127.5 - (dx / l) * 127.5;
      d[o + 1] = 127.5 + (dy / l) * 127.5; // Z de la scène = - nord
      d[o + 2] = R[k] + 128;
      d[o + 3] = 255 * (large[k] ? 0.72 : R[k] > 0 ? 0.55 : Math.min(1, Math.max(0, 0.72 + (H[k] - flou[k]) / 520)));
    }
  return d;
}
const normalesAPart = aPart(normales, d => [d.buffer]);
export async function texNormale({ nx, ny, H, R, pas }) {
  const d = await normalesAPart([{ nx, ny, H, R: R.slice(), pas }]);
  const t = new THREE.DataTexture(d, nx, ny);
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

/** Image du sol, réduite sur tablette. Décodée hors du fil principal (l'écran d'attente reste vivant), puis oubliée une fois sur la carte graphique. */
export async function texImage(J, nom, max, avance) {
  const blob = await ((await avance) || (await fetch('donnees/' + nom))).blob(),
    lien = URL.createObjectURL(blob),
    im = await new THREE.ImageLoader().loadAsync(lien);
  let src = im;
  try {
    const reduit = im.width > max && { resizeWidth: max, resizeHeight: Math.round((im.height * max) / im.width), resizeQuality: 'high' };
    src = (await image(blob, { ...reduit, imageOrientation: 'flipY' })).im;
  } catch {
    /* navigateur ancien : l'image telle quelle */
  }
  URL.revokeObjectURL(lien);
  const t = new THREE.Texture(src);
  t.flipY = src === im;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = J.qualite.niveau > 1 ? 8 : 4;
  t.userData.octets = src.width * src.height * 4 * 1.33;
  t.onUpdate = () => src.close?.();
  t.needsUpdate = true;
  return t;
}

/** Grain du sol tiré de vraies photos aériennes (plaine, forêt, haute montagne), répété. Gris neutre si le fichier manque. */
export async function texDetail(J, nom) {
  let t;
  try {
    if (!nom) throw new Error('détail absent');
    t = new THREE.Texture(await new THREE.ImageLoader().loadAsync('donnees/' + nom));
  } catch {
    t = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1);
  }
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = J.qualite.niveau > 1 ? 8 : 4;
  t.needsUpdate = true;
  return t;
}
