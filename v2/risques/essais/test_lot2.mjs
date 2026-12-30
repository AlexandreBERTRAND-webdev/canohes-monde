// Le lot 2 du cahier des charges (le scénario et la frise du temps), exigence par exigence, dans un vrai navigateur et par les vrais boutons. Chaque essai laisse une capture cdcNN_*.jpg.
// node test_lot2.mjs <url du site> <dossier de captures> [08 10 16 25 32 36 37 38 39 70 75]   (32 : la frise sur un téléphone)
import { ouvre } from './outils.mjs';
const [url, dos, ...voulus] = process.argv.slice(2), veut = (...L) => !voulus.length || L.some(n => voulus.includes(n));
const { nav, dit, page, prete, avance, photo, regarde, lisible, fin, erreurs, calcule, danger, ecran, ferme } = await ouvre(url, dos);
const FEU = [660071, 6179012], AFEU = `x=${FEU[0]}&y=${FEU[1]}`, CANET = 'x=702400&y=6177300';
const etape = (p, id) => p.click(`[data-etape=${id}]`), lisE = p => p.evaluate(() => ({ t: window.__R.t, duree: window.__R.duree, nom: window.__R.nom, lecture: window.__R.lecture, etat: window.__R.etat, vue: { ...window.__J.explore.vue } }));
const heures = p => p.evaluate(() => ({ scenario: document.querySelector('.r-heure').textContent, ecoule: document.querySelector('.r-ecoule').textContent }));
const curseur = '.r-rail input';
/** Va à une heure par le clavier, comme à la main. */
async function vaA(p, t) { await p.focus(curseur); await p.keyboard.press('Home'); for (let i = 0; i < 130 && (await lisE(p)).t < t - 1; i++) await p.keyboard.press('ArrowRight'); return (await lisE(p)).t; }
/** Le scénario B est calculé, montré, et compté. */
const attendB = p => p.waitForFunction(() => { const R = window.__AB; return !window.__R.branche && R.B && (R.B.routes || R.B.seisme) && R.B.local; }, null, { timeout: 600000, polling: 300 }).then(() => true, () => { p.err.push('le scénario B ne finit pas'); return false; });
/** Part des points de la carte qui diffèrent nettement entre deux images. */
async function ecart(p, a, b) {
  const Q = await p.evaluate(() => { const Q = []; for (let y = 4; y < innerHeight; y += 5) for (let x = 4; x < innerWidth; x += 5) if (document.elementFromPoint(x, y)?.id === 'gl') Q.push([x, y]); return Q; });
  return regarde(a, async (I, [Q, b64]) => { const im = await createImageBitmap(await (await fetch('data:image/jpeg;base64,' + b64)).blob()), c = new OffscreenCanvas(im.width, im.height), g = c.getContext('2d'); g.drawImage(im, 0, 0); const d = g.getImageData(0, 0, im.width, im.height).data; let n = 0; for (const [x, y] of Q) { const q = I.lis(x, y), k = 4 * (y * im.width + x); if (Math.abs(q[0] - d[k]) + Math.abs(q[1] - d[k + 1]) + Math.abs(q[2] - d[k + 2]) > 75) n++; } return n / Q.length; }, [Q, b.toString('base64')]);
}
async function feu(q = '') { const p = await page(`essai&q=2&${AFEU}${q}`); await prete(p); await avance(p); await danger(p, 'incendie'); await p.click('[data-cle=point]'); return p; }

if (veut('08')) {
  const p = await page(`essai&q=2&${CANET}`); await prete(p); await avance(p);
  /** Tous les réglages affichés ont une valeur, une unité dite et des bornes. */
  const regles = () => p.evaluate(() => { document.querySelectorAll('.r-corps details').forEach(d => { d.open = true; }); const D = []; let n = 0; for (const i of document.querySelectorAll('.r-corps input, .r-corps select')) { if (i.type === 'file' || /cherche|nom$/.test(i.closest('form')?.className || '')) continue; if (i.type === 'range') { n++; const o = i.closest('label, .r-champ, div').querySelector('output')?.textContent || ''; if (i.min === '' || i.max === '' || !(+i.value >= +i.min && +i.value <= +i.max)) D.push('sans bornes : ' + i.ariaLabel); if (!/\d.*[^\d\s.,]/.test(o)) D.push(`sans unité : ${i.ariaLabel} « ${o} »`); } else if (i.tagName === 'SELECT' && i.closest('.r-champ')) { n++; if (i.selectedIndex < 0) D.push('sans valeur : ' + i.textContent.slice(0, 30)); } } return { n, D }; });
  for (const r of ['crue', 'submersion', 'tsunami', 'incendie', 'seisme']) { await danger(p, r); const V = await regles(); dit(V.n > 0 && !V.D.length, `CDC-08 ${r} : ${V.n} réglages, tous avec valeur, unité et bornes ${V.D.join(' ; ')}`); }
  await danger(p, 'submersion');
  for (const e of ['lieu', 'danger', 'secours', 'population']) { await etape(p, e); const V = await regles(); await photo(p, `cdc08_${e}`, { pas: 5 }); await lisible(p, `CDC-08 étape ${e}`); dit(!V.D.length && (await p.evaluate(() => document.querySelector('.r-corps').innerText.length)) > 60, `CDC-08 étape ${e} : ${V.n} réglages avant de lancer ${V.D.join(' ; ')}`); }
  dit((await lisE(p)).etat === 'repos', 'CDC-08 rien n’est lancé pendant qu’on règle'); await calcule(p, 'CDC-08, lancé depuis la dernière étape'); await photo(p, 'cdc08_lance', { u: 1 }); dit((await lisE(p)).etat === 'fini', 'CDC-08 le scénario réglé se lance'); await fin(p, 'CDC-08');
}

if (veut('36', '37', '38', '16', '10', '39', '25', '70')) {
  const p = await feu(); await p.fill('[data-cle=debut]', '14:30').catch(() => {}); await calcule(p, 'feu');
  if (veut('38')) {
    await p.click('[data-cle=change]'); await p.fill('[data-cle=debut]', '14:30'); await p.press('[data-cle=debut]', 'Tab'); await etape(p, 'bilan'); const t = await vaA(p, 7200), H = await heures(p), T = await p.evaluate(() => document.querySelector('.r-commandes').innerText.replace(/\s+/g, ' ')); await photo(p, 'cdc38_deux_heures');
    dit(t === 7200 && /^16 h 30/.test(H.scenario) && /^2 h/.test(H.ecoule) && /heure du scénario/i.test(T) && /temps écoulé/i.test(T), `CDC-38 début 14 h 30, deux heures plus tard : ${JSON.stringify(H)}, nommées à l’écran`);
  }
  if (veut('36')) {
    await p.click('[data-mode=reel]'); const t = await vaA(p, 7200); await avance(p, { pas: 90 }); const a = await photo(p, 'cdc36_1_h2'); await p.keyboard.press('End'); const loin = await photo(p, 'cdc36_2_fin'); const t2 = await vaA(p, 7200), b = await photo(p, 'cdc36_3_retour_h2');
    const memes = await ecart(p, a, b), autres = await ecart(p, a, loin); dit(t === t2 && memes < 0.005 && autres > memes * 4 + 0.01, `CDC-36 revenir à H+2 redonne l’image de H+2 : ${(100 * memes).toFixed(2)} % de points changés, contre ${(100 * autres).toFixed(2)} % à la fin du scénario`);
    await p.click('[data-cle=recule]'); const r = (await lisE(p)).t; await p.click('[data-cle=avance]'); const f = (await lisE(p)).t; dit(r < t && f === t, `CDC-36 un pas en arrière puis en avant : ${t} → ${r} → ${f} s`);
    const c = await p.evaluate(() => { const b = document.querySelector('.r-rail input').getBoundingClientRect(); return [b.left, b.top + b.height / 2, b.width]; }); await p.mouse.move(c[0] + c[2] * 0.3, c[1]); await p.mouse.down(); await p.mouse.move(c[0] + c[2] * 0.7, c[1], { steps: 6 }); await p.mouse.up(); const E = await lisE(p); dit(Math.abs(E.t / E.duree - 0.7) < 0.03 && !E.lecture, `CDC-36 le curseur se tire à la souris : ${(100 * E.t / E.duree).toFixed(0)} % du scénario`);
    await p.click('[data-cle=joue]'); const l1 = (await lisE(p)).lecture; await p.click('[data-cle=joue]'); dit(l1 && !(await lisE(p)).lecture, 'CDC-36 lire, puis arrêter');
  }
  if (veut('37')) {
    await avance(p, { pas: 5 }); const P = await p.evaluate(() => [...document.querySelectorAll('[data-repere]')].map(e => [e.dataset.repere, e.textContent])); console.log('     repères :', JSON.stringify(P)); dit(P.some(q => q[0] === 'secours') && P.filter(q => q[0] !== 'tous').length >= 2, `CDC-37 ${P.length} repères sur la frise`);
    const vrais = await p.evaluate(() => ({ batiment: window.__R.local.premier, route: null }));
    for (const [id] of P.filter(q => q[0] !== 'tous')) { await p.click(`[data-repere=${id}]`); const H = await heures(p), E = await lisE(p), mot = await p.innerText(`[data-repere=${id}] b`); dit(!E.lecture && mot.includes(H.ecoule) && (id !== 'batiment' || Math.abs(E.t - vrais.batiment) < 1), `CDC-37 « ${id} » mène à ${H.ecoule} (repère : ${mot.trim()})`); }
    await photo(p, 'cdc37_reperes'); await lisible(p, 'CDC-37');
  }
  if (veut('16')) {
    const V = await p.evaluate(() => [...document.querySelectorAll('[data-cle=vitesse] option')].map(o => o.textContent)); dit(['1 s = 1 min', '1 s = 5 min', '1 s = 30 min', 'Tout en 60 s'].every(v => V.includes(v)), `CDC-16 vitesses proposées : ${V.join(', ')}`);
    await p.selectOption('[data-cle=vitesse]', 'tout'); await p.focus(curseur); await p.keyboard.press('Home'); await p.evaluate(() => window.__degel()); await p.waitForTimeout(500);
    const s = await p.evaluate(async () => { const t0 = performance.now(); document.querySelector('[data-cle=joue]').click(); let v = window.__R.t, fin = 0; Object.defineProperty(window.__R, 't', { configurable: true, enumerable: true, get: () => v, set: n => { v = n; if (!fin && n >= window.__R.duree) fin = performance.now(); } }); while (!fin && performance.now() - t0 < 120000) await new Promise(f => setTimeout(f, 50)); Object.defineProperty(window.__R, 't', { configurable: true, enumerable: true, writable: true, value: v }); return (fin - t0) / 1000; // l'heure exacte où la frise touche la fin : sans carte graphique, une image prend plus d'une seconde
 }), E = await lisE(p); dit(Math.abs(s - 60) <= 5 && E.t === E.duree, `CDC-16 le scénario entier défile en ${s.toFixed(1)} s (60 à 5 près)`);
    for (const [v, n] of [[60, '1 min'], [300, '5 min'], [1800, '30 min']]) { await p.selectOption('[data-cle=vitesse]', String(v)); const r = await p.evaluate(async () => { const R = window.__R, c = document.querySelector('.r-rail input'); c.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true })); document.querySelector('[data-cle=joue]').click(); const L = []; let v = R.t; Object.defineProperty(R, 't', { configurable: true, enumerable: true, get: () => v, set: n => { v = n; L.push([n, performance.now()]); } }); const t0 = performance.now(); while ((performance.now() - t0 < 7000 || (L.length < 4 && performance.now() - t0 < 90000)) && v < R.duree * 0.7) await new Promise(f => setTimeout(f, 20)); R.lecture = false; Object.defineProperty(R, 't', { configurable: true, enumerable: true, writable: true, value: v }); const a = L[0], b = L.at(-1); return (b[0] - a[0]) / ((b[1] - a[1]) / 1000); }); dit(Math.abs(r / v - 1) < 0.12, `CDC-16 « 1 s = ${n} » : ${r.toFixed(0)} s simulées par seconde`); }
    await p.evaluate(() => { window.__gel = true; }); await p.selectOption('[data-cle=vitesse]', 'tout'); await photo(p, 'cdc16_timelapse', { u: 0.6 });
  }
  if (veut('10', '39', '25', '70')) {
    // une route coupée, un ordre d'évacuation, un deuxième départ de feu : tous pris en cours de route, sans relancer
    const A = await p.evaluate(() => ({ no: window.__AB.A.no, ha: window.__AB.A.bilan.prudent.ha }));
    await vaA(p, 3600); await p.click('[data-cle=change]'); await p.click('[data-type=route]'); await p.click('[data-cle=b-centre]'); await photo(p, 'cdc10_1_route_en_pose'); await p.click('[data-cle=b-ajoute]'); await attendB(p);
    const N = await p.evaluate(() => ({ noms: window.__AB.B.routes.noms, coupees: window.__AB.B.routes.traces?.length, avant: window.__AB.A.routes.traces?.length, memeFeu: window.__AB.B.feu === window.__AB.A.feu })); dit(N.noms?.length === 1 && !!N.noms[0] && N.memeFeu, `CDC-10 route coupée une heure après le départ, sans recalculer le feu ${JSON.stringify(N)}`);
    await p.click('[data-type=ordre]'); await p.click('[data-cle=b-ajoute]'); const lisO = () => p.evaluate(() => [...document.querySelectorAll('[data-evenement]')].map(e => [e.dataset.evenement, e.querySelector('b').textContent])); const avant = await lisO();
    const i = avant.findIndex(q => q[0] === 'ordre'); await p.click(`[data-cle=e${i}-tot]`); const apres = await lisO(), o = apres.find(q => q[0] === 'ordre'); dit(o[1] !== avant[i][1] && /45 min/.test(o[1]), `CDC-10 l’ordre d’évacuation s’avance de 15 min : ${avant[i][1]} → ${o[1]}`);
    await p.click('[data-type=depart]'); const q = await ecran(p, FEU[0] - 900, FEU[1] - 700); await p.mouse.click(...q); await p.click('[data-cle=b-ajoute]'); await attendB(p); const D = await p.evaluate(() => ({ A: window.__AB.A.no, ha: window.__AB.B.bilan.prudent.ha, nom: window.__R.nom, t: window.__R.t })); dit(D.A === A.no && D.ha > A.ha && D.nom === 'B', `CDC-10 deuxième départ de feu : ${D.ha.toFixed(0)} ha contre ${A.ha.toFixed(0)}, le scénario A est gardé`);
    await avance(p, { pas: 10 }); const T = await p.evaluate(() => document.querySelectorAll('.r-traits .r-voulu').length); dit(T === 3, `CDC-10 trois changements, trois repères sur la frise (${T})`); await photo(p, 'cdc10_2_trois_changements'); await lisible(p, 'CDC-10');
    if (veut('39')) {
      await etape(p, 'bilan'); await p.click('[data-mode=reel]'); await vaA(p, 10800); await photo(p, 'cdc39_1_B'); const b = await lisE(p); await p.click('[data-montre=A]'); await photo(p, 'cdc39_2_A'); const a = await lisE(p); dit(a.nom === 'A' && b.nom === 'B' && a.t === b.t && ['x', 'y', 'd', 'e', 'a'].every(k => a.vue[k] === b.vue[k]), `CDC-39 A et B : même vue, même heure (${a.t} s)`);
      const C = await p.evaluate(() => [...document.querySelectorAll('.r-tableau')].map(t => ({ titre: t.caption.textContent, l: [...t.querySelectorAll('tbody tr')].map(r => [...r.children].map(c => c.innerText.replace(/\s+/g, ' ')).join(' | ')) }))); for (const t of C) console.log('    ', t.titre, '\n       ', t.l.join('\n        ')); dit(C.length === 3 && C[0].l.length === 3 && C.slice(1).every(t => t.l.length), 'CDC-39 les trois réglages qui diffèrent sont listés, puis les écarts');
      const imA = await photo(p, 'cdc39_3_A_fin', { u: 1 }); await p.click('[data-montre=B]'); const imB = await photo(p, 'cdc39_4_B_fin', { u: 1 }), e = await ecart(p, imA, imB); dit(e > 0.005, `CDC-39 A et B ne montrent pas la même image (${(100 * e).toFixed(1)} % de points changés)`);
      await p.click('[data-mode=ab]'); await photo(p, 'cdc39_5_ensemble'); await p.evaluate(() => document.querySelector('.r-comparaison').scrollIntoView()); await photo(p, 'cdc39_6_tableau'); await lisible(p, 'CDC-39');
    }
    if (veut('70')) await statuts(p, 'feu, A et B');
    if (veut('25')) {
      await p.evaluate(() => { navigator.clipboard.writeText = async t => { window.__lien = t; }; }); await etape(p, 'bilan'); await p.click('[data-cle=lien]'); await p.waitForFunction(() => window.__lien, null, { polling: 100 }); const lien = await p.evaluate(() => window.__lien), lu = q => q.evaluate(() => ({ commune: window.__L.commune.n, selection: window.__L.selection?.nom || null, valeurs: window.__R.valeurs.incendie, departs: window.__R.departs, evenements: window.__AB.B.scenario.evenements, chiffres: [...document.querySelectorAll('.r-chiffres dd')].map(e => e.textContent) }));
      const cx = await nav.newContext({ viewport: { width: 1440, height: 900 } }), p2 = await cx.newPage(); p2.err = []; p2.setDefaultTimeout(180000); p2.on('pageerror', e => p2.err.push(String(e))); await p2.addInitScript(() => { const raf = window.requestAnimationFrame.bind(window), garde = []; window.requestAnimationFrame = f => raf(t => (window.__gel ? garde.push(f) : f(t))); window.__degel = () => { window.__gel = false; for (const f of garde.splice(0)) raf(f); }; });
      await p2.goto(lien, { waitUntil: 'domcontentloaded' }); await prete(p2); await attendB(p2); await etape(p2, 'bilan'); await etape(p, 'bilan'); const [a, b] = [await lu(p), await lu(p2)]; dit(JSON.stringify(a) === JSON.stringify(b), `CDC-25 lien de ${lien.length} caractères ouvert dans un autre navigateur, sans compte : même scénario\n        ${JSON.stringify(a)}\n        ${JSON.stringify(b)}`); await photo(p2, 'cdc25_autre_navigateur', { u: 1 }); await cx.close();
      const [f] = await Promise.all([p.waitForEvent('download'), p.click('[data-cle=fichier]')]), chemin = `${dos}/cdc25_scenario.json`; await f.saveAs(chemin); const p3 = await page('essai&q=1&' + CANET); await prete(p3); await etape(p3, 'lieu'); await p3.evaluate(() => document.querySelectorAll('.r-corps details').forEach(d => { d.open = true; })); await p3.setInputFiles('[data-cle=ouvrir]', chemin); await attendB(p3); await etape(p3, 'bilan'); const c = await lu(p3); dit(JSON.stringify(a) === JSON.stringify(c), 'CDC-25 le fichier enregistré se rouvre à l’identique'); await fin(p3, 'CDC-25 fichier');
    }
    if (veut('10')) {
      await p.evaluate(() => window.__degel()); await p.evaluate(() => { window.__gel = true; }); if (!(await p.$('[data-evenement]'))) { await etape(p, 'bilan'); await p.click('[data-cle=vers-deroule]'); }
      for (let n = 3; n > 0; n--) { await p.click('[data-cle=e0-non]'); await p.waitForFunction(n => document.querySelectorAll('[data-evenement]').length === n - 1 && !window.__R.branche, n, { timeout: 300000 }); }
      const F = await p.evaluate(() => ({ B: !!window.__AB.B, nom: window.__R.nom, no: window.__AB.A.no })); dit(!F.B && F.nom === 'A' && F.no === A.no, `CDC-10 les trois se suppriment, on retrouve A ${JSON.stringify(F)}`);
    }
  }
  await fin(p, 'feu');
}

/** Tout texte du bilan qui porte un chiffre porte aussi son origine. */
async function statuts(p, nom) {
  await etape(p, 'bilan'); await p.evaluate(() => document.querySelectorAll('.r-corps details').forEach(d => { d.open = true; }));
  const X = await p.evaluate(() => { const D = [], C = [...document.querySelectorAll('.r-chiffres > div, .r-corps details:not(.r-sources) > ul > li, .r-tableau:not(.r-reglages) tbody tr')], ph = document.querySelector('.r-phrase'); let n = 0; const bon = (e, t) => { if (!/\d/.test(t)) return; n++; const s = e?.querySelector('[data-statut]') || (e?.matches?.('[data-statut]') ? e : null); if (!s || !['mesuré', 'officiel', 'estimé', 'supposé'].includes(s.dataset.statut) || !/ · \S/.test(s.textContent)) D.push(t.slice(0, 70)); }; for (const e of C) { const q = e.cloneNode(true); q.querySelectorAll('[data-statut]').forEach(m => m.remove()); bon(e, q.textContent); } bon(ph.nextElementSibling, ph.textContent); return { n, D }; });
  dit(X.n > 1 && !X.D.length, `CDC-70 ${nom} : ${X.n} textes chiffrés, tous avec leur statut et leur source ${X.D.join(' ;; ')}`);
}
if (veut('70')) {
  const p = await page(`essai&q=2&${CANET}`); await prete(p); await avance(p);
  for (const r of ['submersion', 'seisme', 'route']) { if (r === 'route') { await p.goto(`${url}risques/?essai&q=2&x=690700&y=6177950`, { waitUntil: 'domcontentloaded' }); await prete(p); await avance(p); } await danger(p, r); if (r === 'route') { await avance(p); await p.evaluate(() => { const J = window.__J; J.explore.vole({ x: 690700, y: 6177950, d: 900, e: 1.2 }, 0.01); }); await avance(p); const q = await ecran(p, 690700, 6177950); await p.mouse.click(...q); } else if (await p.$('[data-cle=point]')) await p.click('[data-cle=point]'); await calcule(p, 'CDC-70 ' + r); await statuts(p, r); await photo(p, `cdc70_${r}`, { u: 1 }); await lisible(p, `CDC-70 ${r}`); await etape(p, 'danger'); }
  await fin(p, 'CDC-70');
}
if (veut('75')) {
  const p = await page(`essai&q=2&${CANET}`); await prete(p); await avance(p); await danger(p, 'submersion');
  const etat = () => p.evaluate(() => ({ etat: window.__R.etat, D: !!window.__R.D, images: window.__R.images.length, legende: !!document.querySelector('.r-legende:not([hidden]) section:nth-child(2)'), chiffres: document.querySelectorAll('.r-chiffres dd').length, frise: !document.querySelector('.r-temps').hidden, pied: document.querySelector('.r-pied').innerText.replace(/\n+/g, ' | ') }));
  await p.click('.r-go'); await p.waitForFunction(() => window.__R.images.length > 2, null, { polling: 50 }).catch(() => {}); await p.click('[data-cle=arreter]'); await avance(p, { pas: 10 }); const S = await etat(); await photo(p, 'cdc75_1_arrete'); await lisible(p, 'CDC-75 arrêté');
  dit(S.etat === 'repos' && !S.D && !S.chiffres && !S.frise && /arrêté à \d+ %/.test(S.pied) && /Reprendre/.test(S.pied), `CDC-75 calcul arrêté : rien de partiel, message et bouton ${JSON.stringify(S)}`);
  await p.click('[data-cle=reprendre]'); await p.waitForFunction(() => window.__R.etat === 'fini' && window.__R.local, null, { timeout: 600000, polling: 300 }).catch(() => p.err.push('la reprise ne finit pas')); dit((await etat()).etat === 'fini', 'CDC-75 « Reprendre le calcul » mène au bout'); await erreurs(p, 'CDC-75 arrêt'); await p.close();
  const p2 = await page(`essai&q=2&${AFEU}`); await prete(p2); await avance(p2); await danger(p2, 'incendie'); await p2.click('[data-cle=point]'); await p2.context().setOffline(true); await p2.click('.r-go');
  await p2.waitForFunction(() => window.__R.arret || window.__R.etat === 'fini', null, { timeout: 200000, polling: 300 }).catch(() => {}); await avance(p2, { pas: 10, ms: 15000 }); const C = await p2.evaluate(() => ({ etat: window.__R.etat, chiffres: document.querySelectorAll('.r-chiffres dd').length, pied: document.querySelector('.r-pied').innerText.replace(/\n+/g, ' | ') })); await photo(p2, 'cdc75_2_reseau_coupe', { ms: 15000 });
  dit(C.etat === 'repos' && !C.chiffres && /connexion s’est coupée/.test(C.pied) && /Reprendre/.test(C.pied), `CDC-75 réseau coupé : ${JSON.stringify(C)}`);
  await p2.context().setOffline(false); p2.err = []; await p2.click('[data-cle=reprendre]'); await p2.waitForFunction(() => window.__R.etat === 'fini' && window.__R.routes && window.__R.local, null, { timeout: 600000, polling: 300 }).catch(() => p2.err.push('la reprise ne finit pas')); const F = await p2.evaluate(() => ({ etat: window.__R.etat, routes: window.__R.routes?.erreur || 'lues', local: !!window.__R.local && !window.__R.local.erreur })); dit(F.etat === 'fini' && F.routes === 'lues' && F.local, `CDC-75 réseau revenu, le calcul reprend ${JSON.stringify(F)}`); await photo(p2, 'cdc75_3_repris', { u: 1 }); await fin(p2, 'CDC-75 réseau');
}
if (veut('32')) {
  const p = await page(`essai&q=0&${AFEU}`, { width: 390, height: 844 }, { hasTouch: true, isMobile: true }); await prete(p); await avance(p); await danger(p, 'incendie'); await p.tap('[data-cle=point]'); await calcule(p, 'CDC-32'); await photo(p, 'cdc32_frise_telephone', { u: 0.5 }); await lisible(p, 'CDC-32 frise');
  const M = await p.evaluate(() => { const h = q => document.querySelector(q).getBoundingClientRect(); return { carte: Math.round((100 * (h('.r-panneau').top - h('.r-bandeau').bottom)) / innerHeight), curseur: Math.round(h('.r-rail input').width), sansFrise: Math.round((100 * (h('.r-temps').top - h('.r-bandeau').bottom)) / innerHeight) }; }); dit(M.curseur >= 150, `CDC-32 le curseur de la frise fait ${M.curseur} px de large`); dit(M.carte >= 55, `CDC-32 la carte tient ${M.carte} % de l’écran (${M.sansFrise} % au-dessus de la frise)`);
  await p.tap('[data-cle=vers-deroule]'); await photo(p, 'cdc32_deroule_telephone', { u: 0.5 }); await lisible(p, 'CDC-32 déroulé'); await p.tap('[data-type=vent]'); await photo(p, 'cdc32_changement_telephone'); await lisible(p, 'CDC-32 changement'); await fin(p, 'CDC-32');
}
await ferme();
