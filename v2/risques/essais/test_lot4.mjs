// Le lot 4 du cahier des charges (l'incendie), exigence par exigence, dans un vrai navigateur et par les vrais boutons. Chaque essai regarde l'image et laisse une capture cdcNN_*.jpg.
// node test_lot4.mjs <url du site> <dossier de captures> [01 02 03 09 19 40 41 42 32]   (32 : le parcours sur un téléphone)
import { readFileSync } from 'node:fs';
import { ouvre } from './outils.mjs';
import { creeCarte } from '../src/calcul/grille.js';
import { decrit } from '../src/vegetation.js';
const [url, dos, ...voulus] = process.argv.slice(2), veut = (...L) => !voulus.length || L.some(n => voulus.includes(n));
const { dit, page, prete, avance, photo, regarde, lisible, fin, calcule, danger, ecran, touche, ferme } = await ouvre(url, dos);
const FEU = [660071, 6179012], AFEU = `essai&q=2&x=${FEU[0]}&y=${FEU[1]}`, curseur = '.r-rail input';
const etape = (p, id) => p.click(`[data-etape=${id}]`), lisE = p => p.evaluate(() => { const R = window.__R, V = window.__J.explore.vue; return { t: R.t, duree: R.duree, nom: R.nom, etat: R.etat, departs: JSON.parse(JSON.stringify(R.departs)), vue: { x: V.x, y: V.y, d: V.d } }; });
const regle = (p, t) => p.evaluate(t => { window.__R.lecture = false; window.__R.t = t; }, t).then(() => p.waitForTimeout(400)), pret = async (q = AFEU, ...o) => { const p = await page(q, ...o); await prete(p); await avance(p); await danger(p, 'incendie'); await avance(p, { pas: 20 }); return p; };
/** Vue verticale, centrée, d'une largeur choisie : la seule où l'on compare des places. */
async function dessus(p, x, y, d) { if (!(await p.evaluate(() => window.__C.verticale))) await p.click('[data-outil=verticale]'); await p.evaluate(v => window.__J.explore.vole(v, 0.01), { x, y, d }); await avance(p, { pas: 30 }); }
const attendB = p => p.waitForFunction(() => { const R = window.__AB; return !window.__R.branche && R.B && R.B.routes && R.B.local; }, null, { timeout: 600000, polling: 300 }).then(() => true, () => { p.err.push('le scénario B ne finit pas'); return false; });
/** Points de la carte (hors panneau et légende) de chaque signe, d'après le calcul : à l'écran, à l'heure montrée. Les bords, à moins de 60 m d'un autre signe, sont écartés. */
const signes = p => p.evaluate(() => {
  const R = window.__R, D = R.D, f = R.feu, t = R.t, S = { brule: [], front: [], hachures: [], rien: [] }, N = D.nx, age = k => { const h = Math.min(f.t[k], f.apres[k]); return h === Infinity ? 'rien' : h > t + 3600 ? 'rien' : h > t ? 'hachures' : h > t - 600 ? 'front' : 'brule'; };
  for (let j = 4; j < D.ny - 4; j++) for (let i = 4; i < N - 4; i++) { const k = j * N + i, c = age(k); if (c === 'rien' && (i % 6 || j % 6)) continue; const m = c === 'front' ? 1 : c === 'brule' ? 3 : 2; let pur = true; for (let b = -m; b <= m && pur; b++) for (let a = -m; a <= m; a++) if (age(k + b * N + a) !== c) { pur = false; break; } if (!pur) continue; const q = window.__C.projette(D.x0 + (i + 0.5) * D.dx, D.y0 + (j + 0.5) * D.dx); if (q && q[0] > 4 && q[1] > 4 && q[0] < innerWidth - 4 && q[1] < innerHeight - 4 && document.elementFromPoint(...q)?.id === 'gl') S[c].push(q.map(Math.round)); }
  return Object.fromEntries(Object.entries(S).map(([c, L]) => [c, L.filter((_, i) => i % Math.max(1, Math.ceil(L.length / 1500)) === 0)]));
});
/** Clarté (0 à 255) de chaque signe dans l'image : médiane, part de points sombres et de points clairs sur de petits carrés. */
const clartes = (b, S) => regarde(b, (I, S) => Object.fromEntries(Object.entries(S).map(([c, L]) => { const V = L.flatMap(([x, y]) => [-2, 0, 2].flatMap(a => { const [r, v, b] = I.lis(x + a, y); return [0.3 * r + 0.59 * v + 0.11 * b]; })).sort((a, b) => a - b), q = u => Math.round(V[Math.floor(u * (V.length - 1))]); return [c, V.length ? { n: L.length, bas: q(0.1), milieu: q(0.5), haut: q(0.9) } : { n: 0 }]; })), S);
/** Part des points de la carte qui diffèrent nettement entre deux images. */
async function ecart(p, a, b) {
  const Q = await p.evaluate(() => { const Q = []; for (let y = 4; y < innerHeight; y += 5) for (let x = 4; x < innerWidth; x += 5) if (document.elementFromPoint(x, y)?.id === 'gl') Q.push([x, y]); return Q; });
  return regarde(a, async (I, [Q, b64]) => { const im = await createImageBitmap(await (await fetch('data:image/jpeg;base64,' + b64)).blob()), c = new OffscreenCanvas(im.width, im.height), g = c.getContext('2d'); g.drawImage(im, 0, 0); const d = g.getImageData(0, 0, im.width, im.height).data; let n = 0; for (const [x, y] of Q) { const q = I.lis(x, y), k = 4 * (y * im.width + x); if (Math.abs(q[0] - d[k]) + Math.abs(q[1] - d[k + 1]) + Math.abs(q[2] - d[k + 2]) > 75) n++; } return n / Q.length; }, [Q, b.toString('base64')]);
}
const rouges = (b, q) => regarde(b, (I, q) => { let n = 0; for (let y = -20; y <= 20; y++) for (let x = -20; x <= 20; x++) { const [r, v, b] = I.lis(q[0] + x, q[1] + y); if (r > 130 && v < 70 && b < 80) n++; } return n; }, q);
const aller = async (p, nom) => p.evaluate(() => ({ go: !document.querySelector('.r-go').disabled, manque: document.querySelector('.r-manque')?.innerText || '', croix: getComputedStyle(document.querySelector('#gl')).cursor, message: document.querySelector('.r-mesure:not([hidden])')?.innerText || '', cartes: [...document.querySelectorAll('[data-depart]')].map(e => e.innerText.replace(/\n+/g, ' | ')) }));
const vegLue = p => p.waitForFunction(() => document.querySelectorAll('[data-depart]').length && [...document.querySelectorAll('[data-depart]')].every(e => /Végétation\s:/.test(e.innerText)), null, { timeout: 60000, polling: 200 }).catch(() => p.err.push('la végétation ne se lit pas'));

if (veut('01', '19')) {
  const p = await pret(); await p.evaluate(F => window.__J.explore.vole({ x: F[0], y: F[1], d: 3500, e: 0.9 }, 0.01), FEU); await avance(p, { pas: 30 });
  if (veut('01')) {
    const a = await aller(p); await photo(p, 'cdc01_1_ou_part_le_feu'); dit(!a.go && /départ du feu/.test(a.manque) && a.croix === 'crosshair' && /Touchez la carte/.test(a.message) && !!(await p.$('[data-cle=point]')) && /Placer le départ du feu/.test(await p.innerText('.r-corps')), `CDC-01 sans départ, « Lancer » est inactif et la carte dit quoi faire ${JSON.stringify(a)}`); await lisible(p, 'CDC-01 avant');
    await touche(p, ...FEU); await vegLue(p); const b = await aller(p), E = await lisE(p); const im = await photo(p, 'cdc01_2_pose_en_un_clic'), q = await ecran(p, E.departs[0].x, E.departs[0].y);
    dit(E.departs.length === 1 && Math.hypot(E.departs[0].x - FEU[0], E.departs[0].y - FEU[1]) < 100 && b.go, `CDC-01 un seul clic pose le départ et ouvre « Lancer » ${JSON.stringify(E.departs)}`);
    dit(/Départ 1\s: Trévillach/.test(b.cartes[0]) && /\d° N, \d,\d+° E/.test(b.cartes[0]) && (await rouges(im, q)) > 200, `CDC-01 le repère est nommé et se voit : ${b.cartes[0]}`); await lisible(p, 'CDC-01 après');
    await p.mouse.click(q[0] + 200, q[1] + 90); dit((await lisE(p)).departs.length === 1 && JSON.stringify((await lisE(p)).departs) === JSON.stringify(E.departs), 'CDC-01 un clic de plus ne déplace rien par mégarde');
    await p.mouse.move(...q); await p.mouse.down(); await p.mouse.move(q[0] + 60, q[1] + 30, { steps: 4 }); await p.mouse.move(q[0] + 120, q[1] + 60, { steps: 4 }); await p.mouse.up(); await avance(p, { pas: 10 }); const F = await lisE(p); dit(Math.hypot(F.departs[0].x - E.departs[0].x, F.departs[0].y - E.departs[0].y) > 100 && Math.hypot(F.vue.x - E.vue.x, F.vue.y - E.vue.y) < 5, `CDC-01 tirer le repère le déplace, sans bouger la carte ${JSON.stringify(F.departs)}`); await photo(p, 'cdc01_3_deplace');
    await p.click('[data-cle=d0-bouge]'); await touche(p, ...FEU); { const G = await lisE(p); dit(G.departs.length === 1 && Math.hypot(G.departs[0].x - FEU[0], G.departs[0].y - FEU[1]) < 100, 'CDC-01 « Déplacer », puis un clic'); }
    await p.click('[data-cle=d0-efface]'); { const c = await aller(p); dit(!c.go && !c.cartes.length, 'CDC-01 « Effacer » retire le repère et « Lancer » redevient inactif'); }
    await p.focus('[data-cle=point]'); await p.keyboard.press('Enter'); dit((await lisE(p)).departs.length === 1, 'CDC-01 au clavier : le départ se pose au centre de la carte');
  }
  if (veut('19')) {
    // trois peuplements différents autour du départ, lus dans la BD Forêt sans passer par la page
    const D = new URL('../donnees/', import.meta.url).pathname, index = JSON.parse(readFileSync(D + 'index.json', 'utf8')), carte = creeCarte(index, async n => readFileSync(D + n + '.bin')), G = await carte.domaine(FEU[0] - 5000, FEU[1] - 4000, FEU[0] + 5000, FEU[1] + 4000, { couches: ['veg'], batiments: false }), pts = new Map();
    for (let j = 4; j < G.ny - 4; j += 2) for (let i = 4; i < G.nx - 4; i += 2) { const v = G.veg[j * G.nx + i]; if (!v || v >= 100 || pts.has(v)) continue; let pur = true; for (let b = -4; b <= 4 && pur; b++) for (let a = -4; a <= 4; a++) if (G.veg[(j + b) * G.nx + i + a] !== v) { pur = false; break; } if (pur) pts.set(v, [G.x0 + (i + 0.5) * 25, G.y0 + (j + 0.5) * 25]); }
    const T = [...pts].slice(0, 3); console.log('     peuplements :', T.map(([v]) => index.vegetation[v][1]).join(', ')); let n = 0;
    for (const [v, xy] of T) { if ((await lisE(p)).departs.length) await p.click('[data-cle=d0-bouge]'); await p.evaluate(F => window.__J.explore.vole({ x: F[0], y: F[1], d: 1500, e: 1 }, 0.01), xy); await avance(p, { pas: 30 }); await touche(p, ...xy); await vegLue(p); const d = (await lisE(p)).departs[0], vrai = await decrit(carte, d.x, d.y), t = (await aller(p)).cartes[0], ok = t.includes(vrai.texte) && t.includes(index.vegetation[v][1]) && /mesuré/.test(t) && /BD Forêt/.test(t); dit(ok, `CDC-19 ${index.vegetation[v][1]} : ${t}`); if (ok) n++; await photo(p, `cdc19_${n}`); }
    dit(n === 3, `CDC-19 trois points contrôlés, ${n} conformes à la BD Forêt`);
  }
  await fin(p, 'CDC-01 et 19');
}
if (veut('02')) {
  const p = await pret(), P = [FEU, [FEU[0] - 1500, FEU[1] + 900], [FEU[0] + 1700, FEU[1] + 1100]]; await dessus(p, FEU[0], FEU[1], 6500);
  for (const [i, q] of P.entries()) { if (i) await p.click('[data-cle=ajoute-depart]'); await touche(p, ...q); await p.waitForTimeout(200); }
  await p.focus('[data-cle="c-Heure du départ 3"]'); for (let i = 0; i < 4; i++) await p.keyboard.press('ArrowRight'); await vegLue(p); const E = await lisE(p); await photo(p, 'cdc02_1_trois_departs'); await lisible(p, 'CDC-02');
  const c = (await aller(p)).cartes; dit(E.departs.length === 3 && E.departs.map(d => d.t).join() === '0,0,3600' && /Départ 3/.test(c[2]) && /1 h|60 min/.test(c[2]), `CDC-02 trois départs numérotés, le troisième à H+1 : ${JSON.stringify(E.departs)} ${c[2]}`);
  await calcule(p, 'CDC-02'); const F = await p.evaluate(() => { const R = window.__R, D = R.D, p = R.scenario.danger.departs[2]; let avant = 0, apres = 0; for (let j = -8; j <= 8; j++) for (let i = -8; i <= 8; i++) { const k = (Math.floor((p.y - D.y0) / D.dx) + j) * D.nx + Math.floor((p.x - D.x0) / D.dx) + i, t = R.feu.t[k]; if (t < 3600) avant++; else if (t < 7200) apres++; } return { avant, apres, repere: [...document.querySelectorAll('[data-repere]')].map(e => e.innerText).join(' ; ') }; }); console.log('    ', JSON.stringify(F));
  const autour = async (nom, t) => { await regle(p, t); const b = await photo(p, nom, { pas: 5 }), q = await ecran(p, E.departs[2].x, E.departs[2].y); return regarde(b, (I, q) => { let n = 0, tot = 0; for (let y = -60; y <= 60; y += 2) for (let x = -60; x <= 60; x += 2) { if (Math.hypot(x, y) < 20 || Math.abs(y) < 44 && Math.abs(y) > 12) continue; const [r, v, b] = I.lis(q[0] + x, q[1] + y); tot++; if (r > 190 && v < 175 && b < 110 || r + v + b < 210) n++; } return n / tot; }, q); };
  const a = await autour('cdc02_2_avant_h1', 2400), b = await autour('cdc02_3_apres_h1', 6300); dit(F.avant === 0 && F.apres > 20 && b > a + 0.1, `CDC-02 le feu n° 3 n’existe pas avant H+1 : rien dans le calcul, ${(100 * a).toFixed(0)} % de feu autour de lui à 40 min, ${(100 * b).toFixed(0)} % à 1 h 45`); await fin(p, 'CDC-02');
}
if (veut('03')) {
  const p = await pret(); await touche(p, ...FEU); const V = await p.evaluate(() => ['c-Vent moyen à 10 m', 'l-Le vent vient de', 'l-État de la végétation'].map(c => { const e = document.querySelector(`[data-cle="${c}"]`); return !!e && !e.closest('details'); })); dit(V.every(Boolean), `CDC-03 vent, direction et sécheresse sans rien déplier ${JSON.stringify(V)}`);
  const R = [];
  for (const [vient, nom] of [['320', 'nord_ouest'], ['140', 'sud_est']]) {
    await etape(p, 'danger'); await p.selectOption('[data-cle="l-Le vent vient de"]', vient); await calcule(p, 'CDC-03 ' + nom); await dessus(p, ...FEU, 9000); await regle(p, 10800); const b = await photo(p, `cdc03_${nom}`, { pas: 5 }), q = await ecran(p, ...FEU), S = await signes(p);
    // le feu vu dans l'image : points sombres (brûlé) parmi ceux de la carte, par rapport au départ
    const Q = await p.evaluate(() => { const Q = []; for (let y = 4; y < innerHeight; y += 4) for (let x = 4; x < innerWidth; x += 4) if (document.elementFromPoint(x, y)?.id === 'gl') Q.push([x, y]); return Q; }), m = await regarde(b, (I, [Q, q]) => { let x = 0, y = 0, n = 0; for (const [a, c] of Q) { const [r, v, b] = I.lis(a, c); if (r > 190 && v > 60 && v < 175 && b < 100) { x += a - q[0]; y += c - q[1]; n++; } } return [x / n, y / n, n]; }, [Q, q]), f = await p.evaluate(() => window.__C.vent); R.push({ m, f, n: S.brule.length });
  }
  const [a, b] = R, cos = (a.m[0] * b.m[0] + a.m[1] * b.m[1]) / Math.hypot(a.m[0], a.m[1]) / Math.hypot(b.m[0], b.m[1]), sens = R.map(r => (r.m[0] * Math.cos(r.f.m) + r.m[1] * Math.sin(r.f.m)) / Math.hypot(r.m[0], r.m[1]));
  dit(a.m[2] > 50 && b.m[2] > 50 && cos < -0.7, `CDC-03 deux vents opposés, deux feux de sens opposés dans l’image : ${R.map(r => r.m.map(Math.round)).join(' et ')}, cosinus ${cos.toFixed(2)}`); dit(sens.every(s => s > 0.8), `CDC-03 la flèche du vent montre où va le feu : ${sens.map(s => s.toFixed(2))}`); await fin(p, 'CDC-03');
}
if (veut('09')) {
  const p = await pret(); await touche(p, ...FEU); await calcule(p, 'CDC-09'); await dessus(p, ...FEU, 11000); await regle(p, 7200); await avance(p, { pas: 10 }); await photo(p, 'cdc09_1_pause_h2');
  await p.click('[data-cle=change]'); await p.click('[data-type=vent]'); const v = await p.evaluate(() => [document.querySelector('[data-cle="l-Le vent vient de"]').value, document.querySelector('[data-cle="c-Quand"]').value]); await photo(p, 'cdc09_2_vent_retourne'); await p.click('[data-cle=b-ajoute]'); await attendB(p);
  const X = await p.evaluate(() => { const { A, B } = window.__AB, de = (r, x, y) => { const i = Math.floor((x - r.D.x0) / 25), j = Math.floor((y - r.D.y0) / 25); return i < 0 || j < 0 || i >= r.D.nx || j >= r.D.ny ? Infinity : r.feu.t[j * r.D.nx + i]; }; let avant = 0, apres = 0; for (const [r, s] of [[A, B], [B, A]]) for (let j = 0; j < r.D.ny; j++) for (let i = 0; i < r.D.nx; i++) { const t = r.feu.t[j * r.D.nx + i]; if (t === Infinity) continue; const u = de(s, r.D.x0 + (i + 0.5) * 25, r.D.y0 + (j + 0.5) * 25); if (t !== u) { if (Math.min(t, u) <= 7200) avant++; else apres++; } } return { avant, apres }; });
  dit(v[0] === '140' && v[1] === '7200' && X.avant === 0 && X.apres > 500, `CDC-09 vent retourné à H+2 : ${X.avant} case différente avant, ${X.apres} après (proposé : ${v})`);
  const im = async (n, t, nom) => { await p.click(`[data-ab=${n}]`); await regle(p, t); return photo(p, nom, { pas: 10 }); }, a1 = await im('A', 3600, 'cdc09_3_A_h1'), b1 = await im('B', 3600, 'cdc09_4_B_h1'), a5 = await im('A', 18000, 'cdc09_5_A_h5'), b5 = await im('B', 18000, 'cdc09_6_B_h5'), e1 = await ecart(p, a1, b1), e5 = await ecart(p, a5, b5);
  dit(e1 < 0.005 && e5 > 0.02, `CDC-09 dans l’image : ${(100 * e1).toFixed(2)} % de points changés à H+1, ${(100 * e5).toFixed(1)} % à H+5`); await etape(p, 'bilan'); await lisible(p, 'CDC-09');
  // la sécheresse change aussi en route
  await regle(p, 7200); await p.click('[data-cle=vers-deroule]'); await p.click('[data-cle=e0-non]'); await p.waitForFunction(() => !window.__AB.B, null, { polling: 100 }); await regle(p, 7200); await p.click('[data-type=secheresse]'); await p.click('[data-cle=b-ajoute]'); await attendB(p); const s = await p.evaluate(() => ({ e: window.__AB.B.scenario.evenements, a: window.__AB.A.bilan.ha, b: window.__AB.B.bilan.ha })); await photo(p, 'cdc09_7_secheresse', { pas: 5 }); dit(s.e[0].valeur.secheresse === 'extreme' && s.b > s.a * 1.05, `la sécheresse change à H+2 sans toucher au vent : ${JSON.stringify(s)}`); await fin(p, 'CDC-09');
}
if (veut('40', '41')) {
  const p = await pret(); await touche(p, ...FEU); await calcule(p, 'CDC-40');
  if (veut('40')) {
    await photo(p, 'cdc40_1_bilan', { u: 0.5 }); await lisible(p, 'CDC-40'); const T = await p.evaluate(() => { document.querySelectorAll('.r-corps details').forEach(d => { d.open = true; }); return { phrase: document.querySelector('.r-phrase').innerText, chiffres: [...document.querySelectorAll('.r-chiffres > div')].map(e => e.innerText.replace(/\n+/g, ' ')), heures: [...document.querySelectorAll('.r-heures tbody tr')].map(r => [...r.children].map(c => c.innerText.trim())), titre: document.querySelector('.r-heures caption').innerText, tout: document.querySelector('.r-corps').innerText }; }); console.log('    ', JSON.stringify({ ...T, tout: undefined }));
    const surfaces = [...T.tout.matchAll(/([\d\s,]+(?:à[\d\s,]+)?)\s(?:ha|hectares)\b(?! mesurés)/g)].map(m => m[1].trim()).filter(s => /\d/.test(s)), seuls = surfaces.filter(s => !/à/.test(s) && !/^250$/.test(s)); dit(surfaces.length >= 2 && !seuls.length && T.heures.every(h => /à|^0$|les deux/.test(h[1])), `CDC-40 toutes les surfaces sont en fourchette : ${surfaces.join(' ; ')} ${seuls.length ? 'SEULES : ' + seuls : ''}`);
    dit(/sans intervention/.test(T.phrase) && /sans intervention/.test(T.titre) && T.heures.length === 6 && T.heures.every(h => h.length === 4) && T.chiffres.some(c => /habitants menacés/.test(c)) && T.chiffres.some(c => /bâtiments menacés/.test(c)), `CDC-40 habitants et bâtiments menacés, heure par heure, « sans intervention » : ${T.phrase}`);
    await p.evaluate(() => document.querySelector('.r-heures').scrollIntoView()); await p.click('[data-cle=h2]'); dit((await lisE(p)).t === 10800, 'CDC-40 toucher « 3 h » y mène'); await photo(p, 'cdc40_2_heure_par_heure');
  }
  if (veut('41')) {
    await dessus(p, FEU[0] + 1500, FEU[1] - 1700, 7000); await regle(p, 10800); const b = await photo(p, 'cdc41_1_trois_signes', { pas: 20 }), S = await signes(p), C = await clartes(b, S), L = await p.innerText('.r-legende'); console.log('    ', JSON.stringify(C));
    await p.evaluate(() => { document.documentElement.style.filter = 'grayscale(1)'; }); await photo(p, 'cdc41_2_impression_en_gris', { pas: 2 }); await p.evaluate(() => { document.documentElement.style.filter = ''; });
    dit(['brule', 'front', 'hachures'].every(c => C[c].n > 20) && C.brule.haut < 90 && C.front.milieu > C.brule.milieu + 60 && C.hachures.haut - C.hachures.bas > 90 && C.front.haut - C.front.bas < 80 && C.brule.haut - C.brule.bas < 60, 'CDC-41 en gris : aplat sombre, bande claire unie, hachures claires et sombres');
    dit(/zone brûlée/.test(L) && /front actif/.test(L) && /dans l’heure/.test(L), `CDC-41 légende : ${L.replace(/\n+/g, ' | ')}`); const O = await p.evaluate(() => window.__J.renderer.shadowMap.enabled); dit(!O, 'CDC-41 rendu des ombres coupé');
    await regle(p, 21600); const f = await photo(p, 'cdc41_3_derniere_heure', { pas: 5 }); void f; dit((await signes(p)).hachures.length > 20, 'CDC-41 à la dernière heure, l’heure qui suit se voit encore');
    await p.click('[data-outil=verticale]'); await p.evaluate(F => window.__J.explore.vole({ x: F[0] + 600, y: F[1] - 700, d: 1500, e: 0.5 }, 0.01), FEU); await regle(p, 7200); await photo(p, 'cdc41_4_en_relief', { pas: 60 }); await lisible(p, 'CDC-41'); await p.evaluate(() => document.querySelector('[data-mode=reel]').click()); await photo(p, 'cdc41_5_flammes_et_fumee', { pas: 5 });
  }
  await fin(p, 'CDC-40 et 41');
}
if (veut('42')) {
  const p = await pret(), u = [Math.sin((140 * Math.PI) / 180), Math.cos((140 * Math.PI) / 180)], c = [FEU[0] + u[0] * 1100, FEU[1] + u[1] * 1100], bouts = [-1, 0, 1].map(s => [c[0] - s * u[1] * 1500, c[1] + s * u[0] * 1500]); await dessus(p, ...c, 7000); await touche(p, ...FEU);
  await p.click('[data-cle=prevoir-ligne]'); for (const q of bouts) await touche(p, ...q); await photo(p, 'cdc42_1_trace'); await lisible(p, 'CDC-42 tracé'); await p.click('[data-cle=b-ajoute]'); await etape(p, 'danger'); await calcule(p, 'CDC-42'); const lit = () => p.evaluate(([c, u]) => { const R = window.__R, D = R.D; let ligne = 0, derriere = 0; for (let s = -1400; s <= 1400; s += 10) { const h = d => { const x = c[0] - s * u[1] + d * u[0], y = c[1] + s * u[0] + d * u[1]; return R.feu.t[Math.floor((y - D.y0) / D.dx) * D.nx + Math.floor((x - D.x0) / D.dx)]; }; if (h(0) < Infinity) ligne++; if (Math.abs(s) < 700 && h(150) < 10800) derriere++; } return { ligne, derriere }; }, [c, u]);
  const a = await lit(); await regle(p, 10800); const im = await photo(p, 'cdc42_2_ligne_tenue', { pas: 20 }), H = await p.evaluate(() => [...document.querySelectorAll('.r-hypothese')].map(e => e.innerText).join(' ; ')); await lisible(p, 'CDC-42');
  // sans la ligne, le feu passe : c'est bien elle qui le retient
  await p.click('[data-cle=vers-deroule]'); await p.click('[data-cle=e0-non]'); await attendB(p); await p.click('[data-ab=B]'); const b = await lit(); await regle(p, 10800); const im2 = await photo(p, 'cdc42_3_sans_ligne', { pas: 10 });
  dit(a.ligne === 0 && a.derriere === 0 && b.ligne > 100 && b.derriere > 50 && (await ecart(p, im, im2)) > 0.01, `CDC-42 le feu ne traverse pas la ligne : ${JSON.stringify(a)} avec, ${JSON.stringify(b)} sans`); dit(/Hypothèse\s: une ligne d’arrêt de 3,0\skm/.test(H) && /supposé/.test(H), `CDC-42 le bilan la cite comme hypothèse : ${H}`); await fin(p, 'CDC-42');
}
if (veut('32')) {
  const p = await pret(AFEU.replace('q=2', 'q=0'), { width: 390, height: 844 }, { hasTouch: true, isMobile: true }); const a = await aller(p); await photo(p, 'cdc01_tel_1'); await lisible(p, 'téléphone, avant'); const q = await ecran(p, ...FEU); await p.touchscreen.tap(q[0], q[1]); await vegLue(p); const b = await aller(p); await photo(p, 'cdc01_tel_2'); await lisible(p, 'téléphone, départ posé'); dit(!a.go && /Touchez la carte/.test(a.message) && b.go && b.cartes.length === 1, `CDC-01 en format téléphone, un toucher suffit : ${b.cartes[0]}`);
  await calcule(p, 'téléphone'); await photo(p, 'cdc41_tel', { u: 0.5 }); await lisible(p, 'téléphone, résultat'); await fin(p, 'téléphone');
}
await ferme();
