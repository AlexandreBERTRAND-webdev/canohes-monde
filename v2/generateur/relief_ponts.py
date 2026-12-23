"""Relief brut sous les ponts. Le relief IGN garde parfois le tablier (viaduc de l'A9 aux Cluses : un mur de 60 m en travers du vallon) ou se tend d'une culée
à l'autre ; la route, la rivière ou le chemin du dessous montaient alors jusqu'au pont. On y remet le sol, tendu d'un bord du pont à l'autre."""
import numpy as np
import shapely
from shapely.geometry import LineString

BORD = 3.0                                                      # m : ce que le tablier déborde de la chaussée, parapets et flou du relevé compris
CULEE = 4.0                                                     # m : à chaque bout, le remblai reste
CREUX = 2.5                                                     # m : sous cette hauteur, on ne touche à rien


def ponts(ctx):
    """[(ligne, altitudes BD TOPO, demi-largeur)] des ponts routiers et ferroviaires du bloc."""
    res = []
    for nom, commun in (("troncon_de_route", False), ("troncon_de_voie_ferree", True)):
        for g, p in ctx.couche(nom, commun):
            niv = str(p.get("position_par_rapport_au_sol") or "0")
            if not niv.isdigit() or int(niv) < 1 or p.get("nature") in ("Sentier", "Escalier", "Bac ou liaison maritime"):
                continue
            l = float(p.get("largeur_de_chaussee") or 0) if nom == "troncon_de_route" else 5.0
            if p.get("nature") == "Type autoroutier":
                l = max(l, 11.0)
            for ln in getattr(g, "geoms", [g]):
                c = np.asarray(ln.coords, float)
                if len(c) > 1 and ln.length > 2 * CULEE + 2:
                    res.append((LineString(c[:, :2]), c[:, 2] if c.shape[1] > 2 else np.full(len(c), -1000.0), max(l, 4.0) / 2))
    return res


def corrige(ctx):
    """Creuse ctx.mnt sous les ponts ; renvoie le nombre de ponts et la plus grande hauteur retirée."""
    P = ponts(ctx)
    if not P:
        return 0, 0.0
    brut = ctx.mnt.copy()
    lit = lambda q: ctx._ech(brut, q, 1.0)
    tout = shapely.union_all([ln.buffer(d + BORD, cap_style="flat") for ln, _, d in P])
    shapely.prepare(tout)
    bouts = {}
    for ln, _, _ in P:
        for q in (ln.coords[0], ln.coords[-1]):
            k = (round(q[0], 1), round(q[1], 1)); bouts[k] = bouts.get(k, 0) + 1
    n, pire = 0, 0.0
    haut, large = brut.shape
    for ln, zb, demi in P:
        L = ln.length
        a, b = (0.0 if bouts[(round(q[0], 1), round(q[1], 1))] > 1 else CULEE for q in (ln.coords[0], ln.coords[-1]))   # la suite est encore un pont : pas de culée
        s = np.arange(a, L - b + 0.01, 1.0)
        if len(s) < 3:
            continue
        axe = shapely.get_coordinates(shapely.line_interpolate_point(ln, s))
        T = shapely.get_coordinates(shapely.line_interpolate_point(ln, np.minimum(s + 2, L))) - shapely.get_coordinates(shapely.line_interpolate_point(ln, np.maximum(s - 2, 0)))
        T /= np.hypot(*T.T)[:, None] + 1e-9
        N = np.column_stack([-T[:, 1], T[:, 0]])
        tablier = lit(axe)
        c = np.asarray(ln.coords); sb = np.r_[0, np.cumsum(np.hypot(*np.diff(c, axis=0).T))]
        carte = np.interp(s, sb, zb)
        cote, ecart = [], []
        for sens in (1, -1):                                    # premier sol libre de chaque côté : on enjambe la chaussée jumelle
            loin = np.full(len(s), np.nan)
            for d in np.arange(demi + BORD + 1.5, demi + BORD + 42, 2.0):
                q = axe + N * sens * d
                k = np.isnan(loin) & ~shapely.contains_xy(tout, q[:, 0], q[:, 1])
                loin[k] = d
            loin = np.where(np.isnan(loin), demi + BORD + 42, loin)
            z = np.median([lit(axe + N * sens * (loin + e)[:, None]) for e in (0.0, 1.5, 3.0)], axis=0)
            cote.append(z); ecart.append(loin)
        sol = lambda lat, k: cote[1][k] + (cote[0][k] - cote[1][k]) * (lat + ecart[1][k]) / (ecart[0][k] + ecart[1][k])
        tous = np.arange(len(s))
        creux = (sol(np.zeros(len(s)), tous) < tablier - CREUX) & (np.maximum(*cote) < tablier - 1.0) & ((carte < -500) | (np.abs(tablier - carte) < 3.0))
        if creux.sum() < 3:
            continue
        zone = ln.buffer(demi + BORD, cap_style="flat")
        x0, y0, x1, y1 = zone.bounds
        c0, c1 = max(0, int(x0 + ctx.MARGE)), min(large, int(x1 + ctx.MARGE) + 2)
        r0, r1 = max(0, int(ctx.COTE + ctx.MARGE - y1)), min(haut, int(ctx.COTE + ctx.MARGE - y0) + 2)
        if c1 <= c0 or r1 <= r0:
            continue
        r, k = np.mgrid[r0:r1, c0:c1].reshape(2, -1)
        x, y = k + 0.5 - ctx.MARGE, ctx.COTE + ctx.MARGE - r - 0.5
        m = shapely.contains_xy(zone, x, y)
        if not m.any():
            continue
        r, k, x, y = r[m], k[m], x[m], y[m]
        i = np.clip(np.round(shapely.line_locate_point(ln, shapely.points(x, y)) - a).astype(int), 0, len(s) - 1)
        lat = ((np.column_stack([x, y]) - axe[i]) * N[i]).sum(1)
        v = creux[i]
        neuf = np.minimum(ctx.mnt[r[v], k[v]], sol(lat[v], i[v]))
        if len(neuf):
            pire = max(pire, float((ctx.mnt[r[v], k[v]] - neuf).max())); n += 1
            ctx.mnt[r[v], k[v]] = neuf
    return n, pire
