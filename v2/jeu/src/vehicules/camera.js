// Caméras : poursuite douce, capot, intérieur, dessus ; cockpit et aile en vol. Regard libre au doigt ou à la souris, qui revient tout seul.
// J.vueSuivante(), J.regleVue(nom), J.vue = { nom, zoom }. La poursuite regarde dans le virage, ne traverse ni les murs ni le relief, et ne tremble pas.
import * as THREE from 'three';
import { niveauEau } from './niveau_eau.js';
const borne = (v, a, b) => (v < a ? a : v > b ? b : v),
  tour = a => Math.atan2(Math.sin(a), Math.cos(a)),
  vers = (dt, k) => 1 - Math.exp(-k * dt);
const VUES = { voiture: ['poursuite', 'capot', 'interieur', 'dessus'], avion: ['poursuite', 'cockpit', 'aile', 'dessus'] };
const E = { cap: null, z: 0, dist: 1, leve: 0, penche: 0, tangage: 0, taux: 0, capVu: 0, fov: -4, base: 0, mur: 1, cote: 0, regard: 0, elan: 0, vVue: 0, t: 0 },
  libre = { a: 0, b: 0, tenu: false, t: 9 };
const cible = new THREE.Vector3(),
  q = new THREE.Quaternion(),
  eul = new THREE.Euler(0, 0, 0, 'YZX'),
  point = new THREE.Vector3(),
  tourneCam = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -Math.PI / 2);
const parMode = { voiture: 'poursuite', avion: 'poursuite' };

export function init(J) {
  J.vue = { nom: 'poursuite', zoom: 1 };
  const v0 = J.prm.get('vue');
  if (v0) for (const m in VUES) if (VUES[m].includes(v0)) parMode[m] = v0;
  const pose = nom => {
    const m = J.joueur.mode;
    if (!VUES[m].includes(nom)) return J.vue.nom;
    parMode[m] = J.vue.nom = nom;
    libre.a = libre.b = 0;
    E.cap = null;
    conducteurVisible(J);
    J.bus.emet('vue', { nom });
    return nom;
  };
  J.regleVue = pose;
  J.vueSuivante = () => {
    const l = VUES[J.joueur.mode];
    return pose(l[(l.indexOf(J.vue.nom) + 1) % l.length]);
  };
  J.vueNette = doux => {
    if (!doux) E.cap = null;
    libre.a = libre.b = 0;
    conducteurVisible(J);
  };
  J.bus.ecoute('mode', () => {
    J.vue.nom = parMode[J.joueur.mode];
    J.vueNette(J.joueur.mode === 'avion');
  });
  regardLibre(J);
  J.cameraMaj = maj;
}
const conducteurVisible = J => {
  const n = J.vue.nom;
  J.parc.aBord(n === 'interieur' || n === 'cockpit');
};

// ── regard libre ──
function regardLibre(J) {
  const c = J.renderer.domElement,
    doigts = new Map();
  let ecart = 0;
  c.addEventListener('pointerdown', e => {
    doigts.set(e.pointerId, [e.clientX, e.clientY]);
    libre.tenu = true;
    libre.t = 0;
    try {
      c.setPointerCapture(e.pointerId);
    } catch {
      /* pointeur déjà relâché */
    }
  });
  c.addEventListener('pointermove', e => {
    const d = doigts.get(e.pointerId);
    if (!d) return;
    const dx = e.clientX - d[0],
      dy = e.clientY - d[1];
    d[0] = e.clientX;
    d[1] = e.clientY;
    libre.t = 0;
    if (doigts.size === 2) {
      const [a, b] = [...doigts.values()],
        n = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (ecart) zoome(J, ecart / n);
      ecart = n;
      return;
    }
    const k = 3.2 / Math.min(innerWidth, innerHeight);
    libre.a = tour(libre.a - dx * k);
    libre.b = borne(libre.b + dy * k * 0.7, -0.35, 1.1);
  });
  const fin = e => {
    doigts.delete(e.pointerId);
    ecart = 0;
    if (!doigts.size) libre.tenu = false;
  };
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) c.addEventListener(n, fin);
  c.addEventListener(
    'wheel',
    e => {
      e.preventDefault();
      zoome(J, Math.exp(e.deltaY * 0.0012));
    },
    { passive: false },
  );
}
const zoome = (J, k) => {
  J.vue.zoom = borne(J.vue.zoom * k, 0.55, 3);
};
function revient(J, dt) {
  libre.t += libre.tenu ? 0 : dt;
  if (libre.t < (Math.abs(J.joueur.v) > 3 ? 1.4 : 5)) return;
  const k = 1 - vers(dt, 2.6);
  libre.a *= k;
  libre.b *= k;
  if (Math.abs(libre.a) < 0.002) libre.a = 0;
}

const SAUT = 14; // mètres : au-delà, le véhicule a été déplacé (téléportation, prise d'altitude d'un coup), la caméra le rejoint tout de suite
export function maj(J, dt) {
  const S = J.joueur,
    f = J.parc.fiche,
    z = S.z ?? 0;
  if (S.mode === 'exploration') return; // interface/exploration.js place la caméra
  // image très lente : on suit le temps réel, sinon la caméra reste loin derrière (avion hors du cadre)
  if (J.dtReel > dt) dt = Math.min(0.25, J.dtReel);
  if (Math.abs(z - E.z) > SAUT) E.cap = null;
  if (E.cap === null || !Number.isFinite(E.cap)) {
    E.cap = S.cap;
    E.z = z;
    E.penche = 0;
    E.tangage = 0;
    E.taux = 0;
    E.capVu = S.cap;
    E.mur = E.cote = 0; // zéro : la première image se place tout de suite, sans glisser à travers un mur
    E.leve = 0;
    E.regard = 0;
    E.elan = 0;
    E.vVue = S.v;
  }
  E.t += dt;
  E.elan += (borne((S.v - E.vVue) / Math.max(1e-3, dt), -8, 6) - E.elan) * vers(dt, 2.2);
  E.vVue = S.v;
  E.taux += (borne(tour(S.cap - E.capVu) / Math.max(1e-3, dt), -2, 2) - E.taux) * vers(dt, 5);
  E.capVu = S.cap;
  revient(J, dt);
  J.camera.up.set(0, 1, 0);
  const n = J.vue.nom;
  if (n === 'dessus') dessus(J, S, f, dt);
  else if (n === 'poursuite' || n === 'aile') (S.mode === 'avion' ? poursuiteVol : poursuite)(J, S, f, dt, n === 'aile');
  else aBord(J, S, f, dt, n);
  ouverture(J, S, dt);
}

// L'image s'ouvre avec la vitesse : serrée à l'arrêt (la voiture garde de belles proportions), large à 130 km/h, plus large encore en Fusée.
// La valeur de base (62, 78 en portrait) est fixée par scene.js au changement de taille.
function ouverture(J, S, dt) {
  const c = J.camera,
    base = c.aspect < 1 ? 78 : 62,
    v = Math.abs(S.v),
    serre = /poursuite|aile/.test(J.vue.nom) ? -6 : 0,
    rapide = J.auto.actif && J.auto.rapide ? borne((v - 40) * 0.14, 0, 12) : 0, // allures Lièvre et Fusée : l'image s'ouvre encore jusqu'à 450 km/h
    plus = S.mode === 'avion' ? serre * 0.5 + borne((v - 40) * 0.08, 0, 9) : serre + borne((v - 4) * 0.42, 0, 15) + rapide,
    int = J.vue.nom === 'interieur' ? 6 : 0;
  E.fov += (plus + int - E.fov) * vers(dt, 1.3);
  const angle = base + E.fov;
  if (Math.abs(c.fov - angle) > 0.03) {
    c.fov = angle;
    c.updateProjectionMatrix();
  }
}

// Au-delà de 110 km/h l'image vit un peu : moins d'un pixel, assez pour sentir la vitesse. Coupé si l'appareil demande moins d'animations.
const calme = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
function vibre(J, v) {
  const k = calme ? 0 : borne((v - 30) / 26, 0, 1) * 0.0009;
  if (!k) return;
  J.camera.rotateX(k * (Math.sin(E.t * 47) + 0.6 * Math.sin(E.t * 71 + 1.3)));
  J.camera.rotateY(k * 0.6 * Math.sin(E.t * 39 + 0.7));
}

function poursuite(J, S, f, dt) {
  const M = J.monde,
    v = Math.abs(S.v),
    [D0, H0] = f.camera,
    R = J.auto.actif && J.auto.regard;
  // direction : celle de la voiture, tirée vers l'intérieur du virage (ou vers la route à venir en conduite automatique)
  const anticipe = R && Number.isFinite(R.cap) ? borne(tour(R.cap - S.cap), -0.55, 0.55) * 0.6 : borne(E.taux * 0.32, -0.32, 0.32),
    recule = S.v < -0.5 ? 0.35 : 1;
  E.regard += (anticipe - E.regard) * vers(dt, 3.2);
  E.cap = tour(E.cap + tour(S.cap + E.regard - E.cap) * vers(dt, (2.4 + Math.min(3, v * 0.09)) * recule));
  E.z += (S.z - E.z) * vers(dt, 7);
  E.z = borne(E.z, S.z - 1.2, S.z + 1.2);
  // dans un passage ou un tunnel, la caméra reste avec la voiture, jusqu'à ce qu'elle en soit sortie elle aussi
  const couvert = u => !!M.routeEn(S.x - Math.cos(E.cap) * u, S.y - Math.sin(E.cap) * u, S.z, 0.3, r => r.niv < 0),
    tunnel = S.z < M.solEn(S.x, S.y) - 2.2 || couvert(0) || couvert(D0 * 0.4) || couvert(D0 * 0.8),
    // la voiture prend un peu d'avance quand elle accélère et se rapproche au freinage
    D = D0 * J.vue.zoom * (1 + Math.min(0.12, v * 0.003) + borne(E.elan * 0.016, -0.1, 0.09)) * (tunnel ? 0.8 : 1),
    H = (tunnel ? Math.min(H0, 2.1) : H0 * (0.75 + 0.25 * J.vue.zoom)) * (1 + Math.min(0.1, v * 0.002));
  const b = libre.b,
    dh = D * Math.cos(b * 0.9),
    hh = H + D * Math.sin(Math.max(b, -0.2)) * 0.95;
  // murs : on passe à côté si la place est libre (coin de rue, départ dos à une façade), sinon on s'approche ; tout de suite dans un sens, lentement dans l'autre
  const [lib, cote] = tunnel ? [1, 0] : placeLibre(M, S, E.cap + libre.a, dh, Math.abs(libre.a) < 0.05);
  if (!E.mur) [E.mur, E.cote] = [lib, cote];
  E.cote += (cote - E.cote) * vers(dt, cote ? 3 : 1.2);
  const a = E.cap + libre.a + E.cote,
    c = Math.cos(a),
    s = Math.sin(a),
    // pendant qu'elle passe de côté, la caméra croise encore le mur : elle reste devant lui
    place = cote ? Math.min(lib, borne(murDerriere(M, S, c, s, dh) / dh, 0.3, 1)) : lib;
  E.mur += (place - E.mur) * vers(dt, place < E.mur ? 9 : 1.4);
  const d = Math.max(dh * E.mur, Math.min(dh, f.long / 2 + 1.9)), // jamais au-dessus du toit : la voiture sortait de l'image
    x = S.x - c * d,
    y = S.y - s * d;
  let z = E.z + hh;
  // relief : la caméra reste au-dessus du sol et voit la voiture par-dessus les bosses
  if (!tunnel) {
    // au-dessus du bas-côté ou d'un jardin (virage serré, bout d'impasse), elle passe par-dessus les haies et les murets
    let mini = Math.max(M.hauteurEn(x, y, S.z), niveauEau(M, x, y) ?? -1e9) + (M.routeEn(x, y, S.z, 0.8) ? 1.0 : 2.3);
    for (let k = 1; k <= 4; k++) {
      const u = k / 5,
        h = M.solEn(S.x - c * d * u, S.y - s * d * u) + 0.35;
      mini = Math.max(mini, S.z + 1 + (h - S.z - 1) / u);
    }
    const leve = Math.max(0, mini - z);
    E.leve += (leve - E.leve) * vers(dt, leve > E.leve ? 12 : 2);
    if (z + E.leve < mini - 0.5) E.leve = mini - 0.5 - z;
    z += E.leve;
  } else E.leve = 0;
  M.versScene(x, y, z, J.camera.position);
  E.tangage += ((S.tangage || 0) - E.tangage) * vers(dt, 1.8);
  // le regard porte loin sur la route : l'horizon passe au-dessus de la voiture, elle occupe le tiers bas de l'image
  // coincée entre des murs, au pas, ou caméra passée de côté : on regarde près de la voiture, sinon l'enfant ne voit que la façade
  const pres = J.auto.actif ? 0 : (1 - borne((E.mur - 0.3) / 0.4, 0, 1)) * borne(1.6 - v / 4, 0, 1),
    l = (14 + v * 0.5) * (1 - Math.max(0.8 * pres, 0.7 * Math.min(1, Math.abs(E.cote)))),
    w = libre.a ? borne(1 - Math.abs(libre.a) * 1.5, 0, 1) : 1,
    zRoute = E.z + borne(l * Math.tan(E.tangage), -3, 3) * 0.5, // en côte, on lève un peu les yeux
    xv = S.x + Math.cos(E.cap + E.regard * 0.6) * l * w,
    yv = S.y + Math.sin(E.cap + E.regard * 0.6) * l * w,
    loin = Math.max(1, Math.hypot(xv - x, yv - y));
  // la voiture entière reste dans l'image : tout près d'elle ou au-dessus, on baisse les yeux juste assez, sans perdre l'horizon
  const arriere = S.z + 0.45 - Math.sin(S.tangage || 0) * f.long * 0.5,
    baisse = Math.min(0.42, Math.atan2(z - arriere, Math.max(0.6, d - f.long / 2)) - J.camera.fov * 0.00872665 * 0.84),
    zVise = Math.min(zRoute + H0 * 0.62 * (0.35 + 0.65 * w), z - Math.tan(Math.max(-0.5, baisse)) * loin);
  M.versScene(xv, yv, zVise, cible);
  J.camera.lookAt(cible);
  // l'horizon penche à peine dans les virages, du côté où l'on tourne
  E.penche += (borne(E.taux * v * 0.0032, -0.04, 0.04) - E.penche) * vers(dt, 2.4);
  J.camera.rotateZ(E.penche * w);
  vibre(J, v);
}
// Distance libre derrière la voiture. Une case isolée (barrière, muret, poteau) ne compte pas : il faut au moins trois mètres pleins.
function murDerriere(M, S, c, s, D) {
  let plein = 0;
  for (let d = 1.5; d <= D + 0.8; d += 0.7) {
    if (M.obstacleEn(S.x - c * d, S.y - s * d, S.z)) {
      plein += 0.7;
      if (plein >= 2.8) return Math.max(2.2, d - plein - 0.5);
    } else plein = 0;
  }
  // à l'arrêt ou presque : jamais la caméra dans une haie, un mur de jardin ou un portail, même minces ; elle se place juste avant
  if (Math.abs(S.v) < 4)
    for (let d = D; d > 3.4; d -= 0.35) {
      let libre = true;
      for (let e = -0.8; e <= 0.8 && libre; e += 0.4) for (const l of [-0.5, 0, 0.5]) if (M.obstacleEn(S.x - c * (d + e) - s * l, S.y - s * (d + e) + c * l, S.z)) libre = false;
      if (libre) return d;
    }
  return D;
}

/**
 * Où mettre la caméra quand un mur gêne : [part de la distance libre, écart d'angle]. Droit derrière si c'est possible, sinon de plus en plus de côté, en commençant
 * par le côté où elle est déjà pour ne pas hésiter entre deux. De côté, la vue doit être entièrement dégagée : pas question de regarder la voiture à travers un coin de maison.
 * deCote : faux quand le joueur regarde lui-même autour de lui.
 */
const ECARTS = [0.25, 0.45, 0.65, 0.85];
function placeLibre(M, S, a, dh, deCote) {
  const droit = borne(murDerriere(M, S, Math.cos(a), Math.sin(a), dh) / dh, 0.3, 1);
  if (droit > 0.8 || !deCote) return [droit, 0];
  const sens = E.cote < 0 ? -1 : 1;
  for (const e of ECARTS) for (const k of [sens, -sens]) if (degage(M, S, a + e * k, dh * 0.9)) return [0.9, e * k];
  return [droit, 0];
}
/** Vrai si rien ne coupe la vue entre la voiture et une caméra placée à la distance D, sur deux mètres de large. */
function degage(M, S, a, D) {
  const c = Math.cos(a),
    s = Math.sin(a);
  for (let d = 2.4; d <= D + 1; d += 0.8)
    for (let k = -1; k <= 1; k++) if (M.obstacleEn(S.x - c * d - s * k, S.y - s * d + c * k, S.z)) return false;
  return true;
}

function poursuiteVol(J, S, f, dt, aile) {
  const M = J.monde,
    helico = f.vol.type === 'helico',
    [D0, H0] = f.camera,
    sol = S.auSol ? 1 : 0;
  const R = J.auto.actif && J.auto.regard,
    anticipe = R && Number.isFinite(R.cap) ? borne(tour(R.cap - S.cap), -0.5, 0.5) * 0.4 : borne(E.taux * 0.5, -0.3, 0.3);
  E.regard += (anticipe - E.regard) * vers(dt, 2);
  E.cap = tour(E.cap + tour(S.cap + E.regard - E.cap) * vers(dt, helico ? 2.6 : 2.2));
  E.z += (S.z - E.z) * vers(dt, 9);
  E.penche += ((S.roulis || 0) * 0.22 - E.penche) * vers(dt, 2.5);
  const D = D0 * J.vue.zoom * (1 + Math.min(0.3, S.v * 0.0022)),
    a = E.cap + libre.a + (aile ? 1.15 : 0),
    c = Math.cos(a),
    s = Math.sin(a),
    b = libre.b + borne((S.tangage || 0) * -0.25, -0.12, 0.15),
    x = S.x - c * D * Math.cos(b),
    y = S.y - s * D * Math.cos(b);
  let z = E.z + H0 * (0.7 + 0.3 * J.vue.zoom) + D * Math.sin(b);
  const mini = Math.max(M.solEn(x, y), sol ? M.hauteurEn(x, y) : -1e9, niveauEau(M, x, y) ?? -1e9) + 1.2;
  if (z < mini) z = mini;
  M.versScene(x, y, z, J.camera.position);
  // le regard porte devant et un peu vers le bas : on voit le paysage, pas le ciel
  const pique = borne((S.tangage || 0) * 0.45 - 0.07 - Math.min(0.1, (S.hauteurSol || 0) / 6000), -0.42, 0.03) - libre.b * 0.9,
    l = 60,
    tourne = Math.abs(libre.a) > 0.05 || aile || libre.b;
  if (tourne) {
    const w = aile ? 1 : borne(Math.abs(libre.a) * 2 + Math.abs(libre.b) * 2, 0, 1),
      px = S.x + Math.cos(E.cap) * l * (1 - w),
      py = S.y + Math.sin(E.cap) * l * (1 - w),
      pz = E.z + 1 + (H0 + l * Math.tan(pique)) * (1 - w);
    M.versScene(px, py, pz, cible);
  } else M.versScene(x + c * l, y + s * l, z + l * Math.tan(pique), cible);
  J.camera.up.set(0, 1, 0);
  J.camera.lookAt(cible);
  if (!aile) J.camera.rotateZ(-E.penche);
}

// À bord : capot, place du conducteur, cockpit. La caméra suit la caisse, un peu adoucie pour ne pas donner mal au coeur.
function aBord(J, S, f, dt, nom) {
  const vol = S.mode === 'avion',
    G = J.parc.G,
    y0 = J.parc.oeil();
  J.parc.majBord(dt);
  if (nom === 'capot')
    point.set(
      f.long > 5 || f.haut > 2 ? f.long / 2 + 0.05 : f.penche ? 0.55 : y0[0] + 0.62,
      f.penche ? y0[1] - 0.25 : f.haut > 2 ? y0[1] : f.haut - 0.12,
      0,
    );
  else point.set(...y0);
  E.tangage += ((S.tangage || 0) - E.tangage) * vers(dt, 7);
  E.penche += ((S.roulis || 0) * (vol ? 0.85 : 0.5) - E.penche) * vers(dt, 7);
  if (nom === 'interieur' && f.penche) point.applyAxisAngle(new THREE.Vector3(1, 0, 0), E.penche);
  eul.set(S.roulis || 0, S.cap, S.tangage || 0);
  G.updateMatrixWorld();
  if (vol || f.penche) point.applyEuler(eul).add(G.position);
  else G.localToWorld(point);
  J.camera.position.copy(point);
  E.regard += (borne(E.taux * (vol ? 0.35 : 0.42), -0.4, 0.4) - E.regard) * vers(dt, 3);
  eul.set(E.penche, S.cap + E.regard + libre.a, E.tangage * (vol ? 0.8 : 1) - (vol ? 0.1 : 0.075) - libre.b);
  q.setFromEuler(eul).multiply(tourneCam);
  J.camera.quaternion.copy(q);
}

function dessus(J, S, f, dt) {
  const vol = S.mode === 'avion',
    H = (vol ? 80 : 26 + Math.abs(S.v) * 0.7) * J.vue.zoom;
  E.cap = tour(E.cap + tour(S.cap - E.cap) * vers(dt, 1.8));
  E.z += (S.z - E.z) * vers(dt, 4);
  const a = E.cap + libre.a,
    c = Math.cos(a),
    s = Math.sin(a),
    av = 4 + Math.min(16, Math.abs(S.v) * 0.45),
    r = H * (0.22 + Math.max(0, libre.b) * 0.8);
  J.monde.versScene(S.x - c * r + c * av * 0.6, S.y - s * r + s * av * 0.6, E.z + H, J.camera.position);
  J.monde.versScene(S.x + c * av, S.y + s * av, E.z, cible);
  J.camera.up.set(c, 0, -s);
  J.camera.lookAt(cible);
}
