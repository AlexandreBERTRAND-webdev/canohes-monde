// Terrains de sport et pistes : revêtement, lignes réglementaires, buts, paniers et filets. Données : b.meta.decor.terrains = [genre, x, y, cap, longueur, largeur, emprise L, emprise l].
import { GRAIN, BANDES } from './matieres.js';
import { forme, boite, latte, tube, fil, tore } from './formes.js';

const BLANC = [240, 240, 236, 0],
  MB = [200, 0, 0, 0],
  PI = Math.PI,
  F = {};
const but = (l, h, p) => () =>
  forme([
    ...[-l / 2, l / 2].map(z => [tube(0.055, 0.055, h, 10), { z, col: 0xf6f6f2, r: 0.35 }]),
    [tube(0.055, 0.055, l, 10), { y: h, z: -l / 2, rx: PI / 2, col: 0xf6f6f2, r: 0.35 }],
    ...[-l / 2, l / 2].map(z => [
      fil(
        [
          [0, h, z],
          [-p * 0.45, h * 0.98, z],
          [-p, 0.02, z],
        ],
        0.02,
        10,
        6,
      ),
      { col: 0xc9cdcf, m: 0.4 },
    ]),
  ]);
const FAB = {
  but_foot: but(7.32, 2.44, 1.8),
  but_hand: but(3, 2, 1),
  but_rugby: () =>
    forme([
      ...[-2.8, 2.8].map(z => [tube(0.07, 0.055, 11, 10), { z, col: 0xf6f6f2, r: 0.35 }]),
      [tube(0.05, 0.05, 5.6, 10), { y: 3, z: -2.8, rx: PI / 2, col: 0xf6f6f2, r: 0.35 }],
      ...[-2.8, 2.8].map(z => [boite(0.42, 1.9, 0.42, 0.12), { y: 0.95, z, col: 0x2456a5, r: 0.7 }]),
    ]),
  panier: () =>
    forme([
      [tube(0.08, 0.08, 3.3, 12), { x: -1.2, col: 0x2b3a44, m: 0.4 }],
      [
        fil(
          [
            [-1.2, 3.2, 0],
            [-0.7, 3.45, 0],
            [-0.05, 3.4, 0],
          ],
          0.05,
          8,
          8,
        ),
        { col: 0x2b3a44, m: 0.4 },
      ],
      [boite(0.04, 1.05, 1.8, 0.02), { y: 3.4, col: 0xf1f3f3, r: 0.2 }],
      [latte(0.01, 0.45, 0.59), { x: 0.024, y: 3.2, col: 0xc8332a }],
      [latte(0.012, 0.37, 0.5), { x: 0.025, y: 3.2, col: 0xf1f3f3 }],
      [tore(0.225, 0.012, 18), { x: 0.3, y: 3.05, rx: PI / 2, col: 0xe2621b, m: 0.3 }],
    ]),
  poteau_filet: () => forme([[tube(0.045, 0.045, 1.07, 10), { col: 0x2f4f3f, m: 0.4 }]]),
  poteau_volley: () => forme([[tube(0.05, 0.05, 2.45, 10), { col: 0x2f4f3f, m: 0.4 }]]),
};
const f = n => F[n] || (F[n] = FAB[n]());

/** Repère d'un terrain : (u, v) en mètres depuis le centre vers le repère du bloc, à la hauteur du sol + e. */
function repere(b, sol, [, x, y, cap]) {
  const c = Math.cos(cap),
    s = Math.sin(cap);
  return (u, v, e = 0.05) => {
    const X = x + u * c - v * s,
      Y = y + u * s + v * c;
    return [X, Y, sol(b.x0 + X, b.y0 + Y) + e];
  };
}
function ruban(T, P, a, b, larg, col = BLANC, e = 0.055, pas = 7) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]),
    n = Math.max(1, Math.ceil(L / pas)),
    du = (((b[0] - a[0]) / L) * larg) / 2,
    dv = (((b[1] - a[1]) / L) * larg) / 2;
  for (let i = 0; i < n; i++) {
    const p = k => [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n],
      q = p(i),
      r = p(i + 1);
    T.quad(P(q[0] + dv, q[1] - du, e), P(r[0] + dv, r[1] - du, e), P(r[0] - dv, r[1] + du, e), P(q[0] - dv, q[1] + du, e), [0, 0, 1], 0, col, MB);
  }
}
const cadre = (T, P, l, h, w, cu = 0, cv = 0) => {
  const A = [
    [-l / 2, -h / 2],
    [l / 2, -h / 2],
    [l / 2, h / 2],
    [-l / 2, h / 2],
  ].map(([a, b]) => [a + cu, b + cv]);
  A.forEach((a, i) => ruban(T, P, a, A[(i + 1) % 4], w));
};
const arc = (T, P, cu, cv, r, a0, a1, w, n = 24) => {
  for (let i = 0; i < n; i++) {
    const p = k => [cu + r * Math.cos(a0 + ((a1 - a0) * k) / n), cv + r * Math.sin(a0 + ((a1 - a0) * k) / n)];
    ruban(T, P, p(i), p(i + 1), w);
  }
};
function dalle(T, P, l, h, col, e, grain = 'beton') {
  const n = Math.max(1, Math.round(l / 5)),
    m = Math.max(1, Math.round(h / 5)),
    M = [225, 0, 0, GRAIN[grain]];
  for (let i = 0; i < n; i++)
    for (let j = 0; j < m; j++) {
      const p = (a, b) => P((a / n - 0.5) * l, (b / m - 0.5) * h, e);
      T.quad(p(i, j), p(i + 1, j), p(i + 1, j + 1), p(i, j + 1), [0, 0, 1], 0, [...col, 0], M);
    }
}

/** Lignes et revêtements : maillage du bloc entier (visibles de loin et d'avion). */
export function traces(b, T, sol) {
  for (const t of (b.meta.decor && b.meta.decor.terrains) || []) {
    const [k, , , , L, l, eL, el] = t,
      P = repere(b, sol, t),
      g = Math.abs(Math.round(t[1] * 7 + t[2])) % 3;
    if (k === 'foot') {
      cadre(T, P, L, l, 0.12);
      ruban(T, P, [0, -l / 2], [0, l / 2], 0.12);
      const e = Math.min(1, l / 64);
      arc(T, P, 0, 0, 9.15 * e, 0, 2 * PI, 0.12, 32);
      for (const s of [-1, 1]) {
        cadre(T, P, 16.5 * e, 40.3 * e, 0.12, s * (L / 2 - 8.25 * e));
        cadre(T, P, 5.5 * e, 18.3 * e, 0.12, s * (L / 2 - 2.75 * e));
        const a = Math.acos(5.5 / 9.15);
        arc(T, P, s * (L / 2 - 11 * e), 0, 9.15 * e, s > 0 ? PI - a : -a, s > 0 ? PI + a : a, 0.12, 10);
      }
    } else if (k === 'rugby') {
      cadre(T, P, L, l, 0.12);
      for (const u of [0, -0.5, 0.5]) ruban(T, P, [u * L * 0.44 * 2 * 0.5, -l / 2], [u * L * 0.44 * 2 * 0.5, l / 2], 0.12);
      for (const s of [-1, 1]) {
        ruban(T, P, [s * (L / 2 - 8), -l / 2], [s * (L / 2 - 8), l / 2], 0.14);
        for (let v = -l / 2 + 5; v < l / 2; v += 10) ruban(T, P, [s * 10, v], [s * 10, v + 5], 0.1);
      }
    } else if (k === 'tennis' || k === 'padel') {
      dalle(T, P, Math.min(eL - 0.5, 36), Math.min(el - 0.4, 18), g === 0 ? [180, 92, 62] : g === 1 ? [72, 118, 92] : [78, 112, 150], 0.03);
      cadre(T, P, L, l, 0.06);
      if (k === 'tennis') {
        const w = (l * 8.23) / 10.97;
        for (const s of [-1, 1]) {
          ruban(T, P, [-L / 2, (s * w) / 2], [L / 2, (s * w) / 2], 0.06);
          ruban(T, P, [s * L * 0.2694, -w / 2], [s * L * 0.2694, w / 2], 0.06);
        }
        ruban(T, P, [-L * 0.2694, 0], [L * 0.2694, 0], 0.06);
      }
    } else if (k === 'athle') piste(T, P, L, l);
    else if (k === 'piste') avions(T, P, L, l, t[3]);
    else {
      const C = {
        basket: [
          [70, 104, 138],
          [150, 82, 62],
          [84, 118, 96],
        ],
        hand: [
          [92, 118, 104],
          [92, 118, 104],
          [92, 118, 104],
        ],
        volley: [
          [214, 192, 150],
          [214, 192, 150],
          [214, 192, 150],
        ],
        city: [
          [84, 128, 86],
          [96, 116, 128],
          [84, 128, 86],
        ],
      }[k][g];
      dalle(T, P, L + 2, l + 1.6, C, 0.03);
      cadre(T, P, L, l, 0.06);
      ruban(T, P, [0, -l / 2], [0, l / 2], 0.06);
      if (k !== 'volley')
        for (const s of [-1, 1]) {
          if (k === 'hand') arc(T, P, (s * L) / 2, 0, (6 * L) / 40, s > 0 ? PI / 2 : -PI / 2, s > 0 ? 1.5 * PI : PI / 2, 0.06, 16);
          else {
            cadre(T, P, (5.8 * L) / 28, (4.9 * l) / 15, 0.06, s * (L / 2 - (2.9 * L) / 28));
            arc(T, P, s * (L / 2 - 1.575), 0, (6.75 * l) / 15, s > 0 ? PI - 1.4 : -1.4, s > 0 ? PI + 1.4 : 1.4, 0.06, 18);
          }
          arc(T, P, 0, 0, (1.8 * l) / 15, 0, 2 * PI, 0.06, 18);
        }
    }
  }
}
/** Anneau d'athlétisme : six ou huit couloirs de 1,22 m. */
function piste(T, P, L, l) {
  const n = l > 88 ? 8 : 6,
    w = 1.22,
    R = l / 2 - 1,
    D = Math.max(10, L - l),
    pts = r => {
      const Q = [];
      for (let i = 0; i <= 10; i++) Q.push([-D / 2 + (D * i) / 10, -r]);
      for (let i = 1; i <= 20; i++) {
        const a = -PI / 2 + (PI * i) / 20;
        Q.push([D / 2 + r * Math.cos(a), r * Math.sin(a)]);
      }
      for (let i = 1; i <= 10; i++) Q.push([D / 2 - (D * i) / 10, r]);
      for (let i = 1; i < 20; i++) {
        const a = PI / 2 + (PI * i) / 20;
        Q.push([-D / 2 + r * Math.cos(a), r * Math.sin(a)]);
      }
      return Q;
    };
  const A = pts(R),
    B = pts(R - n * w),
    M = [225, 0, 0, GRAIN.beton];
  for (let i = 0; i < A.length; i++) {
    const j = (i + 1) % A.length;
    T.quad(P(...A[i], 0.04), P(...A[j], 0.04), P(...B[j], 0.04), P(...B[i], 0.04), [0, 0, 1], 0, [178, 76, 52, 0], M);
  }
  for (let k = 0; k <= n; k++) {
    const Q = pts(R - k * w);
    for (let i = 0; i < Q.length; i++) ruban(T, P, Q[i], Q[(i + 1) % Q.length], 0.06, BLANC, 0.065, 12);
  }
  ruban(T, P, [D / 2, -R], [D / 2, -R + n * w], 0.1, BLANC, 0.07);
}
/** Marques d'une piste d'aérodrome : axe, seuils, numéros d'après le cap magnétique. */
const SEG = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgcde', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg' };
function avions(T, P, L, l, cap) {
  for (let u = -L / 2 + 90; u < L / 2 - 90; u += 50) ruban(T, P, [u, 0], [u + 30, 0], 0.6, BLANC, 0.07, 15);
  for (const s of [-1, 1]) {
    const n = Math.max(4, Math.min(12, Math.floor(l / 3.6)));
    for (let i = 0; i < n; i++) {
      const v = ((i - (n - 1) / 2) * (l - 4)) / n;
      if (Math.abs(v) > 0.6) ruban(T, P, [s * (L / 2 - 6), v], [s * (L / 2 - 36), v], 1.6, BLANC, 0.07, 15);
    }
    const q = (((90 - (cap * 180) / PI + (s > 0 ? 180 : 0)) % 360) + 360) % 360,
      num = String(Math.round(q / 10) || 36).padStart(2, '0'); // on lit le numéro en arrivant : cap d'atterrissage
    [...num].forEach((c, i) => {
      const H = 9,
        W = 3,
        o = (i - 0.5) * 5.2,
        p = (a, b) => [s * (L / 2 - 48 - (1 - b) * 0 - H / 2) - s * (b - 0.5) * H, (o + (a - 0.5) * W) * s * 1],
        S = {
          a: [
            [0, 1],
            [1, 1],
          ],
          b: [
            [1, 1],
            [1, 0.5],
          ],
          c: [
            [1, 0.5],
            [1, 0],
          ],
          d: [
            [0, 0],
            [1, 0],
          ],
          e: [
            [0, 0],
            [0, 0.5],
          ],
          f: [
            [0, 0.5],
            [0, 1],
          ],
          g: [
            [0, 0.5],
            [1, 0.5],
          ],
        };
      for (const k of SEG[c]) ruban(T, P, p(...S[k][0]), p(...S[k][1]), 0.9, BLANC, 0.07);
    });
  }
}

/** Équipements posés sur le terrain (dans la tuile, donc vus de près seulement). */
export function equipe(t, d, sol) {
  const [k, , , cap, L, l, eL, el] = d,
    P = repere(t.b, sol, d),
    pose = (n, u, v, a = 0) => {
      const p = P(u, v, 0);
      t.meubles.ajoute(f(n), p[0] - t.u0, p[1] - t.v0, p[2], cap + a);
    };
  const filet = (A, B, h0, h1, bande = 'filet', pas = 2) => {
    const a = P(...A, 0),
      b = P(...B, 0),
      n = Math.max(1, Math.round(Math.hypot(a[0] - b[0], a[1] - b[1]) / pas)),
      [v0, v1] = BANDES[bande],
      q = (p, h) => [p[0] - t.u0, p[1] - t.v0, p[2] + h];
    t.clotures.quad(q(a, h0), q(b, h0), q(b, h1), q(a, h1), [-Math.sin(cap), Math.cos(cap), 0], [0, 1 - v1, n, 1 - v0]);
  };
  const tour = (l0, h0, H) => {
    const C = [
      [-l0 / 2, -h0 / 2],
      [l0 / 2, -h0 / 2],
      [l0 / 2, h0 / 2],
      [-l0 / 2, h0 / 2],
    ];
    C.forEach((a, i) => {
      const b = C[(i + 1) % 4],
        n = Math.ceil(Math.hypot(a[0] - b[0], a[1] - b[1]) / 6);
      for (let j = 0; j < n; j++) {
        if (i === 0 && j === 0) continue;
        const p = m => [a[0] + ((b[0] - a[0]) * m) / n, a[1] + ((b[1] - a[1]) * m) / n];
        filet(p(j), p(j + 1), 0, H, 'grillage');
        const q = P(...p(j), 0);
        t.meubles.ajoute(f('poteau_filet'), q[0] - t.u0, q[1] - t.v0, q[2], 0, { e: [0.8, H / 1.07, 0.8] });
      }
    });
  };
  if (k === 'foot')
    for (const s of [-1, 1]) {
      pose('but_foot', (s * L) / 2, 0, s > 0 ? PI : 0);
      filet([s * (L / 2 + 1.8), -3.66], [s * (L / 2 + 1.8), 3.66], 0, 2.3);
    }
  if (k === 'rugby') for (const s of [-1, 1]) pose('but_rugby', s * (L / 2 - 8), 0);
  if (k === 'tennis') {
    for (const s of [-1, 1]) pose('poteau_filet', 0, s * (l / 2 + 0.9));
    filet([0, -l / 2 - 0.9], [0, l / 2 + 0.9], 0.02, 0.98, 'filet', 1.2);
    tour(Math.min(eL - 0.5, 36), Math.min(el - 0.4, 18), 3);
  }
  if (k === 'padel') {
    filet([0, -l / 2], [0, l / 2], 0.02, 0.9, 'filet', 1.2);
    tour(L, l, 3);
  }
  if (k === 'volley') {
    for (const s of [-1, 1]) pose('poteau_volley', 0, s * (l / 2 + 0.5));
    filet([0, -l / 2 - 0.5], [0, l / 2 + 0.5], 1.45, 2.43, 'filet', 1.2);
  }
  if (k === 'basket' || k === 'city') for (const s of [-1, 1]) pose('panier', s * (L / 2 - 1.2), 0, s > 0 ? PI : 0);
  if (k === 'hand' || k === 'city')
    for (const s of [-1, 1]) {
      pose('but_hand', (s * L) / 2, 0, s > 0 ? PI : 0);
      filet([s * (L / 2 + 1), -1.5], [s * (L / 2 + 1), 1.5], 0, 1.9);
    }
  if (k === 'city')
    for (const s of [-1, 1])
      for (let i = 0; i < 4; i++)
        filet([-L / 2 + (L * i) / 4, s * (l / 2 + 0.4)], [-L / 2 + (L * (i + 1)) / 4, s * (l / 2 + 0.4)], 0, 1.3, 'barriere', 2);
}
