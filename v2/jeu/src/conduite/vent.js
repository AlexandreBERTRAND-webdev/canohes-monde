// Traits de vent des allures rapides : une quarantaine de filets clairs, très fins, qui filent du point de fuite vers les bords de l'image.
// Rien au-dessous de 130 km/h, discrets à 200, bien présents à 400. Un seul appel de dessin, posé dans le repère de la caméra : la voiture et le sol passent devant.
// Coupés si l'appareil demande moins d'animations, en tunnel, et hors du pilote automatique rapide.
import * as THREE from 'three';

const borne = (v, a, b) => (v < a ? a : v > b ? b : v),
  calme = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches,
  LOIN = 90; // m : là où les filets naissent
let filets = null,
  parcours = 0,
  force = 0;

function cree(J) {
  const n = J.qualite.niveau > 1 ? 46 : 28,
    g = new THREE.InstancedBufferGeometry(),
    lieu = new Float32Array(n * 4);
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3)); // x : côté du trait, y : le long du trait
  g.setIndex([0, 1, 2, 0, 2, 3]);
  for (let i = 0; i < n; i++) {
    const a = (i * 2.399963) % (2 * Math.PI), // angle d'or : aucun paquet
      r = 3.4 + 5.6 * ((i * 0.618034) % 1);
    lieu.set([Math.cos(a) * r * 1.25, Math.sin(a) * r * 0.8 + 0.9, (i * 0.754877) % 1, 0.55 + 0.45 * ((i * 0.569840) % 1)], i * 4);
  }
  g.setAttribute('lieu', new THREE.InstancedBufferAttribute(lieu, 4));
  g.instanceCount = n;
  const m = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: false,
    uniforms: { avance: { value: 0 }, longueur: { value: 4 }, force: { value: 0 }, jour: { value: 1 } },
    vertexShader: `
      attribute vec4 lieu; uniform float avance, longueur; varying float a;
      void main() {
        float z = -${LOIN}. + fract(lieu.z + avance) * ${LOIN - 3}., l = longueur * lieu.w;
        vec3 p = vec3(lieu.xy, min(z + position.y * l, -2.));
        p.xy += normalize(vec2(-lieu.y, lieu.x)) * position.x * (.008 + .0011 * -p.z); // un à deux pixels de large, de près comme de loin
        a = lieu.w * smoothstep(-${LOIN}., -55., z) * smoothstep(-3., -12., z) * (.25 + .75 * position.y);
        gl_Position = projectionMatrix * vec4(p, 1.);
      }`,
    fragmentShader: `
      uniform float force, jour; varying float a;
      void main() {
        gl_FragColor = vec4(vec3(1., 1., .98) * jour, a * force);
        #include <colorspace_fragment>
      }`,
  });
  filets = new THREE.Mesh(g, m);
  filets.name = 'vent';
  filets.frustumCulled = false;
  filets.renderOrder = 7;
  filets.visible = false;
  J.scene.add(filets);
}

/** Crée les filets, invisibles, pendant l'écran d'attente : leur shader est compilé avec les autres, pas au moment où la voiture prend de la vitesse. */
export const prepareVent = J => filets || calme || cree(J);

/** À chaque image, après la caméra (depuis hud.js). */
export function majVent(J, dt) {
  const S = J.joueur,
    v = Math.abs(S.v),
    vol = S.mode === 'avion',
    dehors = J.vue?.nom !== 'interieur' && S.z > J.monde.solEn(S.x, S.y) - 2.2,
    but = !calme && J.auto.actif && J.auto.rapide && dehors ? borne((v - (vol ? 70 : 36)) / (vol ? 130 : 60), 0, 1) : 0;
  force += borne(but - force, -dt / 0.7, dt / 1.2);
  if (force < 0.01) {
    if (filets) filets.visible = false;
    return;
  }
  if (!filets) cree(J);
  const U = filets.material.uniforms;
  parcours = (parcours + (dt * borne(v, 0, 140) * 0.85) / LOIN) % 1; // un peu moins vite que le sol : l'œil suit
  U.avance.value = parcours;
  U.longueur.value = 2.5 + v * 0.055;
  U.force.value = 0.5 * force * (3 - 2 * force) * force + 0.08 * force;
  U.jour.value = J.parc ? 1 - 0.75 * J.parc.nuit : 1;
  filets.visible = true;
}
