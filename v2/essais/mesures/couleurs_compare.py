"""Écart de teinte entre les murs du jeu et les murs vrais (relevé étalonné de departement/couleurs_murs.py), bâtiment par bâtiment et territoire par territoire.
Usage : python couleurs_compare.py <adresse du jeu ou dossier de blocs> <sortie.json> [communs] [--blocs=ix_iy,ix_iy]
Lit les couleurs écrites dans les blocs (couleurs_jeu.mjs), passe chaque mur par la courbe de l'écran et le compare au mur vrai, à clarté égale (a et b ramenés à L = 80).
« hors » : un quart des bâtiments, toujours les mêmes, que l'on peut laisser hors du réglage (HORS=1 dans couleurs_murs.py)."""
import collections, csv, json, os, subprocess, sys, tempfile
import numpy as np

ICI = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [os.path.join(ICI, "..", "..", "departement"), os.path.join(ICI, "..", "..", "generateur")]
import couleurs_murs as C  # noqa: E402

A = [a for a in sys.argv[1:] if a[:2] != "--"]; source, sortie = A[:2]; veut = next((a.split("=", 1)[1].split(",") for a in sys.argv if a.startswith("--blocs=")), None)
E = json.load(open(os.path.join(ICI, "..", "..", "generateur", "donnees66", "palettes_murs.json"), encoding="utf-8"))["ecran"]
X = C.Releve(A[2] if len(A) > 2 else None); X.etalonne(None); B = {r[0]: r for r in X.batiments() if r[9] > 0.2}; F = collections.defaultdict(list)
for k in range(len(X.cle)):
    if int(X.cle[k]) in B and X.poids[k] > 0.05:
        F[f"{int(X.x[k] // 2000)}_{int(X.y[k] // 2000)}"].append(k)
blocs = [b for b in sorted(F) if not veut or b in veut]; print(len(blocs), "blocs,", len(B), "bâtiments vus"); P = collections.defaultdict(list)
for i in range(0, len(blocs), 6):
    lot = blocs[i:i + 6]
    with tempfile.TemporaryDirectory() as d:
        q = subprocess.run(["node", os.path.join(ICI, "couleurs_jeu.mjs"), source, d + "/m.csv", *lot], capture_output=True, text=True)
        if not os.path.exists(d + "/m.csv"):
            print(q.stderr[-500:]); continue
        M = np.array([[float(v) for v in l] for l in list(csv.reader(open(d + "/m.csv"), delimiter=";"))[1:] if l] or np.zeros((0, 10)))
    if not len(M):
        continue
    from scipy.spatial import cKDTree
    T = cKDTree(M[:, :2])
    for b in lot:
        for k in F[b]:
            # le mur du jeu : même orientation, même plan. Relevé calé sur les limites entre maisons : la façade est connue par son point ; relevé d'avant : par le centre du bâtiment, d'où une fenêtre à la taille de la maison
            c = np.radians(X.cap[k]); n = np.array([np.sin(c), np.cos(c)]); g = 0 if X.point[k] else np.sqrt(np.clip(X.aire[k], 30, 900)); q = [j for j in T.query_ball_point((X.x[k], X.y[k]), 5.5 + 0.9 * g) if abs((M[j, 3] - X.cap[k] + 180) % 360 - 180) < 32]; e = M[q][:, :2] - (X.x[k], X.y[k]) if q else np.zeros((0, 2)); av, co = e @ n, abs(e @ np.array([n[1], -n[0]]))
            v = [j for j, u, w in zip(q, av, co) if (abs(u) < 1.6 if X.point[k] else 0.15 * g < u < 0.8 * g + 2 and w < 0.3 * g)]     # pas la maison d'en face ni celle d'à côté
            if v:
                S = collections.Counter()
                for j in v:
                    S[tuple(M[j, 4:7])] += M[j, 9]
                P[int(X.cle[k])].append((S.most_common(1)[0][0], sum(S.values())))
R = []
for cle, L in P.items():
    r = B[cle]; g = C.ab80(C.srgb2lab(np.array(max(L, key=lambda q: q[1])[0]) / 255)); e = np.array([E["a0"] + E["ka"] * g[0], E["b0"] + E["kb"] * g[1]]); v = C.vraisemblable(C.teinte(np.array([r[6], r[7]])), r[13])[1:]; R.append(dict(cle=str(cle), x=round(float(r[1])), y=round(float(r[2])), territoire=r[3], classe=r[4], matiere=r[5], hors=C.hors(cle), jeu=[round(float(q), 1) for q in e], vrai=[round(float(q), 1) for q in v], ecart=round(float(np.hypot(*(e - v))), 1), clarte=[round(float(C.srgb2lab(np.array(max(L, key=lambda q: q[1])[0]) / 255)[0]), 1), round(float(r[8]), 1)]))
S = {}; br = C.bruit(X)
def eventail(L):
    """Écart moyen, rang par rang, entre les teintes du jeu et les teintes vraies d'un territoire (bruit de lecture ôté) : dit si le jeu a la bonne part de murs pâles et de murs colorés."""
    if len(L) < 15:
        return None
    G, V = (np.array([r[k] for r in L]) for k in ("jeu", "vrai")); return round(float(np.mean([np.mean(abs(np.sort(G[:, j]) - np.sort(C._debruit(V[:, j], br[j])))) for j in (0, 1)])), 1)
def quartiers(L, maille=250):
    """Écart entre la teinte moyenne du jeu et la teinte vraie moyenne d'un quartier (6 bâtiments au moins) : ce que l'on voit d'une rue, sans l'erreur sur chaque maison."""
    Q = collections.defaultdict(list)
    for r in L:
        Q[r["x"] // maille, r["y"] // maille].append(np.subtract(r["jeu"], r["vrai"]))
    E = [np.hypot(*np.mean(q, 0)) for q in Q.values() if len(q) >= 6]; return [len(E), round(float(np.median(E)), 1)] if len(E) > 2 else None
def clarte(L):
    """[écart médian de clarté entre le jeu et le mur vrai, une fois ôté l'écart moyen ; corrélation] : dit si les maisons claires sont claires et les sombres, sombres."""
    if len(L) < 15:
        return None
    a = np.array([r["clarte"] for r in L]); d = a[:, 0] - a[:, 1]; return [round(float(np.median(d)), 1), round(float(np.median(abs(d - np.median(d)))), 1), round(float(np.corrcoef(a.T)[0, 1]), 2)]
for t in list(C.TERRITOIRES) + ["tout"]:
    L = [r for r in R if t in ("tout", r["territoire"])]; m = lambda q, f: round(float(np.median([f(r) for r in q])), 1) if q else None; H = [r for r in L if r["hors"]]
    S[t] = dict(batiments=len(L), ecart=m(L, lambda r: r["ecart"]), hors=len(H), ecart_hors=m(H, lambda r: r["ecart"]), eventail=eventail(L), eventail_hors=eventail(H), quartiers=quartiers(L), quartiers_hors=quartiers(H), clarte=clarte(L), clarte_hors=clarte(H), jeu_ab=[m(L, lambda r: r["jeu"][j]) for j in (0, 1)], vrai_ab=[m(L, lambda r: r["vrai"][j]) for j in (0, 1)]); print(t, json.dumps(S[t]))
json.dump(dict(resume=S, batiments=R), open(sortie, "w"), ensure_ascii=False)
