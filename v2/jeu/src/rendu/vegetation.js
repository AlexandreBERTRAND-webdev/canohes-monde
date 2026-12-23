// Domaine Nature : arbres du laser (modèles de près, imposteurs au loin), rangs de vigne, herbes, buissons et rochers semés autour du joueur.
import * as THREE from 'three';
import { Catalogue, PETITS, chargeArbres, maille } from './arbres_modeles.js';
import { U, atlasFeuilles, materiauImposteur, materiauModeles, photographie, prepareFeuilles } from './arbres_materiaux.js';
import { LIMITES, phaseRang } from './terrain.js';
import { SEMIS } from './semis.js';
import { bilan } from './nature_bilan.js';
import { finTranche, compte } from '../noyau/tranche.js';

const CASE = 25; // cases de l'index des arbres, en m
/** Distances par niveau de qualité, en m : modèle fin, modèle simple, vigne fine, vigne simple, gazon, herbes hautes, buissons et rochers,
 *  ombre proche, ombre lointaine ; puis part des arbres lointains gardés : [distance où l'on commence à éclaircir, part minimale]. */
const PORTEES = [
  { fin: 16, simple: 60, vigne: 20, rang: 60, gazon: 9, herbe: 22, brousse: 45, ombre: 0, ombreLoin: 0, part: [200, 0.15] },
  { fin: 24, simple: 85, vigne: 30, rang: 100, gazon: 12, herbe: 30, brousse: 70, ombre: 0, ombreLoin: 105, part: [300, 0.19] },
  { fin: 38, simple: 145, vigne: 46, rang: 170, gazon: 17, herbe: 44, brousse: 105, ombre: 66, ombreLoin: 240, part: [430, 0.22] },
  { fin: 50, simple: 190, vigne: 62, rang: 210, gazon: 22, herbe: 55, brousse: 130, ombre: 76, ombreLoin: 300, part: [560, 0.26] },
];
const VIDE = new THREE.Matrix4();

/** Un lot d'instances : tableaux aP (x, y, z, cap) et aQ (hauteur, largeur, teinte, ligne du modèle). Toutes les essences sont dans le même lot. */
class Lot {
  constructor(quads, mat, groupe, { nom = 'végétal', ombre = false, recoit = true } = {}) {
    const g = (this.g = new THREE.InstancedBufferGeometry()),
      base = maille(quads);
    g.setIndex(base.index);
    g.setAttribute('position', base.attributes.position);
    g.setAttribute('normal', base.attributes.normal);
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
    g.instanceCount = 0;
    this.cap = 0;
    this.n = 0;
    const m = (this.m = new THREE.Mesh(g, mat));
    m.frustumCulled = false;
    m.castShadow = ombre;
    m.receiveShadow = recoit;
    m.customDepthMaterial = mat.userData.ombre;
    m.visible = false;
    m.name = nom;
    groupe.add(m);
  }
  debut() {
    this.n = 0;
  }
  place(n) {
    if (n <= this.cap) return;
    const c = Math.max(64, Math.ceil(n * 1.5)),
      P = new Float32Array(c * 4),
      Q = new Float32Array(c * 4);
    if (this.P) {
      P.set(this.P.subarray(0, this.n * 4));
      Q.set(this.Q.subarray(0, this.n * 4));
    }
    this.g.dispose();
    this.P = P;
    this.Q = Q;
    this.cap = c;
    for (const [k, a] of [
      ['aP', P],
      ['aQ', Q],
    ]) {
      const b = new THREE.InstancedBufferAttribute(a, 4);
      b.setUsage(THREE.DynamicDrawUsage);
      this.g.setAttribute(k, b);
    }
    this.g._maxInstanceCount = undefined;
  }
  ajoute(x, y, z, cap, h, l, t, ligne) {
    this.place(this.n + 1);
    const o = this.n++ * 4,
      P = this.P,
      Q = this.Q;
    P[o] = x;
    P[o + 1] = y;
    P[o + 2] = z;
    P[o + 3] = cap;
    Q[o] = h;
    Q[o + 1] = l;
    Q[o + 2] = t;
    Q[o + 3] = ligne;
  }
  /** Ajoute un tableau d'instances toutes prêtes (8 nombres chacune). */
  colle(T) {
    const k = T.length / 8;
    if (!k) return;
    this.place(this.n + k);
    for (let i = 0; i < k; i++) {
      const o = (this.n + i) * 4,
        s = i * 8;
      for (let j = 0; j < 4; j++) {
        this.P[o + j] = T[s + j];
        this.Q[o + j] = T[s + 4 + j];
      }
    }
    this.n += k;
  }
  fin() {
    this.g.instanceCount = this.n;
    this.m.visible = this.n > 0;
    if (!this.n) return;
    for (const k of ['aP', 'aQ']) {
      const a = this.g.attributes[k];
      a.clearUpdateRanges();
      a.addUpdateRange(0, this.n * 4);
      a.needsUpdate = true;
    }
  }
}

/** Lot qui ne sert qu'aux ombres : jamais dessiné à l'écran. `large(camera)` dit combien d'instances dessiner dans la cascade en cours. */
function lotOmbre(quads, mat, groupe, combien) {
  const l = new Lot(quads, mat, groupe, { nom: 'végétal ombre', ombre: true });
  l.m.onBeforeShadow = (r, o, c, lumiere) => (l.g.instanceCount = combien(lumiere) ? l.n : 0);
  l.m.onBeforeRender = () => (l.g.instanceCount = 0);
  return l;
}

let G = null; // état du module

export const lisAvance = J => prepareFeuilles(J.qualite.niveau > 1);

export async function init(J) {
  const niv = J.qualite.niveau,
    cat = new Catalogue(),
    [atlas, arbres] = await Promise.all([atlasFeuilles(niv > 1), chargeArbres(cat)]),
    petits = {};
  for (const [n, f] of Object.entries(PETITS)) {
    const F = f();
    petits[n] = { lignes: F.map(q => cat.ajoute(q, n === 'rocher' ? 384 : 128)), quads: Math.max(...F.map(q => q.quads)) };
  }
  U.tModeles.value = cat.texture();
  const photo = photographie(J, atlas.texture, arbres, niv > 1 ? 128 : niv ? 96 : 64),
    groupe = new THREE.Group();
  groupe.name = 'végétation proche';
  J.scene.add(groupe);
  const sans = [0, 1, 1, 1],
    mat = {
      fin: materiauModeles(atlas.texture, { fondu: sans, efface: 1.9, finPlein: 0.5 }),
      simple: materiauModeles(atlas.texture, { fondu: sans, efface: 1.9, finPlein: 0.97 }),
      ombre: materiauModeles(atlas.texture),
      vigne: materiauModeles(atlas.texture, { fondu: sans, efface: 0.7, finPlein: 0.5 }),
      herbe: materiauModeles(atlas.texture, { fondu: sans, efface: 0.35, sol: true }),
      brousse: materiauModeles(atlas.texture, { fondu: sans, efface: 0.7 }),
      roche: materiauModeles(J.nature.roche, { fondu: sans, roche: true, finPlein: 0.9 }),
      imp: materiauImposteur(photo, sans, [500, 0.25]),
      leger: materiauImposteur(photo, [0, 1, 1e6, 1], [3500, 0.4]),
    };
  G = { J, groupe, mat, arbres, petits, moyennes: atlas.moyennes, ancre: { x: J.monde.F.x, y: J.monde.F.y }, vu: { x: 1e9, y: 1e9, dir: new THREE.Vector3() }, blocs: new Set(), tuiles: new Set() };
  // la première cascade d'ombre est toujours la plus étroite
  const proche = c => G.P.ombre > 0 && c.right - c.left < G.P.ombre * 2.6;
  G.lots = {
    fin: new Lot(arbres.max[0], mat.fin, groupe, { nom: 'arbres fins' }),
    simple: new Lot(arbres.max[1], mat.simple, groupe, { nom: 'arbres simples' }),
    ombre: lotOmbre(arbres.max[1], mat.ombre, groupe, c => proche(c)),
    ombreLoin: lotOmbre(arbres.max[2], mat.ombre, groupe, c => !proche(c)),
  };
  const lot = (nom, m, quads, o) => new Lot(quads, mat[m], groupe, { nom, ...o });
  const max = (...n) => Math.max(...n.map(k => petits[k].quads));
  G.semis = [
    new Semis(J, 40, 'vigne', lot('vigne', 'vigne', max('vigne'), { ombre: true }), 'vigne'),
    new Semis(J, 80, 'rang', lot('rangs', 'vigne', max('rang')), 'rang'),
    new Semis(J, 8, 'gazon', lot('gazon', 'herbe', max('gazon', 'gazonSec')), 'gazon'),
    new Semis(J, 16, 'herbe', lot('herbes', 'herbe', max('verte', 'epis')), 'herbe'),
    new Semis(J, 40, 'brousse', lot('buissons', 'brousse', max('buisson', 'genet'), { ombre: true }), 'brousse'),
    new Semis(J, 40, 'brousse', lot('rochers', 'roche', max('rocher'), { ombre: true }), 'rocher'),
  ];
  // chaque semis a son propre fondu : la vigne simple et le gazon ont besoin de leur matériau
  G.semis[1].lot.m.material = mat.rang = materiauModeles(atlas.texture, { fondu: sans, finPlein: 0.97 });
  G.semis[2].lot.m.material = mat.gazon = materiauModeles(atlas.texture, { fondu: sans, efface: 0.3, sol: true });
  J.nature = Object.assign(J.nature || {}, { photo, bilan: () => bilan(J, G.lots), regleQualite: n => regle(J, n) });
  regle(J, niv);
  const change = () => G.niveau !== J.qualite.niveau && regle(J, J.qualite.niveau);
  J.bus.ecoute('option', change);
  J.bus.ecoute('qualite', change);
  J.monde.surBloc(function* (b) {
    yield* prepareArbres(J, b);
    G.blocs.add(b);
    G.vu.x = 1e9;
  });
  J.monde.surDecharge(b => {
    G.blocs.delete(b);
    for (const m of G.tuiles) if (m.userData.bloc === b) G.tuiles.delete(m);
    G.vu.x = 1e9;
  });
  J.bus.ecoute('photo', b => [2, 3].forEach(k => G.semis[k].oublie(b))); // les herbes prennent la couleur du sol dès que la photo est là
  J.bus.ecoute('bloc', b => {
    if (b.leger) arbresLegers(J, b);
    else for (const s of G.semis) s.oublie(b);
  });
  const cale = F => groupe.position.set(G.ancre.x - F.x, 0, -(G.ancre.y - F.y));
  J.bus.ecoute('origine', F => {
    if (Math.hypot(F.x - G.ancre.x, F.y - G.ancre.y) > 2500) {
      G.ancre.x = F.x;
      G.ancre.y = F.y;
      for (const s of G.semis) s.vide();
      G.vu.x = 1e9;
    }
    cale(F);
  });
}

/** Portées selon le niveau de qualité ; peut changer en cours de jeu. */
function regle(J, niveau) {
  const P = PORTEES[niveau],
    M = G.mat,
    f = (m, ...v) => m.userData.uFondu.value.set(...v);
  Object.assign(G, { niveau, P });
  J.nature.uLim.value.set(...LIMITES[niveau], P.simple);
  G.vu.x = 1e9;
  // bords de feuilles lissés par l'image à 4 échantillons ; dessiné droit à l'écran, ce lissage rendrait la page visible à travers
  const lisse = (J.qualite.finitions ?? niveau) > 1;
  for (const m of [M.fin, M.simple, M.vigne, M.rang, M.gazon, M.herbe, M.brousse])
    if (m.alphaToCoverage !== lisse) {
      m.alphaToCoverage = lisse;
      m.needsUpdate = true;
    }
  f(M.fin, 0, 1, P.fin, P.fin * 0.35);
  f(M.simple, P.fin, P.fin * 0.35, P.simple, P.simple * 0.22);
  f(M.imp, P.simple * 0.96, P.simple * 0.24, 1e6, 1);
  M.imp.userData.uPart.value.set(...P.part);
  f(M.vigne, 0, 1, P.vigne, 14);
  f(M.rang, P.vigne, 14, P.rang, P.rang * 0.25);
  f(M.gazon, 0, 1, P.gazon, P.gazon * 0.5);
  f(M.herbe, 0, 1, P.herbe, P.herbe * 0.45);
  for (const m of [M.brousse, M.roche]) f(m, 0, 1, P.brousse, P.brousse * 0.35);
  for (const s of G.semis) {
    s.rayon = P[s.portee] + 4;
    s.x = 1e9;
    s.lot.m.castShadow = s.ombre && niveau > 0;
  }
  for (const n of ['ombre', 'ombreLoin']) G.lots[n].m.castShadow = P[n] > 0;
}

// ── arbres du laser ──
const quad = new THREE.PlaneGeometry(1, 1);
/** Imposteurs d'une tuile. P : positions sur 16 bits dans la boîte (o, e) puis rang de l'arbre ; les premiers rangs restent affichés au loin. */
function mailleImposteurs(P, Q, n, o, e, mat) {
  const g = new THREE.InstancedBufferGeometry();
  g.setIndex(quad.index.clone());
  g.setAttribute('position', quad.attributes.position.clone());
  g.setAttribute('aP', new THREE.InstancedBufferAttribute(P, 4, true));
  g.setAttribute('aQ', new THREE.InstancedBufferAttribute(Q, 4, true));
  g.instanceCount = n;
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0.5, 0.5, 0.5), 0.5 * Math.sqrt(3) + 12 / Math.max(e[0], 1));
  const m = new THREE.Mesh(g, mat);
  m.position.set(...o);
  m.scale.set(...e);
  m.updateMatrix();
  m.matrixAutoUpdate = false;
  m.name = 'arbres';
  m.userData.n = n;
  return m;
}
const alea = (a, b) => {
  const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453;
  return v - Math.floor(v);
};
/** Ordre d'effacement au loin : au hasard, les plus larges restant les derniers. */
function rangs(a, f, x, y, l) {
  const I = Array.from({ length: f - a }, (_, k) => a + k),
    s = new Float32Array(f - a);
  for (const i of I) s[i - a] = alea(x[i], y[i]) - Math.min(0.45, l[i] / 320);
  return I.sort((p, q) => s[p - a] - s[q - a]);
}
/** Tuile d'imposteurs : positions et mesures des arbres d'indices I, coin (x0, y0), côté T. */
function tuile(I, A, x0, y0, T, mat) {
  const n = I.length,
    P = new Uint16Array(n * 4),
    Q = new Uint8Array(n * 4);
  let zmin = 1e9,
    zmax = -1e9;
  for (const i of I) {
    zmin = Math.min(zmin, A.z[i]);
    zmax = Math.max(zmax, A.z[i]);
  }
  const dz = Math.max(1, zmax - zmin);
  I.forEach((i, k) => {
    P.set([((A.x[i] / 8 - x0) / T) * 65535, ((A.z[i] - zmin) / dz) * 65535, (1 - (A.y[i] / 8 - y0) / T) * 65535, ((k + 0.5) / n) * 65535], k * 4);
    Q.set([A.h[i], A.l[i], A.e[i], A.c[i]], k * 4);
  });
  return mailleImposteurs(P, Q, n, [x0, zmin, -(y0 + T)], [T, dz, T], mat);
}
const CYPRES = 7,
  PEUPLIER = 12;
/** Tableaux d'un bloc. Une couronne trop large pour un cyprès ou un peuplier devient un feuillu : étiré, le modèle ferait un rideau de branches. */
function lisArbres(b, M) {
  const A = Object.fromEntries(['x', 'y', 'h', 'l', 'e', 'c'].map(k => [k, b.tab(M[k])])),
    e = (A.e = A.e.slice());
  for (let i = 0; i < e.length; i++) if ((e[i] === CYPRES && A.l[i] > A.h[i] * 0.48) || (e[i] === PEUPLIER && A.l[i] > A.h[i] * 1.2)) e[i] = 0;
  return A;
}

/** Aucun arbre au milieu d'une route, à travers un pont ni dans un passage souterrain : ceux que le calcul y a laissés sont réduits à rien. */
function degageChaussee(b, A, debut, ordre, m) {
  const { x, y, z, h, l } = A;
  for (const r of b.meta.routes || []) {
    if (r.n > 4) continue;
    const p = r.p,
      marge = r.l / 2 + (r.niv < 0 ? 2.6 : 0.2); // sous terre, les branches traverseraient le mur
    for (let i = 0; i < p.length - 3; i += 3) {
      const X = p[i] - b.x0,
        Y = p[i + 1] - b.y0,
        dx = p[i + 3] - p[i],
        dy = p[i + 4] - p[i + 1],
        L2 = dx * dx + dy * dy || 1e-9,
        c = v => Math.max(0, Math.min(m - 1, Math.floor(v / CASE)));
      for (let cj = c(Math.min(Y, Y + dy) - marge); cj <= c(Math.max(Y, Y + dy) + marge); cj++)
        for (let ci = c(Math.min(X, X + dx) - marge); ci <= c(Math.max(X, X + dx) + marge); ci++)
          for (let k = debut[cj * m + ci]; k < debut[cj * m + ci + 1]; k++) {
            const q = ordre[k],
              ex = x[q] / 8 - X,
              ey = y[q] / 8 - Y,
              u = Math.max(0, Math.min(1, (ex * dx + ey * dy) / L2));
            if (Math.hypot(ex - dx * u, ey - dy * u) > marge) continue;
            const route = p[i + 2] + (p[i + 5] - p[i + 2]) * u;
            if (r.niv > 0 ? z[q] + h[q] / 5 < route - 0.3 : r.niv < 0 && z[q] > route + 4) continue; // sous le pont, au-dessus du tunnel : il reste
            h[q] = l[q] = 0;
          }
    }
  }
}

/** Altitudes, index par cases de 25 m et imposteurs par tuile de 500 m. */
function* prepareArbres(J, b) {
  const M = b.meta.arbres;
  if (!M || !M.n) return;
  const A = lisArbres(b, M),
    { x, y } = A,
    n = M.n,
    z = (A.z = new Float32Array(n)),
    m = 2000 / CASE,
    debut = new Uint32Array(m * m + 1),
    ordre = new Uint32Array(n);
  for (let i = 0; i < n; i++) {
    z[i] = J.monde.solEn(b.x0 + x[i] / 8, b.y0 + y[i] / 8) - 0.06;
    if ((i & 2047) === 2047) yield;
  }
  const cs = i => Math.min(m - 1, (y[i] / 8 / CASE) | 0) * m + Math.min(m - 1, (x[i] / 8 / CASE) | 0);
  for (let i = 0; i < n; i++) debut[cs(i) + 1]++;
  for (let k = 0; k < m * m; k++) debut[k + 1] += debut[k];
  const pos = debut.slice();
  for (let i = 0; i < n; i++) ordre[pos[cs(i)]++] = i;
  degageChaussee(b, A, debut, ordre, m);
  yield;
  for (let t = 0; t < 16; t++) {
    if (M.t[t + 1] <= M.t[t]) continue;
    const q = tuile(rangs(M.t[t], M.t[t + 1], x, y, A.l), A, (t >> 2) * 500, (t & 3) * 500, 500, G.mat.imp);
    q.userData.bloc = b;
    q.userData.centre = [b.x0 + (t >> 2) * 500 + 250, b.y0 + (t & 3) * 500 + 250];
    b.groupe.add(q);
    G.tuiles.add(q);
    yield;
  }
  b.arbres = { ...A, debut, ordre, m };
}

/** Échantillon d'arbres d'un bloc lointain. */
function arbresLegers(J, b) {
  const M = b.meta && b.meta.arbres;
  if (!M || !M.n || b.arbresPoses) return;
  b.arbresPoses = true;
  const A = lisArbres(b, M),
    T = b.meta.ter,
    n = M.n;
  A.z = Float32Array.from({ length: n }, (_, i) => T.z0 + T.dz * b.H[Math.min(T.n - 1, Math.round(A.y[i] / 8 / T.pas)) * T.n + Math.min(T.n - 1, Math.round(A.x[i] / 8 / T.pas))] - 0.5);
  b.groupe.add(tuile(rangs(0, n, A.x, A.y, A.l), A, 0, 0, 2000, G.mat.leger));
}

/** Au loin, on ne dessine que les premiers rangs de chaque tuile (même règle que le shader, prise au point le plus proche de la tuile). */
function eclaircit(x, y, h) {
  const [d0, min] = G.P.part;
  for (const m of G.tuiles) {
    const c = m.userData.centre,
      d = Math.hypot(Math.max(0, Math.abs(c[0] - x) - 250), Math.max(0, Math.abs(c[1] - y) - 250), h),
      part = Math.min(1, Math.max(min, d0 / Math.max(1, d)));
    m.geometry.instanceCount = Math.min(m.userData.n, Math.ceil(m.userData.n * part * 1.15));
  }
}

/** Champ de vision élargi : ce qui y entrera d'ici la prochaine mise à jour est déjà compté. */
const champ = new THREE.Frustum(),
  boule = new THREE.Sphere();
function vise(J) {
  const c = J.camera;
  champ.setFromProjectionMatrix(VIDE.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse), c.coordinateSystem, c.reversedDepth);
}

/** Répartit les arbres proches entre modèles fins, simples et ombres. Seuls les arbres du champ de vision vont dans les deux premiers. */
function trie(J) {
  const { P, lots, arbres } = G,
    R = Math.max(P.simple, P.ombreLoin, P.ombre) + 10,
    h = J.joueur.hauteurSol || 0,
    F = J.monde.F,
    ox = J.camera.position.x + F.x,
    oy = -J.camera.position.z + F.y,
    R2 = P.simple + 8;
  for (const l of Object.values(lots)) l.debut();
  vise(J);
  if (h < R)
    for (const b of G.blocs) {
      const A = b.arbres;
      if (!A) continue;
      const lx = ox - b.x0,
        ly = oy - b.y0;
      if (lx < -R || ly < -R || lx > 2000 + R || ly > 2000 + R) continue;
      const borne = v => Math.min(A.m - 1, Math.max(0, Math.floor(v / CASE))),
        dx0 = b.x0 - G.ancre.x,
        dy0 = b.y0 - G.ancre.y;
      for (let j = borne(ly - R); j <= borne(ly + R); j++)
        for (let i = borne(lx - R); i <= borne(lx + R); i++) {
          const k0 = A.debut[j * A.m + i],
            k1 = A.debut[j * A.m + i + 1];
          if (k0 === k1) continue;
          const cx = (i + 0.5) * CASE,
            cy = (j + 0.5) * CASE,
            dc = Math.hypot(cx - lx, cy - ly);
          if (dc > R + CASE) continue;
          boule.center.set(b.x0 + cx - F.x, A.z[A.ordre[k0]] + 6, -(b.y0 + cy - F.y));
          boule.radius = 26 + dc * 0.12;
          const vu = champ.intersectsSphere(boule);
          for (let k = k0; k < k1; k++) {
            const q = A.ordre[k],
              X = A.x[q] / 8,
              Y = A.y[q] / 8,
              d = Math.hypot(X - lx, Y - ly, h * 0.8),
              e = A.e[q],
              v = (A.x[q] * 5 + A.y[q] * 3) % arbres.variantes,
              met = (l, n) => l.ajoute(X + dx0, A.z[q], -(Y + dy0), ((A.x[q] * 7 + A.y[q] * 13) % 628) / 100, A.h[q] / 5, A.l[q] / 10, A.c[q], arbres.ligne(e, v, n));
            if (vu && d < P.fin + 4) met(lots.fin, 0);
            if (vu && d > P.fin * 0.65 - 4 && d < R2) met(lots.simple, 1);
            if (d < P.ombre) met(lots.ombre, 1);
            if (d < P.ombreLoin && A.h[q] > 12) met(lots.ombreLoin, 2); // plus de 2,4 m
          }
        }
    }
  for (const l of Object.values(lots)) l.fin();
}

// ── semis autour du joueur ──
const melange = (a, b, s) => {
  let h = Math.imul(a, 374761393) ^ Math.imul(b, 668265263) ^ Math.imul(s, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
};
const suite = g => () => {
  g = (g + 0x6d2b79f5) | 0;
  let t = Math.imul(g ^ (g >>> 15), 1 | g);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
/** Cellules carrées remplies à la demande ; chaque cellule garde ses instances (8 nombres chacune). portee : nom de la distance dans PORTEES. */
class Semis {
  constructor(J, taille, portee, lot, sorte) {
    Object.assign(this, { J, taille, portee, rayon: 0, lot, ombre: lot.m.castShadow, seme: SEMIS[sorte], graine: sorte.length * 31 + taille, cases: new Map(), sale: false, x: 1e9, y: 1e9, file: [] });
  }
  vide() {
    this.cases.clear();
    this.x = 1e9;
  }
  oublie(b) {
    for (const [k, c] of this.cases) if (c.x0 < b.x0 + 2000 && c.x0 + this.taille > b.x0 && c.y0 < b.y0 + 2000 && c.y0 + this.taille > b.y0) this.cases.delete(k);
    this.x = 1e9;
  }
  /** Liste les cellules à remplir, de la plus proche à la plus lointaine, et oublie celles qui sont sorties. */
  recense(x, y, actif) {
    const T = this.taille,
      R = this.rayon,
      vus = new Set();
    this.x = x;
    this.y = y;
    this.file = [];
    if (actif)
      for (let i = Math.floor((x - R) / T); i <= Math.floor((x + R) / T); i++)
        for (let j = Math.floor((y - R) / T); j <= Math.floor((y + R) / T); j++) {
          const d = Math.hypot(Math.max(i * T - x, 0, x - (i + 1) * T), Math.max(j * T - y, 0, y - (j + 1) * T));
          if (d > R) continue;
          const k = i + '_' + j;
          vus.add(k);
          if (!this.cases.has(k)) this.file.push([d, k, i, j]);
        }
    for (const k of this.cases.keys())
      if (!vus.has(k)) {
        this.cases.delete(k);
        this.sale = true;
      }
    this.file.sort((a, b) => a[0] - b[0]);
  }
  maj(x, y, actif) {
    const T = this.taille;
    if (Math.hypot(x - this.x, y - this.y) > T * 0.35 || actif !== this.actif) this.recense(x, y, actif);
    this.actif = actif;
    if (!this.file.length && !this.sale) return;
    const debut = performance.now(),
      lent = (this.J.dtReel || 0) * 40, // un appareil lent garde le même rythme par seconde
      fin = this.J.charge ? debut + 20 : lent > 1.5 ? debut + 0.9 + Math.min(8, lent) : finTranche(this.J, 0.9 + lent);
    while (this.file.length && performance.now() < fin) {
      const [, k, i, j] = this.file.shift(),
        c = { x0: i * T, y0: j * T, t: [] };
      if (!this.J.monde.blocEn(c.x0 + T / 2, c.y0 + T / 2)) continue;
      this.seme(this.J, c, T, suite(melange(i, j, this.graine)), G);
      this.cases.set(k, c);
      this.sale = true;
    }
    if (this.sale && (!this.file.length || (this.tour = (this.tour | 0) + 1) % 12 === 0)) {
      this.sale = false;
      this.lot.debut();
      for (const c of this.cases.values()) this.lot.colle(c.t);
      this.lot.fin();
    }
    compte(this.J, debut);
  }
}

const regard = new THREE.Vector3();
export function maj(J, dt) {
  if (!G) return;
  const S = J.joueur,
    h = S.hauteurSol || 0,
    F = J.monde.F,
    x = J.camera.position.x + F.x || S.x,
    y = -J.camera.position.z + F.y || S.y,
    v = G.vu;
  U.uT.value = (U.uT.value + (J.dtReel ?? dt)) % 10000;
  U.uOeil.value.copy(J.camera.position);
  // de l'oeil à l'arrière de la voiture suivie, rien ne doit cacher la vue ; ailleurs (à bord, en vol), le segment se réduit à l'oeil
  if (J.joueur.mode === 'voiture' && J.vue?.nom === 'poursuite') {
    const S = J.joueur,
      v = J.monde.versScene(S.x, S.y, (S.z || 0) + 1, U.uVoiture.value),
      d = v.distanceTo(J.camera.position);
    if (d > 40) v.copy(J.camera.position);
    else if (d > 2.2) v.lerp(J.camera.position, 2.2 / d);
  } else U.uVoiture.value.copy(J.camera.position);
  J.camera.getWorldDirection(regard);
  if (Math.hypot(x - v.x, y - v.y) > 4 || Math.abs(h - (v.h || 0)) > 6 || regard.dot(v.dir) < 0.9965) {
    Object.assign(v, { x, y, h });
    v.dir.copy(regard);
    trie(J);
    eclaircit(x, y, h);
  }
  for (const s of G.semis) s.maj(x, y, h < 60 || (s.rayon > 100 && h < 160));
}
