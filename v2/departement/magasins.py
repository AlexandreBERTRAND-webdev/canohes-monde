"""Supermarchés, grandes enseignes, magasins de zone commerciale et stations-service du département : où ils sont, quels bâtiments ils occupent, par quel mur on y entre.
Usage : python v2/departement/magasins.py <communs> [osm=<fichier> batiments=<fichier> parkings=<fichier>]   (les fichiers donnés servent aux essais sur un poste)
Lit : l'extrait OpenStreetMap, la BD TOPO (bâtiments autour des magasins), parkings.geojson, osm_routes.json, le prix des carburants (data.economie.gouv.fr) et v2/generateur/donnees66 (enseignes.json, magasins_corrections.json).
Écrit magasins.json : { version, magasins : [ { id (OpenStreetMap), enseigne (clé de enseignes.json ou null), nom, x, y (Lambert-93), genre, nature (magasin, station, drive),
  forme (boite : bâtiment à lui ; cellule : part d'un bâtiment partagé ; pied : rez-de-chaussée d'un immeuble ou d'une maison ; galerie : à l'intérieur d'un centre commercial, sans façade),
  batiments ([cleabs], le principal d'abord, puis les annexes collées), aire, h,
  entree ([ax, ay, bx, by] : part du mur d'entrée, dehors à droite de a vers b, ou null), sur (ce qui a décidé de l'entrée : main, parking, rue), second (score du deuxième côté, 0 à 1),
  parking (id de parkings.geojson ou null), acces ([x, y, cap] : débouché du parking sur la rue et cap de la rue, ou null), totem ([x, y, cap] relevé par OpenStreetMap, ou null),
  canopee ([x, y, cap, longueur, largeur, hauteur] : auvent d'une station, ou null), carburants ([noms]) } ] }"""
import collections, concurrent.futures as cf, gzip, json, math, os, re, sys, time, urllib.parse, urllib.request
import numpy as np
import shapely
import shapely.ops
from shapely.geometry import LineString, Point, Polygon, shape
from shapely.geometry.polygon import orient
from shapely.strtree import STRtree

ICI = os.path.dirname(os.path.abspath(__file__))
RACINE = os.path.dirname(os.path.dirname(ICI))
D66 = os.path.join(RACINE, "v2", "generateur", "donnees66")
DEST = os.path.abspath(sys.argv[1]) if len(sys.argv) > 1 else "."
DONNE = dict(a.split("=", 1) for a in sys.argv[2:] if "=" in a)
VERSION = 15                                                       # à augmenter quand la règle change : un fichier plus ancien est refait
VERSION_OSM = 1

ENSEIGNES = json.load(open(os.path.join(D66, "enseignes.json"), encoding="utf-8"))
MARQUES = re.compile("|".join(f"(?:{a['motif']})" for a in ENSEIGNES["autres"]), re.I)      # chaînes sans fiche complète : couleurs seulement
ENSEIGNES = ENSEIGNES["enseignes"]
for _e in ENSEIGNES:
    _e["re"] = re.compile(_e["motif"], re.I)
GRANDS = {"supermarket", "convenience", "doityourself", "garden_centre", "furniture", "sports", "electronics", "appliance", "variety_store", "hardware", "mall", "department_store", "wholesale", "frozen_food",
          "car_repair", "car_parts", "trade", "toys", "household", "outpost", "agrarian", "pet", "bed", "kitchen", "general", "gas", "fuel", "car", "tyres"}
SURFACES = ("supermarket", "doityourself", "garden_centre", "furniture", "wholesale", "department_store", "mall")
PAS_ICI = ("travel_agency", "optician", "copyshop", "ticket", "books", "alcohol", "hairdresser", "florist", "mobile_phone", "jewelry")
PETITS = ("superette", "boulangerie", "pressing")
RANG = {"trunk": 0, "primary": 0, "secondary": 1, "tertiary": 2, "unclassified": 3, "residential": 3, "living_street": 4}


def enseigne(*noms):
    for n in noms:
        for e in ENSEIGNES if n else ():
            if e["re"].search(n.strip()):
                return e
    return None


def compresse(nom):
    return os.path.join(DEST, nom)


def lis(f):
    with (gzip.open(f, "rt", encoding="utf-8") if f.endswith(".gz") else open(f, encoding="utf-8")) as s:
        return json.load(s)


def ecrit(f, d):
    with (gzip.open(f, "wt", encoding="utf-8") if f.endswith(".gz") else open(f, "w", encoding="utf-8")) as s:
        json.dump(d, s, ensure_ascii=False)


# ---------------------------------------------------------------- sources
def genre_osm(t):
    a, s = t.get("amenity"), t.get("shop")
    if t.get("disused") == "yes" or t.get("abandoned") == "yes":
        return None
    if s and s not in ("no", "vacant") and (set(s.split(";")) & GRANDS or t.get("brand") or t.get("name")): return "magasin"
    if a == "fuel" or a in ("fast_food", "restaurant", "cafe") and (t.get("brand") or t.get("name")): return "magasin"
    if t.get("leisure") == "fitness_centre" and t.get("name"): return "magasin"
    if a == "parking": return "parking"
    if t.get("building") in ("roof", "carport") or t.get("man_made") == "canopy": return "toit"
    if t.get("entrance") in ("main", "yes", "shop"): return "entree"
    if t.get("advertising") == "totem": return "totem"
    return None


def osm():
    """Objets utiles d'OpenStreetMap, surfaces comprises, en Lambert-93."""
    if "osm" in DONNE:
        return lis(DONNE["osm"])
    f = compresse("osm_magasins.json.gz")
    if os.path.exists(f):
        d = lis(f)
        if d["version"] == VERSION_OSM:
            return d["objets"]
    import osmium
    from pyproj import Transformer
    sys.path.insert(0, ICI)
    from osm_region import pbf
    VERS, DE = Transformer.from_crs(4326, 2154, always_xy=True), Transformer.from_crs(2154, 4326, always_xy=True)
    dep = shape(json.load(open(os.path.join(RACINE, "dept", "departement66.geojson")))["geometry"]).buffer(300)
    shapely.prepare(dep)
    x0, y0, x1, y1 = dep.bounds
    lo0, la0 = DE.transform(x0 - 2000, y0 - 2000); lo1, la1 = DE.transform(x1 + 2000, y1 + 2000)
    L = []

    def l93(lo, la):
        x, y = VERS.transform(lo, la)
        return round(x, 2), round(y, 2)

    def dans(lo, la):
        return lo0 < lo < lo1 and la0 < la < la1 and dep.contains(Point(*VERS.transform(lo, la)))

    class H(osmium.SimpleHandler):
        def node(self, n):
            if len(n.tags):
                t = {k.k: k.v for k in n.tags}
                g = genre_osm(t)
                if g and dans(n.location.lon, n.location.lat):
                    L.append(dict(id=f"n{n.id}", g=g, t=t, p=l93(n.location.lon, n.location.lat)))

        def area(self, a):
            t = {k.k: k.v for k in a.tags}
            g = genre_osm(t)
            if not g:
                return
            try:
                R = [[l93(nd.lon, nd.lat) for nd in o] for o in a.outer_rings()]
            except osmium.InvalidLocationError:
                return
            if R and dep.contains(Point(*R[0][0])):
                c = shapely.unary_union([Polygon(r).buffer(0) for r in R]).representative_point()
                L.append(dict(id=("w" if a.from_way() else "r") + str(a.orig_id()), g=g, t=t, p=[round(c.x, 2), round(c.y, 2)], s=R))

    H().apply_file(pbf(DEST), locations=True, idx="flex_mem")
    ecrit(f, dict(version=VERSION_OSM, objets=L))
    print("OpenStreetMap :", dict(collections.Counter(o["g"] + (" surface" if "s" in o else "") for o in L)), flush=True)
    return L


GARDE = ("nature", "usage_1", "usage_2", "construction_legere", "hauteur", "nombre_d_etages", "nombre_de_logements", "materiaux_de_la_toiture")


def batiments(P):
    """Bâtiments de la BD TOPO autour des points P (carrés de 500 m, quatre demandes à la fois)."""
    if "batiments" in DONNE:
        return lis(DONNE["batiments"])
    f = compresse("bdtopo_magasins.json.gz")
    C = sorted({(int((x + dx) // 500), int((y + dy) // 500)) for x, y in P for dx in (-130, 130) for dy in (-130, 130)})
    if os.path.exists(f):
        d = lis(f)
        if {tuple(c) for c in d["carres"]} >= set(C):
            return d["batiments"]
    os.environ["DONNEES"] = DEST
    sys.path.insert(0, RACINE)
    import fetch
    vus = {}

    def un(c):
        p = dict(SERVICE="WFS", VERSION="2.0.0", REQUEST="GetFeature", TYPENAMES="BDTOPO_V3:batiment", OUTPUTFORMAT="application/json", SRSNAME="EPSG:2154", COUNT=5000,
                 BBOX=f"{c[0] * 500},{c[1] * 500},{c[0] * 500 + 500},{c[1] * 500 + 500},EPSG:2154")
        return json.loads(fetch.get(fetch.WFS + "?" + urllib.parse.urlencode(p)))["features"]
    with cf.ThreadPoolExecutor(4) as X:
        for F in X.map(un, C):
            for q in F:
                vus[q["properties"]["cleabs"]] = q
    B = []
    for k, q in vus.items():
        g = shapely.force_2d(shape(q["geometry"]))
        if g.area > 12:
            B.append(dict(id=k, g=json.loads(shapely.to_geojson(shapely.set_precision(g, 0.05, mode="pointwise"))), **{c: q["properties"][c] for c in GARDE if q["properties"].get(c) not in (None, "")}))
    ecrit(f, dict(carres=C, batiments=B))
    print("BD TOPO :", len(C), "carrés,", len(B), "bâtiments", flush=True)
    return B


def carburants():
    """Stations officielles : [x, y, adresse, ville, carburants vendus]."""
    f = compresse("stations_officielles.json")
    if os.path.exists(f):
        return lis(f)
    if DONNE:
        return []
    from pyproj import Transformer
    T = Transformer.from_crs(4326, 2154, always_xy=True)
    L, k = [], 0
    for essai in range(4):
        try:
            while True:
                u = "https://data.economie.gouv.fr/api/explore/v2.1/catalog/datasets/prix-des-carburants-en-france-flux-instantane-v2/records?" + urllib.parse.urlencode(dict(where='code_departement="66"', limit=100, offset=k))
                d = urllib.request.urlopen(u, timeout=60).read()
                d = json.loads(gzip.decompress(d) if d[:2] == b"\x1f\x8b" else d)
                for r in d["results"]:
                    x, y = T.transform(float(r["longitude"]) / 1e5, float(r["latitude"]) / 1e5)
                    c = r.get("carburants_disponibles") or []
                    L.append([round(x, 1), round(y, 1), r["adresse"], r["ville"], c if isinstance(c, list) else re.findall(r"[\w-]+", c)])
                k += 100
                if k >= d["total_count"]:
                    break
            break
        except Exception as e:
            print("prix des carburants : nouvel essai", e, flush=True); time.sleep(8 * 2 ** essai); L, k = [], 0
    if L:
        ecrit(f, L)
    return L


def parkings():
    f = DONNE.get("parkings") or compresse("parkings.geojson")
    return [(shapely.make_valid(shapely.force_2d(shape(q["geometry"]))), q["properties"]["id"]) for q in lis(f)["features"] if q["properties"]["source"] != "photo"] if os.path.exists(f) else []       # un contour lu sur la photo fait souvent le tour du magasin : il ne dit rien de l'entrée


def allees(O):
    """Allées de parking d'OpenStreetMap, élargies à deux rangées de places : elles disent où l'on se gare quand aucun contour de parking n'est connu."""
    L = [o["l"] for o in O if o["g"] == "allee" and o["t"].get("service") == "parking_aisle"]
    f = compresse("osm_sols.geojson")
    if not L and os.path.exists(f):
        L = [q["geometry"]["coordinates"] for q in lis(f)["features"] if q["properties"].get("service") == "parking_aisle" and q["geometry"]["type"] == "LineString"]
    return [LineString(l).buffer(7.5) for l in L if len(l) > 1]


# ---------------------------------------------------------------- règles
def surface(o):
    return shapely.unary_union([Polygon(r).buffer(0) for r in o["s"] if len(r) > 3])


def magasins(O):
    """Commerces à placer : grandes enseignes connues, grandes surfaces, stations ; les autres commerces nommés suivent, ils ne seront gardés que dans un bâtiment commercial."""
    L = []
    for o in O:
        if o["g"] != "magasin":
            continue
        t = o["t"]; s, a = (t.get("shop") or "").split(";")[0], t.get("amenity", "")
        if s == "no" and not a:
            continue
        station = a == "fuel" or s == "fuel"
        e = enseigne(t.get("name"), t.get("brand"), t.get("operator") if station else None)
        if e and (s in PAS_ICI or a in ("cafe", "restaurant") and e["genre"] not in ("restauration_rapide", "restaurant")):
            e = None                                               # l'agence de voyages ou l'optique d'une grande enseigne n'est pas la grande enseigne
        if s == "gas" and not e and not station:                   # shop=gas seul : des bouteilles de gaz ; avec amenity=fuel, une vraie station
            continue
        nature = "station" if station else "drive" if re.search(r"\bdrive\b", t.get("name", ""), re.I) or s == "outpost" else "magasin"
        L.append(dict(id=o["id"], enseigne=e["id"] if e else None, nom=(t.get("name") or t.get("brand") or "").strip()[:42], x=o["p"][0], y=o["p"][1],
                      genre="station" if station else e["genre"] if e else s or a or "sport", nature=nature, sur=bool(e or station or s in SURFACES), marque=t.get("brand") or "", carb=sorted(k[5:] for k, v in t.items() if k.startswith("fuel:") and v == "yes"),
                      g=surface(o) if "s" in o else None))
    L.sort(key=lambda m: (not m["enseigne"], m["g"] is None, -(m["g"].area if m["g"] is not None else 0), m["id"]))
    R = []
    for m in L:                                                    # le même magasin saisi deux fois : un point et une surface
        if any(r["nature"] == m["nature"] and (r["enseigne"] == m["enseigne"] and m["enseigne"] and math.hypot(r["x"] - m["x"], r["y"] - m["y"]) < (45 if m["nature"] == "station" else 90)
                                               or not m["enseigne"] and r["nom"].lower() == m["nom"].lower() and math.hypot(r["x"] - m["x"], r["y"] - m["y"]) < 30) for r in R):
            continue
        R.append(m)
    for m in R:                                                    # station d'un supermarché, sans marque : elle porte celle du magasin d'à côté
        if m["nature"] == "station" and not m["enseigne"]:
            v = [(math.hypot(r["x"] - m["x"], r["y"] - m["y"]), r["enseigne"]) for r in R if r["nature"] == "magasin" and r["enseigne"] and r["genre"] == "supermarche"]
            d, e = min(v, default=(1e9, None))
            if d < 160 and (not m["nom"] or re.search("station|carburant|essence", m["nom"], re.I)):
                m["enseigne"] = e
    return R


class Bati:
    """Bâtiments de la BD TOPO : recherche, rattachement, groupes de bâtiments collés, façades."""

    def __init__(s, B):
        s.B = B
        s.G = [shapely.make_valid(shapely.force_2d(shape(b["g"]))) for b in B]
        s.G = [max(g.geoms, key=lambda q: q.area) if g.geom_type.startswith("Multi") or g.geom_type == "GeometryCollection" else g for g in s.G]
        s.T = STRtree(s.G)
        s.groupes = {}

    def loge(s, i):
        """Vrai immeuble ou maison : du logement au-dessus."""
        b = s.B[i]
        n = b.get("nombre_de_logements")
        if b.get("nature") == "Industriel, agricole ou commercial":
            return False
        if n is not None:
            return n > 0
        return b.get("usage_1") == "Résidentiel" or b.get("usage_2") == "Résidentiel" or (b.get("usage_1") in ("Indifférencié", None) and s.G[i].area < 300 and (b.get("hauteur") or 0) > 6)

    def en_ville(s, i):
        """Rez-de-chaussée d'un vrai immeuble ou d'une maison de bourg : logements au-dessus, ou bâtiment sans nature commerciale, à étages, haut ou serré entre des maisons."""
        if s.loge(i):
            return True
        b, g = s.B[i], s.G[i]
        if b.get("nature") == "Industriel, agricole ou commercial":
            return False
        h, n = b.get("hauteur") or 0, b.get("nombre_d_etages") or 0
        if h >= 14 or n >= 2 and h >= 8.5:
            return True
        colle = sum(g.exterior.intersection(s.G[int(k)].buffer(0.6)).length for k in s.T.query(g.buffer(0.6)) if int(k) != i and s.loge(int(k)))
        return h >= 6.5 and g.area < 1000 and colle > 0.08 * g.exterior.length

    def rattache(s, m):
        """Bâtiment du magasin : celui qui recouvre le mieux la surface OpenStreetMap, sinon celui qui contient le point, sinon le plus proche à 20 m."""
        if m["g"] is not None and m["g"].area > 40:
            I = [(s.G[i].intersection(m["g"]).area, int(i)) for i in s.T.query(m["g"])]
            I = [q for q in I if q[0] > 0.2 * min(m["g"].area, s.G[q[1]].area)]
            if I:
                return max(I)[1]
        p = Point(m["x"], m["y"])
        c = [int(i) for i in s.T.query(p) if s.G[i].contains(p)]
        if c:
            return max(c, key=lambda i: s.G[i].area)
        i = int(s.T.nearest(p))
        if s.G[i].distance(p) >= 20:
            return None
        V = [int(k) for k in s.T.query(p.buffer(20)) if s.G[k].distance(p) < 20]
        # un point posé devant une rangée : le bâtiment commercial l'emporte sur la maison à peine plus proche
        return min(V, key=lambda k: s.G[k].distance(p) + (8 if s.loge(k) else 0) + (4 if s.G[k].area < 60 else 0))

    def reserve(s, k, i):
        """Petit bâtiment sans usage ni logement connu, collé à une grande boîte commerciale et à aucune maison : sa réserve ou son sas, pas une maison."""
        b, a = s.B[k], s.B[i]
        if b.get("nombre_de_logements") is not None or b.get("usage_1") not in ("Indifférencié", None) or b.get("usage_2") == "Résidentiel" or a.get("nature") != "Industriel, agricole ou commercial" or s.G[i].area < 300 or s.G[k].area > 0.5 * s.G[i].area and s.G[i].area < 800 or (b.get("hauteur") or 0) > (a.get("hauteur") or 0) + 4:
            return False
        return not any((s.B[int(q)].get("nombre_de_logements") or 0) > 0 for q in s.T.query(s.G[k].buffer(0.6)) if int(q) != k and s.G[int(q)].distance(s.G[k]) < 0.6)

    def ensemble(s, i):
        """Le bâtiment et ceux qui le touchent sans logement (galerie, auvent, réserve) : la BD TOPO découpe un même magasin en plusieurs morceaux."""
        if i in s.groupes:
            return s.groupes[i]
        pris, file = {i}, [i]
        while file and len(pris) < 60:
            k0 = file.pop()
            for k in s.T.query(s.G[k0].buffer(0.6)):
                k = int(k)
                if k in pris or s.G[k].distance(s.G[k0]) > 0.6 or s.loge(k) and not s.reserve(k, i) or s.B[k].get("usage_1") in ("Religieux", "Sportif", "Annexe") and s.G[k].area > 60 or s.G[k].distance(s.G[i]) > 120:
                    continue
                if s.B[k].get("usage_1") not in ("Commercial et services", "Industriel") and s.B[k].get("nature") != "Industriel, agricole ou commercial" and s.G[k].area > max(400, 0.5 * s.G[i].area):
                    continue                                       # un grand voisin sans usage connu n'est pas une annexe
                pris.add(k); file.append(k)
        s.groupes[i] = pris
        return pris

    def contour(s, pris):
        g = shapely.unary_union([s.G[k].buffer(0.4, join_style="mitre") for k in pris]).buffer(-0.4, join_style="mitre")
        return max(g.geoms, key=lambda q: q.area) if hasattr(g, "geoms") else g


def pans(g):
    """Pans de mur d'au moins 4 m : (milieu, normale sortante, longueur, a, b), dehors à droite de a vers b."""
    C = np.asarray(orient(orient(Polygon(g.exterior)).simplify(1.2)).exterior.coords)
    for a, b in zip(C, C[1:]):
        l = math.hypot(*(b - a))
        if l >= 4:
            yield (a + b) / 2, np.array([b[1] - a[1], a[0] - b[0]]) / l, l, a, b


def trouve_entree(B, pris, pk, portes, x, y, rues, cap=None, sert=None):
    """Mur d'entrée du groupe de bâtiments `pris` pour un magasin placé en (x, y). Rend (pans du bon côté, normale, sur, second) ou None.
    1) direction relevée à l'oeil (cap) ; 2) porte principale relevée par OpenStreetMap ; 3) le côté qui a devant lui le plus de parking (de 3 à 75 m, sans bâtiment entre les deux), les pans de même direction comptant ensemble ; 4) le côté de la rue ; 5) le côté de la voie de desserte (`sert`) la plus proche, sinon celui qui a le plus de place libre devant lui : un magasin a toujours une façade."""
    g = B.contour(pris)
    if g.is_empty:
        return None
    ks = [int(k) for k in B.T.query(g.buffer(80)) if int(k) not in pris]
    voisins = shapely.unary_union([B.G[k] for k in ks]) if ks else Polygon()
    shapely.prepare(voisins); shapely.prepare(g)
    P = list(pans(g))
    if not P:
        return None
    if pk is not None:
        shapely.prepare(pk)
    p0 = Point(x, y); R = []
    for m, n, l, a, b in P:
        s, r, N = 0.0, 0.0, max(3, int(l / 4))
        for k in np.linspace(0.06, 0.94, N):
            for d in range(3, 76, 4):
                q = a + (b - a) * k + n * d
                if shapely.contains_xy(voisins, *q) or shapely.contains_xy(g, *q):
                    break
                if pk is not None and shapely.contains_xy(pk, *q):
                    s += l / N * (1.0 if d < 45 else 0.6)
        if rues is not None:
            q = m + n * 2
            if rues.distance(Point(*q)) < 60:
                z = shapely.ops.nearest_points(Point(*q), rues)[1]
                v = np.array([z.x, z.y]) - q
                t = LineString([q, z])
                r = max(0.0, float(v @ n) / (math.hypot(*v) + 1e-6)) * min(l, 40) / (math.hypot(*v) + 8) if not t.intersects(voisins) and not t.intersects(g) else 0.0
        R.append((s, r, m, n, l, a, b, LineString([a, b]).distance(p0)))
    cote = lambda n, c=0.9: [k for k, q in enumerate(R) if float(q[3] @ n) > c]
    # le parking devant la part du magasin compte plein, celui de l'autre bout d'un long bâtiment compte peu
    note = np.array([sum(R[k][0] / (1 + (R[k][7] / 60) ** 2) for k in cote(q[3])) for q in R])
    porte = None
    for e in portes:
        d, k = min((LineString([q[5], q[6]]).distance(Point(*e[:2])), k) for k, q in enumerate(R))
        if d < 3 and (porte is None or (e[2], math.hypot(e[0] - x, e[1] - y)) < porte[:2]):
            porte = (e[2], math.hypot(e[0] - x, e[1] - y), k)
    second = 0.0
    if cap is not None:
        n = np.array([math.cos(math.radians(cap)), math.sin(math.radians(cap))])
        I = cote(n, 0.75)
        if not I:
            return None
        k, sur = min(I, key=lambda j: R[j][7] - 0.35 * min(R[j][4], 60) - 20 * float(R[j][3] @ n)), "main"
    elif porte is not None and porte[0] == 0:
        k, sur = porte[2], "porte"
    elif note.max() > 25:
        k, sur = max(range(len(R)), key=lambda k: (round(note[k]), R[k][0])), "parking"
        second = float(max((note[j] for j in range(len(R)) if float(R[j][3] @ R[k][3]) < 0.7), default=0) / note[k])
        if porte is not None and note[porte[2]] > 0.5 * note[k]:
            k, sur = porte[2], "porte"
    elif porte is not None:
        k, sur = porte[2], "porte"
    elif max(q[1] for q in R) > 0:
        k, sur = max(range(len(R)), key=lambda k: R[k][1] / (1 + (R[k][7] / 60) ** 2)), "rue"
    else:                                                          # ni parking, ni porte, ni rue : aucune boîte aveugle pour autant
        def libre(q):
            v = 0
            for d in range(3, 40, 4):
                if shapely.contains_xy(voisins, *(q[2] + q[3] * d)) or shapely.contains_xy(g, *(q[2] + q[3] * d)):
                    break
                v = d
            return v
        def desserte(q):
            if sert is None:
                return 0.0
            z = shapely.ops.nearest_points(Point(*q[2]), sert)[1]; v = np.array([z.x, z.y]) - q[2]
            return max(0.0, float(v @ q[3])) / (math.hypot(*v) + 1e-6) / (math.hypot(*v) + 12)
        k, sur = max(range(len(R)), key=lambda k: (desserte(R[k]) * min(R[k][4], 40) * (libre(R[k]) > 2), libre(R[k]) * min(R[k][4], 40)) ), "libre"
    n = R[k][3]
    # pans du même côté, devant le parking ou la rue, assez proches du mur choisi : la façade d'un long bâtiment en décrochements
    I = [j for j in cote(n) if j == k or sur != "parking" or R[j][0] > 0.05 * note[k]]
    return [(R[j][5], R[j][6]) for j in I], n, sur, second


def partage(M, aire):
    """Part de façade de chaque magasin. Seul sur son mur, il en prend le pan le plus proche ; plusieurs magasins du même côté d'un même ensemble se partagent la façade, coupée au milieu entre deux voisins."""
    F = [m for m in M if m.get("_front")]
    faits = set()
    for m in F:
        if m["id"] in faits:
            continue
        n = m["_front"][1]; u = np.array([-n[1], n[0]])            # u : de a vers b, dehors à droite
        G = [q for q in F if q["id"] not in faits and q["_groupe"] & m["_groupe"] and float(q["_front"][1] @ n) > 0.9]
        G = [q for q in G if q is m or {tuple(np.round(p[0], 1)) for p in q["_front"][0]} & {tuple(np.round(p[0], 1)) for p in m["_front"][0]}]
        faits |= {q["id"] for q in G}
        T = []
        for q in G:
            s = float(np.array([q["x"], q["y"]]) @ u)
            Q = sorted((min(float(a @ u), float(b @ u)), max(float(a @ u), float(b @ u)), a, b) for a, b in q["_front"][0])
            if q["genre"] == "mall" and len(G) > 1:
                q["forme"] = "galerie"
                continue
            T.append([min(max(s, Q[0][0] + 2), max(p[1] for p in Q) - 2), q, Q])
        # à moins de 4 m l'un de l'autre : l'enseigne connue passe devant la boutique ; deux enseignes connues sont écartées
        T.sort(key=lambda t: (not t[1]["enseigne"], t[1]["g"] is None, t[0]))
        P = []
        hyper = lambda q: q["genre"] == "supermarche" and q["enseigne"] and aire(q["_b"]) > 2500
        for t in T:
            v = min((abs(t[0] - p[0]) - (18 if hyper(p[1]) else 0) for p in P), default=99)
            if v < 4 and not t[1]["enseigne"]:
                t[1]["forme"] = "galerie"
            else:
                P.append(t)
        P.sort(key=lambda t: (t[0], t[1]["id"]))
        if len(P) > 1:
            s0, s1 = min(p[0] for t in P for p in t[2]), max(p[1] for t in P for p in t[2])
            e = min(9.0, 0.8 * (s1 - s0) / len(P))
            for _ in range(30):
                for a, b in zip(P, P[1:]):
                    if b[0] - a[0] < e and (a[1]["enseigne"] and b[1]["enseigne"] or b[0] - a[0] < 4):
                        d = (e - b[0] + a[0]) / 2 + 0.05; a[0] -= d; b[0] += d
                for t in P:
                    t[0] = min(max(t[0], s0 + e / 2), s1 - e / 2)
        for k, (s, q, Q) in enumerate(P):
            g = q["g"]
            lim = None
            if g is not None and g.area > 40:                      # une surface OpenStreetMap donne la vraie largeur du magasin
                X = shapely.get_coordinates(g) @ u
                lim = (float(X.min()), float(X.max()))
            w = 60 if q["enseigne"] and q["genre"] not in PETITS + ("restauration_rapide",) else 24
            g0 = (P[k - 1][0] + s) / 2 if k else s - w
            g1 = (P[k + 1][0] + s) / 2 if k + 1 < len(P) else s + w
            if lim and lim[1] - lim[0] > 4 and lim[0] - 2 < s < lim[1] + 2:
                g0, g1 = max(g0, lim[0]) if k else lim[0], min(g1, lim[1]) if k + 1 < len(P) else lim[1]
            # le pan qui offre la plus grande longueur utile près du magasin ; les pans alignés à moins de 1,5 m n'en font qu'un
            X = []
            for p0, p1, a, b in Q:
                L = [(p0, p1, a, b)]
                for z0, z1, c, d in Q:
                    if c is not a and abs(float((c - a) @ n)) < 1.5 and abs(float((d - b) @ n)) < 1.5 and (abs(z0 - p1) < 2 or abs(z1 - p0) < 2):
                        L.append((z0, z1, c, d))
                c0, c1 = max(g0, min(z[0] for z in L)), min(g1, max(z[1] for z in L))
                dist = LineString([a, b]).distance(Point(q["x"], q["y"]))
                X.append((min(c1 - c0, 60) - 0.4 * dist, c0, c1, a, b, p0, p1))
            _, c0, c1, a, b, p0, p1 = max(X, key=lambda z: z[0])
            if c1 - c0 < 3:
                if not q["enseigne"]:
                    q["forme"] = "galerie"
                    continue
                c0, c1 = max(p0, min(s, p1 - 4) - 4), min(p1, max(s, p0 + 4) + 4)
            f = lambda c: a + (b - a) * ((c - p0) / (p1 - p0))
            q["entree"] = [*f(c0), *f(c1)]
            if len(P) > 1 and q["forme"] == "boite":
                q["forme"] = "cellule"


def centres(M, B):
    """Boutiques d'une galerie marchande : loin des murs, dans le même groupe de bâtiments qu'un hypermarché ou un centre commercial. Elles restent connues, sans façade dehors."""
    G = collections.defaultdict(list)
    for m in M:
        if m["_groupe"]:
            G[min(m["_groupe"])].append(m)
    for L in G.values():
        if len(L) < 6 or not any(m["genre"] == "mall" or m["_b"] is not None and m["genre"] == "supermarche" and B.G[m["_b"]].area > 2500 for m in L):
            continue
        gros = {m["_b"] for m in L if m["genre"] == "supermarche" and m["_b"] is not None and B.G[m["_b"]].area > 2500}
        for m in L:
            if m["enseigne"] and m["_b"] not in gros:
                continue                                           # grande enseigne dans son propre morceau de bâtiment : une rangée de magasins, pas une galerie
            if m["genre"] in ("mall", "supermarche") or m["nature"] == "station" or not m.get("_front"):
                continue
            d = min(LineString(p).distance(Point(m["x"], m["y"])) for p in m["_front"][0])
            if d > 9 and not (m["g"] is not None and m["g"].area > 700):
                m["_front"], m["forme"] = None, "galerie"


def acces(parc, rues, services, x, y):
    """Débouché du parking sur la rue : bout d'une voie de desserte qui touche une rue, le plus près du parking, la rue la plus importante d'abord. Sinon le bord du parking le plus proche de la rue."""
    T, R = rues
    zone = parc if parc is not None else Point(x, y).buffer(25)
    best = None
    for k in services[0].query(zone.buffer(45)):
        g = services[1][int(k)]
        for p in (g.coords[0], g.coords[-1]):
            q = Point(p)
            d = q.distance(zone)
            if d > 45:
                continue
            for i in T.query(q.buffer(0.6)):
                h, l = R[int(i)]
                if l.distance(q) < 0.6:
                    s = l.project(q); a, b = l.interpolate(max(0, s - 3)), l.interpolate(min(l.length, s + 3))
                    n = (RANG[h] * 14 + d + 0.12 * math.hypot(p[0] - x, p[1] - y), p, math.atan2(b.y - a.y, b.x - a.x))
                    best = n if best is None or n[0] < best[0] else best
    if best:
        return [round(best[1][0], 1), round(best[1][1], 1), round(best[2], 3)]
    for portee in (35, 180):                                       # zone commerciale desservie par une longue voie privée : le totem se voit depuis la rue la plus proche
        V = [(R[int(i)][1].distance(zone) + 6 * RANG[R[int(i)][0]], int(i)) for i in T.query(zone.buffer(portee)) if R[int(i)][1].distance(zone) <= portee]
        if V:
            break
    else:
        return None
    l = R[min(V)[1]][1]
    p = shapely.ops.nearest_points(l, zone)[0]; s = l.project(p); a, b = l.interpolate(max(0, s - 3)), l.interpolate(min(l.length, s + 3))
    return [round(p.x, 1), round(p.y, 1), round(math.atan2(b.y - a.y, b.x - a.x), 3)]


def canopee(m, B, toits):
    """Auvent d'une station et bâtiment de la BD TOPO qu'il remplace : relevé à la main, toit OpenStreetMap, construction légère au plus près des pompes,
    à défaut petit bâtiment sans logement posé sur le point de la station (la BD TOPO range beaucoup d'auvents dans les bâtiments ordinaires)."""
    p = Point(m["x"], m["y"]); L = []
    for k in toits[0].query(p.buffer(45)) if toits[1] else ():
        g = toits[1][int(k)]
        if 35 < g.area < 1500:
            L.append((g.distance(p), 0, g, 5.0, None))
    for k in B.T.query(p.buffer(45)):
        g, b, d = B.G[int(k)], B.B[int(k)], B.G[int(k)].distance(p)
        h = min(7.0, max(4.2, b.get("hauteur") or 5.0))
        r = np.asarray(g.minimum_rotated_rectangle.exterior.coords); r = sorted((math.dist(r[0], r[1]), math.dist(r[1], r[2])))
        if 35 < g.area < 1500 and (b.get("construction_legere") or b.get("nature") == "Construction légère") and d < 45 and (d < 1 or r[1] < 45 and r[1] < 7 * r[0]):   # un porche long et étroit est celui du magasin
            L.append((d + 6, 1, g, h, int(k)))
        elif 40 < g.area < 900 and d < 3 and not B.loge(int(k)) and (b.get("hauteur") or 5) < 9:
            L.append((d + 20, 2, g, h, int(k)))
    if m.get("_canopee"):
        c = [float(v) for v in m["_canopee"]]; q = Point(c[:2])
        return c, next((v[4] for v in L if v[4] is not None and v[2].contains(q)), None)
    if not L:
        return None, None
    _, _, g, h, i = min(L, key=lambda q: q[:2])
    r = np.asarray(g.minimum_rotated_rectangle.exterior.coords)
    a, b = r[1] - r[0], r[2] - r[1]
    if math.hypot(*b) > math.hypot(*a):
        a, b = b, a
    c = r[:4].mean(0)
    return [round(float(c[0]), 2), round(float(c[1]), 2), round(math.atan2(a[1], a[0]), 3), round(math.hypot(*a), 1), round(math.hypot(*b), 1), round(float(h), 1)], i


def stations(R, B, toits):
    """Auvent de chaque station ; une station dessinée deux fois n'en fait qu'une ; un magasin de la même enseigne posé sur l'auvent est cette station, pas un magasin."""
    S = [m for m in R if m["nature"] == "station"]
    for m in S:
        m["_can"], m["_auvent"] = canopee(m, B, toits)
    otes = set()
    for m in sorted(S, key=lambda m: (m["_can"] is None, not m["enseigne"], not m["carb"], m["id"])):
        if m["id"] not in otes:
            otes |= {q["id"] for q in S if q is not m and q["id"] not in otes and math.hypot(q["x"] - m["x"], q["y"] - m["y"]) < 45 and (q["enseigne"] == m["enseigne"] or not q["enseigne"])}
    A = {m["_auvent"]: m for m in S if m["_auvent"] is not None and m["id"] not in otes}
    for m in R:
        if m["nature"] != "station" and m["_b"] in A:
            if m["enseigne"] == A[m["_b"]]["enseigne"]:
                otes.add(m["id"])
            else:
                m["forme"], m["_groupe"], m["entree"], m["sur"], m["_b"] = "pied", set(), None, None, None
                m.pop("_front", None)
    print("  stations :", len(S), "; doubles et magasins qui étaient l'auvent :", sorted(otes), flush=True)
    return [m for m in R if m["id"] not in otes]


def corrige(M):
    """Corrections relevées à l'oeil : { id OpenStreetMap : { champ : valeur, retire : true, cap : degrés de la façade d'entrée } }."""
    f = os.path.join(D66, "magasins_corrections.json")
    J = json.load(open(f, encoding="utf-8")) if os.path.exists(f) else {}
    C = J.get("corrections", {})
    for q in J.get("stations", []):                                # stations officielles absentes d'OpenStreetMap
        if all(m["nature"] != "station" or math.hypot(m["x"] - q["x"], m["y"] - q["y"]) > 60 for m in M):
            M.append(dict(id=q["id"], enseigne=q["enseigne"] or None, nom=q["nom"], x=q["x"], y=q["y"], genre="station", nature="station", sur=True, marque="", carb=[], g=None, _canopee=q["canopee"]))
    for m in list(M):
        c = C.get(m["id"])
        if c and c.get("retire"):
            M.remove(m)
        elif c:
            m.update({k: v for k, v in c.items() if k in ("enseigne", "nom", "genre", "x", "y")})
            m["_cap"], m["_entree"], m["_canopee"] = c.get("cap"), c.get("entree"), c.get("canopee")
    return M


def vraie_boite(m, b):
    """Un commerce sans grande enseigne ne prend l'allure d'un magasin que dans un vrai bâtiment commercial : ni cave coopérative, ni domaine, ni restaurant de village, ni chalet. Les autres gardent leur bâtiment et leur enseigne de rue."""
    if m["enseigne"] or m["nature"] != "magasin" or m["forme"] not in ("boite", "cellule") or not b:
        return True
    if m["genre"] in ("wine", "alcohol", "farm", "winery") and m["forme"] == "boite" or re.search(r"coop|\bcaves? d|\bcellier|vigneron|vignoble|ch[aâ]teau|domaine|\bmas\b|\bsica\b|producteur", m["nom"], re.I) and m["genre"] in ("wine", "alcohol", "farm", "greengrocer", "cheese", "restaurant"):
        return False
    if MARQUES.search(m["nom"]):
        return True
    if b.get("nature") == "Industriel, agricole ou commercial":
        return m["genre"] not in ("restaurant", "cafe", "bar") or (b.get("hauteur") or 5) < 9
    if (b.get("hauteur") or 5) > 9 or not m["entree"] or m["sur"] == "libre":
        return False
    return m["genre"] not in ("restaurant", "cafe", "bar", "hairdresser", "beauty", "laundry") or m["forme"] == "cellule" and m["sur"] in ("parking", "main", "porte")


def main():
    sortie = compresse("magasins.json")
    t0 = time.time()
    if not DONNE and os.path.exists(sortie):
        try:
            if json.load(open(sortie)).get("version") == VERSION:
                return
        except Exception:
            pass
    O = osm()
    M = corrige(magasins(O))
    B = Bati(batiments([(m["x"], m["y"]) for m in M]))
    PK = parkings(); TP = STRtree([q[0] for q in PK]) if PK else None
    AL = allees(O); TA = STRtree(AL) if AL else None
    RU = [(h, LineString(l)) for h, l in routes_l93(("trunk", "primary", "secondary", "tertiary", "unclassified", "residential", "living_street"))]
    TR = STRtree([q[1] for q in RU]) if RU else None
    SE = [LineString(l) for _, l in routes_l93(("service",))]
    TS = STRtree(SE) if SE else None
    TO = [surface(o) for o in O if o["g"] in ("toit", "bati") and "s" in o and (o["t"].get("building") in ("roof", "carport") or o["t"].get("man_made") == "canopy")]
    toits = (STRtree(TO), TO)
    portes = [(o["p"][0], o["p"][1], 0 if o["t"].get("entrance") == "main" else 1) for o in O if o["g"] == "entree"]
    TE = STRtree([Point(p[:2]) for p in portes]) if portes else None
    totems = [(*o["p"], o["t"]) for o in O if o["g"] == "totem" and o["t"].get("advertising") == "totem"]
    officielles = carburants()
    R = []
    for m in M:
        i = B.rattache(m); b = B.B[i] if i is not None else {}
        a = B.G[i].area if i is not None else 0.0
        commercial = i is not None and not B.loge(i) and (b.get("nature") == "Industriel, agricole ou commercial" or b.get("usage_1") in ("Commercial et services", "Industriel") or a > 300)
        if not m["sur"] and not (commercial and a > 180):
            continue                                               # boutique de rue : elle garde son enseigne de rue (decor_commerces)
        m["_b"], m["_groupe"] = i, set()
        m["forme"] = "station" if m["nature"] == "station" else "pied" if i is None or B.en_ville(i) or (a < 160 and not (commercial or m["g"] is not None and m["g"].area > 120)) else "boite"
        m["entree"], m["sur"], m["second"], m["parking"], m["acces"] = None, None, 0.0, None, None
        if i is not None and m["nature"] != "station":
            pris = B.ensemble(i) if m["forme"] == "boite" else {i}
            m["_groupe"] = pris
            g = B.contour(pris) if m["forme"] == "boite" else B.G[i]
            ks = [int(k) for k in TP.query(g.buffer(60)) if PK[int(k)][0].distance(g) < 60] if TP is not None else []
            al = [AL[int(k)] for k in TA.query(g.buffer(60))] if TA is not None else []
            pk = shapely.unary_union([PK[k][0] for k in ks] + al) if ks or al else None
            ru = [RU[int(k)][1] for k in TR.query(g.buffer(60))] if TR is not None else []
            se = [SE[int(k)] for k in TS.query(g.buffer(60))] if TS is not None else []
            pe = [portes[int(k)] for k in TE.query(Point(m["x"], m["y"]).buffer(60), predicate="intersects")] if TE is not None else []
            if m["forme"] == "boite" or pk is not None and m["enseigne"]:
                if m.get("_entree"):
                    m["entree"], m["sur"] = [float(v) for v in m["_entree"]], "main"
                else:
                    c = trouve_entree(B, pris, pk, pe if m["enseigne"] else [], m["x"], m["y"], shapely.unary_union(ru) if ru else None, m.get("_cap"), shapely.unary_union(se) if se else None)
                    if c and (m["forme"] == "boite" or c[2] in ("parking", "main", "porte")):
                        m["_front"], m["sur"], m["second"] = c[:2], c[2], round(c[3], 2)
            m["_ks"] = ks
        R.append(m)
    R = stations(R, B, toits)
    aire = lambda i: B.G[i].area
    centres(R, B); partage(R, aire)
    n = len(R)
    R = [m for m in R if vraie_boite(m, B.B[m["_b"]] if m["_b"] is not None else None)]
    print("  commerces laissés à leur enseigne de rue (cave, domaine, restaurant ou boutique hors d'un bâtiment commercial) :", n - len(R), flush=True)
    for m in R:
        if m.get("_ks"):
            q = Point((m["entree"][0] + m["entree"][2]) / 2, (m["entree"][1] + m["entree"][3]) / 2) if m["entree"] else Point(m["x"], m["y"])
            m["_pk"] = min(m["_ks"], key=lambda k: PK[k][0].distance(q) - 0.004 * min(PK[k][0].area, 6000)); m["parking"] = PK[m["_pk"]][1]
    # annexes : chaque bâtiment collé va au magasin de son groupe dont le bâtiment est le plus proche ; un bâtiment déjà occupé par un autre reste à lui
    occupe = {m["_b"] for m in R if m["_b"] is not None and m["forme"] != "galerie"}   # une boutique de galerie n'a pas de façade : son bâtiment est habillé comme le magasin
    a_qui = {}
    for m in R:
        for k in m["_groupe"] - occupe:
            d = (B.G[k].distance(B.G[m["_b"]]), m["entree"] is None, -aire(m["_b"]), m["id"])
            if k not in a_qui or d < a_qui[k][0]:
                a_qui[k] = (d, m["id"])
    F = []
    tous = [(m["x"], m["y"], m["enseigne"]) for m in R if m["enseigne"] and m["nature"] != "drive" or m["nature"] == "station"]
    pres = lambda q, e: min((math.hypot(q[0] - x, q[1] - y) for x, y, w in tous if w is None or w != e), default=99)     # un totem est à qui en est le plus près (sa propre station ne compte pas), pas au magasin d'en face
    for m in R:
        i = m["_b"]
        f = {k: m[k] for k in ("id", "enseigne", "nom", "genre", "nature", "forme")}
        f["x"], f["y"] = round(m["x"], 1), round(m["y"], 1)
        f["batiments"] = [] if i is None else [B.B[i]["id"], *sorted(B.B[k]["id"] for k, v in a_qui.items() if v[1] == m["id"])]
        if m["entree"] and i is not None:                           # le mur d'entrée peut être celui d'un sas, d'un auvent ou d'un voisin du même ensemble : ce bâtiment est cité aussi
            u, v = np.array(m["entree"][:2]), np.array(m["entree"][2:])
            for q in (0.5, 0.25, 0.75):
                p = Point(*(u + (v - u) * q))
                k = min((int(k) for k in B.T.query(p.buffer(1.5)) if not B.loge(int(k))), key=lambda k: B.G[k].exterior.distance(p), default=None)
                if k is not None and B.G[k].exterior.distance(p) < 1.5 and B.B[k]["id"] not in f["batiments"]:
                    f["batiments"].append(B.B[k]["id"])
        f["aire"], f["h"] = round(aire(i)) if i is not None else 0, (B.B[i].get("hauteur") if i is not None else None)
        f["entree"] = [round(float(v), 2) for v in m["entree"]] if m["entree"] else None
        f["sur"], f["second"], f["parking"] = m["sur"], m["second"], m["parking"]
        grand = m["enseigne"] and m["forme"] in ("boite", "cellule") or m["nature"] == "station"
        f["acces"] = acces(PK[m["_pk"]][0] if "_pk" in m else None, (TR, RU), (TS, SE), m["x"], m["y"]) if grand and TR is not None and TS is not None else None
        v = min(((d, q) for q in totems if (d := math.hypot(q[0] - m["x"], q[1] - m["y"])) <= max(60, 1.6 * pres(q, m["enseigne"]))), default=(1e9, None), key=lambda q: q[0])
        f["totem"] = [round(v[1][0], 1), round(v[1][1], 1), round(math.radians(90 - float(v[1][2]["direction"])), 3) if str(v[1][2].get("direction", "")).replace(".", "").isdigit() else None] if grand and v[0] < 160 else None
        if m["nature"] == "station":
            f["canopee"] = m["_can"]
            o = min(((math.hypot(q[0] - m["x"], q[1] - m["y"]), q[4]) for q in officielles), default=(1e9, []), key=lambda q: q[0])
            f["carburants"] = (o[1] if o[0] < 200 else []) or m["carb"]
        F.append(f)
    S = [m for m in F if m["nature"] == "station"]
    f = os.path.join(D66, "magasins_corrections.json")
    oubliees = [q for q in officielles if all(math.hypot(q[0] - m["x"], q[1] - m["y"]) > 200 for m in S)]
    F += json.load(open(f, encoding="utf-8")).get("ajouts", []) if os.path.exists(f) else []
    json.dump(dict(version=VERSION, magasins=F), open(sortie, "w"), ensure_ascii=False)
    P = lambda *a: print(*a, flush=True)
    P("magasins :", len(F), dict(collections.Counter(m["nature"] for m in F)), dict(collections.Counter(m["forme"] for m in F)), f"{os.path.getsize(sortie) // 1024} ko")
    G = [m for m in F if m["enseigne"] and m["nature"] == "magasin" and m["aire"] > 350]
    P("  grandes enseignes :", len(G), "; entrée décidée par", dict(collections.Counter(m["sur"] for m in G)), "; formes", dict(collections.Counter(m["forme"] for m in G)), "; entrée peu sûre (second côté à plus de la moitié) :", sum(m["second"] > 0.5 for m in G))
    P("  accès :", sum(bool(m["acces"]) for m in G), "; stations avec auvent relevé :", sum(bool(m.get("canopee")) for m in S), "sur", len(S), "; stations officielles sans station OpenStreetMap à 200 m :", [(q[2], q[3], round(q[0]), round(q[1])) for q in oubliees])
    P(f"  fini en {time.time() - t0:.0f} s")


def routes_l93(genres):
    """Rues OpenStreetMap de osm_routes.json (longitude, latitude), en Lambert-93."""
    f = DONNE.get("routes") or compresse("osm_routes.json")
    if not os.path.exists(f):
        return []
    global _routes
    if _routes is None:
        from pyproj import Transformer
        T = Transformer.from_crs(4326, 2154, always_xy=True)
        _routes = []
        for t, l in json.load(open(f)):
            if t.get("highway") in RANG or t.get("highway") == "service":
                P = np.asarray(l); X, Y = T.transform(P[:, 0], P[:, 1])
                if len(P) > 1:
                    _routes.append((t["highway"], np.column_stack([X, Y])))
    return [q for q in _routes if q[0] in genres]


_routes = None
if __name__ == "__main__":
    main()
