// Passages souterrains : node v2/essais/tunnels.mjs <url> <dossier des images> <liste.json>   (liste : [[bloc, nom, x0, y0, z0, cap0, longueur], ...], voir controle_monde.mjs)
// La voiture entre, gaz à fond ; une image à l'entrée, une au milieu, et l'on note si elle ressort. PLAYWRIGHT=/chemin/gpu.cjs pour une vraie carte graphique.
// BLOCS=<dossier> : blocs refaits qui remplacent ceux du site (voir tournee.mjs).
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT || '/home/alex/projets/customs-toolbox-transport/node_modules/playwright');
const [url, dossier, liste] = process.argv.slice(2);
mkdirSync(dossier, { recursive: true });
const nav = await chromium.launch({ args: ['--ignore-gpu-blocklist'] });
const ctx = await nav.newContext({ viewport: { width: 1280, height: 720 } });
if (process.env.BLOCS)
  await ctx.route(/\/\d+_\d+\/(d|n|l)\.bin/, r => {
    const f = join(process.env.BLOCS, ...new URL(r.request().url()).pathname.split('/').slice(-2));
    return existsSync(f) ? r.fulfill({ body: readFileSync(f), contentType: 'application/octet-stream', headers: { 'access-control-allow-origin': '*' } }) : r.continue();
  });
const p = await ctx.newPage();
p.on('pageerror', e => console.log('page: ' + e.message.slice(0, 200)));
await p.goto(`${url}jeu/?essai=1&q=2`, { waitUntil: 'load', timeout: 120000 });
await p.waitForFunction(() => window.__pret, null, { timeout: 240000 });
let k = 0;
for (const [bloc, nom, x, y, z, cap, L] of JSON.parse(readFileSync(liste, 'utf8'))) {
  await p.evaluate(async ([x, y, cap]) => { const J = window.__J; J.pause = false; await J.teleporte(x, y, cap); }, [x, y, cap]);
  await p.waitForFunction(() => !document.getElementById('rideau') && window.__J.monde.enAttente() === 0, null, { timeout: 60000 }).catch(() => {});
  await p.evaluate(([x, y, z, cap]) => window.__J.modes.poseVoiture({ x: x - Math.cos(cap) * 3, y: y - Math.sin(cap) * 3, z, cap }), [x, y, z, cap]);
  await p.waitForTimeout(1500);
  const cle = String(++k).padStart(2, '0');
  await p.screenshot({ path: `${dossier}/${cle}_1.jpg`, type: 'jpeg', quality: 85 });
  await p.keyboard.down('ArrowUp');
  const fin = await p.evaluate(async ([x, y, L]) => {
    const S = window.__J.joueur, t0 = performance.now();
    while (performance.now() - t0 < 16000 && Math.hypot(S.x - x, S.y - y) < Math.min(L * 0.5, 60)) await new Promise(r => setTimeout(r, 30));
    return [Math.round(Math.hypot(S.x - x, S.y - y)), +S.v.toFixed(1)];
  }, [x, y, L]);
  await p.screenshot({ path: `${dossier}/${cle}_2.jpg`, type: 'jpeg', quality: 85 });
  const sorti = await p.evaluate(async ([x, y, L]) => {
    const S = window.__J.joueur, t0 = performance.now();
    while (performance.now() - t0 < 14000 && Math.hypot(S.x - x, S.y - y) < Math.min(L * 0.93, 400)) await new Promise(r => setTimeout(r, 50));
    return [Math.round(Math.hypot(S.x - x, S.y - y)), +S.v.toFixed(1), +S.z.toFixed(1)];
  }, [x, y, L]);
  await p.keyboard.up('ArrowUp');
  console.log(cle, bloc, nom || 'sans nom', `${Math.round(L)} m`, sorti[0] >= Math.min(L * 0.9, 390) ? 'PASSE' : 'BLOQUE', 'milieu', fin.join(' '), 'fin', sorti.join(' '), [x, y].map(Math.round).join());
}
await nav.close();
