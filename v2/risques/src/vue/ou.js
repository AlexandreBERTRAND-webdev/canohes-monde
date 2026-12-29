// Où regarde-t-on ? En exploration, le point visé ; au volant ou en vol, le véhicule. Et comment y aller.
import * as THREE from 'three';
let J;
const rayon = new THREE.Raycaster(), ndc = new THREE.Vector2(), point = new THREE.Vector3(), rad = d => (d * Math.PI) / 180;
export const enVue = () => !!J.explore?.actif();
export const ici = () => (enVue() ? { x: J.explore.vue.x, y: J.explore.vue.y } : { x: J.joueur.x, y: J.joueur.y });
export const altitude = (x, y) => J.monde.solEn(x, y) || 0;

/** Point du relief sous un point de l'écran, ou null vers le ciel. */
export function pointe(px, py) {
  ndc.set((px / innerWidth) * 2 - 1, 1 - (py / innerHeight) * 2);
  rayon.setFromCamera(ndc, J.camera);
  const { origin: o, direction: r } = rayon.ray, M = J.monde;
  let t = 0, pas = Math.max(4, J.explore.vue.d / 60);
  for (let i = 0; i < 700; i++) {
    t += pas;
    const [x, y, z] = M.deScene(point.copy(r).multiplyScalar(t).add(o)), sol = Math.max(0, M.solEn(x, y) || 0);
    if (z <= sol) { if (pas < 1.5) return { x, y }; t -= pas; pas /= 4; } else if (t > 40000) return null;
  }
  return null;
}
/** Va voir un lieu : la caméra vole en exploration ; un véhicule est posé sur la route la plus proche. l : { x, y, a (cap du regard) }. */
export function vaVoir(l, { d = 420, e = 24 } = {}) {
  if (enVue()) J.explore.vole({ x: l.x, y: l.y, d, e: rad(e), a: l.a ?? J.explore.vue.a });
  else J.teleporte(l.x, l.y, l.a);
}
/** Un toucher court et immobile sur l'image, en exploration seulement. */
export function init(jeu) {
  J = jeu;
  const c = J.renderer.domElement; let bas = null, n = 0;
  c.addEventListener('pointerdown', e => { n++; bas = n === 1 && e.button === 0 ? { x: e.clientX, y: e.clientY, t: e.timeStamp } : null; });
  for (const nom of ['pointerup', 'pointercancel']) c.addEventListener(nom, e => {
    n = Math.max(0, n - 1);
    if (nom === 'pointerup' && bas && enVue() && e.timeStamp - bas.t < 450 && Math.hypot(e.clientX - bas.x, e.clientY - bas.y) < 9) { const p = pointe(e.clientX, e.clientY); if (p) J.bus.emet('toucher', p); }
    bas = null;
  });
}
