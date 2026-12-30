// Le lot 5 du cahier des charges (l'eau et le séisme), exigence par exigence, dans un vrai navigateur et par les vrais boutons. Chaque essai regarde l'image et laisse une capture cdcNN_*.jpg.
// node test_lot5.mjs <url du site> <dossier de captures> [04 05 11 24 29 43 44 45 46 48]   (24 demande les résultats prêts : run_blocs « ligne <calcul qui les a faits> »)
import { ouvre } from './outils.mjs';
const [url, dos, ...voulus] = process.argv.slice(2), veut = (...L) => !voulus.length || L.some(n => voulus.includes(n));
const { dit, page, prete, avance, photo, regarde, lisible, fin, texte, calcule, danger, touche, ferme } = await ouvre(url, dos);
const COLLIOURE = 'x=706936&y=6158493', CANET = 'x=702400&y=6177300', PERPIGNAN = 'x=690700&y=6177900', CANOHES = 'x=686576&y=6172664', FEU = [660071, 6179012];
/** Les points de la carte elle-même, hors panneau, légende et frise. */
const surCarte = p => p.evaluate(() => { const Q = []; for (let y = 4; y < innerHeight; y += 4) for (let x = 4; x < innerWidth; x += 4) if (document.elementFromPoint(x, y)?.id === 'gl') Q.push([x, y]); return Q; });
const BLEU = q => q[2] > 120 && q[2] > q[0] + 45 && q[2] > q[1] + 18, AMBRE = q => q[0] > 200 && q[1] > 120 && q[1] < 210 && q[2] < 90, SENS = q => q[0] > 170 && q[1] < 60 && q[2] < 70;
/** Part (%) des points de la carte d'une couleur. avant : une image du même cadrage ; ce qui avait déjà cette couleur n'est pas compté. */
async function part(p, b, couleur, avant = null) {
  const Q = await surCarte(p), masque = (I, [Q, f]) => { const c = new Function('return ' + f)(); return Q.map(q => (c(I.lis(...q)) ? 1 : 0)); }, B = await regarde(b, masque, [Q, couleur.toString()]), A = avant && (await regarde(avant, masque, [Q, couleur.toString()]));
  return (100 * B.filter((v, i) => v && !A?.[i]).length) / Q.length;
}
/** La caméra vise-t-elle un point de la commune ? */
const dansCommune = p => p.evaluate(() => { const V = window.__J.explore.vue; let d = false; for (const l of window.__C.limite.L) for (let i = 0, j = l.x.length - 1; i < l.x.length; j = i++) if ((l.y[i] > V.y) !== (l.y[j] > V.y) && V.x < ((l.x[j] - l.x[i]) * (V.y - l.y[i])) / (l.y[j] - l.y[i]) + l.x[i]) d = !d; return d; });
const vue = p => p.evaluate(() => { const V = window.__J.explore.vue; return { x: Math.round(V.x), y: Math.round(V.y), d: Math.round(V.d) }; });
const aT = (p, t) => p.evaluate(t => { const R = window.__R; R.lecture = false; R.t = t; return R.t / R.duree; }, t);
async function prepareRisque(ou, id, taille) { const p = await page(`essai&q=2&${ou}`, taille); await prete(p); await avance(p); await danger(p, id); return p; }
/** Le vol vers l'eau part trois secondes après le lancement, au plus tôt : on le laisse partir, puis arriver. */
const laisseVoler = async p => { await p.waitForTimeout(3600); await avance(p, { pas: 120 }); };
/** Une case bien inondée, visible, loin du bord de l'eau et hors de l'interface. */
const caseMouillee = (p, mini = 0.6) => p.evaluate(mini => {
  const R = window.__R, D = R.D, L = []; for (let j = 1; j < D.ny - 1; j++) for (let i = 1; i < D.nx - 1; i++) { const k = j * D.nx + i; if (R.max.deja[k] || R.max.h[k] < mini) continue; const x = D.x0 + (i + 0.5) * D.dx, y = D.y0 + (j + 0.5) * D.dx, q = window.__C.projette(x, y); if (q && document.elementFromPoint(q[0], q[1])?.id === 'gl' && q[0] > 480 && q[1] > 200 && q[1] < innerHeight - 220) L.push([Math.hypot(q[0] - 920, q[1] - 400), k, x, y]); }
  L.sort((a, b) => a[0] - b[0]); return L[0] && { k: L[0][1], x: L[0][2], y: L[0][3] };
}, mini);

if (veut('04', '05', '29', '11')) {
  const p = await prepareRisque(COLLIOURE, 'crue');
  if (veut('04')) { await p.click('.r-go'); await p.waitForFunction(() => window.__R.images.length > 0, null, { polling: 100 }); await avance(p, { pas: 100 }); const E = await vue(p); await photo(p, 'cdc04_0_commune_entiere', { u: 0 }); await p.evaluate(() => { window.__R.t = 0; window.__R.lecture = true; }); dit(E.d > 3500 && (await dansCommune(p)), `CDC-04 au lancement, la commune entière : la caméra est à ${E.d} m`); await p.waitForFunction(() => window.__R.etat === 'fini' && window.__R.routes && window.__R.local, null, { timeout: 900000, polling: 500 }).catch(() => p.err.push('le calcul ne finit pas')); dit(await p.evaluate(() => window.__R.t < window.__R.duree * 0.2 && window.__R.lecture), 'CDC-04 calcul fini : l’eau se joue depuis le début'); } else await calcule(p, 'CDC-05, crue de Collioure');
await laisseVoler(p);
  const S = await p.evaluate(() => { const L = window.__R.local.serie; let m = L[0]; for (const q of L) if (q[1] > m[1]) m = q; return { debut: L.find(q => q[1] > 0)[0], pointe: m[0], km2: m[1], duree: window.__R.duree }; });
  if (veut('04')) {
    const zero = await photo(p, 'cdc04_1_sec', { u: 0 }), P = [];
    for (const n of [25, 50, 75, 100]) { const b = await photo(p, `cdc04_2_montee_${n}`, { u: (S.pointe * n) / 100 / S.duree, pas: 20 }); P.push(await part(p, b, BLEU, zero)); dit(await dansCommune(p), `CDC-04 à ${n} % de la montée, la caméra vise la commune ${JSON.stringify(await vue(p))}`); }
    dit(P.every((v, i) => !i || v > P[i - 1]) && P[3] >= 3, `CDC-04 l’eau bleue s’étend : ${P.map(v => v.toFixed(2) + ' %').join(' → ')} de la carte (pointe à ${(S.pointe / 3600).toFixed(1)} h, ${S.km2.toFixed(2)} km²)`);
    await p.click('[data-mode=reel]').catch(() => {}); const r = await part(p, await photo(p, 'cdc04_3_vue_simple', { u: S.pointe / S.duree, pas: 20 }), BLEU, zero); dit(r >= 3, `CDC-04 en vue simple aussi, l’eau est bleue : ${r.toFixed(2)} %`); await p.click('[data-mode=hauteur]'); await lisible(p, 'CDC-04');
  }
  if (veut('05')) {
    const q = await caseMouillee(p); dit(!!q, `CDC-05 une case inondée à l’écran ${JSON.stringify(q)}`); await touche(p, q.x, q.y);
    const lisP = () => p.evaluate(() => { const m = s => document.querySelector(`[data-point=${s}]`)?.textContent || ''; return { h: m('hauteur'), max: m('max'), arrivee: m('arrivee'), courbe: !!document.querySelector('.r-courbe polyline'), rond: document.querySelector('.r-c-rond')?.getAttribute('cx') }; }), nombre = t => (/à sec/.test(t) ? 0 : parseFloat(t.replace(',', '.'))), V = [];
    for (const n of [0.35, 0.7, 1]) { // aux heures mêmes des images du calcul : rien n'est interpolé
      const vrai = await p.evaluate(([k, t]) => { const R = window.__R; let im = R.images[0]; for (const q of R.images) if (q.t <= t) im = q; R.lecture = false; R.t = im.t; return { t: im.t, h: im.h[k] / 100, max: R.max.h[k], ta: R.max.ta[k] }; }, [q.k, S.pointe * n]);
      await avance(p, { pas: 60 }); const L = await lisP(); V.push(nombre(L.h)); dit(Math.abs(nombre(L.h) - vrai.h) <= 0.05 && Math.abs(nombre(L.max) - vrai.max) <= 0.05 && L.courbe, `CDC-05 à ${(vrai.t / 3600).toFixed(2)} h : ${L.h} à l’écran, ${vrai.h.toFixed(2)} m dans le calcul ; au plus ${L.max} contre ${vrai.max.toFixed(2)} m ; ${L.arrivee.trim()}`);
      if (n === 1) { const h = Math.floor(vrai.ta / 3600), a = L.arrivee.match(/(?:(\d+) h ?(\d+)?|(\d+) min) après/), lu = a ? (a[3] ? +a[3] * 60 : +a[1] * 3600 + (+a[2] || 0) * 60) : NaN; dit(Math.abs(lu - vrai.ta) <= 60, `CDC-05 heure d’arrivée : ${L.arrivee.trim()} ; calcul ${h} h ${Math.round((vrai.ta % 3600) / 60)}`); }
    }
    dit(new Set(V).size > 1, `CDC-05 la valeur bouge avec la frise : ${V.join(' → ')} m`); await p.evaluate(() => document.querySelector('.r-courbe').scrollIntoView({ block: 'center' })); await photo(p, 'cdc05_point', { u: S.pointe / S.duree, pas: 10 }); await lisible(p, 'CDC-05');
  }
  if (veut('29')) {
    const B = await p.evaluate(() => { const R = window.__R, L = window.__L, C = R.bilan.communes, l = R.local; return { lieu: l.nom, pop: l.pop, bat: l.bat, total: R.bilan.pop, batTotal: R.bilan.bat, C: C.map(c => [c.c, Math.round(c.pop), c.bat]), pareil: C.filter(c => Math.abs(c.pop - l.pop) < 0.01 && c.bat === l.bat).length, commune: L.commune.n }; }), T = await texte(p), apart = T.match(/Communes voisines, comptées à part[^|]*/)?.[0] || '';
    const H = await p.evaluate(() => ({ liste: [...document.querySelectorAll('.r-coupures button')].map(b => [+b.dataset.t, b.querySelector('b').textContent]), note: document.querySelector('.r-coupures')?.previousElementSibling?.textContent, frise: document.body.innerText.match(/(\S+ \S+) Première route coupée/)?.[1] }));
    dit(H.liste.length > 0 && H.liste.every(([t, h]) => (t < 600) === (h === 'au début')) && (H.liste[0][0] >= 600 || /la mer, tenue haute/.test(H.note)), `CDC-48 Collioure : une route sous la mer haute du départ est dite « au début », pas « 4 min » ${JSON.stringify(H)}`);
    dit(B.pareil === 1 && B.bat < B.batTotal, `CDC-29 ${B.lieu} : ${B.bat} bâtiments et ${B.pop.toFixed(0)} habitants, ceux d’une seule commune du calcul ${JSON.stringify(B)}`); dit(/Banyuls-sur-Mer|Port-Vendres/.test(apart) && /Aucun n’est dans les chiffres de Collioure/.test(apart), `CDC-29 les voisines sont à part : ${apart}`); await p.evaluate(() => { document.querySelector('.r-corps').scrollTop = 0; }); await photo(p, 'cdc29_bilan', { pas: 5 });
  }
  if (veut('11')) {
    const h6 = await p.evaluate(() => { const R = window.__R; window.__A = R.images; R.lecture = false; R.t = 21600; return R.pret; }); await avance(p, { pas: 5 }); await p.click('[data-cle=change]'); await p.click('[data-type=debit]'); await p.click('[data-cle=b-ajoute]'); const t0 = Date.now();
    await p.waitForFunction(() => { window.__J.pas(0.05, performance.now()); return /[1-9]\d? %/.test(document.querySelector('.r-avance')?.textContent || ''); }, null, { timeout: 90000, polling: 200 }).catch(() => {}); const pied = await p.evaluate(() => document.querySelector('.r-pied').innerText.replace(/\n+/g, ' ')); dit(/scénario B/.test(pied) && /\d %/.test(pied) && /Arrêter/.test(pied), `CDC-11 calcul en direct, avancement et bouton d’arrêt : « ${pied} »`);
    const secs = async t => { await p.waitForFunction(() => { const X = window.__AB; return !window.__R.branche && X.B?.max; }, null, { timeout: 600000, polling: 200 }).catch(() => p.err.push('le scénario B ne finit pas')); return (Date.now() - t) / 1000; };
    const s = await secs(t0); dit(s <= 120, `CDC-11 débit × 1,5 à H+6 à Collioure : résultat en ${s.toFixed(0)} s (départ ${h6 ? 'prêt' : 'calculé en direct'})`);
    const C = await p.evaluate(() => { const { A, B } = window.__AB, a = A.images.filter(q => q.t < 21600), b = B.images.filter(q => q.t < 21600), n = L => Math.max(...L.map(q => q[1])); return { memes: a.length === b.length && a.every((q, i) => q.t === b[i].t && q.h.every((h, k) => h === b[i].h[k])), n: a.length, avant: n(A.serie), apres: n(B.serie) }; });
    dit(C.memes && C.n > 5 && C.apres > C.avant * 1.02, `CDC-11 avant H+6, les ${C.n} images sont les mêmes ; ensuite l’eau s’étend plus : ${C.avant.toFixed(2)} → ${C.apres.toFixed(2)} km²`); await p.waitForFunction(() => window.__AB.B.local && window.__AB.B.routes, null, { timeout: 120000, polling: 300 }).catch(() => {}); await photo(p, 'cdc11_debit', { u: S.pointe / S.duree, pas: 20 });
    // un autre débit, arrêté en route : A reste
    await p.click('[data-type=debit]'); await p.click('[data-cle=b-ajoute]'); await p.waitForSelector('[data-cle=arreter]', { timeout: 60000 }).catch(() => {}); await p.click('[data-cle=arreter]').catch(() => {}); const arret = await p.evaluate(() => document.querySelector('.r-pied').innerText.replace(/\n+/g, ' ')); dit(/arrêté/.test(arret) && /Reprendre/.test(arret), `CDC-11 le bouton d’arrêt marche : « ${arret} »`);
  }
  await fin(p, 'Collioure');
}
if (veut('43', '48')) {
  const p = await prepareRisque(PERPIGNAN, 'crue'); await calcule(p, 'CDC-43 crue de Perpignan'); await laisseVoler(p); const pointe = await p.evaluate(() => { let m = window.__R.local.serie[0]; for (const q of window.__R.local.serie) if (q[1] > m[1]) m = q; return m[0] / window.__R.duree; });
  if (veut('43')) {
    const t = await texte(p), a = await photo(p, 'cdc43_1_sans', { u: pointe }); await p.click('[data-cle=contour]'); await p.evaluate(() => document.querySelector('[data-cle=contour]').scrollIntoView({ block: 'center' })); const b = await photo(p, 'cdc43_2_contour', { u: pointe }), n = await part(p, b, AMBRE, a), l = await p.evaluate(() => document.querySelector('.r-legende').innerText);
    dit(n > 0.15 && /contour de la carte de l’État/i.test(l), `CDC-43 le contour officiel se dessine : ${n.toFixed(2)} % de la carte, et la légende le dit`); dit(/retrouve \d+ % de la zone inondable officielle/.test(t), `CDC-43 part retrouvée : ${t.match(/Le calcul retrouve[^|]*/)?.[0]}`); await lisible(p, 'CDC-43'); await p.click('[data-cle=contour]');
    const q = await page(`essai&q=2&${CANOHES}`); await prete(q); await avance(q); await danger(q, 'crue'); await calcule(q, 'CDC-43 hors des cartes de l’État'); const u = await texte(q); dit(/Pas de carte de l’État ici/.test(u) && !(await q.$('[data-cle=contour]')), `CDC-43 ${await q.evaluate(() => window.__L.commune.n)} : ${u.match(/Pas de carte de l’État ici[^|]*/)?.[0]}`); await q.evaluate(() => document.querySelector('.r-officiel').scrollIntoView({ block: 'center' })); await photo(q, 'cdc43_3_pas_de_carte', { u: 0.4 }); await fin(q, 'CDC-43');
  }
  if (veut('48')) await routes(p, 'crue', 'cdc48_crue');
  await fin(p, 'Perpignan');
}
/** CDC-48 : chaque route coupée a son heure dans le bilan, et un signe sur la carte à partir de cette heure. */
async function routes(p, nom, photoNom) {
  if (await p.$('[data-cle=toutes-routes]')) await p.click('[data-cle=toutes-routes]');
  const L = await p.evaluate(() => { const lignes = [...document.querySelectorAll('[data-route]')].map(e => ({ nom: e.dataset.route, t: +e.dataset.t, dit: e.querySelector('b').textContent })), M = new Map(); for (const q of window.__R.routes.traces) M.set(q.nom || 'Voies sans nom', Math.min(M.get(q.nom || 'Voies sans nom') ?? Infinity, q.t)); return { lignes, justes: lignes.filter(l => l.t >= M.get(l.nom) && l.dit).length, total: M.size }; });
  dit(L.lignes.length > 0 && L.justes === L.lignes.length, `CDC-48 ${nom} : ${L.lignes.length} routes coupées dans le lieu, chacune avec son heure : ${L.lignes.slice(0, 5).map(l => `${l.dit} ${l.nom}`).join(' ; ')}`);
  const i = Math.max(0, L.lignes.findIndex(l => l.t > 600)), t = L.lignes[i].t, D = await p.evaluate(() => window.__R.duree), avantT = t - 120; await p.evaluate(() => document.querySelector('.r-coupures').scrollIntoView({ block: 'center' }));
  await (await p.$$('[data-route]'))[i].click(); await avance(p, { pas: 60 }); const a = await photo(p, photoNom + '_1_avant', { u: avantT / D }), b = await photo(p, photoNom + '_2_apres', { u: Math.min(D, t + 60) / D }), n = await part(p, b, SENS, a), l = await p.evaluate(() => document.querySelector('.r-legende').innerText);
  dit(n > 0.01 && /coupée depuis cette heure/.test(l), `CDC-48 ${nom} : un sens interdit apparaît à l’heure de la coupure (${n.toFixed(3)} % de la carte), la légende l’explique`); await lisible(p, `CDC-48 ${nom}`);
}
if (veut('48')) { const p = await prepareRisque(`x=${FEU[0]}&y=${FEU[1]}`, 'incendie'); await touche(p, ...FEU); await calcule(p, 'CDC-48 feu'); await routes(p, 'feu', 'cdc48_feu'); await fin(p, 'CDC-48 feu'); }
if (veut('44')) {
  const p = await prepareRisque(CANET, 'submersion'); await calcule(p, 'CDC-44'); await laisseVoler(p); const zero = await photo(p, 'cdc44_1_debut', { u: 0 }), b = await photo(p, 'cdc44_2_deux_metres', { u: 1 }), n = await part(p, b, BLEU, zero), t = await p.evaluate(() => { document.querySelectorAll('.r-corps details').forEach(d => { d.open = true; }); return document.querySelector('.r-corps').innerText.replace(/\n+/g, ' | '); });
  dit(n >= 3, `CDC-44 mer à 2,00 m : l’eau bleue gagne ${n.toFixed(1)} % de la carte`); dit(/Plages atteintes \(\d+\)/.test(t), `CDC-44 ${t.match(/Plages atteintes[^|]*/)?.[0]}`); dit(/Rues et routes sous plus de 30 cm d’eau/.test(t), `CDC-44 ${t.match(/Rues et routes sous[^|]*/)?.[0]}`);
  const O = await p.evaluate(() => ({ secteur: window.__R.bilan.officiel, commune: window.__R.local.officiel })); dit(O.secteur.retrouve >= 0.775 && O.commune.retrouve > 0.6, `CDC-44 carte de l’État retrouvée : ${(100 * O.secteur.retrouve).toFixed(1)} % sur le secteur calculé (${(100 * O.secteur.enTrop).toFixed(1)} % en trop), ${(100 * O.commune.retrouve).toFixed(1)} % dans Canet`);
  const q = await caseMouillee(p, 0.4); if (q) { await touche(p, q.x, q.y); const a = await p.evaluate(() => document.querySelector('[data-point=arrivee]')?.textContent || ''); dit(/quand la mer atteint/.test(a), `CDC-05 en mer, l’arrivée est un niveau : ${a}`); }
  await p.evaluate(() => { const e = [...document.querySelectorAll('.r-corps li')].find(e => /Plages/.test(e.textContent)); e?.closest('details') && (e.closest('details').open = true); e?.scrollIntoView({ block: 'center' }); }); await photo(p, 'cdc44_3_plages', { u: 1 }); await lisible(p, 'CDC-44'); await fin(p, 'CDC-44');
}
if (veut('45')) {
  const p = await prepareRisque(CANET, 'tsunami'); await calcule(p, 'CDC-45'); await laisseVoler(p); const t = await texte(p), chiffre = await p.evaluate(() => [...document.querySelectorAll('.r-chiffres div')].map(e => e.innerText.replace(/\n+/g, ' '))[0]);
  dit(await p.evaluate(() => window.__R.local.arrivee > 300 && window.__R.local.premier >= window.__R.local.arrivee) && /\d+ (min|h)/.test(chiffre), `CDC-45 heure d’arrivée : ${chiffre}`); dit(/à pied, tout de suite, vers une hauteur/.test(t), `CDC-45 consigne : ${t.match(/Consigne à donner[^|]*/)?.[0]}`); await photo(p, 'cdc45_1_bilan', { u: 0.5 }); await lisible(p, 'CDC-45');
  await p.click('[data-etape=population]'); await avance(p, { pas: 5 }); const c = await p.evaluate(() => { const s = document.querySelector('[data-cle="l-Où aller"]'); return { premier: s.options[0].textContent, choisi: s.selectedOptions[0].textContent }; }); dit(/^À pied, vers une hauteur/.test(c.premier) && c.choisi === c.premier, `CDC-45 l’évacuation propose la marche en premier : ${JSON.stringify(c)}`); await photo(p, 'cdc45_2_evacuation', { u: 0.5, pas: 5 }); await lisible(p, 'CDC-45 population'); await fin(p, 'CDC-45');
}
if (veut('46')) {
  const p = await prepareRisque('commune=66187', 'seisme'); await calcule(p, 'CDC-46'); await p.getByRole('button', { name: 'Voir le lieu le plus touché' }).click(); await avance(p, { pas: 120 }); const dedans = await p.evaluate(() => { const f = window.__R.local.foyer, D = window.__R.D; return f && window.__R.seisme.classe[Math.floor((f.y - D.y0) / D.dx) * D.nx + Math.floor((f.x - D.x0) / D.dx)]; }); dit(dedans > 0 && (await dansCommune(p)), `CDC-46 le lieu le plus touché est un quartier de la commune (classe ${dedans})`); await p.evaluate(() => { const L = window.__L.commune; window.__J.explore.vole({ x: L.x, y: L.y, d: 2600, e: 1.1 }, 0.01); }); await photo(p, 'cdc46_1_quartiers', { u: 1 });
  const C = await p.evaluate(() => { const R = window.__R, D = R.D, q = Math.round(200 / D.dx), S = R.seisme.classe; let faux = 0, n = 0; for (let j = 0; j + q <= D.ny; j += q) for (let i = 0; i + q <= D.nx; i += q) { const c = S[j * D.nx + i]; if (c) n++; for (let v = 0; v < q; v++) for (let u = 0; u < q; u++) if (S[(j + v) * D.nx + i + u] !== c) faux++; } return { cas: R.valeurs.seisme.cas, pas: q * D.dx, n, faux, legende: document.querySelector('.r-legende').innerText.replace(/\n+/g, ' | ') }; });
  dit(C.cas === '1996' && C.pas === 200 && !C.faux && C.n > 10 && /par quartier de 200 m/.test(C.legende), `CDC-46 séisme de 1996, une seule valeur par carré de 200 m ${JSON.stringify(C)}`);
  await p.click('.r-corps details summary').catch(() => {}); const t = await p.evaluate(() => { document.querySelectorAll('.r-corps details').forEach(d => { d.open = true; }); return document.querySelector('.r-corps').innerText; }); const v = t.split(/[.\n|]/).filter(s => /victime|mort|blessé|décès/i.test(s)); dit(v.every(s => /n’est pas calculé/.test(s)), `CDC-46 aucune victime annoncée : ${JSON.stringify(v)}`);
  { const c = await p.evaluate(() => [window.__L.commune.x, window.__L.commune.y]); await touche(p, ...c); } await avance(p, { pas: 5 }); const q = await p.evaluate(() => [...document.querySelectorAll('.r-point div')].map(e => e.innerText.replace(/\n+/g, ' ')).join(' | ')); dit(/carré de 200 m/.test(q), `CDC-46 un toucher lit le quartier, pas la maison : ${q}`); await p.evaluate(() => document.querySelector('.r-point').scrollIntoView({ block: 'center' })); await photo(p, 'cdc46_2_quartier_lu', { u: 1 }); await lisible(p, 'CDC-46'); await fin(p, 'CDC-46');
}
if (voulus.includes('24')) {
  const p = await prepareRisque(COLLIOURE, 'crue'), T = [], communes = await p.evaluate(() => { document.querySelector('[data-etape=lieu]').click(); return [...document.querySelectorAll('[data-cle="l-Commune"] option')].map(o => o.value).filter(Boolean); });
  dit(communes.length === 226, `CDC-24 ${communes.length} communes`);
  for (const [id, L] of [['crue', communes], ['submersion', ['66017', '66021', '66037', '66168', '66171', '66180', '66182', '66212', '66008', '66016', '66048', '66053', '66148', '66002', '66172', '66189', '66065']]]) {
    let lents = [], pire = 0, nb = 0, annonce = 0; await danger(p, id).catch(() => {});
    for (const c of L) {
      await p.click('[data-etape=lieu]'); await p.selectOption('[data-cle="l-Commune"]', c); const non = await p.evaluate(id => id !== 'crue' && !!document.querySelector('.r-manque') && window.__L.commune.n, id); await p.click('[data-etape=danger]'); if (await p.$(`[data-risque=${id}]`)) { if (await p.$(`[data-risque=${id}][disabled]`)) continue; await p.click(`[data-risque=${id}]`); }
      if (await p.$eval('.r-go', b => b.disabled).catch(() => true)) { if (id === 'crue') lents.push(c + ' ne se lance pas'); continue; }
      await p.waitForSelector('[data-cle=pret]', { timeout: 3000 }).then(() => annonce++, () => {});
      const ms = await p.evaluate(async () => { const t0 = performance.now(); document.querySelector('.r-go').click(); while (!(window.__R.images.length > 0) && performance.now() - t0 < 15000) await new Promise(f => setTimeout(f, 10)); return window.__R.pret ? performance.now() - t0 : -1; });
      nb++; T.push(ms); if (ms < 0 || ms > 3000) lents.push(`${c} : ${ms < 0 ? 'pas prêt' : Math.round(ms) + ' ms'}`); pire = Math.max(pire, ms);
    }
    dit(!lents.length && nb >= (id === 'crue' ? 226 : 11), `CDC-24 ${id} : ${nb} communes, première image en ${Math.round(pire)} ms au plus, ${annonce} annoncées « déjà calculé » ${lents.slice(0, 12).join(' ; ')}`);
  }
  await p.evaluate(() => document.querySelector('[data-etape=lieu]').click()); await p.selectOption('[data-cle="l-Commune"]', '66053'); await danger(p, 'crue'); await avance(p, { pas: 5 }); await photo(p, 'cdc24_1_annonce', { pas: 5 }); await calcule(p, 'CDC-24'); await laisseVoler(p); await photo(p, 'cdc24_2_pret', { u: 0.4 }); await fin(p, 'CDC-24');
}
await ferme();
