# Incendie, volet modèle : comment calculer la propagation du feu dans le 66

Étude du 29/12/2026. « Calcul maison » : chiffre obtenu ici avec les équations de la partie 3, à refaire avant toute publication. « Non vérifié » : je n'ai pas pu ouvrir la source d'origine. La végétation est traitée dans la note voisine `incendie-donnees.md` ; ici, on part de cette végétation pour calculer une vitesse, une intensité et une forme de feu.

## 1. Verdict

**Faisable et crédible pour comparer des scénarios ; partiel pour prédire une vitesse ou une heure d'arrivée.**

- Les équations sont publiques, complètes et vérifiables. J'ai réécrit le modèle de Rothermel en unités métriques et je l'ai comparé au code public du Missoula Fire Sciences Laboratory (Behave) : 160 cas, écart maximal de 0,6 % sur la vitesse et de 1 % sur l'intensité. Le code de référence passe ici ses 229 tests officiels.
- Le calcul est assez léger pour un navigateur. Une grille de 400 × 400 mailles de 25 m (10 km × 10 km) se calcule en 0,1 à 0,5 s dans Node avec 8 à 48 voisins par maille (terrain uniforme, calcul maison).
- Le point faible est le combustible. Aucun modèle de combustible n'a été calé sur des feux observés du 66 dans ce que j'ai pu ouvrir. Pour un même maquis et un même vent, deux choix défendables donnent 2,4 et 4,2 km/h.
- La littérature juge acceptable une erreur de ± 35 % sur la vitesse (précision du contrôle : seuil proposé par Cruz et Alexander en 2013, repris dans leur article de 2019). C'est l'ordre de grandeur à annoncer au mieux, et seulement après calage local.
- Conséquence pour l'outil : afficher une fourchette (jeu principal et variante), un vent et une humidité choisis par l'utilisateur, et la mention « scénario ». Jamais une prévision.

## 2. Données

| Nom | Producteur | Accès exact | Format | Résolution | Couverture 66, date | Licence | Test du 29/12/2026 |
|---|---|---|---|---|---|---|---|
| **BD Forêt v2** | IGN | `https://data.geopf.fr/wfs/ows`, couche `LANDCOVER.FORESTINVENTORY.V2:formation_vegetale` | WFS, GeoJSON | polygones ≥ 0,5 ha | tout le 66, 32 postes sur 32 ; édition 20/11/2018, photos 2015 | Licence Ouverte 2.0 | 200 ; attributs `code_tfv`, `tfv`, `essence` ; 13 023 polygones (test par point intérieur ; 13 025 par identifiant dans la note voisine) |
| **RPG 2024, parcelles catégorisées** | IGN, ASP | même WFS, couche `IGNF_RPG_PARCELLES-AGRICOLES-CATEGORISEES_2024:parcelles_agricole_categorisees_2024` | WFS, GeoJSON | parcelle | parcelles déclarées à la PAC, 2024 | Licence Ouverte (fiche IGN du RPG) | 200 ; carré de 20 km dans la plaine : 9 767 parcelles, 3 000 lues, dont 1 333 vignes et 315 jachères |
| **Corine Land Cover 2018** | SDES, Copernicus | même WFS, couche `LANDCOVER.CLC18_FR:clc18_fr` | WFS | 25 ha | tout le 66, 2018 | Licence Ouverte (corrigé au contrôle, [fiche](https://www.data.gouv.fr/datasets/corine-land-cover-occupation-des-sols-en-france)) | 200 ; trop grossier pour une commune, secours seulement |
| **Masque Forêt** | IGN | même WFS, couche `IGNF_MASQUE-FORET.2021-2023:masque_foret` | WFS | ≥ 0,5 ha | 2021 | Licence Ouverte 2.0 | 200 |
| **Carroyage DFCI** | IGN | même WFS, couche `GEOGRAPHICALGRIDSYSTEM.DFCI:carro_dfci_2x2_l93` | WFS | 2 km | tout le 66 | non vérifiée | 200 ; carreau rendu avec son nom (`GC42C9`) |
| **Modèles Scott et Burgan** (40) | USDA Forest Service | rapport RMRS-GTR-153, table 7 : `https://webarchive.library.unt.edu/web/20080925125331id_/http://www.fs.fed.us/rm/pubs/rmrs_gtr153.pdf` | PDF | sans objet | végétation des États-Unis, 2005 | document fédéral américain | 206 sur lecture partielle, 80 p. lues ; site officiel fs.usda.gov : 403 |
| **Modèles portugais** (V-, M-, F-) et code de référence | Missoula Fire Sciences Laboratory | `https://github.com/firelab/behave`, fichier `src/behave/fuelModels.cpp`, commit `3ca33d5` du 23/11/2026 | C++ | sans objet | végétation du Portugal | domaine public selon les en-têtes de plusieurs fichiers | 206 ; compilé ici, 229 tests sur 229 réussis |
| **CFIS / firebehavioR** (feu de cimes) | CRAN | `https://raw.githubusercontent.com/cran/firebehavioR/master/R/cfis_function.R` | R | sans objet | conifères d'Amérique du Nord | **GPL-2** (corrigé au contrôle, [DESCRIPTION](https://raw.githubusercontent.com/cran/firebehavioR/master/DESCRIPTION)) : reprendre les coefficients publiés, ne pas copier le code dans un produit fermé | 200 ; coefficients lus, paquet non exécuté |

À noter :

- Le RPG 2024 a un champ `inter_rang`. Sur les 1 333 vignes lues : « 0 » pour 901, « 100% » pour 188, « 50% » pour 103. Il semble décrire l'enherbement entre les rangs, donc distinguer une vigne qui coupe le feu d'une vigne qui peut le porter. Le sens exact du champ est à confirmer dans la notice de l'IGN.
- Behave contient depuis peu 18 modèles européens (les modèles portugais), plus proches de nos maquis que les modèles américains.

Hauteur de végétation (LiDAR HD), OCS GE, contours brûlés et teneur en eau des arbustes : voir `incendie-donnees.md`. Vent : voir la note météo.

## 3. Méthode et formules

### 3.1 Enchaînement

1. Pour chaque maille : combustible, pente, exposition, vent, humidité.
2. Rothermel donne la vitesse dans la direction la plus rapide.
3. Une ellipse donne la vitesse dans les autres directions.
4. Un calcul de chemin de temps minimal donne l'heure d'arrivée partout.
5. Byram donne l'intensité et la longueur de flamme.
6. Dans les pins, un test dit si le feu passe en cimes.

### 3.2 Vitesse de surface : Rothermel 1972, corrigé par Albini 1976

Forme métrique d'Andrews 2018 (RMRS-GTR-371, tables 3 et 6, annexe A), contrôlée sur l'original de 1972. Unités : R en m/min ; charges w en kg/m² ; σ (rapport surface/volume des particules) en cm⁻¹ ; vent U à mi-flamme en m/min ; épaisseur δ en m ; chaleur h en kJ/kg ; humidités M en fraction du poids sec.

```
R  = IR · ξ · (1 + φw + φs) / (ρb · ε · Qig)
IR = Γ' · Σ(mort, vivant) [ wn · h · ηM · ηs ]          kJ/m²/min

ρb = w0 / δ          β = ρb / ρp         ρp = 512,6 kg/m³
wn = w0 · (1 − 0,0555)                                    (Albini)
βop = 0,20395 · σ^−0,8189
Γ'max = 1 / (0,0591 + 2,926 · σ^−1,5)
A  = 8,9033 · σ^−0,7913                                   (Albini)
Γ' = Γ'max · (β/βop)^A · exp[A · (1 − β/βop)]
ηM = 1 − 2,59 r + 5,11 r² − 3,52 r³     avec r = min(1 ; M / Mx)
ηs = 0,174 · 0,010^−0,19 = 0,417
ξ  = exp[(0,792 + 3,7597 √σ)(β + 0,1)] / (192 + 7,9095 σ)
ε  = exp(−4,528 / σ)       Qig = 581 + 2594 · M           kJ/kg

Vent  : φw = C · (3,281 U)^B · (β/βop)^−E
        C = 7,47 exp(−0,8711 σ^0,55)   B = 0,15988 σ^0,54   E = 0,715 exp(−0,01094 σ)
Pente : φs = 5,275 · β^−0,3 · tan²(pente)
```

Mélange de plusieurs combustibles (Rothermel 1972, corrigé par Albini) :

- Surface de chaque classe : `A = σ·w/ρp`. Dans le mort, puis dans le vivant, σ, M et le produit `ε·Qig` sont des moyennes pondérées par A. Le σ général pondère ensuite mort et vivant par leur surface totale.
- Charge nette de chaque catégorie : `wn = Σ g·w·(1 − 0,0555)`. Le poids g d'une classe est la part de surface de toutes les classes du même groupe de taille. Groupes : σ ≥ 1200, 192, 96, 48 et 16 ft⁻¹. Oublier ce poids fausse l'intensité.
- Bois morts de 10 h et 100 h : σ = 109 et 30 ft⁻¹ dans tous les modèles.

Humidité d'extinction du vivant (Albini 1976, INT-30) :

```
Mx_vivant = 2,9 · W' · (1 − Mfd / Mx_mort) − 0,226        (jamais sous Mx_mort)
W' = Σ mort [w · exp(−138/σ)] / Σ vivant [w · exp(−500/σ)]        σ en ft⁻¹ ici
```

Herbe des modèles « dynamiques » : la part séchée passe dans le mort, `T = 1,33 − 1,11 · M_herbe`, bornée entre 0 et 1.

Plafond de vent de Rothermel : ne pas l'appliquer. Andrews, Cruz et Rothermel (2013) recommandent de l'enlever, et Behave le désactive par défaut.

### 3.3 Vent à mi-flamme

Le vent météo est mesuré à 10 m. Behave le ramène à 6,1 m (`U6,1 = U10 / 1,15`), puis à mi-flamme par un facteur WAF (Albini et Baughman 1979, longueurs en pieds) :

```
À découvert   : WAF = 1,83 / ln[(20 + 0,36 δ) / (0,13 δ)]
Sous couvert  : WAF = 0,555 / { √(f·H) · ln[(20 + 0,36 H) / (0,13 H)] }
                f = couvert × rapport de cime / 3 ; appliqué si f ≥ 0,05 et H ≥ 6 ft
```

Ordre de grandeur : 0,36 à 0,55 dans une lande, 0,10 à 0,16 sous une forêt fermée. Un même vent est donc 2 à 5 fois plus faible sur la flamme sous les arbres. Cet abri protège une forêt haute ; il disparaît si on l'ouvre trop.

### 3.4 Vent et pente ensemble

On additionne deux vecteurs, l'un vers l'amont, l'autre sous le vent (ω est l'angle entre les deux) :

```
X = R0·φs + R0·φw·cos ω      Y = R0·φw·sin ω
R = R0 + √(X² + Y²)          cap = atan2(Y, X), compté depuis l'amont
Vent équivalent : UE = [ (R/R0 − 1) · (β/βop)^E / C ]^(1/B) / 3,281      (m/min)
```

### 3.5 Forme du feu : l'ellipse

Rapport longueur/largeur, d'après Anderson 1983 dans la version de Finney 1998 (RMRS-RP-4, éq. 13), avec UE en m/s, plafonné à 8 :

```
LB = 0,936 e^(0,2566 UE) + 0,461 e^(−0,1548 UE) − 0,397
e  = √(LB² − 1) / LB
R(γ) = R · (1 − e) / (1 − e·cos γ)        γ = angle avec la direction la plus rapide
Recul : R(180°) = R · (1 − e) / (1 + e)
```

Départ ponctuel : le feu met du temps à atteindre sa vitesse. `R(t) = R · (1 − e^(−0,115 t))`, t en minutes, soit 90 % en 20 min (Finney 1998, éq. 29).

### 3.6 Heure d'arrivée : temps de parcours minimal

Finney (2002) cherche, entre les nœuds d'une grille, les chemins droits les plus rapides, chaque maille traversée gardant sa propre ellipse. Article d'origine non ouvert (403) ; méthode lue dans l'aide de FlamMap et dans Finney 2006. Vent et humidité y sont **constants pendant tout le calcul**. Pour un vent qui tourne, relancer le calcul par tranches à partir du front atteint.

**Piège mesuré ici.** Un plus court chemin naïf, de maille en maille, retarde la tête du feu, parce que le feu ne peut aller que dans les directions de la grille. Retard dans l'axe du vent, terrain uniforme (calcul maison) :

| Voisins par maille | LB = 1,3 (sous forêt), pire cas / moyen | LB = 2,9 (maquis, 40 km/h), pire cas / moyen | LB = 5, pire cas / moyen |
|---|---|---|---|
| 8 | 23 % / 15 % | **134 % / 89 %** | 408 % / 271 % |
| 16 | 8 % / 4 % | 45 % / 23 % | 136 % / 71 % |
| 32 | 4 % / 1 % | 21 % / 8 % | 65 % / 24 % |
| 80 | 1 % / < 1 % | 8 % / 2 % | 24 % / 6 % |

Avec 8 voisins, un feu de tramontane peut arriver plus de deux fois trop tard. À faire : tourner la grille dans l'axe du vent dominant et prendre au moins 80 voisins, ou suivre le front par une méthode de Huygens (type FARSITE). Le résultat doit être contrôlé sur terrain uniforme contre l'ellipse exacte.

### 3.7 Intensité et flamme : Byram 1959

```
I  = IR · R · (384/σ) / 60       kW/m       avec σ en ft⁻¹ (soit IR·R·12,6/σ/60 avec σ en cm⁻¹)
L  = 0,0775 · I^0,46             m
```

### 3.8 Passage en cimes (pins et sapins)

```
Seuil d'embrasement :  Io = [0,010 · CBH · (460 + 25,9 · FMC)]^1,5        kW/m
Seuil de feu actif  :  RAC = 3,0 / CBD                                     m/min
```

CBH : hauteur de la base des houppiers (m). CBD : densité du houppier (kg/m³). FMC : teneur en eau du feuillage (%). Formules de Van Wagner 1977, lues dans Scott et Reinhardt 2001 et Finney 1998 (article d'origine non ouvert). Scott et Reinhardt écrivent que la constante du premier seuil repose sur **une seule observation** et que ce critère n'a pas été bien testé.

Vitesse du feu de cimes, deux options :

| Option | Formule | Remarque |
|---|---|---|
| Rothermel 1991 | `R = 3,34 · R(modèle 10, vent à mi-flamme = 40 % du vent à 6,1 m)` | la plus ancienne, lue dans Scott et Reinhardt |
| Cruz et al. 2005 | `CROS = 11,02 · U10^0,90 · CBD^0,19 · e^(−0,17·EFFM)` ; feu passif : `CROS · e^(−CROS·CBD/3)` | U10 en km/h, EFFM = humidité des fines mortes en % ; article non ouvert (403), coefficients lus dans firebehavioR |

La documentation du CFIS exclut les peuplements à sous-étage d'arbustes hauts et ne traite pas la pente. Or c'est le cas courant de nos pinèdes sur garrigue. Option retenue : Cruz pour la vitesse, avec la mention « hors domaine de validité ».

### 3.9 Sautes de feu

Formule d'Albini pour un feu de surface poussé par le vent, lue dans Behave (`spot.cpp`) et reproduite ici à la valeur du test officiel (0,22005 mile) :

```
f = 322 · (0,474 · U)^−1,01          U : vent à 6,1 m en mi/h
H = 1,055 · √(f · I)                  hauteur du brandon (ft), I en Btu/ft/s
D = 0,000718 · U · √hc · [0,362 + ½·√(H/hc)·ln(H/hc)]  +  0,000278 · U · H^0,643      (miles, terrain plat)
hc = max(hauteur du couvert sous le vent ; 2,2·H^0,337 − 4)      (ft)
```

C'est une **distance maximale théorique**. Elle ne dit ni si un brandon part, ni s'il allume quelque chose. Pour un maquis à flammes de 7 à 10 m sous 40 km/h, elle donne 1,4 à 1,8 km (calcul maison). À montrer comme une bande de vigilance, jamais comme des points d'allumage.

### 3.10 Contrôle de bon sens : la règle des 10 %

Cruz et Alexander (2019), sur 118 incendies : la vitesse du feu vaut environ 10 % du vent moyen à 10 m, dans la même unité.

- Erreur moyenne : 42 % si le vent dépasse 30 km/h et si les fines mortes sont à 7,5 % d'humidité ou moins ; 54 % sous 30 km/h avec la même sécheresse ; 122 % si c'est plus humide et moins venté ; 74 % tous cas mêlés.
- La pente de régression des arbustes tempérés est de 8 %.
- Ne vaut pas pour l'herbe. Terrain plat ou ondulé. Le vent est un **vent moyen**, pas une rafale.

### 3.11 Paramètres des combustibles retenus

Valeurs converties en unités métriques. V-, M-, F- : code Behave. GR, GS, SH, TU, TL : Scott et Burgan 2005, table 7 (40 modèles comparés au code Behave, aucun écart).

| Modèle | Mort 1 h / 10 h / 100 h (t/ha) | Vivant herbe / bois (t/ha) | σ mort 1 h / herbe / bois (m⁻¹) | Épaisseur (m) | Mx (%) | Chaleur mort / vivant (kJ/kg) |
|---|---|---|---|---|---|---|
| V-MMb arbuste < 1 m, feuillage épais | 4 / 0,5 / 0 | 0 / 7 | 3000 / – / 3000 | 0,90 | 20 | 20500 |
| V-MMa arbuste > 1 m, feuillage épais | 6 / 4 / 0 | 0 / 13 | 2500 / – / 3000 | 1,70 | 24 | 20500 |
| V-MAb arbuste < 1 m, riche en bois mort | 6 / 0,5 / 0 | 0 / 7,5 | 4500 / – / 4500 | 0,50 | 35 | 21000 |
| V-MAa arbuste > 1 m, riche en bois mort | 9,5 / 2,5 / 0 | 0 / 14,5 | 3500 / – / 4000 | 1,05 | 35 | 21000 |
| V-MH arbuste bas vert avec herbe | 1 / 1 / 0 | 1,5 / 5,5 | 4500 / 8500 / 4000 | 0,55 | 25 | 19500 |
| V-Ha herbe haute | 0,5 / 0,1 / 0 | 2,5 / 0,3 | 4000 / 6000 / 4000 | 0,60 | 24 | 19000 |
| V-Hb herbe basse | 0,3 / 0 / 0 | 1,2 / 0 | 6000 / 6000 / – | 0,35 | 24 | 19000 |
| M-ESC litière et sous-bois, feuillus persistants | 5,65 / 1,5 / 0,48 | 0 / 7,89 | 5000 / – / 5500 | 0,50 | 27 | 20500 |
| M-CAD litière et sous-bois, feuillus caducs | 4,54 / 1,87 / 0,61 | 0 / 9,08 | 6000 / – / 5000 | 0,63 | 30 | 20000 |
| M-PIN litière et sous-bois, pins | 7,21 / 3 / 0 | 0 / 6,89 | 5500 / – / 6000 | 0,50 | 40 | 20500 / 21500 |
| F-FOL litière de feuillus | 2,67 / 1,27 / 0,69 | 0 / 1,16 | 4500 / – / 5000 | 0,15 | 25 | 20500 |
| F-PIN litière de pins | 6,5 / 1,5 / 0 | 0 / 0 | 5500 / – / – | 0,10 | 45 | 20500 |
| F-RAC litière compacte, aiguilles courtes | 3,75 / 2 / 1 | 0 / 1,18 | 6500 / – / 4500 | 0,05 | 28 | 20500 |
| GR1 herbe rase | 0,22 / 0 / 0 | 0,67 / 0 | 7218 / 6562 / – | 0,12 | 15 | 18608 |
| GR2 herbe basse | 0,22 / 0 / 0 | 2,24 / 0 | 6562 / 5906 / – | 0,30 | 15 | 18608 |
| GS1 herbe et arbustes, faible charge | 0,45 / 0 / 0 | 1,12 / 1,46 | 6562 / 5906 / 5906 | 0,27 | 15 | 18608 |
| GS2 herbe et arbustes, charge moyenne | 1,12 / 1,12 / 0 | 1,35 / 2,24 | 6562 / 5906 / 5906 | 0,46 | 15 | 18608 |
| SH2 arbustes, charge moyenne | 3,03 / 5,38 / 1,68 | 0 / 8,63 | 6562 / – / 5249 | 0,30 | 15 | 18608 |
| SH5 arbustes, forte charge | 8,07 / 4,71 / 0 | 0 / 6,50 | 2461 / – / 5249 | 1,83 | 15 | 18608 |
| TU1 sous-bois clair | 0,45 / 2,02 / 3,36 | 0,45 / 2,02 | 6562 / 5906 / 5249 | 0,18 | 20 | 18608 |
| TL2 litière de feuillus, faible charge | 3,14 / 5,16 / 4,93 | 0 / 0 | 6562 / – / – | 0,06 | 25 | 18608 |
| TL3 litière de conifères, charge moyenne | 1,12 / 4,93 / 6,28 | 0 / 0 | 6562 / – / – | 0,09 | 20 | 18608 |

Chêne-liège, modèles mesurés au Portugal (Fernandes 2009, table I), avec leur propre WAF. Une seule valeur de σ par modèle :

| Structure | Mort 1 h / 10 h (t/ha) | Vivant (t/ha) | σ (m⁻¹) | Épaisseur (m) | Mx (%) | Chaleur | WAF |
|---|---|---|---|---|---|---|---|
| Fermée et haute (QsCT) | 3,29 / 1,90 | 1,19 | 5583 | 0,17 | 22 | 20458 | 0,12 |
| Fermée et basse (QsCL) | 4,75 / 1,55 | 4,39 | 4666 | 0,39 | 25 | 20381 | 0,15 |
| Ouverte et basse (QsOL) | 1,28 / 2,52 | 1,00 | 5304 | 0,50 | 32 | 20390 | 0,36 |

L'auteur précise que ces modèles n'ont pas été ajustés sur des feux observés : bons pour comparer, pas pour prédire. **Non vérifié au contrôle** : l'article était inaccessible (éditeur 403, archive 429), les trois lignes de ce tableau n'ont pas été relues à la source. À relire avant usage.

Garrigue à chêne kermès, mesures INRAE sur 113 placettes (Pimont, Dupuy et Rigolot 2018). La charge fine dépend de l'âge depuis le dernier feu et de la fertilité `W∞` (3,22 à 7,36 kg/m²) :

```
W_total = W∞ · exp(−2,74 · âge^−0,383 − 0,902 · couvert_arbres)
W_fin   = W_total · 0,792/(2,93 + âge)^0,402 · (1 + 0,501·âge^0,173 + 0,520·âge^0,300)
Hauteur = (0,0479 · W∞ + 0,143 · couvert_arbres) · ln(âge + 0,736)
```

Calcul maison, fertilité moyenne : à 3 ans 0,76 kg/m² sur 0,32 m ; à 10 ans 1,29 kg/m² sur 0,58 m ; à 20 ans 1,50 kg/m² sur 0,74 m. V-MMb porte 1,1 kg/m² de combustible fin : il convient à une garrigue d'une dizaine d'années. La formule est mauvaise pour les deux premières années.

### 3.12 Table de correspondance, 32 postes de la BD Forêt v2

Deux jeux par poste, pour montrer la fourchette. La variante est plus sévère par la vitesse ou par l'intensité, rarement par les deux. Vitesse et intensité : calcul maison, terrain plat, vent moyen 40 km/h à 10 m, humidités mort 4/5/6 %, herbe 30 %, bois vivant 70 % (80 % pour les modèles de chêne-liège). Sous forêt fermée, le vent est réduit avec un couvert de 60 à 90 % et des arbres de 7 à 20 m selon le poste. Les seuils d'altitude (800 et 1 500 m) sont des choix de départ, à valider sur le terrain.

| Postes | Jeu principal | Variante | Vitesse (km/h) | Intensité (kW/m) | Pourquoi |
|---|---|---|---|---|---|
| LA4 lande, < 0,5 m | GS2 | V-MAb | 1,4 → 1,4 | 2 300 → 11 200 | mosaïque d'herbe et de buissons bas |
| LA4, 0,5 à 1 m | V-MMb | V-MAb | 1,5 → 1,4 | 7 100 → 11 200 | garrigue à kermès ; charge conforme à INRAE |
| LA4, > 1 m | V-MMa | SH5 | 2,4 → 4,2 | 20 200 → 23 100 | maquis haut, bruyère, vieux genêts |
| LA4, au-dessus de 1 500 m | GS2 | V-MH | 1,4 → 1,6 en sec ; moins de 0,1 en vert, vent 20 km/h | 2 300 → 5 000 | landes de montagne ; dépend surtout de l'humidité |
| LA6 formation herbacée | GR2 | V-Ha | 2,2 → 5,1 | 1 700 → 5 700 | herbe sèche : rapide, peu intense |
| FF1G06-06 chêne vert et chêne-liège | M-ESC | QsOL si suberaie claire | 0,3 → 0,9 | 2 300 → 1 000 | persistants à sous-bois ; suberaie mûre et haute : QsCT, 0,1 km/h |
| FF1-00, FF1-00-00, FF1G01-01, FF1-10-10, FF1-14-14, FF1-49-49 (chênes caducs, châtaignier, mélanges, robinier) | F-FOL | M-CAD | 0,1 → 0,35 | 250 → 2 200 | litière seule, ou avec sous-bois |
| FF1-09-09 hêtre ; FP peupleraie | TL2 | F-FOL | 0,01 → 0,1 | 10 → 220 | hêtre en TL2 chez Alcasena et al. 2016, cité par Fernandes et al. 2025 ; peupleraie : choix maison |
| FF2-57-57 pin d'Alep ; FF2-51-51 pin maritime | M-PIN et test de cimes | idem, cimes actives | 0,5 → 4,6 | 3 800 en surface | pins sur garrigue ; F-PIN (0,2 km/h) si le sous-bois est enlevé |
| FF2G53-53 laricio, noir ; FF2-80-80, FF2-81-81 autres pins ; FF32 mixte à conifères | F-PIN et test de cimes | M-PIN | 0,2 → 0,4 | 620 → 3 200 | litière d'aiguilles, sous-bois variable |
| FF2-52-52 pin sylvestre | TL3 et test de cimes | M-PIN | 0,02 → 0,4 | 20 → 3 200 | très différent selon le sous-bois |
| FF2G58-58 pin à crochets | TL3 | TU1 | 0,02 → 0,05 | 20 → 70 | choix maison : altitude, sous-bois d'herbe et d'arbustes nains |
| FF2G61-61 sapin, épicéa ; FF2-64-64 douglas ; FF2-00, FF2-00-00, FF2-90-90, FF2-91-91 | TL3 | F-RAC | 0,02 → 0,03 | 10 → 40 | litière compacte ; selon Fernandes et al. 2025, sapinières et pessières fermées sont parmi les moins inflammables d'Europe |
| FF2-63-63 mélèze | TU1 | GS1 | 0,05 → 0,3 | 70 → 280 | choix maison, herbe sous couvert clair |
| FF31 mixte à feuillus | F-FOL | M-CAD | 0,1 → 0,35 | 250 → 2 200 | comme les feuillus |
| FF0, FO0 forêt sans arbres (coupe, jeune plantation) | GS2 | V-MMb | 1,4 → 1,5 | 2 300 → 7 100 | recrû d'herbe et d'arbustes |
| FO1, FO3 forêt ouverte, sous 800 m | QsOL | V-MH | 0,9 → 1,6 | 1 000 → 5 000 | arbres clairs sur garrigue |
| FO2 conifères ouverts sous 800 m | V-MH | V-MMb | 1,6 → 1,5 | 5 000 → 7 100 | pins clairs sur garrigue |
| FO1, FO2, FO3 au-dessus de 800 m | TU1 | GS1 | 0,1 → 0,9 | 180 → 880 | surtout pins de montagne clairs |

Hors BD Forêt : vigne travaillée = non combustible (NB3) ; vigne enherbée = GR1 (0,8 km/h), variante GR2 (2,2) ; friche et jachère = GS2, variante V-Ha (1,4 → 5,1) ; bâti NB1, eau NB8, neige NB2, roche nue NB9.

**Écart avec la note voisine.** `incendie-donnees.md` propose les modèles FirEUrisk (SH2, SH7, SH5, TU1, TU5). Deux d'entre eux posent problème une fois passés dans le moteur :

- SH2 pour la lande basse donne 0,35 km/h sous 40 km/h de vent très sec, quatre fois moins que GS2 ou V-MMb. Cela paraît trop lent pour une garrigue sous tramontane.
- TU1 sous chêne vert donne 0,05 km/h et des flammes de 0,5 m.

Fernandes, Guiomar et Sá (2025) critiquent cette table pour la simulation, et ses auteurs déconseillent eux-mêmes leur carte à 1 km pour simuler un feu précis. Je recommande donc les deux jeux ci-dessus, et de garder FirEUrisk comme troisième point de comparaison.

## 4. Cas de validation

### 4.1 Cas témoin n° 1 : test officiel de Behave

Modèle GS4 ; humidités 6 / 7 / 8 / 60 / 90 % ; vent 5 mi/h à 6,1 m (9,25 km/h à 10 m) vers l'amont ; pente 30 % ; couvert 50 %, arbres de 30 ft, rapport de cime 0,5.

**Attendu : 8,876 chains/h, soit 2,976 m/min** ; intensité 2 073 kW/m, flamme 2,60 m, longueur/largeur 1,159, recul 0,978 m/min. Les formules de la partie 3, recodées telles qu'elles sont écrites ici, donnent 2,985 m/min, 2 084 kW/m et 1,159 : 0,3 à 0,5 % d'écart, probablement dû aux arrondis des constantes. Paramètres GS4 (Scott et Burgan, table 7) : mort 1,90 / 0,30 / 0,10 et vivant 3,40 / 7,10 tonnes américaines par acre (× 2,2417 pour des t/ha), σ 1800 / 1600 / 1600 ft⁻¹, épaisseur 2,1 ft, extinction 40 %, modèle dynamique.

### 4.2 Cas témoin n° 2 : exemple publié avec passage en cimes

Scott et Reinhardt 2001, tables 5 et 6, vent 40 km/h à 6,1 m, pente 20 %, feuillage à 100 %.

| Grandeur | Peuplement A (modèle 5, WAF 0,15, mort 5/6/8 %, vivant 117 %), publié / recalculé | Peuplement B (modèle 10, WAF 0,12, mort 8/9/10 %, vivant 117 %), publié / recalculé |
|---|---|---|
| Vitesse de surface (m/min) | 4,6 / 4,56 | 1,4 / 1,40 |
| Intensité de surface (kW/m) | 470 / 470 | 313 / 314 |
| Seuil d'embrasement (kW/m), CBH 1,5 et 0,9 m | 309 / 309 | 144 / 144 |
| Vitesse en cimes, Rothermel 1991 (m/min) | 23,1 / 23,1 | 20,4 / 20,4 |
| Seuil de feu actif (m/min), CBD 0,06 et 0,21 | 50 / 50 | 14 / 14,3 |
| Conclusion publiée | cimes passives | cimes actives |

Une autre valeur du même rapport (annexe A, vitesse critique de 1,08 m/min) n'est pas retrouvée : j'obtiens 2,0 en supposant un feuillage à 100 %, donnée que l'exemple ne précise pas. Ne pas s'en servir comme test.

### 4.3 Cas témoin n° 3 : maquis haut du 66

Modèle V-MAa, vent 40 km/h à 10 m, humidités 4 / 5 / 6 / 30 / 70 %, sans abri (WAF 0,47). Calcul maison.

| Pente | Vent par rapport à la montée | Vitesse (m/min) | Intensité (kW/m) | Flamme (m) | Longueur/largeur |
|---|---|---|---|---|---|
| 0 | – | 41,2 (2,5 km/h) | 36 700 | 9,7 | 2,86 |
| 30 % | même sens | 43,6 | 38 800 | 10,0 | 3,04 |
| 30 % | de travers (90°) | 41,3 | 36 700 | 9,8 | 2,87 |
| 50 % | même sens | 47,8 | 42 500 | 10,4 | 3,40 |

Sous 40 km/h de vent, la pente ne change presque rien. Sans vent, 50 % de pente multiplie la vitesse de V-MMb par 9 (0,45 → 4,0 m/min).

Sensibilité, même cas : bois mort + 2 points, − 6 % ; arbustes vivants à 50 % d'eau au lieu de 70 %, + 29 % ; à 90 %, − 18 % ; vent 30 km/h, − 27 % ; vent 60 km/h, + 57 %. Dans ce modèle, l'eau des arbustes et le vent comptent beaucoup plus que l'humidité du bois mort.

### 4.4 Cas témoin n° 4 : pin d'Alep et débroussaillement

Couvert 60 %, arbres de 9 m, même météo. CBH de 3 m et CBD de 0,15 kg/m³, dans les plages mesurées en Grèce (3,0 à 6,5 m ; 0,09 à 0,22) par Mitsopoulos et Dimitrakopoulos 2007 (résumé seul lu, texte complet en erreur 503). Calcul maison.

- Seuil d'embrasement : 875 kW/m, flamme de 1,75 m.
- Avec sous-bois (M-PIN) : 3 800 kW/m. Le seuil est dépassé, le feu monte en cimes.
- Sans sous-bois (F-PIN) : 720 kW/m. Sous le seuil, le feu reste au sol à 0,2 km/h.
- Feu de cimes : 4,6 km/h avec Cruz 2005 (fines à 6 %), 1,7 km/h avec Rothermel 1991. **Un facteur 2,8 entre deux modèles reconnus.** Les deux dépassent le seuil de feu actif (20 m/min, soit 1,2 km/h). La règle des 10 % donne 4 km/h, plus près de Cruz.

### 4.5 Comparaison avec des simulations physiques des Maures

Schaffhauser et al. 2015, modèle Firetec, terrain plat, vent de 10 m/s à 40 m de haut, conditions sévères. Pour comparer, j'ai supposé 27 km/h à 10 m (profil logarithmique, mon hypothèse) et des humidités 3 / 4 / 5 / 30 / 60 %.

| Formation | Firetec (km/h) | Rothermel ici (km/h) |
|---|---|---|
| Maquis haut | 3,8 (1,7 à 4,1 selon la variante) | V-MMa 1,9 ; SH5 3,2 |
| Maquis moyen sous suberaie | 3,9 (2,2 à 5,5) | QsCL 0,25 ; M-ESC 0,9 à découvert |
| Maquis moyen arboré (type 4, ajout du contrôle) | 1,3 avec arrêt du feu ; 2,8 et 3,5 pour les deux autres cas | non calculé |
| Maquis bas, 3 ans | 1,4 (1,1 à 1,6) | V-MMb 1,2 ; GS2 0,95 |
| Suberaie et chênaie sans feu depuis 47 ans | 0 à 0,7, le feu s'arrête | QsCT : très lent |

L'ordre est le bon, les valeurs de Rothermel sont plus basses. Les auteurs signalent que Firetec, avec un front infiniment large, donne des vitesses plus fortes que les brûlages dirigés. Le maquis sous suberaie est nettement sous-estimé ici : il faut montrer la fourchette complète pour cette formation, et le dire.

### 4.6 Feux réels

- **Aude, août 2025** : la presse météo parle d'une avancée « proche de 5 km/h », de rafales de 50 à 70 km/h, 34 °C et moins de 25 % d'humidité. Je n'ai pas trouvé de vent moyen ni de mesure scientifique publiée. Sans vent moyen, la règle des 10 % ne peut pas être testée sur ce feu : ce n'est pas une validation.
- **66** : aucune vitesse chiffrée trouvée pour Cerbère (avril 2023) ni pour Montalba et Rodès (juillet 2026). Le calage demande l'heure de passage du front en plusieurs points, donc les relevés du SDIS 66 (main courante, images aériennes datées), et le vent moyen d'une station proche.

Épreuve à faire avant toute présentation : rejouer Montalba 2026 et Opoul 2022 depuis le point de départ, sans régler le modèle, et publier l'écart d'heure et de surface.

## 5. Limites, et ce qu'il ne faut pas affirmer

**Ne pas affirmer :**

- « Le feu atteindra telle rue à telle heure. » Dire : « dans ce scénario, sans intervention, ordre de grandeur ».
- « Modèle validé pour les Pyrénées-Orientales. » Il ne l'est pas. Seul le calcul est vérifié, pas sa ressemblance avec un feu local.
- « Le village est protégé », parce que le feu simulé s'arrête aux maisons. Le bâti est codé non combustible : le modèle ne sait rien de l'incendie des maisons, des jardins et des haies.
- « La vigne arrête le feu. » Vrai dans le modèle si elle est travaillée ; faux si elle est enherbée ou abandonnée, et les sautes passent par-dessus.
- Une probabilité de feu de cimes dans une pinède sur garrigue : le modèle disponible exclut ce cas.
- Un lieu d'atterrissage de braises.

**Limites du modèle :**

- Rothermel suppose un combustible continu, homogène, au sol, et un feu établi. Il ne connaît ni les rafales, ni les tourbillons, ni l'appel d'air du feu, ni l'embrasement éclair dans un thalweg.
- La lutte des pompiers n'est pas simulée : les surfaces brûlées seront surestimées dans la durée.
- La vitesse de surface est probablement sous-estimée dans les maquis par grand vent : 1,4 à 2,5 km/h avec les modèles portugais sous 40 km/h, contre 4 avec la règle des 10 %.
- Le poste LA4 mélange garrigue, maquis, friche et lande de montagne. Sans hauteur LiDAR, la carte de vitesse n'a pas de valeur à l'échelle d'une commune.
- La densité des arbustes varie d'un facteur 10 d'une espèce à l'autre, de 0,39 à 4,88 kg/m³ (Armand et al. 1993, cité par Fernandes et al. 2025).
- Un vent uniforme sur une commune de montagne est faux. Il faut au moins un vent modifié par le relief.
- Un modèle empirique pour arbustes (Anderson et al. 2015) serait un bon troisième avis. Je n'ai pas pu ouvrir ses coefficients (403) : non vérifié, non utilisé.

**À afficher à l'écran :** la date de la végétation, le vent et l'humidité choisis, les deux jeux de combustible, la mention « sans intervention », et un renvoi vers les consignes de la préfecture et du SDIS. Ne pas publier de simulation nominative autour d'un établissement ou d'un ouvrage sensible.

## 6. Cas d'usage

1. **Débroussailler, ou pas** : même départ, même vent, deux états du sous-bois. L'exemple du pin d'Alep (3 800 contre 720 kW/m) montre l'effet sur le passage en cimes. C'est l'usage le plus solide, car il compare deux calculs du même modèle.
2. **Comparer des situations de vent** : tramontane, marin, jour calme. Montrer quels versants et quels quartiers sont exposés selon le vent.
3. **Discuter d'une coupure** (vigne entretenue, pâturage, bande débroussaillée) avec la mairie et la DFCI, en ordre de grandeur, sautes de feu comprises.
4. **Formation et exercice communal** : une chronologie fictive, présentée comme telle, pour travailler le plan communal de sauvegarde. Pas d'usage pendant un vrai feu.

Ordre de réalisation : moteur et cas témoins 1 et 2 en tests automatiques ; contrôle de l'ellipse sur terrain uniforme ; deux jeux de combustible ; cimes ; épreuve sur Montalba 2026 et Opoul 2022 ; relecture par le SDIS 66, la DDTM ou INRAE avant toute présentation publique.

## 7. Sources

**Équations, lues**
- Andrews 2018, RMRS-GTR-371 : https://research.fs.usda.gov/treesearch/55928 (403) ; copie lue : https://web.archive.org/web/2020id_/https://www.fs.fed.us/rm/pubs_series/rmrs/gtr/rmrs_gtr371.pdf
- Rothermel 1972, INT-115 : https://archive.org/details/mathematicalmode115roth
- Albini 1976, INT-30 : copie d'archive lue pour l'humidité d'extinction du vivant (p. 88-89)
- Anderson 1983, INT-305 : https://archive.org/details/predictingwinddr305ande
- Finney 1998, RMRS-RP-4 (FARSITE) : https://web.archive.org/web/2020id_/https://www.fs.fed.us/rm/pubs/rmrs_rp004.pdf
- Scott et Reinhardt 2001, RMRS-RP-29 : https://web.archive.org/web/2015id_/http://www.fs.fed.us/rm/pubs/rmrs_rp029.pdf
- Finney 2006, RMRS-P-41 (FlamMap) et documentation du CFIS, RMRS-P-73, p. 249-251 : copies d'archive lues
- Andrews, Cruz et Rothermel 2013 (plafond de vent) : par Andrews 2018
- Aide FlamMap, temps de parcours minimal : https://owfflammaphelp62.firenet.gov/Tech_Topics/Tech_MTT.htm
- Cruz et Alexander 2019 : https://doi.org/10.1007/s13595-019-0829-8 (503 ce jour ; copie d'archive lue)
- Code Behave : https://github.com/firelab/behave

**Équations, article d'origine non ouvert (valeurs reprises d'une source secondaire)**
- Van Wagner 1977 : https://doi.org/10.1139/x77-004
- Finney 2002 : https://doi.org/10.1139/x02-068
- Cruz et al. 2005 : https://doi.org/10.1139/x05-085 ; coefficients : https://raw.githubusercontent.com/cran/firebehavioR/master/R/cfis_function.R
- Byram 1959, Albini et Baughman 1979, Rothermel 1991, Albini 1983 : par Andrews 2018, Scott et Reinhardt 2001 et Behave
- Anderson et al. 2015 : https://doi.org/10.1071/WF14130 (coefficients non vérifiés, non utilisés)

**Combustibles**
- Scott et Burgan 2005, RMRS-GTR-153 : https://webarchive.library.unt.edu/web/20080925125331id_/http://www.fs.fed.us/rm/pubs/rmrs_gtr153.pdf
- Fernandes 2009 : https://doi.org/10.1051/forest/2009013
- Pimont, Dupuy et Rigolot 2018 (INRAE, chêne kermès) : https://doi.org/10.1007/s13595-018-0713-y
- Schaffhauser et al. 2015 (Maures) : https://doi.org/10.1016/j.crvi.2015.10.001
- Mitsopoulos et Dimitrakopoulos 2007 (pin d'Alep, résumé seul) : https://doi.org/10.1051/forest:2007006
- Aragoneses et al. 2023 (FirEUrisk) : https://essd.copernicus.org/articles/15/1287/2023/
- Fernandes, Guiomar et Sá 2025 (critique, prépublication) : https://essd.copernicus.org/preprints/essd-2024-587/
- Modèles Prometheus : document d'origine non trouvé en accès direct, non utilisés

**Données et feux**
- WFS de la Géoplateforme : https://data.geopf.fr/wfs/ows?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetCapabilities
- Fiche et licence du RPG : https://data.geopf.fr/csw?SERVICE=CSW&VERSION=2.0.2&REQUEST=GetRecordById&ID=IGNF_RPG&ELEMENTSETNAME=full&OUTPUTSCHEMA=http://www.isotc211.org/2005/gmd
- Licences BD Forêt et Masque Forêt : https://www.data.gouv.fr/datasets/bd-foret-r ; https://www.data.gouv.fr/datasets/masque-foret
- Feu de l'Aude 2025 : https://www.meteo-paris.com/actualites/incendie-dramatique-et-meurtrier-dans-l-aude-le-plus-grand-feu-de-l-ete
- Feu de Cerbère 2023 : https://www.maire-info.com/incendie-secours/pyrenees-orientales-premier-grand-incendie-annee-plus-900-hectares-parcourus-article-27416
