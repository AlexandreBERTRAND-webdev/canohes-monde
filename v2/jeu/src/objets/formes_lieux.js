// Objets des lieux : jeux d'enfants, cimetières, lignes électriques, éoliennes, remontées mécaniques, bateaux, plage. Mêmes conventions que formes_rue.js.
import { forme, boite, latte, tube, tour, boule, tore, fil, profil, disque } from './formes.js';
import * as THREE from 'three';

const PI = Math.PI,
  ACIER = 0x9aa1a4,
  BLANC = 0xf4f3ee;
const metal = (col, o) => ({ col, r: 0.45, m: 0.5, ...o }),
  peint = (col, o) => ({ col, r: 0.5, m: 0.05, ...o }),
  bois = (col, o) => ({ col, r: 0.78, grain: 'bois', ...o }),
  pierre = (col, o) => ({ col, r: 0.85, grain: 'beton', ...o });

/** Barre droite entre deux points, section carrée (cornières des pylônes) ou ronde. */
function barre(a, b, r, rond) {
  const A = new THREE.Vector3(...a),
    B = new THREE.Vector3(...b),
    d = B.clone().sub(A),
    L = d.length(),
    g = rond ? new THREE.CylinderGeometry(r, r, L, 6, 1, true) : new THREE.BoxGeometry(r * 2, L, r * 2);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
  return g.translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2);
}

/** Coque de bateau : sections le long de X (avant en +X), lissées. */
function coque(L, l, h, tableau = 0.7) {
  const n = 14,
    m = 8,
    P = [],
    I = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n,
      x = (t - 0.5) * L,
      w = (l / 2) * Math.pow(Math.sin(Math.PI * Math.min(1, 0.5 + (t - 0.42) * 0.86)), 0.8) * (t < 0.42 ? tableau + ((1 - tableau) * t) / 0.42 : 1),
      q = h * (1 + 0.35 * Math.pow(Math.max(0, t - 0.4) / 0.6, 2)),
      fond = -0.35 * h * (1 - Math.pow(Math.max(0, t - 0.7) / 0.3, 2));
    for (let j = 0; j <= m; j++) {
      const a = (j / m - 0.5) * Math.PI,
        s = Math.sin(a),
        c = Math.cos(a);
      P.push(
        x + (t > 0.9 ? (q - fond) * 0.12 * (1 - c) : 0),
        fond + (q - fond) * (1 - Math.pow(c, 0.7)),
        Math.max(0.02, w) * Math.sign(s) * Math.pow(Math.abs(s), 0.55),
      );
    }
  }
  for (let i = 0; i < n; i++)
    for (let j = 0; j < m; j++) {
      const a = i * (m + 1) + j,
        b = a + m + 1;
      I.push(a, a + 1, b, b, a + 1, b + 1);
    }
  const c = P.length / 3;
  P.push(-L / 2, h * 0.2, 0);
  for (let j = 0; j < m; j++) I.push(c, j + 1, j);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setIndex(I);
  g.computeVertexNormals();
  return g;
}
const pont = (L, l, y, o) => [
  profil(
    [
      [-L * 0.49, -l * 0.36],
      [-L * 0.1, -l * 0.47],
      [L * 0.2, -l * 0.4],
      [L * 0.47, -0.05],
      [L * 0.47, 0.05],
      [L * 0.2, l * 0.4],
      [-L * 0.1, l * 0.47],
      [-L * 0.49, l * 0.36],
    ],
    0.06,
    0.01,
  ),
  { y, rx: PI / 2, ...o },
];

export const LIEUX = {
  // ── jeux ──
  toboggan: () =>
    forme([
      [
        profil(
          [
            [0, 1.55],
            [0.35, 1.5],
            [1.9, 0.42],
            [2.5, 0.3],
            [2.5, 0.24],
            [1.88, 0.34],
            [0.33, 1.42],
            [0, 1.47],
          ],
          0.5,
          0.01,
        ),
        { x: 0.1, col: 0xf2b21b, r: 0.3 },
      ],
      ...[-0.27, 0.27].map(z => [
        profil(
          [
            [0, 1.75],
            [0.35, 1.68],
            [1.9, 0.6],
            [2.5, 0.46],
            [2.5, 0.28],
            [1.88, 0.38],
            [0.33, 1.46],
            [0, 1.5],
          ],
          0.05,
          0.01,
        ),
        { x: 0.1, z, col: 0xd9471f, r: 0.35 },
      ]),
      [boite(0.75, 0.06, 0.75, 0.02), { x: -0.3, y: 1.5, ...bois(0xa87a45) }],
      ...[-0.65, 0.05].flatMap(x => [-0.36, 0.36].map(z => [tube(0.045, 0.045, 2.6, 8), { x, z, ...peint(0x2d6fa8) }])),
      [
        profil(
          [
            [-0.55, 0],
            [0.55, 0],
            [0, 0.5],
          ],
          0.95,
          0.02,
        ),
        { x: -0.3, y: 2.6, ry: PI / 2, ...peint(0xd9471f) },
      ],
      ...[0.25, 0.55, 0.85, 1.15].map(y => [tube(0.02, 0.02, 0.7, 6), { x: -0.68 - (1.4 - y) * 0.3, y, z: -0.35, rx: PI / 2, ...metal(ACIER) }]),
    ]),
  balancoire: () =>
    forme([
      [tube(0.05, 0.05, 3.6, 10), { y: 2.3, z: -1.8, rx: PI / 2, ...peint(0x2d6fa8) }],
      ...[-1.75, 1.75].flatMap(z => [-0.75, 0.75].map(x => [barre([x, 0, z], [0, 2.32, z], 0.04, true), peint(0xd9471f)])),
      ...[-0.8, 0.8].flatMap(z => [
        [boite(0.2, 0.04, 0.46, 0.015), { x: z > 0 ? 0.25 : 0, y: 0.45, z, ...peint(0x1d2124) }],
        ...[-0.2, 0.2].map(k => [barre([0, 2.28, z + k], [z > 0 ? 0.25 : 0, 0.46, z + k], 0.008, true), metal(0x777d80)]),
      ]),
    ]),
  ressort: () =>
    forme([
      [
        tour(
          [
            [0.16, 0],
            [0.16, 0.04],
            [0, 0.05],
          ],
          12,
        ),
        metal(0x50565a),
      ],
      ...[0, 1, 2, 3, 4].map(k => [tore(0.09, 0.016, 14), { y: 0.08 + k * 0.07, rx: PI / 2, ...metal(0x50565a) }]),
      [
        profil(
          [
            [-0.42, 0.5],
            [-0.36, 0.72],
            [-0.16, 0.66],
            [0.12, 0.68],
            [0.24, 0.98],
            [0.42, 0.96],
            [0.5, 0.82],
            [0.36, 0.78],
            [0.34, 0.5],
            [0.1, 0.42],
            [-0.2, 0.42],
          ],
          0.09,
          0.02,
        ),
        { col: 0xe2472c, r: 0.4 },
      ],
      [boite(0.24, 0.05, 0.26, 0.02), { x: -0.05, y: 0.69, ...peint(0x24282b) }],
      [tube(0.018, 0.018, 0.46, 6), { x: 0.2, y: 0.84, z: -0.23, rx: PI / 2, ...peint(0xf2c118) }],
    ]),
  tourniquet: () =>
    forme([
      [
        tour(
          [
            [0.95, 0.12],
            [0.97, 0.16],
            [0.95, 0.2],
            [0, 0.2],
          ],
          26,
        ),
        { col: 0x3f9b57, r: 0.5 },
      ],
      [tube(0.06, 0.06, 0.95, 10), metal(ACIER)],
      [
        tour(
          [
            [0.3, 0.86],
            [0.31, 0.9],
            [0.29, 0.94],
            [0, 0.95],
          ],
          18,
        ),
        peint(0xf2b21b),
      ],
      ...[0, 1, 2, 3].map(k => [
        fil(
          [
            [0.85 * Math.cos((k * PI) / 2), 0.2, 0.85 * Math.sin((k * PI) / 2)],
            [0.85 * Math.cos((k * PI) / 2), 0.85, 0.85 * Math.sin((k * PI) / 2)],
            [0.3 * Math.cos((k * PI) / 2), 0.9, 0.3 * Math.sin((k * PI) / 2)],
          ],
          0.02,
          10,
          6,
        ),
        peint(0xd9471f),
      ]),
    ]),
  // ── cimetières ──
  tombe: () =>
    forme([
      [boite(2.0, 0.22, 0.95, 0.03), { y: 0.1, col: 0xffffff, r: 0.85, grain: 'beton', teinte: true }],
      [boite(1.85, 0.12, 0.8, 0.025), { y: 0.28, col: 0xffffff, r: 0.3, teinte: true }],
      [
        profil(
          [
            [-0.42, 0],
            [0.42, 0],
            [0.42, 0.62],
            [0.26, 0.8],
            [0, 0.86],
            [-0.26, 0.8],
            [-0.42, 0.62],
          ],
          0.14,
          0.015,
        ),
        { x: -0.9, y: 0.2, ry: PI / 2, col: 0xffffff, r: 0.3, teinte: true },
      ],
      [
        tour(
          [
            [0.06, 0],
            [0.1, 0.16],
            [0.08, 0.18],
            [0, 0.18],
          ],
          8,
        ),
        { x: -0.5, y: 0.34, z: 0.26, ...pierre(0xb06a45) },
      ],
      [boule(0.13, 8), { x: -0.5, y: 0.6, z: 0.26, col: 0xc23a5e, r: 0.9, grain: 'feuilles' }],
    ]),
  tombe_croix: () =>
    forme([
      [boite(2.0, 0.2, 0.95, 0.03), { y: 0.1, col: 0xffffff, r: 0.9, grain: 'beton', teinte: true }],
      [boite(0.16, 0.3, 0.5, 0.02), { x: -0.85, y: 0.35, ...pierre(0xcfc8b8) }],
      [boite(0.09, 1.05, 0.1, 0.02), { x: -0.85, y: 1.0, ...pierre(0xdad4c6) }],
      [boite(0.09, 0.1, 0.6, 0.02), { x: -0.85, y: 1.18, ...pierre(0xdad4c6) }],
      [boule(0.16, 8), { x: 0.3, y: 0.3, e: [1, 0.8, 1], col: 0xd9a13a, r: 0.9, grain: 'feuilles' }],
    ]),
  caveau: () =>
    forme([
      [boite(2.2, 2.5, 1.9, 0.04), { y: 1.25, ...pierre(0xd6cdb9) }],
      [
        profil(
          [
            [-1.1, 0],
            [1.1, 0],
            [0, 0.65],
          ],
          2.4,
          0.03,
        ),
        { y: 2.5, ry: PI / 2, ...pierre(0xc4baa4) },
      ],
      [boite(0.05, 1.8, 0.8, 0.02), { x: 1.1, y: 1.0, ...metal(0x2e4238) }],
      [boite(0.08, 0.55, 0.08, 0.01), { x: 1.0, y: 3.35, ...pierre(0xdad4c6) }],
      [boite(0.08, 0.08, 0.34, 0.01), { x: 1.0, y: 3.45, ...pierre(0xdad4c6) }],
    ]),
  // ── électricité ── (pylône de hauteur 1 : mêmes proportions que decor_lieux._portee)
  pylone: () => {
    const L = [],
      o = metal(0x9ba3a6, { r: 0.5 }),
      k = y => (y < 0.55 ? 0.115 - 0.15 * y : 0.0325 - 0.02 * (y - 0.55)),
      N = [0, 0.14, 0.27, 0.39, 0.5, 0.6, 0.7, 0.8, 0.9, 0.97];
    for (let i = 0; i < N.length - 1; i++) {
      const a = k(N[i]),
        b = k(N[i + 1]);
      for (const [sx, sz, tx, tz] of [
        [1, 1, 1, -1],
        [1, -1, -1, -1],
        [-1, -1, -1, 1],
        [-1, 1, 1, 1],
      ]) {
        L.push(
          [barre([a * sx, N[i], a * sz], [b * sx, N[i + 1], b * sz], 0.0052), o],
          [barre([a * sx, N[i], a * sz], [b * tx, N[i + 1], b * tz], 0.0028), o],
          [barre([a * tx, N[i], a * tz], [b * sx, N[i + 1], b * sz], 0.0028), o],
        );
      }
    }
    L.push([barre([0, 0.95, 0], [0, 1, 0], 0.006), o]);
    for (const [y, e] of [
      [0.93, 0.115],
      [0.8, 0.15],
      [0.67, 0.13],
    ])
      for (const s of [-1, 1]) {
        const w = k(y);
        L.push(
          [barre([w, y - 0.035, w * s], [0, y, e * s], 0.0035), o],
          [barre([-w, y - 0.035, w * s], [0, y, e * s], 0.0035), o],
          [barre([w, y + 0.012, w * s], [0, y, e * s], 0.0035), o],
          [barre([-w, y + 0.012, w * s], [0, y, e * s], 0.0035), o],
        );
      }
    return forme(L);
  },
  isolateur: () =>
    forme([
      [
        tour(
          [
            [0, 0],
            [0.09, 0.02],
            [0.09, 0.1],
            [0.05, 0.16],
            [0.12, 0.22],
            [0.05, 0.28],
            [0.05, 0.34],
            [0.12, 0.4],
            [0.05, 0.46],
            [0.05, 0.52],
            [0.12, 0.58],
            [0.05, 0.64],
            [0.05, 0.7],
            [0.12, 0.76],
            [0.05, 0.82],
            [0.05, 0.88],
            [0.12, 0.94],
            [0.03, 1],
            [0.02, 1.6],
            [0, 1.6],
          ],
          8,
        ),
        { col: 0x6f8f86, r: 0.2 },
      ],
    ]),
  poteau_bois: () =>
    forme([
      [
        tour(
          [
            [0.13, -0.3],
            [0.12, 1],
            [0.085, 8.2],
            [0, 8.24],
          ],
          9,
        ),
        bois(0x6f5b45),
      ],
      ...traverse(),
    ]),
  poteau_beton: () =>
    forme([
      [
        profil(
          [
            [-0.16, -0.3],
            [0.16, -0.3],
            [0.09, 8.2],
            [-0.09, 8.2],
          ],
          0.2,
          0.02,
        ),
        pierre(0xb9b4a8),
      ],
      ...traverse(),
    ]),
  // ── hauteurs ──
  eolienne: () =>
    forme([
      [
        tour(
          [
            [2.05, 0],
            [2.05, 0.3],
            [1.95, 0.35],
            [1.6, 30],
            [1.15, 76],
            [0, 76.2],
          ],
          20,
        ),
        { col: BLANC, r: 0.4 },
      ],
      [boite(8.2, 3.1, 3.0, 0.7, 3), { x: -1.2, y: 77.6, col: BLANC, r: 0.4 }],
    ]),
  rotor: () =>
    forme([
      [
        tour(
          [
            [1.45, -1.2],
            [1.5, 0],
            [1.2, 1.1],
            [0.6, 1.8],
            [0, 2],
          ],
          18,
        ),
        { rz: -PI / 2, col: BLANC, r: 0.4 },
      ],
      ...[0, 1, 2].map(k => [pale(), { rx: (k * 2 * PI) / 3, col: BLANC, r: 0.4 }]),
    ]),
  antenne: () => {
    const L = [],
      o = metal(0xa9afb2, { r: 0.5 }),
      n = 9;
    for (let i = 0; i < n; i++) {
      const a = 0.035 * (1 - (i / n) * 0.55),
        b = 0.035 * (1 - ((i + 1) / n) * 0.55),
        P = j => [Math.cos(j * 2.094), Math.sin(j * 2.094)];
      for (let j = 0; j < 3; j++) {
        const [x, z] = P(j),
          [u, v] = P(j + 1);
        L.push(
          [barre([a * x, i / n, a * z], [b * x, (i + 1) / n, b * z], 0.0035), o],
          [barre([a * x, i / n, a * z], [b * u, (i + 1) / n, b * v], 0.0018), o],
        );
      }
    }
    return forme(L);
  },
  panneaux_antenne: () =>
    forme([
      ...[0, 1, 2].map(k => [
        boite(0.16, 1.9, 0.3, 0.05),
        { x: 0.75 * Math.cos(k * 2.094), y: -1.2, z: -0.75 * Math.sin(k * 2.094), ry: k * 2.094, ...peint(0xe8eae8) },
      ]),
      ...[0, 1, 2].map(k => [barre([0, -1.2, 0], [0.75 * Math.cos(k * 2.094), -1.2, -0.75 * Math.sin(k * 2.094)], 0.03, true), metal(ACIER)]),
      [
        tour(
          [
            [0, 0],
            [0.35, 0.06],
            [0.5, 0.2],
            [0.48, 0.22],
            [0, 0.12],
          ],
          18,
        ),
        { x: 0.3, y: -3.4, rz: -PI / 2, ...peint(0xdfe2e0) },
      ],
      [tube(0.03, 0.01, 2.6, 6), metal(ACIER)],
    ]),
  cheminee: () =>
    forme([
      [
        tour(
          [
            [0.075, 0],
            [0.07, 0.06],
            [0.045, 0.97],
            [0.05, 0.975],
            [0.05, 1],
            [0.036, 1],
            [0.036, 0.96],
            [0, 0.95],
          ],
          18,
        ),
        pierre(0xb5714f),
      ],
    ]),
  chateau_eau: () =>
    forme([
      [
        tour(
          [
            [0.42, 0],
            [0.36, 0.08],
            [0.3, 0.35],
            [0.31, 0.62],
            [0.98, 0.8],
            [1, 0.84],
            [1, 0.97],
            [0.95, 0.985],
            [0.2, 1.02],
            [0.18, 1.05],
            [0, 1.06],
          ],
          32,
        ),
        pierre(0xd9d5c8),
      ],
      ...[0.1, 0.25, 0.4, 0.55].map(y => [boite(0.02, 0.03, 0.1, 0.004), { x: 0.33 - y * 0.05, y, ...peint(0x3a4448) }]),
    ]),
  // ── remontées ──
  pylone_cable: () =>
    forme([
      [
        tour(
          [
            [0.42, 0],
            [0.42, 0.1],
            [0.3, 0.16],
            [0.2, 1],
            [0, 1.0],
          ],
          12,
        ),
        metal(0x5f7d5f),
      ],
    ]),
  bras_cable: () =>
    forme([
      [boite(0.3, 0.28, 5.6, 0.06), metal(0x5f7d5f)],
      ...[-2.6, 2.6].flatMap(z =>
        [-0.6, -0.2, 0.2, 0.6].map(x => [tube(0.17, 0.17, 0.09, 12), { x, y: 0.16, z: z + 0.05, rx: -PI / 2, ...peint(0x24282a) }]),
      ),
    ]),
  gare_cable: () =>
    forme([
      [boite(7, 2.6, 4.6, 0.4, 2), { y: 4.6, ...peint(0xb93a2c) }],
      [boite(2.2, 3.6, 2.2, 0.1), { y: 1.8, ...pierre(0xc4beb0) }],
      [
        tour(
          [
            [2.5, 0],
            [2.6, 0.1],
            [2.5, 0.2],
            [0, 0.2],
          ],
          26,
        ),
        { x: 2.2, y: 3.1, ...metal(0x4a5155) },
      ],
    ]),
  siege: () =>
    forme([
      [
        fil(
          [
            [0, 0, 0],
            [0, -1.6, 0],
            [-0.35, -2.1, 0],
            [-0.4, -2.6, 0],
          ],
          0.028,
          12,
          6,
        ),
        metal(ACIER),
      ],
      [boite(0.5, 0.07, 2.0, 0.03), { y: -2.75, ...peint(0x2b3236) }],
      [boite(0.07, 0.55, 2.0, 0.03), { x: -0.3, y: -2.45, rz: 0.15, ...peint(0x2b3236) }],
      [
        fil(
          [
            [-0.3, -2.2, -0.95],
            [0.35, -2.35, -0.95],
            [0.42, -2.35, 0],
            [0.35, -2.35, 0.95],
            [-0.3, -2.2, 0.95],
          ],
          0.022,
          20,
          6,
        ),
        metal(ACIER),
      ],
    ]),
  cabine: () =>
    forme([
      [
        fil(
          [
            [0, 0, 0],
            [0, -1.1, 0],
          ],
          0.05,
          4,
          6,
        ),
        metal(ACIER),
      ],
      [boite(1.7, 2.0, 1.8, 0.3, 3), { y: -2.1, ...peint(0xc7352b) }],
      [boite(1.74, 0.85, 1.84, 0.28, 2), { y: -1.85, col: 0x24323b, r: 0.08 }],
    ]),
  perche: () =>
    forme([
      [tube(0.014, 0.014, 3.8, 6), { y: -4.3, ...metal(ACIER) }],
      [
        tour(
          [
            [0.18, 0],
            [0.19, 0.03],
            [0, 0.05],
          ],
          12,
        ),
        { y: -4.32, ...peint(0x1f2325) },
      ],
      [
        tour(
          [
            [0.1, 0],
            [0.1, 0.5],
            [0, 0.5],
          ],
          8,
        ),
        { y: -0.5, ...peint(0x2b3236) },
      ],
    ]),
  // ── mer ──
  ponton: () =>
    forme([
      ...[-0.72, -0.36, 0, 0.36, 0.72].map(z => [boite(1, 0.05, 0.33, 0.01), { z, ...bois(0xa2917a) }]),
      ...[-0.95, 0.95].map(z => [boite(1, 0.16, 0.08, 0.02), { y: -0.06, z, ...metal(0x7f868a) }]),
      [boite(0.9, 0.4, 1.7, 0.08), { y: -0.35, ...pierre(0x8f9490) }],
    ]),
  voilier: () =>
    forme([
      [coque(8.6, 2.9, 1.0), { col: 0xffffff, r: 0.25, teinte: true }],
      pont(8.6, 2.9, 1.0, bois(0xe6dfce)),
      [boite(3.4, 0.5, 1.6, 0.22, 2), { x: 0.5, y: 1.2, col: BLANC, r: 0.3 }],
      [boite(2.9, 0.16, 1.64, 0.06), { x: 0.5, y: 1.24, col: 0x1d2a33, r: 0.08 }],
      [tube(0.075, 0.05, 10.5, 8), { x: 0.9, y: 1.2, ...metal(0xd5d9da) }],
      [tube(0.05, 0.05, 3.6, 8), { x: 0.85, y: 2.3, rz: PI / 2, ...metal(0xd5d9da) }],
      [tube(0.14, 0.1, 3.3, 8), { x: 0.8, y: 2.42, rz: PI / 2, col: 0x24476b, r: 0.9 }],
      [barre([0.9, 11.6, 0], [4.2, 1.25, 0], 0.012, true), metal(0x9aa1a4)],
      [barre([0.9, 11.6, 0], [-4.1, 1.1, 0], 0.012, true), metal(0x9aa1a4)],
      ...[-1, 1].map(s => [barre([0.9, 7.8, 0], [0.6, 1.1, s * 1.35], 0.01, true), metal(0x9aa1a4)]),
      [barre([0.9, 7.8, -0.9], [0.9, 7.8, 0.9], 0.025, true), metal(0xd5d9da)],
      [
        fil(
          [
            [4.0, 1.3, -0.2],
            [4.0, 1.9, 0],
            [4.0, 1.3, 0.2],
          ],
          0.018,
          8,
          6,
        ),
        metal(ACIER),
      ],
    ]),
  vedette: () =>
    forme([
      [coque(6.6, 2.5, 0.95, 0.9), { col: 0xffffff, r: 0.22, teinte: true }],
      pont(6.5, 2.45, 0.95, { col: BLANC, r: 0.4 }),
      [
        profil(
          [
            [-0.9, 0],
            [1.5, 0],
            [0.7, 0.75],
            [-0.9, 0.8],
          ],
          1.8,
          0.06,
        ),
        { x: 0.2, y: 0.98, col: BLANC, r: 0.3 },
      ],
      [
        profil(
          [
            [-0.55, 0.12],
            [1.18, 0.12],
            [0.62, 0.66],
            [-0.55, 0.7],
          ],
          1.86,
          0.02,
        ),
        { x: 0.2, y: 0.98, col: 0x1b2932, r: 0.07 },
      ],
      [boite(1.0, 0.4, 1.7, 0.1), { x: -1.7, y: 1.1, ...peint(0xdfe6ea) }],
      [boite(0.45, 0.8, 0.5, 0.12), { x: -3.35, y: 0.95, ...peint(0x23282c) }],
      [
        fil(
          [
            [0.8, 1.7, -0.8],
            [-0.3, 2.3, -0.75],
            [-0.3, 2.3, 0.75],
            [0.8, 1.7, 0.8],
          ],
          0.025,
          16,
          6,
        ),
        metal(ACIER),
      ],
    ]),
  barque: () =>
    forme([
      [coque(7.2, 2.3, 0.85, 0.35), { col: 0xffffff, r: 0.5, teinte: true }],
      [tore(1, 0.05, 24, PI * 2, 6), { y: 0.95, rx: PI / 2, e: [3.5, 1.12, 1], col: 0xc63a22, r: 0.5 }],
      pont(6.8, 2.1, 0.72, bois(0xb58955)),
      ...[-1.8, -0.2, 1.4].map(x => [boite(0.28, 0.06, 1.9, 0.02), { x, y: 0.86, ...bois(0xc79a63) }]),
      [tube(0.07, 0.05, 4.4, 8), { x: 0.9, y: 0.7, rz: 0.12, ...bois(0xc79a63) }],
      [tube(0.05, 0.03, 7.6, 8), { x: 3.4, y: 2.6, rz: 0.95, ...bois(0xc79a63) }],
      [tube(0.12, 0.07, 6.6, 8), { x: 3.1, y: 2.75, rz: 0.95, col: 0xf0e4c6, r: 0.95 }],
      [boite(0.16, 0.85, 0.12, 0.03), { x: 3.55, y: 1.1, ...bois(0x2d6fa8) }],
    ]),
  // ── plage ──
  parasol: () =>
    forme([
      [tube(0.022, 0.022, 2.2, 8), { rz: 0.1, col: BLANC, r: 0.4 }],
      [
        tour(
          [
            [1.02, 1.82],
            [1.03, 1.77],
            [0.98, 1.84],
            [0.55, 2.06],
            [0.04, 2.2],
            [0, 2.22],
          ],
          10,
        ),
        { x: -0.18, rz: 0.1, col: 0xffffff, r: 0.85, teinte: true },
      ],
      [boite(1.75, 0.025, 0.8, 0.01), { x: 0.2, y: 0.03, z: 0.7, col: 0xf0ead8, r: 1 }],
      [boite(1.75, 0.025, 0.8, 0.01), { x: 0.1, y: 0.03, z: -0.75, col: 0xffffff, r: 1, teinte: true }],
      [boite(0.3, 0.3, 0.42, 0.08), { x: -0.9, y: 0.16, z: 0.1, ...peint(0x2f7fb5) }],
    ]),
  serviettes: () =>
    forme([
      [boite(1.75, 0.025, 0.8, 0.01), { y: 0.03, z: 0.5, col: 0xffffff, r: 1, teinte: true }],
      [boite(1.75, 0.025, 0.8, 0.01), { x: 0.15, y: 0.03, z: -0.6, col: 0xe9dcc0, r: 1 }],
      [boule(0.2, 10), { x: -0.6, y: 0.2, z: 1.3, col: 0xe8542f, r: 0.5 }],
    ]),
  balise_piste: () =>
    forme([
      [tube(0.05, 0.05, 0.22, 8), peint(0xe8b400)],
      [boule(0.09, 8), { y: 0.26, col: 0xfff3d0, r: 0.2, lu: 1 }],
    ]),
};
function traverse() {
  return [
    [boite(0.09, 0.1, 1.1, 0.02), { y: 7.85, ...metal(0x7d8487) }],
    ...[-0.42, 0, 0.42].map(z => [
      tour(
        [
          [0.02, 0],
          [0.05, 0.03],
          [0.05, 0.09],
          [0.02, 0.15],
          [0, 0.17],
        ],
        7,
      ),
      { y: 7.9, z, col: 0x8a4a2c, r: 0.2 },
    ]),
  ];
}
/** Pale de 38 m, vrillée et effilée. */
function pale() {
  const n = 12,
    m = 6,
    P = [],
    I = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n,
      y = 1.2 + 37 * t,
      c = t < 0.08 ? 0.9 : 1.75 * (1 - 0.82 * (t - 0.08)),
      e = t < 0.08 ? 0.85 : 0.42 * (1 - 0.9 * t),
      v = 0.32 * (1 - t) * 1.2;
    for (let j = 0; j < m; j++) {
      const a = (j / m) * 2 * Math.PI,
        z = Math.cos(a) * c * 0.5 - c * 0.12,
        x = Math.sin(a) * e * 0.5;
      P.push(x * Math.cos(v) + z * Math.sin(v), y, -x * Math.sin(v) + z * Math.cos(v));
    }
  }
  for (let i = 0; i < n; i++)
    for (let j = 0; j < m; j++) {
      const a = i * m + j,
        b = i * m + ((j + 1) % m);
      I.push(a, a + m, b, b, a + m, b + m);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setIndex(I);
  g.computeVertexNormals();
  return g;
}
