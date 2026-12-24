"""Outils communs aux mesures du sol : images IGN, plaque de sol publiée, contours. Coordonnées Lambert-93, images avec la ligne 0 au nord."""
import io, json, os, time, urllib.parse, urllib.request
import numpy as np
from PIL import Image, ImageDraw

NOMS = ["herbe rase", "friche", "terre nue", "vigne", "verger", "sous-bois feuillu", "sous-bois résineux", "roche", "sable", "gravier ou cour", "bitume", "alpine", "prairie", "fond d'eau", "sport herbe", "jardin", "terre battue", "ballast"]
# couleurs de lecture (un peu forcées pour distinguer les classes), pas celles du jeu
TEINTES = np.array([[int(h[k:k + 2], 16) for k in (0, 2, 4)] for h in
                    ["b5ad5e", "8f8c58", "b07a45", "8a5a7a", "a9c04a", "4f6b2c", "2f5b3a", "96918a", "f0dc9a", "d8d0bd", "45454f", "8f9160", "6fae3c", "3c78b0", "2fbf3a", "7ec850", "d8893c", "7a5a5a"]] + [[255, 0, 255]] * 238, np.uint8)
WMS = "https://data.geopf.fr/wms-r?"


def image(x0, y0, cote, px, couche="ORTHOIMAGERY.ORTHOPHOTOS", forme="image/jpeg", hauteur=None, py=None):
    """Image IGN d'un rectangle cote x (hauteur ou cote), en px x (py ou px) pixels."""
    hauteur, py = hauteur or cote, py or px
    q = dict(SERVICE="WMS", VERSION="1.3.0", REQUEST="GetMap", LAYERS=couche, STYLES="", CRS="EPSG:2154", BBOX=f"{x0},{y0},{x0 + cote},{y0 + hauteur}", WIDTH=px, HEIGHT=py, FORMAT=forme)
    for e in range(6):
        try:
            with urllib.request.urlopen(WMS + urllib.parse.urlencode(q), timeout=180) as r:
                return Image.open(io.BytesIO(r.read())).convert("RGB")
        except Exception as x:
            err = x
            time.sleep(3 * 2 ** e)
    raise RuntimeError(f"image indisponible : {err}")


def fenetre(dossier, x0, y0, cote, suffixe=".sol"):
    """Plaque de sol (2 m par pixel) d'une fenêtre, à cheval sur plusieurs blocs ; 255 = bloc absent."""
    n = int(cote // 2)
    a = np.full((n, n), 255, np.uint8)
    for ix in range(int(x0 // 2000), int((x0 + cote - 1) // 2000) + 1):
        for iy in range(int(y0 // 2000), int((y0 + cote - 1) // 2000) + 1):
            f = os.path.join(dossier, f"{ix}_{iy}{suffixe}")
            if os.path.exists(f):
                b = np.fromfile(f, np.uint8).reshape(1000, 1000)
                dr, dc = int((iy * 2000 + 2000 - (y0 + cote)) // 2), int((x0 - ix * 2000) // 2)      # indice du bloc = indice de la fenêtre + décalage
                r0, r1, c0, c1 = max(0, -dr), min(n, 1000 - dr), max(0, -dc), min(n, 1000 - dc)
                a[r0:r1, c0:c1] = b[r0 + dr:r1 + dr, c0 + dc:c1 + dc]
    return a


def colorie(a, px):
    return Image.fromarray(TEINTES[a]).resize((px, px), Image.NEAREST)


def contours(im, geoms, x0, y0, cote, couleur=(255, 0, 0), l=2):
    d, k = ImageDraw.Draw(im), im.size[0] / cote
    for g in geoms:
        for q in getattr(g, "geoms", [g]):
            for an in ([q.exterior, *q.interiors] if q.geom_type == "Polygon" else [q] if q.geom_type == "LineString" else []):
                d.line([((c[0] - x0) * k, (y0 + cote - c[1]) * k) for c in an.coords], fill=couleur, width=l)
    return im


def cote_a_cote(ims, e=6):
    o = Image.new("RGB", (sum(m.size[0] for m in ims) + e * (len(ims) - 1), max(m.size[1] for m in ims)), "white")
    x = 0
    for m in ims:
        o.paste(m, (x, 0)); x += m.size[0] + e
    return o


def geojson(f, nature=None):
    from shapely.geometry import shape
    return [(shape(o["geometry"]), o["properties"]) for o in json.load(open(f))["features"] if o.get("geometry") and (nature is None or o["properties"].get("nature") == nature)]
