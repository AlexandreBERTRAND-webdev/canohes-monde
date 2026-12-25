// Voitures garées, en un seul maillage groupé (lots.js), dessinées selon leur distance à l'oeil : les quelques plus proches avec le modèle détaillé (joints, plaques, jantes,
// habitacle derrière de vraies vitres), puis quatre modèles de moins en moins fins (2 600, 1 400, 800 et 350 triangles environ). Carrosseries : garees_formes.js.
// Chaque voiture est posée sur ses quatre roues : hauteur et penchant lus sur le parking dessiné (basCote), une fois par voiture.
import * as THREE from 'three';
import { LotDessin } from './lots.js';
import { entreCamera } from '../vehicules/entre_camera.js';
import { BASES, CARROSSERIES, NIVEAUX, carrosserie, formes as fabrique } from './garees_formes.js';

const PEINTURES = ['#e9eaea', '#e9eaea', '#d2d5d6', '#8d9396', '#5b6165', '#2a2d30', '#2a2d30', '#1b2c4a', '#35557f', '#8c1f22', '#b9bcb6', '#6b2a2a', '#c9b991', '#3d5a49'].map(c => {
  const k = new THREE.Color(c);
  return [k.r, k.g, k.b];
});
/** Peinture d'une voiture : la couleur vient du générateur (donc de la photo), sa clarté varie un peu d'une voiture à l'autre. */
function peinture(h) {
  const c = PEINTURES[Math.floor(h * 7919) % PEINTURES.length],
    k = 0.9 + 0.2 * ((h * 104729) % 1);
  return [Math.min(1, c[0] * k), Math.min(1, c[1] * k), Math.min(1, c[2] * k)];
}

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
const [PROCHE, MOYEN, , LEGER, LOINTAIN, OMBRE] = NIVEAUX.map((_, k) => k),
  RESTE = 1.12; // une voiture garde son niveau un peu plus loin qu'elle ne le prend : pas d'aller et retour à la limite

export function garees(J) {
  const B = new Map(),
    q = J.qualite.niveau,
    RAYON = [120, 220, 300, 400][q],
    DETAIL = [0, 9, 12, 15][q], // modèle détaillé, distance à l'oeil
    NB_DETAIL = [0, 3, 6, 8][q], // jamais plus de voitures détaillées à la fois
    PRES = [[0, 14], [0, 24], [22, 38], [32, 60]][q], // modèles moyen et simple : beaucoup de petites marches se voient moins qu'une grande
    MAX = [30, 110, 340, 520][q], // modèles ; sur un parking plein, c'est ce nombre qui arrête, à cinquante mètres
    LOIN = [90, 230, 270, 460][q], // et celles d'après, au niveau le plus simple
    M4 = new THREE.Matrix4(),
    V = new THREE.Vector3(),
    Q = new THREE.Quaternion(),
    UN = new THREE.Vector3(1, 1, 1),
    AV = new THREE.Vector3(),
    GA = new THREE.Vector3(),
    DR = new THREE.Vector3(),
    VERT = new THREE.Vector3();
  let lot = null,
    vitres = null, // celles des voitures détaillées, transparentes
    formes = null, // carrosserie → { niveaux: [numéro de forme], vitres, taille }
    lues = new Set(), // fichiers de modèles déjà transformés
    ici = [1e9, 1e9],
    oeilVu = [1e9, 1e9, 0],
    sale = true,
    prochain = 0,
    attend = false, // des voitures posées avant que le sol de leur bloc soit rangé
    rangees = [], // celles qui peuvent changer de niveau quand l'oeil avance un peu : { a, i, n, f, x, y, z, niveau }
    voisines = [], // les plus proches du joueur : l'une d'elles peut se trouver sur la caméra
    cachees = '';

  /** Le maillage groupé, dès que le domaine Véhicules a chargé un premier modèle ; les carrosseries des autres fichiers s'ajoutent à leur arrivée. */
  function prepare() {
    const M = J.modeles;
    if (!M?.pieces || lues.size === BASES.length) return !!lot;
    for (const base of BASES) {
      const lu = M.pieces(base);
      if (!lu || lues.has(base)) continue;
      const options = { proche: NB_DETAIL > 0, moyen: q >= 2 ? 'moyen' : q ? 'tablette' : 'leger', simple: q ? 'tablette' : 'leger' },
        F = Object.keys(CARROSSERIES)
          .filter(nom => CARROSSERIES[nom].base === base)
          .map(nom => [nom, fabrique(nom, lu, options)]);
      if (!lot) cree(F);
      for (const [nom, f] of F) {
        const n = Object.fromEntries(NIVEAUX.map(k => [k, f[k] && ajoute(lot, unifie(f[k]))]));
        formes[nom] = {
          niveaux: [n.proche ?? n.moyen, n.moyen, n.simple ?? n.moyen, n.leger, n.loin, n.ombre],
          vitres: f.vitres ? ajoute(vitres, unifie(f.vitres)) : -1,
          taille: f.taille,
        };
      }
      lues.add(base);
      sale = true;
    }
    return !!lot;
  }
  /** Place pour toutes les carrosseries, d'après celles du premier fichier lu : agrandir un maillage groupé en pleine partie le renverrait en entier à la carte graphique. */
  function cree(F) {
    const compte = (noms, quoi) => F.reduce((m, [, f]) => Math.max(m, noms.reduce((s, k) => s + (f[k] ? quoi(f[k]) : 0), 0)), 0) * Object.keys(CARROSSERIES).length * 1.2,
      sommets = g => g.attributes.position.count,
      indices = g => g.index.count;
    lot = new LotDessin(MAX + LOIN, Math.ceil(compte(NIVEAUX, sommets)), Math.ceil(compte(NIVEAUX, indices)), J.modeles.matiereGroupee());
    lot.name = 'voitures garées';
    lot.castShadow = lot.receiveShadow = J.qualite.ombres;
    J.scene.add(lot);
    if (NB_DETAIL) {
      vitres = new LotDessin(NB_DETAIL, Math.ceil(compte(['vitres'], sommets)), Math.ceil(compte(['vitres'], indices)), J.modeles.vitreGroupee());
      vitres.name = 'vitres des voitures garées';
      vitres.receiveShadow = J.qualite.ombres;
      vitres.renderOrder = 3;
      J.scene.add(vitres);
    }
    formes = {};
  }
  function ajoute(l, g) {
    const v = g.attributes.position.count,
      n = g.index.count;
    if (l.unusedVertexCount < v || l.unusedIndexCount < n)
      l.setGeometrySize(l._maxVertexCount + Math.max(0, v - l.unusedVertexCount), l._maxIndexCount + Math.max(0, n - l.unusedIndexCount));
    return l.addGeometry(g);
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
  /** L'oeil, en Lambert-93 : c'est de lui que se juge le détail. La caméra suit la voiture à huit mètres. */
  function oeil() {
    const S = J.joueur;
    return J.camera && J.camera.position.lengthSq() > 0 ? J.monde.deScene(J.camera.position) : [S.x, S.y, S.z || 0];
  }
  function refait(t) {
    const S = J.joueur,
      L = [],
      [ox, oy, oz] = oeil();
    if ((S.hauteurSol || 0) < RAYON)
      for (const a of B.values())
        for (let i = 0; i < a.v.length; i += 5) {
          const dx = a.v[i] + a.x0 - ox,
            dy = a.v[i + 1] + a.y0 - oy,
            d = dx * dx + dy * dy;
          if (d < RAYON * RAYON) L.push([d, a, i]);
        }
    L.sort((a, b) => a[0] - b[0]);
    if (L.length > MAX + LOIN) L.length = MAX + LOIN;
    voisines = L.slice(0, 12)
      .filter(([d]) => d < 400)
      .map(([, a, i]) => {
        const { haut, long, larg } = forme(a.v[i + 4]).taille;
        return { a, i, haut, x: a.v[i] + a.x0, y: a.v[i + 1] + a.y0, z: a.v[i + 2], cap: a.v[i + 3], long, larg };
      });
    cachees = devant();
    const vues = cachees ? L.filter(([, a, i]) => !cachees.includes(`|${a.x0}_${a.y0}_${i}|`)) : L,
      bord = (PRES[1] * RESTE + 16) ** 2;
    rangees = [];
    vues.forEach(([d, a, i], n) => {
      const h = a.v[i + 4],
        f = forme(h),
        k = assise(a, i, t),
        [z, pa, pg] = k < 0 ? a.tampon : a.assise.subarray(k, k + 3),
        c = Math.cos(a.v[i + 3]),
        s = Math.sin(a.v[i + 3]),
        x = a.v[i] + a.x0,
        y = a.v[i + 1] + a.y0;
      J.monde.versScene(x, y, z + 0.01, V);
      AV.set(c, pa, -s).normalize();
      GA.set(-s, pg, -c);
      VERT.crossVectors(AV, GA).normalize();
      Q.setFromRotationMatrix(M4.makeBasis(AV, VERT, DR.crossVectors(AV, VERT)));
      lot.ecrit(n, M4.compose(V, Q, UN), peinture(h), V.x, V.y + 0.8, V.z, 2.8);
      const r = i / 5;
      if (n < MAX && d < bord) rangees.push({ a, r, n, f, x, y, z });
      else {
        a.niveau[r] = LEGER;
        lot.forme[n] = f.niveaux[n < MAX ? LEGER : LOINTAIN];
        lot.formeOmbre[n] = f.niveaux[OMBRE];
      }
    });
    lot.haut = vues.length;
    detaille(ox, oy, oz);
  }
  /** Tant que le fichier de sa base n'est pas lu, une autre carrosserie tient sa place. */
  const forme = h => formes[carrosserie(h)] || formes.citadine || Object.values(formes)[0];
  /** Niveau de chaque voiture proche, d'après sa distance à l'oeil. Peu de travail : appelé dès que l'oeil a bougé d'un demi-mètre. */
  function detaille(x, y, z) {
    oeilVu = [x, y, z];
    let nb = 0;
    for (const v of rangees) v.d = Math.hypot(v.x - x, v.y - y, v.z + 0.8 - z) - (v.a.niveau[v.r] === PROCHE ? 1.2 : 0);
    rangees.sort((a, b) => a.d - b.d);
    for (const { a, r, n, f, d } of rangees) {
      const avant = a.niveau[r],
        sous = k => d < (avant <= MOYEN + k ? PRES[k] * RESTE : PRES[k]),
        niveau = nb < NB_DETAIL && d < DETAIL ? PROCHE : sous(0) ? MOYEN : sous(1) ? MOYEN + 1 : LEGER;
      a.niveau[r] = niveau;
      lot.forme[n] = f.niveaux[niveau];
      lot.formeOmbre[n] = f.niveaux[niveau < LEGER ? LEGER : OMBRE];
      if (niveau !== PROCHE) continue;
      // ses vitres : on voit dedans de tout près, elles se ferment à mesure qu'on s'éloigne et sont opaques quand le niveau change
      const e = n * 16;
      vitres._matricesTexture.image.data.set(lot._matricesTexture.image.data.subarray(e, e + 16), nb * 16);
      vitres._colorsTexture.image.data[nb * 4] = Math.min(1, Math.max(0, (d / DETAIL - 0.55) / 0.4));
      vitres.boules.set(lot.boules.subarray(n * 4, n * 4 + 4), nb * 4);
      vitres.forme[nb++] = f.vitres;
    }
    if (!vitres) return;
    vitres.haut = nb;
    vitres.visible = nb > 0;
    vitres._matricesTexture.needsUpdate = vitres._colorsTexture.needsUpdate = nb > 0;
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
  J.bus.ecoute('modele', ({ id }) => {
    if (BASES.includes(id)) sale = true;
  });
  return {
    ajoute(b, v) {
      B.set(b, { x0: b.x0, y0: b.y0, v, niveau: new Uint8Array(v.length / 5).fill(LEGER), assise: new Float32Array((v.length / 5) * 3).fill(NaN), t: performance.now() });
      sale = true;
    },
    retire(b) {
      B.delete(b);
      sale = true;
    },
    nombre: () => (lot ? lot.haut : 0),
    bilan: () => (lot ? { ...lot.compte } : null),
    maj(t) {
      if (lot && devant() !== cachees) sale = true;
      const [x, y, z] = oeil();
      if (!sale && (t < prochain || (!attend && Math.hypot(x - ici[0], y - ici[1]) < 12))) {
        if (lot && Math.hypot(x - oeilVu[0], y - oeilVu[1], z - oeilVu[2]) > 0.5) detaille(x, y, z);
        return;
      }
      if (!prepare()) return;
      sale = attend = false;
      ici = [x, y];
      prochain = t + 300; // tant qu'un bloc attend son sol, un passage toutes les 300 ms
      refait(performance.now());
    },
  };
}
