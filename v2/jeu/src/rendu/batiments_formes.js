// Domaine Bâtiments : petites formes fabriquées par le code (baies, volets, objets de façade, tuiles). Aucun fichier à charger.
// Repère d'une forme : x le long du mur (centre de la travée), y vers le haut (plancher de l'étage), z vers l'extérieur (0 = nu du mur), en mètres.
// Les cotes des baies sont celles des dessins de v2/jeu/outils/textures_batiments.py : la face de chaque pièce reprend l'image de la travée.

// pièces : ce que le shader (batiments_fs.glsl, PRES_BATI) peint sur chaque surface
export const P = { MUR: 0, FACE: 1, BOIS: 2, PIERRE: 3, UNI: 4, FER: 5, TUILE: 6, FEUILLE: 7, LAMPE: 8, NOIR: 9, BOUT: 10 };

/** Accumulateur de sommets indexés. Un sommet : position, normale, repère de façade (x, y, z), pièce, couleur, ombre propre. */
export class Forme {
  /** simple : version pour plus de vingt mètres, sans chanfreins ni dessous. */
  constructor(simple = false) {
    this.simple = simple;
    this.p = [];
    this.n = [];
    this.f = [];
    this.s = [];
    this.c = [];
    this.i = [];
  }
  get nb() {
    return this.s.length;
  }
  /** Quadrilatère a, b, c, d (sens direct vu de dehors). n : normale ou liste de quatre ; ao : ombre propre, nombre ou liste de quatre. */
  quad(a, b, c, d, piece, { n, ao = 1, col = null } = {}) {
    const k = this.nb,
      N = n || normale(a, b, c),
      P4 = [a, b, c, d];
    for (let j = 0; j < 4; j++) this.sommet(P4[j], Array.isArray(N[0]) ? N[j] : N, piece, Array.isArray(ao) ? ao[j] : ao, col);
    this.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  sommet(p, n, piece, ao, col) {
    this.p.push(...p);
    this.n.push(...n);
    this.f.push(...p);
    this.s.push(piece);
    this.c.push(col ? col[0] : -1, col ? col[1] : 0, col ? col[2] : 0, ao);
  }
  /** Boîte aux arêtes de devant adoucies. faces : lettres parmi a (avant), r (arrière), g, d, h, b. e : largeur du chanfrein. devant : pièce de la face avant. */
  boite(x0, y0, z0, x1, y1, z1, piece, { faces = 'agdhb', e = 0, devant = piece, col = null, ao = 1 } = {}) {
    if (this.simple) { e = 0; faces = faces.replace(z1 - z0 > 0.3 ? 'r' : /[rb]/g, ''); }
    const X0 = x0 + e, X1 = x1 - e, Y0 = y0 + e, Y1 = y1 - e, zc = z1 - e, o = { col, ao };
    if (faces.includes('a')) this.quad([X0, Y0, z1], [X1, Y0, z1], [X1, Y1, z1], [X0, Y1, z1], devant, o);
    if (e) {
      const A = [0, 0, 1], bis = (a, b, c, d, n) => this.quad(a, b, c, d, piece, { n: [n, n, A, A], col, ao });
      if (faces.includes('g')) bis([x0, y1, zc], [x0, y0, zc], [X0, Y0, z1], [X0, Y1, z1], [-1, 0, 0]);
      if (faces.includes('d')) bis([x1, y0, zc], [x1, y1, zc], [X1, Y1, z1], [X1, Y0, z1], [1, 0, 0]);
      if (faces.includes('h')) bis([x1, y1, zc], [x0, y1, zc], [X0, Y1, z1], [X1, Y1, z1], [0, 1, 0]);
      if (faces.includes('b')) bis([x0, y0, zc], [x1, y0, zc], [X1, Y0, z1], [X0, Y0, z1], [0, -1, 0]);
    }
    if (faces.includes('g')) this.quad([x0, y0, z0], [x0, y0, zc], [x0, y1, zc], [x0, y1, z0], piece, o);
    if (faces.includes('d')) this.quad([x1, y0, zc], [x1, y0, z0], [x1, y1, z0], [x1, y1, zc], piece, o);
    if (faces.includes('h')) this.quad([x0, y1, zc], [x1, y1, zc], [x1, y1, z0], [x0, y1, z0], piece, o);
    if (faces.includes('b')) this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, zc], [x0, y0, zc], piece, { col, ao: ao * 0.7 });
    if (faces.includes('r')) this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], piece, o);
  }
  /** Tube entre deux points ; r1 : rayon à l'arrivée ; bouts : ferme les deux bouts. */
  tube(a, b, r0, piece, { r1 = r0, cotes = 6, col = null, bouts = false, ao = 1 } = {}) {
    const d = norme(moins(b, a)), u = norme(Math.abs(d[1]) < 0.9 ? croix(d, [0, 1, 0]) : croix(d, [1, 0, 0])), v = croix(d, u), k = this.nb;
    for (let j = 0; j <= cotes; j++) {
      const t = (j / cotes) * 2 * Math.PI, n = [0, 1, 2].map(i => u[i] * Math.cos(t) + v[i] * Math.sin(t));
      this.sommet([0, 1, 2].map(i => a[i] + n[i] * r0), n, piece, ao, col);
      this.sommet([0, 1, 2].map(i => b[i] + n[i] * r1), n, piece, ao, col);
      if (j < cotes) this.i.push(k + 2 * j, k + 2 * j + 2, k + 2 * j + 1, k + 2 * j + 2, k + 2 * j + 3, k + 2 * j + 1);
    }
    if (bouts) for (const [c, r, s] of [[a, r0, -1], [b, r1, 1]]) this.disque(c, [0, 1, 2].map(i => d[i] * s), r, piece, { col, cotes, ao });
  }
  disque(c, n, r, piece, { col = null, cotes = 8, ao = 1 } = {}) {
    const u = norme(Math.abs(n[1]) < 0.9 ? croix([0, 1, 0], n) : [1, 0, 0]), v = croix(n, u), k = this.nb;
    this.sommet(c, n, piece, ao, col);
    for (let j = 0; j <= cotes; j++) {
      const t = (j / cotes) * 2 * Math.PI;
      this.sommet([0, 1, 2].map(i => c[i] + (u[i] * Math.cos(t) + v[i] * Math.sin(t)) * r), n, piece, ao, col);
      if (j) this.i.push(k, k + j, k + j + 1);
    }
  }
  /** Touffe de feuilles ou de fleurs : petites facettes inclinées réparties dans un ellipsoïde, normales tournées vers dehors. */
  touffe(c, r, nb, taille, couleurs, h, { bas = 0.35 } = {}) {
    if (this.simple) { nb = Math.round(nb * 0.3); taille *= 1.75; }
    for (let k = 0; k < nb; k++) {
      const a = h() * 6.283, z = h() * (1 + bas) - bas, q = Math.sqrt(Math.max(0, 1 - z * z)), l = 0.55 + 0.45 * Math.sqrt(h()), n = [Math.cos(a) * q, z, Math.sin(a) * q];
      const o = [0, 1, 2].map(i => c[i] + n[i] * r[i] * l), g = norme([n[0] + h() - 0.5, n[1] + 0.35 + h() * 0.4, n[2] + h() - 0.5]), u = norme(croix(g, [h() - 0.5, h() - 0.5, h() - 0.5])), v = croix(g, u), t = taille * (0.7 + 0.6 * h());
      const s = (i, j) => [0, 1, 2].map(m => o[m] + u[m] * i * t + v[m] * j * t);
      this.quad(s(-0.5, -0.5), s(0.5, -0.5), s(0.5, 0.5), s(-0.5, 0.5), P.FEUILLE, { n, ao: 0.45 + 0.55 * l * (0.5 + 0.5 * z), col: couleurs[(h() * couleurs.length) | 0] });
    }
  }
}
const moins = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], croix = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norme = v => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const normale = (a, b, c) => norme(croix(moins(b, a), moins(c, a)));

/** Suite de nombres 0..1 qui ne dépend que de la graine. */
export function hasard(g) {
  return () => {
    g = (g + 0x6d2b79f5) | 0;
    let t = Math.imul(g ^ (g >>> 15), 1 | g);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ── baies : [demi-largeur, bas, haut des côtés, flèche de l'arc, retrait] par image de travée ; sert aussi au shader pour percer le mur ──
const V = [0.55, 0.92, 2.3, 0, 0.16], PF = [0.56, 0.06, 2.32, 0, 0.18], R = [0.66, 0.95, 2.28, 0, 0.15], RIEN = [0, 0, 0, 0, 0];
export const BAIES = [RIEN, V, V, V, V, PF, PF, R, R, R, [1.2, 0.04, 2.26, 0, 0.15], [1.2, 0.04, 2.26, 0, 0.15], [0.3, 1.45, 2.2, 0, 0.17], [0.625, 0, 2.1, 0.45, 0.22], [0.52, 0, 2.15, 0, 0.2],
  [0.52, 0, 2.2, 0, 0.12], [0.52, 0, 2.2, 0, 0.12], [1.22, 0, 2.12, 0, 0.15], [1.22, 0, 2.12, 0, 0.15], [1.15, 0, 1.75, 0.9, 0.26], [1.44, 0, 2.3, 0, 0.06], [1.44, 0, 2.3, 0, 0.06], [1.44, 0, 2.3, 0, 0.05],
  [0.82, 0.95, 2.32, 0, 0.15], [0.82, 0.95, 2.32, 0, 0.15], [1.38, 0.05, 2.62, 0, 0.75], [1.38, 0.05, 2.62, 0, 0.75], [1.05, 0, 2.4, 0, 0.3], [1.3, 0.92, 2.55, 0, 0.14], [0.55, 0.35, 1.95, 0.62, 0.4],
  [1.24, 0, 1.6, 1.16, 0.5], [1.28, 0, 2.5, 0, 0.2], [0.42, 1.02, 2.05, 0, 0.24], [0.42, 1.02, 2.05, 0, 0.12], [1.4, 0, 2.62, 0, 0.12], RIEN, [0.2, 0.88, 2.12, 0, 0.3], RIEN, RIEN, RIEN];
const VOLETS = { 1: ['ouvert', 'ouvert'], 2: ['ouvert', 'ouvert'], 3: ['ferme', 'ferme'], 4: ['ferme', 'ouvert'], 5: ['ouvert', 'ouvert'], 6: ['ferme', 'ferme'], 32: ['ouvert', 'ouvert'], 33: ['ferme', 'ferme'] };
const MARGE = 0.012; // la baie modelée est un peu plus grande que le trou du mur : jamais de jour entre les deux

/** Contour de la baie, du bas gauche au bas droit en passant par le haut. */
function contour([l, y0, y1, fleche], plus) {
  const L = l + plus, res = [[-L, y0 - plus]];
  if (!fleche) return [...res, [-L, y1 + plus], [L, y1 + plus], [L, y0 - plus]];
  for (let k = 0; k <= 10; k++) { const t = Math.PI * (1 - k / 10); res.push([Math.cos(t) * L, y1 + Math.sin(t) * (fleche + plus)]); }
  return [...res, [L, y0 - plus]];
}

/** Tableau : les côtés de la baie, du nu du mur au retrait, assombris vers le fond. */
function tableau(F, baie, prof) {
  const C = contour(baie, MARGE), arc = baie[3] > 0;
  for (let k = 0; k + 1 < C.length; k++) {
    const [a, b] = [C[k], C[k + 1]], n = c => (arc && k && k < C.length - 2 ? norme([-c[0], -(c[1] - baie[2]) * 0.9, 0]) : null), na = n(a);
    F.quad([a[0], a[1], 0], [a[0], a[1], -prof], [b[0], b[1], -prof], [b[0], b[1], 0], P.MUR, { n: na ? [na, na, n(b), n(b)] : undefined, ao: [0.95, 0.5, 0.5, 0.95] });
  }
  const [l, y0] = baie;
  F.quad([-l - MARGE, y0 - MARGE, 0], [l + MARGE, y0 - MARGE, 0], [l + MARGE, y0 - MARGE, -prof], [-l - MARGE, y0 - MARGE, -prof], P.PIERRE, { ao: [0.95, 0.95, 0.55, 0.55] });
}

/** Encadrement clair en saillie de 3 cm autour de la baie. */
function encadrement(F, baie, larg) {
  const A = contour(baie, 0), B = contour(baie, larg), h = 0.03;
  A[0][1] = B[0][1] = A[A.length - 1][1] = B[B.length - 1][1] = baie[1];
  for (let k = 0; k + 1 < A.length; k++) {
    const [a, b, c, d] = [A[k], A[k + 1], B[k + 1], B[k]];
    F.quad([a[0], a[1], h], [b[0], b[1], h], [c[0], c[1], h], [d[0], d[1], h], P.PIERRE);
    F.quad([d[0], d[1], h], [c[0], c[1], h], [c[0], c[1], 0], [d[0], d[1], 0], P.PIERRE, { ao: [1, 1, 0.6, 0.6] });
    F.quad([b[0], b[1], h], [a[0], a[1], h], [a[0], a[1], -0.03], [b[0], b[1], -0.03], P.PIERRE, { ao: 0.85 });
  }
}

/** Fond de la baie : l'image de la travée (menuiserie, vitres), au retrait voulu. */
const fond = (F, [l, y0, y1, fleche], prof, e = 0.03) => F.quad([-l - e, y0 - e, -prof], [l + e, y0 - e, -prof], [l + e, y1 + fleche + e, -prof], [-l - e, y1 + fleche + e, -prof], P.FACE, { ao: 0.92 });

/** Dormant : cadre de bois ou d'aluminium de 5 cm, en relief sur la vitre. meneaux : abscisses des montants du milieu. */
function dormant(F, [l, y0, y1], prof, meneaux = [0], ep = 0.055, traverse = 0) {
  const z = -prof + 0.035, o = { faces: 'agdhb', devant: P.FACE };
  F.boite(-l, y0, -prof, -l + ep, y1, z, P.BOIS, { ...o, faces: 'ad' });
  F.boite(l - ep, y0, -prof, l, y1, z, P.BOIS, { ...o, faces: 'ag' });
  F.boite(-l + ep, y0, -prof, l - ep, y0 + ep, z, P.BOIS, { ...o, faces: 'ah' });
  F.boite(-l + ep, y1 - ep, -prof, l - ep, y1, z, P.BOIS, { ...o, faces: 'ab' });
  for (const x of meneaux) F.boite(x - ep * 0.6, y0 + ep, -prof, x + ep * 0.6, y1 - ep, z + 0.01, P.BOIS, { ...o, faces: 'agd' });
  if (traverse) F.boite(-l + ep, traverse - 0.02, -prof, l - ep, traverse + 0.02, z, P.BOIS, { ...o, faces: 'ahb' });
}

/** Volet battant : panneau épais, arêtes adoucies (les pentures sont dans le dessin). */
const volet = (F, x0, x1, y0, y1, z0, z1) => F.boite(x0, y0, z0, x1, y1, z1, P.BOIS, { devant: P.FACE, e: 0.008 });
function volets(F, baie, [g, d]) {
  const [l, y0, y1] = baie, L = l - 0.005;
  for (const [cote, etat] of [[-1, g], [1, d]]) {
    if (etat === 'ouvert') cote < 0 ? volet(F, -2 * l - 0.02, -l - 0.02, y0 - 0.02, y1 + 0.02, 0.012, 0.055) : volet(F, l + 0.02, 2 * l + 0.02, y0 - 0.02, y1 + 0.02, 0.012, 0.055);
    else cote < 0 ? volet(F, -L, -0.004, y0 + 0.005, y1 - 0.005, -0.09, -0.05) : volet(F, 0.004, L, y0 + 0.005, y1 - 0.005, -0.09, -0.05);
  }
}
const appui = (F, l, y, saillie = 0.065) => F.boite(-l - 0.07, y - 0.07, 0, l + 0.07, y, saillie, P.PIERRE, { e: 0.012 });
/** Garde-corps : lisse haute et basse en vraie épaisseur ; les barreaux sont peints par le shader dans le même plan (gardeB). */
function garde(F) {
  for (const y of [0.115, 1.015]) F.boite(-0.67, y - 0.014, 0.085, 0.67, y + 0.014, 0.115, P.FER, { faces: 'arhb' });
  for (const s of [-1, 1]) for (const y of [0.115, 1.015]) F.boite(s * 0.66 - 0.012, y - 0.012, 0, s * 0.66 + 0.012, y + 0.012, 0.1, P.FER, { faces: 'gdhb' });
}

/** Devanture de magasin : soubassement, montants et bandeau en saillie, vitre en retrait. */
function vitrine(F, k, cadre) {
  const y0 = k === 2 ? 0.12 : 0.42, y1 = 2.26, z = 0.05, m = k === 0 ? [0] : k === 1 ? [-0.49, 0.49] : [-0.46, 0.46], o = { devant: P.FACE, e: 0.01 };
  F.quad([-1.46, 0, -0.12], [1.46, 0, -0.12], [1.46, 2.32, -0.12], [-1.46, 2.32, -0.12], P.FACE, { ao: 0.85 });
  if (k === 1) { F.boite(-1.46, 0, -0.12, -0.52, y0, z, P.BOIS, o); F.boite(0.52, 0, -0.12, 1.46, y0, z, P.BOIS, o); } else F.boite(-1.46, 0, -0.12, 1.46, y0, z, P.BOIS, o);
  for (const x of [-1.41, 1.41]) F.boite(x - 0.05, y0, -0.12, x + 0.05, y1, z, P.BOIS, o);
  for (const x of m) F.boite(x - 0.03, k === 1 ? 0 : y0, -0.12, x + 0.03, y1, z - 0.02, P.BOIS, { ...o, faces: 'agd' });
  F.boite(-1.5, y1, -0.12, 1.5, 2.84, 0.07, P.BOIS, o);
  F.boite(-1.5, 2.82, 0, 1.5, 2.88, 0.15, P.BOIS, { e: 0.015 });
}

/** Forme complète d'une travée d'après le numéro de son image. cadre : encadrement clair ; fer : garde-corps ; simple : version vue de plus loin. */
export function travee(image, cadre, fer, simple = false) {
  const F = new Forme(simple), b = BAIES[image];
  if (!b[0]) return F;
  if (image >= 20 && image <= 22) { vitrine(F, image - 20); return F; }
  const [l, y0, y1, , prof] = b, vitree = image <= 12 || (image >= 23 && image <= 24) || image === 28 || image === 32;
  const larg = image <= 6 ? 0.16 : image === 13 || image === 14 || image === 29 ? 0.2 : image === 19 ? 0.24 : image === 30 ? 0.16 : image >= 31 ? 0 : 0.12;
  tableau(F, b, prof);
  if (image === 30) { portail(F, b); return F; }
  fond(F, b, prof);
  if (cadre && larg) encadrement(F, b, larg);
  if (!simple && vitree && image !== 3 && image !== 6 && image !== 9) dormant(F, b, prof, image === 12 ? [] : image === 28 ? [-0.65, 0, 0.65] : [0], 0.05, image === 28 ? 1.98 : 0);
  if (VOLETS[image]) volets(F, b, VOLETS[image]);
  if ([1, 2, 3, 4, 7, 8, 9, 23, 24, 28, 32, 33].includes(image)) appui(F, l, y0);
  if (image === 12) { appui(F, l, y0, 0.05); for (const x of [-0.15, 0, 0.15]) F.boite(x - 0.011, y0, -0.05, x + 0.011, y1, -0.028, P.FER, { faces: 'agd' }); }
  if ((image >= 7 && image <= 11) || image === 23 || image === 24) F.boite(-l, y1 - 0.17, -prof, l, y1, -0.05, P.BOIS, { faces: 'ab', devant: P.FACE });
  const baisse = { 8: 0.45, 9: 1, 11: 0.5, 23: 0.17, 24: 0.55 }[image];
  if (baisse) F.boite(-l + 0.03, y1 - (y1 - y0) * baisse, -prof, l - 0.03, y1 - 0.1, -0.09, P.BOIS, { faces: 'ab', devant: P.FACE });
  if (image === 15 || image === 16) { F.boite(-0.95, 2.38, 0, 0.95, 2.48, 0.42, P.PIERRE, { e: 0.015 }); F.boite(-0.42, 0.95, -prof, -0.385, 1.2, -0.06, P.FER, { faces: 'agdhb' }); }
  if (image === 27) F.boite(-1.35, 2.5, 0, 1.35, 2.64, 0.75, P.PIERRE, { e: 0.015 });
  if (image === 31) F.boite(-1.5, 2.5, -0.05, 1.5, 2.74, 0.04, P.BOIS, { devant: P.FACE, e: 0.01 });
  if (image === 32 || image === 33) F.boite(-0.62, 2.05, -0.05, 0.62, 2.25, 0.035, P.BOIS, { devant: P.FACE, e: 0.01 });
  if (image === 34) for (const s of [-1, 1]) F.boite(s * 1.435 - 0.035, 0, 0, s * 1.435 + 0.035, 2.7, 0.06, P.FER, { faces: 'agdh', col: [0.6, 0.62, 0.64] });
  if (y0 < 0.02) F.boite(-l - 0.1, -0.03, 0, l + 0.1, 0.045, 0.07, P.PIERRE, { faces: 'agdh', e: 0.01 });
  if (image === 25 || image === 26) loggia(F, image === 26);
  if (fer) garde(F);
  return F;
}
function portail(F, b) { // l'image porte le dessin des voussures : un fond au retrait, un perron
  fond(F, b, b[4]);
  F.boite(-1.3, -0.03, 0, 1.3, 0.07, 0.12, P.PIERRE, { faces: 'agdh', e: 0.015 });
}
function loggia(F, plein) {
  F.boite(-1.5, 0, -0.1, 1.5, 0.16, 0.06, P.PIERRE, { faces: 'ahb', e: 0.012 });
  if (plein) { F.boite(-1.38, 0.16, -0.1, 1.38, 1.05, -0.02, P.BOIS, { faces: 'ah', devant: P.FACE }); F.boite(-1.38, 1.95, -0.05, 1.38, 2.62, -0.02, P.BOIS, { faces: 'ab', devant: P.FACE }); }
  F.boite(-1.4, 1.04, -0.1, 1.4, 1.1, 0.03, P.UNI, { col: [0.8, 0.8, 0.78], e: 0.01 });
  if (!plein) for (let x = -1.3; x < 1.35; x += 0.2) F.boite(x - 0.012, 0.16, -0.05, x + 0.012, 1.04, -0.025, P.UNI, { faces: 'agd', col: [0.8, 0.8, 0.78] });
}

// ── tuiles rondes : bout d'une tuile canal, posé sur l'égout, qui remonte la pente. x le long de l'égout, z vers la rue, y vers le haut ──
export function tuileCanal(pente, faite) {
  const F = new Forme(), R0 = faite ? 0.13 : 0.088, L = 0.4, N = 4, avance = faite ? 0 : 0.05, haut = faite ? -0.06 : 0.02, // la faîtière est à cheval sur l'arête : ses bords touchent les deux pans, sans jour dessous
    k0 = 2 * (N + 1);
  const angle = k => Math.PI * (1 - k / N), arc = (k, R, z) => [Math.cos(angle(k)) * R, haut - z * pente + Math.sin(angle(k)) * R * 0.92, z];
  for (let k = 0; k <= N; k++) {
    const n = norme([Math.cos(angle(k)), Math.sin(angle(k)), 0.1]);
    F.sommet(arc(k, R0, avance), n, P.TUILE, 1, null);
    F.sommet(arc(k, R0 * 0.86, -L), n, P.TUILE, 0.8, null);
    if (k < N) F.i.push(2 * k, 2 * k + 2, 2 * k + 1, 2 * k + 2, 2 * k + 3, 2 * k + 1);
  }
  if (faite) return F;
  // bout de la tuile : une demi-lune, dont le shader peint l'épaisseur de terre cuite et le creux sombre
  for (let k = 0; k <= N; k++) { F.sommet(arc(k, R0, avance), [0, 0, 1], P.BOUT, 1, null); const f = F.f.length - 3; F.f[f] = Math.cos(angle(k)); F.f[f + 1] = Math.sin(angle(k)); F.f[f + 2] = 0; if (k > 1) F.i.push(k0, k0 + k, k0 + k - 1); }
  return F;
}

// ── objets de façade, dans l'ordre de GENRES (v2/generateur/batiments_vie.py). t : taille en m ; d : nuance 0..255 ──
const ZINC = [0.56, 0.58, 0.58], BLANC = [0.86, 0.86, 0.83], CUIVRE = [0.46, 0.30, 0.22];
const choisit = (L, d) => L[d % L.length];
const FLEURS = [[[0.75, 0.08, 0.10], [0.80, 0.16, 0.14]], [[0.86, 0.36, 0.52], [0.90, 0.62, 0.70]], [[0.90, 0.88, 0.82], [0.80, 0.20, 0.28]], [[0.55, 0.25, 0.62], [0.86, 0.80, 0.86]]];
const VERTS = [[0.17, 0.30, 0.10], [0.24, 0.38, 0.14], [0.13, 0.24, 0.09], [0.30, 0.42, 0.18]];

const OBJETS = [
  function descente(F, t, d) {
    const c = d % 4 === 0 ? CUIVRE : d % 4 === 1 ? BLANC : ZINC, x = 0, z = 0.085;
    F.tube([x, 0.02, z], [x, t - 0.35, z], 0.045, P.UNI, { col: c, cotes: 7 });
    F.tube([x, t - 0.35, z], [x, t, z + 0.24], 0.045, P.UNI, { col: c, cotes: 7 });
    for (let y = 0.5; y < t - 0.4; y += 2) F.boite(-0.06, y, 0, 0.06, y + 0.035, 0.14, P.UNI, { col: c.map(v => v * 0.8), faces: 'agdhb' });
    if (d % 3) F.tube([x, 0, z], [x, 1.5, z], 0.055, P.UNI, { col: [0.33, 0.34, 0.35], cotes: 7 });              // dauphin de fonte au pied
  },
  function clim(F, t, d) {
    const c = choisit([BLANC, [0.80, 0.79, 0.75], [0.88, 0.88, 0.86]], d);
    F.boite(-0.4, 0, 0.05, 0.4, 0.55, 0.33, P.UNI, { col: c, e: 0.02 });
    F.disque([-0.1, 0.28, 0.333], [0, 0, 1], 0.215, P.NOIR, { cotes: 14 });
    for (let k = 0; k < 4; k++) F.disque([-0.1, 0.28, 0.335 + k * 0.0012], [0, 0, 1], 0.05 + 0.0, P.UNI, { col: [0.3, 0.31, 0.32], cotes: 6 });
    for (let k = 0; k < 5; k++) F.boite(-0.32, 0.1 + k * 0.09, 0.333, 0.12, 0.108 + k * 0.09, 0.341, P.UNI, { col: c, faces: 'ahb' });
    for (const x of [-0.3, 0.3]) F.boite(x - 0.02, -0.05, 0, x + 0.02, 0, 0.32, P.FER, { faces: 'agdb' });
    F.tube([0.42, 0.1, 0.1], [0.42, -0.9 - (d % 5) * 0.2, 0.04], 0.022, P.UNI, { col: BLANC, cotes: 5 });
  },
  function boite(F, t, d) {
    const c = choisit([[0.80, 0.80, 0.78], [0.16, 0.18, 0.20], [0.16, 0.28, 0.20], [0.55, 0.50, 0.42], [0.42, 0.10, 0.10], [0.20, 0.28, 0.40]], d);
    F.boite(-0.15, -0.16, 0, 0.15, 0.18, 0.13, P.UNI, { col: c, e: 0.012 });
    F.boite(-0.17, 0.17, 0, 0.17, 0.2, 0.16, P.UNI, { col: c.map(v => v * 0.85), e: 0.008 });
    F.boite(-0.1, 0.09, 0.13, 0.1, 0.115, 0.134, P.NOIR, { faces: 'a' });
    F.boite(-0.07, -0.04, 0.13, 0.07, 0.01, 0.134, P.UNI, { col: BLANC, faces: 'a' });
  },
  function jardiniere(F, t, d) {
    const h = hasard(d * 977 + 5), l = t / 2, c = choisit([[0.52, 0.27, 0.18], [0.60, 0.34, 0.23], BLANC, [0.24, 0.30, 0.24]], d >> 2), f = choisit(FLEURS, d);
    F.boite(-l, 0.005, -0.08, l, 0.16, 0.08, P.UNI, { col: c, e: 0.012, faces: 'agdhbr' });
    F.touffe([0, 0.2, 0.01], [l * 0.98, 0.15, 0.14], Math.round(46 * t), 0.085, VERTS, h);
    F.touffe([0, 0.21, 0.03], [l * 1.0, 0.17, 0.16], Math.round(30 * t), 0.055, f, h, { bas: 0.5 });
  },
  function linge(F, t, d) {
    const h = hasard(d * 31 + 7), l = t / 2, pal = [[0.86, 0.85, 0.80], [0.62, 0.72, 0.80], [0.80, 0.58, 0.52], [0.84, 0.76, 0.52], [0.45, 0.52, 0.60], [0.70, 0.74, 0.62]];
    F.tube([-l, 0, 0.32], [l, 0, 0.32], 0.006, P.UNI, { col: [0.5, 0.5, 0.48], cotes: 3 });
    for (const x of [-l, l]) F.tube([x, 0, 0], [x, 0, 0.36], 0.012, P.FER, { cotes: 4 });
    for (let x = -l + 0.06; x < l - 0.2; ) {
      const w = 0.22 + h() * 0.35, b = 0.35 + h() * 0.55, c = choisit(pal, (h() * 6) | 0), e = Math.min(w, l - x - 0.04), o = h() * 6;
      const p = (u, v) => [x + u * e, -v * b, 0.32 + Math.sin(u * 7 + o) * 0.03 * (0.4 + v) + v * 0.02];
      for (let i = 0; i < 3; i++) for (const s of [1, -1]) { const u0 = i / 3, u1 = (i + 1) / 3, q = [p(u0, 1), p(u1, 1), p(u1, 0), p(u0, 0)]; F.quad(...(s > 0 ? q : [q[1], q[0], q[3], q[2]]), P.UNI, { col: c, ao: s > 0 ? 1 : 0.8 }); }
      x += w + 0.05;
    }
  },
  function parabole(F, t, d, cap) {
    // toutes les paraboles visent le même satellite, au sud-sud-est, 38 degrés au-dessus de l'horizon
    const a = cap + 1.24, v = norme([Math.sin(a) * 0.79, 0.61, Math.max(0.25, Math.cos(a) * 0.79)]), u = norme(croix([0, 1, 0], v)), w = croix(v, u), c0 = [0, 0, 0.34], r = 0.38, N = 12, k0 = F.nb, c = d % 3 ? BLANC : [0.45, 0.46, 0.47];
    const p = (R, t2) => [0, 1, 2].map(i => c0[i] + (u[i] * Math.cos(t2) + w[i] * Math.sin(t2)) * R + v[i] * (R * R * 0.55));
    for (const s of [1, -1]) for (const [R0, R1] of [[0, 0.2], [0.2, r]]) for (let j = 0; j < N; j++) {
      const t0 = (j / N) * 6.2832, t1 = ((j + 1) / N) * 6.2832, n = (R, T) => norme([0, 1, 2].map(i => s * (v[i] - (u[i] * Math.cos(T) + w[i] * Math.sin(T)) * R * 1.1)));
      const q = [p(R0, t0), p(R1, t0), p(R1, t1), p(R0, t1)], m = [n(R0, t0), n(R1, t0), n(R1, t1), n(R0, t1)];
      if (s > 0) F.quad(...q, P.UNI, { n: m, col: c }); else F.quad(q[3], q[2], q[1], q[0], P.UNI, { n: [m[3], m[2], m[1], m[0]], col: c.map(x => x * 0.75) });
    }
    const lnb = [0, 1, 2].map(i => c0[i] + v[i] * 0.42 - w[i] * 0.05);
    F.tube(p(r, -1.57), lnb, 0.012, P.FER, { cotes: 4 });
    F.tube(lnb, [0, 1, 2].map(i => lnb[i] - v[i] * 0.09), 0.03, P.UNI, { col: BLANC, cotes: 6, bouts: true });
    F.tube([0, -0.1, 0], [0, -0.02, 0.33], 0.02, P.UNI, { col: ZINC, cotes: 5 });
  },
  function rateau(F, t) {
    const c = [0.55, 0.56, 0.57], o = { col: c, cotes: 4 };
    F.tube([0, -0.4, 0], [0, t, 0], 0.018, P.UNI, o);
    F.tube([0, t - 0.1, -0.35], [0, t - 0.05, 0.75], 0.011, P.UNI, o);
    for (let k = 0; k < 9; k++) F.tube([-0.2 + k * 0.012, t - 0.09 + k * 0.004, -0.3 + k * 0.125], [0.2 - k * 0.012, t - 0.09 + k * 0.004, -0.3 + k * 0.125], 0.006, P.UNI, { col: c, cotes: 3 });
  },
  function coffret(F, t, d) {
    const c = choisit([[0.80, 0.77, 0.70], [0.84, 0.82, 0.76], [0.70, 0.66, 0.58]], d);
    F.boite(-0.22, -0.3, 0, 0.22, 0.3, 0.035, P.UNI, { col: c, e: 0.008 });
    F.boite(-0.19, -0.27, 0.035, 0.19, 0.27, 0.042, P.UNI, { col: c.map(v => v * 0.94), faces: 'agdhb' });
    F.boite(0.13, -0.03, 0.042, 0.16, 0.03, 0.05, P.NOIR, { faces: 'a' });
  },
  function cable_mur(F, t, d) {
    for (let k = 0, n = Math.max(1, Math.round(t / 2.5)); k < n; k++) {
      const y = i => (i % 2 ? -0.03 : 0) - ((d >> i % 5) & 1) * 0.02, x0 = (k * t) / n, x1 = ((k + 1) * t) / n;
      F.tube([x0, y(k), 0], [x1, y(k + 1), 0], 0.012, P.UNI, { col: [0.09, 0.09, 0.1], cotes: 4 });
      if (d % 2) F.tube([x0, y(k) - 0.05, -0.01], [x1, y(k + 1) - 0.045, -0.01], 0.008, P.UNI, { col: [0.3, 0.29, 0.27], cotes: 3 });
    }
  },
  function cable_rue(F, t, d) {
    const dz = (d - 128) / 10, N = 8, p = u => [0, dz * u - 4 * u * (1 - u) * t * 0.035, t * u];
    for (let k = 0; k < N; k++) F.tube(p(k / N), p((k + 1) / N), 0.012, P.UNI, { col: [0.07, 0.07, 0.08], cotes: 3 });
  },
  function pot(F, t, d) {
    const h = hasard(d * 73 + 11), c = choisit([[0.55, 0.29, 0.19], [0.62, 0.36, 0.25], [0.36, 0.38, 0.36], [0.72, 0.68, 0.60]], d), H = 0.24 + t * 0.2, r = 0.11 + t * 0.1;
    F.tube([0, 0, 0], [0, H, 0], r * 0.72, P.UNI, { r1: r, cotes: 9, col: c });
    F.tube([0, H - 0.045, 0], [0, H, 0], r * 1.1, P.UNI, { cotes: 9, col: c });
    F.disque([0, H - 0.01, 0], [0, 1, 0], r * 1.08, P.UNI, { col: [0.16, 0.11, 0.08], cotes: 9 });
    F.touffe([0, H + t * 0.45, 0], [r * 1.5, t * 0.55, r * 1.5], 70, 0.1, VERTS, h, { bas: 0.8 });
    if (d % 3) F.touffe([0, H + t * 0.5, 0], [r * 1.6, t * 0.55, r * 1.6], 26, 0.06, choisit(FLEURS, d >> 2), h, { bas: 0.6 });
  },
  function applique(F) {
    F.boite(-0.05, -0.05, 0, 0.05, 0.12, 0.02, P.FER, { faces: 'agdhb' });
    F.tube([0, 0.08, 0.02], [0, 0.1, 0.17], 0.01, P.FER, { cotes: 4 });
    F.tube([0, -0.14, 0.17], [0, 0.04, 0.17], 0.045, P.LAMPE, { r1: 0.07, cotes: 6, col: [0.85, 0.8, 0.66] });
    F.tube([0, 0.04, 0.17], [0, 0.11, 0.17], 0.085, P.FER, { r1: 0.015, cotes: 6 });
  },
];

/** Forme d'un objet : genre, taille (m), nuance (0..255), cap du mur (radians). De loin, les plus petits disparaissent (boîte, coffret, câble de façade, applique). */
export function objet(genre, t, d, cap, simple = false) {
  const F = new Forme(simple);
  if (!simple || ![2, 7, 8, 11].includes(genre)) OBJETS[genre](F, t, d, cap);
  return F;
}
/** Formes gardées en mémoire : mêmes genre, taille et nuance, même forme (sauf la parabole, qui dépend du cap). */
export const cleObjet = (genre, t, d, cap) => genre * 1e7 + Math.round(t * 10) * 1e4 + (genre === 0 || genre === 1 ? d % 12 : genre === 6 || genre === 11 ? 0 : d % 48) * 100 + (genre === 5 ? Math.round((((cap % 6.2832) + 6.2832) % 6.2832) * 5) : 0);
