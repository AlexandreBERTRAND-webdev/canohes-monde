"""Grand four solaire d'Odeillo : miroir parabolique de 54 m sur 40 m plaqué sur la façade nord du laboratoire, et champ d'héliostats.
Le laboratoire et la tour du foyer viennent du relevé courant (batiments_releve) ; ici, seulement ce qu'une façade verticale ne sait pas dire.
Mesures : dimensions publiées par le CNRS (54 m x 40 m, focale 18 m), position et sommet lus sur le laser."""
import math
import numpy as np
from scipy import ndimage as ndi
from shapely.geometry import Polygon, box
from batiments_maille import T, Maille
from batiments_styles import MUR

CENTRE = (620091.0, 6155364.3)                                 # Lambert 93 du sommet de la parabole
FOCALE, DEMI_LARGEUR = 18.0, 27.0
AXE, BAS, HAUT = 1549.0, 1533.5, 1574.0                        # altitudes : axe du foyer, bord inférieur, bord supérieur
CHAMP = (55, 130, 1455, 1690)                                  # zone des héliostats dans le bloc 310_3077 (m)
METAL = T["UNI"] + 32 * MUR["bardage"]


def present(ctx):
    return 0 <= CENTRE[0] - ctx.XO < ctx.COTE and 0 <= CENTRE[1] - ctx.YO < ctx.COTE


def recule(ctx, g, p):
    """Retouche les emprises du laboratoire et de la salle basse : leurs murs passeraient à travers le miroir."""
    cle = str(p.get("cleabs"))[-3:]
    if cle not in ("678", "663") or not str(p.get("cleabs")).startswith("BATIMENT0000002498620"):
        return g
    x0, y0 = CENTRE[0] - ctx.XO, CENTRE[1] - ctx.YO
    decale = -1.0 if cle == "678" else 4.0                      # laboratoire derrière le miroir, salle basse devant
    X = np.linspace(-45, 45, 31)
    courbe = [(x0 + x, y0 + decale + x * x / (4 * FOCALE)) for x in X]
    devant = Polygon(courbe + [(x0 + 45, y0 + 90), (x0 - 45, y0 + 90)])
    q = g.difference(devant) if cle == "678" else g.intersection(devant)
    q = max(getattr(q, "geoms", [q]), key=lambda s: s.area)
    return q if q.geom_type == "Polygon" and q.area > 50 else g


def miroir(M, x0, y0):
    """Paraboloïde d'axe horizontal tourné vers le nord, en facettes ; dos en tôle."""
    X = np.linspace(-DEMI_LARGEUR, DEMI_LARGEUR, 23)
    Z = np.linspace(BAS, HAUT, 17)
    p = lambda x, z, d=0.0: np.array([x0 + x, y0 - d + (x * x + (z - AXE) ** 2) / (4 * FOCALE), z])
    for xa, xb in zip(X[:-1], X[1:]):
        for za, zb in zip(Z[:-1], Z[1:]):
            uv = [(xa + 40, za - BAS), (xb + 40, za - BAS), (xb + 40, zb - BAS), (xa + 40, zb - BAS)]
            M.quad("murs", p(xb, za), p(xa, za), p(xa, zb), p(xb, zb), uv[1], uv[0], uv[3], uv[2], [0.8, 0.85, 0.9], T["MIROIR"])
            M.quad("murs", p(xa, za, .5), p(xb, za, .5), p(xb, zb, .5), p(xa, zb, .5), *uv, [0.72, 0.74, 0.75], METAL)
    for xa, xb in zip(X[:-1], X[1:]):                            # toit entre le haut du miroir et le laboratoire
        q = [p(xa, HAUT, .4), p(xa, HAUT, 11), p(xb, HAUT, 11), p(xb, HAUT, .4)]
        M.quad("murs", *q, (0, 0), (0, 11), (2, 11), (2, 0), [0.8, 0.8, 0.79], METAL)
    for z in (BAS, HAUT):                                        # tranche haute et basse
        for xa, xb in zip(X[:-1], X[1:]):
            q = [p(xa, z), p(xb, z), p(xb, z, .5), p(xa, z, .5)]
            M.quad("murs", *(q if z == BAS else q[::-1]), (0, 0), (1, 0), (1, 1), (0, 1), [0.72, 0.74, 0.75], METAL)
    for s, x in ((1, DEMI_LARGEUR), (-1, -DEMI_LARGEUR)):
        for za, zb in zip(Z[:-1], Z[1:]):
            q = [p(x, za, .5), p(x, za), p(x, zb), p(x, zb, .5)]
            M.quad("murs", *(q if s > 0 else q[::-1]), (0, 0), (1, 0), (1, 1), (0, 1), [0.72, 0.74, 0.75], METAL)


def heliostats(ctx):
    """Positions des héliostats : taches de quelques mètres carrés posées dans le champ, lues sur le laser."""
    xa, xb, ya, yb = CHAMP
    r0, c0 = int((ctx.COTE + ctx.MARGE - yb) * 2), int((xa + ctx.MARGE) * 2)
    h = ctx.mnh[r0:r0 + 2 * (yb - ya), c0:c0 + 2 * (xb - xa)]
    l, n = ndi.label(h > 2.2, np.ones((3, 3)))
    res = []
    for k, (r, c) in enumerate(ndi.center_of_mass(l > 0, l, range(1, n + 1)), 1):
        t = int((l == k).sum())
        if 12 <= t <= 200:
            res.append((xa + c / 2 + 0.25, yb - r / 2 - 0.25))
    return res


def heliostat(M, x, y, z):
    """Panneau de 7,5 m x 6 m tourné vers le sud et un peu vers le ciel, sur son pied."""
    b = math.radians(24)
    n = np.array([0, -math.cos(b), math.sin(b)])
    v = np.array([0, math.sin(b), math.cos(b)])
    c, u = np.array([x, y, z + 3.7]), np.array([1.0, 0, 0])
    a = lambda i, j, d=0.0: c + u * 3.75 * i + v * 3.0 * j - n * d
    M.quad("murs", a(-1, -1), a(1, -1), a(1, 1), a(-1, 1), (0, 0), (7.5, 0), (7.5, 6), (0, 6), [0.8, 0.85, 0.9], T["MIROIR"])
    M.quad("murs", a(1, -1, .15), a(-1, -1, .15), a(-1, 1, .15), a(1, 1, .15), (0, 0), (7.5, 0), (7.5, 6), (0, 6), [0.55, 0.57, 0.58], METAL)
    for s in (-1, 1):
        M.quad("details", a(s, -s, .15), a(s, s, .15), a(s, s), a(s, -s), (0, 0), (6, 0), (6, .2), (0, .2), [0.55, 0.57, 0.58], METAL)
    M.boite("murs", (x, y + 0.5, z + 1.7), (0.5, 0.5, 4.0), 0, [0.62, 0.63, 0.62], T["UNI"] + 32 * MUR["beton"], 8)


def construire(ctx):
    """Ajoute le miroir et les héliostats au bloc qui les contient. Renvoie le nombre d'héliostats."""
    if not present(ctx):
        return 0
    x0, y0 = CENTRE[0] - ctx.XO, CENTRE[1] - ctx.YO
    M = Maille()
    miroir(M, x0, y0)
    P = heliostats(ctx)
    for x, y in P:
        heliostat(M, x, y, float(ctx.z([(x, y)])[0]))
    for couche, (p, uv, col, sty) in M.rendu().items():
        ctx.ajoute(couche, p, col=col, uv=uv, sty=sty)
    ctx.occ |= ctx.plateau([box(x - 0.6, y - 0.1, x + 0.6, y + 1.1) for x, y in P])
    return len(P)
