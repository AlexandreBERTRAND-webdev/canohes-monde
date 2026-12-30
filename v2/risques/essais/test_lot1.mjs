// Le lot 1 du cahier des charges, exigence par exigence, dans un vrai navigateur et par les vrais boutons. Chaque essai regarde l'image ou l'écran, et laisse une capture cdcNN_*.jpg.
// node test_lot1.mjs <url du site> <dossier de captures> [12 13 14 15 20 23 26 28 30 31 32 35]   (21 : test_risques.mjs projet ; 27 et 31 se lisent dans plusieurs essais ; 74 : les essais du jeu)
import { ouvre } from './outils.mjs';
const [url, dos, ...voulus] = process.argv.slice(2), veut = n => !voulus.length || voulus.includes(String(n));
const { nav, dit, page, prete, avance, photo, regarde, colore, texte, lisible, fin, erreurs, calcule, danger, legendes, ecran, touche, ferme } = await ouvre(url, dos);
const COLLIOURE = 'x=706936&y=6158493', CANET = 'x=702400&y=6177300', FEU = [660071, 6179012];
const commune = p => p.evaluate(() => window.__L.commune?.n), nomme = async (p, nom) => p.selectOption('.r-corps select', { label: nom });
const etape = (p, id) => p.click(`[data-etape=${id}]`);

/** Mots et signes interdits sur tous les écrans (CDC-15), et phrases d'alerte réservées à l'avertissement. */
const vusEcrans = new Set();
async function mots(p, nom) {
  const t = await p.evaluate(() => { const vu = e => { const b = e.getBoundingClientRect(); return b.width > 0 && b.height > 0; }; return [...document.querySelectorAll('body *')].filter(e => vu(e) && !/^(SCRIPT|STYLE|NOSCRIPT)$/.test(e.tagName)).map(e => [...e.childNodes].filter(n => n.nodeType === 3).map(n => n.data).join(' ') + ' ' + (e.getAttribute('aria-label') || '') + ' ' + (e.getAttribute('title') || '') + ' ' + (e.placeholder || '')).join(' '); });
  const R = [[/(?![©®™])\p{Extended_Pictographic}/u, 'émoji'], [/(^|[^\p{L}])(tu|toi|te|ton|ta|tes|t[’'](?=\p{L}))(?![\p{L}-])/iu, 'tutoiement'], [/(^|[^\p{L}])(choisis|touche|clique|vérifie|essaie|appuie)(?!\p{L})/iu, 'impératif familier'], [/(^|[^\p{L}])(jeu|voitures?|avions?|conduis|rouler ici|voler ici|missions?)(?!\p{L})/iu, 'le jeu'], [/homologué|validé|temps réel/i, 'mot interdit']]
    .map(([r, n]) => [n, t.replace('Végétation retenue', '').match(r)?.[0]]).filter(q => q[1]);
  vusEcrans.add(nom); return dit(!R.length, `CDC-15 ${nom} : ni émoji, ni tutoiement, ni mention du jeu ${R.map(q => q.join(' : ')).join(' ; ')}`);
}
/** Le bandeau d'avertissement est là, entier, au-dessus de tout, sans bouton (CDC-31). */
async function bandeau(p, nom) {
  const B = await p.evaluate(() => { const e = document.querySelector('.r-bandeau'), b = e.getBoundingClientRect(), d = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); return { t: e.innerText.replace(/\s+/g, ' ').trim(), plein: b.left <= 0 && b.right >= innerWidth && b.top >= 0 && b.top < 2 && b.bottom < 60, dessus: e.contains(d), boutons: e.querySelectorAll('button, a').length }; });
  dit(B.t === 'SIMULATION. Ni alerte, ni prévision. Danger réel : 18 ou 112.' && B.plein && B.dessus && !B.boutons, `CDC-31 ${nom} : bandeau entier, sans moyen de le fermer ${JSON.stringify(B)}`);
}
/** La limite de commune se voit dans l'image : trait foncé bordé de clair, aux points attendus. */
async function limiteVue(p, b) {
  const P = await p.evaluate(() => { const Q = [], B = [...document.querySelectorAll('#r66 > *:not(.r-toile)')].map(e => e.getBoundingClientRect()).concat([...document.querySelectorAll('#explore .ex-b, #explore .ex-credit')].map(e => e.getBoundingClientRect())); for (const l of window.__C.limite.L) for (let i = 0; i < l.x.length; i += 2) { const q = window.__C.projette(l.x[i], l.y[i]); if (q && q[0] > 8 && q[1] > 8 && q[0] < innerWidth - 8 && q[1] < innerHeight - 8 && !B.some(r => q[0] > r.left - 6 && q[0] < r.right + 6 && q[1] > r.top - 6 && q[1] < r.bottom + 6)) Q.push(q); } return Q; });
  const n = await regarde(b, (I, P) => P.filter(([x, y]) => { let noir = false, clair = false; for (let j = -6; j <= 6; j++) for (let i = -6; i <= 6; i++) { const c = I.lis(x + i, y + j), m = (c[0] + c[1] + c[2]) / 3; if (m < 85) noir = true; if (m > 185) clair = true; } return noir && clair; }).length, P);
  return { points: P.length, vus: n, ok: P.length > 20 && n / P.length > 0.6 };
}

/** Le terrain dessiné est bien sous la limite : l'intérieur de la commune n'est pas de la mer, le large en est. */
async function calee(p, b) {
  const G = await p.evaluate(() => { const L = window.__L.commune, dans = (x, y) => L.contours.some(c => { let o = false; for (let i = 0, j = c.length - 2; i < c.length; j = i, i += 2) if ((c[i + 1] > y) !== (c[j + 1] > y) && x < ((c[j] - c[i]) * (y - c[i + 1])) / (c[j + 1] - c[i + 1]) + c[i]) o = !o; return o; }), X = L.contours.flatMap(c => [...c].filter((_, i) => !(i % 2))), Y = L.contours.flatMap(c => [...c].filter((_, i) => i % 2)), x0 = Math.min(...X), x1 = Math.max(...X), y0 = Math.min(...Y), y1 = Math.max(...Y), Q = [];
    for (let j = 1; j < 24; j++) for (let i = 1; i < 24; i++) { const x = x0 + ((x1 - x0) * i) / 24, y = y0 + ((y1 - y0) * j) / 24; if (!dans(x, y)) continue; const q = window.__C.projette(x, y); if (q && document.elementFromPoint(...q)?.id === 'gl') Q.push(q); } return Q; });
  const n = await regarde(b, (I, Q) => Q.filter(q => { const [r, v, b] = I.lis(...q); return b > r + 60 && b > v + 30; }).length, G);
  return { points: G.length, enMer: n, ok: G.length > 60 && n / G.length < 0.06 };
}

if (veut(12)) {
  const p = await page(''); await p.waitForFunction(() => window.__L?.pret && window.__PLAN, null, { polling: 200 });
  const n = await p.evaluate(() => document.querySelector('.r-corps select').options.length - 1); dit(n === 226, `CDC-12 la liste compte 226 communes (${n})`);
  await p.waitForTimeout(400); await p.screenshot({ path: `${dos}/cdc12_1_departement.jpg`, type: 'jpeg', quality: 88 }); await mots(p, 'premier écran'); await bandeau(p, 'premier écran'); await lisible(p, 'CDC-12 premier écran');
  // un clic sur la carte du département : Céret, en son milieu écrit sur la carte
  const q = await p.evaluate(() => { const c = document.querySelector('.r-plan canvas'); return window.__PLANVERS ? window.__PLANVERS('Céret') : null; });
  await p.mouse.click(...q); await p.waitForFunction(() => window.__L.commune, null, { polling: 100 }); dit(await commune(p) === 'Céret', `CDC-12 un clic sur la carte choisit la commune (${await commune(p)})`);
  await prete(p); const b = await photo(p, 'cdc12_2_clic_ceret'), l = await limiteVue(p, b); dit(l.ok, `CDC-12 la limite de Céret se voit dans l'image ${JSON.stringify(l)}`);
  dit((await p.innerText('.r-ou')) === 'Céret', 'CDC-12 l’étiquette de la carte dit Céret');
  await p.click('.r-plus summary'); await nomme(p, 'Prades'); const b2 = await photo(p, 'cdc12_3_liste_prades'), l2 = await limiteVue(p, b2); dit(await commune(p) === 'Prades' && l2.ok, `CDC-12 la liste mène à Prades, limite comprise ${JSON.stringify(l2)}`);
  await p.click('.r-plus summary'); await p.fill('.r-cherche input', '1 place de la République, Perpignan'); await p.click('.r-cherche button');
  await p.waitForSelector('.r-reponses button', { timeout: 30000 }).catch(() => p.err.push('aucune adresse proposée'));
  if (await p.$('.r-reponses button')) { await p.click('.r-reponses button'); const b3 = await photo(p, 'cdc12_4_adresse_perpignan'); dit(await commune(p) === 'Perpignan' && !!(await p.evaluate(() => window.__L.adresse?.nom)), `CDC-12 une adresse mène à sa commune (${await commune(p)}, repère ${await p.evaluate(() => window.__L.adresse?.nom)})`); void b3; }
  await p.click('.r-plus summary'); await p.getByRole('button', { name: 'Ou choisir sur la carte du département' }).click(); await p.waitForTimeout(300); const q2 = await p.evaluate(() => window.__PLANVERS('Collioure')); await p.mouse.click(...q2); dit(await commune(p) === 'Collioure', `CDC-12 la carte du département se rouvre à tout moment (${await commune(p)})`);
  await fin(p, 'CDC-12');
}
if (veut(13)) {
  const p = await page(`essai&q=2&${CANET}`); await prete(p); await avance(p); await danger(p, 'submersion'); await calcule(p, 'CDC-13'); await photo(p, 'cdc13_1_commune', { u: 1 });
  const lit = () => p.evaluate(() => ({ nom: document.querySelector('.r-titre h2').textContent, phrase: document.querySelector('.r-phrase').textContent, chiffres: [...document.querySelectorAll('.r-chiffres dd')].map(e => e.textContent).join(' ; '), etiquette: document.querySelector('.r-ou').textContent }));
  const attend = () => p.waitForFunction(() => window.__R.local, null, { polling: 200 }), A = await lit(); console.log('    ', JSON.stringify(A));
  await etape(p, 'lieu'); const camping = await p.evaluate(() => [...document.querySelectorAll('optgroup')].find(g => /camping/i.test(g.label))?.children[0].textContent); await p.selectOption('[data-cle=etab]', { label: camping }); await attend(); await etape(p, 'bilan'); const B = await lit(); await photo(p, 'cdc13_2_camping', { u: 1 }); console.log('    ', JSON.stringify(B));
  dit(B.chiffres !== A.chiffres && B.nom.includes(camping) && B.etiquette.includes(camping), `CDC-13 camping « ${camping} » : les chiffres changent et son nom est écrit`);
  await etape(p, 'lieu'); const ecole = await p.evaluate(() => [...document.querySelectorAll('optgroup')].find(g => /cole/i.test(g.label))?.children[0].textContent); await p.selectOption('[data-cle=etab]', { label: ecole }); await attend(); await etape(p, 'bilan'); const C = await lit(); dit(C.nom.includes(ecole) && C.chiffres !== A.chiffres, `CDC-13 école « ${ecole} » : ${C.chiffres}`);
  // un quartier dessiné au doigt, à la verticale
  await etape(p, 'lieu'); await p.getByRole('button', { name: 'Revenir à toute la commune' }).click(); await p.click('[data-outil=verticale]'); await avance(p, { pas: 80 }); await p.click('[data-cle=dessiner]');
  for (const [x, y] of [[620, 380], [820, 360], [860, 520], [700, 560]]) await p.mouse.click(x, y); await photo(p, 'cdc13_3_dessin', { u: 1 });
  dit(await p.evaluate(() => window.__L.trace?.length) === 4, 'CDC-13 quatre coins posés en touchant la carte'); await p.getByRole('button', { name: 'Terminer' }).click(); await p.fill('[data-cle=nom]', 'Quartier de la plage'); await p.press('[data-cle=nom]', 'Tab'); await attend(); await etape(p, 'bilan'); const Q = await lit(); await photo(p, 'cdc13_4_quartier', { u: 1 }); console.log('    ', JSON.stringify(Q));
  dit(Q.nom.includes('Quartier de la plage') && Q.chiffres !== A.chiffres && Q.etiquette.includes('Quartier de la plage'), 'CDC-13 quartier dessiné : nom écrit, chiffres du quartier seul');
  await mots(p, 'bilan d’un quartier'); await lisible(p, 'CDC-13'); await fin(p, 'CDC-13');
}
if (veut(14) || veut(20) || veut(27)) {
  const p = await page(`essai&q=2&x=${FEU[0]}&y=${FEU[1]}`); await prete(p); await avance(p); await danger(p, 'incendie'); await avance(p); await touche(p, ...FEU); const depart = await photo(p, 'cdc14_0_depart'), oD = await ecran(p, ...FEU); dit(await regarde(depart, (I, q) => { let n = 0; for (let y = -30; y <= 20; y++) for (let x = -30; x <= 30; x++) { const [r, v, b] = I.lis(q[0] + x, q[1] + y); if (r > 130 && v < 70 && b < 80) n++; } return n > 40; }, oD), 'CDC-14 le départ du feu choisi se voit sur la carte'); await mots(p, 'réglages du feu'); await calcule(p, 'CDC-14');
  await p.click('[data-mode=reel]'); await p.evaluate(F => { window.__J.explore.vole({ x: F[0] + 300, y: F[1] - 300, d: 900, e: 0.6 }, 0.01); }, FEU); const a = await photo(p, 'cdc14_1_carte', { u: 0.5 });
  const etat = () => p.evaluate(() => { const J = window.__J; let n = 0, nu = 0; J.scene.traverse(o => { if (o.isLight && o.castShadow) n++; if (/nuage/i.test(o.name) && o.visible) nu++; }); return { ombres: J.renderer.shadowMap.enabled && n > 0, lumieres: n, nuages: nu, heure: J.heure }; });
  const E = await etat(); dit(!E.ombres, `CDC-14 incendie : le rendu des ombres est coupé dans le moteur ${JSON.stringify(E)}`);
  // le village, de près, dans les deux aspects : sans ombres, presque rien n'est sombre ; la lumière de carte est blanche, celle du monde d'origine est dorée
  const vaV = () => p.evaluate(() => { const c = window.__L.commune; window.__J.explore.vole({ x: c.x, y: c.y, d: 330, e: 0.75 }, 0.01); });
  const lumiere = () => p.evaluate(() => { const c = window.__J.ciel?.soleil?.color || (() => { let q = null; window.__J.scene.traverse(o => { if (o.isDirectionalLight && (!q || o.color.r > q.r)) q = o.color; }); return q; })(); return c ? +(c.r / c.b).toFixed(3) : null; });
  const sombre = I => { let noir = 0, n = 0; for (let y = 120; y < I.h - 180; y += 2) for (let x = 430; x < I.l - 90; x += 2) { const [r, v, b] = I.lis(x, y); if (0.3 * r + 0.59 * v + 0.11 * b < 62) noir++; n++; } return +(noir / n).toFixed(4); };
  await vaV(); const vc = await photo(p, 'cdc14_2_village_carte', { u: 0.1, pas: 90 }), Sc = await regarde(vc, sombre), Lc = await lumiere();
  await p.click('[data-outil=aspect]'); const vr = await photo(p, 'cdc20_village_aspect_reel', { u: 0.1, pas: 30 }), Sr = await regarde(vr, sombre), Lr = await lumiere(), F = await etat(); void a;
  dit(Sc < Sr * 0.7, `CDC-14 l'image n'a plus d'ombres : ${(100 * Sc).toFixed(1)} % de points sombres, contre ${(100 * Sr).toFixed(1)} % en aspect réel`);
  dit(Lc !== null && Math.abs(Lc - 1) < 0.02 && Lr > 1.05, `CDC-14 la lumière est blanche, pas dorée (rouge sur bleu : ${Lc}, contre ${Lr} en aspect réel)`);
  dit(F.ombres && !E.ombres, `CDC-20 « Aspect réel » rend les ombres du monde d'origine ${JSON.stringify(F)}`);
  const v = await p.evaluate(() => ({ index: performance.getEntriesByType('resource').map(e => e.name).filter(n => /\/blocs\.json/.test(n)), charges: window.__J.monde.blocs.size }));
  dit(v.index.length && v.index.every(n => n.split('?')[0] === url + 'blocs.json') && v.charges > 0, `CDC-20 les blocs viennent de l'index à la racine du site, celui du jeu ${JSON.stringify(v)}`);
  await p.click('[data-outil=aspect]'); dit(!(await etat()).ombres, 'CDC-14 revenir à la carte recoupe les ombres'); erreurs(p, 'CDC-14');
  // CDC-27 : la légende dans toutes les vues colorées, panneau ouvert puis fermé
  await legendes(p, 'feu', async m => { if (m === 'intensite') await photo(p, 'cdc27_feu_panneau_ferme', { u: 0.5, pas: 5 }); });
  await mots(p, 'bilan du feu'); await lisible(p, 'CDC-14 et 27'); await fin(p, 'CDC-27 feu');
}
if (veut(23)) {
  // cache vide, réseau de bureau ordinaire : 20 Mbit/s, 40 ms
  const p = await nav.newPage({ viewport: { width: 1440, height: 900 } }), c = await p.context().newCDPSession(p); await c.send('Network.enable'); await c.send('Network.setCacheDisabled', { cacheDisabled: true }); await c.send('Network.emulateNetworkConditions', { offline: false, latency: 40, downloadThroughput: 2.5e6, uploadThroughput: 1e6 });
  await p.addInitScript(() => { const o = new MutationObserver(() => { const s = document.querySelector('.r-corps button[data-risque], .r-corps select'); if (s && !window.__tp && document.querySelector('[data-etape=danger]:not([disabled])')) window.__tp = performance.now(); if (window.__PLAN?.commune && !window.__tc) window.__tc = performance.now(); }); o.observe(document, { subtree: true, childList: true, attributes: true }); setInterval(() => { if (window.__PLAN?.commune && !window.__tc) window.__tc = window.__PLAN.t; }, 50); });
  const t0 = Date.now(); await p.goto(`${url}risques/?commune=66053`, { waitUntil: 'commit' }); await p.waitForFunction(() => window.__tp && window.__tc, null, { polling: 50, timeout: 60000 }).catch(() => {});
  const T = await p.evaluate(() => [window.__tp, window.__tc]); await p.screenshot({ path: `${dos}/cdc23_commune_sans_3d.jpg`, type: 'jpeg', quality: 88 }).catch(() => {});
  dit(T[0] < 5000, `CDC-23 cache vide à 20 Mbit/s : panneau utilisable en ${(T[0] / 1000).toFixed(1)} s (5 au plus)`); dit(T[1] < 10000, `CDC-23 commune lisible en ${(T[1] / 1000).toFixed(1)} s (10 au plus)`); void t0; await p.close();
}
if (veut(26) || veut(30) || veut(28)) {
  const p = await page(`essai&q=2&${COLLIOURE}`); await prete(p); await avance(p);
  if (veut(28)) { // la même commune partout, à Collioure puis à Banyuls
    for (const nom of ['Collioure', 'Banyuls-sur-Mer', 'Argelès-sur-Mer']) {
      await etape(p, 'lieu'); if (await commune(p) !== nom) { await p.click('.r-plus summary'); await nomme(p, nom); } await avance(p); const T = [await p.innerText('.r-corps h2'), await p.innerText('.r-ou')];
      await danger(p, 'submersion'); await calcule(p, 'CDC-28 ' + nom); T.push(await p.innerText('.r-titre h2'), await p.innerText('.r-phrase')); const b = await photo(p, `cdc28_${nom.split('-')[0].toLowerCase()}`, { u: 1 });
      const tout = await p.evaluate(() => document.querySelector('#r66').innerText), autre = ['Collioure', 'Banyuls-sur-Mer', 'Argelès-sur-Mer'].filter(n => n !== nom && tout.includes(n)); dit(T.every(t => t.includes(nom)) && !autre.length, `CDC-28 ${nom} partout (étape, étiquette, titre, phrase)${autre.length ? ', mais aussi ' + autre : ''}`); const l = await limiteVue(p, b); dit(l.ok, `CDC-28 la limite dessinée est celle de ${nom} ${JSON.stringify(l)}`); const k = await calee(p, b); dit(k.ok, `CDC-28 le terrain de ${nom} est bien sous sa limite ${JSON.stringify(k)}`);
    }
    await etape(p, 'danger'); await p.getByRole('button', { name: 'Autre danger' }).click(); await etape(p, 'lieu'); await p.click('.r-plus summary'); await nomme(p, 'Collioure'); await avance(p);
  }
  if (veut(26)) {
    await p.click('[data-outil=verticale]'); await avance(p, { pas: 90 }); await photo(p, 'cdc26_1_verticale');
    const V = await p.evaluate(() => { const J = window.__J, v = J.explore.vue, m = J.camera.matrixWorld.elements, a = window.__C.projette(v.x, v.y), n = window.__C.projette(v.x, v.y + 500), e = window.__C.projette(v.x + 500, v.y), E = window.__C.echelle, b = document.querySelector('.r-barre-echelle').getBoundingClientRect().width; const k = J.monde.versScene(v.x, v.y, v.z ?? 0).clone().project(J.camera), k2 = J.monde.versScene(v.x + 500, v.y, v.z ?? 0).clone().project(J.camera); return { plat: ((k2.x - k.x) / 2) * innerWidth, axe: m[9], nord: [n[0] - a[0], n[1] - a[1]], est: [e[0] - a[0], e[1] - a[1]], m: E.m, px: b, graduations: document.querySelector('.r-graduations').innerText.replace(/\s+/g, ' ') }; });
    dit(V.axe > 0.9999, `CDC-26 la caméra regarde droit vers le bas (${V.axe.toFixed(5)})`); dit(Math.abs(V.nord[0]) < 3 && V.nord[1] < -20 && V.est[0] > 20, `CDC-26 le nord est en haut ${JSON.stringify(V.nord.map(Math.round))}`);
    const vrai = V.plat / 500 /* même altitude que le centre : ailleurs, le relief décale un peu la perspective */, lu = V.px / V.m; dit(Math.abs(lu / vrai - 1) < 0.02, `CDC-26 l'échelle « ${V.graduations} » est juste à ${(100 * Math.abs(lu / vrai - 1)).toFixed(2)} %`);
    // la mesure, entre deux points dont on connaît les coordonnées : les deux bouts d'est en ouest de ce que l'écran montre de la limite, touchés à la souris
    await p.click('[data-outil=mesure]'); const X = await p.evaluate(() => { const Q = []; for (const l of window.__C.limite.L) for (let i = 0; i < l.x.length; i++) { const q = window.__C.projette(l.x[i], l.y[i]); if (q && document.elementFromPoint(...q)?.id === 'gl') Q.push([q, l.x[i], l.y[i]]); } Q.sort((a, b) => a[0][0] - b[0][0]); return [Q[0], Q.at(-1)]; });
    for (const [q] of X) await p.mouse.click(...q); await photo(p, 'cdc26_2_mesure', { pas: 5 }); const t = await p.innerText('.r-mesure');
    const vraie = Math.hypot(X[1][1] - X[0][1], X[1][2] - X[0][2]), k = t.match(/([\d\s,\u202f\u00a0]+) (m|km)\./), dite = parseFloat(k[1].replace(/[\s\u202f\u00a0]/g, '').replace(',', '.')) * (k[2] === 'km' ? 1000 : 1); dit(Math.abs(dite / vraie - 1) < 0.02, `CDC-26 mesure ${dite} m entre deux points distants de ${vraie.toFixed(0)} m (${(100 * Math.abs(dite / vraie - 1)).toFixed(2)} %)`);
    // et un terrain connu : la limite de la commune, d'un bout à l'autre, mesurée sur ses coordonnées
    const D = await p.evaluate(() => { const l = window.__C.limite.L[0], i = l.x.indexOf(Math.max(...l.x)), j = l.x.indexOf(Math.min(...l.x)); return { a: window.__C.projette(l.x[i], l.y[i]), b: window.__C.projette(l.x[j], l.y[j]), m: Math.hypot(l.x[i] - l.x[j], l.y[i] - l.y[j]) }; }); if (D.a && D.b) console.log(`     bout à bout de la commune : ${D.m.toFixed(0)} m sur le plan, ${(Math.hypot(D.a[0] - D.b[0], D.a[1] - D.b[1]) / lu).toFixed(0)} m à l'échelle (relief compris)`);
    await lisible(p, 'CDC-26'); await p.click('[data-outil=mesure]'); await p.getByRole('button', { name: 'Commune entière' }).click();
  }
  if (veut(30)) {
    if (!(await p.evaluate(() => window.__C.verticale))) await p.click('[data-outil=verticale]'); await avance(p, { pas: 90 }); await p.click('[data-outil=couches]'); const ids = await p.evaluate(() => [...document.querySelectorAll('[data-couche]')].map(e => e.dataset.couche));
    for (const id of ids) if (await p.isChecked(`[data-couche=${id}]`)) await p.uncheck(`[data-couche=${id}]`); const vide = await photo(p, 'cdc30_0_aucune', { pas: 5 }); dit(['ecoles', 'sante', 'campings', 'mairies', 'salles', 'pompiers', 'routes'].every(i => ids.includes(i)), `CDC-30 couches proposées : ${ids.join(', ')}`);
    await photo(p, 'cdc30_1_liste', { pas: 5 }); await lisible(p, 'CDC-30 liste');
    for (const id of ids) { await p.check(`[data-couche=${id}]`); const S = await p.evaluate(i => ({ seule: window.__C.allumees.join() === i, source: document.querySelector(`[data-couche=${i}]`).closest('label').querySelector('small').textContent, n: window.__C.reperes.length, types: [...new Set(window.__C.reperes.map(r => r.type))].join() }), id); await avance(p, { pas: 60 }); if (id === 'noms') await p.waitForTimeout(1500); const b = await photo(p, `cdc30_couche_${id}`, { pas: 60 });
      const dif = await regarde(b, async (I, avant) => { const im = await createImageBitmap(await (await fetch('data:image/jpeg;base64,' + avant)).blob()), c = new OffscreenCanvas(im.width, im.height), g = c.getContext('2d'); g.drawImage(im, 0, 0); const d = g.getImageData(0, 0, im.width, im.height).data; let n = 0; for (let y = 60; y < I.h - 60; y += 2) for (let x = 420; x < I.l - 360; x += 2) { const q = I.lis(x, y), k = 4 * (y * im.width + x); if (Math.abs(q[0] - d[k]) + Math.abs(q[1] - d[k + 1]) + Math.abs(q[2] - d[k + 2]) > 120) n++; } return n; }, vide.toString('base64'));
      dit(S.seule && dif > 25 && /\d{2}\/\d{2}\/20\d\d/.test(S.source), `CDC-30 « ${id} » seule : ${S.n} repères, ${dif} points changés dans l'image, source « ${S.source} »`); await p.uncheck(`[data-couche=${id}]`); }
  }
  await mots(p, 'carte et couches'); await fin(p, 'CDC-26, 28, 30');
}
if (veut(15)) { // les écrans pas encore vus
  const p = await page(`essai&q=1&${CANET}`); await prete(p); await avance(p, { ms: 15000 });
  for (const r of ['crue', 'submersion', 'tsunami', 'incendie', 'seisme', 'route']) { await danger(p, r); await p.evaluate(() => document.querySelectorAll('.r-corps details').forEach(d => { d.open = true; })); await mots(p, `danger ${r}`); await p.getByRole('button', { name: 'Autre danger' }).click(); }
  for (const e of ['secours', 'population', 'bilan']) { await etape(p, e); await mots(p, `étape ${e}`); await bandeau(p, `étape ${e}`); }
  await p.getByRole('button', { name: 'Planifier un projet' }).click(); await mots(p, 'projet, choix'); await photo(p, 'cdc15_projet', { pas: 5 }); await p.click('[data-projet=ecole]'); await mots(p, 'projet, pose'); await photo(p, 'cdc21_projet_pose', { pas: 40 }); await p.click('.r-go'); await p.waitForFunction(() => window.__P.etape === 'fini', null, { timeout: 600000, polling: 500 }).catch(() => p.err.push('l’analyse ne finit pas')); await mots(p, 'projet, avis'); await bandeau(p, 'projet'); await photo(p, 'cdc21_projet_avis', { pas: 5 });
  await fin(p, 'CDC-15'); console.log('     écrans lus :', [...vusEcrans].join(', '));
}
if (veut(32)) {
  const p = await page(`essai&q=0&${CANET}`, { width: 390, height: 844 }, { hasTouch: true, isMobile: true }); await prete(p); await avance(p);
  /** Part de l'écran où un doigt touche la carte, et hauteur entre le bandeau et le panneau. */
  const part = async nom => { const M = await p.evaluate(() => { let n = 0, t = 0; for (let y = 4; y < innerHeight; y += 8) for (let x = 4; x < innerWidth; x += 8) { t++; if (document.elementFromPoint(x, y)?.id === 'gl') n++; } const h = document.querySelector('.r-panneau').getBoundingClientRect().top - document.querySelector('.r-bandeau').getBoundingClientRect().bottom; return { libre: Math.round((100 * n) / t), carte: Math.round((100 * h) / innerHeight), deborde: document.documentElement.scrollWidth - innerWidth }; }); dit(M.carte >= 55 && M.deborde <= 0, `CDC-32 ${nom} : la carte tient ${M.carte} % de l'écran (${M.libre} % sans rien dessus), rien ne déborde`); await lisible(p, `CDC-32 ${nom}`); };
  await photo(p, 'cdc32_1_lieu'); await part('lieu'); await p.tap('[data-etape=danger]'); await part('dangers'); await p.tap('[data-risque=submersion]'); await photo(p, 'cdc32_2_reglages', { pas: 5 }); await part('réglages'); await bandeau(p, 'téléphone');
  await calcule(p, 'CDC-32'); await colore(p, await photo(p, 'cdc32_3_bilan', { u: 1 }), 'CDC-32 bilan'); await part('bilan'); await p.tap('[data-etape=secours]'); await part('secours'); await p.tap('[data-etape=population]'); await part('population'); await p.tap('.r-plie'); await photo(p, 'cdc32_4_panneau_reduit', { u: 1 }); await part('panneau réduit'); await p.tap('.r-menu'); await photo(p, 'cdc32_5_outils', { u: 1, pas: 5 }); await lisible(p, 'CDC-32 outils ouverts'); await p.tap('[data-outil=verticale]'); await p.tap('.r-menu'); await photo(p, 'cdc32_6_verticale', { u: 1, pas: 90 }); await lisible(p, 'CDC-32 verticale'); await mots(p, 'téléphone'); await fin(p, 'CDC-32');
}
if (veut(35)) {
  const p = await page(`essai&q=1&${CANET}`); await prete(p); await avance(p, { ms: 20000 }); await p.focus('#gl');
  const actif = () => p.evaluate(() => { const e = document.activeElement, s = getComputedStyle(e); return { corps: e === document.body, t: (e.dataset.etape || e.dataset.risque || e.dataset.outil || e.className || e.tagName) + '', contour: s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) >= 2, texte: (e.textContent || '').slice(0, 30) }; });
  const vus = [], sans = []; const vers = async (f, sens = 'Tab') => { for (let i = 0; i < 90; i++) { await p.keyboard.press(sens); const a = await actif(); vus.push(a.t); if (!a.contour && !a.corps) sans.push(a.t + ' ' + a.texte); if (f(a)) return true; } return false; };
  let ok = await vers(a => a.t === 'danger'); await p.keyboard.press('Enter'); ok &&= await vers(a => a.t === 'submersion'); await p.screenshot({ path: `${dos}/cdc35_1_clavier.jpg`, type: 'jpeg', quality: 88 }); await p.keyboard.press('Enter');
  ok &&= await vers(a => /r-go/.test(a.t)); await p.keyboard.press('Enter'); await p.waitForFunction(() => window.__R.etat === 'fini' && window.__R.local, null, { timeout: 600000, polling: 500 }).catch(() => { ok = false; }); dit(ok, 'CDC-35 choisir un danger et lancer au clavier seul');
  for (const e of ['secours', 'population', 'bilan', 'lieu']) { const v = await vers(a => a.t === e, 'Shift+Tab') || await vers(a => a.t === e); await p.keyboard.press('Enter'); dit(v && await p.evaluate(e => document.querySelector(`[data-etape=${e}]`).getAttribute('aria-current') === 'step', e), `CDC-35 étape ${e} au clavier`); }
  const frise = await vers(a => /INPUT/.test(a.t) || a.t === 'r-joue') ; await p.focus('.r-temps input'); const t0 = await p.evaluate(() => { window.__R.lecture = false; return window.__R.t; }); await p.keyboard.press('Home'); for (let i = 0; i < 5; i++) await p.keyboard.press('ArrowRight'); const t1 = await p.evaluate(() => [window.__R.t, window.__R.duree]); await p.keyboard.press('End'); const t2 = await p.evaluate(() => window.__R.t); dit(frise && t1[0] > 0 && t1[0] < t1[1] * 0.2 && Math.abs(t2 - t1[1]) < 1, `CDC-35 la frise avance et recule aux flèches (${[t0, ...t1, t2].map(q => Math.round(q)).join(', ')})`);
  dit(!sans.length, `CDC-35 l'élément actif a toujours un contour visible ${[...new Set(sans)].slice(0, 5).join(' ;; ')}`);
  const C = []; for (const e of ['lieu', 'danger', 'secours', 'population', 'bilan']) { await etape(p, e); C.push(...await p.evaluate(nom => {
    const lit = s => { const m = s.match(/[\d.]+/g).map(Number); return [m[0], m[1], m[2], m[3] ?? 1]; }, lum = c => { const f = c.slice(0, 3).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2]; }, F = [];
    for (const x of document.querySelectorAll('#r66 *')) { if (!x.getClientRects().length || ![...x.childNodes].some(n => n.nodeType === 3 && n.data.trim()) || x.tagName === 'OPTION') continue; let q = x, f = null; while (q && !f) { const c = lit(getComputedStyle(q).backgroundColor); if (c[3] > 0.99) f = c; q = q.parentElement; } f ||= [255, 255, 255]; const a = lum(lit(getComputedStyle(x).color)), b = lum(f), k = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05); F.push([+k.toFixed(2), nom + ' : ' + x.textContent.trim().slice(0, 40)]); } return F; }, e)); }
  C.sort((a, b) => a[0] - b[0]); dit(C[0][0] >= 4.5, `CDC-35 contraste d'au moins 4,5 sur ${C.length} textes ; le plus faible : ${C[0].join(' ')}`); await fin(p, 'CDC-35');
}
await ferme();
