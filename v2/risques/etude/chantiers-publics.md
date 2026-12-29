# Chantiers publics : données ouvertes et mesure des effets dans les Pyrénées-Orientales

Étude du 29/12/2026. Les accès marqués d'un code HTTP ont été interrogés ce jour-là depuis le serveur, sans compte. « Notre calcul » : chiffre produit ici à partir des données citées, à refaire avant toute publication. « Non vérifié » : source pas ouverte.

Le quota de recherches web de la session était épuisé dès le départ. Tout vient donc de sites et d'API interrogés directement ; des études utiles ont pu nous échapper, surtout sur les commerces.

## 1. Verdict de faisabilité

**Simuler les effets d'un chantier que la mairie décrit elle-même : faisable et crédible.** On saisit la rue, les dates et le mode d'exploitation (fermeture, alternat, voie réduite). L'outil calcule le détour, le temps perdu, les bus touchés, les écoles et commerces riverains, l'ordre de grandeur du bruit et du CO2. Les données nécessaires sont ouvertes et les valeurs monétaires sont publiées par l'État. Essai fait sur Canohès : 283 fermetures testées une par une en 2 secondes de calcul (§ 4.4).

**Afficher automatiquement tous les chantiers du département : non crédible aujourd'hui.** La base nationale DiaLog contient 16 556 arrêtés, dont **3 dans le 66** : un plan de circulation, le passage du Tour de France et une limitation de tonnage. Aucun ne porte sur un chantier. Le même jour, la ville de Perpignan affichait 11 arrêtés de travaux pour la semaine sur sa propre carte, avec des numéros allant jusqu'à 2026-AT-4117.

**Chiffrer la perte des commerçants : non crédible.** Le guide américain de référence sur le coût des chantiers écrit qu'aucune méthode générale n'existe (§ 3.7). L'outil peut compter les commerces exposés et s'arrêter là.

Trois points à savoir avant de coder :

1. **La RN116 n'existe plus sous ce nom dans le 66.** Elle est devenue la RD66 le 1er janvier 2024, transférée au Département. Ses chantiers ont donc disparu du flux national Bison Futé et ne figurent dans aucun flux ouvert testé.
2. **Aucune mesure ouverte du temps perdu sur un chantier du 66 n'a été trouvée.** Le modèle peut être vérifié dans ses calculs, pas encore dans ses résultats.
3. **Le choix du modèle de file d'attente change le temps perdu d'un quart**, à trafic et capacité identiques (§ 4.1).

## 2. Données

### 2.1 Tableau

| Nom | Producteur | Accès exact | Format | Résolution | Couverture 66, date | Licence | Test du 29/12/2026 |
|---|---|---|---|---|---|---|---|
| **DiaLog, arrêtés de circulation** | DGITM (État) | `https://dialog.beta.gouv.fr/api/regulations/json?status=all&collectivityType=departement&collectivityCode=66` ; aussi `/csv`, `/datex` (DATEX II), `/cifs` (Waze) | JSON, CSV, XML | tronçon de rue, dates et heures | **3 arrêtés** (Saint-Génis-des-Fontaines, Font-Romeu, Banyuls-sur-Mer) ; Perpignan, Canohès et la métropole : 0 ; Hérault : 4 506 | Licence Ouverte 2.0 | 200. Le DATEX pèse 86 Mo même sans les arrêtés permanents : prendre le JSON filtré |
| **Événements et chantiers, réseau national non concédé** | Bison Futé, DIR | `http://tipi.bison-fute.gouv.fr/bison-fute-ouvert/publicationsDIR/Evenementiel-DIR/grt/RRN/content.xml` ; listes `.../cnir/RecapChantiersEnCours.html` et `RecapChantiersPrevi.html` | DATEX II v2, HTML | point ou section de route | 124 situations en France, **1 seule située dans le 66** (RN320, DIR Sud-Ouest), aucune sur l'ex-RN116 | Licence Ouverte 2.0 | 200 ; 1,4 Mo lus |
| **Travaux en cours, Perpignan** | Ville de Perpignan | `https://www.mairie-perpignan.fr/proximite-securite/infos-travaux/travaux-en-cours` | page web avec carte | un point par arrêté ; le périmètre affiché est « toute la rue » | 11 arrêtés pour la semaine, dates et perturbation ; « mise à jour quotidiennement » | non indiquée ; pas d'API | 200. Le site restreint les robots de collecte : demander le flux à la ville |
| **Inforoute 66** | Département | `https://www.inforoute66.fr/` | carte web | route départementale | travaux, accidents, déviations ; page mise à jour le 29/12/2026 à 8 h 03 | non indiquée ; pas d'API documentée | 200 ; consultation seule |
| **Comptages routiers 2024** | Département | `https://static.data.gouv.fr/resources/donnees-sig-de-comptages-routiers-sur-la-voirie-departementale-des-pyrenees-orientales-en-2024/20251112-140325/donnees-comptage-cd66-2024.zip` | Shapefile, 2 Mo | 416 sections, 404 points de comptage | moyennes annuelle (MJA) et estivale, % poids lourds | Licence Ouverte 2.0 | 200 ; lu. 152 sections comptées en 2024, les autres plus anciennes (jusqu'à 2014) ou sans année |
| **Comptages 2025, manuel** | Département | `https://www.ledepartement66.fr/media/2026/12/Manuel-de-comptage-2025_compressed.pdf` | PDF, 215 p., 13 Mo | station permanente, par mois, avec débit horaire maximal | 2025 | non indiquée | 200 ; lu |
| **Trafic moyen journalier, réseau national** | Ministère chargé des transports | `https://www.data.gouv.fr/datasets/trafic-moyen-journalier-annuel-sur-le-reseau-routier-national` | CSV, SHP | section entre échangeurs | A9 en 2024 : 40 058 à 50 393 véh/j, 23 à 28 % de PL ; ex-RN116 jusqu'en 2019 | Licence Ouverte | 200 ; lu. Les fichiers 2022-2024 ne couvrent que l'A9 |
| **Trafic et bus par rue, métropole** (couche `ref_voirie_ReglementVoirie`) | Perpignan Méditerranée Métropole | `https://geometropole.perpignan-mediterranee.org/arcgis/rest/services/OPENDATA/Opendata_referentiel/MapServer/30` | ArcGIS REST | 167 tronçons de voirie | 128 tronçons avec lignes de bus, 45 avec trafic | Licence Ouverte (catalogue de la métropole) | 200 ; lu |
| **Cartes de bruit 2025** | Perpignan Méditerranée Métropole | `https://geometropole.perpignan-mediterranee.org/arcgis/rest/services/OPENDATA/Opendata_Bruit/MapServer/7` (route) et `/37` (cumul) | ArcGIS REST, polygones | tranches de 5 dB, Lden ; agglomération et grands axes | métropole, dont Canohès ; approuvées le 30/06/2025 | non indiquée sur ces couches | 200 ; 15 402 polygones route |
| **Réseau routier BD TOPO** | IGN | `https://data.geopf.fr/wfs/ows`, couche `BDTOPO_V3:troncon_de_route` | WFS, GeoJSON | tronçon ; vitesse moyenne, sens, largeur | tout le 66 | Licence Ouverte 2.0 | 200 avec une emprise en `EPSG:2154` ; 504 avec un filtre par commune |
| **Bus Sankéo** (horaires et temps réel) | Sankéo | `https://www.data.gouv.fr/datasets/gtfs-sankeo` | GTFS, GTFS-RT | arrêt, course | 1 044 points d'arrêt ; période du 16/12/2026 au 07/02/2027 | Licence Ouverte 2.0 | 200 ; 3,6 Mo, lu. Temps réel non testé |
| **Établissements scolaires** | Éducation nationale | `https://data.education.gouv.fr/api/explore/v2.1/catalog/datasets/fr-en-annuaire-education/records?where=code_departement="066"` | JSON | point | 429 établissements | Licence Ouverte 2.0 | 200 |
| **Commerces** (sections G et I) | API Recherche d'entreprises | `https://recherche-entreprises.api.gouv.fr/search?code_commune=66038&section_activite_principale=G,I&etat_administratif=A` | JSON | entreprise ayant un établissement dans la commune | Canohès : 197 | non relue | 200 |
| **BOAMP, avis de marchés** | DILA | `https://boamp-datadila.opendatasoft.com/api/explore/v2.1/catalog/datasets/boamp/records?where=code_departement="66" and type_marche="TRAVAUX"` | JSON | département ; pas de coordonnées | 449 avis de travaux en 2024, 442 en 2025, 316 en 2026 | Licence Ouverte | 200 |
| **DECP, marchés attribués** | Ministère de l'économie | `https://data.economie.gouv.fr/api/explore/v2.1/catalog/datasets/decp-2022-marches-valides/records` | JSON | département ou code postal du lieu d'exécution | 193 marchés de travaux (CPV 45) avec un lieu en « 66 » | Licence Ouverte 2.0 | 200 |
| **PCRS** (plan de rue très précis) | IGN, ANCT, porteurs locaux | `https://pcrs.beta.gouv.fr/data/livrables.csv` ; couche `PCRS.LAMB93` | CSV, WMS | rue au centimètre | 2 projets couvrent le 66, licence **« fermé »** ; 3 tuiles vides à Perpignan, Canohès et à l'est | ouverte ailleurs, fermée ici | 200 |
| **Plans DT-DICT** | Exploitants, guichet unique Ineris | `https://www.reseaux-et-canalisations.ineris.fr` | réponse au déclarant | plan de réseau | obtenus en déclarant un chantier | **pas une donnée ouverte** | 200 pour le site ; aucun plan demandé |

Certains producteurs publient quand même des tracés : Enedis pour ses lignes souterraines, et le gaz à 250 m près. Ils sont inutiles pour estimer une gêne de circulation et n'ont pas à figurer sur une carte publique de chantiers.

### 2.2 Pièges relevés

- **Poids lourds de l'ex-RN116** : le fichier national 2019 indique « 41 » à la sortie de Perpignan. Le Département mesure 4,31 % sur la même section en 2024. La virgule a sauté dans le fichier national.
- **RD66 en 2024** : le Département précise que ses trafics sont « établis par extrapolation des données 2023 et des données partielles recueillies en 2024 ».
- **BOAMP** : un avis n'est pas un chantier. Avis de marché, rectificatifs et résultats se cumulent. Un marché peut être classé sans suite puis relancé (contournement du Soler). Le filtre « 66 » laisse passer des avis qui concernent la Moselle, l'Aude ou l'Hérault. En 2026, 107 avis sur 316 relèvent de la voirie, des réseaux, du terrassement, de l'assainissement ou d'un ouvrage d'art.
- **DECP** : le lieu s'arrête au département dans presque tous les cas. On ne peut pas placer ces marchés sur une carte.
- **Itinéraires IGN** (`https://data.geopf.fr/navigation/itineraire`, 200) : nous n'y avons pas trouvé de paramètre pour fermer une rue donnée. Il faut calculer le détour soi-même sur la BD TOPO.

### 2.3 Projets connus dans le 66

| Projet | État vérifié | Source |
|---|---|---|
| Ligne nouvelle Montpellier-Perpignan, phase 2 (Béziers-Perpignan) | en étude, sans déclaration d'utilité publique ; concertation du 09/04 au 19/06/2026 ; concertation sur les tracés prévue en 2027-2028 ; mise en service « à l'horizon 2040 (à projet inchangé) ». **Aucun chantier dans le 66 à court terme.** La phase 1, dans l'Hérault, doit démarrer avant fin 2029 | site du projet |
| RD66 (ex-RN116), Ille-sur-Têt à Prades | déclarée d'utilité publique le 29/09/2022, autorisée le 07/06/2024 ; giratoire de Rodès lancé le 25/09/2024 ; créneau de dépassement de Vinça attribué (avis du 15/12/2026) | Département, BOAMP 26-120391 |
| RD66, déviation de Marquixanes | tracé neuf de 1,7 km ; utilité publique le 28/01/2022 ; enquête du 23/09 au 23/10/2024 | Département |
| RD66, traversée de Saillagouse | avis de marché du 13/12/2026 | BOAMP 26-120009 |
| Contournement sud du Soler et bretelle RD66 | résultat de marché publié le 11/03/2026, après une première consultation classée sans suite ; titulaire non renseigné dans l'avis | BOAMP 26-25184 |
| RD11, reconstruction du pont entre Canet et Sainte-Marie | « Les travaux sont en cours » (fiche 2025) | Département |
| Nouvelle rocade sud de Perpignan | en étude | Département |
| Digues du Réart | travaux de réhabilitation attribués (avis du 27/03/2026) | BOAMP 26-31062 |
| Digues de l'Agly maritime (syndicat mixte du bassin versant de l'Agly) | maîtrise d'œuvre attribuée, avis du 11/03/2026 : études, pas encore de travaux | BOAMP 26-24173 |
| Système d'endiguement des Gourgues et du Manadeil (corrigé au contrôle : autre opération, portée par le syndicat mixte de la **Têt**) | maîtrise d'œuvre attribuée, avis du 26/02/2026 : études, pas encore de travaux | BOAMP 26-19661 |

## 3. Méthode et valeurs

### 3.1 Chaîne de calcul

1. **Décrire le chantier** : tronçon, dates, horaires, fermeture, alternat ou voie réduite, longueur.
2. **Trafic** : MJA du Département, sinon comptage communal, sinon saisie. Sans comptage, l'outil affiche « trafic non connu » et s'arrête aux détours.
3. **Détour** : plus court chemin en temps sur la BD TOPO, avec et sans le tronçon.
4. **Attente** : file d'attente si la demande dépasse la capacité, cycle de feux pour un alternat.
5. **Exposition** : bus, écoles, commerces et logements à moins d'une distance choisie.
6. **Valorisation** facultative, toujours en fourchette et à côté des grandeurs physiques.

### 3.2 Valeur du temps

L'instruction du Gouvernement du 16 juin 2014 fixe le cadre de l'évaluation des projets de transport. Ses fiches-outils donnent les valeurs. La version en ligne ce jour est celle du 3 mai 2019, en euros 2015.

| Grandeur | Valeur | Source |
|---|---|---|
| Voyageur en ville, tous motifs | 8,4 €2015/h (France entière) | fiche V.2 |
| dont professionnel / domicile-travail et études / autres | 18,6 / 10,6 / 7,2 €2015/h | fiche V.2 |
| Occupation d'une voiture, courte distance | 1,45 personne (2015), 1,52 (2030) | fiche scénario de référence |
| **Voiture-heure** | **12,2 €2015** (8,4 × 1,45) | notre calcul |
| Poids lourd, transporteur | 39 €2015/h | fiche V.2 |
| Marchandises | 0,01 à 0,64 €2015 par tonne et par heure ; 9,75 t par PL | fiches V.2 et scénario |
| **Poids lourd-heure** | **39 à 45 €2015** | notre calcul |
| Attente à un arrêt, marche, correspondance | temps multiplié par 1,5 / 2 / 2 | fiche V.3 |

Passage en euros courants : l'indice INSEE des prix (base 100 en 2015) valait 120,9 en décembre 2025, soit environ + 21 %. Cette série est arrêtée (mention « Séries arrêtées » de l'INSEE, relevée au contrôle) : pour 2026, il faut la série qui la remplace et son raccord. La fiche demande en plus de suivre le PIB par tête avec une élasticité de 0,7 ; cette partie n'est pas calculée ici.

**Exemple** : route de 10 000 véhicules par jour, 5 % de PL, chantier de 90 jours.

| Retard moyen | Temps perdu | Valeur |
|---|---|---|
| 20 s | 5 000 véhicule-heures | 68 000 €2015 |
| 60 s | 15 000 véhicule-heures | 204 000 €2015 |
| 120 s | 30 000 véhicule-heures | 409 000 €2015 |

### 3.3 File d'attente

Si la demande `q` dépasse la capacité `C` pendant une heure, la file devient `F = max(0, F + q − C)`. Le temps perdu est l'aire sous la courbe de la file.

Capacité d'une voie en zone de travaux : 1 600 voitures/h pour un chantier court, 1 550 à 2 060 pour un chantier long. Ces valeurs viennent du manuel américain de capacité, cité par le guide FHWA-HOP-12-005, et concernent des voies rapides. **Pour une rue de centre-ville, il n'y a pas de valeur équivalente dans les sources ouvertes ici : la capacité doit être saisie ou mesurée.**

L'heure de pointe compte plus que la moyenne. À Ria, sur la RD66, la moyenne 2025 est de 10 339 véh/j, avec 14 557 en août, 8 427 en novembre et un maximum de 1 549 véhicules en une heure (15 % de la moyenne journalière).

### 3.4 Alternat par feux

Le retard moyen d'un véhicule a au moins deux termes : le terme uniforme (arrivées régulières) et un terme aléatoire, qui explose quand le débit approche de la capacité. Corrigé au contrôle : la première version n'avait que le terme uniforme, `d = 0,5 × T × (1 − g/T)² / (1 − min(X ; 1) × g/T)`, et l'attribuait à l'équation 7 du guide FHWA-HRT-04-091. Cette équation 7 est celle du retard des **vélos** sur une bande cyclable ; le même guide dit que le retard des véhicules ajoute un retard aléatoire et un retard de file.

Formule à prendre, dite de Webster simplifiée (FHWA, *Traffic Flow Theory*, chapitre 9, équation 9.100) : `d = 0,9 × [ T (1 − g/T)² / (2 (1 − q/s)) + x² / (2 q (1 − x)) ]`, avec `T` la durée du cycle, `g` le vert par sens, `q` le débit, `s` le débit de saturation (véh/s) et `x` le rapport débit sur capacité (`x < 1`). Le rouge de dégagement est la longueur divisée par la vitesse. L'instruction française impose 5 s de jaune fixe et un rouge qui laisse sortir le dernier véhicule engagé ; elle limite la vitesse à 50 km/h en présence d'alternat.

Notre calcul, à 30 km/h, avec un débit de saturation supposé de 1 800 véh/h et 4 s perdues par sens :

Corrigé au contrôle (entre parenthèses, l'ancienne valeur sans terme aléatoire) :

| Longueur | 150 véh/h par sens | 300 véh/h | 450 véh/h |
|---|---|---|---|
| 50 m | 13 s (12) | 17 s (14) | 23 s (16) |
| 150 m | 26 s (24) | 33 s (28) | 43 s (34) |
| 300 m | 45 s (44) | 55 s (50) | 72 s (61) |
| 500 m | 70 s (71) | 85 s (81) | 108 s (98) |

Ce sont encore des minimums : le cycle est le meilleur possible, de 40 s (50 m, 150 véh/h) à 340 s (500 m, 450 véh/h). **Un mauvais réglage coûte cher** : les cycles courts qui donnaient l'ancien tableau font tourner le feu à 78 à 98 % de sa capacité, et la formule complète y donne 26 à 317 s. Un cycle de 340 s est sans doute inacceptable en ville : à 500 m, le vrai retard sera plus haut, ou il faudra couper le chantier en tronçons. La longueur pèse plus que le trafic, ce qui plaide pour un phasage en tronçons courts.

### 3.5 CO2 et bruit

**CO2.** Émissions moyennes : 157,2 g/km par voiture en 2015 et 94,0 en 2030 ; 844 et 653 g/km par PL. Ajout du contrôle : ces valeurs de 2030 sont celles du scénario AMS, le plus optimiste. La fiche demande un test systématique avec le scénario tendanciel AME : 120,9 et 782 g/km en 2030. Valeur de la tonne : 53 €2015 en 2018, 246 en 2030, croissance linéaire, soit environ 182 €2015 en 2026 (notre interpolation). Exemple : 5 000 véhicules détournés de 3 km pendant 30 jours, dont 5 % de PL, font 63 t de CO2, valorisées 11 500 €2015 (74 t et 13 400 € avec le scénario AME, calcul du contrôle). Le temps perdu par le même détour à 40 km/h vaut environ 153 000 €2015. Le CO2 est donc un effet réel mais secondaire. Un chantier émet aussi par ses engins et ses matériaux, hors de ce calcul.

**Bruit du trafic dévié.** CNOSSOS-EU est la méthode européenne commune ; NoiseModelling (Université Gustave Eiffel) la met en œuvre en logiciel libre. Avec ses coefficients « 2020 », pour 300 voitures et 10 PL par heure à 50 km/h (notre calcul, émission seule, sans propagation) :

| Changement | Effet |
|---|---|
| trafic doublé / triplé dans la rue de déviation | + 3,0 dB(A) / + 4,8 dB(A) |
| 30 PL de plus par heure | + 2,1 dB(A) |
| passage à 30 km/h | − 2,9 dB(A) |

**Bruit des engins.** CNOSSOS n'est pas fait pour cela. Le manuel de la FHWA donne des niveaux mesurés à 15 m et la part du temps d'utilisation. En champ libre, sans écran (notre calcul, niveau moyen pendant l'activité) :

| Engin | 10 m | 20 m | 50 m |
|---|---|---|---|
| Marteau-piqueur (89 dB(A) à 15 m, 20 % du temps) | 86 | 80 | 72 |
| Scie à béton (90, 20 %) | 87 | 81 | 73 |
| Pelle (81, 40 %) | 81 | 75 | 67 |
| Compacteur (83, 20 %) | 80 | 74 | 66 |

Ces engins sont américains et les mesures anciennes. En rue étroite, les façades renvoient le son et le niveau réel est plus haut. En France, l'article R. 1336-10 du code de la santé publique demande de respecter les conditions d'emploi des matériels et de prendre « les précautions appropriées pour limiter le bruit ». La page du ministère ne cite aucun seuil en décibels. Horaires et dérogations relèvent d'arrêtés locaux, à demander.

### 3.6 Secours

Grandeur utile : **le temps ajouté sur le trajet**, calculé par le même moteur que les détours, et les rues qui n'ont plus d'accès pendant la fermeture. Le règlement de voirie du Département impose de préserver l'accès aux poteaux d'incendie et la desserte riveraine (article 68).

La largeur de chaussée est renseignée pour 1 015 des 1 067 tronçons revêtus de Canohès. Mais 376 d'entre eux portent une valeur de 2 ou 3 m, trop arrondie pour décider du passage d'un engin. **Le gabarit exigé par les pompiers et leurs objectifs de délai n'ont pas été vérifiés** : le lien du schéma départemental 2023-2028 répond 404. À obtenir auprès du SDIS 66, qui a réalisé 37 176 interventions en 2024.

Les zones mal desservies pendant un chantier ne doivent pas sortir en carte publique. Elles se transmettent à la mairie et au SDIS.

### 3.7 Commerces, écoles, bus

- **Commerces** : compter les établissements en façade, la durée de fermeture, le stationnement supprimé et l'accès piéton. Le guide FHWA dit des effets sur les commerces et la vie locale qu'ils sont « difficiles à monétiser » et qu'« aucune méthode ou outil général n'est encore disponible » (notre traduction). Les règles françaises d'indemnisation des commerçants : non vérifié.
- **Écoles** : croiser les horaires du chantier et ceux de l'établissement. Privilégier les vacances scolaires.
- **Bus** : compter les courses qui empruntent le tronçon. À Canohès, un mardi scolaire (12/01/2027), 72 courses sur 1 247 passent dans l'emprise de la commune, dont 62 de la ligne 4.

## 4. Cas de validation

### 4.1 Exemple chiffré du guide FHWA : file reproduite, retard différent

Nous avons recodé la file du § 3.3 sur l'exemple 2.2 du guide (24 heures de trafic, capacité 2 554 véh/h). Les 10 valeurs de file en heure chargée sortent à l'identique : 410, 1 466, 1 382, 614, 0 le matin ; 448, 1 428, 1 306, 234, 0 le soir. Le temps perdu diffère : 7 108 véhicule-heures par jour avec l'aire sous la file, contre 9 621 avec le guide, qui applique 23,81 minutes à tous les véhicules des heures chargées. **Écart de 26 %. Il faut l'afficher comme incertitude de méthode.**

### 4.2 RD66 à Fontpédrouse, automne 2024

Du 9 septembre au 6 décembre 2024, enfouissement de réseaux dans la traversée du village, fermeture de 20 h à 6 h 30, voitures déviées, poids lourds retenus jusqu'au matin. Trafic de la section : 5 405 véh/j. C'est un bon cas pour rejouer un vrai chantier : dates, horaires et déviation sont publics. La part de nuit du trafic ne l'est pas. Si elle vaut entre 5 et 15 %, 270 à 810 véhicules étaient touchés par nuit, dont 13 à 39 poids lourds (hypothèse, à remplacer par le comptage horaire du Département).

### 4.3 RD66, giratoire de Rodès

Travaux lancés le 25/09/2024 pour trois mois. L'idée était de comparer les comptages avant et pendant. C'est impossible en l'état : le manuel 2025 ne donne aucune valeur pour la section Ille-Prades (Bouleternère), et 2024 est extrapolé. Demander les relevés bruts au Département.

### 4.4 Détours à Canohès, essai de faisabilité

Réseau BD TOPO autour de la commune (6 905 tronçons), trajet depuis un point au sud de Perpignan vers 801 nœuds routiers de Canohès, fermeture tour à tour de 283 tronçons principaux :

- 48 fermetures n'allongent aucun trajet ;
- 66 en allongent plus de 10 % ;
- allongement maximal par fermeture : 33 s en médiane, 134 s ou moins dans 9 cas sur 10, 414 s au pire.

Vitesses moyennes de l'IGN, sans embouteillage, un seul point de départ. Le trafic reporté ralentit la déviation : ces durées sont donc des minimums.

### 4.5 Ce qui ferait une vraie validation

Sur deux ou trois chantiers de Perpignan ou de Canohès : temps de parcours mesurés en voiture suiveuse avant et pendant, retards réels des bus (GTFS temps réel), sonomètre en façade. Le modèle est jugé sur l'écart, publié avec les résultats.

## 5. Limites et ce qu'il ne faut pas affirmer

- Ne pas écrire « tous les chantiers du département » ni « en temps réel ». Écrire la source, la date et le nombre d'arrêtés connus.
- Ne pas déduire de l'absence d'arrêté dans DiaLog l'absence de chantier.
- Ne pas parler de « travaux sur la RN116 » après le 1er janvier 2024 : c'est la RD66.
- Ne pas présenter la ligne nouvelle Béziers-Perpignan comme un chantier à venir à date connue.
- Ne pas annoncer une perte de chiffre d'affaires, un nombre d'emplois perdus ou un droit à indemnité.
- Ne pas donner un temps d'arrivée des secours. Donner un allongement de trajet théorique, et le réserver à la mairie et au SDIS.
- Ne pas présenter les euros comme une dépense. C'est une valeur collective du temps, conçue pour des projets d'infrastructure ; l'appliquer à une petite rue est notre extension.
- Ne pas additionner temps, bruit et CO2 en un score unique.
- Ne pas confondre la carte de bruit (moyenne annuelle du trafic) et le bruit d'un chantier.
- Ne pas afficher de réseaux enterrés, de limites de tonnage d'ouvrages ni l'état d'un pont ou d'une digue.
- Les valeurs de capacité et de bruit d'engins sont américaines. Le dire à chaque usage.

## 6. Cas d'usage pour une mairie

1. **Calendrier de coordination.** L'article L. 115-1 du code de la voirie routière charge le maire de coordonner les travaux en agglomération et d'en établir le calendrier. L'outil montre les chantiers qui se gênent : même déviation, même ligne de bus, même école.
2. **Comparer deux phasages avant de signer l'arrêté** : route fermée trois semaines ou alternat pendant huit, de jour ou de nuit, en juillet ou en novembre. Résultat en minutes, véhicules, bus et riverains.
3. **Informer** : une page par chantier avec déviation, arrêts reportés, horaires bruyants. La saisie dans DiaLog, service gratuit de l'État, enverrait l'arrêté vers les GPS et alimenterait l'outil en données ouvertes.
4. **Croiser avec une crise** : les rues fermées pour travaux sont retirées des itinéraires dans les scénarios d'inondation ou d'incendie de l'outil.

Le premier pas utile, sans développement, est de proposer à la ville ou à la métropole de publier ses arrêtés de travaux dans DiaLog.

## 7. Sources

Données
- DiaLog : [documentation de l'API](https://dialog.beta.gouv.fr/api/doc.json), [fiche data.gouv.fr](https://www.data.gouv.fr/datasets/base-de-donnees-nationale-de-la-reglementation-de-circulation)
- Bison Futé : [événements du réseau national non concédé](https://www.data.gouv.fr/datasets/evenements-routiers-sur-le-reseau-routier-national-non-concede)
- Département : [comptages 2024](https://www.data.gouv.fr/datasets/donnees-sig-de-comptages-routiers-sur-la-voirie-departementale-des-pyrenees-orientales-en-2024), [manuel 2025](https://www.ledepartement66.fr/media/2026/12/Manuel-de-comptage-2025_compressed.pdf), [Inforoute 66](https://www.inforoute66.fr/)
- [Trafic du réseau national](https://www.data.gouv.fr/datasets/trafic-moyen-journalier-annuel-sur-le-reseau-routier-national) ; [Sankéo](https://www.data.gouv.fr/datasets/gtfs-sankeo) ; [BOAMP](https://www.data.gouv.fr/datasets/boamp) ; [DECP](https://www.data.gouv.fr/datasets/donnees-essentielles-de-la-commande-publique-decp-arrete-du-22-12-2022-marches)
- Perpignan Méditerranée Métropole : [catalogue](https://perpignan-mediterranee-metropole-perpignan-mediterranee.hub.arcgis.com/), [page bruit](https://perpignanmediterraneemetropole.fr/le-bruit/)
- Ville de Perpignan : [travaux en cours](https://www.mairie-perpignan.fr/proximite-securite/infos-travaux/travaux-en-cours), [voirie novembre-décembre 2026](https://www.mairie-perpignan.fr/actualites/travaux-de-voirie-novembre-decembre-2026)
- PCRS : [projets](https://pcrs.beta.gouv.fr/data/projets.csv), [livrables](https://pcrs.beta.gouv.fr/data/livrables.csv), [réglementation](https://docs.pcrs.beta.gouv.fr/contexte/reglementation) ; DT-DICT : [questions fréquentes de l'Ineris](https://www.reseaux-et-canalisations.ineris.fr/gu-presentation/faq/reglementation-anti-endommagement.html) (réponse de l'exploitant sous 9 jours, jours fériés non compris, si la déclaration est dématérialisée)
- Ministère de l'intérieur : [interventions des SDIS 2024](https://www.data.gouv.fr/datasets/interventions-realisees-par-les-services-d-incendie-et-de-secours) ; INSEE : [indice des prix, série 001759970](https://bdm.insee.fr/series/sdmx/data/SERIES_BDM/001759970)

Projets
- Département : [passage de la RN116 au Département au 01/01/2024 et enquête publique](https://www.ledepartement66.fr/rn-116-travaux-damenagements-sur-les-communes-de-bouleternere-rodes-et-vinca/), [travaux nocturnes à Fontpédrouse](https://www.ledepartement66.fr/actualite/travaux-nocturnes-sur-la-route-departementale-66/), [giratoire de Rodès](https://www.ledepartement66.fr/actualite/modernisation-de-la-rd-66-giratoire-de-rodes/), [opérations en travaux](https://www.ledepartement66.fr/les-operations-en-travaux/), [projets en étude](https://www.ledepartement66.fr/les-projets-en-etude/)
- Ligne nouvelle : [étapes](https://www.ligne-montpellier-perpignan.com/essentiel-des-etapes), [phase 2](https://www.ligne-montpellier-perpignan.com/presentation-de-la-phase-2), [concertations de la phase 2](https://www.ligne-montpellier-perpignan.com/les-concertations-de-la-phase-2-beziers-perpignan)

Méthode
- Ministère : [page évaluation des projets de transport](https://www.ecologie.gouv.fr/politiques-publiques/evaluation-projets-transport), [instruction du 16/06/2014](https://www.ecologie.gouv.fr/sites/default/files/documents/Instruction%20du%20gouvernement%20du%20160614.pdf), [fiche V.2, valeurs prescrites](https://www.ecologie.gouv.fr/sites/default/files/documents/V.2.pdf), [fiche V.3, valeurs recommandées](https://www.ecologie.gouv.fr/sites/default/files/documents/V.3.pdf), [scénario de référence](https://www.ecologie.gouv.fr/sites/default/files/documents/II%20-%20Sc%C3%A9nario%20de%20r%C3%A9f%C3%A9rence.pdf), [fiche IV.8, bruit](https://www.ecologie.gouv.fr/sites/default/files/documents/IV.8.pdf). Le rapport Quinet de 2013 est cité par ces fiches ; il n'a pas été ouvert.
- [Complément D du guide d'évaluation socioéconomique : valeur de l'action pour le climat](https://www.strategie-plan.gouv.fr/publications/guide-de-levaluation-socioeconomique-investissements-publics) (janvier 2020). Une révision plus récente de cette valeur : non vérifié.
- FHWA : [coût des chantiers pour les usagers, chapitre 2](https://ops.fhwa.dot.gov/wz/resources/publications/fhwahop12005/sec2.htm), [carrefours à feux, chapitre 7](https://www.fhwa.dot.gov/publications/research/safety/04091/07.cfm) (équation 7 : retard des vélos), [Traffic Flow Theory, chapitre 9](https://www.fhwa.dot.gov/publications/research/operations/tft/chap9.pdf) (équations 9.17 et 9.100, ajouté au contrôle), [bruit des engins, chapitre 9](https://www.fhwa.dot.gov/environment/noise/construction_noise/handbook/handbook09.cfm)
- [Coefficients CNOSSOS de NoiseModelling](https://github.com/Universite-Gustave-Eiffel/NoiseModelling) (GPL-3.0) ; directive 2015/996 sur EUR-Lex : non ouverte (réponse 202 vide)

Droit
- [Code de la voirie routière, édition du 19/12/2026](https://codes.droit.org/PDF/Code%20de%20la%20voirie%20routi%C3%A8re.pdf) : L. 115-1, R. 115-1 à R. 115-4. Copie de codes.droit.org : Légifrance a répondu 403 au serveur. À relire sur Légifrance avant de citer.
- [Signalisation temporaire, 8e partie, version du 04/09/2025](https://equipementsdelaroute.cerema.fr/IMG/pdf/iisr_8epartie_vc_20250904_partie_modif_par_arrete_avril2025etsept2025_relu_dsr.pdf) : articles 126 et 127
- [Règlement de voirie du Département](https://www.ledepartement66.fr/media/2019/07/Reglement-de-voirie1.pdf) : articles 68, 69 et 80
- [Page bruit du ministère](https://www.ecologie.gouv.fr/politiques-publiques/bruit-nuisances-sonores-pollution-sonore) : R. 1336-10 du code de la santé publique

Refait au contrôle (29/12/2026) : DiaLog (16 556 arrêtés, 3 dans le 66, 0 à Perpignan, 4 506 dans l'Hérault), BOAMP (449, 442 et 316 avis), 429 établissements scolaires, valeurs du temps et du CO2 des fiches V.2, V.3 et scénario, exemple de 10 000 véhicules, exemple FHWA (7 108 véhicule-heures retrouvés), comptages de Ria, bruit CNOSSOS (+3,0, +4,8, +2,1, −2,9 dB(A)) et bruit des engins. Non refaits : essai des 283 fermetures à Canohès, courses de bus, DECP, largeurs de chaussée.

Non couvert : règles d'information du préfet et des maires sur le bruit des chantiers d'infrastructure, études d'impact sur les commerces, gabarit des engins de secours, chantiers de l'A9 (aucun jeu ouvert trouvé au catalogue data.gouv.fr).
