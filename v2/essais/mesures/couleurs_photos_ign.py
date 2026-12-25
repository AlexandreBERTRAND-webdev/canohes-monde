"""Relevé des teintes de façade, étape intermédiaire : la vraie place des photos de l'IGN. À lancer sur GitHub par couleurs_lot.sh, entre couleurs_photos_a.py et couleurs_photos_b.py.
Usage : python couleurs_photos_ign.py <sortie> <calcul de l'étape a, ou dossier> <pano66.parquet> <BD TOPO .gpkg> <part/parts> [calcul déjà fait, dont les photos ne sont pas reprises]
La position publiée avec une photo de la voiture de l'IGN (compte ign_majec, près de la moitié du relevé) date d'environ 2,25 secondes avant la prise de vue : la voiture est déjà 5 à 25 m plus loin selon sa vitesse, donc
devant une autre maison. Mesuré le 25/12/2026 sur 270 photos de 14 suites : le recouvrement des volumes de la BD TOPO et de l'image culmine à 2,2 ou 2,3 s à toutes les vitesses, de 2,5 à 14 m/s.
Et le cap publié n'a pas le même sens partout : d'ordinaire celui de la route, mais décalé d'un quart de tour dans une suite sur cinq (cap de la route + 90 ou - 90). Le milieu du panorama, lui, regarde toujours à gauche
de la route (81 photos de 9 suites essayées dans les quatre sens). Pour chaque suite :
0. sens du cap publié, comparé à la trajectoire, et ramené à celui de la route ;
1. note de recouvrement pour des retards de -0,5 à 4 s, la voiture avancée sur sa propre trajectoire (toutes les photos de la suite, pas seulement celles du relevé) ;
2. retard de la suite : celui qui note le mieux, ramené vers 2,2 s quand la suite a peu de photos parlantes ;
3. position recentrée, puis recalage et note des 81 positions comme à l'étape a.
Sortie : ign_<part>.jsonl, mêmes fiches que cartes_<part>.jsonl, avec la position d'origine (gps) et le retard (s) ; elles remplacent celles de l'étape a."""
import collections, glob, json, math, multiprocessing as mp, os, sys, time
import numpy as np

ICI = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, ICI)
from couleurs_photos_b import telecharge
RETARDS = np.arange(-0.5, 4.01, 0.25)


def avance(T, t, s):
    """Position (est, nord) et cap (degrés) de la voiture s secondes après t sur sa trajectoire T (t, x, y, cap). Au bout de la suite, elle continue tout droit."""
    def ou(u):
        if u <= T[-1, 0] and u >= T[0, 0]:
            return np.array([np.interp(u, T[:, 0], T[:, k]) for k in (1, 2)])
        a, b = (T[max(0, len(T) - 4)], T[-1]) if u > T[-1, 0] else (T[min(3, len(T) - 1)], T[0]); d = (b[1:3] - a[1:3]) / (b[0] - a[0]) if b[0] != a[0] else np.zeros(2); return b[1:3] + d * float(np.clip(u - b[0], -5, 5))

    def cap(u):
        d = ou(u + 1.0) - ou(u - 1.0); return math.degrees(math.atan2(*d)) if np.hypot(*d) > 1.5 else None
    a, b = cap(t), cap(t + s); return ou(t + s), ((b - a + 180) % 360 - 180 if a is not None and b is not None else 0.0)


def quart(T):
    """Tours (0, 90, 180, -90 degrés) entre le cap publié et la marche, sur la trajectoire T (t, x, y, cap)."""
    k = np.nonzero(np.isfinite(T[1:-1, 3]))[0] + 1; d = T[k + 1, 1:3] - T[k - 1, 1:3]; m = np.hypot(*d.T) > 3; d, c = d[m], T[k[m], 3]
    if len(d) < 4:
        return 0.0
    e = np.radians(c - np.degrees(np.arctan2(d[:, 0], d[:, 1]))); return float((round(math.degrees(math.atan2(np.median(np.sin(e)), np.median(np.cos(e)))) / 90) * 90 + 180) % 360 - 180)


def retard(P):
    """Retard d'une suite d'après les notes (photos, retards) : autour de 2,2 s, sauf preuve nette (une suite de dix photos n'en a presque pas)."""
    M = np.asarray(P); M = (M - M.mean(1, keepdims=True)).sum(0) * 15; from scipy.ndimage import gaussian_filter1d
    M = gaussian_filter1d(M, 0.7, mode="nearest") - np.minimum((RETARDS - 2.2) ** 2 / (2 * 0.3 ** 2), 8); k = int(M.argmax()); d = 0.0
    if 0 < k < len(M) - 1:
        a, b, c = M[k - 1:k + 2]; d = (a - c) / (2 * (a - 2 * b + c)) if a - 2 * b + c < -1e-9 else 0.0
    return float(RETARDS[k] + d * 0.25)


def ouvrier(entree, sortie, gpkg):
    import cv2
    from PIL import Image
    from photo_geometrie import Photo
    from photo_recalage import carte, murs, recale, rendu, routes
    cv2.setNumThreads(1)

    def masques(q):
        m = np.asarray(Image.open(f"{q['dos']}/cl/{q['photo']}.png")); return np.isin(m, (1, 2)), np.isin(m, (3, 5, 6, 7))

    def profil(q, T):
        X = [avance(T, q["t0"], s) for s in RETARDS]; o = np.array([x[0] for x in X]); c = (o.min(0) + o.max(0)) / 2; r = 45 + float(np.ptp(o, 0).max()) / 2; B, W = murs(gpkg, *c, r)
        if not W or np.ptp(o, 0).max() < 5:
            return None                                        # à l'arrêt, le retard ne se voit pas
        plein, vide = masques(q); w, h = 160, 160 * q["taille"][1] // q["taille"][0]; plein, vide = (cv2.resize(v.astype(np.uint8), (w, h), interpolation=cv2.INTER_NEAREST) > 0 for v in (plein, vide)); u0 = plein | vide; petit = np.zeros((q["taille"][1], q["taille"][0], 3), np.uint8); p = q["pose"]; d = o[-1] - o[0]; d = d / np.hypot(*d); N = []
        for (e, dc) in X:
            b = 0.0
            for t in (-2, 0, 2):
                for v in {p[2] - 4, p[2], p[2] + 4, 0.0}:
                    m = rendu(Photo(petit, e[0] - d[1] * t, e[1] + d[0] * t, q["zc"] + p[4], q["cap0"] + dc + v, q["genre"], q["champ"], p[3], p[5]), B, W, w, h) > 0; b = max(b, (m & plein).sum() / max(1, ((m & u0) | plein).sum()))
            N.append(b)
        return N
    while (e := entree.get()) is not None:
        genre, q, T, s = e; t = time.time()
        if genre == "profil":
            try:
                sortie.put((q["photo"], profil(q, T)))
            except Exception as x:
                sortie.put((q["photo"], None)); print("profil", type(x).__name__, x, flush=True)
            continue
        R = {k: v for k, v in q.items() if k not in ("dos", "t0", "note", "dcap", "rue", "pose", "zc", "accord", "echec")}
        try:
            o, dc = avance(T, q["t0"], s); plein, vide = masques(q); taille = (q["taille"][1], q["taille"][0]); x, y = map(float, o); B, W = murs(gpkg, x, y, 50)
            if not W:
                raise ValueError("aucun mur")
            C = [(q["cap0"] + c) % 360 for c in ([0.0, dc] if abs(dc) > 5 else [0.0])]; E = [recale(taille, x, y, c, plein, vide, B, W, q["genre"], q["champ"]) for c in C]; k = max(range(len(E)), key=lambda k: E[k][3]); (p, zc, av, ap), cap = E[k], C[k]
            N, K = carte(taille, x, y, cap, plein, vide, B, W, q["genre"], q["champ"], p, zc)
            R.update(gps=[q["x"], q["y"]], retard=round(s, 2), x=round(x, 2), y=round(y, 2), cap0=cap, virage=round(dc, 1), avant=q.get("accord"), pose=[round(float(v), 2) for v in p], zc=round(float(zc), 2), accord=[round(av, 3), round(ap, 3)], note=[[round(float(v), 3) for v in l] for l in N], dcap=[[round(float(v), 1) for v in l] for l in K], rue=[[round(float(v), 1) for v in l] for l in routes(gpkg, x, y, B)])
        except Exception as x:
            R["echec"] = f"{type(x).__name__} {x}"[:120]
        R["s"] = round(time.time() - t, 1); sortie.put((q["photo"], R))
    sortie.put(None)


if __name__ == "__main__":
    import duckdb
    from pyproj import Transformer
    S, run, pano, gpkg = sys.argv[1:5]; k, n = map(int, sys.argv[5].split("/")); os.makedirs(S, exist_ok=True); t0 = time.time(); A = telecharge(run, "travail/a"); G = collections.defaultdict(list); deja = {json.loads(l)["photo"] for i in sys.argv[6:] for f in glob.glob(f"{telecharge(i, 'travail/deja')}/**/ign_*.jsonl", recursive=True) for l in open(f)}
    for f in sorted(glob.glob(f"{A}/**/cartes_*.jsonl", recursive=True)):
        for l in open(f):
            q = json.loads(l)
            if str(q["auteur"]).startswith("ign_majec") and "pose" in q and q["photo"] not in deja:
                q["dos"] = os.path.dirname(f); G[q["suite"]].append(q)
    L = [[] for _ in range(n)]
    for u in sorted(G, key=lambda u: (-len(G[u]), u)):         # une suite reste entière sur une machine
        min(L, key=lambda l: sum(len(G[v]) for v in l)).append(u)
    L = L[k][:int(os.environ.get("MAX", 10 ** 6))]; C = duckdb.connect(); C.execute("SET memory_limit='900MB'; SET threads=2"); X = Transformer.from_crs(4326, 2154, always_xy=True); T = {}; I = {}
    for i, u, t, a, b, c in C.execute(f"SELECT id, suite, epoch(date), lon, lat, cap FROM read_parquet('{pano}') WHERE suite IN (SELECT unnest(?)) ORDER BY 2, 3", [L]).fetchall():
        T.setdefault(u, []).append((t, *X.transform(a, b), np.nan if c is None else c)); I[i] = t
    T = {u: np.array([p for j, p in enumerate(v) if not j or p[0] > v[j - 1][0]]) for u, v in T.items()}; Q = [q for u in L for q in G[u] if q["photo"] in I and u in T]; print(sum(map(len, G.values())), "photos de l'IGN,", len(G), "suites ;", len(Q), "photos et", len(L), "suites pour cette machine", flush=True)
    for q in Q:
        q["t0"] = I[q["photo"]]; q["quart"] = quart(T[q["suite"]]); q["cap0"] = (q["cap0"] - q["quart"]) % 360
        if q["quart"]:                                         # l'étape a cherchait dans le mauvais sens : rien à en garder
            q["pose"] = [0.0] * 6
    c = mp.get_context("spawn"); NW = int(os.environ.get("OUVRIERS", 4))

    def tout(E):
        import threading
        a, b = c.Queue(NW * 2), c.Queue(); W = [c.Process(target=ouvrier, args=(a, b, gpkg)) for _ in range(NW)]; [w.start() for w in W]; threading.Thread(target=lambda: ([a.put(e) for e in E], [a.put(None) for _ in W]), daemon=True).start(); f = m = 0
        while f < NW:
            r = b.get()
            if r is None:
                f += 1; continue
            m += 1; yield r
            if m % 200 == 0:
                print(f"{m}/{len(E)}, {time.time() - t0:.0f} s", flush=True)
        [w.join() for w in W]
    par = {u: [q for q in Q if q["suite"] == u] for u in L}; E = [("profil", q, T[u], 0.0) for u, v in par.items() for q in v[::max(1, math.ceil(len(v) / 40))]]; P = {i: p for i, p in tout(E) if p}; D = {}
    for u, v in par.items():
        M = [P[q["photo"]] for q in v if q["photo"] in P]; D[u] = retard(M) if M else 2.2; print("suite", u[:8], len(v), "photos, cap publié", round(quart(T[u])), "degrés,", len(M), "profils, retard", round(D[u], 2), "s", (np.array(M).mean(0) * 1000).round().astype(int).tolist() if M else "", flush=True)
    with open(f"{S}/ign_{k}.jsonl", "w") as o:
        for _, r in tout([("place", q, T[q["suite"]], D[q["suite"]]) for q in Q]):
            o.write(json.dumps(r, ensure_ascii=False) + "\n"); o.flush()
    print("fini", len(Q), "photos,", round(time.time() - t0), "s")
