"""Apprend le modèle de matière du sol et l'écrit dans v2/generateur/nature_sol_modele.npz (réseau à deux couches cachées, lu par nature_sol_dur.probabilites avec numpy seul).
Usage : python v2/essais/mesures/sols_apprend.py <dossier des exemples (sols_exemples.py)> [--sans bloc,bloc ...]
--sans : blocs gardés de côté, pour noter le modèle sur des lieux qu'il n'a jamais vus ; sans cette option, tout sert.
Les points jugés à l'oeil (sols_verite.json, sols_yeux.json) ne servent qu'à noter, sauf ceux marqués « a » (apprentissage)."""
import collections, glob, json, os, sys
import numpy as np
ICI = os.path.dirname(os.path.abspath(__file__)); GEN = os.path.join(ICI, "..", "..", "generateur"); sys.path.insert(0, GEN)
from sklearn.neural_network import MLPClassifier
import nature_sol_dur as N

d = sys.argv[1]; SANS = set(sys.argv[3].split(",")) if len(sys.argv) > 3 else set()
NOMS = ("bitume", "clair", "gravier", "terre", "vegetal")
VR = {"bitume": 0, "dur clair": 1, "gravier": 2, "terre": 3, "herbe": 4, "arbre": 4}
rng = np.random.default_rng(66); XT, YT, B = [], [], []
points = []                                                       # (bloc, x, y, étiquette, mesures au point, OCS GE, parking)
Y = {}
for f in ("sols_verite.json", "sols_yeux.json"):
    f = os.path.join(ICI, f)
    if os.path.exists(f):
        for w in json.load(open(f))["points"]:
            Y[w[0], round(w[1]), round(w[2])] = (w[4], w[3])
for f in sorted(glob.glob(d + "/*.npz")):
    b = os.path.basename(f)[:-4]; z = np.load(f); X, y = z["X"].astype(np.float32), z["y"]
    if len(z["P"]):
        for (x, yy), g, q, o, pk in zip(z["P"], z["g"], z["Q"], z["o"], z["pk"]):
            e = next((Y[k] for k in ((b, round(x + i), round(yy + j)) for i in (-1, 0, 1) for j in (-1, 0, 1)) if k in Y), None)
            if e and e[0] in VR:
                points.append((b, x, yy, VR[e[0]], q[12, 12].astype(np.float32), z["cles"][int(o[12, 12])], int(pk[12, 12]), e[1]))
    if b in SANS:
        continue
    XT.append(X); YT.append(y); B += [b] * len(y)
X, y = np.concatenate(XT), np.concatenate(YT); n = np.bincount(y, minlength=5); print("exemples", dict(zip(NOMS, n.tolist())), len(set(B)), "blocs")
ok = np.isfinite(X).all(1); X, y = X[ok], y[ok]
m, s = X.mean(0), X.std(0) + 1e-4; Xn = np.clip((X - m) / s, -6, 6); cible = int(min(60000, np.median(n[n > 0]) * 1.5))
i = np.concatenate([rng.choice(np.flatnonzero(y == k), cible, replace=n[k] < cible) for k in range(5) if n[k]]); rng.shuffle(i)
Xb = Xn[i] + rng.normal(0, 0.12, (len(i), X.shape[1])).astype(np.float32)      # un peu de bruit : les étiquettes tirées des fichiers ne sont pas parfaites
mod = MLPClassifier((40, 24), alpha=3e-3, batch_size=512, learning_rate_init=2e-3, max_iter=14, random_state=1).fit(Xb, y[i])
S = dict(moyenne=m.astype(np.float32), ecart=s.astype(np.float32))
for k, (w, b0) in enumerate(zip(mod.coefs_, mod.intercepts_)):
    S[f"w{k}"], S[f"b{k}"] = w.astype(np.float32), b0.astype(np.float32)
if S["w2"].shape[1] < 5:                                          # une matière absente des exemples : jamais proposée
    W, b0 = np.zeros((S["w2"].shape[0], 5), np.float32), np.full(5, -9.0, np.float32); W[:, mod.classes_], b0[mod.classes_] = S["w2"], S["b2"]; S["w2"], S["b2"] = W, b0
sortie = os.path.join(GEN, "nature_sol_modele.npz"); np.savez_compressed(sortie, **S); N._M = None
print("modèle", os.path.getsize(sortie), "octets")


def note(nom, L, f):
    if not L:
        return
    v = np.array([p[3] for p in L]); q = f(L); M = np.zeros((5, 5), int); np.add.at(M, (v, q), 1)
    print(f"\n{nom} : {len(L)} points, juste {100 * (v == q).mean():.0f} % ; dur ou non {100 * ((v < 3) == (q < 3)).mean():.0f} %"); print("vrai \\ lu   " + "".join(f"{n:>9s}" for n in NOMS))
    for k in range(5):
        if M[k].sum():
            print(f"{NOMS[k]:12s}" + "".join(f"{c:9d}" for c in M[k]))


def seul(L):
    return N.probabilites(np.stack([p[4] for p in L])).argmax(1)


def avec(L):
    P = N.probabilites(np.stack([p[4] for p in L])) * np.array([N.AVANT.get(p[5].split("|")[0], N.SANS_AVIS) for p in L])
    return (P * np.array([(2.5, 1, 1, .5, .4) if p[6] == 1 else (1,) * 5 for p in L])).argmax(1)


loin = [p for p in points if p[0] in SANS]
for nom, L in (("tous les points", points), ("blocs jamais vus", loin), ("dans les parkings", [p for p in points if p[6]])):
    note(nom + ", photo seule", L, seul); note(nom + ", avec OCS GE et parkings", L, avec)
