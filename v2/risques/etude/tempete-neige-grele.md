# Tempêtes de vent, neige, verglas, grêle, orages et embruns dans les Pyrénées-Orientales

Accès testés le 29/12/2026. « Notre calcul » signale un chiffre produit pour cette étude à partir de fichiers publics ; ce n'est pas une valeur officielle. « Non vérifié » signale ce que nous n'avons pas pu ouvrir. Heures en UTC. Sauf mention contraire, les rafales sont des rafales sur 3 secondes (champ `FXI3S`).

**Corrigé au contrôle.** Avant une date propre à chaque station, `FXI3S` n'est pas une mesure : Météo-France le calcule à partir de la rafale instantanée (`STATUS_FXI3S` = 1, « calculé à partir d'une fonction de transfert » [17]). C'est le cas de **toutes** les stations du 66 pour Klaus. Détail au § 3.1.

Le quota de recherche web de la session était épuisé au moment de cette étude. Les sources viennent d'adresses connues, de liens suivis et du catalogue data.gouv.fr. Des études locales ont pu nous échapper, surtout sur les dégâts de 1986 et de 1992.

Le vent courant, les fréquences de tramontane et les pluies sont dans `meteo-vent-pluie.md`. La houle et la submersion sont dans `submersion-trait-de-cote.md`, les avalanches dans `sols-avalanches.md`.

## 1. Verdict de faisabilité

| Aléa | Verdict | Ce qu'on peut montrer honnêtement |
|---|---|---|
| Tempête de vent | **faisable et crédible** | rejouer heure par heure Klaus (2009) ou Nils (2026) à partir des stations |
| Neige, épisode réel | **faisable et crédible** | les hauteurs mesurées par poste en 1986, 1992 et 2010, avec leurs écarts |
| Neige en montagne, fréquence par altitude | **faisable et crédible** | jours de neige au sol par tranche de 300 m, sur 20 ans |
| Routes « coupées » par la neige | partiel | routes exposées selon l'altitude ; aucun seuil officiel de fermeture trouvé |
| Neige collante sur les lignes électriques | partiel | une charge calculée au droit de deux stations, avec sa fourchette |
| Chutes d'arbres | partiel | où un arbre est assez haut pour atteindre la route ; pas la probabilité qu'il tombe |
| Chutes d'arbres par essence | **non crédible** à l'échelle communale | un tableau de sensibilité relative, sans carte |
| Grêle | **non crédible** en carte | une fiche : fréquence observée et seuils de dégâts |
| Verglas, foudre, embruns | **non crédible** en carte | une fiche ou une phrase |

Quatre résultats changent la conception de l'outil.

1. **Xynthia et Leslie n'étaient pas des tempêtes de tramontane dans le 66.** Le vent venait du sud-est ou du sud. Xynthia a donné 85 km/h à Perpignan et 124 km/h à Sainte-Léocadie. Pour Leslie, le fait marquant à Perpignan est la pluie (111 mm du 13 au 15/10/2018). Les bonnes références de tramontane sont Klaus (24/01/2009) et **Nils (12/02/2026)**, que Météo-France décrit comme « la tempête la plus intense depuis Klaus en 2009 » [1].
2. **La référence « neige en plaine » est janvier 1992.** Au moins 222 communes sur 226 ont été reconnues en catastrophe naturelle pour les 22-25 janvier 1992, contre aucune au titre de la neige pour 1986 et 2010 (précision du contrôle : deux arrêtés « Avalanche » existent pour le 30/01/1986). Il y avait 60 cm à Canohès et 75 cm à Canet.
3. **L'altitude ne suffit pas à prévoir la neige.** Quand la neige vient de la mer, la Cerdagne est abritée : en janvier 1992, 13 cm à Latour-de-Carol (1 246 m) contre 100 cm à Corsavy (1 160 m).
4. **Klaus a très peu touché les forêts du 66.** 98 % des points de forêt observés étaient sans dégât [2], avec une rafale instantanée mesurée de 184 km/h à Perpignan (corrigé au contrôle : les 164 km/h écrits d'abord sont une valeur calculée, voir § 3.1). Transposer les images des Landes serait faux.

## 2. Données

Préfixe commun `[MF]` : `https://meteofrance.s3.sbg.io.cloud.ovh.net/data`

| Nom | Producteur | URL d'accès exacte | Format | Résolution | Couverture du 66 | Date | Licence | Test fait |
|---|---|---|---|---|---|---|---|---|
| Quotidien « autres paramètres » : neige au sol, neige fraîche, grêle, orage, verglas | Météo-France | `[MF]/synchro_ftp/BASE/QUOT/Q_66_previous-1950-2024_autres-parametres.csv.gz` (aussi `avant-1949`, `latest-2025-2026`) | CSV `;` | point, 1 jour | une quarantaine de postes avec grêle et orage, 26 avec neige régulière | 1882 à décembre 2026 | Licence Ouverte 2.0 | 200, 6,7 Mo, lu en entier |
| Quotidien vent, pluie, température | Météo-France | `[MF]/synchro_ftp/BASE/QUOT/Q_66_previous-1950-2024_RR-T-Vent.csv.gz` | CSV | point, 1 jour | rafales depuis 1950 à Perpignan | 1950 à décembre 2026 | LO 2.0 | 200, 13,9 Mo, lu |
| Horaire | Météo-France | `[MF]/synchro_ftp/BASE/HOR/H_66_2000-2009.csv.gz`, `H_66_2010-2019`, `H_66_latest-2025-2026` | CSV | point, 1 h | 12 postes avec rafales pour Klaus, 13 pour Nils | selon fichier | LO 2.0 | 200, filtré au vol |
| Neige simulée par massif et altitude | Météo-France | `[MF]/REF_CC/NIVO/donnees_nivologiques_2010.csv.gz` ; page https://www.data.gouv.fr/datasets/donnees-de-modele-de-simulation-nivologique | CSV | massif, tranches de 300 m, 1 jour | massifs 73 Capcir-Puymorens et 74 Cerdagne-Canigou, au-dessus de 250-340 m | 1958 à 2026 | LO 2.0 | 200, environ 11 Mo par an, 22 années lues |
| Stations de ski partenaires (nivo-météo) | Météo-France | `[MF]/OBS/NIVOSE/nivo_2026.csv.gz` | CSV | point | non vérifiée | archives annuelles | LO 2.0 | lien relevé, fichier non ouvert |
| Bulletin climatique mensuel du département | Météo-France | `[MF]/BULLETIN/BULLETIN_CLIMATIQUE/BCMD/2009/BCMD_66_200901.pdf` (même modèle pour les autres mois) | PDF | département | oui | 2000 à 2011 | LO 2.0 | 200, janvier 2009, février et mars 2010 lus |
| Bulletin climatique mensuel régional | Météo-France | `[MF]/BULLETIN/BULLETIN_CLIMATIQUE/BCMR/2026/BCMR_11_202602.pdf` | PDF | Occitanie | oui | jusqu'à novembre 2026 | LO 2.0 | 200, janvier 2023 et février 2026 lus |
| Archive de la vigilance | Météo-France | `[MF]/vigilance/vigilance-hexagone-tree.json` puis `[MF]/vigilance/metropole/<aaaa>/<mm>/<jj>/<hhmmss>/CDP_CARTE_EXTERNE.json` | JSON | département, 9 phénomènes | oui | depuis le 28/11/2022 | LO 2.0 | 200, 1 483 bulletins du matin lus |
| Modèle SIM quotidien (pluie, neige, humidité des sols) | Météo-France | `[MF]/REF_CC/SIM/QUOT_SIM2_latest.csv.gz` | CSV | grille du modèle | non découpée sur le 66 | mise à jour courante | LO 2.0 | 200, 20,4 Mo, en-tête lu ; année 2026 : 135 Mo, non téléchargée |
| Vagues MFWAM 0,025° | Météo-France | page https://www.data.gouv.fr/datasets/donnees-de-modele-de-vagues-mfwam-resolution-0-025deg | GRIB2 | 0,025°, 1 h | mer au large | prévision du jour | LO 2.0 | 200, 5,2 Mo par heure, contenu non ouvert |
| Arrêtés de catastrophe naturelle | Géorisques (GASPAR) | `https://georisques.gouv.fr/api/v1/gaspar/catnat?code_insee=66136&page_size=100` | JSON | commune | 226 communes, 2 520 lignes | depuis 1982 | non indiquée par l'API | 200, tout lu |
| Dégâts de Klaus en forêt | IFN (aujourd'hui IGN) | https://inventaire-forestier.ign.fr/IMG/pdf/IF21_internet.pdf | PDF | département | 249 points dans le 66 | 2009 | non vérifiée | 200, lu |
| Arbres : essence et hauteur | IGN | BD Forêt v2 et MNH LiDAR HD, voir `incendie-donnees.md` § 2 | WFS, WMS | 0,5 ha ; 0,5 m | complète | 2015 ; 2021-2022 | LO 2.0 | testés dans l'autre note, pas refaits ici |
| ForestGALES en R (`fgr`) | Forest Research (Royaume-Uni) | https://github.com/tom-locatelli/fgr | code R | peuplement ou arbre | sans objet | version 0.0.0.9009.1.2 | GPLv3 **plus clause interdisant la vente** | 200, manuel lu, modèle non exécuté |
| Grêle en Europe par commune | producteur non nommé | https://www.data.gouv.fr/datasets/base-de-donnees-des-chutes-de-grele-en-europe-par-commune-depuis-1900 | XLSX | commune | absente de l'échantillon pour Perpignan et Canohès | exemple du 14/12/2026 | **non précisée** | 200, mais le fichier est un **échantillon de moins de 1 000 lignes** |
| ESWD, événements violents | ESSL | https://www.essl.org/cms/european-severe-weather-database/ | base web | point signalé | non testée | en continu | libre pour la recherche et l'usage personnel non commercial, payante sinon | page 200, données non extraites |
| Foyers coupés lors des tempêtes | Infos-Réseaux.com, d'après Enedis | https://static.data.gouv.fr/resources/reponse-enedis-aux-evenements-climatiques/20241124-192452/enedis-tempetes.csv | CSV | région | aucune ligne trouvée pour le Roussillon ou l'Occitanie, ni pour Klaus | 2013 à 2024 | ODbL | 200, lu |

**Sites qui ne répondent pas ou plus.** `tempetes.meteo.fr` affiche une suspension « provisoire » depuis le 19/07/2024. Persée ne donne que la première page de l'étude de 1986 (le PDF renvoie 403). HAL ne répond pas depuis notre serveur. Légifrance renvoie 403.

**Aucune donnée ouverte trouvée** pour la foudre, la grêle mesurée après 2021, le verglas routier, le dépôt de sel et les fermetures passées de routes.

## 3. Méthode et valeurs

### 3.1 Tempêtes de vent : ce qui a été mesuré

Rafales maximales sur 3 secondes, en km/h, notre lecture des fichiers horaires et quotidiens. **Corrigé au contrôle** : la colonne Klaus est entièrement calculée par Météo-France, la colonne Nils est mesurée ; pour Xynthia et Leslie, seuls Perpignan et le Cap Béar sont mesurés.

| Station (altitude) | Klaus, 24/01/2009 | Nils, 12/02/2026 | Xynthia, 27-28/02/2010 | Leslie, 14-15/10/2018 |
|---|---|---|---|---|
| Torreilles (7 m) | 116 | 127 | 81 | 62 |
| Perpignan (42 m) | **164** | **134** | 85 | 70 |
| Cap Béar (72 m) | 172 | plus de mesure de vent | 96 | 102 |
| Vivès (261 m) | 129 | 139 | 82 | 88 |
| Saint-Paul-de-Fenouillet (300 m) | 153 | 147 | 57 | 62 |
| Serralongue (700 m) | 120 | 135 | 79 | 77 |
| Cerdagne | 114 (Sainte-Léocadie) | 135 (Targasonne) | 124 (Sainte-Léocadie) | 40 (Targasonne) |
| Direction en plaine | 290° | 270-290° | 130-150° | 100-120° |

- **Deux mesures de rafale coexistent.** Les bulletins et la presse citent la rafale instantanée : 184 km/h à Perpignan pour Klaus [3], 149 pour Nils [1]. Sur 3 secondes, le fichier donne 164 et 134 km/h. Il faut toujours écrire laquelle on affiche.
- **Corrigé au contrôle : 164 et 134 ne se comparent pas.** Le 164 de Klaus est calculé, le 134 de Nils est mesuré. La seule comparaison entre deux mesures est 184 contre 149, en rafale instantanée. La mesure sur 3 secondes commence le 28/04/2009 à Perpignan, le 27/11/2009 au Cap Béar, fin septembre 2019 à Saint-Paul, Vivès, Targasonne, Formiguères et Serralongue, le 11/10/2024 à Torreilles (champ `STATUS_FXI3S` [17]).
- **Ajout du contrôle : la plus forte rafale de Nils dans le 66 manque au tableau.** C'est Caixas, 180 km/h en instantané ; Saint-Paul-de-Fenouillet a eu 164 [1].
- **Perpignan, Klaus :** la station n'enregistre plus de rafale après 12 h. Le maximum réel est inconnu. Pour rejouer la suite, prendre le Cap Béar.
- **Durée.** Nils à Perpignan : 12 heures au-dessus de 90 km/h, 9 au-dessus de 110, pic entre 7 h et 10 h. Klaus au Cap Béar : 11 heures au-dessus de 110 km/h, pic entre 14 h et 17 h.

**Fréquence (notre calcul, jours par an depuis 2005).** Corrigé au contrôle : ce tableau mélange des valeurs calculées et des valeurs mesurées, sauf au Cap Béar et à Perpignan après 2009. À Saint-Paul, Vivès et Targasonne, tout ce qui précède septembre 2019 est calculé. À donner comme un ordre de grandeur.

| Rafale atteinte | Perpignan | Saint-Paul | Vivès | Targasonne (9 ans) | Cap Béar (jusqu'en 09/2025) |
|---|---|---|---|---|---|
| 100 km/h | 3,6 | 5,3 | 4,8 | 5,8 | 48 |
| 120 km/h | 0,36 | 0,33 | 0,28 | 1,1 | 17 |
| 130 km/h | 2 jours en 22 ans | 4 jours en 21 ans | 1 jour en 22 ans | 3 jours en 9 ans | 6,9 |

**Vigilance.** Sur 1 483 bulletins du matin, du 28/11/2022 au 29/12/2026, le 66 a été orange ou rouge pour le vent 5 fois (rouge le 12/02/2026), pour la neige et le verglas 2 fois, pour les orages 1 fois, pour les vagues 1 fois. Ce compte ignore les passages en orange décidés plus tard dans la journée.

### 3.2 Neige : épisodes réels

Neige au sol en cm (notre lecture, médiane puis minimum et maximum des postes). Relevés du matin des 31/01/1986, 23-24/01/1992 et 09/03/2010. Les postes de Cerdagne et de Porté-Puymorens sont comptés à part.

| Tranche | 1986 | 1992 | 2010 |
|---|---|---|---|
| 0-100 m | 9,5 [0-40] | 46 [15-75] | 32 [10-50] |
| 100-300 m | 35 [14-60] | 65 [32-80] | 30 [23-40] |
| 300-600 m | 110 [75-160] | 80 [70-90] | 50 [35-64] |
| 600-1 000 m | 150 [70-150] | 82 [70-92] | 55 [29-70] |
| 1 000-1 700 m | 180 [150-200] | 110 [60-130] | 74 [65-100] |
| Cerdagne et Puymorens | 45 [10-310] | 26 [13-88] | 25 [21-35] |
| **Canohès** | **20** | **60** | **35** |
| **Perpignan (aéroport)** | 6 | 46 | 25 |

Trois formes différentes, donc trois scénarios. 1986 : pluie sur la côte, neige massive dès 300 m. 1992 : neige lourde partout, y compris à la mer. 2010 : 25 à 50 cm du littoral au piémont, avec vigilance orange [4].

**Fréquence en plaine.** À Perpignan, depuis 1952, nous relevons dix épisodes d'au moins 10 cm : 1954 (85 cm), 1959, 1962, 1963, 1964, 1981, 1987, 1992, 2006 et 2010. Cinq atteignent 20 cm. Aucun depuis 2010. Avant 1980 la hauteur n'est notée que certains jours, donc cette liste est un minimum. Jours où il a neigé, par décennie depuis 1960 : 38, 21, 35, 16, 23, 10, puis 2 depuis 2020.

**Poids sur les toits.** Un millimètre d'eau tombé en neige pèse 1 kg/m². Les cumuls de pluie et neige donnent un plafond, atteint seulement si tout reste en place :

| Lieu et dates | Eau recueillie | Charge maximale possible |
|---|---|---|
| Canohès, 22-23/01/1992 | 205 mm | 2,0 kN/m² |
| Perpignan, 22-23/01/1992 | 158 mm | 1,6 kN/m² |
| Perpignan, 30-31/01/1986 | 110 mm | 1,1 kN/m² |
| Perpignan, 08/03/2010 | 37 mm | 0,4 kN/m² |

Repère de construction : l'annexe française de l'Eurocode neige classe tout le 66 en région D (0,9 kN/m² au sol sous 200 m, 1,8 en charge exceptionnelle), sauf les cantons de Mont-Louis, Olette et Saillagouse en C2 (0,65 et 1,35) [5]. Source secondaire, norme elle-même non ouverte. Ne pas en déduire qu'un toit précis tient ou cède.

### 3.3 Neige au sol selon l'altitude, et routes

Jours par an avec au moins 1, 10 et 30 cm, terrain plat, 2006-2025 (notre calcul sur le modèle de Météo-France).

| Altitude | Capcir-Puymorens | Cerdagne-Canigou | Mesuré à côté, 2004-2020 (≥ 1 et ≥ 10 cm) |
|---|---|---|---|
| 600 m | 5 / 0 / 0 | 4 / 1 / 0 | Saint-Marsal, 690 m : 6 / 2 |
| 900 m | 15 / 2 / 0 | 9 / 2 / 0 | Corsavy, 975 m : 10 / 3 |
| 1 200 m | 30 / 10 / 0 | 24 / 6 / 1 | La Cassagne, 1 151 m : 27 / 11 ; Latour-de-Carol, 1 246 m : 19 / 5 |
| 1 500 m | 64 / 28 / 6 | 57 / 30 / 9 | Mont-Louis, 1 600 m : 47 / 24 ; Formiguères, 1 495 m : 89 / 41 |
| 1 800 m | 97 / 61 / 20 | 95 / 64 / 27 | pas de poste |
| 2 100 m | 140 / 107 / 60 | 140 / 107 / 71 | Canigou-Nivôse, 2 160 m : 182 / 156 |

Pour une route, la chaîne est simple : tronçons de la BD TOPO, altitude du RGE ALTI, puis lecture du tableau. Le Département gère 2 254 km de routes, dont environ 250 km au-dessus de 1 000 m. Le service hivernal 2026-2027 va du 30/10 au 30/04, avec 223 agents, 18 centres et 52 engins de raclage [6]. En 2021, il a compté 28 jours de neige [7].

**Le seuil de coupure n'existe pas dans les sources ouvertes.** Nous proposons trois classes, à faire valider par le service des routes : moins de 1 cm, neige à traiter (1 à 10 cm), circulation dépendante du déneigement (plus de 10 cm). Ces seuils sont un choix de notre part. L'effet sur la vitesse et la capacité figure dans `routes-trafic.md`.

### 3.4 Neige collante sur les lignes

Modèle publié par RTE et Kjeller Vindteknikk [8]. La neige s'accroche seulement si, au même moment :

- température T ≤ 2 °C ;
- humidité ≥ 96 × exp(−0,2 T) ;
- humidité ≤ 39 × √(7,2 − T).

On calcule alors, avec U le vent en m/s, P les précipitations et ρ = 400 kg/m³ :

```
captage du pluviomètre (%) = 96,63 + 0,41 W² − 9,84 W + 5,95 T      avec W = 0,7 U
w = P corrigée / 1,7        V = √(U² + 1,7²)        adhérence = V^(−0,5)
épaisseur ajoutée = adhérence × w × V × durée / (π × ρ)
```

La fourchette à 90 % va de 0,6 à 1,8 fois le résultat. Les auteurs donnent pour Perpignan une charge de retour 50 ans de **3,7 à 6,6 kg par mètre** (classe R5), parmi les plus fortes de France, et citent des événements sévères en 1981, 1986 et 1992, ce dernier avec de nombreux pylônes tombés.

Notre calcul sur les données horaires du 8 mars 2010, avec un cylindre de 30 mm (valeur usuelle de la norme ISO, non vérifiée) : **2,2 kg/m à Perpignan** [1,3 à 4,0], accumulés entre 0 h et 13 h. L'accrochage s'arrête à 14 h, à −0,2 °C, parce que l'humidité (96 %) passe sous le seuil de la formule (corrigé au contrôle : la température seule n'arrête rien), puis la tramontane se lève le lendemain (74 km/h à Perpignan, 109 au Cap Béar). Le calcul est impossible pour 1986 et 1992 : la pluie horaire manque.

Limite ajoutée au contrôle : les auteurs écrivent que la formule de captage vaut pour le pluviomètre de Hellmann, qui n'est pas celui du réseau français [8]. La correction des précipitations, donc la charge, est plus incertaine que la fourchette ne le dit.

Ne jamais afficher les tronçons de lignes « qui casseraient ». Le résultat se donne à l'échelle d'une plaine ou d'une commune.

### 3.5 Arbres

**Ce que Klaus a montré, par essence** (part du volume sur pied touchée, 13 départements [2]) : pin maritime 31 %, robinier 15 %, chênes 3 %, châtaignier 3 %, sapin pectiné 3 %, autres pins 2 %, autres feuillus 1 %. Chêne vert et chêne-liège sont exclus du tableau.

Ce classement ne se transpose pas. Le pin maritime était dans les Landes, là où la tempête a frappé la forêt. Dans le 66, il occupe environ 280 ha en peuplement pur, contre 45 000 ha de chênes verts et lièges et 33 000 ha de pins à crochets (`incendie-donnees.md`). Pour ces essences dominantes, nous n'avons trouvé aucun chiffre.

**Neige lourde.** Une synthèse européenne [9] donne des ordres de grandeur, qualifiés par ses auteurs d'« estimations grossières » : dégâts vers 50 kg/m² pour les conifères, sous 25 kg/m² pour les feuillus. La neige s'accumule entre −3 et +0,6 °C avec moins de 9 m/s de vent. Sensibilité relative : pin sylvestre forte ; hêtre forte en feuilles, moyenne sans ; sapin moyenne ; chêne faible sans feuilles, moyenne avec ; douglas faible. Les études ne concordent pas toujours. Le chêne vert, qui garde ses feuilles, n'y figure pas.

**Vent.** Un article de physique avance une vitesse de rupture proche de 42 m/s (151 km/h), presque indépendante de l'essence et de la taille [10]. Seul le résumé a été lu. ForestGALES calcule une vitesse critique par peuplement, mais ses auteurs demandent de la prudence pour les feuillus, il faut diamètre, hauteur, espacement et sol, et sa licence interdit la vente.

**Méthode proposée : l'exposition géométrique.** Avec la hauteur de végétation LiDAR (0,5 m), un arbre peut atteindre la chaussée si sa hauteur dépasse sa distance au bord. On affiche des mètres de route « à portée d'arbre », sans probabilité. C'est utile pour organiser l'élagage, et vérifiable sur place. Méthode non codée ici.

### 3.6 Grêle et orages

Jours par an observés, 1971-2000 (notre calcul) :

| Secteur | Grêle | Orage |
|---|---|---|
| Plaine et côte, 11 postes sous 130 m | 0,3 à 0,75 | 10 à 25 (Perpignan 25) |
| Piémont et vallées, 130 à 700 m | 0,3 à 4,4 | 8 à 51 |
| Au-dessus de 700 m | 0,6 à 4,7 | 16 à 35 |

- L'écart entre voisins (Serralongue 4,3, Le Tech 0,9) vient sans doute en partie des observateurs. Ne pas en faire une carte.
- En plaine, le pic est en avril, avec un second en août. En comptant tous les postes, il est en juillet.
- L'observation de grêle s'arrête fin 2019 à Perpignan et en 2021 presque partout ailleurs.
- Une étude radar à 1 km (2005-2014) place les minima près de l'Atlantique et de la Méditerranée, et compte jusqu'à 2,5 jours par an sur les versants ouest et nord des Pyrénées [11]. Aucune valeur lue pour le 66.

Seuils de dégâts cités par Météo-France [12] : 5 mm pour les cultures, 2 cm pour les vitres et plastiques, 2,5 cm pour les personnes, les voitures et les tuiles.

### 3.7 Verglas, vagues sur la côte rocheuse, embruns

- **Verglas.** Perpignan en compte 10 jours entre 1984 et 2026, dont le 09/03/2010 et le 09/02/2025, sur 37 années de relevés environ. Cap Béar : un seul, le 11/03/2010. Sans température de chaussée, aucune carte n'est défendable.
- **Vagues.** Hors 2009, les arrêtés « chocs mécaniques liés à l'action des vagues » comptent 5 dates pour Banyuls, Collioure et Port-Vendres, 4 pour Cerbère, 7 pour Argelès. Le modèle de vagues ouvert (0,025°, soit 2 à 3 km) ne voit ni les criques ni les falaises. Montrer la houle mesurée au large et la date des arrêtés, sans hauteur de jet ni zone balayée. Le manuel EurOtop sur les franchissements d'ouvrages est accessible (200, 26 Mo) mais non étudié.
- **Embruns.** Aucune mesure ouverte de dépôt de sel ni de dégâts trouvée pour le 66. Une phrase dans la fiche de la Côte Vermeille suffit.

### 3.8 Préréglages proposés

| Scénario | Vent | Neige ou pluie | Durée | Fréquence à afficher |
|---|---|---|---|---|
| Tramontane tempétueuse, type Nils | 134 km/h sur 3 s en plaine (149 instantané), 147 en Fenouillèdes (164), 270-290° | sols humides | 9 h au-dessus de 110 km/h | 130 km/h atteints 2 jours en 22 ans à Perpignan |
| Tramontane extrême, type Klaus | 184 km/h instantané mesuré en plaine, 191 au Cap Béar ; 164 et 172 sur 3 s, valeurs calculées | peu de pluie | 11 h au-dessus de 110 km/h (Cap Béar) | corrigé au contrôle : plus forte rafale instantanée du fichier à Perpignan, devant 180 (04/04/1958) et 173 (16/01/1955) [17] |
| Neige de plaine, type 2010 | 74 km/h le lendemain | 35 cm à Canohès | une journée | au moins 20 cm : 5 fois depuis 1952 à Perpignan |
| Neige lourde, type 1992 | non étudié | 60 cm à Canohès, 205 mm d'eau | 2 à 3 jours | une fois depuis 1982 pour l'arrêté « Poids de la neige » |
| Neige du piémont, type 1986 | non étudié | 20 cm à Canohès, 75 à 160 cm entre 300 et 600 m | 2 jours | non calculée |

## 4. Cas de validation

1. **Klaus, rafales.** Nos fichiers redonnent les valeurs publiées en rafale instantanée : 184 km/h à Perpignan, 191 au Cap Béar, 177 à Saint-Paul [3, 13]. Écart à signaler : 193 km/h à Formiguères dans la liste reprise par Wikipédia, contre 137 dans le fichier horaire, où la station s'arrête à midi.
2. **Nils.** Météo-France signale de nombreuses chutes d'arbres « en particulier sur le Roussillon », des poids lourds renversés qui ont coupé l'A9, et de nombreuses coupures d'électricité [1]. L'outil doit montrer un effet en plaine et sur l'A9. Le bulletin cite des sols saturés, tout en précisant que le 66 n'a pas atteint de record d'humidité.
3. **Klaus, forêt.** Sur 249 points dans le 66 : 98 % sans dégât, 1 % sous 20 %, 1 % entre 20 et 40 % [2]. Tout modèle qui couche une forêt entière dans le 66 à 130 km/h est à rejeter.
4. **Neige par altitude.** Le modèle de Météo-France et les postes concordent sur les moyennes (§ 3.3).
5. **Neige, épisodes : le même modèle échoue.** Le 09/03/2010, il donne 25 à 29 cm à 1 500 m contre 90 mesurés à Formiguères, et 11 à 18 cm à 900 m contre 70 à Corsavy. Le 31/01/1986, il ne met rien à 300 m contre 28 à 60 cm mesurés entre 180 et 280 m. Pour rejouer un épisode, prendre les postes.
6. **Neige collante 2010.** Côté catalan, ce même 8 mars : 36 pylônes haute tension touchés, plus de 450 000 clients coupés, 150 000 ha de forêt atteints, dégâts surtout sous 700 m près de la côte [14]. Notre 2,2 kg/m à Perpignan dépasse les 2 kg/m à partir desquels l'étude [8] retrouve un incident réel dans environ 9 cas sur 10. Les dégâts côté français n'ont pas été trouvés.

## 5. Limites et ce qu'il ne faut pas affirmer

- **Une absence d'arrêté ne veut pas dire absence de dégâts.** Dans le 66, les libellés « Tempête » (**212** communes, 6-10 novembre 1982 ; corrigé au contrôle, 207 était faux : 227 lignes dans GASPAR, dont 15 communes en double) et « Poids de la neige » (157 communes, janvier 1992) n'apparaissent qu'une fois. Les 65 autres communes de 1992, dont Canohès, sont classées « Divers » aux mêmes dates. Les règles d'assurance qui l'expliqueraient n'ont pas été vérifiées.
- **Ne pas compter Klaus comme un événement de vagues dans tout le département.** L'arrêté de janvier 2009 porte « chocs mécaniques liés à l'action des vagues » pour les 226 communes, montagne comprise.
- **Une station n'est pas une commune.** Écrire « rafale mesurée à Perpignan-Rivesaltes », pas « rafale à Canohès ».
- **Ne pas dire « cette route sera coupée ».** Dire « ce tronçon est à 1 550 m, où l'on compte une soixantaine de jours de neige au sol par an sur terrain naturel ». La chaussée est déneigée et salée.
- **Ne pas donner de probabilité de chute d'arbre par essence.** Les chiffres disponibles viennent d'autres forêts.
- **Ne pas dire que la neige en plaine a disparu.** Seize ans sans 10 cm à Perpignan ne le prouvent pas. Météo-France décrit encore une neige jusqu'en plaine le 24/01/2023, avec 5 cm au pied des Albères, là où passe l'A9 [15].
- **Ne pas publier** les lignes électriques, pylônes ou accès fragiles.
- **Pas de prévision ni d'alerte.** Pour un événement en cours, renvoyer vers la Vigilance et la préfecture.
- Non vérifié : contenu complet de l'étude de 1986 [16], seuils de fermeture de l'A9 et des cols, nombre de foyers coupés dans le 66 en 1992, 2009, 2010 et 2026.

## 6. Cas d'usage

1. **Exercice communal « neige en plaine ».** Rejouer 2010 ou 1992 avec la hauteur mesurée au poste le plus proche : accès aux écoles, soins à domicile, hébergement des naufragés de la route, priorités de déneigement d'une commune sans matériel dédié.
2. **Exercice « tempête type Nils ».** Montée de 93 à 134 km/h en quatre heures, puis plateau : heure de fermeture des parcs, des marchés et des chantiers, itinéraires de repli si l'A9 ferme.
3. **Élagage et visites avant l'hiver.** Carte des mètres de voirie à portée d'arbre, à contrôler sur le terrain par les services techniques.
4. **Fiche d'altitude pour les communes de montagne.** Jours de neige au sol par hameau et par tronçon, avec la source et l'écart entre modèle et mesure, pour discuter des moyens et des stocks de sel.

Ordre conseillé : Nils et Klaus, puis neige 2010 et 1992, puis routes par altitude. Le LiDAR et les arbres viennent ensuite. À demander : au Département, les dates de fermeture de routes et ses seuils ; à Météo-France, l'usage admis des valeurs horaires pour un outil public.

## 7. Sources

- [1] Météo-France, bulletin climatique régional Occitanie, février 2026 : https://meteofrance.s3.sbg.io.cloud.ovh.net/data/BULLETIN/BULLETIN_CLIMATIQUE/BCMR/2026/BCMR_11_202602.pdf
- [2] Inventaire forestier national, L'IF n° 21, 2009, tableaux 1, 2 et 5 : https://inventaire-forestier.ign.fr/IMG/pdf/IF21_internet.pdf
- [3] Météo-France, bulletin des Pyrénées-Orientales, janvier 2009 : https://meteofrance.s3.sbg.io.cloud.ovh.net/data/BULLETIN/BULLETIN_CLIMATIQUE/BCMD/2009/BCMD_66_200901.pdf
- [4] Météo-France, bulletin des Pyrénées-Orientales, mars 2010 : https://meteofrance.s3.sbg.io.cloud.ovh.net/data/BULLETIN/BULLETIN_CLIMATIQUE/BCMD/2010/BCMD_66_201003.pdf
- [5] Régions de neige de l'Eurocode 1, annexe française, par canton (source secondaire) : https://www.icab.eu/guide/eurocode/en1991-1-3/
- [6] Département des Pyrénées-Orientales, viabilité hivernale 2026-2027 : https://www.ledepartement66.fr/actualite/viabilite-hivernale-le-departement-pret-a-affronter-lhiver/ ; kilomètres au-dessus de 1 000 m, fiche du 09/11/2021 : https://www.ledepartement66.fr/media/2021/11/fiche-presse-VH-091121.pdf
- [7] Département, plan de viabilité hivernale 2022-2023 : https://www.ledepartement66.fr/actualite/plan-de-viabilite-hivernale/
- [8] Ducloux et Nygaard, 2014, charges de neige collante de retour 50 ans, NHESS 14, 3031-3041 (CC BY 3.0) : https://nhess.copernicus.org/articles/14/3031/2014/
- [9] Nykänen et al., 1997, dégâts de neige sur les arbres, Silva Fennica 31(2) : https://doi.org/10.14214/sf.a8519 ; texte : https://www.silvafennica.fi/pdf/5618
- [10] Critical wind speed at which trees break, Physical Review E 93, 023001, 2016, résumé seul : https://doi.org/10.1103/PhysRevE.93.023001 (403), lu par https://api.openalex.org/works/doi:10.1103/PhysRevE.93.023001
- [11] Fluck et al., 2021, fréquence de la grêle par radar, NHESS 21, 683-701 : https://nhess.copernicus.org/articles/21/683/2021/
- [12] Météo-France, La grêle : https://meteofrance.com/comprendre-la-meteo/orages/la-grele
- [13] Wikipédia, Tempête Klaus (liste de rafales, source secondaire) : https://fr.wikipedia.org/wiki/Temp%C3%AAte_Klaus
- [14] Llasat et al., 2014, la neige du 8 mars 2010 en Catalogne, NHESS 14, 427-441 (CC BY 3.0) : https://nhess.copernicus.org/articles/14/427/2014/
- [15] Météo-France, bulletin climatique régional Occitanie, janvier 2023 : https://meteofrance.s3.sbg.io.cloud.ovh.net/data/BULLETIN/BULLETIN_CLIMATIQUE/BCMR/2023/BCMR_11_202301.pdf
- [16] Vigneau, 1987, 1986 dans les Pyrénées orientales, première page seule : https://www.persee.fr/doc/rgpso_0035-3221_1987_num_58_1_4969
- Météo-France, descriptif des champs quotidiens : https://meteofrance.s3.sbg.io.cloud.ovh.net/data/synchro_ftp/BASE/QUOT/Q_descriptif_champs_autres-parametres.csv
- [17] Météo-France, descriptif des champs quotidiens de vent (codes de `STATUS_FXI3S`), lu au contrôle : https://meteofrance.s3.sbg.io.cloud.ovh.net/data/synchro_ftp/BASE/QUOT/Q_descriptif_champs_RR-T-Vent.csv ; valeurs : `Q_66_previous-1950-2024_RR-T-Vent.csv.gz`
- Préfecture, page « Neige abondante en plaine », qui cite un plan départemental neige et verglas (ajout du contrôle, plan non lu) : https://www.pyrenees-orientales.gouv.fr/Actions-de-l-Etat/Environnement-eau-risques-naturels-et-technologiques/Risques-naturels-et-technologiques/Les-risques-naturels2/Neige-Abondante-en-Plaine
- Géorisques, API des arrêtés : https://georisques.gouv.fr/api/v1/gaspar/catnat
- Géorisques, fiche tempête : https://www.georisques.gouv.fr/minformer-sur-un-risque/tempete
- ForestGALES, Forest Research : https://www.forestresearch.gov.uk/tools-and-resources/fthr/forestgales/
