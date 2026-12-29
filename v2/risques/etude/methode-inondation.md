# Passer d'un débit à une carte de profondeur dans les Pyrénées-Orientales : quelle méthode simplifiée ?

Étude du 29/12/2026. Sources ouvertes et accès testés ce jour. « Non vérifié » signale ce qui n'a pas pu être lu dans le texte d'origine. « Essai maison » signale un calcul fait pour cette note, non relu par un hydraulicien.

## 1. Verdict

**HAND avec courbe de tarage synthétique : non pour la plaine du Roussillon, oui comme aperçu indicatif dans les vallées encaissées.** C'est la méthode la plus simple et la plus citée, mais elle suppose que l'eau débordée reste dans le creux de sa rivière. En aval de Perpignan et de Rivesaltes, c'est l'inverse : la Têt et l'Agly coulent sur un « lit en toit » et l'eau qui déborde s'en éloigne.

Mesure faite pour cette note : seuls **13,5 %** de la zone inondable officielle Têt + Agly (scénario moyen, 123 km²) se drainent vers la Têt ou l'Agly. HAND ne peut donc pas en inonder davantage, quel que soit le débit ou la rugosité. Dans la vallée moyenne de la Têt, la part est de 94 %.

**Méthode à retenir : un modèle 2D simplifié (« inertie locale », équation du code LISFLOOD-FP), calculé à l'avance** pour une série de débits par cours d'eau. Le navigateur affiche et interpole les résultats. Un premier essai non calé donne un CSI de 0,73 contre la carte officielle, avec des réserves importantes (section 4.3).

**Règle d'affichage.** La carte officielle (TRI, PPRi) passe en premier. La simulation vient en complément, étiquetée « scénario indicatif », et ne la remplace jamais.

| Milieu | HAND + tarage | 2D inertie locale | Ce qu'on affiche |
|---|---|---|---|
| Vallées encaissées (Conflent, Vallespir, haut Agly) | utilisable, aperçu | mieux | simulation indicative |
| Têt moyenne (Ille à Saint-Estève) | médiocre (CSI 0,37 à 0,55 en essai maison) | à faire | carte officielle, puis simulation |
| Plaine Têt, Agly, Réart (lits en toit, digues) | **à exclure** | possible après calage | carte officielle, puis simulation |
| Bord de mer, étangs | à exclure | niveau marin imposé à l'aval | carte officielle submersion |
| Rue par rue en ville | à exclure | insuffisant sans bâti, ponts et réseaux | étude locale seulement |

## 2. Données

Tests du 29/12/2026, requêtes réelles autour de Perpignan ou sur le département entier.

| Nom | Producteur | URL d'accès | Format, résolution | Couverture du 66, date | Licence | Test fait |
|---|---|---|---|---|---|---|
| MNT LiDAR HD | IGN | `https://data.geopf.fr/wms-r/wms`, couche `IGNF_LIDAR-HD_MNT_ELEVATION.ELEVATIONGRIDCOVERAGE.LAMB93` | BIL 32 bits, produit à 50 cm, taille de maille au choix par WMS | plaine et vallée de la Têt testées, aucun trou à terre ; reste du 66 non vérifié | Licence Ouverte 2.0 ([fiche](https://www.data.gouv.fr/datasets/mnt-lidar-hd)) | 200, 5,76 Mo pour 6 × 6 km à 5 m ; 20 × 20 km puis 20 × 10 km récupérés |
| RGE ALTI | IGN | même WMS, couche `RGEALTI-MNT_PYR-ZIP_FXX_LAMB93_WMS` ; archives : `https://data.geopf.fr/telechargement/resource/RGEALTI?zone=D066` | BIL ou ASC/TIF, 1 m et 5 m | département entier ; éditions 1 m du 26/11/2024 et 5 m du 04/10/2023 | Licence Ouverte 2.0 ([fiche](https://www.data.gouv.fr/datasets/rge-alti-r)) | 200 pour le WMS et la liste ; archive non téléchargée (taille) |
| Altitude d'un point | IGN | `https://data.geopf.fr/altimetrie/1.0/calcul/alti/rest/elevation.json` | JSON | oui | à défaut d'autre mention, Licence Ouverte ([CGU](https://cartes.gouv.fr/cgu/)) | 200, z = 18,65 m ; limite de 5 requêtes/s |
| BD TOPO, tronçons hydrographiques, bâti | IGN | `https://data.geopf.fr/wfs/ows`, `BDTOPO_V3:troncon_hydrographique`, `BDTOPO_V3:batiment` | GeoJSON, vecteur | oui, en continu | Licence Ouverte 2.0 ([fiche](https://www.data.gouv.fr/datasets/bd-topo-r)) | 200, 1 621 tronçons lus sur la plaine ; attention, bras doublés |
| Zones inondables du TRI Perpignan-Saint-Cyprien | État (DREAL, DDTM), diffusion Géorisques | `https://www.georisques.gouv.fr/services`, WFS `ms:ALEA_SYNT_01_01FOR_FXX` (fréquent), `_02MOY_` (moyen), `_04FAI_` (rare) | GML, vecteur | Têt, Agly, Réart, Tech dans le TRI ; objets datés 2014 à 2021 | **« non spécifiée »** sur [data.gouv.fr](https://www.data.gouv.fr/datasets/666028132e577b5a3e9fc8f5) : à clarifier avant diffusion | 200 ; 500 objets max par requête, 2 272 objets lus par tuiles. Archives `files.georisques.fr` : connexion coupée |
| Repères de crues | Réseau Vigicrues | `https://www.reperesdecrues.developpement-durable.gouv.fr/recherche/recherche_repere/export/csv?departement[]=66` | CSV, points avec altitude de l'eau | 500 repères lus (export plafonné à 500, il peut en manquer), 417 avec altitude | réutilisation permise avec mention « © VIGICRUES » et date | 200, 147 Ko |
| Débits mesurés | Hub'Eau (Hydroportail) | `https://hubeau.eaufrance.fr/api/v2/hydrometrie/` | JSON | 133 sites référencés dans le 66 | licence non vérifiée | 200 et 206 |
| Occupation du sol (OCS GE) | IGN | `https://data.geopf.fr/telechargement/resource/OCSGE?zone=D066` | GPKG | 2018, 2021 et 2024 | licence non vérifiée | 200 sur la liste ; archive non ouverte |
| Débits de crue SHYREG | INRAE | `https://shyreg.recover.inrae.fr/` | fiches PDF par bassin | bassins non jaugés | **restreinte** : lettre d'engagement, usage limité à l'étude ([texte](https://shyreg.recover.inrae.fr/Lettre_engagement_Shyreg_debit_generique.pdf), lu en extrait de recherche) | 200, mais page de contrôle anti-robot : données non testées |
| HAND mondial 30 m | ASF (Copernicus GLO-30) | `https://glo-30-hand.s3.amazonaws.com/v1/2021/Copernicus_DSM_COG_10_N42_00_E002_00_HAND.tif` | GeoTIFF, 30 m | dalle N42 E002 | non vérifiée | 200 sur l'en-tête, 73 Mo, non téléchargé ; modèle de surface, trop grossier ici |

La bathymétrie n'est pas dans ces MNT : le laser s'arrête à la surface de l'eau. Hocini et al. (2021) acceptent cette limite pour les petits cours d'eau méditerranéens presque à sec, mais montrent une forte erreur à Carcassonne, où le lit de l'Aude est profond.

## 3. Méthodes et formules

### 3.1 HAND et courbe de tarage synthétique

HAND (« hauteur au-dessus du drain le plus proche ») donne à chaque pixel son altitude moins celle du point de rivière où il se draine. Pour un tronçon de longueur L et de pente S, et une hauteur d'eau h, avec a la surface d'un pixel et s sa pente ([documentation TauDEM](https://hydrology.usu.edu/taudem/taudem5/help54/CatchHydroGeo.html), qui met en œuvre Zheng et al. 2018) :

- volume V(h) = Σ (h − HAND) · a, sur les pixels où HAND < h
- surface mouillée Ab(h) = Σ a · √(1 + s²)
- section A = V / L ; périmètre P = Ab / L ; rayon hydraulique R = A / P
- **Q(h) = (1/n) · A · R^(2/3) · S^(1/2)**

On inverse Q(h) pour trouver h, puis profondeur = h − HAND.

Réglages de la chaîne opérationnelle américaine ([fichier de paramètres](https://github.com/NOAA-OWP/inundation-mapping/blob/dev/config/params_template.env), licence Apache 2.0) : tronçons de 1 500 m au plus, n = 0,06, pente plancher 0,001. Le [code](https://github.com/NOAA-OWP/inundation-mapping/blob/dev/src/subdiv_chan_obank_src.py) prend par défaut 0,06 dans le lit et 0,12 sur les rives. **La NOAA retire du calcul les zones protégées par des digues** (`mask_leveed_area_toggle=True`).

### 3.2 Manning-Strickler : quelles rugosités ?

V = K · R^(2/3) · S^(1/2), avec K = 1/n (K de Strickler, n de Manning).

| Milieu | n | K équivalent | Source |
|---|---|---|---|
| Crue éclair méditerranéenne, valeur unique | 0,066 | 15 | [Hocini et al. 2021](https://hess.copernicus.org/articles/25/2979/2021/) : des valeurs plus faibles sous-estimaient les hauteurs |
| Crues éclair d'Europe reconstituées | ≥ 0,05 dans 67 % des cas *(phrase coupée à l'extraction du PDF au contrôle du 29/12/2026 : le « 67 % » est présent, la fin de la phrase n'a pas pu être relue — **à reconfirmer**)* | ≤ 20 | [Lumbroso et Gaume 2012](https://eprints.hrwallingford.com/id/eprint/876/) |
| Lit de galets 64 à 256 mm, valeur de base | 0,030 à 0,050 | 20 à 33 | [USGS WSP 2339](https://pubs.usgs.gov/wsp/2339/report.pdf), tableau 1 |
| Cultures, vergers et **vignes** | 0,020 à 0,05 | 20 à 50 | [HEC-RAS 2D](https://www.hec.usace.army.mil/confluence/rasdocs/r2dum/latest/developing-a-terrain-model-and-geospatial-layers/creating-land-cover-mannings-n-values-and-impervious-layers) |
| Broussailles | 0,07 à 0,16 | 6 à 14 | idem |
| Forêt de feuillus | 0,10 à 0,20 | 5 à 10 | idem |
| Urbain peu dense / moyen / dense | 0,06 à 0,12 / 0,08 à 0,16 / 0,12 à 0,20 | 8 à 17 / 6 à 13 / 5 à 8 | idem |
| Maille contenant un bâtiment | 0,25 à 0,5 | 2 à 4 | idem |

**Proposition, à caler** : K = 25 dans le lit, 15 en plaine cultivée, 8 à 10 en ville, avec un calcul bas et un calcul haut (K ± 30 %). Le [guide PPRi 2024](https://www.ecologie.gouv.fr/sites/default/files/documents/Guide%20PPRI%20debordement%20de%20cours%20d%27eau%202024.pdf) ne donne pas de table de rugosité : il demande de caler sur des crues observées. *Corrigé au contrôle du 29/12/2026 : la note ajoutait « et cite un écart de 10 à 20 cm comme usuellement acceptable ». Aucune tolérance de calage de cet ordre n'a été retrouvée dans le guide. Les deux occurrences de « 20 cm » parlent d'autre chose : p. 3499-3503 du texte extrait, il s'agit du seuil de hauteur « extrêmement faible » sous lequel on peut adapter la classe d'aléa (« il est recommandé de ne pas dépasser 20 cm », et de ne pas recourir à cette adaptation au-delà de 3 m/s) ; l'autre occurrence est une marge de 20 cm ajoutée aux résultats de simulation. **La tolérance de calage du guide est donc non vérifiée** ; le critère de la section 4.4 reste un choix de l'étude, pas une référence officielle.*

### 3.3 Modèle 2D à inertie locale (méthode proposée)

Débit par mètre de largeur entre deux mailles, équation 19 de [Shaw et al. 2021](https://gmd.copernicus.org/articles/14/3577/2021/), d'après Bates et al. 2010 :

**q(t+Δt) = [q − g · hf · Δt · Δη/Δx] / [1 + g · Δt · n² · |q| / hf^(7/3)]**

avec η la cote de l'eau et hf = max(η) − max(z) entre les deux mailles. La hauteur se met à jour par simple bilan de volume, donc le volume d'eau est limité à ce qui entre. Pas de temps : Δt = α · Δx / √(g·h), avec α jusqu'à 0,7. Domaine recommandé : écoulement graduel et fluvial, n ≥ 0,03. À éviter pour les ruptures brutales et les torrents très raides (régime torrentiel).

### 3.4 Autres méthodes simples

- **FwDET** ([Cohen et al. 2019](https://nhess.copernicus.org/articles/19/2053/2019/), [code GPL-2.0](https://github.com/csdms-contrib/fwdet)) : on part d'une emprise connue. Chaque pixel prend la cote du terrain au bord inondé le plus proche ; profondeur = cote du bord − cote du sol. Écart moyen avec un modèle hydrodynamique : 0,18 m sur un cas côtier (MNT 1 m), 0,31 m sur un cas fluvial (MNT 10 m). Les digues et remblais provoquent de fortes surestimations locales. Utile pour estimer une profondeur à partir d'une emprise satellite ou officielle, pas pour prévoir une emprise.
- **Plan d'eau horizontal (« baignoire »)** : seulement pour une cuvette fermée ou un étang. Sans limite de volume, il inonde trop.
- **Volume limité** : le régime permanent surestime l'emprise quand le volume de crue est petit devant la plaine (Hocini et al. 2021). Dans le Roussillon il faut un hydrogramme, pas un débit de pointe seul.

### 3.5 Hydrogramme et temps de montée

**Temps de réponse minimal d'un bassin** (Marchi et al. 2010, cité par Lumbroso et Gaume 2012 ; A en km², TL en heures) : TL = 0,08 · A^0,55 jusqu'à 350 km², TL = 0,003 · A^1,10 au-delà. C'est la **borne basse** observée entre le centre de la pluie et la pointe, pas une moyenne.

| Bassin (surface Hub'Eau) | TL minimal calculé |
|---|---|
| Canterrane à Terrats, 31 km² | 0,5 h |
| Réart à la RN 114, 145 km² | 1,2 h |
| Tech aval, 729 km² | 4,2 h |
| Agly à Rivesaltes, 1 053 km² | 6,3 h |
| Têt à Perpignan, 1 300 km² | 8,0 h |

**Temps de concentration.** Les formules peuvent différer entre elles jusqu'à 500 % ([Grimaldi et al. 2012](https://agris.fao.org/search/en/providers/122535/records/65dfcee34c5aef494fe58f9f)) : en calculer plusieurs et afficher la fourchette.
- Giandotti : tc = (4√A + 1,5 L) / (0,8 √Δz) ; tc en h, L en km, Δz entre altitude moyenne et exutoire en m.
- Kirpich : tc = 0,0667 · L^0,77 / J^0,385 ; tc en h, J en m/m. Ces deux formules viennent d'une [étude en Méditerranée](https://www.itia.ntua.gr/en/getfile/1777/1/documents/tc_paper.pdf) où Kirpich donne des temps nettement plus courts.
- Méthode des vitesses ([guide Sétra 2006](https://piles.cerema.fr/IMG/pdf/setra_guide_technique_assainissement_routier_2006_cle04a7e3.pdf)) : écoulement concentré V = 15 · √p, soit 1,5 m/s à 1 % et 3,35 m/s à 5 %.
- Même guide, façade méditerranéenne : méthode rationnelle jusqu'à 10 km², formule de transition de 10 à 50 km², Crupédix au-delà de 50 km².

**Hydrogramme type** ([NRCS, chapitre 16](https://directives.nrcs.usda.gov/sites/default/files2/1720461096/Chapter%2016%20-%20Hydrographs.pdf)) : triangle avec Tp = D/2 + 0,6 · tc, durée totale 2,67 · Tp et Qp = 0,208 · A · R / Tp (A en km², R lame ruisselée en mm, Tp en h ; conversion en unités SI faite ici). Le coefficient monte d'environ un quart en terrain raide (facteur 600 au lieu de 484).

**Les crues locales n'ont pas toutes cette forme.** Lecture graphique des courbes du [rapport TRI](https://www.rhone-mediterranee.eaufrance.fr/sites/sierm/files/content/2018-08/TRI_PERPIGNAN_RAPPORT.pdf) :
- **Réart, crue centennale à la RN 114** (p. 40) : de 100 à environ 545 m³/s en 3 h environ, puis longue décrue. Crue éclair.
- **Têt, crue de 1940 à Perpignan** (p. 28) : pointe d'environ 3 400 m³/s vers la 16ᵉ heure, plus de 2 500 m³/s pendant plus d'une journée. Un triangle court serait faux. Le débit reconstitué à la mer plafonne vers 1 350 m³/s : le reste est passé par la plaine. Environ 180 des 380 millions de m³ dépassent ce plafond (intégration maison, ± 15 % au jugé).

**Contrôle d'un débit saisi par l'utilisateur** : enveloppe européenne des crues éclair Qu = 97 · A^(−0,4) m³/s/km² (Gaume et al. 2009, cité par Lumbroso et Gaume), soit environ 1 900 m³/s pour le Réart à la RN 114 *(recalculé au contrôle du 29/12/2026 : 13,25 m³/s/km² × 145 km² = 1 921 m³/s ✓)*. Au-delà, refuser ou avertir. *Corrigé au contrôle : la note ajoutait « jeu de données centré sur les bassins de moins de 500 km² ». Cette borne n'a pas été retrouvée dans le texte de Lumbroso et Gaume ; ce qu'il dit, c'est que l'enveloppe est bâtie sur une soixantaine de crues éclair européennes dont beaucoup ont des périodes de retour supérieures à 500 ans. **La gamme de surfaces couverte par l'enveloppe est donc non vérifiée** : ne pas la citer tant qu'elle ne l'est pas.*

### 3.6 Danger : hauteur et vitesse

**Référence française**, [arrêté du 5 juillet 2019, article 2](https://aida.ineris.fr/reglementation/arrete-050719-relatif-a-determination-qualification-representation-cartographique) :

| Hauteur | Dynamique lente | Moyenne | Rapide |
|---|---|---|---|
| moins de 0,5 m | faible | modéré | fort |
| 0,5 à 1 m | modéré | modéré | fort |
| 1 à 2 m | fort | fort | très fort |
| plus de 2 m | très fort | très fort | très fort |

Seuils indicatifs du guide PPRi 2024 (p. 69 à 72) : vitesse faible sous 0,2 m/s, moyenne de 0,2 à 0,5, élevée au-dessus de 0,5 m/s ; montée rapide au-delà de 0,2 à 0,4 m par heure.

**Seuils physiques** (D hauteur en m, V vitesse en m/s), [rapport UNSW WRL 2014/07](https://knowledge.aidr.org.au/media/2334/wrl-flood-hazard-techinical-report-september-2014.pdf) :

| Cible | Limite |
|---|---|
| Enfant | D·V ≤ 0,4 et D ≤ 0,5 m |
| Adulte | D·V ≤ 0,6 et D ≤ 1,2 m ; danger extrême au-delà de 1,2 |
| Petite voiture | D ≤ 0,3 m et D·V ≤ 0,3 |
| Grande voiture | D ≤ 0,4 m et D·V ≤ 0,45 |
| Gros 4×4 | D ≤ 0,5 m et D·V ≤ 0,6 |
| Bâtiment, D·V entre 1 et 4 (ou D > 2 m, ou V > 2 m/s) | dégâts de structure possibles partout, ruine possible des plus fragiles |
| Bâtiment, D·V > 4 (ou D > 4 m, ou V > 4 m/s) | ruine possible de tous les types |

Autres repères du même rapport : affouillement des fondations possible au-delà de 2 m/s, et environ 1 m de différence de niveau entre dehors et dedans pour un mur de brique. *Contrôle du 29/12/2026 : le tableau de danger (personnes, véhicules, bâtiments) a été revérifié ligne par ligne dans le rapport UNSW ; ces deux repères-ci, en revanche, n'ont pas été retrouvés dans le texte extrait — **non vérifiés**.* Les essais portent surtout sur du bâti australien : à ne pas transposer tel quel aux maisons du Roussillon.

Indice britannique pour les personnes ([Defra FD2321](https://assets.publishing.service.gov.uk/media/602bbc3de90e07055f646148/Flood_risks_to_people_-_Phase_2_Guidance_Document_Technical_report.pdf)) : HR = D · (V + 0,5) + DF, avec DF = 0 à 1 selon les débris. Danger pour certains à partir de 0,75, pour la plupart à partir de 1,25, pour tous au-delà de 2,5 (seuils repris d'une [note qui cite FD2321/TR1](https://n-somerset.gov.uk/sites/default/files/2024-08/CD%20K10%20Supplementary%20Note%20on%20Flood%20Hazard%20Ratings.pdf)).

## 4. Validation

### 4.1 Performances publiées

CSI = bien prévu / (bien prévu + fausse alerte + manqué).

| Étude | Méthode | Résultat |
|---|---|---|
| Hocini et al. 2021 : Argens 2010, Alpes-Maritimes 2015, **Aude 2018** ; MNT IGN 5 m, repères de crues | HAND, 1D automatique et 2D | HAND nettement dernier. 2D (Floodos) : CSI médian proche de 80 %, 90 % des erreurs de hauteur entre −1,4 et +1,1 m. À La Redorte : 35 % pour HAND, 63 % en 1D, 69 % en 2D |
| [Rebolho et al. 2018](https://hess.copernicus.org/articles/22/5967/2018/), Loing 2016 | variante de HAND (MHYST) | meilleur CSI 0,65 à 0,69, après calage de K sur l'événement (K = 10 dans le lit, 5 en plaine) |
| [Johnson et al. 2019](https://nhess.copernicus.org/articles/19/2405/2019/), 28 cartes satellite aux États-Unis | HAND, n = 0,05 | « ne capture pas précisément les cellules inondées » ; à réserver au repérage sur les grandes rivières |
| [Zheng et al. 2018, GeoFlood](https://digitalcommons.usu.edu/cee_facpub/3611), Texas | HAND sur lidar | recoupe 60 à 90 % environ de la zone centennale FEMA (résumé) |
| [Zheng et al. 2022](https://www.bridgingbarriers.utexas.edu/sites/default/files/documents/Zheng%2C%20Maidment%2C%20Passalacqua_Application%20of%20a%20Large-Scale%20Terrain-Analysis-Based%20Flood%20Mapping%20System%20to%20Hurricane%20Harvey%202022.pdf), ouragan Harvey | HAND | taux de détection de 41,9 % sur 1 072 repères ; 26 % de recouvrement avec l'emprise satellite |
| [Aristizabal et al. 2024](https://hess.copernicus.org/articles/28/1287/2024/) | HAND de 3 à 20 m | pas de gain global à affiner la maille sous 20 m ; nette perte à 60 et 90 m |

### 4.2 Essai maison : pourquoi HAND échoue en plaine

MNT LiDAR HD à 20 m, axes BD TOPO gravés de 15 m (réglage favorable à HAND), comparaison à l'emprise officielle « scénario moyen ».

- **Plaine** : 13,5 % de l'emprise se draine vers la Têt ou l'Agly, 7,5 % en aval de Perpignan. Le reste part vers le Bourdigou, les étangs ou la mer.
- **Le toit se mesure.** En aval de Perpignan, la hauteur médiane du sol inondable au-dessus de l'eau de la Têt passe de 4,7 m (à moins de 500 m du fleuve) à 3,6 m, 2,1 m puis 0,7 m (entre 2 et 4 km). Sur l'Agly : 3,5 m, 2,8 m, 2,2 m, 1,3 m. Plus on s'éloigne du fleuve, plus on descend.
- Le rapport TRI le dit en clair : la Têt et l'Agly « ont construit de vastes lits en toit, adjacents » dans la Salanque, et sur le Réart aval il y a « absence de retour vers le lit mineur ».
- **Têt moyenne** : 94 % de l'emprise se draine bien vers la Têt. HAND + tarage donne un CSI de 0,37 à 0,55 sur les huit combinaisons essayées (1 800 à 3 600 m³/s, n = 0,05 et 0,066), surtout par sous-estimation. Le débit officiel de ce tronçon n'étant pas connu ici, aucune combinaison n'est présentée comme la bonne. Une première version surestimait la longueur des tronçons (bras doublés dans la BD TOPO) ; ces chiffres sont ceux de la version corrigée.

### 4.3 Essai maison : 2D à inertie locale dans la même plaine

20 × 20 km, maille 50 m, n = 0,04 dans le lit et 0,06 ailleurs, **aucun calage**. Têt : hydrogramme de 1940 lu sur la figure. Agly : triangle supposé avec la pointe centennale officielle de 2 300 m³/s. Mer à 1,5 m NGF. Seuil de 10 cm.

| Essai | CSI, tout le cadre | CSI, sol au-dessus de 1,5 m NGF | Détection | Fausses alertes |
|---|---|---|---|---|
| Débits de référence | 0,73 | 0,88 | 0,93 | 0,22 |
| **Débits divisés par deux** (test nul) | 0,63 | 0,74 | 0,78 | 0,23 |
| Rugosité plus forte (n = 0,05 et 0,10) | 0,75 | 0,89 | 0,96 | 0,23 |

Ce sont les trois seuls essais lancés, tous reportés. La rugosité change peu l'emprise (2 points). Durée du premier : 225 s pour 44 h simulées, en Python sur un cœur d'un serveur chargé.

**Ces scores sont à lire avec prudence :**
1. Ils comparent un modèle à un autre modèle, pas à une crue observée.
2. Diviser les débits par deux ne coûte que 10 à 14 points. Une crue qui remplit toute la plaine donne un bon CSI presque sans effort ; Hocini et al. font la même remarque. **L'emprise seule ne valide donc rien : il faut comparer les hauteurs aux repères de crues.**
3. La carte officielle réunit plusieurs scénarios, dont des ruptures d'ouvrages. La maille de 50 m rabote les digues : une partie de l'accord vient d'erreurs qui se compensent.
4. Le score « au-dessus de 1,5 m NGF » écarte le bas de plaine, noyé par le niveau marin imposé. Le chiffre à citer est 0,73, celui du premier essai, et non le meilleur des trois.

### 4.4 Cas de calage à utiliser : janvier 2020

C'est la crue la mieux documentée. L'export des repères donne 108 repères nivelés sur la Têt et 173 sur l'Agly, mais leur incertitude n'est pas renseignée (Hocini et al. comptent jusqu'à 50 cm d'erreur courante). Hub'Eau donne 1 282 m³/s sur la Têt à Perpignan (23/01/2020) et 937 m³/s sur l'Agly à Rivesaltes (22/01/2020), deux valeurs qualifiées « douteuses » par le producteur. Le [PPRi Têt aval](https://www.pyrenees-orientales.gouv.fr/contenu/telechargement/37154/296637/file/PPRi_TetAval_COSUI2_10jan2023_Diaporama.pdf) est calé sur ce même événement.

Compléments : Agly 1999 (18 repères nivelés), qui a aussi servi à caler le modèle officiel. La crue de 1940 n'a qu'un repère nivelé sur la Têt dans l'export.

**Critère proposé avant toute présentation à une commune** : erreur médiane sous 30 cm et 80 % des repères à moins de 80 cm en janvier 2020, puis contrôle sur Agly 1999 sans retoucher les paramètres. Ces seuils sont un choix de cette étude. *Corrigé au contrôle du 29/12/2026 : la note les comparait aux « 10 à 20 cm du guide », tolérance que le guide PPRi ne contient pas (voir section 3.2). Il n'y a donc rien à quoi les comparer : ils n'engagent que l'étude.*

## 5. Limites, et ce qu'il ne faut pas affirmer

**Ne jamais écrire :**
- « votre maison sera inondée de X cm » : 90 % des erreurs du meilleur modèle publié sur des crues éclair voisines tiennent entre −1,4 et +1,1 m ;
- « cette zone n'est pas inondable » : ruissellement, petits cours d'eau, embâcles et ruptures ne sont pas modélisés ;
- « conforme au PPRi » ou « prévision » : c'est un scénario, sans valeur réglementaire ;
- « validé » sur la seule foi d'un CSI d'emprise.

**Limites à afficher :**
- **Débit de 1940 discuté.** Le rapport TRI retient 3 600 m³/s pour la Têt, avec une période de retour donnée tantôt à 100 ans, tantôt à 300 ans. Pour le Tech, il signale un auteur qui propose 2 500 au lieu de 3 600 m³/s.
- **Débits de crue éclair** : incertitude d'environ ± 50 % même après enquête de terrain (Lumbroso et Gaume 2012).
- **Digues** : un MNT à 5 m rabote déjà les crêtes (Hocini et al. 2021). Les études officielles traitent digues et ruptures à part, avec des levés de terrain.
- **Ponts** : un embâcle peut ajouter plus de 2 m d'eau localement, comme à Villegailhenc en 2018. Imprévisible.
- **Pentes faibles** : 1,8 ‰ sur la Têt et 1,2 ‰ sur l'Agly en aval (mesure maison). HAND se dégraderait sous 1 ‰ (Godbout et al. 2019, vu en extrait seulement, non vérifié).
- **Vitesses** : bien moins fiables que les hauteurs, surtout en ville. Les afficher en classes, jamais en valeur au dixième.
- **Écart de moyens** : le modèle officiel de la Têt aval couvre 230 km² avec 2,2 millions de nœuds, des mailles de 1 à 25 m, 58 km de bathymétrie et 102 ouvrages levés. *Recontrôlé le 29/12/2026 dans le diaporama du PPRi : 230 km², 2,2 millions de nœuds, 102 ouvrages et le calage sur janvier 2020 sont confirmés ; les 58 km sont la bathymétrie des **affluents** (« cours d'eau autres que la Têt ») et la taille de maille n'a pas été retrouvée — **non vérifiée**.* L'outil ne fera pas mieux.

**Sensible.** Les documents de l'État localisent des ruptures d'ouvrages et donnent des débits de premier débordement. Ils sont publics, mais cette note ne les reprend pas et l'outil ne doit pas les mettre en scène. Pas de bouton « casser la digue ici ».

## 6. Cas d'usage

1. **Réunion publique ou DICRIM** : montrer en 3D, commune par commune, la carte officielle, puis un scénario indicatif qui explique le lit en toit et l'arrivée de l'eau par l'arrière.
2. **Exercice de crise (PCS)** : dérouler un hydrogramme heure par heure et voir quelles routes dépassent 30 cm, à titre d'entraînement.
3. **Comparer des scénarios** : débit moitié ou double, crue courte type Réart ou longue type Têt 1940, avec fourchette d'incertitude.
4. **Pédagogie du danger** : pourquoi 30 cm suffisent à emporter une petite voiture.

Exclus : achat immobilier, permis de construire, assurance, alerte en temps réel.

**Mise en œuvre conseillée** : (1) afficher les zones TRI ; (2) calculer hors ligne 5 à 8 débits par cours d'eau avec le modèle 2D, maille 20 à 25 m, et stocker hauteur maximale, classe de vitesse et heure d'arrivée ; (3) caler sur janvier 2020 ; (4) faire relire par un hydraulicien ou la DDTM avant toute présentation officielle.

## 7. Sources

**Lues dans le texte (tout ou passages utiles)**
- Hocini et al. 2021, HESS 25, 2979 : https://hess.copernicus.org/articles/25/2979/2021/
- Johnson et al. 2019, NHESS 19, 2405 : https://nhess.copernicus.org/articles/19/2405/2019/
- Rebolho et al. 2018, HESS 22, 5967 : https://hess.copernicus.org/articles/22/5967/2018/
- Aristizabal et al. 2024, HESS 28, 1287 : https://hess.copernicus.org/articles/28/1287/2024/
- Zheng et al. 2022, JAWRA (Harvey) : lien au tableau 4.1
- Cohen et al. 2019, NHESS 19, 2053 (FwDET v2.0) : https://nhess.copernicus.org/articles/19/2053/2019/
- Shaw et al. 2021, GMD 14, 3577 (LISFLOOD-FP 8.0) : https://gmd.copernicus.org/articles/14/3577/2021/
- Lumbroso et Gaume 2012, J. Hydrology : https://eprints.hrwallingford.com/id/eprint/876/
- Documentation TauDEM ; dépôt NOAA-OWP/inundation-mapping (paramètres et code)
- USGS WSP 2339 ; manuel HEC-RAS 2D ; NRCS NEH 630 chapitre 16 ; guide Sétra 2006
- Michailidi et al., version auteur, temps de concentration : https://www.itia.ntua.gr/en/getfile/1777/1/documents/tc_paper.pdf
- Arrêté du 5 juillet 2019 (AIDA, Ineris) ; guide PPRi débordement de cours d'eau 2024 (ministère)
- UNSW WRL 2014/07 ; Defra FD2321/TR2 ; note North Somerset
- Rapport TRI Perpignan-Saint-Cyprien, mars 2014 ; diaporama PPRi Têt aval, 10/01/2023 ; [avis MRAe 2025 sur l'Agly](https://www.mrae.developpement-durable.gouv.fr/IMG/pdf/2025ao125.pdf)

**Vues par leur résumé, un extrait ou une citation seulement**
- Zheng et al. 2018, JAWRA 54(4), 785 (courbes de tarage HAND) : https://doi.org/10.1111/1752-1688.12661
- Zheng et al. 2018, WRR 54 (GeoFlood) : https://doi.org/10.1029/2018WR023457
- Liu et al. 2018, JAWRA 54(4), 770 (HAND à 10 m sur les États-Unis, 1,5 jour de calcul) : https://doi.org/10.1111/1752-1688.12660
- Aristizabal et al. 2023, WRR 59 : HAND n'inonde un point que depuis son drain le plus proche ; scores chiffrés non vérifiés : https://doi.org/10.1029/2022WR032039
- Nobre et al. 2016, Hydrol. Process. 30, 320 : https://doi.org/10.1002/hyp.10581
- Bates et al. 2010, J. Hydrology 387, 33 (équation reprise via Shaw et al. 2021)
- Marchi et al. 2010 et Gaume et al. 2009 (formules reprises via Lumbroso et Gaume 2012)
- Grimaldi et al. 2012 (résumé) ; Godbout et al. 2019 (extrait de recherche)

**Non trouvé ou non testé** : table française officielle de Strickler par occupation du sol ; débit de projet de la Têt moyenne ; exécution du modèle 2D dans un navigateur ; courbes de dommages au bâti (guide AMC du CGDD, repéré mais non ouvert).
