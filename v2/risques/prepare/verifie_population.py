"""Contrôle : habitants dans les zones des cartes de l'État, face à ses propres comptes (tableaux du TRI de Perpignan, population 2010). Usage : python verifie_population.py <r25> <données du jeu>"""
import json, sys
import numpy as np
from shapely import STRtree, points
from shapely.geometry import Polygon
from population import repartit
from relief import PAS, X0, Y0
R, J = sys.argv[1:]
B = np.load(f"{R}/bati.npz"); com = json.load(open(f"{J}/communes.json")); pol, qui = [], []
for k, q in enumerate(com):
    for a in q["c"]:
        pol.append(Polygon(np.cumsum(np.array(a, "f8").reshape(-1, 2), axis=0)).buffer(0)); qui.append(k)
i, p = STRtree(pol).query(points(B["x"], B["y"]), predicate="within"); cb = np.full(len(B["x"]), -1); cb[i] = np.array(qui)[p]
h = np.array([q["h"] or 0 for q in com], "f8"); pop = repartit(R, B, cb, h)
lit = [q["n"] for q in com]
c, l = ((B["x"] - X0) / PAS).astype(int), ((B["y"] - Y0) / PAS).astype(int)
for nom, off in (("03_01FOR", 1078), ("03_02MOY", 6643), ("03_03MCC", 13831), ("03_04FAI", 19922), ("01_01FOR", 31683), ("01_02MOY", 79804), ("01_04FAI", 99254)):
    t = np.load(f"{R}/tri_{nom}.npy", mmap_mode="r"); ok = (l >= 0) & (l < t.shape[0]) & (c >= 0) & (c < t.shape[1]); v = np.zeros(len(c), bool); v[ok] = np.asarray(t)[l[ok], c[ok]] > 0
    print(nom, "calculé", int(pop[v].sum()), "| État", off)
z = [n for k, n in enumerate(lit) if pop[cb == k].sum() < 1]; print("communes sans habitant :", z)
