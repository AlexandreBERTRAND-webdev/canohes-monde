"""Les plus grandes surfaces qui perdent leur goudron d'une carte à l'autre : photo | avant | après, à regarder. Usage : sols_ecarts.py <variantes> <carte> <sortie.jpg> <combien> [--actifs | --parkings | --loin | --hasard graine] [--avant carte] ix_iy ...
--actifs : zones d'activité, écoles, hôpitaux, hors emprise des routes ; --parkings : parkings relevés ; --loin : à plus de 30 m d'un bâtiment. Avec --gagne, celles qui en gagnent."""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sols_outils import *
from scipy import ndimage as ndi
A = sys.argv[1:]; opt = lambda n: n in A and (A.remove(n) or True)
val = lambda n, d: (lambda i: (A.pop(i), A.pop(i))[1])(A.index(n)) if n in A else d
av, gr = val("--avant", "base"), val("--hasard", None); act, pk, loin, gagne = (opt("--" + n) for n in ("actifs", "parkings", "loin", "gagne")); V, v, S, n, *B = A; lit = lambda c, b: np.fromfile(f"{V}/{c}/{b}.sol", np.uint8).reshape(1000, 1000)
TEINTES[18], TEINTES[19] = (200, 200, 215), (225, 205, 225); R = []
for b in B:
    z = np.load(f"{V}/{b}.npz"); s, a = lit(av, b), lit(v, b); d = ((s != 10) & (a == 10) if gagne else (s == 10) & (a != 10)) & ~z["bati"]
    if act:
        d &= z["actifs"] & ~np.isin(z["ocs"], [i for i, c in enumerate(z["cles"]) if str(c).startswith("CS1.1.1.2|US4.1.1")])
    if pk:
        d &= z["parking"] > 0
    if loin:
        d &= z["dbat"] > 30
    lab, k = ndi.label(d); t = np.bincount(lab.ravel(), minlength=k + 1); t[0] = 0; ix, iy = map(int, b.split("_"))
    for i in range(1, k + 1) if gr else np.argsort(-t)[:int(n)]:
        if t[i] > 3:
            R.append((int(t[i]) * 4, b, ix, iy, i, lab))
if gr:
    rng = np.random.default_rng(int(gr)); p = np.array([r[0] for r in R], float); R = [R[i] for i in rng.choice(len(R), int(n), replace=False, p=p / p.sum())]
else:
    R = sorted(R, key=lambda r: -r[0])[:int(n)]
C, W = 100, 250; NC = 3; o = Image.new("RGB", (NC * (3 * W + 12), (len(R) + NC - 1) // NC * (W + 4)), "white")
for q, (t, b, ix, iy, i, lab) in enumerate(R):
    r, c = np.nonzero(lab == i); m = np.argmin((r - np.median(r)) ** 2 + (c - np.median(c)) ** 2); x, y = ix * 2000 + c[m] * 2 + 1, iy * 2000 + 2000 - r[m] * 2 - 1; x0, y0 = int(x - C / 2) // 2 * 2, int(y - C / 2) // 2 * 2
    J = [image(x0, y0, C, 500).resize((W, W), Image.LANCZOS)] + [colorie(fenetre(f"{V}/{k}", x0, y0, C), W) for k in (av, v)]
    for j in J:
        d = ImageDraw.Draw(j); u, w = (x - x0) * W / C, (y0 + C - y) * W / C; d.ellipse([u - 5, w - 5, u + 5, w + 5], outline=(255, 0, 0), width=2)
    d = ImageDraw.Draw(J[0]); d.rectangle([0, 0, 170, 13], fill="white"); d.text((2, 1), f"{q} {b} {x},{y} {t} m2", fill="black"); X, Y = q % NC * (3 * W + 12), q // NC * (W + 4)
    for k, j in enumerate(J):
        o.paste(j, (X + k * (W + 2), Y))
o.save(S, quality=88); print(S, len(R), "surfaces", sum(r[0] for r in R), "m2")
