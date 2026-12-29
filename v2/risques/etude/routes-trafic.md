# Routes et trafic dans les Pyrénées-Orientales : que peut-on simuler sérieusement ?

Étude du 29/12/2026. Accès aux données testés ce jour par requête réelle. « Non vérifié » signale ce qui n'a pas pu être lu à la source. « Essai maison » signale un calcul fait pour cette note, non relu par un spécialiste. Les numéros entre crochets renvoient à la section 7. La recherche web générale était épuisée pendant ce travail : les sources ont été ouvertes par leur adresse directe ou par les catalogues officiels, donc un document utile a pu être manqué.

## 1. Verdict

**Faisable et crédible pour l'accès, les détours et l'isolement. Partiel pour l'évacuation (une fourchette, jamais une heure). Non crédible pour prédire les bouchons après une coupure, faute de matrice origine-destination.**

| Ce que l'outil montrerait | Crédible ? | Pourquoi |
|---|---|---|
| Trafic habituel sur les grands axes | oui | c'est mesuré : 416 sections comptées par le Département [2], 4 sections de l'A9 [1] |
| Qui est coupé, quel détour, combien de minutes en plus | oui, à route libre | réseau IGN complet, service d'itinéraire officiel pour contrôler [9] |
| Même événement en février ou en août | oui pour le trafic | moyennes d'hiver et d'été mesurées poste par poste [3] |
| Temps d'évacuation en voiture | fourchette | nombre de voitures, délai de départ et débit réel sont incertains |
| Report de trafic et bouchons après une coupure | non | essai maison en 4.4 : erreur de 140 à 150 % |
| Nombre d'accidents causés par une crise | non | aucune relation établie ici entre crise et accidents dans le 66 |

Deux points changent le cahier des charges :

- **La RN116 n'existe plus sous ce nom.** Depuis le 1er janvier 2024, elle appartient au Département et s'appelle RD66 [4]. Elle a disparu des flux nationaux. Les N20, N22 et N320 restent nationales.
- **Aucun flux de trafic en temps réel n'est ouvert pour le 66.** L'outil doit donc parler de trafic « moyen » ou « habituel », jamais de trafic « actuel ».

## 2. Données

### 2.1 Tableau des accès

| Nom | Producteur | Accès exact | Format, résolution | Couverture 66, date | Licence | Test du 29/12/2026 |
|---|---|---|---|---|---|---|
| Comptages routiers 2024 (SIG) | Département 66 | `https://static.data.gouv.fr/resources/donnees-sig-de-comptages-routiers-sur-la-voirie-departementale-des-pyrenees-orientales-en-2024/20251112-140325/donnees-comptage-cd66-2024.zip` | Shapefile Lambert-93 ; compteurs (points) et sections (lignes) | 404 compteurs, 416 sections, 405 avec un trafic ; éditions 2019 à 2022 et 2024 | Licence Ouverte 2.0 | 200, 2,0 Mo, lu en entier |
| Manuel de comptage 2025 | Département 66 | `https://www.ledepartement66.fr/media/2026/12/Manuel-de-comptage-2025_compressed.pdf` | PDF avec texte, 215 pages ; fiche mensuelle par poste permanent | moyennes 2025 de toutes les sections, 89 fiches avec été, hiver, % de poids lourds et débit horaire maximal | non affichée : demander l'accord pour republier | 200, 13,4 Mo, chiffres extraits |
| TMJA du réseau national | Ministère de la Transition écologique | page [1] ; `tmja-rrnc-2024.csv`, `tmja-2019.csv` | CSV et Shapefile, par section | 2024 : A9 seule (4 sections). 2019 : A9, N116, N20, N22, N320 (85 lignes) | Licence Ouverte | 200 pour 2018, 2019, 2022, 2023, 2024 |
| Vitesses et débits, temps réel | Bison Futé, réseau non concédé | `http://tipi.bison-fute.gouv.fr/bison-fute-ouvert/publicationsDIR/QTV-DIR/qtvDir.xml` et `refDir.csv` | DATEX II, toutes les 6 min | **aucune station dans le 66** sur 1 308 | Licence Ouverte 2.0 | 200, 1,4 Mo |
| Événements routiers | Bison Futé | `http://tipi.bison-fute.gouv.fr/bison-fute-ouvert/publicationsDIR/Evenementiel-DIR/grt/RRN/content.xml` | DATEX II | N20, N22, N320 seulement | Licence Ouverte 2.0 | 200, 124 situations en France, 1 dans le 66 et 2 juste au nord, en Ariège |
| Info routière locale | Département 66 | `https://www.inforoute66.fr/` | page web | routes fermées, cols, neige | **usage privé seulement** ; même un lien demande l'accord écrit du Département | 200, conditions lues, contenu non aspiré |
| Arrêtés de circulation (DiaLog) | Ministère des Transports | `https://dialog.beta.gouv.fr/api/regulations/datex` | DATEX II | aucune mention de Perpignan ni des Pyrénées-Orientales | Licence Ouverte 2.0 | 200, 85,7 Mo lus au fil de l'eau, environ 6 900 arrêtés |
| Avatar, historique des compteurs | Cerema | `https://avatar.cerema.fr/api/countpoints/?limit=20000` | JSON | aucun point localisé dans le 66 sur 9 787 | non vérifiée | 200 ; le filtre `departement` est ignoré par l'API |
| Observatoire des trafics Espagne-France | DREAL Occitanie | `https://catalogue.picto-occitanie.fr/api/data/794b1bf4-31f3-4e3f-9012-5c7ea0ccda5b` | GeoJSON annoncé | trafic transpyrénéen | non précisée | **403**, « Accès interdit aux données en consultation » |
| Accidents corporels (BAAC) | Ministère de l'Intérieur, ONISR | page [5] ; fichiers `caract`, `lieux`, `usagers`, `vehicules` | CSV, un point par accident | 2005 à 2025 | Licence Ouverte | 200, 2023 à 2025 lus |
| Domicile-travail 2022 | INSEE | `https://www.insee.fr/fr/statistiques/fichier/8582949/base-flux-mobilite-domicile-lieu-travail-2022_csv.zip` | CSV, commune à commune | 5 242 lignes touchent le 66 | non vérifiée | 200, 12,2 Mo |
| Domicile-travail, fichier détail 2022 | INSEE | `https://www.insee.fr/fr/statistiques/8589904` | Parquet 66 Mo, CSV 83 Mo ; mode de transport, âge, métier | oui | non vérifiée | page 200, fichier non téléchargé (plus de 30 Mo) |
| Enquête mobilité des personnes 2019 | SDES et INSEE | `https://www.statistiques.developpement-durable.gouv.fr/media/5052/download?inline` | CSV, 6,9 Mo | France entière, pas de détail pour le 66 | non vérifiée | 200, 19 169 trajets de conducteurs exploités |
| Tronçons de route BD TOPO | IGN | `https://data.geopf.fr/wfs/ows`, couche `BDTOPO_V3:troncon_de_route` | sens, voies, largeur, vitesse moyenne, limites de poids et de hauteur | 191 045 tronçons | Licence Ouverte 2.0, non revérifiée | 200 |
| Itinéraires et isochrones | IGN | `https://data.geopf.fr/navigation/itineraire` et `/isochrone` | JSON ; réseau du 28/12/2026 | France entière | idem | 200 pour les deux |
| Mouvements de terrain | BRGM, Géorisques | `https://www.georisques.gouv.fr/api/v1/mvt?code_insee=` (10 communes par appel) | JSON | 2 641 événements | non vérifiée | 200, 226 communes lues |
| Calendrier de circulation 2027 | Bison Futé | `https://www.bison-fute.gouv.fr/IMG/pdf/26306_Calendrier_2027_Bison_Fute_A3_-_v3-2.pdf` | PDF, affiche | national | non vérifiée | 200, 1,5 Mo ; prévisions non trouvées en données ouvertes |

Introuvable ce jour : aucun jeu de comptages publié par Perpignan Méditerranée Métropole sur data.gouv.fr. Les grands axes de l'agglomération (RD900, RD914, RD617, RD612A) sont dans le fichier du Département. Le catalogue transport.data.gouv.fr ne contient aucun jeu temps réel pour l'autoroute concédée A9. Le site de la préfecture coupait la connexion pendant l'étude ; il répond (200) au contrôle, sans avoir été dépouillé pour cette note.

### 2.2 Pièges relevés dans les fichiers

- **TMJA 2022 inutilisable sur l'A9.** Il donne 55 290 à 73 794 véhicules par jour, contre 41 694 à 49 623 en 2023. À l'échelle nationale, une section d'autoroute sur cinq y dépasse d'au moins 68 % sa valeur de 2023. Prendre 2019, 2023 ou 2024.
- **TMJA 2019 : le pourcentage de poids lourds change d'unité.** « 41 » sur la N116 veut dire 4,1 % (le fichier 2018 donne 4). Sur l'A9, « 23,2 » veut bien dire 23,2 %.
- **Comptages du Département : tous ne sont pas de l'année.** Sur les 416 sections du fichier 2024, 152 ont été mesurées en 2024 et 56 datent de 2014 à 2018. Afficher l'année de mesure.
- **Valeurs aberrantes dans le manuel 2025** : 7 080 véhicules par heure à 1 h du matin sur la RD81 à Torreilles, 70 par heure à Saint-Jean-Pla-de-Corts. À filtrer avant usage. La section Ille-Prades de la RD66 n'a pas de valeur 2025.
- **Total de circulation.** Le Département publie 3,02 milliards de kilomètres parcourus en 2025 sur ses routes (3,09 en 2024) [3]. En multipliant longueur et trafic dans le fichier SIG, on trouve 3,66 : écart non expliqué. Citer le chiffre publié.

### 2.3 Trafic mesuré sur les axes demandés

Véhicules par jour, deux sens. Départementales : 2025 [3]. A9 : 2024 [1]. N20, N22, N320 : 2019, dernière année ouverte [1].

| Axe | Point | Moyenne annuelle | Juillet-août | Poids lourds |
|---|---|---|---|---|
| A9 | limite de l'Aude à Perpignan-Nord | 50 393 | non publié | 22,9 % |
| A9 | Perpignan-Nord à Perpignan-Sud | 40 058 | non publié | 26,4 % |
| A9 | Perpignan-Sud au Boulou (ajout du contrôle, section oubliée [1]) | 43 456 | non publié | 26,5 % |
| A9 | Le Boulou à la frontière | 43 051 | non publié | 27,8 % |
| RD900 | pénétrante nord de Perpignan | **71 345** | 72 340 | 5,7 % |
| RD900 | Le Perthus, frontière | 7 873 | 9 542 | 7,8 % |
| RD66 (ex-RN116) | sortie de Perpignan | 29 200 | 33 096 | 3,7 % |
| RD66 | Ria, après Prades | 10 339 | 13 532 | 5,9 % |
| RD66 | Olette | 5 492 | 7 400 | 5,8 % |
| RD914 | Argelès nord | 36 219 | 49 797 | 3,3 % |
| RD914 | Argelès à Collioure | 25 055 | 39 861 | 3,0 % |
| RD914 | Port-Vendres à Banyuls | 7 460 | 10 961 | 4,2 % |
| RD115 | Céret | 16 718 | 17 941 | 3,0 % |
| RD115 | Arles-sur-Tech | 5 924 | 6 420 | 3,4 % |
| N20 | Porta à Latour-de-Carol | 3 775 | non publié | 9,3 % |
| N22 | vers le Pas de la Case | 6 978 | non publié | 2,5 % |
| N320 | col de Puymorens | 1 920 | non publié | 4,2 % |

Sur la côte, l'été double presque le trafic : le rapport entre la moyenne de juillet-août et celle du reste de l'année est de 1,8 entre Argelès et Collioure, 2,0 au Barcarès, 2,2 à Argelès-Plage.

### 2.4 Domicile-travail (INSEE, 2022) [6]

- 170 789 actifs occupés habitent le 66. **67 664 (39,6 %) travaillent dans leur commune.**
- **95 733 vont travailler dans une autre commune du 66**, dont 41 393 à Perpignan (43 474 en comptant les autres départements). Plus gros flux : Pia vers Perpignan (2 014), Saint-Estève (1 957), Cabestany (1 755), Toulouges (1 552), Le Soler (1 439).
- 7 392 travaillent hors du département : Aude 1 703, Hérault 963, Haute-Garonne 753, étranger 669. 3 926 y entrent, dont 1 535 de l'Aude.
- L'INSEE prévient : **sous 200 personnes, un flux n'est qu'un ordre de grandeur.** Sur 3 288 couples de communes du 66, 73 passent ce seuil ; ils portent 44 % des navetteurs.
- 81,6 % des actifs vont travailler en voiture, camion ou fourgonnette, 6,4 % à pied, 3,5 % en transport en commun (2023) [7].

### 2.5 Accidents corporels (BAAC) [5]

| Année | Accidents | Tués | Hospitalisés | Blessés légers | Dont Perpignan |
|---|---|---|---|---|---|
| 2023 | 378 | 34 | 165 | 327 | 174 |
| 2024 | 351 | 31 | 148 | 310 | 170 |
| 2025 | 439 | 29 | 170 | 390 | 222 |

En 2025 : 207 accidents sur routes départementales (17 mortels), 213 sur voies communales (10 mortels), 13 sur autoroute (2 mortels). Rapporté au kilométrage publié, cela fait 5,1 accidents pour 100 millions de kilomètres sur les départementales en 2024 et 6,9 en 2025 (essai maison).

Le producteur avertit que la catégorie « hospitalisé » n'est plus labellisée depuis 2019 et que les positions ne sont pas toutes précises. Le nom des routes n'est pas normalisé (« 900 », « R D 900 », « PENETRANTE NORD »).

### 2.6 Coupures habituelles : ce qui est documenté

| Axe | Trace trouvée |
|---|---|
| RN116 / RD66, vallée de la Têt | 16 mouvements de terrain citent la route, surtout à Canaveilles, Fontpédrouse et Thuès [8]. Exemple : « coupure totale de la RN116 » dans la nuit du 11 au 12 mai 2008, de 2 h à 5 h 30, pluies orageuses. Le Département parle d'« unique itinéraire » entre plaine et montagne [4] |
| RD115, Vallespir | **38 mouvements citent la route** (dont 5 sous son ancien nom N115), surtout à Prats-de-Mollo et au Tech [8]. C'est l'axe le plus cité du département |
| N320, Puymorens | effondrement d'un mur de soutènement, circulation alternée depuis le 18 mars 2026, toujours affichée le 29/12/2026 (flux Bison Futé) |
| RD914 et RD114, Côte Vermeille | deux chutes de blocs datées du 6 mars 2013, l'une sur la RD914 à Cerbère, l'autre sur la RD114 à Collioure [8] ; feux de la Côte Vermeille : voir `incendies-historiques.md` |
| A9 et Le Perthus | aucune source ouverte lue. Fermetures au vent, neige, stockage de poids lourds, barrages : **non vérifié** |

L'inventaire est incomplet : 136 événements sur 2 641 citent une route, et beaucoup n'ont pas de date. Il donne une liste d'endroits touchés, pas une fréquence.

## 3. Méthode

### 3.1 Plus court chemin, accès, isochrones

Dijkstra sur le réseau IGN, coût d'un tronçon : `t0 = longueur / vitesse`. Un isochrone est l'ensemble des nœuds dont le temps est sous le seuil. Une route coupée est une arête retirée. On compte trois choses : les habitants sans aucun trajet, ceux qui perdent plus de 5, 15 et 30 minutes, et le temps moyen pondéré par la population.

L'accès des secours se calcule de la caserne vers les habitants, celui de l'hôpital dans l'autre sens : les sens uniques changent le résultat.

### 3.2 Capacité d'une route

Formules de la méthode simplifiée de l'administration fédérale américaine (FHWA), qui reprend le Highway Capacity Manual [10]. VL est la vitesse libre en miles par heure, PL la part de poids lourds.

| Type | Capacité par sens | Application au 66 (essai maison) |
|---|---|---|
| Autoroute | `[2200 + 10 × (min(70, VL) − 50)] / (1 + PL)` par voie | A9, 3 voies, 23 à 28 % de poids lourds : 1 880 à 1 950 par voie, soit 5 600 à 5 900 véhicules par heure |
| 2 × 2 voies hors autoroute | `(1000 + 20 × VL) / (1 + PL × (E − 1))` par voie, 2 200 au plus avant correction ; E = 1,5 en ville ou en plaine, 2,5 en terrain vallonné, 4,5 en montagne | pénétrante nord : 2 140 par voie, 4 280 par sens |
| Route à deux voies, rase campagne, sans feu ni stop | **1 490 véhicules par heure et par sens** (précision du contrôle : le texte de la FHWA donne 1 450 ou 1 490 selon l'endroit) | RD66 en montagne, RD115, RD914 au sud ; trop optimiste en traversée de village |
| Carrefour à stop | 1 200 par heure (une voie), 1 500 au-delà | rues |
| Rue sans autre information | 800 par voie, valeur par défaut du logiciel SUMO [11] | rues |

Ce sont des valeurs américaines. Les guides français de capacité (Cerema, ex-Sétra) n'ont pas pu être ouverts : **non vérifié**. Les mesures locales donnent un contrôle, en 4.2.

### 3.3 Temps de parcours selon le débit (fonction BPR)

`t = t0 × [1 + α × (V / C)^β]`, avec V le débit et C la capacité. Valeurs d'origine : α = 0,15 et β = 4 [12]. Un relevé de la FHWA auprès de 18 agences donne des plages très larges [13] :

| Type | α | β |
|---|---|---|
| Autoroutes | 0,10 à 1,20 | 1,9 à 10 |
| Artères | 0,15 à 1,00 | 2,1 à 4,0 |

Effet du choix sur une artère (essai maison) :

| V / C | α 0,15, β 4 | α 1, β 4 | α 1, β 2,1 |
|---|---|---|---|
| 0,5 | 1,01 | 1,06 | 1,23 |
| 0,94 (pénétrante nord à l'heure la plus chargée) | 1,12 | 1,78 | 1,88 |
| 1,2 | 1,31 | 3,07 | 2,47 |

Sans vitesses mesurées dans le 66, rien ne permet de choisir une ligne : à l'heure de pointe, le temps ajouté va de 12 à 88 %. Au-delà de la capacité, BPR ne décrit plus la réalité, puisqu'une route ne laisse pas passer plus que C. Il faut alors une file d'attente : `file = demande cumulée − C × durée`. Longueur occupée : environ 118 véhicules par kilomètre et par voie à l'arrêt (190 par mile) [14].

### 3.4 Affecter le trafic au réseau

- Tout-ou-rien : chaque trajet prend le chemin le plus rapide. Rapide, faux dès que ça sature.
- Équilibre de l'usager : plus personne ne gagne à changer de route. On l'obtient par moyennes successives : `x(k+1) = x(k) + (y(k) − x(k)) / k`, où y est l'affectation tout-ou-rien avec les temps mis à jour par BPR.
- **Donnée obligatoire : une matrice origine-destination** par heure et par type de véhicule. Elle n'existe pas en accès libre pour le 66. La déduire des seuls comptages est un problème sous-déterminé : une infinité de matrices donnent les mêmes comptages [15].

### 3.5 De la journée à l'heure

- **Heure la plus chargée de l'année, 66, 2025** : elle vaut 11,4 % de la moyenne journalière sur les 50 postes à plus de 10 000 véhicules par jour (médiane), 13,6 % sur les 85 postes exploitables. Le sens le plus chargé porte 60 % du débit (essai maison sur [3]). Le manuel indique « J.O. », sans doute jours ouvrés : un dimanche d'août peut dépasser ce maximum.
- **Profil national d'un jour de semaine**, part des départs en voiture (conducteurs), essai maison sur [16] :

| Heure de départ | 6 h | 7 h | 8 h | 9 h | 12 h | 16 h | 17 h | 18 h | 19 h | 20 h | 22 h à 5 h |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Tous motifs | 2,1 % | 7,2 % | 8,7 % | 5,6 % | 6,7 % | 8,0 % | 10,1 % | 8,0 % | 5,3 % | 2,9 % | 4,0 % |
| Domicile vers travail | 11,9 % | 30,1 % | 20,9 % | 4,6 % | 3,1 % | 0,9 % | 0,5 % | 0,6 % | 0,4 % | 0,5 % | 8,9 % |

- **Occupation** : 1,24 personne de 6 ans ou plus par voiture en semaine [16].

### 3.6 Temps d'évacuation

`T ≥ délai d'alerte + délai de préparation + N / ΣC`, avec N le nombre de voitures et ΣC le débit total des sorties encore ouvertes. C'est un minimum : il suppose des sorties pleines du début à la fin et bien réparties.

- **Voitures** : dans le 66, 85,6 % des ménages ont au moins une voiture et 33,9 % en ont deux ou plus [7]. On en tire 0,41 voiture par habitant si chaque ménage équipé en prend une, 0,58 au minimum si toutes partent (essai maison).
- **Débit réel en évacuation : bien plus bas que la théorie.** Feu Kincade (Californie, 2019), autoroute : 1 275 véhicules par heure et par voie pendant l'évacuation, 1 341 en temps normal, **1 880 d'après le manuel américain** [17]. Pour les ouragans en Louisiane, la capacité baisse de 10 à 15 % [17]. Prendre 1 000 à 1 300 par voie.
- **Tout le monde ne part pas** : 50 à 80 % des habitants concernés ont suivi l'ordre lors du feu Kincade [17].
- **Intempéries** [18] : forte pluie, capacité réduite de 10 à 30 % et vitesse de 3 à 16 % ; neige forte, capacité réduite de 12 à 27 % et vitesse de 5 à 40 % ; mauvaise visibilité, capacité réduite de 12 %.
- **Route inondée** : une loi reliant hauteur d'eau et vitesse est publiée [19]. Seul le résumé a été lu, la formule reste **non vérifiée**. En attendant, garder le seuil de coupure de 30 cm de `methode-inondation.md`.

### 3.7 Tronçons critiques

- Intermédiarité (betweenness) : part des plus courts chemins qui passent par le tronçon. Pondérée par les déplacements, `C(e) = Σ q(o,d) × σ(o,d,e) / σ(o,d)` : c'est exactement le trafic d'une affectation tout-ou-rien. Algorithme de référence : Brandes, 2001 [20].
- Plus parlant pour une commune : retirer le corridor et mesurer `Δ = Σ population × (temps après − temps avant)`, plus les habitants isolés.
- Publier par corridor (« la vallée de la Têt entre Prades et Mont-Louis »), jamais par ouvrage.

## 4. Cas de validation

### 4.1 Deux sources de comptage se confirment

| RD66 / N116 | Ministère, 2019 | Département, 2025 |
|---|---|---|
| sortie de Perpignan | 29 903 | 29 200 |
| Millas | 15 726 | 17 629 |
| Olette | 5 235 | 5 492 |
| Bourg-Madame | 3 579 | 3 425 |

Écarts de 2 à 12 % sur six ans : les deux séries sont compatibles.

### 4.2 Les capacités tiennent face aux maximums mesurés

Pénétrante nord : 4 017 véhicules dans l'heure la plus chargée, dans un sens, pour 4 280 calculés (94 %). RD11 de Canet à Saint-Nazaire, route à deux voies : 1 404 pour 1 490 (94 %). Les formules américaines donnent donc un plafond plausible ici. Deux points ne suffisent pas à les caler.

### 4.3 Temps de parcours : l'outil actuel contre le service de l'IGN

| Trajet avec Perpignan | Outil actuel | IGN |
|---|---|---|
| Prades | 64 min | 54 min |
| Mont-Louis | 108 min | 95 min |
| Font-Romeu | 121 min | 107 min |
| Banyuls-sur-Mer | 45 min | 48 min |
| Prats-de-Mollo | 87 min | 90 min |
| Le Boulou | 31 min | 35 min |

Écart de -11 à +19 % ; l'outil est trop lent dans la vallée de la Têt. Les points de départ diffèrent un peu (mairie contre centre). La BD TOPO donne une vitesse moyenne par tronçon (75 km/h sur un tronçon de la RD66 à Olette) : l'utiliser à la place du « 65 ou 85 % de la limite ».

### 4.4 Affecter le domicile-travail ne redonne pas le trafic

Essai maison : 95 733 navetteurs, 81,6 % en voiture, aller et retour, soit 156 237 trajets par jour, trajet moyen de 15,3 km, affectés au plus court chemin et comparés à 369 compteurs.

| Mesure | Avec A9 | Sans A9 |
|---|---|---|
| Part du trafic compté expliquée | 21 % | 22 % |
| Corrélation R² | 0,61 | 0,64 |
| Erreur quadratique après un coefficient unique (4,7 et 4,6) | 153 % | 139 % |
| idem, postes à plus de 10 000 véhicules par jour | 90 % | 82 % |
| Compteurs à un facteur 2 près | 157 sur 369 | 155 sur 369 |

La part de 22 % est cohérente avec l'enquête nationale : le domicile-travail fait 23 % des trajets des conducteurs en semaine et 29 % de leurs kilomètres [16]. Il manque donc les trois quarts du trafic : achats, loisirs, tourisme, poids lourds, transit. À titre de repère, les exemples de tolérance cités par la FHWA vont de ± 6 à ± 25 % sur le total par type de route [13]. On en est loin.

### 4.5 Coupures d'essai (essai maison, réseau limité au 66, route libre)

| Corridor coupé | Effet sur l'accès à Perpignan |
|---|---|
| RD66 près d'Olette | 15 000 habitants perdent plus de 30 min. Font-Romeu passe de 121 à 202 min par les petites routes du 66. **Le vrai détour passe par l'Aude** : 152 min jusqu'à Mont-Louis par Axat et la RD118, contre 95 (IGN) |
| RD914 seule, entre Argelès et Collioure | 4 min au plus : la RD114 absorbe le détour en distance, sans compter les bouchons |
| RD914 et RD114 ensemble | 12 500 habitants perdent 15 à 21 min, par l'intérieur |
| RD115 en amont d'Arles-sur-Tech | 2 900 habitants perdent plus de 5 min, 18 min au plus, par des routes de montagne |

Ces détours supposent que les petites routes sont ouvertes et praticables. Pendant une crue ou un feu, c'est peu probable.

### 4.6 Évacuation : deux ordres de grandeur

- **Plage de Canet un jour d'août.** 27 550 usagers (estimation haute, `tsunami.md`), 2 à 3 personnes par voiture (hypothèse) : 9 200 à 13 800 voitures. Somme des maximums horaires mesurés vers l'extérieur sur RD617, RD81, RD81A et RD11 : 5 510 par heure. Il faut **au moins 1 h 40 à 2 h 30**, sans compter les parkings, quand la vague peut arriver en 13 à 80 minutes. L'évacuation se fait à pied.
- **Banyuls et Cerbère hors saison.** 5 705 habitants, 2 400 à 3 300 voitures, une route vers le nord. Au maximum mesuré (657 par heure) : 3 h 40 à 5 h. À 1 275 par heure : 1 h 50 à 2 h 40. L'écart montre l'incertitude réelle.

### 4.7 À faire

1. Demander au Département les comptages jour par jour pendant une fermeture datée de la RD66, avec ceux des RD118 et RD117. On mesurera le vrai report de trafic. C'est le seul test qui vaille pour la partie bouchons.
2. Demander à Perpignan Méditerranée Métropole et à la Région leurs matrices de déplacements, si elles existent (non vérifié).
3. Relever des temps de parcours réels sur dix trajets, en août et en novembre, pour caler BPR.

## 5. Limites et ce qu'il ne faut pas affirmer

- **« Voici le trafic en ce moment »** : aucune donnée temps réel ouverte dans le 66.
- **« Cette coupure créera un bouchon de tant de kilomètres »** : impossible sans matrice origine-destination ni calage.
- **« La commune sera évacuée en 2 h 15 »** : donner une fourchette, et dire que c'est un minimum.
- **« Tel tronçon coupe tant de fois par an »** : l'inventaire des mouvements de terrain n'est pas une statistique.
- **« Carrefour dangereux »** à partir de quelques accidents : effectifs trop faibles, positions imprécises. Regrouper au moins cinq ans et rapporter au trafic.
- La base INSEE du domicile-travail ne contient ni touristes, ni poids lourds, ni jours d'absence, ni heure de départ. Elle n'est pas une matrice de trafic.
- Le réseau de l'outil s'arrête au département. Tout détour par l'Aude, l'Ariège, l'Andorre ou l'Espagne est absent, ce qui exagère l'isolement de la Cerdagne et du Capcir.
- L'A9 est à péage : un plus court chemin en temps y envoie trop de monde. Prévoir un coût de péage.
- Les vitesses à route libre sont optimistes en pleine crise.

### À corriger dans l'outil actuel

- **Rattachement au réseau.** `creeProche` (`risques/src/calcul/reseau.js`) prend le nœud le plus proche sans vérifier qu'on peut y entrer et en sortir. 2 085 nœuds sur 102 479 sont dans ce cas. Dans notre essai, avec une mairie par commune, ce seul défaut faisait perdre 43 % des trajets. Il faut se limiter à la composante fortement connexe (100 394 nœuds).
- **Comptage silencieux.** La fonction `acces` ignore les habitants déjà inaccessibles avant la coupure, sans le dire. Afficher leur nombre.
- **Réseau élargi.** Ajouter une bande de réseau hors département (RD118 vers Axat, RD117 vers Quillan, N20 vers Ax-les-Thermes, N260 côté Espagne).

## 6. Cas d'usage

1. **Exercice de plan communal de sauvegarde** : si la vallée est coupée ici, qui perd l'accès à l'hôpital ou à la caserne, par où passer, en combien de temps à route libre.
2. **Partir en voiture ou à pied** : comparer le temps minimal d'évacuation au délai du danger (tsunami, feu, crue) et montrer l'effet d'un ordre donné une heure plus tôt.
3. **Hiver ou été** : rejouer le même événement avec le trafic mesuré de février et d'août, surtout sur la côte.
4. **Préparer une demande de données** : montrer aux gestionnaires de routes ce que l'outil fait déjà et ce que leurs comptages journaliers ou leurs matrices permettraient.

## 7. Sources

Données et textes officiels, ouverts le 29/12/2026 :

- [1] Trafic moyen journalier annuel, réseau national : https://www.data.gouv.fr/datasets/trafic-moyen-journalier-annuel-sur-le-reseau-routier-national
- [2] Comptages du Département, 2024 : https://www.data.gouv.fr/datasets/donnees-sig-de-comptages-routiers-sur-la-voirie-departementale-des-pyrenees-orientales-en-2024
- [3] Manuel de comptage 2025, Département 66 : https://www.ledepartement66.fr/media/2026/12/Manuel-de-comptage-2025_compressed.pdf (page d'accueil : https://www.ledepartement66.fr/le-comptage-routier/)
- [4] Transfert de la RN116, arrêté préfectoral du 28 avril 2023, cité par le Département : https://www.ledepartement66.fr/rn-116-travaux-damenagements-sur-les-communes-de-bouleternere-rodes-et-vinca/
- [5] Accidents corporels, 2005 à 2025, et description des bases : https://www.data.gouv.fr/datasets/bases-de-donnees-annuelles-des-accidents-corporels-de-la-circulation-routiere-annees-de-2005-a-2025
- [6] INSEE, mobilités professionnelles 2022 : https://www.insee.fr/fr/statistiques/8582949
- [7] INSEE, dossier complet du département 66, recensement 2023 : https://www.insee.fr/fr/statistiques/2011101?geo=DEP-66
- [8] Géorisques, mouvements de terrain : https://www.georisques.gouv.fr/api/v1/mvt
- [9] IGN, service de navigation : https://data.geopf.fr/navigation/getcapabilities
- Bison Futé, données ouvertes : https://transport.data.gouv.fr/datasets/evenements-routiers-sur-le-reseau-routier-national-non-concede et https://transport.data.gouv.fr/datasets/etat-de-circulation-en-temps-reel-sur-le-reseau-national-routier-non-concede
- Conditions d'usage d'Inforoute 66 : https://www.inforoute66.fr/mentions-legales.php

Méthode :

- [10] FHWA, Simplified Highway Capacity Calculation Method, 2017-2018 (reprend HCM et NCHRP 825) : https://www.fhwa.dot.gov/policyinformation/pubs/pl18003/hpms_cap.pdf
- [11] SUMO, documentation de marouter : https://raw.githubusercontent.com/eclipse-sumo/sumo/main/docs/web/docs/marouter.md
- [12] Formule BPR avec 0,15 et 4 : https://en.wikipedia.org/wiki/Route_assignment (source secondaire ; le manuel de 1964 n'a pas été lu)
- [13] FHWA, Travel Model Validation and Reasonableness Checking Manual, 2010, chapitre 9, tableaux 9.2 et 9.3 : https://www.fhwa.dot.gov/planning/tmip/publications/other_reports/validation_and_reasonableness_2010/ch09.cfm
- [14] FHWA-HOP-08-054, section 4 : https://ops.fhwa.dot.gov/publications/fhwahop08054/sect4.htm
- [15] Estimation de matrices origine-destination, résumés lus : https://doi.org/10.48550/arxiv.2310.05753 et https://liu.diva-portal.org/smash/get/diva2:23558/FULLTEXT01
- [16] SDES et INSEE, enquête mobilité des personnes 2019 : https://www.statistiques.developpement-durable.gouv.fr/resultats-detailles-de-lenquete-mobilite-des-personnes-de-2019
- [17] Traffic dynamics during the 2019 Kincade wildfire evacuation, 2023, texte lu : https://nrc-publications.canada.ca/eng/view/ft/?id=553e2166-96a0-4a8f-98d6-dee7d31b0757
- [18] FHWA, effets de la météo sur les routes : https://ops.fhwa.dot.gov/weather/q1_roadimpact.htm
- [19] The impact of flooding on road transport, 2017, résumé seulement : https://doi.org/10.1016/j.trd.2017.06.020
- [20] A faster algorithm for betweenness centrality, 2001, référence vérifiée, texte non lu : https://doi.org/10.1080/0022250x.2001.9990249

Accès refusés ou en panne : NRC américaine (guide des temps d'évacuation NUREG/CR-7002, 403), NCHRP 716 (403 ou sans réponse), Légifrance (403), préfecture 66 (connexion coupée à l'étude, 200 au contrôle), documents techniques Sétra et Cerema (page d'accueil renvoyée à la place du document).

Reproduire l'essai 4.4 : flux INSEE entre communes du 66, multipliés par 0,816, mairie de chaque commune rattachée au nœud le plus proche de la composante fortement connexe, plus court chemin avec les vitesses de `reseau.js`, aller et retour affectés séparément, somme des deux chaussées à chaque compteur.
