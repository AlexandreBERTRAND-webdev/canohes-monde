// Vélo et tracteur contre un mur, guidon tenu : node v2/essais/test_degage.mjs [--vehicule=velo] [--vehicules=<autre dossier vehicules, pour comparer>] [--detail]
// Aucun bloc : un terrain plat inventé et quelques murs (droit, de biais, angle rentrant, ruelle, poteau). Accélérateur et volant tenus sans jamais lâcher, comme un enfant.
// Dégagé : à plus de 5 m du premier choc (ou en train de tourner en rond) avant 6 s, et jamais plus de 2 s de suite sans avancer. Le volant arrive toujours entier, sauf pendant la
// marche arrière qui dégage. Puis un quartier tiré au sort (murets, maisons, recoins), départs au hasard : le vélo et le tracteur ne restent pas plus que la petite voiture.
// Contre les murs simples, raté si un seul essai ne se dégage jamais en 10 s, ou si plus d'un sur cent dépasse 6 s. Sur les murs des blocs : test_murs.mjs.
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const args = process.argv.slice(2),
  opt = (n, d) => args.find(v => v.startsWith(`--${n}=`))?.split('=')[1] ?? d,
  DETAIL = args.includes('--detail'),
  SRC = resolve(opt('vehicules', join(dirname(fileURLToPath(import.meta.url)), '../jeu/src/vehicules'))),
  charge = f => import(pathToFileURL(join(SRC, f)).href);
const { creeVoiture } = await charge('physique.js'),
  { creeConducteur } = await charge('conducteur.js'),
  { fiche } = await charge('catalogue.js');

/** Un monde plat sans route : `plein(i, j)` dit si la case d'un mètre est un mur. */
const monde = plein => ({
  C: 2000,
  blocs: new Map(),
  blocEn: () => ({ x0: -1000, y0: -1000, meta: { routes: [] } }),
  obstacleEn: (x, y) => plein(Math.floor(x), Math.floor(y)),
  routeEn: () => null,
  natureEn: () => 10,
  hauteurEn: () => 10,
  solEn: () => 10,
  basCote: () => undefined,
  projette: () => ({ d: 99 }),
});
const biais = a => (i, j) => {
  const d = (i + 0.5) * Math.cos(a) + (j + 0.5) * Math.sin(a);
  return d > 0 && d < 3;
};
const MURS = {
  'mur droit': biais(0),
  'mur de biais (30°)': biais(0.52),
  'mur de biais (45°)': biais(0.785),
  'angle rentrant': (i, j) => (i >= 0 && i < 3) || (j >= 6 && j < 9),
  'ruelle de 5 m': (i, j) => (i >= 0 && i < 3) || (i >= -8 && i < -5),
  poteau: (i, j) => i === 0 && j === 0,
};
/** Un quartier tiré au sort, toujours le même : murets d'une case, maisons, passages d'un à trois mètres, recoins. */
function quartier(graine) {
  let g = graine * 7919 + 17;
  const alea = () => (g = (g * 1664525 + 1013904223) >>> 0) / 4294967296,
    P = new Set();
  for (let k = 0; k < 55; k++) {
    const x = Math.floor(alea() * 60) - 30,
      y = Math.floor(alea() * 60) - 30,
      maison = alea() < 0.3,
      long = 4 + Math.floor(alea() * 9),
      [a, b] = maison ? [long, 4 + Math.floor(alea() * 5)] : alea() < 0.5 ? [long, 1] : [1, long],
      pente = !maison && alea() < 0.4 ? alea() - 0.5 : 0; // muret de biais
    for (let i = 0; i < a; i++) for (let j = 0; j < b; j++) P.add(`${x + i + Math.round(j * pente)}_${y + j + Math.round(i * pente)}`);
  }
  return (i, j) => P.has(i + '_' + j);
}
const tour = a => Math.atan2(Math.sin(a), Math.cos(a));

function joue(F, plein, angle, dir, v0, place = null) {
  const M = monde(plein),
    V = creeVoiture(M),
    C = creeConducteur(M, V),
    e = V.etat;
  V.regle(F);
  const base = plein === MURS['mur de biais (30°)'] ? 0.52 : plein === MURS['mur de biais (45°)'] ? 0.785 : 0,
    d = Math.min(4.2, 1.2 + F.long / 2),
    cap = base + angle;
  // posé contre le mur ou presque, nez vers lui
  if (place) {
    if (!V.libreEn(place[0], place[1], cap)) return { touche: false };
    V.pose(...place, cap, v0, 10);
    if (!V.libreEn(...place, cap)) return { touche: false };
  } else V.pose(-Math.cos(base) * d, -Math.sin(base) * d, cap, v0, 10);
  let choc = null,
    arret = 0,
    r = { repart: 99, arret: 0, retenu: 0, touche: false, traverse: false, essais: 0 },
    px = e.x,
    py = e.y;
  const suite = [];
  for (let n = 0; n < 60 * 14; n++) {
    const cmd = C.maj(1 / 60, { gaz: 1, frein: 0, dir: choc ? dir : 0, main: 0 }, { vmax: 90, aide: true }, false);
    if (choc && !C.etat.manoeuvre?.phase && Math.abs(cmd.dir - dir) > 1e-6) r.retenu++;
    for (let s = 0; s < 2; s++) V.pas(cmd, C.aide());
    // dans l'épaisseur du mur : le contour d'un mur de biais est lissé, le guidon peut frôler le coin d'une case
    if ([[0, 0], [0.6, 0], [-0.6, 0], [0, 0.6], [0, -0.6]].every(([a, b]) => plein(Math.floor(e.x + a), Math.floor(e.y + b)))) r.traverse = true;
    if (!choc) {
      if (e.contact > 0) choc = { x: e.x, y: e.y, t: n / 60 };
      else if (n > 60 * 4) return r;
      continue;
    }
    r.touche = true;
    const t = n / 60 - choc.t;
    r.essais = Math.max(r.essais, C.etat.manoeuvre?.essais || 0);
    suite.push([e.x, e.y, e.cap]);
    // sans avancer : moins de 70 cm en une seconde
    const a = suite.at(-61);
    arret = a && Math.hypot(e.x - a[0], e.y - a[1]) < 0.7 ? arret + 1 / 60 : 0;
    r.arret = Math.max(r.arret, arret);
    // volant à fond, un vélo fait des ronds de deux mètres : il roule, il n'est pas coincé
    const b = suite.at(-151);
    if (r.repart > 90 && b && Math.abs(e.cap - b[2]) > 3.5) r.repart = t;
    if (r.repart > 90 && Math.hypot(e.x - choc.x, e.y - choc.y) > 5) r.repart = t;
    if (opt('trace', '') && n % 12 === 0)
      console.log(`    ${t.toFixed(1)} s ${e.x.toFixed(2)},${e.y.toFixed(2)} cap ${tour(e.cap - base).toFixed(2)} v ${e.v.toFixed(2)} r ${e.r.toFixed(2)} face ${e.face.toFixed(2)} contact ${e.contact.toFixed(1)} bloque ${e.bloque.toFixed(2)} phase ${C.etat.manoeuvre?.phase ?? '-'} essais ${C.etat.manoeuvre?.essais ?? 0} epuise ${C.etat.epuise}`);
    if (t > 10) break;
  }
  return r;
}

const pas = +opt('pas', 12.5), // degrés entre deux attaques ; plus petit : mesure plus fine
  ANGLES = [];
for (let a = -75; a <= 75; a += pas) ANGLES.push(a);
let rates = 0,
  repere = null; // part de la petite voiture encore là à 6 s dans le quartier : les autres ne font pas pire
for (const id of new Set(['citadine', ...opt('vehicule', 'velo,tracteur,moto').split(',')])) {
  const F = fiche(id),
    tous = [];
  for (const [nom, plein] of Object.entries(MURS)) {
    if (!nom.includes(opt('mur', ''))) continue;
    const R = [];
    for (const deg of ANGLES)
      for (const dir of [1, -1, 0.6, -0.6])
        for (const v0 of [0, 3, 8]) {
          if (opt('cas', '') && opt('cas', '') !== `${deg}:${dir}:${v0}`) continue;
          const r = joue(F, plein, (deg * Math.PI) / 180, dir, v0);
          if (r.touche) R.push({ deg, dir, v0, ...r, long: r.repart > 6 || r.arret > 2, faute: r.repart > 90 || r.retenu || r.traverse });
        }
    if (!R.length) continue;
    tous.push(...R);
    const t = R.map(r => r.repart).sort((a, b) => a - b),
      s = v => (v > 90 ? 'jamais' : v.toFixed(1) + ' s');
    console.log(`      ${id.padEnd(9)} ${nom.padEnd(20)} ${String(R.length).padStart(4)} essais, plus de 6 s : ${R.filter(r => r.long).length}, jamais : ${R.filter(r => r.repart > 90).length}, repart en ${s(t[t.length >> 1])} (le plus long ${s(t.at(-1))}), arrêt le plus long ${Math.max(...R.map(r => r.arret)).toFixed(1)} s`);
    if (DETAIL) for (const r of R.filter(r => r.long || r.faute).slice(0, 12)) console.log(`         ${r.deg}:${r.dir}:${r.v0} repart ${s(r.repart)}, arrêt ${r.arret.toFixed(1)} s, volant retenu ${r.retenu}, traverse ${r.traverse}, manœuvres ${r.essais}`);
  }
  // le quartier tiré au sort : départs au hasard, volant tenu dès le premier choc
  if ('quartier'.includes(opt('mur', ''))) {
    let g = 1;
    const alea = () => (g = (g * 1664525 + 1013904223) >>> 0) / 4294967296,
      R = [];
    for (let k = 0; k < +opt('departs', 2000); k++) {
      const plein = quartier(k >> 3),
        place = [alea() * 50 - 25, alea() * 50 - 25],
        angle = alea() * 6.283,
        dir = [1, -1, 0.6, -0.6][Math.floor(alea() * 4)],
        v0 = [0, 3, 8][Math.floor(alea() * 3)];
      if (opt('depart', '') && k !== +opt('depart', '')) continue;
      const r = joue(F, plein, angle, dir, v0, place);
      if (r.touche) R.push({ k, ...r });
    }
    const la = (100 * R.filter(r => r.repart > 6).length) / R.length,
      jamais = R.filter(r => r.repart > 90),
      bon = la <= (repere ??= la) + 1.5 && !R.some(r => r.retenu);
    if (!bon) rates++;
    console.log(`${bon ? 'bon  ' : 'RATÉ '} ${id}, quartier au hasard : ${R.length} essais, encore là à 6 s ${la.toFixed(1)} % (${(repere + 1.5).toFixed(1)} % permis : la petite voiture et 1,5), à 10 s ${((100 * jamais.length) / R.length).toFixed(1)} %`);
    if (DETAIL) console.log('         jamais repartis : ' + jamais.map(r => `${r.k} (${r.essais} manœuvres, arrêt ${r.arret.toFixed(1)} s)`).join(', '));
  }
  if (!tous.length) continue;
  const lents = tous.filter(r => r.long).length,
    fautes = tous.filter(r => r.faute).length,
    ok = !fautes && lents <= 0.01 * tous.length;
  if (!ok) rates++;
    console.log(`${ok ? 'bon  ' : 'RATÉ '} ${id} : ${tous.length} essais, ${lents} de plus de 6 s (1 % permis), ${fautes} jamais dégagés, volant retenu ou mur traversé (0 permis)`);
}
console.log(rates ? rates + ' échec(s)' : 'Tout est bon.');
process.exitCode = rates ? 1 : 0;
