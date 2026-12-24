"""Clôtures : limites du cadastre autour des maisons, avec un portail côté rue. Haies lues sur le laser ; murs, murets et grillages tirés au sort par parcelle.
Genres de clôture (relus par v2/jeu/src/objets/clotures.js) : 0 mur enduit, 1 muret et grille, 2 grillage, 3 haie, 4 mur de pierre, 5 clôture de bois, 6 muret et haie."""
import math
import numpy as np
import shapely
from shapely.geometry import LineString, Point, Polygon
import roulable

MUR, GRILLE, GRILLAGE, HAIE, PIERRE, BOIS, MURHAIE = range(7)


def jardins(D):
    B, ctx = D.B, D.ctx
    if B.arbre_b is None:
        return
    D.devant = _devantures(D)
    deja = np.zeros((2 * ctx.COTE, 2 * ctx.COTE), bool)              # 50 cm : limites déjà closes par le voisin
    n = 0
    for g, p in ctx.couche("cadastre"):
        for q in getattr(g, "geoms", [g]):
            if q.geom_type == "Polygon" and 110 < q.area < 4500 and q.intersects(ctx.cadre):
                n += _parcelle(D, shapely.force_2d(q), deja)
    ctx.journal(f"jardins : {n} parcelles closes")


def _devantures(D):
    """Ce qui s'étend devant les commerces et les mairies : ni mur ni grille entre la vitrine et la rue."""
    S = []
    lieux = [(c[0], c[1], c[3], c[4] / 2 + 2.5, 13) for c in D.commerces]
    mairies = np.reshape(D.o.get("mairie", []), (-1, 5))
    for x, y, cap, demi, prof in lieux + [(m[0], m[1], m[3], 5, 13) for m in mairies]:
        n, t = np.array([math.cos(cap), math.sin(cap)]), np.array([-math.sin(cap), math.cos(cap)])
        S.append(Polygon([np.array([x, y]) + n * a + t * b for a, b in ((-1, -demi), (prof, -demi), (prof, demi), (-1, demi))]))
    u = shapely.union_all(S) if S else Polygon()
    shapely.prepare(u)
    return u


def _parcelle(D, q, deja):
    B, ctx = D.B, D.ctx
    bat = [B.bati[i] for i in B.arbre_b.query(q, predicate="intersects")]
    emprise = sum(b.intersection(q).area for b in bat if b.is_valid) if bat else 0
    if emprise < 35 or emprise > 0.62 * q.area:
        return 0
    C = np.asarray(q.simplify(0.35).exterior.coords)
    bu = shapely.union_all([b.buffer(0.35) for b in bat])
    shapely.prepare(bu)
    h = ctx.alea(*q.centroid.coords[0], 21)
    villa = q.area > 220
    style = h.choice([MUR, GRILLE, GRILLAGE, MURHAIE, BOIS], p=[0.44, 0.3, 0.1, 0.13, 0.03]) if villa else h.choice([MUR, PIERRE, GRILLE], p=[0.6, 0.2, 0.2])
    teinte, haut = int(h.integers(6)), float({MUR: h.uniform(1.4, 1.85), PIERRE: 1.5, BOIS: 1.6}.get(style, 1.45))
    rue = []                                                        # tronçons côté rue : (longueur, a, b)
    for a, b in zip(C[:-1], C[1:]):
        L = math.hypot(*(b - a))
        if L < 0.8:
            continue
        nb = max(1, int(round(L)))
        T = (np.arange(nb) + 0.5) / nb
        P = a + (b - a) * T[:, None]
        libre = ~shapely.contains_xy(bu, P) & _dans(ctx, P) & ~_pris(ctx, deja, P) & ~shapely.contains_xy(D.devant, P)
        if not libre.any():
            continue
        t = (b - a) / L
        cote = np.array([-t[1], t[0]])
        ext = P + cote * (1 if not q.contains(Point(*(P[nb // 2] + cote * 0.6))) else -1) * 2.5
        d = _distance_rue(B, P, 5.5)
        libre &= d > 0.45                                           # jamais sur la chaussée
        surrue = np.median(d) < 5.4 and not q.contains(Point(*ext[nb // 2]))
        _runs(D, P, T, a, b, L, libre, surrue, style, haut, teinte, h, rue)
        _marque(ctx, deja, P[libre])
    _portail(D, q, rue, bu, style, haut, teinte, h)
    return 1


def _dans(ctx, P):
    return ((P > 0) & (P < ctx.COTE)).all(1)


def _pris(ctx, deja, P):
    i = np.clip((P * 2).astype(int), 1, 2 * ctx.COTE - 2)
    return deja[i[:, 1], i[:, 0]]


def _marque(ctx, deja, P):
    i = np.clip((P * 2).astype(int), 1, 2 * ctx.COTE - 2)
    for a in (-1, 0, 1):
        for b in (-1, 0, 1):
            deja[i[:, 1] + a, i[:, 0] + b] = True


def _distance_rue(B, P, maxi):
    """Distance de chaque point au bord de la chaussée la plus proche (maxi si plus loin)."""
    d = np.full(len(P), maxi)
    if B.arbre_c is None:
        return d
    G = shapely.points(P)
    I = B.arbre_c.query(shapely.LineString(P) if len(P) > 1 else G[0], predicate="dwithin", distance=maxi)
    for i in I:
        if B.R[i]["niv"] == 0 and B.R[i]["n"] < 3:
            d = np.minimum(d, shapely.distance(B.chaussees[i], G))
    return d


def _runs(D, P, T, a, b, L, libre, surrue, style, haut, teinte, h, rue):
    """Suites de points libres : une clôture par suite, d'un genre lu sur le laser (haie) ou propre à la parcelle."""
    ctx, k, n = D.ctx, 0, len(P)
    while k < n:
        if not libre[k]:
            k += 1
            continue
        j = k
        while j < n and libre[j]:
            j += 1
        p0, p1 = a + (b - a) * (k / n), a + (b - a) * (j / n)
        hv = np.array([ctx.hobj(x, y, 1) for x, y in P[k:j]])
        vert = np.mean([(lambda c: c[1] - max(c[0], c[2]))(ctx.teinte(x, y, 0)) for x, y in P[k:j:3]])
        med = float(np.median(hv))
        if 0.7 < med < 3.0 and vert > -0.02:
            genre, ha = (MURHAIE if surrue and style != GRILLAGE and h.random() < 0.6 else HAIE), min(2.3, max(1.0, med))
        elif surrue:
            genre, ha = style, haut
        else:
            genre, ha = (MUR, 1.6) if style in (MUR, PIERRE) and h.random() < 0.55 else (HAIE, 1.8) if h.random() < 0.25 else (GRILLAGE, 1.45)
        if surrue:
            rue.append((j - k, p0, p1, genre, ha))
        else:
            _pose(D, p0, p1, genre, ha, teinte)
        k = j


def _pose(D, p0, p1, genre, ha, teinte):
    """Pose une clôture hors de toute surface roulable, coupée tous les 6 m pour suivre le terrain, et inscrit les murs dans les obstacles."""
    C = D.ctx.COTE
    for ln in shapely.get_parts(roulable.coupe(D.ctx, LineString([p0, p1]), 0.45)):
        L = ln.length
        if ln.geom_type != "LineString" or L < 0.5:
            continue
        a, b = (np.array(c) for c in (ln.coords[0], ln.coords[-1])); u = (b - a) / L
        n = max(1, int(math.ceil(L / 6)))
        for k in range(n):
            D.cloture(a + (b - a) * k / n, a + (b - a) * (k + 1) / n, genre, ha, teinte)
        for s in np.arange(0.4, L, 0.7):
            x, y = a + u * s
            i, j = int(x // 1), int(y // 1)
            if 0 <= i < C and 0 <= j < C and not roulable.cases(D.ctx, 0.35)[C - 1 - j, i]:      # une case d'un mètre ne déborde pas sur la rue
                D.ctx.occ[C - 1 - j, i] = True


def _portail(D, q, rue, bu, style, haut, teinte, h):
    """Ouvre un portail de 3,2 m dans la plus longue limite sur rue, ferme le reste, et gare parfois une voiture derrière."""
    if not rue:
        return
    rue.sort(key=lambda r: -r[0])
    for k, (_, p0, p1, genre, ha) in enumerate(rue):
        L = math.hypot(*(p1 - p0))
        if k or L < 5.5:
            _pose(D, p0, p1, genre, ha, teinte)
            continue
        u = (p1 - p0) / L
        c = float(h.uniform(2.6, L - 2.6)) if L > 6 else L / 2
        m = p0 + u * c
        n = np.array([-u[1], u[0]])
        if not q.contains(Point(*(m + n))):
            n = -n
        _pose(D, p0, m - u * 1.65, genre, ha, teinte)
        _pose(D, m + u * 1.65, p1, genre, ha, teinte)
        D.pose("portail" if h.random() < 0.7 else "piliers", *m, None, math.atan2(-n[1], -n[0]), teinte)
        from decor_rue import _gare
        for f in (4.4, 5.6):                                        # allée du garage
            v = m + n * f
            r = Polygon([v + u * a + n * b for a, b in ((-1.1, -2.4), (1.1, -2.4), (1.1, 2.4), (-1.1, 2.4))])
            if h.random() < 0.45 and q.contains(r) and not bu.intersects(r):
                _gare(D, *v, D.ctx.z1(*v), math.atan2(n[1], n[0]) + (math.pi if h.random() < 0.3 else 0), h)
                break


def murs_releves(D):
    """Murs de pierre sèche et clôtures de la BD TOPO ; ils ne passent jamais sur une chaussée."""
    B, ctx = D.B, D.ctx
    route = shapely.union_all([c.buffer(0.6) for c, r in zip(B.chaussees, B.R) if r["niv"] == 0]) if B.chaussees else Polygon()
    for g, p in ctx.couche("construction_lineaire", True):
        if p.get("nature") not in ("Mur", "Clôture") or not g.intersects(ctx.cadre):
            continue
        genre, h = (GRILLAGE, 1.5) if p["nature"] == "Clôture" else (PIERRE, 1.0)
        for ln in shapely.get_parts(shapely.force_2d(g).difference(route)):
            C = np.asarray(ln.simplify(0.3).coords) if ln.geom_type == "LineString" else np.zeros((0, 2))
            for a, b in zip(C[:-1], C[1:]):
                _pose(D, a, b, genre, h, 0)


ETAPES = [jardins, murs_releves]
