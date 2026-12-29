// Domaine Panneaux et décor : mobilier urbain, terrasses, plage, bateaux, pylônes et câbles, éoliennes, monuments ; branche aussi clôtures, terrains, voitures garées, feux et éclairage.
// Données : b.meta.decor (generateur/decor.py). Chaque objet du générateur devient une ou plusieurs pièces de la bibliothèque (atelier.js) posées dans le lot commun (lots.js).
import * as THREE from 'three';
import { Tas } from './tuiles.js';
import { charge, geometrie } from './atelier.js';
import { lots } from './lots.js';
import { affiche } from './enseignes.js';
import { clotures, rangeClotures, seuil, ECART } from './clotures.js';
import { traces, equipe } from './terrains.js';
import { garees } from './garees.js';
import { lumieres } from './lumieres.js';
import { GENRES_PARKING, prepare as piecesParking } from './parkings.js';
import { hausse, surTrottoir } from '../vehicules/bas_cote.js';

// visibles de loin : posés dès que le bloc est chargé, les autres avec leur tuile de 250 m
const LOIN = new Set(
  'pylone poteau antenne cheminee chateau_eau eolienne pylone_cable gare_cable siege cabine projecteur voilier vedette barque ponton phare phare_carre feu_port lydia tour_solaire croix_canigou mat_toit'.split(' '),
);
const TOILES = [
    [196, 52, 44],
    [232, 222, 198],
    [48, 92, 138],
    [226, 172, 52],
    [62, 118, 96],
    [218, 118, 62],
    [238, 236, 230],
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
    [32, 58, 92],
    [150, 32, 36],
    [40, 110, 150],
    [228, 224, 212],
    [44, 52, 58],
    [58, 128, 112],
  ],
  CATALANES = [
    [206, 58, 40],
    [40, 110, 170],
    [58, 140, 92],
    [236, 232, 222],
    [30, 84, 140],
  ],
  TISSUS = [
    [226, 224, 216],
    [58, 84, 124],
    [178, 58, 52],
    [94, 128, 96],
    [222, 178, 92],
    [120, 150, 176],
    [44, 48, 56],
    [206, 140, 150],
  ],
  LAQUES = [
    [66, 72, 77],
    [232, 230, 222],
    [58, 88, 74],
    [96, 74, 58],
    [142, 146, 146],
    [70, 96, 124],
  ],
  ENGINS = [
    [178, 40, 38],
    [38, 66, 104],
    [226, 222, 210],
    [40, 44, 48],
    [64, 124, 110],
    [214, 164, 60],
  ];
const pioche = (L, p) => L[Math.floor(Math.abs(p) * 997) % L.length];
/** Nombre entre 0 et 1 tiré de la position : le même à chaque visite. */
const tire = (x, y, n = 0) => {
  const s = Math.sin(x * 12.9898 + y * 78.233 + n * 37.719) * 43758.5453;
  return s - Math.floor(s);
};

/** Une table de terrasse, ses clients et parfois son parasol. h(n) : tirages. */
function terrasse(m, p, h, toile) {
  const grande = h(1) > 0.62;
  m(grande ? 'cafe_grande' : 'cafe_table', { teinte: h(2) < 0.7 ? toile : [92, 74, 58] });
  if (p) m('parasol_cafe', { teinte: toile, dy: grande ? 0 : 0.55, dx: grande ? 0.75 : 0 });
  const places = grande
    ? [
        [-0.33, 0.66, -Math.PI / 2],
        [0.33, 0.66, -Math.PI / 2],
        [-0.33, -0.66, Math.PI / 2],
        [0.33, -0.66, Math.PI / 2],
      ]
    : [
        [0.66, 0, Math.PI],
        [-0.66, 0, 0],
      ];
  if (h(3) > 0.68) return; // table libre
  places.forEach(([dx, dy, c], i) => {
    if (h(10 + i) < 0.7) m(['assis_homme', 'assis_femme', 'assis_age', 'assis_femme', 'assis_enfant'][Math.floor(h(20 + i) * 5)], { dx: dx * 1.05, dy: dy * 1.05, c, teinte: pioche(TISSUS, h(30 + i)) });
  });
}
/** Entrée de jardin : deux piliers, un portail, une boîte aux lettres. Le style change d'une maison à l'autre. */
function entree(m, p, h, vantaux) {
  const k = h(1),
    pilier = k < 0.36 ? 'pilier_dalle' : k < 0.56 ? 'pilier_pointe' : k < 0.7 ? 'pilier_pierre' : k < 0.86 ? 'pilier_boule' : 'pilier_tuile',
    laque = LAQUES[Math.floor(h(2) ** 1.4 * 6)],
    g = h(3);
  for (const dy of [-1.77, 1.77]) m(pilier, { dy, teinte: ENDUITS[(p | 0) % 6], c: h(4) * 0.02 });
  if (vantaux) m(g < 0.3 ? 'portail_plein' : g < 0.62 ? 'portail_barreaux' : g < 0.82 ? 'portail_fer' : 'portail_bois', { teinte: g >= 0.82 && h(5) < 0.6 ? [150, 108, 70] : laque });
  if (h(6) < 0.7) m('boite_lettres', { dx: 0.2, dy: 1.77, dz: 0.95, teinte: h(7) < 0.5 ? laque : [226, 224, 216] });
}
/** Portillon de jardin (generateur/decor_acces.py) : 1,15 m de passage. p : teinte du mur, plus 6 dans une clôture légère, qui n'a pas de piliers maçonnés. */
function portillon(m, p, h) {
  const pilier = h(1) < 0.6 ? 'pilier_dalle' : 'pilier_pointe';
  if (p < 6) for (const dy of [-0.78, 0.78]) m(pilier, { dy, teinte: ENDUITS[(p | 0) % 6], e: [0.85, 0.9, 0.85] });
  m(h(2) < 0.5 ? 'portail_barreaux' : h(2) < 0.75 ? 'portail_plein' : 'portail_fer', { e: [1, 0.95, 0.37], teinte: LAQUES[Math.floor(h(3) ** 1.4 * 6)] });
  if (p < 6 && h(4) < 0.5) m('boite_lettres', { dx: 0.18, dy: 0.78, dz: 0.95, teinte: [226, 224, 216] });
}
function plage(m, p, h) {
  const t = pioche(TOILES, p);
  m('parasol_plage', { teinte: t, penche: (h(1) - 0.5) * 0.16, c: h(2) * 6 });
  const k = h(3);
  if (k < 0.55) m('allonge', { dx: 0.5, dy: 1.0, c: h(4) * 0.8, teinte: pioche(TISSUS, h(5)) });
  if (k > 0.35) m('serviette', { dx: -0.4, dy: -1.1, c: h(6) * 0.7, teinte: pioche(TOILES, h(7)) });
  if (h(8) < 0.2) m('transat', { dx: 1.2, dy: -2.2, c: h(9), teinte: pioche(TOILES, h(10)) });
  if (h(11) < 0.14) m('chateau_sable', { dx: 2.4, dy: 0.6 });
}

/** Du genre du générateur aux pièces. m(nom, { dx, dy, dz, c, e, teinte }) pose une pièce, décalée dans le repère de l'objet. */
const GENRES = {
  ...GENRES_PARKING,
  pylone(m, p) {
    m('pylone', { e: p });
    for (const s of [-1, 1])
      for (const [f, e] of [
        [0.93, 0.115],
        [0.8, 0.15],
        [0.67, 0.13],
      ])
        m('isolateur', { dy: -s * e * p, dz: p * f - 1.6, loin: 1 });
  },
  poteau: (m, p) => m(p < 0.5 ? 'poteau_beton' : 'poteau_bois'),
  antenne(m, p) {
    const l = p * (p > 40 ? 0.8 : 1.3);
    m('antenne', { e: [l, p, l] });
    if (p < 60) m('panneaux_antenne', { dz: p });
  },
  cheminee: (m, p) => m('cheminee', { e: p }),
  chateau_eau(m, p, h, x, y, cap) {
    const r = Math.min(11, Math.max(3.5, cap)); // rond : le générateur met son rayon à la place du cap, et p est sa hauteur
    m('chateau_eau', { e: [r, p || 25, r] });
  },
  eolienne: (m, p) => m('eolienne', { e: p / 78 }),
  pylone_cable(m, p) {
    m('pylone_cable', { e: [1, p, 1] });
    m('bras_cable', { dz: p - 0.3 });
  },
  projecteur(m, p) {
    m('projecteur', { e: [1, p, 1] });
    m('tete_projecteur', { dz: p + 0.1 });
  },
  voilier: (m, p) => m('voilier', { teinte: pioche(COQUES, p), e: 0.85 + ((p * 7) % 1) * 0.3 }),
  vedette: (m, p) => m('vedette', { teinte: pioche(COQUES, p), e: 0.85 + ((p * 7) % 1) * 0.3 }),
  barque: (m, p, h) => m(h(1) < 0.22 ? 'barque_voile' : 'barque', { teinte: pioche(CATALANES, p) }),
  barque_sable: (m, p) => m('barque', { teinte: pioche(CATALANES, p), dz: 0.42 }),
  lydia: (m, p) => m('lydia', { e: p / 91 }),
  tour_solaire: (m, p) => m('tour_solaire', { e: p / 101 }),
  ponton: (m, p) => m('ponton', { e: [p, 1, 1] }),
  tombe: (m, p) => m(p > 0.62 ? 'tombe_croix' : 'tombe', { teinte: pioche(GRANITS, p) }),
  terrasse: (m, p, h, x, y) => terrasse(m, p, h, pioche(TOILES, Math.floor(x / 14) * 0.37 + Math.floor(y / 14) * 0.61)),
  parasol: plage,
  serviettes: (m, p, h) => m(h(1) < 0.5 ? 'serviette' : 'allonge', { teinte: pioche(h(1) < 0.5 ? TOILES : TISSUS, p), c: h(2) }),
  feu(m, p) {
    m('feu', { c: Math.PI }); // cap = sens de marche du conducteur, les lanternes lui font face
    if (p) m('feu_potence', { c: Math.PI });
  },
  portail: (m, p, h) => entree(m, p, h, true),
  piliers: (m, p, h) => entree(m, p, h, false),
  portillon,
  sculpture: (m, p) => m(['sculpture', 'sculpture_pierre', 'sculpture_acier', 'statue'][p | 0]),
  phare: (m, p) => m('phare_rond', { e: p / 21, teinte: [178, 44, 38] }),
  phare_carre: (m, p) => m('phare_bear', { e: p / 27 }),
  feu_port: (m, p) => m('feu_port', { teinte: p > 0.5 ? [190, 36, 32] : [36, 122, 74] }),
  banc(m, p, h) {
    m('banc');
    if (h(1) < 0.3) m(h(2) < 0.5 ? 'assis_age' : 'assis_femme', { dx: 0.02, dy: h(3) * 0.8 - 0.4, dz: 0.01, teinte: pioche(TISSUS, h(4)) });
  },
  velo: (m, p, h) => m('velo', { teinte: pioche(ENGINS, h(1)), penche: 0 }),
  arceaux(m, p, h) {
    // rangée occupée en partie
    m('arceaux');
    for (let i = 0; i < 4; i++) if (h(i) < 0.6) m('velo', { dy: -1.2 + i * 0.75, dx: 0.1, c: h(i + 9) * 0.1, teinte: pioche(ENGINS, h(i + 5)) });
  },
  scooter: (m, p, h) => m('scooter', { teinte: pioche(ENGINS, h(1)) }),
  etal(m, p, h) {
    m(p < 0.6 ? 'etal' : 'etal_tissus', { teinte: pioche(TOILES, h(1)) });
    m('vendeur', { dx: -0.95, dy: h(2) - 0.5, teinte: pioche(TISSUS, h(3)) });
  },
  pot: (m, p) => m(['pot_fleurs', 'pot_olivier', 'pot_boule'][p | 0] || 'pot_fleurs'),
};

/** Pose un objet du générateur : cle = tuile ou bloc qui le possède, (x, y) absolus. */
function pose(L, cle, g, x, y, z, cap, p) {
  const co = Math.cos(cap),
    si = Math.sin(cap),
    m = (nom, { dx = 0, dy = 0, dz = 0, c = 0, ...o } = {}) => L.pose(cle, nom, x + co * dx - si * dy, y + si * dx + co * dy, z + dz, cap + c, o);
  if (GENRES[g]) GENRES[g](m, p, n => tire(x, y, n), x, y, cap);
  else m(g);
}

/** Altitude où poser un objet du générateur : sur le trottoir dessiné. Un portail, au ras du trottoir, monte comme la clôture qui le touche : il regarde la rue, on lit le trottoir devant lui. */
export function piedDessine(M, g, x, y, z, cap) {
  if (g !== 'portail' && g !== 'piliers' && g !== 'portillon') return surTrottoir(M, x, y, z);
  return z + hausse(M.basCote?.(x + Math.cos(cap) * ECART, y + Math.sin(cap) * ECART, z) - z);
}

export async function init(J) {
  const T = J.objets && J.objets.tuiles;
  if (!T) return;
  await charge();
  piecesParking();
  const M = T.M,
    sol = J.monde.solEn,
    L = (J.objets.lots = lots(J, M));
  J.objets.garees = garees(J);
  J.objets.lumieres = lumieres(J, M);
  J.objets.bilan = () => bilan(J);
  const mFils = new THREE.LineBasicMaterial({ color: 0x2f3437, transparent: true, opacity: 0.55, fog: true });
  mFils.userData.partage = true;
  const rotor = geometrie('rotor', 1),
    rotors = (J.objets.rotors = new Set()),
    grands = (J.objets.traces = new Map()); // bloc → lignes et câbles, cachés au loin

  T.indexeur(function* (b) {
    const D = b.meta.decor;
    if (!D) return;
    rangeClotures(b, T);
    yield;
    const sols = new Tas('meubles'),
      E = [],
      lampes = [],
      loin = [];
    let n = 0;
    for (const [g, ref] of Object.entries(D.o || {})) {
      const a = b.tab(ref),
        lampe = g.startsWith('lamp_');
      for (let i = 0; i < a.length; i += 5) {
        const o = [g, a[i], a[i + 1], a[i + 2], a[i + 3], a[i + 4]];
        if (LOIN.has(g)) {
          pose(L, b, g, b.x0 + o[1], b.y0 + o[2], o[3], o[4], o[5]);
          if (g === 'eolienne') E.push(o);
          if (++n % 60 === 0) yield;
        } else {
          o[3] = piedDessine(J.monde, g, b.x0 + o[1], b.y0 + o[2], o[3], o[4]); // avant les halos et les lanternes, qui lisent le même tableau
          T.ranger(b, 'mob', o[1], o[2], o);
          if (++n % 200 === 0) yield;
          if (lampe) lampes.push(o);
          if (g === 'feu') J.objets.lumieres.feu(b, o);
        }
      }
      yield;
    }
    traces(b, sols, sol);
    yield;
    for (const t of D.terrains || []) if (!['athle', 'piste'].includes(t[0])) T.ranger(b, 'terrains', t[1], t[2], t);
    if (sols.idx.n) {
      const m = new THREE.Mesh(sols.geometrie(), M.meubles);
      m.name = 'tracés';
      m.receiveShadow = J.qualite.ombres;
      m.matrixAutoUpdate = false;
      b.groupe.add(m);
      loin.push(m);
    }
    yield;
    if (D.fils) {
      const f = fils(b.tab(D.fils), mFils, J.qualite.niveau < 2 ? 5 : 10);
      b.groupe.add(f);
      loin.push(f);
    }
    grands.set(b, loin);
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
    if (lampes.length) J.objets.lumieres.lampes(b, lampes);
    if (D.voitures) J.objets.garees.ajoute(b, b.tab(D.voitures));
  });
  J.monde.surDecharge(b => {
    for (const r of rotors) if (r.userData.b === b) rotors.delete(r);
    grands.delete(b);
    L.retire(b);
    J.objets.garees.retire(b);
    J.objets.lumieres.retire(b);
  });
  T.surRetrait(t => L.retire(t));

  T.batisseur(function* (t) {
    yield* clotures(t, J.monde, J.qualite.niveau ? L : null);
    let n = 0;
    for (const [g, x, y, z, cap, p] of t.elements('mob')) {
      pose(L, t, g, t.b.x0 + x, t.b.y0 + y, z, cap, p);
      if (g === 'portail') seuil(t, J.monde, x, y, z, cap);
      else if (g === 'portillon') seuil(t, J.monde, x, y, z, cap, 0.62);
      if (g === 'sucette' || g === 'morris') affiches(t, g, x - t.u0, y - t.v0, z, cap);
      if (++n % 60 === 0) yield;
    }
    for (const d of t.elements('terrains')) {
      equipe(t, d, sol);
      yield;
    }
    if (t.mort) L.retire(t);
  });
}
/** Affiches des caissons (deux faces) et des colonnes (trois). */
function affiches(t, g, x, y, z, cap) {
  const n = Math.floor(tire(x, y) * 60);
  if (g === 'sucette') for (const [k, a] of [[0, 0], [1, Math.PI]]) t.plaque(affiche(n + k), x + Math.cos(cap + a) * 0.1, y + Math.sin(cap + a) * 0.1, z + 0.7, cap + a, { ep: 0.01, dos: false });
  else for (let k = 0; k < 3; k++) {
    const a = cap + (k * 2 * Math.PI) / 3;
    t.plaque(affiche(n + k, 0.84, 1.26), x + Math.cos(a) * 0.6, y + Math.sin(a) * 0.6, z + 0.95, a, { ep: 0.01, dos: false });
  }
}

/** Part du domaine dans l'image : à lire dans la console pendant les essais. */
function bilan(J) {
  const O = J.objets,
    q = { ...O.lots.bilan(), tuiles: 0, appels_tuiles: 0, garees: O.garees.bilan() };
  for (const t of O.tuiles.toutes.values()) {
    q.tuiles++;
    t.groupe.traverse(o => {
      if (!o.isMesh || !o.visible) return;
      q.appels_tuiles++;
      const n = o === t.mPlaques ? 'plaques' : o === t.mMurs ? 'murs' : 'ajours';
      q[n] = (q[n] || 0) + Math.min(o.geometry.index.count, o.geometry.drawRange.count) / 3;
    });
  }
  return q;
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
let prochain = 0;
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
  if (t > prochain) {
    // lignes des terrains et câbles : invisibles à plus de quelques centaines de mètres
    prochain = t + 500;
    const S = J.joueur,
      R = J.qualite.tactile ? 350 : 600;
    for (const [b, L] of J.objets.traces) {
      const d = Math.hypot(Math.max(b.x0 - S.x, 0, S.x - b.x0 - 2000), Math.max(b.y0 - S.y, 0, S.y - b.y0 - 2000), (S.hauteurSol || 0) * 0.6);
      for (const o of L) o.visible = d < R;
    }
  }
  J.objets.lots.maj(t);
  J.objets.garees.maj(t);
  J.objets.lumieres.maj(dt, t);
}
