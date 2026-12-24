"""Essai : dater chaque bâtiment avec les photos aériennes historiques de l'IGN (1950-1965, 1965-1980, 2000-2005), gratuites et sur tout le département.
Usage (machine GitHub) : pip install pandas scikit-learn && python v2/essais/mesures/ages_photos.py communs sortie ix_iy ...
Pour chaque époque, un modèle dit si un bâtiment d'aujourd'hui était déjà là. Il apprend sur les bâtiments datés par les fichiers fonciers et se vérifie par carrés de 200 m jamais vus.
Puis : époque retrouvée quand la date manque (contre la règle du jeu), et vieilles maisons que leur date fait passer pour modernes.
Sorties : ages.json, ages_<bloc>.csv, planche_ages.jpg (cas douteux)."""
import io, json, os, sys, time, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor
import numpy as np, pandas as pd, shapely
from PIL import Image, ImageDraw
from scipy import ndimage as ndi
from scipy.spatial import cKDTree
from shapely.geometry import shape
from shapely.strtree import STRtree
from skimage.feature import hog
from sklearn.ensemble import ExtraTreesClassifier, RandomForestClassifier
from sklearn.model_selection import GroupKFold

RAC = os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
sys.path.insert(0, RAC)
SORTIE, BLOCS = sys.argv[2], sys.argv[3:]
os.makedirs(SORTIE, exist_ok=True)
os.environ["DONNEES"] = os.path.join(os.environ.get("RUNNER_TEMP", "/tmp"), "bt")
os.makedirs(os.environ["DONNEES"], exist_ok=True)
import fetch  # noqa: E402
Image.MAX_IMAGE_PIXELS = None
ERES = {"p50": ("ORTHOIMAGERY.ORTHOPHOTOS.1950-1965", 1949, 1966), "p65": ("ORTHOIMAGERY.ORTHOPHOTOS.1965-1980", 1965, 1981), "p00": ("ORTHOIMAGERY.ORTHOPHOTOS2000-2005", 1999, 2007)}
M, PX = 150, 0.5
EP = lambda a: "ancien" if a < 1949 else "moderne" if a < 1990 else "recent" if a < 2012 else "contemporain"


def tuile(a):
    couche, x0, y0, n = a
    p = dict(SERVICE="WMS", VERSION="1.3.0", REQUEST="GetMap", LAYERS=couche, STYLES="", CRS="EPSG:2154", BBOX=f"{x0},{y0},{x0 + n * PX},{y0 + n * PX}", WIDTH=n, HEIGHT=n, FORMAT="image/png")
    for k in range(6):
        try:
            return np.asarray(Image.open(io.BytesIO(urllib.request.urlopen("https://data.geopf.fr/wms-r?" + urllib.parse.urlencode(p), timeout=120).read())).convert("L"))
        except Exception as e:
            print("nouvel essai", couche, e, flush=True); time.sleep(4 * 2 ** k)
    raise RuntimeError(couche)


def photo(couche, X0, Y0, cote):
    n, t = int(cote / PX), 1150
    A = np.zeros((n, n), np.uint8)
    J = [(i, j) for i in range(0, n, t) for j in range(0, n, t)]
    with ThreadPoolExecutor(3) as p:
        for (i, j), im in zip(J, p.map(tuile, [(couche, X0 + i * PX, Y0 + j * PX, t) for i, j in J])):
            A[n - j - t:n - j, i:i + t] = im
    return A


def direction(g):
    r = np.asarray(g.minimum_rotated_rectangle.exterior.coords)
    d = r[1:3] - r[0:2]
    k = int(np.argmax(np.hypot(*d.T)))
    return np.arctan2(d[k, 1], d[k, 0])


def traits(A, L, X0, Y1):
    """Traits d'image de chaque bâtiment : imagette de 32 m dans l'axe des murs, contraste avec le tour, arêtes le long du contour."""
    F = A.astype(np.float32)
    mo = ndi.uniform_filter(F, 160); et = np.sqrt(np.maximum(ndi.uniform_filter(F * F, 160) - mo * mo, 16))
    N = (F - mo) / et
    G = ndi.gaussian_filter(N, 1.0)
    gx, gy = ndi.sobel(G, 1), -ndi.sobel(G, 0)
    mag = np.hypot(gx, gy)
    mm = ndi.uniform_filter(mag, 120)
    dens = ndi.uniform_filter((mag > 2.2).astype(np.float32), 100)
    u, v = np.meshgrid((np.arange(32) - 15.5), (np.arange(32) - 15.5))
    dec = [(a, b) for a in (-3, -1.5, 0, 1.5, 3) for b in (-3, -1.5, 0, 1.5, 3)]
    R = []
    for b in L:
        g, a = b["g"], b["ang"]
        ca, sa = np.cos(a), np.sin(a)
        pix = lambda x, y: [(Y1 - y) / PX - 0.5, (x - X0) / PX - 0.5]
        I = ndi.map_coordinates(N, pix(b["x"] + u * ca - v * sa, b["y"] + u * sa + v * ca), order=1, mode="nearest")
        h = hog(I, orientations=8, pixels_per_cell=(8, 8), cells_per_block=(2, 2), feature_vector=True)
        s = np.arange(0.5, g.exterior.length, 1.0)
        P = shapely.get_coordinates(shapely.line_interpolate_point(g.exterior, s)); Q = shapely.get_coordinates(shapely.line_interpolate_point(g.exterior, s + 0.3))
        t = Q - P; t /= np.maximum(np.hypot(*t.T), 1e-6)[:, None]; n = np.column_stack([t[:, 1], -t[:, 0]])
        meil = [-9, 0, 0, 0]
        for dx, dy in dec:                                    # la photo ancienne est calée à quelques mètres près
            q = P + [dx, dy]
            r = pix(q[:, 0], q[:, 1])
            e = np.abs(ndi.map_coordinates(gx, r, order=1, mode="nearest") * n[:, 0] + ndi.map_coordinates(gy, r, order=1, mode="nearest") * n[:, 1])
            tot = ndi.map_coordinates(mag, r, order=1, mode="nearest")
            k = float(e.mean() / (mm[int(np.clip(r[0][0], 0, len(mm) - 1)), int(np.clip(r[1][0], 0, len(mm) - 1))] + 0.3))
            if k > meil[0]:
                de = ndi.map_coordinates(N, pix(*(q - n * 2.0).T), order=1, mode="nearest"); ho = ndi.map_coordinates(N, pix(*(q + n * 2.0).T), order=1, mode="nearest")
                meil = [k, float(e.sum() / (tot.sum() + 1e-6)), float(de.mean() - ho.mean()), float(de.std())]
        r, c = (int(np.clip(z, 0, len(N) - 1)) for z in pix(b["x"], b["y"]))
        R.append(np.r_[h, meil, I.mean(), I.std(), I[10:22, 10:22].mean(), I[10:22, 10:22].std(), (I > 1).mean(), (I < -1.2).mean(), dens[r, c], et[r, c]])
    return np.array(R, np.float32)


tous, X, IM = [], {k: [] for k in ERES}, {}
for bloc in BLOCS:
    ix, iy = map(int, bloc.split("_"))
    X0, Y0 = ix * 2000 - M, iy * 2000 - M
    L = []
    for o in fetch.wfs("BDTOPO_V3:batiment", bbox=[X0, Y0, X0 + 2300, Y0 + 2300], name="b_" + bloc):
        p, g = o["properties"], shapely.force_2d(shape(o["geometry"]))
        g = max(getattr(g, "geoms", [g]), key=lambda q: q.area)
        c = g.centroid
        if g.area < 25 or not (X0 + 20 < c.x < X0 + 2280 and Y0 + 20 < c.y < Y0 + 2280):
            continue
        a = str(p.get("date_d_apparition") or "")[:4]
        L.append(dict(bloc=bloc, cleabs=p["cleabs"], x=c.x, y=c.y, aire=g.area, h=float(p.get("hauteur") or 0), usage=p.get("usage_1"), a=int(a) if a.isdigit() and 1000 < int(a) < 2100 else np.nan, g=g, ang=direction(g)))
    G = [b["g"] for b in L]
    tr = STRtree(G)
    for i, b in enumerate(L):
        v = [G[j] for j in tr.query(b["g"].buffer(0.4)) if j != i]
        b["mitoyen"] = shapely.intersection(b["g"].boundary, shapely.union_all(v).buffer(0.4)).length / b["g"].length if v else 0
        b["dedans"] = ix * 2000 <= b["x"] < ix * 2000 + 2000 and iy * 2000 <= b["y"] < iy * 2000 + 2000
    for k, (couche, _, _) in ERES.items():
        A = photo(couche, X0, Y0, 2300)
        IM[bloc, k] = A
        X[k].append(traits(A, L, X0, Y0 + 2300))
        print(bloc, k, "noir ou blanc :", round(float(((A < 3) | (A > 252)).mean()), 3), flush=True)
    tous += L
T = pd.DataFrame([{k: v for k, v in b.items() if k not in ("g", "ang")} for b in tous])
P, a = T[["x", "y"]].to_numpy(), T.a.to_numpy()
date = ~np.isnan(a)
carre = (P[:, 0] // 200).astype(int) * 100000 + (P[:, 1] // 200).astype(int)
K = np.flatnonzero(date & (T.aire > 40))
arbre = cKDTree(P[K])
jeu, vx, coeur = [], [], np.zeros(len(T))
for i in range(len(T)):
    d, j = arbre.query(P[i], k=11)
    m = K[j] != i
    d, y = d[m][:10], a[K[j[m][:10]]]
    pr = y[d < 45]
    jeu.append(np.median(pr) if len(pr) >= 2 else 1900 if T.mitoyen[i] > 0.35 and T.aire[i] < 300 else 1975)
    w = 1 / (d + 5)
    coeur[i] = (w * (y < 1949)).sum() / w.sum()
    vx.append([*y[:4], np.median(y), coeur[i], (w * (y >= 1990)).sum() / w.sum(), d[0], np.std(y)])
E, J = np.array([EP(v) if v == v else "" for v in a]), np.array([EP(v) for v in jeu])
RES = dict(n=len(T), dates=int(date.sum()), blocs=BLOCS, presence={})
SIM = {}
for k, (couche, vieux, neuf) in ERES.items():
    Xk = np.vstack(X[k])
    y = np.where(a < vieux, 1, np.where(a >= neuf, 0, -1))
    trouble = (y == 0) & (coeur > 0.5) if k == "p50" else np.zeros(len(T), bool)      # daté récent au milieu de maisons anciennes : c'est justement la question
    S = np.flatnonzero((y >= 0) & ~trouble)
    p = np.full(len(T), np.nan)
    for tr_, te in GroupKFold(5).split(S, groups=carre[S]):
        c = ExtraTreesClassifier(500, min_samples_leaf=2, max_features=0.15, n_jobs=-1, class_weight="balanced", random_state=1).fit(Xk[S[tr_]], y[S[tr_]])
        p[S[te]] = c.predict_proba(Xk[S[te]])[:, 1]
    c = ExtraTreesClassifier(500, min_samples_leaf=2, max_features=0.15, n_jobs=-1, class_weight="balanced", random_state=1).fit(Xk[S], y[S])
    r = np.isnan(p)
    p[r] = c.predict_proba(Xk[r])[:, 1]
    T[k] = SIM[k] = p
    d = (p > 0.5).astype(int)
    q = {b: round(float((d[s] == y[s]).mean()), 3) for b in BLOCS if len(s := S[(T.bloc.to_numpy()[S] == b)])}
    RES["presence"][k] = dict(n=len(S), justes=round(float((d[S] == y[S]).mean()), 3), justes_vieux=round(float((d[S][y[S] == 1] == 1).mean()), 3), justes_neufs=round(float((d[S][y[S] == 0] == 0).mean()), 3), justes_sur_40m2=round(float((d[S] == y[S])[T.aire.to_numpy()[S] > 40].mean()), 3), par_bloc=q)
    print(k, RES["presence"][k], flush=True)
# époque : règle du jeu, photos seules, photos + voisins + forme
seul = np.where(T.p50 > 0.5, "ancien", np.where(T.p65 > 0.5, "moderne", np.where(T.p00 > 0.5, "recent", "contemporain")))
seul = np.where((T.p50 > 0.5) & (coeur < 0.25) & (T.mitoyen < 0.6), "moderne", seul)            # déjà là en 1950-1965 mais hors du vieux village : villa d'après-guerre
C = np.column_stack([np.array(vx), T.p50, T.p65, T.p00, T.aire, T.h, T.mitoyen])
res = T.usage.eq("Résidentiel").to_numpy() & (T.aire > 40).to_numpy() & T.dedans.to_numpy()
S = np.flatnonzero(date & res)
propre = ~((a >= 1966) & (T.p50 > 0.6) & (coeur > 0.5))
mod = np.empty(len(T), object)
for tr_, te in GroupKFold(5).split(S, groups=carre[S]):
    c = RandomForestClassifier(400, min_samples_leaf=3, n_jobs=-1, random_state=1, class_weight="balanced_subsample").fit(C[S[tr_]], E[S[tr_]])
    mod[S[te]] = c.predict(C[S[te]])
j = lambda q, s: round(float((q[s] == E[s]).mean()), 3)
va = lambda q, s: round(float(((q[s] == "ancien") == (E[s] == "ancien")).mean()), 3)
Sp = S[propre[S]]
RES["epoque_sans_date"] = {n: dict(quatre_epoques=dict(jeu=j(J, s), photos=j(seul, s), modele=j(mod, s)), ancien_ou_non=dict(jeu=va(J, s), photos=va(seul, s), modele=va(mod, s)), n=len(s)) for n, s in (("tous", S), ("sans les dates de rénovation", Sp))}
RES["epoque_par_bloc"] = {b: dict(n=len(s), jeu=j(J, s), photos=j(seul, s), modele=j(mod, s)) for b in BLOCS if len(s := Sp[T.bloc.to_numpy()[Sp] == b])}
# vieilles maisons que leur date fait passer pour modernes ou récentes
f = res & date & (a >= 1949)
faux = f & (a >= 1966) & (T.p50 > 0.6) & (coeur > 0.5)
RES["dates_de_renovation"] = {b: dict(residentiels=int((res & (T.bloc == b)).sum()), dates_apres_1949=int((f & (T.bloc == b)).sum()), deja_la_en_1950=int((faux & (T.bloc == b)).sum()), sur_vieux_coeur=int((res & date & (coeur > 0.5) & (T.bloc == b)).sum())) for b in BLOCS}
sans = ~date & (T.aire > 40).to_numpy() & T.dedans.to_numpy()
RES["sans_date"] = {b: dict(n=int((sans & (T.bloc == b)).sum()), autre_epoque_que_le_jeu=round(float((J != seul)[sans & (T.bloc == b).to_numpy()].mean()), 3), jeu=pd.Series(J[sans & (T.bloc == b).to_numpy()]).value_counts().to_dict(), photos=pd.Series(seul[sans & (T.bloc == b).to_numpy()]).value_counts().to_dict()) for b in BLOCS}
T["coeur"], T["ep_jeu"], T["ep_photos"], T["renove"] = coeur, J, seul, faux
for b in BLOCS:
    T[(T.bloc == b) & T.dedans].round(3).to_csv(os.path.join(SORTIE, f"ages_{b}.csv"), index=False)
print(json.dumps(RES, ensure_ascii=False, indent=1))
json.dump(RES, open(os.path.join(SORTIE, "ages.json"), "w"), ensure_ascii=False, indent=1)
# planche : 24 bâtiments datés après 1966 que la photo de 1950-1965 montre déjà
pl = Image.new("L", (8 * 160, 3 * 190))
for k, i in enumerate(np.random.default_rng(3).permutation(np.flatnonzero(faux))[:24]):
    b = tous[i]
    ix, iy = map(int, b["bloc"].split("_"))
    c, r = (b["x"] - ix * 2000 + M) / PX, (iy * 2000 + 2000 + M - b["y"]) / PX
    im = Image.fromarray(IM[b["bloc"], "p50"]).crop((int(c) - 40, int(r) - 40, int(c) + 40, int(r) + 40)).resize((156, 156), Image.BICUBIC)
    ImageDraw.Draw(im).polygon([((x - b["x"]) / PX * 1.95 + 78, -(y - b["y"]) / PX * 1.95 + 78) for x, y in b["g"].exterior.coords], outline=255)
    pl.paste(im, (k % 8 * 160, k // 8 * 190)); ImageDraw.Draw(pl).text((k % 8 * 160 + 4, k // 8 * 190 + 160), f"{b['bloc']} {b['a']:.0f}", fill=255)
pl.save(os.path.join(SORTIE, "planche_ages.jpg"), quality=88)
