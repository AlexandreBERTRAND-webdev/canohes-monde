"""Extrait d'OpenStreetMap (Geofabrik) ce qui décrit le sol du département : parkings avec leur vraie surface, allées de parking, places piétonnes, revêtements, supermarchés avec leur enseigne.
Usage : python sols_osm.py <region.osm.pbf> <sortie.geojson> (Lambert-93). Les noms et numéros de téléphone ne sont pas gardés, sauf nom et enseigne des commerces."""
import json, sys
import numpy as np
import osmium
import shapely
from pyproj import Transformer

pbf, sortie = sys.argv[1:3]
LO0, LA0, LO1, LA1 = 1.70, 42.30, 3.22, 42.95
T = Transformer.from_crs(4326, 2154, always_xy=True)
fab = osmium.geom.WKBFactory()
GARDE = ("amenity", "parking", "access", "capacity", "capacity:disabled", "surface", "shop", "brand", "brand:wikidata", "name", "highway", "area", "service", "landuse", "leisure", "natural", "place", "orientation", "building", "fee",
         "supervised", "man_made", "sport", "covered", "layer", "aeroway", "footway", "lanes", "smoothness", "barrier", "operator", "park_ride", "lit")
SOL_SURF = {"landuse": ("grass", "recreation_ground", "village_green", "farmyard", "construction", "brownfield", "greenfield", "cemetery", "railway", "retail", "commercial", "industrial", "allotments", "plant_nursery", "depot"),
            "leisure": ("park", "garden", "playground", "pitch", "track", "dog_park", "schoolyard"), "natural": ("sand", "beach", "bare_rock", "scree", "grassland", "scrub", "heath", "shingle"),
            "amenity": ("parking", "parking_space", "marketplace", "fuel", "school", "bus_station", "car_wash", "motorcycle_parking"), "place": ("square",), "highway": ("pedestrian", "footway", "service", "rest_area", "services", "platform"),
            "shop": ("supermarket", "mall", "doityourself", "department_store", "wholesale", "garden_centre", "convenience", "furniture", "electronics", "frozen_food", "sports"), "aeroway": ("apron", "runway", "taxiway", "helipad"), "area:highway": None}
objets = []


def utile(t):
    return any(k in t and (v is None or t[k] in v) for k, v in SOL_SURF.items())


def pose(g, t, genre):
    if g.is_empty:
        return
    c = g.centroid
    if LO0 < c.x < LO1 and LA0 < c.y < LA1:
        objets.append((shapely.transform(g, lambda P: np.column_stack(T.transform(P[:, 0], P[:, 1]))), {**{k.k: k.v for k in t if k.k in GARDE or k.k.startswith("area:")}, "genre": genre}))


class H(osmium.SimpleHandler):
    def node(self, n):
        if len(n.tags) and utile(n.tags) and n.location.valid():
            pose(shapely.Point(n.location.lon, n.location.lat), n.tags, "point")

    def way(self, w):
        t = w.tags
        if t.get("highway") == "service" and t.get("service") in ("parking_aisle", "driveway", "alley", "drive-through") or t.get("barrier") in ("kerb",):
            try:
                pose(shapely.LineString([(p.lon, p.lat) for p in w.nodes]), t, "ligne")
            except Exception:
                pass

    def area(self, a):
        if len(a.tags) and utile(a.tags):
            try:
                pose(shapely.from_wkb(fab.create_multipolygon(a)), a.tags, "surface")
            except Exception:
                pass


H().apply_file(pbf, locations=True, idx="flex_mem")
json.dump({"type": "FeatureCollection", "features": [{"type": "Feature", "geometry": json.loads(shapely.to_geojson(shapely.set_precision(g, 0.01, mode="pointwise"))), "properties": p} for g, p in objets]}, open(sortie, "w"), ensure_ascii=False)
print(len(objets), "objets OpenStreetMap gardés")
