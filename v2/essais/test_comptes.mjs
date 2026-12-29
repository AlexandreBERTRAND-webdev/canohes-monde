// Essai des comptes et de la mesure d'audience, avec une fausse API : aucune requête ne sort de la machine.
// node v2/essais/test_comptes.mjs <adresse du jeu> <dossier des captures>
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const PLAYWRIGHT = process.env.PLAYWRIGHT || '/home/alex/projets/customs-toolbox-transport/node_modules/playwright';
const { chromium } = createRequire(import.meta.url)(PLAYWRIGHT);
const [adresse, dossier] = process.argv.slice(2);
mkdirSync(dossier, { recursive: true });
const LIEU = 'x=686223&y=6172821&cap=0&q=0';

let echecs = 0;
const verifie = (nom, ok, detail = '') => {
  if (!ok) echecs++;
  console.log(`${ok ? 'bon  ' : 'RATÉ '} ${nom}${detail ? ' : ' + detail : ''}`);
};

const REPONSES = {
  '/code': { ok: true },
  '/connexion': { jeton: 'jeton-essai', pseudo: 'Testeur' },
  '/trajet': { ok: true },
  '/moi': { pseudo: 'Testeur', km: 42.5, parties: 7, blocs: 12, minutes: 95 },
  '/classement': {
    inscrits: 3,
    total: { km: 120, parties: 20 },
    joueurs: [
      { pseudo: 'Testeur', parties: 7, km: 42.5 },
      { pseudo: 'Un pseudo de vingt c', parties: 9, km: 40 },
    ],
  },
  '/carte': { routes: [{ pseudo: 'Autre', moi: false, points: [[684000, 6171000], [686200, 6172800], [690000, 6175000]] }] }, // prettier-ignore
  '/supprimer': { ok: true },
};
const nav = await chromium.launch({
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-dev-shm-usage'],
});

/** Page dont toute requête vers l'extérieur est arrêtée et notée. */
async function page(parametres, memoire = {}) {
  const ctx = await nav.newContext({ viewport: { width: 1180, height: 820 }, hasTouch: true, isMobile: true, reducedMotion: 'reduce' }),
    p = await ctx.newPage(),
    sorties = [];
  const entetes = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
  await p.route(
    u => !u.href.startsWith(adresse) && !/^(data|blob):/.test(u.href),
    route => {
      const q = route.request(),
        u = new URL(q.url());
      if (q.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: entetes });
      sorties.push({ url: u.href, chemin: u.pathname.replace('/jeu-api', ''), corps: q.postData(), jeton: q.headers().authorization });
      if (u.hostname === 'bertrand.al') return route.fulfill({ json: REPONSES[u.pathname.replace('/jeu-api', '')] || {}, headers: entetes });
      if (u.pathname.endsWith('script.js'))
        return route.fulfill({
          contentType: 'text/javascript',
          body: 'window.__mesures=[];window.umami={track:(n,d)=>window.__mesures.push([n,d])}',
        });
      return route.abort();
    },
  );
  await ctx.addInitScript(m => {
    if (!sessionStorage.vu) for (const [k, v] of Object.entries(m)) localStorage.setItem(k, v);
    sessionStorage.vu = 1;
  }, memoire);
  p.on('pageerror', e => verifie('erreur de page', false, e.message));
  p.on('dialog', d => d.accept());
  await p.goto(`${adresse}jeu/?${LIEU}&${parametres}`, { waitUntil: 'load', timeout: 120000 });
  await p.waitForFunction(() => window.__pret || window.__erreur, null, { timeout: 240000, polling: 300 });
  await p.evaluate(() => window.__J.renderer.setPixelRatio(0.2));
  return { p, ctx, sorties };
}
const image = (p, nom) => p.screenshot({ path: join(dossier, nom + '.png'), timeout: 90000 });

// 1. pendant les essais, rien ne sort
{
  const { p, ctx, sorties } = await page('essai=1');
  await p.click('#b-ou', { force: true });
  await p.click('[data-t=chercher]');
  await p.fill('#champ', '1 rue du Stade Canohès');
  await p.waitForTimeout(1500);
  verifie('essai=1 : aucune requête extérieure', !sorties.length, sorties.map(q => q.url).join(' '));
  await ctx.close();
}

// 2. compte demandé après 5 minutes de jeu
{
  const { p, ctx, sorties } = await page('', { tempsLibre: '298' });
  await p.click('#accueil .conduis');
  await p.waitForSelector('#f-compte', { timeout: 120000 });
  await image(p, 'compte-oblige');
  verifie('mesure d’audience : partie comptée', (await p.evaluate(() => window.__mesures?.[0]?.[0])) === 'partie');
  await p.keyboard.press('Escape');
  await p.waitForTimeout(400);
  verifie('compte obligatoire : Échap ne ferme pas', (await p.locator('#f-compte').count()) === 1 && (await p.evaluate(() => window.__J.pause)));
  await p.locator('#f-compte input').nth(0).fill('Testeur');
  await p.locator('#f-compte input[type=email]').fill('essai@exemple.fr');
  await p.locator('#f-compte button[type=submit]').first().click();
  await p.waitForSelector('#f-compte input[inputmode=numeric]', { state: 'visible' });
  await image(p, 'compte-code');
  const code = sorties.find(q => q.chemin === '/code');
  verifie('demande de code', !!code && JSON.parse(code.corps).email === 'essai@exemple.fr' && JSON.parse(code.corps).pseudo === 'Testeur');
  await p.locator('#f-compte input[inputmode=numeric]').fill('123456');
  await p.locator('#f-compte form:not([hidden]) button[type=submit]').click();
  await p.waitForFunction(() => !document.querySelector('.voile'), null, { polling: 200 });
  verifie('connexion', (await p.evaluate(() => localStorage.getItem('jeton'))) === 'jeton-essai' && !(await p.evaluate(() => window.__J.pause)));

  // 3. trajet envoyé, routes des autres reçues
  await p.waitForTimeout(34000);
  const t = sorties.find(q => q.chemin === '/trajet');
  verifie('trajet envoyé avec le jeton', !!t && t.jeton === 'Bearer jeton-essai' && JSON.parse(t.corps).points.length > 0, t?.corps.slice(0, 90));
  verifie('routes des autres joueurs', (await p.evaluate(() => window.__J.comptes.routesAutres.length)) === 1);

  // 4. stats, classement, carte des routes, suppression
  await p.click('#b-pause', { force: true });
  await p.locator('#f-pause .gros', { hasText: 'stats' }).click();
  await p.waitForSelector('.chiffres');
  await image(p, 'stats-moi');
  await p.click('[data-o=classement]');
  await p.waitForSelector('.classement');
  await image(p, 'stats-classement');
  await p.locator('#f-stats .onglets button').last().click();
  await p.waitForTimeout(1500);
  await image(p, 'stats-carte');
  await p.keyboard.press('Escape');
  await p.waitForFunction(() => !document.querySelector('#f-carte'), null, { polling: 200 });
  await p.click('[data-o=moi]');
  await p.locator('button', { hasText: 'Supprimer mon compte' }).click();
  await p.waitForFunction(() => !document.querySelector('#f-stats') && document.querySelector('#f-compte'), null, { polling: 200 });
  verifie('compte supprimé : le jeu en redemande un (les 5 minutes libres sont passées)', true);
  verifie('suppression', sorties.some(q => q.chemin === '/supprimer') && !(await p.evaluate(() => localStorage.getItem('jeton'))));
  const hotes = [...new Set(sorties.map(q => new URL(q.url).hostname))];
  verifie(
    'seuls hôtes appelés : comptes et mesure',
    hotes.every(h => ['bertrand.al', 'flux.customs-toolbox.com'].includes(h)),
    hotes.join(' '),
  );
  await ctx.close();
}
await nav.close();
console.log(echecs ? echecs + ' échec(s)' : 'Tout est bon.');
process.exitCode = echecs ? 1 : 0;
