"""Couleur du vrai bitume dans la photo IGN : milieu des routes goudronnées (BD TOPO), hors ombre et hors arbres. Compare aux seuils de nature_sol.urbain (gris si saturation < 0,17 et vert < 0,045 ; bitume si clarté entre 0,27 et 0,50).
Usage : sols_couleur_bitume.py <dossier cache> bloc [bloc ...]"""
import json, os, sys
import numpy as np
from rasterio import features
from rasterio.transform import from_origin
from shapely.geometry import shape
from scipy import ndimage as ndi
C = sys.argv[1]
print("bloc       n(m2)  clarté p10 p50 p90 | clarté>0,50 | sat>0,17 | règle du jeu : bitume, gravier, autre")
for b in sys.argv[2:]:
    ix, iy = map(int, b.split("_")); d = f"{C}/d_{b}/"
    if not os.path.exists(d + "v_photo.npy"):
        continue
    ph = np.load(d + "v_photo.npy").astype(np.float32) / 255
    G = {}
    for o in json.load(open(d + "troncon_de_route.geojson"))["features"]:
        p = o["properties"]
        if str(p.get("position_par_rapport_au_sol") or "0") == "0":
            G.setdefault("goudron" if p["nature"] in ("Route à 1 chaussée", "Rond-point", "Route à 2 chaussées", "Bretelle") else "chemin" if p["nature"] in ("Chemin", "Route empierrée") else "autre", []).append(shape(o["geometry"]).buffer(1.0))
    mnt, mns = np.load(d + "v_mnt.npy"), np.load(d + "v_mns.npy")[::2, ::2]
    for k in ("goudron", "chemin"):
        if k not in G:
            continue
        m = features.rasterize([(g, 1) for g in G[k]], out_shape=ph.shape[:2], transform=from_origin(ix * 2000 - 150, iy * 2000 + 2150, 1, 1), fill=0, dtype="uint8") > 0
        q = ph[m & (mns - mnt < 0.6)]
        c = q.mean(1); s = (q.max(1) - q.min(1)) / (q.max(1) + 1e-3); v = (2 * q[:, 1] - q[:, 0] - q[:, 2]) / (q.sum(1) + 1e-3); bl = (q[:, 2] - q[:, 0]) / (q.sum(1) + 1e-3)
        e = ~((c < 0.26) & (bl > -0.02)); c, s, v = c[e], s[e], v[e]
        gris = (s < 0.17) & (v < 0.045); bi, gr = (gris & (c > 0.27) & (c <= 0.5)).mean(), (gris & (c > 0.5)).mean()
        print(f"{b} {k:8s} {len(c):6d}  {np.percentile(c, 10):.2f} {np.median(c):.2f} {np.percentile(c, 90):.2f} | {100 * (c > 0.5).mean():3.0f} % | {100 * (s > 0.17).mean():3.0f} % | {100 * bi:3.0f} % {100 * gr:3.0f} % {100 * (1 - bi - gr):3.0f} %")
