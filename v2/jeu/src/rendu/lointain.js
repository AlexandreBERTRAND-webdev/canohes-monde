// Domaine Lointain et ciel : relief de tout le département et de ses voisins jusqu'à l'horizon (J.sceneLoin), mer au large, raccord avec les blocs.
// Données : donnees/lointain.bin (deux grilles, 100 m et 500 m) et ses images. Maillage à niveaux de détail continus (CDLOD) : un seul appel de
// dessin, les sommets glissent d'un niveau à l'autre, donc pas de saut. J.lointain.solEn(x, y) donne l'altitude partout (undefined hors carte).
import * as THREE from 'three';
import { litConteneur } from './conteneur.js';
import { dans, decode, lis, texDetail, texHauteur, texImage, texNormale } from './lointain_donnees.js';
import { CASES, TERRE, matiere } from './lointain_matiere.js';
import { uniformesEau } from './eau.js';
import * as loinbati from './loinbati.js';

const COTE_BLOC = 2000,
  MAX = 1400; // carreaux dessinés au plus
const RACINE = 102400,
  NIVEAUX = 6; // 102,4 km à 3,2 km : mailles de 3,2 km à 100 m
const PORTEES = [8000, 11000, 18000, 32000]; // distance de la maille la plus fine, par niveau de qualité
const PERIODE = 46800; // multiple commun des périodes du grain et du détail, en m
const NEIGE = 1500; // altitude de la neige si l'option est choisie
const FOND = 1.2; // m sous la mer : l'eau y est déjà opaque
const G = { U: null, geo: null, zones: null, masque: null, fond: null, noeuds: 0, suivant: 0, raccord: 0, vu: '' };

// ── maillage ──
function carreauUnite() {
  const g = new THREE.InstancedBufferGeometry(),
    n = CASES + 1,
    tour = 4 * CASES,
    P = new Float32Array((n * n + tour) * 3),
    I = [];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) P.set([i / CASES, j / CASES, 0], (j * n + i) * 3);
  for (let j = 0; j < CASES; j++)
    for (let i = 0; i < CASES; i++) {
      const a = j * n + i;
      I.push(a, a + 1, a + n + 1, a, a + n + 1, a + n);
    }
  // jupe : le bord répété quelques mètres plus bas (z = 1). Entre un gros carreau de mer et un voisin plus fin, la courbure de la Terre ouvre des fentes d'un pixel, couleur du ciel
  const bord = k => [k, CASES + k * n, n * n - 1 - k, (CASES - k) * n]; // sud, est, nord, ouest, en tournant
  for (let k = 0; k < tour; k++) {
    const c = Math.floor(k / CASES),
      a = bord(k % CASES)[c],
      b = bord((k % CASES) + 1)[c],
      ta = n * n + k,
      tb = n * n + ((k + 1) % tour);
    P.set([P[a * 3], P[a * 3 + 1], 1], ta * 3);
    I.push(ta, tb, b, ta, b, a);
  }
  g.setAttribute('position', new THREE.BufferAttribute(P, 3));
  g.setIndex(I);
  g.setAttribute('carreau', new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(THREE.DynamicDrawUsage));
  g.instanceCount = 0;
  return g;
}

const cadre = new THREE.Frustum(),
  mp = new THREE.Matrix4(),
  boite = new THREE.Box3();

const plats = new Map();
/** Vrai si le carreau n'est que de la mer : il reste gros ; la jupe des carreaux cache les fentes avec un voisin plus fin. */
function enMer(x, y, cote) {
  const k = x + '/' + y + '/' + cote;
  if (plats.has(k)) return plats.get(k);
  const [p, l] = G.zones,
    z = x >= p.x0 && y >= p.y0 && x + cote <= p.x1 && y + cote <= p.y1 ? p : l,
    borne = (v, n) => Math.min(n - 1, Math.max(0, v));
  const i0 = borne(Math.floor((x - z.x0) / z.pas), z.nx),
    i1 = borne(Math.ceil((x + cote - z.x0) / z.pas), z.nx),
    j0 = borne(Math.floor((y - z.y0) / z.pas), z.ny),
    j1 = borne(Math.ceil((y + cote - z.y0) / z.pas), z.ny);
  let plat = true;
  for (let j = j0; plat && j <= j1; j++) for (let i = i0; plat && i <= i1; i++) if (z.H[j * z.nx + i] > 0.05) plat = false;
  plats.set(k, plat);
  return plat;
}
/** Vrai si tous les blocs au-dessus du carreau sont affichés : il est entièrement caché dessous. */
function couvert(x, y, cote) {
  const { t, x0, y0, n } = G.masque;
  for (let j = Math.floor(y / COTE_BLOC) - y0; j <= Math.ceil((y + cote) / COTE_BLOC) - y0; j++)
    for (let i = Math.floor(x / COTE_BLOC) - x0; i <= Math.ceil((x + cote) / COTE_BLOC) - x0; i++)
      if (i < 0 || j < 0 || i >= n || j >= n || !t.image.data[j * n + i]) return false;
  return true;
}

/** Choisit les carreaux visibles : fins près du joueur, deux fois plus gros à chaque doublement de la distance. */
function choisit(J, cam) {
  const F = J.monde.F,
    A = G.geo.getAttribute('carreau'),
    [, l] = G.zones;
  const ex = cam.position.x + F.x,
    ey = F.y - cam.position.z,
    ez = cam.position.y;
  const portee = PORTEES[J.qualite.niveau] * (J.qualite.echelleLoin || 1);
  mp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
  cadre.setFromProjectionMatrix(mp, THREE.WebGLCoordinateSystem, cam.reversedDepth);
  let n = 0;
  const visite = (x, y, cote, niv) => {
    const loin = Math.hypot(Math.max(Math.abs(x - ex), Math.abs(x + cote - ex)), Math.max(Math.abs(y - ey), Math.abs(y + cote - ey)));
    boite.min.set(x - F.x, -(loin * loin) / (2 * TERRE) - 120, -(y + cote - F.y));
    boite.max.set(x + cote - F.x, 3500, -(y - F.y));
    if (!cadre.intersectsBox(boite)) return;
    const d = Math.hypot(Math.max(x - ex, 0, ex - x - cote), Math.max(y - ey, 0, ey - y - cote), ez * 0.5);
    const ici = portee * 2 ** (NIVEAUX - 1 - niv);
    if (cote < 7000 && couvert(x, y, cote)) return;
    if (niv < NIVEAUX - 1 && d < ici / 2 && !(cote < 26000 && enMer(x, y, cote))) {
      // trop près pour ce niveau : quatre carreaux plus fins
      const c = cote / 2;
      for (let k = 0; k < 4; k++) visite(x + (k & 1) * c, y + (k >> 1) * c, c, niv + 1);
    } else if (n < MAX) A.setXYZW(n++, x - F.x, y - F.y, cote, ici * 0.72);
  };
  for (let x = l.x0; x < l.x1; x += RACINE) for (let y = l.y0; y < l.y1; y += RACINE) visite(x, y, RACINE, 0);
  A.clearUpdateRanges();
  A.addUpdateRange(0, n * 4);
  A.needsUpdate = true;
  G.geo.instanceCount = G.noeuds = n;
}

// ── raccord avec les blocs ──
/** Un point par coin de bloc : 1 si les quatre blocs autour sont affichés. Entre deux, l'interpolation enfonce doucement le relief grossier. */
function masque(J) {
  const cles = Object.keys(J.monde.IDX.blocs).map(c => c.split('_').map(Number)),
    X = cles.map(c => c[0]),
    Y = cles.map(c => c[1]);
  const x0 = Math.min(...X) - 1,
    y0 = Math.min(...Y) - 1,
    n = Math.max(Math.max(...X) - x0, Math.max(...Y) - y0) + 3;
  const t = new THREE.DataTexture(new Uint8Array(n * n), n, n, THREE.RedFormat);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.unpackAlignment = 1;
  t.needsUpdate = true;
  G.masque = { t, x0, y0, n };
  return t;
}
function majMasque(J) {
  const { t, x0, y0, n } = G.masque,
    M = J.monde,
    la = new Set();
  for (const b of [...M.legers.values(), ...M.blocs.values()]) if (b.pret) la.add(b.cle);
  const vu = [...la].sort().join();
  if (vu === G.vu) return;
  G.vu = vu;
  poseFond(J, la);
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const x = x0 + i,
        y = y0 + j,
        plein = la.has(`${x}_${y}`) && la.has(`${x - 1}_${y}`) && la.has(`${x}_${y - 1}`) && la.has(`${x - 1}_${y - 1}`);
      t.image.data[j * n + i] = plein ? 255 : 0;
    }
  t.needsUpdate = true;
}

/**
 * Vu du large, le bord du dernier bloc laisserait voir par la tranche, sous la nappe d'eau, son fond marin sombre : une bande noire de deux kilomètres.
 * Sous chaque bloc de côte, un carré qui ne peint rien cache ce fond ; on voit alors la mer du lointain, la même. Il déborde d'un kilomètre : un regard rasant
 * ne passe pas dessous. Le fond caché n'est plus calculé non plus.
 */
function creeFond(J) {
  const g = new THREE.PlaneGeometry(COTE_BLOC * 2, COTE_BLOC * 2).rotateX(-Math.PI / 2),
    o = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ colorWrite: false, fog: false }), 200);
  o.name = 'fond';
  o.count = 0;
  o.frustumCulled = false;
  o.renderOrder = -10;
  o.userData = { x: 0, y: 0 };
  J.scene.add(o);
  return o;
}
function poseFond(J, cles) {
  const o = G.fond,
    M = J.monde,
    m = new THREE.Matrix4();
  o.count = 0;
  Object.assign(o.userData, { x: M.F.x, y: M.F.y });
  for (const c of cles) {
    const b = M.blocs.get(c)?.meta || M.legers.get(c)?.meta;
    if (!(b?.ter?.z0 < -FOND) || o.count >= 200) continue;
    const [i, j] = c.split('_').map(Number);
    o.setMatrixAt(o.count++, m.makeTranslation((i + 0.5) * COTE_BLOC - M.F.x, -FOND, M.F.y - (j + 0.5) * COTE_BLOC));
  }
  o.userData.n = o.count;
  o.instanceMatrix.needsUpdate = true;
}

// ── mise en place ──
async function uniformes(J, pres, loin, entete) {
  const p = entete.plaine;
  const max = [1024, 2048, 4096, 4096][J.qualite.niveau],
    v = value => ({ value });
  const [i1, i2, i3, det, n1, n2] = await Promise.all([
    texImage(J, pres.image, max),
    texImage(J, loin.image, Math.min(max, 2048)),
    p && J.qualite.niveau > 0 && texImage(J, p.image, max, p.image === PLAINE && plaine).catch(() => null),
    texDetail(J, entete.detail),
    texNormale(pres),
    texNormale(loin),
  ]);
  const zone = q => v(new THREE.Vector4(0, 0, 1 / (q.x1 - q.x0), 1 / (q.y1 - q.y0)));
  return {
    tH1: v(texHauteur(pres)),
    tH2: v(texHauteur(loin)),
    tN1: v(n1),
    tN2: v(n2),
    tI1: v(i1),
    tI2: v(i2),
    tI3: v(i3 || i2),
    tDetail: v(det),
    tGrain: v(J.bruit),
    tMasque: v(masque(J)),
    uZ1: zone(pres),
    uZ2: zone(loin),
    uZ3: i3 ? zone(p) : v(new THREE.Vector4(0, 0, 0, 0)), // emprise nulle : la photo fine ne sert pas
    uMasque: v(new THREE.Vector4(0, 0, 1, 0)),
    uOeil: v(new THREE.Vector3()),
    uTerre: v(TERRE),
    uOrg: v(new THREE.Vector2()),
    uNeige: v(1e5),
    ...uniformesEau(J),
  };
}

const PLAINE = 'lointain_plaine.webp';
let plaine = null; // photo fine de la plaine, demandée dès l'ouverture de la page (les petits appareils s'en passent)
export function lisAvance(J) {
  if (J.qualite.niveau > 0) plaine = fetch('donnees/' + PLAINE).catch(() => null);
}

export async function init(J) {
  loinbati.init(J);
  let c;
  try {
    c = await litConteneur('donnees/lointain.bin');
  } catch (e) {
    console.warn('lointain absent :', e.message);
    J.lointain = { solEn: () => undefined };
    return;
  }
  const pres = decode(c.entete.pres, c.tab),
    loin = decode(c.entete.loin, c.tab);
  G.zones = [pres, loin];
  const solEn = (x, y) => (dans(pres, x, y) ? lis(pres, x, y) : dans(loin, x, y) ? lis(loin, x, y) : undefined);
  J.lointain = { pret: true, zones: G.zones, solEn, noeuds: () => G.noeuds };
  G.U = await uniformes(J, pres, loin, c.entete);
  G.plaine = c.entete.plaine;
  G.geo = carreauUnite();
  const m = new THREE.Mesh(G.geo, matiere(G.U));
  m.name = 'lointain';
  m.frustumCulled = false;
  J.sceneLoin.add(m);
  G.fond = creeFond(J);
  const neige = () => {
    G.U.uNeige.value = J.options.neige ? NEIGE : 1e5;
  };
  J.bus.ecoute('option', neige);
  neige();
}

export function maj(J, dt, t) {
  loinbati.construis(J);
  if (t > G.suivant) {
    G.suivant = t + 200;
    loinbati.maj(J);
  }
}

/** Raccord et origine flottante, à chaque image : pendant une téléportation, des blocs arrivent et l'origine bouge alors que le jeu est en pause. */
function repere(J) {
  const t = performance.now();
  if (t > G.raccord) {
    G.raccord = t + 200;
    majMasque(J);
  }
  const U = G.U,
    F = J.monde.F,
    [p, l] = G.zones,
    M = G.masque;
  G.fond.position.set(G.fond.userData.x - F.x, 0, F.y - G.fond.userData.y);
  if (G.fond.userData.n) G.fond.count = G.fond.userData.n; // le préchauffage des shaders (plages.montreTout) remet le compte d'avant, zéro
  U.uZ1.value.x = p.x0 - F.x;
  U.uZ1.value.y = p.y0 - F.y;
  U.uZ2.value.x = l.x0 - F.x;
  U.uZ2.value.y = l.y0 - F.y;
  if (G.plaine) {
    U.uZ3.value.x = G.plaine.x0 - F.x;
    U.uZ3.value.y = G.plaine.y0 - F.y;
  }
  U.uOrg.value.set(F.x % PERIODE, F.y % PERIODE);
  U.uMasque.value.set(M.x0 * COTE_BLOC - F.x, M.y0 * COTE_BLOC - F.y, 1 / (COTE_BLOC * M.n), 0.5 / M.n);
}

/** Juste avant le rendu, une fois la caméra placée. */
export function cadreLointain(J, cam) {
  if (!G.U) return;
  repere(J);
  G.U.uOeil.value.set(cam.position.x, cam.position.y, -cam.position.z);
  // en rase-mottes au bord des blocs ou plus loin, la mer du lointain passe juste sous l'avion : le plan proche s'avance, sinon elle serait coupée
  const F = J.monde.F,
    x = cam.position.x + F.x,
    y = F.y - cam.position.z,
    mini = J.renderer.capabilities.reversedDepthBuffer ? 1 : 10,
    pres = couvert(x - 200, y - 200, 400) ? 60 : Math.min(60, Math.max(mini, (cam.position.y - Math.max(0, J.lointain.solEn(x, y) || 0)) * 0.5));
  if (cam.near !== pres) {
    cam.near = pres;
    cam.updateProjectionMatrix();
  }
  choisit(J, cam);
}
