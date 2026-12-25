"""Matière et couleur des toits, d'après ce que la photo à 20 cm montre de chacun (photo20.Lecture, lue par batiments_preuves), les fichiers fonciers, le type et l'altitude.
Rien n'est tiré au sort, sauf canal ou mécanique quand rien ne les distingue. Un volume n'a sa matière et sa teinte à lui (Modele.mat, Modele.col) que si la photo y est sûre :
une cour, une ombre ou un panneau solaire ne font pas un toit de tuiles gris ou violet."""
import math
import numpy as np
import photo20

TUILES = ("canal", "mecanique")
GRISES = ("ardoise", "lauze")
VERRE = np.array([0.80, 0.88, 0.88])
VIEUX = ("grange", "montagne_ancien", "eglise", "fort", "grange_plaine", "ville_ancien")
TOLES = ("hangar", "agricole", "commerce")
ARDOISES = 850                                                 # m : au-dessus, un toit sans tuiles est d'ardoise ou de lauze
VALLEES = 450                                                  # m : au-dessus, le toit gris d'une maison aussi (Olette, Vernet, haut Vallespir) ; plus bas, c'est du fibrociment ou de la tuile grise
MAISONS = ("ville_ancien", "montagne_ancien", "montagne_enduit", "chalet", "mas", "villa", "pavillon", "immeuble", "eglise", "ecole", "public", "grange")
CLAIR = 82                                                     # clarté la plus haute d'une tôle blanche (la photo la brûle)
NOBLES = ("Eglise", "Chapelle", "Château", "Fort, blockhaus, casemate", "Tour, donjon", "Tour, donjon, moulin", "Monument")
REMPARTS = ("Fort, blockhaus, casemate", "Château", "Tour, donjon", "Tour, donjon, moulin", "Moulin à vent", "Arène ou théâtre antique")
TERRASSE = 0.10                                                # pente sous laquelle un toit sans tuiles est une étanchéité, pas une couverture


def terre_cuite(m):
    """Couleur de tuile ou de carreau de terre cuite, claire ou vive (Lab corrigé)."""
    return m is not None and m[1] > 4 and m[2] > 7 and math.hypot(m[1], m[2]) > 12


def croyable(l):
    """La photo montre-t-elle la couverture ? Non si trop peu de pixels au soleil, si aucune couleur ne domine (cour, pergola, ombre coupée de soleil) ou si c'est le violet d'une tuile à l'ombre."""
    if l is None or l.npx < 60 or l.part < 0.5:
        return False
    return not (l.coul[0] < 58 and l.coul[1] > 2 and l.coul[2] < 5) or l.coul[1] > 9 and l.part > 0.7          # mais un toit rouge sombre uni existe


def pentes(b):
    """Pente de chaque volume."""
    return [m.aretes[1] if m.genre == "squelette" else float(np.hypot(m.plans[:, 0], m.plans[:, 1]).max()) for m in b.modeles]


def fichiers(b):
    """Couverture d'après les fichiers fonciers : « tuiles », « ardoises », « zinc », « beton » ou None."""
    return {"1": "tuiles", "2": "ardoises", "3": "zinc", "4": "beton"}.get(str(b.p.get("materiaux_de_la_toiture") or "")[:1]) or (b.reel.toit if getattr(b, "reel", None) else None)


def pierre_fendue(b, l, pente, toit, accole=False):
    """Église, château ou mairie couverts d'ardoise ou de lauze à toute altitude (Villefranche, Serrabone, châteaux des vignobles) : un toit pentu, sans une tuile sur la photo, gris bleu ou sombre des deux côtés.
    Une chapelle romane a aussi des lauzes grises ou verdies de lichen. L'ombre, violette, une tôle claire et unie et des tuiles vernies vertes n'en sont pas. Règle réglée sur le relevé des 1 113
    monuments et mairies du département, photo contre jeu (essais/mesures/monuments_toits.py) : elle en change 28. accole : corps de bâtiment sans nom dans les fichiers, collé à une église ou
    à un château déjà reconnu (la nef et l'enceinte de Villefranche) ; ses bords mordent souvent sur les tuiles d'à côté."""
    sacre = b.p.get("nature") in ("Eglise", "Chapelle")
    if not (sacre or b.p.get("nature") in NOBLES or b.mairie or b.public or accole) or getattr(b, "mags", None) or l is None or l.n < 60 or pente < 0.25 or b.g.area < 30 or l.pcuit > (0.2 if sacre else 0.3 if accole else 0.15) or l.vert > (0.45 if sacre else 0.2):
        return False
    L, a, c = l.uni
    if not 26 < L < (86 if sacre else 82) or a > 4.6 or a > 3 and c < -4 or l.coul[1] > 3.9 or L > 75 and l.puni > 0.9 or a < (-8 if sacre else -4.5):
        return False
    if not sacre and b.p.get("nature") not in NOBLES and (pente < 0.3 and not accole or L > 62 and not b.mairie):          # bâtiment public : les toits gris peu pentus ou clairs y sont de la tôle
        return False
    return c < (1 if toit == "tuiles" else 4) or sacre and toit != "tuiles" and a < 1.5 and math.hypot(a, c) < 9.6


def nue(b):
    """Fort, château, tour ou arènes sans une tuile sur la photo : chemins de ronde, terrasses, gradins et ruines. Leurs volumes penchés sont de la pierre, pas un toit que les tuiles des maisons voisines peuvent couvrir. Sauf un château que les fichiers disent d'ardoise, ou blanc sur la photo (zinc et ardoise au soleil, Valmy)."""
    l, n = b.lu, b.p.get("nature")
    return not b.plat and not b.fendue and n in REMPARTS and l is not None and l.n >= 25 and l.pcuit < 0.12 and fichiers(b) != "ardoises" and not (n == "Château" and l.coul[0] > 85)


def tuile(b):
    return "mecanique" if b.annee > 1960 and b.graine % 100 < (45 if b.annee < 1990 else 65) else "canal"


def grise(b, l, pente, toit):
    """(matière, Lab) d'un toit gris de montagne. L'ardoise brille : son versant au soleil sort presque blanc sur la photo et l'autre presque noir. Sa clarté est la moyenne des versants,
    jamais celle du plus clair. De la tôle : un type qui en porte, une teinte de peinture, ou un toit peu pentu et clair partout ; jamais quand les fichiers disent ardoise."""
    peint, clair = l.part > 0.45 and l.coul[0] > 58 and l.coul[2] < -9, l.bas > 66 and l.part > 0.6 and pente < 0.25
    if toit != "ardoises" and (b.type in TOLES or clair or peint):
        return "bac", np.array([min(l.coul[0], l.moy[0] + 8, CLAIR), *l.coul[1:]])
    vieux = b.type in VIEUX and (l.moy[0] > 50 or l.moy[2] > 3)
    return "lauze" if vieux else "ardoise", np.array([np.clip(l.moy[0] + 4, 46, 70), np.clip(l.moy[1], -3, 2), np.clip(l.moy[2], -11, 9)])


def cuisson(l, expo):
    """Teinte Lab d'un toit de terre cuite. Une photo surexposée (expo : clarté en trop, lue sur le bitume du bloc) délave les tuiles : sur 32 blocs, la médiane des toits perd 0,6 en a* et 1,0 en b* par point de
    clarté en trop, qu'on leur rend ; la moyenne du toit garde le rouge des creux."""
    m = l.coul if terre_cuite(l.coul) else l.cuit
    a = max(m[1], 0.5 * (m[1] + l.moy[1])) if l.pcuit > 0.5 else m[1]
    L, brule = m[0] - expo, max(0.0, m[0] - 80)                  # au-dessus de 80, le rouge de la photo est écrêté : le versant au soleil sort crème, l'autre reste orange
    return np.array([L - 0.5 * max(0, L - 76), a + 0.5 * expo + 0.4 * brule, m[2] + 0.9 * expo + 0.25 * brule])


def couverture(b, l, plat, sur, pente, toit, expo, morceau):
    """(clé de batiments_styles.TOIT, couleur Lab). l : lecture de la photo ; sur : toit plat prouvé ; toit : ce qu'en disent les fichiers (« tuiles », « ardoises »...) ou None ; morceau : volume lu à part du reste du toit."""
    m = l.coul
    cuite, vif = terre_cuite(m), math.hypot(m[1], m[2])
    if b.type == "serre":
        return "verre", m
    if plat:
        if m[0] < 58 and m[1] > 2 and m[2] < 5 or m[0] < 50 and not sur and (morceau or l.part < 0.7 or b.g.area < 100):          # à l'ombre d'un mur ou d'un arbre : on n'en garde que le gris
            m = np.array([60.0, 0.0, 5.0])
        elif m[2] < -5 and m[1] > -6 and b.type not in TOLES:    # gravier ou étanchéité grise bleuis par le ciel (immeuble des hauts de Banyuls) ; une piscine couverte, plus verte, garde sa couleur
            m = np.array([m[0], 0.3 * m[1], -2.0])
        return "dalle" if cuite or not sur or b.type in ("ville_ancien", "fort", "eglise") or b.g.area < 45 else "gravier", m
    if getattr(b, "fendue", False) and not (cuite and l.pcuit > 0.5):
        return grise(b, l, pente, toit)
    if getattr(b, "nue", False) and not cuite and l.pcuit < 0.12:
        if pierre_fendue(b, l, pente, toit):                     # le seul corps de logis couvert d'un fort (Libéria, à Villefranche)
            return grise(b, l, pente, toit)
        return "dalle", np.array([60.0, 0.0, 5.0]) if m[0] < 58 and m[2] < 5 else m
    if cuite:
        if b.alt > 1000 and b.type in ("grange", "hangar", "agricole", "abri", "annexe") and toit != "tuiles":
            return "bac", m                                      # tôle rouillée des granges
        return tuile(b), cuisson(l, expo)
    if b.alt > ARDOISES or toit == "ardoises":
        return grise(b, l, pente, toit)
    if l.pcuit > 0.35:                                           # panneaux solaires, véranda ou lucarnes posés sur un toit de tuiles
        return tuile(b), cuisson(l, expo)
    if toit != "tuiles" and (b.type in TOLES or b.type in ("annexe", "abri", "grange") and (vif < 9 or m[2] < 5)):
        return "bac", np.array([min(m[0], CLAIR), *m[1:]])
    if pente < TERRASSE:
        return "gravier" if b.g.area > 45 else "dalle", m
    if m[0] > 78 and (toit == "tuiles" and not morceau and m[2] > 3 or pente > 0.2 and m[1] > 1.5 and m[2] > 5.5):          # tuile claire, délavée par la photo
        return tuile(b), np.array([78.0, max(m[1], 6.0), max(m[2], 13.0)])
    if m[2] < -4 or m[1] < -4 or m[0] > 80 and vif < 10:
        return "bac", np.array([min(m[0], CLAIR), *m[1:]])       # tôle laquée, bac blanc, véranda ou panneaux sur tout le toit
    if vif < 10 and m[1] < 3:
        if b.alt > VALLEES and b.type in MAISONS:
            return grise(b, l, pente, toit)
        if toit != "tuiles" and (b.annee < 1960 or b.type not in MAISONS):
            return "bac", m                                      # plaques de fibrociment
    return tuile(b), np.array([m[0], max(m[1], 0.0), max(m[2], 6.0 if m[1] > 4 else 1.0)])          # vraie tuile grise ou brune


# ---------- ce que l'écran fait d'une couleur ----------
def affiche(m, mat=None):
    """Ce que l'écran montre, au soleil, d'une couleur de base Lab (n, 3). Mesuré sur 1 400 toits de onze captures (v2/essais/mesures/toits_ecran.py) : la lumière dorée et la courbe de contraste
    poussent un rouge jaune vers le jaune et un rouge sans jaune vers le rose, et tassent les clairs."""
    L, a, b = np.moveaxis(np.asarray(m, float), -1, 0)
    if mat in GRISES:
        return np.stack([1.1 * L + 2.0, 1.15 * a + 0.04 * b + 0.7, 1.2 * b + 2.0], -1)
    if mat == "bac":
        return np.stack([0.95 * L + 7.0, a, b + 0.5], -1)
    if mat in ("dalle", "gravier"):
        return np.stack([0.77 * L + 15.8, 0.68 * a + 0.05 * b + 0.6, 0.91 * b + 2.6], -1)
    return np.stack([0.931 * L - 0.502 * np.maximum(L - 76, 0) + 5.3, 0.399 * a + 0.155 * b - 0.2007 * np.maximum(L, 45) + 0.01418 * a * a + 0.0065 * a * b - 0.01204 * b * b + 16.96, 0.878 * b + 0.134 * a + 0.0007 * b * b + 3.15], -1)


def teinte(m, r, mat=None):
    """Couleur de base sRGB d'une couleur Lab vue sur la photo : celle que l'écran montrera pareille (inverse d'affiche)."""
    but = np.array([m[0], m[1], m[2] * (0.8 if mat in GRISES else 1.0) + 0.5])
    c = np.array(m, float)
    for _ in range(14):
        c = np.clip(c + 0.8 * (but - affiche(c, mat)), [20, -30, -40] if mat not in TUILES else [20, -8, -4], [96, 45, 50])          # hors des couleurs mesurées, l'inverse n'a plus de sens
    c[0] = np.clip(c[0], 28, 90) * r.uniform(0.985, 1.015)
    return np.clip(photo20.rvb(c), 0.03, 0.97)


def de_loin(m):
    """Couleur moyenne d'un toit une fois sa matière posée (toitB, rendu/batiments_fs.glsl) : ce que doit porter une boîte lointaine, sans matière."""
    c = np.asarray(m.col, float)
    return np.clip((c ** 2.2 * [0.975, 0.965, 0.92]) ** (1 / 2.2), 0, 1) if getattr(m, "mat", None) in TUILES else c


# ---------- tout le bloc ----------
def sans_photo(L):
    """Toit caché par un arbre, à l'ombre, ou dont la photo ne dit rien de sûr : couleur médiane des plus proches toits de même forme. Pose aussi b.fendue (église ou château d'ardoise) et b.nue (terrasses d'un fort), que les voisins n'ont pas à corriger."""
    from scipy.spatial import cKDTree
    from shapely.strtree import STRtree
    juge = lambda b, accole=False: not b.plat and pierre_fendue(b, b.lu, float(np.average(pentes(b), weights=[m.Q.area + 1e-6 for m in b.modeles])), fichiers(b), accole)
    for b in L:
        b.fendue = juge(b)
    N = [b.g.buffer(0.6) for b in L if b.fendue and b.p.get("nature") in NOBLES]
    for b in [L[i] for i in np.unique(STRtree([b.g for b in L]).query(N, predicate="intersects")[1])] if N else ():
        b.fendue = b.fendue or b.p.get("nature") not in NOBLES and juge(b, True)
    for b in L:
        b.nue = nue(b)
    franc = lambda b: b.p.get("nature") in NOBLES and b.lu.n >= 60 and b.lu.puni > 0.7 and b.lu.pcuit < 0.05 and b.lu.vert < 0.2 and b.lu.uni[0] > 58          # toit d'église clair et uni, sans une tuile : la photo suffit
    sur = [b.fendue or b.nue or b.lu is not None and b.lu.npx >= 40 and (b.plat or franc(b) or terre_cuite(b.lu.coul) or b.lu.pcuit > 0.35 or croyable(b.lu) or b.alt > ARDOISES) for b in L]
    vus = [b for b, k in zip(L, sur) if k]
    for plat in (False, True):
        V = [b for b in vus if b.plat == plat and not b.fendue] or vus
        T = cKDTree([[b.x, b.y] for b in V]) if V else None
        for b, k in zip(L, sur):
            if k or b.plat != plat:
                continue
            j = np.atleast_1d(T.query([b.x, b.y], k=min(7, len(V)))[1]) if T else []
            m, moy = (np.median(c, 0) for c in zip(*[(l.coul if terre_cuite(l.coul) or l.pcuit < 0.35 else l.cuit, l.moy) for l in (V[i].lu for i in j)])) if len(j) else (np.array([70.0, 14.0, 20.0]),) * 2
            b.lu = photo20.Lecture.supposee(m, moy)
            b.coul = m


def habille(ctx, b):
    """Pose b.toit, b.coltoit, et la matière et la couleur de chaque volume."""
    r, toit = ctx.alea(b.x, b.y, 7), fichiers(b)
    pierre = b.type in ("fort", "eglise")

    def pose(l, plat, sur, pente, morceau=False):
        mat, m = couverture(b, l, plat, sur, pente, toit, ctx.expo, morceau)
        if mat == "verre":
            return mat, VERRE
        col = teinte(m, r, mat)
        if pierre and mat == "dalle":                            # terrasse de château ou de tour : la pierre de ses murs
            col = 0.5 * col + 0.5 * b.col
        return mat, col
    P = pentes(b)
    aire = sum(m.Q.area for m in b.modeles) or 1
    b.toit, b.coltoit = pose(b.lu, b.plat, any(m.sur for m in b.modeles), sum(p * m.Q.area for p, m in zip(P, b.modeles)) / aire)
    for m, p in zip(b.modeles, P):
        plat = m.genre == "plat"
        seul = len(b.modeles) > 1 and m.Q.area > 6 and a_part(b, m, plat)
        m.mat, m.col = pose(m.lu if seul else b.lu, plat, m.sur, p, seul) if seul or plat != b.plat else (b.toit, b.coltoit)


def a_part(b, m, plat):
    """Ce volume a-t-il sa couleur à lui ? Il faut que la photo y soit sûre, et que l'écart ne soit pas celui d'un versant à l'ombre."""
    l, t = m.lu, b.lu
    if l is None or l.npx < (25 if terre_cuite(l.coul) and l.pcuit > 0.5 else 60):
        return False
    teintes = math.hypot(*(l.coul - t.coul)[1:]) > 9
    if plat:
        return teintes or abs(l.coul[0] - t.coul[0]) > 22
    if b.alt > ARDOISES and not terre_cuite(l.coul):
        return teintes and l.part > 0.45 and (l.coul[0] > 45 or m.Q.area > 60)
    return (teintes or abs(l.coul[0] - t.coul[0]) > 22) and (terre_cuite(l.coul) or l.pcuit > 0.35 or croyable(l) and (m.Q.area > 20 or not terre_cuite(t.coul)))
