# Réseaux et effets en cascade dans les Pyrénées-Orientales : ce qu'on peut montrer, et ce qu'il faut taire

Étude du 29/12/2026. Les accès marqués d'un code HTTP ont été interrogés ce jour-là depuis le serveur, sans compte. « Notre calcul » : chiffre produit ici à partir des données citées, à refaire avant toute publication. « Non vérifié » : source pas ouverte. Le quota de recherche web était épuisé : tout vient de sources ouvertes directement, donc un retour d'expérience local a pu nous échapper.

Notes voisines : `inondation-officiel` (zones TRI), `population-enjeux` (habitants), `canicule-secheresse-eau` (coupure d'eau, § 3.7), `industriel-tmd` (canalisations), `routes-trafic`.

## 1. Verdict de faisabilité

**« Poste de quartier inondé = quartier sans courant » : faisable et crédible, en fourchette et par commune.** Le guide du CEPRI, destiné aux collectivités, l'écrit ainsi : « Si le poste DP est submergé, tout le quartier sera privé d'électricité, qu'il soit sous l'eau ou non » [1, p. 56] (poste DP : poste de distribution publique, le transformateur de quartier). Une étude publiée sur Barcelone emploie la même méthode [2]. Les données ouvertes du 66 permettent de suivre la ligne basse tension du poste jusqu'à la maison pour 96 % des habitants (§ 4.1).

| Question | Réponse | Affichage conseillé |
|---|---|---|
| Combien d'habitants sans courant autour d'une zone inondée ? | oui, en fourchette | total par commune |
| Quelle rue perd le courant ? | partiel, déplacer la zone de 25 m change beaucoup le résultat | non affiché |
| Panne d'un grand poste ou d'une ligne à haute tension | **non** : les raccordements réels ne sont pas publics et les exploitants ont retiré les positions | scénario saisi par l'exploitant |
| Stations d'épuration en zone inondable | oui, pour le compte | nombre et part de capacité |
| Antennes mobiles | partiel : la position est connue, pas l'autonomie ni le secours entre antennes | nombre de sites exposés |
| Eau potable | partiel : on sait quel réseau dessert quelle commune, pas où passent les pompes | scénario choisi par l'utilisateur |
| Gaz, rail, déchets | carte d'exposition seulement | sans cascade calculée |
| Heure de retour du courant | **non** | repères historiques |

**Trois règles avant de coder**

1. **Ne jamais afficher ni livrer au navigateur la liste des ouvrages exposés.** RTE a retiré ses coordonnées « pour des raisons de sécurité publique », EDF a vidé son jeu des postes sources pour le même motif (§ 5.1). La page publique donne des totaux.
2. **Toujours donner deux bornes.** Selon la hauteur d'eau à laquelle un poste s'arrête, le total va de 21 200 à 95 100 habitants pour la crue moyenne (§ 4.2).
3. **Écrire que la borne haute n'est pas un maximum.** Le calcul s'arrête aux postes de quartier. Il ignore les pannes de moyenne et de haute tension, qui peuvent toucher bien plus de monde. **Corrigé au contrôle** : il ignore aussi les maisons au sec d'un quartier en partie inondé dont le poste est au sec. Or le CEPRI écrit que la coupure de sécurité « impactera tout le quartier si aucune possibilité de segmentation n'a été envisagée » [1, p. 56]. « Borne haute » veut donc dire « estimation haute de notre calcul ».

## 2. Données

### 2.1 Électricité

| Nom | Producteur | Accès exact | Format | Résolution | Couverture 66, date | Licence | Test du 29/12/2026 |
|---|---|---|---|---|---|---|---|
| **Postes HTA/BT** (transformateurs de quartier) | Enedis | `https://opendata.enedis.fr/data-fair/api/v1/datasets/poste-electrique/lines?code_departement_eq=66&size=10000` | JSON, 1,1 Mo | point, précision « purement indicative » | 6 485 postes, 225 communes ; 03/07/2026 | Licence Ouverte 2.0 | 200, lu en entier |
| **Idem, tous distributeurs** | Agence ORE | `https://opendata.agenceore.fr/data-fair/api/v1/datasets/postes-de-distribution-publique-postes-htabt/lines?code_departement_eq=66` | JSON | point | 6 444 postes, dont 18 de trois régies ; 31/07/2026 | Licence Ouverte 2.0 | 200 |
| **Lignes moyenne tension** (HTA) | Enedis | même adresse, jeux `reseau-hta` et `reseau-souterrain-hta` | JSON, 5 Mo | segments | 4 685 aériens, 16 995 souterrains ; 03/07/2026 | Licence Ouverte 2.0 | 200, lus en entier |
| **Lignes basse tension** (BT) | Enedis | jeux `reseau-bt` et `reseau-souterrain-bt` | JSON | segments | 31 896 aériens, 82 540 souterrains ; 07/2026 | Licence Ouverte 2.0 | 200, lus en entier |
| Poteaux | Enedis | jeu `position-geographique-des-poteaux-hta-et-bt` | JSON | point | 51 948 | **ODbL** (partage à l'identique) | 200, compté |
| Longueurs et nombre de postes | Enedis | jeu `donnees-relatives-aux-lignes-et-aux-postes` | JSON | département | 2025 : 4 132 km de HTA dont 1 419 aériens, 5 926 km de BT, 5 383 postes | Licence Ouverte 2.0 | 200 |
| Continuité d'alimentation | Enedis | jeu `indicateur-continuite-dalimentation` | JSON | département | part des clients hors seuils : 3,30 % en 2010, 2,32 % en 2017, 0,58 % en 2024 | Licence Ouverte 2.0 | 200 |
| **Qui distribue quoi** | Agence ORE | jeu `distributeurs-denergie-par-commune`, `code_dept_eq=66` | JSON | commune | Enedis 221 communes, 5 régies municipales ; gaz GRDF : 51 communes | Licence Ouverte 2.0 | 200 |
| Sites de transport | RTE, portail ODRÉ | `https://odre.opendatasoft.com/api/explore/v2.1/catalog/datasets/postes-electriques-rte/records?where=departement%3D%22Pyr%C3%A9n%C3%A9es-Orientales%22` | JSON | **nom et tension, sans position** | 34 postes et 5 piquages ; 16/06/2026 | Licence Ouverte 2.0 | 200 |
| Lignes de transport | RTE | jeu `lignes-aeriennes-rte-nv` | JSON | **sans tracé** | national | Licence Ouverte 2.0 | 200 |
| Postes sources | EDF, par l'Agence ORE | jeu `postes-sources` | fiche seule | aucune | aucune | - | 200, **jeu vidé** : « mises à jour afin de renforcer la sécurité publique » |
| Lignes et postes, version IGN | IGN, BD TOPO | `https://data.geopf.fr/wfs/ows`, couches `BDTOPO_V3:ligne_electrique`, `poste_de_transformation` | GeoJSON | tracé | 85 lignes (589 km), 34 postes | Licence Ouverte 2.0 | 200. **À ne pas afficher** (§ 5.1) |

Pièges constatés :

- **L'ancienne adresse Enedis est morte.** `data.enedis.fr/api/explore/v2.1` renvoie 404 ou 410 : le portail a changé d'outil. Même chose à l'Agence ORE.
- **Deux communes sans postes de leur régie** : Prats-de-Mollo-la-Preste (1 099 habitants, aucun poste) et Saint-Laurent-de-Cerdans (1 045, six postes Enedis seulement). La Cabanasse, Fontpédrouse et Mont-Louis sont dans le jeu de l'Agence ORE.
- **6 485 points pour 5 383 postes officiels.** L'écart (1 102) ressemble au nombre de postes sans habitant autour (1 147, notre calcul) : sans doute les postes privés d'entreprises, non distingués dans le fichier. À confirmer auprès d'Enedis.
- Enedis exclut toute garantie de fiabilité, et ces plans ne remplacent pas une déclaration de travaux (DT-DICT).

### 2.2 Eau, télécoms, gaz, rail, déchets

| Nom | Producteur | Accès exact | Format | Résolution | Contenu pour le 66, date | Licence | Test du 29/12/2026 |
|---|---|---|---|---|---|---|---|
| **Stations d'épuration** | Sandre (système d'information sur l'eau) | WFS `https://services.sandre.eaufrance.fr/geo/odp`, couche `sa:SysTraitementEauxUsees_FXX`, `BBOX=42.3,1.7,42.95,3.25,urn:ogc:def:crs:EPSG::4326` | GML, 1,2 Mo | point | 181 stations, 1 165 673 équivalents-habitants, 63 de 2 000 EH et plus ; 07/2025 | service : « accès libre », sans condition ; site Sandre : Licence Ouverte 2.0 | 200, lu |
| Stations d'épuration du TRI | DREAL, Géorisques | WFS `https://www.georisques.gouv.fr/services`, couche `ms:ENJEUX_STEP_FXX` | GeoJSON | point | 28 stations ; import de 2013 | Licence Ouverte | 200. La couche voisine `ENJEUX_RESEAUX_FXX` ne contient que des routes |
| **Réseaux d'eau potable par commune** | Ministère de la Santé, Hub'Eau | `https://hubeau.eaufrance.fr/api/v1/qualite_eau_potable/communes_udi?code_commune=66038&annee=2026` | JSON | réseau | 261 réseaux (note `canicule-secheresse-eau`) | Licence Ouverte | 200 |
| Services d'eau (SISPEA) | OFB | `https://www.services.eaufrance.fr/documents/openData/SISPEA_FR_2024_AEP.zip` | XLS | service | 176 services ; l'API Hub'Eau est arrêtée (410) | Licence Ouverte 2.0 | testé dans la même note |
| Captages d'eau potable | BNPE, Hub'Eau | `https://hubeau.eaufrance.fr/api/v1/prelevements/referentiel/ouvrages?code_departement=66` | JSON | **centre de la commune** | 328 captages, 44,2 Mm³ en 2024, **tous** ramenés au centre de leur commune | Licence Ouverte | 200 |
| **Sites mobiles** | Arcep, « Mon réseau mobile » | `https://data.arcep.fr/mobile/sites/last/2026_T3_sites_Metropole.csv` (redirection à suivre) | CSV | point | 1 079 sites opérateurs, 774 positions distinctes, 567 à 648 lieux si l'on regroupe à 20 ou 10 m (corrigé au contrôle ; « 624 » dépendait d'une règle non écrite) ; 698 en 5G ; 3e trimestre 2026 | Licence Ouverte | 200, filtré au fil de l'eau |
| Toutes installations radio de plus de 5 W | ANFR | `https://static.data.gouv.fr/resources/donnees-sur-les-installations-radioelectriques-de-plus-de-5-watts-1/f4d6bd69-9cef-497f-9440-9d18ff4288b2/20261206-083005/20261130-export-etalab-data.zip` | ZIP, 65 Mo | point | hors Défense, Intérieur et Aviation civile ; 12/2026 | Licence Ouverte 2.0 | fiche lue, archive non téléchargée (trop grosse) |
| **Gaz de ville** | GRDF | `https://opendata.grdf.fr/api/explore/v2.1/catalog/datasets/cartographie-du-reseau-grdf-en-service/records?where=code_departement_administratif%3D%2266%22` | JSON | segments, « à titre indicatif » | 27 699 tronçons ; 24/03/2025 | Licence Ouverte | 200 |
| Gaz, transport | Teréga, portail ODRÉ | jeu `terega-trace-du-reseau`, `where=in_bbox(geo_shape,42.33,1.72,42.92,3.18)` | JSON | environ 250 m | 32 objets dans le rectangle ; mise à jour 2023 | Licence Ouverte 2.0 | 200 ; rien chez NaTran |
| **Rail** : lignes, gares, passages à niveau, électrification | SNCF Réseau | `https://ressources.data.sncf.com/api/explore/v2.1/catalog/datasets/` puis `formes-des-lignes-du-rfn`, `liste-des-gares`, `liste-des-passages-a-niveau`, `liste-des-lignes-electrifiees` | JSON | ligne, point | 60 gares et haltes (certaines sans voyageurs), 175 passages à niveau ; lignes en 1 500 V, 25 000 V et 850 V | **ODbL** | 200 |
| Déchèteries | ADEME, SINOE | `https://data.ademe.fr/data-fair/api/v1/datasets/sinoe-(r)-annuaire-des-decheteries-dma/lines?C_DEPT_eq=66` | JSON | point | 36 en 2026 (42 dans la BD TOPO) | Licence Ouverte 2.0 | 200 |
| Ouvrages d'eau et réservoirs | IGN, BD TOPO | couches `BDTOPO_V3:zone_d_activite_ou_d_interet`, `reservoir` | GeoJSON | polygone | 183 stations d'épuration, 146 stations de pompage, 10 usines d'eau potable | Licence Ouverte 2.0 | 200. **À ne pas afficher**, sauf l'épuration |

### 2.3 Ce qui n'existe pas en données ouvertes

- Schéma d'exploitation de la moyenne tension : quel grand poste alimente quel quartier, où sont les coupures normalement ouvertes, quels secours sont possibles.
- Équipement des postes : hauteur du matériel, poste enterré ou surélevé.
- Autonomie des antennes et des centraux, groupes électrogènes, durée utile des réservoirs.
- Coupures en cours ou passées par commune. Enedis a une page d'information (`https://www.enedis.fr/panne-interruption`, 200), aucun jeu équivalent n'a été repéré dans son catalogue de 375 jeux.
- Usine d'incinération : aucune réponse pour le 66 dans l'annuaire ADEME testé (2016), requête non concluante. Voir les installations classées (note `industriel-tmd`).

## 3. Méthode

### 3.1 Le calcul électrique, en quatre étapes

**Étape 1. Rattacher chaque bâtiment à un poste.** On soude les bouts des segments BT distants de moins de 2 m, on raccorde au poste les bouts situés à moins de 12 m, puis on cherche le poste le plus proche le long de la ligne (algorithme de Dijkstra). Le bâtiment rejoint la ligne la plus proche, à 60 m au plus. À défaut, on prend le poste le plus proche à vol d'oiseau, comme les polygones de Thiessen de l'étude de Barcelone [2]. Les seuils de 2, 12 et 60 m sont nos choix.

**Étape 2. Lire la hauteur d'eau au poste**, dans la carte officielle ou dans la simulation.

**Étape 3. Décider si le poste s'arrête.** Les sources ne s'accordent pas sur le seuil :

| Source | Seuil ou courbe | Portée |
|---|---|---|
| Étude Barcelone et Bristol, 2020 [2] | **10 cm** retenus comme seuil, car « un poste peut tomber en panne à très faible hauteur d'eau » d'après les salariés des exploitants | postes HTA/BT européens |
| Même étude, courbe tirée de l'agence américaine FEMA | moins de 5 % de pannes à 1 m, la moitié vers 1,5 m, toutes vers 2,1 m (lu sur la figure 5) | matériel américain, réserve faite par les auteurs |
| Même étude, courbe pessimiste | environ 27 % à 1 m, la moitié vers 1,5 m, toutes vers 2,6 m (idem) | test de sensibilité |
| FEMA 2013, cité par Nirandjan et al. 2024 [3] | appareillage placé à 0,91 m du sol ; dégâts de la salle de commande dès le début, maximum à 2,13 m | grands postes |
| CEPRI [1, p. 56] | coupure **préventive** : si une partie du quartier est submergée, il faut y couper le courant, et cela touche **tout le quartier** si le réseau n'y est pas segmenté (corrigé au contrôle) | pratique française |

Règle proposée :

- **borne haute** : tout poste touché par l'eau s'arrête, et tout bâtiment dans l'eau est coupé par sécurité. Pour suivre vraiment le CEPRI, ajouter une variante « quartier non segmenté » : tous les habitants d'un poste au sec dont au moins un bâtiment est dans l'eau. Cette variante n'est pas calculée au § 4.2 ;
- **borne basse** : seuls les postes sous 1 m d'eau ou plus s'arrêtent.

La carte officielle ne distingue pas 10 cm dans sa classe « 0 à 0,5 m », ce qui grossit un peu la borne haute ; l'oubli des quartiers non segmentés la réduit. Le sens de l'écart total n'est pas connu (corrigé au contrôle).

**Étape 4. Compter.**

`P_zone = Σ habitants des bâtiments dans l'eau`

`P_hors = Σ habitants des bâtiments au sec dont le poste est dans l'eau`

`borne haute = P_zone + P_hors`

`borne basse = Σ habitants, dans l'eau ou au sec, dont le poste est sous 1 m ou plus`

`P_hors` apporte l'information nouvelle : ce sont des gens qui se croient à l'abri.

### 3.2 De l'électricité vers les autres réseaux

Le CEPRI distingue la dépendance de fonctionnement (une pompe a besoin de courant) et la dépendance de lieu (une route arrachée emporte le câble) [1, p. 16]. L'outil ne calcule que la première, en un pas, sans boucle :

| Si le courant manque | Conséquence | Ce que l'outil peut dire | Ce qu'il doit demander |
|---|---|---|---|
| Antenne mobile | arrêt après épuisement des batteries | nombre de sites dans l'eau ou reliés à un poste dans l'eau | autonomie, groupe de secours. Aucune durée française n'a pu être vérifiée |
| Box et fibre | coupure immédiate chez l'usager sans courant [1, p. 52] | habitants sans courant = habitants sans box | - |
| Station d'épuration, relevage | rejets d'eaux non traitées, refoulement | nombre de stations et part de capacité | groupe électrogène, by-pass |
| Eau potable | plus de pompage, puis réservoir vide | réseau et communes concernés | heures d'autonomie des réservoirs (§ 3.7 de `canicule-secheresse-eau`) |
| Rail | arrêt des trains électriques | lignes électrifiées dans la zone | alimentation des lignes, à SNCF Réseau |
| Gaz | coupure volontaire de la basse pression en zone inondée [1, p. 56] | communes desservies | exploitant |

L'autonomie s'entre en heures par l'utilisateur, avec la mention « valeur saisie ». Une part des installations « n'ont que quelques heures d'autonomie (quand elles en ont) » [1, p. 12].

### 3.3 Combien de temps sans courant ?

Aucune formule. Trois repères observés :

- **Tempêtes de vent en France**, d'après les communiqués d'Enedis compilés par Infos-Réseaux [4] (notre calcul). Il reste coupé, par rapport au pic : 39 % des foyers après 12 h (médiane de 13 tempêtes, de 13 à 78 %), 21 % après 24 h (9 tempêtes, de 5 à 52 %), 7 % après 48 h (4 tempêtes, de 5 à 23 %).
- **Postes de quartier inondés mais arrêtés à temps** : « quelques jours », le temps de nettoyer et de remonter. Un équipement endommagé demande davantage, et l'accès peut manquer [1, p. 9-10].
- **Crue destructrice de juillet 2021** [5] : en Allemagne, environ 200 000 personnes coupées, la moitié rétablie en deux jours, l'essentiel en huit semaines. En Belgique, 41 500 personnes et environ trois semaines.

### 3.4 Vent, neige et feu

Pas de carte de panne. Un indicateur simple existe : la part aérienne de la moyenne tension par commune (notre calcul). Elle vaut 34 % pour le département, 44 % pour la commune médiane, et dépasse 50 % dans 104 communes sur 225. Canohès : 18 %. C'est une sensibilité au vent, à la neige et aux chutes d'arbres, jamais une prévision de coupure.

## 4. Cas de validation

### 4.1 Le rattachement au poste (fait, notre calcul)

- **Le réseau ouvert est presque complet.** Il compte 4 034 km de HTA pour 4 132 annoncés (98 %) et 5 682 km de BT pour 5 926 (96 %).
- **Suivi de la ligne** : 96,3 % des habitants sont rattachés. Pour 76,6 %, le tronçon ne touche qu'un seul poste ; pour les autres, plusieurs postes se partagent le tronçon et le choix est moins sûr.
- **Poste le plus proche contre poste suivi** : même réponse pour 74 % des habitants. Le choix diffère donc pour un habitant sur quatre. Les totaux, eux, restent proches pour les trois crues : moins de 3 % d'écart sur les habitants sans courant, moins de 8 % sur ceux qui sont au sec. La méthode simple suffit pour un total, pas pour une rue.
- Distance au poste, à vol d'oiseau : 89 m pour l'habitant médian, 164 m pour 90 % d'entre eux.

### 4.2 Ce que donne le calcul sur les cartes de l'État (notre calcul)

Carte du TRI lue sur la grille de 25 m de l'outil, population de l'outil actuel.

| Scénario officiel | Postes dans l'eau, dont 1 m et plus | Habitants en zone | Au sec mais poste dans l'eau | Borne basse | Borne haute |
|---|---|---|---|---|---|
| Crue fréquente | 585, dont 81 | 36 000 | 9 800 | 2 500 | 45 800 |
| Crue moyenne | 847, dont 256 | 77 200 | 17 900 | 21 200 | 95 100 |
| Crue rare | 1 172, dont 635 | 116 000 | 11 500 | 61 200 | 127 600 |
| Mer, moyen | 177, dont 6 | 9 700 | 4 500 | 200 | 14 200 |
| Mer, rare | 405, dont 117 | 27 100 | 4 500 | 6 300 | 31 600 |

**Test de fragilité.** On rétrécit puis on élargit la zone d'une case (25 m) avant de lire la hauteur au poste. Les habitants « au sec mais coupés » passent alors, pour la crue moyenne, de 17 900 à **5 300 ou 35 900**. Pour la crue fréquente : de 2 900 à 19 400. La carte est au 1/25 000 et la position des postes n'est pas garantie : ce chiffre est un ordre de grandeur.

**Écart avec la note `population-enjeux`** : elle trouve 98 857 habitants en crue rare, l'État 99 254, ce tableau 116 000. Le calcul ci-dessus garde la répartition actuelle de l'outil, dont les défauts sont décrits dans cette note, et superpose les cartes de 2014 et 2021. Corriger les deux avant de publier un total.

**Comparaison extérieure.** Pour une crue centennale de la Seine, l'OCDE estime la surface touchée par la coupure à presque 1,5 fois la surface inondée [1, p. 8]. Ici, la borne haute vaut 1,1 à 1,3 fois les habitants en zone pour les crues. Les deux rapports ne mesurent pas la même chose (surface, habitants), mais l'ordre est cohérent, et notre calcul ignore les grands postes.

### 4.3 Stations d'épuration et antennes (fait)

- Crue moyenne : 18 stations sur 181 dans la zone, 16 % de la capacité. Crue rare : 20 stations, 18 %. Le TRI ne couvre que 51 communes : ailleurs, « zéro » veut dire « pas étudié ».
- Contrôle avec la liste officielle du TRI (28 stations, import 2013) : 22 se retrouvent dans la base actuelle, dont 19 à moins de 2 m et 3 déplacées de 93 à 939 m. Sur nos 17 stations de 2 000 EH et plus en zone rare (mer comprise), 12 figurent dans la liste officielle et 5 n'y sont pas. La liste de 2013 est à remettre à jour avant de s'en servir.
- Antennes, crue moyenne : 134 sites opérateurs dans l'eau et 30 au sec reliés à un poste dans l'eau, sur 1 079. Un site dans l'eau n'est pas forcément arrêté, et les voisins reprennent une partie du trafic jusqu'à saturation [1, p. 54].

### 4.4 Un vrai réseau ne se devine pas (test négatif utile)

La moyenne tension ouverte forme **un seul bloc** : à 5 m de tolérance, 100 % des kilomètres et 99,9 % des postes sont reliés entre eux. Les points normalement ouverts, qui séparent les circuits en exploitation, ne sont pas dans les données. On ne peut donc pas dire quel grand poste alimente quelle commune. Toute carte « si ce grand poste tombe, ces communes s'éteignent » serait inventée.

### 4.5 Événements réels à garder comme repères

| Événement | Fait établi | Ce qu'il apprend |
|---|---|---|
| Nîmes, 1988 [1, p. 7] | 40 000 foyers sans électricité 1 jour ; 65 000 lignes téléphoniques coupées ; la moitié des habitants sans eau potable 4 jours | l'eau peut manquer plus longtemps que le courant |
| Royaume-Uni, 2007 [1, p. 7] | 82 000 personnes sans électricité 1 jour ; 138 194 sans eau 17 jours | idem |
| La Londe-les-Maures (Var), 2014 [1, p. 12] | 2 h 30 pour atteindre la panne, 1 h pour la réparer | la route inondée allonge la coupure |
| Feu de Moux (Aude), 24/07/2021 [6] | feu signalé vers 13 h 30 ; deux lignes à 400 000 V tombent à 16 h 33 et 16 h 35 ; l'Espagne et le Portugal séparés de l'Europe de 16 h 36 à 17 h 09 ; 4 306 MW coupés, dont 65 en France. RTE ignorait le feu avant la première coupure | une panne peut venir de très loin, et l'appel des pompiers à RTE compte |
| Panne ibérique, 28/04/2025 [7] | Espagne et Portugal sans courant ; une petite zone française proche de la frontière touchée très brièvement. Trafic internet portugais divisé par deux aussitôt, en baisse de 90 % cinq heures plus tard [8] | les télécoms tombent en deux temps |

### 4.6 À faire dans le 66

Un cas local de coupure est documenté, ajouté au contrôle : le 11/12/2021 à Porté-Puymorens, une avalanche déclenchée artificiellement brise trois poteaux d'une ligne moyenne tension ; le courant est coupé sur le haut de la station et sur le village (liste des événements EPA d'INRAE, voir `sols-avalanches`). Il illustre la cascade, mais ne donne aucun nombre d'habitants. Aucun chiffre de coupure par commune n'a été trouvé pour Gloria (janvier 2020), mars 2013 ou novembre 2014. Sans ces données, la méthode n'est **pas validée localement**. À demander : à Enedis, les postes coupés et les clients par commune pour Gloria ; à la préfecture, le retour d'expérience. Réussite proposée : le nombre observé tombe entre les deux bornes dans au moins deux communes sur trois.

## 5. Limites et ce qu'il ne faut pas affirmer

### 5.1 Sensibilité : règles de publication

Les producteurs referment ces données :

- RTE, sur ses jeux actuels : l'accès aux données GPS a changé « pour des raisons de sécurité publique » ;
- EDF : positions des postes sources retirées, même motif ;
- BNPE : les 328 captages d'eau potable du 66 sont tous placés au centre de leur commune.

D'autres restent ouvertes (postes de quartier chez Enedis, postes et stations de pompage dans la BD TOPO), et les cartes de risque du TRI représentent des « transformateurs électriques » et des « installations d'eau potable » [9]. Qu'un point soit public ne rend pas public le classement des points les plus fragiles : croiser position, hauteur d'eau et nombre de clients crée une information nouvelle.

| Page publique | Espace réservé (mairie, préfecture, exploitant) | Jamais |
|---|---|---|
| Totaux par commune, arrondis, en fourchette | plan des zones coupées, fourni ou validé par l'exploitant | classement des ouvrages « les plus critiques » |
| Nombre de stations d'épuration et part de capacité | autonomies et groupes de secours, saisis par l'exploitant | postes sources et lignes de transport avec leur exposition |
| Repères historiques sourcés | liste des établissements à secourir | bouton « couper cet ouvrage » sur la carte publique |

En pratique, le calcul se fait à l'avance, sur le serveur. Le fichier envoyé au navigateur contient des totaux par commune et aucune position de poste. Cette répartition est une proposition : la faire relire par Enedis et la préfecture. Aucun texte de loi n'a été vérifié sur ce point (Légifrance : 403).

### 5.2 À ne pas écrire

- « Votre rue sera sans courant », « le courant reviendra dans 24 heures », « cette antenne tombera en panne ».
- « Hors zone inondable, donc pas de coupure ».
- « Aucun poste exposé » dans une commune que le TRI ne couvre pas, Canohès comprise.
- Un pourcentage de panne tiré des courbes américaines, sans leur réserve.
- Une panne en chaîne sur la haute tension : ce calcul appartient à RTE.

### 5.3 Ce que le calcul oublie

- Réalimentation par un autre poste, groupes mobiles, coupures préventives plus larges que la zone (quartiers non segmentés, § 3.1).
- Coffrets de rue et compteurs noyés alors que le poste est au sec.
- Câbles arrachés par l'érosion des berges et des routes.
- Durée de l'inondation, accès des équipes, populations d'été.
- Bâtiments collectifs, usines et campings qui ont leur propre poste.
- Habitants répartis selon l'outil actuel (§ 4.2).

## 6. Cas d'usage

1. **Plan communal de sauvegarde : « qui perd le courant sans avoir les pieds dans l'eau ? »** La commune voit une fourchette d'habitants hors zone, prépare l'information, l'hébergement et la recharge des téléphones, puis demande à Enedis la carte réelle. Le CEPRI décrit déjà cette démarche entre communes, préfecture et distributeur dans le Val-de-Marne [1, p. 31].
2. **Exercice de crise « courant coupé »** : scénario choisi, heures d'autonomie saisies en séance (mairie, château d'eau, station, antennes), puis frise de ce qui s'arrête et quand. Utile à la préfecture et au SDIS, sans donnée sensible en ligne.
3. **Fiche assainissement pour un syndicat** : ses stations face aux cartes officielles, part de capacité exposée, liste à corriger. Le contrôle du § 4.3 montre que la liste de 2013 a vieilli.
4. **Réunion publique** : montrer sur un cas fictif pourquoi une maison au sec peut perdre le courant, avec les repères de Nîmes 1988.

Exclus : conduite de réseau, alerte en temps réel, priorités de réparation, expertise d'assurance.

## 7. Sources

Contrôle contradictoire du 29/12/2026. Relus à la source : citations du CEPRI, seuil de 10 cm et courbes de la figure 5 de l'étude de Barcelone, hauteurs FEMA citées par Nirandjan, juillet 2021, Moux 2021, panne ibérique. Refaits : tous les comptes d'Enedis, de l'Agence ORE, de GRDF et de RTE, les 181 stations d'épuration et leur capacité, les 39, 21 et 7 % après tempête. Non recontrôlés, car non rejoués : rattachement bâtiment-poste et tableau du § 4.2.

Méthode et retours d'expérience, ouverts le 29/12/2026 (200), passages utiles lus :

- [1] CEPRI, « Le territoire et ses réseaux techniques face au risque d'inondation », 88 pages, fichier de février 2016 : https://cepri.net/wp-content/uploads/2022/09/13_guide_reseau-BQ.pdf (il cite l'étude de l'OCDE sur la Seine, 2014, p. 59 ; le site de l'OCDE répond 403)
- [2] Étude Barcelone et Bristol, *Sustainability* 12, 1527, 2020 : https://www.mdpi.com/2071-1050/12/4/1527
- [3] Nirandjan et al., base mondiale de courbes de vulnérabilité, *NHESS* 24, 4341, 2024 : https://nhess.copernicus.org/articles/24/4341/2024/ (FEMA, original : 403)
- [4] Infos-Réseaux, clients Enedis coupés par les tempêtes (ODbL, compilation bénévole de communiqués, 25 tempêtes annoncées) : https://www.data.gouv.fr/datasets/points-de-livraison-electrique-enedis-impactes-par-les-tempetes-hivernales
- [5] Koks et al., infrastructures et crue de juillet 2021, *NHESS* 22, 3831, 2022 : https://nhess.copernicus.org/articles/22/3831/2022/
- [6] ENTSO-E, rapport final sur la séparation du 24 juillet 2021, 25/03/2022 : https://eepublicdownloads.azureedge.net/clean-documents/Publications/2022/entso-e_CESysSep_210724_02_Final_Report_220325.pdf
- [7] ENTSO-E, panne ibérique du 28 avril 2025 : https://www.entsoe.eu/publications/blackout/28-april-2025-iberian-blackout/
- [8] Cloudflare, trafic internet pendant la panne : https://blog.cloudflare.com/how-power-outage-in-portugal-spain-impacted-internet/
- [9] TRI de Perpignan, rapport, 2014, § 4 : https://www.rhone-mediterranee.eaufrance.fr/sites/sierm/files/content/2018-08/TRI_PERPIGNAN_RAPPORT.pdf

Seul le résumé a été lu : Pant et al., *Journal of Flood Risk Management*, 2017, clients touchés directement et indirectement sur la Tamise (https://api.crossref.org/works/10.1111/jfr3.12288 ; article : 403).

Données :

- Enedis : https://opendata.enedis.fr/ ; Agence ORE : https://opendata.agenceore.fr/ ; RTE et transporteurs de gaz : https://odre.opendatasoft.com/ ; GRDF : https://opendata.grdf.fr/
- IGN, BD TOPO : https://data.geopf.fr/wfs/ows ; Géorisques : https://www.georisques.gouv.fr/services
- Sandre : https://services.sandre.eaufrance.fr/geo/odp ; portail de l'assainissement : https://assainissement.developpement-durable.gouv.fr/ (200, export non testé) ; Hub'Eau : https://hubeau.eaufrance.fr/
- Arcep : https://www.data.gouv.fr/datasets/58c98b1888ee38770950152b ; ANFR : https://www.data.gouv.fr/datasets/551d4ff3c751df55da0cd89f
- SNCF : https://ressources.data.sncf.com/ ; ADEME : https://data.ademe.fr/

Non vérifié : rapports du Centre commun de recherche de la Commission européenne sur le rétablissement du courant (site en maintenance le jour de l'étude) ; directive européenne 2022/2557 sur les entités critiques (EUR-Lex : réponse vide) ; article L732-1 du code de la sécurité intérieure, sur les besoins prioritaires de la population, lu seulement à travers [1] ; autonomie réelle des antennes et des centraux ; retours d'expérience de l'Aude 2018 et de Gloria 2020 (non atteints).
