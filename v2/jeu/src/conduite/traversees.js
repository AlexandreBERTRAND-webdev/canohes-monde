// Passages piétons : quelqu'un attend au bord, les voitures s'arrêtent, il traverse. Les emplacements sont ceux qui sont peints au sol
// (OpenStreetMap, signal de type 5 du réseau). Au plus une scène à la fois devant le joueur, et pas trop souvent.
import { DS } from './fil.js';

const CASE = 100,
  ENTRE = 22000; // temps minimal entre deux scènes devant le joueur, en ms

export function creeTraversees(J, R, V, hasard = Math.random) {
  const S = J.joueur,
    N = J.reseau,
    cases = new Map(),
    actives = [];
  let prochaine = 0;
  for (let i = 0; i < R.signaux.length; i += 3)
    if (R.signaux[i + 2] === 5) {
      const k = Math.floor(R.signaux[i] / CASE) * 1e5 + Math.floor(R.signaux[i + 1] / CASE);
      if (!cases.has(k)) cases.set(k, []);
      cases.get(k).push([R.signaux[i], R.signaux[i + 1]]);
    }
  /** Un passage libre entre d0 et d1 mètres du joueur, avec la rue qu'il coupe. */
  function trouve(d0, d1) {
    const ci = Math.floor(S.x / CASE),
      cj = Math.floor(S.y / CASE),
      n = Math.ceil(d1 / CASE),
      L = [];
    for (let i = ci - n; i <= ci + n; i++)
      for (let j = cj - n; j <= cj + n; j++)
        for (const p of cases.get(i * 1e5 + j) || []) {
          const d = Math.hypot(p[0] - S.x, p[1] - S.y);
          if (d > d0 && d < d1 && !actives.some(a => Math.hypot(a.x - p[0], a.y - p[1]) < 12)) L.push(p);
        }
    if (!L.length) return null;
    const [x, y] = L[Math.floor(hasard() * L.length)],
      p = N.plusProche(x, y, { rayon: 5, filtre: e => R.nat[e] < 2 && R.lim[e] <= 50 });
    return p && { x: p.x, y: p.y, cap: p.cap, w: R.larg[p.e] / 10, e: p.e, s: p.s };
  }
  /** Le piéton o se poste au bord du passage. */
  function poste(o, p) {
    const cote = hasard() < 0.5 ? 1 : -1,
      T = { x: p.x, y: p.y, cap: p.cap, e: p.e, s: p.s, nx: -Math.sin(p.cap) * cote, ny: Math.cos(p.cap) * cote, D: p.w / 2 + 0.8, l: 0, etat: 'attend', t: 0, veut: false };
    T.l = -T.D;
    o.trav = T;
    actives.push(T);
    suit(o);
  }
  function suit(o) {
    const T = o.trav;
    o.x = T.x + T.nx * T.l;
    o.y = T.y + T.ny * T.l;
    o.cap = Math.atan2(T.ny, T.nx);
    o.dehors = Math.abs(T.l) < T.D - 0.75;
  }
  /** Personne n'arrive trop vite pour s'arrêter. */
  const libre = T =>
    [S, ...V].every(v => {
      if (v === S && S.mode !== 'voiture') return true;
      const dx = T.x - v.x,
        dy = T.y - v.y,
        d = Math.hypot(dx, dy),
        vient = dx * Math.cos(v.cap) + dy * Math.sin(v.cap) > -2;
      return d > 45 + Math.abs(v.v) * 2.5 || !vient || Math.abs(v.v) < 0.8 || d > 12 + Math.abs(v.v) * 3.2;
    });
  function fini(T) {
    const i = actives.indexOf(T);
    if (i >= 0) actives.splice(i, 1);
  }
  return {
    actives,
    trouve,
    poste,
    fini,
    /** Avance un piéton posté. Renvoie sa vitesse de marche ; met o.trav à null quand il a fini. */
    maj(o, dt, t, presse) {
      const T = o.trav;
      T.t += dt;
      if (T.etat === 'attend') {
        // il se décide quand le joueur approche (c'est plus joli à voir), ou au bout d'un moment
        const d = Math.hypot(S.x - T.x, S.y - T.y);
        if (!T.veut && ((d < 70 && t > prochaine) || T.t > 14)) {
          T.veut = true;
          T.t = 0;
          if (d < 70) prochaine = t + ENTRE;
        }
        if (T.veut && T.t > 1 && libre(T)) T.etat = 'passe';
        else if (T.veut && T.t > 15) ((T.veut = false), (T.t = 0)); // trop de monde : il laisse passer et réessaiera
        suit(o);
        return 0;
      }
      const pas = o.v * (presse ? 2.4 : 1.15); // une voiture qui ne s'arrête pas : il finit en courant
      T.l += pas * dt;
      suit(o);
      if (T.l < T.D) return pas;
      fini(T);
      o.trav = null;
      return o.v;
    },
    /** Distance jusqu'à la ligne d'arrêt du prochain passage où quelqu'un veut traverser, sur le fil F à partir de s ; sinon Infinity. */
    arret(F, s, v, demi) {
      if (!actives.length) return Infinity;
      for (const p of F.passages) {
        const d = p.s - s - demi - 2.6;
        if (d < -1.5) continue;
        if (d > 90) break;
        const T = actives.find(a => a.veut && Math.hypot(a.x - p.x, a.y - p.y) < 5);
        if (!T || (T.etat === 'attend' && d < (v * v) / 6 - 1)) continue; // trop tard pour s'arrêter en douceur : le piéton attend
        const i = Math.min(F.n - 1, Math.round(p.s / DS)),
          devant = (F.x[i] - T.x) * T.nx + (F.y[i] - T.y) * T.ny; // position de notre file sur sa traversée
        if (T.l > devant + 1.9) continue; // il est déjà passé devant nous
        return Math.max(0.3, d);
      }
      return Infinity;
    },
  };
}
