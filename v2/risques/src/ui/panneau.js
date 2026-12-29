// Le panneau de Risques 66 : deux onglets (Risques, Projet), un seul écran à la fois. À gauche sur ordinateur, en bas sur téléphone, replié en pastille au volant et en vol.
import { el as $ } from '../../../jeu/src/interface/dom.js';
import { communeEn } from '../../../jeu/src/interface/donnees.js';
import { RISQUES, AVERTISSEMENT, COURT } from './scenarios.js';
import * as sim from '../simulation.js';
import * as projet from '../projet.js';
import * as coupures from '../vue/coupures.js';
import { ici, enVue, altitude, vaVoir } from '../vue/ou.js';
import { bilan, verdict, synthese, NIVEAUX, nombre, dec } from './textes.js';

const { E, MODES } = sim, { P, TYPES } = projet;
let J, H = {}, onglet = 'risques', ouvert = true, vue = null, ecran = '', prochain = 0, plusDeVues = false, depuisProjet = false, message = '';

const bouton = (texte, f, classe = '', o = {}) => $('button', { type: 'button', class: classe, ...o, on: { click: f } }, texte);
const PRINCIPALES = { crue: ['reel', 'hauteur', 'danger'], submersion: ['reel', 'hauteur', 'ecart'], tsunami: ['reel', 'hauteur', 'arrivee'], incendie: ['reel', 'arrivee', 'intensite'], seisme: ['dommage', 'mmi'], route: ['reel', 'allonge'] };

export function construit(jeu) {
  J = jeu;
  H.onglets = [['risques', '🌊', 'Risques'], ['projet', '🏗️', 'Projet']].map(([id, i, t]) => bouton([$('i', { 'aria-hidden': 'true' }, i), t], () => { onglet = id; ouvert = true; dessine(true); }, 'r-onglet', { 'data-o': id }));
  H.plie = bouton('', () => { ouvert = !ouvert; dessine(true); }, 'r-plie');
  H.corps = $('div', { class: 'r-corps' });
  H.panneau = $('aside', { class: 'r-panneau', 'aria-label': 'Risques et projets' }, $('div', { class: 'r-tete' }, H.onglets, H.plie), H.corps);
  H.joue = bouton('', () => sim.lecture(), 'r-joue');
  H.heure = $('b', { class: 'r-heure' });
  H.curseur = $('input', { type: 'range', min: 0, max: 1000, value: 0, 'aria-label': 'Moment de la simulation', on: { input: e => { sim.lecture(false); sim.regle((e.target.value / 1000) * E.duree); } } });
  H.legende = $('div', { class: 'r-legende r-flotte', hidden: true });
  H.temps = $('div', { class: 'r-temps', hidden: true }, H.joue, H.heure, H.curseur, $('small', { class: 'r-court' }, COURT));
  H.pastille = bouton('', () => { ouvert = true; dessine(true); }, 'r-pastille', { hidden: true });
  H.point = $('div', { class: 'r-point', hidden: true });
  H.racine = $('div', { id: 'r66' }, H.point, H.legende, H.temps, H.panneau, H.pastille);
  document.body.append(H.racine);
  for (const n of ['simulation', 'projet']) J.bus.ecoute(n, () => dessine());
  J.bus.ecoute('toucher', p => {
    if (onglet !== 'risques' || E.etat !== 'repos' || !E.risque || !sim.veutPoint()) return;
    E.point = [p.x, p.y]; dessine(true);
  });
}
export function ouvre(suite) { if (suite) onglet = suite === 'projet' ? 'projet' : 'risques'; dessine(true); }

// ── un écran = une fonction ; la clé dit s'il faut le refaire (un curseur qu'on tire ne doit pas disparaître sous le doigt) ──
function dessine(force) {
  if (!H.racine) return;
  const v = enVue(), risque = onglet === 'risques', cle = [onglet, ouvert, v, risque ? [E.risque?.id, E.etat, E.mode, !!E.routes, !!E.bilan, E.message, E.point?.join(), depuisProjet] : [P.etape, P.actif?.type, P.attend, !!P.niveaux, JSON.stringify(P.niveaux), P.message, message]].flat().join('|');
  document.body.classList.toggle('r66-ouvert', ouvert); document.body.classList.toggle('r66-vue', v);
  document.body.classList.toggle('r66-vise', v && ((risque && !!E.risque && E.etat === 'repos' && sim.veutPoint()) || (!risque && P.etape === 'pose')));
  for (const b of H.onglets) b.setAttribute('aria-pressed', String(b.dataset.o === onglet));
  H.plie.textContent = ouvert ? (v ? 'Réduire' : 'Fermer') : 'Ouvrir'; H.plie.setAttribute('aria-expanded', String(ouvert));
  H.panneau.hidden = !v && !ouvert; H.pastille.hidden = v || ouvert; H.corps.hidden = !ouvert;
  H.pastille.textContent = E.D && E.risque ? `${E.risque.icone} ${E.risque.nom}` : P.actif ? `🏗️ ${TYPES[P.actif.type].nom}` : '🌊 Risques et projet';
  H.temps.hidden = !E.D || E.risque?.id === 'route' || (!v && ouvert);
  H.joue.textContent = E.lecture ? '⏸' : '▶'; H.joue.setAttribute('aria-label', E.lecture ? 'Mettre en pause' : 'Lire la simulation');
  const L = !ouvert && v && sim.legende(); H.legende.hidden = !L; if (L) H.legende.replaceChildren(...legende(L));
  if (!force && cle === ecran) return minis();
  const memeEcran = cle.split('|').slice(0, 5).join() === ecran.split('|').slice(0, 5).join(), haut = H.corps.scrollTop;
  ecran = cle;
  const X = (risque ? (!E.risque ? choixRisque : E.etat === 'repos' ? reglages : E.etat === 'calcul' ? calcul : resultat) : !P.actif ? choixProjet : P.etape === 'pose' ? pose : avis)();
  H.corps.replaceChildren(...X.flat(3).filter(Boolean));
  H.corps.scrollTop = memeEcran ? haut : 0;
}
function minis() {
  if (H.ou?.isConnected) H.ou.textContent = nomIci();
}
const nomIci = () => { const p = ici(); return communeEn(p.x, p.y)?.n || 'hors du département'; };
const titre = (icone, t, retour, mot = 'Changer') => $('header', { class: 'r-titre' }, $('h2', {}, $('i', { 'aria-hidden': 'true' }, icone), t), retour && bouton(mot, retour, 'r-lien'));

// ── risques ──
function choixRisque() {
  return [
    $('h2', {}, 'Que veux-tu simuler ici ?'), $('p', { class: 'r-ici' }, 'Lieu : ', (H.ou = $('b', {}, nomIci()))),
    $('div', { class: 'r-tuiles' }, RISQUES.map(r => bouton([$('i', { 'aria-hidden': 'true' }, r.icone), $('b', {}, r.nom), $('small', {}, r.court)], () => { depuisProjet = false; sim.choisis(r.id); }, 'r-tuile', { 'data-risque': r.id }))),
    $('p', { class: 'r-note' }, COURT),
  ];
}
function champ(r, c, V) {
  const aide = c.aide && $('small', { class: 'r-aide' }, c.aide);
  if (c.type === 'choix') return $('label', { class: 'r-champ' }, $('span', {}, c.nom), $('select', { on: { change: e => { V[c.id] = e.target.value; dessine(true); } } }, c.choix.map(([v, t]) => $('option', { value: v, selected: v === V[c.id] }, t))), aide);
  if (c.type === 'case') { const i = $('input', { type: 'checkbox', on: { change: e => { V[c.id] = e.target.checked; } } }); i.checked = V[c.id]; return $('label', { class: 'r-case' }, i, $('span', {}, c.nom)); }
  return curseur(c.nom, V[c.id], c, c.unite, v => { V[c.id] = v; }, aide);
}
function curseur(nom, v, { min, max, pas }, unite, f, aide) {
  const o = $('output', {}, `${nombre(v)} ${unite}`), i = $('input', { type: 'range', min, max, step: pas, 'aria-label': nom, on: { input: e => { f(+e.target.value); o.textContent = `${nombre(+e.target.value)} ${unite}`; } } });
  i.value = v;
  return $('label', { class: 'r-champ' }, $('span', {}, nom, o), i, aide);
}
const sources = r => $('details', { class: 'r-plus' }, $('summary', {}, 'Méthode, limites et sources'), $('p', {}, AVERTISSEMENT), $('ul', {}, r.methode.map(t => $('li', {}, t))), $('p', {}, $('b', {}, 'Contrôle. '), r.controle), $('ul', {}, r.sources.map(s => $('li', {}, $('a', { href: s.u, target: '_blank', rel: 'noopener' }, s.t)))));
function reglages() {
  const r = E.risque, V = E.valeurs[r.id], C = r.champs.filter(c => !c.si || c.si(V)), premiers = C.filter(c => c.id === r.principal || c.si || (r.id === 'incendie' && c.id === 'vent') || (r.id === 'route' && c.id === 'longueur')), autres = C.filter(c => !premiers.includes(c)), point = sim.veutPoint();
  return [
    titre(r.icone, r.titre, () => sim.choisis(null)),
    E.message && $('p', { class: 'r-alerte', role: 'alert' }, E.message),
    point ? $('p', { class: 'r-consigne' }, E.point ? 'Point placé. Touche ailleurs pour le changer.' : enVue() ? `Touche le sol : ${r.point ? r.point.toLowerCase() : 'l’épicentre est ici'}. Sinon, ce sera le centre de l’image.` : 'Ça part de l’endroit où tu es.') : $('p', { class: 'r-ici' }, 'Lieu : ', (H.ou = $('b', {}, nomIci()))),
    premiers.map(c => champ(r, c, V)),
    bouton(`Lancer : ${r.nom.toLowerCase()}`, () => { if (matchMedia('(max-width: 760px)').matches) H.corps.scrollTop = 0; sim.lance(); }, 'r-go', { style: { background: r.couleur } }),
    autres.length > 0 && $('details', { class: 'r-plus' }, $('summary', {}, 'Plus de réglages'), autres.map(c => champ(r, c, V))),
    sources(r),
  ];
}
function calcul() {
  H.part = $('i', {}); H.pc = $('b', {}, '');
  return [
    titre(E.risque.icone, `${E.risque.nom} : ${E.commune.n}`), $('p', { class: 'r-phrase' }, 'Calcul en cours ', H.pc),
    $('div', { class: 'r-barre' }, H.part), $('p', { class: 'r-note' }, sim.eauDe(E.risque.id) ? 'L’eau monte déjà dans l’image. Le bilan arrive à la fin.' : 'Quelques secondes à une minute.'),
    bouton('Arrêter', sim.arrete, 'r-second'),
  ];
}
const legende = L => [$('b', {}, L.titre), $('ul', {}, L.lignes.map(([t, c]) => $('li', {}, $('i', { style: { background: c } }), t))), L.note && $('small', {}, L.note)];
function vues() {
  const M = sim.modesPossibles(), une = [], suite = [];
  for (const [id, m] of M) ((PRINCIPALES[E.risque.id] || []).includes(id) ? une : suite).push(bouton(m.nom, () => sim.habille(id), 'r-puce', { 'aria-pressed': String(E.mode === id), 'data-mode': id }));
  const L = sim.legende(), voit = plusDeVues || suite.some(b => b.dataset.mode === E.mode);
  return [
    M.length > 1 && $('div', { class: 'r-puces', role: 'group', 'aria-label': 'Ce que montrent les couleurs' }, une, voit ? suite : suite.length > 0 && bouton('Autres vues…', () => { plusDeVues = true; dessine(true); }, 'r-puce r-autres')),
    L && $('div', { class: 'r-legende' }, legende(L)),
  ];
}
function resultat() {
  const r = E.risque, B = bilan(E), v = enVue();
  return [
    titre(r.icone, `${r.nom} : ${E.commune.n}`, () => sim.choisis(r.id), 'Refaire'),
    depuisProjet && P.actif && bouton('← Retour au projet', () => { onglet = 'projet'; dessine(true); }, 'r-second'),
    $('p', { class: 'r-phrase' }, B.phrase),
    $('dl', { class: 'r-chiffres' }, B.chiffres.map(([n, t]) => $('div', {}, $('dt', {}, t), $('dd', {}, n)))),
    vues(),
    $('div', { class: 'r-rang' }, bouton('Voir de près', sim.voirPres, 'r-second'), v && bouton('Prendre du recul', sim.voirTout, 'r-second'), E.routes?.traces?.length > 0 && bouton(coupures.estVisible() ? 'Cacher les routes coupées' : 'Montrer les routes coupées', () => { coupures.visible(!coupures.estVisible()); dessine(true); }, 'r-second')),
    $('details', { class: 'r-plus' }, $('summary', {}, 'Le bilan en détail'), $('ul', {}, B.detail.map(t => $('li', {}, t)))),
    sources(r),
    bouton('Fermer cette simulation', () => sim.choisis(null), 'r-lien'),
  ];
}

// ── projet ──
function choixProjet() {
  const d = projet.dernier();
  return [
    $('h2', {}, 'Quel projet veux-tu poser ?'), $('p', { class: 'r-ici' }, 'Lieu : ', (H.ou = $('b', {}, nomIci()))),
    P.message && $('p', { class: 'r-alerte', role: 'alert' }, P.message),
    $('div', { class: 'r-tuiles' }, Object.entries(TYPES).map(([id, t]) => bouton([$('i', { 'aria-hidden': 'true' }, t.icone), $('b', {}, t.nom)], () => { message = ''; projet.choisis(id); }, 'r-tuile', { 'data-projet': id }))),
    d && bouton(`Reprendre : ${TYPES[d.type].nom.toLowerCase()}, ${communeEn(d.x, d.y)?.n || 'dernier lieu'}`, () => projet.reprend(d), 'r-second'),
  ];
}
function pose() {
  const A = P.actif, T = TYPES[A.type], b = projet.dejaBati(), v = enVue(), tourne = s => () => projet.regle('cap', A.cap + (s * Math.PI) / 12);
  return [
    titre(T.icone, T.nom, projet.oublie),
    P.message && $('p', { class: 'r-alerte', role: 'alert' }, P.message),
    $('p', { class: 'r-consigne' }, !v ? 'Pour déplacer le projet, repasse en exploration.' : T.trace ? 'Touche le sol pour poser un bout de la route, puis l’autre.' : 'Touche le sol pour déplacer le projet.'),
    $('p', { class: 'r-ici' }, 'Commune : ', $('b', {}, P.commune?.n || 'hors du département'), ` · altitude ${Math.round(altitude(A.x, A.y))} m`),
    b > 0.15 && $('p', { class: 'r-alerte' }, 'Il y a déjà un bâtiment à cet endroit.'),
    T.taille && curseur(T.taille[0], A.taille, { min: T.taille[3], max: T.taille[4], pas: T.taille[5] }, T.taille[1], n => projet.regle('taille', n)),
    !T.trace && $('div', { class: 'r-rang' }, bouton('⟲ Tourner', tourne(1), 'r-second', { 'aria-label': 'Tourner le projet à gauche' }), bouton('Tourner ⟳', tourne(-1), 'r-second', { 'aria-label': 'Tourner le projet à droite' })),
    bouton('Voir les risques ici', projet.analyse, 'r-go'),
  ];
}
const ATTEND = { route: 'Je regarde les routes et les secours…', incendie: 'Je fais partir un feu dans le sens du vent…', crue: 'Je fais monter une grande crue…' };
function voir(l) {
  const R = P.R, A = P.actif, id = l.voir;
  depuisProjet = true; onglet = 'risques'; sim.choisis(id);
  if (id === 'incendie') { E.point = R.feu.depart; Object.assign(E.valeurs.incendie, { vent: 40, vient: String(R.feu.vient), duree: 4, secheresse: 'sec' }); }
  if (id === 'route') E.point = [A.x, A.y];
  if (id === 'seisme') E.valeurs.seisme.cas = '1428';
  if (id === 'crue') E.valeurs.crue.cas = 'moyen';
  if (id === 'submersion') E.valeurs.submersion.cas = l.niveau === 1 ? '2.8' : '2';
  sim.lance({ sansVol: true, lieu: { x: A.x, y: A.y } });
}
function avis() {
  const T = TYPES[P.actif.type], L = verdict(P), S = L.length && synthese(P, L, T);
  return [
    titre(T.icone, `${T.nom} : ${P.commune?.n || ''}`, projet.modifie, 'Déplacer'),
    S && P.etape === 'fini' && $('p', { class: 'r-phrase r-n' + S.niveau }, S.texte),
    P.attend && [$('p', { class: 'r-consigne', role: 'status' }, ATTEND[P.attend] || 'Calcul en cours…'), $('div', { class: 'r-barre' }, (H.part = $('i', {})))],
    $('ul', { class: 'r-verdict' }, L.map(l => $('li', { 'data-v': l.id }, $('i', { 'aria-hidden': 'true' }, l.icone), $('div', {}, $('b', {}, l.nom), $('span', { class: 'r-niveau r-n' + (l.niveau ?? 'x') }, l.niveau === null ? 'en cours' : NIVEAUX[l.niveau]), $('p', {}, l.texte), l.voir && P.etape === 'fini' && bouton(l.voir === 'route' ? 'Et si la route est coupée ?' : 'Voir ici en 3D', () => voir(l), 'r-lien'))))),
    P.etape === 'fini' && [
      S.conseils.map(t => $('p', { class: 'r-consigne' }, t)),
      $('p', { class: 'r-note' }, '« Rien repéré » ne veut pas dire « sans risque ». Ça ne remplace ni le plan de prévention des risques, ni l’avis de la mairie.'),
      $('div', { class: 'r-rang' }, bouton('Voir le projet', () => vaVoir(P.actif, { d: Math.max(110, projet.cotes().l * 1.9), e: 26 }), 'r-second'), bouton(message || 'Copier le lien', copie, 'r-second'), bouton('Autre projet', projet.oublie, 'r-second')),
    ],
  ];
}
async function copie() { try { await navigator.clipboard.writeText(projet.lien()); message = 'Lien copié'; } catch { message = 'Copie refusée'; } dessine(true); setTimeout(() => { message = ''; dessine(true); }, 2500); }

/** Au volant et en vol, la pastille se range sous ce que le jeu affiche au milieu du haut de l'écran. */
function sousLeJeu() {
  let bas = 0; const m = innerWidth / 2, d = Math.min(210, innerWidth * 0.42);
  for (const e of document.querySelectorAll('#boutons .bouton, #mini, #plaque, #cadran, #limite, #altitude, #pilote')) { const b = e.getBoundingClientRect(); if (b.width && b.top < innerHeight * 0.45 && b.left < m + d && b.right > m - d) bas = Math.max(bas, b.bottom); }
  H.racine.style.setProperty('--sous', Math.round(bas + 10) + 'px');
}

/** Panneau ouvert, le lieu regardé se place au milieu de ce qui reste visible : à droite du panneau, ou au-dessus sur téléphone. */
let cadrage = '';
function cadre(v) {
  const tel = innerWidth <= 760, x = v && ouvert && !tel ? -Math.round(H.panneau.offsetWidth / 2) : 0, y = v && ouvert && tel ? Math.round(innerHeight * 0.26) : 0, c = [x, y, innerWidth, innerHeight].join();
  if (c === cadrage) return;
  cadrage = c;
  if (x || y) J.camera.setViewOffset(innerWidth, innerHeight, x, y, innerWidth, innerHeight); else J.camera.clearViewOffset();
}

export function maj(jeu, t) {
  const v = enVue();
  if (v !== vue) { if (vue !== null || !v) ouvert = v; vue = v; dessine(true); } // au volant et en vol, on laisse la place à la conduite
  cadre(v);
  const lieu = onglet === 'projet' || E.chantier ? null : E.point;
  H.point.hidden = !lieu || !v;
  if (lieu && v) {
    const q = J.monde.versScene(lieu[0], lieu[1], Math.max(0, altitude(lieu[0], lieu[1])) + 3).project(J.camera), oui = q.z < 1 && Math.abs(q.x) < 1 && Math.abs(q.y) < 1;
    H.point.hidden = !oui;
    if (oui) { const m = { incendie: 'Départ du feu', seisme: 'Épicentre', route: 'Route visée' }[E.risque?.id] || ''; if (H.point.textContent !== m) H.point.textContent = m; H.point.style.transform = `translate(${(((q.x + 1) / 2) * innerWidth).toFixed(0)}px, ${(((1 - q.y) / 2) * innerHeight).toFixed(0)}px) translate(-50%, -100%)`; }
  }
  if (t < prochain) return;
  prochain = t + 150;
  minis(); if (!v) sousLeJeu();
  const part = onglet === 'projet' ? P.part : E.part;
  if (H.part?.isConnected) H.part.style.width = Math.round(Math.max(0.04, part) * 100) + '%';
  if (H.pc?.isConnected) H.pc.textContent = E.part > 0 ? Math.round(E.part * 100) + ' %' : '';
  if (!H.temps.hidden) {
    H.heure.textContent = E.niveaux ? `Mer à + ${dec(E.niveaux[0] + ((E.niveaux[1] - E.niveaux[0]) * E.t) / E.duree, 2)} m` : sim.heures(E.t);
    if (document.activeElement !== H.curseur || E.lecture) H.curseur.value = E.duree ? (E.t / E.duree) * 1000 : 0;
  }
}
