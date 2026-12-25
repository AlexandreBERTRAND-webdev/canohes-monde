"""Piscines : le plan cadastral et OpenStreetMap disent où elles ont été relevées, la photo à 50 cm (couleurs et infrarouge) dit si l'eau y est, et trouve celles que personne n'a relevées.
L'eau absorbe l'infrarouge et renvoie le vert : un bassin est turquoise, plus clair ou plus franc que ce qui l'entoure, au bord net. Une bâche, une place peinte en bleu ou du goudron à l'ombre renvoient l'infrarouge comme le reste."""
import json, os
import numpy as np
import shapely
import shapely.affinity
from scipy import ndimage as ndi
from contexte import COTE, MARGE
import nature_sol_dur
from nature_outils import plaque, routes
from nature_sol import SABLE

ICI = os.path.dirname(os.path.abspath(__file__))
R = 0.5
SEUILS = (0.6, 0.35)                                            # chance demandée à une tache de la photo, à un bassin relevé


def releves(ctx):
    """Bassins relevés autour du bloc : [(contour local, source)], source 1 cadastre, 2 OpenStreetMap, 3 les deux."""
    f = os.path.join(ICI, "..", "departement", "releves", "piscines_cadastre.npz"); G = []
    if os.path.exists(f):
        d = np.load(f); fin = np.cumsum(d["n"].astype(int)); deb = fin - d["n"]
        x, y = d["x"][deb] / 10 - ctx.XO, d["y"][deb] / 10 - ctx.YO
        for i in np.flatnonzero((np.abs(x - COTE / 2) < COTE / 2 + 60) & (np.abs(y - COTE / 2) < COTE / 2 + 60)):
            G.append(shapely.Polygon(np.column_stack([d["x"][deb[i]:fin[i]] / 10 - ctx.XO, d["y"][deb[i]:fin[i]] / 10 - ctx.YO])).buffer(0))
    G = [g for g in G if g.geom_type == "Polygon" and 5 < g.area < 1500]; S = [1] * len(G)
    O = [shapely.force_2d(g).buffer(0) for g, p in nature_sol_dur.osm(ctx) if p.get("leisure") == "swimming_pool" and p.get("location") != "indoor"]
    t = shapely.STRtree(G)
    for o in O:
        if o.geom_type != "Polygon" or not 5 < o.area < 1500:
            continue
        k = t.query(o.buffer(1.5), predicate="intersects") if G else []
        if len(k):
            for i in k:
                S[i] = 3
        else:
            G.append(o); S.append(2)
    return list(zip(G, S))


def photo(ctx):
    """Six plaques à 50 cm : rouge, vert, bleu, proche infrarouge, part d'eau (vert contre infrarouge), part de bleu-vert, lissées sur 1,5 m."""
    from PIL import Image
    nature_sol_dur.images(ctx.D, ctx.XO, ctx.YO); o = {}
    for nom in ("rvb", "irc"):
        with Image.open(os.path.join(ctx.D, f"v_sol_{nom}.jpg")) as im:
            o[nom] = np.asarray(im.convert("RGB"))
    f = lambda a: ndi.uniform_filter(a, 3, output=np.float32)
    r, v, b = (f(o["rvb"][..., k]) for k in range(3)); p, ro, ve = (f(o["irc"][..., k]) for k in range(3)); ctx._nature_infrarouge = (p, ro)      # nature_couronnes.feuillage les reprend
    return dict(r=r, v=v, b=b, p=p, eau=(ve - p) / (ve + p + 8), cyan=((v + b) / 2 - r) / (r + v + b + 8))


NIVEAUX = ((0.20, 0.025), (0.27, 0.055), (0.34, 0.09), (0.34, 0.012), (0.08, 0.065))      # part d'eau, part de bleu-vert : du seuil large au plus franc, puis l'eau délavée par le soleil et les petits bassins hors sol bleus


def taches(ctx, P):
    """Taches d'eau possibles sur la photo, à plusieurs seuils : un bassin bleu vif posé sur des dalles bleutées ne se détache qu'au plus franc. Le tri vient après."""
    M = P["v"] > 45
    M &= ndi.uniform_filter(ctx.mnh, 3) < 1.9                      # un bassin hors sol dépasse d'un mètre vingt
    M &= ~plaque([g for g, _ in ctx.couche("batiment")], R) & ~plaque(routes(ctx, 0.5), R)
    d = ndi.binary_dilation(ctx.eau["masque"] | ctx.eau["galets"], iterations=2); d |= (ctx._nature_dbat > 45) | (ctx._nature_sol == SABLE)       # ni mer, ni étang, ni bâche sur la plage, ni loin des maisons
    M &= ~d.repeat(4, 0).repeat(4, 1)
    return [ndi.label(ndi.binary_opening(M & (P["eau"] > e) & (P["cyan"] > c), iterations=1))[0] for e, c in NIVEAUX]


NOMS = ("eau", "eau_haut", "cyan", "clair", "eau_autour", "cyan_autour", "bord", "plein", "vert", "haut", "aire", "allonge", "bleu", "source_cadastre", "source_osm")


def mesure(P, ctx, r, c, forme, source):
    """Ce que montrent la photo et le laser d'un bassin possible. r, c : coin de la fenêtre ; forme : masque du bassin dans la fenêtre (5 m de marge)."""
    s = np.s_[r:r + forme.shape[0], c:c + forme.shape[1]]
    q = {k: v[s] for k, v in P.items()}; dedans = ndi.binary_erosion(forme) if forme.sum() > 40 else forme; dedans = dedans if dedans.any() else forme
    tour = ndi.binary_dilation(forme, iterations=5) & ~ndi.binary_dilation(forme, iterations=2)
    m = lambda k, z, p=50: float(np.percentile(q[k][z], p)) if z.any() else 0.0
    lisere = ndi.binary_dilation(forme) & ~ndi.binary_erosion(forme); pente = np.hypot(ndi.sobel(q["eau"], 0), ndi.sobel(q["eau"], 1)) / 8
    a = forme.sum() * R * R; y, x = np.nonzero(forme); v = np.linalg.eigvalsh(np.cov(np.stack([x, y]))) if len(x) > 3 else np.array([1, 1])
    return [m("eau", dedans), m("eau", dedans, 85), m("cyan", dedans), (m("r", dedans) + m("v", dedans) + m("b", dedans)) / 765, m("eau", tour), m("cyan", tour), float(pente[lisere].mean()), a / max(1.0, 4 * np.pi * np.sqrt(max(v[0], 0) * v[1]) * R * R),
            float(((q["p"] - q["r"]) / (q["p"] + q["r"] + 1))[dedans].mean()), float(np.median(ctx.mnh[s][dedans])), a, float(np.sqrt(v[1] / max(v[0], 0.1))), float(np.median(((q["b"] - q["v"]) / (q["r"] + q["v"] + q["b"] + 8))[dedans])), float(source in (1, 3)), float(source in (2, 3))]


def candidats(ctx):
    """[(contour local, source, mesures)] : les bassins relevés, puis les taches de la photo qui n'en touchent aucun (source 0), la même parfois à plusieurs seuils."""
    from skimage import measure
    P = photo(ctx); N = taches(ctx, P); E = N[0]; G = [(g, s) for g, s in releves(ctx) if ctx.dedans(*g.centroid.coords[0])]; O = []
    for g, s in G:
        x0, y0, x1, y1 = g.bounds; c, r = int((x0 + MARGE - 5) / R), int((COTE + MARGE - y1 - 5) / R); w, h = int((x1 - x0 + 10) / R) + 1, int((y1 - y0 + 10) / R) + 1
        yy, xx = np.mgrid[r:r + h, c:c + w]; f = shapely.contains_xy(g, (xx + 0.5) * R - MARGE, COTE + MARGE - (yy + 0.5) * R)
        if f.sum() < 12:
            continue
        # l'eau de la photo est parfois à un ou deux mètres du dessin : on la suit
        k = np.bincount(E[r:r + h, c:c + w][ndi.binary_dilation(f, iterations=3)]); k[0] = 0
        if k.any():
            t = E[r - 8:r + h + 8, c - 8:c + w + 8] == int(k.argmax()); ty, tx = np.nonzero(t)
            if 0.45 < len(tx) / f.sum() < 1.9 and len(tx) and not (t[0].any() or t[-1].any() or t[:, 0].any() or t[:, -1].any()):
                fy, fx = np.nonzero(f); dx, dy = (tx.mean() - 8 - fx.mean()) * R, -(ty.mean() - 8 - fy.mean()) * R
                if 0.6 < np.hypot(dx, dy) < 4:
                    g = shapely.affinity.translate(g, dx, dy); f = shapely.contains_xy(g, (xx + 0.5) * R - MARGE, COTE + MARGE - (yy + 0.5) * R)
        O.append((g, s, mesure(P, ctx, r, c, f, s)))
    pris = plaque([g.buffer(1.0) for g, _, _ in O], R)
    vus = set()
    for q in (q for E in N for q in measure.regionprops(E)):
        a = q.area * R * R
        if not 5 <= a <= 420 or (q.bbox, round(np.log(a) * 12)) in vus:                 # la même tache, à un pixel près, à un autre seuil
            continue
        vus.add((q.bbox, round(np.log(a) * 12)))
        if q.solidity < 0.6 or q.axis_minor_length * R < 1.6 or pris[tuple(q.coords.T)].mean() > 0.15:
            continue
        cy, cx = q.centroid; x, y = (cx + 0.5) * R - MARGE, COTE + MARGE - (cy + 0.5) * R
        if not ctx.dedans(x, y):
            continue
        r, c, r1, c1 = q.bbox; f = np.zeros((r1 - r + 20, c1 - c + 20), bool); f[10:-10, 10:-10] = q.image_filled
        O.append((dessine(q, x, y), 0, mesure(P, ctx, r - 10, c - 10, f, 0)))
    return O


def dessine(q, x, y):
    """Forme d'un bassin lu sur la photo : rond (hors sol), sinon rectangle dans l'axe de la tache."""
    a, b = q.axis_major_length * R * 0.87, q.axis_minor_length * R * 0.87
    if a < 1.18 * b and 0.70 < q.area / max(1, q.area_bbox) < 0.86:
        return shapely.Point(x, y).buffer(np.sqrt(q.area * R * R / np.pi), quad_segs=6)
    t = np.pi / 2 + q.orientation; u = np.array([np.cos(t), np.sin(t)]); v = np.array([-u[1], u[0]]); p = np.array([x, y])
    return shapely.Polygon([p + u * i * a / 2 + v * j * b / 2 for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))])


# ---------------------------------------------------------------- tri

def variables(A):
    """Mesures (n, 15) -> variables du modèle."""
    e, eh, c, cl, ea, ca, bo, pl, ve, ha, ai, al, bv, sc, so = np.asarray(A, float).reshape(-1, 15).T; f = (sc + so > 0) * 1.0
    return np.column_stack([e, eh, c, cl, e - ea, c - ca, bo, pl, ve, np.clip(ha, 0, 2), np.log(ai), np.log(ai) ** 2, np.log(al), f, f * e, f * c, sc * so, np.maximum(c - 0.06, 0), np.maximum(e - 0.35, 0), e * c * 10, np.maximum(0.45 - cl, 0), np.maximum(al - 3, 0), bv, np.maximum(-bv, 0), np.abs(bv - 0.03)])


_M = None


def proba(A):
    """Chance que le candidat soit un vrai bassin : modèle appris sur des candidats regardés un par un (v2/essais/mesures/piscines_apprend.py)."""
    global _M
    if _M is None:
        _M = {k: np.array(v) for k, v in json.load(open(os.path.join(ICI, "nature_piscines_modele.json"))).items()}
    return 1 / (1 + np.exp(-(_M["w"][0] + ((variables(A) - _M["m"]) / _M["s"]) @ _M["w"][1:])))


def retenues(ctx):
    """Bassins à dessiner : [(contour local, source)]."""
    from batiments_magasins import abords
    O = candidats(ctx)
    if not O:
        return []
    p = proba([m for _, _, m in O]); C = [g.centroid for g, _, _ in O]; x, y = np.array([q.x for q in C]), np.array([q.y for q in C])
    pk = ndi.binary_dilation(nature_sol_dur.lecture(ctx).ids > 0)                       # une place handicapée, une bâche ou une voiture bleue n'est pas un bassin
    garde = p > np.where([s > 0 for _, s, _ in O], SEUILS[1], SEUILS[0])
    pres = shapely.STRtree(abords(ctx)); G, ici = [], []                                         # au pied d'une grande surface : quai de livraison, places handicapées, bâches
    r, c = ((COTE + MARGE - y) / 2).astype(int), ((x + MARGE) / 2).astype(int)
    voisins = shapely.STRtree([g for g, _, _ in O])
    for i in np.argsort(-p):
        g, s, _ = O[i]
        if garde[i] and not s:                                                          # le même bassin vu à plusieurs seuils : la forme la plus grande parmi les presque aussi sûres (la meilleure n'en couvre que les trois quarts)
            i = max((j for j in voisins.query(g, predicate="intersects") if garde[j] and not O[j][1] and p[j] > p[i] - 0.15), key=lambda j: O[j][0].area); g = O[i][0]
        if garde[i] and (s or not pk[r[i], c[i]] and not len(pres.query(g, predicate="intersects"))) and not any(g.distance(O[j][0]) < 0.6 for j in ici if abs(x[j] - x[i]) + abs(y[j] - y[i]) < 60):
            G.append((g, s)); ici.append(i)
    return G
