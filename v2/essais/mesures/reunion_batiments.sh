#!/bin/bash
# Sur une machine GitHub : relevé des façades et des toits avec le code d'ici, puis avec celui d'un autre commit, sur les mêmes données. Dit ce qu'une réunion de branches a changé aux bâtiments.
# gh workflow run blocs.yml ... -f commande='AVANT=348d739 bash v2/essais/mesures/reunion_batiments.sh'     (BLOCS=1 : calcule aussi les blocs, repris ensuite par essai.yml et couleurs_compare.py)
# Rend journaux/{apres,avant}/murs_<bloc>.csv et toits_<bloc>.json.gz, à lire avec bilan_facades.py, defauts_facades.py, toits_bilan.py et reunion_batiments.py.
T=${RUNNER_TEMP:-v2/essais/tmp}; C=$PWD/communs; S=$PWD/journaux; mkdir -p "$S"; export GARDE_DONNEES=1
if [ -n "$BLOCS" ]; then bash v2/generateur/lot.sh communs sortie journaux $PAQUET; fi
for b in $PAQUET; do ix=${b%_*}; iy=${b#*_}; D=$T/d_$b
  for k in 1 2 3; do [ -f "$D/bloc.json" ] || timeout -k 20 600 python v2/generateur/donnees.py communs "$D" $ix $iy > "$T/$b.txt" 2>&1 && break; sleep $((k * 20)); done
  mkdir -p "$S/geo_$b"; for f in batiment cadastre troncon_de_route; do cp "$D/$f.geojson" "$S/geo_$b/"; done; done
mesure() { (cd "$1" && bash v2/essais/mesures/facades.sh "$C" "$S/$2" $PAQUET; TOITS_DONNEES=$T python v2/essais/mesures/toits_releve.py "$C" "$S/$2" $PAQUET); }
mesure . apres
if [ -n "$AVANT" ]; then git worktree add -f --detach "$T/avant" "$AVANT" > /dev/null 2>&1; cp v2/essais/mesures/facades.py "$T/avant/v2/essais/mesures/"; mesure "$T/avant" avant; fi       # le même relevé des deux côtés
case " $PAQUET " in *" 343_3086 "*) mkdir -p "$S/communs"; cp communs/batiments_reels.npz communs/couleurs_murs.npz communs/magasins.json communs/zone_d_activite_ou_d_interet.geojson "$S/communs/";; esac
ls -R "$S" | head -80
