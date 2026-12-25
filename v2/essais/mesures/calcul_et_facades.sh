#!/bin/bash
# Sur une machine GitHub : calcul des blocs (repris ensuite par essai.yml), relevé des façades et couches BD TOPO qui servent à les juger (defauts_facades.py).
# gh workflow run blocs.yml ... -f commande='bash v2/essais/mesures/calcul_et_facades.sh'
export GARDE_DONNEES=1; T=$RUNNER_TEMP
bash v2/generateur/lot.sh communs sortie journaux $PAQUET
for b in $PAQUET; do mkdir -p journaux/geo_$b; for f in batiment cadastre troncon_de_route; do cp $T/d_$b/$f.geojson journaux/geo_$b/; done; done
bash v2/essais/mesures/facades.sh communs journaux/apres $PAQUET
SANS_DPE=1 bash v2/essais/mesures/facades.sh communs journaux/sans_dpe $PAQUET
case " $PAQUET " in *" 343_3086 "*) cp communs/batiments_reels.npz journaux/;; esac
ls -R journaux | head -80
