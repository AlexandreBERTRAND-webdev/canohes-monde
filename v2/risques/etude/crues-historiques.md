# Crues historiques des Pyrénées-Orientales : cas de validation pour un modèle d'inondation

Étude du 29/12/2026. Toutes les requêtes citées ont été lancées ce jour-là. « Non vérifié » veut dire que la source n'a pas pu être ouverte. « Calcul de l'étude » désigne une valeur obtenue ici à partir des données citées.

## 1. Verdict

Faisable et crédible pour les crues récentes, partiel pour 1992 et 1999, ordre de grandeur seulement pour 1940.

| Événement | Niveaux relevés | Débit | Pluie | Usage conseillé |
|---|---|---|---|---|
| Gloria, janvier 2020 | 298 cotes nivelées (Têt 108, Agly 187, Maury 3) | chronique fine ; bon sur la Têt, discuté sur l'Agly | horaire, 16 postes | validation principale |
| Novembre 1999 | 31 cotes nivelées, 9 communes | chronique, mais au pas de 3 h autour du pic de l'Agly, qui est incertain (corrigé au contrôle) | horaire, 10 postes | validation, avec rupture de digue et mer haute |
| Septembre 1992 | 21 cotes nivelées, 18 communes | chronique fine sur Têt, Tech, Agly ; rien sur le Réart | journalière, 54 postes | validation de petits bassins |
| Novembre 2011 | 64 cotes nivelées, 7 communes (Albères, côte) | peu de stations sur ces cours d'eau | horaire, 14 postes | ruissellement et torrents côtiers |
| Mars 2013, novembre 2014 | 60 repères dont 2 seulement nivelés | chronique fine | horaire | validation de débits, niveaux à compléter |
| Octobre 1940 | 6 repères dont 2 cotes nivelées | estimations de 2 900 à 3 600 m³/s à Céret, contestées à la baisse | 2 postes seulement en données ouvertes | scénario extrême, avec fourchette |

Le point fort est la base nationale des repères de crues : 524 repères dans le 66, dont 437 avec une altitude d'eau. Ils couvrent 57 communes sur 226. Pour les 169 autres, aucune validation locale n'est possible avec cette base.

## 2. Données

| Nom | Producteur | Accès exact | Format | Résolution | Couverture du 66 | Date | Licence | Test du 29/12/2026 |
|---|---|---|---|---|---|---|---|---|
| Repères de crues, export tableur | Vigicrues / SPC Méditerranée Ouest et contributeurs | `https://www.reperesdecrues.developpement-durable.gouv.fr/recherche/recherche_repere/export/csv?departement%5B%5D=66` | CSV | point | 524 repères, 57 communes | 1876 à 2020 | textes du site sous Etalab 2.0 (pied de page) ; réutilisation des repères soumise à conditions, voir partie 5, point 11 (corrigé au contrôle) | 200, 147 Ko, plafonné à 500 lignes |
| Repères de crues, export carte | idem | même adresse avec `/export/sig` | GeoJSON WGS84 | point | idem | idem | idem | 200, 426 Ko, plafonné à 500 |
| Hub'Eau hydrométrie v2, stations | SCHAPI / OFB | `https://hubeau.eaufrance.fr/api/v2/hydrometrie/referentiel/stations?code_departement=66&size=500` | JSON | point | 105 stations, ouvertes ou fermées | tenu à jour | Licence Ouverte (CGU) | 200, 105 stations |
| Hub'Eau, maximums journaliers | idem | `https://hubeau.eaufrance.fr/api/v2/hydrometrie/obs_elab?code_entite=Y047403001&grandeur_hydro_elab=QIXnJ` (débit) ou `HIXnJ` (hauteur) | JSON, L/s et mm | jour | environ 20 à 30 stations répondent par crue | depuis 1966-1971 selon la station | Licence Ouverte | 200, ou 206 si la réponse dépasse 20 000 lignes (tronquée) |
| HydroPortail, chroniques fines | SCHAPI | `https://hydro.eaufrance.fr/stationhydro/ajax/{station}/series` (paramètres `hydro_series[...]`) | JSON | 5 à 60 min, jusqu'à 3 h dans les crues anciennes | idem | idem | non vérifiée : la page des [mentions légales](https://hydro.eaufrance.fr/edito/mentions-legales) répond 200, mais je n'y ai pas trouvé de clause de réutilisation (corrigé au contrôle) | 200. Adresse interne au site, sans garantie de durée |
| Pluies quotidiennes | Météo-France | `https://meteofrance.s3.sbg.io.cloud.ovh.net/data/synchro_ftp/BASE/QUOT/Q_66_avant-1949_RR-T-Vent.csv.gz` et `Q_66_previous-1950-2024_RR-T-Vent.csv.gz` | CSV gz | jour, point | 27 à 54 postes par événement depuis 1986, 2 en 1940 | avant 1949 à 2024 | Licence Ouverte 2.0 (`lov2` sur data.gouv.fr) | 200 (2,0 Mo et 13,9 Mo) |
| Pluies horaires | Météo-France | même serveur, `BASE/HOR/H_66_1990-1999.csv.gz`, `H_66_2010-2019`, `H_66_previous-2020-2024` | CSV gz | heure, point | 10 postes en 1999, 16 en 2020, aucun en 1992 | 1880 à 2026 | idem | 200 (13,9 à 60,9 Mo, à lire en flux) |
| Arrêtés CatNat (GASPAR) | Géorisques | `https://www.georisques.gouv.fr/api/v1/gaspar/catnat?code_insee=66136&page_size=100` | JSON | commune | 226 communes, 2 520 lignes | depuis 1982 | Licence Ouverte, d'après la [fiche data.gouv.fr](https://www.data.gouv.fr/datasets/base-nationale-de-gestion-assistee-des-procedures-administratives-relatives-aux-risques-gaspar) (corrigé au contrôle) | 200 |

Le CSV est coupé à 500 lignes alors que le site annonce 524 résultats pour le 66. Il faut découper par période avec `&date_crue_debut=AAAA-MM-JJ&date_crue_fin=AAAA-MM-JJ`, puis ajouter les 3 repères sans date. Je n'ai trouvé ni WFS ni API publique documentée : `/api` et `/rest/repere` répondent 404. L'export GeoJSON filtré par département rend le même service.

Chaque fiche HTML (adresse donnée dans la colonne URL du CSV, réponse 200) ajoute la référence nivelée. Quand cette référence est « sol », la fiche donne l'altitude du terrain et la hauteur d'eau, ce que le CSV ne contient pas. Les fiches PDF (`/export/{id}/repere`) répondent 403.

Accès en échec le jour du test :
- BDHI (base historique des inondations) : pas de réponse.
- pluiesextremes.meteo.fr : la page annonce une suspension depuis le 19/07/2024.
- HAL et HAL-INRAE : délai dépassé. La thèse de M. Boudou (2015) et sa monographie sur 1940 n'ont pas été lues.
- Rapport interministériel sur novembre 1999 (vie-publique.fr, 014000280) : page à exécuter en JavaScript, contenu non lu.
- CORE et La Houille Blanche (shf-hydro.org) : 403.

## 3. Méthode et formules

### 3.1 Comparer un modèle aux repères

- Hauteur d'eau au point : `h = Z_eau − Z_sol`, avec Z_eau du repère (NGF IGN69) et Z_sol de la fiche, ou à défaut du modèle de terrain.
- Écart au repère i : `e_i = Z_modèle,i − Z_repère,i`. Publier le biais (moyenne des e_i), l'erreur absolue moyenne et la part des repères à moins de 0,30 m et de 0,50 m.
- Emprise : `CSI = TP / (TP + FP + FN)`, où TP est la surface inondée à la fois dans le modèle et dans l'observation, FP l'inondé en trop, FN le manqué [S14].
- Un repère hors de l'emprise simulée compte comme une erreur. Le retirer du calcul embellit le résultat.

### 3.2 Précision réaliste

| Élément | Valeur | Source |
|---|---|---|
| Trace de crue notée « excellente » | ± 0,05 pied, soit 1,5 cm | USGS TM3-A24 [S13] |
| Trace « médiocre » (poor) | ± 0,40 pied, soit 12 cm ; au-delà, « très médiocre » | [S13] |
| Topographie du modèle réglementaire de l'Agly (1996) | ± 0,30 m | PPR Rivesaltes [S6] |
| Erreur moyenne d'un modèle à maille de 2 m sur une crue de 2021 en Belgique | 0,56 m sur la hauteur, CSI 0,86 | [S15] |
| Même pic, même station, deux publications officielles | 747 et 937 m³/s (Agly à Rivesaltes, 2020) | [S2], [S3] |

Proposition de cette étude, à faire valider par un hydraulicien : annoncer ± 0,30 m sur le niveau et ± 25 % sur le débit de pointe, et ne jamais revendiquer mieux.

### 3.3 Contrôle de cohérence entre échelles et repères (calcul de l'étude)

HydroPortail affiche des zéros d'échelle comme « 0,011 m » à Rivesaltes. La station du Mas de Jau porte à la fois 58 (NGF 1884) et 0,058715 (IGN69) : la valeur IGN69 est donc à multiplier par 1 000. Avec cette lecture, la cote maximale à l'échelle se compare aux repères voisins :

| Station | Crue | Échelle + zéro (m NGF) | Repère proche | Écart |
|---|---|---|---|---|
| Têt à Perpignan (Pont Joffre) | 2020 | 3,215 + 23,562 = 26,78 | 27,06 à 91 m en amont et 26,47 à 155 m en aval | cohérent avec la pente |
| Têt à Bompas | 2020 | 18,62 | 18,54 à 50 m | 0,08 m |
| Agly au Mas de Jau | 1999 | 65,98 | 65,84 à 84 m | 0,14 m |
| Agly au Mas de Jau | 2020 | 64,39 | 64,43 à 113 m | 0,04 m |
| Tech à Elne | 1992 | 12,96 | 13,30 à 55 m | 0,34 m |
| Agly à Rivesaltes | 2020 | 18,84 | 18,19 à 50 m | 0,65 m, inexpliqué |
| Agly à Planèzes amont | 2020 | 112,05 | 111,11 à 70 m | 0,94 m, inexpliqué |
| Têt à Saint-Féliu-d'Amont | 2020 | 85,85 | 81,72 à 179 m | 4 m, zéro ou position à vérifier |

Pour les trois dernières stations, il ne faut pas caler un modèle sur « échelle + zéro » sans confirmation du service de prévision des crues.

### 3.4 Conditions aux limites

- Les barrages changent la crue. Vinça (Têt, 1976) a ramené le pic de 1992 à Perpignan de 2 120 à 1 190 m³/s ; il serait transparent pour une crue de type 1940 (200 Mm³ contre 24 Mm³ utiles) [S5]. Le barrage de l'Agly à Caramany date de 1994 [S6]. Rejouer 1940 ou 1992 impose l'état de l'époque.
- Niveau de la mer : le modèle réglementaire de l'Agly retient jusqu'à 1,40 m NGF pendant six heures par coup d'Est [S6].
- Fenêtre de pluie quotidienne : la carte Météo-France du 17/10/1940 va de 6 h à 6 h UTC [S5]. Décaler d'autant avant de comparer avec un débit.

## 4. Cas de validation

### 4.1 Débits et hauteurs de pointe

Maximums instantanés journaliers Hub'Eau (QIXnJ en m³/s, HIXnJ en m). Presque tous les pics de débit portent la qualification « Douteuse », alors que les hauteurs sont notées « Bonne ».

| Station (code) | 26/09/1992 | 12-13/11/1999 | 06/03/2013 | 29-30/11/2014 | 22-23/01/2020 |
|---|---|---|---|---|---|
| Têt à Perpignan (Y047403001) | 1 108 ; 2,67 m | 876 ; 2,31 m | 633 | 641 | 1 282 ; 3,215 m |
| Têt à Marquixanes (Y044401001) | 1 002 ; 7,91 m | 57 | 141 | 359 (01/12) | 365 ; 4,33 m |
| Tech à Elne (Y028406001) | 1 526 ; 5,91 m | 867 ; 4,80 m | 666 ; 4,87 m | 545 | 822 ; 5,29 m |
| Agly au Mas de Jau (Y066404001) | 1 408 ; 6,04 m | 1 776 ; 7,26 m | 929 ; 7,21 m | 786 ; 6,44 m | 682 ; 5,68 m |
| Agly à Rivesaltes (Y067406001) | non ouverte | non ouverte | 1 022 ; 7,68 m | 948 ; 7,41 m | 937 ; 7,45 m |
| Agly à Planèzes aval (Y063403002) | 1 040 ; 7,20 m | 33 | 245 | 237 | 484 ; 5,90 m |
| Verdouble à Tautavel (Y065501001) | 295 | 922 ; 4,68 m | 433 | 538 ; 4,43 m | 295 |
| Réart à Saleilles (Y033400101) | pas de donnée | pas de donnée | 101 | 245 ; 3,47 m | 142 |
| Massane à Argelès (Y011541001) | 0,7 | 190 ; 3,83 m | 30 | 60 | 14 |

Novembre 2005 : Têt à Perpignan 495, Tech à Elne 397. Janvier 2006 : Têt 341, Tech 426. Avril 2020 : Têt 917 dans Hub'Eau, 869 selon le PAPI.

Forme des crues d'après HydroPortail (calcul de l'étude, par intégration de la chronique ; heures en TU) :

| Crue | Pic | Heure du pic | Volume | Montée de 10 % du pic au pic |
|---|---|---|---|---|
| Têt à Perpignan 1992 | 1 110 m³/s | 26/09 21:07 | 42 Mm³ | 1 h 41 |
| Têt à Perpignan 1999 | 876 | 13/11 04:36 | 55 Mm³ | 15 h 24 |
| Têt à Perpignan 2020 | 1 280 | 23/01 12:00 | 163 Mm³ | 37 h 35, deux pics |
| Tech à Elne 1992 | 1 530 | 26/09 22:21 | 36 Mm³ | 1 h 31 |
| Agly au Mas de Jau 1999 | 1 960 | 13/11 01:30 | 115 Mm³ | 7 h 30 |
| Agly à Rivesaltes 2013 | 1 020 | 06/03 13:28 | 89 Mm³ | 16 h 36 |
| Agly à Rivesaltes 2014 | 948 | 30/11 10:50 | 71 Mm³ | 17 h 35 |

Les volumes dépendent de la fenêtre d'intégration, que ce tableau ne précise pas. Au contrôle, la Têt 2020 donne 178 Mm³ du 20 au 27 janvier et l'Agly 1999 122 Mm³ du 12 au 15 novembre. Fixer la fenêtre avant de comparer un volume simulé. Pour la Têt en 2020, le PAPI compte 17 h de montée jusqu'au premier pic (1 010 m³/s, le 22/01 à 17 h), et non jusqu'au second [S5] (ajouté au contrôle).

Deux pics se contredisent selon la publication :
- Agly au Mas de Jau en 1999 : 1 776 m³/s (Hub'Eau), 1 960 (HydroPortail), plus de 2 000 (PPR de Rivesaltes). Corrigé au contrôle : le trou de 11 h de la chronique tombe pendant la décrue (le 14/11, de 165 à 93 m³/s) et n'explique pas l'écart. La vraie faiblesse est le pas de 3 h autour du maximum : 1 350 m³/s à 22:30, puis 1 960 à 01:30. Le pic et la montée de 7 h 30 reposent sur un seul point ([série HydroPortail Y066404001](https://hydro.eaufrance.fr/stationhydro/Y066404001/series)).
- Agly à Rivesaltes en 2020 : 937 m³/s (Hub'Eau) et 747 (HydroPortail). La chronique de débit s'interrompt de 19:15 (746 m³/s) à 00:30 (747 m³/s), au moment où la hauteur culmine (22:15, 7,448 m) ; heure de début corrigée au contrôle ([série HydroPortail Y067406001](https://hydro.eaufrance.fr/stationhydro/Y067406001/series)).

Ajouté au contrôle : au Mas de Jau, une hauteur presque égale donne un débit double, 7,26 m et 1 776 m³/s en 1999 contre 7,21 m et 929 m³/s en 2013 [S2]. Soit la section ou la courbe de tarage a changé, soit une des valeurs est fausse. Ne pas caler un modèle sur ces débits sans l'avis du service de prévision des crues.

### 4.2 Gloria, 21 au 23 janvier 2020

Pluie : 386 mm à Amélie-les-Bains, 378,5 à Serralongue, 364 à La Llau, 322 à Taurinya du 20 au 24 janvier, avec une intensité faible (26 mm au plus en 1 h) [S4]. La limite pluie-neige, descendue à 300 m, est remontée à 1 600 m [S5]. Débordements surtout à l'aval de Bompas (Villelongue-de-la-Salanque, Sainte-Marie-la-Mer, Canet-en-Roussillon) [S5]. Période de retour de la Têt proche de 50 ans selon le SPC, cité par le PAPI [S5].

Échantillon de points à comparer. La liste complète vient de l'export.

| Id | Commune | Longitude, latitude | Eau (m NGF) | Sol (m NGF) | Hauteur |
|---|---|---|---|---|---|
| 835545 | Villelongue-de-la-Salanque | 2,98529 ; 42,72703 | 6,93 | 6,78 | 0,15 m |
| 835498 | Sainte-Marie-la-Mer | 3,00996 ; 42,72176 | 4,81 | 4,26 | 0,55 m |
| 835513 | Sainte-Marie-la-Mer | 3,02013 ; 42,72300 | 3,35 | 3,01 | 0,34 m |
| 835515 | Sainte-Marie-la-Mer | 3,01647 ; 42,72917 | 3,18 | 2,90 | 0,28 m |
| 840231 | Rivesaltes | 2,88385 ; 42,77503 | 20,16 | 19,63 | 0,53 m |
| 840235 | Rivesaltes | 2,88771 ; 42,77053 | 19,34 | 19,15 | 0,19 m |
| 840124 | Claira | 2,92018 ; 42,76574 | 13,78 | 13,32 | 0,46 m |
| 840130 | Claira | 2,95289 ; 42,76791 | 7,77 | 7,42 | 0,35 m |
| 840227 | Rivesaltes | 2,87315 ; 42,77168 | 20,92 | non donné | s.o. |
| 835481 | Bompas | 2,93276 ; 42,71525 | 18,54 | non relevé ici | s.o. |

Sur cet échantillon, les hauteurs vont de 5 à 55 cm. Un modèle de terrain faux de 30 cm suffit à faire disparaître ou à inventer ces inondations.

### 4.3 Novembre 1999

Pluie du 12 au 13 novembre : 340 mm à Thuir, 328 à Céret, 304 à Vivès en une journée ; 57 mm en 1 h à Perpignan, 96 mm en 3 h à Vivès [S4]. Le PPR donne jusqu'à 460 mm sur le bassin de l'Agly [S6]. Trois morts dans le département selon le PPR [S6]. Agly proche de la crue centennale pour le débit maximal, mais pas pour le volume [S6] ; Têt à Perpignan d'environ 11 ans seulement [S5].

| Id | Lieu | Longitude, latitude | Eau (m NGF) |
|---|---|---|---|
| 768163 | Estagel, 3 boulevard de la République (corrigé au contrôle) | 2,70055 ; 42,77229 | 76,77 |
| 768144 | Estagel, Mas de Jau | 2,73013 ; 42,77821 | 65,84 |
| 768210 | Rivesaltes, pont de la Llobère | 2,86860 ; 42,77118 | 22,58 |
| 768230 | Rivesaltes, rue de la Broumerie | 2,88771 ; 42,77053 | 19,80 |
| 422551 | Rivesaltes, pont de l'A9 | 2,89300 ; 42,77296 | 20,37 |
| 422557 | Pia, pont de la RN 9 | 2,90103 ; 42,77207 | 18,59 |
| 768270 | Saint-Laurent-de-la-Salanque | 2,99887 ; 42,77498 | 3,78 |
| 768242 | Saint-Laurent-de-la-Salanque | 3,01064 ; 42,77290 | 3,58 |
| 492209 | Tautavel, pont de la RD 9 (Verdouble) | 2,74235 ; 42,81518 | 99,14 |
| 768584 | Thuir, pont de la RD 612 (Basse) | 2,75947 ; 42,63996 | 89,13 |
| 768572 | Pézilla-la-Rivière, village | 2,76940 ; 42,69476 | 68,01 |

À Estagel, des plaques donnent directement la hauteur au-dessus du sol : 0,71, 0,89, 1,04 et 2,40 m. Rue de la Broumerie à Rivesaltes, le même point donne 0,65 m en 1999 et 0,19 m en 2020 avec le sol nivelé en 2020. Une rupture de digue a eu lieu dans la basse plaine : un modèle sans brèche ne peut pas reproduire les niveaux de l'aval.

### 4.4 Septembre 1992

Pluie du 26 : 260 mm à Caixas, 240 à Céret, 228 à Codalet, 227 à Py, 200 à Canohès [S4]. Le PAPI compte 1 600 km² à plus de 150 mm en 4 h [S5]. Trois morts, dans les gorges de la Rotja, à Nyer [S5] ; le PPR de Rivesaltes donne aussi trois victimes [S6].

Repères nivelés du Réart et de la Canterrane, sur des petits bassins à crue éclair : Fourques 127,94 (id 768438) et 119,68 (768477) ; Villemolaque 82,21 (422576) ; Perpignan, ancien pont de la D914, 24,01 (768540) ; Saleilles 15,46 (422564, église) et 15,00 (422570, mairie) ; Terrats 107,48 (768484) ; Llupia 104,13 (768431) ; Trouillas 86,43 (768490) ; Pollestres 42,81 (768535). Aucun débit du Réart n'est disponible pour cette date (vérifié dans Hub'Eau et HydroPortail). Ajouté au contrôle : une station a existé à Villeneuve-de-la-Raho, au Mas Palégry (Y033401001). Ses données vont de février 1967 à janvier 1991 et elle a fermé le 27/09/1992, au lendemain de la crue. Son maximum, 520 m³/s le 22/09/1971 ([HydroPortail](https://hydro.eaufrance.fr/stationhydro/Y033401001/fiche)), donne un ordre de grandeur pour ce bassin. Le [DDRM, édition 2023](https://www.pyrenees-orientales.gouv.fr/contenu/telechargement/47803/364931/file/Rapport+DDRM66+-+2024-11-06.pdf) signale lui aussi une crue du Réart en 1971 (2 victimes, 200 campeurs). La Canterrane à Terrats a donné 99,8 m³/s.

Tech : Céret 124,57 (422518), Le Boulou 72,14 (768565), Elne 13,30 (492038).

### 4.5 Le Boulou : neuf crues du Tech au même pont

Repères au lieu-dit Las Parets (2,83187 ; 42,51836), en m NGF :

| 1940 | 1876 | 1907 | 1961 | 1962 | 1992 | 1963 | 1932 | 1930 |
|---|---|---|---|---|---|---|---|---|
| 74,18 | 73,02 | 72,77 | 72,44 | 72,21 | 72,14 | 71,90 | 71,47 | 71,01 |

L'aiguat de 1940 dépasse 1992 de 2,04 m et la deuxième crue connue de 1,16 m. La fiche 768565 contient une petite erreur : elle place 1932 à 0,47 m sous 1992, alors que les cotes donnent 0,67 m.

### 4.6 Rivesaltes, passage à gué : cinq crues au même support

Hauteurs au-dessus du terrain naturel (2,87977 ; 42,77328) : 4,00 m en 1940, 3,70 m en 1999, 3,60 m en 2013, 3,30 m en 2005, 3,25 m en 2014. Le classement est un bon test. L'année 2005 est à écarter pour l'instant : la station voisine donne 5,42 m en 2005 contre 7,41 m en 2014, soit 2 m de moins, alors que les plaques sont à 5 cm près au même niveau.

### 4.7 Octobre 1940

Pluie :
- 840 mm en 24 h à la centrale de La Llau, valeur retenue par Météo-France, avec un pluviomètre qui a débordé. Environ 1 000 mm à Saint-Laurent-de-Cerdans, valeur « moins certaine » [S7].
- D'après Quesnel et Pardé, repris par le PPR de Rivesaltes : 700 à 1 200 mm le 17 sur le flanc sud du Canigou, 600 à 700 sur le versant nord, 200 à 300 en Fenouillèdes [S6].
- Le fichier ouvert de Météo-France ne contient que deux postes pour ces dates : Valmanya (323,2 mm le 17, 641,5 mm du 16 au 21) et Perpignan (46,8 mm le 17, 326,4 mm du 16 au 21) [S4]. Le champ de pluie de 1940 devra donc venir de la carte d'isohyètes, reproduite dans le PAPI.

Débits estimés :

| Lieu | Valeur | Source |
|---|---|---|
| Tech à Céret, pont du Diable | estimations de 2 500 à 7 000 ; expertise Lefort 2 900 à 3 600, plus probable 3 300 ; valeur du PPR 3 300 à 3 500 | [S8] |
| Tech au Boulou | 3 500 (Pardé) | [S8] |
| Tech à Arles-sur-Tech | 4 600 (Quesnel, 1941) | [S8] |
| Têt à Perpignan | 3 600 à 3 620 | [S5], [S9] |
| Têt au pont de Millas | 2 000 | [S5] |
| Têt à Vinça | 1 500 à 1 815 | [S5] |
| Cady à Vernet-les-Bains, à Villefranche | 300 ; 600 | [S5] |
| Boulès | 635 | [S5] |
| Agly à Rivesaltes | 2 000, période de retour 60 à 75 ans | [S6] |
| Verdouble à Tautavel | 489 | [S6] |

Gaume et ses collègues (2020, 2022) ont repris les archives et simulé la crue en 2D. Ils concluent que ces débits ont été largement surestimés et qu'ils sont incompatibles avec les témoignages et les niveaux relevés. Ils expliquent les niveaux d'Elne par la rupture d'un remblai ferroviaire [S10, S11]. Leurs valeurs révisées ne figurent pas dans les résumés et n'ont pas été trouvées.

Niveaux : Le Boulou 74,18 m NGF ; Perpignan, amont du pont Joffre, 29,99 m NGF (5,71 m au-dessus d'un zéro à 24,28 m, id 817778, repère disparu). C'est environ 3 m de plus que Gloria au même endroit. L'échelle actuelle a un autre zéro (23,56 m) : ne pas comparer les lectures brutes. Latour-de-France : 3,10 m au-dessus du sol (id 770307).

Victimes, selon la source : 47 en France [S10, S11], 48 dans la vallée du Tech [S6, S8], 50 dans le département [S7], aucune victime directe dans le bassin de la Têt [S5]. Côté catalan : 90 selon l'Université de Barcelone, qui cite le rapport officiel de l'époque [S12], plus de 100 selon Gaume, plus de 300 selon Météo-France. Citer la source avec le chiffre.

### 4.8 Pluies urbaines

- 26 octobre 1915, Perpignan : 389 mm en un jour à l'Observatoire, 464 mm du 24 au 26 [S4]. 1,30 m d'eau quai Vauban et plus de 2,50 m dans les points bas voisins, 2 morts [S5]. Le PPR de Céret date l'épisode du 24 octobre ; le fichier de Météo-France donne le 26.
- 13 octobre 1986 : 385,5 mm en un jour à Canet-en-Roussillon, 304 à Torreilles [S4] ; 160 mm en 1 h au mas Nérel [S6].

### 4.9 Communes reconnues en catastrophe naturelle « inondation »

Calcul de l'étude sur l'API GASPAR, d'après la date de début de l'événement : 1986, 58 communes ; 1992, 186 ; 1999, 100 ; 2005, 13 ; janvier 2006, 0 ; 2011, 29 ; 2013, 35 ; 2014, 140 ; octobre 2019, 11 ; Gloria 2020, 97. Victimes récentes : une automobiliste en mars 2013 à Pollestres [S5] ; un homme de 73 ans mort d'un malaise cardiaque à Rivesaltes en novembre 2014, selon la préfecture citée par l'AFP [S16] ; aucun mort signalé pour Gloria dans le 66 d'après une dépêche vue en extrait seulement (non vérifié).

Ajouté au contrôle, les reconnaissances postérieures à 2020 ([API GASPAR](https://www.georisques.gouv.fr/api/v1/gaspar/catnat?code_insee=66038&page_size=100)) : 12/09/2023, six communes (Canohès, Llupia, Perpignan, Ponteilla, Thuir, Trouillas) ; 28/10/2024, Perpignan ; 12/07/2025, Céret, Ille-sur-Têt, Montner ; 21/12/2025, Saint-Nazaire ; 25/12/2025, Pézilla-la-Rivière ; 26/12/2025, Canohès ; 18/01/2026, Perpignan et Port-Vendres. La crue de fin décembre 2025 est un cas récent à étudier pour Canohès : pics Hub'Eau de 194 m³/s et 3,27 m sur le Réart à Saleilles le 26/12, 275 m³/s et 4,08 m sur l'Agly à Rivesaltes, 281 m³/s sur la Têt à Perpignan et 313 m³/s sur le Tech à Elne le 28/12 [S2].

## 5. Limites et ce qu'il ne faut pas affirmer

1. Ne pas écrire « le Tech a atteint 3 500 m³/s en 1940 » comme un fait. Écrire : « estimé entre 2 900 et 3 600 m³/s à Céret, valeur jugée surestimée par des travaux récents ».
2. Ne pas présenter 1 000 mm en 24 h comme un record mesuré. La valeur retenue par Météo-France est 840 mm.
3. Ne pas annoncer un modèle « validé pour le 66 ». Il pourra l'être sur les tronçons où des repères existent, par exemple la Têt et l'Agly aval en 2020.
4. Les périodes de retour varient selon les études. Pour la Têt à Perpignan, l'étude BRL donne 1 800 m³/s à 30 ans, 2 100 à 50 ans et 2 500 à 100 ans [S9]. Le PAPI de 2020 donne 1 330 à 30 ans et 1 740 à 50 ans, tout en classant Gloria (1 280) proche de 50 ans [S5]. Toujours citer l'étude.
5. Aucun repère du 66 n'a d'incertitude renseignée, et l'expertise du niveau n'est « valable » que pour 13 repères sur 524. Une partie des points Gloria repose sur des témoignages.
6. La base contient des erreurs : cours d'eau mal attribué (la Baillaury classée « Mer Méditerranée »), un repère daté du 11/12/1999 à Saint-Laurent-de-la-Salanque qui ressemble à une inversion du 12/11, certaines cotes incohérentes entre voisins.
7. Un repère indique un maximum local, parfois gonflé par un pont ou un embâcle. Il ne donne ni l'heure, ni la vitesse, ni le débit.
8. Le lit bouge. Un modèle construit sur le terrain actuel ne peut pas retrouver exactement les niveaux de 1940 ou de 1992.
9. Un arrêté CatNat est une décision administrative. Le record de communes (226) concerne janvier 2009, et 222 communes figurent dans l'arrêté de janvier 1992. Cela ne mesure pas l'eau.
10. Un commentaire de la base cite le nom d'un particulier. Filtrer ce champ avant toute publication. Ne pas afficher non plus la localisation des ruptures ou des faiblesses d'ouvrages, même si des documents publics en parlent.
11. Ajouté au contrôle : les [mentions légales de la base des repères](https://www.reperesdecrues.developpement-durable.gouv.fr/mentions-legales) demandent de ne pas altérer les données et de citer la source « © VIGICRUES » avec la date de mise à jour. Elles interdisent de croiser les repères, notamment leur géolocalisation, avec des bases contenant des données personnelles. Un croisement des repères avec un fichier d'habitants ou de propriétaires est donc exclu.

## 6. Cas d'usage

1. Page « preuves » du simulateur : pour chaque crue rejouée, carte des repères avec niveau observé, niveau simulé et écart, y compris les mauvais points.
2. Fiche par commune : repères présents, crues connues, arrêtés CatNat, et la mention « aucun repère, pas de validation locale » pour les 169 communes sans donnée.
3. Mémoire du risque pour les villes : afficher dans la scène 3D la hauteur réelle de 1999 ou de Gloria à un endroit connu, avec l'identifiant du repère.
4. Banc d'essai automatique : à chaque version du modèle, rejouer la Têt aval 2020 (108 cotes) puis l'Agly 2020 et 1999, et refuser la version si l'erreur augmente.

Ordre conseillé : caler sur la Têt aval 2020, puis tester sans nouveau réglage sur l'Agly 2020 avec les deux débits (747 et 937), l'Agly 1999 et le Réart 1992. Garder 2013 et 2014 comme test à l'aveugle.

## 7. Sources

- [S1] Repères de crues, https://www.reperesdecrues.developpement-durable.gouv.fr/ (200)
- [S2] Hub'Eau hydrométrie, https://hubeau.eaufrance.fr/page/api-hydrometrie ; CGU https://hubeau.eaufrance.fr/page/conditions-generales (200 pour l'API et les CGU)
- [S3] HydroPortail, https://hydro.eaufrance.fr/ (fiches de station en 200)
- [S4] Météo-France, données climatologiques de base, https://www.data.gouv.fr/datasets/donnees-climatologiques-de-base-quotidiennes et https://www.data.gouv.fr/datasets/donnees-climatologiques-de-base-horaires (fiches lues par l'API de data.gouv.fr, 200) ; cumuls calculés ici
- [S5] SMTBV, dossier de candidature PAPI 3 Têt, octobre 2020, https://rhone-mediterranee.eaufrance.fr/sites/sierm/files/content/2020-10/10-2020_SMTBV_PAPI_3_DOSSIER_CANDIDATURE_TOT.pdf (200, 34,9 Mo)
- [S6] PPR de Rivesaltes, rapport de présentation, https://www.georisques.gouv.fr/donnee-risques/PPR/Fiche-ppr/pprn/66DDTM20030004/document/60ebd5b2-820a-49d6-962c-fdae649e50a3 (200)
- [S7] Météo-France, « Il y a 80 ans, la Catalogne et le Roussillon sous les eaux », https://meteofrance.com/actualites/il-y-a-80-ans-la-catalogne-et-le-roussillon-sous-les-eaux
- [S8] PPR de Céret, rapport de présentation, approuvé le 4 juin 2008, https://www.georisques.gouv.fr/donnee-risques/PPR/Fiche-ppr/pprn/66RTM19990004/document/596e7ee9-cee0-41d5-81f0-e6798db211cf (200)
- [S9] Étude BRL / Oréade Conseil pour Perpignan, https://www.mairie-perpignan.fr/sites/default/files/documents/l039etude-brl-oreade-conseil.pdf (200, texte en partie illisible, date non trouvée)
- [S10] Gaume, Charpentier-Noyer, Payrastre, EGU 2020, résumé lu par https://api.crossref.org/works/10.5194/egusphere-egu2020-19767 (200 ; le site de Copernicus renvoyait vers son accueil)
- [S11] Gaume, Payrastre, Coeur, Kovacs, IAHS 2022, résumé lu par https://api.crossref.org/works/10.5194/iahs2022-384 (200)
- [S12] Université de Barcelone, rapport technique sur l'épisode d'octobre 1940, https://agora.ub.edu/wp-content/uploads/2022/06/19401017InformeTecnic_final.pdf (200)
- [S13] USGS, Techniques and Methods 3-A24, https://pubs.usgs.gov/tm/03/a24/tm3a24.pdf (200)
- [S14] Définition du CSI, https://arxiv.org/html/2408.00571v1 (200)
- [S15] Validation d'un modèle sur la crue belge de 2021, https://orbi.uliege.be/bitstream/2268/337908/1/1-s2.0-S0022169425019183-main.pdf (200)
- [S16] Dépêche AFP reprise par https://www.tendanceouest.com/actualite-86148-toulouse-afp-inondations-retour-a-la-normale-dans-les-pyrenees-orientales (vue en extrait de recherche)
- Atlas des zones inondables du 66, DIREN, juillet 2008, https://www.occitanie.developpement-durable.gouv.fr/IMG/pdf/ADZI_66_cle2c9e68.pdf (200) : 189 communes et 477 km² en zone inondable, 3 500 m³/s à Céret en 1940
- API CatNat de Géorisques, https://www.georisques.gouv.fr/api/v1/gaspar/catnat (200)
