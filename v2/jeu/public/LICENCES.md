# Licences des fichiers livrés avec le jeu

## Interface enfant
- `polices/baloo2.woff2` : Baloo 2, The Baloo 2 Project Authors (https://github.com/EkType/Baloo2), licence SIL Open Font License 1.1.
- `icones/` : dessins faits pour le jeu.
# Licences des fichiers de `public/`

## Routes
- `textures/routes.jpg` : huit matières assemblées et recolorées à partir de textures Poly Haven (https://polyhaven.com), licence CC0 :
  asphalt_04, gravel_floor_02, old_stone_wall, leafy_grass, rocky_trail, brushed_concrete_2, stone_wall, concrete_pavement.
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
- `textures/nature/feuilles.jpg` et `feuilles_a.png` : dessinées par le projet (v2/generateur/nature_feuillage.py), aucune image extérieure.
- Arbres, vignes, herbes et rochers : modèles fabriqués par le projet (v2/jeu/src/rendu/arbres_modeles.js).
