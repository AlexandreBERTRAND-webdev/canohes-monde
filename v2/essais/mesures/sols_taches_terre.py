"""Taches de terre rendues à leur entourage (nature_sol.taches), ou gardées : planche photo | avant | après, d'après deux cartes du sol.
Usage : sols_taches_terre.py <cartes avant> <cartes après> <sortie.jpg> <combien> <gardees ou effacees> <graine> <m2 min> <m2 max> ix_iy ..."""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sols_outils import *
from scipy import ndimage as ndi
V, v, S, n, quoi, gr, mini, maxi, *B = sys.argv[1:]; T = []; tot = {"gardees": [0, 0], "effacees": [0, 0]}
for b in B:
    a, p = (np.fromfile(f"{d}/{b}.sol", np.uint8).reshape(1000, 1000) for d in (V, v)); ix, iy = map(int, b.split("_")); lab, _ = ndi.label(a == 2)
    for i, z in enumerate(ndi.find_objects(lab), 1):
        t = lab[z] == i; m2 = int(t.sum()) * 4
        if not float(mini) <= m2 < float(maxi):
            continue
        g = "gardees" if (p[z][t] == 2).mean() > 0.5 else "effacees"; tot[g][0] += 1; tot[g][1] += m2 / 1e4
        if g == quoi:
            r, c = np.nonzero(t); j = np.argmin((r - np.median(r)) ** 2 + (c - np.median(c)) ** 2); T.append((b, ix * 2000 + (z[1].start + c[j]) * 2 + 1, iy * 2000 + 2000 - (z[0].start + r[j]) * 2 - 1, m2))
print({k: (q, round(h, 1)) for k, (q, h) in tot.items()}, "(nombre, hectares)")
rng = np.random.default_rng(int(gr)); T = [T[i] for i in rng.choice(len(T), min(int(n), len(T)), replace=False)]
TEINTES[18], TEINTES[19] = (200, 200, 215), (225, 205, 225); C, W, NC = 160, 250, 3; o = Image.new("RGB", (NC * (3 * W + 12), (len(T) + NC - 1) // NC * (W + 4)), "white")
for q, (b, x, y, m2) in enumerate(T):
    x0, y0 = int(x - C / 2) // 2 * 2, int(y - C / 2) // 2 * 2; J = [image(x0, y0, C, 500).resize((W, W), Image.LANCZOS)] + [colorie(fenetre(k, x0, y0, C), W) for k in (V, v)]
    for j in J:
        d = ImageDraw.Draw(j); u, w = (x - x0) * W / C, (y0 + C - y) * W / C; d.ellipse([u - 5, w - 5, u + 5, w + 5], outline=(255, 0, 0), width=2)
    d = ImageDraw.Draw(J[0]); d.rectangle([0, 0, 200, 13], fill="white"); d.text((2, 1), f"{q} {b} {x},{y} {m2} m2", fill="black"); X, Y = q % NC * (3 * W + 12), q // NC * (W + 4)
    for k, j in enumerate(J):
        o.paste(j, (X + k * (W + 2), Y))
o.save(S, quality=88)
