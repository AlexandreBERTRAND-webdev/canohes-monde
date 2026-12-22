// Photographie les modèles de véhicules seuls, sans le monde : node v2/jeu/outils/blender/vehicules_photo.mjs <dossier> [id[:angle[:hauteur[:zoom]]] ...] [--leger] [--nuit]
// --moyen, --tablette et --leger : versions du trafic ; --vignette : image détourée 320 x 200 en webp pour le menu (dossier public/vehicules).
// --bord : vue du conducteur, avec l'habitacle du jeu et ce que le jeu cache dans cette vue.
// Sert à juger la carrosserie en quelques secondes. Une image par véhicule demandé (par défaut : tous).
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const ICI = dirname(fileURLToPath(import.meta.url)),
  JEU = join(ICI, '../..'),
  { build } = await import(pathToFileURL(join(JEU, 'node_modules/esbuild/lib/main.js')).href);
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT || '/home/alex/projets/customs-toolbox-transport/node_modules/playwright');
const args = process.argv.slice(2),
  [dos, ...vues] = args.filter(a => !a.startsWith('--')),
  leger = args.includes('--moyen') ? 'moyen' : args.includes('--tablette') ? 'tablette' : args.includes('--leger') ? 'leger' : false,
  vignette = args.includes('--vignette'),
  nuit = args.includes('--nuit');
mkdirSync(dos, { recursive: true });
const code = `import * as THREE from 'three'; import { creeModeles } from './src/vehicules/modeles.js'; import { fiche } from './src/vehicules/catalogue.js'; import { creeLot, litModeles } from './src/conduite/silhouettes.js'; import { creeCockpit } from './src/vehicules/cockpit.js'; import { CACHES, vueDuBord } from './src/vehicules/parc.js';
const r = new THREE.WebGLRenderer({ antialias: true, alpha: ${vignette}, preserveDrawingBuffer: true }); r.setSize(innerWidth, innerHeight); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; document.body.append(r.domElement);
const M = creeModeles(r, 2), S = new THREE.Scene(); S.background = new THREE.Color(${nuit ? '0x0d1422' : '0xa9cbe4'}); S.fog = new THREE.Fog(${nuit ? '0x0d1422' : '0xcfdfe8'}, 40, 160);
S.add(new THREE.HemisphereLight(0xdfeeff, 0xb9a98c, ${nuit ? 0.25 : 1.6})); const L = new THREE.DirectionalLight(0xfff1dc, ${nuit ? 0.1 : 2.6}); L.position.set(-14, 30, 22); L.castShadow = true; L.shadow.mapSize.set(2048, 2048); Object.assign(L.shadow.camera, { left: -18, right: 18, top: 18, bottom: -18 }); S.add(L);
const sol = new THREE.Mesh(new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x6d6f72 })); sol.receiveShadow = true; S.add(sol);
const cam = new THREE.PerspectiveCamera(38, innerWidth / innerHeight, 0.1, 500); let G = null;
window.montre = (id, angle, haut, zoom, leger, etat) => { if (G) S.remove(G); G = M.fabrique(id, { leger }); S.add(G); const f = fiche(id) || {}, l = f.long || (id === 'canadair' ? 24 : 11), h = f.haut || 3, D = l * 1.22 * zoom + 1.4; G.userData.feux(etat || {}); if (G.userData.reflets && ${nuit}) G.userData.reflets(0.12);
  if (etat && etat.braque) for (const q of G.userData.roues) if (q.userData.dirige) q.parent.rotation.y = etat.braque; for (const p of G.userData.helices) { p.disque.visible = !!(etat && etat.tourne); p.disque.material.opacity = 1; p.pales.visible = !p.disque.visible; }
  const a = angle * Math.PI / 180; cam.position.set(Math.cos(a) * D, h * haut + 0.4, Math.sin(a) * D); cam.lookAt(0, h * 0.42, 0); r.render(S, cam); return { triangles: G.userData.triangles, appels: r.info.render.calls }; };
${vignette ? 'S.background = null; S.fog = null; sol.material = new THREE.ShadowMaterial({ opacity: 0.22 }); r.setClearColor(0, 0);' : ''}
window.bord = id => { const i = window.montre(id, 38, 1, 1, false, {}), f = fiche(id), c = G.userData.caisse, o = [f.oeil[0], f.oeil[1], -f.oeil[2]]; for (const m of c.children) if (m.isMesh) { m.visible = !CACHES.test(m.name) && !(G.userData.blender && m.name === 'feux'); if (G.userData.blender && /^(peinture|divers)$/.test(m.name)) m.geometry = vueDuBord(m.geometry, o, f.larg); }
  const k = creeCockpit({ modeles: M }, f, o); c.add(k.groupe); k.maj(0.1, 50, 0.4, 0, 0); cam.near = 0.4; cam.fov = 64; cam.updateProjectionMatrix(); cam.position.set(...o); cam.rotation.set(0, -Math.PI / 2, 0); cam.rotateX(-0.075); r.render(S, cam); return i; };
const PIET = '${args.includes('--pietons') ? readFileSync(join(JEU, 'public/vehicules/pietons.bin')).toString('base64') : ''}';
// rangée de huit passants à différents moments du pas : --pietons, vues « pietons:angle:hauteur:zoom »
window.passants = async (angle, haut, zoom) => { if (G) S.remove(G); G = new THREE.Group(); S.add(G); const src = fetch('data:application/octet-stream;base64,' + PIET).then(q => q.arrayBuffer()).then(litModeles), L = [creeLot(false, 8, true, src), creeLot(true, 8, true, src)]; await src; await new Promise(q => setTimeout(q, 50)); const n = [0, 0], c = h => new THREE.Color(h), H = [0xa8322a, 0x2f6f8f, 0xd9a93a, 0x4f7a52, 0xd8d2c4, 0x66527f, 0x2c3a4b, 0xc26a4e], B = [0x26344d, 0x7b2d3b, 0x857658, 0x3c3f44, 0x2e4a62, 0x1c2428, 0x55636f, 0x5d6b4a], C = [0x1a1310, 0x4a2f1c, 0x7a5a34, 0x9a9894, 0x2e1f16, 0x120e0c, 0x7a5a34, 0x2e1f16];
  for (let i = 0; i < 8; i++) { const j = i % 3 === 1 ? 1 : 0, e = i === 5 ? 0.68 : 0.95 + (i % 3) * 0.05; G.add(L[j].maille); L[j].pose(n[j]++, new THREE.Matrix4().compose(new THREE.Vector3((i % 2) * 0.7, 0, (i - 3.5) * 0.95), new THREE.Quaternion(), new THREE.Vector3(e, e, e)), { phase: i * 0.785, ampleur: i === 7 ? 0 : 1, peau: [0.05, 0.12, 0.6, 0.2, 0.02, 0.1, 0.85, 0.15][i], carrure: 0.95 + (i % 4) * 0.06, haut: c(H[i]), bas: c(B[i]), cheveux: c(C[i]), repos: i * 5.7, jupe: j === 1 }); }
  L.forEach((l, k) => l.fin(n[k])); const a = angle * Math.PI / 180, D = 9.5 * zoom; cam.position.set(Math.cos(a) * D, 1.72 * haut, Math.sin(a) * D); cam.lookAt(0, 0.88, 0); r.render(S, cam); return { triangles: L.map(l => l.maille.geometry.index.count / 3), appels: r.info.render.calls }; };
window.M = M; const GLB = ${JSON.stringify(Object.fromEntries(readdirSync(join(JEU, 'public/vehicules')).filter(f => f.endsWith('.glb') && !args.includes('--sansglb')).map(f => [f.slice(0, -4), readFileSync(join(JEU, 'public/vehicules', f)).toString('base64')])))};
const lire = async () => { for (const id in GLB) await M.chargeGlb(id, await (await fetch('data:application/octet-stream;base64,' + GLB[id])).arrayBuffer()); };
lire().then(() => M.charge('data:application/octet-stream;base64,${readFileSync(join(JEU, 'public/vehicules/trafic.bin')).toString('base64')}')).then(() => { window.pret = true; });`;
const js = await build({ stdin: { contents: code, resolveDir: JEU, loader: 'js' }, bundle: true, format: 'iife', write: false, target: 'es2022' }),
  page = join(dos, 'atelier.html');
writeFileSync(
  page,
  '<!doctype html><meta charset="utf-8"><style>body{margin:0;overflow:hidden;background:transparent}</style><body><script>' +
    js.outputFiles[0].text.replaceAll('</script', '<\\/script') +
    '</script>',
);
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }),
  p = await b.newPage({ viewport: vignette ? { width: 640, height: 400 } : { width: 960, height: 600 } });
p.on('pageerror', e => console.log('erreur', e.message));
p.on('console', m => {
  if (m.type() === 'error' || m.type() === 'warning') console.log(m.text().slice(0, 400));
});
await p.goto(pathToFileURL(page).href.replace('<', ''), { timeout: 150000 });
await p.waitForFunction(() => window.pret, null, { timeout: 150000 });
const ids = vues.length ? vues : await p.evaluate(() => window.M.ids);
for (const v of ids) {
  const [id, a = 38, h = 1.25, z = 1] = v.split(':'),
    i = await p.evaluate(
      q => (q[6] ? window.bord(q[0]) : q[0] === 'pietons' ? window.passants(q[1], q[2], q[3]) : window.montre(...q)),
      [id, +a, +h, +z, leger, { stop: 1, phares: nuit ? 1 : 0, gauche: 1, gyro: 1, braque: 0.35, tourne: +a > 90 }, args.includes('--bord')],
    );
  await p.screenshot({
    omitBackground: vignette,
    path: join(dos, vignette ? id + '.png' : args.includes('--bord') ? id + '_bord.png' : `${id}_${a}${leger ? '_' + leger : ''}${nuit ? '_nuit' : ''}.png`),
  });
  console.log(id, JSON.stringify(i));
}
await b.close();
