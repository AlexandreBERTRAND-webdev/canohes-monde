"""Cartes officielles d'inondation (Géorisques, directive européenne) mises sur la grille de 25 m. Usage : python officiel.py <r25>
Écrit tri_<alea>_<scenario>.npy : classe de hauteur d'eau (0 rien, 1 : 0 à 0,5 m ; 2 : 0,5 à 1 m ; 3 : 1 à 2 m ; 4 : plus de 2 m), d'après les champs du fichier."""
import json
import sys
import time
import urllib.parse
import urllib.request

import numpy as np

B = "https://www.georisques.gouv.fr/services"
D = sys.argv[1]
T = ["ISO_HT_01_01FOR", "ISO_HT_01_02MOY", "ISO_HT_01_04FAI", "ISO_HT_03_01FOR", "ISO_HT_03_02MOY", "ISO_HT_03_03MCC", "ISO_HT_03_04FAI"]


def page(t, s, n=500):
    p = dict(SERVICE="WFS", VERSION="2.0.0", REQUEST="GetFeature", TYPENAMES=f"ms:{t}_FXX", BBOX="42.3,2.4,42.95,3.25,urn:ogc:def:crs:EPSG::4326", COUNT=n, STARTINDEX=s,
             OUTPUTFORMAT="application/json; subtype=geojson; charset=utf-8")
    for k in range(5):
        try:
            return json.loads(urllib.request.urlopen(B + "?" + urllib.parse.urlencode(p), timeout=180).read())["features"]
        except Exception as e:
            print(t, s, e, file=sys.stderr)
            time.sleep(5 * 2**k)
    raise RuntimeError(t)


def classe(p):
    """Le champ ht_min / ht_max (m) dit la tranche de hauteur."""
    m = float(p["ht_min"] or 0)
    return 4 if m >= 2 else 3 if m >= 1 else 2 if m >= 0.5 else 1


if __name__ == "__main__":
    from pyproj import Transformer
    from rasterio.features import rasterize
    from rasterio.transform import from_origin
    from relief import NX, NY, PAS, X0, Y1
    from shapely.geometry import mapping, shape
    from shapely.ops import transform
    P = Transformer.from_crs(4326, 2154, always_xy=True).transform
    bilan = {}
    for t in T:
        g, vus, s = [], {}, 0
        while True:
            f = page(t, s)
            for q in f:
                pr = q["properties"]
                c = (pr.get("cours_deau"), pr.get("id_tri"), pr.get("ht_min"), pr.get("ht_max"), pr.get("datentree"))
                vus[c] = vus.get(c, 0) + 1
                g.append((mapping(transform(P, shape(q["geometry"]))), classe(pr)))
            if len(f) < 500:
                break
            s += 500
        g.sort(key=lambda a: a[1])
        m = rasterize(g, (NY, NX), transform=from_origin(X0, Y1, PAS, PAS), dtype="uint8")[::-1] if g else np.zeros((NY, NX), "u1")
        np.save(f"{D}/tri_{t[7:]}.npy", np.ascontiguousarray(m))
        bilan[t] = {"objets": len(g), "km2": [round(float((m == k).sum()) * 625e-6, 2) for k in range(1, 5)], "sources": [[*map(str, k), v] for k, v in sorted(vus.items(), key=str)]}
        print(t, len(g), bilan[t]["km2"], flush=True)
    json.dump(bilan, open(f"{D}/tri.json", "w"), ensure_ascii=False, indent=1)
