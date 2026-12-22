// Preuve par simulation du pilote automatique, sans rendu :
//   node v2/essais/test_autopilote.mjs <donnees> <blocs> [--trajets=30] [--trafic] [--ips=60] [--accelere|--normal]
//        [--graine=1] [--detail] [--pires] [--seul=nom] [--divers] [--mnt=fichier]
// <donnees> : dossier qui contient reseau.bin ; <blocs> : dossier des blocs calculés (d.bin).
// Le vrai monde.js, le vrai réseau et le vrai pilote tournent dans Node ; seuls le travailleur et fetch sont remplacés.
// Là où un bloc manque, on roule quand même et ces kilomètres sont comptés « non vérifiés sur la chaussée ».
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
const ecart = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

// ── remplaçants du navigateur ──
let temps = 0;
const LATENCE = 1500,
  courrier = []; // un bloc met 1,5 s (temps simulé) à arriver
const listeBlocs = {};
if (BLOCS) for (const d of readdirSync(BLOCS)) if (existsSync(join(BLOCS, d, 'd.bin'))) listeBlocs[d] = 0;
const cache = new Map();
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
    if (!m || !m.url) throw new Error('travailleur du réseau : décodage direct');
    courrier.push({
      quand: temps + LATENCE,
      envoie: () => {
        const c = decodeURIComponent(new URL(m.url).pathname).split('/').at(-2),
          leger = m.url.endsWith('l.bin');
        try {
          if (leger) throw new Error('léger ignoré');
          let r = cache.get(c);
          if (!r) {
            const u = gunzipSync(readFileSync(join(BLOCS, c, 'd.bin'))),
              brut = u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength),
              lj = new DataView(brut).getUint32(0, true);
            r = { json: new TextDecoder().decode(new Uint8Array(brut, 4, lj)), tampon: brut.slice(Math.ceil((4 + lj) / 4) * 4) };
            cache.set(c, r);
            if (cache.size > 60) cache.delete(cache.keys().next().value);
          }
          const entete = JSON.parse(r.json);
          entete.tuiles = {};
          this.onmessage({ data: { id: m.id, entete, tampon: r.tampon, relief: [] } });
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
  charge: false,
  entrees: { gaz: 0, frein: 0, dir: 0, monte: 0, main: 0, klaxon: 0 },
  auto: {},
  scene: new THREE.Scene(),
  qualite: { niveau: 2, tactile: false, ombres: false, rayon: 700, rayonLeger: 0 },
  joueur: { mode: 'voiture', x: 0, y: 0, z: 0, cap: 0, v: 0, dir: 0 },
};
// Relief grossier de tout le département (essais de l'avion) : --mnt=fichier, 1200 x 720 altitudes au pas de 100 m, coin nord-ouest 600000, 6206000
if (opt.mnt) {
  const b = readFileSync(opt.mnt),
    M = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)),
    lis = (i, j) => Math.max(0, M[Math.min(719, Math.max(0, j)) * 1200 + Math.min(1199, Math.max(0, i))]);
  const solEn = (x, y) => {
    const u = (x - 600000) / 100 - 0.5,
      v = (6206000 - y) / 100 - 0.5,
      i = Math.floor(u),
      j = Math.floor(v),
      a = u - i,
      c = v - j;
    return (lis(i, j) * (1 - a) + lis(i + 1, j) * a) * (1 - c) + (lis(i, j + 1) * (1 - a) + lis(i + 1, j + 1) * a) * c;
  };
  J.lointain = { solEn };
}
await monde.init(J);
reseau.init(J);
await J.reseau.charge;
if (!J.reseau.pret) throw new Error('réseau illisible');
pilote.init(J);
if (opt.trafic && trafic.init) trafic.init(J);
const R = J.reseau.R,
  S = J.joueur;
const { voie, lit } = await mod('conduite/fil.js');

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
      n++;
    }
  if (n) {
    await null;
    await null;
    await new Promise(r => setImmediate(r));
  }
}

// ── un trajet ──
async function trajet(nom, dep, arr, rapide) {
  J.auto.arrete({ net: true });
  J.monde.vise = null;
  Object.assign(S, { x: dep.x, y: dep.y, z: undefined, v: 0, cap: dep.cap ?? 0 });
  const p = J.reseau.plusProche(dep.x, dep.y, { boucle: true });
  S.x = p.x;
  S.y = p.y;
  S.cap = dep.cap ?? p.cap + (p.sens < 0 ? Math.PI : 0);
  await patiente(4000);
  S.z = J.monde.hauteurEn(S.x, S.y);
  if (!Number.isFinite(S.z)) S.z = R.Z[R.A[p.e]];
  let arrive = false;
  const oter = J.bus.ecoute('arrivee', () => {
    arrive = true;
  });
  const ips = +(opt.ips || 60),
    dt = 1 / ips;
  if (!J.auto.lance({ destination: { nom, x: arr.x, y: arr.y }, rapide })) {
    oter();
    return { nom, arrive: false, raison: 'pas de route' };
  }
  const F = () => J.auto.voiture.P.fil,
    long0 = F().longueur,
    M = {
      nom,
      km: long0 / 1000,
      arrive: false,
      min: 0,
      hors: 0,
      coin: 0,
      verif: 0,
      m: 0,
      lat: 0,
      aMax: 0,
      fMax: 0,
      latMax: 0,
      sec: 0,
      wMax: 0,
      wCam: 0,
      saut: 0,
      arret: 0,
      demi: 0,
      sensInterdit: 0,
      contact: 0,
      pire: null,
    };
  const arcs = F().arcs;
  for (let i = 1; i < arcs.length; i++) if (arcs[i] === (arcs[i - 1] ^ 1)) M.demi++;
  for (const a of arcs) if (!R.ouvert[a]) M.sensInterdit++;
  let t0 = temps,
    v0 = 0,
    a0 = 0,
    cap0 = S.cap,
    x0 = S.x,
    y0 = S.y,
    z0 = S.z,
    n = 0,
    w0 = 0,
    im = 0,
    camera = S.cap,
    regard0 = null;
  const limite = temps + (opt.minutes ? +opt.minutes : rapide ? 45 : 200) * 60000;
  while (!arrive && temps < limite && J.auto.actif) {
    temps += dt * 1000;
    await livre();
    J.monde.maj(dt, temps);
    if (opt.trafic && trafic.maj) trafic.maj(J, dt, temps);
    J.entrees.gaz = J.entrees.frein = J.entrees.dir = 0;
    pilote.maj(J, dt, temps);
    if (!J.auto.actif) break;
    const a = (S.v - v0) / dt,
      ds = Math.hypot(S.x - x0, S.y - y0),
      w = ecart(cap0, S.cap) / dt;
    M.m += ds;
    if (ds > S.v * dt * 1.6 + 0.4) {
      M.saut++;
      M.ouSaut = [S.x | 0, S.y | 0, 's', J.auto.voiture.P.s | 0, 'ds', ds.toFixed(2)];
    }
    im++;
    if (im > 30) {
      M.aMax = Math.max(M.aMax, a);
      M.fMax = Math.min(M.fMax, a);
      M.sec = Math.max(M.sec, (Math.abs(a - a0) / dt) * (Math.abs(a) < 12 ? 1 : 0));
    }
    if (Math.abs(w * S.v) > M.latMax) {
      M.latMax = Math.abs(w * S.v);
      M.ouLat = [S.x | 0, S.y | 0, 's', J.auto.voiture.P.s | 0, 'v', +S.v.toFixed(1), 'dep', +J.auto.voiture.P.dep.toFixed(2)];
    }
    M.wMax = Math.max(M.wMax, Math.abs(w));
    {
      const g = J.auto.regard;
      if (g && im > 5) {
        const c0 = camera;
        camera += ecart(camera, g.cap) * Math.min(1, dt * 3.5);
        const wc = Math.abs(camera - c0) / dt;
        if (im > 90 && wc > M.wCam) {
          M.wCam = wc;
          M.ouCam = [S.x | 0, S.y | 0, 'v', S.v | 0];
        }
      }
    }
    if (S.v < 0.3) M.arret += dt;
    w0 = w;
    if (n++ % Math.max(1, Math.round(ips / 15)) === 0) {
      const b = J.monde.blocEn(S.x, S.y);
      if (b) {
        M.verif += dt * Math.round(ips / 15) * S.v;
        const q = J.monde.routeEn(S.x, S.y, S.z, 0, r => r.n < 6);
        if (!q) {
          M.hors += dt * Math.round(ips / 15);
          if (opt.detail && M.hors < 3)
            console.log(
              '   hors chaussée',
              S.x.toFixed(1),
              S.y.toFixed(1),
              'z',
              S.z.toFixed(1),
              'v',
              S.v.toFixed(1),
              's',
              J.auto.voiture.P.s.toFixed(0),
            );
        } else {
          const c = Math.cos(S.cap),
            s = Math.sin(S.cap);
          let dehors = false;
          for (const [u, l] of [
            [2, 0.85],
            [2, -0.85],
            [-2, 0.85],
            [-2, -0.85],
          ])
            if (!J.monde.routeEn(S.x + c * u - s * l, S.y + s * u + c * l, S.z, 0)) dehors = true;
          if (dehors) M.coin += dt * Math.round(ips / 15);
        }
      }
      const f = F(),
        k = f.arcs[f.rang[Math.min(f.n - 1, Math.floor(J.auto.voiture.P.s / 1.5))]],
        e = k >> 1,
        pr = J.reseau.projette(e, S.x, S.y);
      if (pr && pr.s > 25 && pr.s < R.L[e] - 25 && f.longueur - J.auto.voiture.P.s > 40 && J.auto.voiture.P.s > 40) {
        const d = voie(R, k).dec,
          l = k & 1 ? pr.lateral : -pr.lateral,
          ec = Math.abs(l - d);
        if (ec > M.lat) {
          M.lat = ec;
          M.pire = [S.x | 0, S.y | 0];
        }
      }
      if (z0 !== undefined && b && Math.abs(S.z - z0) > Math.max(0.35, ds * Math.max(1, Math.round(ips / 15)) * 0.35)) M.marche = (M.marche || 0) + 1;
      z0 = S.z;
      if (opt.trafic && J.trafic.touche) {
        const o = J.trafic.touche(S.x, S.y, S.cap);
        if (o) {
          M.contact += dt * Math.round(ips / 15);
          if (opt.detail && o !== M.vu) {
            M.vu = o;
            const l = J.auto.voiture.P;
            console.log(
              '   contact',
              o.genre.id,
              S.x | 0,
              S.y | 0,
              's',
              l.s | 0,
              'v',
              S.v.toFixed(1),
              'autre v',
              o.v.toFixed(1),
              'écart cap',
              (ecart(S.cap, o.cap) * 57.3).toFixed(0),
              'dx',
              ((o.x - S.x) * Math.cos(S.cap) + (o.y - S.y) * Math.sin(S.cap)).toFixed(1),
              'dy',
              (-(o.x - S.x) * Math.sin(S.cap) + (o.y - S.y) * Math.cos(S.cap)).toFixed(1),
              'dep',
              o.dep.toFixed(2),
              'fige',
              o.fige.toFixed(1),
              'ignore',
              l.ignore.toFixed(1),
              'larg',
              R.larg[lit(l.fil, l.s).arc >> 1] / 10,
              'nat',
              R.nat[lit(l.fil, l.s).arc >> 1],
            );
          }
        }
      }
    }
    v0 = S.v;
    a0 = a;
    cap0 = S.cap;
    x0 = S.x;
    y0 = S.y;
  }
  oter();
  M.arrive = arrive;
  M.min = (temps - t0) / 60000;
  M.fin = Math.hypot(S.x - arr.x, S.y - arr.y);
  if (!arrive) M.raison = J.auto.actif ? 'temps dépassé' : 'pilote arrêté';
  return M;
}

// ── comptes rendus ──
const f0 = v => v.toFixed(0),
  f1 = v => v.toFixed(1),
  f2 = v => v.toFixed(2),
  ou = L => (opt.detail && L ? ` (${L.join(' ')})` : '');
function ligne(nom, M, secondes) {
  return [
    `${nom} : ${M.arrive ? 'arrivé' : 'ÉCHEC ' + M.raison}, ${f1(M.km)} km en ${f1(M.min)} min (${f0((M.m / M.min / 60) * 3.6)} km/h)`,
    `écart à la voie ${f2(M.lat)} m ${M.pire ? '(' + M.pire + ')' : ''}`,
    `hors chaussée ${f1(M.hors)} s (coin ${f1(M.coin)} s) sur ${f1(M.verif / 1000)} km vérifiés`,
    `accélération ${f1(M.aMax)} / ${f1(M.fMax)}, latérale ${f1(M.latMax)} m/s²${ou(M.ouLat)}`,
    `rotation ${f2(M.wMax)}, caméra ${f2(M.wCam)} rad/s${ou(M.ouCam)}`,
    `arrêts ${f0(M.arret)} s, sauts ${M.saut}, marches ${M.marche || 0}, demi-tours ${M.demi}, sens interdits ${M.sensInterdit}`,
    opt.trafic ? `contacts ${f1(M.contact)} s` : '',
    `[${f0(secondes)} s de calcul]`,
  ]
    .filter(Boolean)
    .join(', ');
}
function bilan(rapide, res) {
  const ok = res.filter(m => m.km !== undefined),
    max = k => Math.max(...ok.map(m => m[k] || 0)),
    som = k => ok.reduce((a, m) => a + (m[k] || 0), 0);
  return [
    `BILAN ${rapide ? 'accéléré' : 'normal'} : ${res.filter(m => m.arrive).length}/${res.length} arrivées`,
    `${f0(som('km'))} km en ${f0(som('min'))} min (${f0((som('km') / som('min')) * 60)} km/h)`,
    `écart maximal à la voie ${f2(max('lat'))} m`,
    `hors chaussée ${f1(som('hors'))} s (un coin dehors ${f1(som('coin'))} s) sur ${f0(som('verif') / 1000)} km vérifiés`,
    `accélération max ${f1(max('aMax'))}, freinage max ${f1(Math.min(...ok.map(m => m.fMax)))}, latérale max ${f1(max('latMax'))} m/s²`,
    `rotation max ${f2(max('wMax'))}, caméra ${f2(max('wCam'))} rad/s`,
    `sauts ${som('saut')} ; marches ${som('marche')} ; arrêts ${f0(som('arret'))} s`,
    `demi-tours ${som('demi')} ; sens interdits ${som('sensInterdit')}`,
    opt.trafic ? `contacts ${f1(som('contact'))} s` : '',
  ]
    .filter(Boolean)
    .join(' ; ');
}

// ── trajets : les cinq demandés, puis au hasard ──
const V = Object.fromEntries(R.villes.map(v => [v[0], { x: v[1], y: v[2] }])),
  NOMMES = [
    ['Canohès → plage de Canet', { x: 686576, y: 6172664 }, { x: 703600, y: 6177950 }],
    ['Perpignan → Font-Romeu', { x: 691280, y: 6177917 }, V['Font-Romeu-Odeillo-Via']],
    ['Collioure → Banyuls par la corniche', { x: 706936, y: 6158493 }, V['Banyuls-sur-Mer']],
    ['Prades → Vernet-les-Bains', V['Prades'], V['Vernet-les-Bains']],
    ['Canohès → Le Perthus', { x: 686576, y: 6172664 }, V['Le Perthus']],
  ];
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
let T = NOMMES.slice();
for (let i = 0; i < +(opt.trajets ?? 30); i++) {
  let a, b;
  do {
    a = auHasard();
    b = auHasard();
  } while (Math.hypot(a.x - b.x, a.y - b.y) > 45000 || Math.hypot(a.x - b.x, a.y - b.y) < 2000);
  T.push([`hasard ${i + 1}`, a, b]);
}
if (opt.seul) T = T.filter(t => t[0].includes(opt.seul));
let mauvais = 0;
for (const rapide of opt.accelere ? [true] : opt.normal ? [false] : [false, true]) {
  console.log(rapide ? '\n== automatique accélérée ==' : '\n== automatique normale ==');
  const res = [];
  for (const [nom, a, b] of T) {
    const t0 = performance.now(),
      M = await trajet(nom, a, b, rapide);
    res.push(M);
    if (!M.arrive) mauvais++;
    if (M.km === undefined) {
      console.log(nom, ': ', M.raison);
      continue;
    }
    if (opt.detail || res.length <= 5 || !M.arrive) console.log(ligne(nom, M, (performance.now() - t0) / 1000));
  }
  if (opt.pires)
    for (const k of ['lat', 'latMax', 'wCam', 'saut', 'hors']) {
      const m = res.reduce((a, b) => ((b[k] || 0) > (a[k] || 0) ? b : a));
      console.log('  pire', k, m[k], m.nom, k === 'lat' ? m.pire : k === 'wCam' ? m.ouCam : k === 'saut' ? m.ouSaut : m.ouLat);
    }
  console.log(bilan(rapide, res));
}
process.exitCode = mauvais ? 1 : 0;
