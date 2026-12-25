"""Quelle part des rues habitées et des bâtiments du 66 a une photo de rue Panoramax ? Compté sur le catalogue, sans télécharger d'image.
Usage : python panoramax_couverture.py <sortie> [dossier de travail]   (besoin de duckdb, pyogrio et de la commande 7z ; environ 5 Go de mémoire : à lancer sur GitHub)
  gh workflow run blocs.yml --ref <branche> -f blocs=343_3086 -f paquets=1 -f commande='pip install -q duckdb pyogrio && python v2/essais/mesures/panoramax_couverture.py sortie'
Méthode
- photos : panoramax_extrait.py ; bâtiments, rues et communes : BD TOPO du département (fichier officiel) ;
- chaque photo lance un rayon tous les 3 degrés dans son champ (cap, angle ; panorama : tour complet) jusqu'à 25 m ; le premier bâtiment touché est « vu » (deux rayons au moins) ;
  il est « vu de face » si deux points touchés de suite dessinent un mur à moins de 60 degrés de la perpendiculaire au regard ;
- rue habitée : portion de route (un point tous les 10 m) à moins de 30 m d'un bâtiment d'habitation ; couverte si une photo a été prise à moins de 15 m.
Sorties : communes.csv (une ligne par commune), resume.json, vues.parquet (les 4 meilleures photos de chaque bâtiment vu), carte.png."""
import json, os, subprocess, sys, time
import numpy as np
import duckdb, pyogrio, shapely
from pyproj import Transformer
from rasterio import features
from rasterio.transform import from_origin
from scipy.spatial import cKDTree

S = os.path.abspath(sys.argv[1]); W = os.path.abspath(sys.argv[2] if len(sys.argv) > 2 else "travail"); ICI = os.path.dirname(os.path.abspath(__file__))
os.makedirs(S, exist_ok=True); os.makedirs(W, exist_ok=True)
T0 = time.time(); dit = lambda *a: print(f"[{time.time() - T0:5.0f} s]", *a, flush=True)
BDT = "BDTOPO_3-5_TOUSTHEMES_GPKG_LAMB93_D066_2026-09-15"
PORTEE, PAS_RAYON = 25.0, 3.0
# champ horizontal supposé quand le catalogue ne le donne pas (degrés) ; HERO5 : 92 est la valeur que le catalogue donne pour les autres photos du même appareil
ANGLES = {"HERO5 Black": 92, "FDR-X3000": 92, None: 75}

P = os.path.join(W, "pano66.parquet")
if not os.path.exists(P):
    subprocess.run([sys.executable, os.path.join(ICI, "panoramax_extrait.py"), P], check=True)
if not any(f.endswith(".gpkg") for _, _, L in os.walk(W) for f in L):
    subprocess.run(["curl", "-sfSL", "--retry", "4", "-A", "mesure-batiments/1.0", "-o", os.path.join(W, "b.7z"), f"https://data.geopf.fr/telechargement/download/BDTOPO/{BDT}/{BDT}.7z"], check=True)
    subprocess.run(["7z", "e", "-y", f"-o{W}", os.path.join(W, "b.7z"), "*.gpkg", "-r"], check=True, stdout=subprocess.DEVNULL); os.remove(os.path.join(W, "b.7z"))
G = next(os.path.join(d, f) for d, _, L in os.walk(W) for f in L if f.endswith(".gpkg"))
dit("données prêtes", os.path.getsize(G) // 10**6, "Mo")


def couche(nom, cols):
    m, _, g, v = pyogrio.raw.read(G, layer=nom, columns=cols)
    v = dict(zip(list(m["fields"]), v))
    return shapely.force_2d(shapely.from_wkb(g)), v


dep = shapely.geometry.shape(json.load(open(os.path.join(ICI, "..", "..", "..", "dept", "departement66.geojson")))["geometry"]); shapely.prepare(dep)
gc, vc = couche("commune", ["code_insee", "nom_officiel", "population"])
q = np.array([str(c).startswith("66") for c in vc["code_insee"]]); gc = gc[q]; vc = {k: v[q] for k, v in vc.items()}
TC = shapely.STRtree(gc)


def commune(X, Y):
    r = np.full(len(X), -1, np.int32); i, j = TC.query(shapely.points(X, Y), predicate="intersects"); r[i] = j
    return r


gb, vb = couche("batiment", ["cleabs", "usage_1", "construction_legere", "hauteur", "nombre_d_etages", "date_d_apparition", "etat_de_l_objet"])
garde = (shapely.area(gb) >= 25) & ~np.array([str(v) in ("True", "1", "true") for v in vb["construction_legere"]]) & np.array([v == "En service" for v in vb["etat_de_l_objet"]])
gb = gb[garde]; vb = {k: v[garde] for k, v in vb.items()}
cb = shapely.centroid(gb); bx, by = shapely.get_x(cb), shapely.get_y(cb); com_b = commune(bx, by)
q = com_b >= 0; gb, bx, by, com_b = gb[q], bx[q], by[q], com_b[q]; vb = {k: v[q] for k, v in vb.items()}
hab = np.array([u == "Résidentiel" for u in vb["usage_1"]])
dit("communes", len(gc), "bâtiments en dur de 25 m2 et plus", len(gb), "dont habitations", int(hab.sum()))

d = duckdb.connect().execute(f"SELECT id, lon, lat, cap, year(date) an, licence, angle, appareil, auteur, gps FROM read_parquet('{P}')").fetchnumpy()
px, py = Transformer.from_crs(4326, 2154, always_xy=True).transform(np.asarray(d["lon"], float), np.asarray(d["lat"], float))
vide = lambda a: np.ma.getmaskarray(a) if np.ma.isMaskedArray(a) else np.array([v is None or v != v for v in a])
cap = np.where(vide(d["cap"]), np.nan, np.asarray(np.ma.filled(d["cap"], 0), float)); ang = np.where(vide(d["angle"]), 0, np.asarray(np.ma.filled(d["angle"], 0), float))
app = [v if isinstance(v, str) else None for v in (np.ma.filled(d["appareil"].astype(object), None).tolist() if not np.ma.isMaskedArray(d["appareil"]) else [None if m else v for v, m in zip(d["appareil"].data, np.ma.getmaskarray(d["appareil"]))])]
manque = ang == 0; ang[manque] = [ANGLES.get(a, 65) for a, m in zip(app, manque) if m]
dit("champs supposés faute de mieux :", int(manque.sum()), "photos ;", {str(a): int(n) for a, n in zip(*np.unique(ang, return_counts=True))})
an, lic, ids, aut = (np.asarray(d[k]) for k in ("an", "licence", "id", "auteur"))
com_p = commune(px, py); pano = ang == 360; oriente = pano | np.isfinite(cap)
dit("photos dans le 66 :", int((com_p >= 0).sum()), "sans cap ni panorama :", int((~oriente & (com_p >= 0)).sum()))

# ---------- bâtiments vus ----------
vus = np.zeros(len(gb), bool); face = np.zeros(len(gb), bool); face_an = np.zeros(len(gb), int); dedans = 0; LV = []
TB = shapely.STRtree(gb)
cles = {}
for i in np.nonzero(oriente & (com_p >= 0))[0]:
    cles.setdefault((int(px[i] // 2000), int(py[i] // 2000)), []).append(i)
RES = 0.5
for (ix, iy), I in cles.items():
    I = np.array(I); x0, y1 = ix * 2000 - 30, iy * 2000 + 2030; n = int(2060 / RES)
    k = TB.query(shapely.box(x0, y1 - 2060, x0 + 2060, y1))
    if not len(k):
        continue
    lab = features.rasterize(((gb[j], int(j) + 1) for j in k), out_shape=(n, n), transform=from_origin(x0, y1, RES, RES), fill=0, dtype="int32")
    N = int(360 / PAS_RAYON); base = np.arange(N) * PAS_RAYON
    for bloc in np.array_split(I, max(1, len(I) // 2000)):
        c0 = np.where(pano[bloc] & ~np.isfinite(cap[bloc]), 0, cap[bloc])
        A = c0[:, None] + (base[None] - 180); ok = np.abs(base - 180)[None] <= ang[bloc][:, None] / 2 + 1e-6
        ca, sa = np.sin(np.radians(A)), np.cos(np.radians(A))                 # cap géographique : 0 = nord, sens des aiguilles
        t = np.arange(0.5, PORTEE, RES)[None, None]
        c = ((px[bloc][:, None, None] + ca[..., None] * t - x0) / RES).astype(np.int32); r = ((y1 - py[bloc][:, None, None] - sa[..., None] * t) / RES).astype(np.int32)
        L = lab[np.clip(r, 0, n - 1), np.clip(c, 0, n - 1)]
        touche = L > 0; k1 = touche.argmax(2); any_ = touche.any(2) & ok
        interne = lab[np.clip(((y1 - py[bloc]) / RES).astype(int), 0, n - 1), np.clip(((px[bloc] - x0) / RES).astype(int), 0, n - 1)] > 0
        dedans += int(interne.sum()); any_[interne] = False                   # photo posée dans un bâtiment par l'erreur du GPS : écartée
        dist = np.where(any_, t[0, 0][k1], np.nan); bat = np.where(any_, np.take_along_axis(L, k1[..., None], 2)[..., 0] - 1, -1)
        hx, hy = px[bloc][:, None] + ca * dist, py[bloc][:, None] + sa * dist
        # incidence : mur dessiné par deux points touchés à deux rayons d'écart sur le même bâtiment
        b2 = np.roll(bat, -2, 1); mx, my = np.roll(hx, -2, 1) - hx, np.roll(hy, -2, 1) - hy; l = np.hypot(mx, my); am = np.roll(A, -1, 1)
        with np.errstate(invalid="ignore", divide="ignore"):
            inc = np.degrees(np.arccos(np.clip(np.abs(-my * np.sin(np.radians(am)) + mx * np.cos(np.radians(am))) / l, 0, 1)))
        bon = (bat >= 0) & (b2 == bat) & (l > 0.2); inc = np.where(bon, inc, 90)
        for m in range(len(bloc)):
            q = bat[m] >= 0
            if not q.any():
                continue
            u, nb = np.unique(bat[m][q], return_counts=True)
            for j, c_ in zip(u, nb):
                if c_ < 2:
                    continue
                vus[j] = True; s = bat[m] == j; f = s & (inc[m] < 60)
                if f.sum() >= 2:
                    face[j] = True; face_an[j] = max(face_an[j], int(an[bloc[m]]))
                    LV.append((j, bloc[m], float(np.nanmedian(dist[m][f])), float(np.median(A[m][f]) - c0[m]), int(f.sum()) * PAS_RAYON, float(np.median(inc[m][f]))))
dit("photos posées dans un bâtiment (GPS) :", dedans, "; bâtiments vus", int(vus.sum()), "vus de face", int(face.sum()))

# ---------- rues habitées ----------
gr, vr = couche("troncon_de_route", ["nature", "position_par_rapport_au_sol", "importance"])
q = np.isin(vr["nature"].astype(str), ["Route à 1 chaussée", "Route à 2 chaussées", "Rond-point"]); gr = shapely.line_merge(gr[q])
nr = np.maximum(1, np.round(shapely.length(gr) / 10)).astype(int); w = shapely.length(gr) / nr
k = np.repeat(np.arange(len(gr)), nr); u = np.concatenate([np.arange(n) for n in nr]); R = shapely.line_interpolate_point(gr[k], (u + 0.5) * w[k]); lr = w[k]
rx, ry = shapely.get_x(R), shapely.get_y(R); com_r = commune(rx, ry); q = com_r >= 0; R, rx, ry, lr, com_r = R[q], rx[q], ry[q], lr[q], com_r[q]
TH = shapely.STRtree(gb[hab]); i, _ = TH.query(R, predicate="dwithin", distance=30.0); habr = np.zeros(len(R), bool); habr[i] = True
dr, _ = cKDTree(np.column_stack([px, py])).query(np.column_stack([rx, ry]), distance_upper_bound=15); prise = np.isfinite(dr)
dp, _ = cKDTree(np.column_stack([px, py])[pano]).query(np.column_stack([rx, ry]), distance_upper_bound=15); prise360 = np.isfinite(dp)
dit("rues :", int(lr.sum() / 1000), "km dont habitées", int(lr[habr].sum() / 1000), "km")

# ---------- sorties ----------
nc = len(gc); par = lambda c, p=None: np.bincount(c, weights=p, minlength=nc)
pp = com_p >= 0
T = dict(insee=vc["code_insee"], nom=vc["nom_officiel"], population=vc["population"], photos=par(com_p[pp]).astype(int), panoramas=par(com_p[pp & pano]).astype(int),
         photos_2021_2022=par(com_p[pp & (an >= 2021) & (an <= 2022)]).astype(int), photos_2023_et_apres=par(com_p[pp & (an >= 2023)]).astype(int), derniere_annee=[int(an[com_p == c].max()) if (com_p == c).any() else 0 for c in range(nc)],
         rues_habitees_km=np.round(par(com_r[habr], lr[habr]) / 1000, 1), rues_habitees_photo_km=np.round(par(com_r[habr & prise], lr[habr & prise]) / 1000, 2), rues_habitees_360_km=np.round(par(com_r[habr & prise360], lr[habr & prise360]) / 1000, 2),
         batiments=par(com_b).astype(int), vus=par(com_b[vus]).astype(int), vus_de_face=par(com_b[face]).astype(int), habitations=par(com_b[hab]).astype(int), habitations_de_face=par(com_b[hab & face]).astype(int))
import csv
with open(os.path.join(S, "communes.csv"), "w", newline="") as f:
    e = csv.writer(f, delimiter=";"); e.writerow(T)
    for r in sorted(zip(*T.values()), key=lambda r: -r[3]):
        e.writerow(r)
A = lambda c: {str(k): int(v) for k, v in zip(*np.unique(c, return_counts=True))}
R_ = dict(communes=nc, communes_avec_photo=int((T["photos"] > 0).sum()), communes_20pct_batiments_de_face=int((T["vus_de_face"] >= 0.2 * T["batiments"]).sum()), communes_50pct_batiments_de_face=int((T["vus_de_face"] >= 0.5 * T["batiments"]).sum()),
          photos=int(pp.sum()), panoramas=int((pp & pano).sum()), par_annee=A(an[pp]), par_licence=A(lic[pp].astype(str)), par_auteur=dict(sorted(A(aut[pp].astype(str)).items(), key=lambda v: -v[1])[:6]),
          rues_habitees_km=float(T["rues_habitees_km"].sum()), rues_habitees_avec_photo_km=float(T["rues_habitees_photo_km"].sum()), rues_habitees_avec_360_km=float(T["rues_habitees_360_km"].sum()),
          batiments=len(gb), vus=int(vus.sum()), vus_de_face=int(face.sum()), habitations=int(hab.sum()), habitations_de_face=int((hab & face).sum()), vus_de_face_photo_2023_ou_apres=int((face & (face_an >= 2023)).sum()), photos_dans_un_batiment=dedans)
json.dump(R_, open(os.path.join(S, "resume.json"), "w"), ensure_ascii=False, indent=1); print(json.dumps(R_, ensure_ascii=False, indent=1))
LV.sort(key=lambda v: (v[0], v[5] + 1.5 * abs(v[2] - 9) - 0.5 * min(v[4], 40))); best, cpt = [], {}
for v in LV:
    if cpt.get(v[0], 0) < 4:
        cpt[v[0]] = cpt.get(v[0], 0) + 1; best.append(v)
import pandas as pd
D = pd.DataFrame(dict(cleabs=[vb["cleabs"][v[0]] for v in best], x=[bx[v[0]] for v in best], y=[by[v[0]] for v in best], usage=[vb["usage_1"][v[0]] for v in best], hauteur=[vb["hauteur"][v[0]] for v in best], etages=[vb["nombre_d_etages"][v[0]] for v in best],
                      photo=[ids[v[1]] for v in best], px=[px[v[1]] for v in best], py=[py[v[1]] for v in best], cap=[cap[v[1]] for v in best], angle=[ang[v[1]] for v in best], dist=[v[2] for v in best], ecart=[v[3] for v in best], largeur=[v[4] for v in best], incidence=[v[5] for v in best]))
c = duckdb.connect(); c.register("t", D); c.execute(f"COPY t TO '{S}/vues.parquet' (FORMAT parquet, COMPRESSION zstd)")
import matplotlib; matplotlib.use("Agg"); import matplotlib.pyplot as plt
fg, ax = plt.subplots(1, 2, figsize=(18, 6.4)); tx = T["vus_de_face"] / np.maximum(1, T["batiments"])
from matplotlib.collections import PolyCollection
V, C = [], []
for g, t in zip(gc, tx):
    for p in shapely.get_parts(g):
        V.append(np.asarray(p.exterior.coords)[:, :2]); C.append(t)
h = ax[0].add_collection(PolyCollection(V, array=np.array(C) * 100, cmap="viridis", edgecolor="white", lw=0.4, clim=(0, 60))); ax[0].autoscale(); fg.colorbar(h, ax=ax[0], label="% de bâtiments vus de face"); ax[0].set_aspect("equal"); ax[0].set_title("Bâtiments dont une photo montre la façade")
ax[1].add_collection(PolyCollection(V, facecolor="#eee", edgecolor="#999", lw=0.4)); ax[1].scatter(px[pp & ~pano], py[pp & ~pano], s=0.3, c="#c2410c", label="photo ordinaire"); ax[1].scatter(px[pp & pano], py[pp & pano], s=0.3, c="#1d4ed8", label="panorama 360")
ax[1].set_aspect("equal"); ax[1].legend(markerscale=12); ax[1].set_title("Où sont les photos"); fg.tight_layout(); fg.savefig(os.path.join(S, "carte.png"), dpi=80)
dit("fini")
