// Mesures de fluidité : node perf.mjs <url> [secondes] [x:y:cap] [options]
//   q=N     niveau de qualité ; avion ; tactile ; ecL_H taille d'écran (ec1180_820) ; glisse=N : le joueur avance tout droit à N m/s, à travers tout
//   auto=A  pilote automatique, allure A (tortue, lievre, fusee) ; vers=X_Y : destination en Lambert-93
//   reseau=N  réseau limité à N Mbit/s, 40 ms d'attente : dit si les blocs du trajet arrivent à temps
//   cpu     les appels de dessin ne font rien : mesure le temps du processeur (jeu, chargement des blocs), seul chiffre utile sans carte graphique (réglages automatiques actifs)
//   vrai    départ comme chez un joueur (sans le mode essai) : niveau et finesse choisis par le jeu lui-même
//   lent    fait croire au jeu que chaque image dure 50 ms : la résolution puis les distances doivent baisser
//   couches répartition de l'image la plus lourde par couche et par passe (toujours affichée ; « couches=N » : N lignes au lieu de 14)
//   rendu=N coût de dessin d'une image fixe : la même vue dessinée N fois, attendue jusqu'au bout. Sans carte graphique c'est le processeur qui peint chaque pixel :
//           le chiffre ne vaut qu'en comparaison (avant et après, même machine), mais il compte aussi ce que coûtent les shaders, que les triangles ne disent pas
//           Avec une vraie carte graphique (essai.yml, machine = macos-15), prendre un grand écran (ec2360_1640) et retrancher « rien » : c'est le prix de la lecture du résultat
//   coupe   profil du processeur, démarrage puis jeu : les fonctions les plus longues (noms lisibles si le jeu est assemblé avec LISIBLE=1)
// Lire la répartition : « direct » = scène proche, « ombre » = même objet redessiné dans les cartes d'ombre, « loin » = relief et ciel de l'arrière-plan.
// Le total est celui de J.mesure. Un objet qui coûte autant en ombre qu'en direct doit être allégé dans ombres.js ou marqué castShadow = false ; un objet dont le nombre
// d'appels approche son nombre de triangles / 1000 doit être fusionné. Les triangles comptés sont ceux envoyés à la carte graphique, même hors de l'écran.
// Rend : temps de chargement et de construction par bloc, triangles et appels de dessin, mémoire, image la plus longue, images par seconde.
// Sans carte graphique (serveur, GitHub Actions) les images par seconde du mode normal ne valent RIEN pour un vrai appareil.
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT || '/home/alex/projets/customs-toolbox-transport/node_modules/playwright');

const [adresse, ...A] = process.argv.slice(2);
const option = (re, defaut) => (A.find(a => re.test(a)) || defaut).replace(/^(q|glisse|auto|vers|reseau)=|^ec/, '');
const lieu = option(/^\d+:\d+/, '686576:6172664:0.6').split(':'), duree = +option(/^\d+$/, '60'), q = option(/^q=\d/, '');
const ec = option(/^ec\d/, 'ec1280_720').split('_').map(Number), glisse = +option(/^glisse=\d/, '0'), tactile = A.includes('tactile');
const allure = option(/^auto=/, ''), vers = option(/^vers=/, '').split('_').map(Number), debit = +option(/^reseau=\d/, '0'), reseau = { octets: 0, annules: 0 };
const url = debit ? await ralentit(adresse, debit) : adresse;

/** Sert le jeu à travers un tuyau étroit, partagé entre tous les téléchargements. Un téléchargement annulé par le jeu cesse aussitôt de prendre de la place. */
async function ralentit(amont, mbits) {
  let libre = 0;
  const attends = ms => new Promise(f => setTimeout(f, ms)), parMs = (mbits * 1e6) / 8000;
  const s = createServer(async (q, r) => {
    const rep = await fetch(new URL(q.url.slice(1), amont)), b = Buffer.from(await rep.arrayBuffer());
    await attends(40);
    r.writeHead(rep.status, { 'content-type': rep.headers.get('content-type') || 'application/octet-stream', 'content-length': b.length });
    let coupe = false;
    r.on('close', () => (coupe = !r.writableFinished));
    for (let i = 0; i < b.length && !coupe; i += 16384) {
      const m = b.subarray(i, i + 16384);
      libre = Math.max(libre, performance.now()) + m.length / parMs;
      await attends(libre - performance.now());
      if (!coupe) r.write(m);
      reseau.octets += m.length;
    }
    if (coupe) reseau.annules++;
    r.end();
  });
  await new Promise(f => s.listen(0, '127.0.0.1', f));
  s.unref();
  return `http://127.0.0.1:${s.address().port}/`;
}

/** Installé dans la page avant le jeu : chronomètre les images, les blocs et le temps passé dans chaque image. */
function espion({ cpu, glisse }) {
  const P = (window.__perf = { images: [], js: [], blocs: {}, pic: { triangles: 0, appels: 0 }, trop: 0, shaders: [], fautifs: [], longues: [], rafales: [], debut: 0, trajet: { ou: '', entrees: [], sans: 0, attend: 0, v: [], prets: new Map() } }), raf = window.requestAnimationFrame.bind(window);
  if (cpu) {
    for (const n of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) WebGL2RenderingContext.prototype[n] = () => {};
    const ext = WebGL2RenderingContext.prototype.getExtension;
    WebGL2RenderingContext.prototype.getExtension = function (n) {
      const e = ext.call(this, n);
      return n === 'WEBGL_multi_draw' && e ? { multiDrawArraysWEBGL() {}, multiDrawElementsWEBGL() {} } : e;
    };
  }
  // compte chaque appel de dessin sous le nom de l'objet (ou de son groupe) et la passe
  const DOMAINES = [
    [/^(murs|toits|details)/, 'Bâtiments'], [/^(chaussee|marquage|trottoir|ouvrage|rail|petit)/, 'Routes'], [/^(relief|arbres|eau|cultures|végétation)/, 'Nature'],
    [/^(mobilier|objets|garées|fils|enseigne|vitrine|lumi|monument)/, 'Panneaux et décor'], [/^(lointain|ciel|nuages|boites|bati)/, 'Lointain'],
  ];
  const nomDe = o => {
    let n = o.name || '', p = o;
    while (p && !/^(bloc |léger )/.test(p.name) && p.parent && !(n && DOMAINES.some(d => d[0].test(n)))) { p = p.parent; if (p.name && p.name !== 'monde' && !/^(bloc |léger )/.test(p.name)) n = p.name + (o.name && o.name !== p.name ? '/' + o.name : ''); }
    let leger = false;
    for (p = o; p; p = p.parent) if (/^léger /.test(p.name)) leger = true;
    return (leger ? 'léger ' : '') + (n || 'sans nom ' + (o.material?.type || ''));
  };
  P.espionne = J => {
    const r = J.renderer, dessine = r.renderBufferDirect, I = r.info.render;
    P.couches = new Map();
    r.renderBufferDirect = function (cam, scene, geo, mat, o, groupe) {
      const t0 = I.triangles, a0 = I.calls, np = r.info.programs.length;
      dessine.call(r, cam, scene, geo, mat, o, groupe);
      if (r.info.programs.length > np) P.fautifs.push(`${nomDe(o)}${scene === null ? ' (ombre)' : ''}`);
      const n = nomDe(o), passe = scene === null ? 'ombre' : scene === J.sceneLoin ? 'loin' : 'direct', c = P.couches.get(n) || { direct: 0, ombre: 0, loin: 0, appels: 0, appelsOmbre: 0 };
      c[passe] += I.triangles - t0;
      c[passe === 'ombre' ? 'appelsOmbre' : 'appels'] += I.calls - a0;
      P.couches.set(n, c);
    };
  };
  P.domaine = n => (DOMAINES.find(d => d[0].test(n.replace(/^léger /, ''))) || [0, 'Véhicules, trafic et divers'])[1];
  let avant = 0;
  const avance = dt => {
    const S = window.__J.joueur;
    S.x += Math.cos(S.cap) * glisse * dt;
    S.y += Math.sin(S.cap) * glisse * dt;
    S.v = glisse;
  };
  // Shaders nés en pleine partie : chacun peut figer l'image. On note lesquels, la durée de l'image, et en quoi ils diffèrent du plus proche déjà connu.
  const parties = new WeakSet(), connus = new Map(), vu = { g: 0, t: 0, p: 0, blocs: [] }, signe = n => (n > 0 ? '+' : '') + n;
  function nouveautes(ms) {
    const L = window.__J?.renderer.info.programs || [], neufs = L.filter(q => !connus.has(q.cacheKey)), premier = !connus.size;
    for (const q of neufs) {
      if (!premier) {
        const k = q.cacheKey.split(',');
        let mieux = null;
        for (const [c, n] of connus) {
          if (n !== q.name) continue;
          const d = c.split(',').map((v, i) => (v === k[i] ? '' : `${i}:${v.slice(0, 40)}>${(k[i] || '').slice(0, 40)}`)).filter(Boolean);
          if (!mieux || d.length < mieux.length) mieux = d;
        }
        P.shaders.push(`${q.name || k[0].slice(0, 30)} (image de ${ms.toFixed(0)} ms ; ${mieux ? mieux.slice(0, 4).join(' ') : 'nom nouveau'})`);
      }
      connus.set(q.cacheKey, q.name);
    }
  }
  /** Conduite rapide : le bloc où l'on entre était-il prêt, et depuis combien de temps ? */
  function suitTrajet(ms) {
    const J = window.__J, S = J.joueur, T = P.trajet, c = J.monde.cle(S.x, S.y), t = performance.now();
    if (!J.monde.existe(c)) return;
    for (const b of J.monde.blocs.values()) if (b.pret && !T.prets.has(b)) T.prets.set(b, t);
    const b = J.monde.blocs.get(c), la = !!b?.pret;
    if (!la) T.sans += ms;
    if (J.auto.attente === 'chargement') T.attend += ms;
    T.v.push(Math.abs(S.v) * 3.6);
    if (c !== T.ou) { if (T.ou) T.entrees.push([c, la ? (t - T.prets.get(b)) / 1000 : -1, b?.pres || '']); T.ou = c; }
  }
  window.requestAnimationFrame = f => raf(t => {
    const a = performance.now();
    if (P.actif && glisse) avance(Math.min(0.1, (a - avant) / 1000));
    P.couches?.clear();
    f(t);
    const b = performance.now();
    if (P.actif) {
      P.images.push(a - avant);
      P.js.push(b - a);
      suitTrajet(a - avant);
      const m = window.__J?.mesure;
      if (m && P.couches && m.triangles > P.pic.triangles) P.pire = [...P.couches].map(([n, c]) => [n, { ...c }]);
      if (m) P.pic = { triangles: Math.max(P.pic.triangles, m.triangles), appels: Math.max(P.pic.appels, m.appels) };
      if (m && m.triangles > (window.__J.qualite.tactile ? 1.2e6 : 2.4e6)) P.trop++;
      nouveautes(b - a);
      if (b - a > 50) {
        const i = window.__J.renderer.info;
        P.longues.push(`${(b - a).toFixed(0)} ms (t=${((b - P.debut) / 1000).toFixed(1)} s, géométries ${signe(i.memory.geometries - vu.g)}, textures ${signe(i.memory.textures - vu.t)}, shaders ${signe(i.programs.length - vu.p)}${vu.blocs.length ? ', arrivée ' + vu.blocs.join(' ') : ''})`);
      }
      // d'où viennent les géométries envoyées d'un coup : on relève souvent celles qui sont déjà parties, et on nomme les nouvelles quand il y en a beaucoup
      const rafale = window.__J.renderer.info.memory.geometries - vu.g > 40;
      if (rafale || P.images.length % 40 === 1) {
        const noms = {};
        for (const s of [window.__J.scene, window.__J.sceneLoin]) s.traverse(o => {
          const g = o.geometry;
          if (!g?._listeners?.dispose || parties.has(g)) return;
          parties.add(g);
          const n = (o.name || o.parent?.name || o.type) + ' < ' + (o.parent?.name || o.parent?.type);
          noms[n] = (noms[n] || 0) + 1;
        });
        if (rafale) P.rafales.push(`t=${((b - P.debut) / 1000).toFixed(1)} s : ` + Object.entries(noms).sort((x, y) => y[1] - x[1]).slice(0, 12).map(([n, k]) => `${n} x${k}`).join(', '));
      }
      vu.blocs.length = 0;
      ({ geometries: vu.g, textures: vu.t } = window.__J.renderer.info.memory);
      vu.p = window.__J.renderer.info.programs.length;
    }
    avant = a;
  });
  const guette = setInterval(() => {
    const J = window.__J;
    if (!J?.monde) return;
    clearInterval(guette);
    J.bus.ecoute('bloc', b => { vu.blocs.push(b.groupe.name); P.blocs[b.url.split('/').slice(-2)[0] + (b.leger ? '/l.bin' : '/d.bin')] = Date.now(); });
  }, 20);
}

/** Répartition de l'image la plus lourde : par domaine, puis par couche. */
function tableau(C) {
  if (!C.length) return;
  const nb = +option(/^couches=\d/, '14').replace('couches=', ''), k = v => String(Math.round(v / 1000)).padStart(6), total = c => c.direct + c.ombre + c.loin, D = {};
  for (const c of C) {
    const d = (D[c.d] ||= { n: c.d, direct: 0, ombre: 0, loin: 0, appels: 0, appelsOmbre: 0 });
    for (const x of ['direct', 'ombre', 'loin', 'appels', 'appelsOmbre']) d[x] += c[x];
  }
  const ligne = c => console.log(`  ${c.n.slice(0, 34).padEnd(34)} ${k(total(c))} ${k(c.direct)} ${k(c.ombre)} ${k(c.loin)} ${String(c.appels).padStart(7)} ${String(c.appelsOmbre).padStart(7)}`),
    trie = L => L.sort((a, b) => total(b) - total(a));
  console.log(`  ${'image la plus lourde, en milliers'.padEnd(34)}  total direct  ombre   loin  appels  ombres`);
  trie(Object.values(D)).forEach(ligne);
  console.log('  ' + '-'.repeat(80));
  trie(C).slice(0, nb).forEach(ligne);
}

// les machines Mac de GitHub ont une vraie carte graphique (essai.yml, machine = macos-15) ; les autres peignent au processeur, qui calcule les deux côtés de chaque « if » d'un shader
const mac = process.platform === 'darwin', args = mac ? ['--use-angle=metal', '--ignore-gpu-blocklist', '--enable-precise-memory-info'] : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-precise-memory-info'];
const b = await chromium.launch({ ...(mac && { channel: 'chromium' }), args: [...args, '--autoplay-policy=no-user-gesture-required'] });
const ctx = await b.newContext({ viewport: { width: ec[0], height: ec[1] }, hasTouch: tactile, isMobile: tactile }), p = await ctx.newPage(), err = [], recus = {};
p.on('pageerror', e => err.push(e.message));
p.on('console', m => { if (m.type() === 'error') err.push(m.text().slice(0, 200)); });
ctx.on('requestfinished', async r => {
  const m = r.url().match(/[^/]+\/[dln]\.bin$/);
  if (m) recus[m[0]] = { ...r.timing(), fin: Date.now(), ko: Math.round((await r.sizes().catch(() => ({ responseBodySize: 0 }))).responseBodySize / 1024) };
});
const outil = await ctx.newCDPSession(p), cdp = A.includes('coupe') ? outil : null;
if (cdp) {
  await cdp.send('Profiler.enable');
  await cdp.send('Profiler.setSamplingInterval', { interval: 1000 });
  await cdp.send('Profiler.start');
}
/** Temps propre par fonction depuis le dernier appel. */
async function profil(titre, suite) {
  if (!cdp) return;
  const { profile: q } = await cdp.send('Profiler.stop'), T = new Map(), noms = new Map(q.nodes.map(n => [n.id, n.callFrame]));
  q.samples.forEach((id, i) => { const f = noms.get(id), k = `${f.functionName || 'anonyme'}${f.url ? `@${f.lineNumber + 1}:${f.columnNumber + 1}` : ''}`; T.set(k, (T.get(k) || 0) + q.timeDeltas[i] / 1000); });
  console.log(`profil, ${titre} (ms propres) : ` + [...T].filter(([k]) => !/^\((idle|program)\)/.test(k)).sort((a, b) => b[1] - a[1]).slice(0, 18).map(([k, v]) => `${k} ${v.toFixed(0)}`).join(' | '));
  if (suite) await cdp.send('Profiler.start');
}
await p.addInitScript(espion, { cpu: A.includes('cpu'), glisse });
const t0 = Date.now();
await p.goto(`${url}jeu/?x=${lieu[0]}&y=${lieu[1]}&cap=${lieu[2] || 0}${A.includes('vrai') ? '' : '&essai=1'}${q ? '&q=' + q : ''}${A.includes('lent') || A.includes('cpu') ? '&dyn=1' : ''}`, { waitUntil: 'load', timeout: 120000 });
await p.waitForFunction(() => window.__pret || window.__erreur, null, { timeout: 300000 });
console.log(`démarrage : ${((Date.now() - t0) / 1000).toFixed(1)} s, carte graphique : ${await p.evaluate(() => { const g = window.__J.renderer.getContext(), e = g.getExtension('WEBGL_debug_renderer_info'); return g.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : g.RENDERER); })}`);
await profil('démarrage', true);
await p.waitForTimeout(3000);
const rendu = +option(/^rendu=\d/, '0').replace('rendu=', '');
if (rendu) {
  if (A.includes('avion')) await p.evaluate(() => { const J = window.__J, S = J.joueur; J.changeMode('avion'); S.z = J.monde.solEn(S.x, S.y) + 300; S.hauteurSol = 300; });
  await p.waitForFunction(() => window.__J.monde.enAttente() === 0 && !window.__J.objets?.tuiles?.enAttente(), null, { timeout: 180000, polling: 500 }).catch(() => {});
  await p.waitForTimeout(5000);
  const R = await p.evaluate(n => {
    const J = window.__J, r = J.renderer, g = r.getContext(), un = new Uint8Array(4), res = {}, sol = /^(relief|chaussee|trottoir|bordure|marquage)/, bati = /^(murs|toits|details)/;
    J.pause = true;
    J.camera.updateMatrixWorld(true);
    const nom = o => { for (let p = o; p; p = p.parent) if (sol.test(p.name)) return 'sol'; else if (bati.test(p.name)) return 'murs'; return 'autre'; },
      M = [];
    J.scene.traverse(o => o.isMesh && o.visible && M.push([o, nom(o)]));
    const passe = quoi => {
      for (const [o, k] of M) o.visible = quoi === 'tout' || k === quoi;
      const L = [];
      for (let k = 0; k <= n; k++) {
        const t = performance.now();
        r.setRenderTarget(null);
        r.clear();
        r.render(J.scene, J.camera);
        g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, un);
        if (k) L.push(performance.now() - t);
      }
      return +L.sort((a, b) => a - b)[L.length >> 1].toPrecision(3);
    };
    for (const q of ['tout', 'sol', 'murs']) res[q] = passe(q);
    const couches = ['relief', 'chaussee', 'trottoir', 'bordure', 'marquage', 'ouvrage', 'murs', 'toits', 'details'], de = o => { for (let p = o; p; p = p.parent) if (couches.includes(p.name)) return p.name; return 'reste'; };
    for (const L of M) L[1] = de(L[0]);
    res.couches = [...couches, 'reste', 'rien'].map(q => q + ' ' + passe(q)).join(', ');
    for (const [o] of M) o.visible = true;
    J.pause = false;
    return res;
  }, rendu);
  console.log(`rendu d'une image fixe (ms, médiane de ${rendu}) : tout ${R.tout} | sols et routes seuls ${R.sol} | murs et toits seuls ${R.murs}`);
  console.log(`  chaque couche dessinée seule (ms) : ${R.couches}`);
}
if (A.includes('lent')) await p.evaluate(() => Object.defineProperty(window.__J, 'dtReel', { get: () => 0.05, set() {} }));
await p.evaluate(avion => {
  const J = window.__J, S = J.joueur;
  if (avion) {
    J.changeMode ? J.changeMode('avion') : (S.mode = 'avion');
    S.z = J.monde.solEn(S.x, S.y) + 300;
    S.hauteurSol = 300;
  }
  window.__perf.espionne(J);
  window.__perf.actif = true;
  window.__perf.debut = performance.now();
}, A.includes('avion'));
if (allure) {
  await p.waitForFunction(() => window.__J.reseau?.pret, null, { timeout: 60000 }).catch(() => console.log('carte des routes pas lue'));
  console.log('pilote : ' + (await p.evaluate(async ([a, v]) => !!(await window.__J.auto.lance({ allure: a, rapide: a !== 'tortue', ...(v.length > 1 && { destination: { nom: 'essai', x: v[0], y: v[1] } }) })), [allure, vers])));
}
await p.waitForTimeout(duree * 1000);
await profil('en jeu', false);

const r = await p.evaluate(() => {
  const P = window.__perf, J = window.__J, tri = v => [...v].sort((a, c) => a - c), I = tri(P.images), S = tri(P.js), R = J.renderer.info.memory;
  const part = (v, k) => (v.length ? Math.round(v[Math.min(v.length - 1, (v.length * k) | 0)] * 10) / 10 : null);
  return {
    couches: (P.pire || []).map(([n, c]) => ({ n, d: P.domaine(n), ...c })), trajet: { ...P.trajet, prets: 0 }, etapes: J.etapes || null, shaders: P.shaders, fautifs: P.fautifs, longues: P.longues, rafales: P.rafales,
    pretA: P.blocs,
    mesures: {
      images: I.length, 'images par seconde (médiane)': I.length ? Math.round(10000 / part(I, 0.5)) / 10 : null,
      'images de plus de 50 ms': S.filter(v => v > 50).length, 'image la plus longue (ms)': part(I, 1), 'js médian (ms)': part(S, 0.5), 'js 95 % (ms)': part(S, 0.95), 'js 99 % (ms)': part(S, 0.99), 'js le plus long (ms)': part(S, 1),
      'triangles (pic)': P.pic.triangles, 'appels (pic)': P.pic.appels, 'part des images au-dessus du budget de triangles': Math.round((100 * P.trop) / (I.length || 1)) + ' %', géométries: R.geometries, textures: R.textures,
      'mémoire graphique estimée (Mo)': J.mesure.memoire ? Math.round(J.mesure.memoire / 1e6) : null, 'mémoire js (Mo)': performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1e6) : null,
      'niveau de qualité': J.qualite.niveau, 'résolution interne': J.mesure.echelle, 'distances de vue': J.mesure.portee, 'réduction pour tenir le budget': J.mesure.poids, rayon: J.qualite.rayon, 'rayon léger': J.qualite.rayonLeger,
      parcouru: Math.round(Math.hypot(J.joueur.x - J.depart.x, J.joueur.y - J.depart.y)) + ' m',
    },
  };
});
for (const [k, v] of Object.entries(r.mesures)) console.log(`${k} : ${v}`);
await outil.send('HeapProfiler.collectGarbage'); // sans cela on compte aussi ce que le navigateur n'a pas encore ramassé
console.log('mémoire js après ménage (Mo) : ' + (await p.evaluate(() => (performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1e6) : null))));
if (allure || glisse) {
  const T = r.trajet, v = T.v.sort((a, b) => a - b), E = T.entrees;
  console.log(`trajet : ${E.length} blocs traversés, vitesse médiane ${Math.round(v[v.length >> 1] || 0)} km/h, pointe ${Math.round(v.at(-1) || 0)} km/h ; bloc sous les roues absent pendant ${(T.sans / 1000).toFixed(1)} s ; pilote en attente du monde ${(T.attend / 1000).toFixed(1)} s`);
  if (E.length) console.log('  prêts avant d’y entrer (s) : ' + E.map(([c, a, pr]) => `${c} ${a < 0 ? 'EN RETARD' : a.toFixed(1)}${pr ? '/' + pr : ''}`).join(' | '));
}
if (debit) console.log(`réseau : ${debit} Mbit/s, ${(reseau.octets / 1e6).toFixed(1)} Mo reçus, ${reseau.annules} téléchargements annulés`);
if (r.longues.length) console.log('images longues : ' + r.longues.slice(0, 16).join(' | '));
if (r.rafales?.length) console.log('géométries envoyées d’un coup :\n  ' + r.rafales.slice(0, 6).join('\n  '));
if (r.shaders.length) console.log(`shaders compilés en pleine partie (${r.shaders.length}) :\n  ` + r.shaders.slice(0, 24).join('\n  '));
if (r.fautifs.length) console.log('objets qui les ont demandés : ' + [...new Set(r.fautifs)].slice(0, 24).join(', '));
if (r.etapes) console.log('étapes du démarrage (ms) : ' + r.etapes.map(([n, t]) => `${n} ${t}`).join(' | '));
tableau(r.couches);
for (const [nom, fin] of [['détaillés', 'd.bin'], ['légers', 'l.bin']]) {
  const L = Object.entries(r.pretA).filter(([k]) => k.endsWith(fin) && recus[k]).map(([k, pret]) => ({ ko: recus[k].ko, recu: recus[k].responseEnd, bati: pret - recus[k].fin }));
  const moy = c => Math.round(L.reduce((a, v) => a + v[c], 0) / L.length);
  if (L.length) console.log(`blocs ${nom} : ${L.length}, ${moy('ko')} Ko, reçus en ${moy('recu')} ms, prêts ${moy('bati')} ms après (décodage et construction étalée)`);
}
if (err.length) console.log('erreurs :', JSON.stringify([...new Set(err)].slice(0, 6)));
await b.close();
