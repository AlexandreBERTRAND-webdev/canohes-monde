"""Bâtiments de la BD TOPO (IGN, Licence Ouverte 2.0) avec les attributs des fichiers fonciers : logements, année, étages, matériaux.
Usage : python batiments.py <r25>. Écrit bati.npz : un point par bâtiment, sans adresse ni propriétaire."""
import json
import sys
import time
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor

import numpy as np
from shapely.geometry import shape

D = sys.argv[1]
USAGES = {"Résidentiel": 1, "Commercial et services": 2, "Industriel": 3, "Agricole": 4, "Religieux": 5, "Sportif": 6, "Annexe": 7}
CH = "cleabs,nature,usage_1,usage_2,construction_legere,date_d_apparition,nombre_de_logements,nombre_d_etages,materiaux_des_murs,hauteur,altitude_minimale_sol,geometrie"


def page(b, s, n=5000):
    p = dict(SERVICE="WFS", VERSION="2.0.0", REQUEST="GetFeature", TYPENAMES="BDTOPO_V3:batiment", OUTPUTFORMAT="application/json", SRSNAME="EPSG:2154", COUNT=n, STARTINDEX=s,
             PROPERTYNAME=CH, SORTBY="cleabs", BBOX=",".join(map(str, b)) + ",EPSG:2154")
    for k in range(8):
        try:
            return json.loads(urllib.request.urlopen("https://data.geopf.fr/wfs/ows?" + urllib.parse.urlencode(p), timeout=180).read())["features"]
        except Exception as e:
            print(b, s, e, file=sys.stderr)
            time.sleep(min(60, 4 * 2**k))
    raise RuntimeError(b)


def bande(b):
    L, s = [], 0
    while True:
        f = page(b, s)
        for q in f:
            p = q["properties"]
            g = shape(q["geometry"])
            c = g.centroid
            if not (b[0] <= c.x < b[2] and b[1] <= c.y < b[3]):
                continue
            an = p["date_d_apparition"]
            mur = p["materiaux_des_murs"] or ""
            L.append((c.x, c.y, g.area, p["hauteur"] or 0, p["nombre_d_etages"] or 0, p["nombre_de_logements"] or 0, int(an[:4]) if an else 0, int(mur[0]) if mur[:1].isdigit() else 0,
                      USAGES.get(p["usage_1"], 0), 1 if p["construction_legere"] else 0, p["altitude_minimale_sol"] if p["altitude_minimale_sol"] is not None else np.nan, p["nature"] == "Eglise"))
        if len(f) < 5000:
            return L
        s += 5000


lots = [(x, y, x + 8000, y + 4000) for x in range(592000, 720000, 8000) for y in range(6136000, 6204000, 4000)]
T, t = [], time.time()
with ThreadPoolExecutor(5) as ex:
    for k, L in enumerate(ex.map(bande, lots)):
        T += L
        if k % 25 == 0:
            print(k, "/", len(lots), len(T), f"{time.time() - t:.0f} s", flush=True)
A = np.array(T, "f8")
np.savez_compressed(f"{D}/bati.npz", **dict(zip(("x", "y", "aire", "h", "et", "log", "an", "mur", "usage", "leger", "zsol", "eglise"), A.T.astype("f8"))))
print(len(A), "bâtiments,", int(A[:, 5].sum()), "logements ; année connue", round(float((A[:, 6] > 0).mean()), 2), "; murs connus", round(float((A[:, 7] > 0).mean()), 2))
