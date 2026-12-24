"""Clôtures, murs, haies et portails : ceux qui existent vraiment. Le relevé (v2/departement/clotures.py) les lit sur le nuage laser de l'IGN, dans la BD TOPO et dans
OpenStreetMap ; ici on les pose à leur vraie place, coupés par tout ce qui se roule, par les bâtiments et par les cours goudronnées. Rien n'est tiré au sort, sauf la teinte.
Genres de clôture (relus par v2/jeu/src/objets/clotures.js) : 0 mur enduit, 1 muret et grille, 2 grillage, 3 haie, 4 mur de pierre, 5 palissade, 6 muret et haie, 7 lisses de bois."""
import math, os, sys
import numpy as np
import shapely
from shapely.geometry import LineString, Polygon
import roulable

sys.path.append(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "departement"))
import clotures  # noqa: E402

MUR, GRILLE, GRILLAGE, HAIE, PIERRE, BOIS, MURHAIE, LISSES = range(8)
VOISINES, LASER, TOPO, OSM = range(4)
GOUDRON = (10, 18)                                              # bitume, béton


def jardins(D):
    ctx = D.ctx
    D.devant = _devantures(D)
    R = clotures.lis(ctx.COM, ctx.ix, ctx.iy)
    if R is None:
        ctx.journal("clôtures : bloc absent du relevé laser, seulement les murs de la BD TOPO")
        return _murs_topo(D)
    S = R["segments"]
    if not len(S):
        return
    G = shapely.linestrings(S.reshape(-1, 2, 2))
    teinte = _teintes(D, G)
    genre, preuve = R["genre"], R["preuve"]
    enceintes = [q.simplify(0.5).boundary.buffer(2.0) for g, _ in ctx.couche("cimetiere", True) for q in shapely.get_parts(shapely.force_2d(g)) if q.area >= 200]       # murs déjà posés par decor_lieux
    obstacles = [D.devant] + enceintes + ([shapely.union_all([b.buffer(0.2) for b in D.B.bati])] if D.B.bati else [])
    gene = shapely.union_all([g for g in obstacles if not g.is_empty] or [Polygon()])
    shapely.prepare(gene)
    pose = coupe = 0.0
    for k, ln in enumerate(G):
        q = ln
        if shapely.intersects(gene, q):
            q = q.difference(gene)
        for part in shapely.get_parts(q):
            if preuve[k] == VOISINES and q is not ln and part.length < 2.5:
                continue                                        # un reste de limite supposée entre deux maisons mitoyennes
            for ab in _hors_goudron(ctx, part, preuve[k], int(genre[k]) in (HAIE, MURHAIE)):
                pose += _pose(D, ab[0], ab[1], int(genre[k]), float(R["hauteur"][k]), teinte[k])
        coupe += ln.length
    n = _portails(D, R["portails"])
    ctx.journal(f"clôtures relevées : {len(S)} ({coupe / 1000:.1f} km), posées {pose / 1000:.1f} km, portails {n}")


def _teintes(D, G):
    """Une teinte par propriété : la parcelle bâtie qui borde la clôture. Seul tirage restant, tiré des coordonnées."""
    ctx = D.ctx
    P = [q for g, _ in ctx.couche("cadastre") for q in shapely.get_parts(shapely.force_2d(g)) if q.geom_type == "Polygon" and q.area > 60]
    t = np.zeros(len(G), int)
    if P:
        aire = np.array([p.area for p in P])
        i, j = shapely.STRtree(P).query(shapely.line_interpolate_point(G, 0.5, normalized=True), predicate="dwithin", distance=1.5)
        o = np.lexsort((aire[j], i)); i, j = i[o], j[o]
        if len(i):
            pr = np.r_[True, np.diff(i) != 0]
            tire = {}
            for a, b in zip(i[pr], j[pr]):
                if b not in tire:
                    tire[b] = int(ctx.alea(*P[b].centroid.coords[0], 21).integers(6))
                t[a] = tire[b]
    return t


def _hors_goudron(ctx, ln, preuve, haie=False):
    """Morceaux d'une clôture qui ne traversent pas du goudron (des deux côtés, sans que ce soit la rue). Supposée : ni cour ni parking. Vue par le laser : seulement l'intérieur d'un parking connu,
    où une rangée de voitures passe pour un mur (une haie entre deux rangées reste, si le parking dessiné s'arrête à son pied). Tracée par la BD TOPO ou OpenStreetMap : laissée entière."""
    L = ln.length
    if ln.geom_type != "LineString" or L < 0.5:
        return []
    a, b = (np.array(c) for c in (ln.coords[0], ln.coords[-1])); u = (b - a) / L
    if preuve in (TOPO, OSM):
        return [(a, b)]
    n = max(1, int(L / 0.5)); s = (np.arange(n) + 0.5) / n; P = a + (b - a) * s[:, None]; m = np.array([-u[1], u[0]]) * 2.2
    dur = np.ones(n, bool) if preuve == VOISINES else shapely.contains_xy(_parkings(ctx), *P.T)
    pk = getattr(ctx, "parkings_union", None); plein = np.zeros(n, bool)
    if pk is not None and not pk.is_empty and not haie and shapely.intersects(pk, ln):      # en plein parking dessiné, à plus de 1,2 m du bord
        plein = np.all([shapely.contains_xy(pk, *(P + k).T) for k in (m * 0.55, -m * 0.55)], axis=0)
    for q in (P + m, P - m):
        if not dur.any():
            break
        dans = ((q >= 0) & (q < ctx.COTE)).all(1)
        i, j = np.clip(((ctx.COTE - q[:, 1]) / 2).astype(int), 0, ctx.sol.shape[0] - 1), np.clip((q[:, 0] / 2).astype(int), 0, ctx.sol.shape[1] - 1)
        dur &= dans & np.isin(ctx.sol[i, j], GOUDRON) & ~_rue(ctx, q)
    dur |= plein
    if not dur.any():
        return [(a, b)]
    f = np.flatnonzero(np.diff(np.r_[0, (~dur).astype(int), 0]))
    return [(a + (b - a) * i / n, a + (b - a) * j / n) for i, j in zip(f[::2], f[1::2]) if (j - i) * L / n > 0.8]


def _parkings(ctx):
    """Intérieur des parkings connus (leur bord garde ses murs)."""
    if not hasattr(ctx, "_dans_parking"):
        G = [g for g, p in ctx.couche("equipement_de_transport", True) if p.get("nature") == "Parking" and "souterrain" not in str(p.get("nature_detaillee"))]
        if os.path.exists(os.path.join(ctx.COM, "parkings.geojson")):
            G += [g for g, _ in ctx.couche("parkings", True)]
        ctx._dans_parking = shapely.union_all([shapely.force_2d(g).buffer(-2.0) for g in G if g.area > 100] or [Polygon()]); shapely.prepare(ctx._dans_parking)
    return ctx._dans_parking


def _rue(ctx, P):
    """Chaussée, trottoir ou bas-côté dessinés."""
    if not hasattr(ctx, "_rue"):
        vo = getattr(ctx, "voirie", None)
        ctx._rue = shapely.union_all([roulable.surface(ctx)] + ([vo.trottoirs, vo.bords, vo.accotements] if vo is not None and vo.voies else []))
        shapely.prepare(ctx._rue)
    return shapely.contains_xy(ctx._rue, *P.T) if not ctx._rue.is_empty else np.zeros(len(P), bool)


def _devantures(D):
    """Ce qui s'étend devant les commerces et les mairies : ni mur ni grille entre la vitrine et la rue."""
    S = []
    lieux = [(c[0], c[1], c[3], c[4] / 2 + 2.5, 13) for c in D.commerces]
    mairies = np.reshape(D.o.get("mairie", []), (-1, 5))
    for x, y, cap, demi, prof in lieux + [(m[0], m[1], m[3], 5, 13) for m in mairies]:
        n, t = np.array([math.cos(cap), math.sin(cap)]), np.array([-math.sin(cap), math.cos(cap)])
        S.append(Polygon([np.array([x, y]) + n * a + t * b for a, b in ((-1, -demi), (prof, -demi), (prof, demi), (-1, demi))]))
    u = shapely.union_all(S) if S else Polygon()
    shapely.prepare(u)
    return u


def _pose(D, p0, p1, genre, ha, teinte):
    """Pose une clôture hors de toute surface roulable, coupée tous les 6 m pour suivre le terrain, et inscrit les murs dans les obstacles. Renvoie la longueur posée."""
    C, fait = D.ctx.COTE, 0.0
    if math.hypot(p1[0] - p0[0], p1[1] - p0[1]) < 0.3:
        return 0.0
    loin = roulable.cases(D.ctx, 0.35)                          # une case d'un mètre ne déborde pas sur la rue
    for a, b in roulable.longe(D.ctx, p0, p1):
        L = float(np.hypot(*(b - a)))
        if L < 0.3:
            continue
        u = (b - a) / L
        n = max(1, int(math.ceil(L / 6)))
        for k in range(n):
            D.cloture(a + (b - a) * k / n, a + (b - a) * (k + 1) / n, genre, ha, teinte)
        fait += L
        for s in np.arange(0.4, L, 0.7):
            x, y = a + u * s
            i, j = int(x // 1), int(y // 1)
            if 0 <= i < C and 0 <= j < C and not loin[C - 1 - j, i]:
                D.ctx.occ[C - 1 - j, i] = True
    return fait


def _portails(D, P):
    """Portails relevés : dans les ouvertures vues par le laser, ou en face de l'allée du garage. Une voiture stationne parfois dans l'allée."""
    from decor_rue import _gare
    ctx, n = D.ctx, 0
    bu = shapely.STRtree(D.B.bati) if D.B.bati else None
    for x, y, cap, larg, sorte in P:
        h = ctx.alea(x, y, 23)
        for r in (0, 0.4, 0.8, 1.2, 1.6):                       # la rue du jeu déborde un peu : le portail recule avec son mur
            if not roulable.gene_portail(ctx, x - math.cos(cap) * r, y - math.sin(cap) * r, cap):
                x, y = x - math.cos(cap) * r, y - math.sin(cap) * r; break
        if not D.pose("piliers" if sorte else "portail", x, y, None, cap, int(h.integers(6))):
            continue
        n += 1
        v = np.array([math.cos(cap), math.sin(cap)]); t = np.array([-v[1], v[0]])       # v regarde la rue
        for f in (4.4, 5.6):
            c = np.array([x, y]) - v * f
            r = Polygon([c + t * i + v * j for i, j in ((-1.1, -2.4), (1.1, -2.4), (1.1, 2.4), (-1.1, 2.4))])
            if h.random() < 0.45 and ctx.dedans(*c) and (bu is None or not len(bu.query(r, predicate="intersects"))) and not roulable.dedans(ctx, [c, c + v * 2.4], 0.5).any():
                _gare(D, *c, ctx.z1(*c), cap + (math.pi if h.random() < 0.7 else 0), h)
                break
    return n


def _murs_topo(D):
    """Secours, pour un bloc que le laser n'a pas couvert : murs et clôtures de la BD TOPO, à hauteur courante."""
    ctx = D.ctx
    TYPES = {"Mur de pierres sèches": (PIERRE, 0.9), "Mur": (PIERRE, 1.2), "Mur de soutènement": (PIERRE, 1.2), "Culture en terrasse": (PIERRE, 0.9), "Clôture": (GRILLAGE, 1.5)}
    for g, p in ctx.couche("construction_lineaire", True):
        q = TYPES.get(p.get("nature_detaillee")) or TYPES.get(p.get("nature"))
        if not q or not g.intersects(ctx.cadre):
            continue
        for ln in shapely.get_parts(shapely.force_2d(g).simplify(0.3)):
            C = np.asarray(ln.coords)
            for a, b in zip(C[:-1], C[1:]):
                _pose(D, a, b, *q, 0)


ETAPES = [jardins]
