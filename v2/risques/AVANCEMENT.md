# Risques 66 : où on en est

## Lot 6 du cahier des charges (30/12/2026) : l'arrivée des secours et les routes
- L'étape « Secours » donne le premier centre possible, le détail (appel, mise en route, route, total en fourchette), les cinq premiers centres et la moyenne du département. Sur la carte : casernes, trajets, un véhicule repère qui avance avec la frise, zones à 10, 15 et 20 minutes. `src/calcul/secours.js`, `src/arrivee.js`, `src/vue/secours.js`, `src/ui/secours.js`, `src/ui/avis.js`. Règles : `v2/CONTRAT.md`, « Risques 66 : l'arrivée des secours ».
- Une route coupée par le feu, par l'eau ou par l'utilisateur change le trajet, même en chemin, et la raison est écrite. Une coupure au clic donne son détour et les habitants qu'elle isole.
- Réglages : destination, heure de l'appel, mise en route, centres indisponibles. Ils sont dans le bilan, le lien et le fichier. La fiche PDF (lot 8) reprendra `lignes(r)` de `src/arrivee.js`.
- Six trajets comparés à l'itinéraire de l'IGN (`test_secours.mjs --ign`) : de 0 à 5 % d'écart, sauf Port-Vendres vers Collioure, 15 % de moins (12,5 contre 14,7 min).
- LES RÉSULTATS CALCULÉS D'AVANCE RESTENT PÉRIMÉS (`calcul/reseau.js`, `travailleur.js`). Relancer `pretes=tout` avant de publier, après le lot 5.
- Limites : véhicule léger sans circulation, effectifs inconnus, action des secours sur le danger non calculée. Les renforts sont une règle simple : une centaine d'hectares, ou un hectare dans une deuxième commune.
- Pas d'essai sur un vrai téléphone, ni avec une vraie carte graphique.

## Lot 4 du cahier des charges (30/12/2026) : l'incendie
- On choisit le départ sur la carte : à l'étape « Danger », un clic le pose, on le tire, on l'efface, « Lancer » attend qu'il y en ait un. Dix départs au plus, chacun à son heure, avec la végétation du point et sa source. `src/simulation.js`, `src/ui/danger.js`, `src/vegetation.js`, `src/depart.js`, `src/coordonnees.js`.
- Vent et sécheresse visibles sans rien déplier, flèche du vent sur la carte ; les deux changent en cours de route (branche B). Vue « Avance du feu » par défaut : brûlé, front, atteint dans l'heure, lisible en gris. Bilan en fourchettes, heure par heure. Ligne d'arrêt citée comme hypothèse.
- LES 1 506 RÉSULTATS CALCULÉS D'AVANCE RESTENT PÉRIMÉS (`calcul/bilan.js`, `calcul/scenario_feu.js`, `travailleur.js`). Relancer `pretes=tout` avant de publier, après le lot 5.
- Rejeu des feux réels inchangé (`validation_feu`) : Trévillach 233 ha à 2 h 14, Saint-André 26 à 96, Cerbère 27 à 52 contre 668 mesurés. Le vent local reste la grande limite.
- À savoir : avant un changement de vent, « atteint dans l'heure » en tient déjà compte. À H+1 A et B donnent la même image ; dans l'heure qui précède le changement, seules les hachures diffèrent. Le feu déjà passé est identique jusqu'au changement.
- Essais du lot 2 adaptés : un tableau peut porter sa marque dans son titre (CDC-70) ; seuls les tableaux de la comparaison sont comptés (CDC-39) ; l'essai des repères attend le centre de secours, qui arrive après le résultat (CDC-37).
- Essais, « Tout est bon ». Sur la version finale de `src/` (97b8ead) : lot4 entier (52774229423), lot2 16 37 10 39 (52774225142). Sur db614bf, identique sauf l’écriture d’un écart dans `comparaison.js` : lot1 (52768937780), lot2 08 10 39 70 (52768942620), lot2 25 36 75 38 (52768947014), incendie, projet et téléphone (52768956166).
- Pas d'essai sur un vrai téléphone, ni avec une vraie carte graphique.

## Lot 2 du cahier des charges (30/12/2026) : le scénario et la frise du temps
- `src/scenario.js` (le format, les changements datés, le lien, le fichier), `src/reperes.js` (les moments clés), `src/simulation.js` (scénarios A et B, lecture à l'heure de la montre, arrêt et reprise), `src/ui/frise.js` (remplace `temps.js`), `deroule.js`, `comparaison.js`, `partage.js`. Règles : `v2/CONTRAT.md`, « Risques 66 : le scénario et la frise ».
- LES RÉSULTATS CALCULÉS D'AVANCE SONT PÉRIMÉS par ce lot (`calcul/feu.js`, `calcul/scenario_feu.js`, `travailleur.js`). L'outil les ignore et calcule en direct : une crue prend environ 75 s. Relancer `pretes=tout` avant de publier, après le lot 5.
- Provisoire : l'arrivée des secours est une estimation (appel, mise en route, trajet à vide, sans route coupée), le lot 6 la remplace. La fin de l'évacuation n'a pas encore de repère (lot 7). Les réglages de population et l'ordre d'évacuation sont enregistrés, mais n'agissent sur aucun chiffre. Un changement de débit refait la crue depuis le début (lot 5).
- Rejeu des feux réels (`validation_feu`) : Cerbère redonne 27 à 52 ha, comme avant le lot.
- Relecture du 30/12 corrigée : reprise d'un B arrêté pendant la lecture des routes de A ; routes relues pour le bon scénario ; coupure prévue avant un séisme appliquée et comptée ; coupure loin de toute route dite ; zones et salles oubliées avec la commune ; quartier renommé partout ; une courte route coupée se lit en mètres.
- Essais, « Tout est bon » : sur la version finale de `src/`, lot2 10, 10s, 39, 25 (52760351593) et 08, 70 (52760355717). Sur bcd1ef5, identique sauf l'écriture des longueurs dans `textes.js` : lot2 75 (52754912881), 08, 70 et 32 (52754909466), crue, séisme et routes (52754920415), submersion, tsunami et incendie (52754924167), lot1 12, 13, 15 et 32 (52756585455). Lot2 16 et 37 : 52758817690. Lot2 36 et 38, bons dans 52754916639, dont le seul raté est CDC-16.
- CDC-16 dépend de la machine d'essai : 60,0, 62,9 et 63,3 s, et une fois 69,3 s (52754916639). Sans carte graphique, elle s'arrête jusqu'à 9 s entre deux images. L'essai écrit maintenant cet arrêt et recommence une fois. À mesurer sur un vrai poste.
- Sans navigateur : test_scenario, et test_changements avec reseau.bin.
- Pas d'essai sur un vrai téléphone, ni avec une vraie carte graphique.

## Lot 1 du cahier des charges (30/12/2026) : l'écran, le lieu, l'aspect
- Le panneau est découpé en étapes, une par fichier : `src/ui/lieu.js`, `danger.js`, `secours.js` (lot 6), `population.js` (lot 7), `bilan.js`. Le contrat d'une étape est en tête de `ui/panneau.js`, la règle dans `v2/CONTRAT.md`.
- La page a son propre `index.html` et sa feuille de style : plus rien de l'habillage du jeu. Voiture, avion, circulation et essai « conduite » sont retirés de l'outil.
- Provisoire : casernes de la BD TOPO (44) en attendant celles du SDIS (lot 3). `travailleur.js` garde un « Touche la chaussée », corrigé à l'affichage : le modifier périmerait les résultats calculés d'avance.
- Essais sur 68512c3, « Tout est bon » : lot1 (52718500503, 52718504234, 52718507897, 52718512141), crue et téléphone (52718517662), submersion, tsunami, incendie (52718521727), séisme et routes (52718525580), projet (52718529221), accueil (52718533231).
- Parcours du jeu sur 68512c3 : un vert (52721761527), deux ratés (52718537501, 52721757380), toujours sur « sans l'aide : contre le mur ». La voiture est à plus de 100 m du mur, mais sa vitesse à cet instant est sous le seuil de 15. Même raté avant ce lot (52492597974).
- Conduite libre sur 68512c3 (52723753208) : un raté sur tablette, « il monte sur le trottoir » (6,0 m de l'axe, rue de 4,6 m) ; bon sur ordinateur. Tout était bon sur le premier envoi du lot (52709836332). CDC-74 n'est donc pas prouvé.
- Reste : l'outil n'exporte encore rien, le bandeau « SIMULATION » n'est donc vérifié qu'à l'écran. Pas d'essai sur un vrai téléphone.

## Refonte du 29/12/2026 (tâche 44f1e481, fil R-991cd6) : l'outil dans le monde du jeu
Retour d'alex du 29/12 à 12 h 01 : « Mais le risque 66 devait être 100% la même chose que le jeux mais version risqué et aussi planification projet. Par une photo ariene et un ux illisible. »
- `/risques/` est maintenant la page du jeu (même `main.js`, même adresse de départ, même exploration, voiture et avion), avec un module de plus : `src/entree.js` → `src/module.js`. Le jeu n'a que des raccords inertes sans ce module (`__EN_PLUS`, `MOTS`, `monde.crue`).
- `src/simulation.js` : les six risques joués dans la scène ; `src/projet.js` et `src/vue/maquettes.js` : poser un projet ; `src/ui/panneau.js`, `textes.js`, `risques.css` : le panneau.
- « Planification de projet » : lecture retenue, aucune trace plus précise dans la demande d'origine. Poser un bâtiment, un lotissement, une route, un équipement ou un événement, et voir à quels risques il est exposé avec les données de l'étude.
- Retirés avec l'ancienne page : quatre angles à la fois, enregistrement vidéo, fiche à imprimer.
- Essai : workflow « Essai du jeu », vues « risques [crue submersion tsunami incendie seisme route projet conduite accueil telephone] ».
- NE PAS PUBLIER ce SHA seul : une fois en ligne, /risques/ n'y trouve aucun bloc (`noyau/monde.js` cherchait `../canohes-v2-k/` depuis `/risques/` et non depuis la racine). Corrigé dans jeu-v3 avec la page d'accueil, et `test_accueil.mjs` le vérifie : publier jeu-v3 après cette fusion.
- SHA relu : 6d04d7f7e280e1161f579fd650b8bbddcce91a3d. Pas publié : il faut un nouveau GO d'alex. Publication : ref = ce SHA, runs=51867703067, sites=6. Retour arrière : ref=bf14c88e1b8f656a4c8d6e5af97b37ff080b6080, mêmes runs et sites.
- Essais sur ce SHA, « Tout est bon » : crue et mer 52522237046 ; tsunami, incendie, séisme, route 52522250154 ; projets 52522262791 ; conduite, accueil, téléphone 52522274913 ; parcours du jeu 52522288152 ; calculs test_eau, test_feu, test_feu2, test_projet. Conduite libre du jeu, essai instable sur tablette simulée, comparée à la version en ligne (bf14c88) : 3 ratés sur 8 ici (52522300898 et 52533181374 trottoir, 52525177864 croisement ; bons 52515898290, 52525190223, 52533208820, 52533234967, 52533260106), 2 ratés sur 9 en ligne, les deux mêmes contrôles (52530609033 trottoir, 52533195622 croisement). Les raccords du jeu sont sans effet tant que `monde.crue` n'existe pas.
- Piège : l'essai fige l'affichage pendant le calcul ; `waitForFunction` doit avoir `polling`, sinon il attend une image qui ne vient pas.
- Reste : vrai téléphone ; relecture par un sismologue, la DDTM et le SDIS avant une mairie.

## Version refusée (bf14c88, encore en ligne)
29/12/2026, reprise après la coupure (tâche c97d178e, fil R-a0cbcf).

- Essais sur 1ec34e0 : test_eau, test_feu, test_feu2 « Tout est bon » ; navigateur « Tout est bon » pour crue (52492549068), submersion (52492556201), tsunami (52492563909), incendie (52492571216), séisme (52492578091), routes (52492584950), téléphone (52492591618). Parcours du jeu (52492597974) : seul le raté connu « contre le mur », sans rapport avec cet outil.
- Rejeux refaits : crue de janvier 2020 à 50 m, écart médian 0,32 m, 58 repères sur 182 au sec, eau conservée ; feux de Trévillach, Saint-André et Cerbère. Le texte de Cerbère disait 27 à 95 ha, le rejeu donne 27 à 52 : corrigé.
- Incendie (52497603388) et téléphone (52497608173) rejoués sur bf14c88 : « Tout est bon ».
- Fait : synthèse et films dans la tour (https://bertrand.al/tour/recherches/fd43a28e-ab64-403c-815e-b2b8bdf274bd), mail à alex, journal du coffre.
- En ligne depuis le 29/12/2026 à 11 h 33 (Paris), GO d'alex « Go risqué 66 » (fil R-0f2f06) : https://alexandrebertrand-webdev.github.io/canohes-monde-essai/risques/ , version bf14c88e1b8f656a4c8d6e5af97b37ff080b6080, publication 52501522558 (runs=51867703067, sites=6).
- Rejoué sur l'adresse publique, « Tout est bon » partout : crue 52503038363, incendie 52503061499, téléphone 52503083604, submersion 52503106073, tsunami 52503127584, séisme 52503151221, routes 52503174704 ; jeu : parcours 52503196291, conduite libre sur ordinateur 52503218855. Les 161 fichiers de données en ligne sont identiques au commit.
- Retour arrière : workflow « Publier l'essai » de canohes-monde-essai, ref=7b7b20ca244b34537090dea9eaf0cd5e9bf96b49, runs=51867703067, sites=6.
- Reste : essai sur un vrai téléphone ; avant une mairie, relecture par un sismologue, la DDTM et le SDIS.

## Résultats calculés d'avance (29/12/2026, branche v3-precalcul)
- Les crues (six scénarios, 226 communes), les tempêtes en mer et les tsunamis (communes du littoral) sont calculés sur GitHub Actions par le travailleur de l'outil (`prepare/pretes.mjs`) et rangés dans `donnees/pretes/`. L'outil les rejoue (`src/pretes.js`) : à Collioure, la crue passe de 67 s à 1 s.
- Lancer : workflow « Blocs », `pretes=tout`, `blocs=343_3086`, `paquets=1`, `communs_run` = un calcul récent. L'artefact `donnees` du calcul les contient ; la publication le recopie si ce calcul est dans `runs`.
- Une empreinte (`prepare/empreinte.mjs`) couvre les calculs et les carreaux : après un changement dans `src/calcul/`, `src/travailleur.js`, `src/pretes.js` ou `donnees/`, l'outil ignore les anciens résultats et calcule en direct. Relancer alors `pretes=tout`.
- Restent calculés à la demande : réglages changés à la main, feu, séisme, route coupée (une à deux secondes), projet, et une crue regardée au bord d'une très grande commune.
- Essai : `test_risques.mjs … prets`.

## Données préparées (lot 3 du cahier des charges, CDC-49 et CDC-51, 30/12/2026)
- Fichiers dans `donnees/` : `secours.json` (41 centres), `accueil.json` (110 salles, 190 campings), `routes.bin` (vitesses, capacités, routes voisines), `population.bin` (habitants par noeud), `isochrones.bin` (zones à 10, 15 et 20 minutes). 714 ko en tout. Lecture : `src/preparees.js`. Sources et licences : `prepare/SOURCES.md`.
- Calculés sur GitHub Actions (52712668549, « Tout est bon » trois fois) par `prepare/lot3.sh`. Refaire : workflow « Blocs », `blocs=343_3086`, `paquets=1`, `communs_run` = un calcul récent, `commande` = `prepare/lot3.sh`. Mêmes contenus que le calcul fait en local ; seule la compression diffère.
- `accueil.json` refait par le calcul 52715321816 (« Tout est bon » trois fois), les quatre autres fichiers sont ressortis identiques. Cinq campings ne sont connus que par leur position (`position_seule`, sans contour ni surface) : Mas Vidalou, Les Sauterelles, Le Rotja, Le Petit Canada et un camping sans nom. Les 185 autres ont leur contour. Aucun ne sort avec 0 emplacement.
- Les fichiers suivent les numéros de noeuds de `reseau.bin` : si ce fichier change, relancer `lot3.sh`, sinon la lecture est refusée.
- Cartes d'inondation de Géorisques copiées le 30/12/2026 (52709653492, 87 Mo). L'artefact s'efface le 29/01/2027 : le lot qui s'en sert doit les reprendre avant.
- Reste : rien n'est encore affiché dans l'outil (lots 1 et 6). Licence des données du SDIS à demander. Surface de la salle de Pézilla-la-Rivière à vérifier.

## L'évacuation (lot 7 du cahier des charges, CDC-07 et CDC-56 à 63, 30/12/2026)
- Trois étages : `src/calcul/evacuation.js` (le calcul, minute par minute, dans le travailleur), `src/evacuer.js` (quand le demander, les phrases, les compteurs), `src/vue/evacuation.js` (la carte). Le panneau est `src/ui/population.js`. Règles : `v2/CONTRAT.md`, « Risques 66 : l'évacuation ».
- Trois hypothèses à chaque fois (basse, retenue, haute), et les mêmes avec l'ordre donné une heure plus tôt : tout sort en fourchette, « supposé ».
- Repères : Banyuls et Cerbère vers le nord, hors saison, de 2 h 27 à 3 h 25 (étude : 1 h 50 à 5 h) ; Argelès l'été, 31 600 personnes, calcul en 4 s environ dans le navigateur.
- « Dernier départ possible » : l'heure où 5 % des gens de la zone n'ont plus de sortie. Sur une commune entière peu touchée il n'existe pas : l'outil le dit et propose la zone menacée.
- L'été ne change le compte que là où un camping est connu. Résidences secondaires, hôtels et visiteurs d'un jour ne sont pas comptés.
- Essais : `essais/test_evacuation.mjs [reseau.bin]` sans navigateur ; vues « lot7 [56 57 07 58 59 60 61 62 63 argeles tsunami telephone] » du workflow « Essai du jeu ».
- `src/travailleur.js` et `src/calcul/` ont changé : les résultats calculés d'avance sont ignorés jusqu'au prochain `pretes=tout`.
- Reste : la capacité des routes et la part des gens qui partent sont supposées, à faire relire par le SDIS et une mairie. Essai sur un vrai téléphone. Sur téléphone, la légende couvre une partie des flux.

### Pause du 30/12/2026 : où en est le lot 7
- Le code est complet et poussé, avec la dernière version du lot 6 (947a019) fusionnée. Le lot n'est ni relu ni fusionné dans jeu-v3.
- Sur f2ad714, « Tout est bon » : CDC-58, 59, 60 (52790613783) ; CDC-62, 63 et Argelès l'été (52790617974) ; CDC-61, tsunami et téléphone (52790622774) ; lot 6 (52790630746). Essais node évacuation, secours, scénario, changements : bons.
- CDC-07, 56, 57 (52790609262) : un seul raté, le nom du lieu (`r-ou`) recouvre l'avis de renforts (`r-avis`), vu à l'essai CDC-56. Même essai tout bon (52785922941) avant la fusion de la dernière version du lot 6, qui a déplacé cet avis : à corriger dans `risques.css`.
- Lot 1 (52785977762, lancé sur 80746a9) : quatre ratés CDC-15, l'essai prend le mot « voitures » pour une mention du jeu. Vu à l'étape Population, au téléphone et dans deux écrans du projet. Reste à trouver d'où vient le mot dans chacun, puis à changer l'essai ou les textes.
- Lot 4 : deux ratés (52785986893), CDC-40 « 100 » hectares seul et CDC-41 en gris, les mêmes que sur la branche du lot 6 (52779686020). Rejoué sur f2ad714 (52790626926), résultat pas encore lu.
- Lot 2 (52785981775, lancé sur 80746a9) : pas fini au moment de la pause, résultat pas lu.
- Ensuite : fusionner jeu-v3 quand les lots 5 et 6 y sont, rejouer lots 1, 2, 4, 6 et 7, puis clore avec le tableau exigence par exigence.
