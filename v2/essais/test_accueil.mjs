// La page d'accueil du site : deux grandes cartes (Risques 66, le jeu), la version GPS grisée, rien de lourd, et les anciens liens du jeu qui marchent toujours.
// node v2/essais/test_accueil.mjs <adresse du site> <dossier des captures>
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT || '/home/alex/projets/customs-toolbox-transport/node_modules/playwright');
const [adresse, dossier] = process.argv.slice(2);
mkdirSync(dossier, { recursive: true });
let echecs = 0;
const verifie = (nom, ok, detail = '') => {
  if (!ok) echecs++;
  console.log(`${ok ? 'bon  ' : 'RATÉ '} ${nom}${detail !== '' ? ' : ' + detail : ''}`);
};
const nav = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });

for (const [nom, width, height, mobile] of [['ordinateur', 1440, 900], ['portable', 1280, 720], ['tablette', 1180, 820, true], ['tablette-debout', 820, 1180, true], ['telephone', 390, 844, true], ['petit-telephone', 320, 568, true]]) {
  const ctx = await nav.newContext({ viewport: { width, height }, isMobile: !!mobile, hasTouch: !!mobile, deviceScaleFactor: mobile ? 2 : 1 }), p = await ctx.newPage(), fichiers = [];
  p.on('pageerror', e => verifie(nom + ' : erreur de page', false, e.message));
  p.on('response', async r => { if (!r.ok()) verifie(nom + ' : fichier', false, r.status() + ' ' + r.url()); fichiers.push([r.url(), (await r.body().catch(() => '')).length]); });
  await p.goto(adresse, { waitUntil: 'networkidle' });
  await p.locator('.gps img').scrollIntoViewIfNeeded();
  await p.waitForFunction(() => [...document.images].every(i => i.complete && i.naturalWidth), null, { timeout: 15000 }).catch(() => {});
  await p.waitForLoadState('networkidle');
  await p.evaluate(() => scrollTo(0, 0));
  const E = await p.evaluate(() => {
    const boite = e => { const b = e.getBoundingClientRect(); return { x: b.left, y: b.top, d: b.right, b: b.bottom }; }, C = [...document.querySelectorAll('.volets > a')];
    return {
      cartes: C.map(boite), gps: boite(document.querySelector('.gps')), liens: C.map(a => a.getAttribute('href')), autres: document.querySelectorAll('.gps a, .gps button, a .gps').length, deborde: document.documentElement.scrollWidth - innerWidth,
      images: [...document.images].every(i => i.complete && i.naturalWidth), coupes: [...document.querySelectorAll('h1, h2, p, span')].filter(e => e.scrollWidth > e.clientWidth + 1 && e.clientWidth).map(e => e.textContent.slice(0, 30)),
      petits: [...document.querySelectorAll('h1, h2, p, span')].filter(e => parseFloat(getComputedStyle(e).fontSize) < 14).length, premiere: Math.round(performance.getEntriesByName('first-contentful-paint')[0]?.startTime || 0),
    };
  });
  const [g, d] = E.cartes, cote = d.x >= g.d && Math.abs(d.y - g.y) < 2 && Math.abs(d.b - g.b) < 2, pile = d.y >= g.b && Math.abs(d.x - g.x) < 2;
  verifie(`${nom} : ${width > 760 ? 'deux cartes côte à côte, Risques 66 à gauche' : 'deux cartes empilées, Risques 66 en premier'}`, width > 760 ? cote : pile);
  verifie(`${nom} : les liens`, E.liens.join() === 'risques/,jeu/', E.liens.join());
  verifie(`${nom} : la version GPS est dessous et ne se clique pas`, E.gps.y >= Math.max(g.b, d.b) && !E.autres);
  verifie(`${nom} : rien ne déborde, rien n'est coupé, rien d'écrit trop petit`, E.deborde <= 0 && !E.coupes.length && !E.petits, [E.deborde, E.coupes, E.petits].join(' / '));
  verifie(`${nom} : les images sont là`, E.images);
  const ko = Math.round(fichiers.reduce((s, f) => s + f[1], 0) / 1024), lourds = fichiers.filter(f => /blocs|donnees|\.js|\.bin|\.glb/.test(f[0]));
  verifie(`${nom} : page légère`, ko < 500 && !lourds.length, `${ko} ko en ${fichiers.length} fichiers, première image à ${E.premiere} ms ${lourds.map(f => f[0]).join(' ')}`);
  await p.screenshot({ path: `${dossier}/accueil-${nom}.png`, fullPage: true });
  await ctx.close();
}

/** Ouvre une page, attend l'écran d'entrée ou le monde. */
async function ouvre(suite, fait) {
  const p = await nav.newPage({ viewport: { width: 1280, height: 800 } }), manque = [];
  p.on('response', r => { if (r.status() === 404) manque.push(r.url()); });
  await p.goto(adresse + suite, { waitUntil: 'load' });
  await fait(p);
  verifie(`« /${suite} » : aucun fichier absent`, !manque.length, manque.slice(0, 3).join(' '));
  await p.close();
}
for (const [carte, dossierPage, titre, ou] of [[0, 'risques/', 'Quelle commune ?', '#r66 h2'], [1, 'jeu/', 'Les Pyrénées-Orientales en 3D', '#depart h1']])
  await ouvre('', async p => {
    await p.locator('.volets > a').nth(carte).click();
    const h = await p.waitForSelector(ou, { timeout: 60000 }).then(async e => (await e.textContent()).replaceAll('\u00a0', ' ')).catch(() => 'rien');
    verifie(`la carte ${carte + 1} ouvre /${dossierPage}`, new URL(p.url()).pathname.endsWith('/' + dossierPage) && h === titre, h);
    await p.screenshot({ path: `${dossier}/porte-${dossierPage.slice(0, -1)}.png` });
    await p.goBack({ waitUntil: 'load' });
    verifie(`retour depuis /${dossierPage} : l'accueil`, await p.locator('.volets').isVisible());
  });
for (const ancien of ['?x=686576&y=6172664&cap=0.6&q=0', '?mode=avion', '?depart'])
  await ouvre(ancien, async p => {
    await p.waitForURL(u => u.pathname.endsWith('/jeu/'), { timeout: 30000 }).catch(() => {});
    const u = new URL(p.url());
    verifie(`l'ancien lien « /${ancien} » mène au jeu`, u.pathname.endsWith('/jeu/') && u.search === ancien, p.url());
    await p.waitForFunction(() => window.__J, null, { timeout: 60000 }).catch(() => verifie('le programme du jeu démarre', false));
  });
await ouvre('?utm_source=mail', async p => { await p.waitForTimeout(1000); verifie('un lien suivi depuis un mail reste sur l’accueil', await p.locator('.volets').isVisible()); });
// Une partie de bout en bout depuis chaque page. En ligne, les sites de blocs sont écrits par rapport à la racine (« ../canohes-v2-1/... ») : ici aussi, sinon une page rangée
// dans un sous-dossier passerait l'essai et ne trouverait aucun bloc une fois publiée.
for (const page of ['jeu/', 'risques/']) {
  const p = await nav.newPage({ viewport: { width: 1280, height: 800 } }), manque = [];
  let bases = [];
  p.on('response', r => { if (r.status() === 404) manque.push(r.url()); });
  await p.route('**/blocs.json', async route => {
    const t = await (await route.fetch()).json();
    bases = t.bases.map(b => new URL(b, adresse).href);
    await route.fulfill({ json: { ...t, bases: bases.map((_, k) => `relais${k}/`) } });
  });
  await p.route(u => u.href.startsWith(adresse + 'relais'), async route => {
    const [, k, suite] = route.request().url().match(/relais(\d+)\/(.*)$/);
    await route.fulfill({ response: await route.fetch({ url: bases[k] + suite }) }).catch(() => {});
  });
  await p.goto(`${adresse}${page}?x=686576&y=6172664&cap=0.6&essai=1&q=0`, { waitUntil: 'load' });
  await p.waitForFunction(() => window.__pret || window.__erreur, null, { timeout: 300000, polling: 500 }).catch(() => {});
  const v = await p.evaluate(page => { const J = window.__J, S = J?.joueur; return { pret: !!window.__pret, erreur: window.__erreur || '', bloc: page === 'jeu/' ? !!J?.monde?.blocEn(S.x, S.y) : [...J.monde.blocs.values()].some(b => b.pret), route: !!J?.monde?.routeEn(S.x, S.y, S.z, 3), pannes: J?.pannes.size, etapes: J?.etapes }; }, page);
  verifie(`le monde s’ouvre depuis /${page}${page === 'jeu/' ? ', sur une route' : ''}`, v.pret && !v.pannes && v.bloc && (v.route || page !== 'jeu/'), JSON.stringify(v));
  verifie(`/${page} : aucun fichier absent`, !manque.length, manque.slice(0, 3).join(' '));
  await p.close();
}
await nav.close();
console.log(echecs ? `RATÉ : ${echecs}` : 'Tout est bon');
process.exit(echecs ? 1 : 0);
