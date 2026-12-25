#!/bin/bash
# Écart de teinte jeu contre murs vrais, sur une machine GitHub (blocs.yml, champ commande). Usage : compare_lot.sh <adresse du jeu, ou numéros de calculs de blocs> [autres options de couleurs_compare.py]
set -e
(cd v2/jeu && npm ci --no-audit --no-fund > /dev/null)
S="$1"; shift
if [[ "$S" != http* ]]; then mkdir -p calcules; for r in $S; do gh run download "$r" -R "$REPO" -p 'blocs-*' -D "d$r"; for d in d$r/*/; do cp -r "$d". calcules/; done; done; S=calcules; fi
python v2/departement/couleurs_murs.py communs
python v2/departement/couleurs_murs.py verifie sortie/verifie.json communs
python v2/essais/mesures/couleurs_compare.py "$S" sortie/compare.json communs "$@"
cp communs/batiments_reels.npz communs/couleurs_murs.npz sortie/
