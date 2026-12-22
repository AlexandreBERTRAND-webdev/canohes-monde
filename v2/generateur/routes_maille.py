"""Maillage de la voirie : bandes, raccords, trottoirs, bordures, îlots, accotements. Coupe exacte au bord du bloc.

Attributs de la couche `chaussee` (lus par v2/jeu/src/rendu/routes.js)
- uv = (latéral en m, positif à gauche ; abscisse modulo 52 m, période commune à tous les traits français) ;
- col = (teinte de l'enrobé, demi-largeur / 20, traces de roulement) ;
- sty = marquage et revêtement, voir `routes_marquage`.
Attributs de la couche `trottoir` : uv = (distance au bord de la chaussée, hauteur ou longueur), sty = REV[...]."""
import math
import numpy as np
import shapely
from shapely.geometry import LineString, Point, Polygon
from contexte import quads
import routes_marquage as mq

PERIODE = 52.0
REV = dict(bordure=0, trottoir=1, paves=2, herbe=3, gravier=4, terre=5, beton=6, bord=7, accotement=8, pierre=9)
H_TROTTOIR = 0.14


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
            k, sty = mq.plan_bande(ctx, v, a, b)
            _bande(ctx, v, k, sty)


def _bande(ctx, v, k, sty):
    P, N, hw, Z, dv, S = v.P[k], v.N[k], v.hw[k], v.Z[k], v.dv[k], v.S[k]
    G = np.column_stack([P + N * hw[:, None], Z + hw * dv]); D = np.column_stack([P - N * hw[:, None], Z - hw * dv])
    s0 = np.floor(S[:-1] / PERIODE) * PERIODE
    t = teinte_enrobe(v)
    E = ctx.voirie.E[v.niv]; shapely.prepare(E)                 # un bord n'est sali que s'il est vraiment au bord de la chaussée
    libre = lambda sg: 1.0 - shapely.contains_xy(E, *(P + N * (sg * (hw + 0.35))[:, None]).T)
    sale = {1: libre(1), -1: libre(-1)}
    sg_ = -1.0 if v.sens < 0 else 1.0                           # latéral positif à gauche dans le sens de la circulation
    def attr(sg, i, base):
        return np.column_stack([sg_ * sg * hw[i], S[i] - base])
    i, j = np.arange(len(k) - 1), np.arange(1, len(k))
    uv = np.concatenate([np.stack([attr(-1, i, s0), attr(-1, j, s0), attr(1, j, s0)], 1), np.stack([attr(-1, i, s0), attr(1, j, s0), attr(1, i, s0)], 1)])
    c = lambda n, sg: np.column_stack([np.full(len(n), t), hw[n] / 20.0, sale[sg][n]])
    col = np.concatenate([np.stack([c(i, -1), c(j, -1), c(j, 1)], 1), np.stack([c(i, -1), c(j, 1), c(i, 1)], 1)])
    pose(ctx, "chaussee", quads(D[:-1], D[1:], G[1:], G[:-1]), uv, col, np.r_[sty, sty])


def raccords(ctx):
    """Carrefours, débouchés et congés."""
    vo = ctx.voirie
    for niv, R in vo.R.items():
        T = delaunay(R.buffer(0.03, join_style="mitre", mitre_limit=2.0))    # 3 cm sous les bandes voisines : aucun jour aux jonctions
        if not len(T):
            continue
        t3 = leve(T, lambda q: vo.haut[niv].z(q, 9.0, 0.0))
        c = T.mean(1)
        i, q, e, _, _, _ = vo.haut[niv].proches(c, 6.0)
        o = np.lexsort((q, e, i)); pr = o[np.r_[True, np.diff(i[o]) != 0]] if len(o) else o
        qui = np.full(len(T), -1); qui[i[pr]] = q[pr]
        voies = vo.haut[niv].voies
        te = np.array([teinte_enrobe(voies[k]) if k >= 0 else 0.5 for k in qui])
        st = np.array([mq.revetement(voies[k]) if k >= 0 else 0 for k in qui])
        col = np.repeat(np.column_stack([te, np.ones(len(T)), np.zeros(len(T))])[:, None], 3, 1)
        pose(ctx, "chaussee", t3, np.zeros((len(T), 3, 2)), col, st)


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
    """La photo garde l'ombre des arbres et des maisons : on la rend à la lumière et on lui ôte son bleu."""
    c = c * np.clip(0.36 / (c.mean(1, keepdims=True) + 1e-3), 1.0, 3.0)
    c[:, 2] = np.minimum(c[:, 2], 0.86 * np.minimum(c[:, 0], c[:, 1]))
    return np.clip(c, 0, 0.8)


def _teintes(ctx, M):
    """Couleur de la photo aérienne en chaque point (n, 2) : (n, 3, 3) après duplication pour deux triangles par point."""
    c = _terre(np.array([ctx.teinte(min(max(x, 0), ctx.COTE - 1), min(max(y, 0), ctx.COTE - 1), 3) for x, y in M]).reshape(-1, 3))
    return np.repeat(np.concatenate([c, c])[:, None], 3, 1)


def _plateforme(ctx, poly, dz, sty_haut, pente=0.02, jupe=True, fondu=0.0):
    """Trottoir ou îlot : face de bordure côté chaussée, dessus en légère pente (la pierre de bordure est dessinée par le jeu
    d'après la distance à la chaussée), jupe jusqu'au terrain ailleurs. `fondu` : largeur sur laquelle le dessus rejoint le terrain."""
    vo = ctx.voirie
    if poly.is_empty:
        return
    zr = lambda q: vo.haut[0].z(q, 7.0, 0.0)
    dz_ = lambda q: dz * mq.abaisse(ctx, q)
    dist = vo.contour

    def dessus(q):
        z = zr(q) + dz_(q) + pente * np.minimum(dist(q), 3.0)
        return z if not fondu else z + (_sol_bas(ctx, q, 0.04) - z) * np.clip((dist(q) - 0.3) / fondu, 0, 1)

    bateaux = mq.boites_bateaux(ctx)
    pieces = [poly]
    if bateaux is not None and bateaux[1].intersects(poly):     # découpe aux bateaux des passages piétons
        pieces = [poly.intersection(bateaux[0]), poly.intersection(bateaux[1]).difference(bateaux[0]), poly.difference(bateaux[1])]
    for g in pieces:
        T = delaunay(g)
        if len(T):
            d = dist(T.reshape(-1, 2)).reshape(-1, 3)
            plat = d.max(1) < 0.1                               # triangle dont les trois sommets touchent la bordure
            if plat.any():
                d[plat] = dist(T[plat].mean(1))[:, None]
            pose(ctx, "trottoir", leve(T, dessus), np.dstack([d, np.zeros_like(d)]), [0.5, 0.5, 0.5], sty_haut)
    L = np.concatenate([segments(g, 14.0) for g in pieces])
    if len(pieces) > 1:                                         # les coupes intérieures ne font pas de mur
        L = L[Contour(poly)(L.mean(1)) < 0.02]
    face = _sur(L, vo.contour)
    A, B = L[face], L[~face]
    if len(A):
        q = A.reshape(-1, 2); z = zr(q)
        _murets(ctx, "trottoir", A, (z - 0.03).reshape(-1, 2), (z + dz_(q)).reshape(-1, 2), REV["bordure"], [0.42, 0.42, 0.42])
    if len(B) and jupe:
        q = B.reshape(-1, 2); z = dessus(q)
        bas = np.minimum(_sol_bas(ctx, q), z - 0.02)
        m, d = B.mean(1), B[:, 1] - B[:, 0]; n = np.column_stack([d[:, 1], -d[:, 0]]) / (np.hypot(*d.T)[:, None] + 1e-9)
        rue = shapely.contains_xy(vo.bords, *(m + n * 0.08).T) if not vo.bords.is_empty else np.zeros(len(B), bool)      # face au ras de la rue : en pierre
        fait = talus(ctx, B, z.reshape(-1, 2), 0.6) if not fondu else np.zeros(len(B), bool)
        grand = (z - bas).reshape(-1, 2).max(1) > 1.0
        for k, sty, col in ((rue & ~fait, REV["bordure"], [0.42] * 3), (~rue & ~fait & ~grand, REV["beton"], [0.46, 0.45, 0.43]), (~rue & ~fait & grand, REV["pierre"], [0.5, 0.47, 0.42])):
            if k.any():
                _murets(ctx, "trottoir", B[k], bas.reshape(-1, 2)[k], z.reshape(-1, 2)[k], sty, col or _teintes(ctx, m[k]))


def trottoirs(ctx):
    vo = ctx.voirie
    _plateforme(ctx, vo.trottoirs, H_TROTTOIR, REV["trottoir"])
    # restes étroits le long des murs : au niveau de la rue, en béton ou en enrobé
    if not vo.bords.is_empty:
        T = delaunay(vo.bords)
        zr = lambda q: vo.haut[0].z(q, 7.0, 0.0)
        d = vo.contour(T.reshape(-1, 2)).reshape(-1, 3)
        pose(ctx, "trottoir", leve(T, lambda q: zr(q) - 0.008), np.dstack([d, np.zeros_like(d)]), [0.5, 0.5, 0.5], REV["bord"])
        L = segments(vo.bords, 12.0); L = L[~_sur(L, vo.contour)]
        if len(L):
            z = zr(L.reshape(-1, 2)) - 0.008
            _murets(ctx, "trottoir", L, np.minimum(_sol_bas(ctx, L.reshape(-1, 2)), z - 0.02).reshape(-1, 2), z.reshape(-1, 2), REV["beton"], [0.45] * 3)


def ilots(ctx):
    """Îlots de carrefour, terre-pleins et centres de giratoires."""
    vo = ctx.voirie
    for q in vo.ilots:
        p = q["poly"]
        if q["genre"] == "separateur":
            continue                                            # voies rapides : voir routes_ouvrages (muret béton, enrobé)
        if q["genre"] == "giratoire":
            _giratoire(ctx, q)
        elif q["plein"]:
            dessus = REV["herbe"] if p.area > 45 else REV["paves"]
            _plateforme(ctx, p, 0.16, dessus, jupe=False)
        else:
            coeur = p.buffer(-1.6)
            _plateforme(ctx, p.difference(coeur), 0.15, REV["herbe"], jupe=False, fondu=1.25)


def _giratoire(ctx, q):
    """Îlot central : bordure, couronne franchissable pour les petits, butte plantée."""
    p, g = q["poly"], q["g"]
    if not q["plein"]:
        _plateforme(ctx, p.difference(p.buffer(-3.0)), 0.16, REV["herbe"], jupe=False, fondu=2.5)
        return
    r = math.sqrt(p.area / math.pi)
    couronne = 1.3 if r > 5 else 0.7
    vert = p.buffer(-couronne, quad_segs=8)
    _plateforme(ctx, p.difference(vert), 0.13, REV["paves"], jupe=False)
    if vert.is_empty:
        return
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
            pose(ctx, "trottoir", leve(T, fz), np.dstack([d, np.zeros_like(d)]), [0.5, 0.5, 0.5], REV["herbe"])


def _jupes(ctx):
    """Bord de chaussée sans trottoir ni accotement (mur ou propriété au ras de la rue) : petite face verticale."""
    vo = ctx.voirie
    L = segments(vo.contour0, 12.0)[:, ::-1]                    # la face regarde vers l'extérieur
    m = L.mean(1); d = L[:, 1] - L[:, 0]; n = np.column_stack([-d[:, 1], d[:, 0]]) / (np.hypot(*d.T)[:, None] + 1e-9)
    garni = shapely.union_all([vo.trottoirs, vo.bords, vo.accotements] + [vo.E[k] for k in vo.E if k > 0] + [q["poly"] for q in vo.ilots])
    shapely.prepare(garni)
    L = L[~shapely.contains_xy(garni, *(m + n * 0.12).T) & (((m > -5) & (m < ctx.COTE + 5)).all(1))]
    if len(L):
        q = L.reshape(-1, 2); z = (vo.haut[0].z(q, 6.0, 0.0) - 0.004).reshape(-1, 2); bas = np.minimum(_sol_bas(ctx, q).reshape(-1, 2), z - 0.12)
        fait = talus(ctx, L[:, ::-1], z[:, ::-1], 0.6); grand = (z - bas).max(1) > 1.0
        for k, sty in ((~fait & ~grand, REV["bord"]), (~fait & grand, REV["pierre"])):
            if k.any():
                _murets(ctx, "trottoir", L[k], bas[k], z[k], sty, [0.45] * 3)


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
    pose(ctx, "trottoir", leve(T, fz), np.dstack([d, np.zeros_like(d)]), np.repeat(c[:, None], 3, 1), REV["accotement"])
    L = segments(A); L = L[~_sur(L, vo.contour)]
    q = L.reshape(-1, 2); z = fz(q).reshape(-1, 2); sol = _sol_bas(ctx, q, 0.0).reshape(-1, 2)
    vide = (z - sol).max(1)
    fait = talus(ctx, L, z)
    mur, haut = (vide > 0.04) & ~fait, vide > 0.9
    for m, sty, c in ((mur & ~haut, REV["accotement"], None), (mur & haut, REV["pierre"], [0.5, 0.47, 0.42])):
        if m.any():
            _murets(ctx, "trottoir", L[m], np.minimum(sol[m] - 0.5, z[m] - 0.02), z[m], sty, c or _teintes(ctx, L[m].mean(1)))
    vo.vides = L[haut], z[haut], vide[haut]


def talus(ctx, L, z, mini=0.35, plus_loin=7.0):
    """Pentes d'herbe ou de roche entre le bord de la plateforme (segments L, extérieur à droite, hauteurs z) et le terrain, en remblai comme en déblai :
    elles cachent les marches de la grille de 5 m. Renvoie les segments traités ; les autres gardent un petit mur."""
    vo = ctx.voirie
    Q = L.reshape(-1, 2); d = L[:, 1] - L[:, 0]
    n = np.repeat(np.column_stack([d[:, 1], -d[:, 0]]) / (np.hypot(*d.T)[:, None] + 1e-9), 2, 0)
    u, prem, inv = np.unique(np.round(Q, 2), axis=0, return_index=True, return_inverse=True); inv = inv.ravel()
    nu = np.zeros((len(u), 2)); np.add.at(nu, inv, n); nu /= np.hypot(*nu.T)[:, None] + 1e-9
    zu = z.reshape(-1)[prem]
    if not hasattr(vo, "_occupe"):
        vo._occupe = shapely.union_all([vo.E0, vo.trottoirs, vo.bords, vo.plateforme] + [i["poly"] for i in vo.ilots]); vo._pres = Contour(vo._occupe); shapely.prepare(vo._occupe)
    bout, zb, fini = np.zeros(len(u)), zu.copy(), np.zeros(len(u), bool)
    for off in (1.6, 3.2, 5.0, plus_loin):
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
    pose(ctx, "trottoir", tri, uv, c, np.where(np.r_[pente, pente] > 1.35, REV["pierre"], REV["accotement"]))
    return fait


# ---------------------------------------------------------------- export

def exporte(ctx):
    """Routes du JSON : axe coupé au bord du bloc, hauteur exacte de la surface, dévers en millièmes."""
    vo, C = ctx.voirie, ctx.COTE
    res = []
    for v in vo.voies:
        if v.n > 5:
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
