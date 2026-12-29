// Une longue route à travers le département : node memoire.mjs <url> <dossier> [minutes] [q=N] [tactile]
// Le pilote roule en Fusée, sans rien dessiner (les appels de dessin ne font rien, tout le reste se fait : blocs, envois, trafic), et l'on relève toutes les 20 s la mémoire du programme,
// celle des processus du navigateur, les géométries, les textures, les programmes et les objets. Une machine lente roule au ralenti : au bout de 75 s, une étape
// inachevée est sautée et l'on repart de la ville visée, pour traverser vraiment tout le département. À la fin on revient au point de départ : si quelque chose fuit, ce lieu pèse plus lourd qu'au début.
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT || '/home/alex/projets/customs-toolbox-transport/node_modules/playwright');
const [url, dossier, ...A] = process.argv.slice(2),
  minutes = +(A.find(a => /^\d+$/.test(a)) || 10),
  q = (A.find(a => a.startsWith('q=')) || 'q=2').slice(2),
  tactile = A.includes('tactile');
mkdirSync(dossier, { recursive: true });
const DEPART = [620736, 6156615, 2.0]; // Font-Romeu
const ETAPES = [['Villefranche', 648012, 6165461], ['Perpignan', 691280, 6177917], ['Canet', 703158, 6177934], ['Collioure', 706936, 6158493], ['Céret', 680300, 6154600], ['Thuir', 679600, 6170500], ['Salses', 693346, 6193362], ['Canohès', 686576, 6172664]]; // prettier-ignore

const nav = await chromium.launch({
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-dev-shm-usage', '--enable-precise-memory-info', '--js-flags=--expose-gc', '--autoplay-policy=no-user-gesture-required'],
});
const ctx = await nav.newContext({ viewport: { width: 640, height: 360 }, hasTouch: tactile, isMobile: tactile }),
  p = await ctx.newPage(),
  err = new Map();
const note = t => err.set(t.slice(0, 220), (err.get(t.slice(0, 220)) || 0) + 1);
p.on('pageerror', e => note('page : ' + e.message));
p.on('console', m => (m.type() === 'error' || m.type() === 'warning') && note(m.text()));
await p.addInitScript(() => {
  const P = WebGL2RenderingContext.prototype,
    ext = P.getExtension;
  for (const n of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) P[n] = () => {};
  // taille de chaque texture, pour relire les planches de panneaux à la fin
  const range = P.texStorage2D;
  P.texStorage2D = function (cible, niveaux, format, w, h) {
    const t = cible === this.TEXTURE_2D && this.getParameter(this.TEXTURE_BINDING_2D);
    if (t) t.taille = [w, h, niveaux];
    return range.call(this, cible, niveaux, format, w, h);
  };
  P.getExtension = function (n) {
    const e = ext.call(this, n);
    return n === 'WEBGL_multi_draw' && e ? { multiDrawArraysWEBGL() {}, multiDrawElementsWEBGL() {} } : e;
  };
});
/** Mémoire vive des processus du navigateur, en Mo. */
function processus() {
  const o = { page: 0, carte: 0 };
  try {
    for (const l of execFileSync('ps', ['-eo', 'rss,args'], { encoding: 'utf8', maxBuffer: 1e8 }).split('\n')) {
      const mo = parseInt(l) / 1024;
      if (/--type=renderer/.test(l)) o.page += mo;
      else if (/--type=gpu-process/.test(l)) o.carte += mo;
    }
  } catch {
    /* pas de ps ici */
  }
  return { page: Math.round(o.page), carte: Math.round(o.carte) };
}
const releve = async () => {
  const m = await p.evaluate(async () => {
    const J = window.__J,
      I = J.renderer.info;
    window.gc?.();
    await new Promise(r => setTimeout(r, 300));
    window.gc?.();
    let objets = 0;
    J.scene.traverse(() => objets++);
    return { tas: Math.round(performance.memory.usedJSHeapSize / 1e6), géométries: I.memory.geometries, textures: I.memory.textures, programmes: I.programs.length, objets, blocs: J.monde.blocs.size, légers: J.monde.legers.size, estimée: Math.round((J.mesure.memoire || 0) / 1e6), trafic: J.trafic?.vehicules?.length };
  });
  return { ...m, ...processus() };
};
const pret = () => p.waitForFunction(() => window.__J.monde.enAttente() === 0 && !window.__J.objets?.tuiles?.enAttente?.(), null, { timeout: 180000 }).catch(() => note('attente trop longue'));

await p.goto(`${url}jeu/?x=${DEPART[0]}&y=${DEPART[1]}&cap=${DEPART[2]}&essai=1&q=${q}`, { waitUntil: 'load', timeout: 120000 });
await p.waitForFunction(() => window.__pret || window.__erreur, null, { timeout: 300000 });
await p.waitForFunction(() => window.__J.reseau?.pret, null, { timeout: 60000 });
await pret();
await p.waitForTimeout(8000);
const debut = await releve();
console.log('au départ     ' + JSON.stringify(debut));
await p.evaluate(() => {
  const J = window.__J,
    S = J.joueur,
    M = (window.__m = { km: 0, js: [], vus: new Set(), x: S.x, y: S.y });
  J.monde.surDecharge(b => M.vus.add(b.cle));
  setInterval(() => {
    const d = Math.hypot(S.x - M.x, S.y - M.y);
    if (d < 400) M.km += d / 1000; // un saut n'est pas de la route
    M.x = S.x;
    M.y = S.y;
  }, 200);
});
// Les planches de panneaux partent vers la carte par bandes : chacune doit y être arrivée entière (fond opaque partout, jusqu'au plus petit niveau)
const bilan = { vérifiées: 0, trouées: 0, exemples: [] };
async function planches() {
  const R = await p.evaluate(() => {
    const r = window.__J.renderer,
      gl = r.getContext(),
      vues = new Set(),
      R = { vérifiées: 0, trouées: 0, tailles: [] };
    window.__J.scene.traverse(o => { for (const m of [].concat(o.material || [])) if (m.map?.isDataTexture && !m.map.image.data) vues.add(m.map); });
    const cadre = gl.createFramebuffer();
    for (const t of vues) {
      const g = r.properties.get(t).__webglTexture;
      if (!g?.taille) continue;
      const [w, h, n] = g.taille;
      let manque = 0;
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, cadre);
      for (const k of [0, n - 1]) {
        const a = Math.max(1, w >> k), b = Math.max(1, h >> k), px = new Uint8Array(a * b * 4);
        gl.framebufferTexture2D(gl.READ_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, g, k);
        gl.readPixels(0, 0, a, b, gl.RGBA, gl.UNSIGNED_BYTE, px);
        for (let i = 3; i < px.length; i += 4) if (px[i] < 250) manque++;
      }
      R.vérifiées++;
      if (manque) R.trouées++;
      R.tailles.push(`${w}x${h}${manque ? ' : ' + manque + ' pixels vides' : ''}`);
    }
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
    gl.deleteFramebuffer(cadre);
    r.resetState();
    return R;
  });
  bilan.vérifiées += R.vérifiées;
  bilan.trouées += R.trouées;
  bilan.exemples = [...new Set([...bilan.exemples, ...R.tailles])].slice(0, 12);
}
let k = -1,
  sur = 0,
  debutEtape = 0;
const L = [], t0 = Date.now();
async function suivante() {
  if (k >= 0) await planches();
  if (k >= 0 && (await p.evaluate(([, x, y]) => Math.hypot(window.__J.joueur.x - x, window.__J.joueur.y - y) > 600, ETAPES[k]))) {
    await p.evaluate(async ([, x, y]) => { window.__J.auto.arrete(); await window.__J.teleporte(x, y); }, ETAPES[k]);
    await pret();
  }
  debutEtape = Date.now();
  k = (k + 1) % ETAPES.length;
  const [nom, x, y] = ETAPES[k],
    ok = await p.evaluate(async ([nom, x, y]) => !!(await window.__J.auto.lance({ allure: 'fusee', rapide: true, destination: { nom, x, y } })), [nom, x, y]);
  console.log(`   vers ${nom}${ok ? '' : ' : le pilote refuse'}`);
}
while (Date.now() - t0 < minutes * 60000) {
  if (Date.now() - debutEtape > 75000 || !(await p.evaluate(() => window.__J.auto.actif))) await suivante();
  await p.waitForTimeout(5000);
  if (++sur % 4) continue;
  const e = await p.evaluate(() => {
    const J = window.__J, M = window.__m;
    return { km: +M.km.toFixed(1), kmh: Math.round(J.joueur.v * 3.6), quittés: M.vus.size, images: J.images };
  });
  const m = { s: Math.round((Date.now() - t0) / 1000), ...e, ...(await releve()) };
  L.push(m);
  console.log(JSON.stringify(m));
}
await p.evaluate(async ([x, y, cap]) => {
  window.__J.auto.arrete();
  await window.__J.teleporte(x, y, cap);
}, DEPART);
await p.waitForTimeout(4000);
await pret();
await p.waitForTimeout(12000);
const fin = await releve();
console.log('planches de panneaux : ' + JSON.stringify(bilan));
console.log('au même lieu, avant : ' + JSON.stringify(debut));
console.log('au même lieu, après : ' + JSON.stringify(fin));
const moitie = L.slice(L.length >> 1), premiere = L.slice(0, L.length >> 1), moy = (T, c) => Math.round(T.reduce((s, m) => s + m[c], 0) / (T.length || 1));
console.log('moyennes, première moitié puis seconde : ' + ['tas', 'page', 'carte', 'géométries', 'textures', 'programmes', 'objets'].map(c => `${c} ${moy(premiere, c)} → ${moy(moitie, c)}`).join(' | '));
console.log(`${L.at(-1)?.km} km, ${L.at(-1)?.quittés} blocs quittés, ${L.at(-1)?.images} images`);
for (const [t, n] of err) console.log(`   alerte x${n} : ${t}`);
writeFileSync(join(dossier, 'memoire.json'), JSON.stringify({ debut, fin, L, alertes: [...err] }, null, 1));
await nav.close();
