"""Volumes rendus à plat tirés au hasard, à juger à l'oeil sur la photo sans voir la règle essayée.
Usage : python v2/essais/mesures/toits_temoins.py planche <sortie.jpg> <nombre> <graine> toits_<bloc>.json.gz [...]      planche + liste <sortie>.json
        python v2/essais/mesures/toits_temoins.py note <liste.json> <avis> toits_<bloc>_apres.json.gz [...]              avis : une lettre par volume
Avis : t = couvert de tuiles en pente, p = vraiment plat (terrasse, dalle, gravier), m = tôle ou abri en légère pente, r = pas de toit ici (cour, jardin, bord d'emprise), x = illisible."""
import io, json, math, os, sys, time, urllib.request
import numpy as np
import shapely
from PIL import Image, ImageDraw
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import toits_bilan as TB

PXL = 300


def planche(sortie, n, graine, fichiers):
    r, L = np.random.default_rng(graine), []
    for f in fichiers:
        d = TB.charge(f)
        V = [(b, v) for b in d["batiments"] if b["aire"] >= 15 and b["type"] not in ("fort", "eglise", "serre") for v in b["volumes"] if v["genre"] == "plat" and v["aire"] >= 5]
        for k in r.permutation(len(V))[: math.ceil(n / len(fichiers))]:
            b, v = V[k]
            p = shapely.from_wkt(v["g"]).representative_point()
            L.append(dict(bloc=d["bloc"], id=b["id"], x=p.x, y=p.y, aire=v["aire"], entier=b["plat"], type=b["type"], g=v["g"], gb=b["g"], foncier=b["mtoit"]))
    L, cases = L[:n], []
    for i, o in enumerate(L):
        ix, iy = map(int, o["bloc"].split("_"))
        c = max(24.0, 1.9 * math.sqrt(shapely.from_wkt(o["g"]).envelope.area))
        x0, y0 = o["x"] + ix * 2000 - c / 2, o["y"] + iy * 2000 - c / 2
        u = f"https://data.geopf.fr/wms-r?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=ORTHOIMAGERY.ORTHOPHOTOS&STYLES=&CRS=EPSG:2154&BBOX={x0},{y0},{x0 + c},{y0 + c}&WIDTH={PXL}&HEIGHT={PXL}&FORMAT=image/jpeg"
        for _ in range(4):
            try:
                im = Image.open(io.BytesIO(urllib.request.urlopen(u, timeout=60).read())).convert("RGB")
                break
            except Exception:
                time.sleep(3)
        P = lambda q: [((x + ix * 2000 - x0) / c * PXL, (y0 + c - y - iy * 2000) / c * PXL) for x, y in q.exterior.coords]
        d = ImageDraw.Draw(im)
        d.line(P(shapely.from_wkt(o["gb"])), fill=(255, 255, 255), width=1)
        d.line(P(shapely.from_wkt(o["g"])), fill=(0, 255, 255), width=2)
        k = Image.new("RGB", (PXL + 4, PXL + 16))
        k.paste(im, (0, 16))
        ImageDraw.Draw(k).text((3, 2), f"{i + 1}  {o['aire']:.0f} m2 {o['type']} {'entier' if o['entier'] else 'morceau'}", fill="white")
        cases.append(k)
    w, h = cases[0].size
    A = Image.new("RGB", (6 * w, math.ceil(len(cases) / 6) * h))
    for i, k in enumerate(cases):
        A.paste(k, (i % 6 * w, i // 6 * h))
    A.save(sortie, quality=88)
    json.dump(L, open(sortie + ".json", "w"))


def note(liste, avis, fichiers):
    L, D = json.load(open(liste)), {}
    for f in fichiers:
        d = TB.charge(f)
        D[d["bloc"]] = {b["id"]: b for b in d["batiments"]}
    T = {}
    for i, (o, a) in enumerate(zip(L, avis)):
        b = D.get(o["bloc"], {}).get(o["id"])
        if not b:
            continue
        p = shapely.Point(o["x"], o["y"])
        v = min(b["volumes"], key=lambda v: shapely.from_wkt(v["g"]).distance(p))
        apres = "plat" if v["genre"] == "plat" else "pente"
        T.setdefault(a, []).append((i + 1, apres, v["genre"], v["mat"], v["pente"], v.get("parapet")))
    for a, l in sorted(T.items()):
        print(a, len(l), "dont en pente après :", sum(x[1] == "pente" for x in l), l)


if __name__ == "__main__":
    if sys.argv[1] == "planche":
        planche(sys.argv[2], int(sys.argv[3]), int(sys.argv[4]), sys.argv[5:])
    else:
        note(sys.argv[2], sys.argv[3], sys.argv[4:])
