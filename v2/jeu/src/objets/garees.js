// Voitures garées : les plus proches du joueur, en maillages instanciés avec les modèles du domaine Véhicules (J.modeles.geometrieLegere), sinon avec une berline simple.
import * as THREE from 'three';
import { forme, profil, tube, enGeometrie } from './formes.js';

const MODELES = [
  ['citadine', 0.5],
  ['berline', 0.82],
  ['camionnette', 0.92],
  ['citadine', 1],
]; // part cumulée
const PEINTURES = [
  '#e9eaea',
  '#e9eaea',
  '#d2d5d6',
  '#8d9396',
  '#5b6165',
  '#2a2d30',
  '#2a2d30',
  '#1b2c4a',
  '#35557f',
  '#8c1f22',
  '#b9bcb6',
  '#6b2a2a',
  '#c9b991',
  '#3d5a49',
];

export function garees(J) {
  const B = new Map(),
    lots = new Map(),
    G = new THREE.Group();
  G.name = 'voitures garées';
  J.scene.add(G);
  let ici = [1e9, 1e9],
    sale = true,
    prochain = 0;
  const q = J.qualite.niveau,
    RAYON = [90, 150, 260, 340][q],
    PRES = q < 2 ? 32 : 55,
    MAX = [30, 70, 190, 260][q];
  const M4 = new THREE.Matrix4(),
    V = new THREE.Vector3(),
    Q = new THREE.Quaternion(),
    UN = new THREE.Vector3(1, 1, 1),
    HAUT = new THREE.Vector3(0, 1, 0),
    C = new THREE.Color();

  function lot(id, pres) {
    const cle = id + pres;
    if (lots.has(cle)) return lots.get(cle);
    let g, m;
    try {
      const r = J.modeles && J.modeles.geometrieLegere && J.modeles.geometrieLegere(id, pres ? undefined : 'leger');
      if (r) {
        g = r.geometrie;
        m = r.materiau;
      }
    } catch (e) {
      console.warn('voiture garée', id, e.message);
    }
    if (!g) {
      g = secours();
      m = J.objets.tuiles.M.meubles;
    }
    g.userData.partage = true;
    const o = new THREE.InstancedMesh(g, m, pres ? 60 : MAX);
    o.name = 'voiture garée';
    o.castShadow = o.receiveShadow = J.qualite.ombres;
    o.count = 0;
    o.frustumCulled = false;
    o.setColorAt(0, C.set('#fff'));
    G.add(o);
    lots.set(cle, o);
    return o;
  }
  let simple = null;
  const secours = () =>
    (simple ||= enGeometrie(
      forme([
        [
          profil(
            [
              [-2, 0.32],
              [2, 0.32],
              [2.08, 0.55],
              [1.95, 0.8],
              [1.1, 0.92],
              [0.45, 1.38],
              [-1.1, 1.42],
              [-1.85, 0.98],
              [-2.05, 0.9],
              [-2.08, 0.5],
            ],
            1.7,
            0.08,
          ),
          { col: 0xffffff, r: 0.3, m: 0.2 },
        ],
        [
          profil(
            [
              [0.98, 0.94],
              [0.42, 1.32],
              [-1.05, 1.36],
              [-1.7, 1.0],
            ],
            1.72,
            0.01,
          ),
          { col: 0x1c2529, r: 0.08 },
        ],
        ...[-1.25, 1.3].flatMap(x =>
          [-0.78, 0.78].map(z => [tube(0.31, 0.31, 0.2, 16), { x, y: 0.31, z: z - 0.1, rx: Math.PI / 2, col: 0x17191a, r: 0.8 }]),
        ),
      ]),
    ));

  function refait() {
    const S = J.joueur,
      L = [];
    if ((S.hauteurSol || 0) < RAYON)
      for (const a of B.values())
        for (let i = 0; i < a.v.length; i += 5) {
          const dx = a.v[i] + a.x0 - S.x,
            dy = a.v[i + 1] + a.y0 - S.y,
            d = dx * dx + dy * dy;
          if (d < RAYON * RAYON) L.push([d, a, i]);
        }
    L.sort((a, b) => a[0] - b[0]);
    if (L.length > MAX) L.length = MAX;
    for (const o of lots.values()) o.count = 0;
    for (const [d, a, i] of L) {
      const h = a.v[i + 4],
        id = MODELES.find(m => h < m[1])[0],
        pres = d < PRES * PRES;
      let o = lot(id, pres);
      if (o.count >= o.instanceMatrix.count) continue;
      J.monde.versScene(a.v[i] + a.x0, a.v[i + 1] + a.y0, a.v[i + 2] + 0.01, V);
      Q.setFromAxisAngle(HAUT, a.v[i + 3]);
      o.setMatrixAt(o.count, M4.compose(V, Q, UN));
      o.setColorAt(o.count, C.set(PEINTURES[Math.floor(h * 7919) % PEINTURES.length]));
      o.count++;
    }
    for (const o of lots.values()) {
      o.visible = o.count > 0;
      o.instanceMatrix.needsUpdate = true;
      if (o.instanceColor) o.instanceColor.needsUpdate = true;
    }
  }
  J.bus.ecoute('origine', () => {
    sale = true;
  });
  return {
    ajoute(b, v) {
      B.set(b, { x0: b.x0, y0: b.y0, v });
      sale = true;
    },
    retire(b) {
      B.delete(b);
      sale = true;
    },
    nombre: () => [...lots.values()].reduce((s, o) => s + o.count, 0),
    maj(t) {
      const S = J.joueur;
      if (!sale && (t < prochain || Math.hypot(S.x - ici[0], S.y - ici[1]) < 18)) return;
      if (!sale || J.modeles || t > 3000) {
        sale = false;
        ici = [S.x, S.y];
        prochain = t + 300;
        refait();
      }
    },
  };
}
