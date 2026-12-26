"""Ce qu'on voit sur chaque façade : portes, garages, fenêtres, volets, garde-corps, balcons. Tout est décidé ici, bâtiment par bâtiment puis étage par étage ;
le jeu ne tire plus rien de la couleur du mur (les types RUE et COUR ne servent plus qu'à relire d'anciens blocs).

Ordre de confiance pour un balcon ou des volets : le diagnostic énergétique du bâtiment (ctx.reel), puis ceux de ses voisins de même époque, puis la fréquence relevée
dans les diagnostics et sur les photos de rue pour le même genre de maison (v2/essais/mesures/croise_dpe.py)."""
import json, os
import numpy as np
from batiments_styles import S
from contexte import RACINE, hexa
from reels import muets

VILLAGE, MAISONS, IMMEUBLES = ("ville_ancien", "mas", "montagne_ancien"), ("villa", "pavillon", "contemporain", "montagne_enduit", "chalet"), ("immeuble", "hlm")
HABITE = ("village", "ville", "maison", "immeuble")
# Part des bâtiments à étage qui ont un balcon ou une porte-fenêtre à garde-corps, et part des volets roulants : (construit avant, part). Relevé sur les 72 800 bâtiments
# diagnostiqués du département, plus quelques points pour les garde-corps que le diagnostic ne voit pas (18 maisons de 1949 à 1989 sur 34 vues de la rue en ont un, contre un quart de déclarés) ; au village, ils viennent des photos de rue (RUES).
BALCONS = dict(maison=[(1949, 0.30), (1968, 0.52), (1990, 0.55), (2006, 0.40), (2013, 0.34), (9999, 0.28)],
               montagne=[(9999, 0.45)])
# Part des immeubles qui ont des balcons, selon leur nombre de logements : (moins de, part). Relevé sur les immeubles d'au moins huit diagnostics (v2/essais/mesures/balcons_diagnostics.py) ;
# au bord de la mer, un balcon est déclaré dans 82 à 92 % des 302 immeubles connus, et les quatre vus en photo en ont.
BALCONS_IMMEUBLE = ((3, 0.15), (6, 0.33), (10, 0.50), (20, 0.68), (60, 0.82), (1 << 30, 0.88))
BALCONS_LITTORAL = ((3, 0.15), (6, 0.33), (10, 0.85), (1 << 30, 0.95))
# Garde-corps des balcons d'immeubles : (construit avant, parts cumulées). 148 immeubles d'après 1948 regardés un par un sur les photos de rue des neuf territoires : sur 100 qui ont un balcon ou une
# porte-fenêtre à garde-corps, 79 à barreaux, 15 maçonnés, 6 vitrés. Le garde-corps plein est surtout celui des années 1990 et celui du bord de mer (dix immeubles vus par un contrôle précédent).
GARDE_CORPS = ((1975, dict(barreaux=0.90, plein=1.0)), (1990, dict(barreaux=0.82, plein=0.90, verre=1.0)), (2012, dict(barreaux=0.52, plein=0.90, verre=1.0)), (9999, dict(barreaux=0.68, plein=0.76, verre=1.0)))
GARDE_CORPS_MER = dict(barreaux=0.50, plein=0.85, verre=1.0)
# Mêmes photos. Loggias : (construit avant, part des immeubles à balcons). DEUX : part des balcons larges de deux travées (6 à 7 m), les autres n'en tiennent qu'une. FENETRE_GARDEE : part des immeubles
# sans balcon qui ont des portes-fenêtres à garde-corps.
LOGGIAS = ((1975, 0.08), (1990, 0.13), (2012, 0.30), (9999, 0.45))
DEUX, FENETRE_GARDEE = 0.62, 0.30
# Vieilles maisons vues de la rue : part avec une porte de garage, avec une porte cochère, avec un garde-corps ou un petit balcon de fer à l'étage. Compté à l'oeil sur 116 façades photographiées ;
# les petits effectifs d'un territoire sont ramenés vers la moyenne du département (0,22, 0,12 et 0,45, pour un poids de six façades).
RUES = dict(aspres_alberes=(0.24, 0.12, 0.45), balneaire=(0.19, 0.10, 0.27), cerdagne_capcir=(0.36, 0.06, 0.44), conflent=(0.15, 0.12, 0.33), cote_vermeille=(0.23, 0.07, 0.47),
            fenouilledes_agly=(0.23, 0.25, 0.62), perpignan=(0.23, 0.07, 0.52), plaine=(0.29, 0.10, 0.59), vallespir=(0.11, 0.08, 0.40))
TERRITOIRE = {c: t for t, L in json.load(open(os.path.join(RACINE, "v2", "departement", "territoires_communes.json"), encoding="utf-8")).items() if t[0] != "_" for c in L}
LITTORAL = ("66008", "66016", "66017", "66037", "66048", "66053", "66148", "66171", "66180", "66182", "66212")
ROULANTS = dict(village=[(9999, 0.28)], maison=[(1915, 0.34), (1949, 0.46), (1968, 0.57), (1982, 0.50), (1995, 0.44), (2006, 0.61), (2013, 0.77), (9999, 0.86)])


FENETRES = {"FVB", "FVR", "PIERRE", "PFV", "PFB", "BAIE", "VITRINE", "IMM"}        # PFB : porte-fenêtre qui donne sur un petit balcon saillant (batiments_facades.balcons)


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
    if R and R.balcon_groupe or b.p.get("cleabs") in S["balcons_vus"] or b.p.get("cleabs") in S["balcons_filants"]:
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
    haut, rue = b.alt > 800, RUES.get(TERRITOIRE.get(b.insee), (0.22, 0.12, 0.45))
    # volets
    v = R.volets if R else None
    roulants = v == "roulants" if v in ("battants", "roulants") else x[0] < part(b.v_roulants, habitude(ROULANTS["village" if g in ("village", "ville") else "maison"], b.annee) * (0.5 if haut else 1))
    if g in ("maison", "village", "ville", "annexe"):
        b.fenetre = "FVR" if roulants or b.type == "contemporain" else "PIERRE" if b.type == "montagne_ancien" else "FVB"
    else:
        b.fenetre = {"immeuble": "IMM", "public": "FVB" if b.epoque == "ancien" else "IMM", "ecole": "IMM" if b.epoque == "ancien" or getattr(b, "facades", None) else "ECOLE"}.get(g, "PIERRE")
    if b.fenetre != "FVB":                                       # pas de volets battants : portes, cadres et coffres prennent la couleur des menuiseries
        b.volets = getattr(b, "menuiserie", b.volets)
    # balcon ou garde-corps
    d = R.balcon if R else None
    if d is None and R and g in ("maison", "immeuble") and b.g.area > 60 and b.niv > 1:      # résidence de plusieurs bâtiments : le diagnostic vaut pour tous
        d = R.balcon_groupe
    if g in ("village", "ville"):                                # le diagnostic ne voit que ce qui fait de l'ombre : une porte-fenêtre à garde-corps lui échappe
        b.balcon = bool(d) or x[1] < 1.2 * rue[2]
    elif g == "maison":
        b.balcon = bool(d) or x[1] < part(b.v_balcon, habitude(BALCONS["montagne" if haut else "maison"], b.annee)) * (1 if d is None else 0.5)      # un « non » déclaré ne parle pas des garde-corps
    else:
        if R and R.groupe and R.collectif:                       # les bâtiments d'une même résidence ont les mêmes balcons
            x[1:6] = np.random.default_rng([R.groupe, 79]).random(5)
        b.balcon = g == "immeuble" and balcon_immeuble(b, R, x[1], haut)
    b.sur = bool(d)                                              # balcon déclaré : il sera posé quoi qu'il arrive (place)
    b.saillant = bool(d) or x[8] < (0.65 if g != "maison" else 0.75 if b.annee < 1990 else 0.5)        # vrai petit balcon plutôt qu'un garde-corps contre la fenêtre : ce que voit un diagnostic fait de l'ombre, donc dépasse
    b.partout = x[9] < 0.55, x[10] < 0.5                         # au village : garde-corps à toutes les fenêtres de l'étage ; à tous les étages
    filant = S["balcons_filants"].get(b.p.get("cleabs"))
    b.loggias = not filant and x[2] < habitude(LOGGIAS, b.annee) and b.type != "chalet"
    larg = 2 if x[3] < DEUX else 1
    b.colonnes = (1, 0, 1) if filant else (larg + 1 + int(x[4] * 2), int(x[4] * 997) % 4, larg)      # un balcon d'une ou deux travées toutes les 2 à 4 : (pas, décalage, largeur). Filant seulement si une photo le montre
    b.gardes = g == "immeuble" and not b.balcon and x[1] > 1 - FENETRE_GARDEE        # pas de balcon, mais des portes-fenêtres à garde-corps
    y = np.random.default_rng([R.groupe if R and R.groupe and R.collectif else b.graine & 0xFFFFFF, 83]).random()
    b.garde_corps = filant or next(k for k, p in (GARDE_CORPS_MER if b.insee in LITTORAL else habitude(GARDE_CORPS, b.annee)).items() if y < p)
    seul = S["particuliers"].get(b.p.get("cleabs"), {})
    if seul.get("balcons"):                                      # balcons relevés sur photo : (pas, décalage, largeur) en travées et couleur du garde-corps plein
        b.balcon, b.loggias, b.gardes, b.colonnes, b.garde_corps, b.garde = True, False, False, tuple(seul["balcons"]), "plein", hexa(seul["garde"])
    b.face_balcon = "rue" if x[5] < (0.95 if g in ("village", "ville") else 0.9) else "jardin"
    # garage au rez-de-chaussée. Chances tirées avant de savoir si la façade a la place : réglées pour retrouver, sur les mêmes murs, ce que montrent les photos (vieilles rues 22 % et 12 % de portes cochères,
    # maisons depuis 1949 54 %, immeubles 33 % ; le jeu en avait 16, 2, 25 et 6)
    ailleurs = b.garage_a_part
    b.garage = x[6] < {"maison": 0.5 if ailleurs else 0.95, "village": rue[0] * (1.4 if ailleurs else 2.3), "ville": rue[0] * 1.8, "immeuble": 0.95}.get(g, 0)
    b.cochere = g in ("village", "ville") and x[11] < 2.2 * rue[1]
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


MOTIF = {".": "AVEUGLE", "I": "IMM", "V": "VITRINE", "H": "HALL", "P": "PORTE_M", "E": "ECOLE", "b": "PETITE", "G": "GARAGE"}


def motif(b, w, n, k):
    """Façade décrite d'après photo (« facades » d'une fiche de styles/batiments.json) : un dessin par côté (N, E, S, O) pour le rez-de-chaussée et pour les étages, une lettre par travée, de gauche à droite vue du dehors."""
    f = getattr(b, "facades", None)
    m = f and f.get(max((w.n[1], "N"), (w.n[0], "E"), (-w.n[1], "S"), (-w.n[0], "O"))[1])
    if not m:
        return None
    t = m[min(k, 1)]
    return [MOTIF[t[min(len(t) - 1, int((w.s0 + (i + 0.5) * (w.s1 - w.s0) / n) / w.L * len(t)))]] for i in range(n)]


def rangee(b, w, n, k, K):
    """Types des n travées de l'étage k (0 = rez-de-chaussée) d'une façade de K étages."""
    t = motif(b, w, n, k)
    if t:
        return t
    if w.jour:
        return jours(b, w, n, k)
    f = globals()[("rez_" if k == 0 else "etage_") + {"village": "village", "ville": "village", "maison": "maison", "immeuble": "immeuble", "public": "public", "ecole": "public",
                                                      "annexe": "annexe", "abri": "annexe", "grange": "grange", "grange_plaine": "grange"}.get(b.gf, "maison")]
    t = f(b, w, n, tirage(b, w, 31 + (k > 0 and w.face != "cote")), *(() if k == 0 else (k, K)))
    if k == 0 and K == 1 and n > 1 and w.face == "rue" and not w.seconde and b.gf in ("maison", "village", "ville") and not FENETRES & set(t):
        nus = [i for i, v in enumerate(t) if v in ("AVEUGLE", "PETITE")]     # maison de plain-pied : jamais une porte seule au milieu d'un mur nu, il y a au moins une fenêtre sur la rue
        if nus:
            t[nus[len(nus) // 2]] = b.fenetre
    return peuple(b, w, t) if b.gf in HABITE and (w.face == "rue" or w.vu) and (k or w.face != "rue") else t


def peuple(b, w, t):
    """Étage d'un mur d'habitation qui longe une rue : au moins une ouverture pour 4,6 m et une vraie fenêtre. Sur 281 étages vus en photo, une ouverture pour 4,4 m en moyenne, 7 sans aucune."""
    t = list(t)
    while sum(v != "AVEUGLE" for v in t) < min(len(t), max(1, int((w.s1 - w.s0) / 4.6 + 0.5))):
        pleins = [i for i, v in enumerate(t) if v != "AVEUGLE"] or [-1.5]
        t[max((i for i, v in enumerate(t) if v == "AVEUGLE"), key=lambda i: min(abs(i - j) for j in pleins))] = b.fenetre        # la travée nue la plus loin des autres ouvertures
    if all(v in ("AVEUGLE", "PETITE") for v in t):
        t[t.index("PETITE")] = b.fenetre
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
    a, t[p] = p + 1 if p + 1 < n else p - 1, "PORTE_A"
    if b.cochere and n > 1:                                      # porte cochère à côté de la porte (deux fois sur trois) ou à sa place
        t[p] = "COCHERE"
        if r.random() < 0.67:
            t[a] = "PORTE_A"
    elif b.garage:                                               # une façade d'une seule travée n'a souvent que la porte du garage
        t[a if n > 1 else 0] = "GARAGE"
        if n > 3 and r.random() < 0.3:
            t[(a + 1) % n if (a + 1) % n != p else (a - 1) % n] = "GARAGE"
    if n > 4 and (b.logts > 1 or r.random() < 0.35):             # deux maisons derrière une même façade
        t[(p + n // 2) % n] = "PORTE_A"
    return t


def etage_village(b, w, n, r, k, K):
    if w.face == "cote":
        return seme(r, n, b.fenetre, 0.18, 0.30)
    t = [b.fenetre] * n if w.face == "rue" else seme(r, n, b.fenetre, 0.08, 0.06)
    garde = "PFB" if b.saillant and w.face == "rue" else "PFV"
    if b.balcon and b.face_balcon == w.face and not w.seconde and not w.decale:
        if b.gf == "ville" and w.face == "rue":                  # immeuble de ville ancien : le même garde-corps à toutes les travées, sauf sous le toit
            if k < K - 1 or K < 4:
                return [garde] * n
        elif w.face == "rue":                                    # au premier, une fois sur deux aux étages au-dessus ; toutes les fenêtres de l'étage ou une seule
            i = n // 2 if n % 2 else int(r.integers(n))
            if k == 1 or b.partout[1]:
                t = [garde if b.partout[0] and n < 6 or j == i else v for j, v in enumerate(t)]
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
        t[int(r.integers(n))] = "BAIE" if b.type == "chalet" else "PFB" if b.saillant else "PFV"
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
        if b.garage and n > 2:
            m = 2 if n > 4 and r.random() < 0.5 else 1
            t[:m] = ["GARAGE"] * m
    return t


def etage_immeuble(b, w, n, r, k, K):
    pas, d, larg = b.colonnes
    B = [i for i in range(n) if (i + d) % pas < larg] or [n // 2]
    if not (b.balcon and w.balcons) or w.decale and k == 1:     # juste au-dessus du toit du voisin : une fenêtre
        if w.face == "cote" and n <= 4:
            return seme(r, n, b.fenetre, 0.3, 0.5)
        return ["PFV" if b.gardes and i in B else b.fenetre for i in range(n)]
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
