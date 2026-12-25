"""Ce que l'écran du jeu fait d'une couleur de mur : compare la couleur rangée dans le bloc et la couleur lue sur les captures, mur par mur, puis ajuste a, b (à clarté égale) et L.
Usage : python couleurs_ecran.py <lieux.json> <dossier des captures .png> <murs.csv de couleurs_jeu.mjs> [sortie.json]
Les coefficients « ecran » de donnees66/palettes_murs.json viennent d'ici."""
import json, math, os, sys
import numpy as np
from PIL import Image

ICI = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [ICI, os.path.join(ICI, "..", "..", "departement")]
from couleurs_murs import ab80, srgb2lab  # noqa: E402
from couleurs_photos_b import dominante  # noqa: E402
from photo_geometrie import Photo  # noqa: E402
from photo_recalage import murs, rendu  # noqa: E402

E, D, C = json.load(open(sys.argv[1], encoding="utf-8")), sys.argv[2], np.loadtxt(sys.argv[3], delimiter=";", skiprows=1); R = []; L, H = 960, 640
for e in E:
    f = os.path.join(D, e["nom"] + ".png")
    if "ciel" in e or e.get("pose") or not os.path.exists(f):
        continue
    I = np.asarray(Image.open(f).convert("RGB").resize((L, H))); B, W = murs("wfs", e["x"], e["y"], 60)
    if not W:
        continue
    sol = min(B, key=lambda q: math.hypot(q["x"] - e["x"], q["y"] - e["y"]))["z"]; Z = rendu(Photo(np.zeros((H, L, 3), np.uint8), e["x"], e["y"], sol + e.get("oeil", 1.6), e["cap"], "droite", e.get("champ", 80)), B, W, L, H)
    for i in np.unique(Z[Z > 0]):
        m = Z == i; k, a, b = W[i - 1]
        if m.sum() < 1200:
            continue
        g = float(np.hypot(*(b - a))); t = (b - a) / g; n = np.array([t[1], -t[0]]); s = (C[:, :2] - a) @ t; d = np.abs((C[:, :2] - a) @ n); cap = math.degrees(math.atan2(n[0], n[1])) % 360; ec = np.abs((C[:, 3] - cap + 180) % 360 - 180); ec = np.minimum(ec, 180 - ec); q = (s > -0.5) & (s < g + 0.5) & (d < 1.2) & (ec < 15)
        if not q.any():
            continue
        cles, inv = np.unique(C[q][:, 4:7], axis=0, return_inverse=True); p = np.bincount(inv.ravel(), C[q][:, 9]); vu = dominante(I[m], 1)
        if p.max() < 0.6 * p.sum() or not vu or vu[0][3] < 0.25:
            continue
        lab = srgb2lab(cles[p.argmax()] / 255); mat = C[q][np.argmax((C[q][:, 4:7] == cles[p.argmax()]).all(1)), 8]; R.append([e["nom"], round(cap), *lab.round(1), *vu[0][:3], int(mat), int(m.sum())])
# mur au soleil : l'écran est aussi clair que la couleur rangée, et doré ; mur à l'ombre : nettement plus sombre, et bleuté. Une même pente, un décalage par éclairage ; le jeu montre autant des uns que des autres.
A = np.array([r[2:8] for r in R if r[8] in (0, 1, 2, 3) and abs(r[6]) < 18 and r[5] > 22]); x, y = ab80(A[:, :3]), ab80(A[:, 3:]); sol = (A[:, 3] > 0.88 * A[:, 0]).astype(float); S = dict(murs=len(A), au_soleil=int(sol.sum())); w = np.ones(len(A))
for j, n in enumerate("ab"):
    X = np.column_stack([x[:, j], sol, 1 - sol]); w[:] = 1
    for _ in range(12):
        t = np.linalg.solve((X * w[:, None]).T @ X + np.diag([1e-3] * 3), (X * w[:, None]).T @ y[:, j]); e = y[:, j] - X @ t; w = 1 / (1 + (e / 2.0) ** 2)
    S.update({"k" + n: round(float(t[0]), 3), n + "_soleil": round(float(t[1]), 2), n + "_ombre": round(float(t[2]), 2), n + "0": round(float(t[1] + t[2]) / 2, 2), "reste_" + n: round(float(np.median(np.abs(e))), 2)})
print(json.dumps(S))
for r in R:
    print(*r)
if len(sys.argv) > 4:
    json.dump(dict(resume=S, murs=R), open(sys.argv[4], "w"))
