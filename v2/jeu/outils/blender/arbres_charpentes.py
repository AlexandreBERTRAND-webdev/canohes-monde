"""Fabrique les arbres du jeu : charpente qui pousse vers la lumière (colonisation d'espace), rameaux posés au bout des branches, ombrage propre précalculé.
Usage : python arbres_charpentes.py <arbres.bin>     (numpy et scipy suffisent ; lancé une fois, à la main)
Chaque essence a trois variantes et trois niveaux : fin (de près), simple (moyenne distance), ombre (ombre portée au loin).
Fichier : gzip( u32 longueur du JSON, JSON, bourrage à 4, tableaux i16 puis i8 puis u8 ). Lu par src/rendu/arbres_modeles.js.
Repère de travail : hauteur 1, largeur = forme (largeur / hauteur type de l'essence), y vers le haut. À l'export la largeur est ramenée à 1."""
import gzip, json, math, sys
import numpy as np
from scipy.spatial import cKDTree

MAX = dict(fin=496, simple=96, ombre=16)                       # quadrilatères par modèle et par niveau (identique dans arbres_modeles.js)
U = 20000.0                                                    # pas des coordonnées en entiers courts
V = lambda *a: np.array(a, float)
unit = lambda v: v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-9)
BRUNE, PLATANE, PINE, PALMIERE = 28, 29, 30, 31                # cases d'écorce de l'atlas


class Arbre:
    def __init__(self, graine, forme):
        self.r = np.random.default_rng(graine); self.forme = forme
        self.cartes, self.tubes = [], []                       # (centre, a, b, normale, case, teinte, souplesse) ; (points, rayons, côtés, case, teinte)

    def carte(self, p, d, n0, t, case, normale, teinte=(1, 1, 1), souple=0.6, large=1.0):
        """Rameau attaché en p, poussant vers d, de demi-taille t, plan aussi perpendiculaire que possible à n0."""
        d = unit(d); a = np.cross(d, n0); a = unit(a) if np.linalg.norm(a) > 1e-3 else unit(np.cross(d, V(0.3, 0.9, 0.2)))
        self.cartes.append([p + d * t * 0.94, a * t * large * (1 if self.r.random() < 0.5 else -1), d * t, unit(normale), case, np.array(teinte, float), souple])

    def tube(self, P, R, cotes, case, teinte):
        self.tubes.append([np.asarray(P, float), np.asarray(R, float), cotes, case, np.asarray(teinte, float)])


def pousse(r, tronc, A, pas=0.036, voit=0.3, tue=0.055, monte=0.12, tours=90, noueux=0.0):
    """Colonisation d'espace : les branches poussent vers les points d'attraction A. Rend noeuds, parents."""
    N = [p for p in tronc]; pere = list(range(-1, len(tronc) - 1)); A = A.copy()
    for _ in range(tours):
        if not len(A):
            break
        T = np.array(N); d, i = cKDTree(T).query(A); proche = d < voit
        if not proche.any():                                   # personne ne voit de point : on tend vers le plus proche
            proche = d <= d.min() + 1e-9
        G = {}
        for a, k in zip(A[proche], i[proche]):
            G.setdefault(int(k), []).append(unit(a - T[k]))
        ajoute = 0
        for k, L in G.items():
            v = unit(np.sum(L, 0)); v = unit(v + V(0, monte, 0) + r.normal(0, 0.10 + noueux, 3)); q = T[k] + v * pas
            if min(np.linalg.norm(np.array(N[max(0, len(N) - 400):]) - q, axis=1)) < pas * 0.35:
                continue
            N.append(q); pere.append(k); ajoute += 1
        d, _ = cKDTree(np.array(N)).query(A); A = A[d > tue]
        if not ajoute:
            break
    return np.array(N), np.array(pere)


def rayons(N, pere, tronc, expo=2.35):
    """Loi des tuyaux : la section d'une branche est la somme de ce qu'elle porte ; le tronc a le rayon demandé."""
    n = len(N); s = np.zeros(n); fils = np.bincount(pere[pere >= 0], minlength=n); s[fils == 0] = 1
    for k in range(n - 1, 0, -1):
        s[pere[k]] += s[k]
    R = s ** (1 / expo); return R / R[0] * tronc, fils


def branches(N, pere, R):
    """Découpe l'arbre en chemins continus, du plus gros au plus fin."""
    n = len(N); suite = np.full(n, -1)
    for k in np.argsort(R[1:]) + 1:
        suite[pere[k]] = k
    dep = [0] + [k for k in range(1, n) if suite[pere[k]] != k]; L = []
    for k in dep:
        c = [pere[k], k] if k else [0]
        while suite[c[-1]] >= 0:
            c.append(suite[c[-1]])
        if len(c) > 1:
            L.append(c)
    return sorted(L, key=lambda c: -R[c[1]])


def bois(a, N, pere, R, niveau, case, teinte, budget, y0):
    """Tubes des branches assez grosses, points allégés, moins de côtés pour les plus fines."""
    reste = budget
    for c in branches(N, pere, R):
        r = R[c].copy(); r[0] = min(r[0], r[1] * 1.15) if c[0] else r[0]
        if r[1] < {"fin": 0.0034, "simple": 0.0065, "ombre": 0.016}[niveau]:
            continue
        gros = c[0] == 0; saut = {"fin": 4 if gros else 5, "simple": 7, "ombre": 12}[niveau]; pied = {"fin": 2, "simple": 4, "ombre": 12}[niveau] if gros else saut   # le tronc garde plus de points : courbe douce, pas de coude
        idx = sorted(set(list(range(0, min(len(c), 13), pied)) + list(range(12 if gros else 0, len(c), saut)) + [len(c) - 1])); idx = [i for i in idx if r[i] > {"fin": 0.0022, "simple": 0.004, "ombre": 0.008}[niveau]] or [0, len(c) - 1]
        if niveau == "ombre":
            idx = [0, len(c) - 1]
        if len(idx) < 2:
            continue
        cotes = {"fin": 6 if gros else 4 if r[1] > 0.4 * R[0] else 3, "simple": 4 if gros else 3, "ombre": 3}[niveau]; q = cotes * (len(idx) - 1)
        if q > reste:
            continue
        reste -= q; P = N[np.array(c)[idx]]; rr = r[idx]
        if gros and niveau != "ombre":                         # empattement au pied
            P = np.vstack([P[0] - [0, 0.05, 0], P[0] + [0, 0.02, 0], P[1:]]); rr = np.concatenate([[rr[0] * 1.55, rr[0] * 1.08], rr[1:]]); reste -= cotes
        sombre = 1 - 0.35 * np.clip((P[:, 1].mean() - y0) / 0.3, 0, 1)
        a.tube(P, rr, cotes, case, np.array(teinte) * sombre)
    return budget - reste


def ombrage(cartes, force=0.80, sol=0.46):
    """Part du ciel vue par chaque rameau à travers les autres : le coeur et le dessous de la couronne s'assombrissent."""
    if len(cartes) < 3:
        return np.ones(len(cartes))
    C = np.array([c[0] for c in cartes]); t = np.array([np.linalg.norm(c[2]) for c in cartes]); k = np.arange(26); y = 1 - (k + 0.5) / 26 * 1.25; m = np.sqrt(1 - np.clip(y, -1, 1) ** 2); D = np.column_stack([m * np.cos(k * 2.4), y, m * np.sin(k * 2.4)])
    W = 0.35 + np.clip(D[:, 1], 0, 1); E = C[None] - C[:, None]; T = np.zeros(len(C))
    for d, w in zip(D, W):
        s = E @ d; p2 = (E ** 2).sum(-1) - s ** 2; n = ((s > t.mean() * 0.4) & (p2 < (t.mean() * 1.05) ** 2)).sum(1); T += w * force ** n
    return sol + (1 - sol) * np.clip(T / W.sum() * 1.35, 0, 1)


def lobes(r, K, centre, rx, ry, rl, plat=1.0, fond=-0.55, creux=0.72):
    """Boules de feuillage réparties dans la couronne, de tailles inégales : silhouette bosselée, jamais une sphère."""
    L = []; dec = r.uniform(0, 6.28)
    for k in range(K):
        y = fond + (0.96 - fond) * (k + 0.5) / K; a = dec + k * 2.4 + r.normal(0, 0.35); m = math.sqrt(max(0.03, 1 - y * y)) * creux * r.uniform(0.72, 1.12); s = r.uniform(0.72, 1.2) * (1 - 0.22 * max(0, y))
        L.append((centre + V(math.cos(a) * m * rx, y * ry * creux * 1.02, math.sin(a) * m * rx), rl * rx * s, rl * ry * s * plat))
    return L


def attraits(r, L, n):
    """Points d'attraction dans les lobes, plus nombreux près de leur surface."""
    v = np.array([l[1] ** 2 * l[2] for l in L]); k = r.choice(len(L), n, p=v / v.sum()); d = unit(r.normal(size=(n, 3))); q = r.random(n) ** 0.30
    return np.array([L[i][0] for i in k]) + d * q[:, None] * np.array([[L[i][1], L[i][2], L[i][1]] for i in k]), k


def rameaux(a, r, N, pere, R, L, o, nb, taille):
    """Rameaux feuillés au bout des branches, bien répartis, tournés vers l'extérieur et la lumière."""
    n = len(N); fils = np.bincount(pere[pere >= 0], minlength=n); fin = R < o.get("fines", 0.0052); fin &= N[:, 1] > o["base"] * 0.9; I = np.flatnonzero(fin); T = N[I]
    w = np.where(fils[I] == 0, 0.0, 0.35) + r.random(len(I)) * 0.5
    ordre = I[np.argsort(w)]; garde, P = [], np.zeros((0, 3)); d = taille * 0.62
    while len(garde) < nb and d > taille * 0.08:                # espacement qui se resserre jusqu'à atteindre le nombre voulu
        for k in ordre:
            if len(garde) >= nb:
                break
            if not len(P) or np.min(((P - N[k]) ** 2).sum(1)) > d * d:
                garde.append(k); P = np.vstack([P, N[k]])
        d *= 0.72
    seuls = len(garde); garde += list(r.choice(garde, max(0, nb - seuls))) if seuls else []      # charpente trop maigre : un second rameau sur les mêmes bouts
    c0 = V(0, o["base"] + (1 - o["base"]) * o.get("coeur", 0.42), 0); LC = np.array([l[0] for l in L]); LR = np.array([l[1] for l in L])
    for q_, k in enumerate(garde):
        p = N[k] + (r.normal(0, taille * 0.45, 3) if q_ >= seuls else 0); g = unit(p - N[max(0, pere[k])]); l = np.argmin(np.linalg.norm(LC - p, axis=1) / LR); dl = unit(p - LC[l]); dc = unit((p - c0) * [1, o.get("aplat", 1.0), 1])
        d_ = unit(g * 0.55 + dl * 0.55 + dc * 0.45 + V(0, o.get("monte", 0.15), 0) + r.normal(0, 0.34, 3)); nor = unit(dl * 0.55 + dc * 0.75 + V(0, 0.22, 0))
        q = r.random() < o.get("fleurs", 0); case = o["fleur"] if q else o["cases"][r.integers(len(o["cases"]))]
        j = r.normal(0, 0.05); a.carte(p - d_ * taille * 0.35, d_, unit(r.normal(size=3) + nor * 0.5), taille * r.uniform(0.78, 1.22), case, nor, V(1 + j, 1, 1 - j) * r.uniform(0.9, 1.1), o.get("souple", 0.6), o.get("large", 1.0))


def feuillu(graine, forme, o):
    """Arbre à branches : renvoie les trois niveaux, tirés de la même charpente."""
    r = np.random.default_rng(graine); base = o["base"] * r.uniform(0.86, 1.14); o = {**o, "base": base}; h = 1 - base; rx = forme * 0.5
    c = V(r.normal(0, 0.03) * rx, base + h * 0.5, r.normal(0, 0.03) * rx); L = lobes(r, o["lobes"] + int(r.integers(-1, 2)), c, rx * 0.98, h * 0.5, o["lobe"], o.get("plat", 1.0), o.get("fond", -0.55), o.get("creux", 0.70))
    if o.get("ombrelle"):                                      # pin parasol : galettes de feuillage à la même hauteur
        L = [(V(math.cos(k * 2.4 + 0.5) * rx * 0.62 * math.sqrt((k + 0.4) / o["lobes"]) * 1.12, 0.865 + 0.05 * (1 - (k + 0.4) / o["lobes"]) + r.normal(0, 0.012), math.sin(k * 2.4 + 0.5) * rx * 0.62 * math.sqrt((k + 0.4) / o["lobes"]) * 1.12), rx * 0.40 * r.uniform(0.85, 1.15), 0.062) for k in range(o["lobes"])]
    A, _ = attraits(r, L, o.get("attraits", 620)); tr = o["tronc"]; pen = o.get("penche", 0.02)
    nt = max(3, int(base * o.get("fourche", 0.92) / 0.045)); s = np.linspace(0, 1, nt + 1)[:, None]; b1, b2 = r.normal(0, pen, 3) * [1, 0, 1], r.normal(0, pen, 3) * [1, 0, 1]
    tronc = np.hstack([0 * s, s * base * o.get("fourche", 0.92), 0 * s]) + s ** 1.6 * b1 * 1.5 + np.sin(s * math.pi * 1.2) ** 1 * b2 * 0.45
    N, pere = pousse(r, tronc, A, monte=o.get("monteB", 0.10), noueux=o.get("noueux", 0.0), voit=o.get("voit", 0.3)); R, _ = rayons(N, pere, tr, o.get("expo", 2.35)); S = {}
    for niv, (nb, t) in dict(fin=(o["n"], o["t"]), simple=(int(o["n"] * 0.28), o["t"] * 1.6), ombre=(12, o["t"] * 3.5)).items():
        a = Arbre(graine + 5, forme); q = bois(a, N, pere, R, niv, o["ecorce"], o["bois"], {"fin": 180, "simple": 27, "ombre": 3}[niv], base); rameaux(a, np.random.default_rng(graine + 9), N, pere, R, L, o, min(nb, MAX[niv] - q), t); S[niv] = a
    return S


def conifere(graine, forme, o):
    """Sapin, pin à crochets : tronc droit, verticilles de branches qui retombent puis se redressent, cime en flèche."""
    S = {}
    for niv, (ne, par, k) in dict(fin=(o["etages"], o["par"], 1), simple=(int(o["etages"] * 0.52), max(4, o["par"] - 2), 1.4), ombre=(4, 3, 2.2)).items():
        r = np.random.default_rng(graine); a = Arbre(graine, forme); x = r.normal(0, 0.012, 2); k0 = [0, 3] if niv == "ombre" else [0, 1, 2, 3]; a.tube(np.array([V(0, -0.05, 0), V(0, 0.03, 0), V(x[0], 0.45, x[1]), V(0, 0.97, 0)])[k0], (np.array([1.4, 1.0, 0.58, 0.05]) * o["tronc"])[k0], {"fin": 8, "simple": 5, "ombre": 3}[niv], o["ecorce"], o["bois"]); trou = r.uniform(0, 6.28)
        for e in range(ne):
            t = (e + 0.3) / ne; y = o["base"] + (0.965 - o["base"]) * t ** 0.92; env = forme * 0.5 * ((1 - t) ** o["profil"]) * min(1, 0.55 + 3.2 * t) + 0.012; dec = r.uniform(0, 6.28); m = par if t < 0.75 else max(3, par - 2)
            for j in range(m):
                b = dec + 6.283 * (j + r.uniform(-0.22, 0.22)) / m; lg = env * r.uniform(0.74, 1.12) * (1 - o.get("trous", 0.0) * max(0, math.cos(b - trou - e * 0.5))); w = V(math.cos(b), 0, math.sin(b)); pen = o["pente"] * (1 - 1.15 * t) + r.normal(0, 0.06); d = unit(w - V(0, pen, 0)); p = V(0, y + r.normal(0, 0.006), 0)
                T = max(lg * 0.60, 0.030); nr = unit(w * 0.85 + V(0, 0.65, 0)); sombre = 0.62 + 0.38 * t + r.normal(0, 0.05); v = V(1, 1, 1) * sombre * r.uniform(0.92, 1.08)
                case = o["cases"][r.integers(len(o["cases"]))]; a.carte(p, d, V(0, 1, 0) + r.normal(0, 0.18, 3), T, case, nr, v, 0.4, o["large"] * k)
                if niv == "fin" and lg > 0.03:                 # un rameau dressé par branche : de l'épaisseur vue de côté
                    a.carte(p + d * lg * r.uniform(0.25, 0.5), unit(d + V(0, 0.35, 0) + np.cross(w, V(0, 1, 0)) * r.normal(0, 0.6)), np.cross(d, V(0, 1, 0)) + V(0, 0.4, 0), T * o.get("dresse", 0.72), case, nr, v * 1.05, 0.5, o["large"] * 1.1)
        for j in range(1 if niv == "ombre" else 2):
            a.carte(V(0, 0.89, 0), V(0, 1, 0), V(math.cos(j * 1.57), 0, math.sin(j * 1.57)), 0.058, o["cases"][0], V(math.cos(j), 0.6, math.sin(j)), (1.0, 1.0, 1.0), 0.6, 0.42)
        S[niv] = a
    return S


def cypres(graine, forme, o):
    S = {}
    for niv, (n, t) in dict(fin=(340, 0.047), simple=(66, 0.105), ombre=(9, 0.27)).items():
        r = np.random.default_rng(graine); a = Arbre(graine, forme); a.tube([V(0, -0.05, 0), V(0, 0.02, 0), V(0, 0.35, 0)], [0.026, 0.017, 0.012], {"fin": 7, "simple": 5, "ombre": 3}[niv], BRUNE, (0.95, 0.92, 0.9)); f1, f2 = r.uniform(0, 6.28, 2)
        for k in range(n):
            s = (k + 0.5) / n; y = 0.02 + 0.93 * s ** 0.95; prof = min(1, 0.55 + 3.5 * s) * (1 - s ** 2.6) ** 0.72 + 0.05; b = k * 2.39996; R = forme * 0.5 * 0.70 * prof * (1 + 0.12 * math.sin(3 * b + f1 + y * 14) + 0.10 * math.sin(b + f2 + y * 5)) * r.uniform(0.75, 1.0); w = V(math.cos(b), 0, math.sin(b))
            a.carte(w * R + V(0, y - t * 0.9, 0), V(0, 1, 0) + w * r.uniform(0.0, 0.22) + r.normal(0, 0.06, 3), w + r.normal(0, 0.45, 3) * [1, 0, 1], t * r.uniform(0.85, 1.2), 11, unit(w + V(0, 0.28, 0)), V(1, 1, 1) * r.uniform(0.86, 1.12) * (0.72 + 0.28 * s), 0.35, 0.62)
        S[niv] = a
    return S


def palmier(graine, forme, o):
    S = {}
    for niv, (n, seg) in dict(fin=(44, 4), simple=(24, 3), ombre=(6, 2)).items():
        r = np.random.default_rng(graine); a = Arbre(graine, forme); px = r.normal(0, 0.03, 2); top = V(px[0], 0.72, px[1]); c = {"fin": 9, "simple": 6, "ombre": 3}[niv]
        k0 = [1, 4] if niv == "ombre" else [0, 1, 2, 3, 4]
        a.tube(np.array([V(0, -0.05, 0), V(0, 0.02, 0), V(px[0] * 0.2, 0.3, px[1] * 0.2), V(px[0] * 0.75, 0.62, px[1] * 0.75), top + [0, 0.03, 0]])[k0], np.array([0.05, 0.034, 0.03, 0.031, 0.036])[k0], c, PALMIERE, (1, 0.97, 0.92))
        for k in range(n):
            t = k / n; b = k * 2.39996 + r.normal(0, 0.1); el = 1.35 - 2.15 * t + r.normal(0, 0.10); L = forme * 0.5 * r.uniform(1.02, 1.2) * (0.86 + 0.3 * math.sin(math.pi * min(1, t + 0.25))); w = V(math.cos(b), 0, math.sin(b)); p = top + V(0, 0.02 - 0.04 * t, 0); P = [p]; e = el
            for _ in range(seg):
                p = p + (w * math.cos(e) + V(0, math.sin(e), 0)) * L / seg; P.append(p); e -= (0.95 + 0.35 * (1 - t)) / seg
            cote = np.cross(w, V(0, 1, 0)); ton = (0.62 + 0.42 * (1 - t)) * r.uniform(0.92, 1.08); v = V(1, 1, 1) * ton if t < 0.90 else V(1.35, 1.05, 0.75) * ton
            for q in range(seg):                               # palme en bandes : la case est découpée dans sa longueur (champ « bande »)
                m, d = (P[q] + P[q + 1]) / 2, P[q + 1] - P[q]; nr = unit(np.cross(cote, d)); nr = nr if nr[1] > 0 else -nr
                a.cartes.append([m, cote * L * (0.30 if niv != "ombre" else 0.5), d / 2 * 1.01, unit(nr + V(0, 0.5, 0) + w * 0.3), 12, v * (0.8 + 0.2 * (q + 1) / seg), 0.35 + 0.5 * q / seg, (q / seg, (q + 1) / seg)])
        S[niv] = a
    return S


def buisson(graine, forme, o):
    """Arbuste à plusieurs tiges, feuillage jusqu'au sol."""
    S = {}
    for niv, (n, t) in dict(fin=(o["n"], o["t"]), simple=(int(o["n"] * 0.34), o["t"] * 1.6), ombre=(12, o["t"] * 2.6)).items():
        r = np.random.default_rng(graine); a = Arbre(graine, forme); L = [(V(r.normal(0, 0.30) * forme * 0.5, r.uniform(0.30, 0.52), r.normal(0, 0.30) * forme * 0.5), forme * 0.5 * r.uniform(0.42, 0.62), r.uniform(0.32, 0.42)) for _ in range(o["lobes"])]
        for k in range(n):
            l = L[k % len(L)]; y = 1 - (k // len(L) + 0.5) / max(1, n // len(L)) * 1.95; b = k * 2.39996; m = math.sqrt(max(0, 1 - min(1, y * y))); d = V(math.cos(b) * m, y, math.sin(b) * m); p = l[0] + d * [l[1], l[2], l[1]] * r.uniform(0.55, 0.8); p[1] = max(p[1], 0.03 + 0.05 * r.random()); q = r.random() < o.get("fleurs", 0) and d[1] > -0.2
            c = o["fleur"] if q else o["cases"][r.integers(len(o["cases"]))]; j = r.normal(0, 0.05); a.carte(p - d * t * 0.5, d + V(0, 0.45, 0) + r.normal(0, 0.3, 3), unit(r.normal(size=3)), t * r.uniform(0.8, 1.2), c, unit(d + V(0, 0.45, 0)), V(1 + j, 1, 1 - j) * r.uniform(0.9, 1.1), 0.4)
        S[niv] = a
    return S


def cannes(graine, forme, o):
    S = {}
    for niv, n in dict(fin=14, simple=7, ombre=4).items():
        r = np.random.default_rng(graine); a = Arbre(graine, forme)
        for k in range(n):
            b = k * 2.4; m = 0.5 * forme * 0.62 * math.sqrt((k + 0.3) / n); w = V(math.cos(b), 0, math.sin(b)); t = 0.5 * r.uniform(0.78, 1.0); a.carte(w * m - V(0, 0.02, 0), V(0, 1, 0) + w * 0.10, V(math.cos(k * 1.9), 0, math.sin(k * 1.9)), t, 20, V(w[0] * 0.5, 1, w[2] * 0.5), V(1, 1, 1) * r.uniform(0.85, 1.1), 0.7, 0.75)
        S[niv] = a
    return S


GRIS, BRUN, CLAIR, LIEGE = (0.88, 0.88, 0.90), (0.95, 0.90, 0.86), (1.0, 1.0, 1.0), (1.05, 0.82, 0.68)
# dans l'ordre du générateur (nature_arbres.py) : nom, largeur / hauteur type, fabrique, réglages
TABLE = [
    ("feuillu", 0.80, feuillu, dict(base=0.22, lobes=9, lobe=0.47, n=300, t=0.080, tronc=0.021, cases=[0, 1], ecorce=BRUNE, bois=BRUN)),
    ("chêne vert", 0.88, feuillu, dict(base=0.18, lobes=10, lobe=0.46, n=330, t=0.088, tronc=0.027, cases=[2, 3], ecorce=BRUNE, bois=GRIS, noueux=0.10)),
    ("chêne liège", 0.95, feuillu, dict(base=0.30, lobes=8, lobe=0.40, creux=0.78, n=300, t=0.088, tronc=0.036, cases=[2, 3], ecorce=BRUNE, bois=LIEGE, noueux=0.12, penche=0.05, expo=2.1)),
    ("platane", 0.80, feuillu, dict(base=0.30, lobes=11, lobe=0.43, creux=0.74, n=320, t=0.074, tronc=0.024, cases=[4, 5], ecorce=PLATANE, bois=CLAIR, noueux=0.05, expo=2.2, monteB=0.2)),
    ("olivier", 1.05, feuillu, dict(base=0.26, lobes=8, lobe=0.42, creux=0.76, n=300, t=0.094, tronc=0.050, cases=[6, 7], ecorce=BRUNE, bois=GRIS, noueux=0.12, penche=0.07, fourche=0.85, expo=1.9, souple=0.7)),
    ("pin d'Alep", 0.75, feuillu, dict(base=0.36, lobes=9, lobe=0.42, creux=0.76, plat=0.72, n=300, t=0.074, tronc=0.020, cases=[8, 9], ecorce=PINE, bois=CLAIR, noueux=0.06, penche=0.05, monte=0.35, monteB=0.02)),
    ("pin parasol", 1.05, feuillu, dict(base=0.66, lobes=13, lobe=0.4, ombrelle=1, n=320, t=0.074, tronc=0.023, cases=[8, 9], ecorce=PINE, bois=CLAIR, penche=0.05, monte=0.55, monteB=0.05, voit=0.5, attraits=700, fourche=0.8, aplat=2.2)),
    ("cyprès", 0.20, cypres, {}),
    ("palmier", 0.75, palmier, {}),
    ("sapin", 0.42, conifere, dict(base=0.04, etages=24, par=7, profil=0.88, pente=0.50, tronc=0.017, cases=[10], ecorce=BRUNE, bois=GRIS, large=0.70)),
    ("pin à crochets", 0.52, conifere, dict(base=0.10, etages=18, par=8, profil=0.66, pente=0.05, tronc=0.021, cases=[26], ecorce=PINE, bois=(0.8, 0.8, 0.82), large=1.05, trous=0.25, dresse=1.0)),
    ("hêtre", 0.72, feuillu, dict(base=0.20, lobes=11, lobe=0.45, n=320, t=0.076, tronc=0.019, cases=[1, 0], ecorce=PLATANE, bois=(0.8, 0.82, 0.84), monteB=0.25)),
    ("peuplier", 0.34, feuillu, dict(base=0.10, lobes=13, lobe=0.62, creux=0.52, fond=-0.9, n=300, t=0.062, tronc=0.019, cases=[27], ecorce=BRUNE, bois=(1.05, 1.05, 1.05), monteB=0.9, monte=0.8, voit=0.22)),
    ("fruitier", 1.05, feuillu, dict(base=0.26, lobes=8, lobe=0.45, creux=0.72, n=270, t=0.096, tronc=0.034, cases=[15], ecorce=BRUNE, bois=BRUN, fourche=0.75)),
    ("eucalyptus", 0.60, feuillu, dict(base=0.34, lobes=10, lobe=0.34, creux=0.82, n=290, t=0.070, tronc=0.018, cases=[13], ecorce=PLATANE, bois=(1.08, 1.04, 1.0), monte=-0.35, monteB=0.35, souple=0.95)),
    ("mimosa", 0.92, feuillu, dict(base=0.24, lobes=9, lobe=0.44, n=260, t=0.090, tronc=0.024, cases=[18, 13], ecorce=BRUNE, bois=GRIS, monte=-0.1)),
    ("buisson", 1.15, buisson, dict(lobes=4, n=150, t=0.17, cases=[17, 2, 16])),
    ("canne", 0.80, cannes, {}),
    ("laurier-rose", 1.10, buisson, dict(lobes=4, n=140, t=0.17, cases=[19])),
]
VARIANTES = 3


def range_modele(a, niv, S):
    """Ajoute un modèle aux tableaux : cartes (9 i16, 3 i8, 8 u8) puis tubes (points i16, en-tête u8)."""
    f = a.forme; e = V(1 / f, 1, 1 / f); g = 1 / math.sqrt(f); C = a.cartes[: MAX[niv] - sum(t[2] * (len(t[0]) - 1) for t in a.tubes)]; ao = ombrage(C)
    for (c, q) in zip(C, ao):
        S["i16"] += [*(c[0] * e), *(c[1] * g), *(c[2] * g)]; S["i8"] += [*(c[3] * 127)]; b = c[7] if len(c) > 7 else (0, 1); T = np.clip(c[5] * (q if len(c) < 8 else 1), 0, 2)
        S["u8"] += [c[4], *(T * 127.5), c[6] * 255, b[0] * 240, b[1] * 240, 0]
    nt = 0
    for P, R, cotes, case, teinte in a.tubes:
        S["tube"] += [len(P), cotes, case, *np.clip(teinte * 127.5, 0, 255)]; S["pts"] += [x for p, r in zip(P, R) for x in (*(p * e), r)]; nt += 1
    return [len(C), nt]


def main():
    S = dict(i16=[], i8=[], u8=[], tube=[], pts=[]); modeles = []
    for k, (nom, forme, fabrique, o) in enumerate(TABLE):
        for v in range(VARIANTES):
            A = fabrique(1000 + 37 * k + v * 7, forme, o); modeles.append([range_modele(A[n], n, S) for n in ("fin", "simple", "ombre")])
        print(nom, modeles[-3:], flush=True)
    i16 = np.concatenate([np.round(np.array(S["i16"]) * U), np.round(np.array(S["pts"]) * U)]).clip(-32767, 32767).astype("<i2"); i8 = np.round(S["i8"]).astype("i1"); u8 = np.round(np.concatenate([S["u8"], S["tube"]])).clip(0, 255).astype("u1")
    j = json.dumps(dict(u=U, essences=[[n, f] for n, f, *_ in TABLE], variantes=VARIANTES, max=[MAX[n] for n in ("fin", "simple", "ombre")], modeles=modeles, cartes=len(S["i8"]) // 3, tubes=len(S["tube"]) // 6, points=len(S["pts"]) // 4), separators=(",", ":"), ensure_ascii=False).encode()
    j += b" " * (-len(j) % 4); brut = np.uint32(len(j)).tobytes() + j + i16.tobytes() + i8.tobytes() + u8.tobytes()
    open(sys.argv[1], "wb").write(gzip.compress(brut, 9)); print("octets", len(brut), "comprimé", len(gzip.compress(brut, 9)))


if __name__ == "__main__":
    main()
