"""Bouts de clôture qui ne tiennent à rien et clôtures en double, dans des blocs calculés.
Usage : python clotures_bouts.py <dossier de <bloc>.json écrits par clotures_jeu.mjs ou clotures_etat.py --pose> [<autre dossier> ...] [--blocs a,b,...]
- bout à bout : ensembles dont les bouts se touchent à 50 cm ; « courts » : moins de 6 m en tout (une cloison de jardin qui arrive au milieu d'un long mur y compte, c'est donc un majorant) ;
- pleins : les mêmes, en ne prenant que les murs pleins de 1,20 m et plus ;
- seuls : ensembles qui ne touchent aucune autre clôture à 60 cm, par longueur (une maison ou un portail peut les tenir : ils ne sont pas lus ici) ;
- moignons : moins de 4 m tout droit, un bout contre une clôture, l'autre à plus de 60 cm de toute clôture ;
- doubles : part de la longueur qui a une clôture parallèle à moins de 60 cm sur le côté."""
import glob
import json
import os
import sys

import numpy as np
import shapely
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree


def ensembles(i, j, n):
    return connected_components(coo_matrix((np.ones(len(i)), (i, j)), (n, n)))[1]


def bout_a_bout(S, L, maxi=6.0):
    n = len(S)
    if not n:
        return 0, 0
    p = cKDTree(np.concatenate([S[:, :2], S[:, 2:]])).query_pairs(0.5, output_type="ndarray") % n; lon = np.bincount(ensembles(p[:, 0], p[:, 1], n), L)
    return int((lon < maxi).sum()), len(lon)


def mesure(f):
    j = json.load(open(f)); S = np.array(j["s"], float).reshape(-1, 4); g = np.array(j["g"], int) & 15; h = np.array(j["h"], float); L = np.hypot(*(S[:, 2:] - S[:, :2]).T); n = len(S); r = dict(km=L.sum() / 1000, morceaux=n)
    if not n:
        return r
    r["courts"], r["ensembles"] = bout_a_bout(S, L); m = np.isin(g, (0, 4)) & (h >= 1.2); r["pleins_courts"], _ = bout_a_bout(S[m], L[m])
    G = shapely.linestrings(S.reshape(-1, 2, 2)); A = shapely.STRtree(G); i, k = A.query(G, predicate="dwithin", distance=0.6); lab = ensembles(i, k, n); lon = np.bincount(lab, L); r["seuls_2"], r["seuls_4"], r["seuls_6"] = int((lon < 2).sum()), int((lon < 4).sum()), int((lon < 6).sum())
    U = (S[:, 2:] - S[:, :2]) / np.maximum(L, 1e-6)[:, None]; droit = np.abs((U[i] * U[k]).sum(1)) > 0.94; E = shapely.points(S.reshape(-1, 2)); a, b = A.query(E, predicate="dwithin", distance=0.6); touche = np.zeros(2 * n, bool); touche[a[a // 2 != b]] = True
    pr = shapely.dwithin(G[i], G[k], 0.45); fil = ensembles(i[droit & pr], k[droit & pr], n); libres, pris = np.bincount(np.repeat(fil, 2), ~touche), np.bincount(np.repeat(fil, 2), touche); lf = np.bincount(fil, L)
    r["moignons"] = int(((lf < 4) & (libres > 0) & (pris > 0) & (lon[lab[np.unique(fil, return_index=True)[1]]] >= 4)).sum())
    # doubles : un point tous les 50 cm, voisin parallèle à moins de 60 cm sur le côté (pas dans le prolongement)
    q = (i != k) & (np.abs((U[i] * U[k]).sum(1)) > 0.97); i, k = i[q], k[q]; long_ = 0.0; par = {}
    for x, y in zip(i, k):
        par.setdefault(int(x), []).append(int(y))
    for x, Y in par.items():
        m = max(1, int(L[x] / 0.5)); P = S[x, :2] + (S[x, 2:] - S[x, :2]) * ((np.arange(m) + 0.5) / m)[:, None]; d = np.zeros(m, bool)
        for y in Y:
            w = P - S[y, :2]; s = w @ U[y]; d |= (s > 0) & (s < L[y]) & (np.abs(w[:, 0] * U[y, 1] - w[:, 1] * U[y, 0]) < 0.6)
        long_ += d.mean() * L[x]
    r["doubles_km"] = long_ / 1000
    return r


def main():
    blocs = sys.argv[sys.argv.index("--blocs") + 1].split(",") if "--blocs" in sys.argv else None; dossiers = [a for a in sys.argv[1:] if os.path.isdir(a)]
    for d in dossiers:
        T = {}; F = [f for f in sorted(glob.glob(os.path.join(d, "*_*.json"))) if not f.endswith("_clot.json") and (blocs is None or os.path.basename(f)[:-5] in blocs)]
        for f in F:
            r = mesure(f)
            if "--detail" in sys.argv:
                print(os.path.basename(f)[:-5], {k: round(v, 2) for k, v in r.items()})
            for k, v in r.items():
                T[k] = T.get(k, 0) + v
        print(d, len(F), "blocs", {k: round(v, 1) for k, v in T.items()}, f"doubles {100 * T.get('doubles_km', 0) / max(T.get('km', 0), 1e-6):.2f} %")


if __name__ == "__main__":
    main()
