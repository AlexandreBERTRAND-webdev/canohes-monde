// Les autres voitures ne bloquent jamais le joueur : node v2/essais/test_doubler.mjs [--vehicule=citadine] [--detail]
// Sur une route plate, sans blocs, avec de fausses voitures qui ne réagissent pas (le pire cas) : il attend derrière, il contourne, il double, il est coincé entre plusieurs, une voiture bouche la ruelle.
import { creeVoiture } from '../jeu/src/vehicules/physique.js';
import { creeConducteur } from '../jeu/src/vehicules/conducteur.js';
import { creeRencontres } from '../jeu/src/vehicules/rencontres.js';
import { fiche } from '../jeu/src/vehicules/catalogue.js';

const args = process.argv.slice(2),
  opt = (n, d) => args.find(v => v.startsWith(`--${n}=`))?.split('=')[1] ?? d,
  DETAIL = args.includes('--detail'),
  F = fiche(opt('vehicule', 'citadine')),
  demi = F.long / 2;

/** Deux rectangles se touchent-ils ? (mêmes axes que le trafic du jeu) */
function mord(a, b) {
  for (const cap of [a.cap, a.cap + Math.PI / 2, b.cap, b.cap + Math.PI / 2]) {
    const c = Math.cos(cap),
      s = Math.sin(cap),
      r = q => (q.long * Math.abs(Math.cos(q.cap - cap)) + q.larg * Math.abs(Math.sin(q.cap - cap))) / 2;
    if (Math.abs((a.x - b.x) * c + (a.y - b.y) * s) >= r(a) + r(b)) return false;
  }
  return true;
}
const auto = (x, y, o = {}) => ({ x, y, z: 0, cap: 0, v: 0, long: 4.2, larg: 1.8, ...o });

// volant(t, e) → -1, 0 ou 1 ; mur(x, y) : la ruelle
function joue({ autres, v0 = 0, volant = () => 0, mur = () => false, duree = 14, but }) {
  const q = { r: { l: 7, n: 0, p: [0, 0, 0], cum: [0] }, d: 0, z: 0, cap: 0 },
    M = {
      blocEn: () => ({ cases: new Map(), meta: { routes: [] } }),
      existe: () => true,
      cle: () => '',
      obstacleEn: mur,
      routeEn: (x, y) => (mur(x, y) ? null : q),
      hauteurEn: () => 0,
      solEn: () => 0,
      natureEn: () => 0,
      projette: () => q,
    },
    J = { monde: M, entrees: { gaz: 1, frein: 0, dir: 0, main: 0 }, options: { aide: true, vmax: 90 } },
    V = creeVoiture(M),
    C = creeConducteur(M, V);
  J.trafic = {
    vehicules: autres,
    proche: (x, y, r) => autres.filter(o => Math.hypot(o.x - x, o.y - y) < r),
    touche: (x, y, cap, long, larg) => autres.find(o => mord({ x, y, cap, long, larg }, o)) || null,
  };
  V.regle(F);
  V.pose(0, 0, 0, v0);
  const R = creeRencontres(J, V, C),
    e = V.etat,
    m = { t: null, arret: 0, touche: 0, vmin: 99, choc: 0 };
  for (let t = 0; t < duree; t += 1 / 60) {
    for (const o of autres) o.x += o.v / 60;
    J.entrees.dir = volant(t, e, autres);
    const cmd = C.maj(1 / 60, J.entrees, { vmax: 90, aide: true }, false),
      lim = R.limites(1 / 60);
    if (lim < 98) C.etat.vAide = Math.min(C.etat.vAide, lim);
    for (let k = 0; k < 2; k++) V.pas(cmd, C.aide());
    R.contact(1 / 60, cmd);
    m.choc = Math.max(m.choc, e.choc);
    e.choc = 0;
    if (Math.abs(e.v) < 0.5 && t > 1) m.arret += 1 / 60;
    if (autres.some(o => mord({ x: e.x, y: e.y, cap: e.cap, long: F.long, larg: F.larg }, o))) m.touche += 1 / 60;
    m.vmin = Math.min(m.vmin, e.v);
    if (DETAIL && Math.round(t * 60) % 30 === 0) console.log(`   ${t.toFixed(1)} s ${e.x.toFixed(1)}:${e.y.toFixed(1)} cap ${e.cap.toFixed(2)} ${(e.v * 3.6).toFixed(0)} km/h limite ${(lim * 3.6).toFixed(0)}`);
    if (m.t === null && but(e, autres)) {
      m.t = t;
      break;
    }
  }
  m.x = e.x;
  m.y = e.y;
  return m;
}

let rate = 0;
const passe = o => e => Math.hypot(e.x - o.x, e.y - o.y) > 6 && e.x > o.x + 4;
function essai(nom, sc, verifie) {
  const m = joue(sc),
    ok = verifie(m);
  console.log(`${ok ? 'bon  ' : 'ECHEC'} ${nom} : ${m.t === null ? 'pas passé' : `passé en ${m.t.toFixed(1)} s`}, à l'arrêt ${m.arret.toFixed(1)} s, contact ${m.touche.toFixed(1)} s, choc ${m.choc.toFixed(1)} m/s`);
  if (!ok) rate = 1;
}

for (const v of [30, 50, 90]) {
  const o = auto(v * 1.1 + 12, 0);
  essai(`${v} km/h, mains lâchées, voiture arrêtée devant : il s'arrête sans la toucher, attend, puis repart`, { autres: [o], v0: v / 3.6, duree: 20, but: passe(o) }, m => m.t !== null && m.arret > 1 && m.choc < 3);
}
for (const v of [0, 30, 50])
  for (const s of [1, -1]) {
    const o = auto(v ? v * 0.55 + 10 : demi + 2.1 + 1.6, 0);
    // il braque d'un côté, redresse quand il est à côté
    essai(
      `${v} km/h, contourne une voiture arrêtée par la ${s > 0 ? 'gauche' : 'droite'}`,
      { autres: [o], v0: v / 3.6, volant: (t, e) => (e.y * s < 2.3 && Math.abs(e.cap) < 0.6 ? s : e.cap * s > 0.05 && e.y * s > 1.6 ? -s : 0), but: passe(o) },
      m => m.t !== null && m.t < (v ? 5 : 5.5) && m.arret < 1.5,
    );
  }
{
  const o = auto(35, 0, { v: 9 });
  essai('mains lâchées derrière une voiture qui roule à 32 km/h : il la suit', { autres: [o], v0: 20, duree: 12, but: () => false }, m => m.touche === 0 && m.arret === 0);
}
{
  const o = auto(24, 0, { v: 9 });
  essai('double une voiture qui roule à 32 km/h', { autres: [o], v0: 14, volant: (t, e) => (e.y < 2.4 && e.cap < 0.35 ? 1 : e.cap > 0.04 ? -1 : 0), but: passe(o) }, m => m.t !== null && m.t < 9 && m.touche < 0.2);
}
{
  const autres = [auto(demi + 2.1 + 0.4, 0), auto(0, 2.1), auto(0, -2.1)];
  essai('coincé : une devant, une de chaque côté, touche seulement l’accélérateur', { autres, duree: 16, but: e => Math.hypot(e.x, e.y) > 7 }, m => m.t !== null && m.t < 9);
}
for (const s of [0, 1]) {
  const o = auto(18, 0.2);
  essai(
    `ruelle de 3,4 m bouchée par une voiture${s ? ', volant tenu à gauche' : ''}`,
    { autres: [o], v0: 6, mur: (x, y) => Math.abs(y) > 1.7 && Math.abs(y) < 6, volant: () => s, duree: 20, but: passe(o) },
    m => m.t !== null && m.t < 12,
  );
}
process.exitCode = rate;
