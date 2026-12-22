// Domaine Lointain et ciel : bâtiments des blocs légers. l.bin donne des boîtes (voir v2/generateur/leger.py) ; on en fait des murs et des toits.
// De loin, seuls les plus grands sont dessinés : les boîtes sont rangées de la plus grande à la plus petite.
import * as THREE from 'three';

const PALIERS = [
  [3200, 0],
  [5500, 110],
  [1e9, 240],
]; // [jusqu'à cette distance en m, surface minimale en m²]
const nuit = { value: 0 };
let mat = null;

// ── matière : couleurs des sommets, fenêtres éclairées la nuit ──
const FENETRES = /* glsl */ `
if (uNuitB > .01 && abs(vMondeN.y) < .5) {
  float u = abs(vMondeN.x) > abs(vMondeN.z) ? vMondeP.z : vMondeP.x;
  vec2 q = vec2(u / 2.5, vMondeP.y / 2.9), i = floor(q), f = fract(q), l = fwidth(q);
  vec3 h3 = fract(vec3(mod(i.x, 40.), i.y, floor(vMondeN.x * 3.)) * .1031);
  h3 += dot(h3, h3.zyx + 31.32);
  float allume = step(.74, fract((h3.x + h3.y) * h3.z)) * step(.3, f.x) * step(f.x, .68) * step(.3, f.y) * step(f.y, .76);
  allume = mix(allume, .045, smoothstep(.35, 1., max(l.x, l.y))); // trop loin pour voir une fenêtre : lueur moyenne
  totalEmissiveRadiance += vec3(1., .66, .30) * 1.5 * allume * uNuitB;
}
`;

export function matiereBatiments() {
  if (mat) return mat;
  mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  mat.userData.partage = true;
  mat.onBeforeCompile = s => {
    s.uniforms.uNuitB = nuit;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vMondeP;')
      .replace('#include <color_vertex>', '#include <color_vertex>\n vColor.rgb = pow(vColor.rgb, vec3(2.2));')
      .replace('#include <fog_vertex>', '#include <fog_vertex>\n vMondeP = (modelMatrix * vec4(transformed, 1.)).xyz;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vMondeP;\nuniform float uNuitB;')
      .replace('#include <emissivemap_fragment>', 'vec3 vMondeN = normalize(cross(dFdx(vMondeP), dFdy(vMondeP)));\n' + FENETRES);
  };
  return mat;
}

// ── maillage ──
const COINS = [
  [-1, -1],
  [1, -1],
  [1, 1],
  [-1, 1],
];
const DEBORD = 0.35; // avancée du toit, en m

function maille(b, B) {
  const [x, y, a, l, w, z, h, m, toit, mur] = ['x', 'y', 'a', 'l', 'w', 'z', 'h', 'm', 'toit', 'mur'].map(k => b.tab(B[k]));
  const n = B.n,
    P = new Float32Array(n * 16 * 3),
    C = new Uint8Array(n * 16 * 3),
    I = n * 16 > 65535 ? new Uint32Array(n * 42) : new Uint16Array(n * 42);
  const fin = []; // indices écrits après chaque boîte
  let v = 0,
    q = 0,
    zmin = 1e9,
    zmax = -1e9;
  const sommet = (X, Y, Z, coul, k) => {
    P[v * 3] = X;
    P[v * 3 + 1] = Z;
    P[v * 3 + 2] = -Y;
    C[v * 3] = coul[k * 3];
    C[v * 3 + 1] = coul[k * 3 + 1];
    C[v * 3 + 2] = coul[k * 3 + 2];
    return v++;
  };
  const tri = (i, j, k) => {
    I[q++] = i;
    I[q++] = j;
    I[q++] = k;
  };
  for (let k = 0; k < n; k++) {
    const an = (a[k] / 256) * Math.PI,
      c = Math.cos(an),
      s = Math.sin(an),
      L = l[k] / 4,
      W = w[k] / 4,
      X = x[k] / 4,
      Y = y[k] / 4;
    const zb = z[k] / 5,
      zh = zb + h[k] / 4,
      pans = m[k] & 16,
      d = pans ? W * 0.15 : 0;
    const coin = (i, dl, dw, Z, coul) => {
      const u = COINS[i][0] * (L + dl),
        t = COINS[i][1] * (W + dw);
      return sommet(X + c * u - s * t, Y + s * u + c * t, Z, coul, k);
    };
    const p = v;
    for (let i = 0; i < 4; i++) coin(i, 0, 0, zb, mur);
    for (let i = 0; i < 4; i++) coin(i, 0, 0, zh - d, mur);
    for (let i = 0; i < 4; i++)
      if (m[k] & (1 << i)) {
        const j = (i + 1) & 3;
        tri(p + i, p + j, p + 4 + j);
        tri(p + i, p + 4 + j, p + 4 + i);
      }
    const faite = (sens, dl, coul) => sommet(X + c * sens * (L + dl), Y + s * sens * (L + dl), zh + d, coul, k);
    if (pans) {
      const g0 = faite(-1, 0, mur),
        g1 = faite(1, 0, mur);
      tri(p + 5, p + 6, g1);
      tri(p + 7, p + 4, g0);
    }
    const t = v,
      bord = pans ? DEBORD : 0;
    for (let i = 0; i < 4; i++) coin(i, bord, bord, zh - d - bord * 0.3 + (pans ? 0.05 : 0), toit);
    if (pans) {
      const f0 = faite(-1, bord, toit),
        f1 = faite(1, bord, toit);
      tri(t, t + 1, f1);
      tri(t, f1, f0);
      tri(t + 2, t + 3, f0);
      tri(t + 2, f0, f1);
    } else {
      tri(t, t + 1, t + 2);
      tri(t, t + 2, t + 3);
    }
    zmin = Math.min(zmin, zb);
    zmax = Math.max(zmax, zh + d);
    fin.push(q);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P.slice(0, v * 3), 3));
  g.setAttribute('color', new THREE.BufferAttribute(C.slice(0, v * 3), 3, true));
  g.setIndex(new THREE.BufferAttribute(I.slice(0, q), 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(1000, (zmin + zmax) / 2, -1000), Math.hypot(1420, (zmax - zmin) / 2) + 40);
  const o = new THREE.Mesh(g, matiereBatiments());
  o.name = 'bati';
  // nombre d'indices à dessiner pour chaque palier de distance
  o.userData.paliers = PALIERS.map(([, s]) => {
    let k = 0;
    while (k < n && (l[k] * w[k]) / 4 >= s) k++;
    return k ? fin[k - 1] : 0;
  });
  return o;
}

export function init(J) {
  J.monde.couche('bati', { materiau: matiereBatiments(), ombre: false, recoit: false, ordre: 0 });
  const heure = l => {
    nuit.value = Math.max(0, Math.min(1, (3 - l.hauteur) / 7));
  };
  J.bus.ecoute('heure', heure);
  if (J.lumiere) heure(J.lumiere);
  J.bus.ecoute('bloc', b => {
    if (!b.leger || !b.meta.boites || b.boites) return;
    b.boites = maille(b, b.meta.boites);
    b.groupe.add(b.boites);
  });
}

/** Règle ce qui est dessiné selon la distance du bloc. */
export function maj(J) {
  const S = J.joueur,
    k = J.qualite.niveau < 2 ? 1.5 : 1; // sur tablette, on allège plus tôt
  for (const b of J.monde.legers.values()) {
    if (!b.boites || !b.groupe.visible) continue;
    const dx = Math.max(0, Math.abs(b.x0 + 1000 - S.x) - 1000),
      dy = Math.max(0, Math.abs(b.y0 + 1000 - S.y) - 1000);
    const d = Math.hypot(dx, dy, (S.hauteurSol || 0) * 0.7) * k,
      i = PALIERS.findIndex(([m]) => d < m);
    b.boites.geometry.setDrawRange(0, b.boites.userData.paliers[i]);
    b.boites.visible = b.boites.userData.paliers[i] > 0;
  }
}
