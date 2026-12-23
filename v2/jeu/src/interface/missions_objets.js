// Objets des missions, posés au bord de la route : panier de pain, lettre et boîte jaune, chat, drapeau, petit feu, et le repère lumineux qui les
// signale de loin. Formes rondes à normales douces, une seule géométrie par objet, couleurs par sommet, aucun fichier à charger.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const T = [new THREE.Color(), new THREE.Color()];
/** Peint une géométrie : couleur unie, ou `f(x, y, z)` → part de la seconde couleur à cet endroit. */
function peint(g, c1, c2 = c1, f = () => 0) {
  const p = g.attributes.position,
    col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) T[0].set(c1).lerp(T[1].set(c2), f(p.getX(i), p.getY(i), p.getZ(i))).toArray(col, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.deleteAttribute('uv');
  return g;
}
const boule = (r, sx, sy, sz, x, y, z, n = 20) => new THREE.SphereGeometry(r, n, Math.round(n * 0.7)).scale(sx, sy, sz).translate(x, y, z);
const tour = (profil, n = 28) =>
  new THREE.LatheGeometry(
    profil.map(q => new THREE.Vector2(q[0], q[1])),
    n,
  );
const objet = (parts, rugueux = 0.75) =>
  new THREE.Mesh(mergeGeometries(parts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rugueux, metalness: 0 }));
/** Plaque aux coins ronds, épaisse, face vers +z. */
function plaque(l, h, e, r) {
  const s = new THREE.Shape(),
    a = l / 2,
    b = h / 2;
  s.moveTo(-a + r, -b);
  s.lineTo(a - r, -b).quadraticCurveTo(a, -b, a, -b + r);
  s.lineTo(a, b - r).quadraticCurveTo(a, b, a - r, b);
  s.lineTo(-a + r, b).quadraticCurveTo(-a, b, -a, b - r);
  s.lineTo(-a, -b + r).quadraticCurveTo(-a, -b, -a + r, -b);
  return new THREE.ExtrudeGeometry(s, { depth: e, bevelEnabled: true, bevelSize: e * 0.3, bevelThickness: e * 0.3, bevelSegments: 3, curveSegments: 6 });
}

// ── les objets ──
function pain() {
  const osier = (x, y) => 0.5 + 0.5 * Math.sin(y * 60) * Math.sign(Math.sin(Math.atan2(x, y) * 9));
  const P = [
    peint(tour([[0.02, 0], [0.3, 0], [0.4, 0.16], [0.46, 0.36], [0.5, 0.4], [0.46, 0.43], [0.41, 0.38], [0.34, 0.1], [0.02, 0.08]], 40), 0xb98248, 0x7d4f22, osier), // prettier-ignore
  ];
  for (let i = 0; i < 6; i++) {
    const g = boule(0.075, 1, 6.2, 1, 0, 0, 0, 22),
      entaille = (x, y) => Math.pow(Math.max(0, Math.sin(y * 34 + x * 10)), 6);
    g.rotateY(i * 2);
    peint(g, 0xc98236, 0xf6dcA4, entaille);
    P.push(g.rotateZ(((i % 3) - 1) * 0.22).rotateX(i < 3 ? 0.14 : -0.16).translate(((i % 3) - 1) * 0.17, 0.52 + (i % 2) * 0.07, i < 3 ? 0.11 : -0.13)); // prettier-ignore
  }
  return objet(P);
}
function lettre() {
  const e = peint(plaque(0.92, 0.6, 0.04, 0.05), 0xfffaf0, 0x2c5fb0, (x, y) => +(Math.max(Math.abs(x) / 0.46, Math.abs(y) / 0.3) > 0.93)),
    rabat = d => peint(new THREE.CapsuleGeometry(0.012, 0.5, 4, 8).rotateZ(d * 1.02).translate(d * 0.215, 0.135, 0.055), 0x9aa3b2),
    cachet = peint(new THREE.CylinderGeometry(0.07, 0.075, 0.03, 24).rotateX(Math.PI / 2).translate(0, 0.02, 0.066), 0xd5232f);
  return objet([e, rabat(1), rabat(-1), cachet].map(sansIndex));
}
function boite() {
  const corps = peint(plaque(0.42, 0.52, 0.3, 0.09).translate(0, 1.12, -0.15), 0xf6c21c),
    fente = peint(plaque(0.27, 0.035, 0.01, 0.012).translate(0, 1.24, 0.24), 0x20262f),
    pied = peint(new THREE.CylinderGeometry(0.045, 0.05, 0.9, 16).translate(0, 0.45, 0), 0x3b4452),
    socle = peint(new THREE.CylinderGeometry(0.16, 0.18, 0.05, 24).translate(0, 0.025, 0), 0x3b4452),
    porte = peint(plaque(0.3, 0.24, 0.008, 0.03).translate(0, 1.03, 0.24), 0xe3ad0e);
  return objet([corps, fente, pied, socle, porte].map(sansIndex), 0.45);
}
const sansIndex = g => (g.index ? g.toNonIndexed() : g);
/** Chat roux assis, rayé, le regard vers +x. */
function chat() {
  const raies = (x, y, z) => Math.pow(0.5 + 0.5 * Math.sin(x * 46 + Math.sin(y * 30) * 1.4 + Math.abs(z) * 14), 3) * (y > 0.08 ? 0.9 : 0.2),
    roux = g => peint(g, 0xe28b3b, 0xa9551c, raies),
    creme = g => peint(g, 0xfbeeda),
    P = [
      roux(boule(0.135, 1.15, 0.95, 1, -0.05, 0.125, 0, 28)),
      roux(boule(0.1, 0.95, 1.65, 0.92, 0.03, 0.205, 0, 28)),
      creme(boule(0.075, 0.75, 1.35, 0.78, 0.075, 0.2, 0)),
      roux(boule(0.088, 1, 0.92, 1.08, 0.075, 0.4, 0, 28)),
      creme(boule(0.034, 0.95, 0.75, 1.35, 0.146, 0.378, 0)),
      peint(boule(0.012, 1, 0.8, 1.2, 0.178, 0.39, 0, 10), 0xd9727a),
    ];
  for (const c of [-1, 1]) {
    P.push(roux(new THREE.ConeGeometry(0.036, 0.085, 14).rotateX(c * 0.28).translate(0.06, 0.495, c * 0.05)));
    P.push(peint(new THREE.ConeGeometry(0.02, 0.055, 12).rotateX(c * 0.28).translate(0.074, 0.49, c * 0.05), 0xf3b7a8));
    P.push(peint(boule(0.017, 0.7, 1.1, 1, 0.148, 0.42, c * 0.036, 12), 0x86b83a, 0x10140c, x => +(x > 0.1575)));
    P.push(roux(new THREE.CapsuleGeometry(0.028, 0.16, 6, 14).translate(0.1, 0.12, c * 0.045)));
    P.push(creme(boule(0.034, 1.35, 0.7, 1, 0.12, 0.024, c * 0.047, 14)));
    P.push(roux(boule(0.075, 1.25, 0.95, 0.6, -0.03, 0.085, c * 0.1)));
  }
  const q = new THREE.CatmullRomCurve3([[-0.16, 0.06, 0], [-0.25, 0.05, 0.08], [-0.2, 0.045, 0.2], [-0.04, 0.04, 0.24], [0.08, 0.05, 0.2]].map(v => new THREE.Vector3(...v))); // prettier-ignore
  P.push(roux(new THREE.TubeGeometry(q, 26, 0.03, 12)), creme(boule(0.032, 1, 1, 1, 0.085, 0.05, 0.198, 14)));
  const m = objet(P.map(sansIndex), 0.95);
  m.geometry.rotateY(0).scale(1.7, 1.7, 1.7);
  return m;
}
function drapeau() {
  const damier = (x, y) => +(Math.floor(x * 5 + 40) % 2 === Math.floor(y * 5 + 40) % 2),
    toile = new THREE.PlaneGeometry(1.2, 0.8, 30, 20).translate(0.62, 0, 0);
  const p = toile.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 6) * 0.07 * p.getX(i));
  toile.computeVertexNormals();
  const m = objet([
    peint(toile.translate(0, 2.2, 0), 0xffffff, 0x1d2b4f, damier),
    peint(new THREE.CylinderGeometry(0.03, 0.035, 2.7, 14).translate(0, 1.35, 0), 0xd9dde3),
    peint(boule(0.06, 1, 1, 1, 0, 2.72, 0), 0xf7c42d),
  ].map(sansIndex)); // prettier-ignore
  m.material.side = THREE.DoubleSide;
  return m;
}

// ── le repère : un rond au sol et une colonne de lumière, visibles sur ciel clair ──
function repere() {
  const g = new THREE.Group(),
    U = { t: { value: 0 } },
    mat = (vs, fs) =>
      new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: U, vertexShader: vs, fragmentShader: fs }); // prettier-ignore
  const colonne = new THREE.Mesh(
    new THREE.CylinderGeometry(1.2, 1.5, 30, 24, 1, true).translate(0, 15, 0),
    // fondue vers le haut et sur ses bords : un rayon de lumière, pas un tube
    mat(
      `varying float h; varying vec3 n, o;
      void main(){ h = position.y / 30.; vec4 p = modelViewMatrix * vec4(position, 1.); n = normalMatrix * normal; o = -p.xyz; gl_Position = projectionMatrix * p; }`,
      `varying float h; varying vec3 n, o; uniform float t;
      void main(){ float d = min(1., abs(dot(n.xz, o.xz)) / max(length(n.xz) * length(o.xz), 1e-6)), a = pow(max(0., 1. - h), 1.8) * smoothstep(.1, .95, d) * (.92 + .08 * sin(t * 3. - h * 14.));
        gl_FragColor = vec4(mix(vec3(.0, .55, .5), vec3(.75, 1., .95), pow(d, 6.) * .45), .34 * a); }`,
    ),
  );
  const rond = new THREE.Mesh(
    new THREE.PlaneGeometry(9, 9).rotateX(-Math.PI / 2).translate(0, 0.22, 0),
    mat(
      'varying vec2 q; void main(){ q = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      `varying vec2 q; uniform float t;
      void main(){ float r = length(q), o = fract(t * .6), a = smoothstep(.06, 0., abs(r - .86)) + .6 * smoothstep(.1, 0., abs(r - o * .86)) * (1. - o) + .12 * step(r, .86);
        gl_FragColor = vec4(.02, .72, .64, min(.9, a)); }`,
    ),
  );
  colonne.renderOrder = rond.renderOrder = 5;
  g.add(colonne, rond);
  return Object.assign(g, { anime: t => (U.t.value = (t / 1000) % 1000) });
}

// ── le petit feu : flammes et fumée calculées par la carte graphique ──
function feu() {
  const n = 190,
    g = new THREE.BufferGeometry(),
    a = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) a.set([Math.random(), Math.random() * 6.283, i < 90 ? 0.05 + Math.random() * 0.02 : 0.7 + Math.random() * 0.6, +(i < 90)], i * 4);
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  g.setAttribute('g', new THREE.BufferAttribute(a, 4));
  const U = { t: { value: 0 }, force: { value: 1 }, echelle: { value: 700 }, jour: { value: 1 } },
    m = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: U,
      vertexShader: `attribute vec4 g; uniform float t, force, echelle, jour; varying float a; varying vec3 c;
      void main() {
        float u = fract(g.x + t * g.z), fumee = g.w, large = fract(g.y * 7.3);
        float r = mix(5. * (1. - u * .8) * large, 4. + u * 60. * large, fumee), h = mix(u * 11. * force, 4. + u * 270., fumee);
        vec3 p = vec3(cos(g.y) * r + fumee * u * u * 130., h, sin(g.y) * r);
        vec4 v = modelViewMatrix * vec4(p, 1.);
        gl_Position = projectionMatrix * v;
        gl_PointSize = mix(6.5 * (1. - u * .75) * force, 12. + u * 100., fumee) * echelle / max(1., -v.z);
        a = mix((1. - u) * step(.05, force), .5 * smoothstep(0., .1, u) * (1. - u) * (.35 + .65 * force), fumee);
        c = mix(mix(vec3(1., .72, .16), vec3(.93, .2, .03), u), mix(vec3(.13), vec3(.42), u) * jour, fumee);
      }`,
      fragmentShader: `varying float a; varying vec3 c;
      void main() { float d = length(gl_PointCoord - .5) * 2., k = a * smoothstep(1., .1, d); if (k < .01) discard; gl_FragColor = vec4(c, k);
        #include <colorspace_fragment>
      }`,
    }),
    o = new THREE.Points(g, m);
  o.frustumCulled = false;
  o.renderOrder = 7;
  return Object.assign(o, {
    anime(t, J, vie = 1) {
      U.t.value = (t / 1000) % 5000;
      U.force.value = vie;
      U.echelle.value = J.renderer.domElement.height * 0.8;
    },
  });
}

const FABRIQUE = { pain, lettre, boite, chat, drapeau, repere, feu },
  faits = {};
/** Un seul exemplaire de chaque objet, fabriqué quand une mission en a besoin. */
export function objetMission(J, nom) {
  if (!faits[nom]) {
    const o = (faits[nom] = FABRIQUE[nom]());
    o.name = 'mission ' + nom;
    o.castShadow = !!o.isMesh && J.qualite.ombres;
    o.visible = false;
    if (nom === 'chat') o.scale.setScalar(1.7); // un gros matou, pour être vu de la voiture
    J.scene.add(o);
  }
  return faits[nom];
}
export const cacheObjets = () => Object.values(faits).forEach(o => (o.visible = false));
