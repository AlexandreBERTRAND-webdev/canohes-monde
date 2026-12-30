// Les scénarios proposés, leurs réglages, leurs sources et ce qu'il ne faut pas en conclure. Un seul endroit pour tout ce qui s'affiche comme texte scientifique.
import { MER_CRUE } from '../calcul/scenario_eau.js';

/** Un seul avertissement, partout le même : écran, fiche, vidéo. */
export const AVERTISSEMENT = 'Simulation pour l’étude et l’exercice. Ce n’est ni une alerte, ni une prévision, ni un document réglementaire. En cas de danger réel, suivez les consignes du maire et du préfet et appelez le 18 ou le 112.';
export const COURT = 'Simulation. Ni alerte, ni prévision. Danger réel : 18 ou 112.';
/** Débits du scénario moyen de l'État par bassin : pointe (m³/s) et surface (km²). */
export const TETE = { 1: { q: 2300, s: 1047 }, 2: { q: 3600, s: 1300 }, 3: { q: 3600, s: 700 }, 4: { q: 1000, s: 150 } };
const S = (t, u) => ({ t, u });
const SRC = {
  tri: S('Cartes des risques d’inondation (TRI Perpignan Saint-Cyprien), Géorisques', 'https://www.georisques.gouv.fr/'),
  triR: S('Rapport du TRI, 2014', 'https://www.rhone-mediterranee.eaufrance.fr/sites/sierm/files/content/2018-08/TRI_PERPIGNAN_RAPPORT.pdf'),
  ign: S('Relief LiDAR HD, BD TOPO, BD Forêt, OCS GE : IGN, Licence Ouverte 2.0', 'https://geoservices.ign.fr/'),
  bates: S('Bates, Horritt et Fewtrell (2010), écoulement en deux dimensions', 'https://doi.org/10.1016/j.jhydrol.2010.03.027'),
  roth: S('Rothermel (1972), Andrews (2018), propagation du feu', 'https://www.fs.usda.gov/research/treesearch/55928'),
  sb: S('Scott et Burgan (2005), modèles de combustible', 'https://www.fs.usda.gov/research/treesearch/9521'),
  baumont: S('Baumont et al. (2018), intensité des séismes en France', 'https://doi.org/10.1007/s10518-018-0344-6'),
  brgm: S('Méthode RISK-UE reprise par le BRGM, rapport RP-69806-FR', 'https://infoterre.brgm.fr/'),
  emod: S('Profondeurs marines : EMODnet Bathymetry', 'https://emodnet.ec.europa.eu/en/bathymetry'),
  audusse: S('Audusse et al. (2004), équations de Saint-Venant complètes', 'https://doi.org/10.1137/S1064827503431090'),
  insee: S('Population 2023 et carreaux de 200 m (2021), INSEE', 'https://www.insee.fr/'),
  ztae: S('Zone à évacuer officielle en cas de tsunami, carte de l’université Paul-Valéry Montpellier 3', 'https://um3.maps.arcgis.com/apps/webappviewer/index.html?id=e4e6a3ffc8a647b7ab3742dd20dadc83'),
  pref: S('Plan communal de sauvegarde, annexe tsunami, préfecture des Pyrénées-Orientales', 'https://www.pyrenees-orientales.gouv.fr/'),
};
const VENTS = [['320', 'Tramontane (nord-ouest)'], ['300', 'Ouest-nord-ouest'], ['110', 'Marinade (est-sud-est)'], ['170', 'Sud'], ['270', 'Ouest'], ['0', 'Nord'], ['45', 'Nord-est'], ['90', 'Est'], ['140', 'Sud-est'], ['225', 'Sud-ouest']];
const nb = (id, nom, v, min, max, pas, unite, aide) => ({ id, nom, type: 'nombre', v, min, max, pas, unite, aide }),
  ch = (id, nom, v, choix, aide, fin) => ({ id, nom, type: 'choix', v, choix, aide, fin }) /* fin : réglage du calcul lui-même, replié */,
  oui = (id, nom, v, aide) => ({ id, nom, type: 'case', v, aide });

export const RISQUES = [
  {
    id: 'crue', principal: 'cas', nom: 'Crue', court: 'Les rivières débordent', titre: 'Crue des rivières', couleur: '#257de0',
    champs: [
      ch('cas', 'Scénario', 'moyen', [['gloria', 'Comme en janvier 2020 (Gloria)'], ['30', 'Une chance sur 30 par an'], ['moyen', 'Grande crue de l’État (type 1940)'], ['100', 'Une chance sur 100 par an'], ['1000', 'Exceptionnelle'], ['orage', 'Orage, ruisseaux seuls']]),
      nb('montee', 'Durée de montée', 9, 1, 24, 1, 'h', 'Temps entre le début et la pointe. Environ 3 h pour le Réart, 9 h ou plus pour la Têt.'),
      nb('mer', 'Niveau de la mer', MER_CRUE, 0, 2.8, 0.1, 'm NGF', 'L’État retient 1,50 m pendant une crue de la Têt et 2,00 m pour l’Agly.'),
      ch('maille', 'Finesse du calcul', '50', [['50', '50 m (une à trois minutes)'], ['25', '25 m (cinq à dix fois plus long)']], 'La maille fine montre mieux les rues, elle n’est pas plus juste.', true),
    ],
    demande: f => {
      const c = { 30: { periode: 30, tri: '01_01FOR' }, 100: { periode: 100, tri: '01_02MOY' }, moyen: { periode: 100, debits: TETE, tri: '01_02MOY' }, gloria: { periode: 10, debits: { 1: { q: 937, s: 1047 }, 2: { q: 1282, s: 1300 }, 3: { q: 700, s: 700 }, 4: { q: 80, s: 150 } } }, 1000: { periode: 1000, tri: '01_04FAI' }, orage: { periode: 100, petits: 60 } }[f.cas];
      return { ...c, montee: f.cas === 'orage' ? Math.min(3, f.montee) : f.montee, mer: f.mer, fin: f.maille === '25' };
    },
    vitesse: 3600,
    methode: ['Écoulement en deux dimensions sur le relief laser de l’IGN moyenné à 25 ou 50 m, digues et remblais gardés comme des crêtes.', 'Débits du scénario moyen : rapport du TRI (Agly 2 300 m³/s, Têt et Tech 3 600, Réart 1 000). Les autres scénarios viennent d’une loi régionale, juste à un facteur 1,3 à 2 près.', 'Les digues tiennent. Une rupture de digue ou de barrage n’est pas simulée. Le réseau d’eaux pluviales n’est pas pris en compte.', 'La carte « moyenne » de l’État laisse au sec 21,7 km² que sa carte « fréquente » inonde. La comparaison avec le scénario moyen en souffre par endroits.', 'La fréquence d’une crue se discute : pour les 1 280 m³/s de la Têt en janvier 2020, les documents officiels vont de 10 à 50 ans.'],
    controle: 'Janvier 2020, Têt et Agly aval, maille de 50 m : là où le calcul met de l’eau, l’écart médian aux repères nivelés est de 0,32 m, et le calcul est en général trop bas. Un repère sur trois environ reste au sec dans le calcul. La maille de 25 m, essayée sur la même crue, fait moins bien (0,54 m). Un seul réglage a été ajusté : la rugosité du lit.',
    sources: [SRC.triR, SRC.tri, SRC.ign, SRC.bates, SRC.insee],
  },
  {
    id: 'submersion', principal: 'cas', nom: 'Submersion marine', court: 'Tempête, la mer passe les plages', titre: 'Submersion par la mer', couleur: '#0f4a96',
    champs: [
      ch('cas', 'La mer monte de', '2', [['0.6', '0,60 m : coup de mer courant'], ['1.25', '1,25 m : comme en mars 2018'], ['1.3', '1,30 m : une chance sur 10 par an'], ['2', '2,00 m : une chance sur 100 par an'], ['2.4', '2,40 m : la même en 2100'], ['2.8', '2,80 m : extrême']]),
      ch('methode', 'Méthode', 'statique', [['statique', 'Niveau projeté, comme les cartes de l’État'], ['dynamique', 'Avec le temps de remplissage (24 h)']], '', true),
    ],
    demande: f => ({ pic: +f.cas, methode: f.methode, duree: 24, tri: { 1.3: '03_01FOR', 2: '03_02MOY', 2.4: '03_03MCC', 2.8: '03_04FAI' }[+f.cas] }),
    vitesse: 3600,
    methode: ['Le niveau comprend la marée, la surcote de tempête et l’effet moyen des vagues. Le front de mer reçoit en plus le jet des vagues : 3 à 4 m NGF pour le scénario centennal.', 'La méthode de l’État est un majorant loin du rivage : elle suppose que l’eau a le temps d’arriver partout.', 'Ni brèche dans le cordon, ni érosion pendant la tempête.'],
    controle: 'De Canet à Saint-Cyprien, à 2,00 m : 78 % de la carte de l’État retrouvée, 3 % en trop, et 99 % des hauteurs dans la bonne classe à une près.',
    sources: [SRC.triR, SRC.tri, SRC.ign, SRC.insee],
  },
  {
    id: 'tsunami', principal: 'cas', nom: 'Tsunami', court: 'Rare, mais possible', titre: 'Tsunami sur le littoral', couleur: '#00a888',
    champs: [
      ch('cas', 'Origine', 'canyon', [['lion', 'Séisme dans le golfe du Lion (M 6,7)'], ['algerie', 'Très fort séisme en Algérie (Mw 7,8)'], ['canyon', 'Glissement sous-marin, le pire publié']]),
      oui('creux', 'La mer se retire d’abord', true),
    ],
    demande: f => ({ ...{ algerie: { hauteur: 0.35, periode: 18, arrivee: '70 à 100 min après le séisme' }, lion: { hauteur: 0.22, periode: 12, arrivee: '60 à 80 min après le séisme' }, canyon: { hauteur: 0.55, periode: 10, arrivee: '13 à 80 min selon les études' } }[f.cas], creux: f.creux }),
    vitesse: 60,
    methode: ['Risque faible mais réel. Aucune source lue ne donne plus de 1,5 m à la côte dans le département.', 'La vague entre par le large, par 50 à 80 m de fond, puis le calcul la mène à terre avec les équations de Saint-Venant complètes. Sa hauteur au large est déduite des hauteurs publiées à la côte.', 'L’heure d’arrivée d’un glissement proche n’est pas tranchée : 13 à 31 min d’après nos calculs, 45 à 80 min d’après le document de la préfecture. À faire vérifier par le CENALT ou le BRGM.', 'Les 5 m de la zone à évacuer sont une altitude de sécurité. Ce n’est pas la hauteur attendue. En cas d’alerte, suivre FR-Alert et la signalétique, jamais cette carte.'],
    controle: 'Code vérifié sur des cas connus : rupture de barrage de Stoker et de Ritter, loi de Green, lac au repos. Aucun tsunami n’a été mesuré dans le département : la hauteur à terre n’est pas contrôlée.',
    sources: [SRC.ztae, SRC.pref, SRC.emod, SRC.audusse, SRC.ign],
  },
  {
    id: 'incendie', principal: 'secheresse', nom: 'Incendie', court: 'Forêt, garrigue', titre: 'Feu de forêt et de garrigue', couleur: '#f47230', point: 'Le feu part ici',
    champs: [
      nb('vent', 'Vent moyen à 10 m', 40, 0, 90, 5, 'km/h', 'Vent moyen, pas les rafales.'),
      ch('vient', 'Le vent vient de', '320', VENTS),
      ch('secheresse', 'État de la végétation', 'sec', [['ordinaire', 'Été ordinaire'], ['sec', 'Été très sec'], ['extreme', 'Sécheresse extrême'], ['hiver', 'Printemps sec et frais']]),
      ch('jeu', 'Végétation retenue', 'principal', [['principal', 'Hypothèse prudente'], ['severe', 'Hypothèse sévère']], 'Deux jeux de combustibles défendables. Le bilan donne les deux.', true),
      nb('duree', 'Durée sans intervention', 6, 1, 24, 1, 'h'),
      oui('debrousse', 'Abords des maisons débroussaillés (50 m)', false),
    ],
    demande: f => ({ duree: f.duree, secheresse: f.secheresse, jeu: f.jeu, debrousse: f.debrousse, vents: [{ t: 0, vent: f.vent, vient: +f.vient }] }),
    vitesse: 600,
    methode: ['Vitesse, forme et intensité du feu selon Rothermel, avec 32 types de peuplements de la BD Forêt traduits en combustibles méditerranéens.', 'Le feu avance sans pompiers ni moyens aériens, avec un vent constant tant que vous ne le changez pas : la surface est surestimée au fil des heures.', 'Les maisons sont traitées comme des surfaces qui ne brûlent pas : le calcul ne dit rien de l’incendie d’une maison. Une zone non touchée n’est pas une zone sûre.'],
    controle: 'Trois feux réels rejoués sans réglage. Trévillach 2026 : 233 ha calculés en 2 h 14, 220 mesurés ; ensuite le calcul dépasse largement, car les pompiers ont contenu le feu. Saint-André 2023 : 26 à 96 ha, 66 mesurés. Cerbère 2023 : échec, 27 à 52 ha calculés contre 668, le vent local n’étant pas celui de la station.',
    sources: [SRC.roth, SRC.sb, SRC.ign, SRC.insee],
  },
  {
    id: 'seisme', principal: 'cas', nom: 'Séisme', court: 'Secousse supposée', titre: 'Séisme : scénario supposé', couleur: '#6a4ce2',
    champs: [
      ch('cas', 'Séisme', '1996', [['1996', 'Comme en 1996 (Saint-Paul, 5,0)'], ['1428', 'Comme en 1428 (Camprodon, 6,5)'], ['libre', 'Épicentre et force au choix']]),
      { ...nb('mw', 'Magnitude', 5.5, 4, 6.5, 0.1, 'Mw', 'Au plus 6,5 : au-delà, rien ne l’étaye ici.'), si: v => v.cas === 'libre' },
      { ...nb('prof', 'Profondeur', 10, 5, 20, 1, 'km'), si: v => v.cas === 'libre' },
    ],
    demande: (f, e) => ({ source: f.cas === '1996' ? { x: 664471, y: 6181626, prof: 10, mw: 5 } : f.cas === '1428' ? { x: 643974, y: 6130783, prof: 10, mw: 6.5 } : { x: e.point?.[0], y: e.point?.[1], prof: f.prof, mw: f.mw } }),
    besoinPoint: f => f.cas === 'libre',
    vitesse: 1,
    methode: ['Personne ne sait prédire la date, le lieu ou la force d’un séisme. On suppose un séisme et on en estime les effets.', 'Résultats par quartier de 200 m, jamais par maison. Le nombre de victimes n’est pas calculé : les modèles se trompent trop souvent d’un facteur dix.', 'L’intensité est juste à un demi-degré près environ, ce qui double ou divise par deux les dommages.'],
    controle: 'Séisme de 1996 : 83 % de 23 localités à moins d’un degré d’intensité, d’après des observations lues dans une copie archivée de SisFrance, à revérifier auprès du BRGM. Dommages : méthode employée par le BRGM, non calée sur le bâti du Roussillon ; au Teil en 2019, elle semble avoir sous-estimé les dommages graves. À relire par un sismologue avant tout usage officiel.',
    sources: [SRC.baumont, SRC.brgm, SRC.ign, SRC.insee],
  },
  {
    id: 'route', principal: 'regime', nom: 'Route coupée', court: 'Chantier, accident', titre: 'Accident, fermeture ou chantier', couleur: '#8a5a00', point: 'La route coupée est ici',
    champs: [
      ch('objet', 'Objet', 'chantier', [['chantier', 'Chantier public'], ['accident', 'Accident ou route coupée']]),
      ch('regime', 'Circulation', 'ferme', [['ferme', 'Fermée'], ['alternat', 'Alternée (feux)'], ['reduite', 'Vitesse réduite']]),
      nb('longueur', 'Longueur touchée', 200, 20, 3000, 20, 'm'),
    ],
    demande: (f, e) => ({ risque: 'route', rayon: 200, point: e.point, regime: f.regime, longueur: f.longueur, objet: f.objet }),
    vitesse: 1,
    methode: ['Temps de parcours sur le réseau routier de l’IGN, sens uniques compris, sans circulation ni bouchons.', 'Hypothèses : 65 % de la vitesse limite en ville, 85 % hors agglomération ; attente moyenne de 45 s pour un alternat.', 'Les accès des secours partent des casernes de la BD TOPO. La base en compte 44 dans le département, le SDIS 41. Les moyens réellement disponibles ne sont pas connus.'],
    controle: 'Temps non comparés à des trajets réels. À lire en écart, avant et après fermeture, et non en valeur absolue.',
    sources: [SRC.ign, SRC.insee],
  },
];
