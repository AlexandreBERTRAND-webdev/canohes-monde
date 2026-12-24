"""Matière et couleur des toits, d'après la couleur dominante lue à 20 cm (batiments_preuves), les fichiers fonciers, le type et l'altitude.
Rien n'est tiré au sort, sauf canal ou mécanique quand rien ne les distingue. Un volume qui n'a ni la forme ni la teinte du reste du toit garde les siennes (Modele.mat, Modele.col)."""
import math
import numpy as np
import photo20

TUILES = ("canal", "mecanique")
VERRE = np.array([0.80, 0.88, 0.88])
VIEUX = ("grange", "montagne_ancien", "eglise", "fort", "grange_plaine", "ville_ancien")


def terre_cuite(m):
    """Couleur de tuile ou de carreau de terre cuite, claire ou vive (Lab corrigé)."""
    return m is not None and m[1] > 4 and m[2] > 7 and math.hypot(m[1], m[2]) > 12


def matiere(b, m, plat, sur, toit):
    """Couverture : clé de batiments_styles.TOIT. m : dominante Lab ; sur : toit plat prouvé ; toit : ce qu'en disent les fichiers (« tuiles », « ardoises »...) ou None."""
    cuite, gris = terre_cuite(m), math.hypot(m[1], m[2]) < 9
    if b.type == "serre":
        return "verre"
    if plat:
        return "dalle" if cuite or not sur or b.type in ("ville_ancien", "fort", "eglise") or b.g.area < 45 else "gravier"
    if cuite:
        if b.alt > 1000 and b.type in ("grange", "hangar", "agricole", "abri", "annexe") and toit != "tuiles":
            return "bac"                                         # tôle rouillée des granges
        return "mecanique" if b.annee > 1960 and b.graine % 100 < (45 if b.annee < 1990 else 65) else "canal"
    if b.alt > 850 or toit == "ardoises":
        if m[0] > 74 or b.type in ("hangar", "agricole", "commerce") and toit != "ardoises":
            return "bac"
        return "lauze" if b.type in VIEUX and (m[0] > 50 or m[2] > 3) else "ardoise"
    if b.type in ("hangar", "commerce", "agricole", "annexe", "abri", "grange") and toit != "tuiles" and (gris or m[2] < 5):
        return "bac"
    return "canal" if b.annee < 1960 or b.graine % 100 < 50 else "mecanique"


def affiche(m):
    """Ce que l'écran montre, au soleil, d'une couleur de base Lab (n, 3). Mesuré sur 770 toits de cinq captures : plaine, Perpignan, Conflent, Cerdagne (v2/essais/mesures/toits_ecran.py).
    La lumière dorée et la courbe de contraste poussent un rouge jaune vers le jaune, et un rouge sans jaune vers le rose."""
    L, a, b = np.moveaxis(np.asarray(m, float), -1, 0)
    return np.stack([0.87 * L + 10.5, 0.686 * a + 0.151 * b - 0.092 * L + 7.5 + 0.01 * a * a + 0.0035 * a * b - 0.0137 * b * b, 1.06 * b - 0.1 * a + 0.015 * L + 2.0], -1)


def teinte(m, r):
    """Couleur de base sRGB d'une dominante Lab : celle que l'écran montrera comme la photo (inverse d'affiche), un rien plus chaude, car dans la lumière du jeu un gris est déjà doré."""
    L, a, b = float(np.clip((m[0] - 10.5) / 0.87, 28, 90)) * r.uniform(0.985, 1.015), m[1], m[2]
    for _ in range(12):
        _, va, vb = affiche((L, a, b))
        a, b = a + 0.8 * (0.95 * m[1] + 0.3 - va), b + 0.8 * (m[2] + 1.5 - vb)
    return np.clip(photo20.rvb(np.array([L, a, b])), 0.03, 0.97)


def de_loin(m):
    """Couleur moyenne d'un toit une fois sa matière posée (toitB, rendu/batiments_fs.glsl) : ce que doit porter une boîte lointaine, sans matière."""
    c = np.asarray(m.col, float)
    return np.clip((c ** 2.2 * [0.975, 0.965, 0.92]) ** (1 / 2.2), 0, 1) if getattr(m, "mat", None) in TUILES else c


def sans_photo(L):
    """Toit caché par un arbre ou dans l'ombre : couleur médiane des plus proches toits de même forme."""
    from scipy.spatial import cKDTree
    vus = [b for b in L if b.coul is not None and b.npx >= 40]
    for plat in (False, True):
        V = [b for b in vus if b.plat == plat] or vus
        T = cKDTree([[b.x, b.y] for b in V]) if V else None
        for b in L:
            if (b.coul is None or b.npx < 40) and b.plat == plat:
                k = np.atleast_1d(T.query([b.x, b.y], k=min(7, len(V)))[1]) if T else []
                b.coul = np.median([V[j].coul for j in k], 0) if len(k) else np.array([70.0, 14.0, 20.0])


def habille(ctx, b):
    """Pose b.toit, b.coltoit, et la matière et la couleur de chaque volume."""
    r, reel = ctx.alea(b.x, b.y, 7), ctx.reel(b.p)
    toit = {"1": "tuiles", "2": "ardoises", "3": "zinc", "4": "beton"}.get(str(b.p.get("materiaux_de_la_toiture") or "")[:1]) or (reel.toit if reel else None)
    pierre = b.type in ("fort", "eglise")

    def pose(m, plat, sur):
        mat, col = matiere(b, m, plat, sur, toit), teinte(m, r)
        if mat == "verre":
            col = VERRE
        elif pierre and mat == "dalle":                          # terrasse de château ou de tour : la pierre de ses murs
            col = 0.5 * col + 0.5 * b.col
        return mat, col
    b.toit, b.coltoit = pose(b.coul, b.plat, any(m.sur for m in b.modeles))
    for m in b.modeles:
        plat = m.genre == "plat"
        a_part = len(b.modeles) > 1 and m.npx >= 60 and m.Q.area > 6 and (np.hypot(*(m.coul - b.coul)[1:]) > 9 or abs(m.coul[0] - b.coul[0]) > 22)
        m.mat, m.col = pose(m.coul if a_part else b.coul, plat, m.sur) if a_part or plat != b.plat else (b.toit, b.coltoit)
