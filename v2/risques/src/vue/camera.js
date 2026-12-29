// Caméra de l'outil : libre à la souris, ou plans préparés autour de l'événement.
import * as THREE from 'three';
const borne = (v, a, b) => (v < a ? a : v > b ? b : v), rad = d => (d * Math.PI) / 180, tour = a => Math.atan2(Math.sin(a), Math.cos(a)), NORD = Math.PI / 2;
export const PLANS = {
  libre: 'Libre', ensemble: 'Vue d’ensemble', verticale: 'À la verticale', oblique: 'Oblique', rasante: 'Rasante', sol: 'Depuis le sol', front: 'Suit le front', orbite: 'Tour complet',
};
export const V = { x: 0, y: 0, z: null, d: 6000, a: NORD, e: rad(50), plan: 'libre', dedans: null };
const cible = new THREE.Vector3(), rayon = new THREE.Raycaster(), ndc = new THREE.Vector2(), point = new THREE.Vector3();
let J, vol = null, phase = 0;
/** scene : { x, y, taille, sujet: () => ({x, y, a, z}) } fixé par l'application. */
export const lieu = { x: 0, y: 0, taille: 8000, sujet: null };

/** Où doit être la caméra pour un plan donné. */
export function plan(nom, tSec = 0) {
  const s = lieu.sujet?.() || lieu, a = s.a ?? NORD, r = lieu.rue;
  return {
    ensemble: { x: lieu.x, y: lieu.y, d: lieu.taille * 1.05, a: NORD, e: rad(48) },
    verticale: { x: lieu.x, y: lieu.y, d: lieu.taille * 1.0, a: NORD, e: rad(88) },
    oblique: { x: s.x, y: s.y, d: 2600, a: a + 0.7, e: rad(32) },
    rasante: { x: s.x, y: s.y, d: 900, a, e: rad(11) },
    sol: r ? { x: r.x + Math.cos(r.a) * 60, y: r.y + Math.sin(r.a) * 60, d: 60, a: r.a, e: rad(5), oeil: 3.2 } : { x: s.x, y: s.y, d: 70, a: a + 2.2, e: rad(5), oeil: 3.2 },
    front: { x: s.x, y: s.y, d: 1500, a: a + 0.25, e: rad(24) },
    orbite: { x: s.x, y: s.y, d: 2200, a: NORD + tSec * 0.12, e: rad(30) },
  }[nom];
}
export function choisis(nom) {
  V.plan = nom;
  if (nom !== 'libre') vole(plan(nom, phase), 1.6);
}
export function vole(but, duree = 1.6) {
  const de = { x: V.x, y: V.y, d: V.d, a: V.a, e: V.e }, m = Math.hypot(but.x - de.x, but.y - de.y);
  vol = { de, a: { d: V.d, a: V.a, e: V.e, ...but }, t: 0, duree, haut: borne(m * 0.5, 0, 12000) };
}
export const va = (x, y, d = 1400) => { V.plan = 'libre'; vole({ x, y, d, e: rad(42), a: V.a }); };

function sousLeDoigt(px, py, w = innerWidth, h = innerHeight) {
  ndc.set((px / w) * 2 - 1, 1 - (py / h) * 2);
  rayon.setFromCamera(ndc, J.camera);
  const { origin: o, direction: r } = rayon.ray, M = J.monde;
  // marche le long du regard jusqu'au relief
  let t = 0, pas = Math.max(5, V.d / 60);
  for (let i = 0; i < 600; i++) {
    t += pas;
    const [x, y, z] = M.deScene(point.copy(r).multiplyScalar(t).add(o)), sol = Math.max(0, M.solEn(x, y) || 0);
    if (z <= sol) { if (pas < 2) return { x, y, z: sol }; t -= pas; pas /= 4; }
    else if (t > 60000) return null;
  }
  return null;
}
export const pointe = sousLeDoigt;

export function init(jeu, { clic }) {
  J = jeu;
  const c = J.renderer.domElement, D = new Map();
  let pince = null, bouge = 0;
  const libre = () => { vol = null; if (V.plan !== 'libre') { V.plan = 'libre'; J.bus.emet('plan', 'libre'); } };
  c.addEventListener('contextmenu', e => e.preventDefault());
  c.addEventListener('pointerdown', e => { D.set(e.pointerId, { x: e.clientX, y: e.clientY, tourne: e.button > 0 || e.ctrlKey || e.shiftKey }); c.setPointerCapture?.(e.pointerId); bouge = 0; pince = null; });
  c.addEventListener('pointermove', e => {
    const d = D.get(e.pointerId);
    if (!d) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    d.x = e.clientX; d.y = e.clientY; bouge += Math.abs(dx) + Math.abs(dy);
    if (bouge < 4) return;
    libre();
    if (D.size === 1) {
      if (d.tourne) { V.a = tour(V.a - dx * 0.006); V.e = borne(V.e + dy * 0.005, rad(3), rad(89)); }
      else { const m = (2 * V.d * Math.tan(rad(J.camera.fov) / 2)) / innerHeight, u = -dx * m, w = (dy * m) / Math.max(0.35, Math.sin(V.e)); V.x += Math.sin(V.a) * u + Math.cos(V.a) * w; V.y += -Math.cos(V.a) * u + Math.sin(V.a) * w; }
    } else {
      const [a, b] = [...D.values()], n = Math.hypot(b.x - a.x, b.y - a.y), g = Math.atan2(b.y - a.y, b.x - a.x);
      if (pince) { V.d = borne((V.d * pince.n) / Math.max(20, n), 40, 40000); V.a = tour(V.a + tour(g - pince.g)); V.e = borne(V.e + dy * 0.002, rad(3), rad(89)); }
      pince = { n, g };
    }
  });
  const fin = e => { const d = D.get(e.pointerId); if (!D.delete(e.pointerId)) return; pince = null; if (e.type === 'pointerup' && bouge < 6 && !d.tourne) { const p = sousLeDoigt(e.clientX, e.clientY); if (p) clic(p, e); } };
  for (const n of ['pointerup', 'pointercancel']) c.addEventListener(n, fin);
  c.addEventListener('wheel', e => { e.preventDefault(); libre(); V.d = borne(V.d * Math.exp(borne(e.deltaY * (e.deltaMode === 1 ? 33 : 1), -300, 300) * 0.0015), 40, 40000); }, { passive: false });
  addEventListener('keydown', e => {
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.ctrlKey || e.metaKey) return;
    const m = V.d * 0.06, k = { ArrowUp: [0, m], ArrowDown: [0, -m], ArrowLeft: [-m, 0], ArrowRight: [m, 0] }[e.code];
    if (k && e.target === c) { libre(); V.x += Math.sin(V.a) * k[0] + Math.cos(V.a) * k[1]; V.y += -Math.cos(V.a) * k[0] + Math.sin(V.a) * k[1]; e.preventDefault(); }
  });
}

/** Place J.camera selon un état { x, y, d, a, e, oeil }. eau(x, y) : cote de l'eau éventuelle. */
export function place(E, eau) {
  const M = J.monde, sol = Math.max(0, M.solEn(E.x, E.y) || 0), zc = E.z ?? sol, plat = E.d * Math.cos(E.e), cx = E.x - Math.cos(E.a) * plat, cy = E.y - Math.sin(E.a) * plat;
  const base = Math.max(M.solEn(cx, cy) || 0, eau?.(cx, cy) ?? -99, 0), cz = E.oeil ? base + E.oeil : Math.max(zc + E.d * Math.sin(E.e), base + 6);
  M.versScene(cx, cy, cz, J.camera.position);
  M.versScene(E.x, E.y, E.oeil ? Math.max(sol, eau?.(E.x, E.y) ?? -99) + 2 : zc, cible);
  J.camera.up.set(0, 1, 0);
  if (E.e > rad(86)) J.camera.up.set(Math.cos(E.a), 0, -Math.sin(E.a));
  J.camera.lookAt(cible);
  J.camera.updateMatrixWorld();
  return { h: cz - sol, sol };
}
export function maj(dt, eau) {
  phase += dt;
  if (vol) {
    vol.t = Math.min(1, vol.t + dt / vol.duree);
    const { de, a, t, haut } = vol, u = t * t * (3 - 2 * t);
    V.x = de.x + (a.x - de.x) * u; V.y = de.y + (a.y - de.y) * u;
    V.d = Math.exp(Math.log(de.d) + (Math.log(a.d) - Math.log(de.d)) * u) + Math.max(0, haut - Math.max(de.d, a.d)) * Math.sin(Math.PI * t);
    V.a = tour(de.a + tour(a.a - de.a) * u); V.e = de.e + (a.e - de.e) * u;
    if (t >= 1) vol = null;
  } else if (V.plan !== 'libre') {
    const p = plan(V.plan, phase), k = 1 - Math.exp(-1.2 * dt);
    V.x += (p.x - V.x) * k; V.y += (p.y - V.y) * k; V.d += (p.d - V.d) * k; V.a = tour(V.a + tour(p.a - V.a) * (V.plan === 'orbite' ? 1 : k)); V.e += (p.e - V.e) * k;
  }
  const sol = Math.max(0, J.monde.solEn(V.x, V.y) || 0);
  V.z = V.z === null ? sol : V.z + (sol - V.z) * (1 - Math.exp(-3 * dt));
  const r = place({ ...V, oeil: V.plan === 'sol' && !vol ? 3.2 : 0 }, eau);
  Object.assign(J.joueur, { x: V.x, y: V.y, z: r.sol, cap: V.a, hauteurSol: r.h });
}
export const temps = () => phase;
