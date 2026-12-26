// Compte ce qui coupe ou mord une chaussée roulable dans les blocs publiés : clôtures, murs de bâtiment, parapets, murs de soutènement, portails, cases d'obstacle.
// Usage : node v2/essais/mesures/murs_sur_route.mjs <adresse du jeu ou dossier de blocs> <sortie> ix_iy [ix_iy ...]
// CLOT=<dossier> remplace les clôtures publiées par <dossier>/<bloc>_clot.json ({ p: [x0,y0,x1,y1,...] en mètres, g: [genre,...] }) : même compteur avant et après un essai de pose.
// Sort un <bloc>.json par bloc : { stats, touches: [{ quoi, genre, x, y, long, coupe, route }] } en Lambert-93. « sur la chaussée » = le point et ses quatre voisins à 35 cm sont dans l'enrobé dessiné (couche chaussee).
// Les maisons simplifiées (vues à plus de 125 m, remplacées par la vraie quand on approche) sont comptées à part : rien à heurter, mais elles ne doivent pas barrer la vue d'une rue.
// « coupe » = l'objet passe à moins d'un mètre de l'axe d'une route : une voiture qui suit l'axe le touche. Sauf au dernier mètre d'une impasse : un mur y ferme la rue, comme en vrai.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { couche, decompresse, ouvre, routes } from '../../jeu/src/noyau/decode.js';

const [source, sortie, ...choix] = process.argv.slice(2),
  LIGNE = /^http/.test(source),
  GENRES = ['mur enduit', 'muret et grille', 'grillage', 'haie', 'mur de pierre', 'palissade', 'muret et haie', 'lisses de bois'],
  MARGE = 0.35;
mkdirSync(sortie, { recursive: true });
let fiche = null;
async function fichier(cle, nom) {
  if (!LIGNE) return existsSync(join(source, cle, nom)) ? new Response(readFileSync(join(source, cle, nom))) : null;
  fiche ??= await (await fetch(new URL('blocs.json', source))).json();
  const u = new URL(`${fiche.bases[fiche.blocs[cle]]}${cle}/${nom}`, source);
  for (let k = 0; k < 5; k++) {
    try {
      const r = await fetch(u);
      if (r.ok) return r;
      if (r.status === 404) return null;
    } catch {}
    await new Promise(f => setTimeout(f, 1500 * 2 ** k));
  }
  throw new Error('illisible : ' + u);
}

class Cases {
  constructor(pas) {
    this.pas = pas;
    this.m = new Map();
  }
  met(x0, y0, x1, y1, v) {
    const p = this.pas;
    for (let i = Math.floor(Math.min(x0, x1) / p); i <= Math.floor(Math.max(x0, x1) / p); i++)
      for (let j = Math.floor(Math.min(y0, y1) / p); j <= Math.floor(Math.max(y0, y1) / p); j++) {
        const k = i * 100003 + j,
          l = this.m.get(k);
        l ? l.push(v) : this.m.set(k, [v]);
      }
  }
  en(x, y) {
    return this.m.get(Math.floor(x / this.pas) * 100003 + Math.floor(y / this.pas)) || [];
  }
}

function triangles(q) {
  // couche -> tableau de triangles [x,y,z]*3 en repère du bloc (y vers le nord)
  const n = q.tab.pos.length / 3,
    P = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    P[i * 3] = q.o[0] + (q.e[0] * q.tab.pos[i * 3]) / 65535;
    P[i * 3 + 1] = -(q.o[2] + (q.e[2] * q.tab.pos[i * 3 + 2]) / 65535);
    P[i * 3 + 2] = q.o[1] + (q.e[1] * q.tab.pos[i * 3 + 1]) / 65535;
  }
  return P;
}

async function mesure(cle) {
  const [ix, iy] = cle.split('_').map(Number),
    X0 = ix * 2000,
    Y0 = iy * 2000,
    d = ouvre(await decompresse(await fichier(cle, 'd.bin'))),
    rn = await fichier(cle, 'n.bin'),
    n = rn ? ouvre(await decompresse(rn)) : null,
    M = d.entete;
  routes(M, d.tab);
  const T = {};
  for (const [f, C] of [[d, M.couches || []], [n, (n && n.entete.couches) || []]])
    for (const c of C) if (['chaussee', 'murs', 'ouvrage', 'trottoir', 'bordure'].includes(c.nom)) for (const q of couche(c, f.tab)) {
        const P = triangles(q);
        // la surface des parkings est rangée avec les chaussées (familles 192 et plus) : une clôture au bord d'un parking n'est pas sur la rue
        if (c.nom === 'chaussee' && q.tab.sty) {
          const deux = [[], []];
          for (let k = 0; k < P.length; k += 9) deux[q.tab.sty[k / 3] >= 192 ? 1 : 0].push(...P.subarray(k, k + 9));
          deux[0].length && (T.chaussee ||= []).push(Float32Array.from(deux[0]));
          deux[1].length && (T.parking ||= []).push(Float32Array.from(deux[1]));
        } else if (c.nom !== 'murs' || !q.parLots) (T[c.nom] ||= []).push(P);
        else {
          // chaque lot de bâtiments porte trois paquets : toujours, de près, de loin (une simple boîte, jamais affichée près de la voiture)
          let k = 0;
          for (const [num, nt] of q.cases) {
            (T[num < 48 && num % 3 === 2 ? 'lointain' : 'murs'] ||= []).push(P.subarray(k * 9, (k + nt) * 9));
            k += nt;
          }
        }
      }
  // axes des routes
  const A = new Cases(12),
    R = M.routes || [];
  let km = 0,
    kmc = 0;
  R.forEach((r, i) => {
    for (let k = 0; k + 5 < r.p.length; k += 3) {
      const [x0, y0, z0, x1, y1, z1] = r.p.slice(k, k + 6),
        l = Math.hypot(x1 - x0, y1 - y0),
        h = r.l / 2 + 1;
      r.n < 5 ? (km += l) : (kmc += l);
      A.met(Math.min(x0, x1) - h, Math.min(y0, y1) - h, Math.max(x0, x1) + h, Math.max(y0, y1) + h, [i, x0, y0, z0, x1, y1, z1]);
    }
  });
  /** Route la plus proche dont le couloir contient le point, à moins de 2,5 m de hauteur de z s'il est donné. */
  const bouts = new Cases(4); // les deux bouts de chaque route, et ceux où rien d'autre ne passe (impasses)
  R.forEach((r, i) => [r.p.slice(0, 2), r.p.slice(-3, -1)].forEach(([x, y]) => bouts.met(x - 1, y - 1, x + 1, y + 1, [i, x, y])));
  const impasse = (i, x, y) => {
    for (const [j, a, b] of bouts.en(x, y)) {
      if (j !== i || Math.hypot(a - x, b - y) > 1.4 || a < 5 || b < 5 || a > 1995 || b > 1995) continue;
      return !A.en(a, b).some(([k, x0, y0, , x1, y1]) => {
        if (k === i) return false;
        const dx = x1 - x0,
          dy = y1 - y0,
          t = Math.max(0, Math.min(1, ((a - x0) * dx + (b - y0) * dy) / (dx * dx + dy * dy || 1e-9)));
        return Math.hypot(a - x0 - t * dx, b - y0 - t * dy) < 1.5;
      });
    }
    return false;
  };
  const route = (x, y, z) => {
    let b = null;
    for (const [i, x0, y0, z0, x1, y1, z1] of A.en(x, y)) {
      const dx = x1 - x0,
        dy = y1 - y0,
        l2 = dx * dx + dy * dy || 1e-9,
        t = Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / l2)),
        e = Math.hypot(x - x0 - t * dx, y - y0 - t * dy),
        zr = z0 + t * (z1 - z0);
      if (e > R[i].l / 2 + 1 || (z !== undefined && Math.abs(z - zr) > 2.5)) continue;
      if (!b || e < b.e) b = { i, e, t, z: zr, n: R[i].n, niv: R[i].niv };
    }
    return b;
  };
  // enrobé dessiné
  const S = new Cases(3);
  for (const P of T.chaussee || [])
    for (let k = 0; k < P.length; k += 9) {
      const t = P.subarray(k, k + 9);
      if (Math.abs((t[3] - t[0]) * (t[7] - t[1]) - (t[6] - t[0]) * (t[4] - t[1])) < 1e-4) continue;
      S.met(Math.min(t[0], t[3], t[6]), Math.min(t[1], t[4], t[7]), Math.max(t[0], t[3], t[6]), Math.max(t[1], t[4], t[7]), t);
    }
  const enrobe = (x, y, z) => {
    for (const t of S.en(x, y)) {
      const a = (t[3] - t[0]) * (y - t[1]) - (t[4] - t[1]) * (x - t[0]),
        b = (t[6] - t[3]) * (y - t[4]) - (t[7] - t[4]) * (x - t[3]),
        c = (t[0] - t[6]) * (y - t[7]) - (t[1] - t[7]) * (x - t[6]);
      if ((a >= 0 && b >= 0 && c >= 0) || (a <= 0 && b <= 0 && c <= 0)) {
        const s = a + b + c,
          zz = s ? (b * t[2] + c * t[5] + a * t[8]) / s : t[2];
        if (z === undefined || Math.abs(z - zz) < 2.5) return zz;
      }
    }
    return null;
  };
  // trottoirs et accotements dessinés : une clôture entre le trottoir et une cour goudronnée borde la rue, elle ne traverse rien
  const W = new Cases(3);
  for (const P of T.trottoir || [])
    for (let k = 0; k < P.length; k += 9) {
      const t = P.subarray(k, k + 9);
      W.met(Math.min(t[0], t[3], t[6]), Math.min(t[1], t[4], t[7]), Math.max(t[0], t[3], t[6]), Math.max(t[1], t[4], t[7]), t);
    }
  const Pk = new Cases(3);
  for (const P of T.parking || [])
    for (let k = 0; k < P.length; k += 9) {
      const t = P.subarray(k, k + 9);
      Pk.met(Math.min(t[0], t[3], t[6]), Math.min(t[1], t[4], t[7]), Math.max(t[0], t[3], t[6]), Math.max(t[1], t[4], t[7]), t);
    }
  const auParking = (x, y) =>
    Pk.en(x, y).some(t => {
      const a = (t[3] - t[0]) * (y - t[1]) - (t[4] - t[1]) * (x - t[0]),
        b = (t[6] - t[3]) * (y - t[4]) - (t[7] - t[4]) * (x - t[3]),
        c = (t[0] - t[6]) * (y - t[7]) - (t[1] - t[7]) * (x - t[6]);
      return (a >= 0 && b >= 0 && c >= 0) || (a <= 0 && b <= 0 && c <= 0);
    });
  const rue = (x, y) =>
    enrobe(x, y) !== null ||
    W.en(x, y).some(t => {
      const a = (t[3] - t[0]) * (y - t[1]) - (t[4] - t[1]) * (x - t[0]),
        b = (t[6] - t[3]) * (y - t[4]) - (t[7] - t[4]) * (x - t[3]),
        c = (t[0] - t[6]) * (y - t[7]) - (t[1] - t[7]) * (x - t[6]);
      return (a >= 0 && b >= 0 && c >= 0) || (a <= 0 && b <= 0 && c <= 0);
    });
  const dedans = (x, y, z) => {
    const h = enrobe(x, y, z);
    if (h === null) return null;
    for (const [a, b] of [[MARGE, 0], [-MARGE, 0], [0, MARGE], [0, -MARGE]]) if (enrobe(x + a, y + b, z) === null) return null;
    return h;
  };
  // relief affiché
  const Hh = d.tab(M.ter.h),
    zsol = (x, y) => {
      const u = Math.max(0, Math.min(399.999, x / 5)),
        v = Math.max(0, Math.min(399.999, y / 5)),
        i = u | 0,
        j = v | 0,
        f = u - i,
        g = v - j,
        z = (a, b) => M.ter.z0 + Hh[b * 401 + a] * M.ter.dz;
      return (z(i, j) * (1 - f) + z(i + 1, j) * f) * (1 - g) + (z(i, j + 1) * (1 - f) + z(i + 1, j + 1) * f) * g;
    };
  const pts = []; // { quoi, genre, x, y, w (m représentés), coupe, r }
  const touche = (quoi, genre, x, y, z, w) => {
    if (x < 0 || y < 0 || x >= 2000 || y >= 2000) return;
    const r = route(x, y, z);
    // une allée de parking est dessinée avec le parking : là, seul compte ce qui est dans son axe
    const h = dedans(x, y, z);
    if (h === null && !((quoi === 'clôture' || quoi === 'portail') && r && r.t > 0 && r.t < 1 && r.e < Math.min(1, R[r.i].l * 0.25) && auParking(x, y))) return;
    const q = h === null ? r : route(x, y, h); // la rue du même niveau : la culée d'un pont ne barre pas la route qui passe dessus, ni un joint d'enrobé entre deux niveaux
    pts.push({ quoi, genre, x, y, w, coupe: !!q && (h === null || Math.abs(q.z - h) < 0.7) && q.e < Math.min(1, R[q.i].l * 0.25) && !impasse(q.i, x, y), r: q });
  };
  // 1. clôtures
  const D = M.decor || {},
    st = { km: km / 1000, kmc: kmc / 1000, clot: {}, clot_m: {}, parking_m: 0, parking_plein_m: 0, bitume_m: 0, bitume_brut_m: 0 },
    surBitume = [], // [x, y, genre, mètres] : clôtures entre deux surfaces goudronnées qui ne sont pas la rue ; à regarder sur l'orthophoto, une vraie clôture entre deux cours en fait partie
    surParking = [], // de même, en plein parking, haies exceptées
    clots = [];
  if (D.clot) {
    const essai = process.env.CLOT && JSON.parse(readFileSync(join(process.env.CLOT, cle + '_clot.json'))),
      p = essai ? essai.p.map(v => (v + 20) * 30) : d.tab(D.clot.p),
      g = essai ? essai.g.flatMap(v => [v, 0, 0, 0]) : d.tab(D.clot.g),
      N = d.tab(M.sol.d),
      nat = (x, y) => (x < 0 || y < 0 || x >= 2000 || y >= 2000 ? 0 : N[Math.floor((2000 - y) / 2) * 1000 + Math.floor(x / 2)]);
    for (let i = 0; i < p.length; i += 4) {
      const [x0, y0, x1, y1] = [p[i], p[i + 1], p[i + 2], p[i + 3]].map(v => v / 30 - 20),
        L = Math.hypot(x1 - x0, y1 - y0),
        G = GENRES[g[i]],
        m = Math.max(1, Math.ceil(L / 0.25)),
        avantCe = st.bitume_m,
        avantPk = st.parking_plein_m;
      clots.push([x0, y0, x1, y1, G]);
      st.clot[G] = (st.clot[G] || 0) + 1;
      st.clot_m[G] = (st.clot_m[G] || 0) + L;
      for (let k = 0; k < m; k++) {
        const t = (k + 0.5) / m,
          x = x0 + (x1 - x0) * t,
          y = y0 + (y1 - y0) * t,
          nx = -(y1 - y0) / (L || 1),
          ny = (x1 - x0) / (L || 1);
        touche('clôture', G, x, y, zsol(x, y), L / m);
        // en plein parking : goudron de parking à 2,2 m des deux côtés ; à part, ce qui n'est pas une haie
        if (auParking(x + nx * 2.2, y + ny * 2.2) && auParking(x - nx * 2.2, y - ny * 2.2)) {
          st.parking_m += L / m;
          if (g[i] !== 3 && g[i] !== 6) st.parking_plein_m += L / m;
        }
        if (nat(x + nx * 2.2, y + ny * 2.2) === 10 && nat(x - nx * 2.2, y - ny * 2.2) === 10) {
          st.bitume_brut_m += L / m;
          if (!rue(x + nx * 2.2, y + ny * 2.2) && !rue(x - nx * 2.2, y - ny * 2.2)) st.bitume_m += L / m;
        }
      }
      if (st.parking_plein_m - avantPk > 1) surParking.push([Math.round(X0 + (x0 + x1) / 2), Math.round(Y0 + (y0 + y1) / 2), G, +(st.parking_plein_m - avantPk).toFixed(1)]);
      if (st.bitume_m - avantCe > 1) surBitume.push([Math.round(X0 + (x0 + x1) / 2), Math.round(Y0 + (y0 + y1) / 2), G, +(st.bitume_m - avantCe).toFixed(1)]);
    }
  }
  for (const [g, demi] of [['portail', 1.6], ['piliers', 1.6], ['portillon', 0.6]]) // prettier-ignore
    if (D.o && D.o[g]) {
      const o = d.tab(D.o[g]);
      st[g] = o.length / 5;
      for (let i = 0; i < o.length; i += 5)
        for (let t = -demi; t <= demi + 0.01; t += demi / 4) touche('portail', g, o[i] - Math.sin(o[i + 3]) * t, o[i + 1] + Math.cos(o[i + 3]) * t, zsol(o[i], o[i + 1]), 0.4);
    }
  // 2. maillages : ce qui monte de plus de 25 cm au-dessus de l'enrobé, et commence à moins de 1,9 m
  const faces = { murs: new Cases(3), ouvrage: new Cases(3) };
  for (const [nom, quoi] of [['murs', 'bâtiment'], ['lointain', 'maison simplifiée du lointain'], ['ouvrage', 'ouvrage'], ['trottoir', 'talus ou trottoir'], ['bordure', 'muret de bord']])
    for (const P of T[nom] || [])
      for (let k = 0; k < P.length; k += 9) {
        const t = P.subarray(k, k + 9),
          bas = Math.min(t[2], t[5], t[8]),
          haut = Math.max(t[2], t[5], t[8]);
        if (nom === 'trottoir' && haut - bas < 0.3) continue;
        if (faces[nom]) faces[nom].met(Math.min(t[0], t[3], t[6]) - 1, Math.min(t[1], t[4], t[7]) - 1, Math.max(t[0], t[3], t[6]) + 1, Math.max(t[1], t[4], t[7]) + 1, t);
        for (let a = 0; a < 3; a++) {
          const b = (a + 1) % 3,
            L = Math.hypot(t[b * 3] - t[a * 3], t[b * 3 + 1] - t[a * 3 + 1]);
          if (L < 0.05) continue;
          const m = Math.min(200, Math.max(1, Math.ceil(L / 0.5)));
          for (let q = 0; q < m; q++) {
            const u = (q + 0.5) / m,
              x = t[a * 3] + (t[b * 3] - t[a * 3]) * u,
              y = t[a * 3 + 1] + (t[b * 3 + 1] - t[a * 3 + 1]) * u,
              z = t[a * 3 + 2] + (t[b * 3 + 2] - t[a * 3 + 2]) * u;
            if (!A.en(x, y).length) continue;
            const h = enrobe(x, y, z);
            if (h === null) continue;
            if (nom === 'murs' || nom === 'lointain' ? haut < h + 0.3 || bas > h + 1.9 : z < h + 0.25 || z > h + 1.9) continue;
            touche(quoi, nom, x, y, h, L / m);
          }
        }
      }
  // 3. cases d'obstacle (1 m) : ce qui arrête vraiment la voiture
  const vv = D.voitures ? d.tab(D.voitures) : [],
    V = new Cases(4),
    K = new Cases(3);
  for (let i = 0; i < vv.length; i += 5) V.met(vv[i] - 2.8, vv[i + 1] - 2.8, vv[i] + 2.8, vv[i + 1] + 2.8, 1);
  for (const c of clots) K.met(Math.min(c[0], c[2]) - 1.2, Math.min(c[1], c[3]) - 1.2, Math.max(c[0], c[2]) + 1.2, Math.max(c[1], c[3]) + 1.2, c);
  const dseg = (x, y, [x0, y0, x1, y1]) => {
    const dx = x1 - x0,
      dy = y1 - y0,
      t = Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy || 1e-9)));
    return Math.hypot(x - x0 - t * dx, y - y0 - t * dy);
  };
  if (M.occ) {
    const O = d.tab(M.occ.d);
    for (let r = 0; r < 2000; r++)
      for (let c8 = 0; c8 < 250; c8++) {
        const o = O[r * 250 + c8];
        if (!o) continue;
        for (let b = 0; b < 8; b++) {
          if (!((o >> (7 - b)) & 1)) continue;
          const x = c8 * 8 + b + 0.5,
            y = 2000 - r - 0.5;
          if (!A.en(x, y).length) continue;
          const h = dedans(x, y);
          if (h === null) continue;
          const q = route(x, y);
          if (!q || q.niv !== 0) continue;
          let g = K.en(x, y).filter(s => dseg(x, y, s) < 1.1)[0];
          const quoi = V.en(x, y).length ? 'voiture garée' : g ? 'clôture ' + g[4] : faces.murs.en(x, y).length ? 'bâtiment' : faces.ouvrage.en(x, y).length ? 'ouvrage' : 'autre (arbre, poteau, voisin)';
          touche('case', quoi, x, y, h, 1);
        }
      }
  }
  // regroupe les points d'une même sorte à moins de 3 m
  const touches = [];
  for (const q of new Set(pts.map(p => p.quoi + '|' + p.genre))) {
    const P = pts.filter(p => p.quoi + '|' + p.genre === q),
      G = new Cases(3);
    P.forEach((p, i) => G.met(p.x - 3, p.y - 3, p.x + 3, p.y + 3, i));
    const vu = new Uint8Array(P.length);
    for (let i = 0; i < P.length; i++) {
      if (vu[i]) continue;
      const pile = [i],
        l = [];
      vu[i] = 1;
      while (pile.length) {
        const a = pile.pop();
        l.push(P[a]);
        for (const j of G.en(P[a].x, P[a].y)) if (!vu[j] && Math.hypot(P[j].x - P[a].x, P[j].y - P[a].y) < 3) (vu[j] = 1), pile.push(j);
      }
      const c = l.find(p => p.coupe) || l[l.length >> 1],
        r = c.r && R[c.r.i],
        cel = new Set(l.map(p => Math.round(p.x * 2) + '_' + Math.round(p.y * 2)));
      touches.push({ quoi: c.quoi, genre: c.genre, x: +(X0 + c.x).toFixed(1), y: +(Y0 + c.y).toFixed(1), long: +(c.quoi === 'clôture' || c.quoi === 'portail' || c.quoi === 'case' ? l.reduce((s, p) => s + p.w, 0) : cel.size / 2).toFixed(1), coupe: l.some(p => p.coupe), ...(c.quoi !== 'case' && { marge: +Math.min(...l.map(p => (p.r ? p.r.e - R[p.r.i].l / 2 : 9))).toFixed(2) }), route: r ? { nom: r.nom, num: r.num, n: r.n, l: r.l, niv: r.niv, imp: r.imp, cap: capde(r, c.x, c.y) } : null });
    }
  }
  return { bloc: cle, stats: st, surBitume, surParking, touches };
}
function capde(r, x, y) {
  let b = [1e9, 0];
  for (let k = 0; k + 5 < r.p.length; k += 3) {
    const e = Math.hypot((r.p[k] + r.p[k + 3]) / 2 - x, (r.p[k + 1] + r.p[k + 4]) / 2 - y);
    if (e < b[0]) b = [e, Math.atan2(r.p[k + 4] - r.p[k + 1], r.p[k + 3] - r.p[k])];
  }
  return +b[1].toFixed(2);
}

for (const cle of choix) {
  const t = Date.now();
  try {
    const r = await mesure(cle);
    writeFileSync(join(sortie, cle + '.json'), JSON.stringify(r));
    const c = {};
    for (const q of r.touches) (c[q.quoi + (q.coupe ? ' COUPE' : '')] ??= 0), c[q.quoi + (q.coupe ? ' COUPE' : '')]++;
    console.log(cle, ((Date.now() - t) / 1000).toFixed(1) + ' s', JSON.stringify(c));
  } catch (e) {
    console.log(cle, 'ECHEC', e.stack);
  }
}
