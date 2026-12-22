"""Atlas des feuillages : chaque case est un rameau modélisé feuille par feuille, puis photographié par Blender (Cycles) avec son ombrage propre.
Usage : <python avec bpy> arbres_rameaux.py <dossier de travail> [cases séparées par des virgules]
Écrit <dossier>/case_NN.png (RVBA). L'assemblage de l'atlas est fait par arbres_atlas.py. Aucune image extérieure.
Repère d'une case : x de -1 à 1, y de -1 (attache du rameau) à 1 (pointe), z vers l'appareil photo."""
import math, os, sys
import numpy as np
import bpy

COTE = 768                                                     # réduit de moitié à l'assemblage
BOIS = (0.23, 0.18, 0.13)


class Rameau:
    """Accumule feuilles et brindilles en un seul maillage coloré par sommet."""

    def __init__(self, graine):
        self.r = np.random.default_rng(graine); self.P, self.F, self.C, self.n = [], [], [], 0

    def pose(self, P, F, C):
        self.P.append(P); self.F += [tuple(int(i) + self.n for i in f) for f in F]; self.C.append(np.broadcast_to(C, (len(P), 3))); self.n += len(P)

    def teinte(self, base, var=0.12, jaune=0.07):
        r = self.r
        return np.clip(np.array(base) * (1 + r.normal(0, var)) * [1 + r.normal(0, jaune), 1, 1 - abs(r.normal(0, jaune))], 0.01, 1)

    def tige(self, A, r0, r1, c=BOIS):
        """Brindille : ruban en croix le long des points A."""
        A = np.asarray(A, float); d = np.gradient(A, axis=0); d /= np.linalg.norm(d, axis=1)[:, None] + 1e-9
        n = np.cross(d, [0, 0, 1.0]); n /= np.linalg.norm(n, axis=1)[:, None] + 1e-9
        w = np.linspace(r0, r1, len(A))[:, None]; m = len(A)
        P = np.vstack([A - n * w, A + [0, 0, 1] * w, A + n * w])
        F = [(k, k + 1, m + k + 1, m + k) for k in range(m - 1)] + [(m + k, m + k + 1, 2 * m + k + 1, 2 * m + k) for k in range(m - 1)]
        self.pose(P, F, c)

    def feuille(self, p, d, L, l, c, forme="ovale", pli=0.35, courbe=0.25, vrille=0.5):
        """Feuille pliée le long de sa nervure : départ p, direction d, longueur L, largeur l."""
        r = self.r; d = np.asarray(d, float); d /= np.linalg.norm(d) + 1e-9
        up = np.array([r.normal(0, vrille), r.normal(0, vrille), 1.0]); cote = np.cross(up, d); cote /= np.linalg.norm(cote) + 1e-9; haut = np.cross(d, cote)
        t = np.linspace(0, 1, 6)
        b = {"ovale": np.sin(np.pi * t ** 0.8) ** 0.75, "lance": np.sin(np.pi * t ** 0.75) ** 1.1, "ronde": np.sin(np.pi * t ** 0.62) ** 0.6}[forme]
        b[0], b[-1] = 0.04, 0.02
        axe = p + np.outer(t * L, d) - np.outer(courbe * L * t ** 2, haut)
        g = np.outer(b * l / 2, cote) + np.outer(b * l / 2 * pli, haut)
        dr = -np.outer(b * l / 2, cote) + np.outer(b * l / 2 * pli, haut)
        P = np.vstack([axe + g, axe, axe + dr])
        F = [q for k in range(5) for q in ((k, k + 1, 7 + k, 6 + k), (6 + k, 7 + k, 13 + k, 12 + k))]
        C = np.vstack([np.tile(c, (6, 1)), np.tile(np.minimum(np.array(c) * 1.18, 1), (6, 1)), np.tile(c, (6, 1))])
        self.pose(P, F, C)

    def palmee(self, p, d, L, c, lobes=5, vrille=0.45):
        """Feuille à lobes (platane, vigne) : contour denté autour du pétiole."""
        r = self.r; d = np.asarray(d, float); d /= np.linalg.norm(d) + 1e-9
        up = np.array([r.normal(0, vrille), r.normal(0, vrille), 1.0]); cote = np.cross(up, d); cote /= np.linalg.norm(cote) + 1e-9; haut = np.cross(d, cote)
        a = np.linspace(-2.6, 2.6, 27); R = 0.26 + 0.40 * np.abs(np.cos(a * lobes / 5.2)) ** 1.5 + 0.03 * np.where(np.arange(27) % 2, 1, -1)
        R *= 0.62 + 0.38 * np.cos(a / 2.2)
        c0 = p + d * 0.34 * L
        P = np.vstack([c0[None], c0 + np.outer(np.cos(a) * R * L, d) + np.outer(np.sin(a) * R * L, cote) + np.outer(0.10 * L * np.abs(np.sin(a * 2.4)) - 0.25 * L * R ** 2, haut)])
        C = np.tile(np.array(c), (28, 1)); C[0] *= 1.2
        self.pose(P, [(0, k + 1, k + 2) for k in range(26)], np.minimum(C, 1))
        self.tige([p, c0], 0.004, 0.003, np.array(c) * 0.9)

    def aiguille(self, p, d, L, l, c):
        d = np.asarray(d, float); d /= np.linalg.norm(d) + 1e-9
        n = np.cross(d, [0.2, 0.1, 1.0]); n /= np.linalg.norm(n) + 1e-9
        P = np.array([p - n * l / 2, p + n * l / 2, p + d * L * 0.6 + n * l / 2 - [0, 0, 0.03 * L], p + d * L - [0, 0, 0.1 * L], p + d * L * 0.6 - n * l / 2 - [0, 0, 0.03 * L]])
        self.pose(P, [(0, 1, 2, 3, 4)], c)

    # ── charpente : axe, rameaux, brindilles ──
    def ramure(self, nb=9, ouverture=0.95, long=0.8, brins=5, axe=1.62, plat=0.16, courbe=0.2):
        """Rend la liste des brindilles (suites de points), de la base à la pointe, dans une silhouette ovoïde irrégulière."""
        r = self.r; T = np.linspace(0, 1, 9); devie = r.normal(0, 0.12)
        A = np.column_stack([devie * np.sin(T * 3), -1 + axe * T, 0.05 * np.sin(T * 4)])
        self.tige(A, 0.018, 0.005); bouts = [A[3:]]
        for k in range(nb):
            t = 0.05 + 0.86 * (k + r.uniform(-0.2, 0.2)) / nb; o = np.array([np.interp(t, T, A[:, j]) for j in range(3)]); s = 1 if k % 2 else -1
            L = long * (0.30 + 0.80 * math.sin(math.pi * min(1, 0.24 + t * 0.66))) * r.uniform(0.75, 1.1); a = math.pi / 2 - s * ouverture * r.uniform(0.75, 1.15) * (1.05 - 0.4 * t)
            u = np.linspace(0, 1, 7)[:, None]; z = r.normal(0, plat)
            B = o + u * L * np.array([math.cos(a), math.sin(a), z]) + (u ** 2) * [0, courbe * L, -0.05]
            self.tige(B, 0.009, 0.003); bouts.append(B)
            for j in range(brins):
                q = 0.25 + 0.7 * (j + r.uniform(0, 0.6)) / brins; o2 = np.array([np.interp(q, u[:, 0], B[:, i]) for i in range(3)]); a2 = a + (1 if j % 2 else -1) * r.uniform(0.45, 0.95); l2 = L * 0.46 * r.uniform(0.6, 1.1) * (1.15 - 0.5 * q)
                D = o2 + np.linspace(0, 1, 5)[:, None] * l2 * np.array([math.cos(a2), math.sin(a2), r.normal(0, plat * 1.3)])
                self.tige(D, 0.005, 0.002); bouts.append(D)
        return bouts

    def feuillage(self, bouts, pas, fait, depuis=0.15):
        """Pose une feuille tous les `pas` le long des brindilles, alternées ; fait(p, direction, rang)."""
        r = self.r; k = 0
        for B in bouts:
            s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(B, axis=0), axis=1))])
            for q in np.arange(depuis * s[-1], s[-1] + 1e-6, pas):
                p = np.array([np.interp(q, s, B[:, i]) for i in range(3)]); e = np.array([np.interp(min(q + 0.02, s[-1]), s, B[:, i]) - np.interp(max(q - 0.02, 0), s, B[:, i]) for i in range(3)]); e /= np.linalg.norm(e) + 1e-9
                k += 1; a = (1 if k % 2 else -1) * r.uniform(0.45, 1.15) * (0.25 if q > s[-1] - pas else 1)
                d = np.array([e[0] * math.cos(a) - e[1] * math.sin(a), e[0] * math.sin(a) + e[1] * math.cos(a), r.normal(0.12, 0.35)])
                fait(p, d, k)


# ── les cases ──
def feuillu(g, c, L=0.105, l=0.062, forme="ovale", pas=0.045, var=0.12, fruits=None, **o):
    t = Rameau(g); r = t.r; b = t.ramure(**o)
    def fait(p, d, k):
        t.feuille(p, d, L * r.uniform(0.7, 1.15), l * r.uniform(0.8, 1.15), t.teinte(c, var), forme)
        if fruits and r.random() < fruits[1]:
            boule(t, p + [0, -0.03, 0.05], fruits[2] * r.uniform(0.8, 1.1), fruits[0])
    t.feuillage(b, pas, fait)
    return t


def platane(g, c, L=0.17, pas=0.085, **o):
    t = Rameau(g); r = t.r; b = t.ramure(**o)
    t.feuillage(b, pas, lambda p, d, k: t.palmee(p, d, L * r.uniform(0.6, 1.15), t.teinte(c, 0.11)))
    return t


def boule(t, c, R, coul):
    a, b = np.meshgrid(np.linspace(0, 2 * np.pi, 9)[:-1], np.linspace(0, np.pi, 6)); P = np.column_stack([(np.sin(b) * np.cos(a)).ravel(), np.cos(b).ravel(), (np.sin(b) * np.sin(a)).ravel()]) * R + c
    t.pose(P, [(i * 8 + j, i * 8 + (j + 1) % 8, (i + 1) * 8 + (j + 1) % 8, (i + 1) * 8 + j) for i in range(5) for j in range(8)], coul)


def pin(g, c, L=0.2, touffes=6, n=74, l=0.0085, **o):
    """Aiguilles en brosse au bout des rameaux seulement : on voit le ciel entre les touffes."""
    t = Rameau(g); r = t.r; b = t.ramure(**{**dict(nb=9, brins=4, long=0.78, courbe=0.35), **o})
    for B in b:
        for q in np.linspace(0.45, 1, touffes):
            p = np.array([np.interp(q, np.linspace(0, 1, len(B)), B[:, i]) for i in range(3)]); e = B[-1] - B[-2]; e = e / (np.linalg.norm(e) + 1e-9)
            for j in range(n // touffes + (n // 3 if q == 1 else 0)):
                d = e * r.uniform(0.35, 1.2) + r.normal(0, 0.62, 3) * [1, 1, 0.8]
                t.aiguille(p, d, L * r.uniform(0.7, 1.1), l, t.teinte(c, 0.15))
    return t


def sapin(g, c):
    """Branche de sapin à plat : axe, rameaux opposés, aiguilles courtes et serrées, un peu retombantes."""
    t = Rameau(g); r = t.r; A = np.column_stack([np.zeros(9), np.linspace(-1, 0.9, 9), np.zeros(9)]); t.tige(A, 0.02, 0.006); axes = [(A, 1.0)]
    for k in range(15):
        for s in (-1, 1):
            y = -0.92 + 1.7 * (k + r.uniform(-0.2, 0.2)) / 15; L = (0.92 * (1 - (k / 15) ** 1.4) + 0.12) * r.uniform(0.72, 1.05); a = r.uniform(0.62, 0.85); u = np.linspace(0, 1, 7)[:, None]
            B = [0, y, r.normal(0, 0.03)] + u * L * np.array([s * math.sin(a), math.cos(a), -0.12]) - (u ** 2) * [0, 0.12 * L, 0.05]; t.tige(B, 0.008, 0.003); axes.append((B, 0.8))
            for j in range(int(L * 6)):
                q = 0.3 + 0.6 * j / max(1, int(L * 6)); o = np.array([np.interp(q, u[:, 0], B[:, i]) for i in range(3)]); a2 = a + (0.6 if j % 2 else -0.6)
                D = o + np.linspace(0, 1, 4)[:, None] * L * 0.3 * np.array([s * math.sin(a2), math.cos(a2), -0.1]); t.tige(D, 0.005, 0.002); axes.append((D, 0.7))
    for B, f in axes:
        S = np.linalg.norm(B[-1] - B[0])
        for q in np.linspace(0.02, 1, max(4, int(S * 62))):
            p = np.array([np.interp(q, np.linspace(0, 1, len(B)), B[:, i]) for i in range(3)]); e = B[-1] - B[0]; e = e / (np.linalg.norm(e) + 1e-9)
            for s in (-1, 1, 0):
                n = np.array([-e[1] * s, e[0] * s, 0.5 if s == 0 else 0.15]); t.aiguille(p, e * 0.6 + n, 0.075 * r.uniform(0.8, 1.15), 0.011, t.teinte(c, 0.13))
    return t


def cypres(g, c):
    """Gerbe dressée de rameaux en écailles."""
    t = Rameau(g); r = t.r
    for k in range(64):
        x0 = r.normal(0, 0.24); y0 = r.uniform(-1, 0.25); L = r.uniform(0.45, 0.8); u = np.linspace(0, 1, 7)[:, None]; dx = x0 * 0.55 + r.normal(0, 0.1)
        B = np.array([x0, y0, r.normal(0, 0.12)]) + u * [dx, L, 0] + u ** 2 * [-dx * 0.5, 0, 0]
        for q in np.linspace(0, 1, 15):
            p = np.array([np.interp(q, u[:, 0], B[:, i]) for i in range(3)])
            for s in (-1, 1):
                d = np.array([s * r.uniform(0.35, 0.8), 1, r.normal(0, 0.4)]); cc = t.teinte(c, 0.12) * (0.75 + 0.35 * q)
                t.feuille(p, d, 0.12 * (1.15 - 0.6 * q), 0.026, cc, "lance", 0.5, 0.05); t.feuille(p + d * 0.05, d + [s * 0.5, 0, 0], 0.07, 0.02, cc, "lance", 0.5, 0.05)
    return t


def palme(g, c):
    t = Rameau(g); r = t.r; t.tige(np.column_stack([0 * np.arange(9), np.linspace(-1, 0.9, 9), 0.03 * np.arange(9)]), 0.022, 0.004, (0.46, 0.45, 0.28))
    for k in range(62):
        s = k / 61
        for m in (-1, 1):
            L = (0.30 + 0.72 * math.sin(math.pi * min(1, 0.1 + s * 0.86))) * 0.86 * r.uniform(0.92, 1.04); a = 1.12 - 0.62 * s + r.normal(0, 0.05)
            t.feuille(np.array([0, -0.86 + 1.74 * s, 0.03 * s * 8]), [m * math.sin(a), math.cos(a), r.normal(0.1, 0.12)], L, 0.032, t.teinte(c, 0.1), "lance", 0.9, 0.12, 0.25)
    return t


def longues(g, c, L=0.24, l=0.04, pas=0.05, retombe=0.6, fleurs=None, **o):
    """Feuilles étroites (eucalyptus, mimosa, laurier-rose), qui retombent plus ou moins ; fleurs = (couleur, part, taille)."""
    t = Rameau(g); r = t.r; b = t.ramure(**o)
    def fait(p, d, k):
        if fleurs and r.random() < fleurs[1]:
            for _ in range(5):
                boule(t, p + r.normal(0, 0.035, 3) + [0, 0, 0.09], fleurs[2] * r.uniform(0.6, 1.1), t.teinte(fleurs[0], 0.08, 0.02))
            return
        t.feuille(p, np.asarray(d) - [0, retombe, 0], L * r.uniform(0.65, 1.1), l * r.uniform(0.8, 1.2), t.teinte(c, 0.11), "lance", 0.3, 0.2)
    t.feuillage(b, pas, fait)
    return t


def herbe(g, bases, n, L, l, evas, epis=0.0, fleurs=None):
    """Brins courbés plantés le long du bas de la case, plus serrés au centre."""
    t = Rameau(g); r = t.r
    for k in range(n):
        x = np.clip(r.normal(0, 0.36), -0.86, 0.86); a = r.normal(0, evas) + x * evas * 0.7; h = L * r.uniform(0.45, 1.0) * (1 - 0.35 * abs(x)); z = r.uniform(-0.25, 0.25); c = t.teinte(bases[r.integers(len(bases))], 0.12)
        u = np.linspace(0, 1, 6); bend = r.uniform(0.1, 0.55) * np.sign(a + 1e-3); A = np.column_stack([x + h * (np.sin(a) * u + bend * 0.5 * u ** 2.4), -1 + h * (np.cos(a) * u - 0.18 * abs(bend) * u ** 3), z + 0 * u]); A[:, 0] = np.clip(A[:, 0], -0.97, 0.97)
        w = l * (1 - u ** 1.6) + 0.0015; nrm = np.gradient(A, axis=0); nrm = np.column_stack([-nrm[:, 1], nrm[:, 0], 0 * u]); nrm /= np.linalg.norm(nrm, axis=1)[:, None] + 1e-9
        P = np.vstack([A - nrm * w[:, None] / 2, A + nrm * w[:, None] / 2 + [0, 0, 0.004]]); C = np.vstack([np.outer(0.72 + 0.33 * u, c)] * 2)
        t.pose(P, [(j, j + 1, 7 + j, 6 + j) for j in range(5)], np.clip(C, 0, 1))
        if r.random() < epis:
            for j in range(16):
                q = A[-1] - (A[-1] - A[-2]) * j * 0.075; t.feuille(q, [r.normal(0, 0.5), 0.8, r.normal(0, 0.4)], 0.055, 0.014, t.teinte((0.66, 0.57, 0.38), 0.1), "lance")
        if fleurs and r.random() < fleurs[1]:
            boule(t, A[-1] + [0, 0, 0.05], fleurs[2] * r.uniform(0.7, 1.2), t.teinte(fleurs[0][r.integers(len(fleurs[0]))], 0.06, 0.02))
    return t


def canne(g, c):
    t = Rameau(g); r = t.r
    for k in range(17):
        x = r.uniform(-0.6, 0.6); h = r.uniform(1.1, 1.9); a = x * 0.25 + r.normal(0, 0.05); u = np.linspace(0, 1, 8); z = r.uniform(-0.3, 0.3); A = np.column_stack([x * 0.7 + h * np.sin(a) * u, -1 + h * u, z + 0 * u]); t.tige(A, 0.013, 0.006, np.array((0.55, 0.55, 0.32)))
        for j in range(13):
            q = 0.18 + 0.8 * j / 13; p = np.array([np.interp(q, u, A[:, i]) for i in range(3)]); s = 1 if j % 2 else -1
            t.feuille(p, [s * 1.0, r.uniform(0.35, 1.0), r.normal(0, 0.4)], r.uniform(0.32, 0.48), 0.036, t.teinte(c, 0.12), "lance", 0.3, 0.55)
        if r.random() < 0.45:
            for j in range(60):
                q = r.random(); p = A[-1] + [r.normal(0, 0.05) * (1.1 - q), 0.22 * q - 0.06, 0.03]; t.feuille(p, [r.normal(0, 0.6), 1, 0.2], 0.07, 0.012, t.teinte((0.70, 0.64, 0.50), 0.08), "lance")
    return t


VERTS = dict(feuillu=(0.33, 0.40, 0.17), chene=(0.27, 0.33, 0.18), platane=(0.38, 0.45, 0.19), olive=(0.44, 0.49, 0.36), pin=(0.33, 0.41, 0.20), sapin=(0.19, 0.28, 0.17), cypres=(0.22, 0.30, 0.16))
CASES = {
    0: lambda: feuillu(1, VERTS["feuillu"], 0.115, 0.07, pas=0.040, nb=11, brins=6),
    1: lambda: feuillu(2, VERTS["feuillu"], 0.115, 0.07, pas=0.044, nb=9, ouverture=1.15, long=0.95, brins=6),
    2: lambda: feuillu(3, VERTS["chene"], 0.085, 0.045, pas=0.033, nb=10, brins=6),
    3: lambda: feuillu(4, VERTS["chene"], 0.085, 0.045, pas=0.038, nb=8, ouverture=1.2, long=0.9, brins=6),
    4: lambda: platane(5, VERTS["platane"], nb=8, brins=4),
    5: lambda: platane(6, VERTS["platane"], nb=7, ouverture=1.2, long=0.88, brins=4, pas=0.095),
    6: lambda: feuillu(7, VERTS["olive"], 0.14, 0.036, "lance", pas=0.027, nb=11, brins=6, courbe=0.3),
    7: lambda: feuillu(8, VERTS["olive"], 0.14, 0.036, "lance", pas=0.032, nb=9, ouverture=1.2, long=0.95, brins=6, courbe=-0.1),
    8: lambda: pin(9, VERTS["pin"]),
    9: lambda: pin(10, VERTS["pin"], nb=6, ouverture=1.2, long=0.88, brins=4),
    10: lambda: sapin(11, VERTS["sapin"]),
    11: lambda: cypres(12, VERTS["cypres"]),
    12: lambda: palme(13, (0.36, 0.43, 0.20)),
    13: lambda: longues(14, (0.40, 0.47, 0.33), pas=0.06, retombe=0.9, nb=8, brins=4),
    14: lambda: platane(15, (0.36, 0.46, 0.15), L=0.27, pas=0.13, nb=7, brins=3, ouverture=1.1),
    15: lambda: feuillu(16, (0.34, 0.43, 0.18), 0.15, 0.05, pas=0.055, nb=8, brins=4, fruits=((0.86, 0.47, 0.22), 0.012, 0.035)),
    16: lambda: feuillu(17, (0.36, 0.40, 0.23), 0.07, 0.013, "lance", pas=0.017, nb=13, brins=5, ouverture=0.75, long=0.95, courbe=0.5),
    17: lambda: feuillu(18, (0.30, 0.37, 0.19), 0.07, 0.03, pas=0.028, nb=12, brins=5, ouverture=0.95, long=0.9),
    18: lambda: longues(19, (0.35, 0.43, 0.26), 0.16, 0.022, pas=0.036, retombe=0.3, fleurs=((0.93, 0.76, 0.16), 0.30, 0.018)),
    19: lambda: longues(20, (0.28, 0.38, 0.20), 0.2, 0.036, pas=0.052, retombe=-0.2, fleurs=((0.86, 0.42, 0.52), 0.16, 0.026)),
    20: lambda: canne(21, (0.42, 0.49, 0.25)),
    21: lambda: herbe(22, [(0.40, 0.47, 0.20), (0.34, 0.43, 0.17), (0.52, 0.52, 0.28)], 150, 1.7, 0.026, 0.30),
    22: lambda: herbe(23, [(0.36, 0.45, 0.18), (0.42, 0.49, 0.21), (0.48, 0.49, 0.25)], 240, 1.15, 0.019, 0.42),
    23: lambda: herbe(24, [(0.66, 0.58, 0.38), (0.58, 0.52, 0.32), (0.50, 0.49, 0.28)], 130, 1.6, 0.017, 0.26, 0.4),
    24: lambda: herbe(25, [(0.60, 0.54, 0.35), (0.52, 0.49, 0.29), (0.68, 0.61, 0.42)], 230, 1.05, 0.016, 0.45),
    25: lambda: herbe(26, [(0.38, 0.46, 0.19), (0.50, 0.50, 0.27)], 150, 1.4, 0.021, 0.36, 0.1, ([(0.88, 0.86, 0.80), (0.86, 0.72, 0.20), (0.62, 0.42, 0.66), (0.80, 0.22, 0.14)], 0.16, 0.026)),
    26: lambda: pin(27, (0.24, 0.33, 0.18), 0.13, 6, 60, 0.0085, nb=10, brins=4, long=0.7),
    27: lambda: feuillu(28, (0.36, 0.44, 0.18), 0.10, 0.082, "ronde", pas=0.05, nb=11, brins=4, ouverture=0.7, long=0.7),
}


def matiere():
    m = bpy.data.materials.new("feuille"); m.use_nodes = True; N = m.node_tree.nodes; K = m.node_tree.links; N.clear()
    a = N.new("ShaderNodeAttribute"); a.attribute_name = "teinte"; s = N.new("ShaderNodeBsdfPrincipled"); s.inputs["Roughness"].default_value = 0.5; s.inputs["Specular IOR Level"].default_value = 0.22
    t = N.new("ShaderNodeBsdfTranslucent"); x = N.new("ShaderNodeMixShader"); x.inputs[0].default_value = 0.28; o = N.new("ShaderNodeOutputMaterial")
    K.new(a.outputs["Color"], s.inputs["Base Color"]); K.new(a.outputs["Color"], t.inputs["Color"]); K.new(s.outputs[0], x.inputs[1]); K.new(t.outputs[0], x.inputs[2]); K.new(x.outputs[0], o.inputs[0])
    return m


def scene():
    bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene
    S.render.engine = "CYCLES"; S.cycles.device = "CPU"; S.cycles.samples = 12; S.cycles.use_denoising = False; S.cycles.max_bounces = 4; S.render.threads_mode = "FIXED"; S.render.threads = 4
    S.render.resolution_x = S.render.resolution_y = COTE; S.render.film_transparent = True; S.render.image_settings.file_format = "PNG"; S.render.image_settings.color_mode = "RGBA"; S.view_settings.view_transform = "Standard"
    w = bpy.data.worlds.new("ciel"); S.world = w; w.use_nodes = True; w.node_tree.nodes["Background"].inputs[0].default_value = (1, 1, 1, 1); w.node_tree.nodes["Background"].inputs[1].default_value = 0.75
    l = bpy.data.lights.new("soleil", "SUN"); l.energy = 1.5; l.angle = 0.5; o = bpy.data.objects.new("soleil", l); o.rotation_euler = (math.radians(-42), math.radians(12), 0); S.collection.objects.link(o)
    c = bpy.data.cameras.new("photo"); c.type = "ORTHO"; c.ortho_scale = 2.0; k = bpy.data.objects.new("photo", c); k.location = (0, 0, 5); S.collection.objects.link(k); S.camera = k
    return S


def cadre(t):
    """Recentre et réduit le rameau pour tenir dans la case, attache au milieu du bas."""
    P = np.vstack(t.P); m = np.abs(P[:, 0]).max(); h = P[:, 1].max() + 1; e = min(0.97 / m, 1.96 / h); P[:, 0] *= e; P[:, 1] = (P[:, 1] + 1) * e - 0.985; P[:, 2] *= e
    return P


def main():
    dos = sys.argv[1]; os.makedirs(dos, exist_ok=True); quoi = [int(k) for k in sys.argv[2].split(",")] if len(sys.argv) > 2 else sorted(CASES)
    for k in quoi:
        S = scene(); t = CASES[k](); P = cadre(t); C = np.vstack(t.C)
        m = bpy.data.meshes.new("rameau"); m.from_pydata(P.tolist(), [], t.F); a = m.color_attributes.new("teinte", "FLOAT_COLOR", "POINT")
        a.data.foreach_set("color", np.column_stack([np.where(C <= 0.04045, C / 12.92, ((C + 0.055) / 1.055) ** 2.4), np.ones(len(C))]).ravel()); m.materials.append(matiere())
        for p in m.polygons: p.use_smooth = True
        o = bpy.data.objects.new("rameau", m); S.collection.objects.link(o); S.render.filepath = os.path.join(dos, f"case_{k:02d}.png"); bpy.ops.render.render(write_still=True)
        print("case", k, len(t.F), "faces", flush=True)


if __name__ == "__main__":
    main()
