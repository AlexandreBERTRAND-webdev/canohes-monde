// Recherche d'adresse et de lieu limitée aux Pyrénées-Orientales. Rend les points en Lambert 93. Trois sources : les destinations et les communes du jeu (donnees/),
// les lieux nommés de la BD TOPO (plages, sommets, monuments, stations : donnees/noms.json, sinon l'index « poi ») et les adresses, par le géocodage de la Géoplateforme IGN, gratuit, sans clé.
// Essai : node v2/essais/test_recherche.mjs
import { cleRecherche } from './dom.js';

const URL_GEO = 'https://data.geopf.fr/geocodage/search';
const dans66 = f => String(f.properties.citycode || '').startsWith('66');
const lis = async q => {
  const r = await fetch(URL_GEO + q);
  if (!r.ok) throw new Error('http ' + r.status);
  return (await r.json()).features || [];
};

// ── les mots d'un nom : sans accent, sans petits mots, « st » pour « saint » ──
const VIDES = new Set('a au aux d de del des du el en et l la las le les los pic puig sur'.split(' ')),
  ENTIERS = { st: 'saint', ste: 'sainte', mt: 'mont' };
export const mots = t =>
  cleRecherche(t)
    .split(' ')
    .filter(m => m && !VIDES.has(m))
    .map(m => ENTIERS[m] || m);
/** Les mots cherchés sont-ils tous dans ce nom, dans n'importe quel ordre ? Le dernier peut être en train d'être tapé. Rend le nombre de mots en trop dans le nom, ou -1. */
function ecart(cherches, nom, autour = []) {
  if (!cherches.length) return -1;
  const tous = [...nom, ...autour],
    vu = (m, k) => nom.includes(m) || (k === cherches.length - 1 && m.length > 2 && nom.some(n => n.startsWith(m)));
  if (nom.join('').startsWith(cherches.join('')) && cherches.join('').length > 3) return Math.max(0, nom.length - cherches.length); // « portvendres », « fontromeu »
  if (!cherches.some(vu) || !cherches.every((m, k) => vu(m, k) || tous.includes(m))) return -1;
  return nom.filter(n => !cherches.includes(n)).length;
}

/** Destinations et communes du jeu qui portent ces mots, la plus juste d'abord : { nom, x, y } posés sur une route, { cx, cy } à la vraie place, `source` : la fiche d'origine. */
export function lieuxConnus(texte, lieux, communes) {
  const q = mots(texte),
    vus = new Set();
  return [...lieux.map(l => ({ nom: l.nom, x: l.x, y: l.y, cx: l.cx, cy: l.cy, source: l })), ...communes.map(c => ({ nom: c.n, x: c.x, y: c.y, source: c }))]
    .map(l => {
      const m = mots(l.nom);
      return { l, e: ecart(q, m), debut: m[0]?.startsWith(q[0]) ? 0 : 1 };
    })
    .filter(({ l, e }) => e >= 0 && !vus.has(cleRecherche(l.nom)) && vus.add(cleRecherche(l.nom)))
    .sort((a, b) => a.e - b.e || a.debut - b.debut)
    .map(({ l }) => l);
}

let connus = null;
const lisConnus = () =>
  (connus ||= Promise.all(['lieux', 'communes'].map(n => fetch(`donnees/${n}.json`).then(r => (r.ok ? r.json() : Promise.reject()))))).catch(() => {
    connus = null; // on réessaiera à la prochaine recherche
    return [[], []];
  });
/** Tous les noms de lieux du département, prêts à lire (v2/departement/noms.py). null : fichier absent, on demande au géocodage. */
let noms = null;
const lisNoms = () =>
  (noms ||= fetch('donnees/noms.json').then(r => (r.ok ? r.json() : Promise.reject())).then(d => {
    const V = d.communes.map(mots);
    return d.noms.map(([nom, x, y, c, g, m]) => ({ nom, x, y, ville: d.communes[c], quartier: d.genres[g] === 'Quartier', m: m === undefined ? mots(nom) : m.split(' '), v: V[c] })); // m : mots déjà tirés du nom à l'assemblage
  })).catch(() => {
    noms = null;
    return null;
  });
/** Mêmes règles que lieuxNommes, sur la liste du département. */
function lieuxIci(q, liste) {
  const L = [];
  for (const l of liste) {
    const e = ecart(q, l.m, l.v);
    if (e < 0) continue;
    const { nom, ville, x, y, quartier } = l;
    L.push({ cle: l.m.join(' '), nom: nom[0].toUpperCase() + nom.slice(1) + (cleRecherche(nom).includes(cleRecherche(ville)) ? '' : ', ' + ville), x, y, e, juste: !e, rang: e + (quartier ? 5 : 0) });
  }
  return L.sort((a, b) => a.rang - b.rang).slice(0, 20);
}

/** Longitude et latitude (degrés) → Lambert 93 (mètres). L'index des lieux ne donne pas x et y. */
export function lambert93(lon, lat) {
  const n = 0.725607765053267,
    e = 0.0818191910428158,
    s = Math.sin((lat * Math.PI) / 180),
    iso = Math.atanh(s) - e * Math.atanh(e * s),
    r = 11754255.4260960 * Math.exp(-n * iso),
    g = (n * (lon - 3) * Math.PI) / 180;
  return { x: 700000 + r * Math.sin(g), y: 12655612.0498760 - r * Math.cos(g) };
}

/** Lieux nommés de la BD TOPO : ceux qui portent vraiment les mots cherchés, les résidences et lotissements à la fin. */
function lieuxNommes(q, features) {
  return features
    .map(f => {
      const p = f.properties,
        ville = [p.city].flat()[0] || '',
        nom = p.toponym || [p.name].flat()[0] || '',
        m = mots(nom),
        e = ecart(q, m, mots(ville));
      return { cle: m.join(' '), nom: nom[0]?.toUpperCase() + nom.slice(1) + (ville && !cleRecherche(nom).includes(cleRecherche(ville)) ? ', ' + ville : ''), ...lambert93(...f.geometry.coordinates), e, juste: !e, rang: e + ([p.category].flat().includes('quartier') ? 5 : 0) };
    })
    .filter(l => l.e >= 0)
    .sort((a, b) => a.rang - b.rang);
}

const VOIE = /^\s*\d|\b(rue|avenue|av|boulevard|bd|chemin|impasse|route|allees?|quai|place|square|traverse|passage|cours|carrer|lotissement|residence)\b/;
const LIEUX = 5,
  LIGNES = 8;

/** { lieux : au plus 8 propositions du 66, ailleurs : nom du lieu si la demande vise clairement un autre département }. Une adresse passe devant les lieux, un nom de lieu devant les rues. */
export async function cherche(texte) {
  const demande = texte.slice(0, 180),
    q = '?q=' + encodeURIComponent(demande),
    voie = VOIE.test(demande.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase());
  const liste = await lisNoms(),
    [[lieux, communes], ...reponses] = await Promise.all([
      lisConnus(),
      ...[q + '&limit=8&depcode=66', q + '&limit=3', ...(voie || liste ? [] : [q + '&index=poi&limit=20&depcode=66'])].map(u => lis(u).catch(() => null)),
    ]),
    [adresses, partout, poi] = reponses,
    duJeu = lieuxConnus(demande, lieux, communes);
  const ici = (adresses || []).filter(dans66),
    nommes = liste ? (voie ? [] : lieuxIci(mots(demande), liste)) : lieuxNommes(mots(demande), poi || []),
    tete = partout?.find(f => f.properties.type === 'municipality' && f.properties.score > partout[0].properties.score - 0.05) || partout?.[0], // Narbonne la ville, pas une rue de Narbonne à Tours
    haut = tete?.properties,
    connu = duJeu.length || (haut?.type !== 'municipality' && nommes.some(l => l.juste)),
    loin = haut && !connu && !dans66(tete) && haut.score > (ici[0]?.properties.score ?? 0) + 0.15;
  if (!adresses && !poi && !duJeu.length && !nommes.length) throw new Error('géocodage muet');
  const vus = new Set(),
    neuf = l => {
      const cle = mots(l.nom).join(' ');
      return !vus.has(cle) && vus.add(cle);
    },
    double = l => duJeu.some(k => mots(k.nom).join(' ') === l.cle && Math.hypot(k.x - l.x, k.y - l.y) < 5000), // le Castillet du jeu et celui de la BD TOPO
    tous = [...duJeu, ...nommes.filter(l => !double(l))],
    rues = ici.map(f => ({ nom: f.properties.label, x: f.properties.x, y: f.properties.y }));
  const L = voie ? [...rues, ...tous].filter(neuf) : [...tous.filter(neuf).slice(0, LIEUX), ...rues.filter(neuf)];
  return {
    lieux: L.slice(0, LIGNES).map(({ nom, x, y, cx, cy }) => ({ nom, x, y, ...(cx && { cx, cy }) })),
    ailleurs: loin ? haut.label + (haut.context ? ' (' + haut.context.split(',')[0] + ')' : '') : '',
  };
}

export const HORS = 'Le jeu fonctionne seulement dans les Pyrénées-Orientales.';

/** Champ d'adresse avec ses propositions. `choisit` reçoit { nom, x, y }, et { cx, cy } quand la vraie place du lieu est loin de la route (un sommet). */
export function champAdresse(el, choisit, { exemple = '12 rue de la République, Perpignan', bouton = 'Chercher' } = {}) {
  const champ = el('input', { type: 'search', class: 'adr-champ', placeholder: exemple, autocomplete: 'off', enterkeyhint: 'search', 'aria-label': 'Adresse dans les Pyrénées-Orientales' }),
    liste = el('ul', { class: 'adr-liste' }),
    message = el('p', { class: 'adr-message', role: 'status' });
  let n = 0,
    minuterie = 0;
  lisConnus(); // prêt quand il tape
  champ.addEventListener('focus', lisNoms, { once: true });
  const vide = () => {
    n++;
    clearTimeout(minuterie);
    liste.replaceChildren();
    message.textContent = '';
  };
  const lance = async () => {
    const t = champ.value.trim(),
      k = ++n;
    if (t.length < 3) return;
    message.textContent = 'Je cherche…';
    try {
      const r = await cherche(t);
      if (k !== n) return;
      message.textContent = r.ailleurs
        ? `« ${r.ailleurs} » est hors du département. ${HORS}${r.lieux.length ? ' Dans le 66, il y a ceci :' : ''}`
        : r.lieux.length
          ? 'Touche un lieu dans la liste.'
          : `Lieu introuvable dans les Pyrénées-Orientales. ${HORS}`;
      liste.replaceChildren(
        ...r.lieux.map(l =>
          el(
            'li',
            {},
            el('button', { type: 'button', on: { click: () => { vide(); champ.value = l.nom; champ.blur(); choisit(l); } } }, l.nom),
          ),
        ),
      );
    } catch {
      if (k === n) message.textContent = 'La recherche ne répond pas. Vérifie la connexion et réessaie.';
    }
  };
  champ.addEventListener('input', () => {
    vide();
    if (champ.value.trim().length > 3) minuterie = setTimeout(lance, 500);
  });
  const boite = el(
    'div',
    { class: 'adr' },
    el(
      'form',
      { on: { submit: e => { e.preventDefault(); clearTimeout(minuterie); lance(); } } },
      champ,
      el('button', { type: 'submit', class: 'adr-ok' }, bouton),
    ),
    message,
    liste,
  );
  // les touches tapées dans le champ ne conduisent pas la voiture
  for (const t of ['keydown', 'keyup']) boite.addEventListener(t, e => e.stopPropagation());
  return { boite, champ };
}

export const STYLE_ADRESSE = `
.adr form { display: flex; gap: 8px; }
.adr-champ { flex: 1; min-width: 0; font: 600 17px "Baloo 2", system-ui, sans-serif; padding: 11px 14px; border: 3px solid #1d2b4f; border-radius: 14px; background: #fff; color: #1d2b4f; }
.adr-ok { font: 800 16px "Baloo 2", system-ui, sans-serif; padding: 0 18px; border: 3px solid #1d2b4f; border-radius: 14px; background: #f7c42d; color: #1d2b4f; cursor: pointer; }
.adr-message { margin: 6px 4px 0; font: 600 15px "Baloo 2", system-ui, sans-serif; color: #7a2a1d; }
.adr-message:empty { display: none; }
.adr-liste { list-style: none; margin: 6px 0 0; padding: 0; max-height: 34dvh; overflow-y: auto; touch-action: pan-y; }
.adr-liste button { width: 100%; text-align: left; font: 600 16px "Baloo 2", system-ui, sans-serif; padding: 10px 14px; margin: 0 0 6px; border: 2px solid #1d2b4f; border-radius: 12px; background: #fffdf7; color: #1d2b4f; cursor: pointer; }
.adr-liste button:hover, .adr-liste button:focus-visible { background: #ffe9a8; }`;
