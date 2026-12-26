// Ronds-points mains lâchées : node v2/essais/test_ronds_points.mjs <dossier de blocs> [...] [--vehicules=<autre dossier vehicules>]
// Depuis chaque rue qui arrive à un rond-point, à 36 km/h et pied sur l'accélérateur, sans toucher au volant : la voiture doit entrer, prendre une sortie sans faire un tour de trop, et rester sur la route.
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { ouvreMonde } from './monde_node.mjs';

const args = process.argv.slice(2),
  SRC = resolve(args.find(v => v.startsWith('--vehicules='))?.split('=')[1] ?? join(dirname(fileURLToPath(import.meta.url)), '../jeu/src/vehicules')),
  charge = f => import(pathToFileURL(join(SRC, f)).href);
const { creeVoiture } = await charge('physique.js'),
  { creeConducteur } = await charge('conducteur.js'),
  { fiche } = await charge('catalogue.js');
const { J, va, blocs } = await ouvreMonde(args.filter(a => !a.startsWith('--'))),
  M = J.monde,
  V = creeVoiture(M),
  C = creeConducteur(M, V),
  T = { entrees: 0, sorties: 0, bord: 0, hors: 0, tours: 0, murs: 0, duree: 0 },
  exemples = [];
V.regle(fiche('citadine'));

/** Départ à 90 m du rond-point au plus, dans le sens de la rue. */
function depart(r, versB) {
  const n = r.p.length / 3,
    L = r.cum.at(-1);
  let k = versB ? 0 : n - 1;
  const pas = versB ? 1 : -1,
    reste = i => (versB ? L - r.cum[i] : r.cum[i]);
  while (k + 2 * pas >= 0 && k + 2 * pas < n && reste(k + pas) > 90) k += pas;
  const x = r.p[k * 3],
    y = r.p[k * 3 + 1];
  return { x, y, z: r.p[k * 3 + 2], cap: Math.atan2(r.p[(k + pas) * 3 + 1] - y, r.p[(k + pas) * 3] - x) };
}

for (const cle of blocs) {
  const [i, j] = cle.split('_').map(Number);
  await va((i + 0.5) * 2000, (j + 0.5) * 2000);
  const R = M.blocs.get(cle)?.meta?.routes || [],
    noeuds = new Set(R.filter(r => r.n === 4).flatMap(r => [r.a, r.b])),
    rues = R.filter(r => r.n < 4 && r.niv === 0 && r.cum.at(-1) > 30 && ((noeuds.has(r.b) && r.s >= 0) || (noeuds.has(r.a) && r.s <= 0)));
  for (const r of rues.slice(0, 14)) {
    const d = depart(r, noeuds.has(r.b) && r.s >= 0),
      e = V.etat;
    V.pose(d.x, d.y, d.cap, 10, d.z);
    C.oublie();
    let dans = -1,
      hors = 0,
      tourne = 0,
      mur = false,
      fin = 'bord';
    for (let t = 0; t < 40; t += 1 / 60) {
      if (!M.blocEn(e.x, e.y)) break;
      const cmd = C.maj(1 / 60, { gaz: 1, frein: 0, dir: 0, main: 0 }, { vmax: 90, aide: true }, false);
      for (let k = 0; k < 2; k++) V.pas(cmd, C.aide());
      const q = M.routeEn(e.x, e.y, e.z, 0.3);
      if (q?.r.n === 4) {
        dans = t;
        tourne += e.r / 60;
      }
      if (e.contact > 0.3 && !mur) {
        mur = true;
        exemples.push(`mur touché en ${e.x.toFixed(1)}:${e.y.toFixed(1)}, ${dans < 0 ? 'avant le rond-point' : 'dans le rond-point ou à la sortie'}`);
      }
      hors = q ? 0 : hors + 1;
      if (hors > 6 || (dans >= 0 && t - dans > 1.5)) {
        fin = hors > 6 ? 'hors' : 'sortie';
        T.duree += t;
        break;
      }
    }
    if (dans < 0) continue;
    T.entrees++;
    if (fin === 'sortie') T.sorties++;
    else T[fin]++;
    if (mur) T.murs++;
    if (Math.abs(tourne) > 6.6) T.tours++;
    if (fin === 'hors' || Math.abs(tourne) > 6.6) exemples.push(`${fin} ${e.x.toFixed(0)}:${e.y.toFixed(0)}, ${(tourne / 6.283).toFixed(1)} tour`);
  }
}
console.log(`${T.entrees} entrées dans un rond-point : bien ressorties ${T.sorties}, fin des blocs d'essai ${T.bord}, hors de la route ${T.hors}, un tour de trop ${T.tours}, mur touché ${T.murs}`);
for (const x of exemples.slice(0, 12)) console.log('  ' + x);
if (T.hors > 0.02 * T.entrees || T.tours > 0.02 * T.entrees) process.exitCode = 1;
