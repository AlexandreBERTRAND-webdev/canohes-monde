#!/bin/bash
# Calcule une série de blocs : bash v2/generateur/lot.sh <communs> <sortie> <journaux> ix_iy ix_iy ...
# Pour chaque bloc : <journaux>/<bloc>.txt (journal) et <bloc>.json (fiche de contrôle, voir verifie.py). Un téléchargement raté est retenté deux fois.
COM=$1; SORTIE=$2; JNX=$3; shift 3
TMPD=${RUNNER_TEMP:-v2/essais/tmp}
mkdir -p "$SORTIE" "$JNX"
donnees() { for k in 1 2 3; do python v2/generateur/donnees.py "$@" && return 0; echo "données : essai $k raté"; sleep $((k * 20)); done; return 1; }
for b in "$@"; do
  ix=${b%_*}; iy=${b#*_}; T=$(date +%s); D=$TMPD/d_$b
  if ( donnees "$COM" "$D" $ix $iy && python v2/generateur/bloc.py "$COM" "$D" "$SORTIE" $ix $iy ) > "$JNX/$b.txt" 2>&1; then
    echo "$b OK $(( $(date +%s) - T )) s  $(tail -n 1 "$JNX/$b.txt" | cut -c1-400)"; grep -h "ECHEC MODULE" "$JNX/$b.txt" || true
    python v2/generateur/verifie.py "$SORTIE/$b" "$JNX/$b.json" $(( $(date +%s) - T )) | tee -a "$JNX/$b.txt" | grep -v ": bon" || true
  else echo "$b ECHEC"; tail -25 "$JNX/$b.txt"; fi
  [ -z "$GARDE_DONNEES" ] && rm -rf "$D"
done
true
