// Domaine Routes : matériaux de la chaussée (enrobé, lignes peintes), du marquage posé, des trottoirs, des ouvrages et des voies ferrées.
// Les lignes longues sont dessinées ici à partir du code de marquage porté par chaque triangle (v2/generateur/routes_marquage.py) :
// elles restent nettes de près, ne scintillent pas de loin et ne coûtent aucun triangle.
import * as THREE from 'three';

const NB_MATIERES = 8;                                             // couches de textures/routes.jpg, voir MATIERE
const MATIERE = `
#define ENROBE 0.
#define GRAVE 1.
#define PIERRE 2.
#define HERBE 3.
#define TERRE 4.
#define BETON 5.
#define MOELLON 6.
#define DALLES 7.
`;

/** Charge l'image des matières (512 px chacune, empilées) dans une texture en couches, avec mipmaps. */
async function chargeMatieres(J) {
  const im = new Image(); im.src = 'textures/routes.jpg'; await im.decode();
  const n = J.qualite.niveau > 0 ? 512 : 256, c = document.createElement('canvas'); c.width = n; c.height = n * NB_MATIERES;
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0, n, n * NB_MATIERES);
  const t = new THREE.DataArrayTexture(new Uint8Array(g.getImageData(0, 0, n, n * NB_MATIERES).data.buffer), n, n, NB_MATIERES);
  Object.assign(t, { format: THREE.RGBAFormat, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, needsUpdate: true });
  t.anisotropy = Math.min(J.renderer.capabilities.getMaxAnisotropy(), J.qualite.tactile ? 4 : 8); t.userData = { partage: true };
  return t;
}

// ── morceaux de shader communs ──
// Loin de la caméra, la voirie est légèrement soulevée : le relief simplifié (mailles de 10 à 50 m) ne la recouvre pas.
const SOMMET_PROJETE = `#include <project_vertex>
  float loin = clamp((length(mvPosition.xyz) - 200.) * .0028, 0., 3.5);
  mvPosition.xyz += (viewMatrix * vec4(0., 1., 0., 0.)).xyz * loin;
  gl_Position = projectionMatrix * mvPosition;`;
const VAR_SOMMET = `uniform vec2 origine; attribute float sty; varying vec3 vMonde; varying vec2 vPlan; varying float vSty;`;
const VAR_FRAG = `precision highp sampler2DArray; uniform sampler2DArray matieres; varying vec3 vMonde; varying vec2 vPlan; varying float vSty; ${MATIERE}
  vec3 lin(vec3 c) { return pow(c, vec3(2.2)); }
  vec3 mat(float k, vec2 p) { return texture(matieres, vec3(p, k)).rgb; }
  float gris(float k, vec2 p) { return texture(matieres, vec3(p, k)).r * 2.; }                 // détail autour de 1
  float hach(vec2 p) { vec3 q = fract(p.xyx * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float bruit(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(hach(i), hach(i + vec2(1., 0.)), f.x), mix(hach(i + vec2(0., 1.)), hach(i + vec2(1., 1.)), f.x), f.y); }`;

// Le monde est recentré autour du joueur : on rend leur place aux grains et aux taches (modulo 10 km), sinon ils sauteraient.
const ORIGINE = { value: new THREE.Vector2() }, recale = F => ORIGINE.value.set(F.x % 10000 - 5000, 5000 - F.y % 10000);

/** Matériau standard dont l'aspect est calculé par `corps` : GLSL qui remplit `teinte` (sRGB), `rugosite`, `metal`, `lueur`
 *  et `bosse` (hauteur du grain en mètres, sert à incliner la normale de près). */
function materiau(J, cle, tex, { corps, fonctions = '', plat = false, options = {} }) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: !plat, roughness: .92, metalness: 0, ...options }), fin = J.qualite.niveau > 0;
  m.userData.partage = true; if (fin) m.defines.FIN = '';
  m.customProgramCacheKey = () => 'routes-' + cle + (fin ? '-fin' : '');
  m.onBeforeCompile = s => {
    s.uniforms.matieres = { value: tex }; s.uniforms.origine = ORIGINE;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + VAR_SOMMET)
      .replace('#include <uv_vertex>', '#include <uv_vertex>\n vPlan = uv / 64.; vSty = sty;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vMonde = (modelMatrix * vec4(position, 1.)).xyz + vec3(origine.x, 0., origine.y);')
      .replace('#include <project_vertex>', SOMMET_PROJETE);
    if (plat) s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0., 1., 0.);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + VAR_FRAG + fonctions)
      .replace('#include <color_fragment>', `vec3 teinte = vColor.rgb, lueur = vec3(0.); float rugosite = .92, metal = 0., bosse = 0.;
        { ${corps}
        }
        diffuseColor.rgb = lin(clamp(teinte, 0., 1.)); totalEmissiveRadiance += lueur;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = rugosite;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metal;')
      .replace('#include <normal_fragment_maps>', fin ? `{ float pres = 1. - clamp(length(vViewPosition) / 28., 0., 1.);                 // grain en relief, seulement de près
        if (pres > 0.) { vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1) * faceDirection;
          vec3 g = sign(det) * (dFdx(bosse) * r1 + dFdy(bosse) * r2) * pres; normal = normalize(abs(det) * normal - g); } }` : '');
  };
  return m;
}

// ── chaussée ──
const LIGNES = `
  // couverture d'une ligne de largeur l centrée en c, vue par un pixel de largeur a (jamais de scintillement)
  float trait(float x, float c, float l, float a) { float g = max(x - a * .5, c - l * .5), d = min(x + a * .5, c + l * .5); return clamp((d - g) / a, 0., 1.); }
  float cumul(float s, float plein, float per) { return floor(s / per) * plein + min(mod(s, per), plein); }
  // part peinte d'un trait discontinu : plein sur « plein » mètres, période « per »
  float tirets(float s, float plein, float per, float a) { return a > per ? plein / per : clamp((cumul(s + a * .5 + per, plein, per) - cumul(s - a * .5 + per, plein, per)) / a, 0., 1.); }
  float traces(float x, float c) { float d = abs(abs(x - c) - .8); return exp(-d * d * 12.); }`;

const CORPS_CHAUSSEE = `
  float code = floor(vSty + .5), axe = mod(code, 8.), rive = mod(floor(code / 8.), 8.), famille = floor(code / 64.);
  float x = vPlan.x, s = vPlan.y, demi = vColor.g * 20., t = vColor.r, sale = vColor.b;
  vec2 p = vMonde.xz;
  float loinP = clamp(length(vViewPosition) / 90., 0., 1.);
  float tache = bruit(p * .21) * .6 + bruit(p * .037) * .4, plaque = smoothstep(.62, .66, bruit(p * .062 + 7.3));
  if (famille > 1.5) {                                             // autres revêtements
    float g = mix(gris(GRAVE, p * .5), 1., loinP * .5); bosse = g * .008; rugosite = .97;
    if (axe < .5) teinte = mix(vec3(.60, .565, .50), vec3(.50, .46, .39), tache) * mix(.75, 1.12, g * .5);           // grave
    else if (axe < 1.5) { vec3 te = mat(TERRE, p * .25); teinte = te * mix(vec3(.92, .86, .78), vec3(.74, .67, .56), tache); }   // terre
    else if (axe < 2.5) teinte = mix(vec3(.47, .40, .37), vec3(.52, .47, .44), tache) * mix(.8, 1.15, gris(ENROBE, p * .5) * .5); // piste cyclable
    else teinte = vec3(.64, .63, .60) * mix(.85, 1.1, gris(BETON, p * .25) * .5);
    if (axe < 1.5 && demi < 5.) { float bande = exp(-pow(abs(x) / .42, 2.)), bordH = smoothstep(demi - .75, demi - .05, abs(x) + (bruit(p * 1.7) - .5) * .7);
      vec3 herbe = mat(HERBE, p * .5) * vec3(1.05, 1., .9); teinte = mix(teinte, herbe, bande * smoothstep(.35, .75, bruit(p * .9)) * .75); teinte = mix(teinte, herbe, bordH * .85); }
  } else {
    // enrobé : grain, réparations, usure, traces de roulement
    vec3 neuf = vec3(.262, .266, .272), vieux = vec3(.50, .49, .47);
    float gr = (gris(GRAVE, p * 1.1) - 1.) * (1. - min(1., loinP * 2.2)), grain = 1. + (gris(ENROBE, p * .37) - 1.) * .32 * (1. - min(1., loinP * 1.9)) + gr * .85 + .16 * smoothstep(.28, .5, gr);
    teinte = mix(neuf, vieux, clamp(t + (tache - .5) * .28 - plaque * .16 * step(.4, t), 0., 1.)) * grain;
    bosse = (1. + gr) * .0035; rugosite = .90 - .10 * plaque - .10 * tache;
    #ifdef FIN                                                     // vieilles routes : fissures en long et en travers, certaines colmatées au bitume
    if (t > .36 && demi < 19. && loinP < .6) { float pix = max(length(fwidth(p)) * .7, .002), zoneF = bruit(p * .07 + 11.), bout = smoothstep(0., 3., min(s, 52. - s));
      float cote = step(0., x) * 2. - 1., dl = abs(x - cote * demi * (.12 + .5 * hach(vec2(cote, floor(t * 60.)))) - (bruit(vec2(s * .45, cote * 5.)) - .5) * .7 - (bruit(vec2(s * 2.6, 9.)) - .5) * .13);
      float it = floor(s / 10.4), dt = abs(s - it * 10.4 - 2. - 6. * hach(vec2(it, 4.)) - (bruit(vec2(x * .9, it * 7.)) - .5) * .8 - (bruit(vec2(x * 4., it)) - .5) * .12);
      float dm = min(dl, dt), fine = clamp(.5 + (.006 - dm) / pix, 0., 1.) * min(1., .018 / pix) * smoothstep(.55, .66, zoneF), joint = clamp(.5 + (.024 - dm) / pix, 0., 1.) * smoothstep(.38, .32, zoneF);
      teinte = mix(teinte, vec3(.17), fine * .6 * bout); teinte = mix(teinte, vec3(.23, .23, .235), joint * .6 * bout); rugosite = mix(rugosite, .55, joint * .8 * bout); }
    #endif
    float centre = axe > 3.5 && axe < 4.5 ? demi * .5 : demi > 2.3 && axe < 4. ? demi * .5 : 0.;
    float tr = axe < 5. && demi < 19. ? traces(abs(x), centre) : 0.; teinte *= 1. - .10 * tr; rugosite -= .10 * tr; bosse *= 1. - .5 * tr;
    // bord sali, un peu de grave
    float b = smoothstep(.55, .0, demi - abs(x) + (bruit(p * 2.3) - .5) * .35); teinte = mix(teinte, vec3(.50, .47, .41), b * .35 * smoothstep(.6, 1., sale));
    // ── peinture ──
    float ax = max(fwidth(x), .004), as = max(fwidth(s), .004), pe = 0.;
    float T1 = tirets(s, 3., 13., as), T2 = tirets(s, 3., 6.5, as), T3 = tirets(s, 3., 13. / 3., as), T4 = tirets(s, 39., 52., as);
    if (axe > .5 && axe < 1.5) pe = trait(x, 0., .12, ax) * T1;
    else if (axe > 1.5 && axe < 2.5) pe = trait(x, 0., .12, ax) * T3;
    else if (axe > 2.5 && axe < 3.5) pe = trait(x, 0., .13, ax);
    else if (axe > 3.5 && axe < 4.5) pe = trait(x, 0., .14, ax) * T1;
    else if (axe > 4.5 && axe < 5.5) pe = trait(abs(x), demi / 3., .14, ax) * T1;
    else if (axe > 5.5) { pe = trait(x, demi - 4.5, .16, ax) * T1; if (axe > 6.5) pe = max(pe, trait(x, demi - 8., .16, ax) * T1); }
    float bau = axe > 5.5 ? demi - 1. - 3.5 * (axe - 4.) : 0.;                                   // bord droit des voies sur autoroute
    float rg = demi - .2, rd = -demi + .2;
    if (rive > .5 && rive < 1.5) pe = max(pe, trait(abs(x), rg, .16, ax) * T2);
    else if (rive > 1.5 && rive < 2.5) pe = max(pe, trait(x, rg, .16, ax) * T2);
    else if (rive > 2.5 && rive < 3.5) pe = max(pe, trait(x, rd, .16, ax) * T2);
    else if (rive > 3.5 && rive < 4.5) pe = max(pe, max(trait(x, demi - 1., .22, ax), trait(x, bau, .22, ax) * T4));
    else if (rive > 4.5) { float g = axe > 5.5 ? demi - 1. : demi - .25, d = axe > 5.5 ? bau : -demi + .25;
      if (rive < 6.5) pe = max(pe, trait(x, g, .18, ax)); if (rive < 5.5 || rive > 6.5) pe = max(pe, trait(x, d, .18, ax) * T2); }
    float usure = mix(.80 + .16 * smoothstep(.25, .6, gris(GRAVE, p * .9) * .5 + bruit(p * 1.3) * .35), .9, loinP);
    teinte = mix(teinte, vec3(.90, .90, .875), pe * usure); rugosite = mix(rugosite, .62, pe); bosse = mix(bosse, .0012 + bosse * .3, pe);
  }`;

const CORPS_MARQUAGE = `
  vec2 p = vMonde.xz; float usure = .74 + .24 * smoothstep(.2, .6, gris(GRAVE, p * .9) * .5 + bruit(p * 1.3) * .35);
  teinte = mix(vec3(.45, .45, .44), vColor.rgb, usure); rugosite = .62; bosse = gris(GRAVE, p * .9) * .001;`;

// ── trottoirs, bordures, murs, ouvrages : un style par matière ──
const CORPS_MATIERES = `
  float k = floor(vSty + .5); vec3 nw = (vec4(normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))), 0.) * viewMatrix).xyz; bool dessus = abs(nw.y) > .55;
  vec2 p = dessus ? vMonde.xz : abs(nw.x) > abs(nw.z) ? vec2(vMonde.z, vMonde.y) : vec2(vMonde.x, vMonde.y);
  float tache = bruit(p * .31) * .6 + bruit(p * .06) * .4, d = vPlan.x, loinP = clamp(length(vViewPosition) / 90., 0., 1.); vec3 c = vColor.rgb * 2.; rugosite = .93;
  if (k > 1.5 && k < 9.5 || k > 11.5 && k < 12.5 || k > 16.5 && k < 17.5) bosse = (k > 8.5 && k < 9.5 ? mat(PIERRE, p * .33).g : k > 11.5 && k < 12.5 ? mat(MOELLON, p * .4).g : k < 3.5 && k > 2.5 ? mat(HERBE, p * .5).g : gris(GRAVE, p * .5) * .5) * .03; else bosse = gris(BETON, p * .5) * .003;
  if (k < .5) teinte = vec3(.66, .655, .635) * mix(.86, 1.1, gris(BETON, p * .5) * .5);                                                     // bordure
  else if (k < 7.5) {
    if (k < 1.5) { vec3 beton = vec3(.63, .61, .575), enr = vec3(.44, .43, .42); float gr = (gris(GRAVE, p * 1.1) - 1.) * (1. - min(1., loinP * 2.5)); teinte = mix(enr, beton, smoothstep(.35, .5, bruit(vMonde.xz * .013 + 3.1))) * (1. + (gris(BETON, p * .25) - 1.) * .2 + gr * .55) * mix(.93, 1.05, tache); bosse = gr * .003; }
    else if (k < 2.5) teinte = vec3(.62, .565, .50) * mix(.80, 1.12, gris(DALLES, p * .8) * .5) * mix(.9, 1.06, tache);                      // pavés
    else if (k < 3.5) teinte = mix(mat(HERBE, p * .5), vec3(.47, .45, .30), .32) * mix(vec3(1.16, 1.08, .95), vec3(.86, .92, .84), tache);       // herbe un peu sèche
    else if (k < 4.5) teinte = vec3(.72, .69, .63) * mix(.7, 1.2, gris(GRAVE, p * .5) * .5);
    else if (k < 5.5) teinte = mat(TERRE, p * .25) * .8;
    else if (k < 6.5) teinte = vec3(.60, .59, .565) * mix(.85, 1.1, gris(BETON, p * .25) * .5);
    else teinte = mix(vec3(.43, .425, .415), vec3(.56, .54, .51), smoothstep(.4, .7, tache)) * mix(.86, 1.1, gris(ENROBE, p * .5) * .5);
    if (dessus && k > .5 && k < 6.5 && d < .5) { float aa = max(fwidth(d), .004), pierre = 1. - clamp((d - .15) / aa + .5, 0., 1.);          // pierre de bordure
      teinte = mix(teinte, vec3(.70, .695, .675) * mix(.88, 1.08, gris(BETON, p * .5) * .5), pierre); teinte *= 1. - .25 * trait(d, .16, .015, aa); }
  } else if (k < 8.5) {                                                                                                                    // accotement : grave puis herbe
    float g = gris(GRAVE, p * .5), e = smoothstep(.15, .85, d + (bruit(p * 1.9) - .5) * .8); vec3 herbe = mat(HERBE, p * .5) * mix(vec3(1.25, 1.12, .92), vec3(1.0, 1.0, .82), tache);
    herbe = mix(herbe, vColor.rgb * mix(.8, 1.15, gris(ENROBE, p * .5) * .5), mix(.45, .88, smoothstep(1.3, 3.2, d))); teinte = mix(vec3(.58, .545, .475) * mix(.72, 1.15, g * .5), herbe, dessus ? e : 1.); }
  else if (k < 9.5) teinte = mat(PIERRE, p * .33) * mix(.85, 1.08, tache);                                                                  // mur de soutènement
  else if (k < 10.5) { float m = gris(BETON, p * .5); teinte = vColor.rgb * mix(.90, 1.06, m * .5); metal = .65; rugosite = .42 + .16 * m * .5; }                        // métal galvanisé
  else if (k < 11.5) { float coul = dessus ? 0. : smoothstep(.45, .8, bruit(vec2(p.x * 1.7, p.y * .12))); teinte = c * .5 * mix(.84, 1.1, gris(BETON, p * .25) * .5) * (1. - .2 * coul) * mix(.9, 1.05, tache); }   // béton brut
  else if (k < 12.5) teinte = mat(MOELLON, p * .4) * c;                                                                                      // pierre de taille
  else if (k < 13.5) teinte = vColor.rgb * mix(.95, 1.03, tache), rugosite = .5;                                                             // peinture, tôle
  else if (k < 14.5) teinte = vColor.rgb * mix(.6, 1.15, bruit(p * .4)), rugosite = .08, metal = .3;                                           // vitre
  else if (k < 15.5) { teinte = vColor.rgb; lueur = lin(vColor.rgb) * .9; }                                                                 // lampe, feu
  else if (k < 16.5) teinte = mix(vec3(.95, .80, .10), vec3(.93), step(.5, fract((p.x + p.y) * .8)));                                        // îlot jaune et blanc
  else if (k < 17.5) { float g = gris(GRAVE, p * .5); teinte = mix(vec3(.55, .51, .46), vec3(.45, .40, .35), tache) * mix(.55, 1.25, g * .5); } // ballast
  else teinte = vColor.rgb;`;

// ── voie ferrée : uv = (latéral, abscisse) sur la plateforme, traverses dessinées ──
const CORPS_RAIL = `
  float k = floor(vSty + .5); vec2 p = vMonde.xz; float tache = bruit(p * .31) * .6 + bruit(p * .06) * .4;
  if (k < .5) { float g = gris(GRAVE, p * .5), aa = max(fwidth(vPlan.y), .004), x = abs(vPlan.x), demi = vColor.g * 20.;
    teinte = mix(vec3(.55, .51, .46), vec3(.43, .385, .34), tache) * mix(.5, 1.28, g * .5); bosse = g * .02;
    float tr = tirets(vPlan.y, .24, .6, aa) * (1. - clamp((x - demi) / max(fwidth(x), .004) + .5, 0., 1.)); vec3 bois = mix(vec3(.55, .54, .52), vec3(.36, .29, .23), vColor.r) * mix(.8, 1.12, gris(BETON, p * .5) * .5);
    teinte = mix(teinte, bois, tr * .92); teinte = mix(teinte, teinte * vec3(.72, .60, .52), exp(-pow((x - demi * .56) / .22, 2.)) * .6); }
  else if (k < 1.5) { teinte = vec3(.66, .66, .68); metal = .85; rugosite = .28; }                                                                                           // table de roulement polie
  else teinte = vec3(.36, .26, .20);                                                                                                        // rail rouillé`;

export async function init(J) {
  const [fx, fy] = J.monde.deScene({ x: 0, y: 0, z: 0 }); recale({ x: fx, y: fy }); J.bus.ecoute('origine', recale);
  const tex = await chargeMatieres(J), couche = (nom, o) => J.monde.couche(nom, o);
  const decale = n => ({ polygonOffset: true, polygonOffsetFactor: -n, polygonOffsetUnits: -2 * n });
  const tous = J.materiauxRoutes = [], fait = (...a) => { const m = materiau(...a); tous.push(m); return m; };
  couche('chaussee', { materiau: fait(J, 'chaussee', tex, { corps: CORPS_CHAUSSEE, fonctions: LIGNES, plat: true, options: decale(1) }), ombre: false, recoit: true, ordre: 1 });
  couche('marquage', { materiau: fait(J, 'marquage', tex, { corps: CORPS_MARQUAGE, fonctions: LIGNES, plat: true, options: { ...decale(3), depthWrite: false } }), ombre: false, recoit: true, ordre: 2 });
  const matieres = fait(J, 'matieres', tex, { corps: CORPS_MATIERES, fonctions: LIGNES, options: { side: THREE.DoubleSide } });
  couche('trottoir', { materiau: matieres, ombre: false, recoit: true, ordre: 1 });
  couche('ouvrage', { materiau: matieres, ombre: true, recoit: true, ordre: 0 });
  couche('rail', { materiau: fait(J, 'rail', tex, { corps: CORPS_RAIL, fonctions: LIGNES, options: decale(1) }), ombre: false, recoit: true, ordre: 1 });
}

// Portée d'affichage par couche, en m : au-delà, trottoirs et peinture font moins d'un pixel. [tablette, bureau]
const PORTEE = { trottoir: [700, 1500], marquage: [450, 1000], rail: [1500, 3000] };
let tour = 0;

/** Reflets du ciel dès que le domaine Lointain et ciel fournit J.envCiel (sinon scene.environment suffit), et portée des petites pièces. */
export function maj(J) {
  if (J.envCiel && !J.scene.environment && J.materiauxRoutes?.[0]?.envMap !== J.envCiel) for (const m of J.materiauxRoutes) { m.envMap = J.envCiel; m.needsUpdate = true; }
  if (tour++ % 20) return;
  const S = J.joueur, h = S.hauteurSol || 0, k = J.qualite.tactile ? 0 : 1;
  for (const b of J.monde.blocs.values()) { if (!b.pret) continue;
    if (!b.petites) b.petites = b.groupe.children.filter(o => PORTEE[o.name]).map(o => ({ o, x: b.x0 + o.position.x + o.scale.x / 2, y: b.y0 - o.position.z - o.scale.z / 2, r: Math.hypot(o.scale.x, o.scale.z) / 2, d: PORTEE[o.name][k] }));
    for (const q of b.petites) q.o.visible = Math.hypot(q.x - S.x, q.y - S.y, h) - q.r < q.d; }
}
