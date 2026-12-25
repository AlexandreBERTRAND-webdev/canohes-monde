"""Essai local, sans navigateur : construit seulement les magasins d'un bloc (et leurs voisins à moins de 45 m) et dessine chaque façade d'entrée vue du parking, lettres comprises.
Sert à régler batiments_magasins.py ; le rendu est grossier (couleurs plates), le vrai contrôle se fait sur les captures du jeu.
Usage : python v2/essais/mesures/magasins_essai.py <communs avec magasins.json> <données du bloc> <sortie.jpg> ix iy [identifiants...]"""
import json, math, os, sys
os.environ["BATI_PROCESSUS"] = "1"; os.environ["BATI_STRICT"] = "1"
ICI = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.join(ICI, "..", "..", "generateur"))
import numpy as np
import shapely
from PIL import Image, ImageDraw, ImageFont
from contexte import Ctx
import batiments as BAT, batiments_magasins as MAG, batiments_releve as R, batiments_styles as ST
from batiments_maille import T

com, don, sortie, ix, iy = sys.argv[1:6]; choix = set(sys.argv[6:])
import resource
memoire = lambda quoi: print(f"{quoi} : {resource.getrusage(resource.RUSAGE_SELF).ru_maxrss // 1024} Mo", flush=True)
ctx = Ctx(don, com, ix, iy); memoire("contexte")
Q = [q for q in json.load(open(os.path.join(com, "magasins.json")))["magasins"] if 0 <= q["x"] - ctx.XO < ctx.COTE and 0 <= q["y"] - ctx.YO < ctx.COTE and q["forme"] not in ("pied", "galerie") and (not choix or q["id"] in choix)]
B = ctx.couche("batiment"); par = {p["cleabs"]: g for g, p in B}
Z = [par[c] for q in Q for c in q["batiments"] if c in par] + [shapely.Point(q["x"] - ctx.XO, q["y"] - ctx.YO) for q in Q]
U = shapely.union_all([shapely.force_2d(z).buffer(45) for z in Z]); shapely.prepare(U)
ctx._couches[("batiment", False)] = [(g, p) for g, p in B if U.intersects(g)]
L, lab = R.releve(ctx); memoire("releve"); Zt = R.grille_toits(ctx, L, lab); memoire("grille"); ctx.mnh = None; R.mitoyennete(ctx, L, lab)
ST.prepare(ctx, L, lab); memoire("styles"); MAG.equipements(ctx, L, lab, Zt); memoire("equipements")
for b in L:
    b.cheminees = []                                               # ni cheminées ni mesure d'erreur : l'essai tient dans 700 Mo
site = BAT.Site(ctx, lab, Zt, len(L)); D = []; E = []
for b in L:
    d = BAT.batit(ctx, b, site); E += b.enseignes
    for c, v in d.items():
        for lot, (P, uv, col, sty) in v:
            if lot < 2:
                D.append((P, col[:, 2], sty))
P = np.concatenate([d[0] for d in D]); C = np.concatenate([d[1] for d in D]); S = np.concatenate([d[2] for d in D])
print(len(L), "bâtiments,", len(P), "triangles,", len(E), "enseignes", flush=True)
typ, mat = S & 31, S >> 5
C = C.copy(); C[typ == T["VITRINE"]] = [0.10, 0.16, 0.20]; C[typ == T["HALL"]] = [0.25, 0.42, 0.50]; C[typ == T["INDUS"]] = [0.78, 0.80, 0.82]
lettres = json.load(open(os.path.join(ICI, "..", "..", "jeu", "src", "objets", "lettres.json")))["lettres"]
for x, y, z, cap, l, h, pose, fond, coul, texte, rang in E:          # lettres : mêmes contours que dans le jeu
    t, n, s = np.array([-math.sin(cap), math.cos(cap)]), np.array([math.cos(cap), math.sin(cap)]), 0.0
    for c in texte:
        g = lettres.get(c) or lettres.get(c.upper())
        if not g:
            s += 0.35 * h; continue
        p = np.array(g[1], float).reshape(-1, 2) / 100 * h; tri = np.array(g[2], int).reshape(-1, 3)
        a = s - l / 2 + p[:, 0]
        X = np.column_stack([x + t[0] * a + n[0] * 0.05, y + t[1] * a + n[1] * 0.05, z + p[:, 1]])
        P = np.concatenate([P, X[tri]]); k = np.array([int(coul[i:i + 2], 16) / 255 for i in (1, 3, 5)]); C = np.concatenate([C, np.tile(k, (len(tri), 1))]); typ = np.concatenate([typ, np.full(len(tri), 99)])
        s += g[0] / 100 * h
N = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]); N /= np.maximum(np.linalg.norm(N, axis=1), 1e-9)[:, None]
LW, LH, F = 760, 400, 620.0


def vue(m):
    n, t = m["N"], m["T"]; c = m["A"] + t * m["W"] / 2; rec = min(75, max(24, m["W"] * 0.62))
    o = np.array([*(c + n * rec + t * rec * 0.35), 0.0]); o[2] = float(ctx.z1(*o[:2])) + 2.2
    v = np.array([*(c - o[:2]), 0.0]); v /= np.linalg.norm(v); d = np.array([v[1], -v[0], 0.0]); h = np.array([0, 0, 1.0])
    im = Image.new("RGB", (LW, LH), (188, 208, 226)); g = ImageDraw.Draw(im); g.rectangle([0, LH * 0.62, LW, LH], fill=(126, 126, 124))
    Q = P - o; z = Q @ v; vu = (z.min(1) > 1.0) & (z.max(1) < rec + 90)
    vu &= (N * (o - P[:, 0])).sum(1) > 0
    i = np.flatnonzero(vu); X = LW / 2 + (Q[i] @ d) / z[i] * F; Y = LH * 0.62 - (Q[i] @ h) / z[i] * F
    zb = np.full((LH, LW), np.inf); pix = np.asarray(im).copy()
    lum = 0.62 + 0.38 * np.clip(N[i] @ np.array([0.35, -0.55, 0.75]), 0, 1)
    for k, j in enumerate(i):                                       # petit tampon de profondeur, triangle par triangle
        x, y, w = X[k], Y[k], 1 / z[j]
        x0, x1, y0, y1 = max(0, int(x.min())), min(LW - 1, int(x.max()) + 1), max(0, int(y.min())), min(LH - 1, int(y.max()) + 1)
        if x0 > x1 or y0 > y1:
            continue
        gx, gy = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5)
        det = (y[1] - y[2]) * (x[0] - x[2]) + (x[2] - x[1]) * (y[0] - y[2])
        if abs(det) < 1e-9:
            continue
        a = ((y[1] - y[2]) * (gx - x[2]) + (x[2] - x[1]) * (gy - y[2])) / det; b = ((y[2] - y[0]) * (gx - x[2]) + (x[0] - x[2]) * (gy - y[2])) / det; e = 1 - a - b
        dans = (a >= -1e-3) & (b >= -1e-3) & (e >= -1e-3); p = 1 / (a * w[0] + b * w[1] + e * w[2] + 1e-12); s = zb[y0:y1 + 1, x0:x1 + 1]
        dans &= p < s
        s[dans] = p[dans]; pix[y0:y1 + 1, x0:x1 + 1][dans] = np.clip(C[j] * lum[k] * 255, 0, 255)
    im = Image.fromarray(pix); ImageDraw.Draw(im).text((8, 6), f"{m['id']} {m['nom']} | {m['f']['id']} {m['f']['volume']} | L {m['W']:.0f} m, {m['aire']} m2, {m['sur']}", fill=(20, 20, 20), font=ImageFont.load_default(14))
    return im


V = [m for m in ctx._magasins if m["W"] and any(q["id"] == m["id"] for q in Q)]
sans = [m["id"] + " " + m["nom"] for m in V if m["rang"] not in {e[-1] for e in E} and m["nature"] == "magasin"]
print(len(V), "façades ; sans enseigne :", sans, flush=True)
col = 2; I = [vue(m) for m in V[:24]]
G = Image.new("RGB", (LW * col, LH * math.ceil(len(I) / col)))
for k, i in enumerate(I):
    G.paste(i, (k % col * LW, k // col * LH))
G.save(sortie, quality=85)
