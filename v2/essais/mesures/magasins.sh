#!/bin/bash
# Toute la mesure des magasins, sur GitHub : gh workflow run blocs.yml --ref <branche> -f blocs="343_3086" -f paquets=1 -f commande='bash v2/essais/mesures/magasins.sh [calcul dont on reprend l inventaire]'
set -o pipefail
JEU=https://alexandrebertrand-webdev.github.io/canohes-monde-essai/
pip install -q pmtiles mapbox-vector-tile
mkdir -p inv jeu sortie/controle
if [ -n "$1" ]; then gh run download "$1" -R "$REPO" -p 'blocs-*' -D i0 && cp i0/*/*.json* inv/; else python v2/essais/mesures/magasins_inventaire.py communs inv; fi
[ -n "$2" ] && gh run download "$2" -R "$REPO" -p 'blocs-*' -D i1 && cp i1/*/atp.json i1/*/carburants.json inv/      # deuxième numéro : calcul dont on reprend All The Places
[ -f inv/atp.json ] || python v2/essais/mesures/magasins_atp.py inv/atp.json
[ -f inv/carburants.json ] || python v2/essais/mesures/magasins_inventaire.py communs inv carburants
python v2/essais/mesures/magasins_croise.py inv jeu communs sortie --blocs
(cd v2/jeu && npm ci --no-audit --no-fund --silent)
node v2/essais/mesures/magasins_jeu.mjs $JEU jeu $(cat sortie/blocs.txt) | tail -3
python v2/essais/mesures/magasins_croise.py inv jeu communs sortie | tee sortie/resume.txt
python v2/essais/mesures/parkings_plan.py sortie/magasins.json inv/osm.json.gz communs sortie | tee -a sortie/resume.txt
python v2/essais/mesures/parkings_plan.py sortie/magasins.json inv/osm.json.gz communs sortie/controle v2/essais/mesures/magasins_controle.txt | tail -3
cp inv/atp.json inv/carburants.json sortie/
{ echo; echo "== type de bâtiment dessiné, couleurs, plan type, ce que porte OpenStreetMap"; python v2/essais/mesures/magasins_type.py sortie/magasins.json inv/batiments.json.gz; python v2/essais/mesures/enseignes_essai.py sortie/magasins.json sortie/facades_essai.png; python v2/essais/mesures/parking_type.py sortie/magasins.json sortie/parkings.json; python v2/essais/mesures/parkings_osm.py sortie/magasins.json inv; } | tee -a sortie/resume.txt
