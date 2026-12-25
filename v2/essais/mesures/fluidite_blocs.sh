#!/bin/bash
# Fluidité avant et après un changement du GÉNÉRATEUR : le même jeu, deux jeux de blocs, à tour de rôle dans la même machine (essai.yml, lui, compare deux versions du jeu avec les mêmes blocs).
# Se lance par blocs.yml, champ « commande » : bash v2/essais/mesures/fluidite_blocs.sh "calculs avant" "calculs après" x:y:cap[+options de perf.mjs] ...
set -e
A=$1; B=$2; shift 2; ici=$PWD; T=$ici/fluide; mkdir -p "$T/donnees"
for c in a b; do
  mkdir -p "$T/$c/blocs"; [ $c = a ] && R=$A || R=$B
  for id in $R; do rm -rf t && mkdir t && gh run download "$id" -R "$REPO" -p 'blocs-*' -D t && cp -r t/*/* "$T/$c/blocs/"; rm -rf t && mkdir t && gh run download "$id" -R "$REPO" -n donnees -D t && cp -r t/. "$T/donnees/"; done
  (cd v2/jeu && { [ -d node_modules ] || npm ci --no-audit --no-fund > /dev/null; } && DONNEES_COMMUNES="$T/donnees" node outils/assembler.mjs "$T/$c" blocs/ "$T/$c/blocs" | tail -1)
done
mkdir -p /tmp/pw && (cd /tmp/pw && npm init -y > /dev/null && npm i playwright@1.66 --no-audit --no-fund > /dev/null && npx playwright install --with-deps chromium > /dev/null 2>&1); export PLAYWRIGHT=/tmp/pw/node_modules/playwright
(cd "$T/a" && python3 -m http.server 8011 > /dev/null 2>&1 &); (cd "$T/b" && python3 -m http.server 8012 > /dev/null 2>&1 &); sleep 2
for tour in 1 2 3; do for p in "$@"; do
  echo "== avant $tour : $p"; node v2/essais/perf.mjs http://127.0.0.1:8011/ ${p//+/ } || true
  echo "== après $tour : $p"; node v2/essais/perf.mjs http://127.0.0.1:8012/ ${p//+/ } || true
done; done
