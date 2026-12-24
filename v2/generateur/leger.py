"""Version légère du bloc (l.bin), affichée au-delà du détail : volumes des bâtiments, plans d'eau. Le relief à 20 m est écrit par export.py,
les arbres clairsemés par le domaine Nature (ctx.leger["arbres"]). Budget : 150 Ko en moyenne par bloc.

Bâtiments : presque tous les volumes tiennent dans une boîte (position, angle, longueur, largeur, hauteur, forme et montée du toit, deux couleurs, 18 octets)
que le jeu transforme en murs et toit (src/rendu/loinbati.js). Seuls les grands volumes de forme compliquée gardent leurs triangles (couche « bati »).
Les boîtes sont rangées de la plus grande à la plus petite : de loin, le jeu ne dessine que le début de la liste."""
from types import SimpleNamespace

import numpy as np
import shapely
from shapely.geometry import Polygon, box

import batiments_couverture as CO
import batiments_loin as LO
import export
from contexte import quads, triangule

SURFACE_MIN = 45.0                                              # m2 : plus petit, un bâtiment ne se voit pas à 1 km
GRAND = 350.0                                                   # m2 : au-delà, une forme compliquée garde son vrai contour
MUR = np.array([0.86, 0.80, 0.70])
FORMES = dict(plat=0, deux=16, croupe=32, pan=48)               # forme du toit d'une boîte, dans son octet m ; 64 : le pan monte de l'autre côté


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
    """(polygone, z bas, volume, couleur du mur), volume : comme batiments_loin.Corps. Ceux du domaine Bâtiments s'il les fournit, sinon l'emprise BD TOPO sous un toit à deux pans."""
    if getattr(ctx, "_bati", None):
        import batiments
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
                res.append((q, float(z.min()) - 1, simple(q, float(np.median(z)) + h, ctx.teinte(c.x, c.y, 3)), MUR * (0.9 + 0.2 * ((c.x * 7.3) % 1))))
    return res


def simple(q, h, col, plat=False):
    return SimpleNamespace(q=q, h=h, genre="plat" if plat or q.area > 600 else "deux", pente=0.3, sens=None, m=SimpleNamespace(col=col), pans=None)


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
            res += [(s, zb, simple(s, float(aires @ hauts / aires.sum()), b.coltoit, b.plat), b.col) for s in B.F.polygones(b.g.simplify(1.0), 20)]
            simples += 1
    ctx.journal("léger :", simples, "bâtiment(s) mal formé(s), gardé(s) par leur contour")
    return res


def batiments(ctx):
    """Les boîtes, et les triangles des grands volumes compliqués."""
    V = sorted((v for v in volumes(ctx) if v[0].area >= SURFACE_MIN), key=lambda v: -v[0].area)
    vide = (np.zeros((0, 3, 3)), np.zeros((0, 3, 3)))
    if not V:
        return None, vide
    arbre = shapely.STRtree([v[0] for v in V])
    B, T, C = [], [], []
    for k, (q, zb, c, mur) in enumerate(V):
        r = LO.rectangle(q, c.sens)
        if r is None:
            continue
        P, a, l, juste = r
        if juste or q.area < GRAND:
            ze, zf = LO.versants(c, a, l)
            m = murs(P, zb, np.array([ze, ze, zf, zf]) if c.genre == "pan" else np.full(4, ze))
            vus = visibles(m, V, arbre, k).reshape(2, 4).any(0)      # quads() range les premiers triangles, puis les seconds
            B.append((P.mean(0), P[1] - P[0], a, l, zb, ze, zf, int(vus @ [1, 2, 4, 8]) | FORMES[c.genre], CO.de_loin(c.m), mur))
        else:
            t, estmur = extrusion(q, zb, c)
            garde = np.ones(len(t), bool)
            garde[estmur] = visibles(t[estmur], V, arbre, k)
            T.append(t[garde])
            coul = np.where(estmur[garde][:, None], np.asarray(mur, float), CO.de_loin(c.m))
            C.append(np.repeat(coul[:, None, :], 3, 1))
    return code_boites(B), (np.concatenate(T), np.concatenate(C)) if T else vide


def code_boites(B):
    """Un tableau par grandeur : la compression y gagne. Centre au quart de mètre, angle sur 256 pas d'un demi-tour, dimensions en demi-mètres.
    l : côté du faîtage ; w : côté de la pente ; h : hauteur des murs à l'égout ; p : montée du toit, en décimètres."""
    if not B:
        return None
    c = np.array([b[0] for b in B])
    d = np.array([b[1] for b in B])
    zb, ze, zf = (np.array([b[i] for b in B]) for i in (4, 5, 6))
    pas = np.round(np.arctan2(d[:, 1], d[:, 0]) / np.pi * 256).astype(int) % 512
    angle, demi = pas % 256, pas >= 256                          # l'angle est gardé modulo un demi-tour : murs 0-2 et 1-3 échangés, pan retourné
    masque = np.array([b[7] for b in B])
    forme = masque & 48
    masque = np.where(demi, forme | np.where(forme == 48, 64, 0) | ((masque & 3) << 2) | ((masque & 12) >> 2), masque)
    u8 = lambda v: np.clip(np.round(v), 0, 255).astype("u1")
    coul = lambda i: u8(np.array([np.asarray(b[i], float) for b in B]) * 255).ravel()
    u16 = lambda v, bas=0: np.clip(np.round(v), bas, 65535).astype("<u2")
    dim = lambda i: u16(np.array([b[i] for b in B]) * 2, 1)
    return dict(n=len(B), x=u16(c[:, 0] * 4), y=u16(c[:, 1] * 4), a=angle.astype("u1"), l=dim(2), w=dim(3),
                z=u16(zb * 5), h=u8((ze - zb) * 4), p=u8((zf - ze) * 10), m=masque.astype("u1"), toit=coul(8), mur=coul(9))


def extrusion(q, zb, c):
    """Murs sur le vrai contour, et toit : une terrasse, ou les vrais pans."""
    if c.genre == "plat" or not c.pans:
        P = np.asarray(shapely.geometry.polygon.orient(q).exterior.coords)[:-1, :2]
        m, t = murs(P, zb, np.full(len(P), c.h)), triangule(q)
        t = np.dstack([t, np.full(t.shape[:2], c.h)])
    else:
        z = lambda pl, X: X[..., 0] * pl[0] + X[..., 1] * pl[1] + pl[2]
        t = np.concatenate([np.dstack([t, z(pl, t)]) for t, pl in ((triangule(w), pl) for w, pl in c.pans) if len(t)])
        u = shapely.union_all([w for w, _ in c.pans])
        m = []
        for w in getattr(u, "geoms", [u]):
            P = np.asarray(shapely.geometry.polygon.orient(w).exterior.coords)[:-1, :2]
            X = shapely.points(P)
            m.append(murs(P, zb, np.max([np.where(shapely.distance(w2, X) < 0.05, z(pl, P), -999) for w2, pl in c.pans], 0)))
        m = np.concatenate(m)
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
        if j != k and V[j][2].h > haut[i] - 0.8:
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
