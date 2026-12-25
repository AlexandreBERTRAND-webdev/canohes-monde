"""Terrasses des parkings : de vraies surfaces presque planes, séparées par des murs de soutènement ou des talus plantés.

Le relief du jeu a une maille de 5 m : un mur de deux mètres y devient une pente de bitume. Ici, le laser à 1 m dit où le parking est plat et où il ne l'est pas :
- `coupe` sépare les terrasses ; ce qui est raide (plus de PENTE) entre deux terrasses reste au terrain : un talus, planté ou non ;
- chaque terrasse reçoit son plan : aux noeuds de 5 m, la droite de régression locale du laser, lu seulement sur cette terrasse. Le mur d'à côté ne la tire pas ;
- `creuse` fait passer le terrain dessous ; `bords` ferme les côtés : talus d'herbe si la pente est douce, mur de soutènement et muret au-dessus d'un vide."""
import math
import numpy as np
import shapely
from scipy import ndimage as ndi
from shapely.geometry import Polygon
import relief
from contexte import COTE, MARGE

PENTE, MINI = 0.20, 45                                           # pente d'un talus (m/m) ; plus petite terrasse, en m2
JEU = 0.06                                                      # profondeur du terrain sous la surface, en m
SIGMA = 5.0                                                     # rayon de la régression, en m


def morceaux(g, mini=0.0):
    return [q for q in getattr(g, "geoms", [g]) for q in getattr(q, "geoms", [q]) if q.geom_type == "Polygon" and q.area > mini]


def _unit(L):
    return shapely.union_all(L) if len(L) else Polygon()


# ---------------------------------------------------------------- découpe

def coupe(ctx, S):
    """Terrasses d'un parking : ([(contour, plan)], talus). plan = (i0, j0, hauteurs aux noeuds de 5 m)."""
    x0, y0, x1, y1 = S.bounds; n = ctx.mnt.shape[0]; m = 14
    c0, c1, r0, r1 = max(0, int(x0 + MARGE - m)), min(n, int(x1 + MARGE + m) + 1), max(0, int(COTE + MARGE - y1 - m)), min(n, int(COTE + MARGE - y0 + m) + 1)
    if c1 - c0 < 8 or r1 - r0 < 8:
        return [], Polygon()
    z = ctx.mnt[r0:r1, c0:c1].astype(np.float64); X, Y = np.meshgrid(np.arange(c0, c1) + 0.5 - MARGE, COTE + MARGE - np.arange(r0, r1) - 0.5); shapely.prepare(S); dans = shapely.contains_xy(S, X, Y)
    if dans.sum() < 6:
        return [(S, _plan(ctx, S, z, dans | ndi.binary_dilation(dans, iterations=3), X, Y))], Polygon()
    gy, gx = np.gradient(ndi.gaussian_filter(z, 1.0)); raide = dans & (np.hypot(gx, gy) > PENTE); lab, _ = ndi.label(raide); raide &= (np.bincount(lab.ravel()) >= 10)[lab]      # une bosse n'est pas un mur
    plat = ndi.binary_opening(dans & ~raide, np.ones((3, 3))) if raide.any() else dans
    lab, k = ndi.label(plat); origine = lab
    if raide.any():
        lab, k = _ferme(z, raide, lab, k)
    aire = np.bincount(lab.ravel(), minlength=k + 1); aire[0] = 0; bons = np.flatnonzero(aire >= min(MINI, 0.5 * dans.sum()))
    if not len(bons):
        return [], S
    if len(bons) == 1 and not raide.any():
        return [(S, _plan(ctx, S, z, dans, X, Y))], Polygon()
    ok = np.isin(lab, bons); d, i = ndi.distance_transform_edt(~ok, return_indices=True); L = np.where(d <= 1.6, lab[i[0], i[1]], 0)
    # autour du parking, chaque pixel suit le bord le plus proche : le contour d'origine, bien droit, n'est pas entamé
    dd, i = ndi.distance_transform_edt(~dans, return_indices=True); zone = dd <= 5; L = np.where(dans, L, L[i[0], i[1]])
    from rasterio import features
    from rasterio.transform import from_origin
    P, V = [], []
    for g, v in features.shapes(L.astype(np.int32), mask=zone, transform=from_origin(c0 - MARGE, COTE + MARGE - r0, 1, 1)):
        P.append(shapely.geometry.shape(g)); V.append(int(v))
    P = shapely.coverage_simplify(np.array(P, dtype=object), 3.0); P = np.array([shapely.make_valid(p) for p in P], dtype=object); V = np.array(V); T = []
    for v in bons:
        s = shapely.intersection(S, _unit(P[V == v])).buffer(-0.7, join_style="mitre", mitre_limit=2.5).buffer(0.7, join_style="mitre", mitre_limit=2.5).intersection(S)
        T += [(_unit([q]), v) for q in morceaux(s, 0.5 * MINI if len(bons) > 1 else 10)]
    reste = morceaux(S.difference(_unit([t for t, _ in T])), 0.0); talus = []
    for q in reste:                                              # une lamelle le long d'un bord n'est pas un talus : elle revient à la terrasse voisine
        if q.buffer(-0.6).area < 0.15 * q.area and q.area < 40:
            j = max(range(len(T)), key=lambda j: T[j][0].buffer(0.05).intersection(q).area, default=None)
            if j is not None and T[j][0].distance(q) < 0.05:
                T[j] = (shapely.union_all([T[j][0], q.buffer(0.01)]).difference(_unit([t for h, (t, _) in enumerate(T) if h != j])), T[j][1]); continue
        talus.append(q)
    return [(t, _plan(ctx, t, z, _coeur(lab == v), X, Y, origine)) for t, v in T if not t.is_empty], _unit(talus)


def _ferme(z, raide, lab, k):
    """Un mur qui s'arrête au milieu d'une zone plate sépare quand même deux niveaux : on le prolonge, au plus court, jusqu'au bord ou au mur suivant."""
    out = lab.copy(); r = 5; yy, xx = np.mgrid[-r:r + 1, -r:r + 1]; d = (yy * yy + xx * xx <= r * r + 1).astype(float); w = raide.astype(float); f = lambda c: ndi.correlate(w, c, mode="constant")
    s = np.maximum(f(d), 1); ox, oy = f(d * xx) / s, f(d * yy) / s; bout = raide & (np.hypot(ox, oy) > 1.7) & (s >= 6); bl, nb = ndi.label(bout, np.ones((3, 3)))      # bout de mur : tout le mur voisin est du même côté
    P = [max(zip(*np.nonzero(bl == b)), key=lambda q: math.hypot(ox[q], oy[q])) for b in range(1, nb + 1)]; coupes = np.zeros_like(raide)
    for i, j in P:
        g = math.hypot(ox[i, j], oy[i, j]); ux, uy = ox[i, j] / g, oy[i, j] / g; a, b = int(round(i + 3 * uy)), int(round(j + 3 * ux)); q = (slice(max(0, a - 7), a + 8), slice(max(0, b - 7), b + 8)); h = z[q][lab[q] > 0]
        if len(h) < 20 or np.ptp(np.percentile(h, (10, 90))) < 0.5:                                      # de part et d'autre du mur, la même hauteur : rien à séparer
            continue
        rayons = []
        for t in np.arange(-80, 81, 10) * math.pi / 180:
            vx, vy = -ux * math.cos(t) + uy * math.sin(t), -uy * math.cos(t) - ux * math.sin(t); n = np.arange(1.0, 26.0, 0.5); rr, cc = np.round(i + n * vy).astype(int), np.round(j + n * vx).astype(int); ok = (rr >= 0) & (rr < z.shape[0]) & (cc >= 0) & (cc < z.shape[1]); rr, cc = rr[ok], cc[ok]
            v = lab[rr, cc] > 0; e = int(v.argmax()) if v.any() else 99
            if e > 6:
                continue
            fin = ~v[e:]; fin[:2] = False; h = e + int(fin.argmax()) if fin.any() else len(v)
            if h < len(v) or len(v) < 50:
                rayons.append((h * (1 + 0.3 * abs(math.sin(t))), rr[:h], cc[:h]))
        if rayons:
            _, rr, cc = min(rayons, key=lambda o: o[0]); coupes[rr, cc] = True
    if coupes.any():
        for v in range(1, k + 1):
            l2, n2 = ndi.label((lab == v) & ~ndi.binary_dilation(coupes)); gros = np.flatnonzero(np.bincount(l2.ravel(), minlength=n2 + 1)[1:] >= MINI) + 1
            if len(gros) > 1:                                    # la première partie garde son numéro ; les miettes suivent la partie la plus proche
                num = np.r_[0, np.zeros(n2, int)]; num[gros] = np.r_[v, out.max() + 1 + np.arange(len(gros) - 1)]; g = ndi.distance_transform_edt(~np.isin(l2, gros), return_distances=False, return_indices=True); out[lab == v] = num[l2[g[0], g[1]]][lab == v]
    return out, int(out.max())


def _coeur(m):
    e = ndi.binary_erosion(m); return e if e.sum() > max(30, 0.3 * m.sum()) else m


def _plan(ctx, S, z, m, X, Y, voisins=None):
    """Hauteurs aux noeuds de 5 m autour du contour S : régression plane locale du laser sur les pixels m (pente un peu retenue sur une bande étroite).
    voisins : zones plates d'origine ; ce qui, de l'autre côté d'une coupe, prolonge la même surface sert aussi, et les deux terrasses se rejoignent sans marche."""
    p = _regression(ctx, S, z, m, X, Y)
    if voisins is not None and m.any():
        v = np.isin(voisins, np.setdiff1d(np.unique(voisins[m]), [0])) & ~m & (ndi.distance_transform_edt(~m) < 10)
        if v.any():
            v[v] = np.abs(z[v] - plan_en(ctx, p, np.column_stack([X[v], Y[v]]))) < 0.12
            if v.any():
                p = _regression(ctx, S, z, m | v, X, Y)
    return p


def _regression(ctx, S, z, m, X, Y):
    pas = ctx.PAS; x0, y0, x1, y1 = S.bounds; i0, i1, j0, j1 = max(0, math.floor(x0 / pas) - 1), min(ctx.N - 1, math.ceil(x1 / pas) + 1), max(0, math.floor(y0 / pas) - 1), min(ctx.N - 1, math.ceil(y1 / pas) + 1)
    if i1 <= i0 or j1 <= j0:
        return i0, j0, np.zeros((2, 2))
    gx, gy = np.meshgrid(np.arange(i0, i1 + 1) * pas, np.arange(j0, j1 + 1) * pas); ox, oy, oz = X.mean(), Y.mean(), float(np.median(z[m])) if m.any() else 0.0
    x, y, h = X - ox, Y - oy, z - oz; pos = [(Y[0, 0] - gy).ravel(), (gx - X[0, 0]).ravel()]; u, v = (gx - ox).ravel(), (gy - oy).ravel()
    f = lambda a: ndi.map_coordinates(ndi.gaussian_filter(np.where(m, a, 0.0), SIGMA, mode="constant", truncate=5), pos, order=1, mode="nearest")
    s, sx, sy, sxx, sxy, syy, sz, sxz, syz = (f(a) for a in (np.ones_like(h), x, y, x * x, x * y, y * y, h, x * h, y * h)); r = np.full(len(s), np.nan); k = s > 1e-6
    s, sx, sy, sxx, sxy, syy, sz, sxz, syz, u, v = (a[k] for a in (s, sx, sy, sxx, sxy, syy, sz, sxz, syz, u, v))
    cx, cy, cxx, cxy, cyy = sx / s - u, sy / s - v, sxx / s - 2 * u * sx / s + u * u, sxy / s - u * sy / s - v * sx / s + u * v, syy / s - 2 * v * sy / s + v * v; mz, cxz, cyz = sz / s, sxz / s - u * sz / s, syz / s - v * sz / s
    M = np.stack([np.stack([np.ones_like(cx), cx, cy], -1), np.stack([cx, cxx + 0.6, cxy], -1), np.stack([cy, cxy, cyy + 0.6], -1)], -2); r[k] = np.linalg.solve(M, np.stack([mz, cxz, cyz], -1)[..., None])[:, 0, 0] + oz
    r = r.reshape(gx.shape)
    if np.isnan(r).any():
        r = ctx.zsol(np.column_stack([gx.ravel(), gy.ravel()])).reshape(gx.shape) if np.isnan(r).all() else r[tuple(ndi.distance_transform_edt(np.isnan(r), return_distances=False, return_indices=True))]
    bord = (gx <= 0) | (gx >= ctx.COTE) | (gy <= 0) | (gy >= ctx.COTE); r[bord] = (ctx.Z[j0:j1 + 1, i0:i1 + 1] + JEU)[bord]      # au bord du bloc, la surface suit le terrain : le bloc voisin fait pareil
    return i0, j0, r


def plan_en(ctx, plan, Q):
    """Hauteur du plan d'une terrasse, triangle par triangle comme le terrain (diagonale sud-ouest nord-est)."""
    i0, j0, h = plan; n, m = h.shape; f = np.asarray(Q, float) / ctx.PAS - (i0, j0); f = np.clip(f, 0, (m - 1.000001, n - 1.000001)); i, j = f[:, 0].astype(int), f[:, 1].astype(int); u, v = f[:, 0] - i, f[:, 1] - j
    a, b, c, d = h[j, i], h[j, i + 1], h[j + 1, i + 1], h[j + 1, i]
    return np.where(u > v, a + (b - a) * u + (c - b) * v, a + (c - d) * u + (d - a) * v)


# ---------------------------------------------------------------- terrain

def creuse(ctx, parkings, hauteur):
    """Le terrain passe JEU sous chaque terrasse : relevé ou abaissé au milieu, seulement abaissé au bord. Les noeuds du bord du bloc ne bougent pas."""
    plafond, cible = np.full((ctx.N, ctx.N), np.inf), np.full((ctx.N, ctx.N), np.nan); pas = ctx.PAS
    parkings = [q for q in parkings if q["S"].intersects(ctx.cadre)]
    for q in parkings:
        i0, j0, h = q["plan"]; n, m = h.shape
        if i0 + m > ctx.N or j0 + n > ctx.N:
            continue
        fen = (slice(j0, j0 + n), slice(i0, i0 + m)); gx, gy = np.meshgrid(np.arange(i0, i0 + m - 1) * pas, np.arange(j0, j0 + n - 1) * pas); c = shapely.box(gx, gy, gx + pas, gy + pas)
        shapely.prepare(q["S"]); t, p = shapely.intersects(q["S"], c), shapely.contains(q["S"], c); touche = np.zeros((n, m), bool); plein = np.ones((n, m), bool)
        for a, b in ((0, 0), (0, 1), (1, 0), (1, 1)):
            touche[a:n - 1 + a, b:m - 1 + b] |= t; w = np.zeros((n, m), bool); w[a:n - 1 + a, b:m - 1 + b] = p; plein &= w
        plafond[fen] = np.where(touche, np.minimum(plafond[fen], h - JEU), plafond[fen]); cible[fen] = np.where(plein, h - JEU, cible[fen])
    Z = np.where(np.isfinite(cible), cible, ctx.Z); Z = np.minimum(Z, plafond); libre = np.zeros(Z.shape, bool); libre[1:-1, 1:-1] = True; ctx.Z = np.where(libre, Z, ctx.Z)
    pts = [(q, _semis(q["S"])) for q in parkings]; perce = 0
    for _ in range(6):                                           # près d'une rue plus basse, la surface descend la rejoindre : le terrain doit suivre
        cible = ctx.Z.copy(); perce = 0
        for q, P in pts:
            if not len(P):
                continue
            t = relief.triangle(ctx, P) - (hauteur(ctx, P, q) - 0.03); mal = t > 0; perce += int(mal.sum())
            if mal.any():
                c = np.minimum((P[mal] / pas).astype(int), ctx.N - 2)
                for a, b in ((0, 0), (1, 0), (0, 1), (1, 1)):
                    np.minimum.at(cible, (c[:, 1] + b, c[:, 0] + a), ctx.Z[c[:, 1] + b, c[:, 0] + a] - t[mal] - 0.01)
        if not perce:
            break
        ctx.Z = np.where(libre, cible, ctx.Z)
    return perce


def _semis(S, pas=1.5):
    """Points de contrôle dans une terrasse et sur son contour, dans le bloc."""
    x0, y0, x1, y1 = S.bounds; x, y = (v.ravel() for v in np.meshgrid(np.arange(x0 + 0.3, x1, pas), np.arange(y0 + 0.3, y1, pas))); k = shapely.contains_xy(S, x, y); P = np.concatenate([np.column_stack([x[k], y[k]]), shapely.get_coordinates(shapely.segmentize(S, pas))])
    return P[((P >= 0) & (P <= COTE)).all(1)]


# ---------------------------------------------------------------- bords

def bords(ctx, q, hauteur):
    """Ferme les côtés d'une terrasse là où le sol voisin est plus bas. Rend les segments déjà traités (l'appelant n'y met pas de bordure)."""
    import routes_maille as rm
    vo = ctx.voirie; L = rm.segments(q["S"], 5.0); L = L[((L.mean(1) > -1) & (L.mean(1) < ctx.COTE + 1)).all(1)]; d = L[:, 1] - L[:, 0]; lg = np.hypot(*d.T); k = lg > 0.05; L, d, lg = L[k], d[k], lg[k]
    if not len(L):
        return L, np.zeros(0, bool)
    n = np.column_stack([d[:, 1], -d[:, 0]]) / lg[:, None]; Q = L.reshape(-1, 2); z = hauteur(ctx, Q, q); D = Q + np.repeat(n, 2, 0) * 0.25
    sol = ctx.z(np.clip(D, 0, ctx.COTE)); genre = np.zeros(len(D), int)                                  # 0 terrain, 1 rue ou trottoir, 2 autre terrasse, 3 bâtiment
    if 0 in vo.haut:
        rue = shapely.contains_xy(vo._durs, *D.T); zr = vo.haut[0].z(D, 8.0, np.nan); rue &= np.isfinite(zr); sol = np.where(rue, np.nan_to_num(zr), sol); genre[rue] = 1
    for w in ctx.parkings:
        if w is not q and w["S"].distance(q["S"]) < 0.6:
            m = shapely.contains_xy(w["S"].buffer(0.05), *D.T)
            if m.any():
                sol[m] = hauteur(ctx, D[m], w); genre[m] = 2
    z, sol, genre = z.reshape(-1, 2), sol.reshape(-1, 2), genre.reshape(-1, 2); vide = (z - sol).max(1); bati = rm._contre_bati(ctx, L); fait = np.zeros(len(L), bool)
    libre = (genre == 0).all(1) & ~bati
    if libre.any():
        fait[libre] = rm.talus(ctx, L[libre], z[libre], 0.10, pas=(0.8, 1.6, 3.2, 5.0))
    mur = ~fait & ~bati & (vide > np.where((genre == 0).all(1), 0.02, 0.10)); haut = mur & (vide > 0.5)
    for k, couche, sty, c in ((mur & ~haut, "bordure", rm.REV["beton"], [0.46, 0.45, 0.43]), (haut, "ouvrage", rm.REV["pierre"], [0.5, 0.47, 0.42])):
        if k.any():
            rm._murets(ctx, couche, L[k], np.minimum(sol[k], z[k]) - 0.3, z[k], sty, c)
    k = haut & (vide > 0.9)
    if k.any():
        rm.parapet(ctx, L[k], z[k])
    return L, fait | mur | bati
