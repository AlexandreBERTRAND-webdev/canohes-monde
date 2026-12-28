// Petits objets du monde (panneaux, mobilier, clôtures, enseignes) : fabriqués par tuiles de 250 m autour du joueur, puis fondus en trois maillages par tuile
// (plaques avec leur planche de dessins, murs et supports colorés, clôtures ajourées), montrés selon la distance. Les objets modelés (bancs, lampadaires, vélos...) vont dans le lot commun (lots.js).
// Usage : J.objets.tuiles.batisseur(function* (T) { … }) ; T.plaque(…), T.meubles.ajoute(forme, …), T.clotures…, T.elements('cle') = éléments du bloc rangés dans cette tuile.
import * as THREE from 'three';
import { matieres } from './matieres.js';
import { Planche } from './planche.js';
import { finTranche, compte } from '../noyau/tranche.js';
import { decoupe } from '../rendu/plages.js';
import { creeBasCote } from '../vehicules/bas_cote.js';

export const COTE = 250;
const PAR_BLOC = 8,
  RAYON = [160, 230, 330, 420],
  // au-delà : trop fin pour se voir (par niveau de qualité)
  VU_AJOURS = [60, 90, 140, 190],
  VU_PLAQUES = [90, 120, 190, 260],
  VU_OMBRE = [0, 35, 60, 90],
  // en deçà, les murs et les haies ont leurs couronnements et leurs bosses ; au-delà, quelques faces suffisent
  VU_DETAIL = [18, 32, 50, 70],
  CELLULES = 4; // la tuile est partagée en 4 x 4 carrés qui passent de l'un à l'autre séparément

/** Tableau typé qui grandit tout seul. */
class Pile {
  constructor(Type, n = 4096) {
    this.a = new Type(n);
    this.n = 0;
  }
  place(k) {
    if (this.n + k > this.a.length) {
      const b = new this.a.constructor(Math.max(this.a.length * 2, this.n + k));
      b.set(this.a);
      this.a = b;
    }
    const i = this.n;
    this.n += k;
    return i;
  }
  coupe() {
    return this.a.slice(0, this.n);
  }
}

/** Maillage en cours : positions, normales, puis couleur et matière (meubles) ou coordonnées de dessin (plaques, clôtures). */
export class Tas {
  constructor(genre) {
    this.genre = genre;
    this.pos = new Pile(Float32Array);
    this.nor = new Pile(Int8Array);
    this.idx = new Pile(Uint32Array);
    this.morceaux = [];
    if (genre === 'meubles') {
      this.col = new Pile(Uint8Array);
      this.mat = new Pile(Uint8Array);
    } else this.uv = new Pile(Float32Array);
  }
  get sommets() {
    return this.pos.n / 3;
  }

  /** Ajoute une forme (voir formes.js) posée en (x, y) locaux à la tuile, altitude z, tournée de cap. teinte : [r, g, b] 0..255 des parties à colorer. e : échelle ou [ex, ey, ez]. */
  ajoute(f, x, y, z, cap = 0, { teinte, e = 1, penche = 0 } = {}) {
    const c = Math.cos(cap),
      s = Math.sin(cap),
      [ex, ey, ez] = Array.isArray(e) ? e : [e, e, e],
      n = f.pos.length / 3,
      b = this.sommets,
      p = this.pos.place(n * 3),
      q = this.nor.place(n * 4),
      P = this.pos.a,
      N = this.nor.a,
      ct = Math.cos(penche),
      st = Math.sin(penche);
    for (let i = 0; i < n; i++) {
      let X = f.pos[i * 3] * ex,
        Y = f.pos[i * 3 + 1] * ey;
      const Z = f.pos[i * 3 + 2] * ez;
      if (penche) {
        const t = X * ct - Y * st;
        Y = X * st + Y * ct;
        X = t;
      }
      P[p + i * 3] = x + X * c + Z * s;
      P[p + i * 3 + 1] = z + Y;
      P[p + i * 3 + 2] = -y - X * s + Z * c;
      let nx = f.nor[i * 3],
        ny = f.nor[i * 3 + 1];
      const nz = f.nor[i * 3 + 2];
      if (penche) {
        const t = nx * ct - ny * st;
        ny = nx * st + ny * ct;
        nx = t;
      }
      N[q + i * 4] = (nx * c + nz * s) * 127;
      N[q + i * 4 + 1] = ny * 127;
      N[q + i * 4 + 2] = (-nx * s + nz * c) * 127;
    }
    if (this.col) {
      const k = this.col.place(n * 4),
        C = this.col.a;
      C.set(f.col, k);
      if (teinte) for (let i = 0; i < n; i++) if (f.tein[i]) for (let j = 0; j < 3; j++) C[k + i * 4 + j] = (C[k + i * 4 + j] * teinte[j]) / 255;
      const r = this.mat.place(n * 4);
      this.mat.a.set(f.mat, r);
    } else this.uv.place(n * 2);
    const m = this.idx.place(f.idx.length),
      I = this.idx.a;
    for (let i = 0; i < f.idx.length; i++) I[m + i] = f.idx[i] + b;
    return b;
  }
  /** Un même objet dessiné deux fois, complet puis simplifié : un seul des deux se montre, selon la distance de son carré. (x, y) locaux à la tuile. */
  morceau(x, y, complet, simple) {
    const c = v => Math.min(CELLULES - 1, Math.max(0, Math.floor((v / COTE) * CELLULES))),
      a = this.idx.n;
    complet();
    const b = this.idx.n;
    simple();
    this.morceaux.push([c(y) * CELLULES + c(x), a, b, this.idx.n]);
  }
  /** Un sommet coloré (tas « meubles ») : point [x, y, z] local à la tuile, normale, couleur et matière. Rend son numéro. */
  sommet(v, n, col, mat) {
    const k = this.sommets,
      p = this.pos.place(3),
      q = this.nor.place(4),
      c = this.col.place(4),
      m = this.mat.place(4),
      P = this.pos.a,
      N = this.nor.a,
      C = this.col.a;
    P[p] = v[0];
    P[p + 1] = v[2];
    P[p + 2] = -v[1];
    N[q] = n[0] * 127;
    N[q + 1] = n[2] * 127;
    N[q + 2] = -n[1] * 127;
    C[c] = col[0];
    C[c + 1] = col[1];
    C[c + 2] = col[2];
    this.mat.a.set(mat, m);
    return k;
  }
  face(a, b, c) {
    const i = this.idx.place(3),
      I = this.idx.a;
    I[i] = a;
    I[i + 1] = b;
    I[i + 2] = c;
  }
  /** Quadrilatère a, b, c, d (points [x, y, z] locaux à la tuile), normale unique, coordonnées de dessin [u0, v0, u1, v1]. */
  quad(a, b, c, d, n, uv, col, mat) {
    const k = this.sommets,
      p = this.pos.place(12),
      q = this.nor.place(16),
      P = this.pos.a,
      N = this.nor.a;
    [a, b, c, d].forEach((v, i) => {
      P[p + i * 3] = v[0];
      P[p + i * 3 + 1] = v[2];
      P[p + i * 3 + 2] = -v[1];
      N[q + i * 4] = n[0] * 127;
      N[q + i * 4 + 1] = n[2] * 127;
      N[q + i * 4 + 2] = -n[1] * 127;
    });
    if (this.uv) {
      const t = this.uv.place(8),
        U = this.uv.a,
        [u0, v0, u1, v1] = uv;
      U.set([u0, v0, u1, v0, u1, v1, u0, v1], t);
    } else {
      const t = this.col.place(16),
        m = this.mat.place(16);
      for (let i = 0; i < 4; i++) {
        this.col.a.set(col, t + i * 4);
        this.mat.a.set(mat, m + i * 4);
      }
    }
    const r = this.idx.place(6);
    this.idx.a.set([k, k + 1, k + 2, k, k + 2, k + 3], r);
    return k;
  }
  geometrie() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos.coupe(), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(this.nor.coupe(), 4, true));
    if (this.col) {
      g.setAttribute('color', new THREE.BufferAttribute(this.col.coupe(), 4, true));
      g.setAttribute('mat', new THREE.BufferAttribute(this.mat.coupe(), 4, true));
    } else g.setAttribute('uv', new THREE.BufferAttribute(this.uv.coupe(), 2));
    if (this.lu) g.setAttribute('lu', new THREE.BufferAttribute(this.lu, 4, true));
    const i = this.idx.coupe();
    g.setIndex(new THREE.BufferAttribute(this.sommets < 65536 ? new Uint16Array(i) : i, 1));
    g.computeBoundingSphere();
    g.computeBoundingBox();
    return g;
  }
}

/**
 * Choix du dessin des morceaux d'un maillage, carré par carré : la version complète de près, la simple au loin, jamais les deux. Les triangles sont rangés une fois pour toutes
 * par carré et par version (0 pour tout ce qui n'en a qu'une) ; rendu/plages.js ne dessine que les plages utiles. Avant, `range` reprenait la liste entière et les deux
 * versions se dessinaient l'une dans l'autre : pans clairs en biais sur les murs. Générateur : une étape = une à deux millisecondes.
 */
class Niveaux {
  constructor(maillage) {
    this.cases = maillage.userData.cases;
  }
  choisit(masque) {
    this.cases.masque = masque;
  }
}
function* enNiveaux(maillage, morceaux) {
  const g = maillage.geometry,
    I = g.index.array,
    P = g.attributes.position.array,
    nt = I.length / 3,
    N = CELLULES * CELLULES * 3,
    sorte = new Uint8Array(nt).fill(255),
    nb = new Uint32Array(N + 1),
    B = new Float32Array(N * 6),
    carre = v => Math.min(CELLULES - 1, Math.max(0, Math.floor((v / COTE) * CELLULES)));
  for (const [c, a, b, d] of morceaux) {
    sorte.fill(c * 3 + 1, a / 3, b / 3);
    sorte.fill(c * 3 + 2, b / 3, d / 3);
  }
  for (let e = 0; e < B.length; e++) B[e] = e % 6 < 3 ? 1e9 : -1e9;
  for (let t = 0; t < nt; t++) {
    const a = I[t * 3] * 3;
    if (sorte[t] === 255) sorte[t] = (carre(-P[a + 2]) * CELLULES + carre(P[a])) * 3;
    const c = sorte[t];
    nb[c + 1]++;
    for (let s = 0; s < 3; s++)
      for (let k = 0, q = I[t * 3 + s] * 3; k < 3; k++) {
        const v = P[q + k],
          e = c * 6 + k;
        if (v < B[e]) B[e] = v;
        if (v > B[e + 3]) B[e + 3] = v;
      }
    if ((t & 16383) === 16383) yield;
  }
  yield;
  for (let c = 0; c < N; c++) nb[c + 1] += nb[c];
  const va = nb.slice(0, N),
    R = new I.constructor(I.length),
    q = { debuts: [], fins: [], boites: [], version: [], carre: [] };
  for (let t = 0; t < nt; t++) R.set(I.subarray(t * 3, t * 3 + 3), va[sorte[t]]++ * 3);
  for (let c = 0; c < N; c++)
    if (nb[c + 1] > nb[c]) {
      q.debuts.push(nb[c] * 3);
      q.fins.push(nb[c + 1] * 3);
      q.boites.push(...B.subarray(c * 6, c * 6 + 6));
      q.version.push(c % 3);
      q.carre.push((c / 3) | 0);
    }
  g.setIndex(new THREE.BufferAttribute(R, 1));
  decoupe(maillage, { ...q, masque: 0 });
  return new Niveaux(maillage);
}

export function tuiles(J) {
  const T = new Map(),
    file = [],
    batisseurs = [],
    indexeurs = [],
    adieux = [],
    M = matieres(J);
  let prochain = 0;
  const api = { M, batisseur: f => batisseurs.push(f), indexeur: f => indexeurs.push(f), surRetrait: f => adieux.push(f), toutes: T, ranger, enAttente: () => file.length, vide };

  /** Range un élément du bloc b, situé en (x, y) locaux, dans la liste `cle` de sa tuile. */
  function ranger(b, cle, x, y, e) {
    const i = Math.min(PAR_BLOC - 1, Math.max(0, Math.floor(x / COTE))),
      j = Math.min(PAR_BLOC - 1, Math.max(0, Math.floor(y / COTE))),
      k = j * PAR_BLOC + i,
      R = (b.rang ||= new Map());
    let L = R.get(k);
    if (!L) R.set(k, (L = {}));
    (L[cle] ||= []).push(e);
  }
  J.monde.basCote ||= creeBasCote(J.monde); // avant les indexeurs : les objets se posent sur les trottoirs dessinés du bloc
  J.monde.surBloc(function* (b) {
    for (const f of indexeurs) {
      const it = f(b);
      if (it && it.next) yield* it;
      yield;
    }
    b.objetsPrets = true;
  });
  J.monde.surDecharge(b => {
    for (const [k, t] of T)
      if (t.b === b) {
        t.mort = true;
        T.delete(k);
        for (const f of adieux) f(t);
      }
  });

  class Tuile {
    constructor(b, i, j) {
      this.b = b;
      this.niveau = J.qualite.niveau;
      this.i = i;
      this.j = j;
      this.x0 = b.x0 + i * COTE;
      this.y0 = b.y0 + j * COTE;
      this.u0 = i * COTE;
      this.v0 = j * COTE;
      this.plaques = new Tas('plaques');
      this.meubles = new Tas('meubles');
      this.clotures = new Tas('clotures');
      this.planche = new Planche(J);
      this.groupe = new THREE.Group();
      this.groupe.name = 'objets';
      this.fin = [];
    }
    elements(cle) {
      const L = this.b.rang && this.b.rang.get(this.j * PAR_BLOC + this.i);
      return (L && L[cle]) || [];
    }
    /** Plaque dessinée : (x, y) centre du bas en coordonnées de la tuile, z altitude du bas, face = direction vers laquelle elle est tournée. */
    plaque(d, x, y, z, face, o) {
      this.planche.plaque(this.plaques, d, x, y, z, face, o);
    }
    pose(tas, mat, o = {}) {
      if (!tas.idx.n) return;
      const m = new THREE.Mesh(tas.geometrie(), mat);
      m.name = 'mobilier';
      m.castShadow = false; // décidé par la distance, voir montre()
      m.receiveShadow = J.qualite.ombres;
      m.matrixAutoUpdate = false;
      this.groupe.add(m);
      return m;
    }
  }

  function* construit(t) {
    for (const f of batisseurs) {
      const it = f(t);
      if (it && it.next) yield* it;
      yield;
    }
    const tex = yield* t.planche.texture(t.plaques.uv);
    yield;
    if (tex) {
      t.plaques.lu = t.planche.lueurs(t.plaques.sommets);
      t.mPlaques = t.pose(t.plaques, M.plaques(tex));
    }
    yield;
    t.mMurs = t.pose(t.meubles, M.meubles);
    t.niveaux = [
      [t.mPlaques, t.plaques],
      [t.mMurs, t.meubles],
    ].filter(([m, tas]) => m && tas.morceaux.length);
    for (let i = 0; i < t.niveaux.length; i++) t.niveaux[i] = yield* enNiveaux(t.niveaux[i][0], t.niveaux[i][1].morceaux);
    yield;
    t.mAjours = t.pose(t.clotures, M.clotures);
    if (t.mAjours) t.mAjours.renderOrder = 2;
    t.groupe.position.set(t.u0, 0, -t.v0);
    t.groupe.matrixAutoUpdate = false;
    t.groupe.updateMatrix();
    t.b.groupe.add(t.groupe);
    t.groupe.updateMatrixWorld(true);
    for (const f of t.fin) f(t);
    t.plaques = t.meubles = t.clotures = t.planche = null;
    t.prete = true;
    montre(t);
  }
  /** Ce qui se dessine d'une tuile à cette distance, et ce qui porte une ombre. */
  function montre(t) {
    const S = J.joueur,
      q = J.qualite.niveau,
      d = Math.max(dist(t, S.x, S.y), (S.hauteurSol || 0) * 0.7),
      ombre = J.qualite.ombres && d < VU_OMBRE[q];
    if (t.mAjours) {
      t.mAjours.visible = d < VU_AJOURS[q];
      t.mAjours.castShadow = false;
    }
    if (t.mPlaques) {
      t.mPlaques.visible = d < VU_PLAQUES[q];
      t.mPlaques.castShadow = ombre && d < 30;
    }
    if (t.mMurs) t.mMurs.castShadow = ombre;
    const pres = d > VU_DETAIL[q] ? 0 : carresProches(t, S, VU_DETAIL[q]);
    for (const n of t.niveaux) n.choisit(pres);
  }
  /** Carrés de la tuile à moins de r mètres du joueur, un bit chacun. */
  function carresProches(t, S, r) {
    const c = COTE / CELLULES,
      x = S.x - t.x0,
      y = S.y - t.y0;
    let m = 0;
    for (let j = 0; j < CELLULES; j++)
      for (let i = 0; i < CELLULES; i++) if (Math.hypot(Math.max(i * c - x, 0, x - (i + 1) * c), Math.max(j * c - y, 0, y - (j + 1) * c)) < r) m |= 1 << (j * CELLULES + i);
    return m;
  }
  function retire(k, t) {
    t.mort = true;
    T.delete(k);
    for (const f of adieux) f(t);
    t.b.groupe.remove(t.groupe);
    t.groupe.traverse(o => {
      if (o.geometry && !o.geometry.userData.partage) o.geometry.dispose();
      if (o.isInstancedMesh) o.dispose();
      if (o.material && !o.material.userData.partage) {
        if (o.material.map) o.material.map.dispose();
        o.material.dispose();
      }
    });
  }
  function vide() {
    for (const [k, t] of [...T]) retire(k, t);
    file.length = 0;
  }
  const dist = (t, x, y) => Math.hypot(Math.max(t.x0 - x, 0, x - t.x0 - COTE), Math.max(t.y0 - y, 0, y - t.y0 - COTE));

  function planifie() {
    const S = J.joueur,
      h = S.hauteurSol || 0,
      base = RAYON[J.qualite.niveau] ?? 230,
      R = h > base ? 0 : Math.sqrt(base * base - h * h),
      av = Math.min(200, Math.abs(S.v || 0) * 5),
      px = S.x + Math.cos(S.cap) * av,
      py = S.y + Math.sin(S.cap) * av;
    for (const [k, t] of [...T]) if (dist(t, S.x, S.y) > R + 120 && dist(t, px, py) > R + 60) retire(k, t);
    if (!R) return;
    for (let i = Math.floor((S.x - R) / COTE); i <= Math.floor((S.x + R) / COTE); i++)
      for (let j = Math.floor((S.y - R) / COTE); j <= Math.floor((S.y + R) / COTE); j++) {
        const k = i + '_' + j;
        if (T.has(k)) continue;
        const x = (i + 0.5) * COTE,
          y = (j + 0.5) * COTE,
          b = J.monde.blocEn(x, y);
        if (!b || !b.pret || !b.objetsPrets) continue;
        const t = new Tuile(b, i - b.ix * PAR_BLOC, j - b.iy * PAR_BLOC);
        if (Math.min(dist(t, S.x, S.y), dist(t, px, py) + 20) > R) continue;
        T.set(k, t);
        file.push({ t, it: construit(t) });
      }
    file.sort((a, b) => dist(a.t, px, py) - dist(b.t, px, py));
  }
  api.maj = (dt, t) => {
    if (t > prochain) {
      prochain = t + 200;
      planifie();
      for (const q of T.values()) if (q.prete) montre(q);
    }
    if (!file.length) return;
    // large derrière l'écran d'attente ; en jeu, quelques millisecondes par image, moins si un bloc vient déjà d'en prendre. Un appareil lent garde le même rythme par seconde.
    const essai = J.prm.has('essai'),
      lent = Math.min(200, (J.dtReel || 0) * (essai ? 250 : 80)),
      debut = performance.now(),
      fin = J.charge || J.fige ? debut + (essai ? 400 : 40) : lent > 5 ? debut + lent : finTranche(J, J.qualite.tactile ? 2 : 4);
    while (file.length && performance.now() < fin) {
      const q = file[0];
      if (q.t.mort) {
        file.shift();
        continue;
      }
      try {
        if (q.it.next().done) file.shift();
      } catch (e) {
        console.error('objets de la tuile', q.t.x0, q.t.y0, e);
        file.shift();
      }
    }
    compte(J, debut);
  };
  return api;
}
