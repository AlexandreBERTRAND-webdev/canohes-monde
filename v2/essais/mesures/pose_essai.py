"""Essai de pose : une clôture seulement là où le laser la voit (ou, si un arbre cache la limite, là où la rue en a), décalée à sa vraie place, coupée par l'enrobé dessiné, les chemins, les cours goudronnées et les bâtiments.
Usage : python -I pose_essai.py <dossier de nuage_clotures.py, avec <bloc>_juge.json> <dossier de dump_jeu.mjs> <cache> <sortie> ix_iy ...
Écrit <bloc>_clot.json, relu par murs_sur_route.mjs (CLOT=<sortie>) pour compter avant et après."""
import importlib.util, json, os, sys
import numpy as np
import shapely
from shapely.geometry import LineString

ICI = os.path.dirname(os.path.abspath(__file__))
def mod(n):
    s = importlib.util.spec_from_file_location(n, f"{ICI}/{n}.py"); m = importlib.util.module_from_spec(s); s.loader.exec_module(m); return m
cj, li = mod("clotures_juge"), mod("limites")
D, J, CA, OUT = sys.argv[1:5]; SEUIL = 0.35
MUR, GRILLE, GRILLAGE, HAIE, PIERRE, BOIS, MURHAIE = range(7)


def genre(r, rug):
    """Famille par la règle trouvée sur 49 relevés (clotures_nature.py), puis genre selon que la limite donne sur une rue."""
    vert = r["veg"] >= 0.9 and r["fond"] >= 0.08
    if vert:
        return MURHAIE if r["rue"] else HAIE
    if r["veg"] < 0.9 and rug < 0.06:
        return MUR
    return GRILLE if r["rue"] else GRILLAGE


for bloc in sys.argv[5:]:
    ix, iy = map(int, bloc.split("_")); T = json.load(open(f"{D}/{bloc}_juge.json")); C, N, deb, P, dp = cj.lit(f"{D}/{bloc}"); del P
    jeu = json.load(open(f"{J}/jeu_{bloc}.json"))
    tri = np.fromfile(f"{J}/jeu_{bloc}_enrobe.bin", "<f4").reshape(-1, 3, 2); sol = np.fromfile(f"{J}/jeu_{bloc}_sol.bin", "u1").reshape(1000, 1000)
    aire = np.abs((tri[:, 1, 0] - tri[:, 0, 0]) * (tri[:, 2, 1] - tri[:, 0, 1]) - (tri[:, 2, 0] - tri[:, 0, 0]) * (tri[:, 1, 1] - tri[:, 0, 1])); tri = tri[aire > 1e-3].astype(float)
    interdit = list(shapely.polygons(np.concatenate([tri, tri[:, :1]], 1)))
    for r in jeu["routes"]:
        p = np.array(r["p"], float).reshape(-1, 3)
        if r["n"] == 5 and r["niv"] >= 0 and len(p) > 1:
            interdit.append(LineString(p[:, :2]).buffer(r["l"] / 2))
    arb = shapely.STRtree(interdit); bat = [q for g, _ in li.couche(f"{CA}/d_{bloc}", "batiment", ix, iy) for q in getattr(g, "geoms", [g]) if q.is_valid]; ab = shapely.STRtree(bat)
    M = np.array([[(t["a"][0] + t["b"][0]) / 2, (t["a"][1] + t["b"][1]) / 2] for t in T]); vus = np.array([t["part"] >= SEUIL for t in T]); muet = np.array([(t["couvert"] >= 0.4 or t["sol"] < 5) and t["part"] < SEUIL for t in T]); rue = np.array([t["rue"] for t in T])
    st = dict(cotes=len(T), vus=int(vus.sum()), muets=int(muet.sum()), sans=int((~vus & ~muet).sum()), ouvertures=0, muets_poses=0)
    segs = []                                                            # (p0, p1, genre, hauteur)
    G = np.full(len(T), -1); H = np.zeros(len(T)); runs = {}
    for i, t in enumerate(T):
        if not vus[i]:
            continue
        s = slice(deb[t["i"]], deb[t["i"] + 1]); e, a, h, cl = N["e"][s] / 100.0, N["s"][s], N["h"][s] / 100.0, N["c"][s]; L = t["L"]; n = max(1, int(round(L / 0.5)))
        w = (np.abs(e - t["ecart"]) < 0.3) & (h > 0.35) & (h < 3.2) & (cl != 6); hm = np.zeros(n); np.maximum.at(hm, np.clip((a[w] / L * n).astype(int), 0, n - 1), h[w]); v = hm > 0
        d = np.abs(np.diff(hm[v])); G[i] = genre(t, float(np.median(d)) if len(d) > 1 else 1.0); H[i] = float(np.clip(np.median(hm[v]), 0.5, 2.6))
        q = np.flatnonzero(v); R = [[q[0], q[0]]]
        for k in q[1:]:
            if (k - R[-1][1] - 1) * L / n <= 1.5:
                R[-1][1] = k
            else:
                st["ouvertures"] += bool(t["rue"] and 2.5 <= (k - R[-1][1] - 1) * L / n <= 7); R.append([k, k])
        if (R[0][0]) * L / n <= 1.0: R[0][0] = 0
        if (n - 1 - R[-1][1]) * L / n <= 1.0: R[-1][1] = n - 1
        runs[i] = [(u / n, (v_ + 1) / n) for u, v_ in R if (v_ + 1 - u) * L / n >= 1.0]
    for i in np.flatnonzero(muet):                                        # limite cachée par un arbre : comme les voisines du même côté (rue ou fond)
        w = np.flatnonzero((rue == rue[i]) & ~muet & (np.hypot(*(M - M[i]).T) < 40)); w = w[np.argsort(np.hypot(*(M[w] - M[i]).T))][:8]
        if len(w) >= 3 and vus[w].mean() >= 0.5:
            v = w[vus[w]]; G[i] = np.bincount(G[v]).argmax(); H[i] = float(np.median(H[v])); runs[i] = [(0, 1)]; st["muets_poses"] += 1
    P0, P1, K = [], [], []
    for i, R in runs.items():
        t = T[i]; a, b, n = np.array(t["a"]), np.array(t["b"]), np.array(t["n"]) * (t["ecart"] if vus[i] else 0)
        for u, v in R:
            P0.append(a + (b - a) * u + n); P1.append(a + (b - a) * v + n); K.append(i)
    P0, P1, K = np.array(P0), np.array(P1), np.array(K); avant = np.hypot(*(P1 - P0).T).sum()
    # découpe : un point tous les 10 cm, refusé à moins de 45 cm de l'enrobé ou d'un chemin, dans un bâtiment, ou goudron des deux côtés
    out_p, out_g, out_h = [], [], []; nat = lambda q: np.where(((q >= 0) & (q < 2000)).all(1), sol[np.clip(((2000 - q[:, 1]) // 2).astype(int), 0, 999), np.clip((q[:, 0] // 2).astype(int), 0, 999)], 0)
    for p0, p1, i in zip(P0, P1, K):
        L = float(np.hypot(*(p1 - p0))); n = max(2, int(L / 0.1)); q = p0 + (p1 - p0) * ((np.arange(n) + 0.5) / n)[:, None]; pt = shapely.points(q); ok = np.ones(n, bool)
        ln = LineString([p0, p1])
        for k in arb.query(ln, predicate="dwithin", distance=0.45):
            ok &= shapely.distance(interdit[k], pt) > 0.45
        for k in ab.query(ln, predicate="intersects"):
            ok &= ~shapely.intersects(bat[k], pt)
        nn = np.array([-(p1 - p0)[1], (p1 - p0)[0]]) / (L or 1); ok &= ~((nat(q + nn * 2.2) == 10) & (nat(q - nn * 2.2) == 10))
        f = np.flatnonzero(np.diff(np.r_[False, ok, False].astype(int)))
        for u, v in zip(f[::2], f[1::2]):
            l = (v - u) * L / n
            if l < 0.8:
                continue
            m = max(1, int(np.ceil(l / 6)))
            for z in range(m):
                a = p0 + (p1 - p0) * (u + (v - u) * z / m) / n; b = p0 + (p1 - p0) * (u + (v - u) * (z + 1) / m) / n; out_p += [round(float(c), 2) for c in (*a, *b)]; out_g.append(int(G[i])); out_h.append(round(float(H[i]), 2))
    A = np.array(out_p).reshape(-1, 4); lon = np.hypot(A[:, 2] - A[:, 0], A[:, 3] - A[:, 1])
    st.update(m_avant_decoupe=round(avant), m_poses=round(float(lon.sum())), m_jeu=round(float(sum(np.hypot(p[2] - p[0], p[3] - p[1]) for p in np.array(jeu["clot"]["p"]).reshape(-1, 4)))), genres={li.GENRES[g]: round(float(lon[np.array(out_g) == g].sum())) for g in sorted(set(out_g))})
    json.dump(dict(p=out_p, g=out_g, h=out_h, cote_g=G.tolist(), cote_h=np.round(H, 2).tolist(), st=st), open(f"{OUT}/{bloc}_clot.json", "w")); print(bloc, json.dumps(st, ensure_ascii=False)); del N
