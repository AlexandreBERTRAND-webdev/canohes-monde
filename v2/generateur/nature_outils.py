"""Outils communs aux modules Nature : plaques (rasters) avec marge, couches lues une fois, moyennes de voisinage.
Toutes les plaques vont de -MARGE à COTE + MARGE, ligne 0 = nord, `res` mètres par pixel."""
import numpy as np
from scipy import ndimage as ndi
from contexte import COTE, MARGE

L = COTE + 2 * MARGE


def plaque(geoms, res=2.0, partout=False):
    """Masque booléen des pixels couverts par des géométries."""
    from rasterio import features
    from rasterio.transform import from_origin
    n = int(round(L / res))
    gs = [g for g in geoms if g is not None and not g.is_empty]
    if not gs:
        return np.zeros((n, n), bool)
    return features.rasterize([(g, 1) for g in gs], out_shape=(n, n), transform=from_origin(-MARGE, COTE + MARGE, res, res), fill=0, dtype="uint8", all_touched=partout) > 0


def valeurs(paires, res=2.0, dtype="int32"):
    """Plaque de valeurs : liste de (géométrie, entier), 0 ailleurs ; la dernière l'emporte."""
    from rasterio import features
    from rasterio.transform import from_origin
    n = int(round(L / res))
    if not paires:
        return np.zeros((n, n), dtype)
    return features.rasterize(paires, out_shape=(n, n), transform=from_origin(-MARGE, COTE + MARGE, res, res), fill=0, dtype=dtype)


def lis(ctx, a, x, y, res, ordre=1):
    """Valeur de la plaque `a` aux points locaux (tableaux x, y)."""
    r = (COTE + MARGE - np.asarray(y, float)) / res - 0.5
    c = (np.asarray(x, float) + MARGE) / res - 0.5
    return ndi.map_coordinates(a, [np.clip(r, 0, a.shape[0] - 1), np.clip(c, 0, a.shape[1] - 1)], order=ordre, mode="nearest")


def reduit(a, k):
    """Moyenne par paquets de k x k pixels."""
    n = a.shape[0] // k * k
    return a[:n, :n].reshape(n // k, k, n // k, k, *a.shape[2:]).mean((1, 3))


def plus_proche(F, r, c, portee=(14, 60)):
    """Pixel libre (F faux) le plus proche de chaque pixel (r, c) : (r1, c1, distance en pixels). Une carte de distance de tout le bloc prendrait trois secondes, pour quelques milliers de points."""
    r1, c1, d1 = r.copy(), c.copy(), np.zeros(len(r)); k = np.flatnonzero(F[r, c]); deja = 0
    for p in portee:
        if not len(k):
            return r1, c1, d1
        a = np.arange(-p, p + 1); d2 = np.add.outer(a * a, a * a); i, j = np.nonzero((d2 <= p * p) & (d2 > deja)); o = np.argsort(d2[i, j], kind="stable"); i, j = i[o] - p, j[o] - p; reste = []
        for lot in np.array_split(k, len(k) * len(i) // 4000000 + 1):
            y, x = r[lot, None] + i, c[lot, None] + j
            libre = ~F[np.clip(y, 0, F.shape[0] - 1), np.clip(x, 0, F.shape[1] - 1)] & (y >= 0) & (x >= 0) & (y < F.shape[0]) & (x < F.shape[1])
            m = libre.argmax(1); vu = libre[np.arange(len(lot)), m]; q, m = lot[vu], m[vu]
            r1[q], c1[q], d1[q] = r[q] + i[m], c[q] + j[m], np.hypot(i[m], j[m]); reste.append(lot[~vu])
        k = np.concatenate(reste); deja = p * p
    if len(k):
        d, (i, j) = ndi.distance_transform_edt(F, return_indices=True); r1[k], c1[k], d1[k] = i[r[k], c[k]], j[r[k], c[k]], d[r[k], c[k]]
    return r1, c1, d1


def coeur(a, res):
    """Coupe la marge : ne garde que le bloc."""
    m = int(round(MARGE / res)); n = int(round(COTE / res))
    return a[m:m + n, m:m + n]


def majorite(a, classes, taille):
    """Remplace chaque pixel par la classe dominante de son voisinage (supprime le poivre et sel)."""
    meilleur, res = np.full(a.shape, -1.0, np.float32), a.copy()
    for k in classes:
        v = ndi.uniform_filter((a == k).astype(np.float32), taille)
        m = v > meilleur
        meilleur[m] = v[m]; res[m] = k
    return res


def actif(p):
    return p.get("etat_de_l_objet") in (None, "En service")


def niveau(p):
    v = str(p.get("position_par_rapport_au_sol") or "0")
    return int(v) if v.lstrip("-").isdigit() else 0


def routes(ctx, plus=0.0, niv=None):
    """Emprise des routes carrossables (largeur connue + `plus` de chaque côté). niv : filtre de niveau, None = toutes."""
    res = []
    for g, p in ctx.couche("troncon_de_route"):
        if p.get("nature") in ("Sentier", "Escalier", "Bac ou liaison maritime") or not actif(p) or (niv is not None and niveau(p) != niv):
            continue
        l = float(p.get("largeur_de_chaussee") or 0) or (3.0 if p.get("nature") in ("Chemin", "Route empierrée") else 5.0)
        res.append(g.buffer(l / 2 + plus, cap_style="flat"))
    return res
