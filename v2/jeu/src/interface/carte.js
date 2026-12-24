// Domaine Interface enfant : mini-carte ronde (toujours visible) et grande carte du département (on touche pour y aller).
import { el, memoire, classe } from './dom.js';
import { dessin } from './dessins.js';
import { D, communeEn, versCommune } from './donnees.js';
import { ouvre } from './fenetres.js';
import { fiche } from './destinations.js';
import { surCarte } from './missions.js';
import * as collection from './collection.js';
import { balise } from '../noyau/images.js';

const ENCRE = '#1d2b4f',
  SANG = '#d5232f',
  OR = '#f7c42d';
let J,
  prochain = 0,
  relief = null;

// ── fond de la mini-carte : une image de 2 km de côté par bloc, dessinée une fois au chargement du bloc ──
const COTE = 1000,
  TUILES = new Map();
const TEINTES = [
  [214, 230, 170],
  [203, 215, 160],
  [232, 218, 180],
  [219, 217, 150],
  [198, 222, 160],
  [168, 206, 142],
  [148, 194, 142],
  [212, 205, 192],
  [246, 230, 184],
  [240, 232, 216],
  [224, 224, 224],
  [212, 223, 172],
  [204, 227, 162],
  [140, 208, 232],
  [174, 222, 148],
  [212, 230, 180],
  [236, 184, 146],
  [212, 204, 196],
  [230, 228, 222],
  [236, 228, 214],
];
const BATI = [226, 190, 158];

const EAU = TEINTES[13];
/** En mer, le fond est noté « sable » : c'est son altitude qui dit que c'est de l'eau. Renvoie la fonction eau(colonne, rangée) d'un bloc, sur une grille de n. */
function merDuBloc(b, n) {
  const H = b.H,
    T = b.meta.ter,
    g = T && (T.n - 1) / n; // les altitudes sont rangées du sud au nord, l'image du nord au sud
  if (!H || !g) return () => false;
  return (c, r) => T.z0 + T.dz * H[Math.round((n - r) * g) * T.n + Math.round(c * g)] < -0.4;
}
function* dessineBloc(b) {
  if (!b.natures || !b.meta.sol) return;
  const n = COTE / 2,
    sol = b.natures,
    ns = b.meta.sol.n,
    occ = b.occ,
    no = b.meta.occ?.n || 0,
    im = new ImageData(n, n),
    px = im.data,
    f = ns / n,
    g = no / n,
    enMer = merDuBloc(b, n),
    bati = (x, y) => (occ[(y | 0) * (no >> 3) + (x >> 3)] >> (7 - (x & 7))) & 1; // 750 000 lectures par bloc : aucun objet créé ici
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const s = sol[((r * f) | 0) * ns + ((c * f) | 0)];
      let t = TEINTES[s] || TEINTES[0];
      if ((s === 8 || s === 13) && enMer(c, r)) t = EAU;
      else if (occ) {
        const x = c * g,
          y = r * g;
        if (bati(x + 0.5, y + 0.5) + bati(x + 2.5, y + 1.5) + bati(x + 1.5, y + 3) > 1) t = BATI;
      }
      const i = (r * n + c) * 4;
      px[i] = t[0];
      px[i + 1] = t[1];
      px[i + 2] = t[2];
      px[i + 3] = 255;
    }
    if (r % 25 === 24) yield;
  }
  const brut = document.createElement('canvas');
  brut.width = brut.height = n;
  brut.getContext('2d').putImageData(im, 0, 0);
  const cv = document.createElement('canvas');
  cv.width = cv.height = COTE;
  const k = cv.getContext('2d');
  k.imageSmoothingQuality = 'high';
  k.drawImage(brut, 0, 0, COTE, COTE);
  yield;
  traceRoutes(k, b);
  TUILES.set(b.cle, cv);
}
const rangRoute = r => (r.n === 5 ? 0 : r.n === 2 || (r.n === 1 && /^A/.test(r.num || '')) ? 3 : r.num ? 2 : 1);
const TRAITS = [
  { w: 2, c: '#c9ab7d' },
  { w: 5, c: '#ffffff', b: '#b9ae9b' },
  { w: 7, c: '#ffd873', b: '#b98f35' },
  { w: 9, c: '#f79a5e', b: '#b35a28' },
];
function traceRoutes(k, b) {
  const p = [0, 1, 2, 3].map(() => new Path2D()),
    e = COTE / 2000;
  for (const r of b.meta.routes || []) {
    const q = p[rangRoute(r)];
    for (let i = 0; i < r.p.length; i += 3) q[i ? 'lineTo' : 'moveTo']((r.p[i] - b.x0) * e, COTE - (r.p[i + 1] - b.y0) * e);
  }
  k.lineCap = k.lineJoin = 'round';
  TRAITS.forEach((t, i) => {
    if (t.b) {
      k.strokeStyle = t.b;
      k.lineWidth = t.w + 2.5;
      k.stroke(p[i]);
    }
  });
  TRAITS.forEach((t, i) => {
    k.strokeStyle = t.c;
    k.lineWidth = t.w;
    k.stroke(p[i]);
  });
}

// ── mini-carte ──
let portee = 260;
function mini(t) {
  const cv = J.ui.H.mini.firstElementChild,
    k = cv.getContext('2d'),
    S = J.joueur,
    R = cv.width / 2,
    vol = S.mode === 'avion',
    a = S.cap - Math.PI / 2;
  portee += ((vol ? Math.max(1400, (S.hauteurSol || 0) * 3) : 230 + Math.min(420, Math.abs(S.v) * 11)) - portee) * 0.12;
  const e = R / portee,
    cy = R * (vol ? 1.12 : 1.3),
    X = x => (x - S.x) * e,
    Y = y => -(y - S.y) * e;
  k.setTransform(1, 0, 0, 1, 0, 0);
  k.fillStyle = '#dbe5b4';
  k.fillRect(0, 0, cv.width, cv.height);
  k.translate(R, cy);
  k.rotate(a);
  const mer = fondLointain(k, S, e, portee * 2.1);
  if (!mer) {
    k.fillStyle = '#dbe5b4';
    k.fillRect(-R * 3, -R * 3, R * 6, R * 6);
  }
  for (const [c, im] of TUILES) {
    const [i, j] = c.split('_').map(Number),
      x = i * 2000,
      y = j * 2000;
    if (Math.abs(x + 1000 - S.x) < portee * 2 + 1000 && Math.abs(y + 1000 - S.y) < portee * 2 + 1000)
      k.drawImage(im, X(x) - 0.5, Y(y + 2000) - 0.5, 2000 * e + 1, 2000 * e + 1);
  }
  k.lineCap = k.lineJoin = 'round';
  if (vol && D.carte) routesFond(k, X, Y, [S.x - portee * 2, S.y - portee * 2, S.x + portee * 2, S.y + portee * 2], 0.8);
  if (J.options.joueurs !== false) for (const q of J.comptes?.routesAutres || []) trace(k, q.points, X, Y, J.comptes.couleur(q.pseudo), 4, 0.75);
  itineraire(k, X, Y, 9);
  for (const l of D.lieux)
    if (Math.abs(l.x - S.x) < portee * 2 && Math.abs(l.y - S.y) < portee * 2) etoile(k, X(l.x), Y(l.y), 13, collection.aEtoile(l.id));
  const but = surCarte();
  if (but) missionSurCarte(k, but, X, Y);
  bordEtoile(k, S, e, R, cy, a, but);
  k.setTransform(1, 0, 0, 1, R, cy);
  fleche(k, 17);
  J.ui.H.nord.style.transform = `translate(-50%,-50%) rotate(${a}rad) translateY(calc(var(--mini) * -.5)) rotate(${-a}rad)`;
}
/** Sous les blocs chargés : la carte du relief, pour ne jamais voir de trou. */
function fondLointain(k, S, e, r) {
  if (!relief || !D.carte) return false;
  const [x0, y0, x1, y1] = D.carte.boite;
  k.globalAlpha = 1;
  k.imageSmoothingEnabled = true;
  laMer(k, x => (x - S.x) * e, y => -(y - S.y) * e, r * e * 2); // au large, l'image du relief s'arrête
  k.drawImage(relief, (x0 - S.x) * e, -(y1 - S.y) * e, (x1 - x0) * e, (y1 - y0) * e);
  return true;
}
const MISSION = '#0e9f8e';
/** But de la mission en cours, et la route qui y mène. */
function missionSurCarte(k, but, X, Y) {
  if (but.pts) {
    trace(k, but.pts, X, Y, '#fff', 13);
    trace(k, but.pts, X, Y, MISSION, 9);
  }
  pastille(k, X(but.x), Y(but.y), 13);
}
function pastille(k, x, y, r) {
  k.beginPath();
  k.arc(x, y, r, 0, 2 * Math.PI);
  k.fillStyle = MISSION;
  k.strokeStyle = '#fff';
  k.lineWidth = 5;
  k.stroke();
  k.fill();
}
/** Le but de la mission, sinon l'étoile la plus proche : posé au bord de la mini-carte pour donner la direction. */
function bordEtoile(k, S, e, R, cy, a, but) {
  let best = but,
    bd = 9000;
  for (const l of but ? [] : D.lieux)
    if (!collection.aEtoile(l.id)) {
      const d = Math.hypot(l.x - S.x, l.y - S.y);
      if (d < bd) {
        bd = d;
        best = l;
      }
    }
  if (!best) return;
  const x = (best.x - S.x) * e,
    y = -(best.y - S.y) * e,
    sx = x * Math.cos(a) - y * Math.sin(a),
    sy = x * Math.sin(a) + y * Math.cos(a) + cy - R,
    h = Math.hypot(sx, sy);
  if (h < R - 24) return;
  k.save();
  k.setTransform(1, 0, 0, 1, R, R);
  if (but) pastille(k, (sx / h) * (R - 24), (sy / h) * (R - 24), 12);
  else etoile(k, (sx / h) * (R - 24), (sy / h) * (R - 24), 11, false);
  k.restore();
}
function trace(k, pts, X, Y, couleur, l, alpha = 1) {
  k.globalAlpha = alpha;
  k.strokeStyle = couleur;
  k.lineWidth = l;
  k.beginPath();
  pts.forEach((q, i) => k[i ? 'lineTo' : 'moveTo'](X(q[0]), Y(q[1])));
  k.stroke();
  k.globalAlpha = 1;
}
/** Ce qui reste du trajet automatique : la route suivie par la voiture, ou une ligne droite pour l'avion. */
function resteDuTrajet() {
  const S = J.joueur,
    A = J.auto;
  if (!A.actif) return null;
  if (S.mode === 'avion') {
    const but = A.avion?.P?.but || A.destination;
    return but && but.x ? [[S.x, S.y], [but.x, but.y]] : null; // prettier-ignore
  }
  const P = A.voiture?.P,
    F = P?.fil;
  if (!F?.n) return null;
  const pas = Math.max(1, Math.round((F.n * 20) / Math.max(20, F.longueur))), // un point tous les 20 m suffit
    i0 = Math.floor((F.n * P.s) / Math.max(1, F.longueur)),
    pts = [[S.x, S.y]];
  for (let i = Math.min(F.n - 1, i0 + pas); i < F.n; i += pas) pts.push([F.x[i], F.y[i]]);
  pts.push([F.x[F.n - 1], F.y[F.n - 1]]);
  return pts;
}
function itineraire(k, X, Y, l) {
  const pts = resteDuTrajet();
  if (!pts) return;
  trace(k, pts, X, Y, '#fff', l + 4);
  trace(k, pts, X, Y, '#3f6fd8', l);
}
function etoile(k, x, y, r, prise) {
  k.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5,
      q = i % 2 ? r * 0.45 : r;
    k[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * q, y + Math.sin(a) * q);
  }
  k.closePath();
  k.fillStyle = prise ? '#fff' : OR;
  k.strokeStyle = ENCRE;
  k.lineWidth = r / 5;
  k.lineJoin = 'round';
  k.stroke();
  k.fill();
}
function fleche(k, r) {
  k.beginPath();
  k.moveTo(0, -r);
  k.lineTo(r * 0.75, r * 0.8);
  k.lineTo(0, r * 0.4);
  k.lineTo(-r * 0.75, r * 0.8);
  k.closePath();
  k.lineJoin = 'round';
  k.lineWidth = r * 0.42;
  k.strokeStyle = '#fff';
  k.stroke();
  k.fillStyle = SANG;
  k.fill();
}
function routesFond(k, X, Y, b, ech) {
  const W = { 0: 4.2, 1: 3.4, 2: 2.6, 3: 1.6 },
    C = { 0: '#e8743b', 1: '#f0a63a', 2: '#ffdf8a', 3: '#ffffff' };
  for (const bord of [1, 0])
    for (const n of [3, 2, 1, 0]) {
      k.beginPath();
      for (const r of D.carte.routes)
        if (r.k === n && r.b[2] > b[0] && r.b[0] < b[2] && r.b[3] > b[1] && r.b[1] < b[3])
          for (let i = 0; i < r.p.length; i += 2) k[i ? 'lineTo' : 'moveTo'](X(r.p[i]), Y(r.p[i + 1]));
      k.strokeStyle = bord ? 'rgba(96,70,30,.55)' : C[n];
      k.lineWidth = (W[n] + (bord ? 1.6 : 0)) * ech;
      k.stroke();
    }
}

// ── grande carte ──
/** Ouvre la carte du département. */
export function ouvreCarte(jeu) {
  const cv = el('canvas', {
    class: 'plan',
    tabindex: '0',
    'aria-label': 'Carte des Pyrénées-Orientales. Touche un endroit pour y aller. Flèches pour bouger, plus et moins pour zoomer.',
  });
  const c = collection.comptes(),
    bouton = (icone, mot, f, x = {}) => el('button', { class: 'rond', 'aria-label': mot, title: mot, html: dessin(icone), on: { click: f }, ...x });
  const joueurs =
    J.comptes?.actif &&
    bouton('joueurs', 'Montrer les routes des autres joueurs', () => {
      J.comptes.autresSurCarte = !J.comptes.autresSurCarte;
      classe(joueurs, 'choisi', J.comptes.autresSurCarte);
      chargeAutres(vue);
    });
  const f = ouvre(J, {
    id: 'carte',
    label: 'Carte du département',
    plein: true,
    classe: 'plein carte',
    contenu: [
      cv,
      el(
        'div',
        { class: 'carte-haut' },
        el(
          'button',
          { class: 'pastille', on: { click: () => collection.ouvreTresors(J) } },
          el('span', { html: dessin('medaille') }),
          el('b', {}, c.communes),
          c.communes > 1 ? ' communes' : ' commune',
          el('span', { html: dessin('etoile') }),
          el('b', {}, c.etoiles),
          c.etoiles > 1 ? ' étoiles' : ' étoile',
        ),
        bouton('croix', 'Fermer la carte', () => f.ferme(), { class: 'rond croix' }),
      ),
      el(
        'div',
        { class: 'carte-outils' },
        joueurs,
        bouton('ici', 'Me voir sur la carte', () => {
          vue.cx = J.joueur.x;
          vue.cy = J.joueur.y;
          vue.k = Math.max(vue.k, vue.kmin * 4);
          vue.peint();
        }),
        bouton('plus', 'Zoomer', () => vue.zoome(1.7)),
        bouton('moins', 'Dézoomer', () => vue.zoome(1 / 1.7)),
      ),
      el('p', { class: 'carte-aide' }, 'Touche un endroit pour y aller'),
    ],
    surFerme: () => vue.fin(),
  });
  const vue = creeVue(cv);
  if (J.comptes?.autresSurCarte) {
    classe(joueurs, 'choisi', true);
    chargeAutres(vue);
  }
  return f;
}
async function chargeAutres(vue) {
  if (!J.comptes.autresSurCarte) {
    vue.autres = [];
    return vue.peint();
  }
  vue.autres = await J.comptes.toutesRoutes().catch(() => []);
  vue.peint();
}

function creeVue(cv) {
  const k = cv.getContext('2d'),
    dep = D.carte?.contour?.[0],
    v = { autres: [], doigts: new Map(), bouge: 0, prevu: 0 };
  const b = D.carte ? D.carte.boite : [588000, 6131000, 723000, 6209000],
    cadre = dep ? [600000, 6137000, 716000, 6201000] : b;
  const taille = () => {
    const r = cv.getBoundingClientRect(),
      d = Math.min(2, devicePixelRatio || 1);
    cv.width = Math.round(r.width * d);
    cv.height = Math.round(r.height * d);
    v.d = d;
    v.w = cv.width;
    v.h = cv.height;
    v.kmin = Math.min(v.w / (cadre[2] - cadre[0]), (v.h * 0.94) / (cadre[3] - cadre[1]));
    if (!v.k) {
      const debout = v.h > v.w; // écran debout : le département entier serait une fine bande, on ouvre donc autour du joueur
      v.k = debout ? Math.min(v.kmin * 2, (v.h * 0.72) / (cadre[3] - cadre[1])) : v.kmin;
      [v.cx, v.cy] = debout ? [J.joueur.x, J.joueur.y] : [(cadre[0] + cadre[2]) / 2, (cadre[1] + cadre[3]) / 2];
    }
    v.peint();
  };
  v.peint = () => {
    if (!v.prevu)
      v.prevu = requestAnimationFrame(() => {
        v.prevu = 0;
        borne();
        peintCarte(k, v);
      });
  };
  const borne = () => {
    v.k = Math.min(0.25 * v.d, Math.max(v.kmin * 0.9, v.k));
    v.cx = Math.min(cadre[2], Math.max(cadre[0], v.cx));
    v.cy = Math.min(cadre[3], Math.max(cadre[1], v.cy));
  };
  v.monde = (px, py) => [v.cx + (px - v.w / 2) / v.k, v.cy - (py - v.h / 2) / v.k];
  v.zoome = (f, px = v.w / 2, py = v.h / 2) => {
    const [x, y] = v.monde(px, py);
    v.k *= f;
    borne();
    v.cx = x - (px - v.w / 2) / v.k;
    v.cy = y + (py - v.h / 2) / v.k;
    v.peint();
  };
  const pt = e => {
    const r = cv.getBoundingClientRect();
    return [(e.clientX - r.left) * v.d, (e.clientY - r.top) * v.d];
  };
  cv.addEventListener('pointerdown', e => {
    cv.setPointerCapture(e.pointerId);
    v.doigts.set(e.pointerId, pt(e));
    if (v.doigts.size === 1) v.bouge = 0;
  });
  cv.addEventListener('pointermove', e => {
    const a = v.doigts.get(e.pointerId);
    if (!a) return;
    const n = pt(e);
    if (v.doigts.size === 1) {
      v.bouge += Math.hypot(n[0] - a[0], n[1] - a[1]);
      v.cx -= (n[0] - a[0]) / v.k;
      v.cy += (n[1] - a[1]) / v.k;
      v.peint();
    } else {
      const o = [...v.doigts].find(q => q[0] !== e.pointerId)[1],
        d0 = Math.hypot(a[0] - o[0], a[1] - o[1]),
        d1 = Math.hypot(n[0] - o[0], n[1] - o[1]);
      v.bouge = 99;
      v.zoome(d1 / Math.max(1, d0), (n[0] + o[0]) / 2, (n[1] + o[1]) / 2);
    }
    v.doigts.set(e.pointerId, n);
  });
  const leve = e => {
    const n = v.doigts.size,
      a = v.doigts.get(e.pointerId);
    v.doigts.delete(e.pointerId);
    if (e.type === 'pointerup' && n === 1 && a && v.bouge < 12 * v.d) touche(v, a);
  };
  cv.addEventListener('pointerup', leve);
  cv.addEventListener('pointercancel', leve);
  cv.addEventListener(
    'wheel',
    e => {
      e.preventDefault();
      v.zoome(Math.exp(-e.deltaY * 0.0016), ...pt(e));
    },
    { passive: false },
  );
  cv.addEventListener('keydown', e => {
    const p = (90 * v.d) / v.k,
      m = { ArrowLeft: [-p, 0], ArrowRight: [p, 0], ArrowUp: [0, p], ArrowDown: [0, -p] }[e.key];
    if (m) {
      v.cx += m[0];
      v.cy += m[1];
      v.peint();
    } else if (e.key === '+') v.zoome(1.5);
    else if (e.key === '-') v.zoome(1 / 1.5);
    else if (e.key === 'Enter') touche(v, [v.w / 2, v.h / 2]);
    else return;
    e.preventDefault();
  });
  addEventListener('resize', taille);
  v.fin = () => removeEventListener('resize', taille);
  requestAnimationFrame(taille);
  return v;
}

/** Un toucher : d'abord une étoile toute proche, sinon la commune (ou l'endroit exact quand on a bien zoomé). */
function touche(v, [px, py]) {
  let best = null,
    bd = 30 * v.d;
  for (const l of D.lieux) {
    const d = Math.hypot((l.cx - v.cx) * v.k + v.w / 2 - px, -(l.cy - v.cy) * v.k + v.h / 2 - py);
    if (d < bd) {
      bd = d;
      best = l;
    }
  }
  if (best) return fiche(J, best);
  const [x, y] = v.monde(px, py),
    c = communeEn(x, y);
  if (!c) return;
  if (v.k < 0.045 * v.d) return fiche(J, versCommune(c));
  const loin = Math.hypot(x - c.x, y - c.y) > 600; // dans la nature autour du village : on propose aussi le village
  fiche(J, {
    ...versCommune(c),
    village: loin ? versCommune(c) : null,
    id: 'point',
    nom: 'Ici, à ' + c.n,
    x: Math.round(x),
    y: Math.round(y),
    dep: null,
    cap: undefined,
    cx: x,
    cy: y,
    texte: 'L’endroit que tu as touché. On se pose sur la route la plus proche.',
  });
}

/** La mer en aplat bleu, à l'est de la côte, jusqu'à `loin` pixels au-delà de l'image du relief. */
function laMer(k, X, Y, loin) {
  const [x0, y0, x1, y1] = D.carte.boite,
    haut = X(703700), // la côte au bord nord, puis au bord sud de l'image
    bas = X(713900),
    est = Math.max(X(x1), 0) + loin,
    nord = Math.min(Y(y1), 0) - loin,
    sud = Math.max(Y(y0), 0) + loin;
  k.fillStyle = '#7ec4de';
  k.beginPath();
  for (const [x, y] of [[haut, nord], [haut, Y(y1)], [bas, Y(y0)], [bas, sud], [est, sud], [est, nord]]) k.lineTo(x, y); // prettier-ignore
  k.fill();
}
/** Terre et mer en aplat, puis le relief aux bords fondus : pas de bord d'image visible quand l'écran est plus haut que la carte. */
function fondCarte(k, v, X, Y) {
  k.fillStyle = '#e9e6c9';
  k.fillRect(0, 0, v.w, v.h);
  if (!relief || !D.carte) return;
  const [x0, y0, x1, y1] = D.carte.boite;
  laMer(k, X, Y, v.w + v.h);
  k.drawImage(relief, X(x0), Y(y1), (x1 - x0) * v.k, (y1 - y0) * v.k);
}
/** Efface doucement les quatre bords de l'image du relief. */
function fondLesBords(im) {
  const cv = el('canvas', { width: im.naturalWidth, height: im.naturalHeight }),
    k = cv.getContext('2d'),
    w = cv.width,
    h = cv.height,
    m = Math.round(w * 0.035);
  k.drawImage(im, 0, 0);
  k.globalCompositeOperation = 'destination-out';
  for (const [x, y, dx, dy] of [
    [0, 0, m, 0],
    [w, 0, w - m, 0],
    [0, 0, 0, m],
    [0, h, 0, h - m],
  ]) {
    // prettier-ignore
    const g = k.createLinearGradient(x, y, dx, dy);
    g.addColorStop(0, '#000');
    g.addColorStop(1, 'transparent');
    k.fillStyle = g;
    k.fillRect(dx && x ? w - m : 0, dy && y ? h - m : 0, dx ? m : w, dy ? m : h);
  }
  return cv;
}

/** Version d'essai : un voile gris sur ce qui n'est pas encore construit. Rien quand tout le département est là. */
function pasEncore(k, X, Y) {
  const blocs = Object.keys(J.monde.IDX.blocs);
  if (blocs.length > 1100) return;
  k.save();
  k.beginPath();
  k.rect(0, 0, k.canvas.width, k.canvas.height);
  for (const b of blocs) {
    const [i, j] = b.split('_').map(Number);
    const x = Math.round(X(i * 2000)), // bords arrondis au pixel : pas de trait entre deux blocs voisins
      y = Math.round(Y((j + 1) * 2000));
    k.rect(x, y, Math.round(X((i + 1) * 2000)) - x, Math.round(Y(j * 2000)) - y);
  }
  k.clip('evenodd');
  k.fillStyle = 'rgba(214,214,208,.72)';
  k.fillRect(0, 0, k.canvas.width, k.canvas.height);
  k.restore();
}

function peintCarte(k, v) {
  const X = x => (x - v.cx) * v.k + v.w / 2,
    Y = y => -(y - v.cy) * v.k + v.h / 2,
    d = v.d,
    z = v.k / v.kmin,
    vu = [v.cx - v.w / 2 / v.k, v.cy - v.h / 2 / v.k, v.cx + v.w / 2 / v.k, v.cy + v.h / 2 / v.k];
  k.setTransform(1, 0, 0, 1, 0, 0);
  k.lineCap = k.lineJoin = 'round';
  fondCarte(k, v, X, Y);
  const anneau = p => {
    for (let i = 0; i < p.length; i += 2) k[i ? 'lineTo' : 'moveTo'](X(p[i]), Y(p[i + 1]));
    k.closePath();
  };
  const visibles = D.communes.filter(c => c.boites.some(b => b[2] > vu[0] && b[0] < vu[2] && b[3] > vu[1] && b[1] < vu[3]));
  k.beginPath();
  for (const c of visibles) if (collection.estVisitee(c.i)) c.contours.forEach(anneau);
  k.fillStyle = 'rgba(247,180,20,.55)';
  k.fill();
  k.strokeStyle = 'rgba(190,40,30,.9)';
  k.lineWidth = 1.6 * d;
  k.stroke();
  k.beginPath();
  for (const c of visibles) c.contours.forEach(anneau);
  k.strokeStyle = 'rgba(70,60,40,.28)';
  k.lineWidth = 0.8 * d;
  k.stroke();
  if (D.carte) {
    k.beginPath();
    D.carte.eaux.forEach(anneau);
    k.fillStyle = '#5fb4d6';
    k.fill();
    routesFond(k, X, Y, vu, d * Math.min(2.2, 0.55 + z * 0.16));
    k.beginPath();
    D.carte.contour.forEach(anneau);
    k.strokeStyle = SANG;
    k.lineWidth = 3 * d;
    k.stroke();
  }
  pasEncore(k, X, Y);
  for (const q of v.autres) trace(k, q.points, X, Y, q.moi ? SANG : J.comptes.couleur(q.pseudo), 2.6 * d, 0.85);
  const moi = memoire.lis('parcours', []);
  let l = [];
  for (const q of [...moi, null]) {
    if (q) l.push(q);
    else {
      if (l.length > 1) trace(k, l, X, Y, '#7a2fb0', 3 * d, 0.9);
      l = [];
    }
  }
  itineraire(k, X, Y, 4 * d);
  const taille = Math.min(15, (v.w / d < 600 ? 6 : 8) + z) * d,
    etoiles = D.lieux.filter(q => q.cx > vu[0] && q.cx < vu[2] && q.cy > vu[1] && q.cy < vu[3]).map(q => ({ q, x: X(q.cx), y: Y(q.cy) }));
  for (const { q, x, y } of etoiles) etoile(k, x, y, taille, collection.aEtoile(q.id));
  noms(k, v, X, Y, z, etoiles, taille);
  const S = J.joueur;
  k.save();
  k.translate(X(S.x), Y(S.y));
  k.beginPath();
  k.arc(0, 0, 20 * d, 0, 7);
  k.fillStyle = 'rgba(213,35,47,.22)';
  k.fill();
  k.rotate(Math.PI / 2 - S.cap);
  fleche(k, 13 * d);
  k.restore();
}
/** Noms des communes : les plus peuplées d'abord, sans se couvrir ni couvrir une étoile ; noms des lieux quand on zoome. */
function noms(k, v, X, Y, z, etoiles, rayon) {
  const r = rayon * 0.8,
    prises = [],
    surEtoile = (x, y, w, h) => etoiles.some(e => x < e.x + r && x + w > e.x - r && y < e.y + r && y + h > e.y - r),
    d = v.d,
    libre = (x, y, w, h) => !prises.some(b => x < b[0] + b[2] && x + w > b[0] && y < b[1] + b[3] && y + h > b[1]);
  const ecrit = (t, x, y, taille, gras, dy) => {
    k.font = `${gras ? 700 : 600} ${taille * d}px "Baloo 2", sans-serif`;
    const w = k.measureText(t).width + 6 * d,
      h = taille * 1.15 * d,
      e = dy * d,
      milieu = x - w / 2,
      // sous le point, au-dessus, à droite, à gauche, puis un peu plus loin
      places = [[milieu, y + e], [milieu, y - h - e], [x + e, y - h / 2], [x - w - e, y - h / 2], [milieu, y + h], [milieu, y - 2 * h]], // prettier-ignore
      bonne = ([a, b]) => a > 0 && a + w < v.w && libre(a, b, w, h),
      p = places.find(q => bonne(q) && !surEtoile(...q, w, h)) || (taille > 18 && places.find(bonne)); // une grande ville s'écrit toujours
    if (!p) return;
    const [bx, by] = p;
    prises.push([bx, by, w, h]);
    k.textAlign = 'left';
    k.textBaseline = 'top';
    k.lineWidth = 3.4 * d;
    k.strokeStyle = 'rgba(255,253,245,.92)';
    k.strokeText(t, bx + 3 * d, by);
    k.fillStyle = ENCRE;
    k.fillText(t, bx + 3 * d, by);
  };
  const min = z < 1.6 ? 5200 : z < 2.6 ? 2200 : z < 4.5 ? 700 : z < 8 ? 150 : 0;
  for (const c of (v.tri ||= [...D.communes].sort((a, b) => b.h - a.h))) {
    if (c.h < min) break;
    const x = X(c.x),
      y = Y(c.y);
    if (x > 0 && x < v.w && y > 0 && y < v.h) ecrit(c.n, x, y, c.h > 20000 ? 19 : c.h > 5000 ? 15 : 13, c.h > 5000, 4);
  }
  if (z > 3.2) for (const { q, x, y } of etoiles) ecrit(q.nom, x, y, 12.5, false, 12);
}

// ── mon parcours, gardé dans l'appareil : un point tous les 150 m ──
let dernier = null,
  parcours = [];
function suisParcours() {
  const S = J.joueur,
    x = Math.round(S.x),
    y = Math.round(S.y);
  if (dernier && Math.hypot(x - dernier[0], y - dernier[1]) < 150) return;
  if (dernier && Math.hypot(x - dernier[0], y - dernier[1]) > 900) parcours.push(null); // téléportation : le trait s'arrête
  dernier = [x, y];
  parcours.push(dernier);
  if (parcours.length > 6000) parcours.splice(0, 500);
  if (parcours.length % 4 === 0) memoire.ecris('parcours', parcours);
}

export function init(jeu) {
  J = jeu;
  parcours = memoire.lis('parcours', []);
  if (parcours.length && parcours.at(-1)) parcours.push(null);
  J.ui.ouvreCarte = () => ouvreCarte(J);
  J.monde.surBloc(function* (b) {
    yield* dessineBloc(b);
  });
  J.monde.surDecharge(b => TUILES.delete(b.cle));
  balise('donnees/carte.webp')
    .then(im => {
      relief = fondLesBords(im);
      URL.revokeObjectURL(im.src);
    })
    .catch(e => console.warn('fond de carte', e.message)); // la carte garde ses routes et ses rivières
  collection.init(J);
}
export function maj(jeu, dt, t) {
  collection.maj(J, dt, t);
  if (!J.ui.enJeu || t < prochain) return;
  prochain = t + (J.qualite.tactile ? 125 : 66);
  mini(t);
  suisParcours();
}
