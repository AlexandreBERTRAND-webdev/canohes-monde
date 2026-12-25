// Véhicules modélisés sous Blender (public/vehicules/<id>.glb, voir outils/blender/vehicules.py) : lecture, matières et assemblage.
// Peu d'appels de dessin : un maillage par lot (peinture, divers, dedans, feux, verre) ; couleur, rugosité, métal, occlusion et numéro de feu sont portés par les sommets.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { PALETTE, LOTS } from './palette.js';
import { TEINTES } from './materiaux.js';
import { jumelle } from '../rendu/ombres.js';

const FEUX = Object.values(PALETTE).filter(m => m.f !== undefined),
  NB_FEUX = 1 + Math.max(...FEUX.map(m => m.f));

// ── lecture : positions remises en mètres, matière dépliée en attributs ──
export async function litGlb(tampon) {
  const g = await new GLTFLoader().parseAsync(tampon, ''),
    { fiche, palette } = g.scene.userData,
    parts = new Map();
  g.scene.updateMatrixWorld(true);
  g.scene.traverse(o => {
    if (o.isMesh) parts.set(o.userData.name || o.name, deplie(o, palette, /^(roue|helice)/.test(o.userData.name || o.name))) /* le lecteur retire les « : » du nom affiché */;
  });
  return { fiche, parts };
}
const SORTES = { peinture: 1, toit: 2, peau: 3, habit: 3, cheveux: 3, casquette: 3, optique: 4 };
// roue : la roue tourne, la poussière du bas de caisse ne la concerne pas (repère 9 à la place du numéro de feu).
function deplie(o, palette, roue) {
  const s = o.geometry.attributes,
    n = s.position.count,
    mat = s._matiere,
    pos = new Float32Array(n * 3),
    nor = new Int8Array(n * 4),
    coul = new Uint16Array(n * 4),
    asp = new Uint8Array(n * 4),
    peint = new Uint8Array(n),
    sorte = new Uint8Array(n), // 1 peinture, 2 toit contrasté, 3 conducteur : ce que les voitures garées changent (objets/garees_formes.js)
    v = new THREE.Vector3(),
    teintes = palette.map(m => new THREE.Color(PALETTE[m].c));
  for (let i = 0; i < n; i++) {
    v.fromBufferAttribute(s.position, i).applyMatrix4(o.matrixWorld).toArray(pos, i * 3);
    for (const [k, c] of ['X', 'Y', 'Z'].entries()) nor[i * 4 + k] = Math.round(s.normal['get' + c](i) * 127);
    const k = mat.getX(i),
      m = PALETTE[palette[k]],
      t = teintes[k];
    coul.set([t.r * 65535, t.g * 65535, t.b * 65535, (m.a ?? 1) * 65535], i * 4);
    asp.set([m.r * 255, m.m * 255, roue ? 9 : m.f ?? 0, mat.getY(i)], i * 4);
    peint[i] = palette[k] === 'peinture' ? 1 : 0;
    sorte[i] = SORTES[palette[k]] || 0;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true));
  g.setAttribute('color', new THREE.BufferAttribute(coul, 4, true));
  g.setAttribute('aspect4', new THREE.BufferAttribute(asp, 4));
  g.setIndex(o.geometry.index);
  g.computeBoundingSphere();
  g.computeBoundingBox();
  g.userData.partage = true;
  g.userData.peint = peint;
  g.userData.sorte = sorte;
  return g;
}

// ── anciens modèles (calculés sur place) : mêmes lots, pour trois à dix fois moins d'appels de dessin ──
const DEDANS = /^(peau|habit|cheveux|casquette|siege|interieur)$/,
  lotAncien = m => (m === 'peinture' ? m : DEDANS.test(m) ? 'dedans' : /^verre/.test(m) ? 'verre' : /^(lueur|phare)/.test(m) ? 'feux' : 'divers');
/** piece : carrosserie de forge.js. Rend une liste [nom, géométrie] : les lots, puis les images telles quelles. roue : sans poussière de bas de caisse. */
export function enLots(piece, roue = false) {
  const tas = new Map(),
    seules = [];
  for (const m of piece.lots.keys()) {
    const g = piece.geometrie(m);
    if (!g.attributes.position.count) continue;
    if (m.startsWith('image')) seules.push([m, g]);
    else {
      const l = lotAncien(m);
      tas.has(l) ? tas.get(l).push([m, g]) : tas.set(l, [[m, g]]);
    }
  }
  return [...LOTS.filter(l => tas.has(l)).map(l => [l, fond(tas.get(l), roue)]), ...seules];
}
function fond(L, roue) {
  const n = L.reduce((t, [, g]) => t + g.attributes.position.count, 0),
    pos = new Float32Array(n * 3),
    nor = new Float32Array(n * 3),
    coul = new Uint16Array(n * 4),
    asp = new Uint8Array(n * 4),
    ind = [];
  let k = 0;
  for (const [m, g] of L) {
    const p = PALETTE[m] || { c: TEINTES[m] ?? 0x888888, r: 0.45, m: 0.05 },
      t = new THREE.Color(m === 'peinture' ? 0xffffff : (TEINTES[m] ?? p.c)),
      N = g.attributes.normal,
      nb = g.attributes.position.count;
    pos.set(g.attributes.position.array.subarray(0, nb * 3), k * 3);
    nor.set(N.array.subarray(0, nb * 3), k * 3);
    for (let i = 0; i < nb; i++) {
      coul.set([t.r * 65535, t.g * 65535, t.b * 65535, (p.a ?? 1) * 65535], (k + i) * 4);
      asp.set([p.r * 255, p.m * 255, roue ? 9 : (p.f ?? 0), 255 * (0.62 + 0.38 * Math.min(1, Math.max(0, N.getY(i) + 0.75)))], (k + i) * 4); // dessous assombri
    }
    if (g.index) for (const i of g.index.array) ind.push(i + k);
    else for (let i = 0; i < nb; i++) ind.push(i + k);
    k += nb;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.BufferAttribute(coul, 4, true));
  g.setAttribute('aspect4', new THREE.BufferAttribute(asp, 4));
  g.setIndex(ind);
  return g;
}

/** Géométrie du trafic : couleur à trois canaux déjà assombrie par l'occlusion, « aspect » = (peinture ?, rugosité). */
export function pourTrafic(g) {
  const n = g.attributes.position.count,
    c = g.attributes.color,
    a = g.attributes.aspect4.array,
    coul = new Float32Array(n * 3),
    asp = new Float32Array(n * 2),
    r = new THREE.BufferGeometry();
  for (let i = 0; i < n; i++) {
    const k = 0.3 + 0.7 * (a[i * 4 + 3] / 255);
    coul.set([c.getX(i) * k, c.getY(i) * k, c.getZ(i) * k], i * 3);
    asp.set([g.userData.peint[i], a[i * 4] / 255], i * 2);
  }
  r.setAttribute('position', g.attributes.position);
  r.setAttribute('normal', g.attributes.normal);
  r.setAttribute('color', new THREE.BufferAttribute(coul, 3));
  r.setAttribute('aspect', new THREE.BufferAttribute(asp, 2));
  r.setIndex(g.index);
  r.computeBoundingSphere();
  r.userData.partage = true;
  return r;
}

// ── matières ──
const ENTETE_VS = `#include <common>
  attribute vec4 aspect4; varying vec4 vAspect; varying vec3 vLieu;`,
  ENTETE_FS = `#include <common>
  varying vec4 vAspect; varying vec3 vLieu;
  float hSale( vec2 p ) { return fract( sin( dot( p, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ); }
  float bSale( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3. - 2. * f );
    return mix( mix( hSale( i ), hSale( i + vec2( 1, 0 ) ), f.x ), mix( hSale( i + vec2( 0, 1 ) ), hSale( i + vec2( 1, 1 ) ), f.x ), f.y ); }`;
// Poussière du bas de caisse : plus dense près du sol et derrière les roues, jamais uniforme.
const SALETE = `
  float nSale = bSale( vLieu.xy * 9. + vLieu.z * 5. ) * .6 + bSale( vLieu.xy * 31. + vLieu.zz * 17. ) * .4,
    sale = uSale * smoothstep( .62, .16, vLieu.y + nSale * .22 ) * ( .35 + .65 * nSale );
  if ( vAspect.z > 8.5 ) sale = .1 + .16 * nSale;
  diffuseColor.rgb = mix( diffuseColor.rgb, vec3( .30, .25, .19 ), sale );`;

/** Branche les attributs de sommet sur une matière standard ou vernie. feux : uniforme des lueurs, ou null. */
function branche(m, cle, { feux = null, sale = 0 } = {}) {
  const u = { uSale: { value: sale }, ...(feux ? { uFeux: { value: feux } } : {}) };
  m.vertexColors = true;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', ENTETE_VS + (feux ? `uniform vec3 uFeux[${NB_FEUX}]; varying vec3 vLueur;` : ''))
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vAspect = vec4( aspect4.xy / 255., aspect4.z, aspect4.w / 255. ); vLieu = position;` +
          (feux ? `vLueur = uFeux[ int( aspect4.z + .5 ) ];` : ''),
      );
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', ENTETE_FS + 'uniform float uSale;' + (feux ? 'varying vec3 vLueur;' : ''))
      .replace('#include <color_fragment>', '#include <color_fragment>' + SALETE)
      .replace(
        '#include <roughnessmap_fragment>',
        cle === 'peinture' ? 'float roughnessFactor = mix( roughness, .85, sale );' : 'float roughnessFactor = mix( vAspect.x, .9, sale );',
      )
      .replace('#include <metalnessmap_fragment>', cle === 'peinture' ? 'float metalnessFactor = metalness;' : 'float metalnessFactor = vAspect.y * ( 1. - sale );')
      .replace(
        '#include <aomap_fragment>',
        `reflectedLight.indirectDiffuse *= vAspect.w; reflectedLight.indirectSpecular *= vAspect.w * vAspect.w;
        reflectedLight.directDiffuse *= .45 + .55 * vAspect.w; reflectedLight.directSpecular *= vAspect.w;
        #ifdef USE_CLEARCOAT
          clearcoatSpecularIndirect *= vAspect.w * vAspect.w * ( 1. - sale ); clearcoatSpecularDirect *= vAspect.w * ( 1. - sale );
        #endif`,
      );
    if (feux) s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vLueur;');
  };
  m.customProgramCacheKey = () => 'vehicule-' + (cle === 'peinture' ? 'peinture' : feux ? 'feux' : 'sommets');
  return m;
}

/** Matières des modèles Blender. M : jeu de matières commun (suivi du ciel) ; verni : couche de vernis (niveaux 2 et 3). */
export function creeMatieresGlb(M, verni) {
  const S = THREE.MeshStandardMaterial,
    commun = o => {
      const m = M.suit(new S({ envMap: M.ciel, envMapIntensity: 1, roughness: 1, metalness: 1, ...o }));
      m.userData.partage = true;
      return m;
    };
  const divers = branche(commun({}), 'divers', { sale: 0.55 }),
    dedans = branche(commun({ envMapIntensity: 0.5 }), 'dedans'),
    verre = branche(commun({ transparent: true, depthWrite: false, envMapIntensity: 1.25 }), 'verre');
  function peinture(couleur) {
    const o = { color: couleur, envMap: M.ciel, roughness: 0.42, metalness: 0.18, envMapIntensity: 0.85 };
    return M.suit(
      branche(verni ? new THREE.MeshPhysicalMaterial({ ...o, clearcoat: 1, clearcoatRoughness: 0.045 }) : new S({ ...o, roughness: 0.26 }), 'peinture', {
        sale: 0.5,
      }),
    );
  }
  /** Feux d'un véhicule : { matiere, regle(numéro, intensité) }. */
  function feux() {
    const L = Array.from({ length: NB_FEUX }, () => new THREE.Vector3()),
      base = FEUX.map(m => [m.f, new THREE.Color(m.e)]),
      m = M.suit(branche(new S({ envMap: M.ciel, roughness: 1, metalness: 1, envMapIntensity: 0.8 }), 'feux', { feux: L }));
    return {
      matiere: m,
      regle(k, v) {
        for (const [f, c] of base) if (f === k) L[k].set(c.r * v, c.g * v, c.b * v);
      },
    };
  }
  return { divers, dedans, verre, peinture, feux };
}

// ── ombre de contact : rectangle flou posé sous la caisse, elle colle la voiture au sol ──
let texContact = null,
  matContact = null;
export function ombreContact(long, larg, x = 0) {
  if (!matContact) {
    const n = 128,
      t = new Uint8Array(n * n * 4);
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        const b = v => Math.min(1, Math.max(0, (1 - Math.abs(v)) / 0.34)),
          k = b((i / (n - 1)) * 2 - 1) * b((j / (n - 1)) * 2 - 1);
        t[(j * n + i) * 4 + 3] = 255 * k * k * (3 - 2 * k);
      }
    texContact = new THREE.DataTexture(t, n, n);
    texContact.magFilter = texContact.minFilter = THREE.LinearFilter;
    texContact.needsUpdate = true;
    texContact.userData.partage = true;
    matContact = new THREE.MeshBasicMaterial({
      map: texContact,
      color: 0x000000,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -5,
      polygonOffsetUnits: -5,
    });
    matContact.userData.partage = true;
  }
  const o = new THREE.Mesh(new THREE.PlaneGeometry(long * 1.16, larg * 1.34).rotateX(-Math.PI / 2).translate(x, 0.015, 0), matContact);
  o.renderOrder = 2;
  o.name = 'ombre de contact';
  return o;
}

/** La même ombre sous un lot de véhicules instanciés (trafic, voitures garées) : elle partage les places du lot, un appel de dessin pour tous.
 *  À brancher sur `materiau.onBeforeRender` ; geometrie.userData.ombre = [longueur, largeur, x]. */
const sousLots = new WeakMap();
let matLots = null;
export function ombreDeLot(renderer, scene, camera, geometrie, lot) {
  const d = geometrie.userData.ombre;
  if (!d || !lot.isInstancedMesh) return;
  let o = sousLots.get(lot);
  if (!o) {
    const u = ombreContact(...d);
    u.geometry.userData.partage = true;
    o = new THREE.InstancedMesh(u.geometry, (matLots ||= jumelle(u.material)), 1);
    o.name = u.name;
    o.renderOrder = 2;
    o.frustumCulled = false;
    lot.add(o);
    sousLots.set(lot, o);
  }
  o.instanceMatrix = lot.instanceMatrix;
  o.count = lot.count;
}
