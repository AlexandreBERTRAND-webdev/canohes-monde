// Dessin des panneaux routiers français (instruction interministérielle sur la signalisation routière) : formes, couleurs, listels, proportions.
// signe([code, ...args], gamme) renvoie { cle, l, h, contour, dessine(g), pxm } ; dessine() travaille en mètres, origine en haut à gauche de la plaque.
// Police : Overpass (OFL), dessinée d'après les lettres routières américaines, resserrée pour s'approcher des caractères français L1 et L2.
import { image } from '../noyau/images.js';

export const ROUGE = '#c8141e',
  BLEU = '#0a4d9e',
  VERT = '#00683c',
  JAUNE = '#f9b900',
  BRUN = '#6e3b1e',
  NOIR = '#141414',
  BLANC = '#f7f7f3',
  GRIS = '#8d9195';
const POLICE = 'Overpass, "Baloo 2", sans-serif',
  ETROIT = 0.86,
  CAP = 0.715; // hauteur d'une capitale rapportée au corps
const PICTOS = ['A13a', 'A13b', 'A14', 'A15b', 'A16', 'A17', 'A18', 'A1a', 'A1b', 'A1c', 'A1d', 'A2', 'A25', 'A3'];
let planche = null,
  mesure = null;

/** Charge la police et la planche de silhouettes. */
export async function chargeSignes() {
  const polices = [
    ['overpass-700.woff2', { weight: '700' }],
    ['overpass-600i.woff2', { weight: '600', style: 'italic' }],
  ];
  await Promise.all(
    polices
      .map(async ([f, o]) => {
        const r = await fetch('signes/' + f);
        if (!r.ok) throw new Error(f + ' ' + r.status);
        const p = new FontFace('Overpass', await r.arrayBuffer(), o);
        document.fonts.add(await p.load());
      })
      .concat(
        (async () => {
          // décodée une fois pour toutes : une balise image peut l'être de nouveau à chaque dessin (10 ms)
          const r = await fetch('signes/pictos.webp');
          if (!r.ok) throw new Error('signes/pictos.webp ' + r.status);
          planche = (await image(await r.blob(), {})).im;
        })(),
      ),
  ).catch(e => console.warn('panneaux :', e.message));
  mesure = document.createElement('canvas').getContext('2d');
}

// ── texte ──
const police = (cap, it) => `${it ? 'italic 600' : '700'} ${cap / CAP}px ${POLICE}`;
/** Largeur d'un texte dont les capitales font `cap` mètres. Mesuré à grande taille : les très petits corps sont arrondis par le navigateur. */
export function large(t, cap, it) {
  mesure.font = police(71.5, it);
  return (mesure.measureText(t).width / 71.5) * cap * ETROIT;
}
export function ecrit(g, t, x, y, cap, coul, { it = false, al = 'left', maxi = 1e9 } = {}) {
  const l = large(t, cap, it),
    e = l > maxi ? maxi / l : 1;
  g.save();
  g.translate(x, y);
  g.scale((cap / 71.5) * ETROIT * e, cap / 71.5);
  g.font = police(71.5, it);
  g.fillStyle = coul;
  g.textAlign = al;
  g.textBaseline = 'alphabetic';
  g.fillText(t, 0, 0);
  g.restore();
}

// ── formes de base ──
function rect(g, x, y, l, h, r, coul) {
  g.beginPath();
  g.roundRect(x, y, l, h, r);
  g.fillStyle = coul;
  g.fill();
}
/** Fond, listel extérieur blanc et listel intérieur, comme sur les panneaux rectangulaires. */
function fond(g, l, h, coul, bord, e = 0.018, r = 0.05) {
  rect(g, 0, 0, l, h, r, bord);
  rect(g, e, e, l - 2 * e, h - 2 * e, Math.max(0.01, r - e), coul);
}
function poly(g, P, coul) {
  g.beginPath();
  P.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath();
  g.fillStyle = coul;
  g.fill();
}
/** Polygone aux coins arrondis, décalé vers l'intérieur de `d`. */
function polyRond(g, P, r, coul) {
  g.beginPath();
  const n = P.length;
  for (let i = 0; i < n; i++) {
    const a = P[(i + n - 1) % n],
      b = P[i],
      c = P[(i + 1) % n];
    if (!i) g.moveTo((a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
    g.arcTo(b[0], b[1], (b[0] + c[0]) / 2, (b[1] + c[1]) / 2, r);
  }
  g.closePath();
  g.fillStyle = coul;
  g.fill();
}
const triangle = (c, d) => {
  const h = c * 0.866,
    k = d * 1.732;
  return [
    [c / 2, d * 2],
    [c - k, h - d],
    [k, h - d],
  ];
};
const pictogramme = (g, nom, l, h) => {
  const i = PICTOS.indexOf(nom);
  if (planche && i >= 0) g.drawImage(planche, 192 * (i % 5), 170 * Math.floor(i / 5), 192, 170, 0, 0, l, h);
};

/** Flèche pleine dans une case de côté t. dir en degrés, 0 = en haut, positif vers la droite. */
function fleche(g, x, y, t, dir, coul) {
  g.save();
  g.translate(x + t / 2, y + t / 2);
  g.rotate((dir * Math.PI) / 180);
  g.scale(t, t);
  poly(
    g,
    [
      [0, -0.5],
      [0.34, -0.06],
      [0.34, 0.12],
      [0.085, -0.13],
      [0.085, 0.5],
      [-0.085, 0.5],
      [-0.085, -0.13],
      [-0.34, 0.12],
      [-0.34, -0.06],
    ],
    coul,
  );
  g.restore();
}
const ANGLES = { h: 0, gh: -45, dh: 45, g: -90, d: 90 };

/** Cartouche de route : A et N rouge, D jaune, E vert, M bleu, C blanc. Renvoie sa largeur. */
export function cartouche(g, num, x, y, cap, dessine = true) {
  const m = /^([A-Z]+)\s?(.*)$/.exec(num) || [0, '', num],
    t = m[1] ? `${m[1]} ${m[2]}` : num,
    l = large(t, cap) + cap * 1.1,
    h = cap * 1.75;
  if (!dessine) return l;
  const c = { A: ROUGE, N: ROUGE, D: JAUNE, E: VERT, M: BLEU }[m[1]] || BLANC,
    clair = c === JAUNE || c === BLANC;
  rect(g, x, y, l, h, cap * 0.28, clair ? NOIR : BLANC);
  rect(g, x + cap * 0.1, y + cap * 0.1, l - cap * 0.2, h - cap * 0.2, cap * 0.2, c);
  ecrit(g, t, x + l / 2, y + h / 2 + cap / 2, cap, clair ? NOIR : BLANC, { al: 'center' });
  return l;
}

// ── familles ──
const TAILLES = { tri: [0.8, 1.15, 1.4, 1.6], disque: [0.72, 1.0, 1.2, 1.4], octo: [0.7, 0.95, 1.1, 1.3], carre: [0.6, 0.85, 1.05, 1.2] };
const pick = (f, g) => TAILLES[f][Math.max(0, Math.min(3, g))];

function danger(cle, gm, dessin) {
  const c = pick('tri', gm),
    h = c * 0.866;
  return {
    cle,
    l: c,
    h,
    contour: 'tri',
    pxm: 150 / c,
    dessine(g) {
      poly(
        g,
        [
          [0, 0],
          [c, 0],
          [c, h],
          [0, h],
        ],
        BLANC,
      );
      polyRond(g, triangle(c, c * 0.012), c * 0.05, ROUGE);
      polyRond(g, triangle(c, c * 0.082), c * 0.02, BLANC);
      dessin(g, c, h);
    },
  };
}
function interdit(cle, gm, dessin, plein) {
  const d = pick('disque', gm);
  return {
    cle,
    l: d,
    h: d,
    contour: 'disque',
    pxm: 150 / d,
    dessine(g) {
      const r = d / 2,
        disque = (k, c) => {
          g.beginPath();
          g.arc(r, r, r * k, 0, 7);
          g.fillStyle = c;
          g.fill();
        };
      disque(1, BLANC);
      disque(0.965, plein || ROUGE);
      if (!plein) disque(0.76, BLANC);
      dessin(g, d, r);
    },
  };
}
function indic(cle, gm, coul, dessin) {
  const c = pick('carre', gm);
  return {
    cle,
    l: c,
    h: c,
    contour: 'rect',
    pxm: 150 / c,
    dessine(g) {
      fond(g, c, c, coul, BLANC, c * 0.03, c * 0.07);
      dessin(g, c);
    },
  };
}

/** Vache de profil (A15a1), en coordonnées 0..1. */
const VACHE = [
  [0.17, 0.42],
  [0.2, 0.36],
  [0.25, 0.37],
  [0.24, 0.31],
  [0.28, 0.35],
  [0.33, 0.37],
  [0.7, 0.37],
  [0.77, 0.4],
  [0.8, 0.5],
  [0.81, 0.68],
  [0.79, 0.68],
  [0.775, 0.53],
  [0.76, 0.5],
  [0.755, 0.6],
  [0.77, 0.79],
  [0.725, 0.79],
  [0.71, 0.63],
  [0.665, 0.6],
  [0.6, 0.62],
  [0.56, 0.6],
  [0.45, 0.6],
  [0.44, 0.79],
  [0.395, 0.79],
  [0.385, 0.61],
  [0.345, 0.57],
  [0.31, 0.49],
  [0.27, 0.47],
  [0.21, 0.475],
];
function rochers(g, c, h) {
  poly(
    g,
    [
      [0.3, 0.84],
      [0.3, 0.42],
      [0.36, 0.4],
      [0.4, 0.5],
      [0.47, 0.56],
      [0.5, 0.68],
      [0.58, 0.72],
      [0.6, 0.84],
    ].map(([x, y]) => [x * c, y * h]),
    NOIR,
  );
  for (const [x, y, r] of [
    [0.5, 0.42, 0.035],
    [0.57, 0.53, 0.05],
    [0.65, 0.66, 0.04],
    [0.7, 0.79, 0.05],
    [0.44, 0.34, 0.025],
  ])
    poly(
      g,
      [0, 1, 2, 3, 4, 5].map(k => [(x + Math.cos(k * 1.05 + x * 9) * r * (1 + (k % 2) * 0.25)) * c, y * h + Math.sin(k * 1.05 + x * 9) * r * c]),
      NOIR,
    );
}

const vitesse = (g, d, r, n, c = NOIR) => ecrit(g, n, r, r + d * (n.length > 2 ? 0.15 : 0.19), d * (n.length > 2 ? 0.3 : 0.38), c, { al: 'center' });

/** Bandeau de texte sur fond de couleur : lieu-dit, cours d'eau, distance. */
function bandeau(cle, lignes, cap, coul, txt, bord, { it = false, marge = 0.6, contour = 'rect' } = {}) {
  const m = cap * marge * 1.3,
    l = Math.max(...lignes.map(t => large(t, cap, it))) + 2 * m + cap * 0.3,
    h = lignes.length * cap * 1.62 + cap * 0.75;
  return {
    cle,
    l,
    h,
    contour,
    pxm: 26 / cap,
    dessine(g) {
      fond(g, l, h, coul, bord, cap * 0.1, cap * 0.3);
      lignes.forEach((t, i) => ecrit(g, t, l / 2, cap * (1.55 + i * 1.62), cap, txt, { al: 'center', it }));
    },
  };
}

// ── entrée et sortie d'agglomération ──
function ville([code, nom, cat, num], gm) {
  const cap = 0.2,
    gros = nom.toUpperCase(),
    bas = (cat || '').toUpperCase(),
    e = 0.045,
    marge = 0.17;
  const l = Math.max(large(gros, cap), bas ? large(bas, cap * 0.72, true) : 0, 0.75) + 2 * (marge + e),
    h = 0.5,
    h2 = bas ? 0.38 : 0,
    sep = bas ? 0.03 : 0;
  const barre = (g, y, hh) => {
    g.save();
    g.beginPath();
    g.rect(e, y + e, l - 2 * e, hh - 2 * e);
    g.clip();
    g.strokeStyle = ROUGE;
    g.lineWidth = 0.075;
    g.beginPath();
    g.moveTo(0, y + hh);
    g.lineTo(l, y);
    g.stroke();
    g.restore();
  };
  const haut =
    num && code === 'EB10'
      ? {
          cle: 'num' + num,
          l: 0,
          h: 0.26,
          contour: 'rect',
          pxm: 200,
          dessine(g) {
            cartouche(g, num, 0, 0, 0.148);
          },
        }
      : null;
  if (haut) haut.l = cartouche(null, num, 0, 0, 0.148, false);
  const plaque = {
    cle: code + nom + '|' + bas,
    l,
    h: h + sep + h2,
    contour: 'rect',
    pxm: 170,
    dessine(g) {
      fond(g, l, h, BLANC, ROUGE, e, 0.07);
      ecrit(g, gros, l / 2, h / 2 + cap / 2, cap, NOIR, { al: 'center' });
      if (code === 'EB20') barre(g, 0, h);
      if (bas) {
        g.fillStyle = GRIS;
        g.fillRect(0, h, l, sep);
        g.save();
        g.translate(0, h + sep);
        fond(g, l, h2, BLANC, ROUGE, e * 0.8, 0.06);
        ecrit(g, bas, l / 2, h2 / 2 + cap * 0.36, cap * 0.72, NOIR, { al: 'center', it: true });
        g.restore();
        if (code === 'EB20') barre(g, h + sep, h2);
      }
    },
  };
  return haut ? [haut, plaque] : [plaque];
}

// ── directions ──
const FONDS = { v: [VERT, BLANC], b: [BLEU, BLANC], w: [BLANC, NOIR] };
const estItalique = t => /^(Centre|Toutes|Autres|Zone|Gare|Hôpital|Plage|Port|Mairie)/.test(t);
const nomVille = t => (estItalique(t) ? t : t.toUpperCase());

/** D21 : panneau de position en flèche, avec cartouche au-dessus du premier. */
function d21([, dir, coul, num, villes], gm) {
  const cap = gm >= 1 ? 0.17 : 0.14,
    [f, t] = FONDS[coul] || FONDS.w,
    L = villes.map(v => [nomVille(v[0]), v[1] ? String(v[1]) : '', estItalique(v[0])]);
  const lt = Math.max(...L.map(([n, k, it]) => large(n, cap, it) + (k ? large(k, cap) + cap * 1.1 : 0))),
    h = L.length * cap * 1.65 + cap * 0.85,
    pointe = h * 0.36,
    l = lt + cap * 1.7 + pointe;
  const gauche = dir[0] === 'g',
    biais = dir === 'gh' || dir === 'dh' || dir === 'h',
    signeN = num ? cartoucheSeul(num, cap * 0.85) : null;
  const corps = {
    cle: `D21${dir}${coul}${JSON.stringify(villes)}`,
    l,
    h,
    contour: biais ? 'rect' : gauche ? 'flecheG' : 'flecheD',
    pointe: pointe / l,
    pxm: 24 / cap,
    dessine(g) {
      const e = cap * 0.13,
        trait = (d, c) => {
          const p = d * 1.35;
          if (biais) return rect(g, d, d, l - 2 * d, h - 2 * d, cap * 0.25, c);
          polyRond(
            g,
            gauche
              ? [
                  [p, h / 2],
                  [pointe, d],
                  [l - d, d],
                  [l - d, h - d],
                  [pointe, h - d],
                ]
              : [
                  [l - p, h / 2],
                  [l - pointe, h - d],
                  [d, h - d],
                  [d, d],
                  [l - pointe, d],
                ],
            cap * 0.2,
            c,
          );
        };
      g.fillStyle = f;
      g.fillRect(0, 0, l, h);
      trait(0, coul === 'w' ? NOIR : f);
      if (coul === 'w') trait(e * 0.55, f);
      else {
        trait(e * 0.4, BLANC);
        trait(e * 1.1, f);
      }
      const x0 = gauche ? pointe + cap * 0.55 : cap * 0.75,
        x1 = gauche ? l - cap * 0.75 : l - pointe - cap * 0.45;
      if (biais) fleche(g, dir === 'gh' ? cap * 0.4 : l - cap * 0.4 - cap * 1.5, h / 2 - cap * 0.75, cap * 1.5, ANGLES[dir], t);
      L.forEach(([n, k, it], i) => {
        const y = cap * (1.45 + i * 1.65),
          dx = biais && dir === 'gh' ? cap * 1.2 : 0;
        ecrit(g, n, x0 + dx, y, cap, t, { it });
        if (k) ecrit(g, k, x1 + (dx ? cap * 0.4 : biais ? -cap * 0.9 : 0), y, cap, t, { al: 'right' });
      });
    },
  };
  return signeN ? [signeN, corps] : [corps];
}
function cartoucheSeul(num, cap) {
  const l = cartouche(null, num, 0, 0, cap, false);
  return {
    cle: 'num' + num,
    l,
    h: cap * 1.75,
    contour: 'rect',
    pxm: 24 / cap,
    dessine(g) {
      g.fillStyle = GRIS;
      g.fillRect(0, 0, l, cap * 1.75);
      cartouche(g, num, 0, 0, cap);
    },
  };
}

/** D43 : présignalisation courante, une ligne par direction avec sa flèche. */
function d43([, lignes], gm) {
  const cap = gm >= 2 ? 0.24 : 0.19,
    blocs = lignes.map(([dir, coul, num, villes]) => {
      const L = villes.map(v => [nomVille(v[0]), v[1] ? String(v[1]) : '', estItalique(v[0])]),
        ln = num ? cartouche(null, num, 0, 0, cap * 0.8, false) + cap * 0.5 : 0;
      return {
        dir,
        coul,
        num,
        L,
        ln,
        l: Math.max(...L.map(([n, k, it], i) => large(n, cap, it) + (i ? 0 : 0) + (k ? large(k, cap) + cap * 1.4 : 0))) + ln + cap * 3.6,
        h: L.length * cap * 1.6 + cap * 1.0,
      };
    });
  const l = Math.max(...blocs.map(b => b.l)),
    h = blocs.reduce((a, b) => a + b.h, 0) + cap * 0.15 * (blocs.length - 1);
  return [
    {
      cle: 'D43' + JSON.stringify(lignes),
      l,
      h,
      contour: 'rect',
      pxm: 24 / cap,
      dessine(g) {
        g.fillStyle = GRIS;
        g.fillRect(0, 0, l, h);
        let y = 0;
        for (const b of blocs) {
          const [f, t] = FONDS[b.coul] || FONDS.w,
            dr = /^d/.test(b.dir);
          g.save();
          g.translate(0, y);
          fond(g, l, b.h, f, t === NOIR ? NOIR : BLANC, cap * 0.09, cap * 0.25);
          fleche(g, dr ? l - cap * 2.1 : cap * 0.5, b.h / 2 - cap * 0.8, cap * 1.6, ANGLES[b.dir] ?? 0, t);
          const x0 = dr ? cap * 0.8 : cap * 2.7,
            x1 = l - (dr ? cap * 2.6 : cap * 0.8);
          if (b.num) cartouche(g, b.num, x0, b.h / 2 - cap * 0.7, cap * 0.8);
          b.L.forEach(([n, k, it], i) => {
            const yy = cap * (1.55 + i * 1.6);
            ecrit(g, n, x0 + b.ln, yy, cap, t, { it });
            if (k) ecrit(g, k, x1, yy, cap, t, { al: 'right' });
          });
          g.restore();
          y += b.h + cap * 0.15;
        }
      },
    },
  ];
}

/** D42 : diagramme de giratoire. branches = [angle (0 tout droit, positif à droite), couleur, numéro, [noms]]. */
function d42([, branches], gm) {
  const cap = 0.185,
    vert = branches.some(b => b[1] === 'v'),
    [f, t] = FONDS[vert ? 'v' : 'w'],
    lig = cap * 1.55;
  const cases = branches
    .filter(b => b[3].length)
    .slice(0, 5)
    .map(([a, coul, num, noms]) => {
      const L = noms.slice(0, 2).map(n => [nomVille(n), estItalique(n)]);
      return {
        a,
        coul,
        num,
        L,
        l: Math.max(...L.map(([n, it]) => large(n, cap, it)), num ? cartouche(null, num, 0, 0, cap * 0.75, false) : 0) + cap,
        h: L.length * lig + (num ? cap * 1.6 : 0) + cap * 0.5,
      };
    });
  const cote = s => cases.filter(c => s * c.a > 28 && Math.abs(c.a) <= 165),
    haut = cases.filter(c => Math.abs(c.a) <= 28 || Math.abs(c.a) > 165),
    lg = Math.max(0.35, ...cote(-1).map(c => c.l)),
    ld = Math.max(0.35, ...cote(1).map(c => c.l));
  const R = 0.42,
    lh = Math.max(0, ...haut.map(c => c.l)),
    l = Math.max(lg + ld + R * 2 + 0.55, lh + 0.4),
    cx = l / 2 + (lg - ld) / 2,
    hh = Math.max(
      0.12,
      haut.reduce((s, c) => s + c.h, 0),
    ),
    h = Math.max(hh + 1.62, ...[-1, 1].map(s => cote(s).reduce((q, c) => q + c.h + 0.06, 0) + 0.3)),
    cy = hh + 0.28 + R;
  return [
    {
      cle: 'D42' + JSON.stringify(branches),
      l,
      h,
      contour: 'rect',
      pxm: 24 / cap,
      dessine(g) {
        fond(g, l, h, f, t, 0.03, 0.09);
        g.strokeStyle = t;
        g.lineCap = 'butt';
        g.lineWidth = 0.15;
        g.beginPath();
        g.moveTo(cx, h - 0.1);
        g.lineTo(cx, cy + R * 0.7);
        g.stroke();
        for (const [a] of branches) {
          const x = Math.sin((a * Math.PI) / 180),
            y = -Math.cos((a * Math.PI) / 180);
          if (Math.abs(a) > 165) continue;
          g.lineWidth = 0.1;
          g.beginPath();
          g.moveTo(cx + x * R * 0.7, cy + y * R * 0.7);
          g.lineTo(cx + x * (R + 0.1), cy + y * (R + 0.1));
          g.stroke();
          fleche(g, cx + x * (R + 0.12) - 0.11, cy + y * (R + 0.12) - 0.11, 0.22, a, t);
        }
        g.lineWidth = 0.13;
        g.beginPath();
        g.arc(cx, cy, R * 0.62, 0, 7);
        g.stroke();
        const place = (c, x, y, al) => {
          const [cf, ct] = FONDS[c.coul] || FONDS.w;
          if (cf !== f) {
            rect(g, x - (al === 'right' ? c.l : al === 'center' ? c.l / 2 : 0), y, c.l, c.h, 0.05, ct);
            rect(g, x - (al === 'right' ? c.l : al === 'center' ? c.l / 2 : 0) + 0.015, y + 0.015, c.l - 0.03, c.h - 0.03, 0.04, cf);
          }
          let yy = y + cap * 0.25;
          const xx = x + (al === 'right' ? -cap / 2 : al === 'center' ? 0 : cap / 2);
          if (c.num) {
            const w = cartouche(null, c.num, 0, 0, cap * 0.75, false);
            cartouche(g, c.num, al === 'right' ? xx - w : al === 'center' ? xx - w / 2 : xx, yy, cap * 0.75);
            yy += cap * 1.55;
          }
          for (const [n, it] of c.L) {
            yy += lig;
            ecrit(g, n, xx, yy - cap * 0.4, cap, cf !== f ? ct : t, { it, al });
          }
        };
        let y = 0.06;
        for (const c of haut) {
          place(c, cx, y, 'center');
          y += c.h;
        }
        for (const s of [-1, 1]) {
          const C = cote(s).sort((a, b) => Math.abs(a.a) - Math.abs(b.a)),
            tot = C.reduce((q, c) => q + c.h + 0.06, 0);
          let yy = Math.min(h - tot - 0.08, Math.max(hh + 0.06, cy - tot / 2 + (C[0] ? -Math.cos((C[0].a * Math.PI) / 180) * R * 0.8 : 0)));
          for (const c of C) {
            place(c, s < 0 ? cx - R - 0.2 : cx + R + 0.2, yy, s < 0 ? 'right' : 'left');
            yy += c.h + 0.06;
          }
        }
      },
    },
  ];
}

/** Grands panneaux d'autoroute : présignalisation de sortie (distance) ou de sortie (flèche), avec numéro. */
function sortie([, coul, num, noms, fin], gm) {
  const cap = 0.36,
    L = noms.slice(0, 3).map(n => [nomVille(n), estItalique(n)]),
    l = Math.max(...L.map(([n, it]) => large(n, cap, it)), 2.6) + cap * 2 + (fin === 'f' ? cap * 2.2 : 0),
    h = L.length * cap * 1.6 + cap * 2.5,
    [f, t] = FONDS[coul === 'w' ? 'b' : coul];
  return [
    {
      cle: 'DS' + coul + num + noms + fin,
      l,
      h,
      contour: 'rect',
      pxm: 24 / cap,
      dessine(g) {
        fond(g, l, h, f, BLANC, 0.05, 0.16);
        if (num) {
          const w = large(num, cap * 0.95);
          g.strokeStyle = BLANC;
          g.lineWidth = 0.05;
          g.beginPath();
          g.ellipse(cap * 1.1 + w / 2, cap * 1.15, w / 2 + cap * 0.5, cap * 0.75, 0, 0, 7);
          g.stroke();
          ecrit(g, num, cap * 1.1 + w / 2, cap * 1.62, cap * 0.95, BLANC, { al: 'center' });
        }
        if (fin === 'f') fleche(g, l - cap * 2.6, h / 2 - cap * 1.05, cap * 2.1, 45, t);
        else if (fin) ecrit(g, fin, l - cap * 0.8, cap * 1.6, cap * 0.85, t, { al: 'right' });
        L.forEach(([n, it], i) => ecrit(g, n, cap * 0.8, cap * (3.4 + i * 1.6), cap, t, { it }));
      },
    },
  ];
}
function confirmation([, coul, num, noms], gm) {
  const cap = 0.2,
    [f, t] = FONDS[coul] || FONDS.w,
    L = noms.map(n => (Array.isArray(n) ? [nomVille(n[0]), String(n[1] ?? '')] : [nomVille(n), ''])),
    l = Math.max(...L.map(([n, k]) => large(n, cap) + (k ? large(k, cap) + cap * 1.5 : 0))) + cap * 1.7,
    h = L.length * cap * 1.65 + cap * 0.9;
  const corps = {
    cle: 'D61' + coul + JSON.stringify(noms),
    l,
    h,
    contour: 'rect',
    pxm: 24 / cap,
    dessine(g) {
      fond(g, l, h, f, t, cap * 0.1, cap * 0.28);
      L.forEach(([n, k], i) => {
        ecrit(g, n, cap * 0.8, cap * (1.5 + i * 1.65), cap, t);
        if (k) ecrit(g, k, l - cap * 0.8, cap * (1.5 + i * 1.65), cap, t, { al: 'right' });
      });
    },
  };
  return num ? [cartoucheSeul(num, cap * 0.8), corps] : [corps];
}

// ── borne kilométrique, balises, plaques de rue ──
function borne([, route, num]) {
  const c = /^[AN]/.test(route) ? ROUGE : JAUNE,
    t = c === JAUNE ? NOIR : BLANC,
    r = route.replace(/^([A-Z]+)/, '$1 ');
  return [
    {
      cle: 'PR' + route + num,
      l: 0.5,
      h: 0.72,
      contour: 'borne',
      pxm: 190,
      dessine(g) {
        g.fillStyle = '#e9e7df';
        g.fillRect(0, 0, 0.5, 0.72);
        g.fillStyle = c;
        g.fillRect(0, 0, 0.5, 0.27);
        ecrit(g, r, 0.25, 0.21, 0.1, t, { al: 'center', maxi: 0.4 });
        ecrit(g, num, 0.25, 0.52, 0.15, NOIR, { al: 'center', maxi: 0.4 });
      },
    },
  ];
}
const balise = droite => ({
  cle: 'J4' + droite,
  l: 0.6,
  h: 0.6,
  contour: 'rect',
  pxm: 160,
  dessine(g) {
    g.fillStyle = BLEU;
    g.fillRect(0, 0, 0.6, 0.6);
    g.save();
    if (!droite) {
      g.translate(0.6, 0);
      g.scale(-1, 1);
    }
    poly(
      g,
      [
        [0.12, 0.04],
        [0.3, 0.04],
        [0.52, 0.3],
        [0.3, 0.56],
        [0.12, 0.56],
        [0.34, 0.3],
      ],
      BLANC,
    );
    g.restore();
  },
});

/** Plaque de rue bleue à filet blanc : le type de voie en petit, le nom en gros. */
export function plaqueRue(nom) {
  const m =
      /^(Rue|Avenue|Boulevard|Chemin|Impasse|Place|Allée|Allées|Route|Passage|Quai|Cours|Square|Carrer|Traverse|Rond-Point|Montée|Sentier|Résidence|Voie|Ruelle|Plaça|Esplanade|Promenade|Placette|Cami|Camí)\s+(.+)$/i.exec(
        nom,
      ),
    genre = m ? m[1] : '',
    reste = m ? m[2] : nom,
    cap = 0.078;
  const mots = reste.split(' '),
    L = [reste];
  if (reste.length > 17 && mots.length > 1) {
    let k = 1,
      best = 1e9;
    for (let i = 1; i < mots.length; i++) {
      const d = Math.abs(mots.slice(0, i).join(' ').length - mots.slice(i).join(' ').length);
      if (d < best) {
        best = d;
        k = i;
      }
    }
    L.splice(0, 1, mots.slice(0, k).join(' '), mots.slice(k).join(' '));
  }
  const l = Math.max(0.62, ...L.map(t => large(t, cap) + 0.14)),
    h = (genre ? 0.115 : 0.03) + L.length * cap * 1.5 + 0.055;
  return {
    cle: 'rue' + nom,
    l,
    h,
    contour: 'rect',
    pxm: 210,
    dessine(g) {
      fond(g, l, h, '#123f8c', '#eef0ee', 0.012, 0.03);
      g.strokeStyle = '#eef0ee';
      g.lineWidth = 0.006;
      g.strokeRect(0.024, 0.024, l - 0.048, h - 0.048);
      if (genre) ecrit(g, genre.toUpperCase(), l / 2, 0.098, cap * 0.62, BLANC, { al: 'center' });
      L.forEach((t, i) => ecrit(g, t, l / 2, (genre ? 0.115 : 0.03) + cap * (1.2 + i * 1.5), cap, BLANC, { al: 'center' }));
    },
  };
}

/** Panneau marron d'animation touristique, avec une petite silhouette. */
function marron([, texte, dessin, km], gm) {
  const cap = 0.19,
    mots = texte.split(' '),
    L = [''],
    maxi = Math.max(14, texte.length / 2 + 2);
  for (const m of mots)
    (L[L.length - 1] + ' ' + m).length > maxi && L[L.length - 1] ? L.push(m) : (L[L.length - 1] = (L[L.length - 1] + ' ' + m).trim());
  const l = Math.max(...L.map(t => large(t, cap)), 1.5) + 0.4,
    hd = 0.72,
    h = hd + L.length * cap * 1.55 + (km ? cap * 1.35 : 0) + 0.16;
  return [
    {
      cle: 'H' + texte + km,
      l,
      h,
      contour: 'rect',
      pxm: 120,
      dessine(g) {
        fond(g, l, h, BRUN, BLANC, 0.025, 0.08);
        silhouette(g, dessin, l / 2, 0.1, hd - 0.05);
        L.forEach((t, i) => ecrit(g, t, l / 2, hd + cap * (1.2 + i * 1.55), cap, BLANC, { al: 'center' }));
        if (km) ecrit(g, km, l / 2, h - 0.12, cap * 0.75, BLANC, { al: 'center' });
      },
    },
  ];
}
/** Silhouettes blanches des panneaux marron, dessinées dans un carré de côté h centré sur cx. */
function silhouette(g, nom, cx, y, h) {
  const p = P =>
      poly(
        g,
        P.map(([a, b]) => [cx + a * h, y + b * h]),
        BLANC,
      ),
    creux = P =>
      poly(
        g,
        P.map(([a, b]) => [cx + a * h, y + b * h]),
        BRUN,
      );
  const tour = (x, l, t, b = 0.95) =>
    p([
      [x - l, t],
      [x - l * 0.5, t],
      [x - l * 0.5, t + 0.06],
      [x - l * 0.2, t + 0.06],
      [x - l * 0.2, t],
      [x + l * 0.2, t],
      [x + l * 0.2, t + 0.06],
      [x + l * 0.5, t + 0.06],
      [x + l * 0.5, t],
      [x + l, t],
      [x + l, b],
      [x - l, b],
    ]);
  if (/fort|chateau|citadelle|palais/.test(nom)) {
    p([
      [-0.7, 0.5],
      [0.7, 0.5],
      [0.7, 0.95],
      [-0.7, 0.95],
    ]);
    tour(-0.62, 0.16, 0.25);
    tour(0.62, 0.16, 0.25);
    tour(0, 0.2, 0.1);
    creux([
      [-0.08, 0.95],
      [-0.08, 0.72],
      [0, 0.64],
      [0.08, 0.72],
      [0.08, 0.95],
    ]);
  } else if (/abbaye|eglise|prieure|cathedrale|chapelle/.test(nom)) {
    p([
      [-0.65, 0.95],
      [-0.65, 0.55],
      [-0.35, 0.38],
      [0.2, 0.38],
      [0.2, 0.95],
    ]);
    p([
      [0.2, 0.95],
      [0.2, 0.2],
      [0.38, 0.02],
      [0.56, 0.2],
      [0.56, 0.95],
    ]);
    for (const x of [0.3, 0.46])
      creux([
        [x - 0.04, 0.5],
        [x - 0.04, 0.34],
        [x, 0.29],
        [x + 0.04, 0.34],
        [x + 0.04, 0.5],
      ]);
    creux([
      [-0.3, 0.95],
      [-0.3, 0.74],
      [-0.22, 0.66],
      [-0.14, 0.74],
      [-0.14, 0.95],
    ]);
  } else if (/montagne|canigou|col/.test(nom)) {
    p([
      [-0.85, 0.95],
      [-0.3, 0.3],
      [-0.12, 0.48],
      [0.15, 0.08],
      [0.85, 0.95],
    ]);
    creux([
      [0.15, 0.2],
      [0.3, 0.42],
      [0.2, 0.38],
      [0.12, 0.46],
      [0.03, 0.38],
    ]);
  } else if (/pont|viaduc/.test(nom)) {
    p([
      [-0.85, 0.35],
      [0.85, 0.35],
      [0.85, 0.95],
      [-0.85, 0.95],
    ]);
    for (const x of [-0.55, -0.18, 0.19, 0.56]) {
      g.beginPath();
      g.ellipse(cx + x * h, y + 0.95 * h, 0.14 * h, 0.42 * h, 0, Math.PI, 0);
      g.fillStyle = BRUN;
      g.fill();
    }
  } else if (/phare/.test(nom)) {
    p([
      [-0.14, 0.95],
      [-0.09, 0.32],
      [0.09, 0.32],
      [0.14, 0.95],
    ]);
    p([
      [-0.13, 0.32],
      [-0.13, 0.27],
      [0.13, 0.27],
      [0.13, 0.32],
    ]);
    p([
      [-0.07, 0.26],
      [-0.07, 0.14],
      [0, 0.06],
      [0.07, 0.14],
      [0.07, 0.26],
    ]);
    p([
      [-0.15, 0.16],
      [-0.6, 0.06],
      [-0.6, 0.24],
    ]);
    p([
      [0.15, 0.16],
      [0.6, 0.06],
      [0.6, 0.24],
    ]);
  } else if (/four|solaire/.test(nom)) {
    g.beginPath();
    g.arc(cx, y + h * 0.5, h * 0.42, Math.PI * 0.5, Math.PI * 1.5);
    g.lineTo(cx + h * 0.05, y + h * 0.08);
    g.quadraticCurveTo(cx - h * 0.28, y + h * 0.5, cx + h * 0.05, y + h * 0.92);
    g.fillStyle = BLANC;
    g.fill();
    for (let k = 0; k < 8; k++) {
      const a = k * 0.785;
      p([
        [0.45 + Math.cos(a) * 0.12, 0.5 + Math.sin(a) * 0.12],
        [0.45 + Math.cos(a + 0.12) * 0.24, 0.5 + Math.sin(a + 0.12) * 0.24],
        [0.45 + Math.cos(a - 0.12) * 0.24, 0.5 + Math.sin(a - 0.12) * 0.24],
      ]);
    }
    g.beginPath();
    g.arc(cx + 0.45 * h, y + 0.5 * h, 0.09 * h, 0, 7);
    g.fill();
  } else if (/vigne|vin/.test(nom)) {
    for (const [a, b] of [
      [-0.18, 0.4],
      [0, 0.4],
      [0.18, 0.4],
      [-0.09, 0.55],
      [0.09, 0.55],
      [0, 0.7],
    ]) {
      g.beginPath();
      g.arc(cx + a * h, y + b * h, 0.1 * h, 0, 7);
      g.fillStyle = BLANC;
      g.fill();
    }
    p([
      [-0.02, 0.32],
      [-0.02, 0.1],
      [0.03, 0.1],
      [0.03, 0.32],
    ]);
    p([
      [0.03, 0.2],
      [0.3, 0.06],
      [0.36, 0.26],
      [0.14, 0.32],
    ]);
  } else if (/train/.test(nom)) {
    p([
      [-0.7, 0.3],
      [0.55, 0.3],
      [0.7, 0.6],
      [0.7, 0.78],
      [-0.7, 0.78],
    ]);
    for (const x of [-0.5, -0.2, 0.1])
      creux([
        [x - 0.1, 0.4],
        [x + 0.1, 0.4],
        [x + 0.1, 0.56],
        [x - 0.1, 0.56],
      ]);
    for (const x of [-0.45, 0.4]) {
      g.beginPath();
      g.arc(cx + x * h, y + 0.84 * h, 0.1 * h, 0, 7);
      g.fillStyle = BLANC;
      g.fill();
    }
  } else if (/grotte/.test(nom)) {
    p([
      [-0.75, 0.95],
      [-0.6, 0.3],
      [-0.1, 0.1],
      [0.5, 0.25],
      [0.75, 0.95],
    ]);
    creux([
      [-0.4, 0.95],
      [-0.32, 0.5],
      [-0.22, 0.62],
      [-0.12, 0.42],
      [0, 0.66],
      [0.12, 0.44],
      [0.26, 0.6],
      [0.4, 0.95],
    ]);
  } else {
    p([
      [-0.7, 0.95],
      [-0.7, 0.55],
      [-0.45, 0.4],
      [-0.2, 0.55],
      [-0.2, 0.95],
    ]);
    p([
      [-0.15, 0.95],
      [-0.15, 0.45],
      [0.1, 0.25],
      [0.35, 0.45],
      [0.35, 0.95],
    ]);
    p([
      [0.4, 0.95],
      [0.4, 0.6],
      [0.58, 0.48],
      [0.75, 0.6],
      [0.75, 0.95],
    ]);
  }
}

// ── table des codes ──
const SIGNES = {
  A16: ([c, pc], g) =>
    danger(c + pc, g, (k, l, h) => {
      pictogramme(k, 'A16', l, h);
      if (pc !== '10 %') {
        k.save();
        k.translate(l * 0.275, h * 0.775);
        k.rotate(0.33);
        k.fillStyle = '#000';
        k.fillRect(-l * 0.125, -h * 0.075, l * 0.27, h * 0.125);
        ecrit(k, pc, 0, h * 0.045, h * 0.085, BLANC, { al: 'center' });
        k.restore();
      }
    }),
  A19: ([c], g) => danger(c, g, rochers),
  A15a1: ([c], g) =>
    danger(c, g, (k, l, h) =>
      poly(
        k,
        VACHE.map(([x, y]) => [(x * 0.82 + 0.09) * l, (y * 0.8 + 0.2) * h]),
        NOIR,
      ),
    ),
  AB3a: ([c], g) => {
    const l = pick('tri', g),
      h = l * 0.866;
    return {
      cle: c,
      l,
      h,
      contour: 'triInverse',
      pxm: 150 / l,
      dessine(k) {
        k.save();
        k.translate(0, h);
        k.scale(1, -1);
        poly(
          k,
          [
            [0, 0],
            [l, 0],
            [l, h],
            [0, h],
          ],
          BLANC,
        );
        polyRond(k, triangle(l, l * 0.012), l * 0.05, ROUGE);
        polyRond(k, triangle(l, l * 0.1), l * 0.02, BLANC);
        k.restore();
      },
    };
  },
  AB4: ([c], g) => {
    const l = pick('octo', g),
      P = (r, k = 8) => [...Array(k)].map((_, i) => [l / 2 + r * Math.cos(((i + 0.5) * 6.2832) / k), l / 2 + r * Math.sin(((i + 0.5) * 6.2832) / k)]);
    return {
      cle: c,
      l,
      h: l,
      contour: 'octo',
      pxm: 150 / l,
      dessine(k) {
        k.fillStyle = BLANC;
        k.fillRect(0, 0, l, l);
        poly(k, P(l * 0.512), ROUGE);
        ecrit(k, 'STOP', l / 2, l / 2 + l * 0.15, l * 0.3, BLANC, { al: 'center', maxi: l * 0.8 });
      },
    };
  },
  AB25: ([c], g) =>
    danger(c, g, (k, l, h) => {
      for (let i = 0; i < 3; i++) {
        k.save();
        k.translate(l / 2, h * 0.62);
        k.rotate(i * 2.0944);
        k.strokeStyle = NOIR;
        k.lineWidth = l * 0.055;
        k.beginPath();
        k.arc(0, 0, l * 0.15, -2.5, -0.75);
        k.stroke();
        const a = -0.62,
          x = Math.cos(a) * l * 0.15,
          y = Math.sin(a) * l * 0.15;
        k.translate(x, y);
        k.rotate(a + 1.57);
        poly(
          k,
          [
            [l * 0.075, 0],
            [-l * 0.03, -l * 0.075],
            [-l * 0.03, l * 0.075],
          ],
          NOIR,
        );
        k.restore();
      }
    }),
  AB6: ([c], g) => {
    const l = pick('carre', g) * 1.25,
      L = d => [
        [l / 2, d],
        [l - d, l / 2],
        [l / 2, l - d],
        [d, l / 2],
      ];
    return {
      cle: c,
      l,
      h: l,
      contour: 'losange',
      pxm: 130 / l,
      dessine(k) {
        k.fillStyle = BLANC;
        k.fillRect(0, 0, l, l);
        polyRond(k, L(l * 0.02), l * 0.05, NOIR);
        polyRond(k, L(l * 0.035), l * 0.05, BLANC);
        polyRond(k, L(l * 0.19), l * 0.03, JAUNE);
      },
    };
  },
  B1: ([c], g) =>
    interdit(
      c,
      g,
      (k, d, r) => {
        k.fillStyle = BLANC;
        k.fillRect(d * 0.16, r - d * 0.085, d * 0.68, d * 0.17);
      },
      ROUGE,
    ),
  B14: ([c, n], g) => interdit(c + n, g, (k, d, r) => vitesse(k, d, r, n)),
  B33: ([c, n], g) => {
    const d = pick('disque', g);
    return {
      cle: c + n,
      l: d,
      h: d,
      contour: 'disque',
      pxm: 150 / d,
      dessine(k) {
        const r = d / 2;
        k.beginPath();
        k.arc(r, r, r, 0, 7);
        k.fillStyle = NOIR;
        k.fill();
        k.beginPath();
        k.arc(r, r, r * 0.965, 0, 7);
        k.fillStyle = BLANC;
        k.fill();
        vitesse(k, d, r, n, '#7d8085');
        k.save();
        k.beginPath();
        k.arc(r, r, r * 0.965, 0, 7);
        k.clip();
        k.strokeStyle = NOIR;
        k.lineWidth = d * 0.035;
        for (const e of [-0.09, -0.03, 0.03, 0.09]) {
          k.beginPath();
          k.moveTo(r - r + e * d, d + e * d);
          k.lineTo(d + e * d, e * d);
          k.stroke();
        }
        k.restore();
      },
    };
  },
  B30: ([c]) => {
    const l = 0.8,
      h = 0.98;
    return {
      cle: c,
      l,
      h,
      contour: 'rect',
      pxm: 160,
      dessine(k) {
        fond(k, l, h, BLANC, NOIR, 0.012, 0.06);
        k.save();
        k.translate(0.13, 0.08);
        const d = 0.54;
        k.beginPath();
        k.arc(d / 2, d / 2, d / 2, 0, 7);
        k.fillStyle = ROUGE;
        k.fill();
        k.beginPath();
        k.arc(d / 2, d / 2, d * 0.38, 0, 7);
        k.fillStyle = BLANC;
        k.fill();
        vitesse(k, d, d / 2, '30');
        k.restore();
        ecrit(k, 'ZONE', l / 2, 0.88, 0.15, NOIR, { al: 'center' });
      },
    };
  },
  B51: () => {
    const l = 0.8,
      h = 0.98;
    return {
      cle: 'B51',
      l,
      h,
      contour: 'rect',
      pxm: 160,
      dessine(k) {
        fond(k, l, h, BLANC, NOIR, 0.012, 0.06);
        k.save();
        k.translate(0.13, 0.08);
        const d = 0.54;
        k.beginPath();
        k.arc(d / 2, d / 2, d / 2, 0, 7);
        k.strokeStyle = '#9a9da2';
        k.lineWidth = 0.06;
        k.stroke();
        vitesse(k, d, d / 2, '30', '#9a9da2');
        k.restore();
        ecrit(k, 'ZONE', l / 2, 0.88, 0.15, '#9a9da2', { al: 'center' });
        k.strokeStyle = NOIR;
        k.lineWidth = 0.035;
        for (const e of [-0.05, 0.01, 0.07]) {
          k.beginPath();
          k.moveTo(0.06 + e, h - 0.06);
          k.lineTo(l - 0.08 + e, 0.06);
          k.stroke();
        }
      },
    };
  },
  B52: () => ({
    cle: 'B52',
    l: 1.05,
    h: 0.75,
    contour: 'rect',
    pxm: 150,
    dessine(k) {
      fond(k, 1.05, 0.75, BLEU, BLANC, 0.025, 0.06);
      poly(
        k,
        [
          [0.58, 0.62],
          [0.58, 0.32],
          [0.75, 0.17],
          [0.92, 0.32],
          [0.92, 0.62],
        ],
        BLANC,
      );
      poly(
        k,
        [
          [0.7, 0.62],
          [0.7, 0.42],
          [0.8, 0.42],
          [0.8, 0.62],
        ],
        BLEU,
      );
      const bonhomme = (x, y, e) => {
        k.fillStyle = BLANC;
        k.beginPath();
        k.arc(x, y, 0.045 * e, 0, 7);
        k.fill();
        poly(
          k,
          [
            [x - 0.05 * e, y + 0.06 * e],
            [x + 0.05 * e, y + 0.06 * e],
            [x + 0.04 * e, y + 0.22 * e],
            [x + 0.07 * e, y + 0.42 * e],
            [x + 0.02 * e, y + 0.42 * e],
            [x, y + 0.27 * e],
            [x - 0.05 * e, y + 0.42 * e],
            [x - 0.1 * e, y + 0.42 * e],
            [x - 0.04 * e, y + 0.22 * e],
          ],
          BLANC,
        );
      };
      bonhomme(0.2, 0.17, 1);
      bonhomme(0.36, 0.3, 0.74);
      k.beginPath();
      k.arc(0.46, 0.58, 0.035, 0, 7);
      k.fillStyle = BLANC;
      k.fill();
    },
  }),
  C12: ([c], g) =>
    indic(c, g, BLEU, (k, l) => {
      poly(
        k,
        [
          [0.5, 0.12],
          [0.76, 0.42],
          [0.76, 0.54],
          [0.57, 0.36],
          [0.57, 0.88],
          [0.43, 0.88],
          [0.43, 0.36],
          [0.24, 0.54],
          [0.24, 0.42],
        ].map(p => p.map(v => v * l)),
        BLANC,
      );
    }),
  C20a: ([c], g) =>
    indic(c, g, BLEU, (k, l) => {
      polyRond(
        k,
        [
          [0.5, 0.13],
          [0.9, 0.84],
          [0.1, 0.84],
        ].map(p => p.map(v => v * l)),
        l * 0.02,
        BLANC,
      );
      k.save();
      k.translate(l * 0.12, l * 0.14);
      pictogramme(k, 'A13b', l * 0.76, l * 0.7);
      k.restore();
    }),
  C1a: ([c], g) => indic(c, g, BLEU, (k, l) => ecrit(k, 'P', l * 0.5, l * 0.8, l * 0.6, BLANC, { al: 'center' })),
  C6: () => ({
    cle: 'C6',
    l: 0.5,
    h: 0.62,
    contour: 'rect',
    pxm: 170,
    dessine(k) {
      fond(k, 0.5, 0.62, BLEU, BLANC, 0.018, 0.05);
      rect(k, 0.1, 0.1, 0.3, 0.3, 0.04, BLANC);
      rect(k, 0.13, 0.14, 0.24, 0.12, 0.01, BLEU);
      for (const x of [0.16, 0.34]) {
        k.beginPath();
        k.arc(x, 0.4, 0.035, 0, 7);
        k.fillStyle = BLANC;
        k.fill();
      }
      ecrit(k, 'BUS', 0.25, 0.56, 0.085, BLANC, { al: 'center' });
    },
  }),
  HOP: ([c], g) => indic(c, g, BLEU, (k, l) => ecrit(k, 'H', l * 0.5, l * 0.8, l * 0.6, BLANC, { al: 'center' })),
  CE21: ([c], g) =>
    indic(c, g, BLEU, (k, l) => {
      rect(k, l * 0.14, l * 0.14, l * 0.72, l * 0.72, l * 0.03, BLANC);
      for (let i = -3; i <= 3; i++) {
        k.save();
        k.translate(l * 0.5, l * 0.72);
        k.rotate(i * 0.42);
        poly(
          k,
          [
            [-l * 0.022, -l * 0.24],
            [l * 0.022, -l * 0.24],
            [l * 0.04, -l * 0.48],
            [-l * 0.04, -l * 0.48],
          ],
          NOIR,
        );
        k.restore();
      }
      k.beginPath();
      k.arc(l * 0.5, l * 0.72, l * 0.13, Math.PI, 0);
      k.fillStyle = NOIR;
      k.fill();
    }),
  C207: ([c]) => ({
    cle: c,
    l: 1.15,
    h: 1.15,
    contour: 'rect',
    pxm: 130,
    dessine(k) {
      fond(k, 1.15, 1.15, BLEU, BLANC, 0.03, 0.08);
      autoroute(k);
    },
  }),
  C208: ([c]) => ({
    cle: c,
    l: 1.15,
    h: 1.15,
    contour: 'rect',
    pxm: 130,
    dessine(k) {
      fond(k, 1.15, 1.15, BLEU, BLANC, 0.03, 0.08);
      autoroute(k);
      k.strokeStyle = ROUGE;
      k.lineWidth = 0.11;
      k.beginPath();
      k.moveTo(0.06, 1.09);
      k.lineTo(1.09, 0.06);
      k.stroke();
    },
  }),
  C64: ([c, d]) => ({
    cle: c + d,
    l: 1.9,
    h: 1.5,
    contour: 'rect',
    pxm: 90,
    dessine(k) {
      fond(k, 1.9, 1.5, BLEU, BLANC, 0.04, 0.1);
      ecrit(k, 'PÉAGE', 0.95, 0.52, 0.3, BLANC, { al: 'center' });
      ecrit(k, 'TOLL', 0.95, 0.86, 0.17, BLANC, { al: 'center', it: true });
      ecrit(k, d, 0.95, 1.3, 0.26, BLANC, { al: 'center' });
    },
  }),
  M2: ([c, t]) => bandeau(c + t, [t], 0.13, BLANC, NOIR, NOIR),
  E31: ([c, t]) => bandeau(c + t, [t], 0.16, NOIR, BLANC, BLANC),
  E32: ([c, t]) => bandeau(c + t, [t], 0.15, BLANC, NOIR, NOIR, { it: true }),
  COL: ([c, n, a]) => bandeau(c + n, [n, a], 0.17, BLANC, NOIR, NOIR),
  E36: ([c, a, b]) => {
    const s = bandeau(c + a, [a, b], 0.22, BRUN, BLANC, BLANC),
      l = s.l,
      d = s.dessine;
    return {
      ...s,
      h: s.h + 0.42,
      dessine(k) {
        k.save();
        k.translate(0, 0.42);
        d(k);
        k.restore();
        sangEtOr(k, 0, 0, l, 0.44);
      },
    };
  },
};
/** Pictogramme d'autoroute : deux chaussées qui passent sous un pont. */
function autoroute(k) {
  poly(
    k,
    [
      [0.24, 1.0],
      [0.44, 0.18],
      [0.53, 0.18],
      [0.49, 1.0],
    ],
    BLANC,
  );
  poly(
    k,
    [
      [0.91, 1.0],
      [0.71, 0.18],
      [0.62, 0.18],
      [0.66, 1.0],
    ],
    BLANC,
  );
  k.fillStyle = BLEU;
  k.fillRect(0.1, 0.4, 0.95, 0.2);
  k.fillStyle = BLANC;
  k.fillRect(0.16, 0.43, 0.83, 0.11);
}
/** Bandes sang et or, horizontales. */
export function sangEtOr(k, x, y, l, h) {
  k.fillStyle = '#fcdd09';
  k.fillRect(x, y, l, h);
  k.fillStyle = '#da121a';
  for (let i = 0; i < 4; i++) k.fillRect(x, y + (h * (1 + 2 * i)) / 9, l, h / 9);
}

const FAMILLES = { EB10: ville, EB20: ville, D21: d21, D42: d42, D43: d43, D61: confirmation, DS: sortie, PR: borne, H: marron };

/** Plaque(s) d'un code, de haut en bas. */
export function signes(p, gamme) {
  const c = p[0];
  if (FAMILLES[c]) return FAMILLES[c](p, gamme);
  if (c === 'J4') return [balise(p[1] === 'd')];
  if (SIGNES[c]) return [SIGNES[c](p, gamme)];
  if (PICTOS.includes(c)) return [danger(c, gamme, (g, l, h) => pictogramme(g, c, l, h))];
  console.warn('panneau inconnu', c);
  return [];
}
