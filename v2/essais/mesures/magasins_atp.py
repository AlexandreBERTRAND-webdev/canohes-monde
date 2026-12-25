"""Magasins du 66 relevés sur les sites des enseignes par All The Places (licence CC0), lus dans la carte en tuiles du projet : seules les tuiles du département sont demandées.
Usage : python v2/essais/mesures/magasins_atp.py <sortie.json> [relevé, par exemple 2026-12-05-13-32-33]   (pip install pmtiles mapbox-vector-tile)"""
import concurrent.futures as cf, functools, gzip, json, math, os, sys, time, urllib.request
import mapbox_vector_tile as mvt
import shapely
from pmtiles.reader import Reader
from pyproj import Transformer
from shapely.geometry import shape

RACINE = os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
R = sys.argv[2] if len(sys.argv) > 2 else "2026-12-05-13-32-33"
U = f"https://alltheplaces-data.openaddresses.io/runs/{R}/output.pmtiles"
VERS, DE = Transformer.from_crs(4326, 2154, always_xy=True), Transformer.from_crs(2154, 4326, always_xy=True)
DEP = shape(json.load(open(os.path.join(RACINE, "dept", "departement66.geojson")))["geometry"]); shapely.prepare(DEP)


@functools.lru_cache(20000)
def octets(debut, n):
    for k in range(5):
        try:
            return urllib.request.urlopen(urllib.request.Request(U, headers={"User-Agent": "Mozilla/5.0", "Range": f"bytes={debut}-{debut + n - 1}"}), timeout=60).read()
        except Exception as e:
            err = e; time.sleep(2 * 2 ** k)
    raise err


r = Reader(octets); h = r.header(); z = h["max_zoom"]
print("zoom", h["min_zoom"], z, "tuiles", h["addressed_tiles_count"], flush=True)
n = 2 ** z
tx = lambda lo: int((lo + 180) / 360 * n)
ty = lambda la: int((1 - math.asinh(math.tan(math.radians(la))) / math.pi) / 2 * n)
x0, y0, x1, y1 = DEP.bounds
lo0, la0 = DE.transform(x0, y0); lo1, la1 = DE.transform(x1, y1)
T = [(x, y) for x in range(tx(lo0), tx(lo1) + 1) for y in range(ty(la1), ty(la0) + 1)]
print(len(T), "tuiles à lire", flush=True)
r.get(z, *T[0])


def une(t):
    d = r.get(z, *t)
    if not d:
        return []
    d = gzip.decompress(d) if d[:2] == b"\x1f\x8b" else d
    L = []
    for c in mvt.decode(d, default_options={"y_coord_down": True}).values():
        for f in c["features"]:
            if f["geometry"]["type"] == "Point":
                a, b = f["geometry"]["coordinates"]; e = c["extent"]
                lo, la = (t[0] + a / e) / n * 360 - 180, math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * (t[1] + b / e) / n))))
                x, y = VERS.transform(lo, la)
                if DEP.contains(shapely.Point(x, y)):
                    L.append(dict(x=round(x, 1), y=round(y, 1), **f["properties"]))
    return L


with cf.ThreadPoolExecutor(4) as X:
    L = [f for l in X.map(une, T) for f in l]
u = {(f.get("@spider"), f.get("ref"), f["x"], f["y"]): f for f in L}
L = list(u.values())
json.dump(L, open(sys.argv[1], "w"), ensure_ascii=False)
print(len(L), "lieux dans le département ;", len({f.get("@spider") for f in L}), "relevés")
