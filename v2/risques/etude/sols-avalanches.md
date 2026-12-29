# Mouvements de terrain, argiles, avalanches et radon dans les Pyrénées-Orientales : données, méthodes simples et essais

Étude du 29/12/2026. Accès testés ce jour. « Non vérifié » : je n'ai pas pu lire la valeur ou le texte à la source. « Calcul maison » : calcul fait pour cette note, sans relecture par un géologue ni un nivologue.

Limite de la recherche : le quota de recherches web était épuisé dès le départ. J'ai travaillé par accès direct aux sites producteurs et aux articles dont je connaissais l'adresse. La bibliographie est donc incomplète, surtout sur les glissements des Pyrénées-Orientales.

## 1. Verdict

**Afficher les zonages et les inventaires officiels : faisable et crédible. Calculer nous-mêmes un aléa de chute de blocs, de glissement ou d'avalanche sur tout le département : partiel, réservé au dégrossissage. Donner une limite à la parcelle : non crédible.**

Nos deux essais de méthode simple sur le terrain du 66 sont décevants, et il faut le dire à l'écran :

- La ligne d'énergie pour les chutes de blocs, avec des départs placés sur toute pente de 45° et plus, couvre 24 à 56 % des secteurs de montagne testés. Elle retrouve bien les éboulis dans un secteur sur trois, moyennement dans un autre, et ne fait pas mieux que le hasard dans le troisième.
- Le modèle statistique d'avalanche établi dans les Pyrénées catalanes, lancé sans expert, s'arrête trop haut dans 15 couloirs sur 23 (de plus de 200 m d'altitude dans 9 cas).

| Phénomène | Faisabilité | Ce qu'on affiche |
|---|---|---|
| Retrait-gonflement des argiles | oui | carte officielle 2026, trois classes |
| Radon | oui, à la commune | catégorie 1, 2 ou 3 et rappel que seule une mesure renseigne sur un logement |
| Mouvements de terrain recensés | oui | points de l'inventaire avec leur date et leur précision |
| Cavités | oui, avec prudence | nombre et type par commune |
| Avalanches observées | oui techniquement, **accord d'INRAE à obtenir** | emprises de la CLPA, événements de l'EPA |
| Pentes favorables aux départs (neige, blocs, glissement) | oui | classes de pente, mention « prédisposition » |
| Zones d'arrivée calculées | partiel | enveloppe large, site par site, avec un expert |
| Date, volume ou probabilité d'un événement | non | rien |

## 2. Données

| Nom | Producteur | URL d'accès | Format | Résolution | Couverture du 66, date | Licence | Test fait |
|---|---|---|---|---|---|---|---|
| Mouvements de terrain (BDMVT) | BRGM | `https://www.georisques.gouv.fr/api/v1/mvt?code_insee=66150&page=1&page_size=100` | JSON | point ; 1 962 à l'hectomètre, 432 au décamètre, 133 au kilomètre, 114 à la commune | 2 641 fiches, 148 communes sur 226 ; 3 fiches seulement après 2013 | [Licence Ouverte](https://www.georisques.gouv.fr/mentions-legales) | 200 ; 226 communes parcourues ; plusieurs codes acceptés par appel |
| Même base, fichier du département | BRGM | `https://www.georisques.gouv.fr/webappReport/ws/mvmt/departements/66/fichecommunes.csv?` | CSV | idem | 2 641 fiches | idem | 200, 544 ko |
| Cavités souterraines | BRGM | `https://www.georisques.gouv.fr/api/v1/cavites?code_insee=66222&page=1&page_size=100` | JSON, CSV | point ; 536 sur 561 sont des « orifices supposés » | 561 cavités, 84 communes ; 488 naturelles, 38 ouvrages civils, 22 indéterminées, 13 carrières | idem | 200 |
| Argiles 2026, par point | État, BRGM | `https://www.georisques.gouv.fr/api/v1/rga?latlon=2.85,42.65` | JSON | carte tirée du 1/50 000 géologique | tout le 66 ; arrêté du 9 janvier 2026 | idem | 200 ; réponse vide (0 octet) hors zone, à gérer dans le code |
| Argiles 2026, tuiles pour navigateur | DINUM | `https://static.data.gouv.fr/resources/carte-des-risques-retrait-gonflement-des-argiles-2026/20260401-081931/argile-2026.pmtiles` | PMTiles vectoriel, zoom 4 à 12 | idem | France, 122 Mo, lisible par morceaux | [Licence Ouverte 2.0](https://www.data.gouv.fr/api/1/datasets/carte-des-risques-retrait-gonflement-des-argiles-2026/) | 206 sur requête partielle, appel depuis un autre site autorisé (CORS) ; le 66 lu en 147 requêtes |
| Argiles, polygones | BRGM | `https://geoservices.brgm.fr/risques`, WFS 2.0.0, couche `ms:ALEARG_REALISE` | GML, GeoJSON, CSV | idem | 787 polygones reçus | service déclaré « no conditions apply » | 200, **avec un piège** : voir sous le tableau |
| Argiles, fichier du département | BRGM | `https://files.georisques.fr/argiles/2025/AleaRG_2025_66_L93.zip` | Shapefile | idem | 3,5 Mo annoncés | Licence Ouverte | échec, connexion coupée par le serveur ; à retenter après les fêtes |
| Radon par commune | ASNR | `https://www.georisques.gouv.fr/api/v1/radon?code_insee=66150` et [fichier CSV](https://static.data.gouv.fr/resources/connaitre-le-potentiel-radon-de-ma-commune/20190506-174309/radon.csv) | JSON, CSV | commune | 226 sur 226 ; fichier de 2019 | [Licence Ouverte](https://www.data.gouv.fr/api/1/datasets/connaitre-le-potentiel-radon-de-ma-commune/) | 200 ; six communes en double ; Valcebollère en catégorie 1 dans le CSV, en 1 et en 2 dans l'API |
| Emprises d'avalanche (CLPA), feuilles | INRAE, ONF, ministère | [avalanches.fr, données publiques CLPA](https://www.avalanches.fr/donnees-publiques-clpa/) | JPEG géoréférencé | 1/25 000 ; incertitude de 20 à 50 m, jusqu'à 100 m au départ | fiches pour 18 communes | **usage personnel seulement, sinon autorisation préalable d'INRAE** | 200, dossier listé |
| CLPA, image web | INRAE | `https://carto-service.inrae.fr/geoserver/siavalanches/wms`, couche `siavalanches:clpa_lint_zont` | WMS, PNG | idem | secteur Puymorens-Carlit testé | idem | 200, image correcte ; liste des couches : délai dépassé |
| Événements d'avalanche (EPA) | INRAE, ONF | [avalanches.fr, données publiques EPA](https://www.avalanches.fr/donnees-publiques-epa/) | PDF par commune | couloir ; date, altitudes de départ et d'arrêt | 13 communes, mise à jour du 23/11/2026 | idem | 200 ; 12 PDF lus sur 13. Planès lu au contrôle (200) : trois sites, aucun événement observé |
| Bulletins d'avalanche | Météo-France | `https://files.data.gouv.fr/meteofrance/data/BULLETIN/BRA/` | archive par jour | massif : « Capcir Puymorens » et « Cerdagne Canigou » | depuis 2016, dernier jour vu : 27/12/2026 | [Licence Ouverte 2.0](https://www.data.gouv.fr/api/1/datasets/archive-des-bulletins-avalanches/) | 200 sur l'index et la liste des massifs ; contenu d'un bulletin non lu |
| Pentes supérieures à 30, 35, 40 et 45° | IGN | `https://data.geopf.fr/wms-r/wms`, couche `GEOGRAPHICALGRIDSYSTEMS.SLOPES.MOUNTAIN` | WMS, PNG | tiré du LiDAR HD à 5 m, lissé | Puymorens testé | non vérifiée | 200 |
| Relief | IGN | même service, `ELEVATION.ELEVATIONGRIDCOVERAGE.HIGHRES` et `IGNF_LIDAR-HD_MNT_ELEVATION.ELEVATIONGRIDCOVERAGE.LAMB93` | flottants 32 bits | demandé à 10 m et à 1 m | oui | non vérifiée | 200 pour les deux |
| Catastrophes naturelles, risques et PPR | État, GASPAR | `https://www.georisques.gouv.fr/api/v1/gaspar/catnat?code_insee=66150`, `.../gaspar/risques?code_insee=`, `.../gaspar/pprn?codeInsee=66150&page=1` | JSON | commune | 226 communes | Licence Ouverte | 200 ; pour `pprn`, le paramètre `code_insee` est ignoré et renvoie toute la France |

Pièges relevés :

- **WFS des argiles.** Une seule requête sur tout le département renvoie 974 polygones et en oublie sans prévenir, dont celui de la plaine de Perpignan (220 km²). En découpant en 18 cases, la surface du 66 passe de 1 143 à 1 829 km². Il faut découper, ou prendre les tuiles.
- **Édition de la carte des argiles.** L'API et les tuiles 2026 concordent aux 226 centres de commune et sur les 16 points où l'édition précédente diffère. Dans le 66, l'édition 2026 change très peu de choses : sur 1 982 points de grille classés en 2020, 13 passent de moyen à faible, aucun ne monte.
- **BDMVT.** 1 608 fiches sur 2 641 sont des éboulis relevés sur la carte IGN au 1/25 000, avec une date conventionnelle au 1er janvier 2000. Ce ne sont pas des événements. Seules 316 fiches sont datées à l'année ou mieux.
- **Fermeture de Géorisques.** Le site annonce une coupure préventive du 31 décembre au 3 janvier inclus. L'outil doit garder une copie locale des données.
- **Fichier CSV des cavités.** Il contient des adresses électroniques d'agents : ne pas le republier tel quel.
- **CLPA.** Le guide de 2008 dit que les vecteurs se téléchargent sur Internet, le fichier LISEZ_MOI du dépôt dit que leur accès est réservé. À clarifier avec INRAE (`clpa@inrae.fr`).

### Chiffres du département

| Sujet | Valeur | Source |
|---|---|---|
| Argiles, exposition moyenne | 482 km², soit 11,7 % du département | WFS BRGM découpé, calcul maison |
| Argiles, exposition faible | 1 346 km², soit 32,5 % | idem |
| Argiles, exposition forte | aucune surface | idem |
| Sécheresse reconnue en catastrophe naturelle | 65 reconnaissances, 44 communes, dont 39 pour 2023 | API GASPAR |
| Radon | 121 communes en catégorie 3, 33 en 2, 72 en 1 ; les communes de catégorie 3 comptent 83 577 habitants sur 496 855 | CSV ASNR et [geo.api.gouv.fr](https://geo.api.gouv.fr/departements/66/communes?fields=nom,code,population,surface) |
| Chutes de blocs, glissements, effondrements, coulées, berges | 1 843, 476, 308, 10 et 4 fiches | BDMVT |
| Communes signalées pour un mouvement de terrain | 209 | API GASPAR, risques |
| Communes signalées pour l'avalanche | 40, alors que la CLPA a des fiches pour 18 et l'EPA pour 13 | idem et INRAE |
| Avalanches de l'EPA | 207 lignes, de 1972 à 2026, 182 avec des altitudes exploitables ; dénivelé médian 450 m, maximum 973 m ; quelques doublons entre ancienne et nouvelle numérotation | PDF de l'EPA, 12 communes |
| Communes couvertes par un PPR multirisque ou mouvement de terrain | 59 | API GASPAR |

## 3. Méthodes et formules

### 3.1 Argiles et radon : aucun calcul

La carte des argiles croise la nature des sols, tirée de la carte géologique au 1/50 000, et les sinistres indemnisés. Les classes de sinistralité sont fixées à moins de 2, de 2 à 10 et plus de 10 sinistres par km² urbanisé ([dossier Géorisques](https://www.georisques.gouv.fr/consulter-les-dossiers-thematiques/retrait-gonflement-des-argiles)). L'édition 2026 s'applique aux ventes de terrain à bâtir et aux contrats de maison individuelle conclus depuis le 1er juillet 2026 ([Géorisques](https://www.georisques.gouv.fr/donnees/bases-de-donnees/retrait-gonflement-des-argiles-version-2026)). On l'affiche telle quelle, avec les années de sécheresse reconnues par commune.

Pour le radon, l'ASNR donne la part des bâtiments au-dessus de 300 Bq/m³ : moins de 2 % en catégorie 1, plus de 10 % en catégorie 3 ([carte ASNR](https://recherche-expertise.asnr.fr/carte-radon)). Ce sont des chiffres nationaux. 300 Bq/m³ en moyenne annuelle est le niveau de référence français ([Géorisques](https://www.georisques.gouv.fr/minformer-sur-un-risque/radon)).

### 3.2 Chutes de blocs : ligne d'énergie

On trace depuis chaque point de départ une droite inclinée d'un angle φ. Le bloc s'arrête là où cette droite recoupe le terrain ([Jaboyedoff et Labiouse, 2011](https://nhess.copernicus.org/articles/11/819/2011/nhess-11-819-2011.pdf)).

- Condition d'arrêt : H − h(x) = x · tan φ
- Vitesse : v(x) = √( 2g · [H − h(x) − x · tan φ] )

avec H l'altitude de départ, h(x) celle du terrain à la distance horizontale x.

| Angle φ | Sens | Source |
|---|---|---|
| 33,5° ; 32° ; 28,5° | 50 %, 72 % et 100 % des blocs arrêtés | Onofri et Candian (1979), cités dans l'article |
| 34° ± 1,62° | ajustement sur plusieurs auteurs | l'article |
| 27,5°, avec des cas à 24° et 22° | angle mesuré depuis le pied de falaise | Evans et Hungr (1993), Wieczorek et al. (1999), cités dans l'article |

Réglages proposés : 34° pour l'extension courante, 28,5° pour l'extension prudente, étalement latéral limité à ± 20° autour de la plus grande pente (valeur de l'article ; le cône complet surestime la largeur).

Départs : les seuils publiés vont de 37° à 60° selon les études, dont 45° ([Loye et al., 2009](https://nhess.copernicus.org/articles/9/1643/2009/nhess-9-1643-2009.pdf)). Le même article propose de fixer le seuil par secteur à partir de la distribution des pentes. C'est la voie à suivre ici, avec la roche affleurante lue sur la carte géologique ou l'orthophoto.

Le guide national classe la méthode des cônes parmi les « estimations empiriques », que les calculs de trajectoire permettent de dépasser ([Ineris et Cerema, 2015](https://www.ineris.fr/sites/ineris.fr/files/contribution/Documents/252--2015-guideversants-rocheux-1436256302.pdf)).

### 3.3 Glissements : pente, puis stabilité si les sols sont connus

Statistique locale (calcul maison) : pente du relief IGN calculée sur 50 m au droit de 360 glissements et de 500 chutes de blocs tirées au sort (fiches précises à l'hectomètre ou mieux), comparée à 700 points au hasard dans le département. Le rapport vaut 1 quand la classe n'est ni plus ni moins touchée que la moyenne.

| Pente | 0-5° | 5-10° | 10-15° | 15-20° | 20-25° | 25-30° | 30-35° | 35-40° | plus de 40° |
|---|---|---|---|---|---|---|---|---|---|
| Glissements | 0,09 | 0,63 | 1,39 | 1,91 | 1,81 | 2,27 | 1,87 | 1,25 | 0,72 |
| Chutes de blocs | 0,01 | 0,09 | 0,19 | 0,44 | 1,06 | 1,92 | 2,56 | 2,46 | 5,02 |

Les glissements recensés sont donc surreprésentés entre 10 et 40°, avec une médiane de 23°. Ce tableau donne une prédisposition par la pente. Il ignore la géologie et hérite des biais de l'inventaire, relevé en partie le long des routes départementales.

Stabilité d'une pente infinie, équation 18 de [TRIGRS, USGS 2008](https://pubs.usgs.gov/of/2008/1159/downloads/pdf/OF08-1159.pdf) :

FS = tan φ' / tan δ + [ c' − ψ · γw · tan φ' ] / ( γs · Z · sin δ · cos δ )

avec δ la pente, Z la profondeur, c' la cohésion, φ' l'angle de frottement, ψ la pression d'eau en hauteur, γw et γs les poids volumiques de l'eau et du sol. Rupture quand FS passe sous 1. Les auteurs préviennent que le résultat est très sensible aux propriétés du sol. Je n'ai trouvé aucune mesure de c' et φ' pour le 66 : la formule peut illustrer l'effet de la pluie sur une pente fictive, elle ne peut pas produire une carte.

Seuils de pluie des Pyrénées orientales, versant sud ([Portilla et al., 2010](https://nhess.copernicus.org/articles/10/1635/2010/nhess-10-1635-2010.pdf)) :

- 190 mm en 24 h pour les glissements superficiels et laves torrentielles (Corominas et Moya, 1999, cités) ;
- 40 mm en 24 h après 200 mm de pluie antérieure pour réactiver des glissements argileux (idem) ;
- les cinq laves torrentielles de l'été 2008 sont parties avec 31 à 64 mm seulement, et des pointes de 13 à 57 mm/h. Un seuil journalier unique manque donc les orages d'été.

Laves torrentielles : angle d'atteinte minimal d'environ 11° pour les matériaux grossiers et moyens, 7° pour les fins, valeurs suisses reprises dans [Flow-R](https://nhess.copernicus.org/articles/13/869/2013/nhess-13-869-2013.pdf).

### 3.4 Avalanches

**Départs.** Pentes de 28-30° à 55° d'après le [guide national des PPR avalanches](https://www.georisques.gouv.fr/sites/default/files/2022-09/guide_PPR_avalanches_correctif_fevrier_2022.pdf), exceptionnellement 20° avec une neige gorgée d'eau. Sur les sites d'essai d'une étude suisse, le filtre 28-60° retrouve 98,7 % des zones de départ observées mais signale à tort 28,9 % du reste ([Bühler et al., 2018](https://nhess.copernicus.org/articles/18/3235/2018/nhess-18-3235-2018.pdf)). La pente seule est donc un filtre large ; ces auteurs y ajoutent la rugosité, la courbure et la forêt.

**Distance d'arrêt.** α est l'angle entre le départ et le point d'arrêt, β l'angle entre le départ et l'endroit où le terrain passe à 10°.

- Pyrénées catalanes occidentales : α = 0,97 β − 1,20° (R² = 0,87 ; écart-type 1,74° ; 216 couloirs), [Furdada et Vilaplana, 1998](https://doi.org/10.3189/1998AoG26-1-285-288), équation reprise dans l'article suivant.
- Pyrénées catalanes : α = 0,90 β + 0,001 Lβ − 1,33 ln(Azs) + 0,61° (R² = 0,81 ; écart-type 1,63° ; 83 avalanches ; période de retour d'environ 100 ans, en réalité entre 30 et 300 ans), [Oller et al., 2021](https://doi.org/10.1017/jog.2021.50). **Corrigé au contrôle** : Azs, surface de départ en projection horizontale, s'exprime en **hectares** (tableau 2 de l'article : moyenne 5,70 ha, de 0,38 à 24,68 ha) ; Lβ est la longueur horizontale jusqu'au point β, en mètres (moyenne 1 770 m, de 728 à 3 193 m). Vérification avec les moyennes du tableau : 0,90 × 26,7 + 0,001 × 1 770 − 1,33 × ln(5,70) + 0,61 = 24,1°, pour un α moyen observé de 25,6° ; en mètres carrés, la formule tomberait à 12°. La forme est donc utilisable, dans ces plages et avec β tracé par un expert.

Pour un dénivelé de 750 m et α = 25°, un écart-type de 1,74° déplace l'arrêt d'environ 140 m (calcul maison). La limite s'affiche donc en bande.

La doctrine française admet ces modèles pour apprécier une distance d'arrêt sur un relief simple, avec prudence, et précise qu'ils ne sont « pas adaptés pour préciser l'intensité » ([note de janvier 2022](https://www.georisques.gouv.fr/sites/default/files/2022-09/note_ARE_janvier_2022_version_finale.pdf)). Or l'aléa réglementaire se classe par la pression : fort à partir de 30 kPa, moyen entre 1 et 30 kPa, pour un événement centennal (guide PPR, tableau 5). Notre outil ne peut donc pas afficher ces classes.

## 4. Cas de validation

### 4.1 Essais faits pour cette note (calculs maison)

**Chutes de blocs.** Trois carrés de 8 km de côté, relief à 10 m, départs sur toutes les pentes de 45° et plus, points de la BDMVT comme témoins (surtout des éboulis, précis à 100 m environ).

| Secteur | Points | Surface couverte à 34° | Points à moins de 50 m de la zone | Même mesure au hasard |
|---|---|---|---|---|
| Carlit-Puymorens | 81 | 36 % | 93 % | 58 % |
| Haut Conflent | 92 | 38 % | 74 % | 58 % |
| Haut Vallespir | 60 | 28 % | 47 % | 51 % |

La méthode apporte quelque chose sur les reliefs glaciaires de l'ouest, peu en Conflent, rien en Vallespir avec ces réglages. L'éboulis d'une carte est un témoin imparfait. La suite logique est de refaire l'essai avec le LiDAR HD et des départs limités à la roche affleurante.

**Avalanches.** 23 couloirs de l'EPA avec altitudes. Le tracé est reconstruit depuis le point du site, par la plus grande pente, puis la formule à 216 couloirs est appliquée.

- 8 couloirs : arrêt calculé au niveau de l'arrêt le plus bas observé (20 m près) ou au-delà.
- 15 couloirs : arrêt calculé trop haut de plus de 60 m d'altitude, dont 9 de plus de 200 m.
- Cause probable de ces 9 cas : le premier replat rencontré est pris pour le point β. Un expert ne ferait pas cette erreur, l'automate oui.
- Angle d'atteinte observé, estimé par excès : médiane de 27° sur 22 couloirs, minimum de 13°. Dans 41 % des couloirs il descend sous 25°. Un angle unique de 25° ne serait donc pas une hypothèse prudente.

### 4.2 Événements à rejouer

| Événement | Ce qui est documenté | Usage |
|---|---|---|
| Octobre 1940, Vallespir et Conflent | 26 fiches BDMVT datées d'octobre (14 glissements, 9 chutes de blocs, 3 coulées), plus deux glissements datés seulement de l'année 1940, à Valmanya et Corneilla-de-Conflent (corrigé au contrôle), dont le glissement de la Baillanouse à Prats-de-Mollo : 7 à 12 millions de m³ et barrage sur le Tech | croiser avec la pluie et la crue de 1940 déjà étudiées |
| 31 janvier 1986, Porté-Puymorens | fiche CLPA : deux morts, deux blessés, une résidence et trois chalets détruits, avalanche de poudreuse peu fréquente ; catastrophe naturelle « avalanche » aussi à Sahorre | rappeler qu'une zone sans avalanche connue peut être touchée |
| 11 décembre 2021, Porté-Puymorens | EPA : départ à 2 150 m, arrêt à 1 630 m, déclenchement artificiel, réseau électrique et N20 touchés | cas récent avec altitudes précises |
| Janvier 2020 | 28 communes reconnues pour mouvement de terrain, alors que la BDMVT n'a qu'une fiche pour toute l'année | contrôle à la commune ; preuve que l'inventaire est incomplet |
| Sécheresse 2023 | 39 communes reconnues | vérifier qu'elles se trouvent bien sur les zones argileuses |

## 5. Limites, et ce qu'il ne faut pas affirmer

- « Pas de point, donc pas de danger. » 78 communes n'ont aucune fiche BDMVT, et 209 sont pourtant signalées pour ce risque.
- « Zone de blocs » ou « zone d'avalanche » pour une surface calculée par notre outil. Écrire « terrain atteignable selon une règle simple » et montrer le taux d'erreur.
- Une carte CLPA présentée comme une carte de danger : elle montre les limites atteintes par des avalanches passées, sans analyse prospective ni valeur réglementaire ([guide CLPA](https://nextcloud.inrae.fr/s/AcfkQBmqJgHeNET)).
- Un agrandissement de la CLPA au-delà du 1/25 000 : le guide l'exclut sans étude complémentaire.
- Un taux de radon dans un logement d'après sa commune : l'ASNR et Géorisques disent que seule la mesure le donne.
- « Aucun risque argile » parce que le 66 n'a pas de zone forte : 44 communes ont eu une sécheresse reconnue.
- Un temps d'alerte, une probabilité annuelle ou un volume : aucune donnée réunie ici ne le permet.
- Une aide aux randonneurs ou aux skieurs. Le guide CLPA l'écarte pour sa propre carte. Pour la sortie du jour, renvoyer au bulletin de Météo-France.
- L'outil ne remplace ni le PPR ni une étude géotechnique. En cas d'écart, le document officiel s'affiche en premier.

Prudence de diffusion : cavités présentées par commune, sans coordonnées d'entrée ; aucun détail sur l'état des filets, paravalanches ou soutènements, même quand une fiche publique en parle.

Reste à faire : accord écrit d'INRAE pour la CLPA et l'EPA ; second essai du fichier 2026 des argiles (échec confirmé au contrôle) ; lecture du [guide PPR mouvements de terrain](https://www.ecologie.gouv.fr/sites/default/files/publications/guide_ppr_mvt_complet_0.pdf), scan sans texte non lu ; relation angle-volume de Corominas (1996), accès refusé (403) ; site de la préfecture, connexion refusée ; géologie vectorielle pour affiner glissements et chutes de blocs ; relecture par le service RTM ou le BRGM.

## 6. Cas d'usage

1. **Fiche de commune.** Argiles, radon, nombre de mouvements recensés, reconnaissances de catastrophe naturelle, PPR existants, avec la date de chaque source.
2. **Survol en 3D pour une réunion publique.** Pentes de l'IGN et emprises d'avalanches passées drapées sur le relief, si INRAE donne son accord. On voit d'où part le phénomène et ce qu'il a déjà atteint.
3. **Tri avant étude.** Superposer pentes, points recensés et routes pour choisir où demander une expertise. Le résultat est une liste de lieux à regarder.
4. **Exercice de crise.** Rejouer octobre 1940 ou janvier 2020 : pluie, crue, puis routes coupées par des glissements à des endroits déjà documentés.

## 7. Sources

Contrôle contradictoire du 29/12/2026. Relus à la source : angles de la ligne d'énergie, seuils de pluie, filtre 28-60°, équation 18 de TRIGRS, équations d'avalanche, classes de pression du guide PPR, fiches de Porté-Puymorens. Recomptés : inventaire des mouvements de terrain, reconnaissances de catastrophe naturelle, risques par commune, catégories de radon. Non recontrôlés, car ce sont des calculs maison non rejoués : surfaces d'argile, tableau des pentes du § 3.3, essais du § 4.1.

Données et services

- API Géorisques : https://www.georisques.gouv.fr/doc-api et description technique https://www.georisques.gouv.fr/api/v3/api-docs
- Licence de Géorisques : https://www.georisques.gouv.fr/mentions-legales
- Mouvements de terrain : https://www.georisques.gouv.fr/donnees/bases-de-donnees/base-de-donnees-mouvements-de-terrain
- Cavités : https://www.georisques.gouv.fr/donnees/bases-de-donnees/inventaire-des-cavites-souterraines
- Argiles 2026 : https://www.georisques.gouv.fr/donnees/bases-de-donnees/retrait-gonflement-des-argiles-version-2026
- Services BRGM : https://geoservices.brgm.fr/risques?service=WFS&version=2.0.0&request=GetCapabilities
- Radon : https://www.data.gouv.fr/datasets/connaitre-le-potentiel-radon-de-ma-commune/ et https://recherche-expertise.asnr.fr/carte-radon
- Avalanches : https://www.avalanches.fr/donnees-publiques-clpa/, https://www.avalanches.fr/donnees-publiques-epa/, https://map.avalanches.fr/?nom=clpa
- Bulletins : https://www.data.gouv.fr/datasets/archive-des-bulletins-avalanches/
- Relief et pentes : https://data.geopf.fr/wms-r/wms?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetCapabilities et https://data.geopf.fr/altimetrie/1.0/calcul/alti/rest/elevation.json

Guides français

- Guide PPRN avalanches (2015, correctif de février 2022) : https://www.georisques.gouv.fr/sites/default/files/2022-09/guide_PPR_avalanches_correctif_fevrier_2022.pdf
- Note sur les avalanches de référence exceptionnelles (janvier 2022) : https://www.georisques.gouv.fr/sites/default/files/2022-09/note_ARE_janvier_2022_version_finale.pdf
- Guide versants rocheux, Ineris et Cerema (2015) : https://www.ineris.fr/sites/ineris.fr/files/contribution/Documents/252--2015-guideversants-rocheux-1436256302.pdf
- Guide d'utilisation de la CLPA (2008) : https://nextcloud.inrae.fr/s/AcfkQBmqJgHeNET
- Dossiers Géorisques : https://www.georisques.gouv.fr/consulter-les-dossiers-thematiques/retrait-gonflement-des-argiles et https://www.georisques.gouv.fr/consulter-les-dossiers-thematiques/radon

Articles

- Jaboyedoff et Labiouse 2011 : https://nhess.copernicus.org/articles/11/819/2011/
- Loye et al. 2009 : https://nhess.copernicus.org/articles/9/1643/2009/
- Horton et al. 2013 (Flow-R) : https://nhess.copernicus.org/articles/13/869/2013/
- Portilla et al. 2010 : https://nhess.copernicus.org/articles/10/1635/2010/
- Bühler et al. 2018 : https://nhess.copernicus.org/articles/18/3235/2018/
- Furdada et Vilaplana 1998 : https://doi.org/10.3189/1998AoG26-1-285-288
- Oller et al. 2021 : https://doi.org/10.1017/jog.2021.50
- Baum et al. 2008 (TRIGRS) : https://pubs.usgs.gov/of/2008/1159/downloads/pdf/OF08-1159.pdf
