"""Grandes enseignes du 66 : liste nettoyée, bâtiment rattaché, façade d'entrée, parkings, et ce que le jeu en ligne en montre.
Usage : python v2/essais/mesures/magasins_croise.py <inventaire (magasins_inventaire.py)> <jeu (magasins_jeu.mjs)> <communs> <sortie> [--blocs : écrit seulement la liste des blocs utiles]
Rend magasins.json (une fiche par magasin) et un résumé chiffré."""
import collections, gzip, json, math, os, re, sys
import numpy as np
import shapely
from shapely.geometry import MultiPolygon, Point, Polygon, shape
from shapely.strtree import STRtree

ICI = os.path.dirname(os.path.abspath(__file__)); V2 = os.path.dirname(os.path.dirname(ICI))
INV, JEU, COM, S = sys.argv[1:5]
E = json.load(open(os.path.join(V2, "generateur", "donnees66", "enseignes.json"), encoding="utf-8"))["enseignes"]
for e in E:
    e["re"] = re.compile(e["motif"], re.I)
GRAND = {"supermarche", "bricolage", "materiaux", "jardinerie", "meubles", "electromenager", "sport", "bazar", "gros", "vetements", "surgeles", "auto", "restauration_rapide", "superette", "station", "boulangerie"}
gz = lambda n: json.load(gzip.open(os.path.join(INV, n), "rt", encoding="utf-8")) if os.path.exists(os.path.join(INV, n)) else []


def enseigne(*noms):
    for n in noms:
        for e in E if n else ():
            if e["re"].search(n.strip()):
                return e
    return None


def surface(o):
    P = [Polygon(r).buffer(0) for r in o["s"] if len(r) > 3]
    g = shapely.unary_union(P)
    for r in o.get("i", []):
        g = g.difference(Polygon(r).buffer(0))
    return g


OSM = gz("osm.json.gz")
B = gz("batiments.json.gz")
GB = [shapely.make_valid(shapely.force_2d(shape(b["g"]))) for b in B]
TB = STRtree(GB)


def magasins():
    L = []
    for o in OSM:
        if o["g"] != "magasin":
            continue
        t = o["t"]; s, a = t.get("shop", ""), t.get("amenity", "")
        e = enseigne(t.get("name"), t.get("brand"), t.get("operator") if a == "fuel" else None)
        station = a == "fuel" or s == "fuel"                      # shop=gas veut dire « bouteilles de gaz »
        if not e and not (station or s in ("supermarket", "doityourself", "garden_centre", "furniture", "wholesale", "department_store", "mall")):
            continue
        if s in ("travel_agency", "optician", "copyshop", "ticket", "books", "alcohol", "hairdresser", "florist") and e:
            continue
        nature = "station" if station else "drive" if re.search("drive", t.get("name", ""), re.I) or s == "outpost" else "magasin"
        L.append(dict(osm=o["id"], maj=o.get("v"), x=o["p"][0], y=o["p"][1], enseigne=e["id"] if e else None, genre="station" if station else e["genre"] if e else s, nature=nature, nom=t.get("name") or t.get("brand") or "", shop=s, g=surface(o) if "s" in o else None))
    L.sort(key=lambda m: (m["g"] is None, -(m["g"].area if m["g"] is not None else 0)))
    R = []
    for m in L:                                                  # le même magasin saisi deux fois : un point et une surface
        if any(r["nature"] == m["nature"] and r["enseigne"] == m["enseigne"] and m["enseigne"] and math.hypot(r["x"] - m["x"], r["y"] - m["y"]) < (45 if m["nature"] == "station" else 90) for r in R):
            continue
        R.append(m)
    return R


def rattache(m):
    """Bâtiment BD TOPO du magasin : celui qui recouvre le mieux la surface OpenStreetMap, sinon celui qui contient le point, sinon le plus proche à 20 m."""
    if m["g"] is not None and m["g"].area > 40:
        I = [(GB[i].intersection(m["g"]).area, i) for i in TB.query(m["g"])]
        I = [q for q in I if q[0] > 0.2 * min(m["g"].area, GB[q[1]].area)]
        if I:
            i = max(I)[1]
            return i, "surface", 0.0
    p = Point(m["x"], m["y"])
    c = [i for i in TB.query(p) if GB[i].contains(p)]
    if c:
        return max(c, key=lambda i: GB[i].area), "dedans", 0.0
    i = int(TB.nearest(p)); d = GB[i].distance(p)
    return (i, "proche", round(d, 1)) if d < 20 else (None, "aucun", round(d, 1))


def parkings():
    L = []
    for o in OSM:
        if o["g"] == "parking" and "s" in o and o["t"].get("amenity") == "parking" and o["t"].get("parking") not in ("underground", "multi-storey", "rooftop"):
            L.append((surface(o), "osm", o["t"]))
    f = os.path.join(COM, "equipement_de_transport.geojson")
    if os.path.exists(f):
        for q in json.load(open(f))["features"]:
            if q["properties"].get("nature") == "Parking" and q["geometry"]["type"].endswith("Polygon") and "souterrain" not in str(q["properties"].get("nature_detaillee")):
                L.append((shapely.make_valid(shapely.force_2d(shape(q["geometry"]))), "bdtopo", {}))
    return [q for q in L if q[0].area > 25]


PK = parkings(); TP = STRtree([q[0] for q in PK])


def facades(g):
    """Pans de mur d'un bâtiment d'au moins 6 m : (milieu, normale sortante, longueur)."""
    p = max(g.geoms, key=lambda q: q.area) if hasattr(g, "geoms") else g
    p = shapely.orient_polygons(Polygon(p.exterior)).simplify(1.2) if hasattr(shapely, "orient_polygons") else shapely.geometry.polygon.orient(Polygon(p.exterior)).simplify(1.2)
    C = np.asarray(shapely.geometry.polygon.orient(p).exterior.coords)
    for a, b in zip(C, C[1:]):
        l = math.hypot(*(b - a))
        if l >= 6:
            yield (a + b) / 2, np.array([b[1] - a[1], a[0] - b[0]]) / l, l, a, b


def ensemble(i):
    """Le bâtiment et ceux qui le touchent (galerie marchande, auvent, réserve) : la BD TOPO découpe un même magasin en plusieurs morceaux."""
    pris, file = {i}, [i]
    while file and len(pris) < 40:
        g = GB[file.pop()]
        for k in TB.query(g.buffer(0.6)):
            if k not in pris and GB[k].distance(g) < 0.6 and B[k].get("usage_1") != "Résidentiel" and GB[k].distance(GB[i]) < 120:
                pris.add(int(k)); file.append(int(k))
    return pris


def entree(i, pk, x, y):
    """Façade d'entrée supposée : le côté du bâtiment qui a devant lui le plus de parking (de 4 à 75 m), sans autre bâtiment entre les deux. Les pans de même direction (à 20 degrés) comptent ensemble."""
    if pk is None or pk.is_empty:
        return None
    pris = ensemble(i)
    g = shapely.unary_union([GB[k].buffer(0.4) for k in pris]).buffer(-0.4)
    g = max(g.geoms, key=lambda q: q.area) if hasattr(g, "geoms") else g
    ks = [k for k in TB.query(g.buffer(80)) if k not in pris and GB[k].distance(g) < 80]
    voisins = shapely.unary_union([GB[k] for k in ks]) if ks else Polygon()
    shapely.prepare(pk); shapely.prepare(voisins); R = []
    for m, n, l, a, b in facades(g):
        s, N = 0, max(3, int(l / 5))
        for k in np.linspace(0.08, 0.92, N):
            for d in range(4, 76, 4):
                q = a + (b - a) * k + n * d
                if shapely.contains_xy(voisins, *q) or g.contains(Point(*q)):
                    break
                s += shapely.contains_xy(pk, *q) * l / N
        R.append((s, m, n, l))
    if not R or max(r[0] for r in R) <= 0:
        return None
    note = [sum(r[0] for r in R if float(r[2] @ q[2]) > 0.94) for q in R]
    k = max(range(len(R)), key=lambda k: (round(note[k]), R[k][0]))
    # le magasin n'occupe qu'une partie d'une galerie : on garde, de ce côté, le pan le plus proche de lui
    s, m, n, l = min((r for r in R if float(r[2] @ R[k][2]) > 0.94 and r[0] > 0.12 * note[k]), key=lambda r: math.hypot(*(r[1] - (x, y))) - 0.4 * r[3])
    autres = [note[j] for j in range(len(R)) if float(R[j][2] @ n) < 0.94]
    return dict(x=round(float(m[0]), 1), y=round(float(m[1]), 1), cap=round(math.atan2(n[1], n[0]), 3), l=round(l, 1), score=round(note[k]), second=round(max(autres)) if autres else 0)


M = magasins()
print(len(M), "magasins et stations après regroupement ;", len(PK), "parkings connus :", dict(collections.Counter(q[1] for q in PK)), "surface", round(sum(q[0].area for q in PK) / 1e4), "ha", flush=True)
blocs = sorted({f"{int(m['x'] // 2000)}_{int(m['y'] // 2000)}" for m in M})
if "--blocs" in sys.argv:
    open(os.path.join(S, "blocs.txt"), "w").write(" ".join(blocs)); print(len(blocs), "blocs"); sys.exit()

SIR, ATP = gz("sirene.json.gz"), json.load(open(os.path.join(INV, "atp.json"))) if os.path.exists(os.path.join(INV, "atp.json")) else []
XS = np.array([[q["x"], q["y"]] for q in SIR]).reshape(-1, 2); XA = np.array([[q["x"], q["y"]] for q in ATP]).reshape(-1, 2)
for q in ATP:
    q["e"] = enseigne(q.get("brand"), q.get("name"))
for q in SIR:
    q["e"] = enseigne(*(q["enseignes"] or []), q.get("nom"))
CAR = json.load(open(os.path.join(INV, "carburants.json"))) if os.path.exists(os.path.join(INV, "carburants.json")) else []
jeux = {}


def jeu(b):
    if b not in jeux:
        f = os.path.join(JEU, b + ".json")
        jeux[b] = (json.load(open(f)), np.fromfile(os.path.join(JEU, b + ".sol"), np.uint8).reshape(1000, 1000)) if os.path.exists(f) else None
    return jeux[b]


from PIL import Image, ImageDraw  # noqa: E402


def sols(g, b):
    """Nature du sol dessinée par le jeu dans une surface : part de chaque code."""
    q = jeu(b)
    if q is None or g.is_empty:
        return {}
    X, Y = [int(v) * 2000 for v in b.split("_")]
    im = Image.new("L", (1000, 1000)); d = ImageDraw.Draw(im)
    for p in (g.geoms if hasattr(g, "geoms") else [g]):
        if p.geom_type == "Polygon":
            d.polygon([((x - X) / 2, (Y + 2000 - y) / 2) for x, y in p.exterior.coords], fill=1)
    v = q[1][np.asarray(im) > 0]
    return {int(k): round(float(n) / len(v), 3) for k, n in zip(*np.unique(v, return_counts=True))} if len(v) else {}


R = []
for m in M:
    i, mode, d = rattache(m)
    b = f"{int(m['x'] // 2000)}_{int(m['y'] // 2000)}"
    f = {k: v for k, v in m.items() if k != "g"}; f["bloc"] = b
    f["surface_osm"] = round(m["g"].area) if m["g"] is not None else None
    f["rattachement"] = dict(mode=mode, d=d)
    if i is not None:
        q = B[i]
        f["batiment"] = dict(id=q["id"], aire=round(GB[i].area), h=q.get("hauteur"), nature=q.get("nature"), usage=q.get("usage_1"), date=(q.get("date_d_apparition") or "")[:4] or None, toit=q.get("materiaux_de_la_toiture"), murs=q.get("materiaux_des_murs"), etages=q.get("nombre_d_etages"))
        g = GB[i]
        ks = [k for k in TP.query(g.buffer(60)) if PK[k][0].distance(g) < 60]
        pk = shapely.unary_union([PK[k][0] for k in ks]) if ks else None
        f["parking"] = dict(n=len(ks), aire=round(pk.area) if pk is not None else 0, osm=sum(PK[k][1] == "osm" for k in ks), bdtopo=sum(PK[k][1] == "bdtopo" for k in ks), capacite=[PK[k][2].get("capacity") for k in ks if PK[k][2].get("capacity")])
        f["entree"] = entree(i, pk, m["x"], m["y"])
        if pk is not None:
            f["sol_parking"] = sols(pk.difference(g), b)
    if len(XA) and m["enseigne"]:
        dd = np.hypot(*(XA - (m["x"], m["y"])).T); c = [int(k) for k in np.argsort(dd)[:60] if dd[k] < 300 and ATP[int(k)]["e"] and ATP[int(k)]["e"]["id"].split("_")[0] == m["enseigne"].split("_")[0]]
        f["atp"] = dict(d=round(float(dd[c[0]])), marque=ATP[c[0]].get("brand"), releve=ATP[c[0]].get("@spider")) if c else None
        autres = [int(k) for k in np.argsort(dd)[:20] if dd[k] < 70 and ATP[int(k)]["e"] and ATP[int(k)]["e"]["id"].split("_")[0] != m["enseigne"].split("_")[0] and ATP[int(k)]["e"]["genre"] == m["genre"]]
        if not c and autres:
            f["atp_autre"] = ATP[autres[0]].get("brand")
    if len(XS):
        dd = np.hypot(*(XS - (m["x"], m["y"])).T); c = [int(k) for k in np.argsort(dd)[:80] if dd[k] < 250]
        memes = [k for k in c if SIR[k]["e"] and m["enseigne"] and SIR[k]["e"]["id"].split("_")[0] == m["enseigne"].split("_")[0]]
        f["sirene"] = dict(ouvert=any(SIR[k]["etat"] == "A" for k in memes), n=len(memes), d=round(float(dd[memes[0]])) if memes else None)
    if m["nature"] == "station" and CAR:
        f["carburants"] = min((round(math.hypot(q["x"] - m["x"], q["y"] - m["y"])), q["id"]) for q in CAR)
    q = jeu(b)
    if q:
        X, Y = [int(v) * 2000 for v in b.split("_")]
        c = [o for o in q[0]["commerces"] if (o[7].strip()[:42] == m["nom"].strip()[:42] or enseigne(o[7]) and enseigne(o[7])["id"] == m["enseigne"]) and (o[6] == "amenity:fuel") == (m["nature"] == "station") and math.hypot(o[8] + X - m["x"], o[9] + Y - m["y"]) < 60]
        c.sort(key=lambda o: math.hypot(o[8] + X - m["x"], o[9] + Y - m["y"]))
        if c:
            o = c[0]
            f["jeu"] = dict(l=o[4], h=o[5], cap=o[3], x=round(o[0] + X, 1), y=round(o[1] + Y, 1), genre=o[6], nom=o[7])
            if f.get("entree"):
                f["jeu"]["ecart_cap"] = round(abs(math.degrees((o[3] - f["entree"]["cap"] + math.pi) % (2 * math.pi) - math.pi)))
        else:
            f["jeu"] = None
        if f.get("parking") and f["parking"]["aire"]:
            v = np.array(q[0]["voitures"]).reshape(-1, 5)
            f["voitures_jeu"] = int(shapely.contains_xy(pk, v[:, 0] + X, v[:, 1] + Y).sum()) if len(v) else 0
    R.append(f)
json.dump(R, open(os.path.join(S, "magasins.json"), "w"), ensure_ascii=False)

# ---------------------------------------------------------------- résumé
P = lambda *a: print(*a, flush=True)
nom = {e["id"]: e["nom"] for e in E}
P("\nPar enseigne (magasins, sans stations ni drives) :", collections.Counter(nom.get(f["enseigne"], "sans enseigne connue") for f in R if f["nature"] == "magasin").most_common())
P("Stations :", collections.Counter(nom.get(f["enseigne"], f["nom"] or "sans nom") for f in R if f["nature"] == "station").most_common())
P("Par genre :", collections.Counter(f["genre"] for f in R).most_common())
G = [f for f in R if f["nature"] == "magasin" and f["enseigne"] and (f.get("batiment") or {}).get("aire", 0) > 350]
P("\nGrandes surfaces (enseigne connue, bâtiment de plus de 350 m2) :", len(G))
P("  rattachement :", collections.Counter(f["rattachement"]["mode"] for f in G), "; aire médiane", np.median([f["batiment"]["aire"] for f in G]))
P("  nature et usage BD TOPO :", collections.Counter((f["batiment"]["nature"], f["batiment"]["usage"]) for f in G).most_common(8))
P("  confirmés par All The Places :", sum(bool(f.get("atp")) for f in G), "; autre enseigne relevée au même endroit :", [(f["nom"], f["atp_autre"], f["bloc"]) for f in G if f.get("atp_autre")])
P("  confirmés par Sirene (ouvert) :", sum(f.get("sirene", {}).get("ouvert") for f in G))
J = [f for f in G if "jeu" in f]
sans = [f for f in J if not f["jeu"] or f["jeu"]["l"] == 0]
avec = [f for f in J if f["jeu"] and f["jeu"]["l"] > 0]
P("  dans le jeu :", len(J), "; sans aucune enseigne :", len(sans), sorted((f["nom"], f["bloc"]) for f in sans))
P("  largeur de l'enseigne du jeu : médiane", np.median([f["jeu"]["l"] for f in avec]), "; hauteur du bandeau médiane", np.median([f["jeu"]["h"] for f in avec]), "; à 5,5 m :", sum(f["jeu"]["l"] == 5.5 for f in avec), "sur", len(avec))
F = [f for f in avec if f.get("entree")]
P("  enseigne sur la façade du parking (moins de 30 degrés) :", sum(f["jeu"]["ecart_cap"] < 30 for f in F), "sur", len(F), "; à l'opposé ou de côté (plus de 60 degrés) :", sum(f["jeu"]["ecart_cap"] > 60 for f in F))
A = [f for f in G if f.get("parking", {}).get("aire")]
P("  avec un parking connu :", len(A), "; par OpenStreetMap", sum(f["parking"]["osm"] > 0 for f in A), "; par la BD TOPO", sum(f["parking"]["bdtopo"] > 0 for f in A), "; surface médiane", np.median([f["parking"]["aire"] for f in A]) if A else 0)
K = [f for f in A if f.get("sol_parking")]
W = np.array([f["parking"]["aire"] for f in K], float); C = collections.defaultdict(float)
for f, w in zip(K, W):
    for k, v in f["sol_parking"].items():
        C[k] += v * w / W.sum()
P("  sol dessiné par le jeu sur ces parkings (part de la surface, code) :", sorted(((round(v, 3), k) for k, v in C.items()), reverse=True))
bit = [f["sol_parking"].get(10, 0) for f in K]
P("  parkings avec moins de la moitié en bitume :", sum(b < 0.5 for b in bit), "sur", len(bit), "; sans une seule voiture :", sum(f.get("voitures_jeu", 0) == 0 for f in K))
P("  voitures du jeu pour 1000 m2 de parking : ", round(1000 * sum(f.get("voitures_jeu", 0) for f in K) / W.sum(), 2))
