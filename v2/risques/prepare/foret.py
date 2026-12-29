"""Végétation : BD Forêt v2 (IGN) complétée par l'OCS GE du jeu (2 m), sur la grille de 25 m. Usage : python foret.py <r25> <communs>
Écrit tfv.npy : indice du poste BD Forêt (liste dans tfv.json, 0 : hors forêt)."""
import json
import sys
import time
import urllib.parse
import urllib.request
from collections import Counter

import numpy as np
from rasterio.features import rasterize
from rasterio.transform import from_origin
from relief import NX, NY, PAS, X0, X1, Y0, Y1

D = sys.argv[1]
g, noms, n, s = [], {}, Counter(), 0
while True:
    p = dict(SERVICE="WFS", VERSION="2.0.0", REQUEST="GetFeature", TYPENAMES="LANDCOVER.FORESTINVENTORY.V2:formation_vegetale", OUTPUTFORMAT="application/json", SRSNAME="EPSG:2154",
             COUNT=2000, STARTINDEX=s, SORTBY="id", BBOX=f"{X0},{Y0},{X1},{Y1},EPSG:2154")
    for k in range(8):
        try:
            f = json.loads(urllib.request.urlopen("https://data.geopf.fr/wfs/ows?" + urllib.parse.urlencode(p), timeout=240).read())["features"]
            break
        except Exception as e:
            print(s, e, file=sys.stderr)
            time.sleep(4 * 2**k)
    for q in f:
        c = q["properties"]["code_tfv"]
        noms.setdefault(c, q["properties"]["tfv"])
        n[c] += 1
        g.append((q["geometry"], c))
    s += 2000
    if len(f) < 2000:
        break
codes = [None, *sorted(noms)]
m = rasterize([(a, codes.index(c)) for a, c in g], (NY, NX), transform=from_origin(X0, Y1, PAS, PAS), dtype="uint8")[::-1]
np.save(f"{D}/tfv.npy", np.ascontiguousarray(m))
km = {c: round(float((m == i).sum()) * 625e-6, 1) for i, c in enumerate(codes) if i}
json.dump([[c, noms.get(c), km.get(c)] for c in codes], open(f"{D}/tfv.json", "w"), ensure_ascii=False, indent=1)
for c in codes[1:]:
    print(c, noms[c], n[c], km[c], "km²")
