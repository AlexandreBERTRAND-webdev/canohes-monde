// Mode « Exploration (comme Google Earth) » : caméra libre autour d'un point visé au sol, recherche d'adresse avec vol jusqu'au lieu.
// Le joueur (J.joueur) suit le point visé pour que les blocs se chargent autour ; voiture et avion dorment (S.mode = 'exploration').
import * as THREE from 'three';
import { el } from './dom.js';
import { champAdresse, STYLE_ADRESSE } from './adresses.js';
import { communeEn } from './donnees.js';
import { commence } from './hud.js';
import { fermeTout } from './fenetres.js';
import * as accueil from './accueil.js';

const borne = (v, a, b) => (v < a ? a : v > b ? b : v),
  tour = a => Math.atan2(Math.sin(a), Math.cos(a)),
  rad = d => (d * Math.PI) / 180;
const DMIN = 40,
  DMAX = 30000,
  EMIN = rad(8),
  EMAX = rad(88.5),
  NORD = Math.PI / 2;

const V = { x: 0, y: 0, d: 600, a: NORD, e: rad(45), z: null }; // point visé, distance, cap du regard, hauteur du regard
let J,
  racine = null,
  actif = false,
  vol = null,
  repere = null,
  H = {};
const touches = new Set(),
  doigts = new Map();
const point = new THREE.Vector3(),
  cible = new THREE.Vector3(),
  rayon = new THREE.Raycaster(),
  ndc = new THREE.Vector2();

const STYLE = `
#explore { position: fixed; inset: 0; z-index: 12; pointer-events: none; font-family: "Baloo 2", system-ui, sans-serif; color: #1d2b4f; }
#explore[hidden] { display: none; }
#explore > * { pointer-events: auto; }
#explore .ex-haut { position: absolute; top: calc(8px + env(safe-area-inset-top, 0px)); left: 8px; width: min(440px, calc(100vw - 16px)); }
#explore .ex-ou { margin: 6px 0 0; display: inline-block; padding: 3px 12px; border-radius: 10px; background: rgba(255,253,247,.9); font-weight: 800; font-size: 14px; }
#explore .ex-ou:empty { display: none; }
#explore .adr-message { background: rgba(255,253,247,.95); border-radius: 10px; padding: 4px 10px; }
#explore .ex-outils { position: absolute; right: calc(8px + env(safe-area-inset-right, 0px)); top: 50%; transform: translateY(-40%); display: flex; flex-direction: column; gap: 7px; }
#explore .ex-b { width: 48px; height: 48px; border-radius: 14px; border: 3px solid #1d2b4f; background: rgba(255,253,247,.93); color: #1d2b4f; font: 800 20px "Baloo 2", system-ui, sans-serif; cursor: pointer; display: flex; align-items: center; justify-content: center; padding: 0; touch-action: none; user-select: none; -webkit-user-select: none; }
#explore .ex-b:active { background: #f7c42d; }
#explore .ex-boussole span { display: block; line-height: 1; font-size: 15px; text-align: center; }
#explore .ex-bas { position: absolute; left: 8px; bottom: calc(36px + env(safe-area-inset-bottom, 0px)); display: flex; flex-wrap: wrap; gap: 7px; max-width: calc(100vw - 16px); }
#explore .ex-bas button { font: 800 15px "Baloo 2", system-ui, sans-serif; padding: 9px 14px; border: 3px solid #1d2b4f; border-radius: 14px; background: rgba(255,253,247,.93); color: #1d2b4f; cursor: pointer; }
#explore .ex-credit { position: absolute; left: 8px; bottom: calc(3px + env(safe-area-inset-bottom, 0px)); font-size: 10px; background: rgba(255,253,247,.7); padding: 0 6px; border-radius: 6px; pointer-events: none; }
#explore .ex-pin { position: absolute; transform: translate(-50%, -100%); font-size: 34px; pointer-events: none; filter: drop-shadow(0 2px 2px rgba(0,0,0,.4)); }
#explore .ex-pin[hidden] { display: none; }
@media (max-height: 520px) { #explore .ex-outils { top: auto; bottom: 30px; transform: none; flex-flow: column wrap-reverse; max-height: calc(100dvh - 40px); } #explore .ex-b { width: 42px; height: 42px; } }
`;

/** Ce que l'écran montre du sol, en mètres par pixel, au point visé. */
const echelle = () => (2 * V.d * Math.tan(rad(J.camera.fov) / 2)) / innerHeight;
/** Déplace le point visé : « droite » et « devant » en mètres, dans le repère du regard. */
function glisse(droite, devant) {
  V.x += Math.sin(V.a) * droite + Math.cos(V.a) * devant;
  V.y += -Math.cos(V.a) * droite + Math.sin(V.a) * devant;
}
/** Le point reste au-dessus du département. */
function retient() {
  const C = J.monde.C;
  if (J.monde.existe(J.monde.cle(V.x, V.y))) {
    V.dedans = [V.x, V.y];
    return;
  }
  // un peu au-delà du bord reste permis (mer, voisins), pas plus de 6 km
  const [x0, y0] = V.dedans || [V.x, V.y],
    loin = Math.hypot(V.x - x0, V.y - y0);
  if (loin > 3 * C) {
    V.x = x0 + ((V.x - x0) * 3 * C) / loin;
    V.y = y0 + ((V.y - y0) * 3 * C) / loin;
  }
}
/** Point du sol (plan à la hauteur visée) sous un point de l'écran, ou null vers le ciel. */
function sousLeDoigt(px, py) {
  ndc.set((px / innerWidth) * 2 - 1, 1 - (py / innerHeight) * 2);
  rayon.setFromCamera(ndc, J.camera);
  const { origin: o, direction: r } = rayon.ray;
  J.monde.versScene(V.x, V.y, V.z, point);
  const t = (point.y - o.y) / r.y;
  if (!(t > 0) || t > V.d * 6) return null;
  return { x: V.x + (o.x + r.x * t - point.x), y: V.y - (o.z + r.z * t - point.z) };
}
/** Zoom : k < 1 approche. Le lieu sous (px, py) reste sous le doigt. */
function zoome(k, px, py) {
  vol = null;
  const d = borne(V.d * k, DMIN, DMAX),
    vrai = d / V.d,
    p = px === undefined ? null : sousLeDoigt(px, py);
  if (p) {
    V.x = p.x + (V.x - p.x) * vrai;
    V.y = p.y + (V.y - p.y) * vrai;
  }
  V.d = d;
}
const tourne = da => {
  vol = null;
  V.a = tour(V.a + da);
};
const incline = de => {
  vol = null;
  V.e = borne(V.e + de, EMIN, EMAX);
};

/** Vol jusqu'à un lieu : on monte d'autant plus qu'il est loin, puis on redescend. */
function vole(but, duree) {
  const de = { x: V.x, y: V.y, d: V.d, a: V.a, e: V.e },
    a = { d: 320, e: rad(45), a: V.a, ...but },
    m = Math.hypot(a.x - de.x, a.y - de.y);
  vol = { de, a, t: 0, duree: duree ?? borne(1.2 + m / 14000, 1.2, 4.5), haut: borne(m * 0.6, 0, 16000) };
}
function avanceVol(dt) {
  vol.t = Math.min(1, vol.t + dt / vol.duree);
  const { de, a, t, haut } = vol,
    u = t * t * (3 - 2 * t),
    w = borne((t - 0.12) / 0.76, 0, 1),
    s = w * w * (3 - 2 * w); // on s'élève avant de partir, on arrive avant de redescendre
  V.x = de.x + (a.x - de.x) * s;
  V.y = de.y + (a.y - de.y) * s;
  V.d = Math.exp(Math.log(de.d) + (Math.log(a.d) - Math.log(de.d)) * u) + Math.max(0, haut - Math.max(de.d, a.d)) * Math.sin(Math.PI * t);
  V.a = tour(de.a + tour(a.a - de.a) * u);
  V.e = de.e + (a.e - de.e) * u;
  if (t >= 1) vol = null;
}
function allerA({ x, y, cx = x, cy = y }) {
  repere = { x: cx, y: cy }; // la vraie place : le sommet du Canigou, pas la route la plus proche
  vole({ x: cx, y: cy, a: NORD });
}

// ── gestes sur l'image ──
function gestes(canvas) {
  const moyenne = () => {
    const [a, b] = [...doigts.values()];
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, n: Math.hypot(b.x - a.x, b.y - a.y), ang: Math.atan2(b.y - a.y, b.x - a.x) };
  };
  let avant = null,
    geste = null,
    dernier = { t: 0, x: 0, y: 0 },
    pose = null;
  canvas.addEventListener('pointerdown', e => {
    if (!actif) return;
    doigts.set(e.pointerId, { x: e.clientX, y: e.clientY, tourne: e.button === 2 || e.button === 1 || e.ctrlKey || e.shiftKey });
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      /* pointeur déjà relâché */
    }
    vol = null;
    avant = doigts.size === 2 ? moyenne() : null;
    geste = null;
    pose = doigts.size === 1 ? { x: e.clientX, y: e.clientY, t: e.timeStamp } : null;
    document.activeElement?.blur?.();
  });
  canvas.addEventListener('pointermove', e => {
    const d = doigts.get(e.pointerId);
    if (!actif || !d) return;
    const dx = e.clientX - d.x,
      dy = e.clientY - d.y;
    d.x = e.clientX;
    d.y = e.clientY;
    if (doigts.size === 1) {
      if (d.tourne) {
        tourne(-dx * 0.006);
        incline(dy * 0.005);
      } else {
        const m = echelle();
        glisse(-dx * m, (dy * m) / Math.max(0.35, Math.sin(V.e)));
      }
      return;
    }
    if (doigts.size !== 2 || !avant) return;
    const ici = moyenne();
    // deux doigts côte à côte qui montent ou descendent ensemble : inclinaison. Sinon pincer et tourner.
    if (!geste) {
      const [a, b] = [...doigts.values()],
        dY = Math.abs(ici.y - avant.y),
        autre = Math.abs(ici.n - avant.n) + Math.abs(tour(ici.ang - avant.ang)) * ici.n + Math.abs(ici.x - avant.x);
      if (dY + autre < 6) return;
      geste = dY > 1.5 * autre && Math.abs(a.y - b.y) < Math.abs(a.x - b.x) ? 'incline' : 'pince';
    }
    if (geste === 'incline') incline((ici.y - avant.y) * 0.006);
    else {
      if (ici.n > 10 && avant.n > 10) zoome(avant.n / ici.n, ici.x, ici.y);
      tourne(tour(ici.ang - avant.ang));
      const m = echelle();
      glisse(-(ici.x - avant.x) * m, ((ici.y - avant.y) * m) / Math.max(0.35, Math.sin(V.e)));
    }
    avant = ici;
  });
  const fin = e => {
    if (!doigts.delete(e.pointerId)) return;
    avant = null;
    // deux touchers rapprochés : on s'approche de ce point
    if (actif && e.type === 'pointerup' && pose && e.timeStamp - pose.t < 300 && Math.hypot(e.clientX - pose.x, e.clientY - pose.y) < 10) {
      if (e.timeStamp - dernier.t < 350 && Math.hypot(e.clientX - dernier.x, e.clientY - dernier.y) < 30) {
        const p = sousLeDoigt(e.clientX, e.clientY);
        if (p) vole({ ...p, d: borne(V.d * 0.45, DMIN, DMAX), e: V.e }, 0.6);
        dernier.t = 0;
      } else dernier = { t: e.timeStamp, x: e.clientX, y: e.clientY };
    }
  };
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(n, fin);
  canvas.addEventListener(
    'wheel',
    e => {
      if (!actif) return;
      e.preventDefault();
      const k = e.deltaMode === 1 ? 33 : 1;
      zoome(Math.exp(borne(e.deltaY * k, -400, 400) * 0.0016), e.clientX, e.clientY);
    },
    { passive: false },
  );
  addEventListener('keydown', e => {
    if (!actif || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.ctrlKey || e.metaKey || e.altKey) return;
    const c = e.shiftKey && e.code.startsWith('Arrow') ? 'Maj' + e.code : e.code;
    if (/^(Maj)?Arrow|^Page|^Numpad(Add|Subtract)$|^Key[QAEZWSD]$/.test(c) || e.key === '+' || e.key === '-') {
      touches.add(e.key === '+' ? 'plus' : e.key === '-' ? 'moins' : c);
      e.preventDefault();
    } else if (e.code === 'KeyN') vole({ x: V.x, y: V.y, d: V.d, e: V.e, a: NORD }, 0.7);
  });
  addEventListener('keyup', e => {
    for (const c of [e.code, 'Maj' + e.code, 'plus', 'moins']) touches.delete(c);
  });
  addEventListener('blur', () => {
    touches.clear();
    doigts.clear();
  });
}

/** Bouton qui agit tant qu'on le tient. */
function tenu(nom, texte, code, classe_ = '') {
  const lache = () => touches.delete(code);
  return el(
    'button',
    {
      class: 'ex-b ' + classe_,
      'aria-label': nom,
      title: nom,
      on: {
        pointerdown: e => {
          e.preventDefault();
          vol = null;
          touches.add(code);
          e.currentTarget.setPointerCapture?.(e.pointerId);
        },
        pointerup: lache,
        pointercancel: lache,
        lostpointercapture: lache,
        click: e => {
          if (e.detail === 0) {
            // au clavier : un cran
            touches.add(code);
            setTimeout(lache, 250);
          }
        },
      },
    },
    texte,
  );
}

function construit() {
  const style = el('style', {});
  style.textContent = STYLE_ADRESSE + STYLE;
  document.head.append(style);
  const { boite } = champAdresse(el, allerA, { exemple: 'Aller à une adresse (66)', bouton: 'Aller' });
  H.ou = el('p', { class: 'ex-ou' });
  H.aiguille = el('span', {}, '▲', el('br', {}), 'N');
  H.pin = el('div', { class: 'ex-pin', 'aria-hidden': 'true', hidden: true }, '📍');
  racine = el(
    'div',
    { id: 'explore', hidden: true },
    H.pin,
    el('div', { class: 'ex-haut' }, boite, H.ou),
    el(
      'div',
      { class: 'ex-outils' },
      el('button', { class: 'ex-b ex-boussole', 'aria-label': 'Remettre le nord en haut', title: 'Nord en haut', on: { click: () => vole({ x: V.x, y: V.y, d: V.d, e: V.e, a: NORD }, 0.7) } }, H.aiguille),
      tenu('Zoomer', '+', 'plus'),
      tenu('Dézoomer', '−', 'moins'),
      tenu('Tourner à gauche', '⟲', 'KeyQ'),
      tenu('Tourner à droite', '⟳', 'KeyE'),
      tenu('Vue plus à plat (voir d’en haut)', '⤓', 'PageUp'),
      tenu('Vue plus penchée (voir l’horizon)', '⤒', 'PageDown'),
    ),
    el(
      'div',
      { class: 'ex-bas' },
      el('button', { on: { click: () => joue('voiture') } }, '🚗 Rouler ici'),
      el('button', { on: { click: () => joue('avion') } }, '✈️ Voler ici'),
      el('button', { on: { click: () => vole({ x: V.x, y: V.y, d: 26000, e: rad(70), a: NORD }, 1.8) } }, '🗺️ Vue d’ensemble'),
      el('button', { on: { click: () => location.assign(location.pathname) } }, '↩ Accueil'),
    ),
    el('div', { class: 'ex-credit' }, 'IGN, cadastre, Copernicus, Sentinel-2 cloudless par EOX, © OpenStreetMap · Alexandre BERTRAND, projet non officiel'),
  );
  document.body.append(racine);
}

/** Entre en exploration au-dessus de (x, y). */
export function entre(x, y, { marque = false } = {}) {
  const S = J.joueur;
  fermeTout(J);
  if (J.auto.actif) J.auto.arrete?.({ net: true });
  actif = true;
  Object.assign(S, { mode: 'exploration', v: 0, dir: 0, tangage: 0, roulis: 0, auSol: false });
  Object.assign(V, { x, y, d: 1400, a: NORD, e: rad(65), z: null, dedans: [x, y] });
  repere = marque ? { x, y } : null;
  J.ui.enJeu = false;
  J.ui.cadre.hidden = true;
  document.body.classList.remove('en-jeu');
  J.commandes.montre(false);
  if (J.parc.G) J.parc.G.visible = false;
  J.camera.up.set(0, 1, 0);
  J.camera.fov = innerWidth < innerHeight ? 70 : 55;
  J.camera.updateProjectionMatrix();
  racine.hidden = false;
  vole({ x, y, d: 300, e: rad(42) }, 2.2);
}

/** Quitte l'exploration et joue à l'endroit visé. */
async function joue(mode) {
  const { x, y, a } = V;
  actif = false;
  touches.clear();
  doigts.clear();
  vol = null;
  racine.hidden = true;
  const S = J.joueur;
  Object.assign(S, { mode: 'voiture', x, y, cap: a, hauteurSol: 0, auSol: true });
  J.camera.fov = innerWidth < innerHeight ? 78 : 62;
  J.camera.updateProjectionMatrix();
  J.commandes.montre(undefined);
  if (J.parc.G) J.parc.G.visible = true;
  J.vue.nom = 'poursuite';
  J.vueNette();
  commence();
  await J.teleporte(x, y, a);
  accueil.pars(mode === 'avion' ? 'vol' : 'conduis');
}

export function init(jeu) {
  J = jeu;
  construit();
  gestes(J.renderer.domElement);
  J.explore = { entre, allerA, vole, vue: V, actif: () => actif };
}

let prochain = 0;
export function maj(jeu, dt, t) {
  if (!actif) return;
  const S = J.joueur,
    M = J.monde;
  if (J.dtReel > dt) dt = Math.min(0.2, J.dtReel);
  if (J.parc.G) J.parc.G.visible = false;
  const k = n => (touches.has(n) ? 1 : 0);
  if (touches.size) {
    vol = null;
    const m = V.d * 0.7 * dt;
    glisse((k('ArrowRight') + k('KeyD') - k('ArrowLeft') - k('KeyA')) * m, (k('ArrowUp') + k('KeyW') + k('KeyZ') - k('ArrowDown') - k('KeyS')) * m);
    const z = k('moins') + k('NumpadSubtract') - k('plus') - k('NumpadAdd');
    if (z) zoome(Math.exp(z * 1.4 * dt));
    V.a = tour(V.a + (k('KeyQ') + k('MajArrowLeft') - k('KeyE') - k('MajArrowRight')) * 1.3 * dt);
    V.e = borne(V.e + (k('PageUp') + k('MajArrowUp') - k('PageDown') - k('MajArrowDown')) * 0.9 * dt, EMIN, EMAX);
  }
  if (vol) avanceVol(Math.min(1, J.dtReel || dt)); // le vol suit la montre, même sur un appareil lent
  retient();
  // la hauteur du sol visé arrive avec les blocs : on la suit en douceur
  const sol = Math.max(0, M.solEn(V.x, V.y) || 0);
  V.z = V.z === null ? sol : V.z + (sol - V.z) * (1 - Math.exp(-3 * dt));
  const c = Math.cos(V.a),
    s = Math.sin(V.a),
    plat = V.d * Math.cos(V.e),
    cx = V.x - c * plat,
    cy = V.y - s * plat,
    cz = Math.max(V.z + V.d * Math.sin(V.e), (M.solEn(cx, cy) || 0) + 25, 25);
  M.versScene(cx, cy, cz, J.camera.position);
  M.versScene(V.x, V.y, V.z, cible);
  J.camera.up.set(0, 1, 0);
  J.camera.lookAt(cible);
  J.camera.updateMatrixWorld();
  const h = cz - sol;
  Object.assign(S, { x: V.x, y: V.y, cap: V.a, v: 0, hauteurSol: h, z: sol + h });
  H.aiguille.style.transform = `rotate(${(((V.a - NORD) * 180) / Math.PI).toFixed(1)}deg)`;
  H.pin.hidden = !repere;
  if (repere) {
    M.versScene(repere.x, repere.y, Math.max(0, M.solEn(repere.x, repere.y) || 0) + 2, point).project(J.camera);
    H.pin.hidden = point.z > 1 || Math.abs(point.x) > 1 || Math.abs(point.y) > 1;
    H.pin.style.left = (((point.x + 1) / 2) * innerWidth).toFixed(0) + 'px';
    H.pin.style.top = (((1 - point.y) / 2) * innerHeight).toFixed(0) + 'px';
  }
  if (t > prochain) {
    prochain = t + 400;
    const com = communeEn(V.x, V.y);
    H.ou.textContent = com ? com.n : '';
  }
}
