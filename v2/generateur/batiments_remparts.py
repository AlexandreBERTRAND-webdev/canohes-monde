"""Remparts, escarpes et contrescarpes des places fortes. La BD TOPO n'en a presque aucun : ils sont lus sur le terrain laser au mètre, où un mur est une
marche raide. Zones à relever dans styles/batiments.json, « fortifications » (centre et rayon : hors zone, une falaise passerait pour un mur)."""
import numpy as np
import shapely
from scipy import ndimage as ndi
from batiments_facades import uv_mur
from batiments_maille import ETAGE, T, Maille
from batiments_styles import MUR, S, hexa
import roulable

RAIDE, HAUT_MIN = 1.5, 2.6                                     # pente (m par m) et hauteur à partir desquelles une marche est un mur
FENETRE = 2                                                    # m cherchés de part et d'autre pour lire le haut et le bas
FRUIT = 0.09                                                   # inclinaison du parement
UNI = T["UNI"]
TERRE = np.array([0.51, 0.48, 0.33])                          # glacis entre le chemin de ronde et le terrain : terre et herbe sèche, jamais de la pierre


def zones(ctx):
    """Places fortes qui touchent le bloc, centre en local."""
    res = []
    for z in S.get("fortifications", []):
        if isinstance(z, dict):
            x, y, r = z["x"] - ctx.XO, z["y"] - ctx.YO, z["rayon"]
            if -r < x < ctx.COTE + r and -r < y < ctx.COTE + r:
                res.append({**z, "x": x, "y": y})
    return res


def releve(ctx, z, deja=()):
    """Lignes de murs d'une zone, sans ce qui tombe dans les zones de `deja` : [(points (n, 2), bas (n,), haut (n,))], le vide à droite du sens de parcours."""
    from skimage.measure import find_contours
    bord = ctx.COTE + ctx.MARGE
    c0, r0 = max(0, int(z["x"] - z["rayon"] + ctx.MARGE)), max(0, int(bord - z["y"] - z["rayon"]))
    g = ctx.mnt[r0:max(0, int(bord - z["y"] + z["rayon"])), c0:max(0, int(z["x"] + z["rayon"] + ctx.MARGE))]
    if min(g.shape) < 12:
        return []
    haut, bas = ndi.maximum_filter(g, 2 * FENETRE + 1), ndi.minimum_filter(g, 2 * FENETRE + 1)
    pente = np.hypot(*np.gradient(g))
    x, y = np.arange(g.shape[1]) + c0 + 0.5 - ctx.MARGE, bord - (np.arange(g.shape[0])[:, None] + r0 + 0.5)
    dans = lambda q: np.hypot(x - q["x"], y - q["y"]) < q["rayon"]
    masque = ndi.binary_dilation((pente > RAIDE) & (haut - bas > HAUT_MIN), iterations=1) & dans(z)
    for q in deja:
        masque &= ~dans(q)
    lu = lambda G, P: ndi.map_coordinates(G, [bord - P[:, 1] - 0.5 - r0, P[:, 0] + ctx.MARGE - 0.5 - c0], order=1, mode="nearest")
    res = []
    for c in find_contours(g - (haut + bas) / 2, 0.0, mask=masque):
        P = np.c_[c[:, 1] + c0 + 0.5 - ctx.MARGE, bord - (c[:, 0] + r0 + 0.5)]
        if np.hypot(*np.diff(P, axis=0).T).sum() < 9:
            continue
        P = lisse(P)
        n = normales(P)
        if np.mean(lu(g, P + 1.5 * n) - lu(g, P - 1.5 * n)) > 0:
            P = P[::-1]
            n = normales(P)
        res.append((P, ndi.median_filter(lu(bas, P + n), 3, mode="nearest"), ndi.median_filter(lu(haut, P - n), 3, mode="nearest")))
    return res


def lisse(P):
    """Tracé tendu : les marches d'escalier de la grille disparaissent, les angles des bastions restent."""
    import shapely
    q = np.asarray(shapely.LineString(P).simplify(0.85).coords)
    pas = [q[:1]]
    for a, b in zip(q[:-1], q[1:]):
        k = max(1, int(round(np.hypot(*(b - a)) / 7)))
        pas.append(a + (b - a) * (np.arange(1, k + 1) / k)[:, None])
    return np.concatenate(pas)


def normales(P):
    """Normale moyenne à chaque point, vers la droite du parcours, allongée dans les angles pour garder l'épaisseur."""
    d = np.diff(P, axis=0)
    d /= np.maximum(np.hypot(*d.T), 1e-6)[:, None]
    n = np.c_[d[:, 1], -d[:, 0]]
    fermee = np.hypot(*(P[0] - P[-1])) < 0.1
    a, b = np.concatenate([n[-1:] if fermee else n[:1], n]), np.concatenate([n, n[:1] if fermee else n[-1:]])
    m = a + b
    m /= np.maximum(np.hypot(*m.T), 0.3)[:, None]
    return m / np.maximum((m * b).sum(1), 0.5)[:, None]


def avance(ctx, P, n, bas, haut):
    """Décalage du parement vers le vide : le relief affiché, plus doux que le vrai (grille de 5 m), ne doit pas noyer le mur."""
    s = np.arange(0, 5.1, 0.5)
    z = np.stack([ctx.z(P + n * d) for d in s])
    ok = z < bas + 0.25 * (haut - bas)
    d = np.where(ok.any(0), s[ok.argmax(0)], 3.0)
    return ndi.uniform_filter1d(ndi.maximum_filter1d(d, 3, mode="nearest"), 3, mode="nearest")


def mur(M, z, a, b):
    """Un pan de rempart entre deux points a et b = (pied, tête, bas, haut, bord du chemin, raccord au terrain, altitude du raccord) : parement, cordon, parapet et chemin de ronde."""
    (pa, ta, ba, ha, ma, ra, za), (pb, tb, bb, hb, mb, rb, zb) = a, b
    L, col, mat = float(np.hypot(*(tb - ta))), z["col"], 32 * MUR[z["matiere"]]
    n = np.array([(tb - ta)[1], -(tb - ta)[0]]) / max(L, 1e-6)
    uv = lambda s, h: uv_mur(min(s / 3, 25), min(h / ETAGE, 5.8))
    M.quad("murs", [*pa, ba - 1.2], [*pb, bb - 1.2], [*tb, hb], [*ta, ha], uv(0, -1.2), uv(L, -1.2), uv(L, hb - bb), uv(0, ha - ba), col, T["AVEUGLE"] + mat)
    if z.get("cordon", True):                                    # cordon de pierre, à la naissance du parapet
        e, clair = n * 0.16, np.clip(col * 1.08, 0, 1)
        M.quad("murs", [*(ta + e), ha - 0.12], [*(tb + e), hb - 0.12], [*(tb + e), hb + 0.12], [*(ta + e), ha + 0.12], (0, 0), (L, 0), (L, .24), (0, .24), clair, UNI + mat)
        M.quad("murs", [*(ta + e), ha + 0.12], [*(tb + e), hb + 0.12], [*tb, hb + 0.12], [*ta, ha + 0.12], (0, 0), (L, 0), (L, .16), (0, .16), clair, UNI + mat)
        M.quad("murs", [*ta, ha - 0.12], [*tb, hb - 0.12], [*(tb + e), hb - 0.12], [*(ta + e), ha - 0.12], (0, 0), (L, 0), (L, .16), (0, .16), clair * 0.6, UNI + mat)
    p, ep = z.get("parapet", 1.0), 0.55
    ia, ib = ta - n * ep, tb - n * ep
    quad = lambda q, w, c, sty=UNI + mat: M.quad("murs", *q, (0, 0), (L, 0), (L, w), (0, w), c, sty)
    if p:
        quad([[*ta, ha], [*tb, hb], [*tb, hb + p], [*ta, ha + p]], p, col)
        quad([[*ta, ha + p], [*tb, hb + p], [*ib, hb + p], [*ia, ha + p]], ep, col)
        quad([[*ib, hb - 0.1], [*ia, ha - 0.1], [*ia, ha + p], [*ib, hb + p]], p, col * 0.92)
    quad([[*(ia if p else ta), ha + 0.03], [*(ib if p else tb), hb + 0.03], [*mb, hb + 0.03], [*ma, ha + 0.03]], 1.6, np.clip(col * 0.9, 0, 1))
    quad([[*ma, ha + 0.03], [*mb, hb + 0.03], [*rb, zb], [*ra, za]], 3.0, TERRE, UNI + 32 * MUR["rustique"])


def construire(ctx, site):
    """Pans de remparts du bloc, prêts à ranger par lots : [(x, y, {couche: [(paquet, triangles)]})]."""
    pieces, pleins = [], []
    Z = zones(ctx)
    for k, z in enumerate(Z):
        z["col"] = np.array(hexa(z["teinte"]))
        total = 0.0
        for P, bas, haut in releve(ctx, z, Z[:k]):
            n = normales(P)
            d = avance(ctx, P, n, bas, haut)[:, None]
            tete, pied, chemin, raccord = P + n * d, P + n * (d + FRUIT * (haut - bas)[:, None]), P + n * (d - 1.6), P - n * 4.0
            zr = np.minimum(ctx.z(raccord), haut) - 0.05
            bat = site.voisin(P)[0] > 0
            route = np.array([site.vers_rue(p)[0] < 4.2 for p in P])
            for i in range(len(P) - 1):
                x, y = (P[i] + P[i + 1]) / 2
                if bat[i] and bat[i + 1] or route[i] or route[i + 1] or not (0 <= x < ctx.COTE and 0 <= y < ctx.COTE):
                    continue
                M = Maille()
                mur(M, z, *((pied[k], tete[k], bas[k], haut[k], chemin[k], raccord[k], zr[k]) for k in (i, i + 1)))
                pieces.append((x, y, {c: [(0, t)] for c, t in M.rendu().items()}))
                total += float(np.hypot(*(P[i + 1] - P[i])))
                pleins.append(shapely.convex_hull(shapely.MultiPoint(np.array([pied[i], pied[i + 1], *(tete[i:i + 2] - n[i:i + 2] * 0.55)]))))      # du pied du mur au dos du parapet
        ctx.journal("remparts :", z["nom"], round(total), "m")
    if pleins:
        roulable.obstacle(ctx, pleins)
    return pieces
