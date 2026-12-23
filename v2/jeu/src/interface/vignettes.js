// Vignettes des destinations : petites scènes dessinées (SVG 200 x 130), une par lieu, dans le style d'un album pour enfants.
// Chaque scène = un fond (mer, montagne, neige, plaine, ville, grotte) et un sujet au trait.
const N = '#1d2b4f',
  SANG = '#d5232f',
  OR = '#f7c42d',
  PIERRE = '#ecd3a3',
  PIERRE2 = '#d9b97e',
  BRIQUE = '#cf5a3c',
  VERT = '#6faa55',
  VERT2 = '#4c8a48',
  MER = '#2f9dc6',
  NEIGE = '#ffffff',
  TUILE = '#e0693f',
  CREME = '#fff7e6';

// ── traits de base ──
const R = (x, y, w, h, f, r = 0) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${f}"/>`;
const P = (d, f = 'none', x = '') => `<path d="${d}" fill="${f}" ${x}/>`;
const C = (x, y, r, f = 'none') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}"/>`;
const E = (x, y, a, b, f = 'none', t = 0) =>
  `<ellipse cx="${x}" cy="${y}" rx="${a}" ry="${b}" fill="${f}"${t ? ` transform="rotate(${t} ${x} ${y})"` : ''}/>`;
const L = (d, c = N, w = 2.4) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}"/>`;
const trait = s => `<g stroke="${N}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round">${s}</g>`;
const place = (x, y, e, s) => `<g transform="translate(${x} ${y}) scale(${e})">${s}</g>`;
const texte = (x, y, t, taille = 9, c = N) =>
  `<text x="${x}" y="${y}" font-size="${taille}" font-weight="800" text-anchor="middle" fill="${c}" font-family="'Baloo 2',sans-serif" stroke="none">${t}</text>`;

// ── fonds ──
const ciel = (c = '#aee3f5') => R(0, 0, 200, 130, c);
const soleil = (x = 168, y = 26, r = 13) => C(x, y, r + 6, '#ffe9a8') + C(x, y, r, OR);
const nuage = (x, y, e = 1) => place(x, y, e, P('M0 12a9 9 0 019-10 12 12 0 0122-1 9 9 0 0111 11z', '#fff'));
const vagues = y => L(`M8 ${y}q6-4 12 0t12 0M70 ${y + 8}q6-4 12 0t12 0M130 ${y + 2}q6-4 12 0t12 0M168 ${y + 12}q6-4 12 0`, '#8fd4ea', 2);
const chaine = (c = '#8fb5cf', n = true) =>
  P('M0 74L30 44l18 16 26-34 22 26 16-14 28 30 22-20 38 28v60H0z', c) +
  (n ? P('M74 26L60 44l8 4 7-5 6 6 6-9zM30 44l-9 9 8 1 5-3 5 2zM112 38l-9 8 8 3 6-4 6 2z', NEIGE) : '');
const canigouLoin =
  P('M0 82l34-22 22 6 30-28 16 12 12-10 40 32 46 14v44H0z', '#9dbbd6') + P('M86 38L72 52l9 1 6-5 7 6 8-4zM114 40l-8 8 9 3 6-4z', NEIGE);
const FONDS = {
  mer: () => ciel() + soleil() + nuage(20, 18) + R(0, 72, 200, 58, MER) + vagues(88),
  plage: () => ciel() + soleil() + nuage(22, 14) + R(0, 58, 200, 40, MER) + vagues(68) + P('M0 96q60-14 110-6t90-6v46H0z', '#f6dfa4'),
  mont: () => ciel() + soleil(28, 24, 10) + chaine() + P('M0 96q50-20 100-8t100-6v48H0z', VERT),
  neige: () => ciel('#a5d8f3') + chaine('#7fa6c6') + P('M0 92q60-22 110-8t90-8v54H0z', NEIGE) + P('M0 116q70-12 200 0v14H0z', '#dcecf7'),
  plaine: () =>
    ciel() + soleil(170, 22, 10) + canigouLoin + P('M0 92q100-14 200 0v38H0z', '#a8c96a') + L('M0 112q100-12 200 0M0 124q100-10 200 0', '#8bb254', 3),
  ville: () =>
    ciel('#ffe3b0') + nuage(130, 14) + P('M0 90l14-12 14 12v-8l18-12 18 12v6l16-10 14 10h12l18-14 18 14v-6l16-10 16 10v4l26-10v52H0z', '#f0b27a'),
  grotte: c => R(0, 0, 200, 130, c) + P('M0 0h200v26q-20-14-40 0t-30-4-34 6-36-8-34 8-26-6z', '#00000055') + E(100, 118, 110, 24, '#00000040'),
};

// ── éléments répétés ──
const creneaux = (x, y, w, n, h = 6) => {
  const l = w / (2 * n - 1);
  let d = `M${x} ${y}`;
  for (let i = 0; i < n; i++) d += `v${-h}h${l}v${h}` + (i < n - 1 ? `h${l}` : '');
  return d;
};
const donjon = (x, y, w, h, f = PIERRE, n = 3) => P(creneaux(x, y, w, n) + `v${h}h${-w}z`, f);
const meurtriere = (x, y) => L(`M${x} ${y}v7`, N, 3);
const drapeau = (x, y, h = 16) =>
  L(`M${x} ${y}v${-h}`) + P(`M${x} ${y - h}h15v9h-15z`, OR) + L(`M${x + 1} ${y - h + 3}h13M${x + 1} ${y - h + 6.5}h13`, SANG, 1.8);
const maison = (x, y, w, h, toit = TUILE, mur = CREME) =>
  R(x, y, w, h, mur) +
  P(`M${x - 3} ${y}L${x + w / 2} ${y - w * 0.45}L${x + w + 3} ${y}z`, toit) +
  R(x + w * 0.36, y + h - Math.min(12, h * 0.6), w * 0.28, Math.min(12, h * 0.6), '#4b7fb5');
const sapin = (x, y, h, neige) =>
  L(`M${x} ${y}v-5`, '#7a4b28', 4) +
  P(
    `M${x} ${y - h}l${h * 0.24} ${h * 0.38}h-5l${h * 0.2} ${h * 0.28}h-5l${h * 0.18} ${h * 0.22}h${-h * 0.82}l${h * 0.18}${-h * 0.22}h-5l${h * 0.2} ${-h * 0.28}h-5z`,
    neige ? '#5d9c78' : VERT2,
  ) +
  (neige ? P(`M${x} ${y - h}l${h * 0.17} ${h * 0.27}q${-h * 0.1} ${h * 0.06} ${-h * 0.17} 0t${-h * 0.17} 0z`, NEIGE) : '');
const arbre = (x, y, r, f = VERT2) => L(`M${x} ${y}v${-r}`, '#7a4b28', 4) + C(x, y - r * 1.7, r, f);
const voilier = (x, y, e, a, b) =>
  place(
    x,
    y,
    e,
    L('M0 0v-34') + P('M2 -32q16 12 17 28H2z', a) + P('M-2 -28q-12 10-13 24H-2z', b) + P('M-20 0h42q-4 11-10 11h-22q-7 0-10-11z', '#fff'),
  );
const barque = (x, y, e, f) =>
  place(
    x,
    y,
    e,
    L('M0 2v-24') + P('M0 -22q20 6 24 20L0 -4z', '#fff') + P('M-22 0q22 7 46-3-2 14-12 15h-22q-9-1-12-12z', f) + L('M-18 5q20 5 38-2', OR, 2.2),
  );
const wagonJaune = (x, y) =>
  R(x, y, 44, 20, OR, 4) +
  L(`M${x + 2} ${y + 14}h40`, SANG, 3.4) +
  R(x + 5, y + 4, 8, 7, '#bfe8f7', 1.5) +
  R(x + 18, y + 4, 8, 7, '#bfe8f7', 1.5) +
  R(x + 31, y + 4, 8, 7, '#bfe8f7', 1.5) +
  C(x + 10, y + 21, 3.4, '#5b667d') +
  C(x + 34, y + 21, 3.4, '#5b667d');
const oeil = (x, y, r = 2.6) => C(x, y, r, N);
const nez = (x, y, f, bande) =>
  P(`M${x} ${y + 40}V${y + 12}q0-12 17-12t17 12v28z`, f) +
  R(x + 6, y + 10, 22, 11, '#bfe8f7', 3) +
  L(`M${x + 2} ${y + 28}h30`, bande, 5) +
  C(x + 7, y + 35, 2.6, '#fff') +
  C(x + 27, y + 35, 2.6, '#fff');
const palmier = (x, y, h) =>
  L(`M${x} ${y}q4 ${-h / 2} 0 ${-h}`, '#9a6a3a', 5) +
  P(`M${x} ${y - h}q-16-8-22 6 12-4 22-4 12 0 22 4-6-14-22-6z`, VERT2) +
  P(`M${x} ${y - h}q-10-14-20-8 12 0 20 8 8-8 20-8-10-6-20 8z`, VERT);
const arcades = (x, y, n, w, h, f, trou) => {
  let d = '';
  for (let i = 0; i < n; i++) d += `M${x + i * w + 3} ${y + h}v${-(h - w / 2 - 2)}a${w / 2 - 3} ${w / 2 - 3} 0 01${w - 6} 0v${h - w / 2 - 2}z`;
  return R(x, y - 5, n * w, h + 5, f) + P(d, trou);
};

// ── les scènes ──
const SCENES = {
  collioure: () =>
    ciel() +
    soleil(172, 22, 10) +
    P('M0 70q40-26 90-14t110-6v30H0z', VERT) +
    R(0, 80, 200, 50, MER) +
    vagues(110) +
    trait(
      R(58, 62, 62, 26, '#f5d7a8') +
        P('M54 62l35-13 35 13z', TUILE) +
        P('M36 90V36h22v54z', PIERRE) +
        R(34, 32, 26, 6, PIERRE2) +
        P('M37 32q-1-15 10-19 11 4 10 19z', '#e58d86') +
        L('M47 13V6M44 9h6') +
        R(43, 42, 8, 11, N, 4) +
        P('M20 88h112v6H20z', PIERRE2) +
        barque(164, 104, 0.85, SANG) +
        barque(104, 114, 0.7, '#2f6fb0'),
    ),
  plage: () =>
    FONDS.plage() +
    trait(
      donjon(62, 74, 26, 36, '#f0c878') +
        donjon(112, 74, 26, 36, '#f0c878') +
        donjon(84, 88, 32, 24, '#e9bb66', 4) +
        P('M94 112v-8a6 6 0 0112 0v8z', '#a8752f') +
        drapeau(75, 68) +
        P('M156 98h20l-3 18h-14z', SANG) +
        L('M157 98q9-14 18 0') +
        P('M34 118l10-22', 'none') +
        P('M42 98l-4-2 5-12 8 4-4 12z', '#2f6fb0'),
    ),
  cabanon: () =>
    FONDS.plage() +
    trait(
      maison(48, 68, 42, 34, TUILE, '#fff') +
        maison(98, 74, 34, 28, '#2f6fb0', '#ffe9a8') +
        R(54, 74, 9, 10, '#bfe8f7') +
        P('M142 112q18 6 38-2-3 12-10 12h-18q-8 0-10-10z', '#4fae9a') +
        L('M150 110l18-18'),
    ),
  parasol: () =>
    FONDS.plage() +
    trait(
      L('M92 112L104 44', N, 4) +
        P('M62 62q10-30 44-28 32 6 36 36-10-6-19 0-9-9-20-5-9-10-20-6-10-6-21 3z', SANG) +
        P('M83 59q4-20 23-25 14 12 17 36-9-9-20-5-9-10-20-6z', OR) +
        P('M112 112l50-10 14 12-52 12z', '#fff') +
        L('M124 110l13 12M140 107l13 11', SANG, 4) +
        C(48, 112, 9, '#fff') +
        P('M48 103a9 9 0 010 18q-5-9 0-18z', '#2f6fb0'),
    ),
  voiliers: () =>
    FONDS.mer() + trait(voilier(54, 98, 1.1, '#fff', SANG) + voilier(150, 92, 0.85, OR, '#fff') + voilier(102, 114, 1.2, '#fff', '#2f6fb0')),
  paquebot: () =>
    FONDS.plage() +
    trait(
      P('M18 74h158l-14 34H36z', '#fff') +
        L('M24 88h146', '#2f6fb0', 5) +
        P('M46 74V58h92v16z', CREME) +
        P('M62 58V46h60v12z', '#fff') +
        P('M80 46l3-22h20l3 22z', SANG) +
        L('M82 32h22', '#fff', 5) +
        L('M54 66h78', '#5fb8dc', 4) +
        L('M150 74V40M150 42l-12 30', N, 2) +
        texte(130, 102, 'LYDIA', 10),
    ) +
    P('M0 108q70-10 200 0v22H0z', '#f0d08c'),
  peche: () =>
    FONDS.mer() +
    trait(
      P('M34 84h22v-22h36v22h64q4 0 2 6l-9 20H48q-8 0-14-26z', '#2f6fb0') +
        P('M56 62h36v22H56z', '#fff') +
        R(62, 67, 9, 8, '#bfe8f7') +
        R(77, 67, 9, 8, '#bfe8f7') +
        L('M116 84V34M116 36l34 40M116 38L92 62') +
        L('M38 94h112', '#fff', 3) +
        P('M130 84q8-12 18 0z', '#e8a13a'),
    ) +
    L('M160 46q6-7 11 0 6-7 11 0', '#fff', 3),
  phare: () =>
    ciel('#ffd9a0') +
    soleil(26, 60, 12) +
    R(0, 82, 200, 48, MER) +
    vagues(100) +
    P('M120 40L10 18v24zM120 40L200 14v28z', '#fff3c4') +
    trait(
      P('M64 130q4-34 40-40h44q36 6 52 40z', '#a08667') +
        P('M106 92l4-40h20l4 40z', PIERRE) +
        R(105, 46, 30, 6, PIERRE2) +
        R(112, 34, 16, 12, '#fff3a8') +
        P('M109 34q11-14 22 0z', SANG) +
        R(116, 64, 7, 9, '#4b7fb5') +
        R(136, 76, 24, 16, '#fff') +
        P('M134 76l14-9 14 9z', TUILE),
    ),
  'phare-rouge': () =>
    FONDS.mer() +
    trait(
      P('M0 130V96q30-14 70-10t60 44z', '#8f7a5f') +
        P('M42 88l4-34h18l4 34z', '#fff') +
        L('M44 76h23M45 65h21', SANG, 6) +
        R(42, 48, 26, 6, '#fff') +
        R(48, 38, 14, 10, '#fff3a8') +
        P('M45 38q10-12 20 0z', SANG) +
        L('M128 116V74') +
        R(110, 60, 38, 20, '#2f6fb0', 3) +
        texte(129, 74, 'ESPAGNE', 7.5, '#fff'),
    ),
  'vignes-mer': () =>
    FONDS.mer() +
    trait(P('M0 130V84q40-6 80 10t70 36z', '#b98b57')) +
    L('M4 94q36-2 66 12M2 106q34-2 58 12M2 118q24 0 40 8', VERT2, 7) +
    trait(
      place(
        148,
        82,
        1.1,
        [
          [-10, 0],
          [0, 0],
          [10, 0],
          [-5, 9],
          [5, 9],
          [0, 18],
        ]
          .map(q => C(...q, 6, '#7a4bb0'))
          .join('') +
          L('M0 -6v-9') +
          P('M0 -10q12-10 20 0-8 8-20 0z', VERT),
      ),
    ),
  flamants: () =>
    ciel('#ffd7c2') +
    soleil(164, 34, 13) +
    R(0, 78, 200, 52, '#8cc9d8') +
    vagues(96) +
    trait(
      [
        [66, 58, 1],
        [128, 66, 0.8],
      ]
        .map(([x, y, e]) =>
          place(
            x,
            y,
            e,
            L('M-4 14v40M6 14v26l-10 4') +
              E(0, 4, 20, 12, '#f58fa8', -8) +
              P('M-18 0l-12 8 14 2z', '#e76a8b') +
              L('M16 0C34-6 10-26 26-32', '#f58fa8', 6) +
              C(28, -32, 6, '#f58fa8') +
              P('M32 -34q10 2 6 11-4-4-7-6z', N) +
              C(28, -33, 1.4, N),
          ),
        )
        .join(''),
    ),
  canigou: () =>
    ciel('#ffd9c4') +
    nuage(12, 28) +
    nuage(150, 20, 0.9) +
    trait(P('M0 112l44-42 16 8 34-56 16 18 14-12 40 48 36 36z', '#7d9fc4') + P('M94 22L70 62l12-4 8 10 10-12 12 8 8-10 20 6-26-32-14 12z', NEIGE)) +
    P('M0 108q100-18 200 0v22H0z', VERT) +
    trait([22, 58, 94, 130, 166].map(x => arbre(x + 8, 124, 9, '#f5a6b8')).join('')),
  'lac-montagne': () =>
    ciel() +
    soleil(28, 22, 9) +
    trait(
      P('M-6 88l46-54 22 24 34-44 32 38 16-16 62 52z', '#8397ab') +
        P('M40 34L26 50l10 3 6-6 10 6 6-1zM96 14L76 38l12 0 8-8 10 10 10-2zM144 36l-10 10 10 4 6-5 12 3z', NEIGE),
    ) +
    E(100, 104, 104, 22, MER) +
    L('M40 100h30M96 110h44M130 98h26', '#8fd4ea', 3) +
    trait(sapin(18, 104, 30) + sapin(182, 102, 34)),
  'lac-foret': () =>
    ciel() +
    soleil(166, 24, 11) +
    P('M0 74q50-24 100-10t100-8v40H0z', '#8bb86c') +
    trait([12, 34, 56, 78, 122, 144, 166, 188].map((x, i) => sapin(x, 84 + (i % 2) * 5, 34 + (i % 3) * 6)).join('')) +
    P('M0 96q100-14 200 0v34H0z', MER) +
    trait(P('M84 112h40q-5 9-10 9H94q-6 0-10-9z', SANG) + C(98, 104, 5, '#f2c9a0') + C(112, 104, 5, '#f2c9a0') + L('M88 118l-14-14M120 118l16-12')),
  'soleil-neige': () =>
    FONDS.neige() +
    trait(
      C(142, 36, 19, OR) +
        L('M142 8V3M142 69v5M114 36h-5M170 36h5M122 16l-4-4M162 16l4-4M122 56l-4 4M162 56l4 4', '#e8a13a', 4) +
        oeil(135, 33) +
        oeil(149, 33) +
        L('M133 42q9 8 18 0'),
    ) +
    trait(
      maison(40, 82, 44, 28, '#8a4f2c', '#d99a5b') + P('M36 82l26-20 26 20-5 3-21-15-21 15z', NEIGE) + sapin(104, 112, 30, 1) + sapin(18, 114, 34, 1),
    ),
  telecabine: () =>
    FONDS.neige() +
    trait(
      sapin(22, 114, 36, 1) +
        sapin(176, 116, 40, 1) +
        sapin(150, 110, 26, 1) +
        L('M0 22L200 50', N, 3) +
        L('M98 36v14') +
        R(74, 50, 48, 40, SANG, 12) +
        R(80, 57, 16, 16, '#bfe8f7', 4) +
        R(100, 57, 16, 16, '#bfe8f7', 4) +
        L('M75 80h46', OR, 5) +
        C(88, 68, 4, '#f2c9a0') +
        C(108, 68, 4, '#f2c9a0'),
    ),
  ski: () =>
    ciel('#a5d8f3') +
    chaine('#7fa6c6') +
    P('M0 60L200 118v12H0z', NEIGE) +
    L('M0 78l110 32M30 78l90 26', '#c5dff0', 3) +
    trait(
      L('M92 104l52 16q6 2 7-3', SANG, 4) +
        L('M112 104l-2-18 14-14M110 86l16 8-2 14', '#2f6fb0', 8) +
        L('M122 74l16 8 8 22', N, 2.4) +
        L('M120 74l18 6', '#2f6fb0', 7) +
        C(128, 60, 9, '#f2c9a0') +
        P('M119 58q1-11 11-10 8 1 7 9z', OR) +
        sapin(26, 74, 30, 1),
    ),
  'sapins-neige': () =>
    FONDS.neige() +
    trait(
      [
        [24, 106, 50],
        [58, 98, 38],
        [146, 100, 42],
        [180, 110, 54],
      ]
        .map(q => sapin(...q, 1))
        .join('') +
        P('M78 104h46v6H78z', '#c98444') +
        L('M80 116h42q8 0 8-8M88 110v6M114 110v6', SANG, 4) +
        C(100, 88, 7, '#f2c9a0') +
        P('M93 87q0-10 8-9 7 1 6 8z', SANG) +
        P('M90 104q0-10 10-10t10 10z', '#2f6fb0'),
    ),
  gorges: () =>
    ciel() +
    P('M70 0h60v130H70z', '#d7eff8') +
    trait(
      P('M0 0h84l-8 34 8 26-12 30 8 40H0z', '#cdb79a') +
        P('M200 0h-76l6 30-10 30 14 32-10 38h76z', '#b9a183') +
        P('M64 104q40-12 72 2v10q-36-12-72 0z', '#8d97a8') +
        place(100, 98, 0.5, P('M-22 8c0-6 4-8 9-9l5-8h16l8 9c5 1 7 3 7 9z', SANG) + C(-12, 9, 5, '#fff') + C(12, 9, 5, '#fff')) +
        R(20, 44, 26, 16, '#fff') +
        P('M17 44l16-10 16 10z', TUILE) +
        P('M30 34v-9h6v9', '#fff'),
    ) +
    L('M100 130q-6-6 0-10', MER, 8),
  orgues: () =>
    ciel() +
    soleil(26, 24, 10) +
    P('M0 96q100-16 200 0v34H0z', '#d9b36c') +
    trait(
      [
        [30, 40, 18],
        [56, 26, 20],
        [84, 44, 16],
        [108, 18, 22],
        [138, 34, 18],
        [164, 50, 18],
      ]
        .map(
          ([x, y, w], i) =>
            P(`M${x} 112q2-${(112 - y) / 2} 3-${112 - y}h${w - 6}q2 ${(112 - y) / 2} 3 ${112 - y}z`, i % 2 ? '#f2c98a' : '#e9b36b') +
            E(x + w / 2, y - 1, w * 0.62, 6, '#a9764a'),
        )
        .join(''),
    ) +
    L('M36 70v30M64 60v40M116 56v46M146 66v34', '#cf9550', 2.4),
  'lac-canigou': () =>
    ciel() +
    canigouLoin +
    P('M0 78q100-10 200 0v10H0z', VERT) +
    R(0, 84, 200, 46, MER) +
    vagues(98) +
    trait(voilier(132, 106, 1, SANG, OR) + C(48, 108, 6, '#f2c9a0') + E(48, 114, 14, 5, OR) + E(48, 113, 6, 2.4, MER)),
  barrage: () =>
    ciel() +
    chaine('#93b48a', false) +
    trait(
      R(-4, 54, 208, 14, MER) +
        P('M26 58h148l-14 60H40z', '#d8dde3') +
        P('M20 52h160v9H20z', '#b9c2cc') +
        P('M76 61h12v54H76zM112 61h12v54h-12z', '#e9f7fc') +
        L('M56 66l6 48M100 64v52M144 66l-6 48', '#b9c2cc', 2),
    ) +
    P('M0 114q100-10 200 0v16H0z', MER) +
    L('M70 118h26M106 120h28', '#e9f7fc', 4),
  ermitage: () =>
    ciel() +
    soleil(30, 24, 10) +
    P('M0 108q30-4 60-34t44-28 46 30 50 28v26H0z', VERT) +
    P('M0 116h200v14H0z', '#a8c96a') +
    trait(
      R(80, 40, 36, 20, '#fff') +
        P('M76 40l22-12 22 12z', TUILE) +
        R(112, 28, 12, 32, '#fff') +
        P('M110 28l8-9 8 9z', TUILE) +
        R(92, 48, 9, 12, '#8a5a2b', 4) +
        L('M118 19v-7M115 15h6'),
    ) +
    L('M104 62q-20 16 4 26t-6 28', '#f2e2b8', 5),
  rochers: () =>
    FONDS.mont() +
    trait(
      E(70, 104, 40, 20, '#c3bcb3') +
        E(128, 102, 36, 22, '#aca59d') +
        E(96, 74, 30, 17, '#d6d0c8', -8) +
        E(104, 48, 20, 12, '#bdb6ad', 10) +
        C(140, 68, 6, '#f2c9a0') +
        L('M139 75v14M139 78l-12-7M139 80l10-8', SANG, 5),
    ),
  castillet: () =>
    ciel() +
    soleil(170, 24, 10) +
    nuage(14, 20) +
    P('M0 108h200v22H0z', '#e8d7b0') +
    trait(
      donjon(66, 48, 68, 62, BRIQUE, 6) +
        P('M44 112V52h30v60zM126 112V52h30v60z', '#c04f33') +
        P(creneaux(41, 52, 36, 4, 7) + 'v6h-36z', CREME) +
        P(creneaux(123, 52, 36, 4, 7) + 'v6h-36z', CREME) +
        P('M88 42V26h20v16z', BRIQUE) +
        P('M86 26q12-16 24 0z', '#c04f33') +
        drapeau(98, 16, 13) +
        P('M86 112V92a14 14 0 0128 0v20z', '#5a2417') +
        meurtriere(59, 74) +
        meurtriere(141, 74),
    ),
  palais: () =>
    ciel() +
    soleil(26, 24, 10) +
    P('M0 108h200v22H0z', '#e8d7b0') +
    trait(
      donjon(26, 62, 148, 50, PIERRE, 9) +
        arcades(44, 80, 6, 18, 32, PIERRE2, '#7a5a34') +
        donjon(82, 34, 36, 40, PIERRE, 4) +
        P('M92 74V58a8 8 0 0116 0v16z', '#e8837c') +
        drapeau(100, 28, 14) +
        palmier(16, 116, 44) +
        palmier(186, 118, 38),
    ),
  'chateau-mer': () =>
    FONDS.mer() +
    trait(
      donjon(24, 64, 60, 36, PIERRE, 5) +
        donjon(78, 42, 40, 58, PIERRE2, 4) +
        donjon(114, 58, 62, 42, PIERRE, 5) +
        P('M16 100h170l-8 10H24z', '#a08667') +
        drapeau(98, 36) +
        meurtriere(98, 58) +
        meurtriere(46, 78) +
        meurtriere(146, 74),
    ) +
    L('M10 112h60M96 116h80', '#fff', 3),
  'fort-etoile': () =>
    FONDS.mer() +
    P('M0 130q30-46 100-48t100 48z', VERT) +
    trait(
      P('M44 104l16-26 40-10 40 10 16 26-56 12z', PIERRE) +
        P('M44 104l56 12 56-12v9l-56 13-56-13z', PIERRE2) +
        donjon(82, 46, 36, 34, PIERRE, 4) +
        drapeau(100, 40),
    ),
  forteresse: () =>
    FONDS.plaine() +
    trait(
      P('M10 112V76q0-5 5-5h170q5 0 5 5v36z', '#e3a567') +
        P('M4 116V70q14-10 32 0v46zM164 116V70q18-10 32 0v46z', '#d08e50') +
        donjon(76, 52, 48, 60, '#e3a567', 5) +
        P('M90 112V96a10 10 0 0120 0v16z', '#5a3a1e') +
        drapeau(100, 46) +
        meurtriere(20, 86) +
        meurtriere(180, 86),
    ) +
    P('M0 114h200v16H0z', '#7ec3d8'),
  'fort-montagne': () =>
    ciel() +
    trait(P('M0 130L74 34h60l66 96z', '#93a978') + donjon(70, 28, 64, 22, PIERRE, 6) + donjon(112, 18, 20, 20, PIERRE2, 3) + drapeau(122, 12, 11)) +
    L('M100 52l-10 12 14 10-14 12 14 12-14 12 12 10', '#fff', 5) +
    trait(maison(22, 112, 20, 14) + maison(148, 112, 22, 14)),
  'chateau-village': () =>
    FONDS.plaine() +
    trait(
      P('M40 116q10-50 60-54t60 54z', VERT) +
        donjon(74, 34, 46, 32, PIERRE, 5) +
        donjon(110, 24, 18, 42, PIERRE2, 3) +
        maison(50, 92, 22, 16) +
        maison(76, 82, 22, 16) +
        maison(102, 86, 22, 16) +
        maison(128, 96, 22, 16) +
        maison(86, 106, 24, 16),
    ),
  'fort-frontiere': () =>
    FONDS.mont() +
    trait(
      P('M36 98q26-40 64-42t64 42z', VERT2) +
        donjon(62, 50, 76, 24, PIERRE, 7) +
        donjon(88, 36, 24, 22, PIERRE2, 3) +
        drapeau(100, 30, 13) +
        P('M84 130l10-32h12l10 32z', '#8d97a8') +
        L('M100 104v6M100 116v8', '#fff', 2.4) +
        L('M154 122V90') +
        R(136, 80, 36, 18, '#2f6fb0', 3) +
        texte(154, 93, 'ESPAGNE', 7, '#fff'),
    ),
  'fort-ours': () =>
    FONDS.mont() +
    trait(
      donjon(108, 46, 66, 26, PIERRE, 6) +
        P('M52 128q-4-40 30-42t34 42z', '#6b4a34') +
        C(84, 74, 21, '#6b4a34') +
        C(68, 58, 7, '#6b4a34') +
        C(100, 58, 7, '#6b4a34') +
        E(84, 82, 10, 8, '#c99a6e') +
        E(84, 78, 4, 3, N) +
        oeil(76, 70) +
        oeil(92, 70) +
        L('M66 96q18 8 36 0', SANG, 6),
    ),
  citadelle: () =>
    FONDS.neige() +
    trait(
      P('M14 112l12-40h148l12 40z', PIERRE) +
        P(creneaux(26, 72, 148, 9), PIERRE) +
        P('M84 112V88a16 16 0 0132 0v24z', '#5a3a1e') +
        P('M80 88l20-20 20 20', PIERRE2) +
        L('M40 74l-6 36M70 74l-2 36M130 74l2 36M160 74l6 36', PIERRE2, 3) +
        maison(44, 58, 20, 12) +
        maison(134, 58, 20, 12) +
        drapeau(100, 66, 18),
    ),
  tour: () =>
    ciel('#6f6fae') +
    C(160, 24, 9, '#ffe9a8') +
    P('M0 130V96q40-34 90-34t110 40v28z', '#4d5f58') +
    trait(
      donjon(84, 34, 32, 50, PIERRE, 3) +
        meurtriere(100, 52) +
        P('M86 28q-6-12 6-20 0 6 5 7 0-9 8-13-1 9 6 14 4 5 2 12z', '#f2752f') +
        P('M94 28q-2-7 5-11 6 5 5 11z', OR),
    ) +
    C(36, 22, 1.6, '#fff') +
    C(62, 34, 1.4, '#fff') +
    C(130, 48, 1.4, '#fff'),
  'chateau-conte': () =>
    ciel() +
    R(0, 74, 200, 18, MER) +
    P('M0 98q100-22 200 0v32H0z', VERT) +
    trait(
      R(66, 60, 68, 46, '#fff') +
        R(56, 44, 18, 62, '#fff') +
        R(126, 44, 18, 62, '#fff') +
        R(90, 38, 20, 68, '#fff') +
        P('M53 44l12-24 12 24zM123 44l12-24 12 24zM87 38l13-28 13 28z', '#3f7fc1') +
        P('M92 106V94a8 8 0 0116 0v12z', '#8a5a2b') +
        R(96, 52, 8, 11, '#bfe8f7', 4) +
        R(61, 58, 8, 10, '#bfe8f7', 4) +
        R(131, 58, 8, 10, '#bfe8f7', 4),
    ) +
    L('M10 118h34M156 118h36M14 126h30M160 126h30', VERT2, 5),
  'abbaye-montagne': () =>
    FONDS.mont() +
    trait(
      P('M54 130l18-46h60l22 46z', '#a08667') +
        R(70, 58, 62, 26, PIERRE) +
        P('M66 58l35-12 35 12z', TUILE) +
        donjon(112, 30, 24, 54, PIERRE2, 3) +
        R(119, 38, 4, 9, N, 2) +
        R(126, 38, 4, 9, N, 2) +
        arcades(74, 68, 3, 12, 16, PIERRE, '#7a5a34'),
    ),
  abbaye: () =>
    FONDS.plaine() +
    trait(
      R(44, 76, 76, 34, PIERRE) +
        P('M40 76l42-14 42 14z', TUILE) +
        donjon(116, 32, 30, 78, PIERRE2, 3) +
        [44, 60, 76].map(y => R(122, y, 6, 10, N, 3) + R(134, y, 6, 10, N, 3)).join('') +
        P('M74 110V96a8 8 0 0116 0v14z', '#7a5a34') +
        arbre(24, 118, 10, '#f5a6b8') +
        arbre(172, 120, 11, '#f5a6b8'),
    ),
  prieure: () =>
    ciel('#f7e3d4') +
    trait(
      R(16, 20, 168, 24, '#e9a7a0') +
        arcades(22, 44, 3, 52, 74, '#f0b9b2', '#8c4a4a') +
        [22, 74, 126, 178].map(x => R(x - 6, 74, 12, 44, '#e9a7a0', 2) + R(x - 9, 64, 18, 12, '#d98a83', 2)).join('') +
        C(74, 32, 8, '#f7d2cb') +
        oeil(71, 31, 1.5) +
        oeil(77, 31, 1.5) +
        L('M71 36q3 2 6 0', N, 1.8) +
        C(126, 32, 8, '#f7d2cb') +
        oeil(123, 31, 1.5) +
        oeil(129, 31, 1.5) +
        L('M123 36q3 2 6 0', N, 1.8),
    ) +
    R(0, 116, 200, 14, '#d9b97e'),
  mairie: () =>
    ciel() +
    soleil(172, 22, 10) +
    P('M0 108h200v22H0z', '#e8d7b0') +
    trait(
      R(42, 54, 116, 58, CREME) +
        P('M36 54h128l-14-16H50z', TUILE) +
        R(80, 34, 40, 78, '#fff') +
        P('M76 34l24-16 24 16z', TUILE) +
        C(100, 46, 8, '#fff') +
        L('M100 46v-5M100 46l4 2', N, 2) +
        texte(100, 68, 'MAIRIE', 9.5) +
        P('M90 112V88a10 10 0 0120 0v24z', '#4b7fb5') +
        [52, 132].map(x => R(x, 64, 14, 14, '#bfe8f7', 2) + R(x, 88, 14, 16, '#bfe8f7', 2)).join('') +
        L('M100 82V74') +
        arbre(20, 118, 11) +
        arbre(182, 118, 11),
    ) +
    R(92, 72, 6, 9, '#2f4fa0') +
    R(98, 72, 5, 9, '#fff') +
    R(103, 72, 6, 9, SANG),
  ville: () =>
    FONDS.ville() +
    trait(
      R(70, 58, 60, 54, PIERRE) +
        P('M66 58l34-14 34 14z', TUILE) +
        R(116, 34, 22, 78, BRIQUE) +
        L('M118 34l9-20 9 20M127 14v-6M121 26h12', N, 2.6) +
        C(98, 74, 9, '#7a4bb0') +
        P('M90 112V98a10 10 0 0120 0v14z', '#7a5a34') +
        maison(20, 84, 30, 28) +
        maison(150, 82, 32, 30) +
        R(122, 44, 9, 11, N, 4),
    ) +
    R(0, 110, 200, 20, '#d9b97e'),
  cerises: () =>
    ciel('#dff3d2') +
    C(100, 66, 58, '#c9e8b4') +
    trait(
      L('M66 84Q78 36 112 24M132 90Q128 46 112 24', VERT2, 5) +
        P('M112 24q26-16 48 2-24 18-48-2z', VERT) +
        C(66, 92, 22, SANG) +
        C(130, 98, 22, '#b91a2b'),
    ) +
    E(58, 84, 6, 4, '#ff9a9a', -30) +
    E(122, 90, 6, 4, '#ff9a9a', -30),
  violoncelle: () =>
    FONDS.plaine() +
    trait(
      P('M100 40q-22 2-20 20 1 8 7 10-14 6-14 24 2 26 27 26t27-26q0-18-14-24 6-2 7-10 2-18-20-20z', '#b8672f') +
        R(97, 6, 7, 78, '#5a2f16', 3) +
        R(92, 4, 16, 9, '#5a2f16', 4) +
        L('M88 74q4 6 0 14M112 74q-4 6 0 14') +
        R(92, 96, 17, 4, N) +
        L('M154 118L62 74', '#8a5a2b', 3.4),
    ) +
    trait(C(160, 48, 5, N) + L('M165 48V26l12 4', N, 3) + C(38, 44, 5, N) + L('M43 44V24', N, 3)),
  remparts: () =>
    ciel() +
    P('M0 130V30l50 44h100l50-48v104z', VERT2) +
    trait(
      maison(66, 70, 24, 18) +
        maison(96, 66, 26, 22) +
        R(122, 46, 14, 40, PIERRE) +
        P('M119 46l10-12 10 12z', TUILE) +
        donjon(38, 88, 124, 28, PIERRE, 9) +
        donjon(28, 80, 24, 38, PIERRE2, 3) +
        donjon(148, 80, 24, 38, PIERRE2, 3) +
        P('M90 116v-10a10 10 0 0120 0v10z', '#e8837c'),
    ) +
    P('M0 116h200v14H0z', '#7ec3d8'),
  'village-perche': () =>
    FONDS.plaine() +
    trait(
      P('M24 122q24-78 76-82t76 82z', '#a7bd74') +
        [
          [86, 52, 22],
          [62, 68, 22],
          [112, 66, 22],
          [46, 86, 24],
          [78, 84, 24],
          [108, 84, 24],
          [136, 88, 22],
          [60, 104, 24],
          [92, 104, 24],
          [124, 106, 24],
        ]
          .map(([x, y, w]) => maison(x, y, w, 14, TUILE, '#f0d9b0'))
          .join('') +
        R(110, 22, 12, 34, PIERRE) +
        P('M108 22l8-8 8 8z', TUILE),
    ),
  'village-montagne': () =>
    FONDS.mont() +
    trait(
      maison(48, 88, 28, 22) +
        maison(82, 80, 28, 24) +
        maison(116, 90, 28, 22) +
        R(106, 52, 14, 46, PIERRE) +
        P('M103 52l10-12 10 12z', TUILE) +
        sapin(26, 116, 34) +
        sapin(164, 114, 38) +
        sapin(182, 120, 30),
    ),
  cloitre: () =>
    ciel() +
    R(0, 24, 200, 14, TUILE) +
    trait(
      arcades(4, 44, 6, 32, 62, '#fff', '#bfe0a4') +
        [4, 36, 68, 100, 132, 164, 196].map(x => R(x - 3, 74, 6, 32, '#f3f3ee', 2) + R(x - 5, 68, 10, 7, '#dcdcd2', 2)).join(''),
    ) +
    R(0, 104, 200, 26, VERT) +
    trait(C(56, 112, 7, '#f58fa8') + C(100, 116, 7, OR) + C(144, 112, 7, '#f58fa8')),
  raisin: () =>
    FONDS.plaine() +
    trait(
      L('M100 34V20q10-8 22-2', '#7a4b28', 5) +
        P('M100 34q-34-22-46 2 6 24 30 20-4 10 6 12 8-12 10-34z', VERT) +
        [
          [78, 52],
          [94, 50],
          [110, 50],
          [126, 54],
          [86, 65],
          [102, 64],
          [118, 66],
          [94, 78],
          [110, 79],
          [102, 92],
        ]
          .map(q => C(...q, 9.5, '#7a4bb0'))
          .join(''),
    ) +
    E(92, 46, 3, 2, '#c9a8ec') +
    E(108, 46, 3, 2, '#c9a8ec'),
  espadrille: () =>
    ciel('#fff1d6') +
    [SANG, OR, '#2f6fb0', '#fff', VERT, OR, SANG].map((c, i) => R(i * 30 - 4, 0, 22, 130, c)).join('') +
    `<rect width="200" height="130" fill="#fff7e6" opacity=".55"/>` +
    trait(
      P('M34 88q-8-32 26-36 22 0 34 12 28 10 66 6 18 2 14 22z', SANG) +
        P('M56 54q20-3 38 11l-14 12q-16-6-28-4z', CREME) +
        P('M30 88h146q6 14-8 16H44q-14-2-14-16z', '#e2b66c') +
        L('M40 96h128', '#a9764a', 2) +
        L('M96 66l-8 22M116 70l-4 18M136 70v18', OR, 5) +
        L('M60 54q-10-16 8-22M66 54q12-14-4-24', SANG, 3),
    ),
  avion: () =>
    ciel() +
    soleil(172, 20, 10) +
    nuage(16, 16) +
    P('M0 100h200v30H0z', '#9aa6b5') +
    L('M6 116h30M52 116h30M98 116h30M144 116h30', '#fff', 4) +
    trait(
      R(20, 56, 12, 46, '#fff') +
        P('M14 42h24l4 14H10z', '#5fb8dc') +
        R(12, 38, 28, 5, SANG) +
        place(
          116,
          70,
          1.35,
          P('M-46 6q-2-10 10-10h52q18 0 26 9-6 7-22 7h-54q-10 0-12-6z', '#fff') +
            P('M-44 0l-8-20h10l16 16z', SANG) +
            P('M-6 4l-20 22h12l28-22z', '#c9d4df') +
            L('M-26 1h34', '#2f6fb0', 3) +
            P('M28-3q6 1 9 5h-10z', '#bfe8f7'),
        ),
    ),
  rugby: () =>
    ciel() +
    P('M0 92h200v38H0z', VERT) +
    P('M0 104h200v12H0z', '#7fba63') +
    L('M66 112V12M134 112V12M66 60h68', '#fff', 6) +
    trait(place(100, 88, 1.25, E(0, 0, 27, 17, SANG, -18) + P('M-15-9q15 8 26-7l6 5Q4 8-16 2z', OR) + L('M-5-3l3 7M3-6l3 7', '#fff', 2.6))),
  dragon: () =>
    ciel('#ffe3b0') +
    P('M0 104h200v26H0z', VERT) +
    trait(
      P('M56 116q-10-40 22-54-8-18 6-30 4 12 14 16 12-10 26-6-4 8 0 16 22 8 30 24-4 12-20 12-16 2-22 8 4 8 4 14z', '#3f9b57') +
        P('M78 62l-20-8 6 18-16 2 12 14-12 10 12 6', '#e8a13a') +
        C(112, 62, 6, '#fff') +
        oeil(113, 62) +
        oeil(146, 74, 2) +
        P('M110 88q20 2 40-4l-4 8q-14 2-30 0z', '#fff') +
        P('M156 80q12-8 22 0-8 2-10 8-8 0-12-8z', '#f2752f'),
    ),
  tgv: () =>
    FONDS.ville() +
    trait(
      R(10, 44, 180, 46, '#fff') +
        P('M4 44h192l-10-14H14z', TUILE) +
        C(100, 37, 8, '#fff') +
        L('M100 37v-5M100 37l4 1', N, 2) +
        texte(100, 60, 'GARE', 10) +
        arcades(20, 62, 3, 18, 28, '#fff', '#bfe8f7') +
        arcades(126, 62, 3, 18, 28, '#fff', '#bfe8f7') +
        P('M196 114h-150q-26 0-34-12 8-22 40-22h144z', '#d7dde5') +
        P('M22 96q8-12 26-14l4 12z', N) +
        L('M60 100h136', '#8f2c4a', 6) +
        R(70, 86, 14, 9, '#bfe8f7', 2) +
        R(94, 86, 14, 9, '#bfe8f7', 2) +
        R(118, 86, 14, 9, '#bfe8f7', 2) +
        R(142, 86, 14, 9, '#bfe8f7', 2),
    ) +
    R(0, 116, 200, 14, '#7d8696'),
  'train-jaune': () =>
    FONDS.mont() +
    trait(
      place(14, 58, 1.28, wagonJaune(0, 0) + wagonJaune(46, 0) + wagonJaune(92, 0) + L('M44 14h2M90 14h2', N, 4) + L('M20 0l6-9 6 9', N, 2)) +
        L('M0 91h200', '#5b667d', 4),
    ) +
    L('M10 97h12M36 97h12M62 97h12M88 97h12M114 97h12M140 97h12M166 97h12', '#7a4b28', 5),
  'pont-suspendu': () =>
    ciel() +
    P('M0 130V60q30 0 50 70zM200 130V56q-30 4-50 74z', VERT2) +
    L('M80 130q20-10 40 0', MER, 10) +
    trait(
      P('M50 130V26h12v104zM138 130V26h12v104z', PIERRE) +
        L('M-4 62L56 28q44 62 88 0l62 34', N, 3) +
        L('M72 46v24M86 56v14M100 60v10M114 56v14M128 46v24', N, 2) +
        R(-4, 70, 208, 7, '#8d97a8'),
    ) +
    trait(place(78, 48, 0.95, wagonJaune(0, 0))),
  viaduc: () =>
    ciel() +
    chaine('#93b48a', false) +
    P('M0 118h200v12H0z', MER) +
    trait(
      P(
        'M-4 61h208v69h-14V86a14 14 0 00-28 0v44h-12V86a14 14 0 00-28 0v44h-12V86a14 14 0 00-28 0v44H82V86a14 14 0 00-28 0v44H42V86a14 14 0 00-28 0v44H-4z',
        PIERRE,
      ) +
        R(-4, 52, 208, 9, PIERRE2) +
        place(60, 29, 0.95, wagonJaune(0, 0) + wagonJaune(46, 0)),
    ),
  'four-solaire': () =>
    ciel() +
    soleil(28, 24, 12) +
    P('M0 108h200v22H0z', VERT) +
    P('M96 72L186 30v84z', '#fff3a8') +
    trait(
      P('M188 20q-46 46 0 92z', '#8fd4ea') +
        L('M184 32q-24 34 0 70M180 48h-10M178 66h-12M180 84h-10', '#fff', 2) +
        P('M188 16h10v100h-10z', '#c9d4df') +
        P('M84 112l6-46h16l6 46z', '#fff') +
        R(86, 58, 22, 12, SANG, 3),
    ) +
    L('M44 34l44 28M40 42l46 24', OR, 4) +
    trait([14, 40, 62].map(x => P(`M${x} 112l4-20 14-4-2 22z`, '#bfe8f7')).join('')) +
    C(98, 64, 6, '#fff'),
  grotte: () =>
    FONDS.grotte('#7a4a34') +
    trait(
      P('M20 0h22L32 46zM56 0h18l-8 32zM84 0h26L98 58zM124 0h18l-9 36zM156 0h24l-13 50z', '#f2b26a') +
        P('M30 112h26L44 70zM140 112h30l-14-46z', '#f2b26a') +
        P('M92 112h16l-7-28z', '#ffd9a0'),
    ) +
    E(100, 118, 78, 10, '#4fb0c6') +
    L('M70 116h22M104 120h26', '#bfe8f7', 3),
  'grotte-bleue': () =>
    FONDS.grotte('#33446e') +
    trait(
      P('M14 0h26L28 52zM54 0h20L64 40zM92 0h20l-9 62zM128 0h20l-10 34zM160 0h26l-14 58z', '#a9c7f0') +
        P('M96 112q2-20 6-50 6 30 10 50z', '#dbe8fb') +
        P('M34 112h26L46 74zM144 112h26l-12-36z', '#a9c7f0'),
    ) +
    E(100, 118, 78, 10, '#6fd0d8') +
    trait(C(76, 98, 7, '#f2c9a0') + P('M68 96q0-10 8-9 9 0 8 9z', OR)) +
    P('M84 96l40-22v30z', '#fff3a855'),
  ours: () =>
    FONDS.mont() +
    trait(
      sapin(24, 112, 44) +
        sapin(178, 112, 46) +
        C(66, 46, 13, '#8a5a3a') +
        C(134, 46, 13, '#8a5a3a') +
        C(66, 46, 6, '#d6a57c') +
        C(134, 46, 6, '#d6a57c') +
        C(100, 76, 40, '#8a5a3a') +
        E(100, 92, 20, 15, '#e0b48c') +
        E(100, 84, 7, 5, N) +
        L('M100 90v6M91 98q9 6 18 0') +
        oeil(84, 68, 4) +
        oeil(116, 68, 4),
    ),
  isard: () =>
    FONDS.mont() +
    trait(
      L('M88 50q-6-22 2-34 2-6-6-8M112 50q6-22-2-34-2-6 6-8', N, 6) +
        P('M78 60q-26-14-34 0 12 14 34 14zM122 60q26-14 34 0-12 14-34 14z', '#a8713f') +
        P('M74 58q26-22 52 0l-8 44q-18 24-36 0z', '#d9a463') +
        P('M90 48q10-4 20 0l4 40q-14 12-28 0z', CREME) +
        P('M78 62q10 4 8 30M122 62q-10 4-8 30', 'none', 'stroke-width="5"') +
        E(100, 102, 8, 6, N) +
        oeil(84, 72, 3.6) +
        oeil(116, 72, 3.6),
    ),
  tortue: () =>
    ciel() +
    soleil(26, 24, 10) +
    P('M0 92q100-14 200 0v38H0z', VERT) +
    trait(
      P('M60 100v14h16v-14M124 100v14h16v-14', '#a6d67f') +
        P('M150 82q10-24 28-14 12 14-8 26-14 4-22 2z', '#a6d67f') +
        oeil(170, 78, 3) +
        L('M172 88q6 0 8-4', N, 2) +
        P('M40 100q0-54 58-54t58 54z', '#8a6a34') +
        P('M98 56l18 14-6 20H86l-6-20z', '#d9b45c') +
        L('M98 46v10M116 70l24-6M110 90l8 10M86 90l-8 10M80 70l-24-6'),
    ) +
    trait(C(30, 112, 5, '#fff') + C(24, 118, 5, '#fff') + C(36, 118, 5, '#fff') + C(30, 118, 4, OR)),
  requin: () =>
    R(0, 0, 200, 130, '#1f7fb0') +
    L('M0 12q10-7 20 0t20 0 20 0 20 0 20 0 20 0 20 0 20 0 20 0 20 0', '#8fd4ea', 4) +
    P('M0 118q100-14 200 0v12H0z', '#e6cf95') +
    trait(
      P('M22 66q46-34 104-14 24 6 38 14-10 14-38 18-60 8-104-18z', '#9fb2c6') +
        P('M84 48l16-28 14 30zM22 66L4 46l4 22-6 20zM92 82l-10 20 26-16z', '#9fb2c6') +
        P('M70 80q50 8 94-14-10 14-38 18-30 4-56-4z', '#fff') +
        oeil(140, 60, 3.4) +
        L('M124 58v12M118 58v12', N, 2),
    ) +
    trait(P('M40 104q14-10 24 0-10 10-24 0zM40 104l-10-7v14z', OR) + P('M160 100q14-10 24 0-10 10-24 0zM160 100l-10-7v14z', '#f58f3f')),
  hippocampe: () =>
    R(0, 0, 200, 130, '#2a93b4') +
    P('M0 116q100-14 200 0v14H0z', '#e6cf95') +
    L('M24 118q-10-20 4-34t0-30M178 118q10-24-4-38t2-26', VERT, 7) +
    trait(
      P(
        'M96 22q26-6 30 18 0 12-8 18 14 14 6 32-8 16-24 16-14-2-12-14 4-8 12-4 4 4 0 8 10-2 10-14 0-10-10-18-12-10-6-26l-16 4q-6-4 0-8l14-4q0-6 4-8z',
        '#f7a23b',
      ) +
        P('M124 58l16-8-2 24-14-2z', OR) +
        oeil(106, 36, 3.2) +
        L('M100 60h16M104 72h18M106 84h16', '#d9762a', 2.6),
    ) +
    C(70, 30, 4, '#bfe8f7') +
    C(62, 48, 3, '#bfe8f7') +
    trait(P('M44 80q14-10 24 0-10 10-24 0zM44 80l-9-6v12z', SANG)),
  prehistoire: () =>
    ciel('#ffd9a0') +
    P('M0 0h200v130h-36q6-86-64-88T36 130H0z', '#8a6a52') +
    P('M0 112h200v18H0z', '#6b4f3b') +
    trait(
      P('M64 112V84q0-22 24-22h22q24 0 24 26v24h-14V98H84v14z', '#9a5f3a') +
        P('M62 78q-14-18-2-28 14-6 26 4l4 22q-14 12-28 2z', '#9a5f3a') +
        L('M56 74q-8 22-2 36', '#9a5f3a', 7) +
        L('M64 82q-2 20-16 18', '#fff', 5) +
        oeil(68, 62) +
        P('M58 50q8-14 24-4z', '#6b3f24'),
    ) +
    trait(P('M150 112q-10-12 2-24 2 6 6 6 0-10 8-14 0 12 6 18 4 8-2 14z', '#f2752f') + L('M144 114l30 4M174 112l-28 6', '#5a2f16', 4)),
  'pont-diable': () =>
    ciel() +
    chaine('#93b48a', false) +
    P('M0 116h200v14H0z', MER) +
    `<path d="M-4 84Q100 34 204 84v46h-26Q170 66 100 62T22 130H-4z" fill="${PIERRE}" stroke="${N}" stroke-width="2.4"/>` +
    trait(
      place(
        100,
        34,
        0.95,
        P('M-11 24q-2-16 11-18 13 2 11 18z', SANG) +
          C(0, 0, 9, SANG) +
          P('M-8-5l-3-9 8 5zM8-5l3-9-8 5z', '#fff') +
          oeil(-3, -1, 1.6) +
          oeil(3, -1, 1.6) +
          L('M-4 4q4 3 8 0', N, 1.8) +
          L('M10 18q12 0 10-10l4 2', SANG, 3),
      ),
    ) +
    L('M30 122h24M80 124h40M140 120h28', '#8fd4ea', 3),
  bain: () =>
    FONDS.neige() +
    trait(
      P('M30 90h140q8 0 6 8l-6 22H30l-6-22q-2-8 6-8z', '#b98b57') +
        E(100, 94, 68, 12, '#5cc9d6') +
        C(72, 82, 10, '#f2c9a0') +
        C(128, 82, 10, '#d99f72') +
        P('M62 80q0-12 10-11 11 0 10 11z', SANG) +
        P('M118 80q0-12 10-11 11 0 10 11z', '#2f6fb0') +
        oeil(69, 84, 1.5) +
        oeil(75, 84, 1.5) +
        oeil(125, 84, 1.5) +
        oeil(131, 84, 1.5) +
        L('M69 88q3 2 6 0M125 88q3 2 6 0', N, 1.8),
    ) +
    L('M100 72q-8-8 0-16t0-16M56 62q-6-6 0-12t0-12M146 62q-6-6 0-12t0-12', '#fff', 5),
  'trois-trains': () =>
    FONDS.mont() +
    trait(
      place(16, 62, 1.25, nez(0, 0, '#e8edf3', '#2f6fb0')) +
        place(79, 62, 1.25, nez(0, 0, OR, SANG)) +
        place(142, 62, 1.25, nez(0, 0, '#fff', '#8a3fa0')),
    ) +
    R(0, 113, 200, 17, '#7d8696') +
    L('M20 116l-6 14M52 116l6 14M84 116l-6 14M116 116l6 14M148 116l-6 14M180 116l6 14', '#d7dde5', 3),
  toboggan: () =>
    ciel() +
    soleil(26, 22, 10) +
    R(0, 96, 200, 34, '#4fc0dc') +
    trait(
      L('M34 100V30M54 100V30M34 52h20M34 76h20', '#5b667d', 4) +
        R(26, 22, 36, 10, SANG, 3) +
        L('M56 34q50 0 44 26t44 22 34 24', OR, 15) +
        L('M56 34q50 0 44 26t44 22 34 24', '#ffe9a8', 5) +
        C(104, 54, 7, '#f2c9a0') +
        P('M97 53q0-9 8-8 7 1 6 8z', '#2f6fb0'),
    ) +
    L('M150 104q8-8 16 0t16 0M20 112q8-6 16 0t16 0M80 116q8-6 16 0t16 0', '#fff', 4),
  'grande-roue': () =>
    ciel('#6f6fae') +
    C(24, 22, 1.6, '#fff') +
    C(176, 18, 1.6, '#fff') +
    C(186, 52, 1.4, '#fff') +
    P('M0 110h200v20H0z', '#4d5f58') +
    trait(
      L('M100 62L74 112M100 62l26 50', '#c9d4df', 5) +
        `<circle cx="100" cy="62" r="42" fill="none" stroke="${OR}" stroke-width="4"/>` +
        [0, 1, 2, 3]
          .map(i =>
            L(
              `M${100 + 42 * Math.cos(i * 0.785)} ${62 + 42 * Math.sin(i * 0.785)}L${100 - 42 * Math.cos(i * 0.785)} ${62 - 42 * Math.sin(i * 0.785)}`,
              '#fff3a8',
              2,
            ),
          )
          .join('') +
        [0, 1, 2, 3, 4, 5, 6, 7]
          .map(i => R(93 + 42 * Math.cos(i * 0.785), 58 + 42 * Math.sin(i * 0.785), 14, 11, [SANG, '#5fb8dc', '#fff', VERT][i % 4], 4))
          .join('') +
        C(100, 62, 6, SANG) +
        P('M14 112V92h34v20zM10 92l21-16 21 16z', '#fff') +
        P('M10 92l21-16 21 16z', SANG),
    ),
  tigre: () =>
    FONDS.plaine() +
    trait(
      C(68, 44, 14, '#f2952f') +
        C(132, 44, 14, '#f2952f') +
        C(68, 44, 6, CREME) +
        C(132, 44, 6, CREME) +
        E(100, 74, 44, 38, '#f2952f') +
        E(100, 92, 24, 16, '#fff') +
        P('M92 82h16l-8 9z', '#e8837c') +
        L('M100 91v5M90 97q10 8 20 0') +
        P('M92 100l3 8 3-7zM108 100l-3 8-3-7z', '#fff', 'stroke-width="1.6"') +
        oeil(84, 68, 4) +
        oeil(116, 68, 4) +
        L('M100 38v14M88 40l4 11M112 40l-4 11M58 70l14 4M58 82l13 1M142 70l-14 4M142 82l-13 1', N, 5),
    ),
  maisonnette: () =>
    FONDS.plaine() +
    trait(
      R(58, 62, 84, 50, '#fff') +
        P('M48 64L100 24l52 40z', TUILE) +
        R(124, 28, 12, 24, '#fff') +
        P('M88 112V84a12 12 0 0124 0v28z', '#4b7fb5') +
        R(66, 74, 16, 16, '#bfe8f7', 2) +
        R(118, 74, 16, 16, '#bfe8f7', 2) +
        arbre(28, 118, 13) +
        arbre(176, 118, 12, '#f5a6b8'),
    ) +
    `<path d="M100 60q-14-12-7-17 5-3 7 3 2-6 7-3 7 5-7 17z" fill="${SANG}" stroke="${N}" stroke-width="2"/>`,
  // ── les petites missions ──
  'm-pain': () =>
    FONDS.ville() +
    trait(
      R(24, 40, 152, 74, CREME) +
        P('M18 40h164l-8 22H26z', SANG) +
        P('M50 40h22l-3 22H48zM94 40h22v22H94zM138 40h22l5 22h-22z', '#fff') +
        R(38, 70, 78, 34, '#bfe8f7', 3) +
        R(128, 70, 34, 44, '#8a5a2b', 3) +
        L('M44 101l22-24M62 101l22-24M80 101l22-24', '#c98236', 9) +
        L('M50 94l4 3M57 87l4 3M68 94l4 3M75 87l4 3M86 94l4 3M93 87l4 3', '#f6dca4', 2.4) +
        C(154, 93, 2.2, OR),
    ),
  'm-passager': () =>
    FONDS.plaine() +
    routePente +
    trait(
      auto(66, 92, 1.3, OR) +
        R(54, 48, 26, 10, N, 3) +
        place(
          154,
          60,
          1,
          P('M-15 46q-1-32 15-32t15 32z', '#2f6fb0') +
            L('M12 22l15-22', '#f2c9a0', 6) +
            L('M-6 46v14M6 46v14', '#f2c9a0', 5) +
            C(0, 0, 13, '#f2c9a0') +
            P('M-14 8Q-18-15 0-15 18-15 14 8 12-4 4-7-6-6-10-1-12 2-14 8z', '#5a2f16') +
            oeil(-4, 1, 1.8) +
            oeil(5, 1, 1.8) +
            L('M-4 6q5 4 9 0', N, 2),
        ),
    ),
  'm-facteur': () =>
    FONDS.plaine() +
    trait(
      maison(14, 78, 40, 32) +
        arbre(178, 116, 12) +
        L('M100 116V84', N, 6) +
        R(72, 34, 56, 54, OR, 9) +
        R(82, 46, 36, 6, N, 3) +
        R(82, 62, 36, 18, '#e3ad0e', 3) +
        place(140, 40, 1, `<g transform="rotate(14)">${R(-18, -12, 44, 29, '#fff', 3) + L('M-16-10L4 5 24-10', '#8a94a6', 2.4) + C(4, 7, 4, SANG)}</g>`),
    ),
  'm-chat': () =>
    FONDS.plaine() +
    trait(
      R(0, 96, 200, 34, PIERRE) +
        L('M0 112h200M40 96v16M110 96v16M170 96v16M72 112v18M140 112v18', PIERRE2, 2.4) +
        L('M122 92q34 4 34-20 0-14 12-12', '#e28b3b', 10) +
        P('M72 96q-4-40 26-42 32-2 34 42z', '#e28b3b') +
        P('M66 52l-3-26 16 10q12-5 24 0l16-10-3 26q0 22-25 22T66 52z', '#e28b3b') +
        P('M91 74q0-6 0-6-12 14-7 28h16q5-14-9-22z', '#fbeeda') +
        L('M85 38v7M91 36v9M97 38v7M122 70l-9 4M126 80l-10 3', '#a9551c', 3) +
        C(80, 53, 4.6, '#a6cf4e') +
        C(102, 53, 4.6, '#a6cf4e') +
        oeil(80, 53, 2.2) +
        oeil(102, 53, 2.2) +
        P('M88 60h6l-3 4z', '#d9727a') +
        L('M91 64q-4 5-8 2M91 64q4 5 8 2M70 60l-14-2M70 64l-13 4M112 60l14-2M112 64l13 4', N, 1.8),
    ),
  'm-feu': () =>
    ciel() +
    P('M150 84q-20-24 0-34 -10-22 14-30 10-14 26-6 16-4 14 14v60z', '#8b93a1') +
    P('M0 104q50-30 110-14t90-14v54H0z', VERT2) +
    P('M136 92q-8-16 6-28 2 8 8 10-2-14 10-22 0 14 9 20 8 10 0 22z', '#f2752f') +
    P('M144 92q-3-10 5-16 6 10 10 4 6 8 0 13z', OR) +
    R(0, 112, 200, 18, MER) +
    trait(
      P('M58 60l30 34M66 60l34 30M74 58l40 28', 'none', 'stroke="#5fb8dc" stroke-width="5" stroke-dasharray="7 6"') +
        place(
          66,
          40,
          0.95,
          P('M-56 2l-6-24h12l14 18z', SANG) +
            P('M-54 2q2-9 20-10h52q22 0 32 10-6 12-24 13h-50q-28-1-30-13z', OR) +
            P('M-22-14h48q6 0 6 5h-60q0-5 6-5z', SANG) +
            P('M26-7q12 0 18 7H24z', '#cfeefa') +
            L('M-46 4h84', SANG, 3.4) +
            C(8, -9, 5, '#fff') +
            L('M14-18v18', N, 3),
        ),
    ),
  village: () =>
    FONDS.plaine() +
    trait(
      maison(36, 86, 32, 26) +
        maison(74, 80, 30, 30) +
        maison(128, 86, 34, 26) +
        R(108, 48, 16, 62, PIERRE) +
        P('M105 48l11-14 11 14z', TUILE) +
        R(112, 58, 8, 10, N, 4) +
        arbre(20, 118, 10) +
        arbre(180, 118, 11),
    ),
  adresse: () =>
    FONDS.plaine() +
    trait(
      P('M10 118l44-16 46 14 44-14 46 16v-34l-46-14-44 14-46-14-44 16z', '#fff') +
        L('M54 70v32M100 84v32M144 70v32', '#c9d4df', 2) +
        P('M100 94Q70 58 72 40a28 28 0 0156 0q2 18-28 54z', SANG) +
        C(100, 42, 11, '#fff'),
    ),
};
export const NOMS_SCENES = Object.keys(SCENES);

/** Vignette d'un lieu ; un nom inconnu donne le village. */
export function vignette(nom) {
  const f = SCENES[nom] || SCENES.village;
  return `<svg viewBox="0 0 200 130" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false" stroke-linecap="round">${f()}</svg>`;
}

// ── grandes images de l'accueil ──
const roue = (x, y, r = 10) => C(x, y, r, N) + C(x, y, r * 0.45, '#fff');
const auto = (x, y, e, f = SANG, dedans = '') =>
  place(
    x,
    y,
    e,
    P('M-46 14q-1-15 12-17l12-19q3-5 9-5h22q6 0 9 4l15 20q13 2 14 17z', f) +
      P('M-28-4l9-15h14v15z', '#cfeefa') +
      dedans +
      P('M0-4v-15h10l12 15z', '#cfeefa') +
      roue(-25, 15) +
      roue(27, 15) +
      C(44, 5, 3, '#fff3a8'),
  );
const routePente = P('M0 104q100-16 200 0v26H0z', '#6d7789') + L('M6 118q94-12 188 0', '#fff', 3.4).replace('/>', ' stroke-dasharray="16 12"/>');
const pilote = corps => place(0, -46, 1, corps);
const CHOIX = {
  conduis: () =>
    FONDS.plaine() +
    routePente +
    trait(
      L('M118 58l22 24', N, 4) +
        P('M74 92q0-22 14-24h8q14 2 14 24z', OR) +
        place(
          92,
          50,
          1.25,
          C(0, 0, 14, '#f2c9a0') +
            P('M-14-1q-1-16 14-16t14 13q-8-6-15-5-8 1-13 8z', '#7a4b28') +
            oeil(4, 0, 2) +
            oeil(11, 0, 2) +
            L('M4 6q4 4 8 0', N, 2),
        ) +
        L('M106 78l16-4', '#f2c9a0', 7) +
        L('M118 66l8 16', N, 5) +
        place(
          100,
          94,
          1.45,
          P('M-50 14q-2-16 10-18l14-4q14 6 46 2l16-1q14 2 16 21z', SANG) +
            L('M-44 2h84', '#fff', 3) +
            roue(-27, 15) +
            roue(28, 15) +
            C(46, 5, 3, '#fff3a8'),
        ),
    ),
  tortue: () =>
    FONDS.plaine() +
    routePente +
    trait(
      auto(104, 94, 1.45, '#2f8fbf') +
        pilote(
          P('M66 98q0-32 26-32t27 32z', '#3f9b57') +
            P('M92 72l10 9-3 13H85l-3-13z', '#a6d67f') +
            P('M114 84q2-22 20-18 14 7 4 20-8 7-20 6z', '#a6d67f') +
            oeil(130, 76, 2.6) +
            L('M130 84q5 1 7-3', N, 2),
        ),
    ),
  lievre: () =>
    FONDS.plaine() +
    routePente +
    trait(
      L('M4 70h26M0 84h34M8 98h22', '#fff', 5) +
        auto(112, 94, 1.45, '#f2752f') +
        pilote(
          P('M92 78Q66 76 54 66q6-10 42 2zM96 72Q72 62 64 48q10-7 38 16z', '#f7e3c8') +
            P('M86 100q-2-32 24-35 24 0 24 18-2 12-18 12 0 4-2 6z', '#e8c190') +
            oeil(118, 80, 2.8) +
            C(133, 85, 2.6, '#d5232f') +
            L('M121 90q6 2 9-2', N, 2),
        ),
    ),
  fusee: () =>
    FONDS.plaine() +
    routePente +
    trait(
      L('M0 58h34M0 72h22M0 86h30M0 100h18M150 40h26M164 28h30', '#fff', 5) +
        P('M48 82q-28-2-44 10 14-1 17 4-6 3-8 9 22 2 38-9z', '#f7a23b') +
        P('M46 87q-14-1-24 5 8 1 9 4 9 0 17-4z', '#ffe28a', 0) +
        P('M52 60l-20-20h24l22 18z', '#1d6fc4') +
        P('M44 82q2-26 44-32 52-6 92 30-28 22-92 22-42-2-44-20z', '#fff') +
        P('M150 60q18 8 30 20-12 9-28 14 8-17-2-34z', SANG) +
        P('M66 100l-22 16h30l22-14z', '#1d6fc4') +
        L('M60 60q-6 20 2 38', SANG, 5) +
        C(108, 74, 17, '#cfeefa') +
        C(108, 77, 11, '#e8c190') +
        P('M99 70q-8-12-3-17 6 3 8 13zM110 67q-1-14 5-16 5 5 1 17z', '#f7e3c8') +
        oeil(106, 76, 2.2) +
        oeil(114, 76, 2.2) +
        L('M107 82q4 3 7 0', N, 2),
    ),
  vole: () =>
    ciel() +
    soleil(30, 26, 12) +
    nuage(130, 14, 1.2) +
    nuage(4, 58, 1) +
    P('M0 112l40-26 24 6 28-22 16 10 14-8 34 24 44 12v22H0z', '#8fb5cf') +
    P('M92 70l-13 12 9 1 6-4 7 5 7-3zM122 72l-8 7 9 3 6-3z', NEIGE) +
    trait(
      place(
        104,
        60,
        1.3,
        P('M-58 6l-10-24h11l16 16z', OR) +
          P('M-52 4q0-10 16-12 30-6 60-4 22 2 30 12-4 12-26 13h-52q-26-1-28-9z', SANG) +
          P('M-6-12q8-14 24-12 8 2 10 13z', '#cfeefa') +
          L('M-40 3h70', '#fff', 4) +
          P('M-10 6l-14 22h15l24-22z', OR) +
          L('M56-14v32', N, 4) +
          E(56, 2, 3.4, 5, N),
      ),
    ),
};
export const imageChoix = nom =>
  `<svg viewBox="0 0 200 130" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false" stroke-linecap="round">${CHOIX[nom]()}</svg>`;

// ── véhicules, quand le domaine Véhicules ne fournit pas d'image ──
export const imageVehicule = mode =>
  `<svg viewBox="0 0 120 70" aria-hidden="true" focusable="false">${trait(
    mode === 'avion'
      ? place(
          60,
          36,
          0.8,
          P('M-58 6l-10-24h11l16 16z', OR) +
            P('M-52 4q0-10 16-12 30-6 60-4 22 2 30 12-4 12-26 13h-52q-26-1-28-9z', SANG) +
            P('M-6-12q8-14 24-12 8 2 10 13z', '#cfeefa') +
            P('M-10 6l-14 22h15l24-22z', OR),
        )
      : auto(60, 42, 1),
  )}</svg>`;
