"""Marquage posé en plus des lignes : flèches de sélection et de rabattement, zébras des nez de bretelles, îlots peints, stationnement le long des rues, lignes des feux."""
import json
import math
import os
import numpy as np
import shapely
from shapely import affinity
from shapely.geometry import LineString, Point, Polygon, box
from routes_marquage import AXE, BLANC, DZ, _axe, _osm_routes, _point, _rect, nb_voies


# ---------------------------------------------------------------- formes, en mètres : x vers l'avant, y vers la gauche

def _tige(*pts, l=0.17):
    return LineString(pts).buffer(l / 2, cap_style="flat", join_style="mitre")


def fleche(sens, urb=True):
    """Flèche de sélection longue de 4 m en ville, étirée à 6 m ailleurs."""
    sens = {q for q in sens if q}
    g = [_tige((0, 0), (2.7 if "through" in sens or not sens else 1.95, 0))]
    if "through" in sens or not sens:
        g.append(Polygon([(2.6, -0.4), (4.0, 0), (2.6, 0.4)]))
    for nom, s in (("left", 1), ("right", -1)):
        if nom in sens or "sharp_" + nom in sens:
            g += [_tige((1.25, 0), (1.95, 0.5 * s)), Polygon([(1.45, 0.42 * s), (2.6, 0.95 * s), (2.3, 0.08 * s)])]
        elif "slight_" + nom in sens:
            g += [_tige((1.0, 0), (2.3, 0.42 * s)), Polygon([(1.95, 0.72 * s), (3.4, 0.72 * s), (2.5, 0.05 * s)])]
    f = shapely.union_all(g)
    return f if urb else affinity.scale(f, 1.5, 1.0, origin=(0, 0))


def rabattement(s):
    """Flèche de rabattement vers le côté s (1 gauche, -1 droite), 4 m."""
    return shapely.union_all([_tige((0, 0), (2.5, 0.5 * s), l=0.2), Polygon([(2.3, 0.12 * s), (4.0, 0.8 * s), (2.1, 0.95 * s)])])


def zebre(poly, t, large=0.5, vide=0.9, bord=0.16):
    """Zébra : contour blanc et bandes à 45 degrés de la direction t."""
    dedans = poly.buffer(-bord)
    if dedans.is_empty:
        return poly
    c = np.array(poly.centroid.coords[0]); a = math.atan2(t[1], t[0]) + math.pi / 4
    d, n = np.array([math.cos(a), math.sin(a)]), np.array([-math.sin(a), math.cos(a)])
    r = math.hypot(poly.bounds[2] - poly.bounds[0], poly.bounds[3] - poly.bounds[1]) / 2 + 1; pas = large + vide
    B = [Polygon(_rect(c + n * (k * pas), d, n, -r, r, -large / 2, large / 2)) for k in range(-int(r / pas) - 1, int(r / pas) + 2)]
    return shapely.union_all([poly.difference(dedans), shapely.union_all(B).intersection(dedans)])


# ---------------------------------------------------------------- pose

def construire(ctx):
    vo = ctx.voirie
    if 0 not in vo.haut:
        return
    formes = []
    for f in (_nez, _peints, _entrees_giratoires, _fleches_osm, _fleches_rabattement, _stationnement, _feux):
        formes += [(q, 1.0) if not isinstance(q, tuple) else q for q in f(ctx)]
    zone = shapely.box(-1, -1, ctx.COTE + 1, ctx.COTE + 1)
    from routes_maille import delaunay, leve, pose
    par_gris = {}
    for g, gris in formes:
        if not g.is_empty and g.intersects(zone):
            par_gris.setdefault(gris, []).append(g)
    for gris, G in par_gris.items():
        T = np.concatenate([delaunay(g) for g in G])
        if len(T):
            pose(ctx, "marquage", leve(T, lambda q: vo.haut[0].z(q, 5.0, 0.0) + DZ), np.zeros((len(T), 3, 2)), BLANC * gris, 0)


def _place(forme, p, t):
    """Pose une forme locale au point p, dans la direction t."""
    return affinity.affine_transform(forme, [t[0], -t[1], t[1], t[0], p[0], p[1]])


def _nez(ctx):
    """Zébra au nez des bretelles : le coin d'enrobé entre la voie rapide et la bretelle qui s'en écarte."""
    vo, out = ctx.voirie, []
    for v in vo.voies:
        if v.niv != 0 or v.n not in (1, 2, 3) or not v.sens or v.l < 3:
            continue
        for k in np.flatnonzero(v.cede[1:] != v.cede[:-1]):
            i, pas = (k + 1, 1) if v.cede[k] else (k, -1)       # premier point libre, puis on s'éloigne du raccord
            w = ctx.reseau.voies[v.chez[k if v.cede[k] else k + 1]] if v.chez[k if v.cede[k] else k + 1] >= 0 else None
            if w is None or w.n not in (1, 2) or not w.sens or w is v:
                continue
            axe = LineString(w.P); fin = len(v.S) - 1 if pas > 0 else 0
            if abs((v.T[i] @ w.T[np.argmin(((w.P - v.P[i]) ** 2).sum(1))])) < 0.8:
                continue
            q0 = w.P[np.argmin(((w.P - v.P[i]) ** 2).sum(1))]
            sg = 1.0 if (q0 - v.P[i]) @ v.N[i] > 0 else -1.0
            K = np.arange(i, fin + pas, pas)[:40]
            e = v.P[K] + v.N[K] * (sg * v.hw[K])[:, None]
            s = shapely.line_locate_point(axe, shapely.points(e)); pied = shapely.get_coordinates(shapely.line_interpolate_point(axe, s))
            u = e - pied; d = np.hypot(*u.T); hw = np.interp(s, w.S, w.hw); jeu = d - hw
            m = (jeu > 0.35) & (jeu < 3.6) & (s > 0.1) & (s < axe.length - 0.1)
            if m.sum() < 3:
                continue
            a, b = np.flatnonzero(m)[[0, -1]]; m = slice(a, b + 1)
            bord = pied[m] + u[m] / d[m, None] * (hw[m] + 0.05)[:, None]
            z = Polygon(np.r_[e[m], bord[::-1]]).buffer(0)
            z = z.intersection(vo.E0.buffer(-0.12)).buffer(-0.15).buffer(0.12)
            z = max(getattr(z, "geoms", [z]), key=lambda q: q.area) if not z.is_empty else z
            if z.area > 2.5:
                out.append(zebre(z, w.T[len(w.T) // 2], 0.7, 1.3))
    return out


def _peints(ctx):
    """Îlots trop petits pour une bordure : peints au sol."""
    out = []
    for q in ctx.voirie.peints:
        q = q.buffer(-0.12).simplify(0.05)
        q = max(getattr(q, "geoms", [q]), key=lambda g: g.area) if not q.is_empty else q
        if q.area > 0.8:
            r = np.array(q.minimum_rotated_rectangle.exterior.coords); c = r[1:3] - r[:2]
            t = c[np.argmax((c ** 2).sum(1))]
            out.append(zebre(q, t / np.hypot(*t), 0.35, 0.6, 0.13))
    return out


def _entrees_giratoires(ctx):
    """Entrée de giratoire à double sens : îlot séparateur peint, pointe vers l'amont."""
    out = []
    for r in ctx.regimes:
        v = r["v"]
        if r["sur"].n != 4 or v.sens or v.l < 5.4:
            continue
        av = r["t"] * (-1.0 if r["bout"] == 0 else 1.0)
        long = min(13.0, 0.6 * v.S[-1]); base = min(0.7, 0.11 * v.l)
        s = float(v.S[r["k"]]); pts = []
        for d, h in ((0.8, base), (long, 0.09), (long, -0.09), (0.8, -base)):
            q = _point(v, s + (d if r["bout"] == 0 else -d)); pts.append(q["p"] + np.array([-av[1], av[0]]) * h)
        z = Polygon(pts)
        if z.is_valid and z.area > 2:
            out.append(zebre(z, av, 0.4, 0.7, 0.12))
    return out


def _proches(ctx, v):
    """Étiquettes de la route OpenStreetMap qui passe au milieu de la voie, et sens de son tracé par rapport à elle."""
    o = _osm_routes(ctx)
    if o is None:
        return None, 1
    k = o["arbre"].query_nearest(Point(v.P[len(v.P) // 2]), max_distance=5.0)
    if not len(k):
        return None, 1
    g = o["lignes"][int(k[0])]; m = len(v.P) // 2
    s = g.project(Point(v.P[m])); a, b = np.array(g.interpolate(max(0, s - 2)).coords[0]), np.array(g.interpolate(s + 2).coords[0])
    return o["tags"][int(k[0])], 1 if (b - a) @ v.T[m] >= 0 else -1


def _fleches_osm(ctx):
    """Flèches de sélection là où OpenStreetMap décrit les voies (turn:lanes)."""
    out = []
    for v in ctx.voirie.voies:
        if v.niv != 0 or v.n > 3 or not v.sens or v.l < 5.4:
            continue
        t, _ = _proches(ctx, v)
        lanes = (t or {}).get("turn:lanes", "").split("|")
        nv = nb_voies(v)
        if len(lanes) < 2 or len(lanes) != nv or not any(q not in ("", "none") for q in lanes):
            continue
        L = v.S[-1]; larg = 3.5 if v.n == 2 else v.l / nv; g0 = v.hw[0] - (1.0 if v.n == 2 else 0)
        for d in (12.0, 42.0, 82.0):
            if d + 5 > L:
                break
            c = _point(v, L - d if v.sens > 0 else d)
            if _cede_en(v, c["s"]):
                continue
            av = c["t"] * v.sens; g = np.array([-av[1], av[0]])
            for i, q in enumerate(lanes):
                q = {a for a in q.split(";") if a and a != "none"}
                if not q:
                    continue
                y = g0 - (i + 0.5) * larg
                f = rabattement(1 if "merge_to_left" in q else -1) if any(a.startswith("merge") for a in q) else fleche(q, v.urb)
                out.append(_place(f, c["p"] + g * y, av))
    return out


def _cede_en(v, s):
    return bool(v.cede[min(len(v.S) - 1, int(np.searchsorted(v.S, s)))])


def _fleches_rabattement(ctx):
    """Sur les routes de campagne, deux flèches de rabattement avant chaque ligne continue."""
    out = []
    for niv in (0,):
        for v, a, b in ctx.voirie.bandes.get(niv, []):
            if v.n not in (0, 1) or v.sens or v.urb or v.imp > 3 or v.l < 5.6:
                continue
            code = _axe(ctx, v, a, b); S = (v.S[a:b] + v.S[a + 1:b + 1]) / 2
            for k in np.flatnonzero(np.diff(code)):
                x, y = code[k], code[k + 1]
                for avant, apres, sens in ((x, y, 1), (y, x, -1)):
                    if avant == AXE["t3"] and apres == AXE["continue_"]:
                        for d in (9.0, 24.0):
                            s = float(v.S[a + k + 1]) - sens * (d + 4)
                            i = int(np.clip(np.searchsorted(S, s), 0, len(S) - 1))
                            if S[0] < s < S[-1] and code[i] == AXE["t3"]:
                                c = _point(v, s); av = c["t"] * sens; dr = np.array([av[1], -av[0]])
                                out.append(_place(affinity.scale(rabattement(-1), 1.3, 0.8, origin=(0, 0)), c["p"] + dr * 0.42, av))
    return out


def _stationnement(ctx):
    """Places le long des rues larges : à droite des sens uniques à une voie, des deux côtés des très larges. Mêmes seuils que les voitures (decor_rue.garees_en_rue) : pas de places peintes sans voiture."""
    vo, out = ctx.voirie, []
    if vo.trottoirs.is_empty:
        return out
    shapely.prepare(vo.trottoirs)
    pp = np.array([c["p"] for c in ctx.passages]).reshape(-1, 2)
    for v, a, b in vo.bandes.get(0, []):
        if v.n != 0 or not v.urb or v.imp < 4:
            continue
        cotes = [-float(v.sens)] if v.sens and 6.3 <= v.l <= 8.0 and (v.vo or 1) <= 1 else [1.0, -1.0] if not v.sens and v.l >= 10.4 else []
        s0, s1 = float(v.S[a]) + (7.0 if a else 9.0), float(v.S[b]) - (7.0 if b < len(v.S) - 1 else 9.0)
        n = int((s1 - s0) / 5.2)
        if not cotes or n < 3:
            continue
        larg = 2.0
        for sg in cotes:
            for i in range(n + 1):
                c = _point(v, s0 + i * 5.2)
                q = c["p"] + c["n"] * (sg * (c["hw"] + 0.5))
                if not shapely.contains_xy(vo.trottoirs, *q) or (len(pp) and np.hypot(*(pp - c["p"]).T).min() < 7):
                    continue
                n_ = c["n"] * sg; e = c["hw"] - 0.05
                out.append(Polygon(_rect(c["p"], c["t"], n_, -0.05, 0.05, e - larg, e)))
                out.append(Polygon(_rect(c["p"], c["t"], n_, -0.45, 0.45, e - larg - 0.1, e - larg)))
    return out


def _feux(ctx):
    """Ligne d'effet des feux : pointillés fins en travers des voies qui arrivent."""
    f = os.path.join(ctx.D, "osm.json"); out = []
    if not os.path.exists(f):
        return out
    from routes_marquage import _voie_proche
    pts = [(x, y) for x, y, t in json.load(open(f)) if t.get("highway") == "traffic_signals"]
    deja = [r["p"] for r in ctx.regimes]
    for v in ctx.voirie.voies:
        if v.niv != 0 or v.n not in (0, 1) or v.l < 4.5 or v.imp > 5:
            continue
        libres = np.flatnonzero(~v.cede)
        if not len(libres) or v.S[-1] < 15:
            continue
        for bout, k in ((0, libres[0]), (1, libres[-1])):
            if v.sens == (1 if bout == 0 else -1):
                continue
            p = v.P[k]
            if not any(math.hypot(x - p[0], y - p[1]) < 9 for x, y in pts) or any(math.hypot(*(p - q)) < 6 for q in deja):
                continue
            proche = [c for c in ctx.passages if c["v"] is v and abs(c["s"] - v.S[k]) < 12]
            s = float(v.S[k]) if not proche else proche[0]["s"] + (3.2 if bout == 0 else -3.2)
            if not 0.5 < s < v.S[-1] - 0.5:
                continue
            c = _point(v, s); av = c["t"] * (-1.0 if bout == 0 else 1.0); dr = np.array([av[1], -av[0]])
            l0, l1 = (0.1, c["hw"] - 0.15) if not v.sens else (-c["hw"] + 0.15, c["hw"] - 0.15)
            m = max(1, int((l1 - l0) / 1.0)); pas = (l1 - l0) / m
            out += [Polygon(_rect(c["p"], av, dr, -0.15, 0.0, l0 + (i + 0.25) * pas, l0 + (i + 0.75) * pas)) for i in range(m)]
    return out
