"""Panneaux E31 : nom des hameaux et lieux-dits habités que traverse une départementale hors agglomération (lettres blanches sur fond noir).
Usage : python v2/generateur/signalisation_lieuxdits.py <communs> <suppléments>
À lancer après signalisation.py : complète donnees66/signalisation.json.gz (les E31 déjà présents sont remplacés). Télécharge une fois les zones d'habitation de l'IGN.
Le bloc (panneaux.py) écarte ceux qui tombent dans une agglomération."""
import collections, gzip, json, math, os, sys
import numpy as np
import shapely
from pyproj import Transformer
from shapely.geometry import LineString, Point, shape

ICI = os.path.dirname(os.path.abspath(__file__))
RACINE = os.path.dirname(os.path.dirname(ICI))
FICHIER = os.path.join(ICI, "donnees66", "signalisation.json.gz")


def hameaux(sup):
    """Zones d'habitation nommées, chefs-lieux exclus : [(nom, surface)]."""
    nom = os.path.join(sup, "hameaux.geojson")
    if not os.path.exists(nom):
        os.environ["DONNEES"] = os.path.abspath(sup)
        sys.path.insert(0, RACINE)
        import fetch
        d = shape(json.load(open(os.path.join(RACINE, "dept", "departement66.geojson")))["geometry"]).bounds
        fetch.wfs("BDTOPO_V3:zone_d_habitation", cql=f"importance <> '1' AND BBOX(geometrie,{d[0]},{d[1]},{d[2]},{d[3]},'EPSG:2154')", name="hameaux")
    R = []
    for f in json.load(open(nom))["features"]:
        p = f["properties"]
        t = (p.get("toponyme") or "").strip()
        if t and p.get("nature") in ("Lieu-dit habité", "Quartier") and p.get("etat_de_l_objet", "En service") == "En service" and len(t) < 28:
            R.append((t[0].upper() + t[1:], shapely.force_2d(shape(f["geometry"])).buffer(8)))
    return R


def routes(communs):
    """Départementales et nationales d'OpenStreetMap, en Lambert 93."""
    T = Transformer.from_crs(4326, 2154, always_xy=True)
    for tg, pts in json.load(open(os.path.join(communs, "osm_routes.json"))):
        ref = (tg.get("ref") or "").replace(" ", "")
        if len(pts) < 2 or ref[:1] not in ("D", "N") or tg.get("junction") == "roundabout" or tg["highway"] in ("trunk", "motorway") or tg["highway"].endswith("_link"):
            continue
        a = np.array(pts)
        yield LineString(np.column_stack(T.transform(a[:, 0], a[:, 1]))), {"yes": 1, "1": 1, "-1": -1}.get(tg.get("oneway"), 0), ref


def entrees(ln, zone):
    """Points où la route entre dans la zone : (abscisse, sens de parcours)."""
    b = zone.boundary.intersection(ln)
    for q in shapely.get_parts(b):
        if q.geom_type != "Point":
            continue
        s = ln.project(q)
        for sens in (1, -1):
            t = s + 6 * sens
            if 0 < t < ln.length and zone.contains(ln.interpolate(t)):
                yield s, sens


def main():
    communs, sup = sys.argv[1:3]
    H = hameaux(sup)
    A = shapely.STRtree([g for _, g in H])
    with gzip.open(FICHIER) as f:
        S = [v for v in json.loads(f.read()) if v[5][0][0] != "E31"]
    villes = [(v[0], v[1], v[5][0][1].lower()) for v in S if v[5][0][0] in ("EB10", "EB20")]
    faits, N = collections.defaultdict(list), []
    for ln, sens, ref in routes(communs):
        for i in A.query(ln, predicate="intersects"):
            nom, zone = H[i]
            if zone.intersection(ln).length < 45:                   # la route frôle le hameau sans le traverser
                continue
            for s, k in entrees(ln, zone):
                if sens and k != sens:
                    continue
                p, q = ln.interpolate(max(0, s - 3 * k)), ln.interpolate(s + 3 * k)
                a = math.atan2(q.y - p.y, q.x - p.x)
                m = ln.interpolate(min(max(s - 8 * k, 0), ln.length))
                if any(math.hypot(m.x - x, m.y - y) < 350 and math.cos(a - c) > 0.3 for x, y, c in faits[nom]):
                    continue
                if any(n == nom.lower() and math.hypot(m.x - x, m.y - y) < 900 for x, y, n in villes) or any(math.hypot(m.x - x, m.y - y) < 60 for x, y, _ in villes):
                    continue
                faits[nom].append((m.x, m.y, a))
                N.append([round(m.x, 1), round(m.y, 1), round(a, 3), 0, 1, [["E31", nom]]])
    S = sorted(S + N, key=lambda v: (v[0] // 2000, v[1] // 2000, v[0], v[1]))
    with gzip.GzipFile(FICHIER, "wb", 9, mtime=0) as f:
        f.write(json.dumps(S, ensure_ascii=False, separators=(",", ":")).encode())
    print(len(H), "lieux habités,", len(N), "panneaux E31,", len(faits), "noms ;", os.path.getsize(FICHIER) // 1024, "ko")
    print(collections.Counter(f"{int(v[0] // 2000)}_{int(v[1] // 2000)}" for v in N).most_common(12), N[:3])


if __name__ == "__main__":
    main()
