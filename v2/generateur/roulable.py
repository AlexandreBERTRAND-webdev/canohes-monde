"""Surface où roule une voiture : enrobé dessiné, carrefours, ronds-points, bretelles, chemins, ponts et tunnels là où ils affleurent. Partagé par tous les domaines.

Règle d'alex (24/12/2026) : aucun objet haut (mur, muret, parapet, clôture, haie, portail, bâtiment) sur une surface roulable.
À appeler après relief.preparer (ctx.voirie existe) :
- `surface(ctx, marge)` : la surface en plan, élargie de `marge` mètres, prête pour les prédicats de shapely ;
- `dedans(ctx, P, marge)` : vrai pour les points (n, 2) posés dessus ;
- `coupe(ctx, geom, marge)` : ce qui reste d'une ligne ou d'un polygone une fois la surface retirée ;
- `altitude(ctx, P)` : hauteur de la chaussée en ces points, du terrain ailleurs ;
- `cases(ctx)` : masque de 1 m (comme ctx.occ) des cases entièrement roulables ;
- `barre(ctx, P, bas, haut)` : vrai pour un objet qui dépasse de la chaussée, tous niveaux compris (parapets, barrières, talus) ;
- `retire(ctx, tri)`, `segments_libres(ctx, L, z, ...)` : triangles et segments de mur qui ne barrent rien ;
- `libere_axes(ctx)` : rend à la voiture les cases d'obstacle restées dans l'axe d'une rue ;
- `filet(ctx)` : dernier passage sur les murets, bordures et talus déjà posés (appelé par decor_jardins) ;
- `obstacle(ctx, geoms)` : inscrit des obstacles dans ctx.occ, jamais en pleine chaussée.
Avant le relief, pour le domaine Routes : `faufile(reseau)` fait passer les rues entre les maisons, en les rétrécissant s'il le faut."""
import numpy as np
import shapely
from scipy import ndimage as ndi
from shapely.geometry import LineString, Polygon

AFFLEURE = 3.2                                                  # un tablier ou une trémie à moins de 3,2 m du terrain compte comme le sol
ABSENT = ("Détruit", "En ruine", "En projet")


# ---------------------------------------------------------------- surface au sol

def surface(ctx, marge=0.0):
    """Union de tout ce qui se roule au niveau du terrain, élargie de `marge` (m)."""
    r = ctx.__dict__.setdefault("_roulable", {})
    m = round(float(marge), 2)
    if m not in r:
        if 0.0 not in r:
            r[0.0] = _surface(ctx)
        r[m] = r[0.0] if m == 0 else r[0.0].buffer(m, quad_segs=3)
        shapely.prepare(r[m])
    return r[m]


def _surface(ctx):
    from routes_surface import ruban
    vo = getattr(ctx, "voirie", None)
    if vo is None or not vo.voies:
        return Polygon()
    out = [vo.E0]
    for v in vo.voies:
        if v.niv == 0 or len(v.P) < 2:
            continue
        d = v.Z - ctx.z(np.clip(v.P, 0, ctx.COTE))
        pres = np.abs(d) < AFFLEURE
        for a, b in _suites(ndi.binary_dilation(pres)):
            out.append(ruban(v.P[a:b + 1], v.N[a:b + 1], v.hw[a:b + 1]))
    return shapely.union_all([g for g in out if g is not None and not g.is_empty])


def _suites(m):
    d = np.flatnonzero(np.diff(np.r_[0, np.asarray(m, int), 0]))
    return [(a, b - 1) for a, b in zip(d[::2], d[1::2]) if b - a > 1]


def dedans(ctx, P, marge=0.0):
    P = np.atleast_2d(np.asarray(P, float))
    g = surface(ctx, marge)
    return np.zeros(len(P), bool) if g.is_empty else shapely.contains_xy(g, P[:, 0], P[:, 1])


def coupe(ctx, geom, marge=0.45):
    g = surface(ctx, marge)
    return geom if g.is_empty or not shapely.intersects(g, geom) else geom.difference(g)


def _bord(ctx, marge):
    """Bord de la surface élargie, en segments : (extrémités (n, 2, 2), arbre)."""
    r = ctx.__dict__.setdefault("_roulable_bord", {})
    if marge not in r:
        S = []
        for q in shapely.get_parts(surface(ctx, marge)):
            for an in [q.exterior, *q.interiors]:
                c = shapely.get_coordinates(an); S.append(np.stack([c[:-1], c[1:]], 1))
        S = np.concatenate(S) if S else np.zeros((0, 2, 2)); r[marge] = (S, shapely.STRtree(shapely.linestrings(S)) if len(S) else None)
    return r[marge]


def longe(ctx, p0, p1, marge=0.5, maxi=1.8, pas=1.0):
    """Clôture de p0 à p1, en segments : ce qui mord sur la voie sans la traverser est rangé au bord (les axes de la BD TOPO sont justes à un ou deux mètres près,
    le mur vu par le laser est vrai, la rue du jeu est posée un peu à côté) ; ce qui la traverse est retiré. Jamais dans une maison, jamais sur une autre voie."""
    g = surface(ctx, marge); ln = LineString([p0, p1])
    if g.is_empty or not shapely.intersects(g, ln):
        return [(np.asarray(p0, float), np.asarray(p1, float))]
    droit = lambda q: [(np.array(c.coords[0]), np.array(c.coords[-1])) for c in shapely.get_parts(q) if c.geom_type == "LineString" and c.length > 0.05]
    out = droit(ln.difference(g)); S, arbre = _bord(ctx, marge); G, mur = maisons(ctx)
    for a, b in droit(ln.intersection(g)):
        L = float(np.hypot(*(b - a))); u = (b - a) / L
        if L < 0.6:
            continue
        P = a + (b - a) * np.linspace(0, 1, max(2, int(np.ceil(L / pas)) + 1))[:, None]; k = arbre.nearest(shapely.points(P)); A, d = S[k, 0], S[k, 1] - S[k, 0]
        Q = A + d * np.clip(((P - A) * d).sum(1) / np.maximum((d * d).sum(1), 1e-9), 0, 1)[:, None]; e = Q - P; n = np.hypot(*e.T); cote = e @ np.array([-u[1], u[0]])
        if n.max() > maxi or (np.abs(e @ u) > 0.5 * n + 0.15).any() or cote.min() < -0.25 and cote.max() > 0.25:
            continue                                            # trop loin du bord, ou en travers
        M = shapely.linestrings(np.stack([Q[:-1], Q[1:]], 1)); l = shapely.length(M); ok = (l < 2.5 * pas) & ~dedans(ctx, (Q[:-1] + Q[1:]) / 2, marge - 0.12)
        if mur is not None:
            ok[mur.query(M, predicate="dwithin", distance=0.25)[0]] = False
        f = np.flatnonzero(np.diff(np.r_[0, ok.astype(int), 0]))
        for i, j in zip(f[::2], f[1::2]):
            c = shapely.get_coordinates(LineString(Q[i:j + 1]).simplify(0.06)); out += [(p, q) for p, q in zip(c[:-1], c[1:]) if np.hypot(*(q - p)) > 0.1]
    return out


def altitude(ctx, P):
    """Altitude de la chaussée qui passe en chaque point (n, 2), la plus haute s'il y en a deux, et du terrain loin d'une chaussée : une rue de village en pente est parfois à plusieurs mètres du terrain mesuré."""
    P = np.atleast_2d(np.asarray(P, float)); z = np.asarray(ctx.z(P), float); r = np.full(len(P), np.nan); vo = getattr(ctx, "voirie", None); pt = shapely.points(P)
    for niv, g in (vo.E.items() if vo is not None else ()):
        k = np.flatnonzero(shapely.distance(g, pt) < 0.5) if not g.is_empty else []
        if len(k):
            h = vo.haut[niv].z(P[k], 6.0); r[k] = np.fmax(r[k], np.where((niv == 0) | (np.abs(h - z[k]) < AFFLEURE), h, np.nan))
    return np.where(np.isfinite(r), r, z)


def cases(ctx, marge=-0.45):
    """Cases de 1 m dont le centre est à plus de -marge dans la surface roulable (ou à moins de marge de son bord) : un obstacle inscrit là arrêterait une voiture en pleine rue."""
    r = ctx.__dict__.setdefault("_roulable_cases", {})
    if marge not in r:
        r[marge] = ctx.plateau(surface(ctx, 0.0).buffer(marge, quad_segs=2))
    return r[marge]


# ---------------------------------------------------------------- objets en volume

def _coeurs(ctx, retrait):
    r = ctx.__dict__.setdefault("_roulable_coeurs", {})
    if retrait not in r:
        r[retrait] = {n: shapely.union_all([g.buffer(-retrait, quad_segs=2), *_coutures(ctx, n, retrait)]) for n, g in ctx.voirie.E.items()}
        for g in r[retrait].values():
            shapely.prepare(g)
    return r[retrait]


def _coutures(ctx, niv, retrait, d=0.6):
    """Bandes en travers des deux bouts d'un pont ou d'un tunnel : la chaussée continue sur un autre niveau, la jonction n'est pas un bord."""
    out = []
    for v in ctx.voirie.voies:
        if v.niv == niv != 0 and len(v.P) > 1:
            for i in (0, -1):
                w = float(v.hw[i]) - retrait
                if w > 0.3:
                    out.append(LineString([v.P[i] - v.N[i] * w, v.P[i] + v.N[i] * w]).buffer(d, cap_style="flat"))
    return out


def barre(ctx, P, bas, haut, retrait=0.12, saillie=0.25, gabarit=2.2):
    """Points (n, 2) où un objet qui va de l'altitude `bas` à l'altitude `haut` dépasse d'une chaussée de n'importe quel niveau.
    retrait : tolérance au bord ; saillie : hauteur permise (bordure, gravillons) ; gabarit : au-dessus, une voiture passe dessous."""
    P = np.atleast_2d(np.asarray(P, float))
    bas, haut = np.broadcast_to(np.asarray(bas, float), len(P)), np.broadcast_to(np.asarray(haut, float), len(P))
    r = np.zeros(len(P), bool)
    for niv, g in _coeurs(ctx, retrait).items():
        k = np.flatnonzero(~r & shapely.contains_xy(g, P[:, 0], P[:, 1])) if not g.is_empty else []
        if len(k):
            z = ctx.voirie.haut[niv].z(P[k], 6.0)
            with np.errstate(invalid="ignore"):
                r[k] = (haut[k] > z + saillie) & (bas[k] < z + gabarit)
    for g, v in _croisements(ctx):
        k = np.flatnonzero(~r & shapely.contains_xy(g, P[:, 0], P[:, 1]))
        if len(k):
            z = np.interp(shapely.line_locate_point(LineString(v.P[:, :2]), shapely.points(P[k])), v.S, v.Z)
            r[k] = (haut[k] > z + saillie) & (bas[k] < z + gabarit)
    return r


def _croisements(ctx, portee=6.0, ecart=1.5):
    """Bouts de voie au sol qui passent à moins de `portee` m (celle de la lecture de hauteur) d'une autre voie du sol plus haute de `ecart` m : chemin qui touche une route, plonge, puis passe sous son pont.
    [(chaussée du bas, voie du bas)] ; la surface commune n'y connaît que la voie du haut."""
    if not hasattr(ctx, "_roulable_etages"):
        V = [v for v in ctx.voirie.voies if v.niv <= 0 and len(v.P) > 1]; G = [LineString(v.P[:, :2]) for v in V]; R = []
        for i, j in zip(*(shapely.STRtree(G).query(G, predicate="dwithin", distance=portee) if G else ((), ()))):
            if i == j or V[i].Z.min() > V[j].Z.max() - ecart:
                continue
            s = np.arange(0, G[i].length + 1, 1.5); Q = shapely.line_interpolate_point(G[i], s)
            m = (shapely.distance(Q, G[j]) < portee) & (np.interp(s, V[i].S, V[i].Z) < np.interp(shapely.line_locate_point(G[j], Q), V[j].S, V[j].Z) - ecart)
            if m.any():
                w = float(np.mean(V[i].hw)); g = G[i].buffer(w - 0.12, cap_style="flat").intersection(shapely.union_all(Q[m]).buffer(w + 1)); shapely.prepare(g); R.append((g, V[i]))
        ctx._roulable_etages = R
    return ctx._roulable_etages


def retire(ctx, tri, **opt):
    """Masque (n,) des triangles (n, 3, 3) qu'on peut garder : ni leur milieu, ni leurs arêtes ne barrent une chaussée."""
    tri = np.asarray(tri, float).reshape(-1, 3, 3); n = len(tri)
    if not n or getattr(ctx, "voirie", None) is None:
        return np.ones(n, bool)
    M = np.concatenate([tri.mean(1)] + [tri[:, a] * (1 - f) + tri[:, b] * f for a, b in ((0, 1), (1, 2), (2, 0)) for f in (0.15, 0.5, 0.85)])
    q = len(M) // n
    bas, haut = np.tile(tri[:, :, 2].min(1), q), np.tile(tri[:, :, 2].max(1), q)
    return ~barre(ctx, M[:, :2], np.maximum(bas, M[:, 2] - 0.4), np.minimum(haut, M[:, 2] + 0.4), **opt).reshape(q, n).any(0)


def ajoure(ctx, tri, fin=1.4, passes=5):
    """Garde d'un maillage (n, 3, 3) tout ce qui ne barre pas une chaussée : un grand triangle en travers est redécoupé en morceaux de `fin` mètres et
    s'ouvre à la largeur de la voie, au lieu d'être gardé ou perdu en entier. Renvoie (triangles, numéro du triangle d'origine, poids (m, 3, 3) de ses sommets)."""
    tri = np.asarray(tri, float).reshape(-1, 3, 3); n = len(tri); I = np.eye(3)
    if not n or getattr(ctx, "voirie", None) is None:
        return tri, np.arange(n), np.repeat(I[None], n, 0)
    plan = shapely.polygons(tri[:, :, :2]); touche = np.zeros(n, bool)
    for g in _coeurs(ctx, 0.12).values():
        touche |= shapely.intersects(g, plan)
    o = np.flatnonzero(touche); b = np.repeat(I[None], len(o), 0); T, O, B, mal = [], [], [], np.zeros(n, bool)
    D = np.array([[0, 3, 5], [3, 1, 4], [5, 4, 2], [3, 4, 5]])
    for p in range(passes + 1):
        if not len(o):
            break
        t = np.einsum("nij,njk->nik", b, tri[o]); ok = retire(ctx, t); gros = np.linalg.norm(t - t[:, [1, 2, 0]], axis=2).max(1) > fin
        if p == passes:
            gros[:] = False
        k = ok & ~gros; T.append(t[k]); O.append(o[k]); B.append(b[k]); mal[o[~ok & ~gros]] = True
        o, b = np.repeat(o[gros], 4), b[gros]
        b = np.concatenate([b, (b + b[:, [1, 2, 0]]) / 2], 1)[:, D].reshape(-1, 3, 3)      # trois sommets, puis les milieux 01, 12, 20
    entier = np.flatnonzero(~mal); T, O, B = T + [tri[:0]], O + [entier[:0]], B + [np.zeros((0, 3, 3))]      # rien en travers : le triangle reste d'un seul tenant
    T, O, B = np.concatenate(T), np.concatenate(O), np.concatenate(B); k = mal[O]
    return np.concatenate([tri[entier], T[k]]), np.concatenate([entier, O[k]]), np.concatenate([np.repeat(I[None], len(entier), 0), B[k]])


def filet(ctx, couches=("ouvrage", "bordure", "trottoir")):
    """Dernier contrôle des maillages déjà posés : un triangle qui passe à moins d'un mètre de l'axe d'une voie, entre 19 cm et 1,90 m au-dessus d'elle, est recoupé et perd ce qui barre la chaussée
    (face sous un tablier, bout de garde-corps, talus trop long). Même règle que le compteur v2/essais/mesures/murs_sur_route.mjs. Renvoie le nombre de triangles repris."""
    vo = getattr(ctx, "voirie", None)
    if vo is None or not vo.voies:
        return 0
    V = [v for v in vo.voies if len(v.P) > 1 and v.niv in vo.haut]; T = shapely.STRtree([LineString(v.P[:, :2]) for v in V]); demi = np.array([min(1.0, float(np.median(v.hw)) / 2) + 0.06 for v in V]); niv = np.array([v.niv for v in V]); n = 0
    for c in couches:
        for t in ctx.acc.get(c, {}).values():
            if not t["pos"]:
                continue
            tri = np.concatenate(t["pos"]); q = shapely.box(tri[:, :, 0].min(1), tri[:, :, 1].min(1), tri[:, :, 0].max(1), tri[:, :, 1].max(1)); i = np.unique(T.query(q, predicate="dwithin", distance=1.0)[0])
            i = i[np.ptp(tri[i, :, 2], axis=1) > {"trottoir": 0.3, "bordure": 0.02}.get(c, -1.0)]; mal = [k for k in i if _en_travers(vo, T, demi, niv, tri[k])]
            if not mal:
                continue
            n += len(mal); garde = np.ones(len(tri), bool); garde[mal] = False; O, B = _recoupe(ctx, tri[mal]); O = np.asarray(mal)[O] if len(O) else np.zeros(0, int)
            for cle in ("pos", "col", "uv", "sty"):
                if any(a is None for a in t[cle]):              # l'export laisse tomber un attribut absent d'un seul lot
                    t["_" + cle] = None; continue
                a = np.concatenate(t[cle]); plus = a[O[:, None], B.argmax(2)] if cle == "sty" else np.einsum("nij,njk->nik", B, a[O]) if len(O) else a[:0]
                t["_" + cle] = np.concatenate([a[garde], plus.astype(a.dtype)])
            for cle in ("pos", "col", "uv", "sty"):
                t[cle] = [t.pop("_" + cle)]
    return n


def _en_travers(vo, T, demi, niv, t):
    """Vrai si un point du triangle (semé tous les 50 cm) est au-dessus de l'axe d'une voie, à hauteur de voiture."""
    m = min(60, max(2, int(np.ceil(np.linalg.norm(t - t[[1, 2, 0]], axis=1).max() / 0.5)))); a, b = np.meshgrid(np.arange(m + 1), np.arange(m + 1)); k = a + b <= m; a, b = a[k] / m, b[k] / m
    P = t[0] + (t[1] - t[0]) * a[:, None] + (t[2] - t[0]) * b[:, None]; pt = shapely.points(P[:, :2]); i, j = T.query(pt, predicate="dwithin", distance=1.0); k = shapely.distance(pt[i], T.geometries[j]) < demi[j]
    for h in np.unique(niv[j[k]]):
        p = P[np.unique(i[k & (niv[j] == h)])]; d = p[:, 2] - vo.haut[h].z(p[:, :2], 6.0)
        if ((d > 0.19) & (d < 1.9)).any():                      # un peu plus sévère que le compteur : il lit l'altitude sur l'axe, pas sur la chaussée
            return True
    return False


def _recoupe(ctx, tri, fin=0.8):
    """Morceaux de triangles qui ne barrent aucune chaussée : on ne coupe que ce qui en touche une, jusqu'à `fin` mètres. Renvoie (numéro du triangle d'origine, poids (m, 3, 3))."""
    o, b = np.arange(len(tri)), np.repeat(np.eye(3)[None], len(tri), 0); O, B = [], []; D = np.array([[0, 3, 5], [3, 1, 4], [5, 4, 2], [3, 4, 5]]); C = [g for g in _coeurs(ctx, 0.05).values() if not g.is_empty]
    for _ in range(12):
        if not len(o):
            break
        t = np.einsum("nij,njk->nik", b, tri[o]); c = shapely.polygons(t[:, :, :2]); mince = shapely.area(c) < 1e-6; c[mince] = shapely.linestrings(np.concatenate([t[mince, :, :2], t[mince, :1, :2]], 1))
        touche = np.any([shapely.intersects(g, c) for g in C], axis=0) if C else np.zeros(len(t), bool); petit = np.linalg.norm(t - t[:, [1, 2, 0]], axis=2).max(1) <= fin
        ok = ~touche | petit & retire(ctx, t, retrait=0.05, saillie=0.15); O.append(o[ok]); B.append(b[ok]); k = touche & ~petit; o, b = np.repeat(o[k], 4), b[k]
        b = np.concatenate([b, (b + b[:, [1, 2, 0]]) / 2], 1)[:, D].reshape(-1, 3, 3)
    return np.concatenate(O), np.concatenate(B)


def saut_perce(passages, saut):
    """Mur entre deux volumes d'un même bâtiment (batiments.sauts_internes) : au-dessus d'un passage couvert, il s'arrête au plafond du passage."""
    a, t, n, s0, s1, za, ze, va, ve = saut
    if not passages or s1 - s0 < 0.05:
        return [saut]
    out = []
    for u, v in perce([c["poly"] for c in passages], [[s0, s1]], a, t):
        f = lambda x, p, q: p + (q - p) * (x - s0) / (s1 - s0)
        h = [f(u, za, ze), f(v, za, ze), f(u, va, ve), f(v, va, ve)]; m = shapely.Point(a + t * (u + v) / 2)
        for c in passages:
            if c["poly"].distance(m) < 0.3:
                h[2], h[3] = max(h[2], c["z"]), max(h[3], c["z"])
        if max(h[0] - h[2], h[1] - h[3]) > 0.05:
            out.append((a, t, n, u, v, h[0], h[1], min(h[2], h[0]), min(h[3], h[1])))
    return out


def segments_libres(ctx, L, z, bas, haut, pas=1.5, retrait=0.2):
    """Segments (n, 2, 2) d'un mur posé à la hauteur z (n, 2), du pied `bas` au sommet `haut` (m, relatifs à z) : ceux qui barrent une chaussée sont
    recoupés tous les `pas` mètres, et seuls les morceaux qui n'y sont pas restent."""
    if not len(L) or getattr(ctx, "voirie", None) is None:
        return L, z
    def mal(L, z):
        F = np.array([0.02, 0.25, 0.5, 0.75, 0.98])
        P = (L[:, None, 0] * (1 - F[:, None]) + L[:, None, 1] * F[:, None]).reshape(-1, 2); h = (z[:, :1] * (1 - F) + z[:, 1:] * F).ravel()
        return barre(ctx, P, h + bas, h + haut, retrait).reshape(len(L), -1).any(1)
    m = mal(L, z)
    if not m.any():
        return L, z
    A, Z = [L[~m]], [z[~m]]
    for (a, b), (u, v) in zip(L[m], z[m]):
        k = max(1, int(np.ceil(np.hypot(*(b - a)) / pas))); f = np.linspace(0, 1, k + 1)[:, None]
        p, h = a + (b - a) * f, (u + (v - u) * f).ravel()
        A.append(np.stack([p[:-1], p[1:]], 1)); Z.append(np.column_stack([h[:-1], h[1:]]))
    A2, Z2 = np.concatenate(A[1:]), np.concatenate(Z[1:]); k = ~mal(A2, Z2)
    return np.concatenate([A[0], A2[k]]), np.concatenate([Z[0], Z2[k]])


def obstacle(ctx, geoms):
    """Inscrit des obstacles dans ctx.occ, sauf en pleine chaussée."""
    ctx.occ |= ctx.plateau(geoms) & ~cases(ctx)


# ---------------------------------------------------------------- rues entre les maisons

PAS, PORTEE = 0.12, 6.0                                         # échantillonnage en travers de la rue, en m
AIR = 0.18                                                      # jour gardé entre l'enrobé et un mur, en m
MINI = 1.25                                                     # demi-largeur en dessous de laquelle on ne serre plus la rue : le bâtiment est rogné, ou c'est un passage couvert
GLISSE = 2.4                                                    # déplacement maximal de l'axe, en m


def maisons(ctx):
    """Bâtiments debout (polygones 2D) et leur arbre : ceux que le jeu dessine avec des murs jusqu'au sol."""
    if not hasattr(ctx, "_maisons"):
        G = [q for g, p in ctx.couche("batiment") if p.get("etat_de_l_objet") not in ABSENT and not (p.get("construction_legere") and g.area > 60)
             for q in getattr(shapely.force_2d(g), "geoms", [shapely.force_2d(g)]) if q.geom_type == "Polygon" and q.is_valid and q.area > 6]
        ctx._maisons = (G, shapely.STRtree(G) if G else None)
    return ctx._maisons


def faufile(res):
    """Fait passer chaque rue entre les maisons : l'axe glisse vers le milieu du vide, puis la chaussée se rétrécit. La BD TOPO donne l'axe à un ou deux
    mètres près et des largeurs arrondies ; les bâtiments, eux, sont justes. Renvoie la demi-largeur permise par point du réseau (inf si rien ne gêne)."""
    permis = np.full(res.M, np.inf)
    G, arbre = maisons(res.ctx)
    if arbre is None:
        return permis
    bouge = np.zeros((res.M, 2)); fixe = np.zeros(res.M, bool); noeud = np.zeros(res.M, bool)
    for cle, q in res.noeuds.items():
        noeud[res.idx_noeud[cle]] = True
        fixe[res.idx_noeud[cle]] = any(v.n in (4, 7) for v, _ in q)
    for k in sorted(range(len(res.files)), key=lambda k: min(v.rang for v, _ in res.files[k][0])):
        idx = res.suites[k][0]
        if len(idx) >= 3 and not any(v.n in (2, 4, 7) for v, _ in res.files[k][0]):
            _faufile(res, arbre, res.files[k][0], idx, bouge, fixe, permis)
        fixe[idx[noeud[idx]]] = True                            # le carrefour ne bouge plus : la rue déjà tracée y passe
    return permis


def _faufile(res, arbre, f, idx, bouge, fixe, permis):
    n = 0; niv, hw = np.zeros(len(idx), int), np.zeros(len(idx))
    for v, _ in f:
        m = len(v.idx); niv[n:n + m] = np.where(niv[n:n + m] == 0, v.niv, niv[n:n + m]); hw[n:n + m] = np.maximum(hw[n:n + m], v.l / 2); n += m - 1
    for bout, sens in ((0, 1), (-1, -1)):                       # un carrefour déplacé par une rue plus importante entraîne doucement celle-ci
        b = bouge[idx[bout]]
        if np.hypot(*b) > 1e-3:
            for m in range(1, min(6, len(idx) - 1)):
                j = idx[m] if sens > 0 else idx[-1 - m]
                if not fixe[j]:
                    res.P[j] += b * (1 - m / 6)
    P = res.P[idx]
    i = np.unique(arbre.query(shapely.points(P), predicate="dwithin", distance=float(hw.max()) + 1.6)[0])
    if not len(i):
        return
    t = np.arange(-PORTEE, PORTEE + PAS / 2, PAS); c = len(t) // 2
    T = np.gradient(P, axis=0); T /= np.hypot(*T.T)[:, None] + 1e-9; N = np.column_stack([-T[:, 1], T[:, 0]])
    lib = np.ones((len(P), len(t)), bool)
    i = np.unique(np.clip(np.r_[i - 1, i, i + 1], 0, len(P) - 1))
    for e in (-1.0, 0.0, 1.0):                                  # trois tranches par point : aucun angle de mur ne passe entre deux
        X = (P[i] + T[i] * e)[:, None] + N[i][:, None] * t[None, :, None]
        a = np.unique(arbre.query(shapely.points(X.reshape(-1, 2)), predicate="intersects")[0])
        m = np.ones(len(i) * len(t), bool); m[a] = False
        lib[i] &= m.reshape(len(i), -1)
    lib[niv != 0] = True
    g, d = _vide(lib, c)                                        # vide à gauche et à droite de l'axe, en m
    w = np.minimum(hw, (g + d) / 2 - AIR)
    couvert = w < MINI                                          # pas de passage à ciel ouvert : porche, ou bâtiment à rogner (voir batiments_releve.degage)
    if not ((np.minimum(g, d) < hw + AIR) & ~couvert).any():
        return
    w[couvert] = np.inf; w = ndi.minimum_filter1d(w, 3, mode="nearest"); w = np.where(np.isfinite(w), w, hw)
    w = np.minimum(w, np.maximum(ndi.uniform_filter1d(w, 5, mode="nearest"), MINI))
    bas, haut = -d + w + AIR, g - w - AIR                       # où l'axe peut aller (positif à gauche)
    m = bas > haut; bas[m] = haut[m] = (bas[m] + haut[m]) / 2
    bas[couvert], haut[couvert] = -GLISSE, GLISSE
    bas, haut = np.clip(bas, -GLISSE, GLISSE), np.clip(haut, -GLISSE, GLISSE)
    bloque = fixe[idx].copy(); bloque[[0, -1]] = True
    bas[bloque] = haut[bloque] = 0.0
    x = np.clip(0.0, bas, haut)
    for _ in range(28):
        x[1:-1] = np.clip((x[:-2] + 2 * x[1:-1] + x[2:]) / 4, bas[1:-1], haut[1:-1])
    x[np.abs(x) < 0.02] = 0.0
    dep = N * x[:, None]
    res.P[idx] += dep; bouge[idx] += dep
    # là où l'axe n'a pas pu glisser assez (carrefour fixe), la chaussée se serre encore un peu
    w = np.minimum(w, np.maximum(np.minimum(g - x, d + x) - AIR, np.where(couvert, w, MINI)))
    permis[idx] = np.minimum(permis[idx], np.where(w < hw - 0.02, w, np.inf))


def _vide(lib, c):
    """Largeur libre à gauche et à droite de l'axe (colonne c, abscisses positives à gauche) ; si l'axe est dans un mur, bords du vide le plus proche."""
    n = len(lib)
    g, d = np.full(n, PORTEE), np.full(n, PORTEE)
    for k in np.flatnonzero(~lib.all(1)):
        l = lib[k]; f = np.flatnonzero(np.diff(np.r_[0, l.astype(int), 0])); S = list(zip(f[::2], f[1::2]))      # vides [a, b[
        S = [(a, b) for a, b in S if (b - a) * PAS >= 2 * (MINI + AIR)]
        if not S:
            g[k] = d[k] = 0.0; continue
        a, b = min(S, key=lambda s: max(s[0] - c, 0, c - s[1] + 1))
        if max(a - c, c - b + 1) * PAS > GLISSE:
            g[k] = d[k] = 0.0; continue
        g[k], d[k] = (b - 1 - c) * PAS, (c - a) * PAS
    return g, d


def hors_maisons(ctx, geoms):
    """Congés et coeurs de carrefour : ils s'arrêtent au mur au lieu d'entrer dans la maison du coin."""
    G, arbre = maisons(ctx)
    if arbre is None:
        return geoms
    out = []
    for g in geoms:
        i = arbre.query(g, predicate="intersects")
        out.append(g.difference(shapely.union_all([G[k] for k in i]).buffer(AIR, join_style="mitre")) if len(i) else g)
    return out


def perce(passages, I, a, t):
    """Recoupe les morceaux de mur [s0, s1, voisin] d'une façade (origine a, direction t) aux bords des passages couverts qui la traversent."""
    if not passages:
        return I
    L = max(r[1] for r in I) if I else 0.0
    ln = LineString([a, a + t * L]); C = []
    for q in passages:
        for g in shapely.get_parts(q.buffer(0.25, join_style="mitre").intersection(ln)):
            if g.geom_type == "LineString" and g.length > 0.6:
                C += sorted((shapely.get_coordinates(g)[[0, -1]] - a) @ t)
    out = []
    for r in I:
        c = [r[0]] + sorted(x for x in C if r[0] + 0.05 < x < r[1] - 0.05) + [r[1]]
        out += [[u, v, *r[2:]] for u, v in zip(c[:-1], c[1:])]
    return out


def sur_axe(ctx, P, marge=0.0):
    """Points P à moins de min(1 m, quart de la largeur) + marge de l'axe d'une rue ou d'un chemin au sol : là où passe forcément une voiture."""
    if not hasattr(ctx, "_roulable_axes"):
        vo = getattr(ctx, "voirie", None)
        ctx._roulable_axes = shapely.STRtree([LineString(v.P[:, :2]) for v in (vo.voies if vo else []) if v.niv == 0 and len(v.P) > 1])
        ctx._roulable_demi = np.array([min(1.0, float(np.mean(v.hw)) / 2) for v in (vo.voies if vo else []) if v.niv == 0 and len(v.P) > 1])
    pt = shapely.points(np.atleast_2d(np.asarray(P, float)))
    if not len(ctx._roulable_demi):
        return np.zeros(len(pt), bool)
    i, j = ctx._roulable_axes.query(pt, predicate="dwithin", distance=1.0 + marge); r = np.zeros(len(pt), bool)
    r[i[shapely.distance(pt[i], ctx._roulable_axes.geometries[j]) < ctx._roulable_demi[j] + marge]] = True
    return r


def libere_axes(ctx):
    """Aucune case d'obstacle là où passe forcément une voiture (pilier d'ombrière, reste d'un mur retiré, culée). Les îlots des péages restent. Renvoie le nombre de cases libérées."""
    l, c = np.nonzero(ctx.occ & cases(ctx, 0.0)); P = np.column_stack([c + 0.5, ctx.COTE - l - 0.5])
    if not len(P):
        return 0
    m = sur_axe(ctx, P); e = getattr(getattr(ctx, "voirie", None), "esplanade", None)
    if e is not None and not e.is_empty:
        m &= ~shapely.contains_xy(e, *P.T)
    ctx.occ[l[m], c[m]] = False
    return int(m.sum())


def gene_portail(ctx, x, y, cap):
    """Un portail ou des piliers posés là mordraient sur la chaussée."""
    return bool(dedans(ctx, [[x - np.sin(cap) * t, y + np.cos(cap) * t] for t in (-1.8, -0.9, 0, 0.9, 1.8)], 0.3).any())


def recule(ctx, r, pas=0.4, mini=2.0):
    """Rectangle r = (coins P dans le sens trigonométrique, côtés a et l, et ce qui suit, rendu tel quel) rogné côté par côté jusqu'à ne plus toucher la chaussée. Sert aux maisons simplifiées vues de loin."""
    P, a, l = r[:3]; S = surface(ctx, -0.25)
    if S.is_empty:
        return r
    u, v = (P[1] - P[0]) / max(a, 1e-6), (P[3] - P[0]) / max(l, 1e-6)
    gx, gy = (np.linspace(0, 1, max(3, int(d / 0.35) + 2)) for d in (a, l)); X, Y = (g.ravel() for g in np.meshgrid(gx * a, gy * l))
    dans = shapely.contains_xy(S, *(P[0] + X[:, None] * u + Y[:, None] * v).T)
    if not dans.any():
        return r
    X, Y = X[dans], Y[dans]; c = [0.0, a, 0.0, l]
    reste = lambda c: int(((X >= c[0]) & (X <= c[1]) & (Y >= c[2]) & (Y <= c[3])).sum())
    n = reste(c)
    for _ in range(40):
        if not n:
            break
        E = []
        for k in range(4):
            for m in (1, 2, 4):                                 # un pas de trop peu ne change rien : regarde un peu plus loin
                d = list(c); d[k] += pas * m * (1 if k % 2 == 0 else -1)
                if d[1] - d[0] > mini and d[3] - d[2] > mini:
                    E.append(((n - reste(d)) / (m * (c[3] - c[2] if k < 2 else c[1] - c[0])), d))
        if not E or max(e[0] for e in E) <= 0:
            break
        c = max(E, key=lambda e: e[0])[1]; n = reste(c)
    Q = P[0] + np.array([[c[0], c[2]], [c[1], c[2]], [c[1], c[3]], [c[0], c[3]]]) @ np.array([u, v])
    return (Q, c[1] - c[0], c[3] - c[2], *r[3:])
