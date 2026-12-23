// Le « fil » : trajectoire lisse que suit une voiture sur une suite d'arcs du réseau. Un point tous les 1,5 m, sur la bonne voie,
// avec cap, courbure et vitesses conseillées (autorisée, puis celles des allures Lièvre et Fusée). Sert au pilote automatique et au trafic.
// Aucun rendu : utilisable dans Node.
import { LIEVRE, FUSEE } from './allures.js';
export const DS = 1.5;
const MARGE = 40; // points ajoutés à chaque bout avant le lissage
const PI2 = 2 * Math.PI,
  tour = a => {
    a %= PI2;
    return a > Math.PI ? a - PI2 : a < -Math.PI ? a + PI2 : a;
  };

// ── voie suivie sur un arc : décalage à droite de l'axe et largeur de la voie, en m ──
// Mêmes règles que le marquage peint par v2/generateur/routes_marquage.py (nb_voies, _axe).
export function voie(R, a) {
  const e = a >> 1,
    w = R.larg[e] / 10,
    nat = R.nat[e],
    n = R.voies[e];
  if (R.sens[e] === 1) {
    // double sens : milieu de la moitié droite, sans mordre le bord
    if (n === 3 && w >= 8.5) return { dec: w / 3, file: w / 3 }; // trois voies : celle de droite
    const file = n >= 4 ? w / n : w / 2;
    return { dec: Math.max(0.25, Math.min(w / 2 - file / 2, w / 2 - 1.2)), file };
  }
  if (nat === 2) {
    // autoroute : 1 m à gauche, des voies de 3,5 m, le reste en bande d'arrêt d'urgence ; une chaussée resserrée perd des voies, pas de la largeur
    const files = Math.max(1, Math.min(3, n || 2, Math.floor((w - 1.7) / 3.5)));
    return { dec: 1 + (files - 0.5) * 3.5 - w / 2, file: 3.5, files };
  }
  const files = nat === 4 ? (w >= 7.5 ? 2 : 1) : w >= 6.2 ? Math.min(3, n || 1) : 1; // sens unique : file de droite
  return { dec: files > 1 ? w / 2 - w / (2 * files) : 0, file: w / files, files };
}

/** File de gauche là où il y en a une, sauf au bord d'une sortie ou d'un rétrécissement. */
function doublent(R, arcs, voies) {
  const large = arcs.map((a, k) => {
    const n = R.nat[a >> 1];
    return R.sens[a >> 1] !== 1 && (n === 2 || n === 1) && voies[k].files > 1;
  });
  arcs.forEach((a, k) => {
    if (large[k] && large[k - 1] !== false && large[k + 1] !== false) voies[k] = { ...voies[k], dec: voies[k].dec - voies[k].file, gauche: true };
  });
}
/** De combien la voie du fil est à déplacer vers la gauche, en m, depuis qu'un bloc a donné la largeur vraie de la chaussée. */
export function corrigeVoie(R, F, s) {
  const k = F.rang[Math.max(0, Math.min(F.n - 1, Math.round(s / DS)))],
    v = F.voies && F.voies[k],
    n = v && voie(R, F.arcs[k]);
  return v ? v.dec - (n.dec - (v.gauche && n.files > 1 ? n.file : 0)) : 0;
}

// ── vitesse raisonnable sur un arc, en m/s (limitation, largeur, nature) ──
export function vitesseArc(R, a) {
  const e = a >> 1,
    w = R.larg[e] / 10;
  let v = R.lim[e];
  if (R.nat[e] === 5) v = Math.min(v, 25);
  else if (R.nat[e] === 4) v = Math.min(v, 35);
  else if (R.nat[e] === 3) v = Math.min(v, 70);
  if (R.sens[e] === 1) v = Math.min(v, w < 3.6 ? 35 : w < 4.6 ? 50 : w < 5.6 ? 70 : 130);
  return v / 3.6;
}

// Noyau gaussien d'écart-type variable, appliqué deux fois (2G - G²) : adoucit les angles sans rétrécir les virages.
function lisse(v, sig, n) {
  const passe = src => {
    const r = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const s = sig[i] / DS,
        k = Math.min(Math.ceil(2.6 * s), i, n - 1 - i),
        r1 = Math.exp(-0.5 / (s * s)),
        r2 = r1 * r1;
      let sw = 1,
        sv = src[i],
        w = 1;
      // w = r1^(j²), de proche en proche : une seule exponentielle par point au lieu d'une trentaine
      for (let j = 1, q = r1; j <= k; j++, q *= r2) {
        w *= q;
        sw += 2 * w;
        sv += w * (src[i - j] + src[i + j]);
      }
      r[i] = sv / sw;
    }
    return r;
  };
  const g = passe(v),
    g2 = passe(g);
  for (let i = 0; i < n; i++) g[i] = 2 * g[i] - g2[i];
  return g;
}
const adoucit = (v, demi) => {
  const n = v.length,
    c = new Float64Array(n + 1),
    r = new Float32Array(n);
  for (let i = 0; i < n; i++) c[i + 1] = c[i] + v[i];
  for (let i = 0; i < n; i++) {
    const k = Math.min(demi, i, n - 1 - i);
    r[i] = (c[i + k + 1] - c[i - k]) / (2 * k + 1);
  }
  return r;
};

// Axe de la chaussée échantillonné tous les DS mètres : x, y et rang de l'arc
function axe(R, arcs, s0, s1) {
  const X = [],
    Y = [],
    K = [];
  let reste = 0,
    ax = 0,
    ay = 0,
    debut = true;
  const avance = (x, y, k) => {
    if (debut) {
      X.push(x);
      Y.push(y);
      K.push(k);
      ax = x;
      ay = y;
      debut = false;
      return;
    }
    const dx = x - ax,
      dy = y - ay,
      l = Math.hypot(dx, dy);
    if (l < 1e-6) return;
    let u = DS - reste;
    while (u <= l) {
      X.push(ax + (dx * u) / l);
      Y.push(ay + (dy * u) / l);
      K.push(k);
      u += DS;
    }
    reste = l - (u - DS);
    ax = x;
    ay = y;
  };
  arcs.forEach((a, k) => {
    const e = a >> 1,
      av = !(a & 1),
      D0 = R.D[e],
      D1 = R.D[e + 1] - 1,
      l = R.L[e],
      de = k === 0 ? (av ? s0 : l - s0) : 0,
      vers = k === arcs.length - 1 ? (av ? s1 : l - s1) : l;
    let c = 0;
    for (let q = 0; q <= D1 - D0; q++) {
      const i = av ? D0 + q : D1 - q,
        x = R.PX[i],
        y = R.PY[i];
      if (!q) {
        if (de <= 0) avance(x, y, k);
        continue;
      }
      const j = av ? i - 1 : i + 1,
        dx = x - R.PX[j],
        dy = y - R.PY[j],
        m = Math.hypot(dx, dy) || 1e-9;
      if (de > c && de < c + m) avance(R.PX[j] + (dx * (de - c)) / m, R.PY[j] + (dy * (de - c)) / m, k);
      if (vers < c + m) {
        if (vers > c) avance(R.PX[j] + (dx * (vers - c)) / m, R.PY[j] + (dy * (vers - c)) / m, k);
        break;
      }
      c += m;
      if (c >= de) avance(x, y, k);
    }
  });
  return { X, Y, K };
}

// Là où une route se dédouble (deux chaussées, îlot), les deux axes partent du même point : on serre à droite tant qu'ils sont trop proches,
// sinon on frôlerait les voitures d'en face. Renvoie, pour chaque arc, s'il commence ou finit par une telle fourche.
function fourches(R, arcs) {
  const enFace = (d, moi) => {
    const n = d & 1 ? R.B[d >> 1] : R.A[d >> 1];
    for (let k = R.S0[n]; k < R.S0[n + 1]; k++) {
      const b = R.S[k];
      if (b === d || b >> 1 === d >> 1 || R.sens[b >> 1] === 1 || R.ouvert[b] !== (moi ? 0 : 1)) continue;
      if (Math.abs(tour(R.capD[b] - R.capD[d])) < 0.65) return true;
    }
    return false;
  };
  return arcs.map(a => (R.sens[a >> 1] === 1 || R.nat[a >> 1] > 1 ? null : { debut: enFace(a, true), fin: enFace(a ^ 1, false) }));
}
function serreFourches(R, arcs, rang, dec) {
  const F = fourches(R, arcs),
    n = dec.length,
    voulu = d => (d < 14 ? 1 : Math.max(0, 1 - (d - 14) / 22));
  for (let i = 0; i < n; i++) {
    const f = F[rang[i]];
    if (!f) continue;
    for (let d = 0; f.debut && d < 25 && i - d >= 0; d++)
      if (rang[i - d] !== rang[i]) {
        dec[i] = Math.max(dec[i], voulu(d * DS));
        break;
      }
    for (let d = 0; f.fin && d < 25 && i + d < n; d++)
      if (rang[i + d] !== rang[i]) {
        dec[i] = Math.max(dec[i], voulu(d * DS));
        break;
      }
  }
}

// La route se rétrécit (fourche, îlot, sens séparés) : on se recentre avant d'y entrer, et on attend d'en être sorti pour se rabattre,
// pour que les roues ne mordent pas le bord.
function resteDedans(R, arcs, rang, dec) {
  const n = dec.length,
    W = 12,
    droite = Float64Array.from(rang, r => Math.max(0, R.larg[arcs[r] >> 1] / 20 - 1.05));
  for (let i = 1; i < n; i++) {
    if (droite[i] === droite[i - 1]) continue;
    const pas = droite[i] < droite[i - 1] ? -1 : 1,
      large = arcs[rang[pas < 0 ? i - 1 : i]] >> 1,
      etroit = Math.max(Math.min(droite[i], droite[i - 1]), R.sens[large] === 1 ? 1 : 0); // à double sens, on laisse la place à ceux d'en face
    for (let k = 0, j = pas < 0 ? i - 1 : i; k < W && j >= 0 && j < n; k++, j += pas) dec[j] = Math.min(dec[j], etroit);
  }
}

// Construit le fil. o : { s0, s1 : positions sur la première et la dernière arête, depuis A ; gare : se ranger à droite à la fin ;
// rapide : calcule aussi les vitesses du Lièvre et de la Fusée ; vmaxFusee (m/s) ; voie : autre décalage (piétons) }
export function construitFil(R, arcs, o) {
  const ax = axe(R, arcs, o.s0, o.s1),
    m = ax.X.length;
  if (m < 3) return null;
  const n = m + 2 * MARGE,
    x = new Float64Array(n),
    y = new Float64Array(n),
    rang = new Uint32Array(n);
  for (let i = 0; i < m; i++) {
    x[i + MARGE] = ax.X[i];
    y[i + MARGE] = ax.Y[i];
    rang[i + MARGE] = ax.K[i];
  }
  {
    const k = Math.min(4, m - 1),
      dx = (ax.X[k] - ax.X[0]) / k,
      dy = (ax.Y[k] - ax.Y[0]) / k,
      ex = (ax.X[m - 1] - ax.X[m - 1 - k]) / k,
      ey = (ax.Y[m - 1] - ax.Y[m - 1 - k]) / k;
    for (let i = 1; i <= MARGE; i++) {
      x[MARGE - i] = ax.X[0] - dx * i;
      y[MARGE - i] = ax.Y[0] - dy * i;
      const j = MARGE + m - 1 + i;
      x[j] = ax.X[m - 1] + ex * i;
      y[j] = ax.Y[m - 1] + ey * i;
      rang[j] = arcs.length - 1;
    }
  }

  // angle parcouru autour de chaque point, puis force du lissage : large sur les grandes routes droites, court dans les virages serrés
  const vir = new Float64Array(n + 1);
  for (let i = 1; i < n - 1; i++)
    vir[i + 1] = vir[i] + tour(Math.atan2(y[i + 1] - y[i], x[i + 1] - x[i]) - Math.atan2(y[i] - y[i - 1], x[i] - x[i - 1]));
  vir[n] = vir[n - 1];
  const voies = arcs.map(a => (o.voie ? o.voie(R, a) : voie(R, a)));
  if (o.gauche) doublent(R, arcs, voies);
  const base = arcs.map(a => {
    const e = a >> 1;
    return R.nat[e] === 4 ? 3.2 : R.lim[e] >= 110 ? 20 : R.nat[e] === 2 || R.nat[e] === 1 ? 14 : R.lim[e] >= 70 ? 8.5 : 6;
  });
  const sig = new Float64Array(n),
    W = 8;
  for (let i = 0; i < n; i++) {
    const t = vir[Math.min(n, i + W)] - vir[Math.max(0, i - W)],
      a = Math.abs(t),
      court = t < 0 ? 4.6 : 4.4,
      b = base[rang[i]];
    sig[i] = a < 0.2 ? b : Math.min(b, a > 1.1 ? court : 8 + ((court - 8) * (a - 0.2)) / 0.9);
  }
  for (let i = 1; i < n; i++) sig[i] = Math.min(sig[i], sig[i - 1] + 0.25 * DS);
  for (let i = n - 2; i >= 0; i--) sig[i] = Math.min(sig[i], sig[i + 1] + 0.25 * DS);
  const cx = lisse(x, sig, n),
    cy = lisse(y, sig, n);

  // décalage vers la voie de droite, changé en douceur
  let dec = new Float64Array(n);
  for (let i = 0; i < n; i++) dec[i] = voies[rang[i]].dec;
  if (!o.voie) {
    resteDedans(R, arcs, rang, dec);
    serreFourches(R, arcs, rang, dec);
  }
  if (o.gare) {
    const l = R.larg[arcs[arcs.length - 1] >> 1] / 20,
      g = Math.max(voies[arcs.length - 1].dec, l - 1.0);
    for (let i = Math.max(0, n - MARGE - Math.round(26 / DS)); i < n; i++) dec[i] = g;
  }
  dec = adoucit(adoucit(dec, 7), 7);
  const qx = new Float64Array(n),
    qy = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 1),
      b = Math.min(n - 1, i + 1),
      dx = cx[b] - cx[a],
      dy = cy[b] - cy[a],
      l = Math.hypot(dx, dy) || 1;
    qx[i] = cx[i] + (dy / l) * dec[i];
    qy[i] = cy[i] - (dx / l) * dec[i];
  }

  // trajectoire à pas constant, sans les marges
  const T = pasConstant(qx.subarray(MARGE, MARGE + m), qy.subarray(MARGE, MARGE + m), rang.subarray(MARGE, MARGE + m));
  if (T.x.length < 3) return null;
  const F = acheve(R, T, arcs, o);
  F.voies = o.voie ? null : voies;
  return F;
}
function pasConstant(x, y, k) {
  const T = { x: [x[0]], y: [y[0]], k: [k[0]] };
  let reste = 0;
  for (let i = 0; i < x.length - 1; i++) {
    const dx = x[i + 1] - x[i],
      dy = y[i + 1] - y[i],
      l = Math.hypot(dx, dy);
    let u = DS - reste;
    while (u <= l) {
      T.x.push(x[i] + (dx * u) / l);
      T.y.push(y[i] + (dy * u) / l);
      T.k.push(k[i + 1]);
      u += DS;
    }
    reste = l - (u - DS);
  }
  return T;
}
// Desserre les virages trop courts (rayon sous 5,5 m) : quelques passes de lissage, seulement là où il faut
function desserre(x, y) {
  const n = x.length,
    KMAX = 0.18;
  for (let p = 0; p < 40; p++) {
    let encore = false;
    const m = new Uint8Array(n);
    for (let i = 2; i < n - 2; i++) {
      const a = Math.atan2(y[i] - y[i - 2], x[i] - x[i - 2]),
        b = Math.atan2(y[i + 2] - y[i], x[i + 2] - x[i]);
      if (Math.abs(tour(b - a)) > KMAX * 2 * DS) {
        encore = true;
        for (let j = Math.max(1, i - 3); j <= Math.min(n - 2, i + 3); j++) m[j] = 1;
      }
    }
    if (!encore) return;
    const X = x.slice(),
      Y = y.slice();
    for (let i = 1; i < n - 1; i++)
      if (m[i]) {
        x[i] = (X[i - 1] + 2 * X[i] + X[i + 1]) / 4;
        y[i] = (Y[i - 1] + 2 * Y[i] + Y[i + 1]) / 4;
      }
  }
}
// Cap, courbure et vitesses d'une trajectoire
function acheve(R, T, arcs, o) {
  desserre(T.x, T.y);
  const N = T.x.length,
    F = {
      n: N,
      x: Float64Array.from(T.x),
      y: Float64Array.from(T.y),
      rang: Uint32Array.from(T.k),
      arcs,
      s0: o.s0,
      s1: o.s1,
      longueur: (N - 1) * DS,
      cap: new Float32Array(N),
      k: null,
      v: null,
      vr: null, // Lièvre
      vf: null, // Fusée
      arrets: [],
      cede: [],
      passages: [],
    };
  for (let i = 0; i < N; i++) {
    const a = Math.max(0, i - 1),
      b = Math.min(N - 1, i + 1);
    F.cap[i] = Math.atan2(F.y[b] - F.y[a], F.x[b] - F.x[a]);
  }
  const k = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const a = Math.max(0, i - 1),
      b = Math.min(N - 1, i + 1);
    k[i] = tour(F.cap[b] - F.cap[a]) / ((b - a) * DS);
  }
  F.k = adoucit(k, 1);
  F.u = new Float64Array(N);
  F.iu = new Float64Array(N);
  F.u[0] = F.cap[0];
  for (let i = 1; i < N; i++) {
    F.u[i] = F.u[i - 1] + tour(F.cap[i] - F.cap[i - 1]);
    F.iu[i] = F.iu[i - 1] + ((F.u[i] + F.u[i - 1]) * DS) / 2;
  } // cap déroulé et son intégrale
  vitesses(R, F, o);
  return F;
}
// Remplace le début du fil par un chemin lisse depuis la pose { x, y, cap } : rejoint la voie devant soi, fait demi-tour s'il le faut
export function raccorde(R, F, pose, o) {
  let best = null;
  for (const r of [5.5, 3.6]) {
    for (let s = 3; s <= Math.min(45, F.longueur - 3); s += 3) {
      const q = lit(F, s),
        d = dubins(pose.x, pose.y, pose.cap, q.x, q.y, q.cap, r);
      if (!d) continue;
      let tours = 0;
      for (const p of d.points) if (o.obstacle && o.obstacle(p[0], p[1])) tours++;
      const note = d.longueur * 1.25 - s + tours * 3 + (r < 5 ? 6 : 0);
      if (!best || note < best.note) best = { note, s, d };
    }
  }
  if (!best) return F;
  const i0 = Math.ceil(best.s / DS) + 1,
    P = best.d.points,
    x = P.map(p => p[0]),
    y = P.map(p => p[1]),
    k = P.map(() => 0);
  for (let i = i0; i < F.n; i++) {
    x.push(F.x[i]);
    y.push(F.y[i]);
    k.push(F.rang[i]);
  }
  const G = acheve(R, pasConstant(x, y, k), F.arcs, o);
  G.voies = F.voies;
  return G;
}

// ── vitesses conseillées ──
const A_LAT = 2.3; // accélération latérale confortable, en m/s²
function vitesses(R, F, o) {
  const N = F.n,
    v = new Float32Array(N),
    va = F.arcs.map(a => vitesseArc(R, a)),
    k2 = adoucit(F.k.map(Math.abs), 3);
  for (let i = 0; i < N; i++) v[i] = Math.min(va[F.rang[i]], Math.sqrt(A_LAT / Math.max(1e-5, k2[i], Math.abs(F.k[i]) * 0.8)));
  carrefours(R, F, v);
  if (o.gare !== false) v[N - 1] = 0;
  const limite = v.slice();
  F.v = profil(v, limite, vv => 2.0 / (1 + vv / 28), 1.8, 0.55);
  if (!o.rapide) return;
  const M = mesures(R, F);
  F.vr = accelere(R, F, o, va, limite, M, LIEVRE);
  F.vf = accelere(R, F, o, va, limite, M, { ...FUSEE, vmax: o.vmaxFusee || FUSEE.vmax });
}
// Vitesse d'une allure rapide, sans mal au coeur. Ce qui gêne, c'est la rotation de l'image : on borne celle de la caméra haute (camera_rapide.js), qui regarde
// le cap moyen sur une seconde et demie de route. L'accélération de côté est bornée aussi : sinon la voiture passerait une épingle à 250 km/h, l'arrière en travers.
// Dans les villages et les ronds-points, on ralentit assez pour voir les rues ; dès la sortie, on repart franchement.
const REGARD_AR = 0.4, // ce que voit la caméra rapide, en secondes de route derrière et devant la voiture
  REGARD_AV = 1.1;
/** Ce que les deux allures rapides regardent : la part de village, la courbure relevée sur le cap et sa moyenne sur quinze mètres. */
function mesures(R, F) {
  const N = F.n,
    T = F.u,
    village = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const e = F.arcs[F.rang[i]] >> 1;
    village[i] = R.drap[e] & 1 && R.lim[e] <= 50 ? 1 : 0;
  }
  const pli = F.k.map((_, i) => Math.abs(T[Math.min(N - 1, i + 1)] - T[Math.max(0, i - 1)]) / (2 * DS));
  return { ville: adoucit(village, 40), pli, k3: adoucit(pli, 5) };
}
function accelere(R, F, o, va, limite, { ville, pli, k3 }, A) {
  const N = F.n,
    r = new Float32Array(N),
    T = F.u,
    facteurs = F.arcs.map(a => {
      const e = a >> 1;
      return R.nat[e] === 4 ? A.rond : A.facteur * (R.sens[e] === 1 && R.larg[e] < 48 ? A.etroite : 1);
    });
  for (let i = 0; i < N; i++) {
    const k = F.rang[i],
      g = facteurs[k],
      fm = g + (Math.min(g, A.village) - g) * Math.min(1, ville[i] * 1.6),
      courbe = Math.max(1e-5, k3[i], pli[i] * 0.9),
      haut = Math.min(va[k] * fm, A.vmax, A.caisse / courbe, Math.sqrt(A.lateral / courbe));
    let v = haut;
    for (let q = 0; q < 4; q++) {
      const a = Math.max(0, i - Math.max(2, Math.round((v * REGARD_AR) / DS))),
        b = Math.min(N - 1, i + Math.max(2, Math.round((v * REGARD_AV) / DS))),
        c = Math.abs(T[b] - T[a]) / ((b - a) * DS);
      v = (v + Math.min(haut, A.image / Math.max(1e-5, c))) / 2;
    }
    r[i] = Math.max(v, Math.min(limite[i], 5));
  }
  if (o.gare !== false) r[N - 1] = 0;
  return profil(r, r.slice(), v => A.elan / (1 + v / 130), A.frein, 0.8);
}
// Passes avant et arrière (accélération et freinage bornés), puis adoucissement sur `tau` secondes
function profil(v, limite, acc, dec, tau) {
  const N = v.length;
  for (let i = N - 2; i >= 0; i--) v[i] = Math.min(v[i], Math.sqrt(v[i + 1] * v[i + 1] + 2 * dec * DS));
  for (let i = 1; i < N; i++) v[i] = Math.min(v[i], Math.sqrt(v[i - 1] * v[i - 1] + 2 * acc(v[i - 1]) * DS + (i === 1 ? 1e4 : 0)));
  const r = new Float32Array(N),
    c = new Float64Array(N + 1);
  for (let i = 0; i < N; i++) c[i + 1] = c[i] + v[i];
  for (let i = 0; i < N; i++) {
    const q = Math.min(Math.round((v[i] * tau) / DS), i, N - 1 - i);
    r[i] = Math.min((c[i + q + 1] - c[i - q]) / (2 * q + 1), limite[i] * 1.12 + 0.2);
  }
  return r;
}

// Ralentit avant les carrefours où l'on doit céder le passage, les ronds-points, les stops et les feux
function carrefours(R, F, v) {
  const N = F.n,
    { arcs } = F,
    borne = (i, vit, demi) => {
      for (let j = Math.max(0, i - demi); j <= Math.min(N - 1, i + demi); j++) v[j] = Math.min(v[j], vit);
    };
  const change = [];
  for (let i = 1; i < N; i++) if (F.rang[i] !== F.rang[i - 1]) change.push([i, F.rang[i]]);
  const croise = [];
  let vu = 0;
  for (const [i, k] of change) {
    for (let q = vu + 1; q <= k; q++) {
      const a = arcs[q - 1],
        b = arcs[q],
        noeud = a & 1 ? R.A[a >> 1] : R.B[a >> 1];
      if (R.degre[noeud] < 3) continue;
      croise.push(i);
      if (R.nat[b >> 1] === 4 && R.nat[a >> 1] !== 4) {
        borne(Math.max(0, i - 3), 5, 2);
        F.cede.push({ s: Math.max(0, i * DS - 5), x: R.X[noeud], y: R.Y[noeud], rond: true });
        continue;
      }
      if (R.nat[a >> 1] === 4 || (R.nat[b >> 1] >= 2 && R.nat[b >> 1] !== 5)) continue;
      let autre = 9,
        egal = false;
      for (let s = R.S0[noeud]; s < R.S0[noeud + 1]; s++) {
        const e = R.S[s] >> 1;
        if (e === a >> 1 || e === b >> 1 || R.nat[e] === 5) continue;
        if (R.imp[e] < autre) autre = R.imp[e];
        if (R.imp[e] === R.imp[a >> 1]) egal = true;
      }
      if (autre < R.imp[a >> 1]) {
        borne(Math.max(0, i - 3), 3.6, 1);
        F.cede.push({ s: Math.max(0, i * DS - 6), x: R.X[noeud], y: R.Y[noeud], rond: false });
      } else if (egal && R.imp[a >> 1] >= 4) borne(i, 9.5, 3);
    }
    vu = k;
  }
  if (!R.signaux.length) return;
  for (const s of signauxPres(R, F)) {
    // passage piéton peint : on ne s'y arrête que si quelqu'un traverse (trafic.js et pilote_voiture.js)
    if (s.type === 5) {
      F.passages.push({ s: s.s, x: s.x, y: s.y });
      continue;
    }
    // seulement ceux qui précèdent un carrefour, dans notre sens
    const c = croise.find(i => i * DS > s.s - 6);
    if (c === undefined || c * DS - s.s > 32) continue;
    const u = Math.min(s.s, c * DS - 7),
      i = Math.max(0, Math.round(u / DS));
    if (u < 4) continue;
    if (F.arrets.length && u - F.arrets[F.arrets.length - 1].s < 14) continue;
    F.arrets.push({ s: u, type: s.type, x: s.x, y: s.y });
    if (s.type === 1) borne(i, 1.1, 0);
    else if (s.type === 2) borne(i, 3.6, 1);
    else if (s.type === 0) borne(i, 11, 6);
  }
}
function signauxPres(R, F) {
  if (!R._sig) {
    R._sig = new Map();
    for (let i = 0; i < R.signaux.length; i += 3) {
      const k = Math.floor(R.signaux[i] / 50) * 1e6 + Math.floor(R.signaux[i + 1] / 50);
      if (!R._sig.has(k)) R._sig.set(k, []);
      R._sig.get(k).push(i);
    }
  }
  const vus = new Map();
  for (let i = 0; i < F.n; i += 2) {
    const ci = Math.floor(F.x[i] / 50),
      cj = Math.floor(F.y[i] / 50);
    for (let a = ci - 1; a <= ci + 1; a++)
      for (let b = cj - 1; b <= cj + 1; b++)
        for (const q of R._sig.get(a * 1e6 + b) || []) {
          const d = Math.hypot(R.signaux[q] - F.x[i], R.signaux[q + 1] - F.y[i]);
          if (d < 4.2 && (!vus.has(q) || d < vus.get(q).d))
            vus.set(q, { d, s: i * DS, type: R.signaux[q + 2], x: R.signaux[q], y: R.signaux[q + 1] });
        }
  }
  return [...vus.values()].sort((a, b) => a.s - b.s);
}

// ── lecture du fil ──
export function lit(F, s, r = {}) {
  const u = Math.max(0, Math.min(F.n - 1.001, s / DS)),
    i = u | 0,
    f = u - i,
    a = F.cap[i],
    d = tour(F.cap[i + 1] - a);
  r.i = i;
  r.x = F.x[i] + (F.x[i + 1] - F.x[i]) * f;
  r.y = F.y[i] + (F.y[i + 1] - F.y[i]) * f;
  r.cap = a + d * f;
  r.k = F.k[i] + (F.k[i + 1] - F.k[i]) * f;
  r.v = F.v[i] + (F.v[i + 1] - F.v[i]) * f;
  r.vr = F.vr ? F.vr[i] + (F.vr[i + 1] - F.vr[i]) * f : r.v;
  r.vf = F.vf ? F.vf[i] + (F.vf[i + 1] - F.vf[i]) * f : r.vr;
  r.arc = F.arcs[F.rang[i]];
  return r;
}
// Cap moyen du fil entre s0 et s1 (m) : varie toujours en douceur
export function capMoyen(F, s0, s1) {
  const I = s => {
    const u = Math.max(0, Math.min(F.n - 1.001, s / DS)),
      i = u | 0,
      f = u - i;
    return (
      F.iu[i] + (F.u[i] * f + ((F.u[i + 1] - F.u[i]) * f * f) / 2) * DS + (s < 0 ? s * F.u[0] : s > F.longueur ? (s - F.longueur) * F.u[F.n - 1] : 0)
    );
  };
  return (I(s1) - I(s0)) / (s1 - s0);
}
// Projection d'un point sur le fil, autour de s (fenêtre en m) : { s, d, lateral (gauche positif) }
export function projetteFil(F, x, y, s, fenetre = 60) {
  let best = Infinity,
    bi = 0;
  const a = Math.max(0, Math.floor((s - fenetre) / DS)),
    b = Math.min(F.n - 1, Math.ceil((s + fenetre) / DS));
  for (let i = a; i <= b; i++) {
    const d = (F.x[i] - x) ** 2 + (F.y[i] - y) ** 2;
    if (d < best) {
      best = d;
      bi = i;
    }
  }
  const c = Math.cos(F.cap[bi]),
    q = Math.sin(F.cap[bi]),
    dx = x - F.x[bi],
    dy = y - F.y[bi];
  return { s: bi * DS + dx * c + dy * q, d: Math.sqrt(best), lateral: -dx * q + dy * c, cap: F.cap[bi] };
}

// ── raccord : chemin de Dubins (arcs de rayon r et droites) d'une pose à une autre, pour rejoindre la route depuis n'importe où ──
export function dubins(x0, y0, c0, x1, y1, c1, r) {
  const dx = (x1 - x0) / r,
    dy = (y1 - y0) / r,
    D = Math.hypot(dx, dy),
    th = Math.atan2(dy, dx),
    m = a => ((a % PI2) + PI2) % PI2,
    a = m(c0 - th),
    b = m(c1 - th),
    sa = Math.sin(a),
    sb = Math.sin(b),
    ca = Math.cos(a),
    cb = Math.cos(b),
    cab = Math.cos(a - b),
    C = [];
  let p = 2 + D * D - 2 * cab + 2 * D * (sa - sb);
  if (p >= 0) {
    const t = Math.atan2(cb - ca, D + sa - sb);
    C.push(['L', m(-a + t), 'S', Math.sqrt(p), 'L', m(b - t)]);
  }
  p = 2 + D * D - 2 * cab + 2 * D * (sb - sa);
  if (p >= 0) {
    const t = Math.atan2(ca - cb, D - sa + sb);
    C.push(['R', m(a - t), 'S', Math.sqrt(p), 'R', m(-b + t)]);
  }
  p = -2 + D * D + 2 * cab + 2 * D * (sa + sb);
  if (p >= 0) {
    const q = Math.sqrt(p),
      t = Math.atan2(-ca - cb, D + sa + sb) - Math.atan2(-2, q);
    C.push(['L', m(-a + t), 'S', q, 'R', m(-b + t)]);
  }
  p = D * D - 2 + 2 * cab - 2 * D * (sa + sb);
  if (p >= 0) {
    const q = Math.sqrt(p),
      t = Math.atan2(ca + cb, D - sa - sb) - Math.atan2(2, q);
    C.push(['R', m(a - t), 'S', q, 'L', m(b - t)]);
  }
  let q = (6 - D * D + 2 * cab + 2 * D * (sa - sb)) / 8;
  if (Math.abs(q) <= 1) {
    const u = m(PI2 - Math.acos(q)),
      t = m(a - Math.atan2(ca - cb, D - sa + sb) + u / 2);
    C.push(['R', t, 'L', u, 'R', m(a - b - t + u)]);
  }
  q = (6 - D * D + 2 * cab + 2 * D * (sb - sa)) / 8;
  if (Math.abs(q) <= 1) {
    const u = m(PI2 - Math.acos(q)),
      t = m(-a + Math.atan2(-ca + cb, D + sa - sb) + u / 2);
    C.push(['L', t, 'R', u, 'L', m(b - a - t + u)]);
  }
  let best = null,
    lb = Infinity;
  for (const c of C) {
    const l = c[1] + c[3] + c[5];
    if (l < lb) {
      lb = l;
      best = c;
    }
  }
  if (!best) return null;
  const P = [[x0, y0]];
  let x = x0,
    y = y0,
    c = c0;
  for (let k = 0; k < 6; k += 2) {
    let reste = best[k + 1] * r;
    while (reste > 1e-6) {
      const l = Math.min(0.5, reste),
        w = best[k] === 'L' ? l / r : best[k] === 'R' ? -l / r : 0;
      x += Math.cos(c + w / 2) * l;
      y += Math.sin(c + w / 2) * l;
      c += w;
      reste -= l;
      P.push([x, y]);
    }
  }
  return { points: P, longueur: lb * r };
}
