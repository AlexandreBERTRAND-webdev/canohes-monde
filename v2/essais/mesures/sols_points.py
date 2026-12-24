"""Tire des points au hasard au sol (hors bâtiments et chaussées de la BD TOPO, à moins de 40 m d'une route ou d'un bâtiment) et en fait des planches de vignettes à vérifier à l'oeil.
Usage : sols_points.py <dossier cache> <parkings500.json> <dossier de sortie> <points par bloc> <points de parking par bloc> bloc [bloc ...]
Écrit points.json ([bloc, x, y, genre], genre h = hasard, p = parking) et planche_NN.jpg (vignette de 40 m, croix ouverte sur le point, numéro)."""
import json, os, sys
import numpy as np
from PIL import Image, ImageDraw
from rasterio import features
from rasterio.transform import from_origin
from shapely.geometry import shape
from scipy import ndimage as ndi
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sols_outils import geojson, image
C, f500, sortie, n, npk, *blocs = sys.argv[1:]
n, npk = int(n), int(npk)
os.makedirs(sortie, exist_ok=True)
rng = np.random.default_rng(66)
P = []
for b in blocs:
    ix, iy = map(int, b.split("_")); d = f"{C}/d_{b}/"; tr = from_origin(ix * 2000, iy * 2000 + 2000, 1, 1)
    pl = lambda G: features.rasterize([(g, 1) for g in G if not g.is_empty] or [(shape({"type": "Point", "coordinates": [0, 0]}), 1)], out_shape=(2000, 2000), transform=tr, fill=0, dtype="uint8") > 0
    bat = pl([g for g, _ in geojson(d + "batiment.geojson")])
    rou = pl([g.buffer((float(p.get("largeur_de_chaussee") or 0) or 4) / 2) for g, p in geojson(d + "troncon_de_route.geojson") if p["nature"] not in ("Chemin", "Sentier", "Escalier", "Route empierrée")])
    pk = pl([g for g, p in geojson(f500) if p.get("dpt") == "66"]) & ~bat & ~rou
    libre = ~bat & ~rou & (ndi.distance_transform_edt(~(bat | rou)) < 40)
    for m, k, g in ((libre, n, "h"), (pk, npk, "p")):
        r, c = np.nonzero(m)
        for i in rng.choice(len(r), min(k, len(r)), replace=False):
            P.append([b, float(ix * 2000 + c[i] + 0.5), float(iy * 2000 + 2000 - r[i] - 0.5), g])
    print(b, f"zone tirée {libre.mean() * 400:.0f} ha, parkings IGN {pk.sum() / 1e4:.1f} ha")
json.dump(P, open(f"{sortie}/points.json", "w"))
V, NC, NL = 296, 6, 4
for q in range(0, len(P), NC * NL):
    o = Image.new("RGB", (NC * (V + 4), NL * (V + 4)), "white")
    for k, (b, x, y, g) in enumerate(P[q:q + NC * NL]):
        im = image(x - 20, y - 20, 40, 200).resize((V, V), Image.LANCZOS); t = ImageDraw.Draw(im); m = V // 2
        for a, z in ((4, 16),):
            for s in ((-1, 0), (1, 0), (0, -1), (0, 1)):
                t.line([(m + s[0] * a, m + s[1] * a), (m + s[0] * z, m + s[1] * z)], fill=(255, 0, 0), width=2)
        t.rectangle([0, 0, 34, 15], fill="white"); t.text((3, 2), str(q + k), fill="black")
        o.paste(im, ((k % NC) * (V + 4), (k // NC) * (V + 4)))
    o.save(f"{sortie}/planche_{q // (NC * NL):02d}.jpg", quality=90)
