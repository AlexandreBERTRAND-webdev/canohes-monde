// Lambert-93 → longitude, latitude (degrés, RGF93).
const n = 0.725607765053267, c = 11754255.4260960, xs = 700000, ys = 12655612.0498763, e = 0.0818191910428158;
export function versGeo(x, y) {
  const r = Math.hypot(x - xs, y - ys), g = Math.atan2(x - xs, ys - y), l = Math.log(c / r) / n; let f = 2 * Math.atan(Math.exp(l)) - Math.PI / 2;
  for (let k = 0; k < 8; k++) f = 2 * Math.atan(((1 + e * Math.sin(f)) / (1 - e * Math.sin(f))) ** (e / 2) * Math.exp(l)) - Math.PI / 2;
  return [3 + ((g / n) * 180) / Math.PI, (f * 180) / Math.PI];
}
