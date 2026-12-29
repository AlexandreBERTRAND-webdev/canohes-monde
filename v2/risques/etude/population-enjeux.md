# Population et enjeux des Pyrénées-Orientales : combien de personnes, de logements et d'établissements dans une zone

Étude du 29/12/2026, relue le même jour par un contradicteur : les changements portent la mention « corrigé au contrôle » ou « ajouté au contrôle ». Les accès marqués d'un code HTTP ont été interrogés ce jour-là depuis le serveur, sans compte. « Notre calcul » : chiffre produit ici à partir des données citées, à refaire avant toute publication. « Non vérifié » : source pas ouverte. Le quota de recherche web était épuisé : tout vient de sources ouvertes directement, donc une base utile a pu nous échapper.

## 1. Verdict de faisabilité

**Habitants permanents dans une zone : faisable et crédible, à condition de changer la répartition actuelle.** L'État a compté la population des zones inondables de Perpignan avec une méthode publiée : carreaux INSEE de 200 m, répartis sur le bâti, puis recalés sur la population de la commune. Refaite ici avec des données ouvertes, elle redonne le total officiel de la crue rare (98 857 habitants contre 99 254) et ceux de trois scénarios marins sur quatre à moins de 2 % près (§ 4). C'est la preuve qu'on reproduit la méthode de l'État, pas que le chiffre est exact.

**Logements : faisable**, après correction des trous de la BD TOPO.

**Population d'été : partiel.** On sait calculer une capacité théorique par commune. La présence réelle un jour donné n'est pas connue.

**Écoles, crèches, maisons de retraite, campings : faisable pour le compte, partiel pour la position.** Les bases sont ouvertes, avec des effectifs ou des places, mais une partie des points est mal placée.

**ERP : non.** Aucune liste ouverte et complète n'a été trouvée.

**Compte bâtiment par bâtiment ou par adresse : non crédible, et à ne pas afficher.**

### À corriger dans l'outil actuel

`prepare/grille.py` partage la population de la commune entre tous les logements de la BD TOPO. Trois défauts mesurés :

1. **Six communes tombent à zéro habitant** : Arles-sur-Tech, La Bastide, Montbolo, Saint-Marsal, Taillet et Taulis, soit 3 304 habitants. La BD TOPO n'y porte aucun logement. À Reynès, les 1 193 habitants se retrouvent dans un seul bâtiment.
2. **Les résidences secondaires reçoivent des habitants permanents.** Elles sont 100 520 sur 368 673 logements (27 %). Résultat : 20 % des habitants du département sont mal placés à l'échelle de 200 m, 34 % à Argelès, 35 % au Barcarès, 28 % à Canet. Les fronts de mer sont surestimés.
3. La population utilisée est celle de 2023 (496 855). Celle de 2025 est parue en décembre 2026 : 503 765.

## 2. Données

### 2.1 Population et logements

| Nom | Producteur | Accès exact | Format, taille | Résolution | Couverture 66, date | Licence | Test du 29/12/2026 |
|---|---|---|---|---|---|---|---|
| **Carreaux Filosofi 2021** (habitants, ménages, âge, maison ou appartement, époque) | INSEE | `https://www.insee.fr/fr/statistiques/fichier/8735162/Filosofi2021_carreaux_200m_csv.zip` ; page `https://www.insee.fr/fr/statistiques/8735162` | CSV zippé, 91,6 Mo (468 Mo dépliés) ; GPKG 179 Mo | 200 m | 10 890 carreaux habités, 471 562 personnes (corrigé au contrôle : 10 885 et 471 518 ne comptaient que les carreaux dont la première commune citée est dans le 66) ; paru le 12/02/2026 | Licence Ouverte 2.0 | 200 ; lu en entier (2 298 582 carreaux en métropole, 2 324 577 avec la Martinique et La Réunion). Au contrôle, le serveur a aussi répondu 500 puis coupé la connexion, et il refuse la lecture partielle : garder une copie datée |
| Idem, en service | IGN | `https://data.geopf.fr/wfs/ows`, couche `INSEE.FILOSOFI.INDICATORS:carreaux_200m` | WFS, GeoJSON | 200 m | continu | à confirmer | 200, mais **millésime plus ancien** : valeurs différentes du fichier 2021. La couche `IGNF_CARTO-SP_CARREAU-200m:indicateurs` est en 2021, intitulée « tests » : ne pas en dépendre |
| **Populations de référence 2025** | INSEE | `https://api.insee.fr/melodi/file/DS_POPULATIONS_REFERENCE/DS_POPULATIONS_REFERENCE_2025_CSV_FR` | CSV zippé, 0,9 Mo | commune | 226 communes ; 503 765 habitants | Licence Ouverte 2.0 | 200 ; lu |
| **Logements 2023** (principaux, secondaires, vacants, époque) | INSEE, recensement | `https://api.insee.fr/melodi/data/DS_RP_LOGEMENT_PRINC?GEO=COM-66038&TIME_PERIOD=2023` (plusieurs `GEO=` acceptés) ; fichier `.../melodi/file/DS_RP_LOGEMENT_PRINC/DS_RP_LOGEMENT_PRINC_2023_CSV_FR` | JSON ; CSV 98 Mo | commune ; IRIS dans `DS_RP_LOGEMENT_PRINC_IRIS` | 226 communes | Licence Ouverte 2.0 | 200 ; 226 communes lues en 10 appels, 25 communes par appel |
| **BD TOPO, bâtiments** (logements, étages, usage) | IGN | `https://data.geopf.fr/wfs/ows`, couche `BDTOPO_V3:batiment` | WFS, GeoJSON | bâtiment | 431 986 bâtiments ; **309 361 logements, soit 84 % du total INSEE** | Licence Ouverte 2.0 | 200 ; emprise en `EPSG:2154` |
| **BDNB** (secours là où la BD TOPO est vide) | CSTB | `https://api.bdnb.io/v1/bdnb/donnees/batiment_groupe_complet?code_commune_insee=eq.66009&nb_log=gt.0` | JSON ; fichiers du 66 dans la note `seisme-bati` | groupe de bâtiments | Arles-sur-Tech 1 354 groupes avec logements, Reynès 716 | Licence Ouverte 2.0 (d'après la note `seisme-bati`) | 206 |
| **Contours IRIS** | IGN, INSEE | `https://data.geopf.fr/wfs/ows`, couche `STATISTICALUNITS.IRIS:contours_iris` | WFS | quartier | Perpignan : 47 IRIS | à confirmer | 200 |

Époque de construction : voir la note `seisme-bati` (§ 2.2), même source INSEE.

### 2.2 Population de passage

| Nom | Producteur | Accès exact | Format, taille | Résolution | Couverture 66, date | Licence | Test du 29/12/2026 |
|---|---|---|---|---|---|---|---|
| **Capacités d'hébergement touristique** | INSEE | `https://api.insee.fr/melodi/file/DS_TOUR_CAP/DS_TOUR_CAP_2026_CSV_FR` | CSV zippé, 7,3 Mo (131 Mo dépliés) | commune | 2026 : 5 883 chambres d'hôtel (185 hôtels), 32 634 emplacements dans 173 campings, dont 27 459 de passage, 20 574 lits en résidences, villages et auberges | Licence Ouverte 2.0 | 200 ; lu |
| **Fréquentation** (nuitées) | INSEE | `https://api.insee.fr/melodi/data/DS_TOUR_FREQ?GEO=DEP-66` | JSON | département | hôtels par mois jusqu'à octobre 2026 ; campings : un total par saison | Licence Ouverte 2.0 | 200 ; lu |

### 2.3 Établissements

| Nom | Producteur | Accès exact | Format, taille | Contenu pour le 66 | Licence | Test du 29/12/2026 |
|---|---|---|---|---|---|---|
| **Équipements géolocalisés, BPE 2025** | INSEE | `https://www.insee.fr/fr/statistiques/fichier/8217525/BPE25.zip` | CSV zippé, 137 Mo (1,5 Go déplié) | 72 crèches et 2 204 places ; 66 hébergements de personnes âgées et 4 840 places ; 179 campings ; 20 cinémas et 9 112 fauteuils ; 100 salles multisports | Licence Ouverte 2.0 | 200 ; lu en mémoire |
| **Annuaire de l'éducation** | Éducation nationale | `https://data.education.gouv.fr/api/explore/v2.1/catalog/datasets/fr-en-annuaire-education/exports/json?where=code_departement%3D%22066%22` | JSON, 0,9 Mo | 429 établissements ouverts, un seul sans coordonnées ; effectifs non fournis | Licence Ouverte 2.0 | 200 ; lu |
| **Effectifs d'élèves** | Éducation nationale | même API, jeux `fr-en-ecoles-effectifs-nb_classes`, `fr-en-college-effectifs-niveau-sexe-lv`, `fr-en-lycee_gt-effectifs-niveau-sexe-lv`, `fr-en-lycee_pro-effectifs-niveau-sexe-lv` | JSON | rentrée 2025 : 80 420 élèves dans 356 établissements ; tous se retrouvent dans l'annuaire par leur code | Licence Ouverte 2.0 | 200 ; lus |
| **FINESS, version Atlasanté** (hôpitaux, EHPAD, handicap) | Atlasanté, agences régionales de santé | `https://www.data.gouv.fr/api/1/datasets/r/796dfff7-cf54-493a-a0a7-ba3c2024c6f3` | CSV, 244 Mo | 752 établissements en activité ; 52 EHPAD, 4 376 places ; 138 lieux avec hébergement, 7 038 places ; extraction du 04/05/2026 | Licence Ouverte | 200 ; lu au fil de l'eau |
| **FINESS, nouveau format officiel** | Agence du Numérique en Santé | `https://www.data.gouv.fr/api/1/datasets/r/cd493959-fb03-41e5-9347-0edd14dfbc22` | JSON compressé, 52 Mo (769 Mo déplié), quotidien | non dépouillé | Licence Ouverte 2.0 | 200 ; structure lue |
| **Sirene, API de recherche** | État | `https://recherche-entreprises.api.gouv.fr/search?departement=66&activite_principale=55.30Z&etat_administratif=A` | JSON | campings 195, crèches 194, EHPAD 28 (entreprises, pas lieux) | non vérifiée | 200, sans clé |
| **Sirene, fichiers** | INSEE | `https://www.data.gouv.fr/api/1/datasets/r/0651fb76-bcf3-4f6a-a38d-bc04fa708576` ; positions : `.../r/ba6a4e4c-aac6-4764-bbd2-f80ae345afc5` | ZIP, 2,9 Go et 1,2 Go | national, 01/12/2026 | Licence Ouverte 2.0 | non téléchargés (trop gros) ; API INSEE : 401 sans clé |
| **BD TOPO, zones d'activité ou d'intérêt** | IGN | WFS, couche `BDTOPO_V3:zone_d_activite_ou_d_interet` | GeoJSON | déjà dans l'outil : 190 campings en polygone, 313 écoles | Licence Ouverte 2.0 | 200 |
| **Acceslibre** (accessibilité des ERP) | État | `https://acceslibre.beta.gouv.fr/api/erps/` | - | - | - | **403** |

Pièges constatés :

- **Positions approximatives.** FINESS place 36 établissements sur 752 à la mairie. La BPE classe en « mauvaise » qualité la position de 8 crèches sur 72, 17 hébergements de personnes âgées sur 66 et 30 campings sur 179. Il ne faut jamais tester ces points contre une zone sans contrôle.
- **Les bases se contredisent.** Emplacements de passage en camping : 27 459 (capacités 2026) ou 33 708 (BPE 2025). Hébergements de personnes âgées : 52 EHPAD dans FINESS, 66 établissements de tous types dans la BPE.
- **Sirene compte des entreprises.** Le code des crèches (88.91A) donne 194 réponses pour 72 crèches dans la BPE.
- **Catégorie d'ERP** : la BPE la donne pour les salles de sport seulement (84 des 100 salles multisports, par exemple).
- **Code de commune des carreaux** : le champ contient plusieurs codes séparés par des virgules. Un découpage tous les 5 caractères ajoute des carreaux corses (10 970 au lieu de 10 885). Ne regarder que le premier code en oublie 5, à cheval sur la limite du département : le bon compte est 10 890 (corrigé au contrôle). La note `canicule-secheresse-eau` porte ce chiffre de 10 970.

## 3. Méthode

### 3.1 Habitants permanents, méthode de l'État

Source : [annexe méthodologique des TRI du bassin Rhône-Méditerranée](https://www.rhone-mediterranee.eaufrance.fr/sites/sierm/files/content/2018-08/TRI_ANNEXE_1.pdf), partie V, décembre 2013.

1. `P_fiscale(parcelle) = P(carreau) × S_habitation(parcelle) / Σ S_habitation(parcelles du carreau)`
2. `coefficient(commune) = P_INSEE(commune) / Σ P_fiscale(parcelles de la commune)`
3. `P(parcelle) = P_fiscale × coefficient`
4. somme des parcelles dont le point tombe dans la zone ; affichage « moins de 20 » sous 20 habitants.

L'État se sert des surfaces des fichiers fonciers (MAJIC), qui ne sont pas ouverts. **Notre version ouverte** remplace la parcelle par le bâtiment et la surface d'habitation par :

`S = emprise au sol × nombre d'étages`, pour les bâtiments « résidentiels » ou portant au moins un logement. Si le nombre d'étages manque, `étages = hauteur / 3,2 m`, arrondi, 1 au minimum (3,2 m est notre choix).

Cas particuliers, avec leur poids réel :
- **Carreau habité sans bâtiment résidentiel** (1 002 carreaux, 4 765 habitants, 1 %) : report sur les 5 bâtiments les plus proches à moins de 500 m. L'INSEE place les ménages au point d'étiquette de la parcelle, parfois loin de la maison.
- **Commune où la BD TOPO porte moins de 20 % des logements INSEE** (les 7 communes du § 1) : prendre la BDNB. Dans nos essais, on a pris tous les bâtiments en dur de plus de 20 m² hors commerce, industrie et agriculture.
- Coefficient de commune : médiane 1,08 ; Perpignan 1,13 ; de 0,76 à 5 dans les très petites communes, où un carreau à cheval sur deux communes suffit à le fausser.

Les personnes en collectivité (10 352 en 2023, soit 496 855 habitants moins 486 503 en ménages) ne sont pas dans les carreaux. Le recalage les étale à tort sur les logements. Mieux : recaler sur la population des ménages, puis ajouter les EHPAD et autres hébergements à leur adresse.

Sur les carreaux de moins de 11 ménages (65 % des carreaux du 66, 11 % des habitants), les caractéristiques sont estimées par l'INSEE. **Le nombre d'habitants, lui, est réel** ([documentation INSEE](https://www.insee.fr/fr/statistiques/fichier/8735106/documentation_donnees-carroyees_filosofi2021.pdf), III.7). L'âge est donc fragile en zone peu dense : l'INSEE y recommande de ne pas descendre sous la taille d'un canton.

### 3.2 Logements

`logements(bâtiment) = logements BD TOPO × (total INSEE de la commune / total BD TOPO de la commune)`

Sans cette correction, on oublie 16 % des logements : 37 % au Barcarès, 31 % aux Angles et à Pia, 24 % à Argelès, 11 % à Perpignan.

Habités à l'année ou non, par carreau : `non occupés = logements − ménages du carreau`. Contrôle sur les 226 communes, face aux résidences secondaires et vacantes du recensement : corrélation 0,97 ; Argelès 9 766 contre 9 884 ; Le Barcarès 13 406 contre 13 002. En ville, c'est trop fort (Perpignan 22 624 contre 14 219) : réserver au littoral et aux stations.

### 3.3 Population d'été, formule de l'État

Même annexe, partie VII. C'est la formule de 2013, qui s'inspirait de l'article R. 133-33 du code du tourisme :

`surplus = 2 × chambres d'hôtel + 3 × emplacements de passage + 5 × résidences secondaires + 1 × logements occasionnels + lits en hébergement collectif`

Corrigé au contrôle : l'article R. 133-33, dans sa version en vigueur depuis le 22/02/2026 (décret n° 2026-121), ne donne pas cette formule. Il compte **tous** les emplacements de camping × 3, ajoute les **logements meublés × 4**, les **chambres d'hôtes × 2** et les **anneaux de plaisance × 4**, et ne parle pas de logements occasionnels. Le résultat ci-dessous est donc « selon la méthode TRI de 2013 », pas « selon le code du tourisme ». L'annexe dit ne pas pouvoir séparer locations saisonnières et résidences secondaires : ne pas additionner les deux sans contrôle. Source : copie du code, https://codes.droit.org/payloads/Code%20du%20tourisme.xml

Résultat 2026 (notre calcul ; les logements occasionnels, non séparés dans la source, sont comptés à 5) :

| Commune | Surplus 2026 | Rapport officiel 2014 | Habitants 2025 |
|---|---|---|---|
| Argelès-sur-Mer | 85 560 | 83 591 | 10 876 |
| Le Barcarès | 76 642 | 83 974 | 5 936 |
| Saint-Cyprien | 63 174 | 61 043 | 12 313 |
| Canet-en-Roussillon | 49 647 | 49 311 | 13 286 |
| Collioure | 18 496 | 14 187 | 2 831 |
| Sainte-Marie-la-Mer | 17 620 | 16 014 | 5 361 |

Département : 617 316 lits théoriques, dont 81 % en résidences secondaires. **C'est une capacité, bien au-dessus de la présence réelle** (corrigé au contrôle : « plafond » était inexact ; l'annexe laisse de côté les chambres d'hôtes et les ports de plaisance, et compte les locations saisonnières avec les résidences secondaires). Les campings ont enregistré 7,84 millions de nuitées pendant la saison 2025. Sur 183 jours (avril à septembre, durée supposée), cela fait environ 43 000 personnes par nuit, la moitié des 82 377 lits théoriques. Les hôtels : 286 600 nuitées en août 2025 (9 200 personnes par nuit), 85 800 en novembre.

Placement dans la zone : campings par le polygone de la BD TOPO, au prorata de la surface touchée ; résidences secondaires par la règle du § 3.2 ; hôtels et résidences de tourisme à l'adresse.

La saison compte autant que le lieu : une crue d'automne trouve des campings presque vides, un feu de juillet les trouve pleins. Demander le mois avant d'afficher un chiffre.

### 3.4 Établissements

Position par ordre de confiance : polygone BD TOPO, puis annuaire de l'éducation ou FINESS de précision « parcelle », puis BPE de qualité « bonne ». Effectif par le code de l'établissement. Un établissement est touché si son **polygone ou son bâtiment** coupe la zone, pas son point. Les points de précision « rue », « lieu-dit » ou « mairie » vont dans une liste « à vérifier ».

Selon l'heure : un élève ne se compte pas deux fois, chez lui et à l'école. Afficher « nuit » (habitants) et « jour ouvré » (élèves et places d'accueil, à part), sans les additionner.

### 3.5 Personnes sans étage refuge

Nombre d'habitants dans les bâtiments d'un seul niveau, et part au rez-de-chaussée = `habitants / étages`. L'État suit un indicateur voisin, l'emprise de l'habitat de plain-pied (1 709 801 m² dans l'enveloppe de débordement du TRI). Notre calcul pour la submersion rare : 23 048 habitants en zone, environ 12 700 au rez-de-chaussée, 6 100 dans un bâtiment sans étage. Aucune donnée ne dit si un logement a un étage intérieur.

## 4. Cas de validation (faits pour cette étude)

### 4.1 Retrouver les carreaux de 200 m

Non vérifié au contrôle : ce test n'a pas été refait.

On part des carreaux de 1 km, on répartit, puis on compare aux vrais carreaux de 200 m (434 590 habitants).

| Répartition | Habitants mal placés |
|---|---|
| uniforme sur les carreaux habités | 34,3 % |
| emprise au sol de tous les bâtiments | 19,3 % |
| nombre de logements | 14,9 % |
| **surface de plancher résidentielle** | **13,4 %** |

Écart attendu selon la taille de la zone, même test, fenêtres de 600 m de côté :

| Habitants dans la zone | Écart médian | 9 fois sur 10, écart inférieur à |
|---|---|---|
| 20 à 100 | 16 % | 59 % |
| 100 à 300 | 11 % | 37 % |
| 300 à 1 000 | 8 % | 27 % |
| plus de 1 000 | 6 % | 19 % |

Ce test part de 1 km. La vraie méthode part de 200 m et devrait faire mieux dès que la zone dépasse quelques carreaux. À l'intérieur d'un carreau, aucune donnée ouverte ne permet de vérifier.

### 4.2 Retrouver les chiffres officiels du TRI de Perpignan

Référence : tableaux de l'État par commune, [cours d'eau](https://www.rhone-mediterranee.eaufrance.fr/sites/sierm/files/content/2018-08/TRI_PERPIGNAN_CE_INDICATEUR.pdf) et [mer](https://www.rhone-mediterranee.eaufrance.fr/sites/sierm/files/content/2018-08/TRI_PERPIGNAN_SM_INDICATEUR.pdf). Nos résultats sont recalés sur la population de 2010, celle de l'État. Au contrôle, la colonne « Officiel » a été relue dans les deux tableaux ; les deux colonnes de recomptage n'ont pas été refaites (non vérifié).

| Scénario | Officiel | Carreaux + plancher | Méthode actuelle de l'outil |
|---|---|---|---|
| Mer, fréquent | 1 078 | 600 | 664 |
| Mer, moyen | 6 643 | **6 656** | 8 312 |
| Mer, moyen avec climat | 13 831 | **13 897** | 17 187 |
| Mer, rare | 19 922 | **19 656** | 23 827 |
| Cours d'eau, fréquent | 31 683 | 28 379 | 30 692 |
| Cours d'eau, moyen | 79 804 | 65 347 | 68 291 |
| Cours d'eau, rare | 99 254 | **98 857** | 102 525 |

- Le détail tient par commune pour la mer rare : Canet 6 501 contre 6 373, Le Barcarès 3 400 contre 3 556, Saint-Cyprien 4 943 contre 5 401, Sainte-Marie 2 817 contre 2 598.
- Écart moyen par commune, cours d'eau : 143, 502 et 382 habitants (fréquent, moyen, rare), contre 239, 610 et 449 avec la méthode actuelle.
- **Échec sur la crue moyenne (−18 %).** Une cause est trouvée : la carte moyenne diffusée laisse dehors 21,7 km² pourtant inondés dans la carte fréquente. En réunissant les deux, on passe à 70 479 (−12 %). Le reste vient surtout de Perpignan (18 384 contre 24 704), où la carte de la Têt a été refaite en 2021, et de Saint-Laurent-de-la-Salanque (4 536 contre 7 269), non expliqué.
- Conséquence pour l'outil : la zone « moyenne » doit au moins contenir la zone « fréquente ».

Limites du test : même famille de méthode des deux côtés ; cartes marines datées de 2019 dans le service, chiffres officiels de 2014 ; répartition de 2021 appliquée à des totaux de 2010.

Avec la population de 2025 et les mêmes cartes : 23 048 habitants en submersion rare, 113 713 en crue rare (34 communes). La hausse par rapport au tableau vient de la population, pas de l'aléa.

### 4.3 À faire

Comparer avec une commune volontaire (registre des rues, comptage du plan communal de sauvegarde). C'est le seul contrôle à l'échelle de la rue.

## 5. Limites et ce qu'il ne faut pas affirmer

- Ne pas écrire « 1 283 personnes touchées ». Écrire « environ 1 300 habitants permanents, entre 1 050 et 1 550 », et « moins de 20 » sous ce seuil. Fourchette conseillée : la colonne « 9 fois sur 10 » du § 4.1. Elle couvre le placement des gens, pas l'erreur sur la zone inondée ou brûlée.
- « Habitants dans la zone » ne veut dire ni sinistrés, ni blessés, ni personnes à évacuer.
- Les habitants sont comptés à leur domicile. Au travail, sur la route, à la plage, ils sont ailleurs.
- Les données ont un âge : carreaux de 2021, logements de 2023, population de 2025. Un lotissement récent peut manquer ; il reçoit alors zéro habitant.
- Les étudiants rattachés à leurs parents sont comptés chez les parents. Les sans-abri et les collectivités sont absents des carreaux.
- La population d'été est une capacité. Ne jamais la présenter comme une présence.
- L'absence d'un établissement dans la liste ne prouve rien. Écrire « établissements connus des bases ouvertes », avec la date.
- **Vie privée.** Ne montrer ni habitants par bâtiment ni âge, revenu ou pauvreté sur un carreau isolé. L'INSEE protège tout groupe de moins de 11 ménages, et notre répartition fabrique des nombres par maison : ils restent internes au calcul.
- **Sécurité.** Dans la version publique, donner des comptes par type (« 2 écoles, 1 EHPAD »). La liste nominative des lieux fragiles croisée avec une hauteur d'eau, un temps d'accès ou un isolement se réserve aux mairies, à la préfecture et aux secours.
- L'outil ne remplace pas le plan communal de sauvegarde ni le registre des personnes vulnérables, qui ne doit jamais y entrer.

## 6. Cas d'usage

1. **Fiche par commune et par scénario** : habitants, logements, part sans étage, écoles et places en hébergement, avec fourchette. Utile pour préparer un plan communal de sauvegarde.
2. **Dimensionner un accueil** : ordre de grandeur des personnes à héberger, de nuit, hors saison puis en saison.
3. **Comparer deux aménagements** (digue, débroussaillement) : la différence d'habitants exposés est plus solide que chaque total, car une bonne part de l'erreur est commune.
4. **Exercice de crise littoral ou camping** : même aléa en août et en novembre.

## 7. Sources

Population et logements
- INSEE, carreaux de 200 m, Filosofi 2021 : https://www.insee.fr/fr/statistiques/8735162
- INSEE, documentation des carreaux 2021 : https://www.insee.fr/fr/statistiques/fichier/8735106/documentation_donnees-carroyees_filosofi2021.pdf
- INSEE, catalogue de l'API Melodi : https://api.insee.fr/melodi/catalog/all
- INSEE, conditions de réutilisation (Licence Ouverte 2.0) : https://www.insee.fr/fr/information/2008466
- IGN, services de la Géoplateforme : https://data.geopf.fr/wfs/ows?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetCapabilities
- CSTB, API BDNB : https://api.bdnb.io/v1/bdnb
- Référentiel national des bâtiments, export du 66, ZIP de 91 Mo, licence ouverte 2.0 (API testée, 200 ; fichier non téléchargé) : https://www.data.gouv.fr/api/1/datasets/65a5568dfc88169d0a5416ca/

Méthode officielle et validation
- TRI, annexe méthodologique, 2013 : https://www.rhone-mediterranee.eaufrance.fr/sites/sierm/files/content/2018-08/TRI_ANNEXE_1.pdf
- TRI de Perpignan, rapport, mars 2014 : https://www.rhone-mediterranee.eaufrance.fr/sites/sierm/files/content/2018-08/TRI_PERPIGNAN_RAPPORT.pdf
- TRI, population et emplois par commune, cours d'eau : https://www.rhone-mediterranee.eaufrance.fr/sites/sierm/files/content/2018-08/TRI_PERPIGNAN_CE_INDICATEUR.pdf
- TRI, idem, submersion : https://www.rhone-mediterranee.eaufrance.fr/sites/sierm/files/content/2018-08/TRI_PERPIGNAN_SM_INDICATEUR.pdf

Établissements et tourisme
- INSEE, équipements géolocalisés 2025 : https://www.insee.fr/fr/statistiques/8217525
- INSEE, dictionnaire de la BPE 2025 : https://www.insee.fr/fr/metadonnees/source/fichier/BPE25_anonymisee_dictionnaire_variables.html
- INSEE, capacités et fréquentation touristiques : https://api.insee.fr/melodi/data/DS_TOUR_CAP?GEO=DEP-66 et https://api.insee.fr/melodi/data/DS_TOUR_FREQ?GEO=DEP-66
- Annuaire de l'éducation : https://www.data.gouv.fr/api/1/datasets/5889d03fa3a72974cbf0d5b1/
- FINESS, Atlasanté : https://www.data.gouv.fr/api/1/datasets/5dad52986f44413aca65df95/
- FINESS, Agence du Numérique en Santé : https://www.data.gouv.fr/api/1/datasets/69fb10fd3d405934d1077e01/
- Sirene, fichiers : https://www.data.gouv.fr/api/1/datasets/5b7ffc618b4c4169d30727e0/ ; positions : https://www.data.gouv.fr/api/1/datasets/61d5e2d372a52d9f9411ff88/

Non vérifié
- Recomptages du § 4 : non refaits au contrôle. L'article R. 133-33, lui, a été lu au contrôle (§ 3.3).
- Registre des hébergements classés d'Atout France : le site répond 200, aucun export ouvert trouvé.
- Acceslibre (403). Licence de l'API de recherche d'entreprises et des couches INSEE et IRIS de la Géoplateforme.
- Écart du scénario moyen à Saint-Laurent-de-la-Salanque.
