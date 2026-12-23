// Domaine Interface enfant : la voix. Synthèse du navigateur, en français, douce et débrayable.
// Règles : jamais deux phrases en même temps, jamais plus d'une phrase en attente, des silences entre les phrases.
//   J.voix.dit(texte, { priorite: 0..3, cle, silence }) → vrai si la phrase est dite ou mise en attente
//   priorite 0 : petit fait curieux ; 1 : information ; 2 : consigne ; 3 : réponse à un geste (coupe ce qui se dit)
import { charge as chargeOptions } from './options.js';

const SILENCE = [9000, 3500, 600, 0]; // silence minimal avant de parler, selon la priorité (ms)
const PERIME = 7000; // une phrase en attente trop vieille ne sert plus à rien
const PREFEREES = [/am[ée]lie/i, /audrey/i, /denise/i, /google fran/i, /marie/i, /thomas/i, /henri/i];

let J,
  moteur = null,
  voix = null,
  enCours = null,
  attente = null,
  fin = -1e9,
  garde = 0;
const dites = new Map(); // dernière fois où une phrase à clé a été dite

function choisitVoix() {
  const fr = moteur.getVoices().filter(v => /^fr/i.test(v.lang));
  const note = v => {
    const i = PREFEREES.findIndex(r => r.test(v.name));
    return (i < 0 ? 20 : i) + (/fr[-_]FR/i.test(v.lang) ? 0 : 10) + (v.localService ? 0 : 1);
  };
  voix = fr.sort((a, b) => note(a) - note(b))[0] || null;
}

function termine() {
  enCours = null;
  fin = performance.now();
  clearTimeout(garde);
  if (attente) {
    const q = attente;
    attente = null;
    if (fin - q.t < PERIME) setTimeout(() => !enCours && parle(q), 350);
  }
}

function parle(q) {
  if (!moteur || J.options.voix === false) return false;
  const u = new SpeechSynthesisUtterance(q.texte);
  u.lang = 'fr-FR';
  if (voix) u.voice = voix;
  u.rate = 0.96;
  u.pitch = 1.08;
  u.volume = 0.9;
  u.onend = u.onerror = () => enCours === q && termine();
  enCours = q;
  if (q.cle) dites.set(q.cle, performance.now());
  moteur.speak(u);
  clearTimeout(garde);
  garde = setTimeout(() => enCours === q && termine(), 3000 + q.texte.length * 110); // certains navigateurs oublient « end »
  return true;
}

export function dit(texte, { priorite = 1, cle, silence = 0 } = {}) {
  if (!texte || !moteur || J.options.voix === false) return false;
  const t = performance.now(),
    q = { texte: String(texte), priorite, cle, t };
  if (cle && silence && t - (dites.get(cle) ?? -1e9) < silence) return false;
  if (enCours) {
    if (priorite === 3 || priorite > enCours.priorite + 1) {
      attente = null;
      enCours = null;
      moteur.cancel();
      return parle(q);
    }
    if (priorite > 0 && (!attente || priorite >= attente.priorite)) {
      attente = q;
      return true;
    }
    return false;
  }
  if (t - fin < SILENCE[priorite]) return false;
  return parle(q);
}

/** À appeler dans un geste du joueur : les tablettes n'autorisent la voix qu'après un toucher. */
export function reveille() {
  if (!moteur) return;
  const u = new SpeechSynthesisUtterance(' ');
  u.volume = 0;
  moteur.speak(u);
}
export function tais() {
  attente = null;
  enCours = null;
  if (moteur) moteur.cancel();
}

export function init(jeu) {
  J = jeu;
  chargeOptions(J); // premier module de l'interface à démarrer : il lit les réglages pour tous
  J.voix = { dit, tais, reveille, parle: () => !!enCours, dispo: false };
  if (!('speechSynthesis' in window)) return;
  moteur = window.speechSynthesis;
  J.voix.dispo = true;
  choisitVoix();
  moteur.addEventListener?.('voiceschanged', choisitVoix);
  J.bus.ecoute('option', ({ cle, valeur }) => {
    if (cle === 'voix' && !valeur) tais();
  });
  document.addEventListener('visibilitychange', () => document.hidden && tais());
  phrases();
}

// ── ce que la voix dit d'elle-même ──
const nomDe = d => (!d ? '' : typeof d === 'string' ? d : d.nom || '');
const ALLURE_DITE = { tortue: 'Tortue. On ralentit, on regarde le paysage.', lievre: 'Lièvre ! On va vite.', fusee: 'Fusée ! Accroche-toi !' };
let dernierMode = '',
  derniereAllure = '',
  rendu = 0;
function phrases() {
  J.bus.ecoute('auto', ({ actif, destination, raison } = {}) => {
    if (!J.ui?.enJeu || raison === 'ralentit') return;
    clearTimeout(rendu);
    if (!actif) {
      // l'arrêt précède de peu l'arrivée : on attend un instant pour savoir si le trajet est fini ou si le joueur reprend le volant
      if (dernierMode && raison !== 'vehicule' && raison !== 'teleport')
        rendu = setTimeout(() => dit('À toi de conduire !', { priorite: 2, cle: 'main', silence: 8000 }), 400);
      dernierMode = '';
      return;
    }
    const allure = J.auto.allure,
      mode = 'vers ' + nomDe(destination),
      enRoute = mode === dernierMode;
    if (enRoute && allure === derniereAllure) return;
    dernierMode = mode;
    derniereAllure = allure;
    const ou = nomDe(destination) ? `En route ! Prochain arrêt : ${nomDe(destination)}.` : 'On part se promener.';
    dit(enRoute ? ALLURE_DITE[allure] : ou, { priorite: 2 });
  });
  J.bus.ecoute('arrivee', ({ survol } = {}) => {
    clearTimeout(rendu); // la phrase d'arrivée est dite avec l'annonce (hud.js)
    if (!survol) dernierMode = '';
  });
}
