// Passages sous une route ou une voie ferrée : le talus ou le mur de la route du dessus descendait tout droit devant l'ouverture, et l'on entrait dans un mur.
// À l'arrivée d'un bloc, avant l'envoi à la carte graphique, ces faces sont découpées au gabarit du passage : la largeur du cadre en béton, 4,4 m de haut.
import * as THREE from 'three';

const HAUT = 4.38, // sous le plafond du cadre (4,40 m, voir routes_ouvrages.py)
  BORD = 0.46, // jusqu'à la face intérieure des murs du cadre
  AVANT = 3, // dégagé aussi juste devant l'entrée
  VEUT = { trottoir: () => true, bordure: () => true, ouvrage: s => s === 9 || s === 10 || s === 11 }; // 9 : mur de pierre, 10 : glissière en métal, 11 : béton (muret central de la route du dessus)

/** Gabarits d'un bloc : un par segment de route souterraine, dans le repère du bloc (x est, y nord). */
function gabarits(b) {
  const G = [];
  for (const r of b.meta.routes || []) {
    if (r.niv >= 0 || r.n > 5) continue;
    const p = r.p,
      n = p.length / 3;
    for (let i = 0; i < n - 1; i++) {
      const x = p[i * 3] - b.x0,
        y = p[i * 3 + 1] - b.y0,
        dx = p[i * 3 + 3] - p[i * 3],
        dy = p[i * 3 + 4] - p[i * 3 + 1],
        L = Math.hypot(dx, dy);
      if (L < 0.05) continue;
      G.push({ x, y, tx: dx / L, ty: dy / L, a: i ? -0.05 : -AVANT, b: L + (i < n - 2 ? 0.05 : AVANT), z: p[i * 3 + 2], pente: (p[i * 3 + 5] - p[i * 3 + 2]) / L, l: r.l / 2 + BORD });
    }
  }
  return G;
}
// un sommet : [x, y, z, r, v, b, u, w] ; les six faces du gabarit, positives dehors ; r : retrait, pour que le cadre et ses trottoirs, en béton eux aussi, restent entiers
const faces = (g, r) => [
  s => (s[0] - g.x) * -g.ty + (s[1] - g.y) * g.tx - g.l + r,
  s => -((s[0] - g.x) * -g.ty + (s[1] - g.y) * g.tx) - g.l + r,
  s => g.a - ((s[0] - g.x) * g.tx + (s[1] - g.y) * g.ty),
  s => (s[0] - g.x) * g.tx + (s[1] - g.y) * g.ty - g.b,
  s => s[2] - (g.z + g.pente * ((s[0] - g.x) * g.tx + (s[1] - g.y) * g.ty)) - HAUT + r / 5,
  s => g.z + g.pente * ((s[0] - g.x) * g.tx + (s[1] - g.y) * g.ty) + 0.1 - s[2],
];
/** Coupe un polygone convexe par une face : [partie dehors, partie dedans]. */
function coupe(P, f) {
  const D = P.map(f),
    dehors = [],
    dedans = [];
  for (let i = 0; i < P.length; i++) {
    const j = (i + 1) % P.length;
    (D[i] >= 0 ? dehors : dedans).push(P[i]);
    if (D[i] >= 0 !== D[j] >= 0) {
      const t = D[i] / (D[i] - D[j]),
        m = P[i].map((v, k) => v + (P[j][k] - v) * t);
      dehors.push(m);
      dedans.push(m);
    }
  }
  return [dehors, dedans];
}
/** Le polygone sans ce qui est dans le gabarit : liste de morceaux, ou null s'il n'y entre pas. */
function sans(P, F) {
  const morceaux = [];
  let reste = P;
  for (const f of F) {
    const [dehors, dedans] = coupe(reste, f);
    if (dedans.length < 3) return null;
    if (dehors.length > 2) morceaux.push(dehors);
    reste = dedans;
  }
  return morceaux;
}

function degage(o, G) {
  const veut = VEUT[o.name],
    { position: A, color: C, uv: U, sty: S } = o.geometry.attributes;
  if (!veut || !A?.array?.length || !S?.array?.length) return null;
  const p = A.array,
    c = C.array,
    u = U?.array,
    s = S.array,
    ex = o.scale.x / 65535,
    ey = o.scale.y / 65535,
    ez = o.scale.z / 65535,
    { x: ox, y: oy, z: oz } = o.position,
    neuf = [];
  // boîtes des gabarits : presque tous les triangles s'écartent ici
  const B = G.map(g => {
    const xs = [g.x + g.tx * g.a, g.x + g.tx * g.b],
      ys = [g.y + g.ty * g.a, g.y + g.ty * g.b];
    return [Math.min(...xs) - g.l, Math.min(...ys) - g.l, Math.max(...xs) + g.l, Math.max(...ys) + g.l];
  });
  for (let t = 0; t < s.length; t += 3) {
    if (!veut(s[t])) continue;
    const x0 = ox + p[t * 3] * ex,
      x1 = ox + p[t * 3 + 3] * ex,
      x2 = ox + p[t * 3 + 6] * ex,
      y0 = -oz - p[t * 3 + 2] * ez,
      y1 = -oz - p[t * 3 + 5] * ez,
      y2 = -oz - p[t * 3 + 8] * ez,
      a = Math.min(x0, x1, x2),
      d = Math.max(x0, x1, x2),
      e = Math.min(y0, y1, y2),
      f = Math.max(y0, y1, y2);
    let morceaux = null;
    for (let k = 0; k < G.length; k++) {
      if (a > B[k][2] || d < B[k][0] || e > B[k][3] || f < B[k][1]) continue;
      const F = s[t] === 11 ? (G[k].beton ||= faces(G[k], BORD + 0.05)) : (G[k].faces ||= faces(G[k], 0));
      if (!morceaux) {
        const T = [0, 1, 2].map(i => {
            const v = t + i;
            return [[x0, x1, x2][i], [y0, y1, y2][i], oy + p[v * 3 + 1] * ey, c[v * 3], c[v * 3 + 1], c[v * 3 + 2], u ? u[v * 2] : 0, u ? u[v * 2 + 1] : 0];
          }),
          M = sans(T, F);
        if (M) morceaux = M;
      } else morceaux = morceaux.flatMap(P => sans(P, F) || [P]);
    }
    if (!morceaux) continue;
    for (const P of morceaux) for (let i = 1; i < P.length - 1; i++) for (const q of [P[0], P[i], P[i + 1]]) neuf.push([...q, s[t]]);
    for (let i = 1; i < 3; i++) for (let k = 0; k < 3; k++) p[(t + i) * 3 + k] = p[t * 3 + k]; // la face d'origine se réduit à un point
  }
  if (!neuf.length) return null;
  const n = neuf.length,
    g = new THREE.BufferGeometry(),
    met = (nom, taille, f) => {
      const T = new Float32Array(n * taille);
      for (let i = 0; i < n; i++) f(T, i * taille, neuf[i]);
      g.setAttribute(nom, new THREE.BufferAttribute(T, taille));
    };
  met('position', 3, (T, i, q) => T.set([q[0], q[2], -q[1]], i));
  met('color', 3, (T, i, q) => T.set([q[3] / 255, q[4] / 255, q[5] / 255], i));
  met('uv', 2, (T, i, q) => T.set([q[6], q[7]], i));
  met('sty', 1, (T, i, q) => (T[i] = q[8]));
  g.computeBoundingSphere();
  const m = new THREE.Mesh(g, o.material);
  m.name = 'passage';
  m.receiveShadow = o.receiveShadow;
  m.castShadow = o.castShadow;
  m.renderOrder = o.renderOrder;
  m.matrixAutoUpdate = false;
  return m;
}

export function init(J) {
  J.monde.surBloc(function* (b) {
    const G = gabarits(b);
    if (!G.length) return;
    const pose = m => m && (b.mort ? m.geometry.dispose() : b.groupe.add(m));
    // les faces vues de près arrivent plus tard. La pièce découpée se pose juste après, jamais pendant l'annonce : three.js réutilise le même message pour tous les ajouts,
    // et les écouteurs suivants y liraient un objet vide (le bloc perdait alors tous ses détails proches)
    b.groupe.addEventListener('childadded', ({ child }) => {
      const m = child.name === 'bordure' && degage(child, G);
      if (m) queueMicrotask(() => pose(m));
    });
    for (const o of [...b.groupe.children])
      if (VEUT[o.name]) {
        pose(degage(o, G));
        yield;
      }
  });
}
