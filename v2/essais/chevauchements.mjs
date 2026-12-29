// Contrôle automatique de l'interface : chevauchements, cibles trop petites, textes coupés, sorties d'écran.
// node v2/essais/chevauchements.mjs <adresse du jeu> <dossier des captures> [formats] [écrans]
//   formats : liste séparée par des virgules parmi FORMATS (défaut : tous) ; écrans : liste parmi ECRANS (défaut : tous)
// Chaque écran est ouvert comme le ferait un joueur (vrais boutons), photographié, puis mesuré dans la page.
// Si le domaine Véhicules n'a pas encore livré #commandes, des boutons témoins sont posés aux places de l'ancienne version (--bas, --cote).
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const PLAYWRIGHT = process.env.PLAYWRIGHT || '/home/alex/projets/customs-toolbox-transport/node_modules/playwright';
const { chromium } = createRequire(import.meta.url)(PLAYWRIGHT);

const FORMATS = {
  tablette: [1180, 820, true],
  tabletteportrait: [820, 1180, true],
  telephone: [390, 844, true],
  telephonecouche: [844, 390, true],
  petit: [360, 640, true],
  moyen: [640, 960, true], // petite tablette debout : la pause passait sous le compteur
  moyencouche: [640, 480, true],
  tablettebasse: [1280, 640, true], // tablette Android, barres du navigateur affichées
  telephonebas: [800, 340, true],
  ordinateur: [1440, 900, false],
  grand: [1920, 1080, false],
};
const LIEU = process.env.LIEU || 'x=686223&y=6172821&cap=0';
const [adresse, dossier, choixFormats, choixEcrans] = process.argv.slice(2);
if (!adresse || !dossier) {
  console.error('Usage : node chevauchements.mjs <adresse> <dossier> [formats] [écrans]');
  process.exit(2);
}
mkdirSync(dossier, { recursive: true });

// ── mesures faites dans la page ──
/** Renvoie la liste des défauts visibles. `racine` : ce qu'on contrôle (affichage en jeu ou fenêtre du dessus). */
function mesure({ enJeu, minimum }) {
  const defauts = [],
    L = innerWidth,
    H = innerHeight;
  const fenetres = [...document.querySelectorAll('.voile')],
    racine = enJeu ? document.body : fenetres.at(-1) || document.getElementById('accueil');
  if (!racine) return ['aucun écran à contrôler'];
  const nomme = e =>
    (e.id
      ? '#' + e.id
      : '.' +
        String(e.className?.baseVal ?? e.className)
          .trim()
          .split(/\s+/)
          .join('.')) + (e.textContent ? ' « ' + e.textContent.trim().slice(0, 24) + ' »' : '');
  const visible = e => {
    const r = e.getBoundingClientRect(),
      s = getComputedStyle(e);
    return r.width > 1 && r.height > 1 && s.visibility !== 'hidden' && +s.opacity > 0.05 && s.display !== 'none';
  };
  // partie réellement visible d'un élément : on coupe par les zones qui défilent
  const vu = e => {
    let { left, top, right, bottom } = e.getBoundingClientRect();
    for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) {
      const s = getComputedStyle(p);
      if (!/(auto|scroll|hidden)/.test(s.overflow + s.overflowX + s.overflowY)) continue;
      const q = p.getBoundingClientRect();
      left = Math.max(left, q.left);
      top = Math.max(top, q.top);
      right = Math.min(right, q.right);
      bottom = Math.min(bottom, q.bottom);
    }
    return { left, top, right, bottom, w: right - left, h: bottom - top };
  };
  const defile = e => {
    for (let p = e.parentElement; p && p !== document.body; p = p.parentElement)
      if (/(auto|scroll)/.test(getComputedStyle(p).overflow + getComputedStyle(p).overflowY + getComputedStyle(p).overflowX)) return true;
    return false;
  };
  const blocs = enJeu
    ? [
        ...document.querySelectorAll(
          '#mini, #plaque, #boutons .bouton, #cadran, #limite, #altitude, #pilote, #b-route, #commune, #annonce, #credit span, #commandes button, #commandes .volant, #commandes [role=button], #commandes .bouton, #commandes .temoin',
        ),
      ]
    : [...racine.querySelectorAll('button, input, a, h1, h2, p, .choix, .reglage-texte, #accueil footer')];
  const boites = blocs
    .filter(visible)
    .map(e => ({ e, r: vu(e) }))
    .filter(q => q.r.w > 2 && q.r.h > 2);
  // 1. deux éléments l'un sur l'autre
  const permis = (a, b) =>
    a.contains(b) ||
    b.contains(a) ||
    (a.id === 'cadran' && /limite|altitude/.test(b.id)) ||
    (b.id === 'cadran' && /limite|altitude/.test(a.id)) ||
    (a.closest('#credit') && b.closest('#credit'));
  // le volant est rond : on mesure jusqu'à la couronne, pas jusqu'au coin de son carré
  const jusqua = (r, c) => {
    const x = (c.left + c.right) / 2,
      y = (c.top + c.bottom) / 2;
    return Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom)) - c.w / 2;
  };
  const rond = e => e.matches('.volant');
  for (let i = 0; i < boites.length; i++)
    for (let k = i + 1; k < boites.length; k++) {
      const { e: a, r: p } = boites[i],
        { e: b, r: q } = boites[k];
      if (permis(a, b)) continue;
      if (rond(a) || rond(b)) {
        const d = rond(a) ? jusqua(q, p) : jusqua(p, q);
        if (d < -2) defauts.push(`chevauchement de ${Math.round(-d)} px : ${nomme(a)} / ${nomme(b)}`);
        continue;
      }
      const l = Math.min(p.right, q.right) - Math.max(p.left, q.left),
        h = Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top);
      if (l > 2 && h > 2) defauts.push(`chevauchement ${Math.round(l)}x${Math.round(h)} : ${nomme(a)} / ${nomme(b)}`);
    }
  for (const { e } of boites) {
    const r = e.getBoundingClientRect();
    // 2. sortie d'écran
    if (!defile(e) && (r.left < -1 || r.top < -1 || r.right > L + 1 || r.bottom > H + 1))
      defauts.push(`hors de l'écran : ${nomme(e)} (${Math.round(r.left)},${Math.round(r.top)} ${Math.round(r.right)},${Math.round(r.bottom)})`);
    // 3. cible trop petite (les liens dans un texte ne sont pas des boutons de jeu)
    if (e.matches('button, input') && (r.width < minimum - 0.5 || r.height < minimum - 0.5))
      defauts.push(`cible de ${Math.round(r.width)}x${Math.round(r.height)} : ${nomme(e)}`);
  }
  // 4. texte coupé
  for (const e of racine.querySelectorAll('b, small, span, p, h1, h2, button, dt, dd')) {
    if (!visible(e) || !e.textContent.trim() || e.querySelector('svg, canvas, img')) continue;
    const s = getComputedStyle(e);
    if (s.overflow !== 'visible' && (e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 6) && s.overflowY !== 'auto')
      defauts.push(`texte coupé : ${nomme(e)}`);
    if (parseFloat(s.fontSize) < 11 && !e.closest('#credit')) defauts.push(`texte de ${s.fontSize} : ${nomme(e)}`);
  }
  // 5. défilement horizontal non voulu
  for (const e of [racine, ...racine.querySelectorAll('.zone, .fenetre, main')])
    if (e.scrollWidth > e.clientWidth + 2) defauts.push(`défilement horizontal : ${nomme(e)} ${e.scrollWidth} > ${e.clientWidth}`);
  // 7. le bouton « Route » : un pouce qui vise un bouton de conduite ne doit pas le toucher
  const route = enJeu && boites.find(q => q.e.id === 'b-route');
  if (route)
    for (const { e, r } of boites) {
      if (!e.closest('#commandes')) continue;
      const h = Math.max(route.r.left - r.right, r.left - route.r.right),
        v = Math.max(route.r.top - r.bottom, r.top - route.r.bottom);
      const d = rond(e) ? jusqua(route.r, r) : Math.max(h, v);
      if (d < 20) defauts.push(`à ${Math.round(d)} px du bouton « Route » : ${nomme(e)}`);
    }
  // 6. le centre de l'écran reste à la route
  if (enJeu) {
    const cx = [L * 0.3, L * 0.7],
      cy = [H * 0.46, H * 0.74];
    for (const { e, r } of boites)
      if (
        !e.closest('#commandes') &&
        Math.min(r.right, cx[1]) - Math.max(r.left, cx[0]) > 4 &&
        Math.min(r.bottom, cy[1]) - Math.max(r.top, cy[0]) > 4
      )
        defauts.push(`couvre la route : ${nomme(e)}`);
  }
  return [...new Set(defauts)];
}

/** Boutons de conduite témoins, aux places de l'ancienne version, tant que le domaine Véhicules n'a pas livré les siens. */
function poseTemoins() {
  if (document.getElementById('commandes') || !matchMedia('(pointer: coarse)').matches) return false;
  const c = document.createElement('div');
  c.id = 'commandes';
  const b = (mot, style, l = 1) => {
    const e = document.createElement('div');
    e.className = 'temoin';
    e.textContent = mot;
    e.style.cssText = `position:fixed;width:calc(var(--t) * ${l});height:calc(var(--t) * ${l});border-radius:34%;background:#fffdf7cc;border:3px solid #1d2b4f;display:grid;place-items:center;font:700 12px sans-serif;${style}`;
    c.append(e);
  };
  // mêmes tailles et mêmes places que commandes.js (voiture)
  c.style.cssText = '--t: clamp(66px, 15.5vmin, 122px); position: fixed; z-index: 9';
  b('gauche', 'left:var(--cote);bottom:var(--bas)');
  b('droite', 'left:calc(var(--cote) + var(--t) * 1.2);bottom:var(--bas)');
  b('avance', 'right:var(--cote);bottom:calc(var(--bas) + var(--t) * .28)', 1.16);
  b('freine', 'right:calc(var(--cote) + var(--t) * 1.36);bottom:var(--bas)');
  b('klaxon', 'right:calc(var(--cote) + var(--t) * 1.53);bottom:calc(var(--bas) + var(--t) * 1.2)', 0.66);
  document.body.append(c);
  return true;
}

/** Les plus longs textes du jeu sur la plaque de rue, et le bouton « Route » dans l'état demandé. '' : tout remettre comme avant. */
function plaqueChargee(etat) {
  const J = window.__J,
    H = J.ui.H,
    A = (J.__avant ||= { rueEn: J.reseau.rueEn, lieuProche: J.objets.lieuProche, ville: H.ville.textContent });
  J.reseau.rueEn = etat ? () => ({ nom: 'Avenue du Maréchal de Lattre de Tassigny', num: 'D 612', nat: 0, lim: 50 }) : A.rueEn;
  J.objets.lieuProche = etat ? () => ({ nom: 'Boulangerie du Soleil', type: 'commerce', couleur: '#d5232f', x: 0, y: 0 }) : A.lieuProche;
  H.ville.textContent = etat ? 'Villefranche-de-Conflent' : A.ville;
  delete J.joueur.coince;
  if (etat === 'bloque' || etat === 'volant')
    Object.defineProperty(J.joueur, 'coince', { get: () => true, set() {}, configurable: true, enumerable: true });
  J.commandes.regle(etat === 'volant' ? 'volant' : 'boutons');
  J.ui.silence();
  if (etat === 'calme')
    setTimeout(
      () => J.ui.annonce('Va où tu veux !', { icone: 'retourroute', sous: 'Route, herbe, chemins. Coincé ? Touche Route.', duree: 60000 }),
      300,
    );
}

// ── écrans, ouverts par les vrais boutons ──
const clique = (p, s) => p.locator(s).first().click({ timeout: 20000, force: true });
const dansPause = async (p, mot) => {
  await clique(p, '#b-pause');
  await p.locator('#f-pause .gros', { hasText: mot }).first().click({ timeout: 20000 });
};
const ECRANS = {
  accueil: { avant: true, va: async () => {} },
  jeu: { enJeu: true, va: p => p.evaluate(() => window.__J.ui.silence()) },
  // trajet automatique, avec le plus long nom de commune du département
  auto: {
    enJeu: true,
    va: p =>
      p.evaluate(() => {
        const J = window.__J,
          faux = {
            actif: true,
            rapide: false,
            destination: { nom: 'Villefranche-de-Conflent', x: 646000, y: 6166000 },
            restant: 43250,
            arrete() {},
            maj() {},
          };
        J.__auto ||= J.auto;
        J.auto = Object.assign({}, J.__auto, faux);
        J.joueur.v = 22;
        J.ui.silence();
        setTimeout(() => J.ui.panneauCommune('Angoustrine-Villeneuve-des-Escaldes', 'Nouvelle commune : 118 sur 226'), 300);
      }),
  },
  consigne: {
    enJeu: true,
    va: p =>
      p.evaluate(() => {
        const texte = 'Au rond-point, prends la deuxième sortie, direction Saint-Laurent-de-Cerdans';
        window.__J.ui.annonce(texte, { icone: 'rondpoint', type: 'etape', duree: 60000 });
      }),
    apres: p =>
      p.evaluate(() => {
        const J = window.__J;
        J.auto = J.__auto;
        J.joueur.v = 0;
        J.ui.silence();
      }),
  },
  etoile: {
    enJeu: true,
    va: p =>
      p.evaluate(() =>
        window.__J.ui.annonce('Étoile trouvée !', { type: 'etoile', scene: 'lac-montagne', sous: 'Lac des Bouillouses · 12 sur 60', duree: 60000 }),
      ),
    apres: p => p.evaluate(() => window.__J.ui.silence()),
  },
  // le bouton « Route » : au calme à côté de la plaque la plus chargée et du premier conseil, puis animé (voiture bloquée), puis avec le volant
  route: { enJeu: true, va: p => p.evaluate(plaqueChargee, 'calme') },
  routebloque: { enJeu: true, va: p => p.evaluate(plaqueChargee, 'bloque') },
  routevolant: { enJeu: true, va: p => p.evaluate(plaqueChargee, 'volant'), apres: p => p.evaluate(plaqueChargee, '') },
  avion: {
    enJeu: true,
    va: async p =>
      p.evaluate(() => {
        const J = window.__J;
        J.changeMode ? J.changeMode('avion') : (J.joueur.mode = 'avion');
        J.joueur.z = (J.joueur.z || 40) + 250;
        J.joueur.v = 60;
      }),
    apres: p =>
      p.evaluate(() => {
        const J = window.__J;
        J.changeMode ? J.changeMode('voiture') : (J.joueur.mode = 'voiture');
        J.joueur.v = 0;
        J.joueur.z = J.monde.hauteurEn(J.joueur.x, J.joueur.y);
      }),
  },
  ou: {
    va: async p => {
      await clique(p, '#b-ou');
      await clique(p, '#f-destinations [data-t=mer]');
    },
  },
  rigolo: {
    va: async p => {
      await clique(p, '#b-ou');
      await clique(p, '#f-destinations [data-t=rigolo]');
    },
  },
  chercher: {
    va: async p => {
      await clique(p, '#b-ou');
      await clique(p, '#f-destinations [data-t=chercher]');
    },
  },
  trouve: {
    va: async p => {
      await clique(p, '#b-ou');
      await clique(p, '#f-destinations [data-t=chercher]');
      await p.fill('#champ', 'coll');
      await p.waitForTimeout(300);
    },
  },
  fiche: {
    va: async p => {
      await clique(p, '#b-ou');
      await clique(p, '#f-destinations [data-t=chateaux]');
      await clique(p, '.lieu');
      await p.waitForSelector('#f-fiche', { timeout: 15000 });
    },
  },
  maison: { va: async p => dansPause(p, 'Maison') },
  carte: {
    va: async p => {
      await clique(p, '#mini');
      await p.waitForTimeout(700);
    },
  },
  tresors: { va: async p => dansPause(p, 'trésors') },
  pause: { va: async p => clique(p, '#b-pause') },
  reglages: { va: async p => dansPause(p, 'Réglages') },
  aide: { va: async p => dansPause(p, 'Comment jouer') },
  compte: { va: async p => dansPause(p, 'compte') },
};
// Échap ferme une fenêtre à la fois ; on attend l'effet avant d'appuyer encore (sinon Échap ouvrirait la pause)
const ferme = async p => {
  for (let n = await p.locator('.voile').count(); n; n = await p.locator('.voile').count()) {
    await p.keyboard.press('Escape');
    await p.waitForFunction(n => document.querySelectorAll('.voile').length < n, n, { timeout: 20000 });
  }
};

const formats = (choixFormats ? choixFormats.split(',') : Object.keys(FORMATS)).filter(f => FORMATS[f]);
const ecrans = (choixEcrans ? choixEcrans.split(',') : Object.keys(ECRANS)).filter(e => ECRANS[e]);
const nav = await chromium.launch({
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-dev-shm-usage'],
});
let total = 0;
for (const nom of formats) {
  const [l, h, tactile] = FORMATS[nom],
    ctx = await nav.newContext({ viewport: { width: l, height: h }, hasTouch: tactile, isMobile: tactile, reducedMotion: 'reduce' }),
    p = await ctx.newPage(),
    alertes = new Set();
  p.on('pageerror', e => alertes.add('erreur : ' + e.message));
  p.on('console', m => {
    if (m.type() === 'error') alertes.add('console : ' + m.text().slice(0, 200));
  });
  await p.goto(`${adresse}jeu/?${LIEU}&essai=1&accueil=1&q=0`, { waitUntil: 'load', timeout: 120000 });
  await p.waitForFunction(() => window.__pret || window.__erreur, null, { timeout: 240000 });
  // sans carte graphique le monde est lent à dessiner : image réduite, seule l'interface nous intéresse ici (FIN=1 pour tout garder)
  if (!process.env.FIN) await p.evaluate(() => window.__J.renderer.setPixelRatio(0.25));
  let enJeu = false;
  for (const id of ecrans) {
    const E = ECRANS[id];
    if (id === 'compte' && (await p.evaluate(() => window.__J.comptes?.sans))) {
      console.log(`${nom} ${id} : version sans compte, écran sauté`);
      continue;
    }
    try {
      if (!E.avant && !enJeu) {
        if (await p.locator('#accueil').count()) await clique(p, '#accueil .conduis');
        await p.waitForTimeout(900);
        enJeu = true;
      }
      if (await p.evaluate(poseTemoins)) alertes.add('boutons de conduite témoins (le domaine Véhicules n’a pas livré les siens)');
      await E.va(p);
      await p.waitForTimeout(E.enJeu ? 1200 : 350);
      // la fenêtre qui vient de s'ouvrir doit être peinte avant la photo : le monde occupe le processeur
      await p.evaluate(() => new Promise(ok => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(ok, 60)))));
      await p.screenshot({ path: join(dossier, `${nom}-${id}.png`), timeout: 90000 });
      const d = await p.evaluate(mesure, { enJeu: !!E.enJeu, minimum: 56 });
      total += d.length;
      console.log(`${nom} ${id} : ${d.length ? d.length + ' défaut(s)' : 'bon'}`);
      for (const x of d) console.log('   ' + x);
      await E.apres?.(p);
    } catch (e) {
      total++;
      console.log(`${nom} ${id} : ECHEC ${e.message.split('\n')[0]}`);
      await p.screenshot({ path: join(dossier, `${nom}-${id}-echec.png`), timeout: 60000 }).catch(() => {});
    }
    await ferme(p);
  }
  for (const a of alertes) console.log(`${nom} : ${a}`);
  await ctx.close();
}
await nav.close();
console.log(total ? `${total} défaut(s)` : 'Aucun défaut.');
process.exitCode = total ? 1 : 0;
