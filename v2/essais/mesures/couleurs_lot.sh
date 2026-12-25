#!/bin/bash
# Relevé des teintes de façade sur une machine GitHub (blocs.yml, champ commande, blocs="0_4 1_4 2_4 3_4", quatre paquets : un téléchargement à la fois par machine).
# 1. couleurs_lot.sh a <calcul de couverture (panoramax_couverture.py)>     photos, classes, note de chaque position autour du GPS
# 2. couleurs_lot.sh b <calcul de l'étape a>                                  positions de toute la suite de photos, façades redressées, teintes
set -e
pip install -q duckdb pyogrio pyproj opencv-python-headless scikit-image transformers "torch" --extra-index-url https://download.pytorch.org/whl/cpu
mkdir -p couv travail; P="${PAQUET/_//}"; M=v2/essais/mesures
if [ "$1" = a ]; then
  gh run download "$2" -R "$REPO" -p 'blocs-*' -D c0 && cp c0/*/vues.parquet couv/
  python $M/panoramax_extrait.py travail/pano66.parquet > /dev/null
  B=BDTOPO_3-5_TOUSTHEMES_GPKG_LAMB93_D066_2026-09-15; curl -sfSL --retry 4 -A mesure-batiments/1.0 -o travail/b.7z https://data.geopf.fr/telechargement/download/BDTOPO/$B/$B.7z
  7z e -y -otravail travail/b.7z '*.gpkg' -r > /dev/null; rm travail/b.7z
  python $M/couleurs_photos_a.py sortie couv/vues.parquet travail/pano66.parquet "$(ls travail/*.gpkg)" "$P"
else
  python $M/couleurs_photos_b.py sortie "$2" "$P"
fi
