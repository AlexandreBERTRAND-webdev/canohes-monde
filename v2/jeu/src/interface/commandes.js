// Commandes de conduite : clavier, manette, boutons tactiles, volant tactile, inclinaison de la tablette. Écrit J.entrees à chaque image.
// Ce module crée #commandes (bas de l'écran) et rien d'autre. Les tailles --t, --b, --c et --roue servent aussi à placer le bouton « Route » (jeu.css).
// Réglages lus dans J.options : commande ('boutons' | 'volant' | 'inclinaison'), gazAuto (accélérateur automatique pour les petits).
const borne = (v, a, b) => (v < a ? a : v > b ? b : v);

// ── clavier : lettres françaises et anglaises, par position de touche ──
const TOUCHES = {
  ArrowUp: 'haut',
  ArrowDown: 'bas',
  ArrowLeft: 'gauche',
  ArrowRight: 'droite',
  KeyW: 'gaz',
  KeyZ: 'gaz',
  KeyS: 'frein',
  KeyA: 'gauche',
  KeyQ: 'gauche',
  KeyD: 'droite',
  Space: 'main',
  KeyE: 'monte',
  PageUp: 'monte',
  KeyC: 'descend',
  PageDown: 'descend',
  KeyH: 'klaxon',
  KeyK: 'klaxon',
  ShiftLeft: 'gaz',
  ShiftRight: 'gaz',
};
const tenus = new Map(); // doigt posé → { n : le bouton tenu, et pour le volant : a, x, tour, glisse }
const enfonce = new Set(), // dans l'ordre où les touches ont été enfoncées
  tactile = { gauche: 0, droite: 0, gaz: 0, frein: 0, monte: 0, descend: 0, klaxon: 0 };
let volant = 0,
  penche = 0,
  zeroPenche = null,
  tKlaxon = 0,
  sortie = { dir: 0 },
  racine = null,
  B = {},
  vu = '',
  tenu = '',
  manetteAvant = {};

const FORMES = {
  gauche: '<path d="M62 20 30 50l32 30" />',
  droite: '<path d="M38 20l32 30-32 30" />',
  monte: '<path d="M20 62 50 30l30 32" />',
  descend: '<path d="M20 38 50 70l30-32" />',
  gaz: '<path d="M24 52 50 26l26 26M24 78 50 52l26 26" />',
  frein: '<path class="plein" d="M35 12h30l23 23v30L65 88H35L12 65V35z" /><text x="50" y="59">STOP</text>',
  recule: '<path d="M24 24 50 50l26-26M24 50 50 76l26-26" />',
  klaxon: '<path class="plein" d="M22 42v18h14l24 16V26L36 42z" /><path d="M70 38c6 7 6 19 0 26M79 29c11 12 11 32 0 44" />',
  eau: '<path class="plein" d="M50 14c16 22 24 34 24 47a24 24 0 0 1-48 0c0-13 8-25 24-47z" />',
};
const NOMS = { gauche: 'Gauche', droite: 'Droite', gaz: 'Avance', frein: 'Freine', monte: 'Monte', descend: 'Descends', klaxon: 'Klaxon' };

const STYLE = `
:root { --t: clamp(78px, 15.5vmin, 122px); --c: var(--cote, clamp(22px, 5vw, 90px)); --b: calc(var(--bas, clamp(28px, 22dvh, 260px)) + env(safe-area-inset-bottom, 0px));
  --roue: calc(var(--t) * 2.15); }
#commandes { --petit: max(58px, calc(var(--t) * .8)); --rond: max(58px, calc(var(--t) * .66));
  position: fixed; inset: 0; z-index: 9; pointer-events: none; display: none; user-select: none; -webkit-user-select: none;
  -webkit-touch-callout: none; }
#commandes.visible { display: block; } #commandes.auto .cmd { opacity: .5; }
#commandes .cmd { position: absolute; width: var(--t); height: var(--t); border-radius: 34%; border: 3px solid #1d2b4f;
  background: rgba(255, 253, 247, .86); box-shadow: 0 6px 0 rgba(29, 43, 79, .38), 0 10px 18px rgba(20, 30, 55, .22); touch-action: none;
  pointer-events: auto; padding: 0; margin: 0; transition: transform .06s, background .06s; }
#commandes .cmd[hidden] { display: none; } #commandes .cmd svg { width: 100%; height: 100%; display: block; pointer-events: none; }
#commandes svg path { fill: none; stroke: #1d2b4f; stroke-width: 13; stroke-linecap: round; stroke-linejoin: round; }
#commandes svg path.plein { fill: #1d2b4f; stroke-width: 5; }
#commandes svg text { font: 800 22px "Baloo 2", system-ui, sans-serif; fill: #fff; text-anchor: middle; }
#commandes .cmd.appuye { transform: translateY(5px) scale(.97); background: #f7c42d; box-shadow: 0 1px 0 rgba(29, 43, 79, .4); }
#commandes .gaz { background: rgba(126, 211, 118, .94); }
#commandes .frein svg path.plein { fill: #d5232f; stroke: #fff; }
#commandes .frein.recule svg path { stroke: #d5232f; }
#commandes .gauche { left: calc(var(--c) + env(safe-area-inset-left, 0px)); bottom: var(--b); }
#commandes .droite { left: calc(var(--c) + var(--t) * 1.2 + env(safe-area-inset-left, 0px)); bottom: var(--b); }
#commandes .gaz, #commandes .monte { right: calc(var(--c) + env(safe-area-inset-right, 0px)); bottom: calc(var(--b) + var(--t) * .28);
  width: calc(var(--t) * 1.16); height: calc(var(--t) * 1.16); }
#commandes .frein { right: calc(var(--c) + var(--t) * 1.36 + env(safe-area-inset-right, 0px)); bottom: var(--b); }
#commandes .klaxon { width: var(--rond); height: var(--rond);
  right: calc(var(--c) + var(--t) * 1.53 + env(safe-area-inset-right, 0px)); bottom: calc(var(--b) + var(--t) * 1.2); border-radius: 50%; }
#commandes.vol .monte { bottom: calc(var(--b) + var(--t) * 1.18); width: var(--t); height: var(--t); }
#commandes.vol .descend { right: calc(var(--c) + env(safe-area-inset-right, 0px)); bottom: var(--b); }
#commandes.vol .gaz { width: var(--petit); height: var(--petit);
  right: calc(var(--c) + var(--t) * 1.24 + env(safe-area-inset-right, 0px)); bottom: calc(var(--b) + var(--t) * 1.1); }
#commandes.vol .frein { width: var(--petit); height: var(--petit);
  right: calc(var(--c) + var(--t) * 1.24 + env(safe-area-inset-right, 0px)); bottom: calc(var(--b) + var(--t) * .06); }
#commandes.vol .klaxon { right: calc(var(--c) + var(--t) * 2.26 + env(safe-area-inset-right, 0px)); bottom: calc(var(--b) + var(--t) * .12); }
#commandes .volant { left: calc(var(--c) - 6px + env(safe-area-inset-left, 0px)); bottom: calc(var(--b) - 8px);
  width: var(--roue); height: var(--roue); border-radius: 50%; background: rgba(255, 253, 247, .3); }
#commandes .volant svg path { stroke-width: 9; } #commandes .volant.appuye { transform: none; background: rgba(247, 196, 45, .4); }
/* écran couché et bas : le volant se serre, pour laisser sa place au bouton « Route » */
@media (orientation: landscape) and (max-height: 680px) { :root { --roue: calc(var(--t) * 1.9); } }
@media (max-height: 480px) { :root { --t: clamp(66px, 20vmin, 84px); }
  /* téléphone couché : le klaxon laisse la place au panneau d'une commune au long nom */
  #commandes .klaxon { right: calc(var(--c) + var(--t) * 1.36 + env(safe-area-inset-right, 0px)); } }
/* téléphone tenu droit : en vol, quatre boutons à droite ; le klaxon passe au-dessus au lieu de toucher la flèche de droite */
@media (orientation: portrait) and (max-width: 560px) { :root { --t: clamp(66px, 19vw, 84px); --c: 14px; }
  #commandes.vol .klaxon { right: calc(var(--c) + var(--t) * 1.24 + env(safe-area-inset-right, 0px)); bottom: calc(var(--b) + var(--t) * 2.22); } }`;

export function init(J) {
  J.commandes = {
    modes: ['boutons', 'volant', 'inclinaison'],
    regle: m => regleMode(J, m),
    calibre: () => {
      zeroPenche = null;
    },
    montre: oui => {
      J.commandes.force = oui;
    },
  };
  J.klaxonne = (duree = 0.5) => {
    tKlaxon = Math.max(tKlaxon, duree);
  };
  document.head.append(Object.assign(document.createElement('style'), { textContent: STYLE }));
  cree(J);
  clavier(J);
  protege();
  J.bus.ecoute('option', ({ cle, valeur }) => {
    if (cle === 'commande') regleMode(J, valeur);
  });
  addEventListener('blur', relache);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) relache();
  });
  J.bus.ecoute('choc', ({ force }) => {
    if (force > 2 && racine.classList.contains('visible') && J.options.son !== false) navigator.vibrate?.(35);
  });
  setInterval(() => montre(J), 200);
  if (J.options.commande === 'inclinaison') regleMode(J, 'inclinaison');
}
const relache = () => {
  enfonce.clear();
  tenus.clear();
  relis();
};

// Gauche et droite tenues ensemble (l'enfant change de pouce, ou appuie sur l'autre flèche avant de lâcher la première) : la dernière gagne.
// Les additionner donnerait zéro, et la voiture irait tout droit.
const sens = noms => {
  const n = noms.filter(q => q === 'gauche' || q === 'droite').at(-1);
  return n ? (n === 'gauche' ? 1 : -1) : 0;
};

// ── clavier ──
function clavier(J) {
  const occupe = e => /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.ctrlKey || e.metaKey || e.altKey;
  addEventListener('keydown', e => {
    if (occupe(e) || J.pause) return;
    const k = TOUCHES[e.code];
    if (k) {
      enfonce.add(k);
      if (!e.repeat || /^(Arrow|Space|Page)/.test(e.code)) e.preventDefault();
      return;
    }
    if (e.repeat) return;
    if (e.code === 'KeyV') J.vueSuivante?.();
    else if (e.code === 'KeyR') J.remetSurRoute?.();
    else if (e.code === 'KeyF') J.changeMode?.();
  });
  addEventListener('keyup', e => {
    const k = TOUCHES[e.code];
    if (k) enfonce.delete(k);
  });
}

// ── boutons tactiles ──
function cree(J) {
  racine = document.createElement('div');
  racine.id = 'commandes';
  racine.setAttribute('aria-label', 'Commandes de conduite');
  const bouton = (n, forme = n) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.tabIndex = -1;
    b.className = 'cmd ' + n;
    b.dataset.n = n;
    b.setAttribute('aria-label', NOMS[n] || n);
    b.innerHTML = `<svg viewBox="0 0 100 100" aria-hidden="true">${FORMES[forme]}</svg>`;
    racine.append(b);
    return (B[n] = b);
  };
  for (const n of ['gauche', 'droite', 'frein', 'gaz', 'monte', 'descend', 'klaxon']) bouton(n);
  const v = (B.volant = document.createElement('div'));
  v.className = 'cmd volant';
  v.dataset.n = 'volant';
  v.innerHTML =
    '<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M50 8a42 42 0 1 0 .01 0z"/><path d="M12 54h28M60 54h28M50 62v26"/><path class="plein" d="M38 46h24v14H38z"/></svg>';
  racine.append(v);
  document.body.append(racine);
  doigts(J);
}
// Chaque doigt tient un bouton ; il peut glisser vers le bouton voisin, et un appui un peu à côté compte aussi.
const A_COTE = 30, // un appui à moins de 30 pixels d'un bouton est pour lui
  GLISSE = 90, // un doigt posé plus loin, jusqu'à 90 pixels, prend le bouton s'il glisse dessus
  TOUR = 1.15; // volant à fond pour un sixième de tour (66 degrés) : un pouce d'enfant n'a pas à en faire plus
const centre = b => {
  const r = b.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2, r: r.width / 2 };
};
function boutonPres(x, y, marge) {
  let mieux = null,
    d0 = 1e9;
  for (const [n, b] of Object.entries(B)) {
    if (b.hidden || (!b.offsetParent && !b.getClientRects().length)) continue;
    const c = centre(b),
      d = Math.max(Math.abs(x - c.x), Math.abs(y - c.y)) - c.r;
    if (d < marge && d < d0) {
      d0 = d;
      mieux = n;
    }
  }
  return mieux;
}
/** Ce que valent les boutons, d'après les doigts posés en ce moment. */
function relis() {
  const n = new Set([...tenus.values()].map(o => o.n));
  for (const k in tactile) tactile[k] = +n.has(k);
  if (!n.has('volant')) volant = 0;
  for (const [k, b] of Object.entries(B)) b.classList.toggle('appuye', n.has(k));
}
/** Le doigt suit la couronne, comme sur un vrai volant ; posé au milieu, où un angle ne veut rien dire, il glisse à gauche ou à droite. */
function prendVolant(e, o) {
  const c = centre(B.volant);
  o.glisse = Math.hypot(e.clientX - c.x, e.clientY - c.y) < c.r * 0.45;
  o.a = Math.atan2(e.clientY - c.y, e.clientX - c.x);
  o.x = e.clientX;
  o.tour = -volant * TOUR; // un second doigt reprend le volant là où il est
}
function tourneVolant(e, o) {
  const c = centre(B.volant),
    x = e.clientX - c.x,
    y = e.clientY - c.y,
    a = Math.atan2(y, x);
  let d = 0;
  if (o.glisse) d = ((e.clientX - o.x) / (c.r * 0.6)) * TOUR;
  else if (Math.hypot(x, y) > c.r * 0.3) d = Math.atan2(Math.sin(a - o.a), Math.cos(a - o.a)); // en passant par le milieu, l'angle sauterait
  o.a = a;
  o.x = e.clientX;
  o.tour = borne(o.tour + d, -TOUR, TOUR); // jamais plus loin que « à fond » : au retour, le volant répond tout de suite
  volant = borne(-o.tour / TOUR, -1, 1);
}
function doigts(J) {
  const jeu = J.renderer.domElement,
    aCote = new Map(); // doigts posés sur le jeu, à côté des boutons
  const prend = (e, n) => {
    const o = { n };
    if (n === 'volant') prendVolant(e, o);
    tenus.set(e.pointerId, o);
    relis();
    navigator.vibrate?.(8);
  };
  addEventListener(
    'pointerdown',
    e => {
      if (e.pointerType === 'mouse' && e.button) return;
      if (e.pointerType !== 'mouse') J.touche = true;
      if (!racine.classList.contains('visible') || J.pause) return;
      if (e.target !== jeu && !racine.contains(e.target)) return;
      const n = boutonPres(e.clientX, e.clientY, A_COTE);
      if (!n) {
        const pres = boutonPres(e.clientX, e.clientY, GLISSE);
        if (pres) aCote.set(e.pointerId, pres);
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      prend(e, n);
    },
    true,
  );
  addEventListener(
    'pointermove',
    e => {
      const o = tenus.get(e.pointerId);
      if (!o) {
        // le pouce s'était posé juste à côté : dès qu'il arrive sur le bouton, le bouton est à lui, et la caméra le lâche
        const n = aCote.get(e.pointerId);
        if (!n || boutonPres(e.clientX, e.clientY, 0) !== n) return;
        aCote.delete(e.pointerId);
        e.stopPropagation();
        jeu.dispatchEvent(new PointerEvent('pointercancel', { pointerId: e.pointerId }));
        return prend(e, n);
      }
      e.stopPropagation();
      if (o.n === 'volant') return tourneVolant(e, o);
      const n = boutonPres(e.clientX, e.clientY, 26);
      if (!n || n === o.n || !voisins(n, o.n)) return;
      tenus.delete(e.pointerId); // remis en dernier : c'est l'appui le plus récent
      tenus.set(e.pointerId, { n });
      relis();
    },
    true,
  );
  const fin = e => {
    aCote.delete(e.pointerId);
    if (tenus.delete(e.pointerId)) relis();
  };
  addEventListener('pointerup', fin, true);
  addEventListener('pointercancel', fin, true);
}
const GROUPES = [
    ['gauche', 'droite'],
    ['gaz', 'frein', 'monte', 'descend'],
  ],
  voisins = (a, b) => GROUPES.some(g => g.includes(a) && g.includes(b));

// Rien ne doit zoomer ni ouvrir de menu pendant qu'un enfant tapote l'écran.
function protege() {
  const non = e => e.preventDefault(),
    libre = e => e.target.closest && e.target.closest('button, a, input, select, textarea, [role=button], [data-defile]');
  let dernier = 0;
  for (const n of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(n, non);
  document.addEventListener(
    'touchmove',
    e => {
      if (e.touches.length > 1 && e.cancelable) e.preventDefault();
    },
    { passive: false },
  );
  document.addEventListener('dblclick', non);
  document.addEventListener('contextmenu', non);
  document.addEventListener(
    'touchend',
    e => {
      const t = Date.now();
      if (t - dernier < 350 && !libre(e) && e.cancelable) e.preventDefault();
      dernier = t;
    },
    { passive: false },
  );
  document.addEventListener('selectstart', e => {
    if (!/^(INPUT|TEXTAREA)$/.test(e.target.tagName || '')) e.preventDefault();
  });
}

// ── inclinaison de la tablette ──
/** De combien de degrés le côté droit de l'écran est plus bas que le gauche. Par la pesanteur : juste aussi quand la tablette est tenue presque debout,
    là où les angles du navigateur sautent d'un coup de 180 degrés. */
export function penteEcran(beta, gamma, tourne) {
  const r = Math.PI / 180,
    x = Math.cos(beta * r) * Math.sin(gamma * r),
    y = Math.sin(beta * r),
    q = ((tourne % 360) + 360) % 360;
  return Math.asin(borne(q === 90 ? y : q === 270 ? -y : q === 180 ? -x : x, -1, 1)) / r;
}
let ecoute = false;
async function regleMode(J, mode) {
  J.options.commande = J.commandes.modes.includes(mode) ? mode : 'boutons';
  vu = '';
  if (J.options.commande !== 'inclinaison' || ecoute) return true;
  try {
    if (
      typeof DeviceOrientationEvent !== 'undefined' &&
      DeviceOrientationEvent.requestPermission &&
      (await DeviceOrientationEvent.requestPermission()) !== 'granted'
    )
      throw new Error('refusé');
  } catch {
    J.options.commande = 'boutons';
    return false;
  }
  ecoute = true;
  zeroPenche = null;
  addEventListener('deviceorientation', e => {
    if (e.beta === null) return;
    const a = penteEcran(e.beta, e.gamma, (screen.orientation && screen.orientation.angle) ?? window.orientation ?? 0);
    if (zeroPenche === null) zeroPenche = borne(a, -12, 12);
    const d = a - zeroPenche;
    penche = -Math.sign(d) * borne((Math.abs(d) - 2) / 15, 0, 1); // rien sous 2 degrés, à fond à 17
  });
  return true;
}

// ── manette de jeu ──
function manette(J) {
  const g = navigator.getGamepads ? [...navigator.getGamepads()].find(p => p && p.connected) : null;
  if (!g) return null;
  const b = i => (g.buttons[i] ? g.buttons[i].value : 0),
    zone = v => Math.sign(v) * borne((Math.abs(v) - 0.14) / 0.78, 0, 1), // à fond un peu avant le bord : beaucoup de manettes ne vont pas jusqu'à 1
    vol = J.joueur.mode === 'avion';
  const une = (i, f) => {
    const p = b(i) > 0.5;
    if (p && !manetteAvant[i]) f();
    manetteAvant[i] = p;
  };
  une(3, () => J.vueSuivante?.());
  une(4, () => J.changeMode?.());
  une(8, () => J.remetSurRoute?.());
  const x = zone(g.axes[0] || 0),
    y = zone(g.axes[1] || 0);
  return {
    dir: borne(-Math.sign(x) * Math.abs(x) ** 1.5 + b(14) - b(15), -1, 1),
    gaz: Math.max(b(7), b(0), vol ? 0 : b(12)),
    frein: Math.max(b(6), b(1), vol ? 0 : b(13)),
    monte: vol ? borne(-y + b(12) - b(13), -1, 1) : 0,
    main: b(2),
    klaxon: Math.max(b(5), b(10)),
  };
}

// Affiche les bons boutons : tactile seulement, selon le mode, le type de commande et l'accélérateur automatique.
function montre(J) {
  const vol = J.joueur.mode === 'avion',
    oui = J.commandes.force ?? (!J.pause && !J.charge && (J.qualite.tactile || J.touche)),
    auto = J.options.gazAuto && !vol,
    mode = J.options.commande || 'boutons',
    canadair = J.joueur.vehicule === 'canadair' && J.joueur.soute > 0.02,
    etat = [oui, vol, auto, mode, J.auto.actif, canadair].join();
  if (etat === vu) return;
  vu = etat;
  const prise = [vol, auto, mode].join();
  if (prise !== tenu) relache(); // le pilote rend la main, ou l'image se recouvre un instant : le doigt déjà posé sur le bouton continue à compter
  tenu = prise;
  if (oui) document.body.classList.add('doigts'); // une fois pour toutes : le bouton « Route » ne change plus de place
  document.body.classList.toggle('au-volant', mode === 'volant');
  racine.classList.toggle('visible', !!oui);
  racine.classList.toggle('vol', vol);
  racine.classList.toggle('auto', !!J.auto.actif);
  B.gauche.hidden = B.droite.hidden = mode !== 'boutons';
  B.volant.hidden = mode !== 'volant';
  B.monte.hidden = B.descend.hidden = !vol;
  B.gaz.hidden = !!auto;
  B.klaxon.firstElementChild.innerHTML = FORMES[canadair ? 'eau' : 'klaxon'];
}

let reculeVu = false;
export function maj(J, dt) {
  const e = J.entrees,
    k = n => (enfonce.has(n) ? 1 : 0),
    t = tactile,
    vol = J.joueur.mode === 'avion',
    m = manette(J),
    mode = J.options.commande || 'boutons';
  tKlaxon = Math.max(0, tKlaxon - dt);
  let dir = sens([...enfonce]) || sens([...tenus.values()].map(o => o.n)) || (m ? m.dir : 0);
  if (!dir && mode === 'volant') dir = volant;
  if (!dir && mode === 'inclinaison' && (J.qualite.tactile || J.touche)) dir = penche;
  const haut = k('haut'),
    bas = k('bas');
  e.dir = borne(dir, -1, 1);
  e.main = Math.max(vol ? 0 : k('main'), m ? m.main : 0);
  e.klaxon = Math.max(k('klaxon'), t.klaxon, tKlaxon > 0 ? 1 : 0, m ? m.klaxon : 0, vol ? k('main') : 0);
  e.frein = Math.max(k('frein'), t.frein, vol ? 0 : bas, m ? m.frein : 0);
  e.gaz = Math.max(k('gaz'), t.gaz, vol ? 0 : haut, m ? m.gaz : 0);
  if (J.options.gazAuto && !vol && !J.auto.actif && e.frein < 0.1 && e.main < 0.1) e.gaz = 1;
  if (e.frein > 0.5 && e.gaz > 0) e.gaz = 0;
  e.monte = vol ? borne(haut - bas + k('monte') - k('descend') + t.monte - t.descend + (m ? m.monte : 0), -1, 1) : 0;
  const r = J.joueur.rapport === 'R' && !vol;
  if (r !== reculeVu) {
    reculeVu = r;
    B.frein.classList.toggle('recule', r);
    B.frein.firstElementChild.innerHTML = FORMES[r ? 'recule' : 'frein'];
  }
  B.volant.firstElementChild.style.transform = `rotate(${(-volant * 97).toFixed(1)}deg)`;
}
