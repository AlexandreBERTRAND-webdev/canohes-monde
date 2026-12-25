// Voitures garées, sans le monde : node v2/essais/test_garees.mjs <dossier> [--jeu <dossier v2/jeu d'une autre version>] [--q=N] [--sans-images]
// Un parking plat de soixante voitures, dessiné par le vrai objets/garees.js avec les vrais modèles. Rend :
// - des images à hauteur d'yeux, de tout près et de plus loin (parking_*.png), et une planche des carrosseries ;
// - le saut à chaque changement de niveau : la même vue, au centimètre près, juste avant et juste après ; part des pixels de la voiture qui changent nettement (plus de 24 sur 255) et écart moyen ;
// - les triangles et les appels de dessin d'une vue de parking plein.
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const ICI = dirname(fileURLToPath(import.meta.url)),
  args = process.argv.slice(2),
  dos = resolve(args.find(a => !a.startsWith('--') && args[args.indexOf(a) - 1] !== '--jeu') || 'garees'),
  JEU = args.includes('--jeu') ? resolve(args[args.indexOf('--jeu') + 1]) : join(ICI, '../jeu'),
  q = +(args.find(a => a.startsWith('--q=')) || '--q=2').slice(4),
  { build } = await import(pathToFileURL(join(ICI, '../jeu/node_modules/esbuild/lib/main.js')).href),
  { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT || '/home/alex/projets/customs-toolbox-transport/node_modules/playwright');
mkdirSync(dos, { recursive: true });
const glb = id => readFileSync(join(JEU, 'public/vehicules', id + '.glb')).toString('base64');
const code = `import * as THREE from 'three'; import { creeModeles } from './src/vehicules/modeles.js'; import { garees } from './src/objets/garees.js';
const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); r.setSize(innerWidth, innerHeight); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.toneMapping = THREE.ACESFilmicToneMapping; document.body.append(r.domElement);
const S = new THREE.Scene(); S.background = new THREE.Color(0xa9cbe4); S.add(new THREE.HemisphereLight(0xdfeeff, 0xb9a98c, 1.6));
const L = new THREE.DirectionalLight(0xfff1dc, 3); L.position.set(-14, 30, 22); L.castShadow = true; L.shadow.mapSize.set(2048, 2048); L.shadow.normalBias = 0.03; Object.assign(L.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30 }); S.add(L, L.target);
const sol = new THREE.Mesh(new THREE.PlaneGeometry(600, 600).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x6d6f72 })); sol.receiveShadow = true; S.add(sol);
const cam = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.1, 900), E = {}, bus = { ecoute: (n, f) => (E[n] ||= []).push(f), emet: (n, d) => (E[n] || []).forEach(f => f(d)) };
const M = creeModeles(r, ${q}), J = { scene: S, camera: cam, qualite: { niveau: ${q}, ombres: ${q > 0} }, joueur: { mode: 'avion', x: 0, y: 0, z: 0, cap: 0, hauteurSol: 0 }, modeles: M, bus, objets: {},
  monde: { versScene: (x, y, z, c = new THREE.Vector3()) => c.set(x, z, -y), deScene: v => [v.x, -v.z, v.y], basCote: () => 0, hauteurEn: () => 0 } };
const G = garees(J); let temps = 0; window.J = J; window.G = G;
const lot = n => S.children.find(o => o.name === n);
window.pose = v => { if (window.bloc) G.retire(window.bloc); window.bloc = { x0: 0, y0: 0 }; G.ajoute(window.bloc, Float32Array.from(v)); };
window.regarde = (x, y, z, cx, cy, cz, fov = 50) => { cam.fov = fov; cam.updateProjectionMatrix(); cam.position.set(x, z, -y); cam.lookAt(cx, cz, -cy); cam.updateMatrixWorld(true); Object.assign(J.joueur, { x, y, z }); L.position.set(cx - 14, 30, -cy + 22); L.target.position.set(cx, 0, -cy); bus.emet('origine'); for (let k = 0; k < 3; k++) G.maj((temps += 1000)); };
window.dessine = () => { r.info.autoReset = false; r.info.reset(); const t = performance.now(); r.render(S, cam); const p = new Uint8Array(4), gl = r.getContext(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, p); return { ms: Math.round(performance.now() - t), triangles: r.info.render.triangles, appels: r.info.render.calls, ...G.bilan() }; };
window.pixels = () => { const gl = r.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, p = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, p); return p; };
/** Le même oeil, les deux formes : part des pixels de la voiture qui changent nettement. change(oui) : pose la forme d'avant (faux) ou celle d'après (vrai). */
const compare = (d, change) => { S.remove(sol); const L = [lot('voitures garées'), lot('vitres des voitures garées')].filter(Boolean), vue = () => (window.dessine(), window.pixels());
  change(true); const b = vue(); change(false); const a = vue(); change(true); const vus = L.map(l => l.visible); L.forEach(l => (l.visible = false)); const vide = vue(); L.forEach((l, i) => (l.visible = vus[i])); S.add(sol);
  let n = 0, forts = 0, somme = 0; for (let i = 0; i < a.length; i += 4) { let dv = 0; for (let c = 0; c < 3; c++) dv = Math.max(dv, Math.abs(a[i + c] - vide[i + c]), Math.abs(b[i + c] - vide[i + c])); if (dv < 6) continue;
    n++; const e = (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2])) / 3; somme += e; if (e > 24) forts++; }
  return { d, pixels: n, forts: +((100 * forts) / Math.max(1, n)).toFixed(1), moyen: +(somme / Math.max(1, n)).toFixed(1) }; };
/** Une voiture, l'oeil recule de cinq à cent mètres : chaque changement de forme est jugé à l'endroit même où il a lieu. */
window.sauts = (h, cote) => { window.pose([0, 0, 0, 0, h]); const R = [], va = d => window.regarde(Math.cos(cote) * d, Math.sin(cote) * d, 1.9, 0, 0, 0.7, 50),
    lis = () => { const l = lot('voitures garées'), v = lot('vitres des voitures garées'); return { f: l.forme[0], o: l.formeOmbre[0], v: v ? v.haut : 0 }; },
    ecris = e => { const l = lot('voitures garées'), v = lot('vitres des voitures garées'); l.forme[0] = e.f; l.formeOmbre[0] = e.o; if (v) { v.haut = e.v; v.visible = e.v > 0; } };
  let avant = null; for (let d = 5; d < 110; d += 0.5) { va(d); const ici = lis(); if (avant && ici.f !== avant.f) R.push(compare(d, oui => ecris(oui ? ici : avant))); avant = ici; } return R; };
/** Parking plein (une voiture pour 25 m², toutes les autres derrière l'oeil) : une voiture s'éloigne, et devient une silhouette quand trop d'autres sont plus proches. */
window.parkingPlein = (h, cap) => { const P = []; for (let k = 0; k < 900; k++) { const d = Math.sqrt(((k + 0.5) * 25) / Math.PI), a = Math.PI / 2 + ((k * 0.618034) % 1) * Math.PI; P.push(Math.cos(a) * d - 3, Math.sin(a) * d, 0, 0, 0.3); }
  const o = lot('voitures garées'); let avant = null; for (let d = 24; d < 130; d++) { window.pose([d, 0, 0, cap, h, ...P]); window.regarde(0, 0, 1.9, d, 0, 0.7, 50); let n = -1; for (let i = 0; i < o.haut; i++) if (Math.abs(o.boules[i * 4] - d) < 0.05 && Math.abs(o.boules[i * 4 + 2]) < 0.05) n = i; if (n < 0) return null;
    const f = o.forme[n]; if (avant !== null && o.getGeometryRangeAt(f).indexCount < 1500) return compare(d, oui => (o.forme[n] = oui ? f : avant)); avant = f; } return null; };
(async () => { const F = ${JSON.stringify(Object.fromEntries(['citadine', 'berline', 'camionnette'].map(i => [i, glb(i)])))}; for (const id in F) { await M.chargeGlb(id, await (await fetch('data:application/octet-stream;base64,' + F[id])).arrayBuffer()); bus.emet('modele', { id }); } J.camera.position.set(0, 2, 0); window.tranches = []; for (let k = 0; k < 400; k++) { const t = performance.now(); G.maj((temps += 16)); window.tranches.push(performance.now() - t); } window.pret = true; })();`;
const js = await build({ stdin: { contents: code, resolveDir: JEU, loader: 'js' }, bundle: true, format: 'iife', write: false, target: 'es2022', nodePaths: [join(ICI, '../jeu/node_modules')] }),
  page = join(dos, 'atelier.html');
writeFileSync(page, '<!doctype html><meta charset="utf-8"><style>body{margin:0;overflow:hidden}</style><body><script>' + js.outputFiles[0].text.replaceAll('</script', '<\\/script') + '</script>');
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }),
  p = await b.newPage({ viewport: { width: 1280, height: 720 } });
let rate = 0;
p.on('pageerror', e => (rate++, console.log('erreur', e.message)));
p.on('console', m => /error|warning/.test(m.type()) && !/GPU stall|ReadPixels/.test(m.text()) && (rate++, console.log(m.text().slice(0, 600))));
await p.goto(pathToFileURL(page).href, { timeout: 300000 });
await p.waitForFunction(() => window.pret, null, { timeout: 300000 });
{
  const L = await p.evaluate(() => window.tranches);
  console.log(`construction des formes : ${Math.round(L.reduce((s, v) => s + v, 0))} ms en ${L.filter(v => v > 1).length} tranches, la plus longue ${Math.round(Math.max(...L))} ms`);
}
const alea = (g => () => (g = (g * 16807) % 2147483647) / 2147483647)(41);
// quatre rangées de places de 2,5 m, dos à dos, allées de 6 m
const V = [];
for (let k = 0; k < 4; k++) for (let i = 0; i < 24; i++) if (alea() < 0.86) V.push(i * 2.5 - 30, [0, 5.2, 16.4, 21.6][k], 0, (k % 2 ? 1 : -1) * (Math.PI / 2) + (alea() < 0.3 ? Math.PI : 0), alea());
if (!args.includes('--sans-images')) {
  await p.evaluate(v => window.pose(v), V);
  for (const [nom, ...o] of [
    ['parking_pres', -4, -7.5, 1.7, -1, 0, 0.8],
    ['parking_allee', -34, 10.8, 1.7, -10, 9, 0.6],
    ['parking_joueur', -28, 10.8, 2.6, -14, 10.8, 0.9],
    ['parking_loin', -34, -30, 3, 0, 8, 0.5],
    ['parking_flanc', -31.5, -2.9, 1.3, -27, 0, 0.6],
  ]) {
    const i = await p.evaluate(o => (window.regarde(...o), window.dessine()), o);
    await p.screenshot({ path: join(dos, nom + '.png') });
    console.log(nom, JSON.stringify(i));
  }
  // une carrosserie de chaque, côte à côte, trois quarts avant puis trois quarts arrière
  const T = [0.05, 0.25, 0.42, 0.55, 0.73, 0.81, 0.9, 0.98];
  await p.evaluate(v => window.pose(v), T.flatMap((h, i) => [(i % 4) * 2.9 - 4.3, i < 4 ? 0 : 7, 0, -Math.PI / 2, h]));
  for (const [nom, ...o] of [
    ['planche_avant', -8, -8.5, 2.4, -0.5, 1.5, 0.5, 48],
    ['planche_arriere', 8.5, 14.5, 2.4, 0.5, 5, 0.5, 48],
    ['planche_cote', -13, 3, 1.4, 0, 3, 0.8, 48],
  ]) {
    await p.evaluate(o => (window.regarde(...o), window.dessine()), o);
    await p.screenshot({ path: join(dos, nom + '.png') });
  }
}
const T = {};
for (const [h, nom] of [[0.05, 'tirage 0,05'], [0.3, 'tirage 0,30'], [0.55, 'tirage 0,55'], [0.76, 'tirage 0,76'], [0.98, 'tirage 0,98']])
  for (const cote of [0.7, 1.5, 2.6]) {
    const s = await p.evaluate(([h, c]) => window.sauts(h, c), [h, cote]);
    for (const [k, v] of s.entries()) (T[k] ||= []).push(v);
    console.log(nom, 'vue à', Math.round((cote * 180) / Math.PI), 'degrés :', s.map(v => `${v.d} m : ${v.forts} % de pixels nets, écart ${v.moyen}`).join(' ; '));
  }
const loin = [];
for (const h of [0.05, 0.3, 0.55, 0.76, 0.98]) for (const cap of [0.5, 1.57, 2.6]) loin.push(await p.evaluate(([h, c]) => window.parkingPlein(h, c), [h, cap]));
const med = L => L.sort((a, b) => a - b)[L.length >> 1];
for (const k in T) console.log(`changement ${+k + 1} : à ${med(T[k].map(v => v.d))} m, médiane ${med(T[k].map(v => v.forts))} % de pixels nets, écart ${med(T[k].map(v => v.moyen))}, pire ${Math.max(...T[k].map(v => v.forts))} %`);
const sil = loin.filter(Boolean);
if (sil.length) console.log(`silhouette, parking plein : à ${med(sil.map(v => v.d))} m, médiane ${med(sil.map(v => v.forts))} % de pixels nets, écart ${med(sil.map(v => v.moyen))}, pire ${Math.max(...sil.map(v => v.forts))} %`);
await b.close();
console.log(rate ? `RATÉ : ${rate} erreur(s)` : 'Tout est bon');
process.exitCode = rate ? 1 : 0;
