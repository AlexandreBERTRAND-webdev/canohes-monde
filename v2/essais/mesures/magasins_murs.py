"""Ce que les blocs calculés dessinent vraiment des bâtiments de magasins (murs et toits), sans dépendre des étiquettes du générateur : un magasin a la même matière et la même teinte sur tous ses murs, et son toit celle de la photo.
Usage : python -I v2/essais/mesures/magasins_murs.py boites <communs> <boites.json> <ix_iy> ...
        node v2/essais/mesures/magasins_murs.mjs <triangles.json> <boites.json> <bloc/d.bin> ...
        python -I v2/essais/mesures/magasins_murs.py bilan <communs> <boites.json> <triangles.json>
        node v2/essais/mesures/magasins_loin.mjs <loin.json> <bloc/l.bin> ... puis python -I v2/essais/mesures/magasins_murs.py loin <communs> <boites.json> <triangles.json> <loin.json>
Un mur est « à part » s'il n'a ni la matière ni la teinte du magasin (la plus grande surface de mur côté entrée) sur plus de 12 m2 ; le béton du soubassement et les vitrages ne comptent pas."""
import collections, gzip, json, math, os, sys
import numpy as np
import shapely
from shapely.geometry import shape

MUR = ("enduit", "rustique", "pierre", "cayrou", "brique", "bardage", "beton", "bois")
TOIT = ("canal", "mecanique", "ardoise", "lauze", "bac", "gravier", "verre", "dalle")


def lis(communs):
    M = json.load(open(os.path.join(communs, "magasins.json")))["magasins"]
    B = json.load(gzip.open(os.path.join(communs, "bdtopo_magasins.json.gz"), "rt")); B = B["batiments"] if isinstance(B, dict) else B
    return M, B


def boites(communs, sortie, blocs):
    M, B = lis(communs); C = next(k for k in ("c", "cleabs", "id") if k in B[0]); par = {b[C]: b for b in B}; R = {b: [] for b in blocs}
    for m in M:
        if m["forme"] in ("pied", "galerie"):
            continue
        for i, c in enumerate(m["batiments"]):
            if c not in par:
                continue
            g = shape(par[c]["g"]); q = g.centroid; k = f"{int(q.x // 2000)}_{int(q.y // 2000)}"
            if k in R:
                x0, y0, x1, y1 = g.bounds; R[k].append([x0 - 0.4, y0 - 0.4, x1 + 0.4, y1 + 0.4, m["id"], c, i])
    json.dump(R, open(sortie, "w")); print(sum(map(len, R.values())), "bâtiments")


def bilan(communs, fboites, ftri):
    M, B = lis(communs); C = next(k for k in ("c", "cleabs", "id") if k in B[0]); par = {b[C]: b for b in B}; fiches = {m["id"]: m for m in M}; BO, TR = json.load(open(fboites)), json.load(open(ftri)); N = collections.Counter(); vus = set()
    for nom, L in BO.items():
        for q, T in zip(L, TR.get(nom, [])):
            if q[5] in vus or not T:
                continue
            vus.add(q[5]); T = np.array(T, float); P = T[:, :9].reshape(-1, 3, 3); s = T[:, 9].astype(int); col = T[:, 10:13] / 255; g = shapely.force_2d(shape(par[q[5]]["g"])).buffer(0.35)
            c = P.mean(1); k = shapely.contains_xy(g, c[:, 0], c[:, 1]); n = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]); a = np.linalg.norm(n, axis=1) / 2; k &= a > 0.02; P, s, col, n, a = P[k], s[k], col[k], n[k], a[k]
            if not len(P):
                N["bâtiments absents"] += 1; continue
            typ, mat = s & 31, s >> 5; m = fiches[q[4]]; N["bâtiments"] += 1; ici = f"{nom} {m['nom']} {q[4]} {'annexe' if q[6] else 'principal'} {par[q[5]].get('a', round(g.area))} m2"
            mur = (typ == 0) & (np.abs(n[:, 2]) < 0.2 * 2 * a) & ~np.isin(mat, [6]); G = collections.Counter()
            for w, t, z in zip(a[mur], mat[mur], np.round(col[mur] * 20).astype(int)):
                G[(MUR[t], *z)] += w
            beton = float(a[(typ == 0) & (mat == 6)].sum()); tout = float(a[(typ == 0)].sum())
            toit = typ == 31; H = collections.defaultdict(lambda: [0.0, 0.0])
            for w, t, z in zip(a[toit], mat[toit], col[toit]):
                H[TOIT[t]][0] += w; H[TOIT[t]][1] = H[TOIT[t]][1] + w * z
            H = {t: (round(v[0]), "#%02x%02x%02x" % tuple(int(round(x * 255)) for x in v[1] / v[0])) for t, v in H.items() if v[0] > 5}; g_ = G.most_common(4)
            matieres = collections.Counter()
            for (t, *_), w in G.items():
                matieres[t] += w
            autre = sum(w for t, w in matieres.items() if t != matieres.most_common(1)[0][0]) if matieres else 0
            if autre > 12:
                N["deux matières de mur"] += 1
            if tout and beton > 0.55 * tout and tout > 60:
                N["murs surtout en béton"] += 1
            print(ici, "| murs", {t: round(w) for t, w in matieres.items()}, "béton", round(beton), "teintes", [("#%02x%02x%02x" % tuple(int(v * 12.75) for v in k[1:]), round(w)) for k, w in g_ if w > 8], "| toit", H, "DEUX MATIERES" if autre > 12 else "")
    print(dict(N))


def loin(communs, fboites, ftri, floin):
    """Le même magasin de près (triangles de d.bin) et de loin (boîtes de l.bin) : écart de couleur du toit et des murs, forme du toit."""
    _, B = lis(communs); C = next(k for k in ("c", "cleabs", "id") if k in B[0]); par = {b[C]: b for b in B}; BO, TR, LO = (json.load(open(f)) for f in (fboites, ftri, floin)); N = collections.Counter(); E = []; vus = set()
    for nom, L in BO.items():
        X = np.array(LO.get(nom, [])); X = X.reshape(-1, 13)
        for q, T in zip(L, TR.get(nom, [])):
            g = shapely.force_2d(shape(par[q[5]]["g"]))
            if q[5] in vus or not T or g.area < 200:
                continue
            vus.add(q[5]); T = np.array(T, float); P = T[:, :9].reshape(-1, 3, 3); s = T[:, 9].astype(int); c = P.mean(1); k = shapely.contains_xy(g.buffer(0.35), c[:, 0], c[:, 1]); P, s, col = P[k], s[k], T[k, 10:13]
            a = np.linalg.norm(np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]), axis=1) / 2; d = shapely.contains_xy(g, X[:, 0], X[:, 1]) if len(X) else np.zeros(0, bool); typ, mat = s & 31, s >> 5
            t, m = typ == 31, (typ == 0) & (mat != 6)
            if not d.any() or a[t].sum() < 50 or a[m].sum() < 20:
                N["sans boîte lointaine" if not d.any() else "sans toit ou sans mur"] += 1; continue
            w = X[d, 3] * X[d, 4]; moy = lambda V, p: (V * p[:, None]).sum(0) / p.sum(); et, em = np.abs(moy(col[t], a[t]) - moy(X[d, 7:10], w)).max(), np.abs(moy(col[m], a[m]) - moy(X[d, 10:13], w)).max(); E.append((et, em)); N["magasins comparés"] += 1
            if max(et, em) > 25:
                print(nom, q[4], q[5][-9:], round(g.area), "m2 : écart toit", round(et), "murs", round(em), "montée du toit de loin", X[d, 6].max())
    E = np.array(E); print(dict(N), "; écart médian toit, murs (sur 255)", np.median(E, 0).round(1), "; toit à plus de 25 :", int((E[:, 0] > 25).sum()), "; murs à plus de 25 :", int((E[:, 1] > 25).sum()))


if __name__ == "__main__":
    dict(boites=lambda c, s, *b: boites(c, s, b), bilan=bilan, loin=loin)[sys.argv[1]](*sys.argv[2:])
