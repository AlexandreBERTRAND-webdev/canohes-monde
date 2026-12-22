"""Outils de modélisation des véhicules sous Blender (module bpy, sans fenêtre).
Une carrosserie = une cage de contours horizontaux empilés, lissée par subdivision (surface limite), puis découpée en numpy :
vitres, feux, joints de portes et passages de roue sont tracés par des distances signées, donc nets quelle que soit la maille.
Repère : x avant, y droite, z haut, posé à z = 0. Sortie brute relue par outils/blender/vehicules_glb.mjs (allègement, occlusion, GLB)."""
import json
import math
import os
from pathlib import Path

import bpy  # à importer avant bmesh
import bmesh
import numpy as np


# ── maillage de travail ──
class Maille:
    """Triangles : sommets V, normales N, faces F, matière par face (indice dans `mats`)."""

    def __init__(self):
        self.V = np.zeros((0, 3))
        self.N = np.zeros((0, 3))
        self.F = np.zeros((0, 3), int)
        self.M = np.zeros(0, int)
        self.mats = []
        self.joints = []  # lignes entre panneaux : (points, normales)

    def mat(self, nom):
        if nom not in self.mats:
            self.mats.append(nom)
        return self.mats.index(nom)

    def ajoute(self, V, N, F, nom):
        k = len(self.V)
        self.V = np.vstack([self.V, V])
        self.N = np.vstack([self.N, N])
        self.F = np.vstack([self.F, np.asarray(F, int) + k])
        self.M = np.concatenate([self.M, np.full(len(F), self.mat(nom))])

    def fusionne(self, autre, T=None):
        """Ajoute une autre maille, déplacée par la matrice 4 x 4 T."""
        V, N = autre.V, autre.N
        F = autre.F
        if T is not None:
            T = np.asarray(T)
            V = V @ T[:3, :3].T + T[:3, 3]
            N = N @ np.linalg.inv(T[:3, :3])
            N = N / np.maximum(1e-9, np.linalg.norm(N, axis=1, keepdims=True))
            if np.linalg.det(T[:3, :3]) < 0:
                F = F[:, ::-1]
        k = len(self.V)
        self.V = np.vstack([self.V, V])
        self.N = np.vstack([self.N, N])
        self.F = np.vstack([self.F, F + k])
        self.M = np.concatenate([self.M, [self.mat(autre.mats[m]) for m in autre.M]]).astype(int)

    # ── découpe ──
    def coupe(self, d):
        """Fend les triangles le long de d = 0 (d : une valeur par sommet). Rend le masque des faces où d < 0."""
        d = np.where(np.abs(d) < 1e-5, -1e-5, d)
        F, dedans = self.F, d < 0
        n = dedans[F].sum(1)
        mixte = (n > 0) & (n < 3)
        if not mixte.any():
            return n == 3
        G, seul = F[mixte], n[mixte] == 1
        # on tourne chaque triangle pour que le sommet isolé vienne en tête
        iso = dedans[G] == seul[:, None]
        k = iso.argmax(1)
        a, b, c = (G[np.arange(len(G)), (k + i) % 3] for i in range(3))
        ar = np.concatenate([np.stack([a, b], 1), np.stack([a, c], 1)])
        cle, inv = np.unique(np.sort(ar, 1), axis=0, return_inverse=True)
        inv = inv.reshape(-1)
        t = (d[cle[:, 0]] / (d[cle[:, 0]] - d[cle[:, 1]]))[:, None]
        k0 = len(self.V)
        self.V = np.vstack([self.V, self.V[cle[:, 0]] * (1 - t) + self.V[cle[:, 1]] * t])
        m = self.N[cle[:, 0]] * (1 - t) + self.N[cle[:, 1]] * t
        self.N = np.vstack([self.N, m / np.maximum(1e-9, np.linalg.norm(m, axis=1, keepdims=True))])
        ab, ac = k0 + inv[: len(G)], k0 + inv[len(G) :]
        neuf = np.concatenate([np.stack([a, ab, ac], 1), np.stack([ab, b, c], 1), np.stack([ab, c, ac], 1)])
        self.F = np.vstack([F[~mixte], neuf])
        self.M = np.concatenate([self.M[~mixte], np.tile(self.M[mixte], 3)])
        return np.concatenate([(n == 3)[~mixte], seul, ~seul, ~seul])

    def peint(self, f, nom, sur=None):
        """Donne la matière `nom` à la zone f(V) < 0, limitée aux matières `sur`. Rend le masque des faces peintes."""
        z = self.coupe(f(self.V))
        if sur is not None:
            z &= np.isin(self.M, [self.mat(s) for s in sur])
        self.M[z] = self.mat(nom)
        return z

    def ote(self, z):
        self.F, self.M = self.F[~z], self.M[~z]

    def bord(self, z):
        """Arêtes du contour de la zone z, dans le sens de ses faces (la zone est à gauche)."""
        G = self.F[z]
        ar = np.concatenate([G[:, [0, 1]], G[:, [1, 2]], G[:, [2, 0]]])
        cle = ar[:, 0] * (len(self.V) + 1) + ar[:, 1]
        envers = ar[:, 1] * (len(self.V) + 1) + ar[:, 0]
        return ar[~np.isin(cle, envers)]

    def enfonce(self, z, prof, mur, direction=None):
        """Recule la zone z de `prof` le long des normales (ou d'une direction) et ferme par un mur : renfoncement si prof > 0, relief sinon."""
        ar = self.bord(z)
        vus, inv = np.unique(self.F[z], return_inverse=True)
        k = len(self.V)
        sens = self.N[vus] if direction is None else np.tile(direction, (len(vus), 1))
        self.V = np.vstack([self.V, self.V[vus] - sens * prof])
        self.N = np.vstack([self.N, self.N[vus]])
        self.F[z] = (k + inv).reshape(-1, 3)
        ou = {v: k + i for i, v in enumerate(vus)}
        self._mur(ar, np.array([[ou[a], ou[b]] for a, b in ar]), mur)

    def rebord(self, z, vecteur, mur):
        """Ôte la zone z et borde le trou d'un retour de tôle qui suit un vecteur donné par sommet."""
        ar = self.bord(z)
        self.ote(z)
        k = len(self.V)
        P = self.V[ar.reshape(-1)] + vecteur(self.V[ar.reshape(-1)])
        self.V = np.vstack([self.V, P])
        self.N = np.vstack([self.N, self.N[ar.reshape(-1)]])
        self._mur(ar, np.arange(k, k + len(P)).reshape(-1, 2), mur)

    def _mur(self, haut, bas, nom):
        if not len(haut):
            return
        a, b, c, d = self.V[haut[:, 0]], self.V[haut[:, 1]], self.V[bas[:, 1]], self.V[bas[:, 0]]
        n = np.cross(b - a, d - a)
        n /= np.maximum(1e-9, np.linalg.norm(n, axis=1, keepdims=True))
        k = np.arange(len(a))
        # normales adoucies le long du mur : moyenne aux sommets partagés
        som = {}
        for i, (p, q) in enumerate(haut):
            som.setdefault(p, []).append(i)
            som.setdefault(q, []).append(i)
        moy = lambda p, i: sum((n[j] for j in som[p] if n[j] @ n[i] > 0.6), np.zeros(3))
        na = np.array([moy(p, i) for i, (p, _) in enumerate(haut)])
        nb = np.array([moy(q, i) for i, (_, q) in enumerate(haut)])
        na /= np.maximum(1e-9, np.linalg.norm(na, axis=1, keepdims=True))
        nb /= np.maximum(1e-9, np.linalg.norm(nb, axis=1, keepdims=True))
        m = len(a)
        self.ajoute(np.vstack([a, b, c, d]), np.vstack([na, nb, nb, na]), np.concatenate([np.stack([k, k + m, k + 2 * m], 1), np.stack([k, k + 2 * m, k + 3 * m], 1)]), nom)

    def surface(self, x, z, cote=1):
        """Demi-largeur de la caisse à (x, z), pour y poser une poignée ou un rétroviseur."""
        S = self.V[(self.V[:, 1] * cote > 0.3)]
        return abs(S[np.argmin((S[:, 0] - x) ** 2 + (S[:, 2] - z) ** 2 - 0.02 * np.abs(S[:, 1])), 1])

    def bout(self, y, z, sens):
        """Abscisse du nez (sens 1) ou de la poupe (-1) à (y, z)."""
        S = self.V[self.V[:, 0] * sens > 0.8]
        return S[np.argmin((S[:, 1] - y) ** 2 + (S[:, 2] - z) ** 2 - 0.02 * np.abs(S[:, 0])), 0]


# ── distances signées (négatif dedans) ──
def arrondi(P, r):
    """Polygone aux coins adoucis (courbe de Bézier de portée r à chaque coin)."""
    P = np.asarray(P, float)
    Q = []
    for i, p in enumerate(P):
        a, b = P[i - 1], P[(i + 1) % len(P)]
        la, lb = np.linalg.norm(a - p), np.linalg.norm(b - p)
        u, v = p + (a - p) * min(0.48, r / la), p + (b - p) * min(0.48, r / lb)
        for t in np.linspace(0, 1, 6):
            Q.append((1 - t) ** 2 * u + 2 * t * (1 - t) * p + t * t * v)
    return np.array(Q)


def distance(P, poly):
    """Distance signée des points P (n x 2) au polygone."""
    A, B = poly, np.roll(poly, -1, 0)
    pres = ((P > poly.min(0) - 0.15) & (P < poly.max(0) + 0.15)).all(1)
    d = np.full(len(P), 1.0)
    p = P[pres]
    d2, dans = np.full(len(p), 1e9), np.zeros(len(p), bool)
    for a, b in zip(A, B):
        e, w = b - a, p - a
        t = np.clip((w @ e) / max(1e-12, e @ e), 0, 1)[:, None]
        d2 = np.minimum(d2, ((w - e * t) ** 2).sum(1))
        c = (a[1] <= p[:, 1]) != (b[1] <= p[:, 1])
        with np.errstate(divide="ignore", invalid="ignore"):
            dans ^= c & (p[:, 0] < (b[0] - a[0]) * (p[:, 1] - a[1]) / (b[1] - a[1]) + a[0])
    d[pres] = np.sqrt(d2) * np.where(dans, -1, 1)
    return d


def cote(poly, r=0.02, lim=0.3, x=None):
    """Zone dessinée de profil (x, z), sur les deux flancs."""
    Q = arrondi(poly, r)
    return lambda V: np.maximum(distance(V[:, [0, 2]], Q), lim - np.abs(V[:, 1]))


def face(poly, sens, r=0.02, lim=0.6):
    """Zone dessinée de face (|y|, z), à l'avant (sens 1) ou à l'arrière (-1) ; le polygone est donné pour y >= 0 et refermé par symétrie."""
    P = np.asarray(poly, float)
    Q = arrondi(np.vstack([P, P[::-1] * [-1, 1]]), r)
    return lambda V: np.maximum(distance(V[:, [1, 2]], Q), lim - sens * V[:, 0])


def angle(poly, sens, pivot, r=0.015, rayon=0.33, un=0):
    """Zone qui tourne autour d'un angle de la caisse : (s, z), s en mètres depuis le milieu. un : 1 ou -1 pour un seul côté."""
    Q = arrondi(poly, r)

    def f(V):
        y, dx = np.abs(V[:, 1]), sens * (V[:, 0] - pivot[0])
        s = np.where((y < pivot[1]) & (dx > 0), y, pivot[1] + rayon * np.arctan2(y - pivot[1], dx))
        d = np.maximum(distance(np.stack([s, V[:, 2]], 1), Q), 0.9 - sens * V[:, 0])
        return np.maximum(d, -un * V[:, 1]) if un else d

    return f


def dessus(poly, r=0.02, zmin=0.5):
    Q = arrondi(poly, r)
    return lambda V: np.maximum(distance(V[:, :2], Q), zmin - V[:, 2])


def trait(f, l=0.0035):
    """Ligne de largeur 2 l le long du bord d'une zone."""
    return lambda V: np.abs(f(V)) - l


def trace_joint(M, f, sur):
    """Jeu entre deux panneaux : relève le bord de la zone sur la tôle. Le trait noir est posé après l'allègement (vehicules_glb.mjs), de largeur constante."""
    z = M.coupe(f(M.V))
    permis = np.isin(M.M, [M.mat(s) for s in sur])
    n = len(M.V) + 1
    cotes = lambda G: np.concatenate([G[:, [0, 1]], G[:, [1, 2]], G[:, [2, 0]]])
    dedans, dehors = cotes(M.F[z & permis]), cotes(M.F[~z & permis])
    ar = dedans[np.isin(dedans[:, 0] * n + dedans[:, 1], dehors[:, 1] * n + dehors[:, 0])]
    suite, vus = dict(ar.tolist()), set()
    suivants = set(suite.values())
    for depart in [a for a in suite if a not in suivants] + list(suite):
        ligne, v = [], depart
        while v is not None and v not in vus:
            vus.add(v)
            ligne.append(v)
            v = suite.get(v)
        if v == depart:
            ligne.append(v)
        P = M.V[ligne]
        if len(ligne) > 2 and np.linalg.norm(np.diff(P, axis=0), axis=1).sum() > 0.04:
            k = _epure(P, 0, len(P) - 1)
            M.joints.append((P[k], M.N[ligne][k]))


def _epure(P, a, b, tol=0.0012, pas=0.07):
    """Points utiles d'une ligne brisée : écart au tracé sous 1,2 mm, jamais plus de 7 cm entre deux points."""
    pile, garde = [(a, b)], {a, b}
    while pile:
        a, b = pile.pop()
        if b - a < 2:
            continue
        e = P[b] - P[a]
        l = np.linalg.norm(e)
        w = P[a + 1 : b] - P[a]
        d = np.linalg.norm(w - np.outer(w @ e / max(l * l, 1e-12), e), axis=1) if l > 1e-6 else np.linalg.norm(w, axis=1)
        k = a + 1 + int(d.argmax())
        if d.max() < tol:
            if l < pas:
                continue
            k = (a + b) // 2
        garde.add(k)
        pile += [(a, k), (k, b)]
    return sorted(garde)


# ── carrosserie ──
F_COIN = np.array([0, 0.34, 0.64, 0.84, 0.945, 0.988])  # place des colonnes entre le milieu et l'angle


def contour(r):
    """Un contour : r = dict(ar=(x, z), av=(x, z), X=[...], Z=[...], W=[...], n) -> 21 points de l'arrière vers l'avant."""
    X, Z, W, n = (np.asarray(r[k], float) for k in ("X", "Z", "W", "n"))
    n = np.broadcast_to(n, (2,))
    P = []
    for f in F_COIN:
        k = (1 - f ** n[0]) ** (1 / n[0])
        P.append((X[0] - (X[0] - r["ar"][0]) * k, f * W[0], Z[0] + (r["ar"][1] - Z[0]) * k))
    P += list(zip(X, W, Z))
    for f in F_COIN[::-1]:
        k = (1 - f ** n[1]) ** (1 / n[1])
        P.append((X[-1] + (r["av"][0] - X[-1]) * k, f * W[-1], Z[-1] + (r["av"][1] - Z[-1]) * k))
    return P


NIVEAU = int(os.environ.get("NIVEAU", 4))  # finesse avant découpe ; 3 pour essayer vite


def carrosserie(rangs, toit, niveau=NIVEAU):
    """Cage fermée par une ligne de faîte `toit` = [(x, z)] ; les points donnés sont sur la surface finale (la cage est ajustée)."""
    demi = [contour(r) for r in rangs]
    n = len(demi[0])
    V, num = [], []
    for c in demi:
        ligne = {}
        for j, (x, y, z) in enumerate(c):
            for s in (1, -1):
                if s < 0 and j in (0, n - 1):
                    ligne[j, s] = ligne[j, 1]
                    continue
                ligne[j, s] = len(V)
                V.append((x, y * s, z))
        num.append(ligne)
    xs = [p[0] for p in toit]
    zs = [p[1] for p in toit]
    der = demi[-1]
    fin = {}
    for j in range(n):
        x = xs[0] + (xs[-1] - xs[0]) * (der[j][0] - der[0][0]) / (der[-1][0] - der[0][0])
        fin[j, 1] = fin[j, -1] = len(V)
        V.append((x, 0, np.interp(x, xs, zs)))
    num.append(fin)
    faces = []
    for a, b in zip(num, num[1:]):
        for j in range(n - 1):
            for s in (1, -1):
                q = [a[j, s], a[j + 1, s], b[j + 1, s], b[j, s]]
                q = q if s < 0 else q[::-1]
                q = [v for i, v in enumerate(q) if v != q[i - 1]]
                faces.append(q)
    cible = np.array(V, float)
    V = ajuste(cible, faces)
    k = n + 2 * n - 2  # faîte et dernier contour, très serrés : les ajuster les ferait se croiser
    V[-k:] = cible[-k:]
    return lisse(V, faces, niveau)


def ajuste(cible, faces, tours=40):
    """Déplace la cage pour que la surface limite de Catmull-Clark passe par les points voulus."""
    n = len(cible)
    voisins, diag, bords = [set() for _ in range(n)], [[] for _ in range(n)], {}
    for q in faces:
        for i, a in enumerate(q):
            b = q[(i + 1) % len(q)]
            voisins[a].add(b)
            voisins[b].add(a)
            bords[tuple(sorted((a, b)))] = bords.get(tuple(sorted((a, b))), 0) + 1
            diag[a].append(q[(i + 2) % len(q)] if len(q) == 4 else a)
    A = np.zeros((n, n))
    ouvert = [[] for _ in range(n)]
    for (a, b), k in bords.items():
        if k == 1:
            ouvert[a].append(b)
            ouvert[b].append(a)
    for v in range(n):
        if len(ouvert[v]) == 2:
            A[v, v] = 4 / 6
            for w in ouvert[v]:
                A[v, w] += 1 / 6
            continue
        k = len(voisins[v])
        t = k * (k + 5)
        A[v, v] = k * k / t
        for w in voisins[v]:
            A[v, w] += 4 / t
        for w in diag[v]:
            A[v, w] += 1 / t
    C = cible.copy()
    for _ in range(tours):
        C += (cible - A @ C) * 0.9
    return C


def lisse(V, faces, niveau, plis=None):
    """Subdivision par Blender, rendue en triangles avec normales douces."""
    me = bpy.data.meshes.new("cage")
    me.from_pydata([tuple(v) for v in V], [], faces)
    o = bpy.data.objects.new("cage", me)
    bpy.context.collection.objects.link(o)
    m = o.modifiers.new("lisse", "SUBSURF")
    m.levels = m.render_levels = niveau
    ev = o.evaluated_get(bpy.context.evaluated_depsgraph_get())
    t = ev.to_mesh()
    t.calc_loop_triangles()
    P, N, F = np.zeros(len(t.vertices) * 3), np.zeros(len(t.vertices) * 3), np.zeros(len(t.loop_triangles) * 3, int)
    t.vertices.foreach_get("co", P)
    t.vertices.foreach_get("normal", N)
    t.loop_triangles.foreach_get("vertices", F)
    ev.to_mesh_clear()
    bpy.data.objects.remove(o)
    bpy.data.meshes.remove(me)
    return P.reshape(-1, 3), N.reshape(-1, 3), F.reshape(-1, 3)


# ── petites pièces ──
def _sort(M, bm, nom, T, seuil):
    """Range un bmesh dans la maille : normales douces sauf aux arêtes plus vives que `seuil` (radians)."""
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    bm.normal_update()
    V, N, F = [], [], []
    for f in bm.faces:
        t = []
        for l in f.loops:
            n = np.zeros(3)
            for g in l.vert.link_faces:
                if g.normal.dot(f.normal) > math.cos(seuil):
                    n += np.array(g.normal) * g.calc_area()
            t.append(len(V))
            V.append(l.vert.co[:])
            N.append(n / max(1e-9, np.linalg.norm(n)))
        F.append(t)
    bm.free()
    m = Maille()
    m.ajoute(np.array(V), np.array(N), np.array(F), nom)
    M.fusionne(m, T)
    return m


def place(p=(0, 0, 0), r=(0, 0, 0), e=(1, 1, 1)):
    """Matrice : échelle, puis rotations x, y, z, puis déplacement."""
    from mathutils import Euler, Matrix, Vector

    return np.array(Matrix.Translation(Vector(p)) @ Euler(r).to_matrix().to_4x4() @ Matrix.Diagonal((*e, 1)))


def boite(M, nom, dim, p, r=(0, 0, 0), biseau=0.01, seg=2, forme=None):
    """Boîte aux arêtes biseautées. forme(x, y, z) -> (x, y, z) déforme les huit coins (coordonnées -1..1) avant le biseau."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=2)
    for v in bm.verts:
        c = forme(*v.co) if forme else v.co
        v.co = [c[i] * dim[i] / 2 for i in range(3)]
    if biseau:
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=biseau, segments=seg, profile=0.5, affect="EDGES", clamp_overlap=True)
    _sort(M, bm, nom, place(p, r), 0.75)


def cylindre(M, nom, r1, r2, h, p, r=(0, 0, 0), seg=24, bouchons=True, seuil=0.7):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=bouchons, segments=seg, radius1=r1, radius2=r2, depth=h)
    _sort(M, bm, nom, place(p, r), seuil)


def boule(M, nom, r, p, e=(1, 1, 1), rot=(0, 0, 0), u=16, v=10):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=u, v_segments=v, radius=r)
    _sort(M, bm, nom, place(p, rot, e), 3)


def revolution(M, nom, profil, T=None, seg=40, seuil=0.6):
    """Tourne un profil [(rayon, y)] autour de l'axe y. Le profil se lit avec la matière à gauche."""
    a = np.linspace(0, 2 * np.pi, seg, endpoint=False)
    P = np.asarray(profil, float)
    V = np.stack([np.outer(P[:, 0], np.cos(a)), np.repeat(P[:, 1:2], seg, 1), np.outer(P[:, 0], np.sin(a))], -1).reshape(-1, 3)
    bm = bmesh.new()
    vs = [bm.verts.new(v) for v in V]
    for i in range(len(P) - 1):
        for j in range(seg):
            k = (j + 1) % seg
            bm.faces.new((vs[i * seg + j], vs[(i + 1) * seg + j], vs[(i + 1) * seg + k], vs[i * seg + k]))
    _sort(M, bm, nom, T, seuil)


def souple(M, nom, dim, p, r=(0, 0, 0), forme=None, niveau=2, coupes=1):
    """Volume arrondi : cube déformé puis lissé (rétroviseur, siège, becquet)."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=2)
    bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=coupes, use_grid_fill=True)
    V = np.array([v.co[:] for v in bm.verts])
    F = [[v.index for v in f.verts] for f in bm.faces]
    bm.verts.ensure_lookup_table()
    bm.free()
    if forme:
        V = np.array([forme(*v) for v in V])
    P, N, T = lisse(V * np.array(dim) / 2, F, niveau)
    m = Maille()
    m.ajoute(P, N, T, nom)
    M.fusionne(m, place(p, r))


def tube(M, nom, P, r, seg=8):
    """Tube le long d'une ligne brisée."""
    P = np.asarray(P, float)
    T = np.gradient(P, axis=0)
    T /= np.linalg.norm(T, axis=1, keepdims=True)
    h = np.array([0, 0, 1.0]) if abs(T[0][2]) < 0.9 else np.array([1.0, 0, 0])
    A = np.cross(T, h)
    A /= np.linalg.norm(A, axis=1, keepdims=True)
    B = np.cross(T, A)
    a = np.linspace(0, 2 * np.pi, seg, endpoint=False)
    R = np.broadcast_to(np.asarray(r, float), (len(P),))
    N = A[:, None] * np.cos(a)[None, :, None] + B[:, None] * np.sin(a)[None, :, None]
    V = P[:, None] + N * R[:, None, None]
    F = []
    for i in range(len(P) - 1):
        for j in range(seg):
            k = (j + 1) % seg
            q = [i * seg + j, (i + 1) * seg + j, (i + 1) * seg + k, i * seg + k]
            F += [[q[0], q[2], q[1]], [q[0], q[3], q[2]]]
    m = Maille()
    m.ajoute(V.reshape(-1, 3), N.reshape(-1, 3), F, nom)
    # le sens dépend de la base (A, B) : on le vérifie sur la première face
    a0, b0, c0 = m.V[m.F[0]]
    if np.cross(b0 - a0, c0 - a0) @ m.N[m.F[0][0]] < 0:
        m.F = m.F[:, ::-1]
    M.fusionne(m)


# ── sortie ──
def ecris(chemin, objets, fiche):
    """objets : {nom: Maille}. Écrit <chemin>.json et <chemin>.bin (float32 et uint32 à la suite)."""
    ent, blocs, dec = {"fiche": fiche, "objets": []}, [], 0
    for nom, M in objets.items():
        use, inv = np.unique(M.F, return_inverse=True)
        V, N, F = M.V[use].astype("<f4"), M.N[use].astype("<f4"), inv.reshape(-1, 3).astype("<u4")
        o = {"nom": nom, "mats": M.mats, "sommets": len(V), "faces": len(F)}
        for cle, t in (("pos", V), ("nor", N), ("ind", F), ("mat", M.M.astype("<u4"))):
            o[cle] = dec
            blocs.append(t.tobytes())
            dec += len(blocs[-1])
        ent["objets"].append(o)
    Path(chemin + ".json").write_text(json.dumps(ent))
    Path(chemin + ".bin").write_bytes(b"".join(blocs))
    print(chemin, {o["nom"]: o["faces"] for o in ent["objets"]})
