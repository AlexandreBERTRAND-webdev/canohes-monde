"""Repères de la côte et de la montagne : phares, paquebot ensablé du Barcarès, tour solaire de Targassonne. Cotes prises sur les données publiques (cadastre, OpenStreetMap) et sur des photos regardées, sans rien recopier."""
import math
import numpy as np
from decor_modeles import modele
from decor_mer import dedans
from decor_outils import M, PI, beton, bois, metal, peint, toile

VITRE = M(0x24313A, 0.12)
VITRE_NUIT = M(0x2B343A, 0.15, 0, 0.55)


def lanterne(m, z, r, coul):
    """Galerie, cage vitrée et coupole ; z : plancher de la galerie."""
    fer, verre = peint(coul), M(0xE8EEE8, 0.08, 0, 0.9)
    m.tour([(r * 1.0, z), (r * 1.0, z + 0.9), (r * 0.92, z + 0.95)], peint(0xEDE8DC), 16)
    m.tour([(r * 0.92, z + 0.95), (r * 0.92, z + 2.9)], verre, 16)
    n = 8 if m.niv < 2 else 4
    for i in range(n):
        a = i * 2 * PI / n
        m.tuyau([(r * 0.93 * math.cos(a), r * 0.93 * math.sin(a), z + 0.95), (r * 0.93 * math.cos(a), r * 0.93 * math.sin(a), z + 2.9)], 0.04, fer, 4)
    m.tour([(r * 1.12, z + 2.88), (r * 1.12, z + 3.02), (r * 0.98, z + 3.2), (r * 0.72, z + 3.75), (r * 0.36, z + 4.1), (0.14, z + 4.2), (0.2, z + 4.38), (0.05, z + 4.55), (0.03, z + 5.9), (0, z + 5.9)], fer, 18)
    if m.niv < 2:
        m.tour([(0.0, z + 1.1), (0.5, z + 1.3), (0.6, z + 1.9), (0.5, z + 2.5), (0, z + 2.7)], M(0xF6E9B8, 0.1, 0, 1), 10)


def rambarde(m, P, h, mat, pas=1):
    """Garde-corps autour d'un contour fermé de points."""
    P = [np.array(p, float) for p in P]
    for t in ((0.5, 1.0) if m.fin else (1.0,)):
        m.tuyau([p + [0, 0, h * t] for p in P + P[:1]], 0.03, mat, 4)
    if m.niv < 2:
        for p in P[::pas]:
            m.tuyau([p, p + [0, 0, h]], 0.03, mat, 4)


def fenetre(m, x, z, l, h, face, cadre):
    """Baie encadrée sur la face numéro `face` d'une tour carrée ; x : distance à l'axe."""
    r = (0, 0, face * PI / 2)
    c, s = math.cos(r[2]), math.sin(r[2])
    m.boite(0.3, l + 0.5, h + 0.55, (x * c, x * s, z - 0.25), cadre, 0.04, (0, 0, 0)) if False else m.ajoute(*_pave(0.3, l + 0.5, h + 0.55), cadre, (x * c, x * s, z + h / 2), r)
    m.ajoute(*_pave(0.34, l, h), VITRE, (x * c, x * s, z + h / 2), r)


def _pave(a, b, c):
    V = np.array([[i, j, k] for i in (-1, 1) for j in (-1, 1) for k in (-1, 1)], float) * [a / 2, b / 2, c / 2]
    return V, [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]]


@modele("phare_bear", sol=True, portee=6)
def _(m):
    """Phare du cap Béar : tour carrée de moellon rose, chaînes d'angle grises, encorbellement, lanterne rouge. 27 m."""
    mur, gris = M(0xB08D7B, 0.92, 0, 0, "moellon"), M(0xB9B4AA, 0.85, 0, 0, "pierre")
    a, b, H = 3.9, 3.0, 20.6
    q = lambda z: a + (b - a) * z / H
    m.tour([(q(0) * 1.414, 1.2), (q(H) * 1.414, H)], mur, 4, depart=PI / 4)
    m.tour([(4.35 * 1.414, 0), (4.35 * 1.414, 0.9), (q(1.2) * 1.44, 1.25)], gris, 4, depart=PI / 4)
    n = (20, 10, 0)[m.niv]                                         # chaînes d'angle en besace
    for k in range(n):
        z, h = 1.25 + (H - 1.25) * k / n, (H - 1.25) / n
        w = 1.05 if k % 2 else 0.68
        for i in (-1, 1):
            for j in (-1, 1):
                r = q(z + h / 2)
                m.boite(w, w, h - 0.03, (i * (r - w / 2 + 0.05), j * (r - w / 2 + 0.05), z), gris, 0.03)
    for f in range(4):
        for z in (5.0, 10.4, 15.8):
            fenetre(m, q(z + 0.8) - 0.03, z, 0.85, 1.6, f, gris)
    m.boite(0.3, 1.5, 2.9, (4.05, 0, 0.9), gris, 0.05); m.boite(0.34, 1.05, 2.4, (4.08, 0, 0.9), peint(0x5A3B28), 0.03)
    # encorbellement à consoles, parapet
    m.tour([(b * 1.414, H - 0.1), (3.2 * 1.414, H + 0.25), (3.25 * 1.414, H + 0.5)], gris, 4, depart=PI / 4)
    if m.niv < 2:
        for f in range(4):
            c, s = math.cos(f * PI / 2), math.sin(f * PI / 2)
            for t in np.linspace(-2.7, 2.7, 7):
                m.boite(0.6, 0.38, 0.95, (3.3 * c - t * s, 3.3 * s + t * c, H + 0.4), gris, 0.08, (0, 0, 0)) if f % 2 == 0 else m.boite(0.38, 0.6, 0.95, (3.3 * c - t * s, 3.3 * s + t * c, H + 0.4), gris, 0.08)
    m.tour([(3.55 * 1.414, H + 1.3), (3.75 * 1.414, H + 1.5), (3.75 * 1.414, H + 2.55), (3.5 * 1.414, H + 2.55), (3.5 * 1.414, H + 1.6), (0, H + 1.6)], gris, 4, depart=PI / 4)
    lanterne(m, H + 1.6, 1.55, 0xA62A22)


@modele("phare_rond", portee=5)
def _(m):
    """Phare rond de 20 m, blanc à bandeau haut coloré (la hauteur réelle vient de l'échelle)."""
    bl, bas = M(0xEDE9DE, 0.85, 0, 0, "gratte"), M(0xBDB6A8, 0.9, 0, 0, "pierre")
    r = lambda z: 2.05 - 0.75 * (z / 15.2) ** 0.8
    m.tour([(2.6, 0), (2.6, 0.8), (2.2, 1.0)], bas, 22)
    Z = [1.0, 4.5, 8.0, 11.4, 13.2, 14.6]
    m.tour([(r(z), z) for z in Z], [bl, bl, bl, M(0xFFFFFF, 0.8, teinte=True), M(0xFFFFFF, 0.8, teinte=True)], 22)
    m.tour([(1.35, 14.6), (1.95, 15.2), (2.05, 15.25), (2.05, 15.45), (0, 15.45)], bas, 22)
    rambarde(m, [(1.95 * math.cos(a), 1.95 * math.sin(a), 15.45) for a in np.arange(14) * 2 * PI / 14], 1.05, peint(0xE8E4D8))
    for k, z in enumerate((4.2, 7.6, 11.0)):
        a = k * PI / 2
        m.ajoute(*_pave(0.3, 0.8, 1.35), bas, (r(z) * math.cos(a), r(z) * math.sin(a), z), (0, 0, a))
        m.ajoute(*_pave(0.36, 0.5, 1.0), VITRE, (r(z) * math.cos(a), r(z) * math.sin(a), z), (0, 0, a))
    m.boite(0.4, 1.3, 2.4, (2.05, 0, 0.8), bas, 0.05); m.boite(0.46, 0.95, 2.05, (2.06, 0, 0.8), peint(0x3E5A4A), 0.03)
    lanterne(m, 15.45, 1.15, 0x9E2B22)


@modele("feu_port", portee=2)
def _(m):
    """Feu d'entrée de port : tourelle de 7 m, vert ou rouge."""
    t = M(0xFFFFFF, 0.5, teinte=True)
    m.tour([(0.95, 0), (0.95, 0.5), (0.6, 0.6), (0.48, 5.2), (0.85, 5.45), (0.85, 5.55), (0, 5.55)], [beton(0xB8B2A6)] * 2 + [t] * 4, 16)
    m.tour([(0.3, 5.55), (0.3, 6.2)], M(0xF4F0DC, 0.1, 0, 1), 10)
    m.tour([(0.4, 6.2), (0.36, 6.3), (0.05, 6.55), (0.03, 7.1), (0, 7.1)], t, 12)
    rambarde(m, [(0.8 * math.cos(a), 0.8 * math.sin(a), 5.55) for a in np.arange(9) * 2 * PI / 9], 0.9, t)
    if m.niv < 2:
        for k in range(9):
            m.boite(0.03, 0.4, 0.03, (0.62 - 0.014 * k, 0, 0.9 + k * 0.5), metal(0x8A9296), 0)


# ---------------------------------------------------------------- le paquebot du Barcarès

@modele("lydia", sol=False, portee=5)
def _(m):
    """Paquebot de 91 m posé sur le sable : coque noire, bande rouge sombre, avant blanc, château, cheminée blanche à losange bleu, deux mâts."""
    noir, rouge, blanc = M(0x1E2123, 0.5, 0, 0, "tole"), M(0x6E1D28, 0.6), M(0xEEE9DD, 0.5)
    bois_pont, bois_fonce = bois(0xB89A6C), bois(0x4A3B30)
    L, B = 91.0, 13.4
    n = (44, 24, 14)[m.niv]
    X = [-L / 2 + L * i / n for i in range(n + 1)]
    def pont(x):                                                   # tonture : pont relevé aux deux bouts
        u = x / (L / 2)
        return 7.2 + 1.7 * max(0, u) ** 2 + 0.9 * max(0, -u) ** 2
    def largeur(x, v):
        """Demi-largeur à la hauteur relative v (0 quille, 1 pont) : étrave fine en bas, évasée en haut ; arrière en voûte."""
        u = x / (L / 2)
        f = 1.0
        if u > 0.35:
            t = (u - 0.35) / 0.65
            f = max(0, 1 - t ** (1.7 + 1.0 * v)) * (0.86 + 0.14 * v)
        elif u < -0.5:
            t = (-u - 0.5) / 0.5
            f = max(0.0, 1 - t ** (1.4 + 3.2 * v)) ** (0.8 - 0.3 * v)
        return B / 2 * f
    decal = lambda x, v: 2.6 * (v - 0.35) * max(0, x / (L / 2)) ** 6    # étrave inclinée
    bandes = [(0.0, rouge), (1.45, blanc), (1.7, noir), (None, None)]
    lignes = [[(X[i] + decal(X[i], z / pont(X[i])), z) for i in range(n + 1)] for z in (0.0, 1.45, 1.7)]
    lignes += [[(X[i] + decal(X[i], v), pont(X[i]) * v) for i in range(n + 1)] for v in (0.62, 1.0)]
    mats = [rouge, blanc, noir, noir]
    for s in (1, -1):
        G = np.array([[(x, s * largeur(X[i], z / pont(X[i])), z) for i, (x, z) in enumerate(l)] for l in lignes])
        m.nappe(G if s > 0 else G[:, ::-1], lambda i, j: mats[i])
    haut = np.array([[x, largeur(X[i], 1.0), z] for i, (x, z) in enumerate(lignes[-1])])
    m.nappe([haut * [1, 0.99, 1] - [0, 0, 0.05], haut * [1, -0.99, 1] - [0, 0, 0.05]], bois_pont)
    # gaillard d'avant et dunette : pavois blanc au-dessus du pont
    def pavois(x0, x1, h):
        q = [i for i in range(n + 1) if x0 <= X[i] <= x1]
        for s in (1, -1):
            G = np.array([haut[q] * [1, s, 1], haut[q] * [1, s * 1.0, 1] + np.array([[decal(X[i], 1.25) - decal(X[i], 1.0), 0, h] for i in q])])
            m.nappe(G if s > 0 else G[:, ::-1], blanc)
        A = haut[q] + np.array([[decal(X[i], 1.25) - decal(X[i], 1.0), 0, h - 0.1] for i in q])
        m.nappe([A, A * [1, -1, 1]], bois_pont)
        x = X[q[0]] if x0 > 0 else X[q[-1]]
        w = largeur(x, 1.0)
        m.boite(0.15, 2 * w, h, (x, 0, pont(x)), blanc, 0)
        return A
    av = pavois(22.5, L / 2, 2.1)
    ar = pavois(-L / 2, -27.0, 2.0)
    for A, sens in ((av, 1), (ar, -1)):
        if m.niv < 2:
            C = [p + [0, 0, 0.1] for p in A] + [p * [1, -1, 1] + [0, 0, 0.1] for p in A[::-1]]
            rambarde(m, C, 1.05, blanc, 2)
    # hublots
    if m.niv < 2:
        for s in (1, -1):
            for z, x0, x1, pas, c in ((5.6, -30, 34, 2.6, VITRE), (4.3, -22, 28, 3.2, VITRE)):
                for x in np.arange(x0, x1, pas * (1, 2)[m.niv]):
                    w = largeur(x, z / pont(x))
                    m.cyl(0.24, 0.08, c, (x, s * (w - 0.02), z), 8, (-s * PI / 2, 0, 0))
            for x in np.arange(25.5, 42, 2.8):
                w = largeur(x, 1.0)
                m.cyl(0.26, 0.1, VITRE_NUIT, (x + 0.4, s * (w - 0.03), pont(x) + 1.0), 8, (-s * PI / 2, 0, 0))
    # château : trois niveaux en retrait, coursives, rangées de fenêtres
    def etage(x0, x1, w, z, h, fen=True, debord=0.5):
        m.boite(x1 - x0, 2 * w, h, ((x0 + x1) / 2, 0, z), blanc, 0.05)
        m.boite(x1 - x0 + 2 * debord, 2 * w + 2 * debord + 0.6, 0.16, ((x0 + x1) / 2, 0, z + h), blanc, 0.03)
        if fen and m.niv < 2:
            for s in (1, -1):
                for x in np.arange(x0 + 1.4, x1 - 0.8, 1.9 * (1, 2)[m.niv]):
                    m.ajoute(*_pave(1.0 * (1, 1.9)[m.niv], 0.06, 1.0), VITRE_NUIT, (x, s * (w + 0.02), z + h * 0.58))
        elif fen:
            m.boite(x1 - x0 - 2, 2 * w + 0.08, 0.9, ((x0 + x1) / 2, 0, z + h * 0.38), VITRE_NUIT, 0)
        zz = z + h + 0.16
        X1, X0, W = x1 + debord - 0.1, x0 - debord + 0.1, w + debord + 0.2
        k = int((X1 - X0) / 3)
        rambarde(m, [(X0 + (X1 - X0) * i / k, W, zz) for i in range(k + 1)] + [(X1 - (X1 - X0) * i / k, -W, zz) for i in range(k + 1)], 1.0, blanc)
        if m.fin:                                                  # poteaux des coursives
            for i in range(0, k + 1):
                for s in (1, -1):
                    m.tuyau([(X0 + (X1 - X0) * i / k, s * W, z), (X0 + (X1 - X0) * i / k, s * W, z + h)], 0.05, blanc, 4)
        return zz
    z = pont(0) - 0.05
    z1 = etage(-26, 13, 4.9, z, 2.5)
    z2 = etage(-19, 12, 4.2, z1, 2.45)
    z3 = etage(2.5, 11, 3.7, z2, 2.4, debord=0.9)
    m.boite(4.6, 6.2, 2.2, (8.4, 0, z3), blanc, 0.06)               # passerelle
    m.boite(4.72, 5.8, 0.85, (8.4, 0, z3 + 1.05), VITRE_NUIT, 0)
    m.boite(5.4, 7.2, 0.16, (8.4, 0, z3 + 2.2), blanc, 0.03)
    if m.niv < 2:
        m.boite(0.12, 5.6, 1.15, (11.95, 0, z3 - 0.12), blanc, 0.03)
        m.texte("LYDIA", 0.95, M(0x15181A, 0.6, 0, 0.35), (12.03, 0, z3 + 0.02), (PI / 2, 0, PI / 2), 0.02)
        for s in (1, -1):
            m.texte("LYDIA", 0.8, M(0x15181A, 0.6), (7.0, s * 4.72, z2 + 0.06 + 0.8), (PI / 2, 0, PI if s > 0 else 0), 0.02)
    # cheminée
    m.tour([(1.95, z2), (1.85, z2 + 6.6), (1.95, z2 + 6.65), (1.95, z2 + 6.95), (1.6, z2 + 6.95), (1.6, z2 + 6.3), (0, z2 + 6.3)], [blanc, blanc, blanc, blanc, noir, noir], 22, (-6.5, 0, 0), ech=(1.35, 1, 1))
    for s in (1, -1):
        m.nappe([[(-6.5, s * 1.93, z2 + 2.0), (-5.0, s * 1.55, z2 + 3.8)], [(-8.0, s * 1.55, z2 + 3.8), (-6.5, s * 1.9, z2 + 5.6)]], M(0x3C93C4, 0.5), double=True)
    # mâts, nid-de-pie, haubans, mâts de charge
    for x, h, nid in ((21.0, 28.5, 17.5), (-31.5, 22.0, 13.0)):
        p = pont(x)
        m.tuyau([(x, 0, p), (x, 0, p + h * 0.66), (x, 0, p + h)], (0.42, 0.1), blanc, 9)
        m.tour([(0.35, nid - 0.4), (1.15, nid), (1.15, nid + 1.1), (1.05, nid + 1.1), (1.05, nid + 0.1), (0, nid + 0.1)], blanc, 12, (x, 0, 0))
        if m.niv < 2:
            for s in (1, -1):
                for dx in (-3.5, -1.2, 1.2, 3.5):
                    m.tuyau([(x, 0, nid), (x + dx, s * (largeur(x, 1) - 0.4), p)], 0.03, M(0x3A3F42, 0.6), 3)
            m.tuyau([(x + 0.6, 0, p + 1.5), (x + 8 * (1 if x > 0 else -1) * 0.9, 0, p + 8.5)], (0.2, 0.12), blanc, 6)
    # ventilateurs, canots, ancres, escaliers d'accès
    if m.niv < 2:
        for x, y in ((17.5, 2.6), (17.5, -2.6), (25.6, 1.8), (25.6, -1.8), (-24.5, 1.5), (-24.5, -1.5)):
            m.tuyau([(x, y, pont(x)), (x, y, pont(x) + 2.6), (x + 0.5, y, pont(x) + 3.1)], (0.3, 0.42), blanc, 8, 2)
        for x in (-16.5, -11.8, -1.5):
            for s in (1, -1):
                m.boule(1.0, blanc, (x, s * 4.7, z2 + 1.15), 10, (2.6, 0.75, 0.62))
                m.boite(4.4, 1.3, 0.06, (x, s * 4.7, z2 + 1.35), toile(0xB9632E), 0.02)
        for s in (1, -1):
            m.tour([(0, 0), (0.75, 0.05), (0.8, 0.2), (0, 0.25)], noir, 10, (38.5, s * (largeur(38.5, 0.78) + 0.0), 7.0), (-s * PI / 2, 0, 0))
            m.tuyau([(38.8, s * (largeur(38.5, 0.78) + 0.25), 6.9), (39.4, s * (largeur(38.5, 0.4) + 0.7), 3.0), (39.6, s * 3.2, 0)], 0.09, M(0x2A2523, 0.7), 5)
    for s in (1, -1):                                              # passerelle d'embarquement
        y0 = B / 2
        m.boite(3.0, 3.0, 0.15, (4, s * (y0 + 1.5), 5.4), bois_fonce, 0.02)
        for x in (2.8, 5.2):
            m.boite(0.22, 0.22, 5.4, (x, s * (y0 + 2.7), 0), bois_fonce, 0.02)
        for k in range(12 if m.fin else 0):
            m.boite(0.55, 1.5, 0.08, (5.7 + k * 0.62, s * (y0 + 1.6), 5.0 - k * 0.42), bois_fonce, 0)
        for t in (0.85, 2.35):
            m.tuyau([(5.4, s * (y0 + t), 5.35), (13.2, s * (y0 + t), 0.1)], 0.1, bois_fonce, 4)
            if m.niv < 2:
                m.tuyau([(2.6, s * (y0 + t), 6.4), (5.4, s * (y0 + t), 6.4), (13.2, s * (y0 + t), 1.15)], 0.05, bois_fonce, 4)


# ---------------------------------------------------------------- la tour solaire de Targassonne

@modele("tour_solaire", portee=0.05)
def _(m):
    """Tour de béton d'une centaine de mètres : fût rectangulaire, tête élargie, grande bouche du récepteur sous le sommet (côté +X)."""
    b, ombre = beton(0xBDB8AE), M(0x3A3835, 0.95)
    m.boite(17, 15, 6, (-1, 0, 0), beton(0xA9A49A), 0.1)
    prof = [(-6.5, 0), (6.5, 0), (5.2, 72), (9.0, 80), (9.0, 82.5), (3.5, 85.5), (3.5, 93), (9.0, 95.5), (9.0, 101), (-5.2, 101)]
    # deux joues pleines et un noyau : la bouche reste ouverte entre les joues
    for y in (5.0, -5.0):
        m.extrude([(-6.5, 0), (6.5, 0), (5.2, 72), (9.0, 80), (9.0, 101), (-5.2, 101)], 1.6, b, (0, y, 0), b=0.15)
    m.extrude(prof, 8.6, b)
    m.boite(0.4, 8.2, 7.2, (3.6, 0, 85.7), ombre, 0)
    m.cyl(2.1, 0.5, M(0x15120F, 0.4), (3.7, 0, 89.2), 14, (0, PI / 2, 0))
    if m.niv < 2:                                                  # joints de coffrage et baies techniques
        for z in np.arange(9, 78, 9 * (1, 2)[m.niv]):
            for y in (5.83, -5.83):
                m.boite(12.2, 0.06, 0.18, (-0.2, y, z), beton(0x9F9A90), 0)
        for z in np.arange(14, 74, 12):
            m.boite(0.3, 2.2, 1.4, (-6.45 + z * 0.0129, 0, z), VITRE_NUIT, 0)
    m.boite(9, 9.6, 3.2, (-0.5, 0, 101), beton(0xAFAAA0), 0.1)
    m.tuyau([(-2, 2, 104), (-2, 2, 112)], (0.18, 0.05), metal(0xC23A2E), 6)
    if m.fin:
        rambarde(m, [(-4.9, -5.6, 101), (8.8, -5.6, 101), (8.8, 5.6, 101), (-4.9, 5.6, 101)], 1.1, metal(0x8F979B))
