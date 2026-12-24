"""Ce que les fichiers publics disent du sol, pour tout le département. Usage : python v2/departement/sols.py <communs>
- osm_sols.geojson (Lambert-93) : objets OpenStreetMap qui décrivent un sol, même sans nom : parkings, places, allées, zones piétonnes, revêtements, abris à chariots, commerces avec leur contour ;
- ocsge_2m.tif : occupation du sol IGN (OCS GE 2024), 2 m par pixel, ligne 0 = nord ; valeur = rang dans l'étiquette « cles » (« couverture|usage »), 0 = hors carte."""
import glob, json, os, shutil, subprocess, sys, time
import numpy as np
import shapely

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from osm_region import pbf  # noqa: E402

DEST = os.path.abspath(sys.argv[1])
OCS = "https://data.geopf.fr/telechargement/download/OCSGE/OCS-GE_2-0__GPKG_LAMB93_D066_2024-01-01/OCS-GE_2-0__GPKG_LAMB93_D066_2024-01-01.7z"
LO0, LA0, LO1, LA1 = 1.70, 42.30, 3.22, 42.95
GARDE = {"amenity", "parking", "parking_space", "access", "capacity", "capacity:disabled", "surface", "shop", "brand", "brand:wikidata", "name", "highway", "area", "service", "landuse", "leisure", "natural", "place", "orientation",
         "building", "fee", "supervised", "man_made", "sport", "covered", "layer", "aeroway", "footway", "lanes", "smoothness", "barrier", "operator", "park_ride", "oneway", "generator:source", "location", "tracktype", "width"}
SOLS = {"landuse": ("grass", "recreation_ground", "village_green", "farmyard", "construction", "brownfield", "greenfield", "cemetery", "railway", "retail", "commercial", "industrial", "allotments", "plant_nursery", "depot"),
        "leisure": ("park", "garden", "playground", "pitch", "track", "dog_park", "schoolyard", "swimming_pool"), "natural": ("sand", "beach", "bare_rock", "scree", "grassland", "scrub", "heath", "shingle"),
        "amenity": ("parking", "parking_space", "parking_entrance", "marketplace", "fuel", "school", "bus_station", "car_wash", "motorcycle_parking", "trolley_bay", "charging_station"), "place": ("square",),
        "highway": ("pedestrian", "rest_area", "services", "platform"),
        "shop": ("supermarket", "mall", "doityourself", "department_store", "wholesale", "garden_centre", "convenience", "furniture", "electronics", "frozen_food", "sports", "car", "bakery"),
        "aeroway": ("apron", "runway", "taxiway", "helipad"), "building": ("roof", "carport"), "generator:source": ("solar",), "area:highway": None}
ALLEES = ("parking_aisle", "driveway", "alley", "drive-through")


def osm():
    import osmium
    from pyproj import Transformer
    T = Transformer.from_crs(4326, 2154, always_xy=True)
    fab, objets = osmium.geom.WKBFactory(), []
    utile = lambda t: any(k in t and (v is None or t[k] in v) for k, v in SOLS.items())

    def pose(g, t, genre, ident):
        if g.is_empty:
            return
        c = g.centroid
        if LO0 < c.x < LO1 and LA0 < c.y < LA1:
            q = shapely.set_precision(shapely.transform(g, lambda P: np.column_stack(T.transform(P[:, 0], P[:, 1]))), 0.01, mode="pointwise")
            objets.append({"type": "Feature", "geometry": json.loads(shapely.to_geojson(q)), "properties": {**{k.k: k.v for k in t if k.k in GARDE or k.k.startswith("area:")}, "genre": genre, "id": ident}})

    class H(osmium.SimpleHandler):
        def node(self, n):
            if len(n.tags) and utile(n.tags) and n.location.valid():
                pose(shapely.Point(n.location.lon, n.location.lat), n.tags, "point", f"n{n.id}")

        def way(self, w):
            t = w.tags
            hw = t.get("highway")
            # allées de parking (sens de circulation), bordures, chemins dont le revêtement est noté : traits utiles pour lire ou apprendre un sol
            if hw == "service" and t.get("service") in ALLEES or t.get("barrier") == "kerb" or (hw in ("footway", "pedestrian", "path", "track", "service", "living_street", "cycleway") and "surface" in t and t.get("area") != "yes"):
                try:
                    pose(shapely.LineString([(p.lon, p.lat) for p in w.nodes]), t, "ligne", f"w{w.id}")
                except Exception:
                    pass

        def area(self, a):
            if len(a.tags) and (utile(a.tags) or "surface" in a.tags):
                try:
                    pose(shapely.from_wkb(fab.create_multipolygon(a)), a.tags, "surface", ("w" if a.from_way() else "r") + str(a.orig_id()))
                except Exception:
                    pass

    H().apply_file(pbf(DEST), locations=True, idx="flex_mem")
    json.dump({"type": "FeatureCollection", "features": objets}, open(os.path.join(DEST, "osm_sols.geojson"), "w"), ensure_ascii=False)
    print("OpenStreetMap :", len(objets), "objets qui décrivent un sol", flush=True)


def ocsge():
    import pyogrio, rasterio
    from rasterio import features
    from rasterio.transform import from_origin
    from rasterio.windows import Window
    T = os.path.join(DEST, "t_ocsge"); os.makedirs(T, exist_ok=True)
    a = os.path.join(T, "o.7z")
    for _ in range(3):
        subprocess.run(["curl", "-LsfS", "--retry", "5", "--retry-delay", "10", OCS, "-o", a], check=True)
        if subprocess.run(["7z", "x", "-y", "-o" + T, a], stdout=subprocess.DEVNULL).returncode == 0:
            break
        time.sleep(20)
    f = glob.glob(os.path.join(T, "**", "OCCUPATION_SOL.gpkg"), recursive=True)[0]
    couche = next(l for l, _ in pyogrio.list_layers(f) if "OCCUPATION" in l.upper())
    x0, y0, x1, y1 = pyogrio.read_info(f, layer=couche, force_total_bounds=True)["total_bounds"]
    PAS = 1024                                                     # tuile de 1 024 pixels, soit 2 048 m
    X0, Y1 = np.floor(x0 / 2000) * 2000 - 2000, np.ceil(y1 / 2000) * 2000 + 2000
    n, m = int(np.ceil((x1 - X0) / 2 / PAS + 1)) * PAS, int(np.ceil((Y1 - y0) / 2 / PAS + 1)) * PAS
    cles = [""]
    sortie = os.path.join(DEST, "ocsge_2m.tif")
    with rasterio.open(sortie, "w", driver="GTiff", width=n, height=m, count=1, dtype="uint8", crs="EPSG:2154", transform=from_origin(X0, Y1, 2, 2), tiled=True, blockxsize=512, blockysize=512, compress="deflate", predictor=2, sparse_ok=True, nodata=0) as D:
        for r in range(0, m, PAS):
            for c in range(0, n, PAS):
                b = (X0 + c * 2, Y1 - (r + PAS) * 2, X0 + (c + PAS) * 2, Y1 - r * 2)
                if b[0] > x1 or b[2] < x0 or b[1] > y1 or b[3] < y0:
                    continue
                _, _, wkb, (cs, us) = pyogrio.raw.read(f, layer=couche, columns=["code_cs", "code_us"], bbox=b)
                if not len(wkb):
                    continue
                v = []
                for p, q in zip(cs, us):
                    k = f"{p}|{q}"
                    if k not in cles:
                        cles.append(k)
                    v.append(cles.index(k))
                o = features.rasterize(zip(shapely.from_wkb(wkb), v), out_shape=(PAS, PAS), transform=from_origin(b[0], b[3], 2, 2), fill=0, dtype="uint8")
                D.write(o, 1, window=Window(c, r, PAS, PAS))
        assert len(cles) < 256
        D.update_tags(cles=json.dumps(cles))
    shutil.rmtree(T)
    print("OCS GE :", len(cles) - 1, "natures,", round(os.path.getsize(sortie) / 1e6, 1), "Mo", flush=True)


if __name__ == "__main__":
    for nom, f in (("osm_sols.geojson", osm), ("ocsge_2m.tif", ocsge)):
        if not os.path.exists(os.path.join(DEST, nom)):
            f()
