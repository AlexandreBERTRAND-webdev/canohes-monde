// Voiture : version de départ. Domaine Véhicules : à remplacer (physique, modèles, caméra, sons).
import * as THREE from 'three';
export function init(J) { const g = new THREE.Group(), m = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.2, 1.8), new THREE.MeshLambertMaterial({ color: 0xc8161f })); m.position.y = 0.8; g.add(m); g.rotation.order = 'YZX'; J.scene.add(g); J.voiture = g; }
export function maj(J, dt) { const S = J.joueur, e = J.entrees; if (S.mode !== 'voiture') return; S.dir += (e.dir - S.dir) * Math.min(1, dt * 5);
  S.v += (e.gaz * 8 - e.frein * (S.v > 0.5 ? 16 : 4) - S.v * 0.05) * dt; S.v = Math.max(-6, Math.min((J.options.vmax || 90) / 3.6, S.v)); S.cap += S.v / 2.6 * Math.tan(S.dir * 0.6 / (1 + Math.abs(S.v) * 0.08)) * dt;
  const x = S.x + Math.cos(S.cap) * S.v * dt, y = S.y + Math.sin(S.cap) * S.v * dt; if (!J.monde.obstacleEn(x, y, S.z)) { S.x = x; S.y = y; } else S.v *= -0.2;
  S.z = J.monde.hauteurEn(S.x, S.y, S.z); S.hauteurSol = 0; J.monde.versScene(S.x, S.y, S.z, J.voiture.position); J.voiture.rotation.set(0, S.cap, 0); }
