"""Couronnements de monuments que l'ajustement des toits ne sait pas dire : coupoles et campanile de fer.
Liste, positions (Lambert 93) et mesures dans styles/batiments.json, « ornements » : tout est lu sur le laser, sauf le dessin de la ferronnerie."""
import math
import numpy as np
import shapely
from batiments_maille import T, Maille
from batiments_styles import MUR, S, hexa

FER = [0.17, 0.17, 0.18]


def du_bloc(ctx, marge=0.0):
    """Ornements du bloc, avec leur position locale."""
    res = []
    for o in S["ornements"]:
        if not isinstance(o, dict):
            continue
        x, y = o["x"] - ctx.XO, o["y"] - ctx.YO
        if -marge <= x < ctx.COTE + marge and -marge <= y < ctx.COTE + marge:
            res.append({**o, "x": x, "y": y})
    return res


def ecrete(ctx, b, tourne):
    """Aplatit, au pied d'une coupole, les volumes du bâtiment que la coupole remplace. tourne : passage au repère de chaque modèle."""
    for o in du_bloc(ctx, 60):
        if "rayon" not in o or not b.g.dwithin(shapely.Point(o["x"], o["y"]), 0.5):
            continue
        zone = shapely.Point(o["x"], o["y"]).buffer(o.get("emprise", o["rayon"] * 1.3))
        for m in b.modeles:
            if m.Q.intersection(tourne(zone, m.ang)).area > 0.4 * m.Q.area:
                m.genre, m.plans = "plat", np.array([[0.0, 0.0, o["z"]]])


def couronne(M, o, R0, R1, z0, z1, col, n=20):
    """Tronc de cône d'axe vertical entre deux cercles."""
    a = np.linspace(0, 2 * math.pi, n + 1)
    p = lambda r, z, t: (o["x"] + r * math.cos(t), o["y"] + r * math.sin(t), z)
    for t, s in zip(a[:-1], a[1:]):
        q = [p(R0, z0, t), p(R0, z0, s), p(R1, z1, s), p(R1, z1, t)]
        uv = [(t * R0, z0 % 8), (s * R0, z0 % 8), (s * R0, z1 % 8 + 8 * (z1 // 8 > z0 // 8)), (t * R0, z1 % 8 + 8 * (z1 // 8 > z0 // 8))]
        M.quad("murs", *q, *uv, col, T["UNI"] + 32 * MUR["enduit"])


def coupole(M, o):
    """Tambour cylindrique, corniche et calotte."""
    R, z, col = o["rayon"], o["z"] + o.get("tambour", 0), np.array(hexa(o["teinte"]))
    mur = np.array(hexa(o["mur"]))
    if o.get("tambour"):
        couronne(M, o, R, R, o["z"] - 0.3, z, mur)
        couronne(M, o, R, R + 0.18, z, z + 0.12, mur)
        couronne(M, o, R + 0.18, R - 0.05, z + 0.12, z + 0.2, mur)
    A = np.linspace(0, math.pi / 2, 8)
    for a, b in zip(A[:-1], A[1:]):
        couronne(M, o, R * math.cos(a), R * math.cos(b), z + o["hauteur"] * math.sin(a), z + o["hauteur"] * math.sin(b), col)


def barre(M, a, b, e):
    """Barre de fer carrée entre deux points."""
    a, b = np.array(a, float), np.array(b, float)
    d = (b - a) / np.linalg.norm(b - a)
    u = np.cross(d, [0, 0, 1.0]) if abs(d[2]) < 0.95 else np.array([1.0, 0, 0])
    u = u / np.linalg.norm(u) * e / 2
    v = np.cross(d, u)
    c = [u + v, v - u, -u - v, u - v]
    for i in range(4):
        p, q = c[i], c[(i + 1) % 4]
        M.quad("murs", a + p, a + q, b + q, b + p, (0, 0), (e, 0), (e, 1), (0, 1), FER, T["UNI"] + 32 * MUR["beton"])


def campanile(M, o):
    """Cage de fer forgé posée sur la tour, resserrée en couronne, avec sa cloche."""
    c, h, z, cap = o["cote"] / 2, o["hauteur"], o["z"], math.radians(o["cap"])
    ex, ey = np.array([math.cos(cap), math.sin(cap)]), np.array([-math.sin(cap), math.cos(cap)])
    p = lambda i, j, k: [*(np.array([o["x"], o["y"]]) + ex * i * c + ey * j * c), z + k * h]
    coins = [(1, 1), (-1, 1), (-1, -1), (1, -1)]
    milieux = [(0, 1), (-1, 0), (0, -1), (1, 0)]
    for i, j in coins:
        barre(M, p(i, j, 0), p(i, j, .55), .16)
        for (r, k), (r2, k2) in zip(((1, .55), (.86, .70), (.45, .80)), ((.86, .70), (.45, .80), (.06, .90))):
            barre(M, p(i * r, j * r, k), p(i * r2, j * r2, k2), .11)
    for i, j in milieux:
        barre(M, p(i, j, 0), p(i, j, .55), .09)
        barre(M, p(i, j, .55), p(i * .06, j * .06, .86), .09)
    for k in (.18, .36, .55):
        for (i, j), (i2, j2) in zip(coins, coins[1:] + coins[:1]):
            barre(M, p(i, j, k), p(i2, j2, k), .10)
    barre(M, p(0, 0, .86), p(0, 0, 1), .10)
    barre(M, p(-.18, 0, .95), p(.18, 0, .95), .08)
    zc, bronze = z + .20 * h, [0.33, 0.36, 0.27]
    for (r, k), (r2, k2) in zip(((.62, 0), (.50, .25), (.40, .8)), ((.50, .25), (.40, .8), (.05, 1.05))):
        couronne(M, o, r, r2, zc + k, zc + k2, bronze, 12)


def construire(ctx):
    """Pose les ornements du bloc. Renvoie leur nombre."""
    L = du_bloc(ctx)
    M = Maille()
    M.marque = "ornement"
    for o in L:
        (campanile if o["genre"] == "campanile" else coupole)(M, o)
    for couche, (p, uv, col, sty) in M.rendu().items():
        ctx.ajoute(couche, p, col=col, uv=uv, sty=sty)
    return len(L)
