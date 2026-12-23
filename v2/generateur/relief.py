"""Relief final : la grille de 5 m tirée du laser est recalée sous les routes et les voies ferrées.

Règles
- toute maille de la grille touchée par une chaussée, un trottoir ou un accotement passe sous la surface dessinée (JEU mètres) ;
- le bord d'une route en remblai est porté par le terrain sur un mètre et demi, puis rejoint le terrain naturel en douceur ;
- sous un pont, le terrain reste sous le tablier ; au fond d'un passage inférieur, il descend sous la chaussée."""
import numpy as np
import shapely
from rasterio import features
from rasterio.transform import from_origin
from scipy.spatial import cKDTree
import routes_reseau
import routes_surface

JEU = 0.12                                                      # profondeur du terrain sous la chaussée, en m
COURT = 90.0                                                    # au-delà, un passage en tunnel est percé sans toucher au terrain


def preparer(ctx):
    ctx.reseau = routes_reseau.Reseau(ctx)
    ctx.voirie = routes_surface.Surfaces(ctx, ctx.reseau)
    import routes_ouvrages
    routes_ouvrages.prepare(ctx)
    aplanit(ctx)


def _mailles_touchees(ctx, geoms):
    """Noeuds de la grille dont une maille voisine touche l'une des géométries."""
    gs = [g for g in geoms if g is not None and not g.is_empty]
    n = ctx.N - 1
    if not gs:
        return np.zeros((ctx.N, ctx.N), bool)
    m = features.rasterize([(g, 1) for g in gs], out_shape=(n + 2, n + 2), transform=from_origin(-ctx.PAS, ctx.COTE + ctx.PAS, ctx.PAS, ctx.PAS), fill=0, dtype="uint8", all_touched=True)[::-1] > 0
    return m[:-1, :-1] | m[1:, :-1] | m[:-1, 1:] | m[1:, 1:]


def aplanit(ctx):
    vo = ctx.voirie
    Zn = ctx.Z.copy()
    pts = np.column_stack([ctx.gx.ravel(), ctx.gy.ravel()])
    Z = Zn.ravel().copy()
    niveaux = [n for n in vo.haut if n <= 0]
    haut = np.full(len(Z), np.inf)                              # plafond imposé par les surfaces
    for niv in niveaux:
        emprise = [vo.E[niv]] + ([vo.trottoirs, vo.bords, vo.accotements] + [i["poly"] for i in vo.ilots if i["plein"]] if niv == 0 else [])
        if niv < 0:
            emprise = [shapely.union_all([routes_surface.ruban(v.P, v.N, v.hw + 0.8) for v in vo.voies if v.niv == niv and v.S[-1] < COURT] or [shapely.Polygon()])]
        touche = _mailles_touchees(ctx, emprise).ravel()
        i, q, e, lat, z, m = vo.haut[niv].proches(pts, 11.0)
        if not len(i):
            continue
        ok = np.array([v.S[-1] < COURT or v.niv == 0 for v in vo.haut[niv].voies])[q]
        i, q, e, z = i[ok], q[ok], e[ok], z[ok] - JEU
        # 1. raccord en douceur : le terrain rejoint la route la plus proche
        o = np.lexsort((e, i)); pr = o[np.r_[True, np.diff(i[o]) != 0]] if len(o) else o
        ii, ee, zz = i[pr], e[pr], z[pr]
        d = zz - Z[ii]
        porte = np.where(d > 0, 2.0, 3.0)                       # en remblai, le bord reste étroit
        fuite = np.where(d > 0.8, 4.5, 8.0)
        t = np.clip((ee - porte) / fuite, 0, 1)
        Z[ii] += d * (1 - t * t * (3 - 2 * t))
        # 2. plafond : aucune maille touchée ne dépasse la chaussée, quelle que soit la route
        k = touche[i] & (e < 8.6)
        np.minimum.at(haut, i[k], z[k])
    for v in ctx.reseau.voies:                                  # au-dessus d'un tunnel, le sol passe toujours par-dessus la voûte
        if v.niv < 0 and v.S[-1] >= COURT and v.n < 6:
            i, d = _proche(v, pts, 16.0)
            m = (v.S[d[1]] > 5) & (v.S[d[1]] < v.S[-1] - 5); i, k, e = i[m], d[1][m], d[0][m] - v.hw[d[1]][m]
            Z[i] = np.maximum(Z[i], v.Z[k] + 6.7 - 0.7 * np.clip(e - 1.5, 0, None))
    if vo.rails is not None:                                    # plateforme ferroviaire : le ballast dépasse du terrain de 45 cm
        touche = _mailles_touchees(ctx, [vo.plateforme]).ravel()
        i, q, e, _, z, _ = vo.rails.proches(pts, 9.0)
        o = np.lexsort((e, i)); pr = o[np.r_[True, np.diff(i[o]) != 0]] if len(o) else o
        ii, ee, zz = i[pr], e[pr], z[pr] - 0.62
        t = np.clip((ee - 2.5) / 6.0, 0, 1)
        Z[ii] += (zz - Z[ii]) * (1 - t * t * (3 - 2 * t))
        k = touche[i]
        np.minimum.at(haut, i[k], z[k] - 0.62)
    if not vo.esplanade.is_empty and 0 in vo.haut:              # esplanade de péage : le terrain suit la route la plus proche
        k = _mailles_touchees(ctx, [vo.esplanade]).ravel(); haut[k] = np.minimum(haut[k], vo.haut[0].z(pts[k], 60.0, 1e9) - JEU); Z[k] = np.where(haut[k] < 1e8, haut[k], Z[k])
    Z = np.minimum(_talus_unis(ctx, Z), haut)
    Z = np.minimum(Z, _sous_tabliers(ctx, pts))
    ctx.Z = _verifie(ctx, Z.reshape(ctx.N, ctx.N))
    ctx.Znaturel = Zn


def _talus_unis(ctx, Z):
    """Talus raides près des routes et des voies ferrées : la grille de 5 m y dessine des dents de scie, on les fond. Les noeuds du bord restent intacts."""
    vo = ctx.voirie
    pres = _mailles_touchees(ctx, [g.buffer(24.0, quad_segs=2) for g in (vo.E0, vo.plateforme) if not g.is_empty])
    Z = Z.reshape(ctx.N, ctx.N).copy()
    pres[[0, -1]] = False; pres[:, [0, -1]] = False
    for _ in range(3):
        gy, gx = np.gradient(Z, ctx.PAS)
        k = np.clip((np.hypot(gx, gy) - 0.45) / 0.4, 0, 1) * pres * 0.7
        m = Z.copy(); m[1:-1, 1:-1] = (4 * Z[1:-1, 1:-1] + 2 * (Z[:-2, 1:-1] + Z[2:, 1:-1] + Z[1:-1, :-2] + Z[1:-1, 2:]) + Z[:-2, :-2] + Z[2:, 2:] + Z[:-2, 2:] + Z[2:, :-2]) / 16
        Z += k * (m - Z)
    return Z.ravel()


def _proche(v, pts, rayon):
    """Points à moins de `rayon` de l'axe d'une voie : (indices, (distance, indice du point de la voie))."""
    d, k = cKDTree(v.P).query(pts, distance_upper_bound=rayon)
    i = np.flatnonzero(np.isfinite(d))
    return i, (d[i], k[i])


def _sous_tabliers(ctx, pts):
    """Plafond sous les ponts : le dessous du tablier, sauf tout près des culées."""
    vo = ctx.voirie
    p = np.full(len(pts), np.inf)
    for niv in [n for n in vo.haut if n > 0]:
        h = vo.haut[niv]
        i, q, e, lat, z, m = h.proches(pts, 5.0)
        ep = np.array([epaisseur(v) for v in h.voies])
        if len(i):
            np.minimum.at(p, i, z - ep[q] - 0.15)
    return p


def epaisseur(v):
    """Épaisseur du tablier d'un pont selon sa longueur, en m."""
    return float(np.clip(0.35 + v.S[-1] / 45.0, 0.5, 1.6))


def _verifie(ctx, Z):
    """Contrôle final : aux sommets de la chaussée, le terrain affiché doit rester dessous ; sinon on abaisse la maille."""
    vo = ctx.voirie
    if 0 not in vo.haut:
        return Z
    v0 = [v for v in vo.haut[0].voies]
    Q = np.concatenate([v.P + v.N * (v.hw * f)[:, None] for v in v0 for f in (-1, -0.5, 0, 0.5, 1)])
    ok = ((Q >= 0) & (Q <= ctx.COTE)).all(1)
    Q = Q[ok]
    zr = vo.haut[0].z(Q)
    for _ in range(6):
        ctx.Z = Z
        trop = triangle(ctx, Q) - (zr - 0.05)
        mal = trop > 0
        if not mal.any():
            break
        c = np.minimum((Q[mal] / ctx.PAS).astype(int), ctx.N - 2)
        for di, dj in ((0, 0), (1, 0), (0, 1), (1, 1)):
            np.subtract.at(Z, (c[:, 1] + dj, c[:, 0] + di), 0)
            cible = Z.copy()
            np.minimum.at(cible, (c[:, 1] + dj, c[:, 0] + di), Z[c[:, 1] + dj, c[:, 0] + di] - trop[mal] - 0.02)
            Z = cible
    ctx.reliefs_perces = int(mal.sum())
    return Z


def triangle(ctx, Q):
    """Hauteur du terrain tel qu'il est dessiné : deux triangles par maille, diagonale sud-ouest nord-est."""
    f = np.clip(Q / ctx.PAS, 0, ctx.N - 1.000001)
    i, j = f[:, 0].astype(int), f[:, 1].astype(int)
    u, v = f[:, 0] - i, f[:, 1] - j
    a, b, c, d = ctx.Z[j, i], ctx.Z[j, i + 1], ctx.Z[j + 1, i + 1], ctx.Z[j + 1, i]
    return np.where(u > v, a + (b - a) * u + (c - b) * v, a + (c - d) * u + (d - a) * v)
