# Cartes officielles d'inondation des Pyrénées-Orientales : ce qu'on peut vraiment charger

Étude du 29/12/2026. Toutes les requêtes notées « 200 » ont été lancées ce jour-là. « Non vérifié » veut dire que la source n'a pas pu être ouverte ou testée. « Calcul de l'étude » désigne un chiffre obtenu ici à partir des données citées ; il n'a rien d'officiel.

Notes voisines : `crues-historiques.md` (repères de crues), `hydrologie-debits.md` (débits), `methode-inondation.md` (modèle).

## 1. Verdict de faisabilité

Partiel, mais crédible là où les données existent.

| Source | Ce qu'elle donne | Où dans le 66 | Verdict |
|---|---|---|---|
| TRI Perpignan/Saint-Cyprien (Géorisques) | emprise et **classes** de hauteur d'eau, 3 scénarios de débordement, 4 de submersion marine | 51 communes sur 226 ont plus de 1 ha cartographié | utilisable tout de suite, à l'échelle 1/25 000 |
| AZI (DREAL Occitanie) | emprise naturelle des crues, sans hauteur, ni vitesse, ni période de retour | 213 communes sur 226 | utilisable tout de suite, comme emprise seulement |
| PPRI récents (DDTM 66) | hauteur, vitesse, vitesse de montée et aléa, plus fins que le TRI | 25 communes en application anticipée (corrigé au contrôle), dont Canohès et Perpignan | cartes en PDF seulement ; les fichiers SIG sont à demander à la DDTM |
| PPRI anciens (Géoportail de l'urbanisme) | une enveloppe par plan, sans zones ni hauteurs | 94 enveloppes, plans incendie compris | fond d'information |
| EAIP | emprise extrême majorante | aucune donnée téléchargeable pour le 66 | à écarter, l'AZI couvre le besoin |
| Ruissellement TRI (couches 02) | rien | couches vides dans le 66 | à écarter |

Trois points à retenir avant de coder :

1. **Canohès, Toulouges, Cabestany et Peyrestortes sont dans le périmètre du TRI mais n'ont aucune zone cartographiée.** Une carte vide n'y veut pas dire « pas de risque ». Le TRI n'a étudié que la Têt, l'Agly, le Tech et le Réart. Pour Canohès, il faut l'AZI (88,7 ha, calcul de l'étude) et le PPRI du 27/06/2025.
2. **Le service superpose deux générations de cartes** (2014 et 2021 sur la Têt), toutes deux marquées comme officielles. Sans tri, on compte deux fois les mêmes zones.
3. **Le service ne donne pas encore les cartes de 2025.** Un atlas « cycle 3 » existe en PDF pour la Têt et l'Agly (DREAL, 04/07/2025).

## 2. Données

### 2.1 Tableau

| Nom | Producteur | Accès exact | Format | Résolution | Couverture du 66 | Date | Licence | Test du 29/12/2026 |
|---|---|---|---|---|---|---|---|---|
| TRI, surfaces inondables (`ALEA_SYNT`) | DREAL, diffusé par Géorisques (BRGM) | WFS, § 2.2 | GeoJSON, CSV, GML | échelle de validité 1/25 000 | 51 communes | 2014, 2019 (mer), 2021 (Têt, une partie du Tech) | Licence Ouverte | 200 |
| TRI, classes de hauteur (`ISO_HT`) | idem | WFS, § 2.2 | idem | idem, polygones par classe | idem | idem | idem | 200 ; première page sur Bompas : 6,0 Mo, 4,9 s |
| TRI, image | idem | WMS 1.3.0, même adresse | PNG | idem | idem | idem | idem | GetMap 200, GetFeatureInfo 200 |
| TRI, fichier SIG du département | idem | `https://files.georisques.fr/di_2020/tri_2020_sig_di_66.zip` | ZIP | idem | idem | rapportage 2020 | idem | **échec** : connexion coupée (4 essais). L'API de téléchargement répond 200 et annonce 63,5 Mo. Contenu non vérifié |
| TRI cycle 3, atlas Têt et Agly | DREAL Auvergne-Rhône-Alpes | § 2.4 | PDF, 44 à 53 Mo | 1/25 000 | Têt, Agly | 04/07/2025 | non vérifiée | 200 (4 fichiers) ; Tech, Réart, mer : 404 |
| AZI, unités hydrogéomorphologiques | DREAL Occitanie | WFS Picto-Occitanie, § 2.3 | GeoJSON | 1/10 000 (5 284 objets) ou 1/25 000 (3 742) | 213 communes | Tech 2005 ; Agly, Têt, Sègre, Réart 2008 | utilisation libre avec mention de la source et de la date de mise à jour | 200, 9 966 entités sur le rectangle du 66 |
| AZI, crues historiques | idem | même WFS, couches `_histo_` | GeoJSON | point et ligne | 463 points, 49 plus hautes eaux nivelées, 13 limites de crue | idem | idem | 200 |
| PPRI, état des procédures | Géorisques (GASPAR) | WFS et API v1, § 2.3 | CSV, JSON | commune | corrigé au contrôle : 99 communes ont une procédure inondation dans la couche, dont **90** avec un plan approuvé (1964 à 2015) ; les 9 autres n'ont qu'un plan en application anticipée | fiche de Perpignan modifiée le 03/12/2026 | Licence Ouverte | 200 |
| PPRI, enveloppes (servitude PM1) | DDTM 66, par le Géoportail de l'urbanisme | WFS Géoplateforme, § 2.3 | GeoJSON | une enveloppe par plan | 94 enveloppes | dépôt du 07/07/2025, plans de 1996 à 2003 pour les exemples lus | Licence Ouverte (fiche data.gouv) | 200, 8,1 Mo |
| PPRI Canohès, cartes et rapport | DDTM 66 | § 2.4 | PDF, cartes image 300 dpi | calcul sur mailles fines, carte communale | Canohès | 27/06/2025 | Licence Ouverte (mentions du site) | aléas 200 (13 Mo), cotes 200 (23,9 Mo), rapport 200. Lors d'un second passage, le site a coupé toutes les connexions (trop de requêtes) ; zonage non testé |
| EAIP Rhône-Méditerranée | DREAL de bassin | fiche data.gouv | aucun | majorant, petite échelle | non | 2011-2012 (non vérifié) | sans objet | fiche 200 : « ne sont pas téléchargeables » |

### 2.2 TRI : requêtes qui marchent

Adresse de base : `https://www.georisques.gouv.fr/services`. Aucun compte. Les appels depuis un navigateur sont acceptés (CORS `*`).

Hauteurs, scénario moyen, dans un rectangle (ordre latitude, longitude). Demander du WGS84 et convertir ensuite en Lambert-93 :

```
https://www.georisques.gouv.fr/services?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&TYPENAMES=ms:ISO_HT_01_02MOY_FXX&COUNT=500&STARTINDEX=0&SORTBY=id&SRSNAME=urn:ogc:def:crs:EPSG::4326&BBOX=42.71,2.90,42.75,2.96,urn:ogc:def:crs:EPSG::4326&OUTPUTFORMAT=application/json;%20subtype=geojson;%20charset=utf-8
```

Emprise, même rectangle :

```
https://www.georisques.gouv.fr/services?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&TYPENAMES=ms:ALEA_SYNT_01_02MOY_FXX&COUNT=500&STARTINDEX=0&SORTBY=id&SRSNAME=urn:ogc:def:crs:EPSG::4326&BBOX=42.71,2.90,42.75,2.96,urn:ogc:def:crs:EPSG::4326&OUTPUTFORMAT=application/json;%20subtype=geojson;%20charset=utf-8
```

Périmètre du TRI (200, 366 Ko, renvoie Perpignan et Narbonne) : même forme avec `TYPENAMES=ms:LIMITETRI_FXX` et `BBOX=42.3,1.7,43.0,3.3`.

Tout le TRI, sans rectangle : remplacer `BBOX` par le filtre suivant, encodé pour l'URL.

```xml
<fes:Filter xmlns:fes="http://www.opengis.net/fes/2.0"><fes:PropertyIsEqualTo><fes:ValueReference>id_tri</fes:ValueReference><fes:Literal>FRD_TRI_PERPIGNAN</fes:Literal></fes:PropertyIsEqualTo></fes:Filter>
```

`OUTPUTFORMAT=text/csv` donne les attributs sans la géométrie, pour compter ou contrôler à peu de frais.

**Noms des couches.** `ALEA_SYNT_<type>_<scénario>_FXX` et `ISO_HT_<type>_<scénario>_FXX`.
- Type : `01` débordement, `02` ruissellement (vide dans le 66), `03` submersion marine.
- Scénario : `01FOR` fréquent, `02MOY` moyen, `03MCC` moyen avec changement climatique (mer seulement dans le 66), `04FAI` rare.

**Attributs.**
- `ALEA_SYNT` : `id, id_s_inond, typ_inond, typ_inond2, scenario, datentree, datsortie, cours_deau, est_ref, id_tri`
- `ISO_HT` : les mêmes, plus `id_zone, ht_min, ht_max`
- `est_ref` vaut vrai pour les cartes validées par le préfet. `datentree` est la date d'entrée dans le SIG, pas la date de l'étude. Définitions : [standard COVADIS](https://cnig.gouv.fr/IMG/pdf/covadis_standard_di_v2-0_cle542659.pdf).

**Nombre d'entités dans le TRI de Perpignan** (filtre `id_tri`, pages triées, fin de liste contrôlée sur les 14 couches) :

| | fréquent | moyen | moyen + climat | rare |
|---|---|---|---|---|
| Emprise, débordement | 4 572 | 2 951 | 0 | 889 |
| Emprise, mer | 1 442 | 1 620 | 1 008 | 808 |
| Hauteurs, débordement | 26 619 | 51 273 | 0 | 43 071 |
| Hauteurs, mer | 5 092 | 8 620 | 9 694 | 11 194 |

**Pièges constatés pendant les essais.**
- 500 entités au plus par réponse. `numberMatched` est absent ou plafonné à 500 : il ne donne jamais le vrai total.
- Avec un `BBOX`, une page peut contenir moins de 500 entités alors qu'il en reste (498 ou 499 sur Bompas, avec plusieurs pages derrière). Il faut avancer `STARTINDEX` de 500 en 500 jusqu'à une réponse vide, et ne pas s'arrêter à la première page incomplète. Au-delà de la fin, le GeoJSON renvoie un corps vide et le CSV un texte d'erreur.
- Le Lambert-93 demandé directement perd des objets : réponse vide sur `ALEA_SYNT`, 2 objets manquants sur 498 dans la page testée de `ISO_HT`. En WGS84, rien ne manque.
- Sans `SORTBY=id`, l'ordre change d'une page à l'autre. Sur les hauteurs du scénario fréquent, seulement 21 301 entités distinctes sur 26 619 sont revenues.
- Une réponse vide peut arriver avec un code 200. Il faut contrôler la taille, pas seulement le code.
- `ht_max = 9999` signifie « pas de borne haute ». `datsortie = 1899-12-30` signifie « pas de date ».
- Plusieurs générations sont superposées. Au scénario moyen : Têt du 30/06/2014 et du 30/11/2021, Tech du 11/03/2014 et du 30/06/2014. Garder la date `datentree` la plus récente **par cours d'eau et par scénario**. Contrôle fait sur ce scénario : l'ancienne génération n'ajoute que 0,17 km² sur la Têt et 0,15 km² sur le Tech, donc ce tri ne fait presque rien perdre.
- Le site annonce des fermetures du 24 au 27 décembre et du 31 décembre au 3 janvier. Un outil présenté à une mairie doit donc avoir sa copie locale datée.

### 2.3 AZI et PPRI : requêtes qui marchent

AZI (rectangle xmin, ymin, xmax, ymax en Lambert-93 ; ici la zone de Canohès). CORS accepté. Les formats CSV et SHAPE sont refusés (400).

```
https://datacarto.picto-occitanie.fr/wfs?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&TYPENAMES=r_azi_unite_hydrogeomorpho_s_r76&BBOX=684000,6171000,690000,6176000,urn:ogc:def:crs:EPSG::2154&COUNT=1000&STARTINDEX=0&SRSNAME=urn:ogc:def:crs:EPSG::2154&OUTPUTFORMAT=geojson
```

- Attributs utiles : `t_type_uh` (lit mineur, moyen, majeur, majeur exceptionnel), `n_etude`, `d_produc`, `echelle_va`.
- Autres couches testées (200) : `r_azi_zone_inond_pot_s_r76` (cônes, ruissellement, zones incertaines), `r_azi_donnees_histo_crues_p_r76`, `r_azi_plus_hautes_eaux_connues_p_r76`, `r_azi_limites_crues_histo_l_r76`. Dans ces couches, `-99` signifie « pas de valeur ».

PPRI, enveloppes du 66. CORS accepté.

```
https://data.geopf.fr/wfs/ows?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&TYPENAMES=wfs_sup:assiette_sup_s&CQL_FILTER=partition='130009095_SUP_66_PM1'&count=1000&outputFormat=application/json&srsName=EPSG:2154
```

Ne pas filtrer avec `LIKE '%_66%'` : le tiret bas est un joker et ramène d'autres départements (119 objets au lieu de 94). La réponse contient aussi des plans incendie de forêt.

PPRI, procédures par commune (JSON) :

```
https://www.georisques.gouv.fr/api/v1/gaspar/pprn?codeInsee=66136&page_size=20
https://www.georisques.gouv.fr/api/v1/gaspar/azi?code_insee=66136
```

- La couche WFS `ms:PPRN_COMMUNE_RISQINOND_APPROUV` contient aussi les plans séisme, mouvement de terrain et feu malgré son nom. Garder `num_risque` 11 et 117.
- Les plans sont dans le champ `content` de la réponse `pprn`. Perpignan en a deux : l'ancien (approbation de 2000) et le nouveau.
- `/gaspar/tri` et `/tri_zonage` répondent 200 mais 0 résultat à Perpignan et à Canet : inutilisables.
- L'API v2 répond 401 et demande une inscription. Elle n'a pas été testée.

### 2.4 Cartes officielles en PDF, plus récentes que les fichiers SIG

- **TRI cycle 3.** Quatre fichiers ouverts (200) sur `https://www.auvergne-rhone-alpes.developpement-durable.gouv.fr/IMG/pdf/` : `atlas_ce_tet_scenario_frequent.pdf`, `atlas_ce_tet_scenario_moyen.pdf`, `atlas_ce_tet_scenario_extreme.pdf`, `atlas_ce_agly_scenario_moyen.pdf`. Le bureau du comité de bassin a donné un avis favorable le [14/11/2025](https://www.eaurmc.fr/upload/docs/application/pdf/2025-12/delib-bureau-cbrm-2025-11-14.pdf). L'arrêté d'approbation et les fichiers SIG n'ont pas été trouvés.
- **PPRI Canohès du 27/06/2025** : [rapport](https://www.pyrenees-orientales.gouv.fr/contenu/telechargement/45060/348525/file/01-Rapport_Presentation_PPR_MAA_Canohes_27juin2025.pdf), [aléas](https://www.pyrenees-orientales.gouv.fr/contenu/telechargement/45065/348550/file/ANX-Aleas_PPR_MAA_Canohes_27juin2025.pdf), [cotes maximales](https://www.pyrenees-orientales.gouv.fr/contenu/telechargement/45064/348545/file/04-Cotes_max_PPR_MAA_Canohes_27juin2025.pdf).
- **PPRI Perpignan du 13/10/2025** : [rapport](https://www.pyrenees-orientales.gouv.fr/contenu/telechargement/45969/355198/file/01-Rapport_Presentation_PPR_MAA_Perpignan_13oct2025.pdf).

PPRI en **application anticipée** d'après GASPAR. Ils sont opposables par anticipation et pas encore approuvés :
Canet-en-Roussillon (19/01/2023), Saint-Cyprien (09/12/2024), Thuir (23/05/2025), Corbère (03/06/2025), Ponteilla (12/06/2025), Canohès (27/06/2025), Llupia (03/07/2025), Bompas et Sainte-Marie-la-Mer (09/10/2025), Perpignan (13/10/2025), Torreilles (14/10/2025), Elne (27/10/2025), Toulouges (03/11/2025), Saint-Laurent-de-la-Salanque (17/11/2025), Le Soler (21/11/2025), Claira (28/11/2025), Corbère-les-Cabanes (01/12/2025), Saint-Féliu-d'Amont (04/12/2025), Saint-Féliu-d'Avall (09/12/2025), Pia, Espira-de-l'Agly, Peyrestortes et Saint-Hippolyte (10/12/2025), Villelongue-de-la-Salanque (05/02/2026), Rivesaltes (16/03/2026). Saint-Cyprien et Elne, oubliées dans la première version, ont été ajoutées au contrôle : leur numéro GASPAR date de 2004, mais le champ `dat_appli_ant` de la couche `PPRN_COMMUNE_RISQINOND_APPROUV` est bien rempli.

L'enquête publique de Perpignan est datée du 19/10 au 18/11/2026. Le statut peut changer vite : relire GASPAR avant chaque présentation.

## 3. Méthode et valeurs

### 3.1 Ce que représentent les scénarios du TRI

Source : [rapport du TRI, 2014](https://www.rhone-mediterranee.eaufrance.fr/sites/sierm/files/content/2018-08/TRI_PERPIGNAN_RAPPORT.pdf). Les cartes de la Têt diffusées aujourd'hui datent de 2021. Leur rapport n'a pas été trouvé ; les débits de la Têt ci-dessous sont donc ceux de 2014.

| Cours d'eau | Fréquent | Moyen | Rare | Modèle et terrain |
|---|---|---|---|---|
| Têt | 30 ans | crue de 1940, 3 600 m³/s, environ 300 ans | 4 400 m³/s en amont de Perpignan | casiers (moyenne vallée) ; 1D et 2D à maille 25 m (aval) ; LiDAR 2011 et 2013 |
| Agly | 1 440 m³/s (30 ans) | 2 300 m³/s (100 ans) | 4 140 m³/s | 1D et 2D ; terrain à 2 m |
| Tech | 2 300 m³/s (30 ans) | crue de 1940, 3 600 m³/s, environ 160 ans | 5 000 m³/s | 2D ; photogrammétrie au 1/5 000 |
| Réart | 25 ans | crue de 1992, 930 à 1 100 m³/s, environ 500 ans | 1 055 m³/s | modèle MIKE |

Le scénario « moyen » n'est donc pas toujours une crue centennale. L'interface doit afficher le vrai événement par cours d'eau. Sur le Réart, le scénario moyen (1992) et le scénario rare ont presque le même débit.

Les cartes prennent en chaque point le maximum de plusieurs calculs, avec et sans défaillance d'ouvrage. Elles ne montrent pas une crue unique à un instant donné.

**Submersion marine.** Un niveau de mer fixe est projeté sur le terrain Litto3D à 1 m : `hauteur = niveau de mer − altitude du sol`. Niveaux en m NGF : moyen 2,00 ; moyen avec changement climatique 2,40 ; rare 2,80. L'erreur moyenne quadratique (EMQ) du terrain est de 30 cm (15 cm en terrain dégagé).

**Corrigé au contrôle : le scénario fréquent ne suit pas cette règle.** Le rapport (p. 62 à 64) y utilise deux casiers. Derrière le premier obstacle, le niveau est de 1,30 m. Sur le front de mer, c'est un niveau « dynamique » de 2,60 à 3 m, jusqu'à 3,50 m par endroits. Le résultat est ensuite retouché « à dire d'expert ». On ne peut donc pas le refaire avec une simple soustraction. Le WFS va dans ce sens : ce scénario compte 130 polygones « 2 m et plus », qu'un niveau de 1,30 m ne peut pas donner sur un sol au-dessus de zéro.

Autre réserve : ces niveaux viennent du rapport de 2014, alors que les cartes de mer diffusées datent de 2019 et n'ont pas les mêmes classes (4 au lieu de 3). Que les niveaux soient restés les mêmes en 2019 est **non vérifié**. Enfin, le rapport écrit que les plages, plus hautes que le niveau projeté, sortent « non inondées » alors qu'elles sont exposées aux vagues.

Pour les scénarios moyen et rare, le rapport qualifie la méthode d'« a priori majorante dans les secteurs les plus éloignés du rivage ».

### 3.2 Classes de hauteur réellement présentes

| Carte | Classes (m) |
|---|---|
| Agly et Réart 2014 | 0–0,5 ; 0,5–1 ; 1–1,5 ; 1,5–2 ; 2 et plus |
| Têt 2021, Tech 2021 (rare) et 11/03/2014, mer 2019 | 0–0,5 ; 0,5–1 ; 1–2 ; 2 et plus |
| Tech moyen du 30/06/2014, Têt fréquent et moyen de 2014 | la dernière classe est « 1,5 et plus » |

Pour une légende commune, fusionner 1–1,5 et 1,5–2 en 1–2. Un objet « 1,5 et plus » garde son libellé. Sur le Tech au scénario moyen, le lot de mars 2014 a des classes plus lisibles (jusqu'à « 2 et plus ») pour une emprise presque identique ; le choix entre les deux lots est à demander à la DREAL.

### 3.3 Passage en 3D

1. Charger `ISO_HT` pour la commune, garder la génération la plus récente par cours d'eau, découper au contour communal.
2. Colorer le terrain par classe. Pour une hauteur visible, dessiner une fourchette, avec une nappe basse à `sol + ht_min` et une nappe haute à `sol + ht_max`, ou une étiquette « entre 0,5 et 1 m ».
3. Pour la dernière classe, écrire « 2 m et plus » sans inventer de borne haute.
4. Ne pas lisser les marches entre classes en une surface continue. L'eau aurait l'air calculée au centimètre alors que la source ne donne que des tranches.
5. Hors TRI, dessiner l'AZI comme une limite au sol, sans volume d'eau.

### 3.4 Grille d'aléa des PPRI récents

Relevée sur le tableau 2, page 38 du rapport de Perpignan, contrôlé en image et relu au contrôle. La grille de hauteur est la même page 31 du rapport de Canohès, **mais pas le seuil de montée de l'eau** (voir ci-dessous).

| Hauteur | Dynamique lente | Moyenne | Rapide |
|---|---|---|---|
| moins de 0,3 m | faible | modéré | modéré |
| 0,3 à 0,5 m | faible | modéré | fort |
| 0,5 à 1 m | modéré | modéré | fort |
| 1 à 2 m | fort | fort | très fort |
| plus de 2 m | très fort | très fort | très fort |

- Vitesse de l'eau : lente sous 0,2 m/s, moyenne de 0,2 à 0,5, rapide à partir de 0,5.
- Montée de l'eau, Perpignan : lente sous 2 cm/h, moyenne de 2 à 20, rapide à partir de 20. **Canohès : lente sous 1 cm/h, moyenne de 1 à 20, rapide à partir de 20** (corrigé au contrôle). Les deux rapports citent pourtant la même doctrine régionale de juin 2021, non ouverte ici : prendre le seuil du plan de la commune et signaler l'écart à la DDTM.
- On retient la plus défavorable des deux.

Le TRI ne donne ni vitesse ni montée. Cette grille ne peut donc **pas** lui être appliquée. Elle sert avec un PPRI ou avec un modèle hydraulique propre.

Paramètres publiés du modèle de Perpignan, utiles pour caler le nôtre : TELEMAC-2D, 230 km², mailles de 1 à 25 m (10 m en ville), LiDAR 2021. Rugosité de Strickler : urbain dense 5, urbain moyen 10, industriel 15, agricole 20, axes routiers 50, lit de la Têt 15 à 30. Canohès : centennale de référence, calage sur 1992, 1999 et 2014, bâtiments traités comme des obstacles, vignes et terres 25, urbain 15. Ces deux études ne retiennent pas les mêmes valeurs en ville : prévoir un test de sensibilité.

### 3.5 Surfaces et communes (calcul de l'étude)

Dernière génération de cartes, superpositions fusionnées, en km² :

| | Têt | Agly | Tech | Réart | Débordement total | Mer |
|---|---|---|---|---|---|---|
| Fréquent | 35,6 | 62,8 | 61,0 | 3,2 | 156,2 | 20,2 |
| Moyen | 88,8 | 67,0 | 70,7 | 16,6 | 219,8 | 39,8 (53,4 avec climat) |
| Rare | 99,3 | 71,6 | 77,6 | 18,3 | 240,4 | 64,5 |

Le total est inférieur à la somme parce que des zones sont inondables par deux cours d'eau.

Communes touchées au scénario moyen, en hectares, plus de 1 ha :
- **Têt (19)** : Torreilles 1 600, Perpignan 1 272, Sainte-Marie-la-Mer 1 009, Villelongue-de-la-Salanque 714, Canet 603, Bompas 548, Claira 355, Pézilla-la-Rivière 282, Ille-sur-Têt 228, Saint-Estève 213, Pia 205, Baho 198, Corneilla-la-Rivière 189, Le Soler 186, Millas 172, Néfiach 99, Saint-Féliu-d'Avall 68, Saint-Féliu-d'Amont 44, Villeneuve-la-Rivière 42.
- **Agly (10)** : Torreilles 1 623, Claira 1 197, Saint-Laurent-de-la-Salanque 1 143, Saint-Hippolyte 813, Pia 734, Rivesaltes 600, Le Barcarès 481, Espira-de-l'Agly 68, Bompas 26, Sainte-Marie-la-Mer 4.
- **Tech (15)** : Argelès-sur-Mer 1 574, Canet 1 356, Elne 1 309, Saint-Cyprien 1 110, Palau-del-Vidre 378, Ortaffa 265, Latour-Bas-Elne 256, Saint-Nazaire 219, Brouilla 158, Saint-André 125, Villelongue-dels-Monts 119, Banyuls-dels-Aspres 71, Saint-Génis-des-Fontaines 37, Montesquieu-des-Albères 37, Tresserre 11.
- **Réart (12)** : Saint-Nazaire 387, Théza 287, Alénya 264, Saleilles 192, Canet 162, Villeneuve-de-la-Raho 132, Pollestres 123, Perpignan 52, Corneilla-del-Vercol 35, Saint-Cyprien 15, Ponteilla 4, Bages 3.
- **Mer (14)** : Canet 848, Le Barcarès 759, Saint-Laurent-de-la-Salanque 499, Saint-Hippolyte 479, Saint-Cyprien 390, Torreilles 373, Saint-Nazaire 187, Sainte-Marie-la-Mer 128, Argelès-sur-Mer 103, Alénya 24, Salses-le-Château 21, Elne 20, Port-Vendres 7, Collioure 3.

Les étangs et les lits des cours d'eau peuvent être compris dans ces surfaces. Ce ne sont pas des surfaces de terrain bâti.

AZI : 437,5 km² de lits dans le 66, dont lit majeur 325,3 et lit majeur exceptionnel 53,3. Sans lit cartographié de plus de 1 ha : Arboussols, Caudiès-de-Conflent, Coustouges, Dorres, Égat, Jujols, L'Albère, Nahuja, Saint-Jean-Lasseille, Sainte-Léocadie, Tarerach, Targasonne, Taulis.

Population dans les zones, chiffres du rapport de 2014 : débordement 31 683 (fréquent), 79 804 (moyen), 99 254 (rare) ; mer 1 078, 6 643, 13 831 avec climat, 19 922 (rare). Ces chiffres n'ont pas été refaits avec les cartes de 2021.

## 4. Cas de validation

### 4.1 Comparaison faite pour cette étude

Emprise TRI « moyenne » comparée aux relevés historiques de l'AZI :

| Test | Résultat |
|---|---|
| Limite relevée de 1940 sur le Tech (93 km comparés) et bord de l'emprise TRI | écart médian 56 m ; 75 % des points à moins de 191 m ; 90 % à moins de 712 m |
| Limite relevée de 1992 sur le Réart (22 km comparés) et bord de l'emprise TRI | écart médian 27 m ; 75 % à moins de 62 m ; 90 % à moins de 127 m |
| Points de crue de 1940, secteur du Tech | 40 sur 41 dans la zone ou à moins de 50 m |
| Points de crue de 1992, secteur du Réart | 41 sur 47 |
| Points de crue de 1940, secteur de la Têt | 23 sur 52 seulement |

Lecture prudente :
- Sur la Têt, les points hors zone se trouvent surtout à Millas, Ille-sur-Têt et Saint-Féliu-d'Amont. Le rapport du TRI reconnaît que les affluents, comme le Boulès, ne sont pas cartographiés. C'est l'explication la plus probable, sans preuve point par point.
- Les modèles ont pu être réglés sur ces mêmes crues. Ce test mesure une cohérence, il ne prouve pas l'exactitude des cartes.
- Il porte sur l'emprise. Aucune hauteur n'a été contrôlée.

### 4.2 À faire ensuite

1. Comparer les classes de hauteur du TRI aux repères de crues nivelés (voir `crues-historiques.md`).
2. Pour notre modèle : rejouer le scénario moyen du Réart à Théza et Saint-Nazaire, puis mesurer le recouvrement avec le TRI, `aire commune / aire totale`, et la part de surface dans la bonne classe.
3. À Canohès : comparer aux cotes maximales du PPRI, à condition d'obtenir le SIG. Un relevé à la main sur le PDF peut servir pour 10 à 20 points.
4. Submersion : recalculer `niveau − sol` pour les scénarios moyen, moyen avec climat et rare seulement (corrigé au contrôle : le scénario fréquent suit une autre méthode, § 3.1). L'écart avec les classes du WFS doit rester de l'ordre de l'erreur du terrain ; sinon, soupçonner d'abord un changement de niveau entre 2014 et 2019.

## 5. Limites, et ce qu'il ne faut pas affirmer

### Avertissements officiels à afficher

- Rapport du TRI : « cette cartographie du TRI n'a pas vocation à se substituer aux cartes d'aléa des PPRI (lorsqu'elles existent sur le TRI), les fonctions et la signification sur le plan réglementaire n'étant pas les mêmes ».
- Même rapport : « Son échelle de validité est le 1 / 25 000e ».
- [Page du bassin sur les cartes de 2019](https://www.rhone-mediterranee.eaufrance.fr/planification-de-bassinrisques-dinondationcartographie-des-tri/cartographie-des-tri-de-2019) : « Il s'agit de cartographies partielles, réalisées en l'état des connaissances et ne prenant pas en compte tous les cours d'eau ».

Texte proposé pour l'outil (rédaction de l'étude) : « Carte d'information au 1/25 000, partielle. Elle ne remplace pas le plan de prévention des risques de la commune et ne renseigne pas sur une parcelle ou un bâtiment. L'absence de couleur ne signifie pas l'absence de risque. Source : TRI Perpignan/Saint-Cyprien, Géorisques, données de [date], copiées le [date]. »

### Limites de fond

- Au 1/25 000, 1 mm sur la carte fait 25 m au sol. Les coordonnées ont plus de décimales que la donnée n'a de précision.
- Le TRI ignore les affluents, les confluences dans leur ensemble et le ruissellement.
- Environ 175 communes n'ont aucune hauteur d'eau officielle en fichier SIG ouvert : Vallespir, Conflent, Cerdagne, Capcir, Fenouillèdes et une grande partie des Aspres.
- Les limites de l'AZI « ne sont pas liées à des périodes précises de retour de crue » ([notice de 2008](https://www.occitanie.developpement-durable.gouv.fr/IMG/pdf/ADZI_66_cle2c9e68.pdf)). Elles peuvent être nettes ou imprécises selon le relief. Les études datent de 2005 et 2008, donc avant certains aménagements.
- Deux cartes officielles peuvent se contredire au même endroit. Le [vade-mecum de l'association des maires](https://amf66.fr/wp-content/uploads/2021/10/Vademecum_PGRI-AMF66.pdf) donne un terrain de Torreilles classé à moins de 0,5 m (PPRI 2009), entre 0,5 et 1 m (TRI 2014), puis en aléa très fort (2019). Afficher la source et la date de chaque couche.

### À ne pas affirmer

- « Votre maison est inondable » ou « n'est pas inondable ».
- « Crue centennale » pour tous les scénarios moyens.
- « 1,37 m d'eau ici » à partir du TRI.
- « Voici l'heure d'arrivée de l'eau » : aucune de ces cartes ne contient le temps.
- « Pas de zone, donc pas de risque », en particulier à Canohès.
- « PPRI approuvé » pour un plan en application anticipée.
- « Conforme au PPRI » ou « validé par l'État » pour une simulation de l'outil.
- « Submersion » et « débordement » additionnés : les cartes sont séparées.

Les rapports publics décrivent des hypothèses de défaillance d'ouvrages. Cette note ne les reprend pas et l'outil ne doit pas les localiser.

## 6. Cas d'usage

1. **Exercice communal.** Préparer le plan communal de sauvegarde avec le scénario rare : une [FAQ de bassin](https://www.rhone-mediterranee.eaufrance.fr/sites/sierm/files/content/2019-01/FAQ_CartoDI_RhMedmai2014_1.pdf) destine d'abord ce scénario à la gestion de crise. Utile dans les communes de plaine couvertes par le TRI.
2. **Réunion publique.** Comparer en 3D les scénarios fréquent, moyen et rare, ou la mer avec et sans changement climatique, en classes de hauteur.
3. **Contrôle de notre simulateur.** Afficher l'emprise officielle par-dessus notre calcul et publier l'écart.
4. **Repérage des manques.** Montrer à une commune les documents qui existent, leur date et ce qui manque, puis demander les fichiers SIG des PPRI à la DDTM 66. C'est la première démarche à faire pour Canohès et Perpignan. Elle n'a pas été lancée.

## 7. Sources

Ouvertes le 29/12/2026, sauf mention contraire.

**Données**
- Géorisques, services WFS et WMS : https://www.georisques.gouv.fr/services
- Géorisques, zonages inondation, rapportage 2020 : https://www.georisques.gouv.fr/donnees/bases-de-donnees/zonages-inondation-rapportage-2020
- Géorisques, mentions légales et licence : https://www.georisques.gouv.fr/mentions-legales
- Picto-Occitanie, WFS : https://datacarto.picto-occitanie.fr/wfs ; fiche AZI : https://www.data.gouv.fr/datasets/6a4b7fa01d7ecb5a4eb55b32
- Géoplateforme IGN, WFS : https://data.geopf.fr/wfs/ows ; servitudes PM1 du 66 : https://www.data.gouv.fr/datasets/67377fa07f498b4211c25368
- EAIP Rhône-Méditerranée : https://www.data.gouv.fr/datasets/enveloppes-approchees-dinondations-potentielles-du-bassin-rhone-mediterranee
- Contours communaux : https://geo.api.gouv.fr

**Documents**
- Rapport du TRI Perpignan/Saint-Cyprien, 2014 : https://www.rhone-mediterranee.eaufrance.fr/sites/sierm/files/content/2018-08/TRI_PERPIGNAN_RAPPORT.pdf
- Cartes du TRI par cours d'eau : https://www.rhone-mediterranee.eaufrance.fr/cartographie-des-risques-dinondations-du-tri-de-perpignansaint-cyprien
- Rapport de bassin sur les TRI, 2024 : https://www.rhone-mediterranee.eaufrance.fr/sites/sierm/files/content/2024-11/4-2_RAP_TRI_2024.pdf
- FAQ sur la cartographie, mai 2014 : https://www.rhone-mediterranee.eaufrance.fr/sites/sierm/files/content/2019-01/FAQ_CartoDI_RhMedmai2014_1.pdf
- Standard COVADIS Directive inondation v2 : https://cnig.gouv.fr/IMG/pdf/covadis_standard_di_v2-0_cle542659.pdf
- Atlas départemental des zones inondables des Pyrénées-Orientales, note de présentation, DIREN Languedoc-Roussillon, juillet 2008 : https://www.occitanie.developpement-durable.gouv.fr/IMG/pdf/ADZI_66_cle2c9e68.pdf
- Rapports PPRI de Canohès et de Perpignan, DDTM 66, 2025 : liens au § 2.4
- Vade-mecum PGRI, association des maires du 66 : https://amf66.fr/wp-content/uploads/2021/10/Vademecum_PGRI-AMF66.pdf

**Refait au contrôle (29/12/2026)** : requêtes du § 2.2 et du § 2.3 (200), comptages de 6 couches sur 14 (identiques), surfaces du scénario moyen par cours d'eau et total de 219,8 km² (identiques), AZI de Canohès 88,7 ha (identique), débits et populations du rapport de 2014, grille d'aléa, rugosités. Le ZIP du TRI échoue toujours. Non refaits : surfaces des scénarios fréquent et rare, listes de communes en hectares, comparaison du § 4.1.

**Non vérifié**
- Niveaux marins des cartes de 2019 (ceux du § 3.1 viennent du rapport de 2014).
- Contenu du ZIP SIG du TRI.
- Rapport technique des cartes de la Têt de 2021 ; arrêté et SIG du cycle 3.
- Texte de l'arrêté du 5 juillet 2019 sur les PPRI (Légifrance répond 403). La grille du § 3.4 vient des rapports de la DDTM.
- Méthode complète des EAIP.
- Carte de zonage réglementaire de Canohès (le site de la préfecture coupait les connexions au moment du test).
