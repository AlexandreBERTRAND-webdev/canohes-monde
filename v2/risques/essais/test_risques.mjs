// « Risques 66 » dans un vrai navigateur, par les vrais boutons : chaque risque, un projet, le téléphone. Captures et erreurs de page.
// node test_risques.mjs <url du site> <dossier de captures> [crue submersion tsunami incendie seisme route projet telephone prets]
// prets : crue et tempête de Collioure déjà calculées (donnees/pretes), rejouées sans attendre ; seulement si on le demande.
import { ouvre } from './outils.mjs';
const [url, dos, ...voulus] = process.argv.slice(2), veut = n => !voulus.length || voulus.includes(n), { dit, page, prete, colore, photo, texte, lisible, fin, calcule, danger, legendes, avance, touche, ferme } = await ouvre(url, dos);
/** u : moment photographié (part de la durée) ; vues : les couleurs à essayer ; attendu : le résultat est plausible. */
const CAS = {
  crue: { ou: 'x=690700&y=6177900', u: 0.55, vues: ['hauteur', 'danger'], attendu: E => E.bilan.pop > 500 && E.bilan.officiel?.accord > 0.35 },
  submersion: { ou: 'x=702400&y=6177300', u: 1, vues: ['hauteur', 'ecart'], attendu: E => E.bilan.officiel?.accord > 0.6 },
  tsunami: { ou: 'x=702400&y=6177300', u: 0.5, vues: ['hauteur'], attendu: E => E.bilan.km2 < 15 },
  incendie: { ou: 'x=660071&y=6179012', point: [660071, 6179012], u: 0.5, vues: ['arrivee'], attendu: E => E.bilan.ha > 200 },
  seisme: { ou: 'x=690900&y=6177200', u: 1, vues: ['dommage', 'mmi'], attendu: E => E.seisme.communes.length > 5 },
  route: { ou: 'x=690700&y=6177950', point: [690700, 6177950], u: 0, vues: ['allonge'], attendu: E => !!E.chantier.voie },
};

for (const [nom, c] of Object.entries(CAS)) {
  if (!veut(nom)) continue;
  const p = await page(`essai&q=2&suite=risques&${c.ou}`); await prete(p);
  await danger(p, nom);
  if (c.point) { await avance(p); await touche(p, ...c.point); dit(await p.evaluate(a => window.__R.point && Math.hypot(window.__R.point[0] - a[0], window.__R.point[1] - a[1]) < 150, c.point), `${nom} : le point se place d'un clic sur la carte`); }
  if (nom === 'crue') { await photo(p, 'crue_0_reglages', { pas: 40 }); await lisible(p, 'réglages de la crue'); }
  await calcule(p, nom);
  const ok = await p.evaluate(f => { try { return new Function('return ' + f)()(window.__R); } catch (e) { return String(e); } }, c.attendu.toString());
  dit(ok === true, `${nom} : résultat plausible ${ok === true ? '' : ok}`);
  { const b = await photo(p, `${nom}_1_pres`, { u: c.u }); if (['crue', 'submersion'].includes(nom)) await colore(p, b, nom); }
  await lisible(p, nom); console.log('    ' + (await texte(p)).slice(0, 900));
  for (const v of c.vues) { if (!(await p.$(`[data-mode=${v}]`))) await p.click('.r-autres'); await p.click(`[data-mode=${v}]`); await photo(p, `${nom}_2_${v}`, { u: c.u, pas: 5 }); }
  if (nom !== 'route') await legendes(p, nom); // une route coupée n'a pas de palette : sa légende est celle des repères
  await p.click('.r-corps .r-puce'); await p.getByRole('button', { name: 'Voir le lieu le plus touché' }).click(); await photo(p, `${nom}_3_touche`, { u: c.u });
  if (nom === 'crue') { // fermer pendant que les routes arrivent ne laisse rien derrière
    await p.getByRole('button', { name: 'Fermer cette simulation' }).click(); dit(await p.evaluate(() => !window.__R.D && !window.__J.scene.getObjectByName('nappe')), 'fermer retire l’eau');
  }
  await fin(p, nom);
}
if (voulus.includes('prets')) {
  for (const nom of ['crue', 'submersion']) {
    const p = await page('essai&q=2&suite=risques&x=706936&y=6158493'); await prete(p); await danger(p, nom); const t0 = Date.now(); await calcule(p, 'prêt, ' + nom);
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
if (veut('telephone')) {
  const tel = [{ width: 390, height: 844 }, { hasTouch: true, isMobile: true }];
  { const p = await page('essai&q=0&suite=risques&x=690700&y=6177900', ...tel); await prete(p); await photo(p, 'tel_1_choix', { pas: 40 }); await lisible(p, 'téléphone, choix'); await danger(p, 'crue'); await photo(p, 'tel_2_reglages', { pas: 5 }); await lisible(p, 'téléphone, réglages'); await calcule(p, 'téléphone, crue'); await colore(p, await photo(p, 'tel_3_crue', { u: 0.55 }), 'téléphone, crue'); await lisible(p, 'téléphone, crue'); await p.click('.r-plie'); await photo(p, 'tel_4_replie', { u: 0.55, pas: 5 }); await lisible(p, 'téléphone, panneau réduit'); await fin(p, 'téléphone, crue'); }
  { const p = await page('essai&q=0&suite=risques&x=660071&y=6179012', ...tel); await prete(p); await danger(p, 'incendie'); await avance(p); await touche(p, 660071, 6179012); await calcule(p, 'téléphone, feu'); await photo(p, 'tel_5_feu', { u: 0.5 }); await fin(p, 'téléphone, feu'); }
  { const p = await page('essai&q=0&suite=projet&x=702500&y=6177000', ...tel); await prete(p); await p.click('[data-projet=camping]'); await photo(p, 'tel_6_pose'); dit(await p.evaluate(() => { const P = window.__P.actif, J = window.__J, v = J.monde.versScene(P.x, P.y, J.monde.solEn(P.x, P.y)).project(J.camera); return document.elementFromPoint(((v.x + 1) / 2) * innerWidth, ((1 - v.y) / 2) * innerHeight)?.id === 'gl'; }), 'téléphone : le projet se voit au-dessus du panneau'); await lisible(p, 'téléphone, pose'); await p.click('.r-go'); await p.waitForFunction(() => window.__P.etape === 'fini', null, { timeout: 600000, polling: 500 }).catch(() => p.err.push('l’analyse ne finit pas')); await photo(p, 'tel_7_verdict', { pas: 5 }); await lisible(p, 'téléphone, verdict'); await fin(p, 'téléphone, projet'); }
  { const p = await page('essai&q=0&suite=risques&x=690700&y=6177900', { width: 844, height: 390 }, tel[1]); await prete(p); await photo(p, 'tel_8_couche', { pas: 40 }); await lisible(p, 'téléphone couché'); await p.click('.r-menu'); await photo(p, 'tel_9_couche_outils', { pas: 5 }); await lisible(p, 'téléphone couché, outils'); await fin(p, 'téléphone couché'); }
}
await ferme();
