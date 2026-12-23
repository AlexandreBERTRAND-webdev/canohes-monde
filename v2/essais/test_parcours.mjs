// Parcours d'un enfant, de bout en bout, avec les vrais boutons : chargement, accueil, conduite automatique, « Où aller ? », avion, maison, départs directs.
// node v2/essais/test_parcours.mjs <adresse du jeu> <dossier des captures>
// À lancer avec le code des domaines Véhicules et Conduite (essai.yml, entrée « avec »). Aucun appel réseau : ?essai=1.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const PLAYWRIGHT = process.env.PLAYWRIGHT || '/home/alex/projets/customs-toolbox-transport/node_modules/playwright';
const { chromium } = createRequire(import.meta.url)(PLAYWRIGHT);
const [adresse, dossier] = process.argv.slice(2);
mkdirSync(dossier, { recursive: true });
const DEPART = 'x=686576&y=6172664&cap=0.6&q=0&essai=1';

let echecs = 0;
const verifie = (nom, ok, detail = '') => {
  if (!ok) echecs++;
  console.log(`${ok ? 'bon  ' : 'RATÉ '} ${nom}${detail !== '' ? ' : ' + detail : ''}`);
};
const nav = await chromium.launch({
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-dev-shm-usage'],
});
const contexte = (l = 1180, h = 820) =>
  nav.newContext({ viewport: { width: l, height: h }, hasTouch: true, isMobile: true, reducedMotion: 'reduce' });
const image = (p, nom) => p.screenshot({ path: join(dossier, nom + '.png'), timeout: 120000 });
const pret = p => p.waitForFunction(() => window.__pret || window.__erreur, null, { timeout: 240000, polling: 300 });
const attend = async (p, f, delai = 30000, arg = null) => {
  try {
    await p.waitForFunction(f, arg, { timeout: delai, polling: 200 });
    return true;
  } catch {
    return false;
  }
};

async function ouvre(ctx, parametres) {
  const p = await ctx.newPage();
  p.on('pageerror', e => verifie('erreur de page', false, e.message));
  await p.goto(`${adresse}?${DEPART}&${parametres}`, { waitUntil: 'load', timeout: 120000 });
  await pret(p);
  await p.evaluate(() => window.__J.renderer.setPixelRatio(0.35));
  await attend(p, () => !document.querySelector('#accueil.part'), 60000); // l'accueil s'efface en 0,4 s (bien plus sans carte graphique) : un bouton pressé avant ne reçoit rien
  return p;
}
/** Sans carte graphique le jeu tourne à quelques images par seconde : on fait avancer le pilote de n secondes sans dessiner. */
const avance = (p, n) =>
  p.evaluate(n => {
    const J = window.__J;
    let t = performance.now();
    for (let k = 0; k < n * 20 && J.auto.actif && !J.pause; k++) {
      t += 50;
      J.monde.maj?.(0.05, t);
      J.auto.maj(0.05, t);
    }
    return { actif: J.auto.actif, restant: Math.round(J.auto.restant || 0), kmh: Math.round(J.joueur.v * 3.6), attente: J.auto.attente };
  }, n);

/** Une étape : une erreur est notée, et la suite continue. */
async function etape(nom, f) {
  try {
    await f();
  } catch (e) {
    verifie(nom, false, e.message.split('\n')[0]);
  }
}

// 1. écran de chargement, sur tablette et téléphone : le bloc de départ est retenu quelques secondes
for (const [nom, l, h] of [
  ['tablette', 1180, 820],
  ['telephone', 390, 844],
  ['telephonecouche', 844, 390],
])
  await etape('chargement ' + nom, async () => {
    const ctx = await contexte(l, h),
      p = await ctx.newPage();
    await p.route(/\/d\.bin/, async route => {
      await new Promise(r => setTimeout(r, 6000));
      await route.continue().catch(() => {});
    });
    await p.goto(`${adresse}?${DEPART}&accueil=1`, { waitUntil: 'load' });
    await p.waitForTimeout(3500);
    await image(p, 'chargement-' + nom);
    const part = await p.evaluate(() => +document.getElementById('progres')?.getAttribute('aria-valuenow'));
    verifie(`chargement ${nom} : la barre avance`, part > 5 && part < 100, part + ' %');
    await ctx.close();
  });

const ctx = await contexte(),
  p = await ouvre(ctx, 'accueil=1');

// 2. « Conduis pour moi » depuis l'accueil
await etape('accueil', async () => {
  await image(p, 'parcours-accueil');
  await p.click('#accueil .carte-choix.auto');
  verifie('un seul geste : le pilote part', await attend(p, () => window.__J.auto.actif, 60000));
  const e = await avance(p, 12);
  await p.waitForTimeout(1500);
  await image(p, 'parcours-auto');
  verifie('la voiture roule toute seule', e.actif && e.kmh > 5, JSON.stringify(e));
  verifie('le pilote est annoncé', await p.isVisible('#pilote'), await p.innerText('#pilote .texte'));
  await p.click('#b-vite', { force: true });
  verifie('un toucher : Lièvre', await attend(p, () => window.__J.auto.actif && window.__J.auto.allure === 'lievre' && window.__J.auto.rapide));
  await avance(p, 2);
  await p.click('#b-vite', { force: true });
  verifie('un autre : Fusée', await attend(p, () => window.__J.auto.actif && window.__J.auto.allure === 'fusee' && window.__J.auto.rapide));
  verifie('le dessin allumé est celui de l’allure', await attend(p, () => document.querySelector('#b-vite .cran.ici')?.dataset.a === 'fusee'));
  await avance(p, 3);
  await p.waitForTimeout(1200);
  await image(p, 'parcours-vite');
  await p.click('#pilote .stop', { force: true });
  await p.waitForTimeout(500);
  await image(p, 'parcours-ralentit');
  await avance(p, 6);
  verifie('la croix rend le volant', await attend(p, () => !window.__J.auto.actif));
});

// 3. « Où aller ? », puis une destination en automatique jusqu'à l'arrivée
await etape('destination', async () => {
  await p.click('#b-ou', { force: true });
  await p.click('#f-destinations [data-t=chercher]');
  await p.fill('#champ', 'mairie de canohes');
  await p.click('.resultats .ligne');
  await p.click('#f-fiche .auto');
  verifie('« Y aller » : destination gardée', await attend(p, () => window.__J.auto.actif && window.__J.auto.destination?.id === 'canohes', 60000));
  verifie('les fenêtres se ferment et le jeu reprend', await p.evaluate(() => !document.querySelector('.voile') && !window.__J.pause));
  let e = null;
  for (let k = 0; k < 60 && (!e || e.actif); k++) {
    e = await avance(p, 10);
    await p.waitForTimeout(120);
    if (k === 2) await image(p, 'parcours-trajet');
  }
  const d = await p.evaluate(() => {
    const J = window.__J,
      l = J.lieux.find(q => q.id === 'canohes');
    return Math.round(Math.hypot(J.joueur.x - l.x, J.joueur.y - l.y));
  });
  verifie('arrivée à la mairie', !e.actif && d < 120, `à ${d} m, ${JSON.stringify(e)}`);
  await p.waitForTimeout(700);
  await image(p, 'parcours-arrivee');
});

// 4. « Y être » : rideau, puis le lieu
await etape('tout de suite', async () => {
  await p.click('#b-ou', { force: true });
  await p.click('#f-destinations [data-t=mer]');
  await p.locator('.lieu', { hasText: 'Collioure' }).first().click();
  await p.click('#f-fiche .or');
  await p.waitForSelector('#rideau');
  await image(p, 'parcours-rideau');
  verifie('le rideau se lève', await attend(p, () => !document.getElementById('rideau'), 90000));
  const d = await p.evaluate(() => {
    const J = window.__J,
      l = J.lieux.find(q => q.id === 'collioure');
    return Math.round(Math.hypot(J.joueur.x - l.x, J.joueur.y - l.y));
  });
  await p.waitForTimeout(3000);
  await image(p, 'parcours-surplace');
  verifie('posé à Collioure', d < 150, `à ${d} m`);
});

// 5. ma maison, retenue sur l'appareil
await etape('maison', async () => {
  await p.click('#b-pause', { force: true });
  await p.locator('#f-pause .gros', { hasText: 'Maison' }).first().click();
  await p.locator('#f-fiche .simple', { hasText: 'maison ici' }).click();
  await p.waitForTimeout(500);
  await image(p, 'parcours-maison');
  const m = await p.evaluate(() => JSON.parse(localStorage.getItem('maison')));
  verifie('maison gardée sur l’appareil', !!m && Number.isFinite(m.x), m && m.ou);
});

// 6. avion, puis retour en voiture
await etape('avion', async () => {
  await p.click('#b-mode', { force: true });
  verifie('avion en un geste', await attend(p, () => window.__J.joueur.mode === 'avion'));
  await p.waitForTimeout(1500);
  await image(p, 'parcours-avion');
  await p.click('#b-auto', { force: true });
  verifie('l’avion vole tout seul', await attend(p, () => window.__J.auto.actif, 20000));
  await avance(p, 15);
  await p.waitForTimeout(1200);
  await image(p, 'parcours-vol-auto');
  await p.click('#b-mode', { force: true });
  verifie('retour en voiture', await attend(p, () => window.__J.joueur.mode === 'voiture' && !window.__J.auto.actif));
});

// 7. le dernier choix est retenu, et l'adresse peut lancer un départ direct
await etape('dernier choix', async () => {
  await p.close(); // comme un enfant qui ferme le jeu et le rouvre : même appareil, mêmes choix gardés
  const q = await ouvre(ctx, 'accueil=1');
  verifie('le jeu se rouvre', true);
  verifie('« Comme avant » sur le dernier choix', await q.locator('#accueil .carte-choix.auto.dernier').isVisible());
  await q.close();
});
await ctx.close();
for (const [parametre, mode, auto, rapide] of [
  ['mode=avion', 'avion', false, false],
  ['auto=1', 'voiture', true, false],
  ['rapide=1', 'voiture', true, true],
  ['allure=fusee', 'voiture', true, true],
  ['allure=fusee&mode=avion', 'avion', true, true],
])
  await etape(parametre, async () => {
    const c = await contexte(),
      q = await ouvre(c, parametre);
    await attend(q, ([m, a]) => window.__J.joueur.mode === m && window.__J.auto.actif === a && window.__J.ui.enJeu, 60000, [mode, auto]);
    const v = await q.evaluate(() => [window.__J.joueur.mode, !!window.__J.auto.actif, !!window.__J.auto.rapide]);
    verifie('adresse ?' + parametre, String(v) === String([mode, auto, rapide]), v.join(' '));
    await q.waitForTimeout(1500);
    await image(q, 'adresse-' + parametre.replace(/\W+/g, '-'));
    await c.close();
  });

// 8. version sans compte : ni bouton ni texte de compte, dans aucun écran de la pause
await etape('sans compte', async () => {
  const c = await contexte(),
    q = await ouvre(c, 'sanscompte=1');
  const mots = async ou => {
    const t = await q.evaluate(() => document.body.innerText);
    verifie(`sans compte, ${ou} : aucun mot de compte`, !/\bcomptes?\b|e-mail|pseudo|connecte|mes stats/i.test(t.replace(/bertrand\.al\S*/g, '')));
  };
  await mots('en jeu');
  await q.click('#b-pause', { force: true });
  await q.waitForSelector('#f-pause');
  await image(q, 'sanscompte-pause');
  await mots('pause');
  for (const [mot, id] of [['Réglages', 'reglages'], ['trésors', 'tresors'], ['Comment jouer', 'aide']]) { // prettier-ignore
    await q.locator('#f-pause .gros', { hasText: mot }).first().click();
    await q.waitForSelector('#f-' + id);
    await mots(mot);
    await q.keyboard.press('Escape');
    await q.waitForFunction(i => !document.getElementById('f-' + i), id, { timeout: 20000 });
  }
  await c.close();
});
await nav.close();
console.log(echecs ? echecs + ' échec(s)' : 'Tout est bon.');
process.exitCode = echecs ? 1 : 0;
