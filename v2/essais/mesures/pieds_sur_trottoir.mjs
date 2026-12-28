// Mobilier, panneaux et clôtures contre le trottoir dessiné, avec les vraies règles du jeu (objets/mobilier.js, objets/clotures.js) : avant (pied sur le relief) et après.
// Usage : node v2/essais/mesures/pieds_sur_trottoir.mjs <dossier de blocs> ix_iy [ix_iy ...]     (un bloc à la fois en mémoire de travail : quelques secondes)
// Enfoncé : pied à plus de 15 cm sous le trottoir. En l'air : pied à plus de 5 cm au-dessus de tout sol dessiné. Clôture basse : elle dépasse le trottoir de 15 cm de moins que sa vraie hauteur.
import { ouvreMonde } from '../monde_node.mjs';
import { creeBasCote } from '../../jeu/src/vehicules/bas_cote.js';
import { piedDessine } from '../../jeu/src/objets/mobilier.js';
import { monteDe, ECART } from '../../jeu/src/objets/clotures.js';

const [dossier, ...cles] = process.argv.slice(2),
  med = L => (L.length ? L.sort((a, b) => a - b)[L.length >> 1].toFixed(2) : '-'),
  PORTAILS = new Set(['portail', 'piliers']);
const { J, va } = await ouvreMonde([dossier], { rayon: 10 }),
  M = J.monde;
M.basCote = creeBasCote(M);
for (const cle of cles) {
  const [ix, iy] = cle.split('_').map(Number);
  await va(ix * 2000 + 1000, iy * 2000 + 1000);
  const b = M.blocs.get(cle),
    D = b.meta.decor,
    P = b.meta.panneaux,
    q = { objets: 0, trottoir: 0, avant: 0, apres: 0, air: 0, ecart: [] };
  const voit = (g, x, y, z, cap) => {
    const h = M.basCote(x, y, z),
      z2 = piedDessine(M, g, x, y, z, cap);
    q.objets++;
    if (z2 > Math.max(h ?? -1e9, M.hauteurEn(x, y, z), z) + 0.05 && !PORTAILS.has(g)) q.air++;
    if (!(h > z)) return;
    q.trottoir++;
    q.ecart.push(h - z);
    if (h - z > 0.15) q.avant++;
    if (h - z2 > 0.15) q.apres++;
  };
  for (const [g, ref] of Object.entries(D.o || {})) for (let a = b.tab(ref), i = 0; i < a.length; i += 5) voit(g, b.x0 + a[i], b.y0 + a[i + 1], a[i + 2], a[i + 3]);
  for (const v of P ? [...P.s, ...P.rues.filter(v => !v[5])] : []) voit('panneau', b.x0 + v[0], b.y0 + v[1], v[2], 0);
  // clôtures : tous les morceaux, puis ceux qui ont un trottoir à moins d'un mètre
  const c = { km: 0, rue: 0, avant: 0, apres: 0, trop: 0, marches: 0, marches0: 0, joints: 0 },
    bouts = new Map(),
    p = D.clot ? b.tab(D.clot.p) : [];
  let ms = 0;
  for (let i = 0; i < p.length; i += 4) {
    const [x0, y0, x1, y1] = [0, 1, 2, 3].map(k => p[i + k] / 30 - 20 + (k % 2 ? b.y0 : b.x0)),
      L = Math.hypot(x1 - x0, y1 - y0);
    if (L < 0.2) continue;
    const ux = (x1 - x0) / L,
      uy = (y1 - y0) / L,
      r0 = M.solEn(x0, y0),
      r1 = M.solEn(x1, y1),
      t0 = performance.now(),
      m0 = monteDe(M, x0, y0, r0, ux, uy),
      m1 = monteDe(M, x1, y1, r1, ux, uy);
    ms += performance.now() - t0;
    c.km += L;
    const x = (x0 + x1) / 2,
      y = (y0 + y1) / 2,
      z = (r0 + r1) / 2;
    let e = -9;
    for (const s of [1, -1]) e = Math.max(e, (M.basCote(x - uy * ECART * s, y + ux * ECART * s, z) ?? -1e9) - z);
    if (e > 0) {
      c.rue += L;
      if (e > 0.15) c.avant += L;
      if (e - (m0 + m1) / 2 > 0.15) c.apres += L;
      if ((m0 + m1) / 2 - e > 0.1) c.trop += L;
    }
    for (const [X, Y, m] of [[x0, y0, m0], [x1, y1, m1]]) {
      const k = Math.round(X * 10) + '_' + Math.round(Y * 10),
        v = bouts.get(k);
      if (!v) bouts.set(k, [m, Math.atan2(uy, ux)]);
      else if (Math.abs(Math.sin(v[1] - Math.atan2(uy, ux))) < 0.2) (c.joints++, Math.abs(v[0] - m) > 0.05 && c.marches++);
    }
  }
  const km = v => (v / 1000).toFixed(1);
  console.log(
    `${cle} objets ${q.objets}, sur un trottoir ${q.trottoir} (écart médian ${med(q.ecart)} m) : enfoncés ${q.avant} avant, ${q.apres} après, en l'air ${q.air} ; ` +
      `clôtures ${km(c.km)} km, côté rue ${km(c.rue)} : trop basses ${km(c.avant)} avant, ${km(c.apres)} après, trop hautes ${km(c.trop)}, marches de plus de 5 cm ${c.marches} sur ${c.joints} joints droits ; lecture ${ms.toFixed(0)} ms par bloc`,
  );
}
