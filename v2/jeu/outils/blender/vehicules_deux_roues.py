"""Moto et vélo avec leur conducteur, sculpté en position de conduite. Formes inventées, aucune marque."""
import math

import numpy as np

from vehicules_formes import bande, coque, sculpte
from vehicules_outils import Maille, boite, boule, cote, cylindre, place, revolution, souple, tube
from vehicules_pietons import cone, coupe, ensemble, oeuf


# ── cavalier, en repère du jeu (x avant, y haut, z droite) ──
def casque(M, p, inc, velo=False):
    """Casque intégral à visière fumée, ou casque de vélo à ouïes avec visage dessous."""
    x, y = p
    c, s = math.cos(inc), math.sin(inc)
    loc = lambda q: np.stack([(q[..., 0] - x) * c + (q[..., 1] - y) * s, -(q[..., 0] - x) * s + (q[..., 1] - y) * c, q[..., 2]], -1)
    B = ((x - 0.24, y - 0.24, -0.17), (x + 0.24, y + 0.22, 0.17))
    if not velo:
        forme = ensemble(0.05, oeuf((-0.01, 0.02, 0), (0.148, 0.14, 0.122)), oeuf((0.055, -0.065, 0), (0.092, 0.07, 0.088)))
        trou = lambda q: ensemble(0.02, oeuf((0.13, 0.012, 0), (0.1, 0.048, 0.125)))(q)
        coquille = lambda q: np.maximum(forme(loc(q)), -trou(loc(q)))
        sculpte(M, "casque", coquille, *B, 520, 0.011)
        sculpte(M, "visiere", lambda q: np.maximum(forme(loc(q)) + 0.006, trou(loc(q)) - 0.006), *B, 150, 0.011)
        sculpte(M, "veste2", lambda q: np.maximum(forme(loc(q)) - 0.0025, np.maximum(np.abs(q[..., 2]) - 0.022, 0.05 - loc(q)[..., 1])), *B, 90, 0.011)
    else:
        tete = ensemble(0.03, oeuf((-0.01, -0.005, 0), (0.098, 0.105, 0.078)), oeuf((0.03, -0.07, 0), (0.066, 0.062, 0.053)), cone((0.09, -0.03, 0), (0.104, -0.05, 0), 0.008, 0.011))
        sculpte(M, "peau", lambda q: tete(loc(q)), *B, 230, 0.01)
        bol = lambda q: np.maximum(oeuf((-0.02, 0.03, 0), (0.142, 0.105, 0.104))(q), 0.012 - q[..., 1] + 0.2 * q[..., 0])
        ouies = lambda q: np.maximum(np.abs(np.abs(q[..., 2]) - 0.038) - 0.011, np.maximum(0.08 - q[..., 1] - 0.25 * np.abs(q[..., 0]), np.abs(np.abs(q[..., 0] + 0.02) - 0.05) - 0.035))
        sculpte(M, "casque", lambda q: np.maximum(bol(loc(q)), -ouies(loc(q))), *B, 420, 0.008)
        sculpte(M, "visiere", lambda q: np.maximum(bol(loc(q)) + 0.014, ouies(loc(q)) - 0.004), *B, 60, 0.011)
        sculpte(M, "visiere", lambda q: np.maximum(np.abs(oeuf((-0.01, -0.005, 0), (0.108, 0.11, 0.088))(loc(q))) - 0.004, np.maximum(np.abs(loc(q)[..., 1] + 0.012) - 0.018, 0.045 - loc(q)[..., 0])), *B, 70, 0.009)


def moyenne(a, b, t):
    return tuple(np.array(a) * (1 - t) + np.array(b) * t)


def pilote(M, P, tissus, pedale=None):
    """P : hanche, épaule, tête, coude, main, genou, cheville, pied. tissus : haut, bas, chaussure, gant."""
    haut, bas, chausse, gant = tissus
    h, e = np.array(P["hanche"]), np.array(P["epaule"])  # (x, y)
    k = P.get("carrure", 1)
    ventre = moyenne(h, e, 0.4)
    ze = 0.165 * k
    torse = ensemble(
        0.07,
        cone((*moyenne(h, e, 0.12), -0.06), (*moyenne(h, e, 0.12), 0.06), 0.119 * k, 0.119 * k),
        cone((ventre[0] - 0.02, ventre[1], -0.055), (ventre[0] - 0.02, ventre[1], 0.055), 0.115 * k, 0.115 * k),
        cone((*moyenne(h, e, 0.75), -0.085), (*moyenne(h, e, 0.75), 0.085), 0.115 * k, 0.115 * k),
        cone((e[0], e[1], -ze), (e[0], e[1], ze), 0.066 * k, 0.066 * k),
        cone((e[0] + 0.01, e[1], 0), (e[0] + 0.05, e[1] + 0.11, 0), 0.07, 0.056),
    )
    c, m = P["coude"], P["main"]
    ep = (e[0], e[1] - 0.005, ze + 0.01)
    bras = ensemble(0.035, cone(ep, c, 0.062 * k, 0.049 * k), cone(c, m, 0.05 * k, 0.034 * k))
    corps = ensemble(0.05, torse, bras, lambda q: bras(q * [1, 1, -1]))
    sculpte(M, haut, corps, (h[0] - 0.24, h[1] - 0.06, -0.48), (m[0] + 0.02, e[1] + 0.13, 0.48), 900, 0.014)
    # bassin et jambes
    for s, g in ((1, P["genou"]), (-1, P.get("genouG", P["genou"]))):
        v = P["cheville"] if s > 0 else P.get("chevilleG", P["cheville"])
        t = P["pied"] if s > 0 else P.get("piedG", P["pied"])
        mi = moyenne(g, v, 0.35)
        cuisse = cone((h[0] + 0.01, h[1] - 0.015, 0.085), g, 0.096 * k, 0.066 * k)
        mollet = ensemble(0.03, cone(g, mi, 0.064 * k, 0.06 * k), cone(mi, v, 0.06 * k, 0.042 * k))
        d = (lambda D: D) if s > 0 else (lambda D: (lambda q: D(q * [1, 1, -1])))
        bx = [min(h[0] - 0.16, g[0], v[0]) - 0.1, min(v[1], g[1]) - 0.08, -0.06], [max(g[0], v[0], h[0]) + 0.12, h[1] + 0.12, 0.4]
        bb = (bx if s > 0 else ([bx[0][0], bx[0][1], -0.4], [bx[1][0], bx[1][1], 0.06]))
        if P.get("short"):
            coupeS = lambda q: (np.array(g)[None] - q) @ ((np.array(g) - [h[0], h[1], 0.085]) / np.linalg.norm(np.array(g) - [h[0], h[1], 0.085])) * -1 + 0.13
            sculpte(M, bas, d(lambda q: np.maximum(ensemble(0.05, cuisse, cone((h[0], h[1] - 0.01, 0.0), (h[0], h[1] - 0.01, 0.07), 0.132 * k, 0.122 * k))(q) - 0.006, coupeS(q))), *bb, 230, 0.014)
            sculpte(M, "peau", d(ensemble(0.03, cuisse, mollet)), *bb, 330, 0.013)
        else:
            sculpte(M, bas, d(ensemble(0.05, cuisse, mollet, cone((h[0], h[1] - 0.01, 0.0), (h[0], h[1] - 0.01, 0.07), 0.134 * k, 0.124 * k))), *bb, 420, 0.014)
        v, t = np.array(v), np.array(t)
        talon = v + (t - v) * 0.0 + [-0.03, -0.045, 0]
        tige = 0.17 if not P.get("short") else 0.0
        f = ensemble(0.035, cone(talon, tuple(t), 0.042, 0.036), cone(tuple(v + [0, tige, 0]), tuple(v + [0, -0.03, 0]), 0.056 if tige else 0.04, 0.05 if tige else 0.043), cone(tuple((talon + t) / 2 + [0, 0.012, 0]), tuple(t), 0.048, 0.036))
        lo, hi = np.minimum(talon, np.minimum(t, v)) - 0.08, np.maximum(talon, np.maximum(t, v)) + [0.08, 0.08 + tige, 0.08]
        if s < 0:
            lo, hi = lo * [1, 1, -1], hi * [1, 1, -1]
            lo, hi = np.minimum(lo, hi), np.maximum(lo, hi)
        sculpte(M, chausse, d(f), lo, hi, 170, 0.012)
    # gants fermés sur les poignées
    m = np.array(m)
    poing = ensemble(0.02, oeuf(tuple(m + [0.01, 0.0, 0.0]), (0.045, 0.036, 0.05)), cone(tuple(m + [-0.05, 0.015, -0.004]), tuple(m), 0.038, 0.034), cone(tuple(m + [0.03, -0.012, -0.035]), tuple(m + [0.035, -0.014, 0.036]), 0.02, 0.019))
    sculpte(M, gant, poing, m - 0.11, m + 0.09, 120, 0.01, True)


# ── roues ──
def roue_moto(R, l, branches, disque, rayons=False):
    M = Maille()
    t = np.linspace(-1.15, 1.15, 9)
    rb = l / 2
    pneu = [(R - rb + rb * math.cos(a) * 1.0, rb * math.sin(a)) for a in t]
    rj = R - rb * 1.25
    revolution(M, "pneu", [(rj, -rb * 0.8)] + pneu + [(rj, rb * 0.8)], seg=34, seuil=1)
    revolution(M, "jantenoire", [(rj + 0.006, rb * 0.74), (rj - 0.012, rb * 0.72), (rj - 0.022, 0), (rj - 0.012, -rb * 0.72), (rj + 0.006, -rb * 0.74)], seg=32)
    revolution(M, "orange", [(rj + 0.003, rb * 0.76), (rj - 0.006, rb * 0.78), (rj - 0.013, rb * 0.72)], seg=32)
    for k in range(branches):
        for d in (-0.16, 0.16):
            q = 2 * math.pi * k / branches
            a, b = np.array([0.045 * math.cos(q), 0, 0.045 * math.sin(q)]), np.array([(rj - 0.012) * math.cos(q + d), 0, (rj - 0.012) * math.sin(q + d)])
            P = Maille()
            L = np.linalg.norm(b - a)
            boite(P, "jantenoire", (L, 0.03, 0.02), (0, 0, 0), biseau=0.006, seg=1, forme=lambda x, y, z: (x, y * (1.25 if x < 0 else 0.9), z))
            e = b - a
            M.fusionne(P, place(tuple((a + b) / 2), (0, -math.atan2(e[2], e[0]), 0)))
    cylindre(M, "acier", 0.05, 0.05, l * 0.9, (0, 0, 0), (math.pi / 2, 0, 0), 14)
    for y in (disque if isinstance(disque, tuple) else (disque,)):
        revolution(M, "acier", [(0.075, y - 0.003), (0.15, y - 0.003), (0.15, y + 0.003), (0.075, y + 0.003), (0.075, y - 0.003)], seg=30)
    return M


def roue_velo(R):
    M = Maille()
    rb = 0.019
    a = np.linspace(0, 2 * math.pi, 9)
    revolution(M, "pneu", [(R - rb + rb * math.cos(t), rb * math.sin(t)) for t in a], seg=40, seuil=2)
    revolution(M, "acier", [(R - 0.036, 0.012), (R - 0.052, 0.009), (R - 0.052, -0.009), (R - 0.036, -0.012), (R - 0.036, 0.012)], seg=40)
    for k in range(20):
        q, c = 2 * math.pi * k / 20, 1 if k % 2 else -1
        d = 0.35 * (1 if k % 4 < 2 else -1)
        tube(M, "acier", [(0.02 * math.cos(q + d), c * 0.028, 0.02 * math.sin(q + d)), ((R - 0.05) * math.cos(q), 0, (R - 0.05) * math.sin(q))], 0.0016, 3)
    cylindre(M, "acier", 0.02, 0.02, 0.075, (0, 0, 0), (math.pi / 2, 0, 0), 12)
    return M


def fiche(roues, buts, **k):
    return {"plaques": [], "decors": [], "cavalier": True, "buts": buts, "large": 0.44, "roues": [{"x": x, "y": r, "z": 0, "r": r, "dirige": x > 0, "objet": o} for x, r, o in roues], **k}


class Moto:
    """Routière à demi-carénage."""

    def construit(self):
        M = Maille()
        av, ar, R = 0.72, -0.73, 0.31
        # réservoir, selle, dosseret
        T = Maille()
        coque(T, "peinture", [(0.42, 0.93, 0, 0, 0), (0.4, 0.93, 0.07, 0.06, 0.08), (0.33, 0.92, 0.13, 0.115, 0.13, 2.3, 2.6), (0.2, 0.9, 0.165, 0.15, 0.15, 2.3, 2.6), (0.04, 0.87, 0.16, 0.135, 0.14, 2.2, 2.6), (-0.1, 0.83, 0.105, 0.075, 0.1, 2.1, 2.4), (-0.17, 0.81, 0.07, 0.03, 0.06), (-0.18, 0.81, 0, 0, 0)], 44, 0.025)
        T.peint(cote([(0.36, 0.78), (0.3, 0.86), (0.02, 0.83), (-0.12, 0.76)], 0.02, 0.05), "noirmat")
        M.fusionne(T)
        cylindre(M, "acier", 0.032, 0.032, 0.012, (0.13, 0, 1.045), (0, 0.1, 0), 14)
        coque(M, "cuir", [(-0.1, 0.83, 0, 0, 0), (-0.12, 0.83, 0.07, 0.025, 0.05), (-0.25, 0.815, 0.12, 0.035, 0.06, 2.8, 2.4), (-0.42, 0.83, 0.14, 0.04, 0.06, 2.8, 2.4), (-0.5, 0.86, 0.13, 0.05, 0.06, 2.8, 2.4), (-0.7, 0.9, 0.1, 0.04, 0.05, 2.6, 2.4), (-0.79, 0.915, 0.05, 0.02, 0.03), (-0.8, 0.915, 0, 0, 0)], 32, 0.035)
        coque(M, "peinture", [(-0.2, 0.73, 0, 0, 0), (-0.22, 0.73, 0.05, 0.04, 0.04), (-0.4, 0.765, 0.125, 0.055, 0.05, 2.4, 2.4), (-0.62, 0.84, 0.125, 0.05, 0.05, 2.4, 2.4), (-0.84, 0.9, 0.075, 0.035, 0.035, 2.3, 2.3), (-0.95, 0.925, 0.03, 0.015, 0.02), (-0.96, 0.925, 0, 0, 0)], 32, 0.04)
        # demi-carénage : tête de fourche et flancs
        C = Maille()
        coque(C, "peinture", [(0.93, 0.9, 0, 0, 0), (0.92, 0.9, 0.05, 0.045, 0.05), (0.86, 0.9, 0.125, 0.1, 0.11, 2.3, 2.4), (0.74, 0.91, 0.195, 0.16, 0.18, 2.4, 2.6), (0.6, 0.91, 0.225, 0.17, 0.24, 2.4, 3), (0.46, 0.88, 0.225, 0.13, 0.27, 2.4, 3), (0.34, 0.83, 0.2, 0.06, 0.24, 2.4, 3), (0.3, 0.82, 0.17, 0.02, 0.2, 2.4, 3)], 56, 0.025)
        C.ote(C.coupe(np.maximum(C.V[:, 0] - 0.34, -1)))
        z = C.peint(lambda V: np.maximum(np.maximum(np.hypot((V[:, 2] - 0.9 - 0.25 * (np.abs(V[:, 1]) - 0.06)) / 0.045, (np.abs(V[:, 1]) - 0.065) / 0.055) - 1, 0.75 - V[:, 0]) * 0.05, 0.75 - V[:, 0]), "phare")
        C.enfonce(z, 0.006, "noir")
        C.peint(cote([(0.56, 0.62), (0.52, 0.78), (0.4, 0.8), (0.4, 0.62)], 0.03, 0.1), "noirmat", ["peinture"])
        C.peint(cote([(0.9, 0.82), (0.55, 0.96), (0.3, 0.92), (0.3, 0.9), (0.55, 0.93), (0.88, 0.8)], 0.002, 0.03), "blanc", ["peinture"])
        M.fusionne(C)
        B = Maille()
        coque(B, "verre", [(0.86, 0.96, 0.05, 0.02, 0.02), (0.78, 0.98, 0.14, 0.09, 0.05), (0.66, 1.0, 0.18, 0.17, 0.05), (0.52, 1.03, 0.18, 0.21, 0.05), (0.44, 1.05, 0.17, 0.215, 0.05)], 36, 0.03)
        B.ote(B.coupe(B.V[:, 2] - 1.03 + (0.66 - B.V[:, 0]) * 0.0))
        M.fusionne(B)
        # moteur, cadre, bras oscillant
        boite(M, "gris", (0.36, 0.3, 0.26), (0.06, 0, 0.44), biseau=0.05, seg=2)
        for s in (1, -1):
            cylindre(M, "acier", 0.1, 0.09, 0.05, (-0.02 if s > 0 else 0.1, s * 0.165, 0.42), (math.pi / 2, 0, 0), 20)
            tube(M, "acier", [(0.46, s * 0.07, 0.9), (0.2, s * 0.15, 0.72), (-0.16, s * 0.14, 0.62), (-0.2, s * 0.13, 0.4)], 0.024, 7)
            tube(M, "gris", [(-0.18, s * 0.11, 0.42), (-0.45, s * 0.12, 0.36), (ar, s * 0.115, R)], 0.03, 8)
            # fourche, garde-boue, étrier
            tube(M, "jaune", [(0.5, s * 0.105, 0.98), (0.62, s * 0.105, 0.62)], 0.026, 9)
            tube(M, "gris", [(0.6, s * 0.105, 0.66), (av, s * 0.105, R)], 0.033, 9)
            boite(M, "etrier", (0.05, 0.035, 0.11), (av - 0.12, s * 0.075, R + 0.03), (0, 0.4, 0), 0.01, 1)
            # guidon, levier, rétroviseur
            tube(M, "noirmat", [(0.5, s * 0.06, 1.02), (0.46, s * 0.2, 1.045), (0.39, s * 0.37, 1.03)], 0.015, 7)
            tube(M, "noirmat", [(0.425, s * 0.27, 1.04), (0.385, s * 0.385, 1.03)], 0.021, 8)
            tube(M, "acier", [(0.45, s * 0.25, 1.035), (0.445, s * 0.32, 1.025), (0.415, s * 0.39, 1.02)], 0.006, 5)
            tube(M, "noir", [(0.62, s * 0.2, 1.0), (0.58, s * 0.3, 1.1), (0.56, s * 0.345, 1.14)], 0.009, 5)
            souple(M, "noir", (0.06, 0.15, 0.09), (0.56, s * 0.375, 1.165), (0, 0, s * 0.15), niveau=2)
            boite(M, "miroir", (0.004, 0.115, 0.062), (0.529, s * 0.37, 1.165), (0, 0, s * 0.15), 0.002, 1)
            boule(M, "lueurcligD" if s > 0 else "lueurcligG", 0.026, (0.72, s * 0.23, 0.86), (1.5, 1.2, 0.8), u=10, v=6)
            boule(M, "lueurcligD" if s > 0 else "lueurcligG", 0.024, (-0.86, s * 0.14, 0.8), (1.4, 1.2, 0.8), u=10, v=6)
            tube(M, "noir", [(-0.84, s * 0.03, 0.82), (-0.86, s * 0.12, 0.8)], 0.008, 5)
            # repose-pied
            tube(M, "noirmat", [(-0.16, s * 0.13, 0.4), (-0.15, s * 0.28, 0.385)], 0.013, 6)
        for z in np.linspace(0.6, 0.72, 5):  # ailettes du cylindre
            boite(M, "acier", (0.25, 0.27, 0.012), (0.1, 0, z), (0, -0.25, 0), 0.003, 1)
        boite(M, "noirmat", (0.5, 0.2, 0.2), (-0.32, 0, 0.62), biseau=0.05, seg=1)
        # échappement
        tube(M, "acier", [(0.24, 0.09, 0.62), (0.34, 0.1, 0.45), (0.27, 0.12, 0.29), (0.0, 0.14, 0.24), (-0.24, 0.17, 0.27), (-0.4, 0.2, 0.34)], 0.025, 8)
        P = [(-0.36, 0.2, 0.32), (-0.44, 0.205, 0.36), (-0.75, 0.22, 0.52), (-0.8, 0.222, 0.545)]
        tube(M, "chrome", P, [0.035, 0.058, 0.062, 0.05], 14)
        cylindre(M, "noir", 0.034, 0.034, 0.02, (-0.806, 0.222, 0.548), (0, -math.pi / 2 + 0.47, 0), 14)
        # garde-boue, feu, plaque, instruments
        for x, a0, a1, r in ((av, 0.5, 2.5, R + 0.035), (ar, 1.0, 2.75, R + 0.05)):
            A = np.linspace(a0, a1, 14)
            G = Maille()
            L = np.array([[(x + (r - 0.03 * abs(b) ** 2) * math.cos(t), b * 0.075, R + (r - 0.03 * abs(b) ** 2) * math.sin(t)) for b in np.linspace(-1, 1, 7)] for t in A])
            from vehicules_formes import grille

            grille(G, "peinture" if x > 0 else "noirmat", L, False, np.array([[(x, 0, R)]]))
            H = Maille()
            H.ajoute(G.V - G.N * 0.006, -G.N, G.F[:, ::-1], "noirmat")
            M.fusionne(G)
            M.fusionne(H)
        boite(M, "lueurstop", (0.03, 0.12, 0.035), (-0.945, 0, 0.9), (0, 0.3, 0), 0.01, 2)
        boite(M, "noirmat", (0.05, 0.05, 0.2), (-0.9, 0, 0.78), (0, 0.35, 0), 0.01, 1)
        boite(M, "noirmat", (0.01, 0.22, 0.14), (-0.95, 0, 0.7), (0, 0.25, 0), 0.004, 1)
        boite(M, "noir", (0.05, 0.2, 0.1), (0.58, 0, 1.0), (0, -0.5, 0), 0.02, 2)
        D = Maille()
        pilote(
            D,
            {"hanche": (-0.3, 0.955), "epaule": (0.0, 1.395), "coude": (0.15, 1.13, 0.31), "main": (0.4, 1.045, 0.325), "genou": (0.12, 0.83, 0.225), "cheville": (-0.2, 0.49, 0.225), "pied": (-0.03, 0.42, 0.235)},
            ("veste", "jean", "gant", "gant"),
        )
        bande(D, lambda V: V[:, 2] - 0.3 * V[:, 0], 1.21, 1.27, "veste2", ["veste"])
        casque(D, (0.115, 1.585), -0.12)
        M.fusionne(D)
        f = fiche([(av, R, "roue"), (ar, R, "roue2")], {"caisse": 9000, "roue": 620, "leger": 800})
        f["plaques"] = [{"x": -0.957, "y": 0.7, "z": 0, "sens": -1, "inc": 0.25, "l": 0.2, "h": 0.125}]
        return {"caisse": M, "roue": roue_moto(R, 0.12, 5, (0.05, -0.05)), "roue2": roue_moto(R, 0.17, 5, 0.075)}, f


class Velo:
    """Vélo de ville sportif, cycliste casqué."""

    def construit(self):
        M = Maille()
        av, ar, R = 0.52, -0.53, 0.34
        pe, se, dh, db = (0.0, 0, 0.3), (-0.17, 0, 0.84), (0.335, 0, 0.86), (0.375, 0, 0.72)
        for a, b, r in ((pe, se, 0.017), ((-0.155, 0, 0.8), dh, 0.017), (pe, db, 0.023), (dh, db, 0.022)):
            tube(M, "peinture", [a, tuple((np.array(a) + b) / 2), b], r, 10)
        cylindre(M, "acier", 0.026, 0.026, 0.09, pe, (math.pi / 2, 0, 0), 14)
        for s in (1, -1):
            tube(M, "peinture", [(-0.155, s * 0.012, 0.79), (-0.35, s * 0.05, 0.56), (ar, s * 0.055, R)], 0.009, 7)
            tube(M, "peinture", [(-0.02, s * 0.03, 0.3), (-0.3, s * 0.05, 0.325), (ar, s * 0.055, R)], 0.0105, 7)
            tube(M, "peinture", [(0.378, s * 0.03, 0.705), (0.42, s * 0.05, 0.6), (0.47, s * 0.052, 0.45), (av, s * 0.05, R)], 0.013, 8)
            tube(M, "noirmat", [(0.345, 0, 0.98), (0.36, s * 0.12, 0.985), (0.34, s * 0.28, 0.995)], 0.012, 7)
            tube(M, "cuir", [(0.352, s * 0.18, 0.99), (0.336, s * 0.3, 0.996)], 0.017, 8)
            tube(M, "acier", [(0.375, s * 0.17, 0.975), (0.38, s * 0.24, 0.965)], 0.005, 5)
            # manivelle et pédale
            c = np.array([0.0, s * 0.075, 0.3])
            q = c + np.array([0.085, 0, -0.145]) * s
            tube(M, "acier", [tuple(c), tuple((c + q) / 2), tuple(q)], 0.011, 6)
            boite(M, "noirmat", (0.09, 0.085, 0.02), tuple(q + [0, s * 0.055, 0]), biseau=0.006, seg=1)
        cylindre(M, "peinture", 0.024, 0.024, 0.15, (0.352, 0, 0.8), (0, -0.28, 0), 14)
        tube(M, "noirmat", [(0.33, 0, 0.88), (0.325, 0, 0.95), (0.345, 0, 0.98)], 0.016, 8)
        tube(M, "acier", [(-0.172, 0, 0.84), (-0.2, 0, 0.93)], 0.0135, 8)
        coque(M, "cuir", [(-0.03, 0.955, 0, 0, 0), (-0.05, 0.955, 0.022, 0.014, 0.02), (-0.16, 0.955, 0.04, 0.02, 0.03), (-0.25, 0.965, 0.075, 0.022, 0.03), (-0.31, 0.97, 0.065, 0.018, 0.025), (-0.325, 0.97, 0, 0, 0)], 24, 0.02)
        # transmission
        revolution(M, "acier", [(0.03, 0.05), (0.088, 0.05), (0.092, 0.053), (0.088, 0.056), (0.03, 0.056)], place((0, 0, 0.3)), 28)
        cylindre(M, "acier", 0.045, 0.03, 0.03, (ar, 0.045, R), (math.pi / 2, 0, 0), 16)
        for z, w in ((0.09, 0.044), (-0.09, -0.044)):
            tube(M, "noirmat", [(0, 0.053, 0.3 + z), (ar, 0.05, R + w)], 0.005, 4)
        # garde-boue, éclairage
        from vehicules_formes import grille

        for x, a0, a1 in ((av, 0.75, 2.6), (ar, 0.45, 2.9)):
            L = np.array([[(x + (R + 0.025 - 0.012 * abs(b) ** 2) * math.cos(t), b * 0.028, R + (R + 0.025 - 0.012 * abs(b) ** 2) * math.sin(t)) for b in np.linspace(-1, 1, 5)] for t in np.linspace(a0, a1, 16)])
            G = Maille()
            grille(G, "noirmat", L, False, np.array([[(x, 0, R)]]))
            G.ajoute(G.V - G.N * 0.003, -G.N, G.F[:, ::-1], "noirmat")
            M.fusionne(G)
        boule(M, "phare", 0.03, (0.42, 0, 0.9), (0.8, 1, 1), u=12, v=8)
        boite(M, "lueurstop", (0.02, 0.045, 0.035), (-0.265, 0, 0.8), biseau=0.006, seg=1)
        D = Maille()
        g = {"genou": (0.13, 0.56 + 0.06, 0.105), "cheville": (0.03, 0.225, 0.115), "pied": (0.15, 0.165, 0.125), "genouG": (0.2, 0.82, 0.11), "chevilleG": (-0.12, 0.53, 0.115), "piedG": (-0.01, 0.46, 0.125)}
        pilote(D, {"hanche": (-0.19, 1.02), "epaule": (0.1, 1.44), "coude": (0.22, 1.18, 0.265), "main": (0.335, 1.03, 0.25), "short": True, "carrure": 0.9, **g}, ("veste2", "veste", "casque", "gant"))
        bande(D, lambda V: V[:, 2] - 0.35 * V[:, 0], 1.185, 1.255, "casque", ["veste2"])
        casque(D, (0.185, 1.635), 0.05, True)
        M.fusionne(D)
        return {"caisse": M, "roue": roue_velo(R)}, fiche([(av, R, "roue"), (ar, R, "roue")], {"caisse": 8400, "roue": 900, "leger": 800})
