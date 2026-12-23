// La voiture du joueur : boucle physique à pas fixe, lien avec J.joueur et J.entrees, feux, boîte de vitesses, collisions avec le trafic, retour sur la route.
// Physique : physique.js ; aide à la conduite : conducteur.js ; modes et téléportation : modes.js ; affichage : parc.js.
import { creeVoiture, PAS } from './physique.js';
import { creeConducteur } from './conducteur.js';
import { creeVol } from './vol.js';
import { creeParc } from './parc.js';
import { creeEffets } from './effets.js';
import { creeModes } from './modes.js';

const borne = (v, a, b) => (v < a ? a : v > b ? b : v),
  entre = (a, b, u) => a + (b - a) * u,
  tour = a => Math.atan2(Math.sin(a), Math.cos(a));
const SUIVIS = ['x', 'y', 'z', 'cap', 'tangSol', 'roulSol', 'tangDyn', 'roulDyn']; // valeurs interpolées entre deux pas de physique
let V,
  C,
  P,
  FX,
  reste = 0,
  ecrit = null,
  avantD = 0,
  tEau = 0,
  tCoince = 0,
  tBord = 0,
  tTouche = 0,
  ignore = 0,
  tPoussiere = 0,
  nImage = 0;
const avant = {},
  vue = {};
const boite = { rapport: 1, regime: 0.2, charge: 0 };

export function init(J) {
  outilEssai(J, [maj, (...a) => J.avionMaj?.(...a), (...a) => J.cameraMaj?.(...a)]);
  P = J.parc = creeParc(J);
  FX = J.effets = creeEffets(J);
  V = creeVoiture(J.monde);
  C = creeConducteur(J.monde, V);
  const A = creeVol(J.monde, (x, y) => (J.lointain && J.lointain.solEn ? J.lointain.solEn(x, y) : undefined));
  J.engins = { V, C, A, boite };
  J.modes = creeModes(J, J.engins);
  J.voitureRecale = () => {
    ecrit = null;
    reste = 0;
    tCoince = tEau = tBord = 0;
    for (const k of SUIVIS) avant[k] = V.etat[k];
  };
  J.courbureMax = v => V.courbureMax(v);
}

// Boîte automatique, pour le son et le compte-tours.
const SEUILS = [8.5, 15, 23, 32, 43, 70];
function passeVitesses(dt, v, gaz) {
  const a = Math.abs(v),
    k = ((V.fiche.vmax || 200) / 205) * 0.35 + 0.65,
    haut = SEUILS[boite.rapport - 1] * k;
  let r = a / haut;
  if (r > (gaz > 0.1 ? 0.92 : 0.7) && boite.rapport < SEUILS.length) boite.rapport++;
  else if (boite.rapport > 1 && a < SEUILS[boite.rapport - 2] * k * (gaz > 0.1 ? 0.62 : 0.5)) boite.rapport--;
  r = a / (SEUILS[boite.rapport - 1] * k);
  boite.regime += (borne(0.16 + 0.78 * r + (a < 2 ? gaz * 0.18 : 0), 0.14, 1) - boite.regime) * Math.min(1, dt * 9);
  boite.charge += (gaz - boite.charge) * Math.min(1, dt * 7);
}

// Vitesse à ne pas dépasser à cause des autres véhicules, du bord de la carte ou d'un bloc pas encore chargé.
function limites(J, e, F) {
  const M = J.monde,
    c = Math.cos(e.cap),
    s = Math.sin(e.cap),
    v = Math.max(0, e.v),
    d = 30 + v * 2.2;
  let lim = 99;
  const bx = e.x + c * d,
    by = e.y + s * d;
  if (!M.existe(M.cle(bx, by))) lim = Math.min(lim, Math.sqrt(2 * 4 * Math.max(0, bordDans(M, e, c, s, d) - 6)));
  else if (!M.blocEn(bx, by)) lim = Math.min(lim, 9);
  if (J.options.aide !== false && J.trafic && J.trafic.proche && v > 0.5)
    for (const o of J.trafic.proche(e.x, e.y, 25 + v * 2.4)) {
      const dx = o.x - e.x,
        dy = o.y - e.y,
        long = dx * c + dy * s,
        k = v > 2 ? e.r / v : 0,
        lat = -dx * s + dy * c - 0.5 * k * long * long,
        trou = long - (F.long + (o.long || 4)) / 2,
        face = Math.cos((o.cap || 0) - e.cap);
      if (trou < -1 || Math.abs(lat) > (F.larg + (o.larg || 1.8)) / 2 + (face < 0 ? -0.35 : 0.15) || (o.z !== undefined && Math.abs(o.z - e.z) > 3))
        continue;
      lim = Math.min(lim, Math.max(0, (o.v || 0) * face) + Math.sqrt(2 * 3.6 * Math.max(0, trou - 1.6)));
    }
  return lim;
}
const bordDans = (M, e, c, s, d) => {
  for (let k = 0; k < d; k += 4) if (!M.existe(M.cle(e.x + c * k, e.y + s * k))) return k;
  return d;
};

// Contact avec une voiture du trafic : on se colle derrière elle, jamais de tonneau ; au bout d'un instant on la laisse partir.
function contactTrafic(J, e, F, dt) {
  if (ignore > 0) {
    ignore -= dt;
    return;
  }
  const o = J.trafic && J.trafic.touche ? J.trafic.touche(e.x, e.y, e.cap, F.long, F.larg) : null;
  if (!o) {
    tTouche = Math.max(0, tTouche - dt);
    return;
  }
  const dx = e.x - o.x,
    dy = e.y - o.y,
    d = Math.hypot(dx, dy) || 1,
    rel = Math.abs(e.v - (o.v || 0) * Math.cos((o.cap || 0) - e.cap)),
    x = e.x + (dx / d) * 0.12,
    y = e.y + (dy / d) * 0.12;
  if (V.libreEn(x, y, e.cap)) {
    e.x = x;
    e.y = y;
  }
  if (tTouche < 0.05 && rel > 1.5) e.choc = Math.max(e.choc, rel * 0.6);
  const devant = -dx * Math.cos(e.cap) - dy * Math.sin(e.cap) > 0;
  if (devant === e.v > 0) e.v *= 1 - Math.min(1, dt * 9);
  tTouche += dt;
  if (tTouche > 0.9) {
    ignore = 2.5;
    tTouche = 0;
    J.trafic.ecarte?.(e.x, e.y, 14);
  }
}

export function maj(J, dt, t) {
  const S = J.joueur,
    e = V.etat;
  nImage++;
  ignoreHorsMode(J);
  FX.maj(dt);
  if (S.mode !== 'voiture') return;
  const F = V.fiche;
  if (J.fige) return affiche(J, dt, e, 0);
  if (J.auto.actif) {
    V.suit(S.x, S.y, S.cap, S.v || 0, dt, S.dir || 0, S.z);
    for (const k of SUIVIS) avant[k] = vue[k] = e[k];
    S.z = e.z;
    reste = 0;
    passeVitesses(dt, e.v, borne(0.35 + e.acc * 0.3, 0, 1));
    C.oublie();
  } else avance(J, dt, e, F);
  S.tangage = e.tangage;
  S.roulis = e.roulis;
  S.auSol = !e.enLair;
  S.hauteurSol = 0;
  ecrit = { x: S.x, y: S.y, cap: S.cap, v: S.v };
  if (e.choc > 0.7) J.bus.emet('choc', { force: e.choc });
  e.choc = 0;
  affiche(J, dt, e, e.distance - avantD);
  avantD = e.distance;
  if (e.surRoute && nImage % 30 === 0) J.derniereRoute = { x: e.x, y: e.y, cap: e.cap };
  secours(J, dt, e, S);
  poussieres(J, dt, e, F);
  if (J.qualite.niveau > 0) tracesPneus(J, dt, e, F);
}
// Dérapage, frein à main ou gros freinage : les roues arrière marquent le bitume.
function tracesPneus(J, dt, e, F) {
  const v = Math.abs(e.v),
    bitume = e.surRoute && !e.enLair && !COULEUR[e.surface.nom],
    main = J.entrees.main > 0.5 && !J.auto.actif ? 1 : 0,
    f = !bitume || v < 4 ? 0 : borne(Math.max(e.glisse, main, borne((-e.acc - 4.8) / 3, 0, 0.75)), 0, 1),
    ar = F.empattement - F.av,
    c = Math.cos(e.cap),
    s = Math.sin(e.cap),
    deux = !!F.penche;
  for (const k of deux ? [0] : [-1, 1]) {
    const x = e.x - c * ar - (s * k * F.voie) / 2,
      y = e.y - s * ar + (c * k * F.voie) / 2;
    FX.traces.marque(k, x, y, f > 0.25 ? J.monde.hauteurEn(x, y, e.z) + 0.02 : 0, f > 0.25 ? f : 0, deux ? 0.1 : F.haut > 2.2 ? 0.28 : 0.17);
  }
  FX.traces.maj(dt);
}
const ignoreHorsMode = J => {
  if (J.joueur.mode !== 'voiture') {
    ecrit = null;
    reste = 0;
  }
};

function avance(J, dt, e, F) {
  const S = J.joueur,
    O = J.options;
  if (!ecrit || Math.hypot(S.x - ecrit.x, S.y - ecrit.y) > 0.02 || Math.abs(tour(S.cap - ecrit.cap)) > 0.002) {
    V.pose(S.x, S.y, S.cap, S.v || 0, S.z);
    C.oublie();
    for (const k of SUIVIS) avant[k] = e[k];
  } // déplacé par un autre module
  else if (Math.abs(S.v - ecrit.v) > 0.05) e.v = S.v;
  const cmd = C.maj(dt, J.entrees, { vmax: O.vmax, aide: O.aide, gazAuto: O.gazAuto }, false),
    lim = limites(J, e, F);
  if (lim < 98) C.etat.vAide = Math.min(C.etat.vAide, lim);
  const aide = C.aide();
  reste = Math.min(reste + dt, 0.1);
  while (reste >= PAS) {
    for (const k of SUIVIS) avant[k] = e[k];
    V.pas(cmd, aide);
    reste -= PAS;
  }
  contactTrafic(J, e, F, dt);
  const u = reste / PAS;
  for (const k of SUIVIS) vue[k] = entre(avant[k], e[k], u);
  Object.assign(S, { x: vue.x, y: vue.y, z: vue.z, cap: vue.cap, v: e.v, dir: e.dir });
  passeVitesses(dt, e.v, cmd.gaz);
}

function affiche(J, dt, e, avanceM) {
  const S = J.joueur,
    F = V.fiche,
    auto = J.auto.actif,
    v = auto ? e : vue,
    penche = F.penche ? v.roulDyn || 0 : 0;
  if (J.fige || v.x === undefined) P.pose(S.x, S.y, S.z ?? 0, S.cap, 0, 0);
  else P.pose(S.x, S.y, v.z, S.cap, v.tangSol, v.roulSol + penche, v.tangDyn, F.penche ? 0 : v.roulDyn);
  const angle = Math.atan(e.dir * V.courbureMax(Math.min(Math.abs(e.v), 14)) * F.empattement);
  P.roues(auto ? borne((e.r / Math.max(3, Math.abs(e.v))) * F.empattement * 1.2, -0.5, 0.5) : angle, e.v < 0 ? -avanceM : avanceM, e.roues);
  P.angleVolant = auto ? borne((e.r / Math.max(3, e.v)) * 30, -3, 3) : e.dir * 1.9;
  const cligno = C.etat.coince ? 2 : auto ? signale(J, dt) : C.etat.cligno,
    freine = e.frein > 0.08 || (auto && e.acc < -1.2) || (Math.abs(e.v) < 0.3 && J.entrees.gaz < 0.1);
  P.tunnel = e.route && e.route.r.niv < 0 ? 1 : 0;
  const tic = P.feux(dt, { stop: freine ? 1 : 0, recul: C.cmd.recule && e.v < 0.2 ? 1 : 0, clignotant: cligno, gyro: F.gyro && (J.sirene || 0) > 0 });
  Object.assign(S, {
    clignotant: cligno,
    tic,
    freine,
    decel: -e.acc,
    regime: boite.regime,
    rapport: C.cmd.recule ? 'R' : boite.rapport,
    coince: C.etat.coince,
    surface: e.surface.nom,
    glisse: e.glisse,
    contact: e.contact,
    charge: boite.charge,
  });
}
// En conduite automatique le clignotant suit la prochaine étape annoncée, sinon la rotation.
let tSignale = 0,
  dernier = 0;
function signale(J, dt) {
  const r = V.etat.r,
    lent = V.etat.v < 14;
  if (lent && Math.abs(r) > 0.22) {
    dernier = Math.sign(r);
    tSignale = 0.8;
  }
  tSignale -= dt;
  return tSignale > 0 && !J.auto.rapide ? dernier : 0;
}

// Jamais bloqué : dans l'eau, coincé ou au bord de la carte, la voiture revient toute seule sur la route.
function secours(J, dt, e, S) {
  if (J.auto.actif) {
    tEau = tCoince = tBord = 0;
    return;
  }
  const M = J.monde;
  tEau = e.enEau > 0.05 ? tEau + dt : 0;
  tCoince = C.etat.coince && J.options.aide !== false ? tCoince + dt : 0;
  const c = Math.cos(e.cap),
    s = Math.sin(e.cap),
    bord = !M.existe(M.cle(e.x + c * 10, e.y + s * 10));
  tBord = bord && Math.abs(e.v) < 1.5 ? tBord + dt : 0;
  if ((tEau > 0.7 && V.auLarge()) || tEau > 2.4 || tCoince > 2.5 || !M.existe(M.cle(e.x, e.y))) {
    tEau = tCoince = 0;
    J.remetSurRoute();
  } else if (tBord > 0.8) {
    tBord = 0;
    J.modes.poseVoiture({ x: e.x, y: e.y, z: e.z, cap: e.cap + Math.PI });
    J.vueNette?.();
  } // bout de la carte : demi-tour
}

// Gerbe d'eau à la surface, plus grosse à l'entrée dans l'eau.
let mouille = false;
function gerbe(J, e) {
  const v = Math.abs(e.v),
    z = Math.max(e.z, (e.surface0 ?? e.z) - 0.05);
  if (!mouille) {
    J.bus.emet('plouf', { force: borne(v / 14, 0.25, 1) });
    for (let k = -1; k <= 1; k++) FX.eclabousse(e.x + Math.cos(e.cap) * k * 1.6, e.y + Math.sin(e.cap) * k * 1.6, z, 14, 2.4 + v * 0.22);
  } else if (v > 0.6 && nImage % 4 === 0) FX.eclabousse(e.x, e.y, z, 4, 1 + v * 0.35);
  mouille = true;
}

const COULEUR = {
  terre: 0xb79a72,
  chemin: 0xc4ab84,
  sable: 0xdcc99c,
  vigne: 0xb08d66,
  verger: 0xb89f78,
  garrigue: 0xbfa882,
  roche: 0xb9b2a6,
  ballast: 0xa8a29a,
};
function poussieres(J, dt, e, F) {
  if (e.enEau > 0.02) return gerbe(J, e);
  mouille = false;
  const c = COULEUR[e.surface.nom],
    v = Math.abs(e.v),
    fume = !c && v > 5 && !J.auto.actif ? borne((-e.acc - 5) / 4, 0, 1) : 0; // gros freinage : un voile de gomme, rien de plus
  if ((!c || v < 5) && e.glisse < 0.5 && !fume) return;
  tPoussiere -= dt * v;
  if (tPoussiere > 0) return;
  tPoussiere = J.qualite.niveau < 1 ? 6 : 2.4;
  const ar = F.empattement - F.av;
  for (const k of [-1, 1])
    FX.poussiere(
      e.x - Math.cos(e.cap) * ar - (Math.sin(e.cap) * k * F.voie) / 2,
      e.y - Math.sin(e.cap) * ar + (Math.cos(e.cap) * k * F.voie) / 2,
      e.z,
      c ? borne(v / 14, 0.4, 1.2) : Math.max(0.6 * (e.glisse >= 0.5), 0.5 * fume),
      c || 0xdcdcdc,
    );
}

/** Essais seulement : avance le joueur sans dessiner. J.simule('8_gaz_gauche') = huit secondes accélérateur et gauche ;
    mots : gaz, frein, gauche, droite, monte, descend, main, klaxon, doux (moitié). */
export function outilEssai(J, modules) {
  J.simule = phrase => {
    const [n, ...m] = phrase.split(/[ _]/),
      a = k => (m.includes(k) ? (m.includes('doux') ? 0.5 : 1) : 0),
      dt = 1 / 30;
    const touches = {
      gaz: a('gaz'),
      frein: a('frein'),
      dir: a('gauche') - a('droite'),
      monte: a('monte') - a('descend'),
      main: a('main'),
      klaxon: a('klaxon'),
    };
    J.dtReel = dt;
    for (let k = 0; k < n * 30; k++) {
      Object.assign(J.entrees, touches);
      const t = performance.now() + (J.decalageEssai = (J.decalageEssai || 0) + 33);
      if (k % 8 === 0) J.monde.maj(dt, performance.now()); // heure vraie : sinon le chargement des blocs attend que l'horloge rattrape l'essai
      for (const f of modules) f(J, dt, t);
    }
    return [J.joueur.mode, Math.round(J.joueur.v * 3.6), Math.round(J.joueur.hauteurSol)].join(' ');
  };
}
