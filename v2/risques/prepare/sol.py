"""Occupation du sol sur la grille de 25 m : part imperméable ou bâtie, part d'eau, et type de couverture dominant hors forêt (OCS GE 2024 et vignes ou vergers de la BD TOPO).
Usage : python sol.py <communs> <r25>. Écrit bati_pct.npy (0..100) et couv.npy (0 inconnu, 1 bâti ou goudron, 2 minéral, 3 eau, 4 arbres, 5 arbustes, 6 herbe agricole, 7 herbe, 8 vigne, 9 verger)."""
import json
import sys
import urllib.parse
import urllib.request

import numpy as np
import rasterio
from rasterio.enums import Resampling
from rasterio.features import rasterize
from rasterio.io import MemoryFile
from rasterio.transform import from_origin
from rasterio.windows import Window
from relief import NX, NY, PAS, X0, X1, Y0, Y1

C, D = sys.argv[1:]


def groupe(c):
    cs, us = c.split("|")
    if cs.startswith("CS1.1.1"):
        return 1
    if cs.startswith("CS1.1.2") or cs == "CS1.2.1":
        return 2
    if cs == "CS1.2.2":
        return 3
    if cs.startswith("CS2.1.1") or cs == "CS2.1.3":
        return 6 if us == "US1.1" else 4
    if cs == "CS2.1.2":
        return 5
    return 6 if us == "US1.1" else 7


d = rasterio.open(f"{C}/ocsge_2m.tif")
cles = json.loads(d.tags()["cles"])
lut = np.zeros(256, "u1")
for i, c in enumerate(cles):
    if c:
        lut[i] = groupe(c)
part = np.zeros((8, NY, NX), "u1")
for y in range(Y0 + 8000, Y1 - 2000, 2000):
    for x in range(X0, X1, 16000):
        w = Window((x - d.bounds.left) / 2, (d.bounds.top - y - 2000) / 2, 8000, 1000)
        a = lut[d.read(1, window=w, boundless=True, fill_value=0)]
        j, i = (y - Y0) // PAS, (x - X0) // PAS
        # 12,5 pixels par case : moyenne pondérée par tableau cumulé
        bx, by = np.linspace(0, 8000, 641), np.linspace(0, 1000, 81)
        for g in range(1, 8):
            m = (a == g).astype("f4")
            s = np.add.reduceat(m, by[:-1].astype(int), axis=0)
            s = np.add.reduceat(s, bx[:-1].astype(int), axis=1)
            n = np.outer(np.diff(by.astype(int)), np.diff(bx.astype(int)))
            part[g, j : j + 80, i : i + 640] = np.round(100 * s / n)[::-1]
print("OCS GE lue", flush=True)
couv = np.where(part.max(0) > 0, part.argmax(0), 0).astype("u1")
g, s = [], 0
while True:
    p = dict(SERVICE="WFS", VERSION="2.0.0", REQUEST="GetFeature", TYPENAMES="BDTOPO_V3:zone_de_vegetation", OUTPUTFORMAT="application/json", SRSNAME="EPSG:2154", COUNT=5000, STARTINDEX=s, SORTBY="cleabs",
             CQL_FILTER=f"nature IN ('Vigne','Verger') AND BBOX(geometrie,{X0},{Y0},{X1},{Y1},'EPSG:2154')")
    f = json.loads(urllib.request.urlopen("https://data.geopf.fr/wfs/ows?" + urllib.parse.urlencode(p), timeout=240).read())["features"]
    g += [(q["geometry"], 8 if q["properties"]["nature"] == "Vigne" else 9) for q in f]
    s += 5000
    if len(f) < 5000:
        break
v = rasterize(g, (NY, NX), transform=from_origin(X0, Y1, PAS, PAS), dtype="uint8")[::-1]
couv = np.where((v > 0) & (part[1] + part[2] < 50) & (couv != 3), v, couv)
np.save(f"{D}/couv.npy", couv)
np.save(f"{D}/bati_pct.npy", np.minimum(100, part[1].astype(int)).astype("u1"))
print({k: round(float((couv == k).sum()) * 625e-6, 1) for k in range(10)})
