// Le chemin d'un joueur qui cherche un village : node v2/essais/test_yetre.mjs <url> <dossier> Village [Village ...]
// « Où aller ? », recherche, premier résultat, « Y être », puis conduite automatique ; un village absent de la version doit le dire.
import { createRequire } from 'node:module';
import { join } from 'node:path';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT || '/home/alex/projets/customs-toolbox-transport/node_modules/playwright');
const [url, dossier, ...villages] = process.argv.slice(2);
const nav = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const p = await (await nav.newContext({ viewport: { width: 960, height: 600 } })).newPage();
let rates = 0;
p.on('pageerror', e => (rates++, console.log('erreur de page', e.message)));
const photo = n => p.screenshot({ path: join(dossier, n + '.png'), timeout: 120000 });
const ici = () =>
  p.evaluate(() => {
    const J = window.__J,
      S = J.joueur;
    return { x: S.x, y: S.y, commune: J.ui.commune, village: J.monde.communeEn(S.x, S.y), surRoute: !!J.monde.routeEn(S.x, S.y, S.z, 1), auto: J.auto.actif };
  });
await p.goto(url + 'jeu/?essai=1', { waitUntil: 'load', timeout: 120000 });
await p.waitForFunction(() => window.__pret || window.__erreur, null, { timeout: 300000 });
for (const v of villages) {
  const cle = v.toLowerCase().replace(/[^a-z]/g, '');
  try {
    await p.locator('#b-ou').click({ timeout: 60000 });
    await p.locator('[role=tab][data-t=chercher]').click({ timeout: 60000 });
    await p.locator('.recherche input').fill(v.replaceAll('_', ' '));
    await p.waitForTimeout(1500);
    await p.locator('.recherche .ligne').first().click({ timeout: 60000 });
    await p.waitForTimeout(1500);
    await photo(cle + '_fiche');
    const bouton = p.locator('#fiche button, .fiche button').filter({ hasText: 'Y être' });
    if (!(await bouton.count())) {
      const mots = await p.locator('.fiche .phrase').first().innerText();
      console.log(`${v} : absent, le jeu dit « ${mots} »`);
      if (!/pas encore construit/.test(mots)) rates++;
      for (let k = 0; k < 4 && (await p.locator('.croix').count()); k++) await p.locator('.croix').last().click();
      continue;
    }
    await bouton.first().click();
    await p.waitForTimeout(3000);
    await p.waitForFunction(() => !document.getElementById('rideau') && window.__J.monde.enAttente() === 0, null, { timeout: 240000 }).catch(() => {});
    await p.waitForTimeout(4000);
    const a = await ici();
    await photo(cle + '_arrivee');
    await p.evaluate(() => window.__J.auto.lance({ rapide: false }));
    let b = a;
    for (let k = 0; k < 24 && Math.hypot(b.x - a.x, b.y - a.y) < 0.3; k++) {
      await p.waitForTimeout(5000);
      b = await ici();
    }
    const m = Math.hypot(b.x - a.x, b.y - a.y);
    await photo(cle + '_auto');
    await p.evaluate(() => window.__J.auto.arrete?.());
    const bon = a.surRoute && b.auto && m > 0.1; // sans carte graphique, quelques images par minute : il suffit qu'elle démarre
    if (!bon) rates++;
    console.log(`${v} : ${bon ? 'bon' : 'A REVOIR'}, commune ${a.commune}, sur la route ${a.surRoute}, puis ${m.toFixed(1)} m en automatique (${b.auto ? 'en cours' : 'arrêté'})`);
  } catch (e) {
    rates++;
    console.log(`${v} : ECHEC ${e.message.split('\n')[0]}`);
    await photo(cle + '_echec').catch(() => {});
  }
}
await nav.close();
process.exit(rates ? 1 : 0);
