// Ce que partagent les essais de Risques 66 dans un vrai navigateur : ouvrir la page, l'attendre, la photographier, lire l'image.
import { mkdirSync } from 'node:fs';
const { chromium } = await import(process.env.PLAYWRIGHT ? process.env.PLAYWRIGHT + '/index.mjs' : 'playwright');
export async function ouvre(url, dos) {
  mkdirSync(dos, { recursive: true });
  const nav = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  let rate = 0; const dit = (ok, t) => { console.log(ok ? 'ok   ' : 'RATÉ ', t); if (!ok) rate++; return ok; };
  /** Une page dont l'affichage s'arrête à la demande : sans carte graphique, il occupe tout et le calcul n'avance plus. */
  async function page(q, taille = { width: 1440, height: 900 }, o = {}) {
    const p = await nav.newPage({ viewport: taille, ...o }); p.err = []; p.setDefaultTimeout(180000);
    p.on('pageerror', e => p.err.push(String(e))); p.on('console', m => { if (m.type() === 'error' && !/p\.jpg|ERR_FAILED|429/.test(m.text())) p.err.push(m.text()); });
    await p.addInitScript(() => { const raf = window.requestAnimationFrame.bind(window), garde = []; window.requestAnimationFrame = f => raf(t => (window.__gel ? garde.push(f) : f(t))); window.__degel = () => { window.__gel = false; for (const f of garde.splice(0)) raf(f); }; });
    await p.goto(`${url}risques/?${q}`, { waitUntil: 'domcontentloaded' });
    return p;
  }
  /** L'outil prêt et l'affichage arrêté. */
  const prete = async p => { await p.waitForFunction(() => window.__outil || window.__erreur, null, { timeout: 300000, polling: 500 }).catch(() => p.err.push('la page ne démarre pas')); await p.evaluate(() => { window.__gel = true; }); };
  /** Fait avancer le monde sans le dessiner. */
  const avance = (p, { u = null, pas = 60, ms = 60000 } = {}) => p.evaluate(async ([u, pas, ms]) => {
    const J = window.__J, R = window.__R, t0 = performance.now();
    if (!J.pas) { window.__degel(); while (performance.now() - t0 < 4000 || (J.monde.enAttente() && performance.now() - t0 < ms * 2)) await new Promise(f => setTimeout(f, 200)); window.__gel = true; return J.monde.enAttente(); } // sans « essai » dans l'adresse, le monde n'avance qu'en dessinant
    window.__gel = true;
    for (let i = 0; performance.now() - t0 < ms; i++) { if (u !== null && R.D) { R.lecture = false; R.t = R.duree * u; } J.dtReel = 0.1; J.pas(0.05, performance.now()); if (i > pas && !J.monde.enAttente()) break; await new Promise(f => setTimeout(f, 5)); }
    return J.monde.enAttente();
  }, [u, pas, ms]);
  /** Avance jusqu'à ce que les blocs soient là, dessine quelques images, arrête, photographie. Rend l'image. */
  async function photo(p, nom, o = {}) {
    const reste = await avance(p, o);
    await p.evaluate(async () => { const J = window.__J, n = J.images, t1 = performance.now(); window.__degel(); while (J.images < n + 4 && performance.now() - t1 < 60000) await new Promise(f => setTimeout(f, 50)); window.__gel = true; });
    await p.waitForTimeout(800);
    const b = await p.screenshot({ path: `${dos}/${nom}.jpg`, type: 'jpeg', quality: 88, timeout: 180000 });
    if (reste) console.log('   ', nom, 'blocs encore attendus :', reste);
    // un bloc introuvable ne lève aucune erreur : sans ce contrôle, un monde sans maisons ni relief fin passait pour bon
    if (/_pres$|^prets_/.test(nom)) { const n = await p.evaluate(() => { const M = window.__J.monde; return [...M.blocs.values(), ...M.legers.values()].filter(b => b.pret).length; }); dit(n > 0, `${nom} : les blocs du monde sont là (${n})`); }
    return b;
  }
  // une page vide pour lire les images : f reçoit { l, h, lis(x, y) → [r, v, b] } et un argument
  let labo = null;
  async function regarde(b, f, arg) {
    labo ||= await nav.newPage();
    return labo.evaluate(async ([b64, code, arg]) => {
      const im = await createImageBitmap(await (await fetch('data:image/jpeg;base64,' + b64)).blob()), c = new OffscreenCanvas(im.width, im.height), g = c.getContext('2d'); g.drawImage(im, 0, 0); const d = g.getImageData(0, 0, im.width, im.height).data, l = im.width;
      return new Function('I', 'arg', `return (${code})(I, arg)`)({ l, h: im.height, lis: (x, y) => { const k = 4 * (Math.round(y) * l + Math.round(x)); return [d[k], d[k + 1], d[k + 2]]; } }, arg);
    }, [b.toString('base64'), f.toString(), arg]);
  }
  /** Les couleurs du danger se voient sur la carte elle-même, hors légende et panneau : part des points bleus (eau) ou orangés. */
  async function colore(p, b, nom, eau = true) {
    const Q = await p.evaluate(() => { const Q = []; for (let y = 4; y < innerHeight; y += 5) for (let x = 4; x < innerWidth; x += 5) if (document.elementFromPoint(x, y)?.id === 'gl') Q.push([x, y]); return Q; });
    const n = await regarde(b, (I, [Q, eau]) => Q.filter(q => { const [r, v, b] = I.lis(...q); return eau ? b > 165 && b > r + 45 && b > v + 18 : r > 150 && r > b + 70; }).length, [Q, eau]);
    dit(n > 60, `${nom} : le danger se voit sur la carte (${n} points sur ${Q.length})`);
  }
  const texte = p => p.evaluate(() => document.querySelector('#r66 .r-corps').innerText.replace(/\n+/g, ' | '));
  /** Lisible : rien ne sort de l'écran, aucun texte sous 14 px, aucune cible trop petite, rien ne recouvre le panneau. */
  async function lisible(p, nom) {
    const D = await p.evaluate(() => {
      const D = [], vu = e => { const b = e.getBoundingClientRect(); return b.width > 0 && b.height > 0 && getComputedStyle(e).visibility !== 'hidden'; };
      if (document.documentElement.scrollWidth > innerWidth) D.push('la page déborde en largeur');
      for (const e of document.querySelectorAll('#r66 *')) {
        if (!vu(e) || e.closest('svg') || e.tagName === 'OPTION' || e.tagName === 'OPTGROUP') continue; const b = e.getBoundingClientRect(), t = [...e.childNodes].some(n => n.nodeType === 3 && n.data.trim());
        if (t && parseFloat(getComputedStyle(e).fontSize) < 14) D.push('texte trop petit : ' + e.textContent.slice(0, 40));
        if (b.left < -1 || b.right > innerWidth + 1) D.push('sort de l’écran : ' + (e.className || e.tagName) + ' ' + e.textContent.slice(0, 30));
        if (/^(BUTTON|SELECT|SUMMARY)$/.test(e.tagName) && (b.height < 43.5 || (e.tagName === 'BUTTON' && b.width < 38))) D.push(`cible trop petite (${Math.round(b.width)} x ${Math.round(b.height)}) : ` + e.textContent.slice(0, 30));
        if (/^(BUTTON|H2|DT|DD|B)$/.test(e.tagName) && e.scrollWidth > e.clientWidth + 2 && e.clientWidth) D.push('texte coupé : ' + e.textContent.slice(0, 40));
      }
      if (/\[object|undefined|NaN|Infinity/.test(document.querySelector('#r66').textContent)) D.push('texte cassé');
      const B = ['.r-bandeau', '.r-panneau', '.r-temps', '.r-legende', '.r-ou', '.r-outils-rang', '.r-menu', '.r-echelle', '.r-mesure', '.r-avis'].map(s => document.querySelector('#r66 ' + s)).filter(e => e && vu(e)), autres = [...document.querySelectorAll('#explore .ex-b, #interface button, #depart')].filter(vu);
      const croise = (a, b) => { const p = a.getBoundingClientRect(), q = b.getBoundingClientRect(); return Math.min(p.right, q.right) - Math.max(p.left, q.left) > 2 && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > 2; };
      B.forEach((a, i) => { for (const b of [...B.slice(i + 1), ...autres]) if (croise(a, b)) D.push(`${a.className} recouvre ${b.id || b.className || b.textContent || b.tagName}`); });
      return [...new Set(D)];
    });
    dit(!D.length, `${nom} : lisible, rien ne se recouvre ${D.slice(0, 6).join(' ;; ')}`);
  }
  const erreurs = (p, nom) => dit(!p.err.length, `${nom} : aucune erreur de page ${[...new Set(p.err)].slice(0, 4).join(' ;; ').slice(0, 900)}`);
  const fin = async (p, nom) => { erreurs(p, nom); await p.close(); };
  /** Lance le calcul par le bouton et attend la fin, décompte du lieu compris. */
  async function calcule(p, nom) {
    const t0 = Date.now(); await p.click('.r-go');
    await p.waitForFunction(() => { const R = window.__R; return R.etat === 'repos' || (R.etat === 'fini' && (R.routes || ['seisme', 'route'].includes(R.risque.id)) && (R.local || R.risque.id === 'route')); }, null, { timeout: 900000, polling: 500 }).catch(() => {});
    const E = await p.evaluate(() => ({ etat: window.__R.etat, message: window.__R.message, local: !!window.__R.local })); if (E.etat !== 'fini') p.err.push('le calcul ne finit pas : ' + JSON.stringify(E));
    console.log(nom, 'calcul fini en', ((Date.now() - t0) / 1000).toFixed(0), 's');
  }
  const danger = async (p, id) => { await p.click('[data-etape=danger]'); if (!(await p.$('[data-risque]'))) await p.getByRole('button', { name: 'Autre danger' }).click(); await p.click(`[data-risque=${id}]`); };
  /** CDC-27 : une légende dans toutes les vues en couleurs, panneau ouvert puis fermé. */
  async function legendes(p, nom, fait) {
    if (await p.$('.r-autres')) await p.click('.r-autres');
    for (const m of await p.evaluate(() => [...document.querySelectorAll('[data-mode]')].map(e => e.dataset.mode))) {
      await p.click(`[data-mode=${m}]`); const R = [];
      for (const ferme of [false, true]) {
        if (ferme) await p.click('.r-plie'); await p.waitForTimeout(150);
        R.push(await p.evaluate(() => { const e = document.querySelector('.r-legende'), b = e.getBoundingClientRect(), d = document.elementFromPoint(b.left + 20, b.top + 14), t = e.innerText.replace(/\n+/g, ' | '); return { vue: b.width > 60 && b.top > 0 && b.bottom <= innerHeight && e.contains(d) && e.querySelectorAll('section').length > 1 && e.querySelectorAll('li').length > 1, t }; }));
        if (ferme) { if (!m.localeCompare('arrivee') || m === 'mmi') await lisible(p, `${nom}, panneau réduit`); await fait?.(m); await p.click('.r-plie'); }
      }
      dit(R.every(r => r.vue), `CDC-27 ${nom}, vue « ${m} », panneau ouvert et fermé : ${R[0].t}`);
    }
  }
  /** Point de l'écran d'un point du terrain. */
  const ecran = (p, x, y) => p.evaluate(([x, y]) => window.__C.projette(x, y), [x, y]);
  /** Touche le terrain par un vrai clic. */
  async function touche(p, x, y) { const q = await ecran(p, x, y); if (!q) return false; await p.mouse.click(q[0], q[1]); return true; }
  const ferme = async () => { await nav.close(); console.log(rate ? `RATÉ : ${rate}` : 'Tout est bon'); process.exit(rate ? 1 : 0); };
  return { nav, dit, page, prete, avance, photo, regarde, colore, texte, lisible, fin, erreurs, calcule, danger, legendes, ecran, touche, ferme };
}
