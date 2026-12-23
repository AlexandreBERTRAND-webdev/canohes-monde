// Qui passe le premier ? Deux véhicules dont les trajectoires se croisent dans les prochaines secondes : l'un des deux attend avant la
// zone commune. Règles : celui qui est déjà engagé passe, puis celui qui n'a pas de cédez-le-passage, puis le premier arrivé.
// Le joueur passe avant les autres quand rien ne l'oblige à céder. Un blocage mutuel se dénoue seul au bout de 1,5 s.
import { DS } from './fil.js';

const PAS = 2; // un point du fil sur deux, soit 3 m
const HORIZON = 4; // secondes d'avance
const MAX = 90;

export function creePriorites(J, V) {
  const joueur = { n: 0, long: 4.4, larg: 1.8, joueur: true, arretA: Infinity },
    paires = new Map();
  let prochain = 0;

  // Points à venir d'un véhicule : le long de son fil, ou tout droit pour un joueur qui conduit lui-même
  function trace(o) {
    const T = (o.trace ||= { x: new Float64Array(MAX), y: new Float64Array(MAX), cap: new Float32Array(MAX), n: 0, cede: Infinity });
    const loin = Math.max(14, o.v * HORIZON + 6),
      nb = Math.min(MAX, Math.ceil(loin / (PAS * DS)) + 1);
    T.n = 0;
    T.cede = Infinity;
    for (let i = 0; i < nb; i++) {
      const d = i * PAS * DS;
      if (o.F) {
        const k = Math.round((o.s + d) / DS);
        if (k >= o.F.n) break;
        T.x[i] = o.F.x[k];
        T.y[i] = o.F.y[k];
        T.cap[i] = o.F.cap[k];
      } else {
        T.x[i] = o.x + Math.cos(o.cap) * d;
        T.y[i] = o.y + Math.sin(o.cap) * d;
        T.cap[i] = o.cap;
      }
      T.n++;
    }
    if (o.F)
      for (const c of o.F.cede)
        if (c.s > o.s - 6) {
          T.cede = c.s - o.s;
          break;
        }
    T.rayon = loin;
  }

  // Début de la zone commune : distance à parcourir par a et par b, ou null
  function croise(a, b) {
    const A = a.trace,
      B = b.trace,
      dx = b.x - a.x,
      dy = b.y - a.y,
      l = A.rayon + B.rayon;
    if (dx * dx + dy * dy > l * l || (a.z !== undefined && b.z !== undefined && Math.abs(a.z - b.z) > 6)) return null;
    const gabarit = (a.larg + b.larg) / 2,
      portee = gabarit + 0.9,
      large = portee ** 2,
      juste = (gabarit + 0.1) ** 2; // face à face : on se croise normalement à moins de trois mètres, seul un vrai recouvrement compte
    // chacun entre dans la zone commune à son propre moment : en face à face, le début de l'un est la fin de l'autre
    let ia = -1,
      jb = B.n,
      angle = 1;
    for (let i = 0; i < A.n; i++)
      for (let j = 0; j < B.n; j++) {
        if (ia >= 0 && j >= jb) break;
        const u = A.x[i] - B.x[j],
          v = A.y[i] - B.y[j],
          d2 = u * u + v * v;
        if (d2 >= large) {
          // l'autre avance de 4,5 m au plus d'un point au suivant : on saute ceux qui ne peuvent pas être assez près
          const saut = (Math.sqrt(d2) - portee) / 4.5;
          if (saut > 1) j += Math.floor(saut);
          continue;
        }
        const c = Math.cos(A.cap[i] - B.cap[j]);
        if (d2 >= juste && c < -0.85) continue;
        if (ia < 0) {
          ia = i;
          angle = c;
        }
        jb = j;
        break;
      }
    const demiPas = (PAS * DS) / 2; // la zone commune commence quelque part entre deux points
    return ia < 0 ? null : { da: Math.max(0, ia * PAS * DS - demiPas), db: Math.max(0, jb * PAS * DS - demiPas), angle };
  }

  // Temps pour parcourir d mètres en accélérant doucement jusqu'à 10 m/s
  const temps = (d, v) => {
    const vf = Math.max(v, Math.min(10, Math.sqrt(v * v + 3 * d)));
    return (2 * d) / Math.max(0.5, v + vf);
  };

  // Vrai si a passe avant b
  function aPasse(a, b, c) {
    const ea = c.da < a.long / 2 + 1,
      eb = c.db < b.long / 2 + 1;
    if (ea !== eb) return ea;
    if (a.joueur && J.auto.rapide) return true;
    const cedeA = a.trace.cede <= c.da + 2,
      cedeB = b.trace.cede <= c.db + 2;
    if (!ea && cedeA !== cedeB) {
      const lent = cedeA ? a : b,
        dl = cedeA ? c.da : c.db,
        autre = cedeA ? b : a,
        da = cedeA ? c.db : c.da,
        passeAvant = da / Math.max(0.3, autre.v) > temps(dl + 7, lent.v) + 1; // il a le temps de passer
      return cedeA ? passeAvant : !passeAvant;
    }
    if (a.joueur) return true;
    const ta = c.da / Math.max(1, a.v),
      tb = c.db / Math.max(1, b.v);
    return Math.abs(ta - tb) > 0.4 ? ta < tb : a.n < b.n;
  }

  function arbitre(a, b, t) {
    const c = croise(a, b),
      cle = a.n * 1e6 + b.n;
    if (!c) return;
    if (c.angle > 0.75 && (c.da < 4 || c.db < 4)) return; // l'un suit déjà l'autre : affaire de distance, pas de priorité
    let p = paires.get(cle);
    if (!p) paires.set(cle, (p = { a: null, t: 0, immobile: 0, tenu: 0 }));
    if (t - p.t > 600) p.a = null;
    if (t > p.tenu) p.a = aPasse(a, b, c);
    p.immobile = a.v < 0.3 && b.v < 0.3 ? p.immobile + (t - p.t) : 0;
    if (p.immobile > 1500) {
      p.a = !p.a;
      p.tenu = t + 4000;
      p.immobile = 0;
    }
    p.t = t;
    const perd = p.a ? b : a,
      d = p.a ? c.db : c.da;
    perd.arretA = Math.min(perd.arretA, d - perd.long / 2 - 0.8);
  }

  // Recalcule dix fois par seconde ; entre deux, la distance d'arrêt diminue avec l'avancée
  function maj(dt, t, fil, s) {
    const S = J.joueur,
      L = S.mode === 'voiture' ? [joueur, ...V] : V;
    Object.assign(joueur, { x: S.x, y: S.y, z: S.z, cap: S.cap, v: Math.max(0, S.v), F: fil || null, s: s || 0 });
    if (t < prochain) {
      for (const o of L) o.arretA -= o.v * dt;
      return;
    }
    prochain = t + 100;
    for (const o of L) {
      trace(o);
      o.arretA = Infinity;
    }
    for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) arbitre(L[i], L[j], t);
    if (paires.size > 400) for (const [k, p] of paires) if (t - p.t > 2000) paires.delete(k);
  }
  return { maj, joueur };
}
