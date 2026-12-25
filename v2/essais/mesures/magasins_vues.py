"""Photo aérienne IGN (20 cm) autour d'un point, avec par-dessus les bâtiments BD TOPO, le point OpenStreetMap et l'enseigne posée par le jeu.
Usage : python -I v2/essais/mesures/magasins_vues.py <sortie.jpg> <coté m> <pixels par vignette> "nom|x|y[|xj|yj|cap|largeur]" ...   (x, y Lambert-93 ; xj, yj, cap, largeur : enseigne du jeu)"""
import io, json, math, sys, urllib.parse, urllib.request
from PIL import Image, ImageDraw, ImageFont

sortie, cote, px, L = sys.argv[1], float(sys.argv[2]), int(sys.argv[3]), sys.argv[4:]
police = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 15) if __import__("os").path.exists("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf") else ImageFont.load_default()


def lis(u):
    for k in range(4):
        try:
            return urllib.request.urlopen(u, timeout=60).read()
        except Exception:
            pass
    raise RuntimeError(u)


def vignette(q):
    nom, x, y, *j = q.split("|")
    x, y = float(x), float(y)
    b = (x - cote / 2, y - cote / 2, x + cote / 2, y + cote / 2)
    p = dict(SERVICE="WMS", VERSION="1.3.0", REQUEST="GetMap", LAYERS="ORTHOIMAGERY.ORTHOPHOTOS", STYLES="", CRS="EPSG:2154", BBOX=",".join(map(str, b)), WIDTH=px, HEIGHT=px, FORMAT="image/jpeg")
    im = Image.open(io.BytesIO(lis("https://data.geopf.fr/wms-r?" + urllib.parse.urlencode(p)))).convert("RGB")
    d = ImageDraw.Draw(im)
    v = lambda a, c: ((a - b[0]) / cote * px, (b[3] - c) / cote * px)
    f = json.loads(lis("https://data.geopf.fr/wfs/ows?" + urllib.parse.urlencode(dict(SERVICE="WFS", VERSION="2.0.0", REQUEST="GetFeature", TYPENAMES="BDTOPO_V3:batiment", OUTPUTFORMAT="application/json", SRSNAME="EPSG:2154", COUNT=2000, BBOX=",".join(map(str, b)) + ",EPSG:2154"))))
    for o in f["features"]:
        for P in o["geometry"]["coordinates"]:
            for A in P[:1]:
                d.line([v(c[0], c[1]) for c in A], fill=(0, 255, 255), width=2)
    d.ellipse([a + s * 5 for a, s in zip(v(x, y) * 2, (-1, -1, 1, 1))], fill=(255, 0, 0), outline="white")
    if j:
        xj, yj, cap, l = map(float, j)
        u = (-math.sin(cap), math.cos(cap))
        d.line([v(xj + u[0] * l / 2, yj + u[1] * l / 2), v(xj - u[0] * l / 2, yj - u[1] * l / 2)], fill=(255, 0, 255), width=6)
        d.line([v(xj, yj), v(xj + 14 * math.cos(cap), yj + 14 * math.sin(cap))], fill=(255, 0, 255), width=3)
    for k in range(0, int(cote) + 1, 50):                      # repères de 50 m
        d.line([(k / cote * px, px - 6), (k / cote * px, px)], fill="white", width=2)
    d.rectangle([0, 0, px, 20], fill=(0, 0, 0)); d.text((4, 2), nom, fill="white", font=police)
    return im


V = [vignette(q) for q in L]
n = min(4, max(1, round(math.sqrt(len(V) * 1.3))))
P = Image.new("RGB", (n * (px + 4), -(-len(V) // n) * (px + 4)), "white")
for k, i in enumerate(V):
    P.paste(i, (k % n * (px + 4), k // n * (px + 4)))
P.save(sortie, quality=85)
print(sortie, P.size)
