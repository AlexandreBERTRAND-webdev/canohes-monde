// L'avion et l'hélicoptère du joueur : lien entre J.entrees, la physique de vol (vol.js) et le modèle. Décollage, atterrissage, écopage et largage du Canadair.
import * as THREE from 'three';
const borne = (v, a, b) => (v < a ? a : v > b ? b : v),
  tour = a => Math.atan2(Math.sin(a), Math.cos(a));
let A = null,
  ecrit = null,
  capVu = 0,
  taux = 0,
  tBord = 0,
  retour = null,
  roulis = 0,
  tEcume = 0;
const cmd = { gaz: 0, frein: 0, dir: 0, monte: 0 },
  haut = new THREE.Vector3();

export function init(J) {
  A = J.engins.A;
  J.vol = A;
  J.avionMaj = maj;
}

export function maj(J, dt, t) {
  const S = J.joueur,
    F = A.fiche;
  if (S.mode !== 'avion') {
    ecrit = null;
    J.effets.ombreAvion(S, F);
    return;
  }
  const e = A.etat;
  if (J.auto.actif) suit(J, dt, e, S);
  else if (!J.fige) {
    const ref = ecrit || e;
    if (Math.hypot(S.x - ref.x, S.y - ref.y, (S.z ?? 0) - ref.z) > 0.05) reprend(J, S, e); // déplacé par un autre module
    Object.assign(cmd, { gaz: J.entrees.gaz, frein: J.entrees.frein, dir: J.entrees.dir, monte: J.entrees.monte });
    versCarte(J, e, t);
    const n = Math.max(1, Math.ceil(dt * 60));
    for (let i = 0; i < n; i++) A.pas(dt / n, cmd, t);
    Object.assign(S, {
      x: e.x,
      y: e.y,
      z: e.z,
      cap: e.cap,
      v: e.v,
      dir: e.dir,
      tangage: e.tangage,
      roulis: e.roulis,
      hauteurSol: e.hauteur,
      auSol: e.auSol,
    });
    if (e.choc > 0.7) J.bus.emet('choc', { force: e.choc * 0.5 });
    e.choc = 0;
  }
  ecrit = { x: S.x, y: S.y, z: S.z };
  Object.assign(S, {
    regime: e.regime,
    etatVol: e.etat,
    manette: e.manette,
    soute: e.ecope,
    volets: e.volets,
    clignotant: 0,
    tic: false,
    coince: false,
    freine: false,
  });
  affiche(J, dt, e, S, F);
  canadair(J, dt, e, S, F);
  J.effets.ombreAvion(S, F);
}

// Conduite automatique : le pilote écrit J.joueur ; on en déduit l'inclinaison et on garde la physique prête à reprendre la main.
function suit(J, dt, e, S) {
  const w = tour(S.cap - capVu) / Math.max(1e-3, dt);
  capVu = S.cap;
  taux += (borne(w, -1.5, 1.5) - taux) * Math.min(1, dt * 3);
  roulis += (borne(-Math.atan((taux * Math.max(20, S.v)) / 9.81) * 0.7, -0.9, 0.9) - roulis) * Math.min(1, dt * 3);
  const vz = (S.z - e.z) / Math.max(1e-3, dt);
  e.vz += (borne(vz, -60, 60) - e.vz) * Math.min(1, dt * 3);
  Object.assign(e, {
    x: S.x,
    y: S.y,
    z: S.z,
    cap: S.cap,
    v: S.v,
    taux,
    roulis,
    hauteur: S.hauteurSol || 0,
    auSol: false,
    etat: 'vol',
    manette: A.manetteDe(Math.min(S.v, A.fiche.vol.vmax)),
    regime: 0.85,
    volets: 0,
    ecope: e.ecope,
  });
  e.tangage += (borne(Math.atan2(e.vz, Math.max(25, S.v)), -0.5, 0.5) - e.tangage) * Math.min(1, dt * 3);
  S.roulis = roulis;
  S.tangage = e.tangage;
  S.auSol = false;
}
function reprend(J, S, e) {
  const sol = A.solSur(S.x, S.y) ?? S.z ?? 0;
  A.pose(S.x, S.y, S.cap, (S.z ?? sol) - sol < 1 ? { v: 0 } : { z: S.z, v: S.v });
  capVu = S.cap;
  roulis = 0;
}

// Trop loin de la carte : l'avion fait demi-tour tout seul, en douceur.
function versCarte(J, e, t) {
  const M = J.monde;
  if (t > tBord) {
    tBord = t + 500;
    retour = null;
    if (!M.existe(M.cle(e.x, e.y))) {
      let d0 = 1e12,
        b = null;
      for (const c of Object.keys(M.IDX.blocs)) {
        const [i, j] = c.split('_').map(Number),
          x = (i + 0.5) * M.C,
          y = (j + 0.5) * M.C,
          d = Math.hypot(x - e.x, y - e.y);
        if (d < d0) {
          d0 = d;
          b = { x, y };
        }
      }
      if (d0 > 5200) retour = b;
    }
  }
  if (!retour) return;
  const a = tour(Math.atan2(retour.y - e.y, retour.x - e.x) - e.cap);
  if (Math.abs(a) > 0.5) cmd.dir = borne(a * 1.2, -0.8, 0.8);
}

function affiche(J, dt, e, S, F) {
  const P = J.parc,
    G = P.G,
    U = G.userData,
    p = U.pivot || 0;
  P.pose(S.x, S.y, S.z ?? 0, S.cap, S.tangage, S.roulis);
  if (p) {
    haut.set(0, p, 0).applyEuler(G.rotation);
    G.position.x -= haut.x;
    G.position.y += p - haut.y;
    G.position.z -= haut.z;
  } // on tourne autour du fuselage, pas des roues
  if (F.vol.type === 'helico' && !e.auSol) G.position.y += Math.sin(performance.now() / 900) * 0.06;
  P.helices(dt, e.regime);
  P.roues(e.auSol ? e.dir * 0.35 : 0, e.auSol ? e.v * dt : 0, null);
  for (const v of U.volets || []) {
    v.visible = e.volets > 0.03;
    v.rotation.z = e.volets * 0.6;
  }
  P.tunnel = 0;
  P.angleVolant = (S.dir || 0) * 0.9;
  P.feux(dt, { gyro: performance.now() % 1200 < 140, stop: 0, clignotant: 0 });
}

// Canadair : rase la mer ou un lac en descendant pour remplir la soute, puis largue avec le bouton klaxon.
function canadair(J, dt, e, S, F) {
  const FX = J.effets;
  if (!F.vol.ecope) {
    e.ecope = 0;
    return;
  }
  if (e.secousse) {
    tEcume -= dt;
    if (tEcume <= 0) {
      tEcume = 0.05;
      FX.eclabousse(e.x - Math.cos(e.cap) * 4, e.y - Math.sin(e.cap) * 4, e.sol, 7, 5);
    }
  }
  if (J.entrees.klaxon > 0.3 && e.ecope > 0 && !e.auSol) {
    e.ecope = Math.max(0, e.ecope - dt * 0.32);
    FX.largue(e.x, e.y, e.z, Math.cos(e.cap) * e.v, Math.sin(e.cap) * e.v);
    S.largue = true;
  } else S.largue = false;
}
