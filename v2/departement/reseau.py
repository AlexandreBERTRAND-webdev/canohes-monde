"""Réseau routier du département pour la conduite automatique. Usage : python v2/departement/reseau.py <communs> <sortie>
Écrit <sortie>/reseau.bin (conteneur gzip de v2/generateur/export.py), lu par v2/jeu/src/conduite/reseau.js.

Contenu (tableaux rangés par colonnes, en écarts successifs pour bien se compresser) :
- noeuds : x, y en décimètres Lambert-93 (écarts), z en demi-mètres (écarts).
  Clé d'un noeud = x, y arrondis au mètre, comme les champs a et b de meta.routes ;
- aretes : noeud de départ (écart avec l'arête précédente), noeud d'arrivée (écart avec le départ), points intermédiaires au pas de 20 cm,
  vitesse limite, vitesse praticable, importance, nature, sens, largeur, voies, niveau, drapeaux, nom, numéro, direction ;
- interdits : couples (arête d'entrée, arête de sortie) ; signaux : feux, stops, cédez-le-passage, passages piétons ; villes ;
  rails (Train jaune et TER de la côte).
Noms et numéros : Base adresse nationale et BD TOPO, complétés par OpenStreetMap là où l'IGN n'en donne pas."""
import json, math, os, re, sys, time
import numpy as np
from shapely import STRtree
from shapely.geometry import LineString, Point, shape

ICI = os.path.dirname(os.path.abspath(__file__))
RACINE = os.path.dirname(os.path.dirname(ICI))
sys.path.insert(0, os.path.join(RACINE, "v2", "generateur"))
import export  # noqa: E402

PAS_PT = 0.2                                                   # pas des points intermédiaires, en m
TOL = 0.14                                                     # simplification du tracé, en m (écart total visé : 0,3 m)
NATURE = {"Route à 1 chaussée": 0, "Route à 2 chaussées": 1, "Type autoroutier": 2, "Bretelle": 3, "Rond-point": 4, "Route empierrée": 5}
SENS = {"Sens direct": 1, "Sens inverse": -1}
VITESSE_OSM = {"walk": 10, "FR:walk": 10, "FR:urban": 50, "FR:rural": 80, "FR:zone30": 30, "FR:motorway": 130, "FR:zone20": 20}
SIGNAL = {"traffic_signals": 0, "stop": 1, "give_way": 2, "mini_roundabout": 3, "crossing": 5}
# drapeaux d'une arête
URBAIN, PEAGE, HORS_BOUCLE, ENTREE_VILLE, RAIDE, GARE = 1, 2, 4, 8, 16, 32     # GARE : passage d'une gare de péage
SEPARE = 0.8                                                   # largeur gardée entre deux chaussées de sens contraires, en m
PENTE_MAX, BASE_PENTE = 0.28, 20.0                             # au-delà de 28 % sur 20 m, une rue est dite raide : le pilote l'évite
COTE = 2000


def lis(communs, nom):
    f = os.path.join(communs, nom)
    if not os.path.exists(f):
        return []
    d = json.load(open(f))
    return d["features"] if isinstance(d, dict) else d


def altitudes(c):
    """Remplace les altitudes inconnues de la BD TOPO (-1000) par celles des points voisins."""
    bon = c[:, 2] > -50
    if not bon.all():
        c = c.copy()
        c[:, 2] = np.interp(np.arange(len(c)), np.flatnonzero(bon), c[bon, 2]) if bon.any() else np.nan
    return c


def cle(x, y):
    """Même arrondi que les champs a et b de meta.routes (v2/generateur/routes.py)."""
    return round(x), round(y)


# ---- lecture des tronçons ----
def carrossable(p):
    """Ouvert à toutes les voitures : ni privé, ni réservé aux riverains, aux bus ou aux secours, ni en projet.
    Les tronçons « fictifs » de la BD TOPO traversent les gares de péage : sans eux, l'autoroute A9 serait coupée du reste du réseau."""
    return (p.get("nature") in NATURE and p.get("etat_de_l_objet") == "En service" and not p.get("prive")
            and p.get("acces_vehicule_leger") in ("Libre", "A péage") and not p.get("reserve_aux_bus") and not p.get("periode_de_fermeture"))


def tronçons(communs):
    """Liste de (cleabs, points (n, 3), propriétés), sans doublon, seulement dans les blocs du jeu."""
    blocs = set(json.load(open(os.path.join(RACINE, "dept", "zones.json")))["blocs"])
    vus, res, rejets = set(), [], {"doublon": 0, "acces": 0, "hors carte": 0}
    for o in lis(communs, "troncons.geojson"):
        p = o["properties"]
        if p["cleabs"] in vus:
            rejets["doublon"] += 1
            continue
        vus.add(p["cleabs"])
        if not carrossable(p):
            rejets["acces"] += 1
            continue
        g = shape(o["geometry"])
        for ln in getattr(g, "geoms", [g]):
            c = np.asarray(ln.coords, float)
            if c.shape[1] < 3:
                c = np.column_stack([c, np.zeros(len(c))])
            if any(f"{int(x // COTE)}_{int(y // COTE)}" not in blocs for x, y, _ in c):
                rejets["hors carte"] += 1
                continue
            res.append((p["cleabs"], altitudes(c), p))
    print("tronçons gardés :", len(res), "; écartés :", rejets, flush=True)
    return res


# ---- OpenStreetMap : vitesses, directions ----
def nombre(t):
    t = (t or "").split(";")[0].strip()
    return VITESSE_OSM.get(t) or (int(t) if t.isdigit() and 5 <= int(t) <= 130 else 0)


class Osm:
    """Rues OpenStreetMap, pour retrouver celle qui suit un tronçon IGN (à moins de 14 m et dans la même direction)."""

    def __init__(self, communs):
        from pyproj import Transformer
        rues = lis(communs, "osm_routes.json")
        self.lignes, self.tags = [], []
        T = Transformer.from_crs(4326, 2154, always_xy=True)
        for t, pts in rues:
            if len(pts) < 2:
                continue
            x, y = T.transform([q[0] for q in pts], [q[1] for q in pts])
            self.lignes.append(LineString(np.column_stack([x, y])))
            self.tags.append(t)
        self.arbre = STRtree(self.lignes) if self.lignes else None

    def cherche(self, c):
        """Étiquettes de la rue OSM la plus proche du milieu du tronçon c, et vrai si elle est tracée dans le même sens."""
        if self.arbre is None:
            return {}, True
        l = LineString(c[:, :2])
        m, a, b = l.interpolate(0.5, normalized=True), l.interpolate(0.4, normalized=True), l.interpolate(0.6, normalized=True)
        cap = math.atan2(b.y - a.y, b.x - a.x)
        meilleur, best = None, 14.0
        for k in self.arbre.query(m.buffer(14)):
            r = self.lignes[k]
            s = r.project(m)
            d = r.interpolate(s).distance(m)
            if d >= best:
                continue
            u, v = r.interpolate(max(0, s - 3)), r.interpolate(s + 3)
            e = math.cos(math.atan2(v.y - u.y, v.x - u.x) - cap)
            if abs(e) > 0.88:
                meilleur, best = (self.tags[k], e > 0), d
        return meilleur or ({}, True)


def gare_peage(p):
    return bool(p.get("fictif")) and p.get("acces_vehicule_leger") == "A péage"


def vitesses(p, t, long=0.0):
    """(vitesse limite, vitesse praticable) en km/h : panneau connu d'OSM, sinon règle générale du code de la route."""
    n, urb, imp = NATURE[p["nature"]], bool(p.get("urbain")), int(p.get("importance") or 5)
    moy = int(p.get("vitesse_moyenne_vl") or 0)
    lim = nombre(t.get("maxspeed"))
    if not lim:
        if n == 2: lim = 130 if p.get("acces_vehicule_leger") == "A péage" else 110
        elif n == 3: lim = 50 if urb else 70
        elif n == 5: lim = 30
        elif n == 4: lim = 50
        elif urb: lim = 50 if imp <= 4 else 30
        elif n == 1: lim = 90
        else: lim = 80
    if gare_peage(p):
        lim = 30 if long < 200 else 50                         # on ralentit pour passer entre les cabines
    prat = {2: lim, 1: lim, 3: 50, 4: 30, 5: 20}.get(n) or min(lim, max(20, moy or 40))
    return lim, min(lim, prat)


def largeur(p, n, sens):
    """Largeur de chaussée telle que le générateur de blocs la dessine (mêmes règles que Voie._largeur de v2/generateur/routes_reseau.py)."""
    w, vo = float(p.get("largeur_de_chaussee") or 0), int(p.get("nombre_de_voies") or 0)
    if n == 5: return max(2.8, min(w, 4.0)) if w else 3.2
    if n == 2: return max(w, 3.5 * min(3, max(vo, 1)) + 4.0)   # bande d'arrêt d'urgence de 3 m à droite, 1 m à gauche
    if sens and vo >= 2: return max(w, 3.3 * vo)
    # route départementale ou nationale de campagne : 4 m à une voie, 5,2 ou 5,6 m là où l'on se croise (la BD TOPO arrondit souvent à 4 m)
    dep = n == 0 and (p.get("cpx_numero") or "")[:1] in ("D", "N") and bool(p.get("cpx_numero")) and not p.get("urbain")
    if sens or vo == 1: return max(w, 4.0 if dep else 3.6 if sens else 3.2)
    if dep: return max(w, 5.6 if int(p.get("importance") or 5) <= 3 else 5.2)
    return max(w or 4.5, 3.6)


# Gares de péage où le générateur pose des cabines : milieu, direction, écart latéral de la première voie libre, pas et nombre de voies
# (relevés sur la carte d'obstacles du bloc 344_3087).
CABINES = [(688431.1, 6174133.4, -1.604, -14.5, 5.686, 7)]


def entre_les_cabines(c):
    """Tracé d'un passage de péage, décalé en douceur pour passer au milieu d'une voie libre et non dans une cabine."""
    for x, y, ang, prem, pas, nb in CABINES:
        T, N = np.array([math.cos(ang), math.sin(ang)]), np.array([-math.sin(ang), math.cos(ang)])
        l = LineString(c[:, :2]); L = l.length
        if l.distance(Point(x, y)) > 30:
            continue
        s = np.unique(np.concatenate([[0, L], np.arange(0, L, 4.0), [l.project(Point(*q[:2])) for q in c]]))
        q = np.array([l.interpolate(d).coords[0] for d in s]); z = np.interp(s, np.r_[0, np.cumsum(np.hypot(*np.diff(c[:, :2], axis=0).T))], c[:, 2])
        t, lat = (q - [x, y]) @ T, (q - [x, y]) @ N
        ici = lat[np.abs(t).argmin()]
        voie = prem + pas * np.clip(round((ici - prem) / pas), 0, nb - 1)
        f = np.clip((40 - np.abs(t)) / 26, 0, 1); f = f * f * (3 - 2 * f)    # plein décalage à moins de 14 m des cabines, aucun au-delà de 40 m
        f[[0, -1]] = 0                                         # les noeuds ne bougent pas
        c = np.column_stack([q + N * ((voie - ici) * f)[:, None], z])
    return c


def resserre(C, lignes):
    """Deux chaussées de sens contraires dont les largeurs de la BD TOPO se chevauchent (A9, D66...) : le générateur les rétrécit pour laisser la place
    du séparateur (Reseau._separe de v2/generateur/routes_reseau.py). Même règle ici, avec une largeur par tronçon : la plus courante sur sa longueur."""
    from scipy.spatial import cKDTree
    P, T, Q = [], [], []
    for e, (_a, _b, _k, c, _p, L) in enumerate(lignes):
        if C["sens"][e] == 1 or C["nat"][e] > 2 or L < 6:
            continue
        l = LineString(c[:, :2]); s = np.arange(2.0, L - 1.0, 4.0)
        q = np.array([l.interpolate(d).coords[0] for d in s]); v = np.array([l.interpolate(min(L, d + 1.0)).coords[0] for d in s]) - q
        P.append(q); T.append(v / (np.hypot(*v.T)[:, None] + 1e-9) * (1 if C["sens"][e] == 2 else -1)); Q.append(np.full(len(s), e))
    if not P:
        return
    P, T, Q = np.concatenate(P), np.concatenate(T), np.concatenate(Q)
    hw = C["larg"][Q] / 20.0
    i, j = cKDTree(P).query_pairs(2 * hw.max() + SEPARE, output_type="ndarray").T
    i, j = np.r_[i, j], np.r_[j, i]
    ok = (Q[i] != Q[j]) & ((T[i] * T[j]).sum(1) < -0.93) & (C["niv"][Q[i]] == C["niv"][Q[j]])
    i, j = i[ok], j[ok]
    u = P[j] - P[i]; lat = np.abs(u[:, 1] * T[i, 0] - u[:, 0] * T[i, 1]); lon = np.abs((u * T[i]).sum(1))
    lim = (lat - SEPARE) * hw[i] / (hw[i] + hw[j])
    ok = (lon < 2.6) & (lat < hw[i] + hw[j] + SEPARE) & (lim > np.where(C["nat"][Q[i]] == 2, 0.55, 0.72) * hw[i])
    cible = hw.copy(); np.minimum.at(cible, i[ok], lim[ok])
    n = 0
    for e in np.unique(Q[cible < hw - 0.05]):
        w = round(20 * float(np.median(cible[Q == e]))) if (Q == e).any() else 0
        if 0 < w < C["larg"][e]:
            C["larg"][e] = w; n += 1
    print(f"chaussées resserrées autour de leur séparateur : {n}")


def raide(c):
    """Vrai si le tronçon monte à plus de PENTE_MAX sur une vingtaine de mètres : ruelle en escalier ou calade, pas une rue où l'on roule."""
    s = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(c[:, :2], axis=0).T))])
    if s[-1] < 8 or not np.isfinite(c[:, 2]).all():
        return False
    base = min(BASE_PENTE, s[-1])
    t = np.append(np.arange(0, s[-1] - base, 5.0), s[-1] - base)
    return bool(np.abs(np.interp(t + base, s, c[:, 2]) - np.interp(t, s, c[:, 2])).max() / base > PENTE_MAX)


# ---- noms de rue et numéros de route ----
ABREGES = {"R": "Rue", "AV": "Avenue", "BD": "Boulevard", "CHE": "Chemin", "RTE": "Route", "PL": "Place", "IMP": "Impasse", "ALL": "Allée",
           "SQ": "Square", "QU": "Quai", "PAS": "Passage", "CRS": "Cours", "LOT": "Lotissement", "TRA": "Traverse", "RPT": "Rond-point",
           "VOIE": "Voie", "PROM": "Promenade", "ESP": "Esplanade", "RES": "Résidence", "MTE": "Montée", "SEN": "Sentier", "VC": "Voie communale"}
PETITS = {"DE", "DU", "DES", "LA", "LE", "LES", "ET", "A", "AU", "AUX", "EN", "SUR", "SOUS", "D", "L"}


def beau_nom(v):
    """« AV DE LA GARE » devient « Avenue de la Gare » ; un nom déjà en minuscules n'est pas touché."""
    v = (v or "").strip()
    if not v or v != v.upper():
        return v
    mots = v.split()
    res = [ABREGES.get(mots[0], mots[0].capitalize())]
    for m in mots[1:]:
        res.append(m.lower() if m in PETITS else re.sub(r"[^\W\d_]+", lambda k: k.group().capitalize(), m))
    return re.sub(r"\b([dl]) (?=\w)", r"\1'", " ".join(res))


def nom_rue(p, t):
    """Nom de la rue : adresse, sinon nom collaboratif de l'IGN, sinon OpenStreetMap ; vide si personne ne le connaît."""
    v = p.get("nom_voie_ban_droite") or p.get("nom_voie_ban_gauche") or p.get("nom_collaboratif_droite") or p.get("nom_collaboratif_gauche")
    return beau_nom(v or t.get("name"))


def numero(p, t):
    """« D900 », « N116 », « A9 » : numéro de la BD TOPO, sinon la référence d'OpenStreetMap."""
    v = (p.get("cpx_numero") or (t.get("ref") or "").split(";")[0]).replace(" ", "")
    return v if re.fullmatch(r"[ADNMC]\d+\w*", v) else (p.get("cpx_numero") or "")


# ---- composantes ----
def composante_forte(nn, de, vers):
    """Masque des noeuds de la plus grande composante fortement connexe."""
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    m = coo_matrix((np.ones(len(de), np.int8), (de, vers)), shape=(nn, nn)).tocsr()
    _, lab = connected_components(m, directed=True, connection="strong")
    return lab == np.bincount(lab).argmax()


# ---- rails ----
def rails(communs):
    """Le Train jaune (Villefranche, Latour-de-Carol) et la ligne de la côte (Perpignan, Cerbère), en points x, y, z tous les 20 m environ."""
    import heapq
    G = {}
    for o in lis(communs, "troncon_de_voie_ferree.geojson"):
        p = o["properties"]
        if p["nature"] != "Voie ferrée principale" or p.get("etat_de_l_objet") != "En service":
            continue
        g = shape(o["geometry"])
        for ln in getattr(g, "geoms", [g]):
            c = altitudes(np.asarray(ln.coords, float))
            pont = str(p.get("position_par_rapport_au_sol") or "0")
            jaune = (p.get("cpx_toponyme") or "").startswith("Train Jaune")
            a, b = cle(*c[0, :2]), cle(*c[-1, :2])
            G.setdefault(a, []).append((b, c, ln.length, jaune, pont))
            G.setdefault(b, []).append((a, c[::-1], ln.length, jaune, pont))
    if not G:
        return []

    def chemin(dep, arr, jaune):
        N = [k for k in G if any(e[3] for e in G[k]) == jaune or not jaune]
        proche = lambda q: min(N, key=lambda k: math.hypot(k[0] - q[0], k[1] - q[1]))
        A, B = proche(dep), proche(arr)
        D, T, vu = {A: 0.0}, [(0.0, A)], {}
        while T:
            d, n = heapq.heappop(T)
            if n == B:
                break
            if d > D[n]:
                continue
            for m, c, L, j, pont in G[n]:
                k = d + L * (1 if j == jaune else 6)
                if k < D.get(m, 1e18):
                    D[m] = k
                    vu[m] = (n, c, pont)
                    heapq.heappush(T, (k, m))
        if B not in D:
            return None
        P, pts, niv = B, [], []
        while P != A:
            n, c, pont = vu[P]
            pts.append(c); niv.append(pont)
            P = n
        pts, niv = pts[::-1], niv[::-1]
        c = np.concatenate([q if k == 0 else q[1:] for k, q in enumerate(pts)])
        f = np.concatenate([np.full(len(q) - (k > 0), 0 if v == "0" else 1 if not v.startswith("-") else -1) for k, (q, v) in enumerate(zip(pts, niv))])
        s = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(c[:, :2], axis=0).T))])
        t = np.linspace(0, s[-1], int(s[-1] / 20) + 1)
        c = np.column_stack([c[:, :2], np.interp(s, s[np.isfinite(c[:, 2])], c[np.isfinite(c[:, 2]), 2])])
        P = np.column_stack([np.interp(t, s, c[:, k]) for k in range(3)])
        return P, f[np.clip(np.searchsorted(s, t), 0, len(f) - 1)]

    res = []
    for nom, dep, arr, jaune in (("Train jaune", (648250, 6165750), (612300, 6151400), True), ("TER", (689600, 6177100), (712300, 6148600), False)):
        r = chemin(dep, arr, jaune)
        if r is None:
            print("ligne ferroviaire introuvable :", nom, file=sys.stderr)
            continue
        P, f = r
        print(f"ligne {nom} : {len(P) * 0.02:.1f} km, altitude {P[:, 2].min():.0f} à {P[:, 2].max():.0f} m")
        res.append(dict(nom=nom, p=np.round(P * 10).astype("<i4").ravel(), niv=f.astype("i1")))
    return res


# ---- villes, pour « direction Thuir » et la promenade ----
GRANDES = {
    "Perpignan", "Canet-en-Roussillon", "Saint-Cyprien", "Argelès-sur-Mer", "Rivesaltes", "Thuir", "Elne", "Céret", "Prades",
    "Ille-sur-Têt", "Le Boulou", "Collioure", "Port-Vendres", "Banyuls-sur-Mer", "Cerbère", "Le Perthus", "Font-Romeu-Odeillo-Via",
    "Mont-Louis", "Bourg-Madame", "Saillagouse", "Amélie-les-Bains-Palalda", "Arles-sur-Tech", "Prats-de-Mollo-la-Preste", "Le Barcarès",
    "Saint-Paul-de-Fenouillet", "Estagel", "Villefranche-de-Conflent", "Millas",
}


def communes(communs):
    """[nom, x, y, 1 si grande ville] pour chaque commune du département, à l'emplacement de sa mairie."""
    vus = {}
    for o in lis(communs, "zone_d_activite_ou_d_interet.geojson"):
        p = o["properties"]
        t, i = p.get("toponyme") or "", p.get("insee_commune") or ""
        if p.get("nature") != "Mairie" or not i.startswith("66") or not t.startswith("Mairie ") or i in vus:
            continue
        for deb, art in (("Mairie de la ", "La "), ("Mairie de ", ""), ("Mairie d'", ""), ("Mairie du ", "Le "), ("Mairie des ", "Les ")):
            if t.startswith(deb):
                c = shape(o["geometry"]).centroid
                nom = art + t[len(deb):]
                vus[i] = [nom, int(c.x), int(c.y), int(nom in GRANDES)]
                break
    absentes = GRANDES - {v[0] for v in vus.values()}
    if absentes:
        print("grandes villes sans mairie trouvée :", sorted(absentes), file=sys.stderr)
    return sorted(vus.values())


# ---- noms ----
class Table:
    def __init__(self):
        self.t, self.k = [""], {"": 0}

    def __call__(self, v):
        v = (v or "").strip()
        if v not in self.k:
            self.k[v] = len(self.t)
            self.t.append(v)
        return self.k[v]


def zig(a):
    """Écarts signés en entiers positifs (0, -1, 1, -2, ... devient 0, 1, 2, 3, ...)."""
    a = np.asarray(a, np.int64)
    return np.where(a >= 0, 2 * a, -2 * a - 1)


def plans(a):
    """Entiers positifs en deux plans d'octets (bas, haut) avec débordement sur un troisième : se compresse mieux que des u32."""
    a = np.asarray(a, np.int64)
    assert a.min(initial=0) >= 0 and a.max(initial=0) < 1 << 24, (a.min(), a.max())
    r = dict(b=(a & 255).astype("u1"), h=((a >> 8) & 255).astype("u1"))
    if a.max(initial=0) >= 65536:
        r["t"] = (a >> 16).astype("u1")
    return r


def morton(x, y):
    """Ordre en Z : deux noeuds voisins sur la carte sont voisins dans le fichier."""
    def ecarte(v):
        v = v.astype(np.uint64) & np.uint64(0xFFFF)
        for d, m in ((8, 0x00FF00FF), (4, 0x0F0F0F0F), (2, 0x33333333), (1, 0x55555555)):
            v = (v | (v << np.uint64(d))) & np.uint64(m)
        return v
    return ecarte(((x - x.min()) // 16).astype(np.int64)) | (ecarte(((y - y.min()) // 16).astype(np.int64)) << np.uint64(1))


def construit(communs, sortie):
    t0 = time.time()
    tr, osm = tronçons(communs), Osm(communs)
    # noeuds
    num, X, Y, Z = {}, [], [], []
    for _, c, _p in tr:
        for q in (c[0], c[-1]):
            k = cle(q[0], q[1])
            if k not in num:
                num[k] = len(X)
                X.append(q[0]); Y.append(q[1]); Z.append(q[2])
    X, Y, Z = map(np.array, (X, Y, Z))
    if not np.isfinite(Z).all():                               # noeuds sans altitude connue : celle du noeud connu le plus proche
        from scipy.spatial import cKDTree
        ok = np.isfinite(Z)
        Z[~ok] = Z[ok][cKDTree(np.column_stack([X, Y])[ok]).query(np.column_stack([X, Y])[~ok])[1]]
    ordre = np.argsort(morton(X, Y), kind="stable")
    rang = np.empty(len(ordre), np.int64); rang[ordre] = np.arange(len(ordre))
    num = {k: int(rang[v]) for k, v in num.items()}
    X, Y, Z = X[ordre], Y[ordre], Z[ordre]
    NX, NY = np.round(X * 10).astype(np.int64), np.round(Y * 10).astype(np.int64)
    # le jeu retrouve la clé du contrat à partir des décimètres (floor(dm / 10 + 0,5)) : on décale de 10 cm les rares cas limites
    for (kx, ky), i in num.items():
        NX[i] += np.sign(kx - math.floor(NX[i] / 10 + 0.5))
        NY[i] += np.sign(ky - math.floor(NY[i] / 10 + 0.5))
    faux = sum(1 for k, i in num.items() if (math.floor(NX[i] / 10 + 0.5), math.floor(NY[i] / 10 + 0.5)) != k)
    # arêtes, rangées par noeud de départ
    lignes = []
    for cleabs, c, p in tr:
        if gare_peage(p):
            c = entre_les_cabines(c)
        a, b = num[cle(*c[0, :2])], num[cle(*c[-1, :2])]
        L = float(np.hypot(*np.diff(c[:, :2], axis=0).T).sum())
        if a == b and L < 8:
            continue
        lignes.append((a, b, cleabs, c, p, L))
    lignes.sort(key=lambda q: (q[0], q[1]))
    noms, nums, dirs = Table(), Table(), Table()
    col = {k: [] for k in ("a", "b", "np", "lim", "prat", "imp", "nat", "sens", "larg", "voies", "niv", "drap", "nom", "num", "dir")}
    pts, idx, ecart_max, connus = [], {}, 0.0, 0
    for e, (a, b, cleabs, c, p, L) in enumerate(lignes):
        idx[cleabs] = e
        t, meme = osm.cherche(c)
        connus += bool(nombre(t.get("maxspeed")))
        lim, prat = vitesses(p, t, L)
        s = SENS.get(p.get("sens_de_circulation"), 0)
        n = NATURE[p["nature"]]
        v = str(p.get("position_par_rapport_au_sol") or "0")
        col["a"].append(a); col["b"].append(b)
        col["lim"].append(lim); col["prat"].append(prat)
        col["imp"].append(int(p.get("importance") or 5)); col["nat"].append(n); col["sens"].append(s + 1)
        col["larg"].append(min(255, round(largeur(p, n, s) * 10)))
        col["voies"].append(int(p.get("nombre_de_voies") or 0))
        col["niv"].append(0 if v == "0" else 1 if not v.startswith("-") else 2)
        col["drap"].append((URBAIN if p.get("urbain") else 0) | (PEAGE if p.get("acces_vehicule_leger") == "A péage" else 0)
                           | (RAIDE if v == "0" and raide(c) else 0) | (GARE if gare_peage(p) else 0))
        col["nom"].append(noms(nom_rue(p, t)))
        col["num"].append(nums(numero(p, t)))
        col["dir"].append(dirs(t.get("destination")) if s and n in (1, 2, 3) else 0)
        # tracé : simplifié, puis au pas de 20 cm à partir du noeud de départ
        l = LineString(c[:, :2]).simplify(TOL)
        q = np.asarray(l.coords)[1:-1]
        base = np.array([NX[a], NY[a]]) / 10
        g = np.round((q - base) / PAS_PT).astype(np.int64) if len(q) else np.zeros((0, 2), np.int64)
        col["np"].append(len(g))
        if len(g):
            pts.append(np.diff(np.vstack([[0, 0], g]), axis=0))
        fini = LineString(np.vstack([base, g * PAS_PT + base, np.array([NX[b], NY[b]]) / 10])) if a != b or len(g) else None
        if fini is not None and len(c) > 2:
            ecart_max = max(ecart_max, max(fini.distance(Point(*w[:2])) for w in c[1:-1]))
    C = {k: np.array(v, np.int64) for k, v in col.items()}
    resserre(C, lignes)
    pts = np.concatenate(pts) if pts else np.zeros((0, 2), np.int64)
    nn, ne = len(X), len(lignes)
    # sens de circulation et composante principale (sans les pistes)
    route = C["nat"] != 5
    av, ar = route & (C["sens"] >= 1), route & (C["sens"] <= 1)
    fort = composante_forte(nn, np.concatenate([C["a"][av], C["b"][ar]]), np.concatenate([C["b"][av], C["a"][ar]]))
    dedans = fort[C["a"]] & fort[C["b"]]
    C["drap"] |= np.where(dedans, 0, HORS_BOUCLE)
    L = np.array([q[5] for q in lignes])
    km = L.sum() / 1000
    part = L[dedans & route].sum() / max(1.0, L[route].sum())
    # interdictions de tourner
    inter = []
    for o in lis(communs, "non_communication.geojson"):
        p = o["properties"]
        e = idx.get(p.get("lien_vers_troncon_entree"))
        for f in (p.get("liens_vers_troncon_sortie") or "").replace("/", " ").replace(";", " ").split():
            if e is not None and f in idx:
                inter += [e, idx[f]]
    # signaux OpenStreetMap ; un passage piéton ne compte que s'il est peint (même règle que v2/generateur/routes_marquage.py)
    peint = lambda t: t.get("highway") != "crossing" or (t.get("crossing") not in ("unmarked", "no") and t.get("crossing:markings") != "no")
    sig = []
    pt = [(q[0], q[1], SIGNAL[q[2]["highway"]]) for q in lis(communs, "osm_points.json") if q[2].get("highway") in SIGNAL and peint(q[2])]
    if pt:
        from pyproj import Transformer
        T = Transformer.from_crs(4326, 2154, always_xy=True)
        x, y = T.transform([q[0] for q in pt], [q[1] for q in pt])
        sig = [(int(round(u)), int(round(v)), k[2]) for u, v, k in zip(x, y, pt) if X.min() < u < X.max() and Y.min() < v < Y.max()]
    villes = communes(communs)
    ent = dict(v=1, pas=PAS_PT, nn=nn, ne=ne,
               x0=int(NX[0]), y0=int(NY[0]), z0=int(round(Z[0] * 2)),
               nx=plans(zig(np.diff(NX, prepend=NX[0]))), ny=plans(zig(np.diff(NY, prepend=NY[0]))),
               nz=plans(zig(np.diff(np.round(Z * 2).astype(np.int64), prepend=int(round(Z[0] * 2))))),
               a=plans(np.diff(C["a"], prepend=0)), b=plans(zig(C["b"] - C["a"])), np=plans(C["np"]),
               px=plans(zig(pts[:, 0])), py=plans(zig(pts[:, 1])),
               **{k: C[k].astype("u1") for k in ("lim", "prat", "imp", "nat", "sens", "larg", "voies", "niv", "drap")},
               nom=plans(C["nom"]), num=plans(C["num"]), dir=plans(C["dir"]), noms=noms.t, nums=nums.t, dirs=dirs.t,
               interdits=np.array(inter, "<u4"), signaux=np.array(sig, "<i4").ravel(), villes=villes, rails=rails(communs))
    os.makedirs(sortie, exist_ok=True)
    brut, gz = export.conteneur(ent, os.path.join(sortie, "reseau.bin"))
    print(f"réseau : {nn} noeuds, {ne} arêtes, {len(pts)} points intermédiaires, {km:.0f} km ; "
          f"écart maximal au tracé {ecart_max:.2f} m ; clés fausses {faux}")
    print(f"composante forte principale : {fort.sum()} noeuds ({fort.mean() * 100:.1f} %), {part * 100:.1f} % des km de route ; "
          f"pistes {L[~route].sum() / 1000:.0f} km")
    print(f"vitesse connue d'OSM : {connus / max(1, ne) * 100:.0f} % ; interdictions de tourner : {len(inter) // 2} ; "
          f"signaux : {len(sig)} ; villes : {len(villes)}")
    sans = (C["nom"] == 0) & (C["num"] == 0) & route
    print(f"sans nom ni numéro : {L[sans].sum() / 1000:.0f} km de route ; rues raides : {L[(C['drap'] & RAIDE) > 0].sum() / 1000:.1f} km ; "
          f"passages piétons : {sum(1 for q in sig if q[2] == 5)}")
    print(f"reseau.bin : brut {brut / 1e6:.2f} Mo, gzip {gz / 1e6:.2f} Mo ; {time.time() - t0:.0f} s", flush=True)


if __name__ == "__main__":
    construit(sys.argv[1], sys.argv[2])
