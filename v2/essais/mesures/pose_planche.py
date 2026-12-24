"""Planche avant et après sur l'orthophoto : clôtures du jeu (haut), clôtures de l'essai (bas), au même endroit.
Usage : python -I pose_planche.py <dossier de dump_jeu.mjs> <pose> <sortie.jpg> x,y[,demi-côté] ..."""
import io, json, sys, urllib.request
import numpy as np
from PIL import Image, ImageDraw
J, PO, OUT = sys.argv[1:4]; W = 620; C = [(255, 60, 60), (255, 160, 0), (0, 220, 255), (60, 255, 60), (255, 0, 255), (160, 90, 30), (190, 255, 0)]
L = sys.argv[4:]; im = Image.new("RGB", (len(L) * (W + 6), 2 * (W + 6)))
for k, a in enumerate(L):
    v = [float(q) for q in a.split(",")]; x, y = v[:2]; r = v[2] if len(v) > 2 else 45; ix, iy = int(x // 2000), int(y // 2000); b = f"{ix}_{iy}"
    f = Image.open(io.BytesIO(urllib.request.urlopen(f"https://data.geopf.fr/wms-r?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=HR.ORTHOIMAGERY.ORTHOPHOTOS&STYLES=&CRS=EPSG:2154&BBOX={x-r},{y-r},{x+r},{y+r}&WIDTH={W}&HEIGHT={W}&FORMAT=image/jpeg", timeout=60).read())).convert("RGB")
    c = json.load(open(f"{J}/jeu_{b}.json"))["clot"]; n = len(c["p"]) // 4; e = json.load(open(f"{PO}/{b}_clot.json"))
    for l, (p, g) in enumerate(((c["p"], c["g"][::len(c["g"]) // n]), (e["p"], e["g"]))):
        q = f.copy(); d = ImageDraw.Draw(q)
        for s, h in zip(np.array(p).reshape(-1, 4) + [ix * 2000, iy * 2000] * 2, g):
            s = [(s[0] - x + r) / (2 * r) * W, (y + r - s[1]) / (2 * r) * W, (s[2] - x + r) / (2 * r) * W, (y + r - s[3]) / (2 * r) * W]
            if max(s[0], s[2]) > 0 and min(s[0], s[2]) < W and max(s[1], s[3]) > 0 and min(s[1], s[3]) < W:
                d.line(s, fill=C[h], width=3)
        d.text((8, 4), ("jeu" if l == 0 else "essai") + f" {x:.0f} {y:.0f}", fill=(255, 255, 0), font_size=24); im.paste(q, (k * (W + 6), l * (W + 6)))
im.save(OUT, quality=88)
