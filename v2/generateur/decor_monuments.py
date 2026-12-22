"""Repères du département que le laser ne suffit pas à dire : phares, croix du Canigou, drapeau catalan au sommet des monuments.
Les murs des monuments viennent du module Bâtiments ; ici on n'ajoute que ce qui dépasse. Dessins : jeu/src/objets/monuments.js."""
import json, os
import numpy as np
from scipy import ndimage as ndi

ICI = os.path.dirname(os.path.abspath(__file__))
FICHES = os.path.join(os.path.dirname(ICI), "jeu", "public", "monuments66.json")
SOMMET = (655281.5, 6157844.5)                                 # point haut du Canigou sur le relief laser
PAVOISES = {"castillet": 16, "palais-rois-majorque": 30, "chateau-collioure": 35, "fort-saint-elme": 25}   # monument -> rayon de recherche de la plus haute tour, en m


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


def phares(D):
    """Phare déjà relevé par le laser : lanterne posée au sommet (paramètre négatif = hauteur du feu). Sinon : tour entière."""
    ctx = D.ctx
    for g, p in ctx.couche("construction_ponctuelle", True):
        if p.get("nature") != "Phare" or not ctx.dedans(g.x, g.y):
            continue
        t = _tour(ctx, g.x, g.y, 5)
        if t and t[2] - ctx.z1(g.x, g.y) > 7:
            D.pose("phare", t[0], t[1], t[2], 0.0, -1)
        else:
            D.pose("phare", g.x, g.y, None, 0.0, float(p.get("hauteur") or 18))


def canigou(D):
    x, y = SOMMET[0] - D.ctx.XO, SOMMET[1] - D.ctx.YO
    if D.ctx.dedans(x, y):
        z = float(D.ctx.zsurf([[x, y]])[0])
        D.pose("croix_canigou", x, y, max(z - 0.6, D.ctx.z1(x, y)), 1.2)


def pavois(D):
    if not os.path.exists(FICHES):
        return
    for f in json.load(open(FICHES, encoding="utf-8")):
        x, y = f["x"] - D.ctx.XO, f["y"] - D.ctx.YO
        if f["id"] in PAVOISES and D.ctx.dedans(x, y):
            t = _tour(D.ctx, x, y, PAVOISES[f["id"]])
            if t:
                D.pose("mat_toit", *t, 0.6)


ETAPES = [phares, canigou, pavois]
