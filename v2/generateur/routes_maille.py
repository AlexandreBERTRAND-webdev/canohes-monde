"""Maillage de la voirie : bandes, raccords, trottoirs, bordures, îlots, accotements. Coupe exacte au bord du bloc.

Attributs de la couche `chaussee` (lus par v2/jeu/src/rendu/routes.js)
- uv = (latéral en m, positif à gauche ; abscisse modulo 416 m, multiple de la période de tous les traits français) ; dans un carrefour
  (demi-largeur 20) : (distance au bord de la chaussée, 0) ;
- col = (teinte de l'enrobé, demi-largeur / 20, bord : 0 rien, 0,5 terre et gravillons, 1 caniveau) ;
- sty = marquage et revêtement, voir `routes_marquage`.
Attributs des couches `trottoir` (dessus) et `bordure` (petites faces, cachées au loin) : uv = (distance au bord de la chaussée, abscisse le long du bord), sty = REV[...]."""
import math
import numpy as np
import shapely
from shapely.geometry import LineString, Point, Polygon
from contexte import quads
import roulable
import routes_marquage as mq
from nature_outils import lis

PERIODE = 416.0                                                 # répétition des traits et des réparations de chaussée, en m
REV = dict(bordure=0, trottoir=1, paves=2, herbe=3, gravier=4, terre=5, beton=6, bord=7, accotement=8, pierre=9, dalles=18)
H_TROTTOIR = 0.14
TERRE_ILOT = [0.60, 0.53, 0.44]                                 # terre sèche des ronds-points, en médiane sur les photos : quand un arbre ou une ombre la cache
FIN = 1.3                                                       # longueur de la pente qui termine un trottoir


# ---------------------------------------------------------------- coupe au bord

def coupe(tri, attrs, cote):
    """Coupe des triangles (n, 3, 3) au carré [0, cote]² ; les attributs (n, 3, k) suivent par interpolation."""
    x, y = tri[:, :, 0], tri[:, :, 1]
    dehors = (x.max(1) <= 0) | (x.min(1) >= cote) | (y.max(1) <= 0) | (y.min(1) >= cote)
    dedans = (x.min(1) >= 0) & (x.max(1) <= cote) & (y.min(1) >= 0) & (y.max(1) <= cote)
    bord = np.flatnonzero(~dehors & ~dedans)
    tris, sorties = [tri[dedans]], [[a[dedans]] for a in attrs]
    if len(bord):
        larg = [3] + [a.shape[2] for a in attrs]
        S = np.concatenate([tri] + list(attrs), 2)
        faits = []
        for k in bord:
            p = list(S[k])
            for axe, lim, sg in ((0, 0.0, 1), (0, cote, -1), (1, 0.0, 1), (1, cote, -1)):
                q = []
                for i in range(len(p)):
                    a, b = p[i], p[(i + 1) % len(p)]
                    da, db = sg * (a[axe] - lim), sg * (b[axe] - lim)
                    if da >= 0:
                        q.append(a)
                    if (da > 0 > db) or (da < 0 < db):
                        m = a + (b - a) * (da / (da - db)); m[axe] = lim
                        q.append(m)
                p = q
                if len(p) < 3:
                    break
            faits += [np.stack([p[0], p[i], p[i + 1]]) for i in range(1, len(p) - 1)] if len(p) >= 3 else []
        if faits:
            F = np.stack(faits); o = np.cumsum([0] + larg)
            tris.append(F[:, :, :3])
            for n in range(len(attrs)):
                sorties[n].append(F[:, :, o[n + 1]:o[n + 2]])
    return np.concatenate(tris), [np.concatenate(s) for s in sorties]


def pose(ctx, couche, tri, uv, col, sty):
    """Ajoute des triangles coupés au bord. uv (n, 3, 2), col (n, 3, 3), sty (n,)."""
    if not len(tri):
        return
    st = np.broadcast_to(np.asarray(sty, float)[..., None, None] if np.ndim(sty) else np.full((1, 1, 1), float(sty)), (len(tri), 3, 1))
    t, (u, c, s) = coupe(np.asarray(tri, float), [np.asarray(uv, float), np.broadcast_to(np.asarray(col, float), (len(tri), 3, 3)), st], ctx.COTE)
    a = np.linalg.norm(np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]), axis=1)
    ok = a > 1e-5
    ctx.ajoute(couche, t[ok], col=c[ok], uv=u[ok], sty=np.round(s[ok, 0, 0]).astype(np.uint8))


def delaunay(poly):
    """Triangles (n, 3, 2) d'un polygone, sens trigonométrique."""
    if poly.is_empty:
        return np.zeros((0, 3, 2))
    g = [q for q in getattr(poly, "geoms", [poly]) if q.geom_type == "Polygon" and q.area > 1e-4]
    if not g:
        return np.zeros((0, 3, 2))
    t = shapely.get_parts(shapely.constrained_delaunay_triangles(np.array(g)))
    T = shapely.get_coordinates(t).reshape(-1, 4, 2)[:, :3]
    s = (T[:, 1, 0] - T[:, 0, 0]) * (T[:, 2, 1] - T[:, 0, 1]) - (T[:, 1, 1] - T[:, 0, 1]) * (T[:, 2, 0] - T[:, 0, 0])
    T[s < 0] = T[s < 0][:, ::-1]
    return T[np.abs(s) > 1e-5]


def leve(T, fz):
    """Donne une hauteur à des triangles plans avec fz(points (n, 2)) ; chaque sommet n'est calculé qu'une fois."""
    Q = np.round(T.reshape(-1, 2), 4)
    u, inv = np.unique(Q, axis=0, return_inverse=True)
    return np.dstack([T, fz(u)[inv].reshape(-1, 3)])


class Contour:
    """Distance rapide de nombreux points au contour d'un grand polygone (arbre de ses segments)."""

    def __init__(self, poly):
        L = segments(poly)
        self.arbre = shapely.STRtree(shapely.linestrings(L)) if len(L) else None

    def __call__(self, q):
        q = np.asarray(q, float).reshape(-1, 2)
        r = np.full(len(q), 1e3)
        if self.arbre is not None and len(q):
            u, inv = np.unique(np.round(q, 3), axis=0, return_inverse=True)
            (i, _), d = self.arbre.query_nearest(shapely.points(u), return_distance=True, all_matches=False)
            t = np.full(len(u), 1e3); t[i] = d
            r = t[inv.ravel()]
        return r

    def repere(self, q):
        """Pour chaque point : origine, direction et abscisse de départ du segment de contour le plus proche."""
        if not hasattr(self, "L"):
            c = shapely.get_coordinates(self.arbre.geometries).reshape(-1, 2, 2)
            lg = np.hypot(*(c[:, 1] - c[:, 0]).T); self.L = (c[:, 0], (c[:, 1] - c[:, 0]) / (lg[:, None] + 1e-9), np.r_[0, np.cumsum(lg)[:-1]])
        k = self.arbre.nearest(shapely.points(np.asarray(q, float).reshape(-1, 2)))
        return [a[k] for a in self.L]


# ---------------------------------------------------------------- chaussée

def teinte_enrobe(v):
    """Teinte 0..1 : 0 = enrobé neuf et sombre (grands axes), 1 = vieux et clair (petites routes). Stable le long d'une file."""
    base = {1: 0.22, 2: 0.3, 3: 0.36, 4: 0.44, 5: 0.52, 6: 0.6}[v.imp]
    return min(1.0, max(0.0, base + 0.1 * math.sin(len(v.num or v.nom) * 1.7 + sum(map(ord, (v.num or v.nom)[:12])) * 0.37)))


def bandes(ctx):
    """Bandes régulières : deux triangles par intervalle, marquage dans les attributs."""
    vo = ctx.voirie
    for niv in vo.bandes:
        for v, a, b in vo.bandes[niv]:
            dedans = vo.voies and (v.P[a:b + 1].min(0) < ctx.COTE + 12).all() and (v.P[a:b + 1].max(0) > -12).all()
            if not dedans:
                continue
            if v.esc:
                escalier(ctx, v, a, b)
                continue
            k, sty = mq.plan_bande(ctx, v, a, b)
            _bande(ctx, v, k, sty)


def _parking(ctx, Q):
    """Âge de l'enrobé du parking goudronné qui contient chaque point (decor_parkings), -1 ailleurs : un chemin y devient une allée goudronnée."""
    r = np.full(len(Q), -1.0)
    for q in getattr(ctx, "parkings", None) or ():
        if q["mat"] == 0:
            r[shapely.contains_xy(q["g"], *Q.T)] = q["age"]
    return r


def _bande(ctx, v, k, sty):
    P, N, hw, Z, dv, S = v.P[k], v.N[k], v.hw[k], v.Z[k], v.dv[k], v.S[k]
    G = np.column_stack([P + N * hw[:, None], Z + hw * dv]); D = np.column_stack([P - N * hw[:, None], Z - hw * dv])
    s0 = np.floor(S[:-1] / PERIODE) * PERIODE
    t = np.full(len(k) - 1, teinte_enrobe(v))
    if v.n == 5 and v.niv == 0:
        pk = _parking(ctx, (P[:-1] + P[1:]) / 2); t = np.where(pk < 0, t, pk); sty = np.where(pk < 0, sty, 0)
    sale = {sg: _genre_bord(ctx, v.niv, P + N * (sg * (hw + 0.35))[:, None]) for sg in (1, -1)}
    sg_ = -1.0 if v.sens < 0 else 1.0                           # latéral positif à gauche dans le sens de la circulation
    def attr(sg, i, base):
        return np.column_stack([sg_ * sg * hw[i], S[i] - base])
    i, j = np.arange(len(k) - 1), np.arange(1, len(k))
    uv = np.concatenate([np.stack([attr(-1, i, s0), attr(-1, j, s0), attr(1, j, s0)], 1), np.stack([attr(-1, i, s0), attr(1, j, s0), attr(1, i, s0)], 1)])
    c = lambda n, sg: np.column_stack([t, hw[n] / 20.0, sale[sg][n]])
    col = np.concatenate([np.stack([c(i, -1), c(j, -1), c(j, 1)], 1), np.stack([c(i, -1), c(j, 1), c(i, 1)], 1)])
    pose(ctx, "chaussee", quads(D[:-1], D[1:], G[1:], G[:-1]), uv, col, np.r_[sty, sty])


def escalier(ctx, v, a, b, h=0.16):
    """Rue en escalier : marches de 16 cm sur toute la largeur, limons de pierre et main courante. Les parties douces deviennent des pas d'âne."""
    from routes_ouvrages import GALVA, _poteaux, met, profil
    S = v.S[a:b + 1]
    if S[-1] - S[0] < 0.5:
        return
    s = np.r_[np.arange(S[0], S[-1], 0.08), S[-1]]
    lin = lambda f: np.interp(s, v.S, f)
    z = lin(v.Z); n = np.round((z - z[0]) / h).astype(int)
    c = np.r_[0, np.flatnonzero(np.diff(n)) + 1, len(s) - 1]     # débuts de marche
    P, N = np.column_stack([lin(v.P[:, 0]), lin(v.P[:, 1])]), np.column_stack([lin(v.N[:, 0]), lin(v.N[:, 1])])
    G, D = P + N * lin(v.hw)[:, None], P - N * lin(v.hw)[:, None]
    zm = z[0] + n * h
    i, j = c[:-1], c[1:]
    en = lambda q, k, zz: np.column_stack([q[k], zz])
    sol = quads(en(D, i, zm[i]), en(D, j, zm[i]), en(G, j, zm[i]), en(G, i, zm[i]))
    k = c[1:-1]; bas, haut = zm[k - 1], zm[k]
    face = quads(en(D, k, bas), en(G, k, bas), en(G, k, haut), en(D, k, haut))
    for tri, gris in ((sol, 0.5), (face, 0.36)):
        if len(tri):
            u = np.zeros((len(tri), 3, 2)); u[:, :, 0] = 2.0
            pose(ctx, "trottoir", tri, u, [gris] * 3, REV["beton"])
    m = np.unique(np.r_[a, v.st[(v.st > a) & (v.st < b)], b])
    for sg in (-1, 1):
        x = lambda e: sg * (v.hw[m] + e)
        met(ctx, profil(v, m, [(x(0.0), -0.35), (x(0.0), 0.2), (x(0.24), 0.2), (x(0.24), -0.5)]), [0.5, 0.48, 0.44], "pierre")
    raide = np.abs(np.gradient(v.Z[a:b + 1], S)).max() > 0.2 if b - a > 1 else False
    if raide:
        x = v.hw[m] + 0.12
        for e, z0, z1 in ((0.025, 0.98, 1.03),):
            met(ctx, profil(v, m, [(x - e, z0), (x - e, z1), (x + e, z1), (x + e, z0), (x - e, z0)]), GALVA * 0.5, "metal")
        met(ctx, _poteaux(v, np.arange(S[0] + 0.3, S[-1], 1.9), 1, 0.12, 0.1, 1.0, 0.045), GALVA * 0.5, "metal")


def _genre_bord(ctx, niv, Q):
    """Ce que touche la chaussée aux points Q, pris juste dehors : 0 encore de la chaussée, 1 trottoir ou rue pavée (caniveau), 0,5 terre."""
    vo = ctx.voirie; E = vo.E[niv]; shapely.prepare(E)
    r = np.where(shapely.contains_xy(E, *Q.T), 0.0, 0.5)
    if niv == 0:
        for g in (vo.trottoirs, vo.bords):
            shapely.prepare(g); r[(r > 0) & shapely.contains_xy(g, *Q.T)] = 1.0
        r[shapely.contains_xy(vo.esplanade, *Q.T)] = 0.0         # esplanade de péage : l'enrobé continue
        if getattr(ctx, "parkings", None):                       # parking goudronné au même niveau (decor_parkings) : pas de liseré de terre entre les deux
            r[(r > 0) & shapely.contains_xy(ctx.parkings_union, *Q.T)] = 0.0
    return r


def _bord_raccord(ctx, niv, T):
    """Distance au bord de la chaussée dans les triangles d'un carrefour, exacte le long du bord : le caniveau y suit l'arrondi. Renvoie (n, 3) et le genre (n,)."""
    vo = ctx.voirie; bord = vo.contour if niv == 0 else Contour(vo.E[niv])
    sur = bord(T.reshape(-1, 2)).reshape(-1, 3) < 0.12
    d, genre = np.full((len(T), 3), 9.0), np.zeros(len(T))
    A, B = T, np.roll(T, -1, 1); lg = np.hypot(*(B - A).transpose(2, 0, 1))
    arete = sur & np.roll(sur, -1, 1)
    arete[arete] = bord((A[arete] + B[arete]) / 2) < 0.12
    k = np.flatnonzero(arete.any(1))
    if len(k):                                                  # une arête sur le bord : distance à sa droite
        j = np.where(arete[k], lg[k], -1).argmax(1); a = A[k, j]; t = (B[k, j] - a) / (lg[k, j][:, None] + 1e-9)
        w = T[k] - a[:, None]; d[k] = np.abs(t[:, None, 0] * w[:, :, 1] - t[:, None, 1] * w[:, :, 0])
        genre[k] = _genre_bord(ctx, niv, (a + B[k, j]) / 2 + np.column_stack([t[:, 1], -t[:, 0]]) * 0.3)
    k = np.flatnonzero(~arete.any(1) & (sur.sum(1) == 1))
    if len(k):                                                  # un seul sommet sur le bord : distance à ce sommet
        p = T[k, sur[k].argmax(1)]; d[k] = np.hypot(*(T[k] - p[:, None]).transpose(2, 0, 1))
        u = p - T[k].mean(1); genre[k] = _genre_bord(ctx, niv, p + u / (np.hypot(*u.T)[:, None] + 1e-9) * 0.3)
    return d, genre


def raccords(ctx):
    """Carrefours, débouchés et congés."""
    vo = ctx.voirie
    for niv, R in vo.R.items():
        T = delaunay(R.simplify(0.02).buffer(0.035, join_style="mitre", mitre_limit=2.0))    # 3 cm sous les bandes voisines : aucun jour aux jonctions
        if not len(T):
            continue
        t3 = leve(T, lambda q: vo.haut[niv].z(q, 9.0, 0.0))
        c = T.mean(1)
        i, q, e, _, _, _ = vo.haut[niv].proches(c, 6.0)
        o = np.lexsort((q, e, i)); pr = o[np.r_[True, np.diff(i[o]) != 0]] if len(o) else o
        qui = np.full(len(T), -1); qui[i[pr]] = q[pr]
        voies = vo.haut[niv].voies
        te = np.array([teinte_enrobe(voies[k]) if k >= 0 else 0.5 for k in qui])
        st = np.array([mq.revetement(ctx, voies[k]) if k >= 0 else 0 for k in qui])
        ch = np.flatnonzero([k >= 0 and voies[k].n == 5 for k in qui]) if niv == 0 else []
        if len(ch):
            pk = _parking(ctx, c[ch]); te[ch], st[ch] = np.where(pk < 0, te[ch], pk), np.where(pk < 0, st[ch], 0)
        d, genre = _bord_raccord(ctx, niv, T)
        col = np.repeat(np.column_stack([te, np.ones(len(T)), genre])[:, None], 3, 1)
        pose(ctx, "chaussee", t3, np.dstack([d, np.zeros_like(d)]), col, st)


# ---------------------------------------------------------------- trottoirs, bords, îlots, accotements

def _murets(ctx, couche, L, z0, z1, sty, col, sens=1):
    """Faces verticales le long de segments L (n, 2, 2), du bas z0 au haut z1 (n, 2). La face regarde à droite du segment (sens = 1)."""
    if not len(L):
        return
    a0, b0 = np.column_stack([L[:, 0], z0[:, 0]]), np.column_stack([L[:, 1], z0[:, 1]])
    a1, b1 = np.column_stack([L[:, 0], z1[:, 0]]), np.column_stack([L[:, 1], z1[:, 1]])
    if sens < 0:
        a0, b0, a1, b1 = b0, a0, b1, a1
    d = np.hypot(*(L[:, 1] - L[:, 0]).T); n = len(L)
    h = lambda z: z
    ua0, ub0 = np.column_stack([np.zeros(n), a0[:, 2] - a1[:, 2]]), np.column_stack([d, b0[:, 2] - b1[:, 2]])
    ua1, ub1 = np.column_stack([np.zeros(n), np.zeros(n)]), np.column_stack([d, np.zeros(n)])
    uv = np.concatenate([np.stack([ua0, ub0, ub1], 1), np.stack([ua0, ub1, ua1], 1)])
    pose(ctx, couche, quads(a0, b0, b1, a1), uv, col, sty)


def segments(poly, pas=None):
    """Segments (n, 2, 2) du contour d'un polygone, intérieur à gauche."""
    out = []
    for q in getattr(poly, "geoms", [poly]):
        if q.geom_type != "Polygon" or q.is_empty:
            continue
        q = shapely.geometry.polygon.orient(q, 1.0)
        for r in [q.exterior, *q.interiors]:
            c = shapely.get_coordinates(shapely.segmentize(r, pas) if pas else r)
            out.append(np.stack([c[:-1], c[1:]], 1))
    return np.concatenate(out) if out else np.zeros((0, 2, 2))


def _sur(L, contour, tol=0.12):
    """Segments dont le milieu et les bouts sont à moins de tol d'un contour."""
    if not len(L):
        return np.zeros(0, bool)
    d = contour
    return (d(L.mean(1)) < tol) & (d(L[:, 0]) < tol + 0.15) & (d(L[:, 1]) < tol + 0.15)


def _sol_bas(ctx, Q, marge=0.15):
    return ctx.z(np.clip(Q, 0, ctx.COTE)) - marge


def _terre(c):
    """Couleur de la photo, telle quelle : le jeu lui applique la même correction qu'au relief (routes.js, style 8), les bas-côtés se fondent alors dans le terrain."""
    return np.clip(c, 0, 0.9)


def _contre_bati(ctx, L, marge=0.45):
    """Segments collés à un bâtiment sur toute leur longueur : ce qui est derrière ne se voit pas."""
    if not hasattr(ctx, "_arbre_bati"):
        b = [shapely.force_2d(g) for g, _ in ctx.couche("batiment")]; ctx._arbre_bati = shapely.STRtree(b) if b else None
    r = np.ones(len(L), bool)
    for f in (0.08, 0.5, 0.92):
        k = np.flatnonzero(r)
        if ctx._arbre_bati is None or not len(k):
            return np.zeros(len(L), bool)
        i, _ = ctx._arbre_bati.query(shapely.points(L[k, 0] * (1 - f) + L[k, 1] * f), predicate="dwithin", distance=marge)
        m = np.zeros(len(k), bool); m[i] = True; r[k[~m]] = False
    return r


def _teintes(ctx, M):
    """Couleur de la photo aérienne en chaque point (n, 2) : (n, 3, 3) après duplication pour deux triangles par point."""
    c = _terre(np.array([ctx.teinte(min(max(x, 0), ctx.COTE - 1), min(max(y, 0), ctx.COTE - 1), 3) for x, y in M]).reshape(-1, 3))
    return np.repeat(np.concatenate([c, c])[:, None], 3, 1)


def _uv_dessus(vo, T, d):
    """(distance au bord, abscisse le long du bord) des sommets de triangles plans, dans le repère du bord le plus proche de leur centre."""
    o, t, s0 = vo.contour.repere(T.mean(1))
    s = s0[:, None] + ((T - o[:, None]) * t[:, None]).sum(2)
    return np.dstack([d, s - np.floor(s[:, :1] / 240.0) * 240.0])


def _decoupes(ctx, poly, fins):
    """Morceaux d'un trottoir aux endroits où il s'abaisse : bateaux des passages piétons, bouts en pente."""
    zones = list(mq.boites_bateaux(ctx) or ())
    if fins:
        pente = shapely.union_all([LineString(f).buffer(FIN, cap_style="flat") for f in fins])
        zones = [shapely.union_all([z, pente]) if i == len(zones) - 1 else z for i, z in enumerate(zones)] or [pente]
    zones = [z for z in zones if z.intersects(poly)]
    pieces, dedans = [], None
    for z in zones:
        pieces.append(poly.intersection(z) if dedans is None else poly.intersection(z).difference(dedans)); dedans = z
    return pieces + [poly.difference(dedans)] if zones else [poly]


def _plateforme(ctx, poly, dz, sty_haut, pente=0.02, jupe=True, fondu=0.0, fins=()):
    """Trottoir ou îlot : face de bordure côté chaussée, dessus en légère pente (la pierre de bordure est dessinée par le jeu
    d'après la distance à la chaussée), raccord au terrain ailleurs. `fondu` : largeur sur laquelle le dessus rejoint le terrain ;
    `fins` : bouts en travers, où le trottoir descend jusqu'à la rue ; `sty_haut` : un style, ou une fonction des centres de triangles."""
    vo = ctx.voirie
    if poly.is_empty:
        return
    zr = lambda q: vo.haut[0].z(q, 7.0, 0.0)
    bouts = shapely.STRtree([LineString(f) for f in fins]) if fins else None

    def dz_(q):
        r = mq.abaisse(ctx, q)
        if bouts is not None and len(q):
            (i, _), e = bouts.query_nearest(shapely.points(q), max_distance=FIN, return_distance=True, all_matches=False)
            r[i] = np.minimum(r[i], 0.1 + 0.9 * e / FIN)
        return dz * r
    dist = vo.contour

    def dessus(q):
        z = zr(q) + dz_(q) + pente * np.minimum(dist(q), 3.0)
        return z if not fondu else z + (_sol_bas(ctx, q, 0.04) - z) * np.clip((dist(q) - 0.3) / fondu, 0, 1)

    pieces = _decoupes(ctx, poly, fins)
    for g in pieces:
        T = delaunay(g)
        if len(T):
            d = dist(T.reshape(-1, 2)).reshape(-1, 3)
            plat = d.max(1) < 0.1                               # triangle dont les trois sommets touchent la bordure
            if plat.any():
                d[plat] = dist(T[plat].mean(1))[:, None]
            sty = sty_haut(T.mean(1)) if callable(sty_haut) else sty_haut
            col = _teintes(ctx, T.mean(1))[:len(T)] if np.isscalar(sty) and sty == REV["accotement"] else [0.5, 0.5, 0.5]      # terre-plein de terre et d'herbe sèche : couleur de la photo
            pose(ctx, "trottoir", leve(T, dessus), _uv_dessus(vo, T, d), col, sty)
    L = np.concatenate([segments(g, 14.0) for g in pieces])
    if len(pieces) > 1:                                         # les coupes intérieures ne font pas de mur
        L = L[Contour(poly)(L.mean(1)) < 0.02]
    face = _sur(L, vo.contour)
    A, B = L[face], L[~face]
    if len(A):
        q = A.reshape(-1, 2); z = zr(q)
        _murets(ctx, "bordure", A, (z - 0.03).reshape(-1, 2), (z + dz_(q)).reshape(-1, 2), REV["bordure"], [0.42, 0.42, 0.42])
    if len(B) and jupe:
        _derriere(ctx, B[~_contre_bati(ctx, B)], dessus, fondu)


def _derriere(ctx, B, dessus, fondu):
    """Bord arrière d'un trottoir : petite face de pierre sur une rue pavée, talus d'herbe vers un terrain libre, mur ailleurs, garde-corps au-dessus d'un vide."""
    if not len(B):
        return
    vo = ctx.voirie; q = B.reshape(-1, 2); z = dessus(q).reshape(-1, 2)
    bas = np.minimum(_sol_bas(ctx, q).reshape(-1, 2), z - 0.02)
    m, d = B.mean(1), B[:, 1] - B[:, 0]; n = np.column_stack([d[:, 1], -d[:, 0]]) / (np.hypot(*d.T)[:, None] + 1e-9)
    rue = shapely.contains_xy(vo.bords, *(m + n * 0.08).T) if not vo.bords.is_empty else np.zeros(len(B), bool)      # face au ras de la rue : en pierre
    fait = talus(ctx, B, z, 0.05, pas=(0.8, 1.6, 3.2, 5.0)) if not fondu else np.zeros(len(B), bool)
    fait &= ~rue
    vide = (z - bas).max(1); grand = vide > 1.0
    for k, sty, col in ((rue, REV["bordure"], [0.42] * 3), (~rue & ~fait & ~grand, REV["beton"], [0.46, 0.45, 0.43]), (~rue & ~fait & grand, REV["pierre"], [0.5, 0.47, 0.42])):
        if k.any():
            _murets(ctx, "bordure", B[k], bas[k], z[k], sty, col)
    k = ~rue & ~fait & (vide > 1.2)
    if k.any():
        parapet(ctx, B[k], z[k])


def parapet(ctx, L, z, haut=0.62, ep=0.28):
    """Muret de pierre au bord du vide (segments L, vide à droite) : il se voit, et il arrête la voiture. Jamais en travers d'une chaussée : au raccord
    d'une route et d'un pont, le bord de l'une est au milieu de l'autre."""
    L, z = roulable.segments_libres(ctx, np.asarray(L, float), np.asarray(z, float), -0.1, haut)
    d = L[:, 1] - L[:, 0]; lg = np.hypot(*d.T); k = lg > 0.3; L, z, d, lg = L[k], z[k], d[k], lg[k]
    if not len(L):
        return
    n = np.column_stack([d[:, 1], -d[:, 0]]) / lg[:, None]
    p = lambda i, e, h: np.column_stack([L[:, i] + n * e, z[:, i] + h])
    for (e0, h0), (e1, h1) in (((-ep, -0.1), (-ep, haut)), ((-ep, haut), (0.02, haut)), ((0.02, haut), (0.02, -0.4))):
        pose(ctx, "ouvrage", quads(p(0, e0, h0), p(1, e0, h0), p(1, e1, h1), p(0, e1, h1)), np.zeros((2 * len(L), 3, 2)), [0.5, 0.48, 0.44], REV["pierre"])
    roulable.obstacle(ctx, [LineString(q).buffer(0.5, cap_style="flat") for q in L + n[:, None] * 0.2])


def _coeur_de_ville(ctx):
    """Autour des mairies et des églises, les trottoirs sont dallés. Renvoie une fonction des centres de triangles vers un style."""
    c = [np.array(shapely.force_2d(g).centroid.coords[0]) for g, p in ctx.couche("zone_d_activite_ou_d_interet", commun=True) if p.get("nature") in ("Mairie", "Hôtel de ville")]
    P = np.array(c).reshape(-1, 2)

    def style(M):
        pres = (np.hypot(*(M[:, None] - P[None]).transpose(2, 0, 1)) < 140).any(1) if len(P) else np.zeros(len(M), bool)
        return np.where(pres, REV["dalles"], REV["trottoir"])
    return style


def trottoirs(ctx):
    vo = ctx.voirie
    vo.centre = _coeur_de_ville(ctx)
    _plateforme(ctx, vo.trottoirs, H_TROTTOIR, vo.centre, fins=vo.fins)
    # ruelles et restes étroits le long des murs : au niveau de la rue, pavés au coeur du village
    if not vo.bords.is_empty:
        T = delaunay(vo.bords)
        zr = lambda q: vo.haut[0].z(q, 7.0, 0.0)
        d = vo.contour(T.reshape(-1, 2)).reshape(-1, 3)
        pose(ctx, "trottoir", leve(T, lambda q: zr(q) - 0.008), _uv_dessus(vo, T, d), [0.5, 0.5, 0.5], np.where(vo.centre(T.mean(1)) == REV["dalles"], REV["paves"], REV["bord"]))
        L = segments(vo.bords, 12.0); L = L[~_sur(L, vo.contour)]
        L = L[~_contre_bati(ctx, L) & ~_sur(L, Contour(vo.trottoirs), 0.05)]
        if len(L):
            q = L.reshape(-1, 2); z = (zr(q) - 0.008).reshape(-1, 2); bas = np.minimum(_sol_bas(ctx, q).reshape(-1, 2), z - 0.02)
            fait = talus(ctx, L, z, 0.05, pas=(0.8, 1.6, 3.2, 5.0)); vide = (z - bas).max(1)
            if (~fait).any():
                _murets(ctx, "bordure", L[~fait], bas[~fait], z[~fait], REV["beton"], [0.45] * 3)
            k = ~fait & (vide > 1.2)
            if k.any():
                parapet(ctx, L[k], z[k])


def _dessus_ilot(ctx, p):
    """Ce qui pousse sur un terre-plein, d'après la photo : gazon s'il est vraiment vert, gravier ou sable s'il est clair, sinon le sol sec des bas-côtés."""
    a, b, c, d = p.bounds
    q = np.random.default_rng(int(p.area * 10) & 0xFFFF).uniform((a, b), (c, d), (160, 2))
    q = np.clip(q[shapely.contains_xy(p, *q.T)][:40], 0, ctx.COTE - 1)
    if not len(q):
        return REV["herbe"]
    r, v, u = np.median([ctx.teinte(x, y, 1) for x, y in q], 0)
    if v - (r + u) / 2 > 0.032:
        return REV["herbe"]
    return REV["gravier"] if r + v + u > 1.62 else REV["accotement"]


def _sol_ilot(ctx, p):
    """Milieu d'un rond-point, d'après la photo : (style, couleur). De l'herbe seulement si le sol est vraiment vert ; sinon le sol du pays, terre, sable ou herbe sèche, d'une seule teinte : la médiane de ce que l'on voit
    du sol, sans les arbres (le laser donne leur hauteur), les massifs ni les ombres. Tout sous les arbres : la même terre que les bas-côtés."""
    coeur = p.buffer(-1.0)                                      # sans la bordure claire, qui déborde sur les pixels voisins
    q = coeur if coeur.area > 12 else p; a, b, c, d = q.bounds
    X, Y = (g.ravel() for g in np.meshgrid(np.arange(a + 0.5, c, 1.0), np.arange(b + 0.5, d, 1.0))); k = shapely.contains_xy(q, X, Y)
    if k.sum() < 4:
        return REV["accotement"], TERRE_ILOT
    X, Y = X[k], Y[k]; m = 150; r, s = np.clip((ctx.COTE + m - Y).astype(int), 0, ctx.photo.shape[0] - 1), np.clip((X + m).astype(int), 0, ctx.photo.shape[1] - 1)
    C = ctx.photo[r, s] / 255.0; h = ctx.mnh[np.clip(((ctx.COTE + m - Y) * 2).astype(int), 0, ctx.mnh.shape[0] - 1), np.clip(((X + m) * 2).astype(int), 0, ctx.mnh.shape[1] - 1)]
    vert = (C[:, 1] - (C[:, 0] + C[:, 2]) / 2 > 0.022) & (C[:, 1] > C[:, 0] - 0.01); bas = h < 1.2      # une herbe jaunie ou du sable, plus rouges que verts, sont du sol nu
    clair, chaud = C.mean(1), C[:, 0] - C[:, 2]                 # la terre est plus rouge que bleue ; un gris froid est une ombre (un blanc froid, du béton peint), un gris neutre et sombre l'enrobé de l'anneau
    nuit = (clair < 0.27) | ((chaud < -0.008) & (clair < 0.7)) | ((chaud < 0.03) & (clair < 0.62))
    pelouse = vert & bas & ~nuit; nu = bas & ~vert & ~nuit
    if pelouse.sum() > 0.5 * len(C) and pelouse.sum() > nu.sum():
        return REV["herbe"], [0.5, 0.5, 0.5]
    if nu.sum() < max(3, 0.08 * len(C)):
        return REV["accotement"], TERRE_ILOT
    t = np.median(C[nu], 0)
    return REV["accotement"], [float(v) for v in t * min(1.0, 0.9 / t.max())]


def ilots(ctx):
    """Îlots de carrefour, terre-pleins et centres de giratoires."""
    vo = ctx.voirie
    for q in vo.ilots:
        p = q["poly"]
        if q["genre"] == "separateur":
            continue                                            # voies rapides : voir routes_ouvrages (muret béton, enrobé)
        if q["genre"] == "giratoire":
            _giratoire(ctx, q)
        elif q.get("ras"):
            _plateforme(ctx, p, 0.03, REV["beton"], jupe=False)
        elif q["plein"]:
            dessus = _dessus_ilot(ctx, p) if p.area > 45 else REV["paves"]
            _plateforme(ctx, p, 0.16, dessus, jupe=False)
        else:
            coeur = p.buffer(-1.6)
            _plateforme(ctx, p.difference(coeur), 0.15, _dessus_ilot(ctx, p), jupe=False, fondu=1.25)


def _giratoire(ctx, q):
    """Îlot central : bordure, couronne de béton franchissable, butte de terre, de sable ou d'herbe comme sur la photo."""
    p, g = q["poly"], q["g"]
    if not q["plein"]:
        _plateforme(ctx, p.difference(p.buffer(-3.0)), 0.16, _sol_ilot(ctx, p)[0], jupe=False, fondu=2.5)
        return
    r = math.sqrt(p.area / math.pi)
    couronne = 1.3 if r > 5 else 0.7
    vert = p.buffer(-couronne, quad_segs=8)
    _plateforme(ctx, p.difference(vert), 0.13, REV["beton"], jupe=False)
    if vert.is_empty:
        return
    sty, teinte = _sol_ilot(ctx, vert)
    # nature du sol en dessous, où le jeu prend le grain : jardin ; gravier, stabilisé ou béton (clair et presque gris) ; terre nue
    q["sol"] = 15 if sty == REV["herbe"] else 9 if sum(teinte) > 1.98 and teinte[0] - teinte[2] < 0.13 else 2
    # plan moyen de l'anneau, puis butte arrondie
    c = g["c"]; b = np.array(p.exterior.coords)[:-1, :2]
    z = ctx.voirie.haut[0].z(b, 7.0, 0.0)
    A = np.column_stack([b - c, np.ones(len(b))]); s = np.linalg.lstsq(A, z, rcond=None)[0]
    haut = min(1.3, 0.09 * r)
    q["z"], q["butte"] = float(s[2]), haut
    rv = max(0.5, r - couronne)
    def fz(m):
        d = Contour(vert)(m)
        x = np.clip(d / (0.75 * rv), 0, 1)
        return (m - c) @ s[:2] + s[2] + 0.16 + 0.02 * couronne + haut * x * x * (3 - 2 * x)
    ring = [vert.buffer(-e, quad_segs=6) for e in (0.0, 0.18 * rv, 0.4 * rv, 0.72 * rv)] + [Polygon()]
    for a, b_ in zip(ring[:-1], ring[1:]):
        T = delaunay(a.difference(b_))
        if len(T):
            d = np.full((len(T), 3), 3.0)
            pose(ctx, "trottoir", leve(T, fz), np.dstack([d, np.zeros_like(d)]), teinte, sty)


def _jupes(ctx):
    """Bord de chaussée sans trottoir ni accotement (mur ou propriété au ras de la rue) : petite face verticale."""
    vo = ctx.voirie
    L = segments(vo.contour0, 12.0)[:, ::-1]                    # la face regarde vers l'extérieur
    m = L.mean(1); d = L[:, 1] - L[:, 0]; n = np.column_stack([-d[:, 1], d[:, 0]]) / (np.hypot(*d.T)[:, None] + 1e-9)
    garni = shapely.union_all([vo.trottoirs, vo.bords, vo.accotements] + [vo.E[k] for k in vo.E if k > 0] + [q["poly"] for q in vo.ilots])
    shapely.prepare(garni)
    L = L[~shapely.contains_xy(garni, *(m + n * 0.12).T) & (((m > -5) & (m < ctx.COTE + 5)).all(1))]
    L = L[~_contre_bati(ctx, L)]
    if len(L):
        q = L.reshape(-1, 2); z = (vo.haut[0].z(q, 6.0, 0.0) - 0.004).reshape(-1, 2); bas = np.minimum(_sol_bas(ctx, q).reshape(-1, 2), z - 0.12)
        fait = talus(ctx, L[:, ::-1], z[:, ::-1], 0.05, pas=(0.8, 1.6, 3.2, 5.0)); vide = (z - bas).max(1); grand = vide > 1.0
        for k, sty in ((~fait & ~grand, REV["bord"]), (~fait & grand, REV["pierre"])):
            if k.any():
                _murets(ctx, "bordure", L[k], bas[k], z[k], sty, [0.45] * 3)
        k = ~fait & (vide > 1.4)
        if k.any():
            parapet(ctx, L[k][:, ::-1], z[k][:, ::-1], ep=0.05)


def cour(ctx, M):
    """Vrai aux points M (n, 2) où le sol est du goudron ou du béton : une cour, une aire, un parking. La terre et l'herbe d'un bas-côté n'y ont pas leur place."""
    import nature_sol_dur as N
    return np.isin(lis(ctx, N.lecture(ctx).k, M[:, 0], M[:, 1], 2.0, 0), (N.BIT, N.CLA))


def accotements(ctx):
    """Accotement de grave et d'herbe entre l'enrobé et le terrain ; mur de soutènement là où le terrain tombe."""
    vo = ctx.voirie
    _jupes(ctx)
    A = vo.accotements
    if A.is_empty:
        return
    A = shapely.segmentize(A, 9.0)
    zr = lambda q: vo.haut[0].z(q, 6.0, 0.0)
    dist = vo.contour
    def fz(q):
        d = np.clip(dist(q) / 1.3, 0, 1); r = zr(q)
        sol = _sol_bas(ctx, q, 0.05)
        return np.where(d < 0.02, r - 0.012, np.maximum(np.minimum(sol, r - 0.03 - 0.1 * d), r - 0.12 - 0.16 * d))
    T = delaunay(A)
    d = dist(T.reshape(-1, 2)).reshape(-1, 3)
    c = np.array([ctx.teinte(min(max(x, 0), ctx.COTE), min(max(y, 0), ctx.COTE), 3) for x, y in T.mean(1)]); c = _terre(c)
    m = T.mean(1); o, t, _ = dist.repere(m); w = m - o; w -= (w * t).sum(1)[:, None] * t; w /= np.hypot(*w.T)[:, None] + 1e-6
    dur = cour(ctx, m + w * 2.6)                                # devant une cour goudronnée, la rue et la cour se touchent
    pose(ctx, "trottoir", leve(T, fz), np.dstack([d, np.zeros_like(d)]), np.repeat(c[:, None], 3, 1), np.where(dur, REV["bord"], REV["accotement"]))
    L = segments(A); L = L[~_sur(L, vo.contour)]
    q = L.reshape(-1, 2); z = fz(q).reshape(-1, 2); sol = _sol_bas(ctx, q, 0.0).reshape(-1, 2)
    vide = (z - sol).max(1)
    fait = talus(ctx, L, z)
    mur, haut = (vide > 0.04) & ~fait, vide > 0.9
    for m, sty, c in ((mur & ~haut, REV["accotement"], None), (mur & haut, REV["pierre"], [0.5, 0.47, 0.42])):
        if m.any():
            _murets(ctx, "bordure", L[m], np.minimum(sol[m] - 0.5, z[m] - 0.02), z[m], sty, c or _teintes(ctx, L[m].mean(1)))
    k = mur & (vide > 1.4)
    if k.any():
        parapet(ctx, L[k], z[k])


def talus(ctx, L, z, mini=0.35, plus_loin=7.0, pas=(1.6, 3.2, 5.0)):
    """Pentes d'herbe ou de roche entre le bord de la plateforme (segments L, extérieur à droite, hauteurs z) et le terrain, en remblai comme en déblai :
    elles cachent les marches de la grille de 5 m. Renvoie les segments traités ; les autres gardent un petit mur."""
    vo = ctx.voirie
    Q = L.reshape(-1, 2); d = L[:, 1] - L[:, 0]
    n = np.repeat(np.column_stack([d[:, 1], -d[:, 0]]) / (np.hypot(*d.T)[:, None] + 1e-9), 2, 0)
    u, prem, inv = np.unique(np.round(Q, 2), axis=0, return_index=True, return_inverse=True); inv = inv.ravel()
    nu = np.zeros((len(u), 2)); np.add.at(nu, inv, n); nu /= np.hypot(*nu.T)[:, None] + 1e-9
    zu = z.reshape(-1)[prem]
    if not hasattr(vo, "_occupe"):
        vo._occupe = shapely.union_all([vo.E0, vo.trottoirs, vo.bords, vo.plateforme] + [i["poly"] for i in vo.ilots] + [q["S"] for q in getattr(ctx, "parkings", None) or ()]); vo._pres = Contour(vo._occupe); shapely.prepare(vo._occupe)
    bout, zb, fini = np.zeros(len(u)), zu.copy(), np.zeros(len(u), bool)
    for off in (*pas, plus_loin):
        p = u + nu * off
        libre = ~shapely.contains_xy(vo._occupe, *p.T) & (vo._pres(p) > min(1.2, off * 0.7))
        zt = ctx.z(np.clip(p, 0, ctx.COTE)); m = libre & ~fini
        bout[m], zb[m] = off, zt[m]
        fini |= ~libre | (np.abs(zt - zu) < 0.75 * off)
    bute = np.zeros(len(u))                                     # une autre rue passe juste en contrebas : le perré descend jusqu'à son bord
    for off in np.arange(0.4, plus_loin, 0.3):
        dans = (bute == 0) & shapely.contains_xy(vo._occupe, *(u + nu * off).T); bute[dans] = off - 0.15
    k = np.flatnonzero(bute > 0.5)
    if len(k):
        zp = vo.haut[0].z(u[k] + nu[k] * (bute[k] + 0.2)[:, None], 6.0, 1e9); m = zu[k] - zp > np.maximum(0.75 * bute[k], 0.8)
        bout[k[m]], zb[k[m]] = bute[k[m]], zp[m] + 0.08
    dz = zb - zu
    ok = (bout > 0) & (np.abs(dz) > mini)
    seg = inv.reshape(-1, 2); fait = ok[seg].any(1) & (bout[seg] > 0).all(1)
    pied = u + nu * bout[:, None]
    marge = np.where(bute[seg].max(1) > 0.5, 0.8, 0.12)          # un perré peut mordre un peu sur le trottoir d'en bas
    for f in (0.25, 0.5, 0.75):                                 # un pan de talus ne passe jamais par-dessus une chaussée ou un trottoir
        for g in (0.5, 1.0):
            m = (u[seg[:, 0]] * (1 - g) + pied[seg[:, 0]] * g) * (1 - f) + (u[seg[:, 1]] * (1 - g) + pied[seg[:, 1]] * g) * f
            fait &= ~(shapely.contains_xy(vo._occupe, *m.T) & (vo._pres(m) > marge))
    if not fait.any():
        return fait
    s = seg[fait]
    haut, bas = np.column_stack([u, zu]), np.column_stack([pied, zb + np.where(dz > 0, 0.03, -0.12)])
    pente = np.abs(dz[s]).max(1) / np.maximum(bout[s].min(1), 0.1)
    tri = quads(haut[s[:, 0]], bas[s[:, 0]], bas[s[:, 1]], haut[s[:, 1]])
    c = _teintes(ctx, np.clip((bas[s[:, 0], :2] + bas[s[:, 1], :2]) / 2, 0, ctx.COTE - 1))
    uv = np.zeros((len(tri), 3, 2)); uv[:, :, 0] = np.where(np.abs(tri[:, :, 2] - np.concatenate([haut[s[:, 0], 2]] * 2)[:, None]) < 0.02, 1.3, 3.5)
    petit = bout[s].max(1) < 1.0; petit = np.r_[petit, petit]    # simple raccord d'herbe : disparaît au loin avec les bordures
    dur = np.tile(cour(ctx, (pied[s[:, 0]] + pied[s[:, 1]]) / 2 + (nu[s[:, 0]] + nu[s[:, 1]]) / 2), 2)
    sty = np.where(np.r_[pente, pente] > 1.35, REV["pierre"], np.where(dur, REV["bord"], REV["accotement"]))
    tri, k, b = roulable.ajoure(ctx, tri)                       # un tunnel ou un passage sous la voie : le talus s'ouvre à la largeur de la chaussée
    petit, sty, c, uv = petit[k], sty[k], c[k], np.einsum("nij,njk->nik", b, uv[k])
    for couche, k in (("bordure", petit), ("trottoir", ~petit)):
        if k.any():
            pose(ctx, couche, tri[k], uv[k], c[k], sty[k])
    return fait


# ---------------------------------------------------------------- export

def exporte(ctx):
    """Routes du JSON : axe coupé au bord du bloc, hauteur exacte de la surface, dévers en millièmes."""
    vo, C = ctx.voirie, ctx.COTE
    res = []
    ctx.meta["escaliers"] = []                                  # rues en escalier : ni voiture, ni pilote automatique
    for v in vo.voies:
        if v.n > 5:
            if v.esc and ctx.dedans(*v.P[len(v.P) // 2]):
                ctx.meta["escaliers"].append(dict(p=np.round(np.column_stack([v.P, v.Z])[v.st], 2).ravel().tolist(), nom=v.nom, a=v.a, b=v.b))
            continue
        Q = np.column_stack([v.P, v.Z, v.dv, v.S])[v.st]
        for m in _coupe_ligne(Q, C):
            if m[-1, 4] - m[0, 4] < 0.3:
                continue
            r = dict(p=np.round(m[:, :3], 2).ravel().tolist(), l=round(2 * float(np.median(v.hw)), 2), n=v.n, s=v.sens, nom=v.nom, num=v.num, niv=v.niv, imp=v.imp,
                     urb=v.urb, v=mq.vitesse(ctx, v), vo=v.vo, a=v.a, b=v.b)
            if v.n == 2:
                r["vo"] = int(np.clip((r["l"] - 1.7) / 3.5, 1, v.vo or 2))
            d = np.round(m[:, 3] * 1000).astype(int)
            if np.abs(d).max() > 2:
                r["dv"] = d.tolist()
            res.append(r)
    ctx.meta["routes"] = res
    ctx.meta["giratoires"] = [dict(x=round(float(g["c"][0]), 2), y=round(float(g["c"][1]), 2), r=round(g["r"] - g["l"] / 2, 2), z=round(next((q["z"] + q["butte"] for q in vo.ilots if q.get("g") is g and "z" in q), 0.0), 2))
                              for g in ctx.reseau.giratoires if ctx.dedans(*g["c"])]


def _coupe_ligne(Q, C):
    """Morceaux d'une ligne (n, k) situés dans le carré [0, C]², avec points exacts sur le bord."""
    out, cour = [], []
    for a, b in zip(Q[:-1], Q[1:]):
        t0, t1 = 0.0, 1.0
        for k in (0, 1):
            d = b[k] - a[k]
            if abs(d) < 1e-12:
                if a[k] < 0 or a[k] > C:
                    t0, t1 = 1.0, 0.0
                continue
            u, w = sorted(((0 - a[k]) / d, (C - a[k]) / d))
            t0, t1 = max(t0, u), min(t1, w)
        if t0 >= t1:
            if cour:
                out.append(np.array(cour)); cour = []
            continue
        p, q = a + (b - a) * t0, a + (b - a) * t1
        if not cour:
            cour = [p]
        elif t0 > 0:
            out.append(np.array(cour)); cour = [p]
        cour.append(q)
        if t1 < 1:
            out.append(np.array(cour)); cour = []
    if cour:
        out.append(np.array(cour))
    return [m for m in out if len(m) > 1]
