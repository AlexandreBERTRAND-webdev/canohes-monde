#!/bin/bash
# Calcule une série de blocs : bash v2/generateur/lot.sh <communs> <sortie> <journaux> ix_iy ix_iy ...
COM=$1; SORTIE=$2; JNX=$3; shift 3
TMPD=${RUNNER_TEMP:-v2/essais/tmp}
mkdir -p "$SORTIE" "$JNX"
for b in "$@"; do
  ix=${b%_*}; iy=${b#*_}; T=$(date +%s); D=$TMPD/d_$b
  if ( python v2/generateur/donnees.py "$COM" "$D" $ix $iy && python v2/generateur/bloc.py "$COM" "$D" "$SORTIE" $ix $iy ) > "$JNX/$b.txt" 2>&1; then
    echo "$b OK $(( $(date +%s) - T )) s  $(tail -n 1 "$JNX/$b.txt" | cut -c1-400)"; grep -h "ECHEC MODULE" "$JNX/$b.txt" || true
  else echo "$b ECHEC"; tail -25 "$JNX/$b.txt"; fi
  [ -z "$GARDE_DONNEES" ] && rm -rf "$D"
done
