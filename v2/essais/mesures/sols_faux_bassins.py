"""Piscines publiées à l'intérieur d'un parking réel (marquages bleus, ombrières solaires, voitures bleues) et planche photo pour vérifier à l'oeil.
Usage : sols_faux_bassins.py <bassins.json> <parkings_66.geojson> <planche.jpg>"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sols_outils import *
import shapely
B = json.load(open(sys.argv[1])); P = [shapely.make_valid(g) for g, _ in geojson(sys.argv[2])]
A = shapely.STRtree(P); T = [(b, x, y) for b, v in B.items() for x, y in v]
q = A.query(shapely.points([t[1:] for t in T]), predicate="within"); d = {i: j for i, j in q.T}
print(len(B), "blocs,", len(T), "piscines, dans un parking", len(d), "sur", len(set(d.values())), "parkings")
ch = np.random.default_rng(66).permutation(sorted(d))[:24]
o = Image.new("RGB", (6 * 250, 4 * 250))
for k, i in enumerate(ch):
    _, x, y = T[i]; m = image(x - 20, y - 20, 40, 246); ImageDraw.Draw(m).ellipse([118, 118, 128, 128], outline=(255, 0, 0), width=2)
    ImageDraw.Draw(m).text((4, 4), f"{k} {P[d[i]].area:.0f} m2", fill=(255, 255, 0)); o.paste(m, (k % 6 * 250, k // 6 * 250))
o.save(sys.argv[3], quality=88)
