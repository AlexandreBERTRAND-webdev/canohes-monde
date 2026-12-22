// Mesures de fluidité : node v2/essais/perf.mjs <url> [durée en s, 60] [x:y:cap, Canohès] [q=0..3] [avion] [tactile] [ecW_H]
// Conduit tout droit (ou en pilote automatique s'il existe) et relève : temps de démarrage, temps de chargement et de construction de chaque bloc,
// triangles et appels de dessin par image, mémoire, image la plus longue, images par seconde (médiane, et 5 % les plus lentes).
// Sans carte graphique (serveur, GitHub Actions) les images par seconde ne valent RIEN pour un vrai appareil : regarder triangles, appels, temps du processeur (« js »).
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT || '/home/alex/projets/customs-toolbox-transport/node_modules/playwright');

const [url, ...A] = process.argv.slice(2),
  lieu = (A.find(a => /^\d+:\d+/.test(a)) || '686576:6172664:0.6').split(':');
const duree = +(A.find(a => /^\d+$/.test(a)) || 60),
  q = (A.find(a => /^q=\d/.test(a)) || '').slice(2),
  ec = (A.find(a => /^ec\d/.test(a)) || 'ec1280_720').slice(2).split('_').map(Number),
  tactile = A.includes('tactile');

/** Installé dans la page avant le jeu : chronomètre les images, les blocs et le temps passé dans chaque image. */
function espion() {
  const P = (window.__perf = { images: [], js: [], blocs: {}, depart: performance.now(), pic: { triangles: 0, appels: 0 } }),
    raf = window.requestAnimationFrame.bind(window);
  let avant = 0;
  window.requestAnimationFrame = f =>
    raf(t => {
      const a = performance.now();
      f(t);
      const b = performance.now();
      if (!P.actif) {
        avant = a;
        return;
      }
      P.images.push(a - avant);
      P.js.push(b - a);
      avant = a;
      const m = window.__J?.mesure;
      if (m) {
        P.pic.triangles = Math.max(P.pic.triangles, m.triangles);
        P.pic.appels = Math.max(P.pic.appels, m.appels);
      }
    });
  const guette = setInterval(() => {
    const J = window.__J;
    if (!J?.monde) return;
    clearInterval(guette);
    J.bus.ecoute('bloc', b => {
      const f = b.url + (b.leger ? 'l.bin' : 'd.bin'),
        r = performance.getEntriesByType('resource').find(e => e.name.endsWith(f));
      P.blocs[(b.leger ? 'léger ' : 'détail ') + b.cle] = {
        fin: performance.now(),
        debut: r ? r.startTime : null,
        recu: r ? r.responseEnd : null,
        ko: r ? Math.round(r.encodedBodySize / 1024) : null,
      };
    });
  }, 20);
}

const b = await chromium.launch({
  args: [
    '--use-gl=angle',
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
    '--ignore-gpu-blocklist',
    '--autoplay-policy=no-user-gesture-required',
    '--enable-precise-memory-info',
  ],
});
const ctx = await b.newContext({ viewport: { width: ec[0], height: ec[1] }, hasTouch: tactile, isMobile: tactile }),
  p = await ctx.newPage(),
  err = [];
p.on('pageerror', e => err.push(e.message));
await p.addInitScript(espion);
const t0 = Date.now();
await p.goto(`${url}?x=${lieu[0]}&y=${lieu[1]}&cap=${lieu[2] || 0}&essai=1${q ? '&q=' + q : ''}`, { waitUntil: 'load', timeout: 120000 });
await p.waitForFunction(() => window.__pret || window.__erreur, null, { timeout: 300000 });
console.log(`démarrage : ${((Date.now() - t0) / 1000).toFixed(1)} s`);
await p.evaluate(avion => {
  const J = window.__J;
  if (avion) {
    J.changeMode ? J.changeMode('avion') : (J.joueur.mode = 'avion');
    J.joueur.z = J.monde.solEn(J.joueur.x, J.joueur.y) + 300;
    J.joueur.hauteurSol = 300;
  }
  window.__perf.actif = true;
  if (J.auto.lance) J.auto.lance({ rapide: true });
}, A.includes('avion'));
if (!(await p.evaluate(() => !!window.__J.auto.lance))) await p.keyboard.down('ArrowUp');
await p.waitForTimeout(duree * 1000);

const r = await p.evaluate(() => {
  const P = window.__perf,
    J = window.__J,
    tri = v => [...v].sort((a, c) => a - c),
    I = tri(P.images),
    S = tri(P.js),
    pc = (v, k) => (v.length ? Math.round(v[Math.min(v.length - 1, (v.length * k) | 0)] * 10) / 10 : null),
    R = J.renderer.info.memory;
  const blocs = Object.entries(P.blocs).filter(([, v]) => v.debut !== null),
    moy = (t, f) => {
      const L = blocs.filter(([k]) => k.startsWith(t)).map(([, v]) => f(v));
      return L.length ? Math.round(L.reduce((a, c) => a + c, 0) / L.length) : null;
    };
  return {
    images: I.length,
    'ips médiane': I.length ? Math.round(10000 / pc(I, 0.5)) / 10 : null,
    'image la plus longue (ms)': pc(I, 1),
    'js médian (ms)': pc(S, 0.5),
    'js 95 % (ms)': pc(S, 0.95),
    'js le plus long (ms)': pc(S, 1),
    'triangles (pic)': P.pic.triangles,
    'appels (pic)': P.pic.appels,
    géométries: R.geometries,
    textures: R.textures,
    'tas js (Mo)': performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1e6) : null,
    'blocs détaillés': blocs.filter(([k]) => k.startsWith('détail')).length,
    'détail : téléchargement (ms)': moy('détail', v => v.recu - v.debut),
    'détail : décodage et construction (ms)': moy('détail', v => v.fin - v.recu),
    'détail (Ko)': moy('détail', v => v.ko),
    'blocs légers': blocs.filter(([k]) => k.startsWith('léger')).length,
    'léger : décodage et construction (ms)': moy('léger', v => v.fin - v.recu),
    'léger (Ko)': moy('léger', v => v.ko),
    parcouru: Math.round(Math.hypot(J.joueur.x - J.depart.x, J.joueur.y - J.depart.y)) + ' m',
  };
});
for (const [k, v] of Object.entries(r)) console.log(`${k} : ${v}`);
if (err.length) console.log('erreurs :', JSON.stringify([...new Set(err)].slice(0, 6)));
await b.close();
