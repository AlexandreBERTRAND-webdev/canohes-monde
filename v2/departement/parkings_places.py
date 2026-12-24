"""Places de parking lues sur l'orthophoto IGN à 20 cm, une fois pour tout le département (GitHub Actions).
Usage : python v2/departement/parkings_places.py <communs> <sortie.json> <k>/<n>            le k-ième paquet sur n
        python v2/departement/parkings_places.py --reunit <sortie.json.gz> <morceau.json> ...  réunit les paquets
        python v2/departement/parkings_places.py --planche <communs> <image.jpg> id id ...     dessine ce qui est lu, pour contrôle à l'oeil

Pour chaque parking : les traits blancs, minces et répétés tous les 2,3 à 2,8 m donnent la direction des places, leur largeur et les rangées ;
les rangées suivantes sont cherchées dans ce qui reste, avec leur propre direction. Là où la peinture ne se lit pas : allées d'OpenStreetMap, puis forme du parking (bande le long d'une rue).
Le bleu au sol donne les places handicapées ; ce qui dépasse de la couleur du bitume donne les places occupées, et la teinte de la voiture.

Résultat, par parking : rangées [x, y, cap de la rangée, cap des places, largeur, longueur, places, source] ; (x, y) = milieu du bord d'entrée de la première place ;
places = un signe par place : « . » libre, « o » occupée par une voiture (suivi de sa teinte 0..9), « b » handicapée libre, « B » handicapée occupée (suivi de sa teinte), « x » pas de place (arbre, abri, passage).
source : p photo, a allées OpenStreetMap, f forme du parking."""
import gzip, io, json, math, os, sys, time, urllib.parse, urllib.request
import numpy as np
import shapely
from scipy import ndimage as ndi
from shapely.geometry import LineString, Polygon, shape
from shapely.strtree import STRtree

R = 0.2                                                          # mètres par pixel
MOU = ("gravel", "fine_gravel", "compacted", "unpaved", "dirt", "ground", "grass", "earth", "pebblestone", "sand", "grass_paver")
WMS = "https://data.geopf.fr/wms-r?"
# teintes des voitures reconnues : blanc, gris clair, gris, noir, bleu nuit, bleu, rouge, vert, beige, orangé
TEINTES = np.array([[236, 236, 234], [200, 203, 205], [130, 134, 138], [52, 54, 58], [44, 58, 92], [70, 110, 160], [165, 40, 42], [70, 95, 80], [196, 182, 150], [214, 130, 60]], float)


def image(x0, y0, w, h, couche="ORTHOIMAGERY.ORTHOPHOTOS"):
    from PIL import Image
    q = dict(SERVICE="WMS", VERSION="1.3.0", REQUEST="GetMap", LAYERS=couche, STYLES="", CRS="EPSG:2154", BBOX=f"{x0},{y0},{x0 + w},{y0 + h}", WIDTH=int(round(w / R)), HEIGHT=int(round(h / R)), FORMAT="image/jpeg")
    for e in range(6):
        try:
            with urllib.request.urlopen(WMS + urllib.parse.urlencode(q), timeout=120) as r:
                return np.asarray(Image.open(io.BytesIO(r.read())).convert("RGB"))
        except Exception as x:
            err = x; time.sleep(3 * 2 ** e)
    raise RuntimeError(f"image indisponible : {err}")


class Vue:
    """Photo d'un parking et ce qu'on en tire : traits blancs, bitume, bleu, feuillage."""

    def __init__(self, g, marge=8):
        x0, y0, x1, y1 = g.bounds
        self.x0, self.y0 = math.floor(x0 - marge), math.floor(y0 - marge); w, h = math.ceil(x1 + marge) - self.x0, math.ceil(y1 + marge) - self.y0
        self.y1 = self.y0 + h; self.rvb = image(self.x0, self.y0, w, h); irc = image(self.x0, self.y0, w, h, "ORTHOIMAGERY.ORTHOPHOTOS.IRC")
        a = self.rvb.astype(np.float32); self.g = a.mean(-1); s = a.sum(-1) + 1; i = irc[..., 0].astype(np.float32)
        self.vert = ndi.uniform_filter((i - a[..., 0]) / (i + a[..., 0] + 1), 5) > 0.16
        self.bleu = (a[..., 2] > a[..., 0] * 1.25) & (a[..., 1] > a[..., 0] * 1.08) & (a[..., 2] > 118) & ~self.vert      # bleu de peinture : jamais aussi sombre qu'un panneau solaire
        m = ndi.uniform_filter(((a[..., 2] > a[..., 0] * 1.10) & (self.g < 122)).astype(np.float32), 9) > 0.6; lab, n = ndi.label(ndi.binary_opening(m, iterations=6))
        self.panneau = (np.bincount(lab.ravel()) * R * R > 45)[lab] & (lab > 0)                                       # un toit de panneaux est bien plus grand qu'une place peinte
        t = self.g - ndi.grey_opening(self.g, size=(5, 5)); loc = np.sqrt(ndi.uniform_filter(t * t, 61)) + 2.5
        self.t = np.clip(t / loc, 0, 3); self.auto = np.zeros(self.g.shape, np.float32)

    def voitures(self, sol):
        """Ce qui tranche sur le bitume (carrosseries) : entre deux voitures garées côte à côte, le sol reparaît tous les 2,5 m, même quand la peinture est effacée."""
        m = float(np.median(self.g[sol])); e = float(np.median(np.abs(self.g[sol] - m))) + 2; a = self.rvb.astype(np.float32)
        b = (np.abs(ndi.uniform_filter(self.g, 3) - m) > max(20, 3.0 * e)) | (a.max(-1) - a.min(-1) > 45)
        self.auto = (b & ~self.vert).astype(np.float32); return m, e, float(np.median(((a[..., 0] - a[..., 2]) / (a.sum(-1) + 1))[sol]))

    def masque(self, g):
        from rasterio import features
        from rasterio.transform import from_origin
        if g.is_empty:
            return np.zeros(self.g.shape, bool)
        return features.rasterize([(g, 1)], out_shape=self.g.shape, transform=from_origin(self.x0, self.y1, R, R), fill=0, dtype="uint8") > 0

    def lit(self, a, X, Y, ordre=1, fond=0.0):
        return ndi.map_coordinates(a.astype(np.float32), [(self.y1 - Y) / R - 0.5, (X - self.x0) / R - 0.5], order=ordre, cval=fond)


class Repere:
    """Repère tourné : t le long des traits (axe des places), s en travers. Grille de pas R centrée sur o."""

    def __init__(self, o, a, D, saut=1):
        self.o, self.a, self.k = o, a, int(2 * D / R) + 2
        self.u, self.v = np.array([math.sin(a), -math.cos(a)]), np.array([math.cos(a), math.sin(a)])      # u : en travers (s), v : le long (t)
        c = (np.arange(self.k) - self.k / 2 + 0.5) * R; self.c = c; s, t = np.meshgrid(c, c[::saut])
        self.X, self.Y = o[0] + s * self.u[0] + t * self.v[0], o[1] + s * self.u[1] + t * self.v[1]

    def monde(self, s, t):
        return self.o + np.outer(np.atleast_1d(s), self.u) + np.outer(np.atleast_1d(t), self.v)


ECARTS = (0, 3, 6, 9, 12)                                          # vide entre deux rangées dos à dos, en pixels de 20 cm
PAS = np.array([2.25, 2.35, 2.45, 2.55, 2.65, 2.8]); FAUX = np.array([1.72, 1.86, 3.35, 3.7])


def peigne(V, M, rep, pas=PAS, fen=13.0):
    """Force du peigne de traits, par pixel du repère tourné, et pas le plus fort."""
    I, W = V.lit(V.t * M, rep.X, rep.Y), V.lit(M, rep.X, rep.Y, 0)
    L = _traits(V, M, rep, I, W, 0.8)
    s = rep.c; f = int(fen / R)
    def force(l):
        e = np.exp(2j * np.pi * s / l)
        return np.hypot(ndi.uniform_filter1d(L * e.real, f, axis=1), ndi.uniform_filter1d(L * e.imag, f, axis=1))
    C = np.stack([force(l) for l in pas]); F = np.stack([force(l) for l in FAUX]).max(0)
    return C.max(0) * (W > 0), C, F * (W > 0), L, W


def _traits(V, M, rep, I, W, ecart, saut=1):
    """Profil en travers des places : peinture (clair, mince) moins carrosseries (larges, centrées entre deux traits)."""
    n = int(4.0 / R / saut) | 1; m = ndi.uniform_filter1d(I, n, axis=0); d = int(ecart / R); L = np.maximum(m - 0.5 * (np.roll(m, d, 1) + np.roll(m, -d, 1)), -0.2)
    b = ndi.uniform_filter1d(V.lit(V.auto * M, rep.X, rep.Y), n, axis=0); b = b - ndi.uniform_filter1d(b, int(2.6 / R) | 1, axis=1)
    return (L - 0.9 * b) * W


def direction(V, M, o, D, prises=()):
    """Direction des traits (radians) la plus nette dans le masque, et son rapport au bruit."""
    Mt = V.t * M
    def note(a):
        rep = Repere(o, a, D, 4); I, W = V.lit(Mt, rep.X, rep.Y), V.lit(M, rep.X, rep.Y, 0)
        L = _traits(V, M, rep, I, W, 0.8, 4)[::2]
        n = max(1024, 2 ** int(math.ceil(math.log2(L.shape[1])))); P = (np.abs(np.fft.rfft(L, n=n, axis=1)) ** 2).sum(0); f = np.fft.rfftfreq(n, R)
        b = (f > 1 / 2.95) & (f < 1 / 2.2); fond = np.median(P[(f > 0.2) & (f < 1.3)]) + 1e-6
        return P[b].max() / (W[::2].sum() + 1), P[b].max() / fond
    A = np.radians(np.arange(0, 180, 3)); N = np.array([note(a)[0] for a in A])
    for p in prises:                                              # directions déjà servies : on ne les reprend pas
        N[np.abs((A - p + math.pi / 2) % math.pi - math.pi / 2) < math.radians(6)] = 0
    a0 = A[int(N.argmax())]; fin = a0 + np.radians(np.arange(-3, 3.5, 0.75)); Q = [note(a) for a in fin]; j = int(np.argmax([q[0] for q in Q]))
    return float(fin[j]) % math.pi, Q[j][1]


def rangees(V, M, g, rep, L_PLACE=5.0):
    """Rangées de places dans le repère donné : [(s0, s1, t au bord bas, pente, pas, phase)]. La pente (épi) est l'angle entre la rangée et la perpendiculaire aux traits."""
    C, CC, F, L, W = peigne(V, M, rep)
    dans = W > 0
    if dans.sum() < 400:
        return []
    bruit = float(np.percentile(F[dans], 90)) + 1e-4
    Z = np.clip((C - 1.15 * bruit) / bruit, 0, 3) * dans           # évidence : rien sous le niveau du faux peigne
    if (Z > 0.3).sum() * R * R < 25:
        return []
    k = rep.k; s, t = rep.c, rep.c
    # une place en épi décale la rangée : on cherche la pente qui concentre le mieux l'évidence
    n5 = int(L_PLACE / R); mieux = None
    for deg in (0, 15, 25, 35, 45, 55, -15, -25, -35, -45, -55):
        d = np.round(s * math.tan(math.radians(deg)) / R).astype(int)
        idx = (np.arange(k)[:, None] + d[None]); ok = (idx >= 0) & (idx < k); H = np.where(ok, Z[np.clip(idx, 0, k - 1), np.arange(k)[None]], 0)
        p = H.sum(1) * R; v = float((p ** 2).sum()) * (1.0 if deg == 0 else 0.72)
        if mieux is None or v > mieux[0]:
            mieux = (v, deg, H, p, idx, ok)
    _, deg, H, p, idx, ok = mieux
    # places des rangées : programmation dynamique le long de t. Une rangée fait 5 m ; après une ou deux rangées accolées, une allée d'au moins 3,4 m (4,6 m après deux).
    q = ndi.uniform_filter1d(p, 5); W2 = np.where(ok, dans[np.clip(idx, 0, k - 1), np.arange(k)[None]], False).sum(1) * R
    q = q - 0.10 * W2 - 0.8                                        # une rangée doit se voir sur une part de sa largeur
    n = k; best = np.zeros((n + 1, 2)); pris = np.zeros((n + 1, 2), int); al = (int(3.4 / R), int(4.6 / R))
    best[:] = -1e9; best[0] = 0                                    # état : nombre de rangées accolées juste avant (0 : allée libre, 1 : une rangée)
    trace = {}
    for i in range(1, n + 1):
        if best[i - 1, 0] > best[i, 0]:
            best[i, 0] = best[i - 1, 0]; trace[i, 0] = (i - 1, 0, None)
        j = i - n5
        if j >= 0:
            gain = q[min(n - 1, (i + j) // 2)]
            if best[j, 0] + gain > best[i, 1]:
                best[i, 1] = best[j, 0] + gain; trace[i, 1] = (j, 0, j)
            a = i + al[0]
            if a <= n and best[i, 1] > best[a, 0]:
                best[a, 0] = best[i, 1]; trace[a, 0] = (i, 1, None)
            for e in ECARTS:                                       # deux rangées dos à dos, parfois séparées par une bande plantée ou un caniveau
                jj = i - 2 * n5 - e; a = i + al[1]
                if jj < 0 or a > n:
                    continue
                q1, q2 = q[min(n - 1, jj + n5 // 2)], q[min(n - 1, jj + n5 + e + n5 // 2)]; g2 = q1 + q2 + (0.4 if e == 0 else 0.0) + best[jj, 0]
                if q1 > -0.5 and q2 > -0.5 and g2 > best[a, 0]:
                    best[a, 0] = g2; trace[a, 0] = (jj, 0, (jj, jj + n5 + e))
    i, e = n, int(best[n, 1] > best[n, 0]); bas = []
    while i > 0 and (i, e) in trace:
        j, f, r = trace[i, e]
        bas += [r] if isinstance(r, (int, np.integer)) else list(r) if r else []
        i, e = j, f
    res = []
    for b in sorted(bas):
        m = min(n - 1, b + n5 // 2); lig = H[max(0, m - 3):m + 4].mean(0); lgn = np.clip(idx[m], 0, k - 1); int_ = np.where(ok[m], dans[lgn, np.arange(k)], False)
        ferme = lambda m, d: ndi.binary_closing(np.pad(m, 80), iterations=int(d / R / 2))[80:-80] & int_       # une voiture, un arbre, une ombre : la rangée continue
        lab, nb = ndi.label(ferme(lig > 0.05, 10.0) | ferme(lig > 0.12, 7.0)); fort = lig > 0.12
        for w in range(1, nb + 1):
            c = np.flatnonzero(lab == w)
            if len(c) * R < 5.5 or fort[c].sum() * R < 4.0 or fort[c].mean() < 0.22:
                continue
            # pas et phase, mesurés sur cette rangée seulement
            T_ = np.stack([L[np.clip(lgn + dt, 0, k - 1), np.arange(k)] for dt in range(-6, 7, 2)]).mean(0)[c]; sc = s[c]
            P = [(abs((T_ * np.exp(2j * np.pi * sc / l)).sum()), l) for l in np.arange(2.2, 2.92, 0.02)]; l = max(P)[1]; ph = np.angle((T_ * np.exp(2j * np.pi * sc / l)).sum()); d0 = (ph * l / (2 * math.pi)) % l
            res.append((float(sc[0]), float(sc[-1]), float(rep.c[b] - R / 2), deg, float(l), float(d0)))
    return res


def quad(rep, s0, t0, deg, l, L=5.0):
    """Coins monde d'une place : bord d'entrée (bas) à t0 pour s = 0, décalé selon la pente."""
    p = math.tan(math.radians(deg)); a, b = s0, s0 + l
    return np.vstack([rep.monde(a, t0 + a * p), rep.monde(b, t0 + b * p), rep.monde(b, t0 + b * p + L), rep.monde(a, t0 + a * p + L)])


def etat(V, P, fond, pmr_ok=True):
    """État d'une place : libre, occupée (teinte), handicapée, ou pas une place (arbre)."""
    c = P.mean(0); u, v = P[1] - P[0], P[3] - P[0]; a, b = np.meshgrid(np.linspace(-0.36, 0.36, 9), np.linspace(-0.4, 0.4, 19))
    X, Y = c[0] + a * u[0] + b * v[0], c[1] + a * u[1] + b * v[1]; r, k = ((V.y1 - Y) / R).astype(int), ((X - V.x0) / R).astype(int)
    r, k = np.clip(r, 0, V.g.shape[0] - 1), np.clip(k, 0, V.g.shape[1] - 1)
    if V.vert[r, k].mean() > 0.45:
        return "x"
    if V.panneau[r, k].mean() > 0.6:                               # sous une ombrière : la place existe, on ne sait pas si elle est prise
        return "."
    bleu = V.bleu[r, k].mean(); col = V.rvb[r, k].astype(float); g = col.mean(-1); m = fond[0]
    if np.median((col[..., 0] - col[..., 2]) / (col.sum(-1) + 1)) > fond[2] + 0.05 and np.ptp(np.percentile(g, (15, 85))) < 45:
        return "x"                                                # terre ou herbe sèche : pas une place peinte
    ecart = (np.abs(g - m) > max(16, 2.6 * fond[1])) | (col.max(-1) - col.min(-1) > 38)
    coeur = ecart[3:-3, 1:-1]
    pmr = pmr_ok and 0.22 < bleu
    if pmr and bleu > 0.3 and (np.abs(g - np.median(g[V.bleu[r, k]])) > 30).mean() < 0.35:
        return "b"
    if coeur.mean() > 0.52 and (ecart.mean() < 0.97 or np.ptp(g) > 40):
        t = np.median(col[3:-3, 2:-2][coeur[:, 1:-1]], 0) if coeur[:, 1:-1].any() else np.median(col, (0, 1))
        return ("B" if pmr else "o") + str(int(np.argmin(((TEINTES - t) ** 2).sum(1))))
    return "b" if pmr else "."


def lis_parking(g, p, allees, batis, routes):
    """Toutes les rangées d'un parking."""
    libre = g.difference(shapely.union_all([b.buffer(0.3) for b in batis] or [Polygon()]))
    if libre.is_empty or libre.area < 40:
        return dict(r=[])
    V = Vue(g); M = V.masque(libre.buffer(0.6)); voie = V.masque(shapely.union_all(routes)) if routes else np.zeros(M.shape, bool)
    sol = M & ~V.vert & ~voie; fond = V.voitures(sol) if sol.sum() > 50 else (128.0, 8.0, 0.03)
    o = np.array([g.centroid.x, g.centroid.y]); c = shapely.get_coordinates(g); D = float(np.hypot(*(c - o).T).max()) + 4
    prises, faites, R_, nets = shapely.Polygon(), [], [], []
    large = libre.buffer(0.9)
    shapely.prepare(large)
    dur = p.get("surface") not in MOU
    voies = shapely.union_all(routes) if routes else Polygon()
    if dur and D < 420:
        reste = M & ~voie
        for tour in range(5):
            if reste.sum() * R * R < 90:
                break
            a, net = direction(V, reste, o, D, faites)
            if net < 5.5:
                break
            rep = Repere(o, a, D); faites.append(a); nets.append((round(math.degrees(a), 1), round(net, 1)))
            pose = _pose(V, rep, rangees(V, reste, g, rep), large, voies, prises, fond)
            if pose:
                R_ += pose[0]; prises = shapely.union_all([prises, pose[1]]); reste &= ~V.masque(pose[1].buffer(3.0, cap_style="flat", join_style="mitre"))
    if dur:
        for q in (_allees(V, g, allees, large, voies, prises, fond, R_), ):
            R_ += q[0]; prises = shapely.union_all([prises, q[1]])
        if not R_:
            q = _forme(V, libre, large, voies, fond); R_ += q
    return dict(r=R_, d=nets, fond=[round(v, 1) for v in fond])


def _pose(V, rep, L, large, voies, prises, fond):
    """Places de chaque rangée, gardées si elles tiennent dans le parking, hors des routes et des places déjà posées."""
    out, geo = [], []
    if not prises.is_empty:
        shapely.prepare(prises)
    for s0, s1, t0, deg, l, d0 in L:
        k0, k1 = math.floor((s0 - d0) / l + 0.35), math.ceil((s1 - d0) / l - 0.35)
        Q = [quad(rep, d0 + k * l, t0, deg, l) for k in range(k0, k1)]
        ligne = _rangee(V, Q, large, voies, prises, fond, "p")
        for r, u in ligne:
            out.append(r); geo.append(u)
    return (out, shapely.union_all(geo)) if out else None


def _rangee(V, Q, large, voies, prises, fond, source, mini=2):
    """Découpe une suite de places (coins) en rangées continues valables. Rend [(rangée codée, surface)]."""
    ok = []
    for q in Q:
        P = Polygon(q)
        ok.append(large.contains(P) and P.intersection(voies).area < 1.6 and P.intersection(prises).area < 1.2)
    res, i = [], 0
    while i < len(Q):
        if not ok[i]:
            i += 1; continue
        j = i
        while j < len(Q) and ok[j]:
            j += 1
        if j - i >= mini:
            q = Q[i]; e = Q[j - 1]; u = q[1] - q[0]; v = q[3] - q[0]; l = float(np.hypot(*u)); S = "".join(etat(V, w, fond) for w in Q[i:j]); m = (q[0] + q[1]) / 2
            res.append(([round(float(m[0]), 2), round(float(m[1]), 2), round(math.atan2(u[1], u[0]), 4), round(math.atan2(v[1], v[0]), 4), round(l, 2), round(float(np.hypot(*v)), 2), S, source],
                        Polygon([q[0], e[1], e[2], q[3]])))
        i = j
    return res


def _allees(V, g, allees, large, voies, prises, fond, deja):
    """Le long des allées OpenStreetMap que la photo n'a pas garnies : places perpendiculaires, à 3 m de l'axe."""
    out, geo = [], [prises]
    if not allees:
        return out, Polygon()
    ax = shapely.union_all([a.buffer(2.7, cap_style="flat") for a in allees]); l0 = float(np.median([r[4] for r in deja])) if deja else 2.5
    couvre = shapely.union_all([voies, ax])
    for a in sorted(allees, key=lambda a: -a.length):
        C = shapely.get_coordinates(a.simplify(0.5))
        for p, q in zip(C[:-1], C[1:]):
            L = math.hypot(*(q - p))
            if L < 8:
                continue
            u = (q - p) / L; n = np.array([-u[1], u[0]]); m = int(L // l0)
            for sg in (1, -1):
                Q = []
                for k in range(m):
                    b = p + u * (k * l0 + (L - m * l0) / 2) + n * sg * 2.9; w = u * l0
                    if sg < 0:                                    # coins toujours dans le même sens : entrée, puis fond
                        b, w = b + w, -w
                    Q.append(np.array([b, b + w, b + w + n * sg * 5, b + n * sg * 5]))
                Q = Q if sg > 0 else Q[::-1]
                P = shapely.union_all(geo)
                for r, s in _rangee(V, Q, large, couvre, P, fond, "a", 3):
                    if r[6].count("x") < 0.5 * len(r[6].translate({ord(c): None for c in "0123456789"})):
                        out.append(r); geo.append(s)
    return out, shapely.union_all(geo[1:]) if len(geo) > 1 else Polygon()


def _forme(V, libre, large, voies, fond):
    """Petite bande de stationnement (le long d'une rue, devant un commerce) dont la peinture ne se lit pas : sa forme dit le sens des places."""
    out = []
    for q in getattr(libre, "geoms", [libre]):
        if q.geom_type != "Polygon" or q.area < 22:
            continue
        r = shapely.minimum_rotated_rectangle(q)
        if r.geom_type != "Polygon" or q.area < 0.72 * r.area:
            continue
        C = shapely.get_coordinates(r)[:4]; e = np.array([C[1] - C[0], C[2] - C[1]]); L = np.hypot(*e.T); k = int(L.argmax()); long_, larg = float(L[k]), float(L[1 - k]); u = e[k] / long_; n = np.array([-u[1], u[0]]); o = C.mean(0)
        if larg < 1.7 or larg > 7.2:
            continue
        l, prof = (5.2, min(larg, 2.2)) if larg < 3.7 else (2.5, min(5.0, larg))
        m = int(long_ // l)
        if m < 2:
            continue
        b = o - u * (m * l / 2) - n * (prof / 2); Q = [np.array([b + u * i * l, b + u * (i + 1) * l, b + u * (i + 1) * l + n * prof, b + u * i * l + n * prof]) for i in range(m)]
        out += [r for r, _ in _rangee(V, Q, large, voies, Polygon(), fond, "f")]
    return out


# ---------------------------------------------------------------- données

def charge(com):
    lis = lambda f: [(shapely.force_2d(shape(o["geometry"])), o["properties"]) for o in json.load(open(os.path.join(com, f)))["features"] if o.get("geometry")]
    pk = lis("parkings.geojson"); osm = lis("osm_sols.geojson")
    al = [g for g, p in osm if p["genre"] == "ligne" and p.get("service") == "parking_aisle" and g.geom_type == "LineString"]
    toits = [g for g, p in osm if p["genre"] == "surface" and p.get("building") in ("roof", "carport")]
    routes = []
    pk.sort(key=lambda q: (q[0].centroid.x // 2000, q[0].centroid.y // 2000))
    return pk, al, osm, toits, routes


def _wfs(couche, b):
    q = dict(SERVICE="WFS", VERSION="2.0.0", REQUEST="GetFeature", TYPENAMES=couche, OUTPUTFORMAT="application/json", SRSNAME="EPSG:2154", COUNT=2000, BBOX=",".join(f"{v:.1f}" for v in b) + ",EPSG:2154")
    for e in range(6):
        try:
            with urllib.request.urlopen("https://data.geopf.fr/wfs/ows?" + urllib.parse.urlencode(q), timeout=120) as r:
                return [(shapely.force_2d(shape(o["geometry"])), o["properties"]) for o in json.load(r)["features"] if o.get("geometry")]
        except Exception as x:
            err = x; time.sleep(3 * 2 ** e)
    raise RuntimeError(str(err))


def autour(g):
    """Bâtiments et rues BD TOPO autour d'un parking. Une rue qui traverse un parking est une allée : elle ne porte pas de place."""
    b = g.buffer(6).bounds; bat = [q for q, p in _wfs("BDTOPO_V3:batiment", b) if q.intersects(g) and p.get("nature") != "Serre" and p.get("construction_legere") is not True and p.get("construction_legere") != "Oui"]
    r = [q.buffer((float(p.get("largeur_de_chaussee") or 0) or 4.0) / 2 + 0.1, cap_style="flat") for q, p in _wfs("BDTOPO_V3:troncon_de_route", b) if p.get("nature") not in ("Sentier", "Escalier", "Chemin", "Bac ou liaison maritime") and str(p.get("position_par_rapport_au_sol") or "0") == "0" and q.intersects(g)]
    return bat, r


def traite(g, p, al, A):
    bat, routes = autour(g)
    allees = [q for i in A.query(g, predicate="intersects") for q in getattr(al[i].intersection(g.buffer(1)), "geoms", [al[i].intersection(g.buffer(1))]) if q.geom_type == "LineString" and q.length > 5]
    return lis_parking(g, p, allees, bat, routes)


def compte(R_):
    S = "".join(r[6] for r in R_); return sum(S.count(c) for c in ".obB"), S.count("o") + S.count("B"), S.count("b") + S.count("B")


def planche(com, sortie, ids):
    from PIL import Image, ImageDraw
    pk, al, osm, _, _ = charge(com); A = STRtree(al); S = [g for g, p in osm if p.get("amenity") == "parking_space" and p["genre"] == "surface"]; B = STRtree(S); W = []
    par = {p["id"]: (g, p) for g, p in pk}
    for i in ids:
        g, p = par[i]; r = traite(g, p, al, A); V = Vue(g); im = Image.fromarray(V.rvb); z = 640 / max(im.size); im = im.resize((round(im.size[0] * z), round(im.size[1] * z)), Image.LANCZOS); a = im.copy(); d = ImageDraw.Draw(im); e = lambda c: [((x - V.x0) / R * z, (V.y1 - y) / R * z) for x, y in c]
        d.line(e(shapely.get_coordinates(g)), fill=(255, 0, 0), width=1)
        for x, y, c, v, l, L, s, src in r["r"]:
            u, w = np.array([math.cos(c), math.sin(c)]) * l, np.array([math.cos(v), math.sin(v)]) * L; k = 0
            for ch in s:
                if ch.isdigit():
                    continue
                q = np.array([x, y]) - u / 2 + u * k; k += 1; P = [q, q + u, q + u + w, q + w, q]
                d.line(e(P), fill={".": (255, 235, 0), "o": (255, 120, 0), "b": (0, 220, 255), "B": (0, 120, 255), "x": (120, 255, 120)}[ch] if src == "p" else (255, 0, 255) if src == "a" else (0, 255, 0), width=1)
                if ch in "oB":
                    m = q + u / 2 + w / 2; m = e([m])[0]; d.ellipse([m[0] - 2, m[1] - 2, m[0] + 2, m[1] + 2], fill=(255, 60, 0))
        n = compte(r["r"]); d.rectangle([0, 0, 420, 13], fill="white"); d.text((2, 1), f"{i} {g.area:.0f} m2, capacité {p['capacite']}, dessinées {len(B.query(g, predicate='intersects'))}, lues {n[0]} occ {n[1]} pmr {n[2]} dir {r.get('d')}", fill="black")
        o = Image.new("RGB", (1290, 644), "white"); o.paste(a, (0, 0)); o.paste(im, (645, 0)); W.append(o)
    o = Image.new("RGB", (1290, 648 * len(W)), "white")
    for k, w in enumerate(W):
        o.paste(w, (0, 648 * k))
    o.save(sortie, quality=82)


def main():
    if sys.argv[1] == "--reunit":
        T = {}
        for f in sys.argv[3:]:
            T.update(json.load(open(f)))
        T = {i: q for i, q in sorted(T.items()) if q.get("r")}
        with gzip.GzipFile(sys.argv[2], "wb", mtime=0) as f:
            f.write(json.dumps(T, separators=(",", ":")).encode())
        n = [compte(q["r"]) for q in T.values()]; print(len(T), "parkings avec des places,", sum(a for a, *_ in n), "places,", sum(b for _, b, _ in n), "occupées,", sum(c for *_, c in n), "handicapées ;", os.path.getsize(sys.argv[2]) // 1024, "Ko"); return
    if sys.argv[1] == "--planche":
        planche(sys.argv[2], sys.argv[3], sys.argv[4:]); return
    com, sortie, q = sys.argv[1:4]; k, n = map(int, q.split("/")); pk, al, osm, _, _ = charge(com); A = STRtree(al); res, t0 = {}, time.time()
    L = pk[k::n]
    for j, (g, p) in enumerate(L):
        try:
            res[p["id"]] = traite(g, p, al, A)
        except Exception as e:
            print("raté", p["id"], repr(e), flush=True); res[p["id"]] = dict(erreur=repr(e))
        if j % 100 == 99:
            print(j + 1, "sur", len(L), f"{time.time() - t0:.0f} s", flush=True)
    json.dump(res, open(sortie, "w"), separators=(",", ":"))
    bons = [compte(r["r"]) for r in res.values() if "r" in r]; print(len(L), "parkings,", sum(b[0] for b in bons), "places,", sum("erreur" in r for r in res.values()), "ratés")


if __name__ == "__main__":
    main()
