// Domaine Lointain et ciel : modèle physique du ciel calculé au processeur (diffusion simple de Rayleigh, de Mie et absorption par l'ozone,
// diffusion multiple approchée). Rend une petite image du ciel pour une hauteur de soleil donnée : 5 à 15 ms, refaite seulement quand l'heure change.
const RT = 6371e3,
  HR = 8000,
  HM = 1500,
  SOMMET = 60e3;
export const RAYLEIGH = [5.8e-6, 13.2e-6, 32.6e-6]; // 1/m, au niveau de la mer, pour 680, 550 et 440 nm
const OZONE = [0.65e-6, 1.88e-6, 0.085e-6];
export const NA = 48,
  NE = 48; // image du ciel : azimut depuis le soleil (0..pi) x hauteur (carré : précis à l'horizon)

const NT = 64; // altitudes de la table de transmission
const altitude = i => SOMMET * (i / (NT - 1)) ** 2,
  indice = h => Math.sqrt(Math.max(0, h) / SOMMET) * (NT - 1);
const ozone = h => Math.max(0, 1 - Math.abs(h - 25e3) / 15e3);

/** Lumière du soleil qui arrive à chaque altitude (0..1 par canal), pour un soleil à la hauteur `el`, courbure de la Terre comprise. */
function transmission(el, mie) {
  const T = new Float32Array(NT * 3),
    s = Math.sin(el),
    c = Math.cos(el);
  for (let i = 0; i < NT; i++) {
    const r = RT + altitude(i),
      b = r * s,
      bas = s < 0 ? r * c : 1e12;
    if (bas < RT + 200) continue; // le soleil est derrière la Terre
    const L = -b + Math.sqrt(b * b - r * r + (RT + SOMMET) ** 2),
      n = 40;
    let R = 0,
      M = 0,
      O = 0,
      avant = 0;
    for (let k = 1; k <= n; k++) {
      const t = L * (k / n) ** 2,
        m = (t + avant) / 2,
        dt = t - avant,
        h = Math.max(0, Math.sqrt(r * r + m * m + 2 * b * m) - RT);
      R += Math.exp(-h / HR) * dt;
      M += Math.exp(-h / HM) * dt;
      O += ozone(h) * dt;
      avant = t;
    }
    const douceur = s < 0 ? Math.min(1, (bas - RT - 200) / 8000) : 1; // passage progressif dans l'ombre de la Terre
    for (let k = 0; k < 3; k++) T[i * 3 + k] = Math.exp(-(RAYLEIGH[k] * R + mie * 1.1 * M + OZONE[k] * O)) * douceur;
  }
  return T;
}

const lit = (T, h, k) => {
  const x = indice(h),
    i = Math.min(NT - 2, x | 0),
    f = Math.min(1, x - i);
  return T[i * 3 + k] * (1 - f) + T[i * 3 + 3 + k] * f;
};

/** Ciel vu du sol. el : hauteur du soleil (radians), mie : poussières (1/m). Rend { image Float32 RGBA NA x NE, soleil [r,g,b], ambiance [r,g,b] }
    pour un soleil d'éclairement 1. L'image va de l'azimut du soleil (colonne 0) à l'opposé ; ligne = racine(hauteur / 90 degrés). */
export function calcule(el, mie) {
  const T = transmission(el, mie),
    im = new Float32Array(NA * NE * 4),
    H0 = 60,
    r0 = RT + H0,
    se = Math.sin(el),
    ce = Math.cos(el),
    g = 0.76,
    amb = [0, 0, 0];
  for (let j = 0; j < NE; j++) {
    const e = ((j / (NE - 1)) ** 2 * Math.PI) / 2,
      s = Math.sin(e),
      co = Math.cos(e),
      b = r0 * s,
      L = Math.min(-b + Math.sqrt(b * b - r0 * r0 + (RT + SOMMET) ** 2), 900e3);
    for (let i = 0; i < NA; i++) {
      const az = (i / (NA - 1)) * Math.PI,
        mu = s * se + co * ce * Math.cos(az),
        n = 26;
      const pR = 0.0597 * (1 + mu * mu),
        pM = (0.1194 * ((1 - g * g) * (1 + mu * mu))) / ((2 + g * g) * Math.pow(1 + g * g - 2 * g * mu, 1.5));
      const S = [0, 0, 0],
        tau = [0, 0, 0];
      let avant = 0;
      for (let k = 1; k <= n; k++) {
        const t = L * (k / n) ** 2.4,
          m = (t + avant) / 2,
          dt = t - avant,
          h = Math.max(0, Math.sqrt(r0 * r0 + m * m + 2 * b * m) - RT),
          dR = Math.exp(-h / HR),
          dM = Math.exp(-h / HM),
          dO = ozone(h);
        for (let q = 0; q < 3; q++) {
          const sR = RAYLEIGH[q] * dR,
            sM = mie * dM,
            ex = sR + sM * 1.1 + OZONE[q] * dO,
            A = Math.exp(-tau[q] - ex * dt * 0.5),
            lum = lit(T, h, q);
          // diffusion multiple : une part à peu près égale dans toutes les directions, plus forte là où l'air est dense
          S[q] += A * dt * (lum * (sR * pR + sM * pM) + (sR + sM) * 0.0796 * lum * (0.55 + 0.5 * dR) * 0.62);
          tau[q] += ex * dt;
        }
        avant = t;
      }
      const o = (j * NA + i) * 4;
      im[o] = S[0];
      im[o + 1] = S[1];
      im[o + 2] = S[2];
      im[o + 3] = 1;
      // éclairement du sol par le ciel : somme pondérée par le sinus de la hauteur
      const de = (Math.PI * j) / (NE - 1) ** 2,
        p = (s * co * de * (i === 0 || i === NA - 1 ? 0.5 : 1) * 2 * Math.PI) / (NA - 1);
      for (let q = 0; q < 3; q++) amb[q] += S[q] * p;
    }
  }
  return { image: im, soleil: [0, 1, 2].map(k => lit(T, 100, k)), ambiance: amb };
}

/** Lobe étroit autour du soleil, le même que dans brume.js : ((1 + cos) / 2) puissance 8. */
export const lobe = c => ((1 + c) / 2) ** 8;
/** Ajuste la couleur de l'horizon par A + B cos + C lobe(cos), cos = angle avec le soleil : ce que la brume utilise (voir brume.js). */
export function ajusteHorizon(im) {
  const j = Math.round(Math.sqrt(1.2 / 90) * (NE - 1)),
    M = [
      [0, 0, 0],
      [0, 0, 0],
      [0, 0, 0],
    ],
    V = [
      [0, 0, 0],
      [0, 0, 0],
      [0, 0, 0],
    ];
  for (let i = 0; i < NA; i++) {
    const c = Math.cos((i / (NA - 1)) * Math.PI),
      b = [1, c, lobe(c)];
    for (let p = 0; p < 3; p++)
      for (let q = 0; q < 3; q++) {
        M[p][q] += b[p] * b[q];
        V[p][q] += b[p] * im[(j * NA + i) * 4 + q];
      }
  }
  return resout(M, V);
}
function resout(M, V) {
  // élimination de Gauss 3 x 3
  for (let p = 0; p < 3; p++) {
    for (let r = 0; r < 3; r++)
      if (r !== p) {
        const f = M[r][p] / M[p][p];
        for (let c = 0; c < 3; c++) {
          M[r][c] -= f * M[p][c];
          V[r][c] -= f * V[p][c];
        }
      }
  }
  return V.map((v, p) => v.map(x => x / M[p][p]));
}

/** Position du soleil. Journée du jeu : lever vers 6 h 36, coucher vers 19 h 36, soleil haut à 13 h 06. Rend hauteur et azimut Lambert (0 = est, sens trigonométrique). */
export function soleil(heure) {
  const lat = (42.7 * Math.PI) / 180,
    dec = (8.05 * Math.PI) / 180,
    H = ((heure - 13.1) * Math.PI) / 12;
  const s = Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(H),
    el = Math.asin(s);
  const est = -Math.cos(dec) * Math.sin(H),
    nord = Math.cos(lat) * Math.sin(dec) - Math.sin(lat) * Math.cos(dec) * Math.cos(H);
  return { el, az: Math.atan2(nord, est) };
}
