"""Ce que l'écran du jeu fait d'une couleur de toit : compare la couleur rangée dans le bloc et celle lue sur une capture vue de haut, toit par toit. Sert à régler batiments_couverture.affiche.
Usage : python v2/essais/mesures/toits_ecran.py [--planche image.jpg] [--tout] <capture.png>:<X>:<Y>:<cap>:<hauteur>:<inclinaison>:<sol>:<relevé toits_*.json.gz> ...
Capture faite avec l'action oeilH_T de captures.mjs ; sol : altitude du sol sous la caméra (rapport de l'essai). Pans inclinés vers le soleil et à l'ombre séparés par la clarté."""
import math, os, sys
import numpy as np
import shapely
from PIL import Image, ImageDraw

ICI = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [ICI, os.path.join(os.path.dirname(os.path.dirname(ICI)), "generateur")]
import photo20  # noqa: E402
import toits_bilan as TB  # noqa: E402

CHAMP = float(os.environ.get("CHAMP", 56))                          # degrés, vertical, caméra de conduite (vehicules/camera.js)


def couples(v, dessin=None):
    cap, X, Y, k, H, T, sol, rel = v.split(":")
    X, Y, k, H, T, sol = (float(a) for a in (X, Y, k, H, T, sol))
    im = Image.open(cap).convert("RGB")
    A = np.asarray(im)
    h, w = A.shape[:2]
    f, t = h / 2 / math.tan(math.radians(CHAMP / 2)), math.radians(T)
    av = np.array([math.cos(k) * math.cos(t), math.sin(k) * math.cos(t), math.sin(t)])
    dr = np.array([math.sin(k), -math.cos(k), 0.0])
    ha = np.cross(dr, av)
    d = TB.charge(rel)
    ix, iy = (int(a) for a in d["bloc"].split("_"))
    o = np.array([X - ix * 2000, Y - iy * 2000, sol + H])
    I, D, R = Image.new("I", (w, h)), None, []
    D = ImageDraw.Draw(I)
    L = []
    for b in d["batiments"]:
        for q in b["volumes"]:
            g = shapely.from_wkt(q["g"])
            z = b["sol"] + b["h"] + (0 if b["plat"] else 0.3)
            P = np.column_stack([np.asarray(g.exterior.coords), np.full(len(g.exterior.coords), z)]) - o
            p = P @ av
            if p.min() < 5 or q["aire"] < 20:
                continue
            u, s = w / 2 + f * (P @ dr) / p, h / 2 - f * (P @ ha) / p
            if u.min() < 0 or u.max() > w or s.min() < 130 or s.max() > h - 25 or (u.min() < 200 and (s.min() < 240 or s.max() > 540)) or (u.max() > 1100 and s.min() < 150):
                continue
            L.append((p.mean(), list(zip(u, s)), b, q))
    for i, (_, p, b, q) in enumerate(sorted(L, key=lambda a: -a[0])):
        D.polygon(p, fill=i + 1)
        if dessin is not None:
            ImageDraw.Draw(im).line(p + p[:1], fill=(0, 255, 255))
    L = sorted(L, key=lambda a: -a[0])
    M = np.asarray(I)
    for i, (_, p, b, q) in enumerate(L):
        m = M == i + 1
        if m.sum() < 150:
            continue
        E = photo20.lab(A[m] / 255.0)
        c = photo20.lab(np.array([q["col"]]))[0]
        s = E[E[:, 0] >= np.percentile(E[:, 0], 40)]             # moitié la plus claire : pan au soleil
        P = photo20.dominante(q["lab"] + [0, *d["blancs"]])[0] if q["npx"] >= 40 else [np.nan] * 3
        R.append([*c, *np.median(E, 0), *np.median(s, 0), q["genre"] == "plat", *P])
    if dessin is not None:
        dessin.append(im)
    return R


def main():
    a = [v for v in sys.argv[1:] if v != "--tout"]
    S = [] if a[0] == "--planche" else None
    if S is not None:
        nom, a = a[1], a[2:]
    R = np.array([r for v in a for r in couples(v, S)])
    if S:
        S[0].save(nom)
    for n, k in (("terre cuite", np.array([TB.terre_cuite(r[:3]) for r in R])), ("gris", np.hypot(R[:, 1], R[:, 2]) < 9)):
        if k.sum() < 8:
            continue
        B = R[k]
        print(n, len(B), "base", np.median(B[:, :3], 0).round(1), "écran", np.median(B[:, 3:6], 0).round(1), "au soleil", np.median(B[:, 6:9], 0).round(1), "écart au soleil", np.median(B[:, 6:9] - B[:, :3], 0).round(1))
        V = B[np.isfinite(B[:, 10])]
        D = V[:, 6:9] - V[:, 10:13]
        print("   photo", np.median(V[:, 10:13], 0).round(1), "; écran au soleil moins photo", np.median(D, 0).round(1), "; écart Lab 25, 50, 75 %", np.percentile(np.sqrt((D * D).sum(1)), [25, 50, 75]).round(1))
    # l'écran en fonction de la couleur rangée, toutes couvertures ensemble ; les couples mal superposés s'écartent d'eux-mêmes
    B = R[R[:, 0] > 20]
    F, E = B[:, :3], 0.5 * (B[:, 3:6] + B[:, 6:9]) if "--tout" in sys.argv else B[:, 6:9]
    for j, (c, X) in enumerate((("L", F[:, :1]), ("a", F[:, 1:]), ("b", F[:, 2:]))):
        X, w = np.column_stack([X, np.ones(len(B))]), np.ones(len(B))
        for _ in range(40):
            t = np.linalg.lstsq(X * w[:, None], E[:, j] * w, rcond=None)[0]
            w = 1 / (1 + ((E[:, j] - X @ t) / 1.5) ** 2)
        print("  ", c, "à l'écran =", " + ".join(f"{v:.3f} {n}" for v, n in zip(t, {"L": ("L", ""), "a": ("a", "b", ""), "b": ("b", "")}[c])), "; reste médian", np.median(np.abs(E[:, j] - X @ t)).round(1))


if __name__ == "__main__":
    main()
