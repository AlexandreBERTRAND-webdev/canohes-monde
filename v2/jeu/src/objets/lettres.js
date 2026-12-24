// Lettres en relief des grandes enseignes : contours d'une police libre (Overpass Bold, SIL OFL), triangulés d'avance dans lettres.json par v2/essais/mesures/lettres.py.
// texte(mot) → { complet, simple, l } : deux formes à donner à Tas.ajoute (face et tranches de près, face seule de loin), capitales de 1 m, centrées, la face vers +X.
import table from './lettres.json';

const EP = 0.13, // épaisseur, en hauteurs de capitale
  MAT = [115, 0, 70, 0], // peu rugueux, éclairées le soir
  formes = new Map();
export const largeur = mot => [...mot].reduce((s, c) => s + (glyphe(c) || [80])[0], 0) / 100;
const glyphe = c => table.lettres[c] || table.lettres[c.normalize('NFD')[0]];

function assemble(P, N, I) {
  const n = P.length / 3,
    f = { pos: new Float32Array(P), nor: new Float32Array(N), col: new Uint8Array(n * 4).fill(255), mat: new Uint8Array(n * 4), tein: new Uint8Array(n).fill(1), idx: new Uint32Array(I) };
  for (let i = 0; i < n; i++) {
    f.col[i * 4 + 3] = 0;
    f.mat.set(MAT, i * 4);
  }
  return f;
}

/** dos : l'enseigne se voit aussi de derrière (lettres debout sur un toit). */
export function texte(mot, dos = false) {
  const cle = mot + dos;
  if (formes.has(cle)) return formes.get(cle);
  const l = largeur(mot),
    [P, N, I] = [[], [], []],
    [P2, N2, I2] = [[], [], []];
  let s = -l / 2;
  for (const c of mot) {
    const g = glyphe(c);
    if (!g) {
      s += 0.8;
      continue;
    }
    const [avance, pts, tri, boucles] = g,
      n = pts.length / 2,
      // le mot se lit de +y vers... la droite du lecteur est -Z quand la face regarde +X
      face = (P, N, I, X, sens) => {
        const b = P.length / 3;
        for (let i = 0; i < n; i++) {
          P.push(X, pts[i * 2 + 1] / 100, -(s + pts[i * 2] / 100));
          N.push(sens, 0, 0);
        }
        for (let i = 0; i < tri.length; i += 3) I.push(b + tri[i], b + tri[sens > 0 ? i + 1 : i + 2], b + tri[sens > 0 ? i + 2 : i + 1]);
      };
    face(P, N, I, EP, 1);
    face(P2, N2, I2, EP, 1);
    if (dos) {
      face(P, N, I, 0, -1);
      face(P2, N2, I2, 0, -1);
    }
    let a = 0;
    for (const m of boucles) {
      for (let i = 0; i < m; i++) {
        const u = a + i,
          v = a + ((i + 1) % m),
          [x0, y0, x1, y1] = [pts[u * 2] / 100, pts[u * 2 + 1] / 100, pts[v * 2] / 100, pts[v * 2 + 1] / 100],
          d = Math.hypot(x1 - x0, y1 - y0) || 1,
          b = P.length / 3;
        P.push(EP, y0, -(s + x0), 0, y0, -(s + x0), 0, y1, -(s + x1), EP, y1, -(s + x1));
        for (let k = 0; k < 4; k++) N.push(0, -(x1 - x0) / d, -(y1 - y0) / d);
        I.push(b, b + 1, b + 2, b, b + 2, b + 3);
      }
      a += m;
    }
    s += avance / 100;
  }
  const r = { complet: assemble(P, N, I), simple: assemble(P2, N2, I2), l };
  if (formes.size > 160) formes.clear();
  formes.set(cle, r);
  return r;
}

export const rvb = c => {
  const n = parseInt(c.slice(1), 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
};

/** Pose un mot de `h` m de haut, bas des lettres en z, centré en (x, y) locaux à la tuile, lisible depuis la direction cap. */
export function pose(t, mot, x, y, z, cap, h, couleur, dos) {
  const f = texte(mot, dos),
    o = { teinte: rvb(couleur), e: h };
  t.meubles.morceau(
    x,
    y,
    () => t.meubles.ajoute(f.complet, x, y, z, cap, o),
    () => t.meubles.ajoute(f.simple, x, y, z, cap, o),
  );
}
