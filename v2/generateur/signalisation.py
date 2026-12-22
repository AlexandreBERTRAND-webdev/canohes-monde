"""Signalisation routière du département, calculée une fois et suivie par git (donnees66/signalisation.json.gz).
Usage : python v2/generateur/signalisation.py <communs> <suppléments> [<cache>]
- communs : données communes (v2/departement/communs.py) ; suppléments : habitation.geojson et communes.geojson (BD TOPO, voir complements()).
Le bloc (panneaux.py) reprend chaque support, le cale sur le bord réel de la chaussée et vérifie qu'il ne gêne pas."""
import collections, gzip, json, math, os, re, sys, time
import numpy as np
import shapely
from pyproj import Transformer
from scipy.spatial import cKDTree
from shapely.geometry import shape

ICI = os.path.dirname(os.path.abspath(__file__))
RACINE = os.path.dirname(os.path.dirname(ICI))
sys.path.insert(0, ICI)
import signalisation_localisation as LO  # noqa: E402
import signalisation_reseau as RE  # noqa: E402
import signalisation_regles as RG  # noqa: E402
from signalisation_directions import Jalons  # noqa: E402
from signalisation_lieux import Lieux  # noqa: E402

L93 = Transformer.from_crs(4326, 2154, always_xy=True)
RANGS = {"motorway": 1, "trunk": 1, "motorway_link": 2, "trunk_link": 2, "primary": 2, "primary_link": 3, "secondary": 3, "secondary_link": 4, "tertiary": 4, "tertiary_link": 5}


def complements(dest):
    """Télécharge les deux couches BD TOPO absentes des données communes."""
    os.environ["DONNEES"] = os.path.abspath(dest)
    sys.path.insert(0, RACINE)
    import fetch
    x0, y0, x1, y1 = departement().bounds
    r = 15000
    cql = f"BBOX(geometrie,{x0 - r},{y0 - r},{x1 + r},{y1 + r},'EPSG:2154')"
    for couche, nom in (("zone_d_habitation", "habitation"), ("commune", "communes")):
        if not os.path.exists(os.path.join(dest, nom + ".geojson")):
            fetch.wfs("BDTOPO_V3:" + couche, cql=cql, name=nom)


def departement():
    return shape(json.load(open(os.path.join(RACINE, "dept", "departement66.geojson")))["geometry"])


def rues_osm(communs):
    """Rues OpenStreetMap en Lambert 93, avec vitesse, sens et clés de leurs extrémités."""
    res = []
    for tg, pts in json.load(open(os.path.join(communs, "osm_routes.json"))):
        if len(pts) < 2 or tg["highway"] in ("service", "pedestrian", "construction", "proposed", "raceway", "busway"):
            continue
        a = np.array(pts)
        P = np.column_stack(L93.transform(a[:, 0], a[:, 1]))
        v = str(tg.get("maxspeed") or "")
        res.append(dict(P=P, cles=[tuple(pts[0]), tuple(pts[-1])], v=int(v) if v.isdigit() else None, ref=(tg.get("ref") or "").replace(" ", ""), nom=tg.get("name") or "",
                        sens={"yes": 1, "1": 1, "-1": -1}.get(tg.get("oneway"), 1 if tg.get("junction") == "roundabout" else 0), rang=RANGS.get(tg["highway"], 6),
                        L=float(np.hypot(*np.diff(P, axis=0).T).sum())))
    return res


def points_osm(communs):
    pts = json.load(open(os.path.join(communs, "osm_points.json")))
    X, Y = L93.transform([q[0] for q in pts], [q[1] for q in pts])
    return [(x, y, q[2]) for x, y, q in zip(X, Y, pts)]


def numero(t):
    """« D612AE2 » (morceau d'échangeur dans la base de l'IGN) devient « D612A », comme sur les vrais panneaux."""
    return re.sub(r"^([ADNM]\d+[A-Z]*?)E\d+$", r"\1", t) if isinstance(t, str) else [numero(v) for v in t] if isinstance(t, list) else t


def utile(v):
    """Un panneau de direction qui ne dit que « tout droit » n'apprend rien : on l'enlève."""
    c = v[5][0][0]
    fl = [p[1] for p in v[5] if p[0] == "D21"] if c == "D21" else [q[0] for q in v[5][0][1]] if c == "D43" else []
    return not fl or any(f != "h" for f in fl)


def sans_fausse_sortie(L, rayon=220):
    """Enlève un panneau de sortie de ville posé juste après l'entrée de la même ville, dans le même sens (îlots et chaussées dédoublées)."""
    entrees = [(v[0], v[1], v[2], p[1]) for v in L for p in v[5] if p[0] == "EB10"]
    arbre = cKDTree([e[:2] for e in entrees])

    def fausse(v):
        if v[5][0][0] != "EB20" or len(v[5]) > 1:
            return False
        for k in arbre.query_ball_point(v[:2], rayon):
            _, _, cap, nom = entrees[k]
            if nom == v[5][0][1] and math.cos(cap - v[2]) > 0.8:
                return True
        return False
    return [v for v in L if not fausse(v)]


def main():
    communs, sup = sys.argv[1:3]
    cache = sys.argv[3] if len(sys.argv) > 3 else None
    t0 = time.time()
    dire = lambda *a: print(f"[{time.time() - t0:5.0f}s]", *a, flush=True)
    complements(sup)
    dep = departement()
    large = dep.buffer(300)
    shapely.prepare(large)
    dedans = lambda x, y: shapely.contains_xy(large, x, y)
    lieux = Lieux(json.load(open(os.path.join(sup, "habitation.geojson")))["features"], json.load(open(os.path.join(sup, "communes.geojson")))["features"])
    R = RE.Reseau(RE.charge(communs, "troncons", cache))
    dire("réseau complet", len(R.T), "tronçons")
    osm, pts = rues_osm(communs), points_osm(communs)
    dire("OpenStreetMap", len(osm), "rues", len(pts), "points")
    S = RG.Pose()
    dire("agglomérations", RG.agglomerations(R, S, lieux))
    RG.vitesses(R, S, osm)
    dire("vitesses", len(S.L))
    dire("priorités", RG.priorites(R, S, [p for p in pts if p[2].get("highway") in ("stop", "give_way")], osm))
    dire("sens uniques", RG.sens_uniques(R, S))
    dire("virages, chevrons, descentes", RG.trace(R, S))
    LO.pose_tout(R, S, pts, communs, dep, dedans, dire)
    R2 = RE.Reseau(RE.charge(communs, "r_routes", cache))
    dire("réseau principal", len(R2.T), "tronçons")
    J = Jalons(R2, lieux, [p for p in pts if p[2].get("highway") == "motorway_junction"], lambda lo, la: L93.transform(lo, la))
    dire("villes", len(J.V))
    dire("carrefours", J.carrefours(S, dedans))
    dire("sorties", J.bretelles(S, dedans))
    LO.touristiques(R2, J, S, dire)
    L = [v[:5] + [[numero(p) for p in v[5]]] for v in S.L if dedans(v[0], v[1]) and utile(v)]
    L = sans_fausse_sortie(L)
    L.sort(key=lambda v: (v[0] // 2000, v[1] // 2000, v[0], v[1]))
    dire(len(L), "supports", collections.Counter(p[0] for v in L for p in v[5]).most_common())
    dest = os.path.join(ICI, "donnees66", "signalisation.json.gz")
    with gzip.GzipFile(dest, "wb", 9, mtime=0) as f:
        f.write(json.dumps(L, ensure_ascii=False, separators=(",", ":")).encode())
    dire("écrit", os.path.getsize(dest) // 1024, "ko")


if __name__ == "__main__":
    main()
