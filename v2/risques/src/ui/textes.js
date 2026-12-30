// Les phrases du bilan et du verdict d'un projet. Rien ici ne touche à l'écran : on lit un résultat, on rend des mots.
import { nomType } from '../calcul/bilan.js';
import { heures } from '../simulation.js';
import { L, nomDuLieu } from '../lieu.js';

const NF = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 });
export const nombre = n => NF.format(n);
/** Un chiffre estimé s'arrondit : 6 732 habitants laisserait croire à un recensement. */
export const rond = n => { if (n < 1) return '0'; const p = n < 20 ? 1 : n < 200 ? 10 : n < 2000 ? 50 : n < 20000 ? 100 : 1000; return NF.format(Math.round(n / p) * p); };
const entre = (a, b) => (rond(a) === rond(b) ? rond(a) : `${rond(a)} à ${rond(b)}`);
export const dec = (n, c = 1) => n.toLocaleString('fr-FR', { minimumFractionDigits: c, maximumFractionDigits: c });
const loin = m => (m < 950 ? `${Math.max(10, Math.round(m / 10) * 10)} m` : `${dec(m / 1000)} km`);
const min = s => `${Math.max(1, Math.round(s / 60))} min`;
const gens = n => (n < 1 ? 'Aucun habitant' : `${rond(n)} habitants`);

/** Bilan d'une simulation, pour le lieu choisi (E.local, voir bilan_lieu.js) : { phrase, chiffres: [[valeur, quoi]], detail: [phrases], apart : ce qui se passe hors du lieu }. */
export function bilan(E) {
  const r = E.risque.id, attend = !!(E.bilan || E.seisme) && !E.local, T0 = E.bilan, B = attend || E.local?.erreur ? null : E.local, D = [], nom = B ? nomDuLieu() : E.commune.n, ou = L.selection ? `${nom} : ` : `À ${nom}, `; // « À le Brasilia » ne se dit pas
  let phrase = '', C = [], apart = '';
  if (attend) phrase = 'Décompte du lieu en cours…';
  else if (E.local?.erreur) phrase = 'Le décompte n’a pas pu se faire. Vérifiez la connexion, puis relancez.';
  else if (B && r === 'incendie') {
    const [a, b] = [B.prudent.ha, B.severe.ha].sort((x, y) => x - y);
    phrase = b < 1 ? `${ou}le feu n’arrive pas en ${heures(E.duree)}, sans intervention.` : `${ou}sans intervention, le feu parcourt ${entre(a, b)} hectares en ${heures(E.duree)}.`;
    C = [[entre(a, b) + ' ha', 'brûlés, estimation'], [rond(B.pop), 'habitants à moins de 100 m du feu, estimation'], [rond(B.bat), 'bâtiments à moins de 100 m du feu, estimation']];
    D.push(`Après une heure : ${rond(B.ha1)} ha. Flammes les plus hautes du scénario : ${rond(B.Lmax)} m.`);
    if (B.premier < Infinity) D.push(`Premier bâtiment habité à moins de 100 m du feu : ${heures(B.premier)} après le départ.`);
    D.push(B.Imax > 4000 ? 'Une partie du front dépasse 4 000 kW/m : on ne peut plus l’attaquer depuis le sol.' : 'Le front reste sous 4 000 kW/m : une attaque au sol reste en principe possible.');
    const h = Math.max(T0.prudent.ha, T0.severe.ha) - b; if (h >= 1) apart = `Hors de ce lieu, jusqu’à ${rond(h)} ha brûlés de plus, comptés à part.`;
  } else if (B && !E.seisme) {
    phrase = B.pop < 1 ? `${ou}aucun logement n’est dans l’eau dans ce scénario.` : `${ou}${gens(B.pop)} ont de l’eau chez eux.`;
    C = [[rond(B.pop), 'habitants dans l’eau, estimation'], [rond(B.popHaut), 'avec plus d’un mètre d’eau, estimation'], [(!B.km2 ? '0' : B.km2 < 0.005 ? '< 0,01' : dec(B.km2, B.km2 < 1 ? 2 : 1)) + ' km²', 'sous l’eau, calcul']];
    D.push(`Logements touchés : ${rond(B.log)}.`);
    if (E.suivi) D.push(`Débit de pointe retenu sur le plus grand cours d’eau : ${rond(E.suivi.q)} m³/s.`);
    if (E.demande.arrivee) D.push(`Première vague : ${E.demande.arrivee}.`);
    D.push(B.officiel ? `Sur tout le secteur calculé, comparé à la carte de l’État : ${Math.round(B.officiel.retrouve * 100)} % de sa zone retrouvée, ${Math.round(B.officiel.enTrop * 100)} % du calcul en dehors.` : 'Pas de carte de hauteurs d’eau de l’État à comparer ici. Cela ne veut pas dire qu’il n’y a pas de risque.');
    const h = T0.pop - B.pop; if (h >= 10) apart = `Hors de ce lieu, le même calcul compte environ ${rond(h)} habitants dans l’eau. Ils ne sont pas dans ces chiffres.`;
  } else if (E.seisme && B) {
    const G = [...E.seisme.communes].sort((a, b) => b.haut - a.haut), m = B;
    phrase = `${ou}l’intensité estimée est de ${dec(m.I)} : ${m.I < 5 ? 'secousse ressentie, sans dégâts' : m.I < 6 ? 'forte secousse, peu de dégâts' : m.I < 7 ? 'fissures, chutes de cheminées' : m.I < 8 ? 'dégâts sérieux aux maisons anciennes' : 'maisons anciennes détruites en partie'}.`;
    C = [[dec(m.I), 'intensité, à un demi-degré près'], [entre(m.bas, m.haut), 'logements inutilisables, estimation'], [entre(m.popBas, m.popHaut), 'habitants à reloger, estimation']];
    D.push('Communes les plus touchées : ' + G.slice(0, 6).map(c => `${c.nom} (${entre(c.bas, c.haut)} logements)`).join(', ') + '.');
  } else if (E.chantier) {
    const c = E.chantier, d = c.detour;
    phrase = c.regime !== 'ferme' ? `${c.voie} : ça passe, plus lentement.` : d ? `${c.voie} fermée : ${dec(Math.max(0, d.m - d.m0) / 1000)} km de détour.` : `${c.voie} fermée : aucun autre chemin.`;
    C = [[c.regime !== 'ferme' ? 'aucun' : d ? '+ ' + min(Math.max(0, d.s - d.s0)) : 'coupé', 'de détour'], [rond(c.hopital.cinq), 'habitants à plus de 5 min de détour vers l’hôpital'], [rond(c.hopital.isoles), 'habitants coupés']];
    D.push(`Longueur touchée : ${loin(c.longueur)}. Les bouchons, les bus et les livraisons ne sont pas comptés.`);
  }
  const R = E.routes;
  if (R?.erreur) D.push('Le réseau routier n’a pas pu être lu : les routes coupées manquent.');
  else if (R) D.push(R.troncons ? `Routes coupées : ${rond(R.km)} km${R.principales.length ? ', dont ' + R.principales.slice(0, 5).join(', ') : ''}. Dans tout le secteur calculé : ${gens(R.secours.isoles).toLowerCase()} sans accès pour les pompiers, ${rond(R.hopital.isoles)} sans accès à l’hôpital.` : 'Aucune route coupée.');
  const T = (B?.etablissements || []).filter(e => e.type !== 'epuration');
  if (T.length) D.push(`Établissements touchés (${T.length}) : ` + T.slice(0, 8).map(e => `${e.nom || nomType(e.type)}${e.h ? `, ${dec(e.h)} m d’eau` : ''}${!E.niveaux && e.t > 0 && e.t < Infinity ? `, à ${heures(e.t)}` : ''}`).join(' ; ') + (T.length > 8 ? '…' : '.'));
  if (E.D?.horsCarte > 100) D.push('Une partie du cadre est hors du département : le calcul s’arrête à cette limite.');
  if (r !== 'route') D.push('Habitants : estimation à partir des carreaux de 200 m de l’INSEE, sans les vacanciers ni les salariés.');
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
