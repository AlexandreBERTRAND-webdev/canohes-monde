"""Planche des façades d'un morceau de bloc, à plat, sans lancer le jeu : chaque mur est peint avec les vraies images de travées et de matières.
Sert à juger la composition (portes, garages, garde-corps, murs nus, matières) avant une vraie capture. Fonction planche(ctx, choix, fichier)."""
import math, os
import numpy as np
from PIL import Image, ImageDraw

BATI = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "jeu", "public", "bati")
TAILLES = [3, 3, 2, 2.2, 2.6, 2, 2.7, 1.9]
IMAGES = {1: 1, 2: 5, 3: 7, 4: 10, 5: 12, 6: 13, 7: 15, 8: 17, 9: 19, 10: 20, 11: 23, 12: 25, 13: 27, 14: 28, 15: 29, 16: 30, 17: 31, 18: 32, 19: 34, 21: 36, 22: 37, 24: 39}
MENU = ["#f2f2ee", "#43484d", "#9a6b42", "#5a3b26", "#2f5d43", "#93ab8b", "#3f79a8", "#7d93a3", "#a32a24", "#6b2430", "#b9bcb8", "#d9c9a8", "#c98f35", "#3f9a96", "#24272a", "#c29a6a"]
E = 26                                                         # pixels par mètre
_A = {}


def atlas():
    if not _A:
        o = lambda n: np.asarray(Image.open(os.path.join(BATI, n)).convert("RGB"), np.float32) / 255
        _A.update(m=o("matieres.webp"), c=o("travees_c.webp"), k=o("travees_m.webp"), menu=np.array([[int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)] for h in MENU]))
    return _A


def mur(T, z0):
    """T : triangles d'un même pan, [(s, z)x3, uvx3, couleur, sty]. Renvoie l'image du pan."""
    A = atlas()
    s0, s1 = min(t[0][:, 0].min() for t in T), max(t[0][:, 0].max() for t in T)
    z1 = max(t[0][:, 1].max() for t in T)
    W, H = int((s1 - s0) * E) + 1, int((z1 - z0 + .3) * E) + 1
    im = np.full((H, W, 3), [.80, .87, .93], np.float32)
    im[int((z1 + .3 - .3 - z0) * E):] = [.55, .54, .52]
    for P, uv, col, sty in T:
        a, b = np.floor((P[:, 0].min() - s0) * E), np.ceil((P[:, 0].max() - s0) * E)
        c, d = np.floor((z1 + .3 - P[:, 1].max()) * E), np.ceil((z1 + .3 - P[:, 1].min()) * E)
        x, y = np.meshgrid(np.arange(max(0, a), min(W, b + 1)).astype(int), np.arange(max(0, c), min(H, d + 1)).astype(int))
        s, z = (x + .5) / E + s0, z1 + .3 - (y + .5) / E
        q = np.linalg.solve(np.vstack([P.T, np.ones(3)]), np.stack([s.ravel(), z.ravel(), np.ones(s.size)])) if abs(np.linalg.det(np.vstack([P.T, np.ones(3)]))) > 1e-9 else None
        if q is None:
            continue
        o = (q > -1e-3).all(0)
        if not o.any():
            continue
        U = uv.T @ q[:, o] + 512
        typ, mat = sty % 32, sty // 32
        px = lambda m, taille: (m / taille % 1 * 512).astype(int) % 512
        ry, rx = (mat // 4) * 512, (mat % 4) * 512
        pix = A["m"][ry + px(-z.ravel()[o], TAILLES[mat]), rx + px(s.ravel()[o], TAILLES[mat])] * 2 * col
        k, u, v = np.floor(U[0] / 32).astype(int) % 16, U[0] % 32 - 2, U[1] % 8 - 2
        n = np.floor(U[1] / 8).astype(int) % 32
        if typ in IMAGES:
            dans = (u >= 0) & (u < n) & (v >= 0)
            i = np.full(u.shape, IMAGES[typ])
            if typ == 1:                                         # volets mi-clos ou fermés de temps en temps
                h = np.modf(np.abs(np.sin(np.floor(u) * 12.9 + np.floor(v) * 78.2 + col[0] * 431)) * 43758.5)[0]
                i = np.where(h < .7, 1 + int(col[1] * 1000) % 2, np.where(h < .87, 3, 4))
            ty, tx = ((1 - v % 1) * 384).astype(int).clip(0, 383) + (i // 8) * 384, (u % 1 * 384).astype(int) + (i % 8) * 384
            c_, m_ = A["c"][ty, tx], A["k"][ty, tx]
            f = np.where(m_[:, :1] > .5, pix * c_, np.where(m_[:, 1:2] > .5, A["menu"][k] * c_, c_))
            if typ == 2:                                         # le garde-corps, que le jeu dessine à part
                x3, y3 = (u % 1 - .5) * 3, v % 1 * 2.9
                f[(np.abs(x3) < .66) & (y3 > .09) & (y3 < 1.04) & ((x3 / .11 % 1 < .3) | (np.abs(y3 - 1) < .04))] = .08
            pix = np.where(dans[:, None], f, pix)
        im[y.ravel()[o], x.ravel()[o]] = pix.clip(0, 1)
    return Image.fromarray((im * 255).astype("uint8"))


def batiment(ctx, b, site):
    import batiments
    garde = os.environ.get("BATI_STRICT")
    d = batiments.batit(ctx, b, site)
    if garde is None:
        os.environ.pop("BATI_STRICT", None)
    P, uv, col, sty = next((v for p, v in d["murs"] if p in (0, 1)), (None,) * 4)
    faces = {}
    for t in range(len(P)):
        n = np.cross(P[t][1] - P[t][0], P[t][2] - P[t][0])
        l = np.linalg.norm(n)
        if l < 1e-6 or abs(n[2] / l) > .3 or sty[t] % 32 == 31:
            continue
        a = round(math.atan2(n[1], n[0]) / (math.pi / 8)) % 16
        faces.setdefault(a, []).append((P[t], uv[t], col[t][2], int(sty[t])))
    res = []
    for a, T in faces.items():
        w = a * math.pi / 8
        t = np.array([-math.sin(w), math.cos(w)])
        prof = lambda p: p[:, 0] * math.cos(w) + p[:, 1] * math.sin(w)
        T.sort(key=lambda q: prof(q[0]).mean())
        L = [(np.stack([q[0][:, :2] @ t, q[0][:, 2]], 1), q[1], q[2], q[3]) for q in T]
        larg = max(q[0][:, 0].max() for q in L) - min(q[0][:, 0].min() for q in L)
        face = next((f[3] for f in b.poses if f[1][0] * math.cos(w) + f[1][1] * math.sin(w) > .9 and f[3] == "rue"), next((f[3] for f in b.poses if f[1][0] * math.cos(w) + f[1][1] * math.sin(w) > .9), "?"))
        if larg > 2:
            res.append((face, mur(L, min(b.z0 - .6, max(b.z0 - 7, min(q[0][:, 1].min() for q in L) + .2)))))
    return sorted(res, key=lambda q: ["rue", "jardin", "cote", "aveugle", "?"].index(q[0]))


def planche(ctx, choix, fichier, largeur=1500):
    """choix : bâtiments. Une ligne par bâtiment, façade sur rue d'abord."""
    import batiments
    x, y, h, blocs = 4, 4, 0, []
    for b in choix:
        L = batiment(ctx, b, ctx._site)
        w = sum(i.width + 6 for _, i in L)
        H = max((i.height for _, i in L), default=0) + 14
        if x + w > largeur and x > 4:
            x, y, h = 4, y + h + 8, 0
        blocs.append((x, y, b, L))
        x, h = x + w + 14, max(h, H)
    im = Image.new("RGB", (largeur, y + h + 8), "white")
    d = ImageDraw.Draw(im)
    for x, y, b, L in blocs:
        d.text((x, y), f"{b.type[:12]} {b.annee}{'?' if not (b.reel and b.reel.annee) else ''} b{int(bool(b.balcon))} {b.logts}l {b.niv}n", fill="black")
        for f, i in L:
            im.paste(i, (x, y + 12))
            d.text((x + 2, y + 13), f[0], fill="red")
            x += i.width + 6
    im.save(fichier, quality=88)
