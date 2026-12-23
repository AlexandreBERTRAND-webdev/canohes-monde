"""Modèles du décor faits pour Blender : gens attablés, terrasses, deux-roues, plantes, marchés, plage, lampadaires, portails et piliers.
Avant = +X, haut = +Z, mètres. Les couleurs marquées « teinte » viennent de l'objet posé dans le jeu."""
import math
import numpy as np
from decor_outils import M, PI, beton, bois, metal, peint, pierre, toile

ANTHRACITE, ACIER = 0x33393D, 0xA7ADB0
PEAUX = (0xE0AC8A, 0xC68A64, 0x8A5A3C, 0xE8BC9C)
CHEVEUX = (0x2A1D14, 0x5B3A22, 0x1A1512, 0xA87B45, 0x9A9A98)
MODELES = {}


def modele(nom, **o):
    def pose(f):
        MODELES[nom] = (f, o)
        return f
    return pose


# ---------------------------------------------------------------- gens

def personne(m, P, tri, haut, bas, peau=0, cheveux=0, long=False, bras_nus=True, jambes_nues=False, chaussure=0x2B2622, chapeau=None, jupe=False):
    """Un corps d'un seul tenant à partir de ses articulations. P : bassin, cou, tete, epaule, coude, main, genou, cheville (paires gauche/droite [g, d])."""
    sk, ha, ba = M(PEAUX[peau], 0.75), haut, bas
    ch = M(CHEVEUX[cheveux], 0.8)
    b, c, t = (np.array(P[k], float) for k in ("bassin", "cou", "tete"))
    haut_dos = c + (b - c) * 0.2
    C = [(b, b + (c - b) * 0.45, 0.125, 0.115, ba), (b + (c - b) * 0.3, haut_dos, 0.128, 0.13, ha), (c + (b - c) * 0.08, c, 0.07, 0.052, ha), (c, t, 0.05, 0.05, sk),
         (t + [0.012, 0, 0.035], t + [0.016, 0, -0.035], 0.093, 0.078, sk), (t + [-0.024, 0, 0.05], t + [-0.034, 0, 0.0], 0.1, 0.092, ch)]
    if long:
        C.append((t + [-0.06, 0, 0.0], t + [-0.085, 0, -0.2], 0.08, 0.055, ch))
    for k, s in ((0, 1), (1, -1)):
        e, co, ma, g, v = (np.array(P[n][k], float) for n in ("epaule", "coude", "main", "genou", "cheville"))
        h = b + [0.0, 0.085 * s, -0.01]
        C += [(haut_dos, e, 0.09, 0.062, ha), (e, e + (co - e) * 0.55, 0.06, 0.054, ha), (e + (co - e) * 0.5, co, 0.044, 0.04, sk if bras_nus else ha), (co, ma, 0.04, 0.03, sk if bras_nus else ha), (ma, ma + (ma - co) * 0.22, 0.034, 0.03, sk)]
        cu = (h, g, 0.092 if not jupe else 0.11, 0.066 if not jupe else 0.1, ba)
        C += [cu, (g, v, 0.056, 0.042, sk if jambes_nues or jupe else ba), (v + [0.0, 0, -0.03], v + [0.15, 0, -0.045], 0.044, 0.036, M(chaussure, 0.7))]
    m.corps(C, tri)
    if chapeau is not None:
        m.tour([(0.2, 0), (0.205, 0.012), (0.11, 0.02), (0.1, 0.1), (0.07, 0.125), (0, 0.13)], M(chapeau, 0.9, 0, 0, "toile"), 14, tuple(t + [-0.01, 0, 0.055]))


ASSIS = dict(bassin=(0, 0, 0.56), cou=(-0.05, 0, 1.03), tete=(-0.03, 0, 1.2), epaule=[(-0.05, 0.185, 0.96), (-0.05, -0.185, 0.96)], coude=[(0.05, 0.25, 0.73), (0.05, -0.25, 0.73)],
             main=[(0.31, 0.13, 0.79), (0.31, -0.13, 0.79)], genou=[(0.43, 0.11, 0.54), (0.43, -0.11, 0.54)], cheville=[(0.4, 0.12, 0.085), (0.4, -0.12, 0.085)])
CHEMISE = lambda c=0xFFFFFF: M(c, 0.88, teinte=True)


@modele("assis_homme")
def _(m):
    personne(m, {**ASSIS, "main": [(0.27, 0.1, 0.8), (0.17, -0.12, 1.02)], "coude": [(0.05, 0.25, 0.73), (0.13, -0.24, 0.76)]}, 1100, CHEMISE(), M(0x3A4560, 0.9), 0, 1)
    if m.fin:                                                      # un verre à la main
        m.cyl(0.03, 0.12, M(0xD9912B, 0.15), (0.21, -0.13, 1.0), 10, r1=0.036)


@modele("assis_femme")
def _(m):
    personne(m, {**ASSIS, "main": [(0.3, 0.1, 0.79), (0.3, -0.06, 0.79)], "genou": [(0.42, 0.05, 0.55), (0.42, -0.07, 0.55)], "cheville": [(0.36, 0.02, 0.085), (0.47, -0.1, 0.1)]}, 1100, CHEMISE(), M(0xE9E4DA, 0.9), 3, 3, long=True, jupe=True, chaussure=0xB08A60)


@modele("assis_age")
def _(m):
    personne(m, {**ASSIS, "cou": (-0.02, 0, 1.0), "tete": (0.03, 0, 1.16)}, 1100, CHEMISE(), M(0x6B6455, 0.9), 0, 4, bras_nus=False, chapeau=0xD8C79A)


@modele("assis_enfant")
def _(m):
    P = {k: (np.array(v, float) * [0.72, 0.74, 0.66] + [0.02, 0, 0.17]).tolist() for k, v in ASSIS.items() if k not in ("genou", "cheville")}
    P["tete"][2] += 0.045
    P["genou"], P["cheville"] = [(0.3, 0.08, 0.5), (0.3, -0.08, 0.5)], [(0.33, 0.08, 0.2), (0.27, -0.08, 0.2)]
    personne(m, P, 900, CHEMISE(), M(0x2F5D8A, 0.9), 3, 1, jambes_nues=True, chaussure=0xE8E4DA)


@modele("vendeur")
def _(m):
    P = dict(bassin=(0, 0, 0.95), cou=(0, 0, 1.43), tete=(0.015, 0, 1.6), epaule=[(0, 0.19, 1.36), (0, -0.19, 1.36)], coude=[(0.06, 0.25, 1.1), (0.06, -0.25, 1.1)], main=[(0.3, 0.16, 1.02), (0.28, -0.2, 1.08)],
             genou=[(0.02, 0.1, 0.5), (0.01, -0.1, 0.5)], cheville=[(-0.01, 0.11, 0.085), (-0.01, -0.11, 0.085)])
    personne(m, P, 1100, CHEMISE(), M(0x2E3338, 0.9), 1, 0)


@modele("allonge")
def _(m):
    """Vacancier allongé sur sa serviette, tête vers -X."""
    P = dict(bassin=(0, 0, 0.13), cou=(-0.5, 0, 0.16), tete=(-0.68, 0, 0.2), epaule=[(-0.42, 0.19, 0.13), (-0.42, -0.19, 0.13)], coude=[(-0.18, 0.3, 0.08), (-0.55, -0.4, 0.09)], main=[(0.05, 0.27, 0.07), (-0.76, -0.24, 0.1)],
             genou=[(0.42, 0.1, 0.12), (0.36, -0.1, 0.36)], cheville=[(0.84, 0.13, 0.07), (0.6, -0.11, 0.07)])
    peau = M(PEAUX[1], 0.6)
    personne(m, P, 900, peau, M(0xFFFFFF, 0.85, teinte=True), 1, 0, jambes_nues=True, chaussure=PEAUX[1])
    m.boite(1.9, 0.86, 0.02, (0.03, 0, 0.005), M(0xF0E9D6, 0.95, 0, 0, "toile"), 0)
    for x in (-0.6, 0.0, 0.6):
        m.boite(0.12, 0.86, 0.022, (x, 0, 0.005), M(0xFFFFFF, 0.95, 0, 0, "toile", True), 0)


# ---------------------------------------------------------------- terrasses

def chaise(m, x, y, a, t):
    """Chaise de bistrot : tube et assise tressée, tournée vers l'angle a."""
    c, s = math.cos(a), math.sin(a)
    R = lambda u, v, z: (x + c * u - s * v, y + s * u + c * v, z)
    tb = metal(0x59606A, 0.35)
    if m.niv < 2:
        m.tour([(0, 0), (0.19, 0), (0.205, 0.012), (0.2, 0.026), (0, 0.03)], t, 14, R(0.01, 0, 0.445))
        for v in (-0.17, 0.17):
            m.tuyau([R(-0.2, v * 0.9, 0.86), R(-0.17, v, 0.45), R(-0.2, v * 1.12, 0)], 0.0115, tb, 5, 2)
            m.tuyau([R(0.15, v * 0.85, 0.45), R(0.19, v, 0)], 0.0115, tb, 5)
    else:
        m.boite(0.38, 0.36, 0.45, (x, y, 0), t, 0, (0, 0, a))
    G = [[R(-0.215 + 0.055 * abs(w) ** 2 * 1.1 - 0.02 * (z - 0.62), 0.19 * w, z) for w in np.linspace(-1, 1, m.seg(7, 2))] for z in (0.6, 0.72, 0.86)]
    m.nappe(G, t, double=True)


def verre(m, x, y, z, c):
    m.cyl(0.028, 0.11, M(c, 0.12), (x, y, z), 8, r1=0.034)


def table_ronde(m, r=0.36):
    pied = metal(0x3B4146)
    m.tour([(0.24, 0), (0.23, 0.018), (0.05, 0.04), (0.028, 0.07), (0.028, 0.7), (0.06, 0.725)], pied, 14)
    m.tour([(0, 0.722), (r - 0.01, 0.725), (r, 0.735), (r, 0.75), (r - 0.012, 0.757), (0, 0.757)], M(0xE4DCCB, 0.35), 22)
    if m.fin:
        verre(m, 0.12, 0.1, 0.757, 0xD88A2C); verre(m, -0.13, -0.08, 0.757, 0xB8322A)
        m.cyl(0.036, 0.16, M(0xCFE0E2, 0.1), (0.02, -0.17, 0.757), 9, r1=0.03)
        m.cyl(0.045, 0.02, peint(0xF2F0EA), (-0.12, 0.16, 0.757), 10)


@modele("cafe_table")
def _(m):
    table_ronde(m)
    for a in (0, PI):
        chaise(m, 0.66 * math.cos(a), 0.66 * math.sin(a), a + PI, M(0xFFFFFF, 0.6, 0, 0, "toile", True))


@modele("cafe_grande")
def _(m):
    p = metal(0x3B4146)
    m.boite(1.2, 0.72, 0.03, (0, 0, 0.725), M(0xC79A63, 0.5, 0, 0, "bois"), 0.008)
    for x in (-0.42, 0.42):
        m.cyl(0.028, 0.7, p, (x, 0, 0.02), 8)
        m.boite(0.07, 0.56, 0.025, (x, 0, 0), p, 0.006)
    if m.fin:
        for x, y in ((-0.35, 0.2), (0.35, 0.2), (-0.35, -0.2), (0.35, -0.2)):
            m.tour([(0, 0), (0.08, 0.004), (0.12, 0.018), (0.115, 0.02), (0.07, 0.008), (0, 0.007)], peint(0xF4F2EC), 14, (x, y, 0.755))
            verre(m, x + 0.12 * np.sign(-x), y * 0.4, 0.755, 0xCFE0E2)
        m.cyl(0.036, 0.2, M(0x2C4A2E, 0.15), (0, 0, 0.755), 9)
        m.cyl(0.014, 0.1, M(0x2C4A2E, 0.15), (0, 0, 0.95), 7)
    for x in (-0.33, 0.33):
        for s in (1, -1):
            chaise(m, x, 0.66 * s, -s * PI / 2, M(0xFFFFFF, 0.6, 0, 0, "toile", True))


@modele("parasol_cafe")
def _(m):
    """Grand parasol carré de terrasse, lambrequin et pied lesté."""
    mat, t, r = bois(0xC9AE84), toile(0xFFFFFF, True), 1.45
    m.boite(0.5, 0.5, 0.07, (0, 0, 0), beton(0x8E8C86), 0.012)
    m.cyl(0.026, 2.62, mat, (0, 0, 0.05), 8)
    n = m.seg(6, 1)
    for k in range(4):
        a, b = k * PI / 2 + PI / 4, (k + 1) * PI / 2 + PI / 4
        A, B = (np.array([math.cos(q), math.sin(q)]) * r * math.sqrt(2) for q in (a, b))
        G = []
        for i in range(n + 1):
            s = i / n
            q = [A * s + (B - A) * s * j / 4 for j in range(5)]
            G.append([[*p, 2.62 - 0.5 * s ** 0.85 - 0.05 * s * math.sin(PI * j / 4)] for j, p in enumerate(q)])
        G.append([[*(A + (B - A) * j / 4) * 1.005, 2.12 - 0.2 - (0.05 * math.sin(PI * j / 4))] for j in range(5)])
        m.nappe(G, t, double=True)
        if m.fin:
            m.tuyau([(0, 0, 2.3), (*(A * 0.55), 2.33)], 0.009, mat, 4)
            m.tuyau([(0, 0, 2.59), (*(A * 0.97), 2.115)], 0.009, mat, 4)
    m.tour([(0.02, 2.6), (0.035, 2.64), (0.02, 2.7), (0, 2.72)], mat, 8)


@modele("chevalet")
def _(m):
    """Ardoise de trottoir : menu du jour, deux faces."""
    cadre, ard = bois(0x7A4B28), M(0x23282A, 0.75)
    for s in (1, -1):
        r = (0, -0.2 * s, 0)
        m.boite(0.025, 0.6, 1.02, (0.13 * s, 0, 0.5), cadre, 0.006, r)
        m.boite(0.01, 0.5, 0.8, (0.148 * s, 0, 0.53), ard, 0, r)
        if m.fin:
            for i, w in enumerate((0.3, 0.38, 0.26, 0.36, 0.3)):
                m.boite(0.004, w, 0.02, ((0.157 - (0.18 - i * 0.12) * 0.2) * s, 0, 0.53 + 0.25 - i * 0.12), M(0xE8E4D6 if i else 0xE8B84A, 0.9), 0, r)


@modele("jardiniere")
def _(m):
    """Bac long de terrasse planté de lauriers bas."""
    m.boite(1.1, 0.36, 0.42, (0, 0, 0), M(0x59524A, 0.7, 0, 0, "bois"), 0.015)
    m.boite(1.02, 0.28, 0.02, (0, 0, 0.405), M(0x3A2B1E, 1), 0)
    m.feuillage([((x, 0, 0.62), (0.26, 0.22, 0.24)) for x in (-0.34, 0.0, 0.34)], M(0x4E6B32, 0.8), 80, 0.1, 5, M(0xD9486A, 0.7))


@modele("pot_fleurs")
def _(m):
    m.tour([(0, 0), (0.15, 0), (0.24, 0.36), (0.265, 0.37), (0.265, 0.43), (0.23, 0.43), (0.21, 0.38), (0, 0.38)], M(0xB5653F, 0.85, 0, 0, "enduit"), 16)
    m.feuillage([((0, 0, 0.6), (0.31, 0.31, 0.23))], M(0x55733A, 0.8), 150, 0.1, 3, M(0xC92B2B, 0.7))


@modele("pot_olivier")
def _(m):
    m.tour([(0, 0), (0.22, 0), (0.33, 0.44), (0.36, 0.46), (0.36, 0.54), (0.31, 0.54), (0.29, 0.48), (0, 0.48)], M(0xC27A50, 0.85, 0, 0, "enduit"), 18)
    m.tuyau([(0, 0, 0.45), (0.03, 0.02, 0.8), (-0.02, 0.03, 1.15), (0.01, 0, 1.4)], (0.04, 0.025), bois(0x6B5B47), 7, 2)
    m.feuillage([((0, 0.05, 1.6), (0.42, 0.4, 0.36)), ((0.16, -0.18, 1.42), (0.28, 0.26, 0.24))], M(0x7D8B62, 0.8), 190, 0.11, 7)


@modele("pot_boule")
def _(m):
    m.extrude([(-0.2, 0), (0.2, 0), (0.25, 0.46), (-0.25, 0.46)], 0.46, M(0x4A4F53, 0.6), b=0.02)
    m.cyl(0.02, 0.3, bois(0x6B5B47), (0, 0, 0.44), 6)
    m.feuillage([((0, 0, 0.94), (0.3, 0.3, 0.3))], M(0x3F5F2C, 0.8), 230, 0.075, 9)


# ---------------------------------------------------------------- commerces et marchés

FRUITS = (0xE5791E, 0xC4281E, 0x7FA62E, 0xE8C32A, 0x6B2A4A, 0xD8D27A)


def cagette(m, x, y, z, c, graine, incl=0.0):
    b = bois(0xCDA873)
    if not m.fin:
        m.boite(0.5, 0.34, 0.1, (x, y, z), b, 0); m.boite(0.46, 0.3, 0.05, (x, y, z + 0.09), M(FRUITS[c], 0.6), 0)
        return
    m.boite(0.5, 0.34, 0.03, (x, y, z), b, 0, (0, incl, 0))
    for v in (-0.17, 0.17):
        m.boite(0.5, 0.015, 0.12, (x, y + v, z), b, 0)
    for u in (-0.25, 0.25):
        m.boite(0.015, 0.34, 0.12, (x + u, y, z), b, 0)
    g = np.random.default_rng(graine)
    m.boite(0.47, 0.31, 0.02, (x, y, z + 0.07), M(FRUITS[c], 0.6), 0)
    for i in range(4):
        for j in range(3):
            m.boule(0.058 * g.uniform(0.9, 1.1), M(FRUITS[c], 0.4), (x - 0.175 + i * 0.117 + g.uniform(-.01, .01), y - 0.11 + j * 0.11, z + 0.1 + g.uniform(0, 0.02)), 5)


@modele("cagettes")
def _(m):
    """Étalage de primeur en gradins, face à la rue."""
    b = bois(0x8A6238)
    for i, (x, z) in enumerate(((0.32, 0.42), (-0.05, 0.62), (-0.42, 0.82))):
        m.boite(0.04, 2.0, z, (x + 0.24, 0, 0), b, 0.005)
        for k, y in enumerate((-0.76, -0.38, 0.0, 0.38, 0.76)):
            if i == 2 and k == 1:
                continue
            cagette(m, x, y, z, (i * 2 + k) % 6, i * 7 + k)


def table_etal(m, y0, y1, nappe):
    m.boite(0.95, y1 - y0, 0.035, (0, (y0 + y1) / 2, 0.82), bois(0xA98A5C), 0.005)
    m.boite(0.02, y1 - y0, 0.72, (0.47, (y0 + y1) / 2, 0.1), nappe, 0)


@modele("etal")
def _(m):
    """Stand de marché de 3 m : barnum rayé, cagettes de fruits et légumes."""
    t, tb = toile(0xFFFFFF, True), metal(0xC9CDCF, 0.35)
    blanc = toile(0xF4F1E8)
    for x in (-1.0, 1.0):
        for y in (-1.45, 1.45):
            m.tuyau([(x, y, 0), (x, y, 2.35 if x < 0 else 2.05)], 0.02, tb, 6)
    n = 10 if m.niv < 2 else 5
    Y = np.linspace(-1.55, 1.55, n + 1)
    for k in range(n):
        q = t if k % 2 == 0 else blanc
        a, b = Y[k], Y[k + 1]
        G = [[(-1.1, a, 2.36), (-1.1, b, 2.36)], [(0, a, 2.3), (0, b, 2.3)], [(1.15, a, 2.05), (1.15, b, 2.05)], [(1.18, a, 1.84), (1.18, b, 1.84)]]
        m.nappe(G, q, double=True)
    table_etal(m, -1.4, 1.4, toile(0x3E6B45))
    for i, x in enumerate((0.24, -0.16)):
        for k, y in enumerate((-1.12, -0.56, 0.0, 0.56, 1.12)):
            cagette(m, x, y, 0.86 + i * 0.1, (i * 3 + k) % 6, i * 5 + k)
    if m.niv < 2:
        m.boite(0.34, 0.26, 0.12, (-0.5, 0.4, 0.86), peint(0x3A4348), 0.02)


@modele("etal_tissus")
def _(m):
    """Stand de marché : paniers, tissus à rayures catalanes et poteries."""
    t, tb = toile(0xFFFFFF, True), metal(0xC9CDCF, 0.35)
    for x in (-1.0, 1.0):
        for y in (-1.45, 1.45):
            m.tuyau([(x, y, 0), (x, y, 2.3)], 0.02, tb, 6)
    n = m.seg(4, 2)
    for s in (1, -1):                                              # toit à deux pans
        G = [[(1.15 * i / n * s, y, 2.75 - 0.5 * i / n) for y in (-1.55, 0, 1.55)] for i in range(n + 1)]
        m.nappe(G + [[(1.17 * s, y, 2.05) for y in (-1.55, 0, 1.55)]], t, double=True)
    table_etal(m, -1.4, 1.4, toile(0xE9DFC8))
    g = np.random.default_rng(4)
    for k in range(7):                                             # piles de linge rayé
        y = -1.2 + k * 0.34
        for j in range(1 if m.niv == 2 else 3):
            m.boite(0.3, 0.27, 0.05, (0.2, y, 0.86 + j * 0.052), toile((0xC4281E, 0xE8B92A, 0x2F5D8A, 0xF0EADC, 0x3E7A4A)[(k + j) % 5]), 0.012)
    for k in range(4):                                             # poteries vernissées
        m.tour([(0, 0), (0.07, 0), (0.12, 0.1), (0.08, 0.2), (0.09, 0.23), (0.07, 0.23), (0, 0.18)], M((0x2F6B5A, 0xC98A2B, 0x9A3B22, 0x2C5C8A)[k], 0.2), 12, (-0.22, -1.1 + k * 0.32, 0.86))
    for k in range(3):                                             # paniers d'osier
        m.tour([(0, 0), (0.16, 0), (0.21, 0.18), (0.19, 0.18), (0, 0.04)], M(0xB98A4C, 0.9, 0, 0, "toile"), 12, (-0.2, 0.35 + k * 0.42, 0.86))
        if m.fin:
            m.tuyau([(-0.2, 0.17 + k * 0.42, 1.03), (-0.2, 0.35 + k * 0.42, 1.24), (-0.2, 0.53 + k * 0.42, 1.03)], 0.012, bois(0x9A6E38), 5, 3)


@modele("presentoir")
def _(m):
    """Tourniquet de cartes postales."""
    m.tour([(0.24, 0), (0.22, 0.03), (0.02, 0.05), (0.018, 1.72), (0, 1.74)], metal(0x8F979B), 12)
    g = np.random.default_rng(2)
    for i in range(6):
        for k in range(8 if m.niv < 2 else 4):
            a = k * 2 * PI / (8 if m.niv < 2 else 4)
            c = (0x3F86C0, 0xE0A53A, 0x4B8A4F, 0xC8573A, 0xE9E2CF, 0x5FA6B8)[int(g.integers(6))]
            m.boite(0.008, 0.13, 0.2, (0.16 * math.cos(a), 0.16 * math.sin(a), 0.42 + i * 0.215), M(c, 0.4), 0, (0, 0, a))


@modele("bouees")
def _(m):
    """Présentoir de plage devant une boutique : bouées, seaux, ballons."""
    b = bois(0xC79A63)
    for y in (-0.6, 0.6):
        m.boite(0.05, 0.05, 1.7, (0, y, 0), b, 0.005)
    for z in (0.65, 1.62):
        m.boite(0.04, 1.3, 0.05, (0, 0, z), b, 0.005)
    for k, (y, c) in enumerate(((-0.34, 0xE4572E), (0.02, 0x2E86C1), (0.38, 0xF0C22E))):
        _tore(m, (0.05, y, 1.25), 0.2, 0.06, M(c, 0.35), axe="x")
        m.tour([(0, 0), (0.08, 0), (0.11, 0.18), (0.1, 0.18), (0, 0.03)], M((0x2E9E5B, 0xE4572E, 0x2E86C1)[k], 0.4), 12, (0.12, y, 0.0))
    m.boule(0.16, M(0xF0F0EA, 0.4), (0.18, 0.75, 0.16), 12)


def _tore(m, c, R, r, mat, axe="z", n=20, k=8, arc=2 * PI):
    n, k = m.seg(n, 7), m.seg(k, 4)
    P = lambda a, b: ((R + r * math.cos(b)) * math.cos(a), (R + r * math.cos(b)) * math.sin(a), r * math.sin(b))
    t = {"z": lambda q: q, "x": lambda q: (q[2], q[0], q[1]), "y": lambda q: (q[0], q[2], q[1])}[axe]
    G = [[np.array(t(P(arc * i / n, 2 * PI * j / k))) + c for j in range(k + 1)] for i in range(n + 1)]
    m.nappe(G[::-1] if axe == "y" else G, mat)


# ---------------------------------------------------------------- deux-roues

def roue(m, x, z, r, pneu, jante, rayons=0, l=0.03):
    if m.niv == 2:
        m.tour([(r, -l), (r, l), (r * 0.8, l), (r * 0.8, -l), (r, -l)], pneu, 20, (x, 0, z), (PI / 2, 0, 0))
        return
    _tore(m, (x, 0, z), r - l, l, pneu, "y", 24, 7)
    _tore(m, (x, 0, z), r - 2.1 * l, 0.008, jante, "y", 20, 4)
    m.cyl(0.02, 0.09, jante, (x, 0.045, z), 8, (PI / 2, 0, 0))
    if m.fin:
        for k in range(rayons):
            a = k * 2 * PI / rayons
            m.tuyau([(x, 0.02 * (-1) ** k, z), (x + math.cos(a) * (r - 2 * l), 0, z + math.sin(a) * (r - 2 * l))], 0.0025, jante, 3)


@modele("velo")
def _(m):
    """Vélo de ville avec panier, garé sur sa béquille."""
    noir, chrome, t = M(0x17191A, 0.75), metal(0xC2C8CA, 0.25, 0.7), M(0xFFFFFF, 0.3, 0.15, teinte=True)
    roue(m, -0.52, 0.34, 0.34, noir, chrome, 14, 0.018)
    roue(m, 0.55, 0.34, 0.34, noir, chrome, 14, 0.018)
    b, s, g, d = (-0.06, 0, 0.29), (-0.2, 0, 0.78), (0.36, 0, 0.83), (0.4, 0, 0.7)
    for P, r in (([b, s], 0.016), ([b, d], 0.019), ([(-0.15, 0, 0.6), g], 0.016), ([g, d, (0.47, 0, 0.5)], 0.02)):
        m.tuyau(P, r, t, 7)
    for y in (-0.05, 0.05):
        m.tuyau([b, (-0.52, y, 0.34)], 0.009, t, 5)
        m.tuyau([(-0.18, 0, 0.74), (-0.52, y, 0.34)], 0.008, t, 5)
        m.tuyau([(0.47, y * 0.9, 0.52), (0.55, y, 0.34)], 0.012, t, 5)
    m.tuyau([s, (-0.23, 0, 0.93)], 0.012, chrome, 6)
    m.tour([(0, 0), (0.09, 0.0), (0.11, 0.03), (0.08, 0.06), (0, 0.07)], M(0x5A3A22, 0.6), 12, (-0.26, 0, 0.92), ech=(1.25, 0.8, 1))
    m.tuyau([(0.34, 0, 0.83), (0.32, 0, 1.0)], 0.012, chrome, 6)
    m.tuyau([(0.12, 0.3, 1.0), (0.26, 0.24, 1.03), (0.34, 0.08, 1.0), (0.34, -0.08, 1.0), (0.26, -0.24, 1.03), (0.12, -0.3, 1.0)], 0.011, chrome, 6, 3)
    if m.niv < 2:
        for y in (0.27, -0.27):
            m.tuyau([(0.1, y * 1.1, 0.998), (0.21, y, 1.02)], 0.017, noir, 6)
        m.tour([(0, 0), (0.085, 0), (0.085, 0.012), (0, 0.012)], chrome, 16, (-0.06, 0.05, 0.29), (PI / 2, 0, 0))
        m.tuyau([(-0.06, 0.07, 0.29), (0.02, 0.09, 0.15)], 0.009, chrome, 5); m.tuyau([(-0.06, -0.05, 0.29), (-0.14, -0.09, 0.43)], 0.009, chrome, 5)
        for x in (-0.52, 0.55):                                    # garde-boue
            G = [[(x + 0.365 * math.cos(a), y, 0.34 + 0.365 * math.sin(a)) for y in (-0.026, 0.026)] for a in np.linspace(0.5, 2.7, m.seg(9, 4))]
            m.nappe(G, t, double=True)
        p = M(0xA9804A, 0.9, 0, 0, "toile")                        # panier d'osier
        m.extrude([(-0.13, 0), (0.13, 0), (0.17, 0.24), (-0.17, 0.24)], 0.34, p, (0.6, 0, 0.84), b=0.015)
        m.boite(0.29, 0.29, 0.02, (0.6, 0, 1.065), M(0x3A2A18, 1), 0)
        m.tuyau([(-0.02, 0.03, 0.27), (-0.1, 0.17, 0.01)], 0.009, chrome, 5)


@modele("scooter")
def _(m):
    """Petit scooter de ville, carénage arrondi."""
    noir, chrome, t = M(0x1B1D1F, 0.7), metal(0xC2C8CA, 0.25, 0.7), M(0xFFFFFF, 0.22, 0.1, teinte=True)
    for x in (-0.62, 0.62):
        if m.niv < 2:
            _tore(m, (x, 0, 0.23), 0.175, 0.055, noir, "y", 20, 8)
        m.cyl(0.13 if m.niv < 2 else 0.22, 0.08, metal(0x9BA2A5), (x, 0.04, 0.23), 14, (PI / 2, 0, 0))
    def coque(S, mat, n=12):
        """Volume lissé à travers des ellipses (x, z, demi-largeur, demi-hauteur)."""
        n = m.seg(n, 6)
        G = [[(x, l * math.cos(a), z + h * math.sin(a)) for a in np.linspace(0, 2 * PI, n + 1)] for x, z, l, h in S]
        m.nappe(G[::-1], mat)
    coque([(-0.98, 0.62, 0.01, 0.01), (-0.95, 0.62, 0.09, 0.07), (-0.8, 0.57, 0.17, 0.15), (-0.55, 0.53, 0.19, 0.19), (-0.3, 0.5, 0.17, 0.18), (-0.14, 0.42, 0.13, 0.13), (-0.1, 0.38, 0.01, 0.01)], t)
    coque([(-0.95, 0.75, 0.01, 0.01), (-0.9, 0.755, 0.1, 0.035), (-0.55, 0.755, 0.15, 0.045), (-0.25, 0.73, 0.12, 0.05), (-0.12, 0.7, 0.01, 0.01)], M(0x2A2320, 0.6))
    m.extrude([(-0.2, 0.25), (0.32, 0.25), (0.4, 0.31), (-0.2, 0.31)], 0.34, noir, b=0.02)
    # tablier : tôle cintrée devant les jambes
    G = [[(0.36 + 0.1 * (z - 0.28) * 0.9 + 0.05 * (1 - abs(w)) - 0.12 * max(0, z - 0.55), 0.2 * w * (1 - 0.35 * max(0, z - 0.45)), z) for w in np.linspace(-1, 1, m.seg(7, 3))] for z in np.linspace(0.27, 0.92, m.seg(6, 3))]
    m.nappe(np.array(G), t, double=True)
    m.nappe([[(0.42 + 0.275 * math.cos(a) + 0.2, 0.075 * w, 0.23 + 0.275 * math.sin(a)) for w in (-1, 0, 1)] for a in np.linspace(0.35, 2.6, m.seg(9, 4))], t, double=True)
    m.tuyau([(0.62, 0, 0.23), (0.42, 0, 0.9)], 0.025, chrome, 7)
    coque([(0.28, 0.97, 0.01, 0.01), (0.31, 0.97, 0.1, 0.06), (0.4, 0.96, 0.11, 0.075), (0.47, 0.95, 0.07, 0.06), (0.49, 0.95, 0.01, 0.01)], t)
    m.tuyau([(0.24, 0.32, 0.99), (0.34, 0.12, 0.98), (0.34, -0.12, 0.98), (0.24, -0.32, 0.99)], 0.016, noir, 6)
    if m.niv < 2:
        m.tour([(0, 0), (0.055, 0), (0.05, 0.02), (0, 0.03)], M(0xF2F4F2, 0.1), 12, (0.475, 0, 0.955), (0, PI / 2, 0))
        m.boite(0.02, 0.12, 0.05, (-0.975, 0, 0.6), M(0xB01818, 0.25), 0.005)
        for y in (0.22, -0.22):
            m.tuyau([(0.3, y, 1.0), (0.32, y * 1.25, 1.17)], 0.006, chrome, 4)
            m.boule(0.05, chrome, (0.32, y * 1.3, 1.2), 8, (0.3, 1, 0.7))
        m.boite(0.17, 0.012, 0.11, (-1.0, 0, 0.42), M(0xE8E8E2, 0.5), 0, (0, 0, PI / 2))
        m.tuyau([(-0.25, -0.13, 0.22), (-0.75, -0.17, 0.27)], (0.035, 0.045), chrome, 8, bouts=True)


# ---------------------------------------------------------------- plage

def toile_parasol(m, R, z0, fleche, t, clair, n=8, lamb=0.1):
    k = m.seg(5, 2)
    for i in range(n):
        a, b = i * 2 * PI / n, (i + 1) * 2 * PI / n
        G = []
        for j in range(k + 1):
            s = j / k
            c = 1 - 0.045 * s * s
            z = z0 - fleche * (1 - math.sqrt(max(0, 1 - (0.92 * s) ** 2))) / (1 - math.sqrt(1 - 0.92 ** 2))
            G.append([(R * s * math.cos(a), R * s * math.sin(a), z), (R * s * c * math.cos((a + b) / 2), R * s * c * math.sin((a + b) / 2), z + 0.02 * s), (R * s * math.cos(b), R * s * math.sin(b), z)])
        z = z0 - fleche - lamb
        G.append([(R * math.cos(a), R * math.sin(a), z), (R * 0.955 * math.cos((a + b) / 2), R * 0.955 * math.sin((a + b) / 2), z - 0.03), (R * math.cos(b), R * math.sin(b), z)])
        m.nappe(G, t if i % 2 == 0 else clair, double=True)


@modele("parasol_plage")
def _(m):
    m.tuyau([(0, 0, 0), (0, 0, 2.15)], 0.018, peint(0xF0EEE6), 6)
    toile_parasol(m, 1.1, 2.2, 0.42, toile(0xFFFFFF, True), toile(0xF6F2E6))
    m.tour([(0.02, 2.19), (0.03, 2.24), (0, 2.28)], peint(0xF0EEE6), 6)


@modele("serviette")
def _(m):
    g = np.random.default_rng(8)
    n = m.seg(8, 2)
    G = [[(-0.9 + 1.8 * i / n, y, 0.012 + 0.012 * math.sin(i * 1.7 + y * 6)) for y in (-0.42, 0, 0.42)] for i in range(n + 1)]
    m.nappe(G, lambda i, j: toile(0xFFFFFF, True) if i % 3 else toile(0xF4EFE0))
    m.boite(0.3, 0.42, 0.26, (-0.75, 0.75, 0), M(0xD9A94E, 0.9, 0, 0, "toile"), 0.05)
    if m.niv < 2:
        m.tuyau([(-0.75, 0.6, 0.24), (-0.75, 0.75, 0.46), (-0.75, 0.9, 0.24)], 0.012, M(0x8A5A2C, 0.8), 5, 3)
        m.boite(0.24, 0.09, 0.03, (0.75, 0.6, 0), M(0x2F7FB5, 0.6), 0.01, (0, 0, 0.3)); m.boite(0.24, 0.09, 0.03, (0.72, 0.75, 0), M(0x2F7FB5, 0.6), 0.01, (0, 0, 0.1))


@modele("chateau_sable")
def _(m):
    s = M(0xD8BE8C, 1, 0, 0, "grain")
    m.tour([(0.42, 0), (0.33, 0.1), (0.3, 0.14), (0, 0.15)], s, 14)
    for x, y in ((0.17, 0.17), (-0.17, 0.17), (0.17, -0.17), (-0.17, -0.17), (0, 0)):
        h = 0.3 if x else 0.42
        m.tour([(0.09, 0.1), (0.07, h), (0.085, h + 0.01), (0.085, h + 0.045), (0, h + 0.045)], s, 9, (x, y, 0))
    m.tour([(0, 0), (0.09, 0), (0.12, 0.2), (0.11, 0.2), (0, 0.03)], M(0xE4572E, 0.4), 12, (0.65, 0.2, 0))
    m.tuyau([(0.5, -0.3, 0.02), (0.75, -0.35, 0.03)], 0.012, M(0xF0C22E, 0.4), 5)
    m.boite(0.12, 0.1, 0.02, (0.82, -0.36, 0.01), M(0xF0C22E, 0.4), 0.006)


@modele("transat")
def _(m):
    b, t = bois(0xE0C08A), toile(0xFFFFFF, True)
    for y in (-0.3, 0.3):
        m.tuyau([(0.7, y, 0.05), (-0.55, y, 0.95)], 0.018, b, 5)
        m.tuyau([(-0.62, y * 0.92, 0.03), (0.3, y * 0.92, 0.42)], 0.018, b, 5)
    G = [[(0.62 - 1.12 * s, y, 0.12 + 0.8 * s - 0.24 * math.sin(PI * s)) for y in (-0.27, 0.27)] for s in np.linspace(0, 1, m.seg(9, 3))]
    m.nappe(G, t, double=True)


@modele("poste_secours")
def _(m):
    """Chaise haute de surveillance de plage."""
    b = peint(0xF2F0EA)
    for x in (-0.6, 0.6):
        for y in (-0.6, 0.6):
            m.tuyau([(x * 1.4, y * 1.4, 0), (x, y, 2.1)], 0.045, b, 6)
    m.boite(1.5, 1.5, 0.08, (0, 0, 2.08), bois(0xCBB48C), 0.01)
    for k in range(6):
        m.boite(0.05, 0.6, 0.05, (0.95 - k * 0.055, 0, 0.3 + k * 0.32), b, 0)
    m.boite(0.5, 0.7, 0.06, (-0.1, 0, 2.55), M(0xC8202A, 0.5), 0.01); m.boite(0.06, 0.7, 0.6, (-0.35, 0, 2.6), M(0xC8202A, 0.5), 0.01)
    m.tuyau([(-0.65, 0.65, 2.1), (-0.65, 0.65, 4.4)], 0.025, b, 6)
    m.nappe([[(-0.65 - 0.9 * i / 4, 0.65 + 0.07 * math.sin(i * 1.6), z) for z in (3.75, 4.35)] for i in range(5)], M(0x2E9E4B, 0.85), double=True)


# ---------------------------------------------------------------- éclairage

@modele("lamp_rue", portee=1.0)
def _(m):
    """Candélabre de village : fût cannelé en fonte, lanterne à quatre faces."""
    f, v = metal(0x23302B, 0.4, 0.45), M(0xF8EBC8, 0.12, 0, 0.9)
    m.tour([(0.17, 0), (0.17, 0.06), (0.13, 0.1), (0.12, 0.42), (0.14, 0.46), (0.1, 0.52), (0.075, 0.62), (0.07, 0.95), (0.085, 1.0), (0.055, 1.06), (0.045, 3.4), (0.07, 3.45), (0.05, 3.52), (0.03, 3.62)], f, 12)
    if m.niv < 2:
        m.tuyau([(0, -0.26, 3.36), (0, 0.26, 3.36)], 0.018, f, 6, bouts=True)
    m.tour([(0.1, 3.62), (0.12, 3.66), (0.2, 4.1), (0.2, 4.13)], [f, v, f], 4, depart=PI / 4)
    m.tour([(0.245, 4.13), (0.23, 4.16), (0.12, 4.3), (0.06, 4.33), (0.05, 4.42), (0.02, 4.45), (0, 4.52)], f, 4, depart=PI / 4)
    if m.fin:
        for k in range(4):
            a = k * PI / 2 + PI / 4
            m.tuyau([(0.12 * math.cos(a), 0.12 * math.sin(a), 3.66), (0.2 * math.cos(a), 0.2 * math.sin(a), 4.12)], 0.012, f, 4)


@modele("lamp_lot", portee=1.0)
def _(m):
    """Mât droit de lotissement : tête plate à diodes, 5 m."""
    f = peint(0x5A6268, 0.4)
    m.tour([(0.075, 0), (0.075, 0.9), (0.055, 0.94), (0.045, 4.85), (0, 4.87)], f, 10)
    m.tuyau([(0, 0, 4.78), (0.4, 0, 4.9)], 0.026, f, 6)
    m.extrude([(0.3, 4.87), (0.98, 4.93), (0.96, 4.98), (0.34, 4.965)], 0.2, f, b=0.012)
    m.boite(0.44, 0.15, 0.015, (0.68, 0, 4.893), M(0xFFF6DF, 0.3, 0, 1), 0, (0, -0.088, 0))
    if m.fin:
        m.boite(0.02, 0.09, 0.32, (0.066, 0, 0.42), metal(0x4A5156), 0)


@modele("lamp_av", portee=1.2)
def _(m):
    """Candélabre routier de 8,5 m, crosse et lanterne galbée."""
    f = metal(0x9AA2A6, 0.38)
    m.boite(0.34, 0.34, 0.03, (0, 0, 0), f, 0.006)
    m.tour([(0.1, 0.03), (0.095, 1.0), (0.055, 7.6)], f, 10)
    m.tuyau([(0, 0, 7.5), (0.06, 0, 8.05), (0.45, 0, 8.4), (1.3, 0, 8.5)], 0.036, f, 7, 4)
    m.extrude([(1.22, 8.45), (1.95, 8.46), (2.0, 8.5), (1.8, 8.575), (1.4, 8.59), (1.2, 8.54)], 0.29, peint(0x59626A, 0.35), b=0.03)
    m.boite(0.5, 0.22, 0.02, (1.65, 0, 8.44), M(0xFFF3D6, 0.25, 0, 1), 0)
    if m.fin:
        m.boite(0.02, 0.1, 0.4, (0.092, 0, 0.5), metal(0x7C8488), 0)


# ---------------------------------------------------------------- murets : piliers, portails

def fut(m, mat, s=0.36, h=1.72):
    m.boite(s, s, h + 0.4, (0, 0, -0.4), mat, 0.012)
    if m.niv < 2:
        m.boite(s + 0.05, s + 0.05, 0.62, (0, 0, -0.4), mat, 0.02)


ENDUIT = M(0xFFFFFF, 0.92, 0, 0, "gratte", True)


@modele("pilier_dalle", portee=0.8)
def _(m):
    fut(m, ENDUIT)
    m.boite(0.46, 0.46, 0.055, (0, 0, 1.72), beton(0xD2CABB), 0.014)


@modele("pilier_pointe", portee=0.8)
def _(m):
    fut(m, ENDUIT)
    c = beton(0xCFC6B4)
    m.boite(0.46, 0.46, 0.04, (0, 0, 1.72), c, 0.012)
    m.tour([(0.3, 1.76), (0, 1.88)], c, 4, depart=PI / 4)


@modele("pilier_tuile", portee=0.8)
def _(m):
    """Chapeau de tuiles canal : quatre pans, arêtiers ronds."""
    fut(m, ENDUIT)
    t, a = M(0xA8603E, 0.85, 0, 0, "enduit"), M(0xB8714C, 0.85, 0, 0, "enduit")
    m.boite(0.44, 0.44, 0.035, (0, 0, 1.72), M(0xB06A46, 0.85, 0, 0, "enduit"), 0.006)
    if m.niv == 2:
        m.tour([(0.36, 1.755), (0, 1.93)], t, 4, depart=PI / 4)
        return
    for k in range(4):
        r = k * PI / 2
        c, s = math.cos(r), math.sin(r)
        n = 12 if m.fin else 6
        G = []
        for w in (0, 1):
            L = []
            for i in range(n + 1):
                v = (i / n - 0.5) * 2 * 0.26 * (1 - w)
                u, z = 0.27 * (1 - w), 1.758 + 0.17 * w + 0.022 * abs(math.sin(i / n * PI * 3)) * (1 - w)
                L.append((c * u - s * v, s * u + c * v, z))
            G.append(L)
        m.nappe(G, t, double=False)
        b = r + PI / 4
        m.tuyau([(0.375 * math.cos(b), 0.375 * math.sin(b), 1.765), (0, 0, 1.94)], 0.03, a, 6)


@modele("pilier_pierre", portee=0.8)
def _(m):
    p = M(0xC2AF90, 0.95, 0, 0, "moellon")
    fut(m, p, 0.42, 1.62)
    m.boite(0.52, 0.52, 0.07, (0, 0, 1.62), M(0xB5AA95, 0.9, 0, 0, "beton"), 0.02)


@modele("pilier_boule", portee=0.8)
def _(m):
    fut(m, ENDUIT)
    c = beton(0xDAD2C4)
    m.boite(0.46, 0.46, 0.05, (0, 0, 1.72), c, 0.014)
    m.tour([(0.12, 1.77), (0.07, 1.8), (0.07, 1.83)], c, 12)
    m.boule(0.15, c, (0, 0, 1.97), 14)


def vantaux(m, f):
    """Deux vantaux de 1,55 m, charnières aux piliers (y = +-1,58) ; f(sens, y) ajoute un vantail dont le bord libre est en y = 0."""
    for s in (1, -1):
        f(s, lambda v: s * v)


@modele("portail_plein")
def _(m):
    """Portail plein à lames horizontales, aluminium laqué."""
    t = M(0xFFFFFF, 0.4, 0.15, teinte=True)
    def v(s, y):
        for a in (0.03, 1.55):
            m.boite(0.045, 0.07, 1.5, (0, y(a), 0.08), t, 0.006)
        n = (11, 6, 1)[m.niv]
        for k in range(n):
            h = 1.44 / n
            m.boite(0.028, 1.45, h - (0.012 if n > 1 else 0), (0, y(0.79), 0.1 + k * h), t, 0.006)
        if m.fin:
            m.tuyau([(0.03, y(0.1), 0.86), (0.07, y(0.1), 0.86), (0.07, y(0.22), 0.86)], 0.01, metal(0xC8CDCF), 5)
    vantaux(m, v)


@modele("portail_fer")
def _(m):
    """Portail de fer forgé : barreaux ronds, traverse haute cintrée, pointes."""
    t = metal(0x24292B, 0.45, 0.4)
    ha = lambda v: 1.42 + 0.26 * math.sin(max(0, 1 - v / 1.55) * PI / 2)
    def v(s, y):
        for a in (0.03, 1.55):
            m.boite(0.04, 0.04, ha(a), (0, y(a), 0.06), t, 0.005)
        for z in (0.12, 0.62):
            m.boite(0.03, 1.5, 0.035, (0, y(0.79), z), t, 0)
        m.tuyau([(0, y(a), ha(a)) for a in np.linspace(0.03, 1.55, m.seg(9, 3))], 0.017, t, 5)
        n = (11, 7, 4)[m.niv]
        for k in range(1, n):
            a = 0.03 + 1.52 * k / n
            m.tuyau([(0, y(a), 0.12), (0, y(a), ha(a) + 0.09)], 0.009, t, 4)
            if m.fin:
                m.tour([(0.02, ha(a) + 0.07), (0, ha(a) + 0.16)], t, 5, (0, y(a), 0))
                if k % 2:
                    _tore(m, (0, y(a + 0.07), 0.52), 0.055, 0.006, t, "x", 10, 4)
    vantaux(m, v)


@modele("portail_bois")
def _(m):
    t = M(0xFFFFFF, 0.75, 0, 0, "bois", True)
    def v(s, y):
        n = (10, 6, 1)[m.niv]
        for k in range(n):
            a = 0.05 + 1.5 * (k + 0.5) / n
            m.boite(0.028, 1.5 / n - 0.008, 1.42 + 0.14 * math.sin((1 - a / 1.55) * PI / 2), (0, y(a), 0.09), t, 0.005)
        for z in (0.3, 1.2):
            m.boite(0.03, 1.46, 0.09, (-0.028, y(0.79), z), t, 0)
            if m.fin:
                m.boite(0.01, 0.7, 0.04, (0.02, y(1.2), z + 0.02), metal(0x24282A), 0)
    vantaux(m, v)


@modele("portail_barreaux")
def _(m):
    """Portail bas ajouré, acier laqué : le plus courant."""
    t = M(0xFFFFFF, 0.42, 0.2, teinte=True)
    def v(s, y):
        for z in (0.12, 1.26):
            m.boite(0.035, 1.55, 0.05, (0, y(0.79), z), t, 0.005)
        m.boite(0.02, 1.5, 0.42, (0, y(0.79), 0.16), t, 0)
        n = (11, 7, 4)[m.niv]
        for k in range(n + 1):
            m.boite(0.022, 0.022 if 0 < k < n else 0.045, 1.18, (0, y(0.04 + 1.5 * k / n), 0.12), t, 0)
    vantaux(m, v)


@modele("boite_lettres")
def _(m):
    """Boîte aux lettres et numéro scellés au pilier."""
    t = M(0xFFFFFF, 0.4, 0.1, teinte=True)
    m.boite(0.13, 0.27, 0.32, (0, 0, 0), t, 0.012)
    m.boite(0.006, 0.23, 0.035, (0.067, 0, 0.24), M(0x23282A, 0.5), 0)
    if m.fin:
        m.boite(0.004, 0.16, 0.05, (0.067, 0, 0.13), M(0xE8E6DE, 0.4), 0)


# ---------------------------------------------------------------- affichage

@modele("sucette")
def _(m):
    """Panneau d'affichage de trottoir : caisson vitré (l'affiche est posée par le jeu)."""
    g = metal(0x3A4247, 0.4, 0.4)
    m.boite(0.16, 0.42, 0.62, (0, 0, 0), g, 0.02)
    m.boite(0.18, 1.28, 1.86, (0, 0, 0.6), g, 0.035)
    for s in (1, -1):
        m.boite(0.006, 1.14, 1.7, (0.091 * s, 0, 0.68), M(0xF2F0E8, 0.3, 0, 0.25), 0)


@modele("morris")
def _(m):
    """Colonne d'affichage à dôme."""
    v = peint(0x1F4433)
    m.tour([(0.68, 0), (0.68, 0.22), (0.6, 0.3), (0.58, 0.32), (0.58, 2.75), (0.72, 2.82), (0.76, 2.92), (0.72, 3.0), (0.62, 3.05), (0.5, 3.3), (0.26, 3.52), (0.08, 3.6), (0.06, 3.75), (0, 3.95)], [v, v, v, M(0xE9E3D2, 0.7)] + [v] * 9, 20)


# ---------------------------------------------------------------- haies

@modele("feuilles_haie", sol=False, portee=0.3)
def _(m):
    """Peau de feuilles d'un tronçon de haie de 1,5 x 0,85 x 1,6 m : posée autour du coeur dessiné par objets/clotures.js. Une seule face par feuille, tournée vers le dehors."""
    g = np.random.default_rng(12)
    nb, taille = ((250, 0.105), (84, 0.19), (24, 0.34))[m.niv]
    for _ in range(nb):
        a = g.uniform(-0.12, PI + 0.12)                            # tour du profil : 0 et pi au pied, pi/2 au sommet
        y, z = math.cos(a), math.sin(a)
        q = abs(y) ** 0.55 * np.sign(y) * 0.45, 0.06 + 1.5 * max(0, z) ** 0.5
        n = np.array([0, y * 1.3, z * 0.9 + 0.12]) + g.normal(size=3) * 0.38
        n /= np.linalg.norm(n)
        p = np.array([g.uniform(-0.78, 0.78), q[0] * g.uniform(0.94, 1.12), q[1] * g.uniform(0.97, 1.05)])
        if a < 0.35 or a > PI - 0.35:
            p[2] = g.uniform(0.02, 0.8)
        t = taille * g.uniform(0.7, 1.35)
        u = np.cross(n, g.normal(size=3)); u /= np.linalg.norm(u)
        v = np.cross(n, u) * 0.55
        k = int(max(0, min(255, 178 + 70 * g.normal() * 0.5 + 26 * p[2])))
        k -= k % 16
        m.ajoute([p - u * t / 2, p - v * t / 2, p + u * t / 2, p + v * t / 2], [[0, 1, 2, 3]], M(k << 16 | k << 8 | int(k * 0.86), 0.62, teinte=True))
