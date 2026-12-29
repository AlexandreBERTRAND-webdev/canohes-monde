# Submersion marine et recul du trait de côte dans les Pyrénées-Orientales

Étude du 29/12/2026. Toutes les requêtes citées ont été lancées ce jour-là. « Non vérifié » veut dire que la source n'a pas pu être ouverte. « Calcul de l'étude » désigne une valeur obtenue ici à partir des données citées. La recherche web était épuisée pour cette session : les sources ont été ouvertes par adresse directe, liens internes et catalogues publics. Des études utiles ont donc pu échapper à ce travail.

## 1. Verdict

| Sujet | Verdict |
|---|---|
| Submersion, niveaux de l'État (décennal, centennal, 2100, extrême) | **Faisable et crédible.** Cartes officielles ouvertes, méthode publiée, et notre relief de 25 m les retrouve à 82-92 % (section 4.1) |
| Submersion dynamique (vagues, franchissement, brèches, vitesses) | **Partiel.** Formules publiées pour le jet de rive, mais aucune mesure de hauteur d'eau à terre trouvée dans le 66 |
| Recul passé du trait de côte | **Faisable et crédible.** Un profil tous les 50 m, de 1953 à 2022, en données ouvertes |
| Position future du trait de côte (2050, 2100) | **Non crédible comme prévision, acceptable comme fourchette pédagogique.** Un profil sableux sur quatre change de sens selon la période regardée |

Trois points à retenir avant d'écrire une ligne d'interface :

1. **Un marégraphe de port ne mesure pas l'eau sur la plage.** Pendant Gloria, Port-Vendres n'a pas dépassé 0,6 m NGF, alors que la houle atteignait 5,3 m à Leucate. Les 2,00 m NGF de l'État ajoutent l'effet des vagues à la côte et une marge climatique.
2. **Gloria n'est pas la référence « mer haute » du 66.** C'est mars 2018 ou novembre 2014. Gloria est la référence « houle et crue ensemble ».
3. **Dans le 66, seules Collioure, Torreilles et Port-Vendres figurent sur la liste nationale des communes à adapter au recul du trait de côte.** Le Barcarès, Sainte-Marie, Canet, Saint-Cyprien, Elne et Argelès n'y sont pas, alors qu'elles ont des plages en recul.

## 2. Données

| Nom | Producteur | URL d'accès | Format, résolution | Couverture du 66, date | Licence | Test du 29/12/2026 |
|---|---|---|---|---|---|---|
| Cartes de submersion du TRI Perpignan-Saint-Cyprien | État (DREAL, DDTM 66), diffusion Géorisques | WFS `https://www.georisques.gouv.fr/services`, couches `ms:ISO_HT_03_01FOR_FXX`, `03_02MOY`, `03_03MCC`, `03_04FAI` (hauteurs) et `ms:ALEA_SYNT_03_…` (emprises) | GML ou GeoJSON, vecteur, valable au 1/25 000 | du Barcarès à Argelès, plus un petit bout de Port-Vendres ; objets datés du 26/11/2019 | service « sans condition » ; « non spécifiée » sur data.gouv.fr (voir `methode-inondation.md`) : à clarifier | 200 ; 500 objets par page, il faut paginer. 5 092, 8 620, 9 694 et 11 194 objets déjà lus par le projet |
| Rapport du TRI | DREAL, DDTM 66 | https://www.rhone-mediterranee.eaufrance.fr/sites/sierm/files/content/2018-08/TRI_PERPIGNAN_RAPPORT.pdf | PDF, 73 p. | mars 2014 | non précisée | 200, 13,2 Mo |
| Marégraphe de Port-Vendres, officiel | Shom (REFMAR) | https://data.shom.fr/donnees/refmar/66 (téléchargement : https://data.shom.fr/donnees/refmar/download) | pas de temps non vérifié | en service | Etalab 2.0 (pied de page du portail REFMAR) | page 200, mais **services automatiques refusés : 403**. Téléchargement manuel avec envoi du lien par mail, non testé |
| Même marégraphe, relais mondial | COI-UNESCO et VLIZ | `https://www.ioc-sealevelmonitoring.org/service.php?query=data&code=ptve&timestart=2020-01-19&timestop=2020-01-25&format=json` | JSON, 1 min | Port-Vendres (`ptve`) et Port-la-Nouvelle (`ptln`), testé de 2011 à 2026 | **usage commercial interdit**, données non contrôlées ([conditions](https://www.ioc-sealevelmonitoring.org/disclaimer.php)) | 200, une dizaine d'épisodes lus |
| Références altimétriques maritimes | Shom | WFS `https://services.data.shom.fr/INSPIRE/wfs`, couche `RAM_BDD_WLD_WGS84G_WFS:ram_3857` | GeoJSON, points | Port-Vendres, Banyuls | Licence Ouverte 2.0 | 200, 251 Ko |
| Niveau moyen annuel de la mer | PSMSL | https://psmsl.org/data/obtaining/rlr.annual.data/1469.rlrdata | texte | Port-Vendres, continu de 2008 à 2024 | non vérifiée | 200 |
| Houle, bouées de Leucate (01101) et Banyuls (06601) | Cerema (CANDHIS) | https://candhis.cerema.fr/_public_/campagne.php?Y2FtcD0wMTEwMQ== (Leucate), `?Y2FtcD0wNjYwMQ==` (Banyuls) | 30 min | Leucate en direct ; **Banyuls sans données fiables depuis le 21/10/2026** | non vérifiée | pages 200 ; API `https://candhis.cerema.fr/API/v1/` : **clé à demander par mail** (401 à l'étude, 403 au contrôle) |
| Indicateur national de l'érosion côtière 2026, taux | Cerema | https://geolittoral.din.developpement-durable.gouv.fr/telechargement/couches_sig/N_evol-INEC-2026_8periodes_metropole_espg2154_S.zip | Shapefile, un profil tous les 50 m, 8 périodes | 1 242 profils, 11 communes, 1953 à 2022 | CC-BY ([fiche](https://www.data.gouv.fr/datasets/indicateur-national-de-lerosion-cotiere-inec-mise-a-jour-2026-taux-devolution-du-trait-de-cote-1)) | 200, 284 Mo, lu par morceaux sans l'enregistrer |
| Traits de côte INEC 2026 | Cerema | même dossier, `N_TdC_INEC_2026_2154_metropole.zip` | Shapefile | Occitanie : 1953-1963, 2000-2003, 2011, 2017, 2022 | idem | 200, 33 Mo |
| Recul en une tempête | Cerema | même dossier, `Recul-eve-Hexagone-EPSG2154.zip` | Shapefile | toute la côte du 66, 2024 | non précisée sur la fiche | 200, 6,7 Mo |
| Traits de côte 1895 à 2009 | DREAL Occitanie, CEREGE | https://catalogue.picto-occitanie.fr/api/data/9791b6a9-2060-4ca2-839e-519823c8f239?srs=EPSG:4326 | GeoJSON | 1895, 1935, 1962, 1977, 2000, 2009 | non précisée | 200, 5,4 Mo |
| Trait de côte satellite 2025 | DREAL Occitanie, Cerema | https://catalogue.picto-occitanie.fr/api/data/8f4f8fa4-dd5b-42f1-a594-8b3b65500601?srs=EPSG:4326 | GeoJSON, précision d'environ 1 m | images des 15 et 16/08/2025 ; 2026 en WFS (`r_tdc_imagesat_2026_l_r76`) | non précisée | 200, 4,1 Mo |
| Atlas des zones inondables par submersion (AZISM) | DREAL Occitanie | WFS `https://datacarto.picto-occitanie.fr/wfs`, `r_azism_plaine_litto_et_alluv_s_r76` | vecteur | 57 objets sur la zone, 2008 | non précisée | 200 |
| Litto3D Languedoc-Roussillon 2009 | Shom, IGN | WMS `https://services.data.shom.fr/INSPIRE/wms/r`, couche `LITTO3D_LR_2009_PYR_3857_WMSR` ; [page produit](https://diffusion.shom.fr/donnees/altimetrie-littorale/litto3d-lang-rouss2009.html) | terre et mer d'un seul tenant, maille de 1 m selon le rapport du TRI | littoral ; levés maritimes de 2011 et 2014-2015 à part | Licence Ouverte 2.0 | image 200 ; dalles par « panier », non testées |
| Communes à adapter au recul (décret 2026-95) | Ministère de la Transition écologique | https://static.data.gouv.fr/resources/liste-des-communes-volontaires-pour-sadapter-au-recul-du-trait-de-cote/20260218-105039/trait-de-cote-commune-2026-95.csv | CSV | 3 communes du 66 | Licence Ouverte 2.0 | 200, 371 communes |
| Plans de prévention et catastrophes naturelles | Géorisques (GASPAR) | `https://www.georisques.gouv.fr/api/v1/gaspar/pprn?codeInsee=66017` ; `…/gaspar/catnat?code_insee=66017&page_size=100` | JSON | par commune, depuis 1982 | non vérifiée | 200. Attention : le paramètre change de nom d'une adresse à l'autre |
| Hausse future de la mer | GIEC, 6e rapport | https://zenodo.org/api/records/6382554/files/ar6-regional-confidence.zip/content, point 1469 | NetCDF | Port-Vendres, 2020 à 2150 | CC BY 4.0 (corrigé au contrôle, [fiche Zenodo](https://zenodo.org/api/records/6382554)) | 206, trois fichiers lus en mémoire |
| Suivi des plages, rapports | ObsCat (BRGM, Aurca, UPVD) | https://obscat.fr/travaux | PDF, profils et levés | Le Racou à Leucate, depuis 2013 | non précisée | 200, 6 rapports lus |

**Corrigé au contrôle : le site de la préfecture 66 répond (200).** Ses pages portent les projets de plans de prévention du [Barcarès](https://www.pyrenees-orientales.gouv.fr/Actions-de-l-Etat/Environnement-eau-risques-naturels-et-technologiques/Risques-naturels-et-technologiques/Plan-de-Prevention-des-Risques-Naturels-Previsibles-PPRNP/PPR-communaux-en-cours-d-elaboration-ou-en-revision/Barcares-PPRi), de Torreilles, de Sainte-Marie et de Canet, avec règlement et cartes d'aléa marin en PDF ; leurs rapports ont été lus pour ce contrôle (section 3.8).

**Accès en échec.** littoral-occitanie.fr (historique régional des tempêtes, connexion coupée), Légifrance (403), Infoterre (fermé par le BRGM depuis le 21/10/2026 pour raison de sécurité). Le rapport BRGM de 2012 sur les submersions en Languedoc-Roussillon n'a donc pas pu être lu.

## 3. Méthode, valeurs et sources

### 3.1 Trois zéros à ne pas mélanger

À Port-Vendres, le zéro hydrographique est à **-0,392 m** dans le système IGN69 (Shom, RAM). Donc : niveau NGF = niveau lu - 0,392.

| Repère | Cote Shom | Cote NGF |
|---|---|---|
| Plus haute mer astronomique | 0,72 m | 0,33 m |
| Niveau moyen | 0,52 m | 0,13 m |
| Plus basse mer astronomique | 0,31 m | -0,08 m |

La marée seule ne dépasse pas 0,41 m d'amplitude. Le relais COI n'indique pas son zéro. Contrôle fait avec trois tempêtes publiées en NGF par le BRGM (rapport RP-71141-FR, p. 91) : 0,81, 0,69 et 0,55 m, contre 0,85, 0,70 et 0,58 m avec notre conversion. L'écart reste sous 4 cm.

**Corrigé au contrôle : cet accord ne vaut que pour les maximums sur 1 minute.** Le tableau 3.3 utilise des moyennes sur 10 minutes, plus basses, jusqu'à 23 cm en mars 2013. En m NGF, 1 minute / 10 minutes / 1 heure : mars 2013, 0,89 / 0,66 / 0,64 ; novembre 2014, 0,94 / 0,85 / 0,83 ; mars 2018, 0,89 / 0,81 / 0,79 ; octobre 2019, 0,85 / 0,67 / 0,62 (le BRGM publie 0,81) ; Gloria, 0,58 / 0,45 / 0,44 (BRGM : 0,55) ; décembre 2025, 0,62 / 0,60 / 0,59. Toujours écrire la durée de moyenne à côté du niveau (calcul du contrôle, même relais COI).

### 3.2 Les quatre niveaux de l'État

Source : rapport du TRI, p. 50 à 64. Habitants permanents et emplois : p. 7. Surfaces : calcul de l'étude, terre seule, sans les étangs.

| Scénario | Niveau statique | Front de mer, avec jet de rive | Fréquence retenue | Terres touchées | Habitants | Emplois |
|---|---|---|---|---|---|---|
| Fréquent | 1,30 m NGF | 2,60 à 3 m, par endroits 3,50 m | 10 ans | 18,5 km² | 1 078 | 112 |
| Moyen | 2,00 m NGF | 3 à 4 m | 100 ans | 38,2 km² | 6 643 | 1 745 |
| Moyen, climat 2100 | 2,40 m NGF | 3 à 4 m | 100 ans | 51,6 km² | 13 831 | 2 579 |
| Extrême | 2,80 m NGF | 3 à 4 m | au moins 1 000 ans | 62,6 km² | 19 922 | 3 991 |

- **Front de mer.** Les 3 à 4 m sont une fourchette unique donnée par le rapport pour ces trois scénarios (p. 59), sans calcul séparé.
- **Fréquent.** Houle décennale de 6,09 m (période 10,2 s), niveau de port de 0,88 m tiré de la tempête du 4 décembre 2003, plus la surélévation due aux vagues.
- **Moyen et 2100.** Le rapport annonce +0,6 m en 2100 mais passe de 2,00 à 2,40. La [circulaire du 27 juillet 2011](https://aida.ineris.fr/reglementation/circulaire-270711-relative-a-prise-compte-risque-submersion-marine-plans-prevention) l'explique : 20 cm de climat sont déjà dans le niveau de référence, 60 cm dans celui de 2100. Le niveau « météo » seul est donc de 1,80 m NGF. **Confirmé au contrôle** : l'État l'écrit en toutes lettres, « 1,80 m + 0,20 m » et « 1,80 m + 0,60 m » ([projet de plan de Canet, rapport, p. 23](https://www.pyrenees-orientales.gouv.fr/contenu/telechargement/36981/262006/file/01-Rapport_Presentation_PPR_MAA_Canet_en_Roussillon.pdf)). Il précise que ces niveaux comprennent la surélévation locale due aux vagues, mais pas le jet de rive.
- **Fréquent, contradiction de la source (ajout du contrôle).** Le rapport donne 0,88 m pour les ports p. 62, puis « 1,30 m (niveau aux ports des PO en 2003) » p. 63. Le projet de plan de Canet donne, lui, 1,11 m à Port-Vendres pour la même tempête (p. 46). Le niveau réel de décembre 2003 est donc incertain.
- **Extrême.** Calculé à Sète, pas à Port-Vendres : marée 0,47 + surcote 1,06 + vagues 1,21 = 2,74, arrondi à 2,80 m.

Répartition des surfaces, en km² (fréquent / moyen / 2100 / extrême, calcul de l'étude) : Canet 5,9 / 8,4 / 10,2 / 11,3 ; Le Barcarès 3,4 / 7,5 / 9,2 / 9,9 ; Saint-Laurent-de-la-Salanque 2,4 / 5,0 / 6,1 / 7,2 ; Saint-Hippolyte 2,9 / 4,8 / 6,0 / 7,2 ; Saint-Cyprien 0,9 / 3,9 / 6,5 / 8,2 ; Torreilles 1,1 / 3,9 / 6,0 / 7,7 ; Saint-Nazaire 1,2 / 1,9 / 2,2 / 2,6 ; Sainte-Marie 0,2 / 1,3 / 2,5 / 3,6 ; Argelès 0,4 / 1,0 / 2,1 / 3,7. Saint-Laurent, Saint-Hippolyte et Saint-Nazaire sont touchées par les étangs.

### 3.3 Projection du niveau sur le relief

C'est la méthode de l'État (p. 55) : hauteur d'eau = niveau marin - altitude du sol. Elle se justifie parce que la tempête dure et que la marée est faible. Le rapport la dit « a priori majorante dans les secteurs les plus éloignés du rivage » (p. 58). Le scénario fréquent sépare la plage et l'arrière-plage, avec un niveau pour chacune.

Dans le moteur 2D du projet, la mer peut être imposée comme niveau variable. Courbe proposée, d'après Port-Vendres (calcul de l'étude, valeurs sur 10 minutes) :

| Tempête | Pic | Montée depuis mi-pic | Durée au-dessus de mi-pic |
|---|---|---|---|
| 6 mars 2013 | 0,69 m NGF | 9 h | 22 h |
| 29 novembre 2014 | 0,85 m NGF | 6 h | 49 h |
| 1er mars 2018 | 0,82 m NGF | 4 h | 31 h |
| 23 octobre 2019 | 0,67 m NGF | 3 h | 8 h |
| Gloria, 22 janvier 2020 | 0,46 m NGF | 4 h | 11 h |
| 26 décembre 2025 | 0,61 m NGF | 4 h | 10 h |

**Corrigé au contrôle : ces durées ne sont pas reproductibles.** La note ne définit pas « mi-pic ». Avec la moitié de la cote NGF, nous trouvons 10, 39, 8 et 7 h de montée pour 2013, 2014, 2018 et Gloria sur 10 minutes, et 17, 39, 13 et 26 h sur des moyennes horaires. Mieux vaut une vitesse de montée : 3,3 à 5,9 cm/h, tenue 6 heures avant le pic, dans ces quatre tempêtes à Port-Vendres (calcul du contrôle). L'État retient des vitesses maximales de 3 à 5,5 cm/h, et 8,75 cm/h à Port-la-Nouvelle en mars 2018 ([projet de plan du Barcarès, rapport, p. 112](https://www.pyrenees-orientales.gouv.fr/contenu/telechargement/50765/385025/file/1_Rapport_Presentation_PPR_PPA_LeBarcares.pdf)).

Les « 6 h de montée depuis mi-pic » conseillées d'abord conviennent à un pic de 0,6 à 0,9 m. Appliquées à 2,00 m, elles feraient monter la mer de 14 à 17 cm/h, plus vite que dans toutes ces tempêtes. Pour 2,00 m, prendre 5 à 9 cm/h, soit 19 à 34 heures depuis une mer à 0,3 m. Durée au-dessus de mi-pic : 24 h, choix de l'étude.

### 3.4 Vagues : surélévation et jet de rive

Formule de Stockdon et al. (2006), utilisée par le TRI (p. 63) et par le BRGM. Texte de l'article non lu ; formule relevée dans le [code py-wave-runup](https://raw.githubusercontent.com/chrisleaman/py-wave-runup/master/py_wave_runup/models.py), référence contrôlée sur [Crossref](https://api.crossref.org/works/10.1016/j.coastaleng.2005.12.005).

- Longueur d'onde au large : L₀ = g·T² / 2π. Indice de déferlement : ξ = β / √(H₀/L₀), β étant la pente de la plage.
- Surélévation moyenne : η = 0,35·β·√(H₀L₀)
- Jet de rive (dépassé par 2 % des vagues) : R₂ = 1,1·[η + ½·√(H₀L₀·(0,563·β² + 0,004))]
- Plage très plate (ξ < 0,3) : R₂ = 0,043·√(H₀L₀)

Contrôle : avec 6,09 m, 10,2 s, un niveau de port de 0,88 m et une pente de 4 à 8 %, on obtient 2,2 à 3,4 m NGF. L'État écrit 2,60 à 3 m, par endroits 3,50 m. Pour l'extrême de Sète, sa valeur de 1,21 m correspond à une pente de 6,3 %.

Le jet de rive sert à dire **si** la crête de plage ou de dune est franchie. Il ne doit pas être projeté sur tout l'arrière-pays comme un niveau permanent. Volume franchi : aucune formule n'a été validée ici.

### 3.5 Hausse de la mer

GIEC, 6e rapport, point de Port-Vendres, par rapport à 1995-2014, en mètres. Médiane et fourchette probable (17 à 83 %) :

| Scénario | 2050 | 2100 | 2150 |
|---|---|---|---|
| Émissions faibles (SSP1-2.6) | 0,20 [0,12 à 0,29] | 0,43 [0,26 à 0,65] | 0,63 [0,34 à 1,01] |
| Intermédiaires (SSP2-4.5) | 0,21 [0,13 à 0,31] | 0,55 [0,38 à 0,79] | 0,88 [0,54 à 1,34] |
| Très fortes (SSP5-8.5) | 0,24 [0,16 à 0,33] | 0,74 [0,54 à 1,03] | 1,24 [0,81 à 1,85] |

Ajoutées à 1,80 m NGF (calcul de l'étude), ces médianes donnent environ 2,0 m en 2050 et 2,2 à 2,5 m en 2100. Le haut de la fourchette très fortes émissions donne 2,8 m. Les 2,40 m de l'État restent donc plausibles, sans être un maximum. L'instabilité des calottes, jugée peu probable mais pas exclue par le GIEC, n'est pas dans ce tableau.

### 3.6 Niveaux à proposer dans l'outil

| Bouton | Niveau à l'arrière | Front de mer | Statut |
|---|---|---|---|
| Coup de mer courant | 0,6 m NGF | 2,1 à 2,4 m | calé sur le 26/12/2025 : houle de 4,1 m, tempête « annuelle » pour l'ObsCat. Période de 9 s supposée |
| Type mars 2018 | 0,85 m au sud, 1,25 m au nord | 2,2 à 4,5 m (BRGM) | événement observé, houle d'environ 10 ans |
| Décennal officiel | 1,30 m | 2,6 à 3,0 m, max. 3,5 m | État |
| **Centennal officiel** | **2,00 m** | 3 à 4 m | État, bouton par défaut |
| Centennal, climat 2100 | 2,40 m | 3 à 4 m | État, même fourchette pour les trois |
| Extrême officiel | 2,80 m | 3 à 4 m | État, calculé à Sète |
| Curseur libre | 0 à 3 m | selon 3.4 | « exploration », jamais présenté comme un scénario |

Mer et crue ensemble, hypothèses de l'État (rapport TRI) : 1,50 m NGF pour toutes les crues de la Têt et pour les crues fréquente et moyenne du Tech, 2,00 m pour la crue rare du Tech et pour l'Agly. Étang de Canet : 1,50 m, et 2,00 m observés en 1992. Le défaut actuel de `scenario_eau.js` (0,3 m) convient à une mer calme ; pour une crue de tempête, mettre 1,50 m.

### 3.7 Trait de côte

Méthode nationale des cartes locales ([BRGM et Cerema, 2022](https://geolittoral.din.developpement-durable.gouv.fr/telechargement/recommandation_carte_locale/Recommandations-carte-locale-trait-de-cote_BRGM&Cerema_Aout-2022.pdf), p. 43 à 46) :

**bande exposée = taux annuel × nombre d'années + recul d'une tempête + effet de la hausse de la mer**

- Taux : INEC 2026, lissé par secteur, sur une période comparable à celle projetée.
- Recul d'une tempête (Cerema) : **15 m** pour les plages du Racou au cap Leucate, 10 m pour les plages de la Côte Vermeille, 5 m pour les falaises.
- Hausse de la mer, au minimum : +20 cm à 30 ans, +60 cm à 100 ans (médian), +100 cm (sécuritaire).
- Effet sur le sable, règle de Bruun simplifiée : recul = hausse / pente générale du profil. Le guide demande de l'employer avec prudence et avec ses incertitudes. La pente locale n'a pas été établie ici.

Taux par commune, en m/an, plages et embouchures (calcul de l'étude sur l'INEC 2026 ; négatif = recul). Précision du contrôle : ce sont les taux par régression pondérée (WLS) du Cerema, et « en recul » veut dire plus de 0,1 m/an.

| Commune | 1953-2022, médiane | du plus fort recul à l'avancée (10 % et 90 %) | 2000-2022 | 2011-2022 | profils en recul, 1953-2022 |
|---|---|---|---|---|---|
| Le Barcarès | -0,20 | -0,85 à +0,83 | +0,14 | +0,85 | 56 % |
| Torreilles | -0,40 | -0,81 à +0,19 | -0,62 | -0,80 | 82 % |
| Sainte-Marie | -0,97 | -1,34 à -0,37 | -0,38 | -0,28 | 100 % |
| Canet | +0,09 | -0,64 à +0,69 | +0,15 | +0,43 | 36 % |
| Saint-Cyprien | -0,29 | -0,81 à +0,94 | -0,06 | -0,59 | 65 % |
| Elne | -0,62 | -0,77 à -0,20 | -0,10 | +0,55 | 100 % |
| Argelès | -0,01 | -0,64 à +0,31 | -0,20 | +0,08 | 36 % |

**Corrigé au contrôle : les colonnes récentes dépendent de la méthode.** Avec l'autre taux publié dans le même fichier (EPR, écart entre le premier et le dernier trait), 2011-2022 passe de +0,85 à +0,24 au Barcarès, de +0,55 à +0,04 à Elne, de +0,08 à -0,05 à Argelès ; 2000-2022 passe de -0,06 à +0,20 à Saint-Cyprien. Certains profils « 2011-2022 » ne commencent qu'en octobre 2017. Ne pas afficher ces deux colonnes sans cette réserve ; la colonne 1953-2022 est la seule à utiliser pour une bande future.

Sur 645 profils sableux, 55 % reculent, 29 % avancent, le reste ne bouge pas nettement. Sur les 504 profils où les deux tendances sont nettes, 26 % changent de sens entre 1953-2022 et 2011-2022. Les rechargements en sable et les ports faussent la lecture des taux récents. La côte rocheuse (Collioure à Cerbère) ne montre pas d'évolution perceptible, sauf exception.

Ordre de grandeur, à titre d'exemple : à Sainte-Marie, 0,97 × 30 + 15 = environ 45 m en trente ans, hors hausse de la mer et sans nouveau rechargement. À Canet, la même recette ne donne que les 15 m d'une tempête. Ces chiffres ne valent pas une carte locale.

### 3.8 Cadre réglementaire

- **Loi Climat.** Les communes listées par décret doivent faire une carte locale à 30 et 100 ans, subventionnée jusqu'à 80 % ([Géolittoral](https://www.geolittoral.developpement-durable.gouv.fr/recommandations-pour-l-elaboration-des-cartes-a1533.html)). Dans le 66 : Collioure depuis mai 2022, Torreilles depuis juin 2024, Port-Vendres depuis le 14 février 2026. La raison de l'absence des autres n'est pas vérifiée. Le jeu de données parle de communes « volontaires ».
- **Plans de prévention.** Aucun plan de type « littoral » (PPRN-L) dans les 11 communes côtières, d'après GASPAR. Leucate, voisine, en a un. Des plans inondation ou multirisques existent partout, et quatre dossiers récents sont ouverts : Canet, Sainte-Marie et Torreilles (références 2023), Le Barcarès (2025). **Corrigé au contrôle : leur contenu sur la mer a été lu, et la submersion y est réglementée.** Les quatre rapports retiennent 2,00 m NGF (aléa actuel) et 2,40 m NGF (aléa 2100) : le premier fixe la zone urbanisée, le second rend inconstructibles les secteurs peu urbanisés. Au Barcarès, l'État modélise l'étang de Salses-Leucate en 2D (TELEMAC) et projette le niveau ailleurs. L'enquête publique était annoncée du 19 octobre au 18 novembre 2026. Des dispositions s'appliquent déjà par anticipation à Canet (19/01/2023), Sainte-Marie (09/10/2025) et Torreilles (27/04/2026). Sources : pages de la préfecture et rapports [Canet](https://www.pyrenees-orientales.gouv.fr/contenu/telechargement/36981/262006/file/01-Rapport_Presentation_PPR_MAA_Canet_en_Roussillon.pdf), [Sainte-Marie](https://www.pyrenees-orientales.gouv.fr/contenu/telechargement/45946/355073/file/01-Rapport_Presentation_PPR_MAA_SteMarie_9oct2025.pdf), [Le Barcarès](https://www.pyrenees-orientales.gouv.fr/contenu/telechargement/50765/385025/file/1_Rapport_Presentation_PPR_PPA_LeBarcares.pdf), [Torreilles](https://www.pyrenees-orientales.gouv.fr/contenu/telechargement/50967/386102/file/1_Rapport_Presentation_PPR_PPA_Torreilles.pdf). Les règlements et l'issue de l'enquête n'ont pas été lus : non vérifié.
- Géorisques signale le risque de submersion dans les 11 communes et le recul du trait de côte dans sept d'entre elles, du Barcarès à Argelès.

## 4. Cas de validation

### 4.1 Test fait : notre relief contre les cartes de l'État

Niveau statique projeté sur la grille de 25 m du projet, en ne gardant que l'eau reliée à la mer et en respectant les crêtes. Calcul de l'étude, sur terre, dans les communes cartographiées.

| Scénario | État | Calcul | Part de la carte retrouvée | Part en trop | Accord (CSI) |
|---|---|---|---|---|---|
| 1,30 m | 18,5 km² | 21,3 km² | 73 % | 37 % | 0,51 |
| 2,00 m | 38,2 km² | 40,8 km² | 82 % | 23 % | 0,65 |
| 2,40 m | 51,6 km² | 56,1 km² | 89 % | 18 % | 0,75 |
| 2,80 m | 62,6 km² | 68,0 km² | 92 % | 15 % | 0,79 |

L'accord est bon aux niveaux élevés, médiocre au niveau décennal : l'État y corrige la carte « à dire d'expert » et traite la plage à part. **Pour les quatre scénarios officiels, afficher la carte de l'État, pas la nôtre.** Ce test compare deux méthodes proches, il ne prouve pas que l'une ou l'autre dit vrai. L'origine des surfaces en trop n'a pas été cherchée.

### 4.2 Tempêtes

| Événement | Mer (NGF) | Houle à Leucate | Ce que l'on sait | Usage |
|---|---|---|---|---|
| 16-19 décembre 1997 | 1,7 m à Port-Vendres, 2 m à Leucate-Plage (ajout du contrôle, [plan de Canet](https://www.pyrenees-orientales.gouv.fr/contenu/telechargement/36981/262006/file/01-Rapport_Presentation_PPR_MAA_Canet_en_Roussillon.pdf) p. 44 ; méthode de mesure non précisée) | pas de bouée en service | occurrence de 30 à 50 ans selon le TRI ; 10 communes sur 11 reconnues « vagues » (toutes sauf Elne) | historique, chiffres à manier avec prudence |
| 3-4 décembre 2003 | 0,88 m (ports, TRI p. 62) ou 1,11 m à Port-Vendres (plan de Canet p. 46) ; 1,30 m retenu | non trouvée ; à Banyuls 8,33 m, max. 13,78 m (ajout du contrôle, plan de Canet p. 46) | décennale pour l'État, base du scénario fréquent | cas officiel |
| 5-7 mars 2013 | 0,69 m à Port-Vendres (0,74 dans le plan de Canet) | 6,14 m, max. 11,49 m (ajout du contrôle, plan de Canet p. 46) | 6 communes reconnues « vagues » | niveau seul |
| 28 novembre - 1er décembre 2014 | 0,85 m à Port-Vendres (0,90 dans le plan de Canet), 39 h au-dessus de 0,7 m | 4,21 m, max. 7,61 m (ajout du contrôle, plan de Canet p. 48) | 7 communes reconnues ; crues en même temps | durée longue |
| **28 février - 2 mars 2018** | 0,82 m à Port-Vendres ; **1,25 m à Port-la-Nouvelle** (BRGM ; 1,16 m par le relais COI) | 5,15 m, max. plus de 10 m (BRGM) ; 6,18 m et 10,51 m dans le plan de Canet p. 48 : écart non expliqué | houle de 10 ans, houle et niveau ensemble 20 à 30 ans ; jet de rive de 2,2 à 4,5 m ; levé aérien le 6 mars | **meilleur cas** |
| Gloria, 20-24 janvier 2020 | 0,55 m à Port-Vendres (BRGM) | 5,3 m, max. 7,9 m ; vague de 11,3 m à Banyuls (ObsCat) | Têt 778, Agly 731, Tech 571 m³/s ; dégâts à la mer jugés limités ; levé le 25 janvier | mer et crue ensemble |
| 26 décembre 2025 | 0,61 m à Port-Vendres | 4,1 m | tempête annuelle, environ 40 h, plages submergées | cas courant |

Ajout du contrôle : les rapports BRGM ne s'accordent pas sur mars 2018. L'année 7 (p. 77) écrit 0,9 m, l'année 5 donne 1,25 m : le premier chiffre correspond au maximum de Port-Vendres, le second à Port-la-Nouvelle. L'État retient 0,82 m et 1,14 à 1,15 m.

« 2018 » désigne ici la tempête du 1er mars. Le 15 octobre 2018, Port-Vendres n'a atteint que 0,55 m NGF.

Reconnaissances « chocs mécaniques des vagues » par commune (GASPAR, mois de début) : décembre 1997, toutes sauf Elne ; décembre 2003, 7 communes ; décembre 2008, 8 ; janvier 2009, les 11 ; mars 2013, 6 ; novembre 2014, 7 ; mars 2018, Le Barcarès seul ; janvier 2020, Argelès, Banyuls, Le Barcarès, Canet et Sainte-Marie. Bon test oui/non, pas une emprise d'eau.

**Ce qui manque.** Aucune cote d'eau de mer nivelée à terre dans le 66, à une adresse précise. Précision du contrôle : l'État dit que ses 2,00 m sont corroborés par des hauteurs relevées à terre après 1982 et 1997 (projet de plan du Barcarès, p. 36), sans les publier. Il décrit aussi les effets de mars 2018 : eau jusqu'au mur de haut de plage au sud du port de Canet, eau de mer dans les rues proches du port de Sainte-Marie (plan de Canet, p. 48). Bon contrôle qualitatif. Dans la base des repères de crues, des points de Cerbère et Banyuls portent la mention « La Mer Méditerranée » avec des cotes allant jusqu'à 31,6 m : ce sont manifestement des crues de torrents. Ne pas les utiliser pour la submersion. Les emprises de 1997, 1999 et 2003, numérisées par l'État en 2004 (TRI, p. 60), n'ont pas été trouvées en ligne : à demander à la DREAL, comme les levés de 2018 et 2020 à l'ObsCat.

### 4.3 Trait de côte

Test possible sans rien demander : prendre les taux de 1953 à 2011, projeter jusqu'en 2025, comparer au trait satellite de 2025. L'erreur obtenue donnera la largeur honnête de la bande affichée. Non fait ici.

## 5. Limites et ce qu'il ne faut pas affirmer

- **« Votre maison sera sous l'eau. »** L'État donne sa carte au 1/25 000, avec une erreur de relief de 15 à 30 cm, et précise que la classe 0 à 50 cm peut ne pas être inondée (p. 58-59). Pas de lecture à la parcelle.
- **« Le haut de plage est à l'abri. »** Faux : il paraît sec sur les cartes car il dépasse 2 m, mais il subit les vagues (p. 59). L'outil doit y dessiner une bande « action des vagues ».
- **« Les dunes ou les murs protègent. »** L'État suppose leur défaillance dès le scénario moyen (p. 56). Ne pas afficher de points faibles nommés.
- **« Crue centennale plus mer centennale égale événement centennal. »** La probabilité du cumul n'est pas connue ici.
- **« Port-Vendres représente toute la côte. »** Le port est abrité. En mars 2018, Port-la-Nouvelle a dépassé Port-Vendres d'environ 30 à 40 cm.
- **« En 2050 la mer sera ici. »** Dire « bande où le rivage pourrait se trouver si la tendance passée continue ». Le Cerema écrit que ses taux ne sont pas une prévision et que ses scénarios nationaux 2050 et 2100 ne remplacent pas les cartes locales.
- Le moteur 2D du projet n'a pas encore été lancé sur une submersion : seul le test 4.1, statique, a été fait. À 25 m, il ne voit ni les murets, ni les passages de plage, ni les réseaux d'eau pluviale. Il ne calcule ni les vagues, ni l'ouverture d'un grau, ni l'érosion pendant la tempête.
- La couche officielle contient une classe « plus de 2 m » pour le scénario moyen, alors que le rapport annonce trois classes jusqu'à 2 m. Écart à signaler dans l'aide.
- Le relais COI est interdit d'usage commercial. Il a servi à l'étude ; un produit vendu devra passer par le Shom.
- Les périodes de retour viennent de séries courtes. Elles n'ont pas été recalculées.
- Ce n'est pas un outil d'alerte : Météo-France (Vigilance vagues-submersion) et la préfecture restent les seules références en temps réel.

## 6. Cas d'usage

1. **Réunion publique dans une commune littorale** : faire monter la mer aux quatre niveaux de l'État, avec habitants et surfaces, et l'écart entre 2,00 et 2,40 m.
2. **Exercice de plan communal de sauvegarde** : rejouer mars 2018 ou Gloria heure par heure, mer et rivière ensemble, pour tester accès coupés et heures de décision.
3. **Préparation d'une carte locale du trait de côte** (Collioure, Torreilles, Port-Vendres, ou commune qui voudrait entrer dans la liste) : montrer les traits de 1895 à 2025, les taux et leur dispersion avant de commander l'étude.
4. **Pédagogie du climat** : comparer 2050 et 2100 selon les émissions, au point de Port-Vendres, avec les fourchettes du GIEC.

**Ordre de travail conseillé** : (1) cartes de l'État et niveaux du tableau 3.6 ; (2) bande « action des vagues » ; (3) montée de la mer dans le temps avec le moteur 2D ; (4) historique du trait de côte ; (5) fourchette future, seulement après le test 4.3.

## 7. Sources

Ouvertes et lues le 29/12/2026 :

- [Rapport du TRI de Perpignan-Saint-Cyprien, mars 2014](https://www.rhone-mediterranee.eaufrance.fr/sites/sierm/files/content/2018-08/TRI_PERPIGNAN_RAPPORT.pdf), p. 7, 24-25, 32, 36, 42, 47-65
- [Circulaire du 27 juillet 2011 sur la submersion marine dans les PPRL](https://aida.ineris.fr/reglementation/circulaire-270711-relative-a-prise-compte-risque-submersion-marine-plans-prevention)
- BRGM et ObsCat : [année 5, RP-68515-FR](https://obscat.fr/sites/default/files/travaux/Rapport-BRGM_ObsCat_Annee5_2017-2018_0.pdf) (mars 2018, p. 51-68) ; [année 7, RP-71141-FR](https://obscat.fr/sites/default/files/travaux/Rapport%20_BRGM_AN_7-publi%C3%A9.pdf) (Gloria, p. 77-95) ; [année 10, RP-73934-FR](https://obscat.fr/sites/default/files/travaux/RP-73934-FR_Rapport_BRGM_AN10_publi%C3%A9.pdf)
- ObsCat : [Gloria](https://obscat.fr/actualites/gloria-le-suivi-de-la-temp%C3%AAte-par-lobscat) ; [tempête du 26 décembre 2025](https://obscat.fr/actualites/une-temp%C3%AAte-frapp%C3%A9-le-roussillon-le-26-d%C3%A9cembre-2025-retour-sur-les-ph%C3%A9nom%C3%A8nes-observ%C3%A9s) ; [synthèse 2013-2022](http://obscat.fr/sites/default/files/synthese_g%C3%A9n%C3%A9rale_2013_2022_VF.pdf)
- Shom : [références altimétriques maritimes](https://www.data.gouv.fr/datasets/references-altimetriques-maritimes) ; [portail REFMAR, téléchargement](https://refmar.shom.fr/donnees-refmar-sur-data.shom.fr/telechargement-des-donnees) ; [Litto3D 2009](https://www.data.gouv.fr/datasets/litto3d-languedoc-roussillon-2009)
- COI-UNESCO et VLIZ : [Sea level station monitoring facility](https://www.ioc-sealevelmonitoring.org), DOI 10.14284/482
- Cerema : [API CANDHIS](https://candhis.cerema.fr/doc/04_Candhis_API_v1_Utilisateur.pdf) ; [indicateur national de l'érosion côtière 2026](https://www.geolittoral.developpement-durable.gouv.fr/indicateur-national-de-l-erosion-cotiere-mise-a-a1434.html) ; [recul événementiel](https://www.geolittoral.developpement-durable.gouv.fr/recul-evenementiel-du-trait-de-cote-a1609.html) ; [biens exposés 2050 et 2100](https://www.geolittoral.developpement-durable.gouv.fr/evaluation-des-biens-exposes-au-recul-du-trait-de-a1608.html)
- BRGM et Cerema, [recommandations pour la carte locale d'exposition, août 2022](https://geolittoral.din.developpement-durable.gouv.fr/telechargement/recommandation_carte_locale/Recommandations-carte-locale-trait-de-cote_BRGM&Cerema_Aout-2022.pdf)
- Ministère, [liste des communes, décret 2026-95](https://www.data.gouv.fr/datasets/liste-des-communes-volontaires-pour-sadapter-au-recul-du-trait-de-cote)
- GIEC, [projections de niveau de la mer, 6e rapport](https://zenodo.org/records/6382554)
- Géorisques : [service cartographique](https://www.georisques.gouv.fr/services) et API GASPAR ; [repères de crues](https://www.reperesdecrues.developpement-durable.gouv.fr/)

Non ouvertes : article de Stockdon et al. 2006 (403), textes des décrets sur Légifrance (403), rapport BRGM 2012 sur les submersions (Infoterre fermé), analyses de houle CANDHIS par site (page sans contenu lisible), règlements des PPR (en ligne sur le site de la préfecture, non lus).

Non refaits au contrôle, donc non vérifiés une seconde fois : le test 4.1 et les surfaces par commune du § 3.2.
