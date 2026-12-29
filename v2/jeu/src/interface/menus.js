// Domaine Interface enfant : chef d'orchestre des écrans. Accueil, départs directs par l'adresse, pause automatique.
// Adresse : ?x=&y=&cap= (lieu) ; &mode=avion ; &auto=1 (Tortue) ; &rapide=1 (Lièvre) ; &allure=tortue|lievre|fusee (en voiture, ou en avion avec &mode=avion) ;
// &q=0..3 (qualité) ; &essai=1 (aucun appel réseau, pas d'accueil sauf &accueil=1).
import * as accueil from './accueil.js';
import { commence } from './hud.js';
import { charge } from './donnees.js';
import { ouvreDestinations, fiche } from './destinations.js';
import { ouvrePause, ouvreReglages, ouvreAide } from './reglages.js';
import { ouvreTresors } from './collection.js';
import { ouverte } from './fenetres.js';
import * as missions from './missions.js';
import { ALLURES } from '../conduite/allures.js';

let J;
/** Départ demandé par l'adresse, ou null pour montrer l'accueil. */
function departDirect(p) {
  const vol = p.get('mode') === 'avion',
    allure = p.get('allure');
  if (ALLURES.includes(allure)) return [vol ? 'vol' : { tortue: 'auto', lievre: 'vite', fusee: 'fusee' }[allure], allure];
  if (p.has('rapide') && p.get('rapide') !== '0') return ['vite'];
  if (p.has('auto') && p.get('auto') !== '0') return ['auto'];
  if (vol) return ['vol'];
  return p.has('essai') && !p.has('accueil') ? ['conduis'] : null;
}
function demarre() {
  // venu de l'écran d'entrée : le mode est déjà choisi
  if (J.choix) {
    document.getElementById('chargement')?.remove();
    if (J.choix.mode === 'exploration') J.explore.entre(J.choix.cx ?? J.choix.x, J.choix.cy ?? J.choix.y, { marque: true });
    else accueil.pars(J.choix.mode === 'avion' ? 'vol' : 'conduis');
    return;
  }
  accueil.montre(J);
  const d = departDirect(J.prm);
  if (d) accueil.pars(...d);
  document.getElementById('chargement')?.remove();
}

/**
 * Bouton « retour » de la tablette (ou glissement depuis le bord) : il ferme la fenêtre ouverte, sinon il met en pause ; il ne quitte pas le jeu par erreur.
 * Deux retours de suite sans rien toucher : on quitte. Le cran d'historique se pose dans un geste, sinon le navigateur l'ignore.
 */
function gardeRetour() {
  addEventListener('click', () => { if (J.ui.enJeu && !history.state?.jeu) history.pushState({ jeu: 1 }, ''); }); // prettier-ignore
  addEventListener('popstate', () => {
    if (!J.ui.enJeu || history.state?.jeu || document.getElementById('rideau')) return;
    const dessus = [...document.querySelectorAll('.voile')].at(-1);
    dessus ? dessus.querySelector('.croix')?.click() : ouvrePause(J);
  });
}

export async function init(jeu) {
  J = jeu;
  await charge(J);
  accueil.prepare(J);
  Object.assign(J.ui, {
    commenceSiBesoin: () => {
      if (!J.ui.enJeu) commence();
    },
    ouvreDestinations: t => ouvreDestinations(J, t),
    ouvrePause: () => ouvrePause(J),
    ouvreReglages: () => ouvreReglages(J),
    ouvreAide: () => ouvreAide(J),
    ouvreTresors: () => ouvreTresors(J),
    fiche: d => fiche(J, d),
  });
  missions.init(J);
  J.bus.ecoute('pret', demarre);
  // onglet quitté : le jeu attend au lieu de rouler tout seul
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && J.ui.enJeu && !ouverte() && !J.prm.has('essai')) ouvrePause(J);
  });
  gardeRetour();
  // pas de zoom par erreur (deux doigts, double toucher), pas de menu au toucher long
  for (const n of ['gesturestart', 'dblclick', 'contextmenu']) document.addEventListener(n, e => e.preventDefault(), { passive: false });
}
export function maj(jeu, dt, t) {
  accueil.maj(jeu, t);
  missions.maj(jeu, dt, t);
}
