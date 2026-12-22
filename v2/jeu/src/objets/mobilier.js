// Domaine Panneaux et décor : mobilier urbain, clôtures, terrains, pylônes et câbles, éoliennes, bateaux, voitures garées, feux et éclairage de nuit.
// Données : b.meta.decor (generateur/decor.py). Près du joueur : tuiles de 250 m (tuiles.js). De loin : un maillage par bloc pour les grands objets, un pour les câbles.
import * as THREE from 'three';
import { Tas } from './tuiles.js';
import { forme, tube, latte, enGeometrie } from './formes.js';
import { RUE } from './formes_rue.js';
import { LIEUX } from './formes_lieux.js';
import { MONUMENTS } from './monuments.js';
import { clotures, rangeClotures, vantail } from './clotures.js';
import { traces, equipe } from './terrains.js';
import { garees } from './garees.js';
import { lumieres } from './lumieres.js';

const ATELIER = { ...RUE, ...LIEUX, ...MONUMENTS },
  F = {};
/** Forme fabriquée à la première demande. */
export const objet = n => F[n] || (ATELIER[n] ? (F[n] = ATELIER[n]()) : null);

// visibles de loin : dans le maillage du bloc
const LOIN = new Set([
  'pylone',
  'poteau',
  'antenne',
  'cheminee',
  'chateau_eau',
  'eolienne',
  'pylone_cable',
  'gare_cable',
  'siege',
  'cabine',
  'projecteur',
  'voilier',
  'vedette',
  'barque',
  'ponton',
  'phare',
  'phare_carre',
  'croix_canigou',
  'mat_toit',
]);
const TOILES = [
    [200, 48, 40],
    [236, 226, 200],
    [46, 92, 142],
    [232, 178, 48],
    [58, 122, 96],
    [226, 120, 60],
    [240, 240, 236],
  ],
  GRANITS = [
    [142, 140, 142],
    [98, 96, 100],
    [186, 176, 166],
    [214, 208, 196],
    [120, 84, 80],
    [70, 72, 78],
  ],
  ENDUITS = [
    [233, 220, 195],
    [222, 203, 176],
    [241, 233, 217],
    [218, 186, 150],
    [230, 211, 192],
    [208, 197, 178],
  ],
  COQUES = [
    [246, 246, 242],
    [246, 246, 242],
    [240, 238, 228],
    [32, 58, 92],
    [246, 246, 242],
    [150, 32, 36],
  ],
  CATALANES = [
    [214, 60, 40],
    [40, 110, 170],
    [240, 190, 50],
    [56, 140, 90],
    [236, 236, 228],
  ];
const pioche = (L, p) => L[Math.floor(Math.abs(p) * 997) % L.length];

/** Pose un objet et ses accessoires. T : tas, (x, y) déjà ramenés au repère du tas. */
function pose(T, g, x, y, z, cap, p) {
  const m = (n, o, dz = 0, c = cap) => T.ajoute(objet(n), x, y, z + dz, c, o);
  switch (g) {
    case 'pylone':
      m('pylone', { e: p });
      for (const s of [-1, 1])
        for (const [f, e] of [
          [0.93, 0.115],
          [0.8, 0.15],
          [0.67, 0.13],
        ])
          T.ajoute(objet('isolateur'), x + Math.sin(cap) * s * e * p, y - Math.cos(cap) * s * e * p, z + p * f - 1.6, cap);
      return;
    case 'poteau':
      return m(p < 0.5 ? 'poteau_beton' : 'poteau_bois');
    case 'antenne':
      m('antenne', { e: [p * (p > 40 ? 0.8 : 1.3), p, p * (p > 40 ? 0.8 : 1.3)] });
      return p < 60 ? m('panneaux_antenne', {}, p) : undefined;
    case 'cheminee':
      return m('cheminee', { e: p });
    case 'chateau_eau':
      return m('chateau_eau', { e: [p, 26, p] });
    case 'eolienne':
      return m('eolienne', { e: p / 78 });
    case 'pylone_cable':
      m('pylone_cable', { e: [1, p, 1] });
      return m('bras_cable', {}, p - 0.3);
    case 'gare_cable':
      return m('gare_cable');
    case 'projecteur':
      m('projecteur', { e: [1, p, 1] });
      return m('tete_projecteur', {}, p + 0.1);
    case 'voilier':
    case 'vedette':
      return m(g, { teinte: pioche(COQUES, p), e: 0.85 + ((p * 7) % 1) * 0.3 });
    case 'barque':
      return m(g, { teinte: pioche(CATALANES, p) });
    case 'ponton':
      return m(g, { e: [p, 1, 1] });
    case 'tombe':
      return m(p > 0.62 ? 'tombe_croix' : 'tombe', { teinte: pioche(GRANITS, p) });
    case 'terrasse':
      return m(p ? 'terrasse_parasol' : 'terrasse', { teinte: pioche(TOILES, Math.floor(x / 14) * 0.37 + Math.floor(y / 14) * 0.61) });
    case 'parasol':
    case 'serviettes':
      return m(g, { teinte: pioche(TOILES, p) });
    case 'feu':
      m('feu', {}, 0, cap + Math.PI);
      return p ? m('feu_potence', {}, 0, cap + Math.PI) : undefined; // cap = sens de marche du conducteur, les lanternes lui font face
    case 'portail':
    case 'piliers':
      return m(g, { teinte: ENDUITS[p | 0] || [206, 198, 182] });
    case 'sculpture':
      return m(['sculpture', 'sculpture_pierre', 'sculpture_acier', 'statue'][p | 0]);
    case 'phare':
      m('phare_fut', { e: [Math.max(1, p / 16), p, Math.max(1, p / 16)] });
      return m('phare_lanterne', {}, p);
    case 'phare_carre':
      m('phare_carre', { e: [1, p, 1] });
      return m('phare_lanterne', {}, p);
    case 'station':
    case 'pompes':
      return m(g, { teinte: [200, 40, 44] });
    default:
      if (objet(g)) m(g);
  }
}

export async function init(J) {
  const T = J.objets && J.objets.tuiles;
  if (!T) return;
  const M = T.M,
    sol = J.monde.solEn,
    hauteur = J.monde.hauteurEn;
  J.objets.garees = garees(J);
  J.objets.lumieres = lumieres(J, M);
  const mFils = new THREE.LineBasicMaterial({ color: 0x2f3437, transparent: true, opacity: 0.55, fog: true });
  mFils.userData.partage = true;
  const rotor = enGeometrie(objet('rotor')),
    petite = petiteLampe();
  rotor.userData.partage = true;
  const rotors = (J.objets.rotors = new Set());

  T.indexeur(function* (b) {
    const D = b.meta.decor;
    if (!D) return;
    rangeClotures(b, T);
    yield;
    const gros = new Tas('meubles'),
      E = [],
      L = [];
    let n = 0;
    for (const [g, ref] of Object.entries(D.o || {})) {
      const a = b.tab(ref),
        lampe = g.startsWith('lamp_');
      for (let i = 0; i < a.length; i += 5) {
        const o = [g, a[i], a[i + 1], a[i + 2], a[i + 3], a[i + 4]];
        if (LOIN.has(g)) {
          pose(gros, ...o);
          if (g === 'eolienne') E.push(o);
          if (++n % 40 === 0) yield;
        } else {
          T.ranger(b, 'mob', o[1], o[2], o);
          if (lampe) {
            L.push(o);
            if (g !== 'lamp_mur') gros.ajoute(petite[g], o[1], o[2], o[3], o[4]);
          }
          if (g === 'feu') J.objets.lumieres.feu(b, o);
        }
      }
      yield;
    }
    traces(b, gros, sol);
    yield;
    for (const t of D.terrains || []) if (!['athle', 'piste'].includes(t[0])) T.ranger(b, 'terrains', t[1], t[2], t);
    if (gros.idx.n) {
      const m = new THREE.Mesh(gros.geometrie(), M.meubles);
      m.name = 'mobilier';
      m.castShadow = m.receiveShadow = J.qualite.ombres;
      m.matrixAutoUpdate = false;
      b.groupe.add(m);
    }
    yield;
    if (D.fils) b.groupe.add(fils(b.tab(D.fils), mFils, J.qualite.niveau < 2 ? 6 : 12));
    yield;
    if (E.length) {
      const r = new THREE.InstancedMesh(rotor, M.meubles, E.length);
      r.name = 'mobilier';
      r.castShadow = J.qualite.ombres;
      r.userData = { E, b };
      r.frustumCulled = false;
      b.groupe.add(r);
      rotors.add(r);
    }
    if (L.length) J.objets.lumieres.lampes(b, L);
    if (D.voitures) J.objets.garees.ajoute(b, b.tab(D.voitures));
  });
  J.monde.surDecharge(b => {
    for (const r of rotors) if (r.userData.b === b) rotors.delete(r);
    J.objets.garees.retire(b);
    J.objets.lumieres.retire(b);
  });

  T.batisseur(function* (t) {
    yield* clotures(t, sol);
    let n = 0;
    for (const [g, x, y, z, cap, p] of t.elements('mob')) {
      const simple = g === 'portail' && t.niveau < 2;
      pose(t.meubles, simple ? 'piliers' : g, x - t.u0, y - t.v0, z, cap, p);
      if (simple) vantail(t, x - t.u0, y - t.v0, z, cap);
      if (++n % 25 === 0) yield;
    }
    for (const d of t.elements('terrains')) {
      equipe(t, d, sol);
      yield;
    }
  });
}

/** Lampadaire simplifié, plus mince que le vrai : il est caché dedans de près et prend le relais au loin. */
function petiteLampe() {
  const g = { col: 0x6d7579, r: 0.5 };
  return {
    lamp_av: forme([
      [tube(0.08, 0.045, 8.2, 4, true), g],
      [latte(1.9, 0.06, 0.2), { x: 1.0, y: 8.33, ...g }],
    ]),
    lamp_rue: forme([
      [tube(0.07, 0.035, 4.3, 4, true), { col: 0x3a4044, r: 0.5 }],
      [tube(0.09, 0.14, 0.4, 5), { y: 4.34, col: 0x8d8f88, r: 0.5 }],
    ]),
  };
}

/** Câbles : lignes en chaînette, n morceaux par portée. */
function fils(a, mat, n) {
  const P = new Float32Array((a.length / 8) * n * 6);
  let k = 0;
  for (let i = 0; i < a.length; i += 8)
    for (let j = 0; j < n; j++)
      for (const t of [j / n, (j + 1) / n]) {
        P[k++] = a[i] + (a[i + 3] - a[i]) * t;
        P[k++] = a[i + 2] + (a[i + 5] - a[i + 2]) * t - a[i + 6] * 4 * t * (1 - t);
        P[k++] = -(a[i + 1] + (a[i + 4] - a[i + 1]) * t);
      }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3));
  g.computeBoundingSphere();
  const l = new THREE.LineSegments(g, mat);
  l.name = 'fils';
  l.matrixAutoUpdate = false;
  return l;
}

const O = new THREE.Object3D();
O.rotation.order = 'YXZ';
export function maj(J, dt, t) {
  if (!J.objets || !J.objets.rotors) return;
  for (const r of J.objets.rotors) {
    const { E } = r.userData;
    E.forEach((o, i) => {
      const h = (o[5] || 78) / 78;
      O.position.set(o[1] + Math.cos(o[4]) * 4.1 * h, o[3] + 77.6 * h, -(o[2] + Math.sin(o[4]) * 4.1 * h));
      O.rotation.set(t * 0.0011 + i * 1.7, o[4], 0);
      O.scale.setScalar(h);
      O.updateMatrix();
      r.setMatrixAt(i, O.matrix);
    });
    r.instanceMatrix.needsUpdate = true;
  }
  J.objets.garees.maj(t);
  J.objets.lumieres.maj(dt, t);
}
