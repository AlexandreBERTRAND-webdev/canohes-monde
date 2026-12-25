// « Laisse-moi rouler où je veux » (alex, 23/12/2026), joué dans le vrai jeu avec les vrais boutons : node v2/essais/test_libre_navigateur.mjs <adresse du jeu> <dossier des captures> [tablette ordinateur]
// Tablette : doigts sur les boutons de l'écran. Ordinateur : flèches du clavier et souris. Dans l'ordre : quitter la route à gauche puis à droite en plein virage, monter sur un trottoir
// et y rester, traverser un champ dix secondes, foncer dans un mur en ne tenant que l'accélérateur, toucher « Route » (champ, trottoir, mur), aller tout droit à un croisement,
// puis le mode automatique et l'avion. Le jeu avance par pas de 1/20 s sans dessiner : toutes les durées sont en secondes de jeu. Aucun appel réseau : ?essai=1.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT || '/home/alex/projets/customs-toolbox-transport/node_modules/playwright');
const [adresse, dossier, ...choix] = process.argv.slice(2);
mkdirSync(dossier, { recursive: true });
const DEPART = 'x=686576&y=6172664&cap=0.6&q=0&essai=1';
let echecs = 0;
const verifie = (nom, ok, detail = '') => {
  if (!ok) echecs++;
  console.log(`${ok ? 'bon  ' : 'RATÉ '} ${nom}${detail !== '' ? ' : ' + (typeof detail === 'string' ? detail : JSON.stringify(detail)) : ''}`);
};
const nav = await chromium.launch({
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-dev-shm-usage'],
});

/** Dans la page : de quoi trouver les lieux de l'essai et faire avancer le jeu. */
function outils() {
  const J = window.__J,
    M = J.monde,
    tour = a => Math.atan2(Math.sin(a), Math.cos(a)),
    libre = (x, y) => M.blocEn(x, y) && !M.obstacleEn(x, y) && M.natureEn(x, y) !== 13,
    aCote = (x, y, cap, av, lat) => [x + Math.cos(cap) * av - Math.sin(cap) * lat, y + Math.sin(cap) * av + Math.cos(cap) * lat],
    partout = (x, y, cap, a, b, larg, f) => {
      for (let s = a; s <= b; s++) for (let l = -larg; l <= larg; l++) if (!f(...aCote(x, y, cap, s, l))) return false; // tous les mètres : un poteau tient dans une case
      return true;
    },
    point = (r, i, u = 0) => ({
      x: r.p[i * 3] + (r.p[i * 3 + 3] - r.p[i * 3]) * u,
      y: r.p[i * 3 + 1] + (r.p[i * 3 + 4] - r.p[i * 3 + 1]) * u,
      z: r.p[i * 3 + 2],
      cap: Math.atan2(r.p[i * 3 + 4] - r.p[i * 3 + 1], r.p[i * 3 + 3] - r.p[i * 3]),
    }),
    routes = () => {
      const L = [];
      for (const b of M.blocs.values()) if (b.pret) for (const r of b.meta.routes) if (r.n < 4 && r.niv === 0 && r.l > 3.4) L.push(r);
      const D = J.depart;
      return L.sort((a, b) => Math.hypot(a.p[0] - D.x, a.p[1] - D.y) - Math.hypot(b.p[0] - D.x, b.p[1] - D.y));
    };
  window.__L = {
    tour,
    pose(p, v = 0) {
      Object.assign(J.joueur, { x: p.x, y: p.y, cap: p.cap, v, z: M.hauteurEn(p.x, p.y, p.z) });
      J.trafic && (J.trafic.vehicules.length = 0); // personne sur la route pendant l'essai : le trafic a son propre essai
      return { x: Math.round(p.x), y: Math.round(p.y), cap: +p.cap.toFixed(2) };
    },
    /** Un virage d'au moins 40 degrés avec 30 m de sol libre des deux côtés : départ 25 m avant. */
    virage() {
      for (const r of routes()) {
        const n = r.p.length / 3;
        if (r.s < 0) continue;
        for (let i = 1; i < n - 2; i++) {
          let t = 0,
            j = i;
          while (j < n - 1 && r.cum[j] - r.cum[i] < 30) t += j > i ? tour(point(r, Math.min(j, n - 2)).cap - point(r, j - 1).cap) : 0, j++;
          if (Math.abs(t) < 0.6 || r.cum[i] < 26 || r.cum[n - 1] - r.cum[i] < 40) continue;
          let k = i;
          while (k > 0 && r.cum[i] - r.cum[k] < 25) k--;
          const p = point(r, k),
            q = point(r, i);
          if (Math.abs(tour(p.cap - q.cap)) > 0.3) continue;
          if ([-1.2, -0.6, 0, 0.6, 1.2].every(a => partout(q.x, q.y, q.cap + a, 0, 38, 1.5, libre))) return { ...p, tourne: +t.toFixed(2), l: r.l };
        }
      }
    },
    /** Une rue droite bordée d'un trottoir libre à droite sur 45 m. */
    trottoir() {
      for (const r of routes()) {
        if (!r.urb || r.s < 0 || r.cum.at(-1) < 60) continue;
        const p = point(r, 0, 0.02),
          bord = -(r.l / 2 + 1);
        let droit = true;
        for (let i = 0; i < r.cum.length - 1 && r.cum[i] < 60; i++) droit &&= Math.abs(tour(point(r, i).cap - p.cap)) < 0.04;
        if (!droit) continue;
        let ok = true;
        for (let s = 0; s <= 60; s += 2) {
          const [x, y] = aCote(p.x, p.y, p.cap, s, bord),
            [x2, y2] = aCote(p.x, p.y, p.cap, s, bord - 1.2);
          if (!libre(x, y) || !libre(x2, y2) || (s > 10 && s < 50 && (M.natureEn(x, y) !== 10 || M.routeEn(x, y, p.z, 0.2)))) ok = false;
        }
        if (ok) return { ...p, l: r.l, nom: r.nom, bord };
      }
    },
    champ(long = 190) {
      const D = J.depart,
        loin = (x, y) => libre(x, y) && !M.routeEn(x, y, undefined, 6);
      for (let d = 20; d < 1500; d += 14)
        for (let k = 0; k < 24; k++) {
          const x = D.x + d * Math.cos(k * 0.262),
            y = D.y + d * Math.sin(k * 0.262);
          if (![0, 1, 2, 3, 4, 12].includes(M.natureEn(x, y))) continue;
          for (let j = 0; j < 16; j++) if (partout(x, y, j * 0.3927, -3, long, 2, loin)) return { x, y, cap: j * 0.3927, sol: M.natureEn(x, y), long };
        }
      return long > 90 ? this.champ(long - 20) : null;
    },
    mur() {
      const D = J.depart;
      for (let d = 20; d < 1400; d += 10)
        for (let k = 0; k < 24; k++) {
          const x = D.x + d * Math.cos(k * 0.262),
            y = D.y + d * Math.sin(k * 0.262);
          for (let j = 0; j < 8; j++) {
            const cap = j * 0.785;
            if (partout(x, y, cap, -8, 18, 1.5, libre) && [20, 21].every(s => [-4, -2, 0, 2, 4].every(l => M.obstacleEn(...aCote(x, y, cap, s, l))))) return { x, y, cap };
          }
        }
    },
    /** Une rue qui se termine sur une autre (croisement en T), avec du sol libre en face : départ 45 m avant. */
    croisement() {
      for (const r of routes()) {
        const n = r.p.length / 3;
        if (r.s < 0 || r.cum[n - 1] < 50) continue;
        const f = point(r, n - 2, 1),
          s = r.cum[n - 1] - 45;
        let k = 0;
        while (r.cum[k + 1] < s) k++;
        const p = point(r, k, (s - r.cum[k]) / (r.cum[k + 1] - r.cum[k]));
        if (Math.abs(tour(p.cap - f.cap)) > 0.08 || !M.routeEn(f.x + Math.cos(f.cap) * 2, f.y + Math.sin(f.cap) * 2, f.z, 1, w => w !== r) || [14, 18].some(m => M.routeEn(...aCote(f.x, f.y, f.cap, m, 0), undefined, 3))) continue;
        if (partout(f.x, f.y, f.cap, -40, 45, 1.5, libre)) return { ...p, fin: [f.x, f.y] };
      }
    },
    /** Avance de n secondes de jeu, sans dessiner. */
    async roule(n) {
      const S = J.joueur,
        { V, C } = J.engins,
        vu = { t: 0, retenu: 0, mene: 0, bride: 0, ou: '', vmin: 999, vmax: 0, hors: 0, horsFin: 0, trottoir: 0, contact: 0, anime: 0, d: 0 };
      let x = S.x,
        y = S.y;
      for (let k = 0; k < n * 20; k++) {
        J.pas(0.05, performance.now());
        vu.t += 0.05;
        const e = V.etat,
          q = M.routeEn(S.x, S.y, S.z, 0),
          kmh = Math.abs(S.v) * 3.6,
          voulu = J.entrees.dir;
        vu.d += Math.hypot(S.x - x, S.y - y);
        x = S.x;
        y = S.y;
        if (S.mode === 'voiture' && !J.auto.actif && !C.etat.manoeuvre?.phase) {
          if (Math.abs(voulu) >= 0.06 && Math.abs(C.cmd.dir - voulu) > 1e-6) vu.retenu++; // sa commande n'arrive pas entière aux roues
          if (!q && Math.abs(voulu) < 0.06 && Math.abs(C.cmd.dir) > 1e-6) vu.mene++; // hors de la route, l'aide tourne à sa place
          if (!q && C.etat.vAide < Math.min(J.options.vmax, V.fiche.vmax) / 3.6 - 1 && !(C.etat.mur < 99)) (vu.bride++, (vu.ou ||= `${Math.round(S.x)}:${Math.round(S.y)} conseil ${Math.round(C.etat.vAide * 3.6)}`));
        }
        vu.vmin = Math.min(vu.vmin, kmh);
        vu.vmax = Math.max(vu.vmax, kmh);
        if (!q) (vu.hors += 0.05, (vu.horsFin += 0.05));
        else vu.horsFin = 0;
        if (!q && M.natureEn(S.x, S.y) === 10) vu.trottoir += 0.05;
        if (e.contact > 0.3) vu.contact += 0.05;
        if (document.getElementById('b-route').classList.contains('bloque')) vu.anime++;
        if (k % 8 === 0) await new Promise(r => setTimeout(r, 0));
      }
      for (const c in vu) if (typeof vu[c] === 'number') vu[c] = +vu[c].toFixed(1);
      return { ...vu, x: +S.x.toFixed(1), y: +S.y.toFixed(1), cap: +S.cap.toFixed(3), kmh: Math.round(S.v * 3.6), route: !!M.routeEn(S.x, S.y, S.z, 0), dir: J.entrees.dir, gaz: J.entrees.gaz, mode: S.mode, auto: J.auto.actif };
    },
    /** La chaussée la plus proche, comptée à la main : distance au bord. */
    routePres() {
      const S = J.joueur;
      let d = 1e9,
        nom = null;
      for (const b of M.blocs.values())
        for (const r of b.donnees ? b.meta.routes : [])
          if (r.n < 5 && r.niv === 0)
            for (let i = 0; i < r.p.length / 3 - 1; i++) {
              const q = Math.max(0, M.projette(r, i, S.x, S.y).d - r.l / 2);
              if (q < d) ((d = q), (nom = r.nom || r.num || 'sans nom'));
            }
      return { d: +d.toFixed(1), nom };
    },
    ou: () => ({ x: J.joueur.x, y: J.joueur.y, cap: J.joueur.cap, v: J.joueur.v }),
  };
}

const FORMATS = {
  tablette: { viewport: { width: 1180, height: 820 }, hasTouch: true, isMobile: true },
  ordinateur: { viewport: { width: 1366, height: 768 } },
};
for (const format of Object.keys(FORMATS).filter(f => !choix.length || choix.includes(f))) {
  const tactile = format === 'tablette',
    ctx = await nav.newContext({ ...FORMATS[format], reducedMotion: 'reduce' }),
    p = await ctx.newPage(),
    dit = (nom, ok, detail) => verifie(`${format} : ${nom}`, ok, detail);
  p.on('pageerror', e => dit('erreur de page', false, e.message.slice(0, 200)));
  await p.goto(`${adresse}?${DEPART}`, { waitUntil: 'load', timeout: 120000 });
  await p.waitForFunction(() => window.__pret || window.__erreur, null, { timeout: 300000, polling: 300 });
  await p.evaluate(() => window.__J.renderer.setPixelRatio(0.5));
  await p.evaluate(outils);
  await p.waitForFunction(() => window.__J.monde.enAttente(600) === 0, null, { timeout: 120000, polling: 500 }).catch(() => {});
  let faux = 0; // l'essai croit tenir un bouton que le jeu ne voit pas (ou l'inverse) : ses mesures ne vaudraient rien
  const L = async (f, ...a) => {
      const r = await p.evaluate(([f, a]) => window.__L[f](...a), [f, a]);
      if (f === 'roule' && r.mode === 'voiture' && !r.auto && (r.gaz !== +tenus.has('gaz') || r.dir !== tenus.has('gauche') - tenus.has('droite'))) (faux++, (faux < 4 && console.log(`      boutons : tenus ${[...tenus]}, vus gaz ${r.gaz} dir ${r.dir}`)));
      return r;
    },
    image = async nom => {
      const n = await p.evaluate(() => window.__J.images);
      await p.waitForFunction(n => window.__J.images > n + 7, n, { timeout: 60000, polling: 200 }).catch(() => {});
      await p.screenshot({ path: join(dossier, `libre-${format}-${nom}.png`), timeout: 120000 });
    };

  // ── les commandes : de vrais doigts sur les boutons, ou de vraies touches ──
  const cdp = await ctx.newCDPSession(p),
    FLECHES = { gaz: 'ArrowUp', frein: 'ArrowDown', gauche: 'ArrowLeft', droite: 'ArrowRight' },
    BOUTONS = { gaz: '#commandes .gaz', frein: '#commandes .frein', gauche: '#commandes .gauche', droite: '#commandes .droite', route: '#b-route .disque' },
    tenus = new Set(),
    milieux = {};
  const milieu = async n => {
    if (milieux[n]) return milieux[n];
    const b = await p.locator(BOUTONS[n]).boundingBox();
    return (milieux[n] = [b.x + b.width / 2, b.y + b.height / 2]);
  };
  const IDS = { gaz: 0, frein: 1, gauche: 2, droite: 3, route: 4 };
  /** « touchStart » : tous les doigts posés ; « touchEnd » : seulement ceux qu'on lève (Chrome lève les points qu'on lui donne, et garde les autres). */
  const doigts = async (type, noms) => {
    const touchPoints = [];
    for (const n of noms) {
      const [x, y] = await milieu(n);
      touchPoints.push({ x, y, id: IDS[n] });
    }
    await cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
  };
  /** Appuie sur ces commandes et lâche toutes les autres. */
  const tient = async (...L) => {
    for (const n of [...tenus])
      if (!L.includes(n)) {
        tenus.delete(n);
        tactile ? await doigts('touchEnd', [n]) : await p.keyboard.up(FLECHES[n]);
      }
    for (const n of L)
      if (!tenus.has(n)) {
        tenus.add(n);
        tactile ? await doigts('touchStart', tenus) : await p.keyboard.down(FLECHES[n]);
      }
  };
  const toucheRoute = async () => {
    if (tactile) {
      await doigts('touchStart', [...tenus, 'route']); // un doigt de plus, l'accélérateur reste tenu
      await doigts('touchEnd', ['route']);
    } else {
      const [x, y] = await milieu('route');
      await p.mouse.click(x, y);
    }
  };
  const etape = async (nom, f) => {
    try {
      await f();
    } catch (e) {
      dit(nom, false, e.message.split('\n')[0]);
    }
    await tient().catch(() => {});
    await L('roule', 0.1).catch(() => {});
  };

  // 0. les boutons répondent
  await etape('boutons', async () => {
    await tient('gaz', 'gauche');
    const a = await L('roule', 0.1);
    await tient('gaz', 'droite');
    const b = await L('roule', 0.1);
    await tient();
    const c = await L('roule', 0.1);
    dit('les vrais boutons commandent', a.gaz === 1 && a.dir === 1 && b.dir === -1 && c.gaz === 0 && c.dir === 0, `gaz ${a.gaz}, gauche ${a.dir}, droite ${b.dir}, lâchés ${c.gaz} ${c.dir}`);
  });

  // 1. en plein virage, il sort à gauche, puis à droite
  await etape('virage', async () => {
    const v = await L('virage');
    dit('un virage dégagé est trouvé', !!v, v ?? 'aucun');
    if (!v) return;
    for (const [cote, sens] of [
      ['gauche', 1],
      ['droite', -1],
    ]) {
      await L('pose', v, 12);
      await tient('gaz');
      const a = await L('roule', 1.6), // mains lâchées : il est dans le virage
        depart = await L('ou');
      await tient('gaz', cote);
      const b = await L('roule', 0.9),
        ici = await L('ou');
      await tient('gaz');
      const c = await L('roule', 2.5),
        lat = -(c.x - depart.x) * Math.sin(depart.cap) + (c.y - depart.y) * Math.cos(depart.cap),
        tourne = Math.abs(Math.atan2(Math.sin(c.cap - ici.cap), Math.cos(c.cap - ici.cap)));
      dit(`en plein virage (${v.tourne > 0 ? 'à gauche' : 'à droite'}), il sort à ${cote}`, b.dir === sens && !b.retenu && b.hors + c.hors > 0.5 && lat * sens > 3, { avant: [a.kmh, a.route], pendant: b, apres: c, ecart: +lat.toFixed(1) });
      dit(`   et rien ne le ramène ni ne le freine : il file tout droit`, tourne < 0.3 && !c.mene && !c.bride && c.kmh > b.kmh, `cap changé de ${((tourne * 180) / Math.PI).toFixed(0)}° en 2,5 s, ${c.hors} s hors de la route, de ${b.kmh} à ${c.kmh} km/h`);
      await image('virage-' + cote);
    }
  });

  // 2. un trottoir : il y monte et il y reste
  await etape('trottoir', async () => {
    const t = await L('trottoir');
    dit('un trottoir libre est trouvé', !!t, t ?? 'aucun');
    if (!t) return;
    const but = t.bord; // au milieu du trottoir, comme le ferait un conducteur : de petits appuis à droite puis à gauche
    let sur = 0,
      n = 0,
      der = null;
    const lat = o => -(o.x - t.x) * Math.sin(t.cap) + (o.y - t.y) * Math.cos(t.cap),
      av = o => (o.x - t.x) * Math.cos(t.cap) + (o.y - t.y) * Math.sin(t.cap),
      vers = o => Math.atan2(Math.sin(o.cap - t.cap), Math.cos(o.cap - t.cap));
    // le conducteur simulé vise mal une fois sur quelques-unes : il a trois essais pour se placer, le jugement de l'aide reste le même
    for (let prise = 0; prise < 3; prise++) {
      if (prise && Math.abs(but - lat(der)) < 0.7 && Math.abs(vers(der)) < 0.05) break;
      await L('pose', t, 5);
      sur = 0;
      for (n = 0; n < 90; n++) {
        const o = (der = await L('ou')),
          vise = Math.max(-0.3, Math.min(0.3, (but - lat(o)) * 0.2)) - vers(o);
        if (av(o) > 40 || (av(o) > 18 && Math.abs(vers(o)) < 0.05 && Math.abs(but - lat(o)) < 0.7)) break;
        // un petit appui, puis il relâche ; il roule doucement
        await tient(...(o.v < 6 ? ['gaz'] : []), ...(Math.abs(vise) > 0.05 ? [vise > 0 ? 'gauche' : 'droite'] : []));
        await L('roule', 0.05);
        await tient(...(o.v < 6 ? ['gaz'] : []));
        const r = await L('roule', 0.15);
        if (!r.route) sur++;
      }
      der = await L('ou');
    }
    const o1 = await L('ou');
    await tient('gaz');
    const r = await L('roule', 1.6),
      o2 = await L('ou'),
      ecart = lat(o2) - (lat(o1) + Math.tan(vers(o1)) * (av(o2) - av(o1))); // par rapport à la ligne droite qu'il suivait
    dit('il monte sur le trottoir', !r.route && sur > 0 && Math.abs(lat(o1) - but) < 1.6, `à ${lat(o1).toFixed(1)} m de l'axe, rue de ${t.l} m`);
    dit('   et il y reste, volant lâché : l’aide ne touche à rien', r.hors > 1.5 && !r.mene && !r.bride && r.kmh > 15, { ...r, ecart: +ecart.toFixed(2) });
    await image('trottoir');
    const pres = await L('routePres'),
      o3 = await L('ou'); // la voiture a roulé pendant la capture
    await toucheRoute();
    const q = await L('roule', 0.5);
    dit('   « Route » : la voiture est sur la chaussée d’à côté', q.route && Math.hypot(q.x - o3.x, q.y - o3.y) < 12, { route: pres, ...q });
  });

  // 3. un champ, dix secondes sans toucher au volant, puis quelques virages
  await etape('champ', async () => {
    const c = await L('champ');
    dit('un champ est trouvé', !!c, c ?? 'aucun');
    if (!c) return;
    await L('pose', c, 0);
    await tient('gaz');
    const r = await L('roule', 10),
      cap = Math.abs(Math.atan2(Math.sin(r.cap - c.cap), Math.cos(r.cap - c.cap)));
    dit('dix secondes dans le champ, tout droit, sans être ramené', cap < 0.03 && !r.retenu && !r.mene && !r.bride && !r.anime && r.d > Math.min(110, c.long - 10), { ...r, devie: +((cap * 180) / Math.PI).toFixed(1) });
    dit('   à la vitesse qu’il a choisie', r.vmax > 70, `${r.vmax} km/h pour 90 choisis`);
    await image('champ');
    await L('pose', c, 10);
    await tient('gaz', 'droite');
    const g = await L('roule', 1.5);
    dit('   il y tourne comme il veut', g.dir === -1 && !g.retenu && Math.abs(Math.atan2(Math.sin(g.cap - c.cap), Math.cos(g.cap - c.cap))) > 0.9, g);
    // « Route » : la chaussée la plus proche, prête à rouler
    await tient('gaz');
    await L('roule', 0.5);
    const pres = await L('routePres'),
      o = await L('ou');
    await toucheRoute();
    const a = await L('roule', 0.2),
      loin = Math.hypot(a.x - o.x, a.y - o.y),
      ecran = await p.evaluate(() => ({ fige: !!window.__J.fige, charge: !!window.__J.charge }));
    dit('« Route » depuis le champ : tout de suite sur la chaussée la plus proche', a.route && !ecran.fige && !ecran.charge && loin < pres.d + 14, { plusProche: pres, posee: +loin.toFixed(1), ...ecran });
    const s = await L('roule', 0.8);
    dit('   et moins d’une seconde après, elle roule déjà', s.kmh > 8 && s.route, s);
    const u = await L('roule', 3);
    dit('   et elle suit sa route, volant lâché', u.route && u.hors < 0.3, u);
    await image('retour');
  });

  // 4. un mur : il ne tient que l'accélérateur
  await etape('mur', async () => {
    const m = await L('mur');
    dit('un mur est trouvé', !!m, m ?? 'aucun');
    if (!m) return;
    await L('pose', m, 8);
    await tient('gaz');
    let choc = null,
      reparti = null,
      t = 0,
      r;
    for (; t < 14 && !reparti; t += 0.25) {
      r = await L('roule', 0.25);
      if (!choc && r.contact) ((choc = { x: r.x, y: r.y, t }), await image('mur-contact'));
      else if (choc && Math.hypot(r.x - choc.x, r.y - choc.y) > 5 && r.kmh > 8) reparti = t - choc.t;
    }
    dit('foncer dans un mur : il touche, puis repart en ne tenant que l’accélérateur', choc && reparti !== null && reparti < 7, choc ? `reparti ${reparti === null ? 'jamais' : reparti + ' s'} après le choc` : 'mur évité de lui-même, ' + JSON.stringify(r));
    await image('mur-apres');
    await L('pose', m, 8);
    await L('roule', 2.5);
    const o = await L('ou'),
      pres = await L('routePres');
    await toucheRoute();
    const a = await L('roule', 0.9);
    dit('   « Route » contre le mur : sur la chaussée, et elle avance', a.route && a.kmh > 8 && Math.hypot(a.x - o.x, a.y - o.y) < pres.d + 45, { plusProche: pres, posee: +Math.hypot(a.x - o.x, a.y - o.y).toFixed(1), ...a });
  });

  // 5. tout droit à un croisement en T : il tient sa ligne de petits appuis, et continue en face
  await etape('croisement', async () => {
    const c = await L('croisement');
    dit('un croisement en T dégagé est trouvé', !!c, c ?? 'aucun');
    if (!c) return;
    await L('pose', c, 14);
    let der = null,
      retenu = 0,
      lent = 99;
    const audela = o => (o.x - c.fin[0]) * Math.cos(c.cap) + (o.y - c.fin[1]) * Math.sin(c.cap); // mètres après le carrefour
    for (let n = 0; n < 60 && !(der && audela(der) > 8); n++) {
      const o = await L('ou'),
        d = Math.atan2(Math.sin(o.cap - c.cap), Math.cos(o.cap - c.cap));
      await tient('gaz', ...(n % 4 === 0 || Math.abs(d) > 0.05 ? [d > 0 ? 'droite' : 'gauche'] : []));
      der = await L('roule', n % 4 === 0 ? 0.05 : 0.15);
      retenu += der.retenu;
      lent = Math.min(lent, der.vmin);
    }
    await tient('gaz');
    der = await L('roule', 0.2); // pas plus : une autre route peut passer vingt mètres derrière
    const au = audela(der);
    dit('tout droit au croisement : il continue dans le champ d’en face', au > 6 && !der.route && !retenu && !der.bride && lent > 30, { audela: +au.toFixed(1), auPlusLent: lent, ...der });
    await image('croisement');
  });

  // 6. le pilote automatique marche toujours, et rend la main au premier coup de volant
  await etape('automatique', async () => {
    await p.evaluate(() => window.__J.teleporte(window.__J.depart.x, window.__J.depart.y, window.__J.depart.cap));
    await L('roule', 0.5);
    await p.click('#b-auto', { force: true });
    const parti = await p
      .waitForFunction(() => window.__J.auto.actif, null, { timeout: 60000, polling: 200 })
      .then(() => true)
      .catch(() => false);
    dit('le bouton lance le pilote', parti);
    for (const allure of ['tortue', 'lievre', 'fusee']) {
      for (let k = 0; k < 3 && (await p.evaluate(() => window.__J.auto.allure)) !== allure; k++) (await p.click('#b-vite', { force: true }), await p.waitForTimeout(200));
      const r = await L('roule', 12),
        q = await p.evaluate(() => [window.__J.auto.actif, window.__J.auto.allure, !!window.__J.monde.routeEn(window.__J.joueur.x, window.__J.joueur.y, window.__J.joueur.z, 0.5)]);
      dit(`pilote en ${allure} : il roule et reste sur la route`, q[0] && q[1] === allure && q[2] && r.d > 25 && r.hors < 0.5, { fait: r.d, kmh: r.kmh, vmax: r.vmax, hors: r.hors });
    }
    await image('automatique');
    await tient('gauche');
    let fini = false;
    for (let k = 0; k < 30 && !fini; k++) (await L('roule', 1), (fini = await p.evaluate(() => !window.__J.auto.actif)));
    dit('un coup de volant : le pilote rend la main', fini);
    await tient();
  });

  // 7. l'avion
  await etape('avion', async () => {
    await p.click('#b-mode', { force: true });
    await p.waitForFunction(() => window.__J.joueur.mode === 'avion', null, { timeout: 30000, polling: 200 });
    const h0 = await p.evaluate(() => window.__J.joueur.z);
    for (let k = 0; k < 3; k++) await L('roule', 5);
    const a = await p.evaluate(() => ({ z: Math.round(window.__J.joueur.z), sol: Math.round(window.__J.joueur.hauteurSol), kmh: Math.round(window.__J.joueur.v * 3.6), cap: window.__J.joueur.cap }));
    dit('l’avion vole', a.sol > 20 && a.kmh > 60, { ...a, depart: Math.round(h0) });
    if (tactile) await p.waitForTimeout(500); // les boutons de vol ont remplacé ceux de la voiture
    for (const n in milieux) delete milieux[n];
    await tient('gauche');
    const v = await L('roule', 3);
    await tient();
    dit('   il tourne à gauche', Math.atan2(Math.sin(v.cap - a.cap), Math.cos(v.cap - a.cap)) > 0.2, `${(v.cap - a.cap).toFixed(2)} rad`);
    await image('avion');
    await p.click('#b-mode', { force: true });
    await p.waitForFunction(() => window.__J.joueur.mode === 'voiture' && !window.__J.fige, null, { timeout: 60000, polling: 200 });
    await L('roule', 0.5);
    dit('   et retour en voiture, sur la route', await p.evaluate(() => !!window.__J.monde.routeEn(window.__J.joueur.x, window.__J.joueur.y, window.__J.joueur.z, 1)));
  });
  dit('les boutons tenus par l’essai sont bien ceux que le jeu voit', !faux, faux ? faux + ' mesures' : '');
  await ctx.close();
}
await nav.close();
console.log(echecs ? echecs + ' échec(s)' : 'Tout est bon.');
process.exitCode = echecs ? 1 : 0;
