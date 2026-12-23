// Domaine Panneaux et décor : ce qui dépasse des monuments et que le laser ne sait pas dire.
// Phares (tour et lanterne rouge, feu tournant la nuit), croix de fer du Canigou, drapeaux qui ondulent au vent.
// Les murs des monuments viennent du domaine Bâtiments, les fiches pour enfants de public/monuments66.json.
import * as THREE from 'three';
import { boite, disque, fil, forme, tore, tour, tube } from './formes.js';
import { sangEtOr } from './signes.js';

const PI = Math.PI;
const fer = { col: 0x2b2e30, r: 0.55, m: 0.5 };
const rouge = { col: 0xa8231f, r: 0.4 };
const rose = { col: 0xc9a593, r: 0.9, grain: 'pierre' };

/** Lanterne d'un phare : galerie, vitrage, coupole rouge. Pied à y = 0. */
function lanterne() {
  const barreaux = [...Array(16)].map((_, i) => [
    tube(0.02, 0.02, 1, 4),
    { x: 1.75 * Math.cos((i * PI) / 8), z: 1.75 * Math.sin((i * PI) / 8), y: 0.35, ...fer },
  ]);
  const montants = [...Array(8)].map((_, i) => [
    tube(0.04, 0.04, 1.9, 5),
    { x: 1.02 * Math.cos((i * PI) / 4), z: 1.02 * Math.sin((i * PI) / 4), y: 1.1, ...rouge },
  ]);
  return forme([
    [
      tour(
        [
          [0, 0],
          [1.6, 0],
          [1.9, 0.2],
          [1.9, 0.35],
          [1.1, 0.35],
          [1.1, 1.1],
          [0, 1.1],
        ],
        24,
      ),
      { col: 0xe6dfd2, r: 0.85, grain: 'beton' },
    ],
    [tore(1.75, 0.035, 32), { y: 1.35, rx: PI / 2, ...fer }],
    ...barreaux,
    ...montants,
    [tube(0.55, 0.55, 1.5, 16), { y: 1.25, col: 0xfff2c4, r: 0.15, lu: 1 }],
    [
      tour(
        [
          [1.15, 3.0],
          [1.2, 3.1],
          [1.0, 3.5],
          [0.55, 3.9],
          [0.16, 4.1],
          [0.14, 4.5],
          [0, 4.6],
        ],
        20,
      ),
      rouge,
    ],
    [tube(0.02, 0.01, 1.2, 5), { y: 4.5, ...fer }],
  ]);
}
/** Tour ronde blanche et rouge, haute de 1 m : étirée à la bonne hauteur. */
const fut = () =>
  forme([
    [
      tour(
        [
          [1.9, 0],
          [1.75, 0.04],
          [1.35, 0.55],
          [1.3, 1],
          [0, 1],
        ],
        24,
      ),
      { col: 0xf0ece2, r: 0.85, grain: 'beton' },
    ],
  ]);

/** Tour carrée du cap Béar : pierre rose, chaînes d'angle et corniche plus claires, petites fenêtres. Haute de 1 m, étirée elle aussi. */
function futCarre() {
  const clair = { col: 0xe3cfc0, r: 0.85, grain: 'pierre' },
    coins = [
      [1, 1],
      [1, -1],
      [-1, 1],
      [-1, -1],
    ].map(([a, b]) => [boite(0.85, 0.96, 0.85, 0.05), { x: a * 1.98, z: b * 1.98, y: 0.48, ...clair }]),
    baies = [0.3, 0.52, 0.74].flatMap(y => [
      [boite(0.08, 0.05, 0.7, 0.01), { x: 2.26, y, col: 0x27303a, r: 0.2 }],
      [boite(0.7, 0.05, 0.08, 0.01), { z: 2.26, y, col: 0x27303a, r: 0.2 }],
    ]);
  return forme([
    [boite(4.5, 1, 4.5, 0.05), { y: 0.5, ...rose }],
    [boite(5.4, 0.07, 5.4, 0.05), { y: 0.035, ...clair }],
    [boite(5.2, 0.03, 5.2, 0.05), { y: 0.965, ...clair }],
    [boite(5.6, 0.018, 5.6, 0.05), { y: 0.99, ...clair }],
    ...coins,
    ...baies,
  ]);
}

/** Croix du Canigou : fer forgé, bras fleuronnés, sur son socle de pierres sèches. */
function croixCanigou() {
  const fleurons = [
    [0, 3.75, 0],
    [0, 2.7, 0.95],
    [0, 2.7, -0.95],
  ].flatMap(([x, y, z]) => [[tore(0.13, 0.022, 14), { x, y, z, ry: PI / 2, ...fer }]]);
  const volutes = [
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ].map(([a, b]) => [
    fil(
      [
        [0, 2.7 + a * 0.1, b * 0.55],
        [0, 2.7 + a * 0.34, b * 0.4],
        [0, 2.7 + a * 0.4, b * 0.24],
        [0, 2.7 + a * 0.52, b * 0.1],
      ],
      0.018,
      12,
      5,
    ),
    fer,
  ]);
  return forme([
    [
      tour(
        [
          [1.25, 0],
          [1.1, 0.35],
          [0.85, 0.4],
          [0.75, 0.85],
          [0.45, 0.9],
          [0, 0.95],
        ],
        9,
      ),
      { col: 0x8d857a, r: 0.95, grain: 'pierre' },
    ],
    [boite(0.09, 2.8, 0.09, 0.015), { y: 2.2, ...fer }],
    [boite(0.07, 0.08, 1.7, 0.015), { y: 2.7, ...fer }],
    [tore(0.3, 0.02, 24), { y: 2.7, ry: PI / 2, ...fer }],
    ...fleurons,
    ...volutes,
  ]);
}

/** Mât de toit : 5 m, boule dorée. */
const matToit = () =>
  forme([
    [tube(0.05, 0.03, 5, 8), { col: 0xeeeae0, r: 0.5 }],
    [disque(0.3, 12), { rx: -PI / 2, y: 0.02, ...fer }],
    [
      tour(
        [
          [0, -0.07],
          [0.07, 0],
          [0, 0.07],
        ],
        8,
      ),
      { y: 5.05, col: 0xc9a030, r: 0.3, m: 0.7 },
    ],
  ]);

export const MONUMENTS = { phare_lanterne: lanterne, phare_fut: fut, phare_carre: futCarre, croix_canigou: croixCanigou, mat_toit: matToit };

const ETOILES = [...Array(12)].map((_, i) => [0.525 + 0.22 * Math.sin((i * PI) / 6), 0.35 - 0.22 * Math.cos((i * PI) / 6)]);
const TISSUS = {
  france(k) {
    ['#1f3f8f', '#f4f4f0', '#cf2030'].forEach((c, i) => {
      k.fillStyle = c;
      k.fillRect(i * 0.35, 0, 0.36, 0.7);
    });
  },
  europe(k) {
    k.fillStyle = '#123a93';
    k.fillRect(0, 0, 1.05, 0.7);
    k.fillStyle = '#ffd617';
    for (const [x, y] of ETOILES) {
      k.beginPath();
      k.arc(x, y, 0.032, 0, 7);
      k.fill();
    }
  },
  catalogne(k) {
    sangEtOr(k, 0, 0, 1.05, 0.7);
  },
};
export const tissu = n => ({ cle: 'tissu' + n, l: 1.05, h: 0.7, pxm: 110, dessine: TISSUS[n] });

/** Drapeau qui ondule, attaché en (x, y) dans le repère de la tuile, déployé vers cap ; z = bas du tissu, l = longueur en mètres. */
export function flotte(t, nom, x, y, z, cap, l = 1.05) {
  const d = tissu(nom),
    h = (l * d.h) / d.l,
    n = 8,
    T = t.plaques,
    c = t.planche.case(d),
    nx = -Math.sin(cap),
    ny = Math.cos(cap);
  const point = i => {
    const s = i / n,
      o = Math.sin(s * 7 + x) * 0.11 * l * s ** 0.6;
    return [x + Math.cos(cap) * s * l + nx * o, y + Math.sin(cap) * s * l + ny * o, -0.09 * l * s * s];
  };
  for (let i = 0; i < n; i++) {
    const [ax, ay, az] = point(i),
      [bx, by, bz] = point(i + 1),
      L = Math.hypot(bx - ax, by - ay),
      N = [(by - ay) / L, -(bx - ax) / L, 0];
    const bas = [ax, ay, z + az],
      basB = [bx, by, z + bz],
      hautB = [bx, by, z + bz + h],
      haut = [ax, ay, z + az + h];
    const recto = T.quad(bas, basB, hautB, haut, N, [i / n, 1, (i + 1) / n, 0]);
    t.planche.plage(c, recto, 4);
    const verso = T.quad(basB, bas, haut, hautB, [-N[0], -N[1], 0], [(i + 1) / n, 1, i / n, 0]);
    t.planche.plage(c, verso, 4);
  }
}

/** Pinceaux des phares : deux cônes de lumière opposés, visibles la nuit seulement. */
function feuTournant(J) {
  const g = new THREE.ConeGeometry(9, 170, 20, 1, true).translate(0, -85, 0).rotateZ(PI / 2),
    P = g.attributes.position,
    C = new Float32Array(P.count * 3);
  for (let i = 0; i < P.count; i++) C.fill(Math.max(0, 1 - Math.abs(P.getX(i)) / 170) ** 1.5, i * 3, i * 3 + 3);
  g.setAttribute('color', new THREE.BufferAttribute(C, 3));
  g.userData.partage = true;
  const m = new THREE.MeshBasicMaterial({
    vertexColors: true,
    color: 0xfff0c0,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    forceSinglePass: true,
    fog: false,
  });
  m.userData.partage = true;
  const L = new Set();
  return {
    ajoute(b, [x, y, z]) {
      const o = new THREE.Group();
      o.position.set(x, z + 2, -y);
      o.add(new THREE.Mesh(g, m));
      const r = new THREE.Mesh(g, m);
      r.rotation.y = PI;
      o.add(r);
      o.userData.b = b;
      o.visible = false;
      b.groupe.add(o);
      b.deborde = 180; // le pinceau sort du bloc : tant qu'il peut se voir, le bloc reste affiché (rendu/plages.js)
      L.add(o);
    },
    retire(b) {
      for (const o of L) if (o.userData.b === b) L.delete(o);
    },
    maj(t) {
      if (!L.size) return;
      const nuit = (J.lumiere && J.lumiere.nuit) || 0;
      m.opacity = nuit * 0.28;
      for (const o of L) {
        o.visible = nuit > 0.05;
        if (o.visible) {
          o.rotation.y = t * 0.0008;
          o.updateMatrix();
          o.updateMatrixWorld(true);
        }
      }
    },
  };
}

export function init(J) {
  const T = J.objets && J.objets.tuiles;
  if (!T) return;
  const feux = (J.objets.phares = feuTournant(J));
  T.indexeur(b => {
    const O = b.meta.decor && b.meta.decor.o;
    if (!O) return;
    const chaque = (cle, f) => {
      if (O[cle]) {
        const a = b.tab(O[cle]);
        for (let i = 0; i < a.length; i += 5) f(a.subarray(i, i + 5));
      }
    };
    for (const [cle, k] of [
      ['phare', 0.82],
      ['phare_carre', 0.89],
    ])
      chaque(cle, a => feux.ajoute(b, [a[0], a[1], a[2] + a[4] * k - 2])); // k : hauteur de la lanterne dans le phare
    chaque('mat_drapeau', a => T.ranger(b, 'pavois', a[0], a[1], ['france', a[0], a[1], a[2] + 6.9, 1.5]));
    chaque('mat_toit', a => T.ranger(b, 'pavois', a[0], a[1], ['catalogne', a[0], a[1], a[2] + 3.2, 2.4]));
    chaque('croix_canigou', a => T.ranger(b, 'pavois', a[0], a[1], ['catalogne', a[0], a[1], a[2] + 1.75, 1.0]));
  });
  J.monde.surDecharge(b => feux.retire(b));
  T.batisseur(t => {
    for (const [nom, x, y, z, l] of t.elements('pavois')) flotte(t, nom, x - t.u0, y - t.v0, z, 0.6, l);
  });
}
export function maj(J, dt, t) {
  if (J.objets && J.objets.phares) J.objets.phares.maj(t);
}
