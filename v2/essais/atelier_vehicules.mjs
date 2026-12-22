// Photographie les modèles de véhicules seuls, sans le monde : node v2/essais/atelier_vehicules.mjs <dossier> [id[:angle[:hauteur[:zoom]]] ...] [--leger] [--nuit]
// --moyen, --tablette et --leger : versions du trafic ; --vignette : image détourée 320 x 200 en webp pour le menu (dossier public/vehicules).
// Sert à juger la carrosserie en quelques secondes. Une image par véhicule demandé (par défaut : tous).
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const ICI = dirname(fileURLToPath(import.meta.url)),
  JEU = join(ICI, '../jeu'),
  { build } = await import(pathToFileURL(join(JEU, 'node_modules/esbuild/lib/main.js')).href);
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT || '/home/alex/projets/customs-toolbox-transport/node_modules/playwright');
const args = process.argv.slice(2),
  [dos, ...vues] = args.filter(a => !a.startsWith('--')),
  leger = args.includes('--moyen') ? 'moyen' : args.includes('--tablette') ? 'tablette' : args.includes('--leger') ? 'leger' : false,
  vignette = args.includes('--vignette'),
  nuit = args.includes('--nuit');
mkdirSync(dos, { recursive: true });
const code = `import * as THREE from 'three'; import { creeModeles } from './src/vehicules/modeles.js'; import { fiche } from './src/vehicules/catalogue.js';
const r = new THREE.WebGLRenderer({ antialias: true, alpha: ${vignette}, preserveDrawingBuffer: true }); r.setSize(innerWidth, innerHeight); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; document.body.append(r.domElement);
const M = creeModeles(r, 2), S = new THREE.Scene(); S.background = new THREE.Color(${nuit ? '0x0d1422' : '0xa9cbe4'}); S.fog = new THREE.Fog(${nuit ? '0x0d1422' : '0xcfdfe8'}, 40, 160);
S.add(new THREE.HemisphereLight(0xdfeeff, 0xb9a98c, ${nuit ? 0.25 : 1.6})); const L = new THREE.DirectionalLight(0xfff1dc, ${nuit ? 0.1 : 2.6}); L.position.set(-14, 30, 22); L.castShadow = true; L.shadow.mapSize.set(2048, 2048); Object.assign(L.shadow.camera, { left: -18, right: 18, top: 18, bottom: -18 }); S.add(L);
const sol = new THREE.Mesh(new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x6d6f72 })); sol.receiveShadow = true; S.add(sol);
const cam = new THREE.PerspectiveCamera(38, innerWidth / innerHeight, 0.1, 500); let G = null;
window.montre = (id, angle, haut, zoom, leger, etat) => { if (G) S.remove(G); G = M.fabrique(id, { leger }); S.add(G); const f = fiche(id) || {}, l = f.long || (id === 'canadair' ? 24 : 11), h = f.haut || 3, D = l * 1.22 * zoom + 1.4; G.userData.feux(etat || {}); if (G.userData.reflets && ${nuit}) G.userData.reflets(0.12);
  if (etat && etat.braque) for (const q of G.userData.roues) if (q.userData.dirige) q.parent.rotation.y = etat.braque; for (const p of G.userData.helices) { p.disque.visible = !!(etat && etat.tourne); p.disque.material.opacity = 1; p.pales.visible = !p.disque.visible; }
  const a = angle * Math.PI / 180; cam.position.set(Math.cos(a) * D, h * haut + 0.4, Math.sin(a) * D); cam.lookAt(0, h * 0.42, 0); r.render(S, cam); return { triangles: G.userData.triangles, appels: r.info.render.calls }; };
${vignette ? 'S.background = null; S.fog = null; sol.material = new THREE.ShadowMaterial({ opacity: 0.22 }); r.setClearColor(0, 0);' : ''}
window.M = M; M.charge('data:application/octet-stream;base64,${readFileSync(join(JEU, 'public/vehicules/trafic.bin')).toString('base64')}').then(() => { window.pret = true; });`;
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
await p.goto(pathToFileURL(page).href.replace('<', ''));
await p.waitForFunction(() => window.pret, null, { timeout: 60000 });
const ids = vues.length ? vues : await p.evaluate(() => window.M.ids);
for (const v of ids) {
  const [id, a = 38, h = 1.25, z = 1] = v.split(':'),
    i = await p.evaluate(
      q => window.montre(...q),
      [id, +a, +h, +z, leger, { stop: 1, phares: nuit ? 1 : 0, gauche: 1, gyro: 1, braque: 0.35, tourne: +a > 90 }],
    );
  await p.screenshot({
    omitBackground: vignette,
    path: join(dos, vignette ? id + '.png' : `${id}_${a}${leger ? '_' + leger : ''}${nuit ? '_nuit' : ''}.png`),
  });
  console.log(id, JSON.stringify(i));
}
await b.close();
