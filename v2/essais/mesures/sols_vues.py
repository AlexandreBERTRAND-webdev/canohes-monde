"""Vues à photographier dans le jeu (essai.yml) : le plus grand parking goudronné de chaque bloc demandé, pris de son bout vers son milieu.
Usage : sols_vues.py <parkings.geojson> [--oeil 4_-9] ix_iy[:rang] ...   rang : 0 le plus grand, 1 le suivant... ; écrit la liste nom:x:y:cap:oeilH_T"""
import json, math, sys
import shapely
from shapely.geometry import shape
MOU = ("gravel", "fine_gravel", "compacted", "unpaved", "dirt", "ground", "grass", "earth", "pebblestone", "sand", "grass_paver")
a = sys.argv[1:]; f = a.pop(0); oeil = "4_-9"
if a[0] == "--oeil":
    oeil = a[1]; a = a[2:]
P = [(shape(o["geometry"]), o["properties"]) for o in json.load(open(f))["features"]]; V = []
for b in a:
    b, r = (b.split(":") + ["0"])[:2]; ix, iy = map(int, b.split("_")); c = shapely.box(ix * 2000 + 40, iy * 2000 + 40, ix * 2000 + 1960, iy * 2000 + 1960)
    L = sorted((q for q in P if q[1].get("surface") not in MOU and c.contains(q[0])), key=lambda q: -q[0].area)
    if len(L) <= int(r):
        continue
    g = max(getattr(L[int(r)][0], "geoms", [L[int(r)][0]]), key=lambda q: q.area); C = shapely.get_coordinates(shapely.minimum_rotated_rectangle(g))[:4]; m = g.representative_point()
    u = max((C[1] - C[0], C[2] - C[1]), key=lambda w: math.hypot(*w)); l = math.hypot(*u); u = u / l; dedans = g.buffer(-2.5); p = m
    for k in range(int(l / 2), 0, -2):                             # le point le plus au bout d'où l'on voit le milieu sans sortir du parking
        q = shapely.Point(m.x - u[0] * k, m.y - u[1] * k)
        if dedans.contains(q):
            p = q; break
    V.append(f"{b}{'' if r == '0' else 'r' + r}:{p.x:.0f}:{p.y:.0f}:{math.atan2(u[1], u[0]):.2f}:oeil{oeil}"); print(V[-1], f"{L[int(r)][0].area:.0f} m2", L[int(r)][1]["id"], L[int(r)][1]["surface"], file=sys.stderr)
print(" ".join(V))
