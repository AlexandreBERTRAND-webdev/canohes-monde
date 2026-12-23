// Bouton « Retour sur la route » : node v2/essais/test_retour.mjs <dossier de blocs> [...] [--departs=300] [--graine=1] [--detail]
// Depuis n'importe où (champ, forêt, cour, eau, contre un mur, sur la route), le vrai code de modes.js repose la voiture : durée, distance par rapport à la route la plus proche,
// sens de marche, place libre ; puis l'enfant accélère sans volant pendant quatre secondes : la voiture doit repartir et rester sur sa route.
import { ouvreMonde } from './monde_node.mjs';
import { creeVoiture } from '../jeu/src/vehicules/physique.js';
import { creeConducteur } from '../jeu/src/vehicules/conducteur.js';
import { creeModes } from '../jeu/src/vehicules/modes.js';
import { fiche } from '../jeu/src/vehicules/catalogue.js';

const args = process.argv.slice(2),
  opt = (n, d) => +(args.find(v => v.startsWith(`--${n}=`))?.split('=')[1] ?? d);
let graine = opt('graine', 1);
const alea = () => (graine = (graine * 1664525 + 1013904223) >>> 0) / 4294967296;
const { J, va, blocs } = await ouvreMonde(args.filter(a => !a.startsWith('--')), { rayon: 700 }),
  M = J.monde,
  V = creeVoiture(M),
  C = creeConducteur(M, V);
// juste ce qu'il faut de page et de décor pour modes.js
const voile = { style: {} };
globalThis.document = { createElement: () => voile, body: { append() {} } };
Object.assign(J, { prm: new URLSearchParams(), parc: { montre() {} } });
creeModes(J, { V, C, A: { regle() {} } });
V.regle(fiche('citadine'));

const mediane = (L, q = 0.5) => [...L].sort((a, b) => a - b)[Math.floor(q * (L.length - 1))] ?? 0,
  D = [],
  T = { n: 0, rate: 0, mur: 0, contresens: 0, piste: 0, immobile: 0, sorti: 0, bout: 0 },
  notes = [];
for (let k = 0; k < opt('departs', 300); k++) {
  const cle = blocs[Math.floor(Math.floor(k / 12) * 7 + opt('graine', 1)) % blocs.length],
    [i, j] = cle.split('_').map(Number);
  if (k % 12 === 0) await va((i + 0.5) * 2000, (j + 0.5) * 2000);
  const x = (i + alea()) * 2000,
    y = (j + alea()) * 2000,
    cap = (alea() - 0.5) * 6.283;
  if (!M.blocEn(x, y)) continue;
  V.pose(x, y, cap, 0);
  C.oublie();
  Object.assign(J.joueur, { x, y, z: V.etat.z, cap, v: 0 });
  // la route la plus proche, comptée à la main
  let pres = 1e9,
    piste = 1e9;
  for (const b of M.blocs.values())
    for (const r of b.donnees ? b.meta.routes : [])
      if (r.niv === 0 && r.n <= 5)
        for (let q = 0; q < r.p.length / 3 - 1; q++) {
          const d = Math.max(0, M.projette(r, q, x, y).d - r.l / 2);
          if (r.n < 5) pres = Math.min(pres, d);
          else piste = Math.min(piste, d);
        }
  if (pres > 650) continue;
  T.n++;
  const t0 = performance.now();
  const promesse = J.remetSurRoute(),
    calcul = performance.now() - t0,
    e = V.etat,
    q = M.routeEn(e.x, e.y, e.z, 0.5);
  await promesse;
  const total = performance.now() - t0,
    d = Math.hypot(e.x - x, e.y - y);
  if (!q || Math.hypot(e.x - x, e.y - y) < 1e-6) {
    if (!M.routeEn(x, y, undefined, 0) && M.blocEn(e.x, e.y)) {
      T.rate++;
      notes.push(`${x.toFixed(0)}:${y.toFixed(0)} pas de route trouvée, la plus proche à ${pres.toFixed(0)} m, restée à ${e.x.toFixed(0)}:${e.y.toFixed(0)}`);
    }
    continue;
  }
  const sens = Math.cos(e.cap - q.cap) > 0 ? 1 : -1;
  if (q.r.s && q.r.s !== sens) T.contresens++;
  if (!V.libreEn(e.x, e.y, e.cap)) T.mur++;
  if (q.r.n === 5) T.piste++;
  D.push({ calcul, total, plus: d - Math.min(pres, q.r.n === 5 ? piste : 1e9) });
  // il accélère, mains lâchées
  const x1 = e.x,
    y1 = e.y;
  let dehors = 0,
    bout = false;
  for (let n = 0; n < 240; n++) {
    const cmd = C.maj(1 / 60, { gaz: 1, frein: 0, dir: 0, main: 0 }, { vmax: 90, aide: true }, false);
    if (C.etat.aide?.bout < 6) bout = true;
    for (let s = 0; s < 2; s++) V.pas(cmd, C.aide());
    if (!M.routeEn(e.x, e.y, e.z, 0.6)) dehors++;
  }
  const loin = Math.hypot(e.x - x1, e.y - y1);
  if (loin < 6) T.immobile++;
  if (bout) T.bout++;
  else if (dehors > 20) T.sorti++;
  if (loin < 6 || (dehors > 20 && !bout)) notes.push(`${x.toFixed(0)}:${y.toFixed(0)} posée ${x1.toFixed(1)}:${y1.toFixed(1)} largeur ${q.r.l} nature ${q.r.n}, avancée ${loin.toFixed(0)} m, dehors ${(dehors / 60).toFixed(1)} s`);
}
console.log(
  `${T.n} retours : calcul ${mediane(D.map(d => d.calcul)).toFixed(1)} ms (pire ${mediane(D.map(d => d.calcul), 1).toFixed(0)}), total jusqu'à la vue nette ${mediane(D.map(d => d.total)).toFixed(0)} ms (9 sur 10 : ${mediane(D.map(d => d.total), 0.9).toFixed(0)}) | ` +
    `distance en plus de la route la plus proche : ${mediane(D.map(d => d.plus)).toFixed(1)} m (9 sur 10 : ${mediane(D.map(d => d.plus), 0.9).toFixed(1)}) | pas trouvée ${T.rate}, dans un mur ${T.mur}, à contresens ${T.contresens}, sur une piste ${T.piste} | ` +
    `4 s d'accélérateur : immobile ${T.immobile}, sortie de route ${T.sorti}, au bout d'une impasse ${T.bout}`,
);
if (args.includes('--detail')) for (const n of notes.slice(0, 20)) console.log('  ' + n);
if (T.rate || T.mur || T.contresens || T.immobile > 0.03 * T.n) process.exitCode = 1;
