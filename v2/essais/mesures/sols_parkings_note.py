"""Les parkings jugés à l'oeil gardent-ils leur sol ? Part des parkings « dur » rendus en goudron (la moitié au moins), et des « souple » goudronnés à tort (parkings_matiere_yeux.json et sols_parkings_yeux.json).
Usage : sols_parkings_note.py <parkings.geojson> <dossier de .sol> [autre dossier ...]"""
import glob, json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sols_outils import *
from rasterio import features
from rasterio.transform import from_origin
ICI = os.path.dirname(os.path.abspath(__file__)); f, *DOS = sys.argv[1:]; Y = json.load(open(ICI + "/parkings_matiere_yeux.json"))
O = {**{i: {"goudron": "dur"}.get(v, v) for i, v in json.load(open(ICI + "/sols_parkings_yeux.json"))["parkings"].items()}, **{i: k for k in ("souple", "dur") for i in Y[k]}}
P = [(g, p["id"], O.get(p["id"]), p.get("surface")) for g, p in geojson(f)]; blocs = sorted(set.intersection(*[{os.path.basename(q)[:-4] for q in glob.glob(d + "/*.sol")} for d in DOS])); R = {}
for d in DOS:
    N = {}
    for b in blocs:
        ix, iy = map(int, b.split("_")); Q = [i for i, (g, *_) in enumerate(P) if g.bounds[0] < ix * 2000 + 2000 and g.bounds[2] > ix * 2000 and g.bounds[1] < iy * 2000 + 2000 and g.bounds[3] > iy * 2000]
        if Q:
            a = np.fromfile(f"{d}/{b}.sol", np.uint8).reshape(1000, 1000); m = features.rasterize([(P[i][0], k + 1) for k, i in enumerate(Q)], out_shape=a.shape, transform=from_origin(ix * 2000, iy * 2000 + 2000, 2, 2), fill=0, dtype="uint16"); n = np.bincount(m.ravel(), minlength=len(Q) + 1); h = np.bincount(m[a == 10], minlength=len(Q) + 1)
            for k, i in enumerate(Q):
                v = N.setdefault(i, [0, 0]); v[0] += int(h[k + 1]); v[1] += int(n[k + 1])
    N = {i: v for i, v in N.items() if v[1] >= 15}; R[d] = N; t = lambda o: [v for i, v in N.items() if P[i][2] == o]; D, S = t("dur"), t("souple"); T = [v for i, v in N.items() if P[i][2] != "souple"]
    print(f"{d} : {len(blocs)} blocs ; jugés durs {sum(2 * a >= b for a, b in D)}/{len(D)} goudronnés ; jugés souples {sum(2 * a >= b for a, b in S)}/{len(S)} goudronnés à tort ; tous hors souples : {100 * sum(a for a, _ in T) / max(sum(b for _, b in T), 1):.2f} % de {sum(b for _, b in T) * 4 / 1e4:.1f} ha en goudron")
if len(DOS) > 1:
    for d in DOS[1:]:
        print("parkings qui perdent ou gagnent plus de 5 points de goudron entre", DOS[0], "et", d, ":", [(P[i][1], P[i][2], f"{100 * v[0] / v[1]:.0f} -> {100 * R[d][i][0] / R[d][i][1]:.0f} %") for i, v in R[DOS[0]].items() if i in R[d] and abs(v[0] / v[1] - R[d][i][0] / R[d][i][1]) > 0.05])
