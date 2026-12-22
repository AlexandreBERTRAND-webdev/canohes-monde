// Mesures de fluidité : node perf.mjs <url> [secondes] [x:y:cap] [options]
//   q=N     niveau de qualité ; avion ; tactile ; ecL_H taille d'écran (ec1180_820) ; glisse=N : le joueur avance tout droit à N m/s, à travers tout
//   cpu     les appels de dessin ne font rien : mesure le temps du processeur (jeu, chargement des blocs), seul chiffre utile sans carte graphique (réglages automatiques actifs)
//   lent    fait croire au jeu que chaque image dure 50 ms : la résolution puis les distances doivent baisser
// Rend : temps de chargement et de construction par bloc, triangles et appels de dessin, mémoire, image la plus longue, images par seconde.
// Sans carte graphique (serveur, GitHub Actions) les images par seconde du mode normal ne valent RIEN pour un vrai appareil.
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT || '/home/alex/projets/customs-toolbox-transport/node_modules/playwright');

const [url, ...A] = process.argv.slice(2);
const option = (re, defaut) => (A.find(a => re.test(a)) || defaut).replace(/^(q|glisse)=|^ec/, '');
const lieu = option(/^\d+:\d+/, '686576:6172664:0.6').split(':'), duree = +option(/^\d+$/, '60'), q = option(/^q=\d/, '');
const ec = option(/^ec\d/, 'ec1280_720').split('_').map(Number), glisse = +option(/^glisse=\d/, '0'), tactile = A.includes('tactile');

/** Installé dans la page avant le jeu : chronomètre les images, les blocs et le temps passé dans chaque image. */
function espion({ cpu, glisse }) {
  const P = (window.__perf = { images: [], js: [], blocs: {}, pic: { triangles: 0, appels: 0 }, trop: 0 }), raf = window.requestAnimationFrame.bind(window);
  if (cpu) for (const n of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) WebGL2RenderingContext.prototype[n] = () => {};
  let avant = 0;
  const avance = dt => {
    const S = window.__J.joueur;
    S.x += Math.cos(S.cap) * glisse * dt;
    S.y += Math.sin(S.cap) * glisse * dt;
    S.v = glisse;
  };
  window.requestAnimationFrame = f => raf(t => {
    const a = performance.now();
    if (P.actif && glisse) avance(Math.min(0.1, (a - avant) / 1000));
    f(t);
    const b = performance.now();
    if (P.actif) {
      P.images.push(a - avant);
      P.js.push(b - a);
      const m = window.__J?.mesure;
      if (m) P.pic = { triangles: Math.max(P.pic.triangles, m.triangles), appels: Math.max(P.pic.appels, m.appels) };
      if (m && m.triangles > (window.__J.qualite.tactile ? 1.2e6 : 2.4e6)) P.trop++;
    }
    avant = a;
  });
  const guette = setInterval(() => {
    const J = window.__J;
    if (!J?.monde) return;
    clearInterval(guette);
    J.bus.ecoute('bloc', b => { P.blocs[b.url.split('/').slice(-2)[0] + (b.leger ? '/l.bin' : '/d.bin')] = Date.now(); });
  }, 20);
}

const args = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-precise-memory-info'];
const b = await chromium.launch({ args: [...args, '--autoplay-policy=no-user-gesture-required'] });
const ctx = await b.newContext({ viewport: { width: ec[0], height: ec[1] }, hasTouch: tactile, isMobile: tactile }), p = await ctx.newPage(), err = [], recus = {};
p.on('pageerror', e => err.push(e.message));
ctx.on('requestfinished', async r => {
  const m = r.url().match(/[^/]+\/[dl]\.bin$/);
  if (m) recus[m[0]] = { ...r.timing(), fin: Date.now(), ko: Math.round((await r.sizes().catch(() => ({ responseBodySize: 0 }))).responseBodySize / 1024) };
});
await p.addInitScript(espion, { cpu: A.includes('cpu'), glisse });
const t0 = Date.now();
await p.goto(`${url}?x=${lieu[0]}&y=${lieu[1]}&cap=${lieu[2] || 0}&essai=1${q ? '&q=' + q : ''}${A.includes('lent') || A.includes('cpu') ? '&dyn=1' : ''}`, { waitUntil: 'load', timeout: 120000 });
await p.waitForFunction(() => window.__pret || window.__erreur, null, { timeout: 300000 });
console.log(`démarrage : ${((Date.now() - t0) / 1000).toFixed(1)} s`);
await p.waitForTimeout(3000);
if (A.includes('lent')) await p.evaluate(() => Object.defineProperty(window.__J, 'dtReel', { get: () => 0.05, set() {} }));
await p.evaluate(avion => {
  const J = window.__J, S = J.joueur;
  if (avion) {
    J.changeMode ? J.changeMode('avion') : (S.mode = 'avion');
    S.z = J.monde.solEn(S.x, S.y) + 300;
    S.hauteurSol = 300;
  }
  window.__perf.actif = true;
}, A.includes('avion'));
await p.waitForTimeout(duree * 1000);

const r = await p.evaluate(() => {
  const P = window.__perf, J = window.__J, tri = v => [...v].sort((a, c) => a - c), I = tri(P.images), S = tri(P.js), R = J.renderer.info.memory;
  const part = (v, k) => (v.length ? Math.round(v[Math.min(v.length - 1, (v.length * k) | 0)] * 10) / 10 : null);
  return {
    pretA: P.blocs,
    mesures: {
      images: I.length, 'images par seconde (médiane)': I.length ? Math.round(10000 / part(I, 0.5)) / 10 : null,
      'image la plus longue (ms)': part(I, 1), 'js médian (ms)': part(S, 0.5), 'js 95 % (ms)': part(S, 0.95), 'js 99 % (ms)': part(S, 0.99), 'js le plus long (ms)': part(S, 1),
      'triangles (pic)': P.pic.triangles, 'appels (pic)': P.pic.appels, 'part des images au-dessus du budget de triangles': Math.round((100 * P.trop) / (I.length || 1)) + ' %', géométries: R.geometries, textures: R.textures,
      'mémoire js (Mo)': performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1e6) : null,
      'résolution interne': J.mesure.echelle, 'distances de vue': J.mesure.portee, 'réduction pour tenir le budget': J.mesure.poids, rayon: J.qualite.rayon, 'rayon léger': J.qualite.rayonLeger,
      parcouru: Math.round(Math.hypot(J.joueur.x - J.depart.x, J.joueur.y - J.depart.y)) + ' m',
    },
  };
});
for (const [k, v] of Object.entries(r.mesures)) console.log(`${k} : ${v}`);
for (const [nom, fin] of [['détaillés', 'd.bin'], ['légers', 'l.bin']]) {
  const L = Object.entries(r.pretA).filter(([k]) => k.endsWith(fin) && recus[k]).map(([k, pret]) => ({ ko: recus[k].ko, recu: recus[k].responseEnd, bati: pret - recus[k].fin }));
  const moy = c => Math.round(L.reduce((a, v) => a + v[c], 0) / L.length);
  if (L.length) console.log(`blocs ${nom} : ${L.length}, ${moy('ko')} Ko, reçus en ${moy('recu')} ms, prêts ${moy('bati')} ms après (décodage et construction étalée)`);
}
if (err.length) console.log('erreurs :', JSON.stringify([...new Set(err)].slice(0, 6)));
await b.close();
