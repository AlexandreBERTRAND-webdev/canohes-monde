"""Parkings : une vraie surface plane à bords droits, avec ses bordures, ses places peintes là où elles sont, ses voitures, ses ombrières et ses abris à chariots.

- Contours : communs/parkings.geojson (IGN, OpenStreetMap, BD TOPO) ; matière du sol : nature_sol_dur (un parking de gravier, de sable ou de terre reste au terrain).
- Places : communs/parkings_places.json, lues une fois pour tout le département sur l'orthophoto à 20 cm (v2/departement/parkings_places.py).
- Surface : couche `chaussee`, famille 3 (rendu/routes.js) : sty = 192 + sorte + 8 x revêtement ; sorte 0 = sol courant, 1 = rangée de places, 2 = places handicapées, 3 = zébra ;
  revêtement 0 = enrobé, 1 = béton, 2 = pavés. col = (âge, largeur réelle d'une place / 10, longueur réelle / 10) ; uv = 8 x (profondeur ramenée à 5 m, rang de la place x 2,5 m - 60).
  Le jeu dessine les traits : ils restent nets et ne coûtent aucun triangle.
- Hauteur : un parking est fait d'une ou plusieurs terrasses presque planes (decor_terrasses.py) ; le terrain passe dessous, les talus restent au terrain."""
import json, math, os
import numpy as np
import shapely
from shapely import affinity
from scipy import ndimage as ndi
from shapely.geometry import LineString, Polygon
import decor_terrasses as T_
import nature_sol_dur as N
import relief
import roulable
from nature_outils import lis, niveau

FAMILLE, HAUT, H_BORDURE, MAX_RANG = 192, 0.03, 0.12, 46
RACC = 6.0                                                       # raccord en pente douce avec la chaussée voisine, en m
MITRE = dict(join_style="mitre", mitre_limit=2.5)


def _morceaux(g, mini=0.0):
    return [q for q in getattr(g, "geoms", [g]) for q in getattr(q, "geoms", [q]) if q.geom_type == "Polygon" and q.area > mini]


# ---------------------------------------------------------------- préparation : avant les routes et la nature

def preparer(ctx):
    """Contour dessiné de chaque parking dur, relief lissé dessous. Les routes n'y posent plus d'accotement."""
    ctx.parkings = []
    vo = getattr(ctx, "voirie", None); e = N.lecture(ctx)
    if not e.pk:
        return
    if vo is not None:
        _rend(ctx, vo, e)
    plein = [vo.E0, vo.trottoirs, vo.bords, vo.plateforme] + [i["poly"] for i in vo.ilots] + [vo.E[n] for n in vo.E if n < 0] if vo is not None else []
    plein = [q for g in plein if g is not None and not g.is_empty for q in _morceaux(g)] + [g.buffer(0.05, **MITRE) for g, _ in ctx.couche("batiment")]
    A = shapely.STRtree(plein); pris = []
    for i, (g, p) in enumerate(e.pk):
        if not g.intersects(ctx.cadre_m) or not (g := _dur(e, i, g)):
            continue
        S = g.simplify(0.3)
        pres = [plein[k] for k in A.query(S.buffer(3), predicate="intersects")] + [q["S"] for q in pris if q["S"].intersects(S)]
        U = shapely.union_all(pres) if pres else Polygon()
        # une bande d'un ou deux mètres entre le parking et la rue est rarement autre chose que de l'enrobé : on ferme la fente si la photo est d'accord
        if not U.is_empty:
            plat = lambda g: shapely.MultiPolygon(_morceaux(g))                      # sur une grille, GEOS refuse un mélange de surfaces et de lignes
            V = plat(shapely.union_all([plat(S), plat(U.intersection(shapely.box(*S.buffer(8).bounds)))], grid_size=0.001))          # au millimètre : sans grille, GEOS échoue parfois sur deux bords presque confondus (345_3088)
            fente = plat(plat(V.buffer(1.3, **MITRE).buffer(-1.3, **MITRE)).difference(V, grid_size=0.001)).intersection(S.buffer(3.0), grid_size=0.001)
            bons = [q for q in _morceaux(fente, 0.05) if _part(ctx, e, q.buffer(0.8), (N.BIT, N.CLA, N.GRA)) > 0.5]
            S = shapely.union_all([S] + [q.buffer(0.02, **MITRE) for q in bons]).difference(U)
        iles = _iles(ctx, e, i, g)
        if iles:
            S = S.difference(shapely.union_all(iles))
        S = S.buffer(-0.3, **MITRE).buffer(0.3, **MITRE).simplify(0.08)
        S = shapely.union_all(_morceaux(S, 10.0) or [Polygon()])
        if S.is_empty:
            continue
        pris.append(dict(i=i, g=g, p=p, S=S, mat=int(e.matiere[i]) if e.matiere[i] in (N.BIT, N.CLA) else N.BIT, age=float(e.age[i])))
    if not pris:
        return
    if vo is not None and not vo.accotements.is_empty:
        dans = vo.accotements.intersection(shapely.union_all([q["g"] for q in pris]).buffer(0.2))
        doux = [q for q in _troncons(dans) if _marche(ctx, vo, q) < 0.45]
        if doux:
            zone = shapely.union_all(doux); vo.accotements = shapely.union_all(_morceaux(vo.accotements.difference(zone.buffer(0.02)), 0.05) or [Polygon()])
            for q in pris:                                        # la bande rendue par l'accotement rejoint le parking
                z = zone.intersection(q["g"].buffer(0.2)).difference(vo.E0)
                if not z.is_empty:
                    q["S"] = shapely.union_all(_morceaux(shapely.union_all([q["S"], z.buffer(0.03, **MITRE)]).difference(vo.E0).difference(shapely.union_all([w["S"] for w in pris if w is not q and w["S"].intersects(z)] or [Polygon()])), 10.0) or [Polygon()])
    _terrasses(ctx, vo, e, pris)


def _terrasses(ctx, vo, e, pris):
    """Une entrée de ctx.parkings par terrasse : contour, plan. Ce qui est raide reste au terrain, en talus d'herbe."""
    out, raide = [], []
    for q in pris:
        if q["S"].is_empty:
            continue
        L, talus = T_.coupe(ctx, q["S"])
        out += [dict(q, S=S, plan=plan) for S, plan in L if S.area > 6]
        if L and not talus.is_empty:
            raide += _morceaux(talus, 1.0)
    ctx.parkings = out; ctx.parkings_talus = raide
    if not out:
        return
    ctx.parkings_union = shapely.union_all([q["S"] for q in out]); shapely.prepare(ctx.parkings_union); ctx.parkings_arbre = shapely.STRtree([q["S"] for q in out])
    if vo is not None and not hasattr(vo, "contour"):
        import routes_maille
        vo.contour = routes_maille.Contour(vo.contour0)
    perce = T_.creuse(ctx, out, hauteur)
    if raide:                                                     # la photo lit parfois du bitume sous les arbres d'un talus : il n'y en a pas
        from nature_outils import plaque
        m = plaque(raide) & (e.ids > 0) & np.isin(e.k, (N.BIT, N.CLA, N.GRA)); e.k[m] = N.VEG
    ctx.journal(f"parkings : {len(out)} terrasses pour {len(pris)} parkings, {sum(t.area for t in raide):.0f} m2 de talus laissés au terrain, {perce} points percés")


def _rend(ctx, vo, e):
    """Rend au parking l'espace entre ses allées, où les routes voient des terre-pleins et des trottoirs ; un îlot planté sur la photo reste un îlot."""
    P = [d for i, (g, _) in enumerate(e.pk) if g.intersects(ctx.cadre_m) and (d := _dur(e, i, g))]
    if not P:
        return
    A = shapely.STRtree(P); gardes, n = [], 0
    for q in vo.ilots:
        t = q["poly"]; pres = [P[k] for k in A.query(t, predicate="intersects")] if q["genre"] in ("ilot", "terreplein") and q.get("ras") is None else []      # le centre d'un mini rond-point reste au milieu du parking
        if pres and shapely.union_all(pres).intersection(t).area > 0.8 * t.area:
            x0, y0, x1, y1 = t.bounds; x, y = (v.ravel() for v in np.meshgrid(np.arange(x0 + 0.5, x1, 1.0), np.arange(y0 + 0.5, y1, 1.0))); m = shapely.contains_xy(t, x, y); k = lis(ctx, e.k, x[m], y[m], 2.0, 0)
            if len(k) and np.mean(k == N.VEG) < 0.5 and (t.area > 160 or np.mean(k == N.BIT) > 0.5):
                n += 1; continue
        gardes.append(q)
    vo.ilots = gardes
    dans = shapely.union_all(P); coeur = dans.buffer(-2.5); aire = 0.0
    for nom in ("trottoirs", "bords"):                            # le trottoir de la rue, au bord du parking, reste ; celui des allées s'en va
        T = getattr(vo, nom); c = T.intersection(coeur) if not T.is_empty else T
        if not c.is_empty and c.area > 1:
            z = c.buffer(3.0).intersection(dans); aire += T.intersection(z).area
            setattr(vo, nom, shapely.union_all([w for w in _morceaux(T.difference(z)) if w.buffer(-0.25).area > 0.5] or [Polygon()]))
    if n or aire:
        ctx.journal(f"parkings : {n} faux terre-pleins et {aire:.0f} m2 de trottoirs d'allées rendus")


def _dur(e, i, g):
    """Partie dure du parking i, None s'il est de grave, de terre ou de sable."""
    dur = e.matiere[i] in (N.BIT, N.CLA); Z = [z for m, z in e.zones.get(i, ()) if (m in (N.BIT, N.CLA)) != dur]
    if not dur and not Z:
        return None
    g = shapely.make_valid(shapely.force_2d(g)); g = g.difference(shapely.union_all(Z)) if dur else g.intersection(shapely.union_all(Z))
    return shapely.union_all(_morceaux(g, 5.0)) if _morceaux(g, 5.0) else None


def _part(ctx, e, g, matieres):
    """Part d'une petite surface lue dans ces matières."""
    c = g.centroid; P = np.array([[c.x, c.y]] + [list(q.coords[0]) for q in (g.representative_point(),)])
    return float(np.isin(lis(ctx, e.k, P[:, 0], P[:, 1], 2.0, 0), matieres).mean())


def _iles(ctx, e, i, g):
    """Îlots plantés du parking, vus sur la photo : contours droits."""
    from rasterio import features
    from rasterio.transform import from_origin
    from contexte import COTE, MARGE
    x0, y0, x1, y1 = g.bounds; r0, r1, c0, c1 = max(0, int((COTE + MARGE - y1) // 2) - 1), int((COTE + MARGE - y0) // 2) + 2, max(0, int((x0 + MARGE) // 2) - 1), int((x1 + MARGE) // 2) + 2
    m = (e.ids[r0:r1, c0:c1] == i + 1) & (e.k[r0:r1, c0:c1] == N.VEG)
    if m.sum() < 4:
        return []
    out = []
    for q, v in features.shapes(m.astype(np.uint8), mask=m, transform=from_origin(c0 * 2 - MARGE, COTE + MARGE - r0 * 2, 2, 2)):
        q = shapely.geometry.shape(q)
        if q.area < 15:
            continue
        r = shapely.minimum_rotated_rectangle(q); s = r.buffer(-0.35, **MITRE) if q.area > 0.62 * r.area else q.buffer(1.2).buffer(-1.9).simplify(0.9)
        out += _morceaux(s.intersection(g.buffer(1.0)), 5.0)
    return out


def _troncons(g, pas=12.0):
    """Coupe une longue bande en tronçons de 12 m : un seul talus au bout ne condamne pas toute la longueur."""
    out = []
    for q in _morceaux(g, 0.05):
        x0, y0, x1, y1 = q.bounds
        if max(x1 - x0, y1 - y0) < 1.5 * pas:
            out.append(q); continue
        x, y = np.meshgrid(np.arange(math.floor(x0 / pas), math.ceil(x1 / pas)) * pas, np.arange(math.floor(y0 / pas), math.ceil(y1 / pas)) * pas); c = shapely.box(x.ravel(), y.ravel(), x.ravel() + pas, y.ravel() + pas); shapely.prepare(q)
        out += [w for v in shapely.intersection(c[shapely.intersects(q, c)], q) for w in _morceaux(v, 0.05)]
    return out


def _marche(ctx, vo, q):
    """Plus grand écart de hauteur entre la route et le terrain au droit d'un morceau d'accotement."""
    P = shapely.get_coordinates(q); z = vo.haut[0].z(P, 6.0, np.nan); t = relief.triangle(ctx, P)
    return float(np.nanmax(np.abs(z - t))) if np.isfinite(z).any() else 9.0


# ---------------------------------------------------------------- surface

def hauteur(ctx, Q, q=None):
    """Hauteur de la surface dessinée de la terrasse q (sinon celle qui porte chaque point, le terrain à défaut) : son plan, qui rejoint la chaussée quand elle est toute proche et à peu près de niveau."""
    Q = np.atleast_2d(np.asarray(Q, float))
    if q is None:
        r = relief.triangle(ctx, Q) + HAUT
        if getattr(ctx, "parkings", None):
            i, j = ctx.parkings_arbre.query(shapely.points(Q), predicate="intersects")
            for k in np.unique(j):
                r[i[j == k]] = hauteur(ctx, Q[i[j == k]], ctx.parkings[k])
        return r
    vo = getattr(ctx, "voirie", None); t = T_.plan_en(ctx, q["plan"], Q)
    if vo is None or 0 not in vo.haut or not hasattr(vo, "contour"):
        return t
    if "contact" not in q:                                       # bords de chaussée que la terrasse touche vraiment : une rue derrière un mur ne la tire pas
        import routes_maille
        x0, y0, x1, y1 = q["S"].bounds
        if not hasattr(vo, "_segs"):
            vo._segs = routes_maille.segments(vo.contour0, 3.0); vo._segs_arbre = shapely.STRtree(shapely.linestrings(vo._segs)) if len(vo._segs) else None
        k = vo._segs_arbre.query(shapely.box(x0 - 1, y0 - 1, x1 + 1, y1 + 1)) if vo._segs_arbre is not None else []; m = vo._segs[k].mean(1) if len(k) else np.zeros((0, 2)); k = np.asarray(k)[shapely.distance(shapely.points(m), q["S"]) < 0.25] if len(k) else []
        q["contact"] = shapely.multilinestrings(shapely.linestrings(vo._segs[k])) if len(k) else None
    if q["contact"] is None:
        return t
    d = shapely.distance(shapely.points(Q), q["contact"]); z = vo.haut[0].z(Q, RACC + 2, np.nan); e = np.where(np.isfinite(z), z - 0.006 - t, 9.0); w = np.clip(1 - d / RACC, 0, 1)
    return t + w * w * (3 - 2 * w) * np.where(np.abs(e) < 0.7, e * np.clip((0.7 - np.abs(e)) / 0.3, 0, 1), 0)


def pied(ctx, x, y):
    """Altitude du pied d'un objet : la surface du parking s'il est dessus, le terrain sinon (il passe plus bas sous un parking)."""
    q = terrasse(ctx, (x, y)); return float(hauteur(ctx, (x, y), q)[0]) if q else ctx.z1(x, y)


def _releve(ctx):
    """Hauteur des parkings pour le jeu (noyau/surfaces.js) : par carreau de 5 m du relief, 25 bits (le mètre carré est-il sur la terrasse ?) et l'écart entre la surface et le terrain aux quatre coins, par 2 cm.
    Deux terrasses dans un carreau : deux lignes de suite. Sans cela, la voiture du joueur roulerait sur le terrain, plus bas que l'enrobé au bord d'un mur."""
    pas, n = int(ctx.PAS), ctx.N - 1; I, M, H = [], [], []; a, b = (v.ravel() for v in np.meshgrid(np.arange(5) + 0.5, np.arange(5) + 0.5)); bits = 1 << np.arange(25)
    for q in ctx.parkings:
        S = q["S"].buffer(0.55); x0, y0, x1, y1 = S.bounds; i, j = (v.ravel() for v in np.meshgrid(np.arange(max(0, int(x0 // pas)), min(n, int(x1 // pas) + 1)), np.arange(max(0, int(y0 // pas)), min(n, int(y1 // pas) + 1))))
        if not len(i):
            continue
        P = np.stack([i[:, None] * pas + a, j[:, None] * pas + b], -1); shapely.prepare(S); shapely.prepare(q["S"]); m = shapely.contains_xy(S, P[..., 0], P[..., 1]); m &= shapely.contains_xy(q["S"], P[..., 0], P[..., 1]) | ~shapely.contains_xy(ctx.parkings_union, P[..., 0], P[..., 1]); k = m.any(1); i, j, P, m = i[k], j[k], P[k], m[k]
        if not len(i):
            continue
        C = np.stack([np.column_stack([i + u, j + v]) for u, v in ((0, 0), (1, 0), (0, 1), (1, 1))], 1); w = np.column_stack([(5 - a) * (5 - b), a * (5 - b), (5 - a) * b, a * b]) / 25.0
        z = hauteur(ctx, C.reshape(-1, 2) * pas, q).reshape(-1, 4); f = hauteur(ctx, P[m], q) - (z @ w.T)[m]; e = np.bincount(np.nonzero(m)[0], f, len(i)) / m.sum(1)      # près d'une rue, la surface se courbe : on recale sur les mètres carrés vraiment dessus
        I.append(j * n + i); M.append((m * bits).sum(1)); H.append(np.round((z + e[:, None] - ctx.Z[C[..., 1], C[..., 0]]) / 0.02).clip(0, 255))
    if I:
        I, M, H = np.concatenate(I), np.concatenate(M), np.concatenate(H); o = np.argsort(I, kind="stable"); ctx.meta["pkz"] = dict(i=I[o].astype("<u4"), m=M[o].astype("<u4"), h=H[o].astype("u1").ravel())


def terrasse(ctx, p):
    """Terrasse qui porte le point p, ou None."""
    k = ctx.parkings_arbre.query(shapely.Point(*p), predicate="intersects") if getattr(ctx, "parkings", None) else []
    return ctx.parkings[k[0]] if len(k) else None


def _maille(ctx, G):
    """Coupe des polygones le long des triangles du terrain. Rend (triangles plans (n, 3, 2), rang du polygone)."""
    import routes_maille
    pas = ctx.PAS; T, R = [], []; zone = shapely.box(-0.5, -0.5, ctx.COTE + 0.5, ctx.COTE + 0.5)
    for r, g in enumerate(G):
        for q in _morceaux(g.intersection(zone), 0.02):
            shapely.prepare(q); x0, y0, x1, y1 = q.bounds; I, J = np.meshgrid(np.arange(math.floor(x0 / pas), math.ceil(x1 / pas)), np.arange(math.floor(y0 / pas), math.ceil(y1 / pas))); x, y = I.ravel() * pas, J.ravel() * pas
            c = shapely.box(x, y, x + pas, y + pas); m = shapely.intersects(q, c); x, y, c = x[m], y[m], c[m]; pl = shapely.contains(q, c)
            a, b, d, f = (np.column_stack(v) for v in ((x, y), (x + pas, y), (x + pas, y + pas), (x, y + pas)))
            demi = np.concatenate([np.stack([a, b, d], 1), np.stack([a, d, f], 1)]); pl2 = np.r_[pl, pl]
            T.append(demi[pl2]); n = pl2.sum(); bord = demi[~pl2]
            if len(bord):
                C = shapely.intersection(shapely.polygons(np.concatenate([bord, bord[:, :1]], 1)), q); C = np.array([w for g_ in C for w in _morceaux(g_, 0.004)], dtype=object)
                if len(C):
                    t = routes_maille.delaunay(shapely.multipolygons(C)) if len(C) > 1 else routes_maille.delaunay(C[0]); T.append(t); n += len(t)
            R.append(np.full(n, r))
    return (np.concatenate(T), np.concatenate(R)) if T else (np.zeros((0, 3, 2)), np.zeros(0, int))


def _code(sorte, mat, sur):
    return FAMILLE + sorte + 8 * (0 if mat == N.BIT else 2 if sur in ("paving_stones", "sett", "cobblestone") else 1)


def _signes(s):
    """« .o3b » -> [[".", 0], ["o", 3], ["b", 0]] : signe de chaque place et teinte de la voiture."""
    S = []
    for ch in s:
        if ch.isdigit():
            S[-1][1] = int(ch)
        else:
            S.append([ch, 0])
    return S


def _rangees(ctx, q, connues):
    """Rangées du parking tenues dans son contour : [(origine, u (une place), v (profondeur), signes [(signe, teinte)])], découpées là où une place ne tient pas."""
    out = []
    for x, y, cr, cp, l, L, s, src in connues:
        u, v = np.array([math.cos(cr), math.sin(cr)]) * l, np.array([math.cos(cp), math.sin(cp)]) * L; S = _signes(s)
        o = np.array([x - ctx.XO, y - ctx.YO]) - u / 2; n = len(S); k = np.arange(n)[:, None]
        C = np.stack([o + u * k, o + u * (k + 1), o + u * (k + 1) + v, o + u * k + v, o + u * k], 1); P = shapely.polygons(C); ok = shapely.area(shapely.intersection(P, q["S"])) > 0.93 * shapely.area(P); ok &= np.array([c[0] != "x" for c in S])
        i = 0
        while i < n:
            j = i
            while j < n and ok[j] and j - i < MAX_RANG:
                j += 1
            if j > i:
                out.append((o + u * i, u, v, S[i:j]))
            i = max(j, i + 1)
    return out


def _lues(ctx, q, lu):
    """Rangées lues sur la photo, et celles que cachent les ombrières : dessous, deux rangées dos à dos (une seule si le toit fait moins de 9 m), aussi remplies que le reste du parking."""
    L = (lu.get(q["p"]["id"]) or {}).get("r", []); O = N.ombrieres(ctx).get(q["p"]["id"])
    if not O:
        return _rangees(ctx, q, L)
    toit = shapely.union_all([o[3] for o in O]).buffer(1.0); shapely.prepare(toit); signes = []                    # une place lue sur un panneau solaire est toujours vide : elle ne dit rien du remplissage
    for r in L:
        S = _signes(r[6]); k = np.arange(len(S)); X = r[0] - ctx.XO + math.cos(r[2]) * r[4] * k + math.cos(r[3]) * r[5] / 2; Y = r[1] - ctx.YO + math.sin(r[2]) * r[4] * k + math.sin(r[3]) * r[5] / 2
        signes += [c for c, t in zip(S, shapely.contains_xy(toit, X, Y)) if c[0] != "x" and not t]
    prises = [t for c, t in signes if c in "oB"]; plein = len(prises) / len(signes) if len(signes) > 12 else 0.4; neuves = []
    for c, u, v, _ in O:
        lo, la = 2 * np.hypot(*u), 2 * np.hypot(*v); a = u / np.hypot(*u); b = v / np.hypot(*v); nb = 2 * max(1, round(lo / 5.0)); l = lo / nb
        for s, r in ((1, 5.0), (-1, 5.0)) if la >= 9 else ((1, 2.5),):                                      # les poteaux tombent entre deux places
            d, e = a * s, b * s; o = c - d * (lo / 2 - l / 2) - e * r; h = ctx.alea(*o, 17)
            t = "".join(f"o{prises[h.integers(len(prises))] if prises else 7}" if h.random() < plein else "." for _ in range(nb))
            neuves.append([o[0] + ctx.XO, o[1] + ctx.YO, math.atan2(d[1], d[0]), math.atan2(e[1], e[0]), l, 5.0, t, "o"])
    pris = shapely.union_all([o[3] for o in O] + [Polygon([o, o + u * len(S), o + u * len(S) + v, o + v]) for o, u, v, S in _rangees(ctx, q, neuves)]); vues = []
    for r in L:                                                   # ce qui a été lu sur le toit n'est pas une place
        S = _signes(r[6]); u, v = np.array([math.cos(r[2]), math.sin(r[2])]) * r[4], np.array([math.cos(r[3]), math.sin(r[3])]) * r[5]; o = np.array([r[0] - ctx.XO, r[1] - ctx.YO]) - u / 2; k = np.arange(len(S))[:, None]
        P = shapely.polygons(np.stack([o + u * k, o + u * (k + 1), o + u * (k + 1) + v, o + u * k + v, o + u * k], 1)); sous = shapely.area(shapely.intersection(P, pris)) > 0.15 * shapely.area(P)
        vues.append([*r[:6], "".join("x" if m else c + (str(t) if c in "oB" else "") for (c, t), m in zip(S, sous)), r[7]])
    return _rangees(ctx, q, neuves + vues)


def surfaces(D):
    """Pose les parkings du bloc : sol, rangées, bordures, places handicapées, voitures."""
    from decor_commerces import ouvert
    from routes_maille import leve, pose
    ctx = D.ctx; f = os.path.join(ctx.COM, "parkings_places.json"); vo = getattr(ctx, "voirie", None)
    if not ctx.parkings:
        return
    lu = json.load(open(f)) if os.path.exists(f) else {}; total = dict(places=0, pmr=0, voitures=0, tri=0); e = N.lecture(ctx)
    for q in ctx.parkings:
        R = ouvert(D, _lues(ctx, q, lu)); G, A = [], []                                                 # A : (sorte, origine, u, v, nombre de places)
        for o, u, v, S in R:
            i = 0
            while i < len(S):                                     # une bande par suite de places de même sorte
                pmr = S[i][0] in "bB"; j = i
                while j < len(S) and (S[j][0] in "bB") == pmr:
                    j += 1
                a, w = o + u * i, u * (j - i); G.append(Polygon([a, a + w, a + w + v, a + v])); A.append((2 if pmr else 1, a, u, v, j - i)); i = j
            _voitures(D, o, u, v, S, total)
        if G:
            B = shapely.intersection(np.array(G, dtype=object), q["S"]); reste = q["S"].difference(shapely.union_all(G))
        else:
            B, reste = [], q["S"]
        T, r = _maille(ctx, [reste, *B])
        if len(T):
            uv, col, sty = np.zeros((len(T), 3, 2)), np.zeros((len(T), 3)), np.full(len(T), _code(0, q["mat"], q["p"].get("surface"))); col[:, 0] = round(q["age"], 2); col[:, 1] = 1.0
            for k, (sorte, a, u, v, n) in enumerate(A):
                m = r == k + 1
                if m.any():
                    M = np.linalg.inv(np.column_stack([u, v])); w = (T[m] - a) @ M.T; uv[m] = np.dstack([w[..., 1] * 5.0, w[..., 0] * 2.5 - 60.0]) * 8.0
                    sty[m] = _code(sorte, q["mat"], q["p"].get("surface")); lar = abs(u[0] * v[1] - u[1] * v[0]) / np.hypot(*v); col[m, 1] = min(1.0, lar / 10); col[m, 2] = min(1.0, float(np.hypot(*v)) / 10)
                    total["pmr" if sorte == 2 else "places"] += n
            pose(ctx, "chaussee", leve(T, lambda w: hauteur(ctx, w, q)), uv, np.repeat(col[:, None], 3, 1), sty); total["tri"] += len(T)
        ctx.peint_sol([q["S"].buffer(-0.5)] + ([q["g"].buffer(-0.5).intersection(ctx.voirie.E0)] if q["mat"] == N.BIT else []), 10 if q["mat"] == N.BIT else 18)
        _bordures(ctx, e, q)
    _releve(ctx); ctx.journal(f"parkings : {len(ctx.parkings)} surfaces,", total)


def _bordures(ctx, e, q):
    """Bordure de béton de 12 cm entre l'enrobé et un sol souple : jamais contre une route, un trottoir, un bâtiment ou un autre sol dur."""
    from routes_maille import REV, _contre_bati, pose, segments
    from contexte import quads
    vo = ctx.voirie
    if not hasattr(vo, "_durs"):
        vo._durs = shapely.union_all([vo.E0, vo.trottoirs, vo.bords, vo.accotements] + [i["poly"] for i in vo.ilots]); shapely.prepare(vo._durs)
    L, fait = T_.bords(ctx, q, hauteur); d = L[:, 1] - L[:, 0]; lg = np.hypot(*d.T); k = (lg > 0.25) & ~fait; L, d, lg = L[k], d[k], lg[k]      # talus et murs d'abord ; la bordure ailleurs
    if not len(L):
        return
    n = np.column_stack([d[:, 1], -d[:, 0]]) / lg[:, None]; m = L.mean(1)                                   # n : vers l'extérieur
    ok = ((m > -1) & (m < ctx.COTE + 1)).all(1)
    for r in (0.4, 1.3):
        ok &= ~shapely.contains_xy(vo._durs, *(m + n * r).T) & ~shapely.contains_xy(ctx.parkings_union, *(m + n * r).T)
    dur = np.mean([np.isin(lis(ctx, e.k, *(m + n * r).T, 2.0, 0), (N.BIT, N.CLA, N.GRA)) for r in (1.6, 3.0)], 0); ok &= dur < 0.75
    ok &= ~_contre_bati(ctx, L)
    L, n = L[ok], n[ok]
    if not len(L):
        return
    P = L.reshape(-1, 2); z = hauteur(ctx, P, q).reshape(-1, 2); a, b = L[:, 0], L[:, 1]; w = n * 0.13; t = np.column_stack
    A0, B0, A1, B1 = t([a, z[:, 0] - 0.03]), t([b, z[:, 1] - 0.03]), t([a, z[:, 0] + H_BORDURE]), t([b, z[:, 1] + H_BORDURE]); A2, B2 = t([a + w, z[:, 0] + H_BORDURE]), t([b + w, z[:, 1] + H_BORDURE]); A3, B3 = t([a + w, z[:, 0] - 0.15]), t([b + w, z[:, 1] - 0.15])
    tri = np.concatenate([quads(B0, A0, A1, B1), quads(B1, A1, A2, B2), quads(B2, A2, A3, B3)])
    pose(ctx, "bordure", tri, np.zeros((len(tri), 3, 2)), [0.42] * 3, REV["bordure"])


def fleches(D):
    """Flèches au sol des allées à sens unique (OpenStreetMap) : une à l'entrée de l'allée, puis tous les 25 m."""
    from routes_maille import delaunay, leve, pose
    from routes_marquage import BLANC, DZ
    from routes_peinture import _place, fleche
    ctx = D.ctx; n = 0
    if not ctx.parkings:
        return
    libre = ctx.parkings_union.buffer(-0.4); shapely.prepare(libre); forme = affinity.scale(fleche({"through"}), 0.75, 0.85, origin=(0, 0))
    for g, p in N.osm(ctx):
        if p.get("genre") != "ligne" or p.get("service") != "parking_aisle" or p.get("oneway") not in ("yes", "-1", "true", "1") or g.geom_type != "LineString" or g.length < 12:
            continue
        if p["oneway"] == "-1":
            g = g.reverse()
        for s in np.arange(5.0, g.length - 6.0, 25.0):
            a, b = (np.array(g.interpolate(t).coords[0]) for t in (s, s + 3.0)); L = np.hypot(*(b - a))
            if L < 2.8 or not ctx.dedans(*a):
                continue
            q = _place(forme, a, (b - a) / L)
            if libre.contains(q):
                T = delaunay(q); pose(ctx, "marquage", leve(T, lambda w: hauteur(ctx, w) + DZ), np.zeros((len(T), 3, 2)), BLANC * 0.88, 0); n += 1
    if n:
        ctx.journal("flèches de parking :", n)


# ---------------------------------------------------------------- voitures : le jeu tire le modèle et la peinture du même nombre (objets/garees.js)

TEINTES = np.array([[236, 236, 234], [200, 203, 205], [130, 134, 138], [52, 54, 58], [44, 58, 92], [70, 110, 160], [165, 40, 42], [70, 95, 80], [196, 182, 150], [214, 130, 60]], float)
PEINTURES = [int(c, 16) for c in "e9eaea e9eaea d2d5d6 8d9396 5b6165 2a2d30 2a2d30 1b2c4a 35557f 8c1f22 b9bcb6 6b2a2a c9b991 3d5a49".split()]
SOMBRES, PARTS = (4, 5, 3, 7, 9, 8, 11, 13), np.cumsum([.34, .27, .14, .10, .06, .04, .03])      # gris foncé, noir, gris, bleu nuit, rouge, bleu, bordeaux, vert (le reste)
_H = None


def tirage(teinte, u):
    """Nombre 0..1 qui donne au jeu une voiture de la bonne couleur ; u tire le modèle."""
    global _H
    if _H is None:
        h = (np.arange(40000) + 0.5) / 40000; p = np.floor(h * 7919).astype(int) % 14; c = np.array([[v >> 16, v >> 8 & 255, v & 255] for v in PEINTURES], float)
        proche = [((c - t) ** 2).sum(1).argsort() for t in TEINTES]; _H = [h[np.isin(p, q[:2 if t in (0, 3) else 1])] for t, q in enumerate(proche)] + [h[p == k] for k in range(14)]
    if teinte == 7:                                               # un « vert » sombre sur la photo est presque toujours du gris ou du noir vu avec ses vitres : couleurs du vrai parc automobile
        w = u * 97 % 1; teinte = len(TEINTES) + SOMBRES[int(np.searchsorted(PARTS, w))]
    h = _H[teinte]; return float(h[min(len(h) - 1, int(u * len(h)))])


def _voitures(D, o, u, v, S, total):
    """Voitures vues sur les places d'une rangée."""
    cap = math.atan2(v[1], v[0]); lat = np.hypot(*u)
    for k, (ch, t) in enumerate(S):
        if ch in "oB":
            p = o + u * (k + 0.5) + v * 0.5; h = D.ctx.alea(*p, 13)
            _voiture(D, p + v / np.hypot(*v) * h.normal(0, 0.12), (math.atan2(u[1], u[0]) if lat > 4 else cap + (math.pi if h.random() < 0.22 else 0)) + h.normal(0, 0.015), t, h.random(), total)


def _voiture(D, p, c, t, tir, total):
    from decor_commerces import devant_porte
    ctx = D.ctx
    if not ctx.dedans(*p) or devant_porte(D, *p) or roulable.sur_axe(ctx, [p + np.array([math.cos(c), math.sin(c)]) * a for a in (-2.2, -1.1, 0, 1.1, 2.2)], 0.9).any():
        return                                                  # jamais devant une porte de magasin, ni dans l'axe d'une rue ou d'une allée
    d = np.array([math.cos(c), math.sin(c)]); r = np.array([d[1], -d[0]]); W = [p + d * a + r * b for a in np.arange(-1.7, 1.8, 0.85) for b in (-0.5, 0.5)]; W = [(int(ctx.COTE - 1 - w[1] // 1), int(w[0])) for w in W if ctx.dedans(*w)]
    if sum(bool(ctx.occ[q]) for q in W) > 3:                      # un arbre, un mur, une autre voiture
        return
    if _sur_rue(ctx, p, d) > 0.12:                               # vue sur une allée ou dans une rue : elle roulait
        return
    if not hasattr(D, "murs"):
        D.murs = [g for g, _ in ctx.couche("batiment")]; D.murs_arbre = shapely.STRtree(D.murs)
    G = Polygon([p + d * i + r * j for i, j in ((2.1, 0.85), (-2.1, 0.85), (-2.1, -0.85), (2.1, -0.85))])
    if any(D.murs[k].intersection(G).area > 0.4 for k in D.murs_arbre.query(G)):          # le nez dans un mur, ou sous un hangar que le jeu dessine plein
        return
    if not hasattr(D, "rangees"):
        D.rangees = {}                                              # emprises des voitures déjà posées, par case de 5 m
    i, j = int(p[0] // 5), int(p[1] // 5)
    if any(G.intersection(w).area > 0.15 for a in (-1, 0, 1) for b in (-1, 0, 1) for w in D.rangees.get((i + a, j + b), ())):      # deux rangées lues de travers : une seule voiture
        return
    q = terrasse(ctx, p); Q = np.array([p, p + d * 1.8, p - d * 1.8, p + r * 0.9, p - r * 0.9]); Z = hauteur(ctx, Q, q) if q else relief.triangle(ctx, Q); z = float(Z[0])
    if math.hypot((Z[1] - Z[2]) / 3.6, (Z[3] - Z[4]) / 1.8) > 0.15:                     # personne ne se gare en travers d'un talus
        return
    D.gare(float(p[0]), float(p[1]), z, c, tirage(t, tir), W); total["voitures"] += 1
    D.rangees.setdefault((i, j), []).append(G)


def _sur_rue(ctx, p, d, L=4.2, l=1.8):
    """Part d'une voiture (centre p, direction d) posée sur la chaussée dessinée."""
    vo = getattr(ctx, "voirie", None)
    if vo is None or vo.E0.is_empty:
        return 0.0
    r = np.array([d[1], -d[0]]); a, b = np.meshgrid(np.linspace(-0.45, 0.45, 9) * L, np.linspace(-0.45, 0.45, 5) * l); P = p + a.ravel()[:, None] * d + b.ravel()[:, None] * r
    shapely.prepare(vo.E0); return float(shapely.contains_xy(vo.E0, *P.T).mean())


def voitures_seules(D):
    """Voitures vues hors des places peintes, et sur les parkings de gravier ou de terre : à leur place et dans leur sens."""
    ctx = D.ctx; f = os.path.join(ctx.COM, "parkings_places.json"); pk = N.parkings(ctx); total = dict(voitures=0)
    if not pk or not os.path.exists(f):
        return
    lu = json.load(open(f)); durs = {q["p"]["id"] for q in ctx.parkings}
    zones = N.lecture(ctx).zones
    for i, (g, p) in enumerate(pk):
        q = lu.get(p["id"]) or {}
        for x, y, a, t in q.get("v", []):
            h = ctx.alea(x - ctx.XO, y - ctx.YO, 17); _voiture(D, np.array([x - ctx.XO, y - ctx.YO]), a + (math.pi if h.random() < 0.5 else 0), t, h.random(), total)
        if p["id"] not in durs or i in zones:                      # sol souple : les voitures des rangées, sans les traits
            if N.ombrieres(ctx).get(p["id"]) and p["id"] not in durs:      # sous les ombrières, les rangées qu'elles cachent
                for o, u, v, S in _lues(ctx, dict(p=p, S=g), lu):
                    _voitures(D, o, u, v, S, total)
                continue
            for x, y, cr, cp, l, L, s, src in q.get("r", []):
                if s.count("o") < 3 or s.count("o") < 0.5 * sum(not c.isdigit() for c in s):      # sur la terre, des buissons et des ombres font aussi des taches régulières : il faut une vraie file de voitures
                    continue
                u, v = np.array([math.cos(cr), math.sin(cr)]) * l, np.array([math.cos(cp), math.sin(cp)]) * L; o = np.array([x - ctx.XO, y - ctx.YO]) - u / 2; S = _signes(s)
                if p["id"] in durs:                                # parking à moitié goudronné : la partie dure a déjà ses places
                    S = [[".", 0] if terrasse(ctx, o + u * (k + 0.5) + v / 2) else c for k, c in enumerate(S)]
                _voitures(D, o, u, v, S, total)
    if total["voitures"]:
        ctx.journal("voitures vues hors des places :", total["voitures"])


# ---------------------------------------------------------------- ombrières et abris à chariots

def _toit(D, c, u, v, h):
    """Une ombrière : u = toute la longueur, v = toute la largeur, h = hauteur. Modules de 5 m répétés ; un toit de plus de 16 m de large est fait de plusieurs bandes.
    Jamais deux toits l'un dans l'autre, jamais un poteau sur une allée : le module prend deux poteaux au bord de son toit, ou aucun si la rue passe partout dessous."""
    ctx = D.ctx; vo = getattr(ctx, "voirie", None); Lo, La = np.hypot(*u), np.hypot(*v); a, b = u / Lo, v / La; nb = max(1, round(Lo / 5.0)); nl = max(1, math.ceil((La - 2) / 14.0)); larg = max(3, math.floor(La / nl + 0.05)); cap = math.atan2(u[1], u[0]); n = 0; pieds = []
    if not hasattr(D, "toits"):
        D.toits = [g.buffer(-0.3) for g, _ in ctx.couche("batiment")]; D.rue = vo.E0.buffer(0.6, quad_segs=2) if vo is not None else Polygon(); shapely.prepare(D.rue); D.toits_arbre = shapely.STRtree(D.toits); D.toits_n = len(D.toits)
    libre = lambda p: D.rue.is_empty or not shapely.contains_xy(D.rue, *p)
    for i in range(nl):
        for k in range(nb):                                       # p = largeur entière + hauteur / 10
            w = c + a * ((k + 0.5 - nb / 2) * 5.0) + b * ((i + 0.5 - nl / 2) * La / nl); g = Polygon([w - a * 2.5 - b * larg / 2, w + a * 2.5 - b * larg / 2, w + a * 2.5 + b * larg / 2, w - a * 2.5 + b * larg / 2])
            if any(D.toits[j].intersection(g).area > 0.06 * g.area for j in [*D.toits_arbre.query(g), *range(D.toits_n, len(D.toits))]):
                continue
            bouts = [w - b * larg * 0.42, w + b * larg * 0.42]
            genre, P = ("ombriere", [w]) if libre(w) else ("ombriere_portique", bouts) if all(map(libre, bouts)) else ("ombriere_toit", [])
            if D.pose(genre, float(w[0]), float(w[1]), float(hauteur(ctx, w)[0]), cap, larg + min(0.65, h / 10)):
                n += 1; pieds += [shapely.Point(p).buffer(0.4) for p in P]
            D.toits.append(g)
    if pieds and D.voitures:                                     # une rangée cachée par le toit se lit à un mètre près : pas de voiture dans un poteau
        V = np.reshape(D.voitures, (-1, 5)); w = shapely.get_coordinates(shapely.centroid(pieds))[None] - V[:, None, :2]; c, s = np.cos(V[:, 3:4]), np.sin(V[:, 3:4])
        D.degare(((abs(w[..., 0] * c + w[..., 1] * s) < 2.15) & (abs(w[..., 1] * c - w[..., 0] * s) < 0.95)).any(1))
    ctx.occ |= ctx.plateau([shapely.union_all(pieds)])
    return n


def ombrieres(D):
    """Toits plats et minces au-dessus des places, lus sur la photo (parkings_ombrieres.json) ou vus par le laser (2,2 à 6,5 m, sans feuille), et pas déjà dessinés comme un bâtiment."""
    from rasterio import features
    from rasterio.transform import from_origin
    from contexte import COTE, MARGE
    ctx = D.ctx; e = N.lecture(ctx); n = 0; vus = N.ombrieres(ctx); V = [o for _, p in N.parkings(ctx) for o in vus.get(p["id"], [])]
    if not ctx.parkings and not V:
        return
    bat = [g for g, _ in ctx.couche("batiment")]; B = shapely.STRtree(bat) if bat else None
    uns = {q["p"]["id"]: q for q in ctx.parkings}
    for c, u, v, g in V:                                          # hauteur : celle du laser s'il l'a vue, 3 m sinon
        i, j = (np.clip(w, 2, len(ctx.mnh) - 3) for w in (int((COTE + MARGE - c[1]) * 2), int((c[0] + MARGE) * 2))); z = float(np.median(ctx.mnh[i - 2:i + 3, j - 2:j + 3]))
        n += _toit(D, c, 2 * u, 2 * v, z if 2.4 < z < 6.5 else 3.0)
    for q in uns.values():
        g = q["g"]; x0, y0, x1, y1 = g.bounds; r0, r1, c0, c1 = max(0, int((COTE + MARGE - y1) * 2)), int((COTE + MARGE - y0) * 2) + 1, max(0, int((x0 + MARGE) * 2)), int((x1 + MARGE) * 2) + 1
        H = ctx.mnh[r0:r1, c0:c1]
        if min(H.shape) < 8:
            continue
        tr = from_origin(c0 / 2 - MARGE, COTE + MARGE - r0 / 2, 0.5, 0.5); dans = features.rasterize([(g, 1)], out_shape=H.shape, transform=tr, fill=0, dtype="uint8") > 0
        gy, gx = np.gradient(ndi.gaussian_filter(H, 0.8)); plat = np.hypot(gx, gy) < 0.22                                             # une couronne d'arbre n'est jamais plate
        nd = np.repeat(np.repeat(e.nd[r0 // 4:r1 // 4 + 1, c0 // 4:c1 // 4 + 1], 4, 0), 4, 1)[r0 % 4:, c0 % 4:][:H.shape[0], :H.shape[1]]
        m = ndi.binary_opening(dans & (H > 2.2) & (H < 6.5) & plat & (nd < 0.13), np.ones((5, 5)))
        C = [shapely.geometry.shape(s) for s, _ in features.shapes(m.astype(np.uint8), mask=m, transform=tr)]
        for s in C:
            if s.area < 28:
                continue
            r = shapely.minimum_rotated_rectangle(s.simplify(0.4))
            if s.area < 0.7 * r.area or (B is not None and any(bat[k].intersection(r).area > 0.3 * r.area for k in B.query(r))):
                continue
            K = shapely.get_coordinates(r)[:4]; u, v = K[1] - K[0], K[3] - K[0]
            if np.hypot(*u) < np.hypot(*v):
                u, v = v, u
            Lo, La = np.hypot(*u), np.hypot(*v)
            if La < 4.0 or La > 16 or Lo < 5:
                continue
            if any(o[3].intersection(r).area > 0.2 * r.area for o in V):
                continue
            n += _toit(D, np.array([r.centroid.x, r.centroid.y]), u, v, float(np.median(H[features.rasterize([(s, 1)], out_shape=H.shape, transform=tr, fill=0, dtype="uint8") > 0])))
    if n:
        ctx.journal("ombrières :", n, "modules")


def abris(D):
    """Abris à chariots : ceux d'OpenStreetMap ; sinon, devant un supermarché, un abri par centaine de places à la place des deux premières places de la rangée la plus proche de l'entrée."""
    ctx = D.ctx; n = 0; poses = []
    for g, p in N.osm(ctx):
        if p.get("amenity") == "trolley_bay":
            c = g.centroid; cap = 0.0
            if p.get("genre") == "surface" and g.area > 4:
                K = shapely.get_coordinates(shapely.minimum_rotated_rectangle(g))[:4]; u = max((K[1] - K[0], K[2] - K[1]), key=lambda w: np.hypot(*w)); cap = math.atan2(u[1], u[0])
            n += _abri(D, c.x, c.y, cap); poses.append((c.x, c.y))
    f = os.path.join(ctx.COM, "parkings_places.json"); lu = json.load(open(f)) if ctx.parkings and os.path.exists(f) else {}
    for mg in _magasins(ctx):
        for q in ctx.parkings:
            if q["p"]["id"] not in mg["parkings"]:
                continue
            R = [r for r in _lues(ctx, q, lu) if len(r[3]) >= 5]; nb = sum(len(r[3]) for r in R)
            for r in sorted(R, key=lambda r: np.hypot(*(r[0] + r[1] * len(r[3]) / 2 - mg["entree"])))[:4 * max(1, nb // 100)]:
                if len([1 for w in poses if np.hypot(w[0] - r[0][0], w[1] - r[0][1]) < 45]) or len(poses) >= 1 + nb // 100:
                    continue
                o, u, v, S = r; bout = 0 if np.hypot(*(o - mg["entree"])) < np.hypot(*(o + u * len(S) - mg["entree"])) else len(S) - 2; c = o + u * (bout + 1) + v * 0.5
                if any(S[bout + i][0] in "bB" for i in (0, 1)):
                    continue
                D.degare([math.hypot(D.voitures[i] - c[0], D.voitures[i + 1] - c[1]) <= 3.4 for i in range(0, len(D.voitures), 5)]); n += _abri(D, *c, math.atan2(v[1], v[0])); poses.append(tuple(c))
    if n:
        ctx.journal("abris à chariots :", n)


def hors_parkings(pose):
    """Enveloppe la pose d'une clôture, d'un mur ou d'une haie : pose(D, a, b, genre, ...) n'est appelée que pour les morceaux qui ne sont pas en plein parking
    (le même parking des deux côtés, la même terrasse s'il est goudronné : un mur entre deux terrasses reste). Une haie que l'infrarouge voit bien verte reste."""
    def f(D, a, b, genre, *reste):
        return sum(pose(D, p, q, genre, *reste) or 0 for p, q in _dehors(D.ctx, np.asarray(a, float), np.asarray(b, float), genre))
    return f


def _dehors(ctx, a, b, genre, cote=1.0):
    L = float(np.hypot(*(b - a)))
    if not hasattr(ctx, "_mous"):
        e = N.lecture(ctx); durs = {q["i"] for q in getattr(ctx, "parkings", [])}; ctx._mous = [shapely.force_2d(g).buffer(-0.5) for i, (g, _) in enumerate(e.pk) if i not in durs]; ctx._mous_arbre = shapely.STRtree(ctx._mous)
    if L < 0.5 or not len(ctx._mous) and not getattr(ctx, "parkings", None):
        return [(a, b)]
    n = max(1, round(L / 0.5)); u = (b - a) / L; m = np.array([-u[1], u[0]]) * cote; P = a + (b - a) * ((np.arange(n) + 0.5) / n)[:, None]; dedans = np.zeros(n, bool)
    for A in [ctx._mous_arbre] + ([ctx.parkings_arbre] if getattr(ctx, "parkings", None) else []):
        c = [set(zip(*A.query(shapely.points(P + k), predicate="intersects"))) for k in (m, -m)]
        for i, _ in c[0] & c[1]:
            dedans[i] = True
    if not dedans.any():
        return [(a, b)]
    if genre in (3, 6) and lis(ctx, N.lecture(ctx).nd, *P[dedans].T, 2.0, 0).mean() > 0.16:
        return [(a, b)]
    dedans = ndi.binary_closing(np.pad(dedans, 3, mode="edge"), np.ones(5))[3:-3]; f = np.flatnonzero(np.diff(np.r_[0, (~dedans).astype(int), 0]))
    return [(a + (b - a) * i / n, a + (b - a) * j / n) for i, j in zip(f[::2], f[1::2]) if (j - i) * L / n > 0.9]


def _abri(D, x, y, cap):
    if not D.ctx.dedans(x, y) or not D.pose("abri_chariots", float(x), float(y), float(hauteur(D.ctx, [[x, y]])[0]), cap, 0.0):
        return 0
    d = np.array([math.cos(cap), math.sin(cap)]) * 2.4
    roulable.obstacle(D.ctx, [shapely.LineString([np.array([x, y]) - d, np.array([x, y]) + d]).buffer(1.2, cap_style="flat")])      # deux files de chariots : on ne roule pas au travers
    return 1


def _magasins(ctx):
    """Supermarchés et grands magasins du bloc (communs/magasins.json, voir le contrat) : milieu du mur d'entrée, et leur parking."""
    f = os.path.join(ctx.COM, "magasins.json"); out = []
    if not os.path.exists(f):
        return out
    J = json.load(open(f)); g = os.path.join(os.path.dirname(os.path.abspath(__file__)), "donnees66", "enseignes.json"); genres = {q["id"]: q.get("genre") for q in json.load(open(g))["enseignes"]} if os.path.exists(g) else {}
    for m in J.get("magasins", []) if isinstance(J, dict) else J:
        en = m.get("entree")
        if not en or not m.get("parking") or genres.get(m.get("enseigne"), "supermarche") not in ("supermarche", "hypermarche", "bricolage", "discount", "jardinerie"):
            continue
        c = np.array([(en[0] + en[2]) / 2 - ctx.XO, (en[1] + en[3]) / 2 - ctx.YO])
        if (np.abs(c - ctx.COTE / 2) < ctx.COTE / 2 + 200).all():
            out.append(dict(entree=c, parkings={m["parking"]}))
    return out


ETAPES = [surfaces, fleches, ombrieres, abris, voitures_seules]
