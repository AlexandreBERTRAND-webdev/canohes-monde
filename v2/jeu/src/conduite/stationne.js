// Une voiture qui se gare le long de la rue, attend un moment, puis repart : clignotant à droite, on ralentit, on se range au bord ;
// clignotant à gauche, on laisse passer, on repart. Seulement dans une rue calme, à un endroit vide, près du joueur pour qu'il la voie.
import { lit, DS } from './fil.js';

const PRES = 130,
  ENSEMBLE = 2; // manoeuvres en même temps

export function creeStationnement(J, R, V, hasard = Math.random) {
  const S = J.joueur,
    q = {};
  const rue = e => R.nat[e] === 0 && R.drap[e] & 1 && R.lim[e] <= 50 && R.larg[e] >= 50 && R.imp[e] >= 3 && R.voies[e] <= 2;

  /** Place libre le long du fil de o, à l'abscisse s : ni mur, ni voiture garée, ni carrefour. */
  function place(o, s) {
    const F = o.F,
      i = Math.round(s / DS),
      m = Math.round(13 / DS);
    if (i - m < 0 || i + m >= F.n || F.rang[i - m] !== F.rang[i + m]) return null;
    const e = F.arcs[F.rang[i]] >> 1;
    if (!rue(e)) return null;
    const w = R.larg[e] / 10,
      bord = -(w / 2 + 1 - Math.min(w / 4, 4)); // roues droites sur le trottoir, comme on se gare dans un village : la voie reste libre
    for (let u = -4; u <= 5; u += 1.5) {
      lit(F, s + u, q);
      for (const l of [bord - 0.7, bord + 0.4])
        if (J.monde.obstacleEn(q.x - Math.sin(q.cap) * l, q.y + Math.cos(q.cap) * l, o.z)) return null;
    }
    lit(F, s, q);
    return V.some(v => v !== o && Math.hypot(v.x - q.x, v.y - q.y) < 11) ? null : bord;
  }
  function cherche(o) {
    if (o.genre.large || o.genre.id === 'moto' || o.genre.champs || o.age < 6 || o.v < 3 || J.auto.rapide) return;
    if (Math.hypot(o.x - S.x, o.y - S.y) > PRES || V.filter(v => v.gare).length >= ENSEMBLE) return;
    const s = o.s + Math.max(20, (o.v * o.v) / 3) + hasard() * 20,
      bord = place(o, s);
    if (bord !== null) o.gare = { s, bord, etat: 'va', t: 0 };
  }
  /** La voie derrière est-elle libre pour repartir ? */
  const degage = o =>
    [S, ...V].every(v => {
      if (v === o) return true;
      const dx = v.x - o.x,
        dy = v.y - o.y,
        derriere = -(dx * Math.cos(o.cap) + dy * Math.sin(o.cap));
      return Math.hypot(dx, dy) > 32 || derriere < -7 || Math.cos((v.cap || 0) - o.cap) < 0 || Math.abs(v.v || 0) < 0.3;
    });

  return {
    /** Décide, et renvoie { stop : mètres jusqu'à l'arrêt, bord : décalage voulu } ou null. */
    maj(o, dt) {
      const g = o.gare;
      if (!g) {
        if (o.repos > 0) o.repos -= dt;
        else if (hasard() < dt * 0.12) cherche(o);
        return null;
      }
      g.t += dt;
      if (g.etat === 'va') {
        o.cligno = -1;
        const d = g.s - o.s;
        if (d < -3 || g.t > 25) return fini(o);
        if (o.v < 0.2 && d < 2.6) Object.assign(g, { etat: 'arrete', t: 0, duree: 10 + hasard() * 25 });
        return { stop: d + 1.9, bord: d < 24 ? g.bord : 0 };
      }
      if (g.etat === 'arrete') {
        o.cligno = g.t < 1.5 ? -1 : g.t > g.duree - 2.5 ? 1 : 0;
        if (g.t > g.duree && degage(o)) Object.assign(g, { etat: 'part', t: 0 });
        return { stop: 0, bord: g.bord, immobile: true };
      }
      o.cligno = 1;
      if (Math.abs(o.dep) < 0.3 || g.t > 8) return fini(o);
      return { stop: Infinity, bord: 0 };
    },
  };
  function fini(o) {
    o.gare = null;
    o.repos = 45;
    return null;
  }
}
