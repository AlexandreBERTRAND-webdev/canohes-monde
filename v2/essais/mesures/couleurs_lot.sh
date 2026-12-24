#!/bin/bash
# Relevé des teintes de façade sur une machine GitHub (blocs.yml, champ commande, un « bloc » par machine, quatre machines au plus : un téléchargement à la fois par machine).
# Usage : couleurs_lot.sh <calcul de couverture> <calculs déjà faits, séparés par des virgules, ou -> <part/parts, ou auto : d'après le bloc demandé 0_4, 1_4...>
set -e
pip install -q duckdb pyogrio pyproj opencv-python-headless scikit-image transformers "torch" --extra-index-url https://download.pytorch.org/whl/cpu
mkdir -p couv travail; gh run download "$1" -R "$REPO" -p 'blocs-*' -D c0 && cp c0/*/vues.parquet couv/
python v2/essais/mesures/panoramax_extrait.py travail/pano66.parquet > /dev/null
B=BDTOPO_3-5_TOUSTHEMES_GPKG_LAMB93_D066_2026-09-15; curl -sfSL --retry 4 -A mesure-batiments/1.0 -o travail/b.7z https://data.geopf.fr/telechargement/download/BDTOPO/$B/$B.7z
7z e -y -otravail travail/b.7z '*.gpkg' -r > /dev/null; rm travail/b.7z; : > deja.txt
if [ "$2" != - ]; then for r in ${2//,/ }; do gh run download "$r" -R "$REPO" -p 'blocs-*' -D "d$r"; cat d$r/*/facades_*.jsonl | python -c "import json,sys; print('\n'.join(json.loads(l)['photo'] for l in sys.stdin))" >> deja.txt; rm -rf "d$r"; done; fi
P="$3"; [ "${P:-auto}" = auto ] && P="${PAQUET/_//}"
python v2/essais/mesures/couleurs_photos.py sortie couv/vues.parquet travail/pano66.parquet "$(ls travail/*.gpkg)" "$P" deja.txt
