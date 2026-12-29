// Les phrases du bilan et du verdict d'un projet. Rien ici ne touche à l'écran : on lit un résultat, on rend des mots.
import { nomType } from '../calcul/bilan.js';
import { heures } from '../simulation.js';

const NF = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 });
export const nombre = n => NF.format(n);
/** Un chiffre estimé s'arrondit : 6 732 habitants laisserait croire à un recensement. */
export const rond = n => { if (n < 1) return '0'; const p = n < 20 ? 1 : n < 200 ? 10 : n < 2000 ? 50 : n < 20000 ? 100 : 1000; return NF.format(Math.round(n / p) * p); };
const entre = (a, b) => (rond(a) === rond(b) ? rond(a) : `${rond(a)} à ${rond(b)}`);
export const dec = (n, c = 1) => n.toLocaleString('fr-FR', { minimumFractionDigits: c, maximumFractionDigits: c });
const loin = m => (m < 950 ? `${Math.max(10, Math.round(m / 10) * 10)} m` : `${dec(m / 1000)} km`);
const min = s => `${Math.max(1, Math.round(s / 60))} min`;
const gens = n => (n < 1 ? 'Aucun habitant' : `${rond(n)} habitants`);

/** Bilan d'une simulation : { phrase, chiffres: [[valeur, quoi]], detail: [phrases] }. */
export function bilan(E) {
  const r = E.risque.id, B = E.bilan, D = [];
  let phrase = '', C = [];
  if (B && r === 'incendie') {
    phrase = `Sans pompiers, le feu parcourt ${rond(B.ha)} hectares en ${heures(E.duree)}.`;
    C = [[rond(B.ha) + ' ha', 'brûlés'], [rond(B.pop), 'habitants à moins de 100 m du feu'], [rond(B.Lmax) + ' m', 'flammes les plus hautes']];
    D.push(`Selon l’hypothèse de végétation : de ${rond(Math.min(B.prudent.ha, B.severe.ha))} à ${rond(Math.max(B.prudent.ha, B.severe.ha))} ha. Après une heure : ${rond(B.ha1)} ha.`);
    D.push(B.Imax > 4000 ? 'Une partie du front dépasse 4 000 kW/m : on ne peut plus l’attaquer depuis le sol.' : 'Le front reste sous 4 000 kW/m : une attaque au sol reste en principe possible.');
  } else if (B) {
    phrase = B.pop < 1 ? 'Aucun logement n’est dans l’eau dans ce scénario.' : `${gens(B.pop)} ont de l’eau chez eux.`;
    C = [[rond(B.pop), 'habitants dans l’eau'], [rond(B.popHaut), 'avec plus d’un mètre d’eau'], [dec(B.km2) + ' km²', 'sous l’eau']];
    D.push(`Logements touchés : ${rond(B.log)}.`);
    if (E.suivi) D.push(`Débit de pointe retenu sur le plus grand cours d’eau : ${rond(E.suivi.q)} m³/s.`);
    if (E.demande.arrivee) D.push(`Première vague : ${E.demande.arrivee}.`);
    D.push(B.officiel ? `Comparé à la carte de l’État : ${Math.round(B.officiel.retrouve * 100)} % de sa zone retrouvée, ${Math.round(B.officiel.enTrop * 100)} % du calcul en dehors.` : 'L’État n’a pas de carte de hauteurs d’eau à comparer ici. Ça ne veut pas dire qu’il n’y a pas de risque.');
  } else if (E.seisme) {
    const L = [...E.seisme.communes].sort((a, b) => b.haut - a.haut), m = L.find(c => c.nom === E.commune.n) || L[0];
    if (m) {
      phrase = `À ${m.nom}, l’intensité estimée est de ${dec(m.I)} : ${m.I < 5 ? 'on le sent, sans dégâts' : m.I < 6 ? 'forte secousse, peu de dégâts' : m.I < 7 ? 'fissures, chutes de cheminées' : m.I < 8 ? 'dégâts sérieux aux maisons anciennes' : 'maisons anciennes détruites en partie'}.`;
      C = [[dec(m.I), 'intensité, à un demi-degré près'], [entre(m.bas, m.haut), 'logements inutilisables'], [entre(m.popBas, m.popHaut), 'habitants à reloger']];
      D.push('Communes les plus touchées : ' + L.slice(0, 6).map(c => `${c.nom} (${entre(c.bas, c.haut)} logements)`).join(', ') + '.');
    }
  } else if (E.chantier) {
    const c = E.chantier, d = c.detour;
    phrase = c.regime !== 'ferme' ? `${c.voie} : ça passe, plus lentement.` : d ? `${c.voie} fermée : ${dec(Math.max(0, d.m - d.m0) / 1000)} km de détour.` : `${c.voie} fermée : aucun autre chemin.`;
    C = [[c.regime !== 'ferme' ? 'aucun' : d ? '+ ' + min(Math.max(0, d.s - d.s0)) : 'coupé', 'de détour'], [rond(c.hopital.cinq), 'habitants à plus de 5 min de détour vers l’hôpital'], [rond(c.hopital.isoles), 'habitants coupés']];
    D.push(`Longueur touchée : ${loin(c.longueur)}. Les bouchons, les bus et les livraisons ne sont pas comptés.`);
  }
  const R = E.routes;
  if (R?.erreur) D.push('Le réseau routier n’a pas pu être lu : les routes coupées manquent.');
  else if (R) D.push(R.troncons ? `Routes coupées : ${rond(R.km)} km${R.principales.length ? ', dont ' + R.principales.slice(0, 5).join(', ') : ''}. ${gens(R.secours.isoles)} sans accès pour les pompiers, ${rond(R.hopital.isoles)} sans accès à l’hôpital.` : 'Aucune route coupée.');
  const T = new Map(); for (const e of B?.etablissements || []) if (e.type !== 'epuration') T.set(e.type, (T.get(e.type) || 0) + 1);
  if (T.size) D.push('Établissements touchés : ' + [...T].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([t, n]) => `${nomType(t).toLowerCase()} (${n})`).join(', ') + '.');
  if (E.D?.horsCarte > 100) D.push('Une partie du cadre est hors du département : le calcul s’arrête à cette limite.');
  if (r !== 'route') D.push('Habitants : estimation à partir des carreaux de 200 m de l’INSEE, sans les vacanciers ni les salariés.');
  return { phrase, chiffres: C, detail: D };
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
    L.push({ id: 'crue', icone: '🌊', nom: 'Crue', niveau: attend && n.crue < 3 ? null : n.crue, texte: t, voir: r ? 'crue' : null }); }
  if (R.mer && R.relief.bas < 25) {
    const t = h[1] > 0.1 ? `Tempête centennale : ${dec(h[1])} m d’eau sur le terrain.` : h[3] > 0.1 ? 'Sous l’eau seulement si la mer monte de plus de 2 m.' : `Terrain à ${Math.round(R.relief.bas)} m d’altitude, la mer à ${loin(R.mer.distance)}.`;
    L.push({ id: 'mer', icone: '🌬️', nom: 'Tempête en mer', niveau: n.mer, texte: t, voir: n.mer ? 'submersion' : null });
    L.push({ id: 'tsunami', icone: '🌀', nom: 'Tsunami', niveau: n.tsunami, texte: n.tsunami ? `À ${loin(R.mer.distance)} du rivage et à moins de 5 m d’altitude. Rare, mais prévois l’évacuation.` : 'Assez haut ou assez loin du rivage.', voir: n.tsunami ? 'tsunami' : null });
  } else L.push({ id: 'mer', icone: '🌬️', nom: 'Mer et tsunami', niveau: 0, texte: 'Trop loin ou trop haut pour la mer.', voir: null });
  { const t = f?.atteint ? `Un feu parti à ${loin(f.distance)} atteint le terrain en moins de 4 h${f.atteint === 2 ? '' : ', dans l’hypothèse sévère'}. Flammes : ${rond(f.L)} m.` : V.bois50 > 0.1 ? `${Math.round(V.bois50 * 100)} % de bois ou de garrigue à moins de 50 m.` : V.bois200 > 0 ? 'Un peu de végétation à moins de 200 m.' : 'Ni bois ni garrigue à moins de 200 m.';
    L.push({ id: 'incendie', icone: '🔥', nom: 'Incendie', niveau: f === undefined ? null : n.incendie, texte: t, voir: f ? 'incendie' : null }); }
  L.push({ id: 'seisme', icone: '🫨', nom: 'Séisme', niveau: n.seisme, texte: `Intensité ${dec(R.seisme['1428'])} si le séisme de 1428 revenait. Tout le département est concerné.`, voir: 'seisme' });
  { const pend = A?.pendant, t = !A ? 'Je regarde les routes.' : A.route === null || A.hopital === null || A.pompiers === null ? 'Aucune route reliée aux secours à moins de 800 m.' : `Pompiers à ${min(A.pompiers)}, hôpital à ${min(A.hopital)}.${A.coupe ? ' Accès coupé pendant une grande crue.' : pend && pend.hopital > A.hopital + 120 ? ` En crue, l’hôpital passe à ${min(pend.hopital)}.` : ''}`;
    L.push({ id: 'route', icone: '🚑', nom: 'Accès des secours', niveau: A ? n.route : null, texte: t, voir: A && A.route !== null ? 'route' : null }); }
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
