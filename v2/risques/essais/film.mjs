// Films d'un scénario, image par image : la même simulation sous quatre angles, tous à la même heure. Rend un dossier d'images par angle ; montage.sh les assemble.
// node film.mjs <url> <dossier> <risque> [images par angle] [images par seconde] [numéro d'angle, 0 à 3 : un seul, pour partager le travail entre machines]
import { mkdirSync, writeFileSync } from 'node:fs';
const { chromium } = await import(process.env.PLAYWRIGHT ? process.env.PLAYWRIGHT + '/index.mjs' : 'playwright');
const [url, dos, nom, NB = '120', IPS = '15', SEUL] = process.argv.slice(2), n = +NB, ips = +IPS;
const F = {
  crue: { q: 'commune=66136&risque=crue&cas=moyen', de: 0.12, a: 0.75, plans: [['ensemble', 'hauteur'], ['oblique', 'reel'], ['rasante', 'reel'], ['sol', 'reel']] },
  submersion: { q: 'commune=66037&risque=submersion&cas=2.4', de: 0, a: 1, plans: [['ensemble', 'hauteur'], ['oblique', 'reel'], ['rasante', 'reel'], ['sol', 'reel']] },
  tsunami: { q: 'commune=66037&risque=tsunami&cas=canyon', de: 0.05, a: 0.7, plans: [['ensemble', 'hauteur'], ['oblique', 'hauteur'], ['rasante', 'reel'], ['sol', 'reel']] },
  incendie: { q: 'commune=66215&risque=incendie&px=660071&py=6179012&vent=40', de: 0.02, a: 1, plans: [['ensemble', 'arrivee'], ['oblique', 'reel'], ['front', 'reel'], ['sol', 'reel']] },
  seisme: { q: 'commune=66187&risque=seisme&cas=1996', de: 0, a: 1, plans: [['ensemble', 'mmi'], ['verticale', 'dommage'], ['oblique', 'dommage'], ['rasante', 'dommage']] },
}[nom];
const nav = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-dev-shm-usage'] });
const p = await nav.newPage({ viewport: { width: 1280, height: 720 } }); p.setDefaultTimeout(600000);
p.on('pageerror', e => console.log('ERREUR', String(e)));
await p.goto(`${url}risques/?essai&q=2&${F.q}`, { waitUntil: 'domcontentloaded' });
await p.waitForFunction(() => window.__pret || window.__erreur, null, { timeout: 300000 });
await p.evaluate(() => { window.__R.film = true; window.__R.lance(); });
await p.waitForFunction(() => window.__R.etat === 'fini' && (window.__R.routes || window.__R.risque.id === 'seisme'), null, { timeout: 900000 });
console.log(nom, 'calcul fini');
await p.evaluate(() => { const R = window.__R; R.voitRoutes = false; const c = document.createElement('canvas'); c.width = 1280; c.height = 720; const g = c.getContext('2d');
  window.__photo = titre => { const s = R.J.renderer.domElement, k = Math.max(1280 / s.width, 720 / s.height), w = 1280 / k, h = 720 / k; g.drawImage(s, (s.width - w) / 2, (s.height - h) / 2, w, h, 0, 0, 1280, 720);
    g.fillStyle = 'rgba(22,32,46,.82)'; g.fillRect(0, 672, 1280, 48); g.fillStyle = '#fff'; g.textAlign = 'left'; g.font = '600 20px sans-serif'; g.fillText(`${R.risque.titre}, ${R.commune.n} · ${R.texteHeure()}`, 18, 703); g.textAlign = 'right'; g.font = '16px sans-serif'; g.fillText('Simulation d’étude, pas une prévision · Données IGN', 1262, 702);
    g.font = '600 18px sans-serif'; const l = g.measureText(titre).width; g.fillStyle = 'rgba(22,32,46,.82)'; g.fillRect(14, 14, l + 24, 34); g.fillStyle = '#fff'; g.textAlign = 'left'; g.fillText(titre, 26, 37); return c.toDataURL('image/jpeg', 0.88).slice(23); }; });
let horloge = 1e6;
for (const [v, [plan, mode]] of F.plans.entries()) {
  if (SEUL !== undefined && +SEUL !== v) continue;
  const d = `${dos}/${nom}_${v}`; mkdirSync(d, { recursive: true });
  const t0 = Date.now();
  await p.evaluate(async ([plan, mode, u, t]) => {
    const R = window.__R, J = R.J; R.mode = mode; R.habille(); R.lecture = false; R.regle(R.duree * u); R.camera.choisis(plan);
    const deb = performance.now(); let i = 0;
    while (performance.now() - deb < 90000) { R.image(0.1, t + i * 100, true); if (++i > 40 && !J.monde.enAttente()) break; await new Promise(f => setTimeout(f, 5)); }
    R.dessine(0.05);
  }, [plan, mode, F.de, horloge]);
  horloge += 1e5;
  for (let i = 0; i < n; i++) {
    const b = await p.evaluate(([u, t, dt]) => { const R = window.__R; R.regle(R.duree * u); R.image(dt, t, true); R.dessine(dt); return window.__photo(R.camera.PLANS[R.camera.V.plan] || ''); }, [F.de + ((F.a - F.de) * i) / (n - 1), horloge + (i * 1000) / ips, 1 / ips]);
    writeFileSync(`${d}/${String(i).padStart(4, '0')}.jpg`, Buffer.from(b, 'base64'));
  }
  horloge += 1e5;
  console.log(nom, plan, mode, n, 'images en', ((Date.now() - t0) / 1000).toFixed(0), 's');
}
await nav.close();
