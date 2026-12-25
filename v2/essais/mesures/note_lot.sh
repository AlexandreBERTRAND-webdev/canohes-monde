#!/bin/bash
# Note automatique du face à face, sur une machine GitHub (blocs.yml, champ commande). Usage : note_lot.sh "<numéros des essais du jeu, du plus ancien au plus récent>"
# Écrit sortie/note_jeu.json (photo contre jeu), sortie/note_plancher.json (photo contre photo d'à côté) et sortie/planche.jpg.
set -e
pip install -q duckdb pyproj scikit-image scipy shapely opencv-python-headless pillow transformers "torch" --extra-index-url https://download.pytorch.org/whl/cpu
M=v2/essais/mesures; mkdir -p f/jeu v travail sortie; cp $M/face_a_face_lieux.json f/lieux.json
python $M/face_a_face.py prepare f/lieux.json f > /dev/null
for r in $1; do rm -rf t && mkdir t && gh run download "$r" -R "$REPO" -n captures -D t && cp t/*.png f/jeu/; done
python $M/face_a_face.py planche f/lieux.json f sortie/planche.jpg
python $M/panoramax_extrait.py travail/pano66.parquet > /dev/null
python $M/face_a_face.py voisins f/lieux.json f v/lieux.json travail/pano66.parquet
python $M/face_a_face.py prepare v/lieux.json v > /dev/null && mv v/reel f/voisin
echo "== photo contre jeu"; python $M/face_a_face.py note f/lieux.json f sortie/note_jeu.json
echo "== photo contre photo voisine"; python $M/face_a_face.py note f/lieux.json f sortie/note_plancher.json voisin
