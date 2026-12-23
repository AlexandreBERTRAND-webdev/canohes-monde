// Images dont le jeu a besoin sous forme de pixels (tableaux de textures) : lues dans un travailleur dès l'ouverture de la page, pendant que le fil principal
// prépare le reste.
import { aPart } from './a_part.js';

/** cote et colonnes : planche découpée en couches de `c` pixels ; sinon l'image entière, à l'échelle demandée. */
async function lis(blob, { echelle = 1, cote, colonnes, c, brut }) {
  const im = await createImageBitmap(blob, brut ? { colorSpaceConversion: 'none', premultiplyAlpha: 'none' } : undefined),
    lignes = cote ? im.height / cote : 1,
    width = Math.floor(cote ? c * colonnes : im.width * echelle),
    height = Math.floor(cote ? c * lignes : im.height * echelle),
    toile = typeof document === 'undefined' ? new OffscreenCanvas(width, height) : Object.assign(document.createElement('canvas'), { width, height }),
    g = toile.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingQuality = 'high';
  g.drawImage(im, 0, 0, width, height);
  im.close();
  let data;
  if (cote) {
    const n = colonnes * lignes,
      t = c * c * 4;
    data = new Uint8Array(t * n);
    for (let k = 0; k < n; k++) data.set(g.getImageData((k % colonnes) * c, Math.floor(k / colonnes) * c, c, c).data, k * t);
  } else data = new Uint8Array(g.getImageData(0, 0, width, height).data.buffer);
  toile.width = toile.height = 1; // rend la mémoire tout de suite
  return { data, width, height, couches: cote ? colonnes * lignes : 1 };
}

const lisAPart = aPart(lis, r => [r.data.buffer]),
  promises = new Map();
async function demande(url, o) {
  const rep = await fetch(url);
  if (!rep.ok) throw new Error(url + ' : HTTP ' + rep.status);
  return lisAPart([await rep.blob(), o]);
}

/** Lance la lecture d'avance ; `pixels` la reprendra. */
export function prepare(url, o = {}) {
  if (promises.has(url)) return;
  const p = demande(url, o);
  p.catch(() => {}); // l'erreur sera vue par celui qui attend l'image
  promises.set(url, p);
}
/** Image prête à dessiner, lue comme nos autres fichiers (redemandée si la connexion se coupe), ce qu'une balise seule ne sait pas faire. */
export async function balise(url) {
  const rep = await fetch(url);
  if (!rep.ok) throw new Error(url + ' : HTTP ' + rep.status);
  const im = new Image();
  im.src = URL.createObjectURL(await rep.blob());
  await im.decode();
  return im;
}
/** Change l'image d'une texture déjà donnée aux matériaux, même d'une autre taille. */
export function remplit(t, image) {
  t.dispose();
  t.image = image;
  t.needsUpdate = true;
}
/** Pixels d'une image : { data, width, height, couches }. Ne sert qu'une fois : le tableau appartient à celui qui le demande. */
export function pixels(url, o = {}) {
  const p = promises.get(url) || demande(url, o);
  promises.delete(url);
  return p;
}

/**
 * Image prête pour la carte graphique, réduite et retournée selon `options` (celles de createImageBitmap). Demandé sur le fil principal, ce travail s'y fait malgré tout :
 * 16 ms par photo de bloc sur un bon ordinateur, un à-coup à chaque bloc qui arrive. vignette = n : rend aussi ses teintes en n × n pixels, première ligne au nord.
 */
async function developpe(blob, options, vignette) {
  const im = await createImageBitmap(blob, options);
  if (!vignette) return { im };
  const toile = typeof document === 'undefined' ? new OffscreenCanvas(vignette, vignette) : Object.assign(document.createElement('canvas'), { width: vignette, height: vignette }),
    g = toile.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingQuality = 'high';
  if (options.imageOrientation === 'flipY') g.setTransform(1, 0, 0, -1, 0, vignette);
  g.drawImage(im, 0, 0, vignette, vignette);
  return { im, teintes: g.getImageData(0, 0, vignette, vignette).data };
}
const developpeAPart = aPart(developpe, r => (r.teintes ? [r.im, r.teintes.buffer] : [r.im]), true);
export const image = (blob, options, vignette) => developpeAPart([blob, options, vignette]);
