// Accueil : cinq images, un seul geste pour partir. Derrière, le vrai monde tourne doucement autour de la voiture.
import { el, memoire, mouvementDoux, attends } from './dom.js';
import { dessin } from './dessins.js';
import { imageChoix } from './vignettes.js';
import { commence } from './hud.js';
import { rangeeVehicules, vehicules, ouvreReglages } from './reglages.js';
import { regle } from './options.js';

const CHOIX = [
  ['conduis', 'Je conduis', 'Tu tiens le volant', 'conduis'],
  ['tortue', 'Conduis pour moi', 'Automatique, tranquille', 'auto'],
  ['lievre', 'Conduis pour moi, vite !', 'Automatique, 200 km/h', 'vite'],
  ['fusee', 'Comme une fusée !', 'Automatique, 300 et plus', 'fusee'],
  ['vole', 'Je vole', 'Dans un avion', 'vol'],
];
/** Les choix qui lancent le pilote, et leur allure. */
const PILOTE = { auto: 'tortue', vite: 'lievre', fusee: 'fusee' };
let J,
  ecran = null,
  t0 = 0;
export const visible = () => !!ecran;
/** Pour partir sans montrer l'accueil (mode déjà choisi à l'écran d'entrée). */
export const prepare = jeu => (J = jeu);

/** Lance la partie selon le choix : conduis, auto, vite, fusee ou vol. `allure` : le pilote part aussi, à cette allure (utile avec vol). */
export async function pars(choix, allure = PILOTE[choix]) {
  if (ecran) {
    memoire.ecris('choix', choix);
    const e = ecran;
    ecran = null;
    e.classList.add('part');
    setTimeout(() => e.remove(), 380);
  }
  J.voix?.reveille();
  commence();
  const veh = memoire.lis('vehicule'),
    mode = choix === 'vol' ? 'avion' : 'voiture';
  const v = vehicules(J).find(q => q.id === veh && q.mode === mode);
  if (v && mode === 'voiture') J.choisitVehicule?.(v.id);
  if (mode !== J.joueur.mode) J.changeMode?.(mode);
  if (allure) {
    await attends(250);
    J.ui.pilote(allure);
  } else if (choix === 'conduis') {
    J.ui.annonce('À toi de conduire !', {
      icone: 'volant',
      sous: J.qualite.tactile ? 'Les gros boutons sont en bas.' : 'Avec les flèches du clavier.',
      voix: true,
      priorite: 2,
    });
    const vues = memoire.lis('aideRoute', 0); // les premières fois seulement
    if (vues < 3) {
      memoire.ecris('aideRoute', vues + 1);
      J.ui.annonce('Va où tu veux !', {
        icone: 'retourroute',
        sous: 'Route, herbe, chemins. Coincé ? Touche Route.',
        duree: 5600,
        voix: 'Va où tu veux : sur la route, dans l’herbe, sur les chemins. Si tu es coincé, touche le bouton Route.',
        priorite: 2,
      });
    }
  } else
    J.ui.annonce('On vole !', {
      icone: 'avion',
      sous: J.qualite.tactile ? 'Monte et descends avec les boutons du bas.' : 'E pour monter, C pour descendre.',
      voix: true,
      priorite: 2,
    });
}

function lisLesChoix() {
  const cartes = [...ecran.querySelectorAll('.carte-choix')];
  J.voix.dit('Choisis une image. Je conduis. Conduis pour moi. Conduis pour moi, vite ! Comme une fusée ! Ou bien : je vole.', { priorite: 3 });
  cartes.forEach((c, i) =>
    setTimeout(
      () => {
        c.classList.add('montre');
        setTimeout(() => c.classList.remove('montre'), 900);
      },
      1500 + i * 1500,
    ),
  );
}

export function montre(jeu) {
  J = jeu;
  t0 = performance.now();
  const dernier = memoire.lis('choix'),
    veh = memoire.lis('vehicule') || vehicules(J).find(v => v.mode === 'voiture')?.id;
  const carte = ([image, mot, sous, id]) =>
    el(
      'button',
      { class: 'carte-choix ' + id + (id === dernier ? ' dernier' : ''), on: { click: () => ecran && pars(id) } },
      el('span', { class: 'carte-image', html: imageChoix(image) }),
      el('span', { class: 'carte-mot' }, mot, el('small', {}, sous)),
      id === dernier && el('span', { class: 'encore' }, el('span', { html: dessin('etoile') }), 'Comme avant'),
    );
  const son = el('button', {
    class: 'rond',
    'aria-label': 'Couper ou remettre la voix et les sons',
    on: {
      click: () => {
        const v = !(J.options.son !== false);
        regle(J, 'son', v);
        regle(J, 'voix', v);
        peintSon();
        if (v) J.voix?.dit('Coucou !', { priorite: 3 });
      },
    },
  });
  const peintSon = () => {
    son.innerHTML = dessin(J.options.son === false ? 'muet' : 'son');
  };
  peintSon();
  const flotte =
    vehicules(J).filter(v => v.mode === 'voiture').length > 1 &&
    rangeeVehicules(J, 'voiture', veh, v => {
      memoire.ecris('vehicule', v.id);
      J.choisitVehicule?.(v.id);
    });
  ecran = el(
    'div',
    { id: 'accueil' },
    el(
      'header',
      {},
      el('div', { class: 'marque' }, el('span', { class: 'marque-petit' }, 'Jumeau numérique de la France'), el('h1', {}, 'Pyrénées-Orientales')),
      el(
        'div',
        { class: 'accueil-outils' },
        J.voix?.dispo && el('button', { class: 'rond', 'aria-label': 'Écouter les choix', html: dessin('voix'), on: { click: lisLesChoix } }),
        son,
        el('button', { class: 'rond', 'aria-label': 'Réglages pour les parents', html: dessin('reglages'), on: { click: () => ouvreReglages(J) } }),
      ),
    ),
    el('main', {}, el('div', { class: 'choix-depart' }, CHOIX.map(carte)), flotte),
    el(
      'footer',
      {},
      'Projet personnel non officiel créé par Alexandre BERTRAND. Données : IGN, RPG, cadastre, Copernicus, Sentinel-2 cloudless par EOX, © contributeurs OpenStreetMap. Les marques appartiennent à leurs propriétaires.',
    ),
  );
  // les touches ne conduisent pas la voiture derrière l'accueil
  for (const n of ['keydown', 'keyup']) ecran.addEventListener(n, e => e.stopPropagation());
  document.body.append(ecran);
  (ecran.querySelector('.dernier') || ecran.querySelector('.carte-choix')).focus({ preventScroll: true });
}

/** Milieu de la bande laissée libre entre le titre et les images, de 1 (haut de l'écran) à -1 (bas). Mesuré deux fois par seconde. */
let bande = 0.4,
  mesuree = 0;
function milieuLibre(t) {
  if (t - mesuree > 500) {
    mesuree = t;
    const haut = ecran.querySelector('header').getBoundingClientRect().bottom,
      bas = ecran.querySelector('.choix-depart').getBoundingClientRect().top;
    bande = 1 - (haut + bas) / innerHeight;
  }
  return bande;
}

/** Caméra de l'accueil : un lent tour autour de la voiture (fixe si l'appareil demande moins de mouvement). */
export function maj(jeu, t) {
  if (!ecran) return;
  const S = jeu.joueur,
    a = S.cap + 2.5 + (mouvementDoux() ? (t - t0) / 26000 : 0),
    d = 13,
    x = S.x + Math.cos(a) * d,
    y = S.y + Math.sin(a) * d,
    z = S.z ?? jeu.monde.solEn(S.x, S.y),
    c = jeu.camera;
  jeu.monde.versScene(x, y, Math.max(z + 4.2, jeu.monde.solEn(x, y) + 1.6), c.position);
  c.lookAt(jeu.monde.versScene(S.x, S.y, z + 0.8));
  c.rotateX(-Math.atan(milieuLibre(t) * Math.tan((c.fov * Math.PI) / 360))); // la voiture se montre au-dessus des images
}
