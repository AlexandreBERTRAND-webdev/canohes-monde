// Mobilier des parkings, fabriqué au démarrage : ombrières solaires (modules de 5 m répétés), abris à chariots et files de chariots.
// Les formes rejoignent la bibliothèque du décor (atelier.js) : mêmes lots, mêmes distances d'affichage, aucune matière ni aucun shader de plus.
// Repère d'un module : x le long du toit, y vers la gauche, z vers le haut ; dans la forge (formes.js), le haut est +Y et la gauche -Z.
import { enregistre } from './atelier.js';
import { boite, enGeometrie, forme, lame, latte } from './formes.js';

const ACIER = 0x9aa1a6,
  GRIS = 0x6d747a,
  PANNEAU = 0x1b2436,
  CADRE = 0xb9bec2;

/** Ombrière : toit incliné de 6 degrés, large de 10 m, à 2,9 m du sol ; l'échelle donne la vraie largeur et la vraie hauteur.
 * appui : « centre », un poteau en V au milieu ; « portique », un poteau de chaque côté, l'allée passe dessous ; « rien », la suite d'un toit qui enjambe une allée. */
function ombriere(niveau, appui) {
  const L = 5,
    l = 10,
    h = 2.9,
    a = 0.1,
    dessous = z => h + 0.42 - Math.tan(a) * z, // sous-face du toit
    poteau = z => [lame(0.22, dessous(z) - 0.1, 0.22), { y: dessous(z) / 2 - 0.05, z, col: ACIER, m: 0.6, r: 0.5 }],
    P = [[latte(L, 0.06, l), { y: h + 0.5, rx: a, col: PANNEAU, r: 0.22, m: 0.35 }]],
    pieds = { centre: [0], portique: [-4.2, 4.2], rien: [] }[appui];
  for (const z of pieds) P.push(poteau(z));
  if (niveau < 2) {
    if (pieds.length) P.push([latte(0.16, 0.24, l * 0.92), { y: h + 0.3, rx: a, col: ACIER, m: 0.6, r: 0.5 }]);
    for (const z of [-4.6, -1.6, 1.6, 4.6]) P.push([latte(L, 0.1, 0.1), { y: dessous(z), z, col: GRIS, m: 0.5 }]); // pannes sous les panneaux
  }
  if (niveau < 1) {
    if (appui === 'centre') for (const s of [-1, 1]) P.push([latte(0.14, 0.14, 2.6), { y: h - 0.45, z: s * 1.15, rx: -s * 0.55, col: ACIER, m: 0.6, r: 0.5 }]);
    for (let k = -4; k <= 4; k++) P.push([latte(L, 0.03, 0.035), { y: h + 0.54 - Math.tan(a) * k * 1.1, z: k * 1.1, rx: a, col: CADRE, m: 0.6, r: 0.4 }]); // cadres des panneaux
    for (const x of [-1.25, 0, 1.25]) P.push([latte(0.035, 0.03, l), { x, y: h + 0.54, rx: a, col: CADRE, m: 0.6, r: 0.4 }]);
    for (const z of pieds) P.push([boite(0.5, 0.35, 0.5, 0.04), { y: 0.17, z, col: 0xb4afa5, r: 0.95, grain: 'beton' }]); // plot de béton
  }
  return enGeometrie(peinte(forme(P)));
}

/** Un chariot, vu de côté : cage de fil, poignée de couleur. */
const chariot = (x, fin) =>
  fin
    ? [
        [latte(0.75, 0.42, 0.5), { x, y: 0.72, col: 0xa9afb3, m: 0.7, r: 0.4 }],
        [latte(0.7, 0.05, 0.46), { x, y: 0.28, col: 0x8b9196, m: 0.7, r: 0.4 }],
        [latte(0.05, 0.06, 0.52), { x: x - 0.42, y: 1.0, col: 0xc33028, teinte: 1, r: 0.5 }],
      ]
    : [[latte(0.8, 0.55, 0.5), { x, y: 0.62, col: 0x9aa0a4, m: 0.6, r: 0.45 }]];

/** Abri à chariots : 4,8 m sur 2,4 m, toit transparent bombé, deux files de chariots emboîtés, barres de guidage. */
function abri(niveau) {
  const P = [];
  if (niveau < 2) for (const s of [-1, 1]) for (const x of [-2.2, 0, 2.2]) P.push([lame(0.07, 2.15, 0.07), { x, y: 1.07, z: s * 1.15, col: 0x7c848a, m: 0.6, r: 0.5 }]);
  else P.push([lame(4.4, 2.1, 0.05), { y: 1.05, z: 1.15, col: 0xaab4b9, r: 0.4 }]);
  for (const [z, y, rx] of [
    [-0.62, 2.28, -0.2],
    [0.62, 2.28, 0.2],
  ])
    P.push([latte(4.8, 0.05, 1.32), { y, z, rx, col: 0xc9d6dc, r: 0.25, m: 0.1 }]);
  if (niveau < 2) {
    for (const s of [-1, 1]) for (const y of [0.45, 0.95]) P.push([latte(4.5, 0.05, 0.05), { y, z: s * 1.12, col: 0x9aa1a6, m: 0.7, r: 0.4 }]);
    P.push([latte(4.5, 0.05, 0.05), { y: 0.5, col: 0x9aa1a6, m: 0.7, r: 0.4 }], [latte(0.05, 0.5, 2.2), { x: -2.36, y: 1.9, col: 0xf0efe9, r: 0.5 }]);
    const n = niveau ? 4 : 9;
    for (const [z, k0] of [
      [-0.56, 0],
      [0.56, 3],
    ])
      for (let k = k0; k < n; k++) for (const [g, o] of chariot(-1.7 + k * (niveau ? 0.8 : 0.36), !niveau)) P.push([g, { ...o, z }]);
  } else P.push([latte(3.4, 0.7, 1.7), { y: 0.55, col: 0x8d9499, m: 0.4, r: 0.6 }]);
  return enGeometrie(peinte(forme(P)));
}

/** La teinte de l'objet s'applique là où l'alpha vaut 255 (même règle que la bibliothèque). */
function peinte(f) {
  for (let i = 0; i < f.tein.length; i++) f.col[i * 4 + 3] = f.tein[i] * 255;
  return f;
}

const OMBRIERES = { ombriere: 'centre', ombriere_portique: 'portique', ombriere_toit: 'rien' };

/** À appeler une fois, après la lecture de la bibliothèque et avant la création du lot. */
export function prepare() {
  for (const [nom, appui] of Object.entries(OMBRIERES))
    enregistre(
      nom,
      [0, 1, 2].map(k => ombriere(k, appui)),
    );
  enregistre('abri_chariots', [0, 1, 2].map(abri));
}

/** Objets du générateur (decor_parkings.py) → pièces de la bibliothèque. Ombrière : p = largeur entière du toit + hauteur / 10 ; cap = le long du toit. */
export const GENRES_PARKING = {
  ...Object.fromEntries(
    Object.keys(OMBRIERES).map(nom => [
      nom,
      (m, p) => {
        const large = Math.floor(p),
          haut = Math.max(2.2, (p - large) * 10);
        m(nom, { e: [1, haut / 3.4, large / 10], loin: 1.4 });
      },
    ]),
  ),
  abri_chariots: m => m('abri_chariots'),
};
