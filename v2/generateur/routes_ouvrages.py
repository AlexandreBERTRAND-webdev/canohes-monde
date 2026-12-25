"""Ouvrages routiers : ponts, têtes et voûtes de tunnel, glissières, séparateurs béton, péages.

Tout est posé dans la couche `ouvrage`, styles MAT (voir CORPS_MATIERES dans v2/jeu/src/rendu/routes.js).
Les profils sont tirés le long de l'axe exact de la route : aucun jour entre la chaussée et l'ouvrage."""
import math
import numpy as np
import shapely
from scipy import ndimage as ndi
from shapely.geometry import LineString, Point, Polygon
from contexte import boite, quads
from relief import COURT, epaisseur, triangle
import roulable
import routes_marquage
from routes_maille import REV, _murets, _terre, delaunay, leve, pose, segments, teinte_enrobe

MAT = dict(pierre=9, metal=10, beton=11, moellon=12, peinture=13, vitre=14, lampe=15, ilot=16, ballast=17)
GRIS = np.array([0.5, 0.5, 0.5])
BETON = np.array([0.66, 0.65, 0.62]) * 1.0
GALVA = np.array([0.74, 0.76, 0.78])


def met(ctx, tri, col, sty):
    """Triangles d'ouvrage de couleur unie. Rien ne barre une chaussée."""
    tri = np.asarray(tri, float).reshape(-1, 3, 3)
    if len(tri):
        k = roulable.retire(ctx, tri)
        if not k.all():
            tri = tri[k]; col = np.asarray(col, float)[k] if np.ndim(col) > 1 else col
    if len(tri):
        pose(ctx, "ouvrage", tri, np.zeros((len(tri), 3, 2)), np.broadcast_to(np.asarray(col, float), (len(tri), 3, 3)), MAT.get(sty, sty) if isinstance(sty, str) else sty)


def lignes(v, k, lat, dz):
    """Ligne 3D parallèle à l'axe : décalage latéral et hauteur relative à la chaussée."""
    lat = np.broadcast_to(np.asarray(lat, float), len(k)); dz = np.broadcast_to(np.asarray(dz, float), len(k))
    borne = np.clip(lat, -v.hw[k], v.hw[k])
    return np.column_stack([v.P[k] + v.N[k] * lat[:, None], v.Z[k] + borne * v.dv[k] + dz])


def profil(v, k, points):
    """Surface tirée le long de l'axe entre des points successifs (latéral, hauteur) du profil en travers."""
    L = [lignes(v, k, a, b) for a, b in points]
    return np.concatenate([quads(a[:-1], a[1:], b[1:], b[:-1]) for a, b in zip(L[:-1], L[1:])]) if len(k) > 1 else np.zeros((0, 3, 3))


def bouts(v, k, points):
    """Ferme un profil aux deux extrémités (éventail)."""
    L = [lignes(v, k, a, b) for a, b in points]
    return np.array([np.stack([L[0][i], L[j][i], L[j + 1][i]]) for i in (0, -1) for j in range(1, len(L) - 1)])


def stations(v, pas=12.0):
    """Stations d'un tronçon, sans intervalle plus long que `pas`."""
    k = [0]
    for a in np.flatnonzero(np.isin(np.arange(len(v.S)), v.st))[1:]:
        while v.S[a] - v.S[k[-1]] > pas * 1.3 and a - k[-1] > 1:
            k.append(int(np.searchsorted(v.S, v.S[k[-1]] + pas)))
            if k[-1] >= a:
                k.pop(); break
        k.append(int(a))
    return np.unique(k)


def suites(m, S, mini=0.0):
    """Suites de vrais dans un masque : [(début, fin)], assez longues."""
    d = np.flatnonzero(np.diff(np.r_[0, m.astype(int), 0]))
    return [(a, b - 1) for a, b in zip(d[::2], d[1::2]) if b - a > 1 and S[b - 1] - S[a] >= mini]


def pres(ctx, v, m=20.0):
    return (v.P.min(0) < ctx.COTE + m).all() and (v.P.max(0) > -m).all()


# ---------------------------------------------------------------- ponts

def ponts(ctx):
    vo = ctx.voirie
    dessous = shapely.union_all([vo.E[n] for n in vo.E if n <= 0] + [LineString(v.P).buffer(v.l / 2 + 1.2) for v in ctx.reseau.voies if v.n == 7 and v.niv <= 0] or [Polygon()])
    shapely.prepare(dessous)
    for v in vo.voies:
        if v.niv > 0 and v.S[-1] > 2.0 and pres(ctx, v):
            _pont(ctx, v, dessous)


def _voisins_ouverts(ctx, v, k, sg, d=0.75):
    """Vrai là où un autre tablier ou une route au même niveau borde le pont de ce côté (pas de garde-corps)."""
    E = shapely.union_all(list(ctx.voirie.E.values())) if not hasattr(ctx, "_toutes") else ctx._toutes
    ctx._toutes = E
    shapely.prepare(E)
    Q = v.P[k] + v.N[k] * (sg * (v.hw[k] + d))[:, None]
    o = shapely.contains_xy(E, *Q.T)
    if o.any():                                                 # une route qui passe dessous ne compte pas
        z = np.full(len(k), -1e9)
        for h in ctx.voirie.haut.values():
            z = np.fmax(z, np.where(np.abs(np.nan_to_num(h.z(Q, 1.0), nan=-1e9) - v.Z[k]) < 1.0, 1.0, -1e9))
        o &= z > 0
    return o


def _pont(ctx, v, dessous):
    L = v.S[-1]
    ep = epaisseur(v)
    k = stations(v, 8.0)
    grand = L > 22 or v.n == 2 or v.imp <= 2
    deb = 0.75 if v.n < 5 else 0.3                              # débord : trottoir de service ou corniche
    hw = v.hw[k]; bords = []
    for sg in (-1, 1):
        ouvert = _voisins_ouverts(ctx, v, k, sg)
        o = np.where(ouvert, 0.05, deb)
        P = [(sg * hw, 0.0), (sg * hw, np.where(ouvert, 0.0, 0.16)), (sg * (hw + o), np.where(ouvert, 0.0, 0.16)), (sg * (hw + o), -0.32), (sg * (hw + o - 0.12), -0.32), (sg * (hw + o - 0.12), -ep)]
        met(ctx, profil(v, k, P), BETON, "beton")
        for a, b in suites(~ouvert, v.S[k]):
            _garde_corps(ctx, v, k[a:b + 1], sg, deb, grand)
            q = k[a:b + 1]                                      # il arrête la voiture, sauf au-dessus d'une autre route (les obstacles n'ont pas d'altitude)
            bords.append(LineString(v.P[q] + v.N[q] * (sg * (v.hw[q] + deb - 0.1))[:, None]).buffer(0.5, cap_style="flat").difference(dessous))
    if bords:
        roulable.obstacle(ctx, bords)
    met(ctx, profil(v, k, [(-(hw + deb - 0.12), -ep), (hw + deb - 0.12, -ep)]), BETON * 0.9, "beton")
    _culees(ctx, v, ep, deb)
    _piles(ctx, v, ep, dessous)


def _garde_corps(ctx, v, k, sg, deb, grand):
    """Parapet plein sur les petits ponts, garde-corps métallique sur les grands, barrière béton et lisse sur autoroute."""
    hw = v.hw[k]
    x0, x1 = sg * (hw + deb - 0.28), sg * (hw + deb - 0.02)
    if v.n == 2:
        met(ctx, profil(v, k, [(sg * (hw + 0.1), 0.16), (sg * (hw + 0.3), 0.85), (sg * (hw + 0.5), 0.85), (sg * (hw + 0.55), 0.16)]), BETON * 1.08, "beton")
        met(ctx, profil(v, k, [(sg * (hw + 0.34), 1.1), (sg * (hw + 0.34), 1.22), (sg * (hw + 0.46), 1.22)]), GALVA, "metal")
        return
    if not grand:
        P = [(x0, 0.16), (x0, 0.95), (x1, 0.95), (x1, 0.16)]
        st, c = ("pierre", GRIS) if v.imp >= 5 and not v.urb else ("beton", BETON * 1.1)
        met(ctx, profil(v, k, P), c, st); met(ctx, bouts(v, k, P), c, st)
        return
    x = sg * (hw + deb - 0.16)
    for z0, z1 in ((0.98, 1.06), (0.62, 0.66), (0.30, 0.34)):
        met(ctx, profil(v, k, [(x - 0.03, z0), (x - 0.03, z1), (x + 0.03, z1), (x + 0.03, z0)]), [0.42, 0.52, 0.50], "metal")
    S = np.arange(v.S[k[0]] + 0.1, v.S[k[-1]], 2.0)
    met(ctx, _poteaux(v, S, sg, float(deb - 0.16), 0.16, 1.02, 0.07), [0.42, 0.52, 0.50], "metal")


def _poteaux(v, S, sg, ecart, z0, z1, ep):
    """Poteaux verticaux (deux lames croisées) au bord de la route, à `ecart` m de l'enrobé."""
    if not len(S):
        return np.zeros((0, 3, 3))
    f = lambda a: np.interp(S, v.S, a)
    P = np.column_stack([f(v.P[:, 0]), f(v.P[:, 1])]); N = np.column_stack([f(v.N[:, 0]), f(v.N[:, 1])]); T = np.column_stack([N[:, 1], -N[:, 0]])
    Q = P + N * (sg * (f(v.hw) + ecart))[:, None]; z = f(v.Z) + sg * f(v.hw) * f(v.dv)
    out = []
    for d in (T, N):
        a, b = Q - d * ep / 2, Q + d * ep / 2
        out.append(quads(np.column_stack([a, z + z0]), np.column_stack([b, z + z0]), np.column_stack([b, z + z1]), np.column_stack([a, z + z1])))
    return np.concatenate(out)


def _culees(ctx, v, ep, deb):
    """Mur de culée sous chaque extrémité du tablier, avec retours sur les côtés."""
    for i, sens in ((0, 1), (len(v.S) - 1, -1)):
        nd = [w for w, _ in ctx.reseau.noeuds[v.bouts[0 if i == 0 else 1]] if w is not v]
        if any(w.niv > 0 for w in nd):
            continue                                            # le tablier continue sur le tronçon suivant
        p, n, t = v.P[i], v.N[i], v.T[i] * sens
        h = v.hw[i] + deb - 0.1; z = v.Z[i]
        coins = np.array([p + n * a + t * b for a, b in ((-h, 0.6), (h, 0.6), (h, -1.0), (-h, -1.0))])
        sol = min(ctx.z(np.clip(coins, 0, ctx.COTE)).min(), z - ep) - 1.2
        q = shapely.get_coordinates(shapely.segmentize(LineString(np.vstack([coins, coins[:1]])), 1.2))      # par pans d'un mètre : il s'ouvre si un chemin passe là
        libre = ~np.any([roulable.barre(ctx, q[:-1] * (1 - f) + q[1:] * f, sol, z - 0.3) for f in (0.05, 0.35, 0.65, 0.95)], axis=0); m = int(libre.sum())
        if not m:
            continue
        a, b = np.column_stack([q[:-1][libre], np.full(m, sol)]), np.column_stack([q[1:][libre], np.full(m, sol)])
        haut = lambda m: m + [0, 0, 1] * np.array([[0, 0, z - 0.3 - sol]])
        met(ctx, quads(a, b, haut(b), haut(a)), BETON * 0.96, "beton")


def _piles(ctx, v, ep, dessous):
    """Piles régulières, déplacées si elles tombent sur une route ou une voie ferrée."""
    L = v.S[-1]
    n = int(L // 24) if L > 34 else 0
    if n < 1:
        return
    pas = L / (n + 1)
    for i in range(1, n + 1):
        for d in (0, 3, -3, 6, -6, 9, -9):
            s = i * pas + d
            q = np.array([np.interp(s, v.S, v.P[:, 0]), np.interp(s, v.S, v.P[:, 1])])
            if 5 < s < L - 5 and not shapely.contains_xy(dessous, *q) and dessous.distance(Point(q)) > 1.2:
                break
        else:
            continue
        j = int(np.searchsorted(v.S, s)); z = float(np.interp(s, v.S, v.Z)) - ep
        if not (0 <= q[0] < ctx.COTE and 0 <= q[1] < ctx.COTE):
            continue
        sol = ctx.z1(*q)
        if z - sol < 2.0:
            continue
        cap = math.atan2(v.T[j, 1], v.T[j, 0]); hw = float(v.hw[j])
        met(ctx, boite([*q, z - 0.45], [1.3, 2 * hw + 0.6, 0.9], cap), BETON * 0.97, "beton")
        larg = min(2 * hw - 0.6, 5.5) if hw < 6 else 2 * hw - 2.0
        met(ctx, boite([*q, (z - 0.9 + sol - 1.5) / 2], [0.95, larg, z - 0.9 - sol + 1.5], cap), BETON * 0.94, "beton")
        roulable.obstacle(ctx, LineString([q - v.N[j] * larg / 2, q + v.N[j] * larg / 2]).buffer(0.9))


# ---------------------------------------------------------------- séparateurs et glissières

def separateurs(ctx):
    """Voies rapides : muret béton (GBA) au milieu d'un terre-plein étroit, glissières métalliques ailleurs. Remplit aussi le sol du séparateur."""
    vo = ctx.voirie
    if 0 not in vo.haut:
        return
    for q in vo.ilots:
        if q["genre"] == "separateur":
            p = q["poly"] if q["plein"] else q["poly"].difference(q["poly"].buffer(-1.6))
            T = delaunay(shapely.segmentize(p, 12.0))
            if len(T):
                d = np.full((len(T), 3), 5.0)
                dz = 0.012 if q["plein"] else 0.03
                pose(ctx, "trottoir", leve(T, lambda m: vo.haut[0].z(m, 7.0, 0.0) - dz), np.dstack([d, np.zeros_like(d)]), GRIS, REV["gravier"])
    lignes_occ = []
    for v in vo.voies:
        if v.n not in (0, 1, 2, 3) or v.niv < 0 or not pres(ctx, v):
            continue
        h = vo.haut[v.niv]
        for sg in (1, -1):
            gauche = v.sens != 0 and sg == (1 if v.sens > 0 else -1)
            if v.n == 2 or (v.n == 1 and v.sens and v.vit >= 80):
                if gauche:
                    lignes_occ += _cote_central(ctx, v, sg)
                elif v.niv == 0:
                    lignes_occ += _glissiere(ctx, v, sg, ~_ouvert(ctx, v, sg))
            elif v.niv == 0:
                lignes_occ += _glissiere(ctx, v, sg, _besoin(ctx, v, sg) & ~_ouvert(ctx, v, sg))
    if lignes_occ:
        roulable.obstacle(ctx, [l.buffer(0.5, cap_style="flat") for l in lignes_occ])


def _ouvert(ctx, v, sg, d=0.8):
    """Le bord de la chaussée donne sur une autre chaussée (débouché, bretelle, trottoir)."""
    Q = v.P + v.N * (sg * (v.hw + d))[:, None]
    o = np.zeros(len(Q), bool)
    for g in [ctx.voirie.E[v.niv], ctx.voirie.trottoirs]:
        shapely.prepare(g)
        o |= shapely.contains_xy(g, *Q.T)
    return ndi.binary_dilation(o | v.cede, iterations=2)


def _besoin(ctx, v, sg):
    """Une glissière protège les endroits où le terrain tombe de plus de 1,8 m à moins de 5 m du bord."""
    if v.urb or v.imp > 5 or v.l < 4 or v.S[-1] < 12:
        return np.zeros(len(v.P), bool)
    Q = np.clip(v.P + v.N * (sg * (v.hw + 5.0))[:, None], 0, ctx.COTE)
    creux = v.Z - ctx.z(Q) > 1.8
    return ndi.binary_closing(ndi.binary_dilation(creux, iterations=3), iterations=4)


def _glissiere(ctx, v, sg, m):
    """Glissière métallique : lisse à deux ondes et poteaux tous les 4 m. Renvoie les lignes d'obstacle."""
    out = []
    for a, b in suites(m, v.S, 14.0):
        k = stations(v, 8.0); k = np.unique(np.r_[a, k[(k > a) & (k < b)], b])
        x = lambda d: sg * (v.hw[k] + d)
        met(ctx, profil(v, k, [(x(0.72), 0.42), (x(0.62), 0.50), (x(0.70), 0.585), (x(0.62), 0.67), (x(0.72), 0.75)]), GALVA, "metal")
        S = np.arange(v.S[a] + 0.3, v.S[b], 4.0)
        met(ctx, _poteaux(v, S, sg, 0.78, -0.5, 0.72, 0.12), GALVA * 0.85, "metal")
        for i in (a, b):                                        # extrémités enterrées
            j = np.array([i, max(0, i - 2) if i == a else min(len(v.S) - 1, i + 2)])
            if j[0] != j[1]:
                x2 = sg * (v.hw[j] + 0.68)
                met(ctx, profil(v, j, [(x2, np.array([0.42, -0.45])), (x2, np.array([0.75, -0.15]))]), GALVA, "metal")
        out.append(LineString(v.P[a:b + 1] + v.N[a:b + 1] * (sg * (v.hw[a:b + 1] + 0.75))[:, None]))
    return out


def _croise(ctx, v, Q):
    """La chaussée la plus proche de chaque point, `v` exceptée, se prend dans l'autre sens : une bretelle qui longe sa route n'a pas de muret central."""
    vo = ctx.voirie
    if not hasattr(vo, "sens_arbre"):
        L = [w for w in vo.voies if w.n in (0, 1, 2, 3) and len(w.P) > 1]
        vo.sens_arbre = shapely.STRtree([LineString(w.P) for w in L]); vo.sens_voies = L
    r = np.ones(len(Q), bool); pt = shapely.points(Q); i, j = vo.sens_arbre.query(pt, predicate="dwithin", distance=9.0)
    pire = np.full(len(Q), np.inf)
    for k in np.unique(j):
        w = vo.sens_voies[k]; m = i[j == k]
        if w is v or w.niv != v.niv:
            continue
        d = np.hypot(*(Q[m][:, None] - w.P[None]).transpose(2, 0, 1)); q = d.argmin(1); d = shapely.distance(pt[m], vo.sens_arbre.geometries[k]); p = d < pire[m]
        r[m[p]] = not w.sens or ((v.T[m] * w.T[q]).sum(1) * np.sign(v.sens or 1) * np.sign(w.sens) < 0)[p]; pire[m[p]] = d[p]
    return r


def _cote_central(ctx, v, sg):
    """Côté gauche d'une chaussée rapide : GBA à mi-distance si l'autre chaussée est à moins de 9 m, glissière sinon. Renvoie les lignes d'obstacle, celles qui sont dessinées et elles seules."""
    E = ctx.voirie.E[v.niv]; shapely.prepare(E)
    ecart = np.full(len(v.P), 99.0)
    for d in np.arange(11.0, 0.7, -0.5):
        Q = v.P + v.N * (sg * (v.hw + d))[:, None]
        ecart[shapely.contains_xy(E, *Q.T)] = d
    libre = ~v.cede
    libre &= ~shapely.contains_xy(E, *(v.P + v.N * (sg * (v.hw + np.minimum(ecart, 9.0) / 2))[:, None]).T)      # l'axe de la barrière est sur l'enrobé : îlot de rond-point, bretelle
    proche = ndi.binary_opening(ndi.binary_closing((ecart < 9.0) & (ecart > 0.9), iterations=3), iterations=2) & libre
    e = ndi.median_filter(np.where(ecart < 9.5, ecart, np.nan_to_num(np.median(ecart[ecart < 9.5])) if (ecart < 9.5).any() else 3.0), 9, mode="nearest")
    out = _glissiere(ctx, v, sg, ~proche & libre & (ecart > 9.0)) if v.n == 2 else []
    if not proche.any():
        return out
    proche &= _croise(ctx, v, v.P + v.N * (sg * (v.hw + e + 0.6))[:, None])
    c = v.hw + ndi.gaussian_filter1d(e, 4, mode="nearest") / 2; axe = v.P + v.N * (sg * c)[:, None]
    faits = ctx.voirie.__dict__.setdefault("centraux", {}).setdefault(v.niv, [])
    reste = shapely.distance(shapely.points(axe), shapely.union_all(faits)) > 1.5 if faits else np.ones(len(axe), bool)      # la chaussée d'en face l'a déjà posé
    for a0, b0 in suites(proche, v.S, 10.0 if v.n == 2 else 70.0):       # une vraie 2 x 2 voies, pas les deux bras d'un rond-point
        m = np.zeros(len(axe), bool); m[a0:b0 + 1] = reste[a0:b0 + 1]
        for a, b in suites(m, v.S, 3.0):
            k = stations(v, 9.0); k = np.unique(np.r_[a, k[(k > a) & (k < b)], b])
            P = [(sg * (c[k] + q), z) for q, z in ((-0.33, -0.12), (-0.33, 0.07), (-0.16, 0.30), (-0.09, 0.82), (0.09, 0.82), (0.16, 0.30), (0.33, 0.07), (0.33, -0.12))]
            met(ctx, profil(v, k, P), BETON * 1.12, "beton"); met(ctx, bouts(v, k, P), BETON * 1.12, "beton")
            out.append(LineString(axe[a:b + 1])); faits.append(out[-1])
    return out


# ---------------------------------------------------------------- tunnels et passages inférieurs

def tunnels(ctx):
    """Passages souterrains : voûte éclairée, têtes maçonnées ; au-delà de COURT mètres, le relief est percé à l'entrée."""
    trous = set()
    for v in ctx.voirie.voies:
        if v.niv < 0 and v.S[-1] > 6 and v.n < 6 and pres(ctx, v, 5.0):
            long_ = v.S[-1] >= COURT
            _voute(ctx, v, long_)
            for bout in (0, 1):
                nd = [w for w, _ in ctx.reseau.noeuds[v.bouts[bout]] if w is not v]
                if not any(w.niv < 0 for w in nd):
                    _tete(ctx, v, bout, trous if long_ else None)
    if trous:
        ctx.meta["trous"] = [list(t) for t in sorted(trous)]


def _voute(ctx, v, long_):
    k = stations(v, 6.0); hw = v.hw[k]
    n = 7
    if long_:                                                   # voûte en anse de panier sur piédroits
        a = np.linspace(0, math.pi, n)
        P = [(-(hw + 0.8), -0.05), (-(hw + 0.8), 2.6)] + [(-(hw + 0.8) * math.cos(t), 2.6 + 2.9 * math.sin(t)) for t in a[1:-1]] + [(hw + 0.8, 2.6), (hw + 0.8, -0.05)]
        met(ctx, profil(v, k, P), BETON * 0.8, "beton")
        for sg in (-1, 1):                                      # trottoir de service et ligne de lampes
            met(ctx, profil(v, k, [(sg * hw, 0.0), (sg * hw, 0.18), (sg * (hw + 0.8), 0.18)]), BETON, "beton")
            S = np.arange(4.0, v.S[-1] - 2, 9.0)
            f = lambda q: np.interp(S, v.S, q)
            for x, y, nx, ny, w, z in zip(f(v.P[:, 0]), f(v.P[:, 1]), f(v.N[:, 0]), f(v.N[:, 1]), f(v.hw), f(v.Z)):
                if 0 <= x < ctx.COTE and 0 <= y < ctx.COTE:
                    met(ctx, boite([x + nx * sg * (w * 0.62), y + ny * sg * (w * 0.62), z + 4.75], [1.8, 0.28, 0.12], math.atan2(-nx, ny)), [1.0, 0.86, 0.55], "lampe")
    else:                                                       # cadre en béton : le pont du dessus fait le plafond
        for sg in (-1, 1):
            met(ctx, profil(v, k, [(sg * (hw + 0.5), -0.05), (sg * (hw + 0.5), 4.4)]), BETON * 0.95, "beton")
        met(ctx, profil(v, k, [(-(hw + 0.5), 4.4), (hw + 0.5, 4.4)]), BETON * 0.8, "beton")
        for sg in (-1, 1):
            met(ctx, profil(v, k, [(sg * hw, 0.0), (sg * hw, 0.14), (sg * (hw + 0.5), 0.14)]), BETON, "beton")


def _tete(ctx, v, bout, trous):
    """Mur de tête : façade percée d'une ouverture en arc, bandeau, murs en retour. Marque les mailles du relief à percer."""
    i = 0 if bout == 0 else len(v.S) - 1
    p, t = v.P[i], v.T[i] * (1 if bout == 0 else -1)            # t entre dans le tunnel
    n = np.array([-t[1], t[0]]); hw = float(v.hw[i]) + 0.8 if trous is not None else float(v.hw[i]) + 0.5
    z = float(v.Z[i])
    if not (0 <= p[0] < ctx.COTE and 0 <= p[1] < ctx.COTE):
        return
    haut_sol = float(ctx.zsol([p + t * d for d in (4.0, 8.0)]).max()) - z
    H = float(np.clip(haut_sol + 0.8, 6.6, 9.5)) if trous is not None else float(np.clip(haut_sol + 0.5, 4.9, 6.5))
    W = hw + (5.5 if trous is not None else 1.2)
    if trous is not None:
        a = np.linspace(math.pi, 0, 11)
        arc = [(-hw, -0.3), (-hw, 2.6)] + [(hw * math.cos(q), 2.6 + 2.9 * math.sin(q)) for q in a[1:-1]] + [(hw, 2.6), (hw, -0.3)]
    else:
        arc = [(-hw, -0.3), (-hw, 4.4), (hw, 4.4), (hw, -0.3)]
    F = Polygon([(-W, -0.4), *arc, (W, -0.4), (W, H - 1.2), (W - 2.0, H), (-W + 2.0, H), (-W, H - 1.2)]).buffer(0)
    T = delaunay(F)
    M = lambda q, d: np.dstack([p[0] + n[0] * q[:, :, 0] + t[0] * d, p[1] + n[1] * q[:, :, 0] + t[1] * d, z + q[:, :, 1]])
    sty, c = ("moellon", GRIS) if trous is not None else ("beton", BETON)
    for d in (-0.35, 0.45):
        met(ctx, M(T, d), c, sty)
    # tranche de la façade et bandeau d'entrée
    for ring, coul, st in ((np.array(F.exterior.coords), c, sty),):
        a_, b_ = ring[:-1], ring[1:]
        w = lambda q, d: np.column_stack([p[0] + n[0] * q[:, 0] + t[0] * d, p[1] + n[1] * q[:, 0] + t[1] * d, z + q[:, 1]])
        met(ctx, quads(w(a_, -0.35), w(b_, -0.35), w(b_, 0.45), w(a_, 0.45)), coul, st)
    if trous is None:
        return
    for sg in (-1, 1):                                          # murs en retour, vers l'extérieur
        q0, q1 = p + n * sg * W, p + n * sg * W - t * 9.0
        zs = float(ctx.z(np.clip([q1], 0, ctx.COTE))[0])
        a0, b0 = np.array([[*q0, z - 0.6]]), np.array([[*q1, min(zs, z) - 0.6]])
        a1, b1 = np.array([[*q0, z + H - 1.2]]), np.array([[*q1, max(zs, z) + 0.5]])
        met(ctx, quads(a0, b0, b1, a1), GRIS, "moellon")
    mailles, couvre = set(), set()
    for u in np.arange(-hw - 1.0, hw + 1.01, 1.0):              # mailles de 5 m à ouvrir derrière la façade
        for d in np.arange(-0.2, 7.5, 1.0):
            m = p + n * u + t * d
            i_, j_ = int(m[0] // ctx.PAS), int(m[1] // ctx.PAS)
            if 0 <= i_ < ctx.N - 1 and 0 <= j_ < ctx.N - 1:
                couvre.add((i_, j_))
                if ctx.Z[j_:j_ + 2, i_:i_ + 2].max() > z - 0.02:
                    mailles.add((i_, j_))
    trous |= mailles
    # le sol percé est redessiné : derrière la façade il passe par-dessus la voûte, devant il s'ouvre en tranchée jusqu'à la route
    q = ctx.PAS / 2
    carres = lambda M: np.array([shapely.box(i_ * 2 * q + a * q, j_ * 2 * q + b * q, i_ * 2 * q + (a + 1) * q, j_ * 2 * q + (b + 1) * q) for i_, j_ in sorted(M) for a in (0, 1) for b in (0, 1)])
    e = hw + 0.1; c0, zr = z - 0.14, z + 5.75
    coin = lambda u, d: p + n * u + t * d
    ecart = lambda m: np.maximum(np.abs((m - p) @ n) - e, 0)
    dessus = lambda m: np.maximum(triangle(ctx, m) + 0.03, zr - 2.0 * ecart(m))      # 3 cm au-dessus du relief resté en place
    devant = lambda m: np.minimum(triangle(ctx, m), c0 + 1.2 * ecart(m))
    for d0, d1, fz, M in ((0.0, 40.0, dessus, couvre), (-40.0, 0.0, devant, mailles)):
        for u0, u1 in ((-40.0, -e), (-e, e), (e, 40.0)):
            G = shapely.intersection(carres(M), Polygon([coin(u0, d0), coin(u1, d0), coin(u1, d1), coin(u0, d1)])) if M else []
            G = [g for g in G if g.geom_type == "Polygon" and g.area > 0.01]
            if not G:
                continue
            T = np.concatenate([delaunay(g) for g in G])
            c = _terre(np.array([ctx.teinte(min(max(x, 0), ctx.COTE - 1), min(max(y, 0), ctx.COTE - 1), 3) for x, y in T.mean(1)]))
            d = np.zeros((len(T), 3, 2)); d[:, :, 0] = 5.0
            pose(ctx, "trottoir", leve(T, fz), d, np.repeat(c[:, None], 3, 1), REV["accotement"])


# ---------------------------------------------------------------- péages

def prepare(ctx):
    """Gares de péage : leur auvent est un bâtiment de la BD TOPO posé en travers des voies. On le retire de la couche `batiment`
    (il serait dessiné comme un hangar plein) et on garde son emprise pour dessiner un vrai auvent."""
    ctx.peages = []
    bat = ctx.couche("batiment")
    for g, p in ctx.couche("equipement_de_transport", commun=True):
        if p.get("nature") != "Péage":
            continue
        zone = shapely.force_2d(g).buffer(0)
        axes = [LineString(v.P) for v in ctx.voirie.voies if v.niv == 0 and v.n < 5]
        axes = shapely.union_all([a.intersection(zone) for a in axes if a.intersects(zone)] or [LineString()])
        toits = [i for i, (b, _) in enumerate(bat) if b.intersects(zone) and shapely.force_2d(b).intersection(axes).length > 4]
        ctx.peages.append((zone, shapely.union_all([shapely.force_2d(bat[i][0]) for i in toits]) if toits else None))
        bat[:] = [b for i, b in enumerate(bat) if i not in set(toits)]
    # esplanade : tout ce qui n'est pas route y est de l'enrobé, sans accotement ni ligne de rive
    vo = ctx.voirie; vo.esplanade = shapely.union_all([z for z, _ in ctx.peages] or [shapely.Polygon()]); shapely.prepare(vo.esplanade)
    if ctx.peages:
        vo.accotements = vo.accotements.difference(vo.esplanade.buffer(0.3))


def peages(ctx):
    """Gare de péage : auvent, îlots, cabines, feux, barrières levées. Les voies de passage restent libres."""
    n = sum(_peage(ctx, zone, toit) for zone, toit in ctx.peages if ctx.dedans(*zone.centroid.coords[0][:2]))
    if n:
        ctx.journal("péages :", n)


def _peage(ctx, zone, toit):
    vo = ctx.voirie
    v_ = [v for v in vo.voies if v.niv == 0 and v.n < 5 and LineString(v.P).intersection(zone).length > 12]
    if not v_:
        return 0
    dirs = [v.T[len(v.T) // 2] * v.S[-1] for v in v_]
    d0 = dirs[0]; T = np.sum([d if d @ d0 >= 0 else -d for d in dirs], 0); T /= np.hypot(*T); N = np.array([-T[1], T[0]])
    c = np.array(zone.centroid.coords[0]); prof = 13.0
    if toit is not None:                                        # aligné sur le vrai auvent
        r = np.array(toit.minimum_rotated_rectangle.exterior.coords)[:4]; u = r[1:3] - r[:2]; q = np.hypot(*u.T); k = int(q.argmin())
        t = u[k] / q[k]
        if abs(t @ T) > 0.7 and q[k] > 4:
            T = t if t @ T > 0 else -t; N = np.array([-T[1], T[0]]); c = r.mean(0); prof = float(np.clip(q[k], 8, 18))
    # la ligne de cabines : sous l'auvent, sinon là où la plateforme est la plus large
    best = 0.0 if toit is not None else max(np.arange(-40, 41, 5.0), key=lambda s: LineString([c + T * s - N * 90, c + T * s + N * 90]).intersection(zone).length)
    c = c + T * best
    coupe = LineString([c - N * 90, c + N * 90]).intersection(zone)
    coupe = max(getattr(coupe, "geoms", [coupe]), key=lambda q: q.length)
    a, b = np.array(coupe.coords[0]), np.array(coupe.coords[-1])
    if (b - a) @ N < 0:
        a, b = b, a
    if toit is not None:                                        # entre les deux bouts de l'auvent
        u = (np.array(toit.minimum_rotated_rectangle.exterior.coords)[:4] - c) @ N
        a, b = c + N * max(u.min(), (a - c) @ N), c + N * min(u.max(), (b - c) @ N)
    L = float((b - a) @ N)
    if L < 8:
        return 0
    nb = max(2, int(L // 5.6)); pas = L / nb                    # une voie de 3,6 m et un îlot de 2 m
    # les îlots glissent d'un demi-pas au plus pour que l'axe de chaque voie passe entre deux cabines
    x = [LineString(v.P[:, :2]).intersection(LineString([a - N * 3, b + N * 3])) for v in v_]; x = np.array([(np.array(q.coords[0]) - a) @ N for q in x if q.geom_type == "Point"])
    if len(x):
        loin = lambda g: np.abs((x - g + pas / 2) % pas - pas / 2).min()
        g = max(np.linspace(-pas / 2, pas / 2, 23), key=lambda g: (round(min(loin(g), 1.6), 2), -abs(g))); a, b = a + N * g, a + N * (g + L)
    ang = math.atan2(T[1], T[0])
    z0 = float(vo.haut[0].z([c], 12.0, ctx.z1(*c))[0])
    # plateforme d'enrobé d'un seul tenant
    plate = zone.difference(vo.E0.buffer(-0.05))
    Tr = delaunay(shapely.segmentize(plate, 10.0))
    if len(Tr):
        fz = lambda q: vo.haut[0].z(q, 60.0, z0) - 0.006
        pose(ctx, "chaussee", leve(Tr, fz), np.zeros((len(Tr), 3, 2)), [teinte_enrobe(v_[0]), 1.0, 0.0], 0)
        ctx.peint_sol(plate, 10)
        S = segments(plate, 10.0); S = S[~shapely.contains_xy(vo.E0.buffer(0.1), *S.mean(1).T)]
        if len(S):                                              # rive de l'esplanade
            h = fz(S.reshape(-1, 2)).reshape(-1, 2); _murets(ctx, "bordure", S, h - 0.4, h, REV["bordure"], [0.42] * 3)
    # l'auvent, les îlots, les cabines et les barrières sont des modèles posés par le jeu (public/ouvrages/peage.glb, rendu/routes.js)
    sens = [_sens_voie(v_, a + N * (i + 0.5) * pas, T, pas) for i in range(nb)]
    occ = [LineString([a + N * (i * pas) - T * 8.6, a + N * (i * pas) + T * 8.6]).buffer(0.8, cap_style="flat") for i in range(nb + 1)]
    ctx.occ |= ctx.plateau(occ)
    # lignes de guidage devant chaque îlot, des deux côtés
    routes_marquage._pose(ctx, [routes_marquage._rect(a + N * (i * pas), T * sg, N, 9.2, 32.0, -0.1, 0.1) for i in range(1, nb) for sg in (1, -1)], lambda q: vo.haut[0].z(q, 60.0, z0))
    m = (a + b) / 2
    ctx.meta.setdefault("peages", []).append([round(float(m[0]), 2), round(float(m[1]), 2), round(ang, 4), round(L, 2), round(z0, 2), nb, round(prof, 1), sens])
    return 1


def _sens_voie(voies, p, T, pas):
    """Sens de passage d'une voie de péage : celui de la route la plus proche de son milieu (1 vers T, -1 à l'opposé)."""
    d = [v.P[k] for v in voies for k in [int(np.argmin(((v.P - p) ** 2).sum(1)))]]
    k = int(np.argmin([((q - p) ** 2).sum() for q in d])); v = voies[k]
    t = v.T[int(np.argmin(((v.P - p) ** 2).sum(1)))] * (v.sens or 1)
    return 1 if t @ T >= 0 else -1


def construire(ctx):
    for f in (ponts, separateurs, tunnels, peages):
        f(ctx)
