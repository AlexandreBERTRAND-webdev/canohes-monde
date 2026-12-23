"""Appareils volants : petit avion d'aéroclub, bombardier d'eau et hélicoptère de secours. Formes inventées, aucune marque."""
import math

import numpy as np

from vehicules_formes import bande, bosse, bouche, colle, coque, helice, pales_floues, roulette, voilure
from vehicules_outils import Maille, _epure, boite, boule, cote, cylindre, dessus, face, place, revolution, souple, trace_joint, tube
from vehicules_pieces import conducteur, siege

TOUT = -9.0  # « lim » de cote() : la zone passe d'un flanc à l'autre par-dessus
TOLES = ["peinture", "rouge", "jaune", "blanc", "gris"]


def symetrie(f):
    for s in (1, -1):
        f(s)


def largeur(P, x, z, s):
    V = P.V[P.V[:, 1] * s > 0.01]
    return V[np.argmin((V[:, 0] - x) ** 2 + (V[:, 2] - z) ** 2), 1]


def decor(fiche, P, nom, x, z, n=(10, 3), ecart=0.012, cotes=(1, -1)):
    """Image posée sur la tôle de la pièce P, de (x0, z0) à (x1, z1)."""
    for s in cotes:
        Q = [(a, b, largeur(P, a, b, s) + s * ecart) for a in np.linspace(*x, n[0] + 1) for b in np.linspace(*z, n[1] + 1)]
        fiche["decors"].append({"image": nom, "n": list(n), "sens": s, "points": [round(float(v), 4) for q in Q for v in q]})


def dedans(S, garde, retrait=0.035, pas=0.12):
    """Garniture : la même coque, en retrait et retournée, limitée à la zone garde(V) < 0."""
    L = Maille()
    coque(L, "interieur", S, 40, pas, retrait)
    L.ote(~L.coupe(garde(L.V)))
    L.F, L.N = L.F[:, ::-1], -L.N
    return L


def fiche_vide(pivot, buts, **k):
    return {"plaques": [], "decors": [], "roues": [], "pivot": pivot, "buts": buts, "niveaux": ["leger"], "vol": True, **k}


class Avion:
    def construit(self):
        M = Maille()
        fiche = fiche_vide(1.2, {"caisse": 9300, "roue": 170, "helice": 380, "leger": 800})
        S = [
            (2.1, 1.24, 0.0, 0.0, 0.0),
            (2.1, 1.24, 0.23, 0.2, 0.22, 2.2, 2.2),
            (2.05, 1.235, 0.34, 0.29, 0.35, 2.4, 2.3),
            (1.92, 1.225, 0.42, 0.35, 0.42, 2.5, 2.4),
            (1.6, 1.21, 0.49, 0.395, 0.47, 2.7, 2.5),
            (1.1, 1.2, 0.55, 0.42, 0.5, 2.9, 2.6),
            (0.3, 1.2, 0.575, 0.43, 0.5, 2.9, 2.7),
            (-0.6, 1.21, 0.55, 0.42, 0.47, 2.8, 2.6),
            (-1.5, 1.24, 0.45, 0.385, 0.385, 2.5, 2.4),
            (-2.5, 1.285, 0.3, 0.31, 0.265, 2.3, 2.3),
            (-3.5, 1.345, 0.17, 0.235, 0.17, 2.2, 2.2),
            (-4.3, 1.39, 0.08, 0.165, 0.11, 2.1, 2.1),
            (-4.66, 1.41, 0.02, 0.09, 0.06, 2, 2),
            (-4.68, 1.41, 0.0, 0.0, 0.0),
        ]
        F = Maille()
        coque(F, "peinture", S, 84, 0.05)
        peau = F
        # livrée : flamme rouge qui monte vers la queue, filet jaune au-dessus
        flamme = cote([(2.4, 0.6), (2.4, 1.31), (1.2, 1.27), (-0.4, 1.28), (-1.8, 1.39), (-3.2, 1.72), (-5.0, 1.9), (-5.0, 1.28), (-3.4, 1.30), (-1.8, 1.14), (-0.2, 0.95), (1.2, 0.6)], 0.25, TOUT)
        F.peint(flamme, "rouge")
        bande(F, flamme, 0.021, 0.047, "jaune", ["peinture"])
        # entrées d'air du capot, échappements
        for poly in ([(0.13, 1.2), (0.27, 1.18), (0.29, 1.3), (0.14, 1.36)], [(0.0, 0.92), (0.17, 0.93), (0.15, 1.03), (0.0, 1.03)]):
            z = F.peint(face(poly, 1, 0.04, 1.8), "noirmat")
            F.enfonce(z, 0.07, "noirmat", (1, 0, 0))
        trace_joint(F, lambda V: 1.12 - V[:, 0], TOLES)
        trace_joint(F, lambda V: np.maximum(1.33 - V[:, 2], np.abs(V[:, 0] - 1.6) - 0.36), TOLES)
        # habitacle ouvert sous la verrière
        F.ote(F.coupe(dessus([(1.05, -0.36), (1.05, 0.36), (0.7, 0.45), (-0.9, 0.44), (-1.25, 0.3), (-1.25, -0.3), (-0.9, -0.44), (0.7, -0.45)], 0.15, 1.38)(F.V)))
        colle(M, F)
        M.fusionne(dedans(S, lambda V: np.maximum(V[:, 2] - 1.5, np.abs(V[:, 0] + 0.1) - 1.3)))
        # verrière en bulle, fondue dans le dos du fuselage
        v = [(1.3, 0.3, 0.12), (1.2, 0.42, 0.2), (0.95, 0.5, 0.35), (0.62, 0.535, 0.505), (0.2, 0.55, 0.6), (-0.3, 0.54, 0.615), (-0.9, 0.5, 0.55), (-1.5, 0.41, 0.43), (-2.1, 0.27, 0.3), (-2.8, 0.1, 0.15), (-2.9, 0.0, 0.0)]
        B = Maille()
        coque(B, "peinture", [(1.33, 1.42, 0, 0, 0)] + [(x, 1.42, a, h, 0.1, 2.25, 2.2) for x, a, h in v], 72, 0.045)
        B.ote(B.coupe(B.V[:, 2] - 1.41))
        vitre = cote([(1.16, 1.63), (0.4, 1.505), (-0.7, 1.505), (-1.2, 1.56), (-1.32, 1.72), (-1.22, 2.2), (0.6, 2.2), (1.3, 1.8)], 0.07, TOUT)
        B.peint(lambda V: vitre(V) - 0.022, "cadre")
        z = B.peint(vitre, "verre")
        arceau = lambda V: np.minimum(np.abs(V[:, 0] - 0.62 + (V[:, 2] - 1.5) * 0.55) - 0.024, np.abs(V[:, 0] + 0.62) - 0.02)
        B.peint(arceau, "cadre", ["verre"])
        B.peint(flamme, "rouge", ["peinture"])
        B.enfonce(np.isin(B.M, [B.mat("verre")]), 0.006, "cadre")
        colle(M, B)
        # intérieur : tableau de bord, sièges, pilote
        souple(M, "interieur", (0.42, 0.96, 0.26), (0.86, 0, 1.52), forme=lambda a, b, c: (a, b, c * (1 - 0.4 * max(0, a))))
        boite(M, "interieur", (2.1, 0.9, 0.04), (-0.05, 0, 0.95), biseau=0)
        boite(M, "noir", (0.03, 0.8, 0.17), (0.655, 0, 1.5), (0, -0.15, 0), 0.01, 1)
        for y in (-0.25, 0.25):
            siege(M, -0.2, y, 1.06, 0.42, 0.56, 0.2, False)
        siege(M, -0.92, 0, 1.12, 0.84, 0.44, 0.25, False)
        conducteur(M, -0.2, -0.25, 1.05, (0.42, -0.25, 1.36), "habit", "casquette")
        # aile basse à bouts relevés
        A = Maille()
        for s in (1, -1):
            voilure(A, "peinture", [(1.0, s * 0.3, 0.93, 1.9, 0.14), (0.88, s * 0.75, 0.94, 1.74, 0.15), (0.86, s * 2.7, 0.98, 1.7, 0.145), (0.84, s * 2.9, 0.995, 1.67, 0.142), (0.66, s * 3.6, 1.16, 1.32, 0.13), (0.46, s * 4.2, 1.33, 0.93, 0.12)], pas=0.1, saumon=0.24)
        A.peint(lambda V: 3.52 - np.abs(V[:, 1]), "rouge")
        bande(A, lambda V: np.abs(V[:, 1]), 3.385, 3.455, "jaune", ["peinture"])
        A.peint(lambda V: np.maximum(dessus([(0.1, 0.58), (0.1, 0.92), (-0.82, 0.92), (-0.82, 0.58)], 0.04)(np.abs(V) * [0, 1, 1] + V * [1, 0, 0]), 0.95 - V[:, 2]), "noirmat", ["peinture"])
        for poly in ([(-0.42, 0.62), (-0.42, 2.66), (-1.2, 2.66), (-1.2, 0.62)], [(-0.44, 2.9), (-0.36, 3.95), (-1.2, 3.95), (-1.2, 2.9)]):
            for s in (1, -1):
                trace_joint(A, lambda V, s=s, f=dessus(poly, 0.02, 0.4): f(V * [1, s, 1]), TOLES)
        colle(M, A)
        # empennage
        E = Maille()
        voilure(E, "peinture", [(-2.5, 0, 1.5, 2.2, 0.05), (-3.2, 0, 1.62, 1.55, 0.07), (-3.56, 0, 1.82, 1.23, 0.085), (-4.06, 0, 2.6, 0.78, 0.09)], (0, 1, 0), pas=0.07, saumon=0.16, cambre=0)
        for s in (1, -1):
            voilure(E, "peinture", [(-3.68, s * 0.02, 1.43, 1.0, 0.08), (-3.88, s * 1.5, 1.47, 0.74, 0.085)], pas=0.1, saumon=0.16, cambre=0)
        E.peint(lambda V: 2.3 - V[:, 2] - 0.25 * (V[:, 0] + 4.4), "rouge")
        bande(E, lambda V: V[:, 2] + 0.25 * (V[:, 0] + 4.4), 2.19, 2.25, "jaune", ["peinture"])
        E.peint(lambda V: np.maximum(1.3 - np.abs(V[:, 1]), V[:, 2] - 1.6), "rouge", ["peinture"])
        trace_joint(E, lambda V: np.maximum(V[:, 0] + 4.36, 1.62 - V[:, 2]), TOLES)
        for s in (1, -1):
            trace_joint(E, lambda V, s=s: np.maximum(np.maximum(V[:, 0] + 4.33, 0.14 - s * V[:, 1]), V[:, 2] - 1.6), TOLES)
        colle(M, E)
        # train caréné
        for x, y, r, h in ((0.05, 1.35, 0.2, 0.92), (0.05, -1.35, 0.2, 0.92), (1.75, 0, 0.18, 0.82)):
            bosse(M, "peinture", (x - 0.06, y, r + 0.1), 0.92 if y else 0.78, 0.25, 0.36)
            tube(M, "acier" if not y else "peinture", [(x, y, r + 0.18), (x + 0.02, y * 0.97, (r + h) / 2), (x + 0.02, y * 0.93, h)], 0.034, 8)
        tube(M, "acier", [(1.35, 0.17, 0.78), (1.22, 0.17, 0.68), (1.02, 0.17, 0.655)], 0.032, 8)
        bouche(M, (1.22, 0.17, 0.66), (1.02, 0.17, 0.655), 0.028)
        # feux, antennes, prise de pression
        for s in (1, -1):
            boule(M, "lueurnavD" if s > 0 else "lueurnavG", 0.05, (0.3, s * 4.42, 1.385), (1.8, 0.7, 0.7), u=10, v=6)
            boule(M, "phare", 0.085, (0.83, s * 2.1, 0.985), (0.55, 1.5, 0.8), u=12, v=8)
        boule(M, "lueurbalise", 0.045, (-4.42, 0, 2.77), u=10, v=6)
        tube(M, "blanc", [(-1.7, 0, 1.72), (-1.86, 0, 1.9), (-2.02, 0, 2.06)], 0.008, 5)
        for s in (1, -1):
            fiche["roues"].append({"x": 0.05, "y": 0.2, "z": s * 1.35, "r": 0.2, "dirige": False, "objet": "roue"})
        fiche["roues"].append({"x": 1.75, "y": 0.18, "z": 0, "r": 0.18, "dirige": True, "objet": "roue2"})
        fiche["helices"] = [pales_floues((2.17, 0, 1.24), 0.92, "x")]
        fiche["volets"] = [{"s": s, "a": [-0.42, 0.945, s * 0.62], "l": 2.04, "c": 0.44, "e": 0.09} for s in (1, -1)]
        decor(fiche, peau, "image:immat", (-3.05, -1.75), (1.23, 1.5), (8, 3), 0.008)
        fiche["joints"] = joints(M, fiche, 0.0045, 0.002, 0.25)
        return {"caisse": M, "roue": roulette(0.2, 0.12), "roue2": roulette(0.18, 0.11), "helice": helice(0.92, 2, 0.17, "x", 0.2)}, fiche


def joints(M, fiche, demi, tol, pas):
    """Jeux entre panneaux, largeur et finesse à l'échelle de l'appareil."""
    fiche["trait"] = [demi, demi * 0.42]
    L = [(P[k], N[k]) for P, N in M.joints for k in [_epure(P, 0, len(P) - 1, tol, pas)]]
    return [[[round(float(v), 5) for v in (*p, *n)] for p, n in zip(P, N)] for P, N in L]


class Canadair:
    def construit(self):
        M = Maille()
        fiche = fiche_vide(2.9, {"caisse": 8500, "roue": 220, "helice": 520, "leger": 800})
        S = [
            (8.86, 2.5, 0.0, 0.0, 0.0),
            (8.82, 2.5, 0.2, 0.24, 0.2, 2.1, 2),
            (8.55, 2.43, 0.5, 0.6, 0.44, 2.2, 1.9),
            (7.9, 2.28, 0.86, 1.06, 0.74, 2.4, 1.7),
            (7.35, 2.19, 1.04, 1.36, 0.85, 2.6, 1.6),
            (6.95, 2.14, 1.13, 1.7, 0.86, 2.8, 1.55),
            (6.5, 2.1, 1.21, 1.97, 0.84, 3.0, 1.5),
            (5.7, 2.07, 1.28, 2.08, 0.8, 3.2, 1.5),
            (3.0, 2.05, 1.32, 2.1, 0.78, 3.4, 1.5),
            (0.0, 2.05, 1.32, 2.1, 0.77, 3.4, 1.5),
            (-0.38, 2.055, 1.315, 2.095, 0.77, 3.4, 1.5),
            (-0.46, 2.07, 1.31, 2.08, 0.6, 3.4, 1.55),
            (-3.0, 2.3, 1.18, 1.86, 0.55, 3.0, 1.8),
            (-6.0, 2.95, 0.84, 1.3, 0.62, 2.6, 2.1),
            (-9.0, 3.6, 0.45, 0.86, 0.5, 2.4, 2.2),
            (-10.9, 4.08, 0.17, 0.44, 0.3, 2.2, 2.1),
            (-11.3, 4.16, 0.03, 0.12, 0.08, 2, 2),
            (-11.32, 4.16, 0.0, 0.0, 0.0),
        ]
        F = Maille()
        coque(F, "peinture", S, 96, 0.12)
        peau = F
        # carène rouge sous la ligne de bouchain, filet blanc
        ligne = np.array([(s[0], s[1]) for s in S[1:-1]])[::-1]
        eau = lambda V: V[:, 2] - np.interp(V[:, 0], ligne[:, 0], ligne[:, 1]) + 0.06
        F.peint(eau, "rouge")
        bande(F, eau, 0.0, 0.09, "blanc", ["peinture"])
        F.peint(cote([(-7.6, 4.9), (-6.7, 2.0), (-7.5, 2.0), (-8.4, 4.9)], 0.02, TOUT), "rouge", ["peinture"])
        F.peint(cote([(-8.6, 4.9), (-7.7, 2.0), (-7.9, 2.0), (-8.8, 4.9)], 0.02, TOUT), "blanc", ["peinture"])
        # poste de pilotage vitré, montants jaunes
        vitre = cote([(7.6, 3.44), (6.95, 3.3), (5.72, 3.34), (5.68, 3.84), (6.56, 3.88), (6.64, 4.4), (7.6, 4.4)], 0.05, TOUT)
        F.peint(lambda V: np.maximum(vitre(V) - 0.05, -(V[:, 0] - 5.4)), "cadre", ["peinture"])
        z = F.peint(vitre, "verre")
        F.peint(lambda V: np.where(V[:, 0] > 6.72, np.minimum(np.abs(V[:, 1]) - 0.035, np.abs(np.abs(V[:, 1]) - 0.7) - 0.035), np.minimum(np.abs(V[:, 0] - 6.66) - 0.05, np.abs(V[:, 0] - 6.2) - 0.03)), "cadre", ["verre"])
        F.enfonce(np.isin(F.M, [F.mat("verre")]), 0.012, "cadre")
        # hublots, porte, trappes, capot de nez
        for x in (4.7, 3.7, -1.3, -2.5):
            z = F.peint(cote([(x - 0.24, 3.02), (x + 0.24, 3.02), (x + 0.24, 3.5), (x - 0.24, 3.5)], 0.14, 0.5), "cadre", ["peinture"])
            F.enfonce(z, 0.02, "blanc")
        trace_joint(F, cote([(-3.0, 2.55), (-4.15, 2.75), (-4.15, 3.75), (-3.0, 3.75)], 0.08, 0.3), TOLES)
        trace_joint(F, cote([(5.35, 2.3), (4.45, 2.3), (4.45, 3.7), (5.35, 3.7)], 0.08, 0.3), TOLES)
        trace_joint(F, lambda V: 8.0 - V[:, 0], TOLES)
        for a, b in ((0.3, 1.9), (2.1, 3.7)):
            trace_joint(F, cote([(a, 1.45), (b, 1.45), (b, 1.92), (a, 1.92)], 0.03, 0.2), TOLES)
        colle(M, F)
        M.fusionne(dedans(S, lambda V: np.maximum(np.abs(V[:, 0] - 6.6) - 1.3, 3.0 - V[:, 2]), 0.05, 0.2))
        boite(M, "interieur", (1.9, 1.8, 0.04), (6.2, 0, 3.02), biseau=0)
        boite(M, "interieur", (0.04, 1.86, 0.74), (5.5, 0, 3.4), biseau=0)
        souple(M, "interieur", (0.5, 1.36, 0.3), (7.08, 0, 3.3), forme=lambda a, b, c: (a, b, c * (1 - 0.4 * max(0, a))))
        for y in (-0.5, 0.5):
            siege(M, 6.2, y, 3.12, 0.5, 0.6, 0.2, False)
            conducteur(M, 6.2, y, 3.02, (6.8, y, 3.36), "combi", "casque")
        # bouchain : arête qui rabat l'eau
        for s in (1, -1):
            x = np.linspace(8.2, -0.4, 26)
            tube(M, "rouge", [(a, largeur(peau, a, np.interp(a, ligne[:, 0], ligne[:, 1]) - 0.08, s), np.interp(a, ligne[:, 0], ligne[:, 1]) - 0.09) for a in x], 0.035, 6)
        # voilure haute sur sa selle
        coque(M, "peinture", [(3.9, 4.1, 0, 0, 0), (3.7, 4.12, 0.5, 0.12, 0.2), (2.9, 4.16, 0.95, 0.36, 0.3, 3, 3), (1.5, 4.2, 1.05, 0.56, 0.3, 3, 3), (-0.6, 4.2, 0.95, 0.42, 0.3, 3, 3), (-2.4, 4.16, 0.45, 0.14, 0.2), (-3.2, 4.12, 0, 0, 0)], 40, 0.15)
        A = Maille()
        for s in (1, -1):
            voilure(A, "peinture", [(2.42, 0, 4.56, 3.6, 0.16), (2.42, s * 5.0, 4.58, 3.6, 0.16), (2.15, s * 14.0, 4.7, 3.1, 0.135)], pas=0.4, saumon=0.09, n=26)
        A.peint(lambda V: 12.35 - np.abs(V[:, 1]), "rouge")
        bande(A, lambda V: np.abs(V[:, 1]), 11.84, 12.16, "blanc", ["peinture"])
        for poly in ([(-0.32, 1.45), (-0.32, 3.0), (-1.6, 3.0), (-1.6, 1.45)], [(-0.32, 4.4), (-0.28, 8.9), (-1.6, 8.9), (-1.6, 4.4)], [(-0.26, 9.1), (-0.14, 13.4), (-1.6, 13.4), (-1.6, 9.1)]):
            for s in (1, -1):
                trace_joint(A, lambda V, s=s, f=dessus(poly, 0.03, 4.55): f(V * [1, s, 1]), TOLES)
        colle(M, A)
        for s in (1, -1):
            N = Maille()
            coque(N, "peinture", [(4.3, 4.7, 0, 0, 0), (4.3, 4.7, 0.36, 0.36, 0.42, 2.2, 2.3), (4.14, 4.69, 0.47, 0.45, 0.58, 2.4, 2.5), (3.2, 4.69, 0.58, 0.55, 0.74, 2.6, 2.8), (2.0, 4.71, 0.6, 0.57, 0.72, 2.6, 2.8), (0.4, 4.76, 0.5, 0.44, 0.52, 2.4, 2.5), (-1.3, 4.82, 0.27, 0.24, 0.27, 2.2, 2.2), (-2.3, 4.86, 0.03, 0.05, 0.05), (-2.32, 4.86, 0, 0, 0)], 56, 0.1)
            z = N.peint(face([(0, 4.12), (0.26, 4.15), (0.3, 4.27), (0, 4.31)], 1, 0.05, 3.9), "noirmat")
            N.enfonce(z, 0.25, "noirmat", (1, 0, 0))
            N.peint(lambda V: 4.18 - V[:, 0], "noir", ["peinture"])
            trace_joint(N, lambda V: 2.9 - V[:, 0], TOLES)
            trace_joint(N, lambda V: np.maximum(4.72 - V[:, 2], np.abs(V[:, 0] - 2.2) - 1.9), TOLES)
            N.V = N.V + [0, s * 3.7, 0]
            N.joints = [(P + [0, s * 3.7, 0], W) for P, W in N.joints]
            colle(M, N)
            for c in (1, -1):  # échappements
                tube(M, "acier", [(1.75, s * 3.7 + c * 0.52, 4.86), (1.45, s * 3.7 + c * 0.68, 4.88), (1.0, s * 3.7 + c * 0.72, 4.9)], 0.12, 9)
                bouche(M, (1.45, s * 3.7 + c * 0.68, 4.88), (1.0, s * 3.7 + c * 0.72, 4.9), 0.108)
            # flotteur de bout d'aile sur son mât profilé
            B = Maille()
            coque(B, "peinture", [(2.95, 2.62, 0, 0, 0), (2.88, 2.62, 0.12, 0.12, 0.1), (2.4, 2.58, 0.29, 0.26, 0.3, 2.3, 1.7), (1.4, 2.56, 0.36, 0.3, 0.36, 2.4, 1.6), (0.5, 2.58, 0.3, 0.27, 0.3, 2.4, 1.6), (0.42, 2.58, 0.29, 0.27, 0.2, 2.4, 1.7), (-0.5, 2.66, 0.1, 0.13, 0.1), (-0.62, 2.67, 0, 0, 0)], 32, 0.12)
            B.peint(lambda V: V[:, 2] - 2.5, "rouge")
            B.V = B.V + [0, s * 12.2, 0]
            M.fusionne(B)
            voilure(M, "peinture", [(1.85, s * 12.2, 2.75, 1.05, 0.14), (1.95, s * 12.2, 4.6, 1.15, 0.14)], (0, 1, 0), 16, 0.4, 0, 0)
            boule(M, "lueurnavD" if s > 0 else "lueurnavG", 0.11, (1.45, s * 14.3, 4.72), (1.7, 0.7, 0.8), u=10, v=6)
            boule(M, "phare", 0.2, (2.36, s * 6.6, 4.56), (0.5, 1.4, 0.8), u=12, v=8)
            # train principal
            souple(M, "peinture", (1.7, 0.42, 0.7), (-0.4, s * 1.3, 2.25), forme=lambda a, b, c: (a * (1 - 0.25 * abs(c)), b, c), niveau=2)
            tube(M, "acier", [(-0.4, s * 1.4, 2.1), (-0.4, s * 1.5, 1.3), (-0.4, s * 1.5, 0.62)], 0.085, 9)
            tube(M, "acier", [(0.35, s * 1.3, 1.9), (-0.35, s * 1.5, 0.85)], 0.05, 7)
        # empennage cruciforme
        E = Maille()
        voilure(E, "peinture", [(-6.6, 0, 4.1, 5.0, 0.05), (-7.5, 0, 4.6, 4.2, 0.08), (-8.15, 0, 5.2, 3.6, 0.1), (-9.65, 0, 8.7, 2.1, 0.1)], (0, 1, 0), 24, 0.25, 0.1, 0)
        E.peint(lambda V: 7.55 - V[:, 2] - 0.3 * (V[:, 0] + 10.5), "rouge")
        bande(E, lambda V: V[:, 2] + 0.3 * (V[:, 0] + 10.5), 7.27, 7.45, "blanc", ["peinture"])
        derive = Maille()
        derive.fusionne(E)
        trace_joint(E, lambda V: V[:, 0] + 10.75, TOLES)
        for s in (1, -1):
            voilure(E, "peinture", [(-8.95, 0, 6.7, 2.6, 0.11), (-9.3, s * 5.0, 6.76, 1.75, 0.1)], pas=0.35, saumon=0.12, cambre=0, n=22)
            voilure(E, "rouge", [(-9.25, s * 3.35, 6.05, 1.05, 0.09), (-9.2, s * 3.35, 6.7, 1.3, 0.09), (-9.45, s * 3.35, 7.5, 0.85, 0.09)], (0, 1, 0), 16, 0.3, 0.15, 0)
        E.peint(lambda V: np.maximum(4.15 - np.abs(V[:, 1]), np.abs(V[:, 2] - 6.75) - 0.4), "rouge", ["peinture"])
        for s in (1, -1):
            trace_joint(E, lambda V, s=s: np.maximum(np.maximum(V[:, 0] + 10.55, 0.3 - s * V[:, 1]), np.abs(V[:, 2] - 6.75) - 0.3), TOLES)
        colle(M, E)
        boule(M, "lueurbalise", 0.09, (-10.6, 0, 8.98), u=10, v=6)
        tube(M, "acier", [(6.62, 0, 1.6), (6.7, 0, 0.9), (6.7, 0, 0.42)], 0.075, 9)
        tube(M, "blanc", [(1.0, 0.3, 4.78), (0.8, 0.3, 5.1), (0.6, 0.3, 5.4)], 0.018, 5)
        tube(M, "acier", [(4.6, 0, 4.16), (-1.0, 0, 5.2), (-9.4, 0, 8.3)], 0.012, 4)
        for x, y, r, d, o in ((-0.4, 1.65, 0.6, False, "roue"), (-0.4, -1.65, 0.6, False, "roue"), (6.7, 0.0, 0.42, True, "roue2")):
            fiche["roues"].append({"x": x, "y": r, "z": y, "r": r, "dirige": d, "objet": o})
        fiche["helices"] = [pales_floues((4.36, s * 3.7, 4.7), 1.98, "x") for s in (1, -1)]
        fiche["volets"] = [{"s": s, "a": [-0.32, 4.56, s * 4.45], "l": 4.45, "c": 0.86, "e": 0.2} for s in (1, -1)]
        decor(fiche, peau, "image:secu", (0.55, 4.35), (2.4, 2.87), (12, 3), 0.012)
        decor(fiche, derive, "image:numero", (-10.55, -9.05), (4.95, 6.35), (4, 4), 0.02)
        decor(fiche, peau, "image:blason", (5.55, 6.25), (2.35, 3.2), (3, 3), 0.012)
        fiche["joints"] = joints(M, fiche, 0.011, 0.005, 0.6)
        return {"caisse": M, "roue": roulette(0.6, 0.34), "roue2": roulette(0.42, 0.3), "helice": helice(1.98, 4, 0.36, "x", 0.38)}, fiche


class Helico:
    def construit(self):
        M = Maille()
        fiche = fiche_vide(1.6, {"caisse": 9600, "helice": 420, "helice2": 200, "leger": 800})
        S = [
            (3.02, 1.12, 0.0, 0.0, 0.0),
            (2.98, 1.12, 0.22, 0.2, 0.18, 2.1, 2.1),
            (2.8, 1.14, 0.48, 0.5, 0.38, 2.2, 2.2),
            (2.35, 1.19, 0.76, 0.87, 0.58, 2.3, 2.4),
            (1.75, 1.25, 0.92, 1.09, 0.73, 2.5, 2.6),
            (1.0, 1.3, 0.99, 1.14, 0.81, 2.7, 2.8),
            (0.0, 1.32, 1.01, 1.14, 0.83, 2.8, 2.9),
            (-0.9, 1.4, 0.96, 1.04, 0.82, 2.7, 2.7),
            (-1.6, 1.62, 0.73, 0.78, 0.72, 2.5, 2.4),
            (-2.2, 1.86, 0.44, 0.48, 0.48, 2.3, 2.3),
            (-2.8, 2.0, 0.3, 0.31, 0.31, 2.2, 2.2),
            (-4.5, 2.12, 0.2, 0.21, 0.21, 2.1, 2.1),
            (-5.8, 2.22, 0.13, 0.15, 0.15, 2, 2),
            (-6.0, 2.24, 0.0, 0.0, 0.0),
        ]
        F = Maille()
        coque(F, "peinture", S, 88, 0.06)
        peau = F
        ventre = lambda V: V[:, 2] - np.interp(V[:, 0], [-6.2, -4.5, -2.6, -1.4, 0.2, 2.2, 3.1], [2.3, 2.2, 1.9, 1.32, 1.0, 0.93, 0.98])
        F.peint(ventre, "rouge")
        bande(F, ventre, 0.022, 0.078, "blanc", ["peinture"])
        F.peint(lambda V: np.abs(V[:, 0] + 4.75) - 0.16, "rouge", ["peinture"])
        # bulle vitrée, portes et hublots
        bulle = cote([(3.2, 1.2), (2.6, 1.13), (1.86, 1.2), (1.52, 1.62), (1.34, 2.1), (1.42, 2.6), (3.2, 2.6)], 0.1, TOUT)
        avant = cote([(1.68, 1.28), (0.86, 1.28), (0.86, 2.1), (1.22, 2.14), (1.42, 1.75)], 0.09, 0.45)
        cabine = cote([(0.62, 1.36), (-0.55, 1.36), (-0.55, 2.08), (0.62, 2.1)], 0.12, 0.45)
        menton = cote([(2.62, 0.93), (2.4, 1.03), (1.98, 1.02), (1.9, 0.86), (2.25, 0.8)], 0.12, 0.2)
        for f in (bulle, avant, cabine, menton):
            F.peint(lambda V, f=f: f(V) - 0.026, "cadre", ["peinture", "rouge", "blanc"])
        for f, nom in ((bulle, "verre"), (avant, "verre"), (cabine, "verrefonce"), (menton, "verrefonce")):
            F.peint(f, nom)
        F.peint(lambda V: np.maximum(np.abs(V[:, 1]) - 0.03, 1.2 - V[:, 0]), "cadre", ["verre"])
        F.peint(lambda V: np.abs(V[:, 0] - 0.03) - 0.025, "cadre", ["verrefonce"])
        for m in ("verre", "verrefonce"):
            F.enfonce(np.isin(F.M, [F.mat(m)]), 0.008, "cadre")
        sur = TOLES + ["cadre"]
        trace_joint(F, cote([(1.78, 0.86), (0.78, 0.86), (0.78, 2.2), (1.24, 2.24), (1.5, 1.8), (1.84, 1.24)], 0.1, 0.4), sur)
        trace_joint(F, cote([(0.7, 0.86), (-0.68, 0.86), (-0.68, 2.2), (0.7, 2.2)], 0.1, 0.4), sur)
        colle(M, F)
        L = dedans(S, lambda V: np.maximum(np.abs(V[:, 0] - 1.6) - 1.35, 0.72 - V[:, 2]), 0.045, 0.1)
        for f in (bulle, avant):
            L.ote(L.coupe(f(L.V)))
        M.fusionne(L)
        # carénage des turbines
        T = Maille()
        coque(T, "peinture", [(1.2, 2.32, 0, 0, 0), (1.14, 2.32, 0.24, 0.1, 0.12), (0.9, 2.34, 0.44, 0.24, 0.2, 2.6, 2.4), (0.2, 2.38, 0.57, 0.41, 0.2, 2.8, 2.4), (-0.8, 2.38, 0.54, 0.4, 0.25, 2.8, 2.4), (-1.7, 2.3, 0.37, 0.28, 0.3, 2.5, 2.3), (-2.4, 2.2, 0.17, 0.15, 0.2), (-2.75, 2.15, 0, 0, 0)], 56, 0.06)
        z = T.peint(face([(0.08, 2.44), (0.32, 2.42), (0.34, 2.56), (0.08, 2.62)], 1, 0.04, 0.6), "noirmat")
        T.enfonce(z, 0.12, "noirmat", (1, 0, 0))
        for s in (1, -1):  # ouïes
            for x in (-0.35, -0.5, -0.65, -0.8):
                z = T.peint(lambda V, x=x, s=s: np.maximum(np.maximum(np.abs(V[:, 0] - x) - 0.045, np.abs(V[:, 2] - 2.52) - 0.12), 0.2 - s * V[:, 1]), "noirmat")
        trace_joint(T, lambda V: np.maximum(V[:, 0] - 0.45, -(V[:, 0] + 1.25)), TOLES)
        colle(M, T)
        for s in (1, -1):
            tube(M, "acier", [(-1.0, s * 0.34, 2.6), (-1.35, s * 0.42, 2.66), (-1.62, s * 0.5, 2.7)], 0.115, 10)
            bouche(M, (-1.35, s * 0.42, 2.66), (-1.62, s * 0.5, 2.7), 0.103)
        # mât et tête de rotor
        revolution(M, "peinture", [(0.3, 2.74), (0.2, 2.8), (0.13, 2.9)], place((-0.1, 0, 0), (math.pi / 2, 0, 0)), 20)
        cylindre(M, "acier", 0.065, 0.055, 0.42, (-0.1, 0, 2.98), seg=12)
        for a in range(4):
            tube(M, "acier", [(-0.1 + 0.2 * math.cos(a * 1.571 + 0.4), 0.2 * math.sin(a * 1.571 + 0.4), 2.86), (-0.1 + 0.26 * math.cos(a * 1.571), 0.26 * math.sin(a * 1.571), 3.14)], 0.013, 5)
        # empennage : dérive, plan fixe, dérives de bout
        E = Maille()
        voilure(E, "peinture", [(-5.0, 0, 2.2, 1.0, 0.1), (-5.35, 0, 2.5, 0.85, 0.11), (-5.85, 0, 3.3, 0.55, 0.11)], (0, 1, 0), 20, 0.12, 0.15, 0)
        E.peint(lambda V: 2.95 - V[:, 2], "rouge")
        bande(E, lambda V: V[:, 2], 2.845, 2.915, "blanc", ["peinture"])
        for s in (1, -1):
            voilure(E, "peinture", [(-4.68, s * 0.1, 2.16, 0.62, 0.12), (-4.7, s * 1.2, 2.18, 0.55, 0.12)], pas=0.15, saumon=0, cambre=0, n=16)
            voilure(E, "rouge", [(-4.72, s * 1.2, 1.8, 0.55, 0.1), (-4.66, s * 1.2, 2.18, 0.72, 0.1), (-4.9, s * 1.2, 2.75, 0.45, 0.1)], (0, 1, 0), 16, 0.12, 0.18, 0)
        colle(M, E)
        # patins
        for s in (1, -1):
            tube(M, "noir", [(2.15, s * 1.05, 0.3), (2.02, s * 1.05, 0.15), (1.8, s * 1.05, 0.07), (1.4, s * 1.05, 0.055), (-1.55, s * 1.05, 0.055)], 0.05, 10)
            for q in ((2.15, s * 1.05, 0.3), (-1.55, s * 1.05, 0.055)):
                boule(M, "noir", 0.05, q, u=10, v=6)
            boite(M, "noirmat", (1.3, 0.16, 0.025), (0.9, s * 1.06, 0.4), biseau=0.008, seg=1)
            boule(M, "lueurnavD" if s > 0 else "lueurnavG", 0.05, (-4.85, s * 1.26, 2.3), (1.5, 0.7, 0.8), u=10, v=6)
        for x in (1.0, -0.85):
            t = np.linspace(-1, 1, 15)
            tube(M, "noir", [(x, 1.05 * a, 0.06 + 0.5 * math.sqrt(max(0, 1 - abs(a) ** 2.6))) for a in t], 0.04, 9)
        # treuil de sauvetage, phare orientable, antennes, perche
        boite(M, "jaune", (0.75, 0.16, 0.16), (0.25, 0.98, 2.42), biseau=0.05, seg=3)
        cylindre(M, "acier", 0.13, 0.13, 0.22, (0.5, 1.1, 2.4), (math.pi / 2, 0, 0), 16)
        tube(M, "noir", [(0.5, 1.22, 2.38), (0.5, 1.23, 2.2)], 0.012, 5)
        cylindre(M, "noir", 0.13, 0.13, 0.16, (2.05, 0, 0.5), (0, math.pi / 2, 0), 16)
        boule(M, "phare", 0.125, (2.13, 0, 0.5), (0.35, 1, 1), u=14, v=8)
        boule(M, "lueurbalise", 0.06, (-5.98, 0, 3.42), u=10, v=6)
        tube(M, "noir", [(-3.0, 0, 2.3), (-3.1, 0, 2.55), (-3.25, 0, 2.8)], 0.01, 5)
        # cabine
        boite(M, "interieur", (2.7, 1.75, 0.04), (1.0, 0, 0.8), biseau=0)
        boite(M, "interieur", (0.05, 1.5, 1.2), (0.45, 0, 1.42), biseau=0)
        souple(M, "interieur", (0.42, 1.05, 0.34), (2.22, 0, 1.2), forme=lambda a, b, c: (a, b, c * (1 - 0.4 * max(0, a))))
        boite(M, "interieur", (0.3, 0.3, 0.5), (2.2, 0, 0.98), biseau=0.03, seg=1)
        for y in (-0.43, 0.43):
            siege(M, 1.0, y, 1.02, 0.46, 0.66, 0.16, False)
            conducteur(M, 1.02, y, 1.02, (1.62, y, 1.36), "combi", "casque")
        fiche["helices"] = [pales_floues((-0.1, 0, 3.18), 5.5, "y"), pales_floues((-5.95, 0.2, 2.75), 0.95, "z", "helice2")]
        decor(fiche, peau, "image:dragon", (-1.95, -0.8), (1.66, 1.9), (8, 3), 0.01)
        decor(fiche, peau, "image:blason", (-3.62, -3.32), (1.94, 2.26), (2, 3), 0.008)
        fiche["joints"] = joints(M, fiche, 0.0055, 0.002, 0.25)
        rotor = helice(5.5, 4, 0.3, "y", bout="jaune", moyeu=0.03)
        cylindre(rotor, "acier", 0.2, 0.16, 0.14, (0, 0, 0), seg=16)
        boule(rotor, "noir", 0.14, (0, 0, 0.08), (1, 1, 0.5), u=14, v=8)
        queue = helice(0.95, 2, 0.15, "z", bout="blanc", moyeu=0.08)
        cylindre(queue, "acier", 0.06, 0.06, 0.16, (0, -0.04, 0), (math.pi / 2, 0, 0), 10)
        return {"caisse": M, "helice": rotor, "helice2": queue}, fiche
