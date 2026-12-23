// Jamais bloqué contre un mur : node v2/essais/test_murs.mjs <dossier de blocs> [...] [--lancers=480] [--nature=160] [--graine=1] [--vehicule=citadine] [--vehicules=<autre dossier vehicules, pour comparer>] [--detail] [--lancer=k]
// 1. Lancers contre des murs réels (maisons, murets, glissières, voitures garées), accélérateur tenu, de 7 à 108 km/h et sous tous les angles : sans volant, volant au hasard, volant tenu vers le mur.
//    Pour chaque lancer : temps pour repartir (être à plus de 5 m du premier choc), voiture encore immobile à 3 s et à 6 s, vitesse gardée, traversées de mur (zéro exigé).
// 2. Départs en pleine nature (talus, fossés, ruisseaux, champs), volant au hasard : la voiture doit toujours avancer.
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { ouvreMonde } from './monde_node.mjs';

const args = process.argv.slice(2),
  opt = (n, d) => args.find(v => v.startsWith(`--${n}=`))?.split('=')[1] ?? d,
  DETAIL = args.includes('--detail'),
  SEUL = +opt('lancer', -1),
  SRC = resolve(opt('vehicules', join(dirname(fileURLToPath(import.meta.url)), '../jeu/src/vehicules'))),
  charge = f => import(pathToFileURL(join(SRC, f)).href);
const { creeVoiture } = await charge('physique.js'),
  { creeConducteur } = await charge('conducteur.js'),
  { fiche } = await charge('catalogue.js');

let graine = 1;
const alea = () => (graine = (graine * 1664525 + 1013904223) >>> 0) / 4294967296,
  seme = k => {
    graine = (+opt('graine', 1) * 7919 + k * 104729 + 17) >>> 0; // chaque lancer se rejoue seul avec --lancer=k
    for (let i = 0; i < 5; i++) alea();
  };
const { J, va, blocs } = await ouvreMonde(args.filter(a => !a.startsWith('--'))),
  M = J.monde,
  F = fiche(opt('vehicule', 'citadine')),
  tour = a => Math.atan2(Math.sin(a), Math.cos(a));

/** Direction qui sort du mur, d'après les cases pleines à moins de 3,5 m ; null s'il n'y en a pas. */
function normale(V, x, y) {
  let nx = 0,
    ny = 0,
    n = 0;
  for (let i = Math.floor(x - 3.5); i <= x + 3.5; i++)
    for (let j = Math.floor(y - 3.5); j <= y + 3.5; j++) {
      const dx = x - i - 0.5,
        dy = y - j - 0.5,
        d = Math.hypot(dx, dy);
      if (d > 3.5 || d < 0.01 || !V.obst(i + 0.5, j + 0.5)) continue;
      nx += dx / d ** 3;
      ny += dy / d ** 3;
      n++;
    }
  return n ? Math.atan2(ny, nx) : null;
}
/** La voiture a-t-elle un mur dans le corps ? Distance de sa ligne médiane au centre de la case pleine la plus proche. */
function profondeur(V, e) {
  const c = Math.cos(e.cap),
    s = Math.sin(e.cap),
    demi = F.long / 2 - F.larg / 2;
  let d0 = 9;
  for (let i = Math.floor(e.x - demi - 1); i <= e.x + demi + 1; i++)
    for (let j = Math.floor(e.y - demi - 1); j <= e.y + demi + 1; j++) {
      const dx = i + 0.5 - e.x,
        dy = j + 0.5 - e.y,
        u = Math.max(-demi, Math.min(demi, dx * c + dy * s)),
        d = Math.hypot(dx - c * u, dy - s * u);
      if (d < d0 && V.obst(i + 0.5, j + 0.5)) d0 = d;
    }
  return d0;
}

// Douze lancers de suite dans le même bloc : le chargement coûte bien plus cher que la conduite.
const ordre = [...blocs].sort((a, b) => hache(a) - hache(b));
function hache(c) {
  let h = +opt('graine', 1) * 2654435761;
  for (const l of c) h = Math.imul(h ^ l.charCodeAt(0), 16777619);
  return h >>> 0;
}
async function unBloc(n) {
  const cle = ordre[n % ordre.length],
    [i, j] = cle.split('_').map(Number);
  await va((i + 0.5) * 2000, (j + 0.5) * 2000);
  return M.blocs.get(cle);
}
/** Un mur au hasard et une place libre d'où on le vise : 5 à 22 m devant, trajet dégagé, pas trop en pente. */
async function lancer(V, n) {
  for (let k = 0; k < 40; k++) {
    const b = await unBloc(n + k * 7);
    if (!b?.occ) continue;
    for (let q = 0; q < 600; q++) {
      const mx = b.x0 + 100 + alea() * 1800,
        my = b.y0 + 100 + alea() * 1800;
      if (!V.obst(mx, my)) continue;
      const a = alea() * 6.283,
        d = 5 + alea() * 17,
        x = mx + Math.cos(a) * d,
        y = my + Math.sin(a) * d,
        cap = tour(a + Math.PI + (alea() - 0.5) * 0.5),
        z = M.hauteurEn(x, y);
      V.pose(x, y, cap, 0, z);
      if (!V.libreEn(x, y, cap) || Math.abs(V.etat.tangSol) > 0.3) continue;
      return { x, y, z, cap };
    }
  }
}

const NOMS = ['sans volant', 'volant au hasard', 'volant tenu vers le mur'],
  VITESSES = [2, 6, 12, 20, 30];
function hasard() {
  let fin = 0,
    dir = 0,
    t = 0;
  return dt => {
    if ((t += dt) > fin) {
      const a = alea();
      dir = a < 0.34 ? 0 : a < 0.67 ? 1 : -1;
      fin = t + 0.25 + alea() * 1.35;
    }
    return dir;
  };
}

async function joue(k, V, C) {
  seme(k);
  const e = V.etat,
    d = await lancer(V, Math.floor(k / 12)),
    cas = k % 3,
    v0 = VITESSES[Math.floor(alea() * 5)],
    auHasard = hasard();
  C.oublie();
  V.pose(d.x, d.y, d.cap, v0, d.z);
  let choc = null,
    tenu = 0,
    px = e.x,
    py = e.y;
  const passe = [], // positions depuis le premier choc
    r = { cas, v0, angle: 0, repart: 99, immobile3: false, immobile6: false, la3: false, la6: false, traverse: 0, garde: 0, remise: false };
  let tCoince = 0;
  for (let n = 0; n < 60 * 14; n++) {
    if (!M.blocEn(e.x, e.y)) return null;
    const dir = cas === 0 ? 0 : cas === 1 ? auHasard(1 / 60) : choc ? tenu : 0,
      cmd = C.maj(1 / 60, { gaz: 1, frein: 0, dir, main: 0 }, { vmax: 130, aide: true }, false),
      avant = { v: e.v, cap: e.cap };
    for (let s = 0; s < 2; s++) V.pas(cmd, C.aide());
    // traversée : un mur au milieu de la voiture, ou le centre passé d'un côté à l'autre d'une case pleine
    const saut = Math.hypot(e.x - px, e.y - py);
    let dedans = profondeur(V, e) < F.larg / 2 - 0.2; // un deux-roues est étroit : il passe tout près sans rien traverser
    for (let s = 0.25; s < saut && !dedans; s += 0.25) dedans = V.obst(px + ((e.x - px) * s) / saut, py + ((e.y - py) * s) / saut);
    if (dedans) r.traverse++;
    px = e.x;
    py = e.y;
    if (!choc) {
      if (e.contact > 0) {
        const nm = normale(V, e.x + Math.cos(avant.cap) * F.long * 0.45, e.y + Math.sin(avant.cap) * F.long * 0.45) ?? avant.cap + Math.PI,
          biais = tour(avant.cap - nm - Math.PI); // écart entre le cap et « droit dans le mur »
        choc = { x: e.x, y: e.y, v: avant.v };
        r.angle = 90 - (Math.min(Math.abs(biais), Math.PI / 2) * 180) / Math.PI;
        tenu = biais > 0 ? -1 : 1; // vers le mur
      } else if (n > 60 * 5) return null; // rien touché
      continue;
    }
    passe.push([e.x, e.y, e.cap]);
    const t = passe.length / 60,
      loin = Math.hypot(e.x - choc.x, e.y - choc.y);
    if (loin > 5 && r.repart > 90) r.repart = t;
    if (passe.length === 60) r.garde = Math.min(1.5, Math.abs(e.v) / Math.max(1, choc.v));
    for (const s of [3, 6])
      if (passe.length === s * 60) {
        const [ax, ay] = passe[passe.length - 60];
        r['immobile' + s] = Math.hypot(e.x - ax, e.y - ay) < 0.7;
        r['la' + s] = r.repart > 90 && Math.abs(e.cap - passe[passe.length - 150][2]) < 3.5; // volant à fond, un vélo fait des ronds de 2 m : il roule, il n'est pas coincé
      }
    tCoince = C.etat.coince ? tCoince + 1 / 60 : 0;
    if (tCoince > 2.5) r.remise = true;
    if (DETAIL && SEUL >= 0 && passe.length % 6 === 0)
      console.log(
        `  ${t.toFixed(1)} s ${e.x.toFixed(1)},${e.y.toFixed(1)} cap ${e.cap.toFixed(2)} ${(e.v * 3.6).toFixed(0)} km/h r ${e.r.toFixed(2)} contact ${e.contact.toFixed(1)} bloque ${e.bloque.toFixed(1)} dir ${cmd.dir.toFixed(2)} (${dir}) ${cmd.recule ? 'recule' : ''} loin ${loin.toFixed(1)} vAide ${C.etat.vAide.toFixed(1)}`,
      );
    if (t >= 8) break;
  }
  return choc ? { ...r, x: d.x, y: d.y } : null;
}

async function nature(k, V, C) {
  seme(k + 50000);
  const e = V.etat,
    auHasard = hasard();
  let d = null;
  for (let q = 0; q < 40 && !d; q++) {
    const b = await unBloc(Math.floor(k / 6) + q * 7);
    for (let i = 0; b && i < 60 && !d; i++) {
      const x = b.x0 + 100 + alea() * 1800,
        y = b.y0 + 100 + alea() * 1800,
        cap = alea() * 6.283;
      if (M.routeEn(x, y, undefined, 8) || M.natureEn(x, y) === 13 || M.solEn(x, y) < 0.5 || !V.libreEn(x, y, cap)) continue;
      d = { x, y, cap };
    }
  }
  C.oublie();
  V.pose(d.x, d.y, d.cap, 0);
  const T = [[e.x, e.y]],
    r = { immobile: 0, secondes: 0, pente: 0, mur: 0, eau: 0, remise: false, exemple: '' };
  let tCoince = 0,
    murs = 0;
  for (let n = 1; n <= 60 * 12; n++) {
    if (!M.blocEn(e.x, e.y)) break;
    const cmd = C.maj(1 / 60, { gaz: 1, frein: 0, dir: auHasard(1 / 60), main: 0 }, { vmax: 90, aide: true }, false);
    for (let s = 0; s < 2; s++) V.pas(cmd, C.aide());
    if (e.contact > 0.1) murs = 1;
    tCoince = C.etat.coince ? tCoince + 1 / 60 : 0;
    if (tCoince > 2.5) r.remise = true;
    if (n % 60) continue;
    const [ax, ay] = T.at(-1);
    T.push([e.x, e.y]);
    r.secondes++;
    if (Math.hypot(e.x - ax, e.y - ay) < 0.7) {
      r.immobile++;
      if (e.enEau > 0.1) r.eau++;
      else if (murs) r.mur++;
      else r.pente++;
      r.exemple ||= `${e.x.toFixed(0)}:${e.y.toFixed(0)}:${e.cap.toFixed(2)} pente ${((Math.tan(e.tangSol) * 100) | 0)} % ${e.surface.nom} ${e.enEau > 0.1 ? 'eau' : murs ? 'mur' : ''}`;
    }
    murs = 0;
  }
  return r;
}

const V = creeVoiture(M),
  C = creeConducteur(M, V),
  R = [];
V.regle(F);
for (let k = 0; k < +opt('lancers', 480); k++) {
  if (SEUL >= 0 && k !== SEUL) continue;
  const r = await joue(k, V, C);
  if (r) R.push({ ...r, k });
}
const pc = (L, f) => ((100 * L.filter(f).length) / Math.max(1, L.length)).toFixed(1) + ' %',
  quantile = (L, q) => [...L].sort((a, b) => a - b)[Math.min(L.length - 1, Math.floor(L.length * q))] ?? 0,
  s = v => (v > 90 ? 'jamais' : v.toFixed(1) + ' s');
function ligne(nom, L) {
  if (!L.length) return;
  const t = L.map(r => r.repart);
  console.log(
    `${nom.padEnd(26)} ${String(L.length).padStart(4)} lancers | repart en ${s(quantile(t, 0.5))} (9 sur 10 : ${s(quantile(t, 0.9))}) | immobile à 3 s ${pc(L, r => r.immobile3)}, à 6 s ${pc(L, r => r.immobile6)}` +
      ` | encore au même endroit à 3 s ${pc(L, r => r.la3)}, à 6 s ${pc(L, r => r.la6)} | vitesse gardée ${(100 * (L.reduce((a, r) => a + r.garde, 0) / L.length)).toFixed(0)} % | remise d'office ${pc(L, r => r.remise)} | traversées ${L.filter(r => r.traverse).length}`,
  );
}
if (R.length) {
  ligne('TOUS', R);
  for (const c of [0, 1, 2]) ligne(NOMS[c], R.filter(r => r.cas === c));
  ligne('en frôlant (< 30°)', R.filter(r => r.angle < 30));
  ligne('de biais (30 à 60°)', R.filter(r => r.angle >= 30 && r.angle < 60));
  ligne('de face (> 60°)', R.filter(r => r.angle >= 60));
  if (DETAIL) for (const r of R.filter(r => r.la6 || r.traverse || r.immobile3).slice(0, 25)) console.log(`  lancer ${r.k} : ${NOMS[r.cas]}, ${r.angle.toFixed(0)}°, ${(r.v0 * 3.6).toFixed(0)} km/h, repart ${s(r.repart)}, traverse ${r.traverse}, ${r.x.toFixed(1)}:${r.y.toFixed(1)}`);
}
const N = [];
if (SEUL < 0) for (let k = 0; k < +opt('nature', 160); k++) N.push(await nature(k, V, C));
if (N.length) {
  const som = c => N.reduce((a, r) => a + r[c], 0);
  console.log(
    `EN PLEINE NATURE  ${N.length} départs, ${som('secondes')} s : immobile ${som('immobile')} s (pente ${som('pente')}, mur ${som('mur')}, eau ${som('eau')}), départs avec au moins 3 s d'arrêt ${pc(N, r => r.immobile >= 3)}, remise d'office ${pc(N, r => r.remise)}`,
  );
  if (DETAIL) for (const r of N.filter(r => r.immobile >= 2).slice(0, 20)) console.log(`  ${r.immobile} s d'arrêt : ${r.exemple}`);
}
const rate = R.some(r => r.traverse) || R.filter(r => r.la6).length > 0.03 * R.length;
if (rate) {
  console.log('ECHEC : mur traversé, ou plus de 3 % des voitures encore au même endroit après 6 s');
  process.exitCode = 1;
}
