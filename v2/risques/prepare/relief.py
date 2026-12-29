"""Relief de calcul des risques : grille de 25 m tirée du RGE ALTI de l'IGN lu à 5 m (Géoplateforme, Licence Ouverte 2.0).
Usage : python relief.py <dossier de travail>. Écrit z25.npy (altitude moyenne), est25.npy et nord25.npy (seuil entre une case et sa voisine).
Le seuil garde les digues et remblais que la moyenne efface : sur les cinq lignes qui relient deux cases, on prend la crête de chacune, puis la plus basse."""
import os
import sys
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor

import numpy as np

X0, Y0, X1, Y1, PAS = 592000, 6128000, 720000, 6208000, 25
NX, NY, T = (X1 - X0) // PAS, (Y1 - Y0) // PAS, 8000


def lis(x0, y0, w, h, res=5):
    u = ("https://data.geopf.fr/wms-r?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=ELEVATION.ELEVATIONGRIDCOVERAGE.HIGHRES&STYLES=&CRS=EPSG:2154"
         f"&BBOX={x0},{y0},{x0 + w * res},{y0 + h * res}&WIDTH={w}&HEIGHT={h}&FORMAT=image/x-bil;bits=32")
    for k in range(7):
        try:
            b = urllib.request.urlopen(u, timeout=120).read()
            if len(b) == w * h * 4:
                return np.frombuffer(b, "<f4").reshape(h, w)[::-1]  # ligne 0 = sud
        except Exception as e:
            print("nouvel essai", k, e, file=sys.stderr)
        time.sleep(3 * 2**k)
    raise RuntimeError(u)


def carreau(a, out):
    x, y = a
    n = T // PAS
    d = lis(x, y, T // 5 + 5, T // 5 + 5)  # une case de plus à l'est et au nord
    d = np.where((d < -100) | (d > 3500), np.nan, d)
    c = d.reshape(n + 1, 5, n + 1, 5).transpose(0, 2, 1, 3)
    with np.errstate(all="ignore"):
        z = np.nanmean(c, axis=(2, 3))
        # crête entre les centres de deux cases voisines, ligne par ligne, puis passage le plus bas
        e = np.max(np.stack([d[: n * 5, 2 + k : 2 + k + n * 5 : 5] for k in range(6)]), axis=0).reshape(n, 5, n).min(axis=1)
        o = np.max(np.stack([d[2 + k : 2 + k + n * 5 : 5, : n * 5] for k in range(6)]), axis=0).reshape(n, n, 5).min(axis=2)
    j, i = (y - Y0) // PAS, (x - X0) // PAS
    out["z25"][j : j + n, i : i + n] = z[:n, :n]
    out["est25"][j : j + n, i : i + n] = e
    out["nord25"][j : j + n, i : i + n] = o


if __name__ == "__main__":
    D = sys.argv[1]
    os.makedirs(D, exist_ok=True)
    out = {k: np.lib.format.open_memmap(f"{D}/{k}.npy", "w+", "f4", (NY, NX)) for k in ("z25", "est25", "nord25")}
    lots = [(x, y) for y in range(Y0, Y1, T) for x in range(X0, X1, T)]
    t = time.time()
    with ThreadPoolExecutor(4) as ex:
        for k, _ in enumerate(ex.map(lambda a: carreau(a, out), lots)):
            if k % 10 == 0:
                print(k, "/", len(lots), f"{time.time() - t:.0f} s", flush=True)
    for a in out.values():
        a.flush()
    print("vides :", {k: int(np.isnan(a).sum()) for k, a in out.items()})
