"""Étape 2 du relevé des clôtures : dit, pour chaque ligne lue par clotures_releve.py, s'il y a une clôture, où, de quel genre et de quelle hauteur, et où l'on entre.
Appelé par clotures.py (juge). Seuils réglés sur les limites relevées à l'oeil : v2/essais/mesures/verite_*.csv, notés par v2/essais/mesures/clotures_note.py.

Ce que le laser sait dire : quelque chose dépasse de 35 cm à 3,3 m, sur quelle longueur, à quelle hauteur, et si c'est du végétal. Ce qu'il voit mal : le grillage nu. Ce qu'il confond :
une voiture garée, un étal ou un buisson avec un mur. D'où les garde-fous : jamais de clôture contre une façade qui donne sur la rue, l'avis des voisines, le décalage de la trace vers la
rue, un genre lissé par propriété, pas de mur seul en pleine campagne sans autre preuve, et pas de bout de clôture qui ne tient à rien."""
import json
import math
import os

import numpy as np

import clotures
import clotures_releve as R

CASE, BANDE, NB, BORD = R.CASE, R.BANDE, R.NB, R.BORD
MUR, GRILLE, GRILLAGE, HAIE, PIERRE, BOIS, MURHAIE, LISSES = range(8)
VOISINES, LASER, TOPO, OSM = range(4)
MIL = (np.arange(NB) + 0.5) * BANDE - BORD                      # milieu de chaque bande, m à gauche de la ligne

# toutes les traces essayées : bande au départ, bande à l'arrivée (au plus 1,2 m d'écart), et ce qu'elles coûtent en s'éloignant du trait
_A, _B = (v.ravel() for v in np.meshgrid(np.arange(1, NB - 1), np.arange(1, NB - 1), indexing="ij"))
_ok = np.abs(_A - _B) <= 6
_A, _B = _A[_ok], _B[_ok]
_M = (np.abs(MIL[_A]) + np.abs(MIL[_B])) / 2
COUT = 0.05 * _M + 0.08 * np.maximum(0, _M - 1.2) + 0.05 * np.abs(MIL[_A] - MIL[_B])


def trace(z, k, e):
    """La trace (deux écarts) qui touche le plus de cases de la ligne k, et ce qu'on lit dessus."""
    N = z["N"][e]; n = len(N); s = (np.arange(n) + 0.5) / n
    t = N[:, :, 1:7].sum(2, dtype=np.int32)                     # points entre 0,35 et 3,3 m
    cs = np.zeros((n, NB + 1), np.int32); np.cumsum(t, 1, out=cs[:, 1:])
    f = cs[:, 3:] - cs[:, :-3]                                  # somme sur trois bandes (60 cm), centrée sur la bande i + 1
    touche = f >= 2
    b = np.rint(_A[:, None] + (_B - _A)[:, None] * s).astype(int)
    c = np.arange(n)
    q = touche[c, b - 1].mean(1); q2 = np.minimum(f[c, b - 1], 12).mean(1) / 12
    v = q + 0.15 * q2 - COUT
    i = int(np.argmax(v)); b = b[i]; h = touche[c, b - 1]
    r = dict(n=n, part=float(h.mean()), fond=float(np.median(touche.mean(0))))
    # milieu vrai de ce qui est touché : moyenne des écarts, plus fine que les bandes
    d0, d1 = MIL[_A[i]], MIL[_B[i]]
    w = np.stack([t[c, b + j] for j in (-1, 0, 1)], 1).astype(float)
    if w.sum() > 0:
        g = float((w * [-BANDE, 0, BANDE]).sum() / w.sum()); d0, d1 = d0 + g, d1 + g
    r["d0"], r["d1"] = d0, d1
    H = sum(N[c, b + j].astype(np.int32) for j in (-1, 0, 1))   # par case et par étage
    som = lambda K: sum(z[K][e][c, b + j].astype(np.int32) for j in (-1, 0, 1))
    hm = np.max([z["hm"][e][c, b + j] for j in (-1, 0, 1)], 0) / 50.0
    tot = H[:, 1:7].sum(); T = max(1, tot)
    r.update(tot=int(tot), dens=float(tot / (n * CASE * 0.6)), sol=float(H.sum() / (n * CASE * 0.6)), haut=float((H[:, 7] >= 2).mean()))
    r.update(veg=float(som("veg").sum() / T), dur=float(som("dur").sum() / T), mul=float(som("mul").sum() / T))
    it = np.stack([z["it"][e][c, b + j] for j in (-1, 0, 1)], 1).astype(float); r["it"] = float((it * w).sum() / max(1.0, w.sum())) if w.sum() else 0.0
    if h.any():
        u = hm[h]; r["h"], r["h80"], r["h20"] = (float(np.percentile(u, p)) for p in (50, 80, 20))
        dif = np.abs(np.diff(hm))[h[1:] & h[:-1]]; r["rug"] = float(np.median(dif)) if len(dif) >= 2 else 0.5
        # part des points dans les 40 derniers centimètres sous le sommet de la case : un mur renvoie par le haut, une grille de partout
        E = np.array((0.0,) + R.ETAGES[:-1]); som_ = np.searchsorted(np.array(R.ETAGES), hm, side="right"); som_ = np.clip(som_, 1, 6)
        r["tete"] = float(H[c, som_][h].sum() / max(1, H[h][:, 1:7].sum())); r["bas"] = float(H[h][:, 1:3].sum() / max(1, H[h][:, 1:7].sum())); del E
    else:
        r.update(h=0.0, h80=0.0, h20=0.0, rug=0.5, tete=0.0, bas=0.0)
    # par tranche de hauteur : points par case, et hauteur courante des sommets qui y tombent. Le dessus d'un mur renvoie beaucoup de points à la même hauteur : c'est une bosse, même quand un arbre pend au-dessus
    som_ = np.stack([z["hm"][e][c, b + j] for j in (-1, 0, 1)]).ravel() / 50.0
    for i in range(1, 7):
        r[f"e{i}"] = float(H[:, i].mean()); u = som_[(som_ >= R.ETAGES[i - 1]) & (som_ < R.ETAGES[i])]; r[f"m{i}"] = float(np.median(u)) if len(u) else (R.ETAGES[i - 1] + R.ETAGES[i]) / 2
    # de part et d'autre : une haie ou un fourré remplit la bande, un mur est seul
    cote = [touche[c, np.clip(b - 1 + j, 0, NB - 3)].mean() for j in (-6, -4, 4, 6)]
    r["seul"] = float(r["part"] - np.mean(cote)); r["autour"] = float(np.mean(cote))
    epais = np.array([(t[c, np.clip(b + j, 0, NB - 1)] >= 1).mean() for j in range(-5, 6)]); r["epais"] = float((epais > 0.5 * max(0.05, epais[4:7].max())).sum() * BANDE)
    nd = z["nd"][e]; j = np.clip(np.rint((d0 + d1) / 2 / 0.8 + 3.5).astype(int), 1, 6); r["nd"] = float(np.median(nd[:, j - 1:j + 2].max(1))) / 100
    rel = z["rel"][e].astype(float) / 10; r["marche"] = float(np.median(rel[:, 6] - rel[:, 0]))      # terrain à gauche moins terrain à droite, sur 4,8 m
    r["zg"], r["zd"] = float(np.median(rel[:, 6] - rel[:, 3])), float(np.median(rel[:, 0] - rel[:, 3]))      # le sol à 2,4 m de part et d'autre, par rapport au pied de la clôture
    r["raide"] = float(np.median(np.abs(np.diff(rel, axis=1)).max(1)))
    return r, h, hm, f[c, b - 1]


TRAITS = ("part", "dens", "seul", "autour", "epais", "h", "h80", "rug", "veg", "dur", "mul", "tete", "bas", "nd", "haut", "sol", "fond", "it", "raide", "L")


def cote_rue(z, off):
    """De quel côté est la rue : 1 à gauche, -1 à droite, 0 entre deux jardins. Domaine public, ou voie privée (parcelle nue et goudronnée ; une route entière a parfois son numéro : grande, mais goudronnée d'un bout à l'autre de la ligne)."""
    pg, pd = z["pg"], z["pd"]; rue = np.zeros(len(pg), np.int8); moy = lambda k, c: float(z["al"][off[k]:off[k + 1], c].mean()) / 100
    for k in range(len(pg)):
        if (pg[k] < 0) != (pd[k] < 0):
            rue[k] = 1 if pg[k] < 0 else -1
        elif pg[k] >= 0 and "al" in z:
            for c, p, s in ((0, pg[k], 1), (1, pd[k], -1)):
                if z["bati"][p] < 5 and (z["aire"][p] < 3500 and moy(k, c) > 0.75 or z["aire"][p] < 20000 and moy(k, c) > 0.92 and z["bati"][pd[k] if c == 0 else pg[k]] >= 30):
                    rue[k] = s
    return rue


def lignes(z):
    """Traits de toutes les lignes d'un bloc : liste de dictionnaires, et les cases touchées de chacune."""
    off = np.r_[0, np.cumsum(z["nc"].astype(np.int64))]; L = np.hypot(*(z["b"] - z["a"]).T); T, C = [], []
    for k in range(len(L)):
        r, h, hm, f = trace(z, k, slice(off[k], off[k + 1])); r["L"] = float(L[k]); T.append(r); C.append((h, hm, f))
    return T, C, off


def enrichit(z, T, off, rue):
    """Ajoute aux traits d'une ligne ce qui l'entoure : façade derrière elle (m), sol minéral du jardin et de la rue, décalage de la trace vers la rue, voisines, taille de la parcelle."""
    from scipy.spatial import cKDTree
    a, b = z["a"].astype(float), z["b"].astype(float); mid = (a + b) / 2; pg, pd, src = z["pg"], z["pd"], z["src"]; part = np.array([t["part"] for t in T]); L = np.minimum(np.array([t["L"] for t in T]), 24.0)
    V = cKDTree(mid).query_ball_point(mid, 30.0)
    for k, t in enumerate(T):
        m = slice(off[k], off[k + 1]); r = rue[k]; c = 1 if r == 1 else 0; fa = np.median(z["fac"][m], 0) / 10; al = z["al"][m].mean(0) / 100; t["rue"] = int(r != 0)
        if r:
            p = pd[k] if r == 1 else pg[k]; t["fp"], t["fr"], t["ap"], t["ar"], t["dr"], t["aire"] = float(fa[c]), float(fa[1 - c]), float(al[c]), float(al[1 - c]), (t["d0"] + t["d1"]) / 2 * r, float(z["aire"][p]) if p >= 0 else 0.0
        else:
            t["fp"], t["fr"], t["ap"], t["ar"], t["dr"], t["aire"] = float(fa.min()), float(fa.max()), float(al.min()), float(al.max()), abs(t["d0"] + t["d1"]) / 2, 0.0
        v = np.array(V[k]); v = v[(v != k) & (src[v] == 0) & ((rue[v] != 0) == (r != 0))]; t["vois"] = float(np.average(part[v], weights=L[v])) if len(v) else t["part"]


# ---------------------------------------------------------------- décision
# Régressions calées sur les limites relevées à l'oeil par v2/essais/mesures/clotures_cale.py (qui donne aussi la note, chaque commune jugée par un modèle qui ne l'a pas vue) : ne pas retoucher à la main.
# Chaque trait est ramené à une échelle voisine de 1 ; le dernier coefficient est la constante.
ECHELLE = {
    "pv": lambda t: t["part"] * t["veg"] * 3,                   # du végétal sur une bonne part de la ligne
    "vois": lambda t: t["vois"] * 2,                            # les voisines du même côté en ont une
    "dens": lambda t: min(t["dens"], 30) / 15, "tete": lambda t: t["tete"] * 2,
    "dr": lambda t: max(0.0, t["dr"] - 0.6) * t["rue"],         # la trace est dans la rue, pas sur la limite : une voiture garée
    "ap": lambda t: t["ap"] * t["rue"],                         # goudron jusqu'à la maison : une cour ouverte
    "nd": lambda t: min(max(t["nd"], -0.2), 0.4) * 5, "ndv": lambda t: min(max(t["nd"], 0.0), 0.4) * 5 * t["veg"], "rue": lambda t: float(t["rue"]), "grand": lambda t: float(t["aire"] > 1800) * t["rue"],
    "lo": lambda t: 2 * (t["e1"] + t["e2"]) / max(0.3, sum(t[f"e{i}"] for i in range(1, 7))),      # part des points sous 1,10 m : un muret, le reste passe à travers la grille
}
PRESENCE = (("pv", "vois", "dens", "tete", "dr", "ap"), (1.005, 1.604, 1.377, 1.361, -0.873, -1.079, -3.707))
GENRE = (("nd", "lo", "rue", "grand", "ndv"), ((-0.04, -0.45, 0.31, 0.16), (-0.12, 1.42, -0.59, -0.73), (-0.7, 0.88, -0.92, 0.72), (-0.61, -1.49, 1.78, 0.31), (-1.14, 0.39, 0.34, 0.4), (2.36, -0.32, 0.87, -0.25)))
CLASSES = (MUR, GRILLE, HAIE, MURHAIE)
SEUIL = (-0.5, 0.1)                                             # note de présence demandée entre deux jardins, côté rue
RIEN = 0.08                                                     # en dessous, le laser n'a rien vu : un grillage nu lui échappe
LISSE = (0.25, 0.02)                                             # poids, dans le choix du genre, d'une autre limite de la même propriété côté rue, et d'une voisine
FACADE = (1.2, 3.0, 1.0)                                        # m : une façade à moins de 1,2 m de la rue n'a pas de clôture ; jusqu'à 3 m, pas si la trace est à plus de 1 m dans la rue
SEC = 0.1                                                       # ce qui reste de la chance d'une haie là où rien n'est vert (1 haie sur 18, 2 murets à haie sur 13 au relevé à l'oeil)
LOIN = 22.0                                                     # m, d'une façade : la pleine campagne


def presence(t):
    """Note de présence d'une ligne, positive : il y a une clôture."""
    K, c = PRESENCE
    return sum(q * ECHELLE[k](t) for k, q in zip(K, c)) + c[-1] - SEUIL[int(t["rue"] > 0)] if t["part"] >= RIEN else -9.0


def famille(t):
    """Chances des quatre CLASSES d'après le laser, l'infrarouge et la parcelle."""
    v = np.array([ECHELLE[k](t) for k in GENRE[0]] + [1.0]) @ np.array(GENRE[1], float); e = np.exp(v - v.max()); return e / e.sum()


def bosse(t, a, b):
    """Hauteur la plus chargée entre les tranches a et b : le dessus d'un mur renvoie beaucoup de points à la même hauteur, même quand un arbre pend au-dessus."""
    i = max(range(a, b + 1), key=lambda i: t[f"e{i}"] / (R.ETAGES[i] - R.ETAGES[i - 1])); return t[f"m{i}"] if t[f"e{i}"] > 0.05 else 0.0


def hauteur(t, genre):
    """Hauteur d'une clôture vue par le laser. Une grille ne renvoie presque rien : on lit son muret, et le tout fait dans les 1,55 m. Une haie : son dessus. Un mur : la bosse, tirée vers 1,80 m."""
    if genre in (GRILLE, GRILLAGE):
        return 1.30 + 0.27 * (bosse(t, 1, 4) or 0.9)
    if genre in (HAIE, MURHAIE):
        b = bosse(t, 2, 6) or t["h"]; return 0.85 * b + 0.65 if genre == HAIE else 0.3 * b + 1.35
    bas = t["e1"] + t["e2"]; b = bosse(t, 1, 2) if bas > 2.5 * sum(t[f"e{i}"] for i in range(3, 7)) else 0.0      # rien au-dessus de 1,10 m : un muret
    return b or 0.6 * (bosse(t, 2, 6) or 1.8) + 0.7


def courses(h, L):
    """Tronçons clos d'une ligne (cases), les trous de 1,5 m et moins bouchés, les bouts à moins d'un mètre prolongés, et les ouvertures entre eux."""
    n = len(h); pas = L / n; q = np.flatnonzero(h)
    if not len(q):
        return [], [(0, n)]
    S = [[q[0], q[0] + 1]]
    for k in q[1:]:
        if (k - S[-1][1]) * pas <= 1.5:
            S[-1][1] = k + 1
        else:
            S.append([k, k + 1])
    S = [s for s in S if (s[1] - s[0]) * pas >= 1.0]
    if not S:
        return [], [(0, n)]
    if S[0][0] * pas <= 1.0:
        S[0][0] = 0
    if (n - S[-1][1]) * pas <= 1.0:
        S[-1][1] = n
    B = [0] + [v for s in S for v in s] + [n]
    return [tuple(s) for s in S], [(a, b) for a, b in zip(B[::2], B[1::2]) if b > a]


def juge(z, pre=None):
    from scipy.spatial import cKDTree
    n = len(z["a"]); vide = dict(s=[], g=[], h=[], r=[], p=[])
    if not n:
        return vide, {}
    T, C, off = pre or lignes(z); t = {k: np.array([x[k] for x in T]) for k in T[0]}
    a, b, src, nat, pg, pd = z["a"].astype(float), z["b"].astype(float), z["src"], z["nat"], z["pg"], z["pd"]
    L = t["L"]; u = (b - a) / L[:, None]; nor = np.column_stack([-u[:, 1], u[:, 0]]); mid = (a + b) / 2
    aire, bati = z["aire"], z["bati"]; rue = cote_rue(z, off)
    enrichit(z, T, off, rue); C = [list(c) for c in C]
    jardin = lambda p: p >= 0 and bati[p] >= 30 and aire[p] < 1800       # petite parcelle bâtie : elle est close d'un bout à l'autre, ou pas du tout
    # une façade qui donne sur la rue n'a pas de clôture devant elle : ce que le laser touche là, ce sont des voitures garées, des étals, des marches
    facade = np.zeros(n); ras = {}
    for k in np.flatnonzero((rue != 0) & (src == 0)):
        fa = z["fac"][off[k]:off[k + 1], 1 if rue[k] == 1 else 0] / 10.0; m = len(fa); dr = (T[k]["d0"] + (T[k]["d1"] - T[k]["d0"]) * (np.arange(m) + 0.5) / m) * rue[k]
        x = ras[k] = (fa <= FACADE[0]) | (fa <= FACADE[1]) & (dr > FACADE[2]); facade[k] = x.mean(); C[k][0] = C[k][0] & ~x
        if x.any():
            T[k]["part"] = float(C[k][0].mean()); t["part"][k] = T[k]["part"]
    vu = np.array([presence(x) >= 0 for x in T]) & (facade < 0.8)
    # un bout de haie ou de mur net sur une longue ligne de campagne : on garde ce que le laser voit
    vu |= np.array([not v and f_ < 0.3 and x["veg"] >= 0.5 and max([(j - i) * x["L"] / x["n"] for i, j in courses(c[0], x["L"])[0]], default=0) >= 6 for v, x, c, f_ in zip(vu, T, C, facade)])
    # un muret : bas, sans trou, son dessus à la même hauteur d'un bout à l'autre. Une rangée de voitures est plus haute et change de hauteur à chaque case
    bas = (src == 0) & (t["part"] >= 0.8) & (L >= 8) & (facade < 0.3) & (t["h80"] > 0.4) & (t["h80"] < 1.15) & (t["rug"] <= 0.13); vu |= bas
    # une rangée de voitures garées sur une parcelle nue (stationnement au bord de la rue) : large, à hauteur de toit, rien de vert, et le laser touche autant de part et d'autre. Un mur est mince et seul sur sa ligne (11 fois sur 12 à l'oeil)
    dm = (t["d0"] + t["d1"]) / 2; chez = np.where(rue == 1, pd, np.where(rue == -1, pg, np.where(dm > 1.2, pg, np.where(dm < -1.2, pd, -1)))); nue = (chez >= 0) & (bati[chez] < 5)
    vu &= ~((src == 0) & nue & (t["epais"] >= 1.6) & (t["autour"] >= 0.4) & (t["veg"] < 0.3) & (t["nd"] < 0) & (t["h"] > 0.9) & (t["h80"] > 1.2) & (t["h80"] < 2.2))
    # entre deux clôtures vues, sur la même ligne, devant la même rue et à la même hauteur : c'est la même clôture, et le laser en a pris un bout
    pont = np.zeros(n, bool); B = {}
    for k in range(n):
        for c, q in ((0, a[k]), (1, b[k])):
            B.setdefault((round(float(q[0]), 1), round(float(q[1]), 1)), []).append((k, c))
    suite = lambda k, q: any(j != k and vu[j] and abs(t["h"][j] - t["h"][k]) < 0.35 and (rue[j] != 0) == (rue[k] != 0) and abs(u[j] @ u[k]) > 0.94 for j, _ in B[(round(float(q[0]), 1), round(float(q[1]), 1))])
    for k in np.flatnonzero(~vu & (src == 0) & (facade < 0.3) & (t["part"] >= 0.3) & (L <= 60)):
        pont[k] = suite(k, a[k]) and suite(k, b[k])
    vu |= pont
    muet = ~vu & (facade < 0.5) & ((t["haut"] >= 0.4) | (t["sol"] + t["dens"] < 5))
    F = np.array([famille(x) for x in T])
    sec = (t["veg"] < 0.4) & (t["nd"] < 0.05); F[np.ix_(sec, [i for i, g in enumerate(CLASSES) if g in (HAIE, MURHAIE)])] *= SEC; F /= np.maximum(F.sum(1, keepdims=True), 1e-9)      # ni feuille au laser, ni vert vu d'avion : pas une haie
    # une haie taillée se reconnaît sans l'avis des voisines, et ne leur donne pas le sien : toute verte au laser et vue d'avion, épaisse, le dessus régulier
    taillee = (src == 0) & (t["veg"] >= 0.9) & (t["nd"] >= 0.2) & (t["epais"] >= 1.6) & (t["rug"] <= 0.08) & (t["part"] >= 0.6) & (t["h"] >= 0.9) & (t["h"] <= 2.6)
    # genre lissé : même propriété du même côté d'abord, puis les voisines à moins de 40 m
    parc = np.where(rue == 1, pd, np.where(rue == -1, pg, -1)); poids = np.minimum(L, 24.0) * vu
    G = F * poids[:, None]; S = G.copy(); arbre = cKDTree(mid); V = arbre.query_ball_point(mid, 40.0)
    for k in range(n):
        v = np.array(V[k]); v = v[(v != k) & ((rue[v] != 0) == (rue[k] != 0)) & vu[v] & (src[v] == 0)]
        if len(v):
            d = np.hypot(*(mid[v] - mid[k]).T); m = (parc[v] == parc[k]) & (parc[k] >= 0) & (rue[k] != 0)
            w = np.where(m, LISSE[0], LISSE[1] * np.exp(-d / 15)); S[k] += (G[v] * w[:, None]).sum(0)
    S[taillee] = [float(g == HAIE) for g in CLASSES]; fam = np.array(CLASSES)[S.argmax(1)]; S /= np.maximum(S.sum(1, keepdims=True), 1e-9)
    # derrière les maisons, à claire-voie veut dire grillage ; autour des champs et des grands terrains aussi
    genre = fam.copy()
    maison = np.array([any(p >= 0 and bati[p] >= 30 for p in (i, j)) for i, j in zip(pg, pd)]); bourg = np.array([maison[v].mean() > 0.35 for v in V])      # des maisons tout autour
    fmin = np.array([min(x["fp"], x["fr"]) for x in T]); champ = np.array([(p := (pd[k] if rue[k] == 1 else pg[k])) < 0 or bati[p] < 30 or aire[p] > 4000 if rue[k] else False for k in range(n)], bool) & (fmin > 15) & ~bourg
    genre[(genre == GRILLE) & ((rue == 0) | champ)] = GRILLAGE
    # loin des jardins, ni grille ni muret fleuri : ce qui est bas et vert est un talus de broussailles
    seul = ~maison; loin = (fmin > LOIN) & (src == 0)
    vert = (t["nd"] > 0.05) | (t["veg"] >= 0.35); net = (t["part"] > 0.85) & (t["rug"] < 0.08) & (t["veg"] < 0.25) & (t["nd"] < 0.05)
    genre[(seul & (fmin > 15) | loin) & ~bourg & np.isin(genre, (GRILLE, GRILLAGE, MURHAIE)) & (t["nd"] > 0.05)] = HAIE
    m = loin & ~bourg & np.isin(genre, (MUR, PIERRE, GRILLE, MURHAIE)) & ~net; genre[m & vert] = HAIE; vu &= ~(m & ~vert)      # en pleine campagne, un mur se voit d'un bout à l'autre et ses cases ont la même hauteur
    brut = (t["h"] + t["h80"]) / 2; haut = np.array([hauteur(x, g) for x, g in zip(T, genre)])
    preuve = np.full(n, LASER); pose = vu.copy(); plein = np.zeros(n, bool)      # plein : la ligne entière, sans regarder les cases
    # lignes cachées par un arbre ou un toit : ce que font les voisines du même côté
    for k in np.flatnonzero(muet & (src == 0)):
        if not (jardin(pd[k]) or jardin(pg[k])):
            continue                                            # sous un bois, loin de toute maison : on ne suppose rien
        v = np.array(V[k]); v = v[((rue[v] != 0) == (rue[k] != 0)) & ~muet[v] & (src[v] == 0)]
        v = v[np.argsort(np.hypot(*(mid[v] - mid[k]).T))][:8]
        if len(v) >= 3 and vu[v].mean() >= 0.5:
            v = v[vu[v]]; pose[k] = plein[k] = True; preuve[k] = VOISINES; genre[k] = np.bincount(genre[v]).argmax(); haut[k] = np.median(haut[v])
        elif t["nd"][k] >= 0.25 and (jardin(pd[k] if rue[k] == 1 else pg[k]) if rue[k] else jardin(pg[k]) and jardin(pd[k])):
            pose[k] = plein[k] = True; preuve[k] = VOISINES; genre[k] = HAIE; haut[k] = 1.8      # du feuillage vu d'avion au bord du jardin, sous lequel le laser ne passe pas
    # entre deux petites parcelles bâties, le laser ne voit rien : neuf fois sur dix il y a quand même une clôture (32 limites sur 35 au relevé à l'oeil), un grillage nu
    for k in np.flatnonzero(~pose & ~muet & (src == 0) & (rue == 0)):
        if jardin(pg[k]) and jardin(pd[k]) and L[k] <= 60:
            v = np.array(V[k]); v = v[(rue[v] == 0) & ~muet[v] & (src[v] == 0) & (v != k)]
            if len(v) >= 3 and vu[v].mean() >= 0.6:
                pose[k] = plein[k] = True; preuve[k] = VOISINES; genre[k] = GRILLAGE; haut[k] = 1.5
    decal = np.zeros((n, 2)); decal[vu] = np.column_stack([t["d0"], t["d1"]])[vu]
    marche = t["marche"]
    for k in np.flatnonzero(src > 0):
        nom = R.NATURES[nat[k]]; preuve[k] = TOPO if src[k] == 1 else OSM; g = PIERRE
        voit = vu[k] and t["autour"][k] < 0.8; sorte = int(z["sorte"][k]) if "sorte" in z else -1
        if nom == "Clôture" or nom == "fence":
            g, h = sorte if sorte >= 0 else GRILLAGE, min(haut[k], 2.0) if voit else 1.4
        elif nom == "hedge":
            g, h = HAIE, haut[k] if voit else 1.5
        elif nom == "wall":
            g, h = (sorte if sorte >= 0 else int(fam[k]) if rue[k] and bourg[k] and vu[k] and fam[k] in (GRILLE, MURHAIE) else MUR if fam[k] in (MUR, GRILLE) and t["h"][k] > 1.3 else PIERRE), brut[k] if voit else 1.2      # « wall » se dit aussi d'un muret à grille
            h = hauteur(T[k], g) if g in (GRILLE, MURHAIE, MUR) and voit else h
            if not vu[k] and not muet[k] and t["part"][k] < 0.1:
                continue                                        # dessiné là, mais le laser n'y voit que du sol
        elif nom == "Mur anti-bruit":
            g, h = MUR, max(2.0, brut[k])
        elif nom in ("city_wall", "Rempart"):
            h = max(3.0, brut[k])
        elif nom == "Mur":
            h = brut[k] if voit else 1.2
        else:                                                   # pierre sèche, terrasse, soutènement : la marche du terrain fait la hauteur, le mur se met à son pied
            h = max(abs(marche[k]) * 0.85 + 0.1, brut[k] if voit and t["veg"][k] < 0.6 else 0.6)
            if abs(marche[k]) > 0.5 and not voit:
                decal[k] = -0.5 * np.sign(marche[k])
        genre[k], haut[k], pose[k] = g, h, True; plein[k] = not (voit and t["part"][k] > 0.6)
        if not vu[k] and abs(decal[k]).max() == 0:
            decal[k] = 0
    # hauteurs plausibles, lissées dans une même propriété
    borne = {MUR: (0.5, 2.6), GRILLE: (0.8, 2.2), GRILLAGE: (0.9, 2.0), HAIE: (0.7, 3.0), PIERRE: (0.4, 4.5), BOIS: (0.8, 2.2), MURHAIE: (1.0, 2.8), LISSES: (0.9, 1.4)}
    for k in range(n):
        if pose[k]:
            haut[k] = min(max(haut[k], borne[genre[k]][0]), borne[genre[k]][1])
    lis = haut.copy()
    for k in np.flatnonzero(pose & (src == 0)):
        v = np.array(V[k]); v = v[pose[v] & (genre[v] == genre[k]) & (parc[v] == parc[k]) & (rue[v] == rue[k]) & (np.abs(haut[v] - haut[k]) < 0.5)]
        if len(v) > 1:
            lis[k] = np.average(haut[v], weights=np.minimum(L[v], 24.0))
    haut = lis
    # tronçons, ouvertures, portails
    seg, ouv = [], []                                           # [ligne, début m, fin m, genre, hauteur, preuve] ; (ligne, début, fin, faibles, allée)
    for k in np.flatnonzero(pose):
        h, _, f = C[k]; tout_ = [int(genre[k]), float(haut[k]), int(preuve[k])]
        libre = z["nu"][off[k]:off[k + 1]].min(1) >= 35; libre &= ~ras.get(k, np.zeros(len(h), bool)); p = L[k] / len(h)      # du jardin ou de la rue des deux côtés : pas la limite entre deux maisons mitoyennes, ni une façade
        if plein[k]:
            seg += [[k, i * p, j * p, *tout_] for i, j in ([(0, len(h))] if preuve[k] != VOISINES else courses(libre, L[k])[0]) if preuve[k] != VOISINES or (j - i) * p >= 2]; continue
        S_, O_ = courses(h, L[k]); priv = pd[k] if rue[k] == 1 else pg[k] if rue[k] == -1 else -1
        clos = src[k] == 0 and vu[k] and L[k] <= 60 and (pont[k] or jardin(priv) if rue[k] else jardin(pg[k]) and jardin(pd[k]))
        seg += [[k, i * p, j * p, *tout_] for i, j in S_ if not seul[k] or (j - i) * p >= 5]
        for i, j in O_:
            w = (j - i) * p; faible = float((f[i:j] >= 1).mean()); m = slice(off[k] + i, off[k] + j)
            cj = 1 if rue[k] == 1 else 0                        # une ouverture mène d'une rue à une allée : du sol minéral et libre des deux côtés
            if rue[k] and src[k] == 0 and 2.4 <= w <= 7.0 and z["al"][m, cj].mean() >= 60 and z["al"][m, 1 - cj].mean() >= 45:
                ouv.append((k, i * p, j * p, faible, float(z["al"][m, cj].mean())))
            elif clos and w <= 25 and libre[i:j].mean() > 0.6:                              # le reste de la limite : le laser n'aurait pas raté un mur, c'est une grille ou un grillage
                leger = genre[k] in (GRILLE, GRILLAGE) or w > 3.0 and not pont[k]
                seg.append([k, i * p, j * p, (GRILLE if rue[k] else GRILLAGE) if leger else int(genre[k]), min(float(haut[k]), 1.6) if leger else float(haut[k]), VOISINES if w > 3.0 and not pont[k] else int(preuve[k])])
    portails = portes(z, off, seg, ouv, rue, parc, L, C, bati, vu)
    # vraie place, coins refermés
    P = []
    for k, i, j, *_ in seg:
        d = decal[k]; e = lambda s: a[k] + u[k] * s + nor[k] * (d[0] + (d[1] - d[0]) * s / L[k])
        P.append([e(i), e(j)])
    P = np.array(P).reshape(-1, 2, 2); K = np.array([s[0] for s in seg], int)
    P = coins(P, seg, K, a, b, L)
    garde = doublons(P, K, src, decal, L); Q = P.reshape(-1, 4); Q[garde] = clotures.raccorde(Q[garde])
    # ce qui ne tient à rien s'en va : ni autre clôture, ni maison, ni portail au bout
    bout = lambda k, s: z["fac"][off[k] + min(int(s / L[k] * (off[k + 1] - off[k])), off[k + 1] - off[k] - 1)].min() <= 12
    porte = np.array([a[k] + u[k] * s + nor[k] * (decal[k][0] + (decal[k][1] - decal[k][0]) * s / L[k]) for k, s, *_ in portails]).reshape(-1, 2)
    entier = lambda k, i, j: rue[k] != 0 and L[k] >= 5 and j - i > 0.85 * L[k] and t["part"][k] >= 0.75      # la devanture d'un jardin, close d'un coin à l'autre
    tenu = np.array([bout(q[0], q[1]) or bout(q[0], q[2]) or entier(*q[:3]) for q in seg], bool)
    if len(porte) and len(Q):
        tenu |= np.min([cKDTree(porte).query(Q[:, c])[0] for c in (slice(0, 2), slice(2, 4))], 0) < 2.6
    seuls = np.zeros(len(P), bool); seuls[garde] = clotures.isoles(Q[garde], tenu[garde], src[K[garde]] > 0); garde &= ~seuls
    res = dict(s=[], g=[], h=[], r=[], p=[])
    for i in np.flatnonzero(garde):
        k = K[i]
        if math.dist(P[i, 0], P[i, 1]) < 0.6:
            continue
        res["s"].append([round(float(v), 2) for v in P[i].ravel()]); res["g"].append(int(seg[i][3] + 16 * seg[i][5])); res["h"].append(round(float(seg[i][4]), 2)); res["r"].append(int(rue[k] != 0))
    for k, s, larg, sorte in portails:
        d = decal[k][0] + (decal[k][1] - decal[k][0]) * s / L[k]; q = a[k] + u[k] * s + nor[k] * d; w = nor[k] * rue[k]
        res["p"].append([round(float(q[0]), 2), round(float(q[1]), 2), round(math.atan2(w[1], w[0]) % (2 * math.pi), 3), round(float(larg), 2), int(sorte)])
    lon = np.hypot(*(P[:, 1] - P[:, 0]).T) if len(P) else np.zeros(0)
    st = dict(lignes=n, vues=int(vu.sum()), muettes=int(muet.sum()), suppose_km=round(sum(q[2] - q[1] for q, g in zip(seg, garde) if g and q[5] == VOISINES) / 1000, 2), vides=int((~pose).sum()), seuls=int(seuls.sum()), km=round(float(lon[garde].sum()) / 1000, 2), doublons_km=round(float(lon[~garde].sum()) / 1000, 2), portails=len(res["p"]))
    return res, dict(st=st, pose=pose, genre=genre, haut=haut, preuve=preuve, rue=rue, T=T, muet=muet, vu=vu)


PORTE = 3.8                                                     # m, portail et ses deux piliers


def portes(z, off, seg, ouv, rue, parc, L, C, bati, vu):
    """Portails : d'abord dans les ouvertures que le laser voit devant une allée ; sinon, un par propriété, en face de l'allée la plus nette, s'il y en a une. Coupe les tronçons à la largeur du portail."""
    out, servi = [], {}
    cote = lambda k: 1 if rue[k] == 1 else 0                    # colonne du jardin
    for k, i, j, faible, _ in sorted(ouv, key=lambda o: abs(o[2] - o[1] - 4.0) - o[4] / 25):
        w = j - i; p = parc[k]
        if p < 0 or bati[p] < 30 or servi.get(p, 0) >= 2:
            continue
        s = (i + j) / 2; larg = min(w, PORTE); out.append((k, s, larg, 0 if faible > 0.35 or w <= 4.6 else 1)); servi[p] = servi.get(p, 0) + 1
        for q in seg:                                           # la clôture va jusqu'aux piliers
            if q[0] == k and abs(q[2] - i) < 0.01:
                q[2] = max(q[2], s - PORTE / 2 if w <= 5.6 else q[2])
            elif q[0] == k and abs(q[1] - j) < 0.01:
                q[1] = min(q[1], s + PORTE / 2 if w <= 5.6 else q[1])
    par = {}
    for q in seg:
        k = q[0]
        if rue[k] and parc[k] >= 0 and vu[k]:
            par.setdefault(int(parc[k]), []).append(q)
    for p, S in par.items():
        if servi.get(p) or bati[p] < 40:
            continue
        best = (0.9, None)
        for q in S:
            k, i, j = q[:3]; n = off[k + 1] - off[k]; pas = L[k] / n; c = cote(k); hm = C[k][1]
            al = z["al"][off[k]:off[k + 1], c] / 100.0; ar = z["al"][off[k]:off[k + 1], 1 - c] / 100.0; fa = z["fac"][off[k]:off[k + 1], c] / 10.0; larg = max(1, int(round(3.0 / pas)))
            for m in range(int(round(i / pas)), int(round(j / pas)) - larg + 1):
                s = (m + larg / 2) * pas
                if s - i < PORTE / 2 - 0.3 or j - s < PORTE / 2 - 0.3:
                    continue
                if al[m:m + larg].mean() < 0.65 or ar[m:m + larg].mean() < 0.45:
                    continue                                    # de l'herbe devant ou derrière : on n'y passe pas en voiture
                v = al[m:m + larg].mean() + 0.15 * (1 - abs(al.mean())) - (0.3 if np.median(fa[m:m + larg]) > 22 else 0) + 0.05 * (min(s - i, j - s) < 3.0)
                dedans, autour = hm[m:m + larg], np.r_[hm[max(0, m - 4):m], hm[m + larg:m + larg + 4]]; autour = autour[autour > 0.3]
                v += 0.15 * (len(autour) >= 3 and abs(np.median(dedans) - np.median(autour)) > 0.15)      # le portail n'a pas la hauteur du mur
                if v > best[0]:
                    best = (v, (q, s))
        if best[1]:
            q, s = best[1]; out.append((q[0], s, PORTE, 0)); seg.append([q[0], s + PORTE / 2, q[2], *q[3:]]); q[2] = s - PORTE / 2
    seg[:] = [q for q in seg if q[2] - q[1] >= 0.6]
    return out


def coins(P, seg, K, a, b, L):
    """Referme les angles : les bouts de clôture partis du même sommet du cadastre se rejoignent au point le plus proche de toutes leurs droites."""
    N = {}
    for i, (k, s0, s1, *_) in enumerate(seg):
        for bout, s, q in ((0, s0, a[k]), (1, s1, b[k])):
            if (s < 0.05 and bout == 0) or (s > L[k] - 0.05 and bout == 1):
                N.setdefault((round(float(q[0]), 1), round(float(q[1]), 1)), []).append((i, bout))
    Q = P.copy()
    for bouts in N.values():
        if len(bouts) < 2:
            continue
        p = np.array([P[i, e] for i, e in bouts]); d = np.array([P[i, 1] - P[i, 0] for i, _ in bouts]); d /= np.maximum(1e-6, np.hypot(*d.T))[:, None]; n = np.column_stack([-d[:, 1], d[:, 0]])
        A = np.vstack([n, np.eye(2) * 0.15]); y = np.r_[(n * p).sum(1), p.mean(0) * 0.15]; c = np.linalg.lstsq(A, y, rcond=None)[0]
        for (i, e), q in zip(bouts, p):
            if np.hypot(*(c - q)) < 1.3:
                Q[i, e] = c
    return Q


def doublons(P, K, src, decal, L):
    """Deux lignes voisines peuvent tomber sur la même clôture : garde OpenStreetMap, puis la BD TOPO, puis la ligne la moins déplacée."""
    import shapely
    if not len(P):
        return np.zeros(0, bool)
    G = shapely.linestrings(P); lon = np.maximum(0.01, shapely.length(G)); d = (P[:, 1] - P[:, 0]) / lon[:, None]
    rang = np.where(src[K] == 2, 0.0, np.where(src[K] == 1, 0.5, 1 + np.abs(decal[K]).mean(1))) - 0.002 * np.minimum(lon, 24)
    i, j = shapely.STRtree(G).query(G, predicate="dwithin", distance=1.0); m = (i != j) & (rang[i] > rang[j]) & (np.abs((d[i] * d[j]).sum(1)) > 0.94)
    i, j = i[m], j[m]; garde = np.ones(len(P), bool)
    for k in np.argsort(rang):                                  # du plus sûr au moins sûr ; une ligne écartée n'écarte personne
        v = j[i == k]; v = v[garde[v]]
        if len(v):
            pt = shapely.points(P[k, 0] + (P[k, 1] - P[k, 0]) * ((np.arange(9) + 0.5) / 9)[:, None]); u = shapely.multilinestrings([P[q] for q in v])
            garde[k] = (shapely.distance(pt, u) < 0.8).mean() < 0.55
    return garde


def sortes(bl, z):
    """Genre écrit dans OpenStreetMap (matière, sorte de clôture) pour chaque ligne qui en vient ; -1 sans précision."""
    import gzip
    import shapely
    global _osm
    if _osm is None:
        F = []
        for t, p in json.loads(gzip.open(os.path.join(R.ICI, "releves", "osm_barrieres.json.gz")).read()):
            ft, ma = t.get("fence_type", ""), t.get("material", ""); g = -1
            if t["barrier"] == "fence":
                g = GRILLAGE if ft in ("wire", "chain_link", "barbed_wire", "electric") else GRILLE if ft in ("railing", "bars", "metal") else BOIS if ft in ("wood", "paling", "split_rail", "pole") or ma == "wood" else MUR if ft == "concrete" else GRILLE if ma == "metal" else -1
                if g == BOIS and ft in ("split_rail", "pole"):
                    g = LISSES
            elif t["barrier"] == "wall":
                g = MUR if ma in ("concrete", "brick", "plaster") else PIERRE if ma in ("stone", "dry_stone") or t.get("wall") in ("dry_stone", "stone") else -1
            if g >= 0 and len(p) > 1:
                F.append((g, shapely.LineString(p)))
        _osm = np.array([g for g, _ in F]), shapely.STRtree([l for _, l in F])
    ix, iy = map(int, bl.split("_")); out = np.full(len(z["a"]), -1, np.int8); m = np.flatnonzero(z["src"] == 2)
    if len(m):
        i, j = _osm[1].query(shapely.points((z["a"][m] + z["b"][m]) / 2.0 + [ix * 2000, iy * 2000]), predicate="dwithin", distance=0.7); out[m[i]] = _osm[0][j]
    return out


_osm = None


def tout(releves, sortie, blocs):
    import glob
    import time
    F = {os.path.basename(f)[:-4]: f for f in glob.glob(os.path.join(releves, "**", "*_*.npz"), recursive=True)}
    os.makedirs(sortie, exist_ok=True)
    for bl in blocs or sorted(F):
        if bl not in F:
            print(bl, "pas de relevé"); continue
        t0 = time.time()
        with np.load(F[bl]) as f:
            z = {k: f[k] for k in f.files}
        z["sorte"] = sortes(bl, z); res, d = juge(z); json.dump(res, open(os.path.join(sortie, bl + ".json"), "w"), separators=(",", ":")); print(bl, d.get("st"), round(time.time() - t0, 1), "s", flush=True)
