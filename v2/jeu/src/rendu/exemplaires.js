// Domaine Lointain et ciel : objets répétés (arbres, vigne, piétons, trafic, voitures garées). Leurs domaines les posent tout autour du joueur ; ici, on range à chaque
// image les exemplaires dans l'ordre : vus et portant une ombre proche, vus seulement, ombre proche seulement, le reste. La vue dessine le début de la liste,
// l'ombre proche aussi, l'ombre lointaine toute la liste. Rien à changer chez les autres : le compte n'est modifié que le temps du dessin.
import * as THREE from 'three';
import { ombreLoin, porteeOmbre } from './plages.js';

const NOMS = /^(piétons|trafic|voiture garée)/;
const M = new THREE.Matrix4(),
  p = new THREE.Vector3(),
  oeil = new THREE.Vector3(),
  regard = new THREE.Vector3(),
  vuDe = new THREE.Vector3(1e9, 0, 0),
  vuVers = new THREE.Vector3(),
  cadre = new THREE.Frustum(),
  cadreO = new THREE.Frustum();
const G = { liste: [], suivant: 0 };

/** Objet répété de three.js : position et taille dans instanceMatrix. */
const parMatrice = o => {
  const g = o.geometry;
  if (!g.boundingSphere) g.computeBoundingSphere();
  const s = g.boundingSphere;
  return {
    lis(i) {
      const A = o.instanceMatrix.array,
        k = i * 16,
        m = o.matrixWorld.elements,
        { x: a, y: b, z: c } = s.center,
        x = A[k] * a + A[k + 4] * b + A[k + 8] * c + A[k + 12],
        y = A[k + 1] * a + A[k + 5] * b + A[k + 9] * c + A[k + 13],
        z = A[k + 2] * a + A[k + 6] * b + A[k + 10] * c + A[k + 14];
      p.set(m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]);
      return s.radius * Math.sqrt(A[k] * A[k] + A[k + 1] * A[k + 1] + A[k + 2] * A[k + 2]) * 1.02;
    },
    attributs: () => [o.instanceMatrix, o.instanceColor, ...Object.values(g.attributes).filter(a => a.isInstancedBufferAttribute)].filter(Boolean),
    lisCompte: () => o.count,
    pose: n => {
      o.count = n;
    },
  };
};
/** Végétation : aP = x, y, z, cap ; aQ = hauteur, largeur. */
const parPied = o => {
  const g = o.geometry;
  return {
    lis(i) {
      const P = g.attributes.aP.array,
        Q = g.attributes.aQ.array,
        m = o.matrixWorld.elements,
        k = i * 4,
        h = Q[k];
      p.set(P[k] + m[12], P[k + 1] + m[13] + h * 0.5, P[k + 2] + m[14]);
      return Math.max(h, Q[k + 1]) * 0.75;
    },
    attributs: () => [g.attributes.aP, g.attributes.aQ],
    lisCompte: () => g.instanceCount,
    pose: n => {
      g.instanceCount = n;
    },
  };
};

function inscris(o, acces) {
  const T = { o, ...acces, vue: 0, ombre: 0, vrai: 0, versions: '', porteeO: Math.min(porteeOmbre(o.name, 0), 160), ordre: new Uint32Array(256), groupe: new Uint8Array(256) };
  const pose = n => {
      T.vrai = T.lisCompte();
      T.pose(T.pret ? Math.min(n, T.vrai) : T.vrai);
    },
    rend = () => T.pose(T.vrai),
    av = o.onBeforeRender,
    ap = o.onAfterRender;
  o.onBeforeRender = function (...a) {
    av.apply(this, a);
    pose(T.vue);
  };
  o.onAfterRender = function (...a) {
    rend();
    ap.apply(this, a);
  };
  o.onBeforeShadow = (r, q, c, sc) => pose(sc.userData.rang ? 1e9 : T.ombre);
  o.onAfterShadow = rend;
  o.userData.exemplaires = T;
  ombreLoin(o);
  G.liste.push(T);
}

/** Cherche de temps en temps les lots apparus dans la scène. */
function cherche(J) {
  const vois = o => {
    if (!o.isMesh || o.userData.exemplaires) return;
    if (o.isInstancedMesh && NOMS.test(o.name)) inscris(o, parMatrice(o));
    else if (o.geometry.isInstancedBufferGeometry && o.geometry.attributes.aP?.itemSize === 4 && o.geometry.attributes.aQ) inscris(o, parPied(o));
  };
  for (const o of J.scene.children) {
    if (o.name === 'monde') continue;
    vois(o);
    for (const q of o.children) vois(q);
  }
  G.liste = G.liste.filter(T => T.o.parent);
}

/** Plans d'un cadre à plat : lus des milliers de fois par image. */
const aPlat = (F, P) => F.planes.forEach((q, i) => P.set([q.normal.x, q.normal.y, q.normal.z, q.constant], i * 4)),
  plansVue = new Float64Array(24),
  plansOmbre = new Float64Array(24);
const dedans = (P, r) => {
  const { x, y, z } = p;
  for (let i = 0; i < 24; i += 4) if (P[i] * x + P[i + 1] * y + P[i + 2] * z + P[i + 3] < -r) return false;
  return true;
};

function trie(T, marge) {
  const n = T.lisCompte();
  T.pret = n > 0;
  if (!n) return;
  if (T.ordre.length < n) {
    T.ordre = new Uint32Array(n * 2);
    T.groupe = new Uint8Array(n * 2);
  }
  const g = T.groupe,
    nb = [0, 0, 0, 0],
    porte = T.o.castShadow;
  for (let i = 0; i < n; i++) {
    const r = T.lis(i),
      v = dedans(plansVue, r + marge),
      s = porte && p.distanceTo(oeil) < T.porteeO && dedans(plansOmbre, r + marge);
    nb[(g[i] = v ? (s ? 0 : 1) : s ? 2 : 3)]++;
  }
  T.vue = nb[0] + nb[1];
  T.ombre = nb[2] ? T.vue + nb[2] : nb[0]; // une ombre dont l'objet est hors champ : on dessine aussi ceux du champ
  const va = [0, nb[0], T.vue, T.vue + nb[2]];
  let change = false;
  for (let i = 0; i < n; i++) {
    const d = va[g[i]]++;
    if (d !== i) change = true;
    T.ordre[i] = d;
  }
  if (!change) return;
  for (const a of T.attributs()) {
    const t = a.itemSize,
      A = a.array,
      S = copie(A, n * t);
    for (let i = 0; i < n; i++) for (let q = 0, d = T.ordre[i] * t, s = i * t; q < t; q++) A[d + q] = S[s + q];
    if (T.o.isInstancedMesh === undefined) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, n * t);
    }
    a.needsUpdate = true;
  }
}
const copies = new Map();
/** Copie de travail réutilisée d'une image à l'autre : rien à ramasser pour le navigateur. */
function copie(A, n) {
  let S = copies.get(A.constructor);
  if (!S || S.length < n) copies.set(A.constructor, (S = new A.constructor(n * 2)));
  S.set(A.subarray(0, n));
  return S;
}
const versions = T => T.attributs().reduce((s, a) => s + a.version, 0) + '/' + T.lisCompte();

/** Juste avant le rendu : caméra et cartes d'ombre placées. Rend le cadre de la vue. */
export function maj(J, camera, ombre) {
  const t = performance.now();
  if (t > G.suivant) {
    G.suivant = t + 1000;
    cherche(J);
  }
  oeil.copy(camera.position);
  camera.getWorldDirection(regard);
  // la végétation ne bouge pas : on ne la range que si le regard a tourné ou avancé, avec une marge pour les images d'ici là
  const bouge = oeil.distanceToSquared(vuDe) > 9 || regard.dot(vuVers) < 0.9985;
  if (bouge) {
    vuDe.copy(oeil);
    vuVers.copy(regard);
  }
  M.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  cadre.setFromProjectionMatrix(M, camera.coordinateSystem, camera.reversedDepth);
  aPlat(cadre, plansVue);
  if (ombre) {
    const c = ombre.shadow.camera;
    M.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);
    cadreO.setFromProjectionMatrix(M, c.coordinateSystem, c.reversedDepth);
    aPlat(cadreO, plansOmbre);
  }
  for (const T of G.liste) {
    if (!T.o.visible) continue;
    const mobile = T.o.isInstancedMesh;
    if (!mobile && !bouge && T.versions === versions(T)) continue;
    trie(T, mobile ? 0.5 : 5);
    T.versions = versions(T);
  }
  return cadre;
}
