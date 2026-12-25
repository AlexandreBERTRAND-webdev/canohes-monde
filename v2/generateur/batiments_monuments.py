"""Bâtiments monumentaux ou biscornus : volumes de forme libre.

On sépare dans le laser les surfaces continues (nef, bas-côtés, clocher, tours, donjon, terrasses, chemin de ronde) aux endroits où la
hauteur saute, on les transforme en polygones qui partagent leurs bords, puis chaque surface reçoit son toit comme un bâtiment ordinaire."""
import numpy as np
import shapely
from scipy import ndimage as ndi
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
import batiments_formes as F

SAUT = 0.75                                                    # différence de hauteur entre deux pixels voisins (0,5 m) qui sépare deux volumes
MIETTE = 5.0                                                   # surface minimale d'un volume, en m2


def surfaces(z, m):
    """Étiquettes (1..n) des surfaces continues dans le masque m ; les miettes rejoignent la voisine de hauteur la plus proche."""
    n = m.size
    idx = np.arange(n).reshape(m.shape)
    paires = []
    for a, b in ((np.s_[:, :-1], np.s_[:, 1:]), (np.s_[:-1], np.s_[1:])):
        ok = m[a] & m[b] & (np.abs(z[a] - z[b]) < SAUT)
        paires.append((idx[a][ok], idx[b][ok]))
    i, j = np.concatenate([p[0] for p in paires]), np.concatenate([p[1] for p in paires])
    _, l = connected_components(coo_matrix((np.ones(len(i)), (i, j)), shape=(n, n)), directed=False)
    l = l.reshape(m.shape)
    vals, l = np.unique(np.where(m, l + 1, 0), return_inverse=True)
    l = l.reshape(m.shape)
    if vals[0] != 0:
        l += 1
    # chaque vraie surface s'étend aux miettes voisines, au plus près en hauteur
    t = np.bincount(l.ravel())
    grand = t * 0.25 >= MIETTE
    grand[0] = False
    g = np.where(grand[l], l, 0)
    for _ in range(40):
        vide = m & (g == 0)
        if not vide.any() or not (g > 0).any():
            break
        mieux, ecart = np.zeros_like(g), np.full(z.shape, np.inf)
        for ax in (0, 1):
            for s in (1, -1):
                v, zv = np.roll(g, s, ax), np.roll(z, s, ax)
                e = np.where(v > 0, np.abs(zv - z), np.inf)
                k = e < ecart
                mieux[k], ecart[k] = v[k], e[k]
        g = np.where(vide & np.isfinite(ecart), mieux, g)
    _, g = np.unique(g, return_inverse=True)
    return g.reshape(m.shape)


def lisse(l):
    """Vote majoritaire 3 x 3 : contours moins dentelés."""
    n = l.max() + 1
    if n > 80:
        return l
    v = np.stack([ndi.uniform_filter((l == k).astype(np.float32), 3) for k in range(n)])
    v[0] = 0
    return np.where(l > 0, v.argmax(0), 0)


def morceaux(l, x0, y1, g, tol=0.65):
    """Polygones des étiquettes, bords communs simplifiés ensemble, découpés par l'emprise exacte g."""
    from rasterio import features
    from rasterio.transform import from_origin
    plein = ndi.distance_transform_edt(l == 0, return_distances=False, return_indices=True)
    l = l[tuple(plein)]                                          # on déborde de l'emprise, qui donnera le bord exact
    par = {}
    for s, v in features.shapes(l.astype("int32"), transform=from_origin(x0, y1, 0.5, 0.5)):
        par.setdefault(int(v), []).append(shapely.geometry.shape(s))
    P = shapely.coverage_simplify(np.array([shapely.union_all(v) for v in par.values()]), tol)
    return [q for p in P for q in F.polygones(shapely.make_valid(p).intersection(g), 0.6)]


def dans_l_axe(l, x0, y1, g, ang):
    """Les mêmes étiquettes sur une grille tournée dans l'axe du bâtiment : (étiquettes, x0, y1). Sur la grille nord-sud du laser, un mur en biais monte en escalier d'un pixel."""
    a, b, c, d = F.tourne_poly(g, ang).bounds
    x, y = a - 1.5, d + 1.5
    X, Y = np.meshgrid(np.arange(x + 0.25, c + 1.5, 0.5), np.arange(y - 0.25, b - 1.5, -0.5))
    P = F.tourne(np.column_stack([X.ravel(), Y.ravel()]), -ang)
    plein = l[tuple(ndi.distance_transform_edt(l == 0, return_distances=False, return_indices=True))]
    i, j = np.clip(((y1 - P[:, 1]) / 0.5).astype(int), 0, l.shape[0] - 1), np.clip(((P[:, 0] - x0) / 0.5).astype(int), 0, l.shape[1] - 1)
    return plein[i, j].reshape(X.shape), x, y


def aligne(l, long=9):
    """Vote majoritaire le long de chaque axe, sur 4,5 m : le bord d'un volume devient une ligne droite, ses coins restent des coins."""
    n = l.max() + 1
    if n > 60:
        return l
    for ax in (1, 0):
        v = np.stack([ndi.uniform_filter1d((l == k).astype(np.float32), long, axis=ax, mode="nearest") for k in range(1, n)])
        l = v.argmax(0) + 1
    return l


def droits(l, x0, y1, g, ang, tol=0.8):
    """Polygones des étiquettes d'un grand bâtiment ordinaire, aux bords droits : redressés dans son axe, puis chaque frontière entre deux volumes est tendue d'un nœud à l'autre. None si le découpage se croise."""
    from rasterio import features
    from rasterio.transform import from_origin
    l, x, y = dans_l_axe(l, x0, y1, g, ang)
    l = aligne(l)
    F_ = [shapely.geometry.shape(s) for s, _ in features.shapes(l.astype("int32"), transform=from_origin(x, y, 0.5, 0.5))]
    q = F.tourne_poly(g, ang)
    if len(F_) < 2:
        return [g]
    arcs = shapely.line_merge(shapely.unary_union([p.boundary for p in F_]))
    P = shapely.get_parts(shapely.polygonize([shapely.simplify(a, tol) for a in shapely.get_parts(arcs)]))
    R = [r for p in P for r in F.polygones(shapely.make_valid(p).intersection(q), 0.6)]
    if not R or abs(sum(r.area for r in R) - q.area) > 0.01 * q.area:
        return None
    return [F.tourne_poly(r, -ang) for r in R]


def volumes(ctx, b, sl, m, z, reste=40):
    """Modèles de toit d'un monument. z : laser de la tranche sl ; m : masque de l'emprise."""
    k = 3
    M, Z = np.pad(m, k), np.pad(z, k, mode="edge")
    l = lisse(surfaces(Z, M))
    if l.max() < 1:
        return None
    x0, y1 = (sl[1].start - k) * 0.5 - ctx.MARGE, ctx.COTE + ctx.MARGE - (sl[0].start - k) * 0.5
    r, c = np.nonzero(M)
    P = np.column_stack([x0 + (c + 0.5) * 0.5, y1 - (r + 0.5) * 0.5])
    h = Z[r, c].astype(float)
    res = []
    L = None if b.monument else droits(l, x0, y1, b.g, b.ang)
    L = L or morceaux(l, x0, y1, b.g)
    aire = sum(q.area for q in L) or 1
    for q in L:
        d = shapely.contains_xy(q.buffer(-0.45), P[:, 0], P[:, 1])
        if d.sum() < 6:
            d = shapely.contains_xy(q, P[:, 0], P[:, 1])
        if d.sum() < 3:
            o = int(np.argmin(np.hypot(*(P - np.asarray(q.representative_point().coords[0])).T)))
            d = np.arange(len(P)) == o
        n = int(d.sum())
        if n < 30:
            mo = F.Modele("plat", [[0, 0, float(np.median(h[d]))]], 0.01, 1)
            mo.ang = b.ang
            mo.Q, mo.n = F.tourne_poly(q, b.ang), n
            res.append(mo)
        else:
            res += F.decoupe(P[d], h[d], q, max(1, min(14, int(round(reste * q.area / aire)) + 1)), 1.2, 6.0, 0.14)
    return res
