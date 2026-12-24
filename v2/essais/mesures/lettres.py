"""Contours des lettres de la police libre Overpass Bold (SIL OFL 1.1, public/signes/overpass-700.woff2), triangulés une fois pour toutes : le jeu en tire les enseignes en relief, le générateur leur largeur.
Usage : python v2/essais/mesures/lettres.py [police.ttf]   -> écrit v2/jeu/src/objets/lettres.json
{ "police", "lettres": { caractère : [avance, [x, y, ...], [i, j, k, ...], [longueurs des contours]] } } en centièmes de la hauteur des capitales ; les contours sont fermés, plein à gauche."""
import json, os, sys
import numpy as np, shapely
from fontTools.ttLib import TTFont
from fontTools.pens.recordingPen import DecomposingRecordingPen
from shapely.geometry import Polygon
import mapbox_earcut as earcut

V2 = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
F = TTFont(sys.argv[1] if len(sys.argv) > 1 else os.path.join(V2, "jeu", "public", "signes", "overpass-700.woff2"))   # un .ttf décompressé si le module brotli manque
G, cmap = F.getGlyphSet(), F.getBestCmap()
CAP = F["OS/2"].sCapHeight
CAR = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789 &'.,-+!/():°ÀÂÄÇÈÉÊËÎÏÔÖÙÛÜàâäçèéêëîïôöùûüñœ"


def contours(c):
    p = DecomposingRecordingPen(G); G[cmap[ord(c)]].draw(p)
    L, cur = [], []
    for op, a in p.value:
        if op == "moveTo":
            cur = [a[0]]
        elif op == "lineTo":
            cur.append(a[0])
        elif op == "qCurveTo":
            P = list(a); p0 = cur[-1]
            for i in range(len(P) - 1):
                q = P[i]; e = P[i + 1] if i == len(P) - 2 else ((P[i][0] + P[i + 1][0]) / 2, (P[i][1] + P[i + 1][1]) / 2)
                cur += [((1 - t) ** 2 * p0[0] + 2 * t * (1 - t) * q[0] + t * t * e[0], (1 - t) ** 2 * p0[1] + 2 * t * (1 - t) * q[1] + t * t * e[1]) for t in np.linspace(0, 1, 7)[1:]]
                p0 = e
        elif op == "curveTo":
            p0, (q, r, e) = cur[-1], a
            cur += [tuple((1 - t) ** 3 * p0[k] + 3 * t * (1 - t) ** 2 * q[k] + 3 * t * t * (1 - t) * r[k] + t ** 3 * e[k] for k in (0, 1)) for t in np.linspace(0, 1, 9)[1:]]
        else:
            L.append(cur)
    return [np.array(c, float) * 100 / CAP for c in L if len(c) > 2]


R = {}
for c in CAR:
    if ord(c) not in cmap:
        print("absent :", c); continue
    av = round(G[cmap[ord(c)]].width * 100 / CAP, 1)
    A = [Polygon(k).buffer(0) for k in contours(c)]
    A.sort(key=lambda p: -p.area)
    forme = shapely.Polygon()
    for p in A:                                                    # un contour dans un plein est un trou, sinon une partie de plus (accent, point)
        forme = forme.difference(p) if forme.contains(p.representative_point()) else forme.union(p)
    V, I, N = [], [], []
    for p in (getattr(forme.simplify(0.9), "geoms", [forme.simplify(0.9)]) if not forme.is_empty else []):
        p = shapely.geometry.polygon.orient(p, 1.0)
        an = [np.asarray(r.coords)[:-1] for r in (p.exterior, *p.interiors)]
        P = np.concatenate(an); fins = np.cumsum([len(a) for a in an]).astype(np.uint32)
        t = np.asarray(earcut.triangulate_float64(P, fins)).reshape(-1, 3)
        k = len(V); V += P.tolist(); N += [len(a) for a in an]
        for i, j, l in t:
            s = (P[j][0] - P[i][0]) * (P[l][1] - P[i][1]) - (P[j][1] - P[i][1]) * (P[l][0] - P[i][0])
            I += [k + int(i), k + int(j), k + int(l)] if s > 0 else [k + int(i), k + int(l), k + int(j)]
    R[c] = [av, [round(v) for q in V for v in q], I, N]
f = os.path.join(V2, "jeu", "src", "objets", "lettres.json")
json.dump(dict(police="Overpass Bold, SIL Open Font License 1.1", lettres=R), open(f, "w"), ensure_ascii=False, separators=(",", ":"))
print(len(R), "lettres,", os.path.getsize(f), "octets, triangles par lettre", round(np.mean([len(r[2]) / 3 for r in R.values()]), 1))
