// La tournée du département : node v2/essais/tournee.mjs <url> <dossier> <liste.json> [part/parts]
// liste : [{ nom, genre: 'village' | 'lieu' | 'point', x, y, cap?, d? }]. Village et lieu passent par le chemin du joueur (« Où aller ? », recherche, « Y être ») ;
// un point est rejoint directement. Deux images par endroit : <cle>_1.jpg derrière la voiture, <cle>_2.jpg de haut (80 m par défaut, d = recul), et une ligne de mesures dans <dossier>/mesures_<part>.jsonl.
// Une image déjà faite n'est pas refaite. PLAYWRIGHT=/chemin/gpu.cjs pour une vraie carte graphique ; Q=0..3 niveau de qualité ; TACTILE=1 tablette ;
// BLOCS=<dossier> : les blocs présents dans ce dossier (ix_iy/d.bin...) remplacent ceux du site, pour voir un changement du générateur avant un calcul complet.
import { createRequire } from 'node:module';
import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT || '/home/alex/projets/customs-toolbox-transport/node_modules/playwright');
const [url, dossier, liste, part = '0/1'] = process.argv.slice(2),
  [k0, n0] = part.split('/').map(Number),
  Q = process.env.Q || '2',
  tactile = !!process.env.TACTILE;
export const cleDe = nom => nom.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
mkdirSync(dossier, { recursive: true });
const lieux = JSON.parse(readFileSync(liste, 'utf8')).filter((_, i) => i % n0 === k0);
const nav = await chromium.launch({ args: ['--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
let p, ctx, faits = 0, alertes = [];

async function ouvre() {
  await ctx?.close();
  ctx = await nav.newContext({ viewport: { width: 1280, height: 720 }, hasTouch: tactile, isMobile: tactile });
  if (process.env.BLOCS)
    await ctx.route(/\/\d+_\d+\/(d|n|l)\.bin/, r => {
      const f = join(process.env.BLOCS, ...new URL(r.request().url()).pathname.split('/').slice(-2));
      return existsSync(f) ? r.fulfill({ body: readFileSync(f), contentType: 'application/octet-stream', headers: { 'access-control-allow-origin': '*' } }) : r.continue();
    });
  p = await ctx.newPage();
  p.on('pageerror', e => alertes.push('page: ' + e.message.slice(0, 200)));
  p.on('console', m => (m.type() === 'error' || m.type() === 'warning') && alertes.push(m.text().slice(0, 200)));
  await p.goto(`${url}jeu/?essai=1&q=${Q}`, { waitUntil: 'load', timeout: 120000 });
  await p.waitForFunction(() => window.__pret || window.__erreur, null, { timeout: 240000 });
  await p.evaluate(() => { window.__J.options.voix = false; });
}
const pose = async () => {
  await p.waitForFunction(() => !document.getElementById('rideau') && window.__J.monde.enAttente() === 0 && !window.__J.objets?.tuiles?.enAttente?.(), null, { timeout: 90000 }).catch(() => alertes.push('attente trop longue'));
  await p.waitForTimeout(2200);
};
async function parLeMenu(l) {
  await p.locator('#b-ou').click({ timeout: 20000 });
  await p.locator('[role=tab][data-t=chercher]').click({ timeout: 20000 });
  await p.locator('.recherche input').fill(l.nom);
  await p.waitForTimeout(500);
  const ligne = p.locator('.recherche .ligne');
  await ligne.first().waitFor({ timeout: 20000 });
  const textes = await ligne.allInnerTexts(),
    net = s => cleDe(s.split('\n')[0]),
    i = Math.max(0, textes.findIndex(t => net(t) === cleDe(l.nom)));
  await ligne.nth(i).click();
  const b = p.locator('.fiche button').filter({ hasText: 'Y être' });
  await b.first().waitFor({ timeout: 20000 });
  await b.first().click();
  await p.waitForTimeout(1200);
  return { rang: i, texte: textes[i]?.replace(/\n/g, ' | ') };
}
for (const l of lieux) {
  const cle = l.cle || cleDe(l.nom);
  if (existsSync(join(dossier, cle + '_2.jpg'))) continue;
  alertes = [];
  const t0 = Date.now();
  try {
    if (!p || faits % 30 === 0) await ouvre();
    faits++;
    const menu = l.genre === 'point' ? null : await parLeMenu(l);
    if (!menu) await p.evaluate(({ x, y, cap }) => { window.__J.pause = false; return window.__J.teleporte(x, y, cap); }, l);
    await pose();
    const m = await p.evaluate(l => {
      const J = window.__J, S = J.joueur, M = J.monde, r = M.routeEn(S.x, S.y, S.z, 3), v = J.voiture?.position, c = J.camera.position;
      const profil = [-8, -4, 0, 4, 8].map(d => +(M.hauteurEn(S.x + Math.cos(S.cap) * d, S.y + Math.sin(S.cap) * d, S.z) - S.z).toFixed(2));
      return { x: +S.x.toFixed(1), y: +S.y.toFixed(1), z: +S.z.toFixed(2), cap: +S.cap.toFixed(3), route: r && { nom: r.r.nom, num: r.r.num, l: r.r.l, n: r.r.n, d: +(+r.d).toFixed(2) }, commune: J.ui.commune, ici: M.communeEn?.(S.x, S.y),
        ecart: Math.round(Math.hypot(S.x - l.x, S.y - l.y)), sol: +(M.solEn(S.x, S.y) - S.z).toFixed(2), profil, camera: v ? +c.distanceTo(v).toFixed(1) : null, haut: v ? +(c.y - v.y).toFixed(1) : null, triangles: J.mesure?.triangles, appels: J.mesure?.appels };
    }, l);
    await p.screenshot({ path: join(dossier, cle + '_1.jpg'), type: 'jpeg', quality: 88, timeout: 60000 });
    await p.evaluate(async ([h, d]) => {
      const J = window.__J, S = J.joueur, c = J.camera;
      J.pause = true;
      await new Promise(r => setTimeout(r, 120));
      const X = S.x - Math.cos(S.cap) * d, Y = S.y - Math.sin(S.cap) * d;
      const z = Math.max(S.z + h, J.monde.solEn(X, Y) + 25);
      J.monde.versScene(X, Y, z, c.position);
      const v = J.monde.versScene(S.x + Math.cos(S.cap) * 18, S.y + Math.sin(S.cap) * 18, S.z);
      c.up.set(0, 1, 0);
      c.lookAt(v);
      c.updateMatrixWorld(true);
      document.body.classList.add('photo-haute');
      if (!document.getElementById('css-photo')) document.head.insertAdjacentHTML('beforeend', '<style id="css-photo">body.photo-haute > *:not(canvas):not(script):not(style){visibility:hidden!important} body.photo-haute > div canvas{visibility:hidden!important}</style>');
      await new Promise(r => setTimeout(r, 500));
    }, [l.h || 80, l.d || 85]);
    await p.screenshot({ path: join(dossier, cle + '_2.jpg'), type: 'jpeg', quality: 88, timeout: 60000 });
    await p.evaluate(() => { document.body.classList.remove('photo-haute'); window.__J.pause = false; });
    appendFileSync(join(dossier, `mesures_${k0}.jsonl`), JSON.stringify({ nom: l.nom, genre: l.genre, cle, s: Math.round((Date.now() - t0) / 1000), menu, ...m, alertes: [...new Set(alertes)].slice(0, 5) }) + '\n');
    console.log(l.nom, Math.round((Date.now() - t0) / 1000) + ' s', JSON.stringify(m.profil), 'ecart', m.ecart, 'camera', m.camera, m.commune, alertes.length ? alertes[0] : '');
  } catch (e) {
    console.log(l.nom, 'ECHEC', e.message.split('\n')[0]);
    await p?.screenshot({ path: join(dossier, cle + '_echec.jpg'), type: 'jpeg', quality: 80, timeout: 30000 }).catch(() => {});
    appendFileSync(join(dossier, `mesures_${k0}.jsonl`), JSON.stringify({ nom: l.nom, genre: l.genre, cle, echec: e.message.split('\n')[0], alertes: [...new Set(alertes)].slice(0, 5) }) + '\n');
    p = null;
  }
}
await nav.close();
