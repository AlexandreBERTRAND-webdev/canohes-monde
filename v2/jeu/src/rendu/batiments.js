// Domaine Bâtiments : murs et toits (couche « murs »), débords et ferronneries (couche « details »), et tout près du joueur les baies et les objets
// modelés (batiments_pres.js). Quatre variantes d'un même matériau. Chaque tuile de 500 m porte deux versions de ses bâtiments, rangées par lots
// de 125 m (meta.bati.lots) : rendu/plages.js dessine l'une ou l'autre selon la distance, en un seul appel par tuile. La couche « details » et les objets
// de façade viennent de n.bin, chargé à l'approche (J.monde.surPres).
// Les façades sont composées dans le shader : couleur du bâtiment x matière (photo CC0) + travées dessinées (fenêtres, volets, portes) + reflet des vitres.
// Codage de uv et sty : voir v2/generateur/batiments_maille.py. Textures : v2/jeu/outils/textures_batiments.py.
import * as THREE from 'three';
import { pixels, prepare as prepareImage, remplit } from '../noyau/images.js';
import { sansFaute } from '../noyau/fichiers.js';
import vertexPars from './batiments_vs.glsl';
import fragmentPars from './batiments_fs.glsl';
import { BAIES } from './batiments_formes.js';
import { creePres, TRAVEES } from './batiments_pres.js';

// palette des menuiseries, même ordre que « menuiseries » dans styles/batiments.json
const MENUISERIES = ['#f2f2ee', '#43484d', '#9a6b42', '#5a3b26', '#2f5d43', '#93ab8b', '#3f79a8', '#7d93a3', '#a32a24', '#6b2430', '#b9bcb8', '#d9c9a8', '#c98f35', '#3f9a96', '#24272a', '#c29a6a'];
// taille réelle (m) d'une image de matière : murs puis toits
const TAILLES = [3, 3, 2, 2.2, 2.6, 2, 2.7, 1.9, 4.83, 2.7, 3, 3.2, 1.4, 2, 4, 2.4];

/** Les planches du domaine : [fichier, côté d'une case en pixels, colonnes, côté voulu]. */
const planches = q => { const cote = q > 1 ? 384 : q > 0 ? 256 : 192;                              // pixels par travée de 3 m
  return [['matieres', 512, 4, q > 0 ? 512 : 256], q > 0 && ['matieres_n', 512, 4, q > 1 ? 512 : 256], ['travees_c', 384, 8, cote], ['travees_m', 384, 8, cote], ['travees_n', 384, 8, cote]]; };
const lecture = ([nom, cote, colonnes, c]) => ['bati/' + nom + '.webp', { cote, colonnes, c, brut: true }];
/** Lecture des planches, lancée dès l'ouverture de la page. */
export const lisAvance = J => planches(J.qualite.niveau).forEach(p => p && prepareImage(...lecture(p)));

/** Sans la planche : un mur uni de la bonne couleur, sans fenêtre, plutôt que pas de matériau du tout. */
const SECOURS = { matieres: [128, 128, 128, 255], matieres_n: [128, 128, 255, 255], travees_c: [255, 255, 255, 255], travees_m: [255, 0, 0, 255], travees_n: [128, 128, 0, 255] };

/** Range une planche en tableau de textures, une couche par case : pas de bavure entre cases, mipmaps propres. */
async function atlas(planche, J) {
  if (!planche) return null;
  const c = planche[3], allege = () => { t.source.data.data = null; t.onUpdate = null; };                                    // la copie en mémoire vive ne sert plus une fois envoyée à la carte
  const { data, width = c, couches } = await sansFaute(planche[0], () => pixels(...lecture(planche)).then(p => ({ data: p.data, couches: p.couches })), { data: new Uint8Array(SECOURS[planche[0]]), width: 1, couches: 1 },
    p => { t.onUpdate = allege; remplit(t, { data: p.data, width: c, height: c, depth: p.couches }); });
  const t = new THREE.DataArrayTexture(data, width, width, couches);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true;
  t.anisotropy = Math.min([1, 4, 8, 16][J.qualite.niveau] || 4, J.renderer.capabilities.getMaxAnisotropy());
  t.userData.partage = true; t.onUpdate = allege;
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
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += eclatBati(normal);')
      .replace('#include <opaque_fragment>', 'if (bTrou) discard;\n#include <opaque_fragment>');
  };
  return m;
}

/** Couleurs, matières et lumière communes aux quatre matériaux. */
async function uniformes(J, q) {
  const [mat, matN, c, m, n] = await Promise.all(planches(q).map(p => atlas(p, J)));
  const lin = h => { const k = new THREE.Color(h); return new THREE.Vector3(k.r, k.g, k.b); }, v = value => ({ value });
  return { tMat: v(mat), tMatN: v(matN), tTravC: v(c), tTravM: v(m), tTravN: v(n), uMenuiseries: v(MENUISERIES.map(lin)), uTailles: v(TAILLES), uTravees: v(TRAVEES.map(t => new THREE.Vector2(...t))),
    uBaies: v(BAIES.map(b => new THREE.Vector4(b[0], b[1], b[2], b[3]))), uOeil: v(new THREE.Vector3()), uNuit: v(0), uSoleilMonde: v(new THREE.Vector3(-.35, .75, .55).normalize()), uCielHaut: v(new THREE.Color(0x6fa3d6)), uCielBas: v(new THREE.Color(0xd9e6ee)) };
}

/** Prépare une tuile de murs : emprise, et pour chaque lot de 125 m les triangles de sa version complète, où chercher les baies à modeler de près. */
function prepare(b, o) {
  const C = o.userData.cases, q = C.tout, { position: p, scale: e } = o, [ti, tj] = o.userData.ou.split('_').map(Number), L = new Map(), total = o.geometry.attributes.position.count / 3;
  if (C.lot) C.lot.forEach((k, i) => { if (k > 15 || C.genre[i] === 2) return; if (!L.has(k)) L.set(k, { x: b.x0 + ti * 500 + (k % 4) * 125, y: b.y0 + tj * 500 + (k >> 2) * 125, t: [] }); L.get(k).t.push([C.debuts[i] / 3, C.fins[i] / 3]); });
  return { b, o, z: p.y + q[1] * e.y, x0: b.x0 + p.x + q[0] * e.x, x1: b.x0 + p.x + q[3] * e.x, y0: b.y0 - p.z - q[5] * e.z, y1: b.y0 - p.z - q[2] * e.z, lots: [...L.values()], total };
}
const carre = (x, y, x0, y0, x1, y1) => Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(y0 - y, 0, y - y1));

/** Distance de la caméra à la tuile. */
const regle = (T, x, y, z) => { T.loin = Math.hypot(carre(x, y, T.x0, T.y0, T.x1, T.y1), Math.max(0, z - T.z - 30)); };

export async function init(J) {
  const q = J.qualite.niveau, U = (J.uniformesBati = await uniformes(J, q)), [facade, trous, detail, presDe] = ['', 'TROUS', 'DETAILS', 'PRES'].map(g => materiau(U, q, g)), tuiles = new Map(), pres = creePres(J, presDe, U.uOeil);
  J.monde.couche('murs', { materiau: facade, ombre: true, recoit: true, ordre: 0 });
  J.monde.couche('toits', { materiau: facade, ombre: true, recoit: true, ordre: 0 });
  J.monde.couche('details', { materiau: detail, ombre: false, recoit: true, ordre: 1 });
  J.monde.surBloc(function* (b) {
    const L = b.groupe.children.filter(o => o.name === 'murs').map(o => prepare(b, o));
    yield;
    const pourPres = L.map(T => { const { position: p, uv, color, sty } = T.o.geometry.attributes;
      return { pos: p.array, uv: uv.array, col: color.array, sty: sty.array, o: T.o.position.toArray(), e: T.o.scale.toArray(), lots: T.lots.length ? T.lots.map(l => [l.x, l.y, 125, l.t]) : [[T.x0, T.y0, 500, [[0, T.total]]]] }; });
    yield* pres.bloc(b, pourPres);
    tuiles.set(b.cle, L);
  });
  J.monde.surPres?.(b => pres.objets(b));
  J.monde.surDecharge(b => { tuiles.delete(b.cle); pres.oublie(b); });
  let suivant = 0, debut = 3;                                                                      // les premières images dessinent toutes les variantes : elles se compilent pendant le chargement
  /** Triangles demandés à la carte par ce domaine, avant le tri de ce qui est hors champ, bloc par bloc : mesure des essais. */
  const nombre = o => (!o.visible ? 0 : o.userData.cases ? o.userData.cases.vue.total : Math.min(o.geometry.drawRange.count, (o.geometry.index || o.geometry.attributes.position).count)) / 3, somme = L => L.reduce((n, T) => n + nombre(T.o), 0);
  const mesure = () => [...tuiles].map(([c, L]) => `${c} : murs ${somme(L)}`).join(' ; ') + ` ; baies ${nombre(pres.R.mailles[0])}, tuiles ${nombre(pres.R.mailles[1])}, modelées jusqu'à ${pres.portee.toFixed(0)} m`;
  etat = { pres, tuiles, mesure, maj(t) {
    const p = J.camera.position, x = p.x + J.monde.F.x, y = J.monde.F.y - p.z, h = J.heure ?? 14;
    pres.maj(t, x, y, J.joueur.hauteurSol || 0, debut > 0 ? 500 : J.charge ? 30 : 1.5 + Math.min(12, (J.dtReel || 0) * 50));        // un appareil lent garde le même rythme par seconde
    if (t < suivant && !debut) return;
    suivant = t + 120;
    for (const L of tuiles.values()) for (const T of L) {
      regle(T, x, y, p.y);
      T.o.material = debut || T.loin < pres.portee ? trous : facade;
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
