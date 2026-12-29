# Tsunami sur la côte des Pyrénées-Orientales : que peut-on simuler sérieusement ?

Étude du 29/12/2026, relue le même jour par un contradicteur : les changements portent la mention « corrigé au contrôle » ou « ajouté au contrôle ». Accès aux données testés ce jour par requête réelle. « Non vérifié » signale ce qui n'a pas pu être lu à la source. « Essai maison » signale un calcul fait pour cette note, non relu par un spécialiste. Les numéros entre crochets renvoient à la section 7.

## 1. Verdict

**Faisable et crédible, à trois conditions : montrer d'abord la zone à évacuer officielle, proposer des vagues de 0,2 à 1,5 m à la côte (pas un mur d'eau), et calculer la propagation à l'avance.** Le tsunami est un risque faible mais réel dans le 66. Il menace surtout les plages, les ports et les graus.

| Scénario proposé | Hauteur à la côte | Première arrivée | D'où vient le chiffre |
|---|---|---|---|
| 1. Type Boumerdès 2003 (Mw 6,8 à 6,9) | quelques cm au large ; à afficher « moins de 0,2 m, courants dans les ports » | 80 à 100 min | essai maison ; 0,22 m mesuré à Barcelone [8] ; rien de signalé dans le 66 [4] |
| 2. Très fort séisme algérien, rare (Mw 7,5 à 7,8) | 0,1 à 1 m selon la position de la faille | 70 à 100 min | essai maison, loi de Green jusqu'à 1 m de fond. Ajouté au contrôle : le tableau officiel [2] contient un scénario voisin, M 7,8 sur la marge nord algérienne, 95 à 100 min, plus de 0,5 m de Marseille à Menton ; le 66 n'y est pas cité. Le haut de la fourchette (1 m) n'a donc aucun appui officiel |
| 3. Séisme dans le golfe du Lion (M 6,7) | 0,6 m | 60 à 80 min | tableau de l'annexe PCS de la préfecture [2] (valeur donnée pour Agde et Port-la-Nouvelle) |
| 4. Glissement sous-marin dans un canyon, majorant publié | **1,5 m** « Perpignan » | 45 à 80 min selon [2] ; **13 à 30 min possibles** selon l'essai maison | tableau [2], volume 0,055 km³ |

Aucune source ouverte pour cette étude ne donne plus de 1,5 m dans le 66. Les 5 m de la zone à évacuer sont une altitude de sécurité forfaitaire. **Il ne faut pas les présenter comme une hauteur de vague attendue.**

Le modèle probabiliste européen va dans le même sens : pour les séismes, la hauteur à la côte du 66 reste **sous 0,5 m pour une période de retour de 2 475 ans**, même au 84e centile (section 3.1).

Ce qui n'est pas crédible : une inondation rue par rue, une probabilité annuelle par commune, et la méthode de la « baignoire » (tout ce qui est sous la cote est noyé), qui donne à Canet une surface 30 à 120 fois plus grande que la règle d'atténuation italienne (section 3.6).

## 2. Données

| Nom | Producteur | URL d'accès | Format, résolution | Couverture du 66, date | Licence | Test du 29/12/2026 |
|---|---|---|---|---|---|---|
| Fiche réflexe et annexe « PCS tsunami, arc méditerranéen » | MIIAM / DREAL PACA et Cyprès, diffusées par la préfecture 66 | [fiche](https://www.pyrenees-orientales.gouv.fr/index.php/contenu/telechargement/27357/199705/file/fiche%20reflexe%20pcs%20tsunami.pdf), [annexe](https://www.pyrenees-orientales.gouv.fr/index.php/contenu/telechargement/27358/199709/file/annexe%20fiche%20pcs%20tsunami.pdf) | PDF | modèle à adapter par commune, octobre 2018 ; le tableau de scénarios cite Perpignan | non précisée | 200, 0,6 et 7,1 Mo, lus. Le reste du site a ensuite coupé la connexion |
| Zone terrestre à évacuer (ZTAE), statistiques par commune | Université Paul-Valéry Montpellier 3, projet TASOMA, avec l'État | `https://services2.arcgis.com/967KncBtW7Zg8zV1/arcgis/rest/services/Synthese_COMM_OK_Null/FeatureServer/0/query` | JSON, une ligne par commune | **11 communes du 66** | **aucune licence affichée** : demander l'accord | 200, 187 communes lues, totaux conformes à l'article publié |
| ZTAE, tracé | idem | `https://vectortileservices2.arcgis.com/967KncBtW7Zg8zV1/arcgis/rest/services/ZEvacuation_TASOMA_OK/VectorTileServer` ; [carte publique](https://um3.maps.arcgis.com/apps/webappviewer/index.html?id=e4e6a3ffc8a647b7ab3742dd20dadc83) | tuiles vecteur | toute la côte méditerranéenne, 2021 | aucune licence affichée | 200 sur la tuile de Canet, 24 Ko ; tracé non décodé |
| NEAMTHM18, aléa probabiliste | INGV et partenaires (projet TSUMAPS-NEAM) | `https://services.tsunamidata.org/NEAMTHM18/ows` (WFS, WMS) | GeoJSON, CSV ; un point tous les 20 km sur l'isobathe 50 m | 3 points devant le 66 : `med10051`, `med10045`, `med10039` ; 2018 | CC BY 4.0 | 200, 17 points lus entre Barcelone et Marseille |
| Catalogue EMTC 2.0 | INGV | `https://services.tsunamidata.org/ITED-EMTC/ows`, couche `ITED-EMTC:emtc_v2` | GeoJSON | 294 tsunamis en Europe | CC BY 4.0 | 200. L'autre adresse affichée par l'INGV répond 404 |
| Base mondiale des tsunamis | NOAA NCEI | `https://www.ngdc.noaa.gov/hazel/hazard-service/api/v1/tsunamis/runups?country=FRANCE` | JSON | 58 observations en France, **aucune dans le 66** | non vérifiée | 200 |
| Tsunamis côtiers et glissements sous-marins | EMODnet Geology (reprend tsunamis.fr du BRGM) | `https://drive.emodnet-geology.eu/geoserver/ows`, couches `ispra:tsunami_affected_coast_pt2`, `ispra:landslide_pol_250k` | GeoJSON | aucun tsunami dans le 66 ; 32 glissements entre 2,8 et 5,2° E, volume renseigné pour 2 seulement | non vérifiée | 200 |
| MNT de façade golfe du Lion et Côte d'Azur (HOMONIM) | SHOM | `https://services.data.shom.fr/INSPIRE/telechargement/prepackageGroup/MNT_MED100m_GDL_CA_HOMONIM_PBMA_4326_PACK_DL/prepackage/MNT_FACADE_GDL-CA_HOMONIM_NM/file/MNT_FACADE_GDL-CA_HOMONIM_NM.7z` | grilles, 0,001° (111 m), zéro au niveau moyen de la mer | tout le large du 66 (2,9 à 7,9° E), 2015 | Licence Ouverte 1.0, citer le SHOM ; une partie vient de GEBCO, usage non commercial | 200 sur l'en-tête, 89,5 Mo, non téléchargé (limite de 30 Mo) |
| Bathymétrie EMODnet | EMODnet Bathymetry | `https://ows.emodnet-bathymetry.eu/wcs`, `emodnet__mean` | GeoTIFF, 1/16 minute (115 m) | oui, mer et terre | « Fees: NONE, AccessConstraints: NONE » dans le service | 200, 4,2 Mo. 50,6 m au point `med10045`, contre 50,0 m dans NEAMTHM18 |
| Litto3D Languedoc-Roussillon, terre et mer | SHOM et IGN | même service SHOM : `LITTO3D_LR_2009_PACK_DL`, `L3D_MAR_LR_2011_PACK_DL`, `L3D_MAR_LR_2014_2015_PACK_DL` | ASC et XYZ, dalles de 5 km, précision décimétrique | 32 dalles de 2009 dans le secteur, 17 de 2011 et 16 de 2014-2015 (mer seule), de Banyuls à Leucate | Licence Ouverte | 200, dalle marine de Canet 2011 (4,2 Mo) reçue, non ouverte faute d'outil 7z. Dalles 2009 : 13 à 109 Mo ; 2014-2015 : 39 Mo à 1,4 Go |
| MNT LiDAR HD | IGN | `https://data.geopf.fr/wms-r/wms`, `IGNF_LIDAR-HD_MNT_ELEVATION.ELEVATIONGRIDCOVERAGE.LAMB93` | BIL 32 bits, maille au choix | littoral de Canet | Licence Ouverte 2.0 | 200, 7,7 Mo pour 6 × 8 km à 5 m |
| Mosaïque mondiale NOAA | NOAA NCEI | `https://gis.ngdc.noaa.gov/arcgis/rest/services/DEM_mosaics/DEM_global_mosaic/ImageServer/exportImage` | GeoTIFF | Méditerranée occidentale à 1 minute | non vérifiée | 200, 1,6 Mo |
| Marégraphe de Port-Vendres | SHOM (RONIM), diffusé par l'IOC/UNESCO | `https://www.ioc-sealevelmonitoring.org/service.php?query=data&timestart=…&timestop=…&code=ptve&format=json` | JSON, **1 mesure par minute** | Port-Vendres, et Port-la-Nouvelle (`ptln`) au nord | non vérifiée | 200, 361 mesures sur 6 h. L'accès direct du SHOM aux séries répond 403 |

Accès en panne ou introuvables ce jour :

- CENALT, `www.info-tsunami.fr` : 503 à chaque essai. `cenalt.fr` n'est plus un site du CENALT, c'est un nom de domaine en attente chez un bureau d'enregistrement ; ne pas mettre de lien vers lui.
- BRGM : InfoTerre affiche « site momentanément indisponible » et `tsunamis.fr` présente un certificat invalide. Les rapports BRGM n'ont donc pas été lus.
- Géorisques et la Géoplateforme : aucune couche « tsunami » dans leurs listes de services.

### La zone à évacuer officielle dans le 66

Critères : terrains sous 5 m d'altitude, à moins de 200 m de la mer, distance portée à 500 m aux embouchures des fleuves côtiers [6][7]. L'État l'utilise pour les plans ORSEC départementaux [6]. En juin 2021, zone d'évacuation et statistiques étaient notées « FAIT » pour le 66, et les rencontres avec les maires étaient prévues au premier semestre 2021 [3]. Leur suite n'est pas vérifiée.

| Commune | Zone (km²) | Résidents à l'année | Usagers des plages, estimation haute |
|---|---|---|---|
| Canet-en-Roussillon | 3,13 | 3 398 | 27 550 |
| Le Barcarès | 1,62 | 1 742 | 16 181 |
| Argelès-sur-Mer | 1,98 | 623 | 15 594 |
| Saint-Cyprien | 1,82 | 2 446 | 7 429 |
| Torreilles | 1,23 | non renseigné | 7 030 |
| Sainte-Marie-la-Mer | 1,24 | 1 186 | 6 002 |
| Elne | 0,13 | non renseigné | 4 212 |
| Banyuls-sur-Mer | 0,43 | 880 | 2 085 |
| Collioure | 0,13 | 350 | 1 136 |
| Port-Vendres | 0,41 | 229 | 920 |
| Cerbère | 0,12 | 107 | 464 |
| **Total 66** | **12,24** | **10 961** | **environ 88 600** |

Corrigé au contrôle : la couche a deux champs de population, et ils ne disent pas la même chose. Le tableau reprend `POP_RES_2` (10 961 dans le 66). L'autre champ, `POP_COM`, donne 9 371 (total départemental `POP_DEP`), avec environ 16 résidents à Torreilles et 0 à Elne. Rien n'explique l'écart dans la couche : afficher « environ 9 400 à 11 000 résidents » et demander au producteur quel champ utiliser. Source : service `Synthese_COMM_OK_Null` du § 2.

Contrôle : la même couche donne 163 154 résidents et 835 884 usagers des plages pour les 187 communes. L'article publié annonce 164 000 et 830 000, et plus de 29 000 usagers à Canet, un peu plus que la couche [6]. L'unité km² est déduite du total (204 km², contre 20 700 ha publiés [7]).

## 3. Méthode, formules et valeurs

### 3.1 Aléa probabiliste devant le 66 (NEAMTHM18)

Hauteur maximale d'inondation (MIH), en mètres, lue le 29/12/2026. La base ne chiffre rien sous 0,5 m.

| Point | 2 475 ans, moyenne et 84e centile | 9 975 ans, moyenne | 9 975 ans, 84e centile | 0,1 % en 50 ans (environ 50 000 ans), moyenne |
|---|---|---|---|---|
| `med10051`, large de Leucate et du Barcarès | < 0,5 | < 0,5 | 0,64 | 1,02 |
| `med10045`, large de Canet et d'Argelès | < 0,5 | < 0,5 | 0,63 | 0,98 |
| `med10039`, large du cap Béar | < 0,5 | < 0,5 | 0,57 | 0,90 |
| `med10057`, large de Port-la-Nouvelle (Aude), pour comparaison | < 0,5 | 0,74 | 0,99 | 1,66 |

Les colonnes du fichier sont des probabilités de dépassement en 50 ans : `p2e_02` = 2 % = 2 475 ans, `p5e_03` = 0,5 % = 9 975 ans. Vérifié en comparant avec les couches WMS `arp2475` et `arp9975`. Ce modèle ne couvre **que les séismes** et ses auteurs écrivent qu'il ne remplace pas une étude locale [9].

### 3.2 Propagation : Saint-Venant linéaire

- Vitesse : c = √(g·h). Soit 586 km/h par 2 700 m de fond, 113 km/h par 100 m, 80 km/h par 50 m, 36 km/h par 10 m.
- Au large, l'amplitude est minuscule devant la profondeur. Les équations linéaires suffisent :
  - ∂η/∂t + ∇·(h·u) = 0
  - ∂u/∂t + g·∇η = 0
- Source sismique : déformation du fond par la formule d'Okada (1985), transmise telle quelle à la surface. C'est la méthode du CEA [4].
- Taille de faille selon la magnitude, relations du CENALT [5] : Mw = 4,135 + 1,679·log₁₀(L) et Mw = 4,159 + 2,160·log₁₀(W), en km.

Près de la côte, il faut les équations non linéaires avec frottement et assèchement. L'approche du CEA emboîte des grilles de plus en plus fines, jusqu'à 3 m dans les ports [4].

### 3.3 Essai maison : six séismes algériens et l'événement de 2003

Grille d'une minute d'arc (510 × 660), 4 heures de propagation, réflexion totale à la côte, rigidité supposée de 33 GPa, glissement uniforme. Chaque calcul prend environ 25 s sur le serveur.

| Séisme | Amplitude au large, isobathe 50 m du 66 | À 1 m de fond (loi de Green) |
|---|---|---|
| 2003, Mw 6,9, faille de Delouis | 0,005 à 0,009 m | 1 à 2 cm |
| Mw 7,5 au large d'Alger ou de Boumerdès | 0,03 à 0,09 m | 0,1 à 0,2 m |
| Mw 7,5 au large de Jijel | 0,11 à 0,21 m | 0,3 à 0,6 m |
| Mw 7,8 au large d'Alger ou de Boumerdès | 0,07 à 0,15 m | 0,2 à 0,4 m |
| Mw 7,8 au large de Jijel | 0,29 à 0,36 m | 0,8 à 0,95 m |

La position de la faille compte autant que la magnitude. Les Baléares font écran aux séismes du centre de l'Algérie ; ceux de l'est (Jijel) passent mieux. L'article de référence attribue lui aussi la faiblesse du signal dans le golfe du Lion à l'écran des Baléares et au large plateau peu profond [4].

La plus haute vague n'est pas la première. Dans ces calculs, elle arrive souvent 2 à 4 heures après le séisme.

### 3.4 Temps d'arrivée dans le 66

| Lieu | Séisme algérien, première perturbation (essai maison) | Depuis le bord du plateau, fonds de 150 à 1 000 m (essai maison) |
|---|---|---|
| Port-Vendres | 76 à 89 min | 13 à 18 min |
| Argelès | 88 à 91 min (ajouté au contrôle) | 20 à 24 min |
| Canet | 85 à 101 min | 23 à 28 min |
| Le Barcarès | 97 à 100 min (ajouté au contrôle) | 25 à 30 min |
| Leucate (Aude) | 81 à 98 min (au large) | 28 à 33 min |

Ajouté au contrôle : un second calcul, indépendant (plus court temps de trajet à la vitesse √(g·h), bathymétries NOAA et EMODnet du § 2), redonne 84 à 87 min à Port-Vendres et 93 à 97 min à Canet pour un séisme algérien. Depuis le bord du plateau il est un peu plus long que la note : 16 à 20 min à Port-Vendres, 19 à 23 à Argelès, 23 à 28 à Canet, 27 à 31 au Barcarès, 30 à 35 à Leucate (départ sur les fonds de 150 m, puis de 1 000 m). Retenir l'enveloppe des deux, soit 13 à 31 min dans le 66.

L'alerte montante (CENALT vers le COGIC) dispose de 15 minutes au plus, puis la préfecture et les maires relaient [7]. Pour un séisme algérien, il reste environ une heure. Pour un glissement dans un canyon proche, l'alerte peut arriver après la vague.

Désaccord à lever : le tableau de la préfecture donne 45 à 80 min pour le glissement « canyon Lacaze-Hérault » [2]. Il peut s'agir de l'heure de la vague maximale, ou d'un secteur allant jusqu'à Beauduc. À faire trancher par le BRGM ou le CENALT avant tout affichage.

### 3.5 De la vague au large à la côte

- **Loi de Green** : a₂ = a₁·(h₁/h₂)^(1/4). De 50 m à 5 m de fond : × 1,78. De 50 m à 1 m : × 2,66. Valable quand le fond remonte doucement ; elle ne dit rien d'un port ni d'une baie [10].
- **Loi de run-up de Synolakis** : R/d = 2,831·√(cot β)·(H/d)^(5/4), pour une onde solitaire qui ne déferle pas, sur une plage de pente uniforme β [10]. **À ne pas utiliser telle quelle dans le 66.** Elle a été vérifiée sur des pentes de 1:1 à 1:20 environ. Du rivage à l'isobathe 50 m, la pente moyenne est de 1:56 à Banyuls, 1:156 à Canet et Argelès, 1:188 au Barcarès (EMODnet). Appliquée à Canet avec 0,35 m au large, la formule donnerait 3,6 m, contre environ 0,95 m avec le calcul complet ci-dessous.
- **Essai maison, Saint-Venant non linéaire en coupe** (maille 20 m, n de Manning 0,025, pente à terre 1:1000 posée par hypothèse au-dessus de 1,5 m). Une onde de 0,35 m à 50 m de fond monte à 0,8 à 1,1 m au rivage, soit × 2,2 à × 3,2 selon la période (10 ou 20 min) et la commune. Une onde de 1 m monte à 2,0 à 2,4 m.

La loi de Green et la coupe non linéaire donnent donc le même ordre de grandeur, un facteur 2 à 3 entre l'isobathe 50 m et le rivage.

### 3.6 Inondation à terre

Méthode officielle italienne pour les plans d'évacuation [11], simple et documentée :

1. prendre la MIH à 2 500 ans, 84e centile ;
2. multiplier par 3 pour obtenir le run-up de conception ;
3. retirer 1 m de hauteur tous les 200 m vers l'intérieur, 1 m tous les 400 m le long des fleuves ;
4. arrondir ce run-up à la classe supérieure (2, 5, 10, 15, 20, 25 m) ;
5. en traçant la zone, garder 1 m de marge pour l'incertitude du terrain : est inondable ce qui vérifie `run-up ≥ hauteur restante + 1 m`.

Corrigé au contrôle : la note ajoutait 1 m avant d'arrondir. Dans cet ordre, 1,5 + 1 = 2,5 m tomberait dans la classe 5 m et la distance passerait de 400 m à 1 000 m. L'article arrondit d'abord le run-up et n'emploie la marge de 1 m qu'au tracé [11]. Il prend aussi la MIH la plus forte parmi les points situés à moins de 40 km ; Port-la-Nouvelle (`med10057`) reste également sous 0,5 m à 2 475 ans, la conclusion ne change pas.

Dans le 66, une MIH sous 0,5 m donne un run-up sous 1,5 m, donc la classe la plus basse (2 m), et une distance maximale de 400 m sur la plage. Ce résultat est proche des 200 à 500 m français.

Essai maison sur 6 × 8 km autour de Canet (LiDAR HD à 5 m) :

| Niveau d'eau au rivage | Avec perte de 1 m / 200 m | Avec perte de 1 m / 400 m | « Baignoire », sans perte |
|---|---|---|---|
| 0,5 m | 5 ha, 90 m | 8 ha, 170 m | 664 ha, 3,9 km |
| 1,0 m | 15 ha, 190 m | 23 ha, 390 m | 1 058 ha, 3,9 km |
| 1,5 m | 30 ha, 290 m | 44 ha, 590 m | 1 262 ha, 3,9 km |
| 2,0 m | 52 ha, 390 m | 195 ha, 800 m | 1 459 ha, 3,9 km |

La baignoire remplit tout l'étang de Canet par le grau. Un tsunami est une série de vagues de 10 à 30 min : le volume manque pour le faire. Le passage par les graus demande un calcul 2D non linéaire ; ni la baignoire ni la règle d'atténuation ne le décrivent.

### 3.7 Seuils officiels pour colorer la carte

| Niveau | Hauteur H annoncée | Effets | Mise à l'abri |
|---|---|---|---|
| Jaune | H < 0,20 m | courants possibles | information |
| Orange | 0,20 à 0,50 m, run-up < 1 m | courants forts, petites inondations, dégâts dans les ports | au-dessus de 3 m |
| Rouge | H > 0,50 m, run-up > 1 à 2 m | débordements à l'intérieur des terres | au-dessus de 5 m |

Source : fiche et annexe diffusées par la préfecture 66 [1][2]. Les scénarios 2, 3 et 4 peuvent atteindre le niveau rouge.

### 3.8 Ne pas confondre avec un séisme local

- Seuil : un séisme commence à produire un tsunami notable vers la magnitude 6,3 à 6,5, sous la mer ou tout près, et peu profond [5]. Un séisme pyrénéen à terre de magnitude 5 à 6 fait des dégâts par secousse ; il n'entre pas dans ce module.
- Un séisme algérien peut ne pas être ressenti dans le 66. L'absence de secousse ne veut pas dire l'absence de tsunami.
- Un glissement sous-marin peut se produire sans secousse ressentie. À Nice en 1979, aucun séisme n'a été enregistré [12]. Les signes utiles sont alors une mer qui se retire ou monte vite et un bruit inhabituel [1].

Dans l'outil : deux modules séparés, avec un lien seulement si le scénario est un séisme en mer.

### 3.9 Mise en œuvre conseillée

1. Afficher la ZTAE officielle, avec l'accord de l'université et de l'État.
2. Calculer à l'avance les quatre scénarios sur le serveur : Méditerranée occidentale à 1 minute, golfe du Lion à 100 m (SHOM ou EMODnet), puis front de mer à 5 ou 10 m (Litto3D et LiDAR HD) en non linéaire.
3. Livrer au navigateur la hauteur maximale, l'heure d'arrivée et une animation légère. Pas de calcul en direct présenté comme une prévision.
4. Raccorder les zéros : le MNT SHOM est au niveau moyen de la mer, Litto3D et LiDAR HD sont en IGN69. Ajouter un curseur de niveau de la mer (surcote, élévation future).
5. Tester le code sur les cas de la section 4.

## 4. Cas de validation

**Boumerdès, 21/05/2003, 18:44 UTC.** Heures d'arrivée observées et calculées, en minutes après le séisme :

| Marégraphe | Observé (NOAA) [8] | Essai maison | Hauteur observée | Hauteur calculée |
|---|---|---|---|---|
| Palma | 52 | 55 | 0,58 m | 0,10 m |
| Barcelone | 75 | 76 | 0,22 m | 0,014 m |
| Nice | 88 | 84 | 0,06 m | 0,012 m |
| Ajaccio | 76 | 72 | 0,06 m | 0,017 m |
| Sant Antoni (Ibiza) | 68 | 54 | 0,98 m | 0,05 m |
| Valence | 90 | 74 | 0,33 m | 0,03 m |
| Toulon (ajouté au contrôle) | 76 | 84 (calcul du contrôle) | 0,10 m | non calculée |
| Ibiza, port (ajouté au contrôle) | 40 | 47 (calcul du contrôle) | 0,30 m | non calculée |

Les heures sont bonnes à 4 minutes près sur quatre sites, trop courtes d'environ un quart d'heure sur deux, et trop longues de 7 à 8 minutes sur les deux mesures NOAA que la première version ne citait pas (corrigé au contrôle). L'erreur réelle va donc de − 16 à + 8 min : afficher une heure à un quart d'heure près. Les hauteurs sont trop faibles d'un facteur 4 à 20 : une maille d'un kilomètre ou plus ne voit ni les ports ni les baies. Le CEA rencontre le même problème et ne retrouve qu'un quart à un tiers des hauteurs observées, même avec des grilles de 3 m dans les ports [4]. **Conséquence : on peut afficher une heure d'arrivée, pas une hauteur dans un port donné.**

**2003 dans le Roussillon.** L'enquête de terrain a contacté 135 ports français ; 66 d'entre eux étaient en mesure d'observer quelque chose cette nuit-là, 8 ont noté un phénomène, **tous entre Le Lavandou et Menton** [4]. Les effets « dans les ports du Roussillon » ne sont donc pas documentés dans les sources lues. Cela ne prouve pas qu'il ne s'est rien passé : c'était la nuit, hors saison, et les marégraphes français relevaient une mesure toutes les 10 min. Côté catalan, Barcelone a mesuré 0,22 m.

**Autres événements :**

| Date | Ce qui est établi | Utilité pour le 66 |
|---|---|---|
| 01/11/1755, Lisbonne | tsunami atlantique, 5 m à Lisbonne [12] | aucune observation dans le 66 dans les bases lues ; ne pas l'utiliser |
| 31/03/1761, sud-ouest ibérique | oscillations signalées jusqu'à Barcelone [12] | indice d'effets lointains |
| 23/02/1887, Ligurie, Mw 6,3 (EMTC) | run-up maximal mesuré 1,5 m à Imperia, mer montée de 2 m à Cannes et Antibes [12] | cas d'un tsunami local sur la Riviera ; rien dans le 66 dans les bases lues |
| 16/10/1979, Nice | glissement sous-marin, vague de 2,5 à 3,5 m, un mort à Antibes [2] | cas type du glissement ; effet local |
| 1717 Agde, 1841 Sète, 1890 Le Grau-du-Roi | dommages légers, cause inconnue [2][13] | les plus proches au nord ; origine possiblement météorologique (non vérifié) |
| 30/06/1897 | Six-Fours et Barcelone, « côte catalane » [2] | à creuser dans la base du BRGM |

**Tests numériques à passer** (critères NOAA [10]) : conservation du volume à 5 % près, run-up d'une onde solitaire à 5 % près sans déferlement et 10 % avec, cas de Monai Valley à 10 %, cas d'Okushiri à 20 %.
Essai maison déjà fait sur la plage 1:19,85 : écart avec la loi de Synolakis de + 2 %, - 1 % et - 5 % pour H/d = 0,010, 0,019 et 0,030.
La formule d'Okada programmée ici retrouve les deux valeurs de contrôle connues (- 0,002747 et - 0,03564). Au contrôle, une seconde programmation donne - 0,0027474 et - 0,0356386. Le tableau d'origine d'Okada (1985) n'a toujours pas été ouvert : non vérifié.

## 5. Limites et ce qu'il ne faut pas affirmer

**À ne pas affirmer :**

- « Une vague de 5 m est attendue. » Les 5 m sont une altitude de sécurité, marge et montée de la mer comprises.
- « Le tsunami de 2003 a frappé les ports du Roussillon. » Aucune source lue ne le dit.
- « Une chance sur 2 475 par an. » Le modèle dit que la hauteur est inférieure à 0,5 m à cette période de retour, pour les seuls séismes. Il n'existe pas ici de probabilité publiée pour les glissements.
- « Vous avez une heure pour évacuer. » C'est vrai pour l'Algérie, faux pour un glissement proche.
- « Hors de la zone colorée, vous êtes en sécurité. » La zone est forfaitaire.

**Limites de cette note :**

- Le tableau des scénarios [2] vient de calculs à mailles de 750 à 2 250 m, repris de l'observatoire des risques de PACA. Le rapport d'origine, sans doute du BRGM, n'a pas pu être ouvert. Le chiffre de 1,5 m est donc de seconde main.
- La littérature sur les glissements du golfe du Lion (volumes, âges, fréquence) n'a pas été dépouillée : le quota de recherche web du jour a été atteint. EMODnet recense 21 objets côté français, dont 18 datés de l'Holocène, presque tous sans volume.
- Non vérifié au contrôle : les amplitudes des essais maison (§ 3.3 et 3.5) et les surfaces de Canet (§ 3.6) n'ont pas été refaites ; seuls les temps de trajet, la loi de Green et la formule de Synolakis l'ont été.
- Les essais maison supposent un glissement uniforme, des failles placées à la main, une réflexion totale et aucun frottement au large. Ce sont des ordres de grandeur.
- La résonance des ports, les tourbillons, les débris, l'érosion du cordon et l'effet des bâtiments ne sont pas calculés.
- Le guide néo-zélandais à l'origine de la règle « 1 m par 200 m » répond 403 ; la règle est citée d'après l'article italien [11].

**Affichage :** pas de liste de points faibles d'ouvrages, pas de détail sur les établissements sensibles situés dans la zone. La couche publique en contient ; l'outil ne doit pas les reprendre.

**Mention à afficher :** « Scénario indicatif, non officiel. En cas d'alerte ou de signe anormal de la mer, quittez le rivage à pied vers un point haut et suivez les consignes de la mairie et de la préfecture. »

## 6. Cas d'usage

1. **Volet tsunami du plan communal de sauvegarde.** Zone à évacuer, seuils de 3 et 5 m, temps de marche vers les points hauts. La fiche de l'État demande justement ces calculs par secteur [1].
2. **Exercice d'alerte.** Dérouler le scénario algérien minute par minute : séisme, message CENALT, relais, première vague, vague maximale deux heures plus tard, fin d'alerte.
3. **Information du public et des campings en été.** Comparer environ 9 400 à 11 000 résidents (corrigé au contrôle, voir § 2) et environ 88 600 personnes sur les plages, et montrer les signes naturels qui remplacent l'alerte si la source est proche.
4. **Ports.** Expliquer pourquoi 20 à 50 cm suffisent à causer des dégâts dans un port [1], avec les courbes en direct du marégraphe de Port-Vendres.

## 7. Sources

1. Fiche réflexe type PCS tsunami, arc méditerranéen, préfecture 66 : https://www.pyrenees-orientales.gouv.fr/index.php/contenu/telechargement/27357/199705/file/fiche%20reflexe%20pcs%20tsunami.pdf
2. Annexe de la fiche PCS tsunami, octobre 2018 (scénarios p. 4, projet ALDES sur Sanary p. 7) : https://www.pyrenees-orientales.gouv.fr/index.php/contenu/telechargement/27358/199709/file/annexe%20fiche%20pcs%20tsunami.pdf
3. Atelier « risque tsunami arc méditerranéen », DREAL PACA, 01/07/2021 (avancement par département p. 27, ALDES p. 32) : https://www.dre.paca.developpement-durable.gouv.fr/IMG/pdf/atelier_web_tsunami_arcmed_2021-07-01.pdf
4. Sahal et al. (2009), tsunami du 21 mai 2003 sur la côte française, NHESS 9, 1823-1834 : https://nhess.copernicus.org/articles/9/1823/2009/nhess-9-1823-2009.pdf
5. Gailler et al. (2013), outils de simulation du centre d'alerte français, NHESS 13, 2465-2482 : https://nhess.copernicus.org/articles/13/2465/2013/nhess-13-2465-2013.pdf
6. Carles et al. (2023), Combien de personnes évacuer en cas de tsunami, Institut des Risques Majeurs : https://www.irma-grenoble.com/01actualite/01articles_afficher.php?id_actualite=775
7. Douvinet et al. (2024), perception du risque et de l'alerte tsunami, NHESS 24, 715 : https://nhess.copernicus.org/articles/24/715/2024/nhess-24-715-2024.pdf
8. NOAA NCEI, observations de tsunamis : https://www.ngdc.noaa.gov/hazel/hazard-service/api/v1/tsunamis/runups?country=SPAIN&minYear=1850&itemsPerPage=200 (même adresse avec `FRANCE`)
9. Basili et al. (2021), The making of NEAMTHM18, Frontiers in Earth Science 8, 616594 : https://www.frontiersin.org/articles/10.3389/feart.2020.616594 ; données : https://doi.org/10.13127/tsunami/neamthm18
10. Synolakis et al. (2007), critères NOAA pour les modèles de tsunami, OAR PMEL-135 (lois de Green et de run-up en annexe A) : https://www.pmel.noaa.gov/pubs/PDF/syno3053/syno3053.pdf ; article d'origine de 1987, résumé seul lu : https://doi.org/10.1017/S002211208700329X
11. Tonini et al. (2021), cartes d'inondation pour l'évacuation en Italie, Frontiers in Earth Science 9, 628061 : https://www.frontiersin.org/journals/earth-science/articles/10.3389/feart.2021.628061/pdf
12. EMTC 2.0, catalogue euro-méditerranéen des tsunamis, INGV : https://doi.org/10.13127/tsunami/emtc.2.0
13. EMODnet Geology, côtes touchées par des tsunamis, d'après tsunamis.fr (BRGM) : https://drive.emodnet-geology.eu/geoserver/ows?service=WFS&request=GetCapabilities&version=1.1.0
14. Projet TASOMA, université Paul-Valéry Montpellier 3 (carte et statistiques de la zone à évacuer) : https://storymaps.arcgis.com/stories/caabb106dd684f67ab758e3ec14f2ad5
15. SHOM, métadonnées du MNT HOMONIM golfe du Lion : https://services.data.shom.fr/geonetwork/INSPIRE?service=CSW&version=2.0.2&request=GetRecordById&Id=MNT_MED100m_GDL_CA_HOMONIM_WGS84_NM_ZNEG.xml&elementSetName=full&outputSchema=http://www.isotc211.org/2005/gmd
16. USGS, séisme du 21/05/2003 (Mw 6,8) : https://earthquake.usgs.gov/earthquakes/eventpage/usp000bxpg (identifiant lu par l'API, page non ouverte)
17. Sénat, rapport r09-653 sur les tsunamis, auditions (golfe du Lion touché plus tard et plus marginalement) : https://www.senat.fr/rap/r09-653/r09-65311.html
