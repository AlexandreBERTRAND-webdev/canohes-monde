// Reprendre une crue à l'heure d'un changement de débit, à partir des images d'un résultat déjà là : ce qui précède le changement n'est ni recalculé ni touché.
const ELAN = 3600; // on repart une heure plus tôt : les vitesses, que les images ne gardent pas en direction, ont le temps de se rétablir

/** L'image d'une heure entre deux images, comme la nappe la montre. */
export function imageA(images, t) {
  let i = 0; while (i < images.length - 1 && images[i + 1].t <= t) i++;
  const a = images[i], b = images[Math.min(images.length - 1, i + 1)]; if (a === b || t <= a.t) return { t, h: a.h, v: a.v };
  const u = (t - a.t) / (b.t - a.t), h = new Uint16Array(a.h.length), v = new Uint8Array(a.v.length);
  for (let k = 0; k < h.length; k++) { h[k] = Math.round(a.h[k] + (b.h[k] - a.h[k]) * u); v[k] = Math.round(a.v[k] + (b.v[k] - a.v[k]) * u); }
  return { t, h, v };
}
/** Première heure où deux listes de changements de débit diffèrent, ou Infinity. */
export function divergence(a = [], b = []) { for (let i = 0; i < Math.max(a.length, b.length); i++) if (a[i]?.t !== b[i]?.t || a[i]?.facteur !== b[i]?.facteur) return Math.min(a[i]?.t ?? Infinity, b[i]?.t ?? Infinity); return Infinity; }
/**
 1 * r : un résultat complet { images, max, D } ; change : l'heure du changement (s).
 * Rend { images : celles à garder telles quelles, la dernière à l'heure du changement ; message : ce que le travailleur attend dans P.reprise }.
 */
export function prepareReprise(r, change) {
  const I = r.images, N = I[0].h.length, fin = imageA(I, change), images = [...I.filter(q => q.t < change), fin], depart = [...I].reverse().find(q => q.t <= change - ELAN) || I[0];
  const max = { h: new Float32Array(N), v: new Float32Array(N), dv: new Float32Array(N), ta: r.max.ta.map(t => (t <= change ? t : Infinity)), t30: r.max.t30.map(t => (t <= change ? t : Infinity)) };
  for (const q of images) for (let k = 0; k < N; k++) { if (r.D.mer[k]) continue; const h = q.h[k] / 100, v = q.v[k] / 10; if (h < 0.05) continue; if (h > max.h[k]) max.h[k] = h; if (v > max.v[k]) max.v[k] = v; if (h * v > max.dv[k]) max.dv[k] = h * v; }
  return { images, message: { depart: depart.t, h: depart.h, change, max } };
}
