// Rendu : deux scènes (lointain puis proche), lumière, qualité. Version de départ ; domaine Lointain et ciel.
import * as THREE from 'three';
export function init(J) {
  const canvas = document.getElementById('gl'), q = J.qualite;
  const r = J.renderer = new THREE.WebGLRenderer({ canvas, antialias: q.niveau > 0, powerPreference: 'high-performance' });
  r.setPixelRatio(q.pixel); r.shadowMap.enabled = q.ombres; r.shadowMap.type = THREE.PCFSoftShadowMap; r.autoClear = false;
  J.scene = new THREE.Scene(); J.sceneLoin = new THREE.Scene(); J.scene.fog = new THREE.Fog(0xcfe0ec, 1500, q.rayonLeger * 1.1 + 2000); J.sceneLoin.background = new THREE.Color(0x9cc4e4);
  J.camera = new THREE.PerspectiveCamera(62, 1, 0.4, 16000); J.cameraLoin = new THREE.PerspectiveCamera(62, 1, 60, 200000);
  J.scene.add(new THREE.HemisphereLight(0xdfeeff, 0xb9a98c, 1.6)); const s = J.soleil = new THREE.DirectionalLight(0xfff1dc, 2.6); J.dirSoleil = new THREE.Vector3(-0.35, 0.75, 0.55).normalize(); s.castShadow = q.ombres;
  if (q.ombres) { s.shadow.mapSize.set(2048, 2048); Object.assign(s.shadow.camera, { left: -140, right: 140, top: 140, bottom: -140, near: 10, far: 1200 }); s.shadow.bias = -0.0006; s.shadow.normalBias = 0.5; } J.scene.add(s, s.target);
  const taille = () => { const w = innerWidth, h = innerHeight; r.setSize(w, h, false); for (const c of [J.camera, J.cameraLoin]) { c.aspect = w / h; c.fov = w < h ? 78 : 62; c.updateProjectionMatrix(); } }; addEventListener('resize', taille); taille();
}
export function rends(J) { const { renderer: r, camera: c, cameraLoin: l, soleil: s } = J, p = J.monde.versScene(J.joueur.x, J.joueur.y, J.joueur.z);
  const pas = 280 / 1024; p.x = Math.round(p.x / pas) * pas; p.z = Math.round(p.z / pas) * pas; s.target.position.copy(p); s.position.copy(p).addScaledVector(J.dirSoleil, 600);
  l.position.copy(c.position); l.quaternion.copy(c.quaternion); l.fov = c.fov; l.updateProjectionMatrix(); r.clear(); r.render(J.sceneLoin, l); r.clearDepth(); r.render(J.scene, c); }
