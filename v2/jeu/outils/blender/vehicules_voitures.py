"""Voitures : citadine rouge du joueur, police et berline (dérivées des mêmes contours). Formes inventées, aucune marque."""
import math

import numpy as np

from vehicules_outils import Maille, angle, arrondi, boite, boule, carrosserie, cote, cylindre, dessus, face, place, souple, trace_joint, tube
from vehicules_pieces import conducteur, doublure, optique, passages, plaque, pose_roues, roue, siege, volant

AV, AR, R, RP = 1.28, -1.28, 0.325, 0.375  # essieux, rayon de roue, rayon du passage


def contours():
    """Quatorze contours de bas en haut. X, Z, W : neuf points du flanc, de l'arrière vers l'avant ; ar, av : milieu de la poupe et du nez."""
    X = [-1.66, -1.28, -0.92, -0.45, 0.05, 0.5, 0.9, 1.28, 1.64]
    L = []

    def r(ar, av, Z, W, X=X, n=(3.0, 2.8)):
        L.append(dict(ar=ar, av=av, X=X, Z=np.broadcast_to(np.array(Z, float), (9,)), W=W, n=n))

    r((-1.89, 0.235), (1.95, 0.165), [0.2, 0.175] + [0.165] * 7, [0.795, 0.80, 0.79, 0.785, 0.785, 0.785, 0.79, 0.80, 0.80])
    r((-1.985, 0.30), (2.01, 0.235), 0.24, [0.842, 0.852, 0.838, 0.828, 0.826, 0.828, 0.838, 0.852, 0.845])
    r((-2.03, 0.41), (2.045, 0.36), 0.36, [0.866, 0.878, 0.857, 0.842, 0.838, 0.841, 0.854, 0.874, 0.862])
    r((-2.035, 0.53), (2.045, 0.50), 0.50, [0.874, 0.89, 0.866, 0.848, 0.843, 0.847, 0.862, 0.884, 0.868])
    r((-1.99, 0.625), (2.025, 0.615), 0.635, [0.874, 0.893, 0.868, 0.846, 0.84, 0.845, 0.862, 0.886, 0.866])
    r((-1.965, 0.74), (1.985, 0.725), [0.79, 0.785, 0.77, 0.765, 0.76, 0.755, 0.75, 0.75, 0.745], [0.87, 0.891, 0.872, 0.855, 0.85, 0.853, 0.862, 0.878, 0.852])
    r((-1.945, 0.865), (1.905, 0.805), [0.90, 0.90, 0.89, 0.88, 0.87, 0.862, 0.855, 0.85, 0.83], [0.853, 0.876, 0.866, 0.858, 0.854, 0.853, 0.854, 0.85, 0.818])
    r((-1.905, 0.955), (1.74, 0.865), [0.967, 0.965, 0.947, 0.93, 0.92, 0.912, 0.908, 0.905, 0.888], [0.806, 0.825, 0.826, 0.828, 0.828, 0.824, 0.808, 0.782, 0.742])
    r((-1.845, 1.02), (1.44, 0.93), [1.02, 1.015, 0.995, 0.975, 0.962, 0.952, 0.948, 0.948, 0.94], [0.742, 0.764, 0.777, 0.786, 0.788, 0.78, 0.757, 0.712, 0.65], [-1.60, -1.30, -0.98, -0.55, -0.08, 0.36, 0.72, 1.0, 1.26])
    r((-1.80, 1.06), (1.10, 0.985), [1.06, 1.05, 1.03, 1.012, 0.998, 0.99, 0.985, 0.984, 0.98], [0.702, 0.722, 0.739, 0.75, 0.752, 0.746, 0.73, 0.69, 0.62], [-1.52, -1.28, -1.0, -0.62, -0.2, 0.2, 0.52, 0.78, 0.95])
    r((-1.70, 1.20), (0.74, 1.175), 1.185, [0.656, 0.674, 0.686, 0.694, 0.694, 0.687, 0.67, 0.632, 0.56], [-1.42, -1.22, -0.98, -0.64, -0.28, 0.06, 0.34, 0.54, 0.66])
    r((-1.585, 1.335), (0.40, 1.34), 1.337, [0.60, 0.614, 0.623, 0.628, 0.628, 0.62, 0.602, 0.56, 0.49], [-1.33, -1.16, -0.94, -0.65, -0.34, -0.05, 0.15, 0.27, 0.32])
    r((-1.525, 1.40), (0.18, 1.425), [1.40, 1.415, 1.428, 1.435, 1.438, 1.435, 1.43, 1.426, 1.424], [0.538, 0.555, 0.565, 0.57, 0.57, 0.56, 0.54, 0.495, 0.42], [-1.28, -1.12, -0.92, -0.66, -0.38, -0.14, 0.0, 0.065, 0.1])
    r((-1.38, 1.44), (0.0, 1.462), [1.448, 1.458, 1.468, 1.476, 1.48, 1.477, 1.47, 1.467, 1.464], [0.36, 0.38, 0.39, 0.39, 0.39, 0.38, 0.36, 0.33, 0.27], [-1.17, -1.02, -0.84, -0.63, -0.44, -0.28, -0.2, -0.155, -0.12])
    return L, [(-1.2, 1.462), (-0.8, 1.486), (-0.45, 1.492), (-0.2, 1.481)]


class Voiture:
    """Étapes communes ; chaque variante change la forme par `deforme` et ses réglages."""

    toit_noir = True
    lueur_large = True
    habit, couvre = "habit", None
    branches = 5
    centres, passage, garde = (AV, AR), RP, (R, 0.45)  # passages de roue avant étirement : abscisses, rayon, hauteur du centre et |y| minimal
    essieux = (AV, AR)
    rayon, voies = R, (0.782, 0.788)
    allonge = None  # [(x de la citadine, x de la variante)] : empattement et porte-à-faux
    large = 1.0
    demi_passage = 0.85
    lim_lunette, lim_hayon = 1.2, 1.3
    ar_siege, tablette_ar = -0.88, -1.42
    ar_dossier = (0.56, 0.22, True)  # hauteur, inclinaison, appuie-tête

    def __init__(self):
        self.rangs, self.faite = contours()
        self.decors = []

    # ── zones, en coordonnées de la citadine ──
    vitre_cote = [(0.80, 1.012), (0.2, 1.018), (-0.5, 1.034), (-1.40, 1.095), (-1.255, 1.30), (-1.13, 1.352), (-0.7, 1.383), (-0.2, 1.385), (0.03, 1.372), (0.22, 1.30), (0.5, 1.165)]
    pare_brise = [(0, 1.012), (0.60, 1.004), (0.635, 1.02), (0.575, 1.15), (0.48, 1.365), (0.44, 1.398), (0, 1.412)]
    lunette = [(0, 1.085), (0.55, 1.10), (0.585, 1.12), (0.545, 1.25), (0.49, 1.365), (0, 1.385)]
    porte_av = [(0.80, 0.262), (0.865, 0.45), (0.885, 0.75), (0.85, 0.97), (0.55, 1.18), (0.22, 1.335), (0.04, 1.402), (-0.262, 1.413), (-0.262, 0.262)]
    porte_ar = [(-0.27, 0.262), (-0.27, 1.413), (-0.75, 1.408), (-1.17, 1.375), (-1.30, 1.31), (-1.06, 0.95), (-0.985, 0.70), (-0.88, 0.47), (-0.83, 0.262)]
    feu_ar = [(0.40, 0.845), (0.62, 0.812), (0.86, 0.79), (1.10, 0.86), (1.15, 0.915), (0.98, 0.945), (0.62, 0.925), (0.40, 0.905)]
    phare = [(0.37, 0.735), (0.62, 0.712), (0.90, 0.722), (1.12, 0.80), (1.10, 0.838), (0.84, 0.826), (0.62, 0.80), (0.37, 0.776)]
    hayon = [(0.0, 0.612), (0.60, 0.618), (0.665, 0.70), (0.665, 0.92), (0.655, 1.03), (0.60, 1.20), (0.52, 1.40), (0, 1.43)]
    PV_AR, PV_AV = (-1.62, 0.52), (1.62, 0.50)

    def construit(self):
        V, N, F = carrosserie(self.rangs, self.faite)
        M = self.M = Maille()
        M.ajoute(V, N, F, "peinture")
        self.peau = M_copie(M)
        self.vitrage()
        self.bas_de_caisse()
        self.eclairage()
        self.joints()
        self.roues_et_passages()
        self.accessoires()
        self.interieur()
        self.plus()
        if self.allonge:
            M.V = self.etire(M.V)
            M.joints = [(self.etire(P), N) for P, N in M.joints]
            for q in self.plaques:
                q["x"] = float(np.interp(q["x"], *np.array(self.allonge).T))
        k = self.rayon / R
        objets = {"caisse": M, "roue": roue(self.rayon, 0.205 * k, 0.228 * k, self.branches)}
        joints = [[[round(float(v), 5) for v in (*p, *n)] for p, n in zip(P, N)] for P, N in M.joints]
        fiche = {"plaques": self.plaques, "decors": self.decors, "joints": joints, "roue": {"r": self.rayon, "rj": 0.228 * k, "a": 0.1025 * k, "branches": self.branches}}
        pose_roues(objets, fiche, [(self.essieux[0], self.voies[0] * self.large, self.rayon, "roue", True), (self.essieux[1], self.voies[1] * self.large, self.rayon, "roue", False)])
        return objets, fiche

    def etire(self, V):
        x, neuf = np.array(self.allonge).T
        return np.stack([np.interp(V[:, 0], x, neuf), V[:, 1] * self.large, V[:, 2]], 1)

    def decor(self, nom, x, z, n=(14, 3), ecart=0.006):
        """Image collée sur les deux flancs, de (x0, z0) à (x1, z1) : grille de points relevés sur la tôle, posée par le jeu."""
        for s in (1, -1):
            P = [[(a, s * (self.peau.surface(a, b, s) + ecart), b) for b in np.linspace(*z, n[1] + 1)] for a in np.linspace(*x, n[0] + 1)]
            P = np.array(P).reshape(-1, 3)
            P = self.etire(P) if self.allonge else P
            self.decors.append({"image": nom, "n": list(n), "sens": s, "points": [round(float(v), 4) for q in P for v in (q[0], q[2], q[1])]})

    def vitrage(self):
        M = self.M
        self.zc, self.zp, self.zl = cote(self.vitre_cote, 0.05), face(self.pare_brise, 1, 0.05, 0.02), face(self.lunette, -1, 0.06, self.lim_lunette)
        if self.toit_noir:  # toit contrasté : tout ce qui est au-dessus des vitres
            M.peint(lambda V: np.maximum(1.404 + 0.02 * np.abs(V[:, 1]) - V[:, 2], np.abs(V[:, 0] + 0.7) - 1.05), "toit", ["peinture"])
        for f, marge in ((self.zc, 0.022), (self.zp, 0.028), (self.zl, 0.03)):
            M.peint(lambda V, f=f, k=marge: f(V) - k, "cadre", ["peinture", "toit"])
        for f, nom in ((self.zc, "verre"), (self.zp, "verre"), (self.zl, "verrefonce")):
            z = M.peint(f, nom)
            M.enfonce(z, 0.005, "cadre")
        # vitres arrière surteintées, montant central noir
        M.peint(lambda V: np.maximum(np.maximum(V[:, 0] + 0.31, 0.3 - np.abs(V[:, 1])), 0.95 - V[:, 2]), "verrefonce", ["verre"])
        M.peint(lambda V: np.maximum(np.maximum(np.abs(V[:, 0] + 0.266) - 0.045, 0.3 - np.abs(V[:, 1])), self.zc(V)), "cadre", ["verre", "verrefonce"])

    def bas_de_caisse(self):
        M = self.M
        # soubassement noir grainé : bavolets, diffuseur arrière et lame avant
        M.peint(lambda V: np.maximum(V[:, 2] - 0.262, np.abs(V[:, 0]) - 1.7), "noirmat", ["peinture"])
        M.peint(angle([(-0.1, 0.1), (1.5, 0.1), (1.5, 0.36), (1.0, 0.37), (0.72, 0.40), (0.60, 0.455), (-0.1, 0.455)], -1, self.PV_AR, 0.04), "noirmat", ["peinture"])
        M.peint(angle([(-0.1, 0.1), (1.5, 0.1), (1.5, 0.262), (0.9, 0.235), (-0.1, 0.225)], 1, self.PV_AV, 0.03), "noirmat", ["peinture"])
        # calandre basse, prises d'air latérales
        z = M.peint(face([(0, 0.255), (0.46, 0.262), (0.56, 0.33), (0.50, 0.455), (0, 0.47)], 1, 0.05, 1.2), "noirmat", ["peinture"])
        M.enfonce(z, 0.035, "noirmat")
        for zz in (0.30, 0.345, 0.39, 0.435):
            l = 0.52 - abs(zz - 0.34) * 0.5
            n = 9
            P = [(M.bout(y, zz, 1) + 0.018, y, zz) for y in np.linspace(-l, l, n)]
            tube(M, "noir", P, 0.0075, 5)
        z = M.peint(angle([(0.72, 0.33), (0.90, 0.36), (0.90, 0.58), (0.80, 0.575)], 1, self.PV_AV, 0.03), "noirmat", ["peinture"])
        M.enfonce(z, 0.03, "noirmat")

    def eclairage(self):
        M, S, pa, pv = self.M, self.peau, self.PV_AR, self.PV_AV
        # bandeau noir brillant entre les feux, parcouru d'un trait de lumière
        M.peint(face([(0, 0.843), (0.43, 0.843), (0.43, 0.907), (0, 0.907)], -1, 0.004, 1.5), "noir", ["peinture"])
        if self.lueur_large:
            z = M.peint(face([(0, 0.868), (0.43, 0.868), (0.43, 0.882), (0, 0.882)], -1, 0.002, 1.5), "lueurstop", ["noir"])
            M.enfonce(z, -0.004, "lueurstop")
        # feu arrière : signature en deux branches, clignotant, recul
        optique(
            M,
            S,
            angle(self.feu_ar, -1, pa, 0.018),
            "feufond",
            "cabochon",
            0.045,
            0.005,
            [
                (angle([(0.415, 0.868), (0.62, 0.862), (0.84, 0.862), (1.06, 0.892), (1.06, 0.908), (0.84, 0.882), (0.62, 0.882), (0.415, 0.882)], -1, pa, 0.004), "lueurstop", 0.012),
                (angle([(0.66, 0.822), (0.84, 0.812), (1.02, 0.852), (1.02, 0.866), (0.84, 0.830), (0.66, 0.838)], -1, pa, 0.004), "lueurstop", 0.016),
                (angle([(0.66, 0.898), (0.90, 0.905), (0.90, 0.92), (0.66, 0.912)], -1, pa, 0.003, un=-1), "lueurcligG", 0.016),
                (angle([(0.66, 0.898), (0.90, 0.905), (0.90, 0.92), (0.66, 0.912)], -1, pa, 0.003, un=1), "lueurcligD", 0.016),
            ],
        )
        # feux de recul et catadioptres dans le bouclier
        z = M.peint(angle([(0.60, 0.425), (0.80, 0.405), (0.80, 0.425), (0.60, 0.445)], -1, pa, 0.006), "cabochon", ["noirmat"])
        M.enfonce(z, 0.004, "noirmat")
        z = M.peint(angle([(0.33, 0.405), (0.46, 0.405), (0.46, 0.43), (0.33, 0.43)], -1, pa, 0.006), "lueurrecul", ["noirmat"])
        M.enfonce(z, 0.004, "noirmat")
        # phares : fond noir, deux lentilles, barrette de jour qui sert de clignotant à l'angle
        optique(
            M,
            S,
            angle(self.phare, 1, pv, 0.016),
            "noir",
            "optique",
            0.05,
            0.003,
            [
                (angle([(0.39, 0.752), (0.62, 0.733), (0.92, 0.738), (0.92, 0.75), (0.62, 0.746), (0.39, 0.764)], 1, pv, 0.003), "lueurjour", 0.012),
                (angle([(0.95, 0.752), (1.08, 0.80), (1.08, 0.816), (0.95, 0.772)], 1, pv, 0.003, un=-1), "lueurcligG", 0.012),
                (angle([(0.95, 0.752), (1.08, 0.80), (1.08, 0.816), (0.95, 0.772)], 1, pv, 0.003, un=1), "lueurcligD", 0.012),
                (angle([(0.60, 0.762), (0.68, 0.76), (0.68, 0.793), (0.60, 0.79)], 1, pv, 0.012), "phare", 0.018),
                (angle([(0.74, 0.764), (0.83, 0.768), (0.83, 0.806), (0.74, 0.80)], 1, pv, 0.012), "phare", 0.018),
            ],
        )
        z = M.peint(face([(0, 0.742), (0.385, 0.742), (0.385, 0.772), (0, 0.776)], 1, 0.008, 1.5), "noir", ["peinture"])
        M.enfonce(z, 0.008, "noir")

    def joints(self):
        M = self.M
        sur = ["peinture", "toit", "cadre", "noirmat"]
        # niche de la plaque
        z = M.peint(face([(0, 0.655), (0.285, 0.655), (0.31, 0.79), (0, 0.79)], -1, 0.025, 1.5), "peinture")
        M.enfonce(z, 0.022, "peinture")
        for f in (cote(self.porte_av, 0.05), cote(self.porte_ar, 0.05)):
            trace_joint(M, f, sur)
        trace_joint(M, face(self.hayon, -1, 0.05, self.lim_hayon), sur)
        trace_joint(M, dessus([(1.0, 0.70), (1.35, 0.715), (1.66, 0.665), (1.78, 0.50), (1.82, 0.25), (1.825, 0), (1.82, -0.25), (1.78, -0.50), (1.66, -0.665), (1.35, -0.715), (1.0, -0.70), (1.12, 0)], 0.05, 0.775), ["peinture"])
        trace_joint(M, lambda V: np.where(V[:, 1] > 0.3, np.hypot(V[:, 0] + 1.36, V[:, 2] - 0.80) - 0.075, 1), ["peinture"])  # trappe à essence

    def roues_et_passages(self):
        M = self.M
        zr, y0 = self.garde
        for x in self.centres:
            z = M.coupe(np.maximum(np.hypot(M.V[:, 0] - x, M.V[:, 2] - zr) - self.passage, y0 - np.abs(M.V[:, 1])))
            M.rebord(z, lambda V: np.stack([np.zeros(len(V)), -np.sign(V[:, 1]) * 0.05, np.zeros(len(V))], 1), "noirmat")
        passages(M, [(x, zr) for x in self.centres], self.passage + 0.006, self.demi_passage)
        self.dessous()

    def dessous(self):
        M = self.M
        boite(M, "noirmat", (3.5, 1.3, 0.05), (0, 0, 0.2), biseau=0.02, seg=1)
        boite(M, "noirmat", (0.5, 0.9, 0.1), (-1.72, 0, 0.27), (0, 0.12, 0), biseau=0.02, seg=1)

    def accessoires(self):
        M = self.M
        # diffuseur : quatre ailettes, deux canules sobres
        for y in (-0.36, -0.13, 0.13, 0.36):
            boite(M, "noir", (0.13, 0.014, 0.085), (M.bout(y, 0.33, -1) + 0.035, y, 0.305), (0, 0.25, 0), 0.004, 1)
        # becquet de toit, troisième feu, aileron d'antenne
        nom = "toit" if self.toit_noir else "peinture"
        self.arriere_haut(nom)
        # rétroviseurs : coque contrastée, répétiteur, miroir, pied
        self.flancs(nom)

    def arriere_haut(self, nom):
        M = self.M

        def bec(a, b, c):
            return (a + 0.10 * (1 - b * b) * -1 * (a < 0), b * (1 - 0.05 * (a > 0)), c * (1 if a > 0 else 0.45) + (a * 0.55) - 0.35 * b * b)

        souple(M, nom, (0.30, 1.10, 0.035), (-1.555, 0, 1.427), (0, -0.05, 0), bec, 2, 2)
        boite(M, "lueurstop", (0.012, 0.36, 0.012), (-1.722, 0, 1.408), biseau=0.003, seg=1)
        souple(M, nom, (0.17, 0.045, 0.075), (-1.12, 0, 1.49), forme=lambda a, b, c: (a - 0.35 * max(0, c), b * (1 - 0.6 * max(0, c)), c), niveau=2)
        zb = 1.115
        P = [(self._lunette(z) - 0.012, y, z) for y, z in ((0, zb - 0.02), (0.05, zb + 0.005), (0.17, zb + 0.03), (0.33, zb + 0.045))]
        tube(M, "noirmat", P, 0.007, 5)
        boite(M, "noir", (0.04, 0.06, 0.035), (self._lunette(zb - 0.03), 0, zb - 0.03), biseau=0.01, seg=1)

    def flancs(self, nom):
        M = self.M
        for s in (-1, 1):
            y = s * 0.735
            souple(M, nom, (0.115, 0.205, 0.135), (0.63, y + s * 0.155, 1.045), (0, 0, s * 0.18), lambda a, b, c: (a * (1 - 0.18 * abs(c)) + 0.1 * (1 - abs(b)), b, c * (0.86 - 0.14 * b * s)))
            boite(M, "miroir", (0.008, 0.165, 0.10), (0.575, y + s * 0.148, 1.048), (0, 0, s * 0.18), 0.003, 1)
            boite(M, "noir", (0.05, 0.12, 0.03), (0.64, y + s * 0.04, 0.985), (s * 0.45, 0, 0), 0.01, 1)
            boite(M, "lueurcligD" if s > 0 else "lueurcligG", (0.012, 0.09, 0.012), (0.69, y + s * 0.17, 1.035), (0, 0, s * 0.35), 0.003, 1)
            for x, z in ((-0.12, 0.805), (-0.86, 0.82)):  # poignées affleurantes
                k = M.surface(x, z, s)
                boite(M, nom, (0.17, 0.02, 0.026), (x, s * (k + 0.008), z), (0, 0.02, 0), 0.009, 2)
        # essuie-glaces
        for y0, y1 in ((-0.02, 0.52), (-0.50, 0.02)):
            P = [(1.075 - 0.10 * abs(y1 if t else y0) - 0.05 * t, y0 + (y1 - y0) * t, 1.004 + 0.035 * t + 0.012) for t in np.linspace(0, 1, 5)]
            tube(M, "noirmat", P, 0.007, 5)
        # poignée de hayon, sigle inventé (losange ouvert), plaques
        boite(M, "noir", (0.02, 0.40, 0.022), (M.bout(0.2, 0.80, -1) + 0.004, 0, 0.802), biseau=0.006, seg=1)
        for sens, z in ((1, 0.665), (-1, 0.955)):
            x = M.bout(0.0, z, sens)
            T = place((x + sens * 0.004, 0, z), (0, sens * -0.1, 0))
            a = np.linspace(0, 2 * np.pi, 7)
            P = np.stack([np.zeros(7), 0.045 * np.cos(a), 0.03 * np.sin(a)], 1) @ T[:3, :3].T + T[:3, 3]
            tube(M, "chrome", P, 0.006, 5)
        xa, xp = M.bout(0.1, 0.56, 1), M.bout(0.12, 0.72, -1)
        self.plaques = [plaque(M, xa + 0.004, 0.555, 1), plaque(M, xp - 0.004, 0.722, -1, 0.07)]

    def _lunette(self, z):
        S = self.peau.V[self.peau.V[:, 0] < -1.3]
        return S[np.argmin(np.abs(S[:, 1]) * 0.5 + np.abs(S[:, 2] - z)), 0]

    def interieur(self):
        M = self.M
        M.fusionne(doublure(self.rangs, self.faite, carrosserie, [self.zc, self.zp, self.zl]))
        boite(M, "interieur", (2.6, 1.4, 0.06), (-0.35, 0, 0.36), biseau=0)
        souple(M, "interieur", (0.5, 1.38, 0.24), (0.86, 0, 0.90), forme=lambda a, b, c: (a, b, c * (1 - 0.35 * max(0, a))))
        for y in (-0.36, 0.36):
            siege(M, -0.04, y, 0.50)
        for y in (-0.32, 0.32):
            siege(M, self.ar_siege, y, 0.57, 0.6, *self.ar_dossier)
        boite(M, "interieur", (0.42, 1.12, 0.03), (self.tablette_ar, 0, 0.99), biseau=0.01, seg=1)
        volant(M, 0.50, -0.36, 0.90)
        conducteur(M, -0.12, -0.36, 0.49, (0.50, -0.36, 0.90), self.habit, self.couvre)
        boite(M, "interieur", (0.02, 0.2, 0.05), (0.30, 0, 1.33), biseau=0.01, seg=1)

    def plus(self):
        pass


class Police(Voiture):
    """Même famille, plus longue, blanche, bandeau bleu et rampe lumineuse."""

    toit_noir = False
    lueur_large = False
    habit, couvre = "bleu", "bleu"
    branches = 7
    essieux = (1.36, -1.36)
    allonge = [(-2.3, -2.5), (-1.68, -1.76), (-0.88, -0.96), (0.88, 0.96), (1.68, 1.76), (2.3, 2.46)]
    large = 1.02

    def plus(self):
        M = self.M
        self.decor("image:police", (-1.0, 0.86), (0.50, 0.80))
        M.peint(cote([(-1.0, 0.56), (0.86, 0.56), (0.86, 0.745), (-1.0, 0.745)], 0.001), "bleu", ["peinture"])  # vu de loin, sans l'image
        zt = 1.50
        boite(M, "noir", (0.26, 1.04, 0.035), (-0.35, 0, zt + 0.02), biseau=0.012, seg=2)
        for y in (-0.32, 0.32):
            boite(M, "lueurgyro", (0.23, 0.36, 0.085), (-0.35, y, zt + 0.075), biseau=0.03, seg=3)
        boite(M, "blanc", (0.21, 0.22, 0.075), (-0.35, 0, zt + 0.07), biseau=0.02, seg=2)


class Berline(Voiture):
    """Trois volumes : lunette avancée, malle, capot plus long."""

    toit_noir = False
    branches = 10
    essieux = (1.40, -1.40)
    allonge = [(-2.3, -2.62), (-1.68, -1.80), (-0.88, -1.0), (0.88, 1.0), (1.68, 1.80), (2.3, 2.56)]
    large = 1.02
    lim_lunette, lim_hayon = 0.5, 1.47
    ar_siege, tablette_ar = -0.66, -1.10
    ar_dossier = (0.50, 0.3, False)

    vitre_cote = [(0.80, 1.012), (0.2, 1.018), (-0.5, 1.03), (-1.06, 1.062), (-0.95, 1.16), (-0.74, 1.30), (-0.56, 1.362), (-0.2, 1.383), (0.03, 1.372), (0.22, 1.30), (0.5, 1.165)]
    lunette = [(0, 1.082), (0.55, 1.092), (0.58, 1.112), (0.54, 1.23), (0.475, 1.345), (0, 1.372)]
    porte_ar = [(-0.27, 0.262), (-0.27, 1.413), (-0.52, 1.402), (-0.76, 1.34), (-1.02, 1.16), (-1.10, 1.05), (-1.03, 0.92), (-0.985, 0.70), (-0.88, 0.47), (-0.83, 0.262)]

    def __init__(self):
        super().__init__()
        haut = {  # du bas de la lunette au pavillon : (x, z) de la poupe, puis les premiers points du flanc
            7: ((-2.0, 0.985), None, [0.992, 0.985, 0.955]),
            8: ((-1.42, 1.04), [-1.28, -1.06, -0.82, -0.46, -0.06], [1.035, 1.022, 1.0]),
            9: ((-1.31, 1.082), [-1.16, -0.98, -0.77, -0.46, -0.12], [1.075, 1.06, 1.035]),
            10: ((-1.06, 1.20), [-0.96, -0.85, -0.70, -0.46, -0.2], None),
            11: ((-0.80, 1.33), [-0.75, -0.68, -0.58, -0.42, -0.22], None),
            12: ((-0.62, 1.40), [-0.53, -0.48, -0.42, -0.32, -0.2], None),
            13: ((-0.50, 1.44), [-0.42, -0.38, -0.34, -0.29, -0.23], None),
        }
        for i, (ar, X, Z) in haut.items():
            r = self.rangs[i]
            r["ar"], r["X"], r["Z"] = ar, list(r["X"]), np.array(r["Z"])
            if X:
                r["X"][: len(X)] = X
            if Z:
                r["Z"][: len(Z)] = Z
        self.rangs[11]["X"][5] = -0.02
        self.rangs[12]["X"][5] = -0.08
        self.rangs[13]["X"][4:] = [-0.23, -0.18, -0.145, -0.12, -0.1]
        self.faite = [(-0.38, 1.456), (-0.3, 1.468), (-0.2, 1.474), (-0.16, 1.473)]
        self.hayon = [(0, 0.612), (0.60, 0.618), (0.665, 0.70), (0.665, 1.2), (0, 1.2)]

    def arriere_haut(self, nom):
        M = self.M
        boite(M, "lueurstop", (0.012, 0.30, 0.012), (-0.74, 0, 1.345), biseau=0.003, seg=1)
        souple(M, nom, (0.17, 0.045, 0.075), (-0.52, 0, 1.475), forme=lambda a, b, c: (a - 0.35 * max(0, c), b * (1 - 0.6 * max(0, c)), c), niveau=2)
        # petit becquet de malle
        souple(M, nom, (0.13, 1.18, 0.03), (-1.93, 0, 1.0), (0, 0.12, 0), lambda a, b, c: (a + 0.5 * b * b, b, c * (0.6 - 0.4 * a)), 2, 2)


def M_copie(M):
    C = Maille()
    C.V, C.N, C.F, C.M, C.mats = M.V.copy(), M.N.copy(), M.F.copy(), M.M.copy(), list(M.mats)
    return C
