// Le Train jaune de Cerdagne et le TER de la côte : horaires calculés à partir de l'heure, affichés quand on passe à moins de 1,8 km.
import * as THREE from 'three';
import { Forme, matiere } from './formes.js';
const LIGNES = {
  'Train jaune': {
    v: 11,
    espace: 5200,
    voies: [0],
    voitures: 4,
    long: 14.2,
    large: 2.4,
    wagon: k => wagon(14.2, 2.4, 2.35, { bas: 0xf5c400, milieu: 0xf5c400, bande: 0xc8161f, toit: 0xd8d8d2, ouvert: k === 1 }),
  },
  TER: {
    v: 30,
    espace: 9000,
    voies: [1.9, -1.9],
    voitures: 4,
    long: 18.5,
    large: 2.85,
    wagon: k => wagon(18.5, 2.85, 2.75, { bas: 0xe9ebec, milieu: 0xe9ebec, bande: 0xd6001c, toit: 0x6d747a, nez: k === 0 ? 1 : k === 3 ? -1 : 0 }),
  },
};
function wagon(l, w, h, o) {
  const f = new Forme(),
    d = l / 2 - 0.25,
    y0 = 0.75,
    nez = s => (o.nez === s ? 1.5 : 0.12);
  const flanc = [
    [-d, y0],
    [d, y0],
    [d + 0.05, y0 + 0.9],
    [d - nez(1), y0 + h],
    [-d + nez(-1), y0 + h],
    [-d - 0.05, y0 + 0.9],
  ];
  if (o.ouvert) {
    f.profil(
      [
        [-d, y0],
        [d, y0],
        [d, y0 + 1.05],
        [-d, y0 + 1.05],
      ],
      w,
      0.05,
      o.bas,
    );
    for (let x = -d + 1; x < d; x += 1.6) f.boite(0.7, 0.5, w - 0.5, 0x8a5a2b, x, y0 + 1.1, 0);
  } else {
    f.profil(flanc, w, 0.09, o.milieu);
    f.boite(l - 1.6 - (o.nez ? 1.4 : 0), 0.85, w + 0.03, 0x2b3640, o.nez ? -o.nez * 0.7 : 0, y0 + h * 0.62, 0);
    for (let x = -d + 1.5; x < d - 1; x += 1.7) f.boite(0.16, 0.87, w + 0.05, o.milieu, x, y0 + h * 0.62, 0);
    f.profil(
      [
        [-d + nez(-1), y0 + h - 0.02],
        [d - nez(1), y0 + h - 0.02],
        [d - nez(1) - 0.3, y0 + h + 0.22],
        [-d + nez(-1) + 0.3, y0 + h + 0.22],
      ],
      w - 0.3,
      0.05,
      o.toit,
    );
  }
  f.boite(l - 0.7, 0.2, w + 0.04, o.bande, 0, y0 + 0.62, 0);
  f.boite(l - 2, 0.35, w - 0.7, 0x2b2d30, 0, y0 - 0.12, 0);
  for (const x of [-l * 0.32, l * 0.32]) {
    f.boite(2.6, 0.4, w - 0.5, 0x202224, x, 0.52, 0);
    for (const u of [-0.9, 0.9])
      for (const s of [-1, 1]) f.ajoute(new THREE.CylinderGeometry(0.42, 0.42, 0.12, 12), 0x3a3d40, x + u, 0.42, s * 0.72, 0, [Math.PI / 2, 0, 0]);
  }
  return f.geometrie();
}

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
    return q.niv === 1 || Math.abs(g - q.z) > 6 ? q.z + 0.3 : g + 0.45;
  }
  function rame(l) {
    const G = new THREE.Group();
    G.name = l.nom;
    l.modeles ??= Array.from({ length: l.voitures }, (_, k) => l.wagon(k));
    for (const g of l.modeles) {
      const o = new THREE.Mesh(g, matiere());
      o.castShadow = J.qualite.ombres;
      o.rotation.order = 'YZX';
      G.add(o);
    }
    J.scene.add(G);
    return G;
  }
  const T = {
    rames: [],
    maj(dt, t) {
      const S = J.joueur,
        heure = t / 1000;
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
