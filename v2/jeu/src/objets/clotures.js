// Clôtures des jardins : murs enduits, murets et grilles, grillages, haies, murs de pierre. Segments calculés par generateur/decor_jardins.py.
import { GRAIN, BANDES } from './matieres.js';

const ENDUITS = [
    [233, 220, 195],
    [222, 203, 176],
    [241, 233, 217],
    [218, 186, 150],
    [230, 211, 192],
    [208, 197, 178],
  ],
  TUILE = [176, 96, 66],
  GALET = [189, 174, 148],
  VERTS = [
    [74, 98, 48],
    [62, 86, 44],
    [88, 108, 58],
    [70, 92, 40],
  ];
const hasard = (x, y) => {
  const s = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
  return s - Math.floor(s);
};

/** Range les segments d'un bloc par tuile. */
export function rangeClotures(b, T) {
  const C = b.meta.decor && b.meta.decor.clot;
  if (!C) return;
  const p = b.tab(C.p),
    g = b.tab(C.g);
  for (let i = 0; i < p.length; i += 4) {
    const x0 = p[i] / 30 - 20,
      y0 = p[i + 1] / 30 - 20,
      x1 = p[i + 2] / 30 - 20,
      y1 = p[i + 3] / 30 - 20;
    T.ranger(b, 'clot', (x0 + x1) / 2, (y0 + y1) / 2, [x0, y0, x1, y1, g[i], g[i + 1] / 20, g[i + 2]]);
  }
}

export function* clotures(t, sol) {
  const fin = t.niveau >= 2;
  let n = 0;
  for (const [x0, y0, x1, y1, genre, h, teinte] of t.elements('clot')) {
    const L = Math.hypot(x1 - x0, y1 - y0);
    if (L < 0.2) continue;
    const z0 = sol(t.b.x0 + x0, t.b.y0 + y0),
      z1 = sol(t.b.x0 + x1, t.b.y0 + y1),
      s = { x0: x0 - t.u0, y0: y0 - t.v0, x1: x1 - t.u0, y1: y1 - t.v0, z0, z1, L, ux: (x1 - x0) / L, uy: (y1 - y0) / L };
    const enduit = ENDUITS[teinte % ENDUITS.length];
    if (genre === 0) mur(t.meubles, s, h, 0.2, enduit, 'beton', teinte % 3 ? [205, 196, 180] : TUILE);
    else if (genre === 1) {
      mur(t.meubles, s, 0.7, 0.2, enduit, 'beton', [214, 206, 190]);
      bande(t.clotures, s, 0.68, h, 'barreaux', 1.0);
    } else if (genre === 2) {
      bande(t.clotures, s, 0, h, 'grillage', 2.0);
      piquets(t.meubles, s, h, fin ? 4 : 3);
    } else if (genre === 3) haie(t.meubles, s, 0, h, 0.85, VERTS[Math.floor(hasard(x0, y0) * 1.99 + teinte) % 4], fin);
    else if (genre === 4) mur(t.meubles, s, h, 0.42, GALET, 'pierre', [176, 164, 142], hasard);
    else if (genre === 5) mur(t.meubles, s, h, 0.05, [150, 108, 66], 'bois', [128, 90, 54]);
    else {
      mur(t.meubles, s, 0.6, 0.2, enduit, 'beton', [214, 206, 190]);
      haie(t.meubles, s, 0.3, h, 0.7, VERTS[teinte % 4], fin);
    }
    if (++n % 60 === 0) yield;
  }
}

/** Mur droit de hauteur h, couronné d'une rangée de tuiles ou d'une dalle, fondé 30 cm sous le sol. */
function mur(T, s, h, ep, col, grain, tete, bosse) {
  const nx = -s.uy,
    ny = s.ux,
    d = 0.06,
    ax = s.x0 - s.ux * d,
    ay = s.y0 - s.uy * d,
    bx = s.x1 + s.ux * d,
    by = s.y1 + s.uy * d,
    C = [...col, 0],
    M = [235, 0, 0, GRAIN[grain]],
    H0 = h + (bosse ? bosse(s.x0, s.y0) * 0.22 - 0.1 : 0),
    H1 = h + (bosse ? bosse(s.x1, s.y1) * 0.22 - 0.1 : 0),
    P = (x, y, e, z) => [x + nx * e, y + ny * e, z];
  for (const k of [1, -1]) {
    const e = (ep / 2) * k,
      a = P(ax, ay, e, s.z0 - 0.3),
      b = P(bx, by, e, s.z1 - 0.3),
      c = P(bx, by, e, s.z1 + H1),
      q = P(ax, ay, e, s.z0 + H0),
      n = [nx * k, ny * k, 0];
    k > 0 ? T.quad(b, a, q, c, n, 0, C, M) : T.quad(a, b, c, q, n, 0, C, M);
  }
  const E = ep / 2 + (bosse ? 0 : 0.045),
    t = bosse ? 0.04 : 0.07,
    K = [...tete, 0],
    f = 0.42,
    za = s.z0 + H0,
    zb = s.z1 + H1; // couronnement en dos d'âne
  for (const k of [1, -1]) {
    const a = P(ax, ay, E * k, za - 0.02),
      b = P(bx, by, E * k, zb - 0.02),
      c = P(bx, by, 0, zb + t),
      q = P(ax, ay, 0, za + t),
      n = [nx * k * f, ny * k * f, 0.9];
    k > 0 ? T.quad(b, a, q, c, n, 0, K, M) : T.quad(a, b, c, q, n, 0, K, M);
    if (!bosse) {
      const g = P(ax, ay, (ep / 2) * k, za - 0.02),
        o = P(bx, by, (ep / 2) * k, zb - 0.02);
      k > 0 ? T.quad(g, o, b, a, [0, 0, -1], 0, K, M) : T.quad(o, g, a, b, [0, 0, -1], 0, K, M);
    }
  }
  for (const [x, y, z, H, k] of [
    [ax, ay, s.z0, H0, -1],
    [bx, by, s.z1, H1, 1],
  ]) {
    const a = P(x, y, -ep / 2, z - 0.3),
      b = P(x, y, ep / 2, z - 0.3),
      c = P(x, y, ep / 2, z + H),
      q = P(x, y, -ep / 2, z + H),
      n = [s.ux * k, s.uy * k, 0];
    k > 0 ? T.quad(a, b, c, q, n, 0, C, M) : T.quad(b, a, q, c, n, 0, C, M);
  }
}
/** Portail simplifié des tablettes : une grille dessinée entre les deux piliers. */
export function vantail(t, x, y, z, cap) {
  const dx = -Math.sin(cap) * 1.58,
    dy = Math.cos(cap) * 1.58;
  bande(
    t.clotures,
    { x0: x - dx, y0: y - dy, x1: x + dx, y1: y + dy, z0: z, z1: z, L: 3.16, ux: -Math.sin(cap), uy: Math.cos(cap) },
    0.12,
    1.55,
    'barreaux',
    1.0,
  );
}
/** Bande ajourée (grille, grillage) du sol + bas jusqu'à h. */
function bande(T, s, bas, h, nom, pas) {
  const [v0, v1] = BANDES[nom],
    u = Math.max(1, Math.round(s.L / pas)),
    n = [-s.uy, s.ux, 0];
  T.quad([s.x0, s.y0, s.z0 + bas], [s.x1, s.y1, s.z1 + bas], [s.x1, s.y1, s.z1 + h], [s.x0, s.y0, s.z0 + h], n, [0, 1 - v1, u, 1 - v0]);
}
/** Piquets du grillage : prismes à `m` faces. */
function piquets(T, s, h, m) {
  const n = Math.max(1, Math.round(s.L / 2.5)),
    C = [58, 92, 70, 0],
    M = [120, 60, 0, 0],
    e = 0.024;
  for (let i = 0; i <= n; i++) {
    const t = i / n,
      x = s.x0 + (s.x1 - s.x0) * t,
      y = s.y0 + (s.y1 - s.y0) * t,
      z = s.z0 + (s.z1 - s.z0) * t;
    for (let k = 0; k < m; k++) {
      const a = (k * 2 * Math.PI) / m,
        c = Math.cos(a),
        q = Math.sin(a),
        r = e * Math.tan(Math.PI / m),
        p = (u, w) => [x + c * e - q * r * u, y + q * e + c * r * u, z + w];
      T.quad(p(-1, -0.1), p(1, -0.1), p(1, h + 0.05), p(-1, h + 0.05), [c, q, 0], 0, C, M);
    }
  }
}

/** Haie taillée : profil arrondi, surface irrégulière, vert qui varie. */
const PROFIL_FIN = [
  [-0.5, 0],
  [-0.52, 0.45],
  [-0.44, 0.86],
  [-0.2, 1.0],
  [0.2, 1.0],
  [0.44, 0.86],
  [0.52, 0.45],
  [0.5, 0],
];
const PROFIL_SIMPLE = [
  [-0.5, 0],
  [-0.5, 0.72],
  [-0.26, 1.0],
  [0.26, 1.0],
  [0.5, 0.72],
  [0.5, 0],
];
function haie(T, s, bas, h, large, col, fin) {
  const PROFIL = fin ? PROFIL_FIN : PROFIL_SIMPLE,
    n = Math.max(1, Math.round(s.L / (fin ? 1.2 : 2.4))),
    m = PROFIL.length,
    k = T.sommets,
    p = T.pos.place((n + 1) * m * 3),
    q = T.nor.place((n + 1) * m * 4),
    c = T.col.place((n + 1) * m * 4),
    r = T.mat.place((n + 1) * m * 4),
    P = T.pos.a,
    N = T.nor.a,
    C = T.col.a,
    M = T.mat.a,
    nx = -s.uy,
    ny = s.ux;
  let v = 0;
  for (let i = 0; i <= n; i++) {
    const t = i / n,
      x = s.x0 + (s.x1 - s.x0) * t,
      y = s.y0 + (s.y1 - s.y0) * t,
      z = s.z0 + (s.z1 - s.z0) * t;
    for (let j = 0; j < m; j++, v++) {
      const [a, b] = PROFIL[j],
        w = hasard(x * 3.1 + j, y * 2.7 - j) - 0.5,
        e = a * large * (1 + w * 0.3),
        H = bas + (h - bas) * b * (1 + w * 0.12) - (b ? 0 : 0.1),
        g = 0.82 + 0.36 * hasard(x + j * 7, y - j * 3) + b * 0.12;
      P[p + v * 3] = x + nx * e + s.ux * w * 0.25;
      P[p + v * 3 + 1] = z + H;
      P[p + v * 3 + 2] = -(y + ny * e + s.uy * w * 0.25);
      const l = Math.hypot(a, b * 0.9),
        f = b > 0.95 ? 0.35 : 1,
        na = (a / l) * f,
        nb = b > 0.8 ? 0.85 : 0.12;
      N[q + v * 4] = nx * na * 120;
      N[q + v * 4 + 1] = nb * 120;
      N[q + v * 4 + 2] = -ny * na * 120;
      C[c + v * 4] = Math.min(255, col[0] * g);
      C[c + v * 4 + 1] = Math.min(255, col[1] * g);
      C[c + v * 4 + 2] = Math.min(255, col[2] * g);
      M[r + v * 4] = 240;
      M[r + v * 4 + 3] = GRAIN.feuilles;
    }
  }
  const f = T.idx.place(n * (m - 1) * 6 + 2 * (m - 2) * 3),
    I = T.idx.a;
  let o = f;
  for (let i = 0; i < n; i++)
    for (let j = 0; j < m - 1; j++) {
      const a = k + i * m + j,
        b = a + m;
      I[o++] = a;
      I[o++] = a + 1;
      I[o++] = b;
      I[o++] = b;
      I[o++] = a + 1;
      I[o++] = b + 1;
    }
  for (let j = 1; j < m - 1; j++) {
    I[o++] = k;
    I[o++] = k + j + 1;
    I[o++] = k + j;
    const e = k + n * m;
    I[o++] = e;
    I[o++] = e + j;
    I[o++] = e + j + 1;
  }
}
