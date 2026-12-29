# Vent, chaleur et pluies extrêmes dans les Pyrénées-Orientales

Sources ouvertes et accès testés le 29/12/2026. « Notre calcul » signale un chiffre produit pour cette étude à partir des fichiers horaires de Météo-France ; il ne doit pas être présenté comme une valeur officielle. « Non vérifié » signale ce que nous n'avons pas pu ouvrir. Vitesses en m/s (× 3,6 pour les km/h), heures en UTC (ajouter 2 h en été, 1 h en hiver).

## 1. Verdict de faisabilité

**Vent, température, humidité : faisable et crédible.** Météo-France publie gratuitement, sans compte ni clé, les mesures horaires de toutes ses stations du 66. On peut construire des scénarios sur des statistiques de 20 ans et rejouer une vraie journée heure par heure. Notre recalcul retombe sur la fiche officielle de Perpignan : 114,9 jours par an avec rafale ≥ 16 m/s (2001-2020) contre 117,1 dans la fiche (1991-2020), et 3,4 jours contre 3,3 au-dessus de 28 m/s.

**Pluies extrêmes : partiel.** Les pluies mesurées sont ouvertes et rejouables (horaires, 6 minutes, radar 1 km). Les pluies de référence officielles par période de retour (SHYREG) ne sont pas en libre accès, et les valeurs centennales trouvées pour Perpignan vont de 209 à 290 mm en 24 h selon l'étude.

**Vent commune par commune : non crédible avec les seules stations.** 13 stations au sol mesurent le vent en décembre 2026 pour tout le département. Entre deux stations, il faut un modèle, et le dire.

Trois résultats qui changent la conception de l'outil :

1. Un très grand feu n'a pas besoin d'une tramontane violente. Le 4 juillet 2026, jour de départ du feu de Trévillach (près de 5 000 ha), la rafale maximale à Ille-sur-Têt était de 14,7 m/s (53 km/h), avec 34,8 °C et 19 % d'humidité.
2. Le feu de Saint-André (14/08/2023) s'est joué par vent de sud à sud-est, pas par tramontane. Un outil qui ne propose que la tramontane passe à côté.
3. Les deux conditions extrêmes se cumulent rarement. À Perpignan, de 2005 à 2026, aucun jour ne réunit 35 °C, au plus 20 % d'humidité et une rafale ≥ 16 m/s ; la plus forte rafale un jour à 35 °C y est de 20,5 m/s (74 km/h, 01/08/2009). Un scénario « canicule + tramontane à 100 km/h » n'a donc pas de précédent mesuré en plaine. Une exception brève et nocturne existe au Cap Béar par vent de sud (15/06/2022, § 3.4).

## 2. Données

Préfixe commun, noté `[MF]` : `https://meteofrance.s3.sbg.io.cloud.ovh.net/data/synchro_ftp`

| Nom | Producteur | URL d'accès exacte | Format | Résolution | Couverture du 66 | Date | Licence | Test fait |
|---|---|---|---|---|---|---|---|---|
| Données climatologiques horaires | Météo-France | `[MF]/BASE/HOR/H_66_latest-2025-2026.csv.gz` ; périodes anciennes `H_66_previous-2020-2024`, `H_66_2010-2019`, `H_66_2000-2009`… ; page https://www.data.gouv.fr/datasets/donnees-climatologiques-de-base-horaires | CSV `;` compressé, 0,1 à 61 Mo | point, 1 h | 32 postes en 2025-2026, archives depuis 1880 | mise à jour le 28/12/2026 | Licence Ouverte 2.0 | 200, 14,3 Mo, lu ; 1980 à 2026 filtré au vol |
| Définition des champs horaires | Météo-France | `[MF]/BASE/HOR/H_descriptif_champs.csv` | CSV | sans objet | sans objet | 24/03/2026 | LO 2.0 | 200, lu |
| Horaires, stations complémentaires (réseau SPC) | Météo-France | `[MF]/BASE/HOR_COMP/H-COMP_66_latest-2025-2026.csv.gz` | CSV | point, 1 h, surtout la pluie | 38 postes | 28/12/2026 | LO 2.0 | 200, lu ; valeurs aberrantes, voir § 5 |
| Pluies 6 minutes | Météo-France | `[MF]/BASE/MIN/MN_66_latest-2025-2026.csv.gz` | CSV | point, 6 min | 27 postes avec pluie | 2005 à décembre 2026 | LO 2.0 | 200, lu |
| Données quotidiennes | Météo-France | `[MF]/BASE/QUOT/Q_66_previous-1950-2024_RR-T-Vent.csv.gz` (aussi `avant-1949`, `latest-2025-2026`) | CSV | point, 1 jour | longues séries, Perpignan depuis 1924 | 28/12/2026 | LO 2.0 | 200, lu |
| Fiche climatologique de Perpignan (normales 1991-2020, records) | Météo-France | `[MF]/REF_STATION/FICHECLIM_66136001.pdf` | PDF, 2 p. | station | aussi Torreilles 66212001, Vivès 66233001, Serralongue 66194002, Formiguères 66082004, Le Tech 66206004 | éditée le 06/12/2026 | le PDF interdit la redistribution sans accord ; licence du jeu non vérifiée | 200. 404 pour Cap Béar, Sainte-Léocadie, Targasonne, Leucate |
| Leucate, Durban, Fitou (Aude, voisins) | Météo-France | `[MF]/BASE/HOR/H_11_latest-2025-2026.csv.gz` | CSV | point, 1 h | hors 66, utile au nord | 28/12/2026 | LO 2.0 | 200, lu |
| COMEPHORE, pluie horaire radar + pluviomètres | Météo-France | `[MF]/REANALYSES/COMEPHORE/H_COMEPHORE_202610.tar` ; page https://www.data.gouv.fr/datasets/reanalyses-comephore | GeoTIFF en tar mensuel | **1 km**, 1 h | complète | 1997 à novembre 2026 | LO 2.0 | en-tête 200, 258 Mo par mois : non téléchargé (trop gros ici) |
| AROME 0,01° | Météo-France | `https://meteofrance-pnt.s3.rbx.io.cloud.ovh.net/pnt/<date>/arome/001/SP1/arome__001__SP1__01H__<date>.grib2` ; page https://www.data.gouv.fr/datasets/donnees-arome-resolution-0-01deg | GRIB2 | 0,01° (environ 1 km), 1 h | complète | prévisions du jour | LO 2.0 | en-tête 200, 23,5 Mo par heure ; contenu non ouvert |
| Archives de la Météo des forêts | Météo-France | `https://meteofrance.s3.sbg.io.cloud.ovh.net/data/BULLETIN/MDF/mdf_2026.csv.gz` | CSV | département, 1 jour, niveaux 1 à 4 | 66 | 2024 à 2026 | LO 2.0 | 200, lu. 2023 : 404 |
| API Météo-France (observations, climatologie) | Météo-France | https://public-api.meteofrance.fr/public/DPClim/v1/liste-stations/horaire?id-departement=66 | JSON, CSV | point | 66 | temps réel | non lue | **401 sans jeton** ; aucun compte créé. Pas nécessaire : les fichiers ci-dessus suffisent pour les archives |
| SHYREG pluie, 1 à 72 h, 2 à 100 ans | INRAE, Météo-France | https://shyreg.recover.inrae.fr/ | non vu | 1 km | nationale | non vérifié | non vérifiée | page de contrôle anti-robot, non contournée. Aucun résultat « SHYREG » dans la recherche data.gouv.fr |
| Pluies extrêmes en France | Météo-France | http://pluiesextremes.meteo.fr/ | site | événement | non vu | non vu | non vu | 200, mais le site annonce sa suspension depuis le 19/07/2024 |

Commande type, sans rien stocker de gros :

```
curl -s [MF]/BASE/HOR/H_66_2010-2019.csv.gz | zcat | awk -F';' 'NR==1 || $1=="66136001"' > perpignan.csv
```

Colonnes utiles : `FF` vent moyen sur 10 min à 10 m, `DD` direction, `FXY` vent moyen maximal de l'heure, **`FXI3S` rafale sur 3 s, « champ utilisé pour caractériser la rafale horaire »**, `FXI` rafale instantanée, `T`, `U` humidité, `UN` humidité minimale, `RR1` pluie. Code qualité : 0 et 1 validées, 9 filtrée, 2 douteuse (à exclure).

### Stations de vent encore actives (décembre 2026, notre relevé)

Perpignan 66136001 (42 m), Torreilles 66212001 (7 m), Ille-sur-Têt 66088003 (158 m, depuis 2019), Vivès 66233001 (261 m), Le Perthus 66137003 (295 m), Saint-Paul-de-Fenouillet 66187006 (300 m), Caixas 66029003 (347 m), Serralongue 66194002 (700 m), Taurinya 66204002 (770 m), Formiguères 66082004 (1 495 m), Targasonne 66202001 (1 600 m), Canigou-Nivôse 66204400 (2 160 m), Puigmal-Nivôse 66067402 (2 461 m).

- **Cap Béar 66148001 ne donne plus de vent depuis le 28/09/2025** (température, humidité et pluie continuent). Pour la Côte Vermeille, utiliser l'archive.
- **Sainte-Léocadie 66181001 s'arrête le 31/05/2017.** Pour la Cerdagne, Targasonne la remplace depuis avril 2017, avec un relief différent.

## 3. Méthode et valeurs

### 3.1 Définitions officielles

- Tramontane : vent de secteur ouest à nord-ouest, plus fort en hiver et au printemps, rafales pouvant dépasser 100 km/h [1]. Météo-France compte un « jour de tramontane » dès 60 km/h en rafale : 122 jours par an à Perpignan (moyenne 1981-2010), 90 en 2022, minimum depuis 1981 [2].
- Marin : vent de sud-est, généralement fort et régulier, très humide, souvent accompagné de fortes pluies [1].
- Canicule dans le 66 : moyenne sur 3 jours glissants (jour J, J+1, J+2) des minimales ≥ 23 °C **et** des maximales ≥ 35 °C [3]. Seuils lus dans le plan ORSEC de juin 2022 ; une révision depuis est possible, à revérifier.

### 3.2 Vent en général (notre calcul, 2005-2024)

| Station | Vent moyen | Part des heures de secteur NO (290-340°) | Direction dominante si vent ≥ 8 m/s | Jours/an rafale ≥ 16 m/s (58 km/h) | Jours/an rafale ≥ 28 m/s (100 km/h) | Rafale maximale mesurée |
|---|---|---|---|---|---|---|
| Perpignan | 4,5 | 44 % | 300-320° (76 % des cas) | 111 | 3,3 | 45,6 (164 km/h), 24/01/2009 |
| Cap Béar | 8,9 | 59 % | 310-330° (62 %) | 208 | 48 | 48,5 (175 km/h), 05/02/2015 |
| Leucate | 6,3 | 57 % | 310-330° (67 %) | 168 | 7,7 | 39,1 (141 km/h), 24/01/2009 |
| Sainte-Léocadie (2001-2016) | 2,7 | 3 % | dispersée : 40° et 190-230° | 45 | 0,6 | 34,8 (125 km/h), 27/01/2003 |
| Targasonne (2018-2025) | 2,8 | 10 % | 300-330° puis 230° | 46 | 5,6 | 40,0 (144 km/h), 02/02/2019 |

La fiche officielle de Perpignan donne un vent moyen de 4,6 m/s et le même record de 45,6 m/s [4]. Ce record est un minimum : la rafale n'est plus enregistrée à partir de 13 h ce jour-là, alors que le vent moyen montait encore à 30 m/s à 15 h.

Le vent de Cerdagne n'est pas celui de la plaine. Appliquer une « tramontane à 310° » à tout le département serait faux.

### 3.3 Scénario « tramontane » (notre calcul)

Jours dont la rafale maximale vient du secteur 270-350° (360° au Cap Béar). Médiane, puis entre crochets l'intervalle qui contient 90 % des jours.

| | Perpignan, tous ces jours | Perpignan, juin à septembre | Perpignan, ≥ 28 m/s | Cap Béar, tous ces jours | Cap Béar, juin à septembre |
|---|---|---|---|---|---|
| Fréquence | 102 j/an | 23 j/an | 3,3 j/an | 162 j/an | 49 j/an |
| Rafale maximale du jour | 19,8 [16-27] | 18,5 [16-23,5] | 29,0 [28-33] | 23,2 [17-36] | 20,6 [17-30] |
| Vent moyen maximal du jour | 12,1 [9-17] | 11,2 [9-14] | 18,2 [16-21] | 18,7 [12-29] | 16,0 [11-25] |
| Température | 14 °C [5-26] (horaire) | max du jour 26,7 °C [21-33] | 10 °C [3-18] (horaire) | 14 °C [5-25] (horaire) | max du jour 25,9 °C [21-31] |
| Humidité minimale du jour | 39 % [21-55] | 34 % [20-49] | 43 % [30-54] | 47 % [30-64] | 44 % [31-60] |

- Mois les plus ventés à Perpignan : janvier (12 jours), février et mars (11 à 12). Creux de juin à octobre (environ 6 jours par mois).
- Durée : un épisode (vent moyen ≥ 8 m/s, au moins 6 h) dure 13 h en médiane, plus de 56 h une fois sur vingt, 243 h au plus. Au Cap Béar : 20 h en médiane, plus de 100 h une fois sur vingt.
- Rapport rafale 3 s / vent moyen maximal de l'heure : 1,5 à Perpignan et Leucate, 1,17 au Cap Béar. Ne pas appliquer un seul coefficient partout.
- En été, le vent monte de 6 m/s la nuit à 9 m/s entre 10 h et 16 h, puis redescend. L'humidité fait l'inverse : 62 % à 4 h, 38 % à 14 h.

### 3.4 Scénario « marin » (notre calcul)

Rafale maximale du secteur 80-180° (200° au Cap Béar).

| | Perpignan | Cap Béar | Leucate |
|---|---|---|---|
| Fréquence ≥ 16 m/s | 6,5 j/an | 40 j/an | 28 j/an |
| Fréquence ≥ 28 m/s | aucun jour en 20 ans | 2,8 j/an | 1,6 j/an |
| Rafale maximale du jour | 17,7 [16-23] | 19,8 [16-29] | 20,0 [16-29] |
| Vent moyen maximal | 11,1 [9-14] | 16,5 [12-22] | 15,7 [12-23] |
| Température horaire | 17 °C [11-26] | 17 °C [11-25] | 16 °C [11-23] |
| Humidité horaire | 75 % [42-95] | 80 % [49-99] | 88 % [68-97] |
| Jours avec pluie ≥ 1 mm | 43 % | 24 % | 30 % |

Saison : octobre et novembre d'abord, puis mars et avril. Le marin est surtout un vent de côte ; à Perpignan il est seize fois plus rare que la tramontane.

**Variante « sud chaud », à prévoir à part.** Quand le flux de sud à sud-est passe les Albères l'été, il redescend chaud et turbulent (effet de foehn). C'est la situation du 14/08/2023, décrite dans le retour d'expérience des pompiers [5].

Cas extrême mesuré : Cap Béar, nuit du 14 au 15/06/2022, entre 23 h et 1 h. La température passe de 22 à 37 °C, l'humidité de 77 à 14 %, et la rafale atteint 40,3 m/s (145 km/h) de secteur sud. À Perpignan, au même moment, 26 °C et 14 m/s. Les données sont validées automatiquement (code 1). La cause (rafale chaude d'orage ou foehn) n'est pas vérifiée : à citer comme curiosité, pas comme scénario type.

### 3.5 Scénario « canicule » (notre calcul, Perpignan 2005-2026)

- Jours à 35 °C ou plus : 1,4 par an en 1961-1990, 2,9 en 1991-2020, 11,8 en 2017-2026, dont 33 en 2026 (données quotidiennes).
- Un tel jour : minimale 23 °C [20-26], humidité minimale 26 % [14-37], rafale maximale 11,8 m/s (42 km/h) [7-17]. Le vent moyen passe de 2,5 m/s la nuit à 5 m/s à 14 h : c'est une brise. Seuls 9 % de ces jours ont une rafale ≥ 16 m/s.
- Courbe médiane : 24 °C et 61 % à 4 h ; 30 °C et 43 % à 8 h ; 35 °C et 32 % à 13 h ; 32 °C et 36 % à 18 h ; 27 °C et 48 % à 22 h.
- Jours où les deux seuils canicule du § 3.1 sont atteints : 12 en 2025, 17 en 2026, 7 en 2018 et en 2024, 5 en 2003. Ce n'est pas le décompte des vigilances, décidées sur prévision.
- Record officiel : 42,4 °C le 28/06/2019 [4]. À 16 h ce jour-là : 18 % d'humidité et 4,6 m/s de vent.
- En altitude, garder d'autres valeurs : maximum absolu 31,6 °C à Targasonne (2017-2026), 36,2 °C à Sainte-Léocadie (1981-2017).

### 3.6 Jours propices au feu (notre calcul, Perpignan 2005-2026)

| Conditions le même jour | Fréquence |
|---|---|
| Tmax ≥ 30 °C, humidité ≤ 30 %, rafale ≥ 12 m/s | 10 j/an |
| Tmax ≥ 33 °C, humidité ≤ 25 %, rafale ≥ 12 m/s | 2,9 j/an (8 en 2026) |
| Tmax ≥ 30 °C, humidité ≤ 25 %, rafale ≥ 16 m/s | 1,1 j/an |
| Tmax ≥ 35 °C, humidité ≤ 20 %, rafale ≥ 12 m/s | 0,6 j/an (5 en 2026) |
| Tmax ≥ 35 °C, humidité ≤ 20 %, rafale ≥ 16 m/s | aucun cas |

De juin à septembre, l'humidité minimale du jour descend sous 24 % un jour sur dix, sous 20 % un jour sur vingt, sous 14 % un jour sur cent.

### 3.7 Valeurs à mettre dans l'outil

| Préréglage | Lieu de référence | Vent moyen (10 m) | Rafale | Direction | T | Humidité | Durée |
|---|---|---|---|---|---|---|---|
| Tramontane d'été courante | plaine | 11 m/s | 18,5 m/s (67 km/h) | 310° | 27 °C | 34 % | 13 h |
| Tramontane forte d'été | plaine | 14 m/s | 23,5 m/s (85 km/h) | 310° | 30 °C | 25 % | 24 h |
| Tramontane forte d'été | Côte Vermeille | 25 m/s | 30 m/s (108 km/h) | 320° | 26 °C | 40 % | 44 h |
| Tempête de tramontane | plaine | 18 m/s | 29 m/s (104 km/h) | 310° | 10 °C | 54 % | 24 h |
| Marin | côte | 16 m/s | 20 m/s (72 km/h) | 140-160° | 17 °C | 80 à 88 % | à régler |
| Sud chaud (type 14/08/2023) | pied nord des Albères | 14 m/s | 19 m/s (70 km/h) | 160° | 35 °C | 31 % | après-midi |
| Canicule | plaine | 5 m/s | 12 m/s (42 km/h) | brise | 35 °C, nuit 23 °C | 26 % | 3 jours et plus |
| Très chaud et sec (type 05/07/2026) | plaine | 8 m/s | 14 m/s (51 km/h) | 320° | 38 °C | 10 % | journée |

Les lignes « courante », « tempête », « marin » et « canicule » reprennent des médianes. Les deux lignes « forte d'été » prennent, pour le vent, la valeur dépassée un jour de tramontane d'été sur vingt ; leur température et leur humidité sont un choix de notre part à l'intérieur de la plage observée. Les durées de 24 h et 44 h sont celles qu'un épisode sur quatre dépasse, toutes saisons. Les deux lignes « type » sont des journées réelles.

### 3.8 Pluies extrêmes

**Maxima mesurés, réseau principal, 1993-2026 (notre calcul, heures rondes, valeurs douteuses exclues)**

| Durée | Maximum du 66 | Autres cas forts | Perpignan-Rivesaltes |
|---|---|---|---|
| 1 h | 117,0 mm, Torreilles, 25/08/2002 | 77,5 Cap Béar 12/06/2015 ; 76,9 Vivès 16/11/2003 | 57,0 (13/11/1999) |
| 2 h | 148,0 mm, Torreilles, 25/08/2002 | 106,6 Caixas 12/09/2023 ; 105,0 Targasonne 23/06/2017 | 71,2 |
| 3 h | 168,0 mm, Torreilles, 25/08/2002 | 122,6 Cap Béar 12/06/2015 | 79,0 |
| 6 h | 183,0 mm, Torreilles, 25/08/2002 | 154,4 Cap Béar 30/11/2014 | 109,0 (14/11/2005) |
| 12 h | 233,5 mm, Vivès, 12-13/11/1999 | 193,8 Le Perthus 11/04/2002 | 141,6 (14/11/2005) |
| 24 h | 310,0 mm, Vivès, 12-13/11/1999 | 255,2 Serralongue 22/01/2020 ; 239,9 Saint-Paul 30/11/2014 | 224,4 (13/11/1999) |

En heure glissante (pluies 6 minutes, 2005-2026) : 88,6 mm à Torreilles le 12/09/2018, contre 68,1 mm en heure ronde. L'heure ronde sous-estime donc la pointe, ici de près d'un quart.

**Événements plus anciens, relevés dans des documents officiels**

- 13/10/1986, littoral entre Canet et Torreilles : 378 mm en 6 h, dont 160 mm en 1 h et 312,5 mm en 3 h [6]. Station de Canet : 385,5 mm dans la journée [7].
- 24 au 26/10/1915, Perpignan : 464 mm en 59 h, dont 350 mm en 12 h [6] ; 435 mm en 24 h dont 130 mm en 1 h selon le PPR de Banyuls [8] ; 389,0 mm en un jour climatologique dans la base Météo-France [7].
- 17/10/1940, La Llau (Vallespir) : 840 mm en 24 h, pluviomètre débordé quatre fois, donc sous-estimé. Les « 1 000 mm » de Saint-Laurent-de-Cerdans sont « une valeur moins certaine » [9]. Ces relevés ne figurent pas dans le fichier quotidien ouvert, où seuls Valmanya (323,2 mm le 17) et Perpignan ont des valeurs du 16 au 20 octobre 1940.

**Pluies par période de retour, Perpignan (mm)**

| Source | 1 h, 10 ans | 1 h, 100 ans | 24 h, 10 ans | 24 h, 100 ans |
|---|---|---|---|---|
| Davy et Curt 1990, cité par le plan d'action inondation de Perpignan [10] | | | 130 | 209 |
| Formule de Montana, station de Perpignan, étude TGV [11] | 57 | 105 | 158 | 290 |
| Notre calcul, 34 ans d'heures rondes, loi de Gumbel | 34 [28-40] | 52 [40-63] | 153 [132-175] | 236 [198-268] |

La première source donne aussi, pour 24 h et 100 ans : Canohès 215 mm, Millas 278 mm, Perpignan-ville 192 mm.

Formule de Montana utilisée : i = a × t^(−b), avec i en mm/h, t en heures, donc h = a × t^(1−b). Pour 30 min à 24 h : 10 ans a = 57,1 ; 20 ans a = 66,5 ; 100 ans a = 105 ; b = 0,68 dans les trois cas. Elle donne pour 100 ans : 105 mm en 1 h, 149 en 3 h, 186 en 6 h, 290 en 24 h. Contrôlé : la notice écrit bien « i en mm/h, tc en heures », et ses deux jeux de coefficients se raccordent à 30 min (169 et 168 mm/h pour 100 ans), ce qui confirme les unités. Pour moins de 30 min, elle donne d'autres valeurs : a = 72,5 et b = 0,33 (10 ans), 91 et 0,29 (20 ans), 152,6 et 0,15 (100 ans). C'est la notice d'un promoteur qui cite une étude antérieure : l'étude d'origine n'a pas été vue, donc **non vérifié à la source primaire**.

Notre ajustement sur 100 ans de pluies journalières (1925-2026) donne 143 mm pour 10 ans et 225 mm [201-245] pour 100 ans. Il ne contient pas 1915 (389 mm), mesuré à un autre poste, ce qui montre sa limite.

**Recommandation.** Proposer des événements réels nommés (1999, 1986, 2002, 2020) plutôt qu'une « pluie centennale ». Si une valeur centennale est demandée, afficher la fourchette 209 à 290 mm en 24 h avec les sources.

Répartition dans le temps : prendre un relevé réel. À Torreilles le 25/08/2002, les heures finissant à 0 h, 1 h et 2 h donnent 31, 117 et 20 mm. À Perpignan les 12 et 13/11/1999, la pluie dure plus de 24 h avec deux pointes, 38,8 mm à 14 h et 57,0 mm à 2 h.

## 4. Cas de validation

1. **Fréquences de vent.** Fiche officielle de Perpignan [4] contre notre recalcul : voir § 1. L'écart est de 2 % sur les jours ≥ 16 m/s, sur des périodes un peu différentes.
2. **Feu de Cerbère et Banyuls, 16/04/2023, plus de 930 ha.** La préfecture parlait de vents au-delà de 80 km/h et de pointes à 120 km/h sur les reliefs [12]. Cap Béar a mesuré 33,2 m/s (120 km/h) de nord-ouest à 6 h, 29,8 m/s de vent moyen maximal (`FXY`, à 6 h ; corrigé au contrôle, 28,1 était le plus fort `FF`), 16 °C et 39 % d'humidité minimale (`UN`, à 11 h). Perpignan n'avait que 21,8 m/s (78 km/h). Ce feu d'avril est un feu de vent et de sécheresse, sans chaleur.
3. **Feu de Saint-André, 14/08/2023, 404 ha [5].** Vivès : rafale 19,4 m/s à 160°, 35,4 °C, 31 %. Cap Béar : 26,0 m/s à 150°. Perpignan : 16,0 m/s à 110°. Avec ce vent, un modèle doit pousser le feu vers le nord ou le nord-ouest ; à comparer avec le contour réel.
4. **Feu de Trévillach, départ le 04/07/2026, près de 5 000 ha [13].** Ille-sur-Têt le 4 : vent moyen de 5 à 7 m/s, 310-330°, rafale 14,7 m/s, 34,8 °C, 19 %. Le 5 : 36,9 °C, 11 %, rafale 13,9 m/s. La nuit du 4 au 5, le vent tourne au 230-270° et tombe à 3-4 m/s. La Météo des forêts avait mis le 66 au niveau 4 sur 4 dès les bulletins du 1er au 5 juillet.
5. **Pluie de novembre 1999.** 224,4 mm en 24 h glissantes dans les données horaires de Perpignan, 222 mm en jour climatologique dans la fiche officielle [4] : cohérent.
6. **Pluie d'août 2002 à Torreilles.** 148,0 mm en 2 heures rondes et 183 mm en 6 h dans les données, 162 mm en 2 h glissantes et 184 mm au total dans le PPRI de Perpignan [6] : cohérent.

## 5. Limites et ce qu'il ne faut pas affirmer

- **Ne pas confondre les deux rafales.** `FXI` (instantanée) dépasse `FXI3S` (3 s) de 6 à 12 %. Avec `FXI`, on compterait 7,9 jours par an à 100 km/h à Perpignan au lieu de 3,3.
- **À certaines stations, `FXI3S` est calculée et non mesurée** (colonne `STATUS_FXI3S`). C'est le cas de Saint-Paul-de-Fenouillet jusqu'en 2019. À Perpignan et au Cap Béar, elle est mesurée sur 2010-2019.
- **Le réseau complémentaire contient des pluies impossibles** qui ne sont pas marquées douteuses : 439,2 mm en 1 h à Prats-de-Mollo (15/01/2011), 425,6 à Rivesaltes (22/07/2009), 420,0 à Port-Vendres (28/02/2009). Aucun maximum ne doit en être tiré sans recoupement. Nous l'avons écarté.
- **Une station n'est pas une commune.** Vent mesuré à 10 m en terrain dégagé. Ne pas écrire « à Canohès, la rafale sera de 85 km/h » mais « scénario calé sur la station de Perpignan-Rivesaltes ».
- **Ne pas annoncer de record pour Canohès, Ille ou une autre commune** à partir de séries courtes (Ille-sur-Têt : 2019).
- **Ne pas présenter nos quantiles de pluie comme officiels.** 34 ans ne permettent pas de fixer une pluie centennale ; en 1 h, notre valeur est deux fois plus basse que la formule de Montana, et nous n'avons pas tranché.
- **Ne pas dire que le changement climatique renforce la tramontane.** Météo-France indique que la plupart des simulations prévoient moins de jours et des épisodes plus courts, sans tendance sur la vitesse [2].
- **Pas de prévision ni d'alerte.** Pour un événement en cours, renvoyer vers la Vigilance de Météo-France et la préfecture.
- Le domaine `object.files.data.gouv.fr`, encore cité par les moteurs de recherche, ne répondait pas depuis notre serveur le 29/12/2026. Utiliser les adresses OVH du § 2.
- Contrôle contradictoire du 29/12/2026. Refaits depuis les fichiers de Météo-France : fréquences et rafales du § 3.2, tramontane et marin des § 3.3 et 3.4, jours à 35 °C et canicules du § 3.5, tableau du § 3.6, maxima et ajustements du § 3.8, cas 2 à 6 du § 4. Tout retombe sur la note à moins de 5 % près pour Perpignan et Cap Béar, à moins de 10 % pour Sainte-Léocadie et Targasonne (42 jours par an au lieu de 45 et 46 au-dessus de 16 m/s). Non recontrôlés : Leucate, durées d'épisodes, 88,6 mm en heure glissante, réseau complémentaire.
- Non vérifié : conditions d'accès et valeurs SHYREG pour le 66, seuils canicule après 2022, contenu des fichiers AROME, tableau « Pluies de projet, BRLi 2003 » annoncé au sommaire de [10] mais introuvable dans le texte.

## 6. Cas d'usage

1. **Rejouer une journée réelle.** L'utilisateur choisit le 16/04/2023, le 14/08/2023 ou le 04/07/2026 ; l'outil charge vent, température et humidité heure par heure depuis un petit fichier préparé (quelques Ko par jour et par station).
2. **Préréglages de scénario** du § 3.7, avec la fréquence affichée à côté (« 23 jours par été à Perpignan »), pour qu'un élu distingue le courant de l'exceptionnel.
3. **Exercice communal de crise.** Pluie réelle de 1999 ou de 2002 appliquée au bassin de la commune, en écrivant clairement « pluie observée à Torreilles, transposée ».
4. **Fiche climat de la commune.** Station la plus proche, distance, altitude, jours de vent fort, jours à 35 °C et évolution depuis 1961, avec lien vers la source.

Pour un champ de vent sur le relief, l'étape suivante est de descendre AROME (1 km) ou une station vers la maille du modèle de terrain, puis de comparer aux 13 stations. Cela n'a pas été testé ici.

## 7. Sources

- [1] Météo-France, Les vents régionaux : https://meteofrance.com/comprendre-la-meteo/le-vent/les-vents-regionaux
- [2] Météo-France, Moins de jours de tramontane en 2022 : https://meteofrance.com/actualites-et-dossiers/actualites/climat/moins-de-jours-de-tramontane-en-2022
- [3] Préfecture des Pyrénées-Orientales, recueil spécial du 21/06/2022, plan ORSEC vagues de chaleur : https://www.pyrenees-orientales.gouv.fr/contenu/telechargement/35693/254040/file/RS+20220621-01.pdf
- [4] Météo-France, fiche climatologique de Perpignan : https://meteofrance.s3.sbg.io.cloud.ovh.net/data/synchro_ftp/REF_STATION/FICHECLIM_66136001.pdf
- [5] SDIS 66, retour d'expérience du feu de Saint-André, version grand public : https://ledepartement66.fr/wp-content/uploads/2024/11/SDIS-RETEX-Saint-Andre-Version-GRAND-PUBLIC-LABO-PO-1.pdf
- [6] DDTM 66, PPRI de Perpignan, rapport de présentation : https://www.georisques.gouv.fr/donnee-risques/PPR/Fiche-ppr/pprn/PPRN-Multi_2023_0032/document/33e6e603-4ba5-451e-930a-5b540111d151
- [7] Météo-France, données quotidiennes du 66 : https://www.data.gouv.fr/datasets/donnees-climatologiques-de-base-quotidiennes
- [8] DDTM 66, PPR de Banyuls-sur-Mer : https://www.pyrenees-orientales.gouv.fr/contenu/telechargement/34183/244968/file/02_Rapport_Presentation_BANYULS.pdf
- [9] Météo-France, Il y a 80 ans, la Catalogne et le Roussillon sous les eaux : https://meteofrance.com/actualites/il-y-a-80-ans-la-catalogne-et-le-roussillon-sous-les-eaux
- [10] Ville de Perpignan, plan d'action communal inondation, missions A et B, tableau 1 : https://www.mairie-perpignan.fr/sites/default/files/documents/l039etude-brl-oreade-conseil.pdf
- [11] Étude hydraulique d'un permis d'aménager à Perpignan (coefficients de Montana), source secondaire : https://www.mairie-perpignan.fr/sites/default/files/documents/pa02-notice-decrivant-le-terrain-et-le-projet_4-2.pdf
- [12] Maire-info, 17/04/2023, citant la préfecture : https://www.maire-info.com/incendie-et-secours/pyrenees-orientales-premier-grand-incendie-de-lannee-plus-de-900-hectares-parcourus-article-27416
- [13] Département des Pyrénées-Orientales, communiqué du 22/07/2026 : https://www.ledepartement66.fr/media/2026/07/CP_SessionDepartementale_22Juillet2026.pdf ; date de départ : presse, https://fr.euronews.com/2026/07/06/dans-les-pyrenees-orientales-les-incendies-ont-parcouru-plus-de-4-600-hectares
- Météo-France, durées de retour de précipitations, méthode (LR-GEV, GPD, SHYREG) : https://climatheque.meteo.fr/Docs/DRR2R-methode.pdf
- Météo-France, descriptif des données horaires : https://static.data.gouv.fr/resources/donnees-climatologiques-de-base-horaires/20260603-085646/climatologie-donnees-horaires-descriptif-20260603.pdf
- Météo-France, descriptif COMEPHORE : https://static.data.gouv.fr/resources/reanalyses-comephore/20260909-150531/radar-donnees-comephore-descriptif-20250604.pdf
- Météo-France, présentation de la Météo des forêts : https://static.data.gouv.fr/resources/archives-de-la-meteo-des-forets/20260909-143937/donnees-expertisees-presentation-meteodesforets-20260909.pdf
