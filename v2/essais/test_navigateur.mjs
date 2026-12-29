// Essai des commandes et de l'API des véhicules dans un vrai navigateur : node v2/essais/test_navigateur.mjs <url> [--q=0] [--son]
// Doigts, clavier, manette simulée, volant tactile, inclinaison, tous les véhicules, avion, téléportation, retour sur la route, vues, son. Une ligne par contrôle.
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT || '/home/alex/projets/customs-toolbox-transport/node_modules/playwright');
const [url, ...args] = process.argv.slice(2),
  q = (args.find(a => a.startsWith('--q=')) || '--q=0').slice(4);

const b = await chromium.launch({
  args: [
    '--use-gl=angle',
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
    '--ignore-gpu-blocklist',
    '--autoplay-policy=no-user-gesture-required',
  ],
});
const ctx = await b.newContext({
    viewport: { width: 820, height: 560 },
    hasTouch: true,
    isMobile: true,
    permissions: ['accelerometer', 'gyroscope', 'magnetometer'],
  }),
  p = await ctx.newPage(),
  erreurs = [];
p.on('pageerror', e => erreurs.push(e.message));
p.on('console', m => m.type() === 'error' && !/404/.test(m.text()) && erreurs.push(m.text().slice(0, 200)));
const cdp = await ctx.newCDPSession(p);
let rates = 0;
const dit = (nom, ok, detail = '') => {
  if (!ok) rates++;
  console.log(ok ? 'ok   ' : 'RATE ', nom, typeof detail === 'string' ? detail : JSON.stringify(detail));
};
/** Attend n images du jeu. */
const images = n =>
  p.evaluate(async k => {
    const J = window.__J,
      a = J.images;
    while (J.images < a + k) await new Promise(r => setTimeout(r, 20));
  }, n);
const etat = () =>
  p.evaluate(() => {
    const { joueur: S, entrees: E, vue } = window.__J;
    return { x: S.x, y: S.y, z: S.z, v: S.v, cap: S.cap, mode: S.mode, vehicule: S.vehicule, haut: S.hauteurSol, ...E, vue: vue.nom };
  });
const doigts = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((c, id) => ({ x: c[0], y: c[1], id })) });
const centre = n =>
  p.evaluate(c => {
    const e = document.querySelector('#commandes .' + c),
      r = e.getBoundingClientRect();
    return e.hidden || !r.width ? null : [r.left + r.width / 2, r.top + r.height / 2, r.width, r.height];
  }, n);
const blocs = () => p.evaluate(() => [...window.__J.monde.blocs.values()].map(b => b.cle + (b.donnees ? '+' : '') + (b.pret ? '+' : '')).join(' '));
const surRoute = () =>
  p.evaluate(() => {
    const { monde: M, joueur: S } = window.__J,
      r = M.routeEn(S.x, S.y, S.z, 1);
    return !!r;
  });

const t0 = Date.now();
await p.goto(`${url}jeu/?x=686576&y=6172664&cap=0.6&essai=1&q=${q}`, { waitUntil: 'load', timeout: 120000 });
await p.waitForFunction(() => window.__pret || window.__erreur, null, { timeout: 300000 });
dit('démarrage', await p.evaluate(() => !!window.__pret), `${((Date.now() - t0) / 1000).toFixed(1)} s`);
await p.waitForTimeout(500);

// ── boutons : assez grands, dans l'écran, sans se chevaucher ──
for (const mode of ['voiture', 'avion']) {
  await p.evaluate(m => window.__J.joueur.mode !== m && window.__J.changeMode(m), mode);
  await p.waitForTimeout(600);
  const L = {};
  for (const n of ['gauche', 'droite', 'gaz', 'frein', 'monte', 'descend', 'klaxon']) {
    const c = await centre(n);
    if (c) L[n] = c;
  }
  const noms = Object.keys(L),
    mal = [];
  for (const n of noms) {
    const [x, y, w, h] = L[n];
    if (Math.min(w, h) < (n === 'klaxon' ? 48 : 60)) mal.push(n + ' petit');
    if (x - w / 2 < 0 || y - h / 2 < 0 || x + w / 2 > 820 || y + h / 2 > 560) mal.push(n + ' hors écran');
    for (const m of noms)
      if (m > n && Math.abs(L[m][0] - x) < (L[m][2] + w) / 2 - 1 && Math.abs(L[m][1] - y) < (L[m][3] + h) / 2 - 1) mal.push(n + ' sur ' + m);
  }
  dit('boutons ' + mode, !mal.length && noms.length >= (mode === 'avion' ? 6 : 5), mal.join(', ') || noms.join(' '));
}
await p.evaluate(() => window.__J.changeMode('voiture'));
await p.waitForFunction(() => window.__J.joueur.mode === 'voiture', null, { timeout: 60000 });
await images(8); // les boutons ont repris leur place de la voiture
await p.waitForTimeout(500);

// ── doigts ──
const gaz = await centre('gaz'),
  gauche = await centre('gauche'),
  droite = await centre('droite'),
  frein = await centre('frein'),
  klaxon = await centre('klaxon');
await doigts('touchStart', [gaz]);
await images(30);
let e = await etat();
dit('doigt sur Avance', e.gaz === 1 && e.v > 1, { gaz: e.gaz, v: +e.v.toFixed(1) });
await doigts('touchStart', [gaz, gauche]);
await images(3);
e = await etat();
dit('deux doigts, gauche', e.gaz === 1 && e.dir === 1, { dir: e.dir });
await doigts('touchMove', [gaz, droite]);
await images(3);
e = await etat();
dit('le doigt glisse vers la droite', e.dir === -1, { dir: e.dir });
await doigts('touchEnd', []);
await images(2);
await doigts('touchStart', [frein]);
await images(45);
e = await etat();
dit('doigt sur Freine, puis recule', e.frein === 1 && e.v < 0.2, { v: +e.v.toFixed(1) });
await doigts('touchEnd', []);
await doigts('touchStart', [klaxon]);
await images(2);
dit('klaxon', (await etat()).klaxon === 1);
await doigts('touchEnd', []);
await images(2);
e = await etat();
dit('tout relâché', !e.gaz && !e.frein && !e.dir && !e.klaxon);

// ── clavier ──
for (const [touche, champ, val] of [
  ['ArrowUp', 'gaz', 1],
  ['KeyW', 'gaz', 1],
  ['ArrowLeft', 'dir', 1],
  ['KeyD', 'dir', -1],
  ['Space', 'main', 1],
  ['KeyH', 'klaxon', 1],
  ['ArrowDown', 'frein', 1],
]) {
  await p.keyboard.down(touche);
  await images(2);
  const v = (await etat())[champ];
  await p.keyboard.up(touche);
  dit('touche ' + touche, v === val, { [champ]: v });
}

// ── volant, inclinaison, accélérateur automatique, manette ──
await p.evaluate(() => window.__J.commandes.regle('volant'));
await p.waitForTimeout(500);
const vo = await centre('volant'),
  R = vo[2] * 0.38,
  sur = a => [vo[0] + R * Math.cos(a), vo[1] + R * Math.sin(a)];
await doigts('touchStart', [sur(-1.57)]);
for (let a = -1.57; a <= -0.5; a += 0.15) await doigts('touchMove', [sur(a)]);
await images(2);
e = await etat();
dit('volant tourné à droite', e.dir < -0.3, { dir: +e.dir.toFixed(2) });
await doigts('touchEnd', []);
await images(2);
dit('volant relâché revient droit', (await etat()).dir === 0);
const accepte = await p.evaluate(() => window.__J.commandes.regle('inclinaison'));
await p.evaluate(() => {
  for (const g of [0, 14]) dispatchEvent(new DeviceOrientationEvent('deviceorientation', { alpha: 0, beta: g, gamma: g }));
});
await images(2);
e = await etat();
dit('tablette penchée', Math.abs(e.dir) > 0.3, { accepte, dir: +e.dir.toFixed(2) });
await p.evaluate(() => {
  dispatchEvent(new DeviceOrientationEvent('deviceorientation', { alpha: 0, beta: 0, gamma: 0 }));
  window.__J.commandes.regle('boutons');
  window.__J.options.gazAuto = true;
});
await images(20);
e = await etat();
dit('accélérateur automatique', e.gaz === 1 && e.v > 0.5, { v: +e.v.toFixed(1) });
await p.evaluate(() => {
  window.__J.options.gazAuto = false;
  const bt = Array.from({ length: 17 }, () => ({ value: 0, pressed: false }));
  bt[7].value = 1;
  navigator.getGamepads = () => [{ connected: true, axes: [0.9, 0, 0, 0], buttons: bt }];
});
await images(3);
e = await etat();
dit('manette', e.gaz === 1 && e.dir < -0.5, { gaz: e.gaz, dir: +e.dir.toFixed(2) });
await p.evaluate(() => {
  navigator.getGamepads = () => [];
});

// ── tous les véhicules, toutes les vues ──
const V = await p.evaluate(() => window.__J.vehicules);
for (const mode of ['voiture', 'avion']) {
  await p.evaluate(m => window.__J.changeMode(m), mode);
  for (const v of V.filter(w => w.mode === mode)) {
    const r = await p.evaluate(async id => {
      const J = window.__J,
        a = { x: J.joueur.x, y: J.joueur.y };
      J.choisitVehicule(id);
      J.simule('9_gaz');
      const S = J.joueur,
        vues = [];
      for (let k = 0; k < 5; k++) {
        J.vueSuivante();
        vues.push(J.vue.nom);
        await new Promise(r => setTimeout(r, 60));
      }
      const ok = [S.x, S.y, S.z, S.v, S.cap, S.tangage, S.roulis, ...J.camera.position.toArray()].every(Number.isFinite);
      return {
        id: S.vehicule,
        ok,
        kmh: Math.round(S.v * 3.6),
        avance: Math.round(Math.hypot(S.x - a.x, S.y - a.y)),
        haut: Math.round(S.hauteurSol),
        vues: [...new Set(vues)].join(' '),
        triangles: J.voiture.userData.triangles,
        sol: J.monde.solEn(S.x, S.y) <= S.z + 0.6,
      };
    }, v.id);
    dit(v.id, r.id === v.id && r.ok && r.sol && r.avance > 5 && (mode === 'voiture' || r.haut > 5), r);
  }
}

// ── retour en voiture, téléportation, retour sur la route ──
await p.evaluate(() => window.__J.changeMode('voiture'));
await p.waitForFunction(() => !window.__J.fige, null, { timeout: 90000 });
await images(4);
e = await etat();
dit('avion vers voiture : posé sur la route', e.mode === 'voiture' && Math.abs(e.haut) < 1.5 && (await surRoute()), { haut: e.haut });
for (const [nom, x, y] of [
  ['Collioure', 706936, 6158493],
  ['Font-Romeu', 620736, 6156615],
  ['hors carte', 712000, 6100000],
]) {
  const t = Date.now(),
    r = await p.evaluate(([a, c]) => window.__J.teleporte(a, c, 0.5), [x, y]);
  await images(3);
  e = await etat();
  dit('téléportation ' + nom, r === true && (await surRoute()), {
    s: +((Date.now() - t) / 1000).toFixed(1),
    ecart: Math.round(Math.hypot(e.x - x, e.y - y)),
  });
}
await p.evaluate(() => window.__J.teleporte(686576, 6172664, 0.6));
await p.evaluate(() => {
  const S = window.__J.joueur;
  S.x += 45;
  S.y -= 38;
});
await images(3);
await p.evaluate(() => window.__J.remetSurRoute());
await images(3);
dit('remets-moi sur la route', await surRoute());

// ── pilote automatique avec ces véhicules, reprise en main ──
if (await p.evaluate(() => !!window.__J.auto.lance)) {
  const a = await etat();
  await p.evaluate(() => window.__J.auto.lance({ rapide: false }));
  await images(160);
  e = await etat();
  dit('pilote automatique', await p.evaluate(() => window.__J.auto.actif), {
    avance: Math.round(Math.hypot(e.x - a.x, e.y - a.y)),
    kmh: Math.round(e.v * 3.6),
  });
  await doigts('touchStart', [gauche]);
  await images(12);
  await doigts('touchEnd', []);
  dit('un appui rend le volant à l’enfant', !(await p.evaluate(() => window.__J.auto.actif)));
}

// ── son : niveau de sortie mesuré ──
const niveau = async (nom, prepare, bas, haut) => {
  const r = await p.evaluate(async code => {
    const J = window.__J,
      X = J.son.noeud && J.son.noeud.context;
    if (!X) return null;
    await X.resume();
    if (!window.__an) {
      window.__an = X.createAnalyser();
      window.__an.fftSize = 8192;
      J.son.noeud.connect(window.__an);
    }
    new Function('J', code)(J);
    for (let k = 0; k < 3; k++) await new Promise(requestAnimationFrame); // sur une machine lente, laisser passer des images
    let m = 0,
      crete = 0,
      n = 0;
    const t = new Float32Array(8192);
    for (let k = 0; k < 14; k++) {
      await new Promise(r => setTimeout(r, 130));
      window.__an.getFloatTimeDomainData(t);
      if (k < 5) continue;
      for (const v of t) {
        m += v * v;
        crete = Math.max(crete, Math.abs(v));
      }
      n += t.length;
    }
    return { etat: X.state, efficace: +Math.sqrt(m / n).toFixed(4), crete: +crete.toFixed(3) };
  }, prepare);
  dit('son ' + nom, !!r && r.efficace >= bas && r.efficace <= haut && r.crete < 1, r || 'pas de contexte');
};
await niveau('à l’arrêt', "J.choisitVehicule('citadine'); J.simule('3_frein')", 0.002, 0.2);
await niveau('en roulant', "J.simule('7_gaz')", 0.005, 0.35);
await niveau('klaxon', 'J.klaxonne(4)', 0.01, 0.45);
await niveau('moto', "J.choisitVehicule('moto'); J.simule('6_gaz')", 0.005, 0.35);
await niveau('sirène', "J.choisitVehicule('pompiers'); J.klaxonne(4)", 0.01, 0.45);
await niveau('coupé', 'J.options.son = false', 0, 0.003);
await niveau('hélicoptère', "J.options.son = true; J.changeMode('avion'); J.choisitVehicule('helico'); J.simule('5_monte')", 0.005, 0.4);
await niveau('avion', "J.choisitVehicule('avion'); J.simule('5_gaz')", 0.005, 0.4);

dit('aucune erreur JavaScript', !erreurs.length, [...new Set(erreurs)].slice(0, 6).join(' | '));
console.log(rates ? `${rates} contrôle(s) ratés` : 'tout est bon');
await b.close();
process.exitCode = rates ? 1 : 0;
