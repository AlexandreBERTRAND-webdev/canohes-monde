"""Ce qu'on voit sur chaque façade : portes, garages, fenêtres, volets, garde-corps, balcons. Tout est décidé ici, bâtiment par bâtiment puis étage par étage ;
le jeu ne tire plus rien de la couleur du mur (les types RUE et COUR ne servent plus qu'à relire d'anciens blocs).

Ordre de confiance pour un balcon ou des volets : le diagnostic énergétique du bâtiment (ctx.reel), puis ceux de ses voisins de même époque, puis la fréquence relevée
dans les diagnostics et sur les photos de rue pour le même genre de maison (v2/essais/mesures/croise_dpe.py)."""
import numpy as np
from batiments_styles import S
from reels import muets

VILLAGE, MAISONS, IMMEUBLES = ("ville_ancien", "mas", "montagne_ancien"), ("villa", "pavillon", "contemporain", "montagne_enduit", "chalet"), ("immeuble", "hlm")
# Part des bâtiments à étage qui ont un balcon ou une porte-fenêtre à garde-corps, et part des volets roulants : (construit avant, part). Relevé sur les 72 800 bâtiments
# diagnostiqués du département, plus quelques points pour les garde-corps que le diagnostic ne voit pas ; au village, ils viennent des photos de rue.
BALCONS = dict(village=[(9999, 0.27)], ville=[(9999, 0.42)], maison=[(1949, 0.16), (1968, 0.21), (1982, 0.25), (2006, 0.29), (2013, 0.26), (9999, 0.21)],
               montagne=[(9999, 0.45)])
# Part des immeubles qui ont des balcons, selon leur nombre de logements : (moins de, part). Relevé sur les immeubles d'au moins huit diagnostics (v2/essais/mesures/balcons_diagnostics.py) ;
# au bord de la mer, un balcon est déclaré dans 82 à 92 % des 302 immeubles connus, et les quatre vus en photo en ont.
BALCONS_IMMEUBLE = ((3, 0.15), (6, 0.33), (10, 0.50), (20, 0.68), (60, 0.82), (1 << 30, 0.88))
BALCONS_LITTORAL = ((3, 0.15), (6, 0.33), (10, 0.85), (1 << 30, 0.95))
# Garde-corps des balcons saillants : maçonné, à barreaux ou vitré, en parts cumulées. Dix immeubles à balcons vus sur les photos de rue (Sainte-Marie, Saint-Cyprien, Perpignan, 1965 à 2018) :
# six maçonnés, clairs, quatre à barreaux, aucun vitré ; le verre reste une exception du neuf.
GARDE_CORPS = dict(moderne=(("plein", 0.55), ("barreaux", 1.0)), recent=(("plein", 0.55), ("barreaux", 1.0)), contemporain=(("plein", 0.45), ("verre", 0.57), ("barreaux", 1.0)))
LITTORAL = ("66008", "66016", "66017", "66037", "66048", "66053", "66148", "66171", "66180", "66182", "66212")
ROULANTS = dict(village=[(9999, 0.28)], maison=[(1915, 0.34), (1949, 0.46), (1968, 0.57), (1982, 0.50), (1995, 0.44), (2006, 0.61), (2013, 0.77), (9999, 0.86)])


FENETRES = {"FVB", "FVR", "PIERRE", "PFV", "BAIE", "VITRINE", "IMM"}


def habitude(table, annee):
    return next(p for fin, p in table if annee < fin)


def tirage(b, w, sel):
    """Hasard propre à un mur : le même d'un calcul à l'autre."""
    return np.random.default_rng([b.graine & 0xFFFFFF, sel, *(int(x * 40) & 0xFFFF for x in w.p((w.s0 + w.s1) / 2, 0)[:2])])


def genre_facade(b):
    if b.type in ("public", "ecole", "annexe", "abri", "grange", "grange_plaine"):
        return b.type
    if b.type == "chalet" and (max(b.logts, b.reel.logements_groupe if b.reel and b.reel.collectif else 0) >= 6 and b.haut > 5 or b.g.area > 350 and b.haut > 9):
        return "immeuble"                                        # résidence de station
    if b.type in IMMEUBLES:
        return "ville" if b.epoque == "ancien" else "immeuble"
    if b.type in VILLAGE:
        return "ville" if b.type == "ville_ancien" and (b.niv >= 4 or b.niv == 3 and b.logts >= 3) else "village"
    return "maison" if b.type in MAISONS else "autre"


def part(vus, usuelle):
    """Fréquence à appliquer : celle des voisins connus, ramenée vers l'habitude quand ils sont peu nombreux."""
    oui, n = vus
    return (oui + 4 * usuelle) / (n + 4)


def balcon_immeuble(b, R, u, haut):
    """Immeuble à balcons ou non. Un diagnostic qui en voit un suffit. Un diagnostic qui n'en voit pas ne parle que de son logement : il fait baisser la chance, il ne décide pas (reels.muets).
    Sans aucun logement (bureaux, administrations, salles) : jamais de balcon."""
    if R and R.balcon_groupe or b.p.get("cleabs") in S["balcons_vus"]:
        return True
    lg = max(b.logts, R.logements_groupe if R and R.collectif else 0)
    if not lg:
        return False
    p = next(v for n, v in (BALCONS_LITTORAL if b.insee in LITTORAL else BALCONS_IMMEUBLE) if lg < n) * (0.9 if haut else 1)
    p, k = part(b.v_balcon, p), R.sans_balcon if R else 0
    return u < p * muets(k) / (p * muets(k) + 1 - p)


def reglages(b):
    """Choix valables pour tout le bâtiment."""
    x = np.random.default_rng([b.graine & 0xFFFFFF, 77]).random(12)
    R = b.reel
    b.logts = max(int(b.p.get("nombre_de_logements") or 0), R.logements if R else 0)
    b.gf = g = genre_facade(b)
    haut = b.alt > 800
    # volets
    v = R.volets if R else None
    roulants = v == "roulants" if v in ("battants", "roulants") else x[0] < part(b.v_roulants, habitude(ROULANTS["village" if g in ("village", "ville") else "maison"], b.annee) * (0.5 if haut else 1))
    if g in ("maison", "village", "ville", "annexe"):
        b.fenetre = "FVR" if roulants or b.type == "contemporain" else "PIERRE" if b.type == "montagne_ancien" else "FVB"
    else:
        b.fenetre = {"immeuble": "IMM", "public": "FVB" if b.epoque == "ancien" else "IMM", "ecole": "IMM" if b.epoque == "ancien" else "ECOLE"}.get(g, "PIERRE")
    if b.fenetre != "FVB":                                       # pas de volets battants : portes, cadres et coffres prennent la couleur des menuiseries
        b.volets = getattr(b, "menuiserie", b.volets)
    # balcon ou garde-corps
    d = R.balcon if R else None
    if d is None and R and g in ("maison", "immeuble") and b.g.area > 60 and b.niv > 1:      # résidence de plusieurs bâtiments : le diagnostic vaut pour tous
        d = R.balcon_groupe
    if g in ("village", "ville"):                                # le diagnostic ne voit que ce qui fait de l'ombre : une porte-fenêtre à garde-corps lui échappe
        b.balcon = bool(d) or x[1] < BALCONS[g][0][1]
    elif g == "maison":
        b.balcon = d if d is not None else x[1] < part(b.v_balcon, habitude(BALCONS["montagne" if haut else "maison"], b.annee))
    else:
        if R and R.groupe and R.collectif:                       # les bâtiments d'une même résidence ont les mêmes balcons
            x[1:6] = np.random.default_rng([R.groupe, 79]).random(5)
        b.balcon = g == "immeuble" and balcon_immeuble(b, R, x[1], haut)
    b.sur = bool(d)                                              # balcon déclaré : il sera posé quoi qu'il arrive (place)
    b.loggias = x[2] < (0.5 if b.insee in LITTORAL else 0.67) and b.type != "chalet"
    b.colonnes = 1 if x[3] < (0.45 if b.insee in LITTORAL else 0.15) and not b.loggias else 2 + int(x[3] * 3), int(x[4] * 4)      # balcon filant, ou une colonne toutes les 2 à 4 travées
    y = np.random.default_rng([R.groupe if R and R.groupe and R.collectif else b.graine & 0xFFFFFF, 83]).random()
    b.garde_corps = next(k for k, p in GARDE_CORPS.get(b.epoque, GARDE_CORPS["moderne"]) if y < p)
    b.face_balcon = "rue" if x[5] < (0.8 if g in ("village", "ville") else 0.55) else "jardin"
    # garage au rez-de-chaussée
    ailleurs = b.garage_a_part
    b.garage = x[6] < {"maison": 0.12 if ailleurs else 0.58, "village": 0.2 if ailleurs else 0.38, "ville": 0.15, "immeuble": 0.3}.get(g, 0)
    b.bardage_bois = b.type == "chalet" and (R.mur == "bois" or R.mur2 == "bois" if R and R.mur not in (None, "autre") else x[7] < 0.35)


def place(b, W):
    """Le garage va dans l'aile basse d'une maison quand elle en a une sur la rue. Le balcon prévu côté jardin (ou côté rue) passe de l'autre côté si ce mur-là n'existe pas, est aveugle ou n'a pas d'étage."""
    if b.gf == "maison" and b.garage:
        haut = lambda w: w.haut((w.s0 + w.s1) / 2)
        m = next((w for w in W if w.face == "rue" and not w.seconde), None)
        A = [w for w in W if w.face == "rue" and w.seconde and 2.7 < w.s1 - w.s0 < 7.5 and haut(w) < haut(m) - 1.2] if m else []
        if A:
            min(A, key=haut).seconde = "garage"
            b.garage = False
    E = {w.face for w in W if w.face in ("rue", "jardin") and not (w.seconde or w.jour) and w.s1 - w.s0 > 2.1 and min(w.haut(w.s0), w.haut(w.s1)) - b.z0 > 1.75 * b.hf}
    if b.balcon and E and b.face_balcon not in E:
        b.face_balcon = "rue" if "rue" in E else "jardin"
    if b.balcon and b.gf == "immeuble":                          # les grands côtés d'une barre, même perpendiculaires à la rue, sont ses vraies façades
        P = [w for w in W if w.face not in ("aveugle",) and not w.jour and w.s1 - w.s0 > 3.2 and min(w.haut(w.s0), w.haut(w.s1)) - max(w.zb, b.z0) > 1.75 * b.hf]
        for w in P:
            w.balcons = w.face != "cote" or w.s1 - w.s0 > 12
        if P and not any(w.balcons and w.s1 - w.s0 > 5 for w in P):
            max(P, key=lambda w: w.s1 - w.s0).balcons = True
    elif b.balcon and b.sur and not E and b.gf in ("maison", "village", "ville"):
        P = [w for w in W if w.face == "cote" and not w.jour and w.s1 - w.s0 > 2.1 and min(w.haut(w.s0), w.haut(w.s1)) - b.z0 > 1.75 * b.hf]
        if P:
            max(P, key=lambda w: w.s1 - w.s0).face = b.face_balcon = "jardin"


# ---------- étage par étage ----------
def seme(r, n, courant, petite=0.0, nu=0.0):
    """n travées du type courant, dont quelques-unes réduites à une petite fenêtre ou nues ; jamais toutes nues."""
    x = r.random(n)
    t = ["AVEUGLE" if v < nu else "PETITE" if v < nu + petite else courant for v in x]
    if n and all(k == "AVEUGLE" for k in t):
        t[int(np.argmax(x))] = courant if x.max() > 0.5 * nu else "PETITE"
    return t


def jours(b, w, n, k):
    """Petits jours en hauteur sur un mur en limite : un à deux par étage, les uns au-dessus des autres, souvent aucun au rez-de-chaussée."""
    r = tirage(b, w, 21)
    a = int(r.integers(n))
    c = {a, (a + 2) % n} if n > 3 and r.random() < 0.5 else {a}
    if k == 0 and r.random() < 0.5:
        c = set()
    return ["PETITE" if i in c else "AVEUGLE" for i in range(n)]


def rangee(b, w, n, k, K):
    """Types des n travées de l'étage k (0 = rez-de-chaussée) d'une façade de K étages."""
    if w.jour:
        return jours(b, w, n, k)
    f = globals()[("rez_" if k == 0 else "etage_") + {"village": "village", "ville": "village", "maison": "maison", "immeuble": "immeuble", "public": "public", "ecole": "public",
                                                      "annexe": "annexe", "abri": "annexe", "grange": "grange", "grange_plaine": "grange"}.get(b.gf, "maison")]
    t = f(b, w, n, tirage(b, w, 31 + (k > 0 and w.face != "cote")), *(() if k == 0 else (k, K)))
    if k == 0 and K == 1 and n > 1 and w.face == "rue" and not w.seconde and b.gf in ("maison", "village", "ville") and not FENETRES & set(t):
        nus = [i for i, v in enumerate(t) if v in ("AVEUGLE", "PETITE")]     # maison de plain-pied : jamais une porte seule au milieu d'un mur nu, il y a au moins une fenêtre sur la rue
        if nus:
            t[nus[len(nus) // 2]] = b.fenetre
    return t


def vitrines(b, w, n, r, porte):
    t = ["VITRINE"] * n
    if n > 2 or porte == "HALL" and n > 1:
        t[0 if r.random() < 0.5 else n - 1] = porte
    return t


def rez_village(b, w, n, r):
    if w.face == "rue" and b.commerces:
        return vitrines(b, w, n, r, "PORTE_A")
    if w.face == "cote":                                         # les mêmes travées du bas en haut
        return etage_village(b, w, n, r, 0, 1)
    if w.face != "rue":                                          # derrière : une porte ou une baie ouverte lors d'une rénovation, quelques fenêtres
        t = seme(r, n, b.fenetre, 0.15, 0.10)
        t[int(r.integers(n))] = "BAIE" if r.random() < (0.1 if w.vu else 0.5) else "PORTE_A"
        return t
    t = seme(r, n, b.fenetre, 0.18, 0.08 if n > 2 else 0)
    if w.seconde:
        return t
    p = int(r.integers(n)) if n > 3 else int(r.integers(2)) * (n - 1)
    t[p] = "COCHERE" if n > 2 and r.random() < 0.10 else "PORTE_A"
    if n > 1 and b.garage and t[p] != "COCHERE":
        t[p + 1 if p + 1 < n else p - 1] = "GARAGE"
    if n > 4 and (b.logts > 1 or r.random() < 0.35):             # deux maisons derrière une même façade
        t[(p + n // 2) % n] = "PORTE_A"
    return t


def etage_village(b, w, n, r, k, K):
    if w.face == "cote":
        return seme(r, n, b.fenetre, 0.18, 0.30)
    t = [b.fenetre] * n if w.face == "rue" else seme(r, n, b.fenetre, 0.08, 0.06)
    if b.balcon and b.face_balcon == w.face and not w.seconde and not w.decale:
        if b.gf == "ville" and w.face == "rue":                  # immeuble de ville ancien : le même garde-corps à toutes les travées, sauf sous le toit
            if k < K - 1 or K < 4:
                return ["PFV"] * n
        elif k == 1:
            t[n // 2 if n % 2 else int(r.integers(n))] = "PFV"
    return t


def rez_maison(b, w, n, r):
    if w.face == "rue" and b.commerces:
        return vitrines(b, w, n, r, "PORTE_M")
    if w.face == "cote":
        return etage_maison(b, w, n, r, 0, 1)
    if w.face != "rue":
        t = seme(r, n, b.fenetre, 0.08, 0.18)
        p = int(r.integers(n))
        t[p] = "BAIE"
        if n > 3 and r.random() < 0.4:
            t[(p + 1) % n] = "BAIE"
        return t
    if w.seconde == "garage":
        return ["GARAGE"] * (2 if n > 1 and w.s1 - w.s0 > 5.4 else 1) + ["AVEUGLE"] * (n - 2 if n > 1 and w.s1 - w.s0 > 5.4 else n - 1)
    t = seme(r, n, b.fenetre, 0.14, 0.12)
    if w.seconde:
        return t
    p = int(r.integers(n))
    t[p] = "PORTE_M"
    if n > 1 and b.garage:
        t[p + 1 if p + 1 < n and (p == 0 or r.random() < 0.5) else p - 1] = "GARAGE"
    if n > 3 and r.random() < 0.3:
        t[(p + 2) % n] = "BAIE"
    return t


def etage_maison(b, w, n, r, k, K):
    if w.face == "cote":
        return seme(r, n, b.fenetre, 0.22, 0.33)
    t = seme(r, n, b.fenetre, 0.08, 0.10)
    if b.balcon and b.face_balcon == w.face and not w.seconde and not w.decale:
        t[int(r.integers(n))] = "BAIE" if b.type == "chalet" else "PFV"
    return t


def rez_immeuble(b, w, n, r):
    if w.face == "rue" and b.commerces:
        return vitrines(b, w, n, r, "HALL")
    if w.face == "cote" and n <= 4:
        return seme(r, n, b.fenetre, 0.3, 0.55)
    t = seme(r, n, b.fenetre, 0, 0.12)
    if w.face == "rue" and not w.seconde:
        for i in range(n // 2 if n < 8 else 3, n, 7):
            t[i] = "HALL"
        if b.garage and n > 3:
            t[0] = "GARAGE"
    return t


def etage_immeuble(b, w, n, r, k, K):
    if not (b.balcon and w.balcons) or w.decale and k == 1:     # juste au-dessus du toit du voisin : une fenêtre
        return seme(r, n, b.fenetre, 0.3, 0.5) if w.face == "cote" and n <= 4 else [b.fenetre] * n
    pas, d = b.colonnes
    B = [i for i in range(n) if (i + d) % pas == 0] or [n // 2]
    return [("LOGGIA" if b.loggias else "BAIE") if i in B else b.fenetre for i in range(n)]


def classes(b, w, n, r):
    """Baies d'une école, d'après son âge : bandeaux de verre sur les longs côtés de 1949 à 1989 ; ensuite, des groupes de deux ou trois baies séparés par du mur plein. Un pignon est presque nu.
    Une école d'avant 1949 a des fenêtres séparées, comme une mairie (voir « vieux »). Toutes les écoles recevaient une verrière continue sur leurs quatre faces."""
    if b.epoque == "moderne":
        return ["ECOLE"] * n if w.face != "cote" else seme(r, n, "ECOLE", 0, 0.6 if n <= 4 else 0.35)
    if w.face == "cote" or n < 4:
        return seme(r, n, "ECOLE", 0, 0.6 if w.face == "cote" else 0.4)
    t, i = [], int(r.integers(2))
    while len(t) < n + 1:
        t += ["ECOLE"] * int(r.integers(2, 4)) + ["AVEUGLE"] * int(r.integers(1, 4))
    return t[i:i + n]


def rez_public(b, w, n, r):
    genre, vieux, rue = b.public or "bureau", b.epoque == "ancien", w.face == "rue"
    if rue and b.commerces and not b.public and b.type == "public":      # restaurant, agence : la vitrine relevée par OpenStreetMap
        m = min(n, 4 * len(b.commerces))
        d = (n - m) // 2
        return [b.fenetre] * d + vitrines(b, w, m, r, "HALL") + [b.fenetre] * (n - m - d)
    if b.type == "ecole" and not vieux:
        t = classes(b, w, n, r)
    elif vieux:                                                  # mairie ou école d'autrefois : façade symétrique, porte au milieu
        t = [b.fenetre] * n if w.face != "cote" else seme(r, n, b.fenetre, 0.1, 0.4)
    elif genre == "salle":
        t = seme(r, n, "ECOLE", 0, 0.6 if rue else 0.75)
    elif genre == "pompiers" and rue and n > 2:
        t = ["INDUS"] * n
        t[-1] = "IMM"
    else:
        t = seme(r, n, "ECOLE" if genre in ("culture", "mairie", "poste") and w.face != "cote" else b.fenetre, 0, 0.1 if w.face != "cote" else 0.4)
        if genre == "soin" and w.face == "jardin":
            t = ["BAIE" if i % 3 == 0 else v for i, v in enumerate(t)]
    if rue and not w.seconde:
        m = n // 2 if genre != "pompiers" or n < 3 else n - 2
        t[m] = "HALL" if not vieux else "COCHERE" if n > 2 and b.g.area > 180 else "PORTE_A"
    elif genre == "salle" and n > 2 and w.face != "cote":
        t[int(r.integers(n))] = "PORTE_M"
    return t


def etage_public(b, w, n, r, k, K):
    genre, vieux = b.public or "bureau", b.epoque == "ancien"
    if b.type == "ecole" and not vieux:
        return classes(b, w, n, r)
    if vieux:
        t = [b.fenetre] * n if w.face != "cote" else seme(r, n, b.fenetre, 0.1, 0.4)
        if genre == "mairie" and w.face == "rue" and k == 1 and n > 2 and not w.seconde:
            t[n // 2] = "PFV"                                    # le balcon des mairies
        return t
    if genre == "salle":                                         # grand volume : des fenêtres hautes, une travée sur deux
        return ["ECOLE" if k == K - 1 and i % 2 == 0 and w.face != "cote" else "AVEUGLE" for i in range(n)]
    return [b.fenetre] * n if w.face != "cote" or n > 4 else seme(r, n, b.fenetre, 0, 0.45)


def rez_annexe(b, w, n, r):
    t = ["AVEUGLE"] * n
    if w.face != "rue" or w.seconde:
        return t
    larg = w.s1 - w.s0
    if b.type == "annexe" and b.g.area > 13 and larg > 2.4:
        m = 2 if n > 1 and b.g.area > 34 else 1
        t[:m] = ["GARAGE"] * m
        if n > m and r.random() < 0.5:
            t[m] = "PORTE_M"
    else:
        t[n // 2] = "PORTE_M" if b.type == "annexe" else "PORTE_A"
    return t


def etage_annexe(b, w, n, r, k, K):
    """Au-dessus d'un garage ou d'une remise : rien. Une annexe de trois niveaux est un morceau de l'immeuble d'à côté."""
    return seme(r, n, b.fenetre, 0.3, 0.3) if w.face == "rue" and K > 2 and b.g.area > 20 else ["AVEUGLE"] * n


def rez_grange(b, w, n, r):
    t = seme(r, n, "PIERRE", 0, 0.7) if w.face != "rue" else ["AVEUGLE"] * n
    if w.face == "rue" and not w.seconde:
        t[n // 2] = "GRANGE"
        if n > 2:
            t[(n // 2 + 1) % n] = "PORTE_A"
    return t


def etage_grange(b, w, n, r, k, K):
    return seme(r, n, "PIERRE", 0, 0.6)


def loin(b, face):
    """(type, mélange) d'un côté percé vu de loin : des fenêtres, et des balcons seulement sur les immeubles qui en ont."""
    if b.gf == "immeuble" and b.balcon and face != "cote":
        return "IMM" if b.loggias else "BAIE", True
    return b.fenetre, face == "cote" and b.fenetre in ("FVB", "FVR", "PIERRE")
