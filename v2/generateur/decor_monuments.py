"""Repères du département que le laser ne suffit pas à dire : phares, feux de port, paquebot Lydia, tour de Thémis, croix du Canigou, drapeau catalan au sommet des monuments.
Les murs des monuments viennent du module Bâtiments ; ici on n'ajoute que ce qui dépasse. Dessins : jeu/src/objets/monuments.js."""
import json, math, os
import numpy as np
import shapely
from shapely.geometry import Point
from scipy import ndimage as ndi

ICI = os.path.dirname(os.path.abspath(__file__))
FICHES = os.path.join(os.path.dirname(ICI), "jeu", "public", "monuments66.json")
SOMMET = (655281.5, 6157844.5)                                 # point haut du Canigou sur le relief laser
# paquebot échoué sur la plage du Barcarès : milieu de la coque, cap de la proue (le bout effilé de l'emprise du cadastre), longueur
LYDIA = (703370.0, 6192008.0, 0.9741 + math.pi, 90.0)
THEMIS = (615576.5, 6156267.0)                                 # pied de la tour solaire de Targassonne
HAUT_THEMIS = 101.0
PAVOISES = {"castillet": 16, "palais-rois-majorque": 30, "chateau-collioure": 60, "fort-saint-elme": 25}   # monument -> rayon de recherche de la plus haute tour, en m


def _tour(ctx, x, y, r):
    """Terrasse la plus haute à moins de r mètres : (x, y, altitude). Le laser est lissé pour ne pas choisir une antenne ou un arbre isolé."""
    m = ctx.MARGE
    l, c = int((ctx.COTE + m - y) * 2), int((x + m) * 2)
    k = int(r * 2)
    if min(l, c) < k:
        return None
    a = ndi.minimum_filter(ctx.mns[l - k:l + k, c - k:c + k], 5)
    i, j = np.unravel_index(int(np.argmax(a)), a.shape)
    return x - r + (j + 0.5) / 2, y + r - (i + 0.5) / 2, float(a[i, j])


def degage(ctx):
    """Retire l'emprise du Lydia de la couche des bâtiments : le vrai paquebot en prend la place. Avant que Bâtiments ne lise la couche."""
    x, y = LYDIA[0] - ctx.XO, LYDIA[1] - ctx.YO
    L = ctx.couche("batiment")
    garde = [(g, p) for g, p in L if not (g.area > 600 and g.distance(Point(x, y)) < 1)]
    if len(garde) < len(L):
        L[:] = garde
        ctx.occ |= ctx.plateau([_coque(x, y)])


def _coque(x, y):
    c, s = math.cos(LYDIA[2]) * LYDIA[3] / 2, math.sin(LYDIA[2]) * LYDIA[3] / 2
    return shapely.LineString([(x - c, y - s), (x + c, y + s)]).buffer(6.5, cap_style="flat")


def lydia(D):
    x, y = LYDIA[0] - D.ctx.XO, LYDIA[1] - D.ctx.YO
    if D.ctx.dedans(x, y):
        c, s = math.cos(LYDIA[2]), math.sin(LYDIA[2])
        sol = [D.ctx.z1(x + c * k, y + s * k) for k in (-36, -18, 0, 18, 36) if D.ctx.dedans(x + c * k, y + s * k)]
        D.pose("lydia", x, y, float(np.median(sol)), LYDIA[2], LYDIA[3])


def themis(D):
    """Tour solaire : posée là où le laser voit le point le plus haut, bouche du four tournée vers le champ de miroirs, au nord."""
    x, y = THEMIS[0] - D.ctx.XO, THEMIS[1] - D.ctx.YO
    if D.ctx.dedans(x, y):
        sol, t = D.ctx.z1(x, y), _tour(D.ctx, x, y, 45)
        vu = t is not None and t[2] - sol > 60
        D.pose("tour_solaire", *(t[:2] if vu else (x, y)), sol, math.pi / 2, t[2] - sol if vu else HAUT_THEMIS)
        D.ctx.journal("tour de Thémis :", "laser" if vu else "hauteur connue", None if t is None else round(t[2] - sol, 1))


def feux_de_port(D):
    """Feux rouges et verts au bout des jetées, relevés dans OpenStreetMap."""
    for x, y, t in D.osm:
        if t.get("seamark:type") not in ("light_minor", "beacon_lateral") or not D.ctx.dedans(x, y):
            continue
        teinte = t.get("seamark:light:colour") or t.get("seamark:light:1:colour") or ""
        P = np.reshape(D.o.get("phare", []) + D.o.get("phare_carre", []), (-1, 5))
        if teinte in ("red", "green") and not (np.hypot(P[:, 0] - x, P[:, 1] - y) < 40).any():
            D.pose("feu_port", x, y, None, 0.0, 1.0 if teinte == "red" else 0.0)


def phares(D):
    """Tour entière et lanterne. La hauteur vient du laser quand il a vu la tour, sinon de la BD TOPO. Cap Béar : tour carrée de pierre rose."""
    ctx = D.ctx
    for g, p in ctx.couche("construction_ponctuelle", True):
        if p.get("nature") != "Phare" or not ctx.dedans(g.x, g.y):
            continue
        sol, t = ctx.z1(g.x, g.y), _tour(ctx, g.x, g.y, 5)
        vu = t is not None and t[2] - sol > 7
        x, y, h = (t[0], t[1], t[2] - sol) if vu else (g.x, g.y, float(p.get("hauteur") or 18))
        D.pose("phare_carre" if "Béar" in (p.get("toponyme") or "") else "phare", x, y, sol, 0.0, h)


def canigou(D):
    x, y = SOMMET[0] - D.ctx.XO, SOMMET[1] - D.ctx.YO
    if D.ctx.dedans(x, y):
        z = float(D.ctx.zsurf([[x, y]])[0])
        D.pose("croix_canigou", x, y, min(z - 0.6, D.ctx.z1(x, y) - 0.25), 1.2)
        P = np.reshape(D.o.get("panneau_info", []), (-1, 5))         # les panneaux d'information ne masquent pas la croix
        D.o["panneau_info"] = list(P[np.hypot(P[:, 0] - x, P[:, 1] - y) > 25].ravel())
        if not D.o["panneau_info"]:
            del D.o["panneau_info"]


def pavois(D):
    if not os.path.exists(FICHES):
        return
    for f in json.load(open(FICHES, encoding="utf-8")):
        x, y = f["x"] - D.ctx.XO, f["y"] - D.ctx.YO
        if f["id"] in PAVOISES and D.ctx.dedans(x, y):
            t = _tour(D.ctx, x, y, PAVOISES[f["id"]])
            if t:
                D.pose("mat_toit", *t, 0.6)


ETAPES = [phares, feux_de_port, lydia, themis, canigou, pavois]
