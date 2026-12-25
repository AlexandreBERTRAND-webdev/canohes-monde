// Preuve par simulation du pilote automatique, sans rendu :
//   node v2/essais/test_autopilote.mjs <donnees> <blocs> [--trajets=30] [--trafic] [--ips=60] [--allure=tortue,lievre,fusee]
//        [--graine=1] [--detail] [--pires] [--seul=nom] [--divers]
// <donnees> : dossier qui contient reseau.bin ; <blocs> : dossier des blocs calculés (d.bin).
// Le vrai monde.js, le vrai réseau et le vrai pilote tournent dans Node ; seuls le travailleur et fetch sont remplacés.
// Là où un bloc manque, on roule quand même et ces kilomètres sont comptés « non vérifiés sur la chaussée ». Il faut pourtant à peu près tout le département
// (les d.bin du site suffisent, 900 Mo) : le réseau ferme les routes qui sortent des blocs, et avec quelques blocs seulement aucun trajet n'existe.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const A = process.argv.slice(2),
  opt = Object.fromEntries(
    A.filter(a => a.startsWith('--')).map(a => {
      const [k, v] = a.slice(2).split('=');
      return [k, v ?? true];
    }),
  ),
  [DON, BLOCS] = A.filter(a => !a.startsWith('--'));
const SRC = join(dirname(dirname(fileURLToPath(import.meta.url))), 'jeu', 'src'),
  mod = p => import(pathToFileURL(join(SRC, p)).href);
const graine = s => () => {
  s |= 0;
  s = (s + 0x6d2b79f5) | 0;
  let t = Math.imul(s ^ (s >>> 15), 1 | s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
Math.random = graine(+(opt.graine || 1) + 77); // hasard reproductible, trafic compris
const { ouvre, routes, estRef, TAB: TABLEAUX } = await mod('noyau/decode.js');
const ecart = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

// ── remplaçants du navigateur ──
let temps = 0;
const LATENCE = 1500,
  courrier = [], // un bloc met 1,5 s (temps simulé) à arriver
  arrives = new Set();
const listeBlocs = {};
if (BLOCS) for (const d of readdirSync(BLOCS)) if (existsSync(join(BLOCS, d, 'd.bin'))) listeBlocs[d] = 0;
const cache = new Map();
/** Ce que le pilote lit d'un bloc : relief, natures du sol, obstacles, parkings et routes ; les autres tableaux sont laissés de côté. */
function range(entete, tab) {
  const e = { v: 2, routes: entete.routes, villes: entete.villes },
    refs = [];
  for (const k of ['ter', 'sol', 'occ', 'pkz'])
    if (entete[k]) {
      e[k] = { ...entete[k] };
      for (const [n, v] of Object.entries(e[k])) if (estRef(v)) refs.push([e[k], n, tab(v)]);
    }
  const pas = A => Math.ceil(A.byteLength / 4) * 4,
    T = new Uint8Array(refs.reduce((n, q) => n + pas(q[2]), 0));
  let o = 0;
  for (const [objet, n, A] of refs) {
    T.set(new Uint8Array(A.buffer, A.byteOffset, A.byteLength), o);
    objet[n] = [o, A.length, Object.keys(TABLEAUX).find(k => A instanceof TABLEAUX[k])];
    o += pas(A);
  }
  return { entete: e, tampon: T.buffer };
}
globalThis.__TRAVAILLEUR__ = 'travailleur.js';
globalThis.location = { href: 'http://essai/', search: '' };
globalThis.fetch = async u => {
  if (String(u).endsWith('blocs.json')) return { ok: true, json: async () => ({ bases: ['blocs/'], blocs: listeBlocs }) };
  const b = readFileSync(join(DON, 'reseau.bin'));
  return { ok: true, body: null, arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) };
};
globalThis.DecompressionStream = undefined;
globalThis.Worker = class {
  postMessage(m) {
    if (m?.annule) return; // demande annulée : rien à faire
    if (!m || !m.url) throw new Error('travailleur du réseau : décodage direct');
    courrier.push({
      quand: temps + LATENCE,
      cle: decodeURIComponent(new URL(m.url).pathname).split('/').at(-2),
      envoie: () => {
        const c = decodeURIComponent(new URL(m.url).pathname).split('/').at(-2),
          leger = !m.url.endsWith('d.bin'); // ni la version du lointain, ni le détail de près : sans rendu, ils ne servent à rien
        try {
          if (leger) throw new Error('léger ignoré');
          let r = cache.get(c);
          if (!r) {
            const u = gunzipSync(readFileSync(join(BLOCS, c, 'd.bin'))),
              { entete, tab } = ouvre(u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength));
            routes(entete, tab);
            r = range(entete, tab);
            cache.set(c, r);
            if (cache.size > 60) cache.delete(cache.keys().next().value);
          }
          // les routes repassent en mètres de bloc : le jeu les remplace par des mètres Lambert, il lui en faut donc des neuves à chaque fois
          this.onmessage({ data: { id: m.id, entete: { ...r.entete, routes: r.entete.routes.map(q => ({ ...q })) }, tampon: r.tampon, relief: [], couches: [] } });
        } catch (e) {
          this.onmessage({ data: { id: m.id, erreur: e.message } });
        }
      },
    });
  }
  terminate() {}
};
const avertir = console.warn;
console.warn = (...a) => {
  const t = a.join(' ');
  if (!/léger|réseau : décodage/.test(t)) avertir(...a);
};

// ── jeu réduit : bus, monde, réseau, pilote (et trafic) ──
const [{ bus }, monde, reseau, pilote, trafic, THREE] = await Promise.all([
  mod('noyau/bus.js'),
  mod('noyau/monde.js'),
  mod('conduite/reseau.js'),
  mod('conduite/autopilote.js'),
  mod('conduite/trafic.js'),
  import(pathToFileURL(join(SRC, '../node_modules/three/build/three.module.js')).href),
]);
const J = {
  bus: bus(),
  options: { vmax: 130, trafic: !!opt.trafic },
  charge: true, // un bloc se construit d'un coup
  entrees: { gaz: 0, frein: 0, dir: 0, monte: 0, main: 0, klaxon: 0 },
  auto: {},
  scene: new THREE.Scene(),
  qualite: { niveau: 2, tactile: false, ombres: false, rayon: 700, rayonLeger: 0 },
  joueur: { mode: 'voiture', x: 0, y: 0, z: 0, cap: 0, v: 0, dir: 0 },
};
// Relief grossier de tout le département, pour les essais de l'avion : lointain.bin des données communes, s'il est là
const RELIEF = join(DON, 'lointain.bin');
if (opt.divers && existsSync(RELIEF)) {
  const { decode, dans, lis } = await mod('rendu/lointain_donnees.js'),
    u = gunzipSync(readFileSync(RELIEF)),
    brut = u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength),
    lj = new DataView(brut).getUint32(0, true),
    entete = JSON.parse(new TextDecoder().decode(new Uint8Array(brut, 4, lj))),
    base = Math.ceil((4 + lj) / 4) * 4,
    TAB = { i8: Int8Array, u8: Uint8Array, i16: Int16Array, u16: Uint16Array, i32: Int32Array, u32: Uint32Array, f32: Float32Array },
    tab = q => new TAB[q[2]](brut, base + q[0], q[1]),
    pres = decode(entete.pres, tab),
    loin = decode(entete.loin, tab);
  J.lointain = { solEn: (x, y) => (dans(pres, x, y) ? lis(pres, x, y) : dans(loin, x, y) ? lis(loin, x, y) : undefined) };
}
await monde.init(J);
reseau.init(J);
await J.reseau.charge;
if (!J.reseau.pret) throw new Error('réseau illisible');
pilote.init(J);
if (opt.trafic && trafic.init) trafic.init(J);
const R = J.reseau.R,
  S = J.joueur;

const patiente = async ms => {
  const fin = temps + ms;
  while (temps < fin) {
    temps += 50;
    await livre();
    J.monde.maj(0.05, temps);
  }
};
async function livre() {
  let n = 0;
  for (let i = 0; i < courrier.length; i++)
    if (courrier[i].quand <= temps) {
      const c = courrier.splice(i--, 1)[0];
      c.envoie();
      arrives.add(c.cle);
      n++;
    }
  if (!n) return;
  // Le jeu construit un bloc par étapes et sur l'heure vraie ; l'essai, lui, va cent fois plus vite que l'heure. On le laisse donc finir les blocs arrivés avant de reprendre la route.
  for (let k = 0; k < 2000; k++) {
    await new Promise(r => setTimeout(r, 1));
    J.monde.maj(0, temps);
    if (![...J.monde.blocs.values()].some(b => arrives.has(b.cle) && !b.pret && !b.mort)) break;
  }
  arrives.clear();
}

// ── un trajet : la mesure est dans conduite/banc.js, la même que dans le jeu ──
const { mesureTrajet, ligne, bilan, trajetsNommes } = await mod('conduite/banc.js');
const hote = {
  heure: () => temps,
  patiente,
  detail: opt.detail ? t => console.log('   ' + t) : undefined,
  async avance(dt) {
    temps += dt * 1000;
    await livre();
    J.monde.maj(dt, temps);
    if (opt.trafic) trafic.maj(J, dt, temps);
    J.entrees.gaz = J.entrees.frein = J.entrees.dir = 0;
    pilote.maj(J, dt, temps);
  },
};
const V = Object.fromEntries(R.villes.map(v => [v[0], { x: v[1], y: v[2] }]));

const h = graine(+(opt.graine || 1)),
  auHasard = () => {
    for (;;) {
      const e = Math.floor(h() * R.ne);
      if (!(R.drap[e] & 4) && R.nat[e] === 0 && R.L[e] > 20) {
        const i = R.D[e] + 1;
        return {
          x: (R.PX[i] + R.PX[i - 1]) / 2,
          y: (R.PY[i] + R.PY[i - 1]) / 2,
          cap:
            Math.atan2(R.PY[i] - R.PY[i - 1], R.PX[i] - R.PX[i - 1]) +
            ((h() < 0.5 && R.sens[e] === 1) || R.sens[e] === 0 ? Math.PI : 0) +
            (h() - 0.5) * 0.3,
        };
      }
    }
  };
if (opt.divers) {
  await (
    await import('./test_autopilote_divers.mjs')
  ).essaie({ J, R, V, h, opt, patiente, livre, auHasard, pilote, trafic, horloge: { lit: () => temps, avance: ms => (temps += ms) } });
  process.exit(process.exitCode || 0);
}
const T0 = trajetsNommes(R);
for (let i = 0; i < +(opt.trajets ?? 30); i++) {
  let dep, arr, d;
  do {
    dep = auHasard();
    arr = auHasard();
    d = Math.hypot(dep.x - arr.x, dep.y - arr.y);
  } while (d > 45000 || d < 2000);
  T0.push({ nom: `hasard ${i + 1}`, dep, arr });
}
const T = opt.seul ? T0.filter(t => t.nom.includes(opt.seul)) : T0;
let mauvais = 0;
for (const allure of opt.allure ? opt.allure.split(',') : ['tortue', 'lievre', 'fusee']) {
  console.log(`\n== ${allure} ==`);
  const res = [];
  for (const t of T) {
    const t0 = performance.now(),
      M = await mesureTrajet(J, hote, { ...t, allure, ips: +(opt.ips || 60), minutes: +opt.minutes || 0 });
    res.push(M);
    if (!M.arrive) mauvais++;
    if (opt.detail || res.length <= 9 || !M.arrive)
      console.log(ligne(M, opt.detail), `[${((performance.now() - t0) / 1000).toFixed(0)} s de calcul]`);
  }
  if (opt.pires)
    for (const [k, l] of [
      ['lat', 'pire'],
      ['latMax', 'ouLat'],
      ['wCam', 'ouCam'],
      ['saut', 'ouSaut'],
      ['hors', ''],
      ['contact', ''],
      ['bouchon', ''],
    ]) {
      const m = res.reduce((a, b) => ((b[k] || 0) > (a[k] || 0) ? b : a));
      console.log('  pire', k, m[k], m.nom, m[l] || '');
    }
  console.log(bilan(allure, res));
}
process.exitCode = mauvais ? 1 : 0;
