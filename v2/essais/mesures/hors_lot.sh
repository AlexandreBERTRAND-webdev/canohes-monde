#!/bin/bash
# Blocs calculés sans une partie du relevé, pour noter le jeu sur ce qu'il n'a pas vu. Usage dans blocs.yml, champ commande : bash v2/essais/mesures/hors_lot.sh [1|juge]
# 1 (par défaut) : sans rien savoir d'un quart des bâtiments photographiés ; l'écart mesuré ensuite sur eux (couleurs_compare.py, « hors ») dit ce que valent les couleurs des maisons jamais vues.
# juge : sans les photos du face à face ni celles du même passage ; le jeu ainsi calculé est ensuite photographié et noté (note_lot.sh).
set -e
export HORS=${1:-1}
python v2/departement/couleurs_murs.py palettes communs
python v2/departement/couleurs_murs.py communs
bash v2/generateur/lot.sh communs sortie journaux $PAQUET
