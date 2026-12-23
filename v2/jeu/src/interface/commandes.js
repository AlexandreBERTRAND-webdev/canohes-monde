// Commandes de conduite : clavier, manette, boutons tactiles, volant tactile, inclinaison de la tablette. Écrit J.entrees à chaque image.
// Domaine Véhicules. Ce module crée #commandes (bas de l'écran) et rien d'autre ; le reste de l'écran appartient au domaine Interface.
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
const enfonce = new Set(),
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
  route: '<path d="M34 84 44 16M66 84 56 16" /><path stroke-dasharray="11 10" d="M50 82V18" />',
};
const NOMS = { gauche: 'Gauche', droite: 'Droite', gaz: 'Avance', frein: 'Freine', monte: 'Monte', descend: 'Descends', klaxon: 'Klaxon' };

const STYLE = `
#commandes { --t: clamp(78px, 15.5vmin, 122px); --petit: max(58px, calc(var(--t) * .8)); --rond: max(58px, calc(var(--t) * .66)); --b: calc(var(--bas, clamp(28px, 22dvh, 260px)) + env(safe-area-inset-bottom, 0px));
  --c: var(--cote, clamp(22px, 5vw, 90px));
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
  width: calc(var(--t) * 2.15); height: calc(var(--t) * 2.15); border-radius: 50%; background: rgba(255, 253, 247, .3); }
#commandes .volant svg path { stroke-width: 9; } #commandes .volant.appuye { transform: none; background: rgba(247, 196, 45, .4); }
#commandes .secours { position: absolute; left: 50%; bottom: calc(var(--b) + var(--t) * .2); transform: translateX(-50%); display: flex;
  align-items: center; gap: 8px; min-height: 62px; padding: 4px 22px 4px 10px; border-radius: 31px; border: 3px solid #1d2b4f;
  background: #f7c42d; color: #1d2b4f; font: 800 18px "Baloo 2", system-ui, sans-serif; pointer-events: auto; }
#commandes .secours svg { width: 44px; height: 44px; }
#commandes .secours[hidden] { display: none; }
@media (max-height: 480px) { #commandes { --t: clamp(66px, 20vmin, 84px); }
  /* téléphone couché : le klaxon laisse la place au panneau d'une commune au long nom */
  #commandes .klaxon { right: calc(var(--c) + var(--t) * 1.36 + env(safe-area-inset-right, 0px)); } }
/* téléphone tenu droit : en vol, quatre boutons à droite ; le klaxon passe au-dessus au lieu de toucher la flèche de droite */
@media (orientation: portrait) and (max-width: 560px) { #commandes { --t: clamp(66px, 19vw, 84px); --c: 14px; }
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
  for (const k in tactile) tactile[k] = 0;
  volant = 0;
  for (const b of Object.values(B)) b.classList.remove('appuye');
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
  const s = (B.secours = document.createElement('button'));
  s.type = 'button';
  s.className = 'secours';
  s.hidden = true;
  s.innerHTML = `<svg viewBox="0 0 100 100" aria-hidden="true">${FORMES.route}</svg>Remets-moi sur la route`;
  s.addEventListener('click', () => J.remetSurRoute?.());
  racine.append(s);
  document.body.append(racine);
  doigts(J);
}
// Chaque doigt tient un bouton ; il peut glisser vers le bouton voisin, et un appui un peu à côté compte aussi.
function doigts(J) {
  const tenus = new Map(),
    centre = b => {
      const r = b.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2, r: r.width / 2 };
    };
  const boutonPres = (x, y, marge) => {
    let mieux = null,
      d0 = 1e9;
    for (const [n, b] of Object.entries(B)) {
      if (n === 'secours' || b.hidden || (!b.offsetParent && !b.getClientRects().length)) continue;
      const c = centre(b),
        d = Math.max(Math.abs(x - c.x), Math.abs(y - c.y)) - c.r;
      if (d < marge && d < d0) {
        d0 = d;
        mieux = n;
      }
    }
    return mieux;
  };
  const pose = (n, v) => {
    if (n === 'volant') {
      if (!v) volant = 0;
    } else tactile[n] = v;
    B[n].classList.toggle('appuye', !!v);
  };
  const tourneVolant = (e, o) => {
    const c = centre(B.volant),
      a = Math.atan2(e.clientY - c.y, e.clientX - c.x);
    let d = a - o.a;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    o.a = a;
    o.tour = borne(o.tour + d, -2.2, 2.2);
    volant = borne(-o.tour / 1.7, -1, 1);
  };
  addEventListener(
    'pointerdown',
    e => {
      if (e.pointerType === 'mouse' && e.button) return;
      if (e.pointerType !== 'mouse') J.touche = true;
      if (!racine.classList.contains('visible') || J.pause) return;
      const surJeu = e.target === J.renderer.domElement || racine.contains(e.target);
      if (!surJeu || e.target.closest?.('.secours')) return;
      const n = boutonPres(e.clientX, e.clientY, 30);
      if (!n) return;
      e.preventDefault();
      e.stopPropagation();
      const o = { n, a: 0, tour: 0 };
      if (n === 'volant') {
        const c = centre(B.volant);
        o.a = Math.atan2(e.clientY - c.y, e.clientX - c.x);
      }
      tenus.set(e.pointerId, o);
      pose(n, 1);
      navigator.vibrate?.(8);
    },
    true,
  );
  addEventListener(
    'pointermove',
    e => {
      const o = tenus.get(e.pointerId);
      if (!o) return;
      e.stopPropagation();
      if (o.n === 'volant') return tourneVolant(e, o);
      const n = boutonPres(e.clientX, e.clientY, 26);
      if (n === o.n || n === 'volant') return;
      if (n && voisins(n, o.n)) {
        pose(o.n, 0);
        o.n = n;
        pose(n, 1);
      }
    },
    true,
  );
  const fin = e => {
    const o = tenus.get(e.pointerId);
    if (!o) return;
    tenus.delete(e.pointerId);
    if (![...tenus.values()].some(q => q.n === o.n)) pose(o.n, 0);
  };
  addEventListener('pointerup', fin, true);
  addEventListener('pointercancel', fin, true);
  addEventListener('blur', () => tenus.clear());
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
    const o = (screen.orientation && screen.orientation.angle) ?? window.orientation ?? 0,
      a = o === 90 ? e.beta : o === 270 || o === -90 ? -e.beta : o === 180 ? -e.gamma : e.gamma;
    if (zeroPenche === null) zeroPenche = borne(a, -12, 12);
    const d = a - zeroPenche,
      m = Math.abs(d) < 2.5 ? 0 : (Math.abs(d) - 2.5) / 19;
    penche = -borne(Math.sign(d) * m, -1, 1);
  });
  return true;
}

// ── manette de jeu ──
function manette(J) {
  const g = navigator.getGamepads ? [...navigator.getGamepads()].find(p => p && p.connected) : null;
  if (!g) return null;
  const b = i => (g.buttons[i] ? g.buttons[i].value : 0),
    zone = v => (Math.abs(v) < 0.14 ? 0 : (v - Math.sign(v) * 0.14) / 0.86),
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
  B.secours.hidden = !(J.joueur.coince && J.options.aide === false) || !!document.querySelector('#secours:not([hidden])');
  if (B.secours.hidden === false) racine.classList.add('visible');
  if (etat === vu) return;
  vu = etat;
  const prise = [oui, vol, auto, mode].join();
  if (prise !== tenu) relache(); // le pilote rend la main : le doigt déjà posé sur le bouton doit continuer à compter
  tenu = prise;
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
  let dir = k('gauche') - k('droite') + t.gauche - t.droite + (m ? m.dir : 0);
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
