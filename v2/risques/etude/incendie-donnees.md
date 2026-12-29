# Incendie, volet données : la végétation combustible du 66

Étude du 29/12/2026, relue le même jour par un contradicteur : les changements portent la mention « corrigé au contrôle » ou « ajouté au contrôle ». Tous les accès marqués « testé » ont été interrogés ce jour-là depuis le serveur, sans compte. « Calcul maison » : chiffre obtenu ici à partir des données citées, à refaire avant toute publication. « Non vérifié » : pas pu ouvrir la source.

## 1. Verdict

**Faisable et crédible pour la carte de végétation ; partiel pour la carte de combustible.**

- La végétation du 66 est accessible librement, à une finesse suffisante pour travailler commune par commune : type de formation (BD Forêt v2), hauteur mesurée au laser (LiDAR HD, 0,5 m), occupation du sol 2024 (OCS GE), zones soumises au débroussaillement.
- L'information initiale est à corriger : le WFS de la Géoplateforme **ne se limite pas à BDFORETV1**. La v2 y est, sous un nom qui ne contient pas « BDFORET » : `LANDCOVER.FORESTINVENTORY.V2:formation_vegetale`. Le département entier y est (13 025 polygones, les 32 postes présents).
- Il n'existe pas, dans ce que j'ai pu ouvrir, de carte officielle de **modèles de combustible** pour le 66. Le passage végétation → combustible est donc un choix de modélisation. Il se fait avec des tables publiées, et il doit être affiché comme une hypothèse.
- Le point faible principal est le poste « Lande » (LA4). Il couvre 18 % du département et 61 % des surfaces brûlées vues par satellite de 2016 à 2026 (corrigé au contrôle, 63 % avant ; voir 4.1), et il mélange garrigue, maquis, friche et lande de montagne dans une seule classe. Le LiDAR HD permet de le découper par hauteur.
- Deuxième point faible, l'âge : BD Forêt sur photos de **2015**, LiDAR de **2021-2022**. Environ 8 150 ha ont brûlé depuis juin 2021 selon les contours EFFIS (corrigé au contrôle, 8 600 ha avant : la somme des 130 contours fait 8 277 ha et leur réunion 8 149 ha ; source : flux EFFIS du § 2.1), dont 4 232 ha en juillet 2026 (près de 5 000 ha selon le Département). Ces zones ne doivent pas être simulées avec leur ancienne végétation.

## 2. Données

### 2.1 Tableau principal

| Nom | Producteur | Accès exact | Format | Résolution | Couverture 66, date | Licence | Test du 29/12/2026 |
|---|---|---|---|---|---|---|---|
| **BD Forêt v2** (flux) | IGN | `https://data.geopf.fr/wfs/ows`, couche `LANDCOVER.FORESTINVENTORY.V2:formation_vegetale`, filtre `id LIKE 'FORESTIE00000000066%'` | WFS, GeoJSON | polygones ≥ 0,5 ha et ≥ 20 m de large ; contours à moins de 10 m | tout le 66 ; photos 2015, diffusion 2018 | Licence Ouverte (Etalab) | 200 ; 13 025 objets, 293 771 ha, 121 Mo en 157 s. Une commune : 0,4 à 4,6 Mo en moins de 0,5 s |
| **BD Forêt v2** (archive) | IGN | `https://data.geopf.fr/telechargement/download/BDFORET/BDFORET_2-0__SHP_LAMB93_D066_2018-11-20/BDFORET_2-0__SHP_LAMB93_D066_2018-11-20.7z` | SHP en 7z, 28 Mo | idem | idem | idem | 206 sur lecture partielle, signature 7z correcte ; archive non téléchargée en entier |
| **MNH LiDAR HD** (hauteur de végétation) | IGN | `https://data.geopf.fr/wms-r/wms`, couche `IGNF_LIDAR-HD_MNH_ELEVATION.ELEVATIONGRIDCOVERAGE.LAMB93`, format `image/x-bil;bits=32` ou `image/geotiff` ; index des dalles : WFS `IGNF_LIDAR-HD_METADONNEE:metadata` | hauteurs réelles en flottants | 0,5 m, dalles de 1 km | vols de mai 2021 à novembre 2022 | Licence Ouverte | 200 ; 13 secteurs sur 13 couverts à 100 % (littoral, plaine, Aspres, Conflent, Cerdagne, Vallespir, Corbières), puis 60 dalles tirées au hasard |
| **Masque Forêt v1** | IGN | WFS `IGNF_MASQUE-FORET.2021-2023:masque_foret`, filtre `code_dpt='66'` ; archive D066 de 8 Mo | WFS, GPKG | ≥ 0,5 ha | 2021 | Licence Ouverte | 200 ; 8 708 objets, 220 264 ha |
| **OCS GE** | IGN | `https://data.geopf.fr/telechargement/resource/OCSGE?zone=D066` ; images WMS `OCSGE.COUVERTURE.2024-2026` | GPKG en 7z, 106 Mo | 2 500 m² (500 m² en zone construite) | 2015, 2018, 2021, **2024** | Licence Ouverte | 200 ; archive 2024 lue partiellement (206), WMS 200. Contenu non dépouillé (au-dessus de 30 Mo) |
| **CoSIA** (couverture du sol par IA) | IGN | `https://data.geopf.fr/telechargement/resource/COSIA?zone=D066` | GPKG en 7z, 1,35 Go | source 20 cm, puis simplifiée | 2018, 2021, **2024** | Licence Ouverte | 200 et 206 ; non dépouillé |
| **CarHab** (habitats naturels) | programme national CarHab | `https://data.geopf.fr/telechargement/resource/CARHAB?zone=D066` | GPKG en 7z, 473 Mo | 1/25 000 | édition 01/11/2026 | Licence Ouverte v2 selon data.gouv.fr | 200 et 206 ; contenu et notice non vérifiés. Piste la plus sérieuse pour séparer les types de landes |
| **Zonage OLD** (massifs + 200 m) | DDTM 66 et IGN | WFS `DEBROUSSAILLEMENT:debroussaillement`, filtre `dept='066'` | WFS, 4,8 Mo | informatif, à ne pas lire en dessous du 1/2 500 | intégré en 2025, fondé sur la BD Forêt v2 de 2015 | Licence Ouverte | 200 ; 9 polygones, 328 660 ha, soit 79 % du département (calcul maison) |
| **Zones à débroussailler par parcelle, bêta** | IGN | WFS `IGNF_DEBROUSSAILLEMENT-ZONES-OLD:_zones_a_debroussailler`, filtre `dept='66'` ; archive de 42 Mo du 01/07/2026 | WFS, GPKG | parcelle | 199 communes sur 226 | non affichée dans la fiche lue : à vérifier | 200 ; 69 799 objets, 18 745 ha. Aucun objet à Canohès |
| **Aléa feu de forêt par commune** | DDTM 66 | `https://atom.geo-ide.developpement-durable.gouv.fr/atomArchive/GetResource?id=8b645efa-f923-4f5c-a9f0-10b5ba9c5ea1&dataType=dataset` | SHP en zip, 7,7 Mo | 1/10 000 | les 226 communes, publié le 29/11/2022 | Licence Ouverte v2 | 200 ; 1 120 objets, 5 niveaux, lu en entier |
| **Réseau hydrique** (teneur en eau des arbustes) | ONF, DPFM, INRAE | `https://zenodo.org/api/records/162978` (`LFMC_final_Table.csv`, 2,2 Mo) | CSV | hebdomadaire l'été, par site et par espèce | 1996-2016 ; 2 sites suivis longtemps, 1 site arrêté en 1998 | CC BY 4.0 | 200 ; 20 694 mesures sur 50 sites, dont 1 427 dans le 66 |
| **Inventaire forestier, données brutes** | IGN | `https://inventaire-forestier.ign.fr/dataifn/data/export_dataifn_2025.zip` (9,7 Mo) ; série 2005-2025 : 71 Mo | CSV | placettes, position floutée jusqu'à 700 m | campagne 2025 : 105 placettes dans le 66, relevés de flore sur 61 | Licence Ouverte v2 (lien sur la page) | 200 ; fichier 2025 lu ; série longue non téléchargée |
| **Carte de combustible EFFIS** | Commission européenne (JRC) | `https://data.effis.emergency.copernicus.eu/effis/applications/data-and-services/FuelMap_LAEA.zip` (18 Mo) ; WMS couche `fuel_map` | GeoTIFF, EPSG:3035 | **250 m** | base « 2000 », publiée en 2017 ; 10 modèles NFFL | CC BY 4.0 | 200 ; lue et croisée avec la BD Forêt (voir 4.2) |
| **Surfaces brûlées EFFIS** | JRC | `https://maps.effis.emergency.copernicus.eu/effis?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&TYPENAMES=ms:modis.ba.poly&OUTPUTFORMAT=geojson` + emprise | WFS, GeoJSON | contours satellite | 155 feux du 66 entre 06/2016 et 09/2026 | CC BY 4.0 | 200 ; 1,3 Mo |
| **OSO** (occupation du sol Sentinel-2) | CESBIO, Theia | Zenodo `6538910` (2021), `6538861` (2020), `6538321` (2019) | GeoTIFF France, 742 Mo pour 2021 | 10 m | 2018 à 2021 sur Zenodo | CC BY 4.0 sur Zenodo, Etalab 2.0 sur GEODES | 206 en lecture partielle. Portail GEODES (années récentes) : pas de réponse en 60 s, trois essais |
| **FORMS-T** (hauteur des arbres par an) | laboratoires français, Zenodo `15489231` | `Height_2024.tif` (6,4 Go) | GeoTIFF | 10 m | chaque année de 2018 à 2024 | CC BY 4.0 | 206 en lecture partielle, valeurs non lues |
| **FirEUrisk** (combustibles européens) | Université d'Alcalá | `https://doi.org/10.21950/YABYCN` | GeoTIFF | **1 km** | Europe | licence du fichier non vérifiée ; article en CC BY 4.0 | article ouvert (200) ; dépôt derrière une page anti-robot, fichier non téléchargé |
| **Canopy fuels FIRE-RES** | Université de Padoue, CTFC | Zenodo `17347074` (dernière version, 08/2025) | GeoTIFF | environ 100 m | Europe | CC BY 4.0 dans les métadonnées Zenodo des deux versions, 2023 et 08/2025 (corrigé au contrôle) | **accès restreint** : fichiers 403 |
| **BD TOPO, zone de végétation et routes** | IGN | WFS `BDTOPO_V3:zone_de_vegetation`, `BDTOPO_V3:troncon_de_route` | WFS | métrique | continu | Licence Ouverte | 200 |

Les anciennes pages `geoservices.ign.fr` renvoient désormais vers cartes.gouv.fr. Les notices PDF se trouvent sous `https://data.geopf.fr/annexes/ressources/documentation/` (par exemple `DC_BDForet_2-0.pdf`, `DatesPVA_BDForet_2-0.pdf`).

Pratique : le WFS rend 5 000 objets au plus par requête par défaut ; paginer avec `COUNT`, `STARTINDEX` et `SORTBY`. Le filtre par emprise (`BBOX`) est beaucoup plus rapide que le filtre sur l'identifiant.

### 2.2 Les 32 postes de la BD Forêt v2 dans le 66 (calcul maison, surfaces exactes des polygones)

| Code TFV | Libellé | ha | % |
|---|---|---|---|
| LA4 | Lande | 73 933 | 25,2 |
| FF1G06-06 | Forêt fermée de chênes sempervirents purs (chêne vert **et** chêne-liège) | 45 284 | 15,4 |
| FF1-00-00 | Forêt fermée à mélange de feuillus | 43 993 | 15,0 |
| FF2G58-58 | Pin à crochets ou pin cembro pur | 33 357 | 11,4 |
| LA6 | Formation herbacée | 18 129 | 6,2 |
| FF1-09-09 | Hêtre pur | 10 900 | 3,7 |
| FO1 | Forêt ouverte de feuillus purs | 9 385 | 3,2 |
| FO2 | Forêt ouverte de conifères purs | 8 702 | 3,0 |
| FF1G01-01 | Chênes décidus purs | 8 253 | 2,8 |
| FF2-52-52 | Pin sylvestre pur | 6 651 | 2,3 |
| FF1-10-10 | Châtaignier pur | 6 650 | 2,3 |
| FF31 | Mélange, feuillus prépondérants | 6 026 | 2,1 |
| FF2G61-61 | Sapin ou épicéa | 4 435 | 1,5 |
| FF32 | Mélange, conifères prépondérants | 3 760 | 1,3 |
| FF1-49-49 | Autre feuillu pur | 2 139 | 0,7 |
| FF2G53-53 | Pin laricio ou pin noir pur | 1 944 | 0,7 |
| FF2-00-00 | Mélange de conifères | 1 611 | 0,5 |
| FF2-57-57 | Pin d'Alep pur | 1 396 | 0,5 |
| FF2-91-91 | Autre conifère pur hors pin | 1 312 | 0,4 |
| FF1-00 | Feuillus purs en îlots | 1 259 | 0,4 |
| FO3 | Forêt ouverte mixte | 1 239 | 0,4 |
| FF2-80-80 | Mélange de pins purs | 833 | 0,3 |
| FF0 | Forêt fermée sans couvert arboré | 645 | 0,2 |
| FF2-81-81 | Autre pin pur | 557 | 0,2 |
| FF2-63-63 | Mélèze pur | 519 | 0,2 |
| FF2-51-51 | Pin maritime pur | 280 | 0,1 |
| FF2-00 | Conifères purs en îlots | 200 | 0,1 |
| FF2-64-64 | Douglas pur | 153 | 0,1 |
| FF2-90-90 | Mélange d'autres conifères | 109 | < 0,1 |
| FO0 | Forêt ouverte sans couvert arboré | 51 | < 0,1 |
| FP | Peupleraie | 42 | < 0,1 |
| FF1-14-14 | Robinier pur | 25 | < 0,1 |
| **Total** | | **293 771** | 71 % du département (413 945 ha, somme des communes, geo.api.gouv.fr) |

Seuils de la notice IGN : forêt fermée si le couvert des arbres est ≥ 40 %, ouverte entre 10 et 40 %, peuplement « pur » si une essence fait au moins 75 % du couvert. LA4 : moins de 10 % d'arbres et au moins 25 % de ligneux bas, hauteur jusqu'à 5 m. LA6 : moins de 25 % de ligneux bas. La notice range explicitement dans LA4 les landes alpines, les garrigues et maquis non boisés, les friches et même les landes à phragmites.

Les vignes, vergers et cultures ne sont pas dans la BD Forêt : les prendre dans l'OCS GE (CS2.1.3 pour la vigne) ou le registre parcellaire.

### 2.3 Pistes DFCI

- La BD TOPO contient des attributs DFCI sur les tronçons de route (`piste_dfci`, `categorie_dfci`…). Test : 185 751 tronçons marqués en France, **aucun dans l'emprise du 66**, alors que le gestionnaire `DFCI_66` est prévu dans la nomenclature. La classe des routes nommées ne donne rien non plus pour `DFCI_66`.
- data.gouv.fr propose les pistes de l'Hérault et du Gard ; aucun jeu trouvé pour le 66. Le catalogue ouvert de la DDTM 66 (64 jeux) n'en a pas.
- OpenStreetMap : 55 voies du 66 portent une mention DFCI. Trop partiel pour représenter le réseau.
- La BD TOPO 3.6 (édition de décembre 2026) adopte un nouveau standard national « Dessertes en forêt : transport de bois et DFCI ». L'IGN précise que les nouvelles classes sont encore presque vides.
- Conclusion : le réseau DFCI du 66 se demande à la DDTM, au SDIS ou au Département. En attendant, on n'affiche pas de réseau DFCI, et surtout pas l'état des pistes, les ouvrages limitants ou les points d'eau.

## 3. Méthode proposée

### 3.1 Étapes

1. Découper la BD Forêt sur la commune et 1 à 2 km autour, à 25 m de maille (ou 10 m).
2. Compléter les vides (friches, vignes, jardins, bâti) avec l'OCS GE 2024.
3. Découper LA4 et LA6 par hauteur avec le MNH LiDAR HD.
4. Attribuer un modèle de combustible par une table publiée, et garder un deuxième jeu pour montrer l'incertitude.
5. Remplacer la végétation dans les contours brûlés depuis la date des données.
6. Appliquer, au choix de l'utilisateur, un scénario « débroussaillement réalisé » autour du bâti.

### 3.2 Découper la lande par la hauteur

Le système FirEUrisk (Aragoneses et al. 2023) coupe les arbustes en bas (0 à 0,5 m), moyens (0,5 à 1,5 m) et hauts (≥ 1,5 m), et propose un modèle Scott et Burgan pour chacun. Ces seuils s'appliquent directement au LiDAR.

Hauteurs mesurées dans le 66 (calcul maison, 60 dalles de 1 km tirées au hasard, pixels de 1 m) :

| Classe | < 0,5 m | 0,5-1,5 m | 1,5-5 m | > 5 m | médiane | 9ᵉ décile |
|---|---|---|---|---|---|---|
| LA4 lande (1 269 ha) | 57 % | 21 % | 15 % | 7 % | 0,2 m | 3,8 m |
| dont sous 700 m d'altitude | 57 % | 24 % | 16 % | 4 % | 0,3 m | 2,7 m |
| Chêne vert, chêne-liège (921 ha) | 8 % | 8 % | 49 % | 35 % | 3,9 m | 8,0 m |
| Forêt ouverte (452 ha) | 33 % | 14 % | 30 % | 23 % | 1,7 m | 8,3 m |
| Conifères fermés (1 413 ha) | 18 % | 5 % | 13 % | 64 % | 7,6 m | 14,7 m |

Lecture : une « lande » du 66 est une mosaïque de sol, d'herbe et de buissons. Lui donner partout un maquis continu de 1,80 m surestimerait le combustible. À l'inverse, le LiDAR sous-estime probablement les fourrés bas : la notice IGN classe en « sol » ce qui fait moins de 20 cm et signale des broussailles denses sans aucun point au sol. Vérification de terrain nécessaire.

### 3.3 Table végétation → combustible (hypothèse de départ, à faire valider)

Colonne « climat à été sec » de la table de correspondance FirEUrisk. Le rattachement des postes TFV est le nôtre.

| Postes BD Forêt | Type FirEUrisk | Modèle | Charge morte 1 h / 10 h / 100 h (t/ha) | Charge vivante herbe / bois (t/ha) | Épaisseur (m) | Humidité d'extinction |
|---|---|---|---|---|---|---|
| LA6 herbe rase | 31 | GR2 | 0,22 / 0 / 0 | 2,24 / 0 | 0,30 | 15 % |
| LA6 herbe haute | 32 | GR4 | 0,56 / 0 / 0 | 4,26 / 0 | 0,61 | 15 % |
| LA4 < 0,5 m | 21 | SH2 | 3,03 / 5,38 / 1,68 | 0 / 8,63 | 0,30 | 15 % |
| LA4 0,5-1,5 m | 22 | SH7 | 7,85 / 11,88 / 4,93 | 0 / 7,62 | 1,83 | 15 % |
| LA4 ≥ 1,5 m | 23 | SH5 | 8,07 / 4,71 / 0 | 0 / 6,50 | 1,83 | 15 % |
| FO1 chênes verts et lièges, FO2, FO3 : forêts ouvertes | 1111, 1211, 1301 | SH7 | voir SH7 | | 1,83 | 15 % |
| FO1 à feuilles caduques (corrigé au contrôle, absent avant) | 1121 | SH5 | voir SH5 | | 1,83 | 15 % |
| FF1G06 chênes verts et lièges ; FF2 pins, sapins | 1112, 1212 | TU1 | 0,45 / 2,02 / 3,36 | 0,45 / 2,02 | 0,18 | 20 % |
| FF1 autres feuillus, FF3 mixtes, mélèze | 1122, 1302, 1222 | TU5 | 8,97 / 8,97 / 6,73 | 0 / 6,73 | 0,30 | 25 % |

**Corrigé au contrôle.** La table 5 de l'article donne SH5, et non SH7, aux forêts ouvertes de feuillus caducs (1121) et de mélèzes (1221). Le poste FO1 ne dit pas si les feuillus sont caducs : prendre l'essence dominante du secteur, ou montrer les deux. Autre écart à traiter : dans FirEUrisk une forêt est « ouverte » de 15 à 70 % de couvert et « fermée » à partir de 70 % (annexe A). La BD Forêt la dit fermée dès 40 %. Un peuplement de 40 à 70 % de couvert est donc FF dans la BD Forêt mais ouvert dans FirEUrisk, et passerait de TU1 à SH7, un combustible bien plus chargé. La table ci-dessus sous-estime le combustible de ces peuplements ; la surface concernée n'est pas mesurée (non vérifié). Source : https://essd.copernicus.org/articles/15/1287/2023/

Deux réserves de fond. Dans FirEUrisk, le modèle de l'arbuste moyen (SH7) porte plus de charge que celui de l'arbuste haut (SH5) : la hauteur ne suffit pas à classer l'intensité. Et ces modèles décrivent des végétations américaines.

**Deuxième jeu pour encadrer.** Pour le chêne vert, la carte EFFIS donne le plus souvent le modèle NFFL 4 : 11,23 / 8,98 / 4,49 t/ha de bois mort, 11,23 t/ha de vivant, 1,83 m d'épaisseur, extinction 20 %. Le total est d'environ 36 t/ha, contre 8 t/ha pour TU1. Même arbre, même lieu, un facteur 4 : l'outil doit montrer une fourchette. Valeurs NFFL converties depuis le code public Behave du Missoula Fire Sciences Laboratory (1 lb/ft² = 48,82 t/ha).

### 3.4 Une échelle locale déjà employée par l'État

Le PPR incendie de Céret (décembre 2005) donne une notation adaptée aux formations du 66, utile comme contrôle :

- Indice d'inflammabilité : `IS = 2·SFVC + 2·J + K + L`, où J, K et L sont les notes des trois espèces dominantes.
- Indice de combustibilité : `IV = 2·[VFVC·(1 − n/b)] + 2·O + P + Q`, avec n le nombre de strates et b le biovolume.
- Susceptibilité : `ISF = (IS + IV)/2`, sur 40.
- Aléa subi : `0,45·IPI + 0,13·ISC + 0,13·IPMF + 0,29·ITAP`, chaque indice étant codé de 1 à 5.

Notes d'espèces (inflammabilité / combustibilité, sur 5) : chêne vert 4/5, chêne-liège 5/4, châtaignier 2/4, chêne pubescent 3/5, hêtre 1/3, bruyère arborescente 5/5, ciste de Montpellier 4/2, genêt à balai 4/4, ajonc épineux 5/4, chêne kermès 5/5, brachypode rameux 5/2.

ISF obtenus à Céret : lande à bruyère 25,3 à 36,6 ; maquis 24,6 à 35,5 ; suberaie dense 25,2 à 35,0 ; friche haute 23,1 à 35,2 ; yeuseraie dense 24,9 à 33,3 ; lande à genêt 21,7 à 28,8 ; châtaigneraie 18 à 29 ; hêtraie 18 à 24 ; coupure non arborée 18 à 22. La BD Forêt ne donne ni les espèces du sous-bois ni le nombre de strates : la formule complète demande du terrain.

### 3.5 Teneur en eau des arbustes (en % du poids sec, calcul maison)

| Site du 66 | Espèce | Période | n | Juillet : 1ᵉʳ décile / médiane | Août : 1ᵉʳ décile / médiane | Minimum |
|---|---|---|---|---|---|---|
| D66S1 (42,515 N ; 2,872 E) | Bruyère arborescente | 1999-2016 | 315 | 58 / 77 | 51 / 65 | 39 |
| D66S1 | Ciste de Montpellier | 1999-2016 | 313 | 43 / 71 | 47 / 72 | 27 |
| D66S2 (42,644 N ; 2,479 E) | Genévrier oxycèdre | 1996-2016 | 326 | 76 / 95 | 71 / 84 | 54 |
| D66S2 | Ciste de Montpellier | 1996-2016 | 349 | 53 / 74 | 55 / 78 | 39 |

Usage : trois états réglables. « Été ordinaire » = médiane d'août, « été sec » = 1ᵉʳ décile, « extrême observé » = minimum. Les données ouvertes s'arrêtent en 2016 ; je n'ai pas trouvé d'accès public aux relevés hebdomadaires récents. Globe-LFMC 2.0 (CC0, fichier de 72 Mo, mesures mondiales jusqu'en 2023) n'a pas été téléchargé : présence de mesures du 66 après 2016 non vérifiée.

### 3.6 Débroussaillement : traduire l'arrêté en combustible

Arrêté préfectoral n° DDTM-SNAF-2025174-0001 du 23 juin 2025, lu intégralement pour les articles 1 à 10 et l'annexe 3 (partie A) :

- s'applique aux massifs de plus de 4 ha (bois, landes, maquis, garrigues) et jusqu'à 200 m autour ; exceptions : boisements de bord de cours d'eau, suberaies et plantations truffières cultivées et entretenues ;
- 50 m autour des constructions, 100 m si le maire le décide ; parcelle entière en zone urbaine U ;
- autour du bâti, herbe et ligneux bas à **40 cm au plus** ; **3 m** entre houppiers et entre houppiers et bâti ; élagage à **2 m** pour les arbres de plus de 6 m, au tiers de la hauteur pour les autres ;
- ajouté au contrôle : l'annexe 3 (point A4) autorise à garder des bouquets d'arbres jusqu'à 300 m², isolés de 5 m, et sans limite de surface dans les 36 communes « de moindre sensibilité » de l'annexe 2 (Cerdagne, Capcir, haut Conflent). Dans ces communes l'élagage monte à 3 m pour les arbres de plus de 6 m. Des îlots de végétation basse restent permis au-delà de 20 m du bâti. L'annexe 4 donne des règles propres aux campings ;
- voies privées d'accès : gabarit libre de 4 m × 4 m ; voies publiques : 0 à 20 m de chaque côté ; voies ferrées : 7 m.

Dans l'outil : dans les 50 m, remplacer LA4 par une strate basse discontinue de 0,40 m, garder une part de bouquets et d'îlots (corrigé au contrôle : l'obligation réalisée n'est pas un sol nu) et relever la base des houppiers. Deux scénarios à comparer, « obligation réalisée » et « non réalisée ». Aucune donnée ouverte ne dit si une parcelle est réellement débroussaillée.

## 4. Cas de validation

### 4.1 Quelle végétation a brûlé ?

Croisement des contours EFFIS avec la BD Forêt. Tableau **corrigé au contrôle** : le premier calcul, à 25 m, comptait tout pixel touché et gonflait la lande. Refait à 20 m au centre des pixels, il retrouve la surface exacte des polygones à 0,3 % près (292 775 ha pour 293 771, et 73 764 ha de lande pour 73 933). Sources : flux BD Forêt v2 et EFFIS du § 2.1.

| Feu (date et commune EFFIS) | Surface EFFIS | Lande LA4 | Hors BD Forêt (vigne, friche, culture) | Autres |
|---|---|---|---|---|
| 04/07/2026 Montalba-le-Château | 3 141 ha | 66 % | 15 % | chêne vert 10 %, autres feuillus 9 % |
| 05/07/2026 Rodès | 1 091 ha | 33 % | 23 % | autres feuillus 36 %, chêne vert 8 % |
| 11/08/2016 Ille-sur-Têt | 1 452 ha | 82 % | 7 % | autres feuillus 6 %, chêne vert 4 % |
| 28/06/2022 Opoul-Périllos | 1 069 ha | 56 % | 25 % | conifères 18 % |
| 16/04/2023 Cerbère | 770 ha | 61 % | 18 % | conifères 12 %, autres feuillus 6 % |
| 12/09/2024 Castelnou | 237 ha | 68 % | 5 % | autres feuillus 14 %, chêne vert 12 % |
| **155 feux, 2016-2026** | **8 972 ha (réunion ; 10 703 ha en additionnant les feux)** | **61 %** | **15 %** | autres feuillus 12 %, chêne vert 5 %, conifères 5 % |

La lande fait 18 % du département et 61 % des surfaces brûlées : 3,4 fois sa part. Les 15 % hors BD Forêt montrent qu'il faut compléter avec l'OCS GE.

Épreuve de référence : juillet 2026. Les deux polygones EFFIS totalisent 4 232 ha ; le Département parle de « près de 5 000 hectares » et du plus important incendie connu depuis plus de cinquante ans dans le 66. EFFIS donne donc une surface plus faible d'environ 15 %. Le bilan définitif de la préfecture n'a pas été trouvé.

### 4.2 La carte européenne suffit-elle ?

Non. Sur les landes LA4, la carte EFFIS à 250 m donne : arbustes (modèles 4 et 5) 36 %, herbe (1 et 2) 37 %, non combustible 20 %. Le chêne vert est en modèle 4 à 55 % et en non combustible à 12 %. Elle sert de point de comparaison, pas de source à l'échelle d'une commune.

### 4.3 La BD Forêt a-t-elle vieilli ?

Environ un quart (27 %) de la surface LA4 est classé « forêt » dans le Masque Forêt de 2021 (corrigé au contrôle, 36 % avant : même défaut de maille ; contrôlé sur 400 points tirés au hasard et interrogés un à un sur les deux couches WFS de l'IGN, sans aucun désaccord avec la grille). Une partie vient de la fermeture des milieux, une autre des définitions et des méthodes : les deux effets ne sont pas séparés ici.

### 4.4 Autres contrôles possibles

- Aléa DDTM 66 : très élevé 21,5 %, élevé 19,3 %, moyen 17,4 %, faible 25,5 %, nul à très faible 16,2 % de la surface. Toute carte produite par l'outil doit être comparée à celle-là, et les écarts expliqués.
- Placettes de l'inventaire : la flore relevée permet de contrôler la composition du sous-bois **en moyenne départementale**. Les positions sont décalées jusqu'à 700 m : pas de contrôle au pixel.
- Visites de terrain : une trentaine de points LA4 avec hauteur, recouvrement et espèces dominantes seraient l'apport le plus utile.

## 5. Limites, et ce qu'il ne faut pas affirmer

- Ne pas dire « carte de combustible officielle du 66 ». Dire « végétation IGN 2015, hauteurs LiDAR 2021-2022, combustibles estimés par une table de correspondance européenne ».
- Ne pas dire que la végétation est actuelle. Les millésimes doivent être visibles à l'écran.
- Ne pas confondre chêne vert et chêne-liège : même poste dans la BD Forêt, notes différentes dans le PPR de Céret.
- La « broussaille » de CoSIA est faible : 55,9 % des pixels retrouvés, 58,1 % de bonnes réponses, IoU 39,9 %. Sa résolution de 20 cm ne garantit pas sa justesse sur les garrigues.
- Le zonage OLD est informatif. L'IGN écrit qu'il n'a pas vocation à déterminer l'étendue exacte de l'obligation. La couche par parcelle est une version bêta : ne pas afficher « cette parcelle est en infraction », ni même mettre en avant une parcelle précise.
- Une absence d'objet OLD (Canohès) signifie seulement que cette couche n'en contient pas. Elle ne vaut pas absence de risque : friches et vignes abandonnées brûlent aussi.
- L'aléa DDTM a été publié en 2022. Sa méthode détaillée n'a pas été trouvée ; celle du PPR de Céret date de 2005 et concerne une commune.
- Corrigé au contrôle : les croisements des § 4.1 et 4.3 ont été refaits au centre des pixels, à 0,3 % des surfaces exactes. Ceux du § 4.2 et les hauteurs du § 3.2 viennent encore de la première maille à 25 m ou d'un tirage de dalles. Le § 4.2 a été recalculé : 36, 39 et 19 % sur la lande, 56 et 11 % sur le chêne vert, soit la même lecture. Les hauteurs LiDAR par classe n'ont pas été refaites (non vérifié). Ces pourcentages restent des ordres de grandeur ; les surfaces du tableau 2.2 sont exactes.
- Deux sites de teneur en eau ne représentent pas la Cerdagne, le Conflent d'altitude ni le littoral rocheux.
- Non vérifiés : contenu de CarHab et de l'OCS GE 2024, précision par classe d'OSO, fichier FirEUrisk, texte de l'arrêté au-delà des parties citées.

## 6. Cas d'usage

1. **Atlas communal de végétation** : types, hauteurs, âge des données, comparaison avec l'aléa de l'État. Sans simulation de feu, c'est déjà présentable à une mairie.
2. **Pédagogie du débroussaillement** : autour d'un quartier fictif ou d'une vue générale, comparer la végétation avant et après application de l'arrêté.
3. **Mise à jour après feu** : retirer la végétation dans les contours EFFIS et suivre la reprise avec les millésimes suivants.
4. **Entrée du moteur de propagation** : une grille de combustible à 10 ou 25 m avec deux jeux de paramètres, pour afficher une fourchette.

Priorité de réalisation : BD Forêt v2 + LiDAR + OCS GE + contours brûlés. CarHab ensuite, pour affiner les landes. À demander à la DDTM 66 : méthode de l'aléa, réseau DFCI, contours officiels des feux.

## 7. Sources

IGN et État
- Catalogue WFS : https://data.geopf.fr/wfs/ows?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetCapabilities
- Téléchargement : https://data.geopf.fr/telechargement/capabilities ; BD Forêt : https://data.geopf.fr/telechargement/resource/BDFORET?zone=D066
- Fiche et licence BD Forêt : https://data.geopf.fr/csw?SERVICE=CSW&VERSION=2.0.2&REQUEST=GetRecordById&ELEMENTSETNAME=full&OUTPUTSCHEMA=http://www.isotc211.org/2005/gmd&ID=IGNF_BD-FORET
- Notice BD Forêt v2 (novembre 2018) : https://data.geopf.fr/annexes/ressources/documentation/DC_BDForet_2-0.pdf
- Dates des photos : https://data.geopf.fr/annexes/ressources/documentation/DatesPVA_BDForet_2-0.pdf
- LiDAR HD (juillet 2026) : https://data.geopf.fr/annexes/ressources/documentation/DC_LiDAR_HD_1-0.pdf
- OCS GE (juin 2026) : https://data.geopf.fr/annexes/ressources/documentation/DC_OCSGE_NG.pdf
- CoSIA (décembre 2025) : https://data.geopf.fr/annexes/ressources/documentation/DC_CoSIA_1-0.pdf
- Masque Forêt : https://data.geopf.fr/annexes/ressources/documentation/DC_DL_Masque_Foret_v1.pdf
- Débroussaillement (mars 2026) : https://data.geopf.fr/annexes/ressources/documentation/DC_DL_DEBROUSSAILLEMENT.pdf
- BD TOPO 3.5 et évolutions (décembre 2026) : https://data.geopf.fr/annexes/ressources/documentation/DC_BDTOPO_3-5.pdf ; https://data.geopf.fr/annexes/ressources/documentation/SE_BDTOPO_depuis_v3-0.pdf
- Inventaire forestier : https://inventaire-forestier.ign.fr/dataIFN/
- CarHab : https://www.data.gouv.fr/datasets/cartographie-des-habitats-naturels-et-semi-naturels-de-france-carhab
- Préfecture 66, débroussaillement : https://www.pyrenees-orientales.gouv.fr/Actions-de-l-Etat/Agriculture-foret-et-developpement-rural/Foret/Prevention-des-forets-contre-les-incendies/4.-Debroussaillement/Le-debroussaillement
- Arrêté du 23/06/2025 : https://www.pyrenees-orientales.gouv.fr/contenu/telechargement/46004/355373/file/AP_OLD_DDTM-SNAF-2025174-0001_2025-06-23.pdf
- Aléa feu 66 : https://www.data.gouv.fr/datasets/l-alea-feu-par-com-s-066
- PPR incendie de Céret, annexe 1 (2005) : https://www.pyrenees-orientales.gouv.fr/contenu/telechargement/9459/56626/file/Annexe%201-%20évaluation%20de%20l'aléa%20incendie%20de%20végétation.pdf
- Département 66, dossier de presse du 22/07/2026 : https://www.ledepartement66.fr/media/2026/07/DossierPresse_SessionDepartementale_22Juillet2026.pdf

Recherche et Europe
- Réseau hydrique, données : https://doi.org/10.5281/zenodo.162978 ; article : https://doi.org/10.1007/s13595-018-0729-3 (page de l'éditeur en erreur 503, article non lu)
- Globe-LFMC 2.0 : https://doi.org/10.1038/s41597-024-03159-6
- FirEUrisk, Aragoneses et al. 2023 : https://essd.copernicus.org/articles/15/1287/2023/
- EFFIS combustibles : https://forest-fire.emergency.copernicus.eu/about-effis/technical-background/fuels ; licence : https://forest-fire.emergency.copernicus.eu/about-effis/data-license
- Behave, paramètres des modèles : https://github.com/firelab/behave (fichier `src/behave/fuelModels.cpp`, domaine public)
- Scott et Burgan 2005, RMRS-GTR-153 : https://www.fs.usda.gov/treesearch/pubs/9521 (403 depuis le serveur, valeurs reprises de l'article FirEUrisk et de Behave)
- OSO : https://doi.org/10.5281/zenodo.6538910 ; FORMS-T : https://doi.org/10.5281/zenodo.15489231 ; FIRE-RES : https://doi.org/10.5281/zenodo.10218523
