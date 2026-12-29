// Clôtures des jardins : murs enduits, murets surmontés d'une grille, grillages, haies, murs de pierre, palissades, lisses de bois des prés de montagne. Segments calculés par generateur/decor_jardins.py.
// Les murs vont dans le maillage de la tuile ; les feuilles des haies sont des objets du lot commun (lots.js), présents seulement de près.
import { GRAIN, BANDES, PAS } from './matieres.js';
import { hausse } from '../vehicules/bas_cote.js';

export const ECART = 0.9; // le trottoir se lit à cette distance d'une clôture ou d'un portail

const ENDUITS = [
    [233, 220, 195],
    [222, 203, 176],
    [241, 233, 217],
    [218, 186, 150],
    [230, 211, 192],
    [208, 197, 178],
  ],
  // couronnements : dalle, arrondi, tuiles ; la tuile reste l'exception
  TETES = ['dalle', 'rond', 'dalle', 'tuile', 'rond', 'dalle'],
  DALLE = [206, 199, 185],
  TUILE = [214, 142, 108],
  // pierre du pays, dans l'ordre de PAYS (generateur/decor_clotures.py) : plaine, côte, Cerdagne et Capcir, Conflent, Vallespir, Fenouillèdes
  PIERRES = [
    [200, 176, 146],
    [168, 152, 132],
    [184, 175, 160],
    [190, 172, 150],
    [174, 158, 136],
    [208, 193, 166],
  ],
  VERTS = [
    [84, 108, 52],
    [68, 94, 48],
    [98, 118, 62],
    [78, 102, 44],
  ],
  BOIS_GRIS = [
    [150, 134, 112],
    [136, 118, 96],
    [162, 148, 128],
  ],
  MONTAGNE = 230, // altitude des villages de pierre, pour un bloc calculé avant l'octet « marque »
  GRILLES = ['barreaux', 'lames', 'rigide', 'blancs', 'barreaux', 'rigide'];
const hasard = (x, y) => {
  const s = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
  return s - Math.floor(s);
};
const nuance = (c, k) => [Math.min(255, c[0] * k), Math.min(255, c[1] * k), Math.min(255, c[2] * k)];

/** Range les segments d'un bloc par tuile. */
export function rangeClotures(b, T) {
  const C = b.meta.decor && b.meta.decor.clot;
  if (!C) return;
  const p = b.tab(C.p),
    g = b.tab(C.g),
    A = new Map(); // au bord d'un vide : terre retenue à chaque bout, au-dessus du relief (generateur/decor_soutenement.py)
  if (C.a) for (let k = 0, a = b.tab(C.a); k < a.length; k += 3) A.set(a[k], [a[k + 1] / 20, a[k + 2] / 20]);
  for (let i = 0; i < p.length; i += 4) {
    const x0 = p[i] / 30 - 20,
      y0 = p[i + 1] / 30 - 20,
      x1 = p[i + 2] / 30 - 20,
      y1 = p[i + 3] / 30 - 20;
    T.ranger(b, 'clot', (x0 + x1) / 2, (y0 + y1) / 2, [x0, y0, x1, y1, g[i], g[i + 1] / 20, g[i + 2], g[i + 3], ...(A.get(i / 4) || [])]);
  }
}

/**
 * De combien monte un bout de clôture (x, y), de pied z : le trottoir est lu en quatre points, de part et d'autre de la clôture et dans son sens. Le résultat ne dépend que du point et de la direction :
 * deux morceaux alignés montent d'autant, même d'une tuile à l'autre, et le mur de côté rejoint le mur de la rue dans l'angle.
 */
export function monteDe(monde, x, y, z, ux, uy) {
  let e = 0;
  for (const [a, b] of [[-uy, ux], [uy, -ux], [ux, uy], [-ux, -uy]]) {
    const h = monde.basCote?.(x + a * ECART, y + b * ECART, z);
    if (h - z > e) e = h - z;
  }
  return hausse(e);
}

/**
 * Seuil de béton sous un portail monté au niveau du trottoir : le relief reste plus bas, et l'on voyait le jour sous les vantaux. Il part du trottoir, passe sous le portail et redescend dans la cour en un mètre.
 * W : de l'axe au milieu d'un pilier, moins pour un portillon.
 * Rien si le portail est déjà au ras du relief, ou si le trottoir dessiné continue derrière lui. (x, y) dans le bloc, z : pied du portail, cap : vers la rue.
 */
export function seuil(t, monde, x, y, z, cap, W = 1.62) {
  const c = Math.cos(cap),
    s = Math.sin(cap),
    X = t.b.x0 + x,
    Y = t.b.y0 + y,
    ici = (u, v) => [X + c * u - s * v, Y + s * u + c * v],
    lit = (u, v) => monde.basCote?.(...ici(u, v), z);
  if (z - monde.solEn(X, Y) < 0.08 || lit(-0.6, 0) > z - 0.1) return false;
  const P = (u, v, h) => [x - t.u0 + c * u - s * v, y - t.v0 + s * u + c * v, h],
    bas = (u, v) => monde.solEn(...ici(u, v)),
    R = [[-0.15, z - 0.02, z - 0.02], [-1.15, ...[-W, W].map(v => Math.max(bas(-1.15, v) - 0.03, z - 0.7))]]; // rangées de la rue vers la cour : distance au portail, dessus à droite et à gauche
  // le bord du trottoir le plus proche du portail, sur toute sa largeur : le seuil passe juste dessous, et ne va jamais plus loin
  for (const u of [0.1, 0.3, 0.5, 0.7, ECART]) {
    const h = [-W, 0, W].map(v => lit(u, v));
    if (!h.every(q => Math.abs(q - z) < 0.6)) continue;
    R.unshift([u, h[0] - 0.015, h[2] - 0.015]);
    break;
  }
  if (R.length < 3) R[0][0] = 0.1;
  const C = [150, 146, 139], // le gris du trottoir
    CB = [116, 112, 106],
    M = [235, 0, 0, GRAIN.beton],
    fond = (u, v, h) => Math.min(h, bas(u, v)) - 0.1;
  for (let i = 0; i + 1 < R.length; i++) {
    const [u0, d0, g0] = R[i],
      [u1, d1, g1] = R[i + 1],
      k = (d0 + g0 - d1 - g1) / 2 / (u0 - u1), // pente vers la rue
      n = 1 / Math.hypot(k, 1);
    t.meubles.quad(P(u0, -W, d0), P(u0, W, g0), P(u1, W, g1), P(u1, -W, d1), [-c * k * n, -s * k * n, n], null, C, M);
    t.meubles.quad(P(u0, W, fond(u0, W, g0)), P(u1, W, fond(u1, W, g1)), P(u1, W, g1), P(u0, W, g0), [-s, c, 0], null, CB, M);
    t.meubles.quad(P(u1, -W, fond(u1, -W, d1)), P(u0, -W, fond(u0, -W, d0)), P(u0, -W, d0), P(u1, -W, d1), [s, -c, 0], null, CB, M);
  }
  const [u, d, g] = R[R.length - 1];
  t.meubles.quad(P(u, W, fond(u, W, g)), P(u, -W, fond(u, -W, d)), P(u, -W, d), P(u, W, g), [-c, -s, 0], null, CB, M);
  return true;
}

export function* clotures(t, monde, lots) {
  const sol = monde.solEn;
  const bouts = new Map(),
    cle = (x, y) => Math.round(x * 10) + '_' + Math.round(y * 10),
    L_ = t.elements('clot');
  for (const [x0, y0, x1, y1, , h, , , g0 = 0, g1 = 0] of L_) {
    const d = Math.atan2(y1 - y0, x1 - x0);
    for (const [k, H] of [
      [cle(x0, y0), h + g0],
      [cle(x1, y1), h + g1],
    ])
      bouts.has(k) ? bouts.get(k).push([d, H]) : bouts.set(k, [[d, H]]);
  }
  const coin = (k, d) => bouts.get(k).some(e => Math.abs(Math.sin(e[0] - d)) > 0.35), // une autre clôture part de là de biais
    marche = (k, H) => bouts.get(k).some(e => e[1] < H - 0.12); // la voisine est plus basse : le bout se voit, on le ferme
  // un bout posé sur le bord du bloc se lit dans le relief de ce bloc : celui du voisin, pas encore chargé, serait grossier, et le mur se dressait en grande pointe (Villefranche-de-Conflent)
  const bord = v => Math.min(1999.99, Math.max(0, v)),
    pied = (x, y) => sol(t.b.x0 + bord(x), t.b.y0 + bord(y));
  let n = 0;
  for (const [x0, y0, x1, y1, genre, h, teinte, marque, g0 = 0, g1 = 0] of L_) {
    const L = Math.hypot(x1 - x0, y1 - y0);
    if (L < 0.2) continue;
    const ux = (x1 - x0) / L,
      uy = (y1 - y0) / L,
      r0 = pied(x0, y0),
      r1 = pied(x1, y1),
      m0 = monteDe(monde, t.b.x0 + x0, t.b.y0 + y0, r0, ux, uy),
      m1 = monteDe(monde, t.b.x0 + x1, t.b.y0 + y1, r1, ux, uy);
    const s = {
      x0: x0 - t.u0,
      y0: y0 - t.v0,
      x1: x1 - t.u0,
      y1: y1 - t.v0,
      z0: r0 + m0, // la clôture part du trottoir dessiné, ses fondations et ses feuilles du relief : pas de jour côté jardin
      z1: r1 + m1,
      r0,
      r1,
      fond: 0.3 + Math.max(m0, m1),
      g0, // le dessus du mur est à h au-dessus de z + g, son pied reste à z
      g1,
      L,
      ux,
      uy,
      libre0: bouts.get(cle(x0, y0)).length < 2,
      libre1: bouts.get(cle(x1, y1)).length < 2,
      coin0: coin(cle(x0, y0), Math.atan2(y1 - y0, x1 - x0)),
      coin1: coin(cle(x1, y1), Math.atan2(y1 - y0, x1 - x0)),
      ferme0: marche(cle(x0, y0), h + g0),
      ferme1: marche(cle(x1, y1), h + g1),
    };
    const enduit = ENDUITS[teinte % 6],
      vert = VERTS[teinte % 4],
      xm = (s.x0 + s.x1) / 2,
      ym = (s.y0 + s.y1) / 2,
      M = t.meubles,
      appui = g0 > 0 || g1 > 0,
      S0 = appui ? { ...s, z0: s.z0 + g0, z1: s.z1 + g1, g0: 0, g1: 0 } : s, // ce qui est posé sur le sol du haut : grille, haie
      // octet « marque » (generateur/decor_clotures.py) : côté du jardin (1 à gauche, 2 à droite), 4 soubassement de pierre, 8 montagne, pierre du pays x 16, 128 octet rempli
      su = marque & 128,
      cote = su ? [0, 1, -1, 0][marque & 3] : 0,
      deMontagne = su ? marque & 8 : s.z0 > MONTAGNE,
      dePierre = su ? marque & 4 : s.z0 > 300 || (s.z0 > MONTAGNE && teinte % 3 > 0),
      moellon = nuance(PIERRES[su ? ((marque >> 4) & 7) % 6 : teinte % 3], 0.95 + 0.05 * (teinte % 3)),
      tete = deMontagne || (appui && h < 0.5) ? 'dalle' : TETES[teinte % 6], // un mur de montagne n'a pas de tuiles sur la tête
      // une face nette de loin, tout le détail de près
      droit = (h, ep, col, grain, tete) => M.morceau(xm, ym, () => mur(M, s, h, ep, col, grain, tete), () => murSimple(M, s, h, ep, col, grain, tete)),
      pierre = h => M.morceau(xm, ym, () => murPierre(M, s, h, 0.42, moellon), () => murSimple(M, s, h, 0.4, moellon, 'moellon', 'net')),
      plante = (bas, h, large, d = 0) => {
        // d : écart de la haie au trait, vers le jardin
        const S = d ? { ...S0, x0: s.x0 - s.uy * d, y0: s.y0 + s.ux * d, x1: s.x1 - s.uy * d, y1: s.y1 + s.ux * d } : S0;
        M.morceau(xm, ym, () => haie(M, S, bas, h, large, vert, PROFIL, 0.9), () => haie(M, S, bas, h, large, vert, PROFIL_LOIN, 4));
        if (lots) feuillage(t, S, bas, h, large, vert, lots);
      };
    if (genre === 0) dePierre ? pierre(h) : droit(h, 0.2, enduit, teinte % 2 ? 'gratte' : 'enduit', tete);
    else if (genre === 1) {
      const bas = appui && teinte >= 48 && h <= 1 ? 0.12 : Math.min(0.75, h * 0.5); // rambarde de rue : elle part du trottoir
      dePierre ? pierre(bas) : droit(bas, 0.2, enduit, 'gratte', teinte % 3 ? 'dalle' : 'rond');
      bande(t.clotures, S0, bas + 0.04, h, GRILLES[teinte % 6]);
    } else if (genre === 2) {
      bande(t.clotures, s, 0.02, h, teinte % 3 ? 'rigide' : 'grillage', true);
      M.morceau(xm, ym, () => piquets(M, s, h), () => {});
    } else if (genre === 3) plante(0, h, 0.85);
    else if (genre === 4) pierre(h);
    else if (genre === 7) M.morceau(xm, ym, () => lisses(M, s, h, BOIS_GRIS[teinte % 3], true), () => lisses(M, s, h, BOIS_GRIS[teinte % 3], false));
    else if (genre === 5) droit(h, 0.05, teinte % 2 ? [176, 132, 84] : [150, 118, 84], 'bois', 'net');
    else {
      // la haie pousse dans le jardin, derrière le muret ; si l'on ne sait pas de quel côté il est, elle tient dans l'épaisseur du muret
      dePierre ? pierre(0.6) : droit(0.6, 0.2, enduit, 'gratte', 'dalle');
      cote ? plante(0, Math.max(h, 1.2), 0.6, cote * (dePierre ? 0.5 : 0.38)) : plante(0.64, Math.max(h, 1.2), dePierre ? 0.38 : 0.22);
    }
    if (++n % 50 === 0) yield;
  }
}

/** Sommet d'une section de mur ou de haie et son écart e à l'axe, compté vers sa normale (ou, sur la face d'un bout, en travers d'elle), rangé par pas de 5 mm dans le quatrième octet de la couleur : quand un mur passe entre
 *  la caméra et la voiture, matieres.js l'abaisse. Il lui faut la distance de l'axe, la même pour toute la section : prise sommet par sommet, le faîte d'un chaperon restait en l'air quand son bord descendait, en grande pointe. */
function sommetAxe(T, p, n, c, mat, e, bout) {
  const k = T.sommet(p, n, c, mat);
  T.col.a[k * 4 + 3] = (bout ? 192 : 64) + Math.max(-63, Math.min(63, Math.round(e * 200)));
  return k;
}

/** Bande de surface entre deux lignes de points (même nombre), avec une couleur et une normale par rangée. R : [{ a, b, n, c, e }] du bas vers le haut, e : écart à l'axe du mur s'il y a lieu ; sens : côté visible. */
function nappe(T, R, mat, sens) {
  const pose = r => p => (r.e === undefined ? T.sommet(p, r.n, r.c, mat) : sommetAxe(T, p, r.n, r.c, mat, r.e * sens)),
    k = R.map(r => [r.a, r.b].map(pose(r)));
  for (let i = 0; i < k.length - 1; i++) {
    const [a, b] = k[i],
      [d, c] = k[i + 1];
    sens > 0 ? (T.face(b, a, d), T.face(b, d, c)) : (T.face(a, b, c), T.face(a, c, d));
  }
}

/** Le même mur vu de loin : deux faces et un dessus. */
function murSimple(T, s, h, ep, col, grain, tete) {
  const M = [235, 0, 0, GRAIN[grain]],
    haut = tete === 'dalle' ? DALLE : tete === 'tuile' ? TUILE : col,
    H = h + (tete === 'net' ? 0 : 0.05),
    rang = (e, z, n, c) => ({ a: [s.x0 - s.uy * e, s.y0 + s.ux * e, s.z0 + z + (z > 0 ? s.g0 : 0)], b: [s.x1 - s.uy * e, s.y1 + s.ux * e, s.z1 + z + (z > 0 ? s.g1 : 0)], n, c }),
    pied = [col[0] * 0.72, col[1] * 0.69, col[2] * 0.64];
  for (const k of [1, -1]) nappe(T, [rang((ep / 2) * k, -s.fond, [-s.uy * k, s.ux * k, 0], pied), rang((ep / 2) * k, H, [-s.uy * k, s.ux * k, 0], col)], M, k);
  nappe(T, [rang(ep / 2, H, [0, 0, 1], haut), rang(-ep / 2, H, [0, 0, 1], haut)], M, 1);
}

/** Mur droit fondé 30 cm sous le relief, sali au pied, couronné d'une dalle, d'un arrondi d'enduit ou d'un rang de tuiles. */
function mur(T, s, h, ep, col, grain, tete) {
  const nx = -s.uy,
    ny = s.ux,
    d0 = s.libre0 ? 0 : ep / 2, // on croise les murs dans les angles
    d1 = s.libre1 ? 0 : ep / 2,
    sali = Math.min(0.3, h * 0.4), // au-dessus de cette ligne, tout monte avec la terre retenue
    P = (bout, e, z) => (bout ? [s.x1 + s.ux * d1 + nx * e, s.y1 + s.uy * d1 + ny * e, s.z1 + z + (z > sali ? s.g1 : 0)] : [s.x0 - s.ux * d0 + nx * e, s.y0 - s.uy * d0 + ny * e, s.z0 + z + (z > sali ? s.g0 : 0)]),
    M = [235, 0, 0, GRAIN[grain]],
    rang = (e, z, n, c) => ({ a: P(0, e, z), b: P(1, e, z), n, c, e }),
    plat = k => [nx * k * 0.12, ny * k * 0.12, 0.99], // presque droit : la normale dit encore de quel côté du mur on est
    dessous = k => [nx * k * 0.12, ny * k * 0.12, -0.99],
    pied = [col[0] * 0.66, col[1] * 0.62, col[2] * 0.56];
  for (const k of [1, -1]) {
    const e = (ep / 2) * k,
      n = [nx * k, ny * k, 0],
      R = [rang(e, -s.fond, n, pied), rang(e, sali, n, nuance(col, 0.97)), rang(e, h, n, col)];
    if (tete === 'rond') {
      R.push(rang(e * 0.72, h + 0.055, [nx * k * 0.7, ny * k * 0.7, 0.7], col), rang(0, h + 0.08, [0, 0, 1], nuance(col, 0.93)));
      nappe(T, R, M, k);
      continue;
    }
    nappe(T, R, M, k);
    if (tete === 'net') nappe(T, [rang(e, h, plat(k), col), rang(0, h, plat(k), col)], M, k);
    else if (tete === 'dalle') {
      const E = (ep / 2 + 0.04) * k,
        MD = [215, 0, 0, GRAIN.beton];
      nappe(T, [rang(e, h - 0.005, dessous(k), nuance(DALLE, 0.6)), rang(E, h - 0.005, dessous(k), nuance(DALLE, 0.6))], MD, k);
      nappe(T, [rang(E, h - 0.005, n, nuance(DALLE, 0.92)), rang(E, h + 0.045, n, DALLE)], MD, k);
      nappe(T, [rang(E, h + 0.045, plat(k), DALLE), rang(0, h + 0.06, plat(k), DALLE)], MD, k);
    } else if (tete === 'tuile') {
      const E = (ep / 2 + 0.07) * k,
        MT = [225, 0, 0, GRAIN.tuile];
      nappe(T, [rang(E, h - 0.02, n, nuance(TUILE, 0.8)), rang(E, h + 0.015, n, TUILE)], MT, k);
      nappe(T, [rang(e, h - 0.02, dessous(k), nuance(TUILE, 0.5)), rang(E, h - 0.02, dessous(k), nuance(TUILE, 0.5))], MT, k);
      nappe(T, [rang(E, h + 0.015, [nx * k * 0.45, ny * k * 0.45, 0.89], TUILE), rang(0, h + 0.13, [nx * k * 0.45, ny * k * 0.45, 0.89], TUILE)], MT, k);
    }
  }
  for (const [bout, libre, k] of [
    [0, s.libre0 || s.coin0 || s.ferme0, -1], // un angle aussi se ferme : les deux murs n'ont pas toujours la même hauteur
    [1, s.libre1 || s.coin1 || s.ferme1, 1],
  ])
    if (libre) {
      const n = [s.ux * k, s.uy * k, 0],
        a = [P(bout, -ep / 2, -s.fond), P(bout, ep / 2, -s.fond), P(bout, ep / 2, h), P(bout, -ep / 2, h)].map((p, i) => sommetAxe(T, p, n, i < 2 ? pied : col, M, (i % 3 ? -1 : 1) * k * (ep / 2), true));
      k > 0 ? (T.face(a[0], a[1], a[2]), T.face(a[0], a[2], a[3])) : (T.face(a[1], a[0], a[3]), T.face(a[1], a[3], a[2]));
      if (tete === 'dalle') {
        const E = ep / 2 + 0.04,
          b = [P(bout, -E, h - 0.005), P(bout, E, h - 0.005), P(bout, E, h + 0.045), P(bout, -E, h + 0.045)].map((p, i) => sommetAxe(T, p, n, DALLE, M, (i % 3 ? -1 : 1) * k * E, true));
        k > 0 ? (T.face(b[0], b[1], b[2]), T.face(b[0], b[2], b[3])) : (T.face(b[1], b[0], b[3]), T.face(b[1], b[3], b[2]));
      }
    }
}

/** Muret de pierre sèche : faces légèrement bombées, crête irrégulière. Dans un angle, il croise l'autre mur de la moitié de son épaisseur : sans cela, le coin restait ouvert. */
function murPierre(T, s, h, ep, col) {
  const n = Math.max(1, Math.round(s.L / 1.4)),
    nx = -s.uy,
    ny = s.ux,
    M = [240, 0, 0, GRAIN.moellon],
    PROFIL = [
      [0.5, -0.3, 0, 0.62],
      [0.52, 0.3, 0.05, 0.95],
      [0.44, 0.93, 0.2, 1],
      [0.2, 1.02, 0.9, 0.96],
      [-0.2, 1.02, 0.9, 0.96],
      [-0.44, 0.93, 0.2, 1],
      [-0.52, 0.3, 0.05, 0.95],
      [-0.5, -0.3, 0, 0.62],
    ],
    m = PROFIL.length,
    K = [],
    ecart = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n,
      d = i === 0 && s.coin0 ? -ep / 2 : i === n && s.coin1 ? ep / 2 : 0,
      x = s.x0 + (s.x1 - s.x0) * t + s.ux * d,
      y = s.y0 + (s.y1 - s.y0) * t + s.uy * d,
      z = s.z0 + (s.z1 - s.z0) * t,
      H = h + s.g0 + (s.g1 - s.g0) * t;
    PROFIL.forEach(([a, b, nz, f], j) => {
      const w = hasard(Math.round((x + j) * 4), Math.round((y - j) * 4)) - 0.5,
        e = a * ep * (1 + w * 0.14),
        q = Math.sqrt(1 - nz * nz) * Math.sign(a);
      K.push(sommetAxe(T, [x + nx * e, y + ny * e, z + (b < 0 ? -s.fond : b * H + (b > 0.9 ? w * 0.13 : 0))], [nx * q, ny * q, nz], nuance(col, f * (0.94 + w * 0.14)), M, Math.abs(e)));
      ecart.push(e);
    });
  }
  for (let i = 0; i < n; i++)
    for (let j = 0; j < m - 1; j++) {
      const a = K[i * m + j],
        b = K[i * m + j + 1],
        c = K[(i + 1) * m + j],
        d = K[(i + 1) * m + j + 1];
      T.face(a, b, c);
      T.face(c, b, d);
    }
  for (const [o, libre, k] of [
    [0, s.libre0 || s.coin0 || s.ferme0, 1],
    [n * m, s.libre1 || s.coin1 || s.ferme1, -1],
  ])
    if (libre) {
      // bout du mur : sommets repris avec leur propre normale, sinon les pierres s'étirent
      const B = PROFIL.map((_, j) => {
        const p = K[o + j] * 3,
          P = T.pos.a;
        return sommetAxe(T, [P[p], -P[p + 2], P[p + 1]], [-s.ux * k, -s.uy * k, 0], nuance(col, PROFIL[j][3]), M, k * ecart[o + j], true);
      });
      for (let j = 1; j < m - 1; j++) k > 0 ? T.face(B[0], B[j + 1], B[j]) : T.face(B[0], B[j], B[j + 1]);
    }
}

/** Bande ajourée (grille, grillage, lames) de la hauteur `bas` jusqu'à h. auSol : elle descend jusqu'au relief, même quand le trottoir passe plus haut. */
function bande(T, s, bas, h, nom, auSol = false) {
  const [v0, v1] = BANDES[nom],
    u = Math.max(0.25, Math.round((s.L / PAS[nom]) * 4) / 4);
  T.quad([s.x0, s.y0, (auSol ? s.r0 : s.z0) + bas], [s.x1, s.y1, (auSol ? s.r1 : s.z1) + bas], [s.x1, s.y1, s.z1 + h], [s.x0, s.y0, s.z0 + h], [-s.uy, s.ux, 0], [0, 1 - v1, u, 1 - v0]);
}
/** Poteaux du grillage, tous les 2,5 m, à trois faces. */
function piquets(T, s, h) {
  const n = Math.max(1, Math.round(s.L / 2.5)),
    C = [82, 98, 92],
    M = [120, 60, 0, 0],
    e = 0.028;
  for (let i = s.libre0 ? 0 : 1; i <= n; i++) {
    const t = i / n,
      x = s.x0 + (s.x1 - s.x0) * t,
      y = s.y0 + (s.y1 - s.y0) * t,
      z = s.z0 + (s.z1 - s.z0) * t,
      K = [];
    for (let k = 0; k < 3; k++) {
      const a = (k * 2 * Math.PI) / 3,
        c = Math.cos(a),
        q = Math.sin(a);
      for (const w of [0.2 - s.fond, h + 0.05]) K.push(T.sommet([x + c * e, y + q * e, z + w], [c, q, 0], C, M));
    }
    for (let k = 0; k < 3; k++) {
      const a = k * 2,
        b = ((k + 1) % 3) * 2;
      T.face(K[a], K[b], K[b + 1]);
      T.face(K[a], K[b + 1], K[a + 1]);
    }
  }
}

/** Clôture de pré : poteaux de bois ronds tous les 2,5 m et lisses horizontales. De loin, les lisses seules. */
function lisses(T, s, h, col, pres) {
  const nx = -s.uy,
    ny = s.ux,
    M = [235, 0, 0, GRAIN.bois],
    e = 0.035,
    rang = (k, z, n, c) => ({ a: [s.x0 + nx * k, s.y0 + ny * k, s.z0 + z], b: [s.x1 + nx * k, s.y1 + ny * k, s.z1 + z], n, c });
  for (const z of pres ? [0.36, 0.66, 0.94] : [0.45, 0.92]) {
    const b = h * z - 0.055,
      t = h * z + 0.055;
    for (const k of [1, -1]) nappe(T, [rang(e * k, b, [nx * k, ny * k, 0], nuance(col, 0.86)), rang(e * k, t, [nx * k, ny * k, 0], col)], M, k);
    if (pres) nappe(T, [rang(e, t, [0, 0, 1], col), rang(-e, t, [0, 0, 1], col)], M, 1);
  }
  if (!pres) return;
  const n = Math.max(1, Math.round(s.L / 2.5)),
    q = 0.065,
    m = 6;
  for (let i = s.libre0 ? 0 : 1; i <= n; i++) {
    const t = i / n,
      x = s.x0 + (s.x1 - s.x0) * t,
      y = s.y0 + (s.y1 - s.y0) * t,
      z = s.z0 + (s.z1 - s.z0) * t,
      K = [];
    for (let k = 0; k < m; k++) {
      const a = (k * 2 * Math.PI) / m,
        c = Math.cos(a),
        d = Math.sin(a);
      for (const w of [0.1 - s.fond, h + 0.06]) K.push(T.sommet([x + c * q, y + d * q, z + w], [c, d, 0], nuance(col, 0.92), M));
    }
    const H = T.sommet([x, y, z + h + 0.09], [0, 0, 1], col, M);
    for (let k = 0; k < m; k++) {
      const a = k * 2,
        b = ((k + 1) % m) * 2;
      T.face(K[a], K[b], K[b + 1]);
      T.face(K[a], K[b + 1], K[a + 1]);
      T.face(K[a + 1], K[b + 1], H);
    }
  }
}

/** Section d'une haie taillée, en largeurs et en hauteurs : flancs droits, épaules rondes ; puis allégée pour le lointain. */
const PROFIL = [
    [-0.4, 0],
    [-0.5, 0.26],
    [-0.5, 0.6],
    [-0.42, 0.85],
    [-0.18, 0.99],
    [0.18, 0.99],
    [0.42, 0.85],
    [0.5, 0.6],
    [0.5, 0.26],
    [0.4, 0],
  ],
  PROFIL_LOIN = [
    [-0.42, 0],
    [-0.5, 0.55],
    [-0.28, 0.97],
    [0.28, 0.97],
    [0.5, 0.55],
    [0.42, 0],
  ];
/** Altitudes du bas d'une haie : le relief si elle pousse en pleine terre, le dessus du muret (`bas` au-dessus du pied) sinon. */
const racines = (s, bas) => (bas ? [s.z0 + bas, s.z1 + bas] : [s.r0, s.r1]);
/** Coeur d'une haie : flancs bosselés, dessus inégal, creux d'ombre et pousses claires, refermé en pointe aux bouts libres ; une section tous les `pas` mètres. */
function haie(T, s, bas, h, large, col, profil, pas) {
  const [p0, p1] = racines(s, bas);
  const n = Math.max(1, Math.round(s.L / pas)),
    m = profil.length,
    M = [245, 0, 0, GRAIN.feuilles],
    nx = -s.uy,
    ny = s.ux,
    K = [],
    rangs = [];
  if (s.libre0) rangs.push([-0.12 / s.L, 0.55]);
  for (let i = 0; i <= n; i++) rangs.push([i / n, 1]);
  if (s.libre1) rangs.push([1 + 0.12 / s.L, 0.55]);
  for (const [t_, k] of rangs) {
    const x = s.x0 + (s.x1 - s.x0) * t_,
      y = s.y0 + (s.y1 - s.y0) * t_,
      z = p0 + (p1 - p0) * t_,
      haut = s.z0 + (s.z1 - s.z0) * t_ + h - z,
      buisson = hasard(Math.round(x * 2), Math.round(y * 2)) - 0.5; // chaque plant a sa hauteur et son vert
    profil.forEach(([a, b], j) => {
      const w = hasard(Math.round(x * 5) + j, Math.round(y * 5) - j) - 0.5,
        e = a * large * k * (1 + w * 0.4 + buisson * 0.22),
        H = haut * b * (0.55 + 0.45 * k) * (1 + w * 0.09 + buisson * 0.16) - (b ? 0 : 0.1),
        l = Math.hypot(a * 1.6, Math.max(0, b - 0.35)) || 1,
        g = 0.54 + 0.36 * b + 0.45 * w + 0.2 * buisson,
        c = [Math.min(255, col[0] * g * (1 + 0.3 * buisson)), Math.min(255, col[1] * g), Math.min(255, col[2] * g * (1 - 0.2 * buisson))];
      K.push(sommetAxe(T, [x + nx * e, y + ny * e, z + H], [(nx * a * 1.6) / l, (ny * a * 1.6) / l, Math.max(0.05, b - 0.35) / l], c, M, Math.abs(e)));
    });
  }
  const R = rangs.length;
  for (let i = 0; i < R - 1; i++)
    for (let j = 0; j < m - 1; j++) {
      const a = K[i * m + j],
        b = K[(i + 1) * m + j];
      T.face(a, b, a + 1);
      T.face(b, b + 1, a + 1);
    }
  for (let j = 1; j < m - 1; j++) {
    if (s.libre0) T.face(K[0], K[j], K[j + 1]);
    if (s.libre1) T.face(K[(R - 1) * m], K[(R - 1) * m + j + 1], K[(R - 1) * m + j]);
  }
}
/** Feuilles qui dépassent tout autour de la haie, objets du lot commun visibles de près seulement : plus loin, clairsemées, elles feraient des taches. */
function feuillage(t, s, bas, h, large, col, lots) {
  const q = Math.max(1, Math.round(s.L / 1.1)), // des feuilles plus serrées que le modèle (1,5 m), donc plus petites
    cap = Math.atan2(s.uy, s.ux),
    [p0, p1] = racines(s, bas);
  for (let i = 0; i < q; i++) {
    const u = (i + 0.5) / q,
      x = s.x0 + (s.x1 - s.x0) * u,
      y = s.y0 + (s.y1 - s.y0) * u,
      z = p0 + (p1 - p0) * u;
    lots.pose(t, 'feuilles_haie', t.x0 + x, t.y0 + y, z, cap + (hasard(x, y) > 0.5 ? Math.PI : 0), { e: [s.L / q / 1.5, (s.z0 + (s.z1 - s.z0) * u + h - z) / 1.6, large / 0.85], teinte: col, loin: 0.16 });
  }
}
