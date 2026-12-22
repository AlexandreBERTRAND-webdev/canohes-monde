// Domaine Lointain et ciel : moteur de rendu. Deux scènes dessinées l'une sur l'autre (lointain puis proche), ombres en cascades, qualité, résolution dynamique, mesures.
// J.renderer, J.scene, J.sceneLoin, J.camera, J.cameraLoin, J.soleil, J.dirSoleil, J.mesure = { triangles, appels }, J.regleQualite(0..3).
import * as THREE from 'three';
import './brume.js'; // à charger avant toute matière : remplace des morceaux de shader
import * as ombres from './ombres.js';
import * as post from './post.js';
import { cadreLointain } from './lointain.js';

// Réglages par niveau : 0 petite tablette, 1 tablette, 2 ordinateur, 3 ordinateur puissant
const NIVEAUX = {
  pixel: [1, 1.5, 1.75, 2],
  rayon: [500, 700, 1100, 1500],
  rayonLeger: [2500, 4000, 7000, 10000],
  triangles: [0.9e6, 1.2e6, 2.4e6, 3.2e6], // budget par image, ombres comprises
  appels: [280, 350, 700, 900],
};
const SOLS = ['chaussee', 'trottoir', 'relief', 'marquage'],
  VOLUMES = ['murs', 'toits', 'ouvrage', 'mobilier', 'plein'];
const D = { echelle: 1, portee: 1, vol: 1, poids: 1, exces: 0, essaiPoids: 20, stable: 0, liste: [], essai: 12, depuis: 0, taille: null };

export function init(J) {
  const canvas = document.getElementById('gl'),
    q = J.qualite,
    r = (J.renderer = creeRendu(J, canvas));
  r.autoClear = false;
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
  J.bus.ecoute('origine', ombres.invalide);
  ombres.regle(J);
  D.taille = () => taille(J);
  addEventListener('resize', D.taille);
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

/** Change le niveau de qualité en cours de jeu. */
function regleQualite(J, n) {
  n = Math.min(3, Math.max(0, Math.round(n)));
  const q = J.qualite,
    change = q.niveau !== n;
  q.niveau = n;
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
    });
  taille(J);
  if (change) J.bus.emet('qualite', { niveau: n });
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

/** Résolution dynamique : si l'image rame, on baisse la finesse, puis les distances ; on remonte prudemment, un palier à la fois. */
function adapte(J) {
  const dt = J.dtReel;
  if (J.prm.has('essai') && !J.prm.has('dyn')) return; // captures : qualité fixe
  tientLeBudget(J);
  if (!dt || dt > 0.3 || document.hidden || J.pause) {
    D.liste.length = 0;
    return;
  }
  D.liste.push(dt);
  if (D.liste.length < 45) return;
  const L = D.liste.sort((a, b) => a - b),
    med = L[L.length >> 1],
    but = J.qualite.niveau < 2 ? 1 / 30 : 1 / 50,
    duree = L.reduce((a, b) => a + b, 0);
  D.liste = [];
  D.depuis += duree;
  if (med > but * 1.2) {
    if (D.depuis < 25) D.essai = Math.min(180, D.essai * 2); // la remontée était de trop : on attendra plus longtemps avant de réessayer
    descend(J, med / but);
    D.depuis = 0;
  } else if (med < but * 1.05 && D.depuis > D.essai) {
    if (monte(J)) D.depuis = 0;
  }
}
function descend(J, exces) {
  if (D.echelle > 0.6) D.echelle = Math.max(0.58, D.echelle * (exces > 1.7 ? 0.75 : 0.87));
  else if (D.portee > 0.5) {
    D.portee = Math.max(0.45, D.portee * 0.8);
    portees(J);
    return;
  } else return;
  taille(J);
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
  const pres = interieur ? 0.12 : recul * (S.mode === 'avion' && S.hauteurSol > 30 ? 1.5 : 0.4);
  if (c.near !== pres) {
    c.near = pres;
    c.updateProjectionMatrix();
  }
}

export function rends(J, dt) {
  const { renderer: r, camera: c, cameraLoin: l } = J;
  r.info.reset();
  adapte(J);
  enVol(J);
  plans(J, c);
  c.updateMatrixWorld();
  ombres.maj(J);
  l.position.copy(c.position);
  l.quaternion.copy(c.quaternion);
  if (l.fov !== c.fov || l.aspect !== c.aspect) {
    l.fov = c.fov;
    l.aspect = c.aspect;
    l.updateProjectionMatrix();
  }
  l.updateMatrixWorld();
  cadreLointain(J, l);
  const cible = post.debut(J);
  r.setRenderTarget(cible);
  r.clear();
  r.render(J.sceneLoin, l);
  r.clearDepth();
  if (cible) cible.resolveDepthBuffer = true;
  r.render(J.scene, c);
  if (cible) post.fin(J, dt);
  J.mesure.triangles = r.info.render.triangles;
  J.mesure.appels = r.info.render.calls;
  J.mesure.echelle = D.echelle;
  J.mesure.portee = D.portee;
  J.mesure.poids = D.poids;
}
