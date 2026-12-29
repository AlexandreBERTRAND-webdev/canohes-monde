// Démarrage et boucle du jeu. Chaque module exporte init(J) et, si besoin, maj(J, dt, t). Voir v2/CONTRAT.md.
import { bus } from './noyau/bus.js';
import { connecte, lisSur } from './noyau/fichiers.js';
import * as scene from './rendu/scene.js';
import * as monde from './noyau/monde.js';
import * as ciel from './rendu/ciel.js';
import * as routes from './rendu/routes.js';
import * as batiments from './rendu/batiments.js';
import * as terrain from './rendu/terrain.js';
import * as vegetation from './rendu/vegetation.js';
import * as eau from './rendu/eau.js';
import * as lointain from './rendu/lointain.js';
import * as panneaux from './objets/panneaux.js';
import * as commerces from './objets/commerces.js';
import * as monuments from './objets/monuments.js';
import * as mobilier from './objets/mobilier.js';
import * as reseau from './conduite/reseau.js';
import * as autopilote from './conduite/autopilote.js';
import * as trafic from './conduite/trafic.js';
import * as commandes from './interface/commandes.js';
import * as modeles from './vehicules/modeles.js';
import * as voiture from './vehicules/voiture.js';
import * as avion from './vehicules/avion.js';
import * as camera from './vehicules/camera.js';
import * as sons from './vehicules/sons.js';
import * as hud from './interface/hud.js';
import * as menus from './interface/menus.js';
import * as carte from './interface/carte.js';
import * as comptes from './interface/comptes.js';
import * as voix from './interface/voix.js';
import * as exploration from './interface/exploration.js';
import { demandeDepart, departAChoisir } from './interface/depart.js';
const APRES_SCENE = [ciel], APRES_MONDE = [lointain, terrain, eau, vegetation, routes, batiments, panneaux, commerces, monuments, mobilier, reseau],
  JEU = [commandes, autopilote, modeles, voiture, avion, trafic, camera, sons, voix, hud, menus, carte, comptes,
    exploration]; // en dernier : en exploration, c'est elle qui place la caméra

/** Une autre page du même monde (Risques 66) dépose ici ses modules avant de charger ce fichier ; vide dans le jeu. */
JEU.push(...(globalThis.__EN_PLUS || []));

const MONDE = [ciel, lointain, terrain, eau, vegetation, routes, batiments, panneaux, commerces, monuments, mobilier], // ce qui se construit autour du joueur
  FIGURANTS = [voiture, trafic, camera];

const prm = new URLSearchParams(location.search),
  nombre = (cle, sinon) => (Number.isFinite(parseFloat(prm.get(cle))) ? parseFloat(prm.get(cle)) : sinon), // une adresse abîmée ne doit pas envoyer la voiture nulle part
  tactile = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
const niveau = scene.niveauDepart(prm, tactile),
  N = scene.NIVEAUX;
const J = (window.__J = {
  prm,
  bus: bus(),
  options: { vmax: 90 },
  charge: true,
  pause: false,
  etapes: [], // [nom, ms depuis l'ouverture de la page] : où passe le temps du démarrage (voir essais/perf.mjs)
  entrees: { gaz: 0, frein: 0, dir: 0, monte: 0, main: 0, klaxon: 0 },
  auto: { actif: false },
  qualite: { niveau, tactile, ombres: niveau > 0, pixel: Math.min(devicePixelRatio || 1, N.pixel[niveau]), rayon: N.rayon[niveau], rayonLeger: N.rayonLeger[niveau] },
  joueur: {
    mode: 'voiture',
    x: nombre('x', 686223),
    y: nombre('y', 6172821),
    z: undefined,
    cap: nombre('cap', 0),
    v: 0,
    dir: 0,
    tangage: 0,
    roulis: 0,
    hauteurSol: 0,
    auSol: true,
  },
});

/** Police de l'interface : le navigateur ne redemande pas une police ratée. */
document.fonts?.load('700 16px "Baloo 2"').catch(async () => {
  try {
    document.fonts.add(await new FontFace('Baloo 2', await (await fetch('polices/baloo2.woff2')).arrayBuffer(), { weight: '400 800' }).load());
  } catch {
    /* celle de l'appareil */
  }
});

const marque = nom => J.etapes.push([nom, Math.round(performance.now())]);
const souffle = (ms = 0) => new Promise(f => setTimeout(f, ms));
const etape = (t, p) => {
  const e = document.getElementById('etape'),
    b = document.getElementById('barre');
  if (e) e.textContent = t;
  if (b) b.firstElementChild.style.width = p + '%';
};

// ── solidité : une panne d'un domaine ne fige ni le chargement ni l'image ──
/** Sans eux, pas de jeu. Les autres peuvent manquer (arbres, panneaux, trafic...) : on joue sans. */
const ESSENTIELS = new Set([monde, commandes, modeles, voiture, avion, camera, hud, menus]),
  enPanne = new Set(),
  pannes = (J.pannes = new Map()); // module ou « image » → nombre d'erreurs
function note(quoi, e) {
  const n = (pannes.get(quoi) || 0) + 1;
  pannes.set(quoi, n);
  if (n > 1) return; // la même erreur à chaque image ne remplit pas le journal
  console.error('panne', e);
  if (prm.has('essai')) setTimeout(() => { throw e; }); // les essais, eux, doivent la voir
}
const initie = async liste => {
  for (const m of liste)
    try {
      await m.init?.(J);
    } catch (e) {
      if (ESSENTIELS.has(m)) throw e;
      enPanne.add(m);
      note(m, e);
    }
};
/** Une coupure ne doit rien faire perdre : nos propres fichiers sont lus en entier et redemandés (noyau/fichiers.js). En pleine partie, la photo d'un bloc a déjà ses propres essais (terrain.js). */
const lisFichier = window.fetch.bind(window);
window.fetch = (adresse, options) =>
  options || typeof adresse !== 'string' || /^\w+:/.test(adresse) || (!J.charge && adresse.endsWith('p.jpg'))
    ? lisFichier(adresse, options)
    : lisSur(lisFichier, adresse, (k, coupe) => {
        const e = k > 1 && !window.__erreur && document.getElementById('etape');
        if (coupe) window.__sansInternet = true; // index.html montre « Réessayer »
        if (e) e.textContent = coupe ? 'Internet ne répond pas. On attend qu’il revienne…' : 'Internet hésite, on redemande…';
      }).finally(() => (window.__sansInternet = false));
/** Ce qu'on dit au grand qui lira l'écran. */
const motsDe = e =>
  /webgl/i.test(e.message)
    ? 'Cet appareil ne peut pas afficher le jeu en 3D (il lui manque WebGL 2). Mets le navigateur à jour, ou essaie sur une tablette ou un ordinateur plus récent.'
    : navigator.onLine === false || /fetch|network|load failed|http/i.test(e.message)
      ? 'Internet ne répond pas. Vérifie la connexion, puis touche « Réessayer ».'
      : 'Le monde n’a pas pu se charger (' + e.message + '). Touche « Réessayer ».';

/** Le bloc du joueur : tout le reste peut attendre. */
async function attendLeBloc() {
  const S = J.joueur,
    t0 = performance.now();
  for (let tour = 0; ; tour++) {
    while (!J.monde.pret(S.x, S.y) && J.monde.echecs(S.x, S.y) < 4 && performance.now() - t0 < 90000) {
      J.monde.maj(0.016, performance.now());
      etape('Chargement des environs', 15 + Math.min(70, (performance.now() - t0) / 200));
      await souffle(8);
    }
    if (J.monde.pret(S.x, S.y)) return;
    // pas de bloc : s'il manque vraiment, on joue sans lui ; si c'est la connexion, on attend son retour
    let coupee = false;
    while (!(await connecte(lisFichier))) {
      if (performance.now() - t0 > 180000) throw new Error('fetch : plus de connexion');
      coupee = window.__sansInternet = true;
      etape('Internet ne répond pas. On attend qu’il revienne…', 60);
      await souffle(4000);
    }
    window.__sansInternet = false;
    if (!coupee && tour) return;
    J.monde.redemande(S.x, S.y); // connexion revenue : le bloc a droit à de nouveaux essais
  }
}

/** Départ toujours sur une route, dans le bon sens. */
function poseSurRoute() {
  const S = J.joueur,
    bonne = w => w.n < 5 && w.niv === 0;
  for (let r = 0; r <= 400; r += 8) {
    const nb = Math.max(1, r / 4);
    for (let k = 0; k < nb; k++) {
      const a = (k / nb) * 6.283,
        q = J.monde.routeEn(S.x + Math.cos(a) * r, S.y + Math.sin(a) * r, undefined, 4, bonne);
      if (!q) continue;
      let c = q.cap + (q.r.s < 0 ? Math.PI : 0);
      if (q.r.s === 0 && prm.has('cap') && Math.cos(c - S.cap) < 0) c += Math.PI;
      Object.assign(S, { x: q.x, y: q.y, cap: c });
      return;
    }
  }
}

/**
 * Derrière l'écran d'attente : les alentours finissent de se construire (mobilier, arbres, trafic), la voiture et la caméra se placent, les shaders se compilent
 * et la première image est dessinée. L'enfant ne voit le jeu qu'une fois fluide.
 */
async function installe() {
  const t0 = performance.now(),
    limite = prm.has('essai') ? 20000 : 7000;
  J.fige = true;
  for (let tour = 0; performance.now() - t0 < limite; tour++) {
    const t = performance.now();
    monde.maj(J, 0.016, t);
    for (const m of [...FIGURANTS, ...MONDE])
      try {
        if (enPanne.has(m)) continue;
        m.maj?.(J, 0.016, t);
      } catch (e) {
        if (!tour) console.error('mise en place', e); // un figurant en panne n'empêche pas de jouer
      }
    J.camera.updateMatrixWorld();
    if (tour > 30 && !J.monde.enAttente(700) && !J.objets?.tuiles?.enAttente()) break;
    etape('On met tout en place', 88);
    await souffle(4);
  }
  J.fige = false;
  marque('environs posés');
  etape('En route !', 95);
  await scene.chauffe(J, marque);
}

function demarre() {
  const tous = [...APRES_SCENE, ...APRES_MONDE, ...JEU].filter(m => m.maj && !enPanne.has(m)),
    essaie = (quoi, f, dt, t) => {
      try {
        f(J, dt, t);
      } catch (e) {
        note(quoi, e); // le reste du jeu continue, l'image aussi
      }
    };
  const pas = (dt, t) => {
    essaie(monde, monde.maj, dt, t);
    for (const m of tous) essaie(m, m.maj, dt, t);
  };
  if (prm.has('essai')) J.pas = pas; // les essais font avancer le jeu sans dessiner (essais/test_solidite.mjs)
  let avant = performance.now();
  const boucle = t => {
    requestAnimationFrame(boucle);
    const dtr = Math.min(1, Math.max(0, (t - avant) / 1000)),
      dt = Math.min(0.05, dtr);
    avant = t;
    J.dtReel = dtr;
    if (!J.pause) pas(dt, t);
    essaie('image', scene.rends, dt, t);
    J.images = (J.images || 0) + 1;
  };
  requestAnimationFrame(boucle);
}

try {
  if (departAChoisir(prm)) {
    J.choix = await demandeDepart(); // adresse puis mode, avant de charger le monde autour
    Object.assign(J.joueur, { x: J.choix.x, y: J.choix.y });
  }
  marque('programme');
  for (const m of APRES_MONDE) m.lisAvance?.(J); // images décodées à côté, pendant que la scène se prépare
  scene.init(J);
  await initie(APRES_SCENE);
  etape('Chargement du monde', 10);
  await monde.init(J);
  J.monde.recale(J.joueur.x, J.joueur.y);
  J.monde.planifie(); // les blocs se téléchargent pendant que les modules se préparent
  await initie(APRES_MONDE);
  marque('monde initié');
  await initie(JEU);
  marque('modules initiés');
  await attendLeBloc();
  marque('bloc du joueur');
  if (!prm.has('libre') && J.choix?.mode !== 'exploration') poseSurRoute();
  J.joueur.z = J.monde.hauteurEn(J.joueur.x, J.joueur.y);
  J.depart = { ...J.joueur };
  await installe();
  J.charge = false;
  document.getElementById('charge')?.remove();
  J.bus.emet('pret');
  demarre();
  marque('jeu affiché');
  window.__pret = true;
} catch (e) {
  console.error(e);
  etape(motsDe(e), 100);
  window.__erreur = String(e);
}
