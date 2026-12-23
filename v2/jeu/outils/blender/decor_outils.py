"""Outils de modélisation du décor (Blender sans fenêtre) : pièces simples, coques, corps lissés, occlusion ambiante, niveaux de détail, export compact.
Repère de travail : avant = +X, gauche = +Y, haut = +Z, en mètres, pied à z = 0. L'export passe au repère du jeu (X, Y haut, Z = -Y).

Un modèle est une fonction f(m) qui ajoute des pièces à m (Modele). m.niv vaut 0 (près), 1 (moyen) ou 2 (loin) : les pièces allègent leurs facettes, `m.fin` dit si l'on est près."""
import gzip, json, math, struct
import bmesh, bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

PI = math.pi
# grains lus par le nuanceur (objets/matieres.js) : numéro de la matière
GRAIN = dict(lisse=0, enduit=1, gratte=2, moellon=3, pierre=4, brique=5, tole=6, beton=7, bois=8, tuile=9, toile=10, feuilles=11, grain=12)


class Matiere:
    """Couleur sRGB, rugosité, métal, lueur de nuit, grain, et teinte = la couleur vient de l'objet posé."""

    def __init__(self, col, r=0.6, m=0.0, lu=0.0, grain="lisse", teinte=False):
        self.col, self.r, self.m, self.lu, self.grain, self.teinte = col, r, m, lu, grain, teinte
        self.cle = (col, round(r, 3), round(m, 3), round(lu, 3), grain, teinte)

    def octets(self):
        c = self.col
        return [c >> 16 & 255, c >> 8 & 255, c & 255, 255 if self.teinte else 0, int(self.r * 255), int(self.m * 255), int(self.lu * 255), GRAIN[self.grain] * 20]


def M(col, r=0.6, m=0.0, lu=0.0, grain="lisse", teinte=False):
    return Matiere(col, r, m, lu, grain, teinte)


metal = lambda c, r=0.42, m=0.55: M(c, r, m)
peint = lambda c, r=0.45: M(c, r, 0.08)
bois = lambda c, r=0.78: M(c, r, 0, 0, "bois")
pierre = lambda c, r=0.9: M(c, r, 0, 0, "pierre")
beton = lambda c, r=0.9: M(c, r, 0, 0, "beton")
toile = lambda c=0xffffff, teinte=False: M(c, 0.88, 0, 0, "toile", teinte)


def tourne(rx=0, ry=0, rz=0):
    return Matrix.Rotation(rz, 3, "Z") @ Matrix.Rotation(ry, 3, "Y") @ Matrix.Rotation(rx, 3, "X")


class Modele:
    def __init__(self, niv):
        self.niv, self.fin = niv, niv == 0
        self.V, self.F, self.K, self.mats, self.n = [], [], [], [], 0
        self.angle = 42
        self.coins = {}                                            # face -> matière de chacun de ses coins (corps)

    # ---- accumulation ----
    def mat(self, m):
        for i, q in enumerate(self.mats):
            if q.cle == m.cle:
                return i
        self.mats.append(m)
        return len(self.mats) - 1

    def ajoute(self, V, F, m, pos=(0, 0, 0), rot=(0, 0, 0), ech=1.0):
        V = np.asarray(V, float).reshape(-1, 3) * ech
        if any(rot):
            V = V @ np.array(tourne(*rot)).T
        self.V.append(V + np.asarray(pos, float))
        ks = m if isinstance(m, (list, np.ndarray)) else None
        k = None if ks is not None else self.mat(m)
        for i, f in enumerate(F):
            self.F.append([q + self.n for q in f])
            self.K.append(self.mat(ks[i]) if ks is not None else k)
        self.n += len(V)

    def seg(self, n, mini=3):
        return max(mini, int(round(n * (1.0, 0.6, 0.38)[self.niv])))

    # ---- pièces ----
    def boite(self, l, p, h, pos, m, b=0.012, rot=(0, 0, 0)):
        """Boîte centrée en x et y, posée sur z = pos[2], arêtes abattues de b de près."""
        d = np.array([l, p, h]) / 2
        b = min(b, *(d * 0.9)) if self.niv < 1 and b else 0
        S = np.array([[i, j, k] for i in (-1, 1) for j in (-1, 1) for k in (-1, 1)], float)
        if not b:
            V = S * d
            F = [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]]
        else:                                                      # 3 sommets par coin, un par face voisine
            V = np.array([[s[a] * (d[a] if a == q else d[a] - b) for a in range(3)] for s in S for q in range(3)])
            F = _faces_boite()
        V = V + [0, 0, 0] if any(rot) else V + [0, 0, h / 2]
        self.ajoute(V, F, m, pos, rot)

    def tour(self, P, m, n=16, pos=(0, 0, 0), rot=(0, 0, 0), ech=(1, 1, 1), depart=0.0, ferme=False):
        """Volume de révolution : profil [(rayon, z), ...] de bas en haut. m peut être une liste (une matière par tronçon)."""
        n = n if n < 6 else self.seg(n, 5)                         # sous six côtés, c'est une forme voulue : on la garde
        P = [(max(r, 0.0), z) for r, z in P]
        A = np.arange(n) * 2 * PI / n + depart
        V, F, K = [], [], []
        idx = []
        for r, z in P:
            if r < 1e-5:
                idx.append([len(V)] * n)
                V.append([0, 0, z])
            else:
                idx.append(list(range(len(V), len(V) + n)))
                V += [[r * math.cos(a), r * math.sin(a), z] for a in A]
        for i in range(len(P) - 1):
            for j in range(n):
                k = (j + 1) % n
                f = [idx[i][j], idx[i][k], idx[i + 1][k], idx[i + 1][j]]
                f = [q for t, q in enumerate(f) if q not in f[:t]]
                if len(f) > 2:
                    F.append(f)
                    K.append(m[i] if isinstance(m, list) else m)
        self.ajoute(np.array(V) * ech, F, K, pos, rot)

    def cyl(self, r, h, m, pos=(0, 0, 0), n=12, rot=(0, 0, 0), r1=None, b=0.0):
        r1 = r if r1 is None else r1
        P = [(0, 0), (r - b, 0), (r, b), (r1, h - b), (r1 - b, h), (0, h)] if b and self.fin else [(0, 0), (r, 0), (r1, h), (0, h)]
        self.tour(P, m, n, pos, rot)

    def tuyau(self, P, r, m, n=6, lisse=0, bouts=False):
        """Tube le long d'une ligne de points ; r : rayon ou rayons aux deux bouts ; lisse : points ajoutés par arrondi."""
        P = [np.asarray(p, float) for p in P]
        if lisse and self.niv < 2 and len(P) > 2:
            P = _arrondit(P, self.seg(lisse, 1))
        n = self.seg(n, 3)
        r0, r1 = r if isinstance(r, tuple) else (r, r)
        T = [P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)] for i in range(len(P))]
        T = [t / (np.linalg.norm(t) or 1) for t in T]
        h = np.array([0, 0, 1.0]) if abs(T[0][2]) < 0.9 else np.array([1.0, 0, 0])
        u = np.cross(h, T[0]); u /= np.linalg.norm(u)
        V, F = [], []
        for i, (p, t) in enumerate(zip(P, T)):
            u = u - t * (u @ t); u /= np.linalg.norm(u)
            v = np.cross(t, u)
            q = r0 + (r1 - r0) * i / max(1, len(P) - 1)
            V += [p + (u * math.cos(a) + v * math.sin(a)) * q for a in np.arange(n) * 2 * PI / n]
        for i in range(len(P) - 1):
            for j in range(n):
                k = (j + 1) % n
                F.append([i * n + j, i * n + k, (i + 1) * n + k, (i + 1) * n + j])
        if bouts:
            F += [list(range(n))[::-1], [len(V) - n + j for j in range(n)]]
        self.ajoute(V, F, m)

    def extrude(self, P, ep, m, pos=(0, 0, 0), rot=(0, 0, 0), b=0.0):
        """Contour plan (x, z) extrudé en épaisseur le long de y, centré ; b : arête abattue de près."""
        P = np.asarray(P, float)
        n = len(P)
        if np.sum(P[:, 0] * np.roll(P[:, 1], -1) - np.roll(P[:, 0], -1) * P[:, 1]) < 0:
            P = P[::-1]
        couches = [(P, -ep / 2), (P, ep / 2)]
        if b and self.fin:
            c = P.mean(0)
            Q = P + (c - P) * np.minimum(b / np.maximum(np.linalg.norm(P - c, axis=1), 1e-6), 0.5)[:, None]
            couches = [(Q, -ep / 2), (P, -ep / 2 + b), (P, ep / 2 - b), (Q, ep / 2)]
        V = [[x, y, z] for C, y in couches for x, z in C]
        F = [list(range(n)), [len(V) - n + i for i in range(n)][::-1]]
        for k in range(len(couches) - 1):
            for i in range(n):
                j = (i + 1) % n
                F.append([k * n + j, k * n + i, (k + 1) * n + i, (k + 1) * n + j])
        self.ajoute(V, F, m, pos, rot)

    def plaque(self, a, b, c, d, m, double=True):
        self.ajoute([a, b, c, d], [[0, 1, 2, 3]] + ([[3, 2, 1, 0]] if double else []), m)

    def nappe(self, G, m, double=False, ferme=False):
        """Surface tendue sur une grille de points G[i][j] ; m : matière ou fonction (i, j) -> matière."""
        G = np.asarray(G, float)
        a, b = G.shape[:2]
        F, K = [], []
        for i in range(a - 1):
            for j in range(b - 1):
                f = [i * b + j, (i + 1) * b + j, (i + 1) * b + j + 1, i * b + j + 1]
                q = m(i, j) if callable(m) else m
                F.append(f); K.append(q)
        V = G.reshape(-1, 3)
        self.ajoute(V, F, K)
        if double:
            self.ajoute(V, [f[::-1] for f in F], K)

    def boule(self, r, m, pos=(0, 0, 0), n=12, ech=(1, 1, 1), rot=(0, 0, 0)):
        n = self.seg(n, 5)
        k = max(3, n // 2)
        self.tour([(r * math.sin(PI * i / k), -r * math.cos(PI * i / k)) for i in range(k + 1)], m, n, pos, rot, ech)

    # ---- formes organiques ----
    def corps(self, C, triangles, maille=0.024, lisse=4, facteur=(1, 0.32, 0.09)):
        """Union lissée de capsules [(p0, p1, r0, r1, matière), ...] : la peau est refaite d'un seul tenant, chaque facette prend la matière de la capsule la plus proche."""
        me = bpy.data.meshes.new("c")
        bm = bmesh.new()
        for p0, p1, r0, r1, _ in C:
            a, b = Vector(p0), Vector(p1)
            for t in np.linspace(0, 1, max(2, int((b - a).length / (0.45 * min(r0, r1))) + 1)):
                bmesh.ops.create_icosphere(bm, subdivisions=2, radius=r0 + (r1 - r0) * t, matrix=Matrix.Translation(a.lerp(b, t)))
        bm.to_mesh(me)
        bm.free()
        o = bpy.data.objects.new("c", me)
        bpy.context.collection.objects.link(o)
        r = o.modifiers.new("r", "REMESH"); r.mode = "VOXEL"; r.voxel_size = maille
        s = o.modifiers.new("s", "SMOOTH"); s.factor = 0.5; s.iterations = lisse
        V, F = _evalue(o)
        d = o.modifiers.new("d", "DECIMATE"); d.ratio = min(1.0, triangles * facteur[self.niv] / max(1, 2 * len(F)))
        V, F = _evalue(o)
        bpy.data.objects.remove(o)
        # matière par sommet : la couleur passe d'une pièce à l'autre en dégradé court, sans dents de scie
        D = np.array([_distance(V, *q[:4]) for q in C]).argmin(0)
        k = [self.mat(q[4]) for q in C]
        d = len(self.F)
        self.ajoute(V, F, C[0][4])
        for i, f in enumerate(F):
            self.coins[d + i] = [k[D[v]] for v in f]

    def feuillage(self, boules, m, nb, taille, graine=1, fleurs=None):
        """Petites feuilles en losange piquées à la surface de boules (centre, rayons), coeur sombre dedans. De loin : la boule seule, bosselée."""
        g = np.random.default_rng(graine)
        for c, r in boules:
            c, r = np.asarray(c, float), np.asarray(r, float) * np.ones(3)
            sombre = M(_mele(m.col, 0x101a08, 0.3), 0.95, 0, 0, "feuilles")
            k = self.seg(10, 5)
            P = [(math.sin(PI * i / (k // 2 + 1)), -math.cos(PI * i / (k // 2 + 1))) for i in range(k // 2 + 2)]
            e = 0.88 if self.niv == 0 else 1.0
            self.tour([(a * e, b * e) for a, b in P], sombre if self.niv == 0 else M(_mele(m.col, 0x101a08, 0.18), 0.95, 0, 0, "feuilles"), 10, tuple(c), ech=tuple(r))
            self.V[-1] = c + (self.V[-1] - c) * g.uniform(0.84, 1.1, (len(self.V[-1]), 1))
            if self.niv > 1:
                continue
            for i in range(int(nb * (1.35, 0.35)[self.niv])):
                d = g.normal(size=3); d /= np.linalg.norm(d)
                if d[2] < -0.75:
                    continue
                p = c + d * r * g.uniform(0.9, 1.04)
                t = taille * g.uniform(0.7, 1.3) * (1, 1.7)[self.niv]
                a = np.cross(d, g.normal(size=3)); a /= np.linalg.norm(a)
                b = np.cross(d, a) * 0.42 + d * 0.35
                fl = fleurs is not None and g.random() < 0.3 and d[2] > -0.2
                q = fleurs if fl else M(_mele(m.col, 0xffffe0 if g.random() < 0.5 else 0x18280c, g.uniform(0, 0.22)), 0.8)
                q = M(int(q.col) & 0xf8f8f0 if not fl else q.col, q.r)
                if fl:
                    t *= 0.8; b = np.cross(d, a) * 0.8
                self.ajoute([p - a * t / 2, p - b * t / 2, p + a * t / 2, p + b * t / 2], [[0, 1, 2, 3], [3, 2, 1, 0]], q)

    def texte(self, t, h, m, pos, rot, ep=0.02):
        """Lettres en relief (police libre de Blender), seulement de près."""
        cu = bpy.data.curves.new("t", "FONT"); cu.body = t; cu.size = h * 1.38; cu.extrude = ep; cu.align_x = "CENTER"; cu.resolution_u = 2
        o = bpy.data.objects.new("t", cu)
        bpy.context.collection.objects.link(o)
        V, F = _evalue(o)
        bpy.data.objects.remove(o)
        self.ajoute(np.array(V), F, m, pos, rot)

    # ---- sortie ----
    def maillage(self, sol=True, portee=1.6):
        """Triangles, normales pondérées par l'aire et adoucies sous `angle` degrés, occlusion par sommet."""
        me = bpy.data.meshes.new("m")
        V = np.concatenate(self.V)
        me.from_pydata(V.tolist(), [], self.F)
        me.update()
        bm = bmesh.new(); bm.from_mesh(me)
        bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
        bm.to_mesh(me); bm.free()
        # la triangulation des grands polygones ajoute des faces à la fin : la matière se retrouve par la position
        P = np.array([p.center for p in me.polygons]); nf = len(me.polygons)
        K = np.zeros(nf, int)
        origine = list(range(nf)) if nf == len(self.F) else [i for i, f in enumerate(self.F) if len(f) <= 4]
        if nf == len(self.F):
            K = np.array(self.K)
        else:
            from mathutils.kdtree import KDTree
            G = [np.mean(V[f], 0) for f in self.F]
            grands = [i for i, f in enumerate(self.F) if len(f) > 4]
            petits = [i for i, f in enumerate(self.F) if len(f) <= 4]
            K[:len(petits)] = [self.K[i] for i in petits]
            t = BVHTree.FromPolygons(V.tolist(), [self.F[i] for i in grands])
            for j in range(len(petits), nf):
                K[j] = self.K[grands[t.find_nearest(Vector(P[j]))[2]]]
        T, KT, nor = [], [], []
        N = np.array([p.normal for p in me.polygons]); A = np.array([p.area for p in me.polygons])
        voisines = [[] for _ in range(len(me.vertices))]
        polys = [list(p.vertices) for p in me.polygons]
        for i, p in enumerate(polys):
            for v in p:
                voisines[v].append(i)
        cs = math.cos(math.radians(self.angle))
        for i, p in enumerate(polys):
            c = []
            for v in p:
                q = [j for j in voisines[v] if N[j] @ N[i] > cs]
                n = (N[q] * A[q][:, None]).sum(0) if q else N[i]
                L = np.linalg.norm(n)
                c.append(n / L if L > 1e-9 else N[i])
            for t in ([0, 1, 2], [0, 2, 3])[: len(p) - 2]:
                T.append([p[a] for a in t]); nor.append([c[a] for a in t])
                KT.append([self.coins[origine[i]][a] for a in t] if i < len(origine) and origine[i] in self.coins else [K[i]] * 3)
        T, nor, KT = np.array(T), np.array(nor), np.array(KT)
        V = np.array([v.co for v in me.vertices])
        bpy.data.meshes.remove(me)
        ok = np.linalg.norm(np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]), axis=1) > 1e-9
        T, nor, KT = T[ok], nor[ok], KT[ok]
        return fusionne(V[T].reshape(-1, 3), nor.reshape(-1, 3), KT.ravel(), self.mats, sol, portee)


def fusionne(P, N, K, mats, sol=True, portee=1.6):
    """Réunit les sommets identiques et calcule l'occlusion de chacun."""
    cle = np.column_stack([np.round(P * 2000), np.round(N * 40), K]).astype(int)
    _, prem, inv = np.unique(cle, axis=0, return_index=True, return_inverse=True)
    P, N, K, idx = P[prem], N[prem], K[prem], inv.reshape(-1, 3)
    idx = idx[(idx[:, 0] != idx[:, 1]) & (idx[:, 1] != idx[:, 2]) & (idx[:, 0] != idx[:, 2])]
    return dict(P=P, N=N, K=K, I=idx, ao=occlusion(P, N, idx, sol, portee), mats=[m.octets() for m in mats])


_DIRS = None


def occlusion(P, N, I, sol, portee, n=40):
    """Part de ciel vue par chaque sommet (0 caché, 1 dégagé), l'objet lui-même et le sol faisant écran."""
    global _DIRS
    if _DIRS is None:
        i = np.arange(n) + 0.5
        phi, z = i * PI * (3 - math.sqrt(5)), np.sqrt(1 - i / n)
        s = np.sqrt(1 - z * z)
        _DIRS = np.column_stack([np.cos(phi) * s, np.sin(phi) * s, z])
    t = BVHTree.FromPolygons(P.tolist(), I.tolist())
    ao = np.zeros(len(P))
    for k, (p, q) in enumerate(zip(P, N)):
        u = np.cross(q, [0, 0, 1.0] if abs(q[2]) < 0.9 else [1.0, 0, 0]); u /= np.linalg.norm(u) or 1
        D = _DIRS @ np.array([u, np.cross(q, u), q])
        o, vu = Vector(p + q * 0.006), 0.0
        for d in D:
            h = t.ray_cast(o, Vector(d), portee)
            if h[0] is not None:
                vu += 0.55 * h[3] / portee
            elif sol and d[2] < -0.05 and -p[2] / d[2] < portee * 1.5:
                vu += 0.45 + 0.4 * min(1, (-p[2] / d[2]) / (portee * 1.5))
            else:
                vu += 1
        ao[k] = vu / len(D)
    return ao


def _faces_boite():
    """Six faces, douze arêtes abattues et huit coins d'une boîte à 24 sommets (coin * 3 + axe)."""
    F = []
    co = lambda s: (s[0] > 0) * 4 + (s[1] > 0) * 2 + (s[2] > 0)
    for k in range(3):
        a, b = (k + 1) % 3, (k + 2) % 3
        for s in (-1, 1):
            q = []
            for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                e = [0, 0, 0]; e[k] = s; e[a] = i; e[b] = j
                q.append(co(e) * 3 + k)
            F.append(q if s > 0 else q[::-1])
        for i in (-1, 1):                                          # arêtes parallèles à l'axe k, entre les faces a et b
            for j in (-1, 1):
                e0, e1 = [0, 0, 0], [0, 0, 0]
                e0[k], e1[k] = -1, 1
                for e in (e0, e1):
                    e[a], e[b] = i, j
                q = [co(e0) * 3 + a, co(e1) * 3 + a, co(e1) * 3 + b, co(e0) * 3 + b]
                F.append(q[::-1] if i * j > 0 else q)
    for i in (-1, 1):
        for j in (-1, 1):
            for l in (-1, 1):
                c = co((i, j, l)) * 3
                F.append([c, c + 1, c + 2] if i * j * l > 0 else [c, c + 2, c + 1])
    return F


def _arrondit(P, k):
    """Courbe de Catmull-Rom qui passe par les points."""
    Q = [2 * P[0] - P[1]] + P + [2 * P[-1] - P[-2]]
    R = [P[0]]
    for i in range(1, len(Q) - 2):
        a, b, c, d = Q[i - 1:i + 3]
        for j in range(1, k + 1):
            t = j / k
            R.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return R


def _evalue(o):
    dg = bpy.context.evaluated_depsgraph_get()
    dg.update()
    e = o.evaluated_get(dg)
    me = e.to_mesh()
    V, F = np.array([v.co for v in me.vertices]).reshape(-1, 3), [list(p.vertices) for p in me.polygons]
    e.to_mesh_clear()
    return V, F


def _distance(X, p0, p1, r0, r1):
    a, b = np.asarray(p0, float), np.asarray(p1, float)
    d = b - a
    t = np.clip((X - a) @ d / max(d @ d, 1e-9), 0, 1)
    return np.linalg.norm(X - a - t[:, None] * d, axis=1) - (r0 + (r1 - r0) * t)


def _mele(a, b, t):
    return sum(int((a >> s & 255) * (1 - t) + (b >> s & 255) * t) << s for s in (16, 8, 0))


def allege(o, cible):
    """Version réduite d'un maillage {P, N, K, I} par fusion d'arêtes, matières gardées."""
    if len(o["I"]) <= cible:
        return o
    me = bpy.data.meshes.new("a")
    q, inv = np.unique(np.round(o["P"] * 1000).astype(int), axis=0, return_inverse=True)
    F = inv[o["I"]]
    bon = (F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])
    me.from_pydata((q / 1000).tolist(), [], F[bon].tolist())
    for _ in o["mats"]:
        me.materials.append(None)
    me.polygons.foreach_set("material_index", o["K"][o["I"][bon][:, 0]].astype("i4"))
    ob = bpy.data.objects.new("a", me)
    bpy.context.collection.objects.link(ob)
    d = ob.modifiers.new("d", "DECIMATE"); d.ratio = cible / max(1, len(F))
    dg = bpy.context.evaluated_depsgraph_get(); dg.update()
    e = ob.evaluated_get(dg); r = e.to_mesh()
    m = Modele(0); m.angle = 50
    m.V, m.n = [np.array([v.co for v in r.vertices])], len(r.vertices)
    m.F, m.K = [list(p.vertices) for p in r.polygons], [p.material_index for p in r.polygons]
    e.to_mesh_clear()
    bpy.data.objects.remove(ob)
    s = m.maillage(o.get("sol", True), o.get("portee", 1.6))
    s["mats"] = o["mats"]
    return s


# ---------------------------------------------------------------- export

def ecrit(chemin, objets, complete=False):
    """objets : {nom: [maillage niveau 0, 1, 2]}. complete : les objets absents de la liste sont repris du fichier existant. Fichier gzip : longueur du JSON (u32), JSON, puis tableaux.
    Par niveau : positions u16 dans la boîte [o, e], normales et occlusion i8 x 4, matière u8, triangles u16. Repère du jeu."""
    B, J = bytearray(), {}

    def range_(a):
        while len(B) % 4:
            B.append(0)
        d = len(B)
        B.extend(a.tobytes())
        return [d, int(a.size)]
    anciens, brut = {}, b""
    if complete:
        with gzip.open(chemin) as f:
            brut = f.read()
        fin = 4 + struct.unpack("<I", brut[:4])[0]
        anciens, brut = json.loads(brut[4:fin]), brut[fin:]
    for nom, o in anciens.items():
        if nom in objets:
            continue
        for q in o["n"]:
            for c, t in (("p", "<u2"), ("q", "i1"), ("k", "u1"), ("i", "<u2")):
                q[c] = range_(np.frombuffer(brut, t, q[c][1], q[c][0]))
        J[nom] = o
    for nom, L in objets.items():
        J[nom] = dict(m=L[0]["mats"], n=[])
        for o in L:
            P = np.column_stack([o["P"][:, 0], o["P"][:, 2], -o["P"][:, 1]])
            N = np.column_stack([o["N"][:, 0], o["N"][:, 2], -o["N"][:, 1], o["ao"]])
            a, e = P.min(0), np.maximum(np.ptp(P, axis=0), 1e-6)
            assert len(P) < 65536, nom
            mats = {tuple(m): i for i, m in enumerate(J[nom]["m"])}
            tr = np.array([mats.setdefault(tuple(m), len(mats)) for m in o["mats"]] or [0])
            J[nom]["m"] = [list(m) for m in mats]
            J[nom]["n"].append(dict(o=[round(float(v), 4) for v in a], e=[round(float(v), 4) for v in e], p=range_(np.round((P - a) / e * 65535).astype("<u2")),
                                    q=range_(np.round(np.clip(N, -1, 1) * 127).astype("i1")), k=range_(tr[o["K"]].astype("u1")), i=range_(o["I"].astype("<u2"))))
    t = json.dumps(J, separators=(",", ":")).encode()
    t += b" " * (-len(t) % 4)
    with gzip.GzipFile(chemin, "wb", 9, mtime=0) as f:
        f.write(struct.pack("<I", len(t)) + t + bytes(B))


# ---------------------------------------------------------------- image de contrôle

def planche(chemin, objets, niv=0, colonnes=None, larg=1500, teinte=(0.75, 0.16, 0.1)):
    """Rendu Workbench de tous les objets côte à côte, chacun ramené à la même taille."""
    colonnes = colonnes or min(6, max(2, len(objets)))
    sc = bpy.context.scene
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o)
    lignes = math.ceil(len(objets) / colonnes)
    for k, (nom, L) in enumerate(objets.items()):
        o = L[min(niv, len(L) - 1)]
        P, c = o["P"], 1.0 / max(np.ptp(o["P"], axis=0).max(), 1e-3)
        me = bpy.data.meshes.new(nom)
        me.from_pydata(((P - [(P[:, 0].min() + P[:, 0].max()) / 2, (P[:, 1].min() + P[:, 1].max()) / 2, P[:, 2].min()]) * c * 1.05).tolist(), [], o["I"].tolist())
        me.normals_split_custom_set_from_vertices(o["N"].tolist())
        col = me.color_attributes.new("c", "FLOAT_COLOR", "POINT")
        for i, (m, a) in enumerate(zip(o["K"], o["ao"])):
            q = o["mats"][m]
            rgb = [(v / 255) ** 2.2 for v in q[:3]]
            if q[3]:
                rgb = [a_ * b_ for a_, b_ in zip(rgb, teinte)]
            col.data[i].color = [v * (0.35 + 0.65 * a) for v in rgb] + [1]
        ob = bpy.data.objects.new(nom, me)
        ob.location = ((k % colonnes) * 1.35, 0, -(k // colonnes) * 1.45)
        ob.rotation_euler = (0, 0, -0.75)
        sc.collection.objects.link(ob)
    cam = bpy.data.cameras.new("c"); cam.type = "ORTHO"; cam.ortho_scale = colonnes * 1.35
    oc = bpy.data.objects.new("c", cam)
    oc.location = ((colonnes - 1) * 0.675, -20, -(lignes - 1) * 0.725 + 0.35 + 5.2)
    oc.rotation_euler = (PI / 2 - 0.255, 0, 0)
    sc.collection.objects.link(oc); sc.camera = oc
    sc.render.engine = "BLENDER_WORKBENCH"
    s = sc.display.shading
    s.light, s.color_type, s.show_cavity, s.show_shadows = "STUDIO", "VERTEX", False, False
    s.background_type, s.background_color = "VIEWPORT", (0.55, 0.62, 0.68)
    sc.render.resolution_x, sc.render.resolution_y = larg, int(larg * (lignes * 1.45 + 0.15) / (colonnes * 1.35))
    sc.render.filepath = chemin
    sc.view_settings.view_transform = "Standard"
    bpy.ops.render.render(write_still=True)
