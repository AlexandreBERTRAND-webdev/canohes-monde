// Petites formes 3D fusionnées en une seule géométrie à couleurs par sommet : véhicules de secours, piétons, wagons.
import * as THREE from 'three';
const M = new THREE.Matrix4(),
  E = new THREE.Euler(),
  C = new THREE.Color();

export class Forme {
  constructor() {
    this.pos = [];
    this.nor = [];
    this.col = [];
    this.peint = [];
  }
  // geo : géométrie three.js ; couleur : 0xrrggbb ; peint : 1 si la couleur d'instance s'applique
  ajoute(geo, couleur, x = 0, y = 0, z = 0, peint = 0, rot = null) {
    if (rot) M.makeRotationFromEuler(E.set(...rot));
    else M.identity();
    const e = M.elements,
      P = geo.attributes.position.array,
      N = geo.attributes.normal.array,
      I = geo.index?.array,
      n = I ? I.length : P.length / 3,
      { r, g, b } = C.set(couleur);
    for (let k = 0; k < n; k++) {
      const i = (I ? I[k] : k) * 3,
        a = P[i],
        c = P[i + 1],
        d = P[i + 2],
        u = N[i],
        v = N[i + 1],
        w = N[i + 2];
      this.pos.push(e[0] * a + e[4] * c + e[8] * d + x, e[1] * a + e[5] * c + e[9] * d + y, e[2] * a + e[6] * c + e[10] * d + z);
      this.nor.push(e[0] * u + e[4] * v + e[8] * w, e[1] * u + e[5] * v + e[9] * w, e[2] * u + e[6] * v + e[10] * w);
      this.col.push(r, g, b);
      this.peint.push(peint);
    }
    return this;
  }
  // caisse aux arêtes adoucies : profil (x, y) extrudé en largeur, avec un chanfrein
  profil(points, larg, chanfrein, couleur, peint = 0, y = 0) {
    const s = new THREE.Shape(points.map(p => new THREE.Vector2(p[0], p[1]))),
      g = new THREE.ExtrudeGeometry(s, {
        depth: larg - 2 * chanfrein,
        bevelEnabled: true,
        bevelThickness: chanfrein,
        bevelSize: chanfrein,
        bevelSegments: 2,
        curveSegments: 4,
      });
    return this.ajoute(g, couleur, 0, y, -(larg - 2 * chanfrein) / 2, peint);
  }
  boite(l, h, p, couleur, x, y, z, peint = 0) {
    return this.ajoute(new THREE.BoxGeometry(l, h, p), couleur, x, y, z, peint);
  }
  geometrie() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('peint', new THREE.Float32BufferAttribute(this.peint, 1));
    g.computeBoundingSphere();
    return g;
  }
}

// Matériau commun : couleur du sommet, multipliée par la couleur d'instance là où « peint » vaut 1
let commun = null;
export function matiere() {
  if (commun) return commun;
  const m = (commun = new THREE.MeshLambertMaterial({ vertexColors: true }));
  m.userData.partage = true;
  m.customProgramCacheKey = () => 'trafic';
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float peint;').replace(
      '#include <color_vertex>',
      `
    vColor = vec4( color, 1.0 );
    #ifdef USE_INSTANCING_COLOR
      vColor.rgb = mix( color, color * instanceColor, peint );
    #endif`,
    );
  };
  return m;
}

const VITRE = 0x26313a,
  PNEU = 0x1b1b1d,
  JANTE = 0xb9bec4;
function roues(f, xs, voie, rayon, larg = 0.2) {
  for (const x of xs)
    for (const s of [-1, 1]) {
      f.ajoute(new THREE.CylinderGeometry(rayon, rayon, larg, 14), PNEU, x, rayon, (s * voie) / 2, 0, [Math.PI / 2, 0, 0]);
      f.ajoute(new THREE.CylinderGeometry(rayon * 0.58, rayon * 0.58, larg + 0.02, 10), JANTE, x, rayon, (s * voie) / 2, 0, [Math.PI / 2, 0, 0]);
    }
}
function feux(f, x, l, y, arriere = -x) {
  for (const s of [-1, 1]) {
    f.boite(0.06, 0.14, 0.32, 0xfff6d8, x, y, s * l);
    f.boite(0.06, 0.16, 0.26, 0xb01018, arriere, y + 0.05, s * l);
  }
}

// Véhicules de secours, si le domaine Véhicules ne fournit pas le modèle
export function vehicule(id) {
  const f = new Forme(),
    B = 0xffffff;
  if (id === 'bus' || id === 'camion') {
    const L = id === 'bus' ? 11.8 : 8.4;
    if (id === 'bus') {
      f.profil(
        [
          [-5.8, 0.45],
          [5.75, 0.45],
          [5.85, 1.5],
          [5.6, 3.1],
          [-5.8, 3.1],
        ],
        2.5,
        0.08,
        B,
        1,
      );
      f.boite(11.0, 1.0, 2.52, VITRE, 0, 2.05, 0);
      f.boite(0.1, 1.5, 2.1, VITRE, 5.8, 2.1, 0);
      f.boite(11.7, 0.28, 2.53, 0xc8102e, 0, 1.05, 0);
    } else {
      f.profil(
        [
          [1.9, 0.55],
          [4.15, 0.55],
          [4.2, 1.5],
          [3.9, 2.75],
          [1.9, 2.8],
        ],
        2.4,
        0.08,
        B,
        1,
      );
      f.boite(0.12, 0.8, 2.1, VITRE, 4.05, 2.05, 0);
      f.boite(1.0, 0.7, 2.44, VITRE, 3.2, 2.1, 0);
      f.boite(5.9, 2.5, 2.5, 0xe9e9e4, -1.25, 2.15, 0);
      f.boite(6, 0.3, 1.2, 0x33363a, -1.2, 0.7, 0);
    }
    roues(f, id === 'bus' ? [3.4, -2.6] : [3.0, -1.9, -3.1], 2.1, 0.49, 0.3);
    feux(f, L / 2, 0.95, 0.85);
    return f.geometrie();
  }
  if (id === 'moto') {
    f.boite(1.3, 0.35, 0.28, B, 0, 0.72, 0, 1);
    f.ajoute(new THREE.CapsuleGeometry(0.2, 0.5, 3, 8), 0x23262b, -0.1, 1.2, 0, 0, [0, 0, -0.35]);
    f.ajoute(new THREE.SphereGeometry(0.17, 10, 8), 0xd8dde2, 0.12, 1.62, 0);
    for (const x of [0.72, -0.72]) f.ajoute(new THREE.CylinderGeometry(0.31, 0.31, 0.12, 14), PNEU, x, 0.31, 0, 0, [Math.PI / 2, 0, 0]);
    feux(f, 0.85, 0, 0.85);
    return f.geometrie();
  }
  const V = { citadine: [4.05, 1.75, 1.46], berline: [4.58, 1.8, 1.43], camionnette: [5.3, 1.98, 2.3] }[id] || [4.05, 1.75, 1.46],
    [l, w, h] = V,
    d = l / 2,
    c = h * 0.56;
  if (id === 'camionnette') {
    f.profil(
      [
        [-d + 0.08, 0.35],
        [d - 0.05, 0.35],
        [d - 0.03, 0.95],
        [d - 0.75, 1.2],
        [d - 1.5, h - 0.08],
        [-d + 0.08, h - 0.08],
      ],
      w,
      0.07,
      B,
      1,
    );
    f.profil(
      [
        [d - 1.35, 1.25],
        [d - 0.82, 1.28],
        [d - 1.5, h - 0.2],
        [d - 2.3, h - 0.2],
        [d - 2.3, 1.25],
      ],
      w + 0.02,
      0.02,
      VITRE,
    );
  } else {
    f.profil(
      [
        [-d + 0.07, 0.3],
        [d - 0.08, 0.3],
        [d - 0.04, 0.62],
        [d - 0.3, c - 0.08],
        [d - 1.15, c + 0.02],
        [-d + 0.12, c + 0.04],
      ],
      w,
      0.08,
      B,
      1,
    );
    f.profil(
      [
        [-d + 0.25, c],
        [d - 1.05, c],
        [d - 1.85, h - 0.1],
        [-d + 0.85, h - 0.08],
      ],
      w - 0.22,
      0.06,
      VITRE,
    );
    f.profil(
      [
        [-d + 0.88, h - 0.12],
        [d - 1.9, h - 0.13],
        [d - 2.0, h - 0.06],
        [-d + 1.0, h - 0.05],
      ],
      w - 0.3,
      0.05,
      B,
      1,
    );
  }
  roues(f, [d * 0.62, -d * 0.6], w - 0.2, 0.31);
  feux(f, d - 0.05, w / 2 - 0.32, 0.66);
  f.boite(0.05, 0.12, 0.5, 0xf4f4f0, -d + 0.02, 0.5, 0);
  return f.geometrie();
}

// Piéton : corps (tête, buste, bras) et jambe, pieds à y = 0, regard vers +X
export function pieton() {
  const corps = new Forme(),
    jambe = new Forme();
  corps
    .ajoute(new THREE.CapsuleGeometry(0.17, 0.36, 4, 10), 0xffffff, 0, 1.17, 0, 1)
    .ajoute(new THREE.SphereGeometry(0.125, 12, 10), 0xd9a684, 0.01, 1.6, 0)
    .ajoute(new THREE.SphereGeometry(0.132, 12, 8, 0, 6.3, 0, 1.7), 0x3a2a1e, -0.012, 1.615, 0);
  for (const s of [-1, 1]) {
    corps.ajoute(new THREE.CapsuleGeometry(0.05, 0.42, 3, 7), 0xffffff, s * 0.03, 1.14, s * 0.225, 1, [s * 0.06, 0, s * 0.16]);
    corps.ajoute(new THREE.SphereGeometry(0.05, 6, 5), 0xd9a684, s * 0.075, 0.88, s * 0.24);
  }
  jambe
    .ajoute(new THREE.CapsuleGeometry(0.075, 0.62, 3, 8), 0xffffff, 0, -0.41, 0, 1)
    .ajoute(new THREE.BoxGeometry(0.24, 0.08, 0.1), 0x2a2522, 0.05, -0.82, 0);
  return { corps: corps.geometrie(), jambe: jambe.geometrie() };
}
