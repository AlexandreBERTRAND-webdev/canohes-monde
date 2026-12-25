"""Murs sans fenêtre : ce qui touche chaque mur (parcelle du voisin, autre bâtiment, chemin, terrain public), et ce qu'on en déduit.

- Une fenêtre donnant à moins de 1,90 m chez un voisin est interdite (Code civil, art. 678) : mur aveugle, ou petits jours en hauteur (art. 676).
- Même chose à moins de 1,90 m d'un autre bâtiment.
- Une rue, un chemin, une place, une bande de terrain communal ne sont pas un voisin : on y a vue. La façade principale n'est jamais murée à cause de la parcelle d'en face.
- Un mur libre sans aucune fenêtre existe surtout sur les petits côtés. Fréquences réglées sur les façades vitrées des diagnostics énergétiques de huit blocs
  (v2/essais/mesures/orientations.py), une fois ôtée leur part de bruit : 14 % de façades sur rue « sans vitrage », 33 % de murs mitoyens « vitrés ».

ferme() écrit w.face = « aveugle » (w.libre = True si rien n'interdisait une ouverture), ou w.jour = True pour un mur réduit à de petits jours."""
import math
import numpy as np
import shapely

VUE = 1.9
SANS_VUE = ("eglise", "fort", "serre", "hangar", "commerce", "agricole")      # habillés par grand_volume()
COTES = ("est", "nord", "ouest", "sud")
VILLAGE = ("ville_ancien", "mas", "montagne_ancien", "grange", "grange_plaine")
# part des murs libres sans aucune ouverture : (longueur maximale, part) ; est et ouest plus souvent nus que nord, le sud rarement
NUS = dict(village=((6, 0.45), (9, 0.22), (99, 0.08)), maison=((6, 0.42), (9, 0.17), (99, 0.05)))
NUS_JARDIN = dict(village=((6, 0.10), (99, 0.03)), maison=((6, 0.12), (99, 0.03)))
SENS = dict(est=1.25, nord=0.9, ouest=1.35, sud=0.5)
# part des murs en limite qui gardent de petits jours : murs de côté, murs de derrière
JOURS = dict(village=(0.25, 0.55), maison=(0.07, 0.35))


class Limites:
    """Parcelles du cadastre et bâtiments autour d'un mur, sur une grille de 0,5 m."""

    def __init__(self, ctx, bat, axes):
        from rasterio import features
        from rasterio.transform import from_origin
        self.ctx, self.bat = ctx, bat
        parc = ctx.couche("cadastre")
        n = len(parc) + 1
        G = [g for g, _ in parc]
        self.lab = features.rasterize([(g, i + 1) for i, g in enumerate(G)], out_shape=bat.shape, transform=from_origin(-ctx.MARGE, ctx.COTE + ctx.MARGE, 0.5, 0.5), fill=0, dtype="int32") if G else np.zeros(bat.shape, "int32")
        bati = np.bincount(self.lab[bat > 0].ravel(), minlength=n) * 0.25       # m2 bâtis par parcelle
        self.batie = bati > 4
        self.ouverte = np.zeros(n, bool)                         # rue, chemin ou terrain public cadastrés : on y a vue sans gêner personne
        arbre = shapely.STRtree([a[0] for a in axes]) if axes else None
        for i, (g, p) in enumerate(parc):
            a = g.area
            lg = sum(axes[k][0].intersection(g).length for k in arbre.query(g)) if arbre is not None else 0
            etroite = 2 * a / max(g.length, 1e-6)                # largeur d'une bande de même surface et de même contour
            vide = bati[i + 1] < max(4, 0.02 * a)
            self.ouverte[i + 1] = (lg > 8 and a / lg < 22) or vide and (etroite < 4.5 and g.length > 24 or ctx.parcelle_publique(p.get("idu")) in (1, 2, 3, 4, 9))

    def num(self, G, P):
        c = self.ctx
        return G[np.clip(((c.COTE + c.MARGE - P[:, 1]) * 2).astype(int), 0, G.shape[0] - 1), np.clip(((P[:, 0] + c.MARGE) * 2).astype(int), 0, G.shape[1] - 1)]

    def parcelles(self, b):
        """Parcelles sur lesquelles le bâtiment est assis : celles qui portent au moins 12 % de son emprise."""
        if not hasattr(b, "parc"):
            z = b.g.buffer(-0.8)
            q = self.num(self.lab, np.array([[b.x, b.y]]) if z.is_empty else shapely.get_coordinates(z.segmentize(1.0)))
            v, c = np.unique(q[q > 0], return_counts=True)
            b.parc = v[c >= 0.12 * c.sum()].tolist() if len(v) else []
        return b.parc

    def mesure(self, b, w):
        """(part du mur à moins de 1,90 m d'une parcelle voisine privée, distance, voisin bâti, part à moins de 1,90 m d'un autre bâtiment)"""
        s = np.linspace(w.s0, w.s1, max(3, int((w.s1 - w.s0) / 0.8) + 1))[1:-1] if w.s1 - w.s0 > 1 else np.array([(w.s0 + w.s1) / 2])
        base, moi = w.A + w.t * s[:, None], self.parcelles(b)
        lim, bouche, fini, bati, dist = np.zeros(len(s), bool), np.zeros(len(s), bool), np.zeros(len(s), bool), False, 9.0
        for d in (0.35, 0.7, 1.1, 1.5, VUE):
            P = base + w.n * d
            p, q = self.num(self.lab, P), self.num(self.bat, P)
            autre = (p > 0) & ~np.isin(p, moi) & ~self.ouverte[p]
            nouv = autre & ~fini
            if nouv.any():
                bati |= bool(self.batie[p[nouv]].any())
                dist = min(dist, d)
            lim |= nouv
            bouche |= (q > 0) & (q != b.num)
            fini |= autre | (p == 0) | self.ouverte[p]
        return float(lim.mean()), dist, bati, float(bouche.mean())

    def devant(self, b, w, portee=6.0):
        """Une rue, un chemin ou un passage ouvert commence-t-il à moins de « portee » mètres devant ce mur, sans bâtiment entre les deux ?"""
        s = np.linspace(w.s0, w.s1, 5)[1:-1]
        base, libre, vu = w.A + w.t * s[:, None], np.ones(3, bool), np.zeros(3, bool)
        for d in np.arange(0.5, portee + 0.1, 0.5):
            P = base + w.n * d
            p, q = self.num(self.lab, P), self.num(self.bat, P)
            libre &= (q == 0) | (q == b.num)
            vu |= libre & ((p == 0) | self.ouverte[p])
        return vu.sum() >= 2

    def rue_en_face(self, b, w, site, portee=12.0):
        """Droit devant ce mur, l'axe d'une rue à moins de « portee » mètres, sans bâtiment entre les deux (deux regards sur trois). La rue la plus proche d'une maison de coin n'est pas toujours celle que ce mur regarde.
        Un mur qui part du toit d'un bâtiment plus bas (boutique, garage, remise) se voit de la rue par-dessus ce toit."""
        if not site.rue_ok:
            return False
        vu, haut = 0, w.zb > w.sol[1] + 0.3
        for u in (0.2, 0.5, 0.8):
            a = np.array(w.p(w.s0 + u * (w.s1 - w.s0), 0)[:2]) + w.n * 0.45
            for d in np.arange(0.5, portee + 0.1, 1.0):
                q, z = site.voisin((a + w.n * d)[None])
                if q[0] and q[0] != b.num and not (haut and z[0] < w.zb + 0.6):
                    break
                if site.vers_rue(a + w.n * d)[0] < 1.6:
                    vu += 1
                    break
        return vu >= 2

    def garages(self, L):
        """Parcelles où se trouve déjà un garage ou une remise à part : la maison n'en a pas besoin d'un autre."""
        P = {k for b in L if b.type == "annexe" and b.g.area > 13 for k in self.parcelles(b)}
        for b in L:
            b.garage_a_part = b.type != "annexe" and any(k in P for k in self.parcelles(b))


def famille(b):
    return "village" if b.type in VILLAGE or b.epoque == "ancien" else "maison"


def cote(w):
    """Point cardinal vers lequel regarde le mur, et écart à ce point en radians."""
    a = math.atan2(w.n[1], w.n[0]) / (math.pi / 2)
    return COTES[int(round(a)) % 4], abs(a - round(a)) * math.pi / 2


def seuil(table, larg):
    return next((p for l, p in table if larg < l), table[-1][1])          # mur plus long que tout ce qui a été mesuré : le bâtiment entier disparaissait


def ferme(b, w, site):
    """Décide si le mur w reste percé. À appeler une fois sa face connue."""
    if w.face == "aveugle" or b.type in SANS_VUE:
        return
    lim, _, _, bouche = site.limites.mesure(b, w)
    fam, (c, ecart) = famille(b), cote(w)
    u, v = np.random.default_rng([b.graine & 0xFFFFFF, 41, *(int(x * 40) & 0xFFFF for x in w.p((w.s0 + w.s1) / 2, 0)[:2])]).random(2)
    dessus = w.zb > w.sol[1] + 0.3                               # au-dessus du toit d'un voisin
    vitres = b.reel.vitres if b.reel and b.reel.vitres is not None and b.reel.logements == 1 and len(b.reel.vitres) and ecart < 0.6 else None
    if 0.6 > bouche and lim >= 0.6 and not dessus and site.limites.rue_en_face(b, w, site):
        lim = 0.0                                                # la rue est là, rien entre les deux : la bande cadastrée devant ce mur est son jardin ou un délaissé (12 murs percés sur 14 vus en photo)
    if dessus and bouche >= 0.6 and lim < 0.6 and site.limites.rue_en_face(b, w, site, 25.0):
        bouche = 0.0                                             # au-dessus de sa propre boutique ou de son garage, face à la rue : la façade continue (5 murs percés sur 5 lisibles en photo)
    if bouche >= 0.6 or w.face != "rue" and lim >= 0.6:
        jour = JOURS[fam][w.face == "jardin"] * (0.4 if dessus else 1) * (1.8 if vitres and c in vitres else 1)
        if bouche < 0.6 and b.type not in ("annexe", "abri") and u < jour and w.s1 - w.s0 > 2.4:
            w.jour, w.face = True, "cote"
        else:
            w.face = "aveugle"
        return
    if w.face == "rue":
        if lim >= 0.6 and not site.limites.devant(b, w):         # tourné vers la rue, mais le jardin ou la cour d'un voisin l'en sépare
            w.face, w.repli = "aveugle", True
        return
    if b.type in ("annexe", "abri"):                             # garage, remise : rien d'autre que la porte
        w.face, w.libre = "aveugle", True
        return
    if b.type in ("immeuble", "hlm", "ecole", "public") and b.epoque != "ancien" and w.s1 - w.s0 > 12:
        return
    nu = seuil((NUS_JARDIN if w.face == "jardin" else NUS)[fam], w.s1 - w.s0) * SENS[c]
    rue = sur_voie(b, w, site)                                   # mur de derrière ou de côté, mais visible d'une rue : maison de coin, il garde ses ouvertures
    if vitres is not None:                                       # le diagnostic est bruité : il pèse, il ne décide pas seul
        nu = min(0.9, nu * 4) if c not in vitres else nu * 0.4
    if not rue and u < nu and site.limites.rue_en_face(b, w, site, 25.0):      # en retrait mais visible de la rue : 17 percés sur 27 vus en photo parmi ceux que le hasard fermait
        nu *= 0.4
    if u < nu * (0.12 if rue else 1):
        w.face, w.libre = "aveugle", True
    elif not rue and w.face == "cote" and fam == "village" and v < 0.4 and not site.limites.rue_en_face(b, w, site, 25.0):      # pignon de village percé de petites ouvertures seulement, si aucune rue ne le regarde
        w.jour = True


def sur_voie(b, w, site):
    """Mur de derrière ou de côté qui se montre quand même depuis une rue (maison de coin, jardin sur la rue) : il est enduit et percé comme la façade."""
    if w.face == "rue":
        return True
    if w.face not in ("jardin", "cote"):
        return False
    if site.limites.rue_en_face(b, w, site):
        return True
    d, v = site.vers_rue(np.array(w.p((w.s0 + w.s1) / 2, 0)[:2]) + w.n * 0.6)
    return bool(d < 14 and float(v @ w.n) > 0.5 and site.limites.devant(b, w, min(14.0, d + 1)))


def acces(b, W, site):
    """Mur par lequel on entre dans un hangar ou un bâtiment agricole : au ras du sol, assez haut et assez large pour une porte, dégagé devant ; du côté de la rue s'il peut."""
    L = []
    for w in W:
        l, h = w.s1 - w.s0, min(w.haut(w.s0), w.haut(w.s1)) - w.sol[1]
        if w.face != "aveugle" and w.zb <= w.sol[1] + 0.3 and l > 3.4 and h > 2.5 and h + w.sol[1] - max(w.zb, b.z0) > 1.95:
            L.append((site.limites.mesure(b, w)[3] < 0.4, w.face == "rue", w.face == "jardin", l, w))
    if L:
        max(L, key=lambda q: q[:4])[4].acces = True


def bouchees(b, w, cw, marge, n, site, pres=1.1):
    """Devant chacune des n travées du mur : altitude du toit d'un autre bâtiment à moins de « pres » mètres, ou rien (-999). ferme() ne voit que le mur entier : un voisin qui n'en cache qu'un bout laissait des fenêtres contre son mur."""
    s = w.s0 + marge + (np.arange(n) + 0.5) * cw
    haut = np.full(n, -999.0)
    for d in np.arange(0.35, pres + 0.01, 0.25):
        q, z = site.voisin(w.A + w.t * s[:, None] + w.n * d)
        haut = np.where((q > 0) & (q != b.num), np.fmax(haut, z), haut)      # fmax : une case de toit sans altitude ne compte pas
    return haut


def degage(types, haut, z, portes):
    """Ouvertures d'un étage dont le milieu est à l'altitude z : rien derrière le mur d'un voisin ; une porte cachée passe à la travée libre la plus proche."""
    cache = [h > z + 0.3 for h in haut]
    if not any(c and t != "AVEUGLE" for c, t in zip(cache, types)):
        return types
    t = list(types)
    for k, c in enumerate(cache):
        if c and t[k] != "AVEUGLE":
            if t[k] in portes:
                L = [j for j in range(len(t)) if not cache[j] and t[j] not in portes]
                if L:
                    t[min(L, key=lambda j: abs(j - k))] = t[k]
            t[k] = "AVEUGLE"
    return t


def devant_ouvertures(ctx, M, sures, pres=1.0):
    """Clôtures [bout, bout, genre, hauteur, teinte, preuve] sans les parties qui longent à moins d'un mètre un mur percé de portes ou de fenêtres. Le laser y a pris une voiture, un étal ou le bord du toit, ou la limite
    du cadastre est décalée : personne ne monte un mur contre ses fenêtres. Les preuves « sures » (cartes) restent entières, comme une clôture qui arrive droit sur la maison."""
    F = [(np.array(m), np.array(n), l / 2) for b in getattr(ctx, "_bati", []) for m, n, l, face, jour, *_ in getattr(b, "poses", []) if face != "aveugle" and not jour and l > 1.7]
    if not F or not M:
        return M, 0.0
    m, n, l = np.array([f[0] for f in F]), np.array([f[1] for f in F]), np.array([f[2] for f in F])
    t = np.stack([-n[:, 1], n[:, 0]], 1)
    arbre = shapely.STRtree(shapely.linestrings(np.stack([m - t * l[:, None], m + t * l[:, None]], 1)))
    R, ote = [], 0.0
    for q in M:
        a, e = np.asarray(q[0], float), np.asarray(q[1], float)
        L = math.dist(a, e)
        K = arbre.query(shapely.LineString([a, e]), predicate="dwithin", distance=pres) if q[5] not in sures and L > 0.5 else ()
        u = (e - a) / max(L, 1e-6)
        K = [k for k in K if abs(u @ n[k]) < 0.42]
        if not len(K):
            R.append(q)
            continue
        k = max(1, int(round(L / 0.25)))
        P, gene = a + u * (np.arange(k) + 0.5)[:, None] * L / k, np.zeros(k, bool)
        for i in K:
            v = P - m[i]
            gene |= (v @ n[i] > 0.05) & (v @ n[i] < pres) & (np.abs(v @ t[i]) < l[i])
        if gene.sum() * L / k < 0.7:
            R.append(q)
            continue
        ote += gene.sum() * L / k
        g = np.flatnonzero(np.diff(np.r_[0, (~gene).astype(int), 0]))
        R += [[a + u * L * i / k, a + u * L * j / k, *q[2:]] for i, j in zip(g[::2], g[1::2]) if (j - i) * L / k > 0.8]
    return R, ote


def principale(W):
    """Désigne la façade d'entrée parmi les murs sur rue encore percés ; s'il n'en reste pas, le meilleur mur libre en tient lieu."""
    larg = lambda w: w.s1 - w.s0
    R = [w for w in W if w.face == "rue"]
    bas = [w for w in R if w.zb <= w.sol[1] + 0.3]               # un mur au-dessus du toit d'une boutique ou d'un garage n'a pas d'entrée
    if not bas:
        L = [w for w in W if (w.face in ("jardin", "cote") and not w.jour or w.libre) and w.zb <= w.sol[1] + 0.3 and larg(w) > 2.1]
        if not L and not R:                                      # enclavé de tous côtés : le mur tourné vers la rue garde ses ouvertures
            L = [w for w in W if w.repli]
        if not L and not R:
            return None
        if L:
            m = max(L, key=lambda w: larg(w) + 3 * (w.face == "jardin"))
            m.face = "rue"
            bas, R = [m], R + [m]
    m = max(bas or R, key=larg)
    for w in R:
        w.seconde = w is not m
    return m
