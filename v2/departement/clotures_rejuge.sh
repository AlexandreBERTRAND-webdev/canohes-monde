#!/bin/bash
# Rejuge les clôtures de tout le département sans relire le laser : les relevés bruts (<bloc>.npz) sont repris dans les artefacts des calculs qui les ont faits. Une heure de calcul sur quatre machines.
#   gh workflow run blocs.yml --ref <branche> -f blocs=tout -f paquets=4 -f commande='bash v2/departement/clotures_rejuge.sh 51593782943 51582254605'
# puis, en local : gh run download <calcul> -p 'blocs-*' -D <dossier> && python v2/departement/clotures.py assemble <dossier>
set -eu
mkdir -p sortie brut
for run in "$@"; do
  for a in $(gh api "repos/$REPO/actions/runs/$run/artifacts?per_page=100" --paginate -q '.artifacts[] | select(.expired | not) | .name' | grep '^blocs-'); do
    rm -rf brut/* && gh run download "$run" -R "$REPO" -n "$a" -D brut
    for b in $PAQUET; do f=$(find brut -name "$b.npz" | head -1); [ -n "$f" ] && echo "$b"; done > ici.txt || true
    xargs -r -a ici.txt -P 4 -I{} python -I -c "import sys; sys.path[:0] = ['v2/departement']; import clotures_juge as J; J.tout('brut', 'sortie', ['{}'])"
  done
done
n=$(ls sortie/*.json | wc -l); m=$(echo $PAQUET | wc -w); echo "$n blocs jugés sur $m"
[ "$n" = "$m" ] && echo "Tout est bon" || { echo "RATÉ"; exit 1; }
