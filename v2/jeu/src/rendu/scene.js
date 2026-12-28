// Domaine Lointain et ciel : moteur de rendu. Deux scènes dessinées l'une sur l'autre (lointain puis proche), ombres en cascades, qualité, résolution dynamique, mesures.
// J.renderer, J.scene, J.sceneLoin, J.camera, J.cameraLoin, J.soleil, J.dirSoleil, J.mesure = { triangles, appels }, J.regleQualite(0..3).
import * as THREE from 'three';
import './brume.js'; // à charger avant toute matière : remplace des morceaux de shader
import * as ombres from './ombres.js';
import * as post from './post.js';
import * as plages from './plages.js';
import * as exemplaires from './exemplaires.js';
import { cadreLointain } from './lointain.js';
import { chrono, essaie } from './chrono.js';
import { conseil, estNiveau, surveille } from './perte.js';
import { matiere, vehicule } from '../conduite/formes.js';
import { prepareVent } from '../conduite/vent.js';
import { matieresTrain, premierWagon } from '../conduite/wagons.js';

// Réglages par niveau : 0 petite tablette, 1 tablette, 2 ordinateur, 3 ordinateur puissant
export const NIVEAUX = {
  pixel: [1, 1.5, 1.75, 2],
  rayon: [500, 700, 1100, 1500],
  rayonLeger: [2500, 4000, 7000, 10000],
  triangles: [0.9e6, 1.2e6, 2.4e6, 3.2e6], // budget par image, ombres comprises
  appels: [280, 350, 700, 900],
};
const SOLS = ['chaussee', 'trottoir', 'bordure', 'relief', 'marquage', 'details', 'rail', 'eau'],
  VOLUMES = ['murs', 'toits', 'ouvrage', 'mobilier', 'plein'];
const D = { echelle: 1, portee: 1, vol: 1, poids: 1, exces: 0, essaiPoids: 20, stable: 0, liste: [], essai: 12, depuis: 0, monta: false, lentes: 0, taille: null, gpu: null, aise: 0, peine: 0, baisse: false, memoire: 0 };
const LIMITE_MEMOIRE = [350e6, 450e6, 1200e6, 2000e6]; // géométries et textures, par niveau

export function init(J) {
  const canvas = document.getElementById('gl'),
    q = J.qualite,
    r = (J.renderer = creeRendu(J, canvas));
  r.autoClear = false;
  r.debug.checkShaderErrors = J.prm.has('essai'); // relire le journal de chaque shader fige le jeu : seulement pendant les essais
  surveille(J, canvas);
  r.info.autoReset = false;
  r.toneMapping = THREE.CustomToneMapping; // courbe définie dans brume.js
  r.shadowMap.type = THREE.PCFShadowMap;
  J.scene = new THREE.Scene();
  J.sceneLoin = new THREE.Scene();
  J.scene.fog = new THREE.Fog(0xcfe0ec, 1, 1e6); // sert à activer la brume (voir brume.js) et donne la couleur de l'horizon
  J.sceneLoin.fog = new THREE.Fog(0xcfe0ec, 1, 1e6);
  J.camera = new THREE.PerspectiveCamera(62, 1, 0.4, 16000);
  J.cameraLoin = new THREE.PerspectiveCamera(62, 1, 60, 600000);
  J.soleil = new THREE.DirectionalLight(0xffffff, 1);
  J.dirSoleil = new THREE.Vector3(-0.35, 0.75, 0.55).normalize();
  J.scene.add(J.soleil, J.soleil.target);
  J.mesure = { triangles: 0, appels: 0, echelle: 1 };
  J.regleQualite = n => regleQualite(J, n);
  D.gpu = chrono(r.getContext());
  plages.init(J);
  J.bus.ecoute('origine', ombres.invalide);
  ombres.regle(J);
  D.taille = () => taille(J);
  addEventListener('resize', D.taille);
  addEventListener('orientationchange', () => setTimeout(D.taille, 400)); // certaines tablettes donnent d'abord l'ancienne taille
  taille(J);
}

/** Tampon de profondeur inversé quand la carte graphique le permet : pas de scintillement au loin. « ?zsimple » imite un appareil qui ne l'a pas. */
function creeRendu(J, canvas) {
  const opt = { canvas, antialias: J.qualite.niveau < 2, powerPreference: 'high-performance', stencil: false };
  try {
    return new THREE.WebGLRenderer({ ...opt, reversedDepthBuffer: !J.prm.has('zsimple') });
  } catch (e) {
    console.warn('rendu simple :', e.message);
    return new THREE.WebGLRenderer({ ...opt, antialias: false });
  }
}

function taille(J) {
  const w = innerWidth,
    h = innerHeight,
    r = J.renderer;
  if (!w || !h) return;
  r.setPixelRatio(J.qualite.pixel * (post.actif(J) ? 1 : D.echelle)); // avec post-traitement, seule l'image interne change de taille
  r.setSize(w, h, false);
  post.taille(J, D.echelle);
  for (const c of [J.camera, J.cameraLoin]) {
    c.aspect = w / h;
    c.fov = w < h ? 78 : 62;
    c.updateProjectionMatrix();
  }
}

/**
 * Change le niveau de qualité en cours de jeu. doux : baisse décidée par le jeu lui-même en pleine partie. On garde alors les finitions et les deux cascades d'ombre :
 * les retirer obligerait à recompiler tous les shaders d'un coup, donc à figer l'image. La partie suivante, elle, part au niveau conseillé.
 */
function regleQualite(J, n, doux = false) {
  n = Math.min(3, Math.max(0, Math.round(n)));
  const q = J.qualite;
  if (q.niveau === n) return;
  q.niveau = n;
  q.finitions = doux && n === 1 ? 2 : n;
  q.ombres = n > 0;
  q.pixel = Math.min(devicePixelRatio || 1, NIVEAUX.pixel[n]);
  D.echelle = D.portee = D.poids = 1;
  portees(J);
  ombres.regle(J);
  // les blocs construits sans ombre (niveau 0) en reçoivent
  if (n)
    J.scene.traverse(o => {
      if (o.isMesh && SOLS.includes(o.name)) o.receiveShadow = true;
      if (o.isMesh && VOLUMES.includes(o.name)) o.castShadow = o.receiveShadow = true;
      if (o.isMesh) plages.ombreLoin(o);
    });
  taille(J);
  D.gpu?.oublie();
  J.bus.emet('qualite', { niveau: n });
}

/**
 * Niveau de départ : celui de l'adresse, sinon celui choisi dans les réglages, sinon celui que la dernière partie conseille,
 * sinon 1 sur tablette, et sur ordinateur 1, 2 ou 3 selon un essai d'un dixième de seconde.
 */
export function niveauDepart(prm, tactile) {
  if (prm.has('q')) return Math.min(3, Math.max(0, +prm.get('q') | 0));
  if (prm.has('essai')) return tactile ? 1 : 2;
  let choisi = null;
  try {
    choisi = JSON.parse(localStorage.getItem('options'))?.qualite ?? null;
  } catch {
    /* pas de mémoire */
  }
  const garde = estNiveau(choisi) ? choisi : conseil.lis();
  if (garde !== null) return garde;
  if (navigator.deviceMemory <= 2) return 0; // petite mémoire : on commence léger, le jeu montera s'il est à l'aise
  if (tactile) return 1;
  try {
    const r = new THREE.WebGLRenderer({ canvas: document.createElement('canvas'), powerPreference: 'high-performance' }),
      ms = essaie(r),
      perdu = r.getContext().isContextLost(); // le temps d'une carte graphique qui vient d'être relancée ne veut rien dire
    r.dispose();
    r.forceContextLoss();
    return perdu ? 2 : ms > 90 ? 1 : ms < 4 && (navigator.hardwareConcurrency || 4) >= 8 ? 3 : 2;
  } catch {
    return 2;
  }
}
function portees(J) {
  const q = J.qualite,
    n = q.niveau;
  q.rayon = NIVEAUX.rayon[n] * Math.max(0.6, D.portee) * Math.min(D.vol, D.poids);
  q.rayonLeger = NIVEAUX.rayonLeger[n] * D.portee * D.poids;
  q.echelleLoin = Math.max(0.5, D.portee);
}

/** En vol sur tablette, moins de blocs détaillés autour de soi : on en survole un nouveau toutes les trente secondes. Au-delà de 400 m, monde.js le fait déjà. */
function enVol(J) {
  const S = J.joueur,
    h = S.hauteurSol || 0;
  let vol = 1;
  if (J.qualite.niveau < 2 && S.mode === 'avion' && h < 400 && h > (D.vol < 1 ? 90 : 150)) vol = 0.6;
  if (vol === D.vol) return;
  D.vol = vol;
  portees(J);
}

/**
 * Budget de triangles et d'appels : une ville dense vue d'avion peut le dépasser. Après deux secondes de dépassement, on charge un peu moins loin ;
 * on ne revient qu'avec une bonne marge, et de moins en moins vite, pour ne pas décharger et recharger sans fin les mêmes blocs.
 */
function tientLeBudget(J) {
  const n = J.qualite.niveau,
    dt = Math.min(0.1, J.dtReel || 0),
    part = Math.max(J.mesure.triangles / NIVEAUX.triangles[n], J.mesure.appels / NIVEAUX.appels[n]);
  D.exces = part > 1.05 ? D.exces + dt : 0;
  D.stable = part < 0.7 ? D.stable + dt : 0;
  if (D.exces > 2 && D.poids > 0.6) {
    D.poids = Math.max(0.6, D.poids * 0.85);
    D.essaiPoids = Math.min(120, D.essaiPoids * 1.5);
  } else if (D.stable > D.essaiPoids && D.poids < 1) D.poids = Math.min(1, D.poids / 0.85);
  else return;
  D.exces = D.stable = 0;
  portees(J);
}

/**
 * Résolution dynamique. Quand le navigateur donne le temps de la carte graphique, on sait qui est en retard : trop d'image à calculer (on baisse la finesse) ou trop
 * d'objets à préparer (on baisse les distances) ; et on ne remonte que si le palier d'au-dessus tient à coup sûr. Sinon on se fie à la durée des images,
 * on remonte prudemment, et de moins en moins souvent si c'était trop. Dans les deux cas, un palier à la fois : pas de va-et-vient visible.
 */
function adapte(J) {
  const dt = J.dtReel;
  if (J.prm.has('essai') && !J.prm.has('dyn')) return; // captures : qualité fixe
  tientLeBudget(J);
  tientLaMemoire(J, dt || 0);
  D.lentes = dt > 0.3 ? D.lentes + 1 : 0; // une image très longue est un accident (veille, chargement) ; cinq de suite, un appareil dépassé
  if (!dt || (dt > 0.3 && D.lentes < 5) || document.hidden || J.pause) {
    D.liste.length = 0;
    return;
  }
  D.liste.push(dt);
  if (D.liste.length < 45 && (D.liste.length < 8 || D.liste.reduce((a, b) => a + b, 0) < 3)) return; // un appareil lent n'attend pas 45 images pour être soulagé
  const L = D.liste.sort((a, b) => a - b),
    med = L[L.length >> 1],
    but = J.qualite.niveau < 2 ? 1 / 30 : 1 / 50,
    duree = L.reduce((a, b) => a + b, 0),
    gpu = D.gpu?.ms() ? D.gpu.ms() / 1000 : null;
  D.liste = [];
  D.depuis += duree;
  J.mesure.gpu = gpu && gpu * 1000;
  if (med > but * 1.2) {
    if (D.monta && D.depuis < 25) D.essai = Math.min(180, D.essai * 2); // la remontée était de trop : on attendra plus longtemps avant de réessayer (plusieurs baisses de suite n'y changent rien)
    D.monta = false;
    descend(J, med / but, gpu !== null && gpu < but * 0.6);
    D.depuis = 0;
  } else if (med < but * 1.05 && D.depuis > (gpu === null ? D.essai : 6) && (gpu === null || gpu < but * 0.6)) {
    if (monte(J)) {
      if (D.monta) D.essai = Math.max(12, D.essai / 2); // la remontée d'avant a tenu
      D.monta = true;
      D.depuis = 0;
      D.gpu?.oublie();
    }
  }
  conseille(J, duree, med / but, gpu === null ? null : gpu / but);
}

/** Retient pour la prochaine partie un niveau plus haut (longtemps à l'aise) ou plus bas. En pleine partie, on ne change de niveau qu'une fois, et vers le bas. */
function conseille(J, duree, retard, charge) {
  const n = J.qualite.niveau,
    plein = D.echelle === 1 && D.portee === 1;
  // sans mesure de la carte graphique (la plupart des tablettes), on remonte seulement jusqu'au niveau de départ habituel, après deux minutes très fluides
  const aLaise = charge !== null ? charge < 0.35 && retard < 1.05 : retard < 0.75 && n < (J.qualite.tactile ? 1 : 2);
  D.aise = plein && aLaise ? D.aise + (charge !== null ? duree : duree / 2) : 0;
  D.peine = D.echelle < 0.62 && D.portee < 0.55 && retard > 1.2 ? D.peine + duree : 0;
  if (D.aise > 60 && n < (J.qualite.tactile ? 2 : 3)) {
    conseil.ecris(n + 1);
    D.aise = -1e9;
  } else if (D.peine > 8 && n > 0 && !D.baisse) {
    D.baisse = true;
    conseil.ecris(n - 1);
    regleQualite(J, n - 1, true);
  }
}

/** Mémoire de la carte graphique : au-delà de la limite on charge moins loin. Comptée toutes les cinq secondes, une centaine d'objets par image. */
function tientLaMemoire(J, dt) {
  D.memoire += dt;
  if (!D.pesee) {
    if (D.memoire < 5) return;
    D.memoire = 0;
    D.pesee = pese(J);
  }
  const r = D.pesee.next();
  if (!r.done) return;
  D.pesee = null;
  J.mesure.memoire = r.value;
  if (J.mesure.memoire > LIMITE_MEMOIRE[J.qualite.niveau] && D.poids > 0.5) {
    D.poids = Math.max(0.5, D.poids * 0.85);
    D.essaiPoids = Math.min(300, D.essaiPoids * 2);
    portees(J);
  }
}
function* pese(J) {
  const vus = new Set();
  let n = 0;
  const texture = t => {
    if (!t?.isTexture || vus.has(t) || !t.image) return;
    vus.add(t);
    n += t.userData.octets ?? (t.image.width || 1) * (t.image.height || 1) * (t.image.depth || 1) * (t.format === THREE.RedFormat ? 1 : 4) * (t.type === THREE.HalfFloatType ? 2 : 1) * 1.33;
  };
  const vois = o => {
    const g = o.geometry;
    if (!g || vus.has(g)) return;
    vus.add(g);
    n += g.userData.octets ?? Object.values(g.attributes).reduce((s, a) => s + (a.array?.byteLength || 0), g.index?.array.byteLength || 0);
    for (const m of [].concat(o.material)) {
      if (vus.has(m)) continue;
      vus.add(m);
      for (const t of [...Object.values(m), ...(m.userData.textures || [])]) texture(t);
    }
  };
  const pile = [J.scene, J.sceneLoin];
  for (let k = 1; pile.length; k++) {
    const o = pile.pop();
    vois(o);
    pile.push(...o.children);
    if (k % 120 === 0) yield;
  }
  for (const u of Object.values(J.uniformesBati || {})) texture(u.value);
  const s = J.renderer.getDrawingBufferSize(new THREE.Vector2()),
    ombre = J.soleil.shadow.mapSize.x ** 2 * 4 * (J.cascades || 0);
  return n + s.x * s.y * (post.actif(J) ? 64 : 24) + ombre;
}

function descend(J, exces, processeur) {
  if (D.echelle > 0.6 && !(processeur && D.portee > 0.5)) {
    D.echelle = Math.max(0.58, D.echelle * (exces > 1.7 ? 0.75 : 0.87));
    taille(J);
  } else if (D.portee > 0.5) {
    D.portee = Math.max(0.45, D.portee * 0.8);
    portees(J);
  }
  D.gpu?.oublie();
}
function monte(J) {
  if (D.portee < 1) {
    D.portee = Math.min(1, D.portee / 0.8);
    portees(J);
    return true;
  }
  if (D.echelle < 1) {
    D.echelle = Math.min(1, D.echelle / 0.87);
    taille(J);
    return true;
  }
  return false;
}

/**
 * Plan proche : 40 cm au sol, plus loin en vol (rien n'est jamais si près), pour garder de la précision au loin.
 * Un appareil sans tampon de profondeur inversé a bien moins de précision au loin : on recule encore le plan.
 */
function plans(J, c) {
  const S = J.joueur,
    interieur = J.vue && /interieur|cockpit|capot/.test(J.vue.nom),
    recul = J.renderer.capabilities.reversedDepthBuffer ? 1 : 2.2;
  const pres = interieur ? 0.12 : recul * ((S.mode === 'avion' || S.mode === 'exploration') && S.hauteurSol > 30 ? 1.5 : 0.4);
  if (c.near !== pres) {
    c.near = pres;
    c.updateProjectionMatrix();
  }
}

export function rends(J, dt) {
  const { renderer: r, camera: c, cameraLoin: l } = J;
  if (J.perdu) return;
  r.info.reset();
  adapte(J);
  enVol(J);
  plans(J, c);
  c.updateMatrixWorld();
  plages.oeil(c.position);
  const cadre = exemplaires.maj(J, c, ombres.maj(J));
  if (J.monde) plages.cadreBlocs([J.monde.blocs, J.monde.legers], cadre, ombres.lumieres);
  l.position.copy(c.position);
  l.quaternion.copy(c.quaternion);
  if (l.fov !== c.fov || l.aspect !== c.aspect) {
    l.fov = c.fov;
    l.aspect = c.aspect;
    l.updateProjectionMatrix();
  }
  l.updateMatrixWorld();
  cadreLointain(J, l);
  D.gpu?.debut();
  const cible = post.debut(J);
  r.setRenderTarget(cible);
  r.clear();
  r.render(J.sceneLoin, l);
  r.clearDepth();
  if (cible) cible.resolveDepthBuffer = true;
  plages.revue(() => r.render(J.scene, c));
  if (cible) post.fin(J, dt);
  D.gpu?.fin();
  J.mesure.triangles = r.info.render.triangles;
  J.mesure.appels = r.info.render.calls;
  J.mesure.echelle = D.echelle;
  J.mesure.portee = D.portee;
  J.mesure.poids = D.poids;
}

/** Compile à l'avance les shaders d'un objet comme ils serviront : dans l'image interne quand il y a des finitions, droit à l'écran sinon (les deux donnent des shaders différents). */
export function compile(J, objet, scene = J.scene) {
  const r = J.renderer,
    avant = r.getRenderTarget();
  r.setRenderTarget(post.debut(J));
  const p = r.compileAsync(objet, scene === J.sceneLoin ? J.cameraLoin : J.camera, scene);
  r.setRenderTarget(avant);
  return p;
}

/**
 * Une ombre de chaque sorte : à une ou deux faces, avec ou sans image, découpée ou pleine, seule ou en lot, avec ou sans normales. Le shader d'ombre dépend de tout cela,
 * et les blocs de départ n'ont pas de tout. Sur le calque lointain seulement : ces objets n'entrent que dans les cartes d'ombre.
 */
function ombresTypes(J) {
  const G = new THREE.Group();
  if (!J.qualite.ombres) return G;
  const map = new THREE.DataTexture(new Uint8Array(4).fill(255), 1, 1),
    plan = new THREE.PlaneGeometry(0.1, 0.1),
    nu = new THREE.BufferGeometry().setAttribute('position', plan.attributes.position).setIndex(plan.index);
  map.needsUpdate = true;
  for (const side of [THREE.FrontSide, THREE.DoubleSide])
    for (const [g, o] of [[plan, {}], [plan, { map }], [plan, { map, alphaTest: 0.5 }], [nu, {}]]) {
      const m = new THREE.MeshBasicMaterial({ ...o, side });
      for (let k = 0; k < 3; k++) {
        const p = k ? new THREE.InstancedMesh(g, m, 1) : new THREE.Mesh(g, m);
        if (k === 2) p.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(3).fill(1), 3);
        p.castShadow = true;
        p.layers.set(plages.CALQUE_LOIN);
        G.add(p);
      }
    }
  return G;
}

/** Un véhicule de chaque sorte, en lot et en modèle complet, et un wagon : ils n'arrivent qu'en pleine partie, leurs shaders doivent déjà être là. */
function figurants(J) {
  const G = new THREE.Group(),
    M = J.modeles,
    essaie = f => {
      try {
        f();
      } catch (e) {
        console.warn('préparation des véhicules', e.message);
      }
    },
    lot = (geometrie, materiau) => {
      for (const ombre of J.qualite.ombres ? [true, false] : [false]) {
        const o = new THREE.InstancedMesh(geometrie, materiau, 1);
        o.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(3).fill(1), 3);
        o.castShadow = ombre;
        materiau.onBeforeRender?.(J.renderer, J.scene, J.camera, geometrie, o); // l'ombre de contact du lot naît ici : sinon elle n'arriverait qu'avec la première voiture croisée
        G.add(o);
      }
    };
  essaie(() => lot(vehicule('moto'), matiere()));
  essaie(() => {
    const o = new THREE.Mesh(premierWagon('TER'), matieresTrain());
    o.castShadow = J.qualite.ombres;
    G.add(o);
  });
  if (!M?.fabrique) return G;
  essaie(() => {
    const { geometrie, materiau } = M.geometrieLegere('citadine');
    lot(geometrie, materiau);
  });
  for (const id of ['citadine', 'bus', 'moto', 'avion']) if (!M.ids || M.ids.includes(id)) essaie(() => G.add(M.fabrique(id, {})));
  return G;
}

/**
 * Fin du chargement : shaders compilés, première image dessinée derrière l'écran d'attente, puis, hors essais, trois images chronométrées pour régler la finesse de départ.
 */
export async function chauffe(J, marque) {
  const patience = ms => new Promise(f => setTimeout(f, ms)),
    modeles = J.monde.echantillons(),
    vehicules = figurants(J);
  prepareVent(J);
  // lot de mobilier encore vide (départ en pleine montagne) : sans ces deux attributs, remplacés au premier objet, son shader est refusé puis refait en pleine partie
  J.scene.traverse(({ isBatchedMesh, geometry: g }) => {
    if (isBatchedMesh && !g.attributes.color) for (const [nom, n] of Object.entries({ position: 3, color: 4 })) g.setAttribute(nom, new THREE.BufferAttribute(new Uint8Array(n), n, true));
  });
  J.scene.add(modeles, vehicules);
  await Promise.race([Promise.all([compile(J, J.scene), compile(J, J.sceneLoin, J.sceneLoin), post.compile(J)]), patience(12000)]);
  // chaque shader est terminé ici, même celui d'un objet encore hors du cadre : sinon le jeu se fige quand on tourne la tête
  for (const p of [...J.renderer.info.programs]) {
    p.getUniforms();
    await patience(0);
  }
  marque('shaders compilés');
  const gl = J.renderer.getContext(),
    un = new Uint8Array(4),
    image = () => {
      const t = performance.now();
      rends(J, 0);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, un);
      return performance.now() - t;
    };
  const types = ombresTypes(J),
    calques = J.soleil.shadow.camera.layers.mask;
  J.scene.add(types); // après la compilation : leurs matières ne servent pas à l'image
  J.soleil.shadow.camera.layers.enable(plages.CALQUE_LOIN);
  const range = plages.montreTout(J.scene);
  image();
  range();
  J.soleil.shadow.camera.layers.mask = calques;
  J.scene.remove(modeles, vehicules, types);
  for (const o of modeles.children) o.geometry.dispose();
  marque('première image');
  if (J.prm.has('essai')) return;
  await patience(0);
  const L = [image()];
  for (let total = L[0]; L.length < 4 && total < 400; total += L.at(-1)) L.push(image()); // un appareil très lent est jugé sur une seule image
  L.sort((a, b) => a - b);
  const but = J.qualite.niveau < 2 ? 1000 / 30 : 1000 / 50,
    ms = L[Math.min(1, L.length - 1)];
  // départ prudent : la finesse qui devrait tenir, avec un peu de marge ; la suite remonte d'elle-même
  D.echelle = Math.min(1, Math.max(0.58, Math.sqrt((but * 0.75) / ms)));
  if (D.echelle > 0.93) D.echelle = 1;
  else taille(J);
  marque('essai de vitesse');
}
