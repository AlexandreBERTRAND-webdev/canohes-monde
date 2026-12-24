#!/bin/bash
# Blocs calculés sans rien savoir d'un quart des bâtiments photographiés : l'écart mesuré ensuite sur eux (couleurs_compare.py, « hors ») dit ce que valent les couleurs des maisons jamais vues.
# Usage dans blocs.yml, champ commande : bash v2/essais/mesures/hors_lot.sh
set -e
export HORS=1
python v2/departement/couleurs_murs.py palettes communs
python v2/departement/couleurs_murs.py communs
bash v2/generateur/lot.sh communs sortie journaux $PAQUET
