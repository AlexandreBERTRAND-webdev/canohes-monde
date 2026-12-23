// Contre-essai « laisse-moi rouler où je veux » : node v2/essais/test_liberte.mjs <dossier de blocs> [...] [--essais=60] [--graine=1] [--vehicule=citadine] [--cas=traverse,bout,...] [--vehicules=<autre dossier vehicules>] [--detail]
// Chaque scène est jouée deux fois avec les mêmes gestes : avec l'aide, puis avec une voiture témoin sans aide du tout. Tant qu'aucun mur n'est touché ni tout près,
// l'aide ne doit rien changer au chemin choisi, et ne presque rien coûter en vitesse, quand le joueur quitte sa route.
//   traverse : il coupe la route de biais, mains lâchées        trottoir : il longe la route sur le bord, mains lâchées
//   bout     : la route s'arrête, il continue tout droit         tapote   : petits appuis pour sortir de la route
//   rate     : dans un virage, il va tout droit ou de l'autre côté       herbe : il quitte la route à 90 km/h, et on regarde s'il est freiné par le terrain
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { ouvreMonde } from './monde_node.mjs';

const args = process.argv.slice(2),
  opt = (n, d) => args.find(v => v.startsWith(`--${n}=`))?.split('=')[1] ?? d,
  DETAIL = args.includes('--detail'),
  SRC = resolve(opt('vehicules', join(dirname(fileURLToPath(import.meta.url)), '../jeu/src/vehicules'))),
  charge = f => import(pathToFileURL(join(SRC, f)).href);
const { creeVoiture } = await charge('physique.js'),
  { creeConducteur } = await charge('conducteur.js'),
  { fiche } = await charge('catalogue.js');
let graine = +opt('graine', 1) * 7919 + 17;
const alea = () => (graine = (graine * 1664525 + 1013904223) >>> 0) / 4294967296,
  tour = a => Math.atan2(Math.sin(a), Math.cos(a)),
  pc = (n, d) => ((100 * n) / Math.max(1, d)).toFixed(0) + ' %',
  quantile = (L, q) => [...L].sort((a, b) => a - b)[Math.min(L.length - 1, Math.floor(L.length * q))] ?? 0;
const { J, va, blocs } = await ouvreMonde(args.filter(a => !a.startsWith('--'))),
  M = J.monde,
  F = fiche(opt('vehicule', 'citadine')),
  DT = 1 / 60;

/** Joue une scène. geste(t, e) → dir. Rend la trace, une position par image, et s'arrête au premier mur. */
function joue(p, v0, geste, duree, aide, vmax = 90) {
  const V = creeVoiture(M),
    C = creeConducteur(M, V),
    e = V.etat,
    T = [];
  V.regle(F);
  V.pose(p.x, p.y, p.cap, v0, p.z);
  for (let t = 0; t < duree; t += DT) {
    if (!M.blocEn(e.x, e.y)) break;
    const cmd = C.maj(DT, { gaz: 1, frein: 0, dir: geste(t, e, C), main: 0 }, { vmax, aide }, false);
    for (let s = 0; s < 2; s++) V.pas(cmd, C.aide());
    T.push({ t, x: e.x, y: e.y, cap: e.cap, v: e.v, route: e.surRoute, conseil: C.etat.vAide, mur: C.etat.mur ?? 99, sol: e.surface.nom, suit: C.etat.suit, eau: e.enEau });
    if (e.contact > 0 || e.enEau > 0) break;
  }
  return T;
}
/** Une route au hasard, un point dessus, et sa largeur. */
async function route(filtre = () => true) {
  for (let k = 0; k < 60; k++) {
    const cle = blocs[Math.floor(alea() * blocs.length)],
      [i, j] = cle.split('_').map(Number);
    await va((i + 0.5) * 2000, (j + 0.5) * 2000);
    const R = (M.blocs.get(cle)?.meta?.routes || []).filter(r => r.n < 5 && r.niv === 0 && r.cum.at(-1) > 15 && filtre(r)),
      r = R[Math.floor(alea() * R.length)];
    if (r) return r;
  }
}
const point = (r, i, u) => {
  const p = r.p,
    m = k => p[i * 3 + k] + (p[i * 3 + 3 + k] - p[i * 3 + k]) * u;
  return { x: m(0), y: m(1), z: m(2), cap: Math.atan2(p[i * 3 + 4] - p[i * 3 + 1], p[i * 3 + 3] - p[i * 3]) };
};
/** Rien à toucher devant, dans cette direction. */
const degage = (p, cap, d) => {
  for (let s = 0; s <= d; s += 1) for (const l of [-1.5, 0, 1.5]) if (!M.blocEn(p.x + Math.cos(cap) * s, p.y + Math.sin(cap) * s) || M.obstacleEn(p.x + Math.cos(cap) * s - Math.sin(cap) * l, p.y + Math.sin(cap) * s + Math.cos(cap) * l) || M.natureEn(p.x + Math.cos(cap) * s, p.y + Math.sin(cap) * s) === 13) return false;
  return true;
};
const decale = (p, cap, av, lat) => ({ ...p, x: p.x + Math.cos(cap) * av - Math.sin(cap) * lat, y: p.y + Math.sin(cap) * av + Math.cos(cap) * lat });

/** Il garde la main sur le volant et vise ce cap. */
const tient = cap => (t, e) => {
  const u = tour(cap - e.cap) * 4;
  return Math.sign(u) * Math.min(1, Math.max(0.08, Math.abs(u)));
};

const SCENES = {
  async traverse(k) {
    const r = await route(),
      i = Math.floor(alea() * (r.p.length / 3 - 1)),
      p = point(r, i, alea()),
      a = [20, 35, 50, 65][k % 4] * (alea() < 0.5 ? 1 : -1),
      cap = p.cap + (alea() < 0.5 ? 0 : Math.PI) + (a * Math.PI) / 180;
    if (!degage(p, cap, 45)) return null;
    return { p: { ...p, cap }, v0: [6, 12, 20][k % 3], geste: () => 0, nom: `${Math.abs(a)}°`, duree: 2.5 };
  },
  async trottoir(k) {
    const r = await route(r => r.l > 4 && r.n < 4 && r.cum.at(-1) > 45),
      p = point(r, 0, 0.02),
      bord = r.l / 2 + [-0.3, 0.4, 1.2, 2][k % 4],
      q = decale(p, p.cap, 0, alea() < 0.5 ? bord : -bord);
    for (let i = 0; i < r.cum.length - 1 && r.cum[i] < 45; i++) if (Math.abs(tour(point(r, i, 0).cap - p.cap)) > 0.06) return null;
    if (!degage(q, p.cap, 40)) return null;
    return { p: { ...q, z: M.hauteurEn(q.x, q.y, p.z) }, v0: [4, 9, 15][k % 3], geste: () => 0, nom: `${(bord - r.l / 2).toFixed(1)} m du bord`, duree: 2.5 };
  },
  async bout() {
    const r = await route(),
      fin = alea() < 0.5 ? 0 : r.p.length / 3 - 2,
      p = point(r, fin, fin ? 1 : 0),
      cap = p.cap + (fin ? 0 : Math.PI);
    if (r.s && (r.s > 0) !== !!fin) return null;
    if (M.routeEn(p.x + Math.cos(cap) * 5, p.y + Math.sin(cap) * 5, p.z, 2, w => w !== r) || !degage(p, cap, 45)) return null;
    const c = creeConducteur(M, creeVoiture(M)).guide.suites(r, fin ? 1 : 0).filter(v => v.r !== r).length,
      d = Math.min(25, r.cum.at(-1) - 1),
      s = fin ? r.cum.at(-1) - d : d;
    let i = 0;
    while (i < r.cum.length - 2 && r.cum[i + 1] < s) i++;
    const q = point(r, i, (s - r.cum[i]) / Math.max(0.01, r.cum[i + 1] - r.cum[i]));
    // croisement en T : il tient le volant droit ; vrai bout : mains lâchées
    return { p: { ...q, cap: q.cap + (fin ? 0 : Math.PI) }, v0: 14, geste: c ? tient(cap) : () => 0, nom: c ? 'croisement en T' : 'vrai bout', duree: 4 };
  },
  async tapote(k) {
    // sur une ligne droite : tourner n'y sert qu'à s'en aller
    const r = await route(r => r.l > 4 && r.cum.at(-1) > 100),
      p = point(r, 0, 0.02),
      cote = k % 2 ? 1 : -1;
    if (r.s < 0) return null;
    for (let i = 0; i < r.cum.length - 1 && r.cum[i] < 130; i++) if (Math.abs(tour(point(r, i, 0).cap - p.cap)) > 0.06) return null;
    if (!degage(decale(p, p.cap, 10, cote * 4), p.cap + cote * 0.3, 40)) return null;
    const appui = [0.12, 0.2, 0.3][k % 3];
    return { p, v0: [6, 12, 20][Math.floor(k / 3) % 3], geste: t => (t % (appui + 0.7) < appui ? cote : 0), nom: `appuis de ${appui} s`, duree: 7 };
  },
  async rate(k) {
    const r = await route(r => r.cum.at(-1) > 60);
    let mieux = null;
    for (let i = 1; i < r.p.length / 3 - 1; i++) {
      const d = tour(point(r, i, 0).cap - point(r, i - 1, 0).cap);
      if (r.cum[i] > 30 && Math.abs(d) > 0.25 && (!mieux || Math.abs(d) > Math.abs(mieux.d))) mieux = { i, d };
    }
    if (!mieux) return null;
    const { i, d } = mieux,
      s = r.cum[i] - 30;
    let j = 0;
    while (r.cum[j + 1] < s) j++;
    const p = point(r, j, (s - r.cum[j]) / Math.max(0.01, r.cum[j + 1] - r.cum[j])),
      q = point(r, i - 1, 1),
      cap = q.cap - Math.sign(d) * 0.15; // il vise tout droit, un peu à l'opposé du virage
    if (!degage(q, cap, 45)) return null;
    return { p, v0: 20, geste: tient(cap), nom: `virage de ${((Math.abs(d) * 180) / Math.PI / 20).toFixed(0) * 20}°`, duree: 4 };
  },
  async herbe(k) {
    const r = await route(),
      i = Math.floor(alea() * (r.p.length / 3 - 1)),
      p = point(r, i, alea()),
      cap = p.cap + (alea() < 0.5 ? 1 : -1) * 0.7;
    if (!degage(p, cap, 90)) return null;
    return { p: { ...p, cap }, v0: 25, geste: () => 0, nom: M.routeEn(p.x, p.y) ? 'à 90 km/h' : '', duree: 4 };
  },
};

let rate = false;
for (const cas of opt('cas', Object.keys(SCENES).join()).split(',')) {
  const G = new Map();
  for (let k = 0, fait = 0; k < +opt('essais', 60) * 12 && fait < +opt('essais', 60); k++) {
    const s = await SCENES[cas](k);
    if (!s) continue;
    fait++;
    const A = joue(s.p, s.v0, s.geste, s.duree, true),
      B = joue(s.p, s.v0, s.geste, s.duree, false),
      n = Math.min(A.length, B.length);
    let vPerdue = 0,
      vMin = 99,
      ou = '',
      devie = 0,
      suit = 0,
      suitHors = 0;
    for (let i = 0; i < n; i++) {
      if (A[i].mur < 99) break; // un mur devant : l'aide a le droit de lever le pied
      const p = B[i].v - A[i].v;
      if (p > vPerdue) ((vPerdue = p), (ou = `${A[i].x.toFixed(0)}:${A[i].y.toFixed(0)}:${A[i].cap.toFixed(2)} à ${A[i].t.toFixed(1)} s, conseil ${(A[i].conseil * 3.6).toFixed(0)}, ${A[i].sol}`));
      vMin = Math.min(vMin, A[i].v);
      devie = Math.max(devie, Math.abs(tour(A[i].cap - B[i].cap)));
      if (A[i].suit) (suit++, A[i].route || suitHors++);
    }
    const sorti = T => T.findIndex(q => !q.route),
      dehors = T => T.at(-1) && !T.at(-1).route,
      q = { vPerdue, vMin, ou, devie, suit, suitHors, n, sortA: sorti(A), sortB: sorti(B), finA: dehors(A), finB: dehors(B), v3: B[Math.min(n - 1, 180)]?.v ?? 0, vf: A[Math.min(n - 1, 180)]?.v ?? 0, s, solB: B[Math.min(n - 1, 180)]?.sol };
    (G.get(s.nom) || G.set(s.nom, []).get(s.nom)).push(q);
  }
  for (const [nom, L] of [...G].sort()) {
    const P = L.map(q => q.vPerdue * 3.6);
    console.log(
      `${cas.padEnd(9)} ${nom.padEnd(20)} ${String(L.length).padStart(3)} scènes | vitesse perdue à cause de l'aide : médiane ${quantile(P, 0.5).toFixed(0)}, 9 sur 10 ${quantile(P, 0.9).toFixed(0)}, pire ${Math.max(...P).toFixed(0)} km/h` +
        ` | chemin dévié de plus de 6° : ${pc(L.filter(q => q.devie > 0.1).length, L.length)} | sort de la route ${pc(L.filter(q => q.sortA >= 0).length, L.length)} (témoin ${pc(L.filter(q => q.sortB >= 0).length, L.length)})` +
        ` | vitesse au bout de 3 s ${(3.6 * quantile(L.map(q => q.vf), 0.5)).toFixed(0)} km/h (témoin ${(3.6 * quantile(L.map(q => q.v3), 0.5)).toFixed(0)}, le plus lent ${(3.6 * Math.min(...L.map(q => q.v3))).toFixed(0)})`,
    );
    // jamais freiné hors de la route ; et il sort presque aussi souvent que sans aide (un coup de volant de 0,12 s est trop court pour promettre plus)
    const part = f => L.filter(f).length / L.length,
      freine = /traverse|trottoir|herbe/.test(cas) && quantile(P, 0.5) > 3,
      retient = part(q => q.sortA >= 0) < part(q => q.sortB >= 0) * (nom.includes('0.12') ? 0.5 : 0.8);
    if (L.length > 7 && (freine || retient)) (console.log(`      ECHEC : ${freine ? 'l’aide le freine' : 'l’aide l’empêche de sortir de la route'}`), (rate = true));
    if (DETAIL) for (const q of [...L].sort((a, b) => b.vPerdue - a.vPerdue).slice(0, 4)) console.log(`      -${(q.vPerdue * 3.6).toFixed(0)} km/h, dévié ${((q.devie * 180) / Math.PI).toFixed(0)}°, départ ${q.s.p.x.toFixed(0)}:${q.s.p.y.toFixed(0)}:${q.s.p.cap.toFixed(2)} v0 ${(q.s.v0 * 3.6).toFixed(0)} | ${q.ou}`);
  }
}
if (rate) process.exitCode = 1;
