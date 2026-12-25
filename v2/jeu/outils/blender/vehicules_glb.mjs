// Transforme les modèles bruts de Blender en GLB compacts : allègement, occlusion ambiante par sommet, cinq niveaux de détail.
// node outils/blender/vehicules_glb.mjs <dossier des bruts> [id ...]   (l'allègement est celui de meshoptimizer, livré avec three.js)
// Un GLB contient : « caisse:<lot> », « roue:<lot> » et « helice:<lot> » pour le joueur, « moyen », « tablette », « leger » pour le trafic. Attribut _MATIERE : (indice dans la palette, occlusion).
// Trafic : la lumière d'une maille allégée est celle du modèle complet (normales reprises au même endroit), et ses roues sont tournées à part, rondes à la distance où elle se voit.
import { readFileSync, writeFileSync, readdirSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MeshoptSimplifier as S } from 'three/addons/libs/meshopt_simplifier.module.js';
import { PALETTE, LOTS } from '../../src/vehicules/palette.js';

const [brut, ...choix] = process.argv.slice(2);
await S.ready;
const SORTIE = join(dirname(fileURLToPath(import.meta.url)), '../../public/vehicules');
mkdirSync(SORTIE, { recursive: true });
const NOMS = Object.keys(PALETTE);
const BUTS = { caisse: 6900, roue: 900, helice: 500, moyen: 2600, tablette: 1400, leger: 800, loin: 260 };
const DEDANS = /^(siege|interieur|peau|habit|cheveux|casquette|bleu|miroir)$/;

// ── lecture ──
function lis(chemin) {
  const e = JSON.parse(readFileSync(chemin + '.json', 'utf8')),
    b = readFileSync(chemin + '.bin'),
    t = new Uint8Array(b).buffer;
  e.objets = Object.fromEntries(
    e.objets.map(o => [
      o.nom,
      {
        mats: o.mats,
        pos: new Float32Array(t, o.pos, o.sommets * 3),
        nor: new Float32Array(t, o.nor, o.sommets * 3),
        ind: new Uint32Array(t, o.ind, o.faces * 3),
        mat: new Uint32Array(t, o.mat, o.faces),
      },
    ]),
  );
  return e;
}

/** Maille indexée dans le repère du jeu (x avant, y haut, z droite), un sommet par (place, normale, matière). garde(nom de matière) filtre. */
function maille(o, garde = () => true, dans = null, T = null) {
  const M = dans || { pos: [], nor: [], coul: [], ind: [], vus: new Map() };
  for (let f = 0; f < o.mat.length; f++) {
    const nom = o.mats[o.mat[f]],
      c = NOMS.indexOf(nom);
    if (c < 0) throw new Error('matière inconnue : ' + nom);
    if (!garde(nom)) continue;
    const t = [0, 2, 1].map(k => {
      // échange de y et z : le sens des triangles change
      const i = o.ind[f * 3 + k] * 3;
      let p = [o.pos[i], o.pos[i + 2], o.pos[i + 1]],
        n = [o.nor[i], o.nor[i + 2], o.nor[i + 1]];
      if (T) [p, n] = T(p, n);
      const cle = p.map(v => Math.round(v * 5000)).join() + '|' + n.map(v => Math.round(v * 20)).join() + '|' + c;
      let j = M.vus.get(cle);
      if (j === undefined) {
        M.vus.set(cle, (j = M.coul.length));
        M.pos.push(...p);
        M.nor.push(...n);
        M.coul.push(c);
      }
      return j;
    });
    if (t[0] !== t[1] && t[1] !== t[2] && t[0] !== t[2]) M.ind.push(...t);
  }
  return M;
}

// ── allègement : la matière pèse très lourd, une vitre ne bave jamais sur la tôle ──
function allege(M, but, erreur, poids = 0.35, paliers = false) {
  const n = M.coul.length,
    pos = new Float32Array(M.pos),
    att = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 3; k++) att[i * 4 + k] = M.nor[i * 3 + k];
    att[i * 4 + 3] = M.coul[i];
  }
  let I = new Uint32Array(M.ind);
  // maille du trafic : l'erreur admise monte par paliers ; d'un coup, les petites pièces (rétroviseurs, béquet)
  // partaient avant les plis que personne ne voit
  const suite = paliers
    ? [[0.05], [0.12, 'Prune'], [0.12, 'Prune', 'Permissive'], [0.3, 'Prune', 'Permissive']]
    : [];
  for (const [part, ...drapeaux] of [...suite, [1, 'Prune'], [1, 'Prune', 'Permissive']]) {
    if (I.length <= but * 3) break;
    [I] = S.simplifyWithAttributes(I, pos, 3, att, 4, [poids, poids, poids, 4], null, but * 3, erreur * part, drapeaux);
  }
  return garde(M, I);
}
function garde(M, I) {
  const num = new Map(),
    R = { pos: [], nor: [], coul: [], ind: [] };
  for (const i of I) {
    let j = num.get(i);
    if (j === undefined) {
      num.set(i, (j = R.coul.length));
      R.pos.push(M.pos[i * 3], M.pos[i * 3 + 1], M.pos[i * 3 + 2]);
      R.nor.push(M.nor[i * 3], M.nor[i * 3 + 1], M.nor[i * 3 + 2]);
      R.coul.push(M.coul[i]);
    }
    R.ind.push(j);
  }
  return R;
}
const colle = (A, B) => {
  const k = A.coul.length;
  for (const c of ['pos', 'nor', 'coul']) for (const v of B[c]) A[c].push(v);
  for (const i of B.ind) A.ind.push(i + k);
  return A;
};

/**
 * Normales refaites d'après les faces : une arête de plus de 50 degrés reste franche. L'allègement garde sinon des normales qui bavent d'une
 * face à l'autre, et une normale nulle rend le pixel noir avec un halo. tout = false : ne répare que les normales nulles ou retournées.
 */
function renormale(M, tout = true) {
  const faces = [],
    autour = new Map(),
    cle = i => [0, 1, 2].map(k => Math.round(M.pos[i * 3 + k] * 5000)).join();
  for (let t = 0; t < M.ind.length; t += 3) {
    const s = [M.ind[t], M.ind[t + 1], M.ind[t + 2]],
      [a, b, c] = s.map(i => [M.pos[i * 3], M.pos[i * 3 + 1], M.pos[i * 3 + 2]]),
      u = b.map((v, k) => v - a[k]),
      w = c.map((v, k) => v - a[k]),
      n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]],
      l = Math.hypot(...n);
    if (l < 1e-9) continue;
    const f = { s, c: s.map(cle), n: n.map(v => v / l), l };
    faces.push(f);
    for (const q of f.c) autour.has(q) ? autour.get(q).push(f) : autour.set(q, [f]);
  }
  const R = { pos: [], nor: [], coul: [], ind: [], de: [] },
    vus = new Map(),
    point = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  for (const f of faces)
    f.s.forEach((i, k) => {
      let n = M.nor.slice(i * 3, i * 3 + 3);
      if (tout || Math.hypot(...n) < 0.3 || point(n, f.n) < 0) {
        n = [0, 0, 0];
        for (const g of autour.get(f.c[k])) if (point(f.n, g.n) > 0.64) for (let q = 0; q < 3; q++) n[q] += g.n[q] * g.l;
        const l = Math.hypot(...n);
        n = n.map(v => v / l);
      }
      const q = f.c[k] + '|' + n.map(v => Math.round(v * 40)).join() + '|' + M.coul[i];
      let j = vus.get(q);
      if (j === undefined) {
        vus.set(q, (j = R.coul.length));
        R.pos.push(M.pos[i * 3], M.pos[i * 3 + 1], M.pos[i * 3 + 2]);
        R.nor.push(...n);
        R.coul.push(M.coul[i]);
        R.de.push(i);
      }
      R.ind.push(j);
    });
  return R;
}

/**
 * Donne à chaque coin de face la normale du modèle complet au même endroit : l'allègement ne garde que des sommets d'origine. Entre plusieurs (une arête), celle qui
 * regarde le plus comme la face. Trop loin d'elle, la normale refaite d'après les faces reste : jamais de face noire ni de reflet qui bave d'un panneau à l'autre.
 */
function reprendNormales(M, O, seuil = 0.72) {
  const cle = (T, i) => [0, 1, 2].map(k => Math.round(T[i * 3 + k] * 5000)).join(),
    ici = new Map();
  for (let i = 0; i < O.coul.length; i++) {
    const c = cle(O.pos, i);
    ici.has(c) ? ici.get(c).push(i) : ici.set(c, [i]);
  }
  const R = { pos: [], nor: [], coul: [], ind: [] },
    vus = new Map(),
    point = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  for (let t = 0; t < M.ind.length; t += 3) {
    const s = [M.ind[t], M.ind[t + 1], M.ind[t + 2]],
      [a, b, c] = s.map(i => M.pos.slice(i * 3, i * 3 + 3)),
      u = b.map((v, k) => v - a[k]),
      w = c.map((v, k) => v - a[k]),
      f = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]],
      l = Math.hypot(...f) || 1;
    for (const i of s) {
      let n = M.nor.slice(i * 3, i * 3 + 3),
        d = seuil;
      for (const j of ici.get(cle(M.pos, i)) || []) {
        if (O.coul[j] !== M.coul[i]) continue;
        const q = O.nor.slice(j * 3, j * 3 + 3),
          e = point(q, f) / l / (Math.hypot(...q) || 1);
        if (e > d + 1e-3) [n, d] = [q, e];
      }
      const q = cle(M.pos, i) + '|' + n.map(v => Math.round(v * 40)).join() + '|' + M.coul[i];
      let j = vus.get(q);
      if (j === undefined) {
        vus.set(q, (j = R.coul.length));
        R.pos.push(...M.pos.slice(i * 3, i * 3 + 3));
        R.nor.push(...n);
        R.coul.push(M.coul[i]);
      }
      R.ind.push(j);
    }
  }
  return R;
}

// ── roue du trafic : tournée, donc ronde, pour le poids d'une roue allégée qui n'avait plus que six ou huit pans ──
/** pans : côtés du pneu ; fin : épaule arrondie, lèvre de jante et branches. Face extérieure vers +z, centre à l'origine. */
function roueTournee({ r, rj, a, branches }, pans, fin) {
  const M = { pos: [], nor: [], coul: [], ind: [] },
    met = (nom, P) => {
      const k = M.coul.length;
      for (const [p, n] of P) {
        const l = Math.hypot(...n) || 1;
        M.pos.push(...p);
        M.nor.push(...n.map(v => v / l));
        M.coul.push(NOMS.indexOf(nom));
      }
      return k;
    },
    /** Couronne entre deux cercles (rayon, z, normale : part vers l'extérieur du cercle, part vers +z). */
    couronne = (nom, A, B, n = pans) => {
      const P = [];
      for (let i = 0; i <= n; i++)
        for (const [q, z, nr, nz] of [A, B]) {
          const c = Math.cos((i / n) * 2 * Math.PI),
            s = Math.sin((i / n) * 2 * Math.PI);
          P.push([[q * c, q * s, z], [nr * c, nr * s, nz]]);
        }
      const k = met(nom, P);
      for (let i = 0; i < n; i++) M.ind.push(k + 2 * i, k + 2 * i + 2, k + 2 * i + 1, k + 2 * i + 1, k + 2 * i + 2, k + 2 * i + 3);
    },
    disque = (nom, q, z, n, tourne = 0) => {
      const k = met(nom, Array.from({ length: n }, (_, i) => [[q * Math.cos((i / n) * 2 * Math.PI + tourne), q * Math.sin((i / n) * 2 * Math.PI + tourne), z], [0, 0, 1]]));
      for (let i = 1; i + 1 < n; i++) M.ind.push(k, k + i, k + i + 1);
    };
  if (pans < 9) {
    // tout au loin : le disque du pneu et celui de la jante
    disque('pneu', r, a * 0.88, pans);
    disque('gris', rj, a * 0.96, pans);
    return M;
  }
  if (fin) {
    couronne('pneu', [r, -a, 1, 0], [r, a * 0.7, 1, 0.15]);
    couronne('pneu', [r, a * 0.7, 1, 0.15], [r - 0.022, a, 0.4, 1]);
    couronne('pneu', [r - 0.022, a, 0.4, 1], [rj, a * 0.92, -0.1, 1]);
    couronne('jante', [rj, a * 0.92, 0, 1], [rj - 0.024, a * 0.86, -0.4, 1]);
  } else {
    couronne('pneu', [r, -a, 1, 0], [r, a * 0.9, 1, 0.4]);
    couronne('pneu', [r, a * 0.9, 0.3, 1], [rj - 0.012, a * 0.92, 0, 1]);
  }
  if (pans < 10) {
    disque('gris', rj - 0.012, a * 0.86, pans); // au loin, jante claire et creux noirs se confondent
    return M;
  }
  disque('jantenoire', rj - 0.02, a * (fin ? 0.45 : 0.8), pans);
  // branches : bandes claires du moyeu à la couronne, un peu évasées
  const z = a * (fin ? 0.74 : 0.84);
  for (let k = 0; k < branches; k++)
    for (const v of [-1, 1]) {
      // deux bras en V par branche, comme sur la roue détaillée (vehicules_pieces.py)
      const q = (2 * Math.PI * k) / branches + 0.3,
        c = Math.cos(q),
        s = Math.sin(q),
        p = (x, y, h) => [[x * c - y * s, x * s + y * c, h], [0, 0, 1]],
        i = met('jante', [p(rj * 0.2, v * 0.028 - 0.022, z), p(rj * 0.96, v * 0.064 - 0.018, z), p(rj * 0.96, v * 0.064 + 0.018, z), p(rj * 0.2, v * 0.028 + 0.022, z)]);
      M.ind.push(i, i + 1, i + 2, i, i + 2, i + 3);
    }
  disque('jante', rj * 0.25, z + 0.003, fin ? 8 : 5);
  return M;
}

// ── jeux entre panneaux : un trait noir de largeur constante, collé sur la tôle déjà allégée ──
const JOINT = NOMS.indexOf('joint'),
  TOLE = new Set(['peinture', 'toit', 'cadre', 'noirmat', 'bleu', 'rouge', 'jaune', 'blanc', 'gris'].map(n => NOMS.indexOf(n)));
/** Hauteur de la tôle au-dessus du point p, le long de la normale n (à 2 cm près) ; 0 si rien. */
function hauteurTole(M, p, n) {
  let h = null;
  for (let t = 0; t < M.ind.length; t += 3) {
    if (!TOLE.has(M.coul[M.ind[t]])) continue;
    const [a, b, c] = [0, 1, 2].map(k => M.ind[t + k] * 3),
      P = M.pos;
    if (Math.abs(P[a] - p[0]) > 1 || Math.abs(P[a + 2] - p[2]) > 1) continue;
    const e1 = [P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]],
      e2 = [P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]],
      q = [n[1] * e2[2] - n[2] * e2[1], n[2] * e2[0] - n[0] * e2[2], n[0] * e2[1] - n[1] * e2[0]],
      det = e1[0] * q[0] + e1[1] * q[1] + e1[2] * q[2];
    if (Math.abs(det) < 1e-10) continue;
    const w = [p[0] - P[a], p[1] - P[a + 1], p[2] - P[a + 2]],
      u = (w[0] * q[0] + w[1] * q[1] + w[2] * q[2]) / det;
    if (u < -0.001 || u > 1.001) continue;
    const r = [w[1] * e1[2] - w[2] * e1[1], w[2] * e1[0] - w[0] * e1[2], w[0] * e1[1] - w[1] * e1[0]],
      v = (n[0] * r[0] + n[1] * r[1] + n[2] * r[2]) / det;
    if (v < -0.001 || u + v > 1.001) continue;
    const d = (e2[0] * r[0] + e2[1] * r[1] + e2[2] * r[2]) / det;
    if (Math.abs(d) < 0.02 && (h === null || d > h)) h = d;
  }
  return h ?? 0;
}
function traits(M, lignes, [demi, saillie] = [0.0036, 0.0013]) {
  const R = { pos: [], nor: [], coul: [], ind: [] },
    milieu = (a, b) => a.map((v, k) => (v + b[k]) / 2),
    pose = q => {
      const h = hauteurTole(M, q.slice(0, 3), q.slice(3));
      return q.map((v, k) => (k < 3 ? v + q[k + 3] * h : v));
    };
  for (const L of lignes) {
    let P = L.map(([x, y, z, nx, ny, nz]) => pose([x, z, y, nx, nz, ny]));
    for (let tour = 0; tour < 2; tour++)
      P = P.flatMap((a, i) => {
        // la tôle dépasse-t-elle du trait entre deux points ?
        const b = P[i + 1];
        if (!b) return [a];
        const m = milieu(a, b),
          q = pose(m);
        return Math.hypot(q[0] - m[0], q[1] - m[1], q[2] - m[2]) > saillie * 0.46 ? [a, q] : [a];
      });
    const k = R.coul.length;
    P.forEach((p, i) => {
      const a = P[Math.max(0, i - 1)],
        b = P[Math.min(P.length - 1, i + 1)],
        t = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
        n = p.slice(3),
        s = [n[1] * t[2] - n[2] * t[1], n[2] * t[0] - n[0] * t[2], n[0] * t[1] - n[1] * t[0]],
        l = Math.hypot(...s) || 1;
      for (const c of [1, -1]) {
        for (let j = 0; j < 3; j++) R.pos.push(p[j] + n[j] * saillie + (s[j] / l) * demi * c);
        R.nor.push(...n);
        R.coul.push(JOINT);
      }
      if (i) R.ind.push(k + 2 * i - 2, k + 2 * i - 1, k + 2 * i, k + 2 * i, k + 2 * i - 1, k + 2 * i + 1);
    });
  }
  return R;
}

// ── occlusion ambiante : rayons contre une hiérarchie de boîtes ──
function arbre(tri) {
  const n = tri.length / 9,
    ordre = Array.from({ length: n }, (_, i) => i),
    noeuds = [];
  const c = (i, k) => (tri[i * 9 + k] + tri[i * 9 + 3 + k] + tri[i * 9 + 6 + k]) / 3;
  const fait = (a, b) => {
    const m = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
    for (let q = a; q < b; q++)
      for (let s = 0; s < 9; s++) {
        const v = tri[ordre[q] * 9 + s],
          k = s % 3;
        m[k] = Math.min(m[k], v);
        m[k + 3] = Math.max(m[k + 3], v);
      }
    const id = noeuds.length;
    noeuds.push({ m, a, b, g: -1, d: -1 });
    if (b - a <= 6) return id;
    const k = [0, 1, 2].sort((p, q) => m[q + 3] - m[q] - m[p + 3] + m[p])[0],
      part = ordre.slice(a, b).sort((p, q) => c(p, k) - c(q, k));
    for (let q = a; q < b; q++) ordre[q] = part[q - a];
    const mi = (a + b) >> 1;
    noeuds[id].g = fait(a, mi);
    noeuds[id].d = fait(mi, b);
    return id;
  };
  fait(0, n);
  return { tri, ordre, noeuds };
}
function touche({ tri, ordre, noeuds }, o, d, loin) {
  const pile = [0];
  while (pile.length) {
    const q = noeuds[pile.pop()];
    let t0 = 1e-4,
      t1 = loin;
    for (let k = 0; k < 3; k++) {
      const i = 1 / (d[k] || 1e-12),
        a = (q.m[k] - o[k]) * i,
        b = (q.m[k + 3] - o[k]) * i;
      t0 = Math.max(t0, Math.min(a, b));
      t1 = Math.min(t1, Math.max(a, b));
    }
    if (t0 > t1) continue;
    if (q.g >= 0) {
      pile.push(q.g, q.d);
      continue;
    }
    for (let s = q.a; s < q.b; s++) {
      const i = ordre[s] * 9,
        e1 = [tri[i + 3] - tri[i], tri[i + 4] - tri[i + 1], tri[i + 5] - tri[i + 2]],
        e2 = [tri[i + 6] - tri[i], tri[i + 7] - tri[i + 1], tri[i + 8] - tri[i + 2]],
        p = [d[1] * e2[2] - d[2] * e2[1], d[2] * e2[0] - d[0] * e2[2], d[0] * e2[1] - d[1] * e2[0]],
        det = e1[0] * p[0] + e1[1] * p[1] + e1[2] * p[2];
      if (Math.abs(det) < 1e-12) continue;
      const w = [o[0] - tri[i], o[1] - tri[i + 1], o[2] - tri[i + 2]],
        u = (w[0] * p[0] + w[1] * p[1] + w[2] * p[2]) / det;
      if (u < 0 || u > 1) continue;
      const r = [w[1] * e1[2] - w[2] * e1[1], w[2] * e1[0] - w[0] * e1[2], w[0] * e1[1] - w[1] * e1[0]],
        v = (d[0] * r[0] + d[1] * r[1] + d[2] * r[2]) / det;
      if (v < 0 || u + v > 1) continue;
      const t = (e2[0] * r[0] + e2[1] * r[1] + e2[2] * r[2]) / det;
      if (t > 1e-4 && t < loin) return t;
    }
  }
  return 0;
}
const RAYONS = 40;
/** Rend l'éclairement ambiant de chaque sommet (0 noir .. 1 dégagé). B : arbre des obstacles. */
function eclaire(M, B, T = p => p, R = n => n) {
  const ao = new Float32Array(M.coul.length);
  for (let i = 0; i < ao.length; i++) {
    const p = T([M.pos[i * 3], M.pos[i * 3 + 1], M.pos[i * 3 + 2]]),
      n = R([M.nor[i * 3], M.nor[i * 3 + 1], M.nor[i * 3 + 2]]),
      a = Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0],
      u = [n[1] * a[2] - n[2] * a[1], n[2] * a[0] - n[0] * a[2], n[0] * a[1] - n[1] * a[0]],
      l = Math.hypot(...u) || 1,
      U = u.map(v => v / l),
      W = [n[1] * U[2] - n[2] * U[1], n[2] * U[0] - n[0] * U[2], n[0] * U[1] - n[1] * U[0]],
      o = p.map((v, k) => v + n[k] * 0.006);
    let clair = 0;
    for (let k = 0; k < RAYONS; k++) {
      const r = Math.sqrt((k + 0.5) / RAYONS),
        f = k * 2.39996,
        z = Math.sqrt(1 - r * r),
        d = [0, 1, 2].map(q => U[q] * r * Math.cos(f) + W[q] * r * Math.sin(f) + n[q] * z),
        t = touche(B, o, d, 1.6);
      clair += t ? Math.min(1, t / 1.6) ** 0.8 * 0.75 : 1;
    }
    ao[i] = clair / RAYONS;
  }
  return ao;
}
const triangles = M => {
  const t = new Float32Array(M.ind.length * 3);
  M.ind.forEach((i, k) => t.set([M.pos[i * 3], M.pos[i * 3 + 1], M.pos[i * 3 + 2]], k * 3));
  return t;
};

/** Ne garde que ce qui se voit du dehors quand vitres et optiques sont opaques : fonds de phare, dessous de vitre et doublures mangeaient un tiers des triangles du trafic. */
function visibles(M) {
  const B = arbre(triangles(M)),
    P = M.pos,
    I = [];
  for (let t = 0; t < M.ind.length; t += 3) {
    const [a, b, c] = [0, 1, 2].map(k => M.ind[t + k] * 3),
      u = [0, 1, 2].map(k => P[b + k] - P[a + k]),
      w = [0, 1, 2].map(k => P[c + k] - P[a + k]),
      n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]],
      l = Math.hypot(...n);
    if (l < 1e-12) continue;
    const N = n.map(v => v / l),
      a0 = Math.abs(N[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0],
      U = [N[1] * a0[2] - N[2] * a0[1], N[2] * a0[0] - N[0] * a0[2], N[0] * a0[1] - N[1] * a0[0]],
      m = Math.hypot(...U),
      V = U.map(v => v / m),
      W = [N[1] * V[2] - N[2] * V[1], N[2] * V[0] - N[0] * V[2], N[0] * V[1] - N[1] * V[0]],
      o = [0, 1, 2].map(k => (P[a + k] + P[b + k] + P[c + k]) / 3 + N[k] * 0.001);
    for (let k = 0; k < 30; k++) {
      const r = Math.sqrt((k + 0.5) / 30),
        f = k * 2.39996,
        z = Math.sqrt(1 - r * r),
        d = [0, 1, 2].map(q => V[q] * r * Math.cos(f) + W[q] * r * Math.sin(f) + N[q] * z);
      if (d[1] < -0.35 || touche(B, o, d, 9)) continue; // par-dessous, il n'y a que la route
      I.push(M.ind[t], M.ind[t + 1], M.ind[t + 2]);
      break;
    }
  }
  return garde(M, I);
}

// ── écriture GLB : positions sur 16 bits, normales sur 8 ──
class Glb {
  constructor() {
    this.blocs = [];
    this.taille = 0;
    this.j = {
      asset: { version: '2.0', generator: 'canohes v2/jeu/outils/blender/vehicules_glb.mjs' },
      extensionsUsed: ['KHR_mesh_quantization'],
      extensionsRequired: ['KHR_mesh_quantization'],
      scene: 0,
      scenes: [{ nodes: [] }],
      nodes: [],
      meshes: [],
      accessors: [],
      bufferViews: [],
      materials: [],
      buffers: [],
    };
  }
  vue(t, pas, cible) {
    const o = this.taille,
      b = Buffer.from(t.buffer, t.byteOffset, t.byteLength),
      v = Buffer.alloc((4 - (b.length % 4)) % 4);
    this.blocs.push(b, v);
    this.taille += b.length + v.length;
    this.j.bufferViews.push({ buffer: 0, byteOffset: o, byteLength: b.length, target: cible, ...(pas ? { byteStride: pas } : {}) });
    return this.j.bufferViews.length - 1;
  }
  acces(a) {
    this.j.accessors.push(a);
    return this.j.accessors.length - 1;
  }
  ajoute(nom, M, ao) {
    const n = M.coul.length;
    if (!n) return;
    const min = [0, 1, 2].map(k => M.pos.reduce((m, v, i) => (i % 3 === k ? Math.min(m, v) : m), 1e9)),
      max = [0, 1, 2].map(k => M.pos.reduce((m, v, i) => (i % 3 === k ? Math.max(m, v) : m), -1e9)),
      c = min.map((v, k) => (v + max[k]) / 2),
      e = Math.max(1e-6, ...max.map((v, k) => (v - min[k]) / 2)),
      P = new Int16Array(n * 4),
      N = new Int8Array(n * 4),
      A = new Uint8Array(n * 4);
    const lo = [1, 1, 1],
      hi = [-1, -1, -1];
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < 3; k++) {
        P[i * 4 + k] = Math.round(((M.pos[i * 3 + k] - c[k]) / e) * 32767);
        N[i * 4 + k] = Math.round(M.nor[i * 3 + k] * 127);
        lo[k] = Math.min(lo[k], P[i * 4 + k] / 32767);
        hi[k] = Math.max(hi[k], P[i * 4 + k] / 32767);
      }
      A[i * 4] = M.coul[i];
      A[i * 4 + 1] = Math.round(255 * (ao ? ao[i] : 1));
    }
    const I = Uint16Array.from(M.ind),
      att = {
        POSITION: this.acces({ bufferView: this.vue(P, 8, 34962), componentType: 5122, normalized: true, count: n, type: 'VEC3', min: lo, max: hi }),
        NORMAL: this.acces({ bufferView: this.vue(N, 4, 34962), componentType: 5120, normalized: true, count: n, type: 'VEC3' }),
        _MATIERE: this.acces({ bufferView: this.vue(A, 4, 34962), componentType: 5121, count: n, type: 'VEC2' }),
      },
      indices = this.acces({ bufferView: this.vue(I, 0, 34963), componentType: 5123, count: I.length, type: 'SCALAR' });
    this.j.meshes.push({ name: nom, primitives: [{ attributes: att, indices }] });
    this.j.nodes.push({ name: nom, mesh: this.j.meshes.length - 1, translation: c, scale: [e, e, e] });
    this.j.scenes[0].nodes.push(this.j.nodes.length - 1);
  }
  ecris(chemin, extras) {
    this.j.scenes[0].extras = extras;
    delete this.j.materials;
    this.j.buffers = [{ byteLength: this.taille }];
    let t = Buffer.from(JSON.stringify(this.j));
    t = Buffer.concat([t, Buffer.alloc((4 - (t.length % 4)) % 4, 32)]);
    const e = Buffer.alloc(20),
      q = Buffer.alloc(8);
    e.writeUInt32LE(0x46546c67, 0);
    e.writeUInt32LE(2, 4);
    e.writeUInt32LE(28 + t.length + this.taille, 8);
    e.writeUInt32LE(t.length, 12);
    e.writeUInt32LE(0x4e4f534a, 16);
    q.writeUInt32LE(this.taille, 0);
    q.writeUInt32LE(0x004e4942, 4);
    writeFileSync(chemin, Buffer.concat([e, t, q, ...this.blocs]));
    return 28 + t.length + this.taille;
  }
}

// ── un véhicule ──
const lot = nom => PALETTE[nom].lot || 'divers';
const partie = (M, l) =>
  garde(
    M,
    M.ind.filter((_, k) => lot(NOMS[M.coul[M.ind[k - (k % 3)]]]) === l),
  );
const poseRoue = r => {
  const d = r.z < 0;
  return [p => (d ? [r.x - p[0], r.y + p[1], r.z - p[2]] : [r.x + p[0], r.y + p[1], r.z + p[2]]), n => (d ? [-n[0], n[1], -n[2]] : n)];
};

for (const f of readdirSync(brut).filter(f => f.endsWith('.json'))) {
  const id = f.slice(0, -5);
  if (choix.length && !choix.includes(id)) continue;
  const E = lis(join(brut, id)),
    G = new Glb(),
    { fiche } = E,
    buts = { ...BUTS, ...(fiche.buts || {}) },
    caisse = buts.dedans // habitacle à part : il ne mange pas les triangles de la carrosserie
      ? colle(allege(maille(E.objets.caisse, n => !DEDANS.test(n)), buts.caisse - buts.dedans, 0.006), allege(maille(E.objets.caisse, n => DEDANS.test(n)), buts.dedans, 0.006))
      : allege(maille(E.objets.caisse), buts.caisse, 0.006),
    jeux = traits(caisse, fiche.joints || [], fiche.trait),
    roues = {};
  for (const nom in E.objets) if (nom !== 'caisse') roues[nom] = allege(maille(E.objets[nom]), buts[nom] ?? buts[nom.replace(/\d+$/, '')], 0.02, 0.2);
  delete fiche.joints;
  delete fiche.trait;
  const profil = fiche.roue; // roue de voiture : rayon, rayon de jante, demi-largeur, branches
  delete fiche.roue;
  colle(caisse, jeux);
  Object.assign(caisse, renormale(caisse, false));
  // obstacles de l'occlusion : tout ce qui est opaque, plus le sol
  const opaque = M => garde(M, M.ind.filter((_, k) => lot(NOMS[M.coul[M.ind[k - (k % 3)]]]) !== 'verre')),
    tout = opaque(caisse);
  for (const r of fiche.roues) {
    const [P, N] = poseRoue(r),
      m = roues[r.objet],
      c = { pos: [], nor: [], coul: m.coul, ind: m.ind };
    for (let i = 0; i < m.coul.length; i++) {
      c.pos.push(...P(m.pos.slice(i * 3, i * 3 + 3)));
      c.nor.push(...N(m.nor.slice(i * 3, i * 3 + 3)));
    }
    colle(tout, c);
  }
  if (!fiche.vol) colle(tout, { pos: [-9, 0, -9, 9, 0, -9, 9, 0, 9, -9, 0, 9], nor: [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], coul: [0, 0, 0, 0], ind: [0, 2, 1, 0, 3, 2] });
  const B = arbre(triangles(tout));
  const compte = {};
  for (const l of LOTS) {
    const m = partie(caisse, l);
    G.ajoute('caisse:' + l, m, l === 'verre' ? null : eclaire(m, B));
    compte[l] = m.ind.length / 3;
  }
  const seule = {};
  for (const nom in roues) {
    // la roue tourne : son occlusion ne garde que ce qui ne dépend pas de l'angle (moyenne de quatre positions)
    const ao = new Float32Array(roues[nom].coul.length).fill(nom.startsWith('helice') ? 1 : 0);
    for (let k = 0; k < 4 && nom.startsWith('roue'); k++) {
      const c = Math.cos((k * Math.PI) / 2),
        s = Math.sin((k * Math.PI) / 2),
        t = v => [v[0] * c - v[1] * s, v[0] * s + v[1] * c, v[2]];
      eclaire(
        roues[nom],
        (seule[nom] ||= arbre(triangles(opaque(roues[nom])))),
        p => t(p),
        n => t(n),
      ).forEach((v, i) => (ao[i] += v / 4));
    }
    G.ajoute(nom + ':divers', roues[nom], ao);
    compte[nom] = roues[nom].ind.length / 3;
  }
  // trafic : tout en une seule maille, sans les joints ni l'intérieur (sauf le conducteur d'un deux-roues)
  const garder = n => (fiche.cavalier || !DEDANS.test(n)) && n !== 'joint' && n !== 'etrier';
  const vue = visibles(maille(E.objets.caisse, garder));
  for (const niveau of fiche.niveaux || (profil ? ['moyen', 'tablette', 'leger', 'loin'] : ['moyen', 'tablette', 'leger'])) {
    const M = vue,
      R = Object.fromEntries(Object.keys(roues).filter(n => n.startsWith('roue')).map(n => [n, maille(E.objets[n], garder)])),
      nr = { moyen: 150, tablette: 90, leger: 44, loin: 12 }[niveau],
      tour = profil && roueTournee(profil, { moyen: 16, tablette: 12, leger: 9, loin: 8 }[niveau], niveau === 'moyen'),
      N = reprendNormales(renormale(allege(M, buts[niveau] - fiche.roues.length * nr, 0.12, niveau === 'moyen' ? 0.3 : 0.15, true)), M);
    for (const r of fiche.roues) {
      const q = tour || renormale(allege(R[r.objet], nr, 0.4, 0.05)),
        [P, T] = poseRoue(r),
        c = { pos: [], nor: [], coul: q.coul, ind: q.ind };
      for (let i = 0; i < q.coul.length; i++) {
        c.pos.push(...P(q.pos.slice(i * 3, i * 3 + 3)));
        c.nor.push(...T(q.nor.slice(i * 3, i * 3 + 3)));
      }
      colle(N, c);
    }
    G.ajoute(niveau, N, eclaire(N, B));
    compte[niveau] = N.ind.length / 3;
  }
  const poids = G.ecris(join(SORTIE, id + '.glb'), { fiche, palette: NOMS });
  console.log(id, (poids / 1024).toFixed(0), 'ko', JSON.stringify(compte), 'traits', jeux.ind.length / 3);
}
