// Modèles de végétation. Les arbres (public/nature/arbres.bin) sont fabriqués par outils/blender/arbres_charpentes.py : charpente, rameaux, ombrage propre.
// La petite végétation (vigne, herbe, buissons bas, rochers) est fabriquée ici au démarrage.
// Tous les modèles vont dans UNE texture de sommets : une seule maille, donc un seul appel de dessin, sert à toutes les essences et variantes.
// Chaque modèle tient dans un gabarit de hauteur 1 et de largeur 1 : l'instance donne la vraie hauteur et la vraie largeur.
import * as THREE from 'three';
import { gunzipSync } from 'fflate';

// cases de l'atlas, 8 par ligne (outils/blender/arbres_rameaux.py et arbres_atlas.py)
export const COLONNES = 8,
  LIGNES = 4;
const F = { vigne: 14, romarin: 16, brousse: 17, mimosa: 18, haute: 21, rase: 22, epis: 23, seche: 24, fleurs: 25, ecorce: 28 };
const LARGE = 1536, // 512 sommets de 3 texels par ligne de la texture
  PAR_LIGNE = LARGE / 3;
const hasard = g => {
  let s = (g * 48271) % 2147483647 || 1;
  return (a = 0, b = 1) => {
    s = (s * 48271) % 2147483647;
    return a + ((b - a) * s) / 2147483647;
  };
};
const V = (x, y, z) => new THREE.Vector3(x, y, z);

/** Coordonnées dans l'atlas du point (u, v) d'une case ; petite marge pour ne pas déborder sur la voisine. */
const uvCase = (t, u, v) => {
  const m = 0.006;
  return [((t % COLONNES) + m + u * (1 - 2 * m)) / COLONNES, 1 - (((t / COLONNES) | 0) + 1 - m - v * (1 - 2 * m)) / LIGNES];
};

/** Liste de quadrilatères : position, écart au centre de la carte (mis à l'échelle à part), normale, atlas, teinte, souplesse au vent, rang dans les fondus. */
export class Forme {
  constructor(graine = 1) {
    this.d = []; // 12 nombres par sommet
    this.r = hasard(graine);
  }
  get quads() {
    return this.d.length / 48;
  }
  sommet(p, coin, n, uv, c, souple, rang) {
    const o = v => Math.max(0, Math.min(255, Math.round(v * 127.5)));
    this.d.push(p.x, p.y, p.z, Math.round(uv[0] * 4095) + Math.round(uv[1] * 4095) * 4096);
    this.d.push(coin.x, coin.y, coin.z, o(c[0]) + o(c[1]) * 256 + o(c[2]) * 65536);
    this.d.push(n.x, n.y, n.z, Math.floor(rang * 255) + Math.min(0.99, souple));
  }
  /** Carte de feuillage : centre c, demi-axes a (droite) et b (haut), normale douce n. libre : garde ses proportions quand l'arbre est étiré. */
  carte(c, a, b, n, tuile, teinte, souple, { libre = true, bande = [0, 1], rang = this.r(0.02, 0.98), pied = 1 } = {}) {
    const la = a.length() + 1e-6,
      lb = b.length() + 1e-6,
      nul = V(0, 0, 0);
    for (const [x, y] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ]) {
      const e = V(a.x * x + b.x * y, a.y * x + b.y * y, a.z * x + b.z * y),
        nn = n
          .clone()
          .addScaledVector(a, (x * 0.32) / la)
          .addScaledVector(b, (y * 0.32) / lb)
          .normalize(),
        k = y < 0 ? pied : 1,
        s = Array.isArray(souple) ? souple[y < 0 ? 0 : 1] : souple;
      this.sommet(libre ? c : c.clone().add(e), libre ? e : nul, nn, uvCase(tuile, (x + 1) / 2, bande[y < 0 ? 0 : 1]), [teinte[0] * k, teinte[1] * k, teinte[2] * k], s, rang);
    }
  }
  /** Tube le long des points P (rayons R), écorce répétée ; forme : largeur / hauteur type, pour garder un tronc rond après mise à l'échelle. */
  tube(P, R, cotes, tuile, teinte, forme = 1) {
    let e = null; // repère transporté d'anneau en anneau : le tube ne se vrille pas dans les courbes
    const anneaux = P.map((p, k) => {
      const d = P[Math.min(k + 1, P.length - 1)]
          .clone()
          .sub(P[Math.max(k - 1, 0)])
          .normalize(),
        avant = e || (Math.abs(d.y) > 0.7 ? V(1, 0, 0) : V(0, 1, 0));
      e = avant.clone().addScaledVector(d, -avant.dot(d)).normalize();
      const u = e,
        f = d.clone().cross(u);
      return Array.from({ length: cotes + 1 }, (_, j) => {
        const a = (j / cotes) * 6.2832,
          n = u.clone().multiplyScalar(Math.cos(a)).addScaledVector(f, Math.sin(a));
        return { p: p.clone().add(V((n.x * R[k]) / forme, n.y * R[k], (n.z * R[k]) / forme)), n };
      });
    });
    const nul = V(0, 0, 0);
    for (let k = 0; k + 1 < P.length; k++)
      for (let j = 0; j < cotes; j++)
        for (const [i, q] of [
          [0, 0],
          [0, 1],
          [1, 1],
          [1, 0],
        ]) {
          const s = anneaux[k + i][j + q];
          this.sommet(s.p, nul, s.n, uvCase(tuile, (j + q) / cotes, (k + i) % 2), teinte, 0, 0.5);
        }
  }
  triangle(P, N, UV, C) {
    for (const k of [0, 1, 2, 2]) this.sommet(P[k], V(0, 0, 0), N[k], UV[k], C[k], 0, 0.5);
  }
}

/** Toutes les formes rangées dans une texture de nombres à virgule : 3 texels par sommet, une forme commence toujours en début de ligne. */
export class Catalogue {
  constructor() {
    this.lignes = [];
    this.n = 0;
  }
  /** quads : place réservée, celle de la maille qui dessinera la forme (les sommets en trop, marqués -1, sont ignorés). */
  ajoute(forme, quads = forme.quads) {
    const debut = this.n;
    this.lignes.push([debut, forme.d]);
    this.n += Math.ceil((Math.max(quads, forme.quads) * 4) / PAR_LIGNE);
    return debut;
  }
  texture() {
    const t = new Float32Array(LARGE * this.n * 4).fill(-1);
    for (const [y, d] of this.lignes) t.set(d, y * LARGE * 4);
    const x = new THREE.DataTexture(t, LARGE, this.n, THREE.RGBAFormat, THREE.FloatType);
    x.userData.partage = true;
    x.needsUpdate = true;
    this.lignes.length = 0;
    return x;
  }
}

/** Maille commune : n quadrilatères dont les sommets seront lus dans la texture (l'attribut position ne sert qu'à en fixer le nombre). */
export function maille(n) {
  const g = new THREE.BufferGeometry(),
    I = new Uint16Array(n * 6);
  for (let k = 0; k < n; k++) I.set([0, 1, 2, 0, 2, 3].map(i => k * 4 + i), k * 6);
  g.setAttribute('position', new THREE.BufferAttribute(new Uint8Array(n * 16), 4, true));
  g.setAttribute('normal', g.attributes.position); // sans normales, three.js passerait en facettes plates
  g.setIndex(new THREE.BufferAttribute(I, 1));
  g.userData.partage = true;
  return g;
}

/** Lit arbres.bin et range les modèles au catalogue. Rend { essences:[{nom, forme}], variantes, max, rang(essence, variante, niveau) → ligne }. */
export async function chargeArbres(cat) {
  const rep = await fetch('nature/arbres.bin');
  if (!rep.ok) throw new Error('arbres.bin ' + rep.status);
  const o = gunzipSync(new Uint8Array(await rep.arrayBuffer())),
    b = o.buffer.slice(o.byteOffset, o.byteOffset + o.byteLength),
    lj = new DataView(b).getUint32(0, true),
    m = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, lj)));
  let q = 4 + lj;
  const A = new Int16Array(b, q, m.cartes * 9);
  q += A.byteLength;
  const P = new Int16Array(b, q, m.points * 4);
  q += P.byteLength;
  const N = new Int8Array(b, q, m.cartes * 3);
  q += N.byteLength;
  const C = new Uint8Array(b, q, m.cartes * 8);
  q += C.byteLength;
  const T = new Uint8Array(b, q, m.tubes * 6),
    vec = (t, i, k) => V(t[i] * k, t[i + 1] * k, t[i + 2] * k),
    u = 1 / m.u;
  let c = 0,
    t = 0,
    p = 0;
  const lignes = m.modeles.map((niveaux, i) =>
    niveaux.map(([nc, nt], n) => {
      const f = new Forme(i * 3 + n + 1),
        forme = m.essences[(i / m.variantes) | 0][1];
      for (let k = 0; k < nt; k++, t++) {
        const np = T[t * 6],
          pts = [],
          R = [];
        for (let j = 0; j < np; j++, p++) {
          pts.push(vec(P, p * 4, u));
          R.push(P[p * 4 + 3] * u);
        }
        f.tube(pts, R, T[t * 6 + 1], T[t * 6 + 2], [T[t * 6 + 3] / 127.5, T[t * 6 + 4] / 127.5, T[t * 6 + 5] / 127.5], forme);
      }
      for (let k = 0; k < nc; k++, c++) {
        const e = c * 8,
          teinte = [C[e + 1] / 127.5, C[e + 2] / 127.5, C[e + 3] / 127.5];
        f.carte(vec(A, c * 9, u), vec(A, c * 9 + 3, u), vec(A, c * 9 + 6, u), vec(N, c * 3, 1 / 127), C[e], teinte, C[e + 4] / 255, { bande: [C[e + 5] / 240, C[e + 6] / 240] });
      }
      if (f.quads > m.max[n]) console.warn('modèle trop lourd', i, n, f.quads);
      return cat.ajoute(f, m.max[n]);
    }),
  );
  return {
    essences: m.essences.map(([nom, forme]) => ({ nom, forme })),
    variantes: m.variantes,
    max: m.max,
    ligne: (e, v, n) => lignes[e * m.variantes + v][n],
  };
}

// ── petite végétation ──
/** Pied de vigne palissé : l'instance donne la longueur du tronçon (largeur, le long de x) et la hauteur. */
function vigne(q, graine) {
  const f = new Forme(graine),
    r = f.r,
    t = y => {
      const a = (0.5 + 0.55 * y) * r(0.92, 1.08);
      return [a, a, a * 0.95];
    };
  if (q) {
    f.tube([V(-0.02, -0.05, 0), V(0.035, 0.18, 0.02), V(-0.01, 0.46, 0)], [0.036, 0.024, 0.02], 4, F.ecorce, [0.62, 0.55, 0.48]);
    for (let k = 0; k < 11; k++) {
      const x = -0.44 + (0.88 * (k + 0.5)) / 11,
        y = r(0.36, 0.60),
        z = r(-0.09, 0.09),
        a = k % 3 === 1 ? r(0.8, 1.4) : r(-0.5, 0.5), // une carte sur trois en travers : le rang garde son épaisseur vu dans son axe
        s = r(0.15, 0.22),
        p = r(-0.5, 0.5);
      f.carte(V(x, y + s * 0.8, z), V(Math.cos(a) * s, 0, Math.sin(a) * s), V(p * s * 0.6, s * 1.15, r(-0.06, 0.06)), V(z * 4, 0.6, k % 2 ? 0.7 : -0.7).normalize(), F.vigne, t(y + s), 0.3, { libre: false });
    }
  } else {
    for (let k = 0; k < 5; k++) f.carte(V(-0.4 + 0.2 * k, 0.62, ((k % 2) - 0.5) * 0.14), V(0.17, 0, 0), V(0, 0.36, 0), V(0, 0.7, k % 2 ? 0.7 : -0.7).normalize(), F.vigne, [0.86, 0.86, 0.84], 0.1, { libre: false });
    f.carte(V(0, 0.8, 0), V(0.5, 0, 0), V(0, 0.06, 0.17), V(0, 1, 0), F.vigne, [0.95, 0.95, 0.92], 0.1, { libre: false });
  }
  return f;
}

// part de la case réellement occupée par les brins, du sol à la pointe
const BRINS = { [F.haute]: 0.73, [F.rase]: 0.54, [F.epis]: 0.68, [F.seche]: 0.48, [F.fleurs]: 0.6 };
/** Herbe : cartes verticales à des places et des angles inégaux. etale : part de la largeur occupée ; haut : hauteurs relatives. */
function herbe(graine, tuiles, n, { etale = 0.3, large = 0.34, haut = [0.6, 1], souple = 1, penche = [-0.12, 0.12] } = {}) {
  const f = new Forme(graine),
    r = f.r;
  for (let k = 0; k < n; k++) {
    const a = (Math.PI * (k + r(-0.3, 0.3))) / n,
      p = k * 2.4 + r(0, 0.6),
      m = etale * Math.sqrt((k + 0.3) / n),
      h = r(...haut) / 2,
      l = large * r(0.8, 1.2),
      pen = r(...penche) * (k % 2 ? 1 : -1);
    f.carte(V(Math.cos(p) * m, h * 0.96, Math.sin(p) * m), V(Math.cos(a) * l, 0, Math.sin(a) * l), V(-Math.sin(a) * pen * h, h, Math.cos(a) * pen * h), V(0, 1, 0), tuiles[k % tuiles.length], [1, 1, 1], [0, souple], { libre: false, pied: 0.62, bande: [0, BRINS[tuiles[k % tuiles.length]]] });
  }
  return f;
}

/** Arbrisseau bas (romarin, ciste, genêt) : rameaux en éventail depuis le pied. */
function arbrisseau(graine, tuiles, n, t) {
  const f = new Forme(graine),
    r = f.r;
  for (let k = 0; k < n; k++) {
    const q = (k + 0.5) / n,
      a = k * 2.4 + r(-0.3, 0.3),
      el = 1.45 - 1.25 * q + r(-0.12, 0.12),
      d = V(Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el)),
      s = t * r(0.8, 1.15),
      e = V(r(-1, 1), r(-1, 1), r(-1, 1)).cross(d).normalize(),
      ao = 0.62 + 0.4 * Math.sin(el);
    f.carte(V(d.x * s * 0.95, Math.max(0.12, d.y * s * 1.05 + 0.02), d.z * s * 0.95), e.multiplyScalar(s * 0.85), d.clone().multiplyScalar(s), d.clone().add(V(0, 0.6, 0)).normalize(), tuiles[k % tuiles.length], [ao, ao, ao], 0.35);
  }
  return f;
}

/** Rocher arrondi : boule bosselée, coordonnées pour la texture de roche répétée (divisées par 4 dans la texture de sommets). */
function rocher(graine) {
  const g = new THREE.IcosahedronGeometry(0.5, 1),
    p = g.attributes.position,
    f = new Forme(graine),
    r = f.r,
    ondes = Array.from({ length: 7 }, () => [V(r(-1, 1), r(-1, 1), r(-1, 1)).multiplyScalar(8), r(0, 6)]);
  const b = v => {
    const d = v.clone().normalize();
    let k = 1;
    for (const [w, h] of ondes) k += 0.06 * Math.sin(d.dot(w) + h);
    d.multiplyScalar(0.5 * k);
    d.y = d.y * 0.8 + 0.22;
    return d;
  };
  for (let i = 0; i < p.count; i += 3) {
    const t = [0, 1, 2].map(j => b(V(p.getX(i + j), p.getY(i + j), p.getZ(i + j)))),
      n = t[1].clone().sub(t[0]).cross(t[2].clone().sub(t[0])).normalize(),
      N = t.map(q => q.clone().sub(V(0, 0.22, 0)).normalize().multiplyScalar(1.2).add(n).normalize()),
      UV = t.map(q => [(q.x * 0.7 + q.z * 0.35 + 2) / 4, (q.y * 0.8 + q.z * 0.6 + 2) / 4]),
      C = t.map(q => [1.22, 1.18, 1.1].map(k => k * (0.62 + 0.55 * Math.max(0, q.y))));
    f.triangle(t, N, UV, C);
  }
  return f;
}

/** Petite végétation posée seulement près du joueur : plusieurs formes par sorte, tirées au hasard à la pose. */
export const PETITS = {
  vigne: () => [vigne(1, 31), vigne(1, 32), vigne(1, 33)],
  rang: () => [vigne(0, 34)],
  gazon: () => [1, 2, 3].map(k => herbe(40 + k, [F.rase, F.rase, F.haute], 4, { etale: 0.42, large: 0.33, haut: [0.55, 1], penche: [0.3, 1.5] })),
  gazonSec: () => [1, 2, 3].map(k => herbe(50 + k, [F.seche, F.seche, F.rase], 4, { etale: 0.42, large: 0.33, haut: [0.55, 1], penche: [0.3, 1.5] })),
  verte: () => [herbe(61, [F.haute], 4), herbe(62, [F.haute, F.rase], 5), herbe(63, [F.fleurs, F.haute], 4)],
  epis: () => [herbe(71, [F.epis], 4), herbe(72, [F.epis, F.seche], 5), herbe(73, [F.seche, F.haute], 5)],
  buisson: () => [arbrisseau(81, [F.romarin], 15, 0.5), arbrisseau(82, [F.brousse], 14, 0.5), arbrisseau(83, [F.romarin, F.brousse], 15, 0.48)],
  genet: () => [arbrisseau(84, [F.mimosa, F.romarin], 15, 0.5)],
  rocher: () => [rocher(91), rocher(92), rocher(93)],
};
