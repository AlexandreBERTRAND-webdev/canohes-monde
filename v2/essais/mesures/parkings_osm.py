"""Ce qu'OpenStreetMap sait déjà des parkings des grandes enseignes : allées, places, ombrières solaires, abris à chariots, arbres, lampadaires, totems, stations.
Usage : python v2/essais/mesures/parkings_osm.py <magasins.json> <inventaire (osm.json.gz, batiments.json.gz)>"""
import gzip, json, os, sys
import numpy as np, shapely
from shapely.geometry import LineString, Point, Polygon, shape
from shapely.strtree import STRtree
M = [m for m in json.load(open(sys.argv[1])) if m["nature"] == "magasin" and m["enseigne"] and (m.get("batiment") or {}).get("aire", 0) > 350]
gz = lambda n: json.load(gzip.open(os.path.join(sys.argv[2], n), "rt"))
ids = {m["batiment"]["id"] for m in M}; B = gz("batiments.json.gz"); GB = [shapely.make_valid(shapely.force_2d(shape(b["g"]))) for b in B]; de = {b["id"]: g for b, g in zip(B, GB) if b["id"] in ids}; TB = STRtree(GB); del B


def geo(o):
    if "s" in o:
        return shapely.make_valid(shapely.unary_union([shapely.make_valid(Polygon(a[0] if isinstance(a[0][0], list) else a)) for a in o["s"]]))
    if "l" in o:
        l = o["l"]; return shapely.make_valid(Polygon(l)) if len(l) > 3 and l[0] == l[-1] and o["g"] != "allee" else LineString(l)
    return Point(o["p"])


C = {k: [] for k in ("parking", "place", "allee", "ombriere", "chariots", "arbre", "lampe", "totem")}
for o in gz("osm.json.gz"):
    t = o["t"]; g = None
    if t.get("generator:source") == "solar" or t.get("building") in ("roof", "carport"):
        g = geo(o)
        if g.area > 60:
            k = TB.query(g); pris = shapely.unary_union([GB[i] for i in k]).intersection(g).area / g.area if len(k) else 0
            if pris < 0.3 or t.get("building") == "carport":
                C["ombriere"].append(g)
    elif t.get("amenity") == "parking_space" or t.get("amenity") == "parking" and "s" in o:
        C["place" if t["amenity"] == "parking_space" else "parking"].append(geo(o))
    elif t.get("amenity") in ("trolley_bay", "shopping_cart") or "trolley" in str(t):
        C["chariots"].append(geo(o))
    elif o["g"] in ("allee", "arbre", "lampe", "totem"):
        C[o["g"]].append(geo(o))
A = {k: STRtree(v) for k, v in C.items()}; print({k: len(v) for k, v in C.items()})
vu, n = {k: 0 for k in C}, 0; S = 0; faits = set()
for m in M:
    g = de[m["batiment"]["id"]]; ks = [k for k in A["parking"].query(g, "dwithin", 60) if C["parking"][k].area > 25]
    vu["parking"] += bool(ks)
    if not ks:
        continue
    n += 1; z = shapely.unary_union([C["parking"][k] for k in ks]).buffer(3)
    for q in C:
        if q != "parking":
            r = [k for k in A[q].query(z, "intersects")] if q != "totem" else list(A[q].query(z, "dwithin", 25)); vu[q] += bool(r)
            if q == "ombriere":
                S += sum(C[q][k].intersection(z).area for k in r if k not in faits); faits |= set(map(int, r))
print(len(M), "magasins ; dont le parking d'OpenStreetMap porte aussi :", vu, "; ombrières différentes :", len(faits), round(S), "m2")
