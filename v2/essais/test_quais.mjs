// Quais des ports : node v2/essais/test_quais.mjs <dossier de blocs> [...] [--points=fichier.json] [--ecris=fichier.json] [--n=120] [--detail]
// Bords de quai trouvés dans les blocs eux-mêmes (un sol porté qui s'arrête au-dessus de l'eau), ou repris d'un autre calcul avec --points pour comparer deux versions au même endroit.
// À chaque bord : le sol est-il plat jusqu'au bord ; la voiture roule-t-elle le long du quai sans flotter, s'enfoncer ni caler ; tombée à l'eau, revient-elle sur une route ?
import { readFileSync, writeFileSync } from 'node:fs';
import { ouvreMonde } from './monde_node.mjs';
import { creeVoiture } from '../jeu/src/vehicules/physique.js';
import { creeConducteur } from '../jeu/src/vehicules/conducteur.js';
import { creeModes } from '../jeu/src/vehicules/modes.js';
import { fiche } from '../jeu/src/vehicules/catalogue.js';
import { estEau, niveauEau } from '../jeu/src/vehicules/niveau_eau.js';

const args = process.argv.slice(2),
  opt = (n, d) => args.find(v => v.startsWith(`--${n}=`))?.split('=')[1] ?? d,
  { J, va, blocs } = await ouvreMonde(args.filter(a => !a.startsWith('--')), { rayon: 700 }),
  M = J.monde,
  V = creeVoiture(M),
  C = creeConducteur(M, V),
  e = V.etat,
  voile = { style: {} };
globalThis.document = { createElement: () => voile, body: { append() {} } };
Object.assign(J, { prm: new URLSearchParams(), parc: { montre() {} } });
creeModes(J, { V, C, A: { regle() {} } });
V.regle(fiche('citadine'));
const med = (L, q = 0.5) => [...L].sort((a, b) => a - b)[Math.floor(q * (L.length - 1))] ?? NaN;

/** Bords de quai d'un bloc : [x, y, nx, ny], la normale vers l'eau. */
function bords(b) {
  const P = [];
  if (!b.meta.pkz) return P;
  for (let x = b.x0 + 8.5; x < b.x0 + 1992; x++)
    for (let y = b.y0 + 8.5; y < b.y0 + 1992; y++) {
      if (!b.parking(x - b.x0, y - b.y0)) continue;
      const z = M.solEn(x, y);
      let nx = 0,
        ny = 0;
      for (const [a, c] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (M.solEn(x + a, y + c) < z - 0.6 && M.solEn(x + 2.5 * a, y + 2.5 * c) < z - 1 && estEau(M, x + 3 * a, y + 3 * c)) (nx += a), (ny += c);
      const n = Math.hypot(nx, ny);
      if (n > 0.5) P.push([x + (nx / n) * 0.5, y + (ny / n) * 0.5, nx / n, ny / n]);
    }
  return P;
}
const points = opt('points') ? JSON.parse(readFileSync(opt('points'))) : {},
  conduit = (dt, gaz, chaque) => {
    const cmd = C.maj(dt, { gaz, frein: 0, dir: 0, main: 0 }, { vmax: 90, aide: true }, false);
    for (let s = 0; s < 2; s++) V.pas(cmd, C.aide());
    chaque?.();
  };
for (const cle of blocs) {
  const [i, j] = cle.split('_').map(Number);
  await va((i + 0.5) * 2000, (j + 0.5) * 2000);
  const b = M.blocEn((i + 0.5) * 2000, (j + 0.5) * 2000);
  let P = points[cle];
  if (!P) {
    // la normale lue mètre par mètre n'a que huit directions : celle de la droite qui passe par les bords voisins est la bonne ; un coin n'est pas un endroit où rouler droit
    const bruts = bords(b),
      tous = [];
    for (const [x, y, nx, ny] of bruts) {
      const V9 = bruts.filter(p => Math.hypot(p[0] - x, p[1] - y) < 9);
      let mx = 0,
        my = 0,
        xx = 0,
        yy = 0,
        xy = 0;
      for (const p of V9) (mx += p[0] / V9.length), (my += p[1] / V9.length);
      for (const p of V9) (xx += (p[0] - mx) ** 2), (yy += (p[1] - my) ** 2), (xy += (p[0] - mx) * (p[1] - my));
      const a = 0.5 * Math.atan2(2 * xy, xx - yy),
        s = -Math.sin(a) * nx + Math.cos(a) * ny > 0 ? 1 : -1,
        ecart = Math.sqrt(V9.reduce((t, p) => t + ((p[1] - my) * Math.cos(a) - (p[0] - mx) * Math.sin(a)) ** 2, 0) / V9.length);
      if (V9.length > 12 && ecart < 0.6) tous.push([x, y, -Math.sin(a) * s, Math.cos(a) * s]);
    }
    const pas = Math.max(1, tous.length / +opt('n', 120));
    P = [];
    for (let k = 0; k < tous.length; k += pas) P.push(tous[Math.floor(k)]);
    points[cle] = P;
    console.log(cle, bruts.length, 'm de bord, dont', tous.length, 'en ligne droite');
  }
  const T = { n: P.length, pris: 0, long: 0, cale: 0, enfonce: 0, tombe: 0, retenue: 0, retour: 0, perdue: 0 },
    chute = [],
    ecart = [],
    temps = [],
    notes = [];
  for (const [x, y, nx, ny] of P) {
    const z = d => M.hauteurEn(x + nx * d, y + ny * d);
    chute.push(z(-3) - z(-0.7));
    const pose = (d, cap, v) => {
      const X = x - nx * d,
        Y = y - ny * d;
      V.pose(X, Y, cap, v);
      C.oublie();
      Object.assign(J.joueur, { x: X, y: Y, z: e.z, cap, v });
      return V.libreEn(X, Y, cap);
    };
    // le long du quai, à 3 m du bord, trois secondes
    for (const sens of [1, -1]) {
      const cap = Math.atan2(sens * nx, -sens * ny);
      if (!pose(3, cap, 5)) {
        T.pris++;
        continue;
      }
      let pire = 0;
      J.joueur.v = 5;
      T.long++;
      // une roue au-dessus du vide ne compte plus : la voiture tombe, c'est voulu
      const plein = () => [0, 1, 2, 3].every(q => Math.abs(M.solEn(e.x + 1.3 * Math.cos(q * 1.571 + e.cap), e.y + 1.3 * Math.sin(q * 1.571 + e.cap)) - M.solEn(e.x, e.y)) < 0.8);
      for (let k = 0; k < 180 && plein(); k++) conduit(1 / 60, 0.6, () => !e.enLair && plein() && (pire = Math.max(pire, Math.abs(e.z - M.hauteurEn(e.x, e.y, e.z)))));
      ecart.push(pire);
      const loin = Math.hypot(e.x - x + nx * 3, e.y - y + ny * 3);
      if (loin < 5) {
        T.cale++;
        notes.push(`cale ${x.toFixed(0)}:${y.toFixed(0)} cap ${cap.toFixed(2)} avancée ${loin.toFixed(1)} m`);
      }
      if (pire > 0.35) {
        T.enfonce++;
        notes.push(`écart ${x.toFixed(0)}:${y.toFixed(0)} cap ${cap.toFixed(2)} ${pire.toFixed(2)} m`);
      }
      break;
    }
    // droit vers l'eau : la voiture tombe, puis la règle de voiture.js (secours) la ramène
    if (!pose(6, Math.atan2(ny, nx), 7) && !pose(3.2, Math.atan2(ny, nx), 5)) continue;
    let tEau = 0,
      dedans = false,
      fini = false;
    for (let k = 0; k < 900 && !fini; k++) {
      conduit(1 / 60, 1);
      if (e.enEau > 0.05) dedans = true;
      tEau = e.enEau > 0.05 && e.fond > 0.7 ? tEau + 1 / 60 : 0;
      if ((tEau > 1 && V.auLarge()) || tEau > 4) {
        const xe = e.x,
          ye = e.y;
        Object.assign(J.joueur, { x: xe, y: ye, z: e.z, cap: e.cap, v: e.v });
        await J.remetSurRoute();
        fini = true;
        temps.push(k / 60);
        if (M.routeEn(e.x, e.y, e.z, 0.6) && !estEau(M, e.x, e.y)) T.retour++;
        else {
          T.perdue++;
          notes.push(`pas ramenée ${x.toFixed(0)}:${y.toFixed(0)} -> ${e.x.toFixed(0)}:${e.y.toFixed(0)}`);
        }
      }
    }
    if (dedans) T.tombe++;
    if (dedans && !fini) {
      T.perdue++;
      notes.push(`reste à l'eau ${x.toFixed(0)}:${y.toFixed(0)}, à ${e.x.toFixed(0)}:${e.y.toFixed(0)}, fond ${e.fond.toFixed(1)}, vitesse ${e.v.toFixed(1)}, niveau ${niveauEau(M, e.x, e.y)}`);
    }
    if (!dedans) T.retenue++;
  }
  console.log(
    `${cle} : ${T.n} bords | pente au bord (de 3 m à 0,7 m) médiane ${med(chute).toFixed(2)} m, 9 sur 10 sous ${med(chute, 0.9).toFixed(2)} m | le long du quai : ${T.long} essais, ${T.cale} calée(s), ${T.enfonce} à plus de 35 cm du sol (écart médian ${med(ecart).toFixed(2)}, pire ${med(ecart, 1).toFixed(2)}), ${T.pris} place(s) prise(s) | ` +
      `vers l'eau : ${T.tombe} tombée(s), ${T.retour} ramenée(s) sur une route en ${med(temps).toFixed(1)} s (pire ${med(temps, 1).toFixed(1)}), ${T.perdue} perdue(s), ${T.retenue} retenue(s) avant l'eau`,
  );
  if (args.includes('--detail')) for (const n of notes.slice(0, 25)) console.log('  ' + n);
}
if (opt('ecris')) writeFileSync(opt('ecris'), JSON.stringify(points));
