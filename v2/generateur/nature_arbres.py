"""Arbres : repérés au laser (hauteur du sursol à 0,5 m), largeur mesurée, essence plausible, teinte lue sur la photo.
Dans les rues, les places, les parkings, les villages et au bord des routes, chaque couronne est découpée à part (nature_couronnes.py) ; ailleurs, un arbre par sommet du laser.
Export : meta['arbres'] = { n, t: [17 bornes], x: u16, y: u16, h: u8, l: u8, e: u8, c: u8 } en tableaux séparés, rangés par tuile de 500 m (i * 4 + j).
x, y en huitièmes de mètre depuis l'angle sud-ouest du bloc ; h hauteur et l largeur en 0,2 m et 0,1 m ; e essence ; c teinte (4 bits clarté, 4 bits jaune)."""
import numpy as np
from scipy import ndimage as ndi
from scipy.spatial import cKDTree
from shapely import contains_xy
from contexte import COTE, MARGE, TS
import nature_couronnes, nature_sol_dur
from nature_outils import lis, niveau, plaque, plus_proche, routes
from nature_sol import BATTUE, SPORT, VERGER, VIGNE, vegetation

(FEUILLU, CHENE_VERT, LIEGE, PLATANE, OLIVIER, PIN, PARASOL, CYPRES, PALMIER, SAPIN, CROCHETS, HETRE, PEUPLIER, FRUITIER, EUCALYPTUS, MIMOSA, BUISSON, CANNE, LAURIER) = range(19)
FUT = np.array([.22, .18, .30, .30, .26, .36, .66, .02, .60, .08, .36, .20, .10, .26, .34, .24, 0, 0, 0])      # bas de la couronne, part de la hauteur (modèles de arbres.bin)
PLAFOND = 52000                                                 # arbres par bloc
# largeur / hauteur admise pour chaque essence
FORME = np.array([(.5, 1.1), (.55, 1.2), (.6, 1.2), (.55, 1.1), (.7, 1.3), (.45, .95), (.75, 1.3), (.12, .3), (.45, .9), (.28, .5),
                  (.35, .75), (.5, 1.0), (.2, .5), (.8, 1.3), (.4, .8), (.7, 1.2), (.8, 1.6), (.5, 1.2), (.8, 1.3)])


def sommets(ctx):
    """Maximums locaux du sursol, hors bâtiments, ponts et véhicules. Renvoie x, y, h."""
    H = ctx.mnh.copy()
    exclu = plaque([g.buffer(0.9) for g, _ in ctx.couche("batiment")], 0.5) | plaque(routes(ctx, 0.5, 1) + routes(ctx, 0.5, 2), 0.5) | plaque(routes(ctx, -0.8, 0), 0.5)
    exclu |= plaque([g.buffer(5) for g, _ in ctx.couche("troncon_de_voie_ferree", True)], 0.5)
    exclu |= plaque([o[3].buffer(1) for L in nature_sol_dur.ombrieres(ctx).values() for o in L], 0.5)      # les arbres du relevé laser ont laissé la place aux ombrières
    H[exclu] = 0
    S = ndi.gaussian_filter(H, 1.3)
    pic = (S == ndi.maximum_filter(S, 5)) & (H > 1.25) & (S > 0.8)
    r, c = np.nonzero(pic)
    x, y = (c + 0.5) / 2 - MARGE, COTE + MARGE - (r + 0.5) / 2
    m = (x > -12) & (x < COTE + 12) & (y > -12) & (y < COTE + 12)                      # une petite marge : mêmes arbres écartés des deux côtés d'un bord
    r, c, x, y = r[m], c[m], x[m], y[m]
    creux = ndi.minimum_filter(ctx.mnh, 25)[r, c]                                      # sur les pentes fortes, le laser est décalé : on retire le socle
    h = np.maximum(ndi.maximum_filter(H, 3)[r, c] - np.where(creux > 0.5, creux, 0) * 0.5, 0)
    return H, r, c, x, y, h


def largeurs(H, r, c, h):
    """Diamètre moyen de la couronne : distance où la hauteur tombe, ou remonte vers l'arbre voisin, dans 12 directions. Puis son petit et son grand diamètre : un arbre de brise-vent est étroit en travers de la rangée et soudé à ses voisins le long d'elle."""
    a = np.arange(12) * np.pi / 6; k = np.arange(1, 17)
    n = len(r); R = np.full((n, 12), 16.0, np.float32); fini = np.zeros((n, 12), bool); av = np.repeat(h[:, None], 12, 1)
    for q in k:
        v = H[np.clip(r[:, None] + np.round(q * np.sin(a)).astype(int), 0, H.shape[0] - 1), np.clip(c[:, None] + np.round(q * np.cos(a)).astype(int), 0, H.shape[1] - 1)]
        stop = ~fini & ((v < 0.38 * h[:, None]) | (v > av + 0.5))
        R[stop] = q; fini |= stop; av = np.minimum(av, v)
    D = (R[:, :6] + R[:, 6:]) * 0.5
    R = np.sort(R, 1)[:, 2:10]                                                        # on ignore les directions extrêmes
    return R.mean(1) * 0.5 * 2, D.min(1), D.max(1)                                    # diamètres en m


def eclaircit(x, y, h, l, dr):
    """Garde les plus hauts, espacés selon leur largeur ; plus serrés près des routes qu'au fond des bois. Plafonne le total."""
    ordre = np.lexsort((y, x, -h)); x, y, h, l, dr = (a[ordre] for a in (x, y, h, l, dr))
    t = cKDTree(np.column_stack([x, y])); serre = 1.0
    for _ in range(8):
        loin = np.clip((dr - 45) / 150, 0, 1)
        r = np.clip(l * 0.42, 0.9, 4.2) * (1 + 0.8 * loin) * serre + (serre - 1) * 1.5 * loin
        p = t.query_pairs(float(r.max()), output_type="ndarray")
        d = np.hypot(x[p[:, 0]] - x[p[:, 1]], y[p[:, 0]] - y[p[:, 1]])
        a, b = p.min(1), p.max(1)                                                      # a plus haut que b
        g = d < np.maximum(r[a], r[b])
        a, b = a[g], b[g]
        garde = np.ones(len(x), bool)
        o = np.argsort(a, kind="stable"); a, b = a[o], b[o]
        for i, j in zip(a.tolist(), b.tolist()):
            if garde[i]:
                garde[j] = False
        n = int((garde & (x >= 0) & (x < COTE) & (y >= 0) & (y < COTE)).sum())
        if n <= PLAFOND:
            break
        serre *= max(1.08, (n / PLAFOND) ** 0.5)
    return ordre[garde], serre


def contexte_arbres(ctx, x, y):
    """Ce qui entoure chaque arbre : végétation, distance à l'eau, au bâti, à la route, altitude."""
    v = vegetation(ctx); d = {}
    p = lambda k: lis(ctx, plaque(sum((l for n, l in v.items() if n and n.startswith(k)), []), 2.0, True).astype(np.uint8), x, y, 2.0, 0) > 0
    d["conif"], d["feuil"], d["mixte"] = p("Forêt fermée de conif"), p("Forêt fermée de feu"), p("Forêt fermée mixte")
    d["haie"], d["ouvert"] = p("Haie"), p("Forêt ouverte") | p("Lande")
    a = ctx._nature_sol
    d["sol"] = lis(ctx, a.astype(np.uint8), x, y, 2.0, 0)
    eau = ctx.eau["masque"] | ctx.eau["galets"]
    douce = eau & (ctx.eau["T"] != 0) if ctx.eau["masque"].any() else eau
    fil = plaque([g.buffer(1.5) for g, q in ctx.couche("troncon_hydrographique", True) if niveau(q) == 0])
    e2 = lambda m: lis(ctx, ndi.distance_transform_edt(~m) * 2 if m.any() else np.full(m.shape, 999.0), x, y, 2.0)
    d["deau"] = np.minimum(e2(douce), e2(fil))
    d["dbat"] = lis(ctx, ctx._nature_dbat, x, y, 2.0)
    d["dense"] = lis(ctx, ctx._nature_dense, x, y, 2.0)
    d["ville"] = lis(ctx, ctx._nature_ville.astype(np.uint8), x, y, 2.0, 0) > 0
    d["olive"] = lis(ctx, plaque([g for g, q in ctx.couche("rpg") if str(q.get("code_group")) == "23"]).astype(np.uint8), x, y, 2.0, 0) > 0
    d["z"] = ctx.zsol(np.column_stack([x, y]))
    return d


def tire(u, choix):
    """Tirage pondéré : choix = [(essence, poids), ...]."""
    p = np.cumsum([c[1] for c in choix], dtype=float); p /= p[-1]
    return np.array([c[0] for c in choix])[np.searchsorted(p, u).clip(0, len(choix) - 1)]


def essences(ctx, x, y, h, l, dr, d, u, u2):
    """Essence plausible de chaque arbre, du cas général au plus précis."""
    X, Y, z = x + ctx.XO, y + ctx.YO, d["z"]
    # noyau par massif : les bois ne changent pas d'essence à chaque arbre (tirage lent + tirage par arbre)
    f = lambda t, s: 0.5 + 0.5 * np.sin(X / t + 3 * np.sin(Y / (t * 1.3) + s)) * np.sin(Y / t + 2 * np.sin(X / (t * 0.9) - s))
    m = np.clip(0.55 * f(90, 1.0) + 0.45 * u, 0, 0.999)
    elance = h / np.maximum(l, 0.5)
    albera = (X > 640000) & (Y < 6167000)                                              # Albères, Aspres, bas Vallespir : chêne liège
    e = np.where(z < 750, np.where(albera, tire(m, [(LIEGE, 40), (CHENE_VERT, 40), (FEUILLU, 20)]), tire(m, [(CHENE_VERT, 55), (FEUILLU, 30), (PIN, 15)])), FEUILLU)
    e = np.where((z >= 750) & (z < 1050), tire(m, [(FEUILLU, 55), (HETRE, 20), (CROCHETS, 25)]), e)
    e = np.where((z >= 1050) & (z < 1600), tire(m, [(HETRE, 45), (SAPIN, 30), (CROCHETS, 25)]), e)
    e = np.where(z >= 1600, tire(m, [(CROCHETS, 78), (SAPIN, 22)]), e)
    cf = tire(m, [(PIN, 78), (PARASOL, 22)])
    cf = np.where(z > 450, tire(m, [(CROCHETS, 45), (PIN, 40), (SAPIN, 15)]), cf)
    cf = np.where(z > 900, tire(m, [(SAPIN, 55), (CROCHETS, 45)]), cf)
    cf = np.where(z > 1600, tire(m, [(CROCHETS, 80), (SAPIN, 20)]), cf)
    e = np.where(d["conif"] | (d["mixte"] & (u2 < 0.5)), cf, e)
    fe = np.where(albera, tire(m, [(LIEGE, 45), (CHENE_VERT, 40), (FEUILLU, 15)]), tire(m, [(CHENE_VERT, 60), (FEUILLU, 40)]))
    fe = np.where(z >= 750, tire(m, [(FEUILLU, 70), (HETRE, 30)]), fe)
    fe = np.where(z >= 1050, tire(m, [(HETRE, 80), (FEUILLU, 20)]), fe)
    e = np.where(d["feuil"] & (z < 1700), fe, e)
    # plaine cultivée : haies coupe-vent de cyprès, chênes et frênes ; ripisylve ; cannes
    plaine = (z < 350) & ~d["conif"] & ~d["feuil"] & ~d["mixte"] & ~d["ville"]
    e = np.where(plaine, tire(u, [(FEUILLU, 45), (CHENE_VERT, 25), (OLIVIER, 12), (PIN, 18)]), e)
    e = np.where(plaine & (h < 4.5) & (l > h * 0.6), tire(u, [(OLIVIER, 40), (CHENE_VERT, 25), (BUISSON, 35)]), e)
    rive = (d["deau"] < 12) & (z < 900)
    e = np.where(rive & (h >= 6), tire(m, [(FEUILLU, 62), (PEUPLIER, 26), (PLATANE, 12)]), e)
    e = np.where(rive & (h < 6) & (z < 300) & ~d["ville"], tire(u, [(CANNE, 58), (FEUILLU, 30), (BUISSON, 12)]), e)
    # villes, villages et jardins
    cote = (X > 688000) & (z < 90)
    v = d["ville"]
    e = np.where(v & (h < 3.2), tire(u, [(BUISSON, 42), (OLIVIER, 20), (LAURIER, 26), (FRUITIER, 12)]), e)
    mer = tire(u, [(OLIVIER, 22), (CHENE_VERT, 12), (PIN, 14), (PALMIER, 18), (MIMOSA, 10), (FRUITIER, 10), (FEUILLU, 14)])
    terre = tire(u, [(OLIVIER, 22), (CHENE_VERT, 16), (PIN, 12), (PALMIER, 5), (MIMOSA, 9), (FRUITIER, 14), (FEUILLU, 22)])
    moyen = np.where(cote, mer, terre)
    e = np.where(v & (h >= 3.2) & (h < 8.5) & (z < 700), moyen, e)
    e = np.where(v & (h >= 8.5) & (z < 700), tire(u, [(PLATANE, 38), (PIN, 20), (PARASOL, 14), (FEUILLU, 14), (EUCALYPTUS, 8), (PALMIER, 6 if ctx.XO > 686000 else 1)]), e)
    e = np.where((elance > 2.7) & (h > 4.5) & (z < 700) & (v | d["haie"] | plaine), np.where(u < 0.85, CYPRES, PEUPLIER), e)
    # alignements au bord des routes de plaine
    e = np.where((dr < 7) & (h > 8) & (l > 5) & (z < 700) & ~d["conif"], np.where(u < 0.75, PLATANE, e), e)
    e = np.where((h < 2.1) & (e != CANNE) & (e != LAURIER) & (z < 1500), BUISSON, e)
    e = np.where(d["sol"] == VERGER, np.where(d["olive"], OLIVIER, FRUITIER), e)
    return e.astype(np.uint8)


def arbres_de_parking(ctx, x, y, h, l, e, u):
    """Dans un parking, à partir de 2,6 m, c'est un arbre planté sur tige : un tronc, jamais un buisson. Une essence par parking (platane, mûrier ou micocoulier, pin), comme les plantations d'alignement."""
    pk = nature_sol_dur.lecture(ctx).ids; i = lis(ctx, pk, x, y, 2.0, 0).astype(int); i = np.where(i > 0, i, lis(ctx, ndi.maximum_filter(pk, 3), x, y, 2.0, 0).astype(int))
    ids = np.array([0.0] + [ctx.alea(*g.centroid.coords[0], 31).random() for g, _ in nature_sol_dur.parkings(ctx)]); t = ids[i.clip(0, len(ids) - 1)]
    m = (i > 0) & (h >= 2.6) & np.isin(e, (BUISSON, LAURIER, CANNE, MIMOSA, FRUITIER, OLIVIER, CHENE_VERT, LIEGE))
    choix = np.where(t < 0.62, FEUILLU, np.where(t < 0.86, PLATANE, PARASOL)); choix = np.where((u > 0.85) | (choix == PARASOL) & (h < 3.5), FEUILLU, choix)
    return np.where(m, choix, e).astype(np.uint8), np.where(m, np.minimum(l, 0.95 * h), l)


def rues(ctx, x, y):
    """Nombre 0..1 propre à la rue la plus proche (son nom et sa commune) : une plantation d'alignement n'a qu'une essence, la même des deux côtés d'un bord de bloc."""
    from zlib import crc32
    from shapely import STRtree, points
    T = [(g, p) for g, p in ctx.couche("troncon_de_route") if p.get("nature") not in ("Sentier", "Escalier", "Bac ou liaison maritime")]
    if not T:
        return np.zeros(len(x))
    v = np.array([crc32(f"{p.get('nom_voie_ban_gauche') or p.get('nom_collaboratif_gauche') or p.get('cpx_numero') or p.get('cleabs')} {p.get('insee_commune_gauche')}".encode()) / 2 ** 32 for _, p in T])
    return v[STRtree([g for g, _ in T]).nearest(points(np.column_stack([x, y])))]


# rangées de palmiers VUES une par une sur une photo (de rue ou aérienne : étoile à l'ombre en éventail) et que ni OpenStreetMap ni les règles de forme ne donnent : deux bouts de l'axe, Lambert-93, et la distance à l'axe. Hors du littoral aucune
# règle ne les sépare des jeunes platanes et des cyprès (3 palmiers sur 24 arbres minces regardés) ; sur le littoral la règle tire au sort par rue. Candidats : essais/mesures/palmiers_cherche.py, puis la photo.
PALMERAIES = [
    ((673188, 6152698), (673246, 6152752), 6),                   # Amélie-les-Bains, avenue Général-Leclerc
    ((685229, 6169253), (685257, 6169345), 6), ((685169, 6169269), (685204, 6169252), 6),      # Ponteilla, avenue des Palmiers et sa rue
    ((690787, 6177667), (690823, 6177679), 6), ((690799, 6177625), (690832, 6177642), 6),      # Perpignan, place de Catalogne
    ((691148, 6177647), (691158, 6177661), 5), ((691178, 6177670), (691183, 6177674), 4),      # Perpignan, place Arago
    ((702805, 6175625), (702816, 6175800), 12), ((702816, 6175800), (702830, 6176040), 12), ((702830, 6176040), (702845, 6176270), 12), ((702845, 6176270), (702859, 6176440), 10),      # Canet, front de mer
    ((702650, 6175609), (702775, 6175603), 9), ((702770, 6175584), (702815, 6175592), 14),     # Canet, avenue et place de la Méditerranée
    ((702478, 6178020), (702499, 6178050), 5), ((702508, 6178085), (702515, 6178115), 5), ((701336, 6178164), (701338, 6178138), 9),      # Canet, voie Florence-Arthaud et entrée du port
    ((703001, 6188555), (703007, 6188690), 8), ((703009, 6188763), (703018, 6188900), 8), ((702998, 6188534), (703004, 6188534), 17), ((702991, 6188480), (702997, 6188516), 8),      # Port Barcarès, avenue et rond-point
    ((702477, 6160665), (702575, 6160713), 5),                   # Argelès-sur-Mer, avenue de la plage
    ((703631, 6159673), (703651, 6159643), 7),                   # Argelès-sur-Mer, allée d'un mas
    ((698876, 6167423), (698891, 6167400), 7), ((698891, 6167400), (698914, 6167385), 7), ((698914, 6167385), (698960, 6167361), 7.5),    # Elne, allée d'une villa, route de Latour
    ((698632, 6168094), (698649, 6168086), 5),                   # Elne, impasse El Moli
    ((695656, 6170135), (695625, 6170095), 6), ((695624, 6170115), (695617, 6170105), 4),      # Théza, l'Anell de l'Hort
    ((710642, 6153610), (710659, 6153576), 4.5), ((710663, 6153569), (710704, 6153506), 4.5),  # Banyuls-sur-Mer, front de mer
]


def palmeraie(X, Y):
    """Vrai pour un arbre assez proche de l'axe d'une rangée de PALMERAIES."""
    v = np.zeros(len(X), bool)
    for a, b, large in PALMERAIES:
        a = np.array(a, float); d = np.array(b, float) - a; t = np.clip(((X - a[0]) * d[0] + (Y - a[1]) * d[1]) / (d ** 2).sum(), 0, 1)
        v |= np.hypot(X - a[0] - t * d[0], Y - a[1] - t * d[1]) < large
    return v


def haies_hautes(x, y, h, l, f):
    """Rangées droites d'arbres étroits et serrés, seules sur leur ligne : renvoie (haie de cyprès, rangée de peupliers, axe de la rangée en radians). Le brise-vent de cyprès est partout dans la plaine, et ses houppiers soudés ne sont pas assez minces un par un
    pour la règle du cyprès isolé : le jeu en faisait des pins et des platanes. Sur 162 de ces rangées vues d'avion et 25 depuis la rue, celles que l'infrarouge dit résineuses sont des cyprès (deux fois sur trois au moins, jamais des palmiers) ;
    les autres, quand elles dépassent 12 m, sont des peupliers. f : résineux d'après l'infrarouge."""
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    from scipy.spatial import cKDTree
    n, rien = len(x), np.zeros(len(x), bool)
    k = np.flatnonzero(h > 4)                                    # un rang de verger ou une haie basse à côté n'empêche rien
    if len(k) < 4:
        return rien, rien, np.zeros(len(x))
    P = np.column_stack([x, y])[k]; g, j = cKDTree(P).query(P, k=min(9, len(k)), distance_upper_bound=14.0); v = np.isfinite(g); m = v.sum(1)
    Q = np.where(v[..., None], P[np.where(v, j, 0)], 0.0); c = Q.sum(1) / m[:, None]; D = (Q - c[:, None]) * v[..., None]
    a, b, w = ((D[..., p] * D[..., q]).sum(1) / m for p, q in ((0, 0), (1, 1), (0, 1))); r = np.sqrt(((a - b) / 2) ** 2 + w ** 2); large, long_ = np.maximum((a + b) / 2 - r, 0), (a + b) / 2 + r
    ok = (m >= 3) & (large < 1.0) & (long_ > 12 * large) & (h[k] >= 5) & (l[k] <= 6.5) & (h[k] >= 1.4 * l[k])
    i, q = np.nonzero(v & ok[:, None]); q = j[i, q]; t = ok[q]; i, q = i[t], q[t]
    _, s = connected_components(coo_matrix((np.ones(len(i)), (i, q)), shape=(len(k), len(k))), directed=False)
    n = np.bincount(s, ok); part = np.bincount(s, ok & f[k]) / np.maximum(n, 1); haut = np.bincount(s, np.where(ok, h[k], 0)) / np.maximum(n, 1); fin = np.bincount(s, np.where(ok, h[k] / np.maximum(l[k], 0.5), 0)) / np.maximum(n, 1)
    R = [rien.copy(), rien.copy(), np.zeros(len(x))]; R[2][k] = np.arctan2(w, (a - b) / 2) / 2
    R[0][k] = ok & (n[s] >= 4) & (part[s] >= 0.5); R[1][k] = ok & (n[s] >= 4) & (part[s] < 0.25) & (haut[s] >= 12) & (fin[s] >= 2)
    return R


def en_ville(ctx, x, y, h, l, K, d, e, u):
    """Essence des arbres de rue, de place, de parking et de jardin : la forme et l'infrarouge d'abord, puis une même essence par rue ou par parking."""
    X = x + ctx.XO; elance = h / np.maximum(l, 0.5); f = nature_couronnes.resineux(K); mince = (elance > 2.7) & (h > 4.5)
    pk = nature_sol_dur.lecture(ctx).ids; rang = lis(ctx, ndi.maximum_filter(pk, 5), x, y, 2.0, 0).astype(int)
    public = (rang > 0) | (lis(ctx, plaque([g for g, _ in ctx.couche("cadastre")]).astype(np.uint8), x, y, 2.0, 0) == 0)      # hors parcelle : rue, place, boulevard
    t = rues(ctx, x, y); ids = np.array([0.0] + [ctx.alea(*g.centroid.coords[0], 31).random() for g, _ in nature_sol_dur.parkings(ctx)]); t = np.where(rang > 0, ids[rang.clip(0, len(ids) - 1)], t)
    _, k = np.unique(np.where(rang > 0, 2.0 + rang, t), return_inverse=True); lu = K[:, 6] >= 0.10; f &= lu                      # sous 0,10 le bitume domine : l'infrarouge ne dit plus rien de l'essence, l'arbre ne vote pas
    n = np.bincount(k, public & lu); v = np.bincount(k, public & f) / np.maximum(n, 1)
    f = np.where(public & (n[k] >= 4) & (v[k] > 0.65), True, np.where(public & (n[k] >= 4) & (v[k] < 0.35), False, f))      # une plantation est d'une seule essence : la majorité de la rue ou du parking l'emporte sur une couronne mal lue
    cote = (X > 688000) & (d["z"] < 60); bas = d["z"] < 700
    # rue, place, parking
    p = np.where(t < 0.60, FEUILLU, np.where(t < 0.86, PLATANE, np.where(t < 0.93, FRUITIER, LAURIER)))                     # petits arbres : micocoulier, mûrier, tilleul ; jeunes platanes ; prunier, laurier sur tige
    p = np.where((p == LAURIER) & (h > 5) | (p == FRUITIER) & (h > 7), FEUILLU, p)
    p = np.where((h >= 9) | (l >= 7.5), np.where(t < 0.80, PLATANE, FEUILLU), p); p = np.where((h >= 14) & (l >= 7), PLATANE, p)
    p = np.where(cote & (elance > 1.25) & (h > 4) & (l < 6.5) & (t > 0.55), PALMIER, p)
    p = np.where((X > 680000) & (d["z"] < 150) & (elance > 1.9) & (h > 6.5) & (l < 6), PALMIER, p)      # haut, mince, sur un trottoir de la plaine : un palmier, pas un cyprès
    p = np.where(f & (p != PALMIER), np.where((l > 0.75 * h) | (t > 0.55), PARASOL, PIN), p)
    e = np.where(bas & public, p, e)
    # jardin privé : on garde le tirage, sauf quand l'infrarouge dit le contraire
    feuille = np.isin(e, (FEUILLU, PLATANE, FRUITIER, EUCALYPTUS, PEUPLIER, MIMOSA)); aiguille = np.isin(e, (PIN, PARASOL, CROCHETS, SAPIN))
    e = np.where(bas & ~public & f & feuille & (h > 4), np.where((l > 0.8 * h) & (h > 6), PARASOL, PIN), e)
    e = np.where(bas & ~public & ~f & aiguille, np.where(h > 9, FEUILLU, np.where(u < 0.5, CHENE_VERT, FEUILLU)), e)
    # haut et mince : un cyprès s'il est sombre dans l'infrarouge, s'il est seul ou si ses voisins sont minces aussi ; serré entre des couronnes larges, c'est l'un des arbres de l'alignement
    from scipy.spatial import cKDTree
    t = cKDTree(np.column_stack([x, y])); g, j = t.query(np.column_stack([x, y]), k=min(5, len(x))); g, j = g.reshape(len(x), -1)[:, 1:], j.reshape(len(x), -1)[:, 1:]
    pres = g < (l[:, None] + l[j]) / 2 + 2; part = (pres & mince[j]).sum(1) / np.maximum(pres.sum(1), 1); isole = pres.sum(1) == 0
    cyp = np.where(public, f | (isole & (u < 0.5)), f | isole | (part >= 0.6))
    e = np.where(bas & mince & (e != PALMIER) & cyp, np.where(f | (u < 0.8), CYPRES, PEUPLIER), e)
    haie, peuplier, axe = haies_hautes(x, y, h, l, nature_couronnes.resineux(K) & lu); haie, peuplier = ((q & bas & (e != PALMIER)) for q in (haie, peuplier))
    ctx.journal(f"nature : rangées de cyprès {int(haie.sum())} arbres (dont {int((haie & (e != CYPRES)).sum())} pris pour autre chose), de peupliers {int(peuplier.sum())}")
    e = np.where(haie, CYPRES, np.where(peuplier, PEUPLIER, e))
    vus = palmeraie(X, y + ctx.YO) & (h > 4) & (e != PALMIER)
    if vus.any():
        ctx.journal(f"nature : {int(vus.sum())} palmiers vus sur photo (PALMERAIES)")
    e = np.where(vus, PALMIER, e); e = np.where(K[:, 10] >= 0, K[:, 10], e).astype(np.uint8)
    ctx._brise_vent = haie & (e == CYPRES), axe
    return e


def infrarouge_sommets(ctx, r, c):
    """Indice de végétation et proche infrarouge moyens sur 2,5 m autour des sommets du laser (déjà lissés sur 1,5 m par nature_couronnes.feuillage)."""
    q = ctx.__dict__.pop("_nature_feuillage", None); k = (np.arange(5) - 2) if q is not None else ()
    return [sum(a[np.clip(r + i, 0, a.shape[0] - 1), np.clip(c + j, 0, a.shape[1] - 1)] for i in k for j in k) / 25 for a in q] if q is not None and len(r) else np.full((2, len(r)), -1.0)


def brise_vent(ctx, seul, x, y, h, K, z):
    """Tous les arbres de brise-vent de cyprès du bloc et l'axe de leur rangée : ceux de la ville, trouvés par en_ville, et ceux des champs, pris au sommet du laser (haies_hautes avec leur largeur en travers). Le troisième tableau dit lesquels sont aux champs."""
    n = len(x); haie, axe, champ = np.zeros(n, bool), np.zeros(n), np.zeros(n, bool)
    if seul.any():
        haie[seul], axe[seul] = ctx._brise_vent
    k = np.flatnonzero(~seul & (h > 4) & (z < 700))
    if len(k) > 3:
        q, _, a = haies_hautes(x[k], y[k], h[k], K[k, 9], nature_couronnes.resineux(K[k]) & (K[k, 6] >= 0.10)); champ[k] = q; axe[k] = np.where(q, a, axe[k]); haie |= champ
        ctx.journal(f"nature : brise-vent des champs {int(champ.sum())} arbres")
    return haie, axe, champ


def serre_haies(ctx, haie, axe, x, y, h, l, e, c, dr):
    """Un brise-vent est planté tous les mètres et demi : une couronne découpée au laser y couvre deux ou trois cyprès, un sommet du laser jusqu'à cinq. Elle est rendue par autant de fuseaux, le long de la rangée."""
    i = np.flatnonzero(haie & (e == CYPRES)); axe = axe[i]
    if not len(i):
        return x, y, h, l, e, c, dr
    n = np.clip(np.ceil(l[i] / (0.24 * h[i]) - 0.3), 1, 5).astype(int); k = np.repeat(np.arange(len(i)), n); j = np.arange(len(k)) - np.repeat(np.cumsum(n) - n, n)
    t = (j - (n[k] - 1) / 2) * l[i][k] / n[k]; X, Y = x[i][k] + t * np.cos(axe[k]), y[i][k] + t * np.sin(axe[k])
    ok = (X >= 0) & (X < COTE) & (Y >= 0) & (Y < COTE) & (lis(ctx, nature_couronnes.interdits(ctx).astype(np.uint8), X, Y, nature_couronnes.R, 0) == 0); ok |= n[k] == 1
    reste = np.ones(len(x), bool); reste[i[np.bincount(k, ok, len(i)) > 0]] = False      # si aucun fuseau ne trouve sa place, l'arbre reste où il était
    o = i[k][ok]; f = 0.94 + 0.12 * hasard(np.round((X[ok] + ctx.XO) * 2).astype(np.int64), np.round((Y[ok] + ctx.YO) * 2).astype(np.int64), 4)
    return tuple(np.concatenate([a[reste], b]) for a, b in ((x, X[ok]), (y, Y[ok]), (h, h[o] * f), (l, 0.24 * h[o] * f), (e, e[o]), (c, c[o]), (dr, dr[o])))


def fuseau(e, h, l):
    """Largeur écrite (dixièmes de mètre) d'un cyprès ou d'un peuplier : le jeu dessine en feuillu tout cyprès plus large que 0,24 fois sa hauteur et tout peuplier de plus de 0,6 (rendu/vegetation.js, lisArbres). Le générateur allait
    jusqu'à 0,3 : neuf cyprès sur dix étaient des feuillus à l'écran."""
    return np.minimum(l, np.where(e == CYPRES, np.floor(h * 0.48), np.where(e == PEUPLIER, np.floor(h * 1.2), 255)))


def vegetal(ctx, x, y, h, l, d):
    """Écarte ce qui n'est pas un arbre : véhicules, serres, mobilier, rangs de vigne, faux relief des falaises."""
    ph = ctx.photo.astype(np.float32) / 255
    v = ndi.uniform_filter(2 * ph[..., 1] - ph[..., 0] - ph[..., 2], 3); c = ndi.uniform_filter(ph.mean(-1), 3)
    r = np.clip((COTE + MARGE - y).astype(int), 0, ph.shape[0] - 1); k = np.clip((x + MARGE).astype(int), 0, ph.shape[1] - 1)
    v, c = v[r, k], c[r, k]
    ok = (c < 0.47) | (v > 0.05)
    ok &= ~((h < 4.6) & (v < 0.0) & (c > 0.33))                                        # voitures, camions, caravanes
    ok &= ~((d["sol"] == VIGNE) & (h < 2.6))
    ok &= ~(np.isin(d["sol"], (SPORT, BATTUE)) & (h < 7))                             # buts, poteaux, filets
    ok &= ~((d["sol"] == 7) & (h < 2.5)) & ~((d["z"] > 1800) & (h < 1.6))
    ruelle = (lis(ctx, ctx._nature_dbat, x, y, 2.0) < 3.5) & (lis(ctx, ctx._nature_dense, x, y, 2.0) > 0.22)
    ok &= ~(ruelle & ((v < 0.045) | (l < 1.8)))                                        # stores, corniches et câbles des vieux centres
    ok &= h < 42
    ok &= ~((l < 1.1) & (h > 5))                                                       # poteaux et pylônes
    import nature_sol_dur
    e = nature_sol_dur.lecture(ctx); pk = lis(ctx, (e.ids > 0).astype(np.uint8), x, y, 2.0, 0) > 0; dur = lis(ctx, e.dur.astype(np.uint8), x, y, 2.0, 0) > 0
    nd = lis(ctx, ndi.maximum_filter(e.nd, 3), x, y, 2.0, 0)                            # infrarouge : le plus vert des pixels voisins, car le laser et la photo sont décalés d'un mètre
    ok &= ~(pk & (nd < 0.10)) & ~(dur & (nd < 0.03) & (h < 7))                         # camion, ombrière, mât, abri : aucune feuille
    teinte = lum_jaune(ph, r, k)
    return ok, teinte


def montagne(ctx, x, y, h, z):
    """Faux arbres des falaises (le laser y mesure la paroi) et limite des arbres en altitude. Renvoie le tri et la hauteur bornée."""
    p = lambda dx, dy: ctx.zsol(np.column_stack([np.clip(x + dx, -MARGE, COTE + MARGE), np.clip(y + dy, -MARGE, COTE + MARGE)]))
    pente = np.hypot(p(5, 0) - p(-5, 0), p(0, 5) - p(0, -5)) / 10
    ok = ~((pente > 1.5) & (h > 5)) & ~((pente > 1.1) & (h > 14)) & ~((z > 2350) & (h > 3.5)) & (z < 2550)
    return ok, np.where(z > 1900, np.minimum(h, np.interp(z, [1900, 2350], [22, 5])), h)


def dans_l_eau(ctx, x, y, h):
    """Dans l'eau : rien en mer ni au large des étangs ; des roseaux près du bord ; un grand arbre seulement s'il penche depuis la berge."""
    eau = ctx.eau["masque"]
    if not eau.any():
        return np.zeros(len(x), bool), np.ones(len(x), bool)
    dedans = lis(ctx, eau.astype(np.uint8), x, y, 2.0, 0) > 0
    bord = lis(ctx, ndi.distance_transform_edt(eau) * 2, x, y, 2.0); mer = lis(ctx, ctx.eau["T"], x, y, 2.0, 0) == 0
    return dedans, ~dedans | (~mer & (bord < np.where(h < 6, 22, 4)))


def ecarte_des_routes(ctx, x, y):
    """Le laser voit la cime, parfois au-dessus de la chaussée : le tronc est ramené sur le bas-côté, à un mètre du bord."""
    vo = getattr(ctx, "voirie", None)                                                  # la chaussée dessinée est souvent plus large que celle de la BD TOPO
    dessinee = [vo.contour0.buffer(0.9, quad_segs=2)] if vo is not None and not vo.contour0.is_empty else []
    route = plaque(routes(ctx, 1.0, 0) + dessinee, 0.5)
    if not route.any():
        return x, y
    r = np.clip(((COTE + MARGE - y) * 2).astype(int), 0, route.shape[0] - 1); c = np.clip(((x + MARGE) * 2).astype(int), 0, route.shape[1] - 1)
    r1, c1, d = plus_proche(route, r, c)
    return np.where(d > 0, (c1 + 0.5) / 2 - MARGE, x), np.where(d > 0, COTE + MARGE - (r1 + 0.5) / 2, y)


def lum_jaune(ph, r, k):
    """Teinte sur un octet : clarté (4 bits hauts) et part de jaune (4 bits bas), relevées au sommet éclairé de l'arbre."""
    m = ndi.uniform_filter(ph, (5, 5, 1))[r, k]
    s = m.sum(1) + 1e-3
    a = np.clip((s / 3 - 0.16) / 0.30, 0, 1); b = np.clip((m[:, 0] - m[:, 2]) / s / 0.22 + 0.25, 0, 1)
    return (np.round(a * 15).astype(int) << 4 | np.round(b * 15).astype(int)).astype(np.uint8)


def construire(ctx):
    H, r, c, x, y, h = sommets(ctx)
    T, pris, ou = nature_couronnes.couronnes(ctx)                                          # colonnes : centre, pied, hauteur, diamètre, végétation, infrarouge, rondeur, écart du pied, essence relevée
    libre = ~pris[r, c] & ~(ou[r, c] & (h >= nature_couronnes.BAS)); r, c, x, y, h = r[libre], c[libre], x[libre], y[libre], h[libre]
    l, etroit, long_ = largeurs(H, r, c, h) if len(x) else np.zeros((3, 0))
    ns = len(x); K = np.concatenate([np.full((ns, T.shape[1]), -1.0), T]); seul = np.arange(len(K)) >= ns
    K[:ns, 6:10] = np.column_stack([*infrarouge_sommets(ctx, r, c), long_, etroit])     # pour les arbres pris au sommet : infrarouge, grand et petit diamètre
    x, y, h, l = (np.concatenate(q) for q in ((x, T[:, 0]), (y, T[:, 1]), (h, T[:, 4]), (l, T[:, 5])))
    d_route = ndi.distance_transform_edt(~plaque(routes(ctx))) * 2
    if not len(x):
        ctx.meta["arbres"] = dict(n=0, t=[0] * 17); ctx.leger["arbres"] = dict(n=0); return
    sol = lis(ctx, ctx._nature_sol.astype(np.uint8), x, y, 2.0, 0); z = ctx.zsol(np.column_stack([x, y]))
    ok, teinte = vegetal(ctx, x, y, h, l, dict(sol=sol, z=z)); ok |= seul               # une couronne découpée a déjà été jugée sur l'infrarouge
    ok2, h = montagne(ctx, x, y, h, z); ok &= ok2
    mouille, ok2 = dans_l_eau(ctx, x, y, h); ok &= ok2
    x, y = ecarte_des_routes(ctx, x, y); x, y = np.where(seul, K[:, 2], x), np.where(seul, K[:, 3], y)
    if getattr(ctx, "bassins", None):
        ok &= seul | ~(lis(ctx, plaque([g.buffer(0.6) for g in ctx.bassins], 0.5).astype(np.uint8), x, y, 0.5, 0) > 0)
    if getattr(ctx, "quais", None):                                                     # dans le bassin, au pied d'un quai : un mât, pas un arbre
        ok &= ~contains_xy(ctx.quais["devant"], x, y)
    ok &= seul | (lis(ctx, ctx._nature_dbat, x, y, 2.0) > 0.7)                                  # rue trop étroite pour un arbre
    dr = lis(ctx, d_route, x, y, 2.0)
    i = np.flatnonzero(ok & (h > 1.25))
    g, serre = eclaircit(x[i], y[i], h[i], l[i], dr[i]); i = i[g]
    dans = (x[i] >= 0) & (x[i] < COTE) & (y[i] >= 0) & (y[i] < COTE); i = i[dans]
    x, y, h, l, dr, teinte, mouille, K, seul = x[i], y[i], h[i], l[i], dr[i], teinte[i], mouille[i], K[i], seul[i]
    X8, Y8 = np.round((x + ctx.XO) * 2).astype(np.int64), np.round((y + ctx.YO) * 2).astype(np.int64)
    u = hasard(X8, Y8, 1); u2 = hasard(X8, Y8, 2)
    d = contexte_arbres(ctx, x, y)
    e = essences(ctx, x, y, h, l, dr, d, u, u2)
    e = np.where(mouille & (h < 6), CANNE, e).astype(np.uint8); e, l = arbres_de_parking(ctx, x, y, h, l, e, u)
    if seul.any():
        e[seul] = en_ville(ctx, x[seul], y[seul], h[seul], l[seul], K[seul], {k: v[seul] for k, v in d.items()}, e[seul], u[seul])
    haie, axe, champ = brise_vent(ctx, seul, x, y, h, K, d["z"]); e = np.where(champ, CYPRES, e).astype(np.uint8)
    espace = np.clip((dr - 45) / 150, 0, 1) * 0.8 * serre + serre                      # là où l'on a éclairci, les arbres gardés remplissent le vide
    bois = d["conif"] | d["feuil"] | d["mixte"]
    l = np.clip(l * np.where(bois, np.minimum(1.0 + 0.8 * (espace - 1), 1.9), 1.0) * 1.08, FORME[e, 0] * h, np.where(seul & (e == CYPRES), 0.66, FORME[e, 1]) * h * np.where(bois, 1.25, 1.0))      # cyprès de ville : la largeur mesurée, que serre_haies partage et que fuseau ramène
    l = np.where(h < 5, np.minimum(l, 2 * (np.maximum(dr, 0) + 1.2)), l)                # une couronne basse ne déborde pas sur la chaussée
    l = np.where(seul, np.minimum(l, 2 * (np.maximum(dr, 0) + np.interp(FUT[e] * h, [1.0, 2.2, 3.2], [0.8, 2.0, 9.0]))), l)      # ni une branche plus basse que le regard du conducteur
    l = np.where(e == PALMIER, np.clip(l, 3.2, 5.5), l); h = np.where(e == CANNE, np.clip(h, 2.2, 5), h)
    l = np.where(champ, np.clip(K[:, 8], 0.24 * h, 1.3 * h), l)
    x, y, h, l, e, teinte, dr = serre_haies(ctx, haie, axe, x, y, h, l, e, teinte, dr)
    exporte(ctx, x, y, h, l, e, teinte)
    troncs(ctx, x, y, h, dr)
    n = np.bincount(e, minlength=19)
    ctx.journal(f"nature : {len(x)} arbres (espacement x{serre:.2f}), essences {n.tolist()}")


def hasard(a, b, sel):
    """Nombre 0..1 tiré de coordonnées entières : même résultat dans tous les blocs."""
    v = np.sin(a * 12.9898 % 6283.18 + b * 78.233 % 6283.18 + sel * 37.719) * 43758.5453
    return v - np.floor(v)


def exporte(ctx, x, y, h, l, e, c):
    t = np.minimum(x // TS, 3).astype(int) * 4 + np.minimum(y // TS, 3).astype(int)
    o = np.lexsort((np.round(y, 1), t))
    q = lambda a, k, m: np.clip(np.round(a[o] * k), 0, m)
    h5, l10 = q(h, 5, 255), q(l, 10, 255)
    ctx.meta["arbres"] = dict(n=len(x), t=np.searchsorted(t[o], np.arange(17)).tolist(), x=q(x, 8, 15999).astype("u2"), y=q(y, 8, 15999).astype("u2"),
                              h=h5.astype("u1"), l=fuseau(e[o], h5, l10).astype("u1"), e=e[o], c=c[o])
    # échantillon clairsemé pour la version lointaine : les plus hauts d'abord, élargis pour tenir la place des absents
    n = min(len(x), 1500)
    s = np.argsort(-(h * 0.6 + l) * (0.55 + 0.45 * hasard(np.round(x * 7).astype(np.int64), np.round(y * 7).astype(np.int64), 3)))[:n]; s = s[np.argsort(y[s])]
    k = float(np.clip(np.sqrt(len(x) / max(1, n)) * 0.6, 1.0, 2.6))
    q = lambda a, f, m: np.clip(np.round(a[s] * f), 0, m); h5, l10 = q(h, 5, 255), q(l, 10 * k, 255)
    ctx.leger["arbres"] = dict(n=n, k=k, x=q(x, 8, 15999).astype("u2"), y=q(y, 8, 15999).astype("u2"),
                               h=h5.astype("u1"), l=fuseau(e[s], h5, l10).astype("u1"), e=e[s], c=c[s])


def troncs(ctx, x, y, h, dr):
    """Obstacle d'un mètre au pied des grands arbres, jamais près d'une route."""
    m = (h > 7) & (dr > 5)
    ctx.occ[np.clip((COTE - y[m]).astype(int), 0, COTE - 1), np.clip(x[m].astype(int), 0, COTE - 1)] = True
