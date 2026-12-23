// Le bouton « Route » : un gros rond toujours à la même place dès qu'on conduit soi-même une voiture. Un toucher, et la voiture est reposée sur la route.
// Le joueur roule où il veut (consigne d'alex du 23/12/2026) : le bouton ne s'anime que si la voiture est bloquée, jamais parce qu'elle est dans l'herbe.
// Sa place est dans jeu.css (#b-route) : au-dessus des boutons pour tourner, ou en bas à gauche sur ordinateur.
import { el, classe } from './dom.js';
import { dessin } from './dessins.js';
import { ouverte } from './fenetres.js';

const BLOQUE = 1.5, // secondes à pousser l'accélérateur sans avancer
  VA_ET_VIENT = 4, // secondes à buter, reculer et rebuter contre un mur sans sortir d'un rond de 6 m
  OUBLI = 5; // accélérateur lâché, voiture toujours arrêtée : au bout de ce temps, le bouton se calme
let J,
  B = null,
  pousse = 0,
  lache = 0,
  bute = 0,
  coin = { x: 0, y: 0 }, // là où elle a touché le mur
  dernier = -1e9;

function revient() {
  const t = performance.now();
  if (t - dernier < 450) return; // double toucher d'un enfant
  dernier = t;
  pousse = lache = bute = 0;
  classe(B, 'bloque', false);
  navigator.vibrate?.(8);
  J.remetSurRoute?.();
}

export function creeBoutonRoute(jeu) {
  J = jeu;
  B = el(
    'button',
    { id: 'b-route', class: 'bouton', hidden: true, 'aria-label': 'Revenir sur la route' },
    el('span', { class: 'disque', html: dessin('retourroute') }),
    el('span', { class: 'mot' }, 'Route'),
  );
  // Dès que le doigt se pose : quand l'autre pouce tient déjà « Avance », le navigateur n'envoie jamais de « click » pour un second doigt.
  B.addEventListener('pointerdown', e => {
    if (e.pointerType !== 'mouse' || !e.button) revient();
  });
  B.addEventListener('mousedown', e => e.preventDefault()); // le clavier reste à la conduite
  B.addEventListener('click', e => {
    if (e.detail) return; // déjà fait au pointerdown ; ici, la touche Entrée
    revient();
    if (!ouverte()) document.getElementById('gl').focus({ preventScroll: true });
  });
  return B;
}

/** Appelé à chaque image : montre ou cache le bouton, et dit s'il doit s'animer. */
export function majBoutonRoute(dt) {
  const S = J.joueur,
    conduit = S.mode === 'voiture' && !J.auto.actif && !!J.remetSurRoute;
  if (B.hidden === conduit) B.hidden = !conduit;
  if (!conduit || J.fige || J.charge) {
    pousse = lache = bute = 0;
    classe(B, 'bloque', false);
    return;
  }
  const v = Math.abs(S.v),
    gaz = J.entrees.gaz > 0.5;
  pousse = gaz && v < 0.4 ? pousse + dt : v > 1.5 ? 0 : pousse;
  // l'aide recule toute seule quand la voiture touche un mur : si elle y revient toujours, elle est bloquée quand même
  if (!bute && gaz && S.contact > 0.2) {
    bute = dt;
    coin = { x: S.x, y: S.y };
  } else if (bute) bute = Math.hypot(S.x - coin.x, S.y - coin.y) > 6 ? 0 : bute + (gaz ? dt : 0);
  lache = gaz ? 0 : lache + dt;
  if (lache > OUBLI) pousse = bute = 0;
  classe(B, 'bloque', !!S.coince || !!S.propose || pousse >= BLOQUE || bute >= VA_ET_VIENT);
}
