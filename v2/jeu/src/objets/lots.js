// Objets posés près du joueur : un seul maillage groupé (une commande de dessin, donc un appel) pour tout le mobilier, chaque objet au niveau de détail de sa distance.
// LotDessin : BatchedMesh qui trie lui-même ses objets (tableaux typés), avec un niveau plus léger et moins d'objets dans les ombres.
// Usage : const L = lots(J, M) ; L.pose(cle, 'banc', x, y, z, cap, { e, teinte }) (coordonnées absolues) ; L.retire(cle) ; L.maj(t) à chaque image.
import * as THREE from 'three';
import { boule, existe, geometrie, oublie, total } from './atelier.js';
import { ombrePropre } from '../rendu/ombres.js';

const M4 = new THREE.Matrix4(),
  V = new THREE.Vector3(),
  S = new THREE.Vector3(),
  Q = new THREE.Quaternion(),
  HAUT = new THREE.Vector3(0, 1, 0),
  C = new THREE.Color(),
  FR = new THREE.Frustum(),
  PLANS = new Float32Array(24);

export class LotDessin extends THREE.BatchedMesh {
  constructor(max, sommets, indices, materiau) {
    super(max, sommets, indices, materiau);
    this.sortObjects = false;
    ombrePropre(this);
    this.frustumCulled = false; // le tri se fait objet par objet
    this.boules = new Float32Array(max * 4); // centre et rayon ; rayon nul : place libre
    this.forme = new Int32Array(max);
    this.formeOmbre = new Int32Array(max).fill(-1);
    this.libres = [];
    this.haut = 0;
    this.compte = { triangles: 0, objets: 0, triangles_ombre: 0 };
    this.setColorAt0();
  }
  setColorAt0() {
    this._initColorsTexture();
  }
  /** Réserve une place ; -1 si le lot est plein. */
  prend() {
    if (this.libres.length) return this.libres.pop();
    if (this.haut >= this.maxInstanceCount) return -1;
    return this.haut++;
  }
  rend(i) {
    this.boules[i * 4 + 3] = 0;
    this.libres.push(i);
  }
  ecrit(i, matrice, [r, g, b], x, y, z, rayon) {
    matrice.toArray(this._matricesTexture.image.data, i * 16);
    this._matricesTexture.needsUpdate = true;
    this._colorsTexture.image.data.set([r, g, b, 1], i * 4);
    this._colorsTexture.needsUpdate = true;
    this.boules.set([x, y, z, rayon], i * 4);
  }
  onBeforeRender(r, s, camera, g) {
    this.trie(camera, g, false);
  }
  onBeforeShadow(r, o, c, camera, g) {
    this.trie(camera, g, true);
  }
  /** Garde les objets vus par la caméra et remplit la liste de dessin. Dans l'ombre : formes allégées, et rien de petit dans la carte lointaine. */
  trie(camera, g, ombre) {
    if (!g.index) return void (this._multiDrawCount = 0); // aucune forme chargée : rien à dessiner encore
    M4.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    FR.setFromProjectionMatrix(M4, camera.coordinateSystem, camera.reversedDepth);
    const p = this.matrixWorld.elements;
    FR.planes.forEach((q, i) => PLANS.set([q.normal.x, q.normal.y, q.normal.z, q.constant + q.normal.x * p[12] + q.normal.y * p[13] + q.normal.z * p[14]], i * 4));
    const B = this.boules,
      I = this._geometryInfo,
      D = this._multiDrawStarts,
      N = this._multiDrawCounts,
      X = this._indirectTexture.image.data,
      octets = g.index.array.BYTES_PER_ELEMENT,
      F = ombre ? this.formeOmbre : this.forme,
      mini = ombre ? (1 / camera.projectionMatrix.elements[0] > 130 ? 1.6 : 0.3) : 0;
    let n = 0,
      t = 0;
    for (let i = 0, k = 0; i < this.haut; i++, k += 4) {
      const r = B[k + 3];
      if (r <= mini || F[i] < 0) continue;
      let vu = true;
      for (let j = 0; j < 24; j += 4)
        if (PLANS[j] * B[k] + PLANS[j + 1] * B[k + 1] + PLANS[j + 2] * B[k + 2] + PLANS[j + 3] < -r) {
          vu = false;
          break;
        }
      if (!vu) continue;
      const q = I[F[i]];
      D[n] = q.start * octets;
      N[n] = q.count;
      X[n++] = i;
      t += q.count;
    }
    this._multiDrawCount = n;
    this._indirectTexture.needsUpdate = true;
    if (ombre) this.compte.triangles_ombre = t / 3;
    else Object.assign(this.compte, { triangles: t / 3, objets: n });
  }
}

// un objet de rayon r garde ses détails jusqu'à PORTEE[0] x r, disparaît après PORTEE[2] x r ; facteur selon la qualité
const PORTEE = [15, 42, 125],
  FACTEUR = [0.5, 0.72, 1, 1.25],
  PLACES = [900, 2200, 4200, 6000];

export function lots(J, M) {
  const q = J.qualite.niveau,
    [nv, ni] = total(),
    o = new LotDessin(PLACES[q], nv, ni, M.lot),
    G = new Map(), // clé (tuile ou bloc) → objets posés
    F = {}, // nom → formes du lot par niveau
    ancre = { x: 0, y: 0 };
  let sale = true,
    ici = [1e9, 1e9, 0],
    prochain = 0,
    manque = 0;
  o.name = 'mobilier';
  o.castShadow = o.receiveShadow = J.qualite.ombres;
  J.scene.add(o);

  function forme(nom, niveau) {
    const f = (F[nom] ||= [-1, -1, -1]);
    if (f[niveau] < 0) {
      f[niveau] = o.addGeometry(geometrie(nom, niveau));
      oublie(nom, niveau);
    }
    return f[niveau];
  }
  const B = {};
  function pose(cle, nom, x, y, z, cap = 0, { e = 1, teinte = null, penche = 0, loin = 1 } = {}) {
    if (!existe(nom)) return;
    const b = (B[nom] ||= boule(nom)),
      E = Array.isArray(e) ? e : [e, e, e],
      c = Math.cos(cap),
      s = Math.sin(cap),
      dx = b.c[0] * E[0],
      dz = b.c[2] * E[2];
    let L = G.get(cle);
    if (!L) G.set(cle, (L = []));
    // centre de la boule, en coordonnées du monde
    L.push({ nom, x, y, z, cap, E, teinte, penche, r: b.r * Math.max(...E), loin, bx: x + dx * c + dz * s, by: y + dx * s - dz * c, bz: z + b.c[1] * E[1], i: -1, k: -1 });
    sale = true;
  }
  function libere(a) {
    if (a.i >= 0) o.rend(a.i);
    a.i = a.k = -1;
  }
  function retire(cle) {
    const L = G.get(cle);
    if (!L) return;
    for (const a of L) libere(a);
    G.delete(cle);
  }
  function ecrit(a) {
    C.setRGB(1, 1, 1);
    if (a.teinte) C.setRGB(a.teinte[0] / 255, a.teinte[1] / 255, a.teinte[2] / 255, THREE.SRGBColorSpace);
    Q.setFromAxisAngle(HAUT, a.cap);
    if (a.penche) Q.multiply(new THREE.Quaternion().setFromAxisAngle(V.set(0, 0, 1), a.penche));
    M4.compose(V.set(a.x - ancre.x, a.z, -(a.y - ancre.y)), Q, S.set(...a.E));
    o.ecrit(a.i, M4, [C.r, C.g, C.b], a.bx - ancre.x, a.bz, -(a.by - ancre.y), a.r);
  }
  function place() {
    J.monde.versScene(ancre.x, ancre.y, 0, o.position);
    o.updateMatrixWorld(true);
  }
  /** Choisit le niveau de chaque objet. Les plus proches d'abord quand il n'y a plus assez de places. */
  function choisit() {
    const P = J.joueur,
      f = FACTEUR[q],
      z = P.z || 0;
    if (Math.hypot(P.x - ancre.x, P.y - ancre.y) > 3000) {
      ancre.x = Math.round(P.x);
      ancre.y = Math.round(P.y);
      place();
      for (const L of G.values()) for (const a of L) if (a.i >= 0) ecrit(a);
    }
    manque = 0;
    const attend = [];
    for (const L of G.values())
      for (const a of L) {
        const d = Math.hypot(a.bx - P.x, a.by - P.y, a.bz - z),
          r = a.r * f * a.loin,
          k = d < PORTEE[0] * r ? 0 : d < PORTEE[1] * r ? 1 : d < PORTEE[2] * r ? 2 : -1;
        if (k === a.k) continue;
        if (k < 0) libere(a);
        else attend.push(d, a, k);
      }
    for (let i = 0; i < attend.length; i += 3) {
      const a = attend[i + 1],
        k = attend[i + 2];
      if (a.i < 0) {
        a.i = o.prend();
        if (a.i < 0) {
          manque++;
          continue;
        }
        ecrit(a);
      }
      a.k = k;
      o.forme[a.i] = forme(a.nom, k);
      o.formeOmbre[a.i] = a.loin < 1 ? -1 : forme(a.nom, Math.min(2, k + 1));
    }
  }
  J.bus.ecoute('origine', place);
  return {
    dessin: o,
    pose,
    retire,
    bilan: () => ({ ...o.compte, places: o.haut - o.libres.length, poses: [...G.values()].reduce((s, L) => s + L.length, 0), manque }),
    maj(t) {
      const P = J.joueur,
        pas = 8 + Math.min(20, (P.hauteurSol || 0) / 10);
      if (t < prochain || (!sale && Math.hypot(P.x - ici[0], P.y - ici[1], (P.z || 0) - ici[2]) < pas)) return;
      prochain = t + 120;
      ici = [P.x, P.y, P.z || 0];
      sale = false;
      choisit();
    },
  };
}
