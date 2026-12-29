# Outils existants de risques et de crise : qui fait quoi, à quel prix, et la place qui reste

Étude du 29/12/2026. Accès testés ce jour. « Non vérifié » : je n'ai pas pu lire l'information à la source. « Calcul maison » ou « essai maison » : fait pour cette note, sans relecture extérieure.

Limite de la recherche : le quota de recherches web était épuisé dès le départ. J'ai travaillé par accès direct aux sites des éditeurs, aux dépôts de code et aux données ouvertes des marchés publics. Des outils concurrents peuvent donc manquer. Quand j'écris « je n'ai pas vu », cela ne prouve pas que la chose n'existe pas.

## 1. Verdict

**Un outil 3D de préparation, commune par commune et tous risques, a une place crédible dans le 66, à condition de rester hors du temps réel et d'afficher d'abord les cartes officielles. Le présenter comme nouveau parce qu'il simule un feu ou une crue dans le navigateur ne serait pas crédible : cela existe déjà.**

Quatre faits changent le positionnement :

1. **Le feu 3D dans le navigateur existe, gratuit, et marche dans le 66.** Le CNRS et l'Université de Corse publient « ForeFire Scenario Studio ». Je l'ai fait tourner sur un secteur du département (section 4).
2. **Le feu commune par commune se vend déjà en France.** ARIA FireCaster affiche ses prix (200 € HT par mois pour les collectivités) et propose une offre « Territoire » par communauté de communes et par commune, avec volet pour le plan communal de sauvegarde (PCS).
3. **L'État finance un socle national de jumeaux numériques, JUNN** (IGN, Cerema, Inria), 40 M€ dont 25 M€ de France 2030. La « résilience face aux risques naturels » fait partie de ses sept cas d'usage prioritaires.
4. **Le bassin de la Têt s'équipe.** Le syndicat mixte de la Têt a lancé en avril 2026 un marché d'outils de surveillance, de prévision, d'alerte et de gestion de crise. Aucun avis d'attribution trouvé au BOAMP le 29/12/2026.

| Terrain | Déjà occupé par | Pour nous |
|---|---|---|
| Alerte et suivi en temps réel | Vigicrues, APIC et Vigicrues Flash (gratuits, publics), Predict | **ne pas y aller** : responsabilité trop lourde |
| Appel de masse à la population | F24 (ex-Gedicom), Cedralis, CII Télécom | ne pas y aller |
| Rédaction et suivi du PCS | Numérisk, à partir de 500 € par an | ne pas refaire, prévoir un export |
| Simulation de feu | CNRS (gratuit), ARIA FireCaster (payant) | utile dans l'ensemble, pas un argument à lui seul |
| Eau et relief dans le navigateur | SCALGO Live (données IGN), FastFlood | idem |
| Scénarios multirisques en 3D, en français, par commune, pour s'exercer et expliquer | je n'ai vu personne avec cet ensemble | **la place à prendre** |

## 2. Données et accès testés

| Nom | Producteur | URL d'accès exacte | Format | Résolution | Couverture du 66, date | Licence | Test du 29/12/2026 |
|---|---|---|---|---|---|---|---|
| Vigilance crues, tronçons | Vigicrues (État) | `https://www.vigicrues.gouv.fr/services/InfoVigiCru.geojson` | GeoJSON, 1,09 Mo | tronçon de cours d'eau, 348 en tout | Têt, Tech, Agly, Réart, plus la haute vallée de l'Aude ; mise à jour au moins 2 fois par jour | Licence Ouverte (lien en pied de site) | 200. **Pas d'en-tête CORS** : une page web ne peut pas le lire en direct, il faut passer par notre serveur |
| Vigilance, référentiel | Vigicrues | `https://www.vigicrues.gouv.fr/services/v1.1/TerEntVigiCru.json` | JSON | territoire | national | idem | 200 |
| Pluies et crues soudaines | Météo-France, Vigicrues | `https://apic-vigicruesflash.fr/` | page web | commune | national, certaines communes « non surveillées » | non vérifiée | 200 sur la page ; pas d'API publique essayée |
| Stations hydrométriques | Hub'Eau | `https://hubeau.eaufrance.fr/api/v2/hydrometrie/referentiel/stations?code_departement=66&format=json` | JSON | station | 105 réponses | non vérifiée | 206, CORS ouvert |
| Risques par commune | Géorisques, base GASPAR | `https://www.georisques.gouv.fr/api/v1/gaspar/risques?code_insee=66136` | JSON | commune | oui | non vérifiée ici | 200, CORS ouvert |
| DICRIM par commune | idem | `https://www.georisques.gouv.fr/api/v1/gaspar/dicrim?code_insee=66038` | JSON | commune | oui, mais année « 1900 » pour Canohès : date à ne pas afficher | idem | 200 |
| PCS par commune | idem | `https://www.georisques.gouv.fr/api/v1/gaspar/pcs` | | | | | **404**, ce point d'accès n'existe pas |
| Relief et combustible du simulateur corse | CNRS, Université de Corse | `https://forefire.univ-corse.fr/fftiles/42.5_2.5.fftile` (nom = coin sud-ouest) | binaire « FFTILE01 » | tuile de 0,5° ; maille interne non vérifiée | **8 tuiles sur 8**, de 0,9 à 5,9 Mo. *Complété au contrôle du 29/12/2026 : les 8 ont été testées une par une (200, de 0,88 à 5,9 Mo), **toutes datées du 10/11/2026**, et non deux sur huit. Les noms n'ont pas de zéro final : `42_2.fftile`, pas `42.0_2.0.fftile`* | **non trouvée** | 200 ; pas de CORS. Réutilisation à demander |
| Moteur ForeFire compilé pour navigateur | idem | `https://forefireapi.github.io/forefire/assets/forefire.wasm` | WebAssembly, 1,38 Mo | sans objet | sans objet | GPL-3.0 | 200, CORS ouvert |
| Annonces de marchés publics | DILA | `https://boamp-datadila.opendatasoft.com/api/explore/v2.1/catalog/datasets/boamp/records` | JSON | avis | jusqu'au 24/12/2026 dans nos réponses | non vérifiée | 200 |
| Données essentielles des marchés | Ministère de l'Économie | `https://data.economie.gouv.fr/api/explore/v2.1/catalog/datasets/decp-v3-marches-valides/records` | JSON | marché | s'arrête aux marchés notifiés en **février 2024** | Licence Ouverte 2.0 | 200 |

Sites en échec ce jour : OSIRIS-Inondation (503, « maintenance »), gedicom.fr (pas de réponse), firelab.org (pas de réponse), pages FlamMap du service forestier américain (403), page FEMA (403 depuis notre serveur, lue par un autre accès).

## 3. Les outils, un par un

### 3.1 Outils français pour les collectivités

**Numérisk** (La Rochelle). Plan communal et intercommunal de sauvegarde en ligne, cartographie des enjeux, main courante, retour d'expérience. Prix publiés sur le site, hors ou toutes taxes non précisé :

| Formule | Prix par an | Contenu |
|---|---|---|
| Découverte | 500 € | documents, annuaires, export PDF |
| Standard | 1 500 € | plus la cartographie interactive |
| Premium | 3 000 € | plus la gestion de crise, la main courante, la vigilance 24 h sur 24 |
| PICS | 4 000 € | version intercommunale reliée aux communes |
| Coop | 250 € | liaison entre plans |

S'y ajoutent un exercice de crise à partir de 1 700 €. *Contrôle du 29/12/2026, dans le JavaScript du site : les montants de 4 000 € (PICS), 1 700 € (exercice) et 500 € par jour (développement spécifique) sont retrouvés tels quels ; **les paliers 500, 1 500, 3 000 et 250 € n'ont pas été retrouvés** et restent non vérifiés. La phrase « 10 % de remise pour les adhérents SMACL » a été retirée : SMACL n'apparaît sur le site que comme partenaire, aucune remise n'y est écrite.* Les marchés complets coûtent bien plus : 193 525 € pour le Niortais (2025), 230 000 € pour Val Parisis (2026, avec rédaction des plans). Limite : je n'ai trouvé ni simulation d'aléa ni 3D dans le texte du site. Logiciel fermé.

**Predict Services et Wiki-Predict.** Prévision et conseil par des ingénieurs d'astreinte 24 h sur 24, espace web dédié, aide au PCS. Société installée à Castelnau-le-Lez, créée avec le soutien de Météo-France, Airbus et BRL. Application gratuite myPredict pour les particuliers. L'éditeur annonce 30 000 collectivités informées (chiffre non recoupé). Pas de tarif public, mais les marchés parlent :

| Acheteur | Montant publié | Durée | Par an (calcul maison) |
|---|---|---|---|
| Grand Narbonne, 2019 | 50 000 € | 60 mois | 10 000 € |
| Ville de Narbonne, 2023 | 78 386 € | 84 mois | 11 200 € |
| Ville d'Ajaccio, 2024 | 45 787 € HT | 24 mois | 22 900 € |
| Département de l'Hérault, 2023 | 120 000 € | 48 mois | 30 000 € *(non retrouvé au recontrôle du 29/12/2026 dans l'extrait DECP interrogé : **non vérifié**)* |
| Alès Agglomération, 2022 | 163 500 € | 36 mois | 54 500 € |
| Montpellier Métropole, 2021 | 348 000 € | 48 mois | 87 000 € |

Ces montants peuvent être des plafonds. Valeur réelle de Predict : l'expert au téléphone, pas la carte. Un logiciel seul ne la remplace pas.

**Gedicom, devenu F24 France.** Même entreprise au registre officiel (« F24 FRANCE (GE DI COM) »). Automate d'appels, SMS et courriels de masse. Pas de tarif public. Repères : 133 600 € sur 48 mois pour Toulon Provence Méditerranée (2022), 116 800 € sur 48 mois pour le golfe de Saint-Tropez (2019). Concurrents : Cedralis (46 700 € HT de part fixe au Havre en 2020), CII Télécom (166 000 € sur 36 mois à Besançon en 2023).

**OSIRIS-Inondation.** Logiciel gratuit d'aide au PCS inondation, avec exercice de crue simulé à partir d'une prévision. Porté par l'Établissement public Loire et l'EPAMA, avec le Cerema. Aujourd'hui le site répond 503, et l'adresse que j'ai essayée chez l'EP Loire renvoie 404. Ce qui précède vient donc d'une copie d'archive de décembre 2023, qui proposait la version 2.1 au téléchargement après inscription. **Ne pas compter dessus avant d'avoir joint ses porteurs** : une panne passagère reste possible. Licence non vérifiée.

**Vigicrues.** Service public gratuit de vigilance sur les cours d'eau surveillés. Dans le 66 : Têt, Tech, Agly, Réart. Vigicrues Flash couvre des petits cours d'eau, 11 000 communes, abonnement gratuit pour les collectivités (Sénat, 2024). Limites : pas de carte de profondeur dans ces flux, et rien sur les ravins non suivis.

**JUNN, le jumeau numérique de la France.** Lancé le 13 avril 2026. Socle commun de briques, standards ouverts (OGC, NGSI-LD), appels à projets dotés de 2,3 M€ au plus. Consortium de 14 partenaires selon l'IGN, 15 selon le Cerema, coordonné par 1Spatial France. Premier appel ouvert la semaine du 14 décembre 2026, sur la santé des forêts. L'objectif affiché était « un premier ensemble opérationnel d'applications à l'horizon fin 2026 ». Je n'ai pas vu d'application ouverte au public ; le site se réduit à une page que mon outil n'a pas pu lire *(retesté le 29/12/2026 : `https://junn-france.fr/` répond bien 200, mais la page est construite en JavaScript, rien d'exploitable en ligne de commande)*. Prix et licence du socle : non vérifiés.

**SYNAPSE.** Non identifié avec certitude. Je n'ai trouvé aucune page officielle ouverte sous ce nom, ni dans deux rapports du Sénat (inondations 2024, feux 2022), ni dans les marchés publics. Ne rien écrire à son sujet avant d'avoir une source.

### 3.2 Jumeaux numériques urbains

Ils servent d'abord à l'urbanisme, aux réseaux et à la concertation. Ordres de grandeur dans les marchés publics :

| Collectivité | Objet | Montant |
|---|---|---|
| Rennes Métropole, 2022 | plateforme appuyée sur un jumeau numérique, 30 mois | 981 212 € |
| Pays de Montbéliard, 2022 | jumeau numérique de données, 36 mois | 435 118 € |
| Montpellier, ville et métropole, 2023 | mise à jour du socle, via l'UGAP | 140 000 € et 160 000 € |
| Cotentin, 2026 | orthophoto précise, données de base, potentiel solaire | plafond 1,6 M€ |

Aucun marché trouvé dont le titre associe jumeau numérique et inondation. Ces budgets sont hors de portée d'une petite commune : c'est un argument pour un outil léger à données ouvertes.

### 3.3 Feu

| Outil | Ce qu'il fait | Licence | Prix | Limites |
|---|---|---|---|---|
| **ForeFire** (CNRS, Corse), v2.6.0 du 28/10/2026 | front de feu, modèles Rothermel et Balbi, couplage avec l'atmosphère. Fonctionne en C++, en Python et dans le navigateur | GPL-3.0 | gratuit | version navigateur dite « expérimentale » par ses auteurs |
| **ForeFire Scenario Studio** | la même chose en page web : départ de feu, vent, coupe-feu, largages, vue 3D | moteur GPL ; tuiles sans licence trouvée | gratuit | réglages grossiers par défaut, voir section 4 |
| **ARIA FireCaster** | service commercial bâti sur ForeFire : prévision AROME, relief à 10 m, bâtiments menacés, débroussaillement, rapport par commune | fermé | Studio Pro 200 € HT par mois (1 000 simulations par an) ; API 150 à 250 € HT par mois ; Territoire sur devis ; engagement 12 mois | couverture annoncée France et Corse, non testée |
| **FlamMap** (service forestier américain) | temps de parcours minimal, probabilité de brûler | non vérifiée | non vérifié | vent et humidité **constants pendant tout le calcul** ; logiciel de bureau |
| **ELMFIRE** 1.1, août 2026 | propagation à grande échelle, calcul parallèle, feu urbain | AGPL-3.0 **avec clause interdisant la vente** | licence commerciale séparée | **à écarter** pour un produit payant |
| **Behave** (service forestier américain) | formules de vitesse et d'intensité, C++ | *« domaine public » **non vérifié** : aucun fichier LICENSE dans le dépôt `firelab/behave` au contrôle du 29/12/2026, et GitHub renvoie `NOASSERTION`. À éclaircir avant toute réutilisation* | gratuit | un point, pas une carte |
| **WindNinja** (idem) | vent affiné par le relief | domaine public | gratuit | à calculer d'avance sur un serveur |

OPEN DFCI, la plateforme publique des équipements de défense contre l'incendie, intègre aussi ForeFire selon ses auteurs. Les simulations n'y sont pas visibles sans compte.

### 3.4 Impact, séisme, eau

| Outil | Ce qu'il fait | Licence | Prix | Limites pour nous |
|---|---|---|---|---|
| **CLIMADA** (ETH Zurich), v6.2.0 | impact = aléa × enjeux × courbe de dommage, coût-bénéfice des mesures, incertitude | GPL-3.0 | gratuit | Python ; données mondiales d'environ 4 km, trop grossières pour une commune |
| **OpenQuake** (GEM), v3.26.2 | aléa et risque sismiques, la référence ouverte | AGPL-3.0 | gratuit | serveur ; à utiliser pour préparer et vérifier nos cartes |
| **HAZUS** (FEMA), v7.2 | dommages bâtiment, pertes, victimes : séisme, inondation, ouragan | logiciel non libre ; annexe FAST en GPL-3.0, arrêtée | prix non précisé ; **exige ArcGIS Pro** | inventaires américains, courbes à ne pas copier sur du bâti catalan |
| **InaSAFE** (Indonésie, Australie, Banque mondiale), 5.0.3 | extension QGIS : population et bâti touchés, besoins minimaux | GPL-3.0 | gratuit | dernière version publiée en novembre 2021 |
| **RiskScape** (Nouvelle-Zélande), 1.14.0 | moteur multirisque très souple, en ligne de commande | AGPL-3.0, avec mention « **recherche seulement** » | gratuit ; plateforme en ligne payante, prix non publié | contacter l'éditeur avant tout autre usage |
| **SFINCS** (Deltares), v2.5.0 | crue, pluie et submersion en calcul rapide | GPL-3.0 | gratuit | Fortran, à lancer sur un serveur |
| **FastFlood** | simulation de crue dans le navigateur | code source non trouvé | 0 €, 5 000 € et 9 500 € par an | annonce « 20 000 fois » puis « 1 500 fois » plus rapide, et « 97 % » de précision : promesses commerciales. *Revérifié le 29/12/2026 : les trois prix (Free 0 €/an, Premium 5 000 €/an, Professional 9 500 €/an) et les trois formules de langage sont sur la page. Un quatrième palier, non cité ici, existe : **Educational à 35 €/mois*** |
| **SCALGO Live** | ruissellement et relief dans le navigateur ; France couverte avec le relief IGN à 1 m | service commercial | selon la population, sur devis | pensé pour l'aménagement, pas pour la crise |

### 3.5 Briques réutilisables dans un navigateur

| Brique | Rôle | Licence | Avis |
|---|---|---|---|
| three.js | moteur 3D, déjà celui de notre outil | MIT | **garder comme base** |
| iTowns | cartes, relief et 3D géographiques sur three.js ; lit WMS, WMTS, 3D Tiles | MIT et CeCILL-B | utile pour brancher les flux IGN |
| 3DTilesRenderer | grands modèles 3D dans three.js | Apache-2.0 | utile si le bâti devient lourd |
| CesiumJS | globe 3D | Apache-2.0 | code libre, mais le service Cesium ion est payant pour un usage commercial (149 $ par mois) |
| MapLibre, deck.gl | carte 2D, couches de données | BSD-3, MIT | bien pour une vue 2D de secours |
| geotiff.js, PMTiles | lire des rasters et des tuiles sans serveur | MIT, BSD-3 | bien pour des résultats calculés d'avance |
| ForeFire en WebAssembly | moteur de feu, 224 Ko une fois compressé | **GPL-3.0** | choix de licence à faire avant, voir ci-dessous |

**Méthode d'assemblage conseillée.** Calcul lourd d'avance sur serveur (SFINCS ou notre modèle d'eau, WindNinja, OpenQuake), résultats stockés en fichiers légers, affichage et réglages simples dans le navigateur. À mon sens, un outil libre lancé sur notre serveur pour produire des cartes n'impose pas sa licence à notre page ; à faire confirmer avant de vendre.

**Attention à la GPL.** Livrer ForeFire dans la page revient à le distribuer. La fondation qui publie la GPL dit que des modules partageant la même mémoire forment presque sûrement un seul programme, que des échanges par canal séparé indiquent plutôt deux programmes, et que la limite relève d'un juge. Trois issues propres : publier notre code en GPL, demander un accord au CNRS, ou garder notre moteur et se servir de ForeFire seulement comme témoin. **Je conseille la troisième pour commencer.** L'AGPL (OpenQuake, RiskScape) vise aussi l'usage par le réseau d'une version modifiée.

## 4. Cas de validation

**Essai maison : ForeFire Scenario Studio dans le 66.** Navigateur sans écran, un seul point de départ près de 42,70° N et 2,60° E, vent constant de 50 km/h du nord-ouest, humidité 10 % (mort) et 100 % (vivant), aucun moyen de lutte, une tuile de 5,7 Mo.

| Modèle | Réglage | Durée simulée | Surface | Attente |
|---|---|---|---|---|
| Rothermel | rapide (par défaut) | 1 h | 4 943 ha | environ 1 s |
| Rothermel | standard | 1 h | 4 459 ha | environ 11 s |
| Farsite | standard | 1 h | 676 ha | environ 6 s |
| Balbi 2015 | standard | 1 h | 24 ha | environ 2 s |
| Rothermel | rapide | 6 h | 13 783 ha, feu arrêté par le bord du domaine | moins de 4 s |

**Même moteur, même scénario : le résultat varie d'un facteur 187 selon le modèle.** C'est un essai unique, avec les autres réglages par défaut et sans vérifier que chaque modèle lit bien le même combustible. Il ne dit pas quel modèle a raison. Il montre qu'une surface brûlée affichée seule n'a pas de valeur. À comparer à l'échelle réelle : le feu de juillet documenté dans `incendies-historiques.md` a gagné 2 850 ha en 7 h 30, avec des secours sur place.

**Publié.** Filippi et al. (2014) ont comparé quatre modèles sur 80 feux, soit 320 simulations sans réglage. Les auteurs parlent d'un « large éventail » de performances, avec de mauvais résultats attendus en contexte opérationnel. Les modèles les plus complexes font mieux que les empiriques. *Précisé au contrôle du 29/12/2026 : les 80 feux sont **tous corses**, et non « méditerranéens » au sens large — c'est important pour nous, le combustible et le relief corses ne sont pas ceux des Albères ou des Corbières. La mention « données et code annoncés comme libres » n'a pas été retrouvée dans l'article : **non vérifiée**.* C'est le banc d'essai à reprendre pour notre module feu.

**Rejeu chez un concurrent.** Le site d'ARIA montre un feu simulé sans intervention à 82 ha pour 57 ha réels. C'est présenté comme un scénario de démonstration, donc pas une preuve.

**Contrôles à faire chez nous**
1. Même départ, même vent : notre feu contre ForeFire avec ses trois modèles, et afficher la fourchette.
2. Notre crue contre la carte officielle, puis contre SFINCS sur un même tronçon.
3. Notre séisme contre OpenQuake sur un scénario.

## 5. Limites, et ce qu'il ne faut pas affirmer

- « Premier simulateur de risques 3D dans le navigateur » : **faux** pour le feu, et sans doute pour l'eau.
- « Personne ne le fait dans le 66 » : non prouvé. Des marchés récents existent autour de la Têt et le résultat n'est pas connu.
- « Aide à la décision en temps réel » ou « alerte » : à ne pas dire. Ces rôles reviennent au maire, au préfet, à Vigicrues et à Météo-France.
- « Compatible JUNN » : pas avant d'avoir lu leurs spécifications. « Conçu avec des standards ouverts » suffit.
- « Validé scientifiquement » : seulement risque par risque, avec le cas, le score et le relecteur.
- Une seule surface, un seul nombre de victimes : toujours une fourchette et ses hypothèses.
- Les prix ci-dessus viennent de pages et d'avis publics. Plafonds et montants réellement payés se confondent parfois, et le hors taxes n'est pas toujours précisé.
- Le fichier des données essentielles s'arrête début 2024. Pour la suite, seul le BOAMP a été consulté, et il ne montre pas les petits achats.
- L'obligation de PCS (loi dite Matras, article 6) est lue sur le site de Predict, qui la date du 7/10/2021. Le texte et sa date sont à contrôler sur Légifrance, qui a répondu 403.
- Ne pas afficher publiquement les points faibles des ouvrages, les accès de secours ni les listes de personnes vulnérables, même si un concurrent en montre une partie.

## 6. Cas d'usage retenus

1. **Exercice de crise communal.** Jouer une crue de la Têt ou un feu par tramontane en salle, avec les rues de la commune à l'écran. Repère de prix : Numérisk vend un exercice à partir de 1 700 €.
2. **Relecture d'un PCS.** Croiser chaque scénario avec les lieux d'accueil et les routes, puis exporter une page PDF et un GeoJSON pour l'outil de PCS déjà en place.
3. **Information des habitants.** Rendre lisibles les cartes officielles et le DICRIM en réunion publique ou en classe.
4. **Aide au cahier des charges.** Donner à une petite commune ou à un syndicat une base commune avant de payer une étude hydraulique.

**Place et prix repère.** Entre 500 et 4 000 € par an, une commune trouve déjà un PCS en ligne ; à 2 400 € HT par an, un simulateur de feu. Un outil 3D multirisque doit se situer dans cette zone et venir en complément. Les interlocuteurs logiques dans le 66 sont les intercommunalités et les syndicats de rivière avant les petites communes seules.

**Le marché de la Têt donne la mesure de la demande.**
- Étude de faisabilité confiée en janvier 2022 : 65 350 €. *(Non retrouvé au recontrôle du 29/12/2026 : **non vérifié**. Les quatre points suivants, eux, sont revérifiés dans les avis BOAMP 26-36198 et 26-37609.)*
- Appel d'offres du 11/04/2026, corrigé le 15/04, réponses avant le 11/05/2026.
- Trois lots : capteurs, stations sans contact avec l'eau, outil de supervision et de prévision.
- Estimation totale corrigée de 760 000 à 560 000 € HT. Le lot « supervision et prévision » était estimé à 210 000 € HT, montant retiré ensuite.
- Durée corrigée : 48 mois à partir du 01/09/2026 pour ce lot.

Il faut savoir qui l'a obtenu avant toute présentation au syndicat ou à Perpignan.

**Trois actions utiles, sans dépense**
1. Comparer notre module feu à ForeFire et publier l'écart.
2. Écrire au CNRS de Corse pour l'usage des tuiles et du moteur (brouillon à valider avant envoi).
3. Suivre les appels à projets JUNN sur les risques naturels.

## 7. Sources

Collectivités et crise
- Numérisk, offre et prix (texte lu dans le code de la page) : https://www.numerisk.fr/home
- Predict : https://www.predictservices.com/collectivites/, https://www.predictservices.com/qui-sommes-nous/, https://www.predictservices.com/particuliers/, https://www.wiki-predict.com/
- F24 : https://f24.com/fr/ ; registre : https://recherche-entreprises.api.gouv.fr/search?q=gedicom
- Cedralis : https://www.cedralis.com/
- OSIRIS, copie du 07/12/2023 : https://web.archive.org/web/20231207070403/http://www.osiris-inondation.fr/
- Vigicrues : https://www.vigicrues.gouv.fr/ et https://apic-vigicruesflash.fr/
- Sénat, rapport 775 (2023-2024) sur les inondations : https://www.senat.fr/rap/r23-775/r23-775_mono.html ; rapport 856 (2021-2022) sur les feux : https://www.senat.fr/rap/r21-856/r21-856_mono.html

Jumeau numérique
- Communiqué du 13/04/2026 : https://www.ign.fr/espace-presse/france-2030-25-millions-deuros-pour-developper-des-jumeaux-numeriques-de-territoires-francais
- IGN : https://www.ign.fr/actualites/lancement-de-junn-pour-developper-les-jumeaux-numeriques-de-territoire-en-france et https://www.ign.fr/actualites/junn-lance-son-premier-appel-projets-sur-la-sante-des-forets
- Cerema : https://www.cerema.fr/fr/actualites/junn-jumeaux-numeriques-nos-territoires-laureat-trophees
- Site : https://junn-france.fr/

Marchés publics (avis BOAMP, adresse `https://www.boamp.fr/pages/avis/?q=idweb:` suivie du numéro)
- Têt : 26-36198 (initial), 26-37609 (rectificatif)
- Numérisk : 25-2504, 26-8055 ; Predict : 24-14304 ; Cedralis : 20-85046
- Jumeaux : 22-49542 (Rennes), 22-112875 (Montbéliard), 26-23939 (Cotentin)
- Autres montants : jeu DECP cité en section 2

Feu
- ForeFire : https://github.com/forefireAPI/forefire, https://forefire.univ-corse.fr/, https://forefire.univ-corse.fr/forefire/, https://doi.org/10.21105/joss.08680
- Version navigateur : https://github.com/forefireAPI/forefire/blob/master/bindings/wasm/README.md
- Filippi et al. 2014 : https://nhess.copernicus.org/articles/14/3077/2014/
- ARIA FireCaster : https://firecaster.ariafire.com/vitrine/site/tarifs.html, https://firecaster.ariafire.com/vitrine/site/territoire.html, https://firecaster.ariafire.com/vitrine/site/couverture.html
- FlamMap, aide : https://owfflammaphelp62.firenet.gov/Tech_Topics/Tech_MTT.htm
- ELMFIRE : https://elmfire.io/, https://github.com/lautenberger/elmfire/blob/main/LICENSE.md
- Behave et WindNinja : https://github.com/firelab/behave, https://github.com/firelab/windninja
- OPEN DFCI : https://opendfci.fr/

Impact, séisme, eau
- CLIMADA : https://climada.ethz.ch/, https://github.com/CLIMADA-project/climada_python
- OpenQuake : https://github.com/gem/oq-engine
- HAZUS : https://www.fema.gov/flood-maps/products-tools/hazus ; FAST : https://github.com/nhrap-hazus/FAST
- InaSAFE : https://inasafe.org/, https://github.com/inasafe/inasafe
- RiskScape : https://www.riskscape.org.nz/how-it-works, https://engine-docs.sites.riskscape.nz/general/LICENSE.html
- SFINCS : https://sfincs.readthedocs.io/en/latest/, https://github.com/Deltares/SFINCS
- FastFlood : https://fastflood.org/
- SCALGO : https://scalgo.com/en-US/license-and-price, https://scalgo.com/en-US/detailed-data

Briques web et licences
- https://github.com/mrdoob/three.js, https://github.com/iTowns/itowns, https://github.com/NASA-AMMOS/3DTilesRendererJS, https://github.com/CesiumGS/cesium, https://github.com/maplibre/maplibre-gl-js, https://github.com/visgl/deck.gl, https://github.com/geotiffjs/geotiff.js, https://github.com/protomaps/PMTiles
- Prix Cesium ion : https://cesium.com/platform/cesium-ion/pricing/
- FAQ de la GPL : https://www.gnu.org/licenses/gpl-faq.html

Restent à vérifier : SYNAPSE, l'attributaire du marché de la Têt, la licence des tuiles ForeFire, le prix et la licence de FlamMap et de HAZUS, la couverture réelle d'ARIA dans le 66, l'état d'OSIRIS.
