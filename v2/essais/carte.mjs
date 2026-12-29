// Fluidité sur une vraie carte graphique : node carte.mjs <url> <options> <parties...>
//   parties : temoin (page vide, puis page qui efface une image : ce que coûte le navigateur sans le jeu), ou nom:x:y:cap[:actions] ; actions séparées par des virgules :
//     arret (défaut) ; tortue | lievre | fusee = pilote automatique à cette allure ; vers=X_Y = destination ; avion ; bas=N = vol tout droit à N m du sol, 70 m/s (v=N pour changer) ;
//     roule=N = la voiture suit la route à N km/h (pilote en Tortue, vitesse imposée) ; dN = durée en s (défaut 20)
//   options : q=N ; tactile ; ecL_H ; coupe = profil du processeur : fonctions les plus chères, et ce que faisait le jeu pendant chaque image longue (assembler avec LISIBLE=1) ;
//     gl = compte les envois à la carte (octets, textures, géométries) ; neuf = dossier de profil neuf (cache de shaders vide) ; vrai = sans le mode essai ; seuil=N : image longue à partir de N ms ;
//     trace = travail de chaque fil du navigateur (jeu, assemblage, carte) ; compare=js;js : rejoue la mesure après chaque expression (couper un effet pour connaître son prix)
//     sortie=fichier.json : tous les nombres, pour comparer avant et après
// À lancer avec PLAYWRIGHT=<playwright qui utilise la carte> ; LIBRE=1 : images non limitées. Une seule mesure à la fois sur la machine : flock /tmp/mesure.lock node carte.mjs ...
import { createRequire } from 'node:module';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT || 'playwright');

const [url, ...A] = process.argv.slice(2),
  val = (cle, sinon) => A.find(a => a.startsWith(cle + '='))?.slice(cle.length + 1) ?? sinon,
  parties = A.filter(a => a === 'temoin' || /^[\w-]+:\d+/.test(a)),
  q = val('q', ''),
  tactile = A.includes('tactile'),
  coupe = A.includes('coupe'),
  ec = (A.find(a => /^ec\d/.test(a)) || 'ec1280_720').slice(2).split('_').map(Number),
  seuil = +val('seuil', '25'),
  compare = val('compare', '').split(';').filter(Boolean);

/** Dans la page, avant le jeu : durée de chaque image, temps du programme, temps de la carte, envois. */
function espion({ gl }) {
  const P = (window.__c = { actif: false, L: [], gpu: [], envois: { octets: 0, tex: 0, geo: 0, prog: 0, mip: 0 }, avant: 0, perte: 0 }),
    raf = window.requestAnimationFrame.bind(window),
    proto = WebGL2RenderingContext.prototype;
  window.__repere = ms => { const t = performance.now(); while (performance.now() - t < ms); return t; };
  const lis = proto.getQueryParameter;
  proto.getQueryParameter = function (r, n) { const v = lis.call(this, r, n); if (n === 0x8866 && P.actif && v > 0) P.gpu.push(v / 1e6); return v; };
  if (gl) {
    const E = P.envois, garde = (n, f) => { const o = proto[n]; proto[n] = function (...a) { f(a); return o.apply(this, a); }; };
    garde('bufferData', a => { E.geo++; E.octets += typeof a[1] === 'number' ? 0 : a[1]?.byteLength || 0; });
    garde('bufferSubData', a => { E.geo++; const v = a[2]; E.octets += a[4] ? a[4] * v.BYTES_PER_ELEMENT : v?.byteLength || 0; });
    for (const n of ['texImage2D', 'texSubImage2D', 'texImage3D', 'texSubImage3D']) garde(n, a => { E.tex++; const s = a.at(-1); E.octets += s?.byteLength || (s?.width ? s.width * s.height * 4 : 0); });
    garde('generateMipmap', () => E.mip++);
    garde('linkProgram', () => E.prog++);
  }
  window.requestAnimationFrame = f => raf(t => {
    const a = performance.now(), e0 = { ...P.envois };
    const avant0 = P.L.at(-1) || [], js0 = avant0[2] || 0; // une image longue s'explique par ce que faisait la précédente
    P.avance?.();
    f(t);
    const b = performance.now(), J = window.__J;
    if (P.actif) P.L.push([a, a - P.avant, b - a, J?.mesure?.appels || 0, J?.mesure?.triangles || 0, P.envois.octets - e0.octets, P.envois.geo - e0.geo, P.envois.tex - e0.tex, P.envois.prog - e0.prog, P.envois.mip - e0.mip, js0, [...avant0.slice(0, 10), 0, avant0[12]], P.blocs]);
    P.blocs = '';
    P.avant = a;
  });
  const guette = setInterval(() => { const J = window.__J; if (!J?.monde) return; clearInterval(guette); P.blocs = ''; J.bus.ecoute('bloc', b => (P.blocs = (P.blocs || '') + b.groupe.name + ' ')); }, 20);
  addEventListener('webglcontextlost', () => P.perte++, true);
}

/** Machine partagée : temps de processeur de tout le monde, le nôtre par sorte de processus, et temps où la machine nous a mis en pause (quota). En ms. */
const attends = ms => new Promise(f => setTimeout(f, ms));
let racineCdp = null;
async function compteurs() {
  let c = '';
  try { c = readFileSync('/sys/fs/cgroup/cpu.stat', 'utf8'); } catch { /* pas de quota ici */ }
  const lit = n => +(c.match(new RegExp(n + ' (\\d+)'))?.[1] || 0) / 1000, o = { t: performance.now(), tous: lit('usage_usec'), pause: lit('throttled_usec'), pauses: lit('nr_throttled') * 1000, GPU: 0, renderer: 0, nous: 0 };
  for (const p of (await racineCdp?.send('SystemInfo.getProcessInfo').catch(() => null))?.processInfo || []) { o.nous += p.cpuTime * 1000; if (p.type in o) o[p.type] += p.cpuTime * 1000; }
  return o;
}
/** Instants (horloge de ce programme) où la machine a mis nos programmes en pause parce que tous ensemble dépassent le quota : ces images-là ne disent rien du jeu. */
function guettePauses() {
  const P = []; let n = null;
  const i = setInterval(() => { let c = ''; try { c = readFileSync('/sys/fs/cgroup/cpu.stat', 'utf8'); } catch { return; } const v = +(c.match(/nr_throttled (\d+)/)?.[1] || 0); if (n !== null && v !== n) P.push(performance.now()); n = v; }, 10);
  return () => { clearInterval(i); return P; };
}
/** Attend que les autres laissent la machine à peu près tranquille. */
async function calme(patience = 30000) {
  for (const t0 = performance.now(); performance.now() - t0 < patience; ) {
    const a = await compteurs(); await attends(1500); const b = await compteurs(), autres = (b.tous - a.tous - (b.nous - a.nous)) / (b.t - a.t);
    if (autres < 1.2 && b.pauses === a.pauses) return;
  }
  console.log('   la machine n’est jamais calme : nombres à prendre avec prudence');
}

const args = ['--autoplay-policy=no-user-gesture-required', '--enable-precise-memory-info'];
const r1 = v => Math.round(v * 10) / 10,
  part = (v, k) => (v.length ? v[Math.min(v.length - 1, Math.floor(v.length * k))] : 0),
  tri = v => [...v].sort((a, b) => a - b);

function bilan(nom, m) {
  const D = tri(m.L.map(l => l[1])), S = tri(m.L.map(l => l[2])), G = tri(m.gpu), duree = m.L.reduce((s, l) => s + l[1], 0) / 1000;
  const o = {
    nom, images: D.length, ips: r1(D.length / duree), 'image médiane': r1(part(D, 0.5)), 'image 99 %': r1(part(D, 0.99)), 'image max': r1(D.at(-1) || 0), longues: D.filter(d => d > 30).length,
    'js premier quart': r1(part(S, 0.25)), 'js médian': r1(part(S, 0.5)), 'js 95 %': r1(part(S, 0.95)), 'js 99 %': r1(part(S, 0.99)), 'js max': r1(S.at(-1) || 0), 'carte médiane': r1(part(G, 0.5)), 'carte 95 %': r1(part(G, 0.95)),
    appels: part(tri(m.L.map(l => l[3])), 0.5), 'appels max': Math.max(0, ...m.L.map(l => l[3])), triangles: part(tri(m.L.map(l => l[4])), 0.5), 'triangles max': Math.max(0, ...m.L.map(l => l[4])), ...m.plus,
  };
  console.log(`${nom.padEnd(18)} ${String(o.ips).padStart(6)} im/s | image ${o['image médiane']} / 99 % ${o['image 99 %']} / max ${o['image max']} ms, ${o.longues} de plus de 30 ms | js ${o['js médian']} (quart ${o['js premier quart']}) / 95 % ${o['js 95 %']} / 99 % ${o['js 99 %']} / max ${o['js max']} ms | carte ${o['carte médiane']} / 95 % ${o['carte 95 %']} ms | appels ${o.appels} (max ${o['appels max']}) | triangles ${(o.triangles / 1e6).toFixed(2)} M (max ${(o['triangles max'] / 1e6).toFixed(2)})`);
  if (m.plus) console.log('   ' + JSON.stringify(m.plus));
  return o;
}

/** Profil du processeur : temps propre et temps complet par fonction, puis contenu des images longues. */
function lisProfil(prof, repere, L) {
  const N = new Map(prof.nodes.map(n => [n.id, n])), parent = new Map(), nom = n => { const f = n.callFrame; return (f.functionName || 'anonyme') + (f.url ? ':' + (f.lineNumber + 1) : ''); };
  for (const n of prof.nodes) for (const c of n.children || []) parent.set(c, n.id);
  const chemin = new Map(), pile = id => { let p = chemin.get(id); if (!p) { p = []; for (let k = id; k !== undefined; k = parent.get(k)) p.push(nom(N.get(k))); chemin.set(id, p); } return p; };
  let t = prof.startTime; const E = prof.samples.map((id, i) => [(t += prof.timeDeltas[i]), id, prof.timeDeltas[i]]);
  const r = E.find(e => pile(e[1])[0].startsWith('window.__repere') || pile(e[1])[0].startsWith('__repere')), dec = r ? r[0] / 1000 - repere : null;
  const propre = new Map(), complet = new Map(), plus = (M, k, v) => M.set(k, (M.get(k) || 0) + v), n = L.length || 1;
  const deb = dec === null ? 0 : (L[0]?.[0] || 0) + dec, fin = dec === null ? Infinity : (L.at(-1)?.[0] || 0) + dec;
  for (const [tt, id, d] of E) { if (tt / 1000 < deb || tt / 1000 > fin) continue; const p = pile(id); plus(propre, p[0], d / 1000); for (const f of new Set(p)) plus(complet, f, d / 1000); }
  const top = (M, k) => [...M].filter(([f]) => !/^\(idle|^\(root/.test(f)).sort((a, b) => b[1] - a[1]).slice(0, k).map(([f, v]) => `${f} ${(v / n).toFixed(2)}`).join(' | ');
  console.log('   ms par image, temps propre : ' + top(propre, 45));
  console.log('   ms par image, temps complet : ' + top(complet, 70));
  if (dec === null) return;
  for (const l of [...L].sort((a, b) => b[1] - a[1]).slice(0, 10)) {
    const a = l[0] + dec, M = new Map(), T = new Map();
    for (const [tt, id, d] of E) { const x = tt / 1000; if (x > a - l[1] && x <= a) { const p = pile(id); plus(T, p[0], d / 1000); for (const f of new Set(p)) plus(M, f, d / 1000); } }
    const dit = (M, k, min) => [...M].filter(([f, v]) => v > min && !/^\(root/.test(f)).sort((a, b) => b[1] - a[1]).slice(0, k).map(([f, v]) => `${f} ${v.toFixed(1)}`).join(' > ');
    console.log(`   image de ${l[1].toFixed(0)} ms (jeu ${l[10].toFixed(1)}, envois ${(l[11][5] / 1e6).toFixed(1)} Mo ${l[11][6]} géo ${l[11][7]} tex ${l[11][8]} prog ${l[11][9]} mip, blocs ${l[11][11] || '-'}) : [${dit(M, 16, 1)}] propre [${dit(T, 8, 0.8)}]`);
  }
}

/** Trace du navigateur pendant ms : travail de chaque fil (programme, assemblage, carte), en ms par image. Dit si le retard vient du jeu, du pilote de la carte ou du navigateur. */
async function traceFils(ms, nbImages) {
  const E = [], recu = e => E.push(...e.value);
  racineCdp.on('Tracing.dataCollected', recu);
  await racineCdp.send('Tracing.start', { transferMode: 'ReportEvents', traceConfig: { recordMode: 'recordUntilFull', includedCategories: val('categories', 'toplevel,gpu,viz,cc,blink,v8,devtools.timeline,disabled-by-default-v8.gc,disabled-by-default-gpu.service,disabled-by-default-devtools.timeline').split(',') } });
  const n0 = await nbImages(); await attends(ms); const n = (await nbImages()) - n0;
  const fini = new Promise(f => racineCdp.once('Tracing.tracingComplete', f)); await racineCdp.send('Tracing.end'); await fini; racineCdp.off('Tracing.dataCollected', recu);
  const noms = new Map(), fils = new Map();
  for (const e of E) { const k = e.pid + '/' + e.tid; if (e.name === 'thread_name') noms.set(k, e.args.name); if (e.ph === 'X' && e.dur > 0) { if (!fils.has(k)) fils.set(k, []); fils.get(k).push(e); } }
  const R = [];
  for (const [k, L] of fils) {
    L.sort((a, b) => a.ts - b.ts || b.dur - a.dur); const propre = new Map(), pile = []; let total = 0;
    for (const e of L) { while (pile.length && pile.at(-1).ts + pile.at(-1).dur <= e.ts) pile.pop(); const t = (e.tdur ?? e.dur) / 1000, p = pile.at(-1); if (p) propre.set(p.name, propre.get(p.name) - t); else total += t; propre.set(e.name, (propre.get(e.name) || 0) + t); pile.push(e); }
    R.push([total, `${noms.get(k) || k} ${(total / n).toFixed(2)} : ` + [...propre].sort((a, b) => b[1] - a[1]).slice(0, 14).map(([f, v]) => `${f} ${(v / n).toFixed(2)}`).join(' | ')]);
  }
  // images longues : ce que faisaient le fil du jeu et celui de la carte entre deux images
  const pid = E.find(e => e.name === 'FireAnimationFrame')?.pid, T = E.filter(e => e.name === 'FireAnimationFrame').map(e => e.ts).sort((a, b) => a - b), cles = [...fils.keys()].filter(k => /CrRendererMain|CrGpuMain|Compositor$|VizComp/.test(noms.get(k)) && (k.startsWith(pid + '/') || !/Renderer|^Compositor/.test(noms.get(k))));
  const trous = T.slice(1).map((t, i) => [T[i], t]).filter(([a, b]) => b - a > seuil * 1000).sort((a, b) => b[1] - b[0] - (a[1] - a[0])).slice(0, 8);
  for (const [a, b] of trous) {
    console.log(`     trou de ${((b - a) / 1000).toFixed(0)} ms`);
    for (const k of cles) {
      const propre = new Map(), pile = [];
      for (const e of fils.get(k)) { if (e.ts > b || e.ts + e.dur < a) continue; const d = (Math.min(b, e.ts + e.dur) - Math.max(a, e.ts)) / 1000; while (pile.length && pile.at(-1).ts + pile.at(-1).dur <= e.ts) pile.pop(); if (pile.length) propre.set(pile.at(-1).name, propre.get(pile.at(-1).name) - d); propre.set(e.name, (propre.get(e.name) || 0) + d); pile.push(e); }
      const l = [...propre].filter(x => x[1] > 0.7).sort((x, y) => y[1] - x[1]).slice(0, 8).map(([f, v]) => `${f} ${v.toFixed(1)}`).join(' | '); if (l) console.log(`       ${noms.get(k)} : ${l}`);
    }
  }
  console.log(`   trace, ${n} images, ms de processeur par image et par fil :`); for (const [t, l] of R.sort((a, b) => b[0] - a[0]).slice(0, 8)) if (t / n > 0.05) console.log('     ' + l);
}

async function partie(ctx, texte) {
  const [nom, x, y, cap, act = ''] = texte.split(':'), O = act.split(','), va = (c, s) => O.find(a => a.startsWith(c + '='))?.slice(c.length + 1) ?? s, duree = +(O.find(a => /^d\d+$/.test(a)) || 'd20').slice(1);
  const p = await ctx.newPage(), err = [], t0 = Date.now();
  p.on('pageerror', e => err.push(e.message));
  p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') err.push(m.text().slice(0, 300)); });
  await p.addInitScript(espion, { gl: A.includes('gl') });
  await p.goto(`${url}jeu/?x=${x}&y=${y}&cap=${cap || 0}${A.includes('vrai') ? '' : '&essai=1'}${q ? '&q=' + q : ''}`, { waitUntil: 'load', timeout: 120000 });
  await p.waitForFunction(() => window.__pret || window.__erreur, null, { timeout: 120000 });
  const depart = (Date.now() - t0) / 1000;
  await p.waitForFunction(() => window.__J.monde.enAttente() === 0, null, { timeout: 60000 }).catch(() => {});
  await p.waitForTimeout(1500);
  const allure = O.find(a => /^(tortue|lievre|fusee)$/.test(a)), roule = +va('roule', 0), bas = +va('bas', 0);
  await p.evaluate(([avion, h, v]) => {
    const J = window.__J, S = J.joueur;
    if (!avion && !h) return;
    J.changeMode('avion');
    if (!h) return;
    // vol droit et bas : le joueur avance de lui-même (espion), la hauteur du sol est suivie en douceur
    const sol = (x, y) => Math.max(J.monde.solEn(x, y) || 0, J.lointain?.solEn?.(x, y) || 0, 0), dx = Math.cos(S.cap), dy = Math.sin(S.cap);
    S.z = sol(S.x, S.y) + h; S.hauteurSol = h; S.v = v;
    let t0 = performance.now();
    window.__c.avance = () => { const t = performance.now(), dt = Math.min(0.1, (t - t0) / 1000); t0 = t; if (J.auto.actif) return; S.x += dx * v * dt; S.y += dy * v * dt; const z = Math.max(sol(S.x, S.y), sol(S.x + dx * 300, S.y + dy * 300)) + h; S.z += (z - S.z) * Math.min(1, dt * 1.5); S.v = v; S.cap = Math.atan2(dy, dx); S.hauteurSol = S.z - sol(S.x, S.y); };
  }, [O.includes('avion'), bas, +va('v', 70)]);
  if (allure || roule) {
    await p.waitForFunction(() => window.__J.reseau?.pret, null, { timeout: 60000 }).catch(() => {});
    const vers = va('vers', '').split('_').map(Number);
    const ok = await p.evaluate(async ([a, v]) => !!(await window.__J.auto.lance({ allure: a, ...(v.length > 1 && { destination: { nom: 'essai', x: v[0], y: v[1] } }) })), [allure || 'lievre', vers]);
    if (!ok) console.log('   le pilote refuse de partir');
    await p.waitForTimeout(4000); // le temps de prendre de la vitesse
  } else if (bas || O.includes('avion')) await p.waitForTimeout(2500);
  await calme();
  const cdp = coupe ? await ctx.newCDPSession(p) : null;
  if (cdp) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 250 }); await cdp.send('Profiler.start'); }
  const repere = await p.evaluate(coupe => { const t = coupe ? window.__repere(6) : 0; return new Promise(f => setTimeout(() => { const P = window.__c; P.L.length = P.gpu.length = 0; P.avant = performance.now(); P.V = []; P.sv = setInterval(() => P.V.push(window.__J.joueur.v * 3.6), 250); P.actif = true; f(t); }, 50)); }, coupe);
  const h0 = performance.now(), hp = await p.evaluate(() => performance.now()), decalage = hp - (h0 + performance.now()) / 2, finPauses = guettePauses(), c0 = await compteurs();
  await p.waitForTimeout(duree * 1000);
  const c1 = await compteurs(), m = await p.evaluate(() => { const P = window.__c, J = window.__J; P.actif = false; clearInterval(P.sv); const V = P.V.sort((a, b) => a - b), R = J.renderer.info;
    return { L: P.L.slice(1), gpu: P.gpu, plus: { perte: P.perte, kmh: Math.round(V[V.length >> 1]), pointe: Math.round(V.at(-1)), niveau: J.qualite.niveau, finesse: J.mesure.echelle, geometries: R.memory.geometries, textures: R.memory.textures, shaders: R.programs.length, 'mémoire js': Math.round(performance.memory.usedJSHeapSize / 1e6), 'blocs en attente': J.monde.enAttente(), etapes: J.etapes.map(e => e.join(' ')).join(', ') } }; });
  const toutes = m.L.length, pauses = finPauses().map(t => t + decalage); // une pause est vue après coup : la période de 100 ms d'avant est écartée
  m.L = m.L.filter(l => !pauses.some(t => l[0] > t - 110 && l[0] - l[1] < t + 15));
  if (toutes - m.L.length) m.plus['images écartées (machine en pause)'] = toutes - m.L.length;
  const parImage = k => Math.round(((c1[k] - c0[k]) / toutes) * 100) / 100;
  Object.assign(m.plus, { démarrage: r1(depart), 'processeur du jeu par image': parImage('renderer'), 'processeur de la carte par image': parImage('GPU'), 'cœurs pris par les autres': r1((c1.tous - c0.tous - (c1.nous - c0.nous)) / (c1.t - c0.t)), 'pauses imposées': c1.pauses - c0.pauses });
  const o = bilan(nom, m);
  if (cdp) lisProfil((await cdp.send('Profiler.stop')).profile, repere, m.L);
  else for (const l of m.L.filter(l => l[1] > seuil).sort((a, b) => b[1] - a[1]).slice(0, 10)) console.log(`   image de ${l[1].toFixed(0)} ms, jeu ${l[10].toFixed(1)} ms, envois ${(l[11][5] / 1e6).toFixed(1)} Mo, ${l[11][6]} géo, ${l[11][7]} tex, ${l[11][8]} prog, ${l[11][11] || '-'}, à ${((l[0] - m.L[0][0]) / 1000).toFixed(1)} s`);
  for (const js of compare) {
    await p.evaluate(js); await attends(1500);
    const k0 = await compteurs(), d = await p.evaluate(() => new Promise(f => { const P = window.__c; P.L.length = P.gpu.length = 0; P.actif = true; setTimeout(() => { P.actif = false; f({ L: P.L.slice(1), gpu: P.gpu }); }, 4000); })), k1 = await compteurs(), n = d.L.length;
    console.log(`   après « ${js.slice(0, 90)} » : image ${r1(part(tri(d.L.map(l => l[1])), 0.5))} ms, js ${r1(part(tri(d.L.map(l => l[2])), 0.5))}, carte ${r1(part(tri(d.gpu), 0.5))}, processeur de la carte ${r1((k1.GPU - k0.GPU) / n)}, du jeu ${r1((k1.renderer - k0.renderer) / n)}, appels ${part(tri(d.L.map(l => l[3])), 0.5)}, triangles ${(part(tri(d.L.map(l => l[4])), 0.5) / 1e6).toFixed(2)} M`);
  }
  if (A.includes('trace')) await traceFils(+val('tracems', 3000), () => p.evaluate(() => window.__J.images));
  if (err.length) console.log('   alertes :', JSON.stringify([...new Set(err)].slice(0, 8)));
  if (val('image')) await p.screenshot({ path: `${val('image')}_${nom}.png`, timeout: 60000 }).catch(() => {});
  await p.close();
  return o;
}

async function temoin(ctx) {
  const L = [];
  await calme();
  for (const [nom, dessin] of [['page vide', false], ['page qui efface', true]]) {
    const p = await ctx.newPage();
    await p.setContent('<body style="margin:0"><canvas id="c" style="width:100vw;height:100vh;display:block"></canvas>');
    const c0 = await compteurs(), m = await p.evaluate(dessin => new Promise(f => {
      const c = document.getElementById('c'), g = dessin && c.getContext('webgl2'), T = []; if (g) { c.width = innerWidth; c.height = innerHeight; }
      let avant = performance.now(); const deb = avant;
      const im = () => { const a = performance.now(); if (g) { g.clearColor(Math.random(), 0.5, 0.5, 1); g.clear(g.COLOR_BUFFER_BIT); } T.push([a, a - avant, performance.now() - a, 0, 0]); avant = a; if (a - deb < 5000) requestAnimationFrame(im); else f({ L: T.slice(5), gpu: [] }); };
      requestAnimationFrame(im);
    }), dessin);
    const c1 = await compteurs();
    m.plus = { 'processeur du navigateur par image': r1((c1.renderer - c0.renderer) / m.L.length), 'processeur de la carte par image': r1((c1.GPU - c0.GPU) / m.L.length) };
    L.push(bilan(nom, m));
    await p.close();
  }
  return L;
}

const R = [];
let nav = null, dossier = null;
const options = { viewport: { width: ec[0], height: ec[1] }, hasTouch: tactile, isMobile: tactile };
/** Un navigateur neuf par partie : 120 s après son ouverture, Chromium se fige 0,2 à 0,35 s à lui seul (vu sur une page vide), et ce trou tombait dans la dernière partie. */
async function ouvre() {
  if (A.includes('neuf')) {
    dossier ||= mkdtempSync(join(tmpdir(), 'profil-'));
    nav = await chromium.launchPersistentContext(dossier, { args, ...options });
  } else nav = await chromium.launch({ args });
  racineCdp = await Promise.resolve((nav.newBrowserCDPSession ? nav : nav.browser())?.newBrowserCDPSession()).catch(() => null);
}
for (const t of parties) {
  await ouvre();
  const ctx = dossier ? nav : await nav.newContext(options);
  try {
    if (t === 'temoin') R.push(...(await temoin(ctx)));
    else R.push(await partie(ctx, t));
  } catch (e) {
    console.log(t, 'ECHEC', e.message.split('\n')[0]);
  }
  await nav.close();
}
if (dossier) rmSync(dossier, { recursive: true, force: true });
if (val('sortie')) writeFileSync(val('sortie'), JSON.stringify(R, null, 1));
