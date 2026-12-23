"""Poids lourds et tracteur : camion de pompiers, bus jaune du département, tracteur vert. Formes inventées, aucune marque."""
import math

import numpy as np

from vehicules_formes import bande, colle, coque, grille
from vehicules_outils import Maille, _epure, angle, arrondi, boite, boule, carrosserie, cote, cylindre, distance, face, place, revolution, souple, trace_joint, tube
from vehicules_pieces import conducteur, doublure, extrait, optique, passages, plaque, roue, siege, volant
from vehicules_voitures import Voiture

SUR = ["peinture", "cadre", "noirmat", "blanc", "jaune", "rouge"]


def rang(ar, av, z, W, X, n, fut):
    """Contour à la hauteur z. fut = (arrière, avant) du corps : près du toit, plus court, les colonnes se resserrent d'autant (sinon la tôle se replie)."""
    X = np.array(X, float)
    m, a, b = X[len(X) // 2], max(X[0], ar + X[0] - fut[0]), min(X[-1], av + X[-1] - fut[1])
    X = np.where(X > m, m + (X - m) * (b - m) / (X[-1] - m), m + (X - m) * (a - m) / (X[0] - m))
    return dict(ar=(ar, z), av=(av, z), X=X, Z=np.full(9, float(z)), W=W, n=n)


def un_cote(f, s):
    return lambda V: np.maximum(f(V), -s * V[:, 1])


def montre_grille(M, nom, xs, ys, pas, r=0.012, axe="y"):
    for z in pas:
        tube(M, nom, [(xs(y, z), y, z) for y in ys], r, 5)


def joints_larges(F):
    """Jeux des portes et des trappes à l'échelle d'un poids lourd : plus larges, moins de points."""
    F["trait"] = [0.005, 0.002]
    F["joints"] = [[L[k] for k in _epure(np.array(L)[:, :3], 0, len(L) - 1, 0.002, 0.5)] for L in F["joints"]]


class Bus(Voiture):
    """Bus de ligne de 11,8 m, plancher bas, grande baie avant, deux portes à droite."""

    toit_noir = False
    habit, couvre = "habit", None
    centres, passage, garde = (3.1, -2.8), 0.6, (0.49, 1.0)
    essieux, rayon, voies = (3.1, -2.8), 0.49, (1.09, 1.09)
    demi_passage = 1.22
    PV_AR, PV_AV = (-5.62, 0.98), (5.3, 0.9)
    vitres = [(4.02, 3.28), (3.18, 1.98), (1.88, 0.98), (-0.48, -1.62), (-1.72, -2.9), (-3.0, -4.18), (-4.28, -5.3)]  # baies des flancs, de l'avant vers l'arrière
    portes = [(5.22, 4.12), (0.92, -0.42)]

    def __init__(self):
        X = [-5.6, -4.5, -2.8, -1.2, 0.4, 1.9, 3.1, 4.3, 5.3]
        L = []
        for z, av, ar, w in ((0.3, 5.76, -5.8, 1.16), (0.4, 5.86, -5.88, 1.22), (0.62, 5.905, -5.9, 1.25), (0.9, 5.91, -5.9, 1.25), (1.15, 5.9, -5.9, 1.25), (1.5, 5.875, -5.89, 1.245), (2.0, 5.81, -5.88, 1.238), (2.45, 5.72, -5.86, 1.225), (2.72, 5.63, -5.83, 1.2), (2.9, 5.5, -5.76, 1.13), (3.02, 5.25, -5.6, 0.98)):
            L.append(rang(ar, av, z, [w * 0.985] + [w] * 7 + [w * 0.965], X, (5.0, 3.2), (-5.9, 5.91)))
        self.rangs, self.faite = L, [(-5.05, 3.06), (-2.0, 3.075), (2.0, 3.075), (4.5, 3.06)]
        self.decors = []

    def vitrage(self):
        M = self.M
        baie = face([(0, 1.0), (1.02, 1.0), (1.12, 1.12), (1.12, 2.4), (1.0, 2.5), (0, 2.52)], 1, 0.06, 5.0)
        devant = angle([(-0.1, 1.0), (1.18, 1.0), (1.36, 1.12), (1.36, 2.42), (1.26, 2.5), (-0.1, 2.52)], 1, self.PV_AV, 0.08)
        self.zp = devant
        self.zl = face([(0, 1.52), (0.92, 1.52), (1.0, 1.6), (1.0, 2.36), (0.92, 2.44), (0, 2.44)], -1, 0.06, 5.4)
        bande = cote([(5.32, 1.12), (5.32, 2.54), (-5.42, 2.54), (-5.42, 1.12)], 0.1, 0.8)
        M.peint(bande, "cadre", ["peinture"])
        M.peint(lambda V: devant(V) - 0.03, "cadre", ["peinture"])
        M.peint(lambda V: self.zl(V) - 0.03, "cadre", ["peinture"])
        M.peint(angle([(-0.1, 2.5), (1.02, 2.5), (1.02, 2.84), (-0.1, 2.86)], 1, self.PV_AV, 0.05), "noir", ["peinture", "cadre"])
        zones = [cote([(a, 1.17), (a, 2.47), (b, 2.47), (b, 1.17)], 0.07, 0.8) for a, b in self.vitres]
        gauche = [un_cote(cote([(a, 1.17), (a, 2.47), (b, 2.47), (b, 1.17)], 0.07, 0.8), -1) for a, b in ((5.18, 4.12), (0.88, -0.38))]
        battants = []
        for a, b in self.portes:
            for k in (0, 1):
                x0, x1 = a - (a - b) * k / 2 - 0.05, a - (a - b) * (k + 1) / 2 + 0.05
                battants.append(un_cote(cote([(x0, 0.46), (x0, 2.42), (x1, 2.42), (x1, 0.46)], 0.05, 0.8), 1))
            M.peint(un_cote(cote([(a, 0.36), (a, 2.5), (b, 2.5), (b, 0.36)], 0.03, 0.8), 1), "cadre", ["peinture"])
        toutes = zones + gauche + battants
        self.zc = lambda V: np.minimum.reduce([f(V) for f in toutes])
        for f, nom in ((self.zc, "verre"), (devant, "verre"), (self.zl, "verrefonce")):
            M.enfonce(M.peint(f, nom), 0.008, "cadre")
        self.battants = battants
        del baie

    def bas_de_caisse(self):
        M = self.M
        M.peint(lambda V: V[:, 2] - 0.4, "noirmat", ["peinture"])
        # bouclier avant, calandre basse
        z = M.peint(face([(0, 0.66), (0.62, 0.66), (0.68, 0.72), (0.66, 0.84), (0, 0.85)], 1, 0.03, 5.2), "noirmat", ["peinture"])
        M.enfonce(z, 0.03, "noirmat")
        for zz in (0.7, 0.755, 0.81):
            tube(M, "noir", [(M.bout(y, zz, 1) + 0.02, y, zz) for y in np.linspace(-0.62, 0.62, 9)], 0.012, 5)
        z = M.peint(face([(0, 0.72), (0.72, 0.72), (0.72, 1.3), (0, 1.3)], -1, 0.04, 5.4), "noirmat", ["peinture"])  # grille du moteur
        M.enfonce(z, 0.03, "noirmat")
        for zz in np.arange(0.79, 1.27, 0.085):
            boite(M, "noir", (0.03, 1.4, 0.03), (-5.888, 0, zz), (0, 0.5, 0), 0, 1)
        # filet rouge au bas des vitres
        bande(M, lambda V: V[:, 2], 1.03, 1.075, "rouge", ["peinture"])

    def eclairage(self):
        M, S, pa, pv = self.M, self.peau, self.PV_AR, self.PV_AV
        a = lambda P, e=0.01, **k: angle(P, 1, pv, e, **k)
        L = [
            (a([(0.79, 0.655), (1.15, 0.70), (1.15, 0.715), (0.79, 0.67)], 0.003), "lueurjour", 0.012),
            (a([(0.8, 0.70), (0.90, 0.71), (0.90, 0.81), (0.8, 0.80)], 0.03), "phare", 0.02),
            (a([(0.94, 0.72), (1.04, 0.735), (1.04, 0.83), (0.94, 0.815)], 0.03), "phare", 0.02),
        ]
        for s, n in ((-1, "lueurcligG"), (1, "lueurcligD")):
            L.append((a([(1.08, 0.745), (1.17, 0.76), (1.17, 0.85), (1.08, 0.84)], 0.02, un=s), n, 0.016))
        optique(M, S, a([(0.76, 0.635), (1.16, 0.68), (1.23, 0.74), (1.22, 0.88), (0.98, 0.855), (0.77, 0.83)], 0.04), "noir", "optique", 0.05, 0.004, L)
        a = lambda P, e=0.02, **k: angle(P, -1, pa, e, **k)
        L = [(a([(0.88, 1.12), (1.0, 1.12), (1.0, 1.3), (0.88, 1.3)]), "lueurstop", 0.014), (a([(0.88, 0.72), (1.0, 0.72), (1.0, 0.82), (0.88, 0.82)]), "lueurrecul", 0.014)]
        for s, n in ((-1, "lueurcligG"), (1, "lueurcligD")):
            L.append((a([(0.88, 0.88), (1.0, 0.88), (1.0, 1.06), (0.88, 1.06)], un=s), n, 0.014))
        optique(M, S, a([(0.84, 0.68), (1.04, 0.68), (1.05, 1.36), (0.85, 1.36)], 0.04), "feufond", "cabochon", 0.04, 0.005, L)

    def joints(self):
        M = self.M
        for a, b in self.portes:
            m = (a + b) / 2
            for x0, x1 in ((a, m), (m, b)):
                trace_joint(M, un_cote(cote([(x0, 0.37), (x0, 2.49), (x1, 2.49), (x1, 0.37)], 0.02, 0.8), 1), SUR)
        for x in (2.3, -0.9, -3.7, -4.7):
            trace_joint(M, lambda V, x=x: np.maximum(np.maximum(x - V[:, 0], 0.8 - np.abs(V[:, 1])), V[:, 2] - 1.03), SUR)
        trace_joint(M, face([(0, 0.62), (0.8, 0.62), (0.8, 1.42), (0, 1.42)], -1, 0.04, 5.4), SUR)
        trace_joint(M, cote([(-3.75, 0.55), (-3.75, 0.98), (-4.65, 0.98), (-4.65, 0.55)], 0.03, 0.8), SUR)

    def dessous(self):
        boite(self.M, "noirmat", (11.2, 1.9, 0.06), (0, 0, 0.34), biseau=0.02, seg=1)

    def accessoires(self):
        M = self.M
        # climatisation et batteries sur le toit
        for x, l, h, nom in ((-2.9, 3.3, 0.26, "peinture"), (1.4, 2.5, 0.2, "peinture")):
            souple(M, nom, (l, 1.75, h * 2), (x, 0, 3.05), forme=lambda a, b, c: (a * (1 - 0.06 * max(0, c)), b * (1 - 0.12 * max(0, c)), c), niveau=2)
        for x in (-3.7, -2.9, -2.1):
            cylindre(M, "noirmat", 0.3, 0.3, 0.03, (x, 0, 3.305), seg=22)
        for x in (3.8, -0.4):
            boite(M, "gris", (0.75, 0.75, 0.08), (x, 0, 3.1), biseau=0.03, seg=2)
        # rétroviseurs suspendus
        for s in (1, -1):
            tube(M, "noir", [(5.48, s * 1.06, 2.66), (5.86, s * 1.26, 2.7), (6.05, s * 1.36, 2.6), (6.07, s * 1.38, 2.42)], 0.024, 7)
            souple(M, "noir", (0.13, 0.25, 0.5), (6.07, s * 1.38, 2.2), (0, 0, s * 0.12), lambda a, b, c: (a * (1 - 0.2 * abs(c)) + 0.12 * (1 - abs(b)), b, c))
            boite(M, "miroir", (0.008, 0.2, 0.42), (6.005, s * 1.373, 2.2), (0, 0, s * 0.12), 0.003, 1)
            for x in (4.6, 1.4, -1.8, -5.0):  # feux de gabarit
                boite(M, "lueurcligD" if s > 0 else "lueurcligG", (0.08, 0.014, 0.035), (x, s * (M.surface(x, 0.62, s) + 0.004), 0.62), biseau=0.005, seg=1)
        for y0, y1 in ((0.05, 0.92), (-0.85, 0.02)):  # essuie-glaces
            tube(M, "noirmat", [(5.93 - 0.05 * abs(y0 + (y1 - y0) * t) ** 2 - 0.03 * t, y0 + (y1 - y0) * t, 1.03 + 0.42 * t) for t in np.linspace(0, 1, 6)], 0.011, 5)
        for k, f in enumerate(self.battants):  # barres de porte
            x = self.portes[k // 2][0] - (self.portes[k // 2][0] - self.portes[k // 2][1]) * (0.44 if k % 2 == 0 else 0.56)
            tube(M, "jaune", [(x, 1.2, 0.8), (x, 1.17, 1.3), (x, 1.18, 1.8)], 0.016, 6)
        self.plaques = [plaque(M, M.bout(0.1, 0.52, 1) + 0.006, 0.53, 1), plaque(M, M.bout(0.1, 0.56, -1) - 0.006, 0.56, -1)]

    def interieur(self):
        M = self.M
        M.fusionne(doublure(self.rangs, self.faite, carrosserie, [self.zc, self.zp, self.zl], 0.08))
        boite(M, "interieur", (11.0, 2.3, 0.05), (-0.2, 0, 0.62), biseau=0)
        souple(M, "interieur", (0.62, 2.1, 0.5), (5.38, 0, 0.98), forme=lambda a, b, c: (a, b, c * (1 - 0.35 * max(0, a))))
        for x in np.arange(-5.0, 2.7, 0.94):
            for y in (-0.72, 0.72):
                if y > 0 and -0.9 < x < 1.3:
                    continue
                boite(M, "bleu", (0.09, 0.86, 0.74), (x, y, 1.32), (0, -0.14, 0), 0.04, 1)
                boite(M, "bleu", (0.42, 0.86, 0.1), (x + 0.24, y, 1.02), biseau=0.04, seg=1)
        for x, y in ((2.75, 0.35), (1.3, 0.35), (-0.75, 0.35), (-0.75, -0.35), (1.3, -0.3)):  # mains courantes
            tube(M, "jaune", [(x, y, 0.64), (x, y, 1.8), (x, y, 2.9)], 0.018, 6)
        siege(M, 4.28, -0.62, 1.05, 0.5, 0.72, 0.16)
        volant(M, 4.98, -0.62, 1.42, 0.23, 0.9)
        conducteur(M, 4.3, -0.62, 1.05, (4.98, -0.62, 1.42), "habit", None)
        for x, y, h in ((2.74, 0.9, "rouge"), (1.8, -0.52, "vert"), (-1.02, -0.9, "orange"), (-2.9, 0.55, "blanc")):
            conducteur(M, x, y, 1.04, (x + 0.3, y, 1.18), h if h != "vert" else "bleu", None)

    def plus(self):
        M = self.M
        self.decor("image:busFlanc", (0.3, 2.9), (2.555, 2.88), (10, 3), 0.008)  # au-dessus des vitres : les portes ne le coupent pas
        x = np.linspace(-0.85, 0.85, 11)
        # girouette : grille de face, même format que les décors de flanc
        P = [(M_face(self.peau, y, z) + 0.012, z, y) for y in x for z in np.linspace(2.565, 2.79, 3)]
        self.decors.append({"image": "image:busGirouette", "n": [10, 2], "sens": -1, "points": [round(float(v), 4) for p in P for v in p]})
        un = [d for d in self.decors]
        self.decor("image:busCote", (3.2, 4.0), (2.2, 2.44), (3, 1), 0.012)
        self.decors = un + [d for d in self.decors[len(un) :] if d["sens"] > 0]

    def construit(self):
        O, F = Voiture.construit(self)
        O["roue"] = roue(0.49, 0.3, 0.29, camion=True)
        F["buts"] = {"caisse": 8420, "dedans": 1950, "roue": 560}
        joints_larges(F)
        return O, F


def M_face(P, y, z):
    V = P.V[P.V[:, 0] > 0]
    return V[np.argmin((V[:, 1] - y) ** 2 + (V[:, 2] - z) ** 2 - 0.02 * V[:, 0]), 0]


class Pompiers(Voiture):
    """Fourgon incendie rouge : cabine double avancée, coffres à rideaux, échelle sur le toit."""

    toit_noir = False
    centres, passage, garde = (1.95,), 0.62, (0.5, 0.95)
    essieux, rayon, voies = (1.95, -2.15), 0.5, (1.03, 1.03)
    demi_passage = 1.19
    PV_AR, PV_AV = (1.3, 0.9), (3.2, 0.92)
    vitre_cote = [(3.28, 1.4), (2.42, 1.38), (2.42, 2.26), (3.05, 2.26)]

    def __init__(self):
        X = [1.12, 1.35, 1.65, 1.95, 2.25, 2.55, 2.85, 3.05, 3.26]
        L = []
        for z, av, w in ((0.42, 3.62, 1.15), (0.52, 3.71, 1.2), (0.75, 3.745, 1.215), (1.0, 3.745, 1.215), (1.3, 3.73, 1.215), (1.55, 3.69, 1.21), (1.9, 3.62, 1.195), (2.25, 3.54, 1.172), (2.5, 3.45, 1.135), (2.66, 3.32, 1.06), (2.75, 3.12, 0.93)):
            L.append(rang(1.04, av, z, [w] * 8 + [w * 0.975], X, (8.0, 3.2), (1.04, 3.745)))
        self.rangs, self.faite = L, [(1.25, 2.785), (1.8, 2.795), (2.3, 2.795), (2.7, 2.785)]
        self.decors = []

    def vitrage(self):
        M = self.M
        self.zc = cote(self.vitre_cote, 0.08, 0.7)
        self.zc2 = cote([(2.2, 1.38), (1.36, 1.38), (1.36, 2.26), (2.2, 2.26)], 0.08, 0.7)
        self.zp = angle([(-0.1, 1.4), (1.05, 1.4), (1.16, 1.5), (1.13, 2.2), (1.04, 2.3), (-0.1, 2.33)], 1, self.PV_AV, 0.07)
        self.zl = lambda V: np.full(len(V), 1.0)
        for f in (self.zc, self.zc2, self.zp):
            M.peint(lambda V, f=f: f(V) - 0.032, "cadre", ["peinture"])
        for f, nom in ((self.zc, "verre"), (self.zc2, "verrefonce"), (self.zp, "verre")):
            M.enfonce(M.peint(f, nom), 0.008, "cadre")

    def bas_de_caisse(self):
        M = self.M
        M.peint(lambda V: V[:, 2] - 0.8, "blanc", ["peinture"])
        bande(M, lambda V: np.where(V[:, 0] < 3.3, V[:, 2], V[:, 2] - (V[:, 0] - 3.3)), 0.965, 1.075, "jaune", ["peinture"])
        self.calandre()
        z = M.peint(face([(0, 0.5), (0.6, 0.5), (0.56, 0.66), (0, 0.66)], 1, 0.03, 3.3), "noirmat", ["blanc"])
        M.enfonce(z, 0.04, "noirmat")

    def calandre(self):
        M = self.M
        z = M.peint(face([(0, 0.9), (0.68, 0.9), (0.76, 1.0), (0.7, 1.28), (0, 1.3)], 1, 0.05, 3.3), "noirmat", ["peinture"])
        M.enfonce(z, 0.04, "noirmat")
        for zz in (0.96, 1.03, 1.1, 1.17, 1.24):
            l = 0.68 - abs(zz - 1.05) * 0.3
            tube(M, "chrome" if zz == 1.1 else "noir", [(M.bout(y, zz, 1) + 0.03, y, zz) for y in np.linspace(-l, l, 9)], 0.014, 5)

    def eclairage(self):
        M, S, pv = self.M, self.peau, self.PV_AV
        a = lambda P, e=0.02, **k: angle(P, 1, pv, e, **k)
        L = [
            (a([(0.8, 0.70), (1.12, 0.70), (1.12, 0.715), (0.8, 0.715)], 0.003), "lueurjour", 0.012),
            (a([(0.81, 0.735), (0.93, 0.735), (0.93, 0.855), (0.81, 0.855)], 0.04), "phare", 0.02),
            (a([(0.96, 0.735), (1.08, 0.735), (1.08, 0.855), (0.96, 0.855)], 0.04), "phare", 0.02),
        ]
        for s, n in ((-1, "lueurcligG"), (1, "lueurcligD")):
            L.append((a([(1.11, 0.735), (1.19, 0.735), (1.19, 0.855), (1.11, 0.855)], 0.02, un=s), n, 0.016))
        optique(M, S, a([(0.77, 0.675), (1.2, 0.675), (1.23, 0.72), (1.22, 0.88), (0.77, 0.88)], 0.04), "noir", "optique", 0.05, 0.004, L)

    def joints(self):
        M = self.M
        # portes : le bas contourne le passage de roue
        for P in ([(3.32, 1.2), (3.3, 1.42), (3.1, 2.36), (2.34, 2.36), (2.34, 1.12), (2.5, 0.98), (2.62, 0.78), (2.64, 0.62), (2.8, 0.62), (2.85, 0.9)], [(2.29, 1.17), (2.29, 2.36), (1.24, 2.36), (1.24, 0.75), (1.31, 0.75), (1.38, 0.95), (1.6, 1.12), (1.95, 1.19)]):
            trace_joint(M, cote(P, 0.05, 0.7), SUR)
        trace_joint(M, face([(0, 1.335), (0.98, 1.335), (0.98, 0.89), (0, 0.89)], 1, 0.03, 3.3), SUR)

    def roues_et_passages(self):
        M = self.M
        Voiture.roues_et_passages(self)
        # caisse à coffres
        C = Maille()
        coque(C, "peinture", [(0.96, 1.62, 0, 0, 0), (0.96, 1.62, 1.18, 1.02, 1.03, 16, 16), (0.93, 1.62, 1.212, 1.05, 1.06, 18, 18), (-3.72, 1.62, 1.212, 1.05, 1.06, 18, 18), (-3.75, 1.62, 1.18, 1.02, 1.03, 16, 16), (-3.75, 1.62, 0, 0, 0)], 220, 0.05)
        self.boite = C
        C.peint(lambda V: V[:, 2] - 0.86, "blanc")
        bande(C, lambda V: V[:, 2], 0.965, 1.075, "jaune", ["peinture"])
        self.coffres = [(0.72, -0.62), (-0.76, -2.1), (-2.24, -3.58)]
        for a, b in self.coffres:
            f = cote([(a, 1.14), (a, 2.26), (b, 2.26), (b, 1.14)], 0.02, 0.9)
            C.peint(lambda V, f=f: f(V) - 0.03, "acier")
            C.enfonce(C.peint(f, "gris"), 0.03, "acier")
        f = face([(0, 1.0), (0.62, 1.0), (0.62, 2.3), (0, 2.3)], -1, 0.02, 3.6)
        C.peint(lambda V: f(V) - 0.03, "acier")
        C.enfonce(C.peint(f, "gris"), 0.03, "acier")
        for a, b in ((0.55, -0.5), (-3.05, -3.6)):  # coffres bas
            trace_joint(C, cote([(a, 0.64), (a, 0.84), (b, 0.84), (b, 0.64)], 0.02, 0.9), ["blanc"])
        x, zr, r = -2.15, 0.5, 0.62
        z = C.coupe(np.maximum(np.hypot(C.V[:, 0] - x, C.V[:, 2] - zr) - r, 0.7 - np.abs(C.V[:, 1])))
        C.rebord(z, lambda V: np.stack([np.zeros(len(V)), -np.sign(V[:, 1]) * 0.05, np.zeros(len(V))], 1), "noirmat")
        passages(C, [(x, zr)], r + 0.006, 1.19, 0.5)
        M.fusionne(C)
        M.joints += C.joints

    def dessous(self):
        boite(self.M, "noirmat", (7.0, 1.6, 0.14), (0, 0, 0.52), biseau=0.02, seg=1)

    def accessoires(self):
        M = self.M
        souple(M, "noirmat", (0.3, 2.36, 0.28), (3.68, 0, 0.5), forme=lambda a, b, c: (a - 0.55 * b * b, b, c), niveau=2, coupes=2)
        # rampe lumineuse, feux bleus de calandre et d'arrière
        boite(M, "noir", (0.36, 1.96, 0.05), (2.86, 0, 2.82), biseau=0.015, seg=2)
        for y in (-0.62, 0.62):
            boite(M, "lueurgyro", (0.3, 0.66, 0.13), (2.86, y, 2.9), biseau=0.045, seg=3)
        boite(M, "blanc", (0.28, 0.5, 0.11), (2.86, 0, 2.89), biseau=0.03, seg=2)
        for y in (-0.5, 0.5):
            boite(M, "lueurgyro", (0.03, 0.17, 0.05), (M.bout(y, 1.345, 1) + 0.01, y, 1.345), biseau=0.012, seg=1)
        for s in (1, -1):
            cylindre(M, "noir", 0.12, 0.12, 0.04, (-3.5, s * 0.98, 2.69), seg=16)
            cylindre(M, "lueurgyro", 0.105, 0.09, 0.17, (-3.5, s * 0.98, 2.79), seg=18)
            # feux arrière en colonne
            boite(M, "noir", (0.04, 0.19, 0.62), (-3.765, s * 1.05, 1.2), biseau=0.02, seg=2)
            for z, n in ((1.4, "lueurstop"), (1.2, "lueurcligD" if s > 0 else "lueurcligG"), (1.01, "lueurrecul")):
                boite(M, n, (0.03, 0.15, 0.15), (-3.785, s * 1.05, z), biseau=0.02, seg=2)
            # rétroviseurs
            tube(M, "noir", [(3.3, s * 1.12, 2.36), (3.5, s * 1.32, 2.38), (3.53, s * 1.36, 2.24)], 0.02, 6)
            tube(M, "noir", [(3.36, s * 1.16, 1.6), (3.5, s * 1.34, 1.62), (3.53, s * 1.36, 1.74)], 0.016, 6)
            souple(M, "noir", (0.13, 0.25, 0.52), (3.53, s * 1.37, 1.98), (0, 0, s * 0.12), lambda a, b, c: (a * (1 - 0.2 * abs(c)) + 0.12 * (1 - abs(b)), b, c))
            boite(M, "miroir", (0.008, 0.2, 0.44), (3.465, s * 1.363, 1.98), (0, 0, s * 0.12), 0.003, 1)
            for x in (2.5, 1.42):  # poignées et mains courantes
                boite(M, "noir", (0.2, 0.03, 0.045), (x, s * 1.23, 1.24), biseau=0.012, seg=2)
            for x in (2.32, 1.2):
                tube(M, "chrome", [(x, s * 1.2, 1.36), (x, s * 1.255, 1.42), (x, s * 1.255, 2.0), (x, s * 1.19, 2.08)], 0.014, 6)
            for x in (2.72, 1.32):
                boite(M, "acier", (0.42, 0.14, 0.035), (x + 0.02, s * 1.14, 0.5), biseau=0.01, seg=1)
            for a, b in self.coffres:  # barre de fermeture des rideaux
                tube(M, "noir", [(a - 0.25, s * 1.2, 1.2), (a - 0.27, s * 1.225, 1.2), (b + 0.27, s * 1.225, 1.2), (b + 0.25, s * 1.2, 1.2)], 0.013, 5)
            tube(M, "acier", [(0.8, s * 1.1, 2.68), (0.8, s * 1.1, 2.82), (-3.2, s * 1.1, 2.82), (-3.2, s * 1.1, 2.68)], 0.018, 6)
            boite(M, "lueurcligD" if s > 0 else "lueurcligG", (0.09, 0.014, 0.04), (-1.4, s * 1.216, 0.92), biseau=0.005, seg=1)
        # échelle à deux plans sur le toit
        for dy, dz, x0, x1 in ((0.27, 0.0, -3.9, 1.5), (0.2, 0.085, -3.6, 1.1)):
            for s in (1, -1):
                boite(M, "acier", (x1 - x0, 0.035, 0.075), ((x0 + x1) / 2, -0.28 + s * dy, 2.93 + dz), biseau=0.008, seg=1)
            for x in np.arange(x0 + 0.2, x1, 0.32):
                cylindre(M, "acier", 0.014, 0.014, 2 * dy, (x, -0.28, 2.93 + dz), (math.pi / 2, 0, 0), 6, False)
        for x in (0.75, -2.9):
            boite(M, "noir", (0.1, 0.8, 0.2), (x, -0.28, 2.8), biseau=0.02, seg=1)
        # dévidoir et tuyau roulé, coffre de toit
        for y in (0.42, 0.92):
            cylindre(M, "acier", 0.3, 0.3, 0.03, (-2.5, y, 2.96), (math.pi / 2, 0, 0), 24)
        for y in np.linspace(0.48, 0.86, 5):
            revolution(M, "rouge", [(0.2, -0.045), (0.25, -0.03), (0.265, 0), (0.25, 0.03), (0.2, 0.045)], place((-2.5, y, 2.96)), 20)
        boite(M, "gris", (1.7, 0.6, 0.24), (-0.6, 0.68, 2.8), biseau=0.03, seg=2)
        # échelle d'accès et marchepied à l'arrière
        for z in np.arange(0.95, 2.6, 0.3):
            cylindre(M, "acier", 0.013, 0.013, 0.26, (-3.86, -0.8, z), (math.pi / 2, 0, 0), 6, False)
        for y in (-0.93, -0.67):
            tube(M, "acier", [(-3.76, y, 0.8), (-3.86, y, 0.86), (-3.86, y, 2.6), (-3.74, y, 2.74)], 0.015, 6)
        boite(M, "noirmat", (0.2, 2.3, 0.07), (-3.8, 0, 0.55), biseau=0.02, seg=1)
        for y0, y1 in ((0.02, 0.8), (-0.76, 0.02)):
            tube(M, "noirmat", [(3.745 - 0.07 * abs(y0 + (y1 - y0) * t) ** 2 - 0.07 * t, y0 + (y1 - y0) * t, 1.4 + 0.36 * t) for t in np.linspace(0, 1, 6)], 0.011, 5)
        self.plaques = [plaque(M, 3.84, 0.52, 1), plaque(M, -3.9, 0.7, -1)]

    def interieur(self):
        M = self.M
        M.fusionne(doublure(self.rangs, self.faite, carrosserie, [self.zc, self.zc2, self.zp], 0.08))
        boite(M, "interieur", (2.4, 2.2, 0.05), (2.35, 0, 0.98), biseau=0)
        souple(M, "interieur", (0.5, 2.1, 0.36), (3.36, 0, 1.24), forme=lambda a, b, c: (a, b, c * (1 - 0.35 * max(0, a))))
        volant(M, 3.02, -0.62, 1.6, 0.22, 0.75)
        for y in (-0.62, 0.62):
            siege(M, 2.44, y, 1.2, 0.5, 0.68, 0.14)
            conducteur(M, 2.46, y, 1.2, (3.02, y, 1.6 if y < 0 else 1.42), "gant", "casquette")

    def plus(self):
        peau, self.peau = self.peau, self.boite
        for a, b in self.coffres:
            self.decor("image:volet", (b + 0.01, a - 0.01), (1.15, 2.25), (2, 2), -0.012)
        self.decor("image:pompiers", (-3.55, 0.75), (2.32, 2.62), (8, 2), 0.007)
        P = [(-3.735, z, y) for y in np.linspace(-0.61, 0.61, 3) for z in np.linspace(1.01, 2.29, 3)]
        self.decors.append({"image": "image:volet", "n": [2, 2], "sens": 1, "points": [round(float(v), 4) for p in P for v in p]})
        self.peau = peau
        P = [(M_face(peau, y, z) + 0.012, z, y) for y in np.linspace(-0.72, 0.72, 11) for z in np.linspace(2.37, 2.6, 3)]
        self.decors.append({"image": "image:pompiersAvant", "n": [10, 2], "sens": -1, "points": [round(float(v), 4) for p in P for v in p]})

    def construit(self):
        O, F = Voiture.construit(self)
        O["roue"] = roue(0.5, 0.32, 0.3, camion=True)
        F["buts"] = {"caisse": 8500, "roue": 640}
        joints_larges(F)
        return O, F


class Camion(Pompiers):
    """Porteur de livraison à caisse blanche, pour le trafic. Même face avant que le fourgon incendie, cabine courte."""

    essieux = (1.95, -2.75)
    vitre_cote = [(3.28, 1.4), (2.08, 1.38), (2.08, 2.26), (3.05, 2.26)]

    def __init__(self):
        Pompiers.__init__(self)
        X = [1.42, 1.56, 1.75, 1.95, 2.25, 2.55, 2.85, 3.05, 3.26]
        self.rangs = [rang(1.34, r["av"][0], r["av"][1], [r["W"][0]] * 8 + [r["W"][0] * 0.975], X, (8.0, 3.2), (1.34, 3.745)) for r in self.rangs]
        self.faite = [(1.55, 2.785), (1.9, 2.795), (2.3, 2.795), (2.7, 2.785)]

    def vitrage(self):
        M = self.M
        self.zc = cote(self.vitre_cote, 0.08, 0.7)
        self.zp = angle([(-0.1, 1.4), (1.05, 1.4), (1.16, 1.5), (1.13, 2.2), (1.04, 2.3), (-0.1, 2.33)], 1, self.PV_AV, 0.07)
        for f in (self.zc, self.zp):
            M.peint(lambda V, f=f: f(V) - 0.032, "cadre", ["peinture"])
            M.enfonce(M.peint(f, "verre"), 0.008, "cadre")

    def bas_de_caisse(self):
        self.M.peint(lambda V: V[:, 2] - 0.62, "noirmat", ["peinture"])
        self.calandre()

    def joints(self):
        M = self.M
        trace_joint(M, cote([(3.32, 1.2), (3.3, 1.42), (3.1, 2.36), (1.98, 2.36), (1.98, 1.19), (2.3, 1.1), (2.5, 0.98), (2.62, 0.78), (2.64, 0.66), (2.8, 0.66), (2.85, 0.9)], 0.05, 0.7), SUR)
        trace_joint(M, face([(0, 1.335), (0.98, 1.335), (0.98, 0.89), (0, 0.89)], 1, 0.03, 3.3), SUR)

    def roues_et_passages(self):
        M = self.M
        Voiture.roues_et_passages(self)
        C = Maille()
        coque(C, "blanc", [(1.2, 2.3, 0, 0, 0), (1.2, 2.3, 1.2, 1.26, 1.26, 22, 22), (1.17, 2.3, 1.245, 1.3, 1.3, 24, 24), (-4.4, 2.3, 1.245, 1.3, 1.3, 24, 24), (-4.43, 2.3, 1.2, 1.26, 1.26, 22, 22), (-4.43, 2.3, 0, 0, 0)], 160, 0.12)
        bande(C, lambda V: V[:, 2] - 0.09 * V[:, 0], 1.3, 1.62, "peinture", ["blanc"])
        C.peint(lambda V: V[:, 2] - 1.08, "gris")
        trace_joint(C, lambda V: np.maximum(np.maximum(V[:, 0] + 4.3, np.abs(V[:, 1]) - 1.12), np.maximum(1.12 - V[:, 2], V[:, 2] - 3.5)), ["blanc", "peinture"])
        trace_joint(C, lambda V: np.maximum(np.maximum(V[:, 0] + 4.3, V[:, 1] - 0.03), np.maximum(1.12 - V[:, 2], V[:, 2] - 3.5)), ["blanc", "peinture"])
        M.fusionne(C)
        M.joints += C.joints
        for s in (1, -1):
            for y in (0.3, 0.8):  # crémones des portes arrière
                tube(M, "acier", [(-4.45, s * y, 1.1), (-4.45, s * y, 2.3), (-4.45, s * y, 3.5)], 0.014, 5)
            garde_boue(M, "noirmat", -2.75, 0.5, 0.58, s * 0.8, s * 1.22, 0.25, 2.9, 12)

    def dessous(self):
        M = self.M
        for s in (1, -1):
            boite(M, "noirmat", (6.6, 0.09, 0.24), (-1.1, s * 0.42, 0.84), biseau=0.01, seg=1)
        boite(M, "noirmat", (2.0, 1.7, 0.3), (2.5, 0, 0.6), biseau=0.03, seg=1)
        cylindre(M, "gris", 0.1, 0.1, 1.7, (-2.75, 0, 0.5), (math.pi / 2, 0, 0), 10)
        cylindre(M, "acier", 0.27, 0.27, 1.1, (0.55, 0.88, 0.68), (0, math.pi / 2, 0), 18)  # réservoir
        boite(M, "noir", (0.7, 0.4, 0.46), (0.5, -0.92, 0.7), biseau=0.03, seg=1)

    def accessoires(self):
        M = self.M
        souple(M, "noirmat", (0.3, 2.36, 0.28), (3.68, 0, 0.5), forme=lambda a, b, c: (a - 0.55 * b * b, b, c), niveau=2, coupes=2)
        souple(M, "peinture", (1.5, 2.0, 0.75), (2.05, 0, 2.95), forme=lambda a, b, c: (a, b * (1 - 0.06 * max(0, c)), c * (1 - 0.42 * max(0, a)) - 0.3 * max(0, a)), niveau=2)  # déflecteur
        for s in (1, -1):
            for z in (0.62, 0.86):  # barres latérales
                boite(M, "acier", (2.0, 0.03, 0.09), (-0.9, s * 1.17, z), biseau=0.008, seg=1)
            tube(M, "noir", [(3.3, s * 1.12, 2.36), (3.5, s * 1.32, 2.38), (3.53, s * 1.36, 2.24)], 0.02, 6)
            souple(M, "noir", (0.13, 0.25, 0.52), (3.53, s * 1.37, 1.98), (0, 0, s * 0.12), lambda a, b, c: (a * (1 - 0.2 * abs(c)) + 0.12 * (1 - abs(b)), b, c))
            boite(M, "miroir", (0.008, 0.2, 0.44), (3.465, s * 1.363, 1.98), (0, 0, s * 0.12), 0.003, 1)
            boite(M, "noir", (0.2, 0.03, 0.045), (2.16, s * 1.23, 1.27), biseau=0.012, seg=1)
            tube(M, "noir", [(1.86, s * 1.2, 1.36), (1.86, s * 1.255, 1.42), (1.86, s * 1.255, 2.0), (1.86, s * 1.19, 2.08)], 0.014, 6)
            for x in (0.6, -1.7, -4.2):
                boite(M, "lueurcligD" if s > 0 else "lueurcligG", (0.09, 0.014, 0.04), (x, s * 1.25, 1.03), biseau=0.005, seg=1)
            # feux arrière
            boite(M, "noir", (0.05, 0.42, 0.15), (-4.4, s * 0.92, 0.84), biseau=0.015, seg=1)
            for y, n in ((1.05, "lueurcligD" if s > 0 else "lueurcligG"), (0.92, "lueurstop"), (0.79, "lueurrecul")):
                boite(M, n, (0.02, 0.11, 0.1), (-4.43, s * y, 0.84), biseau=0.01, seg=1)
        boite(M, "noirmat", (0.08, 2.2, 0.12), (-4.3, 0, 0.5), biseau=0.015, seg=1)
        for y in (-0.6, 0.6):
            boite(M, "noirmat", (0.06, 0.08, 0.4), (-4.28, y, 0.72), biseau=0, seg=1)
        for y0, y1 in ((0.02, 0.8), (-0.76, 0.02)):
            tube(M, "noirmat", [(3.745 - 0.07 * abs(y0 + (y1 - y0) * t) ** 2 - 0.07 * t, y0 + (y1 - y0) * t, 1.4 + 0.36 * t) for t in np.linspace(0, 1, 6)], 0.011, 5)
        self.plaques = [plaque(M, 3.84, 0.52, 1), plaque(M, -4.44, 0.62, -1)]

    def interieur(self):
        M = self.M
        M.fusionne(doublure(self.rangs, self.faite, carrosserie, [self.zc, self.zp], 0.08))
        boite(M, "interieur", (1.9, 2.2, 0.05), (2.5, 0, 0.98), biseau=0)
        souple(M, "interieur", (0.5, 2.1, 0.36), (3.36, 0, 1.24), forme=lambda a, b, c: (a, b, c * (1 - 0.35 * max(0, a))))
        volant(M, 3.02, -0.62, 1.6, 0.22, 0.75)
        for y in (-0.62, 0.62):
            siege(M, 2.44, y, 1.2, 0.5, 0.68, 0.14)
        conducteur(M, 2.46, -0.62, 1.2, (3.02, -0.62, 1.6), "bleu", None)

    def plus(self):
        pass

    def construit(self):
        O, F = Voiture.construit(self)
        O["roue"] = roue(0.5, 0.32, 0.3, camion=True)
        F["buts"] = {"caisse": 6800, "roue": 560}
        joints_larges(F)
        return O, F


# ── tracteur ──
def roue_agricole(R, l, rj, crampons=17):
    """Pneu à crampons en chevron et voile clair."""
    M = Maille()
    a = l / 2
    revolution(M, "pneu", [(rj, -a * 0.8), ((rj + R) / 2, -a * 1.02), (R - 0.07, -a * 0.93), (R - 0.035, -a * 0.6), (R - 0.03, a * 0.6), (R - 0.07, a * 0.93), ((rj + R) / 2, a * 1.02), (rj, a * 0.8)], seg=34)
    for k in range(crampons):
        for s in (1, -1):
            q = 2 * math.pi * (k + (0.25 if s > 0 else -0.25)) / crampons
            P = Maille()
            boite(P, "pneu", (0.05, l * 0.56, 0.055), (0, s * l * 0.235, 0), (0, 0, s * 0.55), 0.012, 1, lambda x, y, z: (x * (1 - 0.25 * max(0, z)), y, z))
            M.fusionne(P, place(r=(0, -q, 0)) @ place((0, 0, R - 0.03)))
    revolution(M, "blanc", [(rj + 0.012, a * 0.72), (rj - 0.004, a * 0.86), (rj - 0.03, a * 0.8), (rj - 0.045, a * 0.45), (rj * 0.72, a * 0.18), (rj * 0.42, a * 0.2), (rj * 0.36, a * 0.42), (rj * 0.3, a * 0.46)], seg=30)
    revolution(M, "acier", [(rj * 0.31, a * 0.45), (rj * 0.24, a * 0.62), (0.004, a * 0.66)], seg=18)
    revolution(M, "noirmat", [(0.02, -a * 0.5), (rj * 0.99, -a * 0.52)], seg=20)
    for k in range(8):
        q = k * math.pi / 4
        cylindre(M, "acier", 0.017, 0.017, 0.03, (rj * 0.56 * math.cos(q), a * 0.22, rj * 0.56 * math.sin(q)), (math.pi / 2, 0, 0), 6)
    return M


def garde_boue(M, nom, x, z, r, y0, y1, a0, a1, n=22):
    """Aile en arc au-dessus d'une roue, bord extérieur roulé, dessous noir."""
    A = np.linspace(a0, a1, n)
    for prof, mat in (([(r - 0.2, y0), (r - 0.03, y0 + 0.005), (r, y0 + 0.04), (r + 0.012, (y0 + y1) / 2), (r, y1 - 0.05), (r - 0.02, y1 - 0.01), (r - 0.07, y1)], nom), ([(r - 0.2, y0 - 0.012), (r - 0.045, y0 + 0.02), (r - 0.03, (y0 + y1) / 2), (r - 0.07, y1 - 0.012)], "noirmat")):
        P = np.array([[(x + q * math.cos(t), y, z + q * math.sin(t)) for q, y in prof] for t in A])
        c = np.array([[(x + (r - 0.12) * math.cos(t), (y0 + y1) / 2, z + (r - 0.12) * math.sin(t))] for t in A])
        T = Maille()
        grille(T, mat, P, False, c)
        if mat == "noirmat":
            T.F, T.N = T.F[:, ::-1], -T.N
        M.fusionne(T)


class Tracteur:
    def construit(self):
        M = Maille()
        av, ar, ra, rr = 1.3, -1.05, 0.52, 0.8
        # capot galbé : flancs grillagés, filet jaune, phares dans les angles
        C = Maille()
        coque(C, "peinture", [(1.98, 1.2, 0, 0, 0), (1.98, 1.2, 0.26, 0.2, 0.3, 4, 5), (1.95, 1.2, 0.32, 0.26, 0.34, 4, 5), (1.8, 1.21, 0.36, 0.315, 0.37, 4, 6), (1.2, 1.23, 0.385, 0.35, 0.38, 4, 6), (0.4, 1.26, 0.405, 0.38, 0.4, 4.2, 6), (0.02, 1.27, 0.41, 0.39, 0.41, 4.2, 6), (0.02, 1.27, 0, 0, 0)], 96, 0.035)
        peau = Maille()
        peau.fusionne(C)
        C.peint(lambda V: V[:, 2] - 0.93, "noirmat")
        bande(C, lambda V: V[:, 2] + 0.029 * V[:, 0], 1.434, 1.464, "blanc", ["peinture"])
        for a, b in ((1.62, 1.02), (0.92, 0.3)):
            z = C.peint(cote([(a, 1.0), (a - 0.04, 1.32), (b, 1.33), (b, 1.0)], 0.06, 0.1), "noirmat", ["peinture"])
            C.enfonce(z, 0.025, "noirmat")
            for zz in np.arange(1.05, 1.31, 0.055):
                for s in (1, -1):
                    boite(M, "noir", (a - b - 0.08, 0.02, 0.014), ((a + b) / 2 - 0.01, s * 0.372, zz), biseau=0, seg=1)
        z = C.peint(face([(0, 0.98), (0.2, 0.98), (0.21, 1.36), (0, 1.38)], 1, 0.04, 1.7), "noirmat")
        C.enfonce(z, 0.03, "noirmat")
        for zz in np.arange(1.03, 1.36, 0.06):
            boite(M, "noir", (0.02, 0.4, 0.014), (1.975, 0, zz), biseau=0, seg=1)
        pv = (1.72, 0.2)
        a = lambda P, e=0.02: angle(P, 1, pv, e, 0.14)
        optique(C, peau, a([(0.225, 1.22), (0.4, 1.24), (0.44, 1.38), (0.23, 1.38)], 0.03), "noir", "optique", 0.03, 0.003, [(a([(0.25, 1.25), (0.32, 1.26), (0.32, 1.35), (0.25, 1.35)], 0.03), "phare", 0.012), (a([(0.34, 1.27), (0.39, 1.28), (0.39, 1.35), (0.34, 1.35)], 0.01), "lueurjour", 0.012)])
        trace_joint(C, lambda V: np.maximum(V[:, 0] - 1.7, -(V[:, 0] - 0.2)), ["peinture"])
        trace_joint(C, lambda V: 1.395 - V[:, 2] - 0.02 * V[:, 0], ["peinture"])
        colle(M, C)
        # moteur, boîte, essieux
        boite(M, "noirmat", (1.5, 0.44, 0.46), (0.95, 0, 0.75), biseau=0.05, seg=2)
        boite(M, "gris", (1.5, 0.56, 0.5), (-0.65, 0, 0.88), biseau=0.08, seg=2)
        for x in (0.45, 0.75, 1.05):
            cylindre(M, "acier", 0.07, 0.07, 0.12, (x, 0.26, 0.82), (math.pi / 2, 0, 0), 14)
        cylindre(M, "gris", 0.12, 0.15, 1.36, (ar, 0, rr), (math.pi / 2, 0, 0), 18)
        cylindre(M, "gris", 0.2, 0.2, 0.7, (ar, 0, rr), (math.pi / 2, 0, 0), 20)
        boite(M, "gris", (0.14, 1.2, 0.13), (av, 0, ra), biseau=0.03, seg=2)
        for s in (1, -1):
            tube(M, "acier", [(av - 0.14, s * 0.16, ra + 0.02), (av - 0.16, s * 0.52, ra)], 0.018, 6)
        for y in np.linspace(-0.24, 0.24, 6):  # masses avant
            boite(M, "noir", (0.24, 0.075, 0.34), (2.06, y, 0.8), biseau=0.03, seg=2)
        boite(M, "noir", (0.3, 0.34, 0.14), (1.86, 0, 0.82), biseau=0.02, seg=1)
        # réservoir et marchepieds
        for s in (1, -1):
            souple(M, "noirmat", (0.72, 0.28, 0.42), (-0.02, s * 0.5, 0.86), niveau=2)
            for z in (0.36, 0.62):
                boite(M, "acier", (0.4, 0.24, 0.03), (-0.12, s * 0.64, z), biseau=0.008, seg=1)
            boite(M, "noir", (0.03, 0.03, 0.55), (0.06, s * 0.74, 0.6), biseau=0.006, seg=1)
        # cabine : arceaux, vitres, toit
        T = 2.62
        pieds = {"a": (0.06, 0.55, 1.36), "b": (-0.62, 0.68, 1.62), "c": (-1.42, 0.66, 1.72)}
        hauts = {"a": (-0.1, 0.62, T), "b": (-0.66, 0.68, T), "c": (-1.36, 0.64, T)}
        for s in (1, -1):
            for k in pieds:
                p, q = pieds[k], hauts[k]
                tube(M, "noir", [(p[0], s * p[1], p[2]), ((p[0] + q[0]) / 2 + (0.05 if k == "a" else 0), s * ((p[1] + q[1]) / 2 + 0.02), (p[2] + q[2]) / 2), (q[0], s * q[1], q[2])], 0.03 if k != "b" else 0.022, 8)
            for k, l in (("a", "b"), ("b", "c")):
                vitre(M, [[pieds[k], hauts[k]], [pieds[l], hauts[l]]], s)
            tube(M, "noir", [(0.06, s * 0.55, 1.37), (-0.62, s * 0.68, 1.63), (-1.42, s * 0.66, 1.73)], 0.022, 7)
            garde_boue(M, "peinture", ar, rr, rr + 0.12, s * 0.56, s * 1.06, 0.28, 2.75)
            boite(M, "peinture", (0.9, 0.12, 0.3), (-0.98, s * 0.6, 1.56), biseau=0.05, seg=2)
            # feux
            boite(M, "noir", (0.05, 0.3, 0.13), (-1.84, s * 0.86, 1.4), (0, -0.35, 0), 0.02, 2)
            boite(M, "lueurstop", (0.03, 0.13, 0.09), (-1.868, s * 0.93, 1.41), (0, -0.35, 0), 0.015, 2)
            boite(M, "lueurcligD" if s > 0 else "lueurcligG", (0.03, 0.1, 0.09), (-1.868, s * 0.79, 1.41), (0, -0.35, 0), 0.015, 2)
            boule(M, "lueurcligD" if s > 0 else "lueurcligG", 0.05, (0.06, s * 0.74, 2.3), (0.7, 0.8, 1.1), u=10, v=7)
            for x, d in ((0.03, 1), (-1.5, -1)):  # phares de travail
                boite(M, "noir", (0.09, 0.15, 0.11), (x, s * 0.46, T + 0.02), biseau=0.025, seg=2)
                boite(M, "phare", (0.012, 0.12, 0.08), (x + d * 0.048, s * 0.46, T + 0.02), biseau=0.004, seg=1)
            tube(M, "noir", [(0.0, s * 0.62, 2.1), (0.1, s * 0.82, 2.14), (0.12, s * 0.88, 2.1)], 0.013, 6)
            souple(M, "noir", (0.08, 0.17, 0.3), (0.12, s * 0.9, 1.97), (0, 0, s * 0.1), lambda a, b, c: (a * (1 - 0.2 * abs(c)), b, c))
            boite(M, "miroir", (0.006, 0.13, 0.25), (0.078, s * 0.896, 1.97), (0, 0, s * 0.1), 0.002, 1)
            # attelage
            tube(M, "acier", [(-1.3, s * 0.26, 0.62), (-1.75, s * 0.36, 0.58), (-2.05, s * 0.4, 0.56)], 0.032, 7)
            tube(M, "acier", [(-1.45, s * 0.24, 1.22), (-1.72, s * 0.34, 0.95), (-1.78, s * 0.36, 0.6)], 0.018, 6)
        tube(M, "acier", [(-1.35, 0, 1.12), (-1.7, 0, 1.08), (-2.0, 0, 1.02)], 0.028, 7)
        vitre(M, [[(0.07, 0.54, 1.38), (-0.09, 0.6, T)], [(0.07, -0.54, 1.38), (-0.09, -0.6, T)]], 0)
        vitre(M, [[(-1.43, 0.64, 1.75), (-1.37, 0.62, T)], [(-1.43, -0.64, 1.75), (-1.37, -0.62, T)]], 0)
        souple(M, "peinture", (1.72, 1.5, 0.17), (-0.72, 0, T + 0.1), forme=lambda a, b, c: (a * (1 - 0.05 * max(0, c)), b * (1 - 0.05 * max(0, c)), c + 0.25 * (1 - a * a) * max(0, c)), niveau=3)
        cylindre(M, "noir", 0.065, 0.07, 0.03, (-1.2, 0.5, T + 0.19), seg=14)
        cylindre(M, "orange", 0.058, 0.05, 0.12, (-1.2, 0.5, T + 0.26), seg=16)
        # échappement chromé, essuie-glace
        tube(M, "noir", [(0.45, 0.42, 1.2), (0.45, 0.47, 1.35), (0.45, 0.47, 1.6)], 0.045, 10)
        cylindre(M, "chrome", 0.062, 0.062, 0.62, (0.45, 0.47, 1.92), seg=16)
        tube(M, "chrome", [(0.45, 0.47, 2.22), (0.45, 0.47, 2.42), (0.41, 0.47, 2.5), (0.34, 0.47, 2.54)], 0.034, 10)
        tube(M, "noirmat", [(0.0, 0.05, 2.5), (0.05, 0.1, 2.2), (0.07, 0.14, 1.9)], 0.008, 5)
        # poste de conduite
        boite(M, "interieur", (1.5, 1.05, 0.05), (-0.68, 0, 1.12), biseau=0)
        boite(M, "interieur", (0.25, 0.42, 0.5), (-0.02, 0, 1.42), (0, -0.2, 0), 0.06, 2)
        siege(M, -0.78, 0, 1.42, 0.5, 0.62, 0.16, False)
        volant(M, -0.2, 0, 1.78, 0.2, 0.95)
        conducteur(M, -0.78, 0, 1.42, (-0.2, 0, 1.78), "habit", "casquette")
        fiche = {"plaques": [plaque(M, -1.62, 1.12, -1)], "decors": [], "roues": [], "buts": {"caisse": 7000, "roue": 1100}}
        for x, y, r, o, d in ((av, 0.72, ra, "roue", True), (ar, 0.82, rr, "roue2", False)):
            for s in (-1, 1):
                fiche["roues"].append({"x": x, "y": r, "z": s * y, "r": r, "dirige": d, "objet": o})
        fiche["joints"] = [[[round(float(v), 5) for v in (*p, *n)] for p, n in zip(P, N)] for P, N in M.joints]
        return {"caisse": M, "roue": roue_agricole(ra, 0.3, 0.3, 15), "roue2": roue_agricole(rr, 0.44, 0.47, 18)}, fiche


def vitre(M, coins, s):
    """Vitre plane à deux faces, bordée d'un joint noir. s : côté (0 pour une vitre de face)."""
    k = s or 1
    A = [np.array(p) * [1, k, 1] for p in (*coins[0], *coins[1][::-1])]
    c = sum(A) / 4
    P = np.array([c + (p - c) * 0.985 for p in A])
    n = np.cross(P[1] - P[0], P[3] - P[0])
    n /= np.linalg.norm(n)
    for q in (1, -1):
        M.ajoute(P + n * q * 0.004, np.tile(n * q, (4, 1)), [[0, 1, 2], [0, 2, 3]] if q > 0 else [[0, 2, 1], [0, 3, 2]], "verre")
