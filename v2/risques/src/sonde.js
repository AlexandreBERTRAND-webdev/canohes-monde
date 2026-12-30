// Lire l'eau en un point : la hauteur à une heure, l'heure d'arrivée, la hauteur la plus forte et toute la courbe. Les valeurs sont celles du calcul, sans rien y ajouter.
// r : un résultat (simulation.js), avec D, images, max, plein.

/** L'image d'avant l'heure t et la part du chemin vers la suivante. */
function entre(I, t) { let i = 0, f = I.length - 1; while (i < f) { const m = (i + f + 1) >> 1; if (I[m].t <= t) i = m; else f = m - 1; } const a = I[i], b = I[Math.min(I.length - 1, i + 1)]; return [a, b, a === b ? 0 : Math.min(1, Math.max(0, (t - a.t) / (b.t - a.t)))]; }
/** Hauteur d'eau (m) d'une case à l'heure t, comme la nappe la montre. */
export function hauteur(r, k, t) { const [a, b, u] = entre(r.images, t); return (a.h[k] + (b.h[k] - a.h[k]) * u) / 100; }
/** La case d'un point ; si elle reste au sec, sa voisine la plus mouillée : au bord de l'eau, l'image montre la nappe jusqu'au relief fin. -1 hors du calcul. */
export function caseDe(r, x, y) {
  const D = r.D, i = Math.floor((x - D.x0) / D.dx), j = Math.floor((y - D.y0) / D.dx); if (i < 0 || j < 0 || i >= D.nx || j >= D.ny) return -1;
  const k = j * D.nx + i, eau = q => (r.plein?.[q] ? 0 : r.max.h[q]); if (eau(k) >= 0.05 || D.mer?.[k] || r.plein?.[k]) return k;
  let m = k, h = 0.05; for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) { const a = i + u, b = j + v; if (a < 0 || b < 0 || a >= D.nx || b >= D.ny) continue; const q = b * D.nx + a; if (eau(q) > h) { h = eau(q); m = q; } }
  return m;
}
/** Tout ce qu'on sait d'un point, ou null hors du calcul. chezElle : mer, étang ou lit de rivière, où l'eau est déjà là. arrivee : secondes, ou Infinity. */
export function sonde(r, x, y) {
  if (!r.max || !r.images.length) return null; const k = caseDe(r, x, y); if (k < 0) return null;
  const chezElle = !!(r.D.mer?.[k] || r.max.deja?.[k] || r.plein?.[k]), courbe = r.images.map(q => [q.t, q.h[k] / 100]);
  return { k, chezElle, sec: !chezElle && r.max.h[k] < 0.05, max: Math.max(r.max.h[k], ...courbe.map(q => q[1])), arrivee: r.max.ta[k], courbe };
}
