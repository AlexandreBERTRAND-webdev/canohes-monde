"""Silhouettes des piétons : corps sculptés par distances signées, allégés par Blender, écrits dans public/vehicules/pietons.bin.
/home/alex/projets/canohes-v2-wt/outils-blender/bin/python vehicules_pietons.py [sortie.bin]
Repère du jeu : x devant, y haut, z à droite, pieds à y = 0, 1,72 m. Chaque pièce porte une zone de couleur et un membre (lus par conduite/silhouettes.js).
Quatre modèles : pantalon et jupe, chacun de près (environ 1 200 triangles) et de loin (environ 300).
Les accessoires (sac à dos, casquette, sac à main, cheveux longs) sont dans tous les modèles ; le nuanceur replie sur un point ceux que la personne n'a pas.
Fichier : entête « PIET », nombre de modèles, puis par modèle (sommets, indices), positions en 1/16000 m, normales, zones et membres, triangles."""
import struct
import sys
from pathlib import Path

import bpy  # doit rester avant bmesh
import bmesh
import numpy as np

PEAU, HAUT, BAS, CHEVEUX, CHAUSSURE, AVANT_BRAS, MOLLET, SAC_A_DOS, CASQUETTE, SAC_A_MAIN, CHEVEUX_LONGS = range(11)
TRONC, JAMBE_G, JAMBE_D, BRAS_G, BRAS_D, JUPE = range(6)
MAILLE = 0.009


# ── distances ──
def long(v):
    return np.sqrt((v**2).sum(-1))


def cone(a, b, ra, rb):
    """Capsule dont le rayon passe de ra à rb."""
    a, b = np.array(a, float), np.array(b, float)

    def d(p):
        u = np.clip(((p - a) @ (b - a)) / ((b - a) @ (b - a)), 0, 1)
        return long(p - a - u[..., None] * (b - a)) - (ra + (rb - ra) * u)

    return d


def oeuf(c, r):
    c, r = np.array(c, float), np.array(r, float)

    def d(p):
        q = (p - c) / r
        k = long(q)
        return k * (k - 1) / np.maximum(long(q / r), 1e-6)

    return d


def boite(c, r, k):
    """Boîte aux arêtes arrondies de rayon k."""
    c, r = np.array(c, float), np.array(r, float) - k

    def d(p):
        q = np.abs(p - c) - r
        return long(np.maximum(q, 0)) + np.minimum(q.max(-1), 0) - k

    return d


def colonne(profil):
    """Volume debout à section ovale : liste de (hauteur, avancée, demi-profondeur, demi-largeur)."""
    T = np.array(sorted(profil), float)

    def d(p):
        y = np.clip(p[..., 1], T[0, 0], T[-1, 0])
        c, a, b = (np.interp(y, T[:, 0], T[:, k]) for k in (1, 2, 3))
        x, z = (p[..., 0] - c) / a, p[..., 2] / b
        k = np.sqrt(x**2 + z**2)
        cote = k * (k - 1) / np.maximum(np.sqrt((x / a) ** 2 + (z / b) ** 2), 1e-6)
        haut = np.maximum(T[0, 0] - p[..., 1], p[..., 1] - T[-1, 0])
        return uni(cote, haut, -0.012)

    return d


def uni(a, b, k):
    """Union adoucie (k > 0) ou intersection adoucie (k < 0)."""
    if k < 0:
        return -uni(-a, -b, -k)
    h = np.maximum(k - np.abs(a - b), 0) / k
    return np.minimum(a, b) - h * h * k / 4


def ensemble(k, *D):
    def d(p):
        r = D[0](p)
        for f in D[1:]:
            r = uni(r, f(p), k)
        return r

    return d


def coupe(D, plan, k=0.01):
    return lambda p: uni(D(p), plan(p), -k)


# ── surface : filet posé sur les cases traversées, puis recalé sur la distance nulle ──
def filet(D, bas, haut, pas=MAILLE):
    axes = [np.arange(b - 2 * pas, h + 2 * pas, pas) for b, h in zip(bas, haut)]
    G = np.stack(np.meshgrid(*axes, indexing="ij"), -1)
    dedans = D(G) < 0
    n = dedans[:-1, :-1, :-1].astype(int)
    for c in range(1, 8):
        i, j, k = c >> 2, c >> 1 & 1, c & 1
        n = n + dedans[i : dedans.shape[0] - 1 + i, j : dedans.shape[1] - 1 + j, k : dedans.shape[2] - 1 + k]
    pris = (n > 0) & (n < 8)
    num = np.full(pris.shape, -1)
    num[pris] = np.arange(pris.sum())
    S = np.stack([axes[a][q] + pas / 2 for a, q in enumerate(np.nonzero(pris))], -1)
    F = []
    for a in range(3):
        b, c = (a + 1) % 3, (a + 2) % 3
        x = np.moveaxis(dedans, (a, b, c), (0, 1, 2))
        m = np.moveaxis(num, (a, b, c), (0, 1, 2))
        i, j, k = np.nonzero(x[:-1, 1:-1, 1:-1] != x[1:, 1:-1, 1:-1])
        q = np.stack([m[i, j, k], m[i, j + 1, k], m[i, j + 1, k + 1], m[i, j, k + 1]], -1)
        sens = x[:-1, 1:-1, 1:-1][i, j, k]
        q[~sens] = q[~sens][:, ::-1]
        F.append(q)
    for _ in range(6):
        S = S - D(S)[:, None] * pente(D, S)
    return S, np.concatenate(F)


def pente(D, p, e=0.002):
    g = np.stack([D(p + v) - D(p - v) for v in np.eye(3) * e], -1)
    return g / np.maximum(long(g), 1e-9)[:, None]


def allege(S, F, but):
    me = bpy.data.meshes.new("piece")
    me.from_pydata(S.tolist(), [], F.tolist())
    o = bpy.data.objects.new("piece", me)
    bpy.context.collection.objects.link(o)
    tri = o.modifiers.new("t", "TRIANGULATE")
    m = o.modifiers.new("d", "DECIMATE")
    m.ratio = min(1, but / (2 * len(F)))
    r = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    b = bmesh.new()
    b.from_mesh(r)
    bmesh.ops.triangulate(b, faces=b.faces)
    b.verts.index_update()
    P = np.array([v.co for v in b.verts])
    T = np.array([[v.index for v in f.verts] for f in b.faces])
    b.free()
    bpy.data.objects.remove(o)
    return P, T


class Corps:
    def __init__(self, k=1.0, filets=None):
        """k : part des triangles gardée. filets : surfaces fines déjà calculées pour la version de près."""
        self.k, self.filets, self.rang = k, filets if filets is not None else [], 0
        self.P, self.N, self.Z, self.M, self.T, self.n = [], [], [], [], [], 0

    def pose(self, D, bas, haut, but, zone, membre, double=False, cache=None):
        """Ajoute une pièce. double : aussi son reflet à gauche (membre - 1). cache : distance du volume qui la recouvre."""
        if self.rang == len(self.filets):
            self.filets.append(filet(D, bas, haut))
        P, T = allege(*self.filets[self.rang], max(8, but * self.k))
        self.rang += 1
        if cache is not None:
            T = T[(cache(P)[T] > -0.006).any(1)]
            garde = np.unique(T)
            T = np.searchsorted(garde, T)
            P = P[garde]
        for s in (1, -1) if double else (1,):
            e = np.array([1, 1, s])
            self.P.append(P * e)
            self.N.append(pente(D, P) * e)
            self.Z.append(np.full(len(P), zone))
            self.M.append(np.full(len(P), membre - (s < 0)))
            self.T.append((T if s > 0 else T[:, ::-1]) + self.n)
            self.n += len(P)

    def ecris(self):
        P, N, Z, M, T = (np.concatenate(v) for v in (self.P, self.N, self.Z, self.M, self.T))
        # le sens des triangles suit les normales
        g = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]])
        inv = (g * N[T].mean(1)).sum(1) < 0
        T[inv] = T[inv][:, ::-1]
        print("  ", len(P), "sommets", len(T), "triangles")
        octets = lambda a, t: np.round(a).astype(t).tobytes()
        zm = np.stack([Z, M], -1)
        n4 = np.concatenate([N * 127, np.zeros((len(N), 1))], -1)
        p4 = np.concatenate([P * 16000, np.zeros((len(P), 1))], -1)
        return struct.pack("<II", len(P), T.size) + octets(p4, "<i2") + octets(n4, "i1") + octets(zm, "u1") + octets(T.reshape(-1), "<u2") + b"\0" * ((-len(zm) * 2 - T.size * 2) % 4)


# ── le modèle ──
def corps(femme, k=1.0, filets=None):
    c = Corps(k, filets)
    loin = k < 0.5
    crane = oeuf((-0.012, 1.622, 0), (0.098, 0.1, 0.077))
    tete = ensemble(
        0.035,
        crane,
        oeuf((0.026, 1.553, 0), (0.066, 0.068, 0.054)),
        cone((-0.028, 1.4, 0), (-0.012, 1.54, 0), 0.052 - 0.008 * femme, 0.05 - 0.006 * femme),
    )
    visage = ensemble(0.012, tete, cone((0.088, 1.603, 0), (0.104, 1.578, 0), 0.008, 0.012), oeuf((-0.008, 1.592, 0.078), (0.018, 0.029, 0.01)), oeuf((-0.008, 1.592, -0.078), (0.018, 0.029, 0.01)))
    # cheveux : coque autour du crâne, dégagée du visage
    front = lambda p: -(p[..., 1] - 1.632 - 0.95 * (p[..., 0] - 0.028) - 0.25 * np.abs(p[..., 2])) / 1.4
    coque = lambda p: crane(p) - 0.015 - 0.006 * np.sin(p[..., 2] * 55 + p[..., 0] * 30)
    cheveux = coupe(coque, front)
    if femme:
        cheveux = ensemble(0.03, cheveux, oeuf((-0.066, 1.52, 0), (0.05, 0.13, 0.082)))
    c.pose(visage, (-0.13, 1.38, -0.1), (0.13, 1.74, 0.1), 210, PEAU, TRONC, cache=cheveux)
    c.pose(cheveux, (-0.16, 1.36, -0.12), (0.13, 1.76, 0.12), 130, CHEVEUX, TRONC, cache=tete)

    f = femme
    buste = colonne(
        [
            (0.87 + 0.05 * f, 0, 0.114, 0.162),
            (0.93, 0, 0.12, 0.168),
            (1.02, 0.003, 0.108 - 0.008 * f, 0.155 - 0.014 * f),
            (1.11, 0.004, 0.106 - 0.012 * f, 0.15 - 0.024 * f),
            (1.21, 0.004 + 0.006 * f, 0.115 + 0.002 * f, 0.163 - 0.018 * f),
            (1.3, 0, 0.117 + 0.004 * f, 0.176 - 0.018 * f),
            (1.37, -0.008, 0.1, 0.168 - 0.018 * f),
            (1.415, -0.014, 0.078, 0.118),
            (1.45, -0.016, 0.062, 0.068),
            (1.465, -0.016, 0.06, 0.064),
        ]
    )
    ep = 0.172 - 0.018 * f
    epaules = cone((-0.01, 1.375, -ep + 0.03), (-0.01, 1.375, ep - 0.03), 0.054, 0.054)
    haut = ensemble(0.05, buste, epaules)
    c.pose(haut, (-0.15, 0.84, -0.23), (0.15, 1.48, 0.23), 230, HAUT, TRONC, cache=tete)

    k = 1 - 0.14 * f
    manche = ensemble(0.03, cone((-0.01, 1.372, ep), (-0.012, 1.13, ep + 0.036), 0.055 * k, 0.045 * k))
    c.pose(manche, (-0.09, 1.05, 0.08), (0.07, 1.45, 0.3), 80, HAUT, BRAS_D, True, cache=haut)
    coude = lambda p: p[..., 1] - 1.14
    avant = coupe(ensemble(0.02, cone((-0.012, 1.13, ep + 0.036), (0.022, 0.9, ep + 0.044), 0.041 * k, 0.03 * k)), coude)
    c.pose(avant, (-0.09, 0.84, 0.1), (0.09, 1.16, 0.3), 56, AVANT_BRAS, BRAS_D, True)
    z = ep + 0.044
    main = ensemble(0.016, oeuf((0.034, 0.83, z), (0.032 * k, 0.062, 0.017)), cone((0.045, 0.87, z), (0.064, 0.82, z - 0.012), 0.011, 0.01), cone((0.022, 0.92, z), (0.03, 0.86, z), 0.024 * k, 0.02))
    c.pose(main, (-0.03, 0.75, z - 0.05), (0.1, 0.96, z + 0.05), 60, PEAU, BRAS_D, True, cache=avant)

    if femme:
        jambe = ensemble(0.03, cone((0, 0.88, 0.078), (0.008, 0.49, 0.074), 0.074, 0.046), cone((0.004, 0.46, 0.074), (-0.012, 0.32, 0.076), 0.044, 0.046), cone((-0.012, 0.32, 0.076), (-0.012, 0.07, 0.08), 0.046, 0.03))
        c.pose(coupe(jambe, lambda p: p[..., 1] - 0.72), (-0.1, 0.02, 0.0), (0.1, 0.8, 0.18), 120, PEAU, JAMBE_D, True)
        jupe = colonne([(0.55, 0, 0.165, 0.205), (0.62, 0, 0.16, 0.2), (0.75, 0, 0.142, 0.187), (0.88, 0, 0.12, 0.168), (0.96, 0, 0.108, 0.15), (1.03, 0, 0.09, 0.13)])
        c.pose(jupe, (-0.2, 0.52, -0.25), (0.2, 1.05, 0.25), 130, BAS, JUPE, cache=haut)
    else:
        bassin = colonne([(0.8, 0, 0.075, 0.13), (0.85, 0, 0.105, 0.155), (0.92, 0, 0.112, 0.158), (1.0, 0, 0.09, 0.13)])
        c.pose(bassin, (-0.16, 0.76, -0.2), (0.16, 1.02, 0.2), 90, BAS, TRONC, cache=haut)
        cuisse = cone((0, 0.87, 0.084), (0.008, 0.47, 0.09), 0.089, 0.062)
        c.pose(coupe(cuisse, lambda p: 0.455 - p[..., 1]), (-0.12, 0.42, -0.03), (0.12, 0.99, 0.2), 96, BAS, JAMBE_D, True, cache=bassin)
        mollet = ensemble(0.02, cone((0.006, 0.5, 0.09), (-0.008, 0.31, 0.092), 0.055, 0.055), cone((-0.008, 0.31, 0.092), (-0.012, 0.075, 0.095), 0.055, 0.046))
        c.pose(mollet, (-0.1, 0.0, 0.0), (0.1, 0.58, 0.19), 90, MOLLET, JAMBE_D, True, cache=cuisse)
    z = 0.08 if femme else 0.095
    pied = coupe(ensemble(0.05, oeuf((-0.03, 0.045, z), (0.052, 0.05, 0.039)), oeuf((0.075, 0.03, z + 0.006), (0.098, 0.038, 0.046)), cone((-0.018, 0.05, z), (-0.014, 0.1, z), 0.04, 0.034 if femme else 0.044)), lambda p: -p[..., 1], 0.006)
    c.pose(pied, (-0.1, -0.01, 0.02), (0.19, 0.16, 0.17), 84, CHAUSSURE, JAMBE_D, True)

    # ── accessoires ──
    casquette = ensemble(0.014, coupe(oeuf((-0.014, 1.628, 0), (0.127, 0.121, 0.106)), lambda p: 1.655 + 0.12 * p[..., 0] - p[..., 1]), coupe(oeuf((0.1, 1.665, 0), (0.095, 0.02, 0.07)), lambda p: 0.06 - p[..., 0]))
    c.pose(casquette, (-0.16, 1.6, -0.13), (0.22, 1.77, 0.13), 90, CASQUETTE, TRONC)
    if femme:
        z = ep + 0.05
        sac = ensemble(0.01, boite((0.035, 0.63, z), (0.125, 0.09, 0.042), 0.03), cone((-0.045, 0.7, z), (0.03, 0.81, z), 0.009, 0.009), cone((0.115, 0.7, z), (0.04, 0.81, z), 0.009, 0.009))
        c.pose(sac, (-0.11, 0.52, z - 0.06), (0.18, 0.84, z + 0.06), 84, SAC_A_MAIN, BRAS_D)
    else:
        longs = ensemble(0.03, oeuf((-0.07, 1.5, 0), (0.052, 0.145, 0.086)), oeuf((-0.03, 1.6, 0), (0.095, 0.1, 0.095)))
        c.pose(coupe(longs, lambda p: p[..., 0] - 0.0 - 0.3 * (p[..., 1] - 1.6)), (-0.15, 1.33, -0.12), (0.09, 1.72, 0.12), 70, CHEVEUX_LONGS, TRONC, cache=cheveux)
    sac = ensemble(0.03, boite((-0.178 + 0.012 * f, 1.2, 0), (0.075, 0.2, 0.135), 0.05), boite((-0.25 + 0.012 * f, 1.12, 0), (0.035, 0.09, 0.095), 0.03))
    c.pose(sac, (-0.31, 0.96, -0.17), (-0.07, 1.44, 0.17), 70, SAC_A_DOS, TRONC, cache=haut)
    if not loin:
        z = 0.108 - 0.012 * f
        bretelle = ensemble(0.01, cone((-0.09, 1.405, z), (0.02, 1.432, z), 0.017, 0.017), cone((0.02, 1.432, z), (0.09, 1.3, z), 0.017, 0.017), cone((0.09, 1.3, z), (0.075, 1.12, z + 0.02), 0.017, 0.015), cone((0.075, 1.12, z + 0.02), (-0.06, 1.05, z + 0.03), 0.013, 0.013))
        c.pose(bretelle, (-0.13, 1.0, z - 0.04), (0.14, 1.47, z + 0.08), 60, SAC_A_DOS, TRONC, True, cache=lambda p: haut(p) + 0.004)
    # de près, les yeux
    if not loin:
        for z in (0.031, -0.031):
            c.pose(oeuf((0.079, 1.612, z), (0.01, 0.0075, 0.011)), (0.06, 1.59, z - 0.02), (0.1, 1.63, z + 0.02), 8, CHAUSSURE, TRONC)
    return c.ecris()


if __name__ == "__main__":
    bpy.ops.wm.read_factory_settings(use_empty=True)
    ici = Path(__file__).resolve().parent
    sortie = Path(sys.argv[1]) if len(sys.argv) > 1 else ici / "../../public/vehicules/pietons.bin"
    fins = [], []
    blocs = [corps(f, k, fins[f]) for k in (0.68, 0.15) for f in (0, 1)]
    sortie.write_bytes(b"PIET" + struct.pack("<I", len(blocs)) + b"".join(blocs))
    print(sortie.resolve(), sortie.stat().st_size, "octets")
