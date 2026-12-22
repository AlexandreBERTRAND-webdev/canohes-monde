// Où poser une voiture : la route la plus proche, dans la bonne file, dans le bon sens, sans mur. Sans rendu, partagé par le jeu et les essais.

/** Point de la file de droite d'une route à partir d'une projection q, dans le sens le plus proche de `cap`. */
export function surFile(q, cap) {
  const r = q.r;
  let c = q.cap;
  if (r.s < 0) c += Math.PI;
  else if (r.s === 0 && cap !== undefined && Math.cos(c - cap) < 0) c += Math.PI;
  const dec = r.s === 0 ? (r.l >= 4.4 ? r.l / 4 : 0) : r.l > 6 ? r.l / 4 : 0; // double sens : moitié droite ; sens unique large : file de droite
  return { x: q.x + Math.sin(c) * dec, y: q.y - Math.cos(c) * dec, z: q.z, cap: c, r, i: q.i };
}

/** Route la plus proche de (x, y). libre(x, y, cap) dit si le véhicule tient sans toucher un mur. */
export function routeProche(monde, x, y, cap, { rayon = 700, libre, loin = 0 } = {}) {
  let mieux = null,
    note = 1e9,
    limite = rayon;
  for (let r = loin; r <= limite; r += r < 40 ? 4 : 10) {
    const n = Math.max(1, Math.round(r * 0.9));
    for (let k = 0; k < n; k++) {
      const a = (k / n) * 2 * Math.PI,
        px = x + Math.cos(a) * r,
        py = y + Math.sin(a) * r,
        q = monde.routeEn(px, py, undefined, 4, w => w.n < 5 && w.niv === 0);
      if (!q) continue;
      const p = surFile(q, cap),
        d = Math.hypot(p.x - x, p.y - y);
      if (d < loin || (libre && !libre(p.x, p.y, p.cap))) continue;
      const v = d + (q.r.l < 4 ? 14 : 0) + (q.r.n === 3 || q.r.n === 4 ? 25 : 0) + (cap !== undefined && Math.cos(p.cap - cap) < 0.3 ? 6 : 0);
      if (v < note) {
        note = v;
        mieux = p;
        limite = Math.min(limite, r + 26);
      }
    }
  }
  return mieux;
}

/** Un peu plus loin sur la même route (après un passage où la voiture s'est coincée) ; sinon la route la plus proche. */
export function plusLoin(monde, e, libre, avance = 14) {
  const q = monde.routeEn(e.x, e.y, e.z, 6, w => w.n < 5);
  if (q)
    for (const sens of [Math.cos(q.cap - e.cap) >= 0 ? 1 : -1, 0]) {
      const s = sens || -1,
        t = q.s + (sens ? s * avance : -avance),
        P = q.r.p,
        C = q.r.cum;
      if (t < 0 || t > C[C.length - 1] || (q.r.s && sens && q.r.s !== s)) continue;
      let i = 0;
      while (i < C.length - 2 && C[i + 1] < t) i++;
      const u = (t - C[i]) / Math.max(1e-6, C[i + 1] - C[i]),
        m = k => P[i * 3 + k] + (P[i * 3 + 3 + k] - P[i * 3 + k]) * u;
      const p = surFile(
        { r: q.r, i, x: m(0), y: m(1), z: m(2), cap: Math.atan2(P[i * 3 + 4] - P[i * 3 + 1], P[i * 3 + 3] - P[i * 3]) },
        e.cap + (s < 0 && sens ? Math.PI : 0) * 0,
      );
      if (!libre || libre(p.x, p.y, p.cap)) return p;
    }
  return routeProche(monde, e.x, e.y, e.cap, { libre, loin: 8 }) || routeProche(monde, e.x, e.y, e.cap, {});
}
