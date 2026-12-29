// Le voile bleu pâle des changements de lieu disparaît toujours : node v2/essais/test_voile.mjs <adresse du jeu> <dossier des captures> [x:y:cap]
// Vraie partie, vrais boutons du jeu (J.changeMode, J.teleporte, J.remetSurRoute), dans les cas qui tournent mal : ordinateur très lent (chaque image bloque la page), processeur
// divisé par vingt, onglet gelé ou caché en plein fondu, deux changements de mode à la suite, un voyage qui en remplace un autre, une erreur à l'arrivée, le réseau perdu,
// puis soixante gestes au hasard. À chaque fois : combien de temps l'écran est resté couvert, et le jeu répond-il encore ?
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT || '/home/alex/projets/customs-toolbox-transport/node_modules/playwright');
const [adresse, dossier, lieu = '686576:6172664:0.6'] = process.argv.slice(2);
mkdirSync(dossier, { recursive: true });
const attends = ms => new Promise(r => setTimeout(r, ms));
let echecs = 0;
const verifie = (nom, ok, detail = '') => {
  if (!ok) echecs++;
  console.log(`${ok ? 'bon  ' : 'RATÉ '} ${nom}${detail !== '' ? ' : ' + (typeof detail === 'string' ? detail : JSON.stringify(detail)) : ''}`);
};
const nav = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-dev-shm-usage'] });
const ctx = await nav.newContext({ viewport: { width: 640, height: 400 } }),
  p = await ctx.newPage(),
  cdp = await ctx.newCDPSession(p),
  erreurs = [];
p.on('pageerror', e => erreurs.push(e.message.slice(0, 200)));
const [x, y, cap] = lieu.split(':');
await p.goto(`${adresse}jeu/?x=${x}&y=${y}&cap=${cap}&essai=1&q=0`, { waitUntil: 'load', timeout: 120000 });
await p.waitForFunction(() => window.__pret || window.__erreur, null, { timeout: 300000, polling: 300 });
await p.evaluate(() => {
  const J = window.__J;
  J.renderer.setPixelRatio(0.4);
  const ici = { x: J.joueur.x, y: J.joueur.y, cap: J.joueur.cap };
  // relevé toutes les 50 ms par une horloge à part : elle ne dépend ni du jeu, ni des images
  const V = (window.__voile = { ici, couvert: 0, debut: 0, dernier: 0 });
  // un bloc jamais lu : le voyage doit attendre son chargement, c'est là qu'un autre peut le remplacer
  V.loin = () => { const M = J.monde; return Object.keys(M.IDX.blocs).map(c => c.split('_').map(v => v * 2000 + 1000)).filter(([x, y]) => Math.hypot(x - J.joueur.x, y - J.joueur.y) > 5000 && !M.blocEn(x, y))[(V.k = (V.k || 0) + 1) % 7] || [J.joueur.x + 300, J.joueur.y]; }; // prettier-ignore
  V.opacite = () => {
    const v = document.getElementById('voile'),
      s = v && getComputedStyle(v);
    return !v || s.visibility === 'hidden' ? 0 : +s.opacity;
  };
});
/** Attend que l'écran soit libre et le jeu maître de lui, une seconde et demie et trois images de suite : un fondu part de zéro, et sans carte graphique sa première image se fait attendre. Rend la durée, ou null si cela n'arrive pas en `max` ms. */
async function libre(max) {
  const t0 = Date.now();
  for (let debut = 0, vues = 0; ; ) {
    const e = await p.evaluate(() => ({ voile: window.__voile.opacite(), fige: !!window.__J.fige, charge: !!window.__J.charge, images: window.__J.images }));
    if (e.voile < 0.02 && !e.fige && !e.charge) {
      if (!debut) (debut = Date.now()), (vues = e.images);
      if (Date.now() - debut > 1500 && e.images >= vues + 3) return debut - t0;
    } else debut = 0;
    if (!debut && Date.now() - t0 > max) return null;
    await attends(80);
  }
}
/** Un cas : le geste, puis l'écran doit se libérer en `max` ms ; ensuite le jeu doit encore changer de mode, et on revient en voiture au départ. */
async function cas(nom, geste, max, { apres } = {}) {
  try {
    const r = await p.evaluate(geste);
    const t = await libre(max);
    if (t === null) await p.screenshot({ path: join(dossier, 'voile_' + nom.replace(/[^a-z]+/gi, '-') + '.png'), timeout: 120000 }).catch(() => {});
    await apres?.();
    verifie(nom, t !== null, t === null ? `écran encore couvert ou jeu figé après ${max / 1000} s ${JSON.stringify(await p.evaluate(() => ({ opacite: window.__voile.opacite(), fige: window.__J.fige })))}` : `libre après ${(t / 1000).toFixed(1)} s${r ? ' ' + JSON.stringify(r) : ''}`);
  } catch (e) {
    verifie(nom, false, e.message.split('\n')[0]);
  }
  // remise à zéro, même après un raté : le cas suivant ne doit rien au précédent
  await p.evaluate(async () => {
    const J = window.__J,
      v = document.getElementById('voile');
    J.fige = J.charge = false;
    const { x, y, cap } = window.__voile.ici;
    if (J.joueur.mode === 'avion') J.changeMode('voiture');
    await J.teleporte(x, y, cap);
    await new Promise(r => setTimeout(r, 1500));
    if (v && window.__voile.opacite() > 0.02) v.style.cssText += ';transition:none;opacity:0';
  });
}

console.log('départ', JSON.stringify(await p.evaluate(() => window.__voile.ici)));
await cas('un passage en avion', () => void window.__J.changeMode('avion'), 45000);
await cas('avion puis voiture tout de suite', () => (window.__J.changeMode('avion'), void window.__J.changeMode('voiture')), 45000);
await cas('avion, voiture, avion, voiture à un dixième de seconde', async () => { for (let k = 0; k < 4; k++) window.__J.changeMode(), await new Promise(r => setTimeout(r, 100)); }, 45000); // prettier-ignore
await cas('« Retour sur la route » martelé', () => { for (let k = 0; k < 6; k++) setTimeout(() => window.__J.remetSurRoute(), k * 60); }, 45000); // prettier-ignore
await cas('un voyage remplacé par un autre voyage', async () => { const J = window.__J, V = window.__voile; J.teleporte(...V.loin()); await new Promise(r => setTimeout(r, 30)); await J.teleporte(V.ici.x, V.ici.y); }, 45000); // prettier-ignore
await cas('un voyage remplacé par « Y être »', async () => { const J = window.__J, V = window.__voile; J.teleporte(...V.loin()); await new Promise(r => setTimeout(r, 30)); await J.teleporte(V.ici.x, V.ici.y, 0, { voile: false }); }, 45000); // prettier-ignore
await cas('changement de mode pendant un voyage', async () => { const J = window.__J; J.teleporte(...window.__voile.loin()); await new Promise(r => setTimeout(r, 30)); J.changeMode('avion'); }, 90000); // prettier-ignore
await cas('une erreur pendant le voyage', async () => { const J = window.__J, M = J.monde, { x, y } = window.__voile.ici, f = M.redemande; M.redemande = () => { throw new Error('essai'); }; await J.teleporte(x, y).catch(() => {}); M.redemande = f; }, 45000); // prettier-ignore
await cas('une erreur à l’arrivée', async () => { const J = window.__J, { x, y } = window.__voile.ici, f = J.vueNette; J.vueNette = () => { throw new Error('essai'); }; await J.teleporte(x, y).catch(() => {}); J.vueNette = f; }, 45000); // prettier-ignore

// ordinateur très lent : chaque image bloque la page pendant une seconde et demie
await p.evaluate(() => {
  window.__lent = true;
  const f = () => {
    if (!window.__lent) return;
    for (const t = performance.now(); performance.now() - t < 1500; );
    requestAnimationFrame(f);
  };
  requestAnimationFrame(f);
});
await cas('1,5 s par image, passage en avion', () => void window.__J.changeMode('avion'), 45000);
await cas('1,5 s par image, deux changements à la suite', () => (window.__J.changeMode('avion'), void window.__J.changeMode('voiture')), 45000);
await cas('1,5 s par image, un voyage', () => { const { x, y } = window.__voile.ici; window.__J.teleporte(x + 200, y); }, 60000); // prettier-ignore
await p.evaluate(() => (window.__lent = false));
await cdp.send('Emulation.setCPUThrottlingRate', { rate: 20 });
await cas('processeur divisé par vingt, deux changements à la suite', () => (window.__J.changeMode('avion'), void window.__J.changeMode('voiture')), 60000);
await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });

// onglet en arrière-plan : le navigateur gèle la page en plein fondu, puis la rend
for (const [quand, ms] of [['couvert', 60], ['au milieu du fondu', 450]]) {
  await p.evaluate(() => void window.__J.changeMode('avion'));
  await attends(ms);
  await cdp.send('Page.setWebLifecycleState', { state: 'frozen' });
  await attends(4000);
  await cdp.send('Page.setWebLifecycleState', { state: 'active' });
  await cas(`onglet gelé quatre secondes, ${quand}`, () => {}, 45000);
}
// onglet caché : les minuteries continuent au ralenti, les images non
await cas('onglet caché puis retrouvé', async () => {
  let cache = true;
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (cache ? 'hidden' : 'visible') });
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => cache });
  window.__J.changeMode('avion');
  document.dispatchEvent(new Event('visibilitychange'));
  await new Promise(r => setTimeout(r, 300));
  cache = false;
  document.dispatchEvent(new Event('visibilitychange'));
  delete document.visibilityState;
  delete document.hidden;
}, 45000); // prettier-ignore

// plus de réseau : un lieu jamais lu, on reste où l'on est
await ctx.setOffline(true);
await cas('voyage sans réseau', async () => { const J = window.__J, l = window.__voile.loin(); J.teleporte(...l); await new Promise(r => setTimeout(r, 1000)); return { resté: Math.hypot(l[0] - J.joueur.x, l[1] - J.joueur.y) > 4000 }; }, 60000, { apres: () => ctx.setOffline(false) }); // prettier-ignore

await cas('soixante gestes au hasard', async () => {
  const J = window.__J,
    { x, y } = window.__voile.ici;
  let g = 7;
  const h = () => (g = (g * 16807) % 2147483647) / 2147483647,
    faits = {};
  for (let k = 0; k < 60; k++) {
    const quoi = Math.floor(h() * 5),
      ou = [x + (h() - 0.5) * 600, y + (h() - 0.5) * 600];
    faits[quoi] = (faits[quoi] || 0) + 1;
    if (quoi < 2) J.changeMode();
    else if (quoi === 2) J.remetSurRoute();
    else J.teleporte(...ou, 0, { voile: quoi === 3 });
    await new Promise(r => setTimeout(r, h() * 350));
  }
  return faits;
}, 90000); // prettier-ignore

verifie('aucune erreur de page', !erreurs.length, erreurs);
await nav.close();
console.log(echecs ? `RATÉ : ${echecs} cas` : 'Tout est bon');
process.exitCode = echecs ? 1 : 0;
