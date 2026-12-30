// Propagation d'un feu de végétation. Aucune image ici : tourne dans un travailleur du navigateur et dans Node (essais).
// - vitesse et intensité du feu de surface : Rothermel (1972) avec les corrections d'Albini (1976), écriture d'Andrews (2018, RMRS-GTR-371) ;
// - combustibles : modèles standard de Scott et Burgan (2005, RMRS-GTR-153), choisis par peuplement (combustibles.js) ;
// - forme elliptique : Anderson (1983) ; feu de cimes : seuil de Van Wagner (1977), vitesse de Cruz, Alexander et Wakimoto (2005) ;
// - front : temps minimal de parcours sur la grille (Finney 2002), par l'algorithme de Dijkstra sur 56 directions.
const LB = 4.8824276, // kg/m² par lb/ft²
  FT = 0.3048,
  TA = 0.0459137; // lb/ft² par « short ton » à l'acre

/** Modèle de combustible, unités d'origine : charges en t/acre [1 h, 10 h, 100 h, herbe vivante, bois vivant], surface/volume en 1/ft [1 h, herbe, bois], épaisseur en ft, humidité d'extinction en %, herbe qui sèche. */
export const MODELES = {
  GR1: { w: [0.1, 0, 0, 0.3, 0], s: [2200, 2000, 9999], d: 0.4, mx: 15, dyn: 1 },
  GR2: { w: [0.1, 0, 0, 1.0, 0], s: [2000, 1800, 9999], d: 1.0, mx: 15, dyn: 1 },
  GR4: { w: [0.25, 0, 0, 1.9, 0], s: [2000, 1800, 9999], d: 2.0, mx: 15, dyn: 1 },
  GS1: { w: [0.2, 0, 0, 0.5, 0.65], s: [2000, 1800, 1800], d: 0.9, mx: 15, dyn: 1 },
  GS2: { w: [0.5, 0.5, 0, 0.6, 1.0], s: [2000, 1800, 1800], d: 1.5, mx: 15, dyn: 1 },
  SH2: { w: [1.35, 2.4, 0.75, 0, 3.85], s: [2000, 9999, 1600], d: 1.0, mx: 15, dyn: 0 },
  SH5: { w: [3.6, 2.1, 0, 0, 2.9], s: [750, 9999, 1600], d: 6.0, mx: 15, dyn: 0 },
  SH7: { w: [3.5, 5.3, 2.2, 0, 3.4], s: [750, 9999, 1600], d: 6.0, mx: 15, dyn: 0 },
  TU1: { w: [0.2, 0.9, 1.5, 0.2, 0.9], s: [2000, 1800, 1600], d: 0.6, mx: 20, dyn: 1 },
  TU5: { w: [4.0, 4.0, 3.0, 0, 3.0], s: [1500, 9999, 750], d: 1.0, mx: 25, dyn: 0 },
  TL2: { w: [1.4, 2.3, 2.2, 0, 0], s: [2000, 9999, 9999], d: 0.2, mx: 25, dyn: 0 },
  TL3: { w: [0.5, 2.2, 2.8, 0, 0], s: [2000, 9999, 9999], d: 0.3, mx: 20, dyn: 0 },
  TL6: { w: [2.4, 1.2, 1.2, 0, 0], s: [2000, 9999, 9999], d: 0.3, mx: 25, dyn: 0 },
  TL8: { w: [5.8, 1.4, 1.1, 0, 0], s: [1800, 9999, 9999], d: 0.3, mx: 35, dyn: 0 },
  TL9: { w: [6.65, 3.3, 4.15, 0, 0], s: [1800, 9999, 1600], d: 0.6, mx: 35, dyn: 0 },
  GS4: { w: [1.9, 0.3, 0.1, 3.4, 7.1], s: [1800, 1600, 1600], d: 2.1, mx: 40, dyn: 1 }, // sert au test officiel de Behave
};
// Modèles portugais et français de Behave (Fernandes 2009 et autres), en unités métriques : charges en t/ha [1 h, 10 h, 100 h, herbe, bois], finesse en 1/m, épaisseur en m, extinction en %, chaleur en kJ/kg.
// Valeurs : etude/incendie-modele.md, partie 3.11.
const M = (w, s, d, mx, q, qv = q) => ({ w: w.map(x => x / 2.2417), s: s.map(x => (x ? x / 3.28084 : 9999)), d: d / FT, mx, q: q / 2.326, qv: qv / 2.326, dyn: 1 });
Object.assign(MODELES, {
  VMMb: M([4, 0.5, 0, 0, 7], [3000, 0, 3000], 0.9, 20, 20500),
  VMMa: M([6, 4, 0, 0, 13], [2500, 0, 3000], 1.7, 24, 20500),
  VMAb: M([6, 0.5, 0, 0, 7.5], [4500, 0, 4500], 0.5, 35, 21000),
  VMAa: M([9.5, 2.5, 0, 0, 14.5], [3500, 0, 4000], 1.05, 35, 21000),
  VMH: M([1, 1, 0, 1.5, 5.5], [4500, 8500, 4000], 0.55, 25, 19500),
  VHa: M([0.5, 0.1, 0, 2.5, 0.3], [4000, 6000, 4000], 0.6, 24, 19000),
  MESC: M([5.65, 1.5, 0.48, 0, 7.89], [5000, 0, 5500], 0.5, 27, 20500),
  MCAD: M([4.54, 1.87, 0.61, 0, 9.08], [6000, 0, 5000], 0.63, 30, 20000),
  MPIN: M([7.21, 3, 0, 0, 6.89], [5500, 0, 6000], 0.5, 40, 20500, 21500),
  FFOL: M([2.67, 1.27, 0.69, 0, 1.16], [4500, 0, 5000], 0.15, 25, 20500),
  FPIN: M([6.5, 1.5, 0, 0, 0], [5500, 0, 0], 0.1, 45, 20500),
  FRAC: M([3.75, 2, 1, 0, 1.18], [6500, 0, 4500], 0.05, 28, 20500),
  QsOL: M([1.28, 2.52, 0, 0, 1], [5304, 0, 5304], 0.5, 32, 20390),
});
const SURF = s => (s >= 1200 ? 1 : s >= 192 ? 2 : s >= 96 ? 3 : s >= 48 ? 4 : s >= 16 ? 5 : 6);

/** Tout ce qui ne dépend ni du vent ni de la pente. mort1, mort10, mort100, herbe, bois : humidités en % du poids sec. */
export function prepare(nom, H) {
  const m = MODELES[nom],
    [w1, w10, w100, wh, ww] = m.w,
    sec = m.dyn ? Math.min(1, Math.max(0, (120 - H.herbe) / 90)) : 0; // part de l'herbe déjà sèche (Scott et Burgan : 0 à 120 %, 1 à 30 %)
  const mortes = [
      [w1, m.s[0], H.mort1],
      [w10, 109, H.mort10],
      [w100, 30, H.mort100],
      [wh * sec, m.s[1], H.mort1],
    ],
    vives = [
      [wh * (1 - sec), m.s[1], H.herbe],
      [ww, m.s[2], H.bois],
    ],
    cat = [mortes, vives].map(L => L.filter(q => q[0] > 0).map(([t, s, h]) => ({ w: t * TA, s, m: h / 100, a: (s * t * TA) / 32 })));
  const At = cat.map(L => L.reduce((x, q) => x + q.a, 0)),
    AT = At[0] + At[1],
    f = At.map(a => a / AT),
    moyenne = g => cat.reduce((x, L, i) => x + (At[i] ? f[i] * L.reduce((y, q) => y + (q.a / At[i]) * g(q), 0) : 0), 0);
  const sigma = moyenne(q => q.s),
    masse = [...cat[0], ...cat[1]].reduce((x, q) => x + q.w, 0) / m.d,
    beta = masse / 32,
    opt = 3.348 * sigma ** -0.8189,
    rel = beta / opt;
  const gmax = sigma ** 1.5 / (495 + 0.0594 * sigma ** 1.5),
    A = 133 * sigma ** -0.7913,
    gamma = gmax * rel ** A * Math.exp(A * (1 - rel));
  // charge nette : pondérée par classe de finesse (Albini)
  const net = i =>
    cat[i].reduce((x, q) => {
      const g = cat[i].filter(p => SURF(p.s) === SURF(q.s)).reduce((y, p) => y + p.a / At[i], 0);
      return x + g * q.w * (1 - 0.0555);
    }, 0);
  const amorti = r => (r >= 1 ? 0 : Math.max(0, 1 - 2.59 * r + 5.11 * r * r - 3.52 * r ** 3)),
    humid = i => cat[i].reduce((x, q) => x + (q.a / At[i]) * q.m, 0);
  const mxm = m.mx / 100;
  let IR = At[0] ? net(0) * (m.q || 8000) * amorti(humid(0) / mxm) : 0;
  if (At[1]) {
    const fin = cat[0].reduce((x, q) => x + q.w * Math.exp(-138 / q.s), 0),
      W = fin / cat[1].reduce((x, q) => x + q.w * Math.exp(-500 / q.s), 0),
      mf = cat[0].reduce((x, q) => x + q.w * q.m * Math.exp(-138 / q.s), 0) / fin,
      mxv = Math.max(mxm, 2.9 * W * (1 - mf / mxm) - 0.226);
    IR += net(1) * (m.qv || 8000) * amorti(humid(1) / mxv);
  }
  IR *= gamma * 0.174 * 0.01 ** -0.19; // Btu/ft²/min
  const xi = Math.exp((0.792 + 0.681 * Math.sqrt(sigma)) * (beta + 0.1)) / (192 + 0.2595 * sigma),
    puits = masse * moyenne(q => Math.exp(-138 / q.s) * (250 + 1116 * q.m));
  return {
    nom,
    R0: (IR * xi) / puits, // ft/min
    C: 7.47 * Math.exp(-0.133 * sigma ** 0.55) * rel ** -(0.715 * Math.exp(-3.59e-4 * sigma)),
    B: 0.02526 * sigma ** 0.54,
    P: 5.275 * beta ** -0.3,
    chaleur: (IR * 384) / sigma, // Btu/ft² : chaleur libérée par le front (durée de résidence d'Anderson)
    IR,
    d: m.d,
  };
}

/** Vent à mi-flamme d'après le vent à 10 m (m/s) : 20 pieds = 10 m / 1,15 ; à découvert, Andrews (2012) selon l'épaisseur du combustible ; sous couvert, facteur fixe. */
export const abri = (epaisseur, couvert) => (couvert ? couvert : 1.83 / Math.log((20 + 0.36 * epaisseur) / (0.13 * epaisseur))) / 1.15;
/** Facteur de vent sous des arbres (Albini et Baughman 1979) : part du sol couverte, hauteur en m, longueur de cime rapportée à la hauteur. */
export const sousCouvert = (part, hauteur, cime = 0.5) => {
  const H = hauteur / FT,
    f = (part * cime) / 3;
  return f < 0.05 || H < 6 ? 0 : 0.555 / (Math.sqrt(f * H) * Math.log((20 + 0.36 * H) / (0.13 * H)));
};

/**
 * Feu d'une case. vent10 en m/s, versX, versY : direction où il souffle ; gx, gy : pente du terrain (dz/dx, dz/dy).
 * cime : { base (m), densite (kg/m³), humidite (%) } ou null. Rend vitesse maximale (m/s), cap, excentricité, intensité (kW/m), flamme (m), type 0 surface, 1 torches, 2 cimes.
 */
export function comportement(p, vent10, versX, versY, gx, gy, couvert, cime, mort1, r = {}) {
  const U = vent10 * abri(p.d, couvert) * 196.850394, // ft/min
    fw = U > 0 ? p.C * U ** p.B : 0,
    tan2 = gx * gx + gy * gy,
    g = Math.sqrt(tan2),
    fs = p.P * Math.min(tan2, 1.5); // au-delà de 50 degrés la formule n'est plus établie
  let x = fw * versX + (g ? (fs * gx) / g : 0),
    y = fw * versY + (g ? (fs * gy) / g : 0),
    phi = Math.hypot(x, y);
  let R = p.R0 * (1 + phi); // ft/min
  // vent équivalent à la pente et au vent réunis : il donne la forme de l'ellipse
  const Ue = phi > 0 ? (phi / p.C) ** (1 / p.B) / 196.850394 : 0; // m/s (Finney 1998, éq. 13)
  let lb = Math.min(8, Math.max(1, 0.936 * Math.exp(0.2566 * Ue) + 0.461 * Math.exp(-0.1548 * Ue) - 0.397)),
    v = (R * FT) / 60,
    I = (p.chaleur * R) / 60 * 3.4613, // kW/m
    type = 0;
  if (cime) {
    const I0 = (0.01 * cime.base * (460 + 25.9 * cime.humidite)) ** 1.5;
    if (I > I0) {
      const km = Math.max(vent10 * 3.6, 1),
        actif = (11.02 * km ** 0.9 * cime.densite ** 0.19 * Math.exp(-0.17 * mort1)) / 60, // m/s
        cac = (actif * 60 * cime.densite) / 3;
      type = cac >= 1 ? 2 : 1;
      const vc = type === 2 ? actif : actif * Math.exp(-cac);
      v = Math.max(v, vc);
      I = Math.max(I, 18000 * cime.charge * v * (type === 2 ? 1 : 0.4) + I);
      lb = Math.max(lb, Math.min(8, 1 + 0.125 * km * 0.6214)); // Rothermel (1991) : 1 + 0,125 U (mi/h)
    }
  }
  r.v = v;
  r.x = phi > 0 ? x / phi : 1;
  r.y = phi > 0 ? y / phi : 0;
  r.e = Math.sqrt(lb * lb - 1) / lb;
  r.I = I;
  r.L = 0.0775 * I ** 0.46; // longueur de flamme de Byram (1959), m
  r.type = type;
  return r;
}

/** Directions de parcours : 56 vecteurs, du voisin direct aux cavaliers longs. Il en faut autant pour qu'une ellipse étroite (vent fort) garde sa vraie surface. Chacun porte les cases traversées. */
const VECTEURS = [[1, 0], [1, 1], [2, 1], [3, 1], [3, 2], [4, 1], [5, 2], [6, 1]].flatMap(([a, b]) => {
  const S = new Map();
  for (const [x, y] of [[a, b], [b, a]]) for (const sx of [1, -1]) for (const sy of [1, -1]) S.set(x * sx + '/' + y * sy, [x * sx, y * sy]);
  return [...S.values()].map(([x, y]) => {
    const n = Math.max(Math.abs(x), Math.abs(y));
    return { a: x, b: y, l: Math.hypot(x, y), par: Array.from({ length: n - 1 }, (_, i) => [Math.round((x * (i + 1)) / n), Math.round((y * (i + 1)) / n)]) };
  });
});

/**
 * Heure d'arrivée du front dans chaque case, en secondes. o : { nx, ny, dx, v, ux, uy, e, I (par case), departs : [k], tmax, saut (cases franchissables sans combustible), seuilSaut (kW/m), mur : cases que rien ne franchit }
 * Une case où v = 0 ne brûle pas. Rend { t : Float32Array (Infinity : jamais), ordre }.
 */
export function front(o) {
  const { nx, ny, dx, v, ux, uy, e, I, tmax } = o,
    N = nx * ny,
    t = new Float32Array(N).fill(Infinity),
    fini = new Uint8Array(N);
  let tas = new Int32Array(1024),
    n = 0;
  const pousse = k => {
    if (n === tas.length) {
      const b = new Int32Array(n * 2);
      b.set(tas);
      tas = b;
      cle2();
    }
    let i = n++;
    const a = t[k];
    while (i) {
      const p = (i - 1) >> 1;
      if (val[p] <= a) break;
      tas[i] = tas[p];
      val[i] = val[p];
      i = p;
    }
    tas[i] = k;
    val[i] = a;
  };
  let val = new Float32Array(1024);
  const cle2 = () => {
    const b = new Float32Array(tas.length);
    b.set(val);
    val = b;
  };
  const tire = () => {
    const r = tas[0],
      a = val[--n],
      k = tas[n];
    let i = 0;
    for (;;) {
      let c = 2 * i + 1;
      if (c >= n) break;
      if (c + 1 < n && val[c + 1] < val[c]) c++;
      if (val[c] >= a) break;
      tas[i] = tas[c];
      val[i] = val[c];
      i = c;
    }
    tas[i] = k;
    val[i] = a;
    return r;
  };
  const vers = (k, a, b, l) => {
    // vitesse dans une direction : ellipse dont le départ est un foyer
    const c = (a * ux[k] + b * uy[k]) / l;
    return (v[k] * (1 - e[k])) / (1 - e[k] * c);
  };
  // suite d'un calcul précédent (le vent a tourné) : le front repart de sa lisière à l'heure du changement
  const t0 = o.t0 || 0;
  if (o.avant) {
    t.set(o.avant);
    for (let k = 0; k < N; k++) if (t[k] < Infinity) fini[k] = 1;
  }
  const depart = new Set(o.departs);
  if (o.avant)
    for (let k = nx; k < N - nx; k++)
      if (fini[k] && (!fini[k + 1] || !fini[k - 1] || !fini[k + nx] || !fini[k - nx])) depart.add(k);
  const vrai = new Map();
  for (const k of depart)
    if (v[k] > 0) {
      if (o.avant && t[k] < t0) vrai.set(k, t[k]);
      t[k] = t0;
      fini[k] = 0;
      pousse(k);
    }
  while (n) {
    const k = tire();
    if (fini[k]) continue;
    fini[k] = 1;
    if (t[k] > tmax) {
      t[k] = Infinity;
      continue;
    }
    const j = (k / nx) | 0,
      i = k - j * nx;
    for (const V of VECTEURS) {
      const { a, b, l } = V;
      let x = i + a,
        y = j + b;
      if (x < 0 || y < 0 || x >= nx || y >= ny) continue;
      let m = y * nx + x,
        pas = 1;
      if (!(v[m] > 0)) {
        // brandons : le front franchit une coupure sans combustible, sous le vent, si l'intensité suffit
        if (l > 1.5 || !o.saut || !(I[k] > o.seuilSaut) || a * ux[k] + b * uy[k] < 0.7 * l) continue;
        while (!(v[m] > 0) && !o.mur?.[m] && pas * l < o.saut) {
          x += a;
          y += b;
          pas++;
          if (x < 0 || y < 0 || x >= nx || y >= ny) break;
          m = y * nx + x;
        }
        if (x < 0 || y < 0 || x >= nx || y >= ny || !(v[m] > 0)) continue;
      }
      if (fini[m]) continue;
      // lenteur moyenne sur les cases traversées ; une case qui ne brûle pas arrête le parcours
      let s = 0.5 / vers(k, a, b, l) + 0.5 / vers(m, a, b, l),
        ok = true;
      for (const [p, q] of V.par) {
        const c = (j + q) * nx + i + p;
        if (!(v[c] > 0)) {
          ok = false;
          break;
        }
        s += 1 / vers(c, a, b, l);
      }
      if (!ok) continue;
      const h = t[k] + (s / (V.par.length + 1)) * l * pas * dx;
      if (h < t[m] && h <= tmax) {
        t[m] = h;
        pousse(m);
      }
    }
  }
  for (const [k, a] of vrai) t[k] = a;
  return { t };
}
