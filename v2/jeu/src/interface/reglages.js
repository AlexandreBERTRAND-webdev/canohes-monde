// Pause, réglages pour les parents, aide de jeu.
import { el } from './dom.js';
import { dessin } from './dessins.js';
import { ouvre, fermeTout, gros, choix, ouverte } from './fenetres.js';
import { imageVehicule } from './vignettes.js';
import { maison, metsMaison } from './donnees.js';
import { fiche } from './destinations.js';
import { ouvreTresors } from './collection.js';
import { regle } from './options.js';
import { balise } from '../noyau/images.js';

// ── véhicules : les images viennent du domaine Véhicules (SVG, adresse d'image) ou d'un dessin de secours ──
const REPLI = [
  { id: 'voiture', nom: 'Voiture', mode: 'voiture', repli: true },
  { id: 'avion', nom: 'Avion', mode: 'avion', repli: true },
];
export const vehicules = J => (J.vehicules?.length ? J.vehicules : REPLI);
/** Photo du véhicule prise dans l'atelier du domaine Véhicules ; à défaut, un dessin. */
export function imageDe(v) {
  const e = el('span', { class: 'vehicule-image' }),
    dessine = () => (e.innerHTML = imageVehicule(v.mode));
  if (v.repli) dessine();
  else {
    const src = v.image || `vehicules/${v.id}.webp`;
    let redemandee = false;
    const im = el('img', {
      src,
      alt: '',
      on: {
        error: () => {
          if (redemandee) return dessine();
          redemandee = true;
          balise(src).then(b => (im.src = b.src), dessine); // connexion coupée au mauvais moment
        },
      },
    });
    e.append(im);
  }
  return e;
}
export function rangeeVehicules(J, mode, courant, action) {
  const r = el('div', { class: 'vehicules', role: 'radiogroup', 'aria-label': 'Choisir le véhicule' });
  for (const v of vehicules(J).filter(q => !mode || q.mode === mode)) {
    const b = el(
      'button',
      {
        class: 'vehicule',
        role: 'radio',
        'aria-checked': String(v.id === courant),
        on: {
          click: () => {
            for (const q of r.children) q.setAttribute('aria-checked', String(q === b));
            action(v);
          },
        },
      },
      imageDe(v),
      el('span', {}, v.nom),
    );
    r.append(b);
  }
  r.style.setProperty('--n', r.children.length);
  return r;
}

// ── plein écran ──
export const pleinEcranPossible = () => !!(document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen);
export function pleinEcran() {
  const d = document,
    e = d.documentElement;
  if (d.fullscreenElement || d.webkitFullscreenElement) (d.exitFullscreen || d.webkitExitFullscreen).call(d);
  else Promise.resolve((e.requestFullscreen || e.webkitRequestFullscreen)?.call(e, { navigationUI: 'hide' })).catch(() => {});
}

// ── pause ──
export function ouvrePause(J) {
  if (ouverte('pause')) return;
  const reprise = () => fermeTout(J);
  const veh = J.joueur.vehicule?.id ?? J.joueur.vehicule ?? vehicules(J).find(v => v.mode === J.joueur.mode)?.id;
  ouvre(J, {
    id: 'pause',
    titre: 'Pause',
    icone: 'pause',
    classe: 'large pause',
    focus: '.reprendre',
    contenu: [
      el(
        'div',
        { class: 'zone' },
        el('button', { class: 'reprendre', on: { click: reprise } }, el('span', { html: dessin('jouer') }), 'Continuer'),
        rangeeVehicules(J, null, veh, v => {
          reprise();
          if (v.mode !== J.joueur.mode) J.changeMode?.(v.mode);
          J.choisitVehicule?.(v.id);
        }),
        el(
          'div',
          { class: 'actions-pause' },
          gros('maison', 'Maison', () => fiche(J, maison())),
          gros('vue', 'Changer la vue', () => {
            reprise();
            J.vueSuivante?.();
          }),
          gros('medaille', 'Mes trésors', () => ouvreTresors(J)),
          J.remetSurRoute &&
            J.joueur.mode === 'voiture' &&
            gros('retourroute', 'Sur la route', () => {
              reprise();
              J.remetSurRoute();
            }),
          gros('aide', 'Comment jouer', () => ouvreAide(J)),
          gros('reglages', 'Réglages', () => ouvreReglages(J)),
          J.comptes && !J.comptes.sans && gros('joueurs', J.comptes.connecte() ? 'Mes stats' : 'Mon compte', () => J.comptes.ouvre()),
          pleinEcranPossible() &&
            gros('plein', 'Plein écran', () => {
              pleinEcran();
              reprise();
            }),
        ),
        el(
          'button',
          { class: 'simple', on: { click: () => J.explore.entre(J.joueur.x, J.joueur.y) } },
          el('span', { class: 'mini-icone', html: dessin('ou') }),
          el('span', {}, 'Exploration (comme Google Earth)'),
        ),
        el(
          'button',
          { class: 'simple', on: { click: () => location.assign(location.pathname) } },
          el('span', { class: 'mini-icone', html: dessin('maison') }),
          el('span', {}, 'Changer d’adresse de départ'),
        ),
        el(
          'button',
          {
            class: 'simple',
            on: {
              click: e => {
                const m = metsMaison(J);
                e.currentTarget.lastChild.textContent = 'C’est fait : ta maison est ' + (m.ou ? 'à ' + m.ou : 'ici');
                J.voix?.dit('Voilà, ta maison est ici.', { priorite: 3 });
              },
            },
          },
          el('span', { class: 'mini-icone', html: dessin('maison') }),
          el('span', {}, 'Mettre ma maison ici'),
        ),
        sources(),
      ),
    ],
  });
}
const sources = () =>
  el(
    'p',
    { class: 'sources-texte' },
    'Jumeau numérique de la France, projet personnel non officiel et sans but lucratif, créé par Alexandre BERTRAND. ',
    el('a', { href: 'mailto:alexandre@bertrand.al' }, 'alexandre@bertrand.al'),
    ' · ',
    el('a', { href: 'https://bertrand.al/exandre/', target: '_blank', rel: 'noopener' }, 'bertrand.al/exandre'),
    el('br'),
    'Sources : IGN (BD TOPO, LiDAR HD, BD ORTHO), RPG, cadastre, © contributeurs OpenStreetMap, Copernicus, textures CC0. Sentinel-2 cloudless - https://s2maps.eu by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2016). Polices Baloo 2 et Overpass (SIL OFL). Les noms et les couleurs des enseignes servent à reconnaître les lieux ; les marques appartiennent à leurs propriétaires, sans lien avec ce projet.',
  );

// ── réglages ──
const TOURNER = [
  ['boutons', 'Boutons'],
  ['volant', 'Volant'],
  ['inclinaison', 'Pencher'],
];
const OUINON = [
  [true, 'Oui'],
  [false, 'Non'],
];
const TRAFIC = [
  [false, 'Aucune'],
  [true, 'Un peu'],
  ['beaucoup', 'Beaucoup'],
];
export function ouvreReglages(J) {
  const O = J.options,
    ligne = (icone, titre, detail, g) =>
      el(
        'div',
        { class: 'reglage' },
        el('span', { class: 'reglage-icone', html: dessin(icone) }),
        el('span', { class: 'reglage-texte' }, el('b', {}, titre), el('small', {}, detail)),
        g,
      );
  const r = (cle, valeurs, titre, courant = O[cle]) => choix(titre, valeurs, courant, v => regle(J, cle, v));
  const heure =
    O.heure === null || O.heure === undefined ? null : [9, 13, 19, 22].reduce((a, b) => (Math.abs(b - O.heure) < Math.abs(a - O.heure) ? b : a));
  ouvre(J, {
    id: 'reglages',
    titre: 'Réglages',
    icone: 'reglages',
    classe: 'large reglages',
    focus: '[role=radio]',
    contenu: [
      el(
        'div',
        { class: 'zone' },
        ligne(
          'volant',
          'Aide à la conduite',
          'La voiture suit la route quand tu lâches le volant, et ralentit avant les virages. Elle ne te retient jamais.',
          r('aide', OUINON, 'Aide à la conduite'),
        ),
        J.commandes &&
          ligne(
            'voiture',
            'Avance toute seule',
            'Il reste juste à tourner et à freiner. Bien pour les tout petits.',
            r('gazAuto', OUINON, 'Avance toute seule'),
          ),
        J.commandes &&
          J.qualite.tactile &&
          ligne('ici', 'Pour tourner', 'Des boutons, un volant, ou en penchant la tablette.', r('commande', TOURNER, 'Pour tourner')),
        ligne(
          'vitesse',
          'Vitesse maximale',
          'En kilomètres par heure.',
          r(
            'vmax',
            [
              [50, '50'],
              [90, '90'],
              [130, '130'],
              [200, '200'],
            ],
            'Vitesse maximale',
          ),
        ),
        ligne(
          'midi',
          'Heure du jour',
          'La lumière dehors.',
          r(
            'heure',
            [
              [9, 'Matin', 'matin'],
              [13, 'Midi', 'midi'],
              [19, 'Soir', 'soir'],
              [22, 'Nuit', 'nuit'],
            ],
            'Heure du jour',
            heure,
          ),
        ),
        ligne('son', 'Sons', 'Moteur, klaxon, étoiles.', r('son', OUINON, 'Sons')),
        ligne(
          'voix',
          'Voix',
          J.voix?.dispo === false ? 'Cet appareil n’a pas de voix française.' : 'Elle lit les noms et guide le trajet.',
          r('voix', OUINON, 'Voix'),
        ),
        ligne('aide', 'Phrases simples', 'Des mots courts pour les petits.', r('simple', OUINON, 'Phrases simples')),
        ligne('trafic', 'Autres voitures', 'Des voitures qui roulent autour de toi.', r('trafic', TRAFIC, 'Autres voitures')),
        J.comptes?.actif && ligne('joueurs', 'Routes des joueurs', 'Sur la petite carte.', r('joueurs', OUINON, 'Routes des joueurs')),
        ligne(
          'montagne',
          'Beauté des images',
          'À baisser si le jeu saccade.',
          r(
            'qualite',
            [
              [0, 'Légère'],
              [1, 'Moyenne'],
              [2, 'Belle'],
              [3, 'Très belle'],
            ],
            'Beauté des images',
            O.qualite ?? J.qualite.niveau,
          ),
        ),
      ),
    ],
  });
}

// ── comment jouer ──
export function ouvreAide(J) {
  const t = J.qualite.tactile,
    carte = (icone, titre, texte) => el('div', { class: 'conseil' }, el('span', { html: dessin(icone) }), el('b', {}, titre), el('small', {}, texte));
  const touches = [
    ['Conduire, voler', 'Flèches ou ZQSD'],
    ['Freiner', 'Flèche du bas, espace'],
    ['Monter, descendre', 'E et C'],
    ['Klaxon', 'H'],
    ['Retour sur la route', 'R'],
    ['Automatique', '1'],
    ['Où aller', '2'],
    ['Avion ou voiture', '3'],
    ['Tortue, lièvre, fusée', '5'],
    ['Changer la vue', '6'],
    ['Maison', '7'],
    ['Carte', 'M'],
    ['Pause', 'P'],
  ];
  ouvre(J, {
    id: 'aide',
    titre: 'Comment jouer',
    icone: 'aide',
    classe: 'large',
    contenu: [
      el(
        'div',
        { class: 'zone' },
        el(
          'div',
          { class: 'conseils' },
          carte('volant', 'Conduire', t ? 'Les gros boutons en bas : tourner à gauche, avancer et freiner à droite.' : 'Les flèches du clavier.'),
          carte('retourroute', 'Va où tu veux', 'Route, herbe, chemins. Coincé ? Touche Route.'),
          carte('tortue', 'Automatique', 'La voiture roule toute seule. Regarde le paysage !'),
          carte('fusee', 'Tortue, lièvre, fusée', 'Pendant que la voiture roule toute seule, touche les trois dessins pour changer d’allure.'),
          carte('etoile', 'Les étoiles', 'Une étoile dorée t’attend près de chaque lieu.'),
          carte('ou', 'Où aller ?', 'Choisis une image, le jeu t’y emmène.'),
          carte('avion', 'Voler', 'Appuie sur Avion pour voir le pays d’en haut.'),
        ),
        !t &&
          el(
            'dl',
            { class: 'touches' },
            touches.map(([a, b]) => el('div', {}, el('dt', {}, a), el('dd', {}, b))),
          ),
      ),
    ],
  });
  J.voix?.dit('Va où tu veux. Si tu es coincé, touche le bouton Route. Et si tu appuies sur Automatique, la voiture roule toute seule.', {
    priorite: 3,
  });
}
