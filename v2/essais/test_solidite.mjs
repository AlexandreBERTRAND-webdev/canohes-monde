// Ce qui ferait planter ou figer une vraie partie : node v2/essais/test_solidite.mjs <adresse du jeu> <dossier des captures> [stockage reseau coupures image arrivees appareil longue]
// Sans nom de partie : toutes. Le jeu passe par un petit relais local qui sait perdre, couper ou ralentir un fichier. Le navigateur n'a pas Internet ; le relais va chercher lui-même les blocs rangés sur un autre site.
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT || '/home/alex/projets/customs-toolbox-transport/node_modules/playwright');
const [amont, dossier, ...choix] = process.argv.slice(2);
mkdirSync(dossier, { recursive: true });
const veut = n => !choix.length || choix.includes(n);
const attends = ms => new Promise(r => setTimeout(r, ms));
let echecs = 0;
const verifie = (nom, ok, detail = '') => {
  if (!ok) echecs++;
  console.log(`${ok ? 'bon  ' : 'RATÉ '} ${nom}${detail !== '' ? ' : ' + (typeof detail === 'string' ? detail : JSON.stringify(detail)) : ''}`);
};

// ── relais : regles = [[expression, 'absent' | 'coupe' | 'muet' | 'refuse'], ...], la première qui convient s'applique ──
let regles = [],
  coupeUneFois = null; // expression : ces fichiers sont coupés au milieu à leur première demande, et seulement à celle-là
const dejaCoupes = new Set();
const demandes = []; // [adresse, heure]
let bases = []; // de blocs.json
const relais = createServer(async (q, r) => {
  let regle = regles.find(([e]) => e.test(q.url))?.[1];
  const chemin = q.url.split('?')[0];
  if (!regle && coupeUneFois?.test(chemin) && !dejaCoupes.has(chemin)) {
    dejaCoupes.add(chemin);
    regle = 'coupe';
  }
  demandes.push([q.url, Date.now()]);
  const ailleurs = chemin.match(/^\/ailleurs(\d+)\/(.*)$/);
  if (regle === 'refuse') return q.socket.destroy();
  if (regle === 'absent') return r.writeHead(404, { 'cache-control': 'no-store' }).end();
  try {
    const rep = await fetch(ailleurs ? bases[ailleurs[1]] + ailleurs[2] : new URL(q.url, amont));
    let corps = Buffer.from(await rep.arrayBuffer());
    if (chemin === '/blocs.json') {
      // blocs rangés sur un autre site (essai.yml, « ligne ») : ils passent aussi par ici, sinon ils échappent aux coupures et le navigateur, privé d'Internet, ne les a jamais
      const t = JSON.parse(corps);
      bases = t.bases;
      t.bases = bases.map((b, k) => (/^https?:/.test(b) ? `ailleurs${k}/` : b));
      corps = Buffer.from(JSON.stringify(t));
    }
    r.writeHead(rep.status, { 'content-type': rep.headers.get('content-type') || 'application/octet-stream', 'content-length': corps.length, 'cache-control': 'no-store' });
    if (!regle) return r.end(corps);
    r.write(corps.subarray(0, corps.length >> 1)); // coupé en route, ou plus rien après la moitié
    if (regle === 'coupe') setTimeout(() => q.socket.destroy(), 50);
  } catch {
    q.socket.destroy();
  }
});
await new Promise(r => relais.listen(0, '127.0.0.1', r));
const adresse = `http://127.0.0.1:${relais.address().port}/`;
const nombreDemandes = (e, depuis) => demandes.filter(([u, t]) => e.test(u) && t >= depuis).length;

const nav = await chromium.launch({
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-dev-shm-usage', '--js-flags=--expose-gc', '--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1'],
});
const contexte = (o = {}) => nav.newContext({ viewport: { width: 1180, height: 820 }, hasTouch: true, isMobile: true, reducedMotion: 'reduce', ...o });
const CANOHES = 'x=686576&y=6172664&cap=0.6';
/** Ouvre le jeu et attend qu'il soit prêt ou en erreur. */
async function ouvre(ctx, parametres = '', { attendu = true, delai = 240000 } = {}) {
  const p = await ctx.newPage();
  p.erreurs = [];
  p.on('pageerror', e => p.erreurs.push(e.message.slice(0, 200)));
  await p.goto(`${adresse}jeu/?${parametres}`, { waitUntil: 'load', timeout: 120000 }).catch(() => {});
  const t0 = Date.now();
  await p.waitForFunction(() => window.__pret || window.__erreur, null, { timeout: delai, polling: 300 }).catch(() => {});
  p.duree = Math.round((Date.now() - t0) / 1000);
  if (attendu) await p.evaluate(() => window.__J?.renderer?.setPixelRatio(0.3)).catch(() => {});
  return p;
}
const etat = p =>
  p.evaluate(() => {
    const J = window.__J,
      S = J?.joueur || {};
    return { pret: !!window.__pret, erreur: window.__erreur, x: Math.round(S.x), y: Math.round(S.y), z: Math.round(S.z * 10) / 10, mode: S.mode, niveau: J?.qualite?.niveau, vmax: J?.options?.vmax, pannes: J?.pannes?.size };
  });
const attend = async (p, f, delai = 30000, arg = null) => {
  try {
    await p.waitForFunction(f, arg, { timeout: delai, polling: 200 });
    return true;
  } catch {
    return false;
  }
};
const image = (p, nom) => p.screenshot({ path: join(dossier, nom + '.png'), timeout: 120000 }).catch(e => console.log('   capture', nom, e.message.split('\n')[0]));
/** Avance de n secondes de jeu sans dessiner, avec tous les modules. Rend la main au navigateur entre deux tranches, pour que les blocs arrivent. */
const avance = (p, n) =>
  p.evaluate(async n => {
    const J = window.__J;
    let t = (J.tEssai ||= performance.now());
    J.perdu = J.pause = true; // le jeu ne dessine ni n'avance plus tout seul
    J.dtReel = 0.05;
    for (let k = 0, garde = performance.now(); k < n * 20 && performance.now() - garde < n * 1000 + 20000; k++) {
      t += 50;
      J.pas(0.05, t);
      if (J.auto.attente === 'chargement') k--; // le temps du chargement ne compte pas
      if (k % 4 === 0 || J.auto.attente === 'chargement') await new Promise(r => setTimeout(r, 0));
    }
    J.tEssai = t;
    return { kmh: Math.round(J.joueur.v * 3.6), auto: J.auto.actif, attente: J.auto.attente };
  }, n);
async function etape(nom, f) {
  try {
    await f();
  } catch (e) {
    verifie(nom, false, e.message.split('\n')[0]);
  }
  regles = [];
}

// ── 1. mémoire de l'appareil ──
if (veut('stockage')) {
  await etape('rouvrir avec les choix gardés', async () => {
    const ctx = await contexte(),
      p = await ouvre(ctx, CANOHES + '&essai=1&accueil=1');
    await p.click('#accueil .carte-choix.fusee');
    await attend(p, () => window.__J.auto.actif, 60000);
    await p.evaluate(() => {
      const J = window.__J,
        S = J.joueur;
      localStorage.setItem('vehicule', '"bus"');
      localStorage.setItem('maison', JSON.stringify({ x: S.x, y: S.y, cap: S.cap, ou: 'Canohès' }));
      localStorage.setItem('options', JSON.stringify({ vmax: 130, qualite: 0, heure: 19, commande: 'volant', gazAuto: true, trafic: true, son: false }));
    });
    await p.close();
    const q = await ouvre(ctx, CANOHES);
    verifie('deuxième ouverture, choix gardés', (await etat(q)).pret && !q.erreurs.length, { s: q.duree, ...(await etat(q)), erreurs: q.erreurs });
    verifie('« Comme avant » sur le dernier choix', await q.locator('#accueil .carte-choix.fusee.dernier').isVisible());
    await image(q, 'solidite-rouvert');
    await q.click('#accueil .dernier');
    verifie('et la partie repart', await attend(q, () => window.__J.ui.enJeu && window.__J.auto.actif && window.__J.joueur.vehicule === 'bus', 60000));
    await ctx.close();
  });
  const ABIMES = {
    'valeurs illisibles': Object.fromEntries(['options', 'maison', 'choix', 'vehicule', 'allure', 'communes', 'etoiles', 'medailles', 'exploits', 'missions', 'niveauConseil', 'niveauPerdu', 'theme'].map(k => [k, '{"a":'])),
    'mauvais genres': { options: '[1]', maison: '{"x":null}', choix: '12', vehicule: '{}', allure: '9', communes: '5', etoiles: '{}', medailles: '"abc"', exploits: 'true', missions: '{"a":1}', niveauConseil: '99', niveauPerdu: '3', theme: '4', tempsLibre: 'abc' },
    'réglages fous': { options: '{"vmax":"abc","qualite":7,"heure":"soir","commande":"pied","aide":"oui","gazAuto":3,"trafic":null}', maison: '{"x":1e9,"y":-5,"cap":"nord"}', vmax: '200' },
  };
  for (const [nom, valeurs] of Object.entries(ABIMES))
    await etape(nom, async () => {
      const ctx = await contexte();
      await ctx.addInitScript(v => Object.entries(v).forEach(([k, q]) => localStorage.setItem(k, q)), valeurs);
      const p = await ouvre(ctx, CANOHES),
        e = await etat(p);
      verifie('mémoire abîmée, ' + nom, e.pret && !p.erreurs.length && !e.pannes && e.vmax === 90 && [0, 1].includes(e.niveau), { ...e, erreurs: p.erreurs });
      const m = await p.evaluate(() => (window.__J.ui.fiche({ id: 'canohes', nom: 'Canohès', x: 686223, y: 6172821 }), document.querySelectorAll('.voile').length));
      verifie('   une fiche s’ouvre', m > 0);
      await ctx.close();
    });
  await etape('stockage refusé', async () => {
    const ctx = await contexte();
    await ctx.addInitScript(() => {
      for (const k of ['localStorage', 'sessionStorage']) Object.defineProperty(window, k, { get: () => { throw new DOMException('refusé', 'SecurityError'); } }); // prettier-ignore
    });
    const p = await ouvre(ctx, CANOHES),
      e = await etat(p);
    verifie('navigation privée, mémoire refusée', e.pret && !p.erreurs.length && !e.pannes, { ...e, erreurs: p.erreurs });
    await p.click('#accueil .carte-choix.conduis');
    verifie('   la partie commence', await attend(p, () => window.__J.ui.enJeu, 20000) && !p.erreurs.length, p.erreurs);
    await ctx.close();
  });
}

// ── 2. réseau ──
if (veut('coupures')) {
  /** Ce qu'un enfant voit et utilise : façades, sols, routes, arbres, meubles de rue, réseau du pilote, villages, véhicules, piétons. */
  const complet = p =>
    p.evaluate(() => {
      const J = window.__J,
        U = J.uniformesBati || {},
        grand = t => !!t && t.image.width > 1;
      return {
        pannes: [...J.pannes.keys()].length,
        facades: ['tMat', 'tTravC', 'tTravM', 'tTravN'].filter(k => !grand(U[k]?.value)),
        sols: grand(J.nature?.sols),
        roche: grand(J.nature?.roche),
        arbres: !!J.nature?.photo,
        meubles: !!J.objets?.lots,
        lointain: !!J.lointain?.zones,
        reseau: !!J.reseau?.pret,
        lieux: J.lieux?.length || 0,
        communes: /Canohès/.test(document.body.innerText),
        style: getComputedStyle(document.documentElement).getPropertyValue('--encre') !== '',
        police: [...document.fonts].some(f => /Baloo/.test(f.family) && f.status === 'loaded'),
      };
    });
  const manque = e => [...(e.pannes ? ['modules en panne'] : []), ...e.facades, ...['sols', 'roche', 'arbres', 'meubles', 'lointain', 'reseau'].filter(k => !e[k]), ...(e.lieux < 40 ? ['lieux'] : []), ...['communes', 'style', 'police'].filter(k => !e[k])];
  await etape('chaque fichier coupé une fois', async () => {
    dejaCoupes.clear();
    coupeUneFois = /\.(bin|webp|jpg|png|json|glb|woff2|js|css)(\?|$)/;
    const ctx = await contexte(),
      t0 = Date.now(),
      p = await ouvre(ctx, CANOHES + '&essai=1&q=1&mode=conduis');
    await attend(p, () => window.__J.reseau?.pret, 60000);
    await attends(15000); // véhicules et piétons arrivent une fois le jeu affiché
    const e = await complet(p),
      m = manque(e);
    verifie('chaque fichier coupé une fois : rien ne manque', (await etat(p)).pret && !m.length && !p.erreurs.length, { s: p.duree, coupes: dejaCoupes.size, manque: m, lieux: e.lieux, erreurs: p.erreurs });
    const seuls = [...dejaCoupes].filter(u => demandes.filter(([v, t]) => t >= t0 && v.split('?')[0] === u).length < 2);
    verifie('   chaque fichier coupé a été redemandé', !seuls.length, seuls.slice(0, 12));
    await image(p, 'solidite-coupures');
    coupeUneFois = null;
    await ctx.close();
  });
  // connexion perdue pendant quarante secondes, à deux moments du chargement : on attend, on le dit, et tout arrive
  for (const [quand, delai] of [['dès le début', 700], ['pendant que le monde se construit', 9000]]) // prettier-ignore
    await etape('connexion perdue ' + quand, async () => {
      const ctx = await contexte(),
        ouverture = attends(delai).then(() => (regles = [[/./, 'refuse']]));
      const p = await ouvre(ctx, CANOHES + '&essai=1&q=1&mode=conduis', { attendu: false, delai: delai + 32000 });
      await ouverture;
      const deja = (await etat(p)).pret,
        dit = deja ? '' : await p.innerText('#etape');
      if (!deja) verifie(`connexion perdue ${quand} : un mot et « Réessayer »`, /Internet/.test(dit) && (await p.locator('#recharge').isVisible()), dit);
      await image(p, 'solidite-perdue-' + delai);
      await attends(8000);
      regles = [];
      const ok = await attend(p, () => window.__pret, 240000);
      await attend(p, () => window.__J.reseau?.pret, 60000);
      await attends(15000);
      const e = await complet(p),
        s = await p.evaluate(() => { const J = window.__J, S = J.joueur; return { bloc: !!J.monde.blocEn(S.x, S.y), route: !!J.monde.routeEn(S.x, S.y, S.z, 3) }; }); // prettier-ignore
      verifie(`   puis revenue : le jeu est complet, sur la route`, ok && !manque(e).length && s.bloc && s.route && !p.erreurs.length, { deja, manque: manque(e), ...s, erreurs: p.erreurs });
      await image(p, 'solidite-revenue-' + delai);
      await ctx.close();
    });
  await etape('façades, sols et routes longtemps hors d’atteinte', async () => {
    const e0 = /bati\/|sols|textures\/routes/;
    regles = [[e0, 'refuse']];
    const ctx = await contexte(),
      p = await ouvre(ctx, CANOHES + '&essai=1&q=1&mode=conduis');
    let e = await complet(p);
    verifie('images absentes : on joue avec des couleurs simples', (await etat(p)).pret && !e.pannes && !p.erreurs.length, { s: p.duree, facades: e.facades, sols: e.sols, erreurs: p.erreurs });
    await image(p, 'solidite-couleurs-simples');
    regles = [];
    const ok = await attend(p, () => ['tMat', 'tTravC', 'tTravM', 'tTravN'].every(k => window.__J.uniformesBati[k].value.image.width > 1) && window.__J.nature.sols.image.width > 1, 90000);
    await attends(4000);
    e = await complet(p);
    verifie('   connexion revenue : façades et sols arrivent en pleine partie', ok && !p.erreurs.length, { manque: manque(e), erreurs: p.erreurs });
    await image(p, 'solidite-couleurs-revenues');
    await ctx.close();
  });
}
async function lieuRepare() {
  const ctx = await contexte(),
    p = await ouvre(ctx, CANOHES + '&essai=1&q=0');
  await attend(p, () => window.__J.reseau.pret, 60000);
  const va = () =>
    p.evaluate(async ([x, y]) => {
      const J = window.__J,
        t0 = performance.now();
      const rend = await J.teleporte(x, y);
      const S = J.joueur;
      return { rend, s: Math.round((performance.now() - t0) / 1000), bloc: !!J.monde.blocEn(S.x, S.y), route: !!J.monde.routeEn(S.x, S.y, S.z, 1), echecs: J.monde.echecs(x, y), x: Math.round(S.x), y: Math.round(S.y) };
    }, [621000, 6155000]);
  regles = [[/310_3077\/d\.bin/, 'absent']];
  const a = await va();
  regles = [];
  const b = await va();
  verifie('lieu raté plusieurs fois, puis réparé : « Y être » pose sur la route', !a.bloc && b.bloc && b.route, { rate: a, repare: b });
  verifie('   aucune erreur', !p.erreurs.length, p.erreurs);
  await ctx.close();
}
if (choix.includes('reprise')) await etape('lieu raté puis réparé', lieuRepare); // seul, pour aller vite
if (veut('reseau')) {
  await etape('le programme ne vient pas', async () => {
    regles = [[/\/jeu-\w+\.js/, 'refuse']];
    const ctx = await contexte(),
      p = await ouvre(ctx, CANOHES + '&essai=1', { attendu: false, delai: 30000 });
    verifie('programme absent : un mot et « Réessayer »', await attend(p, () => !!document.getElementById('recharge'), 5000), await p.innerText('#etape'));
    await image(p, 'solidite-sans-programme');
    regles = [];
    await p.click('#recharge');
    verifie('   « Réessayer » relance le jeu', await attend(p, () => window.__pret, 240000));
    await ctx.close();
  });
  await etape('coupure pendant le chargement', async () => {
    regles = [[/blocs\.json|arbres\.bin|lointain|matieres/, 'refuse']];
    setTimeout(() => (regles = []), 5000);
    const ctx = await contexte(),
      p = await ouvre(ctx, CANOHES + '&essai=1&q=1');
    verifie('coupure de cinq secondes au chargement', (await etat(p)).pret && !p.erreurs.length, { s: p.duree, erreurs: p.erreurs });
    await ctx.close();
  });
  await etape('plus d’internet au départ', async () => {
    regles = [[/blocs\.json/, 'refuse']];
    const ctx = await contexte(),
      p = await ouvre(ctx, CANOHES + '&essai=1', { attendu: false, delai: 60000 });
    verifie('blocs.json hors d’atteinte : message en français', /Internet/.test(await p.innerText('#etape')), await p.innerText('#etape'));
    await image(p, 'solidite-sans-internet');
    await ctx.close();
  });
  await etape('décor absent', async () => {
    regles = [[/arbres\.bin|p\.jpg|n\.bin|l\.bin|lieux\.json|pietons|\.glb/, 'absent']];
    const ctx = await contexte(),
      p = await ouvre(ctx, CANOHES + '&essai=1&q=1&mode=conduis');
    const e = await etat(p);
    verifie('arbres, photos, n.bin, l.bin, lieux et modèles absents : on joue', e.pret, { s: p.duree, ...e, erreurs: p.erreurs });
    const t0 = Date.now();
    await avance(p, 20);
    await attends(Math.max(0, 20000 - (Date.now() - t0)));
    const n = [/n\.bin/, /l\.bin/, /p\.jpg/].map(r => nombreDemandes(r, t0));
    verifie('   sans boucle folle', n.every(q => q < 60), 'n.bin, l.bin, p.jpg demandés en 20 s : ' + n.join(', '));
    await p.evaluate(() => (window.__J.perdu = false));
    await attends(4000);
    await image(p, 'solidite-sans-decor');
    await ctx.close();
  });
  // le bloc d'un village rate plusieurs fois, puis la connexion revient : l'enfant touche de nouveau « Y être », il faut attendre le bloc et poser la voiture sur la route
  await etape('lieu raté puis réparé', lieuRepare);
  for (const [mot, regle, patience] of [['absent (404)', 'absent', 45], ['coupé en route', 'coupe', 45], ['muet après la moitié', 'muet', 70]]) // prettier-ignore
    await etape('d.bin ' + mot, async () => {
      const ctx = await contexte(),
        p = await ouvre(ctx, CANOHES + '&essai=1&q=1');
      const cible = await p.evaluate(() => {
        const M = window.__J.monde,
          [i, j] = M.cle(window.__J.joueur.x, window.__J.joueur.y).split('_').map(Number);
        for (let r = 1; r < 9; r++) for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) { const c = i + a + '_' + (j + b); if (M.existe(c) && !M.blocs.has(c)) return c; } // prettier-ignore
        return null;
      });
      const e = new RegExp(cible + '/d\\.bin'),
        [ix, iy] = cible.split('_').map(Number),
        t0 = Date.now();
      regles = [[e, regle]];
      // la voiture entre dans le bloc qui ne vient pas
      await p.evaluate(([x, y]) => Object.assign(window.__J.joueur, { x, y, v: 8, z: window.__J.monde.solEn(x, y) }), [ix * 2000 + 1000, iy * 2000 + 1000]);
      await avance(p, 15);
      await attends(Math.max(0, 25000 - (Date.now() - t0)));
      const s = await p.evaluate(() => {
        const J = window.__J,
          S = J.joueur,
          sol = J.monde.solEn(S.x, S.y);
        return { bloc: !!J.monde.blocEn(S.x, S.y), sous: Math.round((S.z - sol) * 10) / 10, leger: J.monde.legers.has(J.monde.cle(S.x, S.y)) };
      });
      const n = nombreDemandes(e, t0);
      verifie(`d.bin ${mot} : la voiture reste posée sur le sol`, !s.bloc && Math.abs(s.sous) < 2, s);
      verifie('   réessais raisonnables', n >= 1 && n <= 6, n + ' demandes en 25 s');
      regles = [];
      const t1 = Date.now();
      for (let k = 0; k < patience && !(await p.evaluate(() => window.__J.monde.pret(window.__J.joueur.x, window.__J.joueur.y))); k++) await avance(p, 1), await attends(700);
      verifie('   le bloc arrive une fois réparé', await p.evaluate(() => !!window.__J.monde.blocEn(window.__J.joueur.x, window.__J.joueur.y)), Math.round((Date.now() - t1) / 1000) + ' s');
      verifie('   aucune erreur', !p.erreurs.length, p.erreurs);
      await ctx.close();
    });
  await etape('hors connexion', async () => {
    const ctx = await contexte(),
      p = await ouvre(ctx, CANOHES + '&essai=1&q=1'),
      avant = await etat(p);
    regles = [[/./, 'refuse']];
    await ctx.setOffline(true);
    const t0 = Date.now();
    await p.evaluate(() => { const l = { id: 'loin', nom: 'Font-Romeu', x: 621000, y: 6155000, icone: 'ville', enfant: 'On y va ?' }; window.__J.ui.fiche(l); }); // prettier-ignore
    await p.locator('#f-fiche .or').click();
    verifie('« Y être » sans connexion : on reste', (await attend(p, () => !document.getElementById('rideau') && !window.__J.fige, 40000)) && Math.abs((await etat(p)).x - avant.x) < 80, { s: Math.round((Date.now() - t0) / 1000), ...(await etat(p)) });
    const mot = () => p.evaluate(() => { const a = window.__J.ui.H.annonce; return a.hidden ? '' : a.textContent; }); // prettier-ignore
    await attend(p, () => /Internet/.test(window.__J.ui.H.annonce.textContent) && !window.__J.ui.H.annonce.hidden, 4000);
    const dit = await mot();
    verifie('   un mot le dit', /Internet/.test(dit), dit || 'aucun mot affiché');
    await p.evaluate(() => (window.__J.perdu = window.__J.pause = true)); // image arrêtée : la capture se fait pendant que le mot est là
    await image(p, 'solidite-hors-connexion');
    await p.evaluate(() => window.__J.auto.lance({ allure: 'fusee' }));
    const e = await avance(p, 30).catch(x => x.message);
    verifie('   le pilote attend sans tomber', !p.erreurs.length, { e, erreurs: p.erreurs });
    regles = [];
    await ctx.setOffline(false);
    await p.evaluate(() => dispatchEvent(new Event('online')));
    let ok = false;
    for (let k = 0; k < 25 && !ok; k++) {
      await avance(p, 1);
      await attends(500);
      ok = await p.evaluate(() => window.__J.monde.pret(window.__J.joueur.x, window.__J.joueur.y) && window.__J.monde.enAttente(500) === 0);
    }
    verifie('   connexion revenue : le monde arrive', ok);
    await ctx.close();
  });
}

// ── 3. image, écran, doigts, retour ──
if (veut('image')) {
  await etape('image perdue', async () => {
    const ctx = await contexte(),
      p = await ouvre(ctx, CANOHES + '&q=1');
    await p.evaluate(() => localStorage.setItem('options', '{"qualite":2}'));
    const avant = await etat(p);
    const perd = () => p.evaluate(() => window.__J.renderer.getContext().getExtension('WEBGL_lose_context').loseContext()).catch(() => {});
    for (let k = 1; k <= 4; k++) {
      await perd();
      await attends(400);
      if (k === 1) await image(p, 'solidite-image-perdue');
      if (k === 4) break;
      await attends(2500);
      await p.waitForFunction(() => window.__pret || window.__erreur, null, { timeout: 240000 });
      if (k > 1) continue;
      const e = await etat(p),
        c = await p.evaluate(() => [localStorage.getItem('niveauConseil'), JSON.parse(localStorage.getItem('options')).qualite]);
      verifie('image perdue : le jeu revient au même endroit, plus léger', e.pret && Math.hypot(e.x - avant.x, e.y - avant.y) < 60 && e.niveau === 0 && c[1] === 0, { ...e, c });
    }
    verifie('image perdue quatre fois de suite : on ne recommence pas sans fin', await p.evaluate(() => /fatiguée/.test(document.getElementById('perte')?.textContent)));
    await image(p, 'solidite-tablette-fatiguee');
    await ctx.close();
  });
  await etape('écran et doigts', async () => {
    const ctx = await contexte(),
      p = await ouvre(ctx, CANOHES + '&essai=1&q=0');
    for (const [w, h] of [[820, 1180], [390, 844], [1180, 820]]) { // prettier-ignore
      await p.setViewportSize({ width: w, height: h });
      await attends(1200);
      const t = await p.evaluate(() => { const c = window.__J.renderer.domElement.getBoundingClientRect(); return [Math.round(c.width), Math.round(c.height), window.__J.camera.aspect]; }); // prettier-ignore
      verifie(`écran tourné ${w} x ${h}`, t[0] === w && t[1] === h && Math.abs(t[2] - w / h) < 0.01, t);
    }
    await p.evaluate(() => window.__J.renderer.setPixelRatio(0.2));
    // deux doigts à la fois
    const cdp = await ctx.newCDPSession(p),
      centre = async s => { const b = await p.locator(s).boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; }, // prettier-ignore
      doigts = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((q, id) => ({ ...q, id })) });
    await attend(p, () => document.querySelector('#commandes.visible'), 20000);
    const gaz = await centre('#commandes .gaz'),
      gauche = await centre('#commandes .gauche');
    await doigts('touchStart', gaz);
    await doigts('touchStart', gaz, gauche);
    verifie('deux doigts : avance et tourne ensemble', await attend(p, () => window.__J.entrees.gaz > 0.9 && window.__J.entrees.dir > 0.9, 15000));
    await doigts('touchEnd');
    verifie('   doigts levés : tout se relâche', await attend(p, () => window.__J.entrees.gaz === 0 && window.__J.entrees.dir === 0, 15000));
    // reprendre le volant au pilote sans lever le doigt
    await p.evaluate(() => window.__J.auto.lance({ allure: 'tortue' }));
    await attends(1500);
    await doigts('touchStart', gauche);
    verifie('le doigt reprend le volant au pilote', await attend(p, () => !window.__J.auto.actif, 30000));
    await attends(1500);
    verifie('   et le bouton tenu tourne encore', await p.evaluate(() => window.__J.entrees.dir > 0.9));
    await doigts('touchEnd');
    // double toucher sur « Avion »
    await p.evaluate(() => { const b = document.getElementById('b-mode'); b.click(); b.click(); }); // prettier-ignore
    await attends(1500);
    verifie('double toucher sur « Avion » : un seul changement', (await etat(p)).mode === 'avion');
    await p.locator('#b-mode').click({ force: true });
    verifie('   retour en voiture', await attend(p, () => window.__J.joueur.mode === 'voiture' && !window.__J.fige, 60000));
    // bouton retour
    for (let k = 1; k <= 2; k++) {
      await p.goBack({ timeout: 5000 }).catch(() => {});
      verifie(`bouton retour, fois ${k} : la pause, pas la sortie`, await attend(p, () => !!document.getElementById('f-pause'), 10000), p.url().replace(adresse, ''));
      if (k === 1) await image(p, 'solidite-retour');
      await p.locator('#f-pause .reprendre').click();
      await attend(p, () => !document.getElementById('f-pause'));
    }
    // onglet quitté puis rouvert (hors essai, le jeu se met en pause)
    await ctx.close();
  });
  await etape('onglet quitté', async () => {
    const ctx = await contexte(),
      p = await ouvre(ctx, CANOHES + '&q=0');
    await p.locator('#accueil .carte-choix.conduis').click();
    await attend(p, () => window.__J.ui.enJeu, 20000);
    const cache = v => p.evaluate(v => { Object.defineProperty(document, 'hidden', { get: () => v, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }, v); // prettier-ignore
    await cache(true);
    verifie('onglet quitté : le jeu se met en pause', await p.evaluate(() => window.__J.pause && !!document.getElementById('f-pause')));
    await cache(false);
    await p.locator('#f-pause .reprendre').click();
    const n = await p.evaluate(() => window.__J.images);
    verifie('   et reprend', await attend(p, n => !window.__J.pause && window.__J.images > n + 2, 30000, n));
    verifie('   aucune erreur', !p.erreurs.length, p.erreurs);
    await ctx.close();
  });
}

// ── 4. arrivées difficiles ──
if (veut('arrivees'))
  await etape('arrivées', async () => {
    const ctx = await contexte(),
      p = await ouvre(ctx, CANOHES + '&essai=1&q=0');
    await attend(p, () => window.__J.reseau.pret, 60000);
    await p.evaluate(() => {
      const J = window.__J;
      J.nbTeleports = 0;
      J.bus.ecoute('teleport', () => J.nbTeleports++);
    });
    // un tunnel, un pont, la route la plus haute : pris dans le réseau, là où les blocs existent ; les blocs sans aucune route : la mer ou la montagne
    const lieux = await p.evaluate(() => {
      const J = window.__J,
        R = J.reseau.R,
        L = {},
        milieu = e => { const k = (R.D[e] + R.D[e + 1]) >> 1; return [R.PX[k], R.PY[k]]; }, // prettier-ignore
        la = (x, y) => J.monde.existe(J.monde.cle(x, y)),
        avec = new Set();
      let haut = 0;
      for (let e = 0; e < R.ne; e++) {
        const [x, y] = milieu(e);
        if (!la(x, y)) continue;
        avec.add(J.monde.cle(x, y));
        if (R.niv[e] < 0 && R.L[e] > (L.tunnel?.[2] || 60)) L.tunnel = [x, y, R.L[e]];
        if (R.niv[e] > 0 && R.L[e] > (L.pont?.[2] || 60)) L.pont = [x, y, R.L[e]];
        if (R.nat[e] < 2 && R.Z[R.A[e]] > haut) (haut = R.Z[R.A[e]]), (L['route de montagne'] = [x, y, haut]);
      }
      let n = 0;
      for (const c of Object.keys(J.monde.IDX.blocs)) if (!avec.has(c) && n++ < 4) { const [i, j] = c.split('_'); L['bloc sans route ' + c] = [i * 2000 + 1000, j * 2000 + 1000]; } // prettier-ignore
      return L;
    });
    Object.assign(lieux, {
      'pleine mer, bloc 358_3078': [717500, 6157500],
      'large de Canet': [713500, 6181500],
      'sommet du Canigou': [655400, 6157400],
      'hors du département, à l’ouest': [560000, 6150000],
      'hors du département, au large': [735000, 6170000],
      'au bord sud': [664300, 6128200],
    });
    const ou = () =>
      p.evaluate(() => {
        const J = window.__J,
          S = J.joueur,
          r = J.monde.routeEn(S.x, S.y, S.z, 1);
        return { x: Math.round(S.x), y: Math.round(S.y), route: !!r, dessus: Math.round((S.z - J.monde.hauteurEn(S.x, S.y, S.z)) * 10) / 10, eau: J.monde.natureEn(S.x, S.y) === 13, fige: !!J.fige, fini: Number.isFinite(S.x + S.y + S.z + S.cap), n: J.nbTeleports };
      });
    for (const [nom, [x, y]] of Object.entries(lieux))
      for (const vol of [false, true]) {
        // vol : l'avion est au-dessus de ce point et l'enfant touche « Voiture »
        const t0 = Date.now();
        await p.evaluate(async ([x, y, vol]) => {
          const J = window.__J;
          J.perdu = J.pause = false;
          J.tEssai = 0;
          J.nbTeleports = 0;
          if (!vol) return void (await J.teleporte(x, y));
          if (J.joueur.mode !== 'avion') J.changeMode('avion');
          Object.assign(J.joueur, { x, y, z: Math.max(0, J.lointain.solEn(x, y) || 0) + 300, hauteurSol: 300, v: 60 });
          await new Promise(r => setTimeout(r, 1500));
          J.changeMode('voiture');
        }, [x, y, vol]);
        await attends(300);
        await attend(p, () => !window.__J.fige && !window.__J.charge, 120000);
        const a = await ou();
        await attends(5000); // la voiture ne doit pas repartir d'elle-même
        const b = await ou();
        verifie(`${vol ? 'avion puis voiture' : '« Y être »'}, ${nom}`, b.fini && b.route && !b.eau && !b.fige && Math.abs(b.dessus) < 1.5 && b.n - a.n === 0, { s: Math.round((Date.now() - t0) / 1000), a: Math.round(Math.hypot(b.x - x, b.y - y)) + ' m', ...b });
      }
    verifie('aucune erreur pendant les arrivées', !p.erreurs.length, p.erreurs);
    await image(p, 'solidite-arrivee');
    await ctx.close();
  });

// ── 5. appareils modestes ──
if (veut('appareil')) {
  await etape('sans WebGL2', async () => {
    const ctx = await contexte();
    await ctx.addInitScript(() => {
      const f = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (n, ...a) { return /webgl/.test(n) ? null : f.call(this, n, ...a); }; // prettier-ignore
    });
    const p = await ouvre(ctx, CANOHES, { attendu: false, delai: 60000 });
    verifie('sans WebGL2 : message clair', /WebGL 2/.test(await p.innerText('#etape')), await p.innerText('#etape'));
    await image(p, 'solidite-sans-webgl2');
    await ctx.close();
  });
  await etape('petite mémoire', async () => {
    const ctx = await contexte();
    await ctx.addInitScript(() => Object.defineProperty(navigator, 'deviceMemory', { get: () => 2 }));
    const p = await ouvre(ctx, CANOHES);
    verifie('2 Go de mémoire : départ léger', (await etat(p)).niveau === 0 && (await etat(p)).pret, await etat(p));
    await ctx.close();
  });
  await etape('qualité', async () => {
    // sans carte graphique, le jeu est vraiment trop lent : il doit descendre de lui-même ; puis on vide l'image, tout devient facile : il doit remonter
    const ctx = await contexte(),
      p = await ouvre(ctx, CANOHES, { attendu: false });
    await p.locator('#accueil .carte-choix.conduis').click();
    const lis = () => p.evaluate(() => { const J = window.__J, m = J.mesure; return { echelle: +m.echelle.toFixed(2), portee: +(m.portee ?? 1).toFixed(2), niveau: J.qualite.niveau, conseil: localStorage.getItem('niveauConseil'), images: J.images }; }); // prettier-ignore
    const a = await lis();
    let b = a;
    for (let k = 0; k < 24 && !(b.echelle < 0.7 && (b.portee < 1 || b.niveau < 1)); k++) await attends(10000), (b = await lis());
    verifie('trop lent : la qualité descend', b.echelle < 0.7 && (b.portee < 1 || b.niveau < 1), { avant: a, apres: b });
    await p.evaluate(() => { const J = window.__J; J.scene.visible = J.sceneLoin.visible = false; localStorage.setItem('tempsLibre', '0'); }); // prettier-ignore
    await p.setViewportSize({ width: 200, height: 150 });
    let c = b;
    for (let k = 0; k < 40 && !(c.echelle === 1 && c.portee === 1); k++) await attends(10000), (c = await lis());
    verifie('redevenu facile : elle remonte', c.echelle === 1 && c.portee === 1, { ...c, ips: null });
    await ctx.close();
  });
}

// ── 6. une demi-heure de Fusée ──
if (veut('longue'))
  await etape('longue partie', async () => {
    const ctx = await contexte(),
      p = await ouvre(ctx, 'x=622000&y=6155500&cap=0&essai=1&q=1'),
      cdp = await ctx.newCDPSession(p);
    await cdp.send('Performance.enable');
    await p.evaluate(() => {
      const J = window.__J;
      J.vus = new Set();
      J.decharges = 0;
      J.monde.surDecharge(b => (J.vus.add(b.cle), J.decharges++));
    });
    const mesure = async () => {
      const m = await p.evaluate(async () => {
        const J = window.__J,
          I = J.renderer.info.memory;
        window.gc?.();
        await new Promise(r => setTimeout(r, 200));
        window.gc?.();
        let objets = 0;
        J.scene.traverse(() => objets++);
        return { blocs: J.monde.blocs.size, legers: J.monde.legers.size, attente: J.monde.enAttente(), geometries: I.geometries, textures: I.textures, shaders: J.renderer.info.programs.length, objets, trafic: J.trafic?.V?.length ?? J.trafic?.voitures?.length, dom: document.querySelectorAll('*').length, passes: J.decharges, differents: J.vus.size };
      });
      const M = Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(q => [q.name, q.value]));
      return { ...m, tas: Math.round(M.JSHeapUsedSize / 1e6), ecouteurs: M.JSEventListeners, noeuds: M.Nodes };
    };
    const DEPARTS = [[622000, 6155500], [647000, 6165000], [687500, 6173500], [664500, 6151500], [695000, 6171500], [628500, 6155800]]; // prettier-ignore
    const releves = [];
    for (let minute = 0; minute < 30; minute++) {
      if (minute % 5 === 0) {
        const [x, y] = DEPARTS[(minute / 5) % DEPARTS.length];
        await p.evaluate(async ([x, y]) => {
          const J = window.__J;
          J.perdu = J.pause = true;
          J.tEssai ||= performance.now();
          let fini = false;
          J.teleporte(x, y).then(() => (fini = true));
          while (!fini) J.pas(0.05, (J.tEssai += 50)), await new Promise(r => setTimeout(r, 10));
          J.auto.lance({ allure: 'fusee' });
        }, [x, y]);
      }
      const e = await avance(p, 60);
      if (!e.auto) await p.evaluate(() => window.__J.auto.lance({ allure: 'fusee' }));
      const m = await mesure();
      releves.push(m);
      console.log('   minute', minute + 1, JSON.stringify({ ...m, kmh: e.kmh, auto: e.auto }));
    }
    const haut = (k, a, b) => Math.max(...releves.slice(a, b).map(m => m[k]));
    for (const [k, marge] of [['geometries', 60], ['textures', 20], ['objets', 200], ['tas', 40], ['ecouteurs', 30], ['noeuds', 300], ['dom', 100], ['blocs', 2], ['legers', 3], ['shaders', 8]]) // prettier-ignore
      verifie(`trente minutes de Fusée, ${k} ne montent pas`, haut(k, 15, 30) <= haut(k, 0, 15) * 1.2 + marge, `${haut(k, 0, 15)} au plus dans la première moitié, ${haut(k, 15, 30)} dans la seconde`);
    verifie('des dizaines de blocs traversés', releves.at(-1).passes > 40, `${releves.at(-1).passes} blocs rendus, ${releves.at(-1).differents} différents`);
    verifie('aucune erreur', !p.erreurs.length, p.erreurs);
    await ctx.close();
  });

await nav.close();
relais.closeAllConnections();
relais.close();
console.log(echecs ? echecs + ' échec(s)' : 'Tout est bon.');
process.exitCode = echecs ? 1 : 0;
