// « Risques 66 » dans un vrai navigateur, par les vrais boutons : chaque risque, un projet, la conduite, le téléphone. Captures et erreurs de page.
// node test_risques.mjs <url du site> <dossier de captures> [crue submersion tsunami incendie seisme route projet conduite telephone accueil prets]
// prets : crue et tempête de Collioure déjà calculées (donnees/pretes), rejouées sans attendre ; seulement si on le demande.
import { mkdirSync } from 'node:fs';
const { chromium } = await import(process.env.PLAYWRIGHT ? process.env.PLAYWRIGHT + '/index.mjs' : 'playwright');
const [url, dos, ...voulus] = process.argv.slice(2), veut = n => !voulus.length || voulus.includes(n);
mkdirSync(dos, { recursive: true });
/** u : moment photographié (part de la durée) ; vues : les couleurs à essayer ; attendu : le résultat est plausible. */
const CAS = {
  crue: { ou: 'x=690700&y=6177900', u: 0.55, vues: ['hauteur', 'danger'], attendu: E => E.bilan.pop > 500 && E.bilan.officiel?.accord > 0.35 },
  submersion: { ou: 'x=702400&y=6177300', u: 1, vues: ['hauteur', 'ecart'], attendu: E => E.bilan.officiel?.accord > 0.6 },
  tsunami: { ou: 'x=702400&y=6177300', u: 0.5, vues: ['hauteur'], attendu: E => E.bilan.km2 < 15 },
  incendie: { ou: 'x=660071&y=6179012', u: 0.5, vues: ['arrivee'], attendu: E => E.bilan.ha > 200 },
  seisme: { ou: 'x=690900&y=6177200', u: 1, vues: ['dommage', 'mmi'], attendu: E => E.seisme.communes.length > 5 },
  route: { ou: 'x=690700&y=6177950', u: 0, vues: ['allonge'], attendu: E => !!E.chantier.voie },
};
const nav = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let rate = 0; const dit = (ok, t) => { console.log(ok ? 'ok   ' : 'RATÉ ', t); if (!ok) rate++; };

/** Une page dont l'affichage s'arrête à la demande : sans carte graphique, il occupe tout et le calcul n'avance plus. */
async function page(q, taille = { width: 1440, height: 810 }, o = {}) {
  const p = await nav.newPage({ viewport: taille, ...o }); p.err = []; p.setDefaultTimeout(180000);
  p.on('pageerror', e => p.err.push(String(e))); p.on('console', m => { if (m.type() === 'error' && !/p\.jpg|ERR_FAILED|429/.test(m.text())) p.err.push(m.text()); });
  await p.addInitScript(() => { const raf = window.requestAnimationFrame.bind(window), garde = []; window.requestAnimationFrame = f => raf(t => (window.__gel ? garde.push(f) : f(t))); window.__degel = () => { window.__gel = false; for (const f of garde.splice(0)) raf(f); }; });
  await p.goto(`${url}risques/?${q}`, { waitUntil: 'domcontentloaded' });
  return p;
}
const prete = async p => { await p.waitForFunction(() => window.__pret || window.__erreur, null, { timeout: 300000, polling: 500 }).catch(() => p.err.push('la page ne démarre pas')); await p.evaluate(() => { window.__gel = true; }); };
/** Avance le monde sans dessiner jusqu'à ce que les blocs soient là, dessine quelques images, arrête, photographie. */
async function photo(p, nom, { u = null, pas = 60 } = {}) {
  const reste = await p.evaluate(async ([u, pas]) => {
    const J = window.__J, R = window.__R, t0 = performance.now(); window.__gel = true;
    for (let i = 0; performance.now() - t0 < 60000; i++) { if (u !== null && R.D) { R.lecture = false; R.t = R.duree * u; } J.dtReel = 0.1; J.pas(0.05, performance.now()); if (i > pas && !J.monde.enAttente()) break; await new Promise(f => setTimeout(f, 5)); }
    const n = J.images; window.__degel(); const t1 = performance.now(); while (J.images < n + 4 && performance.now() - t1 < 60000) await new Promise(f => setTimeout(f, 50));
    window.__gel = true; return J.monde.enAttente();
  }, [u, pas]);
  await p.waitForTimeout(1200);
  await p.screenshot({ path: `${dos}/${nom}.jpg`, type: 'jpeg', quality: 82, timeout: 180000 });
  if (reste) console.log('   ', nom, 'blocs encore attendus :', reste);
  // un bloc introuvable ne lève aucune erreur : sans ce contrôle, un monde sans maisons ni relief fin passait pour bon
  if (/_pres$|^prets_/.test(nom)) { const n = await p.evaluate(() => { const M = window.__J.monde; return [...M.blocs.values(), ...M.legers.values()].filter(b => b.pret).length; }); dit(n > 0, `${nom} : les blocs du monde sont là (${n})`); }
}
const texte = p => p.evaluate(() => document.querySelector('#r66 .r-corps').innerText.replace(/\n+/g, ' | '));
/** Lisible : rien ne sort de l'écran, aucun texte sous 14 px, aucun bouton trop petit, rien ne recouvre le panneau. */
async function lisible(p, nom) {
  const D = await p.evaluate(() => {
    const D = [], vu = e => e.offsetParent && getComputedStyle(e).visibility !== 'hidden';
    if (document.documentElement.scrollWidth > innerWidth) D.push('la page déborde en largeur');
    for (const e of document.querySelectorAll('#r66 *')) {
      if (!vu(e)) continue; const b = e.getBoundingClientRect(), t = [...e.childNodes].some(n => n.nodeType === 3 && n.data.trim());
      if (t && parseFloat(getComputedStyle(e).fontSize) < 14) D.push('texte trop petit : ' + e.textContent.slice(0, 40));
      if (b.width && (b.left < -1 || b.right > innerWidth + 1)) D.push('sort de l’écran : ' + (e.className || e.tagName) + ' ' + e.textContent.slice(0, 30));
      if (e.tagName === 'BUTTON' && b.height < 34) D.push('bouton trop bas : ' + e.textContent);
    }
    if (/\[object|undefined|NaN|Infinity/.test(document.querySelector('#r66').textContent)) D.push('texte cassé');
    const B = ['.r-panneau', '.r-temps', '.r-pastille'].map(s => document.querySelector('#r66 ' + s)).filter(e => e && vu(e)), autres = [...document.querySelectorAll('#explore .ex-haut form, #explore .ex-haut input, #explore .ex-b, #explore .ex-bas button, #boutons .bouton, #mini, #cadran, #plaque')].filter(vu);
    const croise = (a, b) => { const p = a.getBoundingClientRect(), q = b.getBoundingClientRect(); return Math.min(p.right, q.right) - Math.max(p.left, q.left) > 2 && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > 2; };
    B.forEach((a, i) => { for (const b of [...B.slice(i + 1), ...autres]) if (croise(a, b)) D.push(`${a.className} recouvre ${b.id || b.className || b.textContent || b.tagName}`); });
    return [...new Set(D)];
  });
  dit(!D.length, `${nom} : lisible, rien ne se recouvre ${D.slice(0, 5).join(' ;; ')}`);
}
const fin = async (p, nom) => { dit(!p.err.length, `${nom} : aucune erreur de page ${[...new Set(p.err)].slice(0, 4).join(' ;; ').slice(0, 900)}`); await p.close(); };
const calcule = async (p, nom) => {
  const t0 = Date.now(); await p.click('.r-go');
  await p.waitForFunction(() => window.__R.etat === 'fini' && (window.__R.routes || ['seisme', 'route'].includes(window.__R.risque.id)), null, { timeout: 600000, polling: 500 }).catch(async () => p.err.push('le calcul ne finit pas : ' + (await p.evaluate(() => window.__R.message))));
  console.log(nom, 'calcul fini en', ((Date.now() - t0) / 1000).toFixed(0), 's');
};

for (const [nom, c] of Object.entries(CAS)) {
  if (!veut(nom)) continue;
  const p = await page(`essai&q=2&suite=risques&${c.ou}`); await prete(p);
  await p.click(`[data-risque=${nom}]`);
  if (nom === 'crue') { await photo(p, 'crue_0_reglages', { pas: 40 }); await lisible(p, 'réglages de la crue'); }
  await calcule(p, nom);
  const ok = await p.evaluate(f => { try { return new Function('return ' + f)()(window.__R); } catch (e) { return String(e); } }, c.attendu.toString());
  dit(ok === true, `${nom} : résultat plausible ${ok === true ? '' : ok}`);
  await photo(p, `${nom}_1_pres`, { u: c.u });
  await lisible(p, nom); console.log('    ' + (await texte(p)).slice(0, 900));
  for (const v of c.vues) { if (!(await p.$(`[data-mode=${v}]`))) await p.click('.r-autres'); await p.click(`[data-mode=${v}]`); await photo(p, `${nom}_2_${v}`, { u: c.u, pas: 5 }); }
  await p.click('.r-puce'); await p.getByRole('button', { name: 'Prendre du recul' }).click(); await photo(p, `${nom}_3_recul`, { u: c.u });
  if (nom === 'crue') { // fermer pendant que les routes arrivent ne laisse rien derrière
    await p.getByRole('button', { name: 'Fermer cette simulation' }).click(); dit(await p.evaluate(() => !window.__R.D && !window.__J.scene.getObjectByName('nappe')), 'fermer retire l’eau');
  }
  await fin(p, nom);
}
if (voulus.includes('prets')) {
  for (const nom of ['crue', 'submersion']) {
    const p = await page('essai&q=2&suite=risques&x=706936&y=6158493'); await prete(p); await p.click(`[data-risque=${nom}]`); const t0 = Date.now(); await calcule(p, 'prêt, ' + nom);
    const E = await p.evaluate(() => ({ pret: window.__R.pret, images: window.__R.images.length, km2: window.__R.bilan?.km2, routes: !!window.__R.routes?.traces, lieu: window.__R.commune.n }));
    dit(E.pret && E.images > 20 && E.km2 > 0 && E.routes && Date.now() - t0 < 20000, `${nom} : résultat prêt rejoué ${JSON.stringify(E)}`);
    await photo(p, `prets_${nom}`, { u: 0.55 }); await lisible(p, 'prêt, ' + nom); await fin(p, 'prêt, ' + nom);
  }
}
if (veut('projet')) {
  for (const [nom, ou, type, attendu] of [['ecole', 'x=690700&y=6178120', 'ecole', n => n.crue >= 2 && n.mer === 0], ['lotissement', 'x=679500&y=6187300', 'lotissement', n => n.incendie >= 2 && n.mer === 0], ['camping', 'x=702500&y=6177000', 'camping', n => n.mer >= 1], ['route', 'x=686400&y=6172500', 'route', n => n.seisme >= 1]]) {
    const p = await page(`essai&q=2&suite=projet&${ou}`); await prete(p);
    if (nom === 'ecole') { await photo(p, 'projet_0_choix', { pas: 40 }); await lisible(p, 'choix du projet'); }
    await p.click(`[data-projet=${type}]`); await photo(p, `projet_${nom}_1_pose`); await lisible(p, `pose ${nom}`);
    { const avant = await p.evaluate(() => [window.__P.actif.x, window.__P.actif.y]); await p.evaluate(() => { const q = window.__P.actif; window.__J.bus.emet('toucher', { x: q.x + 12, y: q.y + 8 }); }); dit(await p.evaluate(a => window.__P.actif.x !== a[0], avant), `${nom} : toucher le sol déplace le projet`); await p.evaluate(a => { if (!window.__P.actif.trace) window.__J.bus.emet('toucher', { x: a[0], y: a[1] }); }, avant); }
    await p.click('.r-go'); await p.waitForFunction(() => window.__P.etape === 'fini', null, { timeout: 600000, polling: 500 }).catch(() => p.err.push('l’analyse ne finit pas'));
    const N = await p.evaluate(() => window.__P.niveaux); dit(attendu(N || {}), `${nom} : verdict plausible ${JSON.stringify(N)}`); console.log('    ' + (await texte(p)).slice(0, 1100));
    dit(await p.evaluate(() => { const P = window.__P.actif, J = window.__J, v = J.monde.versScene(P.x, P.y, J.monde.solEn(P.x, P.y)).project(J.camera), x = ((v.x + 1) / 2) * innerWidth, y = ((1 - v.y) / 2) * innerHeight, e = document.elementFromPoint(x, y); return e?.id === 'gl'; }), `${nom} : le projet n'est pas caché par le panneau`);
    await photo(p, `projet_${nom}_2_verdict`); await lisible(p, `verdict ${nom}`);
    if (nom === 'ecole') { await p.click('[data-v=crue] .r-lien'); await p.waitForFunction(() => window.__R.etat === 'fini', null, { timeout: 600000, polling: 500 }).catch(() => p.err.push('la crue autour du projet ne finit pas')); await photo(p, 'projet_ecole_3_crue', { u: 0.55 }); await p.getByRole('button', { name: 'Retour au projet' }).click(); dit(!!(await p.$('.r-verdict')), 'retour au verdict'); }
    await fin(p, 'projet ' + nom);
  }
}
if (veut('conduite')) {
  // rouler puis voler dans un lieu inondé : le panneau se replie, la voiture est dans l'eau
  const p = await page('essai&q=2&suite=risques&x=702400&y=6177300'); await prete(p); await p.click('[data-risque=submersion]'); await calcule(p, 'conduite');
  await p.evaluate(() => { const R = window.__R; R.lecture = false; R.t = R.duree; window.__degel(); }); await p.getByRole('button', { name: 'Rouler ici' }).click(); await p.waitForTimeout(15000);
  dit(await p.evaluate(() => document.querySelector('.r-panneau').hidden && !document.querySelector('.r-pastille').hidden), 'au volant, le panneau laisse la place'); await photo(p, 'conduite_1_voiture', { u: 1 }); await lisible(p, 'au volant');
  dit(await p.evaluate(() => { const R = window.__R, D = R.D; for (let k = 0; k < D.nx * D.ny; k += 7) { const x = D.x0 + ((k % D.nx) + 0.5) * D.dx, y = D.y0 + (((k / D.nx) | 0) + 0.5) * D.dx; if (window.__J.monde.crue(x, y) !== undefined) return true; } return false; }), 'le jeu connaît la cote de l’eau');
  await p.click('.r-pastille'); await photo(p, 'conduite_2_panneau', { u: 1, pas: 5 }); await fin(p, 'conduite');
}
if (veut('accueil')) {
  const p = await page('', { width: 1280, height: 800 }); await p.waitForSelector('#depart input'); await p.screenshot({ path: `${dos}/accueil_1.jpg`, type: 'jpeg', quality: 82 });
  await p.fill('#depart input', 'Canet-en-Roussillon'); await p.waitForSelector('#depart .adr-liste button', { timeout: 30000 }).catch(() => p.err.push('aucune adresse proposée'));
  if (await p.$('#depart .adr-liste button')) { await p.click('#depart .adr-liste button'); dit((await p.$$('#depart .dep-mode')).length === 5, 'cinq départs proposés'); await p.screenshot({ path: `${dos}/accueil_2.jpg`, type: 'jpeg', quality: 82 }); await p.click('[data-suite=projet]'); await prete(p); dit(!!(await p.waitForSelector('[data-projet=maison]', { timeout: 60000 }).catch(() => null)), '« Planifier un projet » ouvre les projets'); }
  await fin(p, 'accueil');
}
if (veut('telephone')) {
  const tel = [{ width: 390, height: 844 }, { hasTouch: true, isMobile: true }];
  { const p = await page('essai&q=0&suite=risques&x=690700&y=6177900', ...tel); await prete(p); await photo(p, 'tel_1_choix', { pas: 40 }); await lisible(p, 'téléphone, choix'); await p.click('[data-risque=crue]'); await photo(p, 'tel_2_reglages', { pas: 5 }); await lisible(p, 'téléphone, réglages'); await calcule(p, 'téléphone, crue'); await photo(p, 'tel_3_crue', { u: 0.55 }); await lisible(p, 'téléphone, crue'); await p.click('.r-plie'); await photo(p, 'tel_4_replie', { u: 0.55, pas: 5 }); await lisible(p, 'téléphone, panneau réduit'); await fin(p, 'téléphone, crue'); }
  { const p = await page('essai&q=0&suite=risques&x=660071&y=6179012', ...tel); await prete(p); await p.click('[data-risque=incendie]'); await calcule(p, 'téléphone, feu'); await photo(p, 'tel_5_feu', { u: 0.5 }); await fin(p, 'téléphone, feu'); }
  { const p = await page('essai&q=0&suite=projet&x=702500&y=6177000', ...tel); await prete(p); await p.click('[data-projet=camping]'); await photo(p, 'tel_6_pose'); dit(await p.evaluate(() => { const P = window.__P.actif, J = window.__J, v = J.monde.versScene(P.x, P.y, J.monde.solEn(P.x, P.y)).project(J.camera); return document.elementFromPoint(((v.x + 1) / 2) * innerWidth, ((1 - v.y) / 2) * innerHeight)?.id === 'gl'; }), 'téléphone : le projet se voit au-dessus du panneau'); await lisible(p, 'téléphone, pose'); await p.click('.r-go'); await p.waitForFunction(() => window.__P.etape === 'fini', null, { timeout: 600000, polling: 500 }).catch(() => p.err.push('l’analyse ne finit pas')); await photo(p, 'tel_7_verdict', { pas: 5 }); await lisible(p, 'téléphone, verdict'); await fin(p, 'téléphone, projet'); }
  { const p = await page('essai&q=0&suite=risques&x=702400&y=6177300', ...tel); await prete(p); await p.click('[data-risque=submersion]'); await calcule(p, 'téléphone, mer'); await p.click('.r-plie'); await p.evaluate(() => { const R = window.__R; R.lecture = false; R.t = R.duree; window.__degel(); }); await p.getByRole('button', { name: 'Rouler ici' }).click(); await p.waitForTimeout(15000); await photo(p, 'tel_9_voiture', { u: 1 }); await lisible(p, 'téléphone, au volant'); await fin(p, 'téléphone, au volant'); }
  { const p = await page('essai&q=0&suite=risques&x=690700&y=6177900', { width: 844, height: 390 }, tel[1]); await prete(p); await photo(p, 'tel_8_couche', { pas: 40 }); await lisible(p, 'téléphone couché'); await fin(p, 'téléphone couché'); }
}
await nav.close();
console.log(rate ? `RATÉ : ${rate}` : 'Tout est bon'); process.exit(rate ? 1 : 0);
