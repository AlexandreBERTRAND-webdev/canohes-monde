// Domaine Nature : arbres du laser (modèles de près, imposteurs au loin), rangs de vigne, herbes, buissons et rochers semés autour du joueur.
import * as THREE from 'three';
import { ESSENCES, PETITS } from './arbres_modeles.js';
import { U, atlasFeuilles, materiauFeuillage, materiauImposteur, photographie } from './arbres_materiaux.js';
import { LIMITES, phaseRang } from './terrain.js';
import { bilan } from './nature_bilan.js';

const CASE = 50; // cases de l'index des arbres, en m
// distances par niveau de qualité : modèle fin jusqu'à, modèle simple jusqu'à, vigne fine, vigne simple, herbe
const PORTEES = [
  [22, 75, 24, 60, 14],
  [34, 120, 38, 120, 24],
  [52, 185, 60, 190, 38],
  [75, 240, 80, 240, 48],
];

/** Un lot d'instances d'un même modèle : tableaux aP (x, y, z, cap) et aQ (hauteur, largeur, teinte, épaisseur). */
class Lot {
  constructor(geo, mat, ombre, groupe) {
    const g = (this.g = new THREE.InstancedBufferGeometry());
    g.setIndex(geo.index);
    for (const [n, a] of Object.entries(geo.attributes)) g.setAttribute(n, a);
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
    g.instanceCount = 0;
    this.cap = 0;
    this.n = 0;
    const m = (this.m = new THREE.Mesh(g, mat));
    m.frustumCulled = false;
    m.castShadow = ombre;
    m.receiveShadow = ombre;
    m.customDepthMaterial = mat.userData.ombre;
    m.visible = false;
    m.name = 'végétal';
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
  ajoute(x, y, z, cap, h, l, t, e = 0) {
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
    Q[o + 3] = e;
  }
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

let G = null; // état du module

export async function init(J) {
  const niv = J.qualite.niveau,
    atlas = await atlasFeuilles();
  const fins = ESSENCES.map(e => e.fait(1)),
    simples = ESSENCES.map(e => e.fait(0)),
    photo = photographie(J, atlas, fins, niv > 0 ? 128 : 96);
  const groupe = new THREE.Group();
  groupe.name = 'végétation proche';
  J.scene.add(groupe);
  const ombre = J.qualite.ombres,
    sans = [0, 1, 1, 1],
    mFin = materiauFeuillage(atlas, sans),
    mSimple = materiauFeuillage(atlas, sans),
    mImp = materiauImposteur(photo, sans),
    mLeger = materiauImposteur(photo, [0, 1, 1e6, 1]);
  const mVigne = materiauFeuillage(atlas, sans),
    mRang = materiauFeuillage(atlas, sans),
    mHerbe = materiauFeuillage(atlas, sans),
    mBuisson = materiauFeuillage(atlas, sans),
    mRocher = materiauFeuillage(J.nature.roche, sans);
  G = {
    J,
    groupe,
    ancre: { x: J.monde.F.x, y: J.monde.F.y },
    fins: fins.map(g => new Lot(g, mFin, ombre, groupe)),
    simples: simples.map(g => new Lot(g, mSimple, ombre, groupe)),
    mImp,
    mLeger,
    vu: { x: 1e9, y: 1e9 },
    blocs: new Set(),
  };
  const lot = (n, m, o = ombre) => new Lot(PETITS[n](), m, o, groupe);
  G.semis = [
    new Semis(J, 40, { vigne: lot('vigne', mVigne) }, semeVigne(1.25)),
    new Semis(J, 80, { rang: lot('rang', mRang, false) }, semeVigne(4)),
    new Semis(J, 16, { herbe: lot('herbe', mHerbe, false), seche: lot('seche', mHerbe, false) }, semeHerbe),
    new Semis(J, 40, { romarin: lot('romarin', mBuisson), genet: lot('genet', mBuisson), rocher: lot('rocher', mRocher) }, semeGarrigue),
  ];
  J.nature = Object.assign(J.nature || {}, { arbresLegers: b => arbresLegers(J, b), photo, bilan: () => bilan(J), regleQualite: n => regle(J, n) });
  G.mat = { mFin, mSimple, mImp, mVigne, mRang, mHerbe, mBuisson, mRocher };
  regle(J, niv);
  J.bus.ecoute('option', () => {
    if (G.niveau !== J.qualite.niveau) regle(J, J.qualite.niveau);
  });
  J.monde.surBloc(function* (b) {
    yield* prepareArbres(J, b);
    G.blocs.add(b);
    G.vu.x = 1e9;
  });
  J.monde.surDecharge(b => {
    G.blocs.delete(b);
    G.vu.x = 1e9;
  });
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
  const [R1, R2, V1, V2, RH] = PORTEES[niveau],
    M = G.mat,
    f = (m, ...v) => m.userData.uFondu.value.set(...v);
  Object.assign(G, { niveau, R1, R2, V1, V2, RH });
  J.nature.uLim.value.set(...LIMITES[niveau], 0);
  G.vu.x = 1e9;
  f(M.mFin, 0, 1, R1, R1 * 0.3);
  f(M.mSimple, R1, R1 * 0.3, R2, R2 * 0.2);
  f(M.mImp, R2 * 0.95, R2 * 0.2, 1e6, 1);
  f(M.mVigne, 0, 1, V1, 14);
  f(M.mRang, V1, 14, V2, 40);
  f(M.mHerbe, 0, 1, RH, RH * 0.4);
  for (const m of [M.mBuisson, M.mRocher]) f(m, 0, 1, RH * 2.6, RH * 0.8);
  [V1 + 12, V2 + 5, RH, RH * 2.6].forEach((r, i) => {
    G.semis[i].rayon = r;
    G.semis[i].x = 1e9;
  });
}

// ── arbres du laser ──
const quad = new THREE.PlaneGeometry(1, 1);
function mailleImposteurs(P, Q, n, centre, rayon, mat) {
  const g = new THREE.InstancedBufferGeometry();
  g.setIndex(quad.index.clone());
  g.setAttribute('position', quad.attributes.position.clone());
  g.setAttribute('aP', new THREE.InstancedBufferAttribute(P, 3));
  g.setAttribute('aQ', new THREE.InstancedBufferAttribute(Q, 4));
  g.instanceCount = n;
  g.boundingSphere = new THREE.Sphere(centre, rayon);
  const m = new THREE.Mesh(g, mat);
  m.name = 'arbres';
  return m;
}

/** Altitudes, index par cases de 50 m et imposteurs par tuile de 500 m. */
function* prepareArbres(J, b) {
  const A = b.meta.arbres;
  if (!A || !A.n) return;
  const [x, y, h, l, e, c] = ['x', 'y', 'h', 'l', 'e', 'c'].map(k => b.tab(A[k])),
    n = A.n,
    z = new Float32Array(n),
    m = 2000 / CASE,
    debut = new Uint32Array(m * m + 1),
    ordre = new Uint32Array(n);
  for (let t = 0; t < 16; t++) {
    const a = A.t[t],
      f = A.t[t + 1];
    if (f <= a) continue;
    const P = new Float32Array((f - a) * 3),
      Q = new Uint8Array((f - a) * 4);
    let zmin = 1e9,
      zmax = -1e9;
    for (let i = a; i < f; i++) {
      const k = i - a,
        X = x[i] / 8,
        Y = y[i] / 8,
        Z = (z[i] = J.monde.solEn(b.x0 + X, b.y0 + Y) - 0.06);
      P[k * 3] = X;
      P[k * 3 + 1] = Z;
      P[k * 3 + 2] = -Y;
      Q[k * 4] = h[i];
      Q[k * 4 + 1] = l[i];
      Q[k * 4 + 2] = e[i];
      Q[k * 4 + 3] = c[i];
      if (Z < zmin) zmin = Z;
      if (Z > zmax) zmax = Z;
      if ((k & 2047) === 2047) yield;
    }
    const i = t >> 2,
      j = t & 3;
    b.groupe.add(mailleImposteurs(P, Q, f - a, new THREE.Vector3(i * 500 + 250, (zmin + zmax) / 2 + 8, -(j * 500 + 250)), 370 + (zmax - zmin) / 2, G.mImp));
    yield;
  }
  const cs = i => Math.min(m - 1, (y[i] / 8 / CASE) | 0) * m + Math.min(m - 1, (x[i] / 8 / CASE) | 0);
  for (let i = 0; i < n; i++) debut[cs(i) + 1]++;
  for (let k = 0; k < m * m; k++) debut[k + 1] += debut[k];
  const pos = debut.slice();
  for (let i = 0; i < n; i++) ordre[pos[cs(i)]++] = i;
  b.arbres = { x, y, z, h, l, e, c, debut, ordre, m };
}

/** Échantillon d'arbres d'un bloc lointain. */
function arbresLegers(J, b) {
  const A = b.meta && b.meta.arbres;
  if (!A || !A.n || b.arbresPoses) return null;
  b.arbresPoses = true;
  const [x, y, h, l, e, c] = ['x', 'y', 'h', 'l', 'e', 'c'].map(k => b.tab(A[k])),
    n = A.n,
    P = new Float32Array(n * 3),
    Q = new Uint8Array(n * 4),
    T = b.meta.ter;
  let zmin = 1e9,
    zmax = -1e9;
  for (let i = 0; i < n; i++) {
    const X = x[i] / 8,
      Y = y[i] / 8,
      k = Math.min(T.n - 1, Math.round(Y / T.pas)) * T.n + Math.min(T.n - 1, Math.round(X / T.pas)),
      Z = T.z0 + T.dz * b.H[k] - 0.5;
    P.set([X, Z, -Y], i * 3);
    Q.set([h[i], l[i], e[i], c[i]], i * 4);
    zmin = Math.min(zmin, Z);
    zmax = Math.max(zmax, Z);
  }
  const m = mailleImposteurs(P, Q, n, new THREE.Vector3(1000, (zmin + zmax) / 2, -1000), 1430 + (zmax - zmin) / 2, G.mLeger);
  b.groupe.add(m);
  return m;
}

/** Répartit les arbres proches entre modèles fins et simples. */
function trie(J) {
  const S = J.joueur,
    R = G.R2 + 10,
    h = S.hauteurSol || 0,
    F = J.monde.F,
    L = [...G.fins, ...G.simples];
  for (const l of L) l.debut();
  const ox = J.camera.position.x + F.x,
    oy = -J.camera.position.z + F.y;
  if (h < R)
    for (const b of G.blocs) {
      const A = b.arbres;
      if (!A) continue;
      const lx = ox - b.x0,
        ly = oy - b.y0;
      if (lx < -R || ly < -R || lx > 2000 + R || ly > 2000 + R) continue;
      const i0 = Math.max(0, ((lx - R) / CASE) | 0),
        i1 = Math.min(A.m - 1, ((lx + R) / CASE) | 0),
        j0 = Math.max(0, ((ly - R) / CASE) | 0),
        j1 = Math.min(A.m - 1, ((ly + R) / CASE) | 0),
        dx0 = b.x0 - G.ancre.x,
        dy0 = b.y0 - G.ancre.y;
      for (let j = j0; j <= j1; j++)
        for (let i = i0; i <= i1; i++)
          for (let k = A.debut[j * A.m + i]; k < A.debut[j * A.m + i + 1]; k++) {
            const q = A.ordre[k],
              X = A.x[q] / 8,
              Y = A.y[q] / 8,
              d = Math.hypot(X - lx, Y - ly, h * 0.8);
            if (d > R) continue;
            const e = A.e[q],
              cap = ((A.x[q] * 7 + A.y[q] * 13) % 628) / 100,
              H = A.h[q] / 5,
              l = A.l[q] / 10;
            if (d < G.R1 + 10) G.fins[e].ajoute(X + dx0, A.z[q], -(Y + dy0), cap, H, l, A.c[q]);
            if (d > G.R1 * 0.7 - 10) G.simples[e].ajoute(X + dx0, A.z[q], -(Y + dy0), cap, H, l, A.c[q]);
          }
    }
  for (const l of L) l.fin();
}

// ── semis autour du joueur ──
/** Cellules carrées remplies à la demande ; chaque cellule garde ses instances (8 nombres chacune) par sorte. */
class Semis {
  constructor(J, taille, lots, seme) {
    Object.assign(this, { J, taille, rayon: 0, lots, seme, cases: new Map(), sale: false, x: 1e9, y: 1e9, file: [] });
  }
  vide() {
    this.cases.clear();
    this.x = 1e9;
  }
  oublie(b) {
    for (const [k, c] of this.cases) if (c.x0 < b.x0 + 2000 && c.x0 + this.taille > b.x0 && c.y0 < b.y0 + 2000 && c.y0 + this.taille > b.y0) this.cases.delete(k);
    this.x = 1e9;
  }
  maj(x, y, actif) {
    const T = this.taille,
      R = this.rayon;
    if (Math.hypot(x - this.x, y - this.y) > T * 0.35) {
      this.x = x;
      this.y = y;
      const vus = new Set();
      this.file = [];
      if (actif)
        for (let i = Math.floor((x - R) / T); i <= Math.floor((x + R) / T); i++)
          for (let j = Math.floor((y - R) / T); j <= Math.floor((y + R) / T); j++) {
            const dx = Math.max(i * T - x, 0, x - (i + 1) * T),
              dy = Math.max(j * T - y, 0, y - (j + 1) * T),
              d = Math.hypot(dx, dy);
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
    const fin = performance.now() + (this.J.charge ? 20 : 1.2 + Math.min(10, (this.J.dtReel || 0) * 50)); // un appareil lent garde le même rythme par seconde
    while (this.file.length && performance.now() < fin) {
      const [, k, i, j] = this.file.shift(),
        x0 = i * T,
        y0 = j * T;
      if (!this.J.monde.blocEn(x0 + T / 2, y0 + T / 2)) continue;
      const c = { x0, y0, t: {} };
      for (const n in this.lots) c.t[n] = [];
      this.seme(this.J, c, T, suite(melange(i, j, T)));
      this.cases.set(k, c);
      this.sale = true;
    }
    if (this.sale && (!this.file.length || (this.tour = (this.tour | 0) + 1) % 12 === 0)) {
      this.sale = false;
      for (const n in this.lots) {
        const l = this.lots[n];
        l.debut();
        for (const c of this.cases.values()) l.colle(c.t[n]);
        l.fin();
      }
    }
  }
}
const pose = (T, x, y, z, cap, h, l, t, e = 0) => T.push(x - G.ancre.x, z, -(y - G.ancre.y), cap, h, l, t, e);

/** Rangs de vigne tous les 2,5 m dans le sens de la parcelle, calés sur la même trame que les rayures du sol. */
const semeVigne = pas => (J, c, T, al) => {
  const m = J.monde,
    sorte = c.t.vigne || c.t.rang,
    vus = new Set();
  const b0 = m.blocEn(c.x0 + T / 2, c.y0 + T / 2);
  if (!b0 || !b0.sens) return;
  const angle = (x, y) => {
    const b = m.blocEn(x, y);
    if (!b || !b.sens) return 0;
    const n = b.meta.sens.n;
    return b.sens[Math.min(n - 1, ((2000 - (y - b.y0)) / 4) | 0) * n + Math.min(n - 1, ((x - b.x0) / 4) | 0)];
  };
  for (let i = 1; i < T; i += 4)
    for (let j = 1; j < T; j += 4)
      if (m.natureEn(c.x0 + i, c.y0 + j) === 3) {
        const a = angle(c.x0 + i, c.y0 + j);
        if (a) vus.add(a);
      }
  for (const s of vus) {
    const a = ((s - 1) * Math.PI) / 180,
      ux = Math.cos(a),
      uy = Math.sin(a),
      nx = -uy,
      ny = ux,
      cx = c.x0 + T / 2,
      cy = c.y0 + T / 2,
      R = T * 0.71,
      phase = phaseRang(cx, cy, a),
      k0 = -Math.ceil(R / 2.5),
      lg = pas * 1.12;
    const s0 = (cx * ux + cy * uy) / pas,
      d0 = Math.ceil(s0) - s0;
    for (let k = k0; k <= -k0; k++) {
      const u = (k - phase) * 2.5;
      for (let q = -Math.ceil(R / pas); q <= R / pas; q++) {
        const v = (q + d0) * pas,
          x = cx + nx * u + ux * v,
          y = cy + ny * u + uy * v;
        if (x < c.x0 || y < c.y0 || x >= c.x0 + T || y >= c.y0 + T) continue;
        if (m.natureEn(x, y) !== 3 || angle(x, y) !== s) continue;
        if (al() < 0.03) continue;
        const pente = Math.atan2(m.solEn(x + ux, y + uy) - m.solEn(x - ux, y - uy), 2);
        pose(
          sorte,
          x,
          y,
          m.solEn(x, y) - 0.04 - Math.abs(pente) * 0.1,
          a + (al() < 0.5 ? Math.PI : 0),
          1.45 + al() * 0.3,
          lg,
          120 + ((al() * 4) | 0) * 16 + ((al() * 5) | 0),
          1.5,
        );
      }
    }
  }
};

// herbe par nature de sol : [brins par m2, part d'herbe verte, hauteur mini, maxi]
const HERBES = {
  0: [1.1, 0.15, 0.16, 0.36],
  1: [1.2, 0.25, 0.2, 0.5],
  3: [0.06, 0.5, 0.15, 0.3],
  4: [0.8, 0.6, 0.14, 0.32],
  5: [0.25, 0.8, 0.2, 0.4],
  6: [0.18, 0.7, 0.2, 0.4],
  7: [0.05, 0.5, 0.15, 0.3],
  8: [0.02, 0.2, 0.3, 0.6],
  11: [1.1, 0.5, 0.1, 0.26],
  12: [1.7, 0.85, 0.18, 0.42],
  13: [0.03, 0.8, 0.3, 0.7],
  15: [0.5, 0.95, 0.08, 0.16],
};
function semeHerbe(J, c, T, al) {
  const m = J.monde,
    n = Math.round(T * T * 1.8);
  for (let k = 0; k < n; k++) {
    const x = c.x0 + al() * T,
      y = c.y0 + al() * T,
      d = al(),
      v = al(),
      t = al(),
      nat = m.natureEn(x, y),
      w = HERBES[nat];
    if (!w || d * 1.8 > w[0] * 1.5 + 0.4 || (nat === 8 && m.solEn(x, y) < 0.5)) continue; // pas de touffes sur le sable sous la mer
    const r = m.routeEn(x, y, undefined, 5);
    let dens = w[0],
      h = w[2] + (w[3] - w[2]) * t;
    if (r) {
      const e = r.d - r.r.l / 2;
      if (e < 0.7 && r.r.niv >= 0) continue;
      if (!r.r.urb && e < 4) {
        dens = Math.min(1.8, dens * 1.5 + 0.4);
        h *= 1.35;
      }
    }
    if (d * 1.8 > dens || m.obstacleEn(x, y)) continue;
    pose(v < w[1] ? c.t.herbe : c.t.seche, x, y, m.solEn(x, y) - 0.03, t * 6.28 * 7, h, h * (1.1 + 0.5 * v), 96 + ((t * 5) | 0) * 16 + ((v * 9) | 0));
  }
}
// garrigue : [buissons, genêts, rochers par are] par nature de sol
const BROUSSE = { 0: [0.25, 0.05, 0.05], 1: [3.2, 0.8, 0.55], 5: [0.5, 0, 0.25], 6: [0.35, 0, 0.35], 7: [0.15, 0.05, 2.2], 11: [0.35, 0.15, 0.7], 13: [0, 0, 2.6] };
function semeGarrigue(J, c, T, al) {
  const m = J.monde,
    are = (T * T) / 100;
  for (const [k, n] of [
    ['romarin', 0],
    ['genet', 1],
    ['rocher', 2],
  ])
    for (let q = 0; q < are * 3.4; q++) {
      const x = c.x0 + al() * T,
        y = c.y0 + al() * T,
        p = al(),
        s = al(),
        a = al() * 6.28,
        nat = m.natureEn(x, y),
        w = BROUSSE[nat];
      if (!w || p * 3.4 > w[n]) continue;
      const r = m.routeEn(x, y, undefined, 5);
      if ((r && r.d - r.r.l / 2 < 2.2) || m.obstacleEn(x, y)) continue;
      const z = m.solEn(x, y);
      if (n === 2) {
        const h = nat === 13 ? 0.15 + 0.35 * s * s : 0.25 + 1.1 * s * s * s;
        pose(c.t.rocher, x, y, z - h * 0.22, a, h, h * (1.3 + p), 130 + ((s * 5) | 0) * 16 + 4);
      } else {
        const h = 0.45 + 0.75 * s;
        pose(c.t[k], x, y, z - 0.08, a, h, h * (1.3 + 0.5 * p), 90 + ((p * 6) | 0) * 16 + ((s * 8) | 0));
      }
    }
}

export function maj(J, dt) {
  if (!G) return;
  const S = J.joueur,
    h = S.hauteurSol || 0,
    F = J.monde.F,
    x = J.camera.position.x + F.x || S.x,
    y = -J.camera.position.z + F.y || S.y,
    bas = h < 60;
  U.uT.value = (U.uT.value + (J.dtReel ?? dt)) % 10000;
  U.uOeil.value.copy(J.camera.position);
  if (Math.hypot(x - G.vu.x, y - G.vu.y) > 5 || Math.abs(h - (G.vu.h || 0)) > 8) {
    G.vu = { x, y, h };
    trie(J);
  }
  for (const s of G.semis) s.maj(x, y, bas || (s.rayon > 100 && h < 160));
}
