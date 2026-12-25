"""Apprend le tri des piscines : piscines_etiquettes.json (candidats de nature_piscines.candidats regardés un par un sur la photo : [bloc, x, y, vrai, mesures]) -> generateur/nature_piscines_modele.json.
Usage : python -I v2/essais/mesures/piscines_apprend.py      Affiche d'abord la note en huit parts (chaque candidat jugé par un modèle qui ne l'a pas vu)."""
import json, os, sys
import numpy as np

ICI = os.path.dirname(os.path.abspath(__file__)); GEN = os.path.join(ICI, "..", "..", "generateur"); sys.path.insert(0, GEN)
from nature_piscines import SEUILS, variables  # noqa: E402


def apprend(X, Y, l2=1.0):
    """Régression logistique, pas de Newton."""
    Z = variables(X); m, s = Z.mean(0), Z.std(0) + 1e-6; Z = np.column_stack([np.ones(len(Z)), (Z - m) / s]); w = np.zeros(Z.shape[1]); P = np.eye(len(w)) * l2; P[0, 0] = 0
    for _ in range(60):
        p = 1 / (1 + np.exp(-Z @ w)); w -= np.linalg.solve((Z * (p * (1 - p))[:, None]).T @ Z + P + 1e-6 * np.eye(len(w)), Z.T @ (p - Y) + P @ w)
    return m, s, w


def applique(M, X):
    return 1 / (1 + np.exp(-(M[2][0] + ((variables(X) - M[0]) / M[1]) @ M[2][1:])))


if __name__ == "__main__":
    E = json.load(open(os.path.join(ICI, "piscines_etiquettes.json"))); X, Y = np.array([e[4] for e in E]), np.array([e[3] for e in E], float); S = X[:, 13] + X[:, 14] > 0
    k = np.random.default_rng(0).integers(0, 8, len(Y)); p = np.zeros(len(Y))
    for i in range(8):
        p[k == i] = applique(apprend(X[k != i], Y[k != i]), X[k == i])
    for nom, m, t in (("relevés", S, SEUILS[1]), ("photo seule", ~S, SEUILS[0])):
        print(f"{nom} : {int(m.sum())} candidats, {int(Y[m].sum())} vrais, gardés {int((Y[m] * (p[m] > t)).sum())} vrais et {int(((1 - Y[m]) * (p[m] > t)).sum())} faux")
    json.dump({a: np.round(b, 5).tolist() for a, b in zip("msw", apprend(X, Y))}, open(os.path.join(GEN, "nature_piscines_modele.json"), "w"))
