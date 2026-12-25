"""Places de parking lues sur l'orthophoto IGN à 20 cm, une fois pour tout le département (GitHub Actions).
Usage : python v2/departement/parkings_places.py <communs> <sortie.json> <k>/<n>            le k-ième paquet sur n
        python v2/departement/parkings_places.py --reunit <sortie.json.gz> <morceau.json> ...  réunit les paquets
        python v2/departement/parkings_places.py --planche <communs> <image.jpg> id id ...     dessine ce qui est lu, pour contrôle à l'oeil

Pour chaque parking : les traits blancs, minces et répétés tous les 2,3 à 2,8 m donnent la direction des places, leur largeur et les rangées ;
les rangées suivantes sont cherchées dans ce qui reste, avec leur propre direction. Là où la peinture ne se lit pas : allées d'OpenStreetMap, puis forme du parking (bande le long d'une rue).
Le bleu au sol donne les places handicapées ; ce qui dépasse de la couleur du bitume donne les places occupées, et la teinte de la voiture.

Résultat, par parking : rangées [x, y, cap de la rangée, cap des places, largeur, longueur, places, source] ; (x, y) = milieu du bord d'entrée de la première place ;
places = un signe par place : « . » libre, « o » occupée par une voiture (suivi de sa teinte 0..9), « b » handicapée libre, « B » handicapée occupée (suivi de sa teinte), « x » pas de place (arbre, abri, passage). La teinte 7 dit seulement « sombre » : le jeu tire alors une couleur du vrai parc automobile.
source : p photo, a allées OpenStreetMap, f forme du parking, y à l'oeil (places handicapées : parkings_pmr.json ; rangées tracées : parkings_rangees_yeux.json).
Et les voitures vues hors des places : v = [x, y, cap, teinte]."""
import gzip, hashlib, io, json, math, os, sys, time, urllib.parse, urllib.request, warnings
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


def _lit(url):
    """Lecture d'une adresse publique ; gardée dans $CACHE_PLACES s'il est donné (réglages : on relit les mêmes parkings)."""
    d = os.environ.get("CACHE_PLACES"); f = d and os.path.join(d, hashlib.md5(url.encode()).hexdigest())
    if f and os.path.exists(f):
        return open(f, "rb").read()
    for e in range(6):
        try:
            with urllib.request.urlopen(url, timeout=120) as r:
                o = r.read()
            if o[:1] != b"<":                                      # un service saturé répond parfois par une page d'erreur
                if f:
                    open(f, "wb").write(o)
                return o
            err = o[:200]
        except Exception as x:
            err = x
        time.sleep(3 * 2 ** e)
    raise RuntimeError(f"service indisponible : {err}")


def image(x0, y0, w, h, couche="ORTHOIMAGERY.ORTHOPHOTOS"):
    from PIL import Image
    if max(w, h) > 800:                                            # le service ne rend pas plus d'un kilomètre à la fois : le long parking d'une plage se lit en morceaux
        X = [(x, min(800, x0 + w - x)) for x in range(int(x0), int(math.ceil(x0 + w)), 800)]; Y = [(y, min(800, y0 + h - y)) for y in range(int(y0), int(math.ceil(y0 + h)), 800)]
        return np.vstack([np.hstack([image(x, y, a, b, couche) for x, a in X]) for y, b in reversed(Y)])
    q = dict(SERVICE="WMS", VERSION="1.3.0", REQUEST="GetMap", LAYERS=couche, STYLES="", CRS="EPSG:2154", BBOX=f"{x0},{y0},{x0 + w},{y0 + h}", WIDTH=int(round(w / R)), HEIGHT=int(round(h / R)), FORMAT="image/jpeg")
    return np.asarray(Image.open(io.BytesIO(_lit(WMS + urllib.parse.urlencode(q)))).convert("RGB"))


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
        self.t = np.clip(t / loc, 0, 3); self.auto = self.clair = self.sombre = np.zeros(self.g.shape, np.float32)

    def voitures(self, sol):
        """Ce qui tranche sur le sol voisin (carrosseries, ombres) : clair, sombre ou coloré. Entre deux voitures garées côte à côte, le sol reparaît tous les 2,5 m, même quand la peinture est effacée."""
        k = 5; h, w = self.g.shape; a = self.rvb.astype(np.float32); sat = a.max(-1) - a.min(-1); H, W_ = -(-h // k), -(-w // k)
        def local(q):                                              # valeur du sol à 15 m à la ronde : un parking a souvent deux enrobés d'âges différents
            m = float(np.median(q[sol])); p = np.pad(np.where(sol, q, np.nan), ((0, H * k - h), (0, W_ * k - w)), constant_values=np.nan).reshape(H, k, W_, k)
            with warnings.catch_warnings():
                warnings.simplefilter("ignore"); p = np.nanmean(p, (1, 3))
            return np.kron(ndi.median_filter(np.where(np.isfinite(p), p, m), 15), np.ones((k, k)))[:h, :w].astype(np.float32), m
        fond, m = local(self.g); fs, _ = local(sat); d = ndi.uniform_filter(self.g, 3) - fond; e = float(np.median(np.abs(d[sol]))) + 2; th = float(np.clip(2.6 * e, 16, 32))
        self.clair = (((d > th) | (sat - fs > 30)) & ~self.vert).astype(np.float32); self.sombre = ((d < -np.maximum(th, 0.27 * fond)) & ~self.vert).astype(np.float32)
        self.auto = np.maximum(self.clair, self.sombre); return m, e, float(np.median(((a[..., 0] - a[..., 2]) / (a.sum(-1) + 1))[sol]))

    def masque(self, g):
        from rasterio import features
        from rasterio.transform import from_origin
        if g.is_empty:
            return np.zeros(self.g.shape, bool)
        return features.rasterize([(g, 1)], out_shape=self.g.shape, transform=from_origin(self.x0, self.y1, R, R), fill=0, dtype="uint8") > 0

    def lit(self, a, X, Y, ordre=1, fond=0.0):
        return ndi.map_coordinates(a.astype(np.float32), [(self.y1 - Y) / R - 0.5, (X - self.x0) / R - 0.5], order=ordre, cval=fond)


class Repere:
    """Repère tourné : t le long des traits (axe des places), s en travers. Grille de pas R qui couvre les points C (coins du parking)."""

    def __init__(self, o, a, C, saut=1):
        self.o, self.a = o, a
        self.u, self.v = np.array([math.sin(a), -math.cos(a)]), np.array([math.cos(a), math.sin(a)])      # u : en travers (s), v : le long (t)
        s, t = (C - o) @ self.u, (C - o) @ self.v; pas = lambda q: (math.floor(q.min() / R) - 10 + 0.5 + np.arange(int((q.max() - q.min()) / R) + 21)) * R
        self.c, self.ct = pas(s), pas(t)[::saut]; s, t = np.meshgrid(self.c, self.ct)
        self.X, self.Y = o[0] + s * self.u[0] + t * self.v[0], o[1] + s * self.u[1] + t * self.v[1]

    def monde(self, s, t):
        return self.o + np.outer(np.atleast_1d(s), self.u) + np.outer(np.atleast_1d(t), self.v)


BRUIT = (75, 1.25, 1.1)                                             # niveau du bruit (centile du faux peigne), seuil, avantage exigé sur place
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


ANGLES = np.radians(np.arange(0, 180, 3)); NET = 4.0


def _note(V, M, Mt, o, C, a):
    """Énergie du peigne de traits dans la direction a : pas de 2,2 à 2,95 m avec ses harmoniques. De travers, un trait mince s'étale et perd ses harmoniques : c'est ce qui donne la direction au degré près."""
    rep = Repere(o, a, C, 4); I, W = V.lit(Mt, rep.X, rep.Y), V.lit(M, rep.X, rep.Y, 0); L = _traits(V, M, rep, I, W, 0.8, 4)[::2]
    n = max(1024, 2 ** int(math.ceil(math.log2(L.shape[1])))); P = (np.abs(np.fft.rfft(L, n=n, axis=1)) ** 2).sum(0); f = np.fft.rfftfreq(n, R); i = np.flatnonzero((f > 1 / 2.95) & (f < 1 / 2.2))
    return np.array([(P[i] + P[2 * i] + P[3 * i] + P[4 * i]).max(), 4 * np.median(P[(f > 0.2) & (f < 1.8)]) + 1e-6])


def directions(V, M, g, W=()):
    """Directions des traits, cherchées par carreaux de 36 m : dans un grand parking, plusieurs quartiers ont chacun la leur. Rend [(angle, netteté, carreaux)], la plus présente d'abord, et les carreaux [(lignes, colonnes)] où elle l'emporte sur les autres."""
    T, px, dem = 36.0, int(36 / R), int(18 / R); H = np.zeros(len(ANGLES)); vus = []; h, w = M.shape; Mt = V.t * M
    K = [(r, c) for r in (range(0, max(1, h - dem), dem) if h > px * 1.3 else [None]) for c in (range(0, max(1, w - dem), dem) if w > px * 1.3 else [None])]
    for r, c in K:
        r0, r1 = (0, h) if r is None else (r, min(h, r + px)); c0, c1 = (0, w) if c is None else (c, min(w, c + px)); q = M[r0:r1, c0:c1]; aire = q.sum() * R * R
        if aire < 120:
            continue
        yy, xx = np.nonzero(q[::5, ::5]); C = np.column_stack([V.x0 + (c0 + xx * 5) * R, V.y1 - (r0 + yy * 5) * R]); o = C.mean(0); E = np.array([_note(V, M, Mt, o, C, a) for a in ANGLES]); N_ = E[:, 0] / np.median(E[:, 1])
        au = [(q[2], 1.0 if q[4] else 0.5) for q in W if C[:, 0].min() < q[0] < C[:, 0].max() and C[:, 1].min() < q[1] < C[:, 1].max()]; tot = sum(q for _, q in au)
        if tot >= 2.5:                                             # les voitures garées disent le sens des places, là où des passages piétons ou des murets répétés trompent le peigne
            N_ = N_ * np.array([0.45 + 1.3 * sum(q for b, q in au if _ecart(b, a) < 0.2) / tot for a in ANGLES])
        for j in np.argsort(-N_)[:3]:
            if N_[j] < NET or N_[j] < 0.5 * N_.max() or N_[j] < N_[(j + 1) % 60] or N_[j] < N_[j - 1]:
                continue
            H[j] += min(N_[j], 25) * aire; vus.append((j, N_[j], o, C, (slice(r0, r1), slice(c0, c1)), N_[j] > 0.7 * N_.max()))
    out = []; G = H + 0.6 * (np.roll(H, 1) + np.roll(H, -1))
    while len(out) < 6 and G.max() > 480:
        j = int(G.argmax()); pres = [v for v in vus if min((v[0] - j) % 60, (j - v[0]) % 60) <= 1]; m = max(pres, key=lambda v: v[1] * len(v[3])); fin = ANGLES[m[0]] + np.radians(np.arange(-3, 3.5, 0.75))
        Q = [_note(V, M, Mt, m[2], m[3], a)[0] for a in fin]; out.append((float(fin[int(np.argmax(Q))]) % math.pi, float(m[1]), [v[4] for v in vus if v[5] and min((v[0] - j) % 60, (j - v[0]) % 60) <= 2]))
        for d in range(-4, 5):
            G[(j + d) % 60] = 0
    return out


def rangees(V, M, rep, L_PLACE=5.0, pas=PAS):
    """Rangées de places dans le repère donné : [(s0, s1, t au bord bas, pente, pas, phase, force)]. La pente (épi) est l'angle entre la rangée et la perpendiculaire aux traits."""
    C, CC, F, L, W = peigne(V, M, rep, pas)
    dans = W > 0
    if dans.sum() < 400:
        return []
    bruit = float(np.percentile(F[dans], BRUIT[0])) + 1e-4
    Z = np.clip((C - BRUIT[1] * bruit) / bruit, 0, 3) * dans * (C > BRUIT[2] * F)      # évidence : rien sous le niveau du faux peigne, ni là où un faux pas fait aussi bien
    if (Z > 0.3).sum() * R * R < 25:
        return []
    n, k = Z.shape; s = rep.c; J = np.arange(k)[None]
    # une place en épi décale la rangée : on cherche la pente qui concentre le mieux l'évidence
    n5 = int(L_PLACE / R); mieux = None
    for deg in (0, 15, 25, 35, 45, 55, -15, -25, -35, -45, -55):
        d = np.round((s - s.mean()) * math.tan(math.radians(deg)) / R).astype(int); m = int(np.abs(d).max()) if deg else 0
        idx = np.arange(-m, n + m)[:, None] + d[None]; ok = (idx >= 0) & (idx < n); H = np.where(ok, Z[np.clip(idx, 0, n - 1), J], 0)
        p = H.sum(1) * R; v = float((p ** 2).sum()) * (1.0 if deg == 0 else 0.72)
        if mieux is None or v > mieux[0]:
            mieux = (v, deg, H, idx, ok, m)
    _, deg, H, idx, ok, m0 = mieux; dd = np.where(ok, dans[np.clip(idx, 0, n - 1), J], False); t0 = rep.ct[0] - m0 * R - s.mean() * math.tan(math.radians(deg)); bas = {}
    # les rangées ne sont pas alignées d'un bout à l'autre d'un grand parking : on les place par tranches de 40 m, puis chacune est suivie aussi loin qu'elle va
    tr = max(1, round(k * R / 40)); lt = k / tr
    for i in range(2 * tr - 1):
        a, b = int(i * lt / 2), int(i * lt / 2 + lt) + 1
        for r, q in _cases(H[:, a:b].sum(1) * R, dd[:, a:b].sum(1) * R, n5):
            if not any(abs(r - v) <= 3 and (a + b) / 2 - w < lt * 0.6 for v, w in bas):
                bas[r, (a + b) / 2] = q
    res = []
    for (b, centre), _ in sorted(bas.items()):
        m = min(len(H) - 1, b + n5 // 2); lig = H[max(0, m - 3):m + 4].mean(0); lgn = np.clip(idx[m], 0, n - 1); int_ = dd[m]
        ferme = lambda m, d: ndi.binary_closing(np.pad(m, 80), iterations=int(d / R / 2))[80:-80] & int_       # une voiture, un arbre, une ombre : la rangée continue
        lab, nb = ndi.label(ferme(lig > 0.05, 10.0) | ferme(lig > 0.12, 7.0)); fort = lig > 0.12
        for w in range(1, nb + 1):
            c = np.flatnonzero(lab == w)
            if len(c) * R < 5.0 or fort[c].sum() * R < 3.6 or fort[c].mean() < 0.22 or c[0] > centre + lt * 0.5 or c[-1] < centre - lt * 0.5:
                continue
            # pas et phase, mesurés sur cette rangée seulement
            T_ = np.stack([L[np.clip(lgn + dt, 0, n - 1), np.arange(k)] for dt in range(-6, 7, 2)]).mean(0)[c]; sc = s[c]
            P = [(abs((T_ * np.exp(2j * np.pi * sc / l)).sum()), l) for l in np.arange(pas[0] - 0.05, pas[-1] + 0.12, 0.02)]; l = max(P)[1]; ph = np.angle((T_ * np.exp(2j * np.pi * sc / l)).sum()); d0 = (ph * l / (2 * math.pi)) % l
            res.append((float(sc[0]), float(sc[-1]), float(t0 + (b - 0.5) * R), deg, float(l), float(d0), float(lig[c].sum())))
    return sorted(res, key=lambda r: -r[6])


def _cases(p, large, n5):
    """Place les rangées le long de t : une rangée fait 5 m ; après une ou deux rangées accolées, une allée d'au moins 3,4 m (4,6 m après deux). Programmation dynamique."""
    q = ndi.uniform_filter1d(p, 5) - 0.10 * large - 0.8            # une rangée doit se voir sur une part de sa largeur
    n = len(p); best = np.full((n + 1, 2), -1e9); best[0] = 0; al = (int(3.4 / R), int(4.6 / R)); trace = {}      # état : nombre de rangées accolées juste avant (0 : allée libre, 1 : une rangée)
    if q.max() < 0:
        return []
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
    i, e, bas = n, int(best[n, 1] > best[n, 0]), []
    while i > 0 and (i, e) in trace:
        j, f, r = trace[i, e]; bas += [r] if isinstance(r, (int, np.integer)) else list(r) if r else []; i, e = j, f
    return [(int(b), float(q[min(n - 1, b + n5 // 2)])) for b in bas]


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
    ecart = V.auto[r, k] > 0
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
    prises, R_, nets = shapely.Polygon(), [], []
    large = libre.buffer(0.9)
    shapely.prepare(large)
    dur = p.get("surface") not in MOU
    voies = shapely.union_all(routes) if routes else Polygon()
    W = autos(V, M); reste = M & ~voie

    def passe(sens, ou):
        nonlocal prises, reste, R_
        for a, _, carreaux in sens:
            if ou == "carreaux":                                  # d'abord chaque sens là où il l'emporte
                z = np.zeros(M.shape, bool)
                for q in carreaux:
                    z[q] = True
            elif ou == "voisines":                                # autour des rangées sûres de même sens
                pres = [_axe(r).buffer(45) for r in R_ if _ecart(r[3], a, math.pi / 2) < math.radians(7)]; z = V.masque(shapely.union_all(pres)) if pres else True
            else:
                z = True
            ici = reste & z
            if ici.sum() * R * R < 60:
                continue
            rep = Repere(o, a, c); pose = _pose(V, rep, rangees(V, ici, rep), large, voies, prises, fond)
            if pose:
                R_ += pose[0]; prises = shapely.union_all([prises, pose[1]]); reste &= ~V.masque(pose[1].buffer(3.0, cap_style="flat", join_style="mitre"))

    if dur and D < 420:
        S = directions(V, reste, g, W); nets = [(round(math.degrees(a), 1), round(n, 1), len(z)) for a, n, z in S]; tout = reste; passe(S, "carreaux"); passe(S, "partout")
        for _ in range(2):                                         # les bouts de rangées de travers bloquaient les vraies : on les retire et on relit dans les sens confirmés
            sures = accorde_sens(R_, W); H = {}
            if len(sures) == len(R_):
                break
            for r in sures:
                k = next((k for k in H if _ecart(k, r[3]) < math.radians(5)), r[3]); H[k] = H.get(k, 0) + _nombre(r[6])
            R_ = sures; pris = [_emprise(r) for r in R_]; prises = shapely.union_all(pris) if pris else Polygon(); reste = tout & ~V.masque(prises.buffer(3.0, cap_style="flat", join_style="mitre")) if pris else tout
            passe([(k % math.pi, 0, []) for k, v in sorted(H.items(), key=lambda q: -q[1]) if v >= max(5, 0.08 * sum(H.values()))][:4], "voisines")
        R_ = accorde_sens(R_, W); prises = shapely.union_all([_emprise(r) for r in R_]) if R_ else Polygon()
    if dur:
        q = _allees(V, g, allees, large, voies, prises, fond, R_); R_ = accorde_sens(R_ + q[0], W) if R_ else q[0]
        if not R_:
            R_ += _forme(V, libre, large, voies, fond)
    R_, seules = accorde(R_, W); return dict(r=R_, v=[list(w) for w in seules], d=nets)


_ecart = lambda a, b, mod=math.pi: abs((a - b + mod / 2) % mod - mod / 2)
_nombre = lambda s: sum(c in ".obB" for c in s)


def _emprise(r):
    """Surface d'une rangée codée."""
    x, y, cr, cp, l, L, s, _ = r; n = sum(not c.isdigit() for c in s); u, v = np.array([math.cos(cr), math.sin(cr)]) * l, np.array([math.cos(cp), math.sin(cp)]) * L; o = np.array([x, y]) - u / 2
    return Polygon([o, o + u * n, o + u * n + v, o + v])


def _axe(r):
    """Ligne du milieu d'une rangée codée."""
    C = shapely.get_coordinates(_emprise(r)); return LineString([(C[0] + C[3]) / 2, (C[1] + C[2]) / 2])


def accorde_sens(R_, W=()):
    """Écarte les bouts de rangées qui contredisent leurs voisines ou les voitures : dans un vrai parking, les places d'un même quartier ont un ou deux sens, en rangées suivies."""
    if not R_:
        return R_
    n = np.array([_nombre(r[6]) for r in R_], float); occ = np.array([sum(c in "oB" for c in r[6]) for r in R_]) / np.maximum(n, 1); a = np.array([r[3] for r in R_]); poids = n * np.where([r[7] == "a" for r in R_], 0.5, 1.0)
    L = np.array([_axe(r) for r in R_], dtype=object); d = shapely.distance(L[:, None], L[None, :]); da, dq = _ecart(a[:, None], a[None, :]), _ecart(a[:, None], a[None, :], math.pi / 2); w = np.clip(1.25 - d / 32, 0, 1); np.fill_diagonal(w, 1.0)      # tout près : 1 ; au-delà de 40 m : rien
    pareil = np.where(da < math.radians(7), 1.0, np.where(dq < math.radians(7), 0.3, 0.0)); presque = (dq >= math.radians(7)) & (dq < math.radians(24)); vif = n > 0; auto = np.zeros(len(R_))
    if len(W):                                                    # voitures reconnues une par une : dans le sens des places, ou en travers
        P = shapely.points([w_[:2] for w_ in W]); ca = np.array([w_[2] for w_ in W]); su = np.array([1.0 if w_[4] else 0.5 for w_ in W])
        for i, r in enumerate(R_):
            m = shapely.contains(_emprise(r).buffer(-0.4), P); e = _ecart(ca[m], a[i]); auto[i] = np.clip(((e < 0.26) * su[m] - (e > 0.4) * su[m]).sum() / max(2.0, 0.35 * n[i]), -1, 1)
    while vif.any():
        P = w * (poids * vif)[None]; O = np.maximum(P.sum(1), 1e-6); note = (P * pareil).sum(1) / O - 0.5 * (P * presque * (poids[None] >= poids[:, None])).sum(1) / O
        note += 0.45 * np.minimum(1, n / 14) + np.where((occ > 0.6) & (n >= 4), 0.2, 0.0) + 0.3 * auto; note[~vif] = 9; j = int(note.argmin())      # une longue rangée, ou une rangée pleine de voitures bien garées, se défend seule
        if note[j] >= 0.66:
            break
        vif[j] = False
    return [r for r, v in zip(R_, vif) if v]


def _pose(V, rep, L, large, voies, prises, fond):
    """Places de chaque rangée, gardées si elles tiennent dans le parking, hors des routes et des places déjà posées."""
    out, geo, pris = [], [], prises
    for s0, s1, t0, deg, l, d0, _ in L:
        k0, k1 = math.floor((s0 - d0) / l + 0.35), math.ceil((s1 - d0) / l - 0.35)
        ligne = _rangee(V, [quad(rep, d0 + k * l, t0, deg, l) for k in range(k0, k1)], large, voies, pris, fond, "p")
        for r, u in ligne:
            out.append(r); geo.append(u)
        if ligne:
            pris = shapely.union_all([pris, *(u for _, u in ligne)])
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


def autos(V, M):
    """Voitures vues une par une, garées ou non sur une place peinte : [(x, y, cap, teinte, sûre)]. Une forme de 4,2 x 1,7 m qui tranche sur le sol, avec du sol nu sur les côtés et aux deux bouts."""
    g = V.rvb.astype(np.float32); h, w = M.shape; tout = np.maximum(V.auto, V.vert); C = []
    grille = lambda u, v: [q.ravel() for q in np.meshgrid(u, v)]; dedans, flanc, bout = grille(np.arange(-1.9, 2.0, 0.38), np.arange(-0.7, 0.8, 0.35)), grille(np.arange(-1.6, 1.7, 0.4), (-1.12, 1.12)), grille((-2.6, 2.6), np.arange(-0.6, 0.7, 0.3))
    A = np.radians(np.arange(0, 180, 6)); ca, sa = np.cos(A)[:, None], np.sin(A)[:, None]
    def moy(q, y, x, F):                                          # moyenne de q sous la forme F, pour chaque point et chaque direction ; hors de l'image : pris pour un obstacle
        i = np.round(x[:, None, None] + (F[0] * ca - F[1] * sa) / R).astype(int); j = np.round(y[:, None, None] - (F[0] * sa + F[1] * ca) / R).astype(int); ok = (i >= 0) & (i < w) & (j >= 0) & (j < h)
        return np.where(ok, q[np.clip(j, 0, h - 1), np.clip(i, 0, w - 1)], 1.0).mean(-1)
    for nature in (V.clair, V.sombre):
        p = ndi.uniform_filter(nature, 7); y, x = np.nonzero((p > 0.68) & M); k = (y % 2 == 0) & (x % 2 == 0); y, x = y[k], x[k]
        for a in range(0, len(y), 4000):
            yy, xx = y[a:a + 4000], x[a:a + 4000]; i = moy(nature, yy, xx, dedans); f, e = moy(tout, yy, xx, flanc), moy(tout, yy, xx, bout); n = i - 0.55 * f - 0.45 * e; n[(i < 0.72) | (f > 0.5) | (e > 0.55)] = -1; j = n.argmax(1); t = np.arange(len(yy)); m = n[t, j] > 0.45
            C += list(zip(n[t, j][m], yy[m], xx[m], A[j[m]], np.full(m.sum(), nature is V.sombre)))
    out, pris = [], np.zeros(M.shape, bool); C.sort(key=lambda c: -c[0]); U, W = grille(np.arange(-2.1, 2.2, 0.2), np.arange(-0.9, 1.0, 0.2)); bord = ndi.binary_dilation(M, iterations=2); lum = V.g; pan = ndi.binary_dilation(V.panneau, iterations=25)
    cotes = [grille(np.arange(-1.6, 1.7, 0.4), (q,)) for q in (-1.2, 1.2)] + [grille((q,), np.arange(-0.6, 0.7, 0.3)) for q in (-2.7, 2.7)]
    for n, y, x, a, noire in C:
        ici = lambda F: (np.clip(np.round(y - (F[0] * math.sin(a) + F[1] * math.cos(a)) / R).astype(int), 0, h - 1), np.clip(np.round(x + (F[0] * math.cos(a) - F[1] * math.sin(a)) / R).astype(int), 0, w - 1))
        q = ici((U, W))
        if pris[q].mean() > 0.1 or bord[q].mean() < 0.85 or V.panneau[q].mean() > 0.3:
            continue
        # sûre : nue sur ses quatre côtés pris un par un (un bord d'ombre, une haie, un marquage ne le sont pas), et contrastée comme une carrosserie avec ses vitres, pas unie comme une tache d'enrobé
        vus = [float(tout[ici(F)].mean()) for F in cotes]; relief = float(np.ptp(np.percentile(lum[q], (10, 90)))); sure = n > 0.6 and max(vus) < 0.45 and bord[q].all() and not pan[q].any() and relief > (22 if noire else 38)
        pris[q] = True; c = np.median(g[q], 0); out.append((round(V.x0 + (x + 0.5) * R, 1), round(V.y1 - (y + 0.5) * R, 1), round(float(a), 2), int(np.argmin(((TEINTES - c) ** 2).sum(1))), bool(sure)))
    return out


def accorde(R_, W):
    """Une voiture vue sur une place, dans son sens, occupe cette place ; de travers, elle la remplace. Rend les rangées corrigées et les voitures qui restent hors des places."""
    seules = list(W); out = []
    for x, y, cr, cp, l, L, s, src in R_:
        u, v = np.array([math.cos(cr), math.sin(cr)]), np.array([math.cos(cp), math.sin(cp)]); S = []
        for ch in s:
            if ch.isdigit():
                S[-1] += ch
            else:
                S.append(ch)
        for k in range(len(S)):
            c = np.array([x, y]) + u * l * k + v * L / 2; vus = [w for w in seules if abs((np.array(w[:2]) - c) @ v) < 1.9 and math.hypot(w[0] - c[0], w[1] - c[1]) < 2.1 and abs((np.array(w[:2]) - c) @ u) < 0.55 * l]
            droites = [w for w in vus if abs((w[2] - cp + math.pi / 2) % math.pi - math.pi / 2) < 0.45]
            if droites:
                S[k] = ("B" if S[k][0] in "bB" else "o") + str(droites[0][3])
            elif any(w[4] for w in vus):
                S[k] = "x"; continue
            elif src == "a" and S[k][0] == "o":                    # place supposée : sans voiture bien reconnue, elle est libre
                S[k] = "."
            for w in droites:
                seules.remove(w)
        if any(c[0] != "x" for c in S):
            out.append([x, y, cr, cp, l, L, "".join(S), src])
    return out, [w[:4] for w in seules if w[4]]


def _coupe(s):
    """Signes d'une rangée, un par place, avec la teinte de la voiture."""
    S = []
    for ch in s:
        if ch.isdigit():
            S[-1] += ch
        else:
            S.append(ch)
    return S


def handicapees(R_, vraies):
    """Le bleu lu par la machine se trompe deux fois sur trois (voitures bleues, ombres, panneaux) : seules restent handicapées les places vues à l'oeil (parkings_pmr.json).
    Une place vue qui n'est dans aucune rangée devient une rangée d'une place (source y)."""
    L = [[*r[:6], _coupe(r[6]), r[7]] for r in R_]; libres = []
    for r in L:
        r[6] = [c.replace("b", ".").replace("B", "o") for c in r[6]]
    centres = [(i, k, np.array([r[0], r[1]]) + np.array([math.cos(r[2]), math.sin(r[2])]) * r[4] * k + np.array([math.cos(r[3]), math.sin(r[3])]) * r[5] / 2) for i, r in enumerate(L) for k in range(len(r[6]))]
    D = sorted((float(np.hypot(*(c - (x, y)))), w, i, k) for w, (x, y, a) in enumerate(vraies) for i, k, c in centres); faites, prises = set(), set()
    for d, w, i, k in D:                                           # chaque place vue prend la place lue la plus proche encore à prendre
        if d < 2.7 and w not in faites and (i, k) not in prises and (vraies[w][2] is None or _ecart(np.array(vraies[w][2]), L[i][3]) < 0.5):
            c = L[i][6][k]; L[i][6][k] = "B" + c[1:] if c[0] in "oB" else "b"; faites.add(w); prises.add((i, k))
    for w, (x, y, a) in enumerate(vraies):
        if w not in faites:
            libres.append((x, y, a if a is not None else next((L[i][3] for d, v, i, k in D if v == w and d < 9), None)))
    for x, y, a in libres:
        if a is None:
            continue
        v = np.array([math.cos(a), math.sin(a)]); u = np.array([v[1], -v[0]]); o = np.array([x, y]) - v * 2.5; n = [round(float(o[0]), 1), round(float(o[1]), 1), round(math.atan2(u[1], u[0]), 3), round(a, 3), round(min([3.3] + [max(2.3, math.hypot(p - x, q - y)) for p, q, _ in vraies if (p, q) != (x, y)]), 2), 5.0, ["b"], "y"]; g = _emprise([*n[:6], "b", "y"])
        for r in L:                                               # elle remplace ce qu'elle recouvre
            e = np.array([math.cos(r[2]), math.sin(r[2])]) * r[4]; p = np.array([math.cos(r[3]), math.sin(r[3])]) * r[5]; o = np.array([r[0], r[1]]) - e / 2
            for k in range(len(r[6])):
                if r[6][k][0] not in "xbB" and Polygon([o + e * k, o + e * (k + 1), o + e * (k + 1) + p, o + e * k + p]).intersection(g).area > 2.0:
                    r[6][k] = "x"
        L.append(n)
    return [[*r[:6], "".join(r[6]), r[7]] for r in L if any(c[0] != "x" for c in r[6])]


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
    return [(shapely.force_2d(shape(o["geometry"])), o["properties"]) for o in json.loads(_lit("https://data.geopf.fr/wfs/ows?" + urllib.parse.urlencode(q)))["features"] if o.get("geometry")]


def autour(g):
    """Bâtiments et rues BD TOPO autour d'un parking. Une rue qui traverse un parking est une allée : elle ne porte pas de place."""
    b = g.buffer(6).bounds; bat = [q for q, p in _wfs("BDTOPO_V3:batiment", b) if q.intersects(g) and p.get("nature") != "Serre" and p.get("construction_legere") is not True and p.get("construction_legere") != "Oui"]
    r = [q.buffer((float(p.get("largeur_de_chaussee") or 0) or 4.0) / 2 + 0.1, cap_style="flat") for q, p in _wfs("BDTOPO_V3:troncon_de_route", b) if p.get("nature") not in ("Sentier", "Escalier", "Chemin", "Bac ou liaison maritime") and str(p.get("position_par_rapport_au_sol") or "0") == "0" and q.intersects(g)]
    return bat, r


def tracees(g, L):
    """Rangées tracées à l'oeil (parkings_rangees_yeux.json) : le long de la ligne d'entrée, une place tous les `large` mètres, tournée de `epi` degrés ; la photo dit si elle est prise."""
    V = Vue(g); sol = V.masque(g) & ~V.vert; fond = V.voitures(sol); R_ = []
    for q in L:
        l = LineString(q["ligne"]); n = max(1, round(l.length / q["large"])); P = [np.array(l.interpolate(k / n, normalized=True).coords[0]) for k in range(n + 1)]
        for a in range(0, n, 8):                                   # par huit : la ligne peut tourner
            b = min(n, a + 8); u = (P[b] - P[a]) / (b - a); c = math.atan2(u[1], u[0]) + math.radians(q["epi"]); v = np.array([math.cos(c), math.sin(c)]) * q["long"]
            R_ += [r for r, _ in _rangee(V, [np.array([P[a] + u * k, P[a] + u * (k + 1), P[a] + u * (k + 1) + v, P[a] + u * k + v]) for k in range(b - a)], g.buffer(9), Polygon(), Polygon(), fond, "y", 1)]
    R_, seules = accorde(R_, autos(V, V.masque(g))); E = [_emprise(r).buffer(0.8) for r in R_]
    return dict(r=R_, v=[list(w) for w in seules if not any(e.contains(shapely.Point(w[0], w[1])) for e in E)])


def traite(g, p, al, A):
    f = os.path.join(os.path.dirname(os.path.abspath(__file__)), "parkings_rangees_yeux.json"); L = json.load(open(f))["lignes"].get(p["id"])
    if L:
        return tracees(g, L)
    bat, routes = autour(g)
    allees = [q for i in A.query(g, predicate="intersects") for q in getattr(al[i].intersection(g.buffer(1)), "geoms", [al[i].intersection(g.buffer(1))]) if q.geom_type == "LineString" and q.length > 5]
    return lis_parking(g, p, allees, bat, routes)


def compte(R_):
    S = "".join(r[6] for r in R_); return sum(S.count(c) for c in ".obB"), S.count("o") + S.count("B"), S.count("b") + S.count("B")


def dessine(g, p, r, nd=0, cote=640):
    """Photo du parking, et la même avec ce qui a été lu : jaune, place libre ; orange, occupée ; bleu, handicapée ; violet, déduite d'une allée ; rouge, voiture hors des places."""
    from PIL import Image, ImageDraw
    V = Vue(g); im = Image.fromarray(V.rvb); z = cote / max(im.size); im = im.resize((round(im.size[0] * z), round(im.size[1] * z)), Image.LANCZOS); a = im.copy(); d = ImageDraw.Draw(im); e = lambda c: [((x - V.x0) / R * z, (V.y1 - y) / R * z) for x, y in c]
    for q in getattr(g, "geoms", [g]):
        d.line(e(shapely.get_coordinates(q.exterior)), fill=(255, 0, 0), width=1)
    for x, y, c, v, l, L, s, src in r["r"]:
        u, w = np.array([math.cos(c), math.sin(c)]) * l, np.array([math.cos(v), math.sin(v)]) * L; k = 0
        for ch in s:
            if ch.isdigit():
                continue
            q = np.array([x, y]) - u / 2 + u * k; k += 1; P = [q, q + u, q + u + w, q + w, q]
            d.line(e(P), fill={".": (255, 235, 0), "o": (255, 120, 0), "b": (0, 220, 255), "B": (0, 120, 255), "x": (120, 255, 120)}[ch] if src == "p" or ch == "x" else (255, 0, 255) if src == "a" else (0, 255, 0), width=1)
            if ch in "oB":
                m = q + u / 2 + w / 2; m = e([m])[0]; d.ellipse([m[0] - 2, m[1] - 2, m[0] + 2, m[1] + 2], fill=(255, 60, 0))
    for x, y, a_, t in r.get("v", []):
        q, u, w = np.array([x, y]), np.array([math.cos(a_), math.sin(a_)]) * 2.1, np.array([-math.sin(a_), math.cos(a_)]) * 0.9; d.line(e([q - u - w, q + u - w, q + u + w, q - u + w, q - u - w, q + u]), fill=(255, 0, 0), width=2)
    n = compte(r["r"]); d.rectangle([0, 0, 420, 13], fill="white"); d.text((2, 1), f"{p['id']} {g.area:.0f} m2, cap {p['capacite']}, dessin {nd}, lues {n[0]} occ {n[1]} pmr {n[2]} seules {len(r.get('v', []))}", fill="black")
    o = Image.new("RGB", (2 * cote + 10, cote + 4), "white"); o.paste(a, (0, 0)); o.paste(im, (cote + 5, 0)); return o


def planche(com, sortie, ids):
    from PIL import Image
    pk, al, osm, _, _ = charge(com); A = STRtree(al); B = STRtree([g for g, p in osm if p.get("amenity") == "parking_space" and p["genre"] == "surface"]); par = {p["id"]: (g, p) for g, p in pk}
    W = [dessine(*par[i], traite(*par[i], al, A), len(B.query(par[i][0], predicate="intersects"))) for i in ids]; o = Image.new("RGB", (1290, 648 * len(W)), "white")
    for k, w in enumerate(W):
        o.paste(w, (0, 648 * k))
    o.save(sortie, quality=82)


def main():
    if sys.argv[1] == "--reunit":
        T = {}
        for f in sys.argv[3:]:
            T.update(json.load(open(f)))
        f = os.path.join(os.path.dirname(os.path.abspath(__file__)), "parkings_pmr.json"); vraies = json.load(open(f))["places"]
        for i, q in T.items():
            if "r" in q:
                q["r"] = handicapees(q["r"], vraies.get(i, []))
        T = {i: {k: q[k] for k in "rv" if q.get(k)} for i, q in sorted(T.items()) if q.get("r") or q.get("v")}
        with gzip.GzipFile(sys.argv[2], "wb", mtime=0) as f:
            f.write(json.dumps(T, separators=(",", ":")).encode())
        n = [compte(q.get("r", [])) for q in T.values()]; print(len(T), "parkings lus,", sum(len(q.get("v", [])) for q in T.values()), "voitures hors des places,", sum(a for a, *_ in n), "places,", sum(b for _, b, _ in n), "occupées,", sum(c for *_, c in n), "handicapées ;", os.path.getsize(sys.argv[2]) // 1024, "Ko"); return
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
