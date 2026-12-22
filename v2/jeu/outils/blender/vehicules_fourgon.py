"""Fourgon de livraison blanc, 5,3 m : caisse haute, cabine avancée, feux verticaux. Forme inventée, aucune marque."""
import numpy as np

from vehicules_outils import angle, boite, cote, cylindre, face, souple, trace_joint, tube
from vehicules_pieces import conducteur, doublure, optique, plaque, siege, volant
from vehicules_outils import carrosserie
from vehicules_voitures import Voiture


def contours():
    X = [-2.25, -1.75, -1.2, -0.5, 0.2, 0.75, 1.15, 1.55, 2.12]
    L = []

    def r(ar, av, Z, W, X=X, n=(5.0, 3.0)):
        L.append(dict(ar=ar, av=av, X=X, Z=np.full(9, float(Z)), W=W, n=n))

    r((-2.50, 0.27), (2.50, 0.21), 0.225, [0.88, 0.89, 0.885, 0.88, 0.88, 0.88, 0.885, 0.89, 0.86])
    r((-2.58, 0.34), (2.60, 0.31), 0.31, [0.945, 0.955, 0.945, 0.94, 0.94, 0.94, 0.945, 0.955, 0.925])
    r((-2.61, 0.50), (2.655, 0.48), 0.49, [0.965, 0.985, 0.968, 0.96, 0.96, 0.96, 0.968, 0.985, 0.95])
    r((-2.61, 0.70), (2.66, 0.70), 0.70, [0.97, 0.99, 0.972, 0.963, 0.963, 0.963, 0.972, 0.99, 0.95])
    r((-2.61, 0.92), (2.60, 0.90), 0.91, [0.97, 0.985, 0.972, 0.965, 0.965, 0.965, 0.972, 0.982, 0.935])
    r((-2.61, 1.10), (2.46, 1.06), 1.09, [0.97, 0.972, 0.968, 0.965, 0.965, 0.965, 0.967, 0.965, 0.90], X[:7] + [1.55, 2.02])
    r((-2.61, 1.25), (2.20, 1.17), 1.22, [0.968, 0.968, 0.965, 0.962, 0.962, 0.962, 0.96, 0.945, 0.86], X[:7] + [1.5, 1.86])
    r((-2.61, 1.38), (1.93, 1.28), 1.34, [0.963, 0.963, 0.96, 0.958, 0.957, 0.955, 0.95, 0.925, 0.83], X[:6] + [1.12, 1.42, 1.66])
    r((-2.605, 1.66), (1.66, 1.60), 1.64, [0.95, 0.952, 0.95, 0.948, 0.946, 0.94, 0.925, 0.89, 0.80], X[:5] + [0.68, 0.96, 1.2, 1.40])
    r((-2.60, 1.95), (1.40, 1.90), 1.93, [0.932, 0.935, 0.934, 0.932, 0.93, 0.918, 0.895, 0.85, 0.75], X[:4] + [0.15, 0.58, 0.82, 1.02, 1.17])
    r((-2.585, 2.18), (1.13, 2.17), 2.17, [0.905, 0.91, 0.91, 0.908, 0.904, 0.885, 0.85, 0.79, 0.68], X[:4] + [0.1, 0.46, 0.66, 0.82, 0.92])
    r((-2.545, 2.32), (0.86, 2.325), 2.32, [0.845, 0.852, 0.855, 0.85, 0.84, 0.81, 0.76, 0.68, 0.56], X[:4] + [0.05, 0.36, 0.52, 0.62, 0.68])
    r((-2.46, 2.40), (0.62, 2.41), 2.405, [0.70, 0.71, 0.715, 0.71, 0.70, 0.66, 0.60, 0.52, 0.42], [-2.2, -1.72, -1.2, -0.55, -0.02, 0.24, 0.36, 0.43, 0.47])
    return L, [(-2.2, 2.425), (-1.2, 2.445), (-0.4, 2.445), (0.4, 2.43)]


class Fourgon(Voiture):
    toit_noir = False
    branches = 6
    centres, passage, garde = (1.55, -1.75), 0.415, (0.35, 0.6)
    essieux = (1.55, -1.75)
    rayon, voies = 0.35, (0.872, 0.872)
    demi_passage = 0.95
    vitre_cote = [(1.44, 1.375), (0.95, 1.355), (0.38, 1.36), (0.31, 1.43), (0.33, 1.95), (0.41, 2.01), (0.76, 2.01), (0.90, 1.94), (1.20, 1.66)]
    pare_brise = [(0, 1.345), (0.72, 1.36), (0.775, 1.40), (0.755, 1.70), (0.675, 2.06), (0.61, 2.13), (0, 2.16)]
    lunette = [(0.05, 1.45), (0.68, 1.45), (0.73, 1.51), (0.71, 1.93), (0.65, 1.99), (0.05, 1.99)]
    PV_AR, PV_AV = (-2.28, 0.64), (2.24, 0.56)

    def __init__(self):
        self.rangs, self.faite = contours()
        self.decors = []

    def vitrage(self):
        M = self.M
        arriere = face([(0, 1.45), (0.68, 1.45), (0.73, 1.51), (0.71, 1.93), (0.65, 1.99), (0, 1.99)], -1, 0.05, 2.2)
        self.zc, self.zp = cote(self.vitre_cote, 0.05), face(self.pare_brise, 1, 0.06, 0.6)
        self.zl = lambda V: np.maximum(arriere(V), 0.055 - np.abs(V[:, 1]))
        for f, marge in ((self.zc, 0.022), (self.zp, 0.03), (self.zl, 0.022)):
            M.peint(lambda V, f=f, k=marge: f(V) - k, "cadre", ["peinture"])
        for f, nom in ((self.zc, "verre"), (self.zp, "verre"), (self.zl, "verrefonce")):
            M.enfonce(M.peint(f, nom), 0.005, "cadre")
        M.peint(lambda V: np.maximum(np.maximum(np.abs(V[:, 0] - 0.99) - 0.02, 0.5 - np.abs(V[:, 1])), self.zc(V)), "cadre", ["verre"])

    def bas_de_caisse(self):
        M = self.M
        M.peint(lambda V: np.maximum(V[:, 2] - 0.33, np.abs(V[:, 0]) - 2.3), "noirmat", ["peinture"])
        M.peint(angle([(-0.1, 0.1), (1.6, 0.1), (1.6, 0.56), (-0.1, 0.56)], -1, self.PV_AR, 0.03), "noirmat", ["peinture"])
        M.peint(angle([(-0.1, 0.1), (1.35, 0.1), (1.35, 0.52), (0.7, 0.55), (-0.1, 0.55)], 1, self.PV_AV, 0.03), "noirmat", ["peinture"])
        for a, b in ((-1.30, 1.09), (-2.2, -2.2)):  # baguette de protection des flancs
            if b > a:
                z = M.peint(cote([(a, 0.60), (b, 0.60), (b, 0.70), (a, 0.70)], 0.02), "noirmat", ["peinture"])
                M.enfonce(z, -0.012, "noirmat")
        for poly in ([(0, 0.79), (0.40, 0.79), (0.45, 0.93), (0, 0.955)], [(0, 0.36), (0.60, 0.36), (0.55, 0.50), (0, 0.50)]):
            z = M.peint(face(poly, 1, 0.03, 1.6), "noirmat", ["peinture", "noirmat"])
            M.enfonce(z, 0.03, "noirmat")
        for zz, l in ((0.825, 0.40), (0.87, 0.415), (0.915, 0.42), (0.40, 0.56), (0.45, 0.55)):
            tube(M, "noir", [(M.bout(y, zz, 1) + 0.018, y, zz) for y in np.linspace(-l, l, 9)], 0.009, 5)

    def eclairage(self):
        M, S, pa, pv = self.M, self.peau, self.PV_AR, self.PV_AV
        a = lambda P, e=0.004, **k: angle(P, -1, pa, e, **k)
        optique(
            M,
            S,
            a([(0.79, 0.80), (1.02, 0.80), (1.03, 1.27), (0.80, 1.27)], 0.03),
            "feufond",
            "cabochon",
            0.045,
            0.006,
            [
                (a([(0.815, 0.98), (0.845, 0.98), (0.855, 1.245), (0.825, 1.245)]), "lueurstop", 0.012),
                (a([(0.875, 1.10), (0.99, 1.10), (0.99, 1.245), (0.875, 1.245)]), "lueurstop", 0.018),
                (a([(0.875, 0.98), (0.99, 0.98), (0.99, 1.07), (0.875, 1.07)], un=-1), "lueurcligG", 0.018),
                (a([(0.875, 0.98), (0.99, 0.98), (0.99, 1.07), (0.875, 1.07)], un=1), "lueurcligD", 0.018),
                (a([(0.82, 0.83), (0.98, 0.83), (0.98, 0.93), (0.82, 0.93)]), "lueurrecul", 0.018),
            ],
        )
        a = lambda P, e=0.004, **k: angle(P, 1, pv, e, **k)
        optique(
            M,
            S,
            a([(0.48, 0.79), (0.72, 0.79), (1.02, 0.88), (1.06, 1.02), (0.84, 1.0), (0.52, 0.93)], 0.03),
            "noir",
            "optique",
            0.05,
            0.004,
            [
                (a([(0.51, 0.90), (0.80, 0.965), (1.0, 0.985), (1.0, 1.0), (0.80, 0.98), (0.51, 0.915)]), "lueurjour", 0.012),
                (a([(0.55, 0.815), (0.65, 0.815), (0.65, 0.89), (0.55, 0.885)], 0.02), "phare", 0.018),
                (a([(0.70, 0.83), (0.80, 0.85), (0.80, 0.935), (0.70, 0.91)], 0.02), "phare", 0.018),
                (a([(0.86, 0.87), (0.98, 0.90), (0.98, 0.965), (0.86, 0.94)], un=-1), "lueurcligG", 0.014),
                (a([(0.86, 0.87), (0.98, 0.90), (0.98, 0.965), (0.86, 0.94)], un=1), "lueurcligD", 0.014),
            ],
        )

    def joints(self):
        M, sur = self.M, ["peinture", "cadre", "noirmat"]
        trace_joint(M, cote([(1.10, 0.36), (1.12, 0.75), (1.50, 0.98), (1.52, 1.34), (1.26, 1.68), (0.92, 2.0), (0.80, 2.065), (0.27, 2.065), (0.27, 0.36)], 0.06, 0.5), sur)
        trace_joint(M, cote([(0.205, 0.36), (0.205, 2.05), (-1.12, 2.05), (-1.12, 0.36)], 0.05, 0.5), sur)  # porte coulissante
        trace_joint(M, cote([(-1.10, 1.17), (-1.10, 1.21), (-2.40, 1.21), (-2.40, 1.17)], 0.005, 0.5), sur)  # rail
        fond = face([(0, 0.60), (0.84, 0.60), (0.87, 0.70), (0.86, 2.15), (0.80, 2.22), (0, 2.24)], -1, 0.03, 2.4)
        for s in (1, -1):
            trace_joint(M, lambda V, s=s: np.maximum(fond(V), -s * V[:, 1]), sur)

    def dessous(self):
        boite(self.M, "noirmat", (4.7, 1.45, 0.06), (0, 0, 0.27), biseau=0.02, seg=1)

    def accessoires(self):
        M = self.M
        tube(M, "noir", [(0.1, -0.35, 2.44), (0.02, -0.35, 2.56), (-0.12, -0.35, 2.72)], 0.006, 5)
        for s in (-1, 1):
            souple(M, "noir", (0.13, 0.17, 0.30), (1.33, s * 1.10, 1.52), (0, 0, s * 0.15), lambda a, b, c: (a * (1 - 0.2 * abs(c)) + 0.12 * (1 - abs(b)), b, c))
            boite(M, "miroir", (0.008, 0.145, 0.25), (1.266, s * 1.093, 1.52), (0, 0, s * 0.15), 0.003, 1)
            boite(M, "noir", (0.06, 0.12, 0.05), (1.34, s * 1.0, 1.42), (s * 0.3, 0, 0), 0.012, 1)
            boite(M, "lueurcligD" if s > 0 else "lueurcligG", (0.012, 0.09, 0.016), (1.41, s * 1.12, 1.60), (0, 0, s * 0.3), 0.003, 1)
            for x in (0.40, 0.06):
                boite(M, "noir", (0.2, 0.03, 0.035), (x, s * (M.surface(x, 1.14, s) + 0.012), 1.14), biseau=0.012, seg=2)
        boite(M, "noir", (0.03, 0.16, 0.035), (M.bout(0.12, 1.12, -1) - 0.012, 0.13, 1.12), biseau=0.01, seg=2)
        for z in (0.95, 1.75):
            for y in (-0.87, 0.87):
                cylindre(M, "noir", 0.014, 0.014, 0.12, (-2.605, y, z), seg=8)
        boite(M, "noirmat", (0.12, 1.5, 0.05), (-2.66, 0, 0.42), biseau=0.015, seg=1)  # marchepied
        for y0, y1 in ((-0.06, 0.62), (-0.66, 0.02)):
            tube(M, "noirmat", [(1.97 - 0.12 * abs(y0 + (y1 - y0) * t) - 0.12 * t, y0 + (y1 - y0) * t, 1.32 + 0.12 * t) for t in np.linspace(0, 1, 5)], 0.008, 5)
        a = np.linspace(0, 2 * np.pi, 7)
        x = M.bout(0.0, 1.0, 1)
        tube(M, "chrome", np.stack([np.full(7, x + 0.006), 0.055 * np.cos(a), 1.0 + 0.037 * np.sin(a)], 1), 0.007, 5)
        self.plaques = [plaque(M, M.bout(0.1, 0.58, 1) + 0.004, 0.60, 1), plaque(M, M.bout(0.1, 0.74, -1) - 0.004, 0.74, -1)]

    def interieur(self):
        M = self.M
        M.fusionne(doublure(self.rangs, self.faite, carrosserie, [self.zc, self.zp, self.zl]))
        boite(M, "interieur", (1.9, 1.8, 0.05), (1.0, 0, 0.62), biseau=0)
        boite(M, "interieur", (0.04, 1.7, 1.45), (0.16, 0, 1.36), biseau=0)
        souple(M, "interieur", (0.55, 1.62, 0.30), (1.55, 0, 1.22), forme=lambda a, b, c: (a, b, c * (1 - 0.35 * max(0, a))))
        for y in (-0.46, 0.42):
            siege(M, 0.62, y, 0.92)
        volant(M, 1.18, -0.46, 1.27)
        conducteur(M, 0.58, -0.46, 0.94, (1.18, -0.46, 1.27), self.habit, self.couvre)

    def plus(self):
        self.decor("image:utilitaire", (-2.25, -0.15), (1.34, 1.87), (8, 3))
