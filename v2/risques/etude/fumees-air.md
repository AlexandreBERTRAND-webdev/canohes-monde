# Fumées d'incendie et qualité de l'air dans les Pyrénées-Orientales

Étude du 29/12/2026. Un code HTTP signifie que la source a été interrogée ce jour-là depuis le serveur, sans compte. « Notre calcul » : chiffre produit ici, à refaire avant toute publication. « Non vérifié » : source pas ouverte. Le quota de recherche web était épuisé dès le départ : tout vient de sources ouvertes directement, une étude utile a donc pu nous échapper. Heures en UTC (ajouter 2 h en été) sauf mention contraire.

## 1. Verdict de faisabilité

**Partiel.** Un panache simplifié tourne dans un navigateur et dit de quel côté part la fumée. Il ne donne pas une concentration fiable commune par commune.

| Ce qu'on veut montrer | Verdict | Pourquoi |
|---|---|---|
| La direction de la fumée et les communes sous le panache, pour un vent choisi | Faisable et crédible | le 5 juillet 2026, l'axe calculé avec le vent tombe à 1 à 10° de l'axe vu par satellite (§ 4.1) |
| La masse de particules émise par le feu | Ordre de grandeur, à un facteur 4 près au moins | la quantité de végétation brûlée par hectare est mal connue |
| La hauteur du panache | Partiel | la meilleure formule simple tombe à moins de 500 m de la mesure dans 65 % des cas [2] |
| Les µg/m³ au sol, heure par heure, dans une commune | Non crédible | au même endroit, 10° d'écart sur le vent font passer le calcul de 46 à 0 (§ 4.1) |
| Un effet sur la santé (malades, décès) | À ne pas faire | l'erreur sur la concentration rend le chiffre sans valeur |
| Rejouer les mesures réelles d'un feu passé | Faisable et crédible | mesures horaires ouvertes, Perpignan, depuis 2021 |

Trois résultats qui changent la conception de l'outil :

1. **Le pic arrive la nuit, loin du feu.** Le 5 juillet 2026 après-midi, le feu de Trévillach brûle au plus fort et l'air de Perpignan est propre (2 µg/m³ de PM2,5) : la fumée passe en altitude vers le sud-est. La nuit suivante, le feu ne progresse presque plus et Perpignan monte à 114 µg/m³.
2. **Les prévisions européennes ont manqué ce pic.** L'archive CAMS à 11 km donne 2 à 3 µg/m³ à Perpignan à cette heure-là. Un modèle professionnel ne garantit donc rien à l'échelle d'une commune.
3. **Le 66 n'a que trois stations de particules** : deux à Perpignan, une à Bolquère. Aucune sous le panache de l'après-midi. On ne peut pas valider une carte de fumée sur le Conflent, les Aspres ou le Vallespir.

## 2. Données

Préfixes : `[ARC]` = `https://services9.arcgis.com/7Sr9Ek9c1QTKmbwr/arcgis/rest/services` ; `[LCSQA]` = `https://files.data.gouv.fr/ineris/lcsqa/concentrations-de-polluants-atmospheriques-reglementes/temps-reel`.

| Nom | Producteur | URL d'accès exacte | Format | Résolution | Couverture du 66 | Date | Licence | Test fait |
|---|---|---|---|---|---|---|---|---|
| Mesures horaires nationales (flux E2) | LCSQA, d'après Atmo Occitanie | `[LCSQA]/2026/FR_E2_2026-07-05.csv` ; fiche https://www.data.gouv.fr/datasets/donnees-temps-reel-de-mesure-des-concentrations-de-polluants-atmospheriques-reglementes-1 | CSV `;`, 11 à 13 Mo par jour, France entière | station, 1 h | PM10 et PM2,5 à Perpignan : Les Carmes (FR08714) et bd des Pyrénées (FR50224) | 2021 à aujourd'hui ; 01/08/2020 : 404 | Licence Ouverte 2.0 | 200 après une redirection 302 vers un stockage de l'Ineris : le client doit suivre les redirections (ajouté au contrôle) ; lu en flux pour une vingtaine de jours. **Pas d'en-tête CORS** : à préparer sur le serveur |
| Mesures des 72 dernières heures | Atmo Occitanie | `[ARC]/mesures_occitanie_72h_poll_princ/FeatureServer/0/query?where=insee_com LIKE '66%'&outFields=*&f=json` | JSON (ArcGIS), points | station, 1 h | Perpignan (2), Bolquère, Saint-Estève (ozone seul) | dernière heure reçue 30 min à 1 h 15 après sa fin (au contrôle, à 08:15 UTC la dernière heure s'arrêtait à 07:00 ; corrigé) | ODbL | 200, PM lues ; CORS ouvert (`*`) |
| Mesures sur 30 jours, journalières, mensuelles, annuelles | Atmo Occitanie | `[ARC]/Mesure_horaire_(30j)_Region_Occitanie_Polluants_Reglementaires_1/FeatureServer/0` ; `[ARC]/mesures_occitanie_journaliere_poll_princ/FeatureServer/0` | JSON | station | idem | à jour au 28-29/12/2026 | ODbL | 200, moyennes de juillet 2026 lues |
| Indice ATMO quotidien | Atmo Occitanie | `[ARC]/Indice_quotidien_de_qualité_de_l’air_pour_les_collectivités_territoriales_en_Occitanie/FeatureServer/0` | JSON | **intercommunalité, 1 jour** | toutes les intercommunalités, pas les communes | 01/01/2025 à aujourd'hui | ODbL | 200, 4 au 8 juillet 2026 lus |
| Liste des stations | Atmo Occitanie | `[ARC]/dispositif_mesure_fixe/FeatureServer/0` | JSON | point | 5 stations, dont 3 avec particules | 29/09/2025 | ODbL | 200, lu |
| Épisodes de pollution et communiqués | Atmo Occitanie | https://www.atmo-occitanie.org/episodes-pollution ; PDF `/sites/default/files/epipol/pdf/communique_AAAAMMJJ.pdf` | HTML, PDF | département, 1 jour | oui | jusqu'au 27/08/2026 | non précisée | 200, communiqué du 14/07/2026 lu |
| CAMS Europe, prévisions régionales | Copernicus (ECMWF) | https://ads.atmosphere.copernicus.eu/api/catalogue/v1/collections/cams-europe-air-quality-forecasts | NetCDF, GRIB | 0,1° (environ 10 km), 1 h ; variable `pm10_wildfires` | complète | 24/12/2023 à aujourd'hui | CC BY 4.0 | catalogue 200 ; téléchargement réservé aux comptes, non testé |
| CAMS par Open-Meteo | Open-Meteo, d'après CAMS | `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=42.70&longitude=2.90&hourly=pm10,pm2_5&domains=cams_europe&start_date=2026-07-04&end_date=2026-07-06` | JSON | 0,1° (Europe), 0,4° (monde) | complète | Europe : octobre 2023 à aujourd'hui | CC BY 4.0, **API gratuite réservée au non commercial**, 10 000 appels par jour | 200, CORS ouvert ; 7 points lus |
| GFAS, émissions des feux | Copernicus (ECMWF) | https://ads.atmosphere.copernicus.eu/api/catalogue/v1/collections/cams-global-fire-emissions-gfas | GRIB, NetCDF | 0,1°, jour et heure (v1.4.2) ; flux de PM2,5, puissance du feu, hauteur du panache | complète | 2003 au 28/12/2026 | CC BY 4.0 | catalogue 200 ; **téléchargement 401 sans compte** |
| SILAM Europe, dont fumée (`cnc_PM_FRP`) | Institut météorologique finlandais | `https://thredds.silam.fmi.fi/thredds/ncss/grid/silam_europe_v6_1_1/silam_europe_v6_1_1_best.ncd?var=cnc_PM2_5&var=cnc_PM_FRP&latitude=42.70&longitude=2.90&time_start=…&time_end=…&vertCoord=12.5&accept=csv` | CSV, NetCDF | 0,1°, 1 h | complète | archive courte : depuis le 28/10/2026 | « usage scientifique seulement » sur le site ; licence des données non vérifiée | 200, 7 heures lues |
| HYSPLIT en ligne | NOAA | https://www.ready.noaa.gov/hypub-bin/dispasrc.pl | formulaire, cartes | météo GFS 0,25° hors États-Unis | mondiale | temps réel et archives | conditions non vérifiées (page d'accord non ouverte) | 200 pour le formulaire ; aucune simulation lancée |
| Images satellite en vraies couleurs | NASA GIBS | `https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi?SERVICE=WMS&REQUEST=GetMap&VERSION=1.1.1&LAYERS=VIIRS_NOAA20_CorrectedReflectance_TrueColor&FORMAT=image/jpeg&SRS=EPSG:4326&BBOX=2.0,42.2,3.8,43.2&WIDTH=1000&HEIGHT=760&TIME=2026-07-05` | image | environ 250 à 375 m (non vérifié), 1 passage par jour et par satellite | complète | quotidien | clause exacte non vérifiée | 200, CORS ouvert ; panache du 5 juillet nettement visible |
| Hauteur de mélange et vent à 100 m (ERA5) | ECMWF, par Open-Meteo | `https://archive-api.open-meteo.com/v1/archive?latitude=42.68&longitude=2.70&start_date=2026-07-05&end_date=2026-07-06&hourly=boundary_layer_height,wind_speed_100m,wind_direction_100m&wind_speed_unit=ms&models=era5` | JSON | maille ERA5, trop grosse pour une vallée | complète | archives | CC BY 4.0, même réserve non commerciale | 200, 72 h lues |
| Capteurs citoyens | Sensor.Community | https://data.sensor.community/airrohr/v1/filter/area=42.6,2.6,60 | JSON | point | 2 communes seulement : Ille-sur-Têt et Baixas | temps réel | non vérifiée | 200, 3 capteurs ; archives de juillet 2026 : 404 pour ces trois-là |

Autres points :

- **Fuseau des fichiers LCSQA.** La note explicative ne le dit pas. Trois indices concordent pour l'UTC : la série de Perpignan ne saute pas d'heure au changement d'heure du 29/03/2026, le pic des feux d'artifice du Nouvel An tombe à 23 h dans le Grand Est quatre années de suite, et la dernière heure reçue suit l'horloge UTC. À La Réunion, les heures semblent locales. Confirmé au contrôle pour Perpignan : le fichier du 28/12/2026 coïncide heure par heure avec les horodatages UTC de la couche ArcGIS d'Atmo Occitanie, `[ARC]/mesures_occitanie_72h_poll_princ` (Les Carmes : 2,75 à 18 h, 6,2 à 19 h, 8,85 à 22 h).
- Des valeurs manquent parfois : la station du bd des Pyrénées n'a pas de PM10 les 4 et 5 juillet 2026.
- Le relief, les surfaces brûlées et le vent viennent des notes `incendies-historiques.md`, `incendie-modele.md` et `meteo-vent-pluie.md`.

## 3. Méthode et formules

### 3.1 Enchaînement proposé

1. Le modèle de feu donne la surface brûlée à chaque pas de temps, maille par maille.
2. Surface × végétation consommée × facteur d'émission = masse de PM2,5 par seconde.
3. La puissance du feu et la hauteur de mélange donnent la hauteur d'injection.
4. Le vent transporte la fumée, la turbulence l'étale, le sol et le sommet de la couche de mélange la renvoient.
5. On affiche une zone et une fréquence sur un ensemble de vents, pas une valeur.

### 3.2 Émission

Principe de Seiler et Crutzen (1980), lu dans Turquety et al. (2014, 2020) [4][5] ; article d'origine non ouvert (503) :

```
E (kg) = A · FC · EF / 1000        A en m², FC en kg de matière sèche brûlée par m², EF en g/kg
FC = charge de combustible × part consommée
```

**Végétation consommée**

| Milieu | Mesures de terrain, van Leeuwen et al. 2014 [6] | Modèle ORCHIDEE, Turquety et al. 2020 [5] |
|---|---|---|
| Maquis (chaparral) | 27 ± 19 t/ha ; charge 35 ± 23, part consommée 76 ± 6 % | 16 ± 15 t/ha |
| Forêt tempérée | 58 ± 72 t/ha ; part consommée 61 ± 18 % | 33 ± 18 t/ha |
| Herbe sèche (savane herbeuse) | 4,3 ± 2,2 t/ha | 9 ± 10 t/ha |

La valeur « maquis » repose sur trois études et cinq sites, tous en Californie, de 10 à 50 t/ha. Avec nos combustibles (`incendie-modele.md`), une garrigue de chêne kermès de dix ans porte environ 13 t/ha, soit 10 t/ha brûlées à 76 % (notre calcul). La valeur américaine est donc peut-être deux à trois fois trop forte ici. Il faut prendre la charge du modèle de feu et montrer la fourchette 10 à 27 t/ha.

**Facteurs d'émission** (g par kg de matière sèche, moyenne ± écart type)

| Type de feu | PM2,5 | CO | Source |
|---|---|---|---|
| Forêt tempérée | 18,5 ± 14,4 (29 études) | 113 ± 50 | Andreae 2019, tableau 1 [1] |
| Herbe et savane | 6,7 ± 3,3 (20) | 69 ± 20 | [1] |
| Résidus agricoles | 8,2 ± 4,4 (18) | 76 ± 55 | [1] |
| Maquis | 11,9 | non relevé | Akagi et al. 2011, repris par Turquety et al. 2014 pour la garrigue méditerranéenne [4] |
| Forêt tempérée, ancienne valeur | 12,7 | non relevé | idem |

**Il n'existe pas de facteur par essence dans Andreae 2019** : le classement est par grand milieu. Écrire « facteur du chêne-liège » ou « du pin d'Alep » d'après cette source serait faux. Turquety et al. (2014) signalent aussi que des feux de forêt mesurés au Portugal en 2009 émettaient 2,6 fois plus de CO que leur valeur, et des brûlages de broussailles nettement moins. D'autres auteurs ont trouvé jusqu'à un facteur 7 entre inventaires pour les aérosols des feux nord-américains (cité dans [5]).

Repère (notre calcul) : un hectare de maquis brûlé émet 120 à 320 kg de PM2,5 (10 à 27 t/ha, facteur 11,9).

### 3.3 Puissance du feu et hauteur du panache

Puissance rayonnée, à partir de la végétation brûlée (Wooster et al. 2005, lu dans Kaiser et al. 2012 [3]) :

```
FRP (MW) = débit de matière brûlée (kg/s) / 0,368
```

**Formule retenue : Sofiev et al. 2012** [2], calée et contrôlée sur 1 913 panaches vus par satellite :

```
Hp = α·Habl + β·(FRP / 1 MW)^γ · exp(−δ · N²FT / N0²)
α = 0,24   β = 170 m   γ = 0,35   δ = 0,6   N0² = 2,5·10⁻⁴ s⁻²
Habl : hauteur de la couche de mélange ; NFT : stabilité de l'air au-dessus (prise vers 2·Habl)
```

**Formule de Briggs**, telle qu'écrite dans le guide ISC3 de l'EPA [7] :

```
F = g·Pc / (π·ρ·cp·T)     Pc : puissance convective en W (notre transposition de g·vs·ds²·ΔT/(4·Ts), écrit pour une cheminée)
Air neutre ou instable :  F < 55 : Δh = 21,425 · F^(3/4) / u        F ≥ 55 : Δh = 38,71 · F^(3/5) / u
Air stable :              Δh = 2,6 · [F / (u·s)]^(1/3)              s = (g/T)·dθ/dz
Montée progressive :      Δh(x) = 1,60 · F^(1/3) · x^(2/3) / u
Distance de montée :      xf = 49·F^(5/8) si F < 55, sinon 119·F^(2/5)
```

Briggs a été écrit pour des cheminées. Notre calcul, air neutre, vent 5 m/s : 450 m pour 100 MW, 1 800 m pour 1 000 MW, 7 100 m pour 10 000 MW. Au-delà de quelques centaines de MW, le résultat sort de la couche de mélange et n'a plus de sens.

| Méthode, sur les mêmes panaches [2] | À moins de 500 m de la mesure | Erreur quadratique |
|---|---|---|
| Briggs 1969 | 42 % | 1 764 m |
| Briggs 1984 | 37 % | 5 555 m |
| Toujours la même hauteur, sans calcul | 55 % | 716 m |
| BUOYANT, modèle de panache (ligne ajoutée au contrôle) | 51 %, et 18 % d'échecs de calcul | 604 m |
| Sofiev et al. 2012 | 65 % | 646 m |

Ajouté au contrôle : BUOYANT a une erreur quadratique plus faible que la formule retenue. Celle-ci reste la meilleure sur la part à moins de 500 m, et la seule simple à coder. Ses auteurs précisent qu'elle surestime les panaches bas et sous-estime les panaches hauts ([2], tableau 1 et discussion de l'éq. 10).

Briggs fait moins bien qu'une hauteur constante. À garder pour un petit feu (brûlage dirigé, feu de décharge), avec le plafond utilisé par la NOAA dans HYSPLIT : panache limité à 75 % de la couche de mélange le jour, à deux fois cette couche la nuit [8].

### 3.4 Dispersion : panache gaussien

```
C = Q / (2π·u·σy·σz) · exp(−y²/2σy²) · Σ(n) { exp[−(z−H+2n·zi)²/2σz²] + exp[−(z+H+2n·zi)²/2σz²] }
Loin du feu, quand σz > 1,6·zi (fumée bien mélangée) : C = Q / (√(2π)·σy·u·zi) · exp(−y²/2σy²)
σy = a·x / √(1 + 0,0001·x)          σz = b·x · (1 + c·x)^d
```

C en g/m³, Q en g/s, x, y, z, H et zi en mètres, u en m/s. n va de −3 à 3.

| Classe de stabilité, terrain dégagé | A | B | C | D | E | F |
|---|---|---|---|---|---|---|
| a | 0,22 | 0,16 | 0,11 | 0,08 | 0,06 | 0,04 |
| b | 0,20 | 0,12 | 0,08 | 0,06 | 0,03 | 0,016 |
| c | 0 | 0 | 0,0002 | 0,0015 | 0,0003 | 0,0003 |
| d | 0 | 0 | −0,5 | −0,5 | −1 | −1 |

Source : documentation d'ALOHA, tableau 13 [9]. Le seuil 1,6·zi vient du guide ISC3 de l'EPA, éq. 1-51 [7] (vérifié au contrôle) ; ALOHA prend 2·zi (p. 43). ISC3 supprime aussi les réflexions sur le sommet de la couche de mélange pour les classes E et F : le calcul de nuit du § 4.1 est à refaire avec cette règle.

**Limite ajoutée au contrôle.** Les coefficients de σy d'ALOHA viennent de mesures moyennées sur 3 minutes (p. 44 [9]), alors que la note compare à des moyennes horaires. Le panache calculé est donc trop étroit, trop concentré sur l'axe et trop faible sur les bords. Le même document dit que ces mesures portent surtout sur le premier kilomètre, rarement jusqu'à 10 km, et que la fiabilité au-delà n'est pas établie. Ici, on l'applique à 28 km.

**Correction à reporter dans `industriel-tmd.md`.** La formule de σy y est écrite sans la racine carrée. Elle disparaît quand on extrait le texte du PDF ; l'image de la page 43 la montre. Sans elle, σy est 1,4 fois trop petit à 10 km et la concentration 1,4 fois trop forte.

**Choix de la classe de jour** (méthode SRDT de l'EPA, tableau 6-7 [10]), directement utilisable avec le rayonnement horaire de Perpignan :

| Vent à 10 m (m/s) | ≥ 925 W/m² | 675 à 925 | 175 à 675 | < 175 |
|---|---|---|---|---|
| < 2 | A | A | B | D |
| 2 à 3 | A | B | C | D |
| 3 à 5 | B | B | C | D |
| 5 à 6 | C | C | D | D |
| ≥ 6 | C | D | D | D |

La nuit, l'écart de température entre deux hauteurs manque dans le 66. On prend la table de Pasquill (6-3 du même guide) : ciel clair, F sous 3 m/s, E de 3 à 5, D au-dessus. Le champ `GLO` de Météo-France est en J/cm² par heure : multiplier par 2,78 pour des W/m². Le 5 juillet 2026 à 12 h, 342 J/cm² font 950 W/m².

### 3.5 Variante à préférer : des particules transportées par le vent

Un panache gaussien suppose un vent constant sur tout le trajet. Il ne sait pas faire tourner la fumée quand le vent tourne, alors que c'est ce qui s'est passé le 5 juillet 2026. HYSPLIT lâche des particules et les suit [11]. La même idée tient dans un navigateur :

- chaque pas de temps : déplacement par le vent de l'heure et du lieu, plus un tirage au hasard calé pour retrouver σy et σz ci-dessus ;
- rebond au sol et au sommet de la couche de mélange, qui change d'heure en heure ;
- injection entre le sol et Hp le jour, près du sol la nuit.

Cette version serait une simplification maison : l'outil ne doit pas être présenté comme « HYSPLIT ».

**Temps de calcul mesurés ici** (Node, un seul fil) : 100 000 particules sur 240 pas en 1,2 s ; grille gaussienne de 400 × 400 pour 50 sources en 3,5 s. Compatible avec un calcul en tâche de fond dans la page.

### 3.6 Visibilité

```
V (km) = 3900 / (10 + 4,3·C)        C : PM2,5 de fumée en µg/m³, air sec
```

Relation V = 3,9 / extinction : outil de conversion IMPROVE [12]. Extinction de la fumée fraîche : 4,1 à 4,5 m²/g, somme des moyennes de diffusion (3,4 à 3,7) et d'absorption (1,1 à 0,4) de Reid et al. 2005 [13]. Résultat (notre calcul) : 17 km à 50 µg/m³, 9 km à 100, 1,8 km à 500, 900 m à 1 000. Le guide de l'EPA déconseille d'estimer la fumée par la visibilité au-dessus de 65 % d'humidité [14] : à écarter par vent marin.

### 3.7 Seuils à afficher

| Seuil | PM2,5 | PM10 | Base |
|---|---|---|---|
| OMS 2021 | 15 µg/m³ | 45 µg/m³ | moyenne sur 24 h, 3 jours de dépassement au plus [15] |
| Limite européenne à partir de 2030 | 25 | 45 | 24 h, 18 jours au plus [15] |
| Information et alerte, directive révisée | 50 | 90 | 24 h ; alerte si cela dure jusqu'à 3 jours [15] |
| Information en France | pas de seuil | 50 | 24 h [16] |
| Alerte en France | pas de seuil | 80, ou information deux jours de suite | 24 h [16] |

Légifrance et EUR-Lex n'ont pas pu être lus (403 et réponse vide). Les seuils français viennent de la page d'Airparif, ceux de la directive du site de la Commission. L'état de la transposition en droit français fin décembre 2026 est **non vérifié**.

**Tous ces seuils sont des moyennes sur 24 h.** Comparer une valeur horaire à un seuil journalier est une faute.

## 4. Cas de validation

### 4.1 Trévillach, 5 et 6 juillet 2026 : le meilleur cas du département

**Ce qui a été mesuré** (PM2,5 en µg/m³, heure de début, UTC [17]) :

| Station | 5/07, 16 h | 20 h | 21 h | 22 h | 23 h | 6/07, 0 h | 1 h | 2 h | 3 h | 5 h |
|---|---|---|---|---|---|---|---|---|---|---|
| Les Carmes (fond urbain) | 2 | 3 | 16 | **103** | 67 | 56 | **111** | 25 | 24 | 6 |
| Bd des Pyrénées (trafic) | 5 | 2 | 22 | **114** | 69 | 72 | **114** | 14 | 48 | 14 |

Deux stations indépendantes disent la même chose. Aux Carmes, à 22 h, les PM2,5 font 90 % des PM10 (103,3 sur 114,4 ; corrigé au contrôle [17]) : signature de fumée. Un troisième pic suit le 7 juillet à 6 h (65 µg/m³).

**Ce que voyait le satellite.** L'image VIIRS du 5 juillet montre un panache qui part vers le sud-est, passe au-dessus des Aspres et du Vallespir, et atteint l'Empordà à une soixantaine de kilomètres. Cap de l'axe : environ 140° (notre relevé sur l'image). Avec le vent de midi, le calcul donne 130° (station d'Ille-sur-Têt), 139° (ERA5 à 100 m) et 150° (station de Perpignan). La fumée passe à une vingtaine de kilomètres de Perpignan.

**Ce que donne notre calcul la nuit.** Source : la zone brûlée entre les périmètres Copernicus du 5 et du 8 juillet, à 28 km de Perpignan. Classe D ou E, vitesse du vent ERA5 à 100 m, fumée émise près du sol, régime établi (sans le temps de trajet).

| Heure | 20 h | 21 h | 22 h | 23 h | 0 h | 1 h | 2 h |
|---|---|---|---|---|---|---|---|
| µg/m³ par kg/s émis, vent d'Ille-sur-Têt (240 à 270°) | 47 | 47 | 43 | 131 | 79 | 0 | 0,5 |
| Idem, vent de Perpignan (290°) | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Idem, vent ERA5 (283 à 298°) | 0 | 0 | 0 | 0 | 0 | 0 | 0 |

- **Le vent choisi décide de tout.** Avec la station de la vallée de la Têt, le vent bascule vers 20 h ; avec environ une heure de trajet, la fumée arrive vers 21 h, comme sur les mesures. Avec les deux autres vents, le calcul dit « rien ».
- **Dix degrés suffisent.** À 22 h : 43 pour un vent de 260°, 46 pour 270°, 0 pour 280°, 0,6 pour 250°. À nuancer (ajouté au contrôle) : avec des σy moyennés sur 3 minutes, le panache est trop étroit (§ 3.4), et une moyenne horaire donnerait une chute moins brutale.
- Le second pic, à 1 h, n'est pas reproduit.

**Quantité émise.** L'après-midi, 380 ha/h parcourus, ramenés à 253 ha/h brûlés (rapport 3 265 / 4 900 ha), donnent 13 à 35 kg/s de PM2,5 (16 à 27 t/ha, facteur 11,9 à 18,5). La nuit, les bulletins de la préfecture passent de 4 500 à 4 649 ha en 13 h 30, soit 0,4 à 1,0 kg/s avec les mêmes facteurs. Avec ce débit de nuit et le vent d'Ille, le calcul donne 17 à 43 µg/m³ à 22 h (mesuré : 103 à 114), 52 à 131 à 23 h (67 à 69) et 31 à 79 à 0 h (56 à 72). L'ordre de grandeur est bon, mais en partie par chance vu les limites du § 3.4 (ajouté au contrôle), à un facteur 7 près dans le pire cas sur ces trois heures. Le feu couvant est oublié et les surfaces de nuit sont des chiffres de communiqué.

**L'erreur à ne pas faire** : injecter au sol l'émission de l'après-midi. On obtiendrait 570 à 1 500 µg/m³ à Perpignan.

### 4.2 Les prévisions européennes sur le même feu

| | Perpignan, 5 juillet, 22 h | Maximum à Ille-sur-Têt | Maximum à Perpignan, 4 au 8 juillet |
|---|---|---|---|
| Mesure | 103 à 114 | pas de station | 114 (le 6 à 1 h) |
| CAMS Europe, 0,1°, par Open-Meteo | 2 à 3 | 183, le **7 juillet** à 6 h | 14, le 7 juillet à 7 h |
| CAMS monde, 0,4° | environ 8 | 71, le 7 juillet à 0 h (même maille) | 71, le 7 juillet à 0 h |

Le modèle européen montre un premier signal faible sur Ille-sur-Têt le 6 juillet vers 2 h, puis place son maximum le 7 au matin. Le modèle mondial monte dès la nuit du 5 au 6, mais sur une maille de 45 km. Même constat pour l'Aude : le 6 août 2025 à 12 h, 44 µg/m³ mesurés aux Carmes, 3 dans l'archive CAMS. Nous ne savons pas si Open-Meteo sert ici la prévision ou l'analyse corrigée : à refaire avec un compte Copernicus avant de citer ce résultat.

### 4.3 L'indice et les alertes officielles

- L'indice ATMO publié pour le 5, le 6 et le 7 juillet 2026 est identique dans toutes les intercommunalités du 66, de la Cerdagne à la côte : « dégradé », à cause de l'ozone. Les particules y sont en classe 1 ou 2 sur 6. Ce n'est pas une erreur : l'indice est quotidien et ne vise pas un panache de quelques heures.
- Moyennes du 6 juillet aux Carmes : 15,4 µg/m³ de PM2,5, tout juste au-dessus de la valeur guide de l'OMS, et 25,2 de PM10. Aucun seuil français n'est franchi, et l'historique d'Atmo Occitanie ne liste aucun épisode dans le 66 ces jours-là. Un pic horaire de 114 µg/m³ peut donc ne déclencher aucune procédure.

### 4.4 Autres feux, vus depuis Perpignan

| Feu | PM2,5 horaire maximal aux Carmes | Lecture |
|---|---|---|
| Opoul, 28 et 29 juin 2022 | 9 µg/m³ | rien de visible |
| Cerbère, 16 et 17 avril 2023 | 6 | rien de visible |
| Saint-André, 14 et 15 août 2023 | 27 à 16 h (18 h locales), puis 30 à 5 h | compatible avec l'alerte de 17:05 locale et le vent de sud ; attribution non prouvée |
| Camélas, 12 et 13 septembre 2024 | 6 | rien de visible |
| Aude (Corbières), 6 et 7 août 2025 | 44 à 12 h, puis 31 à 0 h | fumées annoncées par Atmo Occitanie jusque dans le 66 [18] |
| Trévillach, juillet 2026 | 111 | certain |

Trois feux sur six ne laissent aucune trace à Perpignan. « Rien de visible » veut dire que le panache n'est pas passé sur la station, pas que l'air était bon ailleurs.

**Piège.** Le 14 juillet 2026, le 66 est en alerte PM10 sans rapport établi avec un feu. Les PM2,5 y font la moitié des PM10 (19 sur 37 à 9 h) contre 90 % le 5 juillet. Ce rapport aide à séparer fumée et poussières, sans le prouver.

### 4.5 Valeurs témoins pour tester le code (notre calcul)

| Entrée | Attendu |
|---|---|
| Classe D, x = 10 km, y = 0, H = 0, u = 5 m/s, zi = 1 000 m | σy = 566 m, σz = 150 m, C/Q = 7,50·10⁻⁷ s/m³ |
| Classe B, x = 5 km, y = 0, H = 500 m, u = 3 m/s, zi = 1 500 m | σy = 653 m, σz = 600 m, C/Q = 1,91·10⁻⁷ |
| Classe F, x = 10 km, y = 500 m, H = 0, u = 2 m/s, zi = 1 000 m | σy = 283 m, σz = 40 m, C/Q = 2,95·10⁻⁶ |
| Sofiev, Habl = 1 500 m, N²FT = 1,5·10⁻⁴ | 954 m (100 MW), 1 691 m (1 000 MW), 2 697 m (5 000 MW) |
| Conservation de la masse : somme de C·u sur une section du panache | égale à Q, écart inférieur à 0,01 % sur trois cas |

## 5. Limites et ce qu'il ne faut pas affirmer

**Ne pas affirmer :**

- « Il y aura X µg/m³ à Prades à 18 h. » Dire : « dans ce scénario, la fumée irait vers ces communes ».
- « L'air est bon » dans une commune hors du panache calculé. Au plus : « pas de fumée dans ce scénario ».
- « Seuil dépassé », à partir d'une valeur horaire ou d'un calcul. Une procédure relève d'Atmo Occitanie et de la préfecture.
- Un nombre de malades ou de décès.
- « Modèle HYSPLIT », « validé par la NOAA » ou « validé pour le 66 ». Un seul feu a été comparé ici, sur une seule ville.
- Un facteur d'émission par essence d'arbre.

**Limites :**

- Dispersion calculée avec des coefficients de 3 minutes, à 28 km, hors du domaine où ALOHA les juge fiables (ajouté au contrôle, § 3.4).
- Pas de relief : ni brise de pente, ni air froid qui coule la nuit dans la vallée de la Têt. Or c'est probablement ce qui a amené la fumée à Perpignan le 5 juillet (hypothèse, non démontrée).
- Hauteur de mélange tirée d'ERA5, dont la maille dépasse la largeur des vallées : 2 280 m l'après-midi du 5 juillet, 60 m à l'aube.
- Feu couvant des jours suivants non compté. Fumées de maisons, véhicules, décharges ou serres : composition différente, hors du modèle.
- Pas de chimie : dans les panaches de 2007, les particules formées après l'émission ajoutaient environ 10 % de PM2,5 [19]. Négligeable devant le reste.
- La couleur de la fumée à l'écran ne doit pas suggérer une concentration.
- Licences : l'API gratuite d'Open-Meteo est interdite à un produit commercial. Pour un outil vendu à des villes, passer par un compte Copernicus ou par un abonnement. L'ODbL d'Atmo Occitanie impose de citer la source et de partager une base dérivée.

**À afficher à l'écran :** le vent choisi et sa source, « scénario, sans mesure de la qualité de l'air », une bande de directions possibles, et le lien vers Atmo Occitanie pour l'état réel.

## 6. Cas d'usage

1. **Choisir un lieu d'accueil hors fumée** pendant un exercice communal : même feu, vent tournant de ± 20°, fréquence de passage de la fumée sur chaque gymnase. C'est l'usage le plus solide.
2. **Rejouer le 5 juillet 2026** en formation : image satellite, panache d'après-midi, bascule du soir, courbe mesurée à Perpignan. Montre qu'une ville épargnée le jour peut être touchée la nuit.
3. **Repérer les établissements sensibles sous le vent** pour préparer les messages (fermer les fenêtres, reporter le sport), sans publier de liste nominative.
4. **Argumenter pour des capteurs** dans le Conflent, les Aspres et le Vallespir, où aucune station de particules n'existe.

Ordre de réalisation : courbes mesurées et image satellite d'abord ; puis panache par particules avec ensemble de vents ; puis relecture par Atmo Occitanie, qui dispose avec Atmo Nouvelle-Aquitaine de sa propre modélisation des fumées [20]. Demander à Atmo Occitanie ses mesures mobiles de juillet 2026, s'il y en a.

## 7. Sources

**Émission et hauteur**
- [1] Andreae 2019, tableau 1 : https://acp.copernicus.org/articles/19/8523/2019/acp-19-8523-2019.pdf
- [2] Sofiev, Ermakova et Vankevich 2012, éq. 10 et 13, tableau 1 : https://acp.copernicus.org/articles/12/1995/2012/acp-12-1995-2012.pdf
- [3] Kaiser et al. 2012 (GFAS) : https://bg.copernicus.org/articles/9/527/2012/bg-9-527-2012.pdf
- [4] Turquety et al. 2014 (APIFLAME v1, zone euro-méditerranéenne), tableau 5 : https://gmd.copernicus.org/articles/7/587/2014/gmd-7-587-2014.pdf
- [5] Turquety et al. 2020 (APIFLAME v2), tableau 1 : https://gmd.copernicus.org/articles/13/2981/2020/gmd-13-2981-2020.pdf
- [6] van Leeuwen et al. 2014, tableau 3 et § 2.8 : https://bg.copernicus.org/articles/11/7305/2014/bg-11-7305-2014.pdf
- Seiler et Crutzen 1980 : https://doi.org/10.1007/BF00137988 (503, non ouvert, lu à travers [4] et [5])
- Akagi et al. 2011 : https://acp.copernicus.org/articles/11/4039/2011/acp-11-4039-2011.pdf (ouvert ; la valeur « maquis » est prise dans [4])

**Dispersion et optique**
- [7] EPA, guide ISC3, volume II, éq. 1-8 à 1-22 : https://gaftp.epa.gov/Air/aqmg/SCRAM/models/other/isc3/isc3v2.pdf
- [8] NOAA ARL, calcul des fumées dans HYSPLIT : https://www.arl.noaa.gov/hysplit/hysplit-smoke-calculation-originated-from-a-prescribed-burn/
- [9] NOAA, documentation d'ALOHA, p. 43-45 : https://response.restoration.noaa.gov/sites/default/files/ALOHA_Tech_Doc.pdf
- [10] EPA, guide des mesures météo EPA-454/R-99-005, tableaux 6-3 et 6-7 : https://www.epa.gov/sites/default/files/2020-10/documents/mmgrma_0.pdf
- [11] NOAA ARL, présentation de HYSPLIT : https://www.arl.noaa.gov/hysplit/
- [12] IMPROVE, conversion de visibilité : https://vista.cira.colostate.edu/Improve/haze-metrics-converter/
- [13] Reid et al. 2005, propriétés optiques des fumées : https://acp.copernicus.org/articles/5/827/2005/acp-5-827-2005.pdf
- [14] EPA, Wildfire Smoke, guide pour les autorités sanitaires : https://document.airnow.gov/wildfire-smoke-guide-revised-2019.pdf
- [19] Majdi et al. 2019 : https://acp.copernicus.org/articles/19/5543/2019/acp-19-5543-2019.pdf

**Seuils**
- [15] Commission européenne, normes de qualité de l'air (avec les valeurs de l'OMS) : https://environment.ec.europa.eu/topics/air/air-quality/eu-air-quality-standards_en
- [16] Airparif, procédure d'information et d'alerte : https://www.airparif.fr/procedure-dinformation-et-dalerte
- Code de l'environnement et directive 2024/2881 : non lus (Légifrance 403, EUR-Lex réponse vide)

**Mesures, images, épisodes**
- [17] Fichiers horaires du LCSQA : https://www.data.gouv.fr/datasets/donnees-temps-reel-de-mesure-des-concentrations-de-polluants-atmospheriques-reglementes-1
- [18] Atmo Occitanie, feu de l'Aude, 07/08/2025 : https://www.atmo-occitanie.org/actualites/incendie-dans-laude-quelles-consequences-sur-la-qualite-de-lair
- [20] Atmo Occitanie, feux de Gironde et des Landes, 31/07/2026 : https://www.atmo-occitanie.org/actualites/incendies-en-gironde-et-dans-les-landes-quel-impact-sur-la-qualite-de-lair-en-occitanie
- Atmo Occitanie, épisodes de pollution : https://www.atmo-occitanie.org/episodes-pollution ; portail de données : https://data-atmo-occitanie.opendata.arcgis.com/
- Vent horaire de Météo-France et périmètres Copernicus EMSR889 : adresses exactes dans `meteo-vent-pluie.md` et `incendies-historiques.md`
- Conditions d'Open-Meteo : https://open-meteo.com/en/terms ; documentation : https://open-meteo.com/en/docs/air-quality-api
- SILAM : https://silam.fmi.fi/aqforecast.html ; catalogue : https://thredds.silam.fmi.fi/thredds/catalog.html

**Non ouverts :** guide VSMOKE du service forestier américain (pas de réponse), lignes directrices du GIEC (403), EMEP/EEA 11.B (404 et 410), documentation Confluence de CAMS (403), glossaire de l'AMS (accès refusé).
