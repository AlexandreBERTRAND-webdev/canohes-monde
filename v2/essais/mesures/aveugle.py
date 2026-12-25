"""Relevé en aveugle : tire au hasard autant de côtés « clôture vue » que « rien vu » par le laser, les mélange, et ne montre que l'orthophoto.
Usage : python -I aveugle.py <dossier avec <bloc>_juge.json> <choix.json déjà relevé> <sortie> [par classe] [graine]"""
import io, json, math, sys, urllib.request
import numpy as np
from PIL import Image, ImageDraw
D, CH, OUT = sys.argv[1:4]; N = int(sys.argv[4]) if len(sys.argv) > 4 else 20; G = int(sys.argv[5]) if len(sys.argv) > 5 else 7
deja = [c["m"] for c in json.load(open(CH))]
rng = np.random.default_rng(G); L = []
for b in ("343_3086", "343_3087"):
    ix, iy = map(int, b.split("_"))
    for t in json.load(open(f"{D}/{b}_juge.json")):
        t["m"] = [ix * 2000 + (t["a"][0] + t["b"][0]) / 2, iy * 2000 + (t["a"][1] + t["b"][1]) / 2]; t["O"] = [ix * 2000, iy * 2000]; L.append(t)
tot = [sum(t["part"] >= 0.35 for t in L), sum(t["part"] < 0.35 for t in L)]
print("côtés vus par le laser", tot[0], "non vus", tot[1])
P, n = [], [0, 0]
for k in rng.permutation(len(L)):
    t = L[k]; j = int(t["part"] < 0.35)
    if n[j] < N and t["L"] < 40 and t["couvert"] < 0.4 and min(math.dist(t["m"], q) for q in deja + [p["m"] for p in P] + [[0, 0]]) > 15:
        P.append(t); n[j] += 1
    if min(n) >= N:
        break
P = [P[k] for k in rng.permutation(len(P))]
W, R = 380, 13; col = 5; im = None
for k, t in enumerate(P):
    if k % 20 == 0:
        im = Image.new("RGB", (col * (W + 4), 4 * (W + 4)))
    x, y = t["m"]
    q = Image.open(io.BytesIO(urllib.request.urlopen(f"https://data.geopf.fr/wms-r?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=HR.ORTHOIMAGERY.ORTHOPHOTOS&STYLES=&CRS=EPSG:2154&BBOX={x-R},{y-R},{x+R},{y+R}&WIDTH={W}&HEIGHT={W}&FORMAT=image/jpeg", timeout=60).read())).convert("RGB")
    d = ImageDraw.Draw(q); nn = np.array(t["n"])
    for e in (t["a"], t["b"]):
        e = np.array(e) + t["O"]
        for s in (1.1, -1.1):
            d.line([((e[0] + nn[0] * v - x + R) / (2 * R) * W, (y + R - e[1] - nn[1] * v) / (2 * R) * W) for v in (s, s * 1.9)], fill=(255, 0, 0), width=3)
    d.text((5, 3), str(k), fill=(255, 255, 0), font_size=24)
    im.paste(q, ((k % 20 % col) * (W + 4), (k % 20 // col) * (W + 4)))
    if k % 20 == 19 or k == len(P) - 1:
        im.save(f"{OUT}/aveugle_{k // 20}.jpg", quality=88)
json.dump(dict(tot=tot, P=P), open(f"{OUT}/aveugle.json", "w"))
