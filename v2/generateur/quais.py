"""Quais des ports : un sol plat, une margelle de pierre et un mur droit jusque sous l'eau, le long des lignes « Quai » de la BD TOPO.

Le relief du jeu a une maille de 5 m : le mètre de vide au bord d'un quai y devenait une rampe qui descendait dans l'eau. Trois couches le remplacent :
- le terrain est tenu à la hauteur du quai (laser à 1 m) côté terre et au fond du bassin côté eau (`preparer`) ;
- un sol plat de LARGE mètres est posé dessus, fermé côté eau par un mur vertical (`construire`) ;
- à la toute fin, les rares noeuds de terre dont la pente dépasserait devant le mur passent sous l'eau, cachés par ce sol, et la hauteur du quai est écrite avec
  celle des parkings (meta pkz, noyau/surfaces.js) : voitures, piétons et objets lisent le quai, pas le terrain qui passe dessous.
Ne sont pas des quais : une plage, une cale de mise à l'eau (le laser y descend en pente), un ponton (de l'eau des deux côtés), une jetée ou une digue d'enrochements."""
import math
import numpy as np
import shapely
from scipy import ndimage as ndi
from scipy.spatial import cKDTree
from shapely.geometry import LineString, Polygon
from shapely.ops import substring
from contexte import COTE, MARGE, PAS, quads

LARGE = 7.0                                                      # largeur du sol plat derrière le mur, en m
MARGELLE = 0.6
FOND = 4.0                                                      # profondeur d'un bassin au pied du mur, en m : une voiture y flotte et le jeu la ramène
CREUX = 0.35                                                    # noeud de terre caché sous le quai : profondeur sous l'eau
JEU = 0.06                                                      # le terrain passe dessous
HAUT = (0.35, 4.4)                                              # hauteur d'un quai au-dessus de l'eau
TERRE, EAU = (1.5, 2.5, 3.5, 4.5), (2.5, 4.0, 5.5)               # distances où l'on lit le laser, et l'eau (un pied d'enrochement l'écarte parfois du mur)
RELEVE = 5.05                                                   # écart au terrain que le relevé des parkings sait écrire (un octet, au pas de 2 cm)
MITRE = dict(join_style="mitre", mitre_limit=2.5)


def _poly(g, mini=0.02):
    return shapely.union_all([q for w in shapely.get_parts(g) for q in getattr(w, "geoms", [w]) if q.geom_type == "Polygon" and q.area > mini] or [Polygon()])


def _prete(g):
    shapely.prepare(g); return g


def _echantillons(ln, pas=1.0):
    """Points tous les mètres d'une ligne, et la normale à gauche."""
    n = max(1, int(round(ln.length / pas))); s = (np.arange(n) + 0.5) * ln.length / n; xy = lambda t: shapely.get_coordinates(shapely.line_interpolate_point(ln, t))
    P = xy(s); d = xy(np.minimum(s + 0.3, ln.length)) - xy(np.maximum(s - 0.3, 0)); d /= np.hypot(*d.T)[:, None] + 1e-9
    return s, P, np.column_stack([-d[:, 1], d[:, 0]])


def bateaux(ctx, terre, bas):
    """Plaques de 2 m hors des communes que le laser croit au sec : des bateaux le long d'un quai (15 m) ou autour d'un ponton (30 m). Dans un port, c'est l'eau du bassin ; un enrochement reste au sec."""
    from nature_outils import actif, plaque
    quais, pontons, digues, sol = [], [], [], lambda Q: ctx._ech(ctx.mnt, Q, 1.0)
    for g, p in ctx.couche("construction_lineaire", True):
        if p.get("nature") != "Quai" or not actif(p):
            continue
        g = shapely.force_2d(g).intersection(ctx.cadre_m); detail = p.get("nature_detaillee")
        if detail:
            (pontons if detail == "Ponton" else digues).append(g); continue
        for ln in shapely.get_parts(g):
            if ln.geom_type != "LineString" or ln.length < 3:
                continue
            _, P, n = _echantillons(ln); cote = lambda t: ctx._ech(terre.astype(np.float32), P + n * t, 2.0) > 0.5
            g_, d_ = cote(4.0), cote(-4.0); n = np.where((g_ & ~d_)[:, None], n, -n); z = np.stack([sol(P + n * d) for d in TERRE], 1); ok = (g_ != d_) & ~_enrochement(z, np.median(z, 1), np.zeros(len(P), bool))
            quais += [shapely.MultiPoint(P[ok])] if ok.any() else []; digues += [shapely.MultiPoint(P[~ok])] if (~ok).any() else []
    if not quais and not pontons:
        return np.zeros(terre.shape, bool)
    port = plaque([g.buffer(15) for g in quais] + [g.buffer(30) for g in pontons]); large = ndi.binary_opening(terre, np.ones((3, 3)), iterations=2)            # les communes comptent les pontons, larges de 2 à 4 m, comme de la terre
    m = port & (~terre | ~large & plaque([g.buffer(5) for g in pontons])) & (bas < 2.4)
    return m & ~plaque([g.buffer(12) for g in digues]) if digues else m


def lignes(ctx):
    """Bords de quai : [dict(l = ligne, la terre à gauche ; s, P, n = points tous les mètres et direction de la terre ; h = hauteur ; w = niveau de l'eau)]."""
    from nature_outils import actif, lis
    e = ctx.eau; boite = shapely.box(-MARGE + 6, -MARGE + 6, COTE + MARGE - 6, COTE + MARGE - 6); L = []
    eau, niv = e["masque"].astype(np.uint8), np.nan_to_num(e["W"], nan=0.0); mouille = lambda Q: lis(ctx, eau, *Q.T, 2.0, 0) > 0
    loin = lambda P, n: np.where(np.stack([mouille(P + n * d) for d in EAU], 1), EAU, 99.0).min(1)                     # distance de l'eau, d'un côté
    for g, p in ctx.couche("construction_lineaire", True):
        if p.get("nature") != "Quai" or p.get("nature_detaillee") or not actif(p):
            continue
        for ln in shapely.get_parts(shapely.force_2d(g).intersection(boite)):
            if ln.geom_type != "LineString":
                continue
            C = shapely.get_coordinates(shapely.simplify(ln, 0.12))
            for a, b in zip(C[:-1], C[1:]):                       # d'abord segment par segment : un ponton branché sur le quai ne doit pas couper sa ligne
                m = LineString([a, b])
                if m.length < 0.3:
                    continue
                _, P, n = _echantillons(m); g_, d_ = loin(P, n), loin(P, -n); k = g_ != d_
                if k.mean() > 0.3:
                    L.append(m if (g_ < d_).sum() <= (d_ < g_).sum() else m.reverse())            # la terre à gauche
    if not L:
        return []
    sol = lambda Q: ctx._ech(ctx.mnt, Q, 1.0); out = []
    for ln in shapely.get_parts(shapely.line_merge(shapely.MultiLineString(L), directed=True)):
        s, P, n = _echantillons(ln)
        g_, d_ = loin(P, n), loin(P, -n); X = (P - n * np.minimum(d_ + 1, 6.5)[:, None]).T; W = lis(ctx, niv, *X, 2.0, 0); T = lis(ctx, e["T"], *X, 2.0, 0)
        z = np.stack([sol(P + n * d) for d in TERRE], 1); z0 = sol(P + n * 0.5); mur = (z[:, 3] - z[:, 0] > 1.2) & (z[:, 0] - z0 < 0.45) & (z0 - W > 0.55 * (z[:, 0] - W))         # un quai étroit au pied d'un rempart ou d'un rocher
        h = np.where(mur, z[:, 0], np.median(z, 1)) - W; mouillees = (d_ < 90) & (g_ > EAU[0]) & (d_ <= g_) & (W < 1.0) & (T != 2)
        roc = _enrochement(z, h, mur) | _talus(sol(P - n * 1.5) - W, h); court = 80 if roc.mean() > 0.3 else 4           # sur une digue, un bout plat de 20 m reste de la digue
        ok = mouillees & ~roc & (h > HAUT[0]) & (h < HAUT[1]) & ~((z[:, 0] - W < 0.5 * h) & (z[:, 3] - z[:, 0] > 0.3))                  # sinon le sol descend vers l'eau : cale ou grève
        ok = ndi.binary_opening(ndi.binary_closing(np.pad(ok, 6, mode="edge"), np.ones(11)), np.ones(5))[6:-6] & (h > 0.3) & (h < HAUT[1] + 1) & (d_ < 90)
        lab, k = ndi.label(ok)
        for i in range(1, k + 1):
            q = np.flatnonzero(lab == i)
            if len(q) < court:
                continue
            m = substring(ln, max(0.0, s[q[0]] - 0.5), min(ln.length, s[q[-1]] + 0.5)); hh = ndi.median_filter(h[q], 13, mode="nearest"); hh = ndi.gaussian_filter1d(hh, 3.0, mode="nearest")
            out.append(dict(l=m, s=s[q] - s[q[0]] + 0.5, P=P[q], n=n[q], h=hh + W[q], w=W[q]))
    longs = [q["l"] for q in out if q["l"].length >= 10]; return [q for q in out if q["l"].length >= 10 or longs and min(map(q["l"].distance, longs)) < 15]           # un bout isolé de quelques mètres n'est pas un quai


def _enrochement(z, h, mur):
    """Points d'une digue de blocs de pierre que la BD TOPO nomme « Quai » : sur 30 m, le laser y descend en travers, ou y est bas et bosselé. Un vrai quai est plat à 5 cm près."""
    lisse = lambda a: ndi.uniform_filter1d(a, 31, axis=0, mode="nearest"); bosses = np.sqrt(lisse((z - ndi.median_filter(z, (7, 1), mode="nearest")) ** 2)).min(1)
    pente = lisse(np.where(mur, 0.0, np.sort(np.abs(np.diff(z, axis=1)), 1)[:, :2].mean(1))); return (pente > 0.2) | (lisse(h) < 0.6) & (bosses > 0.02)


def _talus(z, h):
    """Points d'une digue plate dont les blocs commencent au bord même : à 1,5 m de la ligne, côté eau, le laser est encore haut sur 30 m. Devant un mur il tombe ; un bateau à quai y monte à 1,2 m au plus."""
    p = lambda a: ndi.percentile_filter(a, 30, size=31, mode="nearest"); return (p(z) > 1.6) & (p(z / np.maximum(h, 0.3)) > 0.55)


def _bande(L, d):
    """Bande de |d| mètres le long des bords : côté terre si d > 0, côté eau sinon."""
    return _poly(shapely.union_all([g for g in shapely.buffer([q["l"] for q in L], d, single_sided=True, **MITRE)]))


def _noeuds(ctx, g):
    import relief
    return relief._mailles_touchees(ctx, [g])


def preparer(ctx):
    """Tient le relief à la hauteur du quai côté terre et au fond côté eau. Remplit ctx.quais, que lisent `construire` et nature_eau."""
    from nature_outils import lis
    ctx.quais = None; e = getattr(ctx, "eau", None)
    if not isinstance(e, dict) or not e["masque"].any():
        return
    L = lignes(ctx)
    if not L:
        return
    N = ctx.N; vo = getattr(ctx, "voirie", None); P, n, h, w = (np.concatenate([q[k] for q in L]) for k in ("P", "n", "h", "w")); A = cKDTree(P)
    pts = np.column_stack([ctx.gx.ravel(), ctx.gy.ravel()])
    # --- le sol plat, en plan : jamais sur l'eau, ni au-delà d'un bord qui retombe (l'autre côté d'une jetée) ou d'un mur qui monte
    eaux = _poly(shapely.union_all([shapely.make_valid(shapely.force_2d(g)).intersection(ctx.cadre_m) for g, p in ctx.couche("surface_hydrographique", True) if any(v in (p.get("nature") or "") for v in ("Lagune", "assin", "anal"))]))
    pres_eau = shapely.union_all([_bande(L, -1.8), eaux.buffer(-0.4)]); S = _bande(L, LARGE).difference(pres_eau)
    r, c = np.mgrid[0:ctx.mnt.shape[0], 0:ctx.mnt.shape[1]]; proche = ndi.distance_transform_edt(~_pixels(ctx, S)) <= 1.5; r, c = r[proche], c[proche]; xy = np.column_stack([c + 0.5 - MARGE, COTE + MARGE - r - 0.5])
    d, i = A.query(xy); z = ctx.mnt[r, c]; bas = np.zeros(ctx.mnt.shape, bool); bas[r, c] = ((z < h[i] - 0.6) | (z > h[i] + 1.0) | (lis(ctx, e["masque"].astype(np.uint8), *xy.T, 2.0, 0) > 0)) & (d > 2.5); bas = ndi.binary_opening(bas, np.ones((3, 3)))
    if bas.any():
        S = S.difference(_contour(bas, 0.8).buffer(0.3))
    S = _poly(shapely.union_all([_poly(S.buffer(-0.2, **MITRE).buffer(0.2, **MITRE), 3.0), _bande(L, 2.5).difference(pres_eau)]))
    S = _poly(shapely.union_all([S, S.buffer(0.7, **MITRE).buffer(-0.7, **MITRE).intersection(_bande(L, LARGE)).difference(pres_eau)])); S = _poly(shapely.union_all([S, *[Polygon(t).difference(pres_eau) for g in shapely.get_parts(S) for t in g.interiors if Polygon(t).area < 15]]))          # ni fente ni petit trou
    # --- sa hauteur aux noeuds de 5 m : moyenne locale du laser, sans le vide ni ce qui monte derrière
    G = np.zeros(ctx.mnt.shape, np.float32); bon = (np.abs(z - h[i]) < 0.35) & (d > 1.0) & (((xy - P[i]) * n[i]).sum(1) > 0.8); G[r[bon], c[bon]] = 1; f = lambda a: ndi.gaussian_filter(a, 3.0, truncate=4.0)
    s = f(G); v = f(np.where(G > 0, ctx.mnt, 0).astype(np.float32)); dn, k = A.query(pts); H = np.where(dn < 40, h[k], 0.0)
    m = dn < 16; sn, vn = ctx._ech(s, pts[m], 1.0), ctx._ech(v, pts[m], 1.0); H[m] = np.where(sn > 0.02, vn / np.maximum(sn, 1e-6), h[k[m]])
    H = np.clip(H, h[k] - 0.35, h[k] + 0.35).reshape(N, N)
    # --- le terrain
    mouille = lis(ctx, e["masque"].astype(np.uint8), *pts.T, 2.0, 0) > 0; shapely.prepare(S); dans = shapely.contains_xy(S.buffer(0.01), *pts.T)
    rue = np.zeros(len(pts), bool)
    if vo is not None and not vo.E0.is_empty:
        rue = shapely.contains_xy(_prete(vo.E0.intersection(S.buffer(12)).buffer(1.0)), *pts.T)
    devant = _bande(L, -7.0); shapely.prepare(devant); pz = shapely.contains_xy(devant, *pts.T) & ~dans & ~(rue & ~mouille); q = _part_quai(ctx, e, P, n); e["quai"] = q      # une bande, pas une distance : au bout du quai, la plage reste
    port = lis(ctx, q, *pts.T, 2.0) * np.clip((90 - dn) / 40, 0, 1); W = w[k]
    fond = np.where(pz, FOND, np.where(mouille & (dn < 90) & ~dans, FOND * port, 0)); Z = ctx.Z.ravel().copy(); o = fond > 0; Z[o] = np.minimum(Z[o], (W - fond)[o])
    ctx.Z = Z.reshape(N, N); terre = ~(o & (pz | mouille)).reshape(N, N)
    for tour in range(6):
        t = _noeuds(ctx, S) & terre; pose = t & dans.reshape(N, N); r_ = rue.reshape(N, N)
        ctx.Z = np.where(pose & ~r_, H - JEU, np.where(t, np.minimum(ctx.Z, H - JEU), ctx.Z)); basn = _caches(ctx, L, W.reshape(N, N), H, terre)
        creuse = basn | (o.reshape(N, N) & _noeuds(ctx, S))
        if not creuse.any():
            break
        reste = _poly(_mailles_de(ctx, creuse).intersection(_bande(L, LARGE + 6)).difference(pres_eau).difference(S), 0.05)        # tout ce que ces noeuds creusent doit être couvert
        if reste.is_empty or reste.area < 0.5:
            break
        S = _poly(shapely.union_all([S, reste.buffer(0.02, **MITRE)])); dans = shapely.contains_xy(S.buffer(0.01), *pts.T)
    ctx.Z = np.where(_noeuds(ctx, S), np.maximum(ctx.Z, H - RELEVE), ctx.Z)          # le jeu doit pouvoir écrire la hauteur du quai au-dessus de ce noeud
    dur = Polygon()
    if vo is not None:                                            # ni trottoir ni accotement au-dessus de l'eau ; le quai prend la place des accotements
        vide = _bande(L, -6.0).difference(S)
        for nom in ("trottoirs", "bords", "accotements"):
            g = getattr(vo, nom)
            if g is not None and not g.is_empty:
                setattr(vo, nom, _poly(g.difference(shapely.union_all([vide, S.buffer(0.02)]) if nom == "accotements" else vide), 0.05))
        pres = S.buffer(2.0); dur = shapely.union_all([g for g in [vo.E0, vo.trottoirs, vo.bords, vo.plateforme] + [q["poly"] for q in vo.ilots] + [vo.E[k] for k in vo.E if k < 0] if g is not None and not g.is_empty for g in [g.intersection(pres)]] or [Polygon()])
    pk = getattr(ctx, "parkings_union", None)
    if pk is not None and getattr(ctx, "parkings", None):
        dur = shapely.union_all([dur, pk.intersection(S.buffer(2))])
    dessin = _poly(S.difference(dur), 0.05); plan = (0, 0, H)
    ctx.quais = dict(L=L, S=S, devant=_poly(devant.difference(S)), dessin=dessin, dur=dur, plan=plan, bas=basn, zbas=np.maximum(W.reshape(N, N) - CREUX, H - 4.9), q=dict(S=dessin, plan=plan), arbre=A, P=P, n=n)
    ctx.z = _sol_porte(ctx, ctx.z, _prete(S), plan)
    e["quai_noeuds"] = _noeuds(ctx, shapely.MultiLineString([q["l"] for q in L])); lg = sum(q["l"].length for q in L)
    ctx.journal(f"quais : {lg:.0f} m en {len(L)} morceaux, {h.min() - 0:.1f} à {h.max():.1f} m, sol {dessin.area:.0f} m2, {int(basn.sum())} noeuds cachés, chaussée au-dessus de l'eau {0 if vo is None else vo.E0.intersection(_bande(L, -4.0)).area:.0f} m2")


def _sol_porte(ctx, terrain, S, plan):
    """ctx.z rend désormais le dessus du quai : un lampadaire, un banc ou le pied d'une maison s'y posent, pas sur le terrain qui plonge dessous."""
    from decor_terrasses import plan_en

    def z(P):
        P = np.atleast_2d(np.asarray(P, float)); r = terrain(P); m = shapely.contains_xy(S, *P.T)
        if m.any():
            r[m] = plan_en(ctx, plan, P[m])
        return r
    return z


def _pixels(ctx, g):
    from nature_outils import plaque
    return plaque(list(shapely.get_parts(g)), 1.0, True)


def _contour(m, doux):
    """Contour adouci d'un masque de 1 m, marge comprise."""
    from rasterio import features
    from rasterio.transform import from_origin
    return shapely.union_all([shapely.geometry.shape(g).simplify(doux) for g, v in features.shapes(m.astype(np.uint8), mask=m, transform=from_origin(-MARGE, COTE + MARGE, 1, 1))] or [Polygon()])


def _part_quai(ctx, e, P, n):
    """Pour chaque plaque de 2 m : 1 si le rivage le plus proche est un quai, 0 si c'est une plage ou des rochers. Pas de vagues ni de haut-fond contre un quai."""
    m = e["masque"]; a = np.concatenate([P + n * t for t in (0.5, 1.5, 2.5, 3.5)]); r, c = ((COTE + MARGE - a[:, 1]) / 2).astype(int), ((a[:, 0] + MARGE) / 2).astype(int); ok = (r >= 0) & (c >= 0) & (r < m.shape[0]) & (c < m.shape[1])
    quai = np.zeros(m.shape, bool); quai[r[ok], c[ok]] = True; quai &= ~m; i = ndi.distance_transform_edt(m, return_distances=False, return_indices=True); vers = quai[i[0], i[1]]               # eau : la terre la plus proche est-elle un quai ?
    b = np.concatenate([P - n * t for t in (0.5, 1.5, 2.5, 3.5)]); r, c = ((COTE + MARGE - b[:, 1]) / 2).astype(int), ((b[:, 0] + MARGE) / 2).astype(int); ok = (r >= 0) & (c >= 0) & (r < m.shape[0]) & (c < m.shape[1])
    pied = np.zeros(m.shape, bool); pied[r[ok], c[ok]] = True; pied &= m; j = ndi.distance_transform_edt(~m, return_distances=False, return_indices=True); return np.clip(ndi.gaussian_filter(np.where(m, vers, pied[j[0], j[1]]).astype(np.float32), 3.0) * 1.3 - 0.15, 0, 1)


def _devant(L):
    """Points de l'eau, à 12 cm du mur, tous les 50 cm : là, le terrain ne doit pas dépasser."""
    return [(p - q["n"][k] * 0.12, k) for q in L for p, k in [_dense(q)]]


def _dense(q):
    s = np.arange(0.25, q["l"].length, 0.5); return shapely.get_coordinates(shapely.line_interpolate_point(q["l"], s)), np.clip(np.searchsorted(q["s"], s), 0, len(q["s"]) - 1)


def _caches(ctx, L, W, H, terre):
    """Noeuds de terre à faire passer sous l'eau : ceux dont la maille, à cheval sur le bord, dessinerait une rampe devant le mur."""
    import relief
    Q = np.concatenate([p for p, _ in _devant(L)]); w = np.concatenate([q["w"][k] for q, (_, k) in zip(L, _devant(L))]); ok = ((Q >= 0) & (Q <= COTE)).all(1); Q, w = Q[ok], w[ok]; bas = np.zeros(ctx.Z.shape, bool); garde = ctx.Z
    if not len(Q):
        return bas
    for _ in range(5):
        ctx.Z = np.where(bas, np.maximum(W - CREUX, H - 4.9), garde); mal = relief.triangle(ctx, Q) > w - 0.12
        if not mal.any():
            break
        f = np.clip(Q[mal] / PAS, 0, ctx.N - 1.000001); i, j = f.astype(int).T; u, v = (f - f.astype(int)).T; b = u > v      # les trois sommets du triangle et leur poids
        T = np.stack([np.stack([j, i], 1), np.where(b[:, None], np.stack([j, i + 1], 1), np.stack([j + 1, i], 1)), np.stack([j + 1, i + 1], 1)], 1); p = np.stack([1 - np.maximum(u, v), np.abs(u - v), np.minimum(u, v)], 1)
        libre = terre[T[..., 0], T[..., 1]] & ~bas[T[..., 0], T[..., 1]]; k = np.where(libre, p, -1).argmax(1); bon = libre[np.arange(len(k)), k]; t = T[np.arange(len(k)), k][bon]
        if not len(t):
            break
        bas[t[:, 0], t[:, 1]] = True
    ctx.Z = garde; return bas


def _mailles_de(ctx, m):
    """Réunion des mailles de 5 m qui touchent les noeuds m."""
    j, i = np.nonzero(m); c = {(a + u, b + v) for a, b in zip(i, j) for u in (-1, 0) for v in (-1, 0) if 0 <= a + u < ctx.N - 1 and 0 <= b + v < ctx.N - 1}
    c = np.array(sorted(c)) * PAS; return shapely.union_all(shapely.box(c[:, 0], c[:, 1], c[:, 0] + PAS, c[:, 1] + PAS))


# ---------------------------------------------------------------- dessin

def _dessus(ctx, Q):
    """Hauteur de ce qui est dessiné au bord : la rue ou le parking s'ils vont jusque-là, le quai sinon."""
    from decor_parkings import hauteur, terrasse
    k = ctx.quais; vo = getattr(ctx, "voirie", None); z = hauteur(ctx, Q, k["q"])
    if vo is not None and 0 in vo.haut:
        for g, dz in ((vo.E0, 0.0), (vo.trottoirs, 0.12), (vo.bords, 0.0)):
            if not g.is_empty:
                m = shapely.contains_xy(_prete(g), *Q.T)
                if m.any():
                    zr = vo.haut[0].z(Q[m], 8.0, np.nan); z[m] = np.where(np.isfinite(zr), zr + dz, z[m])
    if getattr(ctx, "parkings", None):
        for j in np.flatnonzero(shapely.contains_xy(ctx.parkings_union, *Q.T)):
            t = terrasse(ctx, Q[j]); z[j] = hauteur(ctx, Q[j], t)[0] if t else z[j]
    return z


def _sols(ctx, L):
    """Sol de chaque segment de quai, lu dans la carte des sols à 2-5 m du bord et lissé le long du quai : 0 enrobé, 1 béton, 2 dallage."""
    for q in L:
        P = q["P"]; v = np.zeros((len(P), 3))
        for d in (1.5, 3.0, 4.5):
            X = P + q["n"] * d; r, c = np.clip(((COTE - X[:, 1]) / 2).astype(int), 0, COTE // 2 - 1), np.clip((X[:, 0] / 2).astype(int), 0, COTE // 2 - 1); s = ctx.sol[r, c]
            v += np.stack([s == 10, ~np.isin(s, (10, 19)), s == 19], 1)
        q["sol"] = ndi.uniform_filter1d(v, 61, axis=0, mode="nearest").argmax(1)


def construire(D):
    """Dernière étape du décor : le terrain passe sous le quai, puis sol, margelle et mur."""
    import decor_parkings as K
    import relief
    import routes_maille as rm
    ctx = D.ctx; k = getattr(ctx, "quais", None)
    if not k:
        return
    L, S, dessin = k["L"], k["S"], k["dessin"]; ctx.Zloin = ctx.Z; ctx.Z = np.where(k["bas"], np.minimum(ctx.Z, k["zbas"]), ctx.Z); shapely.prepare(S)
    K.hauteur(ctx, k["P"][:1], k["q"]); c = k["q"].get("contact")
    if c is not None:                                             # bords de chaussée en morceaux de 3 m : réunis, la distance se calcule cinq fois plus vite
        k["q"]["contact"] = shapely.simplify(shapely.line_merge(c), 0.01)

    def haut(w):                                                  # un sommet sert à six triangles
        u, i = np.unique(np.round(np.asarray(w, float).reshape(-1, 2) * 1000).astype(np.int64), axis=0, return_inverse=True); return K.hauteur(ctx, u / 1000.0, k["q"])[i.ravel()]
    _sols(ctx, L); vieux = float(np.percentile(ctx.mnt[::8, ::8], 90)) > 25                          # côte rocheuse : pierre ; ports de plaine : béton
    # --- un morceau de sol par segment droit, pour que joints et margelle suivent le bord
    M = {0: [], 1: [], 2: []}; marges, pris = [], []; tri = 0; faits = []
    for q in L:
        C = shapely.get_coordinates(shapely.segmentize(q["l"], 150.0)); sc = np.r_[0, np.cumsum(np.hypot(*np.diff(C, axis=0).T))]; d = np.diff(C, axis=0) / np.maximum(np.diff(sc), 1e-9)[:, None]; n = np.column_stack([-d[:, 1], d[:, 0]])
        for i in range(len(d)):
            a, b = C[i], C[i + 1]; ma, mb = (_mitre(n, j) for j in (i, i + 1)); g = Polygon([a, b, b + mb * (LARGE + 7), a + ma * (LARGE + 7)]); g = g if g.is_valid else Polygon([a, b, b + n[i] * LARGE, a + n[i] * LARGE])
            t = Polygon([a, b, b + mb * MARGELLE, a + ma * MARGELLE]); s = q["sol"][min(len(q["sol"]) - 1, int((sc[i] + sc[i + 1]) / 2))]
            if t.is_valid:
                marges.append((t, a, d[i], n[i], sc[i]))
            M[int(s)].append((g, a, d[i], n[i], sc[i]))
    bord = shapely.union_all([m[0] for m in marges]) if marges else Polygon(); fond_ = _poly(dessin.difference(bord), 0.02); utile = _poly(dessin.intersection(bord), 0.005); classes = {0: 10, 1: 18, 2: 19}
    for t, a, d, n, s0 in marges:
        g = _reste(t.intersection(utile), faits, 0.005)
        if g.is_empty:
            continue
        T, _ = K._maille(ctx, [g]); w = T - a; uv = np.dstack([w @ n * (0.145 / MARGELLE), w @ d + s0 % 300]); rm.pose(ctx, "trottoir", rm.leve(T, haut), uv, [0.5] * 3, rm.REV["trottoir"]); tri += len(T)
    faits = []
    for sorte, B in M.items():
        for g, a, d, n, s0 in B:
            g = _reste(g.intersection(fond_), faits, 0.02)
            if g.is_empty:
                continue
            T, _ = K._maille(ctx, [g]); tri += len(T); w = T - a
            if sorte == 2:
                rm.pose(ctx, "trottoir", rm.leve(T, haut), np.dstack([w @ n + 0.6, w @ d + s0 % 300]), [0.5] * 3, rm.REV["dalles"])
            else:
                rm.pose(ctx, "chaussee", rm.leve(T, haut), np.zeros((len(T), 3, 2)), [0.55, 1.0, 0.0], K.FAMILLE + 8 * sorte)
            pris.append((g, sorte))
    reste = _poly(fond_.difference(shapely.union_all(faits)) if faits else fond_, 0.02)
    if not reste.is_empty:
        s = max((0, 1), key=lambda s: sum(p.area for p, v in pris if v == s))
        T, _ = K._maille(ctx, [reste]); tri += len(T); rm.pose(ctx, "chaussee", rm.leve(T, haut), np.zeros((len(T), 3, 2)), [0.55, 1.0, 0.0], K.FAMILLE + 8 * s); pris.append((reste, s))
    ctx.peint_sol(_bande(L, -0.6), 18, partout=True)              # le relevé dépasse le bord de 55 cm : là, le sable du fond faisait pousser des touffes à la hauteur du quai
    for sorte in (0, 1, 2):
        g = [p for p, s in pris if s == sorte]
        if g:
            ctx.peint_sol(g, classes[sorte], partout=True)
    # --- le mur, et la bande sombre que l'eau mouille
    for q in L:
        X = shapely.get_coordinates(shapely.segmentize(q["l"], PAS)); G = np.stack([X[:-1], X[1:]], 1); d = G[:, 1] - G[:, 0]; lg = np.hypot(*d.T); G, d, lg = G[lg > 0.02], d[lg > 0.02], lg[lg > 0.02]
        if not len(G):
            continue
        n = np.column_stack([-d[:, 1], d[:, 0]]) / lg[:, None]; Q = (G + n[:, None] * 0.12).reshape(-1, 2); z = _dessus(ctx, Q).reshape(-1, 2); w = np.interp(shapely.line_locate_point(q["l"], shapely.points(G.reshape(-1, 2))), q["s"], q["w"]).reshape(-1, 2)
        rm._murets(ctx, "ouvrage", G, w + 0.28, z, rm.REV["pierre"] if vieux else 11, [0.60, 0.585, 0.55]); rm._murets(ctx, "ouvrage", G, w - 1.0, w + 0.28, 11, [0.27, 0.275, 0.235]); tri += 4 * len(G)
    # --- côté terre, une petite joue là où le terrain est plus bas que le sol du quai
    G = rm.segments(dessin, PAS); G = G[((G.mean(1) > 0) & (G.mean(1) < COTE)).all(1)]
    if len(G):
        d = G[:, 1] - G[:, 0]; n = np.column_stack([d[:, 1], -d[:, 0]]) / (np.hypot(*d.T)[:, None] + 1e-9); m = G.mean(1); bords = shapely.MultiLineString([q["l"] for q in L]); joue = (shapely.distance(shapely.points(m), bords) > 0.3) & (shapely.distance(shapely.points(m + n * 0.2), _prete(k["dur"])) > 0.02)
        G, n = G[joue], n[joue]; Q = G.reshape(-1, 2); z = haut(Q).reshape(-1, 2); t = np.minimum(relief.triangle(ctx, Q), relief.triangle(ctx, Q + np.repeat(n, 2, 0) * 0.3)).reshape(-1, 2); v = (z - t).max(1)
        for c, couche in (((v > 0.005) & (v < 0.5), "bordure"), (v >= 0.5, "ouvrage")):
            if c.any():
                rm._murets(ctx, couche, G[c], np.minimum(t[c], z[c]) - 0.2, z[c], rm.REV["beton"] if couche == "bordure" else rm.REV["pierre"], [0.45] * 3); tri += 2 * int(c.sum())
    _releve(ctx, k)
    ctx.journal(f"quais : {tri} triangles, enrobé {sum(p.area for p, s in pris if s == 0):.0f}, béton {sum(p.area for p, s in pris if s == 1):.0f}, dallage {sum(p.area for p, s in pris if s == 2):.0f} m2 ; {'pierre' if vieux else 'béton'} ; terrain devant le mur : {_depasse(ctx, L)}")


def _reste(g, faits, mini):
    """Ce que les morceaux déjà posés laissent de g ; le range avec eux."""
    if faits and not g.is_empty:
        k = np.flatnonzero(shapely.intersects(np.array(faits, dtype=object), g))
        if len(k):
            g = g.difference(shapely.union_all([faits[i] for i in k]))
    g = _poly(g, mini)
    if not g.is_empty:
        faits.append(g)
    return g


def _mitre(n, i):
    """Direction, par mètre de recul, du sommet i d'une ligne dont les segments ont les normales n."""
    if i == 0 or i == len(n):
        return n[0] if i == 0 else n[-1]
    m = n[i - 1] + n[i]; c = float(m @ n[i]); return m / c if c > 0.35 else n[i]


def _depasse(ctx, L):
    import relief
    Q = np.concatenate([p for p, _ in _devant(L)]); w = np.concatenate([q["w"][k] for q, (_, k) in zip(L, _devant(L))]); ok = ((Q >= 0) & (Q <= COTE)).all(1); t = relief.triangle(ctx, Q[ok]) - w[ok]
    return f"{int((t > 0).sum())} points sur {len(t)} hors de l'eau" if len(t) else "aucun"


def _releve(ctx, k):
    """Le quai s'ajoute au relevé des parkings : une seule table pour le jeu, dans l'ordre des carreaux."""
    import decor_parkings as K
    avant = getattr(ctx, "parkings", None) or [], getattr(ctx, "parkings_union", None); S = k["S"] if not avant[0] else _poly(k["S"].difference(avant[1]), 0.05)
    ctx.parkings = [*avant[0], *[dict(S=g, plan=k["plan"], contact=k["q"].get("contact")) for g in shapely.get_parts(S) if g.geom_type == "Polygon" and g.area > 0.05]]; ctx.parkings_union = S if not avant[0] else shapely.union_all([avant[1], S]); shapely.prepare(ctx.parkings_union)
    try:
        K._releve(ctx)
    finally:
        ctx.parkings, ctx.parkings_union = avant
        if avant[1] is None:
            del ctx.parkings_union
