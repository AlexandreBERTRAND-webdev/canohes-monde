#!/bin/bash
# Lance facades_photos.py sur une machine GitHub. Usage : facades_lot.sh <numéro du calcul de couverture> <zone> <photos> [part/parts]   (variable CALE : vérification de l'optique seulement)
set -e
pip install -q duckdb pyogrio opencv-python-headless transformers timm "torch" --extra-index-url https://download.pytorch.org/whl/cpu
[ -f couv/vues.parquet ] || gh run download "$1" -R "$REPO" -p 'blocs-*' -D c0 && mkdir -p couv && cp c0/*/vues.parquet couv/ 2>/dev/null || true
mkdir -p travail
[ -f travail/pano66.parquet ] || python v2/essais/mesures/panoramax_extrait.py travail/pano66.parquet > /dev/null
if ! ls travail/*.gpkg >/dev/null 2>&1; then
  B=BDTOPO_3-5_TOUSTHEMES_GPKG_LAMB93_D066_2026-09-15; curl -sfSL --retry 4 -A mesure-batiments/1.0 -o travail/b.7z https://data.geopf.fr/telechargement/download/BDTOPO/$B/$B.7z
  7z e -y -otravail travail/b.7z '*.gpkg' -r > /dev/null; rm travail/b.7z
fi
python v2/essais/mesures/facades_photos.py sortie couv/vues.parquet "$(ls travail/*.gpkg)" "$2" "$3" "${4:-0/1}"
