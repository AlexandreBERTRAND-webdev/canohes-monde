// Domaine Panneaux : signalisation routière du bloc (b.meta.panneaux, calculée par generateur/panneaux.py), plaques de rue, balises.
// Les dessins sont dans signes.js, la fabrication par tuiles dans tuiles.js.
import { chargeSignes, signes, plaqueRue } from './signes.js';
import { tuiles } from './tuiles.js';
import { forme, tube, tour, fil, boite, latte } from './formes.js';
import { surTrottoir } from '../vehicules/bas_cote.js';

const F = {};
/** Supports et balises, fabriqués une fois. */
function formes() {
  F.poteau = forme([[tube(0.034, 0.034, 1, 10)], [tube(0.036, 0.02, 0.012, 10), { y: 1 }]]); // hauteur 1, étiré à la pose
  F.mat = forme([[tube(0.07, 0.06, 1, 12)]]);
  F.potence = forme([
    [
      tour(
        [
          [0.24, 0],
          [0.24, 0.03],
          [0.15, 0.05],
          [0.14, 3],
          [0.11, 7.1],
          [0, 7.12],
        ],
        14,
      ),
    ],
    [
      fil(
        [
          [0, 6.2, 0],
          [0, 6.85, 0.5],
          [0, 7, 2],
          [0, 7, 7.4],
        ],
        0.085,
        14,
        8,
      ),
    ],
    [
      fil(
        [
          [0, 5.7, 0],
          [0, 5.95, 1.4],
          [0, 6, 7.3],
        ],
        0.06,
        10,
        6,
      ),
    ],
  ]);
  F.j1 = forme([
    [
      tour(
        [
          [0.07, 0],
          [0.07, 1.05],
          [0.062, 1.13],
          [0.03, 1.17],
          [0, 1.18],
        ],
        14,
      ),
      { col: 0xf2f2ee, r: 0.45 },
    ],
    [tube(0.073, 0.073, 0.2, 14), { y: 0.78, col: 0xc9d2d8, r: 0.25, lu: 0.25 }],
    [tube(0.075, 0.075, 0.02, 14), { y: 0.76, col: 0x3b3f43 }],
  ]);
  F.j6 = forme([
    [boite(0.05, 1.05, 0.11, 0.02), { y: 0.52, col: 0xf2f2ee, r: 0.5 }],
    [boite(0.054, 0.2, 0.114, 0.02), { y: 0.86, col: 0x17191b, r: 0.5 }],
    [latte(0.012, 0.13, 0.06), { x: 0.025, y: 0.86, col: 0xe9eef2, r: 0.2, lu: 0.3 }],
  ]);
  F.collier = forme([[tube(0.042, 0.042, 0.05, 10)]]);
  F.socle = forme([[boite(0.42, 0.5, 0.6, 0.04), { y: -0.12 }]]);
}

export async function init(J) {
  J.objets ||= {};
  J.objets.tuiles = tuiles(J);
  formes();
  await chargeSignes();
  const T = J.objets.tuiles;
  T.indexeur(b => {
    const P = b.meta.panneaux;
    if (!P) return;
    const pied = v => (v[2] = surTrottoir(J.monde, b.x0 + v[0], b.y0 + v[1], v[2])); // le poteau part du trottoir dessiné
    for (const v of P.s) pied(v), T.ranger(b, 'panneaux', v[0], v[1], v);
    for (const v of P.rues) v[5] || pied(v), T.ranger(b, 'rues', v[0], v[1], v); // v[5] : plaque fixée à un mur
    for (const cle of ['j1', 'j6'])
      if (P[cle]) {
        const a = b.tab(P[cle]);
        for (let i = 0; i < a.length; i += 4) T.ranger(b, cle, a[i], a[i + 1], [a[i], a[i + 1], surTrottoir(J.monde, b.x0 + a[i], b.y0 + a[i + 1], a[i + 2]), a[i + 3]]);
      }
  });
  T.batisseur(function* (t) {
    let n = 0;
    for (const v of t.elements('panneaux')) {
      support(t, v);
      if (++n % 12 === 0) yield;
    }
    for (const v of t.elements('rues')) rue(t, v);
    yield;
    for (const v of t.elements('j1')) t.meubles.ajoute(F.j1, v[0] - t.u0, v[1] - t.v0, v[2] - 0.05, v[3]);
    for (const v of t.elements('j6')) t.meubles.ajoute(F.j6, v[0] - t.u0, v[1] - t.v0, v[2] - 0.05, v[3]);
  });
}

/** Un support et ses plaques, posées de haut en bas. */
function support(t, [x, y, z, face, bas, gamme, codes, opt]) {
  const D = codes.flatMap(c => signes(c, gamme));
  if (!D.length) return;
  x -= t.u0;
  y -= t.v0;
  const code = codes[0][0],
    jeu = 0.035,
    pl = t.planche,
    acier = (f, dx, dz, h, o) => pl.acier(t.plaques, f, x + dx, y + dz, z, face, { e: [1, h, 1], ...o });
  if (code === 'DS' && opt) return potence(t, D, x, y, z, face, opt.l);
  if (code === 'PR') {
    t.plaque(D[0], x, y, z - 0.05, face, { ep: 0.26, dos: 'dessin' });
    return;
  }
  const H = D.reduce((s, d) => s + d.h + jeu, -jeu),
    l = Math.max(...D.map(d => d.l)),
    gros = l > 1.5 || H > 1.9;
  let h = bas + H;
  if (gros) for (const s of [-0.31, 0.31]) acier(F.mat, -Math.sin(face) * l * s, Math.cos(face) * l * s, h - 0.06);
  else acier(F.poteau, 0, 0, h - 0.04);
  for (const d of D) {
    h -= d.h;
    t.plaque(d, x, y, z + h, face, { recule: gros ? 0.095 : 0.052 });
    if (!gros)
      t.plaques.morceau(
        x,
        y,
        () => [0.22, 0.78].forEach(k => pl.acier(t.plaques, F.collier, x, y, z + h + d.h * k, face)),
        () => {},
      );
    h -= jeu;
  }
}

/** Panneau d'autoroute au-dessus de la voie de droite, porté par une potence plantée sur l'accotement. */
function potence(t, D, x, y, z, face, l) {
  const gx = Math.sin(face),
    gy = -Math.cos(face),
    d = D[0],
    recul = Math.min(7.2 - d.l / 2, 2.2 + d.l / 2); // g : vers la chaussée
  t.planche.acier(t.plaques, F.potence, x, y, z, face);
  t.plaque(d, x + gx * recul, y + gy * recul, z + 5.35, face, { recule: 0.12, ep: 0.05 });
}

function rue(t, [x, y, z, face, nom, mur]) {
  x -= t.u0;
  y -= t.v0;
  const d = plaqueRue(nom);
  if (mur) return t.plaque(d, x, y, z, face, { ep: 0.012, dos: false });
  t.planche.acier(t.plaques, F.poteau, x, y, z, face, { e: [1, 2.42, 1] });
  t.plaque(d, x, y, z + 2.08, face, { recule: 0.045 });
}

export function maj(J, dt, t) {
  J.objets.tuiles.M.maj();
  J.objets.tuiles.maj(dt, t);
}
