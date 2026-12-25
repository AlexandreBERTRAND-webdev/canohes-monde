// Voitures garées, en un seul maillage groupé (lots.js) : les plus proches avec les modèles du domaine Véhicules (J.modeles.geometrieLegere) à deux niveaux de détail, les suivantes en silhouettes (silhouettes.js).
// Chaque voiture est posée sur ses quatre roues : hauteur et penchant lus sur le parking dessiné (basCote), une fois par voiture.
import * as THREE from 'three';
import { LotDessin } from './lots.js';
import { HAUTEUR, entreCamera } from '../vehicules/entre_camera.js';
import { silhouette } from './silhouettes.js';

const MODELES = [
  ['citadine', 0.5],
  ['berline', 0.82],
  ['camionnette', 0.92],
  ['citadine', 1],
]; // part cumulée
const PEINTURES = ['#e9eaea', '#e9eaea', '#d2d5d6', '#8d9396', '#5b6165', '#2a2d30', '#2a2d30', '#1b2c4a', '#35557f', '#8c1f22', '#b9bcb6', '#6b2a2a', '#c9b991', '#3d5a49'].map(c => {
  const k = new THREE.Color(c);
  return [k.r, k.g, k.b];
});

/** Même rangement des attributs pour tous les modèles : le maillage groupé l'exige. */
function unifie(g) {
  const r = new THREE.BufferGeometry(),
    n = g.attributes.position.count;
  for (const [nom, k] of [
    ['position', 3],
    ['normal', 3],
    ['color', 3],
    ['aspect', 2],
  ]) {
    const a = g.attributes[nom],
      T = new Float32Array(n * k);
    for (let i = 0; i < n; i++) for (let j = 0; j < k; j++) T[i * k + j] = a.getComponent(i, j);
    r.setAttribute(nom, new THREE.BufferAttribute(T, k));
  }
  r.setIndex(g.index);
  return r;
}

export function garees(J) {
  const B = new Map(),
    q = J.qualite.niveau,
    RAYON = [120, 220, 300, 400][q],
    PRES = [14, 22, 38, 60][q],
    PAS = Math.min(12, PRES / 3), // m parcourus avant de refaire le choix : en petite qualité, 12 m laissaient une silhouette grossière à 2 m du joueur
    MAX = [30, 80, 190, 280][q], // modèles
    LOIN = [90, 260, 420, 700][q], // silhouettes en plus
    M4 = new THREE.Matrix4(),
    V = new THREE.Vector3(),
    Q = new THREE.Quaternion(),
    UN = new THREE.Vector3(1, 1, 1),
    AV = new THREE.Vector3(),
    GA = new THREE.Vector3(),
    DR = new THREE.Vector3(),
    VERT = new THREE.Vector3();
  let lot = null,
    formes = null,
    ici = [1e9, 1e9],
    sale = true,
    prochain = 0,
    attend = false, // des voitures posées avant que le sol de leur bloc soit rangé
    voisines = [], // les plus proches du joueur : l'une d'elles peut se trouver sur la caméra
    cachees = '';

  /** Le maillage groupé, dès que le domaine Véhicules a chargé ses modèles. */
  function prepare() {
    if (lot || !(J.modeles && J.modeles.geometrieLegere)) return !!lot;
    const F = {};
    let v = 0,
      n = 0,
      mat = null;
    for (const id of new Set(MODELES.map(m => m[0]))) {
      F[id] = [undefined, 'leger'].map(k => J.modeles.geometrieLegere(id, k));
      for (const f of F[id]) {
        v += f.geometrie.attributes.position.count;
        n += f.geometrie.index.count;
        mat = f.materiau;
      }
      const g = F[id][1].geometrie;
      if (!g.boundingBox) g.computeBoundingBox();
      F[id].push({ geometrie: silhouette(id, g.boundingBox) });
      v += F[id][2].geometrie.attributes.position.count;
      n += F[id][2].geometrie.index.count;
    }
    lot = new LotDessin(MAX + LOIN, v, n, J.modeles.matiereGroupee?.() || mat);
    lot.name = 'voitures garées';
    lot.castShadow = lot.receiveShadow = J.qualite.ombres;
    formes = {};
    for (const [id, L] of Object.entries(F)) formes[id] = L.map(f => lot.addGeometry(unifie(f.geometrie)));
    J.scene.add(lot);
    return true;
  }
  /** Hauteur et pentes (vers l'avant, vers la gauche) sous la voiture i du bloc a, d'après ses quatre roues. */
  function assise(a, i, t) {
    const k = (i / 5) * 3,
      A = a.assise;
    if (A[k] === A[k]) return k;
    const M = J.monde,
      x = a.v[i] + a.x0,
      y = a.v[i + 1] + a.y0,
      z = a.v[i + 2],
      c = Math.cos(a.v[i + 3]),
      s = Math.sin(a.v[i + 3]),
      ici = M.basCote?.(x, y, z),
      h = (u, w) => {
        const X = x + u * c - w * s,
          Y = y + u * s + w * c,
          r = M.basCote?.(X, Y, z) ?? M.hauteurEn(X, Y, z);
        return Math.abs(r - z) < 0.8 ? r : z;
      },
      [av, ar, ga, dr] = [h(1.35, 0), h(-1.35, 0), h(0, 0.75), h(0, -0.75)],
      borne = v => Math.max(-0.3, Math.min(0.3, v));
    a.tampon ??= new Float32Array(3);
    const R = ici === undefined && t - a.t < 8000 ? null : A; // le sol du bloc n'est pas encore rangé : on recalculera
    const T = R || a.tampon,
      j = R ? k : 0;
    T[j] = (av + ar + ga + dr) / 4;
    T[j + 1] = borne((av - ar) / 2.7);
    T[j + 2] = borne((ga - dr) / 1.5);
    if (!R) attend = true;
    return R ? k : -1;
  }
  function refait(t) {
    const S = J.joueur,
      L = [];
    if ((S.hauteurSol || 0) < RAYON)
      for (const a of B.values())
        for (let i = 0; i < a.v.length; i += 5) {
          const dx = a.v[i] + a.x0 - S.x,
            dy = a.v[i + 1] + a.y0 - S.y,
            d = dx * dx + dy * dy;
          if (d < RAYON * RAYON) L.push([d, a, i]);
        }
    L.sort((a, b) => a[0] - b[0]);
    if (L.length > MAX + LOIN) L.length = MAX + LOIN;
    voisines = L.slice(0, 12)
      .filter(([d]) => d < 400)
      .map(([, a, i]) => {
        const id = MODELES.find(m => a.v[i + 4] < m[1])?.[0] || 'citadine';
        return { a, i, haut: HAUTEUR[id] || 1.55, x: a.v[i] + a.x0, y: a.v[i + 1] + a.y0, z: a.v[i + 2], cap: a.v[i + 3], long: id === 'camionnette' ? 5.3 : 4.6, larg: 2 };
      });
    cachees = devant();
    const vues = cachees ? L.filter(([, a, i]) => !cachees.includes(`|${a.x0}_${a.y0}_${i}|`)) : L;
    vues.forEach(([d, a, i], n) => {
      const h = a.v[i + 4],
        [pres, moyen, loin] = formes[MODELES.find(m => h < m[1])?.[0] || 'citadine'],
        k = assise(a, i, t),
        [z, pa, pg] = k < 0 ? a.tampon : a.assise.subarray(k, k + 3),
        c = Math.cos(a.v[i + 3]),
        s = Math.sin(a.v[i + 3]);
      J.monde.versScene(a.v[i] + a.x0, a.v[i + 1] + a.y0, z + 0.01, V);
      AV.set(c, pa, -s).normalize();
      GA.set(-s, pg, -c);
      VERT.crossVectors(AV, GA).normalize();
      Q.setFromRotationMatrix(M4.makeBasis(AV, VERT, DR.crossVectors(AV, VERT)));
      lot.ecrit(n, M4.compose(V, Q, UN), PEINTURES[Math.floor(h * 7919) % PEINTURES.length], V.x, V.y + 0.8, V.z, 2.6);
      lot.forme[n] = n >= MAX ? loin : d < PRES * PRES ? pres : moyen;
      lot.formeOmbre[n] = d < PRES * PRES ? moyen : loin;
    });
    lot.haut = vues.length;
  }
  /** Celles que la caméra a devant elle avant la voiture du joueur : « |bloc_rang| » mis bout à bout. */
  function devant() {
    if (!J.camera || !voisines.length) return '';
    const [x, y, z] = J.monde.deScene(J.camera.position);
    let r = '';
    for (const v of voisines) if (entreCamera({ x, y, z }, J.joueur, v, v.haut)) r += `|${v.a.x0}_${v.a.y0}_${v.i}|`;
    return r;
  }
  J.bus.ecoute('origine', () => {
    sale = true;
  });
  return {
    ajoute(b, v) {
      B.set(b, { x0: b.x0, y0: b.y0, v, assise: new Float32Array((v.length / 5) * 3).fill(NaN), t: performance.now() });
      sale = true;
    },
    retire(b) {
      B.delete(b);
      sale = true;
    },
    nombre: () => (lot ? lot.haut : 0),
    bilan: () => (lot ? { ...lot.compte } : null),
    maj(t) {
      const S = J.joueur;
      if (lot && devant() !== cachees) sale = true;
      if (!sale && (t < prochain || (!attend && Math.hypot(S.x - ici[0], S.y - ici[1]) < PAS))) return;
      if (!prepare()) return;
      sale = attend = false;
      ici = [S.x, S.y];
      prochain = t + 300; // tant qu'un bloc attend son sol, un passage toutes les 300 ms
      refait(performance.now());
    },
  };
}
