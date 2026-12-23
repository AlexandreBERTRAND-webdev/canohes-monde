// Le volant est au joueur : node v2/essais/test_volant_libre.mjs <dossier de blocs> [...] [--departs=200] [--graine=1] [--vehicule=citadine]
// Depuis des routes au hasard, il braque et tient : la commande doit passer entière, la voiture doit pouvoir quitter la route, et rien ne doit la ramener ni la brider dans l'herbe.
import { ouvreMonde } from './monde_node.mjs';
import { creeVoiture } from '../jeu/src/vehicules/physique.js';
import { creeConducteur } from '../jeu/src/vehicules/conducteur.js';
import { fiche } from '../jeu/src/vehicules/catalogue.js';

const args = process.argv.slice(2),
  opt = (n, d) => +(args.find(v => v.startsWith(`--${n}=`))?.split('=')[1] ?? d);
let graine = opt('graine', 1);
const alea = () => (graine = (graine * 1664525 + 1013904223) >>> 0) / 4294967296;
const { J, va, blocs } = await ouvreMonde(args.filter(a => !a.startsWith('--'))),
  M = J.monde,
  V = creeVoiture(M),
  C = creeConducteur(M, V);
V.regle(fiche(args.find(v => v.startsWith('--vehicule='))?.split('=')[1] ?? 'citadine'));

const T = { essais: 0, retenu: 0, images: 0, sorties: 0, mur: 0, bride: 0, herbe: 0, vHerbe: 0 },
  exemples = [];
for (let k = 0; k < opt('departs', 200); k++) {
  const cle = blocs[Math.floor(alea() * blocs.length)],
    [i0, j0] = cle.split('_').map(Number);
  await va((i0 + 0.5) * 2000, (j0 + 0.5) * 2000);
  const R = M.blocs.get(cle)?.meta?.routes.filter(r => r.n < 5 && r.niv === 0 && r.cum.at(-1) > 15) || [],
    r = R[Math.floor(alea() * R.length)];
  if (!r) continue;
  const i = Math.floor(alea() * (r.p.length / 3 - 1)),
    [x, y, z, x2, y2] = r.p.slice(i * 3, i * 3 + 5),
    sens = alea() < 0.5 ? 1 : -1,
    dir = [1, -1, 0.5, -0.5, 0.2, -0.2][k % 6],
    v0 = [0, 6, 14, 22][k % 4];
  V.pose(x, y, Math.atan2(y2 - y, x2 - x) + (sens < 0 ? Math.PI : 0), v0, z);
  C.oublie();
  const e = V.etat;
  T.essais++;
  let sorti = false,
    touche = false;
  for (let n = 0; n < 60 * 7; n++) {
    if (!M.blocEn(e.x, e.y)) break;
    const cmd = C.maj(1 / 60, { gaz: 1, frein: 0, dir, main: 0 }, { vmax: 90, aide: true }, false),
      manoeuvre = !!C.etat.manoeuvre?.phase; // nez dans un mur : elle recule un instant toute seule, voir test_murs.mjs
    T.images++;
    if (!manoeuvre && Math.abs(cmd.dir - dir) > 1e-6) {
      T.retenu++;
      if (exemples.length < 5) exemples.push(`${x.toFixed(0)}:${y.toFixed(0)} dir ${dir} reçu ${cmd.dir.toFixed(2)}`);
    }
    for (let s = 0; s < 2; s++) V.pas(cmd, C.aide());
    if (e.contact > 0.2) touche = true;
    if (!M.routeEn(e.x, e.y, e.z, 0.3)) {
      sorti = true;
      if (!touche && !e.enEau && !M.routeEn(e.x, e.y, e.z, 2)) {
        T.herbe++;
        T.vHerbe += e.v;
        if (C.etat.vAide < 24 && !(C.etat.mur < 99)) T.bride++;
      }
    }
  }
  if (sorti) T.sorties++;
  else if (touche) T.mur++;
  else if (Math.abs(dir) >= 0.5) exemples.push(`jamais sorti : ${x.toFixed(0)}:${y.toFixed(0)} dir ${dir} v0 ${v0} largeur ${r.l}`);
}
console.log(`${T.essais} départs, volant retenu ${T.retenu} images sur ${T.images}, sorties de route ${T.sorties}, arrêtées par un mur ${T.mur}, vitesse dans l'herbe ${((3.6 * T.vHerbe) / Math.max(1, T.herbe)).toFixed(0)} km/h, bridée sans raison ${T.bride} images sur ${T.herbe}`);
for (const x of exemples.slice(0, 12)) console.log('  ' + x);
if (T.retenu || T.bride) process.exitCode = 1;
