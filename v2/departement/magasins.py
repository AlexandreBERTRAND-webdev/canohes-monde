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
VERSION = 1                                                        # à augmenter quand la règle change : un fichier plus ancien est refait
VERSION_OSM = 1

ENSEIGNES = json.load(open(os.path.join(D66, "enseignes.json"), encoding="utf-8"))["enseignes"]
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
    return [(shapely.make_valid(shapely.force_2d(shape(q["geometry"]))), q["properties"]["id"]) for q in lis(f)["features"]] if os.path.exists(f) else []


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
        station = a == "fuel" or s == "fuel"                       # shop=gas veut dire « bouteilles de gaz »
        e = enseigne(t.get("name"), t.get("brand"), t.get("operator") if station else None)
        if e and (s in PAS_ICI or a in ("cafe", "restaurant") and e["genre"] not in ("restauration_rapide", "restaurant")):
            e = None                                               # l'agence de voyages ou l'optique d'une grande enseigne n'est pas la grande enseigne
        if s == "gas" and not e:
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

    def ensemble(s, i):
        """Le bâtiment et ceux qui le touchent sans logement (galerie, auvent, réserve) : la BD TOPO découpe un même magasin en plusieurs morceaux."""
        if i in s.groupes:
            return s.groupes[i]
        pris, file = {i}, [i]
        while file and len(pris) < 60:
            k0 = file.pop()
            for k in s.T.query(s.G[k0].buffer(0.6)):
                k = int(k)
                if k in pris or s.G[k].distance(s.G[k0]) > 0.6 or s.loge(k) or s.B[k].get("usage_1") in ("Religieux", "Sportif", "Annexe") and s.G[k].area > 60 or s.G[k].distance(s.G[i]) > 120:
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


def trouve_entree(B, pris, pk, portes, x, y, rues):
    """Mur d'entrée du groupe de bâtiments `pris` pour un magasin placé en (x, y). Rend (a, b, sur, second) ou None.
    1) une porte principale relevée par OpenStreetMap ; 2) le côté qui a devant lui le plus de parking (de 4 à 75 m, sans bâtiment entre les deux), les pans de même direction comptant ensemble ; 3) le côté de la rue."""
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
    R = []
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
            d = rues.distance(Point(*q))
            if d < 60:
                z = shapely.ops.nearest_points(Point(*q), rues)[1]
                v = np.array([z.x, z.y]) - q
                c = float(v @ n) / (math.hypot(*v) + 1e-6)
                r = max(0.0, c) * min(l, 40) / (d + 8) if not LineString([q, z]).intersects(voisins) and not LineString([q, z]).intersects(g) else 0.0
        R.append((s, r, m, n, l, a, b))
    memes = lambda n: [k for k, q in enumerate(R) if float(q[3] @ n) > 0.94]
    note = np.array([sum(R[k][0] for k in memes(q[3])) for q in R])
    porte = None
    for e in portes:                                               # porte principale relevée sur le contour
        d, k = min((LineString([q[5], q[6]]).distance(Point(*e[:2])), k) for k, q in enumerate(R))
        if d < 3 and (porte is None or e[2] < porte[0]):
            porte = (e[2], k)
    second = 0.0
    if porte is not None:
        k, sur = porte[1], "porte"
    elif note.max() > 25:
        k, sur = max(range(len(R)), key=lambda k: (round(note[k]), R[k][0])), "parking"
        autres = [note[j] for j in range(len(R)) if float(R[j][3] @ R[k][3]) < 0.94]
        second = float(max(autres, default=0) / note[k])
    elif max(q[1] for q in R) > 0:
        k, sur = max(range(len(R)), key=lambda k: R[k][1]), "rue"
    else:
        return None
    # le magasin n'occupe qu'une partie d'un long bâtiment découpé : de ce côté, le pan le plus proche de lui, à longueur suffisante
    n = R[k][3]
    I = [j for j in memes(n) if j == k or (R[j][0] > 0.08 * note[k] if sur == "parking" else R[j][4] > 6)]
    if sur != "porte":
        k = min(I, key=lambda j: LineString([R[j][5], R[j][6]]).distance(Point(x, y)) - 0.35 * min(R[j][4], 60))
    a, b = R[k][5], R[k][6]
    # les pans alignés (décrochement de moins de 1,5 m) font un seul mur
    u = (b - a) / math.hypot(*(b - a)); s0, s1 = 0.0, float((b - a) @ u)
    for _ in range(3):
        for j in I:
            q0, q1 = float((R[j][5] - a) @ u), float((R[j][6] - a) @ u)
            if abs(float((R[j][2] - a) @ n)) < 1.5 and q0 < s1 + 1 and q1 > s0 - 1:
                s0, s1 = min(s0, q0), max(s1, q1)
    return a + u * s0, a + u * s1, sur, second


def partage(M):
    """Plusieurs magasins sur le même mur : chacun a sa part, coupée au milieu entre deux voisins."""
    for m in M:
        m["_mur"] = None
    F = [m for m in M if m.get("entree")]
    for m in F:
        if m["_mur"] or m["entree"] is None:
            continue
        a, b = np.array(m["entree"][:2]), np.array(m["entree"][2:]); l = math.hypot(*(b - a)); u = (b - a) / l; n = np.array([u[1], -u[0]])
        G = []
        for q in F:
            if q["_mur"] or q["entree"] is None:
                continue
            c, d = np.array(q["entree"][:2]), np.array(q["entree"][2:])
            v = (d - c) / math.hypot(*(d - c))
            s0, s1 = float((c - a) @ u), float((d - a) @ u)
            if float(v @ u) > 0.98 and abs(float((c - a) @ n)) < 2 and min(l, s1) - max(0, s0) > 0.5 * min(l, s1 - s0) and q["_groupe"] & m["_groupe"]:
                G.append((float((np.array([q["x"], q["y"]]) - a) @ u), q, s0, s1))
        if len(G) < 2:
            m["_mur"] = True
            continue
        s0, s1 = min(g[2] for g in G), max(g[3] for g in G)
        G.sort(key=lambda g: g[0])
        # à moins de 3,5 m l'un de l'autre, un seul a la façade : l'enseigne connue, puis la plus grande, l'autre est derrière
        T = []
        for g in G:
            if T and g[0] - T[-1][0] < 3.5:
                p, r = T[-1][1], g[1]
                garde, retire = (T[-1], g) if (bool(p["enseigne"]), p["g"] is not None) >= (bool(r["enseigne"]), r["g"] is not None) else (g, T[-1])
                retire[1]["entree"], retire[1]["forme"], retire[1]["_mur"] = None, "galerie", True
                T[-1] = garde
            else:
                T.append(g)
        C = [min(max(g[0], s0 + 1.7), s1 - 1.7) for g in T]
        # une surface OpenStreetMap donne la vraie largeur du magasin ; sinon milieu entre voisins
        E = []
        for (s, q, *_), c in zip(T, C):
            if q["g"] is not None:
                X = (np.asarray(q["g"].exterior.coords if q["g"].geom_type == "Polygon" else q["g"].convex_hull.exterior.coords) - a) @ u
                E.append((max(s0, float(X.min())), min(s1, float(X.max()))))
            else:
                E.append(None)
        for i, (g, c) in enumerate(zip(T, C)):
            q = g[1]
            g0 = s0 if i == 0 else (E[i - 1][1] if E[i - 1] and E[i - 1][1] < c - 2 else (C[i - 1] + c) / 2)
            g1 = s1 if i == len(T) - 1 else (E[i + 1][0] if E[i + 1] and E[i + 1][0] > c + 2 else (C[i + 1] + c) / 2)
            if E[i] and E[i][1] - E[i][0] > 3:
                g0, g1 = max(g0, E[i][0]), min(g1, E[i][1])
            else:                                                  # une petite boutique au bout d'un long mur n'en prend pas toute la longueur
                w = 45 if q["enseigne"] and q["genre"] not in PETITS + ("restauration_rapide",) else 24
                g0, g1 = max(g0, c - w), min(g1, c + w)
            if g1 - g0 < 3:
                q["entree"], q["forme"] = None, "galerie"
            else:
                p0, p1 = a + u * g0, a + u * g1
                q["entree"] = [*p0, *p1]
                q["forme"] = "cellule" if q["forme"] == "boite" else q["forme"]
            q["_mur"] = True


def centres(M, B):
    """Boutiques d'une galerie marchande : loin des murs, dans le même groupe de bâtiments qu'un hypermarché ou un centre commercial. Elles restent connues, sans façade dehors."""
    G = collections.defaultdict(list)
    for m in M:
        if m["_groupe"]:
            G[min(m["_groupe"])].append(m)
    for L in G.values():
        if len(L) < 6 or not any(m["genre"] == "mall" or m["_b"] is not None and m["genre"] == "supermarche" and B.G[m["_b"]].area > 2500 for m in L):
            continue
        for m in L:
            if m["genre"] in ("mall", "supermarche") or m["nature"] == "station" or not m.get("entree"):
                continue
            d = LineString([m["entree"][:2], m["entree"][2:]]).distance(Point(m["x"], m["y"]))
            if d > 9 and not (m["g"] is not None and m["g"].area > 700):
                m["entree"], m["forme"] = None, "galerie"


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
    V = [(R[int(i)][1].distance(zone) + 6 * RANG[R[int(i)][0]], int(i)) for i in T.query(zone.buffer(35))]
    if not V:
        return None
    l = R[min(V)[1]][1]
    if l.distance(zone) > 35:
        return None
    p = shapely.ops.nearest_points(l, zone)[0]; s = l.project(p); a, b = l.interpolate(max(0, s - 3)), l.interpolate(min(l.length, s + 3))
    return [round(p.x, 1), round(p.y, 1), round(math.atan2(b.y - a.y, b.x - a.x), 3)]


def canopee(m, B, toits):
    """Auvent d'une station : toit OpenStreetMap ou construction légère de la BD TOPO, au plus près des pompes."""
    p = Point(m["x"], m["y"]); L = []
    for k in toits[0].query(p.buffer(45)) if toits[1] else ():
        g = toits[1][int(k)]
        if 35 < g.area < 1500:
            L.append((g.distance(p), 0, g, 5.0))
    for k in B.T.query(p.buffer(45)):
        g, b = B.G[int(k)], B.B[int(k)]
        if 35 < g.area < 1500 and (b.get("construction_legere") or b.get("nature") == "Construction légère") and g.distance(p) < 45:
            L.append((g.distance(p) + 6, 1, g, min(7.0, max(4.2, b.get("hauteur") or 5.0))))
    if not L:
        return None
    _, _, g, h = min(L, key=lambda q: q[:2])
    r = np.asarray(g.minimum_rotated_rectangle.exterior.coords)
    a, b = r[1] - r[0], r[2] - r[1]
    if math.hypot(*b) > math.hypot(*a):
        a, b = b, a
    c = r[:4].mean(0)
    return [round(float(c[0]), 2), round(float(c[1]), 2), round(math.atan2(a[1], a[0]), 3), round(math.hypot(*a), 1), round(math.hypot(*b), 1), round(float(h), 1)]


def corrige(M):
    """Corrections relevées à l'oeil : { id OpenStreetMap : { champ : valeur, retire : true, cap : degrés de la façade d'entrée } }."""
    f = os.path.join(D66, "magasins_corrections.json")
    C = json.load(open(f, encoding="utf-8"))["corrections"] if os.path.exists(f) else {}
    for m in list(M):
        c = C.get(m["id"])
        if c and c.get("retire"):
            M.remove(m)
        elif c:
            m.update({k: v for k, v in c.items() if k in ("enseigne", "nom", "genre", "x", "y")})
            m["_cap"] = c.get("cap"); m["_entree"] = c.get("entree")
    return M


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
        aire = B.G[i].area if i is not None else 0.0
        commercial = i is not None and not B.loge(i) and (b.get("nature") == "Industriel, agricole ou commercial" or b.get("usage_1") in ("Commercial et services", "Industriel") or aire > 300)
        if not m["sur"] and not (commercial and aire > 180):
            continue                                               # boutique de rue : elle garde son enseigne de rue (decor_commerces)
        m["_b"], m["_groupe"] = i, set()
        m["forme"] = "station" if m["nature"] == "station" else "pied" if i is None or B.loge(i) or (aire < 160 and not (commercial or m["g"] is not None and m["g"].area > 120)) else "boite"
        m["entree"], m["sur"], m["second"], m["parking"], m["acces"] = None, None, 0.0, None, None
        if i is not None and m["nature"] != "station":
            pris = B.ensemble(i) if m["forme"] == "boite" else {i}
            m["_groupe"] = pris
            g = B.contour(pris) if m["forme"] == "boite" else B.G[i]
            ks = [int(k) for k in TP.query(g.buffer(60)) if PK[int(k)][0].distance(g) < 60] if TP is not None else []
            pk = shapely.unary_union([PK[k][0] for k in ks]) if ks else None
            ru = [RU[int(k)][1] for k in TR.query(g.buffer(60))] if TR is not None else []
            pe = [portes[int(k)] for k in TE.query(Point(m["x"], m["y"]).buffer(60), predicate="intersects")] if TE is not None else []
            if m["forme"] == "boite" or pk is not None and m["enseigne"]:
                if m.get("_entree"):
                    m["entree"], m["sur"] = [float(v) for v in m["_entree"]], "main"
                else:
                    c = None
                    if m.get("_cap") is not None:                  # direction relevée à l'oeil : le mur de ce côté le plus proche du magasin
                        n = np.array([math.cos(math.radians(m["_cap"])), math.sin(math.radians(m["_cap"]))])
                        P = [p for p in pans(g) if float(p[1] @ n) > 0.8]
                        if P:
                            p = min(P, key=lambda p: LineString([p[3], p[4]]).distance(Point(m["x"], m["y"])) - 0.35 * min(p[2], 60))
                            c = (p[3], p[4], "main", 0.0)
                    c = c or trouve_entree(B, pris, pk, pe if m["enseigne"] else [], m["x"], m["y"], shapely.unary_union(ru) if ru else None)
                    if c and (m["forme"] == "boite" or c[2] in ("parking", "main")):
                        m["entree"], m["sur"], m["second"] = [*c[0], *c[1]], c[2], round(c[3], 2)
            if ks:
                q = Point((m["entree"][0] + m["entree"][2]) / 2, (m["entree"][1] + m["entree"][3]) / 2) if m["entree"] else Point(m["x"], m["y"])
                m["_pk"] = min(ks, key=lambda k: PK[k][0].distance(q) - 0.004 * min(PK[k][0].area, 6000)); m["parking"] = PK[m["_pk"]][1]
        R.append(m)
    centres(R, B); partage(R)
    aire = lambda i: B.G[i].area
    # annexes : chaque bâtiment collé va au magasin de son groupe dont le bâtiment est le plus proche ; un bâtiment déjà occupé par un autre reste à lui
    occupe = {m["_b"] for m in R if m["_b"] is not None}
    a_qui = {}
    for m in R:
        for k in m["_groupe"] - occupe:
            d = (B.G[k].distance(B.G[m["_b"]]), m["entree"] is None, -aire(m["_b"]), m["id"])
            if k not in a_qui or d < a_qui[k][0]:
                a_qui[k] = (d, m["id"])
    F = []
    for m in R:
        i = m["_b"]
        f = {k: m[k] for k in ("id", "enseigne", "nom", "genre", "nature", "forme")}
        f["x"], f["y"] = round(m["x"], 1), round(m["y"], 1)
        f["batiments"] = [] if i is None else [B.B[i]["id"], *sorted(B.B[k]["id"] for k, v in a_qui.items() if v[1] == m["id"])]
        f["aire"], f["h"] = round(aire(i)) if i is not None else 0, (B.B[i].get("hauteur") if i is not None else None)
        f["entree"] = [round(float(v), 2) for v in m["entree"]] if m["entree"] else None
        f["sur"], f["second"], f["parking"] = m["sur"], m["second"], m["parking"]
        grand = m["enseigne"] and m["forme"] in ("boite", "cellule") or m["nature"] == "station"
        f["acces"] = acces(PK[m["_pk"]][0] if "_pk" in m else None, (TR, RU), (TS, SE), m["x"], m["y"]) if grand and TR is not None and TS is not None else None
        v = min(((math.hypot(q[0] - m["x"], q[1] - m["y"]), q) for q in totems), default=(1e9, None), key=lambda q: q[0])
        f["totem"] = [round(v[1][0], 1), round(v[1][1], 1), round(math.radians(90 - float(v[1][2]["direction"])), 3) if str(v[1][2].get("direction", "")).replace(".", "").isdigit() else None] if grand and v[0] < 160 else None
        if m["nature"] == "station":
            f["canopee"] = canopee(m, B, toits)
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
