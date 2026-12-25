"""Planches de contrôle à l'oeil : photo IGN à 20 cm (emprise en blanc) à côté du toit dessiné par le jeu, vu de dessus.
Usage : python v2/essais/mesures/toits_planche.py <sortie.jpg> <choix> <nombre> <graine> toits_<bloc>.json.gz [...]
choix : tous | plats | terrasses | mixtes | faux. Numéro, type, matière, genre des volumes sous chaque vignette. Une requête IGN à la fois."""
import io, math, os, sys, time, urllib.request
import numpy as np
import shapely
from PIL import Image, ImageDraw
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import toits_bilan as TB

COT, PXL = 30.0, 210                                          # m et pixels d'une vignette
CLAIR = dict(plat=(90, 160, 255), pan=(255, 190, 60), deux=(255, 110, 60), croupe=(200, 60, 200), squelette=(60, 200, 120))


def choisis(choix, d):
    sobre = len(d["batiments"]) > 6000
    B = [b for b in d["batiments"] if b["aire"] >= 15]
    f = dict(tous=lambda b: True, plats=lambda b: b["plat"], mixtes=lambda b: not b["plat"] and any(v["genre"] == "plat" for v in b["volumes"]), terrasses=lambda b: any(TB.acrotere(b, v, sobre) for v in b["volumes"]),
             faux=lambda b: b["plat"] and (TB.terre_cuite(b["coul"]) or (b["mtoit"] or "")[:1] == "1"))[choix]
    return [dict(b, bloc=d["bloc"]) for b in B if f(b)]


def vignette(b, extra=None):
    ix, iy = map(int, b["bloc"].split("_"))
    c = max(COT, 1.25 * math.sqrt(b["aire"]) * 1.3)
    x0, y0 = b["x"] - c / 2, b["y"] - c / 2
    u = f"https://data.geopf.fr/wms-r?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=ORTHOIMAGERY.ORTHOPHOTOS&STYLES=&CRS=EPSG:2154&BBOX={x0},{y0},{x0 + c},{y0 + c}&WIDTH={PXL}&HEIGHT={PXL}&FORMAT=image/jpeg"
    for e in range(4):
        try:
            im = Image.open(io.BytesIO(urllib.request.urlopen(u, timeout=60).read())).convert("RGB")
            break
        except Exception:
            time.sleep(3)
    P = lambda q: [((x + ix * 2000 - x0) / c * PXL, (y0 + c - y - iy * 2000) / c * PXL) for x, y in q.exterior.coords]
    jeu = Image.new("RGB", (PXL, PXL), (60, 70, 60))
    dj = ImageDraw.Draw(jeu)
    col = tuple(int(255 * v) for v in b["col"])
    for v in b["volumes"]:
        for q in getattr(shapely.from_wkt(v["g"]), "geoms", [shapely.from_wkt(v["g"])]):
            if q.geom_type == "Polygon":
                dj.polygon(P(q), fill=col, outline=CLAIR[v["genre"]])
                x, y = P(q.representative_point().buffer(0.01))[0]
                dj.text((x - 8, y - 5), v["genre"][:2] + (str(round(v["pente"], 1)) if v["genre"] != "plat" else ""), fill=CLAIR[v["genre"]])
    ImageDraw.Draw(im).line(P(shapely.from_wkt(b["g"])), fill=(255, 255, 255), width=1)
    r = Image.new("RGB", (2 * PXL + 6, PXL + 40), (20, 20, 20))
    r.paste(im, (0, 0)); r.paste(jeu, (PXL + 2, 0))
    t = f"{b['type']} {b['toit']} {'PLAT' if b['plat'] else 'pente'} {b['aire']:.0f}m2 h{b['h']:.0f} {b['annee']} foncier:{b['mtoit']}"
    dd = ImageDraw.Draw(r)
    dd.text((3, PXL + 3), f"{b['n']} {b['bloc']} " + t, fill="white")
    dd.text((3, PXL + 18), f"a*{b['coul'][1]:.0f} b*{b['coul'][2]:.0f} L{b['coul'][0]:.0f} laser{b['laser']} " + (extra or ""), fill=(200, 200, 160))
    return r


def main():
    sortie, choix, n, graine = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4])
    r = np.random.default_rng(graine)
    L = []
    for f in sys.argv[5:]:
        C = choisis(choix, TB.charge(f))
        for b in (C[k] for k in r.permutation(len(C))[: math.ceil(n / len(sys.argv[5:]))]):
            L.append({k: v for k, v in b.items() if k != "lab"})
    L = L[:n]
    V = []
    for i, b in enumerate(L):
        b["n"] = i + 1
        V.append(vignette(b))
        print(i + 1, b["bloc"], b["id"], b["x"], b["y"], b["type"], b["toit"], "PLAT" if b["plat"] else "pente", b["mtoit"], b["date"], [v["genre"] for v in b["volumes"]])
    w, h = V[0].size
    nc = 4
    A = Image.new("RGB", (nc * w, math.ceil(len(V) / nc) * h))
    for i, v in enumerate(V):
        A.paste(v, ((i % nc) * w, (i // nc) * h))
    A.save(sortie, quality=88)


if __name__ == "__main__":
    main()
