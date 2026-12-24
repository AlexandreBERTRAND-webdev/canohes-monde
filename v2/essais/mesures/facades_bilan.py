"""Bilan de facades_photos.py : la même façade vue par plusieurs photos donne-t-elle la même réponse ? Usage : python facades_bilan.py <facades_*.json ...>
Couleur : écart (delta E 76) entre deux lectures du même bâtiment, en brut, puis corrigé par la teinte de la chaussée de la même photo, puis sans la clarté (a, b seulement) ; comparé à l'écart entre bâtiments différents."""
import itertools, json, math, sys
import numpy as np
from skimage.color import lab2rgb, rgb2lab

F = [f for p in sys.argv[1:] for f in json.load(open(p))["facades"]]


def corrige(f):
    """Multiplie chaque canal (lumière linéaire) pour que la chaussée de la photo devienne un gris d'enrobé sec."""
    r = f.get("route_rgb")
    if not f["mur_lab"] or not r or min(r) < 8:
        return None
    lin = lambda v: np.where(v <= 0.04045, v / 12.92, ((v + 0.055) / 1.055) ** 2.4); inv = lambda v: np.where(v <= 0.0031308, v * 12.92, 1.055 * v ** (1 / 2.4) - 0.055)
    m = lin(np.clip(lab2rgb(np.array(f["mur_lab"])[None, None])[0, 0], 0, 1)); g = lin(np.array(r) / 255.0); g = g / g.mean()
    return rgb2lab(np.clip(inv(np.clip(m / g, 0, 1)), 0, 1)[None, None])[0, 0]


bons = [f for f in F if f["mur_lab"] and f["part_batiment"] > 0.5 and f["accord"][1] > 0.6]; print("façades", len(F), "gardées (accord > 0,6 et mur visible à plus de 50 %)", len(bons))
G = {}
for f in bons:
    G.setdefault(f["cleabs"], []).append(f)
P = [(a, b) for v in G.values() for a, b in itertools.combinations(v, 2) if a["photo"] != b["photo"]]; r = np.random.default_rng(1); D = [(bons[i], bons[j]) for i, j in r.integers(0, len(bons), (600, 2)) if bons[i]["cleabs"] != bons[j]["cleabs"]] if bons else []
print("bâtiments", len(G), "paires du même bâtiment", len(P))
med = lambda f, L: (lambda v: round(float(np.median(v)), 1) if v else None)([x for x in (f(a, b) for a, b in L) if x is not None])
br = lambda a, b: math.dist(a["mur_lab"], b["mur_lab"]); te = lambda a, b: math.dist(a["mur_lab"][1:], b["mur_lab"][1:]); cl = lambda a, b: abs(a["mur_lab"][0] - b["mur_lab"][0])
co = lambda a, b: None if (x := corrige(a)) is None or (y := corrige(b)) is None else math.dist(x[1:], y[1:])
for n, f in (("couleur complète", br), ("teinte seule (a, b)", te), ("clarté seule (L)", cl), ("teinte corrigée par la chaussée", co)):
    print(f"{n:34s} même bâtiment {med(f, P)}   bâtiments différents {med(f, D)}")
for k in ("niveaux", "fenetres", "volets", "balcons", "garages"):
    v = [abs(a[k] - b[k]) for a, b in P]; print(f"{k:34s} écart 0 : {round(100 * np.mean([x == 0 for x in v]))} %, écart 0 ou 1 : {round(100 * np.mean([x <= 1 for x in v]))} %" if v else k)
E_ = [(f["niveaux"], f["etages_bdtopo"]) for f in bons if f["etages_bdtopo"] and f["niveaux"]]
print("niveaux lus = étages BD TOPO", sum(a == b for a, b in E_), "à un près", sum(abs(a - b) <= 1 for a, b in E_), "sur", len(E_))
h = [(f["niveaux"], max(1, round(f["hauteur"] / 2.9))) for f in bons if f["niveaux"]]; print("niveaux lus = hauteur / 2,9 m", sum(a == b for a, b in h), "à un près", sum(abs(a - b) <= 1 for a, b in h), "sur", len(h))

# Teinte des murs réels contre palettes du jeu, ramenées à la même clarté (L = 80) : multiplier la lumière d'une surface multiplie L + 16, a et b par le même facteur
import colorsys, os
S = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "..", "styles", "batiments.json"), encoding="utf-8")); r = np.random.default_rng(0)
n80 = lambda v: np.array(v[1:]) * 96 / (v[0] + 16)
def jeu(c):
    """Couleur de façade du jeu : teinte de la palette puis patine (batiments_styles.patine)."""
    h, s, v = colorsys.rgb_to_hsv(*(int(c.lstrip("#")[i:i + 2], 16) / 255 for i in (0, 2, 4))); s = min(s * 0.72, 0.40) * r.uniform(0.86, 1.12); v = min(v, 0.91) * r.uniform(0.86, 1)
    return rgb2lab(np.array(colorsys.hsv_to_rgb((h + r.uniform(-0.008, 0.008)) % 1, max(s, 0.045), v))[None, None])[0, 0]
un = {f["cleabs"]: f for f in bons if f["usage"] == "Résidentiel" and f["mur_lab"][0] > 20}                    # une lecture par bâtiment
A = np.array([n80(f["mur_lab"]) for f in un.values()])
if len(A):
    print("\nteinte à clarté égale (a, b), une lecture par logement :", len(A), "médiane", np.median(A, 0).round(1), "du 10e au 90e centile", np.percentile(A, [10, 90], axis=0).round(1).tolist(), "; part avec a > 6 (rosé, saumon, terre cuite)", f"{100 * np.mean(A[:, 0] > 6):.0f} %")
    q = [np.linalg.norm(n80(a["mur_lab"]) - n80(b["mur_lab"])) for a, b in P]; print("deux lectures du même bâtiment, écart de teinte à clarté égale :", round(float(np.median(q)), 1) if q else None)
    for t in ("ville_ancien", "villa", "pavillon", "contemporain", "immeuble"):
        J = np.array([n80(jeu(c)) for c in S["types"][t]["facades"] for _ in range(20)]); d = np.linalg.norm(A[:, None] - J[None], axis=2)
        print(f"  jeu, {t:13s} médiane {np.median(J, 0).round(1)}  a > 6 : {100 * np.mean(J[:, 0] > 6):.0f} %  écart médian au hasard {np.median(d):.1f}, avec la meilleure teinte de la palette {np.median(d.min(1)):.1f}")
