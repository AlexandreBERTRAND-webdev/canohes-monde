"""Pose au bord des routes du bloc : calage sur la vraie chaussée, recherche d'une place libre. Partagé par panneaux.py et decor.py."""
import math
import numpy as np
import shapely
from shapely.geometry import LineString, Point


class Bords:
    """Chaussées du bloc (ctx.meta["routes"]) et obstacles, pour poser des objets sur les bas-côtés et les trottoirs."""

    def __init__(self, ctx):
        self.ctx = ctx
        self.R = [r for r in ctx.meta.get("routes", []) if r["n"] < 5 and len(r["p"]) >= 6]
        self.P = [np.array(r["p"], float).reshape(-1, 3) for r in self.R]
        self.lignes = [LineString(p[:, :2]) for p in self.P]
        self.chaussees = [ln.buffer(r["l"] / 2, cap_style="flat") for ln, r in zip(self.lignes, self.R)]
        self.arbre = shapely.STRtree(self.lignes) if self.R else None
        self.arbre_c = shapely.STRtree(self.chaussees) if self.R else None
        self.enrobe = getattr(getattr(ctx, "voirie", None), "E0", None)      # vraie surface roulable (Routes) : carrefours élargis compris
        if self.enrobe is not None:
            shapely.prepare(self.enrobe)
        self.poses = []                                             # (x, y) des supports déjà posés
        self.grille = {}
        self._murs()

    def _murs(self):
        """Emprises des bâtiments, telles que le domaine Bâtiments les a retenues si elles sont disponibles."""
        b = getattr(self.ctx, "_bati", None)
        G = [q.g for q in b] if b else [q for g, _ in self.ctx.couche("batiment") for q in getattr(g, "geoms", [g])]
        self.bati = [shapely.force_2d(g) for g in G if not g.is_empty]
        self.arbre_b = shapely.STRtree(self.bati) if self.bati else None

    # ---- routes ----
    def route(self, x, y, cap=None, r=9.0, niv=None):
        """Route la plus proche, de même direction si cap est donné : (indice, abscisse, distance) ou None."""
        if self.arbre is None:
            return None
        p, best = Point(x, y), None
        for i in self.arbre.query(p, predicate="dwithin", distance=r):
            if niv is not None and self.R[i]["niv"] != niv:
                continue
            ln = self.lignes[i]
            s = ln.project(p)
            d = ln.distance(p)
            if cap is not None:
                c = self.cap(i, s)
                if abs(math.cos(c - cap)) < 0.72:
                    continue
                if self.R[i]["s"] and math.cos(c - cap) * self.R[i]["s"] < 0:
                    d += 4                                          # sens unique opposé : seulement faute de mieux
            if best is None or d < best[2]:
                best = (int(i), s, d)
        return best

    def cap(self, i, s):
        ln = self.lignes[i]
        a, b = (ln.interpolate(min(max(s + e, 0), ln.length)) for e in (-1.5, 1.5))
        return math.atan2(b.y - a.y, b.x - a.x)

    def zroute(self, i, s):
        P = self.P[i]
        S = np.r_[0, np.cumsum(np.hypot(*np.diff(P[:, :2], axis=0).T))]
        return float(np.interp(s, S, P[:, 2]))

    # ---- place libre ----
    def libre(self, x, y, marge=0.3, mur=0.35, voisin=1.1):
        """Ni sur une chaussée, ni dans un mur, ni sur un autre support."""
        c = self.ctx
        if not (0 <= x < c.COTE and 0 <= y < c.COTE):
            return False
        for i, j in ((0, 0), (mur, 0), (-mur, 0), (0, mur), (0, -mur)):
            r, k = int(c.COTE - (y + j)), int(x + i)
            if 0 <= r < c.COTE and 0 <= k < c.COTE and c.occ[r, k]:
                return False
        p = Point(x, y)
        if self.arbre_c is not None:
            for i in self.arbre_c.query(p, predicate="dwithin", distance=marge):
                if self.R[i]["niv"] == 0:
                    return False
        if self.sur_enrobe(x, y, marge):
            return False
        return not self.voisins(x, y, voisin)

    def voisins(self, x, y, r):
        """Vrai si un support est déjà posé à moins de r mètres (4 au plus)."""
        c = int(x // 4), int(y // 4)
        return any(math.hypot(a - x, b - y) < r for i in range(c[0] - 1, c[0] + 2) for j in range(c[1] - 1, c[1] + 2) for a, b in self.grille.get((i, j), ()))

    def contre_mur(self, x, y, mur=0.2, voisin=0.8, route=0.35):
        """Place pour un petit objet au pied d'une façade : `libre` juge au mètre près et y refuse tout, ici on mesure les vraies emprises."""
        c, p = self.ctx, Point(x, y)
        if not c.dedans(x, y) or self.voisins(x, y, voisin) or self.sur_enrobe(x, y, route):
            return False
        if self.arbre_b is not None and len(self.arbre_b.query(p, predicate="dwithin", distance=mur)):
            return False
        return self.arbre_c is None or not any(self.R[i]["niv"] == 0 for i in self.arbre_c.query(p, predicate="dwithin", distance=route))

    def habite(self, x, y, r=55.0, mini=4):
        """Vrai s'il y a au moins `mini` bâtiments de plus de 40 m2 à moins de r mètres."""
        if self.arbre_b is None:
            return False
        return sum(self.bati[i].area > 40 for i in self.arbre_b.query(Point(x, y), predicate="dwithin", distance=r)) >= mini

    def sur_enrobe(self, x, y, marge=0.0):
        """Vrai si le point est sur la surface roulable, carrefours et congés compris (faux si Routes ne l'a pas fournie)."""
        return self.enrobe is not None and bool(shapely.dwithin(self.enrobe, Point(x, y), marge))

    def _recul(self, a, n, demi):
        """Distance de l'axe au bord réel de l'enrobé dans la direction n : la demi-largeur, ou plus loin dans l'évasement d'un carrefour."""
        if self.enrobe is None:
            return demi
        d = demi + np.arange(0.05, 7.1, 0.35)
        dans = shapely.contains_xy(self.enrobe, a.x + n[0] * d, a.y + n[1] * d)
        if dans.all():
            return 99.0                                             # on regarde dans une rue latérale
        return demi + max(0.0, 0.35 * int(np.argmin(dans)) - 0.1)

    def occupe(self, x, y):
        self.grille.setdefault((int(x // 4), int(y // 4)), []).append((x, y))

    def au_bord(self, x, y, cap, cote=0, ecarts=(0.7, 1.0, 1.4, 0.5, 2.0, 2.8), glisse=(0, -3, 3, -6, 6, -10), marge=0.3, voisin=1.1, vu=None):
        """Place libre au bord droit (cote 0) ou gauche (1) pour qui roule vers cap. Renvoie (x, y, z de la chaussée, cap de la route, urbain, indice, abscisse) ou None.
        vu(x, y, cap) : place bien visible ? Les autres ne servent qu'à défaut."""
        q = self.route(x, y, cap, niv=0) or self.route(x, y, cap)
        if q is None:
            return None
        i, s, _ = q
        ln, r = self.lignes[i], self.R[i]
        sens = 1 if math.cos(self.cap(i, s) - cap) > 0 else -1
        places = []
        for g in glisse:
            t = s + g * sens
            if 0 <= t <= ln.length:
                c = self.cap(i, t) + (0 if sens > 0 else math.pi)
                a = ln.interpolate(t)
                n = np.array([math.sin(c), -math.cos(c)]) * (1 if cote == 0 else -1)
                places.append((t, c, a, n, self._recul(a, n, r["l"] / 2)))
        defaut = None
        for mini, maxi in ((-1, 1.5), (1.5, 7.2)):                  # d'abord où la chaussée est droite, sinon dans l'évasement du carrefour
            for t, c, a, n, bord in places:
                if not mini < bord - r["l"] / 2 <= maxi:
                    continue
                for e in ecarts:
                    p = np.array([a.x, a.y]) + n * (bord + e)
                    if self.libre(p[0], p[1], marge=min(marge, e - 0.05), voisin=voisin):
                        q = float(p[0]), float(p[1]), self.zroute(i, t), c, bool(r["urb"]), i, t
                        if vu is None or vu(q[0], q[1], c):
                            return q
                        defaut = defaut or q
        return defaut

    # ---- façades ----
    def mur(self, x, y, dx, dy, portee=12.0):
        """Premier mur rencontré depuis (x, y) dans la direction (dx, dy) : (point, normale vers la rue) ou None."""
        if self.arbre_b is None:
            return None
        L = LineString([(x, y), (x + dx * portee, y + dy * portee)])
        best = None
        for i in self.arbre_b.query(L, predicate="intersects"):
            for ext in shapely.get_parts(self.bati[i].boundary):
                q = L.intersection(ext)
                if q.is_empty:
                    continue
                for g in getattr(q, "geoms", [q]):
                    p = np.array(g.coords[0])
                    d = math.hypot(p[0] - x, p[1] - y)
                    if best is None or d < best[0]:
                        best = (d, p, ext)
        if best is None:
            return None
        d, p, ext = best
        C = np.asarray(ext.coords)[:, :2]
        a, b = C[:-1], C[1:]
        u = b - a
        k = np.clip(((p - a) * u).sum(1) / np.maximum((u ** 2).sum(1), 1e-9), 0, 1)
        i = int(np.hypot(*((a + u * k[:, None]) - p).T).argmin())
        L_ = math.hypot(*u[i])
        if L_ < 0.9:
            return None
        n = np.array([-u[i][1], u[i][0]]) / L_
        if n @ [dx, dy] > 0:
            n = -n
        # à 40 cm au moins de l'angle du mur
        t = min(max(float(k[i]) * L_, 0.45), L_ - 0.45)
        return a[i] + u[i] / L_ * t, n, L_
