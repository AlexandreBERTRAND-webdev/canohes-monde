// Contour des murs pour la voiture. Les obstacles sont rangés par cases d'un mètre : un mur de biais y est un escalier, et la voiture butait sur chaque marche.
// Ici on lit la densité de cases pleines autour d'un cercle : le contour devient lisse, la voiture glisse le long comme sur le vrai mur. Sans rendu.

export function creeMurs(monde) {
  // Une case pleine qui mord sur la chaussée ne compte pas : les murs sont arrondis au mètre, et une ruelle de 3 m doit rester praticable.
  const obst = (x, y, z) => monde.obstacleEn(x, y, z) && !monde.routeEn(x, y, z, 0, w => w.n < 5);
  const vus = new Map(); // case → pleine ou non, gardée un instant
  let zVu = 0,
    age = 0;
  function pleine(i, j, z) {
    const c = i * 1e7 + j;
    let v = vus.get(c);
    if (v === undefined) vus.set(c, (v = !!obst(i + 0.5, j + 0.5, z)));
    return v;
  }
  /** À chaque pas : oublie les cases lues trop tôt (bloc chargé depuis) ou à une autre hauteur (pont). */
  function rafraichit(z) {
    if (++age < 120 && Math.abs(z - zVu) < 1) return;
    age = 0;
    zVu = z;
    vus.clear();
  }

  // Densité ressentie en un point : somme de cloches de rayon a sur les cases pleines ; (gx, gy) : direction qui s'éloigne du mur, longueur = pente de la densité.
  const S = { g: 0, gx: 0, gy: 0 };
  function densite(cx, cy, a, plein) {
    const a2 = a * a;
    let g = 0,
      gx = 0,
      gy = 0;
    for (let i = Math.floor(cx - a); i <= cx + a; i++)
      for (let j = Math.floor(cy - a); j <= cy + a; j++) {
        const dx = cx - i - 0.5,
          dy = cy - j - 0.5,
          u = 1 - (dx * dx + dy * dy) / a2;
        if (u <= 0 || !plein(i, j)) continue;
        g += u * u;
        gx += (4 * u * dx) / a2;
        gy += (4 * u * dy) / a2;
      }
    S.g = g;
    S.gx = gx;
    S.gy = gy;
    return S;
  }
  // Réglage par rayon : densité à la distance R d'un long mur droit, et rapport entre pente et densité à cet endroit.
  const reglages = new Map();
  function reglage(R) {
    let q = reglages.get(R);
    if (q) return q;
    const a = R + 1.05;
    let g = 0,
      p = 0;
    for (let k = 0; k < 8; k++) {
      densite(R, k / 8, a, i => i < 0);
      g += S.g / 8;
      p += Math.hypot(S.gx, S.gy) / 8;
    }
    reglages.set(R, (q = { a, seuil: g, rapport: p / g }));
    return q;
  }

  /** Le cercle (cx, cy, R) mord-il dans un mur ? Rend { nx, ny, prof } (direction de sortie et profondeur) ou null. `dedans` : trop enfoncé pour savoir par où sortir. */
  function penetre(cx, cy, R, z) {
    const q = reglage(R);
    densite(cx, cy, q.a, (i, j) => pleine(i, j, z));
    if (S.g < q.seuil) return null;
    const p = Math.hypot(S.gx, S.gy),
      g = (S.g + p / q.rapport) / 2; // entre deux murs, chacun compte pour soi : un passage juste assez large reste ouvert
    if (g <= q.seuil) return null;
    let nx = p > 1e-6 ? S.gx / p : 0,
      ny = p > 1e-6 ? S.gy / p : 0,
      prof = (g - q.seuil) / Math.max(0.3, p);
    // dans une rue, le milieu de la chaussée reste toujours libre et le bord de la rue sert de guide
    const r = monde.routeEn(cx, cy, z, 0, w => w.n < 5);
    if (r) {
      const trop = r.d - Math.max(0.35, r.r.l / 2 - R - 0.05);
      if (trop <= 0) return null;
      if (trop < prof) {
        nx = (r.x - cx) / r.d;
        ny = (r.y - cy) / r.d;
        prof = trop;
      }
    }
    return { nx, ny, prof: Math.min(prof, 1), dedans: prof > 0.9 || (!nx && !ny) };
  }
  /** Direction qui s'éloigne du mur autour d'un point, ou null. */
  function sens(x, y, z) {
    densite(x, y, 2.6, (i, j) => pleine(i, j, z));
    const p = Math.hypot(S.gx, S.gy);
    return p > 0.05 ? [S.gx / p, S.gy / p] : null;
  }
  return { obst, penetre, sens, rafraichit };
}
