// Le lot 6 du cahier des charges (l'arrivée des secours et les routes), exigence par exigence, dans un vrai navigateur et par les vrais boutons. Chaque essai laisse une capture cdcNN_*.jpg et la regarde.
// node test_lot6.mjs <url du site> <dossier de captures> [06 50 53 55 52 47 54 crue repos telephone]
import { ouvre } from './outils.mjs';
const [url, dos, ...voulus] = process.argv.slice(2), veut = (...L) => !voulus.length || L.some(n => voulus.includes(n));
const { dit, page, prete, avance, photo, regarde, texte, lisible, fin, calcule, danger, ecran, ferme } = await ouvre(url, dos);
const FEU = [660071, 6179012], AFEU = `x=${FEU[0]}&y=${FEU[1]}`, ROUTE = [657272, 6179928];
const etape = (p, id) => p.click(`[data-etape=${id}]`), net = t => t.replace(/[\s  ]+/g, ' ');
const secours = (p, nom) => p.evaluate(nom => { const r = nom ? window.__AB[nom] : window.__AB[window.__R.nom], q = r?.secours; return q && { no: q.no, aucun: q.aucun, erreur: q.erreur, depart: q.depart, x: q.x, y: q.y, libre: q.libre, cause: q.cause, centres: q.centres?.map(c => ({ nom: c.nom, s: c.s, t: c.t, fin: c.fin, reste: c.reste, p: c.trace?.p && [...c.trace.p], h: c.trace?.h && [...c.trace.h] })) }; }, nom);
/** Fait un geste et attend la nouvelle réponse du travailleur. */
async function apres(p, geste, nom = 'A') { const n = (await secours(p, nom))?.no ?? -1; await geste(); await p.waitForFunction(([nom, n]) => { const q = window.__AB[nom]?.secours; return q && q.no !== n && !window.__R.branche; }, [nom, n], { timeout: 120000, polling: 200 }).catch(() => p.err.push('la réponse des secours n’arrive pas')); await avance(p, { pas: 5, ms: 3000 }); return secours(p, nom); }
const attendB = p => p.waitForFunction(() => { const B = window.__AB.B; return !window.__R.branche && B?.routes && B.local && B.secours; }, null, { timeout: 600000, polling: 300 }).catch(() => p.err.push('le scénario B ne finit pas'));
const regleT = (p, t) => p.evaluate(t => { const R = window.__R; R.lecture = false; R.t = Math.min(R.duree, t); return R.t / R.duree; }, t);
const aLHeure = async (p, t, nom) => photo(p, nom, { u: await regleT(p, t) });
const panneau = async p => net(await texte(p)), minutes = t => t.match(/\d+/g).map(Number);
/** Points de l'écran où l'on voit la carte et rien d'autre, parmi ceux donnés. */
const surCarte = (p, Q) => p.evaluate(Q => Q.filter(q => q && q[0] > 4 && q[1] > 4 && q[0] < innerWidth - 4 && q[1] < innerHeight - 4 && document.elementFromPoint(...q)?.id === 'gl'), Q);
/** Part du trajet, sur l'image, qui porte bien la ligne verte. */
async function ligneVue(p, b, c) {
  const P = []; for (let k = 0; k < c.h.length; k += Math.max(1, Math.floor(c.h.length / 150))) P.push(await ecran(p, c.p[2 * k], c.p[2 * k + 1])); const Q = await surCarte(p, P);
  const n = await regarde(b, (I, Q) => Q.filter(([x, y]) => { for (let j = -5; j <= 5; j++) for (let i = -5; i <= 5; i++) { const [r, v, b] = I.lis(x + i, y + j); if (v > r + 45 && v > b + 5 && r < 95 && v < 175) return true; } return false; }).length, Q); return { vus: Q.length, verts: n };
}
/** Le véhicule repère du premier centre : où il est, et s'il est peint là, un rond blanc et un fourgon vert. */
async function vehicule(p, b) {
  const v = await p.evaluate(() => window.__V.vehicules()[0]); if (!v) return { peint: false }; const q = await ecran(p, v.x, v.y); if (!q) return { ...v, peint: false };
  const [vert, blanc] = await regarde(b, (I, [X, Y]) => { let a = 0, c = 0; for (let j = -17; j <= 17; j++) for (let i = -17; i <= 17; i++) { const x = X + i, y = Y + j; if (i * i + j * j > 289 || x < 0 || y < 0 || x >= I.l || y >= I.h) continue; const [r, v, b] = I.lis(x, y); if (r > 225 && v > 225 && b > 225) c++; else if (v > r + 40 && v > b && r < 110) a++; } return [a, c]; }, q);
  return { ...v, q: q.map(Math.round), vert, blanc, peint: vert > 60 && blanc > 200 };
}
/** Points d'une couleur sur la carte. */
async function couleur(p, b, f) { const Q = await p.evaluate(() => { const Q = []; for (let y = 4; y < innerHeight; y += 3) for (let x = 4; x < innerWidth; x += 3) if (document.elementFromPoint(x, y)?.id === 'gl') Q.push([x, y]); return Q; }); return regarde(b, new Function('I', 'Q', `const f = ${f}; return Q.filter(q => f(...I.lis(...q))).length`), Q); }
const ROUGE = '(r, v, b) => r > 140 && r > v + 70 && r > b + 60', BLEU = '(r, v, b) => b > 150 && b > r + 90 && b > v + 50';
/** Le plus près que le trajet passe d'un point, en mètres. */
const ecartA = (c, x, y) => { let d = Infinity; for (let k = 1; k < c.h.length; k++) { const [a, b, e, f] = c.p.slice(2 * k - 2, 2 * k + 2), l = (e - a) ** 2 + (f - b) ** 2 || 1, u = Math.max(0, Math.min(1, ((x - a) * (e - a) + (y - b) * (f - b)) / l)); d = Math.min(d, Math.hypot(a + u * (e - a) - x, b + u * (f - b) - y)); } return d; };
const dansPlage = (t, a) => t >= a[0] - 0.01 && t <= a.at(-1) + 0.01;
async function pret(p) { await p.waitForFunction(() => window.__AB.A?.secours, null, { timeout: 120000, polling: 200 }).catch(() => p.err.push('pas de secours')); await avance(p, { pas: 5 }); }
async function feu(taille, o) { const p = await page(`essai&q=${o ? 0 : 1}&${AFEU}`, taille, o); await prete(p); await avance(p); await danger(p, 'incendie'); await p.click('[data-cle=point]'); await calcule(p, 'feu'); await pret(p); return p; }
const cadre = async p => { await p.click('[data-cle=voir-trajet]'); await avance(p, { pas: 60 }); };

if (veut('06', '50', '53', '55', '52', '47', '54')) {
  const p = await feu(); await etape(p, 'secours'); await avance(p, { pas: 10 });
  if (veut('06')) {
    const q = await secours(p, 'A'), c = q.centres[0], t = await panneau(p), tot = minutes(net(await p.innerText('[data-detail=total] td')));
    dit(!q.aucun && t.includes(c.nom) && (await p.evaluate(() => window.__C.allumees.includes('pompiers'))), `CDC-06 premier centre : ${c.nom}, ${tot.join(' à ')} min après l’appel ; les casernes s’allument`);
    await cadre(p); const V = []; for (const [n, h] of [['1_appel', q.depart * 0.5], ['2_en_route', q.depart + (c.t - q.depart) * 0.35], ['3_plus_loin', q.depart + (c.t - q.depart) * 0.75], ['4_sur_place', c.t + 30]]) { const b = await aLHeure(p, h, `cdc06_${n}`); V.push({ h, ...(await vehicule(p, b)), l: await ligneVue(p, b, c) }); }
    for (const v of V) console.log('    ', JSON.stringify(v));
    dit(V[0].l.vus > 20 && V.every(v => v.l.verts > 0.7 * v.l.vus), `CDC-06 le trajet se voit sur l’image : ${V.map(v => `${v.l.verts}/${v.l.vus}`).join(', ')}`);
    dit(V.every(v => v.peint) && V.map(v => v.etat).join() === 'centre,route,route,place' && Math.hypot(V[1].x - V[2].x, V[1].y - V[2].y) > 500, `CDC-06 le véhicule est peint là où il est et avance avec la frise : ${V.map(v => v.etat).join(', ')}`);
    dit(V.every(v => ecartA(c, v.x, v.y) < 1), 'CDC-06 le véhicule reste sur la route'); dit(dansPlage(c.t / 60, tot), `CDC-06 il arrive à ${(c.t / 60).toFixed(1)} min, dans la fourchette de ${tot.join(' à ')} min`);
    await p.click('[data-repere=secours]'); dit(Math.abs((await p.evaluate(() => window.__R.t)) - c.t) < 1, 'CDC-06 le repère « secours » de la frise mène à cette heure'); await lisible(p, 'CDC-06');
    await p.click('[data-cle=zones]'); await avance(p, { pas: 20 }); await photo(p, 'cdc06_5_zones'); dit(await p.evaluate(() => !!window.__V.zones && /10 min ou moins/.test(document.querySelector('.r-legende').innerText)), 'CDC-06 les zones à 10, 15 et 20 min et leur légende'); await lisible(p, 'CDC-06 zones'); await p.click('[data-cle=zones]');
  }
  if (veut('50')) {
    const avant = await secours(p, 'A'); await cadre(p); await p.click('[data-cle=point-choisir]'); const P = [avant.centres[0].p[60], avant.centres[0].p[61]]; let ou = null;
    for (const d of [[900, 700], [-900, 700], [600, -900], [0, 1500]]) { const e = await ecran(p, P[0] + d[0], P[1] + d[1]); if ((await surCarte(p, [e])).length) { ou = e; break; } }
    const q = await apres(p, () => p.mouse.click(...ou)); const T = await p.evaluate(() => Object.fromEntries([...document.querySelectorAll('[data-detail]')].map(e => [e.dataset.detail, e.querySelector('td').innerText]))), M = Object.fromEntries(Object.entries(T).map(([k, v]) => [k, minutes(net(v))]));
    dit(Math.hypot(q.x - avant.x, q.y - avant.y) > 300, `CDC-50 le point touché devient la destination (${Math.round(q.x)}, ${Math.round(q.y)})`);
    dit([0, 1].every(i => M.appel[0] + M.mise[0] + (M.route[i] ?? M.route[0]) === (M.total[i] ?? M.total[0])), `CDC-50 le détail s’additionne : ${JSON.stringify(T)}`);
    const t = await panneau(p); dit(/11 min 38 s/.test(t) && /officiel/.test(t) && /14 min 43 s/.test(t), 'CDC-50 la moyenne du département est à côté'); await p.evaluate(() => { document.querySelector('.r-corps').scrollTop = 0; }); await photo(p, 'cdc50_detail'); await lisible(p, 'CDC-50');
    await apres(p, () => p.click('[data-cle=point-oublie]'));
  }
  if (veut('53')) {
    const a = await secours(p, 'A'), nom = a.centres[0].nom; await p.evaluate(() => document.querySelectorAll('.r-corps details').forEach(d => { d.open = true; }));
    const b = await apres(p, () => p.click(`[data-cle="i-${nom}"]`)), R = await p.evaluate(() => [...document.querySelectorAll('[data-rang]')].map(e => e.dataset.rang)); dit(b.centres[0].nom === a.centres[1].nom && R[0] === b.centres[0].nom && !R.includes(nom), `CDC-53 ${nom} indisponible : ${a.centres.map(c => c.nom).join(', ')} → ${R.join(', ')}`);
    const c = await apres(p, () => p.fill('[data-cle="c-Mise en route des secours"]', '12')); dit(c.depart - b.depart === 420 && c.centres[0].t > b.centres[0].t && (Math.abs(c.centres[0].t - b.centres[0].t - 420) < 60 || c.centres[0].fin === 'contact'), `CDC-53 mise en route de 5 à 12 min : départ 7 min plus tard, arrivée de ${(b.centres[0].t / 60).toFixed(1)} (${b.centres[0].fin}) à ${(c.centres[0].t / 60).toFixed(1)} min (${c.centres[0].fin}, à ${Math.round(c.centres[0].reste)} m : ${await p.evaluate(() => (document.querySelector('.r-corps').innerText.match(/Il s’arrête[^.]*/) || [''])[0])})`); await cadre(p); await photo(p, 'cdc53_1_classement'); await lisible(p, 'CDC-53');
    await etape(p, 'bilan'); const t = await panneau(p); dit(t.includes(`centres indisponibles : ${nom}`) && /mise en route de 12 min/.test(t), 'CDC-53 les deux choix sont écrits dans le bilan'); await p.evaluate(() => document.querySelector('.r-secours').scrollIntoView()); await photo(p, 'cdc53_2_bilan'); await lisible(p, 'CDC-53 bilan');
    await etape(p, 'secours'); await p.evaluate(() => document.querySelectorAll('.r-corps details').forEach(d => { d.open = true; })); await apres(p, () => p.click(`[data-cle="i-${nom}"]`)); await apres(p, () => p.fill('[data-cle="c-Mise en route des secours"]', '5'));
  }
  if (veut('55')) {
    const lis = () => p.evaluate(() => { const r = window.__AB.A; let n = 0, s = 0; for (const t of r.feu.t) if (t < Infinity) { n++; s += t; } return JSON.stringify([r.no, r.bilan.prudent.ha, n, s]); }), a = await lis(); await regleT(p, 1800); await p.evaluate(() => { window.__R.t = 1800; });
    await p.selectOption('[data-cle="l-Appareil demandé"]', 'canadair'); await avance(p, { pas: 10 }); const t = net(await p.innerText('.r-vol')), m = +t.match(/(\d+) min de vol seul/)?.[1], tout = await panneau(p), b = await lis();
    dit(m >= 28 && m <= 38 && /supposé/.test(t), `CDC-55 ${t}`); dit(a === b && /aucun effet sur le feu/.test(tout) && !/avions?\b/i.test(tout), `CDC-55 la surface brûlée ne change pas : ${a} → ${b}`);
    await p.click('[data-repere=tous]'); dit(/Canadair venu de Nîmes, temps de vol seul/.test(await panneau(p)), 'CDC-55 son arrivée est dans les moments clés'); await etape(p, 'secours');
    await p.evaluate(([x, y]) => window.__J.explore.vole({ x, y, d: 9000, e: 0.8 }, 0.01), FEU); const im = await aLHeure(p, 1800 + m * 60 - 40, 'cdc55_en_vol'), n = await couleur(p, im, '(r, v, b) => b > 110 && b > r + 50 && b > v + 50 && r < 100'); dit(n > 8, `CDC-55 l’appareil se voit en approche (${n} points)`); await p.evaluate(() => document.querySelector('.r-vol').scrollIntoView({ block: 'center' })); await photo(p, 'cdc55_temps_de_vol'); await lisible(p, 'CDC-55');
    await p.selectOption('[data-cle="l-Appareil demandé"]', '');
  }
  if (veut('54')) {
    const N = await p.evaluate(() => { const r = window.__AB.A, k = 1e4 / r.D.dx ** 2, T = [...r.feu.t].filter(t => t < Infinity).sort((a, b) => a - b); return { t: r.renforts?.t, pourquoi: r.renforts?.pourquoi, cent: T[Math.ceil(100 * k) - 1], ha: T.length / k }; }), vu = () => p.evaluate(() => { const e = document.querySelector('.r-avis'), b = e.getBoundingClientRect(); return e.hidden ? null : { t: e.innerText.replace(/\s+/g, ' '), b: [b.left, b.top, b.width, b.height] }; });
    dit(N.t > 0 && (N.t === N.cent || (N.t < N.cent && /deuxième commune/.test(N.pourquoi))), `CDC-54 heure calculée ${JSON.stringify(N)}`);
    await p.evaluate(([x, y]) => window.__J.explore.vole({ x, y, d: 5000, e: 0.9 }, 0.01), FEU);
    await aLHeure(p, N.t - 120, 'cdc54_1_avant'); const a = await vu(); const im = await aLHeure(p, N.t + 5, 'cdc54_2_apres'), b = await vu(); const jaune = b && await regarde(im, (I, [x, y, l, h]) => { let n = 0, s = 0; for (let j = 4; j < h - 4; j += 3) for (let i = 8; i < l - 4; i += 3) { s++; const [r, v, b] = I.lis(x + i, y + j); if (r > 235 && v > 225 && b > 190 && b < 235) n++; } return n / s; }, b.b);
    dit(!a && /Moyens locaux probablement saturés, renforts nécessaires/.test(b?.t || '') && jaune > 0.5, `CDC-54 rien deux minutes avant, puis « ${b?.t} » sur la carte`); dit(/renforts nécessaires/.test(await panneau(p)), 'CDC-54 le message est aussi dans l’étape Secours'); await lisible(p, 'CDC-54');
    await aLHeure(p, N.t - 120, 'cdc54_3_retour'); dit(!(await vu()), 'CDC-54 en revenant avant, le message s’en va');
  }
  if (veut('52')) {
    const a = await secours(p, 'A'); await p.click('[data-cle=coupe-trajet]'); await attendB(p); await avance(p, { pas: 10 }); const b = await secours(p, 'B'), X = await p.evaluate(() => { const B = window.__AB.B; return { p: B.scenario.evenements.at(-1).valeur, nom: B.routes.noms.at(-1) }; }), t = net((await p.innerText('.r-raison').catch(() => '')));
    const d = [ecartA(a.centres[0], X.p.x, X.p.y), b.centres?.length ? ecartA(b.centres[0], X.p.x, X.p.y) : Infinity]; dit(d[0] < 1 && d[1] > 5, `CDC-52 la coupure est sur l’ancien trajet (${d[0].toFixed(1)} m), pas sur le nouveau (${d[1].toFixed(0)} m)`);
    dit(b.centres?.[0] && b.centres[0].s > a.centres[0].s && t.includes(X.nom) && /est coupée/.test(t), `CDC-52 ${a.centres[0].nom} ${(a.centres[0].s / 60).toFixed(1)} min → ${b.centres[0].nom} ${(b.centres[0].s / 60).toFixed(1)} min de route. « ${t} »`);
    await cadre(p); const im = await aLHeure(p, b.depart + (b.centres[0].t - b.depart) * 0.5, 'cdc52_1_nouveau_trajet'), l = await ligneVue(p, im, b.centres[0]), v = await vehicule(p, im); dit(l.vus > 20 && l.verts > 0.7 * l.vus && v.peint, `CDC-52 le nouveau trajet et son véhicule se voient (${l.verts}/${l.vus})`); await lisible(p, 'CDC-52');
    await p.click('.r-ab [data-ab=A]'); await photo(p, 'cdc52_2_trajet_de_A'); await p.click('.r-ab [data-ab=B]');
    await etape(p, 'bilan'); await p.click('[data-cle=vers-deroule]'); await p.click('[data-cle=e0-non]'); await p.waitForFunction(() => !window.__AB.B, null, { polling: 100 }); await etape(p, 'secours');
  }
  if (veut('47')) {
    await regleT(p, 0); await p.evaluate(([x, y]) => window.__J.explore.vole({ x, y, d: 1500, e: 1.2 }, 0.01), ROUTE); await avance(p, { pas: 30 }); await p.click('[data-cle=coupe-route]'); await p.mouse.click(...(await ecran(p, ...ROUTE))); await p.click('[data-cle=b-ajoute]'); await attendB(p); await etape(p, 'secours'); await avance(p, { pas: 10 });
    const D = await p.evaluate(() => window.__AB.B.routes.detours.map(d => d && { e: d.e, sansIssue: !!d.sansIssue, isoles: d.isoles, m: d.m, m0: d.m0, passe: d.traces?.some(q => q.e === d.e), n: d.traces?.length, p: d.traces?.flatMap(q => [...q.p]) })), d = D.at(-1), t = net(await p.innerText('.r-detour').catch(() => ''));
    dit(d && !d.sansIssue && !d.passe && d.n > 0 && d.m > d.m0, `CDC-47 le détour évite le tronçon : ${JSON.stringify({ ...d, p: undefined })}`); dit(/détour de/.test(t) && /isolé/.test(t), `CDC-47 « ${t} »`);
    if (d?.p) { let b = [1e9, 1e9, -1e9, -1e9]; for (let k = 0; k < d.p.length; k += 2) b = [Math.min(b[0], d.p[k]), Math.min(b[1], d.p[k + 1]), Math.max(b[2], d.p[k]), Math.max(b[3], d.p[k + 1])]; const pres = await aLHeure(p, 660, 'cdc47_1_troncon_barre'), r = await couleur(p, pres, ROUGE); await p.evaluate(b => window.__J.explore.vole({ x: (b[0] + b[2]) / 2, y: (b[1] + b[3]) / 2, d: Math.max(1500, 1.5 * Math.max(b[2] - b[0], b[3] - b[1])), e: 1.2 }, 0.01), b); const im = await aLHeure(p, 660, 'cdc47_2_detour'), bleu = await couleur(p, im, BLEU); dit(r > 60 && bleu > 60, `CDC-47 le tronçon barré en rouge (${r} points) et le détour en bleu (${bleu} points) se voient`); }
    await lisible(p, 'CDC-47');
  }
  await fin(p, 'feu');
}
if (veut('crue')) { // l'eau coupe des routes : les secours partent quand la première maison est atteinte et contournent
  const p = await page('essai&q=1&x=690700&y=6177900'); await prete(p); await avance(p); await danger(p, 'crue'); await calcule(p, 'crue'); await pret(p); await etape(p, 'secours'); await avance(p, { pas: 10 }); const q = await secours(p, 'A'), t = await panneau(p); console.log('    ', t.slice(0, 900));
  const E = await p.evaluate(() => ({ premier: window.__AB.A.local.premier, coupes: window.__AB.A.routes.traces.length })); dit(E.coupes > 0 && (q.centres?.length || q.aucun) && Math.abs(q.depart - E.premier - 480) < 2, `CDC-52 crue : ${E.coupes} tronçons coupés, appel au premier logement dans l’eau, ${q.aucun || q.centres.map(c => `${c.nom} ${(c.s / 60).toFixed(1)} min (${c.fin})`).join(', ')}`);
  if (q.centres?.length) { await cadre(p); const b = await aLHeure(p, q.centres[0].t + 60, 'cdc52_3_crue'), l = await ligneVue(p, b, q.centres[0]); dit(l.vus > 5 && l.verts > 0.7 * l.vus, `CDC-52 crue : le trajet se voit (${l.verts}/${l.vus})`); } else await photo(p, 'cdc52_3_crue'); await lisible(p, 'CDC-52 crue'); await fin(p, 'crue');
}
if (veut('repos')) { // avant tout danger
  const p = await page('essai&q=1&x=686400&y=6172500'); await prete(p); await avance(p); await etape(p, 'secours'); await p.waitForSelector('[data-detail=total]', { timeout: 120000 }).catch(() => {}); await avance(p, { pas: 10 }); const t = await panneau(p); dit(/peut arriver le premier/.test(t) && /mairie de/.test(t), `CDC-50 sans danger lancé, vers la mairie : ${t.slice(0, 160)}`); await cadre(p); await photo(p, 'cdc50_sans_danger'); await lisible(p, 'CDC-50 sans danger'); await fin(p, 'repos');
}
if (veut('telephone')) {
  const p = await feu({ width: 390, height: 844 }, { hasTouch: true, isMobile: true }); await etape(p, 'secours'); await avance(p, { pas: 10 }); await cadre(p); const q = await secours(p, 'A'); await aLHeure(p, q.depart + 300, 'cdc06_telephone'); await lisible(p, 'CDC-06 téléphone');
  const t = await p.evaluate(() => window.__AB.A.renforts?.t); await aLHeure(p, t + 60, 'cdc54_telephone'); dit(await p.evaluate(() => !document.querySelector('.r-avis').hidden), 'CDC-54 téléphone : le message est là'); await lisible(p, 'CDC-54 téléphone'); await fin(p, 'téléphone');
}
await ferme();
