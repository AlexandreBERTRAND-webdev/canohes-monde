// Domaine Lointain et ciel : ce que vaut la carte graphique. Temps réel de chaque image quand le navigateur le donne, et petit essai au démarrage pour choisir le niveau de qualité.
import * as THREE from 'three';

/** Temps passé par la carte graphique sur une image, en ms (médiane des dernières). Rend null quand le navigateur ne sait pas le mesurer (Safari). */
export function chrono(gl) {
  const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  if (!ext) return null;
  const attente = [],
    libres = [],
    L = [];
  let image = 0,
    ouverte = null;
  return {
    debut() {
      if (image++ % 3 || attente.length > 3) return;
      ouverte = libres.pop() || gl.createQuery();
      gl.beginQuery(ext.TIME_ELAPSED_EXT, ouverte);
    },
    fin() {
      if (ouverte) {
        gl.endQuery(ext.TIME_ELAPSED_EXT);
        attente.push(ouverte);
        ouverte = null;
      }
      while (attente.length && gl.getQueryParameter(attente[0], gl.QUERY_RESULT_AVAILABLE)) {
        const q = attente.shift(),
          ms = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6;
        libres.push(q);
        if (gl.getParameter(ext.GPU_DISJOINT_EXT) || !(ms > 0)) continue;
        L.push(ms);
        if (L.length > 15) L.shift();
      }
    },
    ms: () => (L.length < 6 ? null : [...L].sort((a, b) => a - b)[L.length >> 1]),
    oublie() {
      L.length = 0;
    },
  };
}

const LOURD = /* glsl */ `
varying vec2 vUv; uniform float uK;
void main() {
  vec3 p = vec3(vUv * 7., uK), s = vec3(0.);
  for (int i = 0; i < 24; i++) { p = abs(sin(p.yzx * 1.7 + p) * 1.3 - .6 * cos(p.zxy)); s += p * p * .04; }
  gl_FragColor = vec4(s, 1.);
}`;
/** Durée, en ms, d'un dessin lourd de 1024 x 1024 répété dix fois : environ 1 à 3 pour une bonne carte, 15 à 40 pour une puce intégrée. */
export function essaie(r) {
  const gl = r.getContext(),
    rt = new THREE.WebGLRenderTarget(1024, 1024, { depthBuffer: false }),
    m = new THREE.ShaderMaterial({
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: LOURD,
      uniforms: { uK: { value: 0 } },
      depthTest: false,
      depthWrite: false,
    }),
    o = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m),
    scene = new THREE.Scene(),
    cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1),
    un = new Uint8Array(4);
  o.frustumCulled = false;
  scene.add(o);
  const passe = n => {
    const t = performance.now();
    for (let i = 0; i < n; i++) {
      m.uniforms.uK.value = i * 0.1;
      r.render(scene, cam);
    }
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, un); // attend la fin du travail
    return performance.now() - t;
  };
  r.setRenderTarget(rt);
  const premier = passe(1); // compilation comprise
  const ms = premier > 400 ? premier * 5 : Math.min(passe(10), passe(10));
  r.setRenderTarget(null);
  rt.dispose();
  m.dispose();
  o.geometry.dispose();
  return ms;
}
