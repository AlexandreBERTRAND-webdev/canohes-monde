// Domaine Lointain et ciel : ciel physique, soleil, lune, étoiles, voile de nuages, heure du jour, lumière et exposition assorties.
// J.heure (0..24), J.regleHeure(h), J.dirSoleil (direction de la lumière principale : soleil, puis lune la nuit), J.envCiel (reflets), J.lumiere.
import * as THREE from 'three';
import { NA, NE, RAYLEIGH, ajusteHorizon, calcule, soleil } from './atmosphere.js';
import { brume } from './brume.js';
import * as nuages from './nuages.js';

const HEURE = 10; // matinée d'été : soleil à 37 degrés, ombres longues, lumière dorée, Canigou éclairé de face depuis la plaine
const FORCE = 3.3; // éclairement du soleil hors atmosphère, pour peindre le ciel
const SOLEIL = 4.35; // le même pour éclairer le monde : plus fort, face à une lumière du ciel plus faible, d'où le contraste du Midi
const AMBIANCE = 0.78;
const CIEL = 3.4; // le ciel est rendu plus clair que la physique du modèle simple : l'oeil s'adapte
const BLANC = [1, 1.06, 1.15]; // balance des blancs du ciel
const DORE = [1.03, 1.03, 1.02]; // et du soleil : franchement chaud
const COUCHANT = [1.05, 0.9, 1.0]; // ciel du soir : l'orange plutôt que le jaune verdâtre
const POUSSIERES = { normal: 8.5e-6, tramontane: 2.2e-6 };
const LUNE = new THREE.Vector3(-0.42, 0.62, 0.45).normalize(); // au sud-ouest, assez haute

const lisse = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const mele = (a, b, t) => a + (b - a) * t;

/** Lumière de carte, pour Risques 66 : soleil haut et blanc, plus de lumière du ciel, peu de brume, ni disque ni voile de nuages. Le jeu n'y touche pas. */
export const REGLAGES = { neutre: false };
const NEUTRE = { heure: 11.5, soleil: 0.85, ciel: 1.75, brume: 0.35 };

const E = { but: HEURE, U: null, dome: null, pmrem: null, env: null, loin: null, hemi: null, hemiLoin: null, sceneEnv: null, dernier: 0 };

const VS = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  gl_Position = projectionMatrix * vec4(mat3(modelViewMatrix) * position, 1.);
  #ifdef USE_REVERSED_DEPTH_BUFFER
    gl_Position.z = 0.;
  #else
    gl_Position.z = gl_Position.w * .999999;
  #endif
}`;

const FS = /* glsl */ `
uniform sampler2D tCiel, tBruit; uniform vec3 uSoleil, uLune, uCoulSoleil, uCoulNuage, uOmbreNuage, uNuit, uSol; uniform vec2 uVent;
uniform float uDisque, uEtoiles, uPlonge, uEnv, uCouvert;
varying vec3 vDir;
const float PI_ = 3.14159265;
float hache(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
vec3 couleurCiel(vec3 d) {
  float el = asin(clamp(d.y, -1., 1.)) + uPlonge * (1. - smoothstep(0., .15, d.y));
  float c = dot(normalize(d.xz + 1e-6), normalize(uSoleil.xz + 1e-6)), az = acos(clamp(c, -1., 1.)) / PI_;
  vec2 q = vec2(az, sqrt(max(el, 0.) / (.5 * PI_)));
  return texture2D(tCiel, (q * vec2(${NA - 1}., ${NE - 1}.) + .5) / vec2(${NA}., ${NE}.)).rgb + uNuit * (1. + 1.6 * exp(-max(el, 0.) * 5.));
}
// étoiles : une par case d'une grille tournée, taille constante à l'écran
vec3 etoiles(vec3 d) {
  vec3 q = d * 140., i = floor(q);
  float h = hache(i);
  if (h < .965) return vec3(0.);
  vec3 c = i + .5 + (vec3(hache(i + 7.), hache(i + 13.), hache(i + 19.)) - .5) * .6;
  float r = length(normalize(c) * 140. - q), e = fract(h * 877.);
  return mix(vec3(1., .85, .7), vec3(.75, .87, 1.), fract(h * 331.)) * smoothstep(.16, .02, r) * (.25 + 2.2 * e * e * e);
}
// voile de cirrus et petits nuages très hauts : deux lectures d'un bruit répétable
float voile(vec2 p) {
  vec4 a = texture2D(tBruit, p * .11 + uVent);
  vec4 b = texture2D(tBruit, p * vec2(.37, .52) + uVent * 1.7 + a.xy * .10), c = texture2D(tBruit, p * vec2(1.3, 1.9) + uVent * 2.3 + b.zw * .06);
  return clamp((a.r * .55 + b.g * .32 + c.b * .16) * 1.02 + uCouvert, 0., 1.);
}
void main() {
  vec3 d = normalize(vDir), c = couleurCiel(d);
  float mu = dot(d, uSoleil), haut = smoothstep(.0, .13, d.y);
  if (uEtoiles > .01 && d.y > 0.) {
    c += etoiles(d) * uEtoiles * smoothstep(.02, .25, d.y);
    float m = dot(d, uLune); // lune : disque ombré, taches, halo
    c += vec3(.55, .68, .9) * uEtoiles * (.05 * exp((m - 1.) * 260.) + .012 * exp((m - 1.) * 18.));
    if (m > .9998) {
      vec3 g = normalize(cross(uLune, vec3(0., 1., 0.))), h = cross(g, uLune);
      vec2 q = vec2(dot(d, g), dot(d, h)) / .0165;
      float r = length(q), taches = texture2D(tBruit, q * .09 + .3).r * .7 + texture2D(tBruit, q * .23).g * .3;
      vec3 disque = vec3(1.25, 1.22, 1.1) * mix(.62, 1.05, smoothstep(.35, .62, taches)) * (.75 + .25 * sqrt(max(0., 1. - r * r)));
      c = mix(c, disque * uEtoiles, smoothstep(1., .94, r) * min(1., uEtoiles));
    }
  }
  if (d.y > .015) {
    float v = voile(d.xz / (d.y + .16)); v = smoothstep(.50, .86, v) * haut;
    float devant = pow(max(mu, 0.), 6.);
    vec3 n = mix(uOmbreNuage, uCoulNuage, .55 + .45 * v) + uCoulSoleil * devant * .55 * (1. - v * .6);
    c = mix(c, n, v * .62);
  }
  if (uEnv < .5) {
    float a = acos(clamp(mu, -1., 1.)); // disque et halo du soleil
    c += uCoulSoleil * (uDisque * smoothstep(.0085, .0062, a) * 26. + .85 * exp(-a * 42.) + .20 * exp(-a * 9.)) * smoothstep(-.02, .01, d.y);
  } else c = min(c, vec3(6.));
  c = mix(uEnv > .5 ? uSol : c, c, smoothstep(-.03, .0, d.y + uPlonge));
  gl_FragColor = vec4(c, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor.rgb += (hache(vec3(gl_FragCoord.xy, 1.)) - .5) / 255.; // tramage : pas de bandes dans le dégradé
}`;

/** Bruit répétable à quatre canaux, somme d'octaves de valeurs lissées. */
export function textureBruit(n = 256) {
  let g = 11;
  const al = () => (g = (g * 16807) % 2147483647) / 2147483647,
    d = new Uint8Array(n * n * 4);
  for (let k = 0; k < 4; k++) {
    const H = new Float32Array(n * n);
    let mn = 1e9,
      mx = -1e9;
    for (let o = 0, f = 4 + k * 2, a = 1; o < 5; o++, f *= 2, a *= 0.52) {
      const R = Float32Array.from({ length: f * f }, al),
        s = t => t * t * (3 - 2 * t);
      for (let j = 0; j < n; j++)
        for (let i = 0; i < n; i++) {
          const x = (i / n) * f,
            y = (j / n) * f,
            i0 = x | 0,
            j0 = y | 0,
            u = s(x - i0),
            v = s(y - j0),
            i1 = (i0 + 1) % f,
            j1 = (j0 + 1) % f;
          H[j * n + i] += a * ((R[j0 * f + i0] * (1 - u) + R[j0 * f + i1] * u) * (1 - v) + (R[j1 * f + i0] * (1 - u) + R[j1 * f + i1] * u) * v);
        }
    }
    for (const v of H) {
      mn = Math.min(mn, v);
      mx = Math.max(mx, v);
    }
    for (let i = 0; i < n * n; i++) d[i * 4 + k] = ((H[i] - mn) / (mx - mn)) * 255;
  }
  const t = new THREE.DataTexture(d, n, n);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  t.userData.partage = true;
  return t;
}

export async function init(J) {
  const tCiel = new THREE.DataTexture(new Uint16Array(NA * NE * 4), NA, NE, THREE.RGBAFormat, THREE.HalfFloatType);
  tCiel.minFilter = tCiel.magFilter = THREE.LinearFilter;
  J.bruit = textureBruit();
  const c = () => ({ value: new THREE.Color() }),
    v = () => ({ value: new THREE.Vector3(0, 1, 0) });
  const U = (E.U = {
    tCiel: { value: tCiel },
    tBruit: { value: J.bruit },
    uSoleil: v(),
    uLune: { value: LUNE },
    uCoulSoleil: c(),
    uCoulNuage: c(),
    uOmbreNuage: c(),
    uNuit: c(),
    uSol: c(),
    uVent: { value: new THREE.Vector2() },
    uDisque: { value: 1 },
    uEtoiles: { value: 0 },
    uPlonge: { value: 0 },
    uEnv: { value: 0 },
    uCouvert: { value: -0.02 },
  });
  const mat = new THREE.ShaderMaterial({ uniforms: U, vertexShader: VS, fragmentShader: FS, side: THREE.BackSide, depthWrite: false, fog: false });
  E.dome = new THREE.Mesh(new THREE.IcosahedronGeometry(10, 3), mat);
  E.dome.name = 'ciel';
  E.dome.frustumCulled = false;
  E.dome.renderOrder = 50; // après le relief : seulement là où il n'y a rien
  J.sceneLoin.add(E.dome);

  // lumières : la même dans les deux scènes
  E.hemi = new THREE.HemisphereLight();
  J.scene.add(E.hemi);
  E.loin = new THREE.DirectionalLight();
  E.hemiLoin = new THREE.HemisphereLight();
  J.sceneLoin.add(E.loin, E.loin.target, E.hemiLoin);

  E.pmrem = new THREE.PMREMGenerator(J.renderer);
  E.sceneEnv = new THREE.Scene();
  const matEnv = mat.clone();
  matEnv.uniforms = { ...U, uEnv: { value: 1 }, uPlonge: { value: 0 } };
  E.sceneEnv.add(new THREE.Mesh(E.dome.geometry, matEnv));

  await nuages.init(J);
  J.regleHeure = (h, direct = true) => {
    J.options.heure = E.but = ((h % 24) + 24) % 24;
    if (direct || !J.heure) pose(J, E.but, true);
  };
  J.bus.ecoute('option', ({ cle }) => {
    if (cle === 'tramontane') pose(J, J.heure, true);
  });
  const h = J.prm.has('heure') ? +J.prm.get('heure') : (J.options.heure ?? HEURE);
  const choisie = J.options.heure;
  J.regleHeure(h);
  J.options.heure = choisie ?? null; // l'heure par défaut n'est pas un choix du joueur
}

/** Applique une heure : ciel, soleil ou lune, lumière ambiante, brume, exposition, reflets. */
function pose(J, heure, reflets) {
  const neutre = REGLAGES.neutre;
  if (neutre) heure = NEUTRE.heure;
  J.heure = heure;
  const U = E.U,
    s = soleil(heure),
    deg = s.el * 57.2958,
    tram = !!J.options.tramontane,
    mie = tram ? POUSSIERES.tramontane : POUSSIERES.normal;
  const nuit = 1 - lisse(-9, 0.5, deg),
    jour = lisse(-7, 1.5, deg);
  U.uSoleil.value.set(Math.cos(s.el) * Math.cos(s.az), Math.sin(s.el), -Math.cos(s.el) * Math.sin(s.az));

  const r = calcule(Math.max(s.el, -0.6 / 57.3), mie),
    gain = FORCE * CIEL * jour,
    im = r.image;
  const soir = lisse(13, 1, deg),
    teinte = BLANC.map((v, k) => gain * v * mele(1, COUCHANT[k], soir));
  for (let i = 0; i < NA * NE; i++) for (let k = 0; k < 3; k++) im[i * 4 + k] *= teinte[k];
  const d = U.tCiel.value.image.data;
  for (let i = 0; i < im.length; i++) d[i] = THREE.DataUtils.toHalfFloat(im[i]);
  U.tCiel.value.needsUpdate = true;
  U.uNuit.value.setRGB(0.0075, 0.0135, 0.031).multiplyScalar(nuit);

  // lumière principale
  const sol = r.soleil.map((v, k) => v * DORE[k] * SOLEIL * lisse(-1.2, 2.5, deg)),
    lune = [0.17, 0.22, 0.32].map(v => v * lisse(1, -6, deg));
  if (neutre) sol.fill((sol[0] * 0.3 + sol[1] * 0.59 + sol[2] * 0.11) * NEUTRE.soleil);
  const deLune = lune[1] > sol[1];
  const coul = new THREE.Color(...(deLune ? lune : sol));
  J.dirSoleil.copy(deLune ? LUNE : U.uSoleil.value);
  if (J.dirSoleil.y < 0.07) {
    J.dirSoleil.y = 0.07;
    J.dirSoleil.normalize();
  }
  U.uCoulSoleil.value.setRGB(...sol.map(v => v / 3.8));
  U.uDisque.value = neutre ? 0 : lisse(-1.5, 0.5, deg);
  U.uCouvert.value = neutre ? -1 : -0.02;
  if (neutre) U.uCoulSoleil.value.setScalar(0);
  U.uEtoiles.value = lisse(0.55, 1, nuit);

  // ambiance : éclairement du ciel, un peu désaturé, et rebond chaud du sol
  const amb = r.ambiance.map((v, k) => v * gain * AMBIANCE * BLANC[k] + [0.03, 0.048, 0.092][k] * nuit * 1.5),
    l = amb[0] * 0.3 + amb[1] * 0.59 + amb[2] * 0.11;
  const haut = new THREE.Color(...amb.map(v => mele(v, l, 0.6))),
    reb = [0.31, 0.255, 0.185].map((a, k) => a * (sol[k] * Math.max(0.05, Math.sin(Math.max(0.05, s.el))) + amb[k] + lune[k] * 0.4));
  const bas = new THREE.Color(...reb);
  for (const [soleilL, hemi] of [
    [J.soleil, E.hemi],
    [E.loin, E.hemiLoin],
  ]) {
    soleilL.color.copy(coul);
    soleilL.intensity = 1;
    hemi.color.copy(haut);
    hemi.groundColor.copy(bas);
    hemi.intensity = neutre ? NEUTRE.ciel : 1.12;
  }
  E.loin.position.copy(J.dirSoleil);
  U.uCoulNuage.value.setRGB(...[0, 1, 2].map(k => sol[k] * 0.21 + amb[k] * 0.54 + lune[k] * 0.2));
  U.uOmbreNuage.value.setRGB(...[0, 1, 2].map(k => sol[k] * 0.078 + amb[k] * 0.59 + lune[k] * 0.1));
  U.uSol.value.copy(bas).multiplyScalar(0.32);

  regleBrume(J, im, mie, s, nuit);
  // sur tablette il n'y a pas d'accommodation de l'oeil (post.js) : la nuit y serait bien plus noire que sur ordinateur
  const simple = (J.qualite.finitions ?? J.qualite.niveau) < 2;
  J.renderer.toneMappingExposure = (simple ? 1.18 : 1.1) * mele(1, 1.9, lisse(20, 3, deg)) * mele(1, simple ? 1.5 : 1.12, nuit);
  J.lumiere = { heure, hauteur: deg, nuit, soleil: coul.clone(), haut: haut.clone(), bas: bas.clone(), direction: J.dirSoleil };
  nuages.lumiere(J, J.lumiere);
  if (reflets) refletsCiel(J);
  J.bus.emet('heure', J.lumiere);
}

function regleBrume(J, im, mie, s, nuit) {
  const [A, B, C] = ajusteHorizon(im),
    n = E.U.uNuit.value,
    voileNuit = [n.r, n.g, n.b].map(v => v * 2.6),
    h = Math.hypot(Math.cos(s.az), Math.sin(s.az));
  const air = REGLAGES.neutre ? NEUTRE.brume : 1;
  brume.set([...RAYLEIGH.map(v => v * air), 1], 0);
  brume.set([mie * 1.1 * air, 8000, 1500, 90], 4);
  brume.set([Math.cos(s.az) / h, -Math.sin(s.az) / h], 8);
  brume.set([...A.map((v, k) => v + voileNuit[k]), 0], 12);
  brume.set([...B, 0], 16);
  brume.set([...C, 0], 20);
  // couleur moyenne de l'horizon, pour les matières qui la lisent (reflet de l'eau)
  J.scene.fog.color.setRGB(...A.map((v, k) => Math.max(0, v + voileNuit[k] + C[k] * 0.12)));
  J.sceneLoin.fog.color.copy(J.scene.fog.color);
  if (nuit > 0.99) J.scene.fog.color.multiplyScalar(0.9);
}

function refletsCiel(J) {
  const avant = E.env,
    rt = J.renderer.getRenderTarget();
  E.env = E.pmrem.fromScene(E.sceneEnv, 0, 0.1, 100, { size: 256 });
  J.renderer.setRenderTarget(rt);
  E.env.texture.userData.partage = true;
  J.envCiel = E.env.texture;
  if (avant) setTimeout(() => avant.dispose(), 500); // le temps que chaque domaine prenne la nouvelle
}

/** Reprend la lumière après un changement de REGLAGES. */
export function refait(J) {
  pose(J, J.options.heure ?? HEURE, true);
}

export function maj(J, dt, t) {
  const U = E.U;
  U.uVent.value.x = (U.uVent.value.x + dt * 0.00035) % 1;
  U.uVent.value.y = (U.uVent.value.y + dt * 0.00012) % 1;
  // vu de haut, l'horizon descend sous l'horizontale
  U.uPlonge.value = Math.acos(Math.min(1, 6371e3 / (6371e3 + Math.max(0, J.camera.position.y)))) * 0.93;
  nuages.maj(J, dt, t);
}
