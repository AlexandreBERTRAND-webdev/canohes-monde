// Caméra : version de départ. Domaine Véhicules.
import * as THREE from 'three';
const v = new THREE.Vector3(); let cc = null;
export function maj(J, dt) { const S = J.joueur; if (cc === null) cc = S.cap; let d = Math.atan2(Math.sin(S.cap - cc), Math.cos(S.cap - cc)); cc += d * Math.min(1, dt * 3.5); const D = S.mode === 'avion' ? 22 : 9, x = S.x - Math.cos(cc) * D, y = S.y - Math.sin(cc) * D;
  J.monde.versScene(x, y, Math.max(S.z + (S.mode === 'avion' ? 6 : 3.4), J.monde.solEn(x, y) + 1.5), J.camera.position); J.monde.versScene(S.x + Math.cos(cc) * 6, S.y + Math.sin(cc) * 6, S.z + 1.2, v); J.camera.lookAt(v); }
