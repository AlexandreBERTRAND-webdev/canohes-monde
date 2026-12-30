// Ce que la page sait de l'arrivée des secours : quoi demander au travailleur (calcul/secours.js), quand le redemander, et les phrases, les repères et les positions qu'on en tire.
// Un résultat r (R.A, R.B, ou `solo` tant qu'aucun danger n'est lancé) porte r.secours : { depart, x, y, centres: [{ nom, s, t, m, fin, reste, refaits, trace: { p, h } }], libre, cause } ou { aucun } ou { erreur }.
import { S } from './scenario.js';
import { L } from './lieu.js';
import { D as FOND, communeEn, dedans } from '../../jeu/src/interface/donnees.js';
import { fournit, titreDans } from './reperes.js';
import { heures } from './simulation.js';
import { fourchette, vol, AVIONS } from './calcul/secours.js';

/** Le lieu sans danger lancé : on peut déjà demander une arrivée. */
export const solo = { scenario: null, routes: null, secours: null };
const EAU = ['crue', 'submersion', 'tsunami'];

/** Où vont les secours : le point choisi, le départ du feu, la sélection, sinon la mairie. genre : point, feu ou lieu. */
export function destination(sc = S) {
  const p = sc.secours.point; if (p) return { x: p.x, y: p.y, nom: 'le point choisi', genre: 'point' };
  const d = sc.danger.departs[0]; if (sc.danger.type === 'incendie' && d) return { x: d.x, y: d.y, nom: 'le départ du feu', genre: 'feu' };
  if (L.selection) return { x: L.selection.x, y: L.selection.y, nom: L.selection.nom, genre: 'lieu' };
  return L.commune ? { x: L.commune.x, y: L.commune.y, nom: `la mairie de ${L.commune.n}`, genre: 'lieu' } : null;
}
/** L'heure de l'appel, en secondes, et pourquoi. Sans choix : le début, ou la première maison dans l'eau. */
export function appel(r) {
  const v = r.scenario.secours.appel; if (r.niveaux || r.scenario.danger.type === 'seisme') return { t: 0, mot: '' };
  if (v !== undefined) return { t: v, mot: 'heure choisie' };
  const e = EAU.includes(r.scenario.danger.type) && r.local?.premier; return e > 0 && e < Infinity ? { t: e, mot: 'premier logement dans l’eau' } : { t: 0, mot: 'début du scénario' };
}

// ── demander ──
let numero = 0;
/** Redemande après un raté. */
export const oublie = r => { r.cleSecours = ''; r.secours = null; };
/** Demande l'arrivée pour ce résultat si quelque chose a changé depuis la dernière fois. Attend que les routes coupées soient connues : un délai donné trop tôt serait faux. */
export function cherche(r, demande) {
  const sc = r.scenario, d = sc && destination(sc), voulues = sc?.evenements.filter(e => e.type === 'route') || []; if (!d) return;
  if (r !== solo && !(r.routes || r.chantier || (r.seisme && !voulues.length))) return;
  if (r !== solo && EAU.includes(sc.danger.type) && !r.niveaux && sc.secours.appel === undefined && !r.local) return;
  const a = appel(r).t, cle = JSON.stringify([d.x, d.y, a, sc.secours.miseEnRoute, sc.secours.indisponibles, r === solo ? voulues : 0]); if (cle === r.cleSecours && r.routesSecours === r.routes) return;
  r.cleSecours = cle; r.routesSecours = r.routes; r.noSecours = ++numero;
  const danger = new Set((r.base?.traces || []).map(t => t.e)), t = q => (r.niveaux ? -1 : q); // un niveau de mer n'a pas d'heure : ses routes sont fermées d'emblée
  const coupes = r.chantier ? (r.chantier.regime === 'ferme' ? r.chantier.traces.map(q => ({ e: q.e, t: -1, voulu: true })) : []) : (r.routes?.traces || []).map(q => ({ e: q.e, t: t(q.t), voulu: !danger.has(q.e) }));
  demande({ type: 'secours', pour: r.no, no: r.noSecours, x: d.x, y: d.y, appel: a, miseEnRoute: sc.secours.miseEnRoute, indisponibles: sc.secours.indisponibles, feu: sc.danger.type === 'incendie', coupes, points: r === solo ? voulues.map(e => ({ x: e.valeur.x, y: e.valeur.y, t: e.t })) : [] });
}
export function recoit(L, m) { for (const r of L) if (r && r.noSecours === m.no) r.secours = m; }

// ── ce qu'on en dit ──
export const plage = ([a, b]) => (a === b ? `${a} min` : `${a} à ${b} min`);
/** Le détail d'un centre, en minutes entières qui s'additionnent. */
export const detail = (r, c) => fourchette(c.s, r.scenario.secours.miseEnRoute);
const loin = m => (m < 950 ? `${Math.max(10, Math.round(m / 10) * 10)} m` : `${(m / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} km`);
/** Où le véhicule s'arrête, si ce n'est pas au point demandé. */
export function arret(r, c) {
  if (c.fin === 'contact') return `Il s’arrête devant le feu, à ${loin(c.reste)} du point demandé.`;
  if (c.fin === 'bord') return `La route vers le point est coupée : il s’arrête au plus près, à ${loin(c.reste)}.`;
  return c.reste > 100 ? `La route la plus proche s’arrête à ${loin(c.reste)} du point demandé.` : '';
}
/** Ce que les routes coupées ont changé, avec la raison ; null si rien. */
export function raison(r) {
  const q = r.secours, c = q?.centres?.[0]; if (!q?.libre) return null;
  const quand = e => (r.niveaux || e.t <= 0 ? '' : ` à ${heures(e.t)}`), refait = c?.refaits?.[0];
  if (!c) return q.cause ? `${q.cause.nom} est coupée${quand(q.cause)} : aucun centre n’atteint plus ce point par la route.` : null;
  if (!q.cause && !refait) return null;
  const k = q.cause || refait, plus = Math.round((c.s - q.libre.s) / 60), ecart = plus >= 1 ? `${plus} min de plus que ${c.nom === q.libre.nom ? 'par la route la plus courte' : `${q.libre.nom} par la route libre`}` : 'moins d’une minute d’écart';
  return `${k.nom} est coupée${quand(k)}. ${c.nom === q.libre.nom ? `${c.nom} prend un autre chemin` : `${c.nom} arrive avant ${q.libre.nom}`} : ${ecart}.${refait ? ' Le véhicule était déjà en route : il a dû changer de chemin.' : ''}`;
}
/** Où en est un véhicule à l'heure t : { x, y, etat: 'centre' | 'route' | 'place', a: cap }. */
export function position(r, c, t) {
  const { p, h } = c.trace, n = h.length; if (!n) return null;
  if (t <= r.secours.depart) return { x: p[0], y: p[1], etat: 'centre' }; if (t >= h[n - 1]) return { x: p[2 * n - 2], y: p[2 * n - 1], etat: 'place' };
  let a = 0, b = n - 1; while (b - a > 1) { const m = (a + b) >> 1; if (h[m] <= t) a = m; else b = m; }
  const u = (t - h[a]) / (h[b] - h[a] || 1); return { x: p[2 * a] + (p[2 * b] - p[2 * a]) * u, y: p[2 * a + 1] + (p[2 * b + 1] - p[2 * a + 1]) * u, etat: 'route' };
}

// ── renforts ──
const HA = 100;
/** L'heure où les moyens locaux ne suffisent probablement plus : 100 hectares, ou un hectare dans une deuxième commune. { t, pourquoi } ou null. */
export function renforts(r) {
  if (!r?.feu) return null; if (r.renfortsDe === r.feu) return r.renforts;
  const { D, feu } = r, parHa = 1e4 / (D.dx * D.dx), O = []; for (let k = 0; k < feu.t.length; k++) if (feu.t[k] < Infinity) O.push(k); O.sort((a, b) => feu.t[a] - feu.t[b]);
  const n = Math.ceil(HA * parHa), dans = (c, x, y) => c.contours.some((p, i) => { const b = c.boites[i]; return x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3] && dedans(x, y, p); });
  let q = O.length >= n ? { t: feu.t[O[n - 1]], pourquoi: 'le feu dépasse la centaine d’hectares' } : null, premiere = null; const autres = new Map();
  if (FOND.communes.length) for (const k of O.slice(0, n)) {
    const x = D.x0 + ((k % D.nx) + 0.5) * D.dx, y = D.y0 + (((k / D.nx) | 0) + 0.5) * D.dx; if (premiere && dans(premiere, x, y)) continue; const c = communeEn(x, y); if (!c) continue; if (!premiere) { premiere = c; continue; }
    const m = (autres.get(c) || 0) + 1; autres.set(c, m); if (m >= parHa) { if (!q || feu.t[k] < q.t) q = { t: feu.t[k], pourquoi: `le feu touche une deuxième commune, ${c.n}` }; break; }
  }
  r.renfortsDe = r.feu; return (r.renforts = q);
}
export const RENFORTS = 'Moyens locaux probablement saturés, renforts nécessaires', SOURCE_RENFORTS = 'schéma d’analyse des risques du SDIS 66, 2023-2028 : une centaine d’hectares';

// ── appareil bombardier d'eau venu de Nîmes ──
/** { nom, s, m, t0, t } ou null : temps de vol seul jusqu'au point des secours. */
export function appareil(sc = S) { const v = sc.secours.avion, d = v && destination(sc); if (!d) return null; const q = vol(v.type, d.x, d.y); return { nom: AVIONS[v.type].nom, kmh: AVIONS[v.type].kmh, ...q, x: d.x, y: d.y, t0: v.t, t: v.t + q.s }; }

// ── moments clés de la frise ──
const aDesHeures = r => !r.niveaux && r.scenario.danger.type !== 'seisme';
fournit('secours', r => { const c = r.secours?.centres?.[0]; if (!c || !aDesHeures(r)) return []; const f = detail(r, c); return [{ t: c.t, nom: `Secours possibles sur place : ${c.nom}`, court: `Secours : ${c.nom.replace(/ \(.*\)$/, '')}`, statut: 'supposé', source: `${f.appel} min d’appel, ${f.miseEnRoute} min de mise en route, ${plage(f.route)} de route` }]; });
fournit('renforts', r => { const q = renforts(r); return q ? [{ t: q.t, nom: `${RENFORTS} : ${q.pourquoi}`, court: 'Renforts nécessaires', statut: 'supposé', source: SOURCE_RENFORTS }] : []; });
fournit('appareil', r => { const q = aDesHeures(r) && appareil(r.scenario); return q ? [{ t: q.t, nom: `${q.nom} venu de Nîmes, temps de vol seul`, court: `${q.nom} : vol seul`, statut: 'supposé', source: `${Math.round(q.m / 1000)} km à ${q.kmh} km/h, sans décision, ni décollage, ni remplissage` }] : []; });

// ── ce que le bilan et la fiche reprennent : [[texte, statut, source]] ──
export const AUCUN = { route: 'Aucune rue à moins de 3 km de ce point.', centre: 'Aucun centre disponible n’atteint ce point par la route.', coupe: 'Les routes coupées empêchent tous les centres d’approcher.' };
export const MOYENNE = ['Moyenne du département en 2023 : 11 min 38 s entre l’alerte du centre et l’arrivée, 14 min 43 s pour un incendie.', 'officiel', 'ministère de l’Intérieur, statistiques des services d’incendie et de secours'];
/** Les détours des routes que l'utilisateur a coupées. */
export function lignesDetours(r) {
  const V = r.scenario.evenements.filter(e => e.type === 'route');
  return (r.routes?.detours || []).flatMap((d, i) => {
    if (!d) return []; const e = V[i], nom = e ? titreDans(r, e).replace('Route coupée : ', '') : 'Route', km = m => `${(m / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} km`, g = d.isoles < 0.5 ? 'Aucun habitant isolé par cette coupure.' : d.isoles < 1.5 ? 'Environ 1 habitant isolé par cette coupure.' : `Environ ${(d.isoles < 20 ? Math.round(d.isoles) : Math.round(d.isoles / 10) * 10).toLocaleString('fr-FR')} habitants isolés par cette coupure.`;
    return [[`${nom} coupée${r.niveaux || !d.t ? '' : ` à ${heures(d.t)}`} : ${d.sansIssue ? 'aucun autre chemin ouvert à cette heure' : `détour de ${km(d.m)} au lieu de ${km(d.m0)}, ${Math.max(1, Math.round((d.s - d.s0) / 60))} min de plus`}. ${g}`, 'estimé', 'routes IGN sans circulation, INSEE']];
  });
}
export function lignes(r) {
  const X = [], q = r?.secours, c = q?.centres?.[0], s = r?.scenario?.secours; if (!q || q.erreur) return X;
  const vers = destination(r.scenario).nom;
  if (q.aucun) X.push([`Secours vers ${vers} : ${AUCUN[q.aucun].toLowerCase()}`, 'estimé', 'routes IGN et centres du SDIS 66']);
  if (c) { const f = detail(r, c); X.push([`Premier centre possible vers ${vers} : ${c.nom}, ${plage(f.total)} après l’appel (${f.appel} min d’appel, ${f.miseEnRoute} min de mise en route, ${plage(f.route)} de route). ${arret(r, c)}`.trim(), 'supposé', 'SDIS 66, routes IGN, véhicule léger sans circulation']); }
  const pourquoi = raison(r); if (pourquoi) X.push([pourquoi, 'estimé', 'routes IGN']);
  X.push([`Vos choix : mise en route de ${s.miseEnRoute} min ; ${s.indisponibles.length ? `centres indisponibles : ${s.indisponibles.join(', ')}` : 'tous les centres disponibles'}.`, 'supposé', 'vos réglages']);
  X.push(...lignesDetours(r));
  const n = renforts(r); if (n) X.push([`À ${heures(n.t)}, ${n.pourquoi}. ${RENFORTS}.`, 'supposé', SOURCE_RENFORTS]);
  const v = aDesHeures(r) && appareil(r.scenario); if (v) X.push([`${v.nom} demandé à ${heures(v.t0)} : ${Math.round(v.s / 60)} min de vol seul depuis Nîmes, sans effet sur le feu calculé.`, 'supposé', `${Math.round(v.m / 1000)} km à ${v.kmh} km/h`]);
  return X;
}
