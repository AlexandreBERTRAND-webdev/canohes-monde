#!/bin/bash
# Données préparées de Risques 66 : centres de secours, lieux d'accueil, routes, habitants par noeud, zones à 10, 15 et 20 minutes. Rien n'est publié.
# Sur GitHub Actions (gratuit), depuis la racine du dépôt :
#   gh workflow run blocs.yml --ref <branche> -f blocs=343_3086 -f paquets=1 -f communs_run=<calcul récent> -f commande="bash v2/risques/prepare/lot3.sh communs sortie"
# puis copier donnees/ de l'artefact « blocs-343_3086 » dans v2/risques/donnees. Les sources recopiées (prepare/sources) ne sont pas retéléchargées : voir sources.py.
set -euo pipefail
C=$(realpath "$1"); mkdir -p "$2/donnees"; S=$(realpath "$2"); P=$(cd "$(dirname "$0")" && pwd); T=$(mktemp -d); D=$T/donnees
SITE=${SITE:-https://alexandrebertrand-webdev.github.io/canohes-monde-essai}
echo "== réseau du jeu"; curl -sfS --retry 5 "$SITE/donnees/reseau.bin" -o "$T/reseau.bin"
python "$P/../../departement/reseau.py" "$C" "$T/neuf" > "$T/reseau.txt" 2>&1 || { tail -5 "$T/reseau.txt"; exit 1; }
sha256sum "$T/reseau.bin" "$T/neuf/reseau.bin"
cmp -s "$T/reseau.bin" "$T/neuf/reseau.bin" && echo "le réseau recalculé est celui du site" || { echo "RATÉ : le réseau recalculé n'est pas celui du site, les numéros de tronçon ne vaudraient que pour l'un des deux"; exit 1; }
cp -r "$P/../donnees" "$D"
echo "== secours, accueil"; python "$P/secours.py" "$P/sources" "$D"; python "$P/accueil.py" "$P/sources" "$D"
echo "== routes"; for f in spain/cataluna/cataluna andorra/andorra; do curl -sfSL --retry 5 -o "$T/$(basename $f).osm.pbf" "https://download.geofabrik.de/europe/$f-latest.osm.pbf"; done
python "$P/routes.py" "$C" "$T/reseau.bin" "$D" "$T/cataluna.osm.pbf" "$T/andorra.osm.pbf"
echo "== habitants, isochrones"; node "$P/isochrones.mjs" "$T/reseau.bin" "$D"
cp "$D"/{secours,accueil}.json "$D"/{routes,population,isochrones}.bin "$S/donnees/"; ls -la "$S/donnees"
echo "== essais"; DONNEES="$D" node "$P/../essais/test_preparees.mjs" "$T/reseau.bin"
echo "== contrôle avec l'IGN"; DONNEES="$D" node "$P/../essais/controle_routes.mjs" "$T/reseau.bin" 100
