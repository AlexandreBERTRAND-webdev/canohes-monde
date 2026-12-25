"""Formes des bâtiments : pour chaque emprise, on cherche dans le laser (0,5 m) le toit qui colle le mieux.

Principe
- un toit est une liste de pans : (polygone au sol, plan z = a x + b y + c) ;
- une emprise simple reçoit un seul modèle (plat, un pan, deux pans, croupes, squelette) ;
- si l'erreur reste forte, l'emprise est coupée en deux par la meilleure droite (angle rentrant ou saut de hauteur du laser)
  et on recommence dans chaque morceau : on retrouve ainsi les ailes en L ou en T, les décrochements, les nefs, les tours.
Tout se calcule dans un repère tourné (u, v) aligné sur les murs du bâtiment."""
import math
import numpy as np
import shapely
from shapely.geometry import Polygon, box
from shapely.geometry.polygon import orient

SEUIL = 0.16                 # erreur (m) sous laquelle on ne cherche pas plus loin
ECRETE = 0.70                # un écart plus grand (cheminée, arbre, antenne) ne compte pas davantage
PENTE_MIN, PENTE_MAX = 0.07, 1.9
RAIDE = FLANCS = 1.0         # pente permise à un pan seul, et aux toits à plusieurs pans : au-delà de 45 degrés, le laser voit presque toujours un mur entre deux toits (voir regle)
GRAND = 1e4


# ---------- petites fonctions géométriques ----------
def polygones(g, aire=1.0):
    """Les polygones d'une géométrie quelconque, sans les miettes."""
    return [q for q in getattr(g, "geoms", [g]) if q.geom_type == "Polygon" and q.area > aire] if not g.is_empty else []


def valides(g, aire=0.02):
    """Les morceaux valides d'un polygone : un angle très aigu arrondi au micron peut se croiser, et toute union qui le touche échoue ensuite (bâtiment absent du bloc)."""
    return [g] if g.is_valid else polygones(shapely.make_valid(g), aire)


def direction(poly):
    """Direction dominante des murs (radians, modulo 90 degrés), pondérée par leur longueur."""
    c = np.asarray(poly.exterior.coords)[:, :2]
    d = np.diff(c, axis=0)
    l = np.hypot(d[:, 0], d[:, 1])
    a = np.arctan2(d[:, 1], d[:, 0]) * 4
    return math.atan2(float((l ** 2 * np.sin(a)).sum()), float((l ** 2 * np.cos(a)).sum())) / 4


def tourne(P, ang):
    """Points (n, 2) dans le repère tourné de `ang`."""
    ca, sa = math.cos(ang), math.sin(ang)
    return np.column_stack([P[:, 0] * ca + P[:, 1] * sa, -P[:, 0] * sa + P[:, 1] * ca])


def tourne_poly(poly, ang):
    """Polygone dans le repère tourné. L'arrondi au micron garde les anneaux exactement fermés."""
    return shapely.transform(poly, lambda c: np.round(tourne(c, ang), 6))


def aretes(poly):
    """Arêtes de l'anneau extérieur, sens trigonométrique : origine, vecteur unitaire, normale intérieure, longueur."""
    c = np.asarray(orient(poly, 1.0).exterior.coords)[:, :2]
    d = np.diff(c, axis=0)
    l = np.hypot(d[:, 0], d[:, 1])
    ok = l > 1e-6
    c, d, l = c[:-1][ok], d[ok], l[ok]
    t = d / l[:, None]
    return c, t, np.column_stack([-t[:, 1], t[:, 0]]), l


def rentrants(poly):
    """Sommets rentrants de l'anneau extérieur."""
    c, t, n, l = aretes(poly)
    croix = np.roll(t, 1, 0)[:, 0] * t[:, 1] - np.roll(t, 1, 0)[:, 1] * t[:, 0]
    return c[croix < -0.17]


def convexe(poly):
    return not poly.interiors and poly.area / max(poly.convex_hull.area, 1e-6) > 0.985


def coupe(poly, conditions):
    """Partie de `poly` où toutes les fonctions affines (a, b, c) : a x + b y + c <= 0."""
    if poly.is_empty:                                            # sans bornes : tout le calcul qui suit donnerait des coordonnées nulles (NaN)
        return poly
    for a, b, c in conditions:
        n = math.hypot(a, b)
        if n < 1e-5:                                             # plans parallèles : tout ou rien
            if c > 1e-6:
                return Polygon()
            continue
        a, b, c = a / n, b / n, c / n
        x0, y0, x1, y1 = poly.bounds
        v = [a * x + b * y + c for x in (x0, x1) for y in (y0, y1)]
        if max(v) <= 1e-7:
            continue
        if min(v) >= -1e-7:
            return Polygon()
        o = np.array([-a * c, -b * c]) + np.array([-b, a]) * ((x0 + x1) / 2 * -b + (y0 + y1) / 2 * a)
        t, m = np.array([-b, a]) * GRAND, np.array([-a, -b]) * GRAND
        poly = poly.intersection(Polygon([o - t, o + t, o + t + m, o - t + m]))
        if poly.is_empty:
            return poly
    return poly


# ---------- ajustements robustes ----------
def erreur(r):
    return float(np.minimum(r * r, ECRETE * ECRETE).mean())


def moindres(A, z, tours=3):
    """Moindres carrés robustes (poids de Cauchy)."""
    w = np.ones(len(z))
    x = None
    for _ in range(tours):
        Aw = A * w[:, None]
        M = Aw.T @ A + 1e-6 * np.eye(A.shape[1])
        x = np.linalg.solve(M, Aw.T @ z)
        r = z - A @ x
        w = 1.0 / (1.0 + (r / 0.18) ** 2)
    return x, erreur(z - A @ x)


def regle(monument, montagne):
    """Pentes permises : libres pour les flèches et les tours des monuments ; en montagne, seuls les toits à plusieurs pans peuvent dépasser 45 degrés."""
    global RAIDE, FLANCS
    RAIDE = PENTE_MAX if monument else 1.0
    FLANCS = PENTE_MAX if monument or montagne else 1.0


class Modele:
    """Toit d'un morceau. genre : plat, pan, deux, croupe, squelette. plans : fonctions affines (a, b, c) en repère tourné ;
    la surface est le minimum des plans (sauf squelette : un plan par face). n : points du laser qui l'ont décidé (0 : aucun).
    Posés par batiments_preuves : sur (« laser » ou « photo » quand un toit plat est prouvé, sinon None), coul (dominante Lab), npx ; par batiments_couverture : mat, col."""
    __slots__ = ("genre", "plans", "err", "Q", "aretes", "cout", "ang", "n", "sur", "coul", "npx", "lu", "mat", "col")

    def __init__(self, genre, plans, err, penalite, aretes=None):
        self.genre, self.plans, self.err, self.aretes = genre, np.atleast_2d(np.asarray(plans, float)), err, aretes
        self.cout = err * penalite + 0.0002 * len(self.plans)
        self.Q, self.ang, self.n = None, 0.0, 0
        self.sur, self.coul, self.npx, self.lu, self.mat, self.col = None, None, 0, None, None, None

    def dans(self, ang):
        """Plans et emprise de ce modèle vus dans le repère tourné de `ang`."""
        d = self.ang - ang
        if abs(d) < 1e-9:
            return self.plans, self.Q
        return np.array([vers_local(p, d) for p in self.plans]), tourne_poly(self.Q, -d)

    def z(self, U):
        """Hauteur du modèle aux points (n, 2) du repère tourné."""
        H = U @ self.plans[:, :2].T + self.plans[:, 2]
        return H.min(axis=1)


def essaie_plat(U, z):
    m = float(np.median(z))
    m = float(np.average(z, weights=1 / (1 + ((z - m) / 0.18) ** 2)))
    return Modele("plat", [[0, 0, m]], erreur(z - m), 1.0)


def essaie_pan(U, z, axe):
    u = U[:, axe]
    u0 = u.mean()
    x, e = moindres(np.column_stack([u - u0, np.ones(len(u))]), z)
    if abs(x[0]) < PENTE_MIN or abs(x[0]) > RAIDE:
        return None
    pl = [0.0, 0.0, x[1] - x[0] * u0]
    pl[axe] = x[0]
    return Modele("pan", [pl], e, 1.03)


def essaie_deux(U, z, axe):
    """Deux pans, faîtage perpendiculaire à l'axe donné. Position du faîtage cherchée tous les 0,5 m, pentes libres de chaque côté."""
    u = U[:, axe]
    a, b = float(u.min()), float(u.max())
    if b - a < 2.5:
        return None
    zc = z - z.mean()
    cs = np.arange(a + (b - a) * 0.14, b - (b - a) * 0.14 + 0.01, 0.5 if b - a < 25 else (b - a) / 50)
    d = u[None, :] - cs[:, None]
    # pente commune d'abord : z = h - s |u - c|
    t = np.abs(d)
    tm = t.mean(1, keepdims=True)
    s = -((t - tm) * zc).mean(1) / np.maximum(((t - tm) ** 2).mean(1), 1e-9)
    e = (np.minimum((zc[None] + s[:, None] * (t - tm)) ** 2, ECRETE ** 2)).mean(1)
    e[(s < PENTE_MIN * 0.7)] = 9
    k = int(np.argmin(e))
    if e[k] >= 9:
        return None
    c = cs[k]
    g, dr = np.minimum(u - c, 0), np.maximum(u - c, 0)
    x, _ = moindres(np.column_stack([np.ones(len(u)), g, dr]), z)
    h, sg, sd = x[0], x[1], -x[2]
    if min(sg, sd) < PENTE_MIN or max(sg, sd) > FLANCS or (max(sg, sd) > RAIDE and min(sg, sd) < 0.7 * max(sg, sd)):  # un seul côté très raide : encore un mur
        return None
    if abs(sg - sd) < 0.12 * max(sg, sd):                        # pentes égales à la mesure près : on les rend égales
        x, _ = moindres(np.column_stack([np.ones(len(u)), -np.abs(u - c)]), z)
        h, sg = x[0], x[1]
        sd = sg
    p = np.zeros((2, 3))
    p[0, axe], p[0, 2] = sg, h - sg * c
    p[1, axe], p[1, 2] = -sd, h + sd * c
    m = Modele("deux", p, 0, 1.06)
    m.err = erreur(z - m.z(U))
    m.cout = m.err * 1.06 + 0.0004
    return m


def presque_rectangle(Q):
    """Emprise à petits décrochements : elle remplit presque son cadre (repère tourné), ses croupes sont celles du cadre."""
    x0, y0, x1, y1 = Q.bounds
    return Q.area > 0.82 * (x1 - x0) * (y1 - y0)


def ailes(Q, reste=8):
    """Emprise (repère tourné) coupée en ailes à peu près rectangulaires par des droites passant aux angles rentrants : pour un grand bâtiment que le laser n'a pas vu."""
    vide = lambda q: (q.bounds[2] - q.bounds[0]) * (q.bounds[3] - q.bounds[1]) - q.area
    if reste < 2 or Q.area < 120 or presque_rectangle(Q):
        return [Q]
    x0, y0, x1, y1 = Q.bounds
    mieux = None
    for p in rentrants(Q):
        for axe, c in enumerate(p):
            D = (box(x0 - 1, y0 - 1, c, y1 + 1), box(c, y0 - 1, x1 + 1, y1 + 1)) if axe == 0 else (box(x0 - 1, y0 - 1, x1 + 1, c), box(x0 - 1, c, x1 + 1, y1 + 1))
            P = [q for d in D for q in polygones(Q.intersection(d), 0.5)]
            if len(P) < 2 or min(min(q.bounds[2] - q.bounds[0], q.bounds[3] - q.bounds[1]) for q in P) < 4.5:
                continue
            v = sum(vide(q) for q in P) + 1.5 * len(P)
            if mieux is None or v < mieux[0]:
                mieux = (v, P)
    if mieux is None or mieux[0] > 0.85 * vide(Q):
        return [Q]
    return [r for q in mieux[1] for r in ailes(q, reste - len(mieux[1]) + 1)]


def essaie_croupes(U, z, Q):
    """Pans partant de toutes les arêtes (croupes), ou de toutes sauf une, pour une emprise convexe ou presque rectangulaire."""
    c, t, n, l = aretes(Q if convexe(Q) else box(*Q.bounds))
    if len(c) > 8:
        return None
    D = np.stack([(U - c[k]) @ n[k] for k in range(len(c))])     # distance à chaque arête
    choix = [list(range(len(c)))]
    if len(c) == 4:
        choix += [[k for k in range(4) if k != j] for j in range(4)]
    mieux = None
    for S in choix:
        q = D[S].min(0)
        x, e = moindres(np.column_stack([np.ones(len(z)), q]), z)
        if not PENTE_MIN < x[1] < FLANCS:
            continue
        pl = [[x[1] * n[k][0], x[1] * n[k][1], x[0] - x[1] * float(c[k] @ n[k])] for k in S]
        m = Modele("croupe", pl, e, 1.2, S)
        if mieux is None or m.cout < mieux.cout:
            mieux = m
    return mieux


def essaie_squelette(U, z, Q):
    """Emprise non convexe à croupes : la hauteur suit la distance au bord."""
    if len(Q.exterior.coords) > 16 or Q.interiors:
        return None
    d = shapely.distance(Q.exterior, shapely.points(U))
    x, e = moindres(np.column_stack([np.ones(len(z)), d]), z)
    if not PENTE_MIN * 1.5 < x[1] < FLANCS:
        return None
    m = Modele("squelette", [[0, 0, x[0]]], e, 1.2)
    m.aretes = (float(x[0]), float(x[1]))
    return m


def tranche(c, d, U, z, zc):
    """Croupe c contre deux pans d : là où les deux toits s'écartent, le laser dit lequel est vrai. S'il voit la croupe, elle ne paie plus sa complication."""
    zd = d.z(U)
    k = np.abs(zc - zd) > 0.25
    if k.sum() >= max(8, 0.05 * len(z)) and erreur(z[k] - zc[k]) < 0.6 * erreur(z[k] - zd[k]):
        c.cout = c.err * 1.05 + 0.0004


def meilleur(U, z, Q, vite=False):
    """Le modèle simple qui colle le mieux au laser sur le morceau Q."""
    res = [essaie_plat(U, z)]
    if len(z) >= 12:
        res += [essaie_pan(U, z, 0), essaie_pan(U, z, 1), essaie_deux(U, z, 0), essaie_deux(U, z, 1)]
        if not vite and len(z) >= 40:
            c = essaie_croupes(U, z, Q) if convexe(Q) or presque_rectangle(Q) else essaie_squelette(U, z, Q)
            d = min((q for q in res if q is not None), key=lambda q: q.cout)
            if c is not None and d.genre == "deux":
                tranche(c, d, U, z, c.aretes[0] + c.aretes[1] * shapely.distance(Q.exterior, shapely.points(U)) if c.genre == "squelette" else c.z(U))
            res.append(c)
    m = min((q for q in res if q is not None), key=lambda q: q.cout)
    m.Q = Q
    return m


# ---------- découpe en volumes ----------
def _sse_plans(u, v, z, pos):
    """Erreur totale de deux plans séparés par u = pos[k], par sommes cumulées."""
    o = np.argsort(u)
    u, v, z = u[o] - u.mean(), v[o] - v.mean(), z[o] - z.mean()
    k = np.searchsorted(u, pos)
    cols = [np.ones_like(u), u, v]
    M = np.stack([cols[i] * cols[j] for i in range(3) for j in range(3)], 1).cumsum(0)
    R = np.stack([c * z for c in cols], 1).cumsum(0)
    S = (z * z).cumsum()
    zero = lambda a: np.concatenate([np.zeros((1,) + a.shape[1:]), a])
    M, R, S = zero(M), zero(R), zero(S)

    def sse(m, r, s):
        m = m.reshape(-1, 3, 3) + 1e-4 * np.eye(3)
        x = np.linalg.solve(m, r[..., None])[..., 0]
        return np.maximum(s - (x * r).sum(1), 0)
    return sse(M[k], R[k], S[k]) + sse(M[-1] - M[k], R[-1] - R[k], S[-1] - S[k])


def candidats(U, z, Q, larg_min):
    """Droites de coupe à essayer : (axe, position), les plus prometteuses d'abord."""
    res = []
    R = rentrants(Q)
    for axe in (0, 1):
        u = U[:, axe]
        a, b = u.min(), u.max()
        if b - a < 2 * larg_min:
            continue
        pos = np.arange(a + larg_min, b - larg_min + 0.01, max(0.5, (b - a) / 60))
        bonus = np.ones(len(pos))
        if len(R):                                               # une coupe à un angle rentrant est plus vraisemblable
            angles = np.unique(np.round(R[:, axe], 2))
            angles = angles[(angles > a + larg_min * 0.8) & (angles < b - larg_min * 0.8)]
            pos, bonus = np.concatenate([pos, angles]), np.concatenate([bonus, np.full(len(angles), 0.8)])
        if not len(pos):
            continue
        zc = np.clip(z, *np.percentile(z, [1, 99]))
        s = _sse_plans(u, U[:, 1 - axe], zc, pos - u.mean()) * bonus
        pris = []
        for k in np.argsort(s):
            if all(abs(pos[k] - p) > 1.2 for p in pris):
                pris.append(pos[k])
                res.append((s[k], axe, float(pos[k])))
            if len(pris) >= 3:
                break
    return [r[1:] for r in sorted(res)[:5]]


def coin(m, U, z, Q, aire_min):
    """Morceau rectangulaire où le modèle se trompe franchement (appentis dans un coin, tour, terrasse creusée) : boîte (u0, v0, u1, v1) ou None."""
    from scipy import ndimage as ndi
    r = z - (m.z(U) if m.genre != "squelette" else m.aretes[0] + m.aretes[1] * shapely.distance(Q.exterior, shapely.points(U)))
    o = U.min(0)
    k = np.floor((U - o) / 0.7).astype(int)
    G = np.zeros(k.max(0) + 3)
    G[k[:, 0] + 1, k[:, 1] + 1] = np.where(np.abs(r) > 0.45, np.sign(r), 0)
    mieux = None
    for s in (1, -1):
        l, n = ndi.label(ndi.binary_opening(G == s, np.ones((3, 3))))
        if not n:
            continue
        t = ndi.sum(l > 0, l, range(1, n + 1))
        j = int(np.argmax(t))
        if t[j] * 0.49 > aire_min and (mieux is None or t[j] > mieux[0]):
            mieux = (t[j], ndi.find_objects(l)[j])
    if mieux is None:
        return None
    a, b = mieux[1]
    R = [o[0] + (a.start - 1) * 0.7, o[1] + (b.start - 1) * 0.7, o[0] + (a.stop - 1) * 0.7, o[1] + (b.stop - 1) * 0.7]
    if mieux[0] * 0.49 < 0.55 * (R[2] - R[0]) * (R[3] - R[1]):   # tache qui n'a rien d'un rectangle
        return None
    B = Q.bounds                                                 # bord du morceau tout proche : on colle dessus
    return [B[i] - (0.01 if i < 2 else -0.01) if abs(R[i] - B[i]) < 1.3 else R[i] for i in range(4)]


def essaie_coupe(U, z, Q, forme, aire_min):
    """Coupe Q par `forme` (polygone) : morceaux de part et d'autre, et erreur obtenue."""
    A, B = polygones(Q.intersection(forme), 0.5), polygones(Q.difference(forme), 0.5)
    if not A or not B or min(sum(q.area for q in A), sum(q.area for q in B)) < aire_min:
        return None
    g = shapely.contains_xy(forme, U[:, 0], U[:, 1])
    n = int(g.sum())
    if min(n, len(z) - n) < 14:
        return None
    ma = meilleur(U[g], z[g], max(A, key=lambda q: q.area), True)
    mb = meilleur(U[~g], z[~g], max(B, key=lambda q: q.area), True)
    return (ma.err * n + mb.err * (len(z) - n)) / len(z), A, B


def naves(U, z, Q):
    """Grand toit à plusieurs faîtages parallèles (halle, cave, usine) : bandes coupées aux noues, lues sur le profil moyen. Une seule coupe n'y gagne presque rien, il les faut toutes. [] si ce n'en est pas un."""
    from scipy import ndimage as ndi, signal
    x0, y0, x1, y1 = Q.bounds
    mieux = (0.0, [])
    for axe, a, b in ((0, x0, x1), (1, y0, y1)):
        n = int((b - a) / 0.5)
        if n < 24:
            continue
        k = np.clip(((U[:, axe] - a) * 2).astype(int), 0, n - 1)
        p = np.asarray(ndi.median(z, k, np.arange(n)), float)
        p = ndi.gaussian_filter1d(np.interp(np.arange(n), np.flatnonzero(np.isfinite(p)), p[np.isfinite(p)]), 1.2)
        c, d = signal.find_peaks(-p, prominence=0.45, distance=8)
        if len(c) and d["prominences"].sum() > mieux[0]:
            t = [a - 1, *(a + (c + 0.5) * 0.5), b + 1]
            mieux = (d["prominences"].sum(), [box(u, y0 - 1, v, y1 + 1) if axe == 0 else box(x0 - 1, u, x1 + 1, v) for u, v in zip(t[:-1], t[1:])])
    return [q for f in mieux[1] for q in polygones(Q.intersection(f), 0.5)]


def decoupe(P, z, poly, reste, larg_min=1.8, aire_min=9.0, seuil=SEUIL, ang=None):
    """Liste de modèles simples couvrant l'emprise `poly` (repère du bloc). `reste` : nombre de volumes encore permis.
    On coupe tant que l'erreur est forte, puis on élague : une coupe qui n'a pas assez servi est annulée."""
    if ang is None or poly.area > 120:                           # chaque morceau prend sa propre orientation, sauf écart insignifiant
        a2 = direction(poly)
        if ang is None or abs((a2 - ang + math.pi / 4) % (math.pi / 2) - math.pi / 4) > 0.035:
            ang = a2
    Q, U = tourne_poly(poly, ang), tourne(P, ang)
    m = meilleur(U, z, Q)
    m.ang, m.n = ang, len(z)
    if reste <= 1 or m.err < seuil ** 2 or Q.area < 2 * aire_min or len(z) < 40:
        return [m]
    pas = max(1, len(z) // 1500)
    Us, zs = U[::pas], z[::pas]
    x0, y0, x1, y1 = Q.bounds
    formes = [box(x0 - 1, y0 - 1, p, y1 + 1) if axe == 0 else box(x0 - 1, y0 - 1, x1 + 1, p) for axe, p in candidats(Us, zs, Q, larg_min)]
    c = coin(m, U, z, Q, aire_min)
    grand = Q.area > 500 and m.err > 0.09
    if c:
        formes.append(box(*c))
    essais = [e for e in (essaie_coupe(Us, zs, Q, f, aire_min) for f in formes) if e]
    mieux = min(essais, key=lambda e: e[0]) if essais else None
    if mieux is None or mieux[0] > (0.97 if m.err > 0.05 else 0.8) * m.err:
        parts = naves(U, z, Q) if Q.area > 250 else []
        if not parts and mieux is not None and grand and reste > 3:          # usine, résidence courbe : aucune coupe seule n'y gagne, mais les morceaux se laissent lire
            parts = mieux[1] + mieux[2]
        if not parts:
            return [m]
    else:
        parts = mieux[1] + mieux[2]
    res = []
    for q in parts:
        d = shapely.contains_xy(q, U[:, 0], U[:, 1])
        n, qp = int(d.sum()), tourne_poly(q, -ang)
        if n < 6:
            r = Modele("plat", [[0, 0, float(np.median(z[d])) if n else float(np.median(z))]], 0, 1)
            r.Q, r.ang, r.n = q, ang, n
            res.append(r)
        else:
            part = max(1, int(round((reste + 1) * max(0.2, n / len(z)))))
            res += decoupe(P[d], z[d], qp, min(part, reste - 1), larg_min, aire_min, seuil, ang)
    e = sum(r.err * r.n for r in res) / max(1, sum(r.n for r in res))
    # élagage : chaque volume de plus doit gagner assez
    k = len(res) - 1
    if e > m.err * 0.93 ** min(k, 6) * 0.88 and not grand or math.sqrt(m.err) - math.sqrt(e) < 0.03 + 0.004 * min(k, 20):
        return [m]
    return res


# ---------- des modèles aux pans ----------
def pans(m, Q=None):
    """Pans (polygone, plan) d'un modèle, dans le repère du bloc. Q : emprise élargie du débord (repère tourné), par défaut celle du morceau."""
    return [(v, vers_local(pl, m.ang)) for q, pl in _pans(m, Q) for v in valides(tourne_poly(q, -m.ang))]


def _pans(m, Q):
    Q0 = m.Q
    Q = Q0 if Q is None else Q
    if m.genre == "squelette":
        return pans_squelette(m, Q0, Q)
    res = []
    P = m.plans
    for k in range(len(P)):
        r = Q if len(P) == 1 else coupe(Q, [P[k] - P[j] for j in range(len(P)) if j != k])
        res += [(q, P[k]) for q in polygones(r, 0.02)]
    return res


_SQUELETTES = {}                                                 # le même contour revient plusieurs fois


def squelette(c, delai=3):
    """Squelette droit d'un contour (n, 2) : (sommets, arêtes) en indices. CGAL peut tourner sans fin sur un contour tordu (Céret, bloc 339_3077) et ne rend
    alors jamais la main à Python : le calcul part dans un processus fils, que le système arrête au bout de `delai` secondes."""
    import os
    import pickle
    import signal
    import compas_cgal.straight_skeleton_2 as sk
    cle = np.asarray(c).tobytes()
    if cle not in _SQUELETTES:
        lit, ecrit = os.pipe()
        fils = os.fork()
        if not fils:
            try:
                signal.signal(signal.SIGALRM, signal.SIG_DFL)
                signal.alarm(delai)
                V, ids, E, _ = sk.interior_straight_skeleton([(x, y, 0.0) for x, y in c], as_graph=False)
                idm = {int(i): k for k, i in enumerate(np.asarray(ids).ravel())}
                with os.fdopen(ecrit, "wb") as f:
                    pickle.dump((np.asarray(V, float)[:, :2], [(idm[int(a)], idm[int(b)]) for a, b in np.asarray(E)]), f)
            finally:
                os._exit(0)
        os.close(ecrit)
        with os.fdopen(lit, "rb") as f:
            d = f.read()
        _SQUELETTES[cle] = pickle.loads(d) if os.waitpid(fils, 0)[1] == 0 and d else None
    if _SQUELETTES[cle] is None:
        raise ValueError("squelette introuvable")
    return _SQUELETTES[cle]


def pans_squelette(m, Q0, Q):
    """Faces du squelette droit (CGAL) ; repli : croupes sur le rectangle englobant, puis toit plat."""
    from shapely.ops import polygonize
    ze, s = m.aretes
    try:
        q = orient(Q, 1.0)
        c = np.asarray(q.exterior.coords)[:-1, :2]
        V, E = squelette(c)
        lignes = shapely.linestrings([[V[a], V[b]] for a, b in E])
        faces = [f for f in polygonize(list(lignes)) if q.contains(f.representative_point())]
        c0, t0, n0, _ = aretes(Q0)
        res = []
        for f in faces:
            p = np.asarray(f.exterior.coords)[:, :2]
            mil, d = (p[1:] + p[:-1]) / 2, np.diff(p, axis=0)
            bord = shapely.distance(q.exterior, shapely.points(mil)) < 1e-4
            if not bord.any():
                continue
            k = np.flatnonzero(bord)[np.argmax(np.hypot(*d[bord].T))]
            # l'arête d'origine la plus proche et parallèle donne le plan
            u = d[k] / np.hypot(*d[k])
            ec = np.abs(((mil[k] - c0) * n0).sum(1)) + 50 * (np.abs(t0 @ np.array([-u[1], u[0]])) > 0.05)
            j = int(np.argmin(ec))
            res.append((f, np.array([s * n0[j][0], s * n0[j][1], ze - s * float(c0[j] @ n0[j])])))
        if res and abs(sum(f.area for f, _ in res) - q.area) < 0.02 * q.area + 0.1:
            return res
    except Exception:
        pass
    return [(Q, np.array([0.0, 0.0, ze + s * 0.25 * math.sqrt(Q0.area)]))]


def vers_local(plan, ang):
    """Plan du repère tourné vers le repère du bloc."""
    ca, sa = math.cos(ang), math.sin(ang)
    a, b, c = plan
    return np.array([a * ca - b * sa, a * sa + b * ca, c])


def noues(modeles):
    """Ailes en L ou en T : le toit à deux pans d'une aile est prolongé jusqu'au toit du corps principal (noues).
    Renvoie [(indice de l'aile, indice du corps, polygone ajouté, plan)] dans le repère du bloc."""
    ajouts = []
    for i, A in enumerate(modeles):
        if A.genre != "deux":
            continue
        for j, B in enumerate(modeles):
            if i == j or B.genre not in ("deux", "pan", "croupe") or abs(math.sin(2 * (A.ang - B.ang))) > 0.07:
                continue
            Bp, Bq = B.dans(A.ang)
            commun = A.Q.buffer(0.02).intersection(Bq.buffer(0.02))
            if commun.is_empty or commun.area < 0.04:
                continue
            axe = int(np.argmax(np.abs(A.plans[0][:2])))         # axe de la pente de l'aile ; le faîtage court selon l'autre axe
            x0, y0, x1, y1 = A.Q.bounds
            lim = (x0, x1) if axe == 0 else (y0, y1)
            haut = float(np.linalg.solve(np.array([[A.plans[0][axe], -1], [A.plans[1][axe], -1]]), -A.plans[:, 2])[1])
            zb = max(float((np.asarray(q.exterior.coords)[:, :2] @ Bp[:, :2].T + Bp[:, 2]).min(1).max()) for q in polygones(Bq, 0.0))
            if haut > zb + 0.6:                                  # aile plus haute que le corps : elle le domine, pas de noue
                continue
            bande = box(lim[0], -GRAND, lim[1], GRAND) if axe == 0 else box(-GRAND, lim[0], GRAND, lim[1])
            zone = Bq.intersection(bande)
            for k, P in enumerate(Bp):
                if abs(P[1 - axe]) < PENTE_MIN:                  # pan du corps qui ne regarde pas l'aile
                    continue
                autres = [P - Bp[l] for l in range(len(Bp)) if l != k]
                for q, pa in enumerate(A.plans):
                    r = coupe(zone, autres + [P - pa] + [pa - A.plans[l] for l in range(len(A.plans)) if l != q])
                    for w in polygones(r, 0.15):
                        if w.buffer(0.05).intersects(A.Q):
                            ajouts += [(i, j, v, vers_local(pa, A.ang)) for v in valides(tourne_poly(w, -A.ang))]
    return ajouts
