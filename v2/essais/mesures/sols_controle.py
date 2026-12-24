"""CONTRÔLE AUTOMATIQUE du sol des parkings, à lancer après chaque calcul de blocs : part de surface rendue en bitume dans les parkings réels.
Usage : sols_controle.py <parkings_66.geojson> <dossier de .sol> [bloc ...]   (sol_en_ligne.mjs rend les .sol du jeu publié ; un calcul local les donne aussi)
Un parking noté en gravier, terre ou herbe dans OpenStreetMap n'est pas compté. Réussi si : part pondérée >= 85 %, et moins de 5 % des parkings de plus de 500 m2 sous 50 % de bitume."""
import glob, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sols_outils import *
from rasterio import features
from rasterio.transform import from_origin
f, d, *B = sys.argv[1:]
B = B or [os.path.basename(q)[:-4] for q in glob.glob(d + "/*.sol")]
MOU = {"gravel", "fine_gravel", "compacted", "unpaved", "dirt", "ground", "grass", "earth", "pebblestone", "sand", "grass_paver"}
P = [(g, p) for g, p in geojson(f) if p.get("surface") not in MOU and g.area >= 60]
S = {}
for b in sorted(B):
    ix, iy = map(int, b.split("_")); a = np.fromfile(f"{d}/{b}.sol", np.uint8).reshape(1000, 1000)
    Q = [i for i, (g, _) in enumerate(P) if g.bounds[0] < ix * 2000 + 2000 and g.bounds[2] > ix * 2000 and g.bounds[1] < iy * 2000 + 2000 and g.bounds[3] > iy * 2000]
    if Q:
        m = features.rasterize([(P[i][0], k + 1) for k, i in enumerate(Q)], out_shape=a.shape, transform=from_origin(ix * 2000, iy * 2000 + 2000, 2, 2), fill=0, dtype="uint16")
        for k, i in enumerate(Q):
            v = S.setdefault(i, [0, 0]); q = m == k + 1; v[0] += int((a[q] == 10).sum()); v[1] += int(q.sum())
v = np.array([q for q in S.values() if q[1] >= 10]); gros = v[v[:, 1] >= 125]; part = 100 * v[:, 0].sum() / v[:, 1].sum(); mauvais = 100 * (gros[:, 0] < 0.5 * gros[:, 1]).mean()
print(f"{d} : {len(v)} parkings, {part:.1f} % de leur surface en bitume ; plus de 500 m2 sous la moitié : {(gros[:, 0] < 0.5 * gros[:, 1]).sum()} sur {len(gros)} ({mauvais:.0f} %) ->", "RÉUSSI" if part >= 85 and mauvais < 5 else "ÉCHEC")
sys.exit(0 if part >= 85 and mauvais < 5 else 1)
