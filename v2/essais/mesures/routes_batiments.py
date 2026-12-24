"""D'où viennent les bâtiments posés sur la chaussée ? Compare l'axe de la BD TOPO, celui du jeu, et les bâtiments de la BD TOPO, sur un bloc du cache.
Usage : python -I routes_batiments.py <cache> <dossier des fiches murs_sur_route> <dossier jeu_<bloc>.json> ix_iy ..."""
import json, os, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import shapely
from shapely.geometry import LineString, Point
from limites import couche
CACHE, FICHES, JEU = sys.argv[1:4]
for cle in sys.argv[4:]:
    ix, iy = map(int, cle.split("_")); D = f"{CACHE}/d_{cle}"
    bat = couche(D, "batiment", ix, iy); G = [g for g, _ in bat]; ab = shapely.STRtree(G)
    axe = [(l, p) for g, p in couche(D, "troncon_de_route", ix, iy) for l in getattr(g, "geoms", [g])]; aa = shapely.STRtree([l for l, _ in axe])
    f = json.load(open(f"{FICHES}/{cle}.json"))
    n = dict(axe_bdtopo_dans_batiment=0, largeur_bdtopo_mord=0, elargi_par_le_jeu=0, rien_dans_bdtopo=0); ex = {k: [] for k in n}
    ecart = []
    for t in f["touches"]:
        if t["quoi"] != "bâtiment" or not t["route"] or t["route"]["n"] >= 5 or t["long"] < 1:
            continue
        p = Point(t["x"] - ix * 2000, t["y"] - iy * 2000)
        i = aa.query(p, predicate="dwithin", distance=8)
        if not len(i):
            continue
        l, q = min((axe[k] for k in i), key=lambda a: a[0].distance(p))
        z = p.buffer(4); m = l.intersection(z)
        w = q.get("largeur_de_chaussee") or 0
        near = [G[k] for k in ab.query(z, predicate="intersects")]
        d = min((g.distance(m) for g in near), default=99)
        ecart.append(d)
        k = "axe_bdtopo_dans_batiment" if d < 0.05 else "largeur_bdtopo_mord" if d < w / 2 - 0.35 else "elargi_par_le_jeu" if d < t["route"]["l"] / 2 else "rien_dans_bdtopo"
        n[k] += 1; ex[k].append((t["x"], t["y"], t["route"]["nom"], "l BD TOPO", w, "l jeu", t["route"]["l"], "axe au mur", round(d, 2), "coupe" if t["coupe"] else "mord"))
    print(cle, n, "axe-mur médian", round(float(np.median(ecart)), 2) if ecart else None)
    for k in ex:
        for e in ex[k][:3]:
            print("   ", k, e)
