// Joue comme un enfant : node v2/essais/test_enfant.mjs <url> <dossier des captures> [nom:x:y:cap:mode[:secondes]] ...
// Sans lieu : trois villages, des parkings de supermarché, la mer, la montagne et l'avion (LIEUX), soit dix minutes de jeu. Sur GitHub : essai.yml, vues = « enfant [lieux] ».
// mode : route (posé sur la route la plus proche), ici (posé au point exact, parking ou place), avion. Pouce sur l'accélérateur, coups de volant au hasard, marche arrière quand ça bloque,
// bouton « Route » après quatre secondes sur place. Vraies touches du clavier, jeu avancé par pas de 1/20 s sans dessiner (J.pas).
// Rapport : temps sur place, plus longue prise, voiture au-dessus ou au-dessous du sol, sauts, chocs ; une capture toutes les 6 s de jeu, une à chaque choc (3 au plus par lieu),
// et la même vue dessinée deux fois, l'œil avancé de 5 mm : ce qui change entre les deux clignote (surfaces confondues). Les deux images sont gardées quand une tache est nette.
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT || '/home/alex/projets/customs-toolbox-transport/node_modules/playwright');
const [url, dossier, ...choix] = process.argv.slice(2);
mkdirSync(dossier, { recursive: true });
const LIEUX = [
  'canohes:686285:6172830:-2.047:route:75',
  'ille:669020:6174771:1.5:route:60',
  'collioure:706828:6158448:-1.96:route:60',
  'parking-super-u-thuir:680100:6171300:0.3:ici:60',
  'parking-porte-espagne:690150:6174512:0.05:ici:60',
  'parking-carrefour-claira:693100:6186100:1.56:ici:45',
  'mer-argeles:703902:6161123:0.159:route:60',
  'mer-banyuls:710651:6153203:1.761:route:45',
  'montagne-font-romeu:620365:6155699:-1.27:route:60',
  'montagne-prats:657178:6145027:-3.025:route:45',
  'avion-perpignan:691243:6177816:1.031:avion:45',
  'avion-collioure:707273:6158300:2.853:avion:45',
];
let graine = 7;
const alea = () => (graine = (graine * 1664525 + 1013904223) >>> 0) / 4294967296;
const nav = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-dev-shm-usage'] });
let mauvais = 0;
for (const lieu of choix.length ? choix : LIEUX) {
  const [nom, x, y, cap, mode, duree = 45] = lieu.split(':'),
    ctx = await nav.newContext({ viewport: { width: 1180, height: 820 }, hasTouch: true, isMobile: true, reducedMotion: 'reduce' }),
    p = await ctx.newPage(),
    erreurs = [];
  graine = 7; // chaque lieu se rejoue seul à l'identique
  p.on('pageerror', e => erreurs.push(e.message.slice(0, 200)));
  // sans carte graphique une image prend plusieurs secondes : le dessin attend pendant que le jeu avance, et ne reprend que pour les captures
  await p.addInitScript(() => {
    const raf = window.requestAnimationFrame.bind(window),
      file = [];
    window.__gel = on => ((window.__gele = on), on || file.splice(0).forEach(f => raf(f)));
    window.requestAnimationFrame = f => (window.__gele ? file.push(f) : raf(f));
  });
  try {
    await p.goto(`${url}jeu/?x=${x}&y=${y}&cap=${cap}&essai=1`, { waitUntil: 'load', timeout: 120000 });
    await p.waitForFunction(() => window.__pret || window.__erreur, null, { timeout: 300000, polling: 300 });
    const pret = () => p.waitForFunction(() => window.__J.monde.enAttente(700) === 0, null, { timeout: 90000, polling: 400 }).catch(() => {});
    await pret();
    console.log(`${nom} : prêt`);
    await p.evaluate(
      ([x, y, cap, mode]) => {
        const J = window.__J,
          M = J.monde,
          S = J.joueur;
        if (mode === 'ici') Object.assign(S, { x, y, cap, v: 0, z: M.hauteurEn(x, y) });
        if (mode === 'avion') J.changeMode('avion');
        window.__E = async n => {
          const V = J.engins.V,
            r = { d: 0, surPlace: 0, choc: 0, haut: 0, bas: 0, saut: 0, ou: '' };
          for (let k = 0; k < n * 20; k++) {
            const a = { x: S.x, y: S.y, z: S.z };
            J.pas(0.05, performance.now());
            const d = Math.hypot(S.x - a.x, S.y - a.y);
            r.d += d;
            if (S.mode === 'voiture') {
              const e = V.etat,
                h = S.z - M.hauteurEn(S.x, S.y, S.z);
              if (e.contact > 0.3) r.choc++;
              if (!e.enLair && h > 0.35 && h > r.haut) ((r.haut = h), (r.ou = `${S.x.toFixed(1)}:${S.y.toFixed(1)}`));
              if (h < -0.35 && h < r.bas) ((r.bas = h), (r.ou = `${S.x.toFixed(1)}:${S.y.toFixed(1)}`));
              if (d < 3 && Math.abs(S.z - a.z) > 0.45) ((r.saut = Math.max(r.saut, Math.abs(S.z - a.z))), (r.ou ||= `${S.x.toFixed(1)}:${S.y.toFixed(1)}`));
            }
            if (k % 5 === 0) await new Promise(r => setTimeout(r, 0));
          }
          return { ...r, x: S.x, y: S.y, z: S.z, cap: S.cap, kmh: Math.abs(S.v) * 3.6, hsol: S.hauteurSol, mode: S.mode };
        };
      },
      [+x, +y, +cap, mode]
    );
    const tenus = new Set(),
      tient = async (...L) => {
        for (const t of [...tenus]) if (!L.includes(t)) (tenus.delete(t), await p.keyboard.up(t));
        for (const t of L) if (!tenus.has(t)) (tenus.add(t), await p.keyboard.down(t));
      },
      image = async n => {
        const i = await p.evaluate(() => (window.__gel(false), window.__J.images));
        await pret();
        await p.waitForFunction(i => window.__J.images > i + 2, i, { timeout: 60000, polling: 100 }).catch(() => {});
        await p.screenshot({ path: join(dossier, `${nom}-${n}.jpg`), type: 'jpeg', quality: 70, timeout: 120000 });
        await p.evaluate(() => window.__gel(true));
      },
      /** Part de l'image qui change quand la caméra avance de 5 mm : une ou deux pour mille d'habitude (bords), bien plus quand deux surfaces se confondent. */
      clignote = async n => {
        const c = await p.evaluate(async () => {
          const J = window.__J,
            R = J.renderer,
            g = R.getContext(),
            l = g.drawingBufferWidth,
            h = g.drawingBufferHeight,
            lit = () => {
              R.setRenderTarget(null);
              R.clear();
              R.render(J.scene, J.camera);
              const t = new Uint8Array(l * h * 4);
              g.readPixels(0, 0, l, h, g.RGBA, g.UNSIGNED_BYTE, t);
              return t;
            };
          J.pause = true;
          J.camera.updateMatrixWorld(true);
          const a = lit();
          J.camera.position.addScaledVector(J.camera.getWorldDirection(J.camera.position.clone()), 0.005);
          J.camera.updateMatrixWorld(true);
          const b = lit(),
            C = 24,
            cases = new Map();
          let total = 0;
          for (let k = 0; k < a.length; k += 4) {
            if (Math.abs(a[k] - b[k]) + Math.abs(a[k + 1] - b[k + 1]) + Math.abs(a[k + 2] - b[k + 2]) < 90) continue;
            total++;
            const i = (k / 4) % l,
              j = h - 1 - Math.floor(k / 4 / l),
              q = Math.floor(i / C) + ':' + Math.floor(j / C);
            cases.set(q, (cases.get(q) || 0) + 1);
          }
          J.pause = false;
          const pires = [...cases].filter(c => c[1] > C * C * 0.12).sort((a, b) => b[1] - a[1]),
            photo = t => {
              const o = new OffscreenCanvas(l, h),
                x = o.getContext('2d'),
                I = x.createImageData(l, h);
              for (let j = 0; j < h; j++) I.data.set(t.subarray((h - 1 - j) * l * 4, (h - j) * l * 4), j * l * 4);
              for (let k = 3; k < I.data.length; k += 4) I.data[k] = 255;
              x.putImageData(I, 0, 0);
              return o.convertToBlob({ type: 'image/png' }).then(b => new Promise(ok => Object.assign(new FileReader(), { onload: e => ok(e.target.result) }).readAsDataURL(b)));
            };
          return {
            photos: pires[0]?.[1] > C * C * 0.3 ? [await photo(a), await photo(b)] : [], pourMille: +((total / (l * h)) * 1000).toFixed(2), taches: pires.length, pires: pires.slice(0, 4).map(([q, n]) => `${q.split(':').map(v => v * C).join('/')} sur ${l}x${h} (${n})`) };
        });
        c.photos.forEach((d, k) => writeFileSync(join(dossier, `${nom}-${n}-clignote-${'ab'[k]}.png`), Buffer.from(d.split(',')[1], 'base64')));
        return { n, ...c };
      };
    await image('00');
    const B = { place: 0, prise: 0, longue: 0, chocs: 0, d: 0, routes: 0, recule: 0, alertes: [], cl: [] };
    B.cl.push(await clignote(0));
    let volant = 0,
      fin = 0,
      recule = 0,
      chocs = 0,
      der = null;
    for (let t = 0; t < +duree; t += 0.5) {
      if (t >= fin) ((volant = alea() < 0.45 ? 0 : alea() < 0.5 ? 1 : -1), (fin = t + (volant ? 0.5 : 0.5 + alea() * 2)));
      const cote = volant ? [volant > 0 ? 'ArrowLeft' : 'ArrowRight'] : [];
      if (mode === 'avion') await tient(...cote, ...(t % 9 < 2.5 ? ['ArrowUp'] : t % 9 > 7.5 ? ['ArrowDown'] : []));
      else await tient(recule > 0 ? 'ArrowDown' : 'ArrowUp', ...cote);
      recule -= 0.5;
      const r = await p.evaluate(n => window.__E(n), 0.5);
      B.d += r.d;
      if (r.d < 0.5 && mode !== 'avion') ((B.place += 0.5), (B.prise += 0.5));
      else B.prise = 0;
      B.longue = Math.max(B.longue, B.prise);
      if (r.haut > 0.35 || r.bas < -0.35 || r.saut) B.alertes.push(`${t} s : ${r.haut > 0.35 ? `${r.haut.toFixed(2)} m au-dessus du sol ` : ''}${r.bas < -0.35 ? `${(-r.bas).toFixed(2)} m sous le sol ` : ''}${r.saut ? `saut de ${r.saut.toFixed(2)} m ` : ''}${r.ou}`);
      if (r.choc) {
        B.chocs++;
        if (chocs < 3 && !(der?.choc > 0)) (await image(`choc${++chocs}`), console.log(`   ${nom} choc${chocs} à ${r.x.toFixed(1)}:${r.y.toFixed(1)} cap ${r.cap.toFixed(2)}`));
      }
      if (B.prise === 1.5 && alea() < 0.6) ((recule = 1.5), B.recule++);
      if (B.prise >= 4) (await p.keyboard.press('KeyR'), B.routes++, (B.prise = 0));
      if ((t + 0.5) % 6 === 0) {
        await image(String(t + 0.5).padStart(2, '0'));
        if ((t + 0.5) % 18 === 0) B.cl.push(await clignote(t + 0.5));
      }
      der = r;
    }
    await p.evaluate(() => window.__gel(false));
    await tient();
    console.log(`${nom} : ${Math.round(B.d)} m en ${duree} s, ${der.mode}, fin à ${der.x.toFixed(0)}:${der.y.toFixed(0)} ${mode === 'avion' ? `à ${Math.round(der.hsol)} m du sol` : ''} | sur place ${B.place} s, plus longue prise ${B.longue} s | demi-secondes avec choc ${B.chocs}, marches arrière ${B.recule}, « Route » ${B.routes}`);
    for (const a of B.alertes.slice(0, 8)) console.log('   ' + a);
    for (const c of B.cl) console.log(`   à ${c.n} s, ce qui change en avançant l'œil de 5 mm : ${c.pourMille} pour mille, ${c.taches} taches ${c.pires.join(', ')}`);
    if (B.longue > 6) mauvais++;
  } catch (e) {
    mauvais++;
    console.log(nom, 'ECHEC', e.message.split('\n')[0]);
    await p.screenshot({ path: join(dossier, nom + '-echec.png'), timeout: 60000 }).catch(() => {});
  }
  if (erreurs.length) ((mauvais += 1), console.log('   erreurs de page :', JSON.stringify([...new Set(erreurs)].slice(0, 6))));
  await ctx.close();
}
await nav.close();
console.log(mauvais ? `RATÉ ${mauvais}` : 'bon');
process.exitCode = mauvais ? 1 : 0;
