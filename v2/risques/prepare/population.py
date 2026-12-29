"""Habitants par bâtiment, méthode des cartes de l'État (annexe des TRI Rhône-Méditerranée, partie V, 2013) avec des données ouvertes :
carreaux INSEE de 200 m (Filosofi 2021, Licence Ouverte 2.0), partagés selon la surface de plancher des logements, puis recalés sur la population de la commune.
Usage : python population.py <r25> : écrit carreaux66.npy (x3035, y3035, individus). Le partage est fait par `repartit`, appelé par grille.py."""
import csv
import io
import os
import sys
import urllib.request
import zipfile

import numpy as np

URL = "https://www.insee.fr/fr/statistiques/fichier/8735162/Filosofi2021_carreaux_200m_csv.zip"


def carreaux(R):
    f = f"{R}/carreaux66.npy"
    if os.path.exists(f):
        return np.load(f)
    z = f"{R}/filosofi.zip"
    urllib.request.urlretrieve(URL, z)
    L = []
    with zipfile.ZipFile(z) as Z:
        nom = next(n for n in Z.namelist() if n.lower().endswith(".csv") and "met" in n.lower())
        with Z.open(nom) as g:
            t = csv.DictReader(io.TextIOWrapper(g, "utf-8"), delimiter=";" if b";" in Z.open(nom).readline() else ",")
            for r in t:
                if any(c.strip().startswith("66") for c in r["lcog_geo"].split(",")):
                    i = r["idcar_200m"]
                    n, e = i.split("N")[-1].split("E")
                    L.append((int(e), int(n), float(r["ind"])))
    os.remove(z)
    A = np.array(L, "f8")
    np.save(f, A)
    return A


def repartit(R, B, commune, habitants):
    """Habitants de chaque bâtiment. commune : numéro par bâtiment (-1 hors du 66) ; habitants : population par commune."""
    from pyproj import Transformer
    from scipy.spatial import cKDTree

    x, y = Transformer.from_crs(2154, 3035, always_xy=True).transform(B["x"], B["y"])
    et = np.where(B["et"] > 0, B["et"], np.maximum(1, np.round(B["h"] / 3.2)))
    dur = (B["leger"] == 0) & (B["aire"] >= 20)
    loge = (B["log"] > 0) | ((B["usage"] == 1) & dur)
    n = len(habitants)
    # communes où la BD TOPO n'a presque pas de logements : tout bâtiment en dur hors commerce, industrie, agriculture, culte et sport
    c = np.maximum(commune, 0)
    lb = np.bincount(c, weights=np.where((commune >= 0), B["log"], 0), minlength=n)
    pauvre = lb < 0.1 * np.maximum(habitants, 1)
    loge |= pauvre[c] & (commune >= 0) & dur & ~np.isin(B["usage"], (2, 3, 4, 5, 6, 7))
    S = np.where(loge & (commune >= 0), B["aire"] * et, 0.0)
    C = carreaux(R)
    cle = lambda e, m: (np.asarray(e) // 200).astype("i8") * 100000 + (np.asarray(m) // 200).astype("i8")
    kb, kc = cle(x, y), cle(C[:, 0], C[:, 1])
    o = np.argsort(kc)
    kc, ind = kc[o], C[o, 2]
    cx, cy = C[o, 0] + 100, C[o, 1] + 100
    p = np.clip(np.searchsorted(kc, kb), 0, len(kc) - 1)
    bon = (kc[p] == kb) & (S > 0)
    st = np.bincount(p[bon], weights=S[bon], minlength=len(kc))
    pop = np.zeros(len(S))
    pop[bon] = S[bon] / st[p[bon]] * ind[p[bon]]
    # carreau habité sans logement : les cinq bâtiments les plus proches, à moins de 500 m
    log = np.nonzero(S > 0)[0]
    T = cKDTree(np.c_[x[log], y[log]])
    vides = np.nonzero(st == 0)[0]
    d, q = T.query(np.c_[cx[vides], cy[vides]], k=5, distance_upper_bound=500)
    for v, dd, qq in zip(vides, d, q):
        g = log[qq[np.isfinite(dd)]]
        if len(g):
            pop[g] += ind[v] * S[g] / S[g].sum()
    brut = np.bincount(c, weights=np.where(commune >= 0, pop, 0), minlength=n)
    sl = np.bincount(c, weights=S, minlength=n)
    k = habitants / np.maximum(brut, 1e-9)
    # commune sans aucun carreau utilisable : partage par surface
    sans = brut < 0.15 * habitants
    pop = np.where(commune < 0, 0, np.where(sans[c], S / np.maximum(sl[c], 1) * habitants[c], pop * k[c]))
    print(len(C), "carreaux,", int(C[:, 2].sum()), "personnes ; sans logement :", len(vides), "; communes à logements manquants :", int(pauvre.sum()), "; recalage médian", round(float(np.median(k[~sans])), 2), "; communes partagées par surface :", int(sans.sum()))
    return pop


if __name__ == "__main__":
    A = carreaux(sys.argv[1])
    print(len(A), "carreaux", A[:, 2].sum())
