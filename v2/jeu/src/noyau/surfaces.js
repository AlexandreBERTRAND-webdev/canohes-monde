// Hauteur des parkings au-dessus du terrain : le relief a une maille de 5 m et passe sous l'enrobé, parfois d'un mètre au bord d'un mur. Tout ce qui roule, marche ou se pose doit suivre l'enrobé.
// Écrit par decor_parkings.py (_releve) : par carreau de 5 m, un bit par mètre carré et l'écart aux quatre coins, par 2 cm ; deux terrasses dans un carreau = deux lignes de suite.
const PAS = 5;

/** Rend (x, y) en mètres dans le bloc → ce qu'il faut ajouter au terrain (0 hors d'un parking). */
export function surfaces({ i, m, h }, tab, n) {
  const I = tab(i).slice(),
    M = tab(m).slice(),
    H = tab(h).slice(),
    debut = new Map();
  for (let k = I.length - 1; k >= 0; k--) debut.set(I[k], k);
  return (x, y) => {
    const a = Math.floor(x / PAS),
      b = Math.floor(y / PAS),
      c = b * (n - 1) + a;
    let k = debut.get(c);
    if (k === undefined) return 0;
    const u = x - a * PAS,
      v = y - b * PAS,
      bit = (v | 0) * PAS + (u | 0);
    for (; I[k] === c; k++)
      if ((M[k] >> bit) & 1) {
        const p = u / PAS,
          q = v / PAS,
          o = k * 4;
        return 0.02 * ((H[o] * (1 - p) + H[o + 1] * p) * (1 - q) + (H[o + 2] * (1 - p) + H[o + 3] * p) * q);
      }
    return 0;
  };
}
