"""Données communes au département, téléchargées une fois. Usage : python v2/departement/communs.py <dossier>
- r_routes, r_villes : réseau principal et lieux habités (panneaux de direction), à 15 km autour du département ;
- troncons : TOUS les tronçons carrossables du département (réseau du pilote automatique et des itinéraires) ;
- couches BD TOPO peu denses (eau, rail, sport, pylônes, constructions, activités, aérodromes...) ;
- osm_points.json : points et objets nommés OpenStreetMap ; osm_routes.json : rues OSM avec maxspeed, lanes, destination...."""
import json, os, subprocess, sys, time, urllib.request

ICI = os.path.dirname(os.path.abspath(__file__))
RACINE = os.path.dirname(os.path.dirname(ICI))
sys.path.insert(0, RACINE)
DEST = os.path.abspath(sys.argv[1])
os.makedirs(DEST, exist_ok=True)
os.environ["DONNEES"] = DEST
import fetch  # noqa: E402
from shapely.geometry import shape  # noqa: E402

x0, y0, x1, y1 = shape(json.load(open(os.path.join(RACINE, "dept", "departement66.geojson")))["geometry"]).bounds
t0 = time.time()


def boite(r):
    return f"BBOX(geometrie,{x0 - r},{y0 - r},{x1 + r},{y1 + r},'EPSG:2154')"


def present(nom):
    return os.path.exists(os.path.join(DEST, nom))


if not present("r_routes.geojson"):
    fetch.wfs("BDTOPO_V3:troncon_de_route", cql=f"importance IN ('1','2','3','4') AND {boite(15000)}", name="r_routes")
if not present("r_villes.geojson"):
    fetch.wfs("BDTOPO_V3:zone_d_habitation", cql=f"importance = '1' AND nature = 'Lieu-dit habité' AND {boite(15000)}", name="r_villes")
if not present("troncons.geojson"):
    fetch.wfs("BDTOPO_V3:troncon_de_route", cql=f"nature IN ('Route à 1 chaussée','Route à 2 chaussées','Rond-point','Bretelle','Type autoroutier','Route empierrée') AND {boite(500)}", name="troncons")
print(f"réseau : {time.time() - t0:.0f} s", flush=True)
for c in ("surface_hydrographique", "plan_d_eau", "troncon_hydrographique", "limite_terre_mer", "zone_d_estran", "troncon_de_voie_ferree", "terrain_de_sport", "cimetiere", "piste_d_aerodrome", "aerodrome",
          "construction_ponctuelle", "construction_lineaire", "construction_surfacique", "reservoir", "pylone", "ligne_electrique", "transport_par_cable", "poste_de_transformation",
          "point_de_repere", "equipement_de_transport", "zone_d_activite_ou_d_interet", "detail_orographique", "ligne_orographique", "parc_ou_reserve", "non_communication", "lieu_dit_non_habite"):
    if not present(c + ".geojson"):
        try:
            fetch.wfs("BDTOPO_V3:" + c, cql=boite(1000))
        except Exception as e:
            print("couche commune manquante :", c, e, file=sys.stderr)
print(f"BD TOPO : {time.time() - t0:.0f} s", flush=True)

if not present("osm_points.json"):
    import osmium
    from pyproj import Transformer
    PBF = os.path.join(DEST, "region.osm.pbf")
    if not os.path.exists(PBF):
        urllib.request.urlretrieve("https://download.geofabrik.de/europe/france/languedoc-roussillon-latest.osm.pbf", PBF)
    T = Transformer.from_crs(2154, 4326, always_xy=True)
    lo0, la0 = T.transform(x0 - 3000, y0 - 3000); lo1, la1 = T.transform(x1 + 3000, y1 + 3000)
    PT_HW = {"traffic_signals", "stop", "give_way", "crossing", "bus_stop", "street_lamp", "motorway_junction", "mini_roundabout", "speed_camera"}
    CLES = ("shop", "amenity", "craft", "barrier", "traffic_sign", "tourism", "historic", "natural", "man_made", "leisure", "emergency", "railway", "aeroway", "power", "traffic_calming")
    pts, vit = [], []

    class H(osmium.SimpleHandler):
        def node(self, n):
            t = n.tags
            if len(t) and lo0 < n.location.lon < lo1 and la0 < n.location.lat < la1 and (t.get("highway") in PT_HW or any(k in t for k in CLES)):
                pts.append([round(n.location.lon, 7), round(n.location.lat, 7), {k.k: k.v for k in t}])

        def way(self, w):
            t = w.tags
            hw = t.get("highway")
            route = hw and hw not in ("footway", "path", "steps", "cycleway", "track")
            lieu = "name" in t and any(k in t for k in ("shop", "amenity", "craft", "tourism", "historic", "leisure", "man_made"))
            if not (route or lieu):
                return
            try:
                ls = [(nd.lon, nd.lat) for nd in w.nodes]
            except osmium.InvalidLocationError:
                return
            lo, la = sum(p[0] for p in ls) / len(ls), sum(p[1] for p in ls) / len(ls)
            if not (lo0 < lo < lo1 and la0 < la < la1):
                return
            if lieu:
                pts.append([round(lo, 7), round(la, 7), {k.k: k.v for k in t}])
            if route:
                vit.append([{k: t.get(k) for k in ("highway", "maxspeed", "lanes", "oneway", "turn:lanes", "name", "ref", "destination", "junction", "surface", "tunnel", "bridge") if k in t}, [[round(a, 6), round(b, 6)] for a, b in ls]])

    H().apply_file(PBF, locations=True, idx="flex_mem")
    json.dump(pts, open(os.path.join(DEST, "osm_points.json"), "w"), ensure_ascii=False)
    json.dump(vit, open(os.path.join(DEST, "osm_routes.json"), "w"), ensure_ascii=False)
    os.remove(PBF)
    print(f"OpenStreetMap : {len(pts)} points et lieux, {len(vit)} rues ; total {time.time() - t0:.0f} s")

# Un module par sujet, dans cet ordre (chacun lit les fichiers des précédents) ; un module pas encore écrit est sauté.
SUJETS = ("sols", "parkings", "magasins", "clotures", "batiments_reels", "couleurs_murs")
for m in SUJETS:
    f = os.path.join(ICI, m + ".py")
    if os.path.exists(f):
        subprocess.run([sys.executable, f, DEST], check=True)
        print(f"{m} : {time.time() - t0:.0f} s", flush=True)
