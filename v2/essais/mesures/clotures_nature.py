"""Nature d'une clôture (minérale, végétale, ajourée) d'après le nuage laser : sommet plat ou irrégulier, part haute et part basse, infrarouge. Score en validation croisée (un relevé retiré à la fois), comparé au jeu.
Usage : python -I clotures_nature.py <dossier de nuage_clotures.py> <R.json de clotures_juge.py>"""
import importlib.util, json, os, sys
import numpy as np

spec = importlib.util.spec_from_file_location("cj", os.path.join(os.path.dirname(os.path.abspath(__file__)), "clotures_juge.py")); cj = importlib.util.module_from_spec(spec); spec.loader.exec_module(cj)
D, RJ = sys.argv[1:3]; CH = json.load(open(sys.argv[3])); ch = {c["id"]: c for c in CH}
FAM = {"mur": 0, "pierre": 0, "haie": 1, "muret+haie": 1, "muret+grille": 2, "grillage": 2, "palissade": 2, "rien": 3}
R = [r for r in json.load(open(RJ)) if str(r["p"]) == "1"]; X = {}
for bloc in ("343_3086", "343_3087"):
    C, N, deb, P, dp = cj.lit(f"{D}/{bloc}")
    num = {tuple(round(v, 1) for v in (*c["a"], *c["b"])): i for i, c in enumerate(C)}
    for r in R:
        c = ch[r["id"]]; i = num.get(tuple(round(v, 1) for v in c["a"] + c["b"]))
        if c["bloc"] != bloc or i is None:
            continue
        s = slice(deb[i], deb[i + 1]); e, a, h, cl = N["e"][s] / 100.0, N["s"][s], N["h"][s] / 100.0, N["c"][s]
        w = (np.abs(e - r["ecart"]) < 0.3) & (h > 0.35) & (h < 3.2) & (cl != 6); n = max(1, int(round(r["L"] / 0.5))); k = np.clip((a / r["L"] * n).astype(int), 0, n - 1)
        hm = np.zeros(n); np.maximum.at(hm, k[w], h[w]); v = hm > 0; t = hm[v]
        rug = float(np.median(np.abs(np.diff(t)))) if len(t) > 2 else 1.0                       # irrégularité du sommet, d'une case à la suivante
        pres = float(np.mean(h[w] > np.maximum(hm[k[w]] - 0.25, 0.35))) if w.any() else 0.0     # part des points tout en haut : un mur vu du ciel ne montre que son sommet
        X[r["id"]] = [rug, pres, r["ndvi"], r["part"], r["epais"], r["fond"], r["h"], float(np.isin(cl[w], (3, 4, 5)).mean()) if w.any() else 0.0]
    del N, P
nom = ["rug", "sommet", "ndvi", "part", "epais", "fond", "h", "veg"]
I = [r for r in R if r["id"] in X]; A = np.array([X[r["id"]] for r in I]); y = np.array([FAM[r["vrai"]] for r in I]); g = np.array([FAM[r["jeu"]] for r in I])
for f, l in enumerate(("minérale", "végétale", "ajourée")):
    print(l, (y == f).sum(), " ".join(f"{n}={np.median(A[y == f, j]):.2f}" for j, n in enumerate(nom)))


def arbre(A, y, prof):
    if prof == 0 or len(set(y)) == 1 or len(y) < 6:
        return int(np.bincount(y, minlength=3).argmax())
    best = (1e9, None)
    for j in range(A.shape[1]):
        for s in np.unique(np.round(A[:, j], 2))[1:]:
            q = A[:, j] < s
            if 3 <= q.sum() <= len(y) - 3:
                i = sum(m.sum() * (1 - ((np.bincount(y[m], minlength=3) / m.sum()) ** 2).sum()) for m in (q, ~q))
                best = min(best, (i, (j, s)))
    if best[1] is None:
        return int(np.bincount(y, minlength=3).argmax())
    j, s = best[1]; q = A[:, j] < s
    return (j, s, arbre(A[q], y[q], prof - 1), arbre(A[~q], y[~q], prof - 1))


def lis(t, x):
    while isinstance(t, tuple):
        t = t[2] if x[t[0]] < t[1] else t[3]
    return t


ok = lambda p: f"{(p == y).sum()}/{len(y)}"
print("jeu, bonne famille :", ok(g), "| toujours la plus fréquente :", max(np.bincount(y)), "/", len(y))
for prof in (1, 2, 3):
    p = np.array([lis(arbre(np.delete(A, i, 0), np.delete(y, i), prof), A[i]) for i in range(len(y))])
    print("arbre de profondeur", prof, "un relevé retiré à la fois :", ok(p), "| sur les relevés mêmes :", ok(np.array([lis(arbre(A, y, prof), a) for a in A])))
t = arbre(A, y, 2); print("règle", t, nom)
v = np.array([(p == 1) for p in y]); q = np.array([lis(arbre(np.delete(A, i, 0), np.delete((y == 1).astype(int), i), 2), A[i]) for i in range(len(y))])
print("végétal oui ou non : laser", (q == v).sum(), "/", len(y), "| jeu", ((g == 1) == v).sum())

# genre exact, la règle étant réapprise sans le relevé jugé
NOM = {0: ("mur", "mur"), 1: ("haie", "muret+haie"), 2: ("grillage", "muret+grille")}
p = [NOM[lis(arbre(np.delete(A, i, 0), np.delete(y, i), 2), A[i])][bool(r["rue"])] for i, r in enumerate(I)]
print("genre exact, un relevé retiré à la fois :", sum(a == r["vrai"] for a, r in zip(p, I)), "| jeu", sum(r["jeu"] == r["vrai"] for r in I), "/", len(I))
