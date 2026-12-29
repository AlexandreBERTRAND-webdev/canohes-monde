# Risques industriels et transport de matières dangereuses dans les Pyrénées-Orientales

Étude du 29/12/2026. Toutes les requêtes citées ont été lancées ce jour-là, depuis le serveur, en ligne de commande ou par lecture de page. « Non vérifié » veut dire que je n'ai pas réussi à ouvrir la source, ou qu'elle ne dit pas ce qu'il faudrait pour trancher. « Calcul de l'étude » désigne une valeur obtenue ici à partir des données citées. Le quota de recherche web de la session était déjà épuisé quand ce sujet a commencé (il est partagé entre tous les agents du lot) : les sources ont été atteintes par adresse directe, par catalogue (API data.gouv.fr, GetCapabilities OGC, API Géorisques) et par navigation interne. Des textes utiles ont donc pu m'échapper, en particulier côté Légifrance, qui refuse toute requête automatique (403 Cloudflare, testé deux fois).

## 1. Verdict

| Sujet | Verdict |
|---|---|
| Localiser les établissements classés du 66 (ICPE, Seveso, IED) | **Faisable et crédible.** 440 établissements, tous géolocalisés, par API publique sans compte (section 2) |
| Dire quelles communes sont concernées par un risque industriel ou par le TMD | **Faisable et crédible**, mais c'est une étiquette communale, pas une géographie : 92 communes sur 226 sont étiquetées TMD, 2 seulement « risque industriel » (section 4.2) |
| Tracer les canalisations de matières dangereuses | **Partiel.** Un couloir de gaz naturel de 102,8 km sur 20 communes est public ; les hydrocarbures et produits chimiques ne renvoient rien dans le 66 ; la largeur publiée (63 m médians) n'est pas documentée |
| Afficher le périmètre réglementaire du PPRT | **Non crédible en l'état.** La couche WFS « PPRT commune » est le contour de la commune, pas le zonage (vérifié : rapport de surface 1,000) |
| Calculer des zones d'effet (surpression, thermique, toxique) | **Partiel, et à conditions.** Les formules publiques existent (ALOHA, documentation NOAA ouverte, section 3) ; *corrigé au contrôle du 29/12/2026 :* les seuils réglementaires français **sont** ouverts et reportés en section 3.2 (arrêté du 29 septembre 2005, AIDA), seuls les seuils toxiques par substance manquent ; aucune donnée d'inventaire de substances par site n'est publique pour 288 établissements sur 440 |
| Quantifier le flux de matières dangereuses sur route et sur rail | **Non crédible.** Aucun comptage TMD public trouvé. On n'a que le pourcentage de poids lourds, et seulement sur l'A9 de façon fiable |

Quatre points à retenir avant d'écrire une ligne d'interface :

1. **Dans le 66 il y a deux établissements Seveso, pas une grappe industrielle.** Un seuil haut (TITANOBEL, dépôt d'explosifs, Opoul-Périllos) et un seuil bas (Camions du Midi, GPL, Rivesaltes). Un département de 497 000 habitants avec un seul PPRT. Le discours « risque industriel » doit être proportionné, sinon l'outil perd sa crédibilité dès la première réunion.
2. **Le vrai sujet du 66 n'est pas l'usine, c'est le passage.** 52,5 km d'A9 avec 23 à 28 % de poids lourds, soit environ 11 400 poids lourds par jour en moyenne pondérée, dont presque 12 000 sur la section frontalière. Une part inconnue de ce flux est du TMD.
3. **Géorisques publie des couloirs, pas des tracés, et des contours communaux, pas des zonages.** Tout ce qui ressemble à un périmètre d'effet est en accès restreint chez les DREAL (vérifié en section 2). Une maquette 3D qui dessinerait une zone d'effet précise autour d'un ouvrage inventerait l'information ou la reconstituerait : les deux sont à proscrire.
4. **Le filtre `statutSeveso` de l'API Géorisques v1 est cassé** : il renvoie 0 résultat pour toutes les valeurs testées, au niveau département comme région, alors que les établissements Seveso sont bien dans les données. Il faut filtrer côté client.

## 2. Données

| Nom | Producteur | URL d'accès | Format, résolution | Couverture du 66, date | Licence | Test du 29/12/2026 |
|---|---|---|---|---|---|---|
| Installations classées (ICPE), base nationale | MTE / BRGM, diffusion Géorisques | `https://www.georisques.gouv.fr/api/v1/installations_classees?departement=66&page=1&page_size=100` | JSON, point par établissement (longitude/latitude et X/Y Lambert-93) | 440 établissements, 106 communes ; `date_maj` du 22/01/1900 au 25/12/2026 | Licence Ouverte (`fr-lo`) sur la fiche data.gouv.fr « Base des installations classées (ICPE) » | **200**, 5 pages, 440 codes AIOT uniques, 0 doublon, 100 % géolocalisés |
| Même base, filtre Seveso | idem | `…&statutSeveso=1` (ou `2`, `3`, `SH`, `Seveso seuil haut`) | — | — | — | **200 mais 0 résultat** pour toutes les valeurs, avec `departement=66` comme avec `region=76`. **Filtre inutilisable** |
| Fiche d'un établissement, documents et inspections | idem | `https://www.georisques.gouv.fr/webappReport/ws/installations/document/<identifiantFichier>` (identifiants dans la réponse ci-dessus) | PDF | 156 établissements du 66 ont au moins un document, 435 au moins une inspection | non précisée | identifiants lus, PDF **non téléchargés** (non testé) |
| Risques par commune (GASPAR) | MTE, diffusion Géorisques | `https://www.georisques.gouv.fr/api/v1/gaspar/risques?code_insee=<10 codes séparés par des virgules>&page_size=20` | JSON, étiquettes par commune | 226 communes du 66, 23 requêtes | non précisée | **200** sur les 23 requêtes |
| PPRT (procédures) | MTE, diffusion Géorisques | `https://www.georisques.gouv.fr/api/v1/gaspar/pprt?codeInsee=66127` et `…/gaspar/pprt/34DREAL20090004` | JSON | 1 PPRT, 2 communes, prescrit le 28/01/2008, approuvé le 11/10/2012 | non précisée | **200** |
| Communes concernées par un PPR risque industriel | idem | WFS `https://www.georisques.gouv.fr/services`, couche `ms:PPRT_COMMUNE_RISQIND_APPROUV`, `outputFormat=application/json; subtype=geojson; charset=utf-8` | GeoJSON, polygones | 2 objets dans le 66 | `ows:Fees = no conditions apply`, `ows:AccessConstraints = None` (GetCapabilities) | **200**, 31 Ko. **Attention : ce sont les contours communaux** (section 4.1). *Corrigé au contrôle du 29/12/2026 : la valeur `application/json; subtype=geojson` seule renvoie **400** « is not a permitted output format » ; il faut le `; charset=utf-8`, qui figure tel quel dans le GetCapabilities. Revérifié : 200, 31 433 octets* |
| Canalisations de transport, gaz naturel | Cerema, diffusion Géorisques | WFS `https://www.georisques.gouv.fr/services`, couche `ms:C_GAZ`, `bbox=42.3,1.7,42.95,3.2,urn:ogc:def:crs:EPSG::4326` | GeoJSON, **polygones** de couloir (pas des lignes) ; attributs : transporteur, catégorie de fluide, description d'ouvrage, longueur | 128 objets dans l'emprise, dont 117 dans le 66 ; 102,8 km déclarés ; 20 communes ; 1 transporteur (Teréga) | idem WFS | **200**, 1,04 Mo |
| Canalisations, hydrocarbures et produits chimiques | idem | couches `ms:C_HYDROCARBURES` et `ms:C_PRODUITS_CHIM`, même requête | — | **aucun objet** dans l'emprise du 66 | idem | **200 mais 0 octet**. *Contrôle du 29/12/2026 : confirmé. Les deux couches, interrogées avec la même requête sur l'emprise de Fos-sur-Mer (`bbox=43.3,4.7,43.6,5.2`), renvoient 2,9 Mo et 771 Ko — le service fonctionne, c'est bien l'emprise du 66 qui est vide* |
| Canalisations, API | Géorisques | `https://www.georisques.gouv.fr/api/v2/canalisations?departement=66` | JSON | — | — | **401** : « Inscription gratuite obligatoire ». De plus le modèle `CanalisationModelV2` ne contient que `transporteur` et `categorieFluide` : **pas de géométrie**. Le WFS reste la seule voie géométrique |
| Servitudes d'utilité publique des canalisations (SUP1, SUP2, SUP3), zones d'effet | DREAL (exemple documenté : Auvergne-Rhône-Alpes) | fiches `https://www.data.gouv.fr/api/1/datasets/servitudes-sup1-2-3-des-canalisations-de-transport-de-matieres-dangereuses-tmd-en-auvergne-rhone-alpes-acces-restreint/` | Shapefile / WFS | pas d'équivalent trouvé pour l'Occitanie | « notspecified » | **200 sur la fiche**, données **en accès restreint** (le titre le dit, la description aussi). Donnée **non obtenue, et à ne pas chercher à contourner** |
| Zones de niveaux d'effets des canalisations (ELS, PEL, IRE, SEC) | DREAL Auvergne-Rhône-Alpes | `https://www.data.gouv.fr/datasets/cana-effet-niveau-zones-de-niveaux-deffets-des-canalisations-de-transport-de-matieres-dangereuses-du-grand-sud-est` | Shapefile | hors 66 | « notspecified » | fiche lue ; description : « Accès restreint aux personnes autorisées » |
| Trafic moyen journalier annuel, réseau national concédé | Ministère de la Transition écologique | `https://static.data.gouv.fr/resources/trafic-moyen-journalier-annuel-sur-le-reseau-routier-national/20250818-100154/tmja-rrnc-2024.csv` | CSV, section de PR à PR | 4 sections d'A9, 52,5 km, mesures 2024 | Licence Ouverte (`fr-lo`) | **200**, 156 Ko, 1 100 lignes, 4 pour le 66 |
| Même jeu, réseau non concédé | idem | `…/20211222-165040/tmja-2019.csv` | CSV | 85 sections dans le 66 (RN116, RN20, RN320, RN22, RN523), mesures 2019 | Licence Ouverte | **200**, 636 Ko. *Corrigé au contrôle du 29/12/2026 : la colonne `ratio_PL` du réseau non concédé est un pourcentage **en dixièmes** (« 41 » = 4,1 %). Appariement section par section des fichiers 2018 et 2019 sur 1 695 sections non concédées : rapport médian 2019/2018 = 10,08. Même conclusion que `routes-trafic.md` (ligne 52)* |
| Établissements Seveso, couche cartographique | BRGM | `http://mapsref.brgm.fr/wxs/georisques/seveso?service=WMS&request=GetCapabilities` (couches `SEVESO_FXX`, `SEVESO_GE_FXX`, `SEVESO_PE_FXX`) | WMS, et WFS GML | national | « notspecified » sur data.gouv.fr | WMS **200**, 46 Ko ; WFS GetFeature **200 mais vide** sur l'emprise du 66, et GeoJSON refusé (`is not a permitted output format`). Peu utile : l'API ICPE donne déjà les deux sites |
| Sites et sols pollués (CASIAS) | BRGM / Géorisques | `https://www.georisques.gouv.fr/api/v1/ssp?code_insee=66136` | JSON, point ou sans géométrie | 1 042 enregistrements pour Perpignan seule, 105 pages | non précisée | **200**. Beaucoup d'enregistrements **sans coordonnées** (`geom: null`) |
| Recensement Seveso régional, pages de référence | DREAL Occitanie | `https://www.occitanie.developpement-durable.gouv.fr/recensement-des-etablissements-seveso-en-region-a18220.html` et `…/pyrenees-orientales-66-r7984.html` | pages HTML | la page 66 ne liste qu'une commission de suivi de site : TITANOBEL, Opoul-Périllos | « tous les contenus de ce site sont sous licence etalab-2.0 » (pied de page) | **200** ; les deux liens de recensement pointent vers Géorisques (`/risques/installations/donnees?region=76&statut=1` et `statut=2`) |
| Documentation technique ALOHA | NOAA Office of Response and Restoration | `https://response.restoration.noaa.gov/sites/default/files/ALOHA_Tech_Doc.pdf` | PDF, 135 p., NOAA Technical Memorandum NOS OR&R 43, novembre 2013 | méthode, pas de donnée | œuvre d'une agence fédérale américaine ; licence non examinée | **200**, 1,34 Mo, texte extrait |
| Logiciel ALOHA | EPA (CAMEO) et NOAA | `https://www.epa.gov/cameo/aloha-software`, `https://response.restoration.noaa.gov/aloha` | logiciel Windows/Mac | — | — | **200** sur les deux pages |
| Emergency Response Guidebook (ERG) | PHMSA (ministère des transports américain) | `https://www.phmsa.dot.gov/hazmat/erg/emergency-response-guidebook-erg` | PDF | — | — | **403** en ligne de commande et par lecteur de page ; Transport Canada **403** (contrôle anti-robot). **Non vérifié**, aucune distance ERG citée ici |
| Arrêté du 29 septembre 2005 (seuils d'effets) et circulaire du 10 mai 2010 (règles méthodologiques des études de dangers) | Légifrance, AIDA/Ineris | `https://aida.ineris.fr/reglementation/arrete-290905-relatif-a-levaluation-a-prise-compte-probabilite-doccurrence-cinetique` (AIDA) ; `https://www.legifrance.gouv.fr/loda/id/JORFTEXT000000634621/` | page HTML | les deux tableaux de seuils, voir section 3.2 | AIDA, Ineris (reprise d'un texte officiel) | *Corrigé au contrôle du 29/12/2026 : le texte **est** lisible sur AIDA (**200**, texte complet des annexes 2 et 3). Légifrance reste en **403**. Version en vigueur modifiée par l'arrêté du 4 septembre 2025 ; abroge l'arrêté du 22 octobre 2004* |
| Instruction du 12 septembre 2023 (diffusion des informations sensibles sur les ICPE) | Gouvernement, reprise AIDA | `https://aida.ineris.fr/reglementation/instruction-12092023-relative-a-diffusion-informations-relatives-a-prevention` et la note d'abrogation `https://aida.ineris.fr/reglementation/instruction-06092023-relative-a-labrogation-linstruction-6-novembre-2017` | page HTML, deux annexes | ce qui est largement diffusable (annexe I) et ce qui ne l'est pas (annexe II) | AIDA, Ineris | *Corrigé au contrôle du 29/12/2026 : l'instruction du 6 novembre 2017 est **abrogée** (note du 6 septembre 2023) et remplacée par l'**instruction du 12 septembre 2023**. Les deux textes sont lisibles sur AIDA (**200**). Voir section 5.4* |
| Contours et population des communes | IGN / Insee, via geo.api.gouv.fr | `https://geo.api.gouv.fr/departements/66/communes?format=geojson&geometry=contour&fields=code,nom,population` | GeoJSON | 226 communes, 496 855 habitants | Licence Ouverte | **200**, 1,8 Mo |

### Ce que contiennent vraiment les 440 fiches ICPE

| Champ | Ce qu'on a dans le 66 |
|---|---|
| Régime | Autorisation 88, Enregistrement 91, Autres régimes 152, « Non ICPE » 109 |
| Statut Seveso | seuil haut 1, seuil bas 1, « Non Seveso » 176, **vide 262** |
| Rubriques de la nomenclature (ce qui est stocké, et combien) | renseignées pour **152 établissements sur 440**, et uniquement pour les régimes Autorisation (76) et Enregistrement (76). Jamais pour « Autres régimes » ni « Non ICPE » |
| État d'activité | « en exploitation avec titre » 164, « sans titre » 5, « en fin d'exploitation » 9, **vide 262** |
| Priorité nationale, IED | 33 et 8 |
| Code d'activité NAF | **absent pour 128 établissements** |
| Coordonnées | 440/440, toutes en Lambert-93 (`systemeCoordonneesAIOT = 2154`), plus un couple longitude/latitude |

Autrement dit : la carte est complète, l'inventaire des substances ne l'est pas. Les rubriques les plus présentes dans le 66 sont 2517 et 2515 (34 chacune, matériaux et broyage), 2710 (29, déchetteries), 2510 (22, carrières). Côté matières dangereuses : 8 sites en rubrique 4718 (gaz inflammables liquéfiés, dont un seul au seuil « ≥ 35 t »), 7 en 4801 (produits bitumineux, de 2 à 1 500,8 t déclarées), 6 en 4734 (produits pétroliers), 5 en 1435 (stations-service, jusqu'à 26 093 m³), 3 en 4130 (toxicité aiguë par inhalation, de 0,425 à 9,9 t), 3 en 4220 (explosifs).

## 3. Méthode et formules, avec leurs valeurs et leurs sources

### 3.1 Ce qui est solide : la position et le statut

Pour chaque établissement : point en Lambert-93, régime, statut Seveso, état d'activité, rubriques quand elles existent, date de dernière mise à jour, inspections et documents. C'est directement affichable en 3D, sans transformation, et c'est de l'information publiée. La seule précaution : afficher la date de mise à jour par site, parce qu'elle va de 1900 à décembre 2026 dans le même jeu.

### 3.2 Les familles de zones d'effet et leur conséquence réglementaire

Nomenclature et effet juridique, vérifiés dans les descriptions de jeux de données des DREAL (seule source ouverte aujourd'hui, Légifrance étant inaccessible) :

| Zone | Nom complet | Ce qu'elle interdit ou impose, pour une canalisation |
|---|---|---|
| SUP 1 | zone des premiers effets létaux (PEL) | un permis de construire pour un établissement recevant du public de plus de 100 personnes, ou un immeuble de grande hauteur, doit faire l'objet d'une analyse de compatibilité avec avis favorable du transporteur ou du préfet |
| SUP 2 | zone d'effets létaux (PEL) | l'ouverture d'un ERP de plus de 300 personnes ou d'un immeuble de grande hauteur y est interdite |
| SUP 3 | zone d'effets létaux significatifs (ELS) | l'ouverture d'un ERP de plus de 100 personnes ou d'un immeuble de grande hauteur y est interdite |

Source : fiches data.gouv.fr des jeux « Servitudes SUP1,2,3 … en Auvergne-Rhône-Alpes » et « Vue des servitudes SUP2 … » (lues le 29/12/2026, les deux en accès restreint pour les données elles-mêmes). La fiche CANA-EFFET-NIVEAU ajoute le troisième niveau utilisé par les transporteurs : ELS, PEL, IRE (effets irréversibles), « parfois SEC (zone de sécurité) », « conséquences d'une rupture franche ou d'une brèche ».

**Les seuils d'effets français.** *Corrigé au contrôle du 29/12/2026 : la note disait que ces valeurs n'avaient pas pu être ouvertes (403 Légifrance, 404 sur AIDA) et refusait de les écrire. Le texte est en fait lisible sur AIDA, annexes 2 et 3 : `https://aida.ineris.fr/reglementation/arrete-290905-relatif-a-levaluation-a-prise-compte-probabilite-doccurrence-cinetique` (200, lu ce jour).* Arrêté du 29 septembre 2005, version en vigueur (modifiée par l'arrêté du 4 septembre 2025) :

| Effet | Seuil | Ce qu'il délimite |
|---|---|---|
| Surpression, personnes | 20 mbar | effets de bris de vitre (effets indirects) |
| Surpression, personnes | 50 mbar | effets irréversibles (SEI), « zone des dangers significatifs pour la vie humaine » |
| Surpression, personnes | 140 mbar | premiers effets létaux (SEL), « zone des dangers graves pour la vie humaine » |
| Surpression, personnes | 200 mbar | effets létaux significatifs (SELS), « zone des dangers très graves pour la vie humaine » |
| Surpression, structures | 20 / 50 / 140 / 200 / 300 mbar | destructions significatives de vitres / dégâts légers / dégâts graves / effets domino / dégâts très graves |
| Flux thermique, personnes | 3 kW/m² (ou 600 [kW/m²]^(4/3)·s) | effets irréversibles (SEI) |
| Flux thermique, personnes | 5 kW/m² (ou 1 000 [kW/m²]^(4/3)·s) | premiers effets létaux (SEL) |
| Flux thermique, personnes | 8 kW/m² (ou 1 800 [kW/m²]^(4/3)·s) | effets létaux significatifs (SELS) |
| Flux thermique, structures | 5 / 8 / 16 / 20 / 200 kW/m² | destructions de vitres significatives / effets domino et dégâts graves / exposition prolongée, dégâts très graves hors béton / tenue du béton pendant plusieurs heures, dégâts très graves sur béton / ruine du béton en quelques dizaines de minutes |

Note : la surpression de 20 mbar peut être prise, « compte tenu des dispersions de modélisation pour les faibles surpressions », égale à deux fois la distance obtenue pour 50 mbar. Les seuils d'effets de projection n'ont « pas à l'heure actuelle de valeur de référence » : analyse au cas par cas.

Côté toxique, l'arrêté ne donne pas un nombre unique : il pose la correspondance (SEI → dangers significatifs ; SEL, qui correspond à une CL 1 %, → dangers graves ; SELS, CL 5 %, → dangers très graves) puis renvoie à un tableau de valeurs de toxicité aiguë par substance. **Ce tableau n'apparaît pas dans le texte extrait d'AIDA : les valeurs par substance restent non vérifiées dans cette note.**

### 3.3 Les formules publiques utilisables, avec leurs valeurs

Tout ce qui suit est extrait de la documentation technique d'ALOHA (NOAA Technical Memorandum NOS OR&R 43, novembre 2013), téléchargée et lue aujourd'hui. C'est la seule méthode complète, chiffrée et librement lisible que j'aie pu ouvrir.

**Dispersion gaussienne.** ALOHA utilise deux modèles : gaussien quand le nuage est porté par le vent, « gaz lourd » quand la densité le fait s'étaler par gravité. Les écarts-types de la gaussienne suivent les formules de Briggs (1973), reprises par Hanna et al. (1982) :

```
σy(x) = sy1 · x / √(1 + sy2 · x)
σz(x) = sz1 · x · (1 + sz2 · x)^sz3
σx(x) = sx1 · x^sx2
```

*Corrigé au contrôle du 29/12/2026 : la note écrivait `σy(x) = sy1 · x / (1 + sy2 · x)`, sans la racine. Le document ALOHA (p. 43, équations du paragraphe « Gaussian dispersion parameters », page relue en image) donne bien un dénominateur sous racine carrée. L'écart n'est pas anodin : en classe D à 10 km, la version fausse donne 400 m au lieu de 566 m, soit −29 % sur la largeur du panache.*

Coefficients (tableau 13, p. 44 du document), par classe de stabilité de Pasquill-Gifford-Turner A à F :

| Coefficient | A | B | C | D | E | F |
|---|---|---|---|---|---|---|
| sx1 | 0,02 | 0,02 | 0,02 | 0,04 | 0,17 | 0,17 |
| sx2 | 1,22 | 1,22 | 1,22 | 1,14 | 0,97 | 0,97 |
| sy1 | 0,22 | 0,16 | 0,11 | 0,08 | 0,06 | 0,04 |
| sy2 | 0,0001 | 0,0001 | 0,0001 | 0,0001 | 0,0001 | 0,0001 |
| sz1 (rural) | 0,2 | 0,12 | 0,08 | 0,06 | 0,03 | 0,016 |
| sz2 (rural) | 0 | 0 | 0,0002 | 0,0015 | 0,0003 | 0,0003 |
| sz3 (rural) | 0 | 0 | −0,5 | −0,5 | −1 | −1 |
| sz1 (urbain) | 0,24 | 0,24 | 0,2 | 0,14 | 0,08 | 0,08 |
| sz2 (urbain) | 0,001 | 0,001 | 0 | 0,0003 | 0,0015 | 0,0015 |
| sz3 (urbain) | 0,5 | 0,5 | 0 | −0,5 | −0,5 | −0,5 |

Deux précisions du même document, à ne pas perdre : ALOHA n'utilise que les coefficients ruraux pour σy, quelle que soit la rugosité, parce que les séries urbaines étaient moyennées sur une heure et les rurales sur trois minutes ; et le basculement rural/urbain se fait à **20 cm de rugosité**.

**Boule de feu (BLEVE).** Diamètre maximal, d'après Roberts (1982) : `Dmax (m) = 5,8 · masse^(1/3) (kg)`. Puissance surfacique émise : `E = 350 000 · (Δhc / Δhc,propane)` W/m², à partir de la valeur de 350 kW/m² donnée par l'AIChE (1994) pour les grandes boules de feu d'hydrocarbures. La masse participante vaut environ **trois fois** la masse qui se vaporise brutalement à la rupture (Hasegawa et Sato, 1977), plafonnée à la masse du réservoir, elle-même plafonnée à **5 000 tonnes** dans ALOHA (« de l'ordre du plus grand BLEVE historique »). Le flux reçu est ensuite `flux = E · F · τ`, avec F le facteur de forme géométrique et τ la transmissivité de l'atmosphère.

**Seuils d'effet utilisés par ALOHA** (ses « Levels of Concern ») :

| Effet | Seuils | Ce que dit la source |
|---|---|---|
| Rayonnement thermique | **10, 5 et 2 kW/m²** | 10 kW/m² seuil de létalité, 5 kW/m² brûlures du second degré sur peau nue, 2 kW/m² douleur ; conforme à Mudan et Croce (NFPA 1995) ; exposition « de 60 secondes ou moins » |
| Surpression | **8, 3,5 et 1 psi**, soit **551,6, 241,3 et 68,9 mbar** (conversion de l'étude, 1 psi = 68,9476 mbar) | 1 psi brise les vitres ; 3,5 psi risque sérieux de rupture du tympan et de blessures par projection ; 8 psi risque important de lésions de l'oreille et du poumon et effondrement de bâtiments non renforcés (Baker 1983) |
| Toxicité par inhalation | AEGL (60 min), ERPG (60 min), PAC, à défaut IDLH | seuils propres à chaque produit, tirés de CAMEO Chemicals |
| Nuage inflammable | fraction de la limite inférieure d'inflammabilité | ALOHA calcule la zone où la vapeur peut dépasser la LIE |

**Limites que la documentation pose elle-même** (section 1.2, p. 3-4) : ALOHA est conçu pour des accidents « d'échelle de transport », avec des zones de 10² à 10⁵ m et des durées **jusqu'à une heure** ; il est conçu pour **majorer** (« a close upper bound », « in some cases, ALOHA will significantly overestimate threat zones ») ; il ne sait pas tenir compte du relief ni des bâtiments, son champ de vent ne varie ni dans le temps ni horizontalement ; il n'est **pas applicable sous 1 m/s de vent à 10 m**. Et, p. 36 : le classement de stabilité repose sur des campagnes où presque toutes les mesures étaient à moins de 1 km du point de rejet, « il n'est pas certain que la méthode soit fiable à plus grande distance », 10 km étant cité comme la limite des rares mesures.

Pour un département où le vent est la variable structurante — la tramontane — les deux dernières lignes sont décisives : un modèle à champ de vent uniforme sur une vallée du Conflent ou sur le couloir de l'Agly ne décrit pas ce qui se passe réellement.

### 3.4 Flux routier, ce qu'on peut calculer

Pour chaque section : `poids lourds par jour = TMJA × ratio_PL / 100`, avec le fichier 2024 du réseau concédé (seul fichier où `ratio_PL` est bien un pourcentage, valeurs décimales).

| Section d'A9 dans le 66 (2024) | Longueur | TMJA | Part PL | PL/jour |
|---|---|---|---|---|
| PR 228+0 → PR 241+395 | 13,4 km | 50 393 | 22,9 % | 11 556 |
| PR 241+395 → PR 255+113 | 13,7 km | 40 058 | 26,4 % | 10 574 |
| PR 255+113 → PR 271+893 | 16,8 km | 43 456 | 26,5 % | 11 516 |
| PR 271+893 → PR 280+475 (vers la frontière) | 8,6 km | 43 051 | 27,8 % | 11 951 |
| **Total / moyenne pondérée** | **52,5 km** | — | — | **≈ 11 351 PL/jour** |

Calcul de l'étude, à partir de `tmja-rrnc-2024.csv`, comptage permanent horaire sur les quatre sections. Pour passer de « poids lourds » à « poids lourds transportant des matières dangereuses », il faudrait un taux. Je n'en ai trouvé aucun de source publique : **non vérifié, à ne pas inventer**.

Sur le réseau non concédé, le dernier millésime public trouvé est 2019 : RN116, 29 sections, 82,3 km, TMJA moyen pondéré 10 444, maximum 29 903 à la sortie de Perpignan ; RN20 16,2 km et 3 828 ; RN320 13,9 km et 2 801 ; RN22 5,7 km et 6 931. *Ajouté au contrôle du 29/12/2026 : la part de poids lourds y est exploitable après division par 10 (voir section 5.3), soit 4,1 à 11,1 % sur la RN116.*

## 4. Cas de validation

### 4.1 La couche « PPRT commune » n'est pas un zonage (test concluant, et dérangeant)

La couche WFS `ms:PPRT_COMMUNE_RISQIND_APPROUV` renvoie deux objets pour le 66, tous deux rattachés au PPRT TITANOBEL. J'ai calculé leur surface et celle des communes correspondantes (formule de Gauss sur coordonnées projetées localement, calcul de l'étude) :

| Objet PPRT | Surface de l'objet | Surface de la commune | Rapport |
|---|---|---|---|
| 66127 Opoul-Périllos | 48,28 km² | 48,28 km² | **1,000** |
| 66190 Salses-le-Château | 81,99 km² | 81,99 km² | **1,000** |

C'est exactement le contour communal. **Rien dans Géorisques ne permet de dessiner le périmètre réglementaire du PPRT.** Si l'outil colorie ces polygones, il affiche « toute la commune est en zone PPRT », ce qui est faux et serait relevé immédiatement par un service instructeur. Le zonage existe (l'API donne les trois types de zones : G en interdiction stricte, r en interdiction, b1 en prescriptions) mais seulement comme liste, sans géométrie.

*Corrigé au contrôle du 29/12/2026 : la suite de ce paragraphe disait que le périmètre était « à demander à la DDTM 66 ou à chercher dans les PLU ». C'est inexact — il est public et interrogeable par API.* Le PPRT est une servitude d'utilité publique de catégorie **PM3**, versée au Géoportail de l'urbanisme. L'API Carto de l'IGN la renvoie en GeoJSON, sans compte ni clé :

- `https://apicarto.ign.fr/api/gpu/assiette-sup-s?geom={"type":"Point","coordinates":[2.86,42.87]}` → **200**, une assiette, `categorie: PM3`, `typeass: « Enveloppe des zonages réglementaires »`, acte du 11/10/2012, nom de fichier `PM3_TITANOBEL_OPOUL_PERILLOS_20121011_act.pdf` ;
- `https://apicarto.ign.fr/api/gpu/generateur-sup-s` sur le même point → **200**, le générateur associé ;
- surface de l'assiette mesurée par la même formule de Gauss : **≈ 11,3 km²**, soit 23 % de la commune d'Opoul-Périllos — à comparer aux 48,3 km² du polygone Géorisques.

C'est donc cette couche qu'il faut afficher, et non les contours communaux. Licence : conditions générales du Géoportail de l'urbanisme (données d'urbanisme sous Licence Ouverte). Le découpage fin par zone (G, r, b1) n'est pas dans l'assiette, qui ne donne que l'enveloppe : **le détail par zone reste non vérifié** et, en tout état de cause, c'est l'enveloppe qui a valeur d'information du public.

### 4.2 Les étiquettes communales sous-déclarent le risque industriel (test concluant)

Croisement des étiquettes GASPAR des 226 communes avec la liste des établissements Seveso de l'API ICPE :

- Communes étiquetées « risque industriel » (code 21, sous-aléa 212 effet de surpression) : **2**, Opoul-Périllos et Salses-le-Château. Ce sont les deux communes du PPRT.
- Communes hébergeant un établissement Seveso : **2**, Opoul-Périllos et Rivesaltes.
- **Rivesaltes, qui héberge le Seveso seuil bas, n'est pas étiquetée « risque industriel ».** Salses-le-Château, qui n'héberge aucun Seveso, l'est (elle est dans le périmètre du PPRT voisin).

Deuxième contrôle, avec l'API « rapport de risque » commune par commune : pour Opoul-Périllos, qui héberge le seul Seveso seuil haut du département et son PPRT approuvé, la réponse ne mentionne, côté technologique, que « Installations industrielles classées (ICPE) » et « Pollution des sols ». **Il n'y a aucun champ PPRT dans cette réponse**, et le champ `canalisationsMatieresDangereuses` y est à `false`. Conclusion : cette API est bonne pour une fiche grand public, elle ne suffit pas pour un outil qui prétend dire où se trouve le risque.

### 4.3 Canalisations : cohérence entre deux sources indépendantes (test concluant)

Les 20 communes du 66 où le WFS place au moins un objet de canalisation de gaz sont **toutes** étiquetées « transport de marchandises dangereuses » dans GASPAR : aucune exception. Les deux sources sont donc cohérentes dans ce sens. L'inverse est faux, et c'est normal : 92 communes sont étiquetées TMD, donc 72 le sont pour autre chose que le gaz (route, rail), ce qui correspond bien au tracé de l'A9, de la RN116, de la RN20 et de la ligne ferroviaire.

Géométrie, calcul de l'étude sur les 117 objets du 66 : longueur déclarée cumulée 102,8 km, surface du couloir après fusion 8,26 km², soit une **largeur moyenne de 80 m**. Largeur par objet (surface divisée par longueur, objets de plus de 500 m) : médiane **63 m**, maximum **220 m**. Les communes les plus concernées : Perpignan 17,1 km, Salses-le-Château 14,5, Claira 9,9, Reynès 8,8, Bompas 6,0. Les 20 communes traversées comptent 200 779 habitants, les 92 communes étiquetées TMD en comptent 375 413, sur 496 855 pour le département (75,6 %).

Ce que ce test **ne** prouve pas : que la largeur de 63 m soit une zone d'effet. Rien dans les attributs ne le dit. Ce peut être un tampon de diffusion, ou une emprise de servitude. **Non vérifié, à ne pas interpréter.**

### 4.4 Le seul site Seveso seuil haut, pour calibrer le discours

Faits vérifiés le 29/12/2026, tous issus de sources publiées par l'État : TITANOBEL, Opoul-Périllos, code AIOT 0006601438, régime d'autorisation, Seveso seuil haut, priorité nationale, en exploitation avec titre, rubrique 4220 (stockage de produits explosifs) pour 100 112,5 kg autorisés, 5 inspections et plusieurs arrêtés préfectoraux consultables, dont une « fiche Seveso » de 2016. PPRT `34DREAL20090004` (l'identifiant commence par 34 alors que le département pilote est bien le 66 : ne pas filtrer les PPRT sur ce préfixe), prescrit le 28/01/2008, approuvé le 11/10/2012, aléa unique « effet de surpression », trois zones réglementaires. Une commission de suivi de site existe, c'est la seule du département d'après la DREAL Occitanie.

Un outil crédible doit pouvoir afficher ce cas exactement comme ça : un dépôt d'explosifs isolé, dans une commune de 48 km² et peu peuplée, avec un seul type d'effet. Pas un panache toxique au-dessus de Perpignan.

## 5. Limites, et ce qu'il ne faut pas affirmer

### 5.1 Ce que les données ne contiennent pas

- **Pas d'inventaire de substances pour 288 établissements sur 440.** Sans quantité ni produit, aucun calcul d'effet n'est possible. Ne jamais afficher une zone d'effet autour d'un point ICPE sans rubrique renseignée.
- **Pas de géométrie de zonage PPRT**, voir 4.1.
- **Pas de zones d'effet de canalisation.** Elles existent, elles sont en accès restreint, et c'est volontaire.
- **Pas d'hydrocarbures ni de produits chimiques** dans les couches canalisations du 66 : le service répond 200 avec un corps vide. Dire « il n'y en a pas » serait aller trop vite ; dire « aucun objet n'est diffusé dans l'emprise testée » est exact.
- **Aucun comptage de matières dangereuses**, ni sur route ni sur rail. Le pourcentage de poids lourds n'est pas un taux de TMD.
- **Rien de vérifié sur le tunnel ferroviaire du Perthus.** Je n'ai trouvé aucune donnée publique sur les flux de marchandises dangereuses qui y circulent, ni sur la ligne Perpignan-Figueras en général. Tout chiffre à ce sujet serait inventé. **Non vérifié.**
- **Rien de vérifié sur les dépôts pétroliers et les installations portuaires** de Port-Vendres au-delà d'une fiche ICPE (Compagnie Port-Vendraise, rubrique 1185, 1 349 kg de fluides frigorigènes) : ce n'est pas un dépôt d'hydrocarbures.

### 5.2 Ce que les modèles ne savent pas faire ici

ALOHA le dit lui-même : pas de relief, pas de bâtiments, vent uniforme, inutilisable sous 1 m/s, fiabilité incertaine au-delà de quelques kilomètres, et conçu pour majorer. Or le 66 c'est le Canigou, des vallées encaissées, un couloir de tramontane et une plaine littorale. **Une zone d'effet affichée en 3D sur ce relief sera plus précise en apparence qu'elle ne l'est en réalité.** Si on en affiche une, il faut l'afficher comme un cercle ou une ellipse grossière, avec la mention du modèle, de la classe de stabilité, de la vitesse de vent retenue et de la masse supposée, et une phrase disant que le relief n'est pas pris en compte.

Ne pas affirmer non plus : qu'une zone calculée vaut une zone réglementaire. Le zonage d'un PPRT résulte d'une étude de dangers instruite, pas d'une formule.

### 5.3 Pièges techniques repérés

- `statutSeveso` renvoie systématiquement 0 : filtrer côté client sur le champ du même nom.
- `installations_nucleaires?departement=66` renvoie **400** (« paramètres manquants ») : ce point d'entrée n'accepte que longitude/latitude/code_insee. Il n'y a de toute façon aucune installation nucléaire de base dans le 66, mais le vérifier proprement demande une autre requête.
- Les points d'entrée `ppr`, `canalisations` et `gaspar/pcs` n'existent pas en v1 (404). La v2 existe pour les canalisations mais demande une inscription (401) et ne renvoie pas de géométrie.
- L'API v1 est limitée à 5 appels/seconde, et à 1 appel/seconde pour `resultats_rapport_risque` et `rapport_pdf` (indiqué dans la description OpenAPI, `https://www.georisques.gouv.fr/api/v3/api-docs/georisques-api-v1`). Le schéma complet est à cette adresse ; `…/api-docs/georisques` renvoie 404, ce qui fait perdre du temps.
- `code_insee` accepte **10 codes au maximum** : pour les 226 communes du 66, il faut 23 requêtes.
- Dans le fichier TMJA 2019, la colonne `ratio_PL` vaut un pourcentage pour les sections concédées (valeurs décimales, médiane 13,6 %) et **un pourcentage en dixièmes** pour les sections non concédées (valeurs entières, médiane 109, maximum 989). Pour la RN116 elle vaut 41 à 111, soit **4,1 à 11,1 %**. *Corrigé au contrôle du 29/12/2026 : la note concluait « part de poids lourds sur la RN116 non vérifiée : ne pas l'afficher ». L'unité se démontre par appariement : en rapprochant section par section les fichiers `tmja-2018.csv` et `tmja-2019.csv` sur 1 695 sections non concédées communes, le rapport médian des deux colonnes vaut **10,08**, et les valeurs 2018 des sections de la RN116 vont de 4,0 à 11,0 %. La valeur est donc affichable, en le disant : mesure 2019, division par 10. Même conclusion dans `routes-trafic.md` (ligne 52).*
- Les polygones de canalisation ne sont pas topologiquement propres : leur fusion échoue sans correction préalable (erreur « side location conflict » sous Shapely). Prévoir un nettoyage.

### 5.4 Précautions de publication

*Corrigé au contrôle du 29/12/2026 : la note disait l'instruction du 6 novembre 2017 impossible à ouvrir et son contenu non vérifié. Deux choses à rectifier. D'abord, cette instruction est **abrogée** depuis la note d'abrogation du 6 septembre 2023, remplacée par l'**instruction du 12 septembre 2023** relative à la diffusion des informations relatives à la prévention des risques technologiques. Ensuite, les deux textes sont lisibles sur AIDA (200, lus ce jour) :*

- *`https://aida.ineris.fr/reglementation/instruction-12092023-relative-a-diffusion-informations-relatives-a-prevention`*
- *`https://aida.ineris.fr/reglementation/instruction-06092023-relative-a-labrogation-linstruction-6-novembre-2017`*

Ce que dit l'instruction en vigueur, et qui concerne directement cet outil : son **annexe I** range parmi les informations largement diffusables l'adresse de l'établissement, les rubriques de la nomenclature, les quantités maximales autorisées pour les rubriques 4xxx **à l'exception des rubriques 47xx**, et les cartes d'aléas **sous forme agrégée**. Son **annexe II** range parmi les informations à diffusion restreinte les cartes de zones d'effet **par phénomène dangereux**, les plans détaillés du site et les quantités relevant des rubriques 47xx. Autrement dit : la fiche commune agrégée est dans le périmètre diffusable, la carte phénomène par phénomène ne l'est pas.

Ce que j'ai vérifié par ailleurs, ce sont les effets concrets de cette politique :

- les DREAL publient les fiches de leurs couches de servitudes et de zones d'effet de canalisations, mais pas les données : les intitulés portent la mention « Accès restreint », et la description de CANA-EFFET-NIVEAU dit « Accès restreint aux personnes autorisées » ;
- Géorisques, pour le grand public, ne diffuse qu'un couloir de quelques dizaines de mètres, sans pression ni régime d'exploitation ;
- la description des installations annexes (postes de sectionnement, de livraison, de compression) est publiée comme « partielle et non exhaustive », « à titre indicatif ».

La règle de prudence qui en découle, confirmée par les deux annexes de l'instruction de 2023 : **l'outil ne doit pas produire, ni afficher, ni exporter une carte qui désigne un point faible d'un ouvrage.** Concrètement : pas de mise en évidence des postes de sectionnement ou de livraison, pas de reconstitution d'un tracé fin à partir du couloir, pas de calcul de distance entre un ouvrage et une cible sensible, pas de classement de sites « par dangerosité » téléchargeable. L'affichage à l'échelle de la commune, avec une emprise volontairement grossière, est à la fois plus honnête scientifiquement et plus sûr. Enfin, croiser sur un même écran le nom d'un site, sa position exacte et la quantité de matière qu'il détient mérite une question préalable au préfet ou à la DREAL, même quand chacune des trois informations est publique séparément.

## 6. Cas d'usage

1. **Fiche commune « risque technologique », honnête.** Pour les 226 communes : les établissements classés avec leur régime et leur date de mise à jour, les étiquettes GASPAR, la présence d'un couloir de canalisation, la présence d'un PPRT. En affichant ce qui manque autant que ce qui est là : « inventaire de substances non public pour N établissements de la commune ». C'est faisable aujourd'hui, entièrement par API, et c'est déjà plus complet que le rapport officiel pour Opoul-Périllos.
2. **Le corridor, vu en 3D.** L'A9, la RN116 et le couloir de gaz sur le relief, avec le trafic poids lourds par section et les communes traversées. C'est le vrai sujet du département, c'est chiffré, et c'est spectaculaire en 3D sans rien inventer. Une ville comme Le Boulou ou Salses-le-Château y voit d'un coup d'œil ce qui passe chez elle.
3. **Exercice pédagogique de zone d'effet, assumé comme tel.** Un seul cas, TITANOBEL, un seul effet, la surpression, avec les seuils d'ALOHA affichés en clair et la mention que le relief n'est pas pris en compte et que le zonage réglementaire, lui, est ailleurs. Utile pour montrer la différence entre une estimation et une servitude. À ne pas généraliser aux 440 points.
4. **Contrôle de cohérence pour les services.** L'outil peut signaler les écarts entre sources : commune hébergeant un Seveso sans étiquette « risque industriel », établissement en autorisation sans rubrique renseignée, fiche non mise à jour depuis plus de dix ans. C'est un usage à forte valeur pour une DDTM ou une intercommunalité, et il ne demande aucune donnée sensible.

## 7. Sources

**Données et services**
- API Géorisques v1, schéma OpenAPI : https://www.georisques.gouv.fr/api/v3/api-docs/georisques-api-v1 (et v2 : `…/georisques-api-v2`)
- Installations classées, 66 : https://www.georisques.gouv.fr/api/v1/installations_classees?departement=66&page=1&page_size=100
- Risques par commune : https://www.georisques.gouv.fr/api/v1/gaspar/risques?code_insee=66136
- PPRT : https://www.georisques.gouv.fr/api/v1/gaspar/pprt?codeInsee=66127 et https://www.georisques.gouv.fr/api/v1/gaspar/pprt/34DREAL20090004
- Rapport de risque : https://www.georisques.gouv.fr/api/v1/resultats_rapport_risque?code_insee=66127
- Sites et sols pollués : https://www.georisques.gouv.fr/api/v1/ssp?code_insee=66136
- WFS Géorisques (capacités) : https://www.georisques.gouv.fr/services?service=WFS&version=2.0.0&request=GetCapabilities — couches `ms:C_GAZ`, `ms:C_HYDROCARBURES`, `ms:C_PRODUITS_CHIM`, `ms:PPRT_COMMUNE_RISQIND_APPROUV`, `ms:PPRT_COMMUNE_RISQIND_PRESCRIT`, `ms:INSTALLATIONS_NUCLEAIRES` ; WMS : `CANALISATIONS`, `INSTALLATIONS_CLASSEES_SIMPLIFIE`, `SUP_INDUS`, `PPRT_COMMUNE_GASPAR`
- Couche Seveso du BRGM : http://mapsref.brgm.fr/wxs/georisques/seveso?service=WMS&request=GetCapabilities
- Base des installations classées, fiche et licence : https://www.data.gouv.fr/api/1/datasets/base-des-installations-classees-icpe/
- Trafic moyen journalier annuel : https://www.data.gouv.fr/datasets/trafic-moyen-journalier-annuel-sur-le-reseau-routier-national (fichiers 2024 concédé et 2019 complet)
- Servitudes de canalisations, exemple documenté et restreint : https://www.data.gouv.fr/datasets/servitudes-sup1-2-3-des-canalisations-de-transport-de-matieres-dangereuses-tmd-en-auvergne-rhone-alpes-acces-restreint ; zones d'effet : https://www.data.gouv.fr/datasets/cana-effet-niveau-zones-de-niveaux-deffets-des-canalisations-de-transport-de-matieres-dangereuses-du-grand-sud-est
- Communes et population : https://geo.api.gouv.fr/departements/66/communes?format=geojson&geometry=contour&fields=code,nom,population

**Méthode**
- ALOHA, documentation technique : https://response.restoration.noaa.gov/sites/default/files/ALOHA_Tech_Doc.pdf (NOAA Technical Memorandum NOS OR&R 43, novembre 2013) — dispersion gaussienne p. 43-44, boule de feu p. 66-68, seuils de surpression p. 60, seuils thermiques p. 65, limites p. 3-4 et 36
- ALOHA, pages officielles : https://www.epa.gov/cameo/aloha-software et https://response.restoration.noaa.gov/aloha
- Exemples ALOHA : https://response.restoration.noaa.gov/sites/default/files/ALOHA_Examples.pdf ; fiche de présentation : https://response.restoration.noaa.gov/sites/default/files/aloha.pdf

**Références administratives du 66**
- DREAL Occitanie, risques industriels : https://www.occitanie.developpement-durable.gouv.fr/prevention-des-risques-industriels-r7830.html ; recensement Seveso : https://www.occitanie.developpement-durable.gouv.fr/recensement-des-etablissements-seveso-en-region-a18220.html ; page 66 : https://www.occitanie.developpement-durable.gouv.fr/pyrenees-orientales-66-r7984.html
- Préfecture des Pyrénées-Orientales, page risques citée par Géorisques : https://www.pyrenees-orientales.gouv.fr/Actions-de-l-Etat/Environnement-eau-risques-naturels-et-technologiques/Risques-naturels-et-technologiques — **injoignable depuis ce serveur aujourd'hui** (connexion sans réponse, deux essais). Le dossier départemental sur les risques majeurs (DDRM) du 66 n'a donc pas pu être lu : **non vérifié**

**Textes réglementaires, état au contrôle du 29/12/2026** *(cette liste s'appelait « sources à ouvrir avant implémentation, non vérifiées ici » : quatre lignes sur six sont désormais ouvertes et lues)*
- Arrêté du 29 septembre 2005, seuils d'effets : **lu** sur AIDA, https://aida.ineris.fr/reglementation/arrete-290905-relatif-a-levaluation-a-prise-compte-probabilite-doccurrence-cinetique (200). Valeurs reportées en section 3.2. Légifrance toujours 403
- Circulaire du 10 mai 2010 récapitulant les règles méthodologiques des études de dangers : page AIDA **ouverte et lue** au contrôle (titre et texte complets récupérés) ; **l'adresse exacte n'a pas été re-notée et le moteur de recherche d'AIDA ne la retrouve pas** — à retrouver avant de la citer
- Instruction du 12 septembre 2023 sur la diffusion des informations relatives à la prévention des risques technologiques : **lue** sur AIDA (200), ainsi que la note du 6 septembre 2023 qui **abroge** l'instruction du 6 novembre 2017 citée dans la version précédente de cette note. Contenu des annexes I et II en section 5.4
- Périmètre du PPRT TITANOBEL : **obtenu** par l'API Carto du Géoportail de l'urbanisme (servitude PM3, section 4.1). Le **règlement** lui-même (prescriptions par zone) reste à chercher dans les PLU d'Opoul-Périllos et de Salses-le-Château
- Emergency Response Guidebook 2024, distances d'isolement et de protection (PHMSA 403, Transport Canada 403) : **toujours non vérifié**
- Seuils de toxicité aiguë par substance (tableau annexé à l'arrêté de 2005) : **non vérifiés**, le tableau n'est pas dans le texte extrait
