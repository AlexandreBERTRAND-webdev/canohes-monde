// Carrosseries des véhicules routiers. Chaque fonction remplit une Piece « caisse » et rend { P, roues, sieges... } ; origine au centre de gravité, au sol.
import * as THREE from 'three';
import {
  Piece,
  courbe,
  entre,
  mele,
  doux,
  coqueVoiture,
  habitacle,
  coqueHaute,
  colleBout,
  colleFlanc,
  colleAngle,
  passageRoue,
  roue,
} from './forge.js';

const unique = T => [...new Set(T.map(v => +v.toFixed(3)))].sort((a, b) => a - b);

// Personnage : tête, casquette, torse, bras vers le volant. x, y, z : assise ; vol : centre du volant.
export function conducteur(P, x, y, z, vol, { habit = 'habit', couvre = 'casquette', e = 1 } = {}) {
  const t = y + 0.62 * e;
  P.sphere(habit, 0.2 * e, [x, y + 0.27 * e, z], [0.72, 1.35, 1.05], 12, 8);
  P.cylindre('peau', 0.05 * e, 0.055 * e, 0.12 * e, [x + 0.01, t - 0.09 * e, z], [0, 0, 0], 8);
  P.sphere('peau', 0.112 * e, [x + 0.02, t + 0.04 * e, z], [0.98, 1.14, 0.9], 14, 9);
  for (const s of [1, -1]) {
    P.sphere('noirmat', 0.0135 * e, [x + 0.118 * e, t + 0.055 * e, z + s * 0.04 * e], [1, 1.2, 1], 6, 5);
    P.sphere('peau', 0.024 * e, [x + 0.01, t + 0.03 * e, z + s * 0.103 * e], [1, 1.4, 0.6], 6, 5);
  }
  P.sphere('peau', 0.02 * e, [x + 0.128 * e, t + 0.02 * e, z], [1, 1, 1], 6, 5);
  P.boite('rouge', 0.012 * e, 0.012 * e, 0.05 * e, [x + 0.118 * e, t - 0.025 * e, z], [0, 0, 0], 0.005, 1);
  if (couvre === 'casque') {
    P.pose('peinture', new THREE.SphereGeometry(0.15 * e, 18, 12, 0, 6.29, 0, 1.9), [x, t + 0.045 * e, z], [0, 0, 0.12]);
    P.pose('verrefonce', new THREE.SphereGeometry(0.153 * e, 14, 8, 2.1, 2.1, 0.95, 0.75), [x + 0.004, t + 0.045 * e, z]);
  } else {
    P.pose('cheveux', new THREE.SphereGeometry(0.118 * e, 14, 8, 0, 6.29, 0, 1.75), [x - 0.008, t + 0.05 * e, z], [0, 0, 0.35], [1, 1.12, 0.95]);
    if (couvre) {
      P.pose(couvre, new THREE.SphereGeometry(0.123 * e, 14, 6, 0, 6.29, 0, 1.45), [x + 0.004, t + 0.075 * e, z], [0, 0, -0.05]);
      P.boite(couvre, 0.12 * e, 0.014 * e, 0.15 * e, [x + 0.15 * e, t + 0.09 * e, z], [0, 0, -0.1], 0.006, 1);
    }
  }
  if (vol)
    for (const s of [1, -1]) {
      const m = [vol[0] - 0.02, vol[1] + 0.03, z + s * 0.14 * e],
        ep = [x + 0.02, y + 0.42 * e, z + s * 0.19 * e],
        c = [mele(ep[0], m[0], 0.45), Math.min(ep[1], m[1]) - 0.06, z + s * 0.24 * e];
      P.tube(habit, [ep, c, m], 0.046 * e, 7, 6);
      P.sphere('peau', 0.05 * e, m, [1, 1, 1], 8, 6);
    }
}
const volant = (P, x, y, z, r = 0.17, inc = 1.15) => {
  P.pose('noirmat', new THREE.TorusGeometry(r, 0.016, 8, 24), [x, y, z], [0, Math.PI / 2, inc - Math.PI / 2]);
  P.boite('noirmat', 0.02, 0.05, r * 1.9, [x, y, z], [0, 0, 0.35], 0.01, 1);
};

// ── voitures : citadine, berline, police ──
// L'arrière est ce que l'enfant voit le plus : feux à barre lumineuse, coffre découpé, bouclier, becquet, troisième feu, essuie-glace, sortie d'échappement.
function arriere(P, S, o, { x0, df, T }) {
  const pou = S.poupe,
    [s0, s1] = o.feu.s,
    [z0, z1] = o.feu.z,
    h = z1 - z0,
    trait = (y, z, dec = 0.005) => colleBout(P, 'noirmat', pou, y, z, -1, { dec, ny: 1, nz: 6 }),
    ligne = (y, z, m = 'noirmat', dec = 0.005) => colleBout(P, m, pou, [-y, y], z, -1, { miroir: false, dec, ny: 14, nz: 1 });
  // optique : fond rouge sombre, barre du haut et retour vertical allumés, clignotant et recul dessous
  colleAngle(P, 'noir', S, -1, [s0 - 0.01, s1 + 0.012], [z0 - 0.01, z1 + 0.01], { dec: 0.004, effile: 0.35, n: 11 });
  colleAngle(P, 'feufond', S, -1, [s0, s1], [z0, z1], { dec: 0.009, effile: 0.35, n: 11 });
  colleAngle(P, 'lueurstop', S, -1, [s0 + 0.014, s1 - 0.05], [z1 - h * 0.34, z1 - h * 0.12], { dec: 0.014, nz: 1, n: 9, effile: 0.2 });
  colleAngle(P, 'lueurstop', S, -1, [s0 + 0.014, s0 + 0.05], [z0 + h * 0.12, z1 - h * 0.34], { dec: 0.014, nz: 1, n: 1 });
  colleAngle(P, 'lueurrecul', S, -1, [s0 + 0.07, s0 + 0.15], [z0 + h * 0.2, z0 + h * 0.42], { dec: 0.014, nz: 1, n: 2 });
  for (const s of [1, -1])
    colleAngle(P, s > 0 ? 'lueurcligD' : 'lueurcligG', S, -1, [s0 + 0.17, s0 + 0.32], [z0 + h * 0.2, z0 + h * 0.42], {
      dec: 0.014,
      nz: 1,
      n: 3,
      cotes: [s],
    });
  // coffre : deux traits verticaux et le joint du bouclier ; baguette chromée au-dessus de la plaque
  const bas = o.plaqueAR - 0.1;
  trait([s0 + 0.05, s0 + 0.057], [bas, z0 - 0.012]);
  trait([s0 + 0.05, s0 + 0.057], [z1 + 0.012, z1 + 0.05]);
  ligne(s0 + 0.055, [bas - 0.004, bas + 0.004]);
  ligne(0.3, [o.plaqueAR + 0.094, o.plaqueAR + 0.108], 'chrome', 0.012);
  // bouclier : bas noir, catadioptres, sortie d'échappement
  colleBout(P, 'noir', pou, [-0.62, 0.62], [0.27, 0.385], -1, { miroir: false, dec: 0.008, ny: 12, nz: 2 });
  colleBout(P, 'feufond', pou, [0.47, 0.6], [0.405, 0.43], -1, { dec: 0.009, ny: 2, nz: 1 });
  P.boite('chrome', 0.05, 0.05, 0.13, [x0 + 0.05, 0.285, 0.43], [0, 0, 0], 0.02, 2);
  P.boite('noirmat', 0.052, 0.032, 0.11, [x0 + 0.047, 0.285, 0.43], [0, 0, 0], 0.012, 1);
  if (!o.becquet) return;
  // becquet de toit avec troisième feu stop, essuie-glace arrière
  const xb = df - 0.03,
    zb = T(df) + 0.012;
  P.boite('peinture', 0.26, 0.03, 0.98, [xb - 0.02, zb, 0], [0, 0, 0.1], 0.013, 3);
  P.boite('lueurstop', 0.012, 0.016, 0.34, [xb - 0.15, zb - 0.014, 0], [0, 0, 0], 0.004, 1);
  const zc = o.ceinture[1][1] + 0.05,
    xl = z => {
      let x = x0;
      while (x < df && T(x) < z) x += 0.01;
      return x - 0.03;
    };
  P.tube(
    'noirmat',
    [
      [xl(zc), zc, 0],
      [xl(zc + 0.05), zc + 0.05, 0.18],
      [xl(zc + 0.07), zc + 0.07, 0.4],
    ],
    0.008,
    5,
    5,
  );
  P.boite('noirmat', 0.05, 0.035, 0.06, [xl(zc) + 0.01, zc - 0.01, 0], [0, 0, 0], 0.012, 1);
}

function voiture(o) {
  const P = new Piece();
  P.leger = o.leger;
  const { roues: R, av, ar } = o,
    xs = [av, ar],
    pr = o.rayon + 0.055;
  const bas = courbe(o.bas),
    ceinture = courbe(o.ceinture),
    capot = courbe(o.capot),
    larg = courbe(o.larg),
    x0 = o.bas[0][0],
    x1 = o.bas[o.bas.length - 1][0];
  const X = o.leger
    ? unique([x0, x0 + 0.12, ar, o.hab[0], -0.2, o.hab[o.hab.length - 1], av, x1 - 0.12, x1])
    : unique([
        ...entre(x0 + 0.3, x1 - 0.3, 15),
        ...[0, 0.012, 0.035, 0.08, 0.15, 0.22].flatMap(d => [x0 + d, x1 - d]),
        ...xs.flatMap(x => entre(0, Math.PI, 11).map(a => x + pr * Math.cos(a))),
      ]);
  const cab = [o.hab[0] + 0.05, o.hab[o.hab.length - 1] - 0.06],
    roues = xs.map(x => [x, pr, o.rayon]);
  const S = coqueVoiture(P, { X, bas, ceinture, capot, larg, roues, arrondi: o.arrondi }, (x, j, z, n) =>
    !o.leger && j < 1 ? 'noir' : j >= n * 0.55 && x > cab[0] && x < cab[1] ? 'interieur' : 'peinture',
  );
  // habitacle
  const T = courbe(o.toit),
    hx = o.hab,
    xa = hx[0],
    xf = hx[hx.length - 1],
    [pb0, pb1] = o.pilierB,
    dv = o.pareBrise,
    df = o.lunette,
    custode = o.custode;
  const Xh = o.leger
    ? unique([xa, df, custode, pb0, dv, xf])
    : unique([
        ...hx,
        ...[pb0, pb0 + 0.02, pb1 - 0.02, pb1, dv, dv + 0.03, df, df - 0.03, custode, custode - 0.025, o.triangle, o.triangle + 0.02],
        ...entre(dv, xf, 6),
        ...entre(xa, df, 5),
      ]);
  habitacle(
    P,
    {
      X: Xh,
      base: x => ceinture(x) - 0.012,
      toit: T,
      wBas: x => larg(x) * 0.945 - 0.008,
      wHaut: o.wHaut,
      zToit: o.zToit,
      bombe: x => 0.09 * doux(dv - 0.05, xf - 0.1, x) - 0.07 * doux(df + 0.05, xa + 0.1, x),
    },
    (x, j) => {
      if (o.leger) return j === 0 && x > custode && x < xf - 0.1 ? 'verrefonce' : 'peinture';
      if (j >= 4) return 'peinture';
      if (x < custode - 0.025) return 'peinture';
      if (x < custode || (x > pb0 && x < pb1) || j === 0 || j === 3) return 'noir';
      if (x > o.triangle && x < o.triangle + 0.02) return 'noir';
      return x > xf - 0.12 ? 'noir' : 'verre';
    },
    (x, r) => {
      const g = o.leger ? 1 : 3,
        v = o.leger ? 'verrefonce' : 'verre',
        b = o.leger ? 0 : 2;
      if (x > dv + (o.leger ? 0 : 0.03) && r >= g) return x > xf - 0.05 ? 'noir' : v;
      if (x < df - (o.leger ? 0 : 0.03) && r >= g) return v;
      if (r === b && !o.leger && (x > dv || x < df)) return 'noir';
      if (!o.leger && r >= 3 && (x > dv || x < df)) return 'noir';
      return o.toitCouleur || 'peinture';
    },
  );
  const nez = S.nez,
    pou = S.poupe,
    [pz0, pz1] = o.phare.z,
    [py0, py1] = o.phare.y,
    [sz0, sz1] = o.feu.z,
    [sy0, sy1] = o.feu.y,
    D = o.leger ? { ny: 1, nz: 1, dec: 0.02 } : {};
  // feux avant et arrière : bandeaux qui contournent l'angle ; à l'avant deux lentilles sur fond noir et une barrette de jour
  if (o.leger) {
    colleBout(P, 'phare', nez, [py0, py1], [pz0, pz1], 1, D);
    colleBout(P, 'lueurstop', pou, [sy0, sy1], [sz0, sz1], -1, D);
  } else {
    const f = o.phare.s,
      r = o.feu.s,
      h = pz1 - pz0;
    colleAngle(P, 'noir', S, 1, [f[0] - 0.012, f[1] + 0.012], [pz0 - 0.012, pz1 + 0.012], { dec: 0.004, effile: 0.55 });
    colleAngle(P, 'phare', S, 1, f, [pz0, pz1], { dec: 0.009, effile: 0.55 });
    colleAngle(P, 'lueurjour', S, 1, [f[0] + 0.01, f[1] - 0.09], [pz0 + 0.004, pz0 + 0.02], { dec: 0.014, nz: 1 });
    for (const y of [py0 + 0.1, py0 + 0.22])
      for (const s of [1, -1]) P.sphere('chrome', h * 0.36, [nez(y, (pz0 + pz1) / 2) - 0.012, (pz0 + pz1) / 2 + 0.012, s * y], [0.45, 1, 1], 10, 6);
    for (const s of [1, -1]) {
      const c = s > 0 ? 'lueurcligD' : 'lueurcligG';
      colleAngle(P, c, S, 1, [f[1] - 0.085, f[1] - 0.005], [pz0 + h * 0.38, pz1 - h * 0.2], { dec: 0.015, nz: 1, n: 3, cotes: [s] });
    }
    arriere(P, S, o, { x0, df, T });
    // calandre, prises d'air, plaques
    colleBout(P, 'noir', nez, [-o.calandre[0], o.calandre[0]], o.calandre[1], 1, { miroir: false, dec: 0.006, ny: 12 });
    const [ga, gb] = o.calandre[1];
    for (const t of [0.25, 0.5, 0.75])
      colleBout(P, 'acier', nez, [-o.calandre[0] * 0.94, o.calandre[0] * 0.94], [mele(ga, gb, t) - 0.004, mele(ga, gb, t) + 0.004], 1, {
        miroir: false,
        dec: 0.012,
        nz: 1,
        ny: 12,
      });
    colleBout(P, 'noir', nez, [0.5, 0.72], [0.33, 0.43], 1, { dec: 0.006 });
    const zf = nez(0, 0.45),
      pz = o.plaqueAR;
    P.boite('noirmat', 0.02, 0.125, 0.54, [zf + 0.012, 0.44, 0], [0, 0, 0], 0.006, 1);
    colleBout(P, 'noirmat', pou, [-0.31, 0.31], [pz - 0.075, pz + 0.09], -1, { miroir: false, dec: 0.004, ny: 6 });
    P.boite('noirmat', 0.02, 0.125, 0.54, [pou(0, pz) - 0.012, pz, 0], [0, 0, 0], 0.006, 1);
    P.pose('image:plaque', new THREE.PlaneGeometry(0.52, 0.11), [zf + 0.024, 0.44, 0], [0, Math.PI / 2, 0]);
    P.pose('image:plaque', new THREE.PlaneGeometry(0.52, 0.11), [pou(0, pz) - 0.024, pz, 0], [0, -Math.PI / 2, 0]);
    P.cylindre('chrome', 0.045, 0.045, 0.014, [nez(0, o.embleme) + 0.004, o.embleme, 0], [0, 0, Math.PI / 2 - 0.25], 16);
    // découpes de portes, poignées, baguettes
    for (const [x, b] of o.portes)
      colleFlanc(P, 'noirmat', S.demi, [x - 0.0045, x + 0.0045], [0.3, ceinture(x) - 0.015], { nx: 1, nz: 7, dec: 0.004, biais: b });
    for (const x of o.poignees)
      for (const s of [1, -1])
        P.boite('peinture', 0.17, 0.026, 0.022, [x, ceinture(x) - 0.13, s * (S.demi(x, ceinture(x) - 0.13) + 0.012)], [0, 0, 0.02], 0.01, 2);
    colleFlanc(P, 'noir', S.demi, [ar + pr + 0.02, av - pr - 0.02], [0.24, 0.31], { nx: 10, nz: 1, dec: 0.012 });
    // rétroviseurs, essuie-glaces, antenne, échappement
    for (const s of [1, -1]) {
      const xr = xf - 0.2,
        y = ceinture(xr) + 0.1,
        z = larg(xr) * 0.945;
      P.boite('peinture', 0.11, 0.125, 0.2, [xr, y, s * (z + 0.1)], [0, -s * 0.12, 0], 0.045, 3);
      P.boite('verrefonce', 0.01, 0.095, 0.16, [xr - 0.058, y, s * (z + 0.1)], [0, -s * 0.12, 0], 0.004, 1);
      P.boite('noir', 0.05, 0.03, 0.09, [xr, y - 0.06, s * (z + 0.0)], [0, 0, s * 0.3], 0.01, 1);
    }
    for (const z of [-0.42, 0.12])
      P.tube(
        'noirmat',
        [
          [xf + 0.0, T(xf - 0.03) + 0.03, z],
          [xf - 0.1, T(xf - 0.14) + 0.045, z + 0.2],
          [xf - 0.16, T(xf - 0.2) + 0.05, z + 0.42],
        ],
        0.008,
        5,
        5,
      );
    P.tube(
      'noirmat',
      [
        [df + 0.12, T(df + 0.12) + 0.03, 0],
        [df + 0.0, T(df + 0.12) + 0.14, 0],
      ],
      0.006,
      5,
      2,
    );
    P.cylindre('acier', 0.032, 0.032, 0.12, [x0 + 0.07, 0.27, 0.45], [0, 0, Math.PI / 2], 12, true);
    P.boite('noirmat', x1 - x0 - 0.5, 0.04, 1.35, [(x0 + x1) / 2, 0.21, 0], [0, 0, 0], 0.01, 1);
    for (const x of xs) {
      passageRoue(P, x, o.rayon, pr, larg(x) - 0.035, 0.34);
    }
    // intérieur : sièges, tableau de bord, volant, conducteur
    const hs = ceinture(0) - 0.32;
    for (const z of [-0.36, 0.36]) {
      P.boite('siege', 0.14, 0.62, 0.46, [o.siege - 0.2, hs + 0.3, z], [0, 0, 0.2], 0.06, 2);
      P.boite('siege', 0.09, 0.17, 0.26, [o.siege - 0.29, hs + 0.69, z], [0, 0, 0.12], 0.04, 2);
    }
    P.boite('siege', 0.14, 0.5, 1.15, [o.siege - 1.02, hs + 0.26, 0], [0, 0, 0.25], 0.06, 2);
    P.boite('interieur', 0.42, 0.14, 1.28, [xf - 0.3, ceinture(xf - 0.3) + 0.0, 0], [0, 0, 0], 0.06, 2);
    const V = [o.siege + 0.42, ceinture(0.4) + 0.035, -0.36];
    volant(P, ...V);
    conducteur(P, o.siege - 0.02, hs, -0.36, V, { habit: o.habit || 'habit', couvre: o.couvre === undefined ? 'casquette' : o.couvre });
    P.boite('noirmat', 0.02, 0.05, 0.2, [dv + 0.12, o.zToit - 0.13, 0], [0, 0, 0], 0.01, 1);
  }
  if (o.plus) o.plus(P, S, { ceinture, larg, capot, T });
  const v = larg(av) - o.pneu / 2 - (o.leger ? -0.02 : 0.012),
    ro = [
      [av, -v, true],
      [av, v, true],
      [ar, -v, false],
      [ar, v, false],
    ].map(([x, z, d]) => ({ x, y: o.rayon, z, r: o.rayon, dirige: d }));
  return { P, roues: ro, roue: () => roue(o.rayon, o.pneu, { branches: o.branches || 5, leger: o.leger, jante: o.jante }) };
}

const CITADINE = {
  becquet: true,
  av: 1.18,
  ar: -1.34,
  rayon: 0.31,
  pneu: 0.2,
  bas: [
    [-2.07, 0.4],
    [-2.03, 0.29],
    [-1.9, 0.23],
    [1.7, 0.19],
    [1.93, 0.2],
    [1.98, 0.27],
  ],
  ceinture: [
    [-2.07, 0.86],
    [-1.98, 0.93],
    [-1.6, 0.965],
    [-0.6, 0.93],
    [0.6, 0.885],
    [1.05, 0.85],
    [1.5, 0.785],
    [1.8, 0.715],
    [1.93, 0.65],
    [1.98, 0.57],
  ],
  capot: [
    [-2.07, 0.88],
    [-1.98, 0.955],
    [-1.6, 1.0],
    [0.6, 0.98],
    [1.05, 0.965],
    [1.4, 0.895],
    [1.7, 0.815],
    [1.87, 0.725],
    [1.95, 0.655],
    [1.98, 0.585],
  ],
  larg: [
    [-2.07, 0.62],
    [-2.04, 0.7],
    [-1.96, 0.77],
    [-1.75, 0.835],
    [-1.34, 0.87],
    [0, 0.862],
    [1.18, 0.872],
    [1.6, 0.85],
    [1.8, 0.8],
    [1.91, 0.735],
    [1.96, 0.67],
    [1.98, 0.6],
  ],
  hab: [-1.99, -1.8, -1.6, -1.35, -1.0, -0.6, 0.05, 0.3, 1.04],
  toit: [
    [-1.99, 0.945],
    [-1.9, 1.05],
    [-1.74, 1.25],
    [-1.6, 1.36],
    [-1.4, 1.405],
    [-0.8, 1.45],
    [-0.3, 1.455],
    [0.1, 1.43],
    [0.34, 1.375],
    [0.6, 1.225],
    [0.85, 1.045],
    [1.04, 0.885],
  ],
  pareBrise: 0.32,
  lunette: -1.58,
  custode: -1.42,
  pilierB: [-0.24, -0.14],
  triangle: 0.66,
  wHaut: 0.56,
  zToit: 1.46,
  siege: -0.22,
  phare: { y: [0.42, 0.72], z: [0.6, 0.735], s: [0.42, 0.98] },
  feu: { y: [0.44, 0.7], z: [0.7, 0.9], s: [0.43, 0.96] },
  calandre: [0.42, [0.33, 0.52]],
  plaqueAR: 0.56,
  embleme: 0.665,
  portes: [
    [0.8, -0.05],
    [-0.19, 0],
    [-1.02, -0.14],
  ],
  poignees: [-0.02, -0.9],
};
const BERLINE = {
  av: 1.36,
  ar: -1.44,
  rayon: 0.33,
  pneu: 0.22,
  branches: 7,
  bas: [
    [-2.35, 0.4],
    [-2.31, 0.29],
    [-2.15, 0.22],
    [1.95, 0.18],
    [2.18, 0.19],
    [2.23, 0.27],
  ],
  ceinture: [
    [-2.35, 0.84],
    [-2.27, 0.92],
    [-1.9, 0.955],
    [-0.8, 0.93],
    [0.6, 0.88],
    [1.1, 0.85],
    [1.65, 0.775],
    [2.0, 0.695],
    [2.17, 0.62],
    [2.23, 0.545],
  ],
  capot: [
    [-2.35, 0.86],
    [-2.27, 0.955],
    [-1.9, 0.995],
    [-1.5, 1.0],
    [0.6, 0.98],
    [1.1, 0.955],
    [1.55, 0.885],
    [1.9, 0.8],
    [2.11, 0.7],
    [2.2, 0.625],
    [2.23, 0.56],
  ],
  larg: [
    [-2.35, 0.64],
    [-2.31, 0.73],
    [-2.2, 0.8],
    [-1.9, 0.86],
    [-1.44, 0.895],
    [0, 0.888],
    [1.36, 0.897],
    [1.8, 0.87],
    [2.03, 0.81],
    [2.15, 0.735],
    [2.21, 0.66],
    [2.23, 0.58],
  ],
  hab: [-2.0, -1.8, -1.55, -1.3, -1.0, -0.6, 0.05, 0.3, 1.12],
  toit: [
    [-2.0, 0.96],
    [-1.8, 1.07],
    [-1.5, 1.235],
    [-1.2, 1.35],
    [-0.9, 1.405],
    [-0.4, 1.43],
    [0, 1.42],
    [0.3, 1.365],
    [0.6, 1.215],
    [0.9, 1.03],
    [1.12, 0.885],
  ],
  pareBrise: 0.28,
  lunette: -1.12,
  custode: -1.3,
  pilierB: [-0.27, -0.17],
  triangle: 0.72,
  wHaut: 0.565,
  zToit: 1.43,
  siege: -0.25,
  phare: { y: [0.44, 0.74], z: [0.585, 0.7], s: [0.44, 1.05] },
  feu: { y: [0.34, 0.72], z: [0.74, 0.875], s: [0.34, 1.02] },
  calandre: [0.5, [0.34, 0.555]],
  plaqueAR: 0.55,
  embleme: 0.63,
  portes: [
    [0.86, -0.05],
    [-0.22, 0],
    [-1.12, -0.1],
  ],
  poignees: [-0.04, -0.96],
};
const POLICE = {
  ...CITADINE,
  av: 1.3,
  ar: -1.42,
  rayon: 0.335,
  pneu: 0.22,
  bas: [
    [-2.24, 0.44],
    [-2.19, 0.33],
    [-2.05, 0.26],
    [1.85, 0.23],
    [2.1, 0.25],
    [2.17, 0.36],
  ],
  ceinture: [
    [-2.24, 0.9],
    [-2.15, 0.98],
    [-1.7, 1.01],
    [-0.6, 0.975],
    [0.7, 0.935],
    [1.15, 0.9],
    [1.65, 0.84],
    [1.98, 0.765],
    [2.12, 0.69],
    [2.17, 0.61],
  ],
  capot: [
    [-2.24, 0.92],
    [-2.15, 1.005],
    [-1.7, 1.045],
    [0.7, 1.03],
    [1.15, 1.01],
    [1.55, 0.95],
    [1.88, 0.865],
    [2.06, 0.775],
    [2.14, 0.7],
    [2.17, 0.625],
  ],
  larg: [
    [-2.24, 0.65],
    [-2.2, 0.74],
    [-2.1, 0.81],
    [-1.85, 0.865],
    [-1.42, 0.896],
    [0, 0.888],
    [1.3, 0.897],
    [1.75, 0.872],
    [1.98, 0.815],
    [2.1, 0.74],
    [2.15, 0.675],
    [2.17, 0.6],
  ],
  hab: [-2.16, -1.95, -1.75, -1.45, -1.0, -0.6, 0.05, 0.3, 1.14],
  toit: [
    [-2.16, 0.99],
    [-2.07, 1.1],
    [-1.9, 1.31],
    [-1.75, 1.41],
    [-1.5, 1.455],
    [-0.8, 1.495],
    [-0.3, 1.5],
    [0.12, 1.475],
    [0.36, 1.42],
    [0.65, 1.27],
    [0.92, 1.09],
    [1.14, 0.935],
  ],
  pareBrise: 0.34,
  lunette: -1.72,
  custode: -1.56,
  triangle: 0.74,
  wHaut: 0.585,
  zToit: 1.5,
  siege: -0.22,
  phare: { y: [0.44, 0.74], z: [0.655, 0.79], s: [0.44, 1.0] },
  feu: { y: [0.46, 0.72], z: [0.74, 0.95], s: [0.45, 0.98] },
  calandre: [0.46, [0.35, 0.57]],
  plaqueAR: 0.6,
  embleme: 0.715,
  portes: [
    [0.88, -0.05],
    [-0.19, 0],
    [-1.1, -0.14],
  ],
  habit: 'bleu',
  couvre: 'bleu',
  plus(P, S, { ceinture }) {
    if (P.leger) {
      colleFlanc(P, 'bleu', S.demi, [-1.0, 0.85], [0.5, 0.75], { nx: 1, nz: 1, dec: 0.02 });
      P.boite('lueurgyro', 0.25, 0.1, 1.0, [-0.1, 1.55, 0], [0, 0, 0], 0);
      return;
    }
    colleFlanc(P, 'image:police', S.demi, [-1.0, 0.92], [0.5, 0.84], { nx: 14, nz: 4, dec: 0.009, uv: true });
    void ceinture;
    P.boite('noir', 0.24, 0.03, 1.02, [-0.08, 1.51, 0], [0, 0, 0], 0.01, 1);
    for (const s of [1, -1]) P.boite('lueurgyro', 0.22, 0.095, 0.4, [-0.08, 1.565, s * 0.3], [0, 0, 0], 0.035, 3);
    P.boite('blanc', 0.2, 0.08, 0.18, [-0.08, 1.56, 0], [0, 0, 0], 0.02, 2);
  },
};

// ── fourgon ──
function camionnette({ leger }) {
  const P = new Piece();
  P.leger = leger;
  const av = 1.55,
    ar = -1.75,
    R = 0.35,
    pr = 0.42;
  const nez = courbe([
    [0.28, 2.4],
    [0.5, 2.46],
    [0.8, 2.44],
    [1.0, 2.36],
    [1.1, 2.2],
    [1.18, 1.98],
    [1.28, 1.8],
    [1.7, 1.45],
    [2.1, 1.12],
    [2.3, 0.92],
    [2.45, 0.78],
  ]);
  const demi = courbe([
    [0.28, 0.93],
    [0.5, 0.985],
    [1.1, 0.985],
    [1.3, 0.965],
    [2.1, 0.9],
    [2.45, 0.86],
  ]);
  const Z = leger ? [0.3, 0.75, 1.15, 1.3, 2.1] : [0.28, 0.36, 0.5, 0.68, 0.86, 1.0, 1.08, 1.15, 1.22, 1.27, 1.3, 1.5, 1.75, 1.98, 2.01, 2.12];
  const S = coqueHaute(
    P,
    {
      Z,
      haut: 2.42,
      toit: 0.16,
      av: nez,
      ar: () => -2.83,
      demi,
      rayon: courbe([
        [0.3, 0.2],
        [1.0, 0.24],
        [1.3, 0.16],
        [2.4, 0.16],
      ]),
      bombe: 0.1,
      roues: [
        [av, pr, R],
        [ar, pr, R],
      ],
      cotes: leger
        ? [1.0, 0.1, -2.6]
        : unique([
            ...entre(-2.6, 2.2, 14),
            ...[av, ar].flatMap(x => entre(0, Math.PI, 12).map(a => x + pr * Math.cos(a))),
            0.98,
            0.95,
            0.28,
            0.25,
            0.2,
            -0.95,
          ]),
    },
    q => {
      const v = leger ? 'verrefonce' : 'verre';
      if (q.z < 0.4 && !leger) return 'noir';
      if (q.zone === 'avant') return q.z > 1.27 && q.z < 2.11 ? v : 'peinture';
      if (q.zone === 'coin' && q.bout > 0) return q.z > 1.3 && q.z < 2.11 && !leger ? 'peinture' : 'peinture';
      if (q.zone === 'cote') {
        if (q.z > 1.3 && q.z < 1.99 && q.x > 0.25 && q.x < 1.8) return q.x > 0.95 && q.x < 0.98 ? 'noir' : v;
        if (!leger && q.z > 1.27 && q.z < 2.01 && q.x > 0.2 && q.x < 1.8) return 'noir';
      }
      if (q.zone === 'arriere' && q.z > 1.3 && q.z < 1.99) return 'verrefonce';
      return 'peinture';
    },
  );
  const X = (y, z) => S.nez(y, z),
    A = (y, z) => S.poupe(y, z),
    D = leger ? { ny: 1, nz: 1, dec: 0.02 } : { ny: 6 };
  colleBout(P, 'phare', X, [0.5, 0.74], [0.78, 0.98], 1, { ...D, dec: 0.014 });
  colleBout(P, 'lueurstop', A, [0.72, 0.84], [0.85, 1.25], -1, { ...D, dec: 0.012 });
  if (!leger) {
    colleBout(P, 'noir', X, [-0.46, 0.46], [0.74, 0.92], 1, { miroir: false, ny: 12, dec: 0.008 });
    colleBout(P, 'noir', X, [-0.6, 0.6], [0.4, 0.6], 1, { miroir: false, ny: 12, dec: 0.008 });
    P.cylindre('chrome', 0.06, 0.06, 0.016, [X(0, 0.83) + 0.012, 0.83, 0], [0, 0, Math.PI / 2], 16);
    for (const s of [1, -1]) {
      const c = s > 0 ? 'lueurcligD' : 'lueurcligG',
        o = q => (s > 0 ? q : [-q[1], -q[0]]);
      colleBout(P, c, X, o([0.68, 0.735]), [0.8, 0.96], 1, { miroir: false, ny: 2, dec: 0.02 });
      colleBout(P, c, A, o([0.73, 0.83]), [1.12, 1.2], -1, { miroir: false, ny: 2, dec: 0.018 });
      P.boite('noir', 0.13, 0.28, 0.16, [1.28, 1.5, s * 1.09], [0, -s * 0.1, 0], 0.05, 3);
      P.boite('verrefonce', 0.01, 0.23, 0.12, [1.21, 1.5, s * 1.09], [0, -s * 0.1, 0], 0.004, 1);
      P.boite('noir', 0.05, 0.05, 0.12, [1.28, 1.42, s * 0.99], [0, 0, 0], 0.01, 1);
    }
    P.boite('noirmat', 0.02, 0.125, 0.54, [X(0, 0.5) + 0.012, 0.5, 0], [0, 0, 0], 0.006, 1);
    P.pose('image:plaque', new THREE.PlaneGeometry(0.52, 0.11), [X(0, 0.5) + 0.024, 0.5, 0], [0, Math.PI / 2, 0]);
    P.pose('image:plaque', new THREE.PlaneGeometry(0.52, 0.11), [-2.845, 0.72, 0], [0, -Math.PI / 2, 0]);
    colleFlanc(P, 'image:utilitaire', S.demi, [-2.3, -0.1], [1.32, 1.92], { nx: 6, nz: 3, dec: 0.008, uv: true });
    for (const x of [1.42, 0.2, -1.12])
      colleFlanc(P, 'noirmat', S.demi, [x - 0.005, x + 0.005], [0.42, x > 1 ? 1.28 : x > 0 ? 2.1 : 1.18], { nx: 1, nz: 8, dec: 0.004 });
    P.boite('noirmat', 0.004, 1.7, 0.01, [-2.834, 1.25, 0], [0, 0, 0], 0);
    colleFlanc(P, 'noirmat', S.demi, [-2.5, 0.2], [1.17, 1.19], { nx: 6, nz: 1, dec: 0.006 });
    for (const x of [0.38, 0.02])
      for (const s of [1, -1]) P.boite('noir', 0.2, 0.035, 0.025, [x, 1.14, s * (S.demi(x, 1.14) + 0.012)], [0, 0, 0], 0.012, 2);
    for (const x of [av, ar]) passageRoue(P, x, R, pr, 0.95, 0.4);
    P.boite('noirmat', 4.7, 0.05, 1.5, [-0.2, 0.27, 0], [0, 0, 0], 0.01, 1);
    P.boite('interieur', 1.7, 0.04, 1.8, [1.1, 1.0, 0], [0, 0, 0], 0.01, 1);
    P.boite('interieur', 0.03, 1.4, 1.75, [0.18, 1.6, 0], [0, 0, 0], 0.01, 1);
    P.boite('interieur', 0.5, 0.2, 1.6, [1.68, 1.2, 0], [0, 0, 0], 0.07, 2);
    for (const z of [-0.45, 0.4]) {
      P.boite('siege', 0.15, 0.75, z < 0 ? 0.48 : 0.8, [0.42, 1.45, z], [0, 0, 0.12], 0.06, 2);
    }
    volant(P, 1.28, 1.4, -0.46, 0.19, 0.85);
    conducteur(P, 0.66, 1.07, -0.46, [1.28, 1.4, -0.46], { habit: 'vert' });
    for (const z of [-0.5, 0.1])
      P.tube(
        'noirmat',
        [
          [1.84, 1.29, z],
          [1.66, 1.5, z + 0.25],
          [1.6, 1.58, z + 0.5],
        ],
        0.009,
        5,
        5,
      );
  }
  const z = 0.985 - 0.13;
  return {
    P,
    roues: [
      [av, -z, true],
      [av, z, true],
      [ar, -z, false],
      [ar, z, false],
    ].map(([x, q, d]) => ({ x, y: R, z: q, r: R, dirige: d })),
    roue: () => roue(R, 0.22, { leger, branches: 6 }),
  };
}

// ── bus « à 1 euro » ──
function bus({ leger }) {
  const P = new Piece();
  P.leger = leger;
  const av = 3.1,
    ar = -2.8,
    R = 0.49,
    pr = 0.6;
  const nez = courbe([
      [0.3, 5.82],
      [0.6, 5.9],
      [1.1, 5.9],
      [2.2, 5.8],
      [2.75, 5.68],
      [3.2, 5.5],
    ]),
    Z = leger ? [0.32, 1.12, 2.5] : [0.3, 0.42, 0.6, 0.85, 1.1, 1.13, 1.16, 1.5, 2.0, 2.46, 2.5, 2.8];
  const mont = [4.9, 3.75, 2.35, 0.95, -0.45, -1.85, -3.25, -4.65],
    fen = x => x < 4.9 && x > -4.65;
  const S = coqueHaute(
    P,
    {
      Z,
      haut: 3.08,
      toit: 0.24,
      av: nez,
      ar: () => -5.9,
      demi: courbe([
        [0.3, 1.2],
        [0.6, 1.25],
        [1.1, 1.25],
        [2.5, 1.215],
        [3.0, 1.19],
      ]),
      rayon: () => 0.26,
      bombe: 0.16,
      roues: [
        [av, pr, R],
        [ar, pr, R],
      ],
      cotes: leger
        ? [4.9, -4.65]
        : unique([
            5.5,
            5.3,
            -5.5,
            ...mont.flatMap(x => [x - 0.045, x + 0.045]),
            ...[av, ar].flatMap(x => entre(0, Math.PI, 12).map(a => x + pr * Math.cos(a))),
          ]),
    },
    q => {
      const v = leger ? 'verrefonce' : 'verre',
        haut = q.z > 1.13 && q.z < 2.5;
      if (q.z < 0.4 && !leger) return 'noir';
      if (q.zone === 'avant') return q.z > 1.05 && q.z < 2.5 ? v : q.z > 2.5 && q.z < 2.84 ? 'noir' : 'peinture';
      if (q.zone === 'coin' && q.bout > 0 && haut) return leger ? v : 'verre';
      if (q.zone === 'cote' && haut) {
        if (leger) return v;
        if (!fen(q.x)) return q.x > 4.9 ? 'verre' : 'noir';
        return mont.some(x => Math.abs(q.x - x) < 0.046) || q.z < 1.16 || q.z > 2.46 ? 'noir' : 'verre';
      }
      if (q.zone === 'cote' && q.z > 2.5 && q.z < 2.6 && !leger) return 'noir';
      if (q.zone === 'arriere') return q.z > 1.5 && q.z < 2.46 ? 'verrefonce' : 'peinture';
      return 'peinture';
    },
  );
  const D = leger ? { ny: 1, nz: 1, dec: 0.02 } : { ny: 5, dec: 0.014 };
  colleBout(P, 'phare', S.nez, [0.68, 0.96], [0.6, 0.8], 1, D);
  colleBout(P, 'lueurstop', S.poupe, [0.8, 0.95], [0.85, 1.25], -1, D);
  if (!leger) {
    colleBout(P, 'image:busGirouette', S.nez, [-0.85, 0.85], [2.54, 2.8], 1, { miroir: false, uv: true, ny: 10, dec: 0.012 });
    colleFlanc(P, 'image:busFlanc', S.demi, [-2.1, 2.4], [0.5, 1.09], { nx: 8, nz: 2, uv: true, dec: 0.008 });
    colleFlanc(P, 'image:busCote', S.demi, [2.45, 3.7], [2.2, 2.42], { nx: 3, nz: 1, uv: true, dec: 0.01, cotes: [1] });
    for (const s of [1, -1]) {
      const c = s > 0 ? 'lueurcligD' : 'lueurcligG',
        o = q => (s > 0 ? q : [-q[1], -q[0]]);
      colleBout(P, c, S.nez, o([0.86, 0.96]), [0.62, 0.78], 1, { miroir: false, dec: 0.022, ny: 2 });
      colleBout(P, c, S.poupe, o([0.8, 0.95]), [1.12, 1.24], -1, { miroir: false, dec: 0.02, ny: 2 });
      P.tube(
        'noir',
        [
          [5.62, 2.55, s * 1.1],
          [6.0, 2.62, s * 1.32],
          [6.12, 2.4, s * 1.36],
        ],
        0.025,
        6,
        8,
      );
      P.boite('noir', 0.12, 0.42, 0.24, [6.12, 2.1, s * 1.36], [0, 0, 0], 0.05, 3);
      P.boite('verrefonce', 0.01, 0.36, 0.2, [6.055, 2.1, s * 1.36], [0, 0, 0], 0.004, 1);
    }
    for (const [a, b] of [
      [4.2, 5.25],
      [-0.4, 0.9],
    ]) {
      P.boite('noir', b - a, 2.02, 0.012, [(a + b) / 2, 1.5, 1.243], [0.025, 0, 0], 0.004, 1);
      for (const k of [0, 1])
        P.boite('verrefonce', (b - a) / 2 - 0.09, 1.8, 0.016, [mele(a, b, 0.25 + k * 0.5), 1.52, 1.247], [0.025, 0, 0], 0.006, 1);
    } // portes à droite
    P.boite('noir', 0.03, 0.14, 0.56, [S.nez(0, 0.5) + 0.006, 0.52, 0], [0, 0, 0], 0.006, 1);
    P.pose('image:plaque', new THREE.PlaneGeometry(0.52, 0.11), [S.nez(0, 0.5) + 0.026, 0.52, 0], [0, Math.PI / 2, 0]);
    P.pose('image:plaque', new THREE.PlaneGeometry(0.52, 0.11), [-5.915, 0.62, 0], [0, -Math.PI / 2, 0]);
    colleBout(P, 'noir', S.nez, [-0.6, 0.6], [0.68, 0.84], 1, { miroir: false, ny: 10, dec: 0.01 });
    colleBout(P, 'noir', S.poupe, [-0.7, 0.7], [0.7, 1.2], -1, { miroir: false, dec: 0.01 });
    P.boite('peinture', 2.6, 0.24, 1.7, [-1.2, 3.16, 0], [0, 0, 0], 0.1, 3);
    P.boite('gris', 1.3, 0.16, 1.4, [2.2, 3.12, 0], [0, 0, 0], 0.07, 2);
    P.boite('interieur', 11.2, 0.05, 2.3, [-0.15, 0.95, 0], [0, 0, 0], 0.01, 1);
    for (let x = -4.4; x < 3.2; x += 0.95)
      for (const z of [-0.75, 0.75]) if (!(z > 0 && x > -0.7 && x < 1.1)) P.boite('bleu', 0.1, 0.75, 0.85, [x, 1.4, z], [0, 0, 0.12], 0.04, 1);
    P.boite('interieur', 0.5, 0.35, 2.1, [5.3, 1.05, 0], [0, 0, 0], 0.09, 2);
    P.boite('siege', 0.12, 0.8, 0.5, [4.3, 1.45, -0.62], [0, 0, 0.1], 0.05, 2);
    volant(P, 5.02, 1.42, -0.62, 0.23, 0.6);
    conducteur(P, 4.5, 1.02, -0.62, [5.02, 1.42, -0.62], { habit: 'bleu', couvre: null });
    for (const [x, z, h] of [
      [3.3, 0.7, 'rouge'],
      [1.4, -0.75, 'vert'],
      [-0.5, -0.75, 'orange'],
      [-2.4, 0.72, 'habit'],
    ])
      conducteur(P, x + 0.18, 1.0, z, null, { habit: h, couvre: null, e: 0.9 }); // passagers
    for (const x of [av, ar]) passageRoue(P, x, R, pr, 1.2, 0.5);
    P.boite('noirmat', 11, 0.06, 2.0, [0, 0.33, 0], [0, 0, 0], 0.01, 1);
    for (const z of [-0.8, 0.25])
      P.tube(
        'noirmat',
        [
          [5.93, 1.12, z],
          [5.96, 1.5, z + 0.3],
          [5.9, 1.75, z + 0.6],
        ],
        0.013,
        5,
        6,
      );
  }
  const z = 1.25 - 0.17;
  return {
    P,
    roues: [
      [av, -z, true],
      [av, z, true],
      [ar, -z, false],
      [ar, z, false],
    ].map(([x, q, d]) => ({ x, y: R, z: q, r: R, dirige: d })),
    roue: () => roue(R, 0.29, { leger, camion: true, creux: 0.6 }),
  };
}

// ── camion de pompiers ──
function pompiers({ leger }) {
  const P = new Piece();
  P.leger = leger;
  const av = 1.95,
    ar = -2.15,
    R = 0.5,
    pr = 0.62;
  const Z = leger ? [0.45, 1.35, 2.35] : [0.42, 0.56, 0.75, 1.0, 1.3, 1.36, 1.4, 1.8, 2.24, 2.28, 2.4];
  const S = coqueHaute(
    P,
    {
      Z,
      haut: 2.72,
      toit: 0.2,
      av: courbe([
        [0.4, 3.62],
        [0.7, 3.7],
        [1.3, 3.68],
        [2.3, 3.5],
        [2.7, 3.4],
      ]),
      ar: () => 1.02,
      demi: courbe([
        [0.4, 1.17],
        [0.7, 1.21],
        [1.4, 1.21],
        [2.4, 1.16],
        [2.7, 1.13],
      ]),
      rayon: () => 0.2,
      bombe: 0.1,
      roues: [[av, pr, R]],
      cotes: leger ? [3.2, 1.2] : unique([3.4, 3.2, 3.15, 2.42, 2.36, 2.3, 1.6, 1.5, 1.3, ...entre(0, Math.PI, 12).map(a => av + pr * Math.cos(a))]),
    },
    q => {
      const v = leger ? 'verrefonce' : 'verre',
        h = q.z > 1.36 && q.z < 2.28;
      if (q.zone === 'avant') return q.z > 1.36 && q.z < 2.28 ? v : q.z > 1.0 && q.z < 1.3 && !leger ? 'noir' : q.z < 0.75 ? 'blanc' : 'peinture';
      if (q.zone === 'cote' && h) {
        if (leger) return v;
        if (q.x > 3.2 || q.x < 1.5 || (q.x > 2.3 && q.x < 2.42)) return 'peinture';
        return q.z < 1.4 || q.z > 2.24 || q.x > 3.15 || q.x < 1.6 ? 'noir' : v;
      }
      return q.z < 0.75 ? 'blanc' : 'peinture';
    },
  );
  // caisse à outils avec rideaux
  coqueHaute(
    P,
    {
      Z: leger ? [0.62, 0.95] : [0.58, 0.76, 0.93, 0.97, 1.3, 1.8, 2.3],
      haut: 2.63,
      toit: 0.08,
      av: () => 0.95,
      ar: () => -3.75,
      demi: () => 1.21,
      rayon: () => 0.06,
      roues: [[ar, pr, R]],
      cotes: leger ? [0.8, -3.6] : unique([0.8, 0.3, -0.6, -3.6, ...entre(0, Math.PI, 12).map(a => ar + pr * Math.cos(a))]),
    },
    q => (q.z < 0.95 ? (leger ? 'gris' : 'blanc') : 'peinture'),
  );
  const D = leger ? { ny: 1, nz: 1, dec: 0.02 } : { ny: 4, dec: 0.016 };
  colleBout(P, 'phare', S.nez, [0.68, 0.98], [0.78, 0.98], 1, D);
  P.boite('lueurgyro', 0.3, 0.16, leger ? 1.6 : 0.5, [2.9, 2.82, leger ? 0 : -0.6], [0, 0, 0], leger ? 0 : 0.06, 3);
  for (const s of [1, -1]) P.boite('lueurstop', 0.03, 0.2, 0.14, [-3.76, 0.8, s * 1.05], [0, 0, 0], leger ? 0 : 0.01, 1);
  if (!leger) {
    P.boite('lueurgyro', 0.3, 0.16, 0.5, [2.9, 2.82, 0.6], [0, 0, 0], 0.06, 2);
    P.boite('blanc', 0.28, 0.13, 0.66, [2.9, 2.81, 0], [0, 0, 0], 0.03, 2);
    for (const s of [1, -1]) P.cylindre('lueurgyro', 0.09, 0.11, 0.2, [-3.5, 2.72, s * 0.95], [0, 0, 0], 14);
    for (const s of [1, -1]) {
      for (const x of [-3.05, -1.72, -0.4])
        P.pose('image:volet', new THREE.PlaneGeometry(1.18, 1.05), [x, 1.74, s * 1.216], [0, s > 0 ? 0 : Math.PI, 0]);
      colleFlanc(P, 'jaune', () => 1.21, [-3.7, 0.9], [1.0, 1.12], { nx: 1, nz: 1, dec: 0.006, cotes: [s] });
      P.pose('image:pompiers', new THREE.PlaneGeometry(3.6, 0.32), [-1.5, 2.46, s * 1.216], [0, s > 0 ? 0 : Math.PI, 0]);
      const c = s > 0 ? 'lueurcligD' : 'lueurcligG',
        o = q => (s > 0 ? q : [-q[1], -q[0]]);
      colleBout(P, c, S.nez, o([0.9, 0.985]), [0.8, 0.96], 1, { miroir: false, ny: 2, dec: 0.024 });
      P.boite(c, 0.03, 0.09, 0.14, [-3.765, 0.98, s * 1.05], [0, 0, 0], 0.01, 1);
      P.boite('noir', 0.14, 0.5, 0.24, [3.42, 2.0, s * 1.36], [0, -s * 0.15, 0], 0.05, 3);
      P.tube(
        'noir',
        [
          [3.3, 2.3, s * 1.14],
          [3.42, 2.32, s * 1.34],
        ],
        0.02,
        6,
        3,
      );
      P.boite('verrefonce', 0.01, 0.42, 0.19, [3.345, 2.0, s * 1.36], [0, -s * 0.15, 0], 0.004, 1);
      colleFlanc(P, 'jaune', S.demi, [1.3, 3.35], [1.0, 1.12], { nx: 5, nz: 1, dec: 0.008 });
      for (const x of [2.36, 1.42]) colleFlanc(P, 'noirmat', S.demi, [x - 0.006, x + 0.006], [0.78, 2.3], { nx: 1, nz: 7, dec: 0.004 });
      P.boite('chrome', 0.18, 0.04, 0.03, [2.6, 1.22, s * 1.225], [0, 0, 0], 0.012, 2);
      P.boite('acier', 0.6, 0.05, 0.2, [2.72, 0.5, s * 1.1], [0, 0, 0], 0.01, 1);
    }
    colleBout(P, 'image:pompiersAvant', S.nez, [-0.66, 0.66], [1.05, 1.27], 1, { miroir: false, uv: true, ny: 8, dec: 0.012 });
    P.boite('noir', 0.16, 0.3, 2.3, [3.66, 0.56, 0], [0, 0, 0], 0.06, 3);
    P.pose('image:plaque', new THREE.PlaneGeometry(0.52, 0.11), [3.745, 0.58, 0], [0, Math.PI / 2, 0]);
    P.pose('image:plaque', new THREE.PlaneGeometry(0.52, 0.11), [-3.77, 0.62, 0.3], [0, -Math.PI / 2, 0]);
    // échelle sur le toit, dévidoir, coffre arrière
    for (const z of [-0.42, 0.12]) P.boite('acier', 5.2, 0.09, 0.05, [-0.9, 2.92, z], [0, 0, 0.035], 0.015, 1);
    for (let x = -3.3; x < 1.6; x += 0.34) P.cylindre('acier', 0.018, 0.018, 0.54, [x, 2.92 + (x + 0.9) * 0.035, -0.15], [Math.PI / 2, 0, 0], 6);
    P.boite('acier', 0.1, 0.24, 0.8, [1.2, 2.8, -0.15], [0, 0, 0], 0.03, 1);
    P.boite('acier', 0.1, 0.16, 0.8, [-3.2, 2.72, -0.15], [0, 0, 0], 0.03, 1);
    P.cylindre('rouge', 0.3, 0.3, 0.5, [-3.0, 2.86, 0.75], [Math.PI / 2, 0, 0], 18);
    P.pose('image:volet', new THREE.PlaneGeometry(1.5, 1.2), [-3.757, 1.72, 0], [0, -Math.PI / 2, 0]);
    P.boite('interieur', 2.3, 0.05, 2.2, [2.4, 1.05, 0], [0, 0, 0], 0.01, 1);
    P.boite('interieur', 0.45, 0.3, 2.1, [3.3, 1.25, 0], [0, 0, 0], 0.08, 2);
    for (const z of [-0.6, 0.6]) P.boite('siege', 0.13, 0.85, 0.5, [2.25, 1.6, z], [0, 0, 0.1], 0.05, 2);
    volant(P, 3.02, 1.62, -0.6, 0.22, 0.75);
    conducteur(P, 2.46, 1.2, -0.6, [3.02, 1.62, -0.6], { habit: 'noirmat', couvre: 'jaune' });
    conducteur(P, 2.46, 1.2, 0.6, null, { habit: 'noirmat', couvre: 'jaune' });
    for (const x of [av, ar]) passageRoue(P, x, R, pr, 1.17, 0.5);
    P.boite('noirmat', 7.0, 0.12, 1.6, [0, 0.55, 0], [0, 0, 0], 0.02, 1);
    for (const z of [-0.7, 0.2])
      P.tube(
        'noirmat',
        [
          [3.75, 1.36, z],
          [3.76, 1.7, z + 0.25],
          [3.72, 1.9, z + 0.5],
        ],
        0.012,
        5,
        5,
      );
  }
  const z = 1.21 - 0.17;
  return {
    P,
    roues: [
      [av, -z, true],
      [av, z, true],
      [ar, -z, false],
      [ar, z, false],
    ].map(([x, q, d]) => ({ x, y: R, z: q, r: R, dirige: d })),
    roue: () => roue(R, 0.3, { leger, camion: true, creux: 0.6, jante: 'blanc' }),
  };
}

// ── tracteur ──
function tracteur({ leger }) {
  const P = new Piece(),
    av = 1.3,
    ar = -1.05,
    ra = 0.52,
    rr = 0.8,
    r = leger ? 0 : 0.09;
  P.boite('peinture', 1.75, 0.62, 0.72, [0.98, 1.24, 0], [0, 0, -0.03], r * 1.8, 4);
  P.boite('noir', 1.6, 0.42, 0.52, [0.95, 0.78, 0], [0, 0, 0], r, 2);
  P.boite('noir', 0.05, 0.46, 0.56, [1.84, 1.2, 0], [0, 0, 0], r / 3, 1);
  for (const s of [1, -1]) P.boite('phare', 0.03, 0.12, 0.17, [1.865, 1.36, s * 0.22], [0, 0, 0], r / 4, 1);
  P.boite('noir', 1.5, 0.5, 0.9, [-0.75, 0.95, 0], [0, 0, 0], r, 2);
  P.boite('peinture', 1.35, 0.1, 1.34, [-0.62, 2.68, 0], [0, 0, 0], leger ? 0 : 0.05, 3);
  for (const s of [1, -1]) {
    // ailes arrière et montants de cabine
    if (leger) P.boite('peinture', 1.3, 0.08, 0.5, [ar, 1.68, s * 0.8]);
    else {
      P.pose(
        'peinture',
        new THREE.CylinderGeometry(rr + 0.1, rr + 0.1, 0.5, 18, 1, true, Math.PI - 1.35, 2.7),
        [ar, rr, s * 0.82],
        [Math.PI / 2, 0, 0],
      );
      P.pose(
        'noir',
        new THREE.CylinderGeometry(rr + 0.085, rr + 0.085, 0.5, 18, 1, true, Math.PI - 1.35, 2.7),
        [ar, rr, s * 0.82],
        [Math.PI / 2, 0, 0],
        [-1, 1, 1],
      );
      P.pose(
        'peinture',
        new THREE.RingGeometry(rr * 0.55, rr + 0.1, 20, 1, Math.PI / 2 - 1.35, 2.7),
        [ar, rr, s * 0.57],
        [0, s > 0 ? Math.PI : 0, 0],
      );
    }
    for (const x of [0.02, -0.62, -1.25]) P.boite('noir', 0.055, 1.25, 0.055, [x, 2.05, s * 0.6], [0, 0, 0], leger ? 0 : 0.02, 1);
    P.boite(leger ? 'verrefonce' : 'verre', 1.2, 1.12, 0.014, [-0.62, 2.06, s * 0.61], [0, 0, 0], 0);
    P.boite('lueurstop', 0.03, 0.12, 0.1, [-1.72, 1.55, s * 0.95], [0, 0, 0], r / 4, 1);
    if (!leger) {
      P.boite(s > 0 ? 'lueurcligD' : 'lueurcligG', 0.03, 0.12, 0.1, [-1.72, 1.55, s * 0.83], [0, 0, 0], 0.01, 1);
      P.boite(s > 0 ? 'lueurcligD' : 'lueurcligG', 0.05, 0.08, 0.08, [0.06, 2.5, s * 0.66], [0, 0, 0], 0.01, 1);
      P.boite('noir', 0.05, 0.26, 0.17, [0.12, 2.15, s * 0.82], [0, 0, 0], 0.03, 2);
      P.tube(
        'noir',
        [
          [0.02, 2.2, s * 0.62],
          [0.12, 2.24, s * 0.8],
        ],
        0.014,
        5,
        3,
      );
      P.boite('acier', 0.4, 0.04, 0.24, [-0.05, 0.62, s * 0.62], [0, 0, 0], 0.01, 1);
      P.boite('noir', 0.62, 0.012, 0.3, [1.0, 1.34, s * 0.37], [Math.PI / 2, 0, 0], 0.004, 1);
      P.cylindre('phare', 0.05, 0.06, 0.05, [0.08, 2.62, s * 0.45], [0, 0, -Math.PI / 2], 10);
    }
  }
  P.boite(leger ? 'verrefonce' : 'verre', 0.014, 1.05, 1.16, [0.03, 2.08, 0], [0, 0, 0], 0);
  P.boite(leger ? 'verrefonce' : 'verre', 0.014, 0.9, 1.16, [-1.25, 2.12, 0], [0, 0, 0], 0);
  if (!leger) {
    P.cylindre('noir', 0.045, 0.05, 1.15, [0.55, 2.05, 0.42], [0, 0, 0], 12);
    P.cylindre('chrome', 0.05, 0.05, 0.4, [0.55, 2.1, 0.42], [0, 0, 0], 12);
    P.boite('siege', 0.14, 0.6, 0.5, [-0.92, 1.72, 0], [0, 0, 0.12], 0.05, 2);
    P.boite('siege', 0.45, 0.12, 0.5, [-0.7, 1.42, 0], [0, 0, 0], 0.05, 2);
    volant(P, -0.12, 1.78, 0, 0.2, 0.75);
    P.cylindre('noirmat', 0.03, 0.03, 0.4, [-0.05, 1.6, 0], [0, 0, 0.3], 8);
    conducteur(P, -0.68, 1.45, 0, [-0.12, 1.78, 0], { habit: 'bleu', couvre: 'jaune' });
    P.boite('acier', 0.12, 0.12, 1.4, [av, ra, 0], [0, 0, 0], 0.03, 1);
    P.cylindre('acier', 0.1, 0.1, 1.5, [ar, rr, 0], [Math.PI / 2, 0, 0], 12);
    P.boite('noir', 0.3, 0.28, 0.66, [2.0, 0.8, 0], [0, 0, 0], 0.05, 2);
    for (const s of [1, -1]) P.boite('acier', 0.7, 0.05, 0.05, [-1.75, 0.62, s * 0.3], [0, 0, -0.1], 0.015, 1);
    P.pose('image:plaque', new THREE.PlaneGeometry(0.42, 0.1), [-1.51, 1.05, 0], [0, -Math.PI / 2, 0]);
    P.cylindre('orange', 0.06, 0.07, 0.12, [-0.9, 2.79, 0.45], [0, 0, 0], 12);
  }
  const crampons = (R, l) => {
    const Q = roue(R - 0.03, l, { leger, camion: true, creux: 0.62, jante: 'jaune' });
    if (!leger)
      for (let k = 0; k < 18; k++) {
        const a = (k * Math.PI) / 9;
        for (const s of [1, -1])
          Q.boite(
            'pneu',
            0.07,
            0.05,
            l * 0.56,
            [Math.cos(a + s * 0.09) * (R - 0.02), Math.sin(a + s * 0.09) * (R - 0.02), s * l * 0.24],
            [0, 0, a + Math.PI / 2 + s * 0.09],
            0,
          );
      }
    return Q;
  };
  return {
    P,
    roues: [
      [av, -0.72, true, ra],
      [av, 0.72, true, ra],
      [ar, -0.82, false, rr],
      [ar, 0.82, false, rr],
    ].map(([x, z, d, q]) => ({ x, y: q, z, r: q, dirige: d })),
    roue: q => crampons(q.r, q.r > 0.7 ? 0.42 : 0.3),
  };
}

// ── deux-roues ──
function moto({ leger }) {
  const P = new Piece(),
    av = 0.72,
    ar = -0.73,
    R = 0.31,
    n = leger ? 5 : 10;
  P.sphere('peinture', 0.25, [0.14, 0.88, 0], [1.25, 0.72, 0.62], n * 2, n);
  P.boite('noir', 0.5, 0.36, 0.3, [0.02, 0.5, 0], [0, 0, 0], leger ? 0 : 0.08, 3);
  P.boite('siege', 0.62, 0.1, 0.26, [-0.36, 0.83, 0], [0, 0, 0.06], leger ? 0 : 0.05, 3);
  P.boite('peinture', 0.34, 0.12, 0.2, [-0.72, 0.87, 0], [0, 0, 0.3], leger ? 0 : 0.05, 3);
  P.sphere('peinture', 0.17, [0.56, 0.98, 0], [0.9, 1.15, 0.95], n * 2, n);
  P.sphere('phare', 0.1, [0.67, 0.96, 0], [0.6, 0.8, 1], n, n);
  P.boite('lueurstop', 0.05, 0.05, 0.14, [-0.9, 0.86, 0], [0, 0, 0], leger ? 0 : 0.015, 1);
  if (!leger) {
    for (const s of [1, -1]) {
      P.tube(
        'acier',
        [
          [0.53, 0.98, s * 0.11],
          [av, R, s * 0.1],
        ],
        0.026,
        8,
        4,
      );
      P.tube(
        'noir',
        [
          [-0.1, 0.42, s * 0.09],
          [ar, R, s * 0.09],
        ],
        0.028,
        6,
        3,
      );
      P.tube(
        'noirmat',
        [
          [0.5, 1.03, s * 0.08],
          [0.42, 1.06, s * 0.3],
          [0.34, 1.05, s * 0.36],
        ],
        0.017,
        6,
        5,
      );
      P.boite('noir', 0.02, 0.09, 0.14, [0.46, 1.2, s * 0.36], [0, 0, 0], 0.01, 2);
      P.tube(
        'noir',
        [
          [0.44, 1.07, s * 0.28],
          [0.46, 1.18, s * 0.34],
        ],
        0.008,
        5,
        3,
      );
      const c = s > 0 ? 'lueurcligD' : 'lueurcligG';
      P.sphere(c, 0.03, [0.62, 0.86, s * 0.17], [1, 1, 1.4], 8, 6);
      P.sphere(c, 0.03, [-0.84, 0.8, s * 0.16], [1, 1, 1.4], 8, 6);
      P.tube(
        'bleu',
        [
          [-0.24, 0.93, s * 0.1],
          [0.1, 0.82, s * 0.22],
          [-0.06, 0.44, s * 0.2],
        ],
        0.068,
        8,
        8,
      );
      P.boite('noirmat', 0.24, 0.09, 0.1, [-0.01, 0.37, s * 0.21], [0, 0, 0], 0.03, 2);
      P.tube(
        'habit',
        [
          [-0.18, 1.34, s * 0.19],
          [0.06, 1.17, s * 0.31],
          [0.32, 1.07, s * 0.32],
        ],
        0.05,
        8,
        7,
      );
      P.sphere('noirmat', 0.052, [0.34, 1.07, s * 0.33], [1, 1, 1], 8, 6);
    }
    P.pose('verre', new THREE.SphereGeometry(0.19, 12, 6, Math.PI * 0.65, Math.PI * 0.7, 0.5, 0.8), [0.5, 1.06, 0], [0, 0, 0.35]);
    P.cylindre('chrome', 0.045, 0.055, 0.6, [-0.52, 0.42, 0.18], [0, 0, Math.PI / 2 - 0.25], 12);
    P.tube(
      'chrome',
      [
        [0.18, 0.45, 0.1],
        [0.16, 0.26, 0.14],
        [-0.24, 0.34, 0.18],
      ],
      0.024,
      6,
      8,
    );
    P.pose('peinture', new THREE.CylinderGeometry(R + 0.05, R + 0.05, 0.14, 14, 1, true, -1.15, 1.7), [av, R, 0], [Math.PI / 2, 0, 0]);
    P.sphere('habit', 0.2, [-0.24, 1.14, 0], [0.8, 1.35, 1.0], 14, 10);
    P.pose('image:plaque', new THREE.PlaneGeometry(0.21, 0.13), [-0.93, 0.72, 0], [0, -Math.PI / 2, 0]);
    conducteur(P, -0.16, 0.96, 0, null, { habit: 'habit', couvre: 'casque' });
  } else {
    P.boite('habit', 0.3, 0.6, 0.42, [-0.2, 1.15, 0]);
    P.sphere('peinture', 0.15, [-0.1, 1.58, 0], [1, 1, 1], 6, 5);
    for (const s of [1, -1]) P.boite('bleu', 0.14, 0.5, 0.12, [0.02, 0.68, s * 0.2]);
  }
  return {
    P,
    roues: [
      { x: av, y: R, z: 0, r: R, dirige: true },
      { x: ar, y: R, z: 0, r: R, dirige: false },
    ],
    roue: q => roue(R, q.dirige ? 0.12 : 0.17, { leger, creux: 0.72, branches: 6 }),
  };
}
function velo({ leger }) {
  const P = new Piece(),
    av = 0.52,
    ar = -0.53,
    R = 0.34,
    T = (a, b, r = 0.018, m = 'peinture') => P.tube(m, [a, b], r, leger ? 4 : 8, 1);
  const pe = [0.0, 0.3, 0],
    se = [-0.17, 0.86, 0],
    dir = [0.36, 0.82, 0],
    ba = [0.4, 0.66, 0];
  T(pe, se);
  T(se, dir);
  T(pe, ba, 0.022);
  T(dir, ba, 0.022);
  for (const s of [1, -1]) {
    T(se, [ar, R, s * 0.06], 0.011);
    T(pe, [ar, R, s * 0.06], 0.012);
    T(ba, [av, R, s * 0.06], 0.014);
    T([0.34, 0.95, 0], [0.38, 0.98, s * 0.27], 0.013, 'noirmat');
  }
  T(dir, [0.34, 0.95, 0], 0.016, 'noirmat');
  T(se, [-0.19, 0.95, 0], 0.014, 'acier');
  P.boite('siege', 0.25, 0.06, 0.14, [-0.2, 0.97, 0], [0, 0, 0], leger ? 0 : 0.025, 2);
  P.boite('lueurstop', 0.02, 0.05, 0.05, [-0.27, 0.8, 0], [0, 0, 0], 0);
  P.boite('phare', 0.04, 0.05, 0.05, [0.42, 0.9, 0], [0, 0, 0], 0);
  if (!leger) {
    P.cylindre('acier', 0.09, 0.09, 0.012, [0, 0.3, 0.06], [Math.PI / 2, 0, 0], 18);
    for (const s of [1, -1]) {
      P.boite('noirmat', 0.02, 0.17, 0.015, [s * 0.05, 0.3 - s * 0.06, s * 0.09], [0, 0, 0.7], 0, 1);
      P.boite('noirmat', 0.1, 0.025, 0.08, [s * 0.1, 0.3 - s * 0.12, s * 0.14], [0, 0, 0], 0.01, 1);
      P.tube(
        'bleu',
        [
          [-0.17, 1.0, s * 0.08],
          [0.16, 0.78 - s * 0.05, s * 0.12],
          [s * 0.1, 0.36 - s * 0.12, s * 0.13],
        ],
        0.058,
        8,
        8,
      );
      P.tube(
        'jaune',
        [
          [-0.13, 1.4, s * 0.15],
          [0.12, 1.2, s * 0.24],
          [0.37, 1.0, s * 0.26],
        ],
        0.042,
        7,
        6,
      );
      P.sphere('peau', 0.045, [0.38, 1.0, s * 0.27], [1, 1, 1], 8, 6);
    }
    conducteur(P, -0.12, 0.98, 0, null, { habit: 'jaune', couvre: 'casque' });
  } else {
    P.boite('jaune', 0.26, 0.55, 0.36, [-0.08, 1.2, 0]);
    P.sphere('peinture', 0.13, [0, 1.6, 0], [1, 1, 1], 6, 5);
    for (const s of [1, -1]) P.boite('bleu', 0.12, 0.6, 0.1, [0.04, 0.68, s * 0.1]);
  }
  return {
    P,
    roues: [
      { x: av, y: R, z: 0, r: R, dirige: true },
      { x: ar, y: R, z: 0, r: R, dirige: false },
    ],
    roue: () => {
      const Q = new Piece();
      if (leger) return roue(R, 0.04, { leger });
      Q.pose('pneu', new THREE.TorusGeometry(R - 0.02, 0.02, 8, 32));
      Q.pose('acier', new THREE.TorusGeometry(R - 0.045, 0.01, 6, 32));
      for (let k = 0; k < 14; k++) {
        const a = (k * Math.PI) / 7;
        Q.boite(
          'acier',
          R - 0.05,
          0.004,
          0.004,
          [(Math.cos(a) * (R - 0.05)) / 2, (Math.sin(a) * (R - 0.05)) / 2, (k % 2 ? 1 : -1) * 0.012],
          [0, 0, a],
          0,
        );
      }
      Q.cylindre('acier', 0.022, 0.022, 0.09, [0, 0, 0], [Math.PI / 2, 0, 0], 10);
      return Q;
    },
  };
}

export const ROUTIERS = {
  citadine: o => voiture({ ...CITADINE, ...o }),
  berline: o => voiture({ ...BERLINE, ...o }),
  police: o => voiture({ ...POLICE, ...o }),
  camionnette,
  camion: camionnette, // le temps de lire camion.glb : ce porteur n'existe que dans le trafic
  bus,
  pompiers,
  tracteur,
  moto,
  velo,
};
export const COULEURS = {
  citadine: 0xa81219,
  berline: 0x24476e,
  police: 0xf4f5f6,
  camionnette: 0xf3f3f0,
  camion: 0xe8eaeb,
  bus: 0xf6c21c,
  pompiers: 0xc21a1c,
  tracteur: 0x2f7d3a,
  moto: 0xd8451a,
  velo: 0xc8161f,
  avion: 0xf3f3ef,
  canadair: 0xf5b81a,
  helico: 0xf5b81a,
};
