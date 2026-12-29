# Incendies historiques des Pyrénées-Orientales : données et cas de validation

Sources ouvertes et accès testés le 29/12/2026. « Notre calcul » signale un chiffre produit pour cette étude, à ne pas présenter comme officiel. « Non vérifié » signale ce que nous n'avons pas pu ouvrir à la source. Sauf mention contraire, les heures sont locales (heure d'été = UTC + 2).

## 1. Verdict de faisabilité

Faisable et crédible pour valider un modèle de propagation sur trois feux : Trévillach (4 juillet 2026), Saint-André (14 août 2023), Cerbère-Banyuls (16 avril 2023). Pour chacun, on a un départ, une heure, un vent mesuré et des surfaces ou des vitesses à des heures connues, en grande partie de source officielle.

Partiel pour quatre autres (Opoul-Périllos 2022, Montalba-le-Château 2016, Camélas-Castelnou 2024, Tarerach 2005) : surface finale, heure d'alerte et vent sont solides, la progression heure par heure ne l'est pas.

Non crédible pour rejouer un feu d'avant 2005 (Aspres 1976, Albères 1986) : pas de périmètre vectoriel trouvé, heures arrondies, végétation différente. Ces feux servent de mémoire, pas de validation.

Trois faits à retenir :
- Le feu de Trévillach de juillet 2026 (4 900 ha « parcourus » selon la préfecture) est le plus grand du département depuis celui des Aspres du 28 juillet 1976 (6 600 ha dans la BDIFF). Le Conseil départemental écrit « depuis plus de cinquante ans » [S5], ce qui est faux à trois semaines près. C'est aussi le mieux documenté.
- Pour ce même feu, la surface va de 3 265 ha (satellite à très haute résolution) à 4 900 ha (préfecture). Une surface sans définition ni source n'a pas de sens.
- Le site public de Prométhée n'existe plus : `http://promethee.com` renvoie vers la BDIFF, qui sert désormais les feux du 66 depuis 1974.

## 2. Données

| Nom | Producteur | URL d'accès exacte | Format, résolution | Couverture du 66 | Date | Licence | Test fait |
|---|---|---|---|---|---|---|---|
| BDIFF, liste et export | IGN pour le ministère de l'Agriculture | recherche : https://bdiff.agriculture.gouv.fr/incendies (paramètres GET `if[deprts][value]=66`, `if[dateAlerteDeb][date]=01/01/1973`…), puis https://bdiff.agriculture.gouv.fr/incendies/zip avec le même cookie de session | ZIP contenant un CSV (0,6 Mo) et deux PDF ; un feu par ligne, localisé à la **commune** seulement | 5 458 feux, 1974 à 2025 | l'année N paraît après validation, entre décembre et avril N+1 ; 2026 pas encore diffusée | **contradictoire** : Licence Ouverte 2.0 sur data.gouv.fr, mais les mentions légales jointes à l'export interdisent la vente et tout usage commercial | 200, ZIP de 675 Ko lu et dépouillé |
| Prométhée | ex-base zonale méditerranéenne | http://promethee.com | remplacé par la BDIFF | voir BDIFF | — | — | 200 après redirection vers la BDIFF ; `https://www.promethee.com` : erreur de certificat ; `/incendies` : 404 |
| EFFIS, surfaces brûlées | Commission européenne (JRC), Copernicus | https://maps.effis.emergency.copernicus.eu/effis?service=WFS&request=GetFeature&version=2.0.0&typeNames=ms:modis.ba.poly&bbox=42.60,2.40,42.75,2.70,urn:ogc:def:crs:EPSG::4326&outputFormat=application/json;%20subtype=geojson | WFS : GeoJSON, GML, CSV, ZIP ; polygones, MODIS 250 m affiné par Sentinel-2 à 20 m depuis 2018 ; vise les feux d'environ 30 ha et plus | 155 polygones étiquetés 66 dans notre emprise, juin 2016 à septembre 2026 | tenue à jour | CC BY 4.0 | 200, 1,27 Mo en GML et 220 Ko en GeoJSON ; appel direct depuis un navigateur autorisé (CORS `*`) |
| Copernicus EMS, activation EMSR889 « Trévillach » | Copernicus EMS, à la demande du COGIC | https://rapidmapping.emergency.copernicus.eu/backend/dashboard-api/public-activations/?code=EMSR889 ; périmètre du 05/07 : https://rapidmapping-viewer.s3.eu-west-1.amazonaws.com/EMSR889/AOI01/FEP_PRODUCT/EMSR889_AOI01_FEP_PRODUCT_observedEventA_v1.json ; périmètre du 08/07 : même racine, `GRA_PRODUCT/EMSR889_AOI01_GRA_PRODUCT_observedEventA_v1.json` | GeoJSON ; Sentinel-2 (05/07, 10:36) puis satellite Legion à très haute résolution (08/07, 08:40) | un feu | juillet 2026 | accès libre, réutilisation et adaptation permises, source à citer ; aucune garantie | 200, 0,3 Mo et 20,9 Mo ; surfaces recalculées : 1 037 et 3 264 ha |
| Copernicus EMS, activation EMSR682 « Portbou » | idem | même API, `code=EMSR682` | — | feu espagnol du 4 août 2023, à la frontière | août 2023 | idem | 200 pour la fiche ; périmètre non téléchargé |
| FIRMS, archives annuelles par pays | NASA | https://firms.modaps.eosdis.nasa.gov/data/country/viirs-snpp/2023/viirs-snpp_2023_France.csv (idem `viirs-jpss1`, `modis`, autres années) | CSV ; points de 375 m (VIIRS) ou 1 km (MODIS), heure UTC | France entière | testé : 2005 (MODIS), 2016, 2022 à 2025 ; **2026 absente (404)** | données ouvertes de la NASA ; clause exacte non vérifiée | 200, 0,2 à 1,3 Mo par an |
| FIRMS, API | NASA | https://firms.modaps.eosdis.nasa.gov/api/area/csv/{clé}/VIIRS_SNPP_NRT/1.7,42.3,3.2,42.95/5/2026-07-04 | CSV | oui | — | — | 400 « Invalid MAP_KEY » : clé gratuite sur inscription, non demandée |
| Météo horaire des stations | Météo-France | https://meteofrance.s3.sbg.io.cloud.ovh.net/data/synchro_ftp/BASE/HOR/H_66_latest-2025-2026.csv.gz ; https://meteofrance.s3.sbg.io.cloud.ovh.net/data/synchro_ftp/BASE/HOR/H_66_previous-2020-2024.csv.gz ; décennies : `H_66_2010-2019.csv.gz`, `H_66_2000-2009.csv.gz`, `H_66_1970-1979.csv.gz` | CSV compressé ; vent moyen sur 10 min, rafale, direction, température, humidité ; **heures UTC**, vent en m/s | toutes les stations du 66 | mise à jour quotidienne pour les deux dernières années | Licence Ouverte 2.0 | 200, 1,4 à 61 Mo ; lus en flux, sans stockage |
| Points de situation « Trévillach » | Préfecture 66 | https://www.pyrenees-orientales.gouv.fr/Actualites/Communique-de-presse/Annee-2026/Juillet-2026 | HTML | un feu | 5 au 7 juillet 2026 | etalab-2.0 sauf mention contraire (pied de page du site, relevé au contrôle) | 200 pour les n° 6, 7, 8, 9, 10, 12 ; n° 1 à 5 et 11 non trouvés |
| Retour d'expérience Saint-André, version grand public | SDIS 66 | https://ledepartement66.fr/wp-content/uploads/2024/11/SDIS-RETEX-Saint-Andre-Version-GRAND-PUBLIC-LABO-PO-1.pdf | PDF, 23 p. | un feu | mis en ligne en novembre 2024 | non précisée | 200, 9,3 Mo, lu |
| Retour d'expérience Camélas | DDTM 66, ONF | https://pnrs.ensosp.fr/content/download/50225/807776/file/RETEX_FEN_Feu%20de%20CAMELAS_DDTM66.pdf | PDF | un feu | — | non précisée | **délai dépassé** (4 essais) : non lu |
| Géocodage des lieux-dits | IGN, Géoplateforme | https://data.geopf.fr/geocodage/search?q=col%20des%20Auzines%20Tr%C3%A9villach&index=poi | JSON | oui | — | non vérifiée | 200 |

Points à connaître avant d'utiliser ces données :
- **La BDIFF ne donne pas de point de départ.** La carte du site place le feu sur le chef-lieu. Le point doit venir d'un communiqué, d'un retour d'expérience ou du premier passage satellite.
- **La commune et la date peuvent différer.** Le feu parti du site de Peyrefite, à Cerbère, est classé à Banyuls-sur-Mer. Le feu de Saint-André est classé à Argelès-sur-Mer. À Calce, la BDIFF donne 132 ha le 30/07/2022, EFFIS 174 ha le 08/08/2022 : écart non expliqué.
- **EFFIS a des trous.** Le feu de Saint-André (404 ha) n'y figure pas : zéro polygone sur la zone en 2023.
- **Les heures EFFIS** sont celles de détections satellite, pas du départ. Elles semblent en UTC : pour Camélas, EFFIS indique 12:55 alors que l'alerte est à 14:38 locale, soit 12:38 UTC.
- **Contours officiels** : aucun jeu « contours de feux » du 66 trouvé sur data.gouv.fr par recherche simple, alors que l'Hérault et la Corse-du-Sud en publient. À demander à la DDTM 66.
- **Selon le SDIS lui-même, une station peut mal décrire le feu** : voir le cas B, corrigé au contrôle.
- Les PDF de bilan 2022 de la préfecture répondent « 401, vous n'êtes pas connecté ». Nous n'avons pas cherché à contourner.

### Statistiques tirées de la BDIFF (notre calcul, type « forêt »)

- 5 458 feux et 59 670 ha de 1974 à 2025.
- 94 feux de 100 ha ou plus (1,7 % des feux) font 43 030 ha, soit 72 % de la surface.
- 2016 à 2025 : 1 164 feux et 6 784 ha, environ 680 ha par an. L'État parle d'environ 500 ha par an sur dix ans [S6].
- Années les plus lourdes : 1978 (10 899 ha), 1976 (9 983), 1986 (5 628), 2005 (2 368).
- La saisie d'avant 2006 vient de l'ancien formulaire ; les surfaces rondes des années 1970 sont des estimations.

### Feux d'au moins 100 ha depuis 2022 et choix de grands feux antérieurs

Corrigé au contrôle : pour les années d'avant 2022, ce tableau est un choix, pas un classement. Il manque quatre feux plus grands que plusieurs de ceux qui y figurent : Campôme le 31/08/1978 (2 000 ha), Montalba-le-Château le 18/09/1978 (1 800 ha), Bouleternère le 23/09/1978 (1 800 ha) et Sournia le 28/07/1976 (1 500 ha), tous dans la BDIFF.

| Date et heure d'alerte | Commune (BDIFF) | BDIFF (ha) | EFFIS (ha) |
|---|---|---|---|
| 28/07/1976 12:30 | Corbère-les-Cabanes (Aspres) | 6 600 | — |
| 12/09/1978 18:30 | Port-Vendres | 2 500 | — |
| 20/07/1986 00:40 | Campôme | 1 260 | — |
| 21/07/1986 05:30 | Banyuls-sur-Mer (Albères) | 1 500 | — |
| 26/08/1989 13:10 | Opoul-Périllos (Corbières) | 1 500 | — |
| 27/08/2000 20:00 | Port-Vendres | 500 | — |
| 22/08/2005 14:13 | Tarerach | 1 970 | — |
| 11/08/2016 07:52 | Montalba-le-Château | 1 308 | 1 452 |
| 28/06/2022 11:26 | Opoul-Périllos | 942 | 1 069 |
| 30/07/2022 16:08 | Calce | 132 | 174 (daté du 08/08) |
| 16/04/2023 09:16 | Banyuls-sur-Mer | 724,5 (mesurée) | 770 en France, 142 en Espagne |
| 14/08/2023 17:05 | Argelès-sur-Mer | 404,3 (mesurée) | absent |
| 12/09/2024 14:38 | Camélas | 231,1 (mesurée) | 237 |
| 04/07/2026 19:31 (préfecture) | Trévillach | à paraître | 4 307 en cinq polygones |

En 2025, la BDIFF ne compte que 30 feux et 21 ha dans le 66. En 2026, hors Trévillach, le plus grand polygone EFFIS du département est à Salses-le-Château (55 ha, 14 septembre).

Pour les Aspres en 1976, l'État écrit « près de 10 000 ha » [S6] et la BDIFF 6 600 ha pour le feu principal (un autre feu de 1 500 ha est daté du même jour à Sournia). Les deux chiffres doivent être cités ensemble.

Corbières audoises, août 2025 (hors 66, voisin) : EFFIS donne 11 391 ha (polygone 276934) ; la presse cite 17 000 ha parcourus dont 11 000 détruits. Même écart de définition qu'à Trévillach.

## 3. Méthode et formules

### 3.1 Protocole de rejeu

1. Partir du point et de l'heure du tableau, sur le relief et la végétation d'avant le feu.
2. Forcer le vent avec les mesures horaires de la station indiquée, puis le corriger par le relief. Garder la rafale comme borne haute.
3. Ne rien régler sur le cas testé. Si un réglage est nécessaire, le faire sur un feu et tester sur les autres.
4. Comparer d'abord les premières heures, avant que la lutte domine. Un modèle de propagation libre doit dépasser l'observé ensuite, et c'est normal.
5. Lancer un ensemble (par exemple vent ± 20 % et ± 15°, départ ± 200 m : valeurs proposées, à justifier) et afficher une plage, pas un trait.

### 3.2 Notes de comparaison

Avec O la surface observée et S la surface simulée au même instant [S11] :
- Sørensen = 2 |S ∩ O| / (|S| + |O|)
- Jaccard = |S ∩ O| / |S ∪ O|
- Kappa = (Pa − Pe) / (1 − Pe), avec Pa l'accord constaté et Pe l'accord dû au hasard
- Erreur de vitesse = (V simulée − V observée) / V observée

Les notes de forme supposent un périmètre daté. Pour une surface seule, on ne compare que les hectares.

### 3.3 Ce qu'on peut attendre d'un bon modèle

- **Forme.** Filippi et al. (2014) ont rejoué 80 feux corses tirés de Prométhée, sans réglage, avec quatre modèles. En prenant pour chaque feu le meilleur des quatre, le Jaccard médian est de 0,27, la moyenne de 0,29 et le maximum de 0,72 (notre calcul sur leur tableau A1) [S11].
- **Vitesse.** Cruz et Alexander (2013), sur 49 jeux et 1 278 observations : erreur moyenne de 20 à 310 % selon les jeux, plus de la moitié des jeux entre 51 et 75 %, sous-estimation dans 75 % des jeux. Ils proposent ± 35 % comme objectif raisonnable [S12].

Seuils proposés pour l'outil (notre choix) : vitesse à ± 35 % sur Saint-André ; Jaccard d'au moins 0,3 sur Trévillach à 17 h et sur Cerbère. En dessous, l'outil affiche « ordre de grandeur, non validé ».

### 3.4 Conversions

- m/s × 3,6 = km/h.
- Vent de station : moyenne sur 10 minutes à 10 m du sol ; la rafale est le maximum dans l'heure.
- Contrôle géométrique : pour une ellipse de rapport longueur/largeur r, L = √(4·A·r/π).

## 4. Cas de validation

### Cas A : Trévillach, 4 juillet 2026 (le plus complet)

Départ : 19:31 [S1], au col des Auzines selon un article de presse [P1]. Coordonnées IGN du col : 42,7096 N, 2,5132 E. Le coin nord-ouest des périmètres satellite passe à 0,2 km de ce point (notre calcul), ce qui conforte le lieu.

| Heure locale | Temps écoulé | Surface (ha) | Autre fait | Source |
|---|---|---|---|---|
| 04/07 19:31 | 0 | 0 | départ | [S1] |
| 04/07 21:45 | 2 h 14 | 220 | — | préfecture, reprise par [P1] |
| nuit, puis matin du 05/07 | — | environ 930, puis près de 1 000 | « plus en propagation libre » | préfecture, reprise par [P2] |
| 05/07 12:36 (10:36 UTC) | 17 h 05 | 1 037 | point le plus éloigné à 8,6 km du col, cap 117° | [S7], distances : notre calcul |
| 05/07 15:00 | 19 h 29 | 1 650 | 18 km de lisières, tête à « Casenoves » (Casesnoves, Ille-sur-Têt), à 8,2 km du col (notre calcul) | [S1] |
| 05/07 22:30 | 26 h 59 | 4 500 | appel à évacuer 26 communes à 21:30 | [S2] |
| 06/07 12:00 | 40 h 29 | 4 649 | vent en nette baisse, humidité vers 10 % | [S3] |
| 06/07 19:00 et 07/07 15:00 | 47 h et 67 h | 4 900 | pas encore fixé ; vitesse maximale donnée après coup : 2 km/h, avec sauts de feu | [S4] |
| 08/07 10:40 (08:40 UTC) | 85 h | 3 265 brûlés | point le plus éloigné à 10,8 km, cap 151° | [S7] |

Feu fixé le 11 juillet à 18:30 selon la presse [P3].

Ce que dit la géométrie (notre calcul) :
- 220 ha en 2 h 14 donnent, pour une ellipse de rapport 2 à 3, une longueur de 2,4 à 2,9 km, soit 1,1 à 1,3 km/h en moyenne. C'est cohérent avec le maximum de 2 km/h.
- De 15:00 à 22:30 le 5 juillet : 2 850 ha en 7 h 30, soit 380 ha par heure en moyenne.

Vent mesuré à Ille-sur-Têt (station à 8 km, 158 m d'altitude) :

| Période | Vent moyen | Rafale | Direction | Température | Humidité |
|---|---|---|---|---|---|
| 04/07, 18 h à 21 h | 1 à 7 m/s | 8 à 16 m/s (58 km/h au plus) | nord-ouest puis ouest | 30 à 35 °C | 20 à 24 % |
| nuit | 3 à 4 m/s | 6 à 10 m/s | ouest | 22 à 30 °C | 23 à 44 % |
| 05/07, 11 h à 19 h | 5 à 7 m/s | 12 à 16 m/s (59 km/h au plus) | nord-ouest | 34 à 37 °C | 11 à 19 % |
| 06/07, 14 h à 20 h | 2 à 5 m/s | 6 à 9 m/s | **est** | 36 à 38 °C | 13 à 18 % |

Ce cas teste quatre choses à la fois : l'air très sec avec un vent modéré, le calme de la nuit, la reprise de l'après-midi, la bascule du vent à l'est le troisième jour. Il teste aussi les sauts de feu, dont un modèle sans brandons ne rendra pas compte.

### Cas B : Saint-André, 14 août 2023 (le meilleur pour la vitesse)

Alerte à 17:05 (BDIFF). Feu maîtrisé le 15 août à 13:11, éteint le 20 août à 17:30, bilan 404 ha [S8]. Le point de départ figure sur une image du retour d'expérience (page 16), sans coordonnées : à relever sur l'orthophoto, non fait.

Vitesse du feu relevée par le SDIS 66 [S8] :

| Heure | 17:20 | 17:30 | 17:35 | 17:50 | 18:00 | 18:10 | 18:30 |
|---|---|---|---|---|---|---|---|
| Vitesse (m/h) | 800 | 700 | 1 120 | 1 270 | 1 520 | 1 625 | 1 325 |

- Distance parcourue de 17:20 à 18:30 en suivant cette courbe : environ 1,5 km (notre calcul).
- La direction du SDIS cite moins de 55 minutes pour atteindre les portes du village [S9].
- **Corrigé au contrôle.** L'article [S9] parle de 66 ha brûlés en une heure « au plus fort de l'incendie ». Le graphique du SDIS (page 13 de [S8]) dit autre chose : 66 ha est la surface totale à 18:00, 55 minutes après l'alerte. Au plus fort, le feu a pris 75 ha en 15 minutes (18:00 à 18:15) et 174 ha entre 18:00 et 19:00.

Surface brûlée relevée par le SDIS 66, ajoutée au contrôle (page 13 de [S8]) :

| Heure | 18:00 | 18:15 | 18:30 | 18:45 | 19:00 | 19:15 | 19:30 | 19:45 | 20:00 | 20:30 | 20:45 |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Surface (ha) | 66 | 141 | 170 | 205 | 240 | 275 | 309 | 334 | 358 | 390 | 404 |

Avant 18:00, les étiquettes se chevauchent et ne sont pas lisibles avec certitude. La page 16 montre en plus des contours successifs du feu sur une photo aérienne, sans heure écrite. Ce cas permet donc de tester la surface tous les quarts d'heure, et la forme si le SDIS 66 fournit les contours datés.
- **Ce n'était pas la tramontane.** Le bulletin cité par le SDIS décrit un vent de sud assez fort et turbulent, avec effet de foehn au pied des Albères. Relevé sur place de 18:39 à 18:47 : 43 % du temps au sud-est, le reste dispersé [S8].
- Station du Perthus (12,7 km) de 16 h à 19 h : sud, 6 à 9 m/s, rafales de 15 à 19 m/s (69 km/h), 32 à 34 °C, humidité 30 à 33 %. **Le SDIS retient des conditions plus dures sur place** (ajouté au contrôle, page 4 de [S8]) : rafales de 80 km/h, 39,4 °C au plus sur le secteur, humidité sous 30 %. Un rejeu avec la seule station partirait d'un air trop frais d'environ 5 °C.
- La presse a donné plus de 480 ha à 22:00 [P4], 19 % de plus que la mesure finale.

Un vent uniforme pris au Perthus (plein sud) ne rendra pas la dispersion relevée sur place : ce cas teste le vent local autant que le feu.

### Cas C : Cerbère-Banyuls, 16 avril 2023 (feu de vent fort, air frais)

Départ : alerte à 09:16 (BDIFF), « vers 9 h 30 sur le site de Peyrefite » selon la préfecture reprise par [P5]. Repère IGN : cap de Peyrefite, 42,4568 N, 3,1662 E, à 0,6 km du périmètre EFFIS ; le point exact est donc un peu à l'intérieur des terres (non vérifié).

| Heure locale | Temps écoulé | Surface (ha) | Source |
|---|---|---|---|
| 09:16 | 0 | 0 | BDIFF |
| 17:30 | 8 h 14 | 668 | préfecture, reprise par [P5] |
| 19:00 | 9 h 44 | environ 680 | [P6] |
| 21:45 | 12 h 29 | plus de 930, frontière passée | [P5] |
| bilan | — | 724,5 mesurés côté français | BDIFF |
| bilan satellite | — | 770 en France, 142 en Espagne, soit 912 | EFFIS |

- Longueur : le point le plus éloigné du périmètre français est à 4,3 km du cap ; 4,8 km côté espagnol (notre calcul).
- Le feu est d'abord allé vers Banyuls le long de la voie ferrée, puis la tramontane l'a poussé vers Cerbère [P5]. Un modèle à vent constant ratera ce premier mouvement.
- Vent au cap Béar (6,5 km, station très exposée) de 9 h à 20 h : nord-ouest, 22 à 27 m/s en moyenne (80 à 98 km/h), rafales jusqu'à 35 m/s (125 km/h). La préfecture parle de plus de 80 km/h avec des rafales à 120 km/h dans les reliefs [P5].
- Température de 13 à 16 °C, humidité de 41 à 57 %.

Leçon pour l'outil : ce feu a brûlé plus de 700 ha en France par temps frais, en avril. Un modèle qui fait dépendre le danger surtout de la chaleur échouera ici.

### Cas D à G : contrôle de la surface finale et de l'axe

| Cas | Départ | Surface finale | Vent mesuré pendant le feu | Progression connue |
|---|---|---|---|---|
| D. Opoul-Périllos, 28/06/2022 | alerte 11:26, point non trouvé | 942 (BDIFF), 1 069 (EFFIS), environ 1 150 (presse) | Perpignan, 12,6 km : nord-ouest, 5 à 8 m/s, rafales 12 à 15,5 m/s, 26 à 30 °C, 31 à 38 % | 960 ha vers 22:00 [P7] ; une autre source donne 180 ha à 19:00 : chronologie peu sûre |
| E. Montalba-le-Château, 11/08/2016 | alerte 07:52, bord de route, point non trouvé | 1 308 (BDIFF), 1 452 (EFFIS) | Eus, 10,5 km : rafales de 12 à 17 m/s ; Caixas : rafales jusqu'à 22 m/s (79 km/h), nord-ouest | 250 à 300 ha vers 15:00 [P8] ; à 14:20, VIIRS voit déjà 56 points chauds |
| F. Camélas-Castelnou, 12/09/2024 | alerte 14:38, point dans le retour d'expérience non lu | 231 (BDIFF), 237 (EFFIS) | Caixas, 3,2 km : nord-ouest, 8 à 13 m/s, rafales jusqu'à 28 m/s (100 km/h), 17 à 19 °C, 35 à 50 % | 400 ha annoncés à 18:30, 500 à 20:00 [P9] : le double de la mesure finale |
| G. Tarerach, 22/08/2005 | alerte 14:13 | 1 970 (BDIFF) | Eus, 7,6 km : nord-ouest, rafales 20 m/s ; Saint-Paul-de-Fenouillet : rafales 25 m/s, 22 à 23 °C | le feu saute la Têt et la RN 116 (presse) ; quatre passages MODIS |

Référence documentaire seulement : Aspres, 28 juillet 1976, 12:30, Corbère-les-Cabanes. Perpignan ce jour-là : nord-ouest, 8 à 10 m/s en moyenne, 27 à 32 °C, 29 à 41 % d'humidité.

### Ordre conseillé

B pour la vitesse et pour la surface tous les quarts d'heure (corrigé au contrôle), A pour l'aire et la forme à 17 h, C pour le vent fort et l'air frais, F pour un feu court bien mesuré. D, E et G ensuite.

## 5. Limites et ce qu'il ne faut pas affirmer

- Ne pas écrire « validé par les pompiers » ni « conforme au SDIS 66 ». Nous utilisons des documents publics ; aucun service n'a relu l'outil.
- Ne pas donner une surface sans sa définition. « Parcourue » inclut des zones non brûlées et des parcelles agricoles ; « brûlée » vient souvent du satellite, qui efface les îlots plus petits que son pixel.
- Ne pas utiliser les surfaces annoncées pendant le feu comme des mesures. Dans nos cas, elles vont de la sous-estimation au double du bilan final.
- Ne pas présenter la surface finale comme un test de propagation : elle dépend de la lutte (860 pompiers et 15 avions à Trévillach).
- Le vent de station n'est pas le vent sur le feu. À la même heure, deux stations distantes de 10 à 25 km diffèrent parfois de plus d'un facteur 2 (Eus et Caixas le 11/08/2016, Le Perthus et cap Béar le 14/08/2023).
- Trois cas solides ne suffisent pas à valider un modèle pour tout le département. Rien ne couvre bien la Cerdagne, le Capcir, le Haut-Vallespir ni les feux d'hiver. EFFIS montre beaucoup de polygones de janvier à mars, mais il ne distingue pas les incendies des brûlages dirigés [S13].
- FIRMS n'est pas une chronologie : quelques passages par jour, points manqués par vent fort ou fumée. À Cerbère, seulement 17 points sur un passage.
- Ne pas afficher la cause d'un feu à l'échelle d'une commune, même si la BDIFF la donne : cela peut désigner des personnes.
- Ne pas afficher les bâtiments touchés à l'unité (présents dans EMSR889), ni les équipements de lutte ou les points faibles d'ouvrages.
- Ne pas exploiter commercialement la BDIFF avant d'avoir une réponse écrite du ministère sur la contradiction de licence.

## 6. Cas d'usage

1. **Page « l'outil face à la réalité ».** Montrer le feu simulé et le périmètre observé côte à côte, avec l'écart chiffré. C'est l'argument de sérieux le plus fort devant une ville.
2. **Mémoire du risque par commune.** Liste des feux depuis 1974, avec surface et saison, pour le document d'information communal ou une réunion publique.
3. **Rejeu de Trévillach pour les communes des Aspres et du Conflent.** Montrer la première nuit (1 000 ha), le répit du matin, puis l'emballement de l'après-midi, pour discuter du moment où prévenir.
4. **Exercice de plan communal de sauvegarde.** Scénario inspiré d'un cas réel (Saint-André : moins de 55 minutes pour arriver aux portes du village), avec la mention « exercice, pas prévision ».

## 7. Sources

Toutes consultées le 29/12/2026.

Officielles et scientifiques
- [S1] Préfecture 66, point n° 6, 05/07/2026 : https://www.pyrenees-orientales.gouv.fr/Actualites/Communique-de-presse/Annee-2026/Juillet-2026/Incendie-de-Trevillach-Point-de-situation-n-6-16h00
- [S2] Préfecture 66, point n° 7 : https://www.pyrenees-orientales.gouv.fr/Actualites/Communique-de-presse/Annee-2026/Juillet-2026/Incendie-de-Trevillach-Point-de-situation-n-7-le-05.07.26.-a-23h00
- [S3] Préfecture 66, point n° 8 : https://www.pyrenees-orientales.gouv.fr/Actualites/Communique-de-presse/Annee-2026/Juillet-2026/Incendie-de-Trevillach-Point-de-situation-n-8-le-06.07.26.-a-13h00
- [S4] Préfecture 66, points n° 9 et n° 12 : https://www.pyrenees-orientales.gouv.fr/Actualites/Communique-de-presse/Annee-2026/Juillet-2026/Incendie-de-Trevillach-Point-de-situation-n-9-le-06.07.26-a-21h55 et https://www.pyrenees-orientales.gouv.fr/Actualites/Communique-de-presse/Annee-2026/Juillet-2026/Incendie-de-Trevillach-Point-de-situation-n-12
- [S5] Conseil départemental 66, dossier de presse du 22/07/2026 : https://www.ledepartement66.fr/media/2026/07/DossierPresse_SessionDepartementale_22Juillet2026.pdf
- [S6] DDTM 66, porter à connaissance feu de forêt, version du 21/10/2024 : https://www.pyrenees-orientales.gouv.fr/contenu/telechargement/42629/332984/file/PAC_Risque_Feu_foret_V%2021102024.pdf
- [S7] Copernicus EMS, EMSR889 : https://rapidmapping.emergency.copernicus.eu/backend/dashboard-api/public-activations/?code=EMSR889 ; conditions : https://mapping.emergency.copernicus.eu/terms-and-conditions/
- [S8] SDIS 66, retour d'expérience Saint-André, version grand public : https://ledepartement66.fr/wp-content/uploads/2024/11/SDIS-RETEX-Saint-Andre-Version-GRAND-PUBLIC-LABO-PO-1.pdf
- [S9] Article de L'Indépendant sur la journée incendie, mis en ligne par le Département : https://ledepartement66.fr/wp-content/uploads/2025/02/LIndep-journee-incendie.pdf
- [S10] BDIFF : https://bdiff.agriculture.gouv.fr/ ; généralités : https://bdiff.agriculture.gouv.fr/aide/generalites ; mentions légales : https://bdiff.agriculture.gouv.fr/mentions-legales ; fiche data.gouv.fr : https://www.data.gouv.fr/datasets/base-de-donnees-sur-les-incendies-de-forets-en-france-bdiff ; exemple de fiche publique : https://bdiff.agriculture.gouv.fr/incendie/2023/1650
- [S11] Filippi, Mallet et Nader, 2014, Nat. Hazards Earth Syst. Sci., 14, 3077-3091 (CC BY 3.0) : https://nhess.copernicus.org/articles/14/3077/2014/nhess-14-3077-2014.pdf
- [S12] Cruz et Alexander, 2013, résumé seul lu : https://nrfirescience.org/node/12418
- [S13] EFFIS, méthode : https://forest-fire.emergency.copernicus.eu/about-effis/technical-background/rapid-damage-assessment ; licence : https://forest-fire.emergency.copernicus.eu/about-effis/data-license
- [S14] Météo-France, données horaires : https://www.data.gouv.fr/api/1/datasets/donnees-climatologiques-de-base-horaires/ ; champs : https://meteofrance.s3.sbg.io.cloud.ovh.net/data/synchro_ftp/BASE/HOR/H_descriptif_champs.csv

Presse et suivi (sources secondaires)
- [P1] https://info.fr/incendie-trevillach-220-hectares-parcourus-samedi-soir-bilan-1000-hectares-dimanche/
- [P2] https://www.parismatch.be/actualites/monde/2026/07/05/france-un-nouvel-incendie-dans-les-pyrenees-orientales-a-parcouru-pres-de-1000-hectares-3ABQ6ARZMZDR5LNNCJ7YHOMOJI/ et https://www.lagazettefrance.fr/article/un-nouvel-incendie-dans-les-pyrenees-orientales-a-parcouru-930-hectares-dans-la-nuit
- [P3] https://selectra.info/energie/actualites/marche/incendie-trevillach-plus-gros-feu-pyrenees-orientales-50-ans-fixe
- [P4] https://www.feuxdeforet.fr/2023/08/14/saint-andre-66-5/
- [P5] https://www.lasemainedespyrenees.fr/occitanie-incendie-sur-le-secteur-de-cerbere-et-banyuls-sur-mer/
- [P6] https://www.europe1.fr/societe/pyrenees-orientales-500-hectares-de-vegetation-parcourus-par-un-incendie-4178090
- [P7] https://www.europe1.fr/societe/incendies-dans-les-pyrenees-orientales-1000-hectares-brules-4120408 ; 1 150 ha : https://www.vilaweb.cat/noticies/incendi-opol-salses-catalunya-nord-hectarees-cremades/ ; 180 ha à 19 h : https://feuxdeforet.fr/2022/06/28/opoul-perillos-66/
- [P8] https://france3-regions.franceinfo.fr/occitanie/pyrenees-orientales/perpignan/incendie-en-cours-montalba-le-chateau-plus-de-250-hectares-detruits-par-le-feu-1064251.html
- [P9] https://www.feuxdeforet.fr/2024/09/12/camelas-66/
- [P10] Historique local (1976, 2005) : https://madeinperpignan.com/incendies-de-lete-une-histoire-des-feux-qui-ont-marque-les-pyrenees-orientales/

Refait au contrôle (29/12/2026) : export BDIFF (5 458 feux, 59 670 ha, mêmes totaux), polygones EFFIS, périmètres EMSR889 (1 040 et 3 273 ha en Lambert-93, à 0,3 % près des chiffres du texte), points de situation n° 6, 7, 8, 9 et 12, vents des stations d'Ille, du Perthus, du cap Béar, de Caixas et de Perpignan, Jaccard médian de Filippi et al. (0,27), résumé de Cruz et Alexander. Non refaits : cas D à G hors météo, chiffres de presse.

Non vérifié, à obtenir : retour d'expérience Camélas (DDTM 66, serveur toujours muet au contrôle) ; recueil « REX 66 » de 2014 (DDTM et SDIS 66, notice repérée sur https://crd.ensosp.fr/index.php?id=20974&lvl=notice_display, serveur muet) ; points de situation n° 1 à 5, 11 et 13 et suivants de Trévillach ; contours officiels de la DDTM 66 ; clause exacte de réutilisation FIRMS.
