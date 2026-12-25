// Domaine Interface enfant : affichage en jeu. Mini-carte et cadran en haut, les quatre gros boutons de l'enfant (conduire tout seul, choisir
// un lieu, avion ou voiture, pause), plaque de rue, panneau de commune, annonces. La vue, la maison et le reste sont dans la pause.
// Tout tient dans #interface (transparent aux touchers sauf les boutons) ; le bas de l'écran reste aux commandes de conduite (#commandes).
import { el, ecris, classe, distance, memoire, nomPropre } from './dom.js';
import { dessin } from './dessins.js';
import { vignette } from './vignettes.js';
import { communeEn, lieuParId, maison } from './donnees.js';
import { fiche, ouvreDestinations } from './destinations.js';
import { ouvrePause } from './reglages.js';
import { ouvreCarte } from './carte.js';
import { ouverte } from './fenetres.js';
import { creeBoutonRoute, majBoutonRoute } from './bouton_route.js';
import { majCameraRapide } from '../conduite/camera_rapide.js';
import { majVent } from '../conduite/vent.js';
import { ALLURES, NOMS, allureDe, suivante as allureSuivante } from '../conduite/allures.js';

let J,
  H = {},
  prochain = 0,
  prochainLent = 0,
  solVu = '', // plaque hors des routes : le dernier sol lu, et ce qui est écrit
  solDit = '',
  choisie = 'tortue'; // la dernière allure choisie : le bouton « Automatique » repart avec elle
const nomDe = d => (!d ? '' : typeof d === 'string' ? d : d.nom || '');

// ── construction ──
const rond = (id, icone, mot, action, classe_ = '') => {
  const b = el(
    'button',
    { id, class: 'bouton ' + classe_, 'aria-label': mot },
    el('span', { class: 'disque', html: dessin(icone) }),
    el('span', { class: 'mot' }, mot),
  );
  let dernier = -1e9;
  b.addEventListener('click', e => {
    if (e.timeStamp - dernier < 450) return; // double toucher d'un enfant : un seul geste, sinon l'avion redevient voiture aussitôt
    dernier = e.timeStamp;
    action();
    if (e.detail && !ouverte()) document.getElementById('gl').focus({ preventScroll: true });
  }); // toucher ou souris : le clavier revient à la conduite
  return b;
};

function cadran() {
  const arc = (r, d) =>
    `M${60 + r * Math.cos(d[0])} ${60 + r * Math.sin(d[0])}A${r} ${r} 0 1 1 ${60 + r * Math.cos(d[1])} ${60 + r * Math.sin(d[1])}`;
  const bornes = [Math.PI * 0.75, Math.PI * 2.25],
    d = arc(50, bornes);
  let traits = '';
  for (let i = 0; i <= 10; i++) {
    const a = bornes[0] + ((bornes[1] - bornes[0]) * i) / 10;
    const point = r => `${60 + r * Math.cos(a)} ${60 + r * Math.sin(a)}`;
    traits += `<path d="M${point(39)}L${point(i % 5 ? 36 : 33)}"/>`;
  }
  return `<svg viewBox="0 0 120 120" aria-hidden="true">
    <circle cx="60" cy="60" r="58" fill="#fffdf7"/>
    <g stroke="#1d2b4f" stroke-width="2.4" stroke-linecap="round" opacity=".4">${traits}</g>
    <path d="${d}" fill="none" stroke="#e3ddcd" stroke-width="9" stroke-linecap="round"/>
    <path id="arc" d="${d}" pathLength="100" fill="none" stroke="#2a9d8f" stroke-width="9" stroke-linecap="round" stroke-dasharray="0 200"/>
  </svg>`;
}

function construit() {
  const mini = el(
    'button',
    { id: 'mini', 'aria-label': 'Ouvrir la carte du département', on: { click: () => ouvreCarte(J) } },
    el('canvas', { width: 300, height: 300 }),
    el('span', { id: 'nord', 'aria-hidden': 'true' }, 'N'),
  );
  const plaque = el(
    'div',
    { id: 'plaque' },
    (H.num = el('span', { id: 'numero', hidden: true })),
    (H.rue = el('b', { id: 'rue' })),
    (H.ville = el('span', { id: 'ville' })),
    (H.passage = el('span', { id: 'passage', hidden: true })),
  );
  const boutons = el(
    'nav',
    { id: 'boutons', 'aria-label': 'Choix du jeu' },
    el(
      'div',
      { class: 'groupe g1' },
      (H.auto = rond('b-auto', choisie, 'Automatique', () => (J.auto.actif ? J.auto.arrete?.() : pilote(choisie)), 'auto')),
      rond('b-ou', 'ou', 'Où aller ?', () => ouvreDestinations(J), 'ou'),
    ),
    el(
      'div',
      { class: 'groupe g2' },
      (H.mode = rond('b-mode', 'avion', 'Avion', changeMode, 'mode')),
      rond('b-pause', 'pause', 'Pause', () => ouvrePause(J), 'pause'),
    ),
  );
  const compteur = el(
    'div',
    { id: 'cadran', role: 'img', 'aria-label': 'Vitesse' },
    el('span', { html: cadran() }),
    el('div', { class: 'chiffre' }, (H.kmh = el('b', {}, '0')), el('small', {}, 'km/h')),
    (H.limite = el('span', { id: 'limite', hidden: true })),
    (H.alt = el('span', { id: 'altitude', hidden: true })),
  );
  H.fil = el(
    'div',
    { id: 'fil' },
    (H.pilote = etatPilote()),
    (H.commune = el('div', { id: 'commune', hidden: true })),
    (H.annonce = el('div', { id: 'annonce', role: 'status', 'aria-live': 'polite', hidden: true })),
  );
  J.ui.cadre = el('div', { id: 'interface', hidden: true }, mini, plaque, boutons, compteur, H.fil, (H.route = creeBoutonRoute(J)), credit());
  document.body.append(J.ui.cadre);
  H.mini = mini;
  H.arc = compteur.querySelector('#arc');
  H.nord = mini.querySelector('#nord');
  H.disqueMode = H.mode.querySelector('.disque');
  H.motMode = H.mode.querySelector('.mot');
}

function credit() {
  // une ligne discrète ; le détail des sources est dans la pause. Sur tablette, pas de lien : un doigt d'enfant ne doit pas quitter le jeu
  const lien = (href, t) => (J.qualite.tactile ? t : el('a', { href, target: '_blank', rel: 'noopener' }, t));
  return el(
    'footer',
    { id: 'credit' },
    el(
      'span',
      { class: 'auteur' },
      'Jumeau numérique de la France, projet personnel non officiel créé par ',
      lien('https://bertrand.al/exandre/', 'Alexandre BERTRAND'),
      el('span', { class: 'contact' }, ' · ', lien('mailto:alexandre@bertrand.al', 'alexandre@bertrand.al')),
    ),
    el('span', { class: 'sources' }, 'Données : IGN, RPG, cadastre, Copernicus, Sentinel-2 cloudless par EOX, © contributeurs OpenStreetMap · marques à leurs propriétaires'),
  );
}

// ── pilote automatique ──
/** Lance le pilote, ou change son allure s'il roule déjà. allure : 'tortue' | 'lievre' | 'fusee', faux ou vrai (Tortue ou Lièvre), rien (la dernière choisie). */
export function pilote(allure = choisie, destination) {
  const A = J.auto,
    a = allureDe(allure);
  if (!A.lance) {
    annonce('Le pilote automatique n’est pas encore là.', { icone: 'tortue' });
    return;
  }
  if (!destination && A.actif) {
    A.regleAllure(a);
    majPilote(); // le dessin répond au doigt, sans attendre le prochain rafraîchissement
  } else A.lance({ allure: a, destination }); // en cas de refus, le pilote explique lui-même pourquoi
}
const allureEnCours = () => J.auto.allure || (J.auto.rapide ? 'lievre' : 'tortue');
function etatPilote() {
  const croix = el('button', {
    class: 'rond stop',
    'aria-label': 'Arrêter la conduite automatique',
    html: dessin('croix'),
    on: { click: () => J.auto.arrete?.() },
  });
  // un seul bouton pour l'allure : les trois dessins côte à côte, celui du moment allumé ; chaque toucher allume le suivant
  H.crans = ALLURES.map(a => el('span', { class: 'cran', 'data-a': a, html: dessin(a) }));
  H.vite = el('button', { id: 'b-vite', class: 'crans', on: { click: () => pilote(J.auto.actif ? allureSuivante(allureEnCours()) : choisie) } }, H.crans);
  return el('div', { id: 'pilote', hidden: true }, el('span', { class: 'texte' }, (H.piloteNom = el('b')), (H.piloteReste = el('small'))), H.vite, croix);
}
function majPilote() {
  const A = J.auto,
    actif = !!A.actif;
  if (H.pilote.hidden === actif) H.pilote.hidden = !actif;
  classe(H.auto, 'actif', actif);
  H.auto.setAttribute('aria-pressed', actif);
  if (H.auto.dataset.a !== choisie) {
    H.auto.dataset.a = choisie;
    H.auto.querySelector('.disque').innerHTML = dessin(choisie);
  }
  if (!actif) return;
  const a = allureEnCours();
  if (H.pilote.dataset.a !== a) {
    H.pilote.dataset.a = a;
    for (const c of H.crans) classe(c, 'ici', c.dataset.a === a);
    H.vite.setAttribute('aria-label', `Allure : ${NOMS[a]}. Toucher pour passer à ${NOMS[allureSuivante(a)]}.`);
  }
  ecris(H.piloteNom, nomDe(A.destination) || 'Promenade');
  ecris(H.piloteReste, etatDuTrajet());
}
/** La petite ligne du pilote : ce qu'il attend, sinon la distance qui reste, sinon là où mène la promenade. */
const ATTENTES = { feu: 'on attend au feu rouge', pieton: 'quelqu’un traverse', trafic: 'on laisse passer', chargement: 'je regarde la route' };
function etatDuTrajet() {
  const A = J.auto,
    vol = J.joueur.mode === 'avion';
  if (H.ralentit) return 'je ralentis, tu vas conduire';
  if (!vol && ATTENTES[A.attente]) return ATTENTES[A.attente];
  if (A.destination && A.restant >= 0) return 'encore ' + distance(A.restant);
  const etape = !vol && nomDe(A.voiture?.P?.destination);
  return etape ? 'vers ' + etape : 'pour regarder le pays';
}
/** Le pilote démarre, ralentit avant de rendre la main, ou s'arrête. */
function changePilote({ actif, raison, allure } = {}) {
  if (actif && allure && raison !== 'ralentit' && allure !== choisie) memoire.ecris('allure', (choisie = allure));
  H.ralentit = !!actif && raison === 'ralentit';
  if (!actif) oublieEtapes();
  if (!actif && raison === 'joueur' && J.ui.enJeu) annonce('À toi de conduire !', { icone: 'volant', duree: 2600 });
}

function changeMode() {
  const vers = J.joueur.mode === 'avion' ? 'voiture' : 'avion';
  if (J.auto.actif) J.auto.arrete?.({ net: true });
  J.changeMode?.(vers);
}
function majMode() {
  const a = J.joueur.mode === 'avion';
  if (H.mode.dataset.m === String(a)) return;
  H.mode.dataset.m = String(a);
  H.disqueMode.innerHTML = dessin(a ? 'voiture' : 'avion');
  ecris(H.motMode, a ? 'Voiture' : 'Avion');
  H.mode.setAttribute('aria-label', a ? 'Reprendre la voiture' : 'Prendre l’avion');
  J.ui.cadre.classList.toggle('vol', a);
}

// ── vitesse, limitation, altitude ──
/** Ce que vaut le cadran plein, en km/h : il s'agrandit avec l'allure du pilote, pour que l'aiguille ait toujours de la place. */
function pleinCadran(vol, rapide) {
  if (rapide) return (vol ? { lievre: 500, fusee: 900 } : { lievre: 250, fusee: 500 })[allureEnCours()] || 250;
  return vol ? 320 : Math.max(60, (J.options.vmax || 90) * 1.05);
}
const TEINTES = { normal: '#2a9d8f', trop: '#e8743b', vite: '#f2a51f', fusee: '#8b4fd0' };
function majCadran() {
  const S = J.joueur,
    k = Math.round(Math.abs(S.v) * 3.6),
    vol = S.mode === 'avion',
    rapide = !!(J.auto.actif && J.auto.rapide),
    but = Math.max(pleinCadran(vol, rapide), Math.min(k * 1.05, vol ? 900 : 500)); // après un passage en Tortue, le cadran suit la vitesse qui retombe
  H.plein = Math.max(k * 1.03, H.plein ? H.plein + (but - H.plein) * 0.12 : but); // jamais plein à ras bord
  ecris(H.kmh, String(k));
  const p = Math.min(100, (k / H.plein) * 100).toFixed(1);
  if (H.p !== p) {
    H.p = p;
    H.arc.setAttribute('stroke-dasharray', p + ' 200');
    H.arc.style.visibility = k ? 'visible' : 'hidden'; // un trait de longueur nulle laisserait un point
  }
  const teinte = vol ? 'normal' : k >= 298 ? 'fusee' : k >= 198 ? 'vite' : !rapide && H.v && k > H.v + 5 ? 'trop' : 'normal';
  if (H.teinte !== teinte) {
    H.teinte = teinte;
    H.arc.setAttribute('stroke', TEINTES[teinte]);
  }
  if (H.alt.hidden === vol) H.alt.hidden = !vol;
  if (vol) ecris(H.alt, Math.round((S.z || 0) / 10) * 10 + ' m');
}

// ── rue, commune, lieu au passage ──
const CARTOUCHE = n => (/^A/.test(n) ? 'autoroute' : /^N/.test(n) ? 'nationale' : /^D/.test(n) ? 'departementale' : 'autre');
/** Ce qui est écrit sur la plaque : numéro et nom connus, sinon le genre de route quand il est sûr, sinon rien (la commune reste affichée). */
function textesRue() {
  const S = J.joueur;
  if (S.mode === 'avion') return { nom: S.auSol ? 'Sur la piste' : 'En vol' };
  const q = J.reseau?.rueEn?.(S.x, S.y, S.cap, S.z);
  if (q) return { ...q, nom: q.peage ? 'Péage' : nomDeRue(q), num: q.peage || q.nat === 3 ? '' : q.num };
  const r = J.monde.routeEn(S.x, S.y, S.z, 6)?.r; // voie de service ou parking, absente du réseau : seuls les blocs la connaissent
  return r ? { nom: nomPropre(r.nom), num: r.num || '', nat: r.n } : { nom: nomDuSol(S) };
}
/** Loin des routes, la plaque dit où l'on se promène : on a le droit d'y être. Clé : nature du sol (v2/CONTRAT.md) ; les cours, places et jardins s'y confondent. */
const SOLS = {
  0: 'Dans l’herbe',
  1: 'Dans la nature',
  2: 'Dans les champs',
  3: 'Dans les vignes',
  4: 'Dans le verger',
  5: 'Dans la forêt',
  6: 'Dans la forêt',
  7: 'Dans les rochers',
  8: 'Sur le sable',
  11: 'Dans l’herbe',
  12: 'Dans la prairie',
  13: 'Dans l’eau',
  14: 'Sur le terrain de sport',
  17: 'Près des rails',
};
function nomDuSol(S) {
  const nom = J.monde.solEn(S.x, S.y) < -0.4 ? 'Dans l’eau' : SOLS[J.monde.natureEn(S.x, S.y)] || 'En balade';
  if (nom === solVu || !solDit) solDit = nom; // lu deux fois de suite : une tache de terre dans un pré ne fait pas clignoter la plaque
  solVu = nom;
  return solDit;
}
const GENRES = { 2: 'Autoroute', 3: 'Bretelle', 4: 'Rond-point', 5: 'Chemin' };
function nomDeRue(q) {
  const nom = nomPropre(q.nom);
  if (q.nat === 3) return q.vers ? 'Bretelle vers ' + q.vers : 'Bretelle';
  if (q.nat === 2 && !/^A/.test(q.num)) return nom; // route nationale à deux fois deux voies : son numéro suffit
  return nom || (q.nat === 4 || q.nat === 5 || q.nat === 2 ? GENRES[q.nat] : '');
}
function majRue() {
  const q = textesRue();
  // le panneau d'OpenStreetMap, sinon la règle du code de la route : c'est le réseau qui l'a calculée (v2/departement/reseau.py)
  // En Lièvre et en Fusée on ne la montre pas : elle ne vaut que pour la Tortue et pour celui qui conduit.
  H.v = J.joueur.mode === 'avion' || (J.auto.actif && J.auto.rapide) ? 0 : (J.auto.actif && J.auto.limite) || q.lim || 0;
  if (H.limite.hidden === !!H.v) H.limite.hidden = !H.v;
  if (H.v) ecris(H.limite, String(H.v));
  const num = (q.num || '').replace(/^([A-Z]+)\s*/, '$1 ');
  if (H.num.hidden === !!num) H.num.hidden = !num;
  if (num) {
    ecris(H.num, num);
    H.num.className = CARTOUCHE(num);
  }
  if (H.rue.hidden === !!q.nom) H.rue.hidden = !q.nom;
  ecris(H.rue, q.nom || '');
  // trop de texte pour un petit écran : jeu.css resserre la plaque
  H.rue.parentNode.classList.toggle('longue', (num + (q.nom || '') + H.ville.textContent).length > 40);
}
function majCommune() {
  const S = J.joueur,
    c = communeEn(S.x, S.y),
    nom = c ? c.n : J.monde.communeEn?.(S.x, S.y) || '';
  if (nom === J.ui.commune) return;
  const premiere = J.ui.commune === undefined;
  J.ui.commune = nom;
  J.ui.insee = c?.i;
  ecris(H.ville, nom || 'Pyrénées-Orientales');
  if (nom) J.bus.emet('commune', { nom, insee: c?.i, premiere });
}
/** Panneau d'entrée de ville ; `nouvelle` = ligne dorée quand la commune entre dans la collection. */
export function panneauCommune(nom, nouvelle) {
  if (!attente.some(q => q.commune === nom)) poste({ commune: nom, nouvelle, duree: nouvelle ? 4200 : 3000 });
}
function dessineCommune(q) {
  H.commune.replaceChildren(
    el('span', { class: 'eb10' }, q.commune),
    q.nouvelle ? el('span', { class: 'nouvelle' }, el('span', { html: dessin('etoile') }), q.nouvelle) : '',
  );
}
function majPassage() {
  const q = J.objets?.lieuProche?.(J.joueur.x, J.joueur.y),
    nom = q ? q.nom : '';
  if (H.passage.dataset.n === nom) return;
  H.passage.dataset.n = nom;
  H.passage.hidden = !nom;
  if (!nom) return;
  const texte = q.lien && !J.qualite.tactile ? el('a', { href: q.lien, target: '_blank', rel: 'noopener' }, nom) : nom;
  H.passage.replaceChildren(el('i', { style: { background: q.couleur || '#f7c42d' } }), texte);
}

// ── annonces : un seul panneau à la fois (annonce ou entrée de commune), deux en attente au plus ──
const attente = [];
let enVue = null,
  minuterie = 0;
/** Range un message dans la file. Une consigne du pilote dépend de l'endroit : elle remplace ce qui est affiché. */
function poste(q) {
  if (q.type === 'etape') {
    for (let i = attente.length - 1; i >= 0; i--) if (attente[i].type === 'etape') attente.splice(i, 1);
    attente.unshift(q);
    if (enVue) retire(suivante);
  } else attente.push(q);
  if (attente.length > 2) attente.splice(1, attente.length - 2);
  if (!enVue) suivante();
}
/** Le trajet est fini ou arrêté : ses consignes ne servent plus à rien, même celle qui est affichée. */
function oublieEtapes() {
  for (let i = attente.length - 1; i >= 0; i--) if (attente[i].type === 'etape') attente.splice(i, 1);
  if (enVue === H.annonce && H.annonce.classList.contains('type-etape') && !H.annonce.classList.contains('part')) retire(suivante);
}
/** On part d'un coup ailleurs : le panneau de la commune qu'on quitte n'a plus rien à faire à l'écran. */
function oublieCommune() {
  for (let i = attente.length - 1; i >= 0; i--) if (attente[i].commune) attente.splice(i, 1);
  if (enVue === H.commune && !H.commune.classList.contains('part')) retire(suivante);
}
function affiche(e, duree) {
  e.classList.remove('part');
  e.hidden = false;
  void e.offsetWidth; // relance l'animation d'arrivée
  e.classList.add('vient');
  enVue = e;
  clearTimeout(minuterie);
  minuterie = setTimeout(() => retire(suivante), duree);
}
/** Fait partir le panneau affiché, puis appelle la suite. */
function retire(suite) {
  const e = enVue;
  clearTimeout(minuterie);
  if (e) {
    e.classList.remove('vient');
    e.classList.add('part');
  }
  minuterie = setTimeout(() => {
    if (e) e.hidden = true;
    enVue = null;
    suite?.();
  }, 260);
}
function suivante() {
  const q = attente.shift();
  if (!q) return;
  if (q.commune) {
    dessineCommune(q);
    affiche(H.commune, q.duree);
    return;
  }
  const image = q.scene ? el('span', { class: 'image', html: vignette(q.scene) }) : q.icone && el('span', { class: 'icone', html: dessin(q.icone) });
  H.annonce.className = 'type-' + (q.type || 'info');
  H.annonce.replaceChildren(...[image, el('span', {}, el('b', {}, q.texte), q.sous && el('small', {}, q.sous))].filter(Boolean));
  affiche(H.annonce, q.duree);
  if (q.voix) J.voix?.dit(q.voix === true ? q.texte : q.voix, { priorite: q.priorite ?? (q.type === 'etape' ? 2 : 1) });
}
/** J.ui.annonce(texte, { icone, scene, sous, duree (ms ou s), voix (vrai ou phrase), type : info | etape | etoile | medaille, priorite }) */
export function annonce(texte, o = {}) {
  let duree = o.duree || 3400;
  if (duree < 60) duree *= 1000;
  if (!attente.some(q => q.texte === texte)) poste({ ...o, texte, duree });
}
/** Range tout de suite le panneau affiché et ceux qui attendent. */
export function silence() {
  attente.length = 0;
  if (enVue) retire(suivante); // un mot arrivé pendant que l'ancien s'en va est montré juste après
}

// ── clavier : chiffres dans l'ordre des boutons, puis l'allure, la vue et la maison ; M pour la carte, P ou Échap pour la pause ──
function touche(e) {
  if (!J.ui.enJeu || ouverte() || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
  const b = {
    Digit1: 'b-auto',
    Digit2: 'b-ou',
    Digit3: 'b-mode',
    Digit4: 'b-pause',
    Digit5: 'b-vite',
    KeyP: 'b-pause',
    Escape: 'b-pause',
    KeyM: 'mini',
  }[e.code];
  if (b) {
    e.preventDefault();
    document.getElementById(b).click();
  } else if (e.code === 'Digit6') J.vueSuivante?.();
  else if (e.code === 'Digit7') fiche(J, maison());
}

export function init(jeu) {
  J = jeu;
  choisie = allureDe(memoire.lis('allure'));
  document.body.classList.toggle('tactile', J.qualite.tactile);
  J.ui = Object.assign(J.ui || {}, { enJeu: false, annonce, silence, panneauCommune, pilote, allureChoisie: () => choisie, commune: undefined, H });
  construit();
  addEventListener('keydown', touche);
  J.bus.ecoute('mode', majMode);
  J.bus.ecoute('auto', changePilote);
  J.bus.ecoute('arrivee', arrive);
  J.bus.ecoute('teleport', oublieCommune);
}
/** Fin du trajet automatique (ou lieu atteint en avion : l'appareil tourne autour). */
function arrive({ destination, survol } = {}) {
  if (!J.ui.enJeu || destination?.mission) return; // une mission a ses propres phrases
  const nom = nomDe(destination),
    lieu = lieuParId(destination?.id),
    texte = survol ? 'Regarde en bas !' : 'On est arrivé !';
  annonce(texte, { scene: lieu?.icone, icone: lieu ? null : 'arrivee', sous: nom, duree: 4200, voix: nom ? `${texte} ${nom}.` : texte, priorite: 2 });
}

/** Montre l'interface de jeu et lance la partie. */
export function commence() {
  J.ui.enJeu = true;
  J.ui.cadre.hidden = false;
  document.body.classList.add('en-jeu');
  document.getElementById('gl').focus({ preventScroll: true });
  J.bus.emet('commence');
}

export function maj(jeu, dt, t) {
  majCameraRapide(J, dt); // ici parce que l'affichage passe après la caméra du véhicule
  majVent(J, dt);
  if (!J.ui.enJeu) return;
  majBoutonRoute(dt);
  if (t < prochain) return;
  prochain = t + (J.qualite.tactile ? 120 : 80);
  majCadran();
  majPilote();
  majMode();
  if (t < prochainLent) return;
  prochainLent = t + 400;
  majRue();
  majCommune();
  majPassage();
}
