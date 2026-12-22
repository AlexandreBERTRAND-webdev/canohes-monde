// Domaine Conduite automatique : les autres. Voitures, bus et camions qui roulent sur les vraies routes autour du joueur, piétons, trains.
// J.trafic = { vehicules, devant(fil, s, portee), cede() (mètres avant l'arrêt pour laisser passer, ou Infinity),
//              feu(x, y, cap, t) → 'vert'|'orange'|'rouge', ecarte(x, y, r), touche(x, y, cap), proche(x, y, r) }
import { construitFil, lit, projetteFil, capMoyen, DS } from './fil.js';
import { creeAffichage } from './trafic_affichage.js';
import { creePietons } from './pietons.js';
import { creeTrains } from './trains.js';
import { creePriorites } from './priorites.js';

const GENRES = [
  // modèle, part du trafic, longueur, largeur, vitesse max relative, accélération
  { id: 'citadine', part: 46, long: 4.05, larg: 1.75, v: 1, acc: 2.2 },
  { id: 'berline', part: 26, long: 4.58, larg: 1.8, v: 1, acc: 2.4 },
  { id: 'camionnette', part: 14, long: 5.3, larg: 1.98, v: 0.95, acc: 1.7 },
  { id: 'bus', part: 5, long: 11.8, larg: 2.5, v: 0.85, acc: 1.1, large: true },
  { id: 'camion', part: 7, long: 8.4, larg: 2.5, v: 0.85, acc: 1.0, large: true },
  { id: 'moto', part: 5, long: 2.15, larg: 0.8, v: 1.05, acc: 3 },
];
const TEINTES = [0xf2f2f0, 0xd9dcdf, 0x9aa0a6, 0x3b3f45, 0x1d1f23, 0xb3202a, 0x1f4e8c, 0x3a7ca5, 0x6b7f4e, 0xe0b23c, 0xc9b79c, 0x7a2f2f];
const borne = (v, a, b) => (v < a ? a : v > b ? b : v),
  tour = a => Math.atan2(Math.sin(a), Math.cos(a));

export function init(J) {
  const q = J.qualite,
    V = [],
    T = (J.trafic = { vehicules: V, actif: true, ...feux() }),
    r0 = {},
    hasard = Math.random;
  const nombre = () =>
    J.options.trafic === false ? 0 : Math.round([8, 14, 26, 40][q.niveau] * (q.tactile ? 0.8 : 1) * (J.auto.actif && J.auto.rapide ? 0.6 : 1));
  const portee = q.tactile ? 330 : 470;
  let affichage = null,
    pietons = null,
    trains = null,
    R = null,
    N = null,
    prochain = 0,
    suivant = 1,
    premier = true;
  J.reseau.charge?.then(() => {
    if (!J.reseau.pret) return;
    N = J.reseau;
    R = N.R;
    affichage = creeAffichage(J, GENRES, 48);
    pietons = creePietons(J, hasard);
    trains = creeTrains(J, R);
    T.pietons = pietons;
    T.trains = trains;
  });

  // ── itinéraire au hasard : tout droit de préférence, jamais d'impasse, de piste ni de demi-tour ──
  const praticable = (e, large) => R.nat[e] !== 5 && !(R.drap[e] & 20) && R.imp[e] <= 5 && (R.sens[e] !== 1 || R.larg[e] >= (large ? 56 : 47));
  function errance(a, long, large) {
    const arcs = [a];
    let l = R.L[a >> 1];
    while (l < long && arcs.length < 80) {
      const n = N.dernier(a);
      let best = -1,
        note = -1e9;
      for (let k = R.S0[n]; k < R.S0[n + 1]; k++) {
        const b = R.S[k],
          e = b >> 1;
        if (!R.ouvert[b] || b === (a ^ 1) || !praticable(e, large) || R.degre[N.dernier(b)] === 1) continue;
        const t = N.tourne(a, b);
        if (t > 20) continue;
        const dans = R.nat[a >> 1] === 4 && R.nat[e] !== 4,
          w = -t * 0.12 - R.imp[e] * 0.35 + (R.num[e] && R.num[e] === R.num[a >> 1] ? 0.8 : 0) + (dans ? 0.2 : 0) + hasard() * 1.8;
        if (w > note) {
          note = w;
          best = b;
        }
      }
      if (best < 0) break;
      arcs.push(best);
      a = best;
      l += R.L[a >> 1];
    }
    return l > 60 ? arcs : null;
  }
  const debut = a => (a & 1 ? R.L[a >> 1] : 0),
    fin = a => (a & 1 ? 0 : R.L[a >> 1]);

  // ── apparition hors de vue ──
  function visible(x, y) {
    const S = J.joueur,
      d = Math.hypot(x - S.x, y - S.y);
    if (d > (q.tactile ? 260 : 330)) return false;
    const c = J.auto.regard ? J.auto.regard.cap : S.cap,
      a = Math.abs(tour(Math.atan2(y - S.y, x - S.x) - c));
    return d < 60 || a < 1.0;
  }
  function nait() {
    const S = J.joueur,
      g = R.grille,
      av = S.v * (J.auto.rapide ? 2.5 : 1),
      cx = S.x + Math.cos(S.cap) * av,
      cy = S.y + Math.sin(S.cap) * av;
    for (let essai = 0; essai < 14; essai++) {
      const an = hasard() * 6.283,
        d = (premier ? 30 : 70) + Math.sqrt(hasard()) * (portee - 80),
        x = cx + Math.cos(an) * d,
        y = cy + Math.sin(an) * d,
        i = Math.floor((x - g.x0) / g.CASE),
        j = Math.floor((y - g.y0) / g.CASE);
      if (i < 0 || j < 0 || i >= g.nc || j >= g.nl) continue;
      const k = j * g.nc + i,
        n = g.G0[k + 1] - g.G0[k];
      if (!n) continue;
      let e = -1,
        note = -1;
      for (let u = 0; u < 5; u++) {
        const f = g.G[g.G0[k] + Math.floor(hasard() * n)];
        if (!praticable(f) || R.nat[f] === 4 || R.L[f] < 12) continue;
        const w = [0, 6, 5, 4, 2.2, 0.6][R.imp[f]] * (0.4 + hasard()) * Math.min(1, R.L[f] / 60);
        if (w > note) {
          note = w;
          e = f;
        }
      }
      if (e < 0) continue;
      const genre = tire(R.larg[e] >= 56 && R.imp[e] <= 4),
        sens = R.sens[e] === 1 ? (hasard() < 0.5 ? 0 : 1) : R.sens[e] === 2 ? 0 : 1,
        a = 2 * e + sens,
        arcs = errance(a, 650, genre.large);
      if (!arcs) continue;
      const F = construitFil(R, arcs, { s0: debut(a), s1: fin(arcs[arcs.length - 1]), gare: false });
      if (!F || F.longueur < 60) continue;
      const s = hasard() * Math.min(R.L[e], F.longueur - 50),
        p = lit(F, s, {});
      if (Math.hypot(p.x - S.x, p.y - S.y) < (premier ? 25 : 60) || (!premier && visible(p.x, p.y))) continue;
      const b = J.monde.blocEn(p.x, p.y);
      if (!b || !b.pret) continue;
      if (V.some(o => Math.hypot(o.x - p.x, o.y - p.y) < 14 + o.long / 2)) continue;
      const zn = R.Z[R.A[e]] + (R.Z[R.B[e]] - R.Z[R.A[e]]) * 0.5;
      V.push({
        n: suivant++,
        genre,
        couleur: genre.id === 'bus' ? 0xf0f0f0 : TEINTES[Math.floor(hasard() * TEINTES.length)],
        F,
        s,
        v: p.v * 0.8,
        a: 0,
        dep: 0,
        pente: 0,
        fuite: [0, 0],
        ecart: 0,
        long: genre.long,
        larg: genre.larg,
        x: p.x,
        y: p.y,
        z: J.monde.hauteurEn(p.x, p.y, R.niv[e] ? zn : undefined),
        cap: p.cap,
        tangage: 0,
        fige: 0,
        serre: 0,
        arretA: Infinity,
        passe: 0,
        age: 0,
        rythme: 0.88 + hasard() * 0.2,
      });
      return true;
    }
    return false;
  }
  function tire(large) {
    const L = GENRES.filter(g => large || !g.large);
    let t = hasard() * L.reduce((s, g) => s + g.part, 0);
    for (const g of L) if ((t -= g.part) <= 0) return g;
    return L[0];
  }

  // Prolonge le trajet d'un véhicule qui arrive au bout du sien
  function prolonge(o) {
    const F = o.F,
      d = F.arcs[F.arcs.length - 1],
      suite = errance(d, 600, o.genre.large);
    if (!suite || suite.length < 2) return false;
    const k = Math.max(0, F.rang[Math.min(F.n - 1, Math.floor(o.s / DS))] - 1),
      arcs = F.arcs.slice(k).concat(suite.slice(1)),
      G = construitFil(R, arcs, { s0: k ? debut(arcs[0]) : F.s0, s1: fin(arcs[arcs.length - 1]), gare: false });
    if (!G) return false;
    let best = { d: 1e9 };
    for (let s = 0; s < Math.min(G.longueur, 900); s += 60) {
      const r = projetteFil(G, o.x, o.y, s, 45);
      if (r.d < best.d) best = r;
    }
    if (best.d > 5) return false;
    o.F = G;
    o.s = best.s;
    o.dep = best.lateral;
    return true;
  }

  // ── qui est devant ? Sert au trafic et au pilote automatique du joueur ──
  function gene(F, s, moi, long, loin, x, y, cap) {
    let ecart = Infinity,
      v = 0,
      qui = null,
      serre = 0;
    const S = J.joueur,
      demi = (moi ? moi.larg : 1.8) / 2,
      voit = (o, ox, oy, oc, ov, ol, ow) => {
        const dx = ox - x,
          dy = oy - y,
          d = Math.hypot(dx, dy);
        if (d > loin + ol || dx * Math.cos(cap) + dy * Math.sin(cap) < -2) return;
        const r = projetteFil(F, ox, oy, s + loin / 2, loin / 2 + 6);
        if (r.s < s) return;
        const c = Math.cos(oc - F.cap[Math.min(F.n - 1, Math.max(0, Math.round(r.s / DS)))]),
          lim = c > 0.7 ? demi + ow / 2 + 0.25 : c < -0.7 ? 0.7 : (ol / 2) * Math.sqrt(1 - c * c) + demi + 0.2;
        // croisement serré : chacun se décale un peu à droite
        if (c < -0.7 && r.lateral > -0.3 && r.s - s < (ov + 8) * 2.5) serre = Math.max(serre, demi + ow / 2 + 0.35 - r.lateral);
        if (Math.abs(r.lateral) > lim) return;
        const e = r.s - s - long / 2 - (Math.abs(c) > 0.7 ? ol / 2 : 1.2),
          travers = ov * Math.sqrt(1 - c * c);
        if (travers > 1.5 && Math.abs(c) < 0.7 && (2 * lim) / travers + 0.5 < e / Math.max(3, moi ? moi.v : S.v)) return; // il sera passé avant nous
        if (e < ecart) {
          ecart = e;
          v = ov * Math.max(0, c);
          qui = o;
        }
      };
    for (const o of V) if (o !== moi) voit(o, o.x, o.y, o.cap, o.v, o.long, o.larg);
    if (moi && S.mode === 'voiture') voit(S, S.x, S.y, S.cap, S.v, 4.4, 1.8);
    if (pietons) for (const p of pietons.liste) if (p.dehors) voit(p, p.x, p.y, p.cap, 0, 0.8, 0.9);
    serre = borne(serre * 0.6, 0, 1);
    return qui || serre ? { ecart, v, vehicule: qui, serre } : null;
  }
  T.devant = (F, s, loin) => {
    const S = J.joueur;
    return gene(F, s, null, 4.4, Math.min(loin, 140), S.x, S.y, S.cap);
  };

  // Priorités aux croisements : distance où le joueur doit s'arrêter pour laisser passer, sinon Infinity
  const priorites = creePriorites(J, V);
  T.cede = () => priorites.joueur.arretA;
  T.ecarte = (x, y, r = 25) => {
    for (const o of V) if (Math.hypot(o.x - x, o.y - y) < r) o.range = 9;
  };
  T.proche = (x, y, r = 30) => V.filter(o => Math.hypot(o.x - x, o.y - y) < r);
  // Un véhicule touche-t-il un rectangle (long, larg) posé en x, y ?
  T.touche = (x, y, cap, long = 4.2, larg = 1.75) => {
    // Un axe sépare-t-il les deux rectangles ? On essaie les axes de chacun.
    const separe = (dx, dy, axe, l1, w1, l2, w2, co, so) =>
      Math.abs(dx * Math.cos(axe) + dy * Math.sin(axe)) > (l1 + l2 * co + w2 * so) / 2 ||
      Math.abs(-dx * Math.sin(axe) + dy * Math.cos(axe)) > (w1 + w2 * co + l2 * so) / 2;
    for (const o of V) {
      const dx = o.x - x,
        dy = o.y - y;
      if (Math.abs(dx) + Math.abs(dy) > 16 || (o.z !== undefined && Math.abs(o.z - J.joueur.z) > 3)) continue;
      const co = Math.abs(Math.cos(o.cap - cap)),
        so = Math.abs(Math.sin(o.cap - cap));
      if (separe(dx, dy, cap, long, larg, o.long, o.larg, co, so) || separe(dx, dy, o.cap, o.long, o.larg, long, larg, co, so)) continue;
      return o;
    }
    return null;
  };

  // ── un véhicule, à chaque image : il décide de son accélération, puis avance le long de son fil ──
  function accelere(o, dt, t) {
    const S = J.joueur,
      F = o.F,
      acc = o.genre.acc,
      vT = Math.max(1.5, Math.min(lit(F, o.s, r0).v, lit(F, o.s + o.v * 0.4, r0).v) * o.genre.v * o.rythme);
    const suit = (ecart, vd) => {
      const but = 2.2 + o.v * 1.3 + (o.v * (o.v - vd)) / (2 * Math.sqrt(acc * 2.5));
      return acc * (1 - (o.v / vT) ** 4 - (Math.max(1.8, but) / Math.max(0.3, ecart)) ** 2);
    };
    let a = o.v > vT ? Math.max(-3, (vT - o.v) * 1.5) : acc * (1 - (o.v / vT) ** 2);
    o.serre = 0;
    if (o.fige > 0) {
      o.fige -= dt;
      return a;
    }
    const g = gene(F, o.s, o, o.long, Math.max(16, o.v * 3.2 + 8), o.x, o.y, o.cap);
    if (g) o.serre = g.serre;
    if (g && g.vehicule) {
      a = Math.min(a, suit(g.ecart, g.v));
      o.bloque = o.v < 0.3 ? (o.bloque || 0) + dt : 0;
      if (o.bloque > 7 && g.vehicule !== S) {
        o.fige = 3;
        o.bloque = 0;
      }
    } else o.bloque = 0;
    if (o.arretA < 60) a = Math.min(a, suit(o.arretA, 0));
    const feu = feuDevant(o, t);
    return feu < 60 ? Math.min(a, suit(feu, 0)) : a;
  }
  function feuDevant(o, t) {
    for (const f of o.F.arrets) {
      const d = f.s - o.s;
      if (f.type !== 0 || d < 0) continue;
      if (d > 60) break;
      const cap = o.F.cap[Math.min(o.F.n - 1, Math.round(f.s / DS))];
      return T.feu(f.x, f.y, cap, t) !== 'vert' && d > (o.v * o.v) / 7 - 2 ? d : Infinity;
    }
    return Infinity;
  }
  // Décalage voulu par rapport à la voie : au bord pour laisser filer le joueur pressé (même sens, ou en face dans une rue étroite),
  // un peu à droite pour un croisement serré
  function decalage(o, arc) {
    const S = J.joueur,
      w = R.larg[arc >> 1] / 10;
    let range = o.range > 0;
    if (!range && J.auto.actif && J.auto.rapide) {
      const c = Math.cos(S.cap - o.cap),
        devant = (o.x - S.x) * Math.cos(S.cap) + (o.y - S.y) * Math.sin(S.cap);
      range = (c > 0.2 && devant > -12) || (c < -0.2 && w < 5.6 && devant > -4 && devant < 160);
    }
    return range ? -(w / 2 + 1.35 + (o.larg - 1.8) * 0.7 - borne(w / 4, 0.3, 4)) : -o.serre;
  }
  // Dernière sécurité : un véhicule dont la caisse mord sur la trajectoire du joueur s'en écarte de côté, franchement quand le joueur est en
  // accéléré, de quelques décimètres sinon. o.fuite est un déplacement (x, y) ajouté à sa place sur son propre fil.
  function esquive(o, dt, P) {
    const f = o.fuite,
      vite = J.auto.rapide || !!(P && P.ignore > 0), // pressé, ou décidé à sortir d'un embouteillage
      m = P && P.fil && !(Math.abs(o.z - J.joueur.z) > 4) ? empiete(o, P, vite) : null,
      but = m ? [-Math.sin(m.cap) * m.ecart, Math.cos(m.cap) * m.ecart] : [0, 0],
      pas = (vite ? 5 : 1.4) * dt;
    for (const k of [0, 1]) f[k] += borne(but[k] - f[k], -pas, pas);
  }
  // De combien (en mètres, signé) o doit se pousser pour laisser passer le joueur, ou null
  function empiete(o, P, vite) {
    const S = J.joueur,
      loin = vite ? Math.max(40, S.v * 2.5) : Math.max(12, S.v * 1.6),
      x = o.x - o.fuite[0],
      y = o.y - o.fuite[1];
    if (Math.hypot(x - S.x, y - S.y) > loin + o.long) return null;
    const r = projetteFil(P.fil, x, y, P.s + loin / 2 - 4, loin / 2 + 4),
      c = Math.cos(o.cap - r.cap),
      demi = (Math.abs(c) * o.larg + Math.sqrt(1 - c * c) * o.long) / 2,
      manque = 0.9 + demi + (vite ? 0.4 : 0.15) - Math.abs(r.lateral),
      flanc = Math.abs(r.s - P.s) < o.long / 2 + 2.7;
    // à vitesse normale, celui qui roule devant nous garde sa place ; celui qui se rabat à notre hauteur s'écarte et nous laisse filer
    if (manque <= 0 || r.d > demi + 3 || !(vite || flanc || c < 0.7)) return null;
    if (flanc && c > 0) o.arretA = 0;
    const cote = Math.abs(r.lateral) > 0.4 ? Math.sign(r.lateral) : c > 0 ? -1 : 1;
    return { cap: r.cap, ecart: cote * Math.min(manque, vite ? 4 : flanc ? 1.6 : 0.6) };
  }
  function avance(o, dt, t) {
    const F = o.F;
    let a = accelere(o, dt, t);
    if (o.range > 0) o.range -= dt;
    const bord = decalage(o, lit(F, o.s, r0).arc);
    if (bord < -1) a = Math.min(a, (6 - o.v) * 1.2);
    o.a += borne(a - o.a, -14 * dt, 5 * dt);
    o.v = Math.max(0, o.v + o.a * dt);
    if (!o.v && o.a < 0) o.a = 0;
    const ds = o.v * dt,
      cote = bord < -1 ? Math.max(ds, 6 * dt) : ds, // le joueur pressé arrive : on se range vite, même presque à l'arrêt
      l = Math.max(5, o.v * 0.9);
    o.s += ds;
    o.pente = borne(o.pente + ((-2 / l) * o.pente - (o.dep - bord) / (l * l)) * cote, -0.45, 0.45);
    o.dep += o.pente * cote;
    if (o.choc) {
      o.choc *= Math.exp(-dt * 4);
      o.dep += o.choc * dt;
      if (Math.abs(o.choc) < 0.05) o.choc = 0;
    }
    lit(F, o.s, r0);
    o.x = r0.x - Math.sin(r0.cap) * o.dep + o.fuite[0];
    o.y = r0.y + Math.cos(r0.cap) * o.dep + o.fuite[1];
    o.cap = capMoyen(F, o.s - o.long * 0.3, o.s + o.long * 0.3) + Math.atan(o.pente);
    o.virage = lit(F, o.s + Math.max(3, o.v * 0.5), r0).k; // courbure à venir : roues braquées et clignotant
    o.age += dt;
    const pres = Math.hypot(o.x - J.joueur.x, o.y - J.joueur.y) < 160;
    if (++o.passe % (pres ? 1 : 4) === 0 || o.z === undefined) pose(o, dt);
  }
  // Hauteur et assiette : la route sous le milieu, l'avant et l'arrière
  function pose(o, dt) {
    const h = o.long * 0.35,
      dx = Math.cos(o.cap) * h,
      dy = Math.sin(o.cap) * h,
      z = J.monde.hauteurEn(o.x, o.y, o.z),
      av = J.monde.hauteurEn(o.x + dx, o.y + dy, z),
      ar = J.monde.hauteurEn(o.x - dx, o.y - dy, z);
    o.z = o.z === undefined ? z : o.z + (z - o.z) * Math.min(1, dt * 14);
    o.tangage += (borne(Math.atan2(av - ar, 2 * h), -0.3, 0.3) - o.tangage) * Math.min(1, dt * 8);
  }
  function choc() {
    const S = J.joueur;
    if (S.mode !== 'voiture') return;
    const o = T.touche(S.x, S.y, S.cap);
    if (!o) return;
    const lat = -(S.x - o.x) * -Math.sin(o.cap) - (S.y - o.y) * Math.cos(o.cap),
      f = Math.min(6, Math.abs(S.v - o.v * Math.cos(S.cap - o.cap)));
    o.choc = (lat >= 0 ? 1 : -1) * (1 + f * 0.5);
    o.v *= 0.6;
    o.range = Math.max(o.range || 0, 3);
    if (f > 1.5 && !(o.dernierChoc > performance.now())) {
      o.dernierChoc = performance.now() + 1500;
      J.bus.emet('choc', { force: Math.min(1, f / 10), vehicule: o.genre.id });
    }
  }

  T.maj = (dt, t) => {
    if (!R || !T.actif) return;
    const S = J.joueur,
      but = nombre(),
      P = J.auto.actif && J.auto.voiture && S.mode === 'voiture' ? J.auto.voiture.P : null;
    priorites.maj(dt, t, P && P.fil, P && P.s);
    for (let i = V.length - 1; i >= 0; i--) {
      const o = V[i],
        d = Math.hypot(o.x - S.x, o.y - S.y),
        devant = (o.x - S.x) * Math.cos(S.cap) + (o.y - S.y) * Math.sin(S.cap);
      if (d > portee + 60 + S.v * 2.6 || (devant < 0 && d > 170 && !visible(o.x, o.y)) || (V.length > but && !visible(o.x, o.y) && d > 80)) {
        V.splice(i, 1);
        continue;
      }
      const b = J.monde.blocEn(o.x, o.y);
      if (!b || !b.pret) {
        V.splice(i, 1);
        continue;
      }
      if (o.F.longueur - o.s < 45 && !prolonge(o)) {
        if (!visible(o.x, o.y) || o.F.longueur - o.s < 3) {
          V.splice(i, 1);
          continue;
        }
      }
      if (P || o.fuite[0] || o.fuite[1]) esquive(o, dt, P);
      avance(o, dt, t);
    }
    if (t > prochain && V.length < but) {
      prochain = t + (S.v > 40 ? 60 : 120);
      if (premier) {
        for (let k = 0; k < but && V.length < but; k++) nait();
        premier = false;
      } else nait();
    }
    choc();
    if (pietons) pietons.maj(dt, t);
    if (trains) trains.maj(dt, t);
    if (affichage) affichage.maj(V, dt);
  };
  J.bus.ecoute('teleport', () => {
    V.length = 0;
    premier = true;
    if (pietons) pietons.vide();
  });
}

// ── feux tricolores : un cycle commun par carrefour, calculé et non stocké, pour que l'affichage et les conducteurs voient la même chose ──
function feux() {
  const axes = new Map(),
    VERT = 11,
    ORANGE = 2.5,
    ROUGE = 1.5,
    CYCLE = 2 * (VERT + ORANGE + ROUGE);
  return {
    feu(x, y, cap, t = performance.now()) {
      const i = Math.floor(x / 45),
        j = Math.floor(y / 45);
      let k = null;
      for (let a = -1; a <= 1 && !k; a++)
        for (let b = -1; b <= 1; b++) {
          const c = axes.get((i + a) * 1e6 + j + b);
          if (c && Math.hypot(c.x - x, c.y - y) < 45) {
            k = c;
            break;
          }
        }
      if (!k) {
        k = { x, y, cap };
        axes.set(i * 1e6 + j, k);
      }
      const dec = Math.abs(Math.sin(k.x * 0.013 + k.y * 0.017)) * CYCLE,
        u = (t / 1000 + dec) % CYCLE,
        moitie = Math.abs(Math.cos(cap - k.cap)) > 0.7 ? u : (u + CYCLE / 2) % CYCLE;
      return moitie < VERT ? 'vert' : moitie < VERT + ORANGE ? 'orange' : 'rouge';
    },
  };
}
export const maj = (J, dt, t) => J.trafic?.maj?.(dt, t + (J.decalage || 0));
