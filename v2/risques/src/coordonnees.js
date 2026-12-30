// Coordonnées lisibles sur un GPS. Aucune dépendance.
/** Lambert 93 (mètres) → longitude et latitude (degrés) : l'inverse de lambert93 (jeu/src/interface/adresses.js). */
export function degres(x, y) {
  const n = 0.725607765053267, e = 0.0818191910428158, dx = x - 700000, dy = 12655612.049876 - y, iso = -Math.log(Math.hypot(dx, dy) / 11754255.426096) / n;
  let s = Math.tanh(iso); for (let i = 0; i < 8; i++) s = Math.tanh(iso + e * Math.atanh(e * s));
  return { lon: 3 + (Math.atan2(dx, dy) / n) * (180 / Math.PI), lat: (Math.asin(s) * 180) / Math.PI };
}
const NF = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 4, maximumFractionDigits: 4 });
export const coordonnees = d => { const { lon, lat } = degres(d.x, d.y); return `${NF.format(lat)}° N, ${NF.format(lon)}° E`; };
