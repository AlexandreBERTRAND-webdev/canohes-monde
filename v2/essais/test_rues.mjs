// Rues de ville mains lâchées : node v2/essais/test_rues.mjs <dossier de blocs> [...] [--rues=600] [--detail]
// Dans chaque rue et chaque sens permis, pied sur l'accélérateur et sans toucher au volant : la voiture fait la fin de la rue, passe le carrefour et roule encore 60 m. Elle ne doit toucher ni mur, ni voiture garée.
// Sert à comparer deux calculs des mêmes blocs : ce qui est posé au bord des rues ne doit pas gêner davantage.
import { ouvreMonde } from './monde_node.mjs';
import { creeConducteur } from '../jeu/src/vehicules/conducteur.js';
import { creeVoiture } from '../jeu/src/vehicules/physique.js';
import { fiche } from '../jeu/src/vehicules/catalogue.js';

const args = process.argv.slice(2),
  RUES = +(args.find(v => v.startsWith('--rues='))?.split('=')[1] ?? 600),
  { va, J, blocs } = await ouvreMonde(args.filter(a => !a.startsWith('--'))),
  M = J.monde,
  V = creeVoiture(M),
  C = creeConducteur(M, V),
  e = V.etat;
V.regle(fiche('citadine'));

for (const cle of blocs) {
  const [i, j] = cle.split('_').map(Number),
    T = { trajets: 0, km: 0, murs: 0, colle: 0 },
    lieux = [];
  await va((i + 0.5) * 2000, (j + 0.5) * 2000);
  const R = (M.blocs.get(cle)?.meta?.routes || []).filter(r => r.n === 0 && r.niv === 0 && r.urb && r.cum.at(-1) > 25).slice(0, RUES);
  for (const r of R)
    for (const pas of r.s ? [r.s] : [1, -1]) {
      const n = r.p.length / 3,
        L = r.cum.at(-1),
        reste = k => (pas > 0 ? L - r.cum[k] : r.cum[k]);
      let k = pas > 0 ? 0 : n - 1;
      while (k + 2 * pas >= 0 && k + 2 * pas < n && reste(k + pas) > 90) k += pas;
      const x = r.p[k * 3],
        y = r.p[k * 3 + 1];
      V.pose(x, y, Math.atan2(r.p[(k + pas) * 3 + 1] - y, r.p[(k + pas) * 3] - x), 8, r.p[k * 3 + 2]);
      C.oublie();
      const but = reste(k) + 60,
        d0 = e.distance;
      let mur = false,
        lent = 0;
      for (let t = 0; t < 30 && e.distance - d0 < but && M.blocEn(e.x, e.y); t += 1 / 60) {
        const cmd = C.maj(1 / 60, { gaz: 1, frein: 0, dir: 0, main: 0 }, { vmax: 90, aide: true }, false);
        for (let q = 0; q < 2; q++) V.pas(cmd, C.aide());
        if (!M.routeEn(e.x, e.y, e.z, 0.3)) break; // bout de route : la suite n'est plus une rue
        if (e.contact > 0.3 && !mur && t > 0.3) {
          mur = true;
          lieux.push(`${e.x.toFixed(1)}:${e.y.toFixed(1)}`);
        }
        lent = Math.abs(e.v) < 0.7 ? lent + 1 : 0;
        if (lent > 120) {
          T.colle++;
          break;
        }
      }
      T.trajets++;
      T.km += (e.distance - d0) / 1000;
      if (mur) T.murs++;
    }
  console.log(`${cle} : ${T.trajets} trajets, ${T.km.toFixed(1)} km ; touchent un mur ou une voiture garée ${T.murs} (${((100 * T.murs) / Math.max(1, T.trajets)).toFixed(1)} %), arrêtés ${T.colle}`);
  if (args.includes('--detail')) console.log('  ' + lieux.join(' '));
}
