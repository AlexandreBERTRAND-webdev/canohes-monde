// Domaine Lointain et ciel : cumulus qui dérivent avec le vent. Une carte par nuage, mais six éclairages précalculés (voir outils/nuages.py) :
// le relief du nuage suit le soleil. Un seul appel de dessin par scène. Les nuages proches sont dans la scène proche (devant la terre vue d'avion), les autres au loin.
import * as THREE from 'three';
import { GLSL_BRUME, brume } from './brume.js';
import { balise } from '../noyau/images.js';

/** Risques 66 retire les nuages et leurs ombres au sol. Le jeu n'y touche pas. */
export const REGLAGES = { actifs: true };
const NB = [0, 14, 30, 42],
  COTE = 64000,
  RATIO = 176 / 320,
  VENT = [9, -3.5]; // m/s, vent de nord-ouest
const CARREAU = 2600; // ombres au sol : taille d'une tache, en m
const N = { geo: null, U: null, liste: [], meshes: [], suivant: 0 };

const VS = /* glsl */ `
attribute vec4 lieu; attribute vec4 forme; // position et taille ; case de la planche, miroir, opacité
uniform float uLimite; varying vec2 vUv2; varying vec4 vForme; varying vec3 vVers, vR, vH, vM;
void main() {
  vec3 vers = cameraPosition - lieu.xyz; float d = length(vers); vers /= d;
  bool proche = d < uLimite;
  #ifdef PROCHE
    bool garde = proche;
  #else
    bool garde = !proche;
  #endif
  vec3 r = normalize(cross(vec3(0., 1., 0.), vers)), h = normalize(mix(vec3(0., 1., 0.), cross(vers, r), .65));
  vec3 p = lieu.xyz + (r * position.x + h * (position.y + .15)) * vec3(lieu.w) * (garde ? 1. : 0.);
  // de très près le nuage s'efface en nappe ; à la verticale il n'a pas de vue juste, on l'efface aussi
  vForme = vec4(forme.xyz, forme.w * smoothstep(350., 1500., d) * (1. - smoothstep(.72, .93, abs(vers.y))));
  vUv2 = uv; vVers = vers; vR = r * (forme.z > .5 ? -1. : 1.); vH = h; vM = p - cameraPosition;
  gl_Position = garde && vForme.w > .003 ? projectionMatrix * viewMatrix * vec4(p, 1.) : vec4(2., 2., 2., 1.);
}`;
const FS = /* glsl */ `
uniform sampler2D tNuages; uniform vec3 uLum, uCoul, uHaut, uBas; varying vec2 vUv2; varying vec4 vForme; varying vec3 vVers, vR, vH, vM;
${GLSL_BRUME}
// une des trois bandes de la planche (voir outils/nuages.py), à la case de ce nuage ; on reste à l'écart des cases voisines
vec3 bande(float b, float flou) {
  // vu d'en haut, un cumulus n'a pas de dessous plat : sous un axe qui monte avec le regard, on relit ses bourgeons à l'envers
  float haut = smoothstep(.02, .28, vVers.y), axe = .13 + .20 * haut, y = vUv2.y > axe || haut < .1 ? vUv2.y : axe + (axe - vUv2.y) * 1.25 / haut;
  vec2 q = clamp(vec2(vForme.z > .5 ? 1. - vUv2.x : vUv2.x, y), .012, .988);
  return texture2D(tNuages, vec2((vForme.x + q.x) / 3., 1. - (b + (vForme.y + 1. - q.y) * .5) / 3.), flou).rgb;
}
void main() {
  vec2 bord = smoothstep(vec2(.012), vec2(.06, .05), min(vUv2, 1. - vUv2));
  vec3 A = bande(0., -.5), B = bande(1., -.5), A2 = bande(0., 3.5);
  float haut = smoothstep(.02, .28, vVers.y), relief = (A.r + A.g + A.b - A2.r - A2.g - A2.b) * .333;
  float a = bande(2., -.5).r * vForme.w * bord.x * bord.y;
  // vu d'en dessous, son vrai dessous ; il s'efface quand on monte à sa hauteur, puis laisse la place aux bourgeons relus à l'envers
  if (vUv2.y < .13 + .20 * haut) a *= haut < .1 ? 1. - smoothstep(0., .1, haut) : smoothstep(.12, .5, haut);
  if (a < .004) discard;                                     // après les lectures : un pixel écarté fausse le niveau de détail de ses voisins
  vec3 l = vec3(dot(uLum, vR), dot(uLum, vH), dot(uLum, vVers)), k = l * l;
  float dir = k.x * (l.x > 0. ? A.r : A.g) + k.y * (l.y > 0. ? A.b : B.r) + k.z * (l.z > 0. ? B.b : B.g);
  float face = max(-l.z, 0.); dir *= 1. + 1.6 * pow(face, 10.) * (1. - a);
  float moyen = (A.r + A.g + B.g + B.b) * .25;
  vec3 c = uCoul * dir * .52 + uHaut * (A.b * .34 + moyen * .16) + uBas * B.r * .30;
  c *= 1. - haut * (.26 + .16 * smoothstep(.34, .10, vUv2.y)) + relief * (.8 + 2.2 * haut);                // les bosses se détachent, même soleil dans le dos
  vec3 T, v = brumeVoile(vM, cameraPosition.y, T); c = c * T + v;
  gl_FragColor = vec4(c, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const lit = async url => Object.assign(new THREE.Texture(await balise(url)), { needsUpdate: true });

export async function init(J) {
  let t;
  try {
    t = await lit('ciel/cumulus.webp');
  } catch {
    console.warn('nuages absents');
    return;
  }
  t.anisotropy = 2;
  const geo = (N.geo = new THREE.InstancedBufferGeometry()),
    base = new THREE.PlaneGeometry(1, RATIO),
    max = NB[3];
  geo.index = base.index;
  geo.setAttribute('position', base.getAttribute('position'));
  geo.setAttribute('uv', base.getAttribute('uv'));
  geo.setAttribute('lieu', new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('forme', new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage));
  const c = () => ({ value: new THREE.Color() });
  N.U = {
    tNuages: { value: t },
    uLum: { value: new THREE.Vector3(0, 1, 0) },
    uCoul: c(),
    uHaut: c(),
    uBas: c(),
    uLimite: { value: 4000 },
    uBrume: { value: brume },
  };
  for (const [scene, proche] of [
    [J.sceneLoin, false],
    [J.scene, true],
  ]) {
    const m = new THREE.ShaderMaterial({
      uniforms: N.U,
      vertexShader: VS,
      fragmentShader: FS,
      transparent: true,
      depthWrite: false,
      fog: false,
      defines: proche ? { PROCHE: '' } : {},
    });
    m.userData.partage = true;
    const o = new THREE.Mesh(geo, m);
    o.name = 'nuages';
    o.frustumCulled = false;
    o.renderOrder = 60;
    scene.add(o);
    N.meshes.push(o);
  }
  let g = 5;
  const al = () => (g = (g * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < max; i++) {
    const grand = al() ** 1.7;
    N.liste.push({
      x: al() * COTE,
      y: al() * COTE,
      z: 1500 + al() * 500 + grand * 250,
      l: 1100 + grand * 3000,
      i: Math.floor(al() * 6),
      miroir: al() > 0.5 ? 1 : 0,
      o: 0.72 + al() * 0.28,
    });
  }
  N.ordre = N.liste.map((_, i) => i);
}

export function lumiere(J, q) {
  if (!N.U) return;
  N.U.uLum.value.copy(q.direction);
  N.U.uCoul.value.copy(q.soleil).multiplyScalar(0.78);
  N.U.uHaut.value.copy(q.haut).multiplyScalar(1.25);
  N.U.uBas.value.setScalar((q.bas.r + q.bas.g + q.bas.b) / 3).lerp(q.bas, 0.4); // la terre chaude les rosirait
}

const tourne = (v, c) => ((((v - c + COTE / 2) % COTE) + COTE) % COTE) - COTE / 2; // le champ de nuages suit le joueur en se répétant

/** De combien relever un nuage pour qu'il passe au-dessus des montagnes au lieu de les couper : le relief est relu de temps en temps, le nuage monte en douceur. */
function monte(J, c, x, y, dt) {
  if (!J.lointain?.pret) return 0;
  const sol = J.lointain.solEn;
  const neuf = c.vu === undefined || Math.hypot(x - c.vu[0], y - c.vu[1]) > 9000; // passé de l'autre côté du champ : tout de suite à sa place
  if (neuf || Math.hypot(x - c.vu[0], y - c.vu[1]) > 150) {
    let h = 0;
    for (const [u, w] of [[0, 0], [0.45, 0], [-0.45, 0], [0, 0.45], [0, -0.45], [0.25, 0.25], [-0.25, -0.25]]) h = Math.max(h, sol(x + u * c.l, y + w * c.l) || 0);
    c.but = Math.max(0, h + 250 + c.l * 0.2 - c.z);
    c.vu = [x, y];
    if (neuf) c.haut = c.but;
  }
  c.haut += (c.but - c.haut) * Math.min(1, dt * 0.05);
  return c.haut;
}

/** Taches d'ombre au sol, au-dessus de 150 m seulement et sur ordinateur : au volant, elles éteindraient la rue sans qu'on voie pourquoi. */
function ombresAuSol(J, k) {
  const d = J.dirSoleil,
    F = J.monde.F,
    haut = Math.min(1, Math.max(0, ((J.joueur.hauteurSol || 0) - 150) / 350));
  const jour = Math.min(1, Math.max(0, (d.y - 0.12) / 0.2)) * (1 - (J.lumiere?.nuit || 0));
  brume[10] = J.qualite.niveau > 1 ? 0.6 * haut * jour * (J.options.tramontane ? 0.3 : 1) : 0;
  const x = F.x - VENT[0] * k + (d.x / d.y) * 1600,
    z = -F.y + VENT[1] * k + (d.z / d.y) * 1600;
  brume.set([(x / CARREAU) % 64, (z / CARREAU) % 64, CARREAU], 24);
}

export function maj(J, dt, t) {
  if (!REGLAGES.actifs) {
    brume[10] = 0;
    for (const o of N.meshes) o.visible = false;
    return;
  }
  ombresAuSol(J, t / 1000);
  if (!N.U) return;
  const n = J.options.tramontane ? Math.round(NB[J.qualite.niveau] * 0.25) : NB[J.qualite.niveau];
  for (const o of N.meshes) o.visible = n > 0;
  if (!n) return;
  const S = J.joueur,
    F = J.monde.F,
    P = N.geo.getAttribute('lieu'),
    Q = N.geo.getAttribute('forme'),
    k = t / 1000;
  N.U.uLimite.value = Math.max(1500, J.qualite.rayonLeger - 800);
  const lieux = N.liste
    .slice(0, n)
    .map(c => {
      const x = tourne(c.x + VENT[0] * k, S.x),
        y = tourne(c.y + VENT[1] * k, S.y);
      return {
        c,
        x: x + S.x - F.x,
        y: y + S.y - F.y,
        d: Math.hypot(x, y),
        bord: Math.min(1, (COTE / 2 - Math.max(Math.abs(x), Math.abs(y))) / 5000),
        z: c.z + monte(J, c, x + S.x, y + S.y, dt),
      };
    })
    .sort((a, b) => b.d - a.d); // du plus loin au plus près
  lieux.forEach((q, i) => {
    P.setXYZW(i, q.x, q.z, -q.y, q.c.l);
    Q.setXYZW(i, q.c.i % 3, Math.floor(q.c.i / 3), q.c.miroir, q.c.o * q.bord);
  });
  N.geo.instanceCount = n;
  P.needsUpdate = Q.needsUpdate = true;
}
