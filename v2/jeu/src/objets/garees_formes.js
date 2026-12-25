// Carrosseries des voitures garées. Trois fichiers sont lus par le jeu (citadine, berline, camionnette) ; les autres silhouettes d'un parking français en sont tirées
// ici, sans rien télécharger de plus : empattement, porte-à-faux, hauteur de caisse et hayon changent, autour des essieux tout est agrandi pareil et la roue reste ronde.
// Cinq niveaux par carrosserie : de tout près (le modèle détaillé, habitacle visible derrière de vraies vitres), « moyen », « tablette », « leger », « loin ». Et une silhouette de 80 triangles pour les ombres des plus éloignées.
import * as THREE from 'three';
import { silhouette } from './silhouettes.js';

const douce = (a, b, v) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** x, y : [cote du modèle, cote voulue], en mètres ; recule(x, y) : ce qui part en plus vers l'arrière (hayon droit) ; large : largeur ; toit : pavillon contrasté gardé. */
export const CARROSSERIES = {
  // part : proportion sur un parking (parc roulant français : beaucoup de citadines et de compactes, un quart de SUV)
  petite: { base: 'citadine', part: 0.19, large: 0.94, x: [[-2.3, -2.02], [-1.68, -1.535], [-0.88, -0.765], [0.88, 0.765], [1.68, 1.535], [2.3, 2.06]], y: [[0, 0], [0.75, 0.72], [1.0, 0.98], [1.6, 1.63]], recule: (x, y) => 0.1 * douce(0.9, 1.4, y) * douce(-0.5, -1.5, x) }, // prettier-ignore
  citadine: { base: 'citadine', part: 0.2 },
  bicolore: { base: 'citadine', part: 0.07, toit: true },
  suv: { base: 'citadine', part: 0.24, large: 1.03, x: [[-2.3, -2.46], [-1.68, -1.77], [-0.88, -0.89], [0.88, 0.89], [1.68, 1.77], [2.3, 2.42]], y: [[0, 0.02], [0.75, 0.845], [1.0, 1.12], [1.6, 1.77]], recule: (x, y) => 0.12 * douce(1.0, 1.5, y) * douce(-0.6, -1.5, x) }, // prettier-ignore
  berline: { base: 'berline', part: 0.07 },
  familiale: { base: 'citadine', part: 0.09, large: 1.02, x: [[-2.3, -2.72], [-1.68, -1.86], [-0.88, -1.06], [0.88, 0.98], [1.68, 1.78], [2.3, 2.5]], recule: (x, y) => 0.26 * douce(0.9, 1.4, y) * douce(-0.4, -1.4, x) }, // prettier-ignore
  monospace: { base: 'citadine', part: 0.08, large: 1.03, x: [[-2.3, -2.42], [-1.68, -1.74], [-0.88, -0.94], [0.88, 0.98], [1.68, 1.78], [2.3, 2.36]], y: [[0, 0.01], [0.75, 0.77], [1.0, 1.08], [1.4, 1.68], [1.6, 1.9]], recule: (x, y) => 0.3 * douce(0.9, 1.45, y) * douce(-0.3, -1.4, x) }, // prettier-ignore
  camionnette: { base: 'camionnette', part: 0.06 },
};
export const BASES = [...new Set(Object.values(CARROSSERIES).map(c => c.base))];
export const NIVEAUX = ['proche', 'moyen', 'simple', 'leger', 'loin', 'ombre'];

/** Lignes brisées aux angles arrondis : une pente qui change d'un coup se verrait sur la tôle. Rend (v, pente) → valeur ou pente, lues dans une table au centimètre : vingt mille sommets par carrosserie. */
function courbe(P) {
  if (!P) return (v, pente) => (pente ? 1 : v);
  const droit = v => {
      let i = 1;
      while (i < P.length - 1 && v > P[i][0]) i++;
      const [a, A] = P[i - 1],
        [b, B] = P[i];
      return A + ((v - a) * (B - A)) / (b - a);
    },
    e = 0.05,
    rond = v => (droit(v - e) + 2 * droit(v) + droit(v + e)) / 4,
    T = Float64Array.from({ length: 702 }, (_, k) => rond(k / 100 - 3.5));
  return (v, pente) => {
    const u = Math.max(4, Math.min(696, (v + 3.5) * 100)),
      k = u | 0;
    return pente ? Math.max(0.2, (T[k + 4] - T[k - 4]) / 0.08) : T[k] + (T[k + 1] - T[k]) * (u - k);
  };
}
/** Déplace un point et sa normale d'une carrosserie de base vers la variante ; sans variante, ne fait rien. */
export function deformation(c) {
  if (!c.x && !c.y && !c.recule) return null;
  const fx = courbe(c.x),
    fy = courbe(c.y),
    k = c.large || 1,
    R = c.recule || (() => 0),
    d = 0.04;
  return (p, n) => {
    const [x, y, z] = p,
      r = R(x, y);
    if (n) {
      const a = Math.max(0.2, fx(x, true) - (c.recule ? (R(x + d, y) - R(x - d, y)) / (2 * d) : 0)),
        b = c.recule ? -(R(x, y + d) - R(x, y - d)) / (2 * d) : 0,
        u = n[0] / a,
        v = (n[1] - b * u) / fy(y, true),
        w = n[2] / k,
        l = Math.sqrt(u * u + v * v + w * w) || 1;
      n[0] = u / l;
      n[1] = v / l;
      n[2] = w / l;
    }
    p[0] = fx(x) - r;
    p[1] = fy(y);
    p[2] = z * k;
  };
}

/** Accumulateur au rangement du maillage groupé : position, normale, couleur (occlusion comprise), aspect. */
class Pile {
  constructor() {
    this.L = [];
  }
  /** g : lot du fichier du modèle ; garde(i) : sommets gardés ; pose(p, n) : mise en place d'une roue ; vitre : aspect = (opacité, rugosité). */
  ajoute(g, { toit = false, vitre = false, sansPassager = false, pose = null } = {}) {
    if (g) this.L.push({ g, toit, vitre, sansPassager, pose });
    return this;
  }
  /** Rectangles posés à la main : [quatre coins, normale, couleur]. */
  faces(F) {
    if (F.length) this.F = F;
    return this;
  }
  /** Rend la main tous les deux mille sommets. */
  *geometrie(change) {
    const nb = this.L.reduce((s, { g }) => s + g.attributes.position.count, 0) + (this.F?.length || 0) * 4,
      pos = new Float32Array(nb * 3),
      nor = new Float32Array(nb * 3),
      col = new Float32Array(nb * 3),
      asp = new Float32Array(nb * 2),
      ind = [],
      p = [0, 0, 0],
      n = [0, 0, 0];
    let k = 0;
    const ecrit = (r, v, b, u, w) => {
      if (change) change(p, n);
      pos.set(p, k * 3);
      nor.set(n, k * 3);
      col[k * 3] = r;
      col[k * 3 + 1] = v;
      col[k * 3 + 2] = b;
      asp[k * 2] = u;
      asp[k * 2 + 1] = w;
      k++;
    };
    for (const { g, toit, vitre, sansPassager, pose } of this.L) {
      const k0 = k,
        { position: P, normal: N, color: C, aspect4: A } = g.attributes,
        S = g.userData.sorte;
      for (let i = 0; i < P.count; i++) {
        if (k % 2000 === 1999) yield;
        for (let j = 0; j < 3; j++) {
          p[j] = P.getComponent(i, j);
          n[j] = N.getComponent(i, j);
        }
        if (pose) pose(p, n);
        const o = vitre ? 1 : 0.3 + (0.7 * A.array[i * 4 + 3]) / 255; // même assombrissement que les niveaux suivants (glb.js, pourTrafic)
        if (S[i] === 2 && !toit) ecrit(o, o, o, 1, 0.3); // pavillon de la couleur de la caisse
        else if (S[i] === 4) ecrit(0.13 * o, 0.14 * o, 0.15 * o, vitre ? C.getW(i) : 0, 0.12); // glace d'un phare éteint : le fond sombre se voit à travers
        else ecrit(C.getX(i) * o, C.getY(i) * o, C.getZ(i) * o, vitre ? C.getW(i) : S[i] === 1 ? 1 : 0, A.array[i * 4] / 255);
      }
      const I = g.index.array;
      for (let t = 0; t < I.length; t += 3) if (!sansPassager || S[I[t]] !== 3) ind.push(I[t] + k0, I[t + 1] + k0, I[t + 2] + k0);
    }
    for (const [Q, m, c] of this.F || []) {
      ind.push(k, k + 1, k + 2, k, k + 2, k + 3);
      for (const q of Q) {
        for (let j = 0; j < 3; j++) [p[j], n[j]] = [q[j], m[j]];
        ecrit(...c, 0, 0.45);
      }
    }
    const g = new THREE.BufferGeometry();
    for (const [nom, T, d] of [
      ['position', pos, 3],
      ['normal', nor, 3],
      ['color', col, 3],
      ['aspect', asp, 2],
    ])
      g.setAttribute(nom, new THREE.BufferAttribute(T, d));
    g.setIndex(ind);
    return g;
  }
}

const lin = h => new THREE.Color(h).toArray(),
  BLANC = lin('#e9e9e4'),
  BLEU = lin('#1c3a7e'),
  ENCRE = lin('#26282c');
/** Plaques françaises : fond blanc, bande bleue à chaque bout, deux lettres, trois chiffres, deux lettres (des bâtons : aucune immatriculation ne se lit). */
function plaques(fiche, fin) {
  const F = [];
  for (const { x, y, z = 0, sens, inc = 0, l = 0.52, h = 0.11 } of fiche.plaques || []) {
    const c = Math.cos(inc),
      s = Math.sin(inc),
      n = [sens * c, -sens * s, 0],
      // u : le long de la plaque vue de face, de -0,5 à 0,5 ; v : vers le haut ; e : saillie
      p = (u, v, e) => [x + n[0] * e + s * v * h, y + c * v * h, z - sens * u * l],
      r = (u0, u1, v0, v1, e, col) => F.push([[p(u0, v0, e), p(u1, v0, e), p(u1, v1, e), p(u0, v1, e)], n, col]);
    r(-0.5, 0.5, -0.5, 0.5, 0.004, BLANC);
    if (!fin) continue;
    for (const b of [-1, 1]) r(b * 0.455 - 0.045, b * 0.455 + 0.045, -0.5, 0.5, 0.006, BLEU);
    for (const u of [-0.33, -0.25, -0.09, 0, 0.09, 0.25, 0.33]) r(u - 0.022, u + 0.022, -0.27, 0.27, 0.006, ENCRE);
  }
  return F;
}

/** Place une roue du fichier : la face extérieure regarde toujours dehors. */
const poseRoue = q => (p, n) => {
  if (q.z < 0) {
    p[0] = -p[0];
    p[2] = -p[2];
    n[0] = -n[0];
    n[2] = -n[2];
  }
  p[0] += q.x;
  p[1] += q.y;
  p[2] += q.z;
};

/** { proche, vitres, moyen, simple, leger, loin, ombre } d'une carrosserie, dès que le fichier de sa base est lu ({ fiche, parts }). moyen, simple : lots du fichier à prendre, selon l'appareil ; le même deux fois : une seule forme. Par petites tranches. */
export function* formes(nom, { fiche, parts }, { proche = true, moyen = 'moyen', simple = 'tablette' } = {}) {
  const c = CARROSSERIES[nom],
    change = deformation(c),
    toit = !!c.toit,
    G = {};
  if (proche) {
    const P = new Pile();
    for (const lot of ['peinture', 'divers', 'dedans', 'feux']) P.ajoute(parts.get('caisse:' + lot), { toit, sansPassager: lot === 'dedans' });
    for (const q of fiche.roues) P.ajoute(parts.get(q.objet + ':divers'), { pose: poseRoue(q) });
    G.proche = yield* P.faces(plaques(fiche, true)).geometrie(change);
    G.vitres = yield* new Pile().ajoute(parts.get('caisse:verre'), { vitre: true }).geometrie(change);
  }
  G.moyen = yield* new Pile().ajoute(parts.get(moyen), { toit }).faces(plaques(fiche, moyen !== 'leger')).geometrie(change);
  if (simple !== moyen) G.simple = yield* new Pile().ajoute(parts.get(simple), { toit }).faces(plaques(fiche, true)).geometrie(change);
  G.leger = yield* new Pile().ajoute(parts.get('leger'), { toit }).faces(plaques(fiche, false)).geometrie(change);
  const g = parts.get('leger'),
    s = silhouette(c.base, g.boundingBox || (g.computeBoundingBox(), g.boundingBox));
  if (change) {
    const { position: P, normal: N } = s.attributes,
      p = [0, 0, 0],
      n = [0, 0, 0];
    for (let i = 0; i < P.count; i++) {
      for (let j = 0; j < 3; j++) [p[j], n[j]] = [P.getComponent(i, j), N.getComponent(i, j)];
      change(p, n);
      P.setXYZ(i, ...p);
      N.setXYZ(i, ...n);
    }
  }
  G.ombre = s;
  G.loin = parts.get('loin') ? yield* new Pile().ajoute(parts.get('loin'), { toit }).geometrie(change) : s;
  G.leger.computeBoundingBox();
  const b = G.leger.boundingBox;
  G.taille = { long: b.max.x - b.min.x, haut: b.max.y, larg: 2 * Math.min(1, b.max.z) };
  return G;
}

const NOMS = Object.keys(CARROSSERIES),
  CUMUL = [];
NOMS.reduce((s, n, i) => (CUMUL[i] = s + CARROSSERIES[n].part), 0);
/** Carrosserie d'une voiture d'après son tirage (0..1), le nombre que le générateur donne à chacune : la même d'une partie à l'autre. */
export function carrosserie(h) {
  for (let i = 0; i < NOMS.length; i++) if (h * CUMUL[CUMUL.length - 1] < CUMUL[i]) return NOMS[i];
  return 'citadine';
}
