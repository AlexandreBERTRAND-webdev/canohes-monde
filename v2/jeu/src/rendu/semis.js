// Domaine Nature : ce qui se sème autour du joueur, cellule par cellule : rangs de vigne, gazon fin, herbes hautes, buissons, rochers.
// Chaque fonction reçoit (J, cellule, côté, tirage au hasard, G) et remplit cellule.t : 8 nombres par plante (x, altitude, -y, cap, hauteur, largeur, teinte, ligne du modèle).
import { phaseRang, teinteSol } from './terrain.js';

const pose = (G, T, x, y, z, cap, h, l, t, ligne) => T.push(x - G.ancre.x, z, -(y - G.ancre.y), cap, h, l, t, ligne);
/** Herbe : le cap (au hasard) et la pente du sol dans un seul nombre, 256 valeurs chacun. La touffe se couche sur le talus au lieu d'y laisser un pied coupé net. */
const capPente = (m, x, y, a) => {
  const o = d => Math.max(0, Math.min(255, Math.round(128 + d * 64)));
  return ((a * 256) | 0) + 256 * o((m.solEn(x + 0.6, y) - m.solEn(x - 0.6, y)) / 1.2) + 65536 * o((m.solEn(x, y - 0.6) - m.solEn(x, y + 0.6)) / 1.2);
};
const choix = (L, a) => L[Math.min(L.length - 1, (a * L.length) | 0)];
const rvb = c => c.reduce((s, v, k) => s + Math.max(0, Math.min(255, Math.round(v * 127.5))) * 256 ** k, 0);

/** Rangs de vigne tous les 2,5 m dans le sens de la parcelle, calés sur la même trame que les rayures du sol. */
const vigne = (pas, sorte) => (J, c, T, al, G) => {
  const m = J.monde,
    vus = new Set(),
    b0 = m.blocEn(c.x0 + T / 2, c.y0 + T / 2);
  if (!b0 || !b0.sens) return;
  const angle = (x, y) => {
    const b = m.blocEn(x, y);
    if (!b || !b.sens) return 0;
    const n = b.meta.sens.n;
    return b.sens[Math.min(n - 1, ((2000 - (y - b.y0)) / 4) | 0) * n + Math.min(n - 1, ((x - b.x0) / 4) | 0)];
  };
  for (let i = 1; i < T; i += 4)
    for (let j = 1; j < T; j += 4)
      if (m.natureEn(c.x0 + i, c.y0 + j) === 3) {
        const a = angle(c.x0 + i, c.y0 + j);
        if (a) vus.add(a);
      }
  const lignes = G.petits[sorte].lignes;
  for (const s of vus) {
    const a = ((s - 1) * Math.PI) / 180,
      ux = Math.cos(a),
      uy = Math.sin(a),
      cx = c.x0 + T / 2,
      cy = c.y0 + T / 2,
      R = T * 0.71,
      phase = phaseRang(cx, cy, a),
      k0 = -Math.ceil(R / 2.5),
      s0 = (cx * ux + cy * uy) / pas,
      d0 = Math.ceil(s0) - s0;
    for (let k = k0; k <= -k0; k++) {
      const u = (k - phase) * 2.5;
      for (let q = -Math.ceil(R / pas); q <= R / pas; q++) {
        const v = (q + d0) * pas,
          x = cx - uy * u + ux * v,
          y = cy + ux * u + uy * v;
        if (x < c.x0 || y < c.y0 || x >= c.x0 + T || y >= c.y0 + T || m.natureEn(x, y) !== 3 || angle(x, y) !== s || al() < 0.03) continue;
        const pente = Math.atan2(m.solEn(x + ux, y + uy) - m.solEn(x - ux, y - uy), 2),
          t = al();
        // la partie décimale de la ligne porte l'épaisseur du rang (en huitièmes)
        pose(G, c.t, x, y, m.solEn(x, y) - 0.04 - Math.abs(pente) * 0.1, a + (al() < 0.5 ? Math.PI : 0), 1.4 + al() * 0.35, pas * 1.12, 104 + ((t * 5) | 0) * 16 + ((t * 53) % 6 | 0), choix(lignes, al()) + 1.45 / 8);
      }
    }
  }
};

/** Herbe par nature de sol : [couverture du gazon 0..1, part de vert, hauteur en m, touffes hautes par m2, hauteur mini, maxi]. */
const HERBES = {
  0: [0.8, 0.3, 0.15, 0.22, 0.22, 0.48],
  1: [0.65, 0.35, 0.18, 0.34, 0.25, 0.62],
  2: [0.08, 0.5, 0.1, 0.03, 0.2, 0.4],
  3: [0.12, 0.6, 0.1, 0.03, 0.15, 0.3],
  4: [0.75, 0.6, 0.14, 0.14, 0.2, 0.42],
  5: [0.25, 0.75, 0.14, 0.1, 0.25, 0.5],
  6: [0.18, 0.6, 0.12, 0.07, 0.22, 0.45],
  7: [0.06, 0.4, 0.1, 0.03, 0.18, 0.36],
  8: [0, 0.2, 0.1, 0.012, 0.35, 0.75],
  11: [0.85, 0.6, 0.11, 0.12, 0.14, 0.3],
  12: [1, 0.85, 0.15, 0.3, 0.24, 0.5],
  13: [0.02, 0.8, 0.12, 0.03, 0.35, 0.8],
  14: [0.9, 1, 0.05, 0, 0, 0],
  15: [0.95, 0.92, 0.1, 0.05, 0.14, 0.26],
  16: [0.1, 0.4, 0.1, 0.05, 0.18, 0.4],
};
/** Marge libre au bord d'une chaussée à l'endroit (x, y) : distance au bord, ou null loin de toute route. */
const bordRoute = (m, x, y) => {
  const r = m.routeEn(x, y, undefined, 5);
  return r && r.r.niv >= 0 ? { e: r.d - r.r.l / 2, z: r.r.niv ? NaN : r.z, urb: r.r.urb, chemin: r.r.n === 5 } : null;
};
/** Altitude du pied d'une touffe : l'accotement (routes_maille.py) passe un peu au-dessus du terrain, l'herbe pousse dessus et non dessous. */
const pied = (m, x, y, r) => {
  const sol = m.solEn(x, y);
  if (!r || !(r.e < 1.9)) return sol;
  const d = Math.max(0, Math.min(1, r.e / 1.3)),
    z = Math.max(Math.min(sol, r.z - 0.03 - 0.1 * d), r.z - 0.12 - 0.16 * d);
  return z > sol && z - sol < 0.4 ? z : sol;
};
/** Teinte d'une plante pour que sa couleur moyenne rejoigne celle du sol sous elle. */
function accorde(G, sol, tuile, part, clair) {
  const m = G.moyennes[tuile],
    propre = [0.105, 0.125, 0.05],
    l = (sol[0] * 0.3 + sol[1] * 0.59 + sol[2] * 0.11) / 0.12;
  return rvb([0, 1, 2].map(k => ((sol[k] * part + propre[k] * l * (1 - part)) * clair) / Math.max(0.01, m[k])));
}

/** Gazon fin, serré, seulement autour de la voiture : il cache la texture du sol au pied du regard. */
function gazon(J, c, T, al, G) {
  const m = J.monde,
    n = Math.round(T * T * (G.niveau > 1 ? 6.5 : 3.6)),
    vert = G.petits.gazon.lignes,
    sec = G.petits.gazonSec.lignes;
  const b = m.blocEn(c.x0 + T / 2, c.y0 + T / 2);
  for (let k = 0; k < n; k++) {
    const x = c.x0 + al() * T,
      y = c.y0 + al() * T,
      d = al(),
      v = al(),
      t = al(),
      nat = m.natureEn(x + (al() - 0.5) * 1.6, y + (al() - 0.5) * 1.6),
      w = HERBES[nat];
    if (!w || d > w[0]) continue;
    const r = bordRoute(m, x, y);
    if ((r && r.e < (r.urb ? 0.35 : 0.2) + 0.5 * v) || m.obstacleEn(x, y)) continue;
    const sol = teinteSol(b, x, y, nat),
      h = w[2] * (0.65 + 0.7 * t) * (r && !r.urb && r.e < 2.5 ? 1.25 : 1),
      estVert = v < w[1];
    pose(G, c.t, x, y, pied(m, x, y, r) - 0.02, capPente(m, x, y, (t * 7) % 1), h, 0.34 + 1.3 * h + 0.2 * al(), accorde(G, sol, estVert ? 22 : 24, 0.72, 0.95 + 0.35 * al()), choix(estVert ? vert : sec, al()));
  }
}
/** Touffes hautes, épis et fleurs, plus denses par plaques et sur les bas-côtés de campagne. */
function herbe(J, c, T, al, G) {
  const m = J.monde,
    n = Math.round(T * T * 0.8),
    b = m.blocEn(c.x0 + T / 2, c.y0 + T / 2);
  for (let k = 0; k < n; k++) {
    const x = c.x0 + al() * T,
      y = c.y0 + al() * T,
      d = al() * 0.8,
      v = al(),
      t = al(),
      nat = m.natureEn(x, y),
      w = HERBES[nat];
    if (!w || (nat === 8 && m.solEn(x, y) < 0.5)) continue; // pas de touffes sur le sable sous la mer
    const plaque = 0.5 + 0.5 * Math.sin(x * 0.19 + 2 * Math.sin(y * 0.11)) * Math.sin(y * 0.23 + 1.7 * Math.sin(x * 0.13));
    let dens = w[3] * (0.25 + 1.6 * plaque * plaque),
      h = w[4] + (w[5] - w[4]) * t;
    const r = bordRoute(m, x, y);
    if (r) {
      if (r.e < 0.6 || r.chemin && r.e < 0.9) continue;
      if (!r.urb && r.e < 3.5) {
        dens = Math.max(dens, 0.16) * 1.7;
        h *= 1.2;
      }
    }
    if (d > dens || m.obstacleEn(x, y)) continue;
    const vert = v < w[1],
      sol = teinteSol(b, x, y, nat);
    pose(G, c.t, x, y, pied(m, x, y, r) - 0.03, capPente(m, x, y, (t * 7) % 1), h, h * (0.9 + 0.7 * al()), accorde(G, sol, vert ? 21 : 23, 0.5, 0.95 + 0.4 * al()), choix(G.petits[vert ? 'verte' : 'epis'].lignes, al()));
  }
}

/** Plaine : sous 150 m et presque plate. La garrigue y est une friche ou un pré sec, sans rochers ; sur les versants des Corbières, des Aspres ou de la côte, elle est vraiment rocheuse. */
const FRICHE = new Set([0, 1, 5, 6]);
function plaine(m, x, y, z) {
  const b = m.blocEn(x, y),
    d = 20; // sur 40 m : une butte de terre ou un fossé dans un champ ne fait pas un versant
  if (z > 150 || !b) return false;
  const X = Math.max(b.x0 + d, Math.min(b.x0 + 1999 - d, x)), // sans sortir du bloc : le voisin n'est peut-être pas encore là
    Y = Math.max(b.y0 + d, Math.min(b.y0 + 1999 - d, y));
  return Math.hypot(m.solEn(X + d, Y) - m.solEn(X - d, Y), m.solEn(X, Y + d) - m.solEn(X, Y - d)) < 0.1 * 2 * d;
}
/** Garrigue : [buissons, genêts, rochers par are] par nature de sol. */
const BROUSSE = { 0: [0.25, 0.03, 0.04], 1: [3.4, 0.35, 0.5], 5: [0.6, 0, 0.25], 6: [0.4, 0, 0.35], 7: [0.2, 0.02, 1.9], 11: [0.4, 0.05, 0.6], 13: [0, 0, 2.6] };
const brousse = rochers => (J, c, T, al, G) => {
  const m = J.monde,
    are = (T * T) / 100;
  for (const n of rochers ? [2] : [0, 1])
    for (let q = 0; q < are * 3.6; q++) {
      const x = c.x0 + al() * T,
        y = c.y0 + al() * T,
        p = al(),
        s = al(),
        a = al() * 6.28,
        nat = m.natureEn(x, y),
        w = BROUSSE[nat];
      if (!w || p * 3.6 > w[n]) continue;
      const r = m.routeEn(x, y, undefined, 5);
      if ((r && r.d - r.r.l / 2 < 2.2) || m.obstacleEn(x, y)) continue;
      const z = m.solEn(x, y);
      if (n === 2) {
        if (FRICHE.has(nat) && plaine(m, x, y, z)) {
          al(), al(); // les deux tirages de la pose : les autres rochers de la cellule ne bougent pas
          continue;
        }
        const h = nat === 13 ? 0.15 + 0.35 * s * s : 0.2 + 1.0 * s * s * s;
        pose(G, c.t, x, y, z - h * 0.22, a, h, h * (1.3 + al()), 130 + ((s * 5) | 0) * 16 + 4, choix(G.petits.rocher.lignes, al()));
      } else {
        const h = 0.4 + 0.8 * s * s;
        pose(G, c.t, x, y, z - 0.06, a, h, h * (1.25 + 0.6 * al()), 84 + ((al() * 7) | 0) * 16 + ((s * 9) | 0), choix(G.petits[n ? 'genet' : 'buisson'].lignes, al()));
      }
    }
};

export const SEMIS = { vigne: vigne(1.25, 'vigne'), rang: vigne(4, 'rang'), gazon, herbe, brousse: brousse(false), rocher: brousse(true) };
