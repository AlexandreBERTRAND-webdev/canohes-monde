"""Bateaux de la côte Vermeille : barque catalane à voile latine, voilier, vedette. Flottaison à z = 0, avant = +X."""
import math
import numpy as np
from decor_modeles import modele
from decor_outils import M, PI, bois, metal, peint, toile

BLANC = lambda r=0.3: M(0xF3F1EA, r)
TEINTE = lambda r=0.35: M(0xFFFFFF, r, teinte=True)


def carene(m, L, B, mats, avant=0.9, arriere=0.6, milieu=0.45, quille=-0.35, tableau=0.0, ventre=0.55, n=14, k=5):
    """Coque en nappes. mats : liseré par bande de hauteur [(part, matière), ...] du bas vers le haut. tableau : demi-largeur gardée à la poupe. Rend les deux plats-bords."""
    n, k = m.seg(n, 6), len(mats)
    U = np.linspace(-1, 1, n + 1)
    hauts = [0.0] + [q[0] for q in mats]
    bords = []
    for s in (1, -1):
        G = []
        for u in U:
            w = B / 2 * max(0.0, 1 - abs(u) ** (2.6 if u > 0 else 3.2)) ** 0.75
            if u < 0:
                w = max(w, B / 2 * tableau)
            pont = milieu + (avant - milieu) * max(0, u) ** 2 + (arriere - milieu) * max(0, -u) ** 2
            bas = quille + (0.75 * (pont - quille) if tableau == 0 or u > 0 else 0.2) * abs(u) ** 7
            G.append([(L / 2 * u * (0.9 + 0.1 * v), s * w * (0.02 + 0.98 * math.sin(v * PI / 2) ** ventre), bas + (pont - bas) * v ** 1.25) for v in hauts])
        G = np.array(G)
        m.nappe(G if s < 0 else G[::-1], (lambda i, j: mats[j][1]))
        bords.append(G[:, -1])
    if tableau:                                                    # tableau arrière
        a, b = G[0], G[0] * [1, -1, 1]
        for j in range(k):
            m.ajoute([a[j], a[j + 1], b[j + 1], b[j]], [[0, 1, 2, 3]], mats[j][1])
    return bords


def dedans(m, bords, z, mat, marge=0.93):
    """Pont ou fond : surface tendue entre les deux bords, à z sous le plat-bord."""
    a, b = bords
    A, B = a * [0.97, marge, 1] + [0, 0, z], b * [0.97, marge, 1] + [0, 0, z]
    m.nappe([A, B], mat)
    if z < -0.05:                                                  # parois intérieures
        m.nappe([a * [0.99, 0.97, 1], A], mat); m.nappe([B, b * [0.99, 0.97, 1]], mat)


def lisse(m, bords, r, mat):
    for q in bords:
        m.tuyau(list(q), r, mat, 5)


def barque(m, voile):
    """Barque catalane de 7,5 m : deux pointes, capian haut, couleurs vives, antenne inclinée."""
    rouge, blanc, jaune = M(0x7E2A22, 0.5), BLANC(), M(0xE9B62E, 0.4)
    b = carene(m, 7.4, 2.3, [(0.42, rouge), (0.74, TEINTE()), (0.86, blanc), (1.0, TEINTE())], avant=1.15, arriere=1.0, milieu=0.62)
    pont = bois(0xC9A06A)
    dedans(m, b, -0.2, pont)
    lisse(m, b, 0.045, jaune)
    m.extrude([(3.45, 0.55), (3.72, 1.1), (3.78, 1.72), (3.6, 1.74), (3.5, 1.2), (3.3, 1.0)], 0.13, jaune, b=0.02)   # capian
    m.extrude([(-3.75, 0.3), (-3.62, 1.25), (-3.48, 1.25), (-3.5, 0.2)], 0.1, jaune, b=0.02)
    m.extrude([(-4.02, -0.3), (-3.72, -0.3), (-3.62, 0.95), (-3.86, 0.95)], 0.05, TEINTE())                          # safran
    m.tuyau([(-3.72, 0, 1.0), (-2.6, 0, 1.22)], 0.028, bois(0x8A5A2C), 5)
    for x in (-1.9, -0.4, 1.4):                                    # bancs
        m.boite(0.24, 2.0 - 0.16 * abs(x), 0.05, (x, 0, 0.5 + 0.03 * abs(x)), pont, 0.01)
    if m.niv < 2:
        m.boite(0.7, 0.7, 0.3, (-1.1, 0, 0.42), TEINTE(), 0.05)    # coffre du moteur
        m.tuyau([(1.9, 0.5, 0.62), (2.3, 0, 0.68), (1.9, -0.45, 0.62), (1.6, 0, 0.66), (1.9, 0.5, 0.66)], 0.05, M(0x3E8E7A, 0.9), 5, 3)
    mat, z0 = bois(0xB98A54), 4.3
    m.tuyau([(0.75, 0, 0.3), (0.95, 0, z0)], (0.07, 0.05), mat, 7)
    a, c = np.array([3.0, 0.1, 1.55]), np.array([-2.7, 0.1, 6.6])
    if voile:
        m.tuyau([a, a + (c - a) * 0.5, c], (0.055, 0.03), mat, 6)
        n, p = m.seg(8, 3), np.array([-2.9, 0.75, 1.3])
        G = []
        for i in range(n + 1):
            s = i / n
            h = a + (c - a) * s
            q = p + (a - p) * (1 - s) * 0.97
            G.append([h + (q - h) * t + np.array([0, 0.62 * math.sin(PI * t) * math.sin(PI * min(1, s * 1.1)), 0]) for t in np.linspace(0, 1, m.seg(6, 3))])
        m.nappe(G, toile(0xF3E9D2), double=True)
    else:                                                          # voile ferlée sur l'antenne
        a, c = np.array([3.3, 0, 2.3]), np.array([-2.9, 0, 5.4])
        m.tuyau([a, c], (0.05, 0.03), mat, 6)
        m.tuyau([a + (c - a) * 0.06 + [0, 0, -0.1], a + (c - a) * 0.5 + [0, 0, -0.17], a + (c - a) * 0.93 + [0, 0, -0.07]], 0.1, toile(0xE9DDC2), 7, 3, bouts=True)
    if m.fin:
        for e in ((0.0, 1.0, 0.85), (0.0, -1.0, 0.85), (3.6, 0, 1.6)):
            m.tuyau([(0.95, 0, z0 - 0.1), e], 0.007, M(0xD8CBB0, 0.9), 3)


@modele("barque", sol=False)
def _(m):
    barque(m, False)


@modele("barque_voile", sol=False)
def _(m):
    barque(m, True)


@modele("voilier", sol=False)
def _(m):
    """Voilier de croisière de 9,5 m, voiles rangées."""
    bl, al = BLANC(0.25), metal(0xC9CED1, 0.3)
    b = carene(m, 9.6, 3.1, [(0.4, M(0x27405E, 0.5)), (0.8, bl), (0.9, TEINTE()), (1.0, bl)], avant=1.35, arriere=1.02, milieu=1.0, tableau=0.62, quille=-0.45)
    dedans(m, b, -0.03, M(0xE6E0D2, 0.7))
    lisse(m, b, 0.03, bois(0xA9763E))
    m.extrude([(-1.7, 0.95), (2.1, 1.05), (1.7, 1.36), (0.6, 1.5), (-1.3, 1.55), (-1.7, 1.5)], 1.65, bl, b=0.09)       # rouf
    for s in (1, -1):
        m.extrude([(-1.2, 1.24), (1.3, 1.26), (0.95, 1.38), (-1.2, 1.42)], 0.02, M(0x1B2730, 0.1), (0, 0.83 * s, 0))
        m.boite(2.0, 0.42, 0.28, (-2.95, 0.92 * s, 0.95), bl, 0.05)
    m.boite(2.0, 1.35, 0.03, (-2.95, 0, 0.88), bois(0xB88A55), 0)
    m.extrude([(-1.75, 1.5), (-0.8, 1.55), (-0.9, 1.98), (-1.6, 2.05)], 1.5, TEINTE(0.85), b=0.06)                       # capote
    m.tuyau([(0.6, 0, 1.4), (0.6, 0, 12.2)], (0.07, 0.05), al, 7)
    m.tuyau([(0.55, 0, 2.55), (-3.3, 0, 2.7)], 0.055, al, 6)
    m.tuyau([(0.4, 0, 2.78), (-1.6, 0, 2.86), (-3.2, 0, 2.8)], (0.17, 0.1), TEINTE(0.9), 7, 2, bouts=True)
    m.tuyau([(4.6, 0, 1.4), (0.68, 0, 11.6)], 0.05, toile(0xEDEBE4), 5)
    for z, w in ((5.2, 0.95), (8.6, 0.7)):
        m.tuyau([(0.6, -w, z), (0.6, w, z)], 0.02, al, 4)
    if m.niv < 2:
        for s in (1, -1):
            m.tuyau([(0.6, 0, 12.1), (0.6, 0.7 * s, 8.6), (0.6, 0.95 * s, 5.2), (0.5, 1.5 * s, 1.0)], 0.008, al, 3)
        m.tuyau([(0.6, 0, 12.1), (-4.7, 0, 1.1)], 0.008, al, 3)
        _tore_v(m, (-3.9, 0, 1.6), 0.42, 0.018, al)
        m.cyl(0.06, 0.75, bl, (-3.8, 0, 0.9), 7)
    if m.fin:
        for q in b:                                                # chandeliers et filières
            P = [q[i] + [0, -0.06 * np.sign(q[i][1]), 0.55] for i in range(1, len(q) - 1, 2)]
            for p in P:
                m.tuyau([p - [0, 0, 0.55], p], 0.012, al, 4)
            m.tuyau(P, 0.007, al, 3)
        for x in (-2.4, 0.2, 2.2):
            m.tour([(0, 0), (0.09, 0.05), (0.11, 0.3), (0.09, 0.55), (0, 0.6)], BLANC(), 8, (x, 1.62 - 0.05 * abs(x), 0.3))


def _tore_v(m, c, R, r, mat):
    n = m.seg(16, 7)
    m.tuyau([np.array(c) + [0, R * math.cos(a), R * math.sin(a)] for a in np.linspace(0, 2 * PI, n + 1)], r, mat, 5)


@modele("vedette", sol=False)
def _(m):
    """Vedette de promenade de 7 m, moteur hors-bord."""
    bl, v = BLANC(0.22), M(0x17222B, 0.08)
    b = carene(m, 6.8, 2.5, [(0.45, bl), (0.8, TEINTE(0.25)), (1.0, bl)], avant=1.25, arriere=0.8, milieu=0.88, tableau=0.86, quille=-0.35, ventre=0.42)
    dedans(m, b, -0.02, M(0xE9E5DA, 0.6))
    lisse(m, b, 0.04, M(0x2A3034, 0.7))
    m.boite(2.5, 1.7, 0.03, (-1.6, 0, 0.87), bois(0xB88A55), 0)
    for s in (1, -1):
        m.boite(2.4, 0.3, 0.34, (-1.7, 0.98 * s, 0.84), bl, 0.06)
    m.boite(0.5, 1.7, 0.42, (-2.75, 0, 0.86), M(0xE8E2D2, 0.7), 0.08)
    m.extrude([(-0.1, 0.86), (2.0, 1.02), (1.5, 1.3), (0.4, 1.42), (-0.1, 1.42)], 1.75, bl, b=0.1)
    n = m.seg(9, 4)                                                # pare-brise cintré
    A = np.linspace(-1.25, 1.25, n)
    m.nappe([[(0.15 + 0.95 * math.cos(a) - 0.45 * t, 0.86 * math.sin(a) / math.sin(1.25), 1.36 + 0.5 * t) for a in A] for t in (0, 1)], v, double=True)
    m.tuyau([(0.15 + 0.95 * math.cos(a) - 0.45, 0.86 * math.sin(a) / math.sin(1.25), 1.87) for a in A], 0.02, metal(0xD0D5D8, 0.25), 5)
    for y in (0.42, -0.42):
        m.boite(0.45, 0.45, 0.3, (-0.75, y, 1.0), M(0xE8E2D2, 0.7), 0.08); m.boite(0.12, 0.45, 0.5, (-0.98, y, 1.15), M(0xE8E2D2, 0.7), 0.05)
    m.extrude([(-3.95, 0.75), (-3.45, 0.75), (-3.45, 1.35), (-3.6, 1.5), (-3.9, 1.45)], 0.36, M(0x22282C, 0.3), b=0.06)
    m.boite(0.18, 0.12, 1.0, (-3.66, 0, -0.3), M(0x22282C, 0.35), 0.03)
    if m.niv < 2:
        m.tuyau([(-0.55, 0.9, 1.1), (-0.4, 0.88, 2.35), (-0.4, -0.88, 2.35), (-0.55, -0.9, 1.1)], 0.028, metal(0xD0D5D8, 0.25), 6, 3)
        m.extrude([(-1.9, 2.36), (0.35, 2.34), (0.4, 2.4), (-0.7, 2.47), (-1.9, 2.42)], 1.75, TEINTE(0.85), b=0.03)
        for y in (0.85, -0.85):
            m.tuyau([(-1.8, y, 2.38), (-1.6, y * 1.08, 1.15)], 0.018, metal(0xD0D5D8, 0.25), 5)
    if m.fin:                                                      # balcon avant
        m.tuyau([(1.2, 1.0, 1.25), (2.3, 0.72, 1.55), (3.3, 0, 1.68), (2.3, -0.72, 1.55), (1.2, -1.0, 1.25)], 0.018, metal(0xD0D5D8, 0.25), 5, 4)
