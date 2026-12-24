// Domaine Lointain et ciel : bâtiments des blocs légers. l.bin donne des boîtes (voir v2/generateur/leger.py) ; on en fait des murs et des toits.
// De loin, seuls les plus grands sont dessinés : les boîtes sont rangées de la plus grande à la plus petite.
import * as THREE from 'three';
import { finTranche, compte } from '../noyau/tranche.js';

const PALIERS = [
  [3200, 0],
  [5500, 110],
  [1e9, 240],
]; // [jusqu'à cette distance en m, surface minimale en m²]
const nuit = { value: 0 };
let mat = null;

// ── matière : couleurs des sommets, fenêtres éclairées la nuit ──
const FENETRES = /* glsl */ `
float uMur = abs(vMondeN.x) > abs(vMondeN.z) ? vMondeP.z : vMondeP.x;
vec2 q = vec2(uMur / 2.5, vMondeP.y / 2.9), l = fwidth(q);
if (uNuitB > .01 && abs(vMondeN.y) < .5) {
  vec2 i = floor(q), f = fract(q);
  vec3 h3 = fract(vec3(mod(i.x, 40.), i.y, floor(vMondeN.x * 3.)) * .1031);
  h3 += dot(h3, h3.zyx + 31.32);
  float allume = step(.82, fract((h3.x + h3.y) * h3.z)) * step(.3, f.x) * step(f.x, .68) * step(.3, f.y) * step(f.y, .76);
  allume = mix(allume, .026, smoothstep(.35, 1., max(l.x, l.y))); // trop loin pour voir une fenêtre : lueur moyenne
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
      .replace('#include <emissivemap_fragment>', 'vec3 vMondeN = cross(dFdx(vMondeP), dFdy(vMondeP)); vMondeN /= max(length(vMondeN), 1e-20);\n' + FENETRES);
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
const PAR_IMAGE = 150; // boîtes traitées avant de rendre la main

/** Ce qu'il faut pour remplir un maillage : tampons, positions courantes. */
function chantier(b, B) {
  const D = Object.fromEntries(['x', 'y', 'a', 'l', 'w', 'z', 'h', 'p', 'm', 'toit', 'mur'].map(k => [k, B[k] && b.tab(B[k])])),
    n = B.n;
  const Index = n * 16 > 65535 ? Uint32Array : Uint16Array;
  return { D, n, P: new Float32Array(n * 48), C: new Uint8Array(n * 48), I: new Index(n * 42), v: 0, q: 0, zmin: 1e9, zmax: -1e9, fin: [] };
}
function sommet(E, x, y, z, coul, k) {
  const o = E.v * 3;
  E.P[o] = x;
  E.P[o + 1] = z;
  E.P[o + 2] = -y;
  for (let i = 0; i < 3; i++) E.C[o + i] = coul[k * 3 + i];
  return E.v++;
}
function tri(E, i, j, k) {
  E.I[E.q++] = i;
  E.I[E.q++] = j;
  E.I[E.q++] = k;
}

/** Ajoute la boîte k : murs visibles, puis toit. Forme (octet m) : 0 plat, 16 deux pans, 32 croupes, 48 un seul pan (64 : il monte vers -t). Le faîtage suit u, la pente suit t. */
function boite(E, k) {
  const { D } = E,
    an = (D.a[k] / 256) * Math.PI,
    c = Math.cos(an),
    s = Math.sin(an),
    L = D.l[k] / 4,
    W = D.w[k] / 4,
    X = D.x[k] / 4,
    Y = D.y[k] / 4,
    forme = D.m[k] & 48,
    haut = D.m[k] & 64 ? -1 : 1;
  // montée du toit, en m ; les blocs calculés avant le 24/12/2026 n'ont pas de champ p et donnent la hauteur moyenne du toit
  const H = D.p ? D.p[k] / 10 : forme ? W * 0.3 : 0,
    zb = D.z[k] / 5,
    ze = zb + D.h[k] / 4 - (D.p ? 0 : H / 2),
    bord = forme ? DEBORD : 0;
  const point = (u, t, z, coul) => sommet(E, X + c * u - s * t, Y + s * u + c * t, z, coul, k);
  const tour = (plus, z, coul, pan) => {
    const p = E.v;
    for (const [i, j] of COINS) point(i * (L + plus), j * (W + plus), pan && j === haut ? z + H : z, coul);
    return p;
  };
  const p = tour(0, zb, D.mur, false);
  tour(0, ze, D.mur, forme === 48);
  for (let i = 0; i < 4; i++)
    if (D.m[k] & (1 << i)) {
      const j = (i + 1) & 3;
      tri(E, p + i, p + j, p + 4 + j);
      tri(E, p + i, p + 4 + j, p + 4 + i);
    }
  if (forme === 16) {
    tri(E, p + 5, p + 6, point(L, 0, ze + H, D.mur));
    tri(E, p + 7, p + 4, point(-L, 0, ze + H, D.mur));
  }
  const t = tour(bord, forme === 48 ? ze : ze - bord * 0.25, D.toit, forme === 48);
  if (forme === 16 || forme === 32) {
    const bout = forme === 16 ? L + bord : Math.max(0, L - W), // croupes : faîtage raccourci à chaque bout
      f0 = point(-bout, 0, ze + H, D.toit),
      f1 = point(bout, 0, ze + H, D.toit);
    tri(E, t, t + 1, f1);
    tri(E, t, f1, f0);
    tri(E, t + 2, t + 3, f0);
    tri(E, t + 2, f0, f1);
    if (forme === 32) {
      tri(E, t + 1, t + 2, f1);
      tri(E, t + 3, t, f0);
    }
  } else {
    tri(E, t, t + 1, t + 2);
    tri(E, t, t + 2, t + 3);
  }
  E.zmin = Math.min(E.zmin, zb);
  E.zmax = Math.max(E.zmax, ze + H);
  E.fin.push(E.q);
}

/** Construit le maillage d'un bloc, quelques boîtes à la fois. */
function* maille(b) {
  const E = chantier(b, b.meta.boites),
    g = new THREE.BufferGeometry(),
    { D, n } = E;
  for (let k = 0; k < n; k++) {
    boite(E, k);
    if (k % PAR_IMAGE === PAR_IMAGE - 1) yield;
  }
  g.setAttribute('position', new THREE.BufferAttribute(E.P.slice(0, E.v * 3), 3));
  g.setAttribute('color', new THREE.BufferAttribute(E.C.slice(0, E.v * 3), 3, true));
  g.setIndex(new THREE.BufferAttribute(E.I.slice(0, E.q), 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(1000, (E.zmin + E.zmax) / 2, -1000), Math.hypot(1420, (E.zmax - E.zmin) / 2) + 40);
  const o = new THREE.Mesh(g, matiereBatiments());
  o.name = 'bati';
  // nombre d'indices à dessiner pour chaque palier de distance
  o.userData.paliers = PALIERS.map(([, s]) => {
    let k = 0;
    while (k < n && (D.l[k] * D.w[k]) / 4 >= s) k++;
    return k ? E.fin[k - 1] : 0;
  });
  b.boites = o;
  b.groupe.add(o);
}

const attente = [];

export function init(J) {
  J.monde.couche('bati', { materiau: matiereBatiments(), ombre: false, recoit: false, ordre: 0 });
  const heure = l => {
    nuit.value = Math.max(0, Math.min(1, (3 - l.hauteur) / 7));
  };
  J.bus.ecoute('heure', heure);
  if (J.lumiere) heure(J.lumiere);
  J.bus.ecoute('bloc', b => {
    if (b.leger && b.meta.boites) attente.push({ b, it: maille(b) });
  });
}

/** Avance les constructions en attente : deux millisecondes par image, davantage quand l'image est déjà lente (la ville lointaine arrive aussi vite). */
export function construis(J) {
  if (!attente.length) return;
  const debut = performance.now(),
    lent = (J.dtReel || 0) * 60,
    fin = J.charge ? debut + 30 : lent > 2.5 ? debut + Math.min(200, lent) : finTranche(J, 2);
  while (attente.length && performance.now() < fin) if (attente[0].b.mort || attente[0].it.next().done) attente.shift();
  compte(J, debut);
}

/** Relief d'un bloc léger : mailles de 20 m de près, 40 m puis 100 m plus loin. */
function simplifieRelief(J, b, k) {
  const S = J.joueur;
  for (const o of b.morceaux) {
    const [x, y] = o.userData.centre,
      m = o.userData.demi,
      d = Math.hypot(Math.max(0, Math.abs(x - S.x) - m), Math.max(0, Math.abs(y - S.y) - m), S.hauteurSol || 0) * k;
    const pas = d < 1800 ? 1 : d < 5000 ? 2 : 5;
    if (o.userData.n === pas) continue;
    o.userData.n = pas;
    o.geometry.setIndex(J.monde.indexRelief(b.cel, pas));
  }
}

/** Règle ce qui est dessiné selon la distance du bloc. */
export function maj(J) {
  const S = J.joueur,
    k = J.qualite.niveau < 2 ? 1.5 : 1; // sur tablette, on allège plus tôt
  for (const b of J.monde.legers.values()) {
    if (!b.pret || !b.groupe.visible) continue;
    simplifieRelief(J, b, k);
    if (!b.boites) continue;
    const dx = Math.max(0, Math.abs(b.x0 + 1000 - S.x) - 1000),
      dy = Math.max(0, Math.abs(b.y0 + 1000 - S.y) - 1000);
    const d = Math.hypot(dx, dy, (S.hauteurSol || 0) * 0.7) * k,
      n = b.boites.userData.paliers[PALIERS.findIndex(([m]) => d < m)];
    b.boites.geometry.setDrawRange(0, n);
    b.boites.visible = n > 0;
  }
}
