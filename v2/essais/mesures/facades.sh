#!/bin/bash
# Sur une machine GitHub : relevé des façades de plusieurs blocs, trois à la fois. bash v2/essais/mesures/facades.sh <communs> <sortie> "<options>" ix_iy ...
COM=$1; S=$2; O=$3; shift 3; T=${RUNNER_TEMP:-v2/essais/tmp}
un() { b=$1; ix=${b%_*}; iy=${b#*_}; [ -d "$T/d_$b" ] || python v2/generateur/donnees.py "$COM" "$T/d_$b" $ix $iy > "$T/$b.txt" 2>&1 || { tail -5 "$T/$b.txt"; return 1; }
  python v2/essais/mesures/facades.py "$COM" "$T/d_$b" "$S" $ix $iy $O > "$T/f_$b.txt" 2>&1 || { echo "$b ECHEC"; tail -30 "$T/f_$b.txt"; return 1; }; tail -4 "$T/f_$b.txt"; rm -rf "$T/d_$b"; }
for b in "$@"; do un $b & while [ "$(jobs -rp | wc -l)" -ge 3 ]; do sleep 2; done; done; wait
