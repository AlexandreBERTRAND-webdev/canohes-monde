#!/bin/bash
# Mesure des sols sur tout le département, pour le workflow « Blocs » : commande = bash v2/essais/mesures/sols_departement.sh communs sortie
set -e
COM=$1; SOR=$2; ICI=v2/essais/mesures; mkdir -p t "$SOR"
pip install -q pyogrio
(cd v2/jeu && npm i --no-save --no-audit --no-fund fflate@0.8.4 >/dev/null)
curl -sfS --retry 4 "https://data.geopf.fr/wfs/ows?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&TYPENAMES=PARKING.SUP.500:parkings_sup500m2&OUTPUTFORMAT=application/json&SRSNAME=EPSG:2154&COUNT=5000&BBOX=570000,6130000,720000,6210000,EPSG:2154" -o t/p500.json
curl -sfS --retry 4 https://download.geofabrik.de/europe/france/languedoc-roussillon-latest.osm.pbf -o t/region.osm.pbf
curl -sfS --retry 4 "https://data.geopf.fr/telechargement/download/OCSGE/OCS-GE_2-0__GPKG_LAMB93_D066_2024-01-01/OCS-GE_2-0__GPKG_LAMB93_D066_2024-01-01.7z" -o t/ocsge.7z
7z x -y -ot/ocsge t/ocsge.7z >/dev/null; find t/ocsge -type f | xargs ls -la
python $ICI/sols_osm.py t/region.osm.pbf "$SOR/osm_sols.geojson"
node $ICI/sol_en_ligne.mjs t/sol
python $ICI/sols_departement.py "$COM" t/sol "$SOR/osm_sols.geojson" "$(find t/ocsge -name '*.gpkg' | head -1)" t/p500.json "$SOR"
