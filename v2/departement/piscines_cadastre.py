"""Piscines dessinées sur le plan cadastral (données ouvertes, cadastre.data.gouv.fr, objets TSURF de symbole 65), rangées une fois pour toutes dans releves/piscines_cadastre.npz.
Usage, à la main, après une nouvelle édition du plan : python -I v2/departement/piscines_cadastre.py <dossier des tsurf.json.gz des communes>
Le fichier : x, y sommets en Lambert-93 au décimètre (int32, tous les contours bout à bout), n nombre de sommets de chaque contour. Lu par generateur/nature_piscines.py."""
import glob, gzip, json, os, sys
import numpy as np
import shapely
from pyproj import Transformer

ICI = os.path.dirname(os.path.abspath(__file__))


def lit(dossier):
    T = Transformer.from_crs(4326, 2154, always_xy=True); X, Y, N = [], [], []
    for f in sorted(glob.glob(os.path.join(dossier, "*.json.gz"))):
        for o in json.loads(gzip.open(f).read())["features"]:
            if str(o["properties"].get("SYM") or o["properties"].get("sym")) != "65":
                continue
            g = o["geometry"]; P = [g["coordinates"]] if g["type"] == "Polygon" else g["coordinates"]
            for p in P:
                a = np.array(p[0], float)[:, :2]; q = shapely.simplify(shapely.Polygon(np.column_stack(T.transform(a[:, 0], a[:, 1]))), 0.2)
                a = np.round(shapely.get_coordinates(shapely.get_exterior_ring(q))[:-1] * 10)
                if len(a) >= 3:
                    X.append(a[:, 0]); Y.append(a[:, 1]); N.append(len(a))
    return np.concatenate(X).astype(np.int32), np.concatenate(Y).astype(np.int32), np.array(N, np.uint16)


if __name__ == "__main__":
    x, y, n = lit(sys.argv[1]); f = os.path.join(ICI, "releves", "piscines_cadastre.npz")
    np.savez_compressed(f, x=x, y=y, n=n)
    print(len(n), "piscines,", len(x), "sommets,", os.path.getsize(f) // 1000, "Ko")
