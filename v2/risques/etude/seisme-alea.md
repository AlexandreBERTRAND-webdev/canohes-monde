# Aléa sismique des Pyrénées-Orientales : données, équations et cas de contrôle

Étude du 29/12/2026. Accès testés ce jour. « Non vérifié » : valeur ou texte que je n'ai pas pu lire à la source. « Calcul maison » : calcul fait pour cette note, sans relecture par un sismologue.

Limite de la recherche : le quota de recherches web s'est épuisé en cours de route. L'atténuation, les catalogues et le zonage sont couverts. La bibliographie sur les sols du Roussillon et sur la vitesse de la faille de la Têt reste à compléter (partie 5).

## 1. Verdict

**Faisable et crédible pour des scénarios d'intensité par commune, affichés en fourchette. Partiel pour les effets de site. Non crédible rue par rue, et aucune prédiction possible.**

- Zone réglementaire, intensité maximale interpolée et épicentres historiques sont en accès libre et couvrent les 226 communes.
- L'équation d'intensité calée pour la France (Baumont et al. 2018) retrouve le séisme de 1996 : intensité épicentrale calculée 6,3 pour Mw 5,0 à 10 km de profondeur, observée VI. Pour 1428, elle donne 5,9 à Perpignan avec Mw 6,5, observée 6.
- Son incertitude est de ± 0,44 degré à un écart-type, soit près de ± 0,9 à 95 %. Un chiffre unique par commune serait trompeur.
- Le point faible est le sol : aucune carte de Vs30 mesuré du Roussillon n'a été trouvée.

| Usage | Faisabilité | Ce qu'on affiche |
|---|---|---|
| Zone réglementaire par commune | oui, donnée officielle | zone 3 ou 4 |
| Rejouer 1428 ou 1996 | oui | intensité calculée en fourchette, points observés par-dessus |
| Séisme fictif choisi par l'utilisateur | oui, bornes à fixer | fourchette, mention « scénario » |
| Accélération (PGA) | oui, au rocher surtout | médiane et facteur 2 |
| Amplification par le sol | partiel | classe indicative, sans détail de quartier |
| Date, lieu ou probabilité à court terme | non | rien |

## 2. Données

| Nom | Producteur | URL d'accès | Format | Résolution | Couverture du 66, date | Licence | Test fait |
|---|---|---|---|---|---|---|---|
| Zonage sismique réglementaire | État, API Géorisques | `https://georisques.gouv.fr/api/v1/zonage_sismique?code_insee=66136` | JSON | commune | 226 communes sur 226 ; décret 2010-1255 | non vérifiée | 200 ; plusieurs codes acceptés par appel ; 158 communes en zone 3, 68 en zone 4 |
| Intensité maximale interpolée par commune | BRGM | `https://geoservices.brgm.fr/risques`, WFS 2.0.0, couche `ms:SIS_INTENSITE` | GeoJSON, GML, CSV | commune | 226 sur 226 ; date non vérifiée | service déclaré « no conditions apply », accès « None » | 200, 127 ko, filtre `insee_com` = `66*` |
| Épicentres SisFrance | BRGM, EDF, IRSN | même WFS, couche `ms:SIS_METROPOLE` | GeoJSON, GML, CSV | point, qualité A à D | 67 séismes de 1427 à 2004 (lat. 42,0 à 43,1, lon. 1,6 à 3,4) | idem | 200, 67 ko. Sans filtre géographique, la réponse est coupée à 1 000 séismes sans avertissement : ajouter `bbox=42.0,1.6,43.1,3.4,urn:ogc:def:crs:EPSG::4326` et `outputFormat=geojson` (ajouté au contrôle) |
| Fiches SisFrance (observations par localité) | BRGM, EDF, ASNR | `https://www.sisfrance.net/` | HTML | localité | oui | non vérifiée | 200, mais page « maintenance technique » : fiches inaccessibles ; `sisfrance.irsn.fr` ne répond plus |
| Points d'intensité avant 1900 (AHEAD) | INGV | `https://www.emidius.eu/services/macroseismic/query?eventid=quakeml:eu.ahead/event/14280202_0800_000&includemdps=true&format=textmacro` | texte | localité | 136 localités pour 1428, dont 70 avec une intensité chiffrée | non vérifiée | 200, 23 ko |
| Catalogue EPICA v1.1 (1000 à 1899) | INGV | `https://www.emidius.eu/fdsnws/event/1/query?minlatitude=42&maxlatitude=43.2&minlongitude=1.3&maxlongitude=3.5&format=text` | texte, QuakeML | épicentre et Mw | oui | [CC BY 4.0](https://www.emidius.eu/epica/) | 200 |
| Sismicité instrumentale | BCSF-Rénass | `https://api.franceseisme.fr/fdsnws/event/1/query?minlatitude=42.2&maxlatitude=43.0&minlongitude=1.6&maxlongitude=3.3&format=text&limit=20&orderby=time` | texte, QuakeML | épicentre | temps quasi réel | [CC BY 4.0](https://docs.franceseisme.fr/en/data/acces-donnees/) | 200 ; dernier séisme de magnitude supérieure à 3 : MLv 3,2 le 19/12/2026 ; une requête sur 1996 a répondu 500, une autre 200 |
| ESHM20, aléa probabiliste | EFEHR (ETH Zurich) | `https://efehr-services.ethz.ch/hazard/api/v1/maps/area?lat_min=42.25&lon_min=1.65&lat_max=43.0&lon_max=3.25&modelid=81&imt=PGA&poe=0.002103&timespan=1&soiltype=rock_vs30_800ms-1&aggregationtype=arithmetic&aggregationlevel=0.5` | JSON | 0,1° (environ 10 km) | 128 points | CC BY 4.0, déclarée dans la [description de l'API](https://efehr-services.ethz.ch/hazard/api/openapi.json) (corrigé au contrôle) | 200, 14 ko ; courbes d'aléa et fractiles 5 à 95 % aussi |
| Failles potentiellement actives (BDFA) | ASNR | `https://bdfa.asnr.fr/kml/asnr_bdfa.kmz` | KMZ | trait et point | faible : voir 3.6 ; synthèse de 2010-2014 | [Etalab 2.0 pour les caractéristiques, contours exclus](https://bdfa.asnr.fr/doc/CGU-ASNR.pdf) | 200, 1 Mo ; `bdfa.irsn.fr` redirige |
| Indices néotectoniques (NEOPAL) | BRGM | WFS BRGM, couches `ms:NEOPAL_VALIDE`, `ms:NEOPAL_NON_VALIDE`, `ms:NEOPAL_FAILLE` | GeoJSON, GML | indice ou trait | 4 indices « possibles », 3 rejetés, 2 traits | service déclaré « no conditions apply » | 200 |
| Failles européennes EFSM20 | INGV | `https://services.seismofaults.eu/EFSM20/ows?service=WFS&version=1.1.0&request=GetFeature&typeName=EFSM20:efsm20_cf_top&outputFormat=application/json` | GeoJSON | faille simplifiée | failles du secteur de la Têt et du Tech | [CC BY 4.0](https://seismofaults.eu/efsm20) | 200, 1,4 Mo, 1 248 failles ; l'URL affichée sur le site (`DISS_current`) échoue |
| Stations accélérométriques | Epos-France (RESIF) | `https://ws.resif.fr/fdsnws/station/1/query?network=RA&minlatitude=42.3&maxlatitude=42.95&minlongitude=1.7&maxlongitude=3.2&level=station&format=text` | texte, XML | station | Perpignan, Saint-Paul-de-Fenouillet, Prades, Llo, Prats-de-Mollo, Banyuls | non vérifiée | 200 ; ouvertes à partir de fin 2000, donc aucun enregistrement local de 1996 ; pas de Vs30 dans la fiche de Perpignan |
| Carte géologique 1/50 000 | BRGM | `https://geoservices.brgm.fr/geologie`, WMS, couche `SCAN_D_GEOL50` | image | 1/50 000 | Perpignan testé | non vérifiée | 200 ; image seulement, le vecteur InfoTerre est hors service |
| Vs30 mondial déduit de la pente | USGS | `https://apps.usgs.gov/shakemap_geodata/vs30/global_vs30.grd` | GRD | environ 1 km (non vérifié) | mondial, fichier du 28/09/2022 | non vérifiée | 200 sur l'en-tête, 610 Mo, non téléchargé ; lecture partielle acceptée par le serveur |
| ShakeMap du séisme de 1996 | USGS | `https://earthquake.usgs.gov/fdsnws/event/1/query?eventid=usp0007d8q&format=geojson` | JSON | grille | oui | non vérifiée | 200 ; **à ne pas prendre pour une observation** : 0 station et 0 intensité en entrée, magnitude 4,7 |

InfoTerre (rapports du BRGM) est fermé depuis le 21/10/2026 pour raison de sécurité. Legifrance répond 403 aux requêtes automatiques.

## 3. Méthode et formules

### 3.1 Zonage et accélérations réglementaires

Le département compte **158 communes en zone 3 (modérée) et 68 en zone 4 (moyenne)**. La zone 4 couvre la Cerdagne, le Capcir, le haut Conflent et le haut Vallespir. Perpignan est en zone 3.

Accélération de référence au rocher, catégorie d'importance II : 1,1 m/s² (0,112 g) en zone 3, 1,6 m/s² (0,163 g) en zone 4 ([tableau DREAL reprenant l'arrêté du 22/10/2010](https://www.bourgogne-franche-comte.developpement-durable.gouv.fr/IMG/pdf/classeur-pedagogique-final_25r_cle01c585.pdf)). Les coefficients de sol de cet arrêté n'ont pas pu être lus : non vérifié.

### 3.2 Aléa probabiliste ESHM20

PGA au rocher (Vs30 800 m/s), lu par l'API. Période de retour de 475 ans, moyenne : 0,037 à 0,059 g sur la zone interrogée, plus fort à l'ouest.

| Perpignan (maille 42,7 N, 2,88 E) | 5 % | médiane | moyenne | 95 % |
|---|---|---|---|---|
| 475 ans | 0,025 g | 0,046 g | 0,050 g | 0,081 g |
| 2 500 ans (corrigé au contrôle, la note disait 2 475) | 0,070 g | 0,120 g | 0,135 g | 0,223 g |

Les valeurs de la seconde ligne répondent à `poe=0.000399999`, soit 1/2 500. Avec 1/2 475 (0,000404), l'API répond 200 mais sans aucun point. N'utiliser que les probabilités de la [liste du service](https://efehr-services.ethz.ch/hazard/api/v1/models/81/poe?imt=PGA) (ajouté au contrôle).

ESHM20 donne à 475 ans moins de la moitié de la valeur réglementaire de la zone 3. Les deux études ont des hypothèses différentes, et seule la valeur réglementaire s'applique à la construction.

Le modèle est peut-être bas pour les secousses modérées. Rey et al. (2017) comptent à Perpignan, par interpolation de SisFrance entre 1750 et 2007, 23 intensités d'au moins IV, 12 d'au moins V et 3 d'au moins VI ([tableau de l'article](https://strathprints.strath.ac.uk/62594/1/Rey_etal_JS_2017_Do_French_macroseismic_intensity_observations_agree_with_expectations.pdf)). La courbe ESHM20 en prévoit respectivement 3,4, 0,6 et 0,2 au rocher (calcul maison, V = 0,046 g). Le sol, les répliques et la conversion d'intensité expliquent sans doute une partie de l'écart. Rey et al. concluent dans le même sens pour ESHM13 dans la moitié des villes étudiées.

### 3.3 Intensité : Baumont et al. (2018), équation à retenir

**I = 2,400 + 1,301 · Mw − 2,544 · log10(Rhyp) − 0,00514 · Rhyp**

Rhyp est la distance à l'hypocentre en km : √(distance épicentrale² + profondeur²). Écart-type : inter-événement 0,373, intra-événement 0,227, total **0,437**.

Ces coefficients viennent du [code OpenQuake](https://github.com/gem/oq-engine/blob/master/openquake/hazardlib/gsim/baumont_2018.py), qui cite le supplément de l'article. L'article lui-même ([DOI](https://doi.org/10.1007/s10518-018-0344-6)) était inaccessible. Le modèle codé est [2.2.1.0], pour les régions à forte atténuation. L'appartenance des Pyrénées à cette classe n'a pas été lue dans l'article ; les contrôles de la partie 4 la soutiennent. Calage annoncé sur 30 séismes de Mw 3,6 à 5,8 : 1428 est donc une extrapolation.

L'équation est calée sur des villages réels. Elle contient déjà un sol moyen : ajouter un bonus de sol complet le compterait deux fois.

Valeur test : Mw 5,5 et Rhyp 20 km donnent I = 6,14.

Autres équations françaises :
- Arroucau et al. (2006) : perte d'intensité = [−0,71 (± 0,17) + 0,33 (± 0,07) · I0] · log10(D + 1), D distance épicentrale en km, écart-type 0,78 sur données brutes ([article](https://comptes-rendus.academie-sciences.fr/geoscience/item/10.1016/j.crte.2006.04.006.pdf)). Utile quand on connaît l'intensité épicentrale I0 mais pas la magnitude.
- Bakun et Scotti (2006) proposent un modèle « sud de la France » qui réunit Provence et Pyrénées ([fiche USGS](https://pubs.usgs.gov/publication/70030430)). Article en 403 : **coefficients non vérifiés, à ne pas coder de mémoire**.

### 3.4 Accélération : Kotha et al. (2020), avec réglage pyrénéen

ln(PGA en cm/s²) = e1 + fM + fR + sol + δL2L

- fM = b1·(Mw − 5,7) + b2·(Mw − 5,7)² si Mw ≤ 5,7 ; b3·(Mw − 5,7) au-delà
- fR = [c1 + c2·(Mw − 4,5)] · ln(R/Rréf) + (c3 + δc3) · (R − Rréf)/100
- R = √(Rjb² + h²) et Rréf = √(30² + h²), avec Rjb la distance à la projection de la faille en surface
- h = 4 km si la profondeur est ≤ 10 km, 8 km jusqu'à 20 km, 12 km au-delà
- sol = g0 + g1·ln(Vs30/800) + g2·ln²(Vs30/800)

| PGA | Valeur | PGA | Valeur |
|---|---|---|---|
| e1 | 3,93782 | c3 | −0,609876 |
| b1 | 2,06573 | δc3, région « Pyrenees » | +0,54657 (± 0,10124) |
| b2 | 0,304988 | δL2L, épicentre en zone GBTC003 (presque tout le 66, voir ci-dessous) | −0,15559 (± 0,18110) |
| b3 | 0,444774 | g0 | −0,222196 |
| c1 | −1,497875 | g1 | −0,558849 |
| c2 | 0,281241 | g2 | −0,133015 |

Écarts-types en logarithme naturel : événement 0,4418, résiduel 0,4672, site 0,3897, total **0,752**. La vraie valeur a donc environ deux chances sur trois d'être entre la moitié et le double de la médiane. Sources : [code](https://github.com/gem/oq-engine/blob/master/openquake/hazardlib/gsim/kotha_2020.py) et [cartes de régions](https://github.com/gem/oq-engine/tree/master/openquake/hazardlib/gsim/Kotha_2020) OpenQuake, où j'ai localisé Perpignan, Saint-Paul, Prades, Font-Romeu et Camprodon.

**Corrigé au contrôle.** Dans OpenQuake, δc3 dépend de l'endroit où l'on calcule la secousse et δL2L de l'épicentre. Les 226 communes sont bien dans la région « Pyrenees » pour δc3. Pour δL2L, huit communes de l'extrême sud sont dans une autre zone, GMTC001 : L'Albère, Amélie-les-Bains-Palalda, Banyuls-sur-Mer, Cerbère, Coustouges, Maureillas-las-Illas, Le Perthus et Saint-Laurent-de-Cerdans (test sur le centre de chaque commune). Pour un épicentre placé là, δL2L vaut +0,16152 (± 0,25478), et la PGA est 1,37 fois plus forte qu'avec la valeur du tableau. Lire la zone dans les fichiers de régions, sans constante unique pour le 66.

Article : [DOI](https://doi.org/10.1007/s10518-020-00869-1).

Piège : pour la vitesse (PGV), le réglage pyrénéen rend le terme c3 positif (+0,17), donc croissant avec la distance. Garder la valeur générale (−0,304) pour la PGV.

Valeur test (Mw 5,5, Rjb 20 km, profondeur 10 km, Vs30 800) : 47,2 cm/s² sans réglage régional, 38,3 avec.

### 3.5 Accélération : Akkar et al. (2014), second avis

Version à distance épicentrale Re, PGA en g, Mw ≤ 6,75, faille décrochante :

ln(PGA) = 2,52977 + 0,0029·(Mw − 6,75) − 0,05496·(8,5 − Mw)² + [−1,31001 + 0,2529·(Mw − 6,75)] · ln√(Re² + 7,5²)

Ajouter −0,1091 pour une faille normale, +0,0937 pour une inverse. Écarts-types : 0,6375 (intra) et 0,3581 (inter), total 0,731. Sol pour Vs30 < 750 : b1·ln(x) + b2·ln[(PGAréf + 2,5·x^3,2) / ((PGAréf + 2,5)·x^3,2)], avec x = Vs30/750, b1 = −0,41997, b2 = −0,28846. Source : [code OpenQuake](https://github.com/gem/oq-engine/blob/master/openquake/hazardlib/gsim/akkar_2014.py), article [DOI](https://doi.org/10.1007/s10518-013-9461-4).

Valeur test (Mw 5,5, Re 20 km, Vs30 750) : 51,5 cm/s². Pour Mw 5,0 à 10 km, au rocher : Kotha pyrénéen 0,040 g, Kotha général 0,052 g, Akkar 0,076 g. Montrer l'écart entre modèles fait partie de l'honnêteté du résultat.

### 3.6 Failles

| Source | Têt | Tech |
|---|---|---|
| NEOPAL (comité d'experts, BRGM) | « Sud Têt », escarpement sur 80 km, indice « possible » ; si activité récente il y a, déplacement cumulé « inférieur à une dizaine de mètres pour les 500 000 dernières années », soit moins de 0,02 mm/an ; un cône quaternaire non décalé recouvre la faille à Fillols | escarpement de 40 km, indice « possible », âge des facettes débattu |
| EFSM20 (Europe) | FRCF00Y, 82 km, 0,04 à 0,12 mm/an, Mw maximale 6,6 (6,4 à 6,9) | FRCF00Z, 41 km, 0,06 à 0,17 mm/an, Mw maximale 6,3 (6,1 à 6,6) |
| BDFA (ASNR) | aucun segment caractérisé trouvé dans le 66 : la base vise les 50 km autour des installations nucléaires | idem |

EFSM20 ne nomme pas les failles : le rattachement à la Têt et au Tech est le mien, d'après le tracé. Pour la Têt, la vitesse d'EFSM20 est 2 à 6 fois plus élevée que le plafond donné par NEOPAL. Les magnitudes maximales sont calculées à partir de la taille des failles, aucune n'a été observée.

### 3.7 Conversion entre accélération et intensité

Caprio et al. (2015), relation mondiale, PGA en cm/s² :
- I = 2,270 + 1,647·log10(PGA) si log10(PGA) ≤ 1,6
- I = −1,361 + 3,822·log10(PGA) au-delà

Article ([DOI](https://doi.org/10.1785/0120140286)) non ouvert : coefficients **non vérifiés à la source**. Ils redonnent les trois couples publiés par Rey et al. (2017), IV = 0,011 g, V = 0,046 g et VI = 0,084 g, à 0,04 degré près : on trouve 3,97, 4,96 et 5,96 (corrigé au contrôle, la note disait 0,01). Rey et al. citent un écart-type de 0,4 sur log10(PGA), soit un facteur 2,5.

Pour une carte d'intensité, passer directement par Baumont. La chaîne magnitude, PGA, intensité cumule deux incertitudes et sous-estime ici les observations (partie 4).

### 3.8 Effets de site

Sans Vs30 mesuré, ESHM20 fournit une version de Kotha fondée sur la pente et l'âge géologique (mêmes sources) : ln(amplification) = (V1 + a) + (V2 + b)·ln(pente), pente bornée entre 0,0005 et 0,3, V1 = −0,21385, V2 = −0,07866, écart-type de site 0,507.

| Terrain | a | b | Exemple |
|---|---|---|---|
| Holocène (alluvions récentes) | +0,03349 | −0,00317 | pente 0,3 % : × 1,34 |
| Pléistocène (terrasses) | +0,17767 | +0,04525 | pente 1 % : × 1,12 |
| Cénozoïque (dont Pliocène) | −0,12856 | −0,04047 | pente 1 % : × 1,23 |
| Paléozoïque (massifs) | −0,04689 | −0,01778 | pente 30 % : × 0,87 |

**Corrigé au contrôle.** Ces facteurs se rapportent au modèle sans terme de sol, et non au rocher à 800 m/s, où g0 vaut −0,222. Ils remplacent le terme « sol » du § 3.4 ; les multiplier par une PGA déjà calculée avec Vs30 = 800 serait faux. Par rapport au rocher à 800 m/s, les quatre exemples donnent × 1,68, × 1,40, × 1,53 et × 1,08 (calcul maison, [code](https://github.com/gem/oq-engine/blob/master/openquake/hazardlib/gsim/kotha_2020.py)).

Ces facteurs s'appliquent à la PGA, pas à l'intensité de Baumont. La pente doit être calculée à la même maille que dans ESHM20 (non vérifiée), et non sur un MNT à 1 m. Cette méthode distingue plaine et massif. Elle ignore la profondeur du bassin du Roussillon et sa résonance.

## 4. Cas de validation

### 4.1 Saint-Paul-de-Fenouillet, 18 février 1996, 01 h 45 UTC

SisFrance : 42°44' N, 2°34' E, intensité épicentrale VI, qualité A pour les deux. Dommages estimés à 15 M€ ([DDRM 66](https://www.pyrenees-orientales.gouv.fr/content/download/8042/48290/file/ddrm66-12-07-sismiq.pdf)).

La magnitude dépend de l'agence : MLv 5,6 (Rénass), mb 4,7 (USGS), mb 4,6 (ISC). La profondeur aussi : 5 km fixés (Rénass), 10 km (USGS), 14,9 ± 4,2 km ([ISC](http://www.isc.ac.uk/fdsnws/event/1/query?starttime=1996-02-18T01:40:00&endtime=1996-02-18T01:50:00&format=isf2)). Aucune Mw publiée n'a été vérifiée. Pour le scénario : Mw 5,0 à 5,2, profondeur 10 km.

Ajouté au contrôle : 60 communes du 66, dont Canohès, ont été reconnues en catastrophe naturelle « secousse sismique » pour le 18/02/1996 ([API GASPAR](https://www.georisques.gouv.fr/api/v1/gaspar/catnat?code_insee=66038&page_size=100)). C'est un indice de dégâts indépendant, à ne pas confondre avec une intensité.

Test sur les 23 localités lisibles d'intensité III ou plus (première page alphabétique de la fiche SisFrance, d'Agen à Amélie-les-Bains, lue dans une copie archivée de 2016 ; les 28 pages suivantes n'ont pas été lues). Ce test est **non vérifié au contrôle** : la copie archivée n'a pas été rouverte. Les valeurs calculées ont été refaites et sont exactes, les intensités observées n'ont pas été relues :

| Réglage (Baumont, 10 km) | Biais (observé − calculé) | Écart quadratique | Localités à ± 1 degré |
|---|---|---|---|
| Mw 4,8 | +0,40 | 0,77 | 83 % |
| Mw 5,0 | +0,14 | 0,67 | 83 % |
| Mw 5,2 | −0,12 | 0,67 | 83 % |

| Localité | Distance | Observé | Baumont Mw 5,0 | Baumont Mw 5,2 | Kotha puis Caprio, rocher, Mw 5,0 |
|---|---|---|---|---|---|
| Épicentre | 0 km | VI | 6,3 | 6,6 | non calculé |
| Albières (11) | 25 km | 5 | 5,1 | 5,4 | 4,1 |
| Amélie-les-Bains (66) | 29 km | 4,5 | 4,9 | 5,2 | 3,9 |
| Albas (11) | 32 km | 4 | 4,9 | 5,1 | 3,8 |
| Alet-les-Bains (11) | 39 km | 5 | 4,6 | 4,9 | 3,6 |
| Ajac (11) | 50 km | 4 | 4,3 | 4,6 | 3,4 |
| Alairac (11) | 57 km | 4,5 | 4,1 | 4,4 | 3,3 |

Prédiction sans observation lue en face : Perpignan 5,0, Prades 5,4, Maury et Saint-Paul 5,9 (Mw 5,0).

### 4.2 Séisme catalan du 2 février 1428

Épicentre 42,275 N, 2,322 E (EPICA) ou 42,319 N, 2,28 E (SisFrance), près de Camprodon. Intensité épicentrale IX. Magnitude : **Mw 6,04** dans EPICA, **6,5** dans Olivera et al. 2006 (lu dans un [résumé](https://www.medievalists.net/2009/04/the-earthquakes-of-the-xiv-and-xv-centuries-in-catalonia/)). Intensités observées en EMS-98, Olivera et al. 2006, via AHEAD.

| Localité | Distance | Observé | Baumont Mw 6,04 | Baumont Mw 6,5 |
|---|---|---|---|---|
| Camprodon | 6 km | 9 | 7,5 | 8,1 |
| Prats-de-Mollo | 19 km | 7-8 | 6,7 | 7,3 |
| Saint-Martin-du-Canigou | 29 km | 7-8 | 6,3 | 6,9 |
| Arles-sur-Tech | 33 km | 7 | 6,2 | 6,8 |
| Puigcerdà | 37 km | 8 | 6,0 | 6,6 |
| Perpignan | 67 km | 6 | 5,3 | 5,9 |
| Limoux | 87 km | 5-6 | 4,9 | 5,5 |
| Barcelone | 100 km | 6-7 | 4,7 | 5,2 |
| Narbonne | 115 km | 6 | 4,4 | 5,0 |

Sur 70 points, le calcul est trop bas de 0,6 degré avec Mw 6,5 et de 1,2 avec Mw 6,04. Causes possibles : magnitude hors du domaine de calage, source traitée comme un point, et intensités médiévales tirées vers le haut. Olivera et al. signalent que les dégâts des séismes de 1427 et de 1428 ont pu être mélangés, et que beaucoup de textes décrivent un seul édifice ([étude RHISE](https://emidius.mi.ingv.it/RHISE/ii_14oli/ii_14oli.html)). Retenir Mw 6,5 pour rejouer 1428, avec 6,04 en variante basse.

### 4.3 Autres repères

| Date | Lieu | Intensité épicentrale | Intensité locale maximale dans le 66 |
|---|---|---|---|
| 15/03/1427 | Amer (Catalogne) | VIII-IX (RHISE), 6 (AHEAD) | sans donnée |
| 15/05/1427 | Olot (Catalogne) | IX (RHISE), 8 (AHEAD et SisFrance) | sans donnée |
| 27/12/1755 | Conflent (Prades) | VI | VIII à Ria |
| 02/02/1783 | Vallespir (Prats-de-Mollo) | VII | VII |
| 23/09/1922 | Saint-Paul-de-Fenouillet | VI-VII | VI-VII |
| 28/12/1922 | Millas | VI | VI |
| 03/11/1978 | Tautavel (épicentre sur la commune, à 8 km de Vingrau) | V-VI | sans donnée |

Sources : SisFrance (WFS), DDRM 66, AHEAD, RHISE. L'écart sur Olot et Amer montre que les intensités historiques bougent d'une révision à l'autre. Aucun séisme fort n'est localisé à Vingrau dans ces sources ; le plus proche est celui de Tautavel en 1978.

Ajouté au contrôle : le [DDRM, édition 2023](https://www.pyrenees-orientales.gouv.fr/contenu/telechargement/47803/364931/file/Rapport+DDRM66+-+2024-11-06.pdf) cite un séisme du 28/11/1920 à Saint-Paul-de-Fenouillet, d'intensité VII. SisFrance (WFS) n'a rien à cette date. Il donne un séisme le 18/11/1920, d'intensité V au plus, et l'ancien DDRM de 2012 n'en parle pas. **Non vérifié** : ne pas l'afficher sans l'avis du BRGM.

Attention à l'intensité interpolée du BRGM. Pour 29 communes dont le DDRM donne le maximum observé, l'interpolation est plus haute de 0,53 en moyenne (de −0,80 à +1,45). Saint-Paul-de-Fenouillet : 7,63 interpolé, VI-VII observé. Perpignan : 6,02 et VI. Sur le département, elle va de 5,93 (Le Barcarès) à 8,27 (Valcebollère).

## 5. Limites et ce qu'il ne faut pas affirmer

1. Ne jamais annoncer un séisme, une date ou une « probabilité cette année » pour une commune.
2. Ne pas écrire que la faille de la Têt est « active » sans nuance. Formule juste : « activité récente possible, débattue ».
3. Ne pas présenter la magnitude de 1428 comme connue : 6,0 et 6,5 circulent, et chaque scénario doit dire laquelle il prend.
4. Ne pas descendre sous la commune. Les équations donnent une valeur moyenne, et le résultat par rue serait inventé.
5. Ne pas présenter l'intensité maximale interpolée comme un fait observé.
6. Ne pas comparer ESHM20 à la valeur réglementaire pour conclure que la règle est trop sévère.
7. Pour Mw supérieure à 6, la distance à l'épicentre ne suffit plus près de la source : il faut une faille étendue.
8. L'intensité décrit des effets moyens sur un ensemble de bâtiments. Elle ne dit rien d'un immeuble précis.
9. Les coefficients viennent du code OpenQuake, pas des tableaux des articles. Une relecture par un sismologue s'impose avant toute présentation officielle.

Non vérifié ou manquant : intensités de 1996 à Perpignan et dans la plupart des communes du 66 (bilan BCSF 1993-1996, publié en 1998, à demander) ; Mw de 1996 ; coefficients de Bakun et Scotti ; carte BRGM des classes de sol (rapport RP-66250-FR, référence non confirmée, InfoTerre fermé) ; microzonage de Perpignan et épaisseur des sédiments du Roussillon ; vitesse de la Têt dans les articles spécialisés ; licences marquées « non vérifiée » ; liquéfaction, glissements de terrain et tsunami, non étudiés ici.

## 6. Cas d'usage

- Fiche par commune : zone réglementaire, maximum observé quand il existe, maximum interpolé signalé comme tel, séismes proches.
- Rejouer 1996 et 1428, points observés superposés au calcul, pour que l'élu voie l'écart.
- Exercice de crise (plan communal de sauvegarde) : l'utilisateur choisit épicentre, magnitude (4,5 à 6,5) et profondeur (5 à 15 km), et l'outil donne une fourchette par commune.
- Suivi : liste des derniers séismes Rénass autour du département, avec lien vers la fiche officielle.

Affichage conseillé : « intensité probable V à VI », jamais « 5,4 ». Fourchette à 1 écart-type (± 0,44) par défaut, à 2 en option.

## 7. Sources

Équations
- Baumont et al. 2018 : https://doi.org/10.1007/s10518-018-0344-6 (non ouvert), code https://github.com/gem/oq-engine/blob/master/openquake/hazardlib/gsim/baumont_2018.py
- Kotha et al. 2020 : https://doi.org/10.1007/s10518-020-00869-1 (non ouvert), code https://github.com/gem/oq-engine/blob/master/openquake/hazardlib/gsim/kotha_2020.py
- Akkar et al. 2014 : https://doi.org/10.1007/s10518-013-9461-4 (non ouvert), code https://github.com/gem/oq-engine/blob/master/openquake/hazardlib/gsim/akkar_2014.py
- Arroucau et al. 2006 : https://comptes-rendus.academie-sciences.fr/geoscience/item/10.1016/j.crte.2006.04.006.pdf
- Bakun et Scotti 2006 : https://pubs.usgs.gov/publication/70030430 (résumé, vu par la recherche)
- Caprio et al. 2015 : https://doi.org/10.1785/0120140286 (non ouvert)
- Rey et al. 2017 : https://strathprints.strath.ac.uk/62594/1/Rey_etal_JS_2017_Do_French_macroseismic_intensity_observations_agree_with_expectations.pdf

Séismes historiques et instrumentaux
- SisFrance, épicentres et intensités : https://geoservices.brgm.fr/risques
- SisFrance, fiche 660095 (1996), copie archivée : https://web.archive.org/web/20160310021106/http://www.sisfrance.net/fiche_observations.asp?NUMEVT=660095
- AHEAD, séisme de 1428 : https://www.emidius.eu/AHEAD/event/14280202_0800_000
- EPICA v1.1 : https://doi.org/10.13127/epica.1.1
- Olivera et al., révision des séismes de 1427 (RHISE) : https://emidius.mi.ingv.it/RHISE/ii_14oli/ii_14oli.html
- BCSF-Rénass : https://docs.franceseisme.fr/en/data/acces-donnees/
- USGS, 1996 : https://earthquake.usgs.gov/earthquakes/eventpage/usp0007d8q
- DDRM 66 (2012), chapitre sismique : https://www.pyrenees-orientales.gouv.fr/content/download/8042/48290/file/ddrm66-12-07-sismiq.pdf

Aléa, failles, règles
- ESHM20, service web : http://hazard.efehr.org/en/web-services/hazard-map-data/
- EFSM20 : https://doi.org/10.13127/efsm20
- BDFA : https://bdfa.asnr.fr/ ; méthode, Jomard et al. 2017 : https://nhess.copernicus.org/articles/17/1573/2017/
- Géorisques, API de zonage : https://georisques.gouv.fr/api/v1/zonage_sismique?code_insee=66136
- Accélérations réglementaires : https://www.bourgogne-franche-comte.developpement-durable.gouv.fr/IMG/pdf/classeur-pedagogique-final_25r_cle01c585.pdf
