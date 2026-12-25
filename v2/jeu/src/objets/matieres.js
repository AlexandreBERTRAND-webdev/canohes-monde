// Matières partagées du mobilier et des clôtures. Couleur par sommet, modulée par une matière : les textures photographiques du domaine Bâtiments (J.uniformesBati : enduit,
// moellons, béton, bois, tuiles...) ou, pour la toile et le feuillage, une petite texture fabriquée au démarrage.
// Attribut « mat » des sommets : rugosité, métal, lueur de nuit, genre de grain (voir GRAIN, même table que outils/blender/decor_outils.py).
import * as THREE from 'three';
import { U as VEGETAL } from '../rendu/arbres_materiaux.js';

export const GRAIN = { lisse: 0, enduit: 20, gratte: 40, moellon: 60, pierre: 80, brique: 100, tole: 120, beton: 140, bois: 160, tuile: 180, toile: 200, feuilles: 220, grain: 240 };
const T = 256;

/** Bruit de valeur qui se raccorde, `n` cases par côté. */
function bruit(n, graine) {
  const v = new Float32Array(n * n);
  let s = graine;
  for (let i = 0; i < v.length; i++) {
    s = (s * 16807) % 2147483647;
    v[i] = s / 2147483647;
  }
  const l = t => t * t * (3 - 2 * t);
  return (x, y) => {
    x *= n;
    y *= n;
    const i = Math.floor(x),
      j = Math.floor(y),
      u = l(x - i),
      w = l(y - j),
      g = (a, b) => v[(((b % n) + n) % n) * n + (((a % n) + n) % n)];
    return (g(i, j) * (1 - u) + g(i + 1, j) * u) * (1 - w) + (g(i, j + 1) * (1 - u) + g(i + 1, j + 1) * u) * w;
  };
}

function grain() {
  const d = new Uint8Array(T * T * 4),
    fin = bruit(128, 11),
    moyen = bruit(32, 5),
    gros = bruit(7, 3),
    fibre = bruit(64, 9),
    pierres = [];
  let s = 7;
  const h = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 46; i++) pierres.push([h(), h(), 0.75 + h() * 0.5]);
  for (let j = 0; j < T; j++)
    for (let i = 0; i < T; i++) {
      const x = i / T,
        y = j / T,
        k = (j * T + i) * 4,
        f = fin(x, y),
        m = moyen(x, y),
        g = gros(x, y);
      d[k] = 255 * (0.38 + 0.3 * f * m + 0.16 * f + 0.3 * g); // béton
      d[k + 1] = 255 * (0.3 + 0.4 * fibre(x * 1, y * 0.06 + g * 0.02) + 0.25 * fibre(x * 0.5 + 0.3, y * 0.03) + 0.1 * ((x * 8) % 1 < 0.05 ? -3 : 0)); // bois : fibres verticales, joint tous les 12,5 cm
      let a = 9,
        b = 9,
        q = 1;
      for (const p of pierres) {
        let dx = Math.abs(x - p[0]),
          dy = Math.abs(y - p[1]);
        dx = Math.min(dx, 1 - dx);
        dy = Math.min(dy, 1 - dy) * 1.45;
        const e = Math.hypot(dx, dy);
        if (e < a) {
          b = a;
          a = e;
          q = p[2];
        } else if (e < b) b = e;
      }
      d[k + 2] = 255 * Math.min(1, (b - a < 0.018 ? 0.26 : 0.42 * q + 0.16) + 0.2 * f + 0.1 * m); // pierre sèche
    }
  feuillage(d, h);
  const t = new THREE.DataTexture(d, T, T);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  t.userData.partage = true;
  return t;
}

/** Feuillage taillé (canal alpha) : des centaines de petites feuilles posées les unes sur les autres, claires au centre, sombres au bord. */
function feuillage(d, h) {
  for (let k = 3; k < d.length; k += 4) d[k] = 26;
  for (let n = 0; n < 1500; n++) {
    const cx = h() * T,
      cy = h() * T,
      a = h() * 6.28,
      L = 6 + h() * 6,
      l = L * (0.42 + h() * 0.2),
      v = 70 + 185 * h() * (0.35 + (0.65 * n) / 1500),
      c = Math.cos(a),
      s = Math.sin(a);
    for (let y = -L; y <= L; y++)
      for (let x = -L; x <= L; x++) {
        const u = (x * c + y * s) / L,
          w = (y * c - x * s) / l,
          e = u * u + w * w;
        if (e > 1) continue;
        const i = ((((cy + y) | 0) + T) % T) * T + ((((cx + x) | 0) + T) % T);
        d[i * 4 + 3] = v * (1 - 0.55 * e) * (Math.abs(w) < 0.12 ? 0.82 : 1);
      }
  }
}

/** Lecture de la matière : couches des tableaux de Bâtiments (genres 1 à 9) ou texture maison. `q` : mètres le long de la face, `qx` et `qy` : ses dérivées. */
const LIT = `
  uniform sampler2D grain; uniform float nuit; varying vec4 vMat; varying vec3 vLoc; varying vec3 vNl;
  float gGrain = .5, gRelief = 0.0; vec2 gPente = vec2(0.0), gUv = vec2(0.0);
  #ifdef TABLEAUX
    precision highp sampler2DArray;
    uniform sampler2DArray tMat, tMatN;
    const float TAILLE[10] = float[10](1.0, 3.0, 3.0, 2.0, 2.2, 2.6, 2.0, 2.7, 1.9, 4.83);   // côté réel de chaque image, en mètres
  #endif
  vec3 matiere(int g, vec2 q, vec2 qx, vec2 qy, float pres) {
    float large = texture2D(grain, q * .043 + .7).r - .5, loin = texture2D(grain, q.yx * .137 + .31).r;
    if (g == 11) {                                             // feuillage
      float fin = textureGrad(grain, q * 1.5, qx * 1.5, qy * 1.5).a, touffe = textureGrad(grain, q * .42, qx * .42, qy * .42).a;   // feuilles de près, touffes de loin
      gGrain = max(0., (mix(fin, touffe, .5) - .4) * 1.5 + .4) * (.5 + loin) + large * .2;      // creux d'ombre entre les touffes
      return vec3(.30, .34, .26) + vec3(1.75, 1.62, 1.35) * gGrain;
    }
    #ifdef TABLEAUX
      if (g > 0 && g < 10) {
        float e = 1.0 / TAILLE[g], c = float(g - 1);
        vec3 p = vec3(q.x * e, -q.y * e, c);
        vec3 k = textureGrad(tMat, p, qx * e, qy * e).rgb * 2.0;
        #ifdef RELIEF
          if (pres > 0.0) { gPente = (textureGrad(tMatN, p, qx * e, qy * e).rg * 2.0 - 1.0) * pres; gRelief = pres; }
        #endif
        gGrain = k.g * .5;
        return k * (1.0 + large * .3);
      }
    #endif
    vec4 t = textureGrad(grain, q * .6, qx * .6, qy * .6);
    if (g == 8) gGrain = textureGrad(grain, q * .85, qx * .85, qy * .85).g;
    else if (g == 10) gGrain = .42 + .16 * textureGrad(grain, q * 5.0, qx * 5.0, qy * 5.0).r + large * .2;
    else if (g == 0) gGrain = mix(.5, t.r, .18);
    else gGrain = mix(t.r, loin, .5) + large * .35;
    return vec3(.42 + 1.16 * gGrain);
  }`;
const COULEUR = `diffuseColor.rgb *= vColor.rgb;
  {
    int g = int(vMat.a * 255.0 / 20.0 + .5);
    vec3 lx = dFdx(vLoc), ly = dFdy(vLoc), lc = cross(lx, ly), an = g == 11 && dot(lc, lc) > 0. ? normalize(lc) : normalize(vNl), ab = abs(an);
    vec2 tg = ab.y > .72 ? vec2(1.0, 0.0) : LONG(an, ab);        // direction horizontale de la face
    vec2 q, qx, qy;
    if (ab.y > .72) { q = vLoc.xz; qx = lx.xz; qy = ly.xz; }
    else { q = vec2(dot(vLoc.xz, tg), vLoc.y); qx = vec2(dot(lx.xz, tg), lx.y); qy = vec2(dot(ly.xz, tg), ly.y); }
    if (g == 8 && ab.y <= .72) { q = q.yx; qx = qx.yx; qy = qy.yx; }   // planches debout sur les palissades et les portails
    gUv = q;
    diffuseColor.rgb *= matiere(g, q, qx, qy, 1.0 - smoothstep(18.0, 45.0, vViewPosition.z));
  }`;
/** Normale creusée par la matière : repère de la face retrouvé avec les dérivées de l'écran. */
const RELIEF = `#ifdef RELIEF
  {
    vec3 s0 = dFdx(-vViewPosition), s1 = dFdy(-vViewPosition), p1 = cross(s1, normal), p0 = cross(normal, s0);
    vec2 u0 = dFdx(gUv), u1 = dFdy(gUv);                        // hors du « if » : dedans, une vraie carte graphique rend n'importe quoi à la limite
    vec3 a = p1 * u0.x + p0 * u1.x, b = p1 * u0.y + p0 * u1.y;
    float k = max(dot(a, a), dot(b, b));
    if (gRelief > 0.0 && k > 0.0) normal = normalize(normal + (a * gPente.x + b * gPente.y) * inversesqrt(k) * .9);
  }
#endif`;

/** Ajoute au matériau standard la lecture de « mat », la matière et la lueur de nuit. lot : maillage groupé (lots.js), la teinte de chaque objet colore les sommets marqués (alpha de la couleur). */
function habille(m, tex, nuit, J, relief, lot) {
  const U = J.uniformesBati;
  m.defines = { ...m.defines };
  if (U && U.tMat && U.tMat.value) m.defines.TABLEAUX = 1;
  if (relief && U && U.tMatN && U.tMatN.value) m.defines.RELIEF = 1;
  // une clôture suit n'importe quelle direction : on déroule la matière le long du mur ; un objet garde ses propres axes
  const long_ = lot ? '(ab.x > ab.z ? vec2(0.0, 1.0) : vec2(1.0, 0.0))' : 'normalize(vec2(-an.z, an.x))';
  m.onBeforeCompile = s => {
    s.uniforms.grain = { value: tex };
    s.uniforms.nuit = nuit;
    if (U) Object.assign(s.uniforms, { tMat: U.tMat, tMatN: U.tMatN });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 mat; varying vec4 vMat; varying vec3 vLoc; varying vec3 vNl;')
      .replace(
        '#include <color_vertex>',
        `vColor = vec4(pow(color.rgb, vec3(2.2)), 1.0); vMat = mat; vLoc = position; vNl = normal;
        #ifdef USE_BATCHING_COLOR
          vColor.rgb *= mix(vec3(1.0), getBatchingColor(getIndirectIndex(gl_DrawID)).rgb, color.a);
        #endif`,
      );
    // entre la caméra et la voiture, rien. Un poteau ou un panneau du mobilier (objet entier) disparaît. Une haie et les feuilles qui la garnissent s'aplatissent ensemble, le pied restant en place,
    // le temps qu'on la dépasse ; un pilier de portail, un bout de muret, de même mais de tout près. Rien de ce qui est posé à plat (lignes des terrains) ne bouge. Distances comptées à plat.
    s.uniforms.uVoiture = VEGETAL.uVoiture;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec3 uVoiture;').replace(
      '#include <project_vertex>',
      `#include <project_vertex>
      vec3 hautV = viewMatrix[1].xyz, versV = (viewMatrix * vec4(uVoiture, 1.)).xyz, aPlat = versV - hautV * dot(versV, hautV), ici = mvPosition.xyz - hautV * dot(mvPosition.xyz, hautV);
      float dessus = dot(mvPosition.xyz - versV, hautV), long2 = dot(aPlat, aPlat);
      bool haie = (mat.a > .82 && mat.a < .90) || (mat.a > .01 && mat.a < .03); // coeur de la haie, feuilles posées dessus
      if (long2 > .25 && ${lot ? 'haie' : '(haie || dessus > -.4)'}) {
        ${
          lot
            ? ''
            : `float aV = floor(color.a * 255. + .5), nV = length(normal.xz);                // mur, haie : toute la section descend ensemble, d'après la distance de l'axe (clotures.js, sommetAxe)
        if (aV > .5 && nV > .01) { vec2 nH = normal.xz / nV; if (aV > 127.5) nH = vec2(-nH.y, nH.x); ici -= (modelViewMatrix * vec4(vec3(nH.x, 0., nH.y) * (aV > 127.5 ? aV - 192. : aV - 64.) * .005, 0.)).xyz; }`
        }
        float loinV = distance(ici, aPlat * clamp(dot(ici, aPlat) / long2, 0., 1.)), tasse = 1. - (haie ? smoothstep(1.1, 2.6, loinV) : smoothstep(.7, 1.3, loinV));
        if (tasse > 0.) { mvPosition.xyz -= hautV * max(dessus + 1.2, 0.) * tasse; gl_Position = projectionMatrix * mvPosition; }
      }
      ${
        lot
          ? `vec3 pied = (modelViewMatrix * batchingMatrix * vec4(0., 0., 0., 1.)).xyz; pied -= hautV * dot(pied, hautV);
      if (long2 > .25 && distance(pied, aPlat * clamp(dot(pied, aPlat) / long2, 0., 1.)) < 1.15) gl_Position = vec4(0., 0., 2., 1.);`
          : ''
      }`,
    );
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\n' + LIT)
      .replace('#include <color_fragment>', COULEUR.replace('LONG(an, ab)', long_))
      .replace('#include <normal_fragment_maps>', RELIEF)
      .replace('#include <roughnessmap_fragment>', 'float finM = smoothstep(50., 240., vViewPosition.z), roughnessFactor = clamp(max(vMat.r * (.86 + .28 * gGrain), .7 * finM), .06, 1.0);' /* au loin, une tôle ou un mât plus fin qu’un pixel cesse de miroiter : ses reflets clignotaient */)
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vMat.g * (1. - .85 * finM);')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vColor.rgb * vMat.b * 6.0 * nuit;');
  };
  m.customProgramCacheKey = () => 'mobilier' + (lot ? 'L' : 'T') + Object.keys(m.defines).join();
  m.userData.partage = true;
  return m;
}

/** Grillages, grilles et lames ajourées : une planche de huit bandes de 256 x 128 pixels, chacune répétée le long de la clôture. [haut, bas] de la bande, largeur réelle d'une répétition en mètres. */
const NOMS = ['grillage', 'rigide', 'barreaux', 'blancs', 'lames', 'filet', 'barriere', 'treillis'];
export const BANDES = Object.fromEntries(NOMS.map((n, i) => [n, [i / 8 + 0.002, (i + 1) / 8 - 0.002]]));
export const PAS = { grillage: 0.8, rigide: 1.25, barreaux: 1.0, blancs: 1.0, lames: 2.0, filet: 1.6, barriere: 2.0, treillis: 0.8 };
const H = 256,
  LARGE = 512;

const DESSINS = {
  /** Grillage souple : mailles en losange de 5 cm. */
  grillage(g) {
    g.strokeStyle = '#6f8a78';
    g.lineWidth = 3;
    for (let i = -16; i < 32; i++)
      for (const s of [1, -1]) {
        g.beginPath();
        g.moveTo(i * 32, 0);
        g.lineTo(i * 32 + s * H, H);
        g.stroke();
      }
    g.fillStyle = '#5d7566';
    for (const y of [0, H / 2 - 2, H - 5]) g.fillRect(0, y, LARGE, 5);
  },
  /** Panneau rigide soudé, plis horizontaux : le plus courant autour des maisons récentes. */
  rigide(g) {
    g.fillStyle = '#4d5a55';
    for (let i = 0; i < 20; i++) g.fillRect(i * 25.6 + 11, 0, 4, H);
    for (let y = 4; y < H; y += 31) g.fillRect(0, y, LARGE, 3.5);
    g.fillStyle = '#62716a';
    for (const y of [18, 126, 234]) for (const d of [0, 9]) g.fillRect(0, y + d, LARGE, 4);
  },
  barreaux(g) {
    grille(g, '#2c3236', '#4c555a');
  },
  blancs(g) {
    grille(g, '#d9dbd6', '#f4f5f1');
  },
  /** Lames horizontales en aluminium. */
  lames(g) {
    for (let i = 0; i < 8; i++) {
      const y = i * 32 + 2,
        q = g.createLinearGradient(0, y, 0, y + 26);
      q.addColorStop(0, '#767d82');
      q.addColorStop(0.2, '#5a6166');
      q.addColorStop(1, '#4a5055');
      g.fillStyle = q;
      g.fillRect(0, y, LARGE, 26);
    }
    g.fillStyle = '#454b50';
    g.fillRect(0, 0, 14, H);
  },
  filet(g) {
    g.strokeStyle = '#e6e8e6';
    g.lineWidth = 3;
    for (let i = 0; i <= 16; i++) {
      g.beginPath();
      g.moveTo(i * 32, 0);
      g.lineTo(i * 32, H);
      g.moveTo(0, i * 16);
      g.lineTo(LARGE, i * 16);
      g.stroke();
    }
  },
  /** Barrière de bois à trois lisses. */
  barriere(g) {
    for (const [x, y, l, h] of [
      [0, 20, LARGE, 34],
      [0, 92, LARGE, 34],
      [0, 164, LARGE, 34],
      [6, 0, 34, H],
      [262, 0, 34, H],
    ]) {
      g.fillStyle = '#7a6248';
      g.fillRect(x, y, l, h);
      g.fillStyle = 'rgba(255,240,210,.18)';
      g.fillRect(x, y, l, 6);
      g.fillStyle = 'rgba(20,10,0,.22)';
      g.fillRect(x, y + h - 7, l, 7);
    }
  },
  treillis(g) {
    g.strokeStyle = '#a58a62';
    g.lineWidth = 9;
    for (let i = -8; i < 16; i++)
      for (const s of [1, -1]) {
        g.beginPath();
        g.moveTo(i * 64, 0);
        g.lineTo(i * 64 + s * H, H);
        g.stroke();
      }
  },
};
function grille(g, sombre, clair) {
  for (let i = 0; i < 9; i++) {
    const x = i * 56.9 + 20,
      q = g.createLinearGradient(x, 0, x + 11, 0);
    q.addColorStop(0, sombre);
    q.addColorStop(0.35, clair);
    q.addColorStop(1, sombre);
    g.fillStyle = q;
    g.fillRect(x, 10, 11, H - 10);
    g.beginPath();
    g.moveTo(x - 2, 14);
    g.lineTo(x + 5.5, 0);
    g.lineTo(x + 13, 14);
    g.fill();
  }
  g.fillStyle = sombre;
  for (const y of [36, 226]) g.fillRect(0, y, LARGE, 13);
  g.fillStyle = clair;
  for (const y of [36, 226]) g.fillRect(0, y, LARGE, 3);
}
function ajours() {
  const c = document.createElement('canvas');
  c.width = LARGE;
  c.height = H * NOMS.length;
  const g = c.getContext('2d');
  NOMS.forEach((n, i) => {
    g.save();
    g.beginPath();
    g.rect(0, i * H, LARGE, H);
    g.clip();
    g.translate(0, i * H);
    DESSINS[n](g);
    g.restore();
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.anisotropy = 8;
  t.userData.partage = true;
  return t;
}

let M = null;
export function matieres(J) {
  if (M) return M;
  const relief = J.qualite.niveau >= 1, // pas sur les téléphones les plus lents
    tex = grain(),
    nuit = { value: 0 },
    neuf = () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1 }),
    // fondu et non découpé : les fils fins se perdent en voile gris au loin au lieu de clignoter
    clot = new THREE.MeshStandardMaterial({ map: ajours(), transparent: true, alphaTest: 0.06, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, roughness: 0.55, metalness: 0.35 }); // en une fois : sinon three.js la dessine recto puis verso, et la prépare de nouveau à chaque tuile
  clot.userData.partage = true;
  // une grille ou un portail entre la caméra et la voiture s'efface en fondu
  clot.onBeforeCompile = s => {
    s.uniforms.uVoiture = VEGETAL.uVoiture;
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uVoiture;').replace(
      '#include <map_fragment>',
      `#include <map_fragment>
      vec3 versV = (viewMatrix * vec4(uVoiture, 1.)).xyz; float pres = clamp(-dot(vViewPosition, versV) / max(dot(versV, versV), 1e-4), 0., 1.);
      diffuseColor.a *= max(smoothstep(.6, 1.3, distance(-vViewPosition, versV * pres)), step(.95, pres));`,
    );
  };
  const meubles = habille(neuf(), tex, nuit, J, relief, false),
    lot = habille(neuf(), tex, nuit, J, relief, true),
    signes = [];
  /** Plaques d'une tuile. L'attribut « lu » vaut 1 sur les enseignes et affiches éclairées le soir, 0 sur les panneaux routiers (film rétroréfléchissant seulement). */
  const plaques = t => {
    const m = new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, roughness: 0.5, metalness: 0.12 });
    m.emissiveIntensity = lueur();
    m.onBeforeCompile = s => {
      s.uniforms.nuit = nuit;
      s.uniforms.uVoiture = VEGETAL.uVoiture;
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec4 lu; varying float vLu; uniform vec3 uVoiture;')
        .replace('#include <uv_vertex>', '#include <uv_vertex>\nvLu = lu.x;')
        // un panneau entre la caméra et la voiture s'efface comme son poteau
        .replace(
          '#include <project_vertex>',
          `#include <project_vertex>
          vec3 versV = (viewMatrix * vec4(uVoiture, 1.)).xyz, hautV = viewMatrix[1].xyz, pied = mvPosition.xyz - hautV * dot(mvPosition.xyz, hautV); versV -= hautV * dot(versV, hautV);
          if (dot(versV, versV) > .25 && distance(pied, versV * clamp(dot(pied, versV) / dot(versV, versV), 0., 1.)) < 1.3) gl_Position = vec4(0., 0., 2., 1.);`,
        );
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float nuit; varying float vLu;')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= 1.0 + vLu * nuit * 2.6;');
    };
    m.customProgramCacheKey = () => 'plaques';
    signes.push(new WeakRef(m));
    return m;
  };
  const lueur = () => 0.1 + 0.3 * nuit.value; // film rétroréfléchissant : les panneaux restent lisibles dans les phares
  return (M = {
    grain: tex,
    meubles,
    lot,
    clotures: clot,
    plaques,
    nuit,
    maj() {
      const n = J.lumiere ? J.lumiere.nuit || 0 : 0;
      if (Math.abs(n - nuit.value) < 0.01) return;
      nuit.value = n;
      for (let i = signes.length - 1; i >= 0; i--) {
        const m = signes[i].deref();
        if (m) m.emissiveIntensity = lueur();
        else signes.splice(i, 1);
      }
    },
  });
}
