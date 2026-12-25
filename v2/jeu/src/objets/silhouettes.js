// Voitures garées au loin : une silhouette d'environ 80 triangles (caisse galbée, vitres, toit, roues, feux), aux proportions du vrai modèle.
// Mêmes attributs que les modèles du trafic (position, normal, color, aspect) : elles entrent dans le même maillage groupé, sans matière ni shader de plus.
import * as THREE from 'three';

const c = h => new THREE.Color(h).toArray(),
  PEINTURE = [c('#ffffff'), 1, 0.28],
  VITRE = [c('#1a2228'), 0, 0.1],
  NOIR = [c('#17181a'), 0, 0.95],
  PHARE = [c('#dfe5e8'), 0, 0.2],
  ROUGE = [c('#7d1512'), 0, 0.3];

// en parts de la longueur (0 au milieu, 0,5 à l'avant) et de la hauteur. basse : ligne de caisse, de l'arrière à l'avant ; pied et toit : bas et haut des vitres (arrière, avant) ; plein : fin des côtés tôlés d'un fourgon
const PROFILS = {
  citadine: { basse: [0.6, 0.66, 0.66, 0.6, 0.46], pied: [-0.485, 0.29], toit: [-0.37, 0.06], haut: 0.975 },
  berline: { basse: [0.6, 0.67, 0.66, 0.6, 0.46], pied: [-0.38, 0.28], toit: [-0.2, 0.05], haut: 0.98 },
  camionnette: { basse: [0.5, 0.52, 0.55, 0.52, 0.4], pied: [-0.495, 0.4], toit: [-0.485, 0.22], haut: 0.985, plein: 0.12 },
};
const STATIONS = [
  [-0.5, 0.88],
  [-0.43, 0.99],
  [0.26, 1],
  [0.43, 0.97],
  [0.5, 0.82],
];

/** boite : Box3 du modèle léger (x vers l'avant, y vers le haut). */
export function silhouette(id, boite) {
  const p = PROFILS[id] || PROFILS.citadine,
    L = boite.max.x - boite.min.x,
    H = boite.max.y,
    l = Math.min(1.86, boite.max.z - boite.min.z) / 2, // sans les rétroviseurs
    mx = (boite.max.x + boite.min.x) / 2,
    pos = [],
    nor = [],
    col = [],
    asp = [],
    idx = [];
  const face = (P, [k, a, r]) => {
    const n0 = pos.length / 3,
      [A, B, C] = P.map(q => new THREE.Vector3(q[0] * L + mx, q[1] * H, q[2] * l)),
      n = B.clone().sub(A).cross(C.clone().sub(A)).normalize(),
      dehors = n.dot(A.clone().add(C).multiplyScalar(0.5).sub(new THREE.Vector3(mx, 0.45 * H, 0))) > 0;
    if (!dehors) n.negate();
    for (const q of P) {
      pos.push(q[0] * L + mx, q[1] * H, q[2] * l);
      nor.push(n.x, n.y, n.z);
      col.push(...k);
      asp.push(a, r);
    }
    for (let i = 1; i + 1 < P.length; i++) idx.push(n0, n0 + (dehors ? i : i + 1), n0 + (dehors ? i + 1 : i));
  };
  // caisse : bas de caisse rentré, flanc, épaule, capot et coffre
  const S = STATIONS.map(([x, w], i) => ({ x, w, h: p.basse[i] }));
  for (let i = 0; i + 1 < S.length; i++) {
    const a = S[i],
      b = S[i + 1];
    for (const s of [-1, 1]) {
      face([[a.x, 0.13, 0.93 * a.w * s], [b.x, 0.13, 0.93 * b.w * s], [b.x, 0.38, b.w * s], [a.x, 0.38, a.w * s]], PEINTURE);
      face([[a.x, 0.38, a.w * s], [b.x, 0.38, b.w * s], [b.x, b.h, 0.9 * b.w * s], [a.x, a.h, 0.9 * a.w * s]], PEINTURE);
    }
    face([[a.x, a.h, -0.9 * a.w], [b.x, b.h, -0.9 * b.w], [b.x, b.h, 0.9 * b.w], [a.x, a.h, 0.9 * a.w]], PEINTURE);
  }
  for (const [q, feu, h] of [
    [S[0], ROUGE, 0.46],
    [S[4], PHARE, 0.34],
  ]) {
    face([[q.x, 0.13, -0.93 * q.w], [q.x, 0.13, 0.93 * q.w], [q.x, q.h, 0.9 * q.w], [q.x, q.h, -0.9 * q.w]], PEINTURE);
    const x = q.x * 1.004;
    for (const s of [-1, 1]) face([[x, h, 0.52 * s], [x, h, 0.8 * s], [x, h + 0.09, 0.8 * s], [x, h + 0.09, 0.52 * s]], feu);
    face([[x, 0.15, -0.6], [x, 0.15, 0.6], [x, 0.25, 0.6], [x, 0.25, -0.6]], NOIR);
  }
  // habitacle
  const pied = x => S.reduce((h, q, i) => (i && x >= S[i - 1].x ? S[i - 1].h + ((q.h - S[i - 1].h) * (x - S[i - 1].x)) / (q.x - S[i - 1].x) : h), S[0].h) - 0.01,
    [a, b] = p.pied,
    [d, e] = p.toit,
    ha = pied(a),
    hb = pied(b),
    hm = p.haut - 0.045;
  const arriere = p.plein !== undefined ? PEINTURE : VITRE;
  for (const s of [-1, 1]) {
    if (p.plein === undefined) face([[a, ha, 0.87 * s], [b, hb, 0.87 * s], [e, hm, 0.72 * s], [d, hm, 0.72 * s]], VITRE);
    else {
      const m = p.plein,
        h = pied(m);
      face([[a, ha, 0.9 * s], [m, h, 0.9 * s], [m, hm, 0.82 * s], [d, hm, 0.82 * s]], PEINTURE);
      face([[m, h, 0.9 * s], [b, hb, 0.88 * s], [e, hm, 0.8 * s], [m, hm, 0.82 * s]], VITRE);
    }
    const w = p.plein === undefined ? 0.72 : 0.82; // arête du toit
    face([[d, hm, w * s], [e, hm, w * s], [e - 0.01, p.haut, (w - 0.1) * s], [d + 0.01, p.haut, (w - 0.1) * s]], PEINTURE);
  }
  const w = p.plein === undefined ? 0.72 : 0.82,
    v = p.plein === undefined ? 0.87 : 0.89;
  face([[b, hb, -v], [b, hb, v], [e, hm, w], [e, hm, -w]], VITRE);
  face([[a, ha, -v], [a, ha, v], [d, hm, w], [d, hm, -w]], arriere);
  face([[d, hm, -w], [d, hm, w], [d + 0.01, p.haut, w - 0.1], [d + 0.01, p.haut, 0.1 - w]], PEINTURE);
  face([[e, hm, -w], [e, hm, w], [e - 0.01, p.haut, w - 0.1], [e - 0.01, p.haut, 0.1 - w]], PEINTURE);
  face([[d + 0.01, p.haut, 0.1 - w], [e - 0.01, p.haut, 0.1 - w], [e - 0.01, p.haut, w - 0.1], [d + 0.01, p.haut, w - 0.1]], PEINTURE);
  // dessous sombre et roues
  face([[-0.44, 0.13, -0.9], [0.44, 0.13, -0.9], [0.44, 0.13, 0.9], [-0.44, 0.13, 0.9]], NOIR);
  const r = 0.31;
  for (const x of [-0.31, 0.31])
    for (const s of [-1, 1])
      face(
        [0, 1, 2, 3, 4, 5].map(k => [x + (r * Math.cos((k * Math.PI) / 3 + 0.5)) / L, (r + r * Math.sin((k * Math.PI) / 3 + 0.5)) / H, 1.012 * s]),
        NOIR,
      );
  const g = new THREE.BufferGeometry();
  for (const [nom, T, k] of [
    ['position', pos, 3],
    ['normal', nor, 3],
    ['color', col, 3],
    ['aspect', asp, 2],
  ])
    g.setAttribute(nom, new THREE.Float32BufferAttribute(T, k));
  g.setIndex(idx);
  return g;
}
