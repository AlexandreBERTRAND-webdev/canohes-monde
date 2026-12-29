# Secours dans les Pyrénées-Orientales : centres, délais, accès, moyens aériens et ce qu'on ne publie pas

Étude du 29/12/2026. Un code HTTP signifie que la source a été interrogée ce jour-là depuis le serveur, sans compte. « Notre calcul » : chiffre produit ici, à refaire avant toute publication. « Non vérifié » : source pas ouverte. Le quota de recherche web était épuisé : tout vient de sources ouvertes directement, une base utile a donc pu nous échapper.

## 1. Verdict de faisabilité

**Temps de route depuis les centres de secours : faisable et crédible.** Le SDIS 66 publie ses 41 centres et affirme que plus de 95 % de la population est à 15 minutes de route ou moins de l'un d'eux [1]. Avec les positions publiques et le service officiel de l'IGN, nous trouvons 95,3 % à 97,9 % selon le moteur de calcul (§ 4). La vitesse utilisée par l'IGN s'inspire « très largement » d'un algorithme mis au point par un SDIS [2].

**Délai réel d'arrivée : partiel.** Le ministère publie la moyenne du département : 11 min 38 s entre l'alerte du centre et l'arrivée du premier véhicule, 14 min 43 s pour un incendie (données 2023) [3]. Rien n'est ouvert par commune, par heure ou par centre. On affiche un temps de route et la moyenne du département, jamais une heure d'arrivée.

**Points d'eau incendie et réseau DFCI : non, faute de données.** Aucun fichier ouvert trouvé pour le 66, alors que le Tarn, l'Hérault, le Gard et les Pyrénées-Atlantiques publient les leurs. À demander.

**Hôpitaux, urgences, SMUR, gendarmeries, défibrillateurs : faisable**, après nettoyage. Les bases officielles contiennent des erreurs de position, dont une de 47 km.

**Lieux d'hébergement d'urgence : partiel.** On sait compter gymnases et salles. Les lieux retenus par les communes sont dans leurs plans de sauvegarde, sans base ouverte.

**Effet des secours sur un feu ou une crue : non crédible.** Aucune loi publiée et calée ne relie ici un nombre d'engins ou de largages à une surface sauvée. La simulation reste « sans intervention ».

## 2. Données

### 2.1 Pompiers

| Nom | Producteur | Accès exact | Format | Résolution | Couverture 66, date | Licence | Test du 29/12/2026 |
|---|---|---|---|---|---|---|---|
| **Carte des centres** | SDIS 66 | page `https://www.sdis66.fr/nous-connaitre/carte-des-centres-dintervention-de-secours/` ; points `https://www.sdis66.fr/wp-json/wpgmza/v1/markers/` | JSON | point | 41 centres, plus la direction et le centre d'appels | non précisée, à demander | 200 ; 43 points lus. Les fiches portent des noms et des téléphones : ne garder que le nom du centre et la position |
| **BD TOPO, zones d'activité** | IGN | `https://data.geopf.fr/wfs/ows`, couche `BDTOPO_V3:zone_d_activite_ou_d_interet`, `nature='Caserne de pompiers'` | WFS, GeoJSON | polygone | 44 objets | Licence Ouverte 2.0 | 200 ; anciens et nouveaux bâtiments mélangés, Banyuls absent |
| **OpenStreetMap** | contributeurs | `https://overpass-api.de/api/interpreter`, `amenity=fire_station` | JSON | point | 47 objets, dont le service de l'aéroport, des doublons et 3 centres absents de la liste du SDIS | ODbL | 200 |
| **Schéma d'analyse des risques 2023-2028 (SDACR)** | SDIS 66 | `https://www.sdis66.fr/wp-content/uploads/2023/11/SDACR-2023-2028.pdf` | PDF | département, bassins | données 2022 | non précisée | 200 ; 8,5 Mo, lu |
| **Règlement opérationnel** | SDIS 66, préfet | `https://www.sdis66.fr/wp-content/uploads/2026/01/SDIS-RO-brochure-dec2025-WEB2.pdf` | PDF | centre, carré de 1 km | décembre 2025 | non précisée | 200 ; lu |
| **Rapport d'activité 2025** | SDIS 66 | `https://www.sdis66.fr/wp-content/uploads/2026/10/RAPPORT-DACTIVITE-2025.pdf` | PDF image | centre | 2025 | non précisée | 200 ; 29 Mo, lu à l'œil |
| **Interventions par département** | ministère de l'Intérieur | `https://www.data.gouv.fr/api/1/datasets/r/162d7179-fed4-4050-b44b-a3b5e56aefef` | CSV | département | 2008 à 2024 ; 66 en 2024 : 37 176 interventions | Licence Ouverte | 200 ; lu |
| **Statistiques des SIS, édition 2024** (délais) | ministère de l'Intérieur | `https://www.interieur.gouv.fr/sites/minint/files/medias/documents/2025-09/StatsSDIS24BD.pdf` | PDF, 80 p. | département | données 2023 ; édition 2022 en `StatsSDIS22BD.pdf` | non précisée | 200. La page d'index du site répond 403 (protection contre les robots) ; éditions 2023 et 2025 non trouvées |

### 2.2 Eau et DFCI

| Nom | Accès | Résultat du test |
|---|---|---|
| Points d'eau incendie du 66 | catalogue `https://www.data.gouv.fr/api/1/datasets/?q=points+eau+incendie` | 200 ; 7 jeux en France, **aucun pour le 66** |
| Poteaux dans OpenStreetMap | Overpass, `emergency=fire_hydrant` et `water_tank` | 200 ; 1 173 poteaux et 82 réserves, près d'un quart à moins de 5 km du centre de Perpignan. Très partiel : les départements qui publient en comptent 6 704 (Tarn), 14 492 (SDIS 64), 19 270 (Hérault) |
| Exemple publié ailleurs, SDIS 64 | `https://www.pigma.org/geoserver/SDIS_64/ows`, couche `SDIS_64:hydrants_sdis_64_gdb`, Licence Ouverte 2.0 | 200 ; type, statut, débit, pression, disponibilité |
| Exemple publié ailleurs, Hérault | `https://www.data.gouv.fr/api/1/datasets/5f984ad18aca4af3faf20dc2/`, ODbL | 200 ; type, diamètre, situation. Ni débit ni disponibilité |
| Pistes, citernes, barrières DFCI | catalogue `https://www.data.gouv.fr/api/1/datasets/?q=DFCI` | 200 ; 22 jeux (Gard, Hérault, Corse…), **aucun pour le 66**. BD TOPO : attributs vides dans le 66 (`incendie-donnees.md`) |
| Catalogues régionaux | `ckan.openig.org` ; `https://catalogue.picto-occitanie.fr/geonetwork/srv/fre/csw` (requête `GetRecords`, joker `*`) | **corrigé au contrôle** : openig, nom introuvable ; Picto-Occitanie répond (200). « DFCI » : 82 fiches, « incendie » : 321, « hydrant » : 0. Pour le 66, ni piste, ni citerne, ni point d'eau, mais **trois couches de l'État utiles** : aléa incendie de forêt et de végétation (`L_ALEA_FEU_PAR_COM_S_066`, 2022, cinq classes, exploitable au 1/10 000 d'après sa fiche, Licence Ouverte 2.0, archive de 7,7 Mo), massifs forestiers (2021), bande des 200 m soumise au débroussaillement (2024, 3,0 Mo). Archives de l'aléa et de la bande de 200 m testées : 200, contenu non ouvert ; licence des deux autres couches non vérifiée |
| Préfecture du 66 (règlement de défense incendie, DFCI) | `https://www.pyrenees-orientales.gouv.fr/Publications/Enquetes-publiques-et-autres-procedures/Creation-d-une-servitude-de-passage-et-d-amenagement-DFCI` | **corrigé au contrôle** : le site répond (200). Il publie les procédures de servitude DFCI commune par commune (Argelès, Caixas, Céret, Collioure, Estagel…), en documents, sans couche départementale. Règlement de défense incendie : pas trouvé dans les pages ouvertes, non vérifié |

### 2.3 Santé, ordre public, hébergement, routes

| Nom | Producteur | Accès exact | Couverture 66, date | Licence | Test |
|---|---|---|---|---|---|
| **FINESS, activités autorisées** | Agence du Numérique en Santé ; conversion CSV par un tiers | officiel : `https://www.data.gouv.fr/api/1/datasets/69faffb8789b9dc5135058b1/` (JSON, 62 Mo) ; CSV : `https://www.data.gouv.fr/api/1/datasets/r/e72f5536-ed86-46e3-89da-da0451fc972c` | 5 services d'urgences, 1 SAMU, 1 SMUR et 1 antenne ; 01/12/2026 | Licence Ouverte 2.0 | 200 ; CSV lu au fil de l'eau (593 771 lignes), JSON officiel non dépouillé |
| **Accès aux soins urgents, par commune** | DREES | `https://data.drees.solidarites-sante.gouv.fr/explore/dataset/2943_diagnostic-d-acces-aux-soins-urgents/`, fichier « 31-12-2019.xlsx » | 226 communes ; fin 2019, ancien | Licence Ouverte 2.0 | 200 ; lu |
| **Géo'DAE, défibrillateurs** | Atlasanté | `https://www.data.gouv.fr/api/1/datasets/r/edb6a9e1-2f16-4bbf-99e7-c3eb6b90794c` (CSV, 83 Mo, quotidien) | 1 607 appareils | Licence Ouverte 2.0 | 200 ; lu au fil de l'eau (195 905 lignes) |
| **Gendarmeries accueillant du public** | ministère de l'Intérieur | `https://www.data.gouv.fr/api/1/datasets/r/061a5736-8fc2-4388-9e55-8cc31be87fa0` (CSV, quotidien) | 35 unités, horaires | Licence Ouverte | 200 ; lu |
| **Hélistations, aérodromes** | IGN | WFS, `BDTOPO_V3:aerodrome` | 9 héliports, 4 aérodromes en service (aéroport compris), 1 fermé, 8 altisurfaces | Licence Ouverte 2.0 | 200 ; un héliport cartographié n'est pas forcément utilisable la nuit ni par les secours |
| **Salles et gymnases (Data ES)** | ministère des Sports | `https://equipements.sports.gouv.fr/api/explore/v2.1/catalog/datasets/data-es/records?where=dep_code='66'` | 3 936 équipements ; 111 gymnases ou salles polyvalentes de 400 m² et plus, 67 communes | Licence Ouverte 2.0 | 200 |
| **Isochrones et itinéraires** | IGN | `https://data.geopf.fr/navigation/isochrone?resource=bdtopo-valhalla&point=2.7077,42.77495&costType=time&costValue=900&profile=car&direction=departure&timeUnit=second` | réseau du 28/12/2026 | à confirmer ; 10 requêtes par seconde au plus | 200 ; environ 2 100 appels, sans blocage |
| **Tronçons de route** | IGN | WFS, `BDTOPO_V3:troncon_de_route`, attribut `vitesse_moyenne_vl` | 191 045 tronçons | Licence Ouverte 2.0 | 200 ; comptés, non téléchargés |

### 2.4 Pièges constatés

- **Centres de secours.** Entre la carte du SDIS et la BD TOPO, l'écart médian est de 77 m, mais 15 centres sur 41 dépassent 150 m : Saint-Paul 803 m, Cerdagne 810 m, Vernet 1 086 m (bâtiment déplacé, sans doute). Trois centres d'OpenStreetMap (Pollestres, Trouillas, Maureillas), dont un encore présent dans la BD TOPO, ne figurent pas dans la liste du SDIS. La chambre régionale des comptes en comptait 50 en 2018 [4], il y en a 41 aujourd'hui. Garder la liste du SDIS et contrôler chaque position sur photo aérienne.
- **Gendarmerie de Prades** : le fichier officiel la place en Cerdagne, à 47 km. Celle du Soler s'écarte de 2,3 km de la BD TOPO. Recouper toujours les deux.
- **Défibrillateurs.** Sur 1 607 appareils situés dans le 66, 1 446 sont validés, uniques et déclarés en service. Seuls 435 sont annoncés accessibles 24 h sur 24, et 433 sont en extérieur en accès libre. 347 n'ont aucune maintenance déclarée depuis deux ans. Sept communes n'en ont aucun rattaché à leur code : Bouleternère, Camélas, Corbère-les-Cabanes, Lamanère, Ortaffa, Rigarda, Terrats. C'est peut-être un défaut de déclaration.

## 3. Méthode et valeurs

### 3.1 Les morceaux d'un délai

`arrivée = traitement de l'appel + mobilisation + route`

| Délai moyen, données 2023 [3] | Pyrénées-Orientales | France | France, 90 % des cas sous |
|---|---|---|---|
| Traitement de l'appel | 3 min 00 s | 2 min 28 s | 3 min 14 s |
| De l'alerte du centre à l'arrivée, toutes interventions | 11 min 38 s | 12 min 20 s | 16 min 48 s |
| idem, incendies | 14 min 43 s | 15 min 16 s | 20 min 54 s |
| idem, secours à personne et accidents | 10 min 56 s | 11 min 53 s | 16 min 01 s |

Le ministère appelle la deuxième ligne « délai de route », mais sa définition va « de la diffusion de l'alerte à l'arrivée du 1er véhicule » : elle **contient la mobilisation**. En additionnant les moyennes du 66, on obtient environ 14 min 40 s entre l'appel et l'arrivée, et 17 min 45 s pour un incendie. Ce sont des déclarations des SDIS (87 réponses sur 97 pour le délai sur zone). Le département était à 11 min 46 s et 14 min 30 s deux ans plus tôt (données 2021) [5].

La mobilisation dépend du statut des équipes. Les sapeurs-pompiers de garde partent tout de suite, ceux d'astreinte rejoignent le centre « dans les meilleurs délais », sans durée écrite [6]. En 2023, les volontaires assurent 83 % du temps d'intervention dans le 66, 65 % en France [3]. Nous n'attribuons donc aucun temps de mobilisation à un centre donné.

### 3.2 Temps de route

Longueur du tronçon divisée par `vitesse_moyenne_vl`. Règle publiée par l'IGN [2], complétée au contrôle : autoroutes et voies de type autoroutier 67 à 125 km/h ; importance 1 et 2 : 80 hors agglomération, 50 en ville ; importance 3 : 75 et 50 ; importance 4 : 70 et 45 ; importance 5 : 55 et 40 ; **importance 6 : 10**. Puis des pénalités, plafonnées à 80 % quand elles se cumulent (densité du bâti 15 à 40 %, virages 10 ou 20 %, route de campagne de moins de 5 m 15 %, impasse 50 %, arrêt en bout de tronçon, écoles). Chemins à 1 km/h, routes empierrées à 10, voies privées ou réservées à 0.

Trois conséquences :

- C'est un **véhicule léger, route fluide**. Le SDACR prend la même convention [1]. Un camion-citerne en montagne est plus lent ; aucun coefficient sourcé n'a été trouvé, donc on affiche une marge de ± 20 %, du même ordre que l'écart entre calculateurs officiels (§ 4.3).
- Les pistes forestières fermées au public valent zéro. Le calcul ne dit rien de l'accès réel des pompiers en forêt.
- Le règlement opérationnel découpe le département en carrés de 1 km, avec une liste ordonnée de centres par carré [6]. Le centre le plus proche sur la carte n'est pas forcément celui qui part.

**Affichage** : cinq classes de temps de route (moins de 5, 5 à 10, 10 à 15, 15 à 20, plus de 20 min), au carreau de 200 m, avec le texte « temps de route théorique d'un véhicule léger, sans mobilisation ni embouteillage ».

### 3.3 Routes coupées par une crue, un feu ou un éboulement

Le service de l'IGN ne sait pas interdire une zone dessinée : il n'écarte que des catégories (autoroutes, tunnels, ponts, largeur…). Il faut donc le graphe local de `routes-trafic.md` : retirer les tronçons touchés, relancer Dijkstra depuis les 41 centres, les urgences et le SMUR, puis compter les habitants sans aucun accès et ceux qui perdent plus de 5, 15 et 30 minutes. Le service officiel sert de contrôle, route ouverte. Dans ce cas, prendre aussi les secours venus de l'Aude, de l'Ariège et d'Espagne, sinon l'isolement de la Cerdagne est exagéré.

### 3.4 Saturation

Le délai moyen suppose qu'un équipage est libre. Le SDACR donne un repère public : hors avions nationaux, le SDIS peut répondre seul à un feu d'**une centaine d'hectares avec des enjeux modérés** ; au-delà, dans la durée, il lui faut des renforts [1]. Règle proposée : si l'emprise simulée dépasse 100 ha, ou si plusieurs communes sont touchées en même temps, l'outil retire les délais et affiche « moyens départementaux probablement saturés, renforts nécessaires ». Pas de modèle de file d'attente : il faudrait les effectifs du jour, qui ne doivent pas être publiés.

### 3.5 Moyens aériens

| Appareil | Nombre | Emport | Vitesse | Source |
|---|---|---|---|---|
| Canadair CL-415 | 12 | 6 000 litres, écope sur l'eau | 330 km/h | [7] |
| Dash 8 | 8 | 10 000 litres, retardant, recharge au sol | 650 km/h | [7] |
| Beechcraft 200 | 3 | aucun, coordination | 445 km/h | [7] |
| Hélicoptère bombardier d'eau du SDIS 66 | 2 l'été, 340 largages en 2025 | non trouvé | non trouvé | [8] [9] |

Chiffres nationaux de juillet 2023, à actualiser. La base principale est à Nîmes. Perpignan est à 169 km à vol d'oiseau : **31 minutes de vol en Canadair, 16 en Dash** (notre calcul, à vitesse maximale, sans la décision, le décollage, l'écopage ni un feu concurrent). L'été, des avions patrouillent déjà chargés (guet aérien armé), ce qui supprime le délai de décollage [7]. En 2022 la disponibilité était de 89,2 % pour les Canadair et 87,9 % pour les Dash, mais le Sénat précise que ce taux ne compte pas les avions abîmés en opération [7].

Usage honnête : une fiche d'information et un débit théorique. Une noria compte en général quatre Canadair [7], soit 24 000 litres par tour ; avec un tour de 10 minutes (hypothèse), 144 000 litres par heure. On n'en déduit pas de surface éteinte.

### 3.6 Santé

- **Urgences ouvertes** selon FINESS : centre hospitalier et clinique Saint-Pierre à Perpignan, Saint-Roch à Cabestany, Vallespir à Céret, Saint-Michel à Prades. Pour Saint-Pierre, l'autorisation affichée s'arrête au 06/11/2026 alors que l'activité reste notée active : à contrôler.
- **SMUR** : Perpignan, et une antenne à l'hôpital de Puigcerdà, en Espagne, pour la Cerdagne. Le fichier DREES de 2019 ne la compte pas.
- **Temps de route jusqu'au centre hospitalier de Perpignan** (notre calcul) : 45 % des habitants à 20 minutes, 69 % à 30, 85 % à 40, 93 % à 60.
- **Plus de 30 minutes d'un soin urgent** (DREES, fin 2019) : 6,9 % de la population si l'on compte urgences et SMUR, 2,3 % (29 communes) avec les médecins correspondants du SAMU, aucune commune avec l'hélicoptère [10].

### 3.7 Hébergement d'urgence

`places = surface utile / surface par personne`. Repère du HCR pour un abri d'urgence : 3,5 m² par personne au chaud, 4,5 à 5,5 m² en climat froid [11]. Les 111 gymnases et salles polyvalentes de 400 m² et plus totalisent 113 898 m², soit 20 700 à 25 300 places **théoriques** à 4,5–5,5 m². La surface déclarée n'est pas toute utilisable, et rien ne dit que ces salles soient hors zone inondable, chauffées ou retenues par la mairie. Calcul utile : combien restent hors de la zone touchée et accessibles par la route. Aucune norme française n'a pu être ouverte : non vérifié.

## 4. Cas de validation

### 4.1 La population à 15 minutes d'un centre

| Temps de route | Isochrones IGN (moteur Valhalla), 10 885 carreaux, 471 518 habitants | Itinéraires IGN (moteur OSRM), 300 lieux tirés selon la population |
|---|---|---|
| 5 min | 28,1 % | 15,7 % |
| 10 min | 76,9 % | 54,7 % |
| **15 min** | **97,9 %** | **95,3 %** (± 2,4) |
| 20 min | 99,6 % | 99,3 % |
| Moyenne | 7,4 min | 9,2 min |

Le SDIS annonce « plus de 95 % » [1], et 95 % dans son rapport 2025 [8] : **concordant**. Les deux moteurs s'écartent beaucoup à 5 et 10 minutes. N'afficher ces seuils qu'avec cette réserve. Ajouté au contrôle : l'IGN conseille lui-même d'utiliser plutôt les ressources OSRM que Valhalla [2]. En cas de doute, retenir donc la colonne de droite, la plus prudente.

### 4.2 Le « Mas Sabole »

Le SDACR décrit ce secteur (Villemolaque, Passa, Tresserre, Saint-Jean-Lasseille, Bages, Trouillas) comme situé à l'extrémité des 15 minutes de trois centres [1]. Notre calcul donne, depuis le centre le plus rapide : 14,6 ; 17,0 ; 13,7 ; 14,7 ; 16,0 et 10,1 minutes. Cinq communes sur six sont bien à la limite, Trouillas non.

### 4.3 Deux calculateurs officiels

Temps jusqu'aux urgences les plus proches, IGN contre DREES (distancier INSEE), sur 222 communes : l'IGN est plus long de 18 % (rapport médian), 4,2 minutes en médiane ; 80 % des écarts vont de − 0,6 à + 9,6 minutes. Les plus gros (Caudiès, Prugnanes, Fenouillet) viennent sans doute d'urgences situées hors du 66, que nous n'avons pas incluses. De son côté, le SDACR écrit que 98 % des habitants sont à moins de 30 minutes d'un soin urgent [1] ; le fichier DREES redonne 97,7 %.

### 4.4 Cohérence avec le délai réel

11 min 38 s constatées, moins 7,4 à 9,2 minutes de route calculées : il reste **2,4 à 4,2 minutes** pour la mobilisation et la recherche de l'adresse. C'est plausible, sans être une preuve : les interventions ne sont pas réparties comme les habitants.

### 4.5 Jours de crise

- **RN 116, 2020** : route entièrement coupée près de quatre mois par un mouvement de terrain, Cerdagne et Capcir isolés de leur accès principal [1]. Test à faire avec § 3.3 : le calcul doit retrouver cet isolement et le détour par l'Aude.
- **Saint-André, août 2023** : 833 appels entre 17 h et 21 h, quand la moyenne de 2022 est de 608 par jour ; 3 500 évacués, dont 2 000 campeurs dans trois points de regroupement [12].
- **Tempêtes du 12 au 20 février 2026** : 1 724 interventions en neuf jours contre 908 un an plus tôt, renforts venus d'autres départements [13].

Ces deux derniers cas montrent pourquoi le délai moyen ne s'applique plus en crise.

## 5. Limites, ce qu'il ne faut pas affirmer, ce qu'il ne faut pas publier

### Ne pas affirmer

- « Les pompiers arrivent chez vous en 9 minutes. » On connaît un temps de route théorique et une moyenne départementale.
- « Cette commune est mal défendue. » Le temps de route ignore la garde, les renforts, l'hélicoptère et les centres voisins.
- « Il n'y a pas de poteau incendie ici », à partir d'OpenStreetMap.
- « Avec deux Canadair, le feu s'arrête là. »
- « Ce gymnase accueillera 300 personnes. » C'est au maire de le décider.
- « Ce défibrillateur fonctionne. » L'état est déclaré par le propriétaire. En cas d'urgence, l'écran renvoie au 15, au 18 et au 112.
- « Validé par le SDIS 66 » : personne au SDIS n'a relu ce travail.

### Trois niveaux de diffusion

| Niveau | Quoi | Pourquoi |
|---|---|---|
| **Public** | centres de secours, urgences, brigades ouvertes au public, défibrillateurs ; moyenne départementale des délais ; classes de temps de route | déjà diffusé par les services eux-mêmes |
| **Agrégé, avec accord du SDIS et de la commune** | points d'eau (nombre par commune, distance par classe) ; salles d'accueil ; temps d'accès pendant une coupure | utile aux mairies ; l'exactitude engage la responsabilité |
| **Jamais dans l'outil public** | effectifs par centre et par heure, même s'ils figurent dans un document en ligne ; carte des secteurs à découvert ; poteaux hors service, débits, pressions ; citernes et barrières DFCI et leur état ; positions des groupes prépositionnés ; relais radio, centre d'appels, carburant ; réservoirs d'eau potable (la BD TOPO en contient) ; centres ou hôpitaux présentés comme inondables ou coupés, un par un ; noms et téléphones | réunis sur une carte, ces éléments disent où et quand les secours sont faibles. D'autres départements publient l'état de leurs poteaux : ici, la décision revient au SDIS 66 et aux communes, pas à nous |

Repère de droit : la commission d'accès aux documents administratifs juge le règlement opérationnel et le schéma d'analyse d'un SDIS communicables, **sauf les mentions qui porteraient atteinte à la sécurité publique ou des personnes** (avis 20174919, article L. 311-5 du code des relations entre le public et l'administration). Même position pour une étude de réseau de poteaux incendie (avis 20214673 et 20214674) [14]. Être communicable à qui le demande ne veut pas dire bon à croiser et à cartographier. Légifrance répond 403 depuis ce serveur : les articles sont cités d'après ces avis.

Données personnelles : le SDIS 66 a signalé un vol de bilans de victimes couvrant 2023 à septembre 2026 [15]. L'outil ne demande et ne stocke aucune donnée d'intervention à l'adresse.

## 6. Cas d'usage

1. **Exercice communal.** Une crue ou un éboulement coupe une route : quels quartiers perdent l'accès aux secours, à l'hôpital, à la salle d'accueil, et combien d'habitants cela représente. Version détaillée réservée à la mairie et au SDIS.
2. **Zones éloignées.** Repérer les hameaux à plus de 15 ou 20 minutes, pour y former aux premiers gestes. C'est un axe écrit du SDACR [1].
3. **Défibrillateurs.** Donner à chaque mairie ses appareils non accessibles la nuit, mal placés ou sans maintenance déclarée. Utile tout de suite, faible risque.
4. **Salles d'accueil.** Tester quelles salles restent hors zone inondable et hors du feu simulé, pour préparer le plan de sauvegarde.

Ordre de réalisation : liste contrôlée des 41 centres et des 5 urgences ; isochrones calculées une fois et enregistrées ; coupures avec le graphe local ; défibrillateurs. À demander au SDIS 66 : relecture de la méthode, délais par bassin, points d'eau agrégés. À la DDTM : réseau DFCI, en usage restreint.

## 7. Sources

Contrôle contradictoire du 29/12/2026. Relus à la source : délais du ministère (éditions 2022 et 2024), phrases du SDACR et du règlement opérationnel, chiffres du Sénat, surfaces du HCR, 1 724 et 908 interventions. Requêtes refaites : interventions 2024, gendarmeries (35), équipements sportifs (3 936), tronçons (191 045), défibrillateurs (1 621 ce jour, 1 460 valides, 439 en continu). Non recontrôlés : calculs de temps de route du § 4, FINESS, DREES, rapport d'activité 2025 (images). Attention : le site du SDIS renvoie 404 à certains robots (agent « Mozilla/5.0 » seul) et 200 à un navigateur ; ce 404 ne veut pas dire que le document a disparu.

- [1] SDIS 66, SDACR 2023-2028 : https://www.sdis66.fr/wp-content/uploads/2023/11/SDACR-2023-2028.pdf
- [2] IGN, calcul d'itinéraire, règle des vitesses : https://cartes.gouv.fr/aide/fr/guides-utilisateur/utiliser-les-services-de-la-geoplateforme/calcul-itineraire/ ; capacités du service : https://data.geopf.fr/navigation/getcapabilities
- [3] Ministère de l'Intérieur, statistiques des services d'incendie et de secours, édition 2024 (données 2023), p. 59, 60 et 66 : https://www.interieur.gouv.fr/sites/minint/files/medias/documents/2025-09/StatsSDIS24BD.pdf
- [4] Chambre régionale des comptes Occitanie, SDIS 66, 2018 : https://www.ccomptes.fr/sites/default/files/imported_pdf/2018-07-19/OCR2018-33.pdf
- [5] Idem [3], édition 2022 (données 2021) : https://www.interieur.gouv.fr/sites/minint/files/medias/documents/2025-09/StatsSDIS22BD.pdf
- [6] SDIS 66, règlement opérationnel, articles 19 et 34 : https://www.sdis66.fr/wp-content/uploads/2026/01/SDIS-RO-brochure-dec2025-WEB2.pdf
- [7] Sénat, rapport n° 838 (2022-2023), flotte de bombardiers d'eau : https://www.senat.fr/rap/r22-838/r22-838_mono.html
- [8] SDIS 66, rapport d'activité 2025 : https://www.sdis66.fr/wp-content/uploads/2026/10/RAPPORT-DACTIVITE-2025.pdf
- [9] SDIS 66, dispositif estival 2026 : https://www.sdis66.fr/a-la-une/dispositifestival2026/
- [10] DREES, diagnostic d'accès aux soins urgents : https://data.drees.solidarites-sante.gouv.fr/explore/dataset/2943_diagnostic-d-acces-aux-soins-urgents/
- [11] HCR, normes d'abri d'urgence : https://emergency.unhcr.org/emergency-assistance/settlement-and-shelter/guidance-shelter/emergency-shelter-solutions-and-standards
- [12] SDIS 66, retour d'expérience de Saint-André, version grand public : https://ledepartement66.fr/wp-content/uploads/2024/11/SDIS-RETEX-Saint-Andre-Version-GRAND-PUBLIC-LABO-PO-1.pdf
- [13] SDIS 66, bilan des tempêtes de février 2026 : https://www.sdis66.fr/wp-content/uploads/2026/02/Bilan-tempetes-2026.pdf
- [14] CADA, avis et conseils (base ouverte) : https://www.data.gouv.fr/api/1/datasets/53698f37a3a729239d2036a0/
- [15] SDIS 66, information publique : https://www.sdis66.fr/information-publique-vol-de-donnees/
- Cour des comptes, personnels des SDIS, 2019 (délais variables selon les SDIS) : https://www.ccomptes.fr/sites/default/files/2023-10/20190326-rapport-personnels-SDIS-securite-civile.pdf ; référé sur la flotte aérienne, 2022 : https://www.ccomptes.fr/sites/default/files/2023-10/20221003--S2022-1353-flotte-aerienne-securite-civile.pdf
- Population au carreau de 200 m (2021) : `https://data.geopf.fr/wfs/ows`, couche `IGNF_CARTO-SP_CARREAU-200m:indicateurs`. L'IGN intitule cette couche « tests » : refaire le calcul avec le fichier INSEE avant de publier (`population-enjeux.md`).

Non vérifié, à obtenir : règlement départemental de défense incendie du 66, réseau DFCI en couche départementale, délais par bassin ou par commune, référentiel national de défense incendie (Légifrance fermé au serveur), liste actuelle des bases d'hélicoptères, lieux d'accueil des plans communaux de sauvegarde.
