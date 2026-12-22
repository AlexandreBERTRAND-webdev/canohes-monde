// Physique de vol simplifiée, sans rendu : avion et hélicoptère. Facile (stabilisé, impossible à écraser) et crédible (inclinaison, inertie, montée limitée).
// Repères comme physique.js : cap trigonométrique, dir et taux de virage positifs vers la gauche, roulis positif = penche à droite, tangage positif = nez en haut.
import { estEau as eauIci } from './niveau_eau.js';

const G = 9.81,
  borne = (v, a, b) => (v < a ? a : v > b ? b : v);
export const PLAFOND = 4000;

export function creeVol(monde, altitudeLointaine) {
  const e = {
    x: 0,
    y: 0,
    z: 0,
    cap: 0,
    v: 0,
    vz: 0,
    taux: 0,
    roulis: 0,
    tangage: 0,
    manette: 0.4,
    sol: 0,
    hauteur: 0,
    auSol: true,
    etat: 'sol',
    volets: 0,
    regime: 0,
    choc: 0,
    sauve: 0,
    obstacle: 0,
    eau: false,
    ecope: 0,
    dir: 0,
    plat: true,
    secousse: 0,
  };
  let F = null,
    V = null,
    horloge = 0,
    prochain = 0,
    zMin = -1e9,
    montee = 0,
    tDecolle = 0;
  const regle = f => {
    F = f;
    V = f.vol;
  };

  // Sol connu à cet endroit, sinon undefined (monde.solEn invente l'altitude du joueur quand rien n'est chargé).
  function solSur(x, y) {
    if (monde.blocEn(x, y)) {
      const z = Math.max(monde.solEn(x, y), monde.hauteurEn(x, y));
      return z < -0.3 && eauIci(monde, x, y) ? 0 : z; // en mer : la surface, pas le fond
    }
    const l = monde.legers && monde.legers.get(monde.cle(x, y));
    if (l && l.donnees) return monde.solEn(x, y);
    const loin = altitudeLointaine ? altitudeLointaine(x, y) : undefined;
    return loin === undefined && x > 706500 ? 0 : loin; // à l'est de la côte, sans données : la mer
  }
  // Hauteur à éviter : sol, plus une marge là où il y a des bâtiments.
  const haut = (x, y) => {
    const s = solSur(x, y);
    return s === undefined ? undefined : s + (monde.obstacleEn(x, y) ? 14 : 0);
  };
  const estEau = (x, y) => (monde.blocEn(x, y) ? eauIci(monde, x, y) : (solSur(x, y) ?? 99) < 0.3);

  function pose(x, y, cap, { z, v = 0 } = {}) {
    e.x = x;
    e.y = y;
    e.cap = cap;
    e.sol = solSur(x, y) ?? e.sol;
    e.v = v;
    e.vz = 0;
    e.taux = 0;
    e.roulis = 0;
    e.tangage = 0;
    e.choc = 0;
    e.dir = 0;
    if (z === undefined) {
      e.z = e.sol;
      e.auSol = true;
      e.etat = 'sol';
      e.manette = 0;
    } else {
      e.z = z;
      e.auSol = false;
      e.etat = 'vol';
      e.v = Math.max(v, V.croisiere);
      e.manette = manetteDe(V.croisiere);
    }
    e.hauteur = e.z - e.sol;
    zMin = -1e9;
    montee = 0;
  }
  const manetteDe = v => borne((v - V.vmin) / (V.vmax - V.vmin), 0, 1),
    vitesseDe = m => V.vmin + (V.vmax - V.vmin) * m;
  // Décollage tout seul : on roule, on lève le nez, on monte à 70 m, puis l'enfant pilote (il peut tourner avant).
  function decolle() {
    e.etat = 'decollage';
    tDecolle = 0;
    e.manette = manetteDe(V.croisiere);
  }

  // Relief et bâtiments devant : altitude minimale à tenir, et montée nécessaire pour passer.
  function regarde(marge) {
    let cap = e.cap,
      x = e.x,
      y = e.y,
      besoin = -1e9;
    const h0 = haut(x, y);
    zMin = h0 === undefined ? -1e9 : h0 + marge;
    let bosse = 0,
      ref = h0,
      plat = true,
      eau = estEau(x, y),
      libre = !monde.obstacleEn(x, y);
    const pas = Math.max(8, e.v * 0.35),
      arret = (e.v * e.v) / 12 + 30; // longueur nécessaire pour se poser et s'arrêter
    for (let k = 1, d = 0; k <= 34; k++) {
      d += pas * (k > 14 ? 2.4 : 1);
      const p = pas * (k > 14 ? 2.4 : 1);
      cap += ((e.taux * p) / Math.max(20, e.v)) * Math.max(0, 1 - k / 14);
      x += Math.cos(cap) * p;
      y += Math.sin(cap) * p;
      if (V.type === 'helico' && d > e.v * 9 + 12) break;
      const h = haut(x, y);
      if (h === undefined) continue;
      const t = d / Math.max(V.type === 'helico' ? 4 : 12, e.v),
        manque = h + marge * Math.min(1, 0.6 + k / 20) - e.z;
      if (manque > 0 || t < 3) besoin = Math.max(besoin, manque / Math.max(0.8, t - 0.6)); // un relief lointain n'interdit pas de descendre avant
      if (d <= arret && ref !== undefined) {
        bosse = Math.max(bosse, Math.abs(h - ref));
        ref = h;
        if (monde.obstacleEn(x, y)) libre = false;
        if (!estEau(x, y)) eau = eau && k > 8;
      }
    }
    plat = bosse < Math.max(1.6, pas * 0.12) && libre;
    e.plat = plat;
    e.eau = eau;
    montee = besoin;
  }

  // Atterrissage aidé : parmi quelques caps devant, celui qui offre la plus longue bande plate et dégagée (champ, plage, route droite, piste).
  let piste = 0,
    prochainePiste = 0;
  function cherchePiste() {
    let mieux = -1e9;
    piste = 0;
    for (const a of [0, -0.22, 0.22, -0.45, 0.45, -0.8, 0.8]) {
      const c = Math.cos(e.cap + a),
        s = Math.sin(e.cap + a);
      let bande = 0,
        max = 0,
        h0;
      for (let d = 30; d <= 520; d += 14) {
        const x = e.x + c * d,
          y = e.y + s * d,
          h = solSur(x, y),
          bon = h !== undefined && !monde.obstacleEn(x, y) && (V.ecope || !estEau(x, y)) && (h0 === undefined || Math.abs(h - h0) < 1.5);
        h0 = h;
        bande = bon ? bande + 14 : 0;
        max = Math.max(max, bande);
      }
      const note = Math.min(max, 280) - Math.abs(a) * 90;
      if (note > mieux) {
        mieux = note;
        piste = a;
      }
    }
  }

  // Un pas de temps. cmd : { gaz, frein, dir, monte } de J.entrees.
  function pas(dt, cmd) {
    horloge += dt * 1000;
    const t = horloge;
    if (V.type === 'helico') return pasHelico(dt, cmd, t);
    const veutDescendre = cmd.monte < -0.2,
      bas = e.hauteur < 55;
    let dirV = borne(cmd.dir, -1, 1);
    if (veutDescendre && e.hauteur < 110 && !e.auSol && Math.abs(dirV) < 0.1) {
      if (t > prochainePiste) {
        prochainePiste = t + 350;
        cherchePiste();
      }
      dirV = borne(piste * 1.6, -0.8, 0.8);
      piste -= e.taux * dt;
    }
    e.dir += (dirV - e.dir) * Math.min(1, dt * 3.2);
    if (t >= prochain) {
      prochain = t + 90;
      regarde(e.etat === 'decollage' ? 6 : veutDescendre && bas ? 3 : 26);
    }
    // manette des gaz : elle garde sa position ; en descente près du sol, l'aide ralentit pour se poser
    e.manette = borne(e.manette + (cmd.gaz * 0.34 - cmd.frein * 0.45) * dt, 0, 1);
    let vT = vitesseDe(e.manette);
    const approche = veutDescendre && bas && e.etat === 'vol';
    if (approche) vT = Math.min(vT, V.vmin * 1.45);
    e.volets += ((approche || e.etat === 'decollage' ? 1 : 0) - e.volets) * Math.min(1, dt * 1.2);
    e.regime += ((e.etat === 'sol' && e.v < 1 && cmd.gaz < 0.1 ? 0.3 : 0.55 + 0.45 * e.manette) - e.regime) * Math.min(1, dt * 2);
    if (e.auSol) return auSol(dt, cmd, veutDescendre);
    e.v += borne(vT - e.v, -9 * dt, (6.5 - e.v * 0.018) * dt) - G * Math.sin(Math.atan2(e.vz, Math.max(20, e.v))) * dt * 0.35;
    e.v = Math.max(V.vmin * 0.95, e.v);
    // virage : l'inclinaison suit la commande, le cap suit l'inclinaison (un peu plus vite que la réalité, sinon un enfant s'ennuie)
    const banque = e.dir * V.inclinaison * (e.hauteur < 12 ? 0.45 : 1);
    e.roulis += (-banque - e.roulis) * Math.min(1, dt * 2.6);
    e.taux = ((G * Math.tan(-e.roulis)) / Math.max(30, e.v)) * 1.55;
    e.cap += e.taux * dt;
    // montée et descente douces
    const vzMax = borne(e.v * 0.24, 7, 34);
    let vzT = cmd.monte > 0 ? cmd.monte * vzMax : cmd.monte * vzMax * 0.85,
      vif = 1.5;
    if (e.etat === 'decollage') {
      tDecolle += dt;
      vzT = Math.max(vzT, e.hauteur < 70 ? 9 : 0);
      if (e.hauteur >= 68 || tDecolle > 16) e.etat = 'vol';
    }
    if (e.z > PLAFOND - 120) vzT = Math.min(vzT, (PLAFOND - e.z) * 0.2);
    if (veutDescendre && bas) {
      const h = e.hauteur - (V.ecope && e.eau ? 0.4 : 0),
        peut = (e.plat || (V.ecope && e.eau)) && e.v < V.vmin * 1.9;
      vzT = peut ? Math.max(vzT, -(h * 0.42 + 0.55)) : Math.max(vzT, (13 - e.hauteur) * 0.6);
      if (e.eau && !V.ecope) vzT = Math.max(vzT, (8 - e.hauteur) * 0.7);
    }
    // jamais d'écrasement : l'avion remonte tout seul quand le terrain l'exige
    const besoin = Math.max(montee, veutDescendre && bas ? -99 : (zMin - e.z) * 0.9);
    e.sauve = 0;
    if (!(veutDescendre && bas && (e.plat || e.eau)) && besoin > vzT) {
      e.sauve = borne((besoin - vzT) / 10, 0, 1);
      vzT = Math.min(besoin * 1.15, Math.max(34, e.v * 0.72));
      vif = 1.5 + 4 * e.sauve;
    }
    const dv = (vzT - e.vz) * Math.min(1, dt * vif),
      gMax = (e.sauve && e.hauteur < 18 ? 75 : 26) * dt;
    e.vz += borne(dv, -14 * dt, gMax);
    if (e.sauve > 0.8) e.v = Math.max(V.vmin * 1.1, e.v - 5 * dt);
    avance(dt);
    const s = solSur(e.x, e.y);
    if (s !== undefined) e.sol = s;
    e.hauteur = e.z - e.sol;
    if (e.eau && V.ecope && e.hauteur < 1.4 && veutDescendre) {
      e.z = Math.max(e.z, e.sol + 0.5);
      e.vz = Math.max(0, e.vz);
      e.ecope = Math.min(1, e.ecope + dt * 0.35);
      e.secousse = 1;
    } else e.secousse = 0;
    if (e.hauteur <= 0.05) {
      if (e.plat && e.v < V.vmin * 2.1 && !e.eau) {
        e.auSol = true;
        e.etat = 'sol';
        e.choc = Math.min(3, -e.vz);
        e.vz = 0;
        e.z = e.sol;
        e.manette = 0;
      } else {
        e.z = e.sol + 0.05;
        e.vz = Math.max(e.vz, 5);
      }
    }
    e.tangage += (borne(Math.atan2(e.vz, Math.max(25, e.v)) + (approche ? 0.05 : 0.015), -0.6, 0.85) - e.tangage) * Math.min(1, dt * 3.4);
  }
  function avance(dt) {
    const c = Math.sqrt(Math.max(0.2, 1 - Math.min(0.7, (e.vz / Math.max(20, e.v)) ** 2)));
    e.x += Math.cos(e.cap) * e.v * c * dt;
    e.y += Math.sin(e.cap) * e.v * c * dt;
    e.z += e.vz * dt;
  }

  // Au sol : roulage, freins, et décollage dès que la vitesse suffit.
  function auSol(dt, cmd, descend) {
    const file = e.etat === 'decollage' || cmd.monte > 0.2 || cmd.gaz > 0.2;
    if (file && e.etat === 'sol') {
      e.etat = 'decollage';
      tDecolle = 0;
      e.manette = Math.max(e.manette, manetteDe(V.croisiere));
    }
    const gaz = e.etat === 'decollage' && cmd.frein < 0.2 && !descend;
    if (!gaz) e.etat = 'sol';
    e.v = gaz ? e.v + 8.5 * dt : Math.max(0, e.v - (1.6 + cmd.frein * 6 + (descend ? 4.6 : 0)) * dt);
    e.taux = (e.dir * Math.min(0.7, e.v * 0.12)) / (1 + e.v * 0.05);
    e.cap += e.taux * dt;
    const a = haut(e.x + Math.cos(e.cap) * (6 + e.v * 1.6), e.y + Math.sin(e.cap) * (6 + e.v * 1.6)),
      mur = a !== undefined && a > e.z + 3;
    if (mur && !gaz) e.v = Math.max(0, e.v - 12 * dt);
    if (gaz && (e.v > V.vmin * 0.95 || (mur && e.v > 5))) {
      e.auSol = false;
      e.vz = mur ? 9 : 2.5;
      tDecolle = 0;
    }
    e.vz = e.auSol ? 0 : e.vz;
    e.x += Math.cos(e.cap) * e.v * dt;
    e.y += Math.sin(e.cap) * e.v * dt;
    e.sol = solSur(e.x, e.y) ?? e.sol;
    e.z += (e.sol - e.z) * Math.min(1, dt * 12);
    if (e.z < e.sol) e.z = e.sol;
    if (!e.auSol) e.z += e.vz * dt;
    e.hauteur = e.z - e.sol;
    const L = 3,
      p =
        ((solSur(e.x + Math.cos(e.cap) * L, e.y + Math.sin(e.cap) * L) ?? e.sol) -
          (solSur(e.x - Math.cos(e.cap) * L, e.y - Math.sin(e.cap) * L) ?? e.sol)) /
        (2 * L);
    e.tangage += (Math.atan(borne(p, -0.4, 0.4)) - e.tangage) * Math.min(1, dt * 6);
    e.roulis += (0 - e.roulis) * Math.min(1, dt * 6);
  }

  // Pour poser l'hélicoptère : la place dégagée et plate la plus proche, vers laquelle il glisse tout seul.
  let place = null,
    prochainePlace = 0;
  function cherchePlace() {
    const bon = (x, y) => {
      const h = solSur(x, y);
      return (
        h !== undefined &&
        [
          [0, 0],
          [5, 0],
          [-5, 0],
          [0, 5],
          [0, -5],
        ].every(([a, b]) => !monde.obstacleEn(x + a, y + b) && !estEau(x + a, y + b) && Math.abs((solSur(x + a, y + b) ?? 1e9) - h) < 1.3)
      );
    };
    place = null;
    for (let r = 0; r <= 90 && !place; r += 6)
      for (let k = 0; k < Math.max(1, r); k += 2) {
        const a = (k / Math.max(1, r)) * 6.283,
          x = e.x + Math.cos(a) * r,
          y = e.y + Math.sin(a) * r;
        if (bon(x, y)) {
          place = { x, y };
          break;
        }
      }
  }

  // Hélicoptère : avance quand on accélère, s'arrête en l'air quand on lâche tout, monte et descend à la demande, se pose n'importe où de plat.
  function pasHelico(dt, cmd, t) {
    e.dir += (borne(cmd.dir, -1, 1) - e.dir) * Math.min(1, dt * 3.5);
    const veut = cmd.monte < -0.2;
    if (t >= prochain) {
      prochain = t + 90;
      regarde(e.etat === 'decollage' ? 3 : veut ? 1.5 : 10);
    }
    e.manette = borne(e.manette + (cmd.gaz * 0.5 - cmd.frein * 0.9 - (cmd.gaz < 0.1 ? 0.35 : 0)) * dt, 0, 1);
    let vT = V.vmax * e.manette;
    if (e.auSol) vT = 0;
    const bas = e.hauteur < 12;
    if (veut && bas) {
      vT = 0;
      e.manette = Math.max(0, e.manette - dt * 0.8);
    }
    const v0 = e.v;
    e.v += borne(vT - e.v, -9 * dt, 6 * dt);
    const acc = (e.v - v0) / Math.max(1e-3, dt);
    e.regime += ((e.auSol && e.etat === 'sol' ? 0.45 : 0.95) - e.regime) * Math.min(1, dt * 1.2);
    const lent = 1 / (1 + e.v * 0.028),
      tauxT = e.auSol ? 0 : e.dir * 1.05 * lent;
    e.taux += (tauxT - e.taux) * Math.min(1, dt * 3);
    e.cap += e.taux * dt;
    e.roulis += (-borne((e.v * e.taux) / G, -V.inclinaison, V.inclinaison) - e.dir * 0.05 - e.roulis) * Math.min(1, dt * 3);
    let vzT = cmd.monte * (cmd.monte > 0 ? 11 : 9),
      vif = 2;
    if (e.etat === 'decollage') {
      tDecolle += dt;
      vzT = Math.max(vzT, e.hauteur < 30 ? 6.5 : 0);
      if (e.hauteur > 29 || tDecolle > 14) e.etat = 'vol';
    }
    if (e.auSol && e.etat === 'sol') {
      if (cmd.monte > 0.2 || cmd.gaz > 0.2) {
        e.etat = 'decollage';
        tDecolle = 0;
        e.manette = 0;
      }
      vzT = 0;
    }
    if (e.z > PLAFOND - 120) vzT = Math.min(vzT, (PLAFOND - e.z) * 0.2);
    if (veut && bas) {
      const ok = !monde.obstacleEn(e.x, e.y) && !estEau(e.x, e.y) && (!place || Math.hypot(place.x - e.x, place.y - e.y) < 5);
      vzT = ok ? Math.max(vzT, -(e.hauteur * 0.55 + 0.6)) : Math.max(vzT, (16 - e.hauteur) * 0.7);
    }
    if (veut && e.hauteur < 26 && !e.auSol && e.v < 6) {
      if (t > prochainePlace) {
        prochainePlace = t + 700;
        cherchePlace();
      }
      if (place) {
        const dx = place.x - e.x,
          dy = place.y - e.y,
          d = Math.hypot(dx, dy);
        if (d > 0.6) {
          const v = Math.min(6, d) * dt;
          e.x += (dx / d) * v;
          e.y += (dy / d) * v;
          if (d > 5) vzT = Math.max(vzT, (15 - e.hauteur) * 0.7);
        }
      }
    }
    const besoin = veut && bas ? (e.v > 8 ? montee : -99) : Math.max(montee, (zMin - e.z) * 0.9);
    e.sauve = 0;
    if (e.etat !== 'sol' && besoin > vzT) {
      e.sauve = borne((besoin - vzT) / 8, 0, 1);
      vzT = Math.min(besoin * 1.15, 40);
      vif = 2 + 4 * e.sauve;
      if (e.sauve > 0.7) e.v = Math.max(Math.min(e.v, 4), e.v - 14 * dt);
    }
    e.vz += (vzT - e.vz) * Math.min(1, dt * vif);
    avance(dt);
    const s = solSur(e.x, e.y);
    if (s !== undefined) e.sol = s;
    if (e.z <= e.sol + 0.02 && e.vz <= 0) {
      if (!e.auSol) {
        e.choc = Math.min(2, -e.vz);
        e.v = 0;
        e.manette = 0;
      }
      e.auSol = true;
      e.etat = 'sol';
      e.z = e.sol;
      e.vz = 0;
    } else e.auSol = false;
    if (e.etat === 'decollage' && e.auSol) {
      e.auSol = false;
      e.z += 0.03;
      e.vz = Math.max(0.4, e.vz);
    }
    e.hauteur = e.z - e.sol;
    e.tangage += (borne(-acc * 0.032 - e.v * 0.0022, -0.3, 0.26) - e.tangage) * Math.min(1, dt * 2.4);
    e.volets = 0;
  }
  return {
    etat: e,
    regle,
    pose,
    pas,
    decolle,
    solSur,
    vitesseDe,
    manetteDe,
    get fiche() {
      return F;
    },
  };
}
