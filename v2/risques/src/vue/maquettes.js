// Les projets en volume, posés sur le vrai relief : murs enduits, fenêtres à volets, toits de tuile, voirie, tentes, chapiteau.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// ── matières : dessinées une fois, en mètres ──
const toile = (l, h, dessine, mx, my) => { const c = document.createElement('canvas'); c.width = l; c.height = h; dessine(c.getContext('2d'), l, h); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1 / mx, 1 / my); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.userData.partage = true; return t; };
const hasard = g => () => (g = (g * 16807) % 2147483647) / 2147483647;
function grain(g, l, h, n, c, a) { const r = hasard(7); g.fillStyle = c; for (let i = 0; i < n; i++) { g.globalAlpha = r() * a; g.fillRect(r() * l, r() * h, 1 + r() * 3, 1 + r() * 3); } g.globalAlpha = 1; }
const fenetre = (g, x, y, l, h, volet) => {
  g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(x - 7, y - 5, l + 14, h + 14); g.fillStyle = '#efe6d4'; g.fillRect(x - 6, y - 6, l + 12, h + 12);
  const v = g.createLinearGradient(x, y, x + l, y + h); v.addColorStop(0, '#31414f'); v.addColorStop(0.5, '#6d8494'); v.addColorStop(1, '#2a3743'); g.fillStyle = v; g.fillRect(x, y, l, h);
  g.fillStyle = '#f7f4ec'; g.fillRect(x + l / 2 - 2, y, 4, h); g.fillRect(x, y + h * 0.45, l, 3); g.strokeStyle = '#f7f4ec'; g.lineWidth = 4; g.strokeRect(x, y, l, h);
  if (volet) for (const s of [x - l / 2 - 9, x + l + 9]) { g.fillStyle = volet; g.fillRect(s, y - 4, l / 2, h + 8); g.fillStyle = 'rgba(0,0,0,.16)'; for (let k = 0; k < h; k += 8) g.fillRect(s + 3, y + k, l / 2 - 6, 2); }
};
let M = null;
function matieres() {
  if (M) return M;
  const mur = (map, r = 0.92) => new THREE.MeshStandardMaterial({ map, roughness: r });
  M = {
    enduit: mur(toile(512, 384, (g, l, h) => { g.fillStyle = '#ecd9b6'; g.fillRect(0, 0, l, h); grain(g, l, h, 4000, '#8d7650', 0.18); fenetre(g, 206, 120, 100, 150, '#4f7f86'); }, 4, 3)),
    collectif: mur(toile(512, 384, (g, l, h) => { g.fillStyle = '#f1e7d3'; g.fillRect(0, 0, l, h); grain(g, l, h, 4000, '#8d8570', 0.15); fenetre(g, 70, 110, 120, 170, null); fenetre(g, 310, 70, 130, 270, null); g.fillStyle = 'rgba(60,66,78,.85)'; for (let k = 0; k < 14; k++) g.fillRect(296 + k * 12, 215, 4, 130); g.fillRect(290, 210, 172, 7); g.fillStyle = '#d8ccb4'; g.fillRect(0, h - 14, l, 14); }, 5, 3)),
    ecole: mur(toile(512, 384, (g, l, h) => { g.fillStyle = '#f3efe4'; g.fillRect(0, 0, l, h); grain(g, l, h, 3000, '#8d8570', 0.12); g.fillStyle = '#d98b3a'; g.fillRect(0, 300, l, 84); fenetre(g, 40, 90, 190, 170, null); fenetre(g, 285, 90, 190, 170, null); }, 6, 3.4)),
    bardage: mur(toile(256, 256, (g, l, h) => { g.fillStyle = '#aab4bd'; g.fillRect(0, 0, l, h); for (let k = 0; k < l; k += 16) { g.fillStyle = 'rgba(255,255,255,.28)'; g.fillRect(k, 0, 5, h); g.fillStyle = 'rgba(20,30,45,.22)'; g.fillRect(k + 9, 0, 4, h); } }, 2, 2), 0.5),
    tuile: mur(toile(256, 256, (g, l, h) => { g.fillStyle = '#b8683f'; g.fillRect(0, 0, l, h); const r = hasard(3); for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) { g.fillStyle = `hsl(${14 + r() * 12},${45 + r() * 14}%,${42 + r() * 16}%)`; g.fillRect(i * 32, j * 32, 30, 31); g.fillStyle = 'rgba(40,12,4,.4)'; g.fillRect(i * 32 + 26, j * 32, 6, 32); g.fillRect(i * 32, j * 32 + 28, 32, 4); g.fillStyle = 'rgba(255,225,195,.22)'; g.fillRect(i * 32 + 8, j * 32, 7, 28); } }, 1.8, 2.4)),
    route: mur(toile(256, 512, (g, l, h) => { g.fillStyle = '#4b4e53'; g.fillRect(0, 0, l, h); grain(g, l, h, 9000, '#1d1f22', 0.4); grain(g, l, h, 5000, '#a9a9a4', 0.25); g.fillStyle = '#f1f1ec'; g.fillRect(l / 2 - 4, 0, 8, 150); g.fillRect(14, 0, 7, h); g.fillRect(l - 21, 0, 7, h); }, 1, 13), 0.95),
    simple: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide }),
    sol: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }),
    trait: new THREE.MeshBasicMaterial({ color: '#f7c42d', side: THREE.DoubleSide, fog: true }),
    fil: new THREE.MeshBasicMaterial({ color: '#f7c42d', side: THREE.DoubleSide, fog: true, transparent: true, opacity: 0.8, depthTest: false, depthWrite: false }), // se voit à travers les maisons
  };
  for (const m of Object.values(M)) m.userData.partage = true;
  return M;
}
// ── formes : x vers la droite, y vers le haut, z vers soi ; uv en mètres ──
function forme(P, U, C) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); if (U) g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); if (C) { const k = new THREE.Color(C); g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: P.length }, (_, i) => [k.r, k.g, k.b][i % 3]), 3)); } g.computeVertexNormals(); return g; }
const quad = (P, U, a, b, c, d, L, H, v0 = 0) => { P.push(...a, ...b, ...c, ...a, ...c, ...d); U.push(0, v0, L, v0, L, v0 + H, 0, v0, L, v0 + H, 0, v0 + H); };
/** Quatre murs l × p, du pied (enterré de 3 m sous z = bas) à h ; le motif tombe juste : un nombre entier de travées. */
function murs(l, p, h, travee, pignon = 0) {
  const P = [], U = [], a = l / 2, b = p / 2, L = Math.max(1, Math.round(l / travee)) * travee, Q = Math.max(1, Math.round(p / travee)) * travee, f = -3;
  quad(P, U, [-a, 0, b], [a, 0, b], [a, h, b], [-a, h, b], L, h); quad(P, U, [a, 0, -b], [-a, 0, -b], [-a, h, -b], [a, h, -b], L, h);
  quad(P, U, [a, 0, b], [a, 0, -b], [a, h, -b], [a, h, b], Q, h); quad(P, U, [-a, 0, -b], [-a, 0, b], [-a, h, b], [-a, h, -b], Q, h);
  for (const [s, t] of [[[-a, b], [a, b]], [[a, -b], [-a, -b]], [[a, b], [a, -b]], [[-a, -b], [-a, b]]]) quad(P, U, [s[0], f, s[1]], [t[0], f, t[1]], [t[0], 0, t[1]], [s[0], 0, s[1]], 0.1, 0.1, 0.02); // soubassement uni
  if (pignon) for (const x of [a, -a]) { const s = Math.sign(x); P.push(x, h, b * s, x, h, -b * s, x, h + pignon, 0); U.push(0, 0.05, 0.3, 0.05, 0.15, 0.2); }
  return forme(P, U);
}
/** Toit à deux pans, faîtage selon x, débord d. */
function pans(l, p, h, montee, d = 0.5) {
  const P = [], U = [], a = l / 2 + d, b = p / 2 + d, y = h - (montee * d) / (p / 2), H = h + montee, r = Math.hypot(b, H - y), e = 0.16;
  for (const s of [1, -1]) { quad(P, U, [-a * s, y + e, b * s], [a * s, y + e, b * s], [a * s, H + e, 0], [-a * s, H + e, 0], 2 * a, r); quad(P, U, [a * s, y, b * s], [-a * s, y, b * s], [-a * s, H, 0], [a * s, H, 0], 2 * a, r); quad(P, U, [-a * s, y, b * s], [a * s, y, b * s], [a * s, y + e, b * s], [-a * s, y + e, b * s], 2 * a, e); for (const x of [a, -a]) quad(P, U, [x, y, b * s], [x, H, 0], [x, H + e, 0], [x, y + e, b * s], r, e); }
  return forme(P, U);
}
const boite = (l, h, p, x, y, z, c) => { const g = new THREE.BoxGeometry(l, h, p).toNonIndexed(); g.translate(x, y, z); return colore(g, c); };
const colore = (g, c) => { const k = new THREE.Color(c), n = g.attributes.position.count; g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n * 3 }, (_, i) => [k.r, k.g, k.b][i % 3]), 3)); g.deleteAttribute('uv'); return g; };
const rond = (r0, r1, h, x, y, z, c, n = 20) => { const g = new THREE.CylinderGeometry(r0, r1, h, n).toNonIndexed(); g.translate(x, y, z); return colore(g, c); };

/** Ce qu'on sait poser. taille : [mot, unité, défaut, min, max, pas] ; cote(n) → { l, p (m, emprise), gens, detail }. */
export const TYPES = {
  maison: { nom: 'Maison', icone: '🏠', taille: ['Surface au sol', 'm²', 120, 60, 300, 10], cote: n => ({ l: Math.sqrt(n * 1.5), p: Math.sqrt(n / 1.5), gens: 3 }) },
  lotissement: { nom: 'Lotissement', icone: '🏘️', taille: ['Nombre de maisons', 'maisons', 16, 4, 60, 2], cote: n => ({ l: Math.max(2, Math.ceil(n / 2)) * 19, p: 58, gens: Math.round(n * 2.6) }) },
  immeuble: { nom: 'Immeuble', icone: '🏢', taille: ['Logements', 'logements', 24, 6, 80, 2], cote: n => { const e = Math.min(6, Math.max(2, Math.round(Math.sqrt(n / 2.2)))); return { l: Math.max(12, (n / e) * 7.5), p: 13, etages: e, gens: Math.round(n * 2) }; } },
  ecole: { nom: 'École ou équipement', icone: '🏫', taille: ['Personnes accueillies', 'personnes', 200, 50, 800, 10], cote: n => ({ l: Math.max(24, Math.sqrt(n * 9) * 1.5), p: Math.max(20, Math.sqrt(n * 9) / 1.1), gens: n, sensible: true }) },
  hangar: { nom: 'Local d’activité', icone: '🏭', taille: ['Surface au sol', 'm²', 1500, 300, 10000, 100], cote: n => ({ l: Math.sqrt(n * 1.6), p: Math.sqrt(n / 1.6), gens: Math.round(n / 70) }) },
  camping: { nom: 'Camping', icone: '⛺', taille: ['Emplacements', 'emplacements', 60, 10, 300, 10], cote: n => { const c = Math.ceil(Math.sqrt(n * 1.4)); return { l: c * 11, p: Math.ceil(n / c) * 11, gens: n * 3, sensible: true }; } },
  evenement: { nom: 'Événement', icone: '🎪', taille: ['Public attendu', 'personnes', 1000, 100, 10000, 100], cote: n => ({ l: Math.max(50, Math.sqrt(n * 3) * 1.3), p: Math.max(40, Math.sqrt(n * 3)), gens: n, sensible: true }) },
  route: { nom: 'Route', icone: '🛣️', trace: true, cote: () => ({ l: 7, p: 7, gens: 0 }) },
};

/** Construit le modèle : un groupe posé en (x, y), déjà tourné. sol(x, y) : altitude du relief du jeu. */
export function fabrique(P, sol) {
  const T = matieres(), G = new THREE.Group(), lots = new Map(), C = TYPES[P.type].cote(P.taille), z0 = sol(P.x, P.y), c = Math.cos(P.cap), s = Math.sin(P.cap);
  const met = (m, g) => { if (!lots.has(m)) lots.set(m, []); lots.get(m).push(g); };
  /** Altitude locale en (u vers la droite, v vers le fond), au-dessus de l'origine du groupe. */
  const alt = (u, v) => sol(P.x + u * c - v * s, P.y + u * s + v * c) - z0;
  /** Pose des formes en (u, v), au plus haut du terrain sous elles, tournées de a. */
  const pose = (u, v, l, p, F, a = 0) => { let y = -1e9; const n = Math.max(1, Math.ceil(l / 8)), q = Math.max(1, Math.ceil(p / 8)); for (let i = 0; i <= n; i++) for (let j = 0; j <= q; j++) { const e = (i / n - 0.5) * l, f = (j / q - 0.5) * p; y = Math.max(y, alt(u + e * Math.cos(a) - f * Math.sin(a), v + e * Math.sin(a) + f * Math.cos(a))); } for (const [m, g] of F) { g.rotateY(a); g.translate(u, y + 0.05, -v); met(m, g); } };
  const nappe = (l, p, u0, v0, couleur, h = 0.16) => { // sol posé sur le relief
    const n = Math.max(2, Math.ceil(l / 4)), q = Math.max(2, Math.ceil(p / 4)), g = new THREE.PlaneGeometry(l, p, n, q), A = g.attributes.position; g.rotateX(-Math.PI / 2);
    for (let i = 0; i < A.count; i++) { const u = A.getX(i) + u0, v = -A.getZ(i) + v0; A.setXYZ(i, u, alt(u, v) + h, -v); }
    g.computeVertexNormals(); met(T.sol, colore(g.toNonIndexed(), couleur));
  };
  const maison = (u, v, l, p, a, k = 0) => { const h = k % 3 === 1 ? 5.9 : 3; pose(u, v, l, p, [[T.enduit, murs(l, p, h, 4, p * 0.17)], [T.tuile, pans(l, p, h, p * 0.17)], [T.simple, boite(1.1, 2.15, 0.12, l * 0.28, 1.08, p / 2 + 0.03, '#6b4a34')], [T.simple, boite(0.7, 1.4, 0.7, -l * 0.25, h + p * 0.17, -p * 0.12, '#c9a88a')]], a); };
  const { l, p } = C;
  if (P.type === 'maison') { nappe(l + 14, p + 14, 0, 0, '#9fb36a', 0.1); nappe(l + 3, p + 3, 0, 0, '#c9bca4'); maison(0, 0, l, p, 0, P.taille > 150 ? 1 : 0); }
  if (P.type === 'lotissement') {
    nappe(l, p, 0, 0, '#a3b56d', 0.1); nappe(l + 8, 6.5, 0, 0, '#5a5d62', 0.24); for (const v of [4.1, -4.1]) nappe(l + 8, 1.5, 0, v, '#c4beb2', 0.3);
    const n = Math.ceil(P.taille / 2); for (let i = 0; i < P.taille; i++) { const u = ((i % n) - (n - 1) / 2) * 19, k = i < n ? 1 : -1, r = ((i * 7919) % 97) / 97; maison(u + r * 2 - 1, k * (17 + r * 3), 11 + r * 2, 8.4 + r, k > 0 ? 0 : Math.PI, i); nappe(3, 9, u + 5, k * 8, '#cdbfa6', 0.2); }
  }
  if (P.type === 'immeuble') { const h = C.etages * 3; nappe(l + 18, p + 20, 0, 0, '#8f9399', 0.12); nappe(l + 4, p + 4, 0, 0, '#c9c3b6'); pose(0, 0, l, p, [[T.collectif, murs(l, p, h, 5, p * 0.14)], [T.tuile, pans(l, p, h, p * 0.14, 0.7)], [T.simple, boite(2.4, 2.5, 0.2, 0, 1.25, p / 2 + 0.06, '#33414f')], [T.simple, boite(3.4, 0.2, 1.6, 0, 2.8, p / 2 + 0.7, '#f1e7d3')]]); }
  if (P.type === 'ecole') { nappe(l + 24, p + 26, 0, 0, '#d2c3a5', 0.12); pose(0, p * 0.25, l, p * 0.42, [[T.ecole, murs(l, p * 0.42, 3.6, 6, p * 0.06)], [T.tuile, pans(l, p * 0.42, 3.6, p * 0.06, 0.8)]]); pose(-l * 0.36, -p * 0.2, l * 0.26, p * 0.46, [[T.ecole, murs(l * 0.26, p * 0.46, 3.6, 6)], [T.simple, boite(l * 0.26 + 1, 0.35, p * 0.46 + 1, 0, 3.75, 0, '#e9e4d8')]]); pose(l * 0.15, -p * 0.32, 10, 4, [[T.simple, rond(0.08, 0.08, 4.5, 0, 2.2, 0, '#dfe3e8', 8)], [T.simple, boite(1.5, 0.9, 0.03, 0.8, 4, 0, '#2f6fb0')]]); }
  if (P.type === 'hangar') { nappe(l + 30, p + 34, 0, 0, '#6a6d72', 0.12); pose(0, 0, l, p, [[T.bardage, murs(l, p, 7, 2, p * 0.05)], [T.bardage, pans(l, p, 7, p * 0.05, 0.3)], ...[-0.3, 0, 0.3].map(k => [T.simple, boite(4, 4.4, 0.15, l * k, 2.2, p / 2 + 0.05, '#e8743b')])]); }
  if (P.type === 'camping') {
    nappe(l + 6, p + 6, 0, 0, '#a9b878', 0.1); const n = Math.round(l / 11); for (let i = 0; i < P.taille; i++) { const u = ((i % n) - (n - 1) / 2) * 11, v = (Math.floor(i / n) - (p / 11 - 1) / 2) * 11, k = (i * 7919) % 5, a = ((i * 104729) % 100) / 100 - 0.5;
      if (k < 2) pose(u, v, 7.5, 3.4, [[T.simple, boite(7.4, 2.5, 3.2, 0, 1.55, 0, '#efe9da')], [T.simple, boite(7.8, 0.18, 3.7, 0, 2.9, 0, '#8d9aa5')], [T.simple, boite(1.5, 1.1, 0.06, -1.7, 1.8, 1.62, '#4a5d6c')], [T.simple, boite(0.9, 2, 0.06, 1.6, 1.35, 1.62, '#7a5b43')]], a);
      else { const t = new THREE.SphereGeometry(1.7, 16, 8, 0, 6.2832, 0, Math.PI / 2).toNonIndexed(); t.scale(1.2, 0.95, 1); pose(u, v, 3.6, 3.4, [[T.simple, colore(t, ['#2f7d4b', '#e8743b', '#2f9dc6'][k - 2])]], a); } }
  }
  if (P.type === 'evenement') {
    nappe(l + 4, p + 4, 0, 0, '#b3b77e', 0.1); const r = Math.min(p * 0.26, 22);
    const t = new THREE.LatheGeometry([[0.01, r * 0.75], [r * 0.12, r * 0.62], [r * 0.5, r * 0.4], [r, 3.4], [r * 1.02, 3.2], [r, 0.4]].map(q => new THREE.Vector2(...q)), 32).toNonIndexed(), k = t.attributes.position, col = []; for (let i = 0; i < k.count; i += 3) { const a = Math.atan2(k.getZ(i) + k.getZ(i + 1) + k.getZ(i + 2), k.getX(i) + k.getX(i + 1) + k.getX(i + 2)), q = new THREE.Color(Math.floor(((a + 10) / Math.PI) * 8) % 2 ? '#d5232f' : '#fff7e6'); for (let j = 0; j < 3; j++) col.push(q.r, q.g, q.b); } t.deleteAttribute('uv'); t.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    pose(-l * 0.25, 0, r, r, [[T.simple, t]]); pose(l * 0.36, 0, 14, 10, [[T.simple, boite(14, 1.2, 9, 0, 0.6, 0, '#3c4250')], [T.simple, boite(14, 0.3, 9, 0, 7.4, 0, '#2a2f3a')], ...[-6.8, 6.8].flatMap(x => [-4.2, 4.2].map(z => [T.simple, boite(0.35, 7.3, 0.35, x, 3.7, z, '#8b95a3')])), [T.simple, boite(13, 5, 0.2, 0, 4, -4, '#6a4ce2')]], -Math.PI / 2);
    const gens = Math.min(260, Math.round(P.taille / 6)), h = hasard(11), teintes = ['#d5232f', '#2f6fb0', '#f7c42d', '#fffdf7', '#2f7d4b', '#1d2b4f', '#e8743b']; for (let i = 0; i < gens; i++) { const u = l * (0.02 + h() * 0.24), v = (h() - 0.5) * p * 0.8, g = new THREE.CapsuleGeometry(0.23, 0.95, 3, 8).toNonIndexed(), e = new THREE.SphereGeometry(0.15, 8, 6).toNonIndexed(); g.translate(0, 0.72, 0); e.translate(0, 1.6, 0); pose(u, v, 0.4, 0.4, [[T.simple, colore(g, teintes[i % 7])], [T.simple, colore(e, '#c99872')]]); }
  }
  if (TYPES[P.type].trace) {
    const R = [], pts = P.trace; for (let i = 0; i < pts.length - 1; i++) { const [a, b] = pts[i], [d, e] = pts[i + 1], n = Math.max(1, Math.ceil(Math.hypot(d - a, e - b) / 6)); for (let k = i ? 1 : 0; k <= n; k++) R.push([a + ((d - a) * k) / n, b + ((e - b) * k) / n]); }
    const ruban = (demi, h, m, couleur) => { const X = [], U = []; let v = 0; const bord = R.map(([x, y], i) => { const a = R[Math.max(0, i - 1)], b = R[Math.min(R.length - 1, i + 1)], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / L, ny = (b[0] - a[0]) / L; if (i) v += Math.hypot(x - R[i - 1][0], y - R[i - 1][1]); const z = Math.max(sol(x, y), sol(x + nx * demi, y + ny * demi), sol(x - nx * demi, y - ny * demi)) - z0 + h; return { g: [x + nx * demi - P.x, z, -(y + ny * demi - P.y)], d: [x - nx * demi - P.x, z, -(y - ny * demi - P.y)], v }; }); for (let i = 1; i < bord.length; i++) { const a = bord[i - 1], b = bord[i]; X.push(...a.d, ...b.d, ...b.g, ...a.d, ...b.g, ...a.g); U.push(1, a.v, 1, b.v, 0, b.v, 1, a.v, 0, b.v, 0, a.v); } met(m, couleur ? forme(X, null, couleur) : forme(X, U)); };
    ruban(4.6, 0.2, T.sol, '#b9ad94'); ruban(3.4, 0.32, T.route); ruban(0.9, 0.8, T.fil);
    for (const [x, y] of [pts[0], pts.at(-1)]) { const z = sol(x, y) - z0; met(T.simple, rond(0.35, 0.35, 26, x - P.x, z + 13, -(y - P.y), '#1d2b4f', 10)); const b = new THREE.SphereGeometry(3, 18, 12).toNonIndexed(); b.translate(x - P.x, z + 27, -(y - P.y)); met(T.simple, colore(b, '#f7c42d')); }
  } else { // liseré doré : on voit ce qui est projet et ce qui existe
    const a = l / 2 + 8, b = p / 2 + 8, X = [], coins = [[-a, -b], [a, -b], [a, b], [-a, b]]; for (let i = 0; i < 4; i++) { const [u0, v0] = coins[i], [u1, v1] = coins[(i + 1) % 4], L = Math.hypot(u1 - u0, v1 - v0), n = Math.ceil(L / 4), nx = (-(v1 - v0) / L) * 0.45, ny = ((u1 - u0) / L) * 0.45; for (let k = 0; k < n; k++) { const f = q => { const u = u0 + ((u1 - u0) * q) / n, v = v0 + ((v1 - v0) * q) / n, y = alt(u, v) + 0.45; return [[u + nx, y, -(v + ny)], [u - nx, y, -(v - ny)]]; }, [A, B] = f(k), [D, E] = f(k + 1); X.push(...A, ...B, ...E, ...A, ...E, ...D); } }
    met(T.trait, forme(X));
  }
  for (const [m, L] of lots) { const g = mergeGeometries(L); if (!g) continue; g.computeBoundingSphere(); const o = new THREE.Mesh(g, m); o.castShadow = m !== T.sol && m !== T.trait && m !== T.route && m !== T.fil; o.receiveShadow = m !== T.trait; o.renderOrder = m === T.fil ? 9 : m === T.sol ? 1 : 0; G.add(o); }
  if (!TYPES[P.type].trace) G.rotation.y = P.cap;
  G.userData.z0 = z0;
  return G;
}
export const jette = G => G?.traverse(o => o.geometry?.dispose());
