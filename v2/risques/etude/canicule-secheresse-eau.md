# Canicule, sécheresse et ressource en eau dans les Pyrénées-Orientales : données, méthode et contrôles

Étude du 29/12/2026. Accès testés ce jour. « Non vérifié » : valeur ou texte que je n'ai pas pu lire à la source. « Calcul maison » : calcul fait pour cette note, sans relecture par un hydrogéologue ni un épidémiologiste.

Limite de la recherche : le quota de recherches web était épuisé dès le départ. J'ai ouvert directement les sources et les catalogues officiels. Il manque surtout une étude locale mesurant l'îlot de chaleur de Perpignan et un recensement sourcé des ruptures d'eau potable passées, s'il y en a eu (partie 5).

## 1. Verdict

**Faisable et crédible pour l'état de la sécheresse et la chaleur à l'échelle du département et des zones d'alerte. Partiel pour la carte des personnes exposées. Non crédible pour prédire une coupure d'eau : on peut seulement en simuler les conséquences.**

- Les restrictions, les niveaux de nappe, l'humidité des sols et la surmortalité sont en accès libre, sans compte, à jour.
- Les seuils officiels des nappes figurent dans l'arrêté cadre du 27/04/2026. Appliqués aux mesures de Hub'Eau, ils redonnent l'état du bulletin du syndicat des nappes pour les deux piézomètres des Aspres.
- « Crise » dans VigiEau désigne un niveau de restriction des usages. Il ne dit rien de l'état du robinet, et une coupure ne peut pas s'en déduire.
- VigiEau n'est pas toujours conforme au texte : la crise de la vallée de la Castellane, inscrite dans l'arrêté en vigueur, n'y figure pas.

| Usage | Faisabilité | Ce qu'on affiche |
|---|---|---|
| Niveau de restriction par commune | oui, donnée officielle | niveau, date, lien vers l'arrêté |
| État des nappes et des sols | oui | écart à la normale, seuils officiels |
| Rejouer la sécheresse de 2022 à 2025 | oui | courbes mesurées et arrêtés successifs |
| Conséquences d'une coupure d'eau choisie par l'utilisateur | oui, comme scénario | habitants touchés, volumes de secours |
| Probabilité ou date d'une coupure | non | rien |
| Îlot de chaleur | partiel | type de quartier (LCZ), sans degrés rue par rue |
| Personnes exposées à la chaleur | partiel | effectifs par carreau de 200 m, jamais de personnes |
| Décès attendus par commune | non | chiffre départemental avec fourchette |

## 2. Données

| Nom | Producteur | URL d'accès | Format | Résolution | Couverture du 66, date | Licence | Test fait |
|---|---|---|---|---|---|---|---|
| VigiEau, état du jour | Ministère de la Transition écologique | `https://api.vigieau.gouv.fr/api/zones/departement/66` ou `/api/zones?commune=66136` | JSON | zone d'alerte ou commune | 23 zones ; arrêté du 04/12/2026 | Licence Ouverte 2.0 | 200, 172 ko ; appel possible depuis un navigateur ; 300 requêtes au plus par fenêtre |
| VigiEau, carte des zones | idem | fichier PMTiles listé dans [la fiche data.gouv](https://www.data.gouv.fr/datasets/donnee-secheresse-vigieau) | PMTiles, 24 Mo | zone | France, chaque jour | Licence Ouverte 2.0 | 206 en lecture partielle, utilisable tel quel dans une carte web ; le GeoJSON pèse 125 Mo |
| VigiEau, niveaux par commune et par jour | idem | `restrictions-communes-2026.zip`, même fiche | JSON zippé, 14 Mo | commune, jour | 226 sur 226, du 01/01 au 29/12/2026 | Licence Ouverte 2.0 | 200, lu ; l'historique complet pèse 598 Mo, non lu |
| Arrêtés sécheresse depuis 2012 | idem | CSV annuels, même fiche | CSV | arrêté et zone | oui | Licence Ouverte 2.0 | 200, lus pour 2022 à 2026 |
| Piézométrie ADES | BRGM, syndicat des nappes, Département | `https://hubeau.eaufrance.fr/api/v1/niveaux_nappes/stations?code_departement=66` et `/chroniques?code_bss=…` | JSON | point, jour | 105 stations, une cinquantaine actives en 2026 ; mesures jusqu'au 20/12/2026 | [Licence Ouverte](https://hubeau.eaufrance.fr/page/conditions-generales) | 200 ; la route temps réel `chroniques_tr` répond 200 mais vide sur les deux stations essayées |
| ONDE, assecs des petits cours d'eau | OFB | `https://hubeau.eaufrance.fr/api/v1/ecoulement/observations?code_departement=66` | JSON | point, campagne | 33 stations, 3 432 lignes, 2012 à 24/09/2026 | Licence Ouverte | 200 |
| Prélèvements (BNPE) | Agences de l'eau, OFB | `https://hubeau.eaufrance.fr/api/v1/prelevements/chroniques?code_departement=66` | JSON | ouvrage, année | 2012 à 2024 | Licence Ouverte | 200, 18 811 lignes |
| Réseaux d'eau potable et communes | Ministère de la Santé | `https://hubeau.eaufrance.fr/api/v1/qualite_eau_potable/communes_udi?code_commune=66136&annee=2026` | JSON | réseau de distribution | 226 communes, 261 réseaux | Licence Ouverte | 206, lu |
| SISPEA, services d'eau | OFB, collectivités | `https://www.services.eaufrance.fr/documents/openData/SISPEA_FR_2024_AEP.zip` | XLS zippé, 12 Mo | service | 176 services de distribution, 168 renseignés | [Licence Ouverte 2.0](https://www.data.gouv.fr/datasets/services-publics-deau-potable-jeux-de-donnees-exploites-pour-les-rapports-nationaux-sispea-1) | 200 ; **l'ancienne API Hub'Eau `indicateurs_services` répond 410, arrêtée le 10/09/2026** |
| Humidité des sols SIM2 | Météo-France | `https://meteofrance.s3.sbg.io.cloud.ovh.net/data/REF_CC/SIM/QUOT_SIM2_latest.csv.gz` ; mensuel : `…/SIM_MENS/MENS_SIM2_2026.csv.gz` | CSV | 8 km | 70 mailles utiles ; jusqu'au 27/12/2026 ; quotidien depuis 1958 (début non vérifié) | [Licence Ouverte 2.0](https://www.data.gouv.fr/datasets/donnees-changement-climatique-sim-quotidienne) | 200, 20 Mo et 4 Mo par an |
| Zones climatiques locales (LCZ) | Cerema | `lcz-spot-2022-perpignan.zip` dans [la fiche](https://www.data.gouv.fr/datasets/cartographie-des-zones-climatiques-locales-lcz-des-93-territoires-de-plus-de-50-000-habitants-en-france) | SHP, TIF 1,5 m | îlot urbain | 118 communes couvertes à 95 % ou plus, 85 % des habitants ; images de 2022 | Licence Ouverte 2.0 | 200, 100 Mo, lu à distance sans le stocker : 26 298 polygones |
| Indicateurs d'îlot de chaleur | CSTB | `indicateurs-icu.zip` dans [la fiche](https://www.data.gouv.fr/datasets/cartographie-nationale-des-indicateurs-lies-a-lilot-de-chaleur-urbain) | CSV, GPKG | Grand-IRIS | **Perpignan seul**, 11 secteurs | Licence Ouverte 2.0 | 200, 7 Mo |
| Décès en excès, décès attribuables, jours de canicule | Santé publique France | `https://odisse.santepubliquefrance.fr/api/explore/v2.1/catalog/datasets/canicules-exces-de-deces-pendant-les-vagues-de-chaleur-departement/records?where=dep%3D%2266%22` et jeux voisins | JSON | département, année | 2014 à 2025 | Licence Ouverte 2.0 | 200 |
| Population au carreau de 200 m | Insee, Filosofi 2021 | `https://www.insee.fr/fr/statistiques/fichier/8735162/Filosofi2021_carreaux_200m_csv.zip` | CSV | 200 m | 10 970 carreaux ; âges 65-79 et 80 ans et plus, ménages d'une personne | [Licence Ouverte 2.0](https://www.data.gouv.fr/datasets/revenus-pauvrete-et-niveau-de-vie-donnees-carroyees) | 200, 92 Mo, filtré en mémoire |
| Population par âge et commune | Insee, API Melodi | `https://api.insee.fr/melodi/data/DS_RP_POPULATION_PRINC?GEO=COM-66136&TIME_PERIOD=2023` | JSON | commune | recensement 2023 | non vérifiée | 200, sans clé |
| Lieux frais possibles | OpenStreetMap | `https://overpass-api.de/api/interpreter` | JSON | point | voir 3.6 | ODbL | 200 avec un nom de client, 406 sans |
| Température de surface Landsat 8 et 9 | USGS | catalogue `https://planetarycomputer.microsoft.com/api/stac/v1/search`, collection `landsat-c2-l2` | GeoTIFF | 30 m affichés | 12 scènes à moins de 15 % de nuages en juillet et août 2026 | non vérifiée | 200 sur le catalogue ; images non lues |

Accès impossibles ce jour : site de la préfecture (refuse les requêtes automatiques), Legifrance et ARS Occitanie (403), manuel Sphere (403). Les arrêtés de la préfecture se lisent quand même par les liens que donne VigiEau.

Clé technique : dans VigiEau, un même code sert à plusieurs zones (`76_66_1` désigne l'Agly amont en surface et la côte nord en nappe). Il faut utiliser le couple type et code.

## 3. Méthode et valeurs

### 3.1 Niveaux de restriction

L'[arrêté cadre du 27/04/2026](https://regleau.s3.gra.perf.cloud.ovh.net/arrete-cadre/30699/2026-117-0007_compress.pdf) (document scanné, lu à l'œil) fixe les règles :

- 14 zones d'alerte, 7 pour les eaux de surface et 7 pour les nappes ;
- passage au niveau supérieur : au moins 5 jours de suite sous le seuil ; retour au niveau inférieur : au moins 10 jours de suite au-dessus ;
- les seuils ne déclenchent rien automatiquement, le préfet décide après avis du comité ressource en eau ;
- pour les usages ni agricoles ni industriels, on applique le niveau le plus sévère entre surface et nappe, y compris pour l'eau du réseau ;
- l'eau potable, la santé et la sécurité civile restent prioritaires, même en crise.

**Corrigé au contrôle.** L'arrêté cadre du 27/04/2026 a été modifié le 6 mai 2026 (arrêté DDTM/SER/2026-126-0001), qui remplace ses annexes 3 et 4 à cause d'erreurs dans la liste des communes par zone de nappe. Ce texte est cité dans les visas de l'arrêté du 04/12/2026, p. 2 ; je ne l'ai pas ouvert (**non vérifié**). Le PDF d'avril contient donc des listes fausses : Tresserre et Vivès y sont en « Nappes Tech », alors que l'annexe 1 de l'arrêté du 04/12/2026 et VigiEau les placent en « Aspres-Réart », en crise. Ne pas coder les zones d'après le PDF d'avril.

Le niveau « AEP » de VigiEau est donc le plus sévère des deux autres (le fichier des arrêtés l'indique : `ressource_aep_communique = max`). Il ne mesure pas la capacité à fournir de l'eau potable.

État au 29/12/2026, calculé sur les fichiers communaux et la population 2023 :

| Niveau « AEP » | Communes | Habitants de ces communes |
|---|---|---|
| Crise | 29 | 63 028 |
| Alerte renforcée | 48 | 116 861 |
| Alerte | 70 | 84 978 |
| Vigilance | 77 | 226 784 |
| Aucun | 2 | 5 204 |

Les 29 communes en crise forment le secteur Aspres-Réart, dont Canohès, Pollestres, Cabestany et Bages. Perpignan est en vigilance. L'[arrêté en vigueur](https://regleau.s3.gra.perf.cloud.ovh.net/arrete-restriction/38609/ab0e1cb4-a690-4a18-a8ef-edb02658bff9/AP-2026-338-0002-avec-annexes-compress%C3%83%C2%A9.pdf) mentionne aussi des « tensions constatées dans une vingtaine de communes » pour l'eau potable, sans les nommer. Je n'ai pas trouvé la liste.

### 3.2 Nappes

L'arrêté cadre reprend l'indicateur piézométrique standardisé (IPS) : le niveau du moment comparé à l'historique 1991-2020 de la même décade, ramené à une loi normale. Seuils des nappes, lus dans le [bulletin du syndicat du 17/12/2026](https://nappes-roussillon.fr/wp-content/uploads/2026/12/Bulletin_17_decembre_2026.pdf) :

| Niveau | IPS | Fréquence visée par l'arrêté |
|---|---|---|
| Vigilance | −0,25 | une année sur 3,5 |
| Alerte | −0,55 | palier intermédiaire autour de 5 ans |
| Alerte renforcée | −0,84 | palier intermédiaire autour de 5 ans |
| Crise | −1,28 | une année sur 8 à 10 |

**Corrigé au contrôle.** Les deux colonnes ne s'accordent pas. Avec la loi normale qui définit l'IPS, −0,25 correspond à une année sur 2,5, −0,55 à une sur 3,4, −0,84 à une sur 5 et −1,28 à une sur 10. La fréquence « une année sur 3,5 » convient donc au seuil d'alerte, pas à celui de vigilance. Ne pas afficher la fréquence de la vigilance avant d'avoir interrogé le syndicat des nappes (calcul sur la loi normale ; arrêté cadre, annexe 6, p. 28, et bulletin du 17/12/2026).

L'annexe 7.2 donne ces seuils en mètres NGF, par décade, pour chaque piézomètre de référence. C'est la version à coder. Pour les autres points, calcul simple : IPS ≈ (niveau − moyenne) / écart-type sur la même décade.

### 3.3 Sols

L'indice SWI vaut 0 au point de flétrissement et 1 à la capacité au champ, sur environ 2 m de sol. Sa version standardisée SSWI est classée ainsi par [Météo-France](https://static.data.gouv.fr/resources/donnees-changement-climatique-sim-quotidienne/20261105-160056/donnees-climatologiques-presentation-spi-sswi-20261105.pdf) : −0,84 à −1,28 modérément sec, −1,28 à −1,75 très sec, −1,75 ou moins extrêmement sec (plus de 25 ans).

Au 27/12/2026, SSWI décadaire de −1,31 à Perpignan, −1,28 à Canohès et −1,83 à Prades. Les sols sont très secs à l'est et extrêmement secs dans le Conflent (deux valeurs sont proches d'une limite de classe).

### 3.4 Chaleur et santé

- **Seuils d'alerte du 66** : moyennes sur 3 jours de 23 °C la nuit et 35 °C le jour, dépassées ensemble. Valeurs reprises de la note `meteo-vent-pluie.md` (plan ORSEC de 2022), non relues ici.
- **Risque national** : passer de 19,8 à 28,5 °C (température moyenne du jour, à confirmer dans le texte intégral) multiplie la mortalité par 1,25 (1,21 à 1,30) sur 2004-2019 et par 1,31 (1,24 à 1,38) sur 2020-2022 ([Pascal et al. 2024, résumé](https://doi.org/10.1186/s12982-024-00164-3)).
- **Part attribuable** = 1 − 1/risque relatif, soit 20 à 24 % pour cet écart de température.

Décès dans le 66, tous âges ([décès attribuables](https://odisse.santepubliquefrance.fr/explore/dataset/canicules-deces-attribuables-a-la-chaleur-pendant-l-ete-et-pendant-les-vagues-de-chaleur-departement/), [décès en excès](https://odisse.santepubliquefrance.fr/explore/dataset/canicules-exces-de-deces-pendant-les-vagues-de-chaleur-departement/)) :

| Année | Jours de canicule | Attribuables à la chaleur, 1er juin au 15 sept. | Dont pendant les canicules | En excès pendant les canicules |
|---|---|---|---|---|
| 2018 | 12 | 52 (25 à 77) | 35 (27 à 41) | 111 |
| 2022 | 15 | 116 (42 à 183) | 59 (18 à 93) | 126 |
| 2023 | 7 | 71 (26 à 111) | 24 (0 à 41) | 14 |
| 2024 | 12 | 62 (24 à 97) | 43 (13 à 68) | 0 chez les 75 ans et plus ; tous âges absent |
| 2025 | 18 | 101 (24 à 159) | 68 (2 à 114) | 40 |

Sur 2014-2025, la somme des estimations centrales donne 564 décès attribuables, dont 255 pendant les canicules. Plus de la moitié surviennent donc hors canicule. En 2025, la chaleur représente 6 % des décès de l'été dans le 66, la part la plus forte d'Occitanie ([bilan 2025](https://www.santepubliquefrance.fr/sites/default/files/rdd/document/bullreg_chaleur_occitanie_bilan_2025_vf.pdf)).

Santé publique France précise que les deux indicateurs « ne sont pas comparables de par leur construction ». En 2018, l'un donne 35 décès et l'autre 111. L'excès compte aussi les 3 jours qui suivent chaque canicule, et toutes les causes. On affiche l'un ou l'autre, avec son nom.

### 3.5 Îlot de chaleur et personnes exposées

Superficies par classe dans l'emprise LCZ de Perpignan (calcul maison, 1 832 km²) : bâti compact 5 km², bâti ouvert 45 km², grandes emprises d'activité 13 km², bâti dispersé 49 km². Le reste est naturel, agricole, en eau ou en sol revêtu. À Perpignan, le bâti compact couvre 2 km². La plupart des villages n'en ont que quelques hectares, en centre ancien.

Le CSTB estime l'intensité maximale de l'îlot de chaleur d'été entre 5,5 et 7,7 °C selon le secteur de Perpignan, avec 27 % de plus de 65 ans et 52 % de ménages d'une personne en moyenne des secteurs. Il s'agit d'un maximum calculé. L'erreur moyenne annoncée (0,7 à 0,9 °C) vient d'une comparaison avec un autre modèle sur Paris et d'un calage sur 41 quartiers européens. La notice ne cite aucune mesure faite à Perpignan.

Croisement d'essai entre les carreaux Insee et les LCZ : environ 38 000 personnes, dont 9 000 de 65 ans et plus, ont le centre de leur carreau en bâti compact. Le résultat n'est pas utilisable tel quel : 22 % des habitants de Perpignan tombent en classe « sol revêtu », parce que le centre du carreau est sur une rue. Il faut répartir la population sur les bâtiments d'habitation du carreau, puis lire la LCZ de chaque bâtiment.

Dans le 66, 136 677 personnes ont 65 ans et plus (27,5 %), dont 39 648 ont 80 ans et plus (recensement 2023).

### 3.6 Lieux frais

OpenStreetMap, au 28/12/2026 dans le 66 : 425 points d'eau potable, 387 parcs, 152 bibliothèques, 112 piscines publiques ou réservées à des clients, 446 lieux de culte, 159 supermarchés ou centres commerciaux, 175 lieux signalés climatisés. La couverture est inégale selon les communes. Je n'ai trouvé aucune liste officielle de lieux frais du 66 dans data.gouv. Horaires, climatisation et ouverture en canicule sont à confirmer par la mairie.

En alerte sécheresse et au-delà, les douches de plage sont interdites et les fontaines en circuit ouvert arrêtées, sauf un point d'eau potable accessible. Un lieu « frais » peut donc cesser de l'être quand sécheresse et canicule se cumulent.

### 3.7 Scénario de coupure d'eau

L'utilisateur choisit un réseau et une durée. L'outil calcule des conséquences, jamais une probabilité.

1. **Qui est touché** : communes reliées au réseau. Dans le 66, 21 réseaux sur 261 desservent plusieurs communes (10 au plus), et 160 communes n'ont qu'un réseau.
2. **Volume de secours** = habitants présents × litres par jour × jours. Repères [OMS, note technique 9](https://cdn.who.int/media/docs/default-source/wash-documents/who-tn-09-how-much-water-is-needed.pdf) : 2,5 à 3 L pour boire et manger, 7,5 à 15 L au total pour la survie ; 40 à 60 L par patient hospitalisé ; 3 L par élève.
3. **Consommation normale**, pour comparer : 166 L par habitant et par jour en moyenne départementale, activités et tourisme compris (30,2 Mm³ en 2024) ; 133 L à Perpignan pour l'usage domestique (SISPEA, calcul maison).
4. **Autonomie** = volume utile du réservoir / débit distribué. Le volume est fourni par le service d'eau et reste dans son espace privé.

| Commune | Habitants 2023 | À boire (3 L) | Survie haute (15 L) | Domestique normal (133 L) |
|---|---|---|---|---|
| Canohès | 6 616 | 20 m³/j | 99 m³/j | 880 m³/j |
| Perpignan | 121 616 | 365 m³/j | 1 824 m³/j | 16 200 m³/j |

Ces volumes sont ceux des résidents. Sur la côte en été, il faut la population présente. Aucun volume réglementaire français n'a pu être lu : à demander à l'ARS ou au service de protection civile de la préfecture.

Contexte : prélèvements pour l'eau potable de 48,6 Mm³ en 2022, 43,7 en 2023 et 44,2 en 2024 (BNPE). Rendement médian des réseaux de 70 % en 2024 ; 54 services sur 168 sont sous 65 %.

## 4. Cas de validation

**Seuils des nappes (réussi pour les Aspres).** Moyennes par décade de Hub'Eau comparées à l'annexe 7.2.

| Piézomètre | 11 au 20/12/2026 | Seuil de crise | Niveau calculé | Bulletin du 17/12 |
|---|---|---|---|---|
| Ponteilla (Nyls) | 51,82 m | 52,359 m | crise | crise, IPS −2,00 |
| Terrats | 102,21 m | 102,492 m | crise | crise, IPS −1,53 |
| Perpignan | 47,66 m | 47,081 m | vigilance, à la limite | aval « entre la normale et l'alerte » |

Avec la formule simple, je trouve −2,02 à Nyls et −1,44 à Terrats, proches des valeurs publiées. Les deux points sont en crise sur toutes les décades testées de 2023 à 2026, comme leur zone dans les arrêtés (les seuils de 2026 sont ici appliqués aux années passées). En revanche, le piézomètre de Perpignan reste « normal » en 2023, alors que sa zone était en crise et que celui de Bompas l'indiquait. Un seul piézomètre ne suffit pas.

**Sécheresse 2022-2024.** Maille de Perpignan : 331 mm de pluie en 2022, 260 en 2023, 569 en 2024. SSWI sur 12 mois en décembre : −1,15, −4,43, −2,10. Les nappes réagissent avec retard : le niveau moyen annuel de Nyls baisse de 53,19 m (2022) à 50,09 m (2025) et remonte à 52,10 m en 2026. La crise touche 9 zones le 09/05/2023 et dure encore dans l'arrêté du 29/10/2024.

**Assecs ONDE.** Août 2023 : 10 stations à sec sur 33. Août 2026 : 3 sur 33.

**Jours de canicule (partiel).** Avec les seuils 23 et 35 °C à la station de Perpignan, je compte 70 jours de 2004 à 2025, contre 96 pour Santé publique France. Le résultat est identique 13 années sur 22, dont 2025 (18 jours) et 2023 (7), mais il est trop bas en 2022 (9 contre 15). La règle exacte de décompte reste à demander.

**Tendance de la chaleur.** Station de Perpignan : 0,9 jour par an à 35 °C ou plus en 1951-1980, 2,9 en 1991-2020, 10,4 en 2015-2026. En 2026, 33 jours et 84 nuits à 20 °C ou plus.

**VigiEau contre arrêté (écart trouvé).** L'article 2 de l'arrêté du 04/12/2026 classe en crise la vallée de la Castellane (Mosset, Molitg-les-Bains, Campôme, Catllar). L'API renvoie « vigilance » pour ces quatre communes. Autres défauts : à Canohès, le niveau « AEP » passe de vigilance à crise ou l'inverse onze fois entre le 02/08 et le 16/11/2026 (neuf en août, deux en novembre) sans que celui de la nappe change, et du 16/07 au 01/08 il reste en vigilance alors que la nappe est en crise (corrigé au contrôle sur `restrictions-communes-2026.zip`, § 2) ; à Perpignan, l'arrêté du 04/12 n'apparaît que le 07/12.

## 5. Limites et ce qu'il ne faut pas affirmer

- Pour une commune en crise, écrire « restrictions d'usage de niveau crise », jamais « plus d'eau ».
- VigiEau est indicatif. Son producteur écrit que « seules les publications légales font foi ». Toujours afficher la date et le lien vers l'arrêté.
- Ne pas annoncer de coupure probable. Interconnexions, réserves et forages de secours ne sont pas publics, et n'ont pas à l'être ici.
- Ne pas donner de décès par commune. Les effectifs sont trop petits. Les fourchettes départementales sont déjà larges (2 à 114 en 2025). Une canicule n'entraîne pas toujours un excès de décès : l'Occitanie n'en a pas eu du 27/07 au 20/08/2026 ([première estimation](https://www.santepubliquefrance.fr/climat/fortes-chaleurs-canicule/bulletin-national/canicule-et-sante-exces-de-mortalite-durant-lepisode-de-canicule-du-27-juillet-au-20-aout-2026)).
- Une LCZ décrit une forme de quartier. Le Cerema parle de « pré-diagnostic ». Elle ne donne ni la température de l'air ni celle des logements. Une température de surface vue par satellite le matin ne la donne pas non plus.
- La montagne et la côte Vermeille ne sont presque pas couvertes par les LCZ : il manque Céret, Prades, Port-Vendres, Banyuls-sur-Mer et Amélie-les-Bains.
- Le SSWI de −4,43 ne doit pas être traduit en durée de retour. Il indique que 2023 sort de tout ce qui a été simulé en 1991-2020. L'échelle est bornée vers −4,75.
- Une maille SIM fait 8 km. Plusieurs communes partagent la même valeur.
- Les données ont des trous : 65 % des carreaux Insee du 66 (11 % de la population) ont des valeurs imputées ; en 2024, 123 Mm³ de prélèvements n'ont pas d'usage renseigné ; dans SISPEA, 167 services sur 176 sont publiés sans vérification et la population desservie totale (673 000) compte des habitants en double.
- Deux échelles peuvent donner deux messages. Le BRGM juge les sables du Roussillon « modérément bas » au 01/12/2026 alors que le secteur des Aspres est en crise : le premier décrit toute la nappe, le second un secteur.
- **Non vérifié** : seuils de canicule après 2022, îlot de chaleur mesuré à Perpignan, communes ayant subi une rupture d'eau, volumes de secours français, projections climatiques.
- **À ne pas publier** : captages et forages d'eau potable, réservoirs, réseaux les plus fragiles.

## 6. Cas d'usage

1. **Tableau de bord sécheresse d'une commune.** Niveau de restriction, nappe, sol et petits cours d'eau sur une page, avec les dates. Crédible tout de suite.
2. **Exercice « coupure d'eau de trois jours ».** La commune choisit le réseau et la durée. L'outil donne les habitants touchés, les volumes à livrer et les établissements à servir d'abord. Il prépare un plan communal de sauvegarde. Les réserves réelles sont saisies par le service d'eau, en accès restreint.
3. **Carte d'exposition à la chaleur.** Personnes âgées et ménages d'une personne par carreau, type de quartier, distance à pied au lieu frais ouvert le plus proche. Elle sert à placer un lieu frais ou des arbres. Le registre communal des personnes fragiles ne doit jamais y entrer.
4. **Rejouer 2022-2025.** Montrer aux élus le décalage entre la pluie, le sol, la nappe et l'arrêté, avec les mesures réelles.

Ordre conseillé : 1 et 4 d'abord, puis 2 avec un service d'eau volontaire, puis 3 une fois la population répartie par bâtiment.

## 7. Sources

- Préfecture des Pyrénées-Orientales, arrêté cadre sécheresse DDTM/SER/2026-117-0007 du 27/04/2026 : https://regleau.s3.gra.perf.cloud.ovh.net/arrete-cadre/30699/2026-117-0007_compress.pdf
- Préfecture, arrêté de restrictions DDTM/SER/2026-338-0002, en vigueur du 04/12/2026 au 31/01/2027 : lien au § 3.1
- VigiEau, API : https://api.vigieau.gouv.fr/swagger ; données : https://www.data.gouv.fr/datasets/donnee-secheresse-vigieau
- Hub'Eau, API nappes, écoulement, prélèvements, eau potable : https://hubeau.eaufrance.fr/ ; arrêt de l'API des services : https://hubeau.eaufrance.fr/page/api-indicateurs-services
- Syndicat mixte des nappes du Roussillon, suivi : https://nappes-roussillon.fr/observatoire-des-nappes/observatoire-du-niveau-des-nappes/ ; bulletin du 17/12/2026 : lien au § 3.2
- BRGM, nappes au 01/12/2026 : https://www.brgm.fr/fr/actualite/communique-presse/nappes-eau-souterraine-au-1er-decembre-2026
- OFB, SISPEA, téléchargement : https://www.services.eaufrance.fr/pro/telechargement
- Météo-France, SIM quotidien : https://www.data.gouv.fr/datasets/donnees-changement-climatique-sim-quotidienne ; mensuel : https://www.data.gouv.fr/datasets/donnees-changement-climatique-sim-mensuelle ; notice SPI et SSWI : lien au § 3.3
- Météo-France, températures quotidiennes du 66 : https://meteofrance.s3.sbg.io.cloud.ovh.net/data/synchro_ftp/BASE/QUOT/Q_66_previous-1950-2024_RR-T-Vent.csv.gz
- Cerema, LCZ : https://www.data.gouv.fr/datasets/cartographie-des-zones-climatiques-locales-lcz-des-93-territoires-de-plus-de-50-000-habitants-en-france
- CSTB, indicateurs d'îlot de chaleur et notice : https://www.data.gouv.fr/datasets/cartographie-nationale-des-indicateurs-lies-a-lilot-de-chaleur-urbain
- Santé publique France, Odissé : https://odisse.santepubliquefrance.fr/ ; bilan Occitanie de l'été 2025 (26/02/2026) et bulletin du 16/09/2026 : liens aux § 3.4 et 5
- Pascal et al. 2024, Discover Public Health, résumé lu par Crossref (texte intégral en erreur 503) : https://doi.org/10.1186/s12982-024-00164-3
- OMS et WEDC, note technique 9, juillet 2013 : lien au § 3.7
- Insee, carreaux de 200 m 2021 : https://www.insee.fr/fr/statistiques/8735162 ; API Melodi, catalogue : https://api.insee.fr/melodi/catalog/all
- OpenStreetMap, extraction Overpass du 28/12/2026 : https://www.openstreetmap.org/copyright
