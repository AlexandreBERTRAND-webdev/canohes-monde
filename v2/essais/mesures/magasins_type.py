"""Quel bâtiment le jeu dessine-t-il pour chaque grande enseigne ? Rejoue genre() de batiments_styles.py sur la BD TOPO : commerce, hangar, immeuble, maison...
Approché : hauteur BD TOPO au lieu du LiDAR, voisins de plus de 60 m2 au lieu de 40. Usage : python v2/essais/mesures/magasins_type.py <magasins.json> <batiments.json.gz>"""
import gzip, json, os, sys
from collections import Counter
from types import SimpleNamespace as N
import numpy as np, shapely
from shapely.geometry import shape
from shapely.strtree import STRtree
V2 = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); sys.path.insert(0, os.path.join(V2, "generateur"))
import batiments_styles as ST

M = [m for m in json.load(open(sys.argv[1])) if m["nature"] == "magasin" and m["enseigne"] and (m.get("batiment") or {}).get("aire", 0) > 350]
B = json.load(gzip.open(sys.argv[2])); C = np.array([b["g"]["coordinates"][0][0][0][:3] if len(b["g"]["coordinates"][0][0][0]) > 2 else b["g"]["coordinates"][0][0][0][:2] + [0] for b in B])
ids = {m["batiment"]["id"]: m for m in M}; P = np.array([[m["x"], m["y"]] for m in M]); garde = np.zeros(len(B), bool)
for p in P:
    garde |= np.abs(C[:, :2] - p).max(1) < 320
MAISON = ("villa", "ville_ancien", "pavillon", "contemporain", "immeuble", "hlm", "mas", "chalet", "montagne_enduit", "montagne_ancien")
L = []
for k in np.nonzero(garde)[0]:
    g = shapely.force_2d(shape(B[k]["g"])); L.append(N(g=g if g.is_valid else g.buffer(0), p=B[k], alt=float(C[k][2]), h=float(B[k].get("hauteur") or 0), ecole=False, insee="", plat=True, x=g.centroid.x, y=g.centroid.y))
del B
T, G = STRtree([shapely.Point(b.x, b.y) for b in L]), STRtree([b.g for b in L]); S = Counter(); R = []
def pose(b):
    b.p["nombre_de_logements"] = b.p.get("nombre_de_logements") or 0
    v = [L[i] for i in T.query(shapely.Point(b.x, b.y), "dwithin", 45)]; b.densite = len(v)
    c = [L[i].g for i in G.query(b.g.buffer(0.3)) if L[i] is not b]
    b.mitoyen = shapely.union_all([x.buffer(0.3) for x in c]).intersection(b.g.boundary).length / b.g.boundary.length if c else 0
    ans = {i: ST.annee(x.p) for i, x in enumerate(v) if ST.annee(x.p)}; b.epoque = ST.epoque(b, ans, list(ans)); return ST.genre(b, b.alt)


colle, vus = [], set()                                               # bâtiments non habités collés à un magasin (sas, réserve, boutique de station) mais dessinés en maison
for b in L:
    if not ids.get(b.p["id"]):
        continue
    t = pose(b)
    if b.p.get("nature") == "Industriel, agricole ou commercial":
        for i in G.query(b.g, "dwithin", 1.0):
            v = L[i]
            if v is b or v.p["id"] in ids or v.p["id"] in vus or int(v.p.get("nombre_de_logements") or 0) or v.p.get("usage_1") == "Résidentiel":
                continue
            vus.add(v.p["id"]); tv = pose(v); colle.append((tv in MAISON, tv, ids[b.p["id"]]["nom"], ids[b.p["id"]]["bloc"], round(v.g.area), v.h, v.p.get("usage_1")))
    for q in [q for q in M if q["batiment"]["id"] == b.p["id"]]:
        S[t] += 1; R.append((t, q["nom"], q["bloc"], round(b.g.area), b.h, round(b.mitoyen, 2), b.densite, b.p.get("usage_1"), b.p.get("nature")))
print(sum(S.values()), "magasins :", S.most_common())
boite = [r for r in R if r[8] == "Industriel, agricole ou commercial"]; print("dont bâtiment dit industriel ou commercial par la BD TOPO :", len(boite), Counter(r[0] for r in boite).most_common())
for r in sorted(boite, key=lambda r: -r[3]):
    if r[0] not in ("commerce", "hangar"):
        print("  ", *r)
n = [c for c in colle if c[0]]; print("bâtiments sans logement collés à un magasin :", len(colle), "; dessinés en maison ou en immeuble :", len(n), Counter(c[1] for c in n).most_common(), "; magasins touchés :", len({c[2:4] for c in n}))
print("  ", [c[1:] for c in n][:14])
