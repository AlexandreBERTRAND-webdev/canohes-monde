"""Petits volumes au pied et sur les façades : seuils, marches, balcons, stores ; repères de vitrines pour le domaine Panneaux."""
import math
import numpy as np
from batiments_maille import T
from batiments_styles import MUR


def pose(M, b, site, liste, ctx):
    for d in liste:
        M.marque = d[0]
        globals()["fait_" + d[0]](M, b, site, ctx, *d[1:])


def fait_seuil(M, b, site, ctx, w, s, z0, larg):
    """Seuil, et marches si le sol est nettement plus bas que la porte."""
    p = np.array(w.p(s, 0))[:2]
    zs = float(ctx.z([p + w.n * 0.6])[0])
    h = z0 - zs
    if not 0.16 < h < 2.2:                                       # de plain-pied : le seuil dessiné sur la porte suffit
        return
    cap = math.atan2(w.t[1], w.t[0])
    n = max(1, int(math.ceil((h - 0.02) / 0.18))) if h > 0.22 else 1
    gris = np.clip(b.col * 0.4 + 0.33, 0, 1)
    for k in range(min(n, 12)):
        prof = 0.32 * (n - k) if n > 1 else 0.28
        z1 = zs + (k + 1) * h / n if n > 1 else z0 + 0.02
        zb = zs - 0.25 if k == 0 else zs + k * h / n
        c = p + w.n * prof / 2
        if site.libre(p + w.n * (prof + 0.15)):
            M.boite("details", (c[0], c[1], (z1 + zb) / 2), (larg, prof, z1 - zb), cap, gris, T["UNI"] + 32 * MUR["beton"])


def fait_balcon(M, b, site, ctx, w, s0, s1, z, petit=0):
    """Dalle et garde-corps d'un balcon saillant. petit : profondeur d'un petit balcon devant une seule porte-fenêtre, toujours à barreaux (fer noir ou blanc)."""
    prof = petit or (1.25 if b.type != "chalet" else 1.4)
    o = lambda s, d, z: np.array([*w.p(s, z)]) + np.array([w.n[0], w.n[1], 0]) * d
    bois = b.type == "chalet"
    col = np.clip(b.col * 0.6 + 0.36, 0, 1) if not bois else np.array([0.50, 0.33, 0.20])
    uni = T["UNI"] + 32 * MUR["beton" if not bois else "bois"]
    L = s1 - s0
    a, c, d, e = o(s0, 0, z - 0.16), o(s1, 0, z - 0.16), o(s1, prof, z - 0.16), o(s0, prof, z - 0.16)
    h = np.array([0, 0, 0.18])
    M.quad("details", a, c, d, e, (0, 0), (L, 0), (L, prof), (0, prof), col, uni)          # dessous
    M.quad("details", e + h, d + h, c + h, a + h, (0, 0), (L, 0), (L, prof), (0, prof), col, uni)
    M.quad("details", e, d, d + h, e + h, (0, 0), (L, 0), (L, .18), (0, .18), col, uni)
    M.quad("details", a, e, e + h, a + h, (0, 0), (prof, 0), (prof, .18), (0, .18), col, uni)
    M.quad("details", d, c, c + h, d + h, (0, 0), (prof, 0), (prof, .18), (0, .18), col, uni)
    if b.garde_corps == "plein" and not bois and not petit:                    # garde-corps maçonné : le balcon courant des immeubles des années 1960 à 1990
        t, H, mat, col = o(0, prof - 0.12, 0) - o(0, prof, 0), np.array([0, 0, 1.0]), T["UNI"] + 32 * MUR["enduit"], np.clip(b.col * 0.7 + 0.27, 0, 1) if getattr(b, "garde", None) is None else b.garde
        e, d, a, c = e + h, d + h, a + h, c + h
        for p, q, l in ((e, d, L), (a, e, prof), (d, c, prof), (d + t, e + t, L)):
            M.quad("details", p, q, q + H, p + H, (0, 0), (l, 0), (l, 1), (0, 1), col, mat)
        M.quad("details", e + H, d + H, d + t + H, e + t + H, (0, 0), (L, 0), (L, 0.12), (0, 0.12), col, mat)
        return
    g = T["GARDE_VERRE"] if b.garde_corps == "verre" and not bois and not petit else T["GARDE"]
    cg = [0.42, 0.28, 0.17] if bois else [[0.85, 0.85, 0.83], [0.25, 0.27, 0.29], [0.55, 0.57, 0.58]][b.graine % 3] if not petit else [[0.09, 0.09, 0.10], [0.09, 0.09, 0.10], [0.85, 0.85, 0.83], [0.20, 0.13, 0.09]][b.graine % 4]
    H = np.array([0, 0, 1.0])
    for p, q, l in ((e, d, L), (a, e, prof), (d, c, prof)):
        p, q = p + h, q + h
        M.quad("details", p, q, q + H, p + H, (0, 0), (l, 0), (l, 1), (0, 1), cg, g + 32 * MUR["enduit" if not bois else "bois"])


def fait_vitrine(M, b, site, ctx, w, s0, s1, z0, h):
    """Repère pour l'enseigne (domaine Panneaux) et store banne pour certains commerces."""
    m = (s0 + s1) / 2
    p = w.p(m, z0 + 0.82 * h)
    b.vitrines.append([round(float(p[0] + w.n[0] * 0.04), 2), round(float(p[1] + w.n[1] * 0.04), 2), round(p[2], 2), round(math.atan2(w.n[1], w.n[0]), 3), round(s1 - s0, 2), round(0.16 * h, 2)])
    if b.type != "commerce" and b.graine % 10 < 4 and s1 - s0 > 2.5:
        from contexte import hexa
        col = hexa(["#8e2323", "#2c5a3c", "#27406b", "#d8c9a4", "#a8642a", "#5b5f63"][b.graine % 6])
        o = lambda s, d, z: np.array([*w.p(s, z)]) + np.array([w.n[0], w.n[1], 0]) * d
        zh = z0 + 0.80 * h
        a, e = o(s0 + .1, 0.03, zh), o(s1 - .1, 0.03, zh)
        c, d = o(s1 - .1, 1.15, zh - 0.45), o(s0 + .1, 1.15, zh - 0.45)
        L, v = s1 - s0, np.array([0, 0, -0.2])
        uni = T["UNI"] + 32 * MUR["enduit"]
        M.quad("details", d, c, e, a, (0, 0), (L, 0), (L, 1.2), (0, 1.2), col, uni)
        M.quad("details", a, e, c, d, (0, 0), (L, 0), (L, 1.2), (0, 1.2), col * 0.6, uni)
        M.quad("details", d + v, c + v, c, d, (0, 0), (L, 0), (L, .2), (0, .2), col, uni)
