// Le Train jaune de Cerdagne et le TER de la côte : horaires calculés à partir de l'heure, affichés quand on passe à moins de 1,8 km.
import * as THREE from 'three';
import { rameDe, matieresTrain } from './wagons.js';
import { compte } from '../noyau/tranche.js';
const LIGNES = {
  'Train jaune': { v: 11, espace: 5200, voies: [0], long: 14.2 },
  TER: { v: 30, espace: 9000, voies: [1.9, -1.9], long: 18.5 },
};

export function creeTrains(J, R) {
  const L = R.rails.map(r => {
    const n = r.p.length / 3,
      P = new Float64Array(n * 3),
      S = new Float64Array(n);
    for (let i = 0; i < n * 3; i++) P[i] = r.p[i] / 10;
    for (let i = 1; i < n; i++) S[i] = S[i - 1] + Math.hypot(P[i * 3] - P[i * 3 - 3], P[i * 3 + 1] - P[i * 3 - 2]);
    return {
      ...LIGNES[r.nom],
      nom: r.nom,
      P,
      S,
      niv: r.niv,
      n,
      L: S[n - 1],
      x0: Math.min(...[...P].filter((_, i) => i % 3 === 0)),
      rames: [],
      modeles: null,
    };
  });
  function point(l, s) {
    s = Math.max(0, Math.min(l.L - 0.01, s));
    let a = 0,
      b = l.n - 1;
    while (b - a > 1) {
      const m = (a + b) >> 1;
      l.S[m] <= s ? (a = m) : (b = m);
    }
    const u = (s - l.S[a]) / (l.S[b] - l.S[a] || 1),
      P = l.P;
    return {
      x: P[a * 3] + (P[b * 3] - P[a * 3]) * u,
      y: P[a * 3 + 1] + (P[b * 3 + 1] - P[a * 3 + 1]) * u,
      z: P[a * 3 + 2] + (P[b * 3 + 2] - P[a * 3 + 2]) * u,
      niv: l.niv[a] || l.niv[b],
    };
  }
  // hauteur du rail : le ballast au sol, le tracé IGN sur les ponts et dans les tunnels
  function hauteur(q) {
    const g = J.monde.blocEn(q.x, q.y) || J.monde.legers.size ? J.monde.solEn(q.x, q.y) : q.z;
    if (q.niv === -1) return q.z - 8;
    return q.niv === 1 || Math.abs(g - q.z) > 6 ? q.z + 0.3 : g + 0.62; // le domaine Routes met le terrain 62 cm sous le dessus des rails
  }
  function rame(l) {
    const G = new THREE.Group();
    G.name = l.nom;
    for (const g of l.modeles) {
      const o = new THREE.Mesh(g, matieresTrain());
      o.castShadow = J.qualite.ombres;
      o.rotation.order = 'YZX';
      G.add(o);
    }
    J.scene.add(G);
    return G;
  }
  let avance = 0;
  const T = {
    rames: [],
    // Essais : avance l'horaire jusqu'à ce qu'une rame passe devant le joueur
    appelle() {
      for (let k = 0; k < 2000; k++) {
        avance += 1;
        T.maj(0.02, performance.now());
        if (T.rames.some(q => Math.hypot(q.x - J.joueur.x, q.y - J.joueur.y) < 45)) return true;
      }
      return false;
    },
    maj(dt, t) {
      const S = J.joueur,
        heure = t / 1000 + avance;
      let etabli = false; // une pièce de wagon par image, pas plus
      T.rames.length = 0;
      for (const l of L) {
        let k = 0;
        if (J.options.trafic !== false)
          for (let v = 0; v < l.voies.length; v++) {
            const dec = l.voies[v],
              sens = v ? -1 : 1,
              base = (((heure * l.v + v * 3100) % l.espace) + l.espace) % l.espace;
            for (let s0 = base; s0 < l.L; s0 += l.espace) {
              const s = sens > 0 ? s0 : l.L - s0,
                q = point(l, s);
              if (Math.hypot(q.x - S.x, q.y - S.y) > 1800 || s < 80 || s > l.L - 80) continue;
              if (!l.modeles && !etabli) {
                etabli = true;
                const t0 = performance.now();
                l.modeles = rameDe(l.nom);
                compte(J, t0);
              }
              if (!l.modeles) continue; // encore en atelier : le train entrera un instant plus tard
              const G = (l.rames[k] ??= rame(l));
              k++;
              G.visible = true;
              T.rames.push({ nom: l.nom, x: q.x, y: q.y, z: q.z });
              G.children.forEach((o, i) => {
                const c = s - sens * i * (l.long + 0.5),
                  a = point(l, c + sens * l.long * 0.33),
                  b = point(l, c - sens * l.long * 0.33),
                  cap = Math.atan2(a.y - b.y, a.x - b.x),
                  za = hauteur(a),
                  zb = hauteur(b);
                const z = (za + zb) / 2;
                o.userData.z =
                  o.userData.z === undefined || Math.abs(o.userData.z - z) > 4 ? z : o.userData.z + (z - o.userData.z) * Math.min(1, dt * 4);
                J.monde.versScene(
                  (a.x + b.x) / 2 + Math.sin(cap) * dec * -sens,
                  (a.y + b.y) / 2 - Math.cos(cap) * dec * -sens,
                  o.userData.z,
                  o.position,
                );
                o.rotation.set(0, cap, Math.atan2(za - zb, l.long * 0.66));
              });
            }
          }
        for (; k < l.rames.length; k++) l.rames[k].visible = false;
      }
    },
  };
  return T;
}
