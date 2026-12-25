#!/bin/bash
# Sur une machine GitHub : calcul des blocs (repris ensuite par essai.yml), plus l'état des blocs nommés dans ETATS juste avant les clôtures (clotures_etat.py), rangé avec les journaux.
# gh workflow run blocs.yml ... -f commande='ETATS="343_3086 311_3082" bash v2/essais/mesures/clotures_etat.sh'
export ETATS ETAT_DOSSIER=$PWD/journaux/etats
sed -i 's#v2/generateur/bloc.py#v2/essais/mesures/clotures_etat.py#' v2/generateur/lot.sh
bash v2/generateur/lot.sh communs sortie journaux $PAQUET
python v2/essais/mesures/poids_blocs.py journaux > journaux/poids.txt 2>&1 || true
ls -la journaux/etats 2>/dev/null; true
