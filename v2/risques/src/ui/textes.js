// Les phrases du bilan et du verdict d'un projet. Rien ici ne touche à l'écran : on lit un résultat, on rend des mots.
import { nomType } from '../calcul/bilan.js';
import { heures } from '../simulation.js';
import { L, nomDuLieu } from '../lieu.js';
import { longueurDe } from '../scenario.js';

const NF = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 });
export const nombre = n => NF.format(n);
/** Un chiffre estimé s'arrondit : 6 732 habitants laisserait croire à un recensement. */
/** Le nombre arrondi tel qu'on l'écrit : un écart se calcule sur ce que le lecteur voit. */
export const arrondi = n => { if (n < 1) return 0; const p = n < 20 ? 1 : n < 200 ? 10 : n < 2000 ? 50 : n < 20000 ? 100 : 1000; return Math.round(n / p) * p; };
export const rond = n => NF.format(arrondi(n));
export const entre = (a, b) => (rond(a) === rond(b) ? rond(a) : `${rond(a)} à ${rond(b)}`);
/** Une surface de feu s'écrit toujours en fourchette : les deux hypothèses de végétation. Si l'arrondi les confond, on arrondit moins ; si elles sont vraiment égales, on le dit. */
const pareil = (a, b) => rond(a) === rond(b) && Math.round(a) === Math.round(b);
const bornes = (a, b) => { const [x, y] = [a, b].sort((p, q) => p - q); return rond(x) !== rond(y) ? `${rond(x)} à ${rond(y)}` : pareil(x, y) ? rond(y) : `${NF.format(Math.round(x))} à ${NF.format(Math.round(y))}`; };
export const fourchette = (a, b) => bornes(a, b) + (pareil(a, b) && Math.max(a, b) >= 1 ? ' (les deux hypothèses)' : '');
export const dec = (n, c = 1) => n.toLocaleString('fr-FR', { minimumFractionDigits: c, maximumFractionDigits: c });
const loin = m => (m < 950 ? `${Math.max(10, Math.round(m / 10) * 10)} m` : `${dec(m / 1000)} km`);
const min = s => `${Math.max(1, Math.round(s / 60))} min`;
const gens = n => (n < 1 ? 'Aucun habitant' : `${rond(n)} habitants`);

// D'où viennent les chiffres (cahier des charges, partie 7). Chaque phrase qui porte un chiffre porte un de ces couples.
const CALCUL = ['estimé', 'calcul de l’outil'], GENS = ['estimé', 'INSEE, carreaux de 200 m'], BATI = ['estimé', 'calcul de l’outil, bâtiments IGN'], ROUTES = ['estimé', 'calcul de l’outil, routes IGN'];
/** Ce que l'utilisateur a supposé et qui change le feu : à lire avec le bilan, et à reprendre dans la fiche. [[texte, statut, source]] */
export function hypotheses(E) {
  if (!E.feu) return []; const s = E.scenario, H = ['supposé', 'votre hypothèse'], quand = t => (t ? `à partir de ${heures(t)}` : 'dès le début');
  return [
    ...s.evenements.filter(e => e.type === 'ligne').map(e => [`Hypothèse : une ligne d’arrêt de ${loin(longueurDe(e.valeur.points))} est tenue ${quand(e.t)}. Le feu ne la traverse pas. L’outil ne dit pas avec quels moyens.`, ...H]),
    ...(E.feu.sansFeu || []).map(n => [`Le départ de feu n° ${n + 1} ne prend pas : rien ne brûle assez à moins de 250 m.`, 'estimé', 'calcul de l’outil']),
  ];
}
/** Ce qui n'est pas compté dans le calcul du feu. Avec une ligne d'arrêt supposée tenue, « sans intervention » serait faux. */
export const sansQui = E => (E.scenario?.evenements.some(e => e.type === 'ligne') ? 'sans autre intervention que la ligne supposée' : 'sans intervention');
/** Heure par heure, depuis le début : [{ t, ha, pop, bat }], en texte et en fourchette. */
export const parHeure = B => (B?.prudent?.heures || []).map((h, i) => { const v = B.severe.heures[i], deux = c => entre(...[h[c], v[c]].sort((x, y) => x - y)); return { t: h.t, ha: bornes(h.ha, v.ha), pop: deux('pop'), bat: deux('bat') }; });
/** Bilan d'une simulation, pour le lieu choisi (E.local, voir bilan_lieu.js) : { phrase: [texte, statut, source], chiffres: [[valeur, quoi, statut, source]], detail: [[texte, statut, source]], apart : ce qui se passe hors du lieu, même forme, ou null }. Sans chiffre, ni statut ni source. */
export function bilan(E) {
  const r = E.risque.id, attend = !!(E.bilan || E.seisme) && !E.local, T0 = E.bilan, B = attend || E.local?.erreur ? null : E.local, D = [], nom = B ? nomDuLieu() : E.commune.n, ou = L.selection ? `${nom} : ` : `À ${nom}, `, dit = (t, q = []) => D.push([t, ...q]); // « À le Brasilia » ne se dit pas
  let phrase = [''], C = [], apart = null;
  if (attend) phrase = ['Décompte du lieu en cours…'];
  else if (E.local?.erreur) phrase = ['Le décompte n’a pas pu se faire : la connexion s’est coupée.'];
  else if (B && r === 'incendie') {
    const sans = sansQui(E), SANS = ['estimé', `calcul de l’outil, ${sans}`], P = B.prudent, V = B.severe, b = Math.max(P.ha, V.ha), deux = c => entre(...[P[c], V[c]].sort((x, y) => x - y));
    phrase = [b < 0.5 ? `${ou}le feu n’arrive pas en ${heures(E.duree)}, ${sans}.` : `${ou}${sans}, le feu parcourt ${bornes(P.ha, V.ha)} hectares en ${heures(E.duree)}${pareil(P.ha, V.ha) ? ', dans les deux hypothèses de végétation' : ''}.`, ...SANS];
    C = [[bornes(P.ha, V.ha) + ' ha', `brûlés, ${sans}${pareil(P.ha, V.ha) ? ', dans les deux hypothèses' : ''}`, ...CALCUL], [deux('pop'), 'habitants menacés : à moins de 100 m du feu', ...GENS], [deux('bat'), 'bâtiments menacés : à moins de 100 m du feu', ...BATI]];
    dit(`Flammes les plus hautes du scénario : ${rond(B.Lmax)} m.`, SANS);
    if (B.premier < Infinity) dit(`Premier bâtiment habité à moins de 100 m du feu : ${heures(B.premier)} après le début.`, BATI);
    dit(B.Imax > 4000 ? 'Une partie du front dépasse 4 000 kW/m : on ne peut plus l’attaquer depuis le sol.' : 'Le front reste sous 4 000 kW/m : une attaque au sol reste en principe possible.', CALCUL);
    dit('Les deux bouts de chaque fourchette sont l’hypothèse prudente et l’hypothèse sévère sur la végétation. Le vent réel peut faire sortir le feu de cette fourchette.');
    const h = [T0.prudent.ha - P.ha, T0.severe.ha - V.ha]; if (Math.max(...h) >= 1) apart = [`Hors de ce lieu, ${bornes(...h)} ha brûlés de plus, comptés à part.`, ...SANS];
  } else if (B && !E.seisme) {
    phrase = [B.pop < 1 ? `${ou}aucun logement n’est dans l’eau dans ce scénario.` : `${ou}${gens(B.pop)} ont de l’eau chez eux.`, ...GENS];
    C = [[rond(B.pop), 'habitants dans l’eau', ...GENS], [rond(B.popHaut), 'avec plus d’un mètre d’eau', ...GENS], [(!B.km2 ? '0' : B.km2 < 0.005 ? '< 0,01' : dec(B.km2, B.km2 < 1 ? 2 : 1)) + ' km²', 'sous l’eau', ...CALCUL]];
    dit(`Logements touchés : ${rond(B.log)}.`, GENS);
    if (E.suivi) dit(`Débit de pointe retenu sur le plus grand cours d’eau : ${rond(E.suivi.q)} m³/s.`, E.demande.tri === '01_02MOY' && E.demande.debits ? ['officiel', 'rapport du TRI, 2014, ajusté à la surface du bassin'] : ['supposé', 'loi régionale de débit']);
    if (E.demande.arrivee) dit(`Première vague : ${E.demande.arrivee}.`, ['supposé', 'études publiées']);
    if (B.officiel) dit(`Sur tout le secteur calculé, comparé à la carte de l’État : ${Math.round(B.officiel.retrouve * 100)} % de sa zone retrouvée, ${Math.round(B.officiel.enTrop * 100)} % du calcul en dehors.`, ['estimé', 'calcul de l’outil et carte officielle du TRI']); else dit('Pas de carte de hauteurs d’eau de l’État à comparer ici. Cela ne veut pas dire qu’il n’y a pas de risque.');
    const h = T0.pop - B.pop; if (h >= 10) apart = [`Hors de ce lieu, le même calcul compte environ ${rond(h)} habitants dans l’eau. Ils ne sont pas dans ces chiffres.`, ...GENS];
  } else if (E.seisme && B) {
    const G = [...E.seisme.communes].sort((a, b) => b.haut - a.haut), m = B, METHODE = ['estimé', 'méthode RISK-UE du BRGM, logements INSEE'];
    phrase = [`${ou}l’intensité estimée est de ${dec(m.I)} : ${m.I < 5 ? 'secousse ressentie, sans dégâts' : m.I < 6 ? 'forte secousse, peu de dégâts' : m.I < 7 ? 'fissures, chutes de cheminées' : m.I < 8 ? 'dégâts sérieux aux maisons anciennes' : 'maisons anciennes détruites en partie'}.`, ...CALCUL];
    C = [[dec(m.I), 'intensité, à un demi-degré près', ...CALCUL], [entre(m.bas, m.haut), 'logements inutilisables', ...METHODE], [entre(m.popBas, m.popHaut), 'habitants à reloger', ...METHODE]];
    dit('Communes les plus touchées : ' + G.slice(0, 6).map(c => `${c.nom} (${entre(c.bas, c.haut)} logements)`).join(', ') + '.', METHODE);
  } else if (E.chantier) {
    const c = E.chantier, d = c.detour, TRAJET = ['estimé', 'routes IGN, sans circulation'];
    phrase = [c.regime !== 'ferme' ? `${c.voie} : ça passe, plus lentement.` : d ? `${c.voie} fermée : ${dec(Math.max(0, d.m - d.m0) / 1000)} km de détour.` : `${c.voie} fermée : aucun autre chemin.`, ...TRAJET];
    C = [[c.regime !== 'ferme' ? 'aucun' : d ? '+ ' + min(Math.max(0, d.s - d.s0)) : 'coupé', 'de détour', ...TRAJET], [rond(c.hopital.cinq), 'habitants à plus de 5 min de détour vers l’hôpital', ...GENS], [rond(c.hopital.isoles), 'habitants coupés', ...GENS]];
    dit(`Longueur touchée : ${loin(c.longueur)}. Les bouchons, les bus et les livraisons ne sont pas comptés.`, ['mesuré', 'routes IGN']);
  }
  const R = E.routes;
  if (R && !R.erreur) dit(R.troncons ? `Routes coupées : ${R.km < 20 ? loin(R.km * 1000) : rond(R.km) + ' km'}${R.principales.length ? ', dont ' + R.principales.slice(0, 5).join(', ') : ''}. Dans tout le secteur calculé : ${gens(R.secours.isoles).toLowerCase()} sans accès pour les pompiers, ${rond(R.hopital.isoles)} sans accès à l’hôpital.` : 'Aucune route coupée.', ROUTES);
  const T = (B?.etablissements || []).filter(e => e.type !== 'epuration');
  if (T.length) dit(`Établissements touchés (${T.length}) : ` + T.slice(0, 8).map(e => `${e.nom || nomType(e.type)}${e.h ? `, ${dec(e.h)} m d’eau` : ''}${!E.niveaux && e.t > 0 && e.t < Infinity ? `, à ${heures(e.t)}` : ''}`).join(' ; ') + (T.length > 8 ? '…' : '.'), ['estimé', 'calcul de l’outil, établissements IGN']);
  if (E.D?.horsCarte > 100) dit('Une partie du cadre est hors du département : le calcul s’arrête à cette limite.');
  if (r !== 'route') dit('Les vacanciers et les salariés ne sont pas dans le nombre d’habitants.');
  return { phrase, chiffres: C, detail: D, apart };
}

export const NIVEAUX = ['Rien repéré', 'Faible', 'Moyen', 'Fort'];
const HAUTEUR = ['', 'moins de 0,5 m', '0,5 à 1 m', '1 à 2 m', 'plus de 2 m'];
/** Les lignes du verdict d'un projet : [{ id, icone, nom, niveau (0 à 3 ou null : calcul en cours), texte, voir }]. */
export function verdict(P) {
  const R = P.R, n = P.niveaux, L = [];
  if (!R || !n) return L;
  const O = R.officiel.classes, r = R.riviere, h = R.mer?.h, f = R.feu, V = R.vegetation, A = R.acces;
  { let t;
    if (R.crue?.h > 0.1) t = `Dans une grande crue, jusqu’à ${dec(R.crue.h)} m d’eau sur le terrain.`;
    else if (O['01_01FOR'] || O['01_02MOY']) t = `Zone inondable de l’État : ${HAUTEUR[O['01_02MOY'] || O['01_01FOR']]} d’eau en grande crue${O['01_01FOR'] ? ', et déjà de l’eau dans une crue fréquente' : ''}.`;
    else if (O['01_04FAI']) t = 'Sous l’eau seulement dans la crue extrême de l’État.';
    else if (r && r.distance <= 500 && r.au < 5) t = `Cours d’eau à ${loin(r.distance)}, ${r.au < 1 ? 'au même niveau' : Math.round(r.au) + ' m plus bas'}.`;
    else t = r ? `Le cours d’eau le plus proche est à ${loin(r.distance)}, ${Math.max(0, Math.round(r.au))} m plus bas.` : 'Aucun cours d’eau important à moins de 1,5 km.';
    const attend = !R.crue && !R.crueInutile;
    L.push({ id: 'crue', nom: 'Crue', niveau: attend && n.crue < 3 ? null : n.crue, texte: t, voir: r ? 'crue' : null }); }
  if (R.mer && R.relief.bas < 25) {
    const t = h[1] > 0.1 ? `Tempête centennale : ${dec(h[1])} m d’eau sur le terrain.` : h[3] > 0.1 ? 'Sous l’eau seulement si la mer monte de plus de 2 m.' : `Terrain à ${Math.round(R.relief.bas)} m d’altitude, la mer à ${loin(R.mer.distance)}.`;
    L.push({ id: 'mer', nom: 'Submersion marine', niveau: n.mer, texte: t, voir: n.mer ? 'submersion' : null });
    L.push({ id: 'tsunami', nom: 'Tsunami', niveau: n.tsunami, texte: n.tsunami ? `À ${loin(R.mer.distance)} du rivage et à moins de 5 m d’altitude. Rare, mais l’évacuation est à prévoir.` : 'Assez haut ou assez loin du rivage.', voir: n.tsunami ? 'tsunami' : null });
  } else L.push({ id: 'mer', nom: 'Mer et tsunami', niveau: 0, texte: 'Trop loin ou trop haut pour la mer.', voir: null });
  { const t = f?.atteint ? `Un feu parti à ${loin(f.distance)} atteint le terrain en moins de 4 h${f.atteint === 2 ? '' : ', dans l’hypothèse sévère'}. Flammes : ${rond(f.L)} m.` : V.bois50 > 0.1 ? `${Math.round(V.bois50 * 100)} % de bois ou de garrigue à moins de 50 m.` : V.bois200 > 0 ? 'Un peu de végétation à moins de 200 m.' : 'Ni bois ni garrigue à moins de 200 m.';
    L.push({ id: 'incendie', nom: 'Incendie', niveau: f === undefined ? null : n.incendie, texte: t, voir: f ? 'incendie' : null }); }
  L.push({ id: 'seisme', nom: 'Séisme', niveau: n.seisme, texte: `Intensité ${dec(R.seisme['1428'])} si le séisme de 1428 revenait. Tout le département est concerné.`, voir: 'seisme' });
  { const pend = A?.pendant, t = !A ? 'Lecture des routes en cours.' : A.route === null || A.hopital === null || A.pompiers === null ? 'Aucune route reliée aux secours à moins de 800 m.' : `Pompiers à ${min(A.pompiers)}, hôpital à ${min(A.hopital)}.${A.coupe ? ' Accès coupé pendant une grande crue.' : pend && pend.hopital > A.hopital + 120 ? ` En crue, l’hôpital passe à ${min(pend.hopital)}.` : ''}`;
    L.push({ id: 'route', nom: 'Accès des secours', niveau: A ? n.route : null, texte: t, voir: A && A.route !== null ? 'route' : null }); }
  return L;
}
/** Une phrase d'ensemble, et ce que ça change pour ce type de projet. */
export function synthese(P, lignes, type) {
  const forts = lignes.filter(l => l.niveau === 3).map(l => l.nom.toLowerCase()), moyens = lignes.filter(l => l.niveau === 2).map(l => l.nom.toLowerCase()), liste = L => (L.length > 1 ? L.slice(0, -1).join(', ') + ' et ' + L.at(-1) : L[0]);
  const t = forts.length ? `Exposition forte : ${liste(forts)}.` : moyens.length ? `Exposition moyenne : ${liste(moyens)}.` : 'Rien de marquant dans les données.', C = [];
  if (P.R.relief.eau) C.push('Une partie du projet est dans l’eau.');
  if (P.R.relief.pente > 0.2) C.push(`Terrain en pente : ${Math.round(P.R.relief.pente * 100)} %.`);
  if (type.sensible && (forts.length || moyens.length)) C.push('Ce projet accueille du public : il faut un plan d’évacuation, et la mairie peut le refuser ici.');
  return { niveau: forts.length ? 3 : moyens.length ? 2 : 0, texte: t, conseils: C };
}
