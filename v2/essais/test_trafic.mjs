// Combien de voitures roulent autour de l'enfant : node v2/essais/test_trafic.mjs <adresse du jeu> <dossier des captures> [minutes=10] [q=1] [nom:x:y:cap ...]
// 1. Dix minutes de jeu en automatique à chaque endroit (sans dessiner, tous les modules avancent) : jamais plus que ce que le réglage permet, et pas davantage à la fin qu'au début.
// 2. Les trois choix du menu (Aucune, Un peu, Beaucoup), avec les vrais boutons : l'effet dans la rue, tout de suite, puis après une minute, puis après avoir rouvert le jeu.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT || '/home/alex/projets/customs-toolbox-transport/node_modules/playwright');
const [adresse, dossier, ...choix] = process.argv.slice(2);
mkdirSync(dossier, { recursive: true });
const MINUTES = +(choix.find(c => /^minutes=/.test(c)) || '=10').split('=')[1],
  Q = +(choix.find(c => /^q=/.test(c)) || '=1').split('=')[1],
  LIEUX = choix.filter(c => c.includes(':'));
if (!LIEUX.length) LIEUX.push('canohes:686576:6172664:0.6', 'argeles:700800:6161300:0.2', 'perpignan:691280:6177917:0.8', 'prades:655412:6169000:0.3');
let echecs = 0;
const verifie = (nom, ok, detail = '') => {
  if (!ok) echecs++;
  console.log(`${ok ? 'bon  ' : 'RATÉ '} ${nom}${detail !== '' ? ' : ' + (typeof detail === 'string' ? detail : JSON.stringify(detail)) : ''}`);
};
const nav = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-dev-shm-usage'] });
const erreurs = [];
async function ouvre(ctx, [, x, y, cap]) {
  const p = await ctx.newPage();
  p.on('pageerror', e => erreurs.push(e.message.slice(0, 200)));
  await p.goto(`${adresse}jeu/?x=${x}&y=${y}&cap=${cap}&essai=1&q=${Q}`, { waitUntil: 'load', timeout: 120000 });
  await p.waitForFunction(() => window.__pret || window.__erreur, null, { timeout: 900000, polling: 300 });
  // rien à regarder : une scène vide, pour que les boutons répondent même sans carte graphique
  await p.evaluate(() => { const J = window.__J; J.renderer.setPixelRatio(0.3); J.scene.visible = J.sceneLoin.visible = false; }); // prettier-ignore
  return p;
}
/** Avance de n secondes de jeu sans dessiner. Relève toutes les cinq secondes : voitures en tout, à moins de 100 m, et stationnées par le trafic. */
const avance = (p, n) =>
  p.evaluate(async n => {
    const J = window.__J,
      L = [];
    let t = (J.tEssai ||= performance.now());
    J.perdu = J.pause = true;
    J.dtReel = 0.05;
    for (let k = 0, garde = performance.now(); k < n * 20 && performance.now() - garde < n * 1500 + 30000; k++) {
      t += 50;
      J.pas(0.05, t);
      if (J.auto.attente === 'chargement') k--;
      if (k % 4 === 0 || J.auto.attente === 'chargement') await new Promise(r => setTimeout(r, 0));
      if (k % 100 === 99) {
        const V = J.trafic.vehicules,
          S = J.joueur;
        L.push([V.length, V.filter(o => Math.hypot(o.x - S.x, o.y - S.y) < 100).length, V.filter(o => o.gare).length]);
      }
    }
    J.tEssai = t;
    return L;
  }, n);
const moy = (L, k) => +(L.reduce((s, r) => s + r[k], 0) / Math.max(1, L.length)).toFixed(1),
  haut = (L, k) => Math.max(0, ...L.map(r => r[k]));

for (const l of LIEUX.map(v => v.split(':'))) {
  const ctx = await nav.newContext({ viewport: { width: 1000, height: 640 } });
  try {
    const p = await ouvre(ctx, l),
      R = [];
    await p.evaluate(() => window.__J.auto.lance?.({}));
    for (let m = 1; m <= MINUTES; m++) {
      const L = await avance(p, 60);
      R.push(L);
      if (!(await p.evaluate(() => window.__J.auto.actif))) await p.evaluate(() => window.__J.auto.lance?.({}));
    }
    const ou = await p.evaluate(() => { const S = window.__J.joueur; return [Math.round(S.x), Math.round(S.y)]; }); // prettier-ignore
    console.log(`   ${l[0]} q=${Q}, plus haut compte par minute : ${R.map(L => haut(L, 0)).join(' ')} ; moyenne à moins de 100 m : ${R.map(L => moy(L, 1)).join(' ')} ; fini en ${ou}`);
    const plafond = Math.round([5, 9, 13, 16][Q] * 1.2);
    verifie(`${l[0]} : jamais plus de ${plafond} voitures en ${MINUTES} minutes`, haut(R.flat(), 0) <= plafond, `au plus ${haut(R.flat(), 0)}`);
    // le compte suit la rue (5 sur une petite route, davantage sur une avenue) : ce qui ne doit pas arriver, c'est que les voitures s'accumulent avec le temps
    const m = Math.ceil(R.length / 2);
    if (R.length > 1) verifie(`${l[0]} : les voitures ne s'accumulent pas`, haut(R.slice(m).flat(), 0) <= haut(R.slice(0, m).flat(), 0) + 1, `au plus ${haut(R.slice(0, m).flat(), 0)} dans la première moitié, ${haut(R.slice(m).flat(), 0)} dans la seconde`);
    verifie(`${l[0]} : il reste de la vie`, haut(R.flat(), 0) > 0);
  } catch (e) {
    verifie(l[0], false, e.message.split('\n')[0]);
  }
  await ctx.close();
}

// ── le menu ──
const ctx = await nav.newContext({ viewport: { width: 1180, height: 760 } });
try {
  let p = await ouvre(ctx, LIEUX[0].split(':'));
  const compte = () => p.evaluate(() => window.__J.trafic.vehicules.length);
  const choisit = async mot => {
    await p.evaluate(() => (window.__J.perdu = window.__J.pause = false));
    await p.evaluate(() => window.__J.ui.silence?.());
    await p.click('#b-pause', { force: true });
    await p.locator('#f-pause .gros', { hasText: 'Réglages' }).first().click({ timeout: 90000 });
    await p.locator('#f-reglages [aria-label="Autres voitures"] [role=radio]', { hasText: mot }).click({ timeout: 90000 });
    const coche = await p.locator('#f-reglages [aria-label="Autres voitures"] [role=radio][aria-checked=true]').innerText();
    if (mot === 'Aucune') await p.screenshot({ path: join(dossier, 'trafic_menu.png'), timeout: 120000 });
    for (const id of ['reglages', 'pause']) {
      await p.keyboard.press('Escape');
      await p.waitForFunction(i => !document.getElementById('f-' + i), id, { timeout: 90000 });
    }
    return coche.trim();
  };
  const effet = {};
  await avance(p, 30);
  effet['au départ'] = await compte();
  for (const [mot, valeur] of [['Aucune', false], ['Beaucoup', 'beaucoup'], ['Un peu', true], ['Aucune', false]]) { // prettier-ignore
    const coche = await choisit(mot);
    await avance(p, 2);
    const vite = await compte();
    const L = await avance(p, 60);
    effet[mot] = { deuxSecondes: vite, uneMinute: L.at(-1)[0] };
    verifie(`« ${mot} » est coché et pris`, coche === mot && (await p.evaluate(() => window.__J.options.trafic)) === valeur, { coche });
    if (mot === 'Aucune') verifie('« Aucune » : la rue est vide tout de suite', vite === 0 && haut(L, 0) === 0, effet[mot]);
    if (mot === 'Un peu') verifie('« Un peu » : le surplus est parti en une minute', L.at(-1)[0] <= Math.round([5, 9, 13, 16][Q] * 1.2), effet[mot]);
    // le jeu rouvert : même appareil, même choix, même effet
    await p.close();
    p = await ouvre(ctx, LIEUX[0].split(':'));
    const M = await avance(p, 40);
    effet[mot].rouvert = M.at(-1)[0];
    verifie(`« ${mot} » est gardé quand on rouvre le jeu`, (await p.evaluate(() => window.__J.options.trafic)) === valeur, { voitures: M.at(-1)[0] });
    if (mot === 'Aucune') verifie('« Aucune », jeu rouvert : personne', haut(M, 0) === 0, { voitures: haut(M, 0) });
  }
  console.log('   voitures', JSON.stringify(effet));
  verifie('« Beaucoup » en met plus que « Un peu »', effet.Beaucoup.uneMinute > effet['Un peu'].uneMinute + 3, effet);
} catch (e) {
  verifie('le menu', false, e.message.split('\n')[0]);
}
await ctx.close();
verifie('aucune erreur de page', !erreurs.length, erreurs);
await nav.close();
console.log(echecs ? `RATÉ : ${echecs} cas` : 'Tout est bon');
process.exitCode = echecs ? 1 : 0;
