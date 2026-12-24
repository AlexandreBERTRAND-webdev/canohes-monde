// Domaine Panneaux et décor : commerces et lieux publics (b.meta.decor.commerces). Bandeau sur la façade, store, enseigne en drapeau, croix de pharmacie animée, carotte de tabac, drapeaux.
// J.objets.lieuProche(x, y) → { nom, type, couleur, lien, x, y } : lieu à moins de 22 m, avec sa fiche Google Maps (avis), comme dans la version 1.
import * as THREE from 'three';
import { bandeau, couleurs, drapeau, genreDe, plaquePublique, PLAQUES } from './enseignes.js';
import { forme, boite, latte, profil, tube, fil } from './formes.js';
import { pose, rvb } from './lettres.js';
import { flotte } from './monuments.js';
import { branche } from './totems.js';

const F = {};
function formes() {
  F.store = forme([
    [
      profil(
        [
          [0, 0],
          [1.05, -0.42],
          [1.05, -0.62],
          [1.03, -0.62],
          [1.03, -0.44],
          [0, -0.03],
        ],
        1,
        0,
      ),
      { col: 0xffffff, r: 0.85, teinte: true },
    ],
  ]); // largeur 1, étirée
  F.bras = forme([[latte(0.5, 0.03, 0.03), { x: 0.25, col: 0x2a2d30, m: 0.4 }]]);
  F.croix = forme([
    [boite(0.16, 0.95, 0.32, 0.03), { col: 0x14301f, r: 0.5 }],
    [boite(0.16, 0.32, 0.95, 0.03), { col: 0x14301f, r: 0.5 }],
    [latte(0.5, 0.04, 0.04), { x: 0, z: -0.6, ry: Math.PI / 2, col: 0x2a2d30, m: 0.4 }],
  ]);
  F.carotte = forme([
    [
      profil(
        [
          [-0.16, 0.62],
          [0.16, 0.62],
          [0.27, 0],
          [0.16, -0.62],
          [-0.16, -0.62],
          [-0.27, 0],
        ].map(([a, b]) => [a, b]),
        0.16,
        0.02,
      ),
      { ry: 0, col: 0xc4161c, r: 0.35, lu: 0.5 },
    ],
    [boite(0.3, 0.1, 0.17, 0.02), { col: 0xf4f0e6, r: 0.4 }],
  ]);
  F.rampe = forme([
    [
      fil(
        [
          [0, 0, 0],
          [0.18, 0.12, 0],
          [0.34, 0.02, 0],
        ],
        0.012,
        8,
        5,
      ),
      { col: 0x2a2d30, m: 0.5 },
    ],
    [tube(0.05, 0.02, 0.09, 8), { x: 0.34, y: -0.06, col: 0x2a2d30, m: 0.4 }],
    [tube(0.035, 0.035, 0.012, 8), { x: 0.34, y: -0.07, col: 0xffe6b8, lu: 1 }],
  ]);
  F.mat = forme([[tube(0.022, 0.016, 1.7, 8), { rz: -0.85, col: 0xf0efe8 }]]);
}

export function init(J) {
  const T = J.objets && J.objets.tuiles;
  if (!T) return;
  formes();
  branche(T); // totems et stations-service
  const lieux = new Map(),
    croix = croixAnimees(J);
  T.indexeur(b => {
    const D = b.meta.decor;
    if (!D || !D.commerces) return;
    const L = [];
    for (const c of D.commerces) {
      T.ranger(b, 'commerces', c[0], c[1], c);
      const [g, nom] = [c[6], c[7]],
        t = genreDe(g);
      // seulement les lieux qui ont une façade et une enseigne dans le jeu : les autres ne se voient pas
      if (c[4] || g === 'amenity:fuel') L.push({ nom: nom || t[0], type: t[0], couleur: couleurs(g, nom, c[11])[0], x: b.x0 + c[0], y: b.y0 + c[1], z: c[2], cap: c[3], grand: !!c[12], partout: g === 'amenity:fuel' });
      if (g === 'amenity:pharmacy' && c[4]) croix.ajoute(b, c);
    }
    lieux.set(b, L);
    for (const [k, g] of [
      ['mairie', 0],
      ['ecole', 1],
    ])
      if (D.o && D.o[k]) {
        const a = b.tab(D.o[k]);
        for (let i = 0; i < a.length; i += 5) T.ranger(b, 'entrees', a[i], a[i + 1], [g, a[i], a[i + 1], a[i + 2], a[i + 3]]);
      }
  });
  J.monde.surDecharge(b => {
    lieux.delete(b);
    croix.retire(b);
  });
  T.batisseur(function* (t) {
    let n = 0;
    for (const c of t.elements('commerces')) {
      commerce(t, c);
      if (++n % 6 === 0) yield;
    }
    for (const e of t.elements('entrees')) entree(t, e);
  });
  J.objets.croix = croix;
  /** Vrai si un bâtiment coupe la vue : au moins 3 m d'obstacle sur la ligne (un muret ou une voiture garée ne cachent pas une enseigne). */
  const cache = (x, y, dx, dy, e) => {
    let n = 0;
    for (let k = 2; k < e - 1.5; k++) if (J.monde.obstacleEn(x + (dx * k) / e, y + (dy * k) / e) && ++n > 2) return true;
    return false;
  };
  /** Lieu que le joueur a sous les yeux : à moins de r mètres (22 de plus pour une grande enseigne, qui se lit du parking), vu du côté de sa façade, au même niveau, et devant lui (ou tout contre). */
  J.objets.lieuProche = (x, y, r = 22) => {
    const b = J.monde.blocEn(x, y),
      S = J.joueur;
    let m = null,
      d = r;
    for (const l of (b && lieux.get(b)) || []) {
      const dx = l.x - x,
        dy = l.y - y,
        e = Math.hypot(dx, dy),
        w = l.grand ? Math.max(0.5, e - 22) : e;
      if (w >= d) continue;
      if (!l.partout && -dx * Math.cos(l.cap) - dy * Math.sin(l.cap) < 0.25 * e) continue; // derrière la façade, ou trop de biais pour lire
      if (Math.abs(l.z - (l.grand ? 6 : 2.6) - J.monde.solEn(x, y)) > (l.grand ? 9 : 5)) continue; // autre rue, plus haut ou plus bas
      if (e > 7 && S && dx * Math.cos(S.cap) + dy * Math.sin(S.cap) < -0.35 * e) continue; // dans le dos
      if (cache(x, y, dx, dy, e)) continue;
      d = w;
      m = l;
    }
    if (!m) return null;
    if (m.lien === undefined) {
      const v = J.monde.communeEn(m.x, m.y) || '';
      m.lien = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(`${m.nom} ${v}`.trim());
    }
    return m;
  };
}

/** Un commerce : bandeau, store si Bâtiments n'en a pas tendu un, enseigne en drapeau, carotte des tabacs. `tendu` : store déjà présent.
 *  genrePose non vide : grand magasin, lettres en relief de h mètres à l'endroit choisi par Bâtiments, qui a déjà dessiné le panneau. */
function commerce(t, [x, y, z, cap, l, h, g, nom, , , tendu, marque, genrePose, mot]) {
  if (!l) return;
  x -= t.u0;
  y -= t.v0;
  if (genrePose) return pose(t, mot, x, y, z, cap, h, marque.split(',')[1], genrePose === 'toit');
  const k = g.split(':')[1],
    c = Math.cos(cap),
    s = Math.sin(cap),
    en = (d, a) => [x + c * d - s * a, y + s * d + c * a],
    [fond, encre, store] = couleurs(g, nom, marque);
  h = Math.max(0.38, Math.min(0.8, h));
  const large = Math.min(l, k === 'supermarket' || l > 14 ? 9 : 6.4);
  if (PLAQUES.has(k)) {
    const L = Math.min(l, 3.6),
      p = plaquePublique(nom, genreDe(g)[0], L, 0.42);
    return t.plaque(p, ...en(0.05, 0), z, cap, { ep: 0.05, dos: false });
  }
  t.plaque(bandeau(g, nom, large, h, marque), ...en(0.06, 0), z, cap, { ep: 0.08, dos: false });
  if (store && !tendu && l < 9) t.meubles.ajoute(F.store, ...en(0.04, 0), z - 0.02, cap, { e: [1, 1, large * 0.96], teinte: rvb(store) });
  else if (!tendu) for (const a of [-0.3, 0.3]) t.meubles.ajoute(F.rampe, ...en(0.06, a * large), z + h + 0.02, cap);
  if (['tobacco', 'newsagent'].includes(k) || /tabac/i.test(nom)) {
    t.meubles.ajoute(F.carotte, ...en(0.5, large / 2 - 0.2), z + h + 0.8, cap);
    t.meubles.ajoute(F.bras, ...en(0, large / 2 - 0.2), z + h + 0.8, cap);
  } else if (k !== 'pharmacy' && large > 2.5) {
    const d = drapeau(nom && nom.length < 16 ? nom : genreDe(g)[0], fond, encre),
      [px, py] = en(0.55, -large / 2 + 0.1);
    t.plaque(d, px, py, z + h + 0.25, cap + Math.PI / 2, { dos: 'dessin', ep: 0.05 });
    t.meubles.ajoute(F.bras, ...en(0, -large / 2 + 0.1), z + h + 0.78, cap);
  }
}

/** Mairies et écoles : drapeaux au-dessus de l'entrée ; la devise en plus sur les mairies. */
function entree(t, [g, x, y, z, cap]) {
  x -= t.u0;
  y -= t.v0;
  const c = Math.cos(cap),
    s = Math.sin(cap),
    en = (d, a) => [x + c * d - s * a, y + s * d + c * a];
  if (g === 0) t.plaque(plaquePublique('Liberté Égalité Fraternité', '', 3.4, 0.3), ...en(0.06, 0), z + 3.95, cap, { ep: 0.04, dos: false });
  const L = g === 0 ? ['europe', 'france', 'catalogne'] : ['france'];
  L.forEach((nom, i) => {
    const a = (i - (L.length - 1) / 2) * 1.1;
    t.meubles.ajoute(F.mat, ...en(0.05, a), z + 3.0, cap);
    flotte(t, nom, ...en(0.45, a), z + 2.95, cap, 1.0);
  });
}

/** Deux carrés dos à dos, de part et d'autre du boîtier. */
function deuxFaces(c, e) {
  const g = new THREE.BufferGeometry(),
    d = c / 2,
    P = [],
    U = [];
  for (const s of [1, -1])
    for (const [a, b] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ]) {
      P.push(a * d * s, b * d, e * s);
      U.push((a + 1) / 2, (b + 1) / 2);
    }
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  g.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]);
  return g;
}

/** Croix vertes : un seul maillage instancié, dessin animé calculé dans le shader. */
function croixAnimees(J) {
  const L = [],
    M4 = new THREE.Matrix4(),
    Q = new THREE.Quaternion(),
    V = new THREE.Vector3(),
    U = new THREE.Vector3(1, 1, 1),
    Y = new THREE.Vector3(0, 1, 0),
    temps = { value: 0 };
  let sale = true;
  const mat = new THREE.ShaderMaterial({
    uniforms: { t: temps },
    vertexShader:
      'varying vec2 v; void main() { v = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }',
    side: THREE.DoubleSide,
    fragmentShader: `uniform float t; varying vec2 v;
      void main() {
        vec2 a = abs(v);
        if (min(a.x, a.y) > .33) discard;                          // forme de croix
        vec2 g = floor(v * 13.0) / 13.0 + .04;                     // une diode par case
        vec2 b = fract(v * 13.0) - .5;
        float m = max(abs(g.x), abs(g.y)), k = mod(t, 9.0), l;
        if (k < 3.0) l = step(abs(m - fract(k) * 1.15), .12) + .25; // carrés qui s'ouvrent
        else if (k < 6.0) l = step(m, fract((k - 3.0) / 3.0) * 1.2); // croix qui se remplit
        else l = .4 + .6 * step(.5, fract(k * 1.5));               // clignotement
        l *= smoothstep(.5, .28, length(b));
        gl_FragColor = vec4(mix(vec3(.01, .05, .02), vec3(.12, 1.0, .35) * 1.5, l), 1.0);
      }`,
  });
  const G = deuxFaces(0.88, 0.056),
    m = new THREE.InstancedMesh(G, mat, 24),
    f = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0x1c2a22, roughness: 0.5 }), 72);
  m.frustumCulled = f.frustumCulled = false;
  m.count = f.count = 0;
  J.scene.add(m, f);
  J.bus.ecoute('origine', () => {
    sale = true;
  });
  return {
    ajoute(b, c) {
      L.push([b, c]);
      sale = true;
    },
    retire(b) {
      for (let i = L.length - 1; i >= 0; i--) if (L[i][0] === b) L.splice(i, 1);
      sale = true;
    },
    maj(t) {
      temps.value = t / 1000;
      if (!sale) return;
      sale = false;
      let n = 0;
      for (const [b, [x, y, z, cap, l, h]] of L) {
        if (n >= 24) break;
        const c = Math.cos(cap),
          s = Math.sin(cap),
          a = Math.min(l, 6.4) / 2 - 0.3,
          X = b.x0 + x + c * 0.75 - s * a,
          Yy = b.y0 + y + s * 0.75 + c * a,
          Z = z + h + 0.95;
        Q.setFromAxisAngle(Y, cap);
        J.monde.versScene(X, Yy, Z, V);
        m.setMatrixAt(n, M4.compose(V, Q, U));
        [
          [0.98, 0.36, 0.1],
          [0.36, 0.98, 0.1],
          [0.5, 0.05, 0.05],
        ].forEach((e, i) => {
          const W = V.clone();
          if (i === 2) {
            W.x -= c * 0.5;
            W.z += s * 0.5;
          }
          f.setMatrixAt(n * 3 + i, M4.compose(W, Q, new THREE.Vector3(...e)));
        });
        n++;
      }
      m.count = n;
      f.count = n * 3;
      m.visible = f.visible = n > 0;
      m.instanceMatrix.needsUpdate = f.instanceMatrix.needsUpdate = true;
    },
  };
}
export function maj(J, dt, t) {
  if (J.objets && J.objets.croix) J.objets.croix.maj(t);
}
