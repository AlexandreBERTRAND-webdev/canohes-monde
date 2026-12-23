// Dessin du trafic, en trois niveaux : le modèle complet (vernis, vitres, roues qui tournent) pour quelques véhicules tout proches ;
// une maille instanciée soignée à moyenne distance ; une maille légère plus loin. Seul ce qui est dans l'image est dessiné.
// Les feux stop et les clignotants sont des halos communs à tous (un seul appel de dessin), visibles de loin.
import * as THREE from 'three';
import { matiere, vehicule } from './formes.js';
import { ombrePropre } from '../rendu/ombres.js';

const HAUT = { bus: 3.1, camion: 3.4, pompiers: 3.2, camionnette: 2.4, tracteur: 2.9 };
/**
 * Véhicules qui bouchent la vue : la caméra est dedans, ou ils sont collés entre elle et la voiture du joueur (camion arrêté juste derrière lui).
 * On ne les dessine pas, comme dans les jeux de conduite : l'enfant voit toujours sa voiture.
 */
function creeGene(J) {
  const S = J.joueur;
  let O = null;
  return {
    cadre() {
      O = J.camera && S.mode === 'voiture' && /poursuite|aile/.test(J.vue?.nom || '') ? J.monde.deScene(J.camera.position) : null;
      if (O && Math.hypot(O[0] - S.x, O[1] - S.y) > 40) O = null;
    },
    gene(v) {
      if (!O || Math.abs(v.x - O[0]) + Math.abs(v.y - O[1]) > 30) return false;
      const c = Math.cos(v.cap),
        s = Math.sin(v.cap),
        P = [O[0] - v.x, O[1] - v.y],
        D = [S.x - O[0], S.y - O[1]],
        // trajet du regard, de la caméra au milieu de la voiture, dans le repère du véhicule : traverse-t-il sa boîte ?
        o = [P[0] * c + P[1] * s, P[1] * c - P[0] * s, O[2] - v.z],
        d = [D[0] * c + D[1] * s, D[1] * c - D[0] * s, S.z + 0.7 - O[2]],
        h = (HAUT[v.genre.id] || 1.5) * (v.taille?.[1] || 1),
        lo = [-v.long / 2 - 0.5, -v.larg / 2 - 0.4, -1],
        hi = [v.long / 2 + 0.5, v.larg / 2 + 0.4, h + 0.35];
      let a = 0,
        b = 0.85;
      for (let i = 0; i < 3; i++) {
        if (Math.abs(d[i]) < 1e-6) {
          if (o[i] < lo[i] || o[i] > hi[i]) return false;
          continue;
        }
        const u = (lo[i] - o[i]) / d[i],
          w = (hi[i] - o[i]) / d[i];
        a = Math.max(a, Math.min(u, w));
        b = Math.min(b, Math.max(u, w));
        if (a > b) return false;
      }
      return true;
    },
  };
}

export function creeAffichage(J, genres, places, vue) {
  const lots = new Map(),
    m = new THREE.Matrix4(),
    e = new THREE.Euler(0, 0, 0, 'YZX'),
    q = new THREE.Quaternion(),
    ech = new THREE.Vector3(1, 1, 1),
    p = new THREE.Vector3(),
    PRES = J.qualite.tactile ? 42 : 75; // au-delà, la maille légère suffit

  function lot(id, loin) {
    const cle = id + (loin ? '-loin' : '');
    if (lots.has(cle)) return lots.get(cle);
    let geo = null,
      mat = null;
    const M = J.modeles;
    if (M && M.geometrieLegere && (!M.ids || M.ids.includes(id)))
      try {
        const r = M.geometrieLegere(id, loin ? 'leger' : undefined);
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
    o.name = 'trafic ' + cle;
    o.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    o.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(places * 3).fill(1), 3);
    o.instanceColor.setUsage(THREE.DynamicDrawUsage);
    o.frustumCulled = false; // le tri se fait véhicule par véhicule
    o.castShadow = J.qualite.ombres && !loin;
    ombrePropre(o);
    o.receiveShadow = false;
    o.count = 0;
    o.visible = false;
    J.scene.add(o);
    lots.set(cle, o);
    return o;
  }
  const vueLibre = creeGene(J),
    proches = creeProches(J, vue),
    halos = creeHalos(J, vue);
  return {
    maj(V, dt) {
      for (const o of lots.values()) o.count = 0;
      halos.debut();
      vueLibre.cadre();
      proches.choisit(V);
      for (const v of V) {
        if (v.z === undefined || !vue.dans(v.x, v.y, v.z, v.long / 2 + 7) || vueLibre.gene(v)) {
          proches.cache(v);
          continue;
        }
        halos.pose(v);
        if (proches.dessine(v, dt)) continue;
        const o = lot(v.genre.id, vue.distance(v.x, v.y) > PRES),
          i = o.count;
        if (i >= places) continue;
        o.count++;
        J.monde.versScene(v.x, v.y, v.z, p);
        e.set(0, v.cap, v.tangage);
        q.setFromEuler(e);
        m.compose(p, q, v.taille ? ech.fromArray(v.taille) : ech.set(1, 1, 1));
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
      halos.fin();
    },
  };
}

// ── feux stop, clignotants, et feux de position la nuit ──
const STOP = new THREE.Color(1.5, 0.06, 0.03),
  VEILLEUSE = new THREE.Color(0.55, 0.02, 0.01),
  AMBRE = new THREE.Color(1.6, 0.62, 0.02),
  PHARE = new THREE.Color(1.5, 1.4, 1.15);
const HAUTEUR = { bus: 0.95, camion: 0.95, pompiers: 1.0, camionnette: 0.95, moto: 0.75, tracteur: 1.1 };
/** Freine-t-il, ou attend-il ? Une voiture garée est éteinte. */
export const freine = v => !v.place?.immobile && (v.a < -0.7 || v.v < 0.3);
export const clignotantAllume = v => (v.cligno && performance.now() % 760 < 420 ? v.cligno : 0);

function halo() {
  if (typeof document === 'undefined') return null; // essais dans Node
  const c = document.createElement('canvas'),
    k = (c.width = c.height = 64) && c.getContext('2d'),
    g = k.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.28, 'rgba(255,255,255,0.85)');
  g.addColorStop(0.5, 'rgba(255,255,255,0.22)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  k.fillStyle = g;
  k.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
function creeHalos(J, vue) {
  const MAX = 160,
    mat = new THREE.MeshBasicMaterial({ map: halo(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }),
    o = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), mat, MAX),
    m = new THREE.Matrix4(),
    p = new THREE.Vector3(),
    ech = new THREE.Vector3(),
    face = new THREE.Quaternion();
  o.name = 'feux du trafic';
  o.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  o.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3).fill(1), 3);
  o.instanceColor.setUsage(THREE.DynamicDrawUsage);
  o.frustumCulled = false;
  o.renderOrder = 5;
  o.count = 0;
  o.visible = false;
  J.scene.add(o);
  let nuit = false;
  /** Un halo à l'avant (1) ou à l'arrière (-1), du côté gauche (1) ou droit (-1), seulement si l'oeil est de ce côté. */
  function un(v, bout, cote, couleur, taille) {
    if (o.count >= MAX) return;
    const c = Math.cos(v.cap),
      s = Math.sin(v.cap),
      a = bout * (v.long / 2 + 0.06),
      b = v.genre.id === 'moto' ? 0 : cote * (v.larg / 2 - 0.24),
      h = (HAUTEUR[v.genre.id] || 0.8) + a * Math.sin(v.tangage || 0);
    J.monde.versScene(v.x + c * a - s * b, v.y + s * a + c * b, v.z + h, p);
    const d = vue.distance(v.x, v.y),
      t = taille * (1 + Math.min(2.6, d / 55));
    o.setMatrixAt(o.count, m.compose(p, face, ech.set(t, t, t)));
    o.setColorAt(o.count++, couleur);
  }
  return {
    debut() {
      o.count = 0;
      nuit = (J.lumiere?.nuit || 0) > 0.55;
      if (J.camera) face.copy(J.camera.quaternion);
    },
    pose(v) {
      const d = vue.distance(v.x, v.y);
      if (d > 260) return;
      const S = J.camera ? J.monde.deScene(J.camera.position) : [J.joueur.x, J.joueur.y],
        devant = (S[0] - v.x) * Math.cos(v.cap) + (S[1] - v.y) * Math.sin(v.cap) > 0,
        bout = devant ? 1 : -1,
        cligno = clignotantAllume(v);
      if (!devant && (freine(v) || nuit)) for (const c of [1, -1]) un(v, -1, c, freine(v) ? STOP : VEILLEUSE, freine(v) ? 0.42 : 0.3);
      if (devant && nuit && !v.place?.immobile) for (const c of [1, -1]) un(v, 1, c, PHARE, 0.55);
      if (cligno) un(v, bout, cligno, AMBRE, 0.4);
    },
    fin() {
      o.visible = o.count > 0;
      if (!o.count) return;
      o.instanceMatrix.needsUpdate = true;
      o.instanceColor.needsUpdate = true;
    },
  };
}

// ── modèles complets des véhicules les plus proches. Chaque modèle fabriqué (genre et couleur) est gardé et resservi ──
const COMPLETS = [0, 0, 3, 4],
  PORTEE = 40,
  RESERVE = 12;
function creeProches(J, vue) {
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
      m = { id: v.genre.id, couleur: v.couleur, G: J.modeles.fabrique(v.genre.id, v.genre.peint ? {} : { couleur: v.couleur }), pour: null };
      m.G.name = 'trafic complet ' + v.genre.id;
      m.G.rotation.order = 'YZX';
      J.scene.add(m.G);
      reserve.push(m);
    }
    m.pour = v;
    m.G.scale.fromArray(v.taille || [1, 1, 1]);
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
      const L = V.filter(v => v.z !== undefined && loin(v) < PORTEE + (v.complet ? 12 : 0) && vue.dans(v.x, v.y, v.z, v.long / 2 + 3)).sort(
        (a, b) => loin(a) - loin(b) - (a.complet ? 8 : 0) + (b.complet ? 8 : 0),
      );
      const pris = new Set(L.slice(0, nb));
      for (const v of V) if (v.complet && !pris.has(v)) range(v);
      for (const v of pris) v.complet ||= modele(v);
    },
    cache(v) {
      if (v.complet) v.complet.G.visible = false;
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
      const c = clignotantAllume(v);
      U.feux?.({ stop: freine(v) ? 1 : 0, gauche: c > 0 ? 1 : 0, droite: c < 0 ? 1 : 0 });
      return true;
    },
  };
}
