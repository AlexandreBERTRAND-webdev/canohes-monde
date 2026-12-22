"""Décor des lieux : terrains de sport, aires de jeux, cimetières, lignes électriques, éoliennes, antennes, remontées mécaniques, ports, plages, aérodromes."""
import math
import numpy as np
import shapely
from shapely import affinity
from shapely.geometry import LineString, Point, box
from scipy import ndimage as ndi
from scipy.spatial import cKDTree

import decor_jardins as J

HERBE, SABLE, BITUME = 0, 8, 10                                    # natures de sol (domaine Nature)
actif = lambda p: (p.get("etat_de_l_objet") or "En service") == "En service"
nombre = lambda v, d: float(v) if str(v).replace(".", "", 1).isdigit() else d


def _sport(n, d, os):
    """Sport d'un terrain : nature et détail de la BD TOPO (n, d), puis sport noté par OpenStreetMap (os)."""
    if n == "Terrain de tennis": return "tennis"
    if "padel" in d: return "padel"
    grand = n.startswith("Grand")
    if "rugby" in d or ("rugby" in os and grand): return "rugby"
    if grand: return "foot"
    if "basket" in d or os.startswith("basket"): return "basket"
    for mot, sport in (("hand", "hand"), ("volley", "volley")):
        if mot in d: return sport
    if n.startswith("Petit"): return "city"
    return "athle" if "athl" in d else None



def cadre(g):
    """Rectangle orienté d'une surface : centre, cap du grand côté, longueur, largeur."""
    r = shapely.minimum_rotated_rectangle(shapely.force_2d(g))
    if r.geom_type != "Polygon":
        return None
    C = np.asarray(r.exterior.coords)[:4]
    a, b = C[1] - C[0], C[2] - C[1]
    if math.hypot(*a) < math.hypot(*b):
        a, b = b, a
    c = C.mean(0)
    return float(c[0]), float(c[1]), math.atan2(a[1], a[0]), float(math.hypot(*a)), float(math.hypot(*b))


# ---------------------------------------------------------------- sport et jeux

# genre : (longueur, largeur) réglementaires maximales de l'aire de jeu tracée
TRACES = {"foot": (105, 68), "rugby": (100, 68), "basket": (28, 15), "hand": (40, 20), "volley": (18, 9), "tennis": (23.77, 10.97), "padel": (20, 10), "city": (24, 12)}


def terrains(D):
    ctx = D.ctx
    sports = [(x, y, t.get("sport", "")) for x, y, t in D.osm if t.get("sport")]
    for g, p in ctx.couche("terrain_de_sport", True):
        q = cadre(g)
        if not q or not actif(p) or not ctx.dedans(q[0], q[1]):
            continue
        n, d = p.get("nature") or "", (p.get("nature_detaillee") or "").lower()
        os = " ".join(s for x, y, s in sports if math.hypot(x - q[0], y - q[1]) < max(q[3] / 2, 12))
        k = _sport(n, d, os)
        if not k:
            continue
        if k == "tennis" and q[4] > 27:                             # plusieurs courts côte à côte
            nb = max(1, int(round(q[4] / 17.5)))
            u = np.array([-math.sin(q[2]), math.cos(q[2])])
            for i in range(nb):
                c = np.array(q[:2]) + u * ((i + 0.5) / nb - 0.5) * q[4]
                _terrain(D, k, *c, q[2], q[3], q[4] / nb)
        elif k == "tennis" and q[3] > 60:
            nb = max(1, int(round(q[3] / 17.5)))
            u = np.array([math.cos(q[2]), math.sin(q[2])])
            for i in range(nb):
                c = np.array(q[:2]) + u * ((i + 0.5) / nb - 0.5) * q[3]
                _terrain(D, k, *c, q[2] + math.pi / 2, q[4], q[3] / nb)
        else:
            _terrain(D, k, *q)


def _terrain(D, k, x, y, cap, L, l):
    if k in TRACES:
        L0, l0 = TRACES[k]
        e = min(1.0, (L - 1.5) / L0, (l - 1.0) / l0)
        if e < 0.55:
            return
        if k in ("foot", "rugby"):                                  # les stades n'ont pas tous la même taille
            L0, l0 = min(L0, L - 4), min(l0, l - 3)
        elif e < 1:
            L0, l0 = L0 * e, l0 * e
        D.terrains.append([k, round(float(x), 2), round(float(y), 2), round(float(cap), 4), round(L0, 2), round(l0, 2), round(L, 1), round(l, 1)])
        if k in ("foot", "rugby"):                                  # projecteurs
            u, v = np.array([math.cos(cap), math.sin(cap)]), np.array([-math.sin(cap), math.cos(cap)])
            for a, b in ((-0.32, -1), (0.32, -1), (-0.32, 1), (0.32, 1)):
                p = np.array([x, y]) + u * L * a + v * b * (l0 / 2 + 4.5)
                if D.B.libre(p[0], p[1], 0.8, 0.8, 2):
                    D.pose("projecteur", p[0], p[1], None, math.atan2(-v[1] * b, -v[0] * b), 16)
    elif k == "athle":
        D.terrains.append([k, round(float(x), 2), round(float(y), 2), round(float(cap), 4), round(L, 1), round(l, 1), round(L, 1), round(l, 1)])


def jeux(D):
    """Aires de jeux : un toboggan, des balançoires, des jeux à ressort autour du point relevé."""
    B, ctx = D.B, D.ctx
    for x, y, t in D.osm:
        if t.get("leisure") != "playground" or not ctx.dedans(x, y):
            continue
        a0 = ctx.alea(x, y, 31).uniform(0, 6.28)
        for k, (g, r) in enumerate((("toboggan", 0.5), ("balancoire", 4.8), ("ressort", 4.2), ("tourniquet", 5.0), ("ressort", 6.0), ("banc", 7.5))):
            for e in range(6):
                a = a0 + k * 1.35 + e * 1.0
                p = (x + math.cos(a) * r, y + math.sin(a) * r)
                if B.libre(*p, 1.5, 1.6, 2.6):
                    B.occupe(*p)
                    D.pose(g, *p, None, a + (math.pi if g == "banc" else 0), k)
                    break


def cimetieres(D):
    """Mur d'enceinte, portail, allées, tombes et caveaux en rangées."""
    ctx, B = D.ctx, D.B
    for g, p in ctx.couche("cimetiere", True):
        for q in shapely.get_parts(shapely.force_2d(g)):
            if q.geom_type != "Polygon" or q.area < 200 or not q.intersects(ctx.cadre):
                continue
            q = q.simplify(0.5)
            _enceinte(D, q)
            x, y, cap, L, l = cadre(q)
            u, v = np.array([math.cos(cap), math.sin(cap)]), np.array([-math.sin(cap), math.cos(cap)])
            dans = q.buffer(-2.2)
            shapely.prepare(dans)
            n = 0
            for i, t in enumerate(np.arange(-l / 2 + 3, l / 2 - 2, 3.4)):
                for s in np.arange(-L / 2 + 3, L / 2 - 2, 1.75):
                    c = np.array([x, y]) + u * s + v * t
                    h = ctx.alea(*c, 41)
                    if abs(s) < 1.6 or abs(t) < 1.3 and l > 30 or round(s / 1.75) % 14 == 0 or h.random() > 0.8 or not shapely.contains_xy(dans, *c) or not B.libre(c[0], c[1], 1, 0.9, 0.2):
                        continue
                    if h.random() < 0.06:
                        D.pose("caveau", *c, None, cap + math.pi / 2 * (1 if i % 2 else -1), h.random())
                    else:
                        D.pose("tombe", *c, None, cap + math.pi / 2 * (1 if i % 2 else -1), h.random())
                    n += 1
                    if n > 420:
                        return


def _enceinte(D, q):
    """Mur du cimetière, avec une entrée au plus près d'une route."""
    C = np.asarray(q.exterior.coords)
    P, best = [], None
    for a, b in zip(C[:-1], C[1:]):
        L = math.hypot(*(b - a))
        n = max(1, int(L // 4))
        P += [(a + (b - a) * i / n, a + (b - a) * (i + 1) / n) for i in range(n)]
    for k, (a, b) in enumerate(P):
        r = D.B.route(*((a + b) / 2), r=60)
        if r and (best is None or r[2] < best[0]) and math.hypot(*(b - a)) > 2.5:
            best = (r[2], k)
    B = D.B
    for k, (a, b) in enumerate(P):
        m = (a + b) / 2
        if best and k == best[1]:
            n = np.array([b[1] - a[1], a[0] - b[0]])
            D.pose("piliers", *m, None, math.atan2(n[1], n[0]), 9)
        elif B.route(*m, r=30) is None or min((B.chaussees[i].distance(Point(*m)) for i in B.arbre_c.query(Point(*m), predicate="dwithin", distance=1)), default=9) > 0.5:
            J._pose(D, a, b, J.MUR, 2.0, 0)


# ---------------------------------------------------------------- énergie

def electricite(D):
    """Pylônes et câbles haute tension ; poteaux et fils des villages d'après OpenStreetMap."""
    ctx = D.ctx
    L = [np.asarray(q.coords) for g, p in ctx.couche("ligne_electrique", True) if actif(p) for q in getattr(g, "geoms", [g])]
    S = [(c[i], c[i + 1]) for c in L for i in range(len(c) - 1)]
    for g, p in ctx.couche("pylone", True):
        if not actif(p):
            continue
        x, y = g.x, g.y
        caps = [math.atan2(b[1] - a[1], b[0] - a[0]) for a, b in S if min(math.hypot(a[0] - x, a[1] - y), math.hypot(b[0] - x, b[1] - y)) < 6]
        cap = _moyen(caps)
        h = nombre(p.get("hauteur"), 24.0)
        D.pose("pylone", x, y, ctx.z1(x, y) - 0.3 if ctx.dedans(x, y) else None, cap, max(10, min(70, h)))
    haut = [(g.x, g.y, nombre(p.get("hauteur"), 24.0)) for g, p in ctx.couche("pylone", True)]
    if haut:
        k = cKDTree([(a, b) for a, b, _ in haut])
        for a, b in S:
            m = (a[:2] + b[:2]) / 2
            if not ctx.dedans(*m) and not (ctx.dedans(*a[:2])):
                continue
            if not ctx.dedans(*a[:2]) and not ctx.dedans(*b[:2]) or math.hypot(*(b[:2] - a[:2])) < 20 or not ctx.dedans(*a[:2]):
                continue                                            # la portée appartient au bloc de son premier pylône
            ha, hb = (haut[k.query(p[:2])[1]][2] if k.query(p[:2])[0] < 8 else 24.0 for p in (a, b))
            za, zb = float(ctx.zsol([a[:2]])[0]), float(ctx.zsol([b[:2]])[0]) if _connu(ctx, b) else float(b[2] - hb if len(b) > 2 and np.isfinite(b[2]) else ctx.zsol([a[:2]])[0])
            _portee(D, a[:2], b[:2], za, zb, max(10, min(70, ha)), max(10, min(70, hb)))
    _poteaux(D)


def _connu(ctx, p):
    m = ctx.MARGE
    return -m < p[0] < ctx.COTE + m and -m < p[1] < ctx.COTE + m


def _moyen(caps):
    """Direction moyenne de lignes sans sens (modulo 180 degrés)."""
    return 0.5 * math.atan2(sum(math.sin(2 * c) for c in caps), sum(math.cos(2 * c) for c in caps)) if caps else 0.0


def _portee(D, a, b, za, zb, ha, hb):
    """Câbles entre deux pylônes : trois niveaux de consoles de chaque côté et un câble de garde (mêmes proportions que le modèle du jeu)."""
    d = b - a
    L = math.hypot(*d)
    n = np.array([d[1], -d[0]]) / L
    fl = L * L / 9000 + 0.6
    for cote in (-1, 1):
        for f, e in ((0.93, 0.115), (0.8, 0.15), (0.67, 0.13)):
            pa, pb = a + n * cote * e * ha, b + n * cote * e * hb
            D.fils += [*pa, za + ha * f - 1.6, *pb, zb + hb * f - 1.6, fl, 22]
    D.fils += [*a, za + ha, *b, zb + hb, fl * 0.7, 14]


def _poteaux(D):
    """Poteaux en bois ou en béton, reliés à leurs voisins les plus proches dans l'alignement."""
    ctx = D.ctx
    P = [(x, y) for x, y, t in D.osm if t.get("power") == "pole" or t.get("telephone") == "pole"]
    if not P:
        return
    k, A = cKDTree(P), np.array(P)
    liens = set()
    for i, p in enumerate(A):
        d, j = k.query(p, k=min(6, len(A)))
        pris = []
        for e, m in zip(np.atleast_1d(d)[1:], np.atleast_1d(j)[1:]):
            if not np.isfinite(e) or e > 85 or e < 6:
                continue
            u = (A[m] - p) / e
            if all(u @ v < 0.2 for v in pris):
                pris.append(u)
                liens.add((min(i, m), max(i, m)))
        cap = _moyen([math.atan2(u[1], u[0]) for u in pris])
        q = D.B.route(*p, r=6)
        if q and D.B.chaussees[q[0]].distance(Point(*p)) < 0.2:      # poteau relevé sur la chaussée : on le rend à l'accotement
            s = D.B.lignes[q[0]].interpolate(q[1])
            v = p - [s.x, s.y]
            A[i] = p = np.array([s.x, s.y]) + v / max(np.hypot(*v), 1e-6) * (D.B.R[q[0]]["l"] / 2 + 0.6)
        D.pose("poteau", *p, None, cap, i % 3)
    for i, m in liens:
        a, b = A[i], A[m]
        if not ctx.dedans(*a):
            continue
        n = np.array([b[1] - a[1], a[0] - b[0]]) / max(math.hypot(*(b - a)), 1e-6)
        za, zb = (float(ctx.z([v])[0]) if ctx.dedans(*v) else float(ctx.zsol([v])[0]) for v in (a, b))
        for e, h in ((-0.42, 8.05), (0.0, 8.05), (0.42, 8.05), (0.0, 6.7)):
            D.fils += [*(a + n * e), za + h, *(b + n * e), zb + h, 0.35 + math.hypot(*(b - a)) / 90, 9 if h > 7 else 13]


def constructions(D):
    """Éoliennes, antennes, croix, cheminées, châteaux d'eau. Les phares sont dans decor_monuments."""
    ctx, B = D.ctx, D.B
    for g, p in ctx.couche("construction_ponctuelle", True):
        if not actif(p) or not ctx.dedans(g.x, g.y):
            continue
        n, d, h = p.get("nature"), p.get("nature_detaillee") or "", p.get("hauteur")
        k = {
            "Eolienne": ("eolienne", nombre(h, 78)),
            "Antenne": ("antenne", nombre(h, 24)),
            "Croix": ("croix" if d != "Oratoire" else "oratoire", 0),
            "Calvaire": ("croix", 1),
            "Cheminée": ("cheminee", nombre(h, 25)),
        }.get(n)
        if d == "Mât d'éclairage":
            k = ("projecteur", nombre(h, 18))
        elif d in ("Vierge", "Statue"):
            k = ("statue", 0)
        if not k or (k[0] in ("antenne", "croix", "statue") and _dans_bati(B, g.x, g.y, 0.4)):
            continue
        D.pose(k[0], g.x, g.y, None, D.ctx.alea(g.x, g.y, 51).uniform(0, 6.28) if k[0] != "eolienne" else 2.35, max(0, min(k[1], 130)))
    for g, p in ctx.couche("reservoir", True):
        c = g.centroid
        if str(p.get("nature")).startswith("Château") and actif(p) and ctx.dedans(c.x, c.y) and not _dans_bati(B, c.x, c.y, 0):
            D.pose("chateau_eau", c.x, c.y, None, max(3.5, math.sqrt(g.area / math.pi)), max(12, nombre(p.get("hauteur"), 25)))


def _dans_bati(B, x, y, r):
    q = Point(x, y).buffer(r + 0.05)
    return B.arbre_b is not None and len(B.arbre_b.query(q, predicate="intersects")) > 0


def remontees(D):
    """Télésièges et téléskis : pylônes tous les 90 m environ, câbles, sièges."""
    ctx = D.ctx
    for g, p in ctx.couche("transport_par_cable", True):
        if not actif(p):
            continue
        siege = "siège" in (p.get("nature") or "")
        cabine = "cabine" in (p.get("nature") or "")
        H, e = (11.0, 2.6) if siege or cabine else (7.5, 1.6)
        for ln in shapely.get_parts(shapely.force_2d(g)):
            n = max(1, int(round(ln.length / 90)))
            Q = [np.array(ln.interpolate(i / n, normalized=True).coords[0]) for i in range(n + 1)]
            for i in range(n):
                a, b = Q[i], Q[i + 1]
                if not ctx.dedans(*a):
                    continue
                c = math.atan2(b[1] - a[1], b[0] - a[0])
                za, zb = ctx.z1(*a), ctx.z1(*b) if ctx.dedans(*b) else float(ctx.zsol([b])[0]) if _connu(ctx, b) else ctx.z1(*a)
                D.pose("gare_cable" if i == 0 else "pylone_cable", *a, za, c, H)
                v = np.array([math.sin(c), -math.cos(c)])
                L = math.hypot(*(b - a))
                for s in (-1, 1):
                    D.fils += [*(a + v * s * e), za + H, *(b + v * s * e), zb + H, 1.2, 24]
                    pas = 26.0 if siege else 60.0 if cabine else 22.0
                    for d in np.arange(pas / 2, L, pas):
                        t = d / L
                        q = a + (b - a) * t + v * s * e
                        D.pose("siege" if siege else "cabine" if cabine else "perche", *q, za + (zb - za) * t + H - 1.2 * 4 * t * (1 - t), c + (0 if s > 0 else math.pi))


# ---------------------------------------------------------------- mer, plage, aérodrome

def eau_en(ctx, x, y):
    """Niveau de l'eau au point, ou None à terre."""
    e = getattr(ctx, "eau", None)
    if not isinstance(e, dict) or "masque" not in e:
        return None
    m = e["masque"]
    r, c = int((ctx.COTE + ctx.MARGE - y) / 2), int((x + ctx.MARGE) / 2)
    return float(e["W"][r, c]) if 0 <= r < m.shape[0] and 0 <= c < m.shape[1] and m[r, c] else None


def ports(D):
    """Pontons, voiliers, vedettes et barques catalanes le long des pontons et des quais."""
    ctx = D.ctx
    faits = {}
    from decor_rue import _loin
    for g, p in ctx.couche("construction_lineaire", True):
        ponton, quai = p.get("nature_detaillee") == "Ponton", p.get("nature") == "Quai" and p.get("nature_detaillee") != "Ponton"
        if not (ponton or quai) or not actif(p):
            continue
        for ln in shapely.get_parts(shapely.force_2d(g).simplify(0.3)):
            C = np.asarray(ln.coords)
            for a, b in zip(C[:-1], C[1:]):
                L = math.hypot(*(b - a))
                if L < 2:
                    continue
                u = (b - a) / L
                v, cap = np.array([u[1], -u[0]]), math.atan2(u[1], u[0])
                if ponton:
                    for i in range(max(1, int(L / 6))):
                        k = max(1, int(L / 6))
                        c = a + (b - a) * (i + 0.5) / k
                        z = eau_en(ctx, *(c + v * 2.5)) or 0.0
                        D.pose("ponton", *c, z + 0.55, cap, L / k)
                for s in np.arange(2.0, L - 1.5, 3.9 if ponton else 5.2):
                    for cote in (-1, 1):
                        c = a + u * s + v * cote * (5.2 if ponton else 5.0)
                        h = ctx.alea(*c, 61)
                        if h.random() > (0.78 if ponton else 0.5) or any(eau_en(ctx, *(c + v * cote * d)) is None for d in (-2.6, 0, 3.4)) or not _loin(faits, *c, 3.3):
                            continue
                        r = h.random()
                        k = "voilier" if r < 0.5 else "vedette" if r < 0.86 else "barque"
                        D.pose(k, *c, eau_en(ctx, *c), math.atan2(v[1], v[0]) + (0 if cote > 0 else math.pi) + h.normal(0, 0.03), h.random())


# anses où les barques catalanes sont encore chez elles : (x, y Lambert 93, rayon, barques au mouillage, barques tirées sur la grève)
ANSES = [(706961, 6158338, 150, 12, 5), (706961, 6158493, 130, 7, 4), (708764, 6157639, 190, 10, 0), (710672, 6153615, 230, 12, 6), (711240, 6153493, 130, 5, 2)]


def barques(D):
    """Barques catalanes au mouillage, tournées par le même vent, et tirées sur la grève à Collioure, Port-Vendres et Banyuls."""
    ctx = D.ctx
    e = getattr(ctx, "eau", None)
    if not isinstance(e, dict) or "masque" not in e:
        return
    from decor_rue import _loin
    m = e["masque"]
    large, terre = ndi.distance_transform_edt(m) * 2, ndi.distance_transform_edt(~m) * 2
    faits = {}
    for ax, ay, rayon, flot, greve in ANSES:
        x0, y0 = ax - ctx.XO, ay - ctx.YO
        if not (-rayon < x0 < ctx.COTE + rayon and -rayon < y0 < ctx.COTE + rayon):
            continue
        h, vent = ctx.alea(x0, y0, 91), 2.2                          # la tramontane vient du nord-ouest
        r, c = np.nonzero((large > 12) & (large < 60) | (terre > 3) & (terre < 8))
        x, y = c * 2 + 1.0 - ctx.MARGE, ctx.COTE + ctx.MARGE - r * 2 - 1.0
        k = h.permutation(np.nonzero(np.hypot(x - x0, y - y0) < rayon)[0])
        reste = [greve, flot]
        for i in k:
            eau = bool(m[r[i], c[i]])
            if not reste[eau] or not ctx.dedans(x[i], y[i]) or (not eau and ctx.sol[int((ctx.COTE - y[i]) // 2), int(x[i] // 2)] != SABLE) or not _loin(faits, x[i], y[i], 15 if eau else 4.2):
                continue
            reste[eau] -= 1
            if eau:
                D.pose("barque", x[i], y[i], float(e["W"][r[i], c[i]]), vent + h.normal(0, 0.12), h.random())
            else:
                D.pose("barque_sable", x[i], y[i], None, _vers_mer(terre, r[i], c[i]) + h.normal(0, 0.1), h.random())
                D.B.occupe(x[i], y[i])


def _vers_mer(terre, r, c):
    """Direction de l'eau la plus proche, d'après la pente de la distance au rivage."""
    a = terre[max(r - 2, 0):r + 3, max(c - 2, 0):c + 3]
    gy, gx = np.gradient(a)
    return math.atan2(gy.mean(), -gx.mean())


def plage(D):
    """Parasols et serviettes sur le sable, à distance de l'eau ; un poste de secours tous les 450 m."""
    ctx = D.ctx
    e = getattr(ctx, "eau", None)
    if not isinstance(e, dict) or "masque" not in e or not (ctx.sol == SABLE).any():
        return
    m = ctx.MARGE // 2
    mer = e["masque"][m:m + ctx.COTE // 2, m:m + ctx.COTE // 2]
    if not mer.any():
        return
    d = ndi.distance_transform_edt(~mer) * 2
    r, c = np.nonzero((ctx.sol == SABLE) & (d > 7) & (d < 34))
    if len(r) < 60:
        return
    rng = np.random.default_rng(ctx.ix * 7919 + ctx.iy)
    n = min(260, len(r) * 4 // 150)
    faits = {}
    from decor_rue import _loin
    if len(r) > 1500:                                               # grande plage surveillée
        loin, milieu = {}, np.nonzero(d[r, c] > 24)[0]
        for i in rng.permutation(milieu)[:80]:
            x, y = c[i] * 2 + 1.0, ctx.COTE - r[i] * 2 - 1.0
            if D.B.libre(x, y, 2, 2.0, 3) and _loin(loin, x, y, 450):
                D.B.occupe(x, y)
                D.pose("poste_secours", x, y, None, _vers_mer(d, r[i], c[i]))
    for i in rng.permutation(len(r))[: n * 3]:
        x, y = c[i] * 2 + rng.uniform(0, 2), ctx.COTE - r[i] * 2 - rng.uniform(0, 2)
        if rng.random() < 0.6 * (0.5 + 0.5 * math.sin((x + ctx.XO) / 60)) + 0.25 and _loin(faits, x, y, 4.5) and D.B.libre(x, y, 1, 0.8, 1):
            D.pose("parasol" if rng.random() < 0.8 else "serviettes", x, y, None, rng.uniform(0, 6.28), rng.random())


def _axe_piste(g, demi=14):
    """Axe de la piste dans une surface qui réunit piste, taxiways et raquettes : la plus longue corde qui tient dans la surface rétrécie de `demi` mètres.
    Renvoie (x, y, cap, longueur, largeur) ou None."""
    h = shapely.force_2d(g).buffer(-demi).simplify(0.5)
    if h.is_empty:
        return None
    o, mieux = h.centroid, None
    for a in np.arange(0, 180, 0.5):
        r = affinity.rotate(h, -a, origin=o)
        x0, y0, x1, y1 = r.bounds
        for corde in shapely.intersection(r, shapely.linestrings([[(x0 - 1, y), (x1 + 1, y)] for y in np.arange(y0 + 1, max(y1, y0 + 2), 4)])):
            for c in shapely.get_parts(corde):
                if mieux is None or c.length > mieux[0].length + 0.5:
                    mieux = (c, a)
    if mieux is None:
        return None
    L, cap = mieux[0].length + 2 * demi, math.radians(mieux[1])
    c = affinity.rotate(mieux[0], mieux[1], origin=o).centroid
    n = np.array([-math.sin(cap), math.cos(cap)])
    P = [np.array([c.x + math.cos(cap) * s, c.y + math.sin(cap) * s]) for s in np.linspace(-0.45, 0.45, 25) * L]
    travers = [t for t in (g.intersection(LineString([p - n * 60, p + n * 60])) for p in P) if not t.is_empty]
    larg = float(np.median([min(t.length, 45.0) for t in travers])) if travers else 30.0
    return c.x, c.y, cap, L * 0.96, larg


def sol_aerodrome(ctx):
    """Bitume sous les pistes et les voies en dur, herbe rase sous les pistes en herbe. La photo y voit de la friche : des buissons y pousseraient.
    Appelé pendant la préparation, avant que Nature ne sème ; `ctx.pistes` écarte les voitures garées."""
    ctx.pistes = []
    for g, p in ctx.couche("piste_d_aerodrome", True):
        if not actif(p) or not g.intersects(ctx.cadre):
            continue
        g = shapely.force_2d(g)
        classe = BITUME if "dur" in (p.get("nature") or "") else HERBE
        ctx.pistes.append(g)
        ctx.peint_sol(g, classe)
        nature = getattr(ctx, "_nature_sol", None)                  # carte de travail de Nature, lue pour semer herbes et buissons
        if nature is not None:
            garde, ctx.sol = ctx.sol, nature
            ctx.peint_sol(g.buffer(2), classe)
            ctx.sol = garde


def aerodrome(D):
    """Marques blanches des pistes en dur et balises de bord de piste."""
    ctx = D.ctx
    for g, p in ctx.couche("piste_d_aerodrome", True):
        for part in shapely.get_parts(shapely.force_2d(g)):
            if "dur" not in (p.get("nature") or "") or not actif(p) or part.area < 5000 or not part.intersects(ctx.cadre):
                continue
            q = _axe_piste(part)
            if not q or q[3] < 300:
                continue
            D.terrains.append(["piste", round(q[0], 2), round(q[1], 2), round(q[2], 5), round(q[3], 2), round(q[4], 2), 0, 0])
            u, v = np.array([math.cos(q[2]), math.sin(q[2])]), np.array([-math.sin(q[2]), math.cos(q[2])])
            for s in np.arange(-q[3] / 2, q[3] / 2 + 1, 60):
                for k in (-1, 1):
                    D.pose("balise_piste", *(np.array(q[:2]) + u * s + v * k * (q[4] / 2 + 1.5)), None, q[2])


ETAPES = [terrains, jeux, cimetieres, electricite, constructions, remontees, ports, barques, plage, aerodrome]
