// Le scénario : un seul objet pour le lieu, le danger, les réglages, les changements datés, les secours et la population. Tout le reste (calcul, frise, comparaison, lien, fiche) part de lui.
// Aucune dépendance à l'écran ni à la 3D : ce fichier se teste avec node (essais/test_scenario.mjs).
//
// Format commun à tous les lots (v2/CONTRAT.md, « Risques 66 : le scénario ») :
//   { version, lieu: { commune, selection }, danger: { type, reglages, departs: [{ x, y, t }] },
//     evenements: [{ t, type, valeur }], secours: { indisponibles, miseEnRoute, point?, appel?, avion? }, population: { zones, destinations, saison, part, preparation, mode, marche, hauteur }, heureDebut, parent }
//   zones : [{ nom, commune (INSEE) | x, y, poly, genre?, presents?, menace? }], vide : celles que l'outil propose ; destinations : [{ nom, x, y, places?, ajoute? }], de même.
// Temps : secondes depuis le début. Coordonnées : mètres, Lambert 93.
import { RISQUES } from './ui/scenarios.js';
import { B } from './bus.js';

export const VERSION = 1;
const risqueDe = id => RISQUES.find(r => r.id === id) || null, champDe = (id, c) => risqueDe(id).champs.find(q => q.id === c);
const JOUR = 86400, NF = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 });

// ── réglages des secours et de la population : une valeur par défaut, une unité, des bornes, comme ceux du danger ──
export const REGLAGES = {
  miseEnRoute: { id: 'miseEnRoute', nom: 'Mise en route des secours', type: 'nombre', v: 5, min: 1, max: 20, pas: 1, unite: 'min', aide: 'Temps entre l’appel reçu par le centre et le départ des véhicules. Supposé.' },
  saison: { id: 'saison', nom: 'Saison', type: 'choix', v: 'hiver', choix: [['hiver', 'Hors saison'], ['ete', 'Été, campings ouverts']] },
  part: { id: 'part', nom: 'Part des gens qui partent', type: 'nombre', v: 65, min: 10, max: 100, pas: 5, unite: '%', aide: 'De 50 à 80 % selon un relevé américain. Supposé.' },
  preparation: { id: 'preparation', nom: 'Temps pour se préparer', type: 'nombre', v: 30, min: 5, max: 120, pas: 5, unite: 'min', aide: 'La moitié des gens est partie au bout de ce temps, les derniers au bout de 2,6 fois ce temps. Supposé.' },
  mode: { id: 'mode', nom: 'Comment partir', type: 'choix', v: '', choix: [['', 'Proposé : à pied pour un tsunami, sinon en voiture'], ['voiture', 'En voiture'], ['pied', 'À pied']] },
  marche: { id: 'marche', nom: 'Vitesse de marche', type: 'nombre', v: 3.6, min: 1, max: 6, pas: 0.2, unite: 'km/h', aide: 'Sur le plat, plus lente en pente. 3,6 km/h : un adulte sans courir. 2 km/h : un groupe avec des enfants ou des personnes âgées. Supposé.' },
  hauteur: { id: 'hauteur', nom: 'Hauteur à atteindre', type: 'nombre', v: 5, min: 3, max: 20, pas: 1, unite: 'm', aide: 'Altitude du terrain. Supposée.' },
};
const defauts = () => ({ secours: { indisponibles: [], miseEnRoute: REGLAGES.miseEnRoute.v }, population: { zones: [], destinations: [], saison: REGLAGES.saison.v, part: REGLAGES.part.v, preparation: REGLAGES.preparation.v, mode: '', marche: REGLAGES.marche.v, hauteur: REGLAGES.hauteur.v }, heureDebut: '14:00' });

// ── changements datés ──
export const nomVent = v => (champDe('incendie', 'vient').choix.find(([k]) => k === String(v))?.[1] || `${v}°`).replace(/ \(.*/, '').toLowerCase();
export const nomSec = v => (champDe('incendie', 'secheresse').choix.find(([k]) => k === v)?.[1] || v).toLowerCase();
/** Chaque type : { nom, risques (où il a un sens), pose (« point », « ligne » ou rien), champs, valeur() par défaut, dit(valeur) : le texte du repère, effet : il change le danger lui-même } */
export const TYPES = {
  /* secheresse : absente quand elle ne change pas */
  vent: { nom: 'Changer le vent', risques: ['incendie'], effet: true, champs: [champDe('incendie', 'vent'), champDe('incendie', 'vient'), { ...champDe('incendie', 'secheresse'), v: '', choix: [['', 'Inchangé'], ...champDe('incendie', 'secheresse').choix] }], valeur: () => ({ vent: 40, vient: '140' }), dit: v => `Vent ${v.vent} km/h, ${nomVent(v.vient)}${v.secheresse ? `, ${nomSec(v.secheresse)}` : ''}` },
  debit: { nom: 'Changer le débit', risques: ['crue'], effet: true, champs: [{ id: 'facteur', nom: 'Débit des cours d’eau multiplié par', type: 'nombre', v: 1.5, min: 0.2, max: 3, pas: 0.1, unite: '', aide: 'À partir de cette heure, par rapport à la crue choisie.' }], valeur: () => ({ facteur: 1.5 }), dit: v => `Débit × ${NF.format(v.facteur)}` },
  route: { nom: 'Couper une route', risques: ['crue', 'submersion', 'tsunami', 'incendie', 'seisme'], pose: 'point', champs: [], valeur: () => ({}), dit: v => `Route coupée${v.nom ? ' : ' + v.nom : ''}` },
  depart: { nom: 'Ajouter un départ de feu', risques: ['incendie'], effet: true, pose: 'point', champs: [], valeur: () => ({}), dit: () => 'Autre départ de feu' },
  ligne: { nom: 'Tracer une ligne d’arrêt', risques: ['incendie'], effet: true, pose: 'ligne', champs: [], valeur: () => ({ points: [] }), dit: () => 'Ligne d’arrêt, supposée tenue' },
  ordre: { nom: 'Donner un ordre à la population', risques: ['crue', 'submersion', 'tsunami', 'incendie', 'seisme'], champs: [{ id: 'action', nom: 'Ordre', type: 'choix', v: 'evacuer', choix: [['evacuer', 'Évacuer'], ['abri', 'Se mettre à l’abri sur place']] }, { id: 'zone', nom: 'Pour qui', type: 'texte', v: '', max: 60, invite: 'Toute la commune' }], valeur: () => ({ action: 'evacuer', zone: '' }), dit: v => `${v.action === 'abri' ? 'Ordre de mise à l’abri' : 'Ordre d’évacuation'}${v.zone ? ' : ' + v.zone : ''}` },
  message: { nom: 'Noter un événement', risques: ['crue', 'submersion', 'tsunami', 'incendie', 'seisme'], champs: [{ id: 'texte', nom: 'Texte', type: 'texte', v: '', max: 120, invite: 'École sans courant' }], valeur: () => ({ texte: '' }), dit: v => v.texte || 'Événement' },
};
/** Le changement en train d'être posé : l'écran « Déroulé » le remplit, la carte le dessine. */
export const BROUILLON = { actif: null, message: '' };
export const typesPour = risque => Object.entries(TYPES).filter(([, T]) => T.risques.includes(risque));
export const titreEvenement = e => TYPES[e.type].dit(e.valeur);

// ── le scénario en cours ──
/** Le lieu et le danger ont déjà leur source (src/lieu.js, réglages de src/simulation.js) : le scénario les lit au lieu de les recopier. */
const SOURCES = { lieu: () => ({ commune: null, selection: null }), danger: () => ({ type: null, reglages: {}, departs: [] }) };
export const relie = o => Object.assign(SOURCES, o);
export const S = { version: VERSION, get lieu() { return SOURCES.lieu(); }, get danger() { return SOURCES.danger(); }, evenements: [], ...defauts(), parent: null };
globalThis.__S = S;
export const dit = () => B.emet('scenario', S);
/** Une copie, sans lien avec l'original : c'est elle qu'on range, qu'on envoie et qu'on compare. */
export const copie = (s = S) => JSON.parse(JSON.stringify(s));
export const trie = () => S.evenements.sort((a, b) => a.t - b.t);
/** Un changement s'ajoute, se déplace ou s'enlève. « change » (src/simulation.js) refait ensuite ce qu'il faut. */
export function ajoute(type, t, valeur = {}) { const e = { t: Math.max(0, Math.round(t)), type, valeur: { ...TYPES[type].valeur(), ...valeur } }; S.evenements.push(e); trie(); return e; }
export function retire(e) { S.evenements = S.evenements.filter(q => q !== e); }
export function deplace(e, t) { e.t = Math.max(0, Math.round(t)); trie(); }
/** Tout ce qui n'est pas lié à un résultat revient à sa valeur par défaut. */
export function vide() { S.evenements = []; S.parent = null; BROUILLON.actif = null; delete S.secours.appel; delete S.secours.avion; }

// ── heures ──
/** Heure du scénario : « 16 h 30 », et le jour s'il a changé. precis : avec les secondes. */
export function horloge(debut, t, precis = false) {
  const [h, m] = debut.split(':').map(Number), s = h * 3600 + m * 60 + Math.floor(t + 1e-6), j = Math.floor(s / JOUR), q = s % JOUR, deux = n => String(n).padStart(2, '0');
  return `${Math.floor(q / 3600)} h ${deux(Math.floor((q % 3600) / 60))}${precis ? ` min ${deux(q % 60)} s` : ''}${j ? (j === 1 ? ', le lendemain' : `, jour ${j + 1}`) : ''}`;
}

// ── ce que les changements demandent au calcul ──
/** Complète la demande d'un risque avec les départs et les changements qui agissent sur le danger. Sans changement, la demande d'une crue reste celle des résultats calculés d'avance. */
export function complete(demande, s = S) {
  const d = { ...demande }, E = type => s.evenements.filter(e => e.type === type);
  if (s.danger.type === 'incendie') {
    d.departs = [...s.danger.departs, ...E('depart').map(e => ({ x: e.valeur.x, y: e.valeur.y, t: e.t }))];
    d.vents = [...d.vents, ...E('vent').map(e => ({ t: e.t / 3600, vent: e.valeur.vent, vient: +e.valeur.vient, ...(e.valeur.secheresse ? { secheresse: e.valeur.secheresse } : {}) }))];
    const L = E('ligne').map(e => ({ t: e.t, points: e.valeur.points })); if (L.length) d.lignes = L;
  }
  if (s.danger.type === 'crue') { const F = E('debit').map(e => ({ t: e.t, facteur: e.valeur.facteur })); if (F.length) d.debitsDates = F; }
  return d;
}
/** Le vent à une heure donnée : [km/h, vient de]. */
export function ventA(demande, t) { let v = demande?.vents?.[0]; if (!v) return [0, 320]; for (const q of demande.vents) if (q.t * 3600 <= t) v = q; return [v.vent, v.vient]; }
/** La sécheresse à une heure donnée. */
export function secheresseA(demande, t) { let s = demande.secheresse; for (const q of demande.vents) if (q.secheresse && q.t * 3600 <= t) s = q.secheresse; return s; }
/** Longueur d'une ligne d'arrêt, en mètres. */
export const longueurDe = P => P.reduce((s, p, i) => (i ? s + Math.hypot(p[0] - P[i - 1][0], p[1] - P[i - 1][1]) : 0), 0);
/** Deux scénarios donnent-ils la même simulation ? Le lieu, le danger et les changements ; pas les réglages de secours ni de population. */
export const memeCalcul = (a, b) => JSON.stringify([a.danger, a.evenements]) === JSON.stringify([b.danger, b.evenements]);

// ── comparer ──
const enClair = (c, v) => (c.type === 'choix' ? c.choix.find(([k]) => k === String(v))?.[1] ?? String(v) : c.type === 'case' ? (v ? 'oui' : 'non') : c.type === 'texte' ? v || '(vide)' : `${NF.format(v)} ${c.unite || ''}`.trim());
/** Les réglages qui diffèrent entre deux scénarios : [[nom, valeur dans a, valeur dans b]]. duree : t → texte. titre(e, dansB) : le texte d'un changement, si le calcul en sait plus. */
export function differences(a, b, duree, titre = titreEvenement) {
  const L = [], met = (n, x, y) => { if (x !== y) L.push([n, x, y]); }, ra = risqueDe(a.danger.type), rb = risqueDe(b.danger.type), pt = d => `${Math.round(d.x)}, ${Math.round(d.y)}${d.t ? ` à ${duree(d.t)}` : ''}`;
  met('Danger', ra?.nom || 'aucun', rb?.nom || 'aucun');
  if (ra && ra === rb) for (const c of ra.champs) met(c.nom, enClair(c, a.danger.reglages[c.id]), enClair(c, b.danger.reglages[c.id]));
  met('Départs', a.danger.departs.map(pt).join(' ; ') || 'aucun', b.danger.departs.map(pt).join(' ; ') || 'aucun');
  // les changements communs ne sont pas listés ; les autres le sont un par un, du côté où ils sont
  const cle = e => JSON.stringify([e.t, e.type, e.valeur]), A = a.evenements.map(cle), Bq = b.evenements.map(cle), dit = (e, dansB) => `${titre(e, dansB)}, à ${duree(e.t)}`;
  a.evenements.forEach((e, i) => { if (!Bq.includes(A[i])) L.push([TYPES[e.type].nom, dit(e, false), 'non']); });
  b.evenements.forEach((e, i) => { if (!A.includes(Bq[i])) L.push([TYPES[e.type].nom, 'non', dit(e, true)]); });
  const C = [REGLAGES.miseEnRoute, REGLAGES.saison, REGLAGES.part, REGLAGES.preparation, REGLAGES.mode, REGLAGES.marche, REGLAGES.hauteur], lit = (s, c) => enClair(c, (c.id in s.secours ? s.secours : s.population)[c.id]);
  for (const c of C) met(c.nom, lit(a, c), lit(b, c));
  const noms = v => v.map(q => q.nom + (q.presents ? ` (${q.presents} personnes ajoutées)` : '')).join(' ; ') || 'proposé par l’outil'; met('Qui part', noms(a.population.zones), noms(b.population.zones)); met('Où aller', noms(a.population.destinations), noms(b.population.destinations));
  met('Heure de début', a.heureDebut, b.heureDebut);
  return L;
}

// ── relire un scénario venu d'ailleurs : rien n'est cru sur parole ──
const REFUS = 'Ce n’est pas un scénario de Risques 66, ou il est abîmé.';
const nombre = (v, min, max) => { const n = +v; if (v === null || v === '' || !Number.isFinite(n)) throw new Error(REFUS); return Math.min(max, Math.max(min, n)); };
const X = v => { const n = nombre(v, -1e9, 1e9); if (n < 540000 || n > 760000) throw new Error('Ce scénario a un point hors du département.'); return Math.round(n * 10) / 10; };
const Y = v => { const n = nombre(v, -1e9, 1e9); if (n < 6100000 || n > 6240000) throw new Error('Ce scénario a un point hors du département.'); return Math.round(n * 10) / 10; };
const mots = (v, max) => String(v ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max), liste = (v, max) => { if (v === undefined || v === null) return []; if (!Array.isArray(v) || v.length > max) throw new Error(REFUS); return v; }, objet = v => { if (!v || typeof v !== 'object' || Array.isArray(v)) throw new Error(REFUS); return v; };
const reglage = (c, v) => (v === undefined ? c.v : c.type === 'nombre' ? nombre(v, c.min, c.max) : c.type === 'case' ? !!v : c.type === 'texte' ? mots(v, c.max) : c.choix.some(([k]) => k === String(v)) ? String(v) : c.v);
function valeurDe(type, v) {
  const T = TYPES[type], r = Object.fromEntries(T.champs.map(c => [c.id, reglage(c, v[c.id])]));
  if (r.secheresse === '') delete r.secheresse;
  if (T.pose === 'point') { r.x = X(v.x); r.y = Y(v.y); if (v.nom) r.nom = mots(v.nom, 60); }
  if (T.pose === 'ligne') { r.points = liste(v.points, 100).map(p => [X(p?.[0]), Y(p?.[1])]); if (r.points.length < 2) throw new Error(REFUS); }
  return r;
}
/** Rend un scénario propre, ou lève une erreur à montrer telle quelle. */
export function verifie(o, enfant = false) {
  objet(o); if (o.version !== VERSION) throw new Error(Number.isInteger(o.version) && o.version > VERSION ? 'Ce scénario vient d’une version plus récente de l’outil. Rechargez la page.' : REFUS);
  const lieu = objet(o.lieu), danger = objet(o.danger), r = danger.type === null ? null : risqueDe(danger.type), g = objet(danger.reglages || {}), D = defauts();
  if (!/^66\d{3}$/.test(lieu.commune) || (danger.type !== null && !r)) throw new Error(REFUS);
  let selection = null;
  if (lieu.selection) { const s = objet(lieu.selection); if (!['quartier', 'etablissement'].includes(s.type)) throw new Error(REFUS); selection = { type: s.type, nom: mots(s.nom, 60) || 'Sélection', ...(s.type === 'etablissement' ? { genre: mots(s.genre, 20) } : {}), x: X(s.x), y: Y(s.y) }; if (s.type === 'quartier') { const p = liste(s.poly, 800); if (p.length < 6 || p.length % 2) throw new Error(REFUS); selection.poly = p.map((v, i) => (i % 2 ? Y(v) : X(v))); } }
  const sec = objet(o.secours || {}), pop = objet(o.population || {}), lieux = v => liste(v, 50).map(q => { objet(q); return { nom: mots(q.nom, 80), ...(q.x !== undefined ? { x: X(q.x), y: Y(q.y) } : {}), ...(q.poly ? { poly: liste(q.poly, 800).map((w, i) => (i % 2 ? Y(w) : X(w))) } : {}), ...(/^66\d{3}$/.test(q.commune) ? { commune: q.commune } : {}), ...(q.genre ? { genre: mots(q.genre, 20) } : {}), ...(q.menace ? { menace: true } : {}), ...(q.ajoute ? { ajoute: true } : {}), ...(q.presents !== undefined ? { presents: Math.round(nombre(q.presents, 0, 20000)) } : {}), ...(q.places !== undefined ? { places: Math.round(nombre(q.places, 0, 20000)) } : {}) }; });
  return {
    version: VERSION, lieu: { commune: lieu.commune, selection },
    danger: { type: r?.id ?? null, reglages: r ? Object.fromEntries(r.champs.map(c => [c.id, reglage(c, g[c.id])])) : {}, departs: liste(danger.departs, 10).map(d => ({ x: X(d?.x), y: Y(d?.y), t: nombre(d.t ?? 0, 0, 5 * JOUR) })) },
    evenements: liste(o.evenements, 100).map(e => { objet(e); if (!Object.hasOwn(TYPES, String(e.type)) || !r || !TYPES[e.type].risques.includes(r.id)) throw new Error(REFUS); return { t: Math.round(nombre(e.t, 0, 5 * JOUR)), type: e.type, valeur: valeurDe(e.type, objet(e.valeur)) }; }).sort((a, b) => a.t - b.t),
    secours: { indisponibles: liste(sec.indisponibles, 60).map(n => mots(n, 80)), miseEnRoute: reglage(REGLAGES.miseEnRoute, sec.miseEnRoute),
      // point : où vont les secours ; appel : l'heure de l'appel, en secondes ; avion : l'appareil demandé à Nîmes. Absents tant que l'utilisateur ne les a pas choisis
      ...(sec.point ? { point: { x: X(objet(sec.point).x), y: Y(sec.point.y) } } : {}), ...(sec.appel !== undefined ? { appel: Math.round(nombre(sec.appel, 0, 5 * JOUR)) } : {}), ...(sec.avion ? { avion: { type: objet(sec.avion).type === 'dash' ? 'dash' : 'canadair', t: Math.round(nombre(sec.avion.t, 0, 5 * JOUR)) } } : {}) },
    population: { zones: lieux(pop.zones).filter(z => z.commune || z.poly), destinations: lieux(pop.destinations).filter(d => d.x !== undefined), ...Object.fromEntries(['saison', 'part', 'preparation', 'mode', 'marche', 'hauteur'].map(k => [k, reglage(REGLAGES[k], pop[k])])) },
    heureDebut: /^([01]\d|2[0-3]):[0-5]\d$/.test(o.heureDebut) ? o.heureDebut : D.heureDebut,
    parent: o.parent && !enfant ? verifie(o.parent, true) : null,
  };
}

// ── enregistrer : un fichier lisible, ou un lien ──
export const enFichier = (s = S) => JSON.stringify(copie(s), null, 1);
export function duFichier(texte) { let o; try { o = JSON.parse(texte); } catch { throw new Error(REFUS); } return verifie(o); }
const passe = async (octets, flux) => new Uint8Array(await new Response(new Blob([octets]).stream().pipeThrough(flux)).arrayBuffer());
/** Le scénario en texte court, pour la partie d'une adresse qui suit « # » : le navigateur ne l'envoie à aucun serveur. */
export async function enTexte(s = S) { const b = await passe(new TextEncoder().encode(JSON.stringify(s)), new CompressionStream('deflate-raw')); let t = ''; for (const c of b) t += String.fromCharCode(c); return btoa(t).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
export async function duTexte(t) {
  if (t.length > 200000) throw new Error(REFUS);
  let j; try { j = new TextDecoder().decode(await passe(Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)), new DecompressionStream('deflate-raw'))); } catch { throw new Error('Ce lien est incomplet. Demandez-le à nouveau, ou ouvrez le fichier du scénario.'); }
  return duFichier(j);
}
