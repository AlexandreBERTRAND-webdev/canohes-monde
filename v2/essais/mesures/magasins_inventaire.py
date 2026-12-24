"""Inventaire des grandes enseignes du département et de ce que les données ouvertes en disent. Se lance sur GitHub :
gh workflow run blocs.yml --ref <branche> -f blocs="343_3086" -f paquets=1 -f commande='pip install duckdb && python v2/essais/mesures/magasins_inventaire.py communs sortie'
Sources : OpenStreetMap (extrait Geofabrik, surfaces comprises), All The Places (CC0), base Sirene (API recherche-entreprises), prix des carburants (data.economie.gouv.fr), BD TOPO.
Rend dans <sortie> : osm.json.gz, atp.json, sirene.json.gz, carburants.json, batiments.json.gz. Une source en panne n'empêche pas les autres."""
import collections, concurrent.futures as cf, gzip, json, math, os, sys, time, traceback, urllib.parse, urllib.request

ICI = os.path.dirname(os.path.abspath(__file__))
RACINE = os.path.dirname(os.path.dirname(os.path.dirname(ICI)))
sys.path.insert(0, RACINE)
COM, S = os.path.abspath(sys.argv[1]), os.path.abspath(sys.argv[2])
os.environ["DONNEES"] = S
import fetch  # noqa: E402
import shapely  # noqa: E402
from shapely.geometry import shape  # noqa: E402
from pyproj import Transformer  # noqa: E402

DEP = shape(json.load(open(os.path.join(RACINE, "dept", "departement66.geojson")))["geometry"])
shapely.prepare(DEP)
VERS, DE = Transformer.from_crs(4326, 2154, always_xy=True), Transformer.from_crs(2154, 4326, always_xy=True)
x0, y0, x1, y1 = DEP.bounds
lo0, la0 = DE.transform(x0 - 2000, y0 - 2000); lo1, la1 = DE.transform(x1 + 2000, y1 + 2000)
GRANDS = {"supermarket", "convenience", "doityourself", "garden_centre", "furniture", "sports", "electronics", "appliance", "variety_store", "hardware", "mall", "department_store", "wholesale", "frozen_food",
          "car_repair", "car_parts", "trade", "toys", "household", "outpost", "agrarian", "pet", "bed", "kitchen", "general", "gas", "fuel", "car", "tyres"}
PARKING = ("parking", "parking_space", "trolley_bay", "shopping_cart", "charging_station", "car_wash", "recycling")


def ecrit(nom, d, gz=False):
    f = os.path.join(S, nom)
    with (gzip.open(f, "wt", encoding="utf-8") if gz else open(f, "w", encoding="utf-8")) as s:
        json.dump(d, s, ensure_ascii=False)
    print("  ->", nom, os.path.getsize(f) // 1024, "ko", flush=True)


def l93(lo, la):
    x, y = VERS.transform(lo, la)
    return round(x, 2), round(y, 2)


def genre(t):
    """Ce qu'on garde d'OpenStreetMap : « magasin », « parking » (et ce qu'on y trouve), « allee », « bati », « zone », « arbre », « lampe », « barriere »."""
    a, s = t.get("amenity"), t.get("shop")
    if s and s not in ("no", "vacant") and (set(s.split(";")) & GRANDS or t.get("brand")): return "magasin"
    if a == "fuel" or a in ("fast_food", "restaurant", "cafe") and t.get("brand"): return "magasin"
    if a in PARKING or t.get("shelter_type") in ("trolley", "shopping_cart"): return "parking"
    if t.get("highway") == "service": return "allee"
    if t.get("building") in ("retail", "supermarket", "commercial", "roof", "carport") or t.get("man_made") == "canopy": return "bati"
    if t.get("landuse") in ("retail", "commercial"): return "zone"
    if t.get("natural") == "tree": return "arbre"
    if t.get("highway") == "street_lamp": return "lampe"
    if t.get("advertising") == "totem" or t.get("man_made") == "advertising": return "totem"
    if t.get("generator:source") == "solar" or t.get("power") == "generator": return "solaire"
    return None


def osm():
    import osmium
    PBF = os.path.join(os.environ.get("RUNNER_TEMP", S), "region.osm.pbf")
    if not os.path.exists(PBF):
        urllib.request.urlretrieve("https://download.geofabrik.de/europe/france/languedoc-roussillon-latest.osm.pbf", PBF)
    L = []
    dans = lambda lo, la: lo0 < lo < lo1 and la0 < la < la1 and DEP.contains(shapely.Point(VERS.transform(lo, la)))

    class H(osmium.SimpleHandler):
        def node(self, n):
            if len(n.tags):
                t = {k.k: k.v for k in n.tags}
                g = genre(t)
                if g and dans(n.location.lon, n.location.lat):
                    L.append(dict(id=f"n{n.id}", v=str(n.timestamp)[:10], g=g, t=t, p=l93(n.location.lon, n.location.lat)))

        def way(self, w):
            if w.is_closed() and w.tags.get("highway") != "service":
                return
            t = {k.k: k.v for k in w.tags}
            if genre(t) == "allee":
                try:
                    P = [(nd.lon, nd.lat) for nd in w.nodes]
                except osmium.InvalidLocationError:
                    return
                if dans(*P[0]):
                    L.append(dict(id=f"w{w.id}", g="allee", t=t, l=[l93(*q) for q in P]))

        def area(self, a):
            t = {k.k: k.v for k in a.tags}
            g = genre(t)
            if not g or g == "allee":
                return
            try:
                R = [[l93(nd.lon, nd.lat) for nd in o] for o in a.outer_rings()]
                T = [[l93(nd.lon, nd.lat) for nd in i] for o in a.outer_rings() for i in a.inner_rings(o)]
            except osmium.InvalidLocationError:
                return
            if R and DEP.contains(shapely.Point(*R[0][0])):
                c = shapely.unary_union([shapely.Polygon(r).buffer(0) for r in R]).representative_point()
                L.append(dict(id=("w" if a.from_way() else "r") + str(a.orig_id()), v=str(a.timestamp)[:10], g=g, t=t, p=[round(c.x, 2), round(c.y, 2)], s=R, i=T))

    H().apply_file(PBF, locations=True, idx="flex_mem")
    print("OpenStreetMap :", collections.Counter(o["g"] + (" surface" if "s" in o else "") for o in L), flush=True)
    ecrit("osm.json.gz", L, True)
    return L


def atp():
    """All The Places : magasins relevés sur les sites des enseignes. Lecture à distance du fichier Parquet, seulement les colonnes utiles."""
    import duckdb
    h = json.load(urllib.request.urlopen("https://data.alltheplaces.xyz/runs/history.json", timeout=60))[-1]
    c = duckdb.connect(); c.execute("INSTALL httpfs; LOAD httpfs; INSTALL spatial; LOAD spatial;")
    u = h["parquet_url"]
    col = c.execute(f"DESCRIBE SELECT * FROM read_parquet('{u}')").fetchall()
    print("All The Places", h["run_id"], len(col), "colonnes :", [q[:2] for q in col][:60], flush=True)
    noms = {q[0]: q[1] for q in col}
    if "bbox" in noms:
        ou = f"bbox.xmin BETWEEN {lo0} AND {lo1} AND bbox.ymin BETWEEN {la0} AND {la1}"
    else:
        g = "geometry" if noms["geometry"].startswith("GEOMETRY") else "ST_GeomFromWKB(geometry)"
        ou = f"ST_X(ST_Centroid({g})) BETWEEN {lo0} AND {lo1} AND ST_Y(ST_Centroid({g})) BETWEEN {la0} AND {la1}"
    g = "geometry" if noms["geometry"].startswith("GEOMETRY") else "ST_GeomFromWKB(geometry)"
    q = c.execute(f"SELECT * EXCLUDE (geometry{', bbox' if 'bbox' in noms else ''}), ST_X(ST_Centroid({g})) AS lon, ST_Y(ST_Centroid({g})) AS lat FROM read_parquet('{u}') WHERE {ou}")
    cles = [d[0] for d in q.description]
    L = [{k: (v if isinstance(v, (str, int, float, dict, list)) else str(v)) for k, v in zip(cles, r) if v not in (None, "")} for r in q.fetchall()]
    L = [r for r in L if DEP.contains(shapely.Point(VERS.transform(r["lon"], r["lat"])))]
    for r in L:
        r["x"], r["y"] = l93(r["lon"], r["lat"])
    print("All The Places :", len(L), "lieux", flush=True)
    ecrit("atp.json", L)


NAF = ("47.11A 47.11B 47.11C 47.11D 47.11E 47.11F 47.19A 47.19B 47.30Z 47.43Z 47.52A 47.52B 47.54Z 47.59A 47.59B 47.64Z 47.65Z 47.76Z 45.32Z 46.90Z").split()


def sirene():
    L, pannes = [], 0
    for naf in NAF:
        page, pages = 1, 1
        while page <= pages:
            u = "https://recherche-entreprises.api.gouv.fr/search?" + urllib.parse.urlencode(dict(departement="66", activite_principale=naf, per_page=25, page=page, limite_matching_etablissements=100))
            for k in range(5):
                try:
                    d = json.load(urllib.request.urlopen(u, timeout=60)); break
                except Exception as e:
                    time.sleep(3 * 2 ** k); d = None; pannes += 1
            if d is None:
                break
            pages = d["total_pages"]
            for e in d["results"]:
                for m in e.get("matching_etablissements") or []:
                    if (m.get("code_postal") or m.get("commune") or "")[:2] == "66" and m.get("latitude"):
                        x, y = l93(float(m["longitude"]), float(m["latitude"]))
                        L.append(dict(siret=m["siret"], naf=naf, societe=e.get("nom_raison_sociale") or "", enseignes=m.get("liste_enseignes") or [], nom=m.get("nom_commercial"), adresse=m.get("adresse"),
                                      etat=m.get("etat_administratif"), effectif=m.get("tranche_effectif_salarie"), debut=m.get("date_creation"), fin=m.get("date_fermeture"), x=x, y=y))
            page += 1
            time.sleep(0.25)
        print("Sirene", naf, pages, "pages,", len(L), "établissements au total", flush=True)
    print("Sirene : ouverts", sum(q["etat"] == "A" for q in L), "fermés", sum(q["etat"] == "F" for q in L), "nouveaux essais", pannes)
    ecrit("sirene.json.gz", L, True)


def carburants():
    L, k = [], 0
    while True:
        d = json.load(urllib.request.urlopen("https://data.economie.gouv.fr/api/explore/v2.1/catalog/datasets/prix-des-carburants-en-france-flux-instantane-v2/records?" + urllib.parse.urlencode(dict(where='code_departement="66"', limit=100, offset=k)), timeout=60))
        L += [dict(id=r["id"], pop=r["pop"], adresse=r["adresse"], ville=r["ville"], services=json.loads(r["services"] or "{}").get("service", []), dispo=r.get("carburants_disponibles"),
                   **dict(zip("xy", l93(float(r["longitude"]) / 1e5, float(r["latitude"]) / 1e5)))) for r in d["results"]]
        k += 100
        if k >= d["total_count"]:
            break
    print("carburants :", len(L), "stations"); ecrit("carburants.json", L)


def batiments(L):
    """BD TOPO autour des magasins : bâtiments des carrés de 500 m qui en contiennent (4 demandes à la fois)."""
    M = [o for o in L if o["g"] == "magasin"]
    C = sorted({(int((o["p"][0] + dx) // 500), int((o["p"][1] + dy) // 500)) for o in M for dx in (-130, 130) for dy in (-130, 130)})
    print("BD TOPO :", len(C), "carrés de 500 m", flush=True)
    vus = {}

    def un(c):
        p = dict(SERVICE="WFS", VERSION="2.0.0", REQUEST="GetFeature", TYPENAMES="BDTOPO_V3:batiment", OUTPUTFORMAT="application/json", SRSNAME="EPSG:2154", COUNT=5000,
                 BBOX=f"{c[0] * 500},{c[1] * 500},{c[0] * 500 + 500},{c[1] * 500 + 500},EPSG:2154")
        return json.loads(fetch.get(fetch.WFS + "?" + urllib.parse.urlencode(p)))["features"]
    with cf.ThreadPoolExecutor(4) as X:
        for F in X.map(un, C):
            for f in F:
                vus[f["properties"]["cleabs"]] = f
    G = ("nature", "usage_1", "usage_2", "construction_legere", "hauteur", "nombre_d_etages", "materiaux_des_murs", "materiaux_de_la_toiture", "date_d_apparition", "altitude_minimale_toit", "altitude_maximale_toit", "altitude_minimale_sol")
    B = [dict(id=k, g=f["geometry"], **{c: f["properties"].get(c) for c in G if f["properties"].get(c) not in (None, "")}) for k, f in vus.items() if shape(f["geometry"]).area > 60]
    print("BD TOPO :", len(vus), "bâtiments,", len(B), "de plus de 60 m2"); ecrit("batiments.json.gz", B, True)


t0, L = time.time(), []
os.makedirs(S, exist_ok=True)
for f in (carburants, sirene, atp, osm):
    try:
        r = f()
        L = r if f is osm else L
    except Exception:
        traceback.print_exc()
    print(f"== {f.__name__} : {time.time() - t0:.0f} s", flush=True)
if L:
    batiments(L)
print(f"fini en {time.time() - t0:.0f} s")
