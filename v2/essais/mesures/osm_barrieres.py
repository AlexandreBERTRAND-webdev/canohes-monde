"""Clôtures d'OpenStreetMap dans le 66 : longueurs par genre, département et Canohès. Usage : python osm_barrieres.py <sortie> (GitHub Actions, osmium)"""
import collections, json, os, sys, urllib.request
import osmium
from pyproj import Transformer
OUT = sys.argv[1]; PBF = "lr.osm.pbf"
urllib.request.urlretrieve("https://download.geofabrik.de/europe/france/languedoc-roussillon-latest.osm.pbf", PBF)
T = Transformer.from_crs(4326, 2154, always_xy=True)
C = json.load(open("dept/zones.json"))["blocs"]; blocs = set(C)
L, N, K, Q, G = collections.Counter(), collections.Counter(), collections.Counter(), collections.Counter(), []
class H(osmium.SimpleHandler):
    def way(s, w):
        b = w.tags.get("barrier")
        if not b:
            return
        try:
            P = [T.transform(n.lon, n.lat) for n in w.nodes]
        except osmium.InvalidLocationError:
            return
        x, y = P[len(P) // 2]
        if f"{int(x // 2000)}_{int(y // 2000)}" not in blocs:
            return
        l = sum(((a[0] - c[0]) ** 2 + (a[1] - c[1]) ** 2) ** 0.5 for a, c in zip(P, P[1:]))
        L[b] += l; N[b] += 1
        if 686000 <= x < 688000 and 6172000 <= y < 6176000:
            K[b] += l
        G.append(dict(t=dict(w.tags), p=[[round(a, 1), round(c, 1)] for a, c in P]))
    def node(s, n):
        b = n.tags.get("barrier")
        if b and 1.7 < n.location.lon < 3.2 and 42.3 < n.location.lat < 42.95:
            x, y = T.transform(n.location.lon, n.location.lat)
            if f"{int(x // 2000)}_{int(y // 2000)}" in blocs:
                Q[b] += 1
H().apply_file(PBF, locations=True)
print("lignes, en km :", {k: (N[k], round(v / 1000, 1)) for k, v in L.most_common(12)})
print("Canohès, en m :", {k: round(v) for k, v in K.most_common()})
print("points :", Q.most_common(12))
json.dump(G, open(os.path.join(OUT, "osm_barrieres.json"), "w"))
