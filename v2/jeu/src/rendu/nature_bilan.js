// Mesure de contrôle du domaine Nature : triangles et appels vus par la caméra, par famille d'objets (essais seulement, jamais appelé en jeu).
import * as THREE from 'three';

/** « nom milliers-de-triangles/appels ... », du plus lourd au plus léger, hors ombres. */
export function bilan(J) {
  const f = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(J.camera.projectionMatrix, J.camera.matrixWorldInverse)),
    T = new Map();
  J.scene.traverseVisible(o => {
    if (!o.isMesh || (o.frustumCulled && !f.intersectsObject(o))) return;
    const g = o.geometry,
      n = g.index ? g.index.count : g.attributes.position?.count || 0,
      k = o.isInstancedMesh ? o.count : g.isInstancedBufferGeometry ? g.instanceCount : 1,
      nom = o.name || o.parent?.name || 'sans nom',
      t = T.get(nom) || [0, 0];
    t[0] += (Math.min(n, g.drawRange.count) / 3) * k;
    t[1]++;
    T.set(nom, t);
  });
  const L = [...T].sort((a, b) => b[1][0] - a[1][0]).slice(0, 14);
  return `total ${(J.mesure.triangles / 1e3) | 0}k/${J.mesure.appels} ` + L.map(([n, [t, a]]) => `${n.slice(0, 12)} ${(t / 1e3) | 0}k/${a}`).join(' ');
}
