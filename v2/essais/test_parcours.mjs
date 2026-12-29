// Parcours d'un enfant, de bout en bout, avec les vrais boutons : chargement, accueil, conduite automatique, conduite libre et bouton « Route », « Où aller ? »,
// avion, maison, départs directs, écran d'entrée et sa recherche.
// node v2/essais/test_parcours.mjs <adresse du jeu> <dossier des captures>
// À lancer avec le code des domaines Véhicules et Conduite (essai.yml, entrée « avec »). Aucun appel réseau (?essai=1), sauf la recherche de l'écran d'entrée.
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
  nav.newContext({
    viewport: { width: l, height: h },
    hasTouch: true,
    isMobile: true,
    reducedMotion: 'reduce',
    permissions: ['accelerometer', 'gyroscope', 'magnetometer'],
  });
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
  await p.goto(`${adresse}jeu/?${DEPART}&${parametres}`, { waitUntil: 'load', timeout: 120000 });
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
    await p.goto(`${adresse}jeu/?${DEPART}&accueil=1`, { waitUntil: 'load' });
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
  verifie('conduite automatique : pas de bouton Route', !(await p.isVisible('#b-route')));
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
  // lancé en Fusée, le pilote ralentit en douceur avant de lâcher : quelques secondes de jeu, au plus 40
  let fin = await avance(p, 6);
  for (let n = 0; fin.actif && n < 7; n++) fin = await avance(p, 5);
  verifie('la croix rend le volant', await attend(p, () => !window.__J.auto.actif), JSON.stringify(fin));
});

// 2 bis. l'enfant conduit : boutons, volant et inclinaison jusqu'au bout, l'herbe sans un reproche, un mur, et le bouton « Route »
/** Le jeu avance de n secondes sans dessiner, tous modules compris. Rend ce qu'on a vu passer. */
const roule = (p, n) =>
  p.evaluate(async n => {
    const J = window.__J,
      S = J.joueur,
      b = document.getElementById('b-route'),
      x = S.x,
      y = S.y,
      vu = { bloque: null, vmax: 0, mots: '', dir: 0, tourne: 0 };
    let cap = S.cap;
    for (let k = 0; k < n * 20; k++) {
      J.pas(0.05, performance.now());
      if (b.classList.contains('bloque')) vu.bloque ??= k / 20;
      vu.vmax = Math.max(vu.vmax, Math.round(Math.abs(S.v) * 3.6));
      vu.tourne += Math.abs(Math.atan2(Math.sin(S.cap - cap), Math.cos(S.cap - cap)));
      cap = S.cap;
      if (k % 10 === 0) await new Promise(r => setTimeout(r, 0));
    }
    const A = J.ui.H.annonce;
    if (!A.hidden) vu.mots = A.innerText;
    return {
      ...vu,
      dir: J.entrees.dir,
      tourne: +vu.tourne.toFixed(2),
      fait: Math.round(Math.hypot(S.x - x, S.y - y)),
      plaque: J.ui.H.rue.textContent,
      anime: b.classList.contains('bloque'),
      visible: b.getBoundingClientRect().width > 0,
      coince: !!S.coince,
    };
  }, n);
const surRoute = p => p.evaluate(() => !!window.__J.monde.routeEn(window.__J.joueur.x, window.__J.joueur.y, window.__J.joueur.z, 1));
/** Pose la voiture : 'champ' = 70 m d'herbe devant elle, loin de toute route ; 'mur' = face à un mur, 9 m devant. */
const place = (p, quoi) =>
  p.evaluate(quoi => {
    const J = window.__J,
      M = J.monde,
      S = J.joueur,
      ok = (x, y) => M.blocEn(x, y) && !M.obstacleEn(x, y),
      loin = (x, y) => ok(x, y) && !M.routeEn(x, y, undefined, 12) && Math.abs(M.solEn(x, y) - M.solEn(x + 2, y + 2)) < 0.25,
      { x: x0, y: y0 } = J.depart;
    for (const herbe of quoi === 'champ' ? [true, false] : [false])
      // de l'herbe, de la terre ou de la garrigue ; à défaut, n'importe quel sol libre
      for (let d = 20; d < 1400; d += 12)
        for (let k = 0; k < 24; k++) {
          const x = x0 + d * Math.cos(k * 0.262),
            y = y0 + d * Math.sin(k * 0.262);
          if (herbe && ![0, 1, 2, 12].includes(M.natureEn(x, y))) continue;
          for (let j = 0; j < 8; j++) {
            const cap = j * 0.785,
              en = (av, lat) => [x + Math.cos(cap) * av - Math.sin(cap) * lat, y + Math.sin(cap) * av + Math.cos(cap) * lat],
              tout = (a, b, f) => {
                for (let q = a; q <= b; q += 1) if (![-1.5, 0, 1.5].every(l => f(...en(q, l)))) return false;
                return true;
              };
            if (
              quoi === 'champ'
                ? !(M.natureEn(x, y) !== 13 && tout(-3, 70, loin))
                : !(tout(-6, 9, ok) && [-3, -1.5, 0, 1.5, 3].every(l => [10, 11].some(q => M.obstacleEn(...en(q, l)))))
            )
              continue;
            Object.assign(S, { x, y, cap, v: 0, z: M.hauteurEn(x, y) });
            return { x: Math.round(x), y: Math.round(y), cap: +cap.toFixed(2), sol: M.natureEn(x, y) };
          }
        }
    return null;
  }, quoi);
/** Un doigt posé, déplacé ou levé, comme le navigateur l'annonce. */
const doigt = (p, type, x, y, id = 21) =>
  p.evaluate(
    ([type, x, y, id]) => {
      const e = document.elementFromPoint(x, y) || document.getElementById('gl');
      e.dispatchEvent(
        new PointerEvent('pointer' + type, {
          pointerId: id,
          pointerType: 'touch',
          clientX: x,
          clientY: y,
          bubbles: true,
          cancelable: true,
          isPrimary: false,
        }),
      );
    },
    [type, x, y, id],
  );
const milieu = async (p, s) => {
  const b = await p.locator(s).boundingBox();
  return [b.x + b.width / 2, b.y + b.height / 2, b.width / 2];
};

await etape('commandes', async () => {
  const dir = async () => (await roule(p, 0.05), p.evaluate(() => window.__J.entrees.dir)),
    [gx, gy, gr] = await milieu(p, '#commandes .gauche'),
    [dx, dy] = await milieu(p, '#commandes .droite');
  await doigt(p, 'down', gx, gy, 21);
  const l = [await dir()];
  await doigt(p, 'down', dx, dy, 22);
  l.push(await dir());
  await doigt(p, 'up', dx, dy, 22);
  l.push(await dir());
  await doigt(p, 'move', dx, dy, 21);
  l.push(await dir());
  await doigt(p, 'up', dx, dy, 21);
  l.push(await dir());
  verifie('boutons : gauche, puis droite par-dessus, droite levée, doigt glissé, tout levé', String(l) === '1,-1,1,-1,0', l.join(' '));
  await doigt(p, 'down', gx, gy + gr + 55, 23);
  const a = await dir();
  await doigt(p, 'move', gx, gy + gr * 0.5, 23);
  const b = await dir();
  await doigt(p, 'up', gx, gy, 23);
  verifie('un pouce posé à côté puis glissé sur le bouton', a === 0 && b === 1 && (await dir()) === 0, `${a} puis ${b}`);
  await p.keyboard.down('ArrowLeft');
  const c = [await dir()];
  await p.keyboard.down('ArrowRight');
  c.push(await dir());
  await p.keyboard.up('ArrowRight');
  c.push(await dir());
  await p.keyboard.up('ArrowLeft');
  verifie('clavier : la dernière flèche gagne', String(c) === '1,-1,1', c.join(' '));

  await p.evaluate(() => window.__J.commandes.regle('volant'));
  await p.waitForTimeout(700);
  const [vx, vy, vr] = await milieu(p, '#commandes .volant'),
    sur = q => [vx + vr * 0.8 * Math.cos(q), vy + vr * 0.8 * Math.sin(q)];
  await doigt(p, 'down', ...sur(-1.57));
  for (let q = -1.57; q > -3.2; q -= 0.1) await doigt(p, 'move', ...sur(q));
  const v = [await dir()];
  await doigt(p, 'move', ...sur(-2.9)); // un petit retour doit déjà se sentir
  v.push(await dir());
  await doigt(p, 'up', ...sur(-2.9));
  v.push(await dir());
  await doigt(p, 'down', vx, vy);
  await doigt(p, 'move', vx + vr * 0.62, vy);
  v.push(await dir());
  await doigt(p, 'up', vx + vr * 0.62, vy);
  verifie(
    'volant : à fond, retour immédiat, lâché, puis glissé depuis le milieu',
    v[0] === 1 && v[1] < 0.9 && v[1] > 0.5 && v[2] === 0 && v[3] === -1,
    v.map(q => q.toFixed(2)).join(' '),
  );
  await image(p, 'parcours-volant');

  const accepte = await p.evaluate(() => window.__J.commandes.regle('inclinaison'));
  const penche = async g => {
    await p.evaluate(g => dispatchEvent(new DeviceOrientationEvent('deviceorientation', { alpha: 0, beta: g, gamma: g })), g);
    return dir();
  };
  await penche(0);
  const i = [await penche(1), await penche(20), await penche(-20)];
  verifie(
    'inclinaison : rien à plat, à fond à 20 degrés des deux côtés',
    i[0] === 0 && Math.abs(i[1]) === 1 && i[2] === -i[1],
    `${i.join(' ')}, capteur ${accepte ? 'accepté' : 'refusé'}`,
  );
  await penche(0);
  await p.evaluate(() => window.__J.commandes.regle('boutons'));
  await p.waitForTimeout(500);
});

await etape('rouler où on veut', async () => {
  verifie('le bouton Route est là quand on conduit', await p.isVisible('#b-route'), (await p.innerText('#b-route')).trim());
  await p.evaluate(() => window.__J.ui.silence());
  const ou = await place(p, 'champ');
  verifie('un champ est trouvé', !!ou, JSON.stringify(ou));
  await p.keyboard.down('ArrowUp');
  const r = await roule(p, 7);
  verifie(
    'en plein champ : elle roule, sans un mot ni un signe',
    r.vmax > 15 && r.fait > 15 && r.bloque === null && !/route|hors|revien|attention/i.test(r.mots) && r.visible,
    JSON.stringify(r),
  );
  verifie('elle est restée dans le champ', !(await surRoute(p)));
  verifie('la plaque dit où l’on est, sans reproche', !!r.plaque && !/hors|route/i.test(r.plaque), r.plaque);
  await p.keyboard.down('ArrowLeft');
  const t = await roule(p, 3);
  await p.keyboard.up('ArrowLeft');
  verifie('elle tourne dans l’herbe', t.dir === 1 && t.tourne > 0.8, `${t.tourne} rad en 3 s`);
  await image(p, 'parcours-champ');
  await p.evaluate(() => window.__J.missions.lance('chat'));
  await place(p, 'champ');
  await roule(p, 8);
  verifie('une mission continue hors des routes', (await p.evaluate(() => window.__J.missions.enCours()?.id)) === 'chat');
  await p.evaluate(() => (window.__J.missions.arrete(), window.__J.ui.silence()));
  await p.keyboard.up('ArrowUp');
});

for (const aide of [true, false])
  await etape('mur, aide ' + aide, async () => {
    const nom = aide ? 'avec l’aide' : 'sans l’aide';
    if (!aide) {
      await p.click('#b-pause', { force: true });
      await p.locator('#f-pause .gros', { hasText: 'Réglages' }).first().click();
      verifie('l’aide dit ce qu’elle fait', /ne te retient jamais/.test(await p.innerText('#f-reglages')));
      await p.locator('#f-reglages [aria-label="Aide à la conduite"] [role=radio]', { hasText: 'Non' }).click();
      for (const id of ['reglages', 'pause']) {
        await p.keyboard.press('Escape');
        await p.waitForFunction(i => !document.getElementById('f-' + i), id, { timeout: 20000 });
      }
      await p.waitForSelector('#commandes .gaz', { timeout: 20000 });
    }
    verifie(`${nom} : réglage pris`, (await p.evaluate(() => window.__J.options.aide)) === aide);
    const ou = await place(p, 'mur'),
      cdp = await ctx.newCDPSession(p),
      [ax, ay] = await milieu(p, '#commandes .gaz'),
      [bx, by] = await milieu(p, '#b-route .disque');
    verifie(`${nom} : un mur est trouvé`, !!ou, JSON.stringify(ou));
    await roule(p, 0.1); // la voiture est posée
    const touche = (type, ...l) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: l.map(([x, y], id) => ({ x, y, id })) });
    await touche('touchStart', [ax, ay]);
    let r = null,
      total = 0,
      loin = 0;
    const mur = await p.evaluate(() => [window.__J.joueur.x, window.__J.joueur.y]);
    while (total < 20 && !r?.anime) {
      r = await roule(p, 0.5);
      total += 0.5;
      loin = Math.max(loin, await p.evaluate(a => Math.hypot(window.__J.joueur.x - a[0], window.__J.joueur.y - a[1]), mur));
    }
    // deux issues valables : le bouton appelle, ou elle s'est dégagée toute seule et roule déjà plus loin
    verifie(
      `${nom} : contre le mur, le bouton s’anime ou elle se dégage seule`,
      r.anime || (loin > 25 && r.vmax > 15),
      `${r.anime ? 'bouton animé' : 'dégagée'} au bout de ${total} s, à ${Math.round(loin)} m du mur au plus, ${JSON.stringify(r)}`,
    );
    if (!aide) await image(p, 'parcours-bloque');
    // l'accélérateur reste tenu : c'est un second doigt qui touche « Route »
    const avant = await p.evaluate(() => [window.__J.joueur.x, window.__J.joueur.y]);
    await touche('touchStart', [ax, ay], [bx, by]);
    const remise = await attend(p, () => !window.__J.fige && !document.getElementById('b-route').classList.contains('bloque'), 20000);
    await p.waitForTimeout(700);
    verifie(
      `${nom} : un toucher la remet sur la route`,
      remise && (await surRoute(p)),
      JSON.stringify(await p.evaluate(a => Math.round(Math.hypot(window.__J.joueur.x - a[0], window.__J.joueur.y - a[1])) + ' m plus loin', avant)),
    );
    const s = await roule(p, 2);
    verifie(`${nom} : l’accélérateur toujours tenu, elle repart`, s.vmax > 5, JSON.stringify(s));
    await touche('touchEnd');
    await roule(p, 0.1);
  });
await p.evaluate(() => {
  window.__J.options.aide = true;
  localStorage.setItem('options', JSON.stringify({ ...JSON.parse(localStorage.getItem('options')), aide: true }));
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
  verifie('en avion : pas de bouton Route', !(await p.isVisible('#b-route')));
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
  for (const [mot, id] of [
    ['Réglages', 'reglages'],
    ['trésors', 'tresors'],
    ['Comment jouer', 'aide'],
  ]) {
    // prettier-ignore
    await q.locator('#f-pause .gros', { hasText: mot }).first().click();
    await q.waitForSelector('#f-' + id);
    await mots(mot);
    await q.keyboard.press('Escape');
    await q.waitForFunction(i => !document.getElementById('f-' + i), id, { timeout: 20000 });
  }
  await c.close();
});
// 9. écran d'entrée : un nom de lieu courant, puis le jeu de voiture à cet endroit
await etape('écran d’entrée', async () => {
  const c = await contexte(390, 844),
    p = await c.newPage();
  p.on('pageerror', e => verifie('erreur de page', false, e.message));
  await p.goto(`${adresse}jeu/?q=0`, { waitUntil: 'load', timeout: 120000 });
  for (const [demande, attendu] of [
    ['Canigou', 'Le Canigou'],
    ['Canet plage', 'Plage de Canet'],
  ]) {
    await p.fill('.adr-champ', demande);
    await p.waitForSelector('.adr-liste button', { timeout: 30000 });
    const L = await p.locator('.adr-liste button').allTextContents();
    verifie(`écran d’entrée : « ${demande} »`, L[0] === attendu, L.join(' | '));
    await image(p, 'parcours-entree-' + demande.replace(' ', '-'));
  }
  await p.locator('.adr-liste button').first().click();
  await p.click('.dep-mode[data-mode=voiture]');
  await pret(p);
  const l = await p.evaluate(async () => {
    const but = (await (await fetch('donnees/lieux.json')).json()).find(l => l.id === 'canet'),
      S = window.__J.depart;
    return { d: Math.round(Math.hypot(S.x - but.x, S.y - but.y)), route: !!window.__J.monde.routeEn(S.x, S.y, S.z, 1) };
  });
  verifie('écran d’entrée : la voiture démarre sur la route, à la plage', l.d < 60 && l.route, JSON.stringify(l));
  await c.close();
});
await nav.close();
console.log(echecs ? echecs + ' échec(s)' : 'Tout est bon.');
process.exitCode = echecs ? 1 : 0;
