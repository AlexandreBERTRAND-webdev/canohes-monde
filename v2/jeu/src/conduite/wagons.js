// Les wagons du Train jaune et du TER : caisse à toit bombé (section extrudée), vitres en retrait entre les montants, bogies, tampons, phares.
// Deux matières par wagon (peinture et vitre), couleurs par sommet. Avant vers +X, rail à y = 0.
import * as THREE from 'three';
import { Forme } from './formes.js';

const NOIR = 0x1f2123,
  ACIER = 0x55595d,
  VITRE = 0x1c2a33;
let matieres = null;
export function matieresTrain() {
  if (matieres) return matieres;
  matieres = [
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.08 }),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.08, metalness: 0.4 }),
  ];
  for (const m of matieres) m.userData.partage = true;
  return matieres;
}

// Section en travers : flancs droits, gouttière arrondie, toit en arc
function section(w, y0, yFlanc, yToit) {
  const s = new THREE.Shape(),
    d = w / 2 - 0.05; // le chanfrein de l'extrusion rend les 5 cm
  s.moveTo(-d + 0.06, y0);
  s.lineTo(d - 0.06, y0);
  s.quadraticCurveTo(d, y0, d, y0 + 0.08);
  s.lineTo(d, yFlanc);
  s.bezierCurveTo(d, yFlanc + 0.22, d * 0.72, yToit, 0, yToit);
  s.bezierCurveTo(-d * 0.72, yToit, -d, yFlanc + 0.22, -d, yFlanc);
  s.lineTo(-d, y0 + 0.08);
  s.quadraticCurveTo(-d, y0, -d + 0.06, y0);
  return s;
}
// Extrude une section le long de X, entre a et b ; plie(x, y) → recul du bout avant, pour un nez profilé
function caisse(forme, a, b, plie) {
  const g = new THREE.ExtrudeGeometry(forme, {
    depth: b - a,
    steps: plie ? 24 : 1,
    bevelEnabled: true,
    bevelSize: 0.05,
    bevelThickness: 0.05,
    bevelSegments: 2,
    curveSegments: 10,
  });
  g.rotateY(Math.PI / 2);
  g.translate(a, 0, 0);
  if (plie) {
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) + plie(p.getX(i), p.getY(i)));
    g.computeVertexNormals();
  }
  return g;
}

function bogies(f, l, w) {
  for (const x of [-l * 0.32, l * 0.32]) {
    f.boite(2.7, 0.22, w - 0.55, NOIR, x, 0.62, 0);
    for (const s of [-1, 1]) f.boite(2.5, 0.26, 0.12, 0x2a2c2f, x, 0.48, s * (w / 2 - 0.38));
    for (const u of [-0.95, 0.95])
      for (const s of [-1, 1]) {
        f.ajoute(new THREE.CylinderGeometry(0.44, 0.44, 0.11, 20), ACIER, x + u, 0.44, s * 0.74, 0, [Math.PI / 2, 0, 0]);
        f.ajoute(new THREE.CylinderGeometry(0.13, 0.13, 0.2, 10), NOIR, x + u, 0.44, s * 0.86, 0, [Math.PI / 2, 0, 0]);
      }
  }
}
function bouts(f, l, w, y) {
  for (const s of [-1, 1]) {
    f.boite(0.5, 0.14, 0.16, NOIR, (s * l) / 2, y - 0.02, 0);
    for (const c of [-1, 1]) {
      f.ajoute(new THREE.CylinderGeometry(0.05, 0.05, 0.36, 8), ACIER, s * (l / 2 - 0.05), y, c * w * 0.3, 0, [0, 0, Math.PI / 2]);
      f.ajoute(new THREE.CylinderGeometry(0.17, 0.17, 0.05, 14), ACIER, s * (l / 2 + 0.14), y, c * w * 0.3, 0, [0, 0, Math.PI / 2]);
    }
  }
}
// Rangée de vitres sur les deux flancs : plaque sombre à fleur, montants et cadres de la couleur de la caisse par-dessus
function vitres(f, v, { x0, x1, y, h, w, pas, montant, couleur }) {
  const n = Math.max(1, Math.round((x1 - x0) / pas)),
    p = (x1 - x0) / n;
  for (const s of [-1, 1]) {
    const z = s * (w / 2 + 0.004);
    v.boite(x1 - x0, h, 0.02, VITRE, (x0 + x1) / 2, y, z);
    for (let i = 0; i <= n; i++) f.boite(montant, h + 0.02, 0.05, couleur, x0 + i * p, y, z + s * 0.012);
    for (const u of [-1, 1]) f.boite(x1 - x0 + montant, 0.06, 0.055, couleur, (x0 + x1) / 2, y + (u * h) / 2, z + s * 0.012);
  }
}
function fini(f, v) {
  const a = f.geometrie(),
    b = v.geometrie(),
    g = new THREE.BufferGeometry();
  for (const [nom, t] of [
    ['position', 3],
    ['normal', 3],
    ['color', 3],
  ]) {
    const u = new Float32Array(a.attributes[nom].array.length + b.attributes[nom].array.length);
    u.set(a.attributes[nom].array);
    u.set(b.attributes[nom].array, a.attributes[nom].array.length);
    g.setAttribute(nom, new THREE.BufferAttribute(u, t));
  }
  g.addGroup(0, a.attributes.position.count, 0);
  g.addGroup(a.attributes.position.count, b.attributes.position.count, 1);
  g.computeBoundingSphere();
  return g;
}

// ── Train jaune : jaune et sang, comme le drapeau catalan ; une voiture découverte l'été ──
const JAUNE = 0xf0b400,
  SANG = 0xb5121b;
function* wagonJaune(genre) {
  const f = new Forme(),
    v = new Forme(),
    l = 14.2,
    w = 2.4,
    d = l / 2 - 0.35,
    y0 = 0.82;
  if (genre === 'decouvert') {
    for (const s of [-1, 1]) {
      f.boite(2 * d, 0.95, 0.07, JAUNE, 0, y0 + 0.62, s * (w / 2 - 0.04));
      f.boite(2 * d, 0.07, 0.12, SANG, 0, y0 + 1.12, s * (w / 2 - 0.04));
      f.boite(2 * d, 0.16, 0.09, SANG, 0, y0 + 0.32, s * (w / 2 - 0.035));
      f.boite(0.08, 0.95, w - 0.1, JAUNE, s * d, y0 + 0.62, 0);
      for (let x = -d + 1.5; x < d; x += 1.9) f.boite(0.05, 0.93, 0.1, 0xd39d00, x, y0 + 0.62, s * (w / 2 - 0.03));
    }
    f.boite(2 * d, 0.16, w, 0x3a3c3f, 0, y0 + 0.08, 0);
    for (let x = -d + 0.8; x < d - 0.4; x += 1.5) {
      f.boite(0.48, 0.06, w - 0.3, 0x8f6236, x, y0 + 0.6, 0);
      f.boite(0.06, 0.5, w - 0.3, 0x8f6236, x - 0.24, y0 + 0.86, 0);
    }
  } else {
    f.ajoute(caisse(section(w, y0, y0 + 2.05, y0 + 2.52), -d, d), JAUNE);
    yield;
    f.ajoute(caisse(section(w - 0.02, y0 + 2.1, y0 + 2.12, y0 + 2.6), -d - 0.12, d + 0.12), 0xb9bcbb); // toit gris qui déborde
    yield;
    vitres(f, v, { x0: -d + 1.5, x1: d - 1.5, y: y0 + 1.5, h: 0.86, w, pas: 1.12, montant: 0.17, couleur: JAUNE });
    yield;
    for (const s of [-1, 1]) {
      f.boite(2 * d + 0.06, 0.2, 0.05, SANG, 0, y0 + 0.86, s * (w / 2));
      f.boite(2 * d + 0.06, 0.34, 0.05, SANG, 0, y0 + 0.2, s * (w / 2));
      for (const x of [-d + 0.75, d - 0.75]) {
        v.boite(0.6, 0.8, 0.03, VITRE, x, y0 + 1.5, s * (w / 2 + 0.01));
        f.boite(0.04, 1.9, 0.05, 0xc79400, x - 0.42, y0 + 1.0, s * (w / 2));
        f.boite(0.04, 1.9, 0.05, 0xc79400, x + 0.42, y0 + 1.0, s * (w / 2));
      }
      // face avant : trois vitres, bandeau rouge, phares
      for (const z of [-0.74, 0, 0.74]) v.boite(0.03, 0.82, 0.6, VITRE, s * (d + 0.055), y0 + 1.52, z);
      f.boite(0.05, 0.2, w - 0.1, SANG, s * (d + 0.045), y0 + 0.86, 0);
      f.boite(0.05, 0.34, w - 0.1, SANG, s * (d + 0.045), y0 + 0.2, 0);
      for (const z of [-0.72, 0.72])
        f.ajoute(new THREE.CylinderGeometry(0.13, 0.15, 0.1, 16), 0xfff3cf, s * (d + 0.09), y0 + 0.55, z, 0, [0, 0, Math.PI / 2]);
    }
    if (genre === 'moteur') for (const x of [-3, 0, 3]) f.boite(1.4, 0.24, 1.2, 0x8b8e8f, x, y0 + 2.66, 0);
  }
  yield;
  bogies(f, l, w);
  yield;
  bouts(f, l, w, 0.95);
  yield;
  return fini(f, v);
}

// ── TER : automotrice blanche et grise, bandes de couleur, nez profilé, pantographe ──
function* wagonTER(k, n) {
  const f = new Forme(),
    v = new Forme(),
    l = 18.5,
    w = 2.85,
    d = l / 2 - 0.2,
    y0 = 0.55,
    bout = k === 0 ? 1 : k === n - 1 ? -1 : 0,
    nez = bout ? (x, y) => -bout * Math.max(0, (bout * x - d + 2.2) / 2.2) ** 1.4 * Math.max(0, (y - y0 - 0.9) / 2.2) * 2.3 : null;
  const coque = caisse(section(w, y0, y0 + 2.3, y0 + 2.95), -d, d, nez);
  yield;
  f.ajoute(coque, 0xe6e8ea);
  yield;
  f.boite(l - (bout ? 6.5 : 1.2), 0.34, w * 0.72, 0x74797e, -bout * 2.2, y0 + 2.94, 0);
  const x0 = -d + (bout < 0 ? 3.1 : 0.7),
    x1 = d - (bout > 0 ? 3.1 : 0.7);
  vitres(f, v, { x0, x1, y: y0 + 1.55, h: 0.92, w, pas: 1.75, montant: 0.1, couleur: 0x2a3036 });
  yield;
  for (const s of [-1, 1]) {
    f.boite(x1 - x0 + 0.1, 0.16, 0.03, 0xc8102e, (x0 + x1) / 2, y0 + 0.86, s * (w / 2 + 0.003));
    f.boite(x1 - x0 + 0.1, 0.1, 0.03, 0xf2b600, (x0 + x1) / 2, y0 + 0.7, s * (w / 2 + 0.003));
    f.boite(x1 - x0 + 0.1, 0.3, 0.03, 0x4a5056, (x0 + x1) / 2, y0 + 0.2, s * (w / 2 + 0.003));
    for (const x of [x0 + 2.6, x1 - 2.6]) {
      f.boite(1.35, 2.05, 0.04, 0x2f5d8a, x, y0 + 1.14, s * (w / 2 + 0.012));
      v.boite(0.95, 1.0, 0.03, VITRE, x, y0 + 1.55, s * (w / 2 + 0.028));
    }
    f.boite(l - 7, 0.32, 0.1, 0x3a3e42, 0, 0.62, s * (w / 2 - 0.12));
  }
  if (bout) {
    // pare-brise incliné et phares, posés sur le nez
    const g = new THREE.BoxGeometry(0.05, 1.15, w - 0.5);
    v.ajoute(g, VITRE, bout * (d - 1.0), y0 + 1.9, 0, 0, [0, 0, bout * 0.8]);
    for (const z of [-0.95, 0.95]) f.ajoute(new THREE.SphereGeometry(0.15, 14, 10), 0xfff6dc, bout * (d - 0.02), y0 + 0.72, z);
    f.boite(0.3, 0.5, w - 0.5, 0xc8102e, bout * (d - 0.08), y0 + 0.28, 0);
  }
  if (k === 1) pantographe(f, 2, y0 + 3.1);
  yield;
  bogies(f, l, w);
  yield;
  return fini(f, v);
}
function pantographe(f, x, y) {
  for (const z of [-0.5, 0.5]) {
    f.ajoute(new THREE.CylinderGeometry(0.03, 0.03, 1.9, 6), ACIER, x - 0.55, y + 0.55, z * 0.8, 0, [0, 0, -0.95]);
    f.ajoute(new THREE.CylinderGeometry(0.025, 0.025, 1.9, 6), ACIER, x - 0.5, y + 1.55, z * 0.5, 0, [0, 0, 0.95]);
  }
  f.boite(0.1, 0.05, 1.7, NOIR, x + 0.3, y + 2.1, 0);
}

// ── fabrication étalée : une rame entière prend 75 ms sur un bon ordinateur, on verrait l'image se figer au passage du premier train ──
const RAMES = {
    'Train jaune': [() => wagonJaune('moteur'), () => wagonJaune('decouvert'), () => wagonJaune('voiture')],
    TER: [0, 1, 2, 3].map(k => () => wagonTER(k, 4)),
  },
  ateliers = new Map();
function* fabrique(nom, faits) {
  for (const f of RAMES[nom] || RAMES.TER) {
    faits.push(yield* f());
    yield;
  }
  if (nom === 'Train jaune') faits.push(faits[0]); // une motrice à chaque bout
}
function atelier(nom) {
  if (!ateliers.has(nom)) {
    const faits = [];
    ateliers.set(nom, { faits, suite: fabrique(nom, faits), pret: false });
  }
  return ateliers.get(nom);
}
/** Géométries d'une rame, de la tête à la queue. Chaque appel avance d'une pièce : rend null tant que tout n'est pas prêt. */
export function rameDe(nom) {
  const a = atelier(nom);
  a.pret ||= a.suite.next().done;
  return a.pret ? a.faits : null;
}
/** Le wagon de tête, tout de suite : derrière l'écran d'attente, pour préparer les shaders. */
export function premierWagon(nom) {
  const a = atelier(nom);
  while (!a.faits.length) a.suite.next();
  return a.faits[0];
}
