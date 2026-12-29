"""Couronnes des arbres de ville, de bord de route et de parking, une par une : le laser donne la hauteur, l'infrarouge dit ce qui est vivant.
Un platane couvre la chaussée et sa voûte est bosselée : on découpe donc des couronnes entières (partage des eaux), même au-dessus de la rue, puis on cherche où le tronc peut être.
Les bois, eux, restent aux sommets du laser (nature_arbres.sommets)."""
import json, os
import numpy as np
import shapely
from scipy import ndimage as ndi
from contexte import COTE, MARGE
import nature_sol_dur
from nature_outils import lis, plaque, plus_proche, routes

R = 0.5                                                          # m par pixel, comme le laser
VIVANT = 0.13                                                    # indice de végétation d'un feuillage
BAS = 2.4                                                        # en dessous : buisson, haie taillée, voiture


def feuillage(ctx):
    """Indice de végétation et proche infrarouge à 50 cm, lissés sur 1,5 m."""
    q = ctx.__dict__.pop("_nature_infrarouge", None)             # déjà lu pour les piscines
    if q is None:
        from PIL import Image
        nature_sol_dur.images(ctx.D, ctx.XO, ctx.YO)
        with Image.open(os.path.join(ctx.D, "v_sol_irc.jpg")) as im:
            a = np.asarray(im.convert("RGB"))
        q = [ndi.uniform_filter(a[..., k], 3, output=np.float32) for k in (0, 1)]
    p, r = q
    return (p - r) / (p + r + 1), p


def vivant(ctx, nd, d):
    """Ce qui est vert, au-dessus de zéro. Sur un sol dur, un jeune arbre laisse voir le bitume et son indice reste sous le seuil : il suffit qu'il soit plus vert et plus sombre que le sol d'à côté (un camion blanc est plus clair)."""
    q = 4; n = nd.shape[0] // q; moy = lambda a, q=q, n=n: a.reshape(n, q, n, q).mean((1, 3), dtype=np.float32)
    f = lambda a: ndi.median_filter(moy(moy(a), 2, n // 2), 5).repeat(2 * q, 0).repeat(2 * q, 1)      # sol médian à une dizaine de mètres à la ronde
    c = ndi.uniform_filter(ctx.photo.astype(np.float32).mean(-1), 3).repeat(2, 0).repeat(2, 1); dur = ((d.dur > 0) | (d.ids > 0)).repeat(q, 0).repeat(q, 1)
    ecart = np.where(dur & (c < 0.8 * f(c)), nd - f(nd), -1.0)
    return np.maximum(nd - VIVANT, ecart - 0.04), (ecart > 0.09) & (nd > -0.14)          # le laser a vu une hauteur : un soupçon de vert suffit ; sinon il en faut plus


def zone(ctx):
    """Où les arbres se comptent un par un : rues, places, parkings, villes et villages, parcs et cimetières, abords des maisons (45 m), à 12 m autour des routes ; jamais un bois fermé loin des maisons, ni un rang de verger ou de vigne."""
    from nature_sol import VERGER, VIGNE, vegetation
    d = nature_sol_dur.lecture(ctx); pres = plaque(routes(ctx, 12.0)); parc = plaque([g for g, _ in ctx.couche("zone_d_activite_ou_d_interet", True) if g.area < 3e5])      # parc, square, cimetière, stade, camping, école
    bois = plaque([g for k, l in vegetation(ctx).items() if k and k.startswith("Forêt fermée") for g in l])
    z = ctx._nature_ville | pres | ndi.binary_dilation(d.ids > 0, iterations=2) | ((parc | (ctx._nature_dbat < 45)) & ~np.isin(ctx._nature_sol, (VERGER, VIGNE)))
    z &= ~bois | ctx._nature_ville | (d.ids > 0)
    return z.repeat(4, 0).repeat(4, 1)


def interdits(ctx):
    """Où un tronc ne peut pas être : chaussée dessinée et 80 cm de plus, bâtiments, ponts, voies ferrées, ombrières, piscines, eau."""
    vo = getattr(ctx, "voirie", None)                            # la chaussée dessinée est souvent plus large que celle de la BD TOPO
    dessinee = [vo.contour0.buffer(0.8, quad_segs=2)] if vo is not None and not vo.contour0.is_empty else []
    f = plaque(routes(ctx, 0.8, 0) + dessinee, R) | plaque([g.buffer(0.7) for g, _ in ctx.couche("batiment")], R) | sans_arbre(ctx)
    f |= plaque([g.buffer(0.6) for g in getattr(ctx, "bassins", [])], R)
    if ctx.eau["masque"].any():
        f |= ctx.eau["masque"].repeat(4, 0).repeat(4, 1)
    if getattr(ctx, "quais", None):                              # le bassin commence au mur du quai, le masque de l'eau parfois quelques mètres plus loin
        f |= plaque(list(shapely.get_parts(ctx.quais["devant"])), R)
    return f


def sans_arbre(ctx):
    """Ponts, voies ferrées et ombrières : ce que le laser y voit de haut n'est pas un arbre."""
    f = plaque(routes(ctx, 0.5, 1) + routes(ctx, 0.5, 2), R) | plaque([g.buffer(4) for g, _ in ctx.couche("troncon_de_voie_ferree", True)], R)
    return f | plaque([o[3].buffer(1) for L in nature_sol_dur.ombrieres(ctx).values() for o in L], R)


def couronnes(ctx):
    """Une ligne par couronne : cx, cy centre ; x, y pied possible ; h hauteur, l diamètre (m), nd indice de végétation, pir proche infrarouge, rond part d'un disque plein, loin du pied au centre, essence relevée (-1 inconnue).
    Rend aussi le feuillage découpé et la zone traitée, pour que les sommets du laser n'y replantent rien."""
    from skimage.segmentation import watershed
    nd, pir = ctx._nature_feuillage = feuillage(ctx); d = nature_sol_dur.lecture(ctx)      # repris par nature_arbres pour les arbres des champs
    vif, jeune = vivant(ctx, nd, d)
    H = np.where(plaque([g.buffer(1.2) for g, _ in ctx.couche("batiment")], R) | sans_arbre(ctx), 0, ctx.mnh)      # un toit déborde du plan : sa rive ferait de faux cyprès
    zo = zone(ctx)
    S = ndi.gaussian_filter(H, 1.6)
    vert = ndi.maximum_filter(vif, 3) > np.interp(S, [2.5, 4.0], [-0.03, -0.10]).astype(np.float32)      # le laser et la photo sont décalés d'un pixel ou deux ; un chêne liège, un olivier ou un pin clairsemé sont à peine verts, mais rien d'autre n'a quatre mètres de haut hors des bâtiments
    M = zo & vert & (S > 1.8)
    M = ndi.binary_opening(ndi.binary_closing(M) & zo & (S > 1.8), iterations=1)
    pics = M & (S >= ndi.maximum_filter(S, 5))
    r, c = np.nonzero(pics); v = S[r, c]; bon = np.ones(len(r), bool)
    for bas, haut, q in ((0, 5.5, 3), (5.5, 10, 4), (10, 90, 6)):                       # fenêtre selon la hauteur : un grand arbre n'a pas deux cimes à 3 m l'une de l'autre
        a = np.arange(-q, q + 1); dr, dc = np.nonzero(np.add.outer(a * a, a * a) <= q * q + 1); k = np.flatnonzero((v > bas) & (v <= haut))
        for i, j in zip(dr - q, dc - q):
            bon[k] &= v[k] >= S[np.clip(r[k] + i, 0, S.shape[0] - 1), np.clip(c[k] + j, 0, S.shape[1] - 1)]
    pics[r[~bon], c[~bon]] = False
    marques, n = ndi.label(pics, np.ones((3, 3)))
    if not n:
        return decrits(ctx, jeunes(ctx, nd, pir, jeune, M, interdits(ctx), d), nd, pir, vif, interdits(ctx)), M, zo
    W = watershed(-S, marques, mask=M)
    rr, cc = np.nonzero(W); w = W[rr, cc]
    aire = np.bincount(w, minlength=n + 1)[1:]
    moy = lambda v: np.bincount(w, v, minlength=n + 1)[1:] / np.maximum(aire, 1)
    my, mx = moy(rr.astype(float)), moy(cc.astype(float)); var = moy((rr - my[w - 1]) ** 2 + (cc - mx[w - 1]) ** 2)
    h = np.zeros(n); np.maximum.at(h, w - 1, H[rr, cc])
    l = 2 * np.sqrt(aire / np.pi) * R
    rond = aire / (2 * np.pi * np.maximum(var, 1e-6))                                    # 1 pour un disque plein, moins pour une bande
    # le pied : le point permis le plus proche du centre de la couronne
    F = interdits(ctx); r0, c0 = np.round(my).astype(int), np.round(mx).astype(int); r1, c1, loin = plus_proche(F, r0, c0); loin = loin * R
    X = lambda c: (c + 0.5) * R - MARGE
    Y = lambda r: COTE + MARGE - (r + 0.5) * R
    T = np.column_stack([X(mx), Y(my), np.where(loin > 0, X(c1), X(mx)), np.where(loin > 0, Y(r1), Y(my)), h, l, moy(nd[rr, cc]), moy(pir[rr, cc]), rond, loin])
    ok = (aire * R * R > 3.0) & (h > BAS) & ((moy(ndi.maximum_filter(vif, 3)[rr, cc] > 0) > 0.5) | (h > 4) & (moy(nd[rr, cc]) > 0.04)) & (loin < l / 2 + 1.5)
    ok &= (np.abs(T[:, 2:4] - COTE / 2) < COTE / 2 + 12).all(1)
    mur = lis(ctx, ctx._nature_dbat, T[:, 0], T[:, 1], 2.0); ok &= ~((l < 3.4) & (h > 2.6 * l) & (mur < 3.0))      # une lame haute et mince contre un mur : la rive du toit, une cheminée
    dur = lis(ctx, (d.dur > 0).astype(np.uint8), T[:, 0], T[:, 1], 2.0, 0) > 0; pk = lis(ctx, ndi.maximum_filter(d.ids, 3), T[:, 0], T[:, 1], 2.0, 0) > 0
    pose = (l < 8) & (rond > 0.6) & (moy(ndi.maximum_filter(vif, 3)[rr, cc]) > 0.05) & ((pk & (mur > 4)) | (dur & (mur > 8)))      # petit arbre sur du bitume : son vert est dilué, on le juge par rapport au sol voisin
    ok &= pose | ~((T[:, 6] < 0.04) & (h > 5)) & ~((T[:, 6] < 0.10) & ((rond < 0.7) | (mur < 3.0)))      # haut sans être vert, ou pâle et en lame : ombre d'un mur, cheminée, grue
    T = decrits(ctx, np.concatenate([T[ok], jeunes(ctx, nd, pir, jeune, M, F, d)]), nd, pir, vif, F)
    return T, ndi.binary_dilation(M, iterations=2), zo


def jeunes(ctx, nd, pir, jeune, M, F, d):
    """Arbres de parking, de place et de trottoir plantés après le relevé laser : une tache ronde, isolée, plus verte et plus sombre que le bitume. Ni pelouse, ni haie, ni voiture (plus longues), ni place peinte en bleu (plus claire)."""
    from skimage import measure
    from skimage.segmentation import watershed
    public = ctx._nature_ville & ~plaque([g for g, _ in ctx.couche("cadastre")])      # hors parcelle : trottoirs, places, giratoires
    pk = (ndi.binary_dilation(d.ids > 0, iterations=4) | public).repeat(4, 0).repeat(4, 1); O = []
    if not pk.any():
        return np.zeros((0, 10))
    B = ndi.binary_opening(pk & jeune & (ctx.mnh < 2.4) & ~ndi.binary_dilation(M, iterations=3), iterations=1); L = []
    rond = lambda q: 3 <= q.area * R * R <= 45 and q.solidity >= 0.75 and q.axis_major_length <= 1.8 * q.axis_minor_length
    for q in measure.regionprops(ndi.label(B)[0]):
        if q.area * R * R < 3:
            continue
        if rond(q):
            L.append((*q.centroid, q.area)); continue
        if q.area * R * R < 8:
            continue
        # plusieurs jeunes arbres qui se touchent, ou un arbre et son ombre : un arbre par tache plus verte. Large d'au moins 2,4 m, là où le laser ne voyait rien, sinon c'est une haie
        r, c = q.bbox[:2]; w = np.s_[r:q.bbox[2], c:q.bbox[3]]; E = np.pad(q.image & (ndi.maximum_filter(ctx.mnh[w], 3) < 0.6), 4)
        S = ndi.gaussian_filter(np.where(E, np.pad(nd[w], 4), -0.2), 1.8); W = watershed(-S, ndi.label(E & (S >= ndi.maximum_filter(S, 9)) & (S > 0.08), np.ones((3, 3)))[0], mask=E)
        L += [(o.centroid[0] + r - 4, o.centroid[1] + c - 4, o.area) for o in measure.regionprops(W, intensity_image=ndi.distance_transform_edt(E) * R) if rond(o) and o.intensity_max >= 1.2]
    for r, c, a in L:
        r, c, a = int(r), int(c), a * R * R
        if F[r, c] or nd[r, c] < (0.05 if d.ids[r // 4, c // 4] else 0.12):              # sur un trottoir, l'ombre d'un toit ou d'une voiture passe pour du vert pâle
            continue
        x, y, l = (c + 0.5) * R - MARGE, COTE + MARGE - (r + 0.5) * R, 2 * np.sqrt(a / np.pi) + 0.4
        if abs(x - COTE / 2) < COTE / 2 + 12 and abs(y - COTE / 2) < COTE / 2 + 12:
            O.append((x, y, x, y, max(3.0, 1.15 * l), l, nd[r, c], pir[r, c], 1.0, 0.0))
    return np.array(O).reshape(-1, 10)


def decrits(ctx, T, nd, pir, vif, F):
    """Arbres décrits un par un dans OpenStreetMap : ils donnent leur essence à la couronne qui les porte. Un arbre décrit que le laser n'a pas vu est planté si la photo montre du vert à sa place."""
    T = np.column_stack([T, np.full(len(T), -1.0)]); T, plus = palmiers(ctx, T, nd, pir, F); O = [o for o in releves(ctx) if (np.abs(np.array(o[:2]) - COTE / 2) < COTE / 2 + 12).all()]
    for x, y, e in O:
        if len(T):
            d = np.minimum(np.hypot(T[:, 0] - x, T[:, 1] - y), np.hypot(T[:, 2] - x, T[:, 3] - y)); k = int(np.argmin(d))
            if d[k] < max(2.0, T[k, 5] / 2):
                T[k, 10] = max(T[k, 10], e)
                continue
        r, c = int((COTE + MARGE - y) / R), int((x + MARGE) / R); w = np.s_[r - 1:r + 2, c - 1:c + 2]
        if vif[w].max() > 0 and not F[r, c] and e not in (LAURIER,):
            h = float(np.clip(ctx.mnh[w].max(), 3.5, 9.0)); plus.append((x, y, x, y, h, 0.7 * h, nd[r, c], pir[r, c], 1.0, 0.0, e))
    return np.concatenate([T, np.array(plus).reshape(-1, 11)])


def vus():
    """Arbres pointés un par un par quelqu'un qui les a vus (Lambert-93) : palmiers par lieu, et « _autres » : x, y, essence, d'où on le sait."""
    f = os.path.join(os.path.dirname(os.path.abspath(__file__)), "donnees66", "palmiers_vus.json")
    return json.load(open(f, encoding="utf-8")) if os.path.exists(f) else {}


def palmiers(ctx, T, nd, pir, F):
    """Palmiers pointés un par un sur la photo aérienne (donnees66/palmiers_vus.json) : le laser n'attrape qu'une partie de ces troncs minces. La couronne la plus proche, à moins de 3 m, devient un palmier ; sinon il est planté, à la hauteur que le laser lit autour,
    au point permis le plus proche, et pas du tout si la chaussée ou un toit le repousse de plus de 1,6 m. Renvoie les couronnes et les palmiers ajoutés."""
    d = vus()
    P = np.array([p for k, L in d.items() if k[0] != "_" for p in L], float).reshape(-1, 2) - (ctx.XO, ctx.YO); P = P[(np.abs(P - COTE / 2) < COTE / 2 + 12).all(1)]; plus, pris = [], 0
    if not len(P):
        return T, plus
    r, c = ((COTE + MARGE - P[:, 1]) / R).astype(int), ((P[:, 0] + MARGE) / R).astype(int); r1, c1, loin = plus_proche(F, r, c)
    for i, (x, y) in enumerate(P):
        g = np.where((T[:, 10] < 0) & (T[:, 4] > 2.4), np.minimum(np.hypot(T[:, 0] - x, T[:, 1] - y), np.hypot(T[:, 2] - x, T[:, 3] - y)), 99.0); k = int(np.argmin(g)) if len(g) else -1
        if k >= 0 and g[k] < 3.0:
            T[k, 10] = 8; pris += 1
        elif loin[i] * R <= 1.6 and (loin[i] > 0 or not F[r[i], c[i]]):
            if loin[i] > 0:
                x, y = (c1[i] + 0.5) * R - MARGE, COTE + MARGE - (r1[i] + 0.5) * R
            m = float(ctx.mnh[r[i] - 4:r[i] + 5, c[i] - 4:c[i] + 5].max()); h = float(np.clip(m, 5.0, 13.0)) if m > 3.5 else 7.0
            plus.append((x, y, x, y, h, 4.2, nd[r[i], c[i]], pir[r[i], c[i]], 1.0, 0.0, 8))
    ctx.journal(f"nature : {len(P)} palmiers pointés sur photo, dont {pris} que le laser avait vus et {len(plus)} plantés")
    return T, plus


def resineux(K):
    """Pin, cèdre, cyprès : un feuillage plus sombre dans l'infrarouge que celui des feuillus (seuils pris sur les arbres décrits un par un dans OpenStreetMap : 98 en médiane contre 129)."""
    return (K[:, 7] < 109) & (K[:, 6] < 0.36)


ESSENCES = ("FEUILLU", "CHENE_VERT", "LIEGE", "PLATANE", "OLIVIER", "PIN", "PARASOL", "CYPRES", "PALMIER", "SAPIN", "CROCHETS", "HETRE", "PEUPLIER", "FRUITIER", "EUCALYPTUS", "MIMOSA", "BUISSON", "CANNE", "LAURIER")      # même ordre que nature_arbres
LAURIER = 18
GENRES = {g: ESSENCES.index(e) for e, G in dict(PLATANE="Platanus", PIN="Pinus", OLIVIER="Olea", CYPRES="Cupressus", PALMIER="Phoenix Washingtonia Arecaceae Trachycarpus Chamaerops", PEUPLIER="Populus", EUCALYPTUS="Eucalyptus", MIMOSA="Acacia", LAURIER="Nerium",
                                                CHENE_VERT="Quercus", SAPIN="Cedrus Abies Picea", FRUITIER="Prunus Citrus Cercis Ficus",
                                                FEUILLU="Celtis Tilia Morus Acer Fraxinus Ulmus Melia Tipuana Jacaranda Robinia Sophora Styphnolobium Magnolia Gleditsia Ginkgo Tetradium").items() for g in G.split()}


def releves(ctx):
    """Arbres relevés un par un dans OpenStreetMap, ou vus par nous sur photo : x, y, essence (-1 si elle n'est pas dite)."""
    f = os.path.join(ctx.D, "osm.json"); L = [(x - ctx.XO, y - ctx.YO, ESSENCES.index(e)) for x, y, e, _ in vus().get("_autres", ())]
    for x, y, t in json.load(open(f)) if os.path.exists(f) else ():
        if t.get("natural") == "tree":
            nom = t.get("species") or t.get("taxon") or t.get("genus") or ""; g = (t.get("genus") or nom.split(" ")[0]).capitalize()
            L.append((x, y, ESSENCES.index("PARASOL") if "pinea" in nom else ESSENCES.index("CHENE_VERT") if "ilex" in nom else ESSENCES.index("LIEGE") if "suber" in nom else GENRES.get(g, -1)))
    return L
