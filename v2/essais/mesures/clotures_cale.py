"""Cale les régressions de v2/departement/clotures_juge.py (présence, genre, hauteur) sur les limites relevées à l'oeil, et donne la note honnête : chaque limite est jugée par un modèle qui ne l'a pas vue.
Usage : python clotures_cale.py <dossier des relevés <bloc>.npz> [--sans bloc,bloc] ; --sans : blocs gardés pour l'épreuve finale, jamais montrés au réglage.
La ligne MODELES imprimée se recopie dans clotures_juge.py."""
import collections, glob, math, os, pickle, sys
import numpy as np

ICI = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [os.path.join(ICI, "../../departement"), ICI]
import clotures_juge as J
import clotures_note as N

VEG, CLAIR = {"haie", "muret+haie"}, {"muret+grille", "grillage"}
JEU = ("mur", "muret+grille", "grillage", "haie", "pierre", "palissade", "muret+haie")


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
                Z[b] = {k: z[k] for k in ("a", "b", "src")}, pickle.load(open(c, "rb"))[0]
            z, T = Z[b]; k = lignes_de(z, v)
            if len(k):
                D.append((v, moyenne([T[i] for i in k], v["rue"])))
    return D


def table(T, ks):
    return np.array([[J.ECHELLE[k](t) for k in ks] + [1.0] for t in T])


def ajuste(A, y, lam=0.6):
    b = np.zeros(A.shape[1]); R = np.eye(len(b)) * lam; R[-1, -1] = 1e-3
    for _ in range(40):
        p = 1 / (1 + np.exp(-A @ b)); d = np.linalg.solve((A.T * (p * (1 - p))) @ A + R, A.T @ (y - p) - R @ b); b = b + d
        if abs(d).max() < 1e-6:
            break
    return b


def croise(A, y):
    """Note de chaque limite par un modèle réglé sans elle."""
    m = np.arange(len(y)); return np.array([A[i] @ ajuste(A[m != i], y[m != i]) for i in m])


def main():
    sans = sys.argv[sys.argv.index("--sans") + 1].split(",") if "--sans" in sys.argv else []
    D = [(v, t) for v, t in jeu(sys.argv[1]) if v["present"] in "01"]; R = [(v, t) for v, t in D if v["bloc"] not in sans]; E = [(v, t) for v, t in D if v["bloc"] in sans]
    print(len(R), "limites pour le réglage", collections.Counter(v["bloc"] for v, _ in R), "; épreuve", len(E), collections.Counter(v["bloc"] for v, _ in E)); M = {}
    G = [(v, t) for v, t in R if v["nature"] and t["part"] > 0.12]
    for nom, S, oui in (("presence", [(v, t) for v, t in R if t["part"] >= J.RIEN], lambda v: v["present"] == "1"), ("vegetal", G, lambda v: v["nature"] in VEG),
                        ("claire", [x for x in G if x[0]["nature"] not in VEG], lambda v: v["nature"] in CLAIR), ("murhaie", [x for x in G if x[0]["nature"] in VEG], lambda v: v["nature"] == "muret+haie")):
        ks = J.MODELES[nom][0]; y = np.array([oui(v) for v, _ in S], float); A = table([t for _, t in S], ks); q = croise(A, y); M[nom] = (ks, tuple(np.round(ajuste(A, y), 3).tolist()))
        print(f"{nom:9s} {len(y)} limites, {int(y.sum())} oui ; en croisé : oui reconnus {(q > 0)[y == 1].mean():.0%}, non reconnus {(q <= 0)[y == 0].mean():.0%}")
        if nom == "presence":
            print("   ", " ; ".join(f"seuil {s:.2f} : {(q > s)[y == 1].mean():.0%} / {(q <= s)[y == 0].mean():.0%}" for s in np.arange(-0.5, 1.3, 0.25)))
            for r, (v, t) in sorted(zip(q, S), key=lambda x: x[0]):
                if (r > 0) != (v["present"] == "1"):
                    print(f"      {r:5.2f} {v['source'][:4]} {v['id']} {v['bloc']} {'présente' if v['present'] == '1' else 'absente'} {v['nature']} part {t['part']:.2f} veg {t['veg']:.2f} nd {t['nd']:.2f} seul {t['seul']:.2f} h {t['h']:.1f} touche L {t['L']:.0f}")
    print("MODELES =", M)
    fam = lambda v: J.GRILLAGE if v["nature"] == "grillage" else JEU.index(v["nature"])
    for g in range(7):                                          # hauteur vraie contre hauteur laser, pente tirée vers 0,5
        S = [(v["h"], (t["h"] + t["h80"]) / 2) for v, t in G if v["h"] and fam(v) == g]
        if len(S) >= 3:
            h, x = np.array(S).T; p = ((x - x.mean()) * (h - h.mean())).sum() / (((x - x.mean()) ** 2).sum() + 0.5); print(f"hauteur {JEU[g]:12s} {len(S)} : {p:.2f} * laser + {h.mean() - p * x.mean():.2f}, écart moyen {np.abs(p * (x - x.mean()) + h.mean() - h).mean():.2f} m (laser seul {np.abs(x - h).mean():.2f})")
    if E:
        J.MODELES.update(M); print("épreuve, modèles réglés sans ces blocs :")
        P = [(v, J.presence(t) >= 0, J.famille(t)) for v, t in E]
        for o, q in (("présentes", "1"), ("absentes", "0")):
            print("  ", o, sum(p for v, p, _ in P if v["present"] == q), "posées sur", sum(v["present"] == q for v, _, _ in P))


if __name__ == "__main__":
    main()
