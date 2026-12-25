// Essais de conduite sans rendu : node v2/essais/test_conduite.mjs <dossier de blocs> [...] [--parties=N] [--duree=120] [--vehicule=citadine] [--detail] [--graine=1] [--partie=k] [--cas=012]
// Sans volant : la voiture doit suivre sa route. On compte à part les sorties au bout d'une route (elle continue dans l'herbe, c'est voulu), après un mur, et les autres, qui sont des défauts.
// Un « enfant » simulé roule accélérateur à fond avec des coups de volant au hasard : il va où il veut, on mesure seulement qu'il avance toujours, les murs et les secousses.
// « à l'arrêt » : compteur sous 2,5 km/h. Changer de sens contre un mur y passe un quart de seconde, douze fois par minute en ville : ce chiffre dit surtout s'il y a beaucoup de murs.
// « sur place » : moins d'un mètre fait depuis 1,5 s. C'est lui qui dit que la voiture est prise, et c'est lui qui fait échouer l'essai.
// --vehicules=<autre dossier vehicules> : pour comparer avec une autre version.
import { ouvreMonde } from './monde_node.mjs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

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
  CHEMINS = args.includes('--chemins'), // départs sur les pistes et chemins
  DETAIL = args.includes('--detail');
const GRAINE = +opt('graine', 1),
  SEULE = +opt('partie', -1);
let graine = GRAINE;
const alea = () => {
  graine = (graine * 1664525 + 1013904223) >>> 0;
  return graine / 4294967296;
};

const SRC = resolve(opt('vehicules', join(dirname(fileURLToPath(import.meta.url)), '../jeu/src/vehicules'))),
  charge = f => import(pathToFileURL(join(SRC, f)).href);
const { creeVoiture, PAS } = await charge('physique.js'),
  { creeConducteur } = await charge('conducteur.js'),
  { plusLoin } = await charge('placement.js'),
  { fiche } = await charge('catalogue.js');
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
      R = b && b.meta ? b.meta.routes.filter(r => (CHEMINS ? r.n === 5 : r.n < 5) && r.niv === 0 && r.cum[r.cum.length - 1] > 15) : [],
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
      immobile: 0,
      place: 0,
      prise: 0,
      sBout: 0,
      sMur: 0,
      sAutre: 0,
    };
  const trace = [],
    passe = []; // positions des dernières 1,5 s
  let depuis = 0;
  let q = true,
    hors = 0,
    suivie = 0, // depuis quand l'aide suit la route
    vuBout = -9,
    vuMur = -9,
    vuRoute = 0,
    cause = '';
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
          ` poids ${E2.poids.toFixed(2)} ${E2.manoeuvre?.phase ? 'dégage' : ''}`,
          ` ${E2.aide ? 'lat ' + E2.aide.lat.toFixed(1) + ' écart ' + E2.aide.ecart.toFixed(2) + ' bout ' + E2.aide.bout.toFixed(0) + ' l ' + E2.aide.l : 'sans guide'}`,
        ].join(''),
      );
    }
    // un trou de quelques centimètres au joint de deux blocs n'est pas une sortie
    const q0 = M.routeEn(e.x, e.y, e.z, 0.3);
    hors = q0 ? 0 : hors + 1;
    suivie = C.etat.suit ? suivie + 1 / 60 : 0;
    if (q0) q = q0;
    else if (hors > 6) q = null;
    // au bord d'un bloc absent de l'essai, la route s'arrête aussi
    if (C.etat.aide?.bout < 8 + e.v || [-9, 9].some(d => !M.blocEn(e.x + d, e.y) || !M.blocEn(e.x, e.y + d))) vuBout = t;
    if (e.contact > 0.2) vuMur = t;
    if (q) {
      m.route++;
      if (suivie > 1.5 && (CHEMINS || q.r?.n < 5)) vuRoute = t;
    }
    if (Math.abs(e.v) < 0.7) m.immobile++;
    passe.push(e.x, e.y);
    if (passe.length > 180) {
      const colle = Math.hypot(e.x - passe.shift(), e.y - passe.shift()) < 1;
      if (colle) m.place++;
      depuis = colle ? depuis + 1 / 60 : 0;
      if (depuis + 1.5 > m.prise && depuis) m.prise = depuis + 1.5;
      if (DETAIL && colle && Math.abs(depuis - 1) < 0.01) console.log(`  sur place depuis 2,5 s à ${t.toFixed(1)} s  ${e.x.toFixed(1)}:${e.y.toFixed(1)}:${e.cap.toFixed(2)}`);
    }
    if (DETAIL && m.t % 12 === 0) {
      const a = C.etat.aide;
      trace.push(
        `      ${t.toFixed(1)} s ${e.x.toFixed(1)}:${e.y.toFixed(1)} cap ${e.cap.toFixed(2)} ${(e.v * 3.6).toFixed(0)} km/h dir ${cmd.dir.toFixed(2)} suit ${C.etat.suit} conseil ${(C.etat.vAide * 3.6).toFixed(0)}` +
          (a ? ` lat ${a.lat.toFixed(2)} écart ${a.ecart.toFixed(2)} courbure ${a.courbure.toFixed(3)} (max ${V.courbureMax().toFixed(3)}) l ${a.l} n ${a.route.n} bout ${a.bout.toFixed(0)}` : ' sans guide'),
      );
      if (trace.length > 24) trace.shift();
    }
    if (!q && !dehors) {
      m.sorties++;
      // seules comptent les sorties d'une vraie route que l'aide suivait ; une voiture dans un champ qui traverse une route n'en est pas une
      cause = t - vuMur < 4 ? 'mur' : t - vuBout < 4 ? 'bout' : t - vuRoute > 1 ? 'champ' : 'autre';
      if (cause === 'mur') m.sMur++;
      else if (cause === 'autre') m.sAutre++;
      else m.sBout++;
      if (DETAIL)
        console.log(
          [
            `  sortie à ${t.toFixed(1)} s  ${e.x.toFixed(0)},${e.y.toFixed(0)}  ${(e.v * 3.6).toFixed(0)} km/h`,
            `, conseil ${(C.etat.vAide * 3.6).toFixed(0)}, poids ${C.etat.poids.toFixed(2)}`,
            `, dir ${cmd.dir.toFixed(2)}, ${cause}, route ${M.routeEn(e.x, e.y, e.z, 4)?.r.l} n ${M.routeEn(e.x, e.y, e.z, 4)?.r.n}`,
          ].join('') + (cause === 'autre' || (cause === 'mur' && args.includes('--murs')) ? '\n' + trace.join('\n') : ''),
        );
    }
    dehors = !q;
    if (e.contact > 0.3) m.mur++;
    if (V.obst(e.x, e.y)) m.dedans++;
    if (C.etat.coince) {
      m.coince++;
      if (m.coince % 60 === 0) {
        if (DETAIL) console.log(`  coincé à ${t.toFixed(1)} s  ${e.x.toFixed(1)},${e.y.toFixed(1)} cap ${e.cap.toFixed(2)}`);
        const p = plusLoin(M, C.repere?.() ?? e, V.libreEn);
        if (p) {
          V.pose(p.x, p.y, p.cap, 0, p.z);
          C.oublie();
          m.remis++;
          passe.length = 0;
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
  const S = { t: 0, route: 0, mur: 0, dedans: 0, coince: 0, dist: 0, a2: 0, n: 0, amax: 0, chocs: 0, sorties: 0, remis: 0, eau: 0, immobile: 0, place: 0, prise: 0, sBout: 0, sMur: 0, sAutre: 0, cpu: 0 };
  let pire = 1;
  for (let k = 0; k < PARTIES; k++) {
    if (SEULE >= 0 && k !== SEULE) continue;
    graine = (GRAINE * 7919 + k * 104729 + 17) >>> 0; // chaque partie se rejoue seule avec --partie=k
    for (let i = 0; i < 5; i++) alea();
    const m = await partie(fab(), aide);
    if (m.t < 120) continue;
    for (const c in S) S[c] = c === 'amax' || c === 'prise' ? Math.max(S[c], m[c]) : S[c] + m[c];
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
  total[nom] = { place: (100 * S.place) / S.t, prise: S.prise, autre: S.sAutre / Math.max(0.1, S.dist / 1000) };
  console.log(
    [
      `${nom.padEnd(20)} ${min.toFixed(1)} min, ${(S.dist / 1000).toFixed(0)} km`,
      `, moyenne ${((S.dist / S.t) * 60 * 3.6).toFixed(0)} km/h | sur la route ${((100 * S.route) / S.t).toFixed(1)} % (pire partie ${(100 * pire).toFixed(0)} %)`,
      ` | sorties : bout de route ${S.sBout}, après un mur ${S.sMur}, autres ${S.sAutre} (${(S.sAutre / Math.max(0.1, S.dist / 1000)).toFixed(2)}/km) | à l'arrêt ${((100 * S.immobile) / S.t).toFixed(1)} %, sur place ${((100 * S.place) / S.t).toFixed(1)} % (${S.prise.toFixed(1)} s au plus) | contact mur ${((100 * S.mur) / S.t).toFixed(1)} %`,
      `, centre dans un mur ${S.dedans} images, chocs ${(S.chocs / min).toFixed(1)}/min`,
      `, coincé ${(S.coince / 60).toFixed(0)} s, remis ${S.remis} | eau ${(S.eau / 60).toFixed(0)} s`,
      ` | secousses ${Math.sqrt(S.a2 / S.n).toFixed(2)} m/s² (max ${S.amax.toFixed(1)})`,
      ` | calcul ${(S.cpu / PARTIES).toFixed(2)} ms/image`,
    ].join(''),
  );
}
const sage0 = total['sans volant, aide'];
if (sage0?.autre > 0.15 || Object.values(total).some(q => q.place > 5 || q.prise > 6)) {
  console.log('ECHEC : la voiture quitte sa route toute seule (plus de 0,15 sortie par km), ou reste prise contre un mur (plus de 5 % du temps sur place, ou plus de 6 s de suite)');
  process.exitCode = 1;
}
