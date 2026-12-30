// Habille TOUTES les matières (sol, routes, façades, arbres, lointain) avec le résultat d'un calcul : zones colorées par classe, terrain brûlé, front de feu.
// On ajoute un morceau au shader commun, après brume.js et avant toute matière. Une seule texture : les appareils n'en acceptent que seize à la fois.
import * as THREE from 'three';
import '../../../jeu/src/rendu/brume.js';

/* 0 : coin (x, z) dans le repère de la scène, 1 / largeur, 1 / hauteur ; 1 : colonnes, lignes, force des couleurs, mode (0 rien, 1 classes, 2 terrain brûlé, 3 classes après une heure d'arrivée, 4 avance du feu) ;
   2 : heure du calcul (h), durée de braise (h), points d'écran par point de page, largeur d'un point d'écran à un mètre ; 3 et suivantes : couleur et opacité de chaque classe */
export const NC = 12;
export const calque = new Float32Array((3 + NC) * 4);
const vide = new THREE.DataTexture(new Uint16Array(4), 1, 1, THREE.RGBAFormat, THREE.HalfFloatType);
vide.needsUpdate = true;
const T = vide;
T.magFilter = T.minFilter = THREE.LinearFilter;
T.clone = () => T; // three recopie les textures d'une matière à l'autre : ici toutes lisent la même
const uCalque = { value: calque },
  uDonnees = { value: T };
for (const s of Object.values(THREE.ShaderLib)) if (s.uniforms) Object.assign(s.uniforms, { uCalque, uDonnees });
Object.assign(THREE.UniformsLib.fog, { uCalque, uDonnees });

const C = THREE.ShaderChunk;
C.fog_pars_fragment = C.fog_pars_fragment.replace(
  '#ifdef USE_FOG',
  `#ifdef USE_FOG
  uniform vec4 uCalque[${3 + NC}];
  uniform highp sampler2D uDonnees;`,
) .replace(/#endif\s*$/, `
  bool caseCalque(out vec2 p) {
    p = ((vec4(vBrume, 0.) * viewMatrix).xz + cameraPosition.xz - uCalque[0].xy) * uCalque[0].zw;
    return p.x > 0. && p.y > 0. && p.x < 1. && p.y < 1.;
  }
  // terrain brûlé : dans la matière, donc sous la brume
  vec3 metCalque(vec3 c) {
    vec2 p;
    if (abs(uCalque[1].w - 2.) > .5 || !caseCalque(p)) return c;
    vec4 d = texture2D(uDonnees, p); // r = heure d'arrivée (h), g = intensité (0 à 1)
    vec2 bruit = (vec4(vBrume, 0.) * viewMatrix).xz + cameraPosition.xz;
    float age = uCalque[2].x - d.r + .02 * sin(bruit.x * .31) * sin(bruit.y * .27);
    if (d.a < .5 || age < 0.) return c;
    float l = dot(c, vec3(.2126, .7152, .0722)), braise = exp(-age / uCalque[2].y);
    vec3 brule = mix(vec3(.018, .016, .015), vec3(.09, .08, .075), clamp(l * 2., 0., 1.));
    c = mix(c, brule, smoothstep(0., .03, age) * .93);
    float grain = .5 + .5 * sin(bruit.x * 1.7 + sin(bruit.y * .9) * 2.) * sin(bruit.y * 1.3);
    grain = mix(grain * grain, .4, smoothstep(150., 900., length(vBrume)));
    return c + vec3(3.2, .75, .08) * braise * braise * (.25 + .75 * grain) * (.35 + d.g) * mix(.35, 1., smoothstep(100., 900., length(vBrume)));
  }
  // avance du feu, en trois signes qui tiennent en noir et blanc : aplat sombre, bande claire, hachures. r = heure d'arrivée (h) fois a, a = le feu y passe
  float ageFeu(vec4 d) { return d.a < .5 ? -99. : uCalque[2].x - d.r / d.a; }
  vec3 metFront(vec3 c, vec2 p) {
    float age = ageFeu(texture2D(uDonnees, p));
    if (age < -1.) return c;
    float gris = dot(c, vec3(.2126, .7152, .0722));
    if (age < 0.) return mod(gl_FragCoord.x + gl_FragCoord.y, 11. * uCalque[2].z) < 4. * uCalque[2].z ? vec3(.26, .006, .006) : mix(c, vec3(1., .87, .67), .6);
    bool front = age < .17; // dix minutes
    vec2 e = length(vBrume) * uCalque[2].w * uCalque[2].z * 5. * abs(uCalque[0].zw); // au moins cinq points de large, vu de près comme de loin
    for (int i = 0; i < 8; i++) { float s = float(i) * .7854, v = ageFeu(texture2D(uDonnees, p + e * vec2(cos(s), sin(s)))); if (v < 0. && v > -1.) front = true; }
    return front ? vec3(1., .3, .02) : mix(vec3(.035, .03, .028), vec3(gris), .12);
  }
  // classes : par-dessus la brume, pour que la couleur de la carte reste celle de la légende
  vec3 metClasse(vec3 c) {
    vec2 p;
    if (uCalque[1].w < .5 || abs(uCalque[1].w - 2.) < .5 || !caseCalque(p)) return c;
    if (uCalque[1].w > 3.5) return metFront(c, p);
    vec4 d = texelFetch(uDonnees, ivec2(p * uCalque[1].xy), 0);
    if (uCalque[1].w > 2.5 && d.r > uCalque[2].x) return c; // l'onde n'est pas encore passée
    int k = int(d.b + .5);
    if (k <= 0 || k >= ${NC}) return c;
    vec4 q = uCalque[3 + k];
    return mix(c, q.rgb * (.6 + .8 * sqrt(max(dot(c, vec3(.2126, .7152, .0722)), 0.))), q.a * uCalque[1].z);
  }
#endif
`);
C.tonemapping_fragment = C.tonemapping_fragment.replace('gl_FragColor.rgb = metBrume(borneEclat(gl_FragColor.rgb));', 'gl_FragColor.rgb = metClasse(metBrume(borneEclat(metCalque(gl_FragColor.rgb))));');

let cadre = null;
/** D : domaine { x0, y0, nx, ny, dx } ; remplis(sortie Float32 RGBA, k) écrit chaque case. */
export function pose(D, mode, remplis) {
  const N = D.nx * D.ny;
  if (T.image.width !== D.nx || T.image.height !== D.ny) {
    T.dispose();
    T.image = { data: new Uint16Array(N * 4), width: D.nx, height: D.ny };
  }
  const a = T.image.data,
    v = [0, 0, 0, 0],
    H = THREE.DataUtils.toHalfFloat;
  for (let k = 0; k < N; k++) {
    v[0] = v[1] = v[2] = v[3] = 0;
    remplis(v, k);
    for (let c = 0; c < 4; c++) a[k * 4 + c] = v[c] ? H(Math.min(60000, v[c])) : 0;
  }
  T.needsUpdate = true;
  cadre = D;
  calque.set([D.nx, D.ny, 1, mode], 4);
}
export const efface = () => { calque[7] = 0; };
export const force = f => { calque[6] = f; };
export const heure = (h, braise = 0.14) => { calque[8] = h; calque[9] = braise; };
const teinte = new THREE.Color();
/** couleurs : [[hexa, opacité], ...], classe 1 en premier. */
export function palette(couleurs) {
  couleurs.forEach(([c, a], i) => { teinte.set(c); calque.set([teinte.r, teinte.g, teinte.b, a], (4 + i) * 4); });
}
/** L'origine de la scène suit la caméra : à appeler à chaque image. */
export function maj(J) {
  if (!cadre || !calque[7]) return;
  const p = J.monde.versScene(cadre.x0, cadre.y0, 0);
  // le nord est vers z négatif : hauteur négative, pour que la ligne 0 reste au sud
  calque.set([p.x, p.z, 1 / (cadre.nx * cadre.dx), -1 / (cadre.ny * cadre.dx)], 0);
  const h = J.renderer.domElement.height; calque[10] = h / innerHeight; calque[11] = (2 * Math.tan((J.camera.fov * Math.PI) / 360)) / h;
}
