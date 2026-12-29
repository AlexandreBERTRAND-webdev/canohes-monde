// L'outil « Risques 66 » dans un vrai navigateur : chaque risque de bout en bout, captures sous plusieurs angles, erreurs de page.
// node test_risques.mjs <url du site> <dossier de captures> [risques...]
import { mkdirSync } from 'node:fs';
const { chromium } = await import(process.env.PLAYWRIGHT ? process.env.PLAYWRIGHT + '/index.mjs' : 'playwright');
const [url, dos, ...voulus] = process.argv.slice(2);
mkdirSync(dos, { recursive: true });
const CAS = {
  crue: { q: 'commune=66136&risque=crue&cas=moyen', modes: ['hauteur', 'reel', 'max', 'danger', 'ecart'], attendu: E => E.bilan.pop > 500 && E.bilan.officiel?.accord > 0.35 },
  submersion: { q: 'commune=66037&risque=submersion&cas=2', modes: ['reel', 'ecart'], attendu: E => E.bilan.officiel?.accord > 0.6 },
  tsunami: { q: 'commune=66037&risque=tsunami&cas=canyon', modes: ['reel', 'max'], attendu: E => E.bilan.km2 < 15 },
  incendie: { q: 'commune=66215&risque=incendie&px=660071&py=6179012&vent=40', modes: ['reel', 'arrivee', 'fourchette'], attendu: E => E.bilan.ha > 200 },
  seisme: { q: 'commune=66149&risque=seisme&cas=1996', modes: ['dommage', 'mmi'], attendu: E => E.seisme.communes.length > 5 },
  route: { q: 'commune=66136&risque=route&px=690700&py=6177950&regime=ferme', modes: ['allonge'], attendu: E => !!E.chantier.voie },
};
const nav = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let rate = 0; const dit = (ok, t) => { console.log(ok ? 'ok   ' : 'RATÉ ', t); if (!ok) rate++; };
for (const [nom, c] of Object.entries(CAS)) {
  if (voulus.length && !voulus.includes(nom)) continue;
  const p = await nav.newPage({ viewport: { width: 1440, height: 810 } }), err = []; p.setDefaultTimeout(180000);
  p.on('pageerror', e => err.push(String(e))); p.on('console', m => { if (m.type() === 'error' && !/p\.jpg|ERR_FAILED/.test(m.text())) err.push(m.text()); });
  const t0 = Date.now();
  await p.goto(`${url}risques/?essai&q=2&${c.q}`, { waitUntil: 'domcontentloaded' });
  await p.waitForFunction(() => window.__pret || window.__erreur, null, { timeout: 240000 }).catch(() => err.push('la page ne démarre pas'));
  await p.evaluate(() => { window.__R.film = true; window.__R.lance(); }); // pas d'affichage pendant le calcul : il irait dix fois moins vite
  await p.waitForFunction(() => window.__R.etat === 'fini' && (window.__R.routes || window.__R.risque.id === 'seisme' || window.__R.risque.id === 'route'), null, { timeout: 600000 }).catch(() => err.push('le calcul ne finit pas'));
  console.log(nom, 'calcul fini en', ((Date.now() - t0) / 1000).toFixed(0), 's');
  const ok = await p.evaluate(f => { try { return new Function('return ' + f)()(window.__R); } catch (e) { return String(e); } }, c.attendu.toString());
  dit(ok === true, `${nom} : résultat plausible ${ok === true ? '' : ok}`);
  // la boucle d'affichage est arrêtée pendant les photos : sans carte graphique, elle occupe tout et la photo sort blanche
  const fige = async (plan, u, fichier) => {
    const reste = await p.evaluate(async ([plan, u]) => {
      const R = window.__R, J = window.__J; R.film = true; R.lecture = false; R.regle(R.duree * u); R.camera.choisis(plan);
      const t0 = performance.now(); let i = 0;
      while (performance.now() - t0 < 60000) { R.image(0.1, performance.now(), true); if (++i > 20 && !J.monde.enAttente()) break; await new Promise(f => setTimeout(f, 5)); }
      for (let k = 0; k < 3; k++) { R.image(0.1, performance.now(), true); R.dessine(0.1); await new Promise(f => setTimeout(f, 300)); }
      return J.monde.enAttente();
    }, [plan, u]);
    await p.waitForTimeout(1500);
    await p.screenshot({ path: `${dos}/${nom}_${fichier}.jpg`, type: 'jpeg', quality: 82, timeout: 180000 });
    if (reste) console.log('   ', fichier, 'blocs encore attendus :', reste);
  };
  for (const m of c.modes) { await p.evaluate(m => { window.__R.mode = m; window.__R.habille(); }, m); await fige('ensemble', nom === 'seisme' ? 1 : 0.55, 'mode_' + m); }
  await p.evaluate(() => window.__R.prepareFiche()); await p.pdf({ path: `${dos}/${nom}_fiche.pdf`, preferCSSPageSize: true, printBackground: true });
  await p.evaluate(m => { window.__R.mode = m; window.__R.habille(); }, nom === 'crue' ? 'reel' : c.modes[0]);
  for (const plan of ['oblique', 'rasante', 'sol', 'front']) await fige(plan, nom === 'seisme' ? 1 : nom === 'crue' ? 0.45 : 0.5, 'plan_' + plan);
  const texte = await p.evaluate(() => document.querySelector('.droite').innerText); console.log(texte.replace(/\n+/g, ' | ').slice(0, 1500));
  dit(!err.length, `${nom} : aucune erreur de page ${[...new Set(err)].slice(0, 4).join(' ;; ').slice(0, 900)}`);
  await p.close();
}
// téléphone : rien ne dépasse, le panneau des réglages s'ouvre
if (!voulus.length || voulus.includes('telephone')) {
  const p = await nav.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }); p.setDefaultTimeout(180000);
  await p.goto(`${url}risques/?essai&q=0&commune=66136`, { waitUntil: 'domcontentloaded' });
  await p.waitForFunction(() => window.__pret || window.__erreur, null, { timeout: 240000 }).catch(() => {});
  await p.evaluate(() => { window.__R.film = true; }); await p.waitForTimeout(3000);
  await p.screenshot({ path: `${dos}/tel_carte.jpg`, type: 'jpeg', quality: 80 });
  await p.getByRole('button', { name: 'Réglages' }).click();
  await p.screenshot({ path: `${dos}/tel_reglages.jpg`, type: 'jpeg', quality: 80 });
  dit(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('.haut button, .bas button, .bas select')].filter(e => e.offsetParent && !e.closest('.plans')).every(e => e.getBoundingClientRect().right <= innerWidth + 1)), 'téléphone : pas de débordement');
  // la qualité basse suit un autre chemin de rendu : un feu et une montée de la mer doivent s'y dessiner sans erreur de shader
  for (const [nom, q] of [['feu', 'commune=66215&risque=incendie&px=660071&py=6179012&vent=40&duree=2'], ['mer', 'commune=66037&risque=submersion']]) {
    const err = [], ecoute = m => { if (m.type() === 'error' && !/p\.jpg|ERR_FAILED/.test(m.text())) err.push(m.text()); }; p.on('console', ecoute);
    await p.goto(`${url}risques/?essai&q=0&${q}`, { waitUntil: 'domcontentloaded' });
    await p.waitForFunction(() => window.__pret || window.__erreur, null, { timeout: 240000 }).catch(() => err.push('la page ne démarre pas'));
    await p.evaluate(() => { window.__R.film = true; window.__R.lance(); });
    await p.waitForFunction(() => window.__R.etat === 'fini', null, { timeout: 600000 }).catch(() => err.push('le calcul ne finit pas'));
    await p.evaluate(async () => { const R = window.__R; R.mode = 'reel'; R.habille(); R.lecture = false; R.regle(R.duree); R.camera.choisis('front'); for (let i = 0; i < 40; i++) { R.image(0.1, performance.now(), true); await new Promise(f => setTimeout(f, 20)); } R.dessine(0.1); });
    await p.screenshot({ path: `${dos}/tel_${nom}.jpg`, type: 'jpeg', quality: 80 });
    dit(!err.length, `téléphone, ${nom} : aucune erreur ${[...new Set(err)].join(' ;; ').slice(0, 500)}`); p.off('console', ecoute);
  }
  await p.close();
}
await nav.close();
console.log(rate ? `RATÉ : ${rate}` : 'Tout est bon'); process.exit(rate ? 1 : 0);
