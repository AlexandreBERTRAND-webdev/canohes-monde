// Domaine Bâtiments : un seul matériau pour les murs et les toits (couche « murs ») et sa variante pour les détails (couche « details », affichée de près seulement).
// Les façades sont composées dans le shader : couleur du bâtiment x matière (photo CC0) + travées dessinées (fenêtres, volets, portes) + reflet des vitres.
// Codage de uv et sty : voir v2/generateur/batiments_maille.py. Textures : v2/jeu/outils/textures_batiments.py.
import * as THREE from 'three';
import vertexPars from './batiments_vs.glsl';
import fragmentPars from './batiments_fs.glsl';

// palette des menuiseries, même ordre que « menuiseries » dans styles/batiments.json
const MENUISERIES = ['#f2f2ee', '#43484d', '#9a6b42', '#5a3b26', '#2f5d43', '#93ab8b', '#3f79a8', '#7d93a3', '#a32a24', '#6b2430', '#b9bcb8', '#d9c9a8', '#c98f35', '#3f9a96', '#24272a', '#c29a6a'];
// taille réelle (m) d'une image de matière : murs puis toits
const TAILLES = [3, 3, 2, 2.2, 2.6, 2, 2.7, 1.9, 4.83, 2.7, 3, 3.2, 1.4, 2, 4, 2.4];
// première image et nombre de variantes de chaque type de travée
const TRAVEES = [[0, 1], [1, 4], [5, 2], [7, 3], [10, 2], [12, 1], [13, 2], [15, 2], [17, 2], [19, 1], [20, 3], [23, 2], [25, 2], [27, 1], [28, 1], [29, 1], [30, 1], [31, 1], [32, 2], [34, 1], [35, 1], [36, 1], [37, 1], [38, 1], [39, 1]];

/** Charge un atlas (cases de `cote` pixels) et le range en tableau de textures de `c` pixels, une couche par case : pas de bavure entre cases, mipmaps propres. seul : premier canal uniquement. */
async function atlas(adresse, cote, colonnes, c, J, seul = false) {
  const im = await createImageBitmap(await (await fetch(adresse)).blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const lignes = im.height / cote, n = colonnes * lignes, D = new Uint8Array(c * c * (seul ? 1 : 4) * n);
  const toile = document.createElement('canvas'); toile.width = c * colonnes; toile.height = c * lignes;
  const g = toile.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, toile.width, toile.height); im.close();
  for (let k = 0; k < n; k++) {
    const p = g.getImageData((k % colonnes) * c, Math.floor(k / colonnes) * c, c, c).data;
    if (seul) for (let i = 0, o = k * c * c; i < c * c; i++) D[o + i] = p[i * 4]; else D.set(p, k * c * c * 4);
  }
  toile.width = toile.height = 1;
  const t = new THREE.DataArrayTexture(D, c, c, n); if (seul) t.format = THREE.RedFormat;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true;
  t.anisotropy = Math.min([1, 4, 8, 16][J.qualite.niveau] || 4, J.renderer.capabilities.getMaxAnisotropy());
  t.userData.partage = true; t.onUpdate = () => { t.source.data.data = null; t.onUpdate = null; };                          // la copie en mémoire vive ne sert plus une fois envoyée à la carte
  t.needsUpdate = true;
  return t;
}

/** Matériau physique (lumière et ciel communs), ou Lambert au niveau de qualité le plus bas. */
function materiau(U, q, details) {
  const physique = q > 0, m = physique ? new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true }) : new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  m.name = details ? 'bâtiments (détails)' : 'bâtiments'; m.userData.partage = true;
  m.defines = { ...m.defines, ...(q > 0 ? { RELIEF_BATI: 1 } : {}), ...(q > 1 && !details ? { PARALLAXE_BATI: 1 } : {}), ...(details ? { DETAILS_BATI: 1 } : {}) };
  m.customProgramCacheKey = () => 'bati' + q + details;
  const ancre = `#include <lights_${physique ? 'physical' : 'lambert'}_pars_fragment>`;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + vertexPars).replace('#include <color_vertex>', '#include <color_vertex>\n decodeBati();');
    s.fragmentShader = s.fragmentShader.replace(ancre, ancre + '\n' + fragmentPars)
      .replace('#include <color_fragment>', 'composeBati(diffuseColor.rgb);')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = bRugosite;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = bMetal;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n normal = reliefBati(normal);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += eclatBati(normal);');
  };
  return m;
}

export async function init(J) {
  const q = J.qualite.niveau, base = 'bati/', cote = q > 1 ? 384 : q > 0 ? 256 : 192;              // pixels par travée de 3 m
  const [mat, matN, c, m, n, h] = await Promise.all([atlas(base + 'matieres.webp', 512, 4, q > 0 ? 512 : 256, J), q > 0 ? atlas(base + 'matieres_n.webp', 512, 4, q > 1 ? 512 : 256, J) : null,
    atlas(base + 'travees_c.webp', 384, 8, cote, J), atlas(base + 'travees_m.webp', 384, 8, cote, J), atlas(base + 'travees_n.webp', 384, 8, cote, J), q > 1 ? atlas(base + 'travees_h.webp', 192, 8, 192, J, true) : null]);
  const lin = h => { const k = new THREE.Color(h); return new THREE.Vector3(k.r, k.g, k.b); };
  const U = J.uniformesBati = { tMat: { value: mat }, tMatN: { value: matN }, tTravC: { value: c }, tTravM: { value: m }, tTravN: { value: n }, tTravH: { value: h }, uMenuiseries: { value: MENUISERIES.map(lin) }, uTailles: { value: TAILLES },
    uTravees: { value: TRAVEES.map(v => new THREE.Vector2(...v)) }, uNuit: { value: 0 }, uSoleilMonde: { value: new THREE.Vector3(-.35, .75, .55).normalize() }, uCielHaut: { value: new THREE.Color(0x6fa3d6) }, uCielBas: { value: new THREE.Color(0xd9e6ee) } };
  const facade = materiau(U, q, false), detail = materiau(U, q, true);
  J.monde.couche('murs', { materiau: facade, ombre: true, recoit: true, ordre: 0 });
  J.monde.couche('toits', { materiau: facade, ombre: true, recoit: true, ordre: 0 });
  J.monde.couche('details', { materiau: detail, ombre: false, recoit: true, ordre: 1 });
  // tuiles de détails : visibles seulement près de la caméra
  const tuiles = new Map(), portee = [140, 200, 280, 400][q] ?? 240;
  J.monde.surBloc(function* (b) {
    const L = [];
    for (const o of b.groupe.children) if (o.name === 'details') { o.visible = false; L.push({ o, x0: b.x0 + o.position.x, y0: b.y0 - o.position.z - o.scale.z, x1: b.x0 + o.position.x + o.scale.x, y1: b.y0 - o.position.z, z: o.position.y }); }
    tuiles.set(b.cle, L); yield;
  });
  J.monde.surDecharge(b => tuiles.delete(b.cle));
  let suivant = 0;
  etat = { maj(t) {
    if (t < suivant) return; suivant = t + 200;
    const p = J.camera.position, x = p.x + J.monde.F.x, y = J.monde.F.y - p.z;
    for (const L of tuiles.values()) for (const d of L) d.o.visible = Math.hypot(Math.max(d.x0 - x, 0, x - d.x1), Math.max(d.y0 - y, 0, y - d.y1), Math.max(0, p.y - d.z - 40)) < portee;
    const h = J.heure ?? 14; U.uNuit.value = Math.max(0, Math.min(1, h > 12 ? (h - 18.7) / 1.6 : (7.4 - h) / 1.4));
    if (J.dirSoleil) U.uSoleilMonde.value.copy(J.dirSoleil).normalize();
    if (q > 0 && J.envCiel && !J.scene.environment && facade.envMap !== J.envCiel) for (const x of [facade, detail]) { x.envMap = J.envCiel; x.needsUpdate = true; }   // reflets du vrai ciel
  } };
}
let etat = null;
export const maj = (J, dt, t) => etat && etat.maj(t);
