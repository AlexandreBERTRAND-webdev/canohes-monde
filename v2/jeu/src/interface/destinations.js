// « Où aller ? » : destinations en images rangées par thème, recherche d'adresse (géocodage IGN), liste des 226 communes, et la fiche « comment y aller ».
import { el, cleRecherche, memoire, attends } from './dom.js';
import { dessin } from './dessins.js';
import { vignette } from './vignettes.js';
import { cherche, lieuxConnus } from './adresses.js';
import { D, versCommune, communeEn, maison, metsMaison } from './donnees.js';
import { ouvre, fermeTout, gros } from './fenetres.js';
import { aEtoile } from './collection.js';
import { LISTE as MISSIONS, lance as lanceMission, missionFaite } from './missions.js';

const THEMES = [
  ['missions', 'Missions', 'mission'],
  ['mer', 'La mer', 'mer'],
  ['montagne', 'La montagne', 'montagne'],
  ['chateaux', 'Les châteaux', 'chateau'],
  ['villes', 'Les villes', 'ville'],
  ['rigolo', 'Rigolo', 'rigolo'],
  ['chercher', 'Chercher', 'loupe'],
];

// ── aller quelque part ──
const cible = d => ({ id: d.id, nom: d.nom, x: d.x, y: d.y, cap: d.cap });
function enAuto(J, d, allure) {
  fermeTout(J);
  J.ui.commenceSiBesoin?.();
  J.ui.pilote(allure, cible(d));
}

// ── les longs trajets : la voiture très vite, ou l'avion ──
const LOIN = 25000, // au-delà, on propose l'avion à côté de la voiture
  DETOUR = 1.32, // la route est plus longue que le vol d'oiseau
  VITE = 60, // vitesse moyenne mesurée au banc, en m/s : voiture en Fusée, avion en Fusée
  VOL = 205;
const minutes = s => (s < 90 ? 'une minute environ' : `${Math.round(s / 60)} minutes environ`);
function enAvion(J, d) {
  fermeTout(J);
  J.ui.commenceSiBesoin?.();
  if (J.auto.actif) J.auto.arrete?.({ net: true });
  if (J.joueur.mode !== 'avion') J.changeMode?.('avion');
  J.ui.pilote('fusee', cible(d));
}
/** Comment y aller. Tout près : tortue, lièvre, fusée, ou tout de suite. Loin : en voiture (fusée), en avion, ou tout de suite. */
function facons(J, d) {
  const m = Math.hypot(d.x - J.joueur.x, d.y - J.joueur.y),
    surLeChamp = gros('etoile', 'Y être', () => surPlace(J, d), { sous: 'tout de suite', classe: 'or' });
  if (m < LOIN || J.joueur.mode === 'avion')
    return el(
      'div',
      { class: 'trois quatre' },
      gros('tortue', 'Tortue', () => enAuto(J, d, 'tortue'), { sous: 'tranquille', classe: 'auto' }),
      gros('lievre', 'Lièvre', () => enAuto(J, d, 'lievre'), { sous: 'vite', classe: 'vite' }),
      gros('fusee', 'Fusée', () => enAuto(J, d, 'fusee'), { sous: 'très vite', classe: 'fusee' }),
      surLeChamp,
    );
  return [
    el(
      'div',
      { class: 'trois loin' },
      gros('fusee', 'En voiture, vite', () => enAuto(J, d, 'fusee'), { sous: minutes((m * DETOUR) / VITE), classe: 'fusee' }),
      gros('avion', 'En avion', () => enAvion(J, d), { sous: minutes(m / VOL + 20), classe: 'avion' }),
      surLeChamp,
    ),
    el(
      'button',
      { class: 'simple', on: { click: () => enAuto(J, d, 'tortue') } },
      el('span', { class: 'mini-icone', html: dessin('tortue') }),
      'En voiture, sans se presser',
    ),
  ];
}

/** Arrivée immédiate : rideau illustré pendant que le monde se charge autour du lieu. */
export async function surPlace(J, d) {
  fermeTout(J);
  if (J.auto.actif) J.auto.arrete?.({ net: true });
  const vol = J.joueur.mode === 'avion',
    dep = d.dep || [d.x, d.y, d.cap ?? J.joueur.cap];
  let [x, y, cap] = dep;
  if (vol && d.cx) {
    cap = Math.atan2(d.cy - y, d.cx - x) || cap;
    x = d.cx - Math.cos(cap) * 900;
    y = d.cy - Math.sin(cap) * 900;
  } // en avion : face au lieu, à 900 m
  J.ui.silence?.();
  const rideau = el('div', { id: 'rideau', role: 'status' }, el('div', { class: 'cadre', html: vignette(d.icone) }), el('p', {}, d.nom));
  document.body.append(rideau);
  J.voix?.dit(d.nom, { priorite: 3 });
  await attends(60);
  let parti = true; // faux : le lieu n'a pas pu être lu (pas d'Internet) ou un autre départ a pris la suite
  try {
    parti = await (J.teleporte ? J.teleporte(x, y, cap, { voile: false }) : teleporteSecours(J, x, y, cap));
  } catch (e) {
    console.error('téléportation', e);
  }
  const t0 = performance.now();
  while (parti !== false && performance.now() - t0 < 25000 && (!J.monde.pret(J.joueur.x, J.joueur.y) || performance.now() - t0 < 900)) await attends(80);
  rideau.classList.add('part');
  setTimeout(() => rideau.remove(), 450);
  J.ui.commenceSiBesoin?.();
  if (parti !== false) J.bus.emet('surplace', d);
}
/** Tant que le domaine Véhicules n'a pas livré J.teleporte. */
async function teleporteSecours(J, x, y, cap) {
  const S = J.joueur;
  Object.assign(S, { x, y, cap: cap ?? S.cap, v: 0 });
  J.monde.recale(x, y);
  for (let k = 0; k < 200 && !J.monde.pret(x, y); k++) await attends(100);
  S.z = J.monde.hauteurEn(x, y) + (S.mode === 'avion' ? 250 : 0);
  J.bus.emet('teleport', { x, y });
}

/** Le lieu est-il construit dans cette version du jeu ? (une version d'essai peut ne contenir qu'une partie du département) */
export const construit = (J, d) => J.monde.existe(J.monde.cle(d.x, d.y));
const PAS_ENCORE = nom => `${nom} n’est pas encore construit dans cette version d’essai. Choisis un endroit en couleur sur la carte.`;
const bouton = (icone, texte, click) => el('button', { class: 'simple', on: { click } }, el('span', { class: 'mini-icone', html: dessin(icone) }), texte);

/** Fiche d'une destination : grande image, une phrase, les façons d'y aller. d.village : le village à proposer quand on a touché la nature autour. */
export function fiche(J, d) {
  if (!construit(J, d)) {
    const mots = PAS_ENCORE(d.nom);
    J.voix?.dit(mots, { priorite: 3 });
    const f = ouvre(J, {
      id: 'fiche',
      titre: d.nom,
      icone: 'ou',
      classe: 'fiche',
      focus: '.simple',
      contenu: [
        el('div', { class: 'fiche-image', html: vignette(d.icone) }),
        el('p', { class: 'phrase' }, mots),
        d.village && construit(J, d.village) && bouton('ville', 'Aller au village : ' + d.village.nom, () => fiche(J, d.village)),
        bouton('ou', 'Choisir un autre endroit', () => f?.ferme?.()),
      ],
    });
    return f;
  }
  const chezMoi = d.id === 'maison';
  const ici =
    chezMoi &&
    el(
      'button',
      {
        class: 'simple',
        on: {
          click: () => {
            const m = metsMaison(J);
            fermeTout(J); // retour au jeu, même si la fiche a été ouverte depuis la pause
            J.ui.annonce('Ta maison est ici maintenant.', { icone: 'maison', sous: m.ou || '', voix: 'Voilà, ta maison est ici.' });
          },
        },
      },
      el('span', { class: 'mini-icone', html: dessin('maison') }),
      'Mettre ma maison ici',
    );
  const texte = J.options.simple === false ? d.texte || d.enfant : d.enfant;
  const f = ouvre(J, {
    id: 'fiche',
    titre: d.nom,
    icone: chezMoi ? 'maison' : 'ou',
    classe: 'fiche',
    focus: '.gros',
    contenu: [
      el('div', { class: 'fiche-image', html: vignette(d.icone) }, aEtoile(d.id) && el('span', { class: 'gagnee', html: dessin('etoile') })),
      el(
        'p',
        { class: 'phrase' },
        texte,
        d.texte && J.options.simple !== false && !chezMoi && el('small', {}, d.texte),
        chezMoi && el('small', {}, d.texte),
      ),
      facons(J, d),
      d.village && bouton('ville', 'Aller plutôt au village : ' + d.village.nom, () => fiche(J, d.village)),
      ici,
    ],
  });
  if (texte) J.voix?.dit(texte, { priorite: 3 });
  return f;
}

// ── grille par thème ──
function carteLieu(J, d) {
  return el(
    'button',
    { class: 'lieu', on: { click: () => fiche(J, d) } },
    el('span', { class: 'lieu-image', html: vignette(d.icone) }),
    el('span', { class: 'lieu-nom' }, d.nom),
    aEtoile(d.id) && el('span', { class: 'gagnee', html: dessin('etoile') }),
  );
}

/** Une petite mission : elle commence dès qu'on la touche. */
const carteMission = (J, m) =>
  el(
    'button',
    {
      class: 'lieu mission',
      on: {
        click: () => {
          fermeTout(J);
          lanceMission(m.id);
        },
      },
    },
    el('span', { class: 'lieu-image', html: vignette(m.scene) }),
    el('span', { class: 'lieu-nom' }, m.nom, el('small', {}, m.phrase)),
    missionFaite(m.id) && el('span', { class: 'gagnee', html: dessin('etoile') }),
  );

// ── recherche ──
const essai = new URLSearchParams(location.search).has('essai');
let demande = 0;
async function adresses(q) {
  if (essai) return []; // aucun appel réseau pendant les essais
  const n = ++demande,
    { lieux } = await cherche(q),
    deja = new Set([...D.lieux.map(l => l.nom), ...D.communes.map(c => c.n)]); // déjà dans la liste, avec leur fiche
  return n === demande ? lieux.filter(l => !deja.has(l.nom)) : null;
}
const ligne = (icone, nom, sous, action) =>
  el(
    'li',
    {},
    el(
      'button',
      { class: 'ligne', on: { click: action } },
      el('span', { class: 'mini-icone', html: dessin(icone) }),
      el('span', {}, nom, sous && el('small', {}, sous)),
    ),
  );

function panneauRecherche(J) {
  const champ = el('input', {
      type: 'search',
      id: 'champ',
      placeholder: 'Ma rue, un village, un château…',
      autocomplete: 'off',
      enterkeyhint: 'search',
      'aria-label': 'Chercher une adresse, un village ou un lieu',
    }),
    liste = el('ul', { class: 'resultats' }),
    message = el('p', { class: 'message', role: 'status' });
  const communes = [...D.communes].sort((a, b) => a.n.localeCompare(b.n, 'fr')),
    visites = new Set(memoire.lis('communes', []));
  const ligneCommune = (c, sous) => ligne(visites.has(c.i) ? 'etoile' : 'ville', c.n, sous, () => fiche(J, versCommune(c)));
  // toutes les communes, une rangée par lettre
  const alphabet = () => {
    const parLettre = new Map();
    for (const c of communes) {
      const i = cleRecherche(c.n)[0].toUpperCase();
      parLettre.set(i, [...(parLettre.get(i) || []), ligneCommune(c)]);
    }
    return [...parLettre].map(([i, l]) =>
      el('li', { class: 'groupe-lettre' }, el('span', { class: 'lettre', 'aria-hidden': 'true' }, i), el('ul', {}, l)),
    );
  };
  const tape = () => {
    const q = cleRecherche(champ.value);
    message.textContent = '';
    liste.classList.toggle('tout', !q);
    if (!q) {
      liste.replaceChildren(...alphabet());
      return;
    }
    // les mots dans l'ordre où il les tape, puis dans n'importe quel ordre (« canet plage »), puis dans la phrase du lieu
    const tous = l => (' ' + cleRecherche(l)).includes(' ' + q),
      parNom = [...new Set([...D.lieux.filter(l => tous(l.nom)), ...lieuxConnus(q, D.lieux, []).map(l => l.source)])],
      lieux = (parNom.length ? parNom : D.lieux.filter(l => tous(l.enfant))).slice(0, 5),
      cs = [...new Set([...communes.filter(c => tous(c.n)), ...lieuxConnus(q, [], communes).map(l => l.source)])].slice(0, 8);
    liste.replaceChildren(...lieux.map(l => ligne('ou', l.nom, 'À voir', () => fiche(J, l))), ...cs.map(c => ligneCommune(c, 'Village ou ville')));
  };
  const lance = async () => {
    const q = champ.value.trim();
    if (q.length < 3) return;
    message.textContent = 'Je cherche…';
    try {
      const f = await adresses(q);
      if (!f) return;
      message.textContent = f.length || liste.children.length ? '' : 'Je ne trouve pas cette adresse dans les Pyrénées-Orientales.';
      for (const p of f)
        liste.append(
          ligne('maison', p.nom, 'Adresse ou lieu', () =>
            fiche(J, {
              id: 'adresse',
              nom: p.nom,
              x: p.x,
              y: p.y,
              icone: 'adresse',
              enfant: p.nom + '. On y va ?',
              texte: communeEn(p.x, p.y)?.n || '',
            }),
          ),
        );
    } catch {
      message.textContent = 'La recherche d’adresse ne répond pas. Les villages et les lieux marchent quand même.';
    }
  };
  let minuterie = 0;
  champ.addEventListener('input', () => {
    tape();
    clearTimeout(minuterie);
    if (champ.value.trim().length > 4) minuterie = setTimeout(lance, 700);
  });
  tape();
  return el(
    'div',
    { class: 'recherche' },
    el(
      'form',
      {
        on: {
          submit: e => {
            e.preventDefault();
            clearTimeout(minuterie);
            tape();
            lance();
          },
        },
      },
      champ,
      el('button', { type: 'submit', class: 'simple plein-or' }, el('span', { class: 'mini-icone', html: dessin('loupe') }), 'Chercher'),
    ),
    message,
    liste,
  );
}

/** Fenêtre « Où aller ? », ouverte sur le dernier thème regardé. */
export function ouvreDestinations(J, theme = memoire.lis('theme', 'mer')) {
  const zone = el('div', { class: 'zone', role: 'tabpanel', tabindex: '-1' }),
    onglets = el('div', { class: 'onglets', role: 'tablist' });
  const montre = t => {
    memoire.ecris('theme', t);
    for (const b of onglets.children) b.setAttribute('aria-selected', String(b.dataset.t === t));
    zone.replaceChildren(
      t === 'chercher'
        ? panneauRecherche(J)
        : el(
            'div',
            { class: 'grille' + (t === 'missions' ? ' missions' : '') },
            t === 'missions' ? MISSIONS.map(m => carteMission(J, m)) : D.lieux.filter(l => l.type === t).map(l => carteLieu(J, l)),
          ),
    );
    zone.scrollTop = 0;
  };
  for (const [t, mot, icone] of THEMES)
    onglets.append(
      el(
        'button',
        {
          role: 'tab',
          'data-t': t,
          on: {
            click: () => {
              montre(t);
              J.voix?.dit(mot, { priorite: 3 });
            },
          },
        },
        el('span', { class: 'onglet-icone', html: dessin(icone) }),
        mot,
      ),
    );
  if (!THEMES.some(q => q[0] === theme)) theme = 'mer';
  const f = ouvre(J, {
    id: 'destinations',
    titre: 'Où aller ?',
    icone: 'ou',
    classe: 'large destinations',
    contenu: [onglets, zone],
    focus: '[role=tab]',
  });
  montre(theme);
  return f;
}
export { maison };
