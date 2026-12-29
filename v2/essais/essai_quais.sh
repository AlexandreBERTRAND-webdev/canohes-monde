#!/bin/bash
# Conduite sur les quais, avant et après : commande de blocs.yml. Usage : bash v2/essais/essai_quais.sh "<calculs avant>" "<calculs après>" bloc [bloc...]
set -e
(cd v2/jeu && npm ci --no-audit --no-fund >/dev/null)
prend() { mkdir -p "$1"; for r in $2; do rm -rf t && mkdir t && gh run download "$r" -R "$REPO" -p 'blocs-*' -D t && for b in $BLOCS; do for d in t/*/"$b"; do [ -d "$d" ] && rm -rf "$1/$b" && cp -r "$d" "$1/"; done; done; done; ls "$1"; }
AV=$1; AP=$2; shift 2; BLOCS=$*
prend ap "$AP"; prend av "$AV"
echo "== après"; node v2/essais/test_quais.mjs ap --ecris=points.json --detail || true
echo "== avant, aux mêmes endroits"; node v2/essais/test_quais.mjs av --points=points.json --detail || true
