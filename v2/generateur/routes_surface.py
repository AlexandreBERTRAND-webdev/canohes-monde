"""Surfaces de chaussée : bandes régulières le long des routes, carrefours raccordés par des courbes, îlots, trottoirs.

- bande : partie d'un tronçon où la route est seule maîtresse de sa surface ; maillée en quadrilatères, marquage dessiné par le jeu.
- raccord : reste de la chaussée (débouchés, congés d'angle, coeur des carrefours) ; maillé par triangulation de Delaunay contrainte.
- tout est calculé sur le bloc et 40 m autour, puis coupé exactement au bord du bloc au moment du maillage."""
import math
import os
import sys
import numpy as np
import shapely
from scipy.spatial import cKDTree
from shapely.geometry import LineString, Point, Polygon, box
import roulable
from nature_outils import lis
from routes_reseau import PISTE

sys.path.append(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "departement"))      # relevé des clôtures (clotures.py)

BORD = 40.0                                                     # débord de calcul autour du bloc, en m
R_CONGE = {1: 12.0, 2: 10.0, 3: 8.0, 4: 7.0, 5: 4.5, 6: 3.0}    # rayon des congés d'angle selon l'importance
L_TROTTOIR = {1: 2.2, 2: 2.2, 3: 2.1, 4: 1.9, 5: 1.6, 6: 1.5}   # largeur d'un trottoir selon l'importance de la rue
RUELLE = 3.7                                                    # chaussée en dessous de laquelle une petite rue n'a pas de trottoir : sol continu de mur à mur
FIN = 1.3                                                       # longueur de la pente qui termine un trottoir
DEVANT, DEVANT_RUELLE, POCHE = 4.2, 3.0, 25.0                    # espace entre le trottoir (ou une ruelle sans trottoir) et un mur qui appartient encore à la rue
PORTEE = 6.3                                                    # un trottoir ne s'éloigne pas plus de la chaussée : au-delà, sa hauteur n'est plus connue


# ---------------------------------------------------------------- stations

def simplifie(v):
    """Indices des points à garder : tracé à 2 cm près, hauteur des deux bords à 6 mm près (Douglas-Peucker), un peu moins fin là où l'on roule doucement."""
    n = len(v.S); tol = (0.015, 0.006) if v.imp <= 3 or not v.urb and v.n < 5 else (0.025, 0.011)
    force = {0, n - 1} | {k for k in range(1, n) if v.cede[k] != v.cede[k - 1]} | {k - 1 for k in range(1, n) if v.cede[k] != v.cede[k - 1]}
    Q = np.column_stack([v.P / tol[0], v.Z / tol[1], v.dv * v.hw / tol[1], v.hw / 0.02])
    garde, pile = set(force), []
    f = sorted(force)
    pile += list(zip(f[:-1], f[1:]))
    while pile:
        a, b = pile.pop()
        if b - a < 2:
            continue
        t = ((v.S[a + 1:b] - v.S[a]) / max(v.S[b] - v.S[a], 1e-6))[:, None]
        e = np.abs(Q[a + 1:b] - (Q[a] + (Q[b] - Q[a]) * t))
        e = np.maximum(np.hypot(e[:, 0], e[:, 1]), e[:, 2:].max(1))
        k = int(e.argmax())
        if e[k] > 1 or v.S[b] - v.S[a] > 60:
            k = a + 1 + k if e[k] > 1 else (a + b) // 2
            garde.add(k)
            pile += [(a, k), (k, b)]
    return np.array(sorted(garde))


def _affine(v, m=3):
    """Subdivise chaque intervalle en m par une cubique d'Hermite : les virages serrés deviennent vraiment ronds."""
    n = len(v.S)
    if n < 2 or v.S[-1] < 1.0:
        return
    k = np.repeat(np.arange(n - 1), m); u = np.tile(np.arange(m) / m, n - 1)
    k = np.r_[k, n - 2]; u = np.r_[u, 1.0]
    h = (v.S[k + 1] - v.S[k])
    h00, h10, h01, h11 = 2 * u ** 3 - 3 * u ** 2 + 1, u ** 3 - 2 * u ** 2 + u, -2 * u ** 3 + 3 * u ** 2, u ** 3 - u ** 2
    cub = lambda f, d: h00 * f[k] + h10 * h * d[k] + h01 * f[k + 1] + h11 * h * d[k + 1]
    lin = lambda f: f[k] * (1 - u) + f[k + 1] * u
    P = np.column_stack([cub(v.P[:, 0], v.T[:, 0]), cub(v.P[:, 1], v.T[:, 1])])
    Z = cub(v.Z, np.gradient(v.Z, np.maximum(v.S, np.arange(n) * 1e-6)))
    T = np.column_stack([lin(v.T[:, 0]), lin(v.T[:, 1])]); T /= np.hypot(*T.T)[:, None] + 1e-9
    v.dv, v.hw, v.kap = lin(v.dv), lin(v.hw), lin(v.kap)
    v.cede = v.cede[k] & v.cede[k + 1] | (v.cede[k] & (u == 0)) | (v.cede[k + 1] & (u == 1))
    v.chez = np.where(u < 0.5, v.chez[k], v.chez[k + 1])
    v.P, v.Z, v.T, v.N = P, Z, T, np.column_stack([-T[:, 1], T[:, 0]])
    v.S = np.r_[0, np.cumsum(np.hypot(*np.diff(P, axis=0).T))]


def pose_stations(v):
    """Garde les stations utiles et recale tous les points intermédiaires sur les cordes : dessin, export et relief lisent la même route."""
    _affine(v)
    st = simplifie(v)
    garde = np.unique(np.r_[st, np.arange(0, len(v.S), 3)])     # stations et un point tous les 2,5 m environ
    s = v.S[st]
    s_ = v.S[garde]
    for nom in ("Z", "dv", "hw"):
        setattr(v, nom, np.interp(s_, s, getattr(v, nom)[st]))
    N = np.column_stack([np.interp(s_, s, v.N[st, k]) for k in (0, 1)])
    v.P = np.column_stack([np.interp(s_, s, v.P[st, k]) for k in (0, 1)])
    v.N = N / np.hypot(*N.T)[:, None]
    v.T = np.column_stack([v.N[:, 1], -v.N[:, 0]])
    v.kap, v.cede, v.chez, v.S = v.kap[garde], v.cede[garde], v.chez[garde], s_
    v.st = np.searchsorted(garde, st)


def ruban(P, N, hw):
    """Polygone d'un ruban ; réparé si le virage est plus serré que la demi-largeur."""
    q = Polygon(np.vstack([P + N * hw[:, None], (P - N * hw[:, None])[::-1]]))
    if q.is_valid and q.area > 0:
        return q
    g, d = P + N * hw[:, None], P - N * hw[:, None]
    return shapely.union_all([Polygon([d[k], d[k + 1], g[k + 1], g[k]]).convex_hull for k in range(len(P) - 1)])


class Hauteurs:
    """Hauteur de la chaussée en tout point proche d'une route : même mélange que le jeu, avec le dévers."""

    def __init__(self, voies):
        self.voies = voies
        self.P = np.concatenate([v.P for v in voies]); self.qui = np.concatenate([np.full(len(v.P), i) for i, v in enumerate(voies)])
        self.loc = np.concatenate([np.arange(len(v.P)) for v in voies])
        self.deb = np.r_[0, np.cumsum([len(v.P) for v in voies])]
        self.Z = np.concatenate([v.Z for v in voies]); self.dv = np.concatenate([v.dv for v in voies]); self.hw = np.concatenate([v.hw for v in voies])
        self.cede = np.concatenate([v.cede for v in voies]); self.N = np.concatenate([v.N for v in voies])
        self.arbre = cKDTree(self.P)

    def proches(self, Q, portee):
        """Pour chaque point et chaque route à moins de `portee` de son bord : (point, route, distance au bord, latéral, hauteur, maîtresse)."""
        Q = np.atleast_2d(np.asarray(Q, float))
        r = portee + self.hw.max() + 1.5
        m = cKDTree(Q).sparse_distance_matrix(self.arbre, r, output_type="ndarray")
        i, j, d = m["i"], m["j"], m["v"]
        ok = d < portee + self.hw[j] + 1.5
        i, j, d = i[ok], j[ok], d[ok]
        o = np.lexsort((d, self.qui[j], i)); i, j = i[o], j[o]
        if not len(i):
            z = np.zeros(0); return i, j, z, z, z, z.astype(bool)
        pr = np.r_[True, (np.diff(i) != 0) | (np.diff(self.qui[j]) != 0)]
        i, j = i[pr], j[pr]
        # projection sur les deux segments voisins du point le plus proche
        res = None
        for s in (-1, 0):
            a = j + s; b = a + 1
            bon = (a >= self.deb[self.qui[j]]) & (b < self.deb[self.qui[j] + 1])
            a = np.where(bon, a, j); b = np.where(bon, b, j)
            ab = self.P[b] - self.P[a]; L2 = (ab ** 2).sum(1) + 1e-12
            u = np.clip(((Q[i] - self.P[a]) * ab).sum(1) / L2, 0, 1)
            c = self.P[a] + ab * u[:, None]
            dist = np.hypot(*(Q[i] - c).T)
            n = self.N[a] * (1 - u)[:, None] + self.N[b] * u[:, None]
            lat = ((Q[i] - c) * n).sum(1)
            hw = self.hw[a] * (1 - u) + self.hw[b] * u
            z = self.Z[a] * (1 - u) + self.Z[b] * u + np.clip(lat, -hw - 1.5, hw + 1.5) * (self.dv[a] * (1 - u) + self.dv[b] * u)
            maitre = ~(self.cede[a] & self.cede[b])
            cur = [dist - hw, lat, z, maitre, dist]
            if res is None:
                res = cur
            else:
                mieux = bon & (dist < res[4])
                res = [np.where(mieux, x, y) for x, y in zip(cur, res)]
        return i, self.qui[j], np.maximum(res[0], 0), res[1], res[2], res[3]

    def z(self, Q, portee=6.0, defaut=None):
        """Hauteur de la chaussée prolongée aux points Q ; `defaut` (ou NaN) là où aucune route n'est proche."""
        Q = np.atleast_2d(np.asarray(Q, float))
        i, q, e, lat, z, m = self.proches(Q, portee)
        w = np.where(m & (e < 0.03), 1e4, 1.0) / (e + 0.03) ** 2
        sw = np.bincount(i, w, len(Q)); sz = np.bincount(i, w * z, len(Q))
        with np.errstate(invalid="ignore", divide="ignore"):
            r = sz / sw
        if defaut is not None:
            r = np.where(sw > 0, r, defaut)
        return r


class Surfaces:
    """Géométrie en plan de toute la voirie du bloc."""

    def __init__(self, ctx, res):
        self.ctx, self.res = ctx, res
        self.zone = box(-BORD, -BORD, ctx.COTE + BORD, ctx.COTE + BORD)
        self.voies = [v for v in res.voies if v.n <= PISTE and LineString(v.P).distance(self.zone) == 0] if res.voies else []
        for v in res.voies:
            pose_stations(v)
        rails = [v for v in res.voies if v.n > PISTE and v.niv == 0 and LineString(v.P).distance(self.zone) == 0]
        self.rails = Hauteurs(rails) if rails else None
        self.plateforme = shapely.union_all([LineString(v.P).buffer(v.l / 2 + 0.8) for v in rails]) if rails else Polygon()
        self.haut = {}
        self.bandes, self.S, self.R, self.E = {}, {}, {}, {}
        for niv in sorted({v.niv for v in self.voies}):
            self._niveau(niv)
        self.E0 = self.E.get(0, Polygon())
        self.trottoirs = self.bords = self.accotements = self.contour0 = Polygon()
        self.fins = []
        self.ilots = []
        if not self.E0.is_empty:
            self._ilots()
            self.contour0 = self.E0.simplify(0.04)              # contour allégé pour tout ce qui borde la chaussée (recouvrement de 5 cm)
            self._trottoirs()
            self._accotements()

    # ---- chaussée ----
    def _niveau(self, niv):
        voies = [v for v in self.voies if v.niv == niv]
        self.haut[niv] = Hauteurs(voies)
        bandes, polys, reste = [], [], []
        for v in voies:
            for a, b, cede in self._series(v):
                q = ruban(v.P[a:b + 1], v.N[a:b + 1], v.hw[a:b + 1])
                if cede:
                    reste.append(q)
                else:
                    bandes.append((v, a, b)); polys.append(q)
        S = shapely.union_all(polys) if polys else Polygon()
        reste += roulable.hors_maisons(self.ctx, self._carrefours(niv)) if niv == 0 else self._carrefours(niv)
        R = shapely.union_all(reste).difference(S) if reste else Polygon()
        R = shapely.union_all([q for q in getattr(R, "geoms", [R]) if q.geom_type == "Polygon" and q.area > 0.03 and q.buffer(-0.01).area > 0.01])
        self.bandes[niv], self.S[niv], self.R[niv] = bandes, S, R
        E = shapely.union_all([S, R]).buffer(0.02, join_style="mitre").buffer(-0.02, join_style="mitre")
        self.E[niv] = E

    @staticmethod
    def _series(v):
        """Découpe un tronçon en suites de points (début, fin, cède) ; les miettes de moins de 3 m cèdent aussi."""
        c = v.cede.copy(); n = len(c)
        k = 0
        while k < n:                                            # bandes trop courtes entre deux zones cédées
            m = k
            while m + 1 < n and c[m + 1] == c[k]:
                m += 1
            if not c[k] and c.any() and v.S[min(n - 1, m + 1)] - v.S[max(0, k - 1)] < 3.0:
                c[k:m + 1] = True
            k = m + 1
        res = []; a = 0
        for k in range(1, n):                                   # une maille cède si l'une de ses extrémités cède
            t = c[k] or c[k - 1]
            if k == 1:
                cour = t
            elif t != cour:
                res.append((a, k - 1, cour)); a, cour = k - 1, t
        if n > 1:
            res.append((a, n - 1, cour))
        return res

    def branche(self, v, bout, D):
        """Points de la route en partant d'une extrémité, sur D mètres, en continuant sur la file."""
        P, N, hw = [], [], []
        reste, vus = D, set()
        while v is not None and v.rang not in vus:
            vus.add(v.rang)
            sl = slice(None) if bout == 0 else slice(None, None, -1)
            s = v.S if bout == 0 else v.S[-1] - v.S[::-1]
            m = max(2, int((s <= reste).sum()))
            P.append(v.P[sl][:m]); N.append(v.N[sl][:m] * (1 if bout == 0 else -1)); hw.append(v.hw[sl][:m])
            reste -= s[-1]
            if reste <= 1 or m < len(s):
                break
            fin = v.bouts[1 - bout]; suiv = None                # voie suivante de la même file
            for w, b in self.res.noeuds[fin]:
                if w.file == v.file and w is not v:
                    suiv = (w, b)
            v, bout = suiv if suiv else (None, 0)
        return np.concatenate(P), np.concatenate(N), np.concatenate(hw)

    def _anneaux(self, niv):
        """Milieu des ronds-points, d'après les seuls tronçons de rond-point de la BD TOPO (n = 4) : [(tour de l'anneau, vide laissé par sa chaussée)]. Reste juste là où
        `giratoires` se tait : anneau ovale, coupé en deux par une rue, ou fait de tronçons de largeurs différentes."""
        if not hasattr(self, "_tours"):
            self._tours = {}
        if niv not in self._tours:
            V = [v for v in self.res.voies if v.n == 4 and v.niv == niv]
            Q = list(shapely.get_parts(shapely.polygonize([LineString(v.P) for v in V]))) if V else []
            bande = shapely.union_all([ruban(v.P, v.N, v.hw) for v in V]) if Q else Polygon()
            self._tours[niv] = [(q, q.difference(bande)) for q in Q if q.area < 20000]
        return self._tours[niv]

    def _carrefours(self, niv):
        """Congés d'angle (fermeture morphologique entre deux branches voisines) et disque central des carrefours. Ni l'un ni l'autre ne bouche le milieu d'un rond-point."""
        out = []
        for cle, q in self.res.noeuds.items():
            q = [(v, b) for v, b in q if v.niv == niv and v.n < PISTE]
            if len(q) < 2:
                continue
            c = q[0][0].P[0 if q[0][1] == 0 else -1]
            if not self.zone.contains(Point(c)):
                continue
            anneau = [(v, b) for v, b in q if v.n == 4]          # sur un giratoire, le disque ne mord pas sur l'îlot central
            rmin = min(max(v.hw[0 if b == 0 else -1] for v, b in anneau or q), 5.0)
            if len(q) == 2:
                a, b = (v.T[0] if bo == 0 else -v.T[-1] for v, bo in q)
                if a @ b > -0.8:                                # coude franc entre deux rues : on arrondit l'extérieur
                    out.append(Point(c).buffer(rmin, quad_segs=6))
                continue
            out.append(Point(c).buffer(rmin * 0.98, quad_segs=6))
            br = []
            for v, b in q:
                P, N, hw = self.branche(v, b, 34.0)
                k = min(len(P) - 1, 5)
                u = P[k] - P[0]
                br.append((math.atan2(u[1], u[0]), v, P, N, hw))
            br.sort(key=lambda t: t[0])
            for i in range(len(br)):
                (a0, v, P, N, hw), (a1, w, P2, N2, hw2) = br[i], br[(i + 1) % len(br)]
                ang = (a1 - a0) % (2 * math.pi)
                if ang > math.radians(165) or ang < math.radians(8):
                    continue
                r = min(R_CONGE[max(v.imp, w.imp)], 13.0 * math.tan(ang / 2)) if min(v.n, w.n) < 5 or v.n == w.n else 3.0
                U = shapely.union_all([ruban(P, N, hw), ruban(P2, N2, hw2)])
                qs = 5 if r < 6 else 7
                F = U.buffer(r, quad_segs=qs).buffer(-r, quad_segs=qs).difference(U.buffer(0.005))
                for g in getattr(F, "geoms", [F]):
                    if g.geom_type == "Polygon" and g.area > 0.05 and g.distance(Point(c)) < 16 and Point(c).hausdorff_distance(g) < 30:
                        out.append(g.buffer(0.02, join_style="mitre"))
        vide = shapely.union_all([v for _, v in self._anneaux(niv)] or [Polygon()])
        if not vide.is_empty and out:
            shapely.prepare(vide)
            out = [q for g in out for q in (shapely.get_parts(g.difference(vide)) if shapely.intersects(vide, g) else (g,)) if q.geom_type == "Polygon" and q.area > 0.01]
        return out

    # ---- îlots ----
    def _ilots(self):
        """Trous de la chaussée au sol : îlots de carrefour, centre des giratoires, terre-pleins.
        `plein` : l'îlot est entièrement dessiné ici ; sinon seule sa bordure l'est, le milieu reste au terrain et à la végétation."""
        ctx = self.ctx
        bati = [g for g, _ in ctx.couche("batiment")]
        arbre = shapely.STRtree(bati) if bati else None
        rapides = [LineString(v.P) for v in self.voies if v.niv == 0 and v.sens and v.n in (1, 2) and (v.n == 2 or v.vit >= 65)]
        rapides = shapely.union_all(rapides) if rapides else None
        pleins, self.peints = [], []
        for q in [q for q in getattr(self.E0, "geoms", [self.E0]) if q.geom_type == "Polygon"]:
            trous = []
            for h in q.interiors:
                t = Polygon(h)
                if t.area < 5.0 or t.buffer(-0.45).is_empty:     # trop petit pour un îlot : de l'enrobé, peint
                    if t.length < 60:
                        self.peints.append(t)
                    continue
                trous.append(h)
                larg = 2 * t.area / t.length
                if t.area > 9000 or (arbre is not None and len(arbre.query(t, predicate="intersects"))):
                    continue
                gi = next((g for g in self.res.giratoires if t.contains(Point(g["c"]))), None) or self._petit_giratoire(t)
                if gi is not None and t.area < math.pi * gi["r"] ** 2 * 1.1:
                    t = t.simplify(0.03); self.ilots.append(dict(poly=t, genre="giratoire", g=gi, plein=gi["r"] < 32))
                elif larg < 9 and rapides is not None and t.distance(rapides) < 9 and t.length > 60:
                    self.ilots.append(dict(poly=t, genre="separateur", plein=larg < 4.5))
                elif t.area < 160 or (larg < 2.6 and t.area < 2500):
                    self.ilots.append(dict(poly=t, genre="ilot", plein=True, ras=self._pastille(t)))
                elif t.area < 700 or larg < 7:
                    self.ilots.append(dict(poly=t, genre="terreplein", plein=False))
            pleins.append(Polygon(q.exterior, trous))
        bouche = shapely.union_all(pleins).difference(self.E0)
        if not bouche.is_empty:                                 # les trous rebouchés rejoignent les raccords
            self.R[0] = shapely.union_all([self.R[0], bouche.buffer(0.01, join_style="mitre")]).difference(self.S[0])
            self.E0 = self.E[0] = shapely.union_all(pleins)

    def _anneau_de(self, t):
        return next((q for q, _ in self._anneaux(0) if q.contains(t.representative_point()) and t.contains(q.centroid)), None)

    def _petit_giratoire(self, t):
        """Rond-point qui n'est pas un cercle parfait : son milieu est un îlot central comme les autres."""
        q = self._anneau_de(t) if 45 <= t.area <= 1500 else None
        return None if q is None else dict(c=np.array(q.centroid.coords[0]), r=math.sqrt(q.area / math.pi))

    def _pastille(self, t):
        """Mini rond-point dont l'axe tourne à moins de 5,6 m : aucune voiture n'en fait le tour sans mordre au milieu. Son centre est une pastille de béton au ras de la chaussée, que l'on franchit."""
        q = self._anneau_de(t) if t.area < 45 else None
        return None if q is None else q.area < math.pi * 5.6 ** 2      # None : ce n'est pas un rond-point

    # ---- trottoirs et bords de rue ----
    def _habite(self, v):
        """Portions d'une rue bordées de bâtiments : (début, fin). Une route de montagne classée « urbaine » n'a pas de trottoir."""
        f = np.flatnonzero(np.diff(np.r_[0, self.habite(v).astype(int), 0]))
        return [(a, b - 1) for a, b in zip(f[::2], f[1::2]) if b - a > 1]

    def habite(self, v):
        """Pour chaque point de la voie : classée urbaine et vraiment bordée de bâtiments ?"""
        if not hasattr(v, "_hab"):
            v._hab = self._bordee(v) if v.urb else np.zeros(len(v.S), bool)
        return v._hab

    def _bordee(self, v):
        if not hasattr(self, "_batis"):
            b = [g for g, _ in self.ctx.couche("batiment")]
            self._batis = shapely.STRtree(b) if b else None
        if self._batis is None:
            return np.zeros(len(v.S), bool)
        k = np.unique(np.r_[np.arange(0, len(v.S), 4), len(v.S) - 1])
        i, _ = self._batis.query(shapely.points(v.P[k]), predicate="dwithin", distance=32.0)
        n = np.bincount(i, minlength=len(k))
        d = np.abs(v.S[k][:, None] - v.S[k][None]) < 45          # au moins deux maisons proches dans les 45 m
        dense = (d * np.minimum(n, 3)[None]).max(1) >= 2
        return np.interp(np.arange(len(v.S)), k, dense.astype(float)) > 0.5

    def _ruelle(self, v):
        """Vieille rue étroite ou très en pente : ni bordure ni trottoir, le sol va d'un mur à l'autre."""
        if v.imp < 5 or v.n != 0:
            return False
        return v.l <= RUELLE or float(np.percentile(np.abs(v.pente), 60)) > 0.13

    def _trottoirs(self):
        """Trottoirs en agglomération : l'espace public (hors parcelles du cadastre) le long de la chaussée, large de 1,5 à 2,2 m, élargi jusqu'à la
        façade quand elle est juste derrière. Les ruelles gardent un sol continu (`bords`)."""
        self.fins = []
        urb = [v for v in self.voies if v.niv == 0 and v.urb and v.n in (0, 1, 3, 4)]
        parc = [g for g, _ in self.ctx.couche("cadastre")]
        if not urb or not parc:
            return
        lots = {}                                               # largeur de trottoir (0 = ruelle) -> rubans des rues concernées
        for v in urb:
            larg = 0.0 if self._ruelle(v) else L_TROTTOIR[v.imp] if v.n != 4 else 1.8
            lots.setdefault(larg, []).extend(ruban(v.P[a:b + 1], v.N[a:b + 1], v.hw[a:b + 1] + max(larg, 1.4) + 1.2) for a, b in self._habite(v))
        lots = {k: shapely.union_all(q) for k, q in lots.items() if q}
        U = shapely.union_all(list(lots.values())) if lots else Polygon()
        if U.is_empty:
            return
        arbre = shapely.STRtree(parc)
        prises = shapely.union_all([parc[k] for k in np.unique(arbre.query(U, predicate="intersects"))]).simplify(0.15)
        ilots = shapely.union_all([i["poly"] for i in self.ilots]) if self.ilots else Polygon()
        chemins = shapely.union_all([ruban(v.P, v.N, v.hw + 0.3) for v in self.voies if v.niv == 0 and (v.n == 5 or v.esc)] or [Polygon()])
        rentre = self.contour0.buffer(-0.05, join_style="mitre")        # 5 cm sous le bord de l'enrobé : aucun jour possible
        libre = U.difference(prises).buffer(0.25, join_style="mitre").buffer(-0.25, join_style="mitre")      # pas de fente entre deux parcelles
        libre = libre.difference(shapely.union_all([rentre, ilots, chemins, self.plateforme, self._bouches()])).intersection(self.zone)
        T = []
        for larg, u in lots.items():
            if larg:
                net = self.contour0.buffer(larg, quad_segs=3)
                reste = libre.intersection(self.contour0.buffer(larg + 1.0, quad_segs=3)).difference(net)
                fin = reste.difference(reste.buffer(-0.48, quad_segs=2).buffer(0.55, quad_segs=2))      # languette avant la façade : le trottoir la prend
                T.append(shapely.union_all([libre.intersection(net), fin]).intersection(u))
        T = shapely.union_all(T) if T else Polygon()
        T = T.buffer(0.03, join_style="mitre").buffer(-0.03, join_style="mitre").intersection(libre)
        T = T.buffer(-0.42, quad_segs=2).buffer(0.42, quad_segs=2).intersection(T)
        self.trottoirs = self._propre(self._allege(T, 0.25), 3.5)
        self._fins(prises)
        B = libre.intersection(self.contour0.buffer(1.5 if 0.0 in lots else 1.2, quad_segs=2)).difference(self.trottoirs.buffer(0.01, join_style="mitre"))
        self.bords = self._propre(self._allege(B, 0.18, self.trottoirs), 0.4)       # ruelles et restes étroits : la rue va jusqu'au mur
        self._jusqu_aux_murs(U, shapely.union_all([rentre, ilots, chemins, self.plateforme, self._bouches()]))

    def _jusqu_aux_murs(self, U, pris):
        """Le trottoir, ou le sol d'une ruelle, va jusqu'à la façade ou à la clôture quand l'espace est étroit : en ville, cette bande n'est ni de la terre ni de l'herbe.
        Partout où un mur regarde la rue de près, sans rien entre les deux ; sauf une plate-bande que l'infrarouge montre, un parking, ou un sol trop haut ou trop bas."""
        import clotures
        import nature_sol_dur as N
        from routes_maille import Contour, segments
        if not hasattr(self, "_bord0"):
            self._bord0 = Contour(self.contour0)
        ctx = self.ctx; e = N.lecture(ctx); bati = [shapely.force_2d(g) for g, _ in ctx.couche("batiment")]
        R = clotures.lis(ctx.COM, ctx.ix, ctx.iy); C = shapely.linestrings(R["segments"].reshape(-1, 2, 2)) if R is not None and len(R["segments"]) else np.zeros(0, object)
        autour = U.buffer(DEVANT); shapely.prepare(autour); B = [g for g in bati if autour.intersects(g)]; C = C[shapely.intersects(autour, C)] if len(C) else C
        if not B and not len(C):
            return
        # points le long des murs, tous les 1,2 m, et direction du dehors ; une clôture a deux côtés
        A, D = [], []
        for q in shapely.orient_polygons(shapely.get_parts(B)) if B else ():
            c = shapely.get_coordinates(q.exterior); A.append(c[:-1]); D.append(c[1:])
        for c in shapely.get_coordinates(C).reshape(-1, 2, 2):
            A += [c[:1], c[1:]]; D += [c[1:], c[:1]]
        A, D = np.concatenate(A), np.concatenate(D); lg = np.hypot(*(D - A).T); ok = lg > 0.8; A, D, lg = A[ok], D[ok], lg[ok]
        n = np.maximum(1, np.ceil(lg / 1.2).astype(int)); i = np.repeat(np.arange(len(A)), n + 1); f = np.concatenate([np.linspace(0, 1, m + 1) for m in n]) if len(n) else np.zeros(0)
        P = A[i] + (D[i] - A[i]) * f[:, None]; u = ((D - A) / lg[:, None])[i]; nn = np.column_stack([u[:, 1], -u[:, 0]])
        murs = shapely.STRtree(B + list(C)); dans = np.flatnonzero((self._bord0(P) < PORTEE) & shapely.contains_xy(autour, *P.T)); ajout = {}
        for nom, base, portee in (("trottoirs", self.trottoirs, DEVANT), ("bords", shapely.union_all([self.contour0.intersection(U.buffer(1.0)), self.bords]), DEVANT_RUELLE)):
            if base.is_empty:
                continue
            L = segments(base); (a, b), d = shapely.STRtree(shapely.linestrings(L)).query_nearest(shapely.points(P[dans]), max_distance=portee, return_distance=True, all_matches=False)
            k = dans[a]; L0, w = L[b, 0], L[b, 1] - L[b, 0]; q = L0 + w * np.clip(((P[k] - L0) * w).sum(1) / np.maximum((w * w).sum(1), 1e-9), 0, 1)[:, None]
            v = q - P[k]; droit = (v * nn[k]).sum(1); bon = (droit > 0.35 * d) & (d > 0.12) & (self._bord0(q) < PORTEE - 0.6)
            k, q, v, d = k[bon], q[bon], v[bon], d[bon]
            if not len(k):
                continue
            m = P[k] + v * 0.5; g = lambda a, w: lis(ctx, a, w[:, 0], w[:, 1], 2.0, 0); vert = (g(e.nd, m) > 0.2) & (d > 1.2) | (g(e.nd, m) > 0.12) & (g(e.k, m) == N.VEG) & (d > 1.2)
            zr = self.haut[0].z(q, 7.0, np.nan); plat = np.abs(ctx.zsol(m) - zr) < 0.25 + 0.06 * d; ras = P[k] + v / d[:, None] * 0.25                # le trait part du pied du mur : tout autre mur le coupe
            s, _ = murs.query(shapely.linestrings(np.stack([ras, q + v / d[:, None] * -0.05], 1)), predicate="intersects"); coupe = np.zeros(len(k), bool); coupe[s] = True
            bon = ~vert & np.nan_to_num(plat, nan=False).astype(bool) & ~coupe & (g(e.ids, m) == 0)
            t = np.full(len(P), -1); t[k[bon]] = np.flatnonzero(bon); j = np.flatnonzero((t[:-1] >= 0) & (t[1:] >= 0) & (i[:-1] == i[1:])); x, y = t[j], t[j + 1]
            serre = np.hypot(*(q[x] - q[y]).T) < 2.5; j, x, y = j[serre], x[serre], y[serre]
            if len(j):                                          # 15 cm sous le mur et sous le bord du trottoir : aucun jour
                e_ = lambda w: v[w] / d[w][:, None] * 0.15
                Z = shapely.polygons(np.stack([P[j] - e_(x), P[j + 1] - e_(y), q[y] + e_(y), q[x] + e_(x)], 1)); ajout[nom] = shapely.union_all(Z[shapely.is_valid(Z)])
        avant = self.trottoirs.area, self.bords.area; T = ajout.get("trottoirs", Polygon())
        if not T.is_empty:
            T = T.buffer(0.2, join_style="mitre").buffer(-0.5, join_style="mitre").buffer(0.3, join_style="mitre", mitre_limit=2).simplify(0.06).difference(shapely.union_all([pris, self.bords])); T = shapely.union_all([self.trottoirs, T])      # `pris` laisse 5 cm sous l'enrobé
            # poches fermées entre le trottoir et les murs : angles de rue, décrochements de façade
            reste = autour.difference(shapely.union_all([T, self.bords, pris, self.contour0] + B + list(shapely.buffer(C, 0.1, quad_segs=1, cap_style="square")))); bord = autour.boundary; shapely.prepare(bord); shapely.prepare(T)
            reste = [q for q in shapely.get_parts(reste) if 0.02 < q.area < POCHE and T.dwithin(q, 0.02) and not bord.dwithin(q, 0.05)]
            if reste:
                m = shapely.get_coordinates(shapely.point_on_surface(reste)); vert = lis(ctx, e.nd, m[:, 0], m[:, 1], 2.0, 0) > 0.2; T = shapely.union_all([T] + [q.buffer(0.03, join_style="mitre") for q, v in zip(reste, vert) if not v])
            self.trottoirs = self._propre(self._allege(T.difference(shapely.union_all([pris, self.bords])), 0.12), 3.5)
        b = ajout.get("bords", Polygon())
        if not b.is_empty:
            hors = shapely.union_all([pris, self.trottoirs.buffer(0.01, join_style="mitre")]); b = b.buffer(0.1, join_style="mitre").buffer(-0.1, join_style="mitre").simplify(0.06)
            self.bords = self._propre(shapely.union_all([self.bords, b.difference(hors)]), 0.4)
        ctx.journal(f"trottoirs prolongés jusqu'aux murs : {self.trottoirs.area - avant[0]:.0f} m2, sols de ruelle : {self.bords.area - avant[1]:.0f} m2")

    def _fins(self, prises):
        """Bouts de trottoir en travers (ni contre la chaussée, ni contre une propriété) : le trottoir y descend en pente jusqu'à la rue."""
        from routes_maille import Contour, segments
        L = segments(self.trottoirs)
        if not len(L):
            return
        d0, d1 = self._bord0(L[:, 0]), self._bord0(L[:, 1])
        lg = np.hypot(*(L[:, 1] - L[:, 0]).T)
        k = (np.abs(d0 - d1) > 0.6 * lg) & (lg > 0.4) & (np.minimum(d0, d1) < 0.9)
        if k.any():
            mur = Contour(prises)
            k[k] = mur(L[k].mean(1)) > 0.3
        self.fins = [(a, b) for a, b in L[k]]

    def _allege(self, g, tol, autre=None):
        """Simplifie le contour d'un polygone, sauf le long de la chaussée et du polygone `autre`, où il doit rester exact."""
        if g.is_empty:
            return g
        from routes_maille import Contour
        if not hasattr(self, "_bord0"):
            self._bord0 = Contour(self.contour0)
        voisin = Contour(autre) if autre is not None and not autre.is_empty else None
        def anneau(r):
            c = shapely.get_coordinates(r.simplify(0.03))[:-1]; colle = self._bord0(c) < 0.09
            if len(c) < 3:
                return c
            if voisin is not None:
                colle |= voisin(c) < 0.1
            if not colle.any():
                return shapely.get_coordinates(LineString(np.r_[c, c[:1]]).simplify(tol, preserve_topology=False))
            k0 = int(np.argmax(colle)); c, colle = np.roll(c, -k0, 0), np.roll(colle, -k0); c = np.r_[c, c[:1]]; colle = np.r_[colle, True]
            fixe = np.flatnonzero(colle); out = [c[:1]]
            for a, b in zip(fixe[:-1], fixe[1:]):
                out.append(c[a + 1:b + 1] if b - a < 2 else shapely.get_coordinates(LineString(c[a:b + 1]).simplify(tol, preserve_topology=False))[1:])
            return np.concatenate(out)
        P = []
        for q in getattr(g, "geoms", [g]):
            if q.geom_type == "Polygon" and q.area > 0.05:
                e = anneau(q.exterior); T = [anneau(r) for r in q.interiors]
                if len(e) >= 4:
                    p = Polygon(e, [t for t in T if len(t) >= 4 and Polygon(t).area > 0.3])
                    P.append(p if p.is_valid else shapely.make_valid(p))
        return shapely.union_all(P)

    @staticmethod
    def _propre(g, aire):
        return shapely.union_all([q for q in getattr(g, "geoms", [g]) if q.geom_type == "Polygon" and q.area > aire]) if not g.is_empty else Polygon()

    def _bouches(self):
        """Entrées des passages souterrains : ni trottoir ni accotement en travers de la route."""
        return shapely.union_all([ruban(v.P[k], v.N[k], v.hw[k] + 0.6) for v in self.voies if v.niv < 0 for k in (slice(0, 3), slice(-3, None)) if len(v.P) > 1] or [Polygon()])

    def _accotements(self):
        """Bande de 1,3 m le long des routes hors agglomération : raccorde l'enrobé au terrain. En ville, une simple jupe suffit (voir routes_maille)."""
        self.urbain = shapely.union_all([ruban(v.P[a:b + 1], v.N[a:b + 1], v.hw[a:b + 1] + 2.5) for v in self.voies if v.niv == 0 and v.urb and not v.esc for a, b in self._habite(v)] or [Polygon()])
        ponts = shapely.union_all([self.E[n] for n in self.E if n > 0] or [Polygon()])
        autres = [self.contour0.buffer(-0.06, join_style="mitre"), self.trottoirs, self.bords, ponts, self.urbain, self.plateforme, self._bouches()] + [i["poly"] for i in self.ilots]
        A = self.contour0.buffer(1.3, quad_segs=2).difference(shapely.union_all(autres)).intersection(self.zone)
        self.accotements = self._propre(self._allege(A, 0.12, self.trottoirs), 0.05)
