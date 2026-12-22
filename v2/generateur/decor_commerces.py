"""Commerces et lieux publics : bandeau d'enseigne posé sur la façade (emplacements calculés par Bâtiments quand ils existent), terrasses, pharmacies, tabacs, stations-service."""
import math
import numpy as np
import shapely
from shapely.geometry import Point

CLES = ("shop", "amenity", "tourism", "office", "craft", "leisure", "healthcare")
# lieux qui ont une enseigne ou une plaque sur leur façade
AMENITES = {
    "restaurant", "cafe", "bar", "pub", "fast_food", "ice_cream", "pharmacy", "bank", "post_office", "townhall",
    "school", "kindergarten", "college", "library", "cinema", "theatre", "police", "fire_station", "doctors",
    "dentist", "clinic", "hospital", "veterinary", "driving_school", "community_centre", "marketplace", "nightclub",
    "casino", "music_school", "public_bath", "social_centre", "arts_centre", "car_wash", "car_rental", "fuel",
}
TOURISME = {"hotel", "guest_house", "museum", "gallery", "information", "motel", "hostel"}
# artisans qui reçoivent dans un atelier ou une boutique ; plombiers, peintres et maçons travaillent chez leurs clients, leur maison n'a pas d'enseigne
ARTISANS = {
    "winery", "brewery", "distillery", "pottery", "shoemaker", "photographer", "tailor", "dressmaker",
    "confectionery", "caterer", "jeweller", "watchmaker", "bakery", "glaziery", "upholsterer", "saddler",
    "bookbinder", "key_cutter", "oil_mill", "beekeeper", "sculptor",
}
TERRASSE = {"restaurant", "cafe", "bar", "pub", "fast_food", "ice_cream"}


def genre(t):
    """Genre « clé:valeur » du lieu ; quand OpenStreetMap en donne plusieurs (« bag;clothes »), le premier compte."""
    t = {k: v.split(";")[0].strip() if isinstance(v, str) and k in CLES else v for k, v in t.items()}
    if t.get("shop") and t["shop"] not in ("no", "vacant", "gas"):
        return "shop:" + t["shop"]
    if t.get("amenity") in AMENITES:
        return "amenity:" + t["amenity"]
    if t.get("tourism") in TOURISME:
        return "tourism:" + t["tourism"]
    if t.get("office") in ("estate_agent", "insurance", "notary", "lawyer", "travel_agent"):
        return "office:" + t["office"]
    if t.get("craft") in ARTISANS and t.get("name"):
        return "craft:" + t["craft"]
    if t.get("leisure") in ("fitness_centre", "bowling_alley"):
        return "leisure:" + t["leisure"]
    return None


def commerces(D):
    B, ctx = D.B, D.ctx
    stores = _stores(ctx)
    V = {int(v[6]): v for v in ctx.meta.get("bati", {}).get("vitrines", []) if v[6] >= 0}
    for k, (x, y, t) in enumerate(D.osm):
        g = genre(t)
        if not g or not ctx.dedans(x, y) or t.get("disused") == "yes":
            continue
        nom = (t.get("name") or t.get("brand") or "").strip()[:42]
        if g == "amenity:fuel":
            station(D, x, y, nom or t.get("operator", ""))
            continue
        if not nom and g.split(":")[1] not in ("pharmacy", "tobacco", "townhall", "post_office", "school", "bakery"):
            continue
        v = V.get(k)
        if v:
            px, py, z, cap, l, h = v[:6]
        else:
            f = _facade(B, x, y)
            if not f:
                continue
            (px, py), (nx, ny), L = f
            px, py = px + nx * 0.04, py + ny * 0.04
            z, cap, l, h = ctx.z1(px + nx, py + ny) + 2.95, math.atan2(ny, nx), min(L - 0.5, 5.5), 0.5
            if l < 1.2:
                continue
        px, py, z, cap, l, h = map(float, (px, py, z, cap, l, h))
        if any(math.hypot(px - a[0], py - a[1]) < 0.45 * (l + a[4]) and abs(z - a[2]) < 2 for a in D.commerces):
            l = 0.0                                                 # façade déjà prise (galerie marchande) : le lieu reste connu, sans enseigne
        D.commerces.append([round(px, 2), round(py, 2), round(z, 2), round(cap, 3), round(l, 2), round(h, 2), g, nom, round(x, 1), round(y, 1), int(bool(v) and stores(px, py, z, cap, l, h))])
        if t.get("amenity") in TERRASSE and t.get("outdoor_seating") != "no":
            terrasse(D, float(px), float(py), float(cap), float(l))


def _stores(ctx):
    """Fonction qui dit si Bâtiments a déjà tendu un store sous un bandeau : on cherche l'angle avant du store parmi ses petits volumes."""
    from scipy.spatial import cKDTree
    L = [np.concatenate(t["pos"]).reshape(-1, 3) for t in ctx.acc.get("details", {}).values() if t["pos"]]
    if not L:
        return lambda *a: False
    arbre = cKDTree(np.concatenate(L))

    def deja(px, py, z, cap, l, h):
        c, s, d, demi = math.cos(cap), math.sin(cap), 1.11, l / 2 - 0.1
        coin = (px + c * d - s * demi, py + s * d + c * demi, z - 0.125 * h - 0.45)
        return arbre.query(coin)[0] < 0.15
    return deja


def _facade(B, x, y):
    """Façade tournée vers la rue la plus proche du point : (point, normale, longueur du mur)."""
    q = B.route(x, y, r=45)
    if not q:
        return None
    a = B.lignes[q[0]].interpolate(q[1])
    d = math.hypot(x - a.x, y - a.y)
    if d < 1:
        return None
    m = B.mur(a.x, a.y, (x - a.x) / d, (y - a.y) / d, portee=d + 14)
    return m if m and m[2] > 1.8 else None


def terrasse(D, x, y, cap, l):
    """Tables, chaises et parasols devant la façade, là où il y a la place."""
    B, ctx = D.B, D.ctx
    n, u = np.array([math.cos(cap), math.sin(cap)]), np.array([-math.sin(cap), math.cos(cap)])
    k = 0
    for rang in (1.5, 3.6):
        for s in np.arange(-l / 2 + 0.6, l / 2 + 0.1, 2.15):
            p = np.array([x, y]) + n * rang + u * s
            if B.libre(p[0], p[1], 0.7, 0.8, 1.5) and k < 8:
                B.occupe(p[0], p[1])
                D.pose("terrasse", p[0], p[1], None, cap + (k % 3) * 0.5, k % 2)
                k += 1


def station(D, x, y, nom):
    """Station-service : auvent, pompes et totem, dans l'axe de la route la plus proche."""
    B, ctx = D.B, D.ctx
    q = B.route(x, y, r=60)
    cap = B.cap(q[0], q[1]) if q else 0.0
    n = np.array([math.sin(cap), -math.cos(cap)])
    a = B.lignes[q[0]].interpolate(q[1]) if q else Point(x, y)
    s = 1 if (np.array([x - a.x, y - a.y]) @ n) > 0 else -1
    for d in (0, 4, 8, 12, 16):
        p = np.array([x, y]) + n * s * d
        r = Point(*p).buffer(6.0)
        if not any(B.bati[i].area > 90 and B.bati[i].intersects(r) for i in (B.arbre_b.query(r) if B.arbre_b else [])) and (not q or Point(*p).distance(B.lignes[q[0]]) > 8 + B.R[q[0]]["l"] / 2):
            break
    abri = any(B.bati[i].intersects(Point(*p).buffer(5)) for i in (B.arbre_b.query(Point(*p).buffer(5)) if B.arbre_b else []))
    D.pose("pompes" if abri else "station", p[0], p[1], None, cap, 0)
    tr = getattr(getattr(ctx, "voirie", None), "trottoirs", None)
    for d in (2.6, 3.4, 4.2, 5.0, 5.8, 2.6):                        # totem au bord de la route, derrière le trottoir s'il y en a un
        t = np.array([a.x, a.y]) + n * s * ((B.R[q[0]]["l"] / 2 + d) if q else 8)
        if B.libre(t[0], t[1], 1.2, 0.9) and (tr is None or not shapely.contains_xy(tr, *t)):
            break
    D.commerces.append([round(float(t[0]), 2), round(float(t[1]), 2), round(ctx.z1(*t), 2), round(cap, 3), 1.6, 4.2, "amenity:fuel", nom or "Station-service", round(x, 1), round(y, 1), 1])


def drapeaux(D):
    """Drapeaux et plaques des mairies, devise au-dessus des écoles : entrées repérées par Bâtiments."""
    faits = []
    for x, y, z, cap, g in sorted(D.ctx.meta.get("bati", {}).get("entrees", []), key=lambda e: e[4]):
        if g in (0, 1) and all(math.hypot(x - a, y - b) > 70 for a, b in faits):      # un seul pavois par groupe de bâtiments
            faits.append((x, y))
            D.pose("mairie" if g == 0 else "ecole", x, y, z, cap)


ETAPES = [commerces, drapeaux]
