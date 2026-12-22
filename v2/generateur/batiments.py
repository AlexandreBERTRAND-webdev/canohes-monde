"""Bâtiments : version de départ (extrusion). Domaine Bâtiments : à remplacer (toits du laser, façades...)."""
import numpy as np
from shapely.geometry import Polygon
from contexte import quads, triangule


def construire(ctx):
    for g, p in ctx.couche("batiment"):
        c = g.centroid
        if not ctx.dedans(c.x, c.y):
            continue
        for q in getattr(g, "geoms", [g]):
            q = Polygon(np.asarray(q.exterior.coords)[:, :2]).simplify(0.3)
            if not q.is_valid or q.area < 10:
                continue
            P = np.asarray(q.exterior.coords)[:-1]
            if not q.exterior.is_ccw:
                P = P[::-1]
            z = ctx.z(P); h = max(2.5, float(p.get("hauteur") or 4)); zt = float(np.median(z)) + h
            A = np.column_stack([P, np.full(len(P), z.min() - 1)]); B = np.roll(A, -1, 0); C, D = B.copy(), A.copy(); C[:, 2] = D[:, 2] = zt
            ctx.ajoute("murs", quads(A, B, C, D), ctx.rng.uniform(0.75, 0.95) * np.array([1, 0.94, 0.84]), ancre=(c.x, c.y))
            T = triangule(q)
            ctx.ajoute("toits", np.dstack([T, np.full(T.shape[:2], zt)]), ctx.teinte(c.x, c.y, 3), ancre=(c.x, c.y))
            ctx.occ |= ctx.plateau(q) if q.area > 0 else False
