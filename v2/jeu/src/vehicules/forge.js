// Forge : outils de modélisation procédurale des véhicules. Repère du modèle : +X avant, +Y haut, +Z droite, posé à y = 0.
// Une « Piece » accumule des triangles par matière (clé texte), puis devient un groupe de maillages (détail) ou une seule géométrie colorée (version légère).
import * as THREE from 'three';
import { mergeVertices, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export const borne = (v, a, b) => Math.max(a, Math.min(b, v));
export const mele = (a, b, t) => a + (b - a) * t;
export const entre = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);
export const doux = (a, b, v) => {
  const t = borne((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

// Courbe lisse passant par des points [x, valeur] (x croissants), sans dépassement.
export function courbe(P) {
  const n = P.length,
    d = [],
    m = [];
  for (let i = 0; i < n - 1; i++) d.push((P[i + 1][1] - P[i][1]) / (P[i + 1][0] - P[i][0]));
  for (let i = 0; i < n; i++) m.push(i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i]));
  return x => {
    if (x <= P[0][0]) return P[0][1];
    if (x >= P[n - 1][0]) return P[n - 1][1];
    let i = 0;
    while (x > P[i + 1][0]) i++;
    const h = P[i + 1][0] - P[i][0],
      t = (x - P[i][0]) / h,
      t2 = t * t,
      t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * P[i][1] + (t3 - 2 * t2 + t) * h * m[i] + (3 * t2 - 2 * t3) * P[i + 1][1] + (t3 - t2) * h * m[i + 1];
  };
}

export class Piece {
  constructor() {
    this.lots = new Map();
  }
  lot(m) {
    let l = this.lots.get(m);
    if (!l) this.lots.set(m, (l = { pos: [], uv: [] }));
    return l;
  }
  tri(m, a, b, c, ua, ub, uc) {
    const l = this.lot(m);
    l.pos.push(...a, ...b, ...c);
    l.uv.push(...(ua || [0, 0]), ...(ub || [0, 0]), ...(uc || [0, 0]));
  }
  quad(m, a, b, c, d, u) {
    this.tri(m, a, b, c, u && u[0], u && u[1], u && u[2]);
    this.tri(m, a, c, d, u && u[0], u && u[2], u && u[3]);
  }

  // Ajoute une géométrie three.js, placée par position, rotation (Euler XYZ) et échelle.
  pose(m, g, p = [0, 0, 0], r = [0, 0, 0], e = [1, 1, 1]) {
    const M = new THREE.Matrix4().compose(
      new THREE.Vector3(...p),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)),
      new THREE.Vector3(...e),
    );
    const t = (g.index ? g.toNonIndexed() : g.clone()).applyMatrix4(M),
      a = t.attributes.position.array,
      uv = t.attributes.uv ? t.attributes.uv.array : null,
      l = this.lot(m),
      miroir = e[0] * e[1] * e[2] < 0;
    for (let i = 0; i < a.length; i += 9)
      for (const k of miroir ? [0, 2, 1] : [0, 1, 2]) {
        l.pos.push(a[i + k * 3], a[i + k * 3 + 1], a[i + k * 3 + 2]);
        const j = (i / 3) * 2 + k * 2;
        l.uv.push(uv ? uv[j] : 0, uv ? uv[j + 1] : 0);
      }
    return this;
  }
  // Les petites pièces n'ont qu'un segment d'arrondi : l'oeil ne voit pas la différence, la carte graphique si.
  boite(m, l, h, w, p, r, rayon = 0.03, seg = 1) {
    seg = Math.max(1, Math.max(l, h, w) < 0.45 ? 1 : seg - 1);
    if (rayon > 0 && rayon < 0.011) rayon = 0;
    return this.pose(
      m,
      rayon > 0 ? new RoundedBoxGeometry(l, h, w, seg, Math.min(rayon, l / 2.01, h / 2.01, w / 2.01)) : new THREE.BoxGeometry(l, h, w),
      p,
      r,
    );
  }
  cylindre(m, r1, r2, h, p, r, seg = 16, ouvert = false) {
    return this.pose(m, new THREE.CylinderGeometry(r1, r2, h, seg, 1, ouvert), p, r);
  }
  sphere(m, r, p, e = [1, 1, 1], a = 16, b = 12) {
    return this.pose(m, new THREE.SphereGeometry(r, a, b), p, [0, 0, 0], e);
  }
  tube(m, P, r, seg = 8, long = 12) {
    return this.pose(
      m,
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3(
          P.map(p => new THREE.Vector3(...p)),
          false,
          'catmullrom',
          0.3,
        ),
        long,
        r,
        seg,
      ),
    );
  }
  tour(m, profil, seg, p, r) {
    return this.pose(
      m,
      new THREE.LatheGeometry(
        profil.map(q => new THREE.Vector2(...q)),
        seg,
      ),
      p,
      r,
    );
  }

  // Grille de points G[i][j] ; classe(i, j) donne la matière de la maille ou null (trou). uv facultatif : f(i, j) → [u, v].
  grille(G, classe, retourne = false, uv) {
    for (let i = 0; i + 1 < G.length; i++)
      for (let j = 0; j + 1 < G[i].length; j++) {
        const m = classe(i, j);
        if (!m) continue;
        const a = G[i][j],
          b = G[i + 1][j],
          c = G[i + 1][j + 1],
          d = G[i][j + 1];
        const u = uv && [uv(i, j), uv(i + 1, j), uv(i + 1, j + 1), uv(i, j + 1)];
        retourne ? this.quad(m, a, d, c, b, u && [u[0], u[3], u[2], u[1]]) : this.quad(m, a, b, c, d, u);
      }
    return this;
  }
  // Même chose, en choisissant tout seul le sens des faces : vers(x, y, z) donne la direction extérieure au point.
  grilleVers(G, classe, vers, uv) {
    let t = 0;
    for (let i = 0; i + 1 < G.length; i++)
      for (let j = 0; j + 1 < G[i].length; j++) {
        const a = G[i][j],
          b = G[i + 1][j],
          c = G[i + 1][j + 1],
          ux = b[0] - a[0],
          uy = b[1] - a[1],
          uz = b[2] - a[2],
          vx = c[0] - a[0],
          vy = c[1] - a[1],
          vz = c[2] - a[2],
          d = vers(...c);
        t += (uy * vz - uz * vy) * d[0] + (uz * vx - ux * vz) * d[1] + (ux * vy - uy * vx) * d[2];
      }
    return this.grille(G, classe, t < 0, uv);
  }
  fusionne(p, M = null) {
    for (const [m, l] of p.lots) {
      const c = this.lot(m);
      if (!M) {
        for (const v of l.pos) c.pos.push(v);
      } else {
        const v = new THREE.Vector3();
        for (let i = 0; i < l.pos.length; i += 3) {
          v.set(l.pos[i], l.pos[i + 1], l.pos[i + 2]).applyMatrix4(M);
          c.pos.push(v.x, v.y, v.z);
        }
      }
      for (const v of l.uv) c.uv.push(v);
    }
    return this;
  }
  get triangles() {
    let n = 0;
    for (const l of this.lots.values()) n += l.pos.length / 9;
    return n;
  }

  // Géométrie d'une matière : triangles plats retirés, normales lissées sauf aux arêtes vives.
  geometrie(m, angle = 0.62) {
    const l = this.lots.get(m),
      P = [],
      U = [];
    for (let i = 0, k = 0; i < l.pos.length; i += 9, k += 6) {
      const p = l.pos,
        ax = p[i + 3] - p[i],
        ay = p[i + 4] - p[i + 1],
        az = p[i + 5] - p[i + 2],
        bx = p[i + 6] - p[i],
        by = p[i + 7] - p[i + 1],
        bz = p[i + 8] - p[i + 2];
      if (Math.hypot(ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx) < 1e-7) continue;
      for (let j = 0; j < 9; j++) P.push(p[i + j]);
      for (let j = 0; j < 6; j++) U.push(l.uv[k + j]);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
    return mergeVertices(toCreasedNormals(g, angle), 1e-4);
  }
  // Groupe avec un maillage par matière.
  groupe(matieres, ombre = true, dans = new THREE.Group()) {
    for (const m of this.lots.keys()) {
      if (!this.lots.get(m).pos.length) continue;
      const o = new THREE.Mesh(this.geometrie(m), matieres(m));
      o.name = m;
      o.castShadow = ombre && !/^(verre|lueur)/.test(m);
      o.receiveShadow = false;
      dans.add(o);
    }
    return dans;
  }
}

// ── carrosserie de voiture : sections le long de x ──
// p : { X (stations), bas(x), ceinture(x) hauteur du bord de tôle, capot(x) hauteur au milieu, larg(x) demi-largeur, roues:[[x, rayon du passage]], bord:[...] }
export function coqueVoiture(P, p, classe) {
  const flanc = t => 1 - 0.075 * (1 - doux(0, 0.42, t)) - 0.035 * doux(0.62, 1, t); // galbe : rentre en bas, légèrement en haut
  const arche = x => {
    let z = 0;
    if (!P.leger)
      for (const [xr, R, zr] of p.roues) {
        const d = Math.abs(x - xr);
        if (d < R) z = Math.max(z, zr + Math.sqrt(R * R - d * d));
      }
    return z;
  };
  const LIG = P.leger ? [0, 0.4, 1] : [0, 0.1, 0.24, 0.42, 0.62, 0.82, 1],
    AR = P.leger ? [0.5, 1] : [0.12, 0.3, 0.5, 0.72, 0.9, 1];
  const section = x => {
    const b0 = p.bas(x),
      zc = p.ceinture(x),
      h = p.capot(x),
      w = p.larg(x),
      b = Math.max(b0, Math.min(arche(x), zc - 0.06)),
      S = [];
    const demi = z => w * flanc(borne((z - b0) / Math.max(0.05, zc - b0), 0, 1));
    for (const t of LIG) {
      const z = mele(b, zc, t);
      S.push([x, z, demi(z)]);
    }
    const w1 = demi(zc),
      r = p.arrondi || 0.34; // du bord de tôle au milieu du capot : superellipse
    for (const t of AR) {
      const a = (t * Math.PI) / 2;
      S.push([x, zc + (h - zc) * Math.pow(Math.sin(a), 0.8), w1 * Math.pow(Math.max(0, Math.cos(a)), r + 0.25)]);
    }
    return S;
  };
  const G = p.X.map(section),
    n = LIG.length + AR.length;
  for (const s of [1, -1])
    P.grilleVers(
      G.map(S => S.map(q => [q[0], q[1], q[2] * s])),
      (i, j) => classe((p.X[i] + p.X[i + 1]) / 2, j, (G[i][j][1] + G[i + 1][j + 1][1]) / 2, n),
      (x, y, z) => [0, y - 0.45, z],
    );
  for (const [i, sens] of [
    [0, -1],
    [G.length - 1, 1],
  ]) {
    // bouts fermés
    const S = G[i],
      m = classe(p.X[i], 3, S[3][1], n) || 'peinture';
    for (let j = 0; j + 1 < n; j++) {
      const a = [S[j][0], S[j][1], S[j][2]],
        b = [S[j + 1][0], S[j + 1][1], S[j + 1][2]],
        c = [b[0], b[1], -b[2]],
        d = [a[0], a[1], -a[2]];
      sens > 0 ? P.quad(m, a, d, c, b) : P.quad(m, a, b, c, d);
    }
  }
  // surface : demi-largeur du flanc à (x, z) et abscisse du nez ou de la poupe à (y, z), pour y coller phares, plaques et filets
  const demi = (x, z) => {
    const S = section(x);
    if (z <= S[0][1]) return S[0][2];
    for (let j = 0; j + 1 < n; j++) if (z <= S[j + 1][1]) return mele(S[j][2], S[j + 1][2], (z - S[j][1]) / Math.max(1e-6, S[j + 1][1] - S[j][1]));
    return -1;
  };
  const bout = (y, z, sens) => {
    let a = 0,
      b = sens > 0 ? p.X[p.X.length - 1] : p.X[0];
    const dedans = x => z >= p.bas(x) - 0.02 && demi(x, z) >= Math.abs(y);
    if (dedans(b)) return b;
    for (let k = 0; k < 18; k++) {
      const m = (a + b) / 2;
      dedans(m) ? (a = m) : (b = m);
    }
    return a;
  };
  return { demi, nez: (y, z) => bout(y, z, 1), poupe: (y, z) => bout(y, z, -1), arche };
}

// ── habitacle : de la ceinture au toit ; c = { X, base(x), toit(x), wBas(x), wHaut, zToit, bombe } ; classeCote(x, rangée) / classeDessus(x, rangée) ──
export function habitacle(P, c, classeCote, classeDessus) {
  const G = c.X.map(x => {
    const b = c.base(x),
      t = Math.max(b + 0.004, c.toit(x)),
      h = t - b,
      w = c.wBas(x),
      pli = z => mele(w, c.wHaut, Math.pow(borne((z - b) / Math.max(0.05, c.zToit - b), 0, 1), 1.25));
    const f = Math.min(0.022, h * 0.12),
      F = Math.min(0.085, h * 0.3),
      S = [],
      wt = pli(t),
      bx = c.bombe ? c.bombe(x) : 0,
      rond = Math.min(0.05, h * 0.2);
    for (const z of P.leger ? [b, t - F, t - rond] : [b, b + f, mele(b + f, t - F, 0.5), t - F, t - F + f * 0.8, t - rond]) S.push([x, z, pli(z)]);
    for (const a of P.leger ? [1.2] : [0.4, 0.8, 1.2])
      S.push([x + bx * 0.02, t - rond + rond * Math.sin(a) * 0.98, wt - rond * 0.7 * (1 - Math.cos(a))]);
    const w2 = S[S.length - 1][2],
      creux = c.creux ?? 0.035;
    for (const u of P.leger ? [0.93, 0] : [0.93, 0.6, 0.3, 0]) S.push([x + bx * (1 - u * u), t + creux * (1 - u * u) * Math.min(1, h * 4), w2 * u]);
    return S;
  });
  const nc = P.leger ? 2 : 6,
    xm = i => (c.X[i] + c.X[i + 1]) / 2;
  for (const s of [1, -1])
    P.grilleVers(
      G.map(S => S.map(q => [q[0], q[1], q[2] * s])),
      (i, j) => (j < nc ? classeCote(xm(i), j) : classeDessus(xm(i), j - nc)),
      (x, y, z) => [0, y - 0.8, z],
    );
}

// ── caisse haute (bus, fourgon, cabine) : contours horizontaux empilés ──
// c = { Z:[hauteurs], av(z), ar(z), demi(z), rayon(z), cotes:[x des montants], roues:[[x, R, zr]], bombe, toit: rayon de l'arrondi du toit, haut } ; classe({ zone, x, y, z }) → matière ou null
export function coqueHaute(P, c, classe) {
  const nF = P.leger ? 1 : 5,
    nC = P.leger ? 2 : 4,
    H = c.haut,
    rt = c.toit || 0.2,
    Z = [
      ...c.Z.filter(z => z < H - rt - 0.01),
      ...(P.leger ? [0, 1] : [0, 0.25, 0.5, 0.72, 0.9, 1]).map(t => H - rt + rt * Math.sin((t * Math.PI) / 2)),
    ];
  const repli = z => (z <= H - rt ? 0 : rt * (1 - Math.sqrt(Math.max(0, 1 - ((z - H + rt) / rt) ** 2))));
  const colonnes = [],
    xs = [...c.cotes].sort((a, b) => b - a);
  for (let i = 0; i <= nF; i++) colonnes.push({ zone: 'avant', u: i / nF });
  for (let i = 1; i < nC; i++) colonnes.push({ zone: 'coin', a: i / nC, bout: 1 });
  for (const x of xs) colonnes.push({ zone: 'cote', x });
  for (let i = 1; i < nC; i++) colonnes.push({ zone: 'coin', a: i / nC, bout: -1 });
  for (let i = nF; i >= 0; i--) colonnes.push({ zone: 'arriere', u: i / nF });
  const arche = x => {
    let z = 0;
    if (!P.leger)
      for (const [xr, R, zr] of c.roues || []) {
        const d = Math.abs(x - xr);
        if (d < R) z = Math.max(z, zr + Math.sqrt(R * R - d * d));
      }
    return z;
  };
  const pt = (q, z) => {
    const k = repli(z),
      w = c.demi(z) - k,
      xa = c.av(z) - k,
      xr = c.ar(z) + k,
      r = Math.min(c.rayon ? c.rayon(z) : 0.2, w * 0.9),
      B = c.bombe || 0;
    if (q.zone === 'avant') {
      const y = (w - r) * q.u;
      return [xa + B * (1 - (y / w) ** 2), z, y];
    }
    if (q.zone === 'arriere') {
      const y = (w - r) * q.u;
      return [xr, z, y];
    }
    const e = B * (1 - ((w - r) / w) ** 2);
    if (q.zone === 'coin') {
      const a = (q.a * Math.PI) / 2,
        b = q.bout > 0 ? a : Math.PI / 2 - a;
      return q.bout > 0
        ? [xa + e * (1 - q.a) - r + r * Math.cos(b), z, w - r + r * Math.sin(b)]
        : [xr + r - r * Math.cos(Math.PI / 2 - a), z, w - r + r * Math.sin(Math.PI / 2 - a)];
    }
    const x = borne(q.x, xr + r, xa - r);
    return [x, Math.max(z, Math.min(arche(x), H - rt)), w];
  };
  const G = colonnes.map(q => Z.map(z => pt(q, z)));
  const mx = (c.av(1) + c.ar(1)) / 2;
  for (const s of [1, -1])
    P.grilleVers(
      G.map(S => S.map(q => [q[0], q[1], q[2] * s])),
      (i, j) => {
        const a = colonnes[i],
          b = colonnes[i + 1],
          zone = a.zone === b.zone ? a.zone : 'coin',
          A = G[i][j],
          D = G[i + 1][j + 1];
        return classe({ zone, bout: A[0] > 0 ? 1 : -1, x: (A[0] + D[0]) / 2, y: ((A[2] + D[2]) / 2) * s, z: (Z[j] + Z[j + 1]) / 2 });
      },
      (x, y, z) => [x - mx, 0, z],
    );
  const K = Z.length - 1;
  for (let i = 0; i + 1 < G.length; i++) {
    const a = G[i][K],
      b = G[i + 1][K];
    P.quad(c.matToit || 'peinture', [a[0], a[1], -a[2]], [b[0], b[1], -b[2]], b, a);
  } // dessus du toit
  return {
    demi: (x, z) => c.demi(z) - repli(z),
    nez: (y, z) => pt({ zone: 'avant', u: borne(Math.abs(y) / (c.demi(z) - (c.rayon ? c.rayon(z) : 0.2)), 0, 1) }, z)[0],
    poupe: (y, z) => c.ar(z) + repli(z),
  };
}

// ── pièces collées sur la tôle ──
// Sur le nez ou la poupe : contour rectangulaire en (y, z), éventuellement incliné ; suit la courbure. coins arrondis par `forme(u, v)` → bool facultatif.
export function colleBout(
  P,
  m,
  X,
  [y0, y1],
  [z0, z1],
  sens,
  { ny = 6, nz = 4, dec = 0.008, penche = 0, uv = false, miroir = true, etire = null } = {},
) {
  const G = entre(0, 1, ny).map(u =>
    entre(0, 1, nz).map(v => {
      let y = mele(y0, y1, u),
        z = mele(z0, z1, v) + penche * u;
      if (etire) [y, z] = etire(u, v, y, z);
      return [X(y, z) + sens * dec, z, y];
    }),
  );
  const cote = s =>
    P.grilleVers(
      G.map(S => S.map(q => [q[0], q[1], q[2] * s])),
      () => m,
      () => [sens, 0, 0],
      uv ? (i, j) => [sens > 0 ? 1 - i / ny : i / ny, j / nz] : undefined,
    );
  cote(1);
  if (miroir) cote(-1);
}
// Sur les flancs, des deux côtés : rectangle en (x, z). Le texte se lit dans le bon sens des deux côtés.
export function colleFlanc(P, m, demi, [x0, x1], [z0, z1], { nx = 8, nz = 3, dec = 0.007, uv = false, cotes = [1, -1], biais = 0 } = {}) {
  const G = entre(0, 1, nx).map(u =>
    entre(0, 1, nz).map(v => {
      const z = mele(z0, z1, v),
        x = mele(x0, x1, u) + biais * v;
      return [x, z, demi(x, z) + dec];
    }),
  );
  for (const s of cotes)
    P.grilleVers(
      G.map(S => S.map(q => [q[0], q[1], q[2] * s])),
      () => m,
      () => [0, 0, s],
      uv ? (i, j) => [s > 0 ? i / nx : 1 - i / nx, j / nz] : undefined,
    );
}
// Bandeau qui part du milieu du nez (sens 1) ou de la poupe (-1) et contourne l'angle : s0..s1 en mètres le long du contour. Pour les feux.
export function colleAngle(P, m, S, sens, [s0, s1], [z0, z1], { n = 9, nz = 3, dec = 0.01, cotes = [1, -1], effile = 0 } = {}) {
  const ligne = z => {
    // contour horizontal de la caisse à la hauteur z
    const y1 = 1.05,
      L = [[(sens > 0 ? S.nez : S.poupe)(0, z), 0]];
    for (let y = 0.05; y < y1; y += 0.03) {
      const x = (sens > 0 ? S.nez : S.poupe)(y, z);
      if (Math.abs(x - L[L.length - 1][0]) > 0.09) break;
      L.push([x, y]);
    }
    const [xa] = L[L.length - 1];
    for (let d = 0.02; d < 0.6; d += 0.03) {
      const x = xa - sens * d,
        y = S.demi(x, z);
      if (y > L[L.length - 1][1] - 0.002) L.push([x, y]);
    }
    const c = [0];
    for (let i = 1; i < L.length; i++) c.push(c[i - 1] + Math.hypot(L[i][0] - L[i - 1][0], L[i][1] - L[i - 1][1]));
    return s => {
      let i = 0;
      while (i < L.length - 2 && c[i + 1] < s) i++;
      const u = borne((s - c[i]) / (c[i + 1] - c[i] || 1), 0, 1.5),
        tx = L[i + 1][0] - L[i][0],
        ty = L[i + 1][1] - L[i][1],
        l = Math.hypot(tx, ty) || 1,
        no = sens > 0 ? [ty / l, -tx / l] : [-ty / l, tx / l];
      return [L[i][0] + tx * u + no[0] * dec, L[i][1] + ty * u + no[1] * dec];
    };
  };
  const V = entre(0, 1, nz),
    G = entre(0, 1, n).map(u =>
      V.map(v => {
        const k = effile * u,
          z = mele(z0 + k * (z1 - z0) * 0.5, z1 - k * (z1 - z0) * 0.15, v),
          [x, y] = ligne(z)(mele(s0, s1, u));
        return [x, z, y];
      }),
    );
  for (const c of cotes)
    P.grilleVers(
      G.map(L => L.map(q => [q[0], q[1], q[2] * c])),
      () => m,
      (x, y, z) => [sens * 0.6, 0, c * 0.6],
    );
}
// Passage de roue : voûte sombre et fond, pour ne pas voir à travers la caisse.
export function passageRoue(P, x, zr, R, y0, prof, m = 'noir') {
  for (const s of [1, -1]) {
    const A = entre(-0.12, Math.PI + 0.12, 12),
      G = A.map(a => [y0, y0 - prof].map(y => [x + R * Math.cos(a), Math.max(0.12, zr + R * Math.sin(a)), y * s]));
    P.grilleVers(
      G,
      () => m,
      (px, py) => [x - px, zr - py, 0],
    );
    for (let i = 0; i + 1 < A.length; i++) {
      const a = G[i][1],
        b = G[i + 1][1],
        c = [x, zr, (y0 - prof) * s];
      s > 0 ? P.tri(m, c, a, b) : P.tri(m, c, b, a);
    }
  }
}

// ── roue : pneu galbé, jante à branches, disque. Axe selon Z, face extérieure vers +Z. ──
export function roue(R, l, { branches = 5, jante = 'jante', leger = false, creux = 0.66, camion = false } = {}) {
  const P = new Piece(),
    rj = R * creux,
    a = l / 2;
  if (leger) {
    P.cylindre('pneu', R, R, l, [0, 0, 0], [Math.PI / 2, 0, 0], 10);
    for (const s of [1, -1]) P.pose(jante, new THREE.CircleGeometry(rj * 0.95, 8), [0, 0, s * (a + 0.004)], [0, s > 0 ? 0 : Math.PI, 0]);
    return P;
  }
  const prof = [
    [rj, -a * 0.86],
    [R - 0.05, -a],
    [R - 0.012, -a * 0.86],
    [R, -a * 0.5],
    [R, a * 0.5],
    [R - 0.012, a * 0.86],
    [R - 0.05, a],
    [rj, a * 0.86],
  ];
  P.tour('pneu', prof, 26, [0, 0, 0], [Math.PI / 2, 0, 0]);
  P.tour(
    jante,
    [
      [rj * 0.9, a * 0.35],
      [rj * 0.93, a * 0.7],
      [rj, a * 0.88],
      [rj + 0.012, a * 0.84],
    ],
    26,
    [0, 0, 0],
    [Math.PI / 2, 0, 0],
  ); // rebord de jante
  P.cylindre('noirmat', rj * 0.95, rj * 0.95, a * 0.5, [0, 0, a * 0.1], [Math.PI / 2, 0, 0], 16); // fond sombre
  P.cylindre('acier', rj * 0.66, rj * 0.66, 0.02, [0, 0, a * 0.38], [Math.PI / 2, 0, 0], 16); // disque de frein
  if (camion) {
    P.cylindre(jante, rj * 0.86, rj * 0.97, 0.05, [0, 0, a * 0.62], [Math.PI / 2, 0, 0], 20);
    P.cylindre(jante, rj * 0.36, rj * 0.4, 0.16, [0, 0, a * 0.72], [Math.PI / 2, 0, 0], 12);
    for (let k = 0; k < 8; k++) {
      const q = (k * Math.PI) / 4;
      P.cylindre('noirmat', 0.022, 0.022, 0.03, [Math.cos(q) * rj * 0.62, Math.sin(q) * rj * 0.62, a * 0.62 + 0.03], [Math.PI / 2, 0, 0], 6);
    }
  } else {
    for (let k = 0; k < branches; k++) {
      const q = (k * 2 * Math.PI) / branches;
      for (const e of [-0.13, 0.13])
        P.boite(jante, rj * 0.84, rj * 0.13, 0.035, [Math.cos(q + e) * rj * 0.52, Math.sin(q + e) * rj * 0.52, a * 0.66], [0, -0.08, q + e * 0.4], 0);
    }
    P.cylindre(jante, rj * 0.2, rj * 0.24, 0.05, [0, 0, a * 0.68], [Math.PI / 2, 0, 0], 14);
    P.cylindre('noirmat', rj * 0.1, rj * 0.1, 0.012, [0, 0, a * 0.68 + 0.028], [Math.PI / 2, 0, 0], 10);
  }
  P.cylindre('noirmat', rj * 0.95, rj * 0.95, 0.01, [0, 0, -a * 0.8], [Math.PI / 2, 0, 0], 16);
  return P;
}

// ── fuselage : sections superelliptiques le long de x. S = [[x, demi-largeur, demi-hauteur, hauteur du centre, exposant]] ──
export function fuselage(P, S, classe, n = 20, lisse = 3) {
  const f = k => courbe(S.map(s => [s[0], s[k]]).sort((a, b) => a[0] - b[0])),
    [w, h, c, e] = [1, 2, 3, 4].map(k => (S[0][k] === undefined ? () => 2.2 : f(k))),
    X = [];
  for (let i = 0; i + 1 < S.length; i++) for (let j = 0; j < lisse; j++) X.push(mele(S[i][0], S[i + 1][0], j / lisse));
  X.push(S[S.length - 1][0]);
  const G = X.map(x =>
    entre(0, 2 * Math.PI, n).map(a => {
      const p = 2 / e(x),
        C = Math.cos(a),
        D = Math.sin(a);
      return [x, c(x) + h(x) * Math.sign(D) * Math.pow(Math.abs(D), p), w(x) * Math.sign(C) * Math.pow(Math.abs(C), p)];
    }),
  );
  P.grilleVers(
    G,
    (i, j) =>
      classe(
        (X[i] + X[i + 1]) / 2,
        ((G[i][j][1] + G[i + 1][j + 1][1]) / 2 - c((X[i] + X[i + 1]) / 2)) / Math.max(0.01, h((X[i] + X[i + 1]) / 2)),
        ((j + 0.5) / n) * 2 * Math.PI,
        X[i],
      ),
    (x, y, z) => [0, y - c(x), z],
  );
  for (const [i, s] of [
    [0, 1],
    [G.length - 1, -1],
  ]) {
    const m = [X[i], c(X[i]), 0];
    for (let j = 0; j < n; j++) {
      const mat = classe(X[i], 0, 0, X[i]) || 'peinture';
      s > 0 ? P.tri(mat, m, G[i][j], G[i][j + 1]) : P.tri(mat, m, G[i][j + 1], G[i][j]);
    }
  }
  return { X, w, h, c };
}

// ── aile : profil épais, entre une emplanture et un saumon. e = { x, y, z, corde } ; axe de l'envergure libre (aile ou dérive). ──
export function aile(P, m, A, B, { ep = 0.13, n = 7, saumon = true, etages = 4, matBout, partage } = {}) {
  const haut = [],
    prof = t => 5 * ep * (0.2969 * Math.sqrt(t) - 0.126 * t - 0.3516 * t * t + 0.2843 * t ** 3 - 0.1036 * t ** 4);
  for (let i = 0; i <= n; i++) haut.push((1 - Math.cos((i / n) * Math.PI)) / 2);
  const dx = B.x - A.x,
    dy = B.y - A.y,
    dz = B.z - A.z,
    L = Math.hypot(dy, dz) || 1,
    N = [0, Math.abs(dz) / L, (-dy * Math.sign(dz || 1)) / L];
  const contour = [...haut.map(t => [t, prof(t)]).reverse(), ...haut.slice(1).map(t => [t, -prof(t) * 0.75])];
  const rang = u => {
    const fin = u > 1 ? Math.sqrt(Math.max(0.02, 1 - ((u - 1) / 0.035) ** 2)) : 1,
      c = mele(A.corde, B.corde, Math.min(1, u));
    return contour.map(([t, e]) => [
      A.x + dx * u - (t - 0.3) * c * (u > 1 ? mele(0.8, 1, fin) : 1),
      A.y + dy * u + N[1] * e * c * fin,
      A.z + dz * u + N[2] * e * c * fin,
    ]);
  };
  const U = [...entre(0, 1, etages), ...(saumon ? [1.015, 1.028, 1.035] : [])],
    G = U.map(rang);
  P.grilleVers(
    G,
    (i, j) => (partage ? partage((U[i] + U[i + 1]) / 2, contour[j][0]) : U[i] >= 1 && matBout ? matBout : m),
    (x, y, z) => {
      const u = ((y - A.y) * dy + (z - A.z) * dz) / (L * L);
      return [0, y - A.y - dy * u, z - A.z - dz * u];
    },
  );
}
