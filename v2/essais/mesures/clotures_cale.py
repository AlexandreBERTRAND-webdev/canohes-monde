"""Cale les régressions de v2/departement/clotures_juge.py (présence, genre) sur les limites relevées à l'oeil, et donne la note honnête : chaque commune est jugée par un modèle qui ne l'a pas vue.
Usage : python clotures_cale.py <dossier des relevés <bloc>.npz>. Les lignes PRESENCE et GENRE imprimées se recopient dans clotures_juge.py."""
import collections, glob, math, os, pickle, sys
import numpy as np

ICI = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [os.path.join(ICI, "../../departement"), ICI]
import clotures_juge as J
import clotures_note as N

CLASSE = {"mur": 0, "pierre": 0, "palissade": 0, "muret+grille": 1, "haie": 2, "muret+haie": 3}; RARE = 0.5      # rang dans J.CLASSES ; le grillage nu se voit trop mal au laser pour être appris ; RARE : ce qu'on rend aux genres rares, qu'une régression n'annonce jamais


def lignes_de(z, v):
    """Lignes du relevé posées sur une limite de la vérité."""
    a, b = z["a"].astype(float), z["b"].astype(float); L = math.dist(v["a"], v["b"]); u = (v["b"] - v["a"]) / L; d = b - a; l = np.hypot(*d.T)
    m = (a + b) / 2 - v["a"]; s = m @ u; e = np.abs(m @ np.array([-u[1], u[0]]))
    return np.flatnonzero((np.abs(d @ u) / l > 0.95) & (e < 1.3) & (s > 0) & (s < L) & (z["src"] == 0))


def moyenne(x, rue):
    """Traits d'une limite faite de plusieurs lignes : moyenne par longueur, le genre lu là où le laser a touché quelque chose."""
    L = np.array([t["L"] for t in x]); part = np.array([t["part"] for t in x]); r = {}
    for k in x[0]:
        w = L if k in ("part", "dens", "seul", "autour", "haut", "sol") else L * (1e-3 + part); r[k] = float((np.array([float(t[k]) for t in x]) * w).sum() / w.sum())
    r["rue"] = int(rue); return r


def jeu(dossier):
    """(limite, traits) de toutes les limites dont on a le relevé."""
    F = {os.path.basename(f)[:-4]: f for f in glob.glob(dossier + "/**/*_*.npz", recursive=True)}; Z, D = {}, []
    for v in N.verite():
        b = v["bloc"]
        if b in F:
            if b not in Z:
                z = np.load(F[b]); c = F[b][:-4] + ".traits"
                if not os.path.exists(c):
                    pickle.dump(J.lignes({k: z[k] for k in z.files}), open(c, "wb"))
                q = {k: z[k] for k in ("a", "b", "src", "pg", "pd", "al", "fac", "aire", "bati")}; T, _, off = pickle.load(open(c, "rb")); J.enrichit(q, T, off, J.cote_rue(q, off)); Z[b] = q, T
            z, T = Z[b]; k = lignes_de(z, v)
            if len(k):
                D.append((v, moyenne([T[i] for i in k], v["rue"])))
    return D


def table(T, ks):
    return np.array([[J.ECHELLE[k](t) for k in ks] + [1.0] for t in T])


def ajuste(A, y, lam=0.6):
    b = np.zeros(A.shape[1]); R = np.eye(len(b)) * lam; R[-1, -1] = 1e-3
    for _ in range(40):
        p = 1 / (1 + np.exp(-np.clip(A @ b, -30, 30))); d = np.linalg.solve((A.T * (p * (1 - p))) @ A + R, A.T @ (y - p) - R @ b); b = b + d
        if abs(d).max() < 1e-6:
            break
    return b


def doux(A, W):
    v = A @ W; e = np.exp(v - v.max(1, keepdims=True)); return e / e.sum(1, keepdims=True)


def ajuste_genre(A, y, lam=1.0, n=4):
    W = np.zeros((A.shape[1], n)); Y = np.eye(n)[y]; pen = np.full(A.shape[1], lam); pen[-1] = 0.05
    for _ in range(120):
        P = doux(A, W); g = A.T @ (P - Y) + pen[:, None] * W
        for k in range(n):
            W[:, k] -= 0.7 * np.linalg.solve((A.T * (P[:, k] * (1 - P[:, k]))) @ A + np.diag(pen), g[:, k])
    W[-1] -= RARE * np.log(np.bincount(y, minlength=n) / len(y)); return W


def main():
    D = [(v, t) for v, t in jeu(sys.argv[1]) if v["present"] in "01"]; commune = lambda S: np.array([v["bloc"][:3] if v["bloc"][:3] == "343" else v["bloc"] for v, _ in S])
    S = [(v, t) for v, t in D if t["part"] >= J.RIEN]; y = np.array([v["present"] == "1" for v, _ in S], float); g = commune(S); ks = J.PRESENCE[0]; A = table([t for _, t in S], ks); q = np.zeros(len(y))
    for c in np.unique(g):
        q[g == c] = A[g == c] @ ajuste(A[g != c], y[g != c])
    rue = np.array([t["rue"] for _, t in S]) > 0; print(f"présence : {len(y)} limites touchées par le laser, {int(y.sum())} vraies")
    for s in np.arange(-0.5, 1.3, 0.25):
        print(f"   seuil {s:5.2f} : rue {(q > s)[rue & (y == 1)].mean():.0%} retrouvées, {(q > s)[rue & (y == 0)].mean():.0%} des absentes posées ; fond {(q > s)[~rue & (y == 1)].mean():.0%}, {(q > s)[~rue & (y == 0)].mean():.0%}")
    print("PRESENCE =", (ks, tuple(np.round(ajuste(A, y), 3).tolist())))
    G = [(v, t) for v, t in D if v["nature"] in CLASSE and t["part"] > 0.12]; y = np.array([CLASSE[v["nature"]] for v, _ in G]); g = commune(G); ks = J.GENRE[0]; A = table([t for _, t in G], ks); P = np.zeros((len(y), 4))
    for c in np.unique(g):
        P[g == c] = doux(A[g == c], ajuste_genre(A[g != c], y[g != c]))
    M = np.zeros((4, 4), int); np.add.at(M, (y, P.argmax(1)), 1); print(f"genre : {len(y)} limites, exact {(P.argmax(1) == y).mean():.0%} (lignes : vrai ; colonnes : trouvé)"); print(M)
    print("GENRE =", (ks, tuple(tuple(r) for r in np.round(ajuste_genre(A, y), 2).tolist())))
    for c, a, b in ((0, 2, 5), (1, 1, 3), (2, 2, 6), (3, 2, 6)):            # hauteur vraie contre la bosse du laser
        X = np.array([(v["h"], J.bosse(t, a, b)) for v, t in G if v["h"] and v["nature"] in CLASSE and CLASSE[v["nature"]] == c and J.bosse(t, a, b) > 0]); h, x = X.T; p = ((x - x.mean()) * (h - h.mean())).sum() / (((x - x.mean()) ** 2).sum() + 0.5)
        print(f"hauteur classe {c} : {len(h)} limites, {p:.2f} * bosse + {h.mean() - p * x.mean():.2f}, écart médian {np.median(np.abs(p * (x - x.mean()) + h.mean() - h)):.2f} m (bosse seule {np.median(np.abs(x - h)):.2f}, constante {np.median(np.abs(np.median(h) - h)):.2f})")


if __name__ == "__main__":
    main()
