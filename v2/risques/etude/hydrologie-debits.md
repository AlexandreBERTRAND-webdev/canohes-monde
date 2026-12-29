# Débits de référence dans les Pyrénées-Orientales

Sources ouvertes et accès testés le 29/12/2026. « Notre calcul » signale un chiffre produit pour cette étude, à ne pas présenter comme une valeur officielle. « Non vérifié » signale une source que nous n'avons pas pu ouvrir. Débits de pointe en m³/s, surfaces (S) en km².

## 1. Verdict de faisabilité

Faisable et crédible pour la Têt aval, l'Agly aval, le Tech, le Réart, la Massane, la Baillaury et le Boulès : l'État a publié des débits Q10 à Q1000 (rapport TRI de 2014, PPRI de 2025) et les mesures des stations sont ouvertes et rejouables par API.

Partiel pour les petits cours d'eau sans station : une loi régionale Q100 = a × S^0,70 donne l'ordre de grandeur à un facteur 2 près. C'est suffisant pour une animation pédagogique et trop peu pour un zonage.

Non crédible à ce stade pour les crues rares de Cerdagne, du Capcir et de la haute Têt. Aucun Q100 officiel n'a été trouvé pour le Sègre, le Carol, l'Angoustrine ou l'Aude dans le 66, et la loi de la plaine y dépasse les stations d'un facteur 3 à 20 environ.

Le résultat le plus important pour l'outil : les quantiles calculés automatiquement par HydroPortail sont environ 1,3 à 5 fois plus faibles que les débits retenus par l'État pour la crue centennale, parce que les séries commencent vers 1970 et ratent 1940. **Corrigé au contrôle** : ce n'est pas la seule cause. À Perpignan, la station mesure depuis 1976-1978 une Têt écrêtée par le barrage de Vinça. Pour septembre 1992, le PAPI Têt (tableau 3, § 2.1.4) estime 2 120 m³/s en débit naturel contre 1 190 observés (1 110 dans le TRI). L'Agly aval est dans le même cas depuis 1994. Pour le Q100, il faut prendre les études, pas l'extrapolation des stations, et ne pas mélanger débit naturel et débit écrêté.

## 2. Données

| Nom | Producteur | URL d'accès exacte | Format, résolution | Couverture du 66 | Date | Licence | Test fait |
|---|---|---|---|---|---|---|---|
| API Hydrométrie v2, sites | Hub'Eau (OFB, BRGM), données SCHAPI et DREAL | https://hubeau.eaufrance.fr/api/v2/hydrometrie/referentiel/sites?code_departement=66&size=500 | JSON, point par site, champ `surface_bv` | 133 sites | temps réel | Licence Ouverte Etalab | 200, 133 lignes |
| API Hydrométrie v2, stations | idem | https://hubeau.eaufrance.fr/api/v2/hydrometrie/referentiel/stations?code_departement=66&size=500 | JSON | 105 stations, dont 64 en service | temps réel | idem | 200, 105 lignes |
| API Hydrométrie v2, pointe du jour (`QIXnJ`) et débit moyen du jour (`QmnJ`) | idem | https://hubeau.eaufrance.fr/api/v2/hydrometrie/obs_elab?code_entite=Y065501001&grandeur_hydro_elab=QIXnJ&size=20000 | JSON, une valeur par jour, en l/s | stations du 66 | depuis 1966-1970 selon la station | idem | 200, 18 662 valeurs pour le Verdouble |
| API Hydrométrie v2, temps réel | idem | https://hubeau.eaufrance.fr/api/v2/hydrometrie/observations_tr?code_entite=Y047403001&grandeur_hydro=Q&size=2 | JSON, pas de quelques minutes | stations en service | direct | idem | 206 (réponse paginée, normale), débit de 5 h 50 le jour même |
| Ajustements de crue « Q-X (CRUCAL) » | HydroPortail (SCHAPI) | https://www.hydro.eaufrance.fr/sitehydro/Y0474030/crucal/statistique/resultat | HTML, JSON dans l'attribut `data-result` | 82 sites interrogés, 36 avec un ajustement, 13 avec 30 ans ou plus | recalcul quotidien | Licence Ouverte (mentions légales) | 200. L'export JSON officiel renvoie vers `/login` (302), non utilisé |
| Rapport du TRI de Perpignan et Saint-Cyprien | DREAL, DDTM 66 | https://www.rhone-mediterranee.eaufrance.fr/sites/sierm/files/content/2018-08/TRI_PERPIGNAN_RAPPORT.pdf | PDF, 73 p. | Agly, Têt, Réart et Tech aval | mars 2014 | non précisée | 200, 13,2 Mo, lu |
| PPRI de Peyrestortes, rapport de présentation | DDTM 66 | https://www.georisques.gouv.fr/donnee-risques/PPR/Fiche-ppr/pprn/PPRN-I_2023_0130/document/57182368-45c7-495a-afea-f61d6e9d0a98 | PDF, 102 p. | tout l'axe Agly depuis Caramany, Roboul, Llobère | juillet 2025 | non précisée | 200, 13,1 Mo, lu |
| PPRI de Perpignan, rapport de présentation | DDTM 66 | https://www.georisques.gouv.fr/donnee-risques/PPR/Fiche-ppr/pprn/PPRN-Multi_2023_0032/document/33e6e603-4ba5-451e-930a-5b540111d151 | PDF | Têt aval | octobre 2025 | non précisée | 200, lu |
| Dossier PAPI 3 de la Têt | Syndicat mixte de la Têt | https://rhone-mediterranee.eaufrance.fr/sites/sierm/files/content/2020-10/10-2020_SMTBV_PAPI_3_DOSSIER_CANDIDATURE_TOT.pdf | PDF | Têt, Cady, Boulès, affluents | octobre 2020 | non précisée | 200, 34,9 Mo, lu en flux sans copie sur disque |
| PPR d'Argelès-sur-Mer | Préfecture 66 | https://www.georisques.gouv.fr/donnee-risques/PPR/Fiche-ppr/pprn/66RTM20030002/document/d9b01993-044a-44d1-888b-139f3a7e8be5 | PDF | Tech, Massane, ruisseaux d'Argelès | octobre 2008 | non précisée | 200, lu |
| PPR de Céret | Préfecture 66 | https://www.georisques.gouv.fr/donnee-risques/PPR/Fiche-ppr/pprn/66RTM19990004/document/596e7ee9-cee0-41d5-81f0-e6798db211cf | PDF | Tech à Céret, 22 ravins | juin 2008 | non précisée | 200, lu |
| PPR de Banyuls-sur-Mer | DDTM 66 | https://www.pyrenees-orientales.gouv.fr/contenu/telechargement/34183/244968/file/02_Rapport_Presentation_BANYULS.pdf | PDF | Baillaury, ravins urbains | septembre 2021 | non précisée | 200, lu |
| Extraflo, rapport III.8 | EDF, Irstea (INRAE) | https://archives.irstea.fr/extraflo.inrae.fr/wp-content/uploads/2017/11/ExtrafloRapportIII.8_V3.pdf | PDF | Tech à Reynès, SHYREG et SCHADEX comparés | décembre 2012, corrigé août 2013 | non précisée | 200, 2,3 Mo, lu |
| Base SHYREG-Débit | INRAE | https://shyreg.recover.inrae.fr/ | fiches PDF, fichiers texte ; pixel de 1 km² pour le calcul, grille de 50 m | France entière, bassins de 5 à 5 000 km² | 2016 pour la présentation lue | convention à signer, identifiant personnel | 200 mais la page affichée est un contrôle anti-robots. Non contourné, donc aucune valeur extraite de la base |
| EuroMedeFF, crues éclair | HyMeX (article ESSD 2018) | https://doi.org/10.6096/MISTRALS-HyMeX.1493 | fichiers par événement | Verdouble 1999 : 29 sections de 0,35 à 350 km² | 1991-2015 | article en CC BY 4.0 ; jeu de données non vérifié | fiche 200, téléchargement non testé |
| CAMELS-FR | INRAE | https://doi.org/10.57745/WH7FJR | non vérifié | non vérifié | non vérifié | non vérifié | 503, entrepôt en maintenance le jour du test |

Deux erreurs relevées dans le champ `surface_bv` de Hub'Eau : 100 km² pour le Tech à Céret (Y0264010), alors que le TRI donne 487 km², et 366 km² pour le Tech à la Baillanouse (Y0214010), alors que la station du pont de la Vierge, au village du Tech, est à 132 km². Contrôler chaque surface avec le relief avant de s'en servir.

Piège ajouté au contrôle (requêtes refaites le 29/12/2026) : `obs_elab` plafonne à 20 000 lignes par page. La Têt à Perpignan en compte 20 013 et l'Agly au Mas de Jau 20 615 ; une seule requête s'arrête alors au 15/12/2026 pour l'une et au 22/04/2025 pour l'autre, sans message d'erreur. Suivre le lien `next`.

## 3. Débits et méthode

### 3.1 Valeurs des études, à utiliser en priorité

| Cours d'eau et point | S | Q10 | Q30 | Q50 | Q100 | Q1000 | Source |
|---|---|---|---|---|---|---|---|
| Têt à Perpignan | 1 300 | 1 100 | 1 800 | 2 100 | 2 500 | 4 400 | TRI p. 29 |
| Têt à Perpignan, étude de 2020 | 1 300 | | 1 330 | 1 740 | 2 400 | | PAPI Têt, tableau 4 |
| Têt, entrée de Vinça, sans effet du barrage | 940 | | | 1 399 | 1 917 | | Étude BRL pour Perpignan, tableaux 4 et 5 |
| Cady à Vernet-les-Bains | 31 | | | | 200 à 300 | | PAPI Têt p. 29 |
| Boulès à Bouleternère, puis à Millas | n.d., 94 | | | | 274, puis 324 | | PAPI Têt § 2.3 ; surface : étude BRL |
| Agly, sortie du barrage de Caramany | 409 | 330 | 530 | | 823 | | PPRI Peyrestortes p. 75 |
| Agly à Planèzes | 436 | 330 | 540 | | 857 | | idem |
| Agly à la confluence du Maury | 570 | 460 | 670 | | 1 070 | | idem |
| Agly au Mas de Jau | 908 | 950 | 1 400 | | 2 040 | | idem |
| Agly à Rivesaltes, avec barrage | 1 047 | 1 100 | 1 650 | | 2 300 | 3 680 | idem p. 48 et 75 |
| Agly à Rivesaltes, sans barrage | 1 044 | 1 340 | 1 940 | | 2 580 | 3 800 | idem p. 48 |
| Roboul | 66 | 118 | 192 | | 299 | | idem p. 77 |
| Llobère | 23 | 80 | 112 | | 155 | | idem p. 77 |
| Tech à Reynès, SHYREG | 477 | 682 | | | 1 550 | 2 700 | Extraflo, tableau 11 |
| Tech à Reynès, SCHADEX | 477 | 758 | | | 1 695 | 2 666 | Extraflo, tableaux 6 et 17 |
| Tech à Amélie | 376 | 360 | | 1 000 | 2 200 | | PPR Argelès p. 28 |
| Tech à Argelès | 729 | 1 200 | | 2 200 | 3 000 | | PPR Argelès p. 28 |
| Tech à Brouilla | n.d. | 1 400 | 2 300 | | 3 250 | 5 000 | TRI p. 22-23 |
| Réart, aval RD 914 | 145 | 320 | | 530 | 650 | 1 055 | TRI p. 37 et 41 |
| Réart au même endroit, Cemagref 1996 | 145 | 320 | | 440 | 540 | | TRI p. 39, carte |
| Canterrane à Pollestres | n.d. | 100 | | 170 | 210 | 440 | TRI p. 39 et 41 |
| Massane à Argelès | 23,4 | | | | 300 | | PPR Argelès p. 29-30 |
| Rivière de Sorède (Saint-André) | 26,5 | | | | 270 | | PPR Palau-del-Vidre |
| Baillaury à Banyuls | 35,6 | 210 | | | 700 | | PPR Banyuls p. 25-26 |
| Aude à Axat (département 11) | 461 | | | | 330 | | PPRI Haute vallée de l'Aude |

Le TRI utilise pour l'Agly un Q1000 de 4 140 (Q100 × 1,8), au-dessus des 3 680 de l'étude de 2018. Surface d'Axat, corrigé au contrôle : le PPRi l'attribue bien à Axat, « entre Axat et Preixan entre 461 et 1 541 km² », et son tableau 3 donne 461 km² et 331 m³/s pour l'Aude à l'aval d'Axat ; la fiche communale retient 330. Pour le Réart, le TRI (p. 41) situe le Q1000 de 1 055 en amont de la RD 914, et non en aval. Le Q10 de 65 m³/s imprimé dans l'étude BRL pour Vinça est une coquille (Q5 y vaut 415) et n'est pas repris.

Crues extrêmes connues, utiles comme scénarios « déjà arrivés » :

| Crue | Débit de pointe | Période de retour annoncée | Source |
|---|---|---|---|
| Tech à Céret, octobre 1940 | 2 900 à 3 600, plus probable 3 300 ; **littérature : 2 500 à 4 500** (corrigé au contrôle) | 160 ans à Brouilla (TRI) ; 150 à 400 ans en amont d'Amélie (Benech, cité par Extraflo) | PPR Céret p. 27 ; fourchette large : Extraflo § 2.1.2. Le TRI (p. 21) signale qu'un auteur conteste 3 600 et propose 2 500 |
| Cady à Villefranche, octobre 1940 (ajouté au contrôle) | 600 | non donnée | PAPI Têt, tableau 2 |
| Têt à Perpignan, octobre 1940 | 3 600 | 300 ans (TRI 2014), environ 500 ans (PPRI 2025) | TRI p. 27, PPRI Perpignan p. 71-72 |
| Boulès à Casefabre, 1940 | 635 | supérieure à 100 ans | PAPI Têt, tableau 2 |
| Réart, septembre 1992 | 930 à 1 100 | 500 ans | TRI p. 37-38 et 41 |
| Agly à Rivesaltes, novembre 1999 | 2 000 à 2 110 | proche de 100 ans | PPRI Peyrestortes |
| Verdouble à Tautavel, novembre 1999 | 922 (station), 970 (PPRI) | non donnée | Hub'Eau, PPRI Peyrestortes |
| Baillaury, 1971 | 600 | inférieure à 100 ans | PPR Banyuls p. 26 |
| Massane au Mas d'en Tourens, novembre 1999 | 190 (station), 216 à 25 % près (PPR) | un peu plus de 30 ans | HydroPortail, PPR Argelès p. 29 |

### 3.2 Stations : quantiles HydroPortail

Loi de Gumbel sur les maxima par année hydrologique, intervalle de confiance à 95 % entre crochets. HydroPortail précise que ces calculs « n'ont pas été validés par le producteur de la donnée » et ne publie pas de Q100 pour ces séries.

| Code | Station | S | Années | Q10 | Q50 | Plus forte crue de l'échantillon |
|---|---|---|---|---|---|---|
| Y0004010 | Sègre à Saillagouse | 33 | 28 | 6,0 [5 ; 7] | 8,2 [6 ; 10] | 10,5 (2014) |
| Y0025010 | Rahur à Angoustrine | 45 | 17 | 14 [11 ; 19] | | 21 (2024) |
| Y0045010 | Quérol (Carol) à Porta | 110 | 16 | 31 [24 ; 40] | | 39 (2016) |
| Y1012021 | Aude à Puyvalador, débit moyen du jour seulement | 134 | 76 | 21 | 28 | 31 (1963) |
| Y0404010 | Têt à Mont-Louis | 45 | 35 | 11 [9 ; 13] | 15 [12 ; 19] | 23 (2020) |
| Y0424010 | Têt à Serdinya | 424 | 49 | 112 [87 ; 137] | 171 [133 ; 212] | 301 (1992) |
| Y0436420 | Cady à Corneilla-de-Conflent | 60 | 44 | 60 [47 ; 77] | 94 [74 ; 119] | 200 (1992) |
| Y0444010 | Têt à Marquixanes | 834 | 43 | 332 [255 ; 420] | 514 [396 ; 648] | 1 000 (1992) |
| Y0466005 | Boulès à Ille-sur-Têt | 91 | 19 | 63 [43 ; 89] | | 93 (2020) |
| Y0474030 | Têt à Perpignan, pont Joffre (libellé officiel : « La Têt [partielle] ») | 1 300 | 51 | 739 [584 ; 903] | 1 131 [883 ; 1 389] | 1 280 (2020) |
| Y0325010 | Canterrane à Terrats | 31 | 39 | 47 [34 ; 60] | 73 [54 ; 94] | 96 (1995) |
| Y0334001 | Réart à Saleilles | 145 | 16 | 172 [108 ; 258] | | 245 (2014) |
| Y0115410 | Massane à Argelès | 17,2 | 51 | 74 [57 ; 94] | 117 [92 ; 148] | 190 (1999) |
| Y0105220 | Baillaury à Banyuls | 28 | 16 | 83 [52 ; 126] | | 144 (2019) |
| Y0204010 | Tech à La Preste | 18,8 | 31 | 12 [10 ; 15] | 18 [14 ; 22] | 17 (2018) |
| Y0244040 | Tech à Amélie-les-Bains | 376 | 39 | 272 [212 ; 337] | 404 [310 ; 509] | 606 (1987) |
| Y0245210 | Mondony à Amélie | 32 | 33 | 89 [67 ; 116] | 137 [102 ; 180] | 122 (1992) |
| Y0255020 | Ample à Reynès | 47,8 | 34 | 68 [49 ; 89] | 109 [80 ; 144] | 132 (1987) |
| Y0284060 | Tech à Argelès | 729 | 12 | 626 [389 ; 941] | | 822 (2020) |
| Y0624020 | Agly à la Clue de la Fou | 216 | 12 | 260 [156 ; 381] | | 354 (2020) |
| Y0625220 | Désix à Ansignan | 157 | 24 | 229 [150 ; 314] | 364 [242 ; 499] | 379 (2020) |
| Y0615040 | Boulzane à Lapradelle | 85 | 21 | 59 [40 ; 84] | 91 [63 ; 130] | 83 (2026) |
| Y0655010 | Verdouble à Tautavel | 305 | 51 | 449 [352 ; 559] | 702 [553 ; 876] | 922 (1999) |
| Y0664040 | Agly au Mas de Jau | 903 | 46 | 849 [661 ; 1 079] | 1 308 [1 008 ; 1 663] | 1 410 (1992) |
| Y0674060 | Agly à Rivesaltes | 1 053 | 15 | 798 [502 ; 1 188] | | 1 020 (2013) |

Ce que donne l'extrapolation de ces lois à 100 ans (notre calcul), face aux études :

| Point | Gumbel prolongé | GEV, mêmes données | Étude officielle |
|---|---|---|---|
| Têt à Perpignan | 1 296 | 1 698 | 2 400 à 2 500 |
| Agly au Mas de Jau | 1 502 | 1 824 | 2 040 |
| Tech à Amélie | 460 | 546 | 2 200 |
| Massane au Mas d'en Tourens | 135 | 218 | environ 240 (300 à Argelès, ramené à 17,2 km²) |
| Verdouble à Tautavel | 809 | 1 129 | aucune trouvée |

Pour le Verdouble, nous proposons donc un Q100 de travail de 800 à 1 150 m³/s, à étiqueter « notre calcul ».

### 3.3 Loi régionale pour un cours d'eau sans station

**Q100 = a × S^0,70**, S en km², Q en m³/s (notre calcul).

| Secteur | a | Bassins ayant servi au calage |
|---|---|---|
| Vallespir, Albères, Côte Vermeille | 31 | 8 points, de 1,65 à 729 km² |
| Conflent aval, Aspres, Réart, plaine de la Têt | 17 | 5 points, de 31 à 1 300 km² |
| Agly, Corbières, Fenouillèdes | 15 | 8 points, de 4,8 à 1 044 km² |

Méthode : régression sur les logarithmes de 21 valeurs de Q100 tirées des études du § 3.1 et du PPR de Céret (ravins des Tins et de la Nogarède). L'exposant libre commun aux trois secteurs vaut 0,71 ; nous l'arrondissons à 0,70. La dispersion résiduelle correspond à un facteur 1,3 (un écart-type). Sans découpage par secteur, on obtient Q100 = 24 × S^0,67 avec un facteur 1,5. La Baillaury sort 1,8 fois au-dessus de la loi de son secteur : sur la Côte Vermeille, afficher la fourchette haute.

Pourquoi un exposant de 0,70 :
- la formule réglementaire du PPRi de l'Aude, département voisin, donne pour les bassins de 20 à 400 km² : Q100 = 0,0436 × Pj100^1,413 × I^0,31 × S^0,793 × L^-0,207 (Pj100 pluie journalière centennale en mm, I pente en m/m, L longueur en km). Comme L croît à peu près comme S^0,6 (loi de Hack, non vérifiée ici), l'exposant effectif sur S est voisin de 0,67 ;
- l'enveloppe des crues éclair méditerranéennes a un exposant de 0,60 (voir plus bas) ;
- la transposition entre deux points d'un même cours d'eau se fait en S^0,8 dans le PPR de Banyuls. Nous gardons 0,8 pour passer d'une station à un point voisin de la même rivière, avec un rapport de surfaces inférieur à 2.

Si l'on dispose de Pj100, de la pente et de la longueur, la formule de l'Aude est préférable à notre loi, car elle tient compte de la pluie locale. L'exposant de L perd son signe dans le texte extrait du PDF ; nous l'avons rétabli en recalculant le tableau du rapport (Salz : 522 contre 518 ; Corneilla : 207 contre 205 ; Faby : 248 contre 250).

Passage aux autres périodes de retour, rapports médians observés dans les études locales (minimum et maximum entre parenthèses) :

| Rapport | Médiane | Nombre de points |
|---|---|---|
| Q10 / Q100 | 0,44 (0,30 à 0,60 ; 0,16 avec le Tech à Amélie) | 16 |
| Q30 / Q100 | 0,71 (0,55 à 0,75) | 11 |
| Q50 / Q100 | 0,81 (0,72 à 0,84 ; 0,45 avec le Tech à Amélie) | 9 |
| Q1000 / Q100 | 1,6 (1,47 à 1,80 ; 2,10 avec la Canterrane) | 7 |

Corrigé au contrôle : les fourchettes d'origine écartaient sans le dire deux points du tableau § 3.1. Le Tech à Amélie donne Q10 / Q100 = 360 / 2 200 = 0,16 et Q50 / Q100 = 0,45 ; la Canterrane donne Q1000 / Q100 = 440 / 210 = 2,10, avec un Q100 de 1996 et un Q1000 de 2013 qui viennent de deux études. En recalculant depuis le seul tableau § 3.1, les médianes sont 0,44 (18 points), 0,69 (11), 0,77 (8) et 1,6 (8). Le Q100 d'Amélie est peut-être à revoir : il double entre 50 et 100 ans dans la source, sans explication.

Exemple : un ravin des Aspres de 12 km² donne Q100 = 17 × 12^0,70 ≈ 97 m³/s, à afficher « 50 à 200 m³/s », Q10 ≈ 43 et Q1000 ≈ 155.

Sous 1 à 2 km², on passe à la méthode rationnelle avec la pluie locale. Le PPR de Céret l'applique à 22 ravins et obtient 20 à 60 m³/s/km² en centennal.

### 3.4 Plafond physique du scénario extrême

- Enveloppe des crues éclair méditerranéennes (Amponsah et al., 2018, figure 4a) : débit spécifique = 120 × S^-0,4, soit **Qmax = 120 × S^0,6**, pour 0,27 à 2 586 km². Pour les bassins alpins et alpins-méditerranéens, le coefficient est 40.
- Francou-Rodier : Q = 10⁶ × (S / 10⁸)^(1 - K/10). Appliqué aux valeurs locales (notre calcul), K vaut 3,8 à 5,1 pour les Q100, avec une médiane de 4,6. Les crues historiques donnent 5,33 pour le Tech à Céret en 1940, 5,24 pour le Tech en plaine, 5,0 pour la Têt en 1940 et pour la Baillaury en 1971, 4,95 pour le Réart en 1992 et 4,6 pour l'Agly en 1999.

Règle proposée : ne jamais dépasser la plus petite de ces deux valeurs, 120 × S^0,6 et Francou-Rodier avec K = 5,40 (soit 209 × S^0,46). La première commande sous environ 50 km², la seconde au-dessus. K = 5,40 est notre choix : il place le plafond à 3 600 m³/s à Céret, le haut de la fourchette donnée par le PPR pour 1940. Ce plafond est donc calé sur la plus forte crue connue et ne prouve pas qu'elle soit la plus forte possible. Certaines publications citées par Extraflo et la SLGRI montent à 4 500 m³/s pour 1940, ce qui le dépasserait (K = 5,58) ; à l'autre bout, 2 500 m³/s donnerait K = 5,1 (ajouté au contrôle). Le plafond dépend donc d'un débit de 1940 qui reste discuté.

| S | Q100, a = 31 | a = 17 | a = 15 | Plafond |
|---|---|---|---|---|
| 5 | 96 | 52 | 46 | 315 |
| 20 | 252 | 138 | 122 | 724 |
| 50 | 479 | 263 | 232 | 1 255 |
| 100 | 779 | 427 | 377 | 1 738 |
| 300 | 1 680 | 921 | 813 | 2 881 |
| 1 000 | 3 903 | 2 140 | 1 888 | 5 012 |

### 3.5 Cerdagne, Capcir, haute Têt

Ne pas appliquer la loi du § 3.3. Le coefficient a (Q100 / S^0,70) y vaut 0,8 à 1,7 d'après les stations (Gumbel prolongé, séries courtes) et 4,5 pour l'Aude à Axat, contre 15 à 31 ailleurs. Afficher Q10 et Q50 des stations, puis « crue rare non chiffrée ». En novembre 1982, le débit moyen du jour a atteint 24 m³/s sur le Rahur et 41 m³/s sur le Quérol ; les pointes instantanées de cette crue ne sont pas dans les échantillons.

### 3.6 Forme de la crue

Pour animer une crue, il faut un hydrogramme. La DDTM prend celui de la crue de 1999 à Rivesaltes et le met à l'échelle du débit voulu (PPRI Peyrestortes p. 76). Rapport entre pointe et débit moyen du jour, pour la crue décennale (notre calcul d'après HydroPortail) : Tech à Argelès 1,6 ; Têt à Perpignan 1,9 ; Agly au Mas de Jau 2,1 ; Canterrane 2,3 ; Cady 2,5 ; Verdouble 2,6 ; Massane 3,3. Sur le Réart, les crues observées donnent 3 à 11 (TRI p. 37-38). Avec un hydrogramme triangulaire contenu dans une journée, la durée totale vaut à peu près 48 h divisées par ce rapport : 15 h pour la Massane, 5 à 16 h pour le Réart. En septembre 1992, la Têt à Perpignan est passée de 40 à 1 115 m³/s en moins de 4 heures (étude BRL).

## 4. Cas de validation

1. Chaîne de calcul. En repartant des pointes journalières de Hub'Eau, notre Gumbel redonne pour le Verdouble Q10 = 451 et Q50 = 706, contre 449 et 702 sur HydroPortail. La chaîne est donc reproductible sans dépendre du site web.
2. Effet d'une crue manquante. Au Mas de Jau, l'échantillon d'HydroPortail ne contient pas novembre 1999, alors que Hub'Eau donne 1 776 m³/s cette année-là. L'inclure fait passer Q100 de 1 502 à 1 636 ; l'étude officielle dit 2 040.
3. Loi régionale hors échantillon. Sur 16 affluents de la haute vallée de l'Aude (2,1 à 197,5 km²) absents du calage, le Q100 du PPRi vaut 0,52 à 1,25 fois notre loi « Corbières », avec une médiane de 0,94. Douze bassins sur seize tombent à moins d'un facteur 1,5, tous à moins d'un facteur 2. Ces valeurs sont elles-mêmes calculées par formule : le test mesure l'accord avec la pratique réglementaire, pas avec des crues mesurées.
4. Enveloppe européenne. Les 15 crues historiques testées atteignent au plus 67 % de 120 × S^0,6 (Tech à Céret, 1940, avec 3 300 m³/s ; 92 % avec les 4 500 m³/s de l'estimation la plus haute).
5. Même crue, deux fréquences. La Têt a atteint 1 280 m³/s à Perpignan le 23/01/2020. Le service de prévision des crues la situe près de 50 ans ; l'étude de 2020 place 1 330 m³/s à 30 ans ; le PPRI de Perpignan de 2025 l'estime « comprise entre 10 et 20 ans » (p. 66, ajouté au contrôle). Trois documents publics, trois réponses de 10 à 50 ans : l'outil doit montrer cet écart.

## 5. Limites et ce qu'il ne faut pas affirmer

- Ne pas écrire « la crue centennale du Tech vaut X ». Selon la méthode, elle va de 1 550 m³/s à Reynès (SHYREG) à 2 200 à Amélie, pourtant en amont, et 3 250 à Brouilla.
- Ne pas présenter la loi régionale comme SHYREG, comme une méthode DDTM ou comme validée par l'État. Ses 21 points viennent d'études, plusieurs sont sur la même rivière, et l'incertitude réelle est donc sous-estimée.
- Ne pas présenter les quantiles d'HydroPortail comme des débits de référence réglementaires. Pour la Têt, la référence du PPRI est la crue de 1940, à 3 600 m³/s.
- Une période de retour est une probabilité annuelle : la crue « 100 ans » a une chance sur cent chaque année et environ une sur quatre en 30 ans.
- Les barrages de Vinça et de l'Agly modifient les débits en aval. Toujours dire « avec » ou « sans » barrage. Le PPRI de l'Agly donne une baisse de 7 à 13 % sur Q100 et de 2 à 4 % sur Q1000 ; selon le TRI, Vinça serait transparent pour une crue de type 1940.
- Les débits supposent de l'eau claire. Charriage, embâcles et ruptures d'embâcles, décisifs en 1940 sur le Tech, ne sont pas dans ces chiffres.
- SHYREG signale ses propres limites, toutes présentes dans le 66 : barrages, karst, neige, bassins frontaliers, zones plates.
- L'effet du changement climatique sur les crues n'a pas été étudié ici.
- Pas de scénario de rupture de barrage ou de digue à partir de cette note, et pas de localisation de points faibles d'ouvrages.
- Restent à demander à la DDTM 66 : les débits du PPRI Basse et Castelnou (étude Cereg), le Q100 du Verdouble, les études de Cerdagne et du Capcir, et un accès SHYREG par convention.

## 6. Cas d'usage

1. Fiche « rivière » par commune : débit en direct (Hub'Eau), Q10 et Q100 de l'étude officielle la plus proche, plus forte crue connue, avec la source et la fourchette.
2. Curseur de scénario (fréquent, moyen, extrême) qui alimente le modèle hydraulique 3D, avec les trois niveaux du TRI là où ils existent.
3. Ordre de grandeur pour un ravin sans station : surface tirée du relief, loi régionale, fourchette à un facteur 2, mention « estimation, ne remplace pas une étude hydraulique ».
4. Exercice de crise ou réunion publique : rejouer 1940, 1992, 1999 ou 2020 avec les débits documentés.

## 7. Sources

Contrôle contradictoire du 29/12/2026. Relus à la source : tableaux du TRI (p. 21 à 41), du PPRI de Peyrestortes, du PPRI de Perpignan, des PPR d'Argelès, de Céret et de Banyuls, d'Extraflo, du PAPI Têt et du PPRi de l'Aude. Refaits : 24 ajustements d'HydroPortail (identiques au tableau § 3.2), l'extrapolation de Gumbel, la régression du § 3.3 (31, 17 et 14 ; exposant libre 0,71 ; facteur 1,31), Francou-Rodier et le plafond. Non recontrôlés : l'essai sur les 16 affluents de l'Aude, les GEV du § 3.2, les temps du § 3.6.

Ouvertes et lues :
- Hub'Eau, API Hydrométrie : https://hubeau.eaufrance.fr/page/api-hydrometrie ; licence : https://hubeau.eaufrance.fr/page/conditions-generales
- HydroPortail : https://www.hydro.eaufrance.fr/ ; licence : https://www.hydro.eaufrance.fr/edito/mentions-legales
- Rapport du TRI, PPRI de Peyrestortes et de Perpignan, PAPI 3 Têt, PPR d'Argelès, Céret et Banyuls, Extraflo III.8 : URL au § 2
- PPR de Palau-del-Vidre : https://www.georisques.gouv.fr/donnee-risques/PPR/Fiche-ppr/pprn/66DDTM20040009/document/c8c77bad-9f11-4b61-905c-30087bc6b156
- PPRi du bassin de la haute vallée de l'Aude (DDTM 11) : https://www.georisques.gouv.fr/donnee-risques/PPR/Fiche-ppr/pprn/11DDTM20130001/document/65ec2d78-777b-412e-ae22-2da465ae2f91
- Étude BRL et Oréade pour la Ville de Perpignan : https://www.mairie-perpignan.fr/sites/default/files/documents/l039etude-brl-oreade-conseil.pdf
- SLGRI Agly : https://rhone-mediterranee.eaufrance.fr/sites/sierm/files/content/2020-10/SLGRI_Agly_Presentation.pdf
- SLGRI Tech et côte rocheuse : https://rhone-mediterranee.eaufrance.fr/sites/sierm/files/content/2020-10/SLGRI_TechCoteRocheuse_Presentation.pdf
- SLGRI Réart : https://rhone-mediterranee.eaufrance.fr/sites/sierm/files/content/2020-10/SLGRI_Reart_Presentation.pdf
- Amponsah et al., 2018, Earth System Science Data, 10, 1783-1794 : https://essd.copernicus.org/articles/10/1783/2018/essd-10-1783-2018.pdf
- Présentation de la base SHYREG au CFBR, 2016 (5 à 5 000 km², niveaux d'accès, limites) : https://barrages-cfbr.eu/IMG/pdf/symposium2016_11_irstea_royet_base_shyreg.pdf
- Révision de la méthode Francou-Rodier en Afrique du Sud, qui définit K et sa zone de validité : https://www.scielo.org.za/j/jsaice/a/brqYcKGsxz8gpmBhPyQWVWK/?lang=en

Non vérifiées :
- Francou et Rodier, 1967, article d'origine : https://core.ac.uk/download/39890201.pdf (403). La formule du § 3.4 vient d'un extrait de recherche de Pegram et Parak, 2004 : https://ajol.info/index.php/wsa/article/view/5087/12678 (403).
- Notice SHYREG de l'INRAE : https://hal.inrae.fr/hal-02598987/document (pas de réponse du serveur).
- Réanalyse récente de la crue de 1940 : https://meetingorganizer.copernicus.org/EGU2020/EGU2020-19767.html (au contrôle, la page répond 200 mais n'affiche qu'un avis de panne de Copernicus, sans le résumé). À relire, elle peut modifier les débits de 1940.
