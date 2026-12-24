"""Mobilier des rues : lampadaires, feux tricolores, arrêts de bus, bancs, poubelles, voitures garées."""
import math
import numpy as np
import roulable
import shapely
from shapely.geometry import Point, Polygon, box
from shapely import affinity
from scipy import ndimage as ndi

BITUME = 10                                                        # nature de sol « bitume » (domaine Nature)


def _loin(faits, x, y, r):
    """Vrai si rien n'est déjà posé à moins de r mètres ; retient le point."""
    c, k = (int(x // 20), int(y // 20)), int(r // 20) + 1
    for i in range(c[0] - k, c[0] + k + 1):
        for j in range(c[1] - k, c[1] + k + 1):
            if any(math.hypot(a - x, b - y) < r for a, b in faits.get((i, j), ())):
                return False
    faits.setdefault(c, []).append((x, y))
    return True


def lampadaires(D):
    """Un lampadaire tous les 24 à 31 m là où l'on habite, des deux côtés sur les larges avenues ; lanterne au mur dans les ruelles.
    Une route de campagne reste dans le noir, même si le relevé la dit en agglomération."""
    B, ctx, faits = D.B, D.ctx, {}
    for x, y, t in D.osm:                                           # ceux qui sont relevés passent d'abord
        if t.get("highway") == "street_lamp" and ctx.dedans(x, y) and _loin(faits, x, y, 8):
            q = B.route(x, y, r=16)
            cap = _vers_route(B, q, x, y)
            if B.libre(x, y, 0.05, 0.0, 0.5):
                D.pose(_modele(B, B.R[q[0]] if q else None, x, y), x, y, None, cap); B.occupe(x, y)
    for i, r in enumerate(B.R):
        ln = B.lignes[i]
        if not r["urb"] or r["niv"] != 0 or r["n"] > 1 or ln.length < 18:
            continue
        avenue = r["imp"] <= 3 or r["l"] > 8.5
        pas = 31.0 if avenue else 27.0
        n = max(1, int(ln.length / pas))
        cote0 = int(ctx.alea(*B.P[i][0, :2], 7).integers(2))
        for k in range(n):
            s = (k + 0.5) * ln.length / n
            c, a = B.cap(i, s), ln.interpolate(s)
            if not ctx.dedans(a.x, a.y) or not B.habite(a.x, a.y):
                continue
            for cote in ((cote0, 1 - cote0) if r["l"] > 9.5 else (cote0,)):
                _lampe(D, B, faits, i, r, a, c, cote)


def _modele(B, r, x, y):
    """Mât d'avenue (8 m) sur les grands axes, lanterne de style dans les vieux centres serrés, mât simple (5 m) ailleurs."""
    if r and (r["imp"] <= 3 or r["l"] > 8.5):
        return "lamp_av"
    return "lamp_rue" if B.habite(x, y, 32, 11) else "lamp_lot"


def _vers_route(B, q, x, y):
    """Direction du point (x, y) vers l'axe de la route q."""
    if not q:
        return 0.0
    p = B.lignes[q[0]].interpolate(q[1])
    return math.atan2(p.y - y, p.x - x)


def _lampe(D, B, faits, i, r, a, c, cote):
    n = np.array([math.sin(c), -math.cos(c)]) * (1 if cote == 0 else -1)
    m = B.mur(a.x, a.y, *n, portee=r["l"] / 2 + 1.7)
    if m and abs(m[1] @ n) > 0.8:                                   # maison tout au bord : lanterne sur la façade
        p = m[0]
        if D.ctx.dedans(*p) and _loin(faits, *p, 19):
            D.pose("lamp_mur", *p, B.zroute(i, B.lignes[i].project(Point(*p))) + 4.3, math.atan2(m[1][1], m[1][0]))
        return
    q = B.au_bord(a.x, a.y, c, cote, (0.45, 0.6, 0.35, 0.9, 1.3), (0, 3, -3, 6), voisin=1.3)
    if q and _loin(faits, q[0], q[1], 19):
        B.occupe(q[0], q[1])
        D.pose(_modele(B, r, q[0], q[1]), q[0], q[1], None, q[3] + (math.pi / 2 if cote == 0 else -math.pi / 2))


def feux(D):
    """Feux tricolores : à droite, au droit de la ligne d'arrêt, sur chaque rue qui arrive au carrefour. Rappel au-dessus de la voie sur les avenues."""
    B, ctx = D.B, D.ctx
    F = [(x, y) for x, y, t in D.osm if t.get("highway") == "traffic_signals"]
    pp = [c["p"] for c in getattr(ctx, "passages", [])]
    faits = {}
    for i, r in enumerate(B.R):
        ln = B.lignes[i]
        if r["niv"] != 0 or r["n"] > 1 or r["l"] < 4.5 or r["imp"] > 5 or ln.length < 15:
            continue
        for fin in (False, True):
            if r["s"] == (1 if not fin else -1):
                continue
            e = ln.interpolate(ln.length if fin else 0)
            if not any(math.hypot(x - e.x, y - e.y) < 12 for x, y in F):
                continue
            d = 3.0 + r["l"] * 0.3
            for q in pp:                                            # derrière le passage piéton s'il y en a un
                s = ln.project(Point(*q))
                k = ln.length - s if fin else s
                if ln.distance(Point(*q)) < 1.5 and k < 14:
                    d = max(d, k + 3.4)
            s = ln.length - d if fin else d
            c, a = B.cap(i, s) + (0 if fin else math.pi), ln.interpolate(s)
            q = B.au_bord(a.x, a.y, c, 0, (0.5, 0.7, 0.35, 1.0), (0, -1, 0.8, -2, -3.5, -5), voisin=0.9)
            if q and _loin(faits, q[0], q[1], 5):
                B.occupe(q[0], q[1])
                D.pose("feu", q[0], q[1], None, q[3], r["l"] / 2 if r["imp"] <= 3 and r["l"] >= 8 else 0)


# type OSM -> (objet, face à la rue, distance mini à la chaussée)
OBJETS = {("amenity", "bench"): ("banc", True), ("amenity", "waste_basket"): ("corbeille", True), ("amenity", "recycling"): ("colonnes", True), ("amenity", "waste_disposal"): ("bacs", True),
          ("amenity", "bicycle_parking"): ("arceaux", True), ("emergency", "fire_hydrant"): ("hydrant", True), ("amenity", "post_box"): ("boite_poste", True), ("amenity", "drinking_water"): ("borne_eau", True),
          ("amenity", "fountain"): ("fontaine", False), ("leisure", "picnic_table"): ("table_pique", False), ("barrier", "bollard"): ("potelet", False), ("barrier", "cycle_barrier"): ("chicane", False),
          ("amenity", "charging_station"): ("borne_recharge", True), ("tourism", "artwork"): ("sculpture", True), ("historic", "memorial"): ("stele", True), ("historic", "monument"): ("stele", True),
          ("amenity", "toilets"): ("sanisette", True), ("barrier", "lift_gate"): ("barriere", False), ("man_made", "flagpole"): ("mat_drapeau", False), ("historic", "wayside_cross"): ("croix", True),
          ("amenity", "public_bookcase"): ("boite_livres", True), ("man_made", "street_cabinet"): ("armoire", True), ("amenity", "bbq"): ("barbecue", False), ("leisure", "outdoor_seating"): ("table_pique", False),
          ("man_made", "monitoring_station"): ("armoire", True), ("amenity", "vending_machine"): ("armoire", True), ("amenity", "parcel_locker"): ("armoire", True), ("tourism", "information"): ("panneau_info", True)}


def objets_releves(D):
    """Mobilier relevé un par un dans OpenStreetMap, tourné vers la rue, écarté de la chaussée et des murs si besoin."""
    B, ctx = D.B, D.ctx
    for x, y, t in D.osm:
        if not ctx.dedans(x, y):
            continue
        o = next((OBJETS[k] for k in t.items() if k in OBJETS), None)
        if not o or t.get("indoor") == "yes" or t.get("location") == "indoor":
            continue
        if t.get("artwork_type") in ("mural", "graffiti", "mosaic", "painting", "relief", "azulejo", "street_art"):
            continue                                                # peint ou collé sur un mur : rien à poser par terre
        p = 0.0
        if o[0] == "sculpture":
            p = 3.0 if t.get("artwork_type") in ("statue", "bust") else float(int(ctx.alea(x, y, 8).integers(3)))
        q = B.route(x, y, r=18)
        cap = _vers_route(B, q, x, y)
        d = t.get("direction", "")
        if d.replace(".", "").isdigit():
            cap = math.pi / 2 - math.radians(float(d))
        n = np.array([math.cos(cap), math.sin(cap)])
        for k in (0, 0.7, -0.7, 1.4, -1.4, 2.2, -2.2, 3.2, 4.5):    # vers l'extérieur de la rue d'abord
            m = np.array([x, y]) - n * k
            if B.libre(m[0], m[1], 0.35, 0.5, 0.9):
                B.occupe(m[0], m[1])
                D.pose(o[0], m[0], m[1], None, cap, p)
                break


def arrets(D):
    """Abribus là où l'arrêt en a un (ou, sans information, un arrêt de ville sur deux)."""
    B, ctx = D.B, D.ctx
    for x, y, t in D.osm:
        if t.get("highway") != "bus_stop" or not ctx.dedans(x, y) or t.get("shelter") == "no":
            continue
        q = B.route(x, y, r=14)
        if not q:
            continue
        i, s, _ = q
        c, a = B.cap(i, s), B.lignes[i].interpolate(s)
        droite = (x - a.x) * math.sin(c) - (y - a.y) * math.cos(c) > 0
        if t.get("shelter") != "yes" and (not B.R[i]["urb"] or ctx.alea(x, y, 3).random() > 0.5):
            continue
        p = B.au_bord(x, y, c, 0 if droite else 1, (1.7, 2.1, 1.45, 2.6), (3, 5, 0, -3, 7), voisin=2.0)
        if p and all(B.libre(p[0] + math.cos(c) * k, p[1] + math.sin(c) * k, 0.4, 0.75, 1.0) for k in (-1.6, 1.6)):
            B.occupe(p[0], p[1])
            D.pose("abribus", p[0], p[1], None, p[3] + (math.pi / 2 if droite else -math.pi / 2))


def bacs_de_rue(D):
    """Bacs de collecte devant les maisons, un groupe tous les 130 m environ dans les rues d'habitation."""
    B, ctx, faits = D.B, D.ctx, {}
    for i, r in enumerate(B.R):
        ln = B.lignes[i]
        if not r["urb"] or r["niv"] != 0 or r["n"] != 0 or r["imp"] < 5 or ln.length < 40:
            continue
        for k in range(int(ln.length // 130) + 1):
            s = (k + 0.35) * min(130, ln.length)
            if s > ln.length - 6:
                break
            a = ln.interpolate(s)
            q = B.au_bord(a.x, a.y, B.cap(i, s), int(ctx.alea(a.x, a.y, 5).integers(2)), (0.75, 1.0, 1.3), (0, 4, -4), voisin=1.4)
            if q and _loin(faits, q[0], q[1], 70):
                B.occupe(q[0], q[1])
                D.pose("bacs", q[0], q[1], None, _vers_route(B, (q[5], q[6]), q[0], q[1]))


# ---------------------------------------------------------------- voitures garées

def garees_en_rue(D):
    """Dans les places peintes par le domaine Routes : à droite des rues à sens unique assez larges, des deux côtés des très larges."""
    B, ctx = D.B, D.ctx
    tr = getattr(getattr(ctx, "voirie", None), "trottoirs", None)
    pp = np.array([c["p"] for c in getattr(ctx, "passages", [])]).reshape(-1, 2)
    for i, r in enumerate(B.R):
        if r["n"] != 0 or not r["urb"] or r["niv"] != 0 or r["imp"] < 4:
            continue
        cotes = [0 if r["s"] > 0 else 1] if r["s"] and 6.3 <= r["l"] <= 8.0 and (r.get("vo") or 1) <= 1 else [0, 1] if not r["s"] and r["l"] >= 10.4 else []
        ln = B.lignes[i]
        for k in range(int((ln.length - 18) / 5.2) if cotes else 0):
            s = 9 + (k + 0.5) * 5.2
            a, c = ln.interpolate(s), B.cap(i, s)
            if len(pp) and np.hypot(*(pp - [a.x, a.y]).T).min() < 9:
                continue
            for cote in cotes:
                n = np.array([math.sin(c), -math.cos(c)]) * (1 if cote == 0 else -1)
                p = np.array([a.x, a.y]) + n * (r["l"] / 2 - 0.95)
                bord = np.array([a.x, a.y]) + n * (r["l"] / 2 + 0.5)
                h = ctx.alea(*p, 11)
                if h.random() < 0.68 and (tr is None or shapely.contains_xy(tr, *bord)):
                    _gare(D, p[0], p[1], B.zroute(i, s), c + (0 if cote == 0 else math.pi), h, 1)


def _gare(D, x, y, z, cap, h, large=2):
    """Retient une voiture et marque son emprise dans les obstacles (`large` pixels de 1 m)."""
    ctx = D.ctx
    if not ctx.dedans(x, y) or roulable.sur_axe(ctx, [[x + math.cos(cap) * u, y + math.sin(cap) * u] for u in (-2.2, -1.1, 0, 1.1, 2.2)], 0.9).any():
        return                                                  # jamais au milieu d'une rue étroite
    D.voitures += [x, y, z, cap, float(h.random())]
    n = np.array([math.sin(cap), -math.cos(cap)])
    for u in np.arange(-1.7, 1.8, 0.85):
        for v in ((0.0,) if large == 1 else (-0.5, 0.5)):
            q = np.array([x + math.cos(cap) * u, y + math.sin(cap) * u]) + n * v
            if ctx.dedans(*q):
                ctx.occ[int(ctx.COTE - 1 - q[1] // 1), int(q[0])] = True


def parkings(D):
    """Rangées de voitures dans les parkings : surface de bitume, hors chaussée et bâtiments, autour des parkings relevés."""
    B, ctx = D.B, D.ctx
    m = np.repeat(np.repeat(ctx.sol == BITUME, 2, 0), 2, 1) & ~ctx.occ
    if B.chaussees:
        m &= ~ctx.plateau([c.buffer(1.2) for c, r in zip(B.chaussees, B.R) if r["niv"] == 0 and r["n"] < 2])
    if B.bati:
        m &= ~ctx.plateau([g.buffer(2.0) for g in B.bati])
    if getattr(ctx, "pistes", None):
        m &= ~ctx.plateau([g.buffer(6.0) for g in ctx.pistes])
    m = ndi.binary_opening(m, iterations=2)
    lab, n = ndi.label(m)
    P = [(x, y) for x, y, t in D.osm if t.get("amenity") in ("parking", "parking_space")]
    zones = []
    for g, p in ctx.couche("equipement_de_transport", True):
        if p.get("nature") == "Parking" and "souterrain" not in str(p.get("nature_detaillee")):
            zones.append(g.buffer(4 if g.area > 60 else 25))
    zones += [Point(x, y).buffer(22) for x, y in P]
    if not zones or not n:
        return
    ids = np.unique(lab[ctx.plateau(zones) & m])
    boites = ndi.find_objects(lab)
    for k in ids[ids > 0][:60]:
        sl = boites[k - 1]
        masque = lab[sl] == k
        if masque.sum() < 140:
            continue
        _rangees(D, masque, sl[1].start, ctx.COTE - sl[0].start)


def _rangees(D, m, x0, y1):
    """Remplit un parking : allées de 6 m, places de 2,5 x 5 m de chaque côté, 6 sur 10 occupées."""
    ctx = D.ctx
    r, c = np.nonzero(m)
    X = np.column_stack([x0 + c + 0.5, y1 - r - 0.5])
    g = shapely.minimum_rotated_rectangle(shapely.MultiPoint(X))
    if g.geom_type != "Polygon":
        return
    C = np.asarray(g.exterior.coords)[:4]
    e = np.diff(np.vstack([C, C[:1]]), axis=0)
    L = np.hypot(*e.T)
    u = e[int(L.argmax())] / L.max()                                # le long des rangées
    v = np.array([-u[1], u[0]])
    o = X.mean(0)
    S, T = (X - o) @ u, (X - o) @ v
    dans = lambda p: 0 <= int(y1 - p[1]) < m.shape[0] and 0 <= int(p[0] - x0) < m.shape[1] and m[int(y1 - p[1]), int(p[0] - x0)]
    t = T.min() + 2.6
    cap, rang = math.atan2(v[1], v[0]), 0
    while t < T.max() - 2.0:
        for s in np.arange(S.min() + 1.4, S.max() - 1.2, 2.55):
            p = o + u * s + v * t
            coins = [p + u * a + v * b for a in (-1.0, 1.0) for b in (-2.2, 0, 2.2)]
            if all(dans(q) for q in coins):
                h = ctx.alea(*p, 13)
                if h.random() < 0.58 and not (round(s / 2.55) % 9 == 0):
                    _gare(D, p[0], p[1], ctx.z1(*p), cap + (math.pi if (rang + (h.random() < 0.25)) % 2 else 0) + h.normal(0, 0.02), h)
        t += 5.3 if rang % 2 else 11.2
        rang += 1


ETAPES = [feux, arrets, objets_releves, lampadaires, garees_en_rue, parkings, bacs_de_rue]
