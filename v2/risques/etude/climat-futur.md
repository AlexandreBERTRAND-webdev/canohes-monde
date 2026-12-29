# Climat futur dans les Pyrénées-Orientales : facteurs à appliquer aux scénarios

Étude du 29/12/2026. Accès testés ce jour. « Non vérifié » : je n'ai pas pu lire la source. « Calcul maison » : calcul fait pour cette note, sans relecture par un climatologue.

Limites de la recherche. Le quota de recherches web était épuisé : j'ai ouvert directement les sources et les catalogues officiels. Trois accès ont manqué : HAL n'a pas répondu, DRIAS a fini par demander un contrôle anti-robot (non contourné), et le BRGM a coupé ses serveurs pour les fêtes par précaution. Les deux rapports complets de Météo-France sur la TRACC (hal-04797481 et hal-04991790) n'ont donc pas été lus, seulement leur synthèse.

## 1. Verdict

**Faisable et crédible pour la chaleur, le danger de feu, la sécheresse des sols et le niveau de la mer, commune par commune. Partiel pour les pluies extrêmes et les crues : la hausse est probable, son ampleur est mal connue. Aucun facteur défendable pour la tramontane.**

- La France a une trajectoire officielle, la TRACC : +2 °C en 2030, +2,7 °C en 2050, +4 °C en 2100 en métropole. Elle est dans le code de l'environnement depuis le 23 janvier 2026.
- Climadiag Commune (Météo-France) donne 17 indicateurs pour chacune des 226 communes du 66, plus la mer et la neige là où elles comptent, aux trois horizons et avec une fourchette. Tout tient dans 2,6 Mo, récupérés en une requête.
- Les données brutes de DRIAS sont aussi dans un entrepôt public, sans compte. J'en ai tiré la pluie maximale annuelle des 17 simulations sur les 64 mailles du 66.

| Phénomène | Confiance dans le sens | Confiance dans l'ampleur | Dans l'outil |
|---|---|---|---|
| Chaleur | très forte | moyenne : les modèles semblent trop bas à Perpignan (4.4) | oui |
| Jours de danger de feu | forte, 17 simulations sur 17 en 2050 et 2100 | moyenne | oui, en nombre de jours |
| Niveau de la mer | très forte | bonne en 2050, moyenne en 2100 | oui |
| Sols secs, étiages | forte | moyenne | oui |
| Pluie extrême en 24 h | moyenne, 14 simulations sur 17 en 2100 | faible | oui, toujours avec fourchette |
| Pluie extrême en 1 h | forte dans les modèles fins | très faible (+16 à +95 %) | test de résistance |
| Débit de crue | faible | très faible | fourchette seule |
| Tramontane | aucun signal | sans objet | facteur 1 |

## 2. Données

`[MFP]` = `https://meteofrance-projclim.s3.sbg.io.cloud.ovh.net`

| Nom | Producteur | URL d'accès | Format | Résolution | Couverture du 66, date | Licence | Test fait |
|---|---|---|---|---|---|---|---|
| Climadiag Commune, version du 30/11/2026 | Météo-France (mer : BRGM) | `https://climadiag-commune.meteofrance.com/entities.jsonl` et son index `entities-index.parquet` | JSON, une ligne par commune | commune, rattachée à une maille de 8 km | 226 sur 226 ; mer pour 15 communes littorales | aucune licence trouvée sur le site | 206, octets 301767463 à 364, 2,6 Mo, tout lu |
| Les mêmes, republiés pour 8 indicateurs | Ecolab (ministère) | [jours très chauds](https://www.data.gouv.fr/datasets/nombre-annuel-de-jours-tres-chauds), [sols secs](https://www.data.gouv.fr/datasets/nombre-de-jours-avec-sol-sec), [fortes pluies](https://www.data.gouv.fr/datasets/nombre-de-jours-avec-fortes-precipitations)… | CSV, 6 à 27 Mo | commune | oui, 17/11/2026 | Licence Ouverte | 200 ; valeurs arrondies au jour ; **ni feu ni mer** |
| TRACC-2023, indicateurs | Météo-France, DRIAS | `[MFP]/TRACC-2023/NETCDF_wk_072026/…tar` ; liste : `[MFP]/?list-type=2&prefix=TRACC-2023/` | NetCDF dans des archives de 0,1 à 2,4 Go | 8 km, 17 simulations | 64 mailles | DRIAS est en Licence Ouverte sur [data.gouv](https://www.data.gouv.fr/datasets/drias-projections-climatiques-pour-ladaptation-de-nos-societes) ; rien d'écrit dans l'entrepôt | 206, fichiers lus un par un dans l'archive |
| Indice feu météo quotidien jusqu'en 2100 | Météo-France | `[MFP]/FeuMeteo-2022/…` | NetCDF | 8 km, jour | oui | idem | liste lue, contenu non lu |
| Pluie horaire future CNRM-AROME | Météo-France, « Socle » 2025 | `[MFP]/SocleM-Climat-2025/CPRCM/…/ssp370/1hr/prAdjust/…` | NetCDF, 7,3 Go par an | environ 2,5 km, 1 h | grille France, 66 non extrait | non trouvée | 206, en-tête lu. 52 années futures présentes sur les 85 annoncées ; 2045 répond 404 |
| Débits futurs Explore2 au format TRACC | Observatoires régionaux (RARE), INRAE | [fiche](https://www.data.gouv.fr/datasets/indicateurs-de-debits-futurs-explore2-tracc-agreges-par-territoire) | CSV, 0,4 Mo par département, 154 Mo par commune | commune, bassin ou point | 226 communes, dont 49 par un bassin voisin | Licence Ouverte 2.0 | 200, lu |
| Hausse de la mer, TRACC | BRGM | [fiche](https://www.data.gouv.fr/datasets/tracc-3deg-scenario-de-reference-pour-lelevation-du-niveau-de-la-mer-pour-la-france) | GeoTIFF, quantiles 17, 50 et 83 %, en 2050, 2100, 2120 | régionale | oui | Licence Ouverte 2.0 | **indisponible**. *Retesté le 29/12/2026 : la ressource pointe maintenant vers `https://data.geoscience.fr/entrepot/back/api/v1/metadata/datasets/4f3fdacf-…/files/TRACC-3deg.zip`, qui répond **200 mais en `text/html` (319 Ko)** — c'est encore une page, pas l'archive. Fichier toujours non obtenu* |
| Niveau moyen annuel mesuré | PSMSL | `https://psmsl.org/data/obtaining/rlr.annual.data/1469.rlrdata` (Port-Vendres), `61` (Marseille) | texte | point | 1984-2024 et 1850-2024 | non vérifiée | 200, lus |
| Mesures quotidiennes | Météo-France | voir `meteo-vent-pluie.md` | CSV | station | 1950-2026 | Licence Ouverte 2.0 | 200, lues |

À savoir avant de coder :

1. Les listes de fichiers de Météo-France pointent vers `object.files.data.gouv.fr`, un nom qui n'existe plus. Remplacer `https://object.files.data.gouv.fr/meteofrance-drias/` par `[MFP]/`.
2. Ni Climadiag ni l'entrepôt n'autorisent la lecture depuis une autre page web (pas d'en-tête CORS). Il faut préparer un petit fichier à l'avance et l'héberger avec l'outil.
3. Dans les fichiers TRACC-2023, les champs `lat` et `lon` sont vides ou nuls. La position se calcule depuis `x` et `y` en Lambert II étendu (EPSG 27572).
4. La pluie horaire AROME ne se découpe pas : chaque heure est un bloc pour toute la France. Extraire le 66 oblige à relire environ 380 Go pour les années futures. À demander à Météo-France plutôt qu'à faire ici.
5. L'arrêté du 23 janvier 2026 annonce un « portail national des impacts » (`impacts-climat.meteofrance.gouv.fr`). Il refuse les requêtes automatiques : contenu non vérifié.

## 3. Méthode et valeurs

### 3.1 La trajectoire officielle

L'[arrêté du 23 janvier 2026](https://aida.ineris.fr/reglementation/arrete-230126-fixant-trajectoire-rechauffement-reference-ladaptation-changement) fixe les niveaux, le [décret 2026-23](https://aida.ineris.fr/reglementation/decret-ndeg-2026-23-230126-relatif-a-trajectoire-rechauffement-reference-ladaptation) crée le cadre (articles R. 229-1 à R. 229-3 du code de l'environnement).

| Horizon | Monde, depuis l'ère préindustrielle | France métropolitaine | France, par rapport à 1976-2005 ([DRIAS](https://www.drias-climat.fr/accompagnement/sections/475)) |
|---|---|---|---|
| 2030 | +1,5 °C | +2 °C | +1,4 °C |
| 2050 | +2 °C | +2,7 °C | +2,1 °C |
| 2100 | +3 °C | +4 °C | +3,4 °C |

*Contrôle du 29/12/2026 : les deux premières colonnes sont vérifiées mot pour mot dans l'arrêté (AIDA, 200) et le décret crée bien les articles R. 229-1 à R. 229-3. La troisième colonne, elle, **n'a pas pu être revérifiée** : la page DRIAS citée est entièrement construite en JavaScript (48 mots extraits, aucun tableau). **Non vérifié.***

- La trajectoire correspond aux politiques actuelles et aux engagements des États. C'est un scénario tendanciel, avec des futurs plus chauds possibles.
- Elle n'est pas opposable d'office : elle « n'emportera pas de nouvelles obligations tant que les règlementations sectorielles ne seront pas mises à jour » ([consultation](https://www.consultations-publiques.developpement-durable.gouv.fr/projet-de-decret-et-d-arrete-relatifs-a-la-a3242.html)). La révision des plans de prévention inondation et submersion était annoncée pour 2026, la carte nationale du danger de feu pour 2027 ([dossier de presse](https://www.ecologie.gouv.fr/sites/default/files/documents/27012026_DP_TRACC.pdf)). Leur état à ce jour n'est pas vérifié.
- Les indicateurs sont des moyennes sur 20 ans autour de l'année où chaque simulation atteint le niveau. Ils ne décrivent pas l'année 2050 elle-même.

### 3.2 Réglages proposés pour l'outil

Référence 1976-2005, sauf la mer (1995-2014). Entre crochets : valeur basse et valeur haute.

| Paramètre | 2030 | 2050 | 2100 | Origine |
|---|---|---|---|---|
| Pluie extrême en 24 h | × 1,05 [0,95 à 1,35] | × 1,10 [0,95 à 1,35] | × 1,20 [0,95 à 1,35] | 3.3, choix de l'étude |
| Pluie extrême en 1 h | non chiffrée | non chiffrée | × 1,15 à × 1,95, sans valeur centrale | 3.3, Caillaud 2024 |
| Jours de danger de feu (IFM ≥ 40), **total départemental** | × 1,30 [0,94 à 1,74] | × 1,50 [1,11 à 2,02] | × 2,08 [1,56 à 2,84] | 3.4, calcul maison, **corrigé au contrôle du 29/12/2026** |
| Niveau moyen de la mer | +13 cm [8 à 19] | +24 cm [15 à 33] | +62 cm [49 à 81] | 3.5, Climadiag et BRGM |
| Température moyenne d'été | +1,6 °C [1,1 à 1,9] | +2,3 °C [2,0 à 2,7] | +4,0 °C [3,7 à 4,6] | Climadiag, commune médiane |
| Débit d'étiage d'été | -11 % [-39 à +10] | -23 % [-55 à +5] | -39 % [-78 à -12] | 3.6, Explore2 |
| Vent | × 1 | × 1 | × 1 | 3.7 |

*Corrigé au contrôle du 29/12/2026, ligne « jours de danger de feu ». La note annonçait × 1,3 / × 1,5 / × 2,3 avec les fourchettes [1,0-1,6], [1,1-1,9] et [1,6-3,1], sans dire comment la « moyenne du 66 » était faite — et aucune des trois façons de la faire ne les redonne, à partir du même fichier Climadiag (226 communes) :*

| *Façon de moyenner* | *2030* | *2050* | *2100* |
|---|---|---|---|
| *Rapport des sommes départementales (retenu ci-dessus)* | *1,30* | *1,50* | ***2,08***|
| *Médiane des rapports commune par commune* | *1,54* | *2,18* | *3,84* |
| *Moyenne des rapports commune par commune* | *1,65* | *2,76* | *6,20* |

*Les deux premières valeurs de la note correspondent au rapport des sommes ; la troisième (2,3) ne correspond à aucune des trois, et les bornes annoncées non plus. La ligne a donc été remplacée par le rapport des sommes, méthode nommée, avec ses propres bornes (sommes des valeurs basses et hautes). Les moyennes par commune sont tirées vers le haut par les communes d'altitude qui partent de presque zéro (Font-Romeu : 0,35 jour en référence, 6 en 2100), ce qui confirme la consigne de la section 3.4 : **afficher des jours, pas un multiplicateur**.*

L'outil doit prendre les valeurs de chaque commune quand elles existent (feu, chaleur, sols) et n'utiliser la moyenne du 66 que pour un affichage départemental.

### 3.3 Pluies extrêmes

**Ce que disent les sources**

- Règle mondiale : environ +7 % d'intensité par degré de réchauffement planétaire. L'État en déduit que s'adapter à +3 °C mondial supposerait des réseaux pluviaux capables d'évacuer « environ 20 % de pluie en plus » ([document de référence TRACC, p. 18](https://www.ecologie.gouv.fr/sites/default/files/documents/document-reference-TRACC.pdf)).
- Moyenne française en 2100 : +15 % sur la pluie maximale quotidienne de l'année ([synthèse Météo-France](https://meteofrance.com/sites/default/files/files/editorial/synth%C3%A8se-TRACC_web.pdf)).
- Avertissement du même document de référence (p. 12 et 13) : ces projections « ne sont pas représentatives des épisodes méditerranéens pouvant dépasser souvent 150 mm de précipitations en un jour ». C'est notre cas.
- Observé : hausse « jusqu'à +20 % en Méditerranée » (même document, p. 4). L'étude d'origine (Ribes et al. 2019) n'a pas pu être lue.
- Modèles fins (2 à 3 km, 13 simulations, fin de siècle à fortes émissions, Méditerranée française) : intensité maximale des systèmes orageux d'automne en hausse de 3 à 20 %. Pour l'intensité horaire qui revient tous les 20 ans, 12 simulations vont de +16 à +95 % et une treizième, jugée peu fiable, baisse. Aucun accord sur le nombre d'épisodes, de -12 à +125 % ([Caillaud et al. 2024](https://publikationen.bibliothek.kit.edu/1000169985/152718589)).

**Calcul maison pour le 66.** Pluie maximale quotidienne de chaque année, 64 mailles, 17 simulations. Pour les pluies rares, chaque maille est ramenée à sa moyenne de référence, puis une loi GEV est ajustée par les L-moments. Médiane et quantiles 5 et 95 % des simulations :

| | 2030 | 2050 | 2100 |
|---|---|---|---|
| Pluie maximale annuelle, moyenne | +10 % [-8 ; +34] | +12 % [-5 ; +28] | +17 % [-5 ; +34] |
| Simulations en hausse | 15 sur 17 | 14 sur 17 | 14 sur 17 |
| Pluie de retour 20 ans | +11 % [-13 ; +56] | +19 % [-17 ; +47] | +23 % [-7 ; +38] |
| Retour futur de la pluie décennale | 6 ans [3 ; 17] | 6 ans [4 ; 19] | 6 ans [4 ; 11] |
| Retour futur de la pluie de 50 ans | 23 ans [9 ; plus de 300] | 21 ans [10 ; plus de 900] | 21 ans [11 ; 103] |

Le hasard compte autant que le climat. En tirant 20 années au sort dans la période de référence d'une même simulation, on obtient déjà des écarts de -13 à +14 % sur la moyenne et de -19 à +17 % sur la pluie de 20 ans. Voilà pourquoi la fourchette haute de 2030 dépasse celle de 2100, et pourquoi le tableau 3.2 garde les mêmes bornes aux trois horizons.

**Valeur centrale retenue.** La règle des 7 % depuis 1976-2005 donne × 1,06, × 1,10 et × 1,18, en supposant qu'il faisait 0,6 °C de plus qu'avant l'ère industrielle à cette période (valeur France, étendue au monde par hypothèse). Les 17 simulations donnent × 1,10, × 1,12 et × 1,17. D'où × 1,05, × 1,10 et × 1,20 après arrondi.

**Éviter de compter deux fois le réchauffement.** Une pluie de projet tirée de mesures récentes contient déjà une partie de la hausse. Formule proposée :

`P(horizon) = P(référence) × 1,07 ^ (ΔT monde à l'horizon − ΔT monde au milieu de la période de mesure)`

Appliquer le facteur à la hauteur de pluie, puis laisser le moteur calculer le ruissellement. Ne jamais multiplier aussi le débit.

### 3.4 Feu

L'indicateur officiel compte les jours où l'indice forêt météo (IFM) dépasse 40, le seuil de « risque significatif » de Climadiag. Valeurs par commune, en jours par an :

| Commune | 1976-2005 | 2030 | 2050 | 2100 |
|---|---|---|---|---|
| Perpignan | 39 | 48 [40 à 54] | 53 [44 à 59] | 66 [56 à 76] |
| Canohès | 38 | 47 [39 à 54] | 52 [44 à 59] | 68 [55 à 75] |
| Port-Vendres | 38 | 44 [35 à 52] | 47 [38 à 58] | 57 [42 à 68] |
| Opoul-Périllos | 28 | 39 [29 à 43] | 42 [32 à 48] | 51 [46 à 62] |
| Céret | 13 | 17 [11 à 25] | 21 [14 à 31] | 31 [23 à 44] |
| Prades | 4 | 7 [2 à 13] | 8 [3 à 17] | 15 [8 à 27] |
| Font-Romeu | 0,4 | 0,7 [0,3 à 5] | 2 [1 à 7] | 6 [1 à 16] |

*Recontrôlé le 29/12/2026, commune par commune, dans le fichier Climadiag : les sept lignes sont exactes (Perpignan, Canohès, Port-Vendres, Opoul, Céret, Prades, Font-Romeu). La référence de Font-Romeu vaut 0,35 jour dans le fichier, arrondie ici à 0,4.*

- Communes à 50 jours ou plus : aucune en référence, 18 en 2030, 43 en 2050, 65 en 2100, où vivent alors 398 000 des 493 000 habitants (population de Climadiag).
- Afficher des jours, pas un multiplicateur : passer de 0,4 à 6 jours fait « × 15 » et n'aide personne.
- Pour les régions méditerranéennes en général, Météo-France annonce un doublement en 2100 et jusqu'à 80 jours par an. L'ordre de grandeur est le même.
- Surfaces brûlées, à citer sans les appliquer à une commune. Été, Europe méditerranéenne : +40 à +100 % environ entre 1,5 et 3 °C de réchauffement mondial ([Turco et al. 2018](https://doi.org/10.1038/s41467-018-06358-z), résumé lu). Sud-est de la France : activité des feux en hausse « jusqu'à +180 % » pour +4 °C **mondial**, donc au-delà de la TRACC ([Pimont et al. 2023](https://doi.org/10.1071/WF22103), résumé lu).

**Dans le simulateur.** Le climat change d'abord le nombre de jours où le scénario « jour à risque » peut se produire. Pour l'intensité, on peut tester une journée plus chaude à quantité de vapeur d'eau égale :

`HR future = HR × es(T) / es(T + ΔT)`, avec `es(T) = 6,112 × exp(17,62 T / (243,12 + T))`

Une journée à 35 °C et 20 % d'humidité devient 37,3 °C et 17,6 % en 2050, 39 °C et 16,1 % en 2100. L'hypothèse de vapeur constante est un test de sensibilité et ne vient pas d'une projection. Le vent et la végétation restent inchangés, alors que la végétation aura changé en 2100.

### 3.5 Niveau de la mer

Climadiag donne la même valeur aux 15 communes littorales, rattachées au port de Port-Vendres : 13 cm [8 à 19], 24 cm [15 à 33] et 62 cm [49 à 81] au-dessus de 1995-2014. Le BRGM publie ses quantiles 17, 50 et 83 % : je lis donc ces crochets comme deux chances sur trois, alors que Climadiag parle de 90 % « pour la plupart des indicateurs ».

- Le BRGM estime à environ 50 % la probabilité de dépasser en 2100 les 60 cm utilisés par les plans de prévention. Il note que retenir le quantile 83 %, soit 80 à 90 cm sur la plupart des côtes, rendrait la marge voulue en 2011, et que la décision revient au ministère ([Le Cozannet et al. 2025](https://doi.org/10.5802/crgeos.290)). À Port-Vendres, ce quantile vaut 81 cm.
- Après 2100 la mer continue de monter : 80 cm [61 à 104] en moyenne mondiale en 2120. *Contrôle du 29/12/2026 : ces trois nombres sont dans un tableau de l'article de Le Cozannet et al. que je n'ai pas pu relire (tableau non extrait du HTML). **Non vérifié.***
- Les mouvements locaux du sol (tassement des plaines, delta) ne sont pas compris.

Niveau de tempête : le niveau centennal hors climat est estimé à 1,80 m NGF dans `submersion-trait-de-cote.md` (déduction, à confirmer par la DDTM). On obtient 1,93 m en 2030, 2,04 m en 2050 et 2,42 m [2,29 à 2,61] en 2100. L'État utilise 2,40 m.

**Fréquence, calcul maison.** Avec les niveaux de l'État à 10 ans (1,30 m) et 100 ans (1,80 m), une loi de Gumbel donne une échelle de 0,21 m. La fréquence d'un niveau est multipliée par `exp(hausse / 0,21)`. Le niveau centennal d'hier reviendrait tous les 55 ans avec +13 cm, 33 ans avec +24 cm, 6 ans avec +62 cm. C'est un ordre de grandeur : les deux niveaux de départ sont arrondis et n'ont pas été construits de la même façon.

### 3.6 Sécheresse, étiages et crues

| Commune médiane du 66 | 1976-2005 | 2030 | 2050 | 2100 |
|---|---|---|---|---|
| Jours de sol sec au printemps | 7 | 12 [3 à 28] | 13 [4 à 27] | 18 [9 à 45] |
| Jours de sol sec en été | 64 | 71 [56 à 83] | 73 [60 à 84] | 78 [62 à 89] |
| Pluie d'été, mm | 121 | 124 [97 à 148] | 119 [77 à 166] | 95 [60 à 161] |
| Pluie d'automne, mm | 226 | 237 [168 à 284] | 241 [167 à 313] | 232 [172 à 279] |

L'été est déjà presque saturé en plaine : 83 jours secs sur 92 à Perpignan en référence. Le changement se voit au printemps.

Débits du département (Explore2, écart à 1976-2005, médiane et quantiles 5 et 95 %) :

| | 2030 | 2050 | 2100 |
|---|---|---|---|
| Étiage d'été (VCN10) | -11 % [-39 ; +10] | -23 % [-55 ; +5] | -39 % [-78 ; -12] |
| Durée des étiages | +6 jours [-6 ; +28] | +13 [-4 ; +45] | +33 [+5 ; +65] |
| Débit moyen annuel | +6 % [-30 ; +33] | -2 % [-31 ; +27] | -10 % [-33 ; +12] |
| Crue annuelle (débit maximal journalier) | +14 % [-31 ; +98] | +31 % [-24 ; +59] | +21 % [-16 ; +63] |

Les auteurs écrivent qu'il faut « absolument éviter de présenter la médiane seule » et que la valeur d'un département est un indicateur de sensibilisation ([fiche du jeu de données](https://static.data.gouv.fr/resources/indicateurs-de-debits-futurs-explore2-tracc-agreges-par-territoire-attention-test/20260218-114325/fiche-statistiques-multimodeles-agregation-spatiale-oui.pdf)). Pour la crue, l'outil affiche la fourchette et garde le facteur de pluie dans le calcul. Il s'agit de la crue moyenne de chaque année : rien n'est dit de la crue centennale. L'effet des barrages et des prélèvements dans ces modèles n'a pas été vérifié.

### 3.7 Vent

Calcul maison : la plus forte moyenne journalière de vent de l'année varie de +2 % [-2 ; +5] en 2030 et de 0 % [-3 ; +2] en 2100. Une maille de 8 km et une moyenne sur la journée ne représentent pas les rafales. On garde donc les scénarios de vent actuels, sans écrire que la tramontane ne changera pas.

## 4. Cas de validation

1. **Climadiag contre les données brutes.** J'ai recalculé les jours d'IFM ≥ 40 depuis TRACC-2023. À Perpignan, 39, 47, 51 et 68 jours contre 39, 48, 53 et 66 dans Climadiag. Sur les 226 communes, comparées à la maille la plus ressemblante, l'écart maximal est de 1,3 jour en médiane et de 5,7 jours au pire. Les deux produits concordent, à quelques jours près.
2. **Pluie : modèles contre stations, 1976-2005.** Sur 31 stations du 66 ayant au moins 25 années complètes, la pluie maximale annuelle moyenne mesurée tombe dans la plage des 17 simulations pour 25 d'entre elles. Rapport médian modèle sur mesure : 0,95. Les modèles sont trop bas là où il pleut le plus : 94 mm contre 116 à Saint-Laurent-de-Cerdans, 77 contre 102 à Baillestavy. *Recontrôlé le 29/12/2026 : les 31 stations à 25 années complètes et le 102 mm de Baillestavy sont retrouvés ; Saint-Laurent-de-Cerdans ne ressort pas du même filtre, son 116 mm est **non vérifié**.* On applique donc un **rapport** à une pluie mesurée, jamais la valeur brute du modèle.
3. **Pluie : tendance mesurée à Perpignan.** Maximum annuel moyen de 81 mm en 1976-2005, 91 mm en 1991-2020, 82 mm en 2017-2026. Une seule station ne montre aucune hausse nette, ce qui est attendu vu le bruit chiffré en 3.3.
4. **Chaleur : les modèles semblent en retard.** À Perpignan, 11,8 jours par an à 35 °C ou plus en 2017-2026. Climadiag annonce 4 jours [2 à 7] pour 2030 et 7 [4 à 10] pour 2050. Sa référence est déjà basse (1,1 jour contre 2,1 mesurés). La température moyenne a gagné 1,6 °C entre 1976-2005 et 2017-2026, contre +1,4 °C attendu en France vers 2030. Dix ans ne suffisent pas à conclure et la série n'a pas été homogénéisée, mais l'outil doit afficher la mesure à côté de la projection.
5. **Mer.** Hausse mesurée de 3,5 ± 0,6 mm par an à Marseille et 3,0 ± 0,7 à Port-Vendres sur 1993-2024 (années incomplètes, écart-type). Les 62 cm de la TRACC tombent entre les scénarios intermédiaire (55 cm) et très fort (74 cm) du GIEC au même port, lus dans `submersion-trait-de-cote.md`.
6. **Test à faire avant toute présentation.** Rejouer un événement connu avec le facteur, par exemple novembre 1999 à × 1,20, et comparer l'emprise à la carte de l'État pour l'événement extrême. Si l'emprise change moins que l'incertitude du relief, le dire.

## 5. Limites et ce qu'il ne faut pas affirmer

- **« En 2050 il pleuvra 10 % de plus. »** Le cumul annuel n'a pas de tendance claire. Dire : « les pluies les plus fortes devraient s'intensifier, de l'ordre de 10 %, avec une marge qui va de la stabilité à +35 % ».
- **« La crue centennale augmentera de 20 %. »** Aucune donnée lue ne le montre pour la Têt, l'Agly ou le Tech.
- **« Les épisodes méditerranéens seront plus nombreux. »** Les modèles fins ne s'accordent pas sur ce point.
- **« +4 °C » sans précision.** En France, c'est +3 °C dans le monde. Les études sur les feux emploient souvent le réchauffement mondial : une confusion fausse le facteur.
- **Un jour à IFM élevé n'est pas un feu.** Il faut un départ, et environ 95 % des départs sont d'origine humaine en France ([Zhu et al. 2026](https://doi.org/10.5194/nhess-26-2637-2026), qui cite Ganteaume et Guerra 2018).
- **Une valeur par commune n'est pas une mesure dans la commune.** Elle vient d'une maille de 8 km choisie pour son altitude proche de celle du chef-lieu ([méthode](https://meteofrance-projclim.s3.sbg.io.cloud.ovh.net/CLIMADIAG_COMMUNE/description_algorithme_choix_pointDeGrille_commune_Hexagone_20260316-2.pdf)). Argelès et Collioure ont les mêmes chiffres. Une commune de montagne étendue est mal résumée par un seul point.
- **La fourchette ne contient pas tous les futurs.** Elle résume 17 simulations d'une ancienne génération (CMIP5), toutes calculées avec le scénario RCP8.5 et découpées par niveau de réchauffement.
- **Ne pas additionner les extrêmes.** Prendre la valeur haute de la pluie, de la mer et de la sécheresse en même temps ne correspond à aucune simulation.
- Une [note de DRIAS](https://www.drias-climat.fr/accompagnement/sections/475) signale une erreur de format sur certains centiles des fichiers du 14/10/2025. J'ai utilisé ceux de juillet 2026, et les 17 simulations une par une pour la pluie, le feu et le vent. *Contrôle du 29/12/2026 : cette note d'avertissement n'a pas pu être relue (page DRIAS en JavaScript, rien d'extractible). **Son existence et son contenu restent non vérifiés** — ce qui ne change rien au choix des fichiers de juillet 2026.*
- Non traités : grêle, orages secs, rafales, neige, recharge des nappes. Aucune projection vérifiée pour ces points dans le 66.

## 6. Cas d'usage

1. **Curseur « 2030, 2050, 2100 » sur chaque scénario.** Il modifie la pluie, le niveau de la mer ou le nombre de jours de feu selon 3.2, affiche la fourchette et la source, et propose « bas, central, haut ».
2. **Fiche climat de la commune pour le PCS, le PLU ou un dossier de subvention.** Dix chiffres officiels de Climadiag, avec la mesure de la station la plus proche en regard. C'est l'usage le plus sûr et le plus rapide à livrer.
3. **Calendrier du risque feu.** Montrer aux élus et au SDIS combien de jours par an le scénario « jour à risque » pourrait se produire, par commune et par horizon, pour dimensionner la surveillance et l'information.
4. **Test de résistance d'un quartier littoral ou d'un ouvrage pluvial.** Rejouer la tempête centennale avec +62 puis +81 cm, ou la pluie de projet à × 1,20 puis × 1,35, et regarder à partir de quel seuil les rues sont coupées.

Ordre de travail conseillé : fichier de 226 communes tiré de Climadiag (écrire à Météo-France pour la licence du feu et de la mer, ou prendre DRIAS et le BRGM) ; curseur mer ; jours de feu ; curseur pluie avec fourchette ; crues en dernier.

## 7. Sources

Textes officiels
- Décret 2026-23 du 23/01/2026 : https://aida.ineris.fr/reglementation/decret-ndeg-2026-23-230126-relatif-a-trajectoire-rechauffement-reference-ladaptation
- Arrêté du 23/01/2026 : https://aida.ineris.fr/reglementation/arrete-230126-fixant-trajectoire-rechauffement-reference-ladaptation-changement
- Page TRACC du ministère : https://www.ecologie.gouv.fr/politiques-publiques/trajectoire-rechauffement-reference-ladaptation-changement-climatique-tracc
- Document de référence TRACC, 2023 : https://www.ecologie.gouv.fr/sites/default/files/documents/document-reference-TRACC.pdf
- Dossier de presse, janvier 2026 : https://www.ecologie.gouv.fr/sites/default/files/documents/27012026_DP_TRACC.pdf
- Consultation publique : https://www.consultations-publiques.developpement-durable.gouv.fr/projet-de-decret-et-d-arrete-relatifs-a-la-a3242.html
- Legifrance : 403, textes lus sur AIDA (Ineris)

Météo-France
- Climadiag Commune : https://climadiag-commune.meteofrance.com/
- Synthèse « À quel climat s'adapter en France selon la TRACC ? » : https://meteofrance.com/sites/default/files/files/editorial/synth%C3%A8se-TRACC_web.pdf
- DRIAS, indicateurs TRACC et niveaux de réchauffement : https://www.drias-climat.fr/accompagnement/sections/475
- Entrepôt des projections : https://meteofrance-projclim.s3.sbg.io.cloud.ovh.net/?list-type=2&delimiter=/
- Rapports complets, non lus : https://hal.science/hal-04797481 et https://hal.science/hal-04991790

Mer
- Le Cozannet, Thiéblemont, Rohmer, Capderrey, 2025 : https://comptes-rendus.academie-sciences.fr/geoscience/articles/10.5802/crgeos.290/
- BRGM, données TRACC 3 °C : https://www.data.gouv.fr/datasets/tracc-3deg-scenario-de-reference-pour-lelevation-du-niveau-de-la-mer-pour-la-france
- PSMSL : https://psmsl.org/data/obtaining/

Pluie
- Caillaud et al., 2024, Geophysical Research Letters : https://doi.org/10.1029/2023GL105143 (copie ouverte : https://publikationen.bibliothek.kit.edu/1000169985/152718589)
- Ribes et al., 2019, non lu : https://doi.org/10.1007/s00382-018-4179-2

Feu
- Pimont et al., 2023, résumé : https://doi.org/10.1071/WF22103
- Turco et al., 2018, résumé : https://doi.org/10.1038/s41467-018-06358-z
- Zhu et al., 2026 : https://nhess.copernicus.org/articles/26/2637/2026/nhess-26-2637-2026.pdf

Eau
- Débits Explore2 au format TRACC : https://www.data.gouv.fr/datasets/indicateurs-de-debits-futurs-explore2-tracc-agreges-par-territoire
- Documentation du RARE : https://static.data.gouv.fr/resources/indicateurs-de-debits-futurs-explore2-tracc-agreges-par-territoire-attention-test/20260218-114251/20250218-rare-documentation-explore2.pdf

Notes liées : `meteo-vent-pluie.md`, `submersion-trait-de-cote.md`, `canicule-secheresse-eau.md`, `hydrologie-debits.md`, `incendie-modele.md`.
