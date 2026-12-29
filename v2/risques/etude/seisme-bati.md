# Séisme, volet bâti : vulnérabilité, dommages et victimes dans les Pyrénées-Orientales

Étude du 29/12/2026. Les accès marqués d'un code HTTP ont été interrogés ce jour-là depuis le serveur, sans compte. « Notre calcul » : chiffre produit ici à partir des données citées, à refaire avant toute publication. « Non vérifié » : source pas ouverte. L'aléa (intensités, sols, séismes historiques) relève de la note `seisme-alea`.

## 1. Verdict de faisabilité

**Statistiques de dommages par commune ou par quartier, pour un séisme supposé : faisable et crédible, avec des fourchettes larges.** La méthode est publiée, le BRGM l'emploie, et elle a déjà servi dans le 66 : le projet ISARD (2003-2006) a produit un scénario simplifié pour toutes les communes du département et un scénario plus fin en Cerdagne. Les données de bâti nécessaires sont ouvertes et couvrent les 226 communes.

**Bâtiment par bâtiment : non crédible.** Aucune source ouverte ne dit comment un mur est lié à son plancher. L'intensité macrosismique elle-même n'est pas définie pour un bâtiment ou une rue (EMS-98, § sur le choix du lieu).

**Date d'un séisme : impossible.** La DREAL l'écrit dans sa plaquette Pyrénées : « Il est aujourd'hui impossible de prévoir la date, le lieu et l'intensité d'un séisme à venir ».

**Nombre de morts : à ne pas afficher.** Le meilleur modèle européen ouvert (ESRM20), testé sur des séismes passés, tombe à un facteur 2 près dans 8 à 10 cas sur 35. Pour les bilans de 30 morts ou moins, les plus proches d'un séisme modéré, il réussit 4 fois sur 22 et surestime presque toujours (§ 4.3). À la place : le nombre d'habitants dont le logement serait inutilisable, en fourchette.

Trois points à trancher avant de coder :

1. La formule de dommage existe sous trois formes publiées. Pour une maison ancienne en pierre à l'intensité VII, elles donnent 4 %, 8 % ou 9 % de logements inhabitables (§ 3.2).
2. Un demi-degré d'intensité double à peu près le résultat. L'incertitude sur la secousse pèse donc autant que tout le travail sur le bâti.
3. Les bases ouvertes se contredisent sur l'âge du bâti. La BDNB compte 38 876 groupes de bâtiments résidentiels d'avant 1919 dans le 66, l'INSEE 29 651 logements (§ 2.2).

## 2. Données

### 2.1 Tableau

| Nom | Producteur | Accès exact | Format | Résolution | Couverture 66, date | Licence | Test du 29/12/2026 |
|---|---|---|---|---|---|---|---|
| **Logements par époque de construction, commune** | INSEE, recensement | *Corrigé au contrôle du 29/12/2026.* Pour **tous** les logements (principaux, secondaires, vacants) : `https://api.insee.fr/melodi/data/DS_RP_TD_LOGEMENT_CARACT_PRINC?GEO=DEP-66&TIME_PERIOD=2023` (dimensions `BUILD_END` et `DW_CAT`). Le jeu `DS_RP_LOGEMENT_PRINC?GEO=COM-66038&TIME_PERIOD=2023` cité auparavant existe et répond 200, mais il ne contient que les **résidences principales** (240 478 dans le 66, dont 16 825 d'avant 1919) : il ne produit pas les chiffres de la section 2.2 | JSON ; CSV de 98 Mo | commune pour `..._PRINC`, département pour `..._TD_...` (692 observations) | 226 communes, RP 2023 ; 6 tranches, d'avant 1919 à 2006-2020 | Licence Ouverte 2.0 | 200 sur les deux jeux ; les 226 communes lues |
| **Idem, par IRIS** | INSEE | `https://api.insee.fr/melodi/file/DS_RP_LOGEMENT_PRINC_IRIS/DS_RP_LOGEMENT_PRINC_IRIS_2023_CSV_FR` ; page `https://www.insee.fr/fr/statistiques/9061333` | CSV, 44 Mo ; XLSX, 32 Mo | IRIS (quartier), commune entière si petite | paru le 15/10/2026 | Licence Ouverte 2.0 | 200 en en-tête ; fichier non téléchargé (plus de 30 Mo). insee.fr a répondu 500 pendant quelques minutes, puis 200 |
| **BDNB, millésime 2026-02-b** (année, matériau des murs, niveaux, logements) | CSTB | API : `https://api.bdnb.io/v1/bdnb/donnees/batiment_groupe_complet?code_commune_insee=eq.66038` ; fichier du 66 : `https://open-data.s3.fr-par.scw.cloud/bdnb_millesime_2026-02-b/millesime_2026-02-b_dep66/open_data_millesime_2026-02-b_dep66_csv.zip` | JSON ; CSV 334 Mo, GPKG 433 Mo, pgdump 339 Mo | groupe de bâtiments | 295 934 groupes dans le 66, dont 204 810 résidentiels | Licence Ouverte 2.0 | API 200/206, 10 lignes par appel et quota de 10 000 appels sans clé ; ZIP 206 (début lu) |
| **BD TOPO v3, bâtiments** (hauteur, étages, matériaux, date) | IGN | `https://data.geopf.fr/wfs/ows`, couche `BDTOPO_V3:batiment` | WFS, GeoJSON | bâtiment | continu | Licence Ouverte | 200 ; emprise à donner en `EPSG:2154` (en 4326, zéro objet rendu) |
| **ESRM20, modèle d'exposition France résidentiel** (nombre de bâtiments par type et par commune) | EUCENTRE, GEM, EFEHR | `https://gitlab.seismo.ethz.ch/efehr/esrm20_exposure/-/raw/master/_exposure_models/Exposure_Model_France_Res.csv` | CSV | commune | 226 communes, 137 616 bâtiments, 329 844 logements | CC BY 4.0 | 200 ; 4 024 lignes extraites pour le 66 |
| **ESRM20, fragilité et pertes** | EFEHR | `https://gitlab.seismo.ethz.ch/efehr/esrm20_vulnerability` et `.../efehr/esrm20` (dossiers `Vulnerability`, `Risk`) | XLSX, XML, CSV | type de bâtiment ; risque par ancienne région | Europe, 2020 | CC BY 4.0 | 200 ; rapport et `European_Risk_Admin1.csv` lus |
| **Zonage sismique réglementaire** | Géorisques | `https://georisques.gouv.fr/api/v1/zonage_sismique?code_insee=66038` | JSON | commune | 158 communes en zone 3, 68 en zone 4 | Licence Ouverte (fiche data.gouv.fr) | 200 ; 226 communes lues |
| **Reconnaissances CatNat séisme** | Géorisques, base GASPAR | `https://georisques.gouv.fr/api/v1/gaspar/catnat?code_insee=66038` | JSON | commune | 60 communes, toutes pour le 18/02/1996 | Licence Ouverte (non relue) | 200 ; 2 520 lignes lues, 60 « séisme » |
| **Rapports BRGM** (méthode départementale RP-55415-FR, 2008) | BRGM | `https://infoterre.brgm.fr/rapports/RP-55415-FR.pdf` | PDF, 104 Mo | - | méthode nationale | - | InfoTerre affiche « Site momentanément indisponible » (code 200, page d'attente de 39 Ko) ; copie chez archive.org trop lente, **rapport non lu**. *Retesté le 29/12/2026 : même page d'attente, toujours non lu* |

### 2.2 Ce que ces données disent du 66 (notre calcul)

Parc total INSEE 2023, tous logements achevés avant 2021 : 361 911. *Recompté au contrôle du 29/12/2026 : les six tranches ci-dessous et les 361 911 sont retrouvés à l'unité près dans `DS_RP_TD_LOGEMENT_CARACT_PRINC?GEO=DEP-66&TIME_PERIOD=2023` (somme 361 912, arrondis de l'INSEE), et non dans le jeu `DS_RP_LOGEMENT_PRINC` qui était cité en section 2.1 — source rectifiée là-bas.*

| Époque | Logements | Part |
|---|---|---|
| avant 1919 | 29 651 | 8 % |
| 1919-1945 | 25 171 | 7 % |
| 1946-1970 | 70 064 | 19 % |
| 1971-1990 | 124 096 | 34 % |
| 1991-2005 | 60 035 | 17 % |
| 2006-2020 | 52 895 | 15 % |

- Résidences principales d'avant 1946 : 13,7 % dans le département, 6 % à Canohès, 14,5 % à Perpignan, 27,5 % à Saint-Paul-de-Fenouillet, 41,5 % à Prats-de-Mollo. La commune médiane est à 23 %.
- En zone 4, cette part est de 22 % (2 852 sur 13 167), contre 13 % en zone 3. Le bâti ancien est donc plus présent là où l'aléa réglementaire est le plus fort. En nombre, il est surtout en zone 3 (29 446).
- 78 communes ont moins de 100 résidences principales. Un pourcentage de dommages n'y a presque pas de sens : pour 90 maisons et une probabilité de 6 %, on attend 6 maisons touchées, à 2 ou 3 près par le seul hasard.

Désaccords entre bases, à dire dans l'outil :

- **Nombre de bâtiments résidentiels** : 137 616 pour ESRM20, 204 810 groupes pour la BDNB. Les définitions diffèrent (bâtiment ou groupe, garages, résidences secondaires).
- **Âge** : la BDNB et la BD TOPO reprennent l'année des fichiers fonciers (MAJIC). Dans le 66, 14 851 des 38 876 groupes d'avant 1919 portent exactement 1800, 1850 ou 1900 : ce sont des années arrondies. À Canohès, la BDNB compte 238 groupes d'avant 1919, l'INSEE 87 résidences principales.
- **Matériau** : 52 712 groupes résidentiels du 66 (26 %) mentionnent la pierre, seule ou mélangée. 10 832 sont en « indéterminé » et 14 964 comportent la mention « autres ». Le champ dit « pierre » ou « briques », sans distinguer un mur de galets et cayrou d'une pierre taillée. Or l'indice de vulnérabilité passe de 0,873 à 0,616 entre les deux.
- **Complétude** : l'année est renseignée pour 2 753 groupes résidentiels sur 2 754 à Canohès *(recompté le 29/12/2026 : 3 727 groupes au total à Canohès, 2 752 résidentiels et 237 d'avant 1919 avec un filtre d'usage `ilike 'R*sidentiel*'` ; l'écart de 1 à 2 groupes avec les chiffres de cette note vient du filtre d'usage retenu, pas des données)* et 25 322 sur 25 387 à Perpignan. Dans la BD TOPO, étages et matériaux sont renseignés pour 93 % des bâtiments résidentiels du bourg de Canohès et 100 % d'un secteur de 1,5 km de côté au centre de Perpignan.
- **ESRM20** applique à la France entière une répartition par type : en ville, les trois premières tranches d'âge reçoivent exactement le même mélange (15 % de pierre), à la campagne 40 % de pierre. Rien n'y est propre au Roussillon.

**Choix proposé** : âge et type de logement par l'INSEE (commune, puis IRIS) ; nombre de bâtiments, hauteur et matériau par la BDNB ; ESRM20 comme contrôle indépendant.

## 3. Méthode et formules

### 3.1 Principe (RISK-UE niveau 1, dite LM1)

On répartit les bâtiments d'un quartier entre des types, chaque type a un indice de vulnérabilité, l'intensité du scénario et l'indice donnent un degré moyen de dommage, puis une loi statistique répartit les bâtiments entre six degrés, de D0 (rien) à D5 (effondrement).

Indice total : `V = V* + ΔV_région + ΔV_modificateurs`

Indices de la matrice RISK-UE, repris par le BRGM (RP-69806-FR, tableau 1, 2020) :

| Type | Description | V- | V* | V+ |
|---|---|---|---|---|
| M1.1 | murs en moellons | 0,81 | **0,873** | 0,98 |
| M1.2 | pierres appareillées | 0,65 | **0,74** | 0,83 |
| M1.3 | pierres de taille | 0,49 | **0,616** | 0,793 |
| M2 | adobe | 0,687 | **0,84** | 0,98 |
| M3.1 | maçonnerie, plancher bois | 0,65 | **0,74** | 0,83 |
| M3.3 | maçonnerie, poutrelles métalliques | 0,527 | **0,704** | 0,83 |
| M3.4 | maçonnerie, plancher béton | 0,49 | **0,616** | 0,793 |
| M4 | maçonnerie chaînée ou armée | 0,33 | **0,451** | 0,633 |
| RC1 | poteaux-poutres béton | 0,047 | **0,442** | 0,8 |
| RC2 | voiles béton | 0,047 | **0,386** | 0,67 |
| RC3.2 | poteaux-poutres irréguliers remplis de maçonnerie | 0,127 | **0,522** | 0,88 |
| W | bois | 0,207 | **0,447** | 0,64 |

V- et V+ bornent la gamme plausible. Attention aux numéros : dans l'article de 2004, les types suivent l'EMS-98 et les codes ne désignent pas les mêmes bâtiments.

Modificateurs utiles (mêmes tableaux) :
- maçonnerie : bon entretien -0,04, mauvais +0,04 ; 1 ou 2 niveaux -0,02, 3 à 5 niveaux +0,02, 6 et plus +0,06 ; angle d'îlot +0,04, milieu -0,04, tête d'îlot +0,06 ; consolidations de -0,08 à +0,08 ;
- béton : sans règles parasismiques +0,16, règles modernes -0,16.

L'article de 2004 donne des valeurs un peu différentes pour les étages (-0,04 / 0 / +0,04). Il précise que ces scores viennent d'avis d'experts, calés en partie seulement sur des dommages observés.

Dans les Pyrénées, le projet SISPYR (Luchon, Saint-Béat, Val d'Aran) a retenu après visites de terrain : maison traditionnelle en pierre et planchers bois 0,74 ; maçonnerie à planchers composites 0,704 ; à planchers béton 0,616 ; poteaux-poutres irréguliers 0,522 ; voiles béton 0,386. C'est la meilleure référence publiée trouvée pour le bâti de montagne voisin. Pour la plaine du Roussillon (cayrou, galets, terre), **aucun indice publié trouvé** : il faudrait une visite avec un architecte local.

Règles parasismiques, pour découper les périodes : ESRM20 classe la France en « sans règles » avant 1969, « règles anciennes » de 1969 à 1991, « règles intermédiaires » après 1991. Date d'application réelle dans chaque commune du 66 : non vérifiée.

### 3.2 Degré moyen de dommage : trois variantes publiées

`I` : intensité EMS-98 ; `µD` : degré moyen, de 0 à 5.

- (a) `µD = 2,5 · [1 + tanh((I + 6,25·V - 13,1) / 2,3)]` : Giovinazzi et Lagomarsino 2004, équation 7 ; BRGM 2020, équation 1.2.
- (b) même formule avec **3,0** au lieu de 2,3 : recommandée par RISK-UE pour l'habitat et utilisée par ISARD dans les Pyrénées (équation 4.1).
- (c) `µD = [2,5 + 3 · tanh((I + 6,25·V - 12,7) / 3)] · f`, avec `f = exp(V/2 · (I - 7))` si I ≤ 7, sinon 1 ; bornée entre 0 et 5 (version de 2007, reprise dans Parodi et al. 2008, équation 3.1).

Ce diviseur correspond à l'« indice de ductilité » de la version 2006. L'article de Lagomarsino et Giovinazzi 2006 n'a pas pu être ouvert (Springer répond 503) ; la formule est confirmée par les deux sources de la ligne (a).

Répartition binomiale, pour k de 0 à 5 : `p_k = 5! / (k! (5-k)!) · (µD/5)^k · (1 - µD/5)^(5-k)`. Les auteurs utilisent une loi bêta discrète, équivalente à la binomiale pour t = 8. Ils conseillent t = 6, 4 ou 3 quand on ne connaît que le type : la dispersion réelle est plus forte que la binomiale.

Logements inhabitables, règle d'ISARD : `D4 + D5 + 50 % de D3`.

Effet du sol, en degrés d'intensité pour une maison basse en maçonnerie (2004, tableau 10) : sol B +0,30 ; C +0,23 ; D +0,5 ; E +0,56. À ne pas ajouter si la carte d'intensité contient déjà l'effet de site.

### 3.3 Ordres de grandeur (notre calcul, variante a)

Part des logements inhabitables, en %, pour V* puis entre parenthèses pour V- et V+ :

| Type | Intensité VI | VII | VIII |
|---|---|---|---|
| Moellons (M1.1) | 2,9 (1,3 à 9,7) | 15,9 (8,8 à 35) | 47 (33 à 70) |
| Pierre appareillée (M1.2) | 0,5 (0,1 à 1,7) | 4,1 (1,3 à 10,7) | 20 (8,8 à 37) |
| Maçonnerie, plancher béton (M3.4) | 0,1 (0 à 1,1) | 0,8 (0,1 à 7,3) | 6,1 (1,3 à 30) |
| Maçonnerie chaînée (M4) | 0 (0 à 0,1) | 0,1 (0 à 1,1) | 0,8 (0,1 à 7,3) |
| Voiles béton (RC2) | 0 (0 à 0,2) | 0 (0 à 1,7) | 0,3 (0 à 10,7) |

Sensibilités, pour la pierre appareillée :

| Ce qui change | Logements inhabitables |
|---|---|
| Variante a, b, c à l'intensité VII | 4,1 %, 7,5 %, 9,2 % |
| Variante a, b, c à l'intensité VIII | 20 %, 23 %, 32 % |
| Intensité 6,5 / 7 / 7,5 / 8 (variante a) | 1,5 % / 4,1 % / 9,7 % / 20 % |

Recommandation : prendre (a) comme valeur centrale, comme le BRGM en 2020, (b) et (c) comme bornes hautes, et afficher seulement la fourchette arrondie.

### 3.4 Victimes : la formule de Coburn et Spence

`Ks = D5 · M1 · M2 · M3 · (M4 + M5)` (Coburn, Spence et Pomonis, 1992), où M5 s'applique aux survivants piégés, soit `M4 + (1 - M4)·M5`.

- M1 : personnes par bâtiment (2 à 3 en ville européenne d'après les auteurs).
- M2 : part présente à l'heure du séisme ; moyenne de 65 % pour l'habitat urbain, de 45 % en société rurale agricole.
- M3 : part des occupants piégés, maçonnerie jusqu'à 3 niveaux : 5 % à VII, 30 % à VIII, 60 % à IX, 70 % à X ; béton armé : 50 à 70 %.
- M4 : tués à l'effondrement parmi les piégés : 20 % (maçonnerie), 40 % (béton).
- M5 : piégés qui meurent ensuite, maçonnerie : 45 à 95 % selon les secours ; béton : 70 à 90 %.

Notre calcul : pour les occupants présents dans une maison effondrée, la létalité va de 3 à 5 % à VII et de 17 à 29 % à VIII. Elle multiplie un nombre d'effondrements (D5) déjà incertain d'un facteur 19 à VIII pour la pierre appareillée (0,2 % à 3,8 % entre V- et V+).

ESRM20 procède autrement : seulement 1 % des bâtiments « complètement endommagés » s'effondrent de façon mortelle, avec un facteur de 0,5 à 5 selon le type, puis 25 à 95 % d'occupants piégés et 40 à 70 % de décès parmi eux. Les états de dommage ne sont pas les mêmes, donc les paramètres de l'un ne se combinent pas avec ceux de l'autre.

## 4. Cas de validation

### 4.1 Contrôle de la formule : SISPYR, scénario de Vielha 1923

L'article SISPYR annonce, pour les secteurs à l'intensité VII, **10 à 15 % de bâtiments en D3 dans les noyaux anciens de Vielha, Gaussac et Casarilh, et 5 à 10 % dans les autres bourgs**, pour moins de 2 % en D4-D5 sur l'ensemble. *Corrigé au contrôle du 29/12/2026 : la note ne retenait que la fourchette « 5 à 10 % » et omettait celle des centres anciens, qui est justement l'endroit où s'applique le V = 0,74 utilisé ici.* Avec V = 0,74, l'intensité VII et la variante (a), nous trouvons 6,3 % en D3 et 0,9 % en D4-D5 : l'ordre de grandeur publié est reproduit pour les bourgs ordinaires, mais **sous-estimé d'un facteur ~2 pour les noyaux anciens** — ce qui veut dire qu'il faut, là, un V plus élevé que 0,74. C'est un test de calcul entre deux modèles ; il ne prouve pas que le modèle prédit la réalité.

### 4.2 Séismes observés

| Cas | Ce qu'on peut comparer | Résultat |
|---|---|---|
| **Le Teil, 11/2019** (Trevlopoulos et al., 2024, BRGM) | 327 bâtiments inspectés, extrapolés à 2 778 ; intensité d'environ 7,5 | La méthode LM1 (logiciel Armagedom) donne 1,1 % de D4 et 0,0 % de D5. Les observations converties donnent 1,1 ou 5,6 % de D5 selon la règle de conversion. **LM1 sous-estime les dommages graves** sur ce cas ; l'autre méthode testée (OpenQuake) donne 3,7 % et 3,3 %. *Contrôle du 29/12/2026 : les quatre nombres sont bien dans l'article, mais la correspondance avec D4 et D5 est **ambiguë dans la source**, qui les introduit comme « heavy and very heavy damage » puis rattache le 3,3 % au degré de dommage 5. Lecture de la note défendable, à ne pas durcir* |
| **Irpinia, 1980** (Parodi et al., 2008) | courbes par classe A, B, C contre dommages relevés | même allure, écarts visibles ; la méthode a été construite avec des données italiennes de ce type |
| **Saint-Paul-de-Fenouillet, 18/02/1996** (magnitude locale 5,6 selon le Rénass, 4,7 selon l'USGS ; intensité VI selon le DDRM ; voir `seisme-alea`, § 4.1) | 60 communes du 66 reconnues en catastrophe naturelle, dont Canohès et Perpignan | Meilleur cas local. Le modèle rejoué doit donner des dommages légers dispersés et aucun effondrement. Une reconnaissance CatNat est un acte administratif sans degré de dommage : il faudrait les fiches communales du BCSF (non obtenues) |

### 4.3 Victimes : le test qui conduit à renoncer

L'équipe d'ESRM20 publie, pour 48 scénarios européens de magnitude supérieure à 5, les morts calculés et observés. Sur les 35 scénarios avec au moins un mort recensé (notre calcul sur leur fichier) :

| | Source sismique modélisée | Secousses mesurées (ShakeMap) |
|---|---|---|
| Écart d'un facteur 2 au plus | 10 sur 35 | 8 sur 35 |
| Écart d'un facteur supérieur à 10 | 9 sur 35 | 16 sur 35 |
| Bilans de 30 morts ou moins : facteur 2 au plus | 4 sur 22 | 4 sur 22 |
| Bilans de 30 morts ou moins : surestimés | 19 sur 22 | 20 sur 22 |

Exemples : Croatie, 22/03/2020, 1 mort observé, 92 à 99 calculés. Italie, 20/05/2012, 7 observés, 130 à 877 calculés. Italie, 24/08/2016, 296 à 299 observés, 17 à 165 calculés. Limites de ce test : le parc utilisé est celui d'aujourd'hui, et certaines séquences ont un seul bilan pour plusieurs secousses. Les auteurs parlent eux-mêmes de pertes « assez différentes des observations » au cas par cas, avec un biais limité en moyenne. Coburn, Spence et Pomonis notaient dès 1992 que, sous 5 000 bâtiments endommagés, les bilans sont bien plus variables : une part importante des morts y vient de causes non structurelles (accidents, malaises), « largement imprévisibles ».

Le modèle garde un usage pour des moyennes de long terme. Pour l'ancien Languedoc-Roussillon, ESRM20 donne 12 M€ de pertes directes par an en moyenne et une perte de vies humaines arrondie à 0 par an.

## 5. Limites et ce qu'il ne faut pas affirmer

Le BRGM écrit à propos de cette méthode qu'elle est « bien adaptée pour l'identification de tendances de premier ordre » et qu'elle « ne doit pas donner lieu à une surinterprétation de ses résultats, et à la tentation de vouloir extraire des indicateurs trop résolus ». Cette phrase peut figurer telle quelle dans l'outil.

Ne pas affirmer :
- qu'un bâtiment, une adresse ou une rue tombera ou tiendra ;
- une date, une année ou « le prochain séisme » ;
- un nombre de morts ou de blessés, même en fourchette, dans l'interface publique ;
- un pourcentage avec décimale, ou un pourcentage dans une commune de moins d'une centaine de bâtiments (seuil proposé par nous) : regrouper avec les voisines ;
- que l'outil est « validé » : au Teil, la méthode sous-estime, et aucun cas du 66 n'a été rejoué ;
- que le bâti récent est sûr : les règles visent à protéger les vies, et les dommages aux cloisons et façades surviennent aussi sur le béton (observé à Lorca en 2011, cité par SISPYR) ;
- que les chiffres reprennent ceux d'ISARD ou du BRGM : la méthode est la même, les données et les hypothèses sont les nôtres.

Limites propres au 66 : pas d'indice calé sur le bâti roussillonnais ; état d'entretien inconnu ; résidences secondaires et vacantes nombreuses (97 391 et 27 234 logements), donc population très différente entre août et février ; monuments, écoles, hôpitaux et ouvrages hors de cette méthode, qui vaut pour le bâti courant.

Dans la vue 3D : colorer le quartier ou l'IRIS, jamais la maison. Une couleur par maison serait lue comme un diagnostic. Ne pas publier de vulnérabilité d'établissements essentiels ou d'ouvrages ; ces études existent (ISARD en Cerdagne) et relèvent des services de l'État.

Non couvert ici : le quota de recherches web de la session était épuisé avant la fin. N'ont donc pas été ouverts les livrables techniques de POCRISC (site pocrisc.eu injoignable depuis le serveur ; seules les plaquettes ont été lues), la thèse sur Andorre citée par SISPYR, les travaux français sur la vulnérabilité à partir des données INSEE, et le rapport BRGM RP-55415-FR.

## 6. Cas d'usage

1. **Comparer les quartiers d'une commune** pour un même séisme supposé : où se concentre le bâti ancien, quelle fourchette de logements inutilisables. Utile au plan communal de sauvegarde pour dimensionner l'hébergement. ISARD produisait déjà un nombre de sans-abri par commune pour tout le 66.
2. **Montrer l'effet d'un programme de renforcement.** Un gain de 0,08 sur l'indice équivaut à un demi-degré d'intensité en moins : à l'intensité VIII, la pierre appareillée passe de 20 % à 10 % de logements inhabitables (notre calcul, borne favorable du tableau BRGM).
3. **Préparer un exercice de crise** : tirage d'un scénario plausible, listes de quartiers prioritaires pour les reconnaissances, avec la mention « exercice ».
4. **Sensibiliser** : rejouer 1996 à Saint-Paul-de-Fenouillet, ou une réplique de 1428 en Cerdagne (scénario déjà étudié par ISARD), et expliquer pourquoi deux maisons voisines réagissent différemment.

## 7. Sources

Méthode
- Giovinazzi S., Lagomarsino S., 2004, *A macroseismic method for the vulnerability assessment of buildings*, 13e WCEE, n° 896 : https://www.iitk.ac.in/nicee/wcee/article/13_896.pdf (lu)
- Parodi S. et al., 2008, application à Sulmona, 14e WCEE : https://www.iitk.ac.in/nicee/wcee/article/14_09-01-0156.PDF (lu)
- Lagomarsino S., Giovinazzi S., 2006, Bull. Earthquake Eng. 4, 415-443 : https://doi.org/10.1007/s10518-006-9024-z (non ouvert, 503)
- EMS-98, édition anglaise, GFZ : https://media.gfz.de/gfz/sec26/resources/documents/PDF/EMS-98_Original_englisch.pdf (lu)
- BRGM/RP-69806-FR, 2020, outil RISVAL : https://keep.eu/api/project-attachment/39110/get_file/ (lu)
- BRGM/RP-69204-FR, 2019, atelier RISVAL de Nice : https://keep.eu/api/project-attachment/39108/get_file/ (lu)
- Coburn A., Spence R., Pomonis A., 1992, 10e WCEE, p. 5989-5994 : https://www.iitk.ac.in/nicee/wcee/article/10_vol10_5989.pdf (lu)

Pyrénées
- Goula X. et al., 2008, ISARD, 14e WCEE : https://iitk.ac.in/nicee/wcee/article/14_09-02-0020.PDF (lu)
- Monfort D. et al., 2012, SISPYR, 15e WCEE : https://www.iitk.ac.in/nicee/wcee/article/WCEE2012_2204.pdf (lu)
- Fiche ISARD, Andorre : https://ari.ad/images/pdf/ObservatoriRiscSismic/projecte_ISARD.pdf (lu)
- POCRISC, lettre n° 1, 2019 : https://keep.eu/api/project-attachment/7478/get_file/ (lu)
- DREAL, plaquette séisme Pyrénées, 2017 : https://www.nouvelle-aquitaine.developpement-durable.gouv.fr/IMG/pdf/plaquette_seisme_pyrnesaout17vdf.pdf (lu)
- DDRM 66, 2012, chapitre sismique : https://www.pyrenees-orientales.gouv.fr/content/download/8042/48290/file/ddrm66-12-07-sismiq.pdf (site injoignable lors de notre test ; texte lu dans la copie de l'étude `seisme-alea`)
- CAPRIS Pyrénées 2018-2023, cartes départementales : https://www.occitanie.developpement-durable.gouv.fr/IMG/pdf/8_cartes_a_l_echelle_departementale.pdf (ouvert)

Validation et pertes
- Trevlopoulos K. et al., 2024, NHESS 24, 2383-2401 : https://nhess.copernicus.org/articles/24/2383/2024/ (lu, CC BY 4.0)
- Rapport ESRM20, EFEHR TR002, tableau 4.1 et § 5.4, 5.5, 6.2 : https://gitlab.seismo.ethz.ch/efehr/esrm20/-/raw/main/Documentation/EFEHR_TR002_ESRM20.pdf (lu)
- Morts observés et calculés, ESRM20 : https://gitlab.seismo.ethz.ch/efehr/esrm20_scenario_tests/-/raw/main/loss_data/selected_damaging_events/losses_selected_damaging_events.xlsx (lu)
- Rénass, séisme du 18/02/1996 : https://renass.unistra.fr/fr/evenements/fr1996rkmsgg/ (200)

Données
- INSEE, Logement 2023 par IRIS : https://www.insee.fr/fr/statistiques/9061333 ; licence : https://www.insee.fr/fr/information/2008466
- BDNB : https://www.data.gouv.fr/datasets/base-de-donnees-nationale-des-batiments ; dictionnaire : https://open-data.s3.fr-par.scw.cloud/bdnb_millesime_2026-02-b/millesime_2026-02-b_doc/documentation.xlsx
- BD TOPO, descriptif v3.5, juillet 2026 : https://data.geopf.fr/annexes/ressources/documentation/DC_BDTOPO_3-5.pdf
- Exposition ESRM20 : https://gitlab.seismo.ethz.ch/efehr/esrm20_exposure
- Géorisques, API : https://georisques.gouv.fr/api/v1/
