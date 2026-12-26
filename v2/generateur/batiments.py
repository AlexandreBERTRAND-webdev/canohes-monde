"""Bâtiments : emprises de la BD TOPO, toits ajustés sur le laser, façades et détails. Domaine Bâtiments.

Enchaînement
1. batiments_releve : emprises nettoyées, jamais sur une chaussée, toits et volumes tirés du laser (batiments_formes, batiments_monuments) ;
2. batiments_styles : type, époque, matières et couleurs de chaque bâtiment ;
3. batiments_facades, batiments_toits, batiments_details : maillage ;
4. batiments_loin : version simplifiée pour voir loin, triangles rangés par lots de 125 m (niveaux de détail) ;
5. batiments_vie : emplacements des petits objets et des rangs de tuiles, fabriqués par le jeu tout près du joueur ;
6. couches exportées : `murs` (murs ET toits, un seul matériau) et `details` (débords, cheminées, seuils, balcons : affichés de près seulement).
La couche `toits` n'est pas utilisée, pour économiser un appel de dessin par tuile.

Fourni aux autres domaines
- ctx.occ : emprise au sol des bâtiments, passages couverts et auvents exceptés ;
- ctx.meta["bati"] = { "vitrines": [[x, y, z, cap, largeur, hauteur, numéro OSM], ...] } : bandeau d'enseigne libre au-dessus de chaque vitrine,
  x, y, z = milieu du bas du bandeau (repère du bloc), cap = direction vers laquelle regarde la façade, numéro = rang dans osm.json (-1 si inconnu) ;
  { "entrees": [[x, y, z, cap, genre], ...] } : entrée principale des mairies (0), écoles (1) et lieux de culte (2) ;
- simplifiee(ctx) : volumes simplifiés pour la version légère."""
import math, os
import numpy as np
import roulable
import shapely
from scipy import ndimage as ndi
from batiments_maille import Maille, T
import batiments_details, batiments_facades as FA, batiments_formes as F, batiments_four, batiments_limites as LI, batiments_loin as LO, batiments_magasins as MAG, batiments_ornements, batiments_preuves, batiments_remparts, batiments_vie as VIE, batiments_releve as R, batiments_styles as ST, batiments_toits as TO

_G = None
DENSE = 6000                                                   # au-delà de ce nombre de bâtiments dans un bloc, les détails se font plus sobres


class Site:
    """Ce qui entoure les bâtiments : voisins (grille de 0,5 m), toits modélisés, routes."""

    def __init__(self, ctx, lab, Z, nombre=0):
        self.sobre = nombre > DENSE                              # centre de Perpignan : détails réduits à ce qui se voit de la rue
        self.ctx, self.lab, self.Z = ctx, lab, np.where(np.isfinite(Z), Z, -999).astype(np.float32)
        self._routes()

    def _routes(self):
        """Distance et position de l'axe de rue le plus proche, sur une grille de 2 m."""
        from rasterio import features
        from rasterio.transform import from_origin
        c = self.ctx
        self.axes = R.axes_routes(c)
        n = (c.COTE + 2 * c.MARGE) // 2
        g = [(ln, 1) for ln, _, niv, nat in self.axes if niv == 0]
        r = features.rasterize(g, out_shape=(n, n), transform=from_origin(-c.MARGE, c.COTE + c.MARGE, 2, 2), fill=0, dtype="uint8", all_touched=True) if g else np.zeros((n, n), "uint8")
        self.rue_ok = bool(g)
        self.rue = ndi.distance_transform_edt(r == 0, return_distances=False, return_indices=True).astype(np.int16)

    def voisin(self, P):
        """(numéro du bâtiment, altitude de son toit) aux points P du repère du bloc."""
        c = self.ctx
        r = np.clip(((c.COTE + c.MARGE - P[:, 1]) * 2).astype(int), 0, self.lab.shape[0] - 1)
        k = np.clip(((P[:, 0] + c.MARGE) * 2).astype(int), 0, self.lab.shape[1] - 1)
        return self.lab[r, k], self.Z[r, k]

    def libre(self, p):
        """Pas de bâtiment ni de chaussée au point p."""
        return self.voisin(np.array([p]))[0][0] == 0 and self.vers_rue(p)[0] > 2.2

    def vers_rue(self, p):
        """Distance à l'axe de rue le plus proche et direction (vecteur unitaire) vers lui."""
        c = self.ctx
        if not self.rue_ok:
            return 999.0, np.array([0.0, -1.0])
        i = int(np.clip((c.COTE + c.MARGE - p[1]) / 2, 0, self.rue.shape[1] - 1))
        j = int(np.clip((p[0] + c.MARGE) / 2, 0, self.rue.shape[2] - 1))
        r, k = self.rue[:, i, j]
        v = np.array([k * 2 + 1 - c.MARGE - p[0], c.COTE + c.MARGE - r * 2 - 1 - p[1]])
        d = float(np.hypot(*v))
        return d, v / max(d, 1e-6)


# ---------- murs ----------
def profils(b):
    """Pour chaque arête de l'emprise : origine, direction, normale extérieure, longueur et profil du sommet du mur [(s, z)]."""
    res = []
    morceaux = []
    for q, pl, j in b.pans:
        a = b.acro[j] if j < len(b.acro) else 0
        r = np.asarray(shapely.geometry.polygon.orient(q, 1.0).exterior.coords)[:, :2]
        morceaux.append((r[:-1], r[1:], pl[:2], pl[2] + a))
    A = np.concatenate([m[0] for m in morceaux])
    E = np.concatenate([m[1] for m in morceaux])
    za = np.concatenate([m[0] @ m[2] + m[3] for m in morceaux])
    ze = np.concatenate([m[1] @ m[2] + m[3] for m in morceaux])
    anneaux = [b.g.exterior] + list(b.g.interiors)
    for i, an in enumerate(anneaux):
        c = np.asarray(an.coords)[:, :2]
        if (an.is_ccw) != (i == 0):                             # l'intérieur du bâtiment reste à gauche
            c = c[::-1]
        for a, e in zip(c[:-1], c[1:]):
            L = float(np.hypot(*(e - a)))
            if L < 0.05:
                continue
            t = (e - a) / L
            n = np.array([t[1], -t[0]])
            k = (np.abs((A - a) @ n) < 0.03) & (np.abs((E - a) @ n) < 0.03) & ((E - A) @ t > 0.01)
            sa, se = (A[k] - a) @ t, (E[k] - a) @ t
            v = (se > 0.01) & (sa < L - 0.01)
            o = np.argsort(sa[v])
            prof = []
            for s0, s1, z0, z1 in zip(sa[v][o], se[v][o], za[k][v][o], ze[k][v][o]):
                prof += [(max(0.0, float(s0)), float(z0)), (min(L, float(s1)), float(z1))]
            if not prof:
                z = float(np.median(np.concatenate([za, ze])))
                prof = [(0.0, z), (L, z)]
            if prof[0][0] > 0.01:
                prof.insert(0, (0.0, prof[0][1]))
            if prof[-1][0] < L - 0.01:
                prof.append((L, prof[-1][1]))
            res.append((a, t, n, L, prof))
    return res


def intervalles(b, a, t, n, L, prof, site):
    """Découpe un mur selon ce qui le touche : [(s0, s1, altitude du toit voisin ou None)]."""
    k = max(2, int(L / 0.5))
    s = (np.arange(k) + 0.5) * L / k
    P = a + t * s[:, None] + n * 0.45
    lab, z = site.voisin(P)
    colle = (lab > 0) & (lab != b.num) & (z > -900)
    res = []
    i = 0
    while i < k:
        j = i
        while j < k and colle[j] == colle[i] and (not colle[i] or lab[j] == lab[i]):
            j += 1
        res.append([i * L / k, j * L / k, float(z[i:j].min()) if colle[i] else None])
        i = j
    # un petit bout libre entre deux voisins, ou un petit bout collé, rejoint le morceau d'à côté
    net = []
    for r in res:
        if net and r[1] - r[0] < 0.8 and (r[2] is None) == (net[-1][2] is None):
            net[-1][1] = r[1]
        else:
            net.append(r)
    return roulable.perce([c["poly"] for c in b.passages], net, a, t)       # le mur s'ouvre pile à la largeur du porche


def marches(prof):
    """Coupe le sommet d'un mur là où un volume plus haut en touche un plus bas (maison à étage et son garage) : chaque partie aura ses étages. [(début, fin, profil)]."""
    fin = prof[-1][0]
    prof, res, i = list(prof), [], 0
    for k in range(1, len(prof)):
        (s0, z0), (s1, z1) = prof[k - 1], prof[k]
        if s1 - s0 < 0.12 and abs(z1 - z0) > (1.4 if 1.0 < s1 < fin - 1.0 else 0.5):
            if k - i > 1 or prof[k - 1][0] - prof[i][0] > 0.02:
                res.append((prof[i][0], s0, prof[i:k]))
            prof[k] = (s0, z1)
            i = k
    res.append((prof[i][0], fin, prof[i:]))
    return [m for m in res if m[1] - m[0] > 0.02] or [(prof[0][0], fin, prof)]


def sauts_internes(b):
    """Murs entre deux volumes d'un même bâtiment, là où l'un dépasse l'autre. Renvoie des murs à habiller."""
    if len({j for _, _, j in b.pans}) < 2:
        return []
    S = np.concatenate([np.asarray(q.exterior.coords)[:-1, :2] for q, _, _ in b.pans])
    res = []
    for i, (q, pl, j) in enumerate(b.pans):
        r = np.asarray(shapely.geometry.polygon.orient(q, 1.0).exterior.coords)[:, :2]
        bord = shapely.distance(b.g.boundary, shapely.points((r[1:] + r[:-1]) / 2)) < 0.03
        for (a, e), ext in zip(zip(r[:-1], r[1:]), bord):
            L = float(np.hypot(*(e - a)))
            if ext or L < 0.05:
                continue
            t = (e - a) / L
            n = np.array([t[1], -t[0]])
            d = (S - a) @ t
            coupes = np.unique(np.round(np.concatenate([[0, L], d[(np.abs((S - a) @ n) < 0.02) & (d > 0.05) & (d < L - 0.05)]]), 3))
            for s0, s1 in zip(coupes[:-1], coupes[1:]):
                m = a + t * (s0 + s1) / 2 + n * 0.04
                v = next((x for x in b.pans if x is not b.pans[i] and x[2] != j and shapely.contains_xy(x[0], *m)), None)
                if v is None:
                    continue
                h = lambda s: float(TO.zp(pl, a + t * s)) + b.acro[j]
                hv = lambda s: float(TO.zp(v[1], a + t * s))
                za, ze, va, ve = h(s0), h(s1), hv(s0), hv(s1)
                if max(za - va, ze - ve) > 0.05:
                    res.append((a, t, n, s0, s1, za, ze, va, ve))
    return res


def murs(M, b, site, ctx, details):
    """Découpe le pourtour en morceaux de mur, décide lesquels sont aveugles (batiments_limites.py), puis les habille."""
    P = profils(b)
    faces = orientation(b, P, site)
    creux = rentrants(P)
    W = []
    for (a, t, n, L, prof), face, coins in zip(P, faces, creux):
        I = [(max(s0, m0), min(s1, m1), zv, q) for s0, s1, zv in intervalles(b, a, t, n, L, prof, site) for m0, m1, q in marches(prof)]
        I = [v for v in I if v[1] - v[0] > 0.02]
        for k, (s0, s1, zv, prof) in enumerate(I):
            if s1 - s0 < 0.05:
                continue
            w = FA.Mur(a, t, n, L, prof, s0, s1)
            zg = ctx.z(a + t * np.linspace(s0, s1, max(2, int((s1 - s0) / 2.5) + 2))[:, None] + n * 0.15)
            w.sol = (float(zg.min()), float(zg.max()))
            w.pente = (float(zg[0]), float(zg[-1])) if w.sol[1] - w.sol[0] > 0.5 else (b.z0 - 0.1,) * 2          # rue plate : même ligne de pied tout autour
            # angle rentrant : coin du bâtiment, ou voisin plus haut qui avance au bout du mur
            w.coins = ("g" if "g" in coins and k == 0 or zv is None and k and I[k - 1][2] is not None else "") + ("d" if "d" in coins and k == len(I) - 1 or zv is None and k + 1 < len(I) and I[k + 1][2] is not None else "")
            w.zb, w.face = w.sol[0] - 0.45, face
            if zv is not None:
                if zv > max([w.haut(s0), w.haut(s1)] + [z for s, z in prof if s0 <= s <= s1]) - 0.1:
                    continue                                    # caché par le voisin
                w.zb = max(w.zb, zv - 0.3)
                if min(w.haut(s0), w.haut(s1)) - w.zb < (2.5 if b.type in HABITES else 3.4):
                    w.face = "aveugle"
            for c in b.passages:                                # la rue passe dessous : le mur s'arrête au plafond du passage
                if c["poly"].distance(shapely.Point(a + t * (s0 + s1) / 2)) < 0.3:
                    w.zb, w.face = c["z"], "aveugle"
            if s1 - s0 < 1.7:
                w.face = "aveugle"
            LI.ferme(b, w, site)
            W.append(w)
    entree = LI.principale(W) if b.type not in LI.SANS_VUE else None
    if b.type in ("hangar", "agricole"):
        LI.acces(b, W, site)
    FA.OU.place(b, W)
    if entree is not None:
        b.rue = (entree.A + entree.t * (entree.s0 + entree.s1) / 2, entree.n)
    for w in W:
        w.vu = LI.sur_voie(b, w, site)
    MAG.devantures(b, W, site)
    b.poses = [((w.A + w.t * (w.s0 + w.s1) / 2).tolist(), w.n.tolist(), w.s1 - w.s0, w.face, w.jour, b.mur if w.vu else b.mur2, b.col if w.vu else b.col2) for w in W if w.s1 - w.s0 > 0.8]
    for w in W:
        FA.facade(M, b, w, site, details)
    for saut in sauts_internes(b):
        for s in roulable.saut_perce(b.passages, saut):
            mur_interne(M, b, site, details, *s)


def rentrants(P):
    """Bouts de chaque mur qui touchent un angle rentrant du même bâtiment : « g », « d », « gd » ou vide."""
    res = [""] * len(P)
    for i, (a, t, n, L, _) in enumerate(P):
        for j, (a2, t2, _, L2, _) in enumerate(P):
            if i != j and abs(a2[0] - a[0] - t[0] * L) + abs(a2[1] - a[1] - t[1] * L) < 0.02:
                if t[0] * t2[1] - t[1] * t2[0] < -0.3 and min(L, L2) > 0.4:
                    res[i] += "d"
                    res[j] += "g"
                break
    return res


HABITES = ("immeuble", "hlm", "ville_ancien", "villa", "pavillon", "contemporain", "chalet", "mas", "montagne_ancien", "montagne_enduit", "ecole", "public", "eglise")


def mur_interne(M, b, site, details, a, t, n, s0, s1, za, ze, va, ve):
    """Mur visible au-dessus d'un volume plus bas du même bâtiment : fenêtres s'il est assez haut, sinon simple bande."""
    w = FA.Mur(a, t, n, s1, [(s0, za), (s1, ze)], s0, s1)
    w.zb, w.sol, w.pente = min(va, ve) - 0.05, (b.z0, b.z0), (va, ve)
    haut = min(za, ze) - max(va, ve)
    w.face = "cote" if b.type in HABITES and haut >= 1.9 and (not b.monument or b.type == "eglise") else "aveugle"
    w.vu = w.face == "cote" and site.limites.rue_en_face(b, w, site)      # se voit de la rue par-dessus le volume bas : percé comme la façade
    w.balcons = b.gf == "immeuble" and s1 - s0 > 8               # immeuble en gradins ou posé sur un socle : ses grandes façades sont là
    if w.face == "cote" or za < va - 0.02 or ze < ve - 0.02:
        FA.facade(M, b, w, site, details)
        return
    larg, bas = (s1 - s0) / FA.CEL, min(va, ve)
    q = [w.p(s0, va - 0.05), w.p(s1, ve - 0.05), w.p(s1, ze), w.p(s0, za)]
    f = [FA.uv_mur(u, max(0, z - bas) / FA.ETAGE, 31, b.volets) for u, z in ((0, va), (larg, ve), (larg, ze), (0, za))]
    M.marque = "interne"
    M.quad("murs", *q, *f, b.col, T["AVEUGLE"] + 32 * ST.MUR[b.mur])


def orientation(b, P, site):
    """Face de chaque mur : rue (le mieux tourné vers la rue la plus proche), jardin (opposé), cote."""
    if b.mags:
        r = MAG.faces(b, P)
        if r:
            return r
    notes = []
    for a, t, n, L, prof in P:
        m = a + t * L / 2 + n * 0.6
        lab, _ = site.voisin(np.array([m, a + t * L * 0.3 + n * 0.6, a + t * L * 0.7 + n * 0.6]))
        d, v = site.vers_rue(m)
        libre = (lab == 0).mean()
        notes.append(d + 9 * (1 - float(v @ n)) - 1.3 * min(L, 12) ** 0.5 + 60 * (libre < 0.5) + 25 * (L < 2.4))
    if b.commerces:                                             # la vitrine est du côté du point OpenStreetMap
        x, y = b.commerces[0][:2]
        for k, (a, t, n, L, _) in enumerate(P):
            s = np.clip((np.array([x, y]) - a) @ t, 0, L)
            notes[k] += 0.6 * float(np.hypot(*(a + t * s - [x, y])))
    k = int(np.argmin(notes))
    nr = P[k][2]
    res = []
    for i, (a, t, n, L, _) in enumerate(P):
        c = float(n @ nr)
        meme = c > 0.9 and notes[i] < notes[k] + 7 and L > 2.4
        rue = i == k or meme and b.type not in ("annexe", "abri", "grange", "grange_plaine", "eglise", "villa", "pavillon", "contemporain")
        d, v = site.vers_rue(a + t * L / 2 + n * 0.6)
        borde = d < 13 and float(v @ n) > 0.5                   # mur de côté le long d'une autre rue : de vraies fenêtres, comme côté jardin
        res.append("rue" if rue else "jardin" if c < -0.6 or c > 0.9 or borde else "cote")
    b.rue = (P[k][0] + P[k][1] * P[k][3] / 2, nr)
    return res


# ---------- un bâtiment ----------
def niveau(ctx, b, site):
    """Altitude du plancher du rez-de-chaussée et hauteur d'étage."""
    c = np.asarray(b.g.exterior.coords)[:-1, :2]
    m = (c + np.roll(c, -1, 0)) / 2
    d = np.array([site.vers_rue(p)[0] for p in m])
    z = ctx.z(m)
    b.z0 = float(z[int(np.argmin(d))]) + 0.12
    b.z0 = max(b.z0, float(np.median(z)) - 1.2)
    if b.mags and MAG.seuil(ctx, b) is not None:
        b.z0 = MAG.seuil(ctx, b) + 0.08
    h = max(b.egout, b.sol + b.haut) - b.z0                      # immeuble en gradins, tour sur un socle : les étages se comptent sur le plus haut volume
    if h < 2.0:                                                  # rue plus haute que l'égout : on se cale sur le terrain le plus bas
        b.z0 = float(z.min()) + 0.1
        h = b.egout - b.z0
    b.hf = float(np.clip(h / b.niv, 2.2, 3.6 if b.type in HABITES else 4.4))       # au-delà, des fenêtres de géant : le haut du mur reste nu


def auvent(b):
    """Construction légère accolée : toit sur poteaux, sans murs."""
    return bool(b.p.get("construction_legere")) and b.type in ("annexe", "abri") and b.mitoyen > 0.15 and b.g.area < 60 and b.h < 3.9 and b.graine % 3 != 0


def fait_auvent(M, b, ctx):
    """Poteaux et sous-face d'un auvent ou d'un abri de voiture."""
    from contexte import triangule
    c = np.asarray(b.g.exterior.coords)[:-1, :2]
    for p in c[:4]:
        p = p + (np.array([b.x, b.y]) - p) / max(0.5, np.hypot(b.x - p[0], b.y - p[1])) * 0.2
        z = float(ctx.z([p])[0])
        h = b.z_toit(np.array([p]))[0]
        if np.isfinite(h) and h - z > 1:
            M.boite("details", (p[0], p[1], (z - 0.2 + h) / 2), (0.14, 0.14, h - z + 0.2), b.ang, [0.45, 0.33, 0.24], T["UNI"] + 32 * ST.MUR["bois"], 8)
    for q, pl, _ in b.pans:
        t = triangule(q)[:, ::-1]
        M.tri("details", np.dstack([t, TO.zp(pl, t) - 0.12]), t - np.floor(t.min((0, 1))), [0.62, 0.50, 0.38], T["UNI"] + 32 * ST.MUR["bois"])


def passage(M, b, ctx):
    """Plafond et murs latéraux d'un passage couvert."""
    from contexte import triangule
    for c in b.passages:
        q = c["poly"]
        t = triangule(q)[:, ::-1]
        uv = np.dstack([t[..., 0] % 20 - 509, 31 * 8 - 510 + t[..., 1] % 5])
        M.tri("murs", np.dstack([t, np.full(t.shape[:2], c["z"])]), uv, b.col * 0.8, T["AVEUGLE"] + 32 * ST.MUR[b.mur])
        r = np.asarray(shapely.geometry.polygon.orient(q, 1.0).exterior.coords)[:, :2]
        for a, e in zip(r[:-1], r[1:]):
            L = float(np.hypot(*(e - a)))
            if L < 0.3 or b.g.boundary.distance(shapely.Point((a + e) / 2)) < 0.05:
                continue
            z = float(ctx.z([(a + e) / 2])[0]) - 0.4
            f = lambda u, v: FA.uv_mur(u, v, 31, 0)
            M.quad("murs", [*e, z], [*a, z], [*a, c["z"]], [*e, c["z"]], f(0, 0), f(L / 3, 0), f(L / 3, (c["z"] - z) / 2.9), f(0, (c["z"] - z) / 2.9), b.col, T["AVEUGLE"] + 32 * ST.MUR[b.mur])


def batit(ctx, b, site):
    """Maillage complet d'un bâtiment : {couche: (positions, uv, couleurs, styles)}."""
    M = Maille()
    FA.reglages(b)
    b.vitrines, b.objets, b.rangs, b.poses, b.abords = [], [], [], [], []
    b.fronts, b.enseignes, b.saillies, b.libres = {}, [], [], []
    niveau(ctx, b, site)
    b.ouvert = auvent(b)
    TO.couvre(M, b, site)
    if b.ouvert:
        fait_auvent(M, b, ctx)
    else:
        details = []
        murs(M, b, site, ctx, details)
        MAG.finit(M, b, site, ctx)
        passage(M, b, ctx)
        batiments_details.pose(M, b, site, details, ctx)
        VIE.toiture(b)
    b.compte = M.compte
    b.zbas = float(ctx.z(np.asarray(b.g.exterior.coords)[:, :2]).min()) - 0.5
    d = M.rendu()
    if LO.toujours(b) or b.ouvert:
        return {c: [(0, v)] for c, v in d.items()}
    loin = LO.simplifie(b, site)
    return {c: [(1 if c == "murs" else 0, v)] + ([(2, loin)] if c == "murs" and loin is not None else []) for c, v in d.items()}


def _paquet(a):
    ctx, L, site = _G
    res = []
    for i in range(*a):
        b = L[i]
        try:
            d = batit(ctx, b, site)
        except Exception as e:
            if os.environ.get("BATI_STRICT"):
                raise
            d = dict(souci=f"{b.p.get('cleabs')} {e!r}")
        res.append((i, d, {k: getattr(b, k, v) for k, v in dict(vitrines=[], enseignes=[], saillies=[], rue=None, z0=None, ouvert=False, compte={}, objets=[], rangs=[], poses=[], abords=[]).items()}))
    return res


def en_parallele(n, total, f):
    """Applique f aux tranches de 0..total, dans n processus fils si cela vaut la peine."""
    paquets = [(k, min(k + 60, total)) for k in range(0, total, 60)]
    if n > 1 and total > 150:
        import multiprocessing as mp
        with mp.get_context("fork").Pool(n) as p:
            return [r for x in p.imap(f, paquets) for r in x]
    return [r for a in paquets for r in f(a)]


def cheminees(ctx, L, lab, Z):
    """Cheminées : petites bosses du laser au-dessus du toit modélisé."""
    for b in L:
        b.cheminees = []
    d = np.where(np.isfinite(Z), ctx.mns - np.nan_to_num(Z), 0)
    dedans = lab > 0
    for ax in (0, 1):
        for s in (1, -1):
            dedans &= np.roll(lab, s, ax) == lab
    l, n = ndi.label((d > 0.45) & dedans)
    if not n:
        return
    ix = np.arange(1, n + 1)
    t = ndi.sum(l > 0, l, ix)
    hm = ndi.maximum(d, l, ix)
    bon = np.flatnonzero((t >= 1) & (t <= 14) & (hm > 0.65) & (hm < 3.0))
    if not len(bon):
        return
    pos = ndi.maximum_position(d, l, ix[bon])
    for k, (r, c) in zip(bon, pos):
        b = L[lab[r, c] - 1]
        if b.type not in ("hangar", "commerce", "agricole", "serre", "annexe", "abri", "fort", "eglise") and not b.plat and b.g.area > 35:
            b.cheminees.append((hm[k], (c + 0.5) * 0.5 - ctx.MARGE, ctx.COTE + ctx.MARGE - (r + 0.5) * 0.5, float(ctx.mns[r, c])))
    petit, moyen = (130, 300) if len(L) <= DENSE else (300, 700)
    for b in L:
        garde = []                                               # les plus nettes, sans doublon à moins de 2 m
        for q in sorted(b.cheminees, reverse=True):
            if all(math.hypot(q[1] - o[0], q[2] - o[1]) > 2 for o in garde):
                garde.append(q[1:])
        b.cheminees = garde[: 1 if b.g.area < petit else 2 if b.g.area < moyen else 4]


def construire(ctx):
    global _G
    ctx._bati = L = []
    tous, lab = R.releve(ctx)
    batiments_preuves.prouve(ctx, tous, lab)
    ctx.journal("bâtiments :", len(tous), "toits ajustés")
    if not tous:
        ctx.meta["bati"] = dict(vitrines=[], entrees=[])
        return
    Z = R.grille_toits(ctx, tous, lab)
    R.mesure_erreurs(ctx, tous, lab, Z)
    b_ = R.bilan(ctx, tous)
    ctx.journal("erreur des toits (m) :", b_)
    R.mitoyennete(ctx, tous, lab)
    ST.prepare(ctx, tous, lab)
    cheminees(ctx, tous, lab, Z)
    MAG.equipements(ctx, tous, lab, Z)
    MAG.parapets(ctx, tous, lab, Z)
    ctx._bati_lab = lab
    site = Site(ctx, lab, Z, len(tous))
    site.limites = LI.Limites(ctx, lab, [(ln, d) for ln, d, niv, nat in site.axes if niv == 0])
    site.limites.garages(tous)
    _G = (ctx, tous, site)
    vitrines, entrees, occ, soucis, pieces = [], [], [], [], []
    ouvrages, ctx._enseignes, ctx._portes = {}, [], []            # _portes : (x, y, normale, pour une voiture, vue de la rue), marge comprise, pour decor_acces
    for i, d, suite in en_parallele(R.processus(), len(tous), _paquet):
        b = tous[i]
        if not b.efface:
            ctx._portes += suite["abords"]
        if not ctx.dedans(b.x, b.y) or b.efface:
            continue
        L.append(b)
        b.objets, b.rangs, b.poses = suite["objets"], suite["rangs"], suite["poses"]
        vit, rue, z0, ouvert, compte = (suite[k] for k in ("vitrines", "rue", "z0", "ouvert", "compte"))
        for k, v in compte.items():
            ouvrages[k] = ouvrages.get(k, 0) + v
        if "souci" in d:
            soucis.append(d["souci"])
            continue
        pieces.append((b.x, b.y, d))
        if not ouvert:
            q = b.g
            for c in b.passages:
                q = q.difference(c["poly"])
            occ.append(q)
        vitrines += [v + [k] for v, k in zip(vit, MAG.attribue(vit, b.commerces))]
        ctx._enseignes += suite["enseignes"]
        occ += suite["saillies"]
        k = 0 if b.mairie else 1 if b.ecole and b.type == "ecole" else 2 if b.type == "eglise" else None
        if k is not None and rue is not None:
            entrees.append([round(float(rue[0][0]), 2), round(float(rue[0][1]), 2), round(z0, 2), round(math.atan2(rue[1][1], rue[1][0]), 3), k])
    _G = None
    roulable.obstacle(ctx, occ)
    pieces += batiments_remparts.construire(ctx, site)
    lots = LO.range_lots(ctx, pieces)
    n = [sum(sum(v["murs"][k::3]) for v in lots.values() if "murs" in v) for k in range(3)]
    ctx.journal("murs : toujours", n[0], "près", n[1], "loin", n[2], "triangles ; détails", sum(sum(v.get("details", [])) for v in lots.values()))
    n = batiments_four.construire(ctx)
    if n:
        ctx.journal("four solaire d'Odeillo :", n, "héliostats")
    n = batiments_ornements.construire(ctx)
    if n:
        ctx.journal("couronnements de monuments :", n)
    ctx.meta["bati"] = dict(vitrines=vitrines, entrees=entrees, lots=lots, **VIE.exporte(L))
    ctx.journal("triangles par ouvrage :", dict(sorted(ouvrages.items(), key=lambda t: -t[1])))
    genres = {}
    for b in L:
        genres[b.type] = genres.get(b.type, 0) + 1
    ctx.journal("types :", genres, "; vitrines", len(vitrines), "; soucis", len(soucis), soucis[:4])


def simplifiee(ctx):
    """Volumes simplifiés pour la version légère : [(polygone, z bas, volume, couleur du mur)], volume étant un batiments_loin.Corps. Bâtiments de moins de 35 m2 omis."""
    res = []
    for b in getattr(ctx, "_bati", []):
        if b.g.area < 35 or getattr(b, "ouvert", False):
            continue
        zb = float(ctx.z(np.asarray(b.g.exterior.coords)[:, :2]).min()) - 1.0
        res += [(s, zb, c, b.col) for c in LO.corps(b, 45.0, 0.2) for s in F.polygones(c.q.simplify(1.0), 20)]
    return res
