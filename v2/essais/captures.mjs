// Captures du jeu : node captures.mjs <url> <dossier> temoins | nom:x:y:cap[:actions] ...
// actions (séparées par des virgules) : avN = avancer N s ; auto = pilote automatique ; rapide = automatique accélérée ; avion ; hN = hauteur de N m en avion ; attN = attendre N s ;
// oeilH_T = photo à pied : caméra à H m du sol au point demandé, inclinée de T degrés, voiture et boutons cachés (avecui : boutons gardés) ; champN = champ vertical de cette photo en degrés ; ecW_H = taille d'écran ; qN = niveau de qualité ; tactile ; js=<expression sans « : » ni virgule> ; serieN = N captures toutes les 2 s ; sansphotos ou photoslentes = photos aériennes des blocs bloquées, ou en retard de 5 s. Résultat : une image par vue et une ligne de mesures.
import { createRequire } from 'node:module'; import { readFileSync } from 'node:fs'; import { dirname, join } from 'node:path'; import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT || '/home/alex/projets/customs-toolbox-transport/node_modules/playwright');
let [url, dos, ...vues] = process.argv.slice(2); if (vues[0] === 'temoins') vues = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'temoins.json'))).vues.concat(vues.slice(1));
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] }); let mauvais = 0;
// Le voile bleu pâle des changements de lieu : sans carte graphique, une seule image peut durer plusieurs secondes, et la photo sortait toute bleue. Avant chaque photo on attend
// qu'il soit parti ET que deux images aient été dessinées sans lui ; s'il est revenu pendant la photo, on la refait. S'il ne part jamais, c'est une panne du jeu : la vue est ratée.
const sansVoile = p => p.evaluate(() => { const v = document.getElementById('voile'), s = v && getComputedStyle(v); return !v || s.visibility === 'hidden' || +s.opacity < 0.02; });
async function photo(p, options, nom) {
  for (let essai = 0; essai < 5; essai++) {
    const t0 = Date.now(); while (!(await sansVoile(p))) { if (Date.now() - t0 > 90000) throw new Error('le voile du changement de lieu couvre encore la vue après 90 s'); await p.waitForTimeout(300); }
    await p.evaluate(() => Promise.race([new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))), new Promise(r => setTimeout(r, 20000))]));
    if (!(await sansVoile(p))) continue;
    await p.screenshot(options); if (await sansVoile(p)) return; console.log(nom, 'photo refaite : le voile est passé dessus');
  }
  throw new Error('le voile du changement de lieu revient sans cesse');
}
for (const v of vues) {
  const [nom, x, y, cap, act = ''] = v.split(':'), A = act.split(',').filter(Boolean), ec = (A.find(a => /^ec\d/.test(a)) || 'ec1280_720').slice(2).split('_').map(Number), t0 = Date.now();
  const ctx = await b.newContext({ viewport: { width: ec[0], height: ec[1] }, hasTouch: A.includes('tactile'), isMobile: A.includes('tactile') }), p = await ctx.newPage(), err = [];
  p.on('pageerror', e => err.push(e.message)); p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') err.push(m.text().slice(0, 300)); });
  if (A.includes('sansphotos')) await p.route('**/p.jpg', r => r.abort()); else if (A.includes('photoslentes')) await p.route('**/p.jpg', r => setTimeout(() => r.continue().catch(() => {}), 5000));
  try {
    await p.goto(`${url}jeu/?x=${x}&y=${y}&cap=${cap}&essai=1${A.filter(a => /^q\d$/.test(a)).map(a => '&q=' + a[1])}`, { waitUntil: 'load', timeout: 120000 }); await p.waitForFunction(() => window.__pret || window.__erreur, null, { timeout: 300000 }); const tc = ((Date.now() - t0) / 1000).toFixed(0);
    await p.waitForFunction(() => !window.__J || window.__J.monde.enAttente() === 0, null, { timeout: 180000 }).catch(() => {});
    for (const a of A) { let m;
      if ((m = a.match(/^av(\d+)/))) { await p.keyboard.down('ArrowUp'); await p.waitForTimeout(m[1] * 1000); await p.keyboard.up('ArrowUp'); }
      else if (a === 'auto' || a === 'rapide') await p.evaluate(r => window.__J.auto.lance && window.__J.auto.lance({ rapide: r }), a === 'rapide');
      else if (a === 'avion') await p.evaluate(() => window.__J.changeMode ? window.__J.changeMode('avion') : (window.__J.joueur.mode = 'avion'));
      else if ((m = a.match(/^h(\d+)/))) await p.evaluate(h => { const S = window.__J.joueur; S.z = window.__J.monde.solEn(S.x, S.y) + h; S.hauteurSol = h; }, +m[1]);
      else if ((m = a.match(/^att(\d+)/))) await p.waitForTimeout(m[1] * 1000);
      else if (a.startsWith('js=')) await p.evaluate(a.slice(3));
      else if ((m = a.match(/^serie(\d+)/))) for (let k = 0; k < m[1]; k++) { await photo(p, { path: join(dos, `${nom}_${k}.png`), timeout: 120000 }, nom); await p.waitForTimeout(2000); } }
    await p.waitForFunction(() => !window.__J || window.__J.monde.enAttente() === 0, null, { timeout: 120000 }).catch(() => {}); await p.waitForTimeout(2500);
    const oeil = A.map(a => a.match(/^oeil([\d.]+)_?(-?[\d.]+)?/)).find(Boolean);
    const champ = A.map(a => a.match(/^champ([\d.]+)$/)).find(Boolean); // champN = champ vertical de la caméra en degrés, avec oeilH_T : même champ qu'une photo réelle (voir mesures/face_a_face.py)
    if (oeil && !A.includes('avecui')) await p.addStyleTag({ content: 'body > *:not(#gl) { opacity: 0 !important; }' });
    if (oeil) await p.evaluate(async ([x, y, cap, h, t, f]) => {
      const J = window.__J, c = J.camera, T = J.objets && J.objets.tuiles, a = t * Math.PI / 180;
      for (let k = 0; k < 60 && T && T.enAttente(); k++) await new Promise(r => setTimeout(r, 1000));
      if (J.voiture) J.voiture.visible = false;
      // le niveau de détail se juge autour du joueur : il vient là où l'on regarde (sa voiture est sur la route, parfois à 50 m), et le jeu avance un peu avant de s'arrêter
      J.fige = true; Object.assign(J.joueur, { x, y, v: 0 }); const n0 = J.images; for (let k = 0; k < 40 && (k < 8 || J.images < n0 + 4); k++) await new Promise(r => setTimeout(r, 250));
      J.pause = true; await new Promise(r => setTimeout(r, 1000));
      const v = J.monde.versScene(x, y, J.monde.hauteurEn(x, y) + h); c.position.copy(v); c.up.set(0, 1, 0);
      c.lookAt(v.x + Math.cos(cap) * Math.cos(a), v.y + Math.sin(a), v.z - Math.sin(cap) * Math.cos(a)); if (f) { c.fov = f; c.updateProjectionMatrix(); } c.updateMatrixWorld(true);
      for (let k = 1; k < 4; k++) J.objets?.garees?.maj?.(performance.now() + k * 1000); // les voitures garées se rangent selon la distance à l'oeil
    }, [+x, +y, +cap, +oeil[1], +(oeil[2] || 0), champ ? +champ[1] : 0]);
    const i = await p.evaluate(async () => { const J = window.__J; if (!J) return { erreur: window.__erreur }; const n0 = J.images, t0 = performance.now(); await new Promise(r => setTimeout(r, 3000)); const S = J.joueur, R = J.renderer.info;
      return { blocs: [...J.monde.blocs.values()].filter(b => b.pret).length, legers: [...J.monde.legers.values()].filter(b => b.pret).length, triangles: J.mesure ? J.mesure.triangles : R.render.triangles, appels: J.mesure ? J.mesure.appels : R.render.calls, geometries: R.memory.geometries, textures: R.memory.textures, ips: +((J.images - n0) / (performance.now() - t0) * 1000).toFixed(1),
        x: Math.round(S.x), y: Math.round(S.y), z: +(+S.z).toFixed(1), kmh: Math.round(S.v * 3.6), mode: S.mode, tas: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1e6) : null }; });
    await photo(p, { path: join(dos, nom + '.png'), timeout: 180000 }, nom); console.log(nom, 'chargé en', tc, 's', JSON.stringify(i)); if (i.erreur) mauvais++;
  } catch (e) { mauvais++; console.log(nom, 'ECHEC', e.message.split('\n')[0]); await p.screenshot({ path: join(dos, nom + '_echec.png'), timeout: 60000 }).catch(() => {}); }
  if (err.length) console.log('   alertes :', JSON.stringify([...new Set(err)].slice(0, 8))); await ctx.close();
}
await b.close(); process.exitCode = mauvais ? 1 : 0;
