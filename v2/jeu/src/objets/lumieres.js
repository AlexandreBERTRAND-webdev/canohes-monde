// Lumières vives : lanternes des feux tricolores (même cycle que le trafic, J.trafic.feu), halo et flaque de lumière des lampadaires la nuit.
import * as THREE from 'three';

const ROUGE = new THREE.Color(1, 0.05, 0.03),
  ORANGE = new THREE.Color(1, 0.48, 0.02),
  VERT = new THREE.Color(0.05, 1, 0.42),
  ETEINT = [new THREE.Color(0.09, 0.012, 0.01), new THREE.Color(0.09, 0.05, 0.01), new THREE.Color(0.01, 0.07, 0.035)];

const borne = p => Math.max(-0.4, Math.min(0.4, p)); // un trottoir ou un muret n'est pas une pente

function halo(taille, doux) {
  const c = document.createElement('canvas');
  c.width = c.height = taille;
  const g = c.getContext('2d'),
    r = g.createRadialGradient(taille / 2, taille / 2, 0, taille / 2, taille / 2, taille / 2);
  for (const [a, b] of doux) r.addColorStop(a, `rgba(255,255,255,${b})`);
  g.fillStyle = r;
  g.fillRect(0, 0, taille, taille);
  const t = new THREE.CanvasTexture(c);
  t.userData.partage = true;
  return t;
}

export function lumieres(J, M) {
  const F = new Map(),
    L = new Map(),
    MAX = 90,
    G = new THREE.Group();
  G.name = 'lumières';
  J.scene.add(G);
  let prochain = 0,
    ici = [1e9, 1e9],
    sale = true,
    nuitAvant = -1;
  const lent = new THREE.InstancedMesh(
    new THREE.CircleGeometry(0.105, 16).rotateY(Math.PI / 2),
    new THREE.MeshBasicMaterial({ toneMapped: false }),
    MAX * 6,
  );
  lent.count = 0;
  lent.frustumCulled = false;
  lent.setColorAt(0, ROUGE);
  G.add(lent);
  const simple = (J.qualite.finitions ?? J.qualite.niveau) < 2, // sans halo de finition (post.js), la lampe doit rayonner seule
    N = J.qualite.niveau < 2 ? 40 : 110,
    flaque = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({
        map: halo(128, [
          [0, 0.85],
          [0.25, 0.5],
          [0.55, 0.15],
          [0.8, 0.035],
          [1, 0],
        ]),
        color: 0xffc983,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -4,
        fog: false,
      }),
      N,
    );
  flaque.count = 0;
  flaque.frustumCulled = false;
  flaque.renderOrder = 5;
  G.add(flaque);
  const mPoints = new THREE.PointsMaterial({
    map: halo(
      64,
      simple
        ? [
            [0, 1],
            [0.1, 0.95],
            [0.22, 0.42],
            [0.45, 0.14],
            [0.72, 0.03],
            [1, 0],
          ]
        : [
            [0, 1],
            [0.07, 0.9],
            [0.15, 0.36],
            [0.3, 0.11],
            [0.52, 0.03],
            [0.78, 0.006],
            [1, 0],
          ],
    ),
    color: 0xffd79a,
    size: 2.6,
    sizeAttenuation: true,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
  });
  mPoints.userData.partage = true;
  const M4 = new THREE.Matrix4(),
    Q = new THREE.Quaternion(),
    V = new THREE.Vector3(),
    S = new THREE.Vector3(),
    Y = new THREE.Vector3(0, 1, 0);
  const TETE = { lamp_av: [1.65, 8.4, 17], lamp_rue: [0, 3.9, 11], lamp_lot: [0.68, 4.86, 13], lamp_mur: [0.62, -0.1, 9] };
  let feux = [];

  /** Feux et flaques les plus proches, recalculés quand le joueur a bougé. */
  function choisit() {
    const P = J.joueur,
      d = (b, o) => Math.hypot(b.x0 + o[1] - P.x, b.y0 + o[2] - P.y);
    feux = [];
    if ((P.hauteurSol || 0) < 260)
      for (const [b, l] of F)
        for (const o of l) {
          const k = d(b, o);
          if (k < 260) feux.push([k, b, o]);
        }
    feux.sort((a, b) => a[0] - b[0]);
    feux.length = Math.min(feux.length, MAX);
    let i = 0;
    for (const [, b, o] of feux) {
      const [, x, y, z, cap, p] = o,
        c = Math.cos(cap + Math.PI),
        s = Math.sin(cap + Math.PI);
      Q.setFromAxisAngle(Y, cap + Math.PI);
      for (const [hs, dz] of p
        ? [
            [[3.13, 2.85, 2.57], 0],
            [[6.13, 5.85, 5.57], 4.1],
          ]
        : [[[3.13, 2.85, 2.57], 0]])
        for (const h of hs) {
          if (i >= MAX * 6) break;
          J.monde.versScene(b.x0 + x + c * 0.115 + s * dz, b.y0 + y + s * 0.115 - c * dz, z + h, V);
          lent.setMatrixAt(i++, M4.compose(V, Q, S.set(1, 1, 1)));
        }
    }
    lent.count = i;
    lent.instanceMatrix.needsUpdate = true;
    if (nuitAvant > 0.02) {
      const T = [];
      for (const [b, l] of L)
        for (const o of l) {
          const k = d(b, o);
          if (k < 170) T.push([k, b, o]);
        }
      T.sort((a, b) => a[0] - b[0]);
      T.length = Math.min(T.length, N);
      T.forEach(([, b, o], j) => {
        const [x0, , r] = TETE[o[0]] || TETE.lamp_lot,
          x = b.x0 + o[1] + Math.cos(o[4]) * (x0 + 1),
          y = b.y0 + o[2] + Math.sin(o[4]) * (x0 + 1);
        // la flaque suit la pente de la rue, au-dessus du trottoir où est planté le mât : posée sur la chaussée ou sur le relief, le trottoir la cachait
        const h = (u, w) => J.monde.hauteurEn(x + u, y + w, o[3]),
          px = borne((h(2, 0) - h(-2, 0)) / 4),
          pz = borne((h(0, -2) - h(0, 2)) / 4);
        const bas = h(0, 0),
          haut = o[3] + px * (x - b.x0 - o[1]) - pz * (y - b.y0 - o[2]);
        J.monde.versScene(x, y, Math.max(bas, Math.min(haut, bas + 0.35)) + 0.06, V);
        flaque.setMatrixAt(j, M4.set(r, 0, 0, V.x, px * r, 1, pz * r, V.y, 0, 0, r, V.z, 0, 0, 0, 1));
      });
      flaque.count = T.length;
      flaque.instanceMatrix.needsUpdate = true;
    } else flaque.count = 0;
    flaque.visible = flaque.count > 0;
  }
  J.bus.ecoute('origine', () => {
    sale = true;
  });
  return {
    feu(b, o) {
      if (!F.has(b)) F.set(b, []);
      F.get(b).push(o);
      sale = true;
    },
    lampes(b, l) {
      L.set(b, l);
      const P = new Float32Array(l.length * 3);
      l.forEach((o, i) => {
        const [dx, h] = TETE[o[0]] || TETE.lamp_lot;
        P[i * 3] = o[1] + Math.cos(o[4]) * dx;
        P[i * 3 + 1] = o[3] + h;
        P[i * 3 + 2] = -(o[2] + Math.sin(o[4]) * dx);
      });
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(P, 3));
      g.computeBoundingSphere();
      const m = new THREE.Points(g, mPoints);
      m.name = 'halos';
      m.visible = nuitAvant > 0.02;
      m.renderOrder = 6;
      b.halos = m;
      b.groupe.add(m);
    },
    retire(b) {
      F.delete(b);
      L.delete(b);
      sale = true;
    },
    maj(dt, t) {
      const n = J.lumiere ? J.lumiere.nuit || 0 : 0;
      if (Math.abs(n - nuitAvant) > 0.01) {
        nuitAvant = n;
        mPoints.opacity = Math.min(1, n * 1.2);
        flaque.material.opacity = Math.min(1, n * 1.07) * (simple ? 0.8 : 0.42);
        for (const b of L.keys()) if (b.halos) b.halos.visible = n > 0.02;
        sale = true;
      }
      const P = J.joueur;
      if (sale || Math.hypot(P.x - ici[0], P.y - ici[1]) > 22) {
        sale = false;
        ici = [P.x, P.y];
        choisit();
        prochain = 0;
      }
      if (t < prochain || !feux.length) return;
      prochain = t + 200;
      let i = 0;
      const T = J.trafic && J.trafic.feu;
      for (const [, b, o] of feux) {
        const e = T ? T(b.x0 + o[1], b.y0 + o[2], o[4], t + (J.decalage || 0)) : secours(b, o, t);
        for (let k = 0; k < (o[5] ? 2 : 1); k++)
          [
            ['rouge', ROUGE],
            ['orange', ORANGE],
            ['vert', VERT],
          ].forEach(([nom, c], j) => {
            if (i < lent.count) lent.setColorAt(i++, e === nom ? c : ETEINT[j]);
          });
      }
      if (lent.instanceColor) lent.instanceColor.needsUpdate = true;
    },
  };
}
/** Sans le trafic : cycle simple, axes perpendiculaires en opposition. */
function secours(b, o, t) {
  const u = (t / 1000 + (Math.abs(Math.cos(o[4])) > 0.7 ? 0 : 14)) % 28;
  return u < 11 ? 'vert' : u < 13.5 ? 'orange' : 'rouge';
}
