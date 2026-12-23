// Virages volant à fond, sur un grand parking plat, sans blocs : node v2/essais/test_virages.mjs [--vehicule=citadine] [--vehicules=<autre dossier vehicules>]
// Avec un dossier de blocs en plus, les mêmes virages dans de vrais carrefours : [<dossier de blocs>] [--carrefours=60] [--graine=1]
// Pied sur l'accélérateur, il braque à fond d'un coup : en combien de temps et de mètres la voiture tourne-t-elle d'un angle droit, à gauche et à droite ? Elle ne doit ni attendre, ni partir en toupie.
// Un petit coup de volant à grande vitesse ne doit presque pas la freiner.
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const args = process.argv.slice(2),
  opt = (n, d) => args.find(v => v.startsWith(`--${n}=`))?.split('=')[1] ?? d,
  SRC = resolve(opt('vehicules', join(dirname(fileURLToPath(import.meta.url)), '../jeu/src/vehicules'))),
  charge = f => import(pathToFileURL(join(SRC, f)).href);
const { creeVoiture } = await charge('physique.js'),
  { creeConducteur } = await charge('conducteur.js'),
  { fiche } = await charge('catalogue.js');
const F = fiche(opt('vehicule', 'citadine')),
  kmh = v => (v * 3.6).toFixed(0);

function lance(v0, route) {
  const q = { r: { l: 5000, n: 0, p: [0, 0, 0], cum: [0] }, d: 0, z: 0, cap: 0 },
    M = {
      blocEn: () => ({ cases: new Map(), meta: { routes: [] } }),
      obstacleEn: () => false,
      routeEn: () => (route ? q : null),
      hauteurEn: () => 0,
      solEn: () => 0,
      natureEn: () => 0,
      projette: () => q,
    },
    V = creeVoiture(M),
    C = creeConducteur(M, V);
  V.regle(F);
  V.pose(0, 0, 0, v0);
  const e = V.etat;
  return dir => {
    const cmd = C.maj(1 / 60, { gaz: 1, frein: 0, dir, main: 0 }, { vmax: Math.max(90, v0 * 3.6), aide: true }, false);
    for (let k = 0; k < 2; k++) V.pas(cmd, C.aide());
    return e;
  };
}

let rate = 0;
console.log(`${F.id}, ${SRC.split('/').slice(-6).join('/')}`);
const LEGER = F.ay >= 5.5;
for (const [sol, route] of [
  ['route', true],
  ['herbe', false],
])
  for (const v of [30, 50, 70, 90, 110, 130]) {
    if (v > F.vmax) continue;
    const L = [];
    for (const sens of [1, -1]) {
      const pas = lance(v / 3.6, route);
      let t = 0,
        e,
        debut = null,
        glisse = 0,
        ay = 0,
        vmin = 99;
      do {
        e = pas(sens);
        t += 1 / 60;
        if (debut === null && e.cap * sens > 0.087) debut = t; // 5 degrés : on voit que ça tourne
        glisse = Math.max(glisse, Math.abs(Math.atan2(e.vy, Math.max(2, e.v))));
        ay = Math.max(ay, Math.abs(e.v * e.r));
        vmin = Math.min(vmin, e.v);
      } while (e.cap * sens < Math.PI / 2 && t < 15);
      const m = { t, debut, x: e.x, y: Math.abs(e.y), v: e.v, glisse, ay, vmin, cap: e.cap };
      for (let k = 0; k < 90; k++) e = pas(0);
      m.reste = (e.cap - m.cap) * sens; // il lâche : elle doit se redresser vite
      L.push(m);
    }
    const [g, d] = L;
    console.log(
      `${sol} ${String(v).padStart(3)} km/h : angle droit en ${g.t.toFixed(1)} s, ${g.x.toFixed(0)} m devant et ${g.y.toFixed(0)} m de côté, tourne dès ${g.debut.toFixed(2)} s, ` +
        `sort à ${kmh(g.v)} km/h, dérive ${((g.glisse * 180) / Math.PI).toFixed(0)}°, ${g.ay.toFixed(1)} m/s², après le lâcher ${((g.reste * 180) / Math.PI).toFixed(0)}° | à droite ${d.t.toFixed(1)} s, ${d.x.toFixed(0)} m`,
    );
    if (Math.abs(g.t - d.t) > 0.05) rate = console.log('  ECHEC : pas pareil à gauche et à droite') ?? 1;
    if (Math.max(g.glisse, d.glisse) > 0.35 || g.reste > 0.6) rate = console.log('  ECHEC : elle part en toupie') ?? 1;
    if (route && v === 90 && (g.t > (LEGER ? 2.6 : 3.6) || g.x > (LEGER ? 34 : 40))) rate = console.log('  ECHEC : à 90 km/h, elle met trop de place à tourner') ?? 1;
  }
for (const v of [90, 130]) {
  if (v > F.vmax) continue;
  const pas = lance(v / 3.6, true);
  let e;
  for (let k = 0; k < 60; k++) e = pas(k < 18 ? 1 : 0);
  console.log(`petit coup de volant de 0,3 s à ${v} km/h : ${kmh(e.v)} km/h une seconde après, tourné de ${((e.cap * 180) / Math.PI).toFixed(0)}°, écart ${e.y.toFixed(1)} m`);
  if (e.v * 3.6 < v - 14) rate = console.log('  ECHEC : un petit coup de volant la freine trop') ?? 1;
}

// ── vrais carrefours : il arrive vite, braque à fond à `D` mètres du carrefour et relâche quand il voit la rue devant lui. ──
// On compte, sur tous les moments possibles pour braquer, ceux qui l'amènent dans la rue voulue sans toucher un mur : plus il y en a, plus c'est facile.
const dossiers = args.filter(a => !a.startsWith('--'));
if (dossiers.length) {
  const { ouvreMonde } = await import('./monde_node.mjs'),
    { J, va, blocs } = await ouvreMonde(dossiers),
    M = J.monde;
  let graine = +opt('graine', 1);
  const alea = () => (graine = (graine * 1664525 + 1013904223) >>> 0) / 4294967296,
    borneCap = a => Math.atan2(Math.sin(a), Math.cos(a)),
    capDe = (r, bout) => {
      // direction de la rue en partant de ce bout, sur ses 12 premiers mètres
      const n = r.p.length / 3;
      let i = bout ? n - 1 : 0;
      const x = r.p[i * 3],
        y = r.p[i * 3 + 1];
      while (i > 0 - (bout ? 0 : 1) && i < n && Math.hypot(r.p[i * 3] - x, r.p[i * 3 + 1] - y) < 12) i += bout ? -1 : 1;
      i = Math.min(n - 1, Math.max(0, i));
      return Math.atan2(r.p[i * 3 + 1] - y, r.p[i * 3] - x);
    },
    V = creeVoiture(M),
    C = creeConducteur(M, V),
    T = {};
  V.regle(F);
  let faits = 0;
  for (let essai = 0; essai < 900 && faits < +opt('carrefours', 60); essai++) {
    const [i0, j0] = blocs[Math.floor(alea() * blocs.length)].split('_').map(Number);
    await va((i0 + 0.5) * 2000, (j0 + 0.5) * 2000);
    const R = (M.blocs.get(`${i0}_${j0}`)?.meta?.routes || []).filter(r => r.n < 4 && r.niv === 0 && r.l >= 4 && r.cum.at(-1) > 25),
      r = R[Math.floor(alea() * R.length)];
    if (!r || r.s === -1 || r.cum.at(-1) < 60) continue;
    const n = r.p.length / 3,
      X = r.p[n * 3 - 3],
      Y = r.p[n * 3 - 2],
      arrive = capDe(r, 1) + Math.PI,
      choix = R.flatMap(q => [0, 1].map(b => ({ q, b, i: b ? q.p.length - 3 : 0 }))).filter(
        ({ q, b, i }) => q !== r && Math.hypot(q.p[i] - X, q.p[i + 1] - Y) < 1.5 && q.s !== (b ? 1 : -1) && Math.abs(Math.abs(borneCap(capDe(q, b) - arrive)) - Math.PI / 2) < 0.35,
      );
    if (!choix.length) continue;
    faits++;
    const { q, b } = choix[Math.floor(alea() * choix.length)],
      but = capDe(q, b),
      sens = Math.sign(borneCap(but - arrive));
    let k = n - 2;
    while (k > 0 && r.cum.at(-1) - r.cum[k] < 55) k--;
    for (const v of [50, 70, 90]) {
      const t = (T[v] ||= { ok: 0, essais: 0, un: 0, mur: 0 });
      let bon = 0;
      for (let D = 6; D <= 48; D += 3) {
        V.pose(r.p[k * 3], r.p[k * 3 + 1], Math.atan2(r.p[k * 3 + 4] - r.p[k * 3 + 1], r.p[k * 3 + 3] - r.p[k * 3]), v / 3.6, r.p[k * 3 + 2]);
        C.oublie();
        const e = V.etat;
        let braque = 0,
          apres = 0,
          mur = false,
          va2 = false;
        for (let s = 0; s < 60 * 9 && apres < 2.5; s++) {
          if (!braque && Math.hypot(e.x - X, e.y - Y) < D) braque = 1;
          if (braque === 1 && Math.abs(borneCap(e.cap - but)) < 0.3) braque = 2;
          if (braque === 2) apres += 1 / 60;
          const cmd = C.maj(1 / 60, { gaz: 1, frein: 0, dir: braque === 1 ? sens : 0, main: 0 }, { vmax: 90, aide: true }, false);
          for (let h = 0; h < 2; h++) V.pas(cmd, C.aide());
          if (e.contact > 0.3) mur = true;
          if (mur) break;
        }
        const w = M.routeEn(e.x, e.y, e.z, 0.5, h => h === q);
        if (!mur && apres && w && Math.abs(Math.sin(e.cap - w.cap)) < 0.45) bon++;
        if (mur) t.mur++;
        t.essais++;
      }
      t.ok += bon;
      if (bon) t.un++;
    }
  }
  for (const v in T) console.log(`${faits} vrais carrefours à ${v} km/h : dans la bonne rue ${((100 * T[v].ok) / T[v].essais).toFixed(0)} % des moments possibles pour braquer, au moins un bon moment dans ${((100 * T[v].un) / faits).toFixed(0)} % des carrefours, mur touché ${((100 * T[v].mur) / T[v].essais).toFixed(0)} %`);
}
process.exitCode = rate;
