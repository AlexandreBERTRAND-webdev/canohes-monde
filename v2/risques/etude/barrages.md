# Rupture de barrage dans les Pyrénées-Orientales : ce qu'on peut simuler, ce qu'on peut montrer

Étude du 29/12/2026, contrôlée le même jour : la préfecture répond de nouveau, les PPI et le DDRM ont été lus, les passages « corrigé au contrôle » en viennent. Accès testés ce jour. « Non vérifié » signale ce qui n'a pas pu être lu dans le texte d'origine. « Essai maison » signale un calcul fait pour cette note, non relu par un hydraulicien.

## 1. Verdict

**Calculer une onde de rupture est faisable et crédible en 2D. La publier sous notre nom ne l'est pas sans l'accord de l'État.** L'outil doit d'abord afficher la carte officielle de l'onde, commune par commune, et garder notre calcul pour la recherche et pour les services habilités.

Ce qui rend le sujet faisable :

- La liste officielle des barrages classés du 66 est ouverte (hauteur, volume, classe) : 13 ouvrages, dont 5 en classe A.
- La carte de l'onde est déjà publique. Pour Vinça et l'Agly, la version à citer est celle des PPI de 2024 et 2026 ([S17], [S18], corrigé au contrôle) ; pour les Bouillouses, il n'y a que le document de bassin de 2017 (figure 32, p. 54, [S5]).
- Un petit solveur 2D écrit pour cette note reproduit Malpasset (1959) à 4 et 7 % près sur les temps de parcours mesurés (section 4).

Ce qui bloque :

- **Corrigé au contrôle : les temps d'arrivée officiels sont publics pour Vinça et l'Agly** ([S17], [S18], tableau du § 3.4). Il manque encore ceux de Prades et de la vallée en aval des Bouillouses : le DDRM ne donne que la liste des communes.
- Aucun jeu cartographique de l'onde n'a été trouvé pour le 66 sur data.gouv.fr, alors que d'autres départements en publient.

Trois corrections sur l'énoncé de départ :

1. **Prades est en amont de Vinça.** La ville n'est exposée qu'à l'onde des Bouillouses. Ille et Perpignan dépendent de Vinça, Estagel et Rivesaltes du barrage de l'Agly.
2. **Le Lanoux est dans le département**, sur la commune d'Angoustrine-Villeneuve-des-Escaldes. C'est la plus grande retenue du 66.
3. **Matemale et Puyvalador sont sur l'Aude.** Leur onde quitte le 66 vers Axat et Quillan : le sujet se traite avec le département de l'Aude.

Canohès ne figure pas dans la liste Géorisques des communes exposées à une rupture de barrage.

## 2. Données

### 2.1 Les barrages classés

Source : DREAL Occitanie, base SIOUH au 13/01/2026 [S1]. Types et propriétaires : Département [S2]. La classe calculée applique l'article R.214-112 (section 3.1).

| Barrage | Cours d'eau | Type | Hauteur (m) | Volume (Mm³) | Classe officielle | H²√V | PPI |
|---|---|---|---|---|---|---|---|
| Vinça | Têt | poids, béton, et digue en remblai [S19] | 55 | 24,6 | A | 15 004 | oui, approuvé le **07/06/2024** ; il abroge celui du 20/07/1995 (corrigé au contrôle, [S17]) |
| Agly (Caramany) | Agly | remblai | 57 | 25,8 | A | 16 503 | oui, approuvé le **20/08/2026** ; il abroge celui du 10/10/1994 ; 17 communes de Rasiguères et Planèzes à la mer (corrigé au contrôle, [S18]) |
| Lanoux | bassin du Carol | voûte, béton | 42,5 | 70,7 | A | 15 188 | dépasse les seuils ; plan non vérifié |
| Matemale | Aude | remblai | 33,5 | 20,55 | A | 5 087 | dépasse les seuils ; plan non vérifié |
| Puyvalador | Aude | poids, béton | 30,9 | 9,9 | A | 3 004 | sous le seuil de volume ; non vérifié |
| Bouillouses | Têt | poids, maçonnerie | 17,5 | 17,33 | B | 1 275 | oui, approuvé le 03/11/2014 selon [S5] ; aucune page sur le site de la préfecture, qui ne publie que Vinça et l'Agly |
| Escoumes (Vinça) | ruisseau des Escoumes, plan d'eau de loisirs | remblai [S19] | 26 | 0,9 | B | 641 | non vérifié |
| Villeneuve-de-la-Raho, retenue principale | alimentée par canal | digue en terre à noyau argileux [S19] | 9 | 17,5 | B | 339 (779 avec les chiffres du DDRM) | sous le seuil de hauteur |

En classe C : les deux retenues annexes de la Raho (0,53 et 0,33 Mm³), les deux bassins de la Courragade à Perpignan (0,48 et 0,21 Mm³) et Passet à Porté-Puymorens (0,2 Mm³).

Un « grand barrage » soumis à PPI a une retenue d'au moins 15 millions de m³ et une hauteur d'au moins 20 m au-dessus du point le plus bas du sol naturel (page PPI de la préfecture, [S17] ; [S9]). L'obligation figure à l'article R.741-18 du code de la sécurité intérieure [S3] ; le texte de l'article n'a pas pu être ouvert (Légifrance : 403). Les Bouillouses ont un PPI malgré leurs 17,5 m officiels, pour une raison non trouvée.

**Les sources officielles se contredisent sur plusieurs chiffres :**

| Ouvrage | Écart constaté |
|---|---|
| Bouillouses | 17,5 m (DREAL, TRI), « environ 25 m » (Département), 14 m de chute (ROE) |
| Matemale | 33,5 m (DREAL), « près de 52 m » (Département), 32,5 m de chute (ROE) |
| Agly | 25,8 Mm³ (DREAL, PPR). Le PPI de 2026 explique l'écart : 19,5 Mm³ à la cote 165 (automne-hiver), 27,5 à la cote 170 (printemps-été), 51 à la cote des plus hautes eaux, 180,50 (ajouté au contrôle, [S18]) |
| Vinça | 24,6 Mm³ (DREAL), 24,5 (Département, SLGRI), 28,2 au niveau exceptionnel [S5] |
| Vinça et Bouillouses, type | poids (TRI, Département), « voûte » dans le ROE : ne pas utiliser le ROE pour le type |
| Raho | corrigé au contrôle : la formule donne C avec les 9 m et 17,5 Mm³ de la DREAL, mais bien B avec les 13,40 m et 18,8 Mm³ du DDRM (13,40² × √18,8 = 779, [S19]). L'anomalie vient de la hauteur saisie, pas forcément d'un reclassement par le préfet (R.214-114 [S4]) |

Une partie des écarts peut venir de la définition : la hauteur réglementaire se mesure entre le sommet et le terrain naturel, et le volume à la cote de retenue normale [S3]. L'outil doit afficher la valeur DREAL, avec sa date.

### 2.2 Jeux de données et accès

| Nom | Producteur | URL d'accès | Format, résolution | Couverture du 66, date | Licence | Test du 29/12/2026 |
|---|---|---|---|---|---|---|
| Barrages de classe A, B et C en Occitanie | DREAL Occitanie | `https://catalogue.picto-occitanie.fr/api/data/3fa2c4a3-a3e9-4fa6-a625-79fe7b2e0283?srs=EPSG:4326` ([fiche](https://www.data.gouv.fr/datasets/dreal-occitanie-barrages-de-classe-a-b-et-c-en-occitanie)) | GeoJSON, points, 1/10 000 | 13 ouvrages ; 13/01/2026 | libre, avec mention du producteur et de la date (fiche ; « non spécifiée » dans le champ data.gouv) | 200, 298 Ko, 703 ouvrages lus ; WFS 200 |
| Communes exposées (risque 23) | Géorisques, GASPAR | `https://www.georisques.gouv.fr/api/v1/gaspar/risques?code_insee=66136` | JSON, commune | 226 communes lues, 72 exposées | non vérifiée | 200 ; 10 communes par appel. Site fermé du 31/12 au 03/01 selon son bandeau : garder une copie |
| DDRM 66 du 06/11/2024 | Préfecture | `https://www.pyrenees-orientales.gouv.fr/contenu/telechargement/47803/364931/file/Rapport+DDRM66+-+2024-11-06.pdf` | PDF, 10,18 Mo | département ; mis en ligne le 06/11/2024, pied de page « DDRM 2023 » | etalab-2.0 (pied de page du site, sauf mention contraire) | corrigé au contrôle : 200, lu (p. 139 à 146). Donne les barrages et les communes exposées par ouvrage, pas de temps d'arrivée |
| PPI de Vinça et de l'Agly | Préfecture | `https://www.pyrenees-orientales.gouv.fr/Actions-de-l-Etat/Securite-et-protection-de-la-population/Securite-civile/Plans-Particuliers-d-Intervention-PPI` (sous-pages `PPI-barrage-de-Vinca` et `PPI-barrage-de-l-Agly`) | pages web et PDF de 8,0 et 7,4 Mo ([S17], [S18]) | Vinça, Agly | etalab-2.0 (idem) | corrigé au contrôle : 200, PDF lus. Cartes en image seulement, pas de fichier SIG |
| Carte de l'onde Bouillouses et Vinça | SMBVT, bassin de la Têt (Mayane) | `https://rhone-mediterranee.eaufrance.fr/sites/sierm/files/content/2020-10/SLGRI_TetBourdigou_Presentation.pdf`, p. 54 | image dans un PDF, petite échelle | Têt et Angoustrine ; 2017 | non précisée | 200, 18,9 Mo, page lue |
| Niveau des lacs de Vinça et de Caramany | Hub'Eau, stations `Y046401001` et `Y063402001` | `https://hubeau.eaufrance.fr/api/v2/hydrometrie/observations_tr?code_entite=Y046401001&size=2` | JSON, temps réel | 2 lacs | non vérifiée | 200 ou 206 ; valeurs brutes non qualifiées. Piège (contrôle) : l'API donne un zéro d'échelle de 0,2 et 0,16 « mètre » ; il faut lire 200 et 160 m, erreur d'unité présente sur d'autres stations du 66. C'est une déduction, à faire confirmer |
| Obstacles à l'écoulement (ROE) | SANDRE, OFB | `https://services.sandre.eaufrance.fr/geo/obs` (WFS, `sa:ObstEcoul_FXX`) | GeoJSON, points avec point kilométrique | 1 165 objets sur l'emprise | non vérifiée | 200 |
| Tronçons de rivière | IGN, BD TOPO | `https://data.geopf.fr/wfs/ows`, `BDTOPO_V3:troncon_hydrographique` | GeoJSON | département | Licence Ouverte 2.0 | 200 ; 712 tronçons « la Têt » |
| Cas Malpasset | TELEMAC (EDF et partenaires) | `https://gitlab.pam-retd.fr/otm/telemac-mascaret/-/tree/main/examples/telemac2d/malpasset` | maillage Selafin, 13 541 nœuds | hors 66, validation | licence du dépôt non vérifiée | 200, 963 Ko, fichier lu et utilisé |

**Liste incomplète (contrôle)** : le DDRM ajoute sept communes pour la retenue de la Raho (Alénya, Bages, Elne, Montescot, Saint-Cyprien, Saint-Nazaire, Théza), absentes du risque 23 de Géorisques. Croiser les deux listes. Canohès n'est dans aucune des deux.

Les 72 communes exposées comptent 292 862 habitants. C'est la population totale de ces communes : la population dans l'onde est plus faible et n'est pas connue ici. La liste contient Port-Vendres, où la DREAL ne signale aucun barrage classé : point à faire expliquer.

### 2.3 Précédents de publication ailleurs

- **Haute-Garonne** : enveloppe de l'onde de 11 barrages, shapefile, Licence Ouverte ([fiche](https://www.data.gouv.fr/datasets/rupture-de-grand-barrage-onde-de-submersion), archive testée 200, 0,9 Mo).
- **Maine-et-Loire** : isochrones de l'onde, avec un champ « TEMPS » (45 mn, 1 h 00, 2 h 00...), Licence Ouverte ([fiche](https://www.data.gouv.fr/datasets/temps-darrivee-de-londe-de-submersion-en-cas-de-rupture-de-barrage-dans-le-maine-et-loire-49), 200, 50 objets lus). Un second jeu donne les hauteurs maximales.
- **PACA** : liste des barrages à PPI et date d'approbation, Licence Ouverte (200, 13 objets lus).

Ces trois exemples sont le meilleur argument pour demander la même couche à la DDTM 66.

## 3. Méthodes et formules

### 3.1 Cadre réglementaire

Classes, article R.214-112 [S4], avec H en mètres et V en millions de m³ :

| Classe | Condition |
|---|---|
| A | H ≥ 20 et H²√V ≥ 1 500 |
| B | non A, H ≥ 10 et H²√V ≥ 200 |
| C | non A ni B, H ≥ 5 et H²√V ≥ 20 ; ou H > 2, V > 0,05 et une habitation à moins de 400 m en aval |

L'arrêté du 22/02/2002 [S8] fixe le contenu de l'étude d'onde d'un PPI : emprise, temps d'arrivée au 1/25 000, cote et vitesse de l'eau, hypothèses. Il définit trois zones :

- **proximité immédiate** : l'onde arrive avant que les pouvoirs publics puissent alerter ;
- **inondation spécifique** : jusqu'au point où l'eau monte à peu près comme lors des plus fortes crues connues ;
- **inondation** : au-delà, comparable à une crue naturelle, hors PPI.

La note d'interprétation du ministère de janvier 2020 [S10] donne des marges de calcul : **délais réduits de 13 %, débits majorés de 15 % en aval, hauteurs majorées de 15 % (1 m au moins) dans la zone amont**. Précision du contrôle : la note les écrit pour les ouvrages *non* soumis à PPI, « avec les mêmes marges » que les autres. Le PPI de Vinça les applique déjà à ses temps et à ses hauteurs [S17] : ne pas les appliquer une seconde fois. Elle rappelle que les PPI calculaient l'onde avec un lac à son niveau des plus hautes eaux, et conseille de mener le calcul jusqu'à l'équivalent d'une crue décennale.

### 3.2 Formules

| Formule | Expression | Usage et limite |
|---|---|---|
| Ritter (1892), fond plat, sec, sans frottement [S11] | front : 2√(g·h) ; au droit du barrage h = 4/9·h₀, débit par mètre de largeur q = 8/27·√g·h₀^1,5 (déduit de la solution) | vérifier un code ; **jamais pour un temps d'arrivée** |
| Froehlich 1995, débit de pointe [S12] | Q = 0,607·V^0,295·h^1,24 | remblai seulement |
| Froehlich 1995, brèche [S12] | B = 0,1803·K·V^0,32·h^0,19 ; t = 0,00254·V^0,53·h^-0,90 (heures) ; K = 1,4 en surverse, 1 sinon | 63 ruptures, dont 90 % de moins de 30 m de haut |
| Froehlich 2008, brèche [S12] | B = 0,27·K·V^0,32·h^0,04 ; t = 63,2·√(V/(g·h²)) (secondes) ; K = 1,3 en surverse, 1 sinon | 74 ruptures, dont 93 % de moins de 30 m |
| Durée de rupture par type [S12] | poids béton : 0,1 à 0,5 h, souvent moins de la moitié de la longueur ; voûte : 0,1 h au plus, ouvrage entier | fourchettes USACE, FERC, NWS |
| CTGREF, note technique de 1978 | non lue | **non vérifié** : aucune formule reprise ici |
| CASTOR, modèle simplifié (Paquier et Robin, 1997) [S13] | existence et références vérifiées, article non lu | successeur probable de la méthode CTGREF, non vérifié |

Dans ces formules V est en m³, h en mètres, Q en m³/s. Les originaux de Froehlich n'ont pas été ouverts : les expressions viennent du guide TD-39 de l'USACE, qui précise que les formules de débit de pointe **ne s'appliquent pas aux barrages en béton**. Sont donc exclus Vinça, Puyvalador, le Lanoux et, par prudence, les Bouillouses (maçonnerie).

Le TD-39 donne aussi la mesure du doute : sur 108 ruptures recensées, 13 seulement concernent des ouvrages de plus de 30 m. Il recommande de croiser plusieurs formules et de faire une étude de sensibilité.

### 3.3 Dispersion des formules sur nos ouvrages (essai maison)

Pour les deux grands remblais, avec les seuls chiffres publics de la DREAL :

| | Agly | Matemale |
|---|---|---|
| Débit de pointe selon 4 formules (Froehlich 1995, MacDonald 1984, Costa 1985, Evans 1986) | 6 100 à 14 000 m³/s | 5 050 à 6 800 m³/s |
| Largeur moyenne de brèche, Froehlich 2008 | 75 à 97 m | 68 à 88 m |
| Durée de formation, Froehlich 2008 | environ 30 min | environ 46 min |

Sur l'Agly, le résultat varie d'un facteur 2,3 selon la formule. Ajout du contrôle : ce sont les formules moyennes. Les formules enveloppes du même guide (TD-39, p. 26 et 27) montent à 22 600 (MacDonald) et 28 500 m³/s (Costa) pour l'Agly, 16 500 et 20 400 pour Matemale. L'écart réel est donc d'un facteur 4 à 5. La borne basse vaut déjà 7 fois la crue centennale en sortie du barrage (823 m³/s, voir `hydrologie-debits.md`). Ces valeurs servent à contrôler un calcul interne et n'ont pas à être affichées.

### 3.4 Distances et temps d'arrivée

Distances le long de l'eau, mesurées sur la BD TOPO et recoupées avec les points kilométriques du ROE (écart de 0,3 km au plus aux deux barrages) :

| Trajet | Distance | À 5,7 m/s | À 3 m/s | Temps d'arrivée officiel (corrigé au contrôle) |
|---|---|---|---|---|
| Vinça → Ille-sur-Têt | 7,8 km | 23 min | 43 min | **18 min** [S17] |
| Vinça → Perpignan (pont Joffre) | 32,7 km | 1 h 36 | 3 h 02 | **2 h 01** au pont de l'A9 (29 km) ; courbe des 3 h dans la ville [S17] |
| Agly → Estagel | 13,3 km (12,5 au PPI) | 39 min | 1 h 14 | **33 min** [S18] |
| Agly → Rivesaltes | 32,0 km (29,0 au PPI) | 1 h 34 | 2 h 58 | **1 h 11** [S18] |
| Bouillouses → Prades | 48,3 km | 2 h 21 | 4 h 28 | non obtenu ; le PPI de Vinça place le pic de l'onde 2 h 10 après la rupture, pour un lac situé à environ 60 km |

Autres temps publiés. Vinça (PPI du 07/06/2024, étude de dangers de 2019, marge de 13 % comprise) : Rodès moins de 1 min, Néfiach 36 min, Millas 52 min, Corneilla-la-Rivière 1 h 02, Le Soler 1 h 35. Agly (PPI du 20/08/2026, étude de dangers de 2022) : Rasiguères 12 min, Planèzes 13 min, Latour-de-France 21 min, Cases-de-Pène 50 min, Espira-de-l'Agly 1 h 00.

**Nos durées de travail étaient fausses du mauvais côté.** À Ille, Estagel et Rivesaltes, même l'hypothèse rapide annonce 5 à 23 minutes de trop. Les vitesses moyennes officielles sont de 7,2 m/s jusqu'à Ille, 6,3 jusqu'à Estagel, 6,8 jusqu'à Rivesaltes et 4,0 jusqu'à l'A9. Les 5,7 m/s de Malpasset ne sont pas une borne prudente pour le 66.

**Les colonnes à 5,7 et 3 m/s sont à jeter pour l'affichage : seule la colonne officielle se cite, avec sa date.** La vitesse de 5,7 m/s est celle mesurée à Malpasset entre deux transformateurs électriques, sur 6,5 km. Celle de 3 m/s est une hypothèse de cette note, pour une onde amortie en plaine. La vraie valeur dépend du scénario, du niveau du lac et du relief ; seul le PPI fait foi.

Ritter donne 46 m/s pour les 55 m d'eau de Malpasset, contre 5,7 à 7,5 m/s observés : **6 à 8 fois trop rapide**. Un outil qui l'utiliserait annoncerait 12 minutes jusqu'à Perpignan, contre 2 h 01 à l'entrée de la ville dans le PPI.

### 3.5 Méthode à retenir

1. **Afficher l'enveloppe et les temps du PPI**, demandés à la DDTM 66 en format SIG. La note de 2020 préconise justement un fichier shape pour ces cartes.
2. **En interne, calculer l'onde en 2D** avec les équations complètes de Saint-Venant (volumes finis, fond sec, conservation de la masse), à 25 ou 30 m de maille. Le schéma « inertie locale » proposé dans `methode-inondation.md` pour les crues n'a pas été testé ici sur une onde de rupture.
3. **Imposer un hydrogramme au pied du barrage.** Le relief public s'arrête à la surface du lac : l'altimétrie de l'IGN rend 234,4 m en trois points différents du lac de Vinça. Le fond, donc le volume stocké, ne peut pas en être déduit.
4. **Fournir une fourchette** : rupture brutale ou progressive, lac plein ou niveau du jour, frottement faible ou fort.

### 3.6 Le niveau réel du lac change tout

Le 29/12/2026 à 06:30 UTC, la station Hub'Eau de Vinça indiquait 21,87 m au-dessus d'un zéro à 200 m, soit **221,87 m NGF, 22 m sous la cote de retenue normale de 244 m** [S5]. Corrigé au contrôle : 244 m n'est pas la consigne de saison. Le règlement d'eau de 1987, cité par le PPI, fixe **218 m du 16 octobre au 31 décembre**, avec 223 m tolérés un moment si l'exploitation le demande [S17]. Le lac était donc 3,9 m *au-dessus* de sa consigne d'automne. L'outil doit comparer à la cote de saison, pas à 244 m. À Caramany : 157,47 m NGF, pour une cote normale d'automne-hiver de 165 m [S7]. Ce sont des valeurs brutes, non qualifiées. Le Département confirme que Vinça descend au plus bas à l'automne pour garder de la place aux crues [S2].

La carte du PPI suppose un lac au plus haut. Il faut l'écrire à côté de la carte. La relation complète entre cote et volume n'a pas été trouvée en accès ouvert : l'outil ne doit pas en inventer une. Seuls quelques points sont publiés : Agly 165 m → 19,5 Mm³, 170 → 27,5, 180,50 → 51 [S18] ; Vinça 244 → 24,5, 246 → 28,2 [S5].

## 4. Cas de validation

### 4.1 Malpasset, 2 décembre 1959

C'est le cas de référence : 421 victimes [S14], heures de passage de l'onde connues par la coupure de trois transformateurs électriques, hauteurs mesurées sur une maquette au 1/400 de 1964. Géométrie et mesures sont dans le dépôt TELEMAC [S15].

Essai maison : solveur Python d'environ 80 lignes, volumes finis d'ordre 1 (flux HLL, reconstruction hydrostatique, nombre de Courant 0,45, seuil sec de 1 mm), rupture instantanée, fond sec, 49,3 Mm³ dans la retenue. La masse est conservée dans tous les essais.

| Maille | Strickler | Trajet A→B (mesuré 1 140 s) | Trajet A→C (mesuré 1 320 s) | Écart quadratique sur 9 hauteurs | Durée du calcul |
|---|---|---|---|---|---|
| 100 m | 30 | 1 448 s (+27 %) | 1 694 s (+28 %) | 5,5 m | 3 s |
| 50 m | 20 | 1 577 s (+38 %) | 1 810 s (+37 %) | 4,4 m | 31 s |
| 50 m | 30 | 1 301 s (+14 %) | 1 496 s (+13 %) | 4,1 m | 34 s |
| 50 m | 40 | 1 141 s (0 %) | 1 320 s (0 %) | 4,0 m | 26 s |
| **30 m** | **30** | **1 218 s (+7 %)** | **1 377 s (+4 %)** | **3,8 m** | 209 s |

Ce qu'on en tire :

- Les temps de parcours sont bons à 30 m de maille avec le frottement de référence du cas (Strickler 30).
- L'accord parfait à 50 m avec un Strickler de 40 est une compensation d'erreurs : un frottement trop faible y rattrape le retard dû à la maille.
- **Une maille grossière ou un frottement trop fort retarde l'onde.** C'est l'erreur dangereuse, puisqu'elle annonce plus de temps qu'il n'y en a.
- Les hauteurs restent médiocres dans la gorge : jusqu'à 8 m d'écart à 1,3 km du barrage. La documentation de TELEMAC reconnaît aussi des écarts importants sur ces points, et cite l'échelle de la maquette et les débris parmi les causes. En plaine, au point P14, l'écart est de 0,7 m.

Une petite zone hors retenue, exclue dans le cas d'origine, ne l'a pas été ici.

### 4.2 Contrôles à prévoir avant tout calcul sur le 66

- Solution exacte de Ritter, puis fond mouillé (Stoker), tirées de la compilation SWASHES [S11]. Non fait.
- Malpasset : trajets A→B et A→C à moins de 10 %, en restant du côté rapide si possible.
- Superposition avec la carte PPI officielle du 66, dès réception.
- Relecture par un bureau d'études agréé en ouvrages hydrauliques. Le ministère en publie la liste.

L'étude n'a trouvé aucune rupture de grand barrage documentée dans le département. Un calcul d'onde n'y a donc pas de validation locale possible.

## 5. Ce qui est public, ce qui ne l'est pas

| Information | Statut | Source |
|---|---|---|
| Position, hauteur, volume, classe | public, données ouvertes de l'État | [S1] |
| Communes exposées | public | Géorisques |
| Carte de l'onde | la note ministérielle de 2020 est nette : « Les ondes de submersion ne seront pas considérées comme des parties confidentielles de l'EDD » | [S10] |
| Résumé non technique de l'étude de dangers | entièrement consultable par les tiers | [S10] |
| Étude de dangers complète | consultable, sauf les parties que l'exploitant classe confidentielles pour raison de sécurité publique (L.124-5 du code de l'environnement) | [S10] |
| PPI | une version « publication site Internet » est en ligne pour Vinça et l'Agly (corrigé au contrôle). Elle décrit aussi des seuils, des dispositifs d'alerte et des enjeux : ne reprendre que l'emprise, les communes et les temps | [S17], [S18] |

La Commission d'accès aux documents administratifs a varié [S16] :

- **2005, barrage de la Verne** : défavorable à la communication d'une étude d'onde à un habitant, au nom de la sécurité publique.
- **2012, Vouglans** : favorable. Les documents ne paraissaient pas « de nature à permettre d'identifier des actions humaines qui pourraient déclencher une rupture ». Tout élément de ce type doit être occulté.
- **2012, demande de la commune de Laruns** : la commission estime que l'onde peut toucher à la sécurité publique, mais que l'étude doit être donnée à une commune qui prépare son plan de sauvegarde.

Une mairie du 66 a donc un argument solide pour demander l'étude qui la concerne. L'outil, lui, doit obtenir un accord écrit avant de diffuser un calcul nouveau.

### Ce qu'il ne faut pas publier

- Tout ce qui explique comment un ouvrage pourrait céder : points faibles, causes, seuils de niveau critiques, résultats de surveillance.
- Le détail des vannes, déversoirs, accès, télécommandes, alimentations et locaux de surveillance, même s'il figure dans un PDF public. Rassembler ces éléments crée une information que leur dispersion ne donnait pas.
- Un classement des ouvrages par nombre de victimes ou par gravité, ou un outil où l'on choisit le scénario de rupture le plus destructeur.
- Le croisement entre le temps d'arrivée et des établissements nommés (écoles, hôpitaux, secours). À réserver aux autorités.
- Un affichage en direct du type « danger si rupture maintenant », calculé sur le niveau du lac.
- Un calcul maison non validé, surtout s'il contredit le PPI : deux cartes différentes brouillent l'alerte.

### Ce qu'il ne faut pas affirmer

- Une probabilité de rupture. Aucune source ouverte trouvée n'en donne pour ces ouvrages.
- « Vous avez X minutes », hors citation datée du PPI ou du DDRM.
- Que Vinça protège Perpignan de toutes les crues. Il serait transparent pour une crue de type 1940 : 200 Mm³ pour 24 Mm³ utiles [S5].
- Qu'une commune absente de la liste Géorisques ne risque rien.
- Que la carte de 2017 est à jour : pour Vinça et l'Agly, elle est remplacée par celles des PPI de 2024 et 2026 (corrigé au contrôle).

### Autres limites

Les débris, l'érosion du lit, les ponts emportés et la rupture des digues ne sont pas simulés. Deux enchaînements demandent une étude à part : Bouillouses puis Vinça sur la Têt, Matemale puis Puyvalador sur l'Aude (10 km entre les deux). La carte officielle montre aussi que l'onde des Bouillouses part **vers deux vallées**, la Têt et l'Angoustrine : un calcul limité à la Têt oublierait la Cerdagne.

## 6. Cas d'usage

1. **Fiche communale** : « ma commune est-elle dans l'onde d'un barrage, lequel, que faire ? », avec la carte officielle, sa date et les consignes de Géorisques (quitter l'aval, gagner les hauteurs).
2. **Appui au plan communal de sauvegarde**, en accès réservé : enveloppe et temps du PPI croisés avec les routes et les points hauts. Les communes couvertes par un PPI ont l'obligation d'un tel plan [S6].
3. **Pédagogie sur Malpasset** : animer un événement réel, hors du département, avec les écarts entre calcul et mesure affichés. C'est la démonstration 3D la plus sûre à montrer en premier.
4. **Suivi des lacs** : niveau de Vinça et de Caramany face à la cote normale, pour la sécheresse et la gestion des crues, sans lien avec un scénario de rupture.

Ordre conseillé (corrigé au contrôle, le DDRM et les PPI sont maintenant lus) : citer les temps et les communes des PPI avec leur date, demander la couche SIG de l'onde à la DDTM 66 en citant la Haute-Garonne et le Maine-et-Loire, publier la fiche communale, puis l'animation Malpasset.

## 7. Sources

Lues le 29/12/2026, sauf mention contraire.

- [S1] DREAL Occitanie, [Barrages de classe A, B et C en Occitanie](https://www.data.gouv.fr/datasets/dreal-occitanie-barrages-de-classe-a-b-et-c-en-occitanie), données du 13/01/2026
- [S2] Département des Pyrénées-Orientales, [Les barrages et ouvrages hydrauliques](https://www.ledepartement66.fr/dossier/les-barrages-et-ouvrages-hydrauliques/)
- [S3] Ministère de la Transition écologique, [Ouvrages hydrauliques, barrages et digues](https://www.ecologie.gouv.fr/politiques-publiques/ouvrages-hydrauliques-barrages-digues), mise à jour du 04/03/2026
- [S4] Ministère, [extrait du code de l'environnement](https://www.ecologie.gouv.fr/sites/default/files/documents/2015_09_02%20code%20environnement.pdf), articles R.214-112 et R.214-114, version de 2015
- [S5] SMBVT, Mayane, [Projet de SLGRI de la Têt et du Bourdigou](https://rhone-mediterranee.eaufrance.fr/sites/sierm/files/content/2020-10/SLGRI_TetBourdigou_Presentation.pdf), 2017, p. 50 à 54
- [S6] Mayane, [Projet de SLGRI de l'Agly](https://rhone-mediterranee.eaufrance.fr/sites/sierm/files/content/2020-10/SLGRI_Agly_Presentation.pdf), 2017, p. 47, 53 et 56
- [S7] DDTM 66, [PPRI de Peyrestortes, rapport de présentation](https://www.georisques.gouv.fr/donnee-risques/PPR/Fiche-ppr/pprn/PPRN-I_2023_0130/document/57182368-45c7-495a-afea-f61d6e9d0a98), p. 47 et 48
- [S8] [Arrêté du 22/02/2002](https://aida.ineris.fr/reglementation/arrete-220202-pris-application-decret-ndeg-92-997-15-septembre-1992-relatif-plans) sur les PPI d'aménagements hydrauliques, copie AIDA (INERIS)
- [S9] DDT 31, [Rupture de grand barrage : onde de submersion](https://www.data.gouv.fr/datasets/rupture-de-grand-barrage-onde-de-submersion), 27/09/2021
- [S10] DGPR, [Note d'interprétation sur l'étude de dangers des barrages](https://www.ecologie.gouv.fr/sites/default/files/documents/2020_02_03_AEDDB_note%20d%27interpr%C3%A9tation_vf.pdf), 24/01/2020, p. 5 et 16 à 20
- [S11] Delestre et al., [SWASHES](https://arxiv.org/pdf/1110.0288), section 4.1
- [S12] USACE, HEC, [Using HEC-RAS for Dam Break Studies, TD-39](https://www.hec.usace.army.mil/publications/TrainingDocuments/TD-39.pdf), août 2014, p. 14 à 27. Originaux non ouverts : Froehlich 1995, [10.1061/(ASCE)0733-9496(1995)121:1(90)](https://doi.org/10.1061/(ASCE)0733-9496(1995)121:1(90)) ; Froehlich 2008, [10.1061/(ASCE)0733-9429(2008)134:12(1708)](https://doi.org/10.1061/(ASCE)0733-9429(2008)134:12(1708))
- [S13] Paquier et Robin, CASTOR: Simplified Dam-Break Wave Model, J. Hydraulic Engineering 123(8), 1997, [10.1061/(ASCE)0733-9429(1997)123:8(724)](https://doi.org/10.1061/(ASCE)0733-9429(1997)123:8(724)) (notice lue, article non ouvert)
- [S14] Géorisques, [Rupture de barrage](https://www.georisques.gouv.fr/minformer-sur-un-risque/rupture-de-barrage)
- [S15] TELEMAC-MASCARET, [cas Malpasset](https://gitlab.pam-retd.fr/otm/telemac-mascaret/-/tree/main/examples/telemac2d/malpasset), documentation et géométrie
- [S16] CADA, [avis et conseils, fichier consolidé du 14/08/2026](https://www.data.gouv.fr/datasets/avis-et-conseils-de-la-cada), n° 20052465, 20121948 et 20123613
- [S17] Préfecture 66, [PPI du barrage de Vinça](https://www.pyrenees-orientales.gouv.fr/contenu/telechargement/43469/338400/file/66_ORSEC_DS_PPIBARRAGE_Vin%C3%A7a_2024_publication_site_Internet.pdf), approuvé le 07/06/2024, p. 4, 8 à 12 et 40 à 42 ; [page de présentation](https://www.pyrenees-orientales.gouv.fr/Actions-de-l-Etat/Securite-et-protection-de-la-population/Securite-civile/Plans-Particuliers-d-Intervention-PPI/PPI-barrage-de-Vinca) (lu au contrôle)
- [S18] Préfecture 66, [PPI du barrage de l'Agly](https://www.pyrenees-orientales.gouv.fr/contenu/telechargement/50493/383165/file/66_ORSEC_DS_PPIBARRAGE_Agly_VD_publication_site_Internet.pdf), approuvé le 20/08/2026, p. 11 et 12 ; [page de présentation](https://www.pyrenees-orientales.gouv.fr/Actions-de-l-Etat/Securite-et-protection-de-la-population/Securite-civile/Plans-Particuliers-d-Intervention-PPI/PPI-barrage-de-l-Agly) (lu au contrôle)
- [S19] Préfecture 66, [DDRM](https://www.pyrenees-orientales.gouv.fr/contenu/telechargement/47803/364931/file/Rapport+DDRM66+-+2024-11-06.pdf), p. 139 à 146 (lu au contrôle)
- Rapport du TRI Perpignan-Saint-Cyprien, [mars 2014](https://www.rhone-mediterranee.eaufrance.fr/sites/sierm/files/content/2018-08/TRI_PERPIGNAN_RAPPORT.pdf), p. 28 et 33

**Accès qui ont échoué** : préfecture 66 lors de l'étude (limite de débit ; elle répond au contrôle avec 3 à 5 s entre deux requêtes), préfecture de l'Aude (limite de débit), Légifrance (403), rapports de l'USBR sur l'incertitude des formules (connexion coupée), outils hydrauliques de l'INRAE (certificat invalide), rubrique risques du Comité français des barrages (403). Le quota de recherche web était épuisé dès le début : les sources viennent d'accès directs, et des documents utiles ont pu échapper à l'étude.
