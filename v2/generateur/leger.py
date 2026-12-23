"""Version légère du bloc (l.bin), affichée au-delà du détail : volumes des bâtiments, plans d'eau. Le relief à 20 m est écrit par export.py,
les arbres clairsemés par le domaine Nature (ctx.leger["arbres"]). Budget : 150 Ko en moyenne par bloc.

Bâtiments : presque tous tiennent dans une boîte (position, angle, longueur, largeur, hauteur, deux couleurs, 17 octets) que le jeu
transforme en murs et toit (src/rendu/loinbati.js). Seuls les grands bâtiments de forme compliquée gardent leurs triangles (couche « bati »).
Les boîtes sont rangées de la plus grande à la plus petite : de loin, le jeu ne dessine que le début de la liste."""
from types import SimpleNamespace

import numpy as np
import shapely
from shapely.geometry import Polygon, box

import export
from contexte import quads, triangule

SURFACE_MIN = 45.0                                              # m2 : plus petit, un bâtiment ne se voit pas à 1 km
GRAND = 350.0                                                   # m2 : au-delà, une forme compliquée garde son vrai contour
MUR = np.array([0.86, 0.80, 0.70])
ORIENTATION = 0.86                                              # part du rectangle englobant au-dessus de laquelle une boîte tombe juste
PENTE_MAX = 20.0                                                # m : plus large, le toit est plat


def construire(ctx):
    couches = {}
    boites, (tri, col) = batiments(ctx)
    if len(tri):
        couches["bati"] = export.maillage(export.trois(tri.reshape(-1, 3)), col.reshape(-1, 3))
    tri, col = eau(ctx)
    if len(tri):
        couches["eau"] = export.maillage(export.trois(tri.reshape(-1, 3)), np.asarray(col).reshape(-1, 3))
    ctx.leger["tuiles"] = {"0_0": couches} if couches else {}
    if boites is not None:
        ctx.leger["boites"] = boites
    ctx.journal("léger :", boites["n"] if boites else 0, "boîtes,", {k: v["pos"].size // 9 for k, v in couches.items()}, "triangles")


# ---- bâtiments ----
def volumes(ctx):
    """(polygone, z bas, z haut, couleur du toit, couleur du mur) : ceux du domaine Bâtiments s'il les fournit, sinon l'emprise BD TOPO."""
    if getattr(ctx, "_bati", None):
        import batiments
        if hasattr(batiments, "simplifiee"):
            try:
                return batiments.simplifiee(ctx)
            except shapely.errors.GEOSException:
                return un_par_un(ctx, batiments)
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


def un_par_un(ctx, B):
    """Un corps de bâtiment mal formé ne doit pas priver le bloc de toute sa version légère : celui-là garde son contour d'ensemble, à la hauteur moyenne de ses toits."""
    res, simples = [], 0
    for b in ctx._bati:
        try:
            res += B.simplifiee(SimpleNamespace(_bati=[b], z=ctx.z))
        except shapely.errors.GEOSException:
            aires = np.array([q.area for q, _, _ in b.pans])
            hauts = np.array([float(B.TO.zp(pl, np.asarray(q.centroid.coords[0]))) for q, pl, _ in b.pans])
            zb = float(ctx.z(np.asarray(b.g.exterior.coords)[:, :2]).min()) - 1.0
            res += [(s, zb, float(aires @ hauts / aires.sum()), b.coltoit, b.col) for s in B.F.polygones(b.g.simplify(1.0), 20)]
            simples += 1
    ctx.journal("léger :", simples, "bâtiment(s) mal formé(s), gardé(s) par leur contour")
    return res


def batiments(ctx):
    """Les boîtes, et les triangles des grands bâtiments compliqués."""
    V = sorted((v for v in volumes(ctx) if v[0].area >= SURFACE_MIN), key=lambda v: -v[0].area)
    vide = (np.zeros((0, 3, 3)), np.zeros((0, 3, 3)))
    if not V:
        return None, vide
    arbre = shapely.STRtree([v[0] for v in V])
    B, T, C = [], [], []
    for k, (q, zb, zh, toit, mur) in enumerate(V):
        P, a, b, juste = rectangle(q)
        if P is None:
            continue
        if juste or q.area < GRAND:
            m = murs(P, zb, np.full(4, zh))
            vus = visibles(m, V, arbre, k).reshape(2, 4).any(0)      # quads() range les premiers triangles, puis les seconds
            pans = min(a, b) < PENTE_MAX
            B.append((P.mean(0), P[1] - P[0], a, b, zb, zh, int(vus @ [1, 2, 4, 8]) | (16 if pans else 0), toit, mur))
        else:
            t, estmur = extrusion(q, zb, zh)
            garde = np.ones(len(t), bool)
            garde[estmur] = visibles(t[estmur], V, arbre, k)
            T.append(t[garde])
            c = np.where(estmur[garde][:, None], np.asarray(mur, float), np.asarray(toit, float))
            C.append(np.repeat(c[:, None, :], 3, 1))
    return code_boites(B), (np.concatenate(T), np.concatenate(C)) if T else vide


def rectangle(q):
    """Rectangle orienté de même surface que l'emprise, premier côté le plus long. `juste` : l'emprise est déjà presque ce rectangle."""
    r = q.minimum_rotated_rectangle
    if r.geom_type != "Polygon":
        return None, 0, 0, False
    P = np.asarray(shapely.geometry.polygon.orient(r).exterior.coords)[:-1, :2]
    a, b = np.linalg.norm(P[1] - P[0]), np.linalg.norm(P[2] - P[1])
    if a < b:
        P, a, b = np.roll(P, -1, 0), b, a
    plein = q.area / max(r.area, 1e-6)
    if plein < ORIENTATION:
        k = plein ** 0.5
        c = np.asarray(q.centroid.coords[0])
        P, a, b = c + (P - P.mean(0)) * k, a * k, b * k
    return P, a, b, plein >= ORIENTATION


def code_boites(B):
    """Un tableau par grandeur : la compression y gagne. Centre au quart de mètre, angle sur 256 pas d'un demi-tour, dimensions en demi-mètres."""
    if not B:
        return None
    c = np.array([b[0] for b in B])
    d = np.array([b[1] for b in B])
    zb, zh = np.array([b[4] for b in B]), np.array([b[5] for b in B])
    pas = np.round(np.arctan2(d[:, 1], d[:, 0]) / np.pi * 256).astype(int) % 512
    angle, demi = pas % 256, pas >= 256                          # l'angle est gardé modulo un demi-tour : murs 0-2 et 1-3 échangés
    masque = np.array([b[6] for b in B])
    masque = np.where(demi, (masque & 16) | ((masque & 3) << 2) | ((masque & 12) >> 2), masque)
    u8 = lambda v: np.clip(np.round(v), 0, 255).astype("u1")
    coul = lambda i: u8(np.array([np.asarray(b[i], float) for b in B]) * 255).ravel()
    u16 = lambda v, bas=0: np.clip(np.round(v), bas, 65535).astype("<u2")
    dim = lambda i: u16(np.array([b[i] for b in B]) * 2, 1)
    return dict(n=len(B), x=u16(c[:, 0] * 4), y=u16(c[:, 1] * 4), a=angle.astype("u1"), l=dim(2), w=dim(3),
                z=u16(zb * 5), h=u8((zh - zb) * 4), m=masque.astype("u1"), toit=coul(7), mur=coul(8))


def extrusion(q, zb, zh):
    """Murs et toit plat sur le vrai contour."""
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


def visibles(tri, V, arbre, k):
    """Écarte les murs mitoyens : milieu du mur, poussé de 40 cm vers le dehors, à l'intérieur d'un voisin au moins aussi haut."""
    if not len(tri):
        return np.zeros(0, bool)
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
