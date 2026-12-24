"""Vie de la rue : ce que les commerçants et les habitants sortent devant chez eux, deux-roues, affiches, marchés.
Presque tout se tient là où il y a des boutiques ou de vieilles rues serrées ; une route de lotissement n'en reçoit pas."""
import math
import numpy as np
from decor_rue import _loin

PRIMEUR = {"greengrocer", "supermarket", "convenience", "farm", "deli", "organic", "general"}
PRESSE = {"tobacco", "newsagent", "kiosk", "books", "stationery", "gift", "variety_store", "e-cigarette"}
BAIN = {"beach", "gift", "toys", "sports", "fishing", "swimming_pool", "watersports", "scuba_diving", "variety_store"}
TABLE = {"restaurant", "cafe", "bar", "pub", "fast_food", "ice_cream"}
SOBRES = {"bank", "townhall", "school", "kindergarten", "college", "hospital", "clinic", "doctors", "police", "fire_station", "library", "fuel", "car_wash", "notary", "lawyer"}
# rayon des présentoirs et des étals : il faut un trottoir assez large
LARGES = {"cagettes": 0.75, "presentoir": 0.45, "bouees": 0.6, "jardiniere": 0.6, "scooter": 0.9}
LITTORAL = 700000                                                  # à l'est de cette abscisse Lambert, les boutiques vendent des bouées


def sort(D, genre, x, y, cap, p=0.0, mur=0.2, voisin=0.8):
    """Pose un objet au pied d'une façade s'il y tient."""
    B = D.B
    r = LARGES.get(genre, 0.3)
    n = np.array([math.cos(cap), math.sin(cap)])
    if not B.contre_mur(x, y, mur, voisin) or B.sur_enrobe(*(np.array([x, y]) + n * r), 0.25):
        return False
    B.occupe(x, y)
    return D.pose(genre, x, y, None, cap, p)


def etalage(g, h, mer):
    """Ce qu'un commerce sort devant sa vitrine : liste de (genre, paramètre), du plus visible au plus discret."""
    v = g.split(":")[1]
    if v in SOBRES:
        return []
    if v == "florist" or v == "garden_centre":
        return [("jardiniere", 0), ("pot", 0), ("pot", 2), ("pot", 0), ("pot", 1), ("pot", 0)]
    if v in PRIMEUR:
        return [("cagettes", 0), ("cagettes", 0), ("chevalet", 0)]
    if v in BAIN and mer:
        return [("bouees", 0), ("presentoir", 0), ("bouees", 0)]
    if v in PRESSE:
        return [("presentoir", 0), ("chevalet", 0), ("presentoir", 0)]
    if v in TABLE:
        return [("chevalet", 0), ("jardiniere", 0), ("jardiniere", 0)]
    if v == "bakery":
        return [("chevalet", 0), ("pot", 1)]
    if v in ("hotel", "guest_house", "hairdresser", "beauty", "optician"):
        return [("pot", 2), ("pot", 2)]
    k = h.random()
    return [("chevalet", 0)] if k < 0.35 else [("pot", 1), ("pot", 1)] if k < 0.6 else [("pot", 0)] if k < 0.75 else []


def devantures(D):
    """Étalages, chevalets, pots et jardinières de part et d'autre de chaque vitrine."""
    ctx = D.ctx
    mer = ctx.XO >= LITTORAL
    for c in D.commerces:
        x, y, _, cap, l, _, g = c[:7]
        if l < 1.6 or g == "amenity:fuel" or c[12:] and c[12]:       # pas de pots de fleurs devant une grande surface
            continue
        n, u = np.array([math.cos(cap), math.sin(cap)]), np.array([-math.sin(cap), math.cos(cap)])
        for i, (genre, p) in enumerate(etalage(g, ctx.alea(x, y, 71), mer)):
            s = (l / 2 - 0.35 - 0.62 * (i // 2)) * (1 if i % 2 else -1)
            for d in ((0.55, 0.8) if genre != "chevalet" else (1.3, 0.9, 1.8)):
                q = np.array([x, y]) + n * d + u * s
                if sort(D, genre, *q, cap, p):
                    break


def au_pied_des_murs(D):
    """Pots, jardinières, vélos et scooters dans les vieilles rues : là où les façades bordent la chaussée des deux côtés."""
    B, ctx = D.B, D.ctx
    for i, r in enumerate(B.R):
        ln = B.lignes[i]
        if not r["urb"] or r["niv"] != 0 or r["n"] > 1 or r["imp"] < 4 or ln.length < 16:
            continue
        for s in np.arange(6.0, ln.length - 5, 9.0):
            a = ln.interpolate(s)
            h = ctx.alea(a.x, a.y, 73)
            if h.random() > 0.62 or not ctx.dedans(a.x, a.y):
                continue
            c = B.cap(i, s)
            n = np.array([math.sin(c), -math.cos(c)]) * (1 if h.random() < 0.5 else -1)
            m = B.mur(a.x, a.y, *n, portee=r["l"] / 2 + 3.2)
            if not m or abs(m[1] @ n) < 0.85 or m[2] < 3 or not B.habite(a.x, a.y, 30, 6):
                continue
            face, k = math.atan2(m[1][1], m[1][0]), h.random()
            if k < 0.62:                                            # le plus souvent, deux ou trois pots ensemble
                u = np.array([-m[1][1], m[1][0]])
                for j in range(1 + int(h.integers(3))):
                    q = m[0] + m[1] * 0.42 + u * 0.62 * j
                    sort(D, "jardiniere" if j == 0 and k < 0.14 else "pot", *q, face, float(int(h.choice([0, 0, 0, 1, 2]))), voisin=0.55)
            elif k < 0.84:
                sort(D, "velo", *(m[0] + m[1] * 0.42), face + math.pi / 2, 0)
            else:
                sort(D, "scooter", *(m[0] + m[1] * 0.6), face + math.pi / 2, 0)


def deux_roues(D):
    """Rangées de scooters près des groupes de commerces."""
    B, ctx, faits = D.B, D.ctx, {}
    for c in D.commerces:
        x, y, _, cap, _, _, g = c[:7]
        if g.split(":")[1] in SOBRES or ctx.alea(x, y, 79).random() > 0.4 or not _loin(faits, x, y, 38):
            continue
        q = B.route(x, y, r=16)
        if not q:
            continue
        i, s, _ = q
        a, k = B.lignes[i].interpolate(s), B.cap(i, s)
        cote = 0 if (x - a.x) * math.sin(k) - (y - a.y) * math.cos(k) > 0 else 1
        p = B.au_bord(a.x, a.y, k, cote, (0.95, 1.2), (4, -4, 7, -7), voisin=1.2)
        if not p:
            continue
        for j in range(2 + int(ctx.alea(x, y, 81).integers(3))):
            t = np.array(p[:2]) + np.array([math.cos(k), math.sin(k)]) * 0.85 * j
            if B.libre(*t, 0.6, 0.5, 0.75):
                B.occupe(*t)
                D.pose("scooter", *t, None, p[3] + (1 if cote == 0 else -1) * math.pi / 2 + 0.25, 0)


def affichage(D):
    """Caissons d'affiches sur les avenues commerçantes, colonnes d'affiches relevées et sur les grandes places."""
    B, ctx, faits = D.B, D.ctx, {}
    for x, y, t in D.osm:
        k = {"column": "morris", "poster_box": "sucette", "totem": "sucette"}.get(t.get("advertising"))
        if k and ctx.dedans(x, y) and t.get("highway") != "bus_stop" and B.libre(x, y, 0.4, 0.6, 1.2) and _loin(faits, x, y, 60):
            q = B.route(x, y, r=16)
            B.occupe(x, y)
            D.pose(k, x, y, None, B.cap(q[0], q[1]) if q else 0.0)
    P = np.array([c[:2] for c in D.commerces]).reshape(-1, 2)
    if len(P) < 6:
        return
    for i, r in enumerate(B.R):
        ln = B.lignes[i]
        if not r["urb"] or r["niv"] != 0 or r["n"] > 0 or r["imp"] > 3 or r["l"] < 6 or ln.length < 40:
            continue
        for s in np.arange(22.0, ln.length - 12, 60.0):
            a, c = ln.interpolate(s), B.cap(i, s)
            if (np.hypot(P[:, 0] - a.x, P[:, 1] - a.y) < 90).sum() < 3:
                continue
            q = B.au_bord(a.x, a.y, c, int(ctx.alea(a.x, a.y, 83).integers(2)), (1.0, 1.3, 1.7), (0, 4, -4), voisin=2.0)
            if q and _loin(faits, q[0], q[1], 190):
                B.occupe(q[0], q[1])
                D.pose("sucette", q[0], q[1], None, q[3])


def marches(D):
    """Étals des marchés : rangées face à face autour du point relevé, le long de la rue la plus proche."""
    B, ctx = D.B, D.ctx
    for x, y, t in D.osm:
        if t.get("amenity") != "marketplace" or not ctx.dedans(x, y) or t.get("indoor") == "yes" or t.get("building"):
            continue
        q = B.route(x, y, r=60)
        c = B.cap(q[0], q[1]) if q else 0.0
        u, v = np.array([math.cos(c), math.sin(c)]), np.array([-math.sin(c), math.cos(c)])
        places = [(abs(a) + abs(b) * 1.2, a, b) for a in np.arange(-19.2, 20, 3.2) for b in (-10.4, -4.8, -2.4, 3.2, 5.6, 11.2)]
        faits = 0
        for _, a, b in sorted(places):
            p = np.array([x, y]) + u * a + v * b
            if faits < 16 and B.libre(*p, 1.3, 1.4, 2.2) and all(B.libre(*(p + u * e), 1.0, 0.6, 1.0) for e in (-1.2, 1.2)):
                B.occupe(*p)
                D.pose("etal", *p, None, c + math.pi / 2 * (1 if round(b * 10) in (-104, -24, 56) else -1), float(ctx.alea(*p, 87).random()))
                faits += 1


ETAPES = [marches, devantures, deux_roues, au_pied_des_murs, affichage]
