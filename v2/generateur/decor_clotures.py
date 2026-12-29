"""Les clôtures relevées, une fois coupées par les rues, les maisons, les parkings et les portails : ce qu'il faut encore pour qu'elles tiennent debout toutes seules. Appelé par decor_jardins.jardins.

- degage : rien devant les portes d'un magasin ni sur son parvis, coupé au trait près ; un muret bas que le laser voit au bord de la rue reste.
- prolonge : un mur vu ne s'arrête pas en plein milieu. Son bout libre rejoint la maison, la clôture ou le coin de parcelle qui le suit à moins de six mètres, sauf à travers une rue, une venelle, une entrée ou un portail.
- doubles : deux tracés de la même clôture, côte à côte : le moins sûr s'efface.
- lisse : un bout de moins de quatre mètres prend la nature de la clôture qu'il continue.
- tiens : un tronçon de moins de quatre mètres qui ne ferme rien n'est pas posé, qu'il soit seul ou qu'il sorte d'un mur pour s'arrêter dans le vide.
- marque : de quel côté est le jardin, et la pierre du pays en montagne.

Un morceau est une liste [bout, bout, genre, hauteur, teinte, preuve, côté rue, vu au bord de la rue]."""
import math
import types

import numpy as np
import shapely
from shapely.geometry import LineString, Point, Polygon

import decor_commerces
import decor_parkings
import roulable
from batiments_limites import devant_ouvertures

MUR, GRILLE, GRILLAGE, HAIE, PIERRE, BOIS, MURHAIE, LISSES = range(8)
VOISINES, LASER, TOPO, OSM = range(4)
PORTEE = 6.0                                                    # m : au-delà, on ne sait plus si la clôture continuait
COURT = 4.0                                                     # m : un tronçon plus court ne se pose pas seul
ALTITUDE = 300.0                                                # m : les villages de pierre (même limite que batiments_styles.pays)
HAUTE, RECENT = 450.0, 1960                                     # m : là-haut, tout mur est de pierre ; entre les deux, le mur d'une maison bâtie depuis 1960 est enduit (Prades, Céret, Ille)
VANTAIL = 1.62                                                  # m, du milieu d'un portail au milieu d'un pilier
# quatrième octet d'une clôture : côté du jardin (1 à gauche de a vers b, 2 à droite, 0 inconnu), soubassement de pierre, montagne (pas de tuiles), pierre du pays, octet rempli
SOUS_PIERRE, MONTAGNE, REMPLI = 4, 8, 128
PAYS = ("plaine", "cote", "cerdagne", "conflent", "vallespir", "fenouilledes")


def _lignes(M):
    return shapely.linestrings(np.array([[m[0], m[1]] for m in M], float).reshape(-1, 2, 2))


def _passages(P):
    """Largeur libre de chaque portail (place, cap, sorte, tangente)."""
    out = []
    for c, _, _, t in P:
        v = np.array([t[1], -t[0]]); out.append(Polygon([c + t * a + v * b for a, b in ((-VANTAIL, -1.3), (VANTAIL, -1.3), (VANTAIL, 1.3), (-VANTAIL, 1.3))]))
    return out


def degage(D, M, au_bord):
    """Coupe les morceaux devant les portes d'un magasin, sur son parvis, en plein parking et au travers d'un totem. au_bord(P, u) : ces points longent-ils une rue ?"""
    decor_commerces.devant_entree(D, (0.0, 0.0), (0.0, 0.1)); Z = D.seuils.geometries; out = []
    totems = [Point(t[0], t[1]).buffer(t[5] / 2 + 0.35) for t in D.totems]; T = shapely.STRtree(totems) if totems else None
    for m in M:
        for a, b in decor_parkings._dehors(D.ctx, np.asarray(m[0], float), np.asarray(m[1], float), m[2]):
            ln = LineString([a, b]); k = D.seuils.query(ln, predicate="intersects"); vu = False
            if len(k) and k.max() >= D.nb_portes and m[5] != VOISINES and (m[3] <= 1.65 if m[2] in (GRILLE, GRILLAGE) else m[3] <= 1.3) and ln.length >= 2:
                s = np.array([a + (b - a) * f for f in (0.2, 0.5, 0.8)])
                if au_bord(D.ctx, s, (b - a) / ln.length).all():
                    vu = True; k = k[k < D.nb_portes]            # le muret du trottoir, devant le parking du magasin
            G = [Z[i] for i in k] + ([totems[i] for i in T.query(ln, predicate="intersects")] if T is not None else [])
            q = ln.difference(shapely.union_all(G).buffer(0.05)) if G else ln
            out += [[*(np.array(c) for c in (g.coords[0], g.coords[-1])), *m[2:7], vu] for g in shapely.get_parts(q) if g.geom_type == "LineString" and g.length > 0.3]
    return out


class Libre:
    """Un raccord neuf peut-il se poser ? Ni sur la chaussée, ni en travers d'une venelle, d'une entrée, d'un portail, d'une vitrine, d'un bassin ou d'une maison."""

    def __init__(self, D, P, gene, parcelles):
        self.D, self.ctx, self.gene, self.parcelles = D, D.ctx, gene, parcelles
        self.portes = shapely.STRtree(_passages(P)); self.bassins = shapely.STRtree(list(getattr(D.ctx, "bassins", [])))

    def mineral(self, Q):
        """Points sur une rue dessinée, du goudron ou du béton."""
        import decor_jardins as J
        ctx = self.ctx; i, j = np.clip(((ctx.COTE - Q[:, 1]) / 2).astype(int), 0, ctx.sol.shape[0] - 1), np.clip((Q[:, 0] / 2).astype(int), 0, ctx.sol.shape[1] - 1)
        return np.isin(ctx.sol[i, j], J.GOUDRON) | J._rue(ctx, Q)

    def __call__(self, a, b, genre):
        a, b = np.asarray(a, float), np.asarray(b, float); L = math.dist(a, b)
        if L < 0.5:
            return True
        ctx, u = self.ctx, (b - a) / L; n = max(2, int(L / 0.5)); P = a + (b - a) * ((np.arange(n) + 0.5) / n)[:, None]
        if not ((P > 0) & (P < ctx.COTE)).all() or roulable.dedans(ctx, P, 0.3).any():
            return False
        r = min(0.35, L / 4); q = LineString([a + u * r, b - u * r])
        if len(self.portes.query(q, predicate="intersects")) or len(self.bassins.query(q, predicate="intersects")) or shapely.intersects(self.gene, q):
            return False
        if self.parcelles is not None:                          # le domaine public passe entre les deux bouts : une venelle
            d = lambda X: shapely.distance(shapely.points(X), self.parcelles.geometries[self.parcelles.nearest(shapely.points(X))])
            if d(P).max() > max(d(np.array([a, b]))) + 0.7:
                return False
        if L > 2.4:                                             # du goudron ou la rue des deux côtés : on entre par là
            m = np.array([-u[1], u[0]]) * 2.2
            if (self.mineral(P + m) & self.mineral(P - m)).mean() > 0.6:
                return False
        z = decor_parkings._dehors(ctx, a, b, genre)
        return len(z) == 1 and math.dist(*z[0]) > L - 0.1 and not decor_commerces.devant_entree(self.D, a, b)


def parcelles(ctx):
    """Arbre des parcelles, et leurs coins (là où le contour tourne de plus de 25 degrés)."""
    if not hasattr(ctx, "_coins_parcelles"):
        G = [q for g, _ in ctx.couche("cadastre") for q in shapely.get_parts(shapely.force_2d(g)) if q.geom_type == "Polygon" and q.area > 20]; C = [np.zeros((0, 2))]
        for g in G:
            p = np.asarray(g.exterior.coords)[:-1]; v = np.roll(p, -1, 0) - p; v /= np.maximum(np.hypot(*v.T), 1e-9)[:, None]; C.append(p[(v * np.roll(v, 1, 0)).sum(1) < 0.906])
        C = np.unique(np.concatenate(C).round(1), axis=0); ctx._coins_parcelles = (shapely.STRtree(G) if G else None, C, shapely.STRtree(shapely.points(C)))
    return ctx._coins_parcelles


def _tenus(D, M, enceintes):
    """Bouts (2 par morceau) qui touchent une maison ou le mur du cimetière."""
    E = shapely.points(np.array([[m[0], m[1]] for m in M], float).reshape(-1, 2)); t = np.zeros(len(E), bool)
    for G, d in ((D.B.bati, 0.9), (enceintes, 0.4)):
        if len(G):
            t[shapely.STRtree(G).query(E, predicate="dwithin", distance=d)[0]] = True
    return t


def prolonge(D, M, P, libre, enceintes):
    """Prolonge les bouts libres des clôtures jusqu'à ce qui les suit à moins de PORTEE. Jusqu'à quatre mètres, ou sous un arbre qui a caché le mur au laser, la même clôture ; au-delà, le laser l'aurait vue : un grillage."""
    if not M:
        return M, 0
    ctx = D.ctx; G = _lignes(M); A = shapely.STRtree(G); X = np.array([[m[0], m[1]] for m in M], float); n = len(M); lon = np.maximum(shapely.length(G), 1e-6)
    U = (X[:, 1] - X[:, 0]) / lon[:, None]; E = X.reshape(-1, 2); V = np.stack([-U, U], 1).reshape(-1, 2); pt = shapely.points(E)
    pris = _tenus(D, M, enceintes); i, j = A.query(pt, predicate="dwithin", distance=0.45); pris[i[i // 2 != j]] = True
    if len(P):
        pris[shapely.STRtree([LineString([c - t * 1.7, c + t * 1.7]) for c, _, _, t in P]).query(pt, predicate="dwithin", distance=1.0)[0]] = True
    # tout petit bout qui n'est pas dans le fil d'une autre clôture : sa direction ne veut rien dire
    pris[np.repeat(lon < 1.0, 2)] = True
    B = shapely.STRtree(D.B.bati) if D.B.bati else None; _, C, AC = parcelles(ctx); neufs = []
    for e in np.flatnonzero(~pris):
        if pris[e]:
            continue
        k = e // 2; m = M[k]; vu = m[5] != VOISINES; portee = PORTEE if vu else 2.5; o, u = E[e], V[e]; ray = LineString([o + u * 0.05, o + u * portee]); w = np.array([-u[1], u[0]]); best = (portee + 0.01, None, None)
        for q in B.query(ray, predicate="intersects") if B is not None else ():
            d = shapely.distance(pt[e], shapely.intersection(ray, B.geometries[q]))
            if d < best[0]:
                best = (d, o + u * d, None)
        for q in A.query(ray, predicate="dwithin", distance=0.6):
            if q == k:
                continue
            c = X[q] - o; s, l = c @ u, np.abs(c @ w); f = [(s[z], X[q][z], 2 * q + z) for z in (0, 1) if 0.05 < s[z] and l[z] <= 0.6]
            z = shapely.intersection(ray, G[q])
            if not z.is_empty:
                d = shapely.distance(pt[e], z); f.append((d, o + u * d, None))
            for d, c, z in f:
                if d < best[0]:
                    best = (d, c, z)
        if best[1] is None and vu and len(C):                   # rien à toucher : au moins jusqu'au coin de la parcelle
            q = C[AC.query(ray, predicate="dwithin", distance=0.9)] - o; s = q @ u; s = s[(s > 0.4) & (s <= portee)]
            if len(s):
                best = (float(s.min()), o + u * float(s.min()), None)
        if best[1] is None or math.dist(o, best[1]) < 0.3 or not libre(o, best[1], m[2]):
            continue
        L = math.dist(o, best[1]); g, h = m[2], m[3]
        if L > 4.0 and g not in (GRILLAGE, HAIE, LISSES, BOIS) and not _cache(ctx, o, best[1]):
            g, h = (GRILLE if m[6] else GRILLAGE), min(h, 1.6)
        neufs.append([o, np.asarray(best[1], float), g, h, m[4], VOISINES, m[6], m[7]]); pris[e] = True
        if best[2] is not None:
            pris[best[2]] = True
    bons = {id(q) for q in devant_ouvertures(ctx, neufs, ())[0]}; neufs = [q for q in neufs if id(q) in bons]
    return M + neufs, sum(math.dist(q[0], q[1]) for q in neufs)


def _cache(ctx, a, b):
    """Un arbre ou un avant-toit pend au-dessus de la moitié du trajet : le laser n'a pas pu voir le mur."""
    P = np.asarray(a, float) + (np.asarray(b, float) - a) * (np.arange(5)[:, None] + 0.5) / 5; h = getattr(ctx, "hautes", None)
    if h is None:
        h = getattr(ctx, "mnh", None)
        if h is None:
            return False
        z = 1.0
    else:
        z = 10.0
    l, c = np.clip(((ctx.COTE + ctx.MARGE - P[:, 1]) * 2).astype(int), 0, h.shape[0] - 1), np.clip(((P[:, 0] + ctx.MARGE) * 2).astype(int), 0, h.shape[1] - 1)
    return float((h[l, c] > 2.4 * z).mean()) >= 0.5


def doubles(M, ecart=0.6):
    """Deux morceaux parallèles à moins de `ecart` l'un de l'autre, sur la même longueur : le moins sûr perd ce que l'autre couvre déjà, et son bout rejoint l'autre."""
    if len(M) < 2:
        return M, 0.0
    G = _lignes(M); X = np.array([[m[0], m[1]] for m in M], float); lon = np.maximum(shapely.length(G), 1e-6); U = (X[:, 1] - X[:, 0]) / lon[:, None]
    sur = np.array([{OSM: 3, TOPO: 2, LASER: 2, VOISINES: 0}[m[5]] for m in M]) + np.minimum(lon, 30) / 31; ote = 0.0
    i, j = shapely.STRtree(G).query(G, predicate="dwithin", distance=ecart); ok = (i != j) & (np.abs((U[i] * U[j]).sum(1)) > 0.97) & ((sur[i] < sur[j]) | (sur[i] == sur[j]) & (i > j)); i, j = i[ok], j[ok]
    # longueur commune, le long de j
    a, b = (((X[i, k] - X[j, 0]) * U[j]).sum(1) for k in (0, 1)); com = np.minimum(np.maximum(a, b), lon[j]) - np.maximum(np.minimum(a, b), 0); ok = com > 0.4; i, j = i[ok], j[ok]; par = {}
    for x, y in zip(i, j):
        par.setdefault(int(x), []).append(int(y))
    out, mort = [None if k in par else [m] for k, m in enumerate(M)], set()
    for k in sorted(par, key=lambda k: -sur[k]):
        v = [y for y in par[k] if y not in mort]
        if not v:
            out[k] = [M[k]]; continue
        q = G[k].difference(shapely.union_all([G[y].buffer(ecart + 0.02, cap_style="flat") for y in v])); R = []
        for g in shapely.get_parts(q):
            if g.geom_type == "LineString" and g.length > 0.5:
                c = [np.array(g.coords[0]), np.array(g.coords[-1])]
                for z in (0, 1):                                # le bout coupé rejoint celui du morceau gardé
                    if min(math.dist(c[z], X[k][0]), math.dist(c[z], X[k][1])) > 0.05:
                        p = min((X[y][e] for y in v for e in (0, 1)), key=lambda p: math.dist(p, c[z]))
                        if math.dist(p, c[z]) < 1.0:
                            c[z] = p.copy()
                R.append([*c, *M[k][2:]])
        ote += lon[k] - sum(math.dist(r[0], r[1]) for r in R)
        if not R:
            mort.add(k)
        out[k] = R
    return [m for r in out for m in r], ote


def _groupes(M, portails=(), droit=None, pres=0.45):
    """Numéro de l'ensemble de chaque morceau (et de chaque portail, à la suite) ; droit : ne relie que des morceaux dans le même fil, bout à bout."""
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    G = np.concatenate([_lignes(M), np.array([LineString([c - t * 1.7, c + t * 1.7]) for c, _, _, t in portails], object)]) if len(portails) else _lignes(M); n = len(G)
    i, j = shapely.STRtree(G).query(G, predicate="dwithin", distance=pres)
    if len(portails):
        k, l = shapely.STRtree(G).query(G[len(M):], predicate="dwithin", distance=1.0); i, j = np.r_[i, k + len(M)], np.r_[j, l]
    if droit is not None:
        ok = droit(i, j); i, j = i[ok], j[ok]
    return connected_components(coo_matrix((np.ones(len(i)), (i, j)), (n, n)))[1]


def lisse(M):
    """Un bout de moins de COURT mètres, pris dans une clôture d'une autre nature, est la même clôture : il en prend le genre, la hauteur et la teinte. Les murs des bases de données gardent les leurs."""
    if len(M) < 2:
        return M, 0
    X = np.array([[m[0], m[1]] for m in M], float); L = np.hypot(*(X[:, 1] - X[:, 0]).T); U = (X[:, 1] - X[:, 0]) / np.maximum(L, 1e-6)[:, None]; g = np.array([m[2] for m in M]); change = 0
    fil = lambda i, j: np.abs((U[i] * U[j]).sum(1)) > 0.9
    lab = _groupes(M, droit=lambda i, j: (g[i] == g[j]) & fil(i, j)); lon = np.bincount(lab, L); G = _lignes(M)
    i, j = shapely.STRtree(G).query(G, predicate="dwithin", distance=0.45); ok = (lab[i] != lab[j]) & fil(i, j) & (lon[lab[i]] < COURT) & (lon[lab[j]] >= COURT); vois = {}
    for a, b in zip(i[ok], j[ok]):
        if lon[lab[b]] > vois.get(lab[a], (0, None))[0]:
            vois[lab[a]] = (lon[lab[b]], b)
    M = [list(m) for m in M]
    for k in range(len(M)):
        if lab[k] in vois and M[k][5] in (VOISINES, LASER):
            M[k][2:5] = M[vois[lab[k]][1]][2:5]; change += 1
    return M, change


def tiens(D, M, P, enceintes):
    """Retire les tronçons qui ne ferment rien. D'abord les moignons : moins de COURT mètres tout droit, et un bout dans le vide. Puis les ensembles : un ensemble (clôtures et portails qui se touchent) de moins de COURT mètres reste s'il va d'une maison à une autre ; de moins de huit, s'il touche au moins une maison ou un portail.
    Ce qui vient d'une carte reste dès trois mètres. Un portail resté seul s'en va avec ses murs."""
    if not M:
        return M, [], 0
    moignons = 0
    for _ in range(2):                                          # un moignon parti peut en découvrir un autre
        X = np.array([[m[0], m[1]] for m in M], float); L = np.hypot(*(X[:, 1] - X[:, 0]).T); U = (X[:, 1] - X[:, 0]) / np.maximum(L, 1e-6)[:, None]; E = shapely.points(X.reshape(-1, 2)); G = _lignes(M)
        fil = _groupes(M, droit=lambda i, j: np.abs((U[i] * U[j]).sum(1)) > 0.94); tenu = _tenus(D, M, enceintes); i, j = shapely.STRtree(G).query(E, predicate="dwithin", distance=0.45); tenu[i[i // 2 != j]] = True
        if len(P):
            tenu[shapely.STRtree([LineString([c - t * 1.7, c + t * 1.7]) for c, _, _, t in P]).query(E, predicate="dwithin", distance=1.0)[0]] = True
        vide = np.bincount(np.repeat(fil, 2), ~tenu) > 0; base = np.bincount(fil, np.array([m[5] in (TOPO, OSM) for m in M])) > 0; k = vide & (np.bincount(fil, L) < COURT) & ~base
        if not k.any():
            break
        moignons += int(k.sum()); M = [m for m, q in zip(M, fil) if not k[q]]
        if not M:
            return M, [], moignons
    lab = _groupes(M, P); n = len(M); N = lab.max() + 1; L = np.array([math.dist(m[0], m[1]) for m in M]); lon = np.bincount(lab[:n], L, N); t = _tenus(D, M, enceintes)
    # bouts tenus par une maison : deux bouts au même endroit ne comptent qu'une fois
    E = np.array([[m[0], m[1]] for m in M], float).reshape(-1, 2); q = np.unique(np.column_stack([np.repeat(lab[:n], 2)[t], np.rint(E[t]).astype(int)]), axis=0); bouts = np.bincount(q[:, 0], minlength=N) if len(q) else np.zeros(N, int)
    if len(P) and D.B.bati:                                     # un portail posé entre deux murs de maison
        A = shapely.STRtree(D.B.bati); K = shapely.points(np.array([[c - t_ * 1.7, c + t_ * 1.7] for c, _, _, t_ in P]).reshape(-1, 2)); z = np.unique(A.query(K, predicate="dwithin", distance=1.0)[0]); np.add.at(bouts, lab[n:][z // 2], 1)
    portes = np.bincount(lab[n:], minlength=N) if len(P) else np.zeros(N, int); sur = np.bincount(lab[:n], np.array([m[5] in (TOPO, OSM) for m in M]), N) > 0
    garde = np.where(lon < COURT, bouts >= 2, np.where(lon < 8.0, bouts + portes >= 1, True)) | sur & (lon >= 3.0)
    return [m for m, k in zip(M, lab[:n]) if garde[k]], [p for p, k in zip(P, lab[n:]) if garde[k]], moignons + int((~garde & (lon > 0)).sum())


def marque(D, M):
    """Quatrième octet de chaque morceau : côté du jardin, et pierre du pays. En montagne, un mur est de pierre : l'enduit de la maison ne dit rien de celui du jardin, et aucun relevé ne lit la matière d'un mur de clôture.
    Entre ALTITUDE et HAUTE, la date de la maison la plus proche tranche : jugé sur 24 murs photographiés de la rue, 14 justes au lieu de 9."""
    if not M:
        return M
    import batiments_styles
    import decor_jardins as J
    ctx = D.ctx; X = np.array([[m[0], m[1]] for m in M], float); mid = X.mean(1); L = np.maximum(np.hypot(*(X[:, 1] - X[:, 0]).T), 1e-6); U = (X[:, 1] - X[:, 0]) / L[:, None]; W = np.column_stack([-U[:, 1], U[:, 0]])
    A, _, _ = parcelles(ctx); note = np.zeros((len(M), 2)); place = np.ones((len(M), 2), bool); bati = shapely.STRtree(D.B.bati) if D.B.bati else None
    for c, s in ((0, 1.0), (1, -1.0)):
        Q = mid + W * s * 1.2; p = shapely.points(Q); r = J._rue(ctx, Q); note[:, c] -= r; place[:, c] &= ~r & ~roulable.dedans(ctx, mid + W * s * 0.8, 0.0)
        if A is not None:
            note[np.unique(A.query(p, predicate="within")[0]), c] += 1.0
        if bati is not None:
            d = np.full(len(M), 40.0); i, k = bati.query(p, predicate="dwithin", distance=40.0); np.minimum.at(d, i, shapely.distance(p[i], bati.geometries[k])); note[:, c] -= d / 100.0; place[:, c] &= d > 0.6
    cote = np.where(np.abs(note[:, 0] - note[:, 1]) < 0.02, 0, np.where(note[:, 0] > note[:, 1], 1, 2)); cote[(cote > 0) & ~place[np.arange(len(M)), np.maximum(cote, 1) - 1]] = 0
    H = [b for b in getattr(ctx, "_bati", [])]; T = shapely.STRtree([b.g for b in H]) if H else None; pres = np.full(len(M), -1); pm = shapely.points(mid)
    if T is not None:
        q, d = T.query_nearest(pm, max_distance=40.0, return_distance=True, all_matches=False); pres[q[0]] = q[1]
    alt = np.asarray(ctx.z(mid), float); out = []
    for k, m in enumerate(M):
        b = H[pres[k]] if pres[k] >= 0 else types.SimpleNamespace(x=mid[k, 0], y=mid[k, 1], insee=""); neuf = (getattr(b, "annee", None) or 0) >= RECENT
        if not hasattr(b, "alt"):
            b = types.SimpleNamespace(x=b.x, y=b.y, insee=getattr(b, "insee", ""), alt=alt[k])
        g = m[2]; q = REMPLI + int(cote[k]) + 16 * PAYS.index(batiments_styles.pays(ctx, b))
        haut = alt[k] >= HAUTE or alt[k] >= ALTITUDE and not neuf or 230 <= alt[k] < ALTITUDE and m[4] % 3 > 0
        if alt[k] >= 230:
            q |= MONTAGNE
        if haut:
            q |= SOUS_PIERRE; g = PIERRE if g == MUR else g
        out.append([m[0], m[1], g, *m[3:8], q])
    return out
