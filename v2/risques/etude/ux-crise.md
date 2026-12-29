# Interface de simulation de risques : couleurs, écran, temps, exports et textes d'avertissement

Étude du 29/12/2026. Les tests notés « 200 » ont été lancés ce jour-là. « Non vérifié » veut dire que la source n'a pas pu être ouverte. « Calcul de l'étude » désigne un chiffre obtenu ici. « Choix de l'étude » désigne une règle de conception que nous fixons sans source qui l'impose.

Le quota de recherche web du lot était épuisé : seules des adresses officielles connues ou trouvées par navigation ont été ouvertes. Pour trois articles scientifiques, seul le résumé déposé par l'éditeur chez Crossref a été lu ; c'est signalé.

Notes voisines : `reglementaire-autorites.md` (droit, données sensibles, champ du RGAA), `inondation-officiel.md` (classes du TRI), `methode-inondation.md`, `tsunami.md`, `barrages.md`, `industriel-tmd.md`.

## 1. Verdict de faisabilité

**Faisable et crédible.** Les couleurs officielles sont publiées et lisibles par une machine, l'accessibilité a un référentiel testable, et le navigateur sait produire la vidéo et le rapport. Une partie de l'écran existe déjà (`src/ui/ui.js`, `src/app.js`) : réglages à gauche, bilan à droite, frise en bas, quatre angles, enregistrement vidéo, écart avec la carte de l'État.

Six constats orientent la suite :

1. **Aucune des palettes officielles testées ne suffit seule.** Imprimées en gris, les couleurs PPR des aléas « faible » et « très fort » se confondent (écart de 1,7 sur l'échelle ΔE2000). Les deux premières classes de hauteur du TRI se distinguent mal, même en vision normale (5,1). Il faut toujours un contour, une trame ou un mot en plus.
2. **Quatre jeux de couleurs sont déjà pris** : vigilance météo et crues, Météo des forêts, aléas des PPR, zonage des PPR. Un résultat calculé ne doit reprendre ni le vert, jaune, orange, rouge des vigilances, ni le rouge et bleu du zonage.
3. **La 3D aide à comprendre un relief et gêne la mesure.** C'est le résultat de St. John et al. (2001). L'outil doit donc mesurer dans une vue verticale et se servir de la 3D pour expliquer.
4. **Un rendu très réaliste inspire une confiance mal placée** (Smallman et St. John 2005, titre et résumé lus). La vue d'ouverture doit être la vue d'analyse, en classes de couleur. L'aspect réel est une option.
5. **Dire l'incertitude coûte peu de confiance si on donne une fourchette en chiffres.** Cinq expériences, 5 780 personnes (van der Bles et al. 2020). Écrire « entre 120 et 340 habitants » et bannir « environ, sous réserve ».
6. **La panique collective est rare.** Le guide de crise des CDC le dit. Il ajoute que le manque d'information augmente l'angoisse, et que cacher ou envelopper les mauvaises nouvelles rend le public confus et méfiant. Le ton reste donc sobre et ne minimise rien.

## 2. Données

### 2.1 Couleurs, styles et référentiels

| Nom | Producteur | Accès exact | Format | Résolution | Couverture du 66 | Date | Licence | Test du 29/12/2026 |
|---|---|---|---|---|---|---|---|---|
| Style des hauteurs d'eau du TRI | Géorisques (BRGM) | `https://www.georisques.gouv.fr/services?service=WMS&version=1.1.1&request=GetStyles&layers=ISO_HT_01_02MOY_FXX` (submersion : `ISO_HT_03_02MOY_FXX`) | SLD (XML) avec codes couleur | 4 classes de hauteur, visibles à partir du 1/500 000 | oui, TRI Perpignan / Saint-Cyprien | rapportage 2020 | Licence Ouverte | 200, 2,9 ko ; CORS `*`. Rendu contrôlé par une image de 12 × 9 km sur Perpignan : 200, couleurs conformes au style |
| Autres styles Géorisques (argiles, sismicité, périmètre TRI) | idem | même adresse, `layers=ALEARG_REALISE`, `risq_zonage_sismique`, `LIMITETRI_FXX` | SLD | sans objet | oui | non indiquée | idem | 200 |
| Géostandard risques, profil PPR, v1.0.2 | CNIG | `https://cnig.gouv.fr/IMG/pdf/geostandards-risques-ppr-v1.0_2.pdf` ([page](https://cnig.gouv.fr/ressources-risques-a26291.html)) | PDF, 142 p., 22,7 Mio | codes RVB, p. 50 à 52 ; conçus pour le 1/50 000 et au-delà (vue départementale), « pertinents » aussi du 1/5 000 au 1/25 000 | national | validé le 24/03/2026 | Licence Ouverte 2.0 (pied de page du site) | 200 ; texte en image, pages 50 à 52 lues à l'œil |
| Carte de vigilance météo et crues | Météo-France | `https://vigilance.meteofrance.fr/fr` ; version texte : `https://vigilance.meteofrance.fr/fr/vigilance-accessible` | HTML | département | oui | au moins 2 fois par jour, 6 h et 16 h | non vérifiée | 200 ; couleurs mesurées sur l'image de la carte |
| Vigilance crues, légende | Vigicrues | `https://www.vigicrues.gouv.fr/` | HTML, SVG | tronçon | oui | temps réel | Licence Ouverte 2.0 | 200 |
| Météo des forêts, 4 niveaux | Météo-France | `https://meteofrance.com/meteo-des-forets` | HTML | département | oui | saison | non vérifiée | 200, textes lus |
| RGAA 4.1.2, critères et tests | DINUM | `https://accessibilite.numerique.gouv.fr/methode/criteres-et-tests/` | HTML | sans objet | sans objet | version 4.1.2 | non vérifiée | 200, lu |
| WCAG 2.2 | W3C | `https://www.w3.org/TR/WCAG22/` | HTML | sans objet | sans objet | 12/12/2024 | non vérifiée | 200, lu |
| Palettes ColorBrewer | Brewer, Harrower, PSU | `https://colorbrewer2.org/export/colorbrewer.json` | JSON, 35 ko | sans objet | sans objet | non indiquée | non vérifiée | 200 |
| Matrices de simulation du daltonisme | Machado, Oliveira, Fernandes 2009 | `https://www.inf.ufrgs.br/~oliveira/pubs_files/CVD_Simulation/CVD_Simulation.html` | HTML | sans objet | sans objet | 2009 | non vérifiée | 200, matrices reprises pour nos calculs |
| Norme d'ergonomie HFDS | FAA | `https://hf.tc.faa.gov/hfds/download-hfds/` (chapitres 5 et 8) | PDF | sans objet | sans objet | sources de 1988 à 1999 | non vérifiée | 200, lue en partie |

**Accès refusés** : système de design de l'État, ISO 22324 (code couleur des alertes), info.gouv.fr (403) ; préfecture du 66 et portail ENSOSP (connexion coupée). La charte SITAC des sapeurs-pompiers et ISO 22324 sont donc **non vérifiées**. Ne rien écrire qui prétende les suivre.

### 2.2 Codes officiels relevés

| Usage | Codes |
|---|---|
| TRI débordement (0 à 0,5 ; 0,5 à 1 ; 1 à 2 ; plus de 2 m), opacité 70 % | `#c8f1ff` `#a2daf4` `#0092c6` `#06549b` |
| TRI submersion marine, mêmes classes, 70 % | `#7fd4c6` `#42a696` `#1f8b9e` `#006b80` |
| Limite de TRI | trait `#e53075` |
| Vigilance, carte Météo-France (vert, jaune, orange, rouge) | `#31aa35` `#fff600` `#ffb82b` `#cc0000` |
| Aléa PPR naturels : faible, modéré, fort, très fort, aggravé | RVB 143-188-143 ; 135-206-250 ; 245-222-179 ; 233-150-122 ; 240-128-128, en **trame hachurée transparente** et contour de même couleur |
| Zonage PPR (extrait) : prescriptions, interdiction, interdiction stricte | RVB 0-0-255 ; 255-96-96 ; 224-0-0, en **aplat transparent** et contour épais |
| Zone protégée par un système d'endiguement (PPR) | hachures par-dessus le niveau d'aléa |

Deux détails à connaître. Corrigé au contrôle : le style de Géorisques range dans « Entre 1 et 2 m » tout `ht_max` supérieur à 1 et inférieur à 3, et dans « Plus de 2 m » tout `ht_max` d'au moins 3. Dans les données, la dernière classe porte `ht_max = 9999`, jamais 3. Conséquence : les anciens lots dont la dernière classe est « 1,5 m et plus » (Têt et Tech de 2014, voir `inondation-officiel.md`, § 3.2) sont peints par l'État comme « Plus de 2 m ». Notre légende doit lire `ht_min`, pas la couleur du WMS. Et le bleu du zonage PPR veut dire « prescriptions », pas « eau ».

### 2.3 Outils observés

Pages ouvertes le 29/12/2026 dans un navigateur sans fenêtre, sauf mention.

| Outil | Ce qu'on y voit | Ce qu'on reprend |
|---|---|---|
| [Sea Level Rise Viewer](https://coast.noaa.gov/slr/), NOAA | Curseur vertical de niveau d'eau, bleus selon la hauteur, vert pour les creux non reliés à la mer, onglet « Mapping Confidence », hachures pour les zones sans donnée | Un onglet « Confiance » au même rang que les résultats ; « non étudié » dessiné, jamais laissé vide |
| [LIWO](https://basisinformatie-overstromingen.nl/), Rijkswaterstaat | Réservé aux professionnels ; renvoie les autres métiers vers un atlas et le grand public vers [overstroomik.nl](https://overstroomik.nl/), qui demande un lieu et répond par une hauteur d'eau. Bandeau d'alerte sur les cartes pas encore mises à jour. Réglage d'opacité, information par couche, impression | Trois entrées selon le public ; un bandeau quand une donnée est périmée |
| [Hazard map japonaise](https://disaportal.gsi.go.jp/maps/), GSI | Six gros pictogrammes avec texte ; l'hypothèse « ampleur maximale supposée » est écrite sous le bouton du risque ; boutons 3D, mesure, dessin, légende | L'hypothèse écrite sur le bouton, avant le clic |
| [Vigilance](https://vigilance.meteofrance.fr/fr), Météo-France | Heure d'émission et de fin de validité en tête ; quatre couleurs avec leur sens écrit ; page « Vigilance accessible » en texte ; numéro de téléphone | Heure de validité en tête ; une page texte équivalente à la carte |
| [Risque à long terme](https://check-long-term-flood-risk.service.gov.uk/postcode), Royaume-Uni | « This service will tell you the flood risk of an area, not a specific property. » (page d'accueil seule, la suite demande un contrôle anti-robot) | Dire l'échelle avant la saisie de l'adresse |
| [Cône des cyclones](https://www.nhc.noaa.gov/aboutcone.shtml), NHC | Cône qui contient les deux tiers des erreurs passées sur 5 ans | Une fourchette vient d'erreurs mesurées, et la règle est écrite à côté |
| [ShakeMap](https://earthquake.usgs.gov/data/shakemap/), USGS | Les scénarios ont leur propre rubrique, séparée des séismes réels | Ne jamais lister un scénario et un événement réel ensemble |

Le cône des cyclones est aussi un avertissement : 962 commentaires publics analysés après 2004 montrent des erreurs de lecture, et les auteurs demandent de tester les cartes sur de vraies personnes avant diffusion (Broad et al. 2007, résumé lu).

## 3. Méthode, règles et plan d'écran

### 3.1 Règles de couleur

**Chaque famille a son sens, partout.** Bleus : hauteur d'eau. Oranges vers brun : vitesse, puissance du feu, dégâts. Violets : heure d'arrivée. Gris hachuré : non étudié. L'outil le fait déjà en grande partie.

**Hauteur d'eau, 4 classes officielles** : `#b6d5f8` `#6aabf1` `#257de0` `#0e3d7e`, seuils 0,5, 1 et 2 m. Cette palette sépare mieux les classes que celle de Géorisques (tableau 4.1). Une option « Couleurs de Géorisques » sert face à un service de l'État. Une cinquième classe au-delà de 4 m reste possible pour notre calcul, jamais pour la carte officielle, qui s'arrête à « 2 m et plus ».

**Écart entre le calcul et la carte de l'État** : inondé dans les deux `#5a9be6`, calcul seul `#ffe9b8`, carte officielle seule `#5e1f00`, opacités 85, 90 et 92 %. Cette dernière classe est la plus sombre : ce que le calcul a manqué est l'erreur la plus grave. Les trois teintes actuelles se confondent en gris (ΔE 2,0 à 3,6).

**PPR sous une simulation** : contours et hachures seulement, jamais en aplat. Le bleu du zonage serait lu comme de l'eau.

**Double codage obligatoire** (RGAA 3.1) : chaque classe porte un texte, un contour et, à l'impression, une trame. Une route coupée est un trait barré de croix, pas seulement un trait rouge.

**Interdits** : vert pour « sans danger », arc-en-ciel, dégradé continu sur une donnée en classes, clignotement.

**Identité visuelle** : le système de design de l'État est interdit hors des sites de l'État ([README officiel](https://github.com/GouvernementFR/dsfr)). Ni Marianne, ni police Marianne, ni bandeau ministériel.

### 3.2 Montrer l'incertitude

**Sur la carte, pour une nappe à niveau connu** (submersion). Formule de la NOAA (2010) :

`score = (niveau d'eau − altitude du sol) / erreur du terrain (RMSE)`

La loi normale donne ensuite la chance que le point soit dans l'eau. Le seuil retenu par la NOAA est de 80 %, soit un score de 0,84 ; elle précise que ce seuil est une règle d'usage. La zone douteuse est donc la bande où `|niveau − sol| < 0,84 × erreur` :

| Erreur du terrain | Bande douteuse autour du bord de l'eau (calcul de l'étude) |
|---|---|
| 0,15 m (terrain dégagé, rapport du TRI) | ± 0,13 m |
| 0,30 m (valeur générale du rapport du TRI) | ± 0,25 m |
| 0,50 m | ± 0,42 m |

Corrigé au contrôle : le rapport du TRI donne une « erreur moyenne quadratique » (EMQ), c'est donc bien une RMSE. La seule hypothèse est l'absence de biais. Cette bande ne compte que l'erreur du terrain. Pour ajouter celle du niveau d'eau, le même document de la NOAA (équations 4 et 5) remplace l'erreur par `√(erreur du terrain² + erreur du niveau²)`. Avec 0,30 m de chaque côté, la bande passe à ± 0,36 m.

**Pour une crue ou un feu** : lancer une hypothèse basse et une haute. Plein : touché dans les deux. Hachures : touché dans une seule. L'outil le fait pour le feu ; il faut l'étendre à la crue (débit × 0,5 et × 2, fourchette de `methode-inondation.md`).

**Dans les chiffres** : fourchette arrondie, jamais un nombre exact. Pas de pourcentage de chance pour un scénario choisi par l'utilisateur. Les mots calibrés du GIEC (« probable » : 66 à 100 %, « très probable » : 90 à 100 %) sont réservés aux cas où une probabilité a vraiment été calculée.

**Niveau de contrôle affiché sur chaque résultat**, trois valeurs : « non contrôlé », « comparé à la carte officielle », « comparé à un événement réel », suivies de l'écart mesuré.

### 3.3 Plan d'écran, ordinateur (1 440 × 900)

```
┌──────────────────────────────────────────────────────────────────────────────┐
│ A  SIMULATION │ avertissement permanent                       │ Aide │ 40 px │
├──────────────────────────────────────────────────────────────────────────────┤
│ B  Commune ou adresse │ Scénario : Crue, type 1940 │ Comparer │ Exporter│ 48 │
├───────────────┬──────────────────────────────────────────┬───────────────────┤
│ C  320 px     │ D  Vue                                   │ E  336 px         │
│ 1 Risque      │  ┌ couche ┐          ┌ nord, échelle ┐   │ Bilan             │
│ 2 Scénario    │                                          │ Hypothèses        │
│ 3 Réglages    │                                          │ Confiance         │
│ [Lancer]      │  ┌ légende ┐         ┌ caméras ┐         │ Tableau           │
├───────────────┴──────────────────────────────────────────┴───────────────────┤
│ F  Préc. Lire Suiv. │ H+03 h 20 │ 1 s = 30 min │ courbe, jalons │ 112 px   │
├──────────────────────────────────────────────────────────────────────────────┤
│ G  Sources et dates des données │ version du calcul │ n° de scénario  │ 24 px│
└──────────────────────────────────────────────────────────────────────────────┘
```

| Zone | Contenu et comportement |
|---|---|
| A. Bandeau | Toujours visible, y compris en plein écran, sur mobile et dans les images exportées. Ne se ferme pas |
| B. Barre | Recherche de lieu faite dans le navigateur. Le nom du scénario contient son hypothèse. « Comparer » et « Exporter » sont inactifs tant que le calcul n'est pas fini |
| C. Réglages | Trois étapes. Chaque réglage montre sa valeur par défaut, son unité et la plage de validité. L'hypothèse est écrite sur le bouton du scénario |
| D. Vue | Ouverture en vue d'analyse, à la verticale, nord en haut. Légende toujours ouverte. Un clic sur la carte donne la classe (« entre 0,5 et 1 m »), l'heure d'arrivée et le niveau de contrôle |
| E. Résultats | « Bilan » : 4 chiffres au plus, en fourchettes. « Hypothèses » : ce que le calcul suppose et ignore. « Confiance » : contrôle, écart, bande douteuse. « Tableau » : l'équivalent texte de la vue |
| F. Frise | Voir 3.4 |
| G. Pied | Producteurs et dates. Aujourd'hui masqué sur mobile : à rétablir, la licence l'exige |

**Trois profils, même calcul** :

- **Préparation** (bureau, mairie) : écran complet ci-dessus.
- **Salle de crise en exercice** (mur d'images) : zones C et E repliées, vue, horloge et quatre chiffres en grand. Une seule personne pilote. L'heure de l'exercice et l'heure réelle sont affichées toutes les deux et nommées.
- **Terrain** (tablette) : vue verticale, bouton de position, légende, fiche du lieu. Pas de calcul sur place : on consulte un scénario préparé et copié dans l'appareil. Cibles de 48 px, commandes en bas, thème clair. L'usage en plein soleil et avec des gants reste à essayer.

**Taille du texte sur un mur d'images.** La norme FAA demande 16 minutes d'arc au minimum pour un texte important et conseille 20 à 22. Hauteur = distance × tan(angle). Calcul de l'étude, avec une capitale égale à 0,7 fois la taille de police (hypothèse) :

| Situation | Hauteur de lettre à 16′ | Police minimale | Police conseillée à 20′ |
|---|---|---|---|
| Bureau, 0,6 m, 24 pouces, 1 080 lignes | 2,8 mm | 14 px | 18 px |
| Mur à 3 m, 55 pouces, 1 080 lignes | 14,0 mm | 31 px | 39 px |
| Mur à 5 m, 75 pouces, 1 080 lignes | 23,3 mm | 38 px | 48 px |
| Mur à 8 m, 98 pouces, 2 160 lignes | 37,2 mm | 94 px | 118 px |

La même norme demande, pour un grand écran, une distance comprise entre 2 et 8 fois la diagonale (règle écrite pour la rétroprojection) et un angle de vue de 30° au plus pour un groupe.

### 3.4 Frise de temps et lecture accélérée

Tversky et al. (2002) montrent que les animations sont souvent trop complexes ou trop rapides pour être bien perçues, que beaucoup d'événements continus se pensent par étapes, et que l'interactivité peut corriger ces défauts. D'où ces règles :

- **Jalons cliquables** calculés : premier débordement, première route coupée, premier bâtiment touché, pic, retour sous 0,5 m. Boutons « étape précédente » et « étape suivante ».
- **La vitesse s'écrit en clair** : « 1 s = 30 min ». Pas de « ×1800 ».
- **Vitesse automatique** : la plus lente qui tienne en 90 secondes (choix de l'étude).

| Risque | Durée type | Vitesse | Lecture |
|---|---|---|---|
| Séisme | 60 s | temps réel | 60 s |
| Tsunami | 3 h | 1 s = 2 min | 90 s |
| Incendie | 6 h | 1 s = 5 min | 72 s |
| Submersion | 24 h | 1 s = 30 min | 48 s |
| Crue | 36 h | 1 s = 30 min | 72 s |
| Coupure d'eau, canicule | 10 jours | 1 s = 3 h | 80 s |

- **Lumière du soleil figée** par défaut en lecture accélérée. Le RGAA (13.7) limite les flashs à moins de 3 par seconde ; à 3 jours par seconde, l'alternance du jour et de la nuit atteint cette limite.
- **Bouton pause toujours visible** (RGAA 13.8), espace pour lire, flèches pour avancer d'un pas. Les raccourcis d'une seule touche doivent pouvoir être coupés (RGAA 12.10).
- **Origine du temps nommée** : « heures après le début de la pluie ». Pas d'heure d'horloge, sauf dans un exercice qui en fixe une.
- **La courbe sous le curseur** porte une unité et une bande basse-haute. Pendant le calcul, la partie non calculée est grisée.
- **Une vue « planche »** montre quatre à six instants côte à côte. Elle sert à l'impression et à qui ne veut pas d'animation.

### 3.5 Caméras

Quatre vues synchronisées, même heure et même légende :

1. **Verticale**, nord en haut, échelle. Seule vue où l'on mesure.
2. **Oblique**, pour comprendre le relief.
3. **Suivi** du front ou du quartier le plus touché.
4. **Hauteur d'homme**, avec une mire graduée à 0,5, 1 et 2 m.

Règles : relief à l'échelle 1, ou facteur écrit dans l'image ; pas de personnage en détresse ; pas de vue au sol devant une maison identifiable en version publique ; aucune caméra préréglée sur un ouvrage sensible.

Limite de zoom pour les cartes officielles au 1/25 000 : à l'écran, 1 px vaut alors 6,6 m (calcul de l'étude, pixel de référence à 96 par pouce). Plus près, afficher « Au-delà de la précision de la carte ».

### 3.6 Comparaison avant et après

| Mode | Quand s'en servir |
|---|---|
| Côte à côte (par défaut) | deux scénarios, caméras et heures liées |
| Rideau | avant et après au même endroit |
| Carte d'écart | mesurer : « en plus », « en moins », « inchangé » |
| Chiffres | tableau à trois colonnes : A, B, différence en fourchette |

L'outil refuse de comparer si plus d'un réglage change, ou affiche la liste des réglages différents. Même légende des deux côtés. Un écart plus petit que l'erreur mesurée du modèle s'affiche « pas de différence mesurable ». Cela vaut surtout pour l'effet d'un aménagement, qui peut servir d'argument dans un débat public.

### 3.7 Rapport et vidéo

**Rapport**, en HTML accessible et en PDF A4, dans cet ordre : page 1, scénario en deux phrases, carte, quatre chiffres en fourchettes ; page 2, hypothèses et points ignorés ; page 3, carte verticale avec échelle, nord et trames ; page 4, planche d'instants ; page 5, tableaux ; page 6, contrôle et écart mesuré, sources et dates, version, identifiant et empreinte des données. Mention d'exercice en tête de chaque page. Carte officielle imprimée au 1/25 000 au plus près : un A3 couvre 10,5 × 7,4 km, un A4 7,4 × 5,25 km, marges comprises.

**Vidéo**, 1 920 × 1 080, 30 images par seconde, sans son :

- carton d'ouverture de 4 s et carton de fin de 6 s avec les textes du 3.8 ;
- bandeau incrusté pendant toute la durée : « SIMULATION D'EXERCICE », commune, scénario, temps écoulé, vitesse ;
- le mot « SIMULATION » haut d'au moins 4 % de l'image, soit 43 px (choix de l'étude ; l'outil écrit aujourd'hui sa mention en 14 px sur 720) ;
- fichier texte joint qui décrit les images : le RGAA (4.1) demande une version audio ou une transcription pour une vidéo muette.

L'enregistrement actuel (`MediaRecorder`) suit la vitesse de l'appareil et perd des images. `VideoEncoder` (WebCodecs) reçoit l'heure exacte de chaque image et donne un film régulier même sur une machine lente. Il n'existe pas dans tous les navigateurs (MDN : « Limited availability ») et demande HTTPS : garder `MediaRecorder` en secours. L'assemblage du fichier MP4 à partir de WebCodecs n'a pas été testé.

**Image seule** : même bandeau, incrusté dans les pixels. Nom de fichier : `SIMULATION_66136_crue-1940_H03h20_a1b2c3.png`.

### 3.8 Textes d'avertissement exacts

Phrases de 20 mots au plus, contrôlées par script. Le premier texte reprend celui de `reglementaire-autorites.md`, pour n'en avoir qu'un.

**Bandeau permanent**
> Simulation pour l'exercice et l'information. Ce n'est ni une alerte, ni une prévision, ni un document réglementaire. En cas de danger, suivez les consignes du maire et du préfet et appelez le 18 ou le 112.

**Bandeau court (mobile, mur d'images)**
> SIMULATION. Ni alerte, ni prévision. Danger réel : 18 ou 112.

**À l'ouverture, une fois par session**
> **Avant de commencer**
> Cet outil calcule ce qui pourrait se passer dans un scénario que vous choisissez. Il ne dit pas ce qui va arriver, ni quand.
> Lisez les résultats à l'échelle d'un quartier. Ils ne renseignent pas sur une maison ou une parcelle.
> Une zone sans couleur n'est pas une zone sans risque.
> Les décisions reviennent au maire et au préfet. En cas de danger réel, appelez le 18 ou le 112. Les personnes sourdes ou malentendantes peuvent joindre le 114, par SMS ou en visio.
> Bouton : « J'ai lu, ouvrir l'outil »

**Sous chaque scénario**

| Risque | Texte |
|---|---|
| Crue | Crue supposée, calculée sur le relief. Les ponts bouchés, les égouts et les petits murs ne sont pas tous pris en compte. L'eau réelle peut venir plus tôt, plus haut ou ailleurs. |
| Submersion | Niveau de mer supposé, comparé à l'altitude du sol. Les vagues, le recul de la plage et la rupture d'une protection ne sont pas calculés, sauf si c'est écrit. |
| Tsunami | Scénario indicatif, non officiel. En cas d'alerte ou de signe anormal de la mer, quittez le rivage à pied vers un point haut. Suivez les consignes de la mairie et de la préfecture. |
| Incendie | Feu supposé, sans intervention des pompiers. Un feu réel peut changer de direction avec le vent. Ne vous servez pas de cette carte pour choisir une route d'évacuation. |
| Séisme | Séisme passé ou supposé, rejoué par calcul. Il n'annonce aucun séisme. Les dégâts sont estimés par quartier, jamais par maison. |
| Routes | Temps calculés sans bouchon ni accident. Une route affichée ouverte peut être fermée ou dangereuse. Ne vous engagez jamais sur une route inondée, même en partie. |
| Eau et chaleur | Coupure choisie par l'utilisateur. Elle n'annonce aucune coupure réelle. |
| Barrage, industrie | Périmètre publié par l'État, affiché sans calcul de notre part. Il ne dit rien de l'état de l'ouvrage ou du site. |

**À côté des résultats**

| Cas | Texte |
|---|---|
| Aucun effet calculé | Pas d'eau dans ce scénario. D'autres scénarios peuvent toucher ce lieu. |
| Zone sans donnée | Zone non étudiée. Nous ne savons pas. |
| Bande douteuse | Limite incertaine. L'eau peut s'arrêter avant ou aller plus loin. |
| Population | Entre 120 et 340 habitants. Estimation arrondie, d'après l'INSEE. |
| Aspect réel | Image d'ambiance. Les vagues, les flammes et la fumée sont dessinées. Seules les hauteurs et les heures viennent du calcul. |
| Mesure en 3D | La perspective trompe les distances. Passez à la verticale pour mesurer. |
| Zoom trop fort | Au-delà de la précision de la carte. La limite dessinée peut être décalée de plusieurs dizaines de mètres. |
| Carte de l'État | Carte officielle de l'État, au 1/25 000. Elle montre le pire de plusieurs calculs, pas une crue précise. Elle ne remplace pas le plan de prévention de la commune. |
| Comparaison | Même relief et même modèle des deux côtés. Un seul réglage change : [réglage]. |
| Données anciennes | Données copiées le [date]. Elles ont pu changer depuis. |
| Hors connexion | Hors connexion. La vigilance en cours n'est pas affichée. Consultez Météo-France et Vigicrues par un autre moyen. |
| Calcul interrompu | Le calcul s'est arrêté avant la fin. N'utilisez pas ce qui est affiché. |

**Exports**

| Support | Texte |
|---|---|
| Image et vidéo, incrusté | SIMULATION D'EXERCICE · [commune] · [scénario] · [temps écoulé] · n° [identifiant] |
| Vidéo, ouverture | Ceci est une simulation. Ces images n'ont pas été filmées. L'événement montré n'a pas lieu. |
| Vidéo, fin | Scénario supposé : [hypothèse]. Ce que le calcul ignore : [liste]. Ne pas diffuser sans ce carton. En cas de danger réel : 18 ou 112. |
| Rapport, tête de page | Document d'exercice. Il n'a pas été validé par l'État et n'a pas de valeur réglementaire. |

**Mots à employer et à éviter**

| Éviter | Écrire |
|---|---|
| prévision, alerte, temps réel | scénario, exercice, temps du scénario |
| zone sûre, sans risque, hors d'eau | pas d'eau dans ce scénario |
| zone rouge, zone bleue | classe de hauteur, limite calculée |
| enfants emportés, adultes emportés (libellés actuels) | dangereux pour un enfant ou une voiture, dangereux pour un adulte |
| victimes, morts | habitants concernés |
| homologué, validé, agréé | comparé à [référence], écart mesuré [valeur] |
| panique | évacuation, demandes d'information |

Un scénario affiché se termine par une action possible, avec un lien vers la source officielle. Les consignes ne sont pas réécrites par l'outil. Exemple de consigne publiée par Météo-France pour une pluie-inondation : « Je ne m'engage pas sur une route immergée, même partiellement ».

### 3.9 Accessibilité : les critères qui touchent l'outil

| Critère RGAA 4.1.2 | Application |
|---|---|
| 1.1 et 1.6 | La vue 3D a un nom court et un lien vers l'onglet « Tableau », qui la décrit |
| 3.1 | Aucune information par la couleur seule |
| 3.2 | Texte contrasté à 4,5:1 au moins |
| 3.3 | Bords de champs, boutons et éléments utiles d'un graphique : 3:1 au moins |
| 4.1 | Transcription de la vidéo |
| 5.6 | En-têtes de tableaux déclarés |
| 7.3 | Tout au clavier, caméra comprise |
| 7.5 | Fin de calcul annoncée par un message de statut court |
| 10.11 | Utilisable à 320 px de large, sans défilement horizontal |
| 12.10 | Raccourcis d'une touche désactivables |
| 13.3 et 13.4 | PDF accessible ou version HTML équivalente |
| 13.7, 13.8 | Pas de flash, mouvement arrêtable |
| 13.10 | Pincer et tourner à deux doigts : toujours un bouton équivalent |

WCAG 2.2 ajoute des cibles de 24 × 24 px au moins (AA) et 44 × 44 (AAA). Nous retenons 44 px sur ordinateur tactile et 48 px sur tablette (choix de l'étude).

**Écarts relevés dans le code actuel**

1. Bord des champs et boutons `#aab4c0` sur blanc : 2,10:1, sous le seuil de 3:1. `#768190` donne 3,95.
2. Contour de sélection `#6aabf1` : 2,41:1. `#0b4fa3` donne 7,89.
3. Orange `#f47230` sur blanc : 2,88:1. À garder pour les aplats, pas pour un trait fin ou un texte.
4. Tout le panneau de résultats est en `aria-live` : un lecteur d'écran lirait le bilan entier à chaque mise à jour. Annoncer seulement « Calcul fini ».
5. Pas d'équivalent texte de la carte ni de la frise.
6. Sources masquées sous 1 000 px de large.
7. Pas de rapport, pas de comparaison de deux scénarios, pas de jalons.

Ajout du contrôle : la page officielle annonce une **version 5 du RGAA « en cours de rédaction, avec une publication prévue fin 2026 »**. Revérifier la version en vigueur, et les numéros de critères ci-dessus, avant tout audit.

## 4. Cas de validation

### 4.1 Contrôles faits le 29/12/2026

**Lisibilité des palettes** (calcul de l'étude). Simulation du daltonisme par les matrices de Machado et al. (2009), écart de couleur ΔE2000 entre les deux classes les plus proches, sur fond blanc, opacité comprise. La formule ΔE a été vérifiée sur un cas publié (2,0425). Environ 8 % des hommes et 0,5 % des femmes ont une vision des couleurs altérée (Crameri et al. 2020). Seuil de travail : 10 (choix de l'étude).

| Palette | Vision normale | Protanopie | Deutéranopie | Tritanopie | En gris |
|---|---|---|---|---|---|
| Vigilance, carte Météo-France | 20,7 | 10,4 | 9,2 | 19,9 | 9,9, mais ordre perdu |
| TRI débordement, 70 % | 5,1 | 5,0 | 5,4 | 5,3 | 3,7 |
| TRI submersion, 70 % | 7,0 | 6,8 | 7,1 | 5,4 | 5,0 |
| Aléas PPR (en aplat) | 10,8 | 5,7 | 3,7 | 4,9 | **1,7** (faible et très fort) |
| Zonage PPR | 17,8 | 20,1 | 12,3 | 13,0 | 1,2 |
| Zonage sismique | 19,9 | 16,1 | 11,6 | 13,4 | 0,2 (très faible et faible) |
| Outil, hauteur en 4 classes (proposé) | 12,6 | 12,0 | 13,7 | 10,7 | 9,9 |
| Outil, écart avec l'État (actuel) | 35,1 | 18,4 | 24,0 | 11,5 | 3,6 |
| Outil, écart avec l'État (proposé) | 45,1 | 41,4 | 45,0 | 38,1 | 17,4 |

En gris, le jaune de vigilance est plus clair que le vert, et l'orange se place entre les deux. Une carte de vigilance photocopiée ne se lit donc pas sans les mots.

**Autres contrôles**

| Contrôle | Résultat |
|---|---|
| Couleurs du TRI sur Perpignan | rendu WMS conforme au style publié |
| Rapport PDF par Chromium | A4, 2 pages, balisé (« Tagged: yes »), mention d'exercice répétée sur chaque page |
| Vidéo par WebCodecs, Chromium 153 | 90 images 1 920 × 1 080 en H.264 encodées en 2,5 s, sans image perdue, serveur chargé, scène très simple |
| Vidéo par MediaRecorder | MP4 H.264 lisible, mais 87 images pour 2,94 s et une cadence irrégulière (29,6 au lieu de 30) |
| Formule de confiance NOAA | exemple du document retrouvé : (0,75 − 1,2) / 0,2 = −2,25, soit 1 % |

Firefox, Safari et les tablettes n'ont pas été testés.

Refait au contrôle (29/12/2026), avec un code réécrit : écarts ΔE2000 des palettes de vigilance, TRI, PPR, zonage et écart avec l'État (mêmes valeurs à 0,1 près), palette de l'outil à 0,2 près selon l'opacité retenue, contrastes, tailles de lettres, échelle à l'écran, codes couleur des styles Géorisques et du géostandard (p. 50 à 52), formule NOAA. Non refaits : essais vidéo et PDF, couleurs mesurées sur la carte de vigilance.

### 4.2 À faire avant toute présentation

1. **Test de compréhension** avec des élus, des agents, des sapeurs-pompiers et des habitants. Chaque personne regarde un écran sans aide et répond : est-ce réel ou simulé ? que veut dire une zone sans couleur ? la maison au bord de la limite est-elle à l'abri ? de quand datent les données ? qui décide d'évacuer ? Un texte est réécrit dès qu'une personne sur cinq se trompe sur une de ces questions (choix de l'étude).
2. **Test d'une capture sortie de son contexte** : montrer une image exportée seule. Tout le monde doit dire « simulation ».
3. **Audit RGAA** par un tiers, clavier et lecteur d'écran compris.
4. **Impression en noir et blanc** : retrouver les quatre classes sur la photocopie.
5. **Mur d'images** : lire l'heure et les quatre chiffres depuis le fond de la salle.
6. **Terrain** : dehors, au soleil, avec des gants, sans réseau.
7. **Reproductibilité** : deux lancements du même numéro de scénario donnent la même image.

## 5. Limites et ce qu'il ne faut pas affirmer

- Ne pas dire que l'interface est « conforme RGAA » : aucun audit n'a été fait.
- Ne pas dire qu'elle suit la charte graphique des secours ou une norme ISO d'alerte : ces textes n'ont pas pu être ouverts.
- Ne pas dire que les couleurs de l'outil sont « officielles ». Seuls les seuils de hauteur le sont.
- Ne pas présenter la bande de confiance comme la probabilité d'être inondé un jour. Elle dit si le tracé est juste **pour le niveau choisi**.
- Ne pas promettre qu'un avertissement protège l'éditeur ou la commune (voir `reglementaire-autorites.md`, § 3.5).
- L'étude de St. John et al. porte sur des blocs simples et du terrain naturel, celle de van der Bles et al. sur des chiffres d'actualité, celle de Tversky et al. sur des schémas. Aucune n'a testé une carte de risque 3D dans un navigateur. Nos règles en sont déduites et restent à vérifier par le test 4.2.
- Les tailles de lettres viennent d'une norme américaine dont les sources datent de 1988 à 1999. Elles donnent un ordre de grandeur.
- Les simulations de daltonisme sont des modèles. Elles ne remplacent pas l'avis de personnes concernées.
- L'outil n'affiche pas la vigilance en cours comme un de ses résultats. S'il la montre, c'est à part, avec l'heure d'émission et un lien vers le site officiel.
- Ne pas imiter un message FR-Alert, un signal d'alerte ou un site de l'État.
- Aucune vue, aucun export et aucune légende ne désigne le point faible d'un ouvrage ou d'un réseau.

## 6. Cas d'usage

1. **Exercice en salle** (plan communal de sauvegarde). L'animateur lance un scénario préparé, avance de jalon en jalon, et note les décisions. Le rapport alimente le retour d'expérience.
2. **Réunion publique d'information.** Vue d'analyse, puis hauteur d'homme avec la mire. On montre deux hypothèses et la zone hachurée entre les deux, puis les consignes officielles.
3. **Comparaison d'aménagements** en commission : même crue, avec et sans l'ouvrage, carte d'écart et tableau en fourchettes. À manier avec prudence tant que l'erreur du modèle n'est pas mesurée sur place.
4. **Repérage sur le terrain** avant la saison des crues : tablette hors ligne, scénario préparé, contrôle des routes et des points de regroupement.
5. **Formation** d'une équipe municipale : lire une légende, une fourchette et une carte officielle.

À écarter : alerte de la population, choix d'une évacuation en cours, instruction d'un permis de construire, information d'un acheteur sur un bien.

## 7. Sources

Couleurs et cartes officielles
- Géorisques, styles WMS : https://www.georisques.gouv.fr/services?service=WMS&version=1.1.1&request=GetStyles&layers=ISO_HT_01_02MOY_FXX
- CNIG, Géostandard risques, profil PPR v1.0.2, p. 50 à 52 : https://cnig.gouv.fr/IMG/pdf/geostandards-risques-ppr-v1.0_2.pdf
- Météo-France, vigilance : https://vigilance.meteofrance.fr/fr ; version accessible : https://vigilance.meteofrance.fr/fr/vigilance-accessible ; conseils : https://vigilance.meteofrance.fr/fr/pluie-inondation
- Vigicrues : https://www.vigicrues.gouv.fr/
- Météo des forêts : https://meteofrance.com/meteo-des-forets
- Système de design de l'État, conditions d'usage : https://github.com/GouvernementFR/dsfr

Lisibilité, accessibilité, ergonomie
- RGAA 4.1.2 : https://accessibilite.numerique.gouv.fr/methode/criteres-et-tests/
- WCAG 2.2 : https://www.w3.org/TR/WCAG22/
- Crameri et al. 2020, The misuse of colour in science communication : https://pmc.ncbi.nlm.nih.gov/articles/PMC7595127/
- Machado et al. 2009 : https://www.inf.ufrgs.br/~oliveira/pubs_files/CVD_Simulation/CVD_Simulation.html
- Okabe et Ito, Color Universal Design : https://jfly.uni-koeln.de/color/
- ColorBrewer : https://colorbrewer2.org/
- FAA, Human Factors Design Standard, § 5.7.2 et 8.2.5.6 : https://hf.tc.faa.gov/hfds/download-hfds/

3D, animation, incertitude
- St. John et al. 2001 (résumé lu) : https://doi.org/10.1518/001872001775992534
- Smallman et St. John 2005, Naive Realism (résumé d'une phrase lu) : https://doi.org/10.1177/106480460501300303
- Tversky et al. 2002, Animation: can it facilitate? : https://hci.stanford.edu/courses/cs448b/papers/Tversky_AnimationFacilitate_IJHCS02.pdf
- van der Bles et al. 2020 : https://pmc.ncbi.nlm.nih.gov/articles/PMC7149229/
- Broad et al. 2007 (résumé lu) : https://doi.org/10.1175/BAMS-88-5-651
- NOAA 2010, Mapping Inundation Uncertainty : https://coast.noaa.gov/data/digitalcoast/pdf/mapping-inundation-uncertainty.pdf ; questions fréquentes : https://coast.noaa.gov/data/digitalcoast/pdf/slr-faq.pdf
- NHC, cône de prévision : https://www.nhc.noaa.gov/aboutcone.shtml
- GIEC, note sur le traitement de l'incertitude, tableau 1 : https://www.ipcc.ch/site/assets/uploads/2017/08/AR5_Uncertainty_Guidance_Note.pdf

Communication de crise et secours
- CDC, CERC, Psychology of a Crisis, 2019, p. 5, 7 et phases de crise : https://www.cdc.gov/cerc/media/pdfs/CERC_Psychology_of_a_Crisis.pdf
- Clarke 2002, Panic: Myth or Reality? (résumé lu) : https://doi.org/10.1525/ctx.2002.1.3.21
- Urgence 114 : https://info.urgence114.fr/

Outils observés
- https://coast.noaa.gov/slr/ ; https://basisinformatie-overstromingen.nl/ ; https://overstroomik.nl/ ; https://disaportal.gsi.go.jp/maps/ ; https://check-long-term-flood-risk.service.gov.uk/postcode ; https://earthquake.usgs.gov/data/shakemap/

Vidéo dans le navigateur
- MDN, VideoEncoder : https://developer.mozilla.org/en-US/docs/Web/API/VideoEncoder

**Accès qui ont échoué** : article de Macchione et al. 2019 sur les cartes d'inondation en 3D (403), Padilla et al. 2018 (503), guide de l'OMS sur la communication d'urgence (texte non accessible), NUREG-0700 (403), WebCodecs sur caniuse.com (connexion coupée). Ils ne sont pas utilisés ici.
