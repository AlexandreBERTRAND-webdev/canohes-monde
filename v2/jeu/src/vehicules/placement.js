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

const CASE = 50; // index des routes (noyau/monde.js)
/** Point de la route r à l'abscisse s, comme une projection. */
function surAxe(r, s) {
  const C = r.cum,
    P = r.p;
  let i = 0;
  while (i < C.length - 2 && C[i + 1] < s) i++;
  const u = Math.min(1, Math.max(0, (s - C[i]) / Math.max(1e-6, C[i + 1] - C[i]))),
    m = k => P[i * 3 + k] + (P[i * 3 + 3 + k] - P[i * 3 + k]) * u;
  return { r, i, s, x: m(0), y: m(1), z: m(2), cap: Math.atan2(P[i * 3 + 4] - P[i * 3 + 1], P[i * 3 + 3] - P[i * 3]) };
}
/** Toutes les routes autour d'un point, la plus proche d'abord : { q (projection), d (mètres jusqu'au bord de la chaussée) }. z : on ne change d'étage que si l'on y est déjà. */
function routesAutour(monde, x, y, z, rayon) {
  const vues = new Map(),
    ci = Math.floor(x / CASE),
    cj = Math.floor(y / CASE);
  let pres = rayon;
  for (let k = 0; k * CASE - CASE < pres + 160 && k * CASE <= rayon; k++)
    for (let i = -k; i <= k; i++)
      for (let j = -k; j <= k; j++) {
        if (Math.max(Math.abs(i), Math.abs(j)) !== k) continue;
        const b = monde.blocEn((ci + i + 0.5) * CASE, (cj + j + 0.5) * CASE),
          t = b?.cases?.get((ci + i) * 100000 + cj + j);
        for (let n = 0; t && n < t.length; n += 2) {
          const r = t[n],
            q = monde.projette(r, t[n + 1], x, y),
            d = Math.max(0, q.d - r.l / 2);
          if (d > rayon || (r.niv !== 0 && Math.abs(q.z - z) > 3.5) || !(d < (vues.get(r)?.d ?? 1e9))) continue;
          vues.set(r, { q, d });
          if (r.n < 5) pres = Math.min(pres, d);
        }
      }
  return [...vues.values()].sort((a, b) => a.d - b.d || a.q.d - b.q.d);
}

/** Bouton « Retour sur la route » : la vraie route la plus proche, dans son sens de marche, prête à repartir. Une piste toute proche vaut mieux qu'une route à plus de 150 m.
    `avance` : mètres plus loin sur cette route, quand la voiture était coincée. */
export function routeVoisine(monde, e, { libre = () => true, avance = 0, rayon = 700 } = {}) {
  const T = routesAutour(monde, e.x, e.y, e.z, rayon),
    vraie = T.find(c => c.q.r.n < 5),
    piste = T.find(c => c.q.r.n === 5),
    L = (piste && piste.d < 60 && (vraie?.d ?? 1e9) > 150 ? T : T.filter(c => c.q.r.n < 5)).slice(0, 12);
  /** Rien devant sur quinze mètres, et la route ne s'arrête pas là. */
  const devant = p => {
    const r = p.r,
      sens = Math.cos(surAxe(r, p.s).cap - p.cap) > 0 ? 1 : -1,
      fin = r.cum[r.cum.length - 1];
    for (const m of [5, 10, 15]) {
      const s = p.s + sens * m;
      if (s < 0 || s > fin) {
        const b = surAxe(r, s < 0 ? 0 : fin);
        return m > 10 || !!monde.routeEn(b.x + Math.cos(p.cap) * 2, b.y + Math.sin(p.cap) * 2, b.z, 2, w => w !== r && w.n <= Math.max(4, r.n));
      }
      const q = surFile(surAxe(r, s), p.cap);
      if (!libre(q.x, q.y, q.cap)) return false;
    }
    return true;
  };
  /** Une impasse : la route s'arrête à moins de 45 m devant, sans suite. À éviter si l'autre sens est plus long : on finirait dans le champ aussitôt posé. */
  const impasse = p => {
    const r = p.r,
      sens = Math.cos(surAxe(r, p.s).cap - p.cap) > 0 ? 1 : -1,
      fin = r.cum[r.cum.length - 1];
    if (r.s || (sens > 0 ? fin - p.s : p.s) > Math.min(45, fin / 2)) return false;
    const b = surAxe(r, sens > 0 ? fin : 0);
    return !monde.routeEn(b.x + Math.cos(p.cap) * 2, b.y + Math.sin(p.cap) * 2, b.z, 2, w => w !== r && w.n <= Math.max(4, r.n));
  };
  let secours = null;
  for (const { q } of L) {
    const r = q.r,
      fin = r.cum[r.cum.length - 1],
      sens = r.s || (Math.cos(q.cap - e.cap) < 0 ? -1 : 1);
    let court = null;
    for (const m of [0, 5, -5, 10, -10, 16, -16, 24]) {
      const s = q.s + sens * (avance + m);
      if (s < 0 || s > fin) continue;
      const a = surAxe(r, s);
      for (const demi of r.s ? [0] : [0, Math.PI]) {
        const p = { ...surFile(a, a.cap + (sens < 0 ? Math.PI : 0) + demi), s };
        if (!libre(p.x, p.y, p.cap)) continue;
        if (!devant(p)) secours ||= p;
        else if (impasse(p)) court ||= p;
        else return p;
      }
    }
    if (court) return court;
  }
  return secours || (L.length ? { ...surFile(L[0].q, e.cap), s: L[0].q.s } : null);
}

/** Un peu plus loin sur la même route (véhicule trop grand pour la place, passage où l'on s'est coincé). */
export const plusLoin = (monde, e, libre, avance = 14) => routeVoisine(monde, e, { libre, avance }) || routeVoisine(monde, e, { libre });
