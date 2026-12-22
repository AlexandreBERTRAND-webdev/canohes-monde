// Essais de vol sans rendu : node v2/essais/test_vol.mjs <dossier de blocs> [--parties=10] [--duree=90] [--engin=avion|canadair|helico] [--detail]
// 1. décollage tout seul depuis une route ; 2. enfant qui appuie au hasard : jamais dans le sol ; 3. atterrissage en tenant « Descends » ; 4. face à la montagne.
import { ouvreMonde } from './monde_node.mjs';
import { creeVol, PLAFOND } from '../jeu/src/vehicules/vol.js';
import { fiche } from '../jeu/src/vehicules/catalogue.js';

const args = process.argv.slice(2),
  opt = (n, d) => {
    const a = args.find(v => v.startsWith(`--${n}=`));
    return a ? a.split('=')[1] : d;
  },
  DETAIL = args.includes('--detail');
const PARTIES = +opt('parties', 10),
  DUREE = +opt('duree', 90),
  ENGINS = opt('engin', 'avion,canadair,helico').split(',');
let graine = +opt('graine', 3);
const alea = () => {
  graine = (graine * 1664525 + 1013904223) >>> 0;
  return graine / 4294967296;
};
const { J, va, blocs } = await ouvreMonde(args.filter(a => !a.startsWith('--'))),
  M = J.monde;
let rate = 0;

const centre = c => c.split('_').map(v => (+v + 0.5) * 2000);
async function suit(e) {
  J.joueur.x = e.x;
  J.joueur.y = e.y;
  J.joueur.z = e.z;
  if (!M.blocEn(e.x, e.y) && M.existe(M.cle(e.x, e.y))) await va(e.x, e.y);
}
function route() {
  for (let k = 0; k < 500; k++) {
    const b = [...M.blocs.values()][Math.floor(alea() * M.blocs.size)],
      R = b.meta.routes.filter(r => r.n < 3 && r.niv === 0 && r.cum.at(-1) > 60);
    if (!R.length) continue;
    const r = R[Math.floor(alea() * R.length)];
    return { x: r.p[0], y: r.p[1], cap: Math.atan2(r.p[4] - r.p[1], r.p[3] - r.p[0]) };
  }
}
const enfant = () => {
  let fin = 0,
    c = {};
  return t => {
    if (t > fin) {
      fin = t + 0.4 + alea() * 2.6;
      const a = alea(),
        b = alea(),
        g = alea();
      c = { dir: a < 0.35 ? 0 : a < 0.68 ? 1 : -1, monte: b < 0.4 ? 0 : b < 0.55 ? 1 : -1, gaz: g < 0.35 ? 1 : 0, frein: g > 0.85 ? 1 : 0 };
    }
    return c;
  };
};
const RIEN = { gaz: 0, frein: 0, dir: 0, monte: 0 };

for (const id of ENGINS) {
  const F = fiche(id),
    V = creeVol(M, () => undefined),
    e = V.etat;
  V.regle(F);
  const m = { min: 1e9, dessous: 0, mur: 0, sauve: 0, n: 0, vz: 0, roulis: 0, haut: 0, touches: 0, amax: 0, acc: 0 };
  // 1. décollages
  let ok = 0,
    essais = 0,
    dist = 0,
    temps = 0;
  for (let k = 0; k < PARTIES; k++) {
    const [x, y] = centre(blocs[k % blocs.length]);
    await va(x, y);
    const d = route();
    if (!d) continue;
    essais++;
    V.pose(d.x, d.y, d.cap);
    V.decolle();
    let t = 0;
    for (; t < 25 && e.hauteur < (F.vol.type === 'helico' ? 28 : 40); t += 1 / 60) {
      V.pas(1 / 60, RIEN, t * 1000);
      await suit(e);
      if (!temps && !e.auSol) dist = Math.max(dist, Math.hypot(e.x - d.x, e.y - d.y));
    }
    if (e.hauteur >= (F.vol.type === 'helico' ? 25 : 39)) ok++;
    else if (DETAIL) console.log('  décollage manqué', id, d, e.hauteur, e.v, e.etat);
    temps += t;
  }
  // 2. enfant
  for (let k = 0; k < PARTIES; k++) {
    const [x, y] = centre(blocs[k % blocs.length]);
    await va(x, y);
    V.pose(x, y, alea() * 6.28, { z: M.solEn(x, y) + 60 + alea() * 200 });
    const p = enfant();
    let vz0 = 0;
    for (let t = 0; t < DUREE; t += 1 / 60) {
      V.pas(1 / 60, p(t), t * 1000);
      await suit(e);
      if (!M.blocEn(e.x, e.y)) {
        V.pose(x, y, alea() * 6.28, { z: M.solEn(x, y) + 80 });
        vz0 = 0;
        continue;
      }
      const s = M.solEn(e.x, e.y);
      m.n++;
      if (!e.auSol) {
        m.min = Math.min(m.min, e.z - s);
        if (e.z < s - 0.2) {
          m.dessous++;
          if (DETAIL && m.dessous < 6) console.log('  sous le sol', id, t.toFixed(1), (e.z - s).toFixed(1), (e.v * 3.6) | 0, e.vz.toFixed(1));
        }
        if (e.hauteur < 6 && M.obstacleEn(e.x, e.y)) {
          m.mur++;
          if (DETAIL && m.mur < 6)
            console.log(
              '  dans un bâtiment',
              id,
              t.toFixed(1),
              'hauteur',
              e.hauteur.toFixed(1),
              'v',
              (e.v * 3.6) | 0,
              'vz',
              e.vz.toFixed(1),
              'cmd',
              JSON.stringify(p(t)),
            );
        }
      } else m.touches++;
      if (e.sauve > 0.05) m.sauve++;
      const a = Math.abs(e.vz - vz0) * 60;
      vz0 = e.vz;
      m.amax = Math.max(m.amax, a);
      m.acc += a * a;
      m.vz = Math.max(m.vz, Math.abs(e.vz));
      m.roulis = Math.max(m.roulis, Math.abs(e.roulis));
      m.haut = Math.max(m.haut, e.z);
    }
  }
  // 3. atterrissages : on tient « Descends » et rien d'autre
  let poses = 0,
    tPose = 0,
    arrets = 0,
    bords = 0;
  for (let k = 0; k < PARTIES; k++) {
    const [x, y] = centre(blocs[k % blocs.length]);
    await va(x, y);
    V.pose(x, y, alea() * 6.28, { z: M.solEn(x, y) + 120 });
    let t = 0;
    for (; t < 60 && !(e.auSol && e.v < 0.5); t += 1 / 60) {
      V.pas(1 / 60, { ...RIEN, monte: -1 }, t * 1000);
      await suit(e);
      if (!M.blocEn(e.x, e.y)) break;
    }
    if (!e.auSol && !M.blocEn(e.x, e.y)) bords++; // sorti des blocs d'essai avant d'avoir touché : ne compte pas comme un échec
    if (DETAIL && !e.auSol)
      console.log(
        '  pas posé',
        id,
        t.toFixed(0),
        's, hauteur',
        e.hauteur.toFixed(0),
        (e.v * 3.6) | 0,
        'km/h en',
        e.x | 0,
        e.y | 0,
        M.blocEn(e.x, e.y) ? '' : 'bord',
      );
    if (e.auSol) {
      poses++;
      tPose += t;
      if (e.v < 0.5) arrets++;
    }
  }
  // 4. plafond
  V.pose(...centre(blocs[0]), 0, { z: 3500 });
  for (let t = 0; t < 120; t += 1 / 60) {
    e.x = centre(blocs[0])[0];
    e.y = centre(blocs[0])[1];
    V.pas(1 / 60, { ...RIEN, monte: 1, gaz: 1 }, t * 1000);
  }
  const plaf = e.z,
    vm = e.v * 3.6;
  console.log(
    [
      `${id.padEnd(9)} décollages ${ok}/${essais} (${(temps / essais).toFixed(1)} s pour monter à 40 m)`,
      ` | enfant : ${(m.n / 3600).toFixed(1)} min, garde au sol mini ${m.min.toFixed(1)} m`,
      `, sous le sol ${m.dessous} images, dans un bâtiment ${m.mur}, au sol ${((100 * m.touches) / m.n).toFixed(0)} %`,
      `, aide à remonter ${((100 * m.sauve) / m.n).toFixed(0)} %, vz max ${m.vz.toFixed(0)} m/s`,
      `, roulis max ${(m.roulis * 57.3).toFixed(0)}°, secousses ${Math.sqrt(m.acc / m.n).toFixed(1)} (max ${m.amax.toFixed(0)})`,
      ` | posés ${poses}/${PARTIES - bords} (${bords} sortis des blocs d’essai), arrêtés ${arrets} (${(tPose / Math.max(1, poses)).toFixed(0)} s)`,
      ` | plafond ${plaf.toFixed(0)} m, ${vm.toFixed(0)} km/h`,
    ].join(''),
  );
  if (m.dessous || ok < essais || plaf > PLAFOND + 5) rate++;
}
if (rate) {
  console.log('ECHEC');
  process.exitCode = 1;
}
