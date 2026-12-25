"""Îlots de sol tacheté : taches de terre ou d'herbe dans le goudron (et l'inverse), de 12 à 240 m2, entourées à 85 % au moins par l'autre sol.
Usage : sols_taches.py <dossier de .sol> [<dossier de .sol> ...] [-- ix_iy ...]     (dossiers écrits par sols_livres.mjs ou sols_banc.py ; blocs communs à tous les dossiers)
Avec deux dossiers, compte aussi ce qui a changé de camp : dur (goudron, gravier, béton, dallage) devenu tendre, et l'inverse."""
import collections, glob, os, sys
import numpy as np
from scipy import ndimage as ndi
A = sys.argv[1:]; i = A.index("--") if "--" in A else len(A); DOS, choix = A[:i], A[i + 1:]
TENDRE, GOUDRON, DUR, HUIT = (0, 1, 2, 3, 4, 5, 6, 8, 11, 12, 15, 16), (10,), (9, 10, 18, 19), np.ones((3, 3), bool)
lit = lambda d, b: np.fromfile(f"{d}/{b}.sol", np.uint8).reshape(1000, 1000)


def taches(a, cible, autour):
    lab, n = ndi.label(np.isin(a, cible), HUIT); s = np.bincount(lab.ravel(), minlength=n + 1); nb = m2 = 0; O = ndi.find_objects(lab); ok = np.isin(a, autour)
    for k in np.flatnonzero((s >= 3) & (s <= 60)):
        if k:
            z = tuple(slice(max(0, w.start - 1), w.stop + 1) for w in O[k - 1]); q = lab[z] == k; b = ndi.binary_dilation(q, HUIT) & ~q
            if ok[z][b].mean() >= 0.85:
                nb += 1; m2 += int(s[k]) * 4
    return nb, m2


blocs = sorted(set.intersection(*[{os.path.basename(f)[:-4] for f in glob.glob(d + "/*.sol")} for d in DOS])); blocs = [b for b in blocs if not choix or b in choix]
print(len(blocs), "blocs"); par = collections.defaultdict(list)
for d in DOS:
    T = collections.Counter(); H = np.zeros(32)
    for b in blocs:
        a = lit(d, b); H += np.bincount(a.ravel(), minlength=32); p, q = taches(a, TENDRE, GOUDRON), taches(a, GOUDRON, TENDRE); par[b].append(p[0])
        T["tendre dans goudron"] += p[0]; T["tendre dans goudron, m2"] += p[1]; T["goudron dans tendre"] += q[0]; T["goudron dans tendre, m2"] += q[1]
    print(d, dict(T), "hectares", {k: round(v * 4 / 1e4) for k, v in enumerate(H) if v})
if len(DOS) == 2:
    c = np.zeros((2, 2))
    for b in blocs:
        x, y = (np.isin(lit(d, b), DUR).ravel().astype(int) for d in DOS); c += np.bincount(x * 2 + y, minlength=4).reshape(2, 2)
    print("hectares : tendre devenu dur", round(c[0, 1] * 4 / 1e4, 1), "; dur devenu tendre", round(c[1, 0] * 4 / 1e4, 1))
print({b: v for b, v in par.items()})
