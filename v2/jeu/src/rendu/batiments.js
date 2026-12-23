// Domaine Bâtiments : murs et toits (couche « murs »), débords et ferronneries (couche « details »), et tout près du joueur les baies et les objets
// modelés (batiments_pres.js). Quatre variantes d'un même matériau. Chaque tuile de 500 m porte deux versions de ses bâtiments, rangées par lots
// de 125 m (meta.bati.lots) : on change d'indices, jamais de maillage, donc toujours un appel de dessin par tuile.
// Les façades sont composées dans le shader : couleur du bâtiment x matière (photo CC0) + travées dessinées (fenêtres, volets, portes) + reflet des vitres.
// Codage de uv et sty : voir v2/generateur/batiments_maille.py. Textures : v2/jeu/outils/textures_batiments.py.
import * as THREE from 'three';
import vertexPars from './batiments_vs.glsl';
import fragmentPars from './batiments_fs.glsl';
import { BAIES } from './batiments_formes.js';
import { creePres, TRAVEES } from './batiments_pres.js';

// palette des menuiseries, même ordre que « menuiseries » dans styles/batiments.json
const MENUISERIES = ['#f2f2ee', '#43484d', '#9a6b42', '#5a3b26', '#2f5d43', '#93ab8b', '#3f79a8', '#7d93a3', '#a32a24', '#6b2430', '#b9bcb8', '#d9c9a8', '#c98f35', '#3f9a96', '#24272a', '#c29a6a'];
// taille réelle (m) d'une image de matière : murs puis toits
const TAILLES = [3, 3, 2, 2.2, 2.6, 2, 2.7, 1.9, 4.83, 2.7, 3, 3.2, 1.4, 2, 4, 2.4];
// par niveau de qualité, en mètres : bâtiments complets, puis débords et ferronneries
const PORTEES = { murs: [110, 150, 240, 320], details: [60, 90, 150, 220] };

/** Charge un atlas (cases de `cote` pixels) et le range en tableau de textures de `c` pixels, une couche par case : pas de bavure entre cases, mipmaps propres. */
async function atlas(adresse, cote, colonnes, c, J) {
  const im = await createImageBitmap(await (await fetch(adresse)).blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const lignes = im.height / cote, n = colonnes * lignes, D = new Uint8Array(c * c * 4 * n);
  const toile = document.createElement('canvas'); toile.width = c * colonnes; toile.height = c * lignes;
  const g = toile.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, toile.width, toile.height); im.close();
  for (let k = 0; k < n; k++) {
    const p = g.getImageData((k % colonnes) * c, Math.floor(k / colonnes) * c, c, c).data;
    D.set(p, k * c * c * 4);
  }
  toile.width = toile.height = 1;
  const t = new THREE.DataArrayTexture(D, c, c, n);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true;
  t.anisotropy = Math.min([1, 4, 8, 16][J.qualite.niveau] || 4, J.renderer.capabilities.getMaxAnisotropy());
  t.userData.partage = true; t.onUpdate = () => { t.source.data.data = null; t.onUpdate = null; };                          // la copie en mémoire vive ne sert plus une fois envoyée à la carte
  t.needsUpdate = true;
  return t;
}

/** Matériau physique (lumière et ciel communs), ou Lambert au niveau de qualité le plus bas. genre : '', 'TROUS', 'DETAILS' ou 'PRES'. */
function materiau(U, q, genre) {
  const physique = q > 0, pres = genre === 'PRES', o = { vertexColors: !pres, flatShading: !pres }, m = physique ? new THREE.MeshStandardMaterial(o) : new THREE.MeshLambertMaterial(o);
  m.name = 'bâtiments ' + genre; m.userData.partage = true;
  m.defines = { ...m.defines, ...(q > 0 ? { RELIEF_BATI: 1 } : {}), ...(q > 1 ? { FIN_BATI: 1 } : {}), ...(genre ? { [genre + '_BATI']: 1 } : {}) };
  m.customProgramCacheKey = () => 'bati' + q + genre;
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

/** Couleurs, matières et lumière communes aux quatre matériaux. */
async function uniformes(J, q) {
  const base = 'bati/', cote = q > 1 ? 384 : q > 0 ? 256 : 192;                                  // pixels par travée de 3 m
  const [mat, matN, c, m, n] = await Promise.all([atlas(base + 'matieres.webp', 512, 4, q > 0 ? 512 : 256, J), q > 0 ? atlas(base + 'matieres_n.webp', 512, 4, q > 1 ? 512 : 256, J) : null,
    atlas(base + 'travees_c.webp', 384, 8, cote, J), atlas(base + 'travees_m.webp', 384, 8, cote, J), atlas(base + 'travees_n.webp', 384, 8, cote, J)]);
  const lin = h => { const k = new THREE.Color(h); return new THREE.Vector3(k.r, k.g, k.b); }, v = value => ({ value });
  return { tMat: v(mat), tMatN: v(matN), tTravC: v(c), tTravM: v(m), tTravN: v(n), uMenuiseries: v(MENUISERIES.map(lin)), uTailles: v(TAILLES), uTravees: v(TRAVEES.map(t => new THREE.Vector2(...t))),
    uBaies: v(BAIES.map(b => new THREE.Vector4(b[0], b[1], b[2], b[3]))), uOeil: v(new THREE.Vector3()), uNuit: v(0), uSoleilMonde: v(new THREE.Vector3(-.35, .75, .55).normalize()), uCielHaut: v(new THREE.Color(0x6fa3d6)), uCielBas: v(new THREE.Color(0xd9e6ee)) };
}

/** Prépare une tuile : ses lots de 125 m et la place de leurs triangles. compte : meta.bati.lots de la tuile (par lot : toujours, près, loin ; ou un seul nombre pour les détails). */
function prepare(b, o, compte) {
  const g = o.geometry, total = g.attributes.position.count / 3, pas = o.name === 'murs' ? 3 : 1, n = compte && compte[o.name], x0 = b.x0 + o.position.x, y1 = b.y0 - o.position.z;
  const T = { b, o, details: pas === 1, z: o.position.y, h: o.scale.y, x0, y0: y1 - o.scale.z, x1: x0 + o.scale.x, y1, lots: [], reste: 0, total, etat: '' };
  if (!n) return T;
  const [ti, tj] = compte.ou; let t = 0;
  for (let k = 0; k < 16; k++) { const c = [t]; for (let p = 0; p < pas; p++) c.push((t += n[k * pas + p])); if (t > c[0]) T.lots.push({ x: b.x0 + ti * 500 + (k % 4) * 125, y: b.y0 + tj * 500 + (k >> 2) * 125, c, pres: false }); }
  T.reste = t;
  let place = total - t; for (const { c } of T.lots) place += pas === 1 ? c[1] - c[0] : c[1] - c[0] + Math.max(c[2] - c[1], c[3] - c[2]);
  const ix = new THREE.BufferAttribute(new (total * 3 > 65535 ? Uint32Array : Uint16Array)(place * 3), 1); ix.setUsage(THREE.DynamicDrawUsage); g.setIndex(ix); g.setDrawRange(0, 0);
  return T;
}
const carre = (x, y, x0, y0, x1, y1) => Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(y0 - y, 0, y - y1));

/** Choisit la version de chaque lot selon la distance et refait les indices si quelque chose a changé. */
function regle(T, x, y, z, R) {
  const { o, lots } = T, dz = Math.max(0, z - T.z - 30), loin = Math.hypot(carre(x, y, T.x0, T.y0, T.x1, T.y1), dz);
  T.loin = loin;
  if (!lots.length) { if (T.details) o.visible = loin < R * 1.6; return; }                          // bloc d'avant les lots, ou tuile sans bâtiment
  let etat = T.details && T.total > T.reste && loin < R * 1.8 ? 'r' : '';
  for (const l of lots) { l.pres = Math.hypot(carre(x, y, l.x, l.y, l.x + 125, l.y + 125), dz) < R * (l.pres ? 1.1 : 1); etat += l.pres ? 1 : 0; }
  if (etat === T.etat) return;
  T.etat = etat;
  const ix = o.geometry.index, A = ix.array; let n = 0;
  const met = (a, b) => { for (let k = a * 3; k < b * 3; k++) A[n++] = k; };
  for (const { c, pres } of lots) if (T.details) { if (pres) met(c[0], c[1]); } else { met(c[0], c[1]); pres ? met(c[1], c[2]) : met(c[2], c[3]); }
  if (!T.details || etat[0] === 'r') met(T.reste, T.total);
  ix.clearUpdateRanges(); if (n) { ix.addUpdateRange(0, n); ix.needsUpdate = true; } o.geometry.setDrawRange(0, n); o.visible = n > 0;
}

export async function init(J) {
  const q = J.qualite.niveau, U = (J.uniformesBati = await uniformes(J, q)), [facade, trous, detail, presDe] = ['', 'TROUS', 'DETAILS', 'PRES'].map(g => materiau(U, q, g)), tuiles = new Map(), pres = creePres(J, presDe, U.uOeil);
  J.monde.couche('murs', { materiau: facade, ombre: true, recoit: true, ordre: 0 });
  J.monde.couche('toits', { materiau: facade, ombre: true, recoit: true, ordre: 0 });
  J.monde.couche('details', { materiau: detail, ombre: false, recoit: true, ordre: 1 });
  J.monde.surBloc(function* (b) {
    const L = [], enfants = b.groupe.children.filter(o => o.isMesh && !o.userData.centre), lots = (b.meta.bati || {}).lots || {}; let k = 0;
    // les maillages ont été ajoutés tuile par tuile, dans l'ordre de meta.tuiles
    for (const [cle, t] of Object.entries(b.meta.tuiles || {})) for (const nom of Object.keys(t)) { const o = enfants[k++]; if (o && o.name === nom && (nom === 'murs' || nom === 'details')) L.push(prepare(b, o, lots[cle] && { ...lots[cle], ou: cle.split('_').map(Number) })); }
    yield;
    const pourPres = L.filter(T => !T.details).map(T => { const { position: p, uv, color, sty } = T.o.geometry.attributes;
      return { pos: p.array, uv: uv.array, col: color.array, sty: sty.array, o: T.o.position.toArray(), e: T.o.scale.toArray(), lots: T.lots.length ? T.lots.map(l => [l.x, l.y, 125, [[l.c[0], l.c[2]]]]) : [[T.x0, T.y0, 500, [[0, T.total]]]] }; });
    yield* pres.bloc(b, pourPres);
    tuiles.set(b.cle, L);
    const c = J.camera.position; for (const T of L) regle(T, c.x + J.monde.F.x, J.monde.F.y - c.z, c.y, PORTEES[T.details ? 'details' : 'murs'][J.qualite.niveau] ?? 150);
  });
  J.monde.surDecharge(b => { tuiles.delete(b.cle); pres.oublie(b); });
  let suivant = 0, debut = 3;                                                                      // les premières images dessinent toutes les variantes : elles se compilent pendant le chargement
  /** Triangles demandés à la carte par ce domaine, avant le tri de ce qui est hors champ, bloc par bloc : mesure des essais. */
  const nombre = o => (o.visible ? Math.min(o.geometry.drawRange.count, (o.geometry.index || o.geometry.attributes.position).count) / 3 : 0), somme = (L, details) => L.reduce((n, T) => n + (T.details === details ? nombre(T.o) : 0), 0);
  const mesure = () => [...tuiles].map(([c, L]) => `${c} : murs ${somme(L, false)}, détails ${somme(L, true)}`).join(' ; ') + ` ; baies ${nombre(pres.R.mailles[0])}, tuiles ${nombre(pres.R.mailles[1])}, modelées jusqu'à ${pres.portee.toFixed(0)} m`;
  etat = { pres, tuiles, mesure, maj(t) {
    const p = J.camera.position, x = p.x + J.monde.F.x, y = J.monde.F.y - p.z, n = J.qualite.niveau, h = J.heure ?? 14;
    pres.maj(t, x, y, J.joueur.hauteurSol || 0, debut > 0 ? 500 : J.charge ? 30 : 1.5 + Math.min(12, (J.dtReel || 0) * 50));        // un appareil lent garde le même rythme par seconde
    if (t < suivant && !debut) return;
    suivant = t + 120;
    for (const L of tuiles.values()) for (const T of L) {
      regle(T, x, y, p.y, PORTEES[T.details ? 'details' : 'murs'][n] ?? 150);
      if (!T.details) T.o.material = debut || T.loin < pres.portee ? trous : facade;
    }
    if (debut) debut--;
    U.uNuit.value = Math.max(0, Math.min(1, h > 12 ? (h - 18.7) / 1.6 : (7.4 - h) / 1.4));
    if (J.dirSoleil) U.uSoleilMonde.value.copy(J.dirSoleil).normalize();
    if (q > 0 && J.envCiel && !J.scene.environment && facade.envMap !== J.envCiel) for (const m of [facade, trous, detail, presDe]) { m.envMap = J.envCiel; m.needsUpdate = true; }   // reflets du vrai ciel
  } };
  J.bati = etat;
}
let etat = null;
export const maj = (J, dt, t) => etat && etat.maj(t);
