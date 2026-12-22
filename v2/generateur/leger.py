"""Version légère du bloc (l.bin), affichée au-delà du détail : volumes des bâtiments, plans d'eau. Le relief à 20 m est écrit par export.py,
les arbres clairsemés par le domaine Nature (ctx.leger["arbres"]). Budget : 150 Ko en moyenne par bloc."""
import numpy as np
import shapely
from shapely.geometry import Polygon, box

import export
from contexte import quads, triangule

SURFACE_MIN = 45.0                                              # m2 : plus petit, un bâtiment ne se voit pas à 1 km
MUR = np.array([0.86, 0.80, 0.70])
ORIENTATION = 0.86                                              # part du rectangle englobant au-dessus de laquelle un toit à deux pans tombe juste


def construire(ctx):
    couches = {}
    tri, col = batiments(ctx)
    if len(tri):
        couches["bati"] = export.maillage(export.trois(tri.reshape(-1, 3)), col.reshape(-1, 3))
    tri, col = eau(ctx)
    if len(tri):
        couches["eau"] = export.maillage(export.trois(tri.reshape(-1, 3)), np.asarray(col).reshape(-1, 3))
    ctx.leger["tuiles"] = {"0_0": couches} if couches else {}
    ctx.journal("léger :", {k: v["pos"].size // 9 for k, v in couches.items()}, "triangles")


# ---- bâtiments ----
def volumes(ctx):
    """(polygone, z bas, z haut, couleur du toit, couleur du mur) : ceux du domaine Bâtiments s'il les fournit, sinon l'emprise BD TOPO."""
    if getattr(ctx, "_bati", None):
        import batiments
        if hasattr(batiments, "simplifiee"):
            return batiments.simplifiee(ctx)
    res = []
    for g, p in ctx.couche("batiment"):
        c = g.centroid
        if not ctx.dedans(c.x, c.y):
            continue
        for q in getattr(g, "geoms", [g]):
            q = Polygon(np.asarray(q.exterior.coords)[:, :2]).simplify(1.0)
            if q.is_valid and not q.is_empty:
                z = ctx.z(np.asarray(q.exterior.coords)[:, :2])
                h = max(2.5, float(p.get("hauteur") or 4))
                res.append((q, float(z.min()) - 1, float(np.median(z)) + h, ctx.teinte(c.x, c.y, 3), MUR * (0.9 + 0.2 * ((c.x * 7.3) % 1))))
    return res


def batiments(ctx):
    V = [v for v in volumes(ctx) if v[0].area >= SURFACE_MIN]
    if not V:
        return np.zeros((0, 3, 3)), np.zeros((0, 3, 3))
    arbre = shapely.STRtree([v[0] for v in V])
    T, C = [], []
    for k, (q, zb, zh, toit, mur) in enumerate(V):
        t, estmur = volume(q, zb, zh)
        t2, garde = t, np.ones(len(t), bool)
        garde[estmur] = visibles(t[estmur], q, V, arbre, k)
        t2 = t[garde]
        T.append(t2)
        c = np.where(estmur[garde][:, None], np.asarray(mur, float), np.asarray(toit, float))
        C.append(np.repeat(c[:, None, :], 3, 1))
    return np.concatenate(T), np.concatenate(C)


def volume(q, zb, zh):
    """Murs et toit : deux pans si l'emprise est presque un rectangle de moins de 20 m de large, sinon toit plat. zh est la hauteur moyenne du toit."""
    r = q.minimum_rotated_rectangle
    if r.geom_type == "Polygon" and q.area > ORIENTATION * r.area:
        P = np.asarray(shapely.geometry.polygon.orient(r).exterior.coords)[:-1, :2]
        a, b = np.linalg.norm(P[1] - P[0]), np.linalg.norm(P[2] - P[1])
        if min(a, b) < 20:
            return deux_pans(P if a >= b else np.roll(P, -1, 0), min(a, b), zb, zh)
    P = np.asarray(shapely.geometry.polygon.orient(q).exterior.coords)[:-1, :2]
    m = murs(P, zb, np.full(len(P), zh))
    t = triangule(q)
    t = np.dstack([t, np.full(t.shape[:2], zh)])
    return np.concatenate([m, t]), np.r_[np.ones(len(m), bool), np.zeros(len(t), bool)]


def murs(P, zb, zh):
    A = np.column_stack([P, np.full(len(P), zb)])
    B = np.roll(A, -1, 0)
    H = np.column_stack([P, zh])
    return quads(A, B, np.roll(H, -1, 0), H)


def deux_pans(P, large, zb, zh):
    """P : rectangle, premier côté le plus long. Faîtage dans la longueur, pente de 30 %."""
    d = large * 0.075
    z = np.full(4, zh - d)
    m = murs(P, zb, z)
    H = np.column_stack([P, z])
    f0, f1 = np.r_[(P[3] + P[0]) / 2, zh + d], np.r_[(P[1] + P[2]) / 2, zh + d]
    t = np.array([[H[0], H[1], f1], [H[0], f1, f0], [H[2], H[3], f0], [H[2], f0, f1]])
    pignons = np.array([[H[1], H[2], f1], [H[3], H[0], f0]])
    return np.concatenate([m, pignons, t]), np.r_[np.ones(len(m) + 2, bool), np.zeros(4, bool)]


def visibles(tri, q, V, arbre, k):
    """Écarte les murs mitoyens : milieu du mur, poussé de 40 cm vers le dehors, à l'intérieur d'un voisin au moins aussi haut."""
    if not len(tri):
        return np.zeros(0, bool)
    a, b = tri[:, 0, :2], tri[:, 1, :2]
    m = tri[:, :, :2].mean(1)
    n = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])[:, :2]
    n /= np.linalg.norm(n, axis=1)[:, None] + 1e-9
    P = shapely.points(m + n * 0.4)
    ok = np.ones(len(tri), bool)
    haut = tri[:, :, 2].max(1)
    for i, j in zip(*arbre.query(P, predicate="intersects")):
        if j != k and V[j][2] > haut[i] - 0.8:
            ok[i] = False
    return ok


# ---- eau ----
def eau(ctx):
    """Plans d'eau simplifiés du domaine Nature ; à défaut, surfaces BD TOPO de plus de 2 000 m2 (couleurs codées comme la couche `eau`)."""
    if hasattr(ctx, "eau"):
        import nature_eau
        return nature_eau.leger(ctx)
    T, C = [], []
    for g, p in ctx.couche("surface_hydrographique", commun=True):
        g = shapely.force_2d(g).intersection(box(0, 0, ctx.COTE, ctx.COTE)).simplify(4)
        if g.area < 2000:
            continue
        for q in getattr(g, "geoms", [g]):
            if q.geom_type != "Polygon" or q.area < 2000:
                continue
            t = triangule(q)
            z = float(np.min(ctx.z(np.asarray(q.exterior.coords)[:, :2]))) + 0.2
            T.append(np.dstack([t, np.full(t.shape[:2], z)]))
            C.append(np.tile([0.6, 0.8, 0.25], (len(t), 3, 1)))
    return (np.concatenate(T), np.concatenate(C)) if T else (np.zeros((0, 3, 3)), np.zeros((0, 3, 3)))
