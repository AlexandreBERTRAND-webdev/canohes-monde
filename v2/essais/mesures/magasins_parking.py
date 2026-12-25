"""Le parking est-il bien devant l'enseigne ? magasins_parking.py magasins.json parkings.geojson [journaux]
Pour chaque grande enseigne qui a un parking : part de parking dans le secteur de 60 m (120 degrés) devant la façade d'entrée, comparée aux trois autres côtés. Ne dépend pas de la règle qui a choisi l'entrée."""
import glob, json, math, sys
from collections import Counter
from shapely.geometry import Polygon, shape
from shapely.strtree import STRtree
M = {m["id"]: m for m in json.load(open(sys.argv[1]))["magasins"]}
P = [shape(q["geometry"]).buffer(0) for q in json.load(open(sys.argv[2]))["features"]]
T = STRtree(P)
if len(sys.argv) > 3:                                              # cap réel de l'enseigne posée, lu dans les journaux du calcul
    for f in glob.glob(sys.argv[3] + "/**/*.txt", recursive=True):
        for l in open(f, errors="ignore"):
            if "] MAGASINS [" in l:
                for m in json.loads(l[l.index("MAGASINS") + 9:]):
                    if m["id"] in M:
                        M[m["id"]]["_pose"] = m["posee"]
N, V = Counter(), []
for m in M.values():
    if not (m["enseigne"] and m["nature"] == "magasin" and m["aire"] > 350 and m["parking"] and m["entree"]) or len(sys.argv) > 3 and not m.get("_pose"):
        continue
    ax, ay, bx, by = m["entree"]
    cap = m["_pose"]["cap"] if m.get("_pose") else math.atan2(-(bx - ax), by - ay)
    x, y = (ax + bx) / 2, (ay + by) / 2
    A = []
    for k in range(4):
        c = cap + k * math.pi / 2
        s = Polygon([(x, y)] + [(x + 60 * math.cos(c + math.radians(d)), y + 60 * math.sin(c + math.radians(d))) for d in range(-60, 61, 10)])
        A.append(sum(P[int(i)].intersection(s).area for i in T.query(s)))
    bon = A[0] > 250 and A[0] >= 0.5 * max(A)
    N[m["sur"], bon] += 1
    if not bon:
        V.append((m["nom"], m["id"], m["sur"], [round(a) for a in A]))
n = sum(N.values()); b = sum(v for (_, q), v in N.items() if q)
print(f"grandes enseignes avec parking : {n} ; parking devant l'enseigne : {b} soit {100 * b / max(1, n):.0f} %", {f"{k[0]} {'oui' if k[1] else 'non'}": v for k, v in sorted(N.items(), key=str)})
for v in V:
    print("  ", *v)
