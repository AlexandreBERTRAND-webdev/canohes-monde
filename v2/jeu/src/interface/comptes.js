// Domaine Interface enfant : comptes, stats, trajets et mesure d'audience. Même API et mêmes textes que la première version (monde.html).
// Le jeu est gratuit ; un compte est demandé après 5 minutes de jeu réel. Avec &essai=1 : aucun appel réseau.
import { el } from './dom.js';
import { ouvre, fermeTout, ouverte } from './fenetres.js';
import { dessin } from './dessins.js';
import { D } from './donnees.js';

const API = 'https://bertrand.al/jeu-api',
  LIBRE = 300; // 5 minutes de jeu sans compte
const UMAMI = { src: 'https://flux.customs-toolbox.com/script.js', id: '629d4c48-e3dc-4308-9f97-c43316c2f989' };
// clés brutes de la première version : les joueurs déjà inscrits restent connectés
const LS = {
  get: k => {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set: (k, v) => {
    try {
      v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v);
    } catch {
      /* mémoire refusée */
    }
  },
};

let J,
  ESSAI = false,
  jeton = null,
  pseudo = null,
  tempsLibre = 0,
  emailCompte = '',
  gardeTemps = 0;

// ── API et mesure d'audience ──
async function api(chemin, corps) {
  if (ESSAI) throw new Error('mode essai, aucun appel réseau');
  const r = await fetch(API + chemin, {
    method: corps ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json', ...(jeton ? { Authorization: 'Bearer ' + jeton } : {}) },
    body: corps ? JSON.stringify(corps) : undefined,
  });
  const j = await r.json().catch(() => ({}));
  if (r.status === 401 && jeton) deconnecte();
  if (!r.ok) throw new Error(j.erreur || 'Erreur ' + r.status);
  return j;
}
function deconnecte() {
  jeton = null;
  LS.set('jeton', null);
}
export const stat = (nom, d) => {
  if (ESSAI) return;
  try {
    window.umami?.track(nom, d);
  } catch {
    /* mesure absente : le jeu continue */
  }
};
function mesureAudience() {
  const s = document.createElement('script');
  s.defer = true;
  s.src = UMAMI.src;
  s.dataset.websiteId = UMAMI.id;
  s.onload = () => stat('partie', { bloc: blocIci() });
  document.head.append(s);
}
const blocIci = () => J.monde.cle(J.joueur.x, J.joueur.y);

// ── créer un compte ou se connecter ──
const TEXTE_INFO = [
  'Ton e-mail sert uniquement à te connecter et aux messages liés au jeu : pas de publicité, pas de spam, rien n’est revendu. ',
  'Ton pseudo et tes trajets sont visibles des autres joueurs. ',
  'Tu peux supprimer ton compte à tout moment depuis « Mes stats ». ',
  'Projet personnel non commercial créé par Alexandre Bertrand, sans lien avec le jumeau numérique national de l’État (JUNN). ',
  'Une question : ',
  el('a', { href: 'mailto:alexandre@bertrand.al' }, 'alexandre@bertrand.al'),
];
function ouvreCompte(oblige) {
  if (ouverte('compte')) return;
  if (oblige) fermeTout(J);
  const msg = el('p', { class: 'message', role: 'status', 'aria-live': 'polite' });
  const cPseudo = el('input', { maxlength: 20, autocomplete: 'nickname', placeholder: 'Visible des autres joueurs' }),
    cEmail = el('input', { type: 'email', maxlength: 254, autocomplete: 'email', required: true }),
    cCode = el('input', { inputmode: 'numeric', maxlength: 6, autocomplete: 'one-time-code', required: true });
  const envoye = el('p', {}),
    plusTard = !oblige && el('button', { class: 'simple', on: { click: () => f.ferme() } }, 'Plus tard');
  const etapeCode = visible => {
    fCode.hidden = visible;
    fConnexion.hidden = !visible;
    msg.textContent = '';
    (visible ? cCode : cEmail).focus();
  };
  const fCode = el(
    'form',
    {
      on: {
        submit: async e => {
          e.preventDefault();
          msg.textContent = 'Envoi du code…';
          emailCompte = cEmail.value.trim();
          try {
            await api('/code', { email: emailCompte, pseudo: cPseudo.value.trim() });
            envoye.textContent = 'Code envoyé à ' + emailCompte + '. Regarde aussi dans les indésirables.';
            etapeCode(true);
          } catch (err) {
            msg.textContent = err.message;
          }
        },
      },
    },
    el('label', {}, 'Pseudo', cPseudo),
    el('label', {}, 'E-mail', cEmail),
    el('div', { class: 'rangee' }, el('button', { type: 'submit', class: 'simple plein-or' }, 'Recevoir mon code'), plusTard),
  );
  const fConnexion = el(
    'form',
    {
      hidden: true,
      on: {
        submit: async e => {
          e.preventDefault();
          msg.textContent = 'Vérification…';
          try {
            const j = await api('/connexion', { email: emailCompte, code: cCode.value });
            jeton = j.jeton;
            pseudo = j.pseudo;
            LS.set('jeton', jeton);
            LS.set('pseudo', pseudo);
            fermeTout(J);
            J.ui.annonce('Bienvenue ' + pseudo + ' !', { icone: 'joueurs' });
          } catch (err) {
            msg.textContent = err.message;
          }
        },
      },
    },
    envoye,
    el('label', {}, 'Code reçu par e-mail', cCode),
    el(
      'div',
      { class: 'rangee' },
      el('button', { type: 'submit', class: 'simple plein-or' }, 'Valider'),
      el('button', { class: 'simple', on: { click: () => etapeCode(false) } }, 'Changer d’adresse'),
    ),
  );
  const intro = oblige
    ? 'Tu as roulé 5 minutes. Le jeu reste gratuit : crée ton compte en une minute pour continuer, et tu verras tes stats, celles des autres joueurs et leurs routes.'
    : 'Le jeu est gratuit. Avec un compte, tu vois tes stats, celles des autres joueurs et leurs routes.';
  const f = ouvre(J, {
    id: 'compte',
    titre: 'Crée ton compte',
    icone: 'joueurs',
    fermable: !oblige,
    classe: 'compte',
    focus: 'input',
    contenu: [
      el(
        'div',
        { class: 'zone' },
        oblige && el('p', { class: 'grand' }, el('span', { html: dessin('joueurs') }), 'Va chercher un grand !'),
        el('p', {}, intro),
        fCode,
        fConnexion,
        msg,
        el('small', { class: 'info' }, ...TEXTE_INFO),
      ),
    ],
  });
  if (oblige) J.voix?.dit('Va chercher un grand, pour continuer à jouer.', { priorite: 3 });
}

// ── mes stats, classement, carte des routes ──
export const couleur = s => {
  let h = 0;
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) % 360;
  return `hsl(${h},72%,42%)`;
};
const nombre = v => Number(v).toLocaleString('fr-FR');
const chiffre = (v, t) => el('div', {}, el('b', {}, v), t);
async function pageMoi(d) {
  const m = await api('/moi');
  const sup = async () => {
    if (!confirm('Supprimer ton compte et tous tes trajets ? C’est définitif.')) return;
    try {
      await api('/supprimer', {});
      deconnecte();
      fermeTout(J);
    } catch (e) {
      d.prepend(el('p', { class: 'message' }, e.message));
    }
  };
  d.replaceChildren(
    el('p', {}, 'Connecté en tant que ' + m.pseudo + '.'),
    el(
      'div',
      { class: 'chiffres' },
      chiffre(nombre(m.km) + ' km', 'parcourus'),
      chiffre(m.parties, 'parties'),
      chiffre(m.blocs, 'blocs de 2 km visités'),
      chiffre(m.minutes + ' min', 'de conduite'),
    ),
    el(
      'div',
      { class: 'rangee' },
      el(
        'button',
        {
          class: 'simple',
          on: {
            click: () => {
              deconnecte();
              fermeTout(J);
            },
          },
        },
        'Se déconnecter',
      ),
      el('button', { class: 'simple', on: { click: sup } }, 'Supprimer mon compte'),
    ),
  );
}
async function pageClassement(d) {
  const c = await api('/classement'),
    l = (balise, v) =>
      el(
        'tr',
        {},
        v.map(q => el(balise, {}, String(q))),
      );
  d.replaceChildren(
    el('p', {}, `${c.inscrits} joueurs inscrits, ${nombre(c.total.km)} km parcourus en ${c.total.parties} parties.`),
    el(
      'table',
      { class: 'classement' },
      el('thead', {}, l('th', ['#', 'Joueur', 'Parties', 'Km'])),
      el(
        'tbody',
        {},
        c.joueurs.map((j, i) => l('td', [i + 1, j.pseudo, j.parties, nombre(j.km)])),
      ),
    ),
  );
}
const PAGES = [
  ['moi', 'Moi', pageMoi],
  ['classement', 'Classement', pageClassement],
];
function ouvreStats() {
  const zone = el('div', { class: 'zone', role: 'tabpanel' }),
    onglets = el('div', { class: 'onglets', role: 'tablist' });
  const montre = async o => {
    for (const b of onglets.children) b.setAttribute('aria-selected', String(b.dataset.o === o));
    zone.replaceChildren(el('p', {}, 'Chargement…'));
    try {
      await PAGES.find(p => p[0] === o)[2](zone);
    } catch (e) {
      zone.replaceChildren(el('p', {}, 'Impossible de charger : ' + e.message));
    }
  };
  for (const [o, mot] of PAGES) onglets.append(el('button', { role: 'tab', 'data-o': o, on: { click: () => montre(o) } }, mot));
  onglets.append(
    el(
      'button',
      {
        on: {
          click: () => {
            J.comptes.autresSurCarte = true;
            J.ui.ouvreCarte();
          },
        },
      },
      'Carte des routes',
    ),
  );
  ouvre(J, { id: 'stats', titre: 'Stats', icone: 'joueurs', classe: 'large', contenu: [onglets, zone] });
  montre('moi');
}

// ── trajet : un point tous les 25 m, envoyé toutes les 30 s ; routes des autres joueurs sur la mini-carte ──
const TRAJET = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
let aEnvoyer = [],
  dernierPt = null,
  distTot = 0,
  envoiT = 0,
  routesT = -1e9,
  avant = null,
  distM = 0,
  kmEnv = 0,
  blocAff = null;
const corpsTrajet = pts => ({ id: TRAJET, points: pts, km: +(distTot / 1000).toFixed(2) });
function suisTrajet(t) {
  if (!jeton) return;
  const { x, y } = J.joueur;
  if (!dernierPt || Math.hypot(x - dernierPt[0], y - dernierPt[1]) >= 25) {
    dernierPt = [x, y];
    aEnvoyer.push([Math.round(x), Math.round(y)]);
  }
  if (t - envoiT > 30000 && aEnvoyer.length) {
    envoiT = t;
    const pts = aEnvoyer;
    aEnvoyer = [];
    api('/trajet', corpsTrajet(pts)).catch(() => {
      aEnvoyer = pts.concat(aEnvoyer);
    });
  }
  if (t - routesT > 60000) {
    routesT = t;
    api(`/carte?x0=${x - 3000}&y0=${y - 3000}&x1=${x + 3000}&y1=${y + 3000}`)
      .then(r => {
        J.comptes.routesAutres = r.routes.filter(q => !q.moi);
      })
      .catch(() => {});
  }
}
function compteDistance() {
  const S = J.joueur,
    dd = avant ? Math.hypot(S.x - avant[0], S.y - avant[1]) : 0;
  avant = [S.x, S.y];
  if (dd > 400) return; // téléportation : ce n'est pas de la route
  distTot += dd;
  distM += dd;
  if (distM >= 1000) {
    distM -= 1000;
    kmEnv++;
    stat('km', { bloc: blocIci(), total: kmEnv });
  }
  const b = blocIci();
  if (b !== blocAff) {
    if (blocAff) stat('bloc', { bloc: b });
    blocAff = b;
  }
}
/** Toutes les routes récentes du département, pour la grande carte. */
async function toutesRoutes() {
  const b = D.carte?.boite || [588000, 6131000, 723000, 6209000];
  const r = await api(`/carte?x0=${b[0]}&y0=${b[1]}&x1=${b[2]}&y1=${b[3]}`);
  return r.routes.sort((a, c) => a.moi - c.moi);
}

export function init(jeu) {
  J = jeu;
  ESSAI = J.prm.has('essai') || __SANS_COMPTE__; // __SANS_COMPTE__ : fixé à l'assemblage (version d'essai)
  jeton = LS.get('jeton');
  pseudo = LS.get('pseudo');
  tempsLibre = +(LS.get('tempsLibre') || 0);
  J.comptes = {
    actif: !ESSAI,
    sans: __SANS_COMPTE__ || (ESSAI && J.prm.has('sanscompte')), // version sans compte : aucun bouton ni texte de compte nulle part
    connecte: () => !!jeton,
    ouvre: () => (jeton ? ouvreStats() : ouvreCompte(false)),
    ouvreCompte,
    stat,
    couleur,
    routesAutres: [],
    autresSurCarte: false,
    toutesRoutes,
  };
  if (ESSAI) return;
  J.bus.ecoute('commence', mesureAudience);
  addEventListener('pagehide', () => {
    if (jeton && aEnvoyer.length)
      fetch(API + '/trajet', {
        method: 'POST',
        keepalive: true,
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + jeton },
        body: JSON.stringify(corpsTrajet(aEnvoyer)),
      });
  });
}
export function maj(jeu, dt, t) {
  if (ESSAI || !J.ui.enJeu) return;
  compteDistance();
  suisTrajet(t);
  if (jeton) return;
  tempsLibre += J.dtReel || dt; // seul le jeu réel compte : ni accueil, ni pause, ni onglet caché
  if (t - gardeTemps > 2000) {
    gardeTemps = t;
    LS.set('tempsLibre', tempsLibre.toFixed(0));
  }
  if (tempsLibre >= LIBRE) {
    LS.set('tempsLibre', tempsLibre.toFixed(0));
    ouvreCompte(true);
  }
}
