"""Cours d'eau de la BD TOPO gravés dans le relief avant le calcul des écoulements. Usage : python rivieres.py <communs> <dossier r25>"""
import json
import sys

import numpy as np
from rasterio.features import rasterize
from rasterio.transform import from_origin
from relief import NX, NY, PAS, X0, Y1

C, D = sys.argv[1:]
f = json.load(open(f"{C}/troncon_hydrographique.geojson"))["features"]
L = []
for q in f:
    p = q["properties"]
    if p["origine"] == "Artificielle" or p["nature"] in ("Canal", "Conduit buse", "Conduit forcé") or p["position_par_rapport_au_sol"] not in ("0", None):
        continue
    L.append((q["geometry"], 2 if p["reseau_principal_coulant"] else 1))
L.sort(key=lambda a: a[1])
m = rasterize(L, (NY, NX), transform=from_origin(X0, Y1, PAS, PAS), dtype="uint8", all_touched=True)[::-1]
np.save(f"{D}/riv.npy", np.ascontiguousarray(m))
print(len(L), "tronçons,", int((m > 0).sum()), "cases")
