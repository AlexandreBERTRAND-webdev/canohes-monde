// Modèles volants : petit avion d'aéroclub, Canadair et hélicoptère de la Sécurité civile. Posés à y = 0 sur leurs roues ; `pivot` est la hauteur du centre de gravité.
import * as THREE from 'three';
import { Piece, fuselage, aile, roue } from './forge.js';
import { conducteur } from './carrosseries.js';

// Hélice ou rotor : pales (visibles à l'arrêt) et disque flou (en rotation). Axe : 'x' (hélice), 'y' (rotor) ou 'z' (rotor de queue).
function helice(rayon, pales, axe, larg, cone = 0) {
  const P = new Piece();
  for (let k = 0; k < pales; k++) {
    const a = (k * 2 * Math.PI) / pales;
    const c = Math.cos(a) * rayon * 0.5,
      d = Math.sin(a) * rayon * 0.5;
    if (axe === 'x') P.boite('helice', 0.03, rayon * 0.92, larg, [0, c, d], [a, 0.5, 0], 0.012, 1);
    else if (axe === 'y') P.boite('helice', rayon * 0.96, 0.03, larg, [c, 0, d], [0, -a, 0], 0.01, 1);
    else P.boite('helice', rayon * 0.96, larg, 0.03, [c, d, 0], [0, 0, a], 0.01, 1);
  }
  if (cone)
    P.tour(
      'chrome',
      [
        [0, cone * 1.5],
        [cone * 0.55, cone * 1.15],
        [cone * 0.92, cone * 0.45],
        [cone, 0],
      ],
      18,
      [0, 0, 0],
      [0, 0, -Math.PI / 2],
    );
  return { P, rayon, axe };
}
const atterrisseur = (P, x, z, R, haut, carene) => {
  P.tube(
    'acier',
    [
      [x, haut, z * 0.7],
      [x, R, z],
    ],
    0.04,
    7,
    2,
  );
  if (carene) P.sphere('peinture', 0.2, [x, R + 0.06, z], [1.7, 0.85, 0.55], 14, 10);
};

function avion({ leger }) {
  const P = new Piece(),
    n = leger ? 8 : 24,
    liv = (x, v) => (v > 0.02 && v < 0.34 ? 'rouge' : v >= 0.34 && v < 0.52 ? 'jaune' : 'peinture');
  fuselage(
    P,
    [
      [2.12, 0.27, 0.25, 1.24],
      [2.05, 0.38, 0.36, 1.23],
      [1.7, 0.47, 0.44, 1.2],
      [1.1, 0.53, 0.49, 1.2],
      [0.2, 0.56, 0.52, 1.2],
      [-0.9, 0.5, 0.48, 1.22],
      [-2.2, 0.31, 0.35, 1.27],
      [-3.6, 0.13, 0.23, 1.33],
      [-4.5, 0.05, 0.14, 1.38],
    ].map(s => [...s, 2.5]),
    (x, v) => (x > 2.04 ? 'noir' : liv(x, v)),
    n,
    leger ? 1 : 3,
  );
  // verrière
  fuselage(
    P,
    [
      [1.12, 0.12, 0.04, 1.62],
      [0.95, 0.36, 0.14, 1.63],
      [0.55, 0.48, 0.34, 1.62],
      [-0.1, 0.5, 0.42, 1.62],
      [-0.8, 0.44, 0.36, 1.6],
      [-1.5, 0.28, 0.2, 1.56],
      [-2.0, 0.12, 0.05, 1.54],
    ].map(s => [...s, 2.2]),
    (x, v) => (v < -0.05 ? null : leger ? 'verrefonce' : Math.abs(x - 0.42) < 0.07 || Math.abs(x + 0.75) < 0.08 || x < -1.5 ? 'peinture' : 'verre'),
    leger ? 8 : 20,
    leger ? 1 : 5,
  );
  const pan = leger ? { n: 3, etages: 1, saumon: false } : {};
  for (const s of [1, -1]) {
    aile(
      P,
      'peinture',
      { x: 0.42, y: 0.93, z: s * 0.35, corde: 1.72 },
      { x: 0.42, y: 0.98, z: s * 2.75, corde: 1.7 },
      { ...pan, saumon: false, ep: 0.15 },
    );
    aile(
      P,
      'peinture',
      { x: 0.42, y: 0.98, z: s * 2.75, corde: 1.7 },
      { x: 0.2, y: 1.36, z: s * 4.3, corde: 0.95 },
      { ...pan, ep: 0.14, partage: u => (u > 0.62 ? 'rouge' : u > 0.5 ? 'jaune' : 'peinture') },
    );
    aile(
      P,
      'peinture',
      { x: -4.0, y: 1.4, z: s * 0.05, corde: 0.95 },
      { x: -4.08, y: 1.42, z: s * 1.6, corde: 0.72 },
      { ...pan, ep: 0.1, partage: u => (u > 0.75 ? 'rouge' : 'peinture') },
    );
    if (!leger) {
      P.sphere(s > 0 ? 'vert' : 'rouge', 0.05, [0.36, 1.38, s * 4.4], [1.4, 1, 0.8], 8, 6);
      atterrisseur(P, 0.05, s * 1.35, 0.2, 0.9, true);
      P.cylindre('acier', 0.03, 0.03, 0.22, [1.6, 0.76, s * 0.12], [0, 0, 0.5], 8);
    }
  }
  aile(
    P,
    'peinture',
    { x: -3.85, y: 1.4, z: 0, corde: 1.25 },
    { x: -4.25, y: 2.75, z: 0, corde: 0.7 },
    { ...pan, ep: 0.1, partage: u => (u > 0.72 ? 'rouge' : u > 0.6 ? 'jaune' : 'peinture') },
  );
  if (!leger) {
    for (const s of [1, -1])
      P.pose('image:immat', new THREE.PlaneGeometry(1.3, 0.32), [-2.35, 1.2, s * 0.345], [0, (s > 0 ? 0 : Math.PI) + s * 0.13, 0]);
    atterrisseur(P, 1.75, 0, 0.18, 0.85, true);
    P.boite('interieur', 1.9, 0.06, 0.9, [-0.1, 1.5, 0], [0, 0, 0], 0.02, 1);
    P.boite('interieur', 0.3, 0.22, 0.86, [0.72, 1.6, 0], [0, 0, 0], 0.06, 2);
    conducteur(P, 0.05, 1.18, -0.22, [0.5, 1.45, -0.22], { habit: 'bleu', couvre: 'casquette', e: 0.92 });
    P.boite('siege', 0.1, 0.5, 0.4, [-0.2, 1.6, 0.24], [0, 0, 0.15], 0.05, 2);
  }
  return {
    P,
    pivot: 1.2,
    roues: [
      [0.05, -1.35, 0.2],
      [0.05, 1.35, 0.2],
      [1.75, 0, 0.18],
    ].map(([x, z, r]) => ({ x, y: r, z, r, dirige: x > 1 })),
    roue: q => roue(q.r, 0.12, { leger, creux: 0.5 }),
    helices: [{ ...helice(0.92, 2, 'x', 0.13, 0.2), p: [2.16, 1.24, 0] }],
    volets: [1, -1].map(s => ({ s, a: { x: -0.62, y: 0.925, z: s * 0.6 }, l: 2.0, c: 0.42 })),
  };
}

function canadair({ leger }) {
  const P = new Piece(),
    n = leger ? 8 : 28;
  fuselage(
    P,
    [
      [8.75, 0.12, 0.2, 2.75, 2],
      [8.5, 0.55, 0.55, 2.72, 2.2],
      [7.6, 1.02, 0.98, 2.7, 2.6],
      [6.2, 1.28, 1.3, 2.72, 3],
      [3, 1.32, 1.42, 2.72, 3.2],
      [-0.5, 1.32, 1.42, 2.75, 3.2],
      [-3, 1.18, 1.22, 2.95, 3],
      [-6, 0.82, 0.92, 3.35, 2.6],
      [-9, 0.42, 0.62, 3.8, 2.4],
      [-10.9, 0.14, 0.34, 4.12, 2.2],
    ],
    (x, v, a) => {
      const cote = Math.abs(Math.cos(a)) > 0.35;
      if (x > 6.1 && x < 7.5 && v > 0.22 && !leger) return Math.abs(x - 6.85) < 0.1 ? 'peinture' : 'verrefonce';
      if (x > 6.1 && x < 7.5 && v > 0.3) return 'verrefonce';
      if (v < -0.62) return 'gris';
      if (cote && v > -0.2 && v < 0.02) return 'rouge';
      return 'peinture';
    },
    n,
    leger ? 1 : 5,
  );
  if (!leger)
    for (const s of [1, -1])
      for (const x of [4.6, 2.9, -1.2, -2.6]) P.boite('verrefonce', 0.42, 0.5, 0.04, [x, 3.25, s * (x < 0 ? 1.25 : 1.3)], [0, 0, 0], 0.1, 3);
  const pan = leger ? { n: 3, etages: 1, saumon: false } : { n: 8 };
  for (const s of [1, -1]) {
    aile(
      P,
      'peinture',
      { x: 1.5, y: 4.55, z: 0, corde: 3.6 },
      { x: 1.3, y: 4.6, z: s * 14.1, corde: 3.1 },
      { ...pan, etages: leger ? 2 : 8, ep: 0.15, partage: u => (u > 0.86 ? 'rouge' : 'peinture') },
    );
    aile(
      P,
      'peinture',
      { x: -9.6, y: 6.7, z: 0, corde: 2.5 },
      { x: -9.8, y: 6.72, z: s * 5.1, corde: 1.7 },
      { ...pan, ep: 0.12, partage: u => (u > 0.8 ? 'rouge' : 'peinture') },
    );
    const N = new Piece();
    fuselage(
      N,
      [
        [4.3, 0.36, 0.38, 4.7],
        [3.9, 0.5, 0.52, 4.7],
        [2.5, 0.58, 0.62, 4.72],
        [0.5, 0.5, 0.55, 4.75],
        [-1.2, 0.26, 0.32, 4.85],
        [-2.0, 0.08, 0.1, 4.95],
      ],
      x => (x > 4.2 ? 'noir' : 'peinture'),
      leger ? 6 : 18,
      leger ? 1 : 3,
    );
    P.fusionne(N, new THREE.Matrix4().makeTranslation(0, 0, s * 3.7));
    if (!leger) {
      const F = new Piece();
      fuselage(
        F,
        [
          [2.9, 0.06, 0.08, 2.55],
          [2.4, 0.3, 0.3, 2.5],
          [1.2, 0.36, 0.36, 2.5],
          [-0.4, 0.1, 0.14, 2.62],
        ],
        () => 'peinture',
        12,
        3,
      );
      P.fusionne(F, new THREE.Matrix4().makeTranslation(0, 0, s * 12.2));
      P.boite('peinture', 0.9, 1.75, 0.12, [1.2, 3.55, s * 12.2], [0, 0, 0], 0.05, 2);
      P.sphere(s > 0 ? 'vert' : 'rouge', 0.11, [1.9, 4.62, s * 14.3], [1.4, 1, 0.8], 8, 6);
      P.tube(
        'acier',
        [
          [-0.4, 2.0, s * 1.2],
          [-0.4, 0.75, s * 1.55],
        ],
        0.09,
        8,
        2,
      );
      P.pose('image:secu', new THREE.PlaneGeometry(4.6, 0.58), [0.9, 2.28, s * 1.335], [0, s > 0 ? 0 : Math.PI, 0]);
      P.pose('image:numero', new THREE.PlaneGeometry(1.5, 1.5), [-9.7, 5.2, s * 0.2], [0, s > 0 ? 0 : Math.PI, 0]);
      P.pose('image:blason', new THREE.PlaneGeometry(0.75, 1.0), [5.35, 2.75, s * 1.34], [0, (s > 0 ? 0 : Math.PI) + s * 0.03, 0]);
    }
  }
  aile(
    P,
    'peinture',
    { x: -8.8, y: 4.0, z: 0, corde: 4.0 },
    { x: -10.3, y: 8.8, z: 0, corde: 2.1 },
    { ...pan, ep: 0.1, partage: u => (u > 0.7 ? 'rouge' : 'peinture') },
  );
  if (!leger) {
    P.tube(
      'acier',
      [
        [6.6, 1.7, 0],
        [6.7, 0.5, 0],
      ],
      0.08,
      8,
      2,
    );
    for (const z of [-0.45, 0.45]) conducteur(P, 6.35, 3.05, z, null, { habit: 'orange', couvre: 'blanc' });
  }
  const mk = z => ({ ...helice(1.98, 4, 'x', 0.3, 0.42), p: [4.32, 4.7, z] });
  return {
    P,
    pivot: 2.9,
    roues: [
      [-0.4, -1.65, 0.6],
      [-0.4, 1.65, 0.6],
      [6.7, 0, 0.42],
    ].map(([x, z, r]) => ({ x, y: r, z, r, dirige: x > 1 })),
    roue: q => roue(q.r, 0.34, { leger, creux: 0.5 }),
    helices: [mk(-3.7), mk(3.7)],
    volets: [1, -1].map(s => ({ s, a: { x: -0.75, y: 4.5, z: s * 1.5 }, l: 7.4, c: 0.85 })),
    ecope: true,
  };
}
function helico({ leger }) {
  const P = new Piece(),
    n = leger ? 8 : 26;
  fuselage(
    P,
    [
      [2.95, 0.08, 0.1, 1.15, 2],
      [2.75, 0.45, 0.42, 1.2, 2.2],
      [2.2, 0.8, 0.78, 1.32, 2.4],
      [1.2, 0.98, 0.98, 1.42, 2.7],
      [0, 1.0, 1.02, 1.45, 2.8],
      [-1.0, 0.94, 0.92, 1.52, 2.7],
      [-1.8, 0.6, 0.6, 1.75, 2.4],
      [-2.5, 0.28, 0.3, 1.98, 2.2],
    ],
    (x, v) => {
      const g = leger ? 'verrefonce' : 'verre';
      if (x > 0.95 && x < 2.72 && v > -0.12 && v < 0.86) return Math.abs(x - 1.32) < 0.08 ? 'peinture' : g;
      if (x > -0.75 && x < 0.75 && v > 0.05 && v < 0.62) return Math.abs(x) < 0.07 ? 'peinture' : 'verrefonce';
      if (v > -0.42 && v < -0.2) return 'rouge';
      return v < -0.72 ? 'gris' : 'peinture';
    },
    n,
    leger ? 1 : 4,
  );
  fuselage(
    P,
    [
      [1.3, 0.2, 0.08, 2.42],
      [0.9, 0.5, 0.24, 2.48],
      [-0.4, 0.56, 0.32, 2.5],
      [-1.5, 0.42, 0.26, 2.42],
      [-2.2, 0.2, 0.12, 2.25],
    ],
    x => (x > 0.95 ? 'noir' : 'peinture'),
    leger ? 6 : 16,
    leger ? 1 : 3,
  ); // capot moteur
  fuselage(
    P,
    [
      [-2.1, 0.3, 0.32, 1.96],
      [-3.5, 0.2, 0.22, 2.08],
      [-5.6, 0.13, 0.15, 2.22],
      [-5.9, 0.05, 0.08, 2.24],
    ],
    x => (x < -4.6 && x > -5.2 ? 'rouge' : 'peinture'),
    leger ? 6 : 14,
    leger ? 1 : 3,
  ); // poutre de queue
  const pan = leger ? { n: 3, etages: 1, saumon: false } : {};
  aile(
    P,
    'peinture',
    { x: -5.5, y: 2.2, z: 0, corde: 0.9 },
    { x: -6.1, y: 3.25, z: 0, corde: 0.55 },
    { ...pan, ep: 0.12, partage: u => (u > 0.55 ? 'rouge' : 'peinture') },
  );
  for (const s of [1, -1]) {
    aile(P, 'peinture', { x: -4.9, y: 2.2, z: 0, corde: 0.6 }, { x: -4.9, y: 2.2, z: s * 1.2, corde: 0.5 }, { ...pan, ep: 0.1 });
    aile(P, 'rouge', { x: -4.95, y: 1.85, z: s * 1.2, corde: 0.75 }, { x: -5.1, y: 2.75, z: s * 1.2, corde: 0.45 }, { ...pan, ep: 0.1 });
    P.tube(
      'noir',
      [
        [2.0, 0.22, s * 1.05],
        [1.75, 0.07, s * 1.05],
        [0, 0.07, s * 1.05],
        [-1.5, 0.07, s * 1.05],
      ],
      0.055,
      leger ? 4 : 9,
      leger ? 3 : 14,
    );
    for (const x of [1.0, -0.8])
      P.tube(
        'noir',
        [
          [x, 0.75, s * 0.5],
          [x, 0.4, s * 0.9],
          [x, 0.07, s * 1.05],
        ],
        0.045,
        leger ? 3 : 8,
        leger ? 1 : 6,
      );
    if (!leger) {
      P.pose('image:dragon', new THREE.PlaneGeometry(2.1, 0.33), [-0.35, 1.02, s * 1.0], [0, s > 0 ? 0 : Math.PI, 0]);
      P.pose('image:blason', new THREE.PlaneGeometry(0.34, 0.45), [-3.3, 2.08, s * 0.222], [0, (s > 0 ? 0 : Math.PI) + s * 0.045, 0]);
      P.boite('noirmat', 0.02, 1.3, 0.01, [0.86, 1.45, s * 0.995], [0, 0, 0], 0);
    }
  }
  P.cylindre('acier', 0.09, 0.14, 0.42, [-0.1, 2.95, 0], [0, 0, 0], leger ? 6 : 14);
  P.sphere('phare', 0.12, [2.35, 0.62, 0], [1, 1, 1], leger ? 6 : 12, leger ? 4 : 8);
  if (!leger) {
    P.boite('interieur', 2.6, 0.06, 1.7, [1.0, 0.82, 0], [0, 0, 0], 0.02, 1);
    P.boite('interieur', 0.4, 0.35, 1.0, [2.05, 1.15, 0], [0, 0, 0], 0.1, 3);
    for (const z of [-0.42, 0.42]) {
      P.boite('siege', 0.12, 0.75, 0.46, [0.72, 1.35, z], [0, 0, 0.14], 0.05, 2);
      conducteur(P, 0.98, 0.98, z, [1.5, 1.3, z], { habit: 'orange', couvre: 'casque' });
    }
    P.boite('interieur', 0.05, 1.5, 1.7, [0.6, 1.45, 0], [0, 0, 0], 0.02, 1);
    P.sphere('rouge', 0.07, [-5.75, 3.36, 0], [1, 1, 1], 8, 6);
    P.boite('jaune', 1.0, 0.14, 0.16, [0.2, 2.62, 1.0], [0, 0, 0], 0.05, 2);
  }
  return {
    P,
    pivot: 1.6,
    roues: [],
    roue: null,
    helices: [
      { ...helice(5.5, 4, 'y', 0.3), p: [-0.1, 3.18, 0] },
      { ...helice(0.95, 2, 'z', 0.14), p: [-5.95, 2.75, 0.22] },
    ],
    volets: [],
  };
}
export const VOLANTS = { avion, canadair, helico };
