// Envoi des objets à la carte graphique, par petites tranches et sans les montrer : géométries, textures et shaders sont prêts avant que le bloc n'apparaisse.
// Sans cela, tout partirait à la première image où le bloc est vu, et le jeu se figerait en pleine conduite.
import * as THREE from 'three';
import { compile } from '../rendu/scene.js';
import { limiteOmbre, ombreLoin, range } from '../rendu/plages.js';
import { image } from './images.js';

const E = { scene: null, cam: null, rt: null, mat: null, maille: null };
// ce qui est déjà parti (hors de userData, que three.js recopie quand on duplique un objet)
const geometries = new WeakSet(),
  textures = new WeakMap(),
  sortes = new WeakMap();
function prepare() {
  E.scene = new THREE.Scene();
  E.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  E.rt = new THREE.WebGLRenderTarget(2, 2, { depthBuffer: false });
  E.mat = new THREE.ShaderMaterial({ vertexShader: 'void main() { gl_Position = vec4(position, 1.); }', fragmentShader: 'void main() { gl_FragColor = vec4(1.); }', depthTest: false, depthWrite: false });
  E.maille = new THREE.Mesh(new THREE.BufferGeometry(), E.mat);
  E.maille.frustumCulled = false;
  E.scene.add(E.maille);
}

// Octets partis depuis le début de l'image. L'appel rend la main tout de suite, mais la carte graphique avale tout avant l'image suivante : compter le temps ne suffit pas.
const poids = { image: 0, limite: Infinity, nb: 0, nbMax: Infinity };
/** Au début de chaque tranche de construction. Pendant un chargement caché, pas de limite ; un appareil lent envoie un peu plus par image. */
export function nouvelleImage(J) {
  poids.image = poids.nb = 0;
  const cache = J.charge || J.fige,
    k = Math.min(2, Math.max(1, (J.dtReel || 0) * 60)) * (Math.abs(J.joueur.v) > 35 ? 1.5 : 1);
  poids.limite = cache ? Infinity : (J.qualite.tactile ? 1.2e6 : 3e6) * k;
  poids.nbMax = cache ? Infinity : (J.qualite.tactile ? 8 : 16) * k; // un bloc en compte 120 à 250 : il part en une dizaine d'images
}
const plein = () => poids.image > poids.limite || poids.nb > poids.nbMax;

/** Dessine un seul triangle de la géométrie dans une image de 2 pixels : three.js envoie alors tous ses tableaux. */
function envoieGeometrie(r, g) {
  if (geometries.has(g) || !g.attributes.position) return;
  geometries.add(g);
  if (!E.scene) prepare();
  let o = g.index ? g.index.array.byteLength : 0;
  for (const a of Object.values(g.attributes)) o += a.array.byteLength;
  const { start, count } = g.drawRange,
    rt = r.getRenderTarget();
  g.setDrawRange(0, 3);
  E.maille.geometry = g;
  r.setRenderTarget(E.rt);
  r.render(E.scene, E.cam);
  r.setRenderTarget(rt);
  g.setDrawRange(start, count);
  g.userData.octets = o;
  poids.image += o;
  poids.nb++;
}

const texturesDe = m => [...Object.values(m), ...(m.userData.textures || [])].filter(t => t && t.isTexture);

/** Une photo arrivée dans une balise image serait décodée sur le fil principal au moment de l'envoi (jusqu'à 200 ms) : on la fait décoder à part, puis on l'oublie. */
function* decodeAPart(t) {
  const im = t.image;
  if (!(im instanceof HTMLImageElement) || !/^(http|blob)/.test(im.src)) return;
  let fini = false,
    tard = false;
  const pose = bit => {
    if (tard || t.image !== im) return bit.close();
    t.image = bit;
    t.flipY = false;
    t.userData.octets = bit.width * bit.height * 4 * 1.33;
    t.onUpdate = () => bit.close();
  };
  fetch(im.src)
    .then(r => r.blob())
    .then(b => image(b, { premultiplyAlpha: 'none', ...(t.flipY && { imageOrientation: 'flipY' }) }))
    .then(r => pose(r.im))
    .catch(() => {}) // tant pis : l'image part telle quelle
    .finally(() => (fini = true));
  for (const t0 = performance.now(); !fini && performance.now() - t0 < 3000; ) yield 'attend';
  tard = true;
}

const BANDE = 1e6; // octets
/**
 * Une grande texture de pixels (la planche des panneaux d'une tuile : 16 Mo) part par bandes. D'un seul coup, elle ne tient pas dans le couloir vers la carte graphique :
 * le jeu attend que la carte ait fini tout ce qu'elle a en retard, un quart de seconde ou plus sur un appareil déjà à la peine.
 */
function* parBandes(r, t) {
  const { data, width, height } = t.image,
    gl = r.getContext(),
    pose = t.onUpdate,
    lignes = Math.max(1, Math.floor(BANDE / (width * 4)));
  t.onUpdate = null; // c'est lui qui rend les pixels : pas avant la dernière bande
  t.source.dataReady = false; // three.js réserve la place sans rien envoyer
  r.initTexture(t);
  t.source.dataReady = true;
  const lie = () => {
    const la = r.properties.get(t).__webglTexture;
    if (la) r.state.bindTexture(gl.TEXTURE_2D, la);
    return la;
  };
  for (let y = 0; y < height; y += lignes) {
    if (!lie()) return; // l'objet a été retiré entre-temps
    const n = Math.min(lignes, height - y);
    r.state.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    r.state.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    r.state.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    r.state.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, y, width, n, gl.RGBA, gl.UNSIGNED_BYTE, data, y * width * 4);
    r.state.unbindTexture();
    poids.image += n * width * 4;
    yield 'attend'; // une bande par image
  }
  if (!lie()) return;
  if (t.generateMipmaps) gl.generateMipmap(gl.TEXTURE_2D);
  r.state.unbindTexture();
  pose?.(t);
}
const parBandesAussi = t => t.isDataTexture && t.format === THREE.RGBAFormat && t.type === THREE.UnsignedByteType && !t.flipY && !t.mipmaps.length && t.image.data?.byteLength > 2 * BANDE && poids.limite < Infinity;

/**
 * Prépare un objet et ses enfants : range les gros maillages à indices, envoie géométries et textures, compile les shaders nouveaux.
 * Générateur : une étape vaut une à deux millisecondes. L'objet reste caché jusqu'à la fin.
 */
export function* envoie(J, racine) {
  const r = J.renderer,
    L = [],
    matieres = new Set();
  racine.traverse(o => o.geometry && L.push(o));
  for (const o of L) {
    for (const m of [].concat(o.material)) matieres.add(m);
    if (o.isMesh && o.name === 'mobilier' && !o.isInstancedMesh) yield* range(o);
    if (o.castShadow && !o.userData.cases) limiteOmbre(o);
    ombreLoin(o);
    envoieGeometrie(r, o.geometry);
    yield plein() ? 'attend' : undefined; // c'est l'appelant qui compte le temps : il enchaîne tant que sa tranche n'est pas finie, ou s'arrête là sur « attend »
  }
  for (const m of matieres)
    for (const t of texturesDe(m)) {
      if (textures.get(t) === t.version || !t.image || t.image.complete === false) continue;
      yield* decodeAPart(t);
      textures.set(t, t.version);
      if (parBandesAussi(t)) yield* parBandes(r, t);
      else {
        r.initTexture(t);
        poids.image += (t.image.width || 1) * (t.image.height || 1) * 4;
      }
      yield poids.limite < Infinity ? 'attend' : undefined; // une seule texture par image : c'est l'envoi le plus long, mipmaps comprises
    }
  yield* prepareShaders(J, L);
}

// Une même matière donne un shader différent selon ce que porte l'objet : exemplaires, couleurs, secondes coordonnées de texture, ombres reçues.
const signature = o =>
  [o.isInstancedMesh, !!o.instanceColor, o.receiveShadow, ...['color', 'normal', 'tangent', 'uv1', 'uv2', 'uv3'].map(n => o.geometry.attributes[n]?.itemSize)].join();

/** Compile les shaders nouveaux, un par image : la carte graphique travaille de son côté, le jeu continue. */
function* prepareShaders(J, L) {
  for (const o of L) {
    const s = signature(o),
      neuves = [].concat(o.material).filter(m => !sortes.get(m)?.has(s));
    if (!neuves.length) continue;
    for (const m of neuves) sortes.has(m) ? sortes.get(m).add(s) : sortes.set(m, new Set([s]));
    const avant = J.renderer.info.programs.length;
    let pret = false;
    compile(J, o).then(() => (pret = true));
    if (J.renderer.info.programs.length === avant) continue; // shader déjà connu
    for (let t = performance.now(); !pret && performance.now() - t < 4000; ) yield 'attend';
    for (const p of J.renderer.info.programs.slice(avant)) p.getUniforms(); // dernière étape, sinon faite à la première apparition
    yield;
  }
}
