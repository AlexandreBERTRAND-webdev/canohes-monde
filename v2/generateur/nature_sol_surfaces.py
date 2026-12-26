"""Le sol décidé par surface entière, 2 m par pixel : une cour, une place, un îlot entre deux voies n'ont pas un sol tacheté.

nature_sol_dur lit une probabilité par pixel ; ici, trois étapes la rendent plausible :
- ce que la photo ne montre pas (pied des murs, ombre portée, dévers d'un toit, voiture, camion, dessous d'un arbre) ne compte pas : le sol y continue celui d'à côté ;
- les pixels voisins se mettent d'accord, surtout dans la même parcelle et là où la photo ne montre aucune limite, et penchent vers la matière dominante de leur parcelle ;
- un îlot de moins de 100 m2 rejoint la surface qui l'entoure, sauf un massif, une haie ou un arbre prouvés par l'infrarouge ; les bords sont redressés sans laisser de jour entre deux surfaces.
Toutes les plaques vont de -MARGE à COTE + MARGE, ligne 0 = nord, comme dans nature_outils."""
import numpy as np
import shapely
from scipy import ndimage as ndi
from nature_outils import valeurs

ILOT = 25                                                        # plus petite surface gardée, en pixels de 4 m2
ALLEE, VUE = 10, 0.6                                             # plus petite allée, terrasse ou cour gardée au milieu d'un jardin, et ce que la photo doit en dire
COUR, ABORDS, COEUR = 0.6, 0.4, 5                                # allée ou cour d'une maison : part de sol dur que la photo montre en son coeur (COEUR pixels au moins), et sur ses bords
MASSIF = 5                                                       # plus petit massif planté gardé quand l'infrarouge le prouve
PAS = ((0, 1, 1.0), (1, 0, 1.0), (1, 1, 0.7), (1, -1, 0.7), (0, 3, 0.5), (3, 0, 0.5), (2, 2, 0.5), (2, -2, 0.5))      # voisins qui se mettent d'accord, et leur poids
ACCORD, PARCELLE = 0.85, 0.9                                     # force de l'accord entre voisins, poids de la matière dominante de la parcelle
DURS, PARENTS = 3, 0.8                                           # les trois premières matières sont dures ; soutien qu'un sol dur donne à un autre sol dur, un tendre à un autre tendre
TOURS = 6                                                        # passages de l'accord ; au-delà, plus rien ne bouge
VOIE = 0.15                                                      # accord avec une voie ou un parking déjà décidés : la rue ne décide pas du jardin qui la borde
HUIT = np.ones((3, 3), bool)
VOIE_SEULE, ILE = 60, 0                                          # ESSAI
MUR = 40                                                         # pixel sous un bâtiment, le temps d'effacer les îlots : ni matière, ni voisin


def confiance(e):
    """Ce que vaut la photo en chaque pixel, de 0 (sol caché) à 1."""
    haut = e.hm > 1.5; feuille = haut & (e.nd > 0.15); pied = ndi.binary_dilation(e.bati, HUIT)
    w = np.clip((e.cl / e.ref - 0.42) / 0.2, 0.05, 1.0).astype(np.float32)      # à l'ombre, le bitume, la terre et l'herbe se ressemblent
    w[pied] *= 0.25; w[haut & ~feuille] = 0; w[e.bati] = 0
    bois = ndi.uniform_filter(feuille.astype(np.float32), 9)      # un arbre seul se pose sur le sol d'à côté ; un bosquet, un parc, un jardin planté ont leur propre sol
    w[feuille] = (np.maximum(w, 0.5) * np.where(e.dur, 0.1, np.clip(0.25 + 1.2 * (bois - 0.25), 0.25, 0.9)))[feuille]      # sol imperméable selon l'OCS GE : l'arbre pousse dans le goudron
    return w


def parcelles(ctx, fixe):
    """Numéro de surface par pixel : la parcelle du cadastre, sinon (domaine public) l'espace d'un seul tenant entre deux voies."""
    a = valeurs([(g, i + 1) for i, (g, _) in enumerate(ctx.couche("cadastre"))])
    lab, _ = ndi.label((a == 0) & ~fixe); m = lab > 0; a[m] = lab[m] + a.max()
    return a


def accorde(ctx, e, P, fixe):
    """Matière de chaque pixel après accord avec ses voisins. `fixe` : pixels déjà décidés (voie, parking), qui comptent comme voisins mais ne changent pas."""
    nb = P.shape[-1]; w = confiance(e); w[fixe] = 0; u = parcelles(ctx, fixe)
    n = np.bincount(u.ravel(), w.ravel()) + 1e-3; aire = np.bincount(u.ravel())
    M = np.stack([np.bincount(u.ravel(), (w * P[..., k]).ravel()) for k in range(nb)]) / n                        # part de chaque matière dans la parcelle, là où elle se voit
    # les sols durs se soutiennent entre eux, les tendres aussi : une cour claire hésite entre béton et gravier, pas avec le gazon ; seulement là où le sol se voit
    vu = np.where((e.hm < 1.5) & ~ndi.binary_dilation(e.bati, HUIT), PARENTS * np.clip((w - 0.4) / 0.4, 0, 1), 0).astype(np.float32)

    def parents(Q, p):
        for g in (slice(0, DURS), slice(DURS, nb)):
            t = Q[g].sum(0)
            for q in Q[g]:
                q += p * (t - q)
        return Q
    M = np.log(parents(M, PARENTS) * np.minimum(n / 12, 1) + (1 - np.minimum(n / 12, 1)) / nb + 0.04) * (PARCELLE * np.minimum(1.0, 700 / np.maximum(aire, 1)))      # une grande parcelle a droit à plusieurs sols
    U = np.log(P.transpose(2, 0, 1) + 0.03) * w + M.astype(np.float32)[:, u]
    if fixe.any():
        U[:, fixe] = np.where(np.arange(nb)[:, None] == e.k[fixe][None], 0.0, -30.0)
    c, d = ndi.uniform_filter(e.cl, 3), ndi.uniform_filter(e.nd, 3); L = []
    H, W = w.shape
    for r, s, poids in PAS:                                       # lien avec un voisin : fort dans la même surface, faible quand la photo montre une limite
        a, b = (slice(0, H - r), slice(max(0, -s), W - max(0, s))), (slice(r, H), slice(max(0, s), W - max(0, -s)))
        lien = np.exp(-((c[a] - c[b]) / 0.09) ** 2 - ((d[a] - d[b]) / 0.10) ** 2); lien = np.maximum(lien, 1 - np.minimum(w[a], w[b]))
        L.append((a, b, (poids * ACCORD * lien * np.where(u[a] == u[b], 1.0, np.where(fixe[a] | fixe[b], VOIE, 0.35))).astype(np.float32)))
    e.w = w; Q = _part(U)
    for _ in range(int(TOURS)):
        S = U.copy(); parents(Q, vu)
        for a, b, f in L:
            S[(slice(None), *a)] += f * Q[(slice(None), *b)]; S[(slice(None), *b)] += f * Q[(slice(None), *a)]
        Q = _part(S)
    return Q


def _part(U):
    Q = np.exp(U - U.max(0)); return Q / Q.sum(0)


def cours(e, P, q):
    """L'allée, la terrasse ou la cour d'une maison, que la photo montre nettement : elle ne se fond pas dans le jardin de sa parcelle."""
    d = ndi.uniform_filter(P[..., :DURS].sum(-1), 3); m = (d > ABORDS) & (e.hm < 1.5) & ~e.bati & (q >= DURS) & (ndi.distance_transform_edt(~e.bati) * 2 < 16)
    lab, n = ndi.label(ndi.binary_opening(m, np.ones((2, 2)))); N = lambda v: np.bincount(lab.ravel(), v.ravel(), n + 1)
    bon = (N((d > COUR) & (e.w > 0.4)) >= COEUR) & (N(m) >= ALLEE); bon[0] = False; V = np.stack([N(P[..., k]) for k in range(DURS)]); k = V.argmax(0); k[(k == 0) & (V[0] < 0.6 * V.sum(0))] = DURS - 1      # clair ou gris, on ne sait pas : gravier
    return np.where(bon[lab], k[lab], q).astype(q.dtype)


def sans_ilots(k, garde=None, change=None, taille=ILOT, tours=4, durs=(), sur=None, voie=None, coupe=None):
    """Rend chaque îlot de moins de `taille` pixels à la matière qui le borde le plus. `garde(k)` : pixels d'îlots prouvés ; `change` : là où on a le droit de toucher.
    Une terrasse ou une allée de maison (matière de `durs`, au moins ALLEE pixels, sol tendre autour) reste quand la photo la montre bien (`sur`, de 0 à 1).
    `voie` : une chaussée compte peu comme voisine, sinon la bande d'herbe qui la borde deviendrait du goudron."""
    k = k.copy(); H, W = k.shape
    for _ in range(tours):
        lab, n = _regions(k if coupe is None else np.where(coupe & (k == 0), VOIE_SEULE, k)); aire = np.bincount(lab.ravel(), minlength=n + 1); petit = aire < taille; petit[np.unique(lab[k == MUR])] = False
        if change is not None:
            petit &= np.bincount(lab.ravel(), change.ravel(), n + 1) > 0.99 * aire
        if garde is not None:
            petit &= np.bincount(lab.ravel(), garde(k).ravel(), n + 1) < 0.5 * aire
        bord = np.unique(np.r_[lab[0], lab[-1], lab[:, 0], lab[:, -1]]); petit[bord] = False      # coupé par le bord du calcul : on ne sait pas sa taille
        if not petit.any():
            break
        nk = int(k.max()) + 1; V = np.zeros((n + 1, nk))       # longueur de frontière de chaque îlot avec chaque matière ; celle d'un autre îlot compte peu
        for a, b in (((slice(0, H - 1), slice(None)), (slice(1, H), slice(None))), ((slice(None), slice(0, W - 1)), (slice(None), slice(1, W)))):
            for p, q in ((a, b), (b, a)):
                m = (lab[p] != lab[q]) & petit[lab[p]] & (k[q] != MUR); g, w = lab[q][m], k[q][m].astype(int); f = np.where(petit[g], 0.1, 1.0 if voie is None else np.where(voie[q][m], 0.25, 1.0)); V += np.bincount(lab[p][m] * nk + w, f, (n + 1) * nk).reshape(n + 1, nk)
        m = petit & (V.sum(1) > 0); nv = V.argmax(1)
        if voie is not None and ILE:
            W_ = np.zeros(n + 1)
            for a, b in (((slice(0, H - 1), slice(None)), (slice(1, H), slice(None))), ((slice(None), slice(0, W - 1)), (slice(None), slice(1, W)))):
                for p, q in ((a, b), (b, a)):
                    z = (lab[p] != lab[q]) & petit[lab[p]] & voie[q]; W_ += np.bincount(lab[p][z], minlength=n + 1) * 0.25
            v = np.zeros(n + 1, int); v[lab.ravel()] = k.ravel(); m &= ~((aire >= ILE) & (W_ > 0.8 * V.sum(1)) & ~np.isin(v, durs))
        if len(durs):
            v = np.zeros(n + 1, int); v[lab.ravel()] = k.ravel(); p = 1.0 if sur is None else np.bincount(lab.ravel(), sur.ravel(), n + 1) / np.maximum(aire, 1)
            m &= ~(np.isin(v, durs) & (aire >= ALLEE) & (p > VUE) & (V[:, [d for d in durs if d < V.shape[1]]].sum(1) < 0.4 * V.sum(1)))
        q = m[lab]; k[q] = nv[lab[q]]
    return k


def _regions(k):
    """Numérote les surfaces d'un seul tenant et d'une seule matière."""
    from skimage.measure import label
    return label(k.astype(np.int16) + 1, connectivity=1, background=-1, return_num=True)


def droit(k, tol=3.4, change=None):
    """Redresse la frontière entre deux matières : même découpage, sans trou ni recouvrement, avec moins de sommets."""
    from rasterio import features
    F = list(features.shapes(k.astype(np.int16), mask=change))
    if not F:
        return k
    G = np.array([shapely.Polygon(g["coordinates"][0], g["coordinates"][1:]) for g, _ in F]); S = shapely.coverage_simplify(G, tol / 2, simplify_boundary=False); bon = shapely.is_valid(S) & ~shapely.is_empty(S)
    r = features.rasterize([(g, int(v) + 1) for g, (_, v), ok in zip(S, F, bon) if ok], out_shape=k.shape, fill=0, dtype="int16")
    q = r > 0 if change is None else (r > 0) & change
    k = k.copy(); k[q] = r[q] - 1
    return k


def sous_les_murs(a, bati, voisins=None):
    """Sous un bâtiment, le sol continue celui de dehors : sans quoi une bande d'herbe dépasse au pied des murs, là où la carte et le mur dessiné diffèrent d'un mètre."""
    sans = bati if voisins is None else bati | ~voisins
    if sans.all() or not bati.any():
        return a
    i = ndi.distance_transform_edt(sans, return_distances=False, return_indices=True); a = a.copy(); a[bati] = a[i[0][bati], i[1][bati]]
    return a
