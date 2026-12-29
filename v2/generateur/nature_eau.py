"""Eau : mer, étangs, lacs, rivières, ruisseaux, canaux, piscines.
preparer() creuse ctx.Z sous l'eau ; construire() ajoute la couche `eau`.
Couche `eau`, couleur des sommets (3 octets) = données pour le matériau du jeu : R profondeur / 8 m, G distance au bord / 60 m, B type / 8.
Types : 0 mer, 1 étang ou lac, 2 rivière, 3 piscine, 4 canal ou ruisseau."""
import numpy as np
from scipy import ndimage as ndi
from shapely import affinity
from shapely.geometry import LineString, Point, Polygon
from shapely.geometry.polygon import orient
from shapely.ops import unary_union
from contexte import COTE, MARGE, N, PAS, quads, triangule
import quais
from nature_outils import L, actif, coeur, lis, niveau, plaque, routes

MER, LAC, RIVIERE, PISCINE, CANAL = range(5)
PROF_MAX, DIST_MAX = 8.0, 60.0
COURANTS = ("Ecoulement naturel", "Ecoulement canalisé", "Canal", "Ecoulement artificiel")
SECS = ("Réservoir-bassin d'orage", "Marais", "Glacier, névé", "Réservoir-bassin piscicole")


def code(prof, dist, typ):
    prof, dist = np.broadcast_arrays(np.asarray(prof, float), np.asarray(dist, float))
    return np.stack([np.clip(prof / PROF_MAX, 0, 1), np.clip(dist / DIST_MAX, 0, 1), np.full(prof.shape, typ / 8.0)], -1)


# ---- surfaces ----
def mer(ctx, bas):
    """Mer : hors des communes, au niveau zéro, en un seul grand morceau."""
    terre = plaque([g for g, _ in ctx.couche("commune")])
    m = ~terre & (bas < 0.8)
    if not m.any():
        return m
    lab, n = ndi.label(m)
    t = ndi.sum(m, lab, range(1, n + 1))
    grand = np.isin(lab, 1 + np.flatnonzero(t > 2500))                                 # au moins un hectare
    if not grand.any():
        return np.zeros_like(m)
    # le trait de côte des communes date un peu : on suit le laser, la mer mouille tout ce qui est sous 12 cm près d'elle
    pres = ndi.distance_transform_edt(~grand) * 2 < 45
    m = grand & (bas < 0.45) | (pres & (bas < 0.12))
    m = ndi.binary_opening(ndi.binary_closing(m, iterations=2), iterations=2) | (grand & (ndi.distance_transform_edt(grand) > 10)); b = quais.bateaux(ctx, terre, bas) & ~m
    if b.any():                                                                        # un port plein de bateaux : ceux qui touchent la mer
        lab, n = ndi.label(m | b); b &= np.isin(lab, np.unique(lab[m])); m |= b
        lab, n = ndi.label(~m); t = ndi.sum(~m, lab, range(n + 1)); m |= (t < 15)[lab] & ndi.binary_dilation(b, iterations=2)       # un mât isolé
    return m


def niveau_plan(ctx, g, bas):
    """Altitude d'un plan d'eau immobile : la valeur la plus fréquente du laser, ou celle de la BD TOPO s'il déborde du bloc."""
    import shapely
    zs = shapely.get_coordinates(g, include_z=True)[:, 2]
    zs = zs[np.isfinite(zs)]
    zb = float(np.median(zs)) if len(zs) else 0.0
    v = bas[plaque([g])]
    v = v[np.isfinite(v)]
    if len(v) < 8:
        return zb
    h, e = np.histogram(v, bins=np.arange(v.min() - 0.1, v.max() + 0.3, 0.1))
    zl = float(e[np.argmax(h)] + 0.05)
    deborde = not ctx.cadre_m.contains(g)
    return zb if deborde and abs(zb - zl) < 1.2 and zb > 1 else zl


def surfaces(ctx, bas):
    """Masque, niveau et type de l'eau, plaques de 2 m."""
    n = bas.shape[0]
    W, T = np.full((n, n), np.nan, np.float32), np.zeros((n, n), np.uint8)
    m_mer = mer(ctx, bas); cote_mer = ndi.binary_dilation(m_mer, iterations=2)
    courant, rares, ouverts = (np.zeros((n, n), bool) for _ in range(3))
    for g, p in sorted(ctx.couche("surface_hydrographique", True), key=lambda o: -o[0].area):
        nat = p.get("nature") or ""
        if niveau(p) < 0 or not actif(p) or nat in SECS:
            continue
        k = plaque([g])
        if nat in COURANTS:
            courant |= k
            if p.get("persistance") == "Intermittent":
                rares |= k
        elif nat == "Lagune" or "portuaire" in nat:
            W[k] = 0.15 if nat == "Lagune" and not m_mer[k].any() else 0.0; T[k] = LAC if nat == "Lagune" else MER
        elif p.get("persistance") != "Intermittent" and g.area > 60:
            W[k] = niveau_plan(ctx, g, bas); T[k] = LAC
            if (cote_mer & k).sum() > 20 and np.nanmax(W[k]) < 1.3:                    # un bassin ouvert sur la mer est à son niveau : le laser n'y a vu que pontons et bateaux
                W[k] = 0.0; ouverts |= k
    courant &= ~np.isfinite(W) & ~m_mer
    if courant.any():                                                                  # niveau d'une rivière : laser lissé dans le lit seulement
        v = np.where(courant, bas, 0); p = courant.astype(np.float32)
        s = ndi.gaussian_filter(v, 6) / np.maximum(ndi.gaussian_filter(p, 6), 1e-4)
        ec = np.sqrt(np.maximum(ndi.gaussian_filter(np.where(courant, (bas - s) ** 2, 0), 6) / np.maximum(ndi.gaussian_filter(p, 6), 1e-4), 0))
        W[courant] = np.maximum((s - 0.6 * np.minimum(ec, 0.8))[courant], 0.0); T[courant] = RIVIERE
    W[m_mer] = 0.0; T[m_mer] = MER
    return W, T, rares & courant, ouverts


def bruit(ctx, res, taille, graine=0):
    """Bruit doux -1..1 continu d'un bloc à l'autre (somme d'ondes sur coordonnées absolues)."""
    n = int(round(L / res)); c = np.arange(n) * res
    X = ctx.XO - MARGE + c[None, :]; Y = ctx.YO + COTE + MARGE - c[:, None]
    r = np.random.default_rng(graine); a = np.zeros((n, n))
    for _ in range(7):
        t = r.uniform(0, 2 * np.pi); f = 2 * np.pi / (taille * r.uniform(0.6, 1.6))
        a += np.sin((X * np.cos(t) + Y * np.sin(t)) * f + r.uniform(0, 6.28) + 1.7 * np.sin((X * np.sin(t) - Y * np.cos(t)) * f * 0.6))
    return a / 3.7


def preparer(ctx):
    """Calcule l'eau et creuse le relief final sous elle, jamais sous une route au sol, une voie ferrée ou un bâtiment."""
    bas = ndi.zoom(ctx.mnt_s, 0.5, order=1, grid_mode=True, mode="nearest").astype(np.float32)
    W, T, rares, ouverts = surfaces(ctx, bas)
    m = np.isfinite(W)
    e = dict(W=W, T=T, masque=m, rares=rares, bas=bas, sable=[], galets=np.zeros_like(m))
    ctx.eau = e
    if m.any():
        dist = ndi.distance_transform_edt(m) * 2
        ondul = bruit(ctx, 2.0, 38, 11)
        prof = np.where(T == MER, np.minimum(0.12 + dist * 0.045, 5.5), np.where(T == LAC, np.minimum(0.15 + dist * 0.09, 4.0), np.minimum(0.12 + dist * 0.12, 1.1)))
        riv = T == RIVIERE
        prof = np.where(riv, prof + 0.28 * ondul - np.where(rares, 0.45, 0.1), prof)       # lit de galets : des bancs dépassent du filet d'eau
        e["prof"] = prof
        libre = protege(ctx)
        gx, gy = ctx.gx.ravel(), ctx.gy.ravel()
        dedans = lis(ctx, m.astype(np.float32), gx, gy, 2.0).reshape(N, N) > 0.5
        i = ndi.distance_transform_edt(~m, return_distances=False, return_indices=True)
        Wp = W[i[0], i[1]]
        w, p = (lis(ctx, a, gx, gy, 2.0).reshape(N, N) for a in (Wp, prof))
        ok = dedans & libre
        riviere = lis(ctx, riv.astype(np.uint8), gx, gy, 2.0, 0).reshape(N, N) > 0
        cible = w - p
        # en rivière on ne fait que descendre un peu : les bancs de galets gardent leur hauteur
        ctx.Z[ok & ~riviere] = np.minimum(ctx.Z, cible)[ok & ~riviere]
        ctx.Z[ok & riviere] = np.minimum(ctx.Z, np.maximum(cible, ctx.Z - 1.6))[ok & riviere]
        e["Wp"] = Wp
        rehausse_rives(ctx, e, w, ~dedans & libre)
    natures(ctx, e)
    T[ouverts] = MER                                                                   # la même eau que la mer : sans cela, des plaques vertes dans le port de Collioure
    return e


def rehausse_rives(ctx, e, w, permis):
    """Au bord de la mer et des étangs, un terrain plus bas que l'eau est relevé de quelques centimètres : la rive est nette."""
    calme = ndi.binary_dilation(e["masque"] & (e["T"] != RIVIERE), iterations=7) & ~e["masque"]
    if not calme.any():
        return
    gx, gy = ctx.gx.ravel(), ctx.gy.ravel()
    pres = (lis(ctx, calme.astype(np.uint8), gx, gy, 2.0, 0).reshape(N, N) > 0) & permis
    ctx.Z[pres] = np.maximum(ctx.Z, w + 0.18)[pres]


def protege(ctx):
    """Noeuds de la grille où l'on a le droit de creuser."""
    voies = [g.buffer(4.5) for g, p in ctx.couche("troncon_de_voie_ferree", True) if niveau(p) == 0]
    interdit = plaque(routes(ctx, 4.5, 0) + voies + [g.buffer(3) for g, _ in ctx.couche("batiment")], 2.0, True)
    # sous un pont, on ne creuse pas près des culées ; au milieu, le lit reste celui de la rivière
    ponts = [g for g, p in ctx.couche("troncon_de_route") if niveau(p) > 0]
    culees = [Point(q.coords[k][:2]).buffer(7) for g in ponts for q in getattr(g, "geoms", [g]) for k in (0, -1)]
    interdit |= plaque(culees, 2.0, True)
    return lis(ctx, interdit.astype(np.float32), ctx.gx.ravel(), ctx.gy.ravel(), 2.0).reshape(N, N) < 0.25


def natures(ctx, e):
    """Sable des plages et galets des rivières, pour la nature du sol."""
    est = plaque([g for g, p in ctx.couche("zone_d_estran", True) if p.get("nature") == "Sable"])
    m_mer = e["masque"] & (e["T"] == MER)
    if m_mer.any():
        from nature_outils import reduit
        ph = reduit(ctx.photo.astype(np.float32) / 255, 2)
        clair = ndi.uniform_filter(ph.mean(-1), 5) > 0.52
        neutre = ndi.uniform_filter(ph.max(-1) - ph.min(-1), 5) < 0.22
        pres = ndi.distance_transform_edt(~m_mer) * 2
        plage = clair & neutre & (pres < 170) & (e["bas"] < 4.0) & ~plaque([g.buffer(2) for g, _ in ctx.couche("batiment")] + routes(ctx, 2.0))
        plage = ndi.binary_opening(ndi.binary_closing(plage | (est & ~m_mer), iterations=2), iterations=2)
        lab, n = ndi.label(plage | m_mer)                                                   # seulement ce qui touche la mer
        bon = np.unique(lab[m_mer & (lab > 0)])
        plage = np.isin(lab, bon) & plage & (pres < 170)
        # pas de sable au pied des rochers ni sur les quais : il faut une vraie largeur
        t = ndi.binary_opening(plage, iterations=5); t = ndi.binary_dilation(t, iterations=5) & plage
        e["plage"] = t
        e["sable"] = [t, m_mer]
    else:
        e["sable"] = [est]
    lit = e["masque"] & (e["T"] == RIVIERE)
    e["galets"] = ndi.binary_dilation(lit, iterations=2) & ~plaque(routes(ctx, 1.0, 0))
    lac = e["masque"] & (e["T"] == LAC)
    e["galets"] |= lac


# ---- maillage ----
def rivage(e):
    """Distance au rivage, en m. Un quai n'en est pas un : ni vagues, ni écume, ni haut-fond au pied de son mur (e["quai"], rempli par quais.py)."""
    d = ndi.distance_transform_edt(e["masque"]) * 2
    return d + np.clip(DIST_MAX - d, 0, None) * e["quai"] if "quai" in e else d


def nappes(ctx):
    """Surface de l'eau posée à son niveau, un peu plus large que le lit : c'est le relief qui dessine la rive."""
    e = ctx.eau
    if not e["masque"].any():
        return
    gx, gy = ctx.gx.ravel(), ctx.gy.ravel()
    dist = rivage(e)
    m = lis(ctx, ndi.binary_dilation(e["masque"], iterations=3).astype(np.float32), gx, gy, 2.0).reshape(N, N) > 0.5
    quai = e.get("quai_noeuds", np.zeros_like(m)); m |= quai                           # l'eau va jusqu'au mur d'un quai, et un peu dessous (quais.py)
    i = ndi.distance_transform_edt(~e["masque"], return_distances=False, return_indices=True)
    typ = lis(ctx, e["T"][i[0], i[1]], gx, gy, 2.0, 0).reshape(N, N)
    W = lis(ctx, e["Wp"], gx, gy, 2.0).reshape(N, N); D = lis(ctx, dist, gx, gy, 2.0).reshape(N, N)
    W = np.where(typ == RIVIERE, W, np.round(W, 2))
    P = np.maximum(W - ctx.Z, 0)
    P[m & ~ndi.binary_erosion(m, np.ones((3, 3)), border_value=1)] = 0                  # la nappe finit toujours transparente
    P[quai] = np.maximum(P[quai], 4.0)                                                 # sauf contre un mur : l'eau y est profonde
    plein = m[:-1, :-1] & m[1:, :-1] & m[:-1, 1:] & m[1:, 1:]
    calme = (D >= DIST_MAX - 2) & (P >= 3.9)                                           # au large : grandes mailles
    libre = plein.copy()
    for k in (16, 8, 4, 1):
        for a in range(0, N - 1, k):
            for b in range(0, N - 1, k):
                if k == 1:
                    break
                if libre[a:a + k, b:b + k].all() and calme[a:a + k + 1, b:b + k + 1].all() and np.ptp(W[a:a + k + 1, b:b + k + 1]) < 1e-3:
                    libre[a:a + k, b:b + k] = False
                    carre(ctx, W, P, D, typ, np.array([a]), np.array([b]), k)
    a, b = np.nonzero(libre)
    carre(ctx, W, P, D, typ, a, b, 1)


def carre(ctx, W, P, D, typ, a, b, k):
    def s(i, j):
        return np.column_stack([j * PAS, i * PAS, W[i, j]]), code(P[i, j], D[i, j], 0) + np.column_stack([0 * i, 0 * i, typ[i, j] / 8.0])
    A, B, C, E = s(a, b), s(a, b + k), s(a + k, b + k), s(a + k, b)
    ctx.ajoute("eau", quads(A[0], B[0], C[0], E[0]), quads(A[1], B[1], C[1], E[1]))


def ruisseaux(ctx):
    """Ruisseaux permanents et canaux étroits : ruban d'eau au fond du talweg, coupé sous les routes."""
    e = ctx.eau
    surf = unary_union([g.buffer(1) for g, p in ctx.couche("surface_hydrographique", True) if niveau(p) >= 0])
    rt = unary_union(routes(ctx, 0.6, 0) + [g.buffer(1.5) for g, _ in ctx.couche("batiment")])
    lits = []
    for g, p in ctx.couche("troncon_hydrographique", True):
        if p.get("nature") not in COURANTS or niveau(p) != 0 or p.get("fictif") or not actif(p) or p.get("persistance") != "Permanent":
            continue
        canal = p["nature"] != "Ecoulement naturel"
        large = {"Entre 0 et 5 m": 2.2 if canal else 1.8, "Entre 5 et 15 m": 5.0}.get(p.get("classe_de_largeur"), 1.8)
        k = LineString(np.asarray(g.coords)[:, :2]) if g.geom_type == "LineString" else g
        k = k.intersection(ctx.cadre).difference(surf).difference(rt)
        for l in getattr(k, "geoms", [k]):
            if l.geom_type == "LineString" and l.length > 6:
                ruban(ctx, l, large, CANAL); lits.append(l.buffer(large / 2 + (0.3 if canal else 1.0)))
    if lits:
        e["galets"] |= plaque(lits)


def ruban(ctx, l, large, typ):
    n = max(2, int(l.length / 4) + 1)
    P = np.array([l.interpolate(t).coords[0] for t in np.linspace(0, l.length, n)])
    T = np.gradient(P, axis=0); T /= np.linalg.norm(T, axis=1)[:, None] + 1e-9
    Nn = np.column_stack([-T[:, 1], T[:, 0]]) * large / 2
    z = np.max([ctx.z(P + Nn * k) for k in (-0.8, 0, 0.8)], axis=0) + 0.06
    z = np.maximum(z, ndi.maximum_filter1d(z, 3) - 0.25)
    bord = [np.column_stack([P + Nn * k, z]) for k in (1, 0, -1)]
    c = [np.tile(code(0.02 if k else 0.45, 0.0 if k else 1.4, typ), (n, 1)) for k in (1, 0, 1)]
    for a in (0, 1):
        G, C, D, E = bord[a], c[a], bord[a + 1], c[a + 1]
        ctx.ajoute("eau", quads(D[:-1], D[1:], G[1:], G[:-1]), quads(E[:-1], E[1:], C[1:], C[:-1]))


# ---- piscines ----
def piscines(ctx):
    """Bassins des jardins : ceux du cadastre et d'OpenStreetMap que la photo ne contredit pas, et ceux que la photo montre sans que personne les ait relevés (nature_piscines.py)."""
    from decor_jardins import ecarte_bassin
    from nature_sol import GRAVIER
    import nature_piscines
    ctx.bassins, n = [], [0] * 4
    for g, source in nature_piscines.retenues(ctx):
        q = np.asarray(g.minimum_rotated_rectangle.exterior.coords)[:4]; u, v = q[1] - q[0], q[2] - q[1]
        if np.hypot(*u) < np.hypot(*v):
            u, v = v, u
        x, y = q.mean(0); x1, y1 = ecarte_bassin(ctx, x, y, np.hypot(*u), np.hypot(*v), np.arctan2(u[1], u[0]))
        ctx.bassins.append(bassin(ctx, affinity.translate(g, x1 - x, y1 - y))); n[source] += 1      # aucune voiture garée ni aucun arbre dedans (decor_jardins, nature_couronnes)
    if ctx.bassins:
        ctx.sol[coeur(plaque([m.buffer(1.2) for m in ctx.bassins]), 2.0)] = GRAVIER       # ni herbe ni buisson dans le bassin
    ctx.journal(f"nature : {sum(n)} piscines (photo seule {n[0]}, cadastre {n[1]}, OpenStreetMap {n[2]}, les deux {n[3]})")


def bassin(ctx, g):
    """Bassin à sa vraie forme, coins coupés, margelle claire, posé sur le point haut du terrain ; une quarantaine de triangles : il y en a plus de six cents dans certains blocs."""
    q = np.asarray(g.minimum_rotated_rectangle.exterior.coords); l_ = min(np.hypot(*(q[1] - q[0])), np.hypot(*(q[2] - q[1]))); r = min(0.7, l_ / 4)
    p = g.simplify(0.15).buffer(-r).buffer(r, quad_segs=1).simplify(0.04); p = g if p.is_empty or p.geom_type != "Polygon" else p
    c0 = np.asarray(p.centroid.coords[0]); pts = np.asarray(orient(p).exterior.coords)[:, :2]
    u, v = pts[:-1] - c0, pts[1:] - c0
    if (u[:, 0] * v[:, 1] - u[:, 1] * v[:, 0] < 0).any():                              # un haricot trop creusé ne s'ouvre pas en éventail : son enveloppe suffit
        p = p.convex_hull; c0 = np.asarray(p.centroid.coords[0]); pts = np.asarray(orient(p).exterior.coords)[:, :2]
    m = p.buffer(0.55, join_style="mitre", mitre_limit=1.6); c = np.asarray(m.exterior.coords)[:-1]
    z = float(ctx.z(c).max()) + 0.10; bas = float(ctx.z(c).min()) - 0.3
    n = len(pts) - 1; tri = np.stack([np.tile(c0, (n, 1)), pts[:-1], pts[1:]], 1)
    bord = code([1.2] * n, [0] * n, PISCINE)
    col = np.stack([code([1.7] * n, [l_ / 2] * n, PISCINE), bord, bord], 1)
    ctx.ajoute("eau", np.dstack([tri, np.full(tri.shape[:2], z - 0.05)]), col, ancre=tuple(c0))
    A = triangule(m.difference(p)); gris = np.array([0.86, 0.83, 0.77])
    ctx.ajoute("plein", np.dstack([A, np.full(A.shape[:2], z)]), gris, ancre=tuple(c0))
    q = c if m.exterior.is_ccw else c[::-1]; q2 = np.roll(q, -1, 0); un = np.ones(len(q))
    mur = lambda c, h: np.column_stack([c, un * h])
    ctx.ajoute("plein", quads(mur(q, bas), mur(q2, bas), mur(q2, z), mur(q, z)), gris * 0.85, ancre=tuple(c0))
    return m


def leger(ctx):
    """Eau simplifiée pour la version lointaine : triangles (n, 3, 3) et couleurs codées comme la couche `eau` (à ranger dans l.bin par leger.py)."""
    e = ctx.eau
    n = 40; k = COTE // n
    c = np.arange(n + 1) * k
    X, Y = np.meshgrid(c, c)
    if not e["masque"].any():
        return np.zeros((0, 3, 3)), np.zeros((0, 3, 3))
    lit = lambda a, o=1: lis(ctx, a, X.ravel(), Y.ravel(), 2.0, o).reshape(X.shape)
    part = lit(ndi.uniform_filter(e["masque"].astype(np.float32), k // 2)); i = ndi.distance_transform_edt(~e["masque"], return_distances=False, return_indices=True)
    W = lit(e["Wp"]); T = lit(e["T"][i[0], i[1]], 0); D = lit(rivage(e))
    v = part > 0.3
    a, b = np.nonzero(v[:-1, :-1] & v[1:, :-1] & v[:-1, 1:] & v[1:, 1:])
    if not len(a):
        return np.zeros((0, 3, 3)), np.zeros((0, 3, 3))
    P = np.minimum(D * 0.06, 6)
    s = lambda i, j: (np.column_stack([j * k, i * k, W[i, j] + 0.3]), code(P[i, j], D[i, j], 0) + np.column_stack([0 * i, 0 * i, T[i, j] / 8.0]))
    A, B, C, E = s(a, b), s(a, b + 1), s(a + 1, b + 1), s(a + 1, b)
    return quads(A[0], B[0], C[0], E[0]), quads(A[1], B[1], C[1], E[1])
