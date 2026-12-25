"""Télécharge les données d'un bloc. Usage : python v2/generateur/donnees.py <communs> <données du bloc> ix iy
Couches par bloc : bâtiments, routes, cadastre, végétation, haies, parcelles agricoles, relief laser, photo (1 m), couleurs et infrarouge (50 cm).
Les couches peu denses (eau, rail, sport, pylônes...) viennent des données communes du département (v2/departement/communs.py)."""
import io, json, os, sys, time, urllib.parse
import numpy as np

ICI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(os.path.dirname(ICI)))
os.environ["DONNEES"] = sys.argv[2]
import fetch  # noqa: E402
from PIL import Image  # noqa: E402

COM, D, ix, iy = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4])
COTE, M = 2000, 150
XO, YO = ix * COTE, iy * COTE
os.makedirs(D, exist_ok=True)
t0 = time.time()
bb = [XO - M, YO - M, XO + COTE + M, YO + COTE + M]
json.dump(dict(bbox=[XO, YO, XO + COTE, YO + COTE], marge=M), open(os.path.join(D, "bloc.json"), "w"))
for couche, nom in (("BDTOPO_V3:batiment", None), ("BDTOPO_V3:troncon_de_route", None), ("BDTOPO_V3:zone_de_vegetation", None), ("BDTOPO_V3:haie", None),
                    ("BDTOPO_V3:commune", None), ("LANDUSE.AGRICULTURE2025:parcelles_graphiques", "rpg"), ("CADASTRALPARCELS.PARCELLAIRE_EXPRESS:parcelle", "cadastre")):
    fetch.wfs(couche, bbox=bb, name=nom)
print(f"vecteurs : {time.time() - t0:.0f} s", flush=True)

mnt = fetch.raster("IGNF_LIDAR-HD_MNT_ELEVATION.ELEVATIONGRIDCOVERAGE.LAMB93", bb, 1.0, "v_mnt")
mns = fetch.raster("IGNF_LIDAR-HD_MNS_ELEVATION.ELEVATIONGRIDCOVERAGE.LAMB93", bb, 0.5, "v_mns")
trou = (mnt < -50) | ~np.isfinite(mnt)
if trou.mean() > 0.0005:                                       # trou du relevé laser : relief de secours RGE ALTI, sinon mer à zéro
    sec = fetch.raster("ELEVATION.ELEVATIONGRIDCOVERAGE.HIGHRES", bb, 1.0, "v_secours")
    mnt[trou] = sec[trou]
    mnt[(mnt < -50) | ~np.isfinite(mnt)] = 0.0
    big = np.repeat(np.repeat(trou, 2, 0), 2, 1)
    mns[big] = np.repeat(np.repeat(mnt, 2, 0), 2, 1)[big]
    print(f"relief de secours sur {trou.mean() * 100:.1f} % du bloc")
np.save(os.path.join(D, "v_mnt.npy"), mnt); np.save(os.path.join(D, "v_mns.npy"), mns)
print(f"laser : {time.time() - t0:.0f} s", flush=True)

L = COTE + 2 * M
p = dict(SERVICE="WMS", VERSION="1.3.0", REQUEST="GetMap", LAYERS="ORTHOIMAGERY.ORTHOPHOTOS", STYLES="", CRS="EPSG:2154", BBOX=",".join(map(str, bb)), WIDTH=L, HEIGHT=L, FORMAT="image/jpeg")
for essai in range(6):
    try:
        im = Image.open(io.BytesIO(fetch.get(fetch.WMSR + "?" + urllib.parse.urlencode(p)))).convert("RGB")
        break
    except Exception as e:
        print("photo : nouvel essai", essai, e, file=sys.stderr); time.sleep(5 * 2 ** essai)
else:
    raise RuntimeError("photo aérienne indisponible")
np.save(os.path.join(D, "v_photo.npy"), np.asarray(im))
from nature_sol_dur import images  # noqa: E402
images(D, XO, YO)                                              # couleurs et infrarouge à 50 cm : matière du sol
print(f"photos : {time.time() - t0:.0f} s", flush=True)

# OpenStreetMap : points et objets nommés du département dans le cadre du bloc
from pyproj import Transformer  # noqa: E402
f = os.path.join(COM, "osm_points.json")
if os.path.exists(f):
    pts = json.load(open(f))
    T = Transformer.from_crs(4326, 2154, always_xy=True)
    X, Y = T.transform([q[0] for q in pts], [q[1] for q in pts])
    json.dump([[round(x - XO, 2), round(y - YO, 2), q[2]] for x, y, q in zip(X, Y, pts) if bb[0] < x < bb[2] and bb[1] < y < bb[3]], open(os.path.join(D, "osm.json"), "w"), ensure_ascii=False)
import photo20  # noqa: E402
photo20.telecharge(D, XO, YO)                                  # photo à 20 cm : forme, matière et couleur des toits
print(f"données du bloc {ix}_{iy} : {time.time() - t0:.0f} s")
