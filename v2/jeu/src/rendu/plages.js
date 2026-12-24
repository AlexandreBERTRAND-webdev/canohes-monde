// Domaine Lointain et ciel : n'envoyer à la carte graphique que ce qui est dans le champ. Une tuile de 500 m compte jusqu'à 64 cases d'une soixantaine de mètres,
// ses triangles sont rangés case par case (noyau/travailleur.js, ou `range` pour les maillages à indices) ; à chaque passe (vue, puis chaque carte d'ombre)
// on ne dessine que les cases vues, en UN appel (WEBGL_multi_draw). Mêmes économies pour les objets répétés : voir exemplaires.js.
import * as THREE from 'three';

const MAX = 64;
const plage = () => ({ n: 0, total: 0, debuts: new Int32Array(MAX), nombres: new Int32Array(MAX), octets: new Int32Array(MAX) });
const E = { ombres: new Map(), oeil: new THREE.Vector3(), courant: null, J: null, ext: null, tout: false, enRevue: false, groupes: [] };

// ── ce qui porte ombre, et jusqu'où : [carte proche, carte lointaine], en m depuis la caméra (0 = jamais) ──
const OMBRE = [
  [/^(mobilier|objets)/, 80, 110],
  [/^(piétons|trafic|voiture garée)/, 70, 0],
  [/^plein/, 90, 260],
];
/** Au-delà de cette distance (m) une couche ne se voit plus : portée par niveau de qualité. */
const PORTEE = {
  details: [70, 100, 170, 250],
  bordure: [70, 110, 220, 300],
  mobilier: [150, 210, 330, 460],
  trottoir: [260, 380, 700, 1100],
  marquage: [220, 320, 600, 900],
  plein: [600, 900], // au loin sur tablette, la photo du sol montre déjà ces petites pièces, la chaussée et les rails
  rail: [500, 800, 1800, 2500],
  chaussee: [900, 1300],
};
/** Bâtiments : en deçà, la version complète du lot de 125 m ; au-delà, la version simplifiée. */
const MURS_PRES = [110, 150, 240, 320];

/** À appeler une fois le moteur créé : les appels de dessin d'une tuile découpée deviennent des appels à plusieurs plages. */
export function init(J) {
  E.J = J;
  entreVueEtOmbres(J.renderer);
  const gl = J.renderer.getContext(),
    ext = (E.ext = gl.getExtension('WEBGL_multi_draw')),
    tableaux = gl.drawArrays.bind(gl),
    indices = gl.drawElements.bind(gl);
  gl.drawArrays = (mode, debut, nombre) => {
    const p = E.courant;
    if (!p) return tableaux(mode, debut, nombre);
    if (ext) return ext.multiDrawArraysWEBGL(mode, p.debuts, 0, p.nombres, 0, p.n);
    for (let i = 0; i < p.n; i++) tableaux(mode, p.debuts[i], p.nombres[i]);
  };
  gl.drawElements = (mode, nombre, type, debut) => {
    const p = E.courant;
    if (!p) return indices(mode, nombre, type, debut);
    const o = type === gl.UNSIGNED_INT ? 4 : 2;
    for (let i = 0; i < p.n; i++) p.octets[i] = p.debuts[i] * o;
    if (ext) return ext.multiDrawElementsWEBGL(mode, p.nombres, 0, type, p.octets, 0, p.n);
    for (let i = 0; i < p.n; i++) indices(mode, p.nombres[i], type, p.octets[i]);
  };
}
// ── blocs entiers hors du champ : la vue et les ombres ne parcourent pas leurs objets (une soixantaine de blocs, un millier d'objets, à chaque image) ──
const MARGE = 60; // un arbre, un toit ou un câble dépasse un peu de son bloc
/** Le bloc touche-t-il ce cadre ? Hauteurs : le relief, plus de quoi loger clochers, pylônes et éoliennes. */
function blocVu(cadre, b) {
  const { x, z } = b.groupe.position,
    [bas, haut] = b.hauteurs,
    m = b.deborde || MARGE; // un phare éclaire bien plus loin que son bloc
  return situe(cadre.planes, x - m, bas, z - b.cote - m, x + b.cote + m, haut, z + m) > 0;
}
/** Avant le rendu : ce que chaque bloc doit à la vue (cadre) et aux cartes d'ombre à refaire (lumières). */
export function cadreBlocs(blocs, cadre, lumieres) {
  const L = E.groupes;
  L.length = 0;
  if (E.tout) return;
  const cartes = lumieres.filter(s => s.castShadow && s.shadow.needsUpdate).map(s => s.shadow.getFrustum(0));
  for (const T of blocs)
    for (const b of T.values()) {
      if (!b.pret || !b.hauteurs || !b.groupe.visible) continue;
      const vu = blocVu(cadre, b),
        ombre = !b.leger && cartes.some(c => blocVu(c, b));
      if (!vu || !ombre) L.push([b.groupe, vu, ombre]);
    }
}
const phase = k => {
  for (const g of E.groupes) g[0].visible = k ? g[k] : true;
};
/** Le rendu passe d'abord en revue la scène pour la vue, puis pour les ombres : les blocs changent de rôle entre les deux. */
export const revue = f => {
  phase(1);
  E.enRevue = true;
  try {
    f();
  } finally {
    E.enRevue = false;
    phase(0);
  }
};
function entreVueEtOmbres(r) {
  const S = r.shadowMap,
    dessine = S.render;
  S.render = function (...a) {
    if (E.enRevue) phase(2); // les autres dessins (lointain, finitions, envois en avance) ne touchent pas aux blocs
    dessine.apply(this, a);
  };
}

/** Déclare les cartes d'ombre : cadre de la caméra de lumière → rang de la cascade. */
export const cascades = L => {
  E.ombres.clear();
  L.forEach((s, i) => E.ombres.set(s.shadow.getFrustum(0), i));
};
export const oeil = p => E.oeil.copy(p);

export const porteeOmbre = (nom, rang) => {
  for (const [re, pres, loin] of OMBRE) if (re.test(nom)) return (rang ? loin : pres) * (E.J?.qualite.niveau < 2 ? 0.7 : 1);
  return 1e9;
};

/** Boîte entièrement dehors (0), à cheval (1) ou dedans (2). Boîte en repère de la scène. */
function situe(plans, x0, y0, z0, x1, y1, z1) {
  let r = 2;
  for (let i = 0; i < 6; i++) {
    const p = plans[i],
      n = p.normal,
      a = n.x > 0,
      b = n.y > 0,
      c = n.z > 0;
    if (n.x * (a ? x1 : x0) + n.y * (b ? y1 : y0) + n.z * (c ? z1 : z0) + p.constant < 0) return 0;
    if (r === 2 && n.x * (a ? x0 : x1) + n.y * (b ? y0 : y1) + n.z * (c ? z0 : z1) + p.constant < 0) r = 1;
  }
  return r;
}

/** Pour chaque lot de bâtiments : 1 si l'oeil est assez près pour la version complète. */
function lotsPres(C, m) {
  const R = MURS_PRES[E.J.qualite.niveau] ** 2,
    { x: X, y: Y, z: Z } = E.oeil,
    L = C.lots;
  for (let l = 0; l < 17; l++) {
    const q = l * 6;
    if (L[q] > 1e8) continue;
    const x0 = m[12] + m[0] * L[q],
      x1 = m[12] + m[0] * L[q + 3],
      y1 = m[13] + m[5] * L[q + 4],
      z0 = m[14] + m[10] * L[q + 2],
      z1 = m[14] + m[10] * L[q + 5];
    const dx = Math.max(x0 - X, 0, X - x1),
      dy = Math.max(Y - y1, 0),
      dz = Math.max(z0 - Z, 0, Z - z1);
    C.pres[l] = dx * dx + dy * dy + dz * dz < R * (C.pres[l] ? 1.15 : 1) ? 1 : 0; // un peu de marge : pas de va-et-vient au bord
  }
}

/** Choisit les cases vues par un cadre, et fond celles qui se suivent. Rend vrai s'il y en a. */
function choisit(o, cadre) {
  const C = o.userData.cases,
    rang = E.ombres.get(cadre),
    p = rang === undefined ? C.vue : C.ombre,
    m = o.matrixWorld.elements,
    ex = m[0],
    ey = m[5],
    ez = m[10],
    tx = m[12],
    ty = m[13],
    tz = m[14],
    B = C.boites,
    n = C.debuts.length;
  const loin = rang === undefined ? C.portee?.[E.J.qualite.niveau] || 1e9 : C.porteesOmbre[rang];
  p.n = p.total = 0;
  if (!loin) return false;
  if (C.genre) lotsPres(C, m);
  const simple = rang === 1; // la carte d'ombre lointaine se contente partout de la version simplifiée des bâtiments
  const l2 = loin * loin,
    X = E.oeil.x,
    Y = E.oeil.y,
    Z = E.oeil.z;
  let fin = -1;
  for (let k = 0; k < n; k++) {
    if (C.genre && C.genre[k] && C.genre[k] !== (simple ? 2 : 2 - C.pres[C.lot[k]])) continue; // l'autre version de ce lot
    if (C.version && C.version[k] && C.version[k] !== ((C.masque >> C.carre[k]) & 1 ? 1 : 2)) continue; // l'autre version de ce carré d'objets (objets/tuiles.js)
    const q = k * 6,
      x0 = tx + ex * B[q],
      y0 = ty + ey * B[q + 1],
      z0 = tz + ez * B[q + 2],
      x1 = tx + ex * B[q + 3],
      y1 = ty + ey * B[q + 4],
      z1 = tz + ez * B[q + 5];
    if (loin < 1e8) {
      const dx = Math.max(x0 - X, 0, X - x1),
        dy = Math.max(y0 - Y, 0, Y - y1),
        dz = Math.max(z0 - Z, 0, Z - z1);
      if (dx * dx + dy * dy + dz * dz > l2) continue;
    }
    if (!situe(cadre.planes, x0, y0, z0, x1, y1, z1)) continue;
    const a = C.debuts[k],
      b = C.fins[k];
    if (a === fin) p.nombres[p.n - 1] += b - a;
    else {
      p.debuts[p.n] = a;
      p.nombres[p.n++] = b - a;
    }
    fin = b;
    p.total += b - a;
  }
  return p.n > 0;
}

const avant = (o, p, g) => {
  E.courant = p;
  g.drawRange.start = 0;
  g.drawRange.count = p.total; // ce que three.js compte dans ses mesures
};
const apres = (o, g) => {
  E.courant = null;
  g.drawRange.count = Infinity;
};
const FONCTIONS = {
  intersectsFrustum(cadre) {
    return THREE.Mesh.prototype.intersectsFrustum.call(this, cadre) && choisit(this, cadre);
  },
  onBeforeRender(r, s, c, g) {
    avant(this, this.userData.cases.vue, g);
  },
  onAfterRender(r, s, c, g) {
    apres(this, g);
  },
  onBeforeShadow(r, o, c, sc, g) {
    avant(this, this.userData.cases.ombre, g);
  },
  onAfterShadow(r, o, c, sc, g) {
    apres(this, g);
  },
};

/** Met un maillage au régime des cases. cases = { debuts, fins, boites }, boîtes dans le repère du maillage (6 nombres par case) ; bâtiments : { lot, genre, lots } en plus (travailleur.js). */
export function decoupe(o, cases) {
  o.userData.cases = { ...cases, vue: plage(), ombre: plage(), portee: PORTEE[o.name], porteesOmbre: [porteeOmbre(o.name, 0), porteeOmbre(o.name, 1)], ...(cases.genre && { pres: new Uint8Array(17) }) };
  Object.assign(o, FONCTIONS);
}

/**
 * Derrière l'écran d'attente : la prochaine image dessine un peu de TOUT, vues et ombres comprises, même hors du champ, caché ou encore vide (piétons et trafic à venir).
 * Chaque shader est ainsi prêt avant de jouer. Rend la fonction qui remet tout en ordre.
 */
export function montreTout(scene) {
  const L = [],
    retiens = (o, cle, v) => {
      L.push([o, cle, o[cle]]);
      o[cle] = v;
    };
  const vois = o => {
    if (o.isLight) return; // une lumière de plus changerait tous les shaders
    if (!o.visible) {
      let lampe = false;
      o.traverse(q => (lampe ||= q.isLight));
      if (lampe) return;
      retiens(o, 'visible', true);
    }
    for (const q of o.children) vois(q);
    if (!o.geometry) return;
    if (o.isInstancedMesh && !o.count && o.instanceMatrix.count && o.geometry.attributes.position) retiens(o, 'count', 1);
    if (!o.frustumCulled) return;
    retiens(o, 'frustumCulled', false);
    const C = o.userData.cases;
    if (C)
      for (const p of [C.vue, C.ombre]) {
        p.n = 1;
        p.debuts[0] = C.debuts[0];
        p.total = p.nombres[0] = C.fins[0] - C.debuts[0];
      }
  };
  vois(scene);
  E.tout = true;
  return () => {
    E.tout = false;
    L.forEach(([o, cle, v]) => (o[cle] = v));
  };
}

export const CALQUE_LOIN = 5;
/** Seuls les objets de ce calque passent dans la carte d'ombre lointaine : le décor des blocs, pas les véhicules ni les passants. */
export const ombreLoin = o => {
  if (o.castShadow && porteeOmbre(o.name, 1) > 0) o.layers.enable(CALQUE_LOIN);
};

/** Portée de l'ombre des petits objets entiers (sans cases) : à appeler sur un maillage qui porte ombre. */
export function limiteOmbre(o) {
  const L = [porteeOmbre(o.name, 0), porteeOmbre(o.name, 1)];
  if (L[0] > 1e8 && L[1] > 1e8) return;
  const base = o.intersectsFrustum;
  o.intersectsFrustum = function (cadre) {
    const rang = E.ombres.get(cadre);
    if (rang !== undefined) {
      if (!L[rang]) return false;
      const s = this.geometry.boundingSphere,
        m = this.matrixWorld.elements;
      if (s && Math.hypot(m[12] + s.center.x - E.oeil.x, m[13] + s.center.y - E.oeil.y, m[14] + s.center.z - E.oeil.z) - s.radius > L[rang]) return false;
    }
    return base.call(this, cadre);
  };
}

/**
 * Range un maillage à indices par cases, sans figer le jeu : générateur, une étape = une à deux millisecondes. Pour les tuiles d'objets (mobilier, clôtures),
 * dont les triangles arrivent dans le désordre.
 */
export function* range(o, cote = 31) {
  const g = o.geometry,
    I = g.index?.array,
    P = g.attributes.position?.array;
  if (!I || !P || g.isInstancedBufferGeometry || I.length < 1500 || g.groups.length || o.userData.cases) return;
  if (!g.boundingBox) g.computeBoundingBox();
  const b = g.boundingBox,
    nx = Math.min(8, Math.max(1, Math.round((b.max.x - b.min.x) / cote))),
    nz = Math.min(8, Math.max(1, Math.round((b.max.z - b.min.z) / cote)));
  if (nx * nz < 2) return;
  const nt = I.length / 3,
    cas = new Uint8Array(nt),
    nb = new Uint32Array(65),
    B = new Float32Array(64 * 6),
    kx = nx / (b.max.x - b.min.x + 1e-3),
    kz = nz / (b.max.z - b.min.z + 1e-3);
  for (let e = 0; e < B.length; e++) B[e] = e % 6 < 3 ? 1e9 : -1e9;
  for (let t = 0; t < nt; t++) {
    const a = I[t * 3] * 3,
      i = ((P[a] - b.min.x) * kx) | 0,
      j = ((P[a + 2] - b.min.z) * kz) | 0,
      c = Math.min(63, rangZ(i, j));
    cas[t] = c;
    nb[c + 1]++;
    for (let s = 0; s < 3; s++)
      for (let k = 0, q = I[t * 3 + s] * 3; k < 3; k++) {
        const v = P[q + k],
          e = c * 6 + k;
        if (v < B[e]) B[e] = v;
        if (v > B[e + 3]) B[e + 3] = v;
      }
    if ((t & 16383) === 16383) yield;
  }
  yield;
  for (let c = 0; c < 64; c++) nb[c + 1] += nb[c];
  const va = nb.slice(0, 64),
    R = new I.constructor(I.length);
  for (let t = 0; t < nt; t++) {
    const d = va[cas[t]]++ * 3;
    R[d] = I[t * 3];
    R[d + 1] = I[t * 3 + 1];
    R[d + 2] = I[t * 3 + 2];
  }
  const debuts = [],
    fins = [],
    boites = [];
  for (let c = 0; c < 64; c++)
    if (nb[c + 1] > nb[c]) {
      debuts.push(nb[c] * 3);
      fins.push(nb[c + 1] * 3);
      boites.push(...B.subarray(c * 6, c * 6 + 6));
    }
  g.setIndex(new THREE.BufferAttribute(R, 1));
  decoupe(o, { debuts: Uint32Array.from(debuts), fins: Uint32Array.from(fins), boites: Float32Array.from(boites) });
}
const rangZ = (i, j) => (i & 1) | ((j & 1) << 1) | ((i & 2) << 1) | ((j & 2) << 2) | ((i & 4) << 2) | ((j & 4) << 3);
