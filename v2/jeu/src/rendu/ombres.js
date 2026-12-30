// Domaine Lointain et ciel : ombres du soleil en une ou deux cascades, stables (accrochées au quadrillage de la carte d'ombre) et cadrées devant la caméra.
// La première lumière (J.soleil) éclaire ; la deuxième, d'intensité nulle, ne sert qu'à porter la carte d'ombre lointaine (voir brume.js).
import * as THREE from 'three';
import { CALQUE_LOIN, cascades } from './plages.js';

// Par niveau de qualité : [demi-largeur en m, taille de la carte, rayon du flou en texels] de chaque cascade
const CASCADES = [
  [],
  [[75, 2048, 1.1]],
  [
    [40, 2048, 1.7],
    [260, 2048, 1.1],
  ],
  [
    [48, 4096, 2.4],
    [420, 4096, 1.4],
  ],
];
/** Risques 66 coupe les ombres pour lire le terrain comme une carte. Le jeu n'y touche pas. */
export const REGLAGES = { actives: true };
const RECUL = 900; // distance de la lumière au centre, en m : reliefs et tours compris

const L = [],
  droite = new THREE.Vector3(),
  haut = new THREE.Vector3(),
  centre = new THREE.Vector3(),
  avant = new THREE.Vector3();
let tour = 0,
  dernierSoleil = new THREE.Vector3();

export { L as lumieres };

const LOTS = new WeakMap();
/**
 * Matière d'ombre d'un lot (exemplaires ou maillage groupé), une par matière. Avec celle que three.js prête à tout le monde, le programme change à chaque passage
 * d'un lot à un objet simple : il est alors recherché de nouveau, texte compris, plusieurs fois par image.
 */
export function ombrePropre(o) {
  const m = o.material;
  if (o.customDepthMaterial || Array.isArray(m) || m.alphaTest > 0 || m.alphaMap || m.displacementMap) return;
  if (!LOTS.has(m)) LOTS.set(m, new THREE.MeshDepthMaterial());
  o.customDepthMaterial = LOTS.get(m);
}
/** Copie d'une matière pour un autre genre d'objet (seul, exemplaires, groupé) : une matière partagée entre deux genres change de programme, elle aussi, à chaque image. */
export function jumelle(m) {
  const u = m.userData;
  m.userData = {}; // clone() le recopierait par un texte : ni textures, ni fonctions
  const c = m.clone();
  c.userData = { ...(m.userData = u) };
  if (m.defines) c.defines = { ...m.defines };
  if (m.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile) c.onBeforeCompile = m.onBeforeCompile;
  if (m.customProgramCacheKey !== THREE.Material.prototype.customProgramCacheKey) c.customProgramCacheKey = m.customProgramCacheKey;
  return c;
}

/** Crée ou refait les cascades pour le niveau de qualité courant. */
export function regle(J) {
  const niveau = REGLAGES.actives && J.qualite.ombres ? (J.qualite.finitions ?? J.qualite.niveau) : 0,
    plan = CASCADES[niveau];
  while (L.length < 2) {
    const s = L.length ? new THREE.DirectionalLight(0xffffff, 0) : J.soleil;
    s.name = 'soleil ' + L.length;
    L.push(s);
  }
  L.forEach((s, i) => {
    const c = plan[i];
    if (!c) {
      s.castShadow = false;
      if (i) J.scene.remove(s, s.target);
      s.shadow.dispose();
      s.shadow.map = null;
      return;
    }
    J.scene.add(s, s.target);
    s.castShadow = true;
    s.shadow.mapSize.set(c[1], c[1]);
    s.shadow.map?.dispose();
    s.shadow.map = null;
    s.shadow.radius = c[2];
    s.userData.base = c[0];
    s.userData.demi = 0;
    s.shadow.autoUpdate = false;
    s.shadow.camera.userData.rang = i;
    s.shadow.camera.layers.mask = i ? 1 << CALQUE_LOIN : 1; // la carte lointaine ne prend que le décor des blocs
  });
  cascades(L.slice(0, plan.length));
  J.renderer.shadowMap.enabled = plan.length > 0;
  J.cascades = plan.length;
}

/** Largeur de la cascade : par paliers, plus grande quand on prend de la hauteur. */
function demiLargeur(base, h) {
  const k = Math.max(1, h / (base * 0.9));
  return base * 2 ** Math.ceil(Math.log2(k) - 0.01);
}

// Voiture fermée : l'ombre de ces pièces, à l'intérieur ou collées à la caisse, ne se voit pas. Les jantes restent : sans elles le soleil passe à travers les roues.
const DEDANS = /^(interieur|siege|peau|habit|cheveux|casquette|chrome|noir)$/;
function allegeVoiture(G) {
  if (!G || G.userData.ombresTriees) return;
  G.userData.ombresTriees = true;
  let fermee = false;
  G.traverse(o => (fermee ||= o.name === 'interieur'));
  if (fermee) G.traverse(o => DEDANS.test(o.name) && (o.castShadow = false));
}

/** Recadre les cascades. À appeler à chaque image, avant le rendu. Rend la lumière qui porte la carte proche. */
export function maj(J) {
  if (!J.cascades) return null;
  allegeVoiture(J.voiture);
  const S = J.joueur,
    F = J.monde.F,
    h = Math.max(0, S.hauteurSol || 0),
    d = J.dirSoleil;
  J.camera.getWorldDirection(avant);
  // repère de la lumière
  droite.set(-d.z, 0, d.x).normalize();
  haut.crossVectors(d, droite).normalize();
  const bouge = dernierSoleil.distanceToSquared(d) > 1e-8;
  dernierSoleil.copy(d);
  tour++;
  const enAir = J.cascades > 1 && h > 120; // en vol, la carte lointaine suffit au sol ; la proche ne sert plus qu'à l'avion, qui se fait de l'ombre à lui-même
  for (let i = 0; i < J.cascades; i++) {
    const s = L[i],
      o = s.shadow;
    // la cascade lointaine est refaite une image sur trois : son contenu bouge à peine
    if (i && !bouge && !o.needsUpdate && s.userData.demi && tour % 3) continue;
    const autour = enAir && !i,
      demi = autour ? s.userData.base : demiLargeur(s.userData.base, i ? Math.min(h, 900) * 1.7 : h), // vue d'avion : la ville entière garde ses ombres
      c = o.camera;
    if (demi !== s.userData.demi) {
      s.userData.demi = demi;
      Object.assign(c, { left: -demi, right: demi, top: demi, bottom: -demi, near: 5, far: RECUL * 2 + demi });
      c.updateProjectionMatrix();
      const texel = (2 * demi) / o.mapSize.x;
      o.normalBias = texel * 1.1;
      o.bias = -(0.02 + texel * 0.35) / (RECUL * 2 + demi);
    }
    // centre : un peu devant le regard, au niveau du sol sous l'avion
    J.monde.versScene(S.x, S.y, (S.z || 0) - (autour ? 0 : h), centre);
    const av = autour ? 0 : demi * (i ? 0.55 : 0.5),
      n = Math.hypot(avant.x, avant.z) || 1;
    centre.x += (avant.x / n) * av;
    centre.z += (avant.z / n) * av;
    accroche(centre, F, (2 * demi) / o.mapSize.x);
    s.target.position.copy(centre);
    s.position.copy(centre).addScaledVector(d, RECUL);
    s.target.updateMatrixWorld();
    s.updateMatrixWorld();
    o.updateMatrices(s);
    o.needsUpdate = true;
  }
  return L[0];
}

/** Déplace le centre au multiple entier de texel le plus proche, compté depuis une origine fixe du monde (même quand l'origine flottante change). */
function accroche(c, F, texel) {
  const ox = F.x,
    oz = -F.y;
  const u = (c.x + ox) * droite.x + c.y * droite.y + (c.z + oz) * droite.z,
    v = (c.x + ox) * haut.x + c.y * haut.y + (c.z + oz) * haut.z;
  c.addScaledVector(droite, Math.round(u / texel) * texel - u).addScaledVector(haut, Math.round(v / texel) * texel - v);
}

/** L'origine flottante a sauté : les cartes gardées d'une image sur l'autre ne sont plus au bon endroit. */
export const invalide = () =>
  L.forEach(s => {
    s.shadow.needsUpdate = true;
  });
