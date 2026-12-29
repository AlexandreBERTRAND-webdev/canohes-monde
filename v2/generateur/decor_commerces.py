"""Commerces et lieux publics : bandeau d'enseigne posé sur la façade (emplacements calculés par Bâtiments quand ils existent), terrasses, pharmacies, tabacs.
Grands magasins, totems et stations-service viennent de l'inventaire départemental (ctx._magasins, batiments_magasins.py).

Un commerce exporté : [x, y, z, cap, largeur, hauteur, genre, nom, x réel, y réel, store déjà tendu, "fond,lettres" ou "", pose ou ""].
- pose vide : enseigne de rue, un bandeau peint par le jeu dans les couleurs de la marque si on les connaît ;
- pose « toit », « haut », « panneau » ou « bandeau » : lettres en relief de `hauteur` m, posées en z (bas des lettres) ; le panneau de fond est déjà dans le bâtiment.
Totems : D.totems = [[x, y, z, cap, hauteur, largeur, [[nom, fond, lettres], ...], [carburants]], ...].
Stations : D.stations = [[x, y, z, cap, longueur, largeur, hauteur sous auvent, fond, lettres, nom, [[le long, en travers] de chaque îlot de pompes]], ...]."""
import math, re, unicodedata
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


# genre de l'inventaire -> valeur « shop » d'OpenStreetMap, pour les magasins absents des lieux du bloc
SHOP = {"supermarche": "supermarket", "superette": "convenience", "surgeles": "frozen_food", "bricolage": "doityourself", "materiaux": "trade", "jardinerie": "garden_centre", "meubles": "furniture", "electromenager": "electronics",
        "sport": "sports", "bazar": "variety_store", "vetements": "clothes", "boulangerie": "bakery", "auto": "car_repair", "gros": "wholesale"}
CARBURANTS = {"diesel": "Gazole", "e10": "SP95-E10", "octane_95": "SP95", "octane_98": "SP98", "e85": "E85", "lpg": "GPL"}


def _cle(nom):
    return re.sub(r"[^a-z0-9]", "", unicodedata.normalize("NFD", (nom or "").lower()))


def _inventaire(D):
    """Fonction qui retrouve le magasin de l'inventaire d'un lieu OpenStreetMap du bloc, par le nom ou l'enseigne et la distance."""
    from batiments_magasins import fiche
    M = [(m, _cle(m["nom"]), m["f"]["id"]) for m in getattr(D.ctx, "_magasins", [])]
    pris = set()

    def cherche(x, y, nom, marque, station):
        a, b = {_cle(nom), _cle(marque)} - {""}, {fiche(nom)["id"], fiche(marque)["id"]} - {None}
        L = [(math.hypot(m["x"] - x, m["y"] - y), m["rang"], m) for m, c, i in M if m["rang"] not in pris and (m["nature"] == "station") == station and (station or c in a or i in b)]
        d, r, m = min(L, key=lambda q: q[:2], default=(1e9, 0, None))
        if d > (70 if station else 90):
            return None
        pris.add(r)
        return m
    return cherche, pris


def commerces(D):
    from batiments_magasins import fiche, lisible
    B, ctx = D.B, D.ctx
    stores = _stores(ctx)
    V = {int(v[6]): v for v in ctx.meta.get("bati", {}).get("vitrines", []) if v[6] >= 0}
    poses, M = {e[-1]: e for e in getattr(ctx, "_enseignes", [])}, getattr(ctx, "_magasins", [])
    cherche, pris = _inventaire(D)
    ici = {b.p.get("cleabs") for b in getattr(ctx, "_bati", [])}
    D.stations_faites = set()

    def grande(e, g, nom, x, y):
        """Enseigne d'un grand magasin : lettres placées par Bâtiments."""
        D.commerces.append([*e[:6], g, nom or e[9], round(x, 1), round(y, 1), 1, f"{e[7]},{e[8]}", e[6], e[9]])

    # les grands magasins d'abord : leurs façades sont prises
    attente = []
    for k, (x, y, t) in enumerate(D.osm):
        g = genre(t)
        if not g or not ctx.dedans(x, y) or t.get("disused") == "yes":
            continue
        nom = (t.get("name") or t.get("brand") or "").strip()[:42]
        m = cherche(x, y, t.get("name"), t.get("brand"), g == "amenity:fuel")
        if m and m["rang"] in poses:
            grande(poses[m["rang"]], g, nom, x, y)
        else:
            attente.append((k, x, y, t, g, nom, m))
    for r, e in poses.items():
        if r not in pris:
            m = M[r]
            pris.add(r)
            grande(e, "shop:" + SHOP.get(m["genre"], m["genre"]), m["nom"], m["x"], m["y"])
    attente.sort(key=lambda q: -(q[6]["aire"] if q[6] and q[6]["enseigne"] and q[6]["forme"] == "pied" else 0))   # la supérette de marque prend la façade avant ses voisins
    for k, x, y, t, g, nom, m in attente:
        if g == "amenity:fuel":
            if m or not getattr(ctx, "_inventaire", False):         # l'inventaire a toutes les stations du département : ce qu'il n'a pas est un double ou a été refusé sur la photo
                station(D, x, y, nom or t.get("operator", ""), m)
            continue
        if not nom and g.split(":")[1] not in ("pharmacy", "tobacco", "townhall", "post_office", "school", "bakery"):
            continue
        v = V.get(k)
        ailleurs = m and (m["forme"] == "galerie" or m["forme"] in ("boite", "cellule") and m["batiments"] and not ici & set(m["batiments"]))
        if v:
            px, py, z, cap, l, h = v[:6]
        elif m and m["W"] and m["forme"] in ("boite", "cellule") and not ailleurs:      # l'entrée est connue mais aucun mur ne la porte : bandeau simple à sa place
            p = m["A"] + m["T"] * m["W"] / 2 + m["N"] * 0.3
            px, py, cap, l, h = p[0], p[1], math.atan2(m["N"][1], m["N"][0]), min(9.0, 0.7 * m["W"]), 0.8
            z = ctx.z1(*(p + m["N"])) + 3.3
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
        if ailleurs or any(math.hypot(px - a[0], py - a[1]) < 0.45 * (l + a[4]) and abs(z - a[2]) < 2 for a in D.commerces):
            l = 0.0                                                 # façade déjà prise, ou boutique d'une galerie marchande : le lieu reste connu, sans enseigne dehors
        f = m["f"] if m else fiche(nom or t.get("brand", ""))
        fond = f["fond"] or f["accent"] or "#ffffff"
        coul = f"{fond},{lisible(f['lettres'], fond)}" if f["marque"] else ""
        D.commerces.append([round(px, 2), round(py, 2), round(z, 2), round(cap, 3), round(l, 2), round(h, 2), g, nom, round(x, 1), round(y, 1), int(bool(v) and stores(px, py, z, cap, l, h)), coul, ""])
        if t.get("amenity") in TERRASSE and t.get("outdoor_seating") != "no":
            terrasse(D, float(px), float(py), float(cap), float(l))
    for m in M:                                                     # stations de l'inventaire que le bloc n'a pas dans ses lieux
        if m["nature"] == "station" and m["rang"] not in pris and ctx.dedans(*(m.get("canopee") or (m["x"], m["y"]))[:2]):          # l'auvent peut être dans ce bloc et le point de la station dans celui d'à côté
            station(D, m["x"], m["y"], m["nom"], m)


def devant_entree(D, a, b, vu=False):
    """Vrai si le segment a, b passe dans les 9 m devant les portes d'un magasin de l'inventaire, 15 m pour plus de 350 m2 sans jamais traverser la rue, ou sur un parvis (voir _parvis).
    vu : un muret bas relevé au laser au bord de la rue (decor_clotures.degage) : permis au bout du parvis, jamais devant les portes."""
    if D.seuils is None:
        Q = [(m["A"] + m["T"] * m["W"] / 2, m) for m in getattr(D.ctx, "_magasins", []) if m["W"] and m["forme"] in ("boite", "cellule")]
        bande = lambda c, m, e: shapely.Polygon([c + m["T"] * s * min(m["W"], 16) / 2 + m["N"] * d for s, d in ((-1, 0.8), (1, 0.8), (1, e), (-1, e))])
        rue = getattr(getattr(D.ctx, "voirie", None), "trottoirs", None) or shapely.Polygon()                       # une allée de parking n'a pas de trottoir, une rue si
        D.nb_portes = len(Q); D.seuils = shapely.STRtree([bande(c, m, 15 if m["aire"] >= 350 and not bande(c, m, 15).intersects(rue) else 9) for c, m in Q] + _parvis(D))
    g = shapely.LineString([a[:2], b[:2]])
    k = D.seuils.query(g, predicate="intersects")
    return bool(len(k[k < D.nb_portes] if vu else k)) or any(g.distance(Point(t[0], t[1])) < t[5] / 2 + 0.3 for t in D.totems)      # ni au travers d'un totem


def _parvis(D):
    """Ce qui sépare un magasin de plus de 350 m2 ou une station de la rue qui lui fait face, à 45 m (25 m) au plus et sans bâtiment entre les deux : on y entre en voiture, donc ni mur, ni haie supposée, ni portail."""
    B, R = D.B, []
    if B.arbre_c is None:
        return R
    rues = lambda g, d: [B.chaussees[i] for i in B.arbre_c.query(g, predicate="dwithin", distance=d) if (r := B.R[i])["niv"] == 0 and r["n"] in (0, 1, 4) and (r.get("nom") or r["imp"] <= 4)]      # ni allée de parking, ni chemin
    batis = lambda g: [B.bati[i] for i in (B.arbre_b.query(g, predicate="intersects") if B.arbre_b else [])]
    for m in getattr(D.ctx, "_magasins", []):
        if m["nature"] == "station":
            x, y, cap, l, larg, _ = m.get("canopee") or (m["x"], m["y"], 0.0, 12.0, 12.0, 0.0)
            g = _emprise(np.array([x, y]), cap, l + 2, larg + 2)
            R.append(g)
            for k, c in enumerate(sorted(rues(g, 25), key=g.distance)):                   # la rue la plus proche, et celle du coin si rien ne l'en sépare
                h = shapely.convex_hull(shapely.union_all([g, c.intersection(g.buffer(g.distance(c) + 3))]))
                if k == 0 or not any(b.intersection(h.difference(g)).area > 4 for b in batis(h)):
                    R.append(h)
        elif m["W"] and m["forme"] in ("boite", "cellule") and m["aire"] >= 350:
            c, l = m["A"] + m["T"] * m["W"] / 2, min(m["W"], 60) / 2
            boite = lambda a, b, e: shapely.Polygon([c + m["T"] * s + m["N"] * d for s, d in ((a, 0.8), (b, 0.8), (b, e), (a, e))])
            q = boite(-l, l, 45)
            C = shapely.union_all([k.intersection(q) for k in rues(q, 0)] or [shapely.Polygon()])
            if C.is_empty:
                continue
            pres = batis(q); shapely.prepare(C); T = np.linspace(-l, l, max(3, 2 * int(l / 2) + 1)); e = (T[1] - T[0]) / 2          # par tranches de 2 m : la rue passe souvent de biais
            rayon = shapely.linestrings([[c + m["T"] * t + m["N"] * d for d in (0.8, 45)] for t in T])
            d = 0.8 + shapely.distance(shapely.points([c + m["T"] * t + m["N"] * 0.8 for t in T]), shapely.intersection(rayon, C))
            if np.isnan(d).all():
                continue
            d = np.where(np.isnan(d), np.nanmin(d), d); milieu = len(T) // 2
            bouche = [any(b.intersection(boite(t - e, t + e, max(k, 1.0))).area > 0.5 for b in pres) for t, k in zip(T, d)]
            for sens in (range(milieu, len(T)), range(milieu - 1, -1, -1)):              # du milieu de la façade vers les bords, jusqu'au premier bâtiment
                for k in sens:
                    if bouche[k] or bouche[milieu]:
                        break
                    if d[k] > 2:
                        R.append(boite(T[k] - e, T[k] + e, d[k]))
    return R


def degage(D):
    """Portails et piliers posés sur un parvis de magasin ou de station : retirés, comme les clôtures (voir decor.Decor.cloture)."""
    n = 0
    for k in ("portail", "piliers", "portillon"):
        P = [D.o[k][i:i + 5] for i in range(0, len(D.o.get(k, [])), 5)]
        G = [p for p in P if not devant_entree(D, (p[0] - 0.5, p[1]), (p[0] + 0.5, p[1]))]
        if len(G) < len(P):
            n += len(P) - len(G)
            D.o[k] = [v for p in G for v in p]
            if not G:
                del D.o[k]
    if n:
        D.ctx.journal("magasins :", n, "portails retirés devant un magasin ou une station")


def devant_porte(D, x, y):
    """Vrai si une voiture garée en (x, y) bouche les portes d'un magasin : moins de 4 m devant, sur 8 m de large au plus."""
    if not hasattr(D, "portes"):
        D.portes = [(m["A"] + m["T"] * m["W"] / 2, m["T"], m["N"], min(m["W"], 8) / 2) for m in getattr(D.ctx, "_magasins", []) if m["W"] and m["forme"] in ("boite", "cellule") and m["aire"] >= 350]
    return any(abs(x - c[0]) + abs(y - c[1]) < 12 and abs((x - c[0]) * t[0] + (y - c[1]) * t[1]) < w and -1 < (x - c[0]) * n[0] + (y - c[1]) * n[1] < 4 for c, t, n, w in D.portes)


def ouvert(D, R):
    """Parking photographié un jour de fermeture (moins d'une place sur quatre prise à moins de 70 m devant une grande enseigne) : on le remplit au quart, au plus près des portes. R : rangées [(origine, u, v, [[signe, teinte]])], rendues."""
    P = [(o + u * (k + 0.5) + v * 0.5, c) for o, u, v, S in R for k, c in enumerate(S) if c[0] in ".o"]
    if len(P) < 8:
        return R
    X = np.array([p for p, _ in P])
    for m in getattr(D.ctx, "_magasins", []):
        if not m["W"] or m["forme"] not in ("boite", "cellule") or m["aire"] < 350 or not m["enseigne"]:
            continue
        d = X - (m["A"] + m["T"] * m["W"] / 2); r = np.hypot(*d.T); k = np.flatnonzero((r < 70) & (d @ m["N"] > 0)); pris = sum(P[i][1][0] == "o" for i in k); n = math.ceil(len(k) / 4) - pris
        if len(k) >= 8 and n > 0:
            h = D.ctx.alea(*X[k[0]], 23)
            for i in sorted((i for i in k if P[i][1][0] == "."), key=lambda i: r[i] * h.uniform(0.5, 1.5))[:n]:
                P[i][1][:] = ["o", 7]
    return R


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


def station(D, x, y, nom, m=None):
    """Station-service : auvent aux couleurs de l'enseigne à la place relevée, sinon dans l'axe de la route la plus proche ; pompes dessous. Le totem est posé par `totems`."""
    from batiments_magasins import fiche, lisible
    B, ctx = D.B, D.ctx
    f = fiche(nom, "station", m and m.get("enseigne"))
    fond, lettres = (f["fond"] or f["accent"], f["lettres"]) if f["marque"] else ("#e9ebec", "#2f3438")
    lettres = lisible(lettres, fond, teinte=False)
    q = B.route(x, y, r=60)
    if m and m.get("canopee"):
        px, py, cap, l, larg, h = m["canopee"]
        p = np.array([px, py])
    else:
        cap = B.cap(q[0], q[1]) if q else 0.0
        n = np.array([math.sin(cap), -math.cos(cap)])
        a = B.lignes[q[0]].interpolate(q[1]) if q else Point(x, y)
        s = 1 if (np.array([x - a.x, y - a.y]) @ n) > 0 else -1
        for d in (0, 4, 8, 12, 16):
            p = np.array([x, y]) + n * s * d
            r = Point(*p).buffer(6.0)
            if not any(B.bati[i].area > 90 and B.bati[i].intersects(r) for i in (B.arbre_b.query(r) if B.arbre_b else [])) and (not q or Point(*p).distance(B.lignes[q[0]]) > 8 + B.R[q[0]]["l"] / 2):
                break
        l, larg, h = 13.0, 8.5, 4.7
        if any(B.bati[i].intersects(Point(*p).buffer(5)) for i in (B.arbre_b.query(Point(*p).buffer(5)) if B.arbre_b else [])):
            h = 0.0                                                 # un bâtiment est déjà là : les pompes seules, sans auvent
    if not ctx.dedans(*p):
        return
    z, ilots, creux = _assises(D, p, cap, l, larg, _pompes(D, p, cap, l, larg, h))
    D.stations.append([round(float(p[0]), 2), round(float(p[1]), 2), z, round(float(cap), 3), round(float(l), 1), round(float(larg), 1), round(float(h), 1), fond, lettres, f["nom"] if f["marque"] else (nom or "Station-service")[:24], ilots, creux])
    if m:
        D.stations_faites.add(m["rang"])
    else:
        D.totems_seuls.append((x, y, cap, f, nom))
    # le lieu, pour la fiche affichée au joueur ; son enseigne est sur l'auvent
    D.commerces.append([round(float(p[0]), 2), round(float(p[1]), 2), round(ctx.z1(*p), 2), round(float(cap), 3), 0.0, 4.2, "amenity:fuel", nom or "Station-service", round(x, 1), round(y, 1), 1, "", ""])


def _assises(D, p, cap, l, larg, I):
    """Altitude de la station, îlots de pompes et hauteur dont ses poteaux descendent sous cette altitude. En pente douce, chaque îlot est posé sur le point le plus haut de son sol avec un socle jusqu'au plus bas :
    [le long, en travers, écart à l'altitude de la station, hauteur du socle]. Au-delà de 80 cm de pente, toute la station est sur une dalle au niveau de la rue, soutenue côté aval."""
    u, v, z0 = np.array([math.cos(cap), math.sin(cap)]), np.array([-math.sin(cap), math.cos(cap)]), D.ctx.z1(*p)
    sol = lambda a, b, da, db: D.ctx.z([p + u * (a + i * da) + v * (b + j * db) for i in (-1, 0, 1) for j in (-1, 0, 1)])
    S, tout = [sol(a, b, 0.65, 2.6) for a, b in I], sol(0, 0, l / 2, larg / 2)
    creux = z0 - float(tout.min())
    if I and np.ptp(tout) > 0.8 and creux > 0.4:
        q = D.B.route(*p, r=60)
        a = np.array(D.B.lignes[q[0]].interpolate(q[1]).coords[0][:2]) - p if q else p * 0
        rue = D.ctx.z1(*(p + u * np.clip(a @ u, -l / 2, l / 2) + v * np.clip(a @ v, -larg / 2, larg / 2)))
        z = max(z0, rue, *(float(s.max()) for s in S))
        return round(z, 2), [list(q) for q in I], round(z - float(tout.min()), 2)
    R = []
    for (a, b), z in zip(I, S):
        haut, bas = float(z.max()) - z0, float(np.ptp(z))
        R.append([a, b, round(haut, 2), round(bas, 2)] if abs(haut) > 0.08 or bas > 0.12 else [a, b])
    return round(z0, 2), R, round(min(0.8, max(0.0, creux)), 2)


def _pompes(D, p, cap, l, larg, h):
    """Îlots de pompes sous l'auvent, dans son repère [[le long, en travers], ...] : une ou deux rangées, glissées ensemble pour qu'aucune ne soit sur une voie ni dans un bâtiment ; celle qui n'a pas de place n'est pas posée."""
    L = l if h else 12.0
    n, rangs = max(1, min(6, round(L / 7))), (-larg / 4, larg / 4) if larg > 15 else (0.0,)
    u, v = np.array([math.cos(cap), math.sin(cap)]), np.array([-math.sin(cap), math.cos(cap)])
    mieux = []
    for dv in (0, 1, -1, 2, -2, 3, -3) if larg > 7 or not h else (0, 1, -1):
        for du in (0, 1.2, -1.2, 2.4, -2.4):
            I = [((i + 0.5) / n * L - L / 2 + du, d + dv) for d in rangs for i in range(n)]
            I = [(a, b) for a, b in I if (lambda q: not shapely.intersects(_voies(D.ctx), q) and not _dans_bati(D.B, q))(_emprise(p + u * a + v * b, cap, 1.3, 3.2))]
            if len(I) == n * len(rangs):
                return [[round(a, 1), round(b, 1)] for a, b in I]
            mieux = max(mieux, I, key=len)
    return [[round(a, 1), round(b, 1)] for a, b in mieux]


def totems(D):
    """Totems à l'entrée des parkings : un seul mât pour les magasins qui partagent la même entrée, les noms l'un sous l'autre."""
    from batiments_magasins import bilan, lisible
    B, ctx = D.B, D.ctx
    G = []
    for m in sorted(getattr(ctx, "_magasins", []), key=lambda m: -m["aire"]):
        f = m["f"]
        gaz = m["nature"] == "station"
        if not (m.get("acces") or m.get("totem")) or not (gaz or f["totem"] or f["marque"] and m["aire"] > 600) or m["forme"] in ("pied", "galerie") or m["nature"] == "drive":
            continue
        t = m.get("totem")
        a = [*t[:2], t[2] if t[2] is not None else _cap_rue(B, t, m["acces"])] if t else m["acces"]
        g = next((g for g in G if math.hypot(g["a"][0] - a[0], g["a"][1] - a[1]) < 28), None)
        if g is None:
            g = dict(a=a, vrai=bool(t), L=[], gaz=[], but=np.array([m["x"], m["y"]]))
            G.append(g)
        if not gaz and f["nom"] not in [q["nom"] for q in g["L"]] and len(g["L"]) < 6:
            g["L"].append(f)
        elif gaz:
            g["gaz"] = g["gaz"] or [CARBURANTS[c] for c in CARBURANTS if c in m["carburants"]]
            if not any(q["nom"] == f["nom"] for q in g["L"]):
                g["L"].append(f)
    n = 0
    for g in G:
        x, y, cap = g["a"]
        f = g["L"][0]
        t = f["totem"] or dict(h=5, l=1.6, fond=f["fond"] or f["accent"], lettres=f["lettres"])
        h, l = float(t["h"]) + 0.5 * (len(g["L"]) - 1), float(t["l"]) + (0.4 if len(g["L"]) > 1 else 0)
        p = _pres(D, x, y, cap, l) if g["vrai"] else None               # relevé par OpenStreetMap : à sa place, au mètre près
        p = _place(D, x, y, cap, g["but"], l) if p is None else p
        if p is None or not ctx.dedans(*p):
            continue
        B.occupe(*p)
        n += 1
        noms = [[q["nom"], (q["totem"] or {}).get("fond") or q["fond"] or q["accent"] or "#ffffff", (q["totem"] or {}).get("lettres") or q["lettres"]] for q in g["L"]]
        noms = [[n_, fo, lisible(le, fo)] for n_, fo, le in noms]
        D.totems.append([round(float(p[0]), 2), round(float(p[1]), 2), round(ctx.z1(*p), 2), round(float(cap), 3), h, l, noms, g["gaz"][:5]])
    for x, y, cap, f, nom in D.totems_seuls:                        # station absente de l'inventaire : totem au bord de la route
        q = B.route(x, y, r=60)
        a = B.lignes[q[0]].interpolate(q[1]) if q else Point(x, y)
        p = _place(D, a.x, a.y, cap, np.array([x, y]), 1.6)
        if p is not None and ctx.dedans(*p):
            D.totems.append([round(float(p[0]), 2), round(float(p[1]), 2), round(ctx.z1(*p), 2), round(float(cap), 3), 4.5, 1.6, [[f["nom"] or nom or "Station-service", f["fond"] or "#e9ebec", f["lettres"]]], []])
            n += 1
    if n:
        ctx.journal("totems :", n, "; stations :", len(D.stations))
    bilan(ctx)


def _cap_rue(B, t, acces):
    """Cap de la rue la plus proche d'un totem dont la direction n'est pas relevée : il fait face aux voitures qui passent."""
    q = B.route(t[0], t[1], r=30)
    return float(B.cap(q[0], q[1])) if q else acces[2] if acces else 0.0


def _voies(ctx):
    """Tout ce qui se roule, au niveau du sol ou sur un pont : ni totem ni pompe dessus ou dessous."""
    if not hasattr(ctx, "_voies_magasins"):
        vo = getattr(ctx, "voirie", None)
        ctx._voies_magasins = shapely.union_all([g for n, g in vo.E.items() if n >= 0 and not g.is_empty] + [vo.E0]) if vo is not None else shapely.Polygon()
        shapely.prepare(ctx._voies_magasins)
    return ctx._voies_magasins


def _emprise(p, cap, long_, larg):
    """Rectangle centré en p : `long_` m dans la direction cap, `larg` m en travers."""
    u, n = np.array([math.cos(cap), math.sin(cap)]) * long_ / 2, np.array([-math.sin(cap), math.cos(cap)]) * larg / 2
    return shapely.Polygon([p - u - n, p + u - n, p + u + n, p - u + n])


def _dans_bati(B, g, marge=0.0):
    return B.arbre_b is not None and any(B.bati[i].distance(g) <= marge for i in B.arbre_b.query(g.buffer(marge)))


def _libre(D, q):
    """Vrai si l'emprise q d'un totem n'est ni à moins de 50 cm d'une chaussée, ni sous un pont, ni contre un bâtiment ou sous l'auvent d'une station."""
    if not hasattr(D, "murs_voisins"):                              # maison à cheval sur le bord : elle appartient au bloc voisin
        D.murs_voisins = shapely.STRtree([shapely.force_2d(g) for g, _ in D.ctx.couche("batiment") if not D.ctx.dedans(g.centroid.x, g.centroid.y)])
    return not shapely.dwithin(_voies(D.ctx), q, 0.5) and not _dans_bati(D.B, q, 0.3) and not len(D.murs_voisins.query(q, predicate="dwithin", distance=0.3)) and not any(a.distance(q) < 0.3 for a in _auvents(D))


def _auvents(D):
    """Auvents des stations, celles des blocs voisins comprises."""
    if not hasattr(D, "auvents"):
        D.auvents = [_emprise(np.array(c[:2]), c[2], c[3], c[4]) for m in getattr(D.ctx, "_magasins", []) if (c := m.get("canopee")) and c[5]]
    return D.auvents


def _pres(D, x, y, cap, l):
    """Place d'un totem relevé : la sienne, sinon la plus proche à moins de 7 m qui n'est ni sur une chaussée, ni sous un pont, ni dans un bâtiment."""
    for r in (0, 0.6, 1.2, 1.8, 2.5, 3.5, 4.5, 5.5, 7.0):
        for k in range(1 if r == 0 else 16):
            p = np.array([x + r * math.cos(k * math.pi / 8), y + r * math.sin(k * math.pi / 8)])
            q = _emprise(p, cap, 0.5, l)
            if D.ctx.dedans(*p) and _libre(D, q):
                return p
    return None


def _place(D, x, y, cap, but, l):
    """Place libre pour un totem près de l'accès (x, y) : du côté du magasin, hors chaussée, trottoir, places de parking et bâtiments. Le panneau fait face à la rue : sa largeur est en travers du cap."""
    B, ctx = D.B, D.ctx
    u, n = np.array([math.cos(cap), math.sin(cap)]), np.array([-math.sin(cap), math.cos(cap)])
    if (but - [x, y]) @ n < 0:
        n = -n
    vo, pk = getattr(ctx, "voirie", None), getattr(ctx, "parkings_union", None)
    trot = getattr(vo, "trottoirs", None)
    mieux = None
    for d in (4.5, 5.5, 6.5, 8.0, 10.0, 3.6, 12.0, 15.0):
        for s in (6, -6, 8, -8, 11, -11, 15, -15, 4.5, -4.5, 20, -20):
            p = np.array([x, y]) + n * d + u * s
            q = _emprise(p, cap, 0.5, l)
            if not all(ctx.dedans(*b) and B.libre(b[0], b[1], 0.8, 0.8, 1.6) for b in (p - n * l / 2, p, p + n * l / 2)) or not _libre(D, q):
                continue
            if trot is not None and shapely.dwithin(trot, q, 0.1):
                continue
            if pk is None or not shapely.dwithin(pk, q, 0.3):
                return p
            mieux = p if mieux is None else mieux                   # à défaut, un coin de parking
    return mieux


def drapeaux(D):
    """Drapeaux et plaques des mairies, devise au-dessus des écoles : entrées repérées par Bâtiments."""
    faits = []
    for x, y, z, cap, g in sorted(D.ctx.meta.get("bati", {}).get("entrees", []), key=lambda e: e[4]):
        if g in (0, 1) and all(math.hypot(x - a, y - b) > 70 for a, b in faits):      # un seul pavois par groupe de bâtiments
            faits.append((x, y))
            D.pose("mairie" if g == 0 else "ecole", x, y, z, cap)


ETAPES = [commerces, totems, drapeaux]
