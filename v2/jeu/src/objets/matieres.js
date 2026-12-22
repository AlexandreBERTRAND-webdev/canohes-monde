// Matières partagées du mobilier : une texture de grain fabriquée au démarrage (béton, bois, pierre, feuillage), modulée par la couleur de chaque sommet.
// Attribut « mat » des sommets : rugosité, métal, lueur de nuit, genre de grain (voir GRAIN).
import * as THREE from 'three';

export const GRAIN = { lisse: 0, beton: 60, bois: 120, pierre: 180, feuilles: 240 };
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

/** Relief de près (joints des pierres, feuilles des haies) : pente du grain lue un pixel à droite et un pixel au-dessus. */
const RELIEF = `gRelief = (g > 3.5 ? .03 : g > 2.5 ? .03 : 0.0) * (1.0 - smoothstep(14.0, 40.0, vViewPosition.z));
          if (gRelief > 0.0) {
            vec4 dx = textureGrad(grain, q * ech + qx, qx, qy) - t, dy = textureGrad(grain, q * ech + qy, qx, qy) - t;
            gPente = (g > 3.5 ? vec2(dx.a, dy.a) : vec2(dx.b, dy.b)) * gRelief;
          }`;

/** Ajoute au matériau standard la lecture de « mat », le grain et la lueur de nuit. */
function habille(m, tex, nuit, relief) {
  m.onBeforeCompile = s => {
    s.uniforms.grain = { value: tex };
    s.uniforms.nuit = nuit;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 mat; varying vec4 vMat; varying vec3 vLoc; varying vec3 vNl;')
      .replace('#include <color_vertex>', 'vColor = vec4(pow(color.rgb, vec3(2.2)), 1.0); vMat = mat; vLoc = position; vNl = normal;');
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nuniform sampler2D grain; uniform float nuit; varying vec4 vMat; varying vec3 vLoc; varying vec3 vNl; float gGrain, gRelief = 0.0; vec2 gPente;',
      )
      .replace(
        '#include <color_fragment>',
        `diffuseColor.rgb *= vColor.rgb;
        {
          float g = floor(vMat.a * 255.0 / 60.0 + .5);
          vec3 lx = dFdx(vLoc), ly = dFdy(vLoc);
          vec3 an = abs(g > 3.5 ? normalize(cross(lx, ly)) : vNl);      // haies : la vraie face, pas de feuilles étirées sur les arrondis
          bool haut = an.y > .7, cote = an.x > an.z;
          vec2 q = haut ? vLoc.xz : cote ? vLoc.zy : vLoc.xy;
          float ech = g > 3.5 ? 1.5 : g > 2.5 ? .55 : g > 1.5 ? .85 : .6;
          vec2 qx = (haut ? lx.xz : cote ? lx.zy : lx.xy) * ech, qy = (haut ? ly.xz : cote ? ly.zy : ly.xy) * ech;
          vec4 t = textureGrad(grain, q * ech, qx, qy);
          float large = texture2D(grain, q * .043 + .7).r - .5, loin = texture2D(grain, q.yx * .137 + .31).r;
          if (g > 3.5) {
            gGrain = t.a * (.5 + loin) + large * .2;
            diffuseColor.rgb *= vec3(.30, .34, .26) + vec3(1.75, 1.62, 1.35) * gGrain;
          } else {
            gGrain = g < .5 ? mix(.5, t.r, .22) : g < 1.5 ? mix(t.r, loin, .5) + large * .35 : g < 2.5 ? t.g : t.b + large * .3;
            diffuseColor.rgb *= .42 + 1.16 * gGrain;
          }
          ${relief ? RELIEF : ''}
        }`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        relief
          ? `if (gRelief > 0.0) {
          vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx);
          float det = dot(sx, r1);
          normal = normalize(abs(det) * normal - sign(det) * (gPente.x * r1 + gPente.y * r2));
        }`
          : '',
      )
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(vMat.r * (.86 + .28 * gGrain), .06, 1.0);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vMat.g;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vColor.rgb * vMat.b * 6.0 * nuit;');
  };
  m.customProgramCacheKey = () => 'mobilier' + !!relief;
  m.userData.partage = true;
  return m;
}

/** Grillage, barreaux et filets : petite planche ajourée (4 bandes horizontales). */
export const BANDES = { grillage: [0, 0.25], barreaux: [0.25, 0.5], filet: [0.5, 0.75], barriere: [0.75, 1] };
function ajours() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 256, 512);
  g.strokeStyle = '#7f9184';
  g.lineWidth = 2.6;
  for (let i = -8; i < 24; i++)
    for (const s of [1, -1]) {
      g.save();
      g.beginPath();
      g.rect(0, 0, 256, 128);
      g.clip();
      g.beginPath();
      g.moveTo(i * 16, 0);
      g.lineTo(i * 16 + s * 128, 128);
      g.stroke();
      g.restore();
    }
  g.fillStyle = '#50565c';
  for (let i = 0; i < 8; i++) {
    g.fillRect(i * 32 + 11, 134, 9, 120);
    g.beginPath();
    g.moveTo(i * 32 + 9, 142);
    g.lineTo(i * 32 + 15.5, 129);
    g.lineTo(i * 32 + 22, 142);
    g.fill();
  }
  g.fillRect(0, 148, 256, 8);
  g.fillRect(0, 238, 256, 8);
  g.strokeStyle = '#e6e8e6';
  g.lineWidth = 2.4;
  for (let i = 0; i <= 16; i++) {
    g.beginPath();
    g.moveTo(i * 16, 257);
    g.lineTo(i * 16, 383);
    g.moveTo(0, 257 + i * 8.4);
    g.lineTo(256, 257 + i * 8.4);
    g.stroke();
  }
  g.fillStyle = '#6b5136';
  for (const y of [398, 432, 466]) g.fillRect(0, y, 256, 18);
  g.fillRect(4, 388, 16, 124);
  g.fillRect(132, 388, 16, 124);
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
    clot = new THREE.MeshStandardMaterial({ map: ajours(), alphaTest: 0.3, side: THREE.DoubleSide, roughness: 0.6, metalness: 0.35 });
  clot.userData.partage = true;
  clot.alphaToCoverage = J.qualite.niveau >= 2;
  const meubles = habille(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1 }), tex, nuit, relief),
    signes = [];
  const plaques = t => {
    const m = new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, roughness: 0.5, metalness: 0.12 });
    m.emissiveIntensity = lueur();
    signes.push(new WeakRef(m));
    return m;
  };
  const lueur = () => 0.1 + 0.3 * nuit.value; // film rétroréfléchissant : les panneaux restent lisibles dans les phares
  return (M = {
    grain: tex,
    meubles,
    clotures: clot,
    plaques,
    habille: m => habille(m, tex, nuit, relief),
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
