# Licences des fichiers livrés avec le jeu

## Interface enfant
- `polices/baloo2.woff2` : Baloo 2, The Baloo 2 Project Authors (https://github.com/EkType/Baloo2), licence SIL Open Font License 1.1.
- `icones/` : dessins faits pour le jeu.
# Licences des fichiers de `public/`

## Routes
- `textures/routes.jpg` : huit matières assemblées et recolorées à partir de textures Poly Haven (https://polyhaven.com), licence CC0 :
  asphalt_04, gravel_floor_02, old_stone_wall, leafy_grass, rocky_trail, brushed_concrete_2, stone_wall, concrete_pavement.
- `ouvrages/peage.glb` : gare de péage modelée par le projet dans Blender (v2/jeu/outils/blender/peage.py), aucun maillage extérieur, aucune marque.
## Lointain et ciel
- `ciel/cumulus.webp` : nuages calculés par le projet (v2/jeu/outils/nuages.py), aucune image extérieure. Ciel, lune, étoiles : dessinés par le code.
- `donnees/lointain.bin` (relief) : RGE ALTI de l'IGN (licence ouverte Etalab 2.0) dans le département ; ailleurs Copernicus DEM GLO-30 :
  « © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved ».
- `donnees/lointain.webp`, `donnees/lointain_loin.webp` : BD ORTHO de l'IGN (licence ouverte Etalab 2.0) dans le département ; ailleurs
  « Sentinel-2 cloudless - https://s2maps.eu by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2016) », licence CC BY 4.0,
  couleurs modifiées. Cette mention doit rester lisible dans les sources affichées par le jeu.
- `donnees/lointain_plaine.webp` : BD ORTHO de l'IGN (licence ouverte Etalab 2.0), fondue au bord dans l'image précédente.
- `donnees/lointain_detail.webp` : grain du sol tiré de la BD ORTHO de l'IGN (licence ouverte Etalab 2.0).
# Licences des données et textures du jeu

## Nature
- `textures/nature/sols.jpg` et `sols_h.jpg` : douze textures de sol réduites en 512 px et neutralisées en couleur, toutes sous licence CC0.
  - Poly Haven (polyhaven.com) : withered_grass, dry_ground_rocks, forest_leaves_03, forrest_ground_01, rock_face_03, gravel_ground_01, ganges_river_pebbles, aerial_grass_rock.
  - ambientCG (ambientcg.com) : Grass004, Ground054, Asphalt031, Ground037.
- `textures/nature/feuilles.webp` et `feuilles_a.webp` : rameaux, herbes et palmes modélisés feuille par feuille et rendus par le projet avec Blender (v2/jeu/outils/blender/arbres_rameaux.py et arbres_atlas.py).
  Quatre cases d'écorce viennent de textures Poly Haven (polyhaven.com), licence CC0 : bark_brown_02, bark_platanus, pine_bark, palm_bark.
- `nature/arbres.bin` : charpentes des arbres fabriquées par le projet (v2/jeu/outils/blender/arbres_charpentes.py).
- Vignes, herbes, buissons et rochers : modèles fabriqués par le projet (v2/jeu/src/rendu/arbres_modeles.js).
# Licences des fichiers de `public/`

## Bâtiments
- `bati/matieres.webp` et `bati/matieres_n.webp` : treize des seize matières de mur et de toit, réduites en 512 px et ramenées à une moyenne grise, à partir de textures
  Poly Haven (https://polyhaven.com), licence CC0 : stone_wall, medieval_blocks_05, brick_wall_006, box_profile_metal_sheet,
  concrete_wall_008, hinoki_planks, clay_roof_tiles_02, roof_09, roof_slates_03, roof_slates_02, corrugated_iron, gravel_floor_02, brown_floor_tiles.
  Les deux enduits et la verrière sont fabriqués par le projet (v2/jeu/outils/textures_batiments.py).
- `bati/travees_c.webp`, `travees_m.webp`, `travees_n.webp` : fenêtres, portes et vitrines dessinées par le projet
  (v2/jeu/outils/textures_batiments.py), aucune image extérieure.
- Baies modelées, volets, tuiles rondes, descentes d'eau, climatiseurs, boîtes aux lettres, jardinières, linge, paraboles, antennes, câbles, pots et appliques : formes fabriquées par le code
  (v2/jeu/src/rendu/batiments_formes.js), aucun modèle extérieur.
## Véhicules
- Carrosseries, avions, hélicoptère, habitacles : modèles fabriqués par le projet (v2/jeu/src/vehicules), aucune marque ni modèle réel copié, aucun maillage extérieur.
- `vehicules/*.glb` : voitures, bus, camion de pompiers, tracteur, moto, vélo, avions et hélicoptère dessinés par le projet et construits sous Blender (v2/jeu/outils/blender/vehicules*.py), aucune marque ni modèle réel copié, aucun maillage extérieur. Blender (GPL) et meshoptimizer (MIT) servent d'outils et ne sont pas livrés avec le jeu.
- `vehicules/pietons.bin` : silhouettes sculptées par le projet (v2/jeu/outils/blender/vehicules_pietons.py), aucun maillage extérieur.
- `vehicules/*.webp` : images du menu, photographies de ces modèles faites par v2/jeu/outils/blender/vehicules_photo.mjs.
- Marquages (plaques, bandes, blason sang et or) : dessinés par le code au démarrage.
- Sons (moteurs, vent, klaxons, sirènes, oiseaux, cigales, vagues) : synthétisés dans le navigateur, aucun enregistrement.
## Panneaux et décor
- `signes/overpass-700.woff2` et `signes/overpass-600i.woff2` : police Overpass (https://github.com/RedHatOfficial/Overpass), licence SIL Open Font License 1.1, réduite aux caractères utiles. Elle remplace les caractères L1, L2 et L4 des panneaux français, qui ne sont pas libres.
- `src/objets/lettres.json` : contours de la même police Overpass Bold (SIL OFL 1.1), triangulés par `v2/essais/mesures/lettres.py` pour les lettres en relief des grandes enseignes.
- Enseignes de magasins : noms écrits dans cette police, couleurs et formes générales seulement (`v2/generateur/donnees66/enseignes.json` dit d'où vient chaque couleur). Aucun logo ni dessin de lettres d'une marque. Les marques appartiennent à leurs propriétaires ; projet personnel non officiel, sans lien avec elles.
- `signes/pictos.webp` : silhouettes des panneaux de danger et d'indication, tirées des dessins de panneaux français de Wikimedia Commons (domaine public).
- Tous les autres dessins de panneaux, enseignes, drapeaux et plaques sont tracés par le code au démarrage (`v2/jeu/src/objets`), sans image extérieure. Les enseignes ne reprennent aucun logo : seulement le nom du commerce et une couleur.
- `decor/objets.bin` : mobilier de rue, passants assis, terrasses, étals, deux-roues, plage, bateaux, phares, paquebot Lydia et tour de Thémis, modelés par le projet dans Blender (`v2/jeu/outils/blender/decor*.py`), sans modèle ni image extérieurs, aucune marque reproduite. Blender (licence GPL) sert seulement à les fabriquer, il n'est pas livré avec le jeu.
- Clôtures, terrains, voitures garées simplifiées : formes fabriquées par le projet. Leur grain réemploie les matières du domaine Bâtiments.
- `monuments66.json` : positions tirées de Wikidata (CC0) et de la BD TOPO de l'IGN (Licence Ouverte 2.0) ; phrases rédigées pour le jeu à partir des articles de fr.wikipedia.org cités dans le champ « source ».
- Emplacements des panneaux, commerces, lampadaires et objets : calculés par `v2/generateur` à partir de la BD TOPO de l'IGN (Licence Ouverte 2.0), des relevés laser LiDAR HD de l'IGN (Licence Ouverte 2.0) et d'OpenStreetMap (© les contributeurs d'OpenStreetMap, licence ODbL).
