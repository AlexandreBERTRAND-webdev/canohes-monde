// Dessin du trafic. De près : le modèle complet (vernis, vitres, roues qui tournent, feux), pour quelques véhicules seulement.
// Plus loin : une maille instanciée par modèle (un appel de dessin chacun), tirée de J.modeles si le domaine Véhicules la fournit.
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
  const proches = creeProches(J);
  return {
    maj(V, dt) {
      for (const o of lots.values()) o.count = 0;
      proches.choisit(V);
      for (const v of V) {
        if (v.z === undefined || proches.dessine(v, dt)) continue;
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

// Modèles complets des véhicules les plus proches. Chaque modèle fabriqué (genre et couleur) est gardé et resservi.
const COMPLETS = [0, 0, 3, 5],
  PORTEE = 45,
  RESERVE = 14;
function creeProches(J) {
  const nb = J.modeles && J.modeles.fabrique ? COMPLETS[J.qualite.niveau] : 0,
    reserve = [],
    S = J.joueur;
  const loin = v => Math.hypot(v.x - S.x, v.y - S.y);
  function modele(v) {
    let m = reserve.find(r => !r.pour && r.id === v.genre.id && r.couleur === v.couleur);
    if (!m) {
      if (reserve.length >= RESERVE) {
        const k = reserve.findIndex(r => !r.pour);
        if (k < 0) return null;
        J.scene.remove(reserve[k].G);
        reserve.splice(k, 1);
      }
      m = { id: v.genre.id, couleur: v.couleur, G: J.modeles.fabrique(v.genre.id, { couleur: v.couleur }), pour: null };
      m.G.rotation.order = 'YZX';
      J.scene.add(m.G);
      reserve.push(m);
    }
    m.pour = v;
    return m;
  }
  function range(v) {
    v.complet.pour = null;
    v.complet.G.visible = false;
    v.complet = null;
  }
  return {
    // un modèle déjà affiché est gardé un peu plus loin, pour ne pas clignoter à la limite
    choisit(V) {
      if (!nb) return;
      for (const r of reserve) if (r.pour && !V.includes(r.pour)) range(r.pour);
      const L = V.filter(v => v.z !== undefined && loin(v) < PORTEE + (v.complet ? 12 : 0)).sort(
        (a, b) => loin(a) - loin(b) - (a.complet ? 8 : 0) + (b.complet ? 8 : 0),
      );
      const pris = new Set(L.slice(0, nb));
      for (const v of V) if (v.complet && !pris.has(v)) range(v);
      for (const v of pris) v.complet ||= modele(v);
    },
    dessine(v, dt) {
      if (!v.complet) return false;
      const G = v.complet.G,
        U = G.userData;
      G.visible = true;
      J.monde.versScene(v.x, v.y, v.z, G.position);
      G.rotation.set(0, v.cap, v.tangage);
      const braque = Math.max(-0.5, Math.min(0.5, (v.virage || 0) * (v.long * 0.62)));
      for (const r of U.roues || []) {
        r.rotation.z -= (v.v * dt) / (r.userData.rayon || 0.32);
        if (r.userData.dirige && r.parent) r.parent.rotation.y = braque;
      }
      const c = Math.abs(v.virage || 0) > 0.035 && v.v < 12 && performance.now() % 800 < 400 ? Math.sign(v.virage) : 0;
      U.feux?.({ stop: v.a < -0.6 || v.v < 0.3 ? 1 : 0, gauche: c > 0 ? 1 : 0, droite: c < 0 ? 1 : 0 });
      return true;
    },
  };
}
