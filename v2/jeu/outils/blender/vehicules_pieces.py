"""Pièces communes des véhicules : roues, sièges, conducteur, plaque, feux en volume."""
import math

import numpy as np

from vehicules_outils import Maille, boite, boule, cylindre, lisse, place, revolution, souple, tube


def roue(R=0.325, l=0.205, rj=0.228, branches=5, deux_tons=True, camion=False):
    """Roue vue de l'extérieur vers +y. Pneu à épaules rondes, jante à branches doubles creusées, disque et moyeu."""
    M = Maille()
    a = l / 2
    # profil du pneu, de l'intérieur vers l'extérieur : flanc, épaule ronde, bande de roulement, flanc bombé, talon
    p = [(rj + 0.02, -a * 0.98), (R - 0.018, -a * 0.98), (R, -a * 0.7), (R, a * 0.7), (R - 0.018, a * 0.98), ((rj + R) / 2 + 0.01, a * 1.06), (rj - 0.002, a * 0.86)]
    revolution(M, "pneu", p, seg=32)
    # tonneau de jante et lèvre
    revolution(M, "jante", [(rj + 0.004, a * 0.86), (rj - 0.004, a * 0.93), (rj - 0.016, a * 0.88), (rj - 0.022, a * 0.7)], seg=36)
    revolution(M, "jantenoire", [(rj - 0.022, a * 0.7), (rj - 0.034, a * 0.1), (rj - 0.05, -a * 0.6), (0.02, -a * 0.62)], seg=30)
    cylindre(M, "acier", rj * 0.68, rj * 0.68, 0.022, (0, -a * 0.12, 0), (math.pi / 2, 0, 0), 28)
    if camion:
        revolution(M, "jante", [(rj - 0.02, a * 0.72), (rj * 0.8, a * 0.42), (rj * 0.5, a * 0.42), (rj * 0.44, a * 0.95), (0.02, a * 1.0)], seg=30)
        for k in range(10):
            q = k * math.pi / 5
            cylindre(M, "acier", 0.014, 0.014, 0.03, (rj * 0.62 * math.cos(q), a * 0.5, rj * 0.62 * math.sin(q)), (math.pi / 2, 0, 0), 6)
        return M
    boite(M, "etrier", (0.05, 0.05, 0.13), (-rj * 0.6, -a * 0.12, 0.02), (0, 0.1, 0), 0.012, 1)
    # branches : deux bras en V par branche, face claire et flancs sombres
    for k in range(branches):
        q = 2 * math.pi * k / branches + 0.3
        for s in (-1, 1):
            _bras(M, rj, a, q, s, deux_tons)
    revolution(M, "jante", [(rj * 0.25, a * 0.42), (rj * 0.24, a * 0.6), (rj * 0.17, a * 0.68), (rj * 0.15, a * 0.66)], seg=20)
    revolution(M, "noir", [(rj * 0.155, a * 0.66), (rj * 0.13, a * 0.72), (0.003, a * 0.74)], seg=16)
    for k in range(5):
        q = 2 * math.pi * k / 5
        cylindre(M, "acier", 0.009, 0.009, 0.02, (rj * 0.31 * math.cos(q), a * 0.5, rj * 0.31 * math.sin(q)), (math.pi / 2, 0, 0), 6)
    return M


def _bras(M, rj, a, q, s, deux_tons):
    """Un bras de jante : quatre sections de moyeu à couronne, dessus plat et flancs fuyants."""
    T = np.linspace(0, 1, 5)
    V, F, m = [], [], []
    for t in T:
        r = rj * (0.2 + 0.77 * t)
        dec = s * (0.028 + 0.036 * t)
        l = 0.019 - 0.004 * t
        y = a * (0.62 + 0.2 * math.sin(t * math.pi * 0.62))
        for u, h in ((-l * 1.5, y - 0.032), (-l, y), (l, y), (l * 1.5, y - 0.032)):
            V.append((r, h, dec + u))
    V = np.array(V)
    c, si = math.cos(q), math.sin(q)
    V = np.stack([V[:, 0] * c - V[:, 2] * si, V[:, 1], V[:, 0] * si + V[:, 2] * c], 1)
    for i in range(len(T) - 1):
        for j in range(3):
            A = [i * 4 + j, i * 4 + j + 1, i * 4 + 5 + j, i * 4 + 4 + j]
            F.append(A)
            m.append(j == 1)
    for face in (True, False):
        P, N, G = [], [], []
        for A, dessus in zip(F, m):
            if dessus != face:
                continue
            p = V[A]
            n = np.cross(p[1] - p[0], p[3] - p[0])
            n /= np.linalg.norm(n)
            sens = n[1] if face else n @ (p.mean(0) - V[[A[0] // 4 * 4, A[0] // 4 * 4 + 3]].mean(0))
            k = len(P)
            P += list(p)
            N += [n if sens > 0 else -n] * 4
            G += [[k, k + 1, k + 2], [k, k + 2, k + 3]] if sens > 0 else [[k, k + 2, k + 1], [k, k + 3, k + 2]]
        M.ajoute(np.array(P), np.array(N), np.array(G), "jante" if face or not deux_tons else "jantenoire")


def pose_roues(objets, fiche, plan):
    """plan : [(x, demi-voie, rayon, clé, dirige)]. Les roues sont écrites une fois et posées par le jeu."""
    fiche["roues"] = []
    for x, y, r, cle, dirige in plan:
        for s in (-1, 1):
            fiche["roues"].append({"x": x, "y": r, "z": s * y, "r": r, "dirige": dirige, "objet": cle})


def siege(M, x, y, z, l=0.5, dossier=0.62, inc=0.22, appui=True):
    """Assise, dossier et appuie-tête rembourrés."""
    souple(M, "siege", (0.5, l, 0.17), (x, y, z), forme=lambda a, b, c: (a, b, c + 0.25 * (1 - b * b) * -0.4))
    souple(M, "siege", (0.17, l * 0.96, dossier), (x - 0.27, y, z + dossier * 0.5), (0, -inc, 0), forme=lambda a, b, c: (a, b * (1 - 0.14 * max(0, c)), c))
    if appui:
        boite(M, "siege", (0.09, 0.25, 0.17), (x - 0.36 - inc * 0.2, y, z + dossier + 0.12), (0, -inc * 0.7, 0), 0.035, 2)


def conducteur(M, x, y, z, volant, habit="habit", couvre=None):
    """Personnage assis : buste, tête, cheveux, bras tendus vers le volant (x, y, z du centre)."""
    souple(M, habit, (0.27, 0.44, 0.56), (x - 0.03, y, z + 0.33), (0, -0.14, 0), forme=lambda a, b, c: (a * (1 - 0.2 * abs(b)), b * (0.86 + 0.14 * c), c))
    cylindre(M, "peau", 0.055, 0.05, 0.12, (x + 0.0, y, z + 0.64), seg=10)
    boule(M, "peau", 0.112, (x + 0.02, y, z + 0.77), (1.0, 0.86, 1.18), u=18, v=12)
    boule(M, "cheveux" if not couvre else couvre, 0.12, (x - 0.012, y, z + 0.8), (1.03, 0.92, 1.08), (0, -0.35, 0), u=16, v=10)
    boule(M, "peau", 0.02, (x + 0.13, y, z + 0.76), u=8, v=6)
    if couvre:
        boite(M, couvre, (0.13, 0.15, 0.014), (x + 0.15, y, z + 0.845), (0, 0.12, 0), 0.006, 1)
    for s in (-1, 1):
        a, c = np.array([x, y + s * 0.2, z + 0.52]), np.array([volant[0] - 0.02, volant[1] + s * 0.15, volant[2] + 0.02])
        m = (a + c) / 2 + np.array([-0.02, s * 0.05, -0.12])
        t = np.linspace(0, 1, 7)[:, None]
        tube(M, habit, (1 - t) ** 2 * a + 2 * t * (1 - t) * m + t * t * c, np.linspace(0.055, 0.038, 7), 8)
        boule(M, "peau", 0.045, c, (1.1, 0.8, 1), u=8, v=6)


def volant(M, x, y, z, r=0.175, inc=0.42):
    a = np.linspace(0, 2 * np.pi, 21)
    P = np.stack([np.zeros(21), r * np.cos(a), r * np.sin(a)], 1)
    c, s = math.cos(inc), math.sin(inc)
    P = np.stack([P[:, 2] * s, P[:, 1], P[:, 2] * c], 1) + (x, y, z)
    tube(M, "interieur", P, 0.016, 7)
    boite(M, "interieur", (0.05, r * 1.8, 0.07), (x + 0.01, y, z), (0, inc, 0), 0.02, 1)


def plaque(M, x, z, sens, inc=0.0):
    """Support noir ; la plaque elle-même (texture) est posée par le jeu d'après la fiche."""
    boite(M, "noirmat", (0.014, 0.535, 0.122), (x, 0, z), (0, inc, 0), 0.005, 1)
    return {"x": x + sens * 0.0085, "y": z, "z": 0, "sens": sens, "inc": inc}


def extrait(M, f, nom):
    """Copie de la peau de la caisse dans une zone : sert aux cabochons et aux fonds d'optique."""
    C = Maille()
    C.V, C.N, C.F, C.M, C.mats = M.V.copy(), M.N.copy(), M.F.copy(), np.zeros(len(M.F), int), [nom]
    z = C.coupe(f(C.V))
    C.ote(~z)
    return C


def optique(M, peau, f, fond, vitre, prof=0.035, saillie=0.004, lueurs=()):
    """Feu en volume : fond sombre en retrait, barrettes lumineuses en relief dedans, cabochon transparent devant.
    lueurs : [(zone, matière, retrait)]. `peau` : caisse avant découpe ; la zone est ôtée de M."""
    z = M.coupe(f(M.V))
    M.ote(z)
    F = extrait(peau, f, fond)
    F.enfonce(np.ones(len(F.F), bool), prof, fond)
    M.fusionne(F)
    for zone, nom, retrait in lueurs:
        L = extrait(peau, zone, nom)
        if not len(L.F):
            continue
        L.V = L.V - L.N * (prof - 0.004)
        L.enfonce(np.ones(len(L.F), bool), -(prof - 0.004 - retrait), nom)
        M.fusionne(L)
    C = extrait(peau, f, vitre)
    C.enfonce(np.ones(len(C.F), bool), -saillie, vitre)
    M.fusionne(C)


def passages(M, axes, R, demi, prof=0.34, mat="noirmat"):
    """Intérieur des passages de roue : voûte et fond."""
    for x, zr in axes:
        for s in (-1, 1):
            a = np.linspace(-0.35, math.pi + 0.35, 15)
            V, F = [], []
            for t in a:
                for y in (demi, demi - prof):
                    V.append((x + R * math.cos(t), s * y, max(0.1, zr + R * math.sin(t))))
            n = len(V)
            V.append((x, s * (demi - prof), zr))
            for i in range(len(a) - 1):
                q = [2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2]
                F += [[q[0], q[1], q[2]], [q[0], q[2], q[3]], [2 * i + 1, n, 2 * i + 3]]
            V, F = np.array(V), np.array(F)
            N = np.array([(x - v[0], 0, zr - v[2]) for v in V]) + (0, s * 0.02, 0)
            N /= np.linalg.norm(N, axis=1, keepdims=True)
            P = V[F]
            c = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0])
            F[(c * N[F].mean(1)).sum(1) < 0] = F[(c * N[F].mean(1)).sum(1) < 0][:, ::-1]
            M.ajoute(V, N, F, mat)


def doublure(rangs, toit, carrosserie, ouvertures, retrait=0.03):
    """Intérieur de la caisse (portes, montants, pavillon) : la même forme, plus grossière, retournée et percée des vitres."""
    V, N, F = carrosserie(rangs, toit, 2)
    M = Maille()
    M.ajoute(V - N * retrait, N, F, "interieur")
    for f in ouvertures:
        M.ote(M.coupe(f(M.V + M.N * retrait)))
    M.F = M.F[:, ::-1]
    M.N = -M.N
    return M
