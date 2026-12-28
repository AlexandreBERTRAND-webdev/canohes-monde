// Sons du véhicule et du décor, fabriqués par le navigateur (WebAudio), aucun fichier. Volume doux, coupés par J.options.son, démarrés au premier geste.
// J.son = { coupe(bool), volume(0..1), joue('choc' | 'tic' | 'bip' | 'klaxon') }.
import { estEau } from './niveau_eau.js';

const borne = (v, a, b) => (v < a ? a : v > b ? b : v);
let X = null,
  N = null,
  sortie = null,
  coupe = false,
  bruit = null,
  tSirene = 0,
  tKlaxon = 0,
  tLieu = 0,
  tOiseau = 2,
  tBip = 0,
  lieu = { eau: 0, campagne: 0, cigales: 0 },
  idMoteur = '',
  vz = 0;

export function init(J) {
  J.son = {
    coupe: v => {
      coupe = v;
    },
    volume: v => {
      if (sortie) sortie.gain.value = v;
    },
    joue: n => joue(n),
    get noeud() {
      return sortie; // pour mesurer le niveau dans les essais
    },
  };
  const demarre = () => {
    if (X) {
      if (X.state === 'suspended') X.resume();
      return;
    }
    if (J.options.son === false) return;
    try {
      cree();
    } catch (e) {
      console.warn('son', e.message);
    }
  };
  for (const n of ['pointerdown', 'keydown', 'touchend']) addEventListener(n, demarre, { passive: true });
  J.bus.ecoute('plouf', ({ force }) => {
    if (J.options.son !== false) plouf(force);
  });
  J.bus.ecoute('choc', ({ force }) => {
    if (J.options.son !== false) choc(borne(force / 9, 0.12, 0.8));
  });
  document.addEventListener('visibilitychange', () => {
    if (X) document.hidden ? X.suspend() : X.resume();
  });
  J.bus.ecoute('option', ({ cle, valeur }) => {
    if (cle === 'son' && valeur && !X) demarre();
  });
  setInterval(() => {
    if (X && J.pause && N) for (const g of N.continus) g.gain.setTargetAtTime(0, X.currentTime, 0.15);
  }, 250); // en pause, le moteur se tait
}

// ── briques ──
const gain = (v, vers = sortie) => {
  const g = X.createGain();
  g.gain.value = v;
  g.connect(vers);
  return g;
};
const filtre = (type, f, q, vers) => {
  const b = X.createBiquadFilter();
  b.type = type;
  b.frequency.value = f;
  b.Q.value = q;
  b.connect(vers);
  return b;
};
function osc(type, f, vers) {
  const o = X.createOscillator();
  if (typeof type === 'string') o.type = type;
  else o.setPeriodicWave(type);
  o.frequency.value = f;
  o.connect(vers);
  o.start();
  return o;
}
function souffle(vers, vitesse = 1) {
  const s = X.createBufferSource();
  s.buffer = bruit;
  s.loop = true;
  s.playbackRate.value = vitesse;
  s.connect(vers);
  s.start(0, Math.random() * 2);
  return s;
}
const va = (p, v, t = 0.06) => p.setTargetAtTime(v, X.currentTime, t);
const onde = h => {
  const re = new Float32Array(h.length + 1),
    im = new Float32Array(h.length + 1);
  h.forEach((a, i) => {
    im[i + 1] = a * Math.cos(i * 1.7);
    re[i + 1] = a * Math.sin(i * 1.7);
  });
  return X.createPeriodicWave(re, im);
};

function cree() {
  X = new (window.AudioContext || window.webkitAudioContext)();
  const comp = X.createDynamicsCompressor();
  comp.threshold.value = -20;
  comp.ratio.value = 5;
  comp.connect(X.destination);
  sortie = gain(0.55, comp);
  bruit = X.createBuffer(1, X.sampleRate * 3, X.sampleRate);
  const d = bruit.getChannelData(0);
  let a = 0,
    b = 0;
  for (let i = 0; i < d.length; i++) {
    const w = Math.random() * 2 - 1;
    a = 0.985 * a + 0.12 * w;
    b = 0.6 * b + 0.4 * w;
    d[i] = a * 0.7 + b * 0.35;
  }
  for (let i = 0; i < 2000; i++) {
    const u = i / 2000;
    d[i] = d[i] * u + d[d.length - 2000 + i] * (1 - u);
  }
  // moteur : ordre moitié en fondamentale (un cylindre sur deux tours), harmoniques fortes sur les explosions
  const gm = gain(0),
    fm = filtre('lowpass', 500, 0.8, gm),
    m1 = osc(onde([0.25, 1, 0.18, 0.62, 0.12, 0.4, 0.08, 0.3, 0.05, 0.16, 0.04, 0.1]), 30, fm),
    gs = gain(0.35, fm),
    m2 = osc('sawtooth', 60, gs),
    gb = gain(0, gm),
    fb = filtre('bandpass', 900, 0.7, gb);
  souffle(fb);
  const battement = X.createOscillator(),
    gBat = X.createGain();
  battement.type = 'square';
  battement.frequency.value = 20;
  gBat.gain.value = 0;
  battement.connect(gBat).connect(gm.gain);
  battement.start();
  const gr = gain(0),
    fr = filtre('lowpass', 420, 0.5, gr);
  souffle(fr, 0.8);
  const gc = gain(0),
    fc = filtre('bandpass', 2300, 0.6, gc);
  souffle(fc, 1.3);
  const gv = gain(0),
    fv = filtre('bandpass', 700, 0.5, gv);
  souffle(fv, 1.1);
  const gp = gain(0),
    fp = filtre('lowpass', 900, 0.6, gp),
    p1 = osc(onde([1, 0.75, 0.55, 0.4, 0.3, 0.2, 0.15, 0.1, 0.07]), 75, fp),
    gp2 = gain(0.5, fp),
    p2 = osc(onde([0.6, 0.8, 0.3, 0.2]), 37, gp2);
  const gh = gain(0),
    fh = filtre('lowpass', 480, 1.1, gh),
    gPale = gain(0.25, fh);
  souffle(gPale, 0.7);
  const pale = X.createOscillator(),
    gPaleM = X.createGain();
  pale.type = 'sawtooth';
  pale.frequency.value = 15;
  gPaleM.gain.value = 0.9;
  pale.connect(gPaleM).connect(gPale.gain);
  pale.start();
  const gt = gain(0),
    t1 = osc('sine', 1450, gt);
  const gk = gain(0),
    fk = filtre('lowpass', 2400, 0.7, gk),
    k1 = osc('square', 420, fk),
    k2 = osc('sawtooth', 525, fk),
    gl = gain(0),
    fl = filtre('lowpass', 700, 0.3, gl);
  souffle(fl, 0.75);
  const gg = gain(0),
    fg = filtre('bandpass', 5200, 3, gg);
  souffle(fg, 1.9);
  const lfo = X.createOscillator(),
    gLfo = X.createGain();
  lfo.frequency.value = 38;
  gLfo.gain.value = 0;
  lfo.connect(gLfo).connect(gg.gain);
  lfo.start();
  const gsk = gain(0),
    fsk = filtre('bandpass', 1500, 4, gsk);
  souffle(fsk, 1.5);
  // une voiture qu'on croise : souffle court, placé à gauche ou à droite
  const pan = X.createStereoPanner ? X.createStereoPanner() : null;
  pan?.connect(sortie);
  const gx = gain(0, pan || sortie),
    fx = filtre('bandpass', 620, 0.7, gx);
  souffle(fx, 1.2);
  N = {
    gx,
    fx,
    pan,
    gm,
    fm,
    m1,
    m2,
    gs,
    gb,
    battement,
    gBat,
    gr,
    fr,
    gc,
    gv,
    fv,
    gp,
    fp,
    p1,
    p2,
    gh,
    pale,
    gt,
    t1,
    gk,
    fk,
    k1,
    k2,
    gl,
    gg,
    gLfo,
    gsk,
    continus: [gx, gm, gr, gc, gv, gp, gh, gt, gk, gl, gg, gsk, gBat, gLfo],
  };
}

const MOTEURS = {
  // tours/min au ralenti et au maximum, fréquence d'explosion par tour, volume, coupure, battement diesel
  essence: { bas: 850, haut: 5600, coups: 2, vol: 0.2, coupure: 420, bat: 0 },
  diesel: { bas: 700, haut: 3400, coups: 2.5, vol: 0.22, coupure: 330, bat: 0.07 },
  tracteur: { bas: 650, haut: 2300, coups: 2, vol: 0.27, coupure: 380, bat: 0.13 },
  moto: { bas: 1300, haut: 9000, coups: 1, vol: 0.19, coupure: 620, bat: 0.03 },
  velo: null,
};

export function maj(J, dt) {
  const O = J.options,
    S = J.joueur,
    muet = coupe || O.son === false || S.mode === 'exploration';
  J.sirene = Math.max(0, (J.sirene || 0) - dt);
  gererKlaxon(J, dt, muet);
  if (!X || !N) return;
  if (X.state !== 'running') return;
  if (muet) {
    for (const g of N.continus) va(g.gain, 0, 0.05);
    return;
  }
  const f = J.parc.fiche,
    v = Math.abs(S.v),
    vol = S.mode === 'avion',
    dedans = /interieur|cockpit/.test(J.vue.nom) ? 0.6 : 1,
    rapide = J.auto.actif && J.auto.rapide;
  moteur(S, f, v, vol, dedans, rapide);
  helice(S, f, v, vol, dedans);
  const route = !vol && !S.coince,
    mou = route && !/route|bitume|cour/.test(S.surface || 'route'),
    w = borne(v / 42, 0, 1);
  va(N.gr.gain, route ? 0.32 * w ** 0.8 * (mou ? 1.3 : 1) * dedans : S.auSol ? 0.2 * w : 0, 0.1);
  va(N.fr.frequency, 260 + 620 * w, 0.2);
  va(N.gc.gain, mou ? 0.12 * borne(v / 12, 0, 1) : 0, 0.1);
  va(N.gv.gain, borne((v - 14) / 90, 0, 1) ** 1.4 * (vol ? 0.34 : 0.42) * dedans, 0.2);
  va(N.fv.frequency, 480 + v * 9, 0.2);
  const frein = route && !mou && !J.auto.actif && v > 4 ? borne((S.decel || 0) - 5, 0, 4) / 4 : 0;
  va(N.gsk.gain, route ? Math.max(0.1 * (S.glisse || 0), 0.045 * frein) : 0, 0.05);
  croise(J, S, dt, v, vol);
  if (route && S.rapport !== rapport) {
    if (v > 3 && rapport && S.rapport !== 'R') N.gm.gain.setTargetAtTime(0.05, X.currentTime, 0.02); // petite coupure au passage de vitesse
    rapport = S.rapport;
  }
  if (S.tic) tic(1);
  decor(J, S, dt, v, vol);
  if (route && /bus|pompiers|camionnette/.test(S.vehicule) && S.rapport === 'R') {
    tBip -= dt;
    if (tBip <= 0) {
      tBip = 0.95;
      note(1180, 0.4, 0.035, 'square');
    }
  } else tBip = 0;
}

function moteur(S, f, v, vol, dedans, rapide) {
  const m = vol ? null : MOTEURS[f.moteur];
  if (!m) {
    va(N.gm.gain, 0);
    va(N.gBat.gain, 0);
    if (f.moteur === 'velo' && v > 1) roueLibre(v);
    return;
  }
  const r = S.regime ?? 0.2,
    c = S.charge ?? 0,
    tours = m.bas + (m.haut - m.bas) * borne((r - 0.14) / 0.86, 0, 1) * (rapide ? 0.8 : 1),
    F = ((tours / 60) * m.coups) / 2;
  if (idMoteur !== S.vehicule) {
    idMoteur = S.vehicule;
    va(N.gBat.gain, 0);
  }
  va(N.m1.frequency, F, 0.05);
  va(N.m2.frequency, F * 2.003, 0.05);
  va(N.gs.gain, 0.1 + 0.25 * c, 0.08);
  va(N.fm.frequency, m.coupure + 900 * r * (0.35 + 0.65 * c), 0.08);
  va(N.gm.gain, m.vol * (0.42 + 0.3 * r + 0.42 * c) * dedans, 0.07);
  va(N.gb.gain, 0.08 * r * (0.3 + c), 0.1);
  va(N.battement.frequency, Math.max(6, F), 0.05);
  va(N.gBat.gain, m.bat * (1 - r * 0.7), 0.1);
}
function helice(S, f, v, vol, dedans) {
  const h = vol && f.vol.type === 'helico',
    a = vol && !h,
    r = S.regime ?? 0.5,
    gros = f.id === 'canadair';
  va(N.gp.gain, a ? (0.13 + 0.16 * r) * dedans : 0, 0.15);
  if (a) {
    const F = (gros ? 58 : 48) + 46 * r;
    va(N.p1.frequency, F, 0.15);
    va(N.p2.frequency, F * (gros ? 1.012 : 0.5), 0.15);
    va(N.fp.frequency, 500 + 1100 * r, 0.2);
  }
  va(N.gh.gain, h ? 0.55 * r * dedans : 0, 0.2);
  va(N.pale.frequency, 6 + 11 * r, 0.4);
  va(N.gt.gain, h ? 0.012 * r : 0, 0.3);
  va(N.t1.frequency, 700 + 900 * r, 0.6);
}

// ── voitures croisées ──
let tCroise = 0,
  rapport = 0;
function croise(J, S, dt, v, vol) {
  tCroise -= dt;
  if (tCroise > 0) return;
  tCroise = 0.08;
  let fort = 0,
    cote = 0;
  if (!vol && J.trafic?.proche)
    for (const o of J.trafic.proche(S.x, S.y, 32)) {
      const dx = o.x - S.x,
        dy = o.y - S.y,
        d = Math.hypot(dx, dy),
        rel = Math.hypot((o.v || 0) * Math.cos(o.cap || 0) - v * Math.cos(S.cap), (o.v || 0) * Math.sin(o.cap || 0) - v * Math.sin(S.cap)),
        k = borne(1 - d / 32, 0, 1) ** 2 * borne(rel / 26, 0, 1);
      if (k > fort) {
        fort = k;
        cote = (dx * Math.sin(S.cap) - dy * Math.cos(S.cap)) / Math.max(3, d);
      }
    }
  va(N.gx.gain, 0.32 * fort, 0.07);
  va(N.fx.frequency, 420 + 700 * fort, 0.07);
  if (N.pan) va(N.pan.pan, borne(cote, -0.8, 0.8), 0.07);
}

// ── klaxon, sirènes, sonnette ──
const KLAXONS = { auto: [415, 522, 0.16], bus: [233, 294, 0.19], moto: [520, 655, 0.12] },
  SIRENES = { pompiers: [435, 488], police: [435, 580] };
function gererKlaxon(J, dt, muet) {
  const appui = J.entrees.klaxon > 0.3,
    f = J.parc.fiche,
    t = f.mode === 'avion' ? 'avion' : f.klaxon;
  if (f.id === 'canadair' && J.joueur.largue) {
    if (N) va(N.gk.gain, 0, 0.02);
    return;
  }
  if (SIRENES[t] && appui) J.sirene = 3.5;
  if (!X || !N || muet) return;
  if (SIRENES[t]) {
    if (J.sirene > 0) {
      tSirene += dt;
      const s = SIRENES[t],
        i = Math.floor(tSirene / 0.55) % 2;
      N.k1.frequency.setTargetAtTime(s[i], X.currentTime, 0.006);
      N.k2.frequency.setTargetAtTime(s[i] * 2.004, X.currentTime, 0.006);
      va(N.gk.gain, 0.085, 0.02);
    } else {
      tSirene = 0;
      va(N.gk.gain, 0, 0.03);
    }
    return;
  }
  if (t === 'velo') {
    if (appui && tKlaxon <= 0) {
      tKlaxon = 0.5;
      for (const k of [0, 0.09, 0.18, 0.27]) note(2350, 0.35, 0.05, 'sine', k, 3890);
    }
    tKlaxon -= dt;
    va(N.gk.gain, 0, 0.02);
    return;
  }
  const k = KLAXONS[t] || KLAXONS.bus;
  N.k1.frequency.setTargetAtTime(k[0], X.currentTime, 0.004);
  N.k2.frequency.setTargetAtTime(k[1], X.currentTime, 0.004);
  va(N.gk.gain, appui ? k[2] : 0, appui ? 0.012 : 0.03);
}

// ── sons courts ──
function note(f, duree, vol, type = 'sine', retard = 0, f2 = 0) {
  if (!X) return;
  const t = X.currentTime + retard,
    g = gain(0);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vol, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0004, t + duree);
  for (const h of f2 ? [f, f2] : [f]) {
    const o = X.createOscillator();
    o.type = type;
    o.frequency.value = h;
    o.connect(g);
    o.start(t);
    o.stop(t + duree + 0.02);
  }
  setTimeout(() => g.disconnect(), (retard + duree) * 1000 + 200);
  return g;
}
const tic = v => {
  note(1900, 0.03, 0.05 * v, 'square');
  note(1350, 0.03, 0.04 * v, 'square', 0.36);
};
function choc(v) {
  if (!X || coupe) return;
  const t = X.currentTime,
    g = gain(0),
    o = X.createOscillator();
  g.gain.setValueAtTime(0.5 * v, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
  o.frequency.setValueAtTime(105, t);
  o.frequency.exponentialRampToValueAtTime(42, t + 0.22);
  o.connect(g);
  o.start(t);
  o.stop(t + 0.32);
  const gb = gain(0),
    fb = filtre('lowpass', 900, 0.4, gb),
    s = X.createBufferSource();
  gb.gain.setValueAtTime(0.5 * v, t);
  gb.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
  s.buffer = bruit;
  s.connect(fb);
  s.start(t, Math.random());
  s.stop(t + 0.2);
  setTimeout(() => {
    g.disconnect();
    gb.disconnect();
  }, 600);
}
// Entrée dans l'eau : souffle grave qui s'éclaircit.
function plouf(v) {
  if (!X || !N || coupe) return;
  const t = X.currentTime,
    g = gain(0),
    f = filtre('lowpass', 300, 0.6, g),
    s = X.createBufferSource();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.5 * v, t + 0.05);
  g.gain.exponentialRampToValueAtTime(0.001, t + 1.1);
  f.frequency.setValueAtTime(260, t);
  f.frequency.exponentialRampToValueAtTime(2600, t + 0.25);
  f.frequency.exponentialRampToValueAtTime(700, t + 1);
  s.buffer = bruit;
  s.connect(f);
  s.start(t, Math.random());
  s.stop(t + 1.15);
  setTimeout(() => g.disconnect(), 1400);
}
let tRoue = 0;
function roueLibre(v) {
  const t = X.currentTime;
  if (t < tRoue) return;
  tRoue = t + borne(0.55 / v, 0.035, 0.3);
  note(3400, 0.012, 0.012, 'square');
}
const joue = n => {
  if (!X || !N) return;
  if (n === 'choc') choc(0.4);
  else if (n === 'tic') tic(1);
  else if (n === 'bip') note(880, 0.15, 0.06);
};

// ── décor : oiseaux et cigales en campagne, vagues au bord de la mer ──
function ecouteLieu(J, S) {
  const M = J.monde,
    bas = S.mode === 'avion' ? borne(1 - (S.hauteurSol || 0) / 60, 0, 1) : 1,
    h = J.heure ?? 14;
  let eau = 0,
    vert = 0,
    sec = 0,
    n = 0;
  for (let k = 0; k < 8; k++)
    for (const r of [35, 110]) {
      const x = S.x + Math.cos(k * 0.785) * r,
        y = S.y + Math.sin(k * 0.785) * r,
        c = M.natureEn(x, y);
      n++;
      if (estEau(M, x, y)) eau += r < 50 ? 1.6 : 0.8;
      if ((c >= 1 && c <= 6) || c === 12 || c === 15) vert++;
      if (c === 1 || c === 4 || c === 6) sec++;
    }
  const jour = h > 6.2 && h < 20.5,
    mer = (S.z ?? 0) < 12 ? 1 : 0.35;
  lieu.eau = Math.min(1, eau / 9) * mer * bas;
  lieu.campagne = jour ? (vert / n) * bas : 0;
  lieu.cigales = h > 10 && h < 19.5 && (S.z ?? 0) < 700 ? (sec / n) * bas : 0;
}
function decor(J, S, dt, v) {
  tLieu -= dt;
  if (tLieu <= 0) {
    tLieu = 1.4;
    ecouteLieu(J, S);
  }
  const calme = borne(1.15 - v / 26, 0.12, 1),
    t = X.currentTime;
  va(N.gl.gain, lieu.eau * 0.26 * calme * (0.62 + 0.38 * Math.sin(t * 0.72) * Math.sin(t * 0.31 + 1)), 0.5);
  const c = lieu.cigales * 0.05 * calme * (0.75 + 0.25 * Math.sin(t * 0.9));
  va(N.gg.gain, c, 0.6);
  va(N.gLfo.gain, c * 0.9, 0.6);
  tOiseau -= dt;
  if (tOiseau > 0 || lieu.campagne < 0.12) return;
  tOiseau = 1.2 + (Math.random() * 5) / (0.3 + lieu.campagne);
  oiseau(0.028 * calme * (0.4 + lieu.campagne));
}
function oiseau(v) {
  const g = gain(0),
    o = X.createOscillator(),
    t0 = X.currentTime + 0.02,
    n = 2 + Math.floor(Math.random() * 5),
    base = 2500 + Math.random() * 1900,
    d = 0.07 + Math.random() * 0.08;
  let t = t0;
  o.connect(g);
  o.start(t0);
  for (let k = 0; k < n; k++) {
    const f = base * (1 + (Math.random() - 0.5) * 0.35);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(v, t + d * 0.25);
    g.gain.linearRampToValueAtTime(0, t + d);
    o.frequency.setValueAtTime(f, t);
    o.frequency.exponentialRampToValueAtTime(f * (Math.random() < 0.5 ? 1.35 : 0.72), t + d);
    t += d * (1.25 + Math.random() * 0.8);
  }
  o.stop(t + 0.05);
  setTimeout(() => g.disconnect(), (t - t0) * 1000 + 400);
}
