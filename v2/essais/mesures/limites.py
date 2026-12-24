"""Limites de parcelle des jardins (mêmes parcelles que decor_jardins.py) et ce que le jeu y pose aujourd'hui.
Module partagé par les mesures de clôtures. cotes(dossier du bloc, bloc, routes) rend une liste de côtés de parcelle en coordonnées locales au bloc."""
import json, math, os
import numpy as np
import shapely
from shapely.geometry import shape, LineString, Point

GENRES = ["mur", "muret+grille", "grillage", "haie", "pierre", "palissade", "muret+haie"]


def couche(D, nom, ix, iy):
    f = os.path.join(D, nom + ".geojson")
    R = []
    if os.path.exists(f):
        for o in json.load(open(f)).get("features", []):
            if o.get("geometry"):
                g = shapely.force_2d(shape(o["geometry"]))
                R.append((shapely.transform(g, lambda c: c - [ix * 2000, iy * 2000]), o.get("properties") or {}))
    return R


def chaussees(routes, chemins=True):
    """Chaussées au sol : axe élargi à la largeur du jeu. n : 0 à 4 enrobé, 5 chemin."""
    L = []
    for r in routes:
        p = np.array(r["p"], float).reshape(-1, 3)
        if r["niv"] == 0 and len(p) > 1 and (chemins or r["n"] < 5):
            L.append((LineString(p[:, :2]).buffer(r["l"] / 2, cap_style="flat"), r["n"]))
    return L


def cotes(D, ix, iy, routes, mini=5.0):
    bat = [q for g, _ in couche(D, "batiment", ix, iy) for q in getattr(g, "geoms", [g]) if q.is_valid]
    ab = shapely.STRtree(bat)
    ch = chaussees(routes)
    ac = shapely.STRtree([c for c, _ in ch])
    res, vus = [], set()
    for g, p in couche(D, "cadastre", ix, iy):
        for q in getattr(g, "geoms", [g]):
            if q.geom_type != "Polygon" or not 110 < q.area < 4500 or not (0 <= q.centroid.x < 2000 and 0 <= q.centroid.y < 2000) or not q.is_valid:
                continue
            b = [bat[i] for i in ab.query(q, predicate="intersects")]
            e = sum(k.intersection(q).area for k in b)
            if e < 35 or e > 0.62 * q.area:
                continue
            C = np.asarray(q.simplify(0.35).exterior.coords)
            bu = shapely.union_all([k.buffer(0.35) for k in b])
            for u, v in zip(C[:-1], C[1:]):
                L = math.hypot(*(v - u))
                m = (u + v) / 2
                cle = (round(m[0]), round(m[1]))
                if L < mini or cle in vus or not (0 < m[0] < 2000 and 0 < m[1] < 2000):
                    continue
                vus.add(cle)
                ln = LineString([u, v])
                if ln.intersection(bu).length > 0.3 * L:        # façade au ras de la limite : pas de clôture à cet endroit
                    continue
                t = (v - u) / L
                n = np.array([-t[1], t[0]])
                if q.contains(Point(*(m + n * 0.6))):
                    n = -n                                      # n regarde hors de la parcelle
                i = ac.query(Point(*m), predicate="dwithin", distance=9.0)
                d = min((ch[k][0].distance(Point(*m)) for k in i), default=9.0)
                nr = min(((ch[k][0].distance(Point(*m)), ch[k][1]) for k in i), default=(9, -1))[1]
                res.append(dict(a=u.tolist(), b=v.tolist(), L=round(L, 2), n=n.tolist(), d=round(float(d), 2), nr=int(nr), rue=bool(d < 5.4 and not q.contains(Point(*(m + n * 2.5)))),
                                aire=round(q.area), parcelle=p.get("idu") or p.get("id") or ""))
    return res


def jeu(cotes_, clot):
    """Ajoute à chaque côté le genre posé par le jeu (le plus long) et la part du côté couverte."""
    P = np.array(clot["p"], float).reshape(-1, 4)
    G = np.array(clot["g"]).reshape(-1, 4)
    ln = shapely.linestrings(P.reshape(-1, 2, 2))
    t = shapely.STRtree(ln)
    for c in cotes_:
        s = np.linspace(0.05, 0.95, max(4, int(c["L"])))
        Q = np.array(c["a"]) + (np.array(c["b"]) - np.array(c["a"])) * s[:, None]
        i, k = t.query(shapely.points(Q), predicate="dwithin", distance=0.45)
        gen = {}
        for a in np.unique(i):
            g = GENRES[G[k[i == a][0], 0]]
            gen[g] = gen.get(g, 0) + 1
        c["jeu"] = max(gen, key=gen.get) if gen else "rien"
        c["jeu_part"] = round(sum(gen.values()) / len(s), 2)
        c["jeu_h"] = round(float(np.median([G[k[i == a][0], 1] / 20 for a in np.unique(i)])), 2) if len(i) else 0
    return cotes_
