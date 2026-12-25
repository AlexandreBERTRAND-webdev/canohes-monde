// Totems à l'entrée des parkings et stations-service (b.meta.decor.totems et stations, voir v2/generateur/decor_commerces.py). Noms en toutes lettres et couleurs, aucun logo ; carburants : seulement ceux qui sont vraiment vendus.
import { forme, boite, latte, tube } from './formes.js';
import { pompe } from './formes_rue.js';
import { pose, largeur, rvb } from './lettres.js';
import { ecrit, large } from './signes.js';

const F = {};
function formes() {
  const blanc = { col: 0xf0f1f0, r: 0.5 },
    teint = { col: 0xffffff, r: 0.45, teinte: true };
  F.corps = forme([[latte(1, 1, 1), { y: 0.5, ...teint }]]); // étiré aux dimensions du totem
  F.socle = forme([[latte(1, 1, 1), { y: 0.5, col: 0xa9a7a1, r: 0.9 }]]);
  F.dalle = forme([[latte(1, 1, 1), { y: 0.5, ...blanc }]]);
  F.rive = forme([[latte(1, 1, 1), { y: 0.5, ...teint }]]);
  F.plafond = forme([[latte(1, 0.04, 1), { col: 0xf6f8f8, r: 0.4, lu: 0.8 }]]);
  F.poteau = forme([[tube(0.16, 0.16, 1, 12, true), { col: 0xdfe2e2, r: 0.45 }]]);
  F.poteauLoin = forme([[latte(0.28, 1, 0.28), { y: 0.5, col: 0xdfe2e2, r: 0.45 }]]);
  F.pompe = forme(pompe(0));
  F.pompeLoin = forme([
    [boite(1.3, 0.16, 5.2, 0.06), { y: 0.08, col: 0xcfcac0, r: 0.9 }],
    ...[-1.2, 1.2].map(z => [latte(0.55, 1.75, 0.85), { y: 1, z, ...blanc }]),
  ]);
}

export function branche(T) {
  formes();
  T.indexeur(b => {
    const D = b.meta.decor || {};
    for (const cle of ['totems', 'stations']) for (const e of D[cle] || []) T.ranger(b, cle, e[0], e[1], e);
  });
  T.batisseur(t => {
    for (const e of t.elements('totems')) totem(t, e);
    for (const e of t.elements('stations')) station(t, e);
  });
}

/** Un nom par bandeau de couleur, du plus grand magasin au plus petit ; les carburants dessous. */
function dessin(noms, gaz, l, h) {
  const hg = gaz.length ? Math.min(0.42 * h, gaz.length * 0.52) : 0,
    hn = Math.min((h - hg) / noms.length, noms.length > 1 ? 1.5 : 2.2);
  return {
    lueur: 1,
    cle: 'tot' + noms.map(n => n.join()).join('/') + gaz.join() + l + h,
    l,
    h,
    contour: 'rect',
    pxm: Math.min(90, 700 / h),
    dessine(k) {
      k.fillStyle = noms.length > 1 ? '#e8e9e8' : noms[0][1];
      k.fillRect(0, 0, l, h);
      noms.forEach(([nom, fond, encre], i) => {
        const y = i * hn,
          M = nom.split(' '),
          lignes = M.length > 1 && large(nom, 0.3) > l * 0.88 ? [M[0], M.slice(1).join(' ')] : [nom],
          cap = Math.min(0.5, (hn * 0.5) / lignes.length);
        k.fillStyle = fond;
        k.fillRect(0, y, l, hn - (noms.length > 1 ? 0.05 : 0));
        lignes.forEach((t, j) => ecrit(k, t, l / 2, y + hn / 2 + cap * (0.5 + (j - (lignes.length - 1) / 2) * 1.35), cap, encre, { al: 'center', maxi: l * 0.86 }));
      });
      gaz.forEach((t, i) => {
        const y = h - hg + (i * hg) / gaz.length;
        k.fillStyle = '#1b2329';
        k.fillRect(l * 0.06, y + 0.03, l * 0.88, hg / gaz.length - 0.08);
        ecrit(k, t, l / 2, y + (hg / gaz.length) * 0.66, 0.17, '#f4c430', { al: 'center', maxi: l * 0.8 });
      });
    },
  };
}

function totem(t, [x, y, z, cap, h, l, noms, gaz]) {
  x -= t.u0;
  y -= t.v0;
  const pied = 0.9;
  t.meubles.ajoute(F.socle, x, y, z - 0.6, cap, { e: [0.5, pied + 0.6, l * 0.72] });
  t.meubles.ajoute(F.corps, x, y, z + pied, cap, { e: [0.3, h - pied, l], teinte: rvb(noms[0][1]) }); // reste visible quand la planche de dessins ne l'est plus
  t.plaque(dessin(noms, gaz, l, h - pied), x, y, z + pied, cap, { dos: 'dessin', ep: 0.34 });
}

/** Auvent de station aux vraies dimensions, une ou deux rangées de pompes dessous, le nom sur les deux longs côtés. Sans auvent (h = 0) : les pompes seules. ilots : [le long, en travers, écart d'altitude, socle] ; creux : ce dont les poteaux descendent sous l'altitude de la station. */
function station(t, [x, y, z, cap, l, larg, h, fond, encre, nom, ilots = [[0, 0]], creux = 0]) {
  x -= t.u0;
  y -= t.v0;
  const c = Math.cos(cap),
    s = Math.sin(cap),
    en = (a, d) => [x + c * a - s * d, y + s * a + c * d],
    teinte = rvb(fond),
    n = Math.max(1, Math.min(6, Math.round(l / 7))),
    rangs = larg > 15 ? [-larg / 4, larg / 4] : [0],
    M = t.meubles;
  if (creux > 0.8) M.ajoute(F.socle, x, y, z - creux - 0.3, cap, { e: [l + 0.4, creux + 0.33, larg + 0.4] }); // forte pente : dalle soutenue
  for (const [q, d, dz = 0, socle = 0] of ilots) {
    const [a, b] = en(q, d);
    if (socle) M.ajoute(F.socle, a, b, z + dz - socle, cap, { e: [1.3, socle, 5.2] }); // sol en pente : la pompe reste d'aplomb
    M.morceau(
      a,
      b,
      () => M.ajoute(F.pompe, a, b, z + dz, cap, { teinte }),
      () => M.ajoute(F.pompeLoin, a, b, z + dz, cap),
    );
  }
  if (!h) return;
  for (const d of rangs)
    for (let i = 0; i < n; i++)
      for (const q of larg > 6 ? [-1, 1] : [0]) {
        const e = { e: [1, h + 0.1 + creux, 1] },
          [u, v] = en(((i + 0.5) / n - 0.5) * l, d + q * Math.min(3.2, larg / 2 - 0.8));
        M.morceau(
          u,
          v,
          () => M.ajoute(F.poteau, u, v, z - creux, cap, e),
          () => M.ajoute(F.poteauLoin, u, v, z - creux, cap, e),
        );
      }
  M.ajoute(F.dalle, x, y, z + h, cap, { e: [l, 0.86, larg] });
  M.ajoute(F.rive, x, y, z + h + 0.12, cap, { e: [l + 0.08, 0.62, larg + 0.08], teinte });
  M.ajoute(F.plafond, x, y, z + h - 0.02, cap, { e: [l - 0.8, 1, larg - 0.8] });
  const H = Math.min(0.42, (0.7 * l) / largeur(nom));
  for (const q of [-1, 1]) {
    const [u, v] = en(0, q * (larg / 2 + 0.02));
    pose(t, nom, u, v, z + h + 0.43 - H / 2, cap + (q * Math.PI) / 2, H, encre);
  }
}
