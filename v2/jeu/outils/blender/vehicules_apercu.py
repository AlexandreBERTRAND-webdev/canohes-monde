"""Aperçu rapide d'un modèle brut, sans carte graphique : python vehicules_apercu.py <dossier des bruts> <sortie.png> id[:angle[:hauteur[:zoom[:x[:z]]]]] ...
Points semés sur les triangles et tampon de profondeur en numpy : quelques secondes, sert à juger les formes avant l'allègement."""
import json
import math
import re
import sys
from pathlib import Path

import numpy as np
from PIL import Image

ICI = Path(__file__).parent
PALETTE = {}
for n, c, r, m, reste in re.findall(r"^  (\w+): \{ c: 0x(\w+), r: ([\d.]+), m: ([\d.]+)(.*)\}", (ICI / "../../src/vehicules/palette.js").read_text(), re.M):
    a = re.search(r" a: ([\d.]+)", reste)
    PALETTE[n] = ([int(c[i : i + 2], 16) / 255 for i in (0, 2, 4)], float(r), float(m), float(a[1]) if a else 1)
TEINTE = dict(re.findall(r"^  (\w+): 0x(\w+)", (ICI / "../../src/vehicules/carrosseries.js").read_text(), re.M))


def lis(dos, i):
    e, t = json.loads((dos / f"{i}.json").read_text()), (dos / f"{i}.bin").read_bytes()
    O = {}
    for o in e["objets"]:
        v = lambda c, n, d: np.frombuffer(t, d, n, o[c])
        O[o["nom"]] = (v("pos", o["sommets"] * 3, "<f4").reshape(-1, 3), v("nor", o["sommets"] * 3, "<f4").reshape(-1, 3), v("ind", o["faces"] * 3, "<u4").reshape(-1, 3), v("mat", o["faces"], "<u4"), o["mats"])
    return e["fiche"], O


def assemble(i, F, O):
    P, N, C = [], [], []
    peint = [int(TEINTE.get(i, "c8161f")[k : k + 2], 16) / 255 for k in (0, 2, 4)]
    pose = [("caisse", lambda V: V, lambda V: V)]
    for r in F.get("roues", []):
        s = -1 if r["z"] < 0 else 1
        pose.append((r["objet"], lambda V, r=r, s=s: V * [s, s, 1] + [r["x"], r["z"], r["y"]], lambda V, s=s: V * [s, s, 1]))
    for h in F.get("helices", []):
        pose.append((h["objet"], lambda V, h=h: V + [h["p"][0], h["p"][2], h["p"][1]], lambda V: V))
    for nom, f, g in pose:
        V, W, T, m, mats = O[nom]
        P.append(f(V)[T])
        N.append(g(W)[T])
        C.append(np.array([[*(peint if q == "peinture" else PALETTE[q][0]), *PALETTE[q][1:]] for q in mats])[m])
    for q in F.get("plaques", []) or []:
        pass
    return np.concatenate(P), np.concatenate(N), np.concatenate(C)


def image(P, N, C, angle, haut, zoom, cx=None, cz=None, L=720, H=450):
    b0, b1 = P.reshape(-1, 3).min(0), P.reshape(-1, 3).max(0)
    c = (b0 + b1) / 2
    c = np.array([c[0] if cx is None else cx, c[1], c[2] if cz is None else cz])
    D = max(b1 - b0) * 1.05 * zoom + 0.6
    a = math.radians(angle)
    oeil = c + [math.cos(a) * D, math.sin(a) * D, (b1[2] - b0[2]) * haut]
    f = c - oeil
    f /= np.linalg.norm(f)
    d = np.cross(f, [0, 0, 1])
    d /= np.linalg.norm(d)
    d = -d  # repère indirect (y à droite)
    h = np.cross(d, f) * -1
    h = h if h[2] > 0 else -h
    k = H / 2 / math.tan(math.radians(19))
    W = P - oeil
    z = W @ f
    X, Y = L / 2 + k * (W @ d) / z, H / 2 - k * (W @ h) / z
    G = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0])
    garde = (z > 0.1).all(1) & (((G * (oeil - P[:, 0])).sum(1) * np.sign((G * N.mean(1)).sum(1))) > 0)
    ar = np.ceil(np.maximum.reduce([np.hypot(X[:, i] - X[:, j], Y[:, i] - Y[:, j]) for i, j in ((0, 1), (1, 2), (2, 0))]) * 1.15).astype(int) + 1
    fond = np.tile(np.linspace(0.78, 0.5, H)[:, None, None], (1, L, 1)) * np.array([0.86, 0.95, 1.05])
    for verre in (False, True):
        tz, img = np.full(H * L, 1e9), fond.reshape(-1, 3).copy()
        if verre:
            tz, img = zo.copy(), img0.copy()
        for n in np.unique(ar[garde]):
            T = np.nonzero(garde & (ar == n) & ((C[:, 5] < 1) == verre))[0]
            i, j = np.meshgrid(np.arange(n + 1), np.arange(n + 1))
            ok = i + j <= n
            w = np.stack([i[ok], j[ok], n - i[ok] - j[ok]], -1) / n
            for q in np.array_split(T, max(1, len(T) * len(w) // 2_000_000)):
                if not len(q):
                    continue
                x, y = np.rint(X[q] @ w.T).astype(int).ravel(), np.rint(Y[q] @ w.T).astype(int).ravel()
                p = (z[q] @ w.T).ravel()
                nn = np.einsum("tij,si->tsj", N[q], w).reshape(-1, 3)
                pp = np.einsum("tij,si->tsj", P[q], w).reshape(-1, 3)
                t = np.repeat(q, len(w))
                v = (x >= 0) & (x < L) & (y >= 0) & (y < H)
                x, y, p, nn, pp, t = x[v], y[v], p[v], nn[v], pp[v], t[v]
                o = np.argsort(-p, kind="stable")
                x, y, p, nn, pp, t = x[o], y[o], p[o], nn[o], pp[o], t[o]
                g = y * L + x
                v = p < tz[g]
                g, p, nn, pp, t = g[v], p[v], nn[v], pp[v], t[v]
                tz[g] = p
                nn /= np.maximum(1e-9, np.linalg.norm(nn, axis=1, keepdims=True))
                col, ru, me = C[t, :3] ** 2.2, C[t, 3:4], C[t, 4:5]
                s = np.clip(nn @ np.array([-0.35, 0.55, 0.76]), 0, 1)[:, None]
                r = pp - oeil
                r /= np.linalg.norm(r, axis=1, keepdims=True)
                r = r - 2 * (r * nn).sum(1, keepdims=True) * nn
                fr = 0.04 + 0.5 * (1 - np.abs((r * nn).sum(1, keepdims=True))) ** 5
                ciel = np.where(r[:, 2:3] > 0, 0.45 + 0.55 * np.clip(r[:, 2:3], 0, 1) ** 0.5, 0.16) * np.array([0.8, 0.95, 1.15])
                ciel = ciel + 6 * np.clip(r @ np.array([-0.35, 0.55, 0.76]), 0, 1)[:, None] ** 180
                br = (1 - ru) ** 1.5
                lum = col * (1 - me) * (0.32 + 0.22 * nn[:, 2:3] + 0.85 * s) + ciel * br * (fr + me * col)
                al = C[t, 5:6]
                img[g] = img0[g] * (1 - al) + lum * al + ciel * br * 0.12 * (al < 1) if verre else lum
        if not verre:
            zo, img0 = tz, img
    im = np.clip(img.reshape(H, L, 3), 0, 1) ** (1 / 2.2)
    return (im * 255).astype(np.uint8)


if __name__ == "__main__":
    dos, sortie, *vues = sys.argv[1:]
    I, lus = [], {}
    for v in vues:
        i, *r = v.split(":")
        if i not in lus:
            lus[i] = assemble(i, *lis(Path(dos), i))
        r = [float(x) for x in r] + [40, 0.8, 1][len(r) :]
        I.append(image(*lus[i], *r[:3], *r[3:5]))
    col = 1 if len(I) == 1 else 2
    while len(I) % col:
        I.append(np.zeros_like(I[0]))
    A = np.concatenate([np.concatenate(I[k : k + col], 1) for k in range(0, len(I), col)])
    Image.fromarray(A).save(sortie)
