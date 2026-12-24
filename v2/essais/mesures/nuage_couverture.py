"""Le nuage laser classé couvre-t-il tous les blocs du jeu ? Compte les dalles de 1 km publiées (index WFS de l'IGN) sous chaque bloc, leurs points et leurs dates.
Usage : python -I nuage_couverture.py <adresse du jeu>"""
import json, re, subprocess, sys
from collections import Counter
import numpy as np
lit = lambda u: json.loads(subprocess.run(["curl", "-s", "--max-time", "100", u], capture_output=True, check=True).stdout)
D = {}
for x in range(594000, 722000, 32000):
    for o in lit(f"https://data.geopf.fr/wfs/ows?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&TYPENAMES=IGNF_LIDAR-HD_METADONNEE:metadata&SRSNAME=EPSG:2154&BBOX={x + 10},6130010,{x + 31990},6202000,EPSG:2154&OUTPUTFORMAT=application/json&COUNT=5000")["features"]:
        m = re.search(r"LHD_FXX_(\d{4})_(\d{4})_PTS", o["properties"].get("url_npl") or "")
        if m:
            D[int(m[1]), int(m[2])] = o["properties"]
B = lit(sys.argv[1] + "blocs.json")["blocs"]; T, c = set(), Counter()
for k in B:
    ix, iy = map(int, k.split("_")); q = {(ix * 2 + a, iy * 2 + b + 1) for a in (0, 1) for b in (0, 1)}; T |= q; c[len(q & set(D))] += 1
P = [D[t] for t in T if t in D]; n = np.array([p["nombre_points"] for p in P])
print(len(B), "blocs ; dalles publiées par bloc :", dict(c)); print(len(P), "dalles sur", len(T), "|", round(n.sum() / 1e9, 1), "milliards de points, médiane", round(np.median(n) / 1e6, 1), "M par dalle")
print("vols :", dict(Counter(p["date_debut_acquisition"][:4] for p in P)), "| classement :", dict(Counter(p["procede_classement"] for p in P)))
