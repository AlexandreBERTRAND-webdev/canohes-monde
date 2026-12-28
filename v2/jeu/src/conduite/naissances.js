// Naissance des véhicules du trafic : quel modèle, sur quelle route, vers où. La moitié naît sur la route du joueur (devant lui, dans les
// deux sens), le reste autour. Rien n'apparaît dans l'image : trop loin pour se voir, hors du cadre, ou derrière des maisons.
import { construitFil, lit, projetteFil, DS } from './fil.js';
import { ecartCap } from './reseau.js';

export const GENRES = [
  // modèle, part du trafic (en ville, à la campagne), longueur, largeur, vitesse relative, accélération
  { id: 'citadine', part: [48, 44], long: 4.05, larg: 1.75, v: 1, acc: 2.2, tailles: [[1, 1, 1], [0.93, 0.97, 0.96], [1.05, 1.07, 1.03]] },
  { id: 'berline', part: [28, 26], long: 4.58, larg: 1.8, v: 1, acc: 2.4, tailles: [[1, 1, 1], [1.03, 1.08, 1.04], [0.96, 0.98, 0.98]] },
  { id: 'camionnette', part: [14, 14], long: 5.3, larg: 1.98, v: 0.95, acc: 1.7, tailles: [[1, 1, 1], [1.08, 1.08, 1.02], [0.9, 0.92, 0.95]] },
  { id: 'bus', part: [6, 2], long: 11.8, larg: 2.5, v: 0.85, acc: 1.1, large: true },
  { id: 'camion', part: [4, 9], long: 8.4, larg: 2.5, v: 0.85, acc: 1.0, large: true },
  { id: 'moto', part: [6, 4], long: 2.15, larg: 0.8, v: 1.05, acc: 3 },
  { id: 'police', part: [1.4, 1], long: 4.42, larg: 1.8, v: 1, acc: 2.6, peint: true },
  { id: 'pompiers', part: [0.7, 0.5], long: 7.6, larg: 2.45, v: 0.9, acc: 1.3, large: true, peint: true },
  { id: 'tracteur', part: [0, 3], long: 4.3, larg: 2.0, v: 0.45, acc: 0.9, peint: true, champs: true },
]; // prettier-ignore
// couleurs des voitures en France : beaucoup de blanc, de gris et de noir, quelques rouges et bleus
const TEINTES = [0xf2f2f0, 0xeeefee, 0xd9dcdf, 0xb9bec3, 0x9aa0a6, 0x6d737a, 0x3b3f45, 0x24272c, 0x1d1f23, 0xb3202a, 0x8c1c22, 0x1f4e8c, 0x274b63, 0x3a7ca5, 0x5e7a4e, 0xd8772e, 0xc9b79c]; // prettier-ignore

export function creeNaissances(J, V, vue, hasard = Math.random) {
  const S = J.joueur,
    N = J.reseau,
    R = N.R,
    portee = vue.loin + (J.qualite.tactile ? 130 : 180);
  let numero = 1,
    chemin = [], // arcs que le joueur va sans doute suivre, avec leur distance
    prochainChemin = 0,
    ambiance = { nombre: 1, ville: 1 };

  // ── itinéraire au hasard : tout droit de préférence, jamais d'impasse, de piste, de rue raide ni de demi-tour ──
  const praticable = (e, large) =>
    R.nat[e] !== 5 && !(R.drap[e] & 20) && R.imp[e] <= 5 && (R.sens[e] !== 1 || R.larg[e] >= (large ? 56 : 47));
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

  /** Trajectoire et changements de direction à annoncer au clignotant : [{ s, sens }] (1 à gauche, -1 à droite). */
  function trajet(arcs, s0, gauche) {
    const F = construitFil(R, arcs, { s0, s1: fin(arcs[arcs.length - 1]), gare: false, gauche });
    if (!F) return null;
    F.tournants = [];
    for (let i = 1; i < F.n; i++) {
      const k = F.rang[i];
      if (k === F.rang[i - 1]) continue;
      const a = arcs[k - 1],
        b = arcs[k],
        rond = R.nat[a >> 1] === 4,
        d = ecartCap(R.capF[a], R.capD[b]);
      if (rond && R.nat[b >> 1] !== 4) F.tournants.push({ s: i * DS, sens: -1 });
      else if (!rond && R.nat[b >> 1] !== 4 && R.degre[N.dernier(a)] > 2 && Math.abs(d) > 0.55) F.tournants.push({ s: i * DS, sens: Math.sign(d) });
    }
    return F;
  }

  // ── densité : quelques voitures en ville et sur les grands axes, presque personne en montagne (alex, 25/12/2026 : « trop de trafic ») ──
  const base = [5, 9, 13, 16][J.qualite.niveau];
  /** En ville les maisons cachent tout au bout de la rue : on rassemble les voitures autour du joueur, là où il les voit. */
  const rayon = () => (ambiance.ville && S.mode !== 'avion' ? portee * 0.6 : portee);
  function nombre() {
    if (J.options.trafic === false) return 0;
    if ((S.mode === 'avion' || S.mode === 'exploration') && S.hauteurSol > 700) return 0;
    return Math.round(base * ambiance.nombre * (J.options.trafic === 'beaucoup' ? 3 : 1) * (J.auto.actif && J.auto.rapide ? 0.75 : 1));
  }
  function regarde(t) {
    if (t < prochainChemin) return;
    prochainChemin = t + 1500;
    const P = J.auto.actif && S.mode === 'voiture' && J.auto.voiture?.P;
    chemin = [];
    let e = -1;
    if (P && P.fil) {
      const F = P.fil,
        k0 = F.rang[Math.min(F.n - 1, Math.floor(P.s / DS))];
      for (let k = k0, l = 0; k < F.arcs.length && l < portee + 200; k++) {
        chemin.push(F.arcs[k]);
        l += R.L[F.arcs[k] >> 1];
      }
      e = F.arcs[k0] >> 1;
    } else {
      const p = N.plusProche(S.x, S.y, { rayon: 60, cap: S.cap });
      if (p) {
        e = p.e;
        chemin = errance(2 * e + (p.sens < 0 ? 1 : 0), portee + 200, false) || [];
      }
    }
    if (e < 0) return;
    const ville = R.drap[e] & 1,
      i = R.imp[e];
    ambiance = { ville: ville ? 1 : 0, nombre: ville ? (i <= 3 ? 1.2 : 1) : R.nat[e] === 2 || i <= 2 ? 1.2 : i === 3 ? 0.8 : 0.5 };
  }

  // ── un endroit ──
  const POIDS = [0, 6, 5, 4, 2.2, 0.6]; // selon l'importance de la route
  function surLaRoute() {
    for (let u = 0; u < 4; u++) {
      const a = chemin[Math.floor(hasard() * chemin.length)],
        e = a >> 1;
      if (R.nat[e] === 4 || R.L[e] < 12 || !praticable(e)) continue;
      return R.ouvert[a ^ 1] && hasard() < 0.62 ? a ^ 1 : a; // plutôt en face : ceux-là viennent vers nous
    }
    return -1;
  }
  function autour(premier) {
    const g = R.grille,
      an = hasard() * 6.283,
      d = (premier ? 30 : 70) + Math.sqrt(hasard()) * (rayon() - 80),
      i = Math.floor((S.x + Math.cos(an) * d - g.x0) / g.CASE),
      j = Math.floor((S.y + Math.sin(an) * d - g.y0) / g.CASE);
    if (i < 0 || j < 0 || i >= g.nc || j >= g.nl) return -1;
    const k = j * g.nc + i,
      n = g.G0[k + 1] - g.G0[k];
    let e = -1,
      note = -1;
    for (let u = 0; u < 5 && n; u++) {
      const f = g.G[g.G0[k] + Math.floor(hasard() * n)];
      if (!praticable(f) || R.nat[f] === 4 || R.L[f] < 12) continue;
      const w = POIDS[R.imp[f]] * (0.4 + hasard()) * Math.min(1, R.L[f] / 60);
      if (w > note) {
        note = w;
        e = f;
      }
    }
    return e < 0 ? -1 : 2 * e + (R.sens[e] === 1 ? (hasard() < 0.5 ? 0 : 1) : R.sens[e] === 2 ? 0 : 1);
  }
  /** Le joueur file en accéléré : ni bus ni camion sur sa route, et la file de gauche reste libre. */
  const presse = () => J.auto.actif && J.auto.rapide;
  function tire(e) {
    const c = ambiance.ville ? 0 : 1,
      large = R.larg[e] >= 56 && R.imp[e] <= 4,
      champs = R.nat[e] === 0 && R.imp[e] >= 3 && !(R.drap[e] & 1),
      L = GENRES.filter(g => g.part[c] > 0 && ((large && !presse()) || !g.large) && (champs || !g.champs));
    let t = hasard() * L.reduce((s, g) => s + g.part[c], 0);
    for (const g of L) if ((t -= g.part[c]) <= 0) return g;
    return L[0];
  }
  /** Ni trop près, ni sous les yeux du joueur, ni dans un autre véhicule, sur un bloc prêt. */
  function libre(p, premier) {
    const d = Math.hypot(p.x - S.x, p.y - S.y),
      b = J.monde.blocEn(p.x, p.y);
    if (!b || !b.pret || d > portee + 40 || d < (premier ? 25 : 45)) return false;
    if (!premier && vue.visible(p.x, p.y, S.z)) return false;
    return !V.some(o => Math.hypot(o.x - p.x, o.y - p.y) < 14 + o.long / 2);
  }

  const pretEn = (x, y) => !!J.monde.blocEn(x, y)?.pret;
  /** Point de l'axe de l'arc a, à s mètres de son départ. */
  function surArc(a, s) {
    const e = a >> 1,
      pas = a & 1 ? -1 : 1,
      bout = a & 1 ? R.D[e] : R.D[e + 1] - 1;
    let i = a & 1 ? R.D[e + 1] - 1 : R.D[e];
    for (; i !== bout; i += pas) {
      const dx = R.PX[i + pas] - R.PX[i],
        dy = R.PY[i + pas] - R.PY[i],
        l = Math.hypot(dx, dy);
      if (l >= s) return { x: R.PX[i] + (dx * s) / (l || 1), y: R.PY[i] + (dy * s) / (l || 1) };
      s -= l;
    }
    return { x: R.PX[bout], y: R.PY[bout] };
  }
  function nait(premier) {
    for (let essai = 0; essai < 12; essai++) {
      const a = chemin.length && hasard() < 0.55 ? surLaRoute() : autour(premier);
      if (a < 0) continue;
      const e = a >> 1,
        m = { x: (R.X[R.A[e]] + R.X[R.B[e]]) / 2, y: (R.Y[R.A[e]] + R.Y[R.B[e]]) / 2 };
      if (R.L[e] < 90 && !libre(m, premier)) continue; // tronçon court : son milieu suffit pour l'écarter, sans calculer de trajectoire
      if (!pretEn(m.x, m.y) && !pretEn(R.X[R.A[e]], R.Y[R.A[e]]) && !pretEn(R.X[R.B[e]], R.Y[R.B[e]])) continue; // le paysage n'y est pas encore : rien ne naîtra, inutile de calculer
      const part = hasard();
      if (!libre(surArc(a, part * R.L[e]), premier)) continue; // l'endroit se vérifie sur l'axe de la route, avant la trajectoire : elle seule coûte cher
      const genre = tire(e),
        gauche = !genre.large && !genre.champs && !presse() && hasard() < 0.35, // sur l'autoroute, un sur trois double par la gauche
        arcs = errance(a, 650, genre.large),
        F = arcs && trajet(arcs, debut(a), gauche);
      if (!F || F.longueur < 60) {
        if (premier) continue;
        return false; // une trajectoire calculée par image, pas davantage
      }
      const s = part * Math.min(R.L[e], F.longueur - 50),
        p = lit(F, s, {});
      if (!libre(p, premier)) {
        if (premier) continue;
        return false;
      }
      const zn = R.Z[R.A[e]] + (R.Z[R.B[e]] - R.Z[R.A[e]]) * 0.5;
      V.push(vehicule(genre, F, s, p, gauche, J.monde.hauteurEn(p.x, p.y, R.niv[e] ? zn : undefined)));
      return true;
    }
    return false;
  }
  function vehicule(genre, F, s, p, gauche, z) {
    const taille = genre.tailles ? genre.tailles[Math.floor(hasard() * genre.tailles.length)] : [1, 1, 1];
    return {
      n: numero++,
      genre,
      couleur: genre.peint ? J.modeles?.couleurs?.[genre.id] ?? 0xf0f0f0 : genre.id === 'bus' ? 0xf0f0f0 : TEINTES[Math.floor(hasard() * TEINTES.length)],
      taille,
      long: genre.long * taille[0],
      larg: genre.larg * taille[2],
      F,
      s,
      v: p.v * 0.8,
      a: 0,
      dep: 0,
      pente: 0,
      fuite: [0, 0],
      ecart: 0,
      x: p.x,
      y: p.y,
      z,
      cap: p.cap,
      tangage: 0,
      fige: 0,
      serre: 0,
      arretA: Infinity,
      passe: 0,
      age: 0,
      gauche,
      rythme: gauche ? 1.02 + hasard() * 0.12 : 0.86 + hasard() * 0.18,
      cligno: 0,
    };
  }

  /** Prolonge le trajet d'un véhicule qui arrive au bout du sien. */
  function prolonge(o) {
    const F = o.F,
      d = F.arcs[F.arcs.length - 1],
      suite = errance(d, 600, o.genre.large);
    if (!suite || suite.length < 2) return false;
    const k = Math.max(0, F.rang[Math.min(F.n - 1, Math.floor(o.s / DS))] - 1),
      arcs = F.arcs.slice(k).concat(suite.slice(1)),
      G = trajet(arcs, k ? debut(arcs[0]) : F.s0, o.gauche);
    if (!G) return false;
    let best = { d: 1e9 };
    for (let s = 0; s < Math.min(G.longueur, 900); s += 60) {
      const r = projetteFil(G, o.x, o.y, s, 45);
      if (r.d < best.d) best = r;
    }
    if (best.d > 5) return false;
    o.F = G;
    if (o.gare) o.gare.s += best.s - o.s;
    o.s = best.s;
    o.dep = best.lateral;
    return true;
  }
  return { nait, prolonge, nombre, regarde, portee, rayon };
}
