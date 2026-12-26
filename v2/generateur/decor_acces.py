"""On entre dans chaque maison : un portail de voiture devant un garage muré par sa clôture, un portillon devant une porte murée. Appelé par decor_jardins.jardins, une fois les clôtures définitives.

Le relevé laser ne voit pas une entrée fermée par un portail plein : il y lit un mur continu. Or un garage qui donne sur la rue a forcément une entrée en face. On ouvre donc la clôture, et seulement si tout le confirme :
la porte est vraiment inaccessible (parcours depuis la chaussée, sur une grille de 0,5 m) ; elle regarde la rue ; la première clôture dans son axe est à moins de 16 m, du côté de la rue, en face (à 30 degrés près) et
d'une seule venue ; derrière, la chaussée est à moins de 6 m sans maison, arbre ni autre clôture entre les deux ; le sol est de niveau des deux côtés (un mur qui retient un jardin ne s'ouvre pas) ; ce n'est ni une haie ni un mur
de plus de 2,4 m ; la parcelle n'a pas déjà son entrée. Au moindre doute, la clôture reste comme le laser l'a vue."""
import math

import numpy as np
import shapely
from scipy import ndimage as ndi
from shapely.geometry import LineString, Point, Polygon

import decor_clotures
import roulable

HAIE = 3
PAS, BORD = 0.5, 24                                             # m : pas de la grille des parcours, et marge autour du bloc
PORTEE, RUE = 16.0, 6.0                                         # m : de la porte à la clôture, de la clôture à la chaussée
HAUT, MARCHE = 2.4, 0.6                                         # m : clôture la plus haute qu'on ouvre, dénivelé permis entre 2,5 m devant et 2,5 m derrière
VOITURE, PIETON = decor_clotures.VANTAIL, 0.62                  # m : demi-largeur du passage, de l'axe au milieu du pilier (portail) ou à sa face (portillon)
PRES = 4.0                                                      # m : garage plus près que cela de la clôture : deux piliers sans vantaux, la voiture entre droit dedans


class Parcours:
    """Où l'on va depuis la chaussée sans traverser ni clôture ni maison, sur le bloc et BORD mètres autour."""

    def __init__(self, ctx):
        from rasterio.transform import from_origin
        self.haut = ctx.COTE + BORD; self.n = n = int((ctx.COTE + 2 * BORD) / PAS); self.pose = from_origin(-BORD, self.haut, PAS, PAS); k = int((ctx.MARGE - BORD) / PAS)
        S = roulable.surface(ctx); self.rue = self._trace([S], False) if not S.is_empty else np.zeros((n, n), bool)
        self.bati = (ctx._bati_lab[k:k + n, k:k + n] > 0) & ~self.rue       # sous un porche, la rue passe

    def _trace(self, G, tout):
        from rasterio import features
        return features.rasterize(((g, 1) for g in G), out_shape=(self.n, self.n), transform=self.pose, fill=0, dtype="uint8", all_touched=tout) > 0 if len(G) else np.zeros((self.n, self.n), bool)

    def atteint(self, M, voiture):
        """Cases qu'un piéton, ou une voiture (disque d'un mètre), atteint depuis la chaussée."""
        plein = self.bati | self._trace(list(decor_clotures._lignes(M)) if M else [], True)
        if voiture:
            plein = ndi.binary_dilation(plein, np.hypot(*np.mgrid[-2:3, -2:3]) <= 2.0)
        lab, k = ndi.label(~plein, np.ones((3, 3)) if voiture else None); ok = np.zeros(k + 1, bool); ok[np.unique(lab[self.rue])] = True; ok[0] = False
        return ok[lab]

    def murees(self, portes, M, voiture):
        """Les portes devant lesquelles rien n'arrive."""
        R = self.atteint(M, voiture); r = 1.0 if voiture else 0.35; out = []
        for q in portes:
            p = np.array([[q[0] + q[2] * (r + e), q[1] + q[3] * (r + e)] for e in (0.3, 0.6, 1.0, 1.5)]); i, j = ((self.haut - p[:, 1]) / PAS).astype(int), ((p[:, 0] + BORD) / PAS).astype(int)
            k = (i >= 0) & (j >= 0) & (i < self.n) & (j < self.n)
            if k.all() and not R[i, j].any():
                out.append(q)
        return out


def _bonne(m):
    return m[2] != HAIE and m[3] <= HAUT


class _Terrain:
    """Ce qu'il faut savoir autour d'une clôture pour l'ouvrir."""

    def __init__(self, D, M, P):
        ctx = self.ctx = D.ctx; self.M = M; self.G = decor_clotures._lignes(M); self.A = shapely.STRtree(self.G); self.bati = shapely.STRtree(D.B.bati) if D.B.bati else None
        self.parcelles = decor_clotures.parcelles(ctx)[0]; self.bassins = shapely.STRtree(list(getattr(ctx, "bassins", [])))
        a = getattr(ctx, "meta", {}).get("arbres") or {}; self.arbres = shapely.STRtree(shapely.points(np.column_stack([a["x"], a["y"]]) / 8.0) if a.get("n") else [])
        self.centres = [(np.asarray(c, float), VOITURE) for c, _, _, _ in P]; self.ouvertes = set().union(*(self.chez(np.asarray(c, float), np.array([t[1], -t[0]])) for c, _, _, t in P)) if len(P) else set(); self.raisons = {}

    def chez(self, c, v):
        """Parcelle juste derrière la clôture (v : vers la rue)."""
        for d in (1.0, 2.0):
            k = self.parcelles.query(Point(c - v * d), predicate="within") if self.parcelles is not None else ()
            if len(k):
                return {int(min(k, key=lambda i: self.parcelles.geometries[i].area))}
        return set()

    def voisin(self, c, v, chez):
        """La clôture n'est pas donnée pour une limite de rue (une rue de lotissement a souvent gardé son numéro de parcelle) : y a-t-il, juste devant elle, le jardin d'une autre maison ?"""
        for k in self.parcelles.query(Point(c + v * 0.8), predicate="within"):
            if int(k) not in chez and self.bati is not None and any(shapely.intersection(self.parcelles.geometries[k], self.bati.geometries[i]).area > 15 for i in self.bati.query(self.parcelles.geometries[k], predicate="intersects")):
                return True
        return False

    def non(self, pourquoi):
        self.raisons[pourquoi] = self.raisons.get(pourquoi, 0) + 1

    def cherche(self, q, demi):
        """Place d'une entrée en face de la porte q : (centre, cap, distance, parcelle, teinte et nature de la clôture), ou None."""
        p, n = np.array(q[:2]), np.array(q[2:4]); ray = LineString([p + n * 0.2, p + n * PORTEE]); best = (99.0, None)
        for k in self.A.query(ray, predicate="intersects"):
            d = shapely.distance(Point(p), shapely.intersection(ray, self.G[k]))
            if d < best[0]:
                best = (float(d), int(k))
        e, k = best
        if k is None:
            return self.non("aucune clôture en face")
        m = self.M[k]; a, b = np.asarray(m[0], float), np.asarray(m[1], float); u = (b - a) / max(math.dist(a, b), 1e-6); v = np.array([-u[1], u[0]]); v = v if v @ n > 0 else -v
        for faux, nom in ((e < 1.0, "clôture contre la porte"), (m[2] == HAIE, "haie"), (m[3] > HAUT, "mur trop haut"), (v @ n < 0.866, "de biais")):
            if faux:
                return self.non(nom)
        pourquoi = "passage encombré"
        for s in ((0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2, 1.6, -1.6) if demi > 1 else (0, 0.3, -0.3, 0.6, -0.6, 0.9, -0.9)):
            c = p + n * e + u * s; r = self.passe(c, u, v, e, demi, p + n * 0.8)
            if r is None:
                chez = self.chez(c, v)
                if not chez:
                    return self.non("pas de parcelle derrière")
                if not m[6] and self.voisin(c, v, chez):
                    return self.non("un autre jardin devant")
                if chez & self.ouvertes:
                    return self.non("parcelle déjà ouverte")
                return c, math.atan2(v[1], v[0]), e, chez, m
            pourquoi = r if s == 0 else pourquoi
        return self.non(pourquoi)

    def passe(self, c, u, v, e, demi, porte):
        """None si l'on peut ouvrir la clôture au point c (u : le long, v : vers la rue ; porte : devant celle qu'on dessert), sinon la raison."""
        ctx = self.ctx; T = np.arange(-demi - 0.3, demi + 0.31, 0.3)[:, None]
        if any(math.dist(c, o) < demi + d + (0.45 if demi > 1 and d > 1 else 0.5) for o, d in self.centres):
            return "une autre entrée à côté"
        voisines = self.A.query(LineString([c - u * (demi + 0.3), c + u * (demi + 0.3)]), predicate="dwithin", distance=0.3); fil = []
        for i in voisines:
            m = self.M[i]; w = np.asarray(m[1], float) - m[0]
            if abs(w @ u) > 0.95 * max(np.hypot(*w), 1e-6) or np.hypot(*w) < 0.3:
                fil.append(i)
            elif shapely.distance(self.G[i], LineString([c - u * demi, c + u * demi])) < 0.25:
                return "une clôture arrive là"
        fil = [i for i in fil if _bonne(self.M[i])]
        if not fil or shapely.distance(shapely.points(c + u * T), shapely.union_all(self.G[fil])).max() > 0.3:
            return "clôture trop courte"
        d = np.arange(0.2, RUE + 0.1, 0.4); k = np.flatnonzero(roulable.dedans(ctx, c + v * d[:, None]))
        if not len(k):
            return "trop loin de la rue"
        rue = float(d[k[0]]); fond = min(max(e - 0.5, 0.4), 2.5); boite = lambda a, b, l: Polygon([c + v * i + u * j for i, j in ((a, -l), (b, -l), (b, l), (a, l))])
        if self.bati is not None and len(self.bati.query(boite(-fond, rue, demi + 0.1), predicate="intersects")):
            return "une maison dans le passage"
        allee = LineString([porte, c - v * 0.4]).buffer(1.0 if demi > 1 else 0.4)
        if len(self.bassins.query(boite(-fond, 0.0, demi), predicate="intersects")) or len(self.bassins.query(allee, predicate="intersects")):
            return "un bassin derrière"
        if self.bati is not None and any(shapely.intersection(allee, self.bati.geometries[i]).area > 0.5 for i in self.bati.query(allee, predicate="intersects")):
            return "une maison dans le passage"
        if len(self.arbres.query(boite(-1.5, max(rue, 1.5), demi), predicate="intersects")):
            return "un arbre dans le passage"
        if any(i not in fil for i in np.r_[self.A.query(boite(0.35, max(rue, 0.4), demi - 0.3), predicate="intersects"), self.A.query(boite(-fond, -0.35, demi - 0.3), predicate="intersects")]):
            return "une deuxième clôture"
        if roulable.dedans(ctx, c + u * np.linspace(-demi - 0.2, demi + 0.2, 5)[:, None], 0.3).any():
            return "au ras de la chaussée"
        S = c + v * np.array([[-2.5], [-1.5], [0.0], [1.5], [2.5]])
        for z in (np.asarray(ctx._ech(ctx.mnt, S, 1.0), float), np.array([float(ctx.z1(*q)) for q in S])):
            if abs(z[-1] - z[0]) > MARCHE or z.max() - z.min() > MARCHE + 0.2:
                return "terrain en marche"
        return None


def _coupe(M, passages):
    T = shapely.STRtree(passages); out = []
    for m in M:
        ln = LineString([m[0], m[1]]); k = T.query(ln, predicate="intersects")
        if not len(k):
            out.append(m); continue
        q = shapely.difference(ln, shapely.union_all([passages[i] for i in k]))
        out += [[np.array(g.coords[0]), np.array(g.coords[-1]), *m[2:]] for g in shapely.get_parts(q) if g.geom_type == "LineString" and g.length > 0.1]
    return out


def ouvre(D, M, P):
    """Ouvre les clôtures M devant les garages, puis devant les portes, que rien n'atteint. P : portails relevés (place, cap, sorte, tangente). Rend M, P et les portillons, (place, cap, teinte, léger)."""
    ctx = D.ctx; portes = [q for q in getattr(ctx, "_portes", []) if -10 < q[0] < ctx.COTE + 10 and -10 < q[1] < ctx.COTE + 10]; P, petits = list(P), []
    if not M or not portes or getattr(ctx, "_bati_lab", None) is None:
        return M, P, petits
    voies = Parcours(ctx)
    for voiture in (True, False):
        L = [q for q in portes if q[4] == voiture]; murees = voies.murees(L, M, voiture); vues = [q for q in murees if q[5]]; t = _Terrain(D, M, P); demi = VOITURE if voiture else PIETON; passages, n = [], 0
        for c, _, _, _ in petits:
            t.centres.append((c, PIETON))
        essais = sorted(((r[2], *np.round(q[:2], 1), r) for q in vues if (r := t.cherche(q, demi)) is not None), key=lambda x: x[:3])      # la porte la plus proche de sa clôture d'abord : le même ordre des deux côtés d'un bord de bloc
        for *_, (c, cap, e, chez, m) in essais:
            v = np.array([math.cos(cap), math.sin(cap)]); u = np.array([-v[1], v[0]])
            if chez & t.ouvertes or any(math.dist(c, o) < demi + d + 0.45 for o, d in t.centres):
                t.non("parcelle déjà ouverte"); continue
            t.ouvertes |= chez; t.centres.append((c, demi)); n += 1; g = 1.3 if voiture else 0.6
            passages.append(Polygon([c + u * i + v * j for i, j in ((-demi, -g), (demi, -g), (demi, g), (-demi, g))]))
            if voiture:
                P.append((c, cap, int(e < PRES), u))
            else:
                petits.append((c, cap, int(m[4]), m[2] in (2, 5, 7)))
        M = _coupe(M, passages) if passages else M
        ctx.journal(f"{'garages' if voiture else 'portes'} que rien n'atteint : {len(murees)} sur {len(L)}, dont {len(vues)} du côté de la rue ; {n} {'portails' if voiture else 'portillons'} ouverts ; refusés :", dict(sorted(t.raisons.items(), key=lambda x: -x[1])))
    return M, P, petits
