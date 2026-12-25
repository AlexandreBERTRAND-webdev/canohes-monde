"""Contrôle à l'oeil des murs d'entrée : photo aérienne IGN, contours BD TOPO (cyan), parkings (jaune), part de façade de chaque magasin (magenta, trait vers le dehors) et son nom.
Usage : python v2/essais/mesures/magasins_planche.py <communs ou dossier d'essai> <sortie.jpg> <côté m> <pixels> <id ou x,y> ..."""
import gzip, io, json, math, os, sys, urllib.parse, urllib.request
from PIL import Image, ImageDraw, ImageFont

D, S, COTE, PX, L = sys.argv[1], sys.argv[2], float(sys.argv[3]), int(sys.argv[4]), sys.argv[5:]
M = json.load(open(os.path.join(D, "magasins.json")))["magasins"]
PK = json.load(open(os.path.join(D, "parkings.geojson")))["features"]
_f = next(f for f in ("bdtopo_magasins.json.gz", "bat.json.gz") if os.path.exists(os.path.join(D, f)))
B = json.load(gzip.open(os.path.join(D, _f), "rt")); B = B["batiments"] if isinstance(B, dict) else B
P = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
police = ImageFont.truetype(P, 13) if os.path.exists(P) else ImageFont.load_default()
par = {m["id"]: m for m in M}


def anneaux(g):
    for p in (g["coordinates"] if g["type"] == "MultiPolygon" else [g["coordinates"]] if g["type"] == "Polygon" else []):
        yield p[0]


def vue(q):
    m = par.get(q)
    x, y = (m["x"], m["y"]) if m else map(float, q.split(","))
    b = (x - COTE / 2, y - COTE / 2, x + COTE / 2, y + COTE / 2)
    p = dict(SERVICE="WMS", VERSION="1.3.0", REQUEST="GetMap", LAYERS="ORTHOIMAGERY.ORTHOPHOTOS", STYLES="", CRS="EPSG:2154", BBOX=",".join(map(str, b)), WIDTH=PX, HEIGHT=PX, FORMAT="image/jpeg")
    for _ in range(4):
        try:
            im = Image.open(io.BytesIO(urllib.request.urlopen("https://data.geopf.fr/wms-r?" + urllib.parse.urlencode(p), timeout=60).read())).convert("RGB"); break
        except Exception:
            im = Image.new("RGB", (PX, PX))
    d = ImageDraw.Draw(im)
    v = lambda c: ((c[0] - b[0]) / COTE * PX, (b[3] - c[1]) / COTE * PX)
    dans = lambda c: b[0] - 60 < c[0] < b[2] + 60 and b[1] - 60 < c[1] < b[3] + 60
    for f in PK:
        for A in anneaux(f["geometry"]):
            if dans(A[0]):
                d.line([v(c) for c in A], fill=(255, 220, 0), width=1)
    for o in B:
        for A in anneaux(o["g"]):
            if dans(A[0]):
                d.line([v(c) for c in A], fill=(0, 255, 255), width=1)
    for o in M:
        if not dans((o["x"], o["y"])):
            continue
        c = v((o["x"], o["y"])); r = 4 if o["enseigne"] else 2
        d.ellipse([c[0] - r, c[1] - r, c[0] + r, c[1] + r], fill=(255, 0, 0) if o is m else (255, 140, 0) if o["forme"] != "galerie" else (150, 150, 150), outline="white")
        n = (o["enseigne"] or o["nom"])[:14]
        d.text((c[0] + 5, c[1] - 7), n, fill="white", font=police, stroke_width=2, stroke_fill="black")
        if o["entree"]:
            a, e = o["entree"][:2], o["entree"][2:]; l = math.dist(a, e); u = ((e[0] - a[0]) / l, (e[1] - a[1]) / l); k = ((a[0] + e[0]) / 2, (a[1] + e[1]) / 2)
            t = (255, 0, 255) if o is m else (255, 120, 60)
            d.line([v(a), v(e)], fill=t, width=5); d.line([v(k), v((k[0] + u[1] * 9, k[1] - u[0] * 9))], fill=t, width=3)
        if o.get("acces"):
            c = v(o["acces"][:2]); d.rectangle([c[0] - 4, c[1] - 4, c[0] + 4, c[1] + 4], outline=(0, 255, 0), width=2)
        if o.get("canopee"):
            X, Y, w, l, h = o["canopee"][:5]; u = (math.cos(w), math.sin(w)); n = (-u[1], u[0])
            d.line([v((X + u[0] * i * l / 2 + n[0] * j * h / 2, Y + u[1] * i * l / 2 + n[1] * j * h / 2)) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1), (-1, -1))], fill=(0, 255, 0), width=3)
    d.rectangle([0, 0, PX, 17], fill=(0, 0, 0))
    d.text((3, 1), f"{q} {m['enseigne'] or m['nom']} {m['forme']} {m['sur']} {m['second']}" if m else q, fill="white", font=police)
    return im


V = [vue(q) for q in L]
n = max(1, round(math.sqrt(len(V) * 1.35)))
I = Image.new("RGB", (n * (PX + 4), -(-len(V) // n) * (PX + 4)), "white")
for k, i in enumerate(V):
    I.paste(i, (k % n * (PX + 4), k // n * (PX + 4)))
I.save(S, quality=88); print(S, I.size)
