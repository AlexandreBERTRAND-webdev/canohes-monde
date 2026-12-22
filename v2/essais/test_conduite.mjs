// Essais de conduite sans rendu : node v2/essais/test_conduite.mjs <dossier de blocs> [...] [--parties=N] [--duree=120] [--vehicule=citadine] [--detail] [--graine=1] [--partie=k] [--cas=012]
// Un « enfant » simulé roule accélérateur à fond avec des coups de volant au hasard ; on mesure le temps passé sur la chaussée, les murs, les secousses.
import { ouvreMonde } from './monde_node.mjs';
import { creeVoiture, PAS } from '../jeu/src/vehicules/physique.js';
import { creeConducteur } from '../jeu/src/vehicules/conducteur.js';
import { plusLoin } from '../jeu/src/vehicules/placement.js';
import { fiche } from '../jeu/src/vehicules/catalogue.js';

const args = process.argv.slice(2),
  opt = (n, d) => {
    const a = args.find(v => v.startsWith('--' + n + '='));
    return a ? a.split('=')[1] : d;
  };
const dossiers = args.filter(a => !a.startsWith('--')),
  PARTIES = +opt('parties', 12),
  DUREE = +opt('duree', 120),
  VEH = opt('vehicule', 'citadine'),
  VMAX = +opt('vmax', 90),
  DETAIL = args.includes('--detail');
const GRAINE = +opt('graine', 1),
  SEULE = +opt('partie', -1);
let graine = GRAINE;
const alea = () => {
  graine = (graine * 1664525 + 1013904223) >>> 0;
  return graine / 4294967296;
};

const { J, va, blocs } = await ouvreMonde(dossiers),
  M = J.monde;

// Un enfant de 6 ans : à fond, tourne n'importe comment, parfois lâche tout.
const enfant = () => {
  let fin = 0,
    dir = 0,
    t = 0;
  return dt => {
    t += dt;
    if (t > fin) {
      const a = alea();
      dir = a < 0.45 ? 0 : a < 0.725 ? 1 : -1;
      fin = t + 0.25 + alea() * 1.35;
    }
    return { gaz: 1, frein: 0, dir, main: 0 };
  };
};
const sage = () => () => ({ gaz: 1, frein: 0, dir: 0, main: 0 }); // ne touche pas au volant

// un point au hasard sur une route d'un bloc tiré au hasard
async function depart() {
  for (let k = 0; k < 50; k++) {
    const cle = blocs[Math.floor(alea() * blocs.length)],
      [i0, j0] = cle.split('_').map(Number);
    await va((i0 + 0.5) * 2000, (j0 + 0.5) * 2000);
    const b = M.blocs.get(cle),
      R = b && b.meta ? b.meta.routes.filter(r => r.n < 5 && r.niv === 0 && r.cum[r.cum.length - 1] > 15) : [],
      r = R[Math.floor(alea() * R.length)];
    if (!r) continue;
    const i = Math.floor(alea() * (r.p.length / 3 - 1)),
      sens = r.s || (alea() < 0.5 ? 1 : -1);
    return {
      x: r.p[i * 3],
      y: r.p[i * 3 + 1],
      z: r.p[i * 3 + 2],
      cap: Math.atan2(r.p[i * 3 + 4] - r.p[i * 3 + 1], r.p[i * 3 + 3] - r.p[i * 3]) + (sens < 0 ? Math.PI : 0),
    };
  }
}

async function partie(pilote, aide) {
  const d = await depart();
  await va(d.x, d.y);
  const V = creeVoiture(M),
    C = creeConducteur(M, V);
  V.regle(fiche(VEH));
  V.pose(d.x, d.y, d.cap, 0, d.z);
  const e = V.etat,
    m = {
      t: 0,
      route: 0,
      mur: 0,
      dedans: 0,
      coince: 0,
      dist: 0,
      vmax: 0,
      a2: 0,
      n: 0,
      amax: 0,
      tang2: 0,
      chocs: 0,
      sorties: 0,
      remis: 0,
      eau: 0,
      demi: 0,
    };
  let vz0 = 0,
    tg0 = e.tangage,
    dehors = false,
    der = 0,
    cpu = 0,
    calme = 0.5;
  for (let t = 0; t < DUREE; t += 1 / 60) {
    if (Math.floor(t * 2) !== der) {
      der = Math.floor(t * 2);
      J.joueur.x = e.x;
      J.joueur.y = e.y;
      J.joueur.cap = e.cap;
      J.joueur.v = e.v;
      if (!M.pret(e.x + Math.cos(e.cap) * 200, e.y + Math.sin(e.cap) * 200) || der % 20 === 0) await va(e.x, e.y);
    }
    if (!M.existe(M.cle(e.x, e.y)) || !M.blocEn(e.x, e.y)) break; // bord des blocs disponibles : fin de la partie
    const h0 = performance.now(),
      cmd = C.maj(1 / 60, pilote(1 / 60), { vmax: VMAX, aide }, false);
    for (let k = 0; k < 2; k++) {
      V.pas(cmd, C.aide());
      const az = (e.vz - vz0) / PAS;
      vz0 = e.vz;
      if (e.surRoute && !e.enLair && t > calme) {
        m.a2 += az * az;
        m.n++;
        m.amax = Math.max(m.amax, Math.abs(az));
        if (DETAIL && Math.abs(az) > 25)
          console.log(
            `  secousse ${az.toFixed(0)} à ${t.toFixed(2)} s  ${e.x.toFixed(1)},${e.y.toFixed(1)} z ${e.z.toFixed(2)} vz ${e.vz.toFixed(2)} ${(e.v * 3.6).toFixed(0)} km/h`,
          );
      }
    }
    cpu += performance.now() - h0;
    m.t++;
    if (DETAIL && SEULE >= 0 && m.t % 120 === 0) {
      const E2 = C.etat;
      console.log(
        [
          `  ${t.toFixed(0)} s  ${e.x.toFixed(1)},${e.y.toFixed(1)} z ${e.z.toFixed(1)} cap ${e.cap.toFixed(2)} ${(e.v * 3.6).toFixed(0)} km/h ${e.surface.nom}`,
          ` contact ${e.contact.toFixed(1)} bloque ${e.bloque.toFixed(1)} vAide ${(E2.vAide * 3.6).toFixed(0)}`,
          ` poids ${E2.poids.toFixed(2)} libre ${E2.libre.toFixed(1)} insiste ${E2.insiste.toFixed(1)} ${E2.demi ? 'demi-tour' : ''} ${E2.degage > 0 ? 'dégage' : ''}`,
          ` essais ${E2.essais || 0}/${E2.tours || 0} ${E2.aide ? 'lat ' + E2.aide.lat.toFixed(1) + ' écart ' + E2.aide.ecart.toFixed(2) + ' bout ' + E2.aide.bout.toFixed(0) + ' l ' + E2.aide.l : 'sans guide'}`,
        ].join(''),
      );
    }
    const q = M.routeEn(e.x, e.y, e.z, 0.3);
    if (q) m.route++;
    else if (C.etat.demi) m.demi++;
    if (!q && !dehors) {
      m.sorties++;
      if (DETAIL)
        console.log(
          [
            `  sortie à ${t.toFixed(1)} s  ${e.x.toFixed(0)},${e.y.toFixed(0)}  ${(e.v * 3.6).toFixed(0)} km/h`,
            `, conseil ${(C.etat.vAide * 3.6).toFixed(0)}, poids ${C.etat.poids.toFixed(2)}`,
            `, libre ${C.etat.libre.toFixed(1)}, dir ${cmd.dir.toFixed(2)}`,
          ].join(''),
        );
    }
    dehors = !q;
    if (e.contact > 0.3) m.mur++;
    if (V.obst(e.x, e.y)) m.dedans++;
    if (C.etat.coince) {
      m.coince++;
      if (m.coince % 60 === 0) {
        if (DETAIL) console.log(`  coincé à ${t.toFixed(1)} s  ${e.x.toFixed(1)},${e.y.toFixed(1)} cap ${e.cap.toFixed(2)}`);
        const p = plusLoin(M, C.repere(), V.libreEn);
        if (p) {
          V.pose(p.x, p.y, p.cap, 0, p.z);
          C.oublie();
          m.remis++;
          vz0 = e.vz;
          calme = t + 0.5;
        }
      }
    }
    if (e.choc > 1.5) m.chocs++;
    e.choc = 0;
    if (e.enEau > 0.1) m.eau++;
    m.vmax = Math.max(m.vmax, e.v);
  }
  m.dist = e.distance;
  m.cpu = cpu / m.t;
  return m;
}

const total = {};
const CAS = opt('cas', '012');
for (const [nom, fab, aide] of [
  ['sans volant, aide', sage, true],
  ['enfant, aide', enfant, true],
  ['enfant, sans aide', enfant, false],
].filter((_, k) => CAS.includes(k))) {
  const S = { t: 0, route: 0, mur: 0, dedans: 0, coince: 0, dist: 0, a2: 0, n: 0, amax: 0, chocs: 0, sorties: 0, remis: 0, eau: 0, demi: 0, cpu: 0 };
  let pire = 1;
  for (let k = 0; k < PARTIES; k++) {
    if (SEULE >= 0 && k !== SEULE) continue;
    graine = (GRAINE * 7919 + k * 104729 + 17) >>> 0; // chaque partie se rejoue seule avec --partie=k
    for (let i = 0; i < 5; i++) alea();
    const m = await partie(fab(), aide);
    if (m.t < 120) continue;
    for (const c in S) S[c] = c === 'amax' ? Math.max(S[c], m[c]) : S[c] + m[c];
    pire = Math.min(pire, m.route / m.t);
    if (DETAIL)
      console.log(
        [
          ` ${nom} ${k} : ${(m.t / 60).toFixed(0)} s, ${(m.dist / 1000).toFixed(1)} km`,
          `, route ${((100 * m.route) / m.t).toFixed(1)} %, sorties ${m.sorties}`,
          `, murs ${((100 * m.mur) / m.t).toFixed(1)} %, coincé ${(m.coince / 60).toFixed(0)} s`,
        ].join(''),
      );
  }
  const min = S.t / 3600;
  total[nom] = (100 * S.route) / S.t;
  console.log(
    [
      `${nom.padEnd(20)} ${min.toFixed(1)} min, ${(S.dist / 1000).toFixed(0)} km`,
      `, moyenne ${((S.dist / S.t) * 60 * 3.6).toFixed(0)} km/h | sur la route ${((100 * S.route) / S.t).toFixed(1)} % (pire partie ${(100 * pire).toFixed(0)} %)`,
      ` | hors route en demi-tour ${((100 * S.demi) / S.t).toFixed(1)} %`,
      ` | sorties ${(S.sorties / min).toFixed(1)}/min | contact mur ${((100 * S.mur) / S.t).toFixed(1)} %`,
      `, centre dans un mur ${S.dedans} images, chocs ${(S.chocs / min).toFixed(1)}/min`,
      `, coincé ${(S.coince / 60).toFixed(0)} s, remis ${S.remis} | eau ${(S.eau / 60).toFixed(0)} s`,
      ` | secousses ${Math.sqrt(S.a2 / S.n).toFixed(2)} m/s² (max ${S.amax.toFixed(1)})`,
      ` | calcul ${(S.cpu / PARTIES).toFixed(2)} ms/image`,
    ].join(''),
  );
}
if (total['enfant, aide'] < 90) {
  console.log('ECHEC : moins de 90 % sur la route avec l’aide');
  process.exitCode = 1;
}
