"""Clôtures, murs, haies et portails : ceux qui existent vraiment. Le relevé (v2/departement/clotures.py) les lit sur le nuage laser de l'IGN, dans la BD TOPO et dans
OpenStreetMap ; ici on les pose à leur vraie place, coupés par tout ce qui se roule, par les bâtiments et par les cours goudronnées. Rien n'est tiré au sort, sauf la teinte.
Une fois tout coupé (decor_clotures.py) : un portail a une clôture ou une maison contre chacun de ses piliers, sinon il n'est pas posé ; un mur vu va jusqu'à la maison, à la clôture ou au coin qui le suit ; un bout
de clôture qui ne tient plus à rien s'en va ; aucune voiture dedans.
Genres de clôture (relus par v2/jeu/src/objets/clotures.js) : 0 mur enduit, 1 muret et grille, 2 grillage, 3 haie, 4 mur de pierre, 5 palissade, 6 muret et haie, 7 lisses de bois."""
import math, os, sys
import numpy as np
import shapely
from shapely.geometry import LineString, Polygon
from scipy.spatial import cKDTree
import decor_acces, decor_clotures, decor_soutenement
import decor_parkings
import roulable
from batiments_limites import devant_ouvertures

sys.path.append(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "departement"))
import clotures  # noqa: E402

MUR, GRILLE, GRILLAGE, HAIE, PIERRE, BOIS, MURHAIE, LISSES = range(8)
VOISINES, LASER, TOPO, OSM = range(4)
GOUDRON = (10, 18)                                              # bitume, béton


def jardins(D):
    ctx = D.ctx
    D.devant, D.seuil = _devantures(D, 13), _devantures(D, 5)   # entre la vitrine et la rue : aucune clôture supposée ; aucune du tout sur les cinq premiers mètres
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
    vue = _vues(S, preuve)
    enceintes = [q.simplify(0.5).boundary.buffer(2.0) for g, _ in ctx.couche("cimetiere", True) for q in shapely.get_parts(shapely.force_2d(g)) if q.area >= 200]       # murs déjà posés par decor_lieux
    obstacles = enceintes + ([shapely.union_all([b.buffer(0.2) for b in D.B.bati])] if D.B.bati else [])
    genes = [shapely.union_all([g for g in [d] + obstacles if not g.is_empty] or [Polygon()]) for d in (D.devant, D.seuil)]
    for g in genes:
        shapely.prepare(g)
    noye = _noyees(G, list(getattr(ctx, "bassins", []))) & ~np.isin(preuve, (TOPO, OSM))
    M, lu = [], 0.0                                             # morceaux gardés : [bout, bout, genre, hauteur, teinte, preuve, côté rue]
    for k, ln in enumerate(G):
        if noye[k]:
            continue
        q, gene = ln, genes[int(vue[k])]
        if shapely.intersects(gene, q):
            q = q.difference(gene)
        for part in shapely.get_parts(q):
            if preuve[k] == VOISINES and q is not ln and part.length < 2.5:
                continue                                        # un reste de limite supposée entre deux maisons mitoyennes
            for ab in _hors_goudron(ctx, part, preuve[k], int(genre[k]) in (HAIE, MURHAIE)):
                vrai = preuve[k] in (TOPO, OSM) and genre[k] == PIERRE      # mur de soutènement au bord d'une route : la chaussée du jeu, plus large que l'axe de la carte, le recouvre
                for a, b in roulable.longe(ctx, *ab, maxi=3.6 if vrai else 1.8):
                    h = _adosse(ctx, a, b, ln, float(R["hauteur"][k])) if vrai else float(R["hauteur"][k])
                    if h and math.dist(a, b) >= 0.3:
                        M.append([a, b, int(genre[k]), h, int(teinte[k]), int(preuve[k]), bool(R["rue"][k])])
        lu += ln.length
    M, contre = devant_ouvertures(ctx, M, (TOPO, OSM))
    if contre:
        ctx.journal(f"clôtures retirées contre des portes et des fenêtres : {contre:.0f} m")
    M = decor_clotures.degage(D, M, _le_long); P = _recules(ctx, R["portails"]); libre = decor_clotures.Libre(D, P, genes[1], decor_clotures.parcelles(ctx)[0])
    M, seuls = _tenus(D, M, P, enceintes); M, P2 = _seuils(D, M, P, libre); M, suite = decor_clotures.prolonge(D, M, P2, libre, enceintes); M, double = decor_clotures.doubles(M); M, _ = decor_clotures.lisse(M)
    M, P2, encore = decor_clotures.tiens(D, M, P2, enceintes)
    M, P2, petits = decor_acces.ouvre(D, M, P2)
    M, bas, rampes = decor_soutenement.cale(ctx, decor_clotures.marque(D, M))
    ctx.journal(f"murs au bord d'un vide, appuyés au sol qu'ils retiennent : {bas:.0f} m, dont {rampes:.0f} m de rambarde")
    retirees = _voitures(D, M, P2); pose = sum(_pose(D, *m[:5], *m[7:]) for m in M); n = _portails(D, P2, M, petits)      # les voitures d'abord : leurs cases rendues, les murs posés à leur place les reprennent
    ctx.journal(f"clôtures relevées : {len(S)} ({lu / 1000:.1f} km), posées {pose / 1000:.1f} km, dont prolongées {suite / 1000:.2f} km, doubles retirés {double / 1000:.2f} km, bouts isolés retirés {seuls + encore}, "
                f"portails {n} sur {len(R['portails'])}, dont sans rue {len(R['portails']) - len(P)}, voitures retirées {retirees}")


def _noyees(G, bassins):
    """Limites du cadastre qui coupent une piscine par le milieu : même jardin des deux côtés, pas de clôture. Celle qui n'en rogne qu'un bord est un vrai mur : le bassin, lu sur la photo, a un mètre de jeu."""
    r = np.zeros(len(G), bool)
    for i, j in zip(*(shapely.STRtree(bassins).query(G, predicate="intersects") if bassins else ((), ()))):
        a, b = shapely.get_coordinates(G[i])[[0, -1]]; u = (b - a) / max(math.dist(a, b), 1e-6) * 60; n = np.array([-u[1], u[0]]); q = bassins[j]
        r[i] |= G[i].intersection(q).length > 1.0 and 0.25 < Polygon([a - u, b + u, b + u + n, a - u + n]).intersection(q).area / q.area < 0.75
    return r


def ecarte_bassin(ctx, x, y, long_, large, cap, margelle=0.65, jeu=1.8):
    """Place d'un bassin (appelé par nature_eau.piscines) : lue sur une photo à un mètre par pixel, elle cède devant celle d'un mur, lue au laser. S'il en dépasse de moins de `jeu` m, il recule d'autant, sauf dans une maison."""
    if not hasattr(ctx, "_murs_vus"):
        R = clotures.lis(ctx.COM, ctx.ix, ctx.iy); S = R["segments"].reshape(-1, 2, 2) if R is not None else np.zeros((0, 2, 2)); B = [shapely.force_2d(g) for g, _ in ctx.couche("batiment")]
        ctx._murs_vus = S, shapely.STRtree(shapely.linestrings(S)), shapely.STRtree(B)
    S, murs, bati = ctx._murs_vus; u = np.array([math.cos(cap), math.sin(cap)]); v = np.array([-u[1], u[0]]); p = np.array([x, y], float)
    coins = np.array([u * a * (long_ / 2 + margelle) + v * b * (large / 2 + margelle) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))])
    for _ in range(4):
        pousse = (0.0, None)
        for k in murs.query(Polygon(p + coins), predicate="intersects"):
            a, b = S[k]; n = np.array([a[1] - b[1], b[0] - a[0]]) / max(math.dist(a, b), 1e-6); n = n if n @ (p - a) >= 0 else -n; d = -float(((p + coins - a) @ n).min())
            if pousse[0] < d < jeu:
                pousse = d, n
        if pousse[1] is None:
            break
        p = p + pousse[1] * (pousse[0] + 0.05)
    bouge = math.dist(p, (x, y)); maison = len(bati.query(Polygon(p + coins), predicate="intersects")) > len(bati.query(Polygon(np.array([x, y]) + coins), predicate="intersects"))
    return (x, y) if bouge > 2 * jeu or maison else (float(p[0]), float(p[1]))


def _vues(S, preuve):
    """Clôtures vues (laser, bases de données), et les limites supposées qui les prolongent tout droit : c'est la même clôture, le laser n'en a pris qu'une partie."""
    vue = preuve != VOISINES; L = np.flatnonzero(preuve == LASER)
    if len(L):
        u = S[:, 2:] - S[:, :2]; u = u / np.maximum(np.hypot(*u.T), 1e-6)[:, None]
        i, j = shapely.STRtree(shapely.points(S[L].reshape(-1, 2))).query(shapely.points(S.reshape(-1, 2)), predicate="dwithin", distance=0.35); i, j = i // 2, L[j // 2]
        vue[i[np.abs((u[i] * u[j]).sum(1)) > 0.96]] = True
    return vue


def _adosse(ctx, a, b, ln, h):
    """Hauteur d'un vrai mur de pierre rangé au bord de la route : il retient le terrain d'en haut et ne le dépasse guère. 0 s'il soutient la route par en dessous : de la chaussée on ne le voit pas."""
    m = (np.asarray(a, float) + b) / 2
    if shapely.distance(ln, shapely.Point(m)) < 0.4:
        return h                                                # il n'a pas bougé
    u = (np.asarray(b, float) - a) / max(math.dist(a, b), 1e-6); n = np.array([-u[1], u[0]]); n = -n if roulable.dedans(ctx, m + n, 0.0)[0] else n
    dz = max(ctx.z1(*(m + n * d)) for d in (2.0, 3.5)) - ctx.z1(*m)
    return min(h, dz + 0.4) if dz > 0.3 else 0.0


def _tenus(D, M, P, enceintes):
    """Retire les bouts de clôture qui ne tiennent ni à une autre clôture, ni à une maison, ni à un portail, ni au mur du cimetière."""
    if not M:
        return M, 0
    S = np.array([[*m[0], *m[1]] for m in M]); bouts = shapely.points(S.reshape(-1, 2)); t = np.zeros(len(bouts), bool)
    for G, d in ((D.B.bati, 0.9), (enceintes, 0.4), ([LineString([c - t * 1.7, c + t * 1.7]) for c, _, _, t in P], 1.0)):
        if len(G):
            t[shapely.STRtree(G).query(bouts, predicate="dwithin", distance=d)[0]] = True
    seul = clotures.isoles(S, t.reshape(-1, 2).any(1), np.array([m[5] in (TOPO, OSM) for m in M]))
    return [m for m, x in zip(M, seul) if not x], int(seul.sum())


def _recules(ctx, P):
    """Portails (place, cap, sorte, tangente) ; la rue du jeu déborde un peu : le portail recule avec son mur. Ceux qui mordraient encore sur la chaussée sont écartés,
    et ceux qui n'ouvrent sur rien."""
    out = []
    for x, y, cap, _, sorte in P:
        if not _mene(ctx, x, y, cap):
            continue
        for r in (0, 0.4, 0.8, 1.2, 1.6):
            q = (x - math.cos(cap) * r, y - math.sin(cap) * r)
            if not roulable.gene_portail(ctx, *q, cap):
                out.append((np.array(q, float), float(cap), int(sorte), np.array([-math.sin(cap), math.cos(cap)]))); break
    return out


def _mene(ctx, x, y, cap, loin=12.0):
    """Un portail de voiture ouvre sur une chaussée ou un parking à moins de `loin` m, ou sur du goudron juste devant (la cour d'un lotissement). Sinon le relevé a pris pour lui un trou de haie au milieu des champs."""
    if min(x, y, ctx.COTE - x, ctx.COTE - y) < loin:
        return True                                             # la rue est peut-être dans le bloc voisin
    p, pk = shapely.Point(x, y), getattr(ctx, "parkings_union", None)
    if shapely.dwithin(roulable.surface(ctx), p, loin) or pk is not None and shapely.dwithin(pk, p, loin):
        return True
    return any(ctx.sol[int((ctx.COTE - y - math.sin(cap) * d) / 2), int((x + math.cos(cap) * d) / 2)] in GOUDRON for d in (2.0, 4.0))


def _seuils(D, M, P, libre):
    """Raccorde chaque portail à ce qui l'entoure. De chaque côté, à moins de 6 m : la clôture se prolonge jusqu'au pilier, ou un mur va tout droit du pilier à la maison (à moins de 2,5 m, dans n'importe quel sens). Rien d'un des deux côtés : pas de portail
    (une ouverture libre reste une ouverture). La clôture qui traversait le passage est coupée."""
    ctx, garde, M = D.ctx, [], list(M)
    if not len(P) or not M:
        return M, []
    vantail = 1.62; bati = shapely.STRtree(D.B.bati) if D.B.bati else None
    A = shapely.STRtree(shapely.linestrings([[m[0], m[1]] for m in M])); passages, plus = [], []
    centres = np.array([p[0] for p in P])
    for p in P:
        c, _, _, t = p; v = np.array([t[1], -t[0]])
        if any(math.dist(c, g[0]) < 3.5 for g in garde):
            continue                                            # deux portails l'un sur l'autre
        liens = []; proches = A.query(shapely.Point(c), predicate="dwithin", distance=8.0)
        for s in (-1, 1):
            best = (6.0, None)
            for i in proches:
                for e, o in ((M[i][0], M[i][1]), (M[i][1], M[i][0])):
                    e, o = (np.asarray(q, float) - c for q in (e, o)); a, b = float(e @ t) * s, float(o @ t) * s
                    if b <= a or b < vantail + 0.2 or abs(e @ v) > 1.6 and a > vantail:
                        continue                                # elle s'éloigne du portail de ce côté-là
                    if a < vantail:                             # elle entre dans le passage : sa partie dehors commence au pilier
                        w = abs(float((e + (o - e) * (vantail - a) / (b - a)) @ v)); d = 0.0 if w < 1.6 else 9.0
                    else:
                        d = math.hypot(a - vantail, float(e @ v))
                    if d < best[0]:
                        best = (d, (i, c + e))
            pilier = c + t * s * vantail
            if best[1] is not None:
                if best[0] > 0.25:
                    i, e = best[1]; liens.append([pilier, e, *M[i][2:5], VOISINES, True, False])
                continue
            m = bati.query(shapely.Point(pilier), predicate="dwithin", distance=2.5) if bati is not None else []
            q = min((shapely.shortest_line(shapely.Point(pilier), D.B.bati[k]) for k in m), key=lambda l: l.length) if len(m) else None
            if q is None and bati is not None:                  # tout droit jusqu'à la maison
                ray = LineString([pilier, pilier + t * s * 6.0]); z = [shapely.shortest_line(shapely.Point(pilier), shapely.intersection(ray, D.B.bati[k])) for k in bati.query(ray, predicate="intersects")]
                q = min(z, key=lambda l: l.length) if z else None
                if q is not None and not libre(pilier, np.array(q.coords[-1]), MUR):
                    q = None
            if q is not None:
                if q.length > 0.3:
                    pr = [i for i in proches if M[i][2] not in (HAIE,)]; i = pr[0] if pr else None
                    liens.append([pilier, np.array(q.coords[-1]), *(M[i][2:5] if i is not None else (MUR, 1.6, 0)), VOISINES, True, False])
                continue
            if len(centres) > 1 and np.sort(np.hypot(*(centres - pilier).T))[1] < 2.8:
                continue                                        # deux portails côte à côte
            liens = None; break
        if liens is None or any(roulable.dedans(ctx, [l[0] + (l[1] - l[0]) * f for f in (0.25, 0.5, 0.75, 1.0)], 0.3).any() for l in liens):
            continue
        garde.append(p); plus += [l for l in liens if math.dist(l[0], l[1]) > 0.1]
        passages.append(Polygon([c + t * a + v * b for a, b in ((-vantail, -1.3), (vantail, -1.3), (vantail, 1.3), (-vantail, 1.3))]))
    out, M = [], M + plus; T = shapely.STRtree(passages)
    for m in M:
        ln = LineString([m[0], m[1]]); k = T.query(ln, predicate="intersects")
        if not len(k):
            out.append(m); continue
        q = shapely.difference(ln, shapely.union_all([passages[i] for i in k]))
        out += [[np.array(g.coords[0]), np.array(g.coords[-1]), *m[2:]] for g in shapely.get_parts(q) if g.geom_type == "LineString" and g.length > 0.2]
    return out, garde


def _gabarits(V, m=0.0):
    """Emprise au sol des voitures : 3,9 m sur 1,6."""
    V = np.reshape(V, (-1, 5)); u = np.column_stack([np.cos(V[:, 3]), np.sin(V[:, 3])]); w = np.column_stack([-u[:, 1], u[:, 0]]); a, b = 1.95 + m, 0.8 + m
    return shapely.polygons(np.stack([V[:, :2] + u * i + w * j for i, j in ((a, b), (-a, b), (-a, -b), (a, -b))], 1)) if len(V) else np.zeros(0, object)


def _gene_voiture(D, M, P):
    """Arbre de ce qu'une voiture garée ne traverse pas : clôtures (une haie a de l'épaisseur), portails, bassins."""
    G = [LineString([m[0], m[1]]).buffer(0.4 if m[2] in (HAIE, MURHAIE) else 0.12, cap_style="flat") for m in M] + [LineString([c - t * 1.6, c + t * 1.6]) for c, _, _, t in P] + list(getattr(D.ctx, "bassins", []))
    return shapely.STRtree(G) if G else None


def _voitures(D, M, P):
    """Retire les voitures déjà garées qu'une clôture ou un bassin traverse, et celles d'une place peinte devant un portail de voiture : on ne se gare pas devant une entrée."""
    T = _gene_voiture(D, M, P)
    if T is None or not D.voitures:
        return 0
    V = _gabarits(D.voitures, -0.1); m = np.zeros(len(V), bool); m[T.query(V, predicate="intersects")[0]] = True; S = _sorties(D.ctx, P)
    if S:
        m[shapely.STRtree(S).query(V, predicate="intersects")[0]] = True
    return D.degare(m)


def _sorties(ctx, P):
    """Passage d'une voiture de chaque portail jusqu'au premier mètre et demi de la chaussée, à moins de 6 m : au-delà, c'est la file d'en face."""
    out, d = [], np.arange(0.0, 6.1, 0.4)
    for c, cap, _, t in P:
        v = np.array([math.cos(cap), math.sin(cap)]); k = np.flatnonzero(roulable.dedans(ctx, c + v * d[:, None], 0.0))
        if len(k):
            out.append(Polygon([c + v * a + t * b for a, b in ((0.3, -1.3), (d[k[0]] + 1.5, -1.3), (d[k[0]] + 1.5, 1.3), (0.3, 1.3))]))
    return out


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
    if preuve != VOISINES and (dur.any() or plein.any()):      # entre la rue et le parking, le long du trottoir : une vraie clôture, pas une rangée de voitures
        bord = _le_long(ctx, P, u); dur &= ~bord; plein &= ~bord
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


def _le_long(ctx, P, u):
    """Points à moins de 3 m du bord d'une rue qui a un nom, sur une ligne qui la longe (direction u)."""
    if not hasattr(ctx, "_nommees"):
        ctx._nommees = [(LineString(v.P[:, :2]), float(np.median(v.hw))) for v in (ctx.voirie.voies if getattr(ctx, "voirie", None) else []) if v.nom and v.n < 5 and v.niv == 0 and len(v.P) > 1]
        ctx._nommees_arbre = shapely.STRtree([g for g, _ in ctx._nommees])
    ok = np.zeros(len(P), bool)
    if not ctx._nommees:
        return ok
    pt = shapely.points(P); i, k = ctx._nommees_arbre.query(pt, predicate="dwithin", distance=9.0)
    for a, b in zip(i, k):
        g, w = ctx._nommees[b]; s = g.project(pt[a])
        if not ok[a] and g.distance(pt[a]) < w + 3.0:
            p, q = (np.array(g.interpolate(t).coords[0]) for t in (max(0, s - 1.5), min(g.length, s + 1.5))); ok[a] = abs((q - p) @ u) > 0.93 * max(math.dist(p, q), 1e-6)
    return ok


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


def _devantures(D, prof):
    """Ce qui s'étend devant les commerces et les mairies : ni mur ni grille entre la vitrine et la rue."""
    S, rue = [], roulable.surface(D.ctx)
    lieux = [(c[0], c[1], c[3], c[4] / 2 + 2.5) for c in D.commerces]
    mairies = np.reshape(D.o.get("mairie", []), (-1, 5))
    for x, y, cap, demi in lieux + [(m[0], m[1], m[3], 5) for m in mairies]:
        n, t = np.array([math.cos(cap), math.sin(cap)]), np.array([-math.sin(cap), math.cos(cap)])
        c = np.array([x, y]); q = Polygon([c + n * a + t * b for a, b in ((-1, -demi), (prof, -demi), (prof, demi), (-1, demi))])
        if shapely.intersects(rue, q):                          # le trottoir d'en face garde son mur
            q = shapely.union_all([g for g in shapely.get_parts(q.difference(rue)) if g.distance(LineString([c - t * demi, c + t * demi])) < 1.0] or [Polygon()])
        S.append(q)
    u = shapely.union_all(S) if S else Polygon()
    shapely.prepare(u)
    return u


def _pose(D, a, b, genre, ha, teinte, vu=False, marque=0):
    """Pose une clôture, coupée tous les 6 m pour suivre le terrain, et inscrit les murs dans les obstacles. Renvoie la longueur posée."""
    C = D.ctx.COTE; a, b = np.asarray(a, float), np.asarray(b, float); L = math.dist(a, b)
    if L < 0.1:
        return 0.0
    loin = roulable.cases(D.ctx, 0.35)                          # une case d'un mètre ne déborde pas sur la rue
    u = (b - a) / L; n = max(1, int(math.ceil(L / 6)))
    Q = a + (b - a) * (np.arange(n + 1) / n)[:, None]; A = decor_soutenement.appuis(D.ctx, Q, teinte)
    pose = [D.cloture(Q[k], Q[k + 1], genre, ha, teinte, marque, vu, None if A is None else A[k:k + 2]) for k in range(n)]
    for s in np.arange(0.4, L, 0.7):
        if not pose[min(n - 1, int(s / L * n))]:                 # morceau refusé devant un magasin : pas d'obstacle invisible
            continue
        x, y = a + u * s
        i, j = int(x // 1), int(y // 1)
        if 0 <= i < C and 0 <= j < C and not loin[C - 1 - j, i]:
            D.ctx.occ[C - 1 - j, i] = True
    return L


_pose = decor_parkings.hors_parkings(_pose)                        # rien en plein parking


def _portails(D, P, M, petits=()):
    """Portails relevés : dans les ouvertures vues par le laser, ou en face de l'allée du garage ; petits : portillons (decor_acces). Une voiture stationne parfois dans l'allée, jamais dans un mur, une haie ou un bassin."""
    from decor_rue import _gare
    ctx, n = D.ctx, 0
    bu = shapely.STRtree(D.B.bati) if D.B.bati else None; T = _gene_voiture(D, M, P); G = shapely.STRtree(_gabarits(D.voitures)) if D.voitures else None
    for (x, y), cap, sorte, _ in P:
        h = ctx.alea(x, y, 23)
        if not D.pose("piliers" if sorte else "portail", x, y, None, cap, int(h.integers(6))):
            continue
        n += 1
        v = np.array([math.cos(cap), math.sin(cap)])            # regarde la rue
        for f in (4.4, 5.6):
            c = np.array([x, y]) - v * f; r = _gabarits([*c, 0.0, cap, 0.0], 0.25)[0]
            if h.random() < 0.45 and ctx.dedans(*c) and not any(a is not None and len(a.query(r, predicate="intersects")) for a in (bu, T, G)) and not roulable.dedans(ctx, [c, c + v * 2.4], 0.5).any():
                _gare(D, *c, ctx.z1(*c), cap + (math.pi if h.random() < 0.7 else 0), h)
                break
    for (x, y), cap, teinte, leger in petits:                   # p : teinte du mur, plus 6 si la clôture est légère (grillage, bois) : pas de piliers maçonnés
        D.pose("portillon", x, y, None, cap, teinte % 6 + 6 * leger)
    _devant_portail(D)
    return n


def _devant_portail(D):
    """Un lampadaire ou des bacs semés le long de la rue cèdent la place au portail ou au portillon qu'ils boucheraient."""
    V = np.concatenate([np.reshape(D.o.get(k, []), (-1, 5)) for k in ("portail", "piliers", "portillon")]); demi = np.repeat([1.5, 1.5, 0.8], [len(D.o.get(k, [])) // 5 for k in ("portail", "piliers", "portillon")])
    for g in ("lamp_rue", "lamp_lot", "lamp_av", "bacs"):
        O = np.reshape(D.o.get(g, []), (-1, 5))
        if len(V) and len(O):
            k = cKDTree(V[:, :2]).query(O[:, :2])[1]; q = V[k]; w = O[:, :2] - q[:, :2]; c, s = np.cos(q[:, 3]), np.sin(q[:, 3])
            gene = (np.abs(w[:, 0] * c + w[:, 1] * s) < 0.8) & (np.abs(w[:, 1] * c - w[:, 0] * s) < demi[k])
            if gene.any():
                D.o[g] = O[~gene].ravel().tolist()
                if not D.o[g]:
                    del D.o[g]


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
            for p, q_ in zip(C[:-1], C[1:]):
                for a, b in roulable.longe(ctx, p, q_):
                    _pose(D, a, b, *q, 0)


def filet(D):
    """Rien en travers d'une rue parmi les murets, bordures et talus posés par les autres domaines."""
    n = roulable.filet(D.ctx)
    if n:
        D.ctx.journal("triangles en travers d'une chaussée, recoupés :", n)
    n = roulable.libere_axes(D.ctx)
    if n:
        D.ctx.journal("cases d'obstacle dans l'axe d'une rue, libérées :", n)


ETAPES = [jardins, filet]
