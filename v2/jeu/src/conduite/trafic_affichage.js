// Dessin du trafic : une maille instanciée par modèle (un appel de dessin chacun), tirée de J.modeles si le domaine Véhicules la fournit.
import * as THREE from 'three';
import { matiere, vehicule } from './formes.js';

export function creeAffichage(J, genres, places) {
  const lots = new Map(),
    m = new THREE.Matrix4(),
    e = new THREE.Euler(0, 0, 0, 'YZX'),
    q = new THREE.Quaternion(),
    un = new THREE.Vector3(1, 1, 1),
    p = new THREE.Vector3();
  function lot(id) {
    if (lots.has(id)) return lots.get(id);
    let geo = null,
      mat = null;
    const M = J.modeles;
    if (M && M.geometrieLegere && (!M.ids || M.ids.includes(id)))
      try {
        const r = M.geometrieLegere(id);
        geo = r.geometrie;
        mat = r.materiau;
      } catch (err) {
        console.warn('trafic : modèle', id, err.message);
      }
    if (!geo) {
      geo = vehicule(id);
      mat = matiere();
    }
    const o = new THREE.InstancedMesh(geo, mat, places);
    o.name = 'trafic ' + id;
    o.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    o.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(places * 3).fill(1), 3);
    o.instanceColor.setUsage(THREE.DynamicDrawUsage);
    o.frustumCulled = false;
    o.castShadow = J.qualite.ombres;
    o.receiveShadow = false;
    o.count = 0;
    J.scene.add(o);
    lots.set(id, o);
    return o;
  }
  for (const g of genres) lot(g.id);
  return {
    maj(V) {
      for (const o of lots.values()) o.count = 0;
      for (const v of V) {
        if (v.z === undefined) continue;
        const o = lot(v.genre.id),
          i = o.count;
        if (i >= places) continue;
        o.count++;
        J.monde.versScene(v.x, v.y, v.z, p);
        e.set(0, v.cap, v.tangage);
        q.setFromEuler(e);
        m.compose(p, q, un);
        o.setMatrixAt(i, m);
        o.setColorAt(i, (v.teinte ??= new THREE.Color(v.couleur)));
      }
      for (const o of lots.values()) {
        o.visible = o.count > 0;
        if (o.count) {
          o.instanceMatrix.needsUpdate = true;
          o.instanceColor.needsUpdate = true;
        }
      }
    },
  };
}
