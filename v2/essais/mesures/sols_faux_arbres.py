"""Arbres du jeu posés dans un parking alors que l'infrarouge n'y voit pas de feuille (voitures, abris à chariots, ombrières solaires prises pour des arbres).
Usage : sols_faux_arbres.py <arbres.json> <parkings_66.geojson> <images irc à 50 cm>"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sols_outils import *
import shapely
from scipy import ndimage as ndi
A = json.load(open(sys.argv[1])); P = [(shapely.make_valid(g), p) for g, p in geojson(sys.argv[2])]
for b, d in A.items():
    f = f"{sys.argv[3]}/{b}_irc.jpg"
    if not os.path.exists(f):
        continue
    ix, iy = map(int, b.split("_")); q = np.asarray(Image.open(f)).astype(np.float32)
    nd = ndi.uniform_filter((q[..., 0] - q[..., 1]) / (q[..., 0] + q[..., 1] + 1), 5); del q
    a = np.array(d["arbres"]); r, c = ((iy * 2000 + 2050 - a[:, 1]) * 2).astype(int).clip(0, 4199), ((a[:, 0] - ix * 2000 + 50) * 2).astype(int).clip(0, 4199)
    n = ndi.maximum_filter(nd, 5)[r, c]                                            # le plus vert à 1 m près : on ne condamne que ce qui n'a vraiment pas de feuille
    U = shapely.unary_union([g for g, _ in P if g.bounds[0] < ix * 2000 + 2000 and g.bounds[2] > ix * 2000 and g.bounds[1] < iy * 2000 + 2000 and g.bounds[3] > iy * 2000]); shapely.prepare(U)
    m = shapely.contains_xy(U, a[:, 0], a[:, 1])
    print(b, len(a), "arbres et buissons ; dans les parkings", int(m.sum()), ", dont sans feuille (indice < 0,05)", int((m & (n < 0.05)).sum()), f"= {100 * (n[m] < 0.05).mean():.0f} % ; hors parkings, sans feuille {100 * (n[~m] < 0.05).mean():.0f} %")
