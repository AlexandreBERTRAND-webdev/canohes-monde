"""Rangées d'arbres hauts et minces au bord des rues, que le jeu ne dessine pas en palmiers : planches de photos aériennes à regarder pour remplir PALMERAIES (nature_arbres.py).
Usage : python v2/essais/mesures/palmiers_cherche.py <sortie> <numéro de calcul> [nombre de planches]        (GH_TOKEN et REPO dans l'environnement : les blocs de ce calcul sont repris un paquet à la fois)
Une rangée : au moins 4 arbres de plus de 6 m, à houppier étroit, isolés les uns des autres, à moins de 14 m de l'axe d'une route. Vu d'avion, un palmier est une étoile à l'ombre longue et fine."""
import io, json, os, shutil, subprocess, sys, time, urllib.parse, urllib.request
import numpy as np
import shapely
from PIL import Image, ImageDraw
from scipy.spatial import cKDTree

COT, PX, COL, LIG = 50.0, 300, 8, 6


def rangees(d):
    A = np.array(d["arbres"], float)
    if len(A) < 4 or not d["routes"]:
        return []
    R = shapely.STRtree([shapely.LineString(p) for l, p in d["routes"] if len(p) > 1])
    x, y, h, l, e = A.T
    c = (e != 8) & (h >= 6) & (h <= 20) & (l <= 6.5) & (h / np.maximum(l, 0.5) >= 1.3)
    k = np.flatnonzero(c)
    if not len(k):
        return []
    P = shapely.points(x[k], y[k])
    g = R.geometries.take(R.nearest(P))
    k = k[shapely.distance(P, g) <= 14]
    if len(k) < 4:
        return []
    T = cKDTree(A[h > 4][:, :2])
    q = A[k, :2]
    k = k[np.array([len(v) for v in T.query_ball_point(q, 11.0)]) <= 5]                    # pas dans un bosquet
    if len(k) < 4:
        return []
    Q = cKDTree(A[k, :2])
    p = np.arange(len(k))

    def tete(i):
        while p[i] != i:
            p[i] = p[p[i]]; i = p[i]
        return i
    for i, j in Q.query_pairs(17.0):
        p[tete(i)] = tete(j)
    t = np.array([tete(i) for i in range(len(k))])
    S = []
    for v in np.unique(t):
        m = k[t == v]
        if len(m) >= 4 and h[m].std() / h[m].mean() < 0.3:
            c = A[m, :2].mean(0); i = m[np.argmin(np.hypot(*(A[m, :2] - c).T))]
            S.append(dict(x=x[i], y=y[i], n=len(m), h=round(float(np.median(h[m])), 1), l=round(float(np.median(l[m])), 1), e=np.bincount(e[m].astype(int)).argmax().item(), pts=A[m, :2].round(1).tolist()))
    return S


def photo(x, y):
    p = dict(SERVICE="WMS", VERSION="1.3.0", REQUEST="GetMap", LAYERS="ORTHOIMAGERY.ORTHOPHOTOS", STYLES="", CRS="EPSG:2154", BBOX=f"{x - COT / 2},{y - COT / 2},{x + COT / 2},{y + COT / 2}", WIDTH=PX, HEIGHT=PX, FORMAT="image/jpeg")
    for k in range(5):
        try:
            return Image.open(io.BytesIO(urllib.request.urlopen("https://data.geopf.fr/wms-r?" + urllib.parse.urlencode(p), timeout=60).read())).convert("RGB")
        except Exception:
            time.sleep(3 * 2 ** k)
    return Image.new("RGB", (PX, PX))


def main():
    sortie, calcul, nb = sys.argv[1], sys.argv[2], int(sys.argv[3]) if len(sys.argv) > 3 else 10
    os.makedirs(sortie, exist_ok=True)
    depot, ici, T = os.environ["REPO"], os.path.dirname(os.path.abspath(__file__)), os.environ.get("RUNNER_TEMP", sortie)
    noms = subprocess.run(["gh", "api", f"repos/{depot}/actions/runs/{calcul}/artifacts?per_page=100", "--paginate", "-q", '.artifacts[] | select(.expired | not) | .name'], check=True, capture_output=True, text=True).stdout.split()
    S, vus = [], 0
    for n in sorted(v for v in noms if v.startswith("blocs-")):
        d, f = os.path.join(T, "paquet"), os.path.join(T, "arbres.json")
        shutil.rmtree(d, ignore_errors=True)
        subprocess.run(["gh", "run", "download", calcul, "-R", depot, "-n", n, "-D", d], check=True)
        subprocess.run(["node", os.path.join(ici, "arbres_dump.mjs"), d, f], check=True)
        J = json.load(open(f)); vus += len(J)
        for b, v in J.items():
            S += [dict(r, bloc=b) for r in rangees(v)]
        print(n, len(J), "blocs ;", len(S), "rangées", flush=True)
    S.sort(key=lambda r: (-min(r["n"], 8), -r["h"] / r["l"]))
    json.dump(S, open(os.path.join(sortie, "rangees.json"), "w"))
    print(vus, "blocs lus,", len(S), "rangées", flush=True)
    for k in range(min(nb, -(-len(S) // (COL * LIG)))):
        O = Image.new("RGB", (COL * (PX + 4), LIG * (PX + 16)), "white"); w = ImageDraw.Draw(O)
        for i, r in enumerate(S[k * COL * LIG:(k + 1) * COL * LIG]):
            X, Y = i % COL * (PX + 4), i // COL * (PX + 16)
            im = photo(r["x"], r["y"]); q = ImageDraw.Draw(im)
            for a, b in r["pts"]:
                a, b = (a - r["x"] + COT / 2) / COT * PX, (r["y"] + COT / 2 - b) / COT * PX
                q.point([(a, b), (a + 1, b), (a, b + 1), (a + 1, b + 1)], fill=(255, 0, 0))
            O.paste(im, (X, Y + 14)); w.text((X + 2, Y + 1), f"{k * COL * LIG + i} {r['x']:.0f} {r['y']:.0f} n{r['n']} h{r['h']:.0f} l{r['l']:.1f} e{r['e']}", fill="black")
        O.save(os.path.join(sortie, f"palmiers_{k}.jpg"), quality=86)


if __name__ == "__main__":
    main()
