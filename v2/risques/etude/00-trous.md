# Ce qui cloche encore : contradictions, points faibles, manques, droit

Relecture critique des 30 notes, faite le 29/12/2026. Le tableau des données est dans `00-donnees.md`, la liste des usages dans `00-cas-usage.md`.

« Tranché » veut dire que j'ai rouvert la source pour départager les notes ; la requête est donnée. « Ouvert » veut dire que les notes se contredisent et que personne n'a la réponse ici. Je n'ai pas corrigé les notes elles-mêmes. Le quota de recherches web était épuisé : j'ai travaillé sur les notes, sur les adresses qu'elles citent et sur le code.

## 1. Les dix points les plus graves

1. **Un risque entier manque : les mines.** Aucune des 30 notes n'en parle. La base de l'État classe 39 communes du 66 en « affaissement minier », et le dossier départemental (DDRM, p. 156 à 162) y consacre un chapitre, avec des secteurs bâtis en aléa fort (§ 4.1).
2. **Presque rien n'est validé localement.** Crue, feu, avalanche, chutes de blocs et coupures n'ont aucun rejeu acceptable d'un événement du 66. La crue atteint un CSI de 0,73 sans calage, et diviser le débit par deux ne coûte que 10 à 14 points : ce score ne prouve presque rien. Deux recoupements tiennent, le nombre d'habitants en crue rare et l'intensité du séisme de 1996 à l'épicentre (§ 3).
3. **Les enchaînements ne sont pas étudiés.** Crue après un incendie, barrage naturel par glissement comme à la Baillanouse en 1940, rupture de digue, embâcle, barrages en chaîne. Ce sont ceux qui ont fait les grandes catastrophes d'ici (§ 4.2).
4. **La même crue de la Têt a trois fréquences officielles.** Pour 1 280 m³/s en janvier 2020 : environ 50 ans, 30 ans, ou 10 à 20 ans selon le document (n° 12).
5. **La carte officielle « moyenne » est incohérente.** Elle laisse au sec 21,7 km² que la carte « fréquente » inonde. Afficher les deux sans le dire discrédite l'outil (n° 14).
6. **Le tsunami le plus rapide arrive en 13 à 31 minutes ou en 45 à 80**, selon qu'on croit nos calculs ou la préfecture. C'est la donnée dont dépend une évacuation (n° 20).
7. **Des données centrales n'ont pas de licence claire** : BDIFF (deux mentions opposées), Climadiag, zone tsunami, tuiles ForeFire, avalanches (§ 5.1).
8. **Des sources gratuites interdisent l'usage commercial** : marégraphe par le relais mondial, Open-Meteo, SILAM, Inforoute 66, CCR (§ 5.1).
9. **La note `industriel-tmd` se contredit sur un sujet sensible.** Elle propose un exercice de zone d'effet autour du seul site Seveso seuil haut, puis explique que ce type de carte n'est pas diffusable. L'exercice est à supprimer (n° 6).
10. **Personne n'a été interrogé.** Aucune mairie, ni le SDIS, ni la DDTM. Tous les usages sont des hypothèses.

## 2. Contradictions entre notes

### 2.1 Tranchées pendant cette relecture

| N° | Sujet | Ce que disent les notes | Vérification | À retenir |
|---|---|---|---|---|
| 1 | Plan de prévention de Torreilles | `inondation-officiel` : application anticipée le 14/10/2025. `submersion-trait-de-cote` : 27/04/2026 | `https://www.georisques.gouv.fr/api/v1/gaspar/pprn/PPRN-I_2023_0131` → 200 : prescrit le 26/08/2024, anticipé le **14/10/2025**, enquête publique du 19/10 au 18/11/2026 | La première a raison. L'ancien plan (02/09/2009) reste approuvé ; le nouveau peut l'être bientôt, à revérifier avant toute démonstration |
| 2 | Site de la préfecture, DDRM, SDACR | Dits injoignables ou non trouvés dans `industriel-tmd`, `usages-communes`, `canicule-secheresse-eau`, `ux-crise` ; lus dans `barrages`, `crues-historiques`, `secours` | DDRM → 200, 10,2 Mo ; SDACR → 206 | Les deux sont accessibles. Le DDRM donne la liste des plans communaux : 149 PCS et 156 DICRIM. La base GASPAR n'a que 128 DICRIM |
| 3 | Texte sur les informations sensibles | `reglementaire-autorites` (§ 3.6 et sources) cite l'instruction du 06/11/2017 ; `industriel-tmd` la dit abrogée | `industriel-tmd` a lu les deux textes sur AIDA | Citer l'**instruction du 12/09/2023**. La note réglementaire est à corriger |
| 4 | Débits de Gloria, janvier 2020 | `submersion-trait-de-cote` : Têt 778, Agly 731, Tech 571 m³/s. Autres notes : Têt 1 280 | Hub'Eau, `obs_elab`, moyenne et pointe du jour (tableau ci-dessous) | 778 et 571 sont des **moyennes de la journée**. Le 731 de l'Agly ne correspond ni à la moyenne ni à la pointe. Ne pas s'en servir comme pointe |
| 5 | Rafale de Klaus à Perpignan | `meteo-vent-pluie` : 164 km/h, sans réserve. `tempete-neige-grele` : 184 mesurés, 164 calculés | Champ `STATUS_FXI3S` lu par la seconde note | Citer **184 km/h, rafale instantanée mesurée** |
| 6 | Zones d'effet industrielles | `industriel-tmd` se contredit : cas d'usage n° 3 contre § 5.4 ; § 5.1 « pas de géométrie » contre § 4.1, qui l'a trouvée | Relecture de la note et de `00-cas-usage` (n° 62, à refuser) | Montrer la seule enveloppe officielle du plan. Supprimer l'exercice de surpression, d'autant que les seuils américains d'ALOHA ne sont pas les seuils français |
| 7 | Vent à Ille-sur-Têt, 4 et 5 juillet 2026 | 58-59 km/h ou 50-53 km/h | Fichier horaire de Météo-France : `FXI` 16,1 et 16,4 m/s, `FXI3S` 14,7 et 13,9 m/s | Les deux sont justes : rafale instantanée et rafale sur 3 secondes. Toujours nommer le champ |
| 8 | Logements secondaires et vacants | `seisme-bati` : le fichier `DS_RP_LOGEMENT_PRINC` ne contient que les résidences principales | API Melodi, `DEP-66`, 2023 : 240 478 principales, 100 520 secondaires et occasionnelles, 27 675 vacantes, total 368 673 | Le fichier les contient. Les 97 391 et 27 234 de `seisme-bati` ne comptent que les logements d'avant 2021 |
| 9 | Licence de la BDIFF | LO 2.0 (data.gouv.fr) ou usage commercial interdit | Les deux mentions relues. Le site écrit : « Toutes diffusions ou utilisations à des fins commerciales ou publicitaires sont exclues » (https://bdiff.agriculture.gouv.fr/mentions-legales) | Contradiction chez l'éditeur. **Accord écrit à demander** avant usage dans un produit |
| 10 | Licence des cartes TRI | LO, « non spécifiée » ou « aucune condition » | data.gouv.fr : `notspecified`. Géorisques applique la Licence Ouverte aux données proposées au téléchargement (https://www.georisques.gouv.fr/mentions-legales) | LO défendable, avec source et date. Une confirmation écrite lève le doute |

Débits de Gloria, Hub'Eau (`QmnJ` pour la moyenne, `QIXnJ` pour la pointe), en m³/s :

| Station | Moyenne du 23/01/2020 | Pointe instantanée |
|---|---|---|
| Têt, Y047403001 | 775 | 1 282 |
| Agly, Y067406001 | 651 | 937 (22/01) |
| Agly, Y066404001 | 395 | 682 (22/01) |
| Tech, Y028406001 | 569 | 822 (22/01) |

### 2.2 Encore ouvertes : eau et mer

| N° | Sujet | Désaccord | Ce qu'il faut faire |
|---|---|---|---|
| 11 | Grille d'aléa inondation | `methode-inondation` et `reglementaire-autorites` lisent dans l'arrêté du 05/07/2019 une seule classe sous 0,5 m. `inondation-officiel` reprend la grille de la DDTM, avec une classe sous 0,3 m. La montée « lente » s'arrête à 2 cm/h à Perpignan et à 1 cm/h à Canohès. L'arrêté ne chiffre pas la limite entre lente et rapide | Demander à la DDTM la doctrine de juin 2021. En attendant, nommer la grille affichée |
| 12 | Fréquence de la crue de 2020 | 1 280 m³/s : près de 50 ans (prévision des crues), 1 330 à 30 ans (étude de 2020), 10 à 20 ans (PPRI de Perpignan, 2025) | Afficher la fourchette, jamais une seule valeur |
| 13 | Crue de 1940 | Têt 3 600 m³/s : 300 ans (TRI) ou 500 ans (PPRI). Tech : 2 500 à 7 000 publiés, 2 900 à 3 600 plus plausibles, contestés à la baisse | Le scénario « moyen » de l'État et notre plafond de débit reposent sur ces 3 600. L'écrire |
| 14 | Carte « moyenne » du TRI | Elle omet 21,7 km² inondés par la « fréquente » (`population-enjeux`) | Réunir les emprises à l'affichage et signaler l'anomalie à la DREAL |
| 15 | Réart | Le scénario « moyen » (1992, environ 500 ans) égale ou dépasse le « rare » | Écrire la cause sous la carte |
| 16 | Plafonds de débit | 120·S^0,6 et 209·S^0,46 (`hydrologie-debits`), 97·A^0,6 (`methode-inondation`). Pour le Réart, 145 km² : environ 2 380, 2 060 et 1 920 m³/s | Garder la règle de `hydrologie-debits` |
| 17 | Habitants en zone inondable | Crue rare : 99 254 (État, 2014), 98 857 (recalcul), 113 713 (population 2025), 116 000 (`reseaux-cascade`). Crue moyenne : 79 804, 65 347 ou 77 200 | Les 116 000 viennent de l'ancienne répartition de l'outil, remplacée depuis par les carreaux de l'Insee : refaire les comptes de `reseaux-cascade` |
| 18 | Surfaces | TRI submersion : 20,2 / 39,8 / 53,4 / 64,5 ou 18,5 / 38,2 / 51,6 / 62,6 km². Atlas des zones inondables : 213 communes et 437,5 km², ou 189 et 477 | Fixer une méthode, étangs compris ou non |
| 19 | Niveau de la mer pendant une crue | 1,40 m (modèle de l'Agly), 1,50 ou 2,00 m (TRI). L'écran propose 1,50 m, mais le calcul retombe sur 0,8 m (`src/travailleur.js`, l. 84) ou 0,3 m (`src/calcul/scenario_eau.js`, l. 119) si la valeur manque | Une seule valeur par défaut dans le code |
| 20 | Tsunami par glissement dans un canyon | 45 à 80 min (tableau de la préfecture), 13 à 31 min (deux calculs maison). La hauteur de 1,5 m est reprise de seconde main | Faire trancher par le CENALT ou le BRGM. Ne rien afficher avant |
| 21 | Nombre de communes littorales | 11 (façade), 14 (GASPAR, avec Saint-Hippolyte, Saint-Laurent-de-la-Salanque et Salses-le-Château), 15 (Climadiag) | Dire la définition. Pour la submersion, prendre 14 |
| 22 | Hausse de la mer en 2100 | +62 cm (trajectoire française), 55 ou 74 cm (GIEC). Le niveau centennal actuel de 1,80 m, hors changement climatique, est une déduction de la note | Garder la trajectoire française. Présenter 1,80 m comme calculé par nous |
| 23 | Repères de crues | 500 dont 417, ou 524 dont 437 | Retenir 524 : l'export de l'État se coupe à 500 lignes |

### 2.3 Encore ouvertes : feu, sol, climat, réseaux, usages

| N° | Sujet | Désaccord | Ce qu'il faut faire |
|---|---|---|---|
| 24 | Feu de juillet 2026 | Trois noms (Montalba, Rodès, Trévillach) et six surfaces, de 3 265 à « près de 5 000 » ha | Un seul nom ; surface Copernicus pour les contrôles, avec son heure ; 4 900 ha comme chiffre de la préfecture |
| 25 | Modèles de feu | Sur le même scénario, l'essai ForeFire varie d'un facteur 187 selon le modèle. Les notes `incendie-donnees` et `incendie-modele` ont chacune leur table de combustible | Une table unique, puis le rejeu de Saint-André et de Trévillach avant toute démonstration |
| 26 | Licence de Behave | « Domaine public » (`incendie-modele`) ou aucun fichier de licence (`outils-existants`) | Réécrire les équations d'après les rapports publiés |
| 27 | Faille de la Têt | Moins de 0,02 mm/an (NEOPAL) ou 0,04 à 0,12 (EFSM20). Séisme de 1428 : Mw 6,04 ou 6,5 | Écrire « activité possible, débattue » et montrer les deux magnitudes |
| 28 | Séisme de novembre 1920 | DDRM : le 28, intensité VII. SisFrance : le 18, intensité V | Suivre SisFrance et signaler l'écart à la préfecture |
| 29 | Jours à 35 °C à Perpignan | 10,4 à 11,8 par an mesurés, contre 4 dans Climadiag pour 2030 | Ne pas mettre les deux côte à côte sans expliquer la maille et la période |
| 30 | Pluies extrêmes à Perpignan | Centennale en 1 h : 52 ou 105 mm. En 24 h : 209 à 290 mm. Pluie de 1915 : 389, 435 ou 464 mm | Afficher une fourchette et la méthode |
| 31 | Indice de sécheresse des nappes | La fréquence « une année sur 3,5 » ne colle pas avec le seuil de vigilance. VigiEau oublie la « crise » de la Castellane | Relire l'arrêté du jour ; toujours en donner le lien |
| 32 | RN116 | RD66 depuis le 01/01/2024 (`routes-trafic`, `chantiers-publics`), encore RN116 dans `industriel-tmd` et `secours`. Ce dernier cite une coupure de près de quatre mois en 2020 que `routes-trafic` ne recense pas | Écrire « RD66 (ex-RN116) ». Recouper la coupure de 2020 |
| 33 | Permis de construire | Usage n° 13 de `usages-communes` (préparer une question sur un permis) contre `ux-crise` et `00-cas-usage` n° 49 (à écarter) | Écarter. Renvoyer aux zonages officiels |
| 34 | Commune du test de dommages | `dommages-economie` dit de ne pas publier l'essai sous le nom de la commune, et la nomme | Retirer le nom avant toute sortie du dossier |
| 35 | Date de la loi Matras | 07/10/2021 (`outils-existants`) ou 25/11/2021 (`reglementaire-autorites`) | Garder la seconde, tirée du texte |
| 36 | Temps de trajet | À 5 minutes, 28,1 ou 15,7 % de la population selon le moteur. Notre calcul s'écarte de -11 à +19 % de celui de l'IGN | Montrer des différences avant et après coupure, arrondies |
| 37 | Comptages divers | Centres de secours 41, 44 ou 47 ; campings 173, 179, 190 ou 195 ; EHPAD 52 ou 66 ; stations d'épuration 181 ou 183 ; habitants 496 855 (2023), 503 765 (2025) ou 493 000 (Climadiag) | Retenir 41 (SDIS), 173 (Insee), 52 (FINESS), 181 (Sandre), 503 765, et toujours citer la source |
| 38 | Renvois périmés | `fumees-air` demande une correction déjà faite dans `industriel-tmd` ; `usages-etat-secours-assurance` dit les données Enedis non testées alors que `reseaux-cascade` les a lues en entier | Mettre à jour les deux notes |

**Le code avance plus vite que les notes.** La répartition des habitants jugée fautive par `population-enjeux` a été refaite (`prepare/population.py`, carreaux Insee), sans contrôle indépendant du résultat. Le rattachement au réseau routier n'a pas changé : `creeProche` accepte toujours un nœud sans issue (2 085 sur 102 479 d'après `routes-trafic`).

## 3. Affirmations faibles

| Module | Ce qui fragilise | Conséquence pour l'écran |
|---|---|---|
| Crue 2D | Un seul essai, maille de 50 m, aucun calage, digues rabotées ; une part de l'accord vient d'erreurs qui se compensent, dit la note | « Scénario indicatif », masqué par défaut derrière la carte de l'État |
| Débits rares | La loi régionale du débit centennal repose sur 21 points, à un facteur 2 près ; eau claire, sans embâcles | Toujours une fourchette |
| Submersion | Durées à mi-pic non reproduites ; ni brèche ni érosion pendant la tempête | Niveau statique, méthode de l'État |
| Barrages | Jusqu'à 8 m d'écart de hauteur dans la gorge de Malpasset | Aucun calcul maison montré au public |
| Feu | Aucun feu du 66 rejoué ; dans la littérature, erreur moyenne de 20 à 310 % sur la vitesse selon les jeux ; carte forestière de 2015 | Une plage de fronts, jamais une heure d'arrivée |
| Fumées | Comparaison avec un seul feu ; particules mesurées à Perpignan et Bolquère seulement | Direction du panache, pas de concentration |
| Avalanche | L'automate s'arrête trop haut dans 15 couloirs sur 23, dont 9 de plus de 200 m : l'erreur va du côté dangereux | Pas de simulation, emprises observées seulement |
| Chutes de blocs | Pas mieux que le hasard en Vallespir | Fiche, pas de carte calculée |
| Séisme | L'intensité calculée à l'épicentre de 1996 est bonne (6,3 pour VI observé), mais les sols sont connus par la seule pente (1 km) ; dégâts graves sous-estimés au Teil ; la « carte » de 1996 de l'USGS n'utilise aucune station | Intensité en fourchette, dégâts par quartier |
| Coupures en cascade | Aucun historique de panne par commune dans le 66 ; le lien entre poste et maison est supposé | Total par commune, « supposé » |
| Coût en euros | De 10 à 69 M€ pour une même crue ; hauteur des planchers inconnue ; montants assurés jamais lus | Avant et après travaux, en fourchette |
| Climat | Le facteur de hausse des pluies extrêmes est un choix de l'étude ; celui du feu a déjà été corrigé une fois | Écrire « hypothèse » à côté du curseur |

Trois faiblesses traversent tout le dossier :

- **Coefficients lus dans du code, pas dans les articles** : atténuation sismique (Baumont, Kotha, Akkar), jet de rive (Stockdon), feu de cimes (Cruz 2005). Caprio, Bakun-Scotti et Fernandes 2009 n'ont pas été ouverts du tout. Un expert demandera les originaux.
- **Calculs maison faits une seule fois** : dommages, routes fermées, bus, longueurs de voie ferrée, surfaces du tsunami. Aucun script n'est conservé dans ce dossier, donc personne ne peut les refaire à l'identique.
- **Bibliographie incomplète** : le quota de recherches web s'est épuisé dans presque toutes les notes. « Non trouvé » ne veut pas dire « n'existe pas ». Plusieurs prix de concurrents n'ont pas été retrouvés au contrôle.

## 4. Ce qui manque

### 4.1 Un risque oublié : les anciennes mines

- **39 communes** portent le risque « affaissement minier » dans GASPAR (`https://www.georisques.gouv.fr/api/v1/gaspar/risques`, 226 communes interrogées, 200) : Amélie-les-Bains-Palalda, Baillestavy, Boule-d'Amont, Canaveilles, Casteil, Clara-Villerach, Codalet, Corneilla-de-Conflent, Corsavy, Escaro, Estavar, Estoher, Fillols, Fosse, Glorianes, La Bastide, Lamanère, Lesquerde, Los Masos, Maureillas-las-Illas, Montferrer, Nyer, Planèzes, Porté-Puymorens, Prades, Prats-de-Mollo-la-Preste, Rasiguères, Reynès, Ria-Sirach, Sahorre, Saint-Marsal, Saint-Martin-de-Fenouillet, Saint-Paul-de-Fenouillet, Serralongue, Souanyas, Taulis, Taurinya, Valmanya, Vernet-les-Bains.
- Le [DDRM](https://www.pyrenees-orientales.gouv.fr/contenu/telechargement/47803/364931/file/Rapport+DDRM66+-+2024-11-06.pdf) cite une étude de 2017 et un porter-à-connaissance d'août 2018 sur le secteur Vernet-Sahorre, avec des zones bâties en aléa fort à Escaro, Vernet-les-Bains, Taurinya et Sahorre. Un autre est annoncé pour Palalda et Canaveilles.
- Aucune couche d'aléa minier n'a été trouvée pour le 66 : la couche nationale des plans miniers répond 200 sans objet dans le département. Les cartes sont à demander à la DREAL Occitanie.
- À court terme : une ligne dans la fiche de ces communes, avec le lien vers le DDRM. Aucune simulation.

### 4.2 Les enchaînements

| Enchaînement | État dans les notes |
|---|---|
| Incendie, puis orage sur sol brûlé : ruissellement, coulées de boue | **Absent des 30 notes**, alors que des milliers d'hectares ont brûlé en juillet 2026 |
| Glissement qui barre une rivière, puis lâchure (Baillanouse, 1940) | Événement cité, aucun calcul |
| Rupture de digue ; embâcle sous un pont | Dits « non simulés » |
| Barrages en chaîne : Bouillouses puis Vinça, Matemale puis Puyvalador | Signalés, étude à part |
| Tempête en mer et crue en même temps | Hypothèses de l'État relevées, non testées |
| Séisme, puis glissements, liquéfaction ou coupures | Non traité |
| Panne d'électricité pendant une canicule | Non traité |

### 4.3 Autres sujets peu ou pas couverts

- **Grand froid** (DDRM, p. 126 à 128) et **risques sanitaires** (p. 163 à 171) : rien dans les notes. À citer au moins comme « non traités ».
- **Ruissellement urbain** : couche officielle vide pour le 66, réseau pluvial inconnu.
- **Accidents industriels et de transport déjà arrivés ici** : le DDRM en raconte plusieurs (p. 131 à 138 et 148 à 155), par exemple une fuite de gaz à Perpignan le 26/01/2017 et un poids lourd de matières dangereuses en feu sur l'A9 le 25/01/2022. Ce sont de bons cas d'exercice, réels et publics ; `industriel-tmd` ne les utilise pas.
- **Orages secs et foudre** : aucune donnée ouverte.

### 4.4 Données à demander

| Donnée | À qui | Ce qu'elle débloque |
|---|---|---|
| Couches SIG des PPRI récents, hauteurs et cotes ; TRI de 3e cycle | DDTM 66, DREAL | Les quelque 175 communes hors TRI, dont Canohès, n'ont pas de hauteur d'eau officielle en données ouvertes |
| Ondes de Vinça et de l'Agly en SIG ; temps d'arrivée des Bouillouses à Prades | Préfecture, exploitants | Le module barrage |
| Fond des rivières ; SHYREG ; débits de référence de Cerdagne, du Capcir et du Verdouble | Syndicats de bassin, INRAE | Le calage des crues |
| Points d'eau, pistes et citernes DFCI ; retour d'expérience de Camélas | SDIS 66, DDTM 66 | Le feu, en usage réservé |
| État des PCS à fin 2026 et lieux d'accueil | Préfecture, mairies | Les exercices |
| Historique des routes fermées ; matrice des déplacements | Département 66 | Les coupures de route |
| Pannes passées par commune ; autonomie des réservoirs ; communes en rupture d'eau | Enedis et régies, services d'eau, ARS | Les cascades |
| Vitesse des sols (Vs30), typologie du bâti roussillonnais, bilan 1996 | BRGM, BCSF | Le séisme |
| Sinistres assurés par commune | Fichiers ONRN de Géorisques, connexion coupée à chaque essai | Le contrôle des coûts |
| Fichier de hausse de la mer (TRACC) ; humidité des végétaux après 2016 | BRGM ; ONF, INRAE | Le climat et le feu |

**Trou de surveillance à montrer.** 119 communes (74 091 habitants) n'ont ni vigilance crues ni Vigicrues Flash (`reglementaire-autorites`). C'est une information utile en soi.

**Limite de frontière.** Le réseau routier s'arrête au département, ce qui exagère l'isolement de la Cerdagne et du Capcir. Rien n'est prévu pour l'Espagne et l'Andorre.

## 5. Risques juridiques

Lecture d'un non-juriste, à faire relire par un avocat avant une vente ou une publication.

### 5.1 Licences

| Situation | Jeux concernés | Règle proposée |
|---|---|---|
| Usage commercial interdit ou très limité | Relais mondial du marégraphe, API gratuite d'Open-Meteo, SILAM, partie GEBCO du MNT marin HOMONIM, codes.droit.org | Hors du produit. Prendre REFMAR, ERA5 à la source, EMODnet et la base LEGI |
| Accord écrit nécessaire | BDIFF, avalanches CLPA et EPA, Inforoute 66 (un simple lien demande un accord), CCR, SHYREG, fiches climatologiques en PDF | Un courrier par producteur. Tant qu'il manque, citer sans republier |
| Aucune licence affichée | Zone tsunami (TASOMA), Climadiag, tuiles ForeFire, manuel de comptage 2025, carte des centres du SDIS, débroussaillement par parcelle, bruit de la métropole, retours d'expérience en PDF | Le silence ne vaut pas autorisation : demander |
| Partage à l'identique (ODbL) | Atmo Occitanie, SNCF, OpenStreetMap, poteaux Enedis, Infos-Réseaux | Couches séparées, jamais fondues dans notre base |
| Codes GPL, AGPL ou à vente interdite | ForeFire, firebehavioR, floodam, NoiseModelling, OpenQuake ; `fgr` (vente interdite) | Pas de copie de code dans l'outil. Repartir des articles |
| Conditions particulières | DVF : ni ré-identification, ni indexation par un moteur de recherche. Repères de crues : pas de croisement avec des données personnelles | Médiane par commune ; commentaires retirés |

### 5.2 Données personnelles

- Un commentaire de repère de crue cite un particulier. Le CSV des cavités contient des adresses mail d'agents. La carte du SDIS porte des noms et des téléphones. À filtrer dès l'import, et à vérifier dans les fichiers déjà livrés avec l'outil.
- Le registre des personnes vulnérables ne doit jamais entrer dans l'outil.
- Un nombre d'habitants par bâtiment peut désigner une famille : afficher par quartier, avec « moins de 20 » pour les petits effectifs.

### 5.3 Informations sensibles

Bases : code de l'environnement L. 125-2, CRPA L. 311-5, instruction du 12/09/2023.

- Barrages : l'onde officielle seulement, jamais une rupture « au choix ».
- Industrie : l'enveloppe officielle du plan, jamais de distance d'effet calculée. La note `industriel-tmd` réunit des détails qu'il vaut mieux ne pas diffuser ensemble : elle reste un document interne.
- Réseaux : un total par commune. Pas de poste électrique, de captage, de réservoir, de poteau d'incendie ni de point faible de digue sur une carte publique, même si la donnée brute est ouverte.
- Établissements : « 2 écoles, 1 maison de retraite » en public. `00-cas-usage` relève que l'écran de bilan affiche encore des noms avec leur hauteur d'eau.

### 5.4 Responsabilité et présentation

- **La page de vente compte autant que l'outil.** Un produit se juge aussi sur sa présentation (code civil 1245-3, cité par `reglementaire-autorites`). Mots à bannir : validé, homologué, conforme, prévision, alerte, temps réel, zone sûre.
- **Fausse catastrophe.** Une image réaliste qui circule sans contexte peut tomber sous le code pénal 322-14 (2 ans, 30 000 €). « SIMULATION » doit être incrusté dans l'image exportée, lisible après recadrage.
- **Une zone sans couleur n'est pas une zone sans risque.** La phrase doit figurer sur chaque carte.
- **Un plan « appliqué par anticipation » n'est pas « approuvé »** : reprendre le statut exact et sa date.
- **Aucun habillage de l'État** : ni Marianne, ni système de design de l'État.
- **Accessibilité** : le RGAA s'applique dès qu'une commune met l'outil en ligne. `ux-crise` a relevé des contrastes insuffisants, jusqu'à 2,10:1.
- **Articles de loi** : Légifrance répond 403 depuis ce serveur. Les textes ont été lus sur AIDA ou codes.droit.org ; les relire sur Légifrance avant de les citer.

## 6. Dans quel ordre s'y prendre

1. Supprimer l'exercice industriel de `industriel-tmd`, corriger l'instruction citée par `reglementaire-autorites` et les débits de Gloria de `submersion-trait-de-cote`.
2. Ajouter le risque minier dans la fiche des 39 communes, et une liste des risques non traités.
3. Copier et dater ce qui vient de Géorisques, fermé du 31/12 au 03/01.
4. Rejouer deux cas réels avant toute démonstration : la crue de janvier 2020 à Perpignan contre les repères nivelés, le feu de Saint-André en 2023. Publier l'erreur obtenue.
5. Préparer les demandes d'accord en brouillon : BDIFF, INRAE, TASOMA, Climadiag, SDIS, Département. L'envoi revient à alex.
6. Montrer l'outil à la DDTM, au SDIS et à une petite commune, comme un travail en cours, avant de parler de vente.

## Suites données le 29/12/2026

Corrigé dans l'outil : établissements comptés par type, sans nom ni hauteur ; rattachement des lieux au réseau routier principal ; habitants déjà sans accès signalés ; avertissement unique avec le 18 et le 112 ; niveau de la mer par défaut unique (1,50 m) ; réserves affichées sur la carte « moyenne » de l'État, la fréquence de la crue de 2020, l'arrivée du tsunami et le nombre de casernes.

Les notes `industriel-tmd`, `barrages` et `reseaux-cascade` ne sont plus dans ce dépôt public. Elles ne reprennent que des sources ouvertes, mais les réunir n'aide pas le public. Elles sont gardées à part.
