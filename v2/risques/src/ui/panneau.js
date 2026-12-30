// La coquille de l'outil : un bandeau, cinq étapes, un pied de panneau. Chaque étape vit dans son fichier (ui/lieu.js, danger.js, secours.js, population.js, bilan.js) ; ce fichier ne sait rien de ce qu'elles contiennent.
//
// Une étape exporte `etape` :
//   id, nom          l'identifiant et le mot de l'onglet
//   cle()            un texte qui change quand il faut redessiner l'étape (un curseur qu'on tire ne doit pas disparaître sous le doigt)
//   contenu()        la liste des éléments à afficher ; `redessine` et `va` ci-dessous sont à importer d'ici
//   vise?()          vrai quand l'étape attend un point sur la carte : le curseur devient une croix
//   touche?(p)       un point { x, y } (Lambert 93) vient d'être touché, étape affichée et `vise()` vrai
//   maj?(t)          toutes les 150 ms, étape affichée : pour ce qui bouge sans tout redessiner
//   faite?()         vrai quand l'étape est réglée : une coche dans l'onglet
import { memoire } from '../../../jeu/src/interface/dom.js';
import { B } from '../bus.js';
import { L } from '../lieu.js';
import * as sim from '../simulation.js';
import * as carte from '../vue/carte.js';
import { COURT } from './scenarios.js';
import { $, bouton, alerte, legende } from './commun.js';
import * as temps from './frise.js';
import { S } from '../scenario.js';
import { ecran as deroule } from './deroule.js';
import { place } from './place.js';
import { etape as lieu } from './lieu.js';
import { etape as danger } from './danger.js';
import { etape as secours } from './secours.js';
import { etape as population } from './population.js';
import { etape as bilan } from './bilan.js';
import * as point from './point.js';
import { ecran as projet } from './projet.js';

const { E } = sim, ETAPES = [lieu, danger, secours, population, bilan], TOUS = [...ETAPES, projet, deroule], tel = matchMedia('(max-width: 760px)');
let J = null, H = {}, courante = lieu, ouvert = true, cleVue = '', prochain = 0, cadrage = '', etatVu = 'repos';

/** Va à une étape, ou à un écran à part (« projet », « deroule »). */
export function va(id) { const e = TOUS.find(q => q.id === id); if (!e) return; courante = e; ouvert = true; B.emet('etape', id); dessine(true); H.corps.scrollTop = 0; }
export const ici = () => courante.id;
export const redessine = () => dessine(true);
export const monde = () => !!J;

export function construit() {
  H.onglets = ETAPES.map((e, i) => bouton([$('span', { class: 'r-no', 'aria-hidden': 'true' }, String(i + 1)), $('span', {}, e.nom)], () => va(e.id), 'r-etape', { 'data-etape': e.id }));
  H.plie = bouton('', () => { ouvert = !ouvert; dessine(true); }, 'r-plie');
  H.autre = bouton('Planifier un projet', () => va(courante === projet ? 'lieu' : 'projet'), 'r-lien r-autre');
  H.corps = $('div', { class: 'r-corps', tabindex: '-1' });
  H.pied = $('footer', { class: 'r-pied' });
  H.panneau = $('aside', { class: 'r-panneau', 'aria-label': 'Réglages du scénario' },
    $('div', { class: 'r-tete' }, $('a', { class: 'r-marque', href: './', 'aria-label': 'Risques 66, retour à l’accueil' }, 'Risques 66'), H.autre, H.plie),
    $('nav', { class: 'r-etapes', 'aria-label': 'Étapes du scénario' }, H.onglets), H.corps, H.pied);
  H.legende = $('div', { class: 'r-legende', role: 'group', 'aria-label': 'Légende', hidden: true });
  H.racine = $('div', { id: 'r66' }, $('p', { class: 'r-bandeau', role: 'note' }, $('b', {}, 'SIMULATION.'), COURT.replace('Simulation.', '')), ...carte.construit(), H.legende, temps.construit(), H.panneau);
  document.getElementById('r-attente')?.remove();
  document.body.append(H.racine);
  document.body.classList.add('r66');
  for (const n of ['simulation', 'scenario', 'projet', 'lieu', 'carte', 'monde']) B.ecoute(n, () => dessine());
  // le calcul fini, on lit le bilan ; sinon on reste où l'on est
  B.ecoute('simulation', () => { if (E.etat === etatVu) return; const avant = etatVu; etatVu = E.etat; if (E.etat === 'fini' && avant === 'calcul' && courante !== projet) va('bilan'); else if (E.etat === 'repos' && courante === bilan) va('danger'); });
  // touches de l'outil : elles ne doivent pas déplacer la carte
  for (const n of ['keydown', 'keyup']) H.panneau.addEventListener(n, e => { if (/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) e.stopPropagation(); });
  dessine(true);
}
/** Le monde 3D est prêt. */
export function branche(jeu) { J = jeu; J.bus.ecoute('toucher', p => { if (carte.touche(p)) return; if (courante.vise?.()) courante.touche?.(p); else if (courante !== projet && point.touche(p)) va('bilan'); }); dessine(true); }

// ── pied : avancer dans les étapes, lancer, arrêter ──
function pied() {
  if (courante === projet) return [];
  const i = ETAPES.indexOf(courante), manque = sim.manque(), calcul = E.etat === 'calcul' || E.branche;
  // un calcul interrompu se dit partout, avec de quoi le reprendre
  if (E.arret) return [alerte(E.arret.texte), bouton('Reprendre le calcul', sim.relance, 'r-second r-fort', { 'data-cle': 'reprendre' }), E.arret.qui === 'B' && bouton('Renoncer aux changements', sim.revientA, 'r-second')];
  if (calcul) { H.part = $('i', {}); H.pc = $('b', {}, ''); return [$('div', { class: 'r-avance', role: 'status' }, $('span', {}, E.branche ? 'Calcul du scénario B ' : 'Calcul en cours ', H.pc), $('div', { class: 'r-barre' }, H.part)), bouton('Arrêter', sim.interromps, 'r-second', { 'data-cle': 'arreter' })]; }
  if (courante === deroule) return [];
  const suivant = i < ETAPES.length - 1 && bouton('Suivant', () => va(ETAPES[i + 1].id), i ? 'r-second' : 'r-second r-fort', { disabled: !L.commune });
  if (!i) return [suivant];
  if (courante === bilan && E.etat !== 'fini') return [];
  return [
    E.risque && manque && $('p', { class: 'r-manque', id: 'r-manque' }, manque),
    E.risque && courante !== bilan && bouton(E.etat === 'fini' ? 'Relancer' : 'Lancer la simulation', () => sim.lance(), 'r-go', { disabled: !!manque, 'aria-describedby': manque ? 'r-manque' : undefined }),
    E.risque && courante !== bilan && E.etat !== 'fini' && sim.estPret() && $('p', { class: 'r-note', 'data-cle': 'pret' }, 'Scénario déjà calculé : il s’affiche tout de suite.'),
    E.risque && courante !== bilan && E.risque.id !== 'route' && !manque && sim.aChange() && bouton('Comparer avec le scénario A', sim.branche, 'r-second', { 'data-cle': 'comparer' }), suivant,
  ];
}

function dessine(force) {
  if (!H.racine) return;
  const c = document.body.classList, cle = [courante.id, ouvert, !!J, L.pret, L.commune?.i, courante.cle(), E.risque?.id, E.etat, sim.manque(), E.arret?.texte, !!E.branche, sim.aChange(), sim.estPret()].join('|');
  c.toggle('r66-ouvert', ouvert); c.toggle('r66-vise', !!J && (carte.vise() || !!courante.vise?.())); c.toggle('r66-temps', !!E.D && E.risque?.id !== 'route');
  H.onglets.forEach((b, i) => { b.setAttribute('aria-current', courante === ETAPES[i] ? 'step' : 'false'); b.classList.toggle('r-faite', !!ETAPES[i].faite?.()); b.disabled = i > 0 && !L.commune; });
  H.autre.textContent = courante === projet ? 'Quitter le projet' : 'Planifier un projet'; H.autre.disabled = !J;
  H.plie.textContent = ouvert ? 'Réduire' : 'Ouvrir'; H.plie.setAttribute('aria-expanded', String(ouvert));
  H.corps.hidden = H.pied.hidden = !ouvert;
  temps.dessine(); cadre();
  const G = [...(sim.legende() ? [sim.legende()] : []), ...carte.legendes()];
  H.legende.hidden = !G.length; H.legende.replaceChildren(...G.map(l => $('section', {}, legende(l))));
  if (!force && cle === cleVue) return;
  const haut = H.corps.scrollTop, page = courante.id + E.risque?.id + (E.etat === 'fini') + (L.commune?.i), memeEtape = H.page === page, F = document.activeElement, tenu = H.panneau.contains(F) && F.getAttribute('data-cle'), ouverts = memeEtape ? [...H.corps.querySelectorAll('details[open] > summary')].map(e => e.textContent) : [];
  cleVue = cle; H.page = page;
  H.corps.replaceChildren(...courante.contenu().flat(4).filter(Boolean));
  for (const e of H.corps.querySelectorAll('details > summary')) if (ouverts.includes(e.textContent)) e.parentNode.open = true; // une recherche en cours ne referme pas ce qu'on a déplié
  H.pied.replaceChildren(...pied().filter(Boolean)); H.pied.hidden = !ouvert || !H.pied.childElementCount;
  H.corps.scrollTop = memeEtape ? haut : 0;
  if (tenu) H.panneau.querySelector(`[data-cle="${CSS.escape(tenu)}"]`)?.focus({ preventScroll: true }); // au clavier, l'élément actif reste le même
}

/** La place que la carte garde à l'écran (voir place.js). Le lieu regardé se place au milieu. */
function libre() {
  const b = H.panneau.getBoundingClientRect(), haut = H.racine.firstChild.getBoundingClientRect().bottom;
  return tel.matches ? { g: 0, h: haut, l: innerWidth, b: Math.min(b.top, temps.haut()) } : { g: ouvert ? b.right : 0, h: haut, l: innerWidth - (ouvert ? b.right : 0), b: Math.min(innerHeight, temps.haut()) };
}
place.libre = libre;
function cadre() {
  const q = libre(), x = Math.round(innerWidth / 2 - (q.g + q.l / 2)), y = Math.round(innerHeight / 2 - (q.h + q.b) / 2), c = [x, y, innerWidth, innerHeight].join();
  document.documentElement.style.setProperty('--libre-bas', Math.round(innerHeight - q.b) + 'px');
  document.documentElement.style.setProperty('--panneau-haut', Math.round(innerHeight - H.panneau.getBoundingClientRect().top) + 'px');
  document.documentElement.style.setProperty('--libre-gauche', Math.round(q.g) + 'px');
  document.documentElement.style.setProperty('--titre-gauche', (tel.matches ? 0 : Math.round(H.panneau.getBoundingClientRect().right)) + 'px'); // réduit, le panneau garde sa tête en haut à gauche
  if (!J || c === cadrage) return;
  cadrage = c;
  for (const q of [J.camera, J.cameraLoin]) if (x || y) q.setViewOffset(innerWidth, innerHeight, x, y, innerWidth, innerHeight); else q.clearViewOffset(); // le lointain a sa propre caméra : sans elle, il glisse sous la carte
}

/** Appelé à chaque image une fois le monde prêt, et par une minuterie avant. */
export function maj(t) {
  cadre();
  if (t < prochain) return;
  prochain = t + 150;
  courante.maj?.(t); temps.maj();
  if (H.part?.isConnected) { H.part.style.width = Math.round(Math.max(0.04, E.part) * 100) + '%'; H.pc.textContent = E.part > 0 ? Math.round(E.part * 100) + ' %' : ''; }
}
export const garde = { lis: () => memoire.lis('risques66-commune'), ecris: i => memoire.ecris('risques66-commune', i) };
