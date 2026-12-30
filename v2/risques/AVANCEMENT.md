# Risques 66 : où on en est

## Lot 5 du cahier des charges (30/12/2026) : l'eau et le séisme
- Fait : l'eau bleue qui s'étend, la caméra qui va où elle monte, la hauteur d'eau en un point (à cette heure, maximum, arrivée, courbe), le changement de débit en cours de crue recalculé à partir de ce moment, le bilan de la commune seule avec les voisines à part, le contour officiel de l'État, l'heure de coupure de chaque route, les plages et les rues sous la mer, la consigne à pied du tsunami, les dégâts du séisme par quartier de 200 m.
- Essai : `essais/test_lot5.mjs`, workflow « Essai du jeu », `vues=lot5 04 05 …`. Il regarde l'image. CDC-24 (résultats prêts) demande `run_blocs="ligne <calcul des prêts>"` et `vues=lot5 24`.
- Contrôles des formules : `test_eau`, `test_feu`, `test_feu2`, `test_changements`, `test_seisme`.
- Le calcul de l'eau a changé : il faut publier avec les résultats prêts recalculés pour cette version, sinon l'outil les ignore et calcule en direct.
- Mer : une case voisine de la mer et sous son niveau moyen est de la mer (`src/calcul/rivage.js`). Pendant une crue la mer est tenue à 1,50 m : ce qu'elle couvre dès le départ est dit « au début ».
- Limites : les 23 localités qui ont servi à régler le séisme ne sont pas toutes notées dans l'étude, six ont été rejouées. Pas d'essai sur un vrai téléphone ni une vraie carte graphique.

### Lot 5 en pause (30/12/2026, 17 h 35 à Paris, ordre d'alex)
- Essais du lot 5 « Tout est bon », captures regardées en partie : CDC-04, 05, 11, 29 et routes de Collioure (52780202014) ; CDC-43, 48 (52777343818) ; CDC-44, 45, 46 (52777348124). Ces deux derniers datent d'avant le libellé « au début » des routes.
- CDC-73 : test_eau, test_feu, test_feu2, test_seisme, test_scenario rejoués sur la version finale, « Tout est bon ». Crue de janvier 2020 et feux réels rejoués avant l'ajout de `rivage.js` : 0,32 m d'écart médian, comme avant ; à rejouer.
- Anciens essais : lot1 (52780206678), risques crue, submersion, tsunami (52780215683), risques incendie, séisme, route, téléphone (52780220172) « Tout est bon ». lot2 (52780211299) : 2 ratés, causes non cherchées.
  - CDC-10 : la route se couvre de rouge à H+1 dans B seulement, 50 points rouges avant, 225 à H+1, 0 dans A.
  - CDC-70 séisme : un des 6 textes chiffrés est jugé sans statut ni source, sans doute la phrase « Ces chiffres valent par quartier de 200 m ».
- Résultats prêts : calcul 52777333714, 23 parts sur 24 finies à 17 h 34, laissé en marche. Empreinte 85259a68e538 : ne plus toucher au calcul de l'eau, sinon tout relancer.
- Reste, dans l'ordre :
  1. lire le journal de 52777333714 (« Tout est bon », 0 manquant) et la taille du site, 950 Mo au plus ;
  2. CDC-24, jamais essayé : « Essai du jeu », `run_blocs="ligne 52777333714"`, `vues=lot5 24` ;
  3. corriger les deux ratés du lot 2 et le rejouer ;
  4. fusion à prévoir avec les lots 4 et 6 (simulation.js, carte.js, bilan.js, panneau.js, textes.js, bilan_lieu.js) ; `ui/population.js`, du lot 7, a été modifié ici pour la marche en cas de tsunami.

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
- Une empreinte (`prepare/empreinte.mjs`) couvre le calcul de l'eau (`src/calcul/travail_eau.js` et ce qu'il emploie), `src/pretes.js`, le réseau et les carreaux, pas le feu ni la page (changé au lot 5) : après un changement de ceux-là, l'outil ignore les anciens résultats et calcule en direct. Relancer alors `pretes=tout`.
- Restent calculés à la demande : réglages changés à la main, feu, séisme, route coupée (une à deux secondes), projet, et une crue regardée au bord d'une très grande commune.
- Essai : `test_risques.mjs … prets`.

## Données préparées (lot 3 du cahier des charges, CDC-49 et CDC-51, 30/12/2026)
- Fichiers dans `donnees/` : `secours.json` (41 centres), `accueil.json` (110 salles, 190 campings), `routes.bin` (vitesses, capacités, routes voisines), `population.bin` (habitants par noeud), `isochrones.bin` (zones à 10, 15 et 20 minutes). 714 ko en tout. Lecture : `src/preparees.js`. Sources et licences : `prepare/SOURCES.md`.
- Calculés sur GitHub Actions (52712668549, « Tout est bon » trois fois) par `prepare/lot3.sh`. Refaire : workflow « Blocs », `blocs=343_3086`, `paquets=1`, `communs_run` = un calcul récent, `commande` = `prepare/lot3.sh`. Mêmes contenus que le calcul fait en local ; seule la compression diffère.
- `accueil.json` refait par le calcul 52715321816 (« Tout est bon » trois fois), les quatre autres fichiers sont ressortis identiques. Cinq campings ne sont connus que par leur position (`position_seule`, sans contour ni surface) : Mas Vidalou, Les Sauterelles, Le Rotja, Le Petit Canada et un camping sans nom. Les 185 autres ont leur contour. Aucun ne sort avec 0 emplacement.
- Les fichiers suivent les numéros de noeuds de `reseau.bin` : si ce fichier change, relancer `lot3.sh`, sinon la lecture est refusée.
- Cartes d'inondation de Géorisques copiées le 30/12/2026 (52709653492, 87 Mo). L'artefact s'efface le 29/01/2027 : le lot qui s'en sert doit les reprendre avant.
- Reste : rien n'est encore affiché dans l'outil (lots 1 et 6). Licence des données du SDIS à demander. Surface de la salle de Pézilla-la-Rivière à vérifier.
