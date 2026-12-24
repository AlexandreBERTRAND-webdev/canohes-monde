#!/bin/bash
# Sur une machine GitHub : relevé des façades de plusieurs blocs, trois à la fois. bash v2/essais/mesures/facades.sh <communs> <sortie> ix_iy ...
# SANS_DPE=1 devant : diagnostics cachés au générateur, relevés dans <sortie> aussi (à appeler avec un autre dossier).
COM=$1; S=$2; shift 2; T=${RUNNER_TEMP:-v2/essais/tmp}
un() { b=$1; ix=${b%_*}; iy=${b#*_}; [ -f "$T/d_$b/bloc.json" ] || python v2/generateur/donnees.py "$COM" "$T/d_$b" $ix $iy > "$T/$b.txt" 2>&1 || { tail -5 "$T/$b.txt"; return 1; }
  python v2/essais/mesures/facades.py "$COM" "$T/d_$b" "$S" $ix $iy > "$T/f_$b.txt" 2>&1 || { echo "$b ECHEC"; tail -30 "$T/f_$b.txt"; return 1; }; tail -3 "$T/f_$b.txt"; }
for b in "$@"; do un $b & while [ "$(jobs -rp | wc -l)" -ge 3 ]; do sleep 2; done; done; wait
