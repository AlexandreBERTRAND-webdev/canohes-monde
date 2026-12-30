// Ce que la page sait de l'évacuation : qui part, vers où, quand le redemander au travailleur (calcul/evacuation.js), et les phrases, les repères et les compteurs qu'on en tire.
// Un résultat r (R.A, R.B, ou `solo` tant qu'aucun danger n'est lancé) porte r.evac : la réponse du travailleur, plus { fictif } : aucun ordre donné, le calcul suppose un ordre au début.
// Tout est supposé : le comportement des gens, les voitures, les files. Aucune donnée ouverte ne permet de prévoir le trafic d'une évacuation ici.
import { S } from './scenario.js';
import { parInsee, rangDe, boiteDe } from './lieu.js';
import { fournit } from './reperes.js';
import { heures } from './simulation.js';
import { dangerEn } from './calcul/evacuation.js';
import { rond, entre } from './ui/textes.js';
import { preparees } from './preparees.js';
import { dedans } from '../../jeu/src/interface/donnees.js';
import { B } from './bus.js';

/** Le lieu sans danger lancé : on peut déjà demander combien de personnes, de voitures et de temps. */
export const solo = { scenario: null, routes: null, evac: null };
const EAU = ['crue', 'submersion', 'tsunami'];
/** Rien ne se calcule tant que personne n'a ouvert l'étape Population ni donné d'ordre. */
let voulu = false; export const veut = () => { voulu = true; };
export const aDesHeures = r => r !== solo && !r.niveaux && !['seisme', 'route'].includes(r.scenario.danger.type);
export const modeDe = sc => sc.population.mode || (sc.danger.type === 'tsunami' ? 'pied' : 'voiture');

// ── salles et campings ──
export const accueil = { salles: null, campings: null, panne: false }; let lecture = null;
export const lisAccueil = () => (lecture ||= preparees('accueil.json').then(d => { accueil.salles = d.salles.liste.filter(s => s.nom); accueil.campings = d.campings.liste; accueil.panne = false; }).catch(() => { accueil.panne = true; lecture = null; }).finally(() => B.emet('scenario', S)));

// ── le danger, heure par heure ──
/** L'heure où le danger atteint chaque case : { x0, y0, nx, ny, dx, t }, ou null. Sans heures (niveau de mer) : 0 là où l'eau vient. */
export function grilleDe(r) {
  if (r === solo || !r.D || !(r.feu || r.max)) return null; const source = r.feu || r.max; if (r.grilleDe === source) return r.grille; r.grilleDe = source;
  const { x0, y0, nx, ny, dx } = r.D; let t = r.feu?.t; if (!t) { t = Float32Array.from(r.max.ta); for (let k = 0; k < t.length; k++) if (r.plein[k]) t[k] = Infinity; else if (r.niveaux && t[k] < Infinity) t[k] = 0; }
  return (r.grille = { x0, y0, nx, ny, dx, t });
}
/** Heure où le danger est au lieu d'accueil ou à ses abords ; Infinity sinon. */
export const menaceSur = (r, p) => dangerEn(grilleDe(r), p.x, p.y, r.feu ? 300 : 50);

// ── qui part, vers où ──
const loinDe = (a, b) => Math.hypot(a.x - b.x, a.y - b.y), commune = c => ({ nom: c.n, commune: c.i });
/** Le danger atteint-il des logements de la commune ? undefined : pas encore compté. Avec un quartier choisi, le décompte ne porte que sur lui : on regarde alors si le danger entre dans la commune. */
function touche(r) {
  if (r === solo || r.seisme || r.chantier) return false; const source = r.feu || r.max; if (r.toucheDe === source) return r.touche; if (!r.local) return undefined;
  r.toucheDe = source; if (!r.scenario.lieu.selection && !r.local.erreur) return (r.touche = r.local.premier < Infinity);
  const g = grilleDe(r), c = parInsee(r.scenario.lieu.commune); for (let k = 0; k < g.t.length; k++) { if (g.t[k] === Infinity) continue; const x = g.x0 + ((k % g.nx) + 0.5) * g.dx, y = g.y0 + (((k / g.nx) | 0) + 0.5) * g.dx; if (c.contours.some((p, i) => { const b = c.boites[i]; return x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3] && dedans(x, y, p); })) return (r.touche = true); }
  return (r.touche = false);
}
/** Sans choix : les logements que le danger approche, sinon toute la commune. */
export const propose = r => { const c = parInsee(r.scenario.lieu.commune); return touche(r) ? [{ nom: `Zone menacée de ${c.n}`, commune: c.i, menace: true }] : [commune(c)]; };
export const zonesDe = r => (r.scenario.population.zones.length ? r.scenario.population.zones : propose(r));
const memeNom = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
/** L'heure de l'ordre et du contre-ordre de chaque zone, et les ordres qui ne visent aucune zone. */
export function ordres(r) {
  const Z = zonesDe(r), O = Z.map(() => ({ ordre: Infinity, abri: Infinity })), perdus = [];
  for (const e of r.scenario.evenements) {
    if (e.type !== 'ordre') continue; const pour = Z.map((z, i) => i).filter(i => !e.valeur.zone || memeNom(e.valeur.zone, Z[i].nom) || (Z.length === 1 && Z[i].commune && memeNom(e.valeur.zone, parInsee(Z[i].commune).n))); if (!pour.length) perdus.push(e);
    for (const i of pour) if (e.valeur.action === 'evacuer') O[i].ordre = Math.min(O[i].ordre, e.t); else if (O[i].ordre < Infinity) O[i].abri = Math.min(O[i].abri, e.t);
  }
  return { Z, O, perdus, donne: O.some(o => o.ordre < Infinity) };
}
const centreDe = z => (z.commune ? parInsee(z.commune) : z);
/** Sans choix : les deux salles les plus proches qui ne sont ni menacées, ni dans la zone qui part. */
export function lieuxProposes(r) {
  if (!accueil.salles) return []; const Z = zonesDe(r), c = centreDe(Z[0]), rangs = Z.filter(z => z.commune && !z.menace).map(z => rangDe(parInsee(z.commune)));
  return accueil.salles.filter(s => !rangs.includes(s.commune) && !Z.some(z => z.poly && loinDe(z, s) < 400) && menaceSur(r, s) === Infinity).sort((a, b) => loinDe(a, c) - loinDe(b, c)).slice(0, 2);
}
/** Les lieux d'accueil retenus, avec leurs places : [bas, haut], un nombre donné par la mairie, ou null. */
export function lieuxDe(r) {
  const D = r.scenario.population.destinations; if (!D.length) return lieuxProposes(r).map(s => ({ nom: s.nom, x: s.x, y: s.y, places: s.places, propose: true }));
  return D.map(d => ({ ...d, places: d.ajoute ? (d.places ? [d.places, d.places] : null) : accueil.salles?.find(s => s.nom === d.nom && loinDe(s, d) < 50)?.places || null }));
}
/** À pied, on va vers une hauteur, sauf si un lieu est choisi pour un feu ou sans danger. */
export const versHauteur = r => modeDe(r.scenario) === 'pied' && (EAU.includes(r.scenario.danger.type) || !r.scenario.population.destinations.length);

// ── demander ──
let numero = 0;
export const oublie = r => { r.cleEvac = ''; r.evac = null; };
/** Demande l'évacuation de ce résultat si quelque chose a changé. Attend que les routes coupées et les logements touchés soient connus. */
export function cherche(r, demande) {
  const sc = r.scenario; if (!sc || !parInsee(sc.lieu.commune)) return; if (!voulu && !sc.evenements.some(e => e.type === 'ordre')) return;
  if (!accueil.salles) { if (!accueil.panne) lisAccueil().then(() => { if (accueil.salles) cherche(r, demande); }); return; }
  const heuresVraies = aDesHeures(r), voulues = sc.evenements.filter(e => e.type === 'route');
  if (r !== solo && !(r.routes || r.chantier || (r.seisme && !voulues.length))) return;
  if (r !== solo && !r.seisme && !r.chantier && !r.local) return;
  const { Z, O, donne } = ordres(r), P = sc.population, pied = modeDe(sc) === 'pied', D = versHauteur(r) ? [] : lieuxDe(r), fictif = !donne || !heuresVraies;
  const cle = JSON.stringify([Z, D.map(d => [d.x, d.y]), fictif ? 0 : O.map(o => [String(o.ordre), String(o.abri)]), P.saison, P.part, P.preparation, pied, pied && [P.marche, P.hauteur], r === solo ? voulues : 0]); if (cle === r.cleEvac && r.routesEvac === r.routes && r.dangerEvac === (r.feu || r.max)) return;
  Object.assign(r, { cleEvac: cle, routesEvac: r.routes, dangerEvac: r.feu || r.max, noEvac: ++numero, fictif, evac: null, lieuxEvac: D, zonesEvac: Z, perdusEvac: ordres(r).perdus });
  const boites = Z.map(z => { if (z.commune) return boiteDe(parInsee(z.commune)); const X = z.poly.filter((_, i) => !(i % 2)), Y = z.poly.filter((_, i) => i % 2); return [Math.min(...X), Math.min(...Y), Math.max(...X), Math.max(...Y)]; }), boite = [0, 1, 2, 3].map(i => Math[i < 2 ? 'min' : 'max'](...boites.map(b => b[i])));
  const danger = new Set((r.base?.traces || []).map(t => t.e)), coupes = r.chantier ? (r.chantier.regime === 'ferme' ? r.chantier.traces.map(q => ({ e: q.e, t: -1, voulu: true })) : []) : (r.routes?.traces || []).map(q => ({ e: q.e, t: heuresVraies ? q.t : -1, voulu: !danger.has(q.e) }));
  demande({
    type: 'evacuation', pour: r.no || 0, no: r.noEvac, boite, mode: pied ? 'pied' : 'voiture', genre: r.feu ? 'feu' : 'eau', grille: grilleDe(r), sansHeures: !heuresVraies, duree: heuresVraies ? r.duree : 0,
    zones: Z.map((z, i) => ({ nom: z.nom, x: z.x, y: z.y, rang: z.commune ? rangDe(parInsee(z.commune)) : -1, poly: z.poly || null, menace: !!z.menace, seul: !!z.genre, camping: z.genre === 'camping', presents: presentsDe(z), ordre: fictif ? 0 : O[i].ordre, abri: fictif ? Infinity : O[i].abri })),
    cibles: D.map(d => ({ x: d.x, y: d.y })), campings: accueil.campings, saison: P.saison, part: P.part, preparation: P.preparation, marche: P.marche, hauteur: P.hauteur, coupes, points: r === solo ? voulues.map(e => ({ x: e.valeur.x, y: e.valeur.y, t: 0 })) : [],
  });
}
/** Les personnes ajoutées à la main ; un établissement sans effectif connu en compte 100, à remplacer. */
export const PAR_DEFAUT = 100;
export const presentsDe = z => z.presents ?? (z.genre && z.genre !== 'camping' ? PAR_DEFAUT : 0);
export function recoit(L, m) { for (const r of L) if (r && r.noEvac === m.no) r.evac = m; }

// ── ce qu'on en dit ──
const SANS = { statut: 'supposé', source: 'INSEE, votre part de départs, sans prévoir le trafic' };
const fr = rond; export const entre2 = (a, b) => entre(Math.min(a, b), Math.max(a, b));
export const fourchetteDe = (m, c, suite = '') => entre2(...['bas', 'haut'].map(h => m.sims[h + suite][c]));
export const bon = r => (r?.evac?.sims ? r.evac : null);
/** Les compteurs à l'heure t. Leur somme est toujours le nombre de ceux qui partent, aux arrondis près : le premier prend ce qui reste. */
export function compteurs(m, t) {
  const s = m.serie, n = s.t.length; let k = 0; if (t >= s.t[n - 1]) k = n - 1; else if (t > s.t[0]) k = Math.min(n - 1, Math.floor((t - s.t[0]) / 60));
  const total = Math.round(m.sims.retenu.partent), avant = t < s.t[0], reste = avant ? total : s.partir[k], a = avant ? 0 : reste + s.route[k] < 0.5 ? total : Math.min(total, Math.floor(s.arrives[k] + 1e-6)), route = avant ? 0 : reste < 0.5 ? total - a : Math.min(total - a, Math.round(s.route[k]));
  return { total, partir: total - a - route, route, arrives: a, bloques: avant ? 0 : Math.round(s.bloques[k]) };
}
/** Minutes entre la fin de l'évacuation et l'arrivée du danger aux premiers logements de la zone : [au pire, au mieux], ou null si le danger n'y vient pas. suite : « Avant » pour l'ordre avancé d'une heure. */
export const marge = (m, suite = '') => (m.premier < Infinity ? ['haut', 'bas'].map(h => m.premier - m.sims[h + suite].fin) : null);
const duree = s => heures(Math.abs(s)); export const dureeEntre = (a, b) => { const [x, y] = [a, b].sort((p, q) => p - q).map(heures); return x === y ? x : `${x} à ${y}`; };
export function phraseMarge(m, suite = '') {
  const q = marge(m, suite); if (!q) return 'Le danger n’atteint aucun logement de la zone.'; const [a, b] = q, M = Math.round;
  if (M(a / 60) >= 0 && M(b / 60) >= 0) return `Tous arrivés ${dureeEntre(a, b)} avant le danger.`;
  if (a < 0 && b < 0) return `Le danger arrive ${dureeEntre(-b, -a)} avant la fin de l’évacuation.`;
  return `De ${duree(b)} d’avance au mieux à ${duree(a)} de retard au pire.`;
}
/** Avancer l'ordre d'une heure : ce que ça change, ou pourquoi ça ne change rien. */
export function phraseAvance(r) {
  const m = bon(r); if (!m || r.fictif) return ''; if (r.chantier || m.premier === Infinity) return 'Le danger n’atteint pas la zone : avancer l’ordre finit plus tôt, sans marge à gagner.';
  const g = m.sims.retenu.fin - m.sims.retenuAvant.fin; if (m.debut <= 0) return 'L’ordre est déjà donné au début du scénario : la marge ne peut plus augmenter.';
  const moins = m.sims.retenu.bloques - m.sims.retenuAvant.bloques, tot = m.debut < 3600 ? ` L’ordre ne peut avancer que de ${heures(m.debut)} : il serait donné au début du scénario.` : '';
  if (g < 60) return `L’ordre avancé ne change pas la fin : ${m.sims.retenuAvant.bloques >= 1 ? 'des routes coupées bloquent toujours des gens' : 'la file à la sortie se vide à la même heure'}.${tot}`;
  return `Avec un ordre donné une heure plus tôt, l’évacuation finit ${heures(g)} plus tôt${moins >= 1 ? ` et ${fr(moins)} personnes de moins sont bloquées` : ''}.${tot}`;
}
/** Les trois choix, colonne par colonne : partir, partir une heure plus tôt, rester. Lignes : [texte, [trois valeurs]]. */
export function troisChoix(r) {
  const m = bon(r); if (!m) return []; const p = h => Math.min(100, Math.max(5, r.scenario.population.part + { bas: -15, retenu: 0, haut: 15 }[h])) / 100;
  const chez = s => entre2(...['bas', 'haut'].map(h => m.sims[h + s].surpris + m.exposes * (1 - p(h)))), un = (c, s) => fourchetteDe(m, c, s), fin = s => dureeEntre(...['bas', 'haut'].map(h => m.sims[h + s].fin - (s ? Math.max(0, m.debut - 3600) : m.debut)));
  return [['Personnes arrivées au bout', [un('arrives', ''), un('arrives', 'Avant'), '0']], ['Durée, de l’ordre au dernier arrivé', [fin(''), fin('Avant'), '']], ['Encore chez elles quand le danger y arrive', [chez(''), chez('Avant'), fr(m.exposes)]], ['En chemin, là où le danger passe', [un('rejoints', ''), un('rejoints', 'Avant'), '0']], ['Bloquées, sans chemin ouvert', [un('bloques', ''), un('bloques', 'Avant'), '0']]];
}
export const DECIDE = 'L’outil ne décide pas. L’évacuation n’est décidée qu’après validation par le commandant des opérations de secours (COS), puis par le maire ou le préfet.';
export const RESTER = { incendie: ['Pour un feu, se confiner dans une construction en dur reste la règle, l’évacuation l’exception.', 'officiel', 'support de formation des sapeurs-pompiers, feux de forêt, 2021'] };
/** Alertes sur les lieux d'accueil : trop petits, ou menacés. */
export function alertesLieux(r) {
  const m = bon(r), D = r?.lieuxEvac || [], X = []; if (versHauteur(r)) return X; const abord = grilleDe(r) && !r.niveaux;
  D.forEach((d, i) => {
    const t = menaceSur(r, d); if (t < Infinity) X.push(`${d.nom} est lui-même menacé${abord ? ` : le danger est à ses abords à ${heures(t)}` : ''}. Choisissez un autre lieu.`);
    const n = m?.sims.retenu.parLieu?.[i]; if (n >= 1 && d.places && n > d.places[1]) X.push(`${d.nom} est trop petit : ${fr(n)} personnes y arrivent, pour ${entre2(...d.places)} places ${d.ajoute ? 'selon vous' : 'théoriques'}.`);
  });
  return X;
}

// ── moments clés et bilan ──
fournit('evacuation', r => { const m = bon(r); if (!m || r.fictif) return []; const s = m.sims.retenu, X = []; if (s.arrives >= 1) X.push({ t: s.fin, nom: s.bloques >= 1 ? 'Derniers arrivés, d’autres restent bloqués' : 'Fin de l’évacuation', court: 'Fin évacuation', statut: 'supposé', source: `entre ${heures(m.sims.bas.fin)} et ${heures(m.sims.haut.fin)}, sans prévoir le trafic` }); return X; });
fournit('dernier', r => { const m = bon(r); return m && !r.fictif && m.dernier < Infinity ? [{ t: m.dernier, nom: 'Dernier départ possible', court: 'Dernier départ', statut: 'supposé', source: 'après, au moins 5 % des gens de la zone n’ont plus de sortie' }] : []; });
export const nomZones = r => (r.zonesEvac || zonesDe(r)).map(z => z.nom).join(', ');
/** Ce que le bilan et la fiche reprennent : [[texte, statut, source]]. */
export function lignes(r) {
  const m = bon(r), X = []; if (!m || r.fictif) return X; const s = m.sims.retenu, vers = versHauteur(r) ? `une hauteur de ${r.scenario.population.hauteur} m ou plus` : r.lieuxEvac.map(d => d.nom).join(', '), met = t => X.push([t, SANS.statut, SANS.source]);
  met(`Ordre d’évacuation à ${heures(m.debut)}, ${nomZones(r)}, ${m.mode === 'pied' ? 'à pied' : 'en voiture'}, vers ${vers} : ${fourchetteDe(m, 'partent')} personnes partent${m.mode === 'pied' ? '' : `, ${fourchetteDe(m, 'voitures')} voitures`}.`);
  met(`Derniers arrivés entre ${heures(m.sims.bas.fin)} et ${heures(m.sims.haut.fin)}. ${phraseMarge(m)}`);
  if (s.bloques >= 1) met(`${fourchetteDe(m, 'bloques')} personnes bloquées, sans chemin ouvert.`);
  if (s.rejoints >= 1) met(`${fourchetteDe(m, 'rejoints')} personnes sont en chemin là où le danger passe.`);
  met(phraseAvance(r)); for (const t of alertesLieux(r)) met(t); X.push([DECIDE, 'officiel', 'préfecture des Pyrénées-Orientales']);
  return X.filter(q => q[0]);
}
