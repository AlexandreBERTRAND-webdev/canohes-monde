"""Apprend le modèle de matière du sol et l'écrit dans v2/generateur/nature_sol_modele.npz (réseau à deux couches cachées, lu par nature_sol_dur.probabilites avec numpy seul).
Usage : python v2/essais/mesures/sols_apprend.py <dossier des exemples (sols_exemples.py)> [--sans bloc,bloc ...]
--sans : blocs gardés de côté, pour noter le modèle sur des lieux qu'il n'a jamais vus ; sans cette option, tout sert.
Les points jugés à l'oeil (sols_verite.json, sols_yeux.json) ne servent qu'à noter, sauf ceux marqués « a » (apprentissage)."""
import collections, glob, json, os, sys
import numpy as np
ICI = os.path.dirname(os.path.abspath(__file__)); GEN = os.path.join(ICI, "..", "..", "generateur"); sys.path.insert(0, GEN)
import nature_sol_dur as N



def reseau(X, y, tailles=(40, 24), tours=16, lot=512, pas=2e-3, alpha=3e-3, graine=1):
    """Petit réseau (ReLU, puis softmax) appris par Adam, en numpy : {w0, b0, w1, b1, w2, b2}."""
    r = np.random.default_rng(graine); t = [X.shape[1], *tailles, 5]; W = [(r.normal(0, np.sqrt(2 / a), (a, b))).astype(np.float32) for a, b in zip(t, t[1:])]; B = [np.zeros(b, np.float32) for b in t[1:]]
    Q = W + B; M1, M2, k = [np.zeros_like(q) for q in Q], [np.zeros_like(q) for q in Q], 0; n = len(X); total = tours * (n // lot)
    for tour in range(tours):
        o = r.permutation(n); perte = 0.0
        for a in range(0, n - lot + 1, lot):
            j = o[a:a + lot]; H = [X[j]]
            for l in range(2):
                H.append(np.maximum(H[-1] @ W[l] + B[l], 0))
            z = H[-1] @ W[2] + B[2]; z -= z.max(1, keepdims=True); p = np.exp(z); p /= p.sum(1, keepdims=True); perte -= np.log(p[np.arange(lot), y[j]] + 1e-9).mean()
            g = p; g[np.arange(lot), y[j]] -= 1; g /= lot; GW, GB = [None] * 3, [None] * 3
            for l in (2, 1, 0):
                GW[l], GB[l] = H[l].T @ g + alpha / 10 * W[l], g.sum(0)
                if l:
                    g = (g @ W[l].T) * (H[l] > 0)
            k += 1; v = pas * (1 - 0.9 * k / total)
            for q, d_, m1, m2 in zip(Q, GW + GB, M1, M2):
                m1 += 0.1 * (d_ - m1); m2 += 0.001 * (d_ * d_ - m2); q -= v * (m1 / (1 - 0.9 ** k)) / (np.sqrt(m2 / (1 - 0.999 ** k)) + 1e-8)
        if tour % 5 == 4 or tour == tours - 1:
            print("tour", tour + 1, "perte", round(perte / (n // lot), 3), flush=True)
    return {f"w{l}": W[l] for l in range(3)} | {f"b{l}": B[l] for l in range(3)}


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
S = dict(moyenne=m.astype(np.float32), ecart=s.astype(np.float32), **reseau(Xb.astype(np.float32), y[i]))
if (n == 0).any():
    S["b2"][n == 0] = -9.0                                        # une matière absente des exemples : jamais proposée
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
