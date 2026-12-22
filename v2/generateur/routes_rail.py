"""Voies ferrées : ballast, traverses, rails, caténaires, ponts et viaducs en maçonnerie, tunnels.

Deux ouvrages du Train Jaune sont modelés à part, d'après leur silhouette connue : le viaduc Séjourné et le pont Gisclard."""
import math
import numpy as np
import shapely
from shapely.geometry import LineString, Point, Polygon
from contexte import boite, quads
from relief import epaisseur
from routes_maille import delaunay, pose, talus
from routes_ouvrages import BETON, GALVA, GRIS, bouts, lignes, met, pres, profil, stations, suites

BALLAST = 0.17                                                  # le dessus du ballast est 17 cm sous le dessus des rails
SEJOURNE = (634425.0, 6157894.0)                                # viaduc de Fontpédrouse
GISCLARD = (629494.0, 6156389.0)                                # pont suspendu de la Cassagne
ACIER = np.array([0.62, 0.64, 0.64])


def rails(ctx):
    return [v for v in ctx.reseau.voies if v.n == 7 and pres(ctx, v, 30.0)]


def construire(ctx):
    for v in rails(ctx):
        if v.niv >= 0:
            k = stations(v, 16.0)
            _voie(ctx, v, k)
            if v.niv > 0 and v.S[-1] > 3:
                _pont(ctx, v)
            else:
                _talus(ctx, v, k)
            if v.electrifie:
                _alimentation(ctx, v)
        elif v.S[-1] > 12:
            _tetes(ctx, v)


# ---------------------------------------------------------------- voie courante

def _voie(ctx, v, k):
    """Plateforme de ballast avec traverses (dessinées par le jeu) et rails en relief."""
    ec = 0.5 if v.etroite else 0.7175
    demi = 0.95 if v.etroite else 1.28
    bois = 0.0 if v.lgv else 0.35 if not v.etroite and v.electrifie else 0.9
    s0 = np.floor(v.S[k[:-1]] / 60.0) * 60.0
    cs = v.centres(); lim = [-v.l / 2] + [(a + b) / 2 for a, b in zip(cs[:-1], cs[1:])] + [v.l / 2]
    for c, g, d in zip(cs, lim[1:], lim[:-1]):
        G, D = lignes(v, k, g, -BALLAST), lignes(v, k, d, -BALLAST)
        uv = lambda x, i, b: np.column_stack([np.full(len(i), x - c), v.S[k[i]] - b])
        i, j = np.arange(len(k) - 1), np.arange(1, len(k))
        U = np.concatenate([np.stack([uv(d, i, s0), uv(d, j, s0), uv(g, j, s0)], 1), np.stack([uv(d, i, s0), uv(g, j, s0), uv(g, i, s0)], 1)])
        pose(ctx, "rail", quads(D[:-1], D[1:], G[1:], G[:-1]), U, [bois, demi / 20.0, 0], 0)
        for sg in (-1, 1):
            x = c + sg * (ec + 0.035)
            for pts, sty in (([(x - 0.036, 0.0), (x + 0.036, 0.0)], 1), ([(x - 0.036, 0.0), (x - 0.036, -BALLAST)], 2), ([(x + 0.036, 0.0), (x + 0.036, -BALLAST)], 2)):
                t = profil(v, k, [(a, b + 0.015) for a, b in pts])
                pose(ctx, "rail", t, np.zeros((len(t), 3, 2)), [0.5, 0.1, 0], sty)
    if v.etroite and v.electrifie:                              # Train Jaune : troisième rail, sur le côté
        x = v.l / 2 - 0.35
        met(ctx, profil(v, k, [(x - 0.05, -0.1), (x - 0.05, 0.13), (x + 0.05, 0.13), (x + 0.05, -0.1)]), [0.42, 0.33, 0.27], "peinture")


def _talus(ctx, v, k):
    """Flancs du ballast jusqu'au terrain."""
    for sg in (-1, 1):
        h = v.l / 2
        Q = np.clip(v.P[k] + v.N[k] * sg * (h + 1.0), 0, ctx.COTE)
        bas = np.minimum(ctx.z(Q) - v.Z[k] - 0.12, -BALLAST - 0.3)
        met(ctx, profil(v, k, [(sg * h, -BALLAST), (sg * (h + 0.75), np.maximum(bas, -0.75)), (sg * (h + 1.5), np.maximum(bas - 0.35, -1.1))]), GRIS, "ballast")
        bord = v.P[k] + v.N[k] * (sg * (h + 1.2)); L = np.stack([bord[:-1], bord[1:]], 1); z = np.column_stack([v.Z[k[:-1]], v.Z[k[1:]]]) - 0.85
        if sg > 0:
            L, z = L[:, ::-1], z[:, ::-1]
        talus(ctx, L, z)


def _alimentation(ctx, v):
    """Caténaire des lignes à voie normale : poteaux tous les 50 m, consoles, fil de contact et porteur."""
    if v.etroite or v.S[-1] < 5:
        return
    f = lambda s, a: np.interp(s, v.S, a)
    s_abs = np.arange(12.0, v.S[-1], 50.0)
    cote = v.l / 2 + 1.35
    for s in s_abs:
        p = np.array([f(s, v.P[:, 0]), f(s, v.P[:, 1])]); n = np.array([f(s, v.N[:, 0]), f(s, v.N[:, 1])]); n /= np.hypot(*n)
        z = float(f(s, v.Z)); cap = math.atan2(-n[0], n[1])
        if not ctx.dedans(*p):
            continue
        for sg in ((-1, 1) if v.vo > 1 else (-1,)):
            q = p + n * sg * cote
            met(ctx, boite([*q, z + 3.2], [0.22, 0.22, 7.8], cap), GALVA * 0.92, "metal")
            c = [x for x in v.centres() if x * sg >= 0 or v.vo == 1]
            long_ = cote - min(abs(x) for x in c)
            met(ctx, boite([*(q - n * sg * long_ / 2), z + 6.55], [0.07, long_, 0.07], cap), GALVA * 0.9, "metal")
            met(ctx, boite([*(q - n * sg * long_ / 2), z + 5.75], [0.06, long_, 0.06], cap), GALVA * 0.9, "metal")
    k = stations(v, 12.5)
    u = ((v.S[k] - 12.0) % 50.0) / 50.0
    creux = 1.1 * 4 * u * (1 - u)
    for c in v.centres():
        met(ctx, profil(v, k, [(c, 5.25), (c, 5.29)]), [0.35, 0.30, 0.26], "peinture")
        met(ctx, profil(v, k, [(c, 6.55 - creux), (c, 6.59 - creux)]), [0.35, 0.30, 0.26], "peinture")


# ---------------------------------------------------------------- ponts et viaducs

def _hauteur_libre(ctx, v):
    return float((v.Z - ctx.z(np.clip(v.P, 0, ctx.COTE))).max())


def _pont(ctx, v):
    m = v.P[len(v.P) // 2] + [ctx.XO, ctx.YO]
    if v.etroite and np.hypot(*(m - GISCLARD)) < 130 and v.S[-1] > 150:
        return _gisclard(ctx, v)
    if v.etroite and np.hypot(*(m - SEJOURNE)) < 130 and v.S[-1] > 150:
        return _sejourne(ctx, v)
    k = stations(v, 8.0)
    if not v.lgv and v.S[-1] > 24 and _hauteur_libre(ctx, v) > 5.5:
        return _viaduc_pierre(ctx, v, k)
    b = v.l / 2 + 0.75; ep = epaisseur(v) + 0.3
    P = [(-b, -ep), (-b, 0.1), (-(b - 0.3), 0.1), (-(b - 0.3), -BALLAST)]
    for sg in (-1, 1):
        met(ctx, profil(v, k, [(sg * abs(x), z) for x, z in P]), BETON if v.lgv else BETON * 0.92, "beton")
        for z in (0.55, 1.05):
            met(ctx, profil(v, k, [(sg * (b - 0.1), z), (sg * (b - 0.1), z + 0.06)]), GALVA * 0.8, "metal")
    met(ctx, profil(v, k, [(-b, -ep), (b, -ep)]), BETON * 0.85, "beton")
    _appuis(ctx, v, b, ep)


def _appuis(ctx, v, b, ep):
    """Culées et piles pleines d'un pont-rail courant."""
    L = v.S[-1]
    dessous = shapely.union_all([ctx.voirie.E[n] for n in ctx.voirie.E if n <= 0] or [Polygon()]) if hasattr(ctx, "voirie") else Polygon()
    n = int(L // 26)
    for i in range(0, n + 2):
        s = L * i / (n + 1)
        for d in ((0,) if i in (0, n + 1) else (0, 3, -3, 6, -6)):
            q = np.array([np.interp(s + d, v.S, v.P[:, 0]), np.interp(s + d, v.S, v.P[:, 1])])
            if i in (0, n + 1) or dessous.distance(Point(q)) > 1.2:
                break
        else:
            continue
        if not ctx.dedans(*q):
            continue
        j = min(len(v.S) - 1, int(np.searchsorted(v.S, s))); z = float(v.Z[j]) - ep; sol = ctx.z1(*q)
        e = 1.8 if i in (0, n + 1) else 1.2
        met(ctx, boite([*q, (z + sol - 1.5) / 2], [e, 2 * b - 0.3, max(0.3, z - sol + 1.5)], math.atan2(v.T[j, 1], v.T[j, 0])), BETON * 0.95, "beton")


def _tranches(v, s, lat, z):
    """Points 3D à l'abscisse s (tableau), décalage lat, altitude z."""
    f = lambda a: np.interp(s, v.S, a)
    N = np.column_stack([f(v.N[:, 0]), f(v.N[:, 1])]); N /= np.hypot(*N.T)[:, None]
    return np.column_stack([np.column_stack([f(v.P[:, 0]), f(v.P[:, 1])]) + N * np.reshape(lat, (-1, 1)), np.broadcast_to(z, len(s))])


def _arche(ctx, v, s0, s1, b, z_haut, fleche=0.5, naissance=None, n=12, ogive=False, col=GRIS):
    """Une arche entre les abscisses s0 et s1 : tympans des deux côtés et intrados. z_haut(s) = dessus du tympan. Renvoie la naissance."""
    s = np.linspace(s0, s1, n + 1); x = np.linspace(-1, 1, n + 1); w = (s1 - s0) / 2
    h = (1.35 * np.sqrt(np.maximum(0, 1 - ((np.abs(x) + 0.35) / 1.35) ** 2)) / math.sqrt(1 - (0.35 / 1.35) ** 2) if ogive else np.sqrt(np.maximum(0, 1 - x * x))) * w * (2 * fleche)
    zh = z_haut(s)
    zi = (naissance if naissance is not None else float(zh.min()) - 1.0 - h.max()) + h
    zi = np.minimum(zi, zh - 0.5)
    for sg in (-1, 1):
        a, c = _tranches(v, s, np.full(n + 1, sg * b), zi), _tranches(v, s, np.full(n + 1, sg * b), zh)
        met(ctx, quads(a[:-1], a[1:], c[1:], c[:-1]), col, "moellon")
        e = _tranches(v, s, np.full(n + 1, sg * (b + 0.07)), zi); g = _tranches(v, s, np.full(n + 1, sg * (b + 0.07)), np.minimum(zi + 0.75, zh))
        met(ctx, quads(e[:-1], e[1:], g[1:], g[:-1]), np.asarray(col) * 1.14, "moellon")      # bandeau de voussoirs
    a, c = _tranches(v, s, np.full(n + 1, -b - 0.07), zi), _tranches(v, s, np.full(n + 1, b + 0.07), zi)
    met(ctx, quads(a[:-1], a[1:], c[1:], c[:-1]), np.asarray(col) * 0.92, "moellon")
    return float(zi[0])


def _pile(ctx, v, s, e, b, z1, col=GRIS, fruit=0.03, z0=None):
    """Pile en pierre, un peu plus large en bas (fruit), du sol à z1."""
    p = _tranches(v, np.array([s]), [0.0], 0.0)[0, :2]
    if not (-5 < p[0] < ctx.COTE + 5 and -5 < p[1] < ctx.COTE + 5):
        return
    j = min(len(v.S) - 1, int(np.searchsorted(v.S, s))); t, n = v.T[j], v.N[j]
    bas = ctx.z1(*np.clip(p, 0, ctx.COTE)) - 2.0 if z0 is None else z0
    h = max(0.2, z1 - bas); d = fruit * h
    c = lambda a, w, z: np.array([[*(p + t * x + n * y), z] for x, y in ((-a, -w), (a, -w), (a, w), (-a, w))])
    A, B = c(e / 2 + d, b + d, bas), c(e / 2, b, z1)
    met(ctx, quads(A, np.roll(A, -1, 0), np.roll(B, -1, 0), B), col, "moellon")
    met(ctx, np.stack([B[[0, 1, 2]], B[[0, 2, 3]]]), col, "moellon")


def _tablier_pierre(ctx, v, k, b):
    """Couronnement : corniche en saillie et parapets de pierre."""
    for sg in (-1, 1):
        met(ctx, profil(v, k, [(sg * b, -1.0), (sg * (b + 0.25), -0.7), (sg * (b + 0.25), -0.45), (sg * b, -0.45), (sg * b, 0.75), (sg * (b - 0.35), 0.75), (sg * (b - 0.35), -BALLAST)]), GRIS * 1.05, "moellon")


def _viaduc_pierre(ctx, v, k):
    """Viaduc courant à arches plein cintre : travées de 9 à 14 m selon la hauteur."""
    b = v.l / 2 + 0.55; L = v.S[-1]; h = _hauteur_libre(ctx, v)
    portee = float(np.clip(6 + 0.35 * h, 8, 15)); n = max(1, int(round(L / portee))); pas = L / n
    e = max(1.6, 0.14 * pas)
    haut = lambda s: np.interp(s, v.S, v.Z) - 0.6
    _tablier_pierre(ctx, v, k, b)
    for i in range(n):
        z = _arche(ctx, v, i * pas + e / 2, (i + 1) * pas - e / 2, b, haut, n=10)
        for s in ([i * pas] if i else [0.0]) + ([L] if i == n - 1 else []):
            _pile(ctx, v, s, e if 0 < s < L else e * 2, b, float(haut(np.array([s]))[0]), fruit=0.025)


def _sejourne(ctx, v):
    """Viaduc Séjourné (1908) : 237 m, 65 m de haut ; deux étages, une grande ogive porte la pile centrale au-dessus de la Têt."""
    k = stations(v, 8.0); b = v.l / 2 + 0.55; L = v.S[-1]
    haut = lambda s: np.interp(s, v.S, v.Z) - 0.6
    _tablier_pierre(ctx, v, k, b)
    sol = lambda s: ctx.z(np.clip(_tranches(v, np.atleast_1d(s), [0.0] * np.size(s), 0.0)[:, :2], 0, ctx.COTE))
    ss = np.linspace(20, L - 20, 80); creux = float(ss[(np.interp(ss, v.S, v.Z) - sol(ss)).argmax()])
    portee, e = 17.0, 3.0
    pas = portee + e
    piles = [creux + i * pas for i in range(-12, 13)]
    piles = [s for s in piles if 6 < s < L - 6]
    bornes = [0.0] + piles + [L]
    for a, c in zip(bornes[:-1], bornes[1:]):
        if c - a > 4:
            _arche(ctx, v, a + (e / 2 if a else 0.8), c - (e / 2 if c < L else 0.8), b, haut, n=14)
    z_c = float(haut(np.array([creux]))[0]); H = z_c - float(sol(creux)[0]); etage = z_c - 0.46 * H     # sommet de l'étage inférieur
    for s in piles:
        z = float(haut(np.array([s]))[0])
        centre = abs(s - creux) < 1
        voisine = abs(abs(s - creux) - pas) < 1
        _pile(ctx, v, s, e, b, z, fruit=0.022, z0=etage - 0.5 if centre else None)
        if voisine:
            _pile(ctx, v, s, e + 2.2, b + 0.9, etage + 0.8, fruit=0.03)
    d = (e + 2.2) / 2                                           # grande ogive de l'étage inférieur
    _arche(ctx, v, creux - pas + d, creux + pas - d, b + 0.5, lambda s: np.full(len(np.atleast_1d(s)), etage), fleche=0.72, naissance=etage - 1.6 - (pas - d) * 1.44, n=22, ogive=True)
    q = np.linspace(creux - pas, creux + pas, 9)
    A, B = _tranches(v, q, np.full(9, -b - 0.6), etage + 0.02), _tranches(v, q, np.full(9, b + 0.6), etage + 0.02)
    met(ctx, quads(A[:-1], A[1:], B[1:], B[:-1]), GRIS, "moellon")
    ctx.meta.setdefault("monuments_modeles", []).append("Viaduc Séjourné")


def _barre(a, b, e):
    """Barre droite de section carrée e entre deux points."""
    a, b = np.asarray(a, float), np.asarray(b, float)
    t = (b - a) / (np.linalg.norm(b - a) + 1e-9)
    u = np.cross(t, [0, 0, 1.0] if abs(t[2]) < 0.9 else [1.0, 0, 0]); u /= np.linalg.norm(u); w = np.cross(t, u)
    c = [u * x * e / 2 + w * y * e / 2 for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    A, B = np.array([a + q for q in c]), np.array([b + q for q in c])
    return quads(A, np.roll(A, -1, 0), np.roll(B, -1, 0), B)


def _gisclard(ctx, v):
    """Pont Gisclard (1909) : pont ferroviaire suspendu, travée de 156 m, pylônes métalliques sur piles de pierre, haubans en éventail."""
    k = stations(v, 6.0); L = v.S[-1]; b = v.l / 2 + 0.7; ep = 2.3
    pt = lambda s, lat, dz: _tranches(v, np.atleast_1d(np.asarray(s, float)), np.full(np.size(s), lat, float), 0.0) + np.column_stack([np.zeros((np.size(s), 2)), np.interp(np.atleast_1d(s), v.S, v.Z) + dz])
    # tablier : dalle et poutres en treillis de part et d'autre
    met(ctx, profil(v, k, [(-b, -BALLAST - 0.05), (-b, -0.45), (b, -0.45), (b, -BALLAST - 0.05)]), ACIER * 0.9, "metal")
    n = int(L // 4); ss = np.linspace(0, L, n + 1)
    for sg in (-1, 1):
        for dz in (0.95, 0.0, -ep):
            q = pt(ss, sg * b, dz); e = 0.24 if dz <= 0 else 0.1
            met(ctx, np.concatenate([_barre(q[i], q[i + 1], e) for i in range(n)]), ACIER, "metal")
        h, m = pt(ss, sg * b, 0.0), pt(ss, sg * b, -ep)
        met(ctx, np.concatenate([_barre(m[i], h[i], 0.14) for i in range(n + 1)] + [_barre(m[i] if i % 2 else h[i], h[i + 1] if i % 2 else m[i + 1], 0.12) for i in range(n)]), ACIER * 0.97, "metal")
    # pylônes et piles
    c = L / 2; tours = [max(20.0, c - 78.0), min(L - 20.0, c + 78.0)]; HP = 29.0
    for s in tours:
        z = float(np.interp(s, v.S, v.Z))
        _pile(ctx, v, s, 6.5, b + 2.2, z - ep - 0.3, fruit=0.035)
        for sg in (-1, 1):
            for u in (-1, 1):
                met(ctx, _barre(pt(s + u * 2.6, sg * (b + 1.2), -ep - 0.3)[0], pt(s + u * 0.5, sg * (b + 0.1), HP)[0], 0.55), ACIER, "metal")
            for f in np.linspace(0.12, 0.95, 7):
                x, w = 2.6 - 2.1 * f, b + 1.2 - 1.1 * f; zf = -ep + f * (HP + ep)
                met(ctx, _barre(pt(s - x, sg * w, zf)[0], pt(s + x, sg * w, zf)[0], 0.2), ACIER, "metal")
        for f in (0.45, 0.72, 0.98):
            w = b + 1.2 - 1.1 * f; zf = -ep + f * (HP + ep)
            met(ctx, _barre(pt(s, -w, zf)[0], pt(s, w, zf)[0], 0.4), ACIER, "metal")
    # haubans : de la tête des pylônes vers le tablier, des deux côtés, et câbles de retenue vers les rives
    for sg in (-1, 1):
        for s, sens in ((tours[0], 1), (tours[1], -1)):
            tete = pt(s, sg * (b + 0.1), HP)[0]
            for d in np.linspace(14, 78, 6):
                met(ctx, _barre(tete, pt(s + sens * d, sg * b, 1.0 + 0.10 * (78 - d))[0] if d > 70 else pt(s + sens * d, sg * b, 0.2)[0], 0.13), ACIER * 0.8, "metal")
            for d in np.linspace(14, abs(s - (0 if sens > 0 else L)) - 1, 3):
                met(ctx, _barre(tete, pt(s - sens * d, sg * b, 0.2)[0], 0.13), ACIER * 0.8, "metal")
        # câble porteur en chaînette et suspentes au milieu de la travée
        q = np.linspace(tours[0], tours[1], 25); x = (q - c) / (tours[1] - c)
        fl = 3.0 + (HP - 3.0) * x ** 2
        cab = np.array([pt(a, sg * b, h)[0] for a, h in zip(q, fl)])
        met(ctx, np.concatenate([_barre(cab[i], cab[i + 1], 0.2) for i in range(24)] + [_barre(cab[i], pt(q[i], sg * b, 0.0)[0], 0.08) for i in range(1, 24)]), ACIER * 0.8, "metal")
    for s in (0.0, L):
        _pile(ctx, v, s, 5.0, b + 0.6, float(np.interp(s, v.S, v.Z)) - 0.5, fruit=0.02)
    ctx.meta.setdefault("monuments_modeles", []).append("Pont Gisclard")


# ---------------------------------------------------------------- tunnels ferroviaires

def _tetes(ctx, v):
    """Entrée de tunnel : façade de pierre et fond noir (on n'y entre pas en voiture)."""
    for bout in (0, 1):
        nd = [w for w, _ in ctx.reseau.noeuds[v.bouts[bout]] if w is not v]
        if any(w.niv < 0 for w in nd):
            continue
        i = 0 if bout == 0 else len(v.S) - 1
        p, t = v.P[i], v.T[i] * (1 if bout == 0 else -1)
        if not ctx.dedans(*p):
            continue
        n = np.array([-t[1], t[0]]); z = float(v.Z[i]); w = v.l / 2 + 0.6; zn = 2.6 if v.etroite else 3.4
        a = np.linspace(math.pi, 0, 9)
        arc = [(-w, -0.5)] + [(w * math.cos(q), zn + w * 0.95 * math.sin(q)) for q in a] + [(w, -0.5)]
        H = zn + w + 1.6; W = w + 2.6
        F = Polygon([(-W, -0.7), *arc, (W, -0.7), (W, H), (-W, H)]).buffer(0)
        M = lambda q, d: np.dstack([p[0] + n[0] * q[:, :, 0] + t[0] * d, p[1] + n[1] * q[:, :, 0] + t[1] * d, z + q[:, :, 1]])
        met(ctx, M(delaunay(F), -2.2), GRIS, "moellon")
        met(ctx, M(delaunay(Polygon(arc)), -1.7), [0.03, 0.03, 0.035], "peinture")
        for sg in (-1, 1):
            q0, q1 = p + n * sg * W - t * 2.2, p + n * sg * W + t * 5
            met(ctx, quads(np.array([[*q0, z - 0.7]]), np.array([[*q1, z - 0.7]]), np.array([[*q1, z + H]]), np.array([[*q0, z + H]])), GRIS, "moellon")
        q = [p + n * x - t * y for x, y in ((-W, 2.2), (W, 2.2), (W, -5), (-W, -5))]
        met(ctx, quads(*[np.array([[*c, z + H]]) for c in q]), GRIS, "moellon")
