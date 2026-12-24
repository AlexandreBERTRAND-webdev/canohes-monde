#!/bin/bash
# Empreintes des façades relevées (matieres_photos.py) sur une machine GitHub. Usage (blocs.yml, blocs="0_4 1_4 2_4 3_4", quatre paquets) : matieres_lot.sh "<numéros des calculs du relevé>"
set -e
pip install -q scikit-image pillow transformers "torch" --extra-index-url https://download.pytorch.org/whl/cpu
for r in $1; do gh run download "$r" -R "$REPO" -p 'blocs-*' -D "d$r"; done
python v2/essais/mesures/matieres_photos.py sortie "$PAQUET" d*
