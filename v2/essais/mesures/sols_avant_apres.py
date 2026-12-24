"""Avant et après, par territoire : parkings en bitume, points jugés à l'oeil, fausses piscines, arbres et voitures dans les parkings, poids des blocs.
Usage : sols_avant_apres.py <parkings.geojson> <dossier avant> <dossier après> [--irc <dossier>]   (dossiers écrits par sols_livres.mjs)
Un parking noté en gravier, terre, sable ou herbe dans OpenStreetMap, ou jugé tel (ou illisible) à l'oeil dans sols_parkings_yeux.json, n'est pas compté comme goudronné ; « mous » : ceux jugés de gravier, de sable ou de terre et rendus en bitume.
Un arbre au-dessus du goudron n'est pas un sol souple : seuls les points jugés herbe ou terre comptent. --irc : images infrarouges à 50 cm (téléchargées au besoin), pour compter les arbres sans feuille."""
import collections, json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sols_outils import *
import shapely
from rasterio import features
from rasterio.transform import from_origin
from scipy import ndimage as ndi
ICI = os.path.dirname(os.path.abspath(__file__)); f, *DOS = sys.argv[1:4]; IRC = sys.argv[5] if len(sys.argv) > 5 else None
MOU = {"gravel", "fine_gravel", "compacted", "unpaved", "dirt", "ground", "grass", "earth", "pebblestone", "sand", "grass_paver"}
OEIL = json.load(open(os.path.join(ICI, "sols_parkings_yeux.json")))["parkings"]
T = {c["bloc"]: t for t, v in json.load(open(os.path.join(ICI, "..", "territoires.json")))["territoires"].items() for c in v}
T.update({b: "zones commerciales" for b in ("344_3087", "345_3087", "344_3085")})
P = [(shapely.make_valid(g), p) for g, p in geojson(f)]; A = shapely.STRtree([g for g, _ in P])
V = [w for n in ("sols_verite.json", "sols_yeux.json") if os.path.exists(os.path.join(ICI, n)) for w in json.load(open(os.path.join(ICI, n)))["points"]]
R = {}
for d in DOS:
    J = json.load(open(d + "/livres.json")); S = R[d] = collections.defaultdict(lambda: collections.Counter())
    for b, o in J.items():
        ix, iy = map(int, b.split("_")); a = np.fromfile(f"{d}/{b}.sol", np.uint8).reshape(1000, 1000); t = T.get(b, "autres"); c = shapely.box(ix * 2000, iy * 2000, ix * 2000 + 2000, iy * 2000 + 2000)
        q = [int(i) for i in A.query(c, predicate="intersects")]; m = features.rasterize([(P[i][0], k + 1) for k, i in enumerate(q)], out_shape=a.shape, transform=from_origin(ix * 2000, iy * 2000 + 2000, 2, 2), fill=0, dtype="uint16") if q else np.zeros(a.shape, np.uint16)
        for k, i in enumerate(q):
            z = m == k + 1; n = int(z.sum()); oeil = OEIL.get(P[i][1]["id"]); dur = P[i][1].get("surface") not in MOU and n >= 15 and oeil not in ("souple", "illisible")
            if oeil in ("souple", "goudron") and n >= 15:
                b_ = (a[z] == 10).mean() > 0.5
                for w in (t, "TOTAL"):
                    S[w]["oeil " + oeil] += 1; S[w]["oeil " + oeil + " en bitume"] += b_
            if dur:
                h = int((a[z] == 10).sum()); s = int(np.isin(a[z], (18, 19)).sum())
                for w in (t, "TOTAL"):
                    S[w]["parkings"] += 1; S[w]["surface"] += n; S[w]["bitume"] += h; S[w]["beton"] += s
                    if n >= 125:
                        S[w]["gros"] += 1; S[w]["gros mauvais"] += h + s < 0.5 * n
        U = shapely.union_all([P[i][0] for i in q]) if q else shapely.Polygon(); shapely.prepare(U)
        dans = lambda L: np.array([shapely.contains_xy(U, x[0], x[1]) for x in L], bool) if L else np.zeros(0, bool)
        am = dans(o["arbres"]); faux = 0
        if IRC and am.any():
            fi = f"{IRC}/{b}_irc.jpg"; os.makedirs(IRC, exist_ok=True)
            if not os.path.exists(fi):
                image(ix * 2000 - 50, iy * 2000 - 50, 2100, 4200, "ORTHOIMAGERY.ORTHOPHOTOS.IRC").save(fi, quality=90)
            w = np.asarray(Image.open(fi)).astype(np.float32); nd = ndi.maximum_filter(ndi.uniform_filter((w[..., 0] - w[..., 1]) / (w[..., 0] + w[..., 1] + 1), 5), 5); X = np.array(o["arbres"])[am]
            r_, c_ = ((iy * 2000 + 2050 - X[:, 1]) * 2).astype(int).clip(0, 4199), ((X[:, 0] - ix * 2000 + 50) * 2).astype(int).clip(0, 4199); faux = int((nd[r_, c_] < 0.05).sum()); del w, nd
        for w in (t, "TOTAL"):
            S[w]["blocs"] += 1; S[w]["poids"] += o["poids"]; S[w]["bassins"] += len(o["bassins"]); S[w]["bassins faux"] += int(dans(o["bassins"]).sum()); S[w]["voitures"] += int(dans(o["voitures"]).sum()); S[w]["arbres"] += int(am.sum()); S[w]["arbres faux"] += faux
            for g, n in o["objets"].items():
                S[w]["objet " + g] += n
        for b_, x, y, genre, e in V:
            if b_ != b or e in ("illisible",):
                continue
            k = int(a[int((iy * 2000 + 2000 - y) // 2), int((x - ix * 2000) // 2)]); dur = k in (9, 10, 18, 19)
            for w in (t, "TOTAL"):
                if e == "bitume":
                    S[w]["pt bitume"] += 1; S[w]["pt bitume juste"] += k == 10
                if e in ("herbe", "terre"):
                    S[w]["pt souple"] += 1; S[w]["pt souple en bitume"] += k == 10
                if e in ("dur clair", "gravier"):
                    S[w]["pt clair"] += 1; S[w]["pt clair juste"] += k in (9, 18, 19)
                S[w]["pt"] += 1; S[w]["pt dur juste"] += dur == (e in ("bitume", "dur clair", "gravier"))
pc = lambda a, b: f"{100 * a / b:.0f} %" if b else "-"
for d in DOS:
    print(f"\n== {d}\n{'territoire':19s}{'blocs':>6s}{'bitume':>8s}{'béton':>7s}{'>500 m2 sous la moitié':>24s}{'pts bitume':>12s}{'souple en bitume':>18s}{'dur ou non':>14s}{'vus goudron':>13s}{'vus mous':>10s}{'bassins':>9s}{'faux':>6s}{'voitures':>10s}{'arbres':>8s}{'sans feuille':>14s}{'Mo/bloc':>9s}")
    for t, s in sorted(R[d].items(), key=lambda q: (q[0] == "TOTAL", q[0])):
        print(f"{t:19s}{s['blocs']:6d}{pc(s['bitume'], s['surface']):>8s}{pc(s['beton'], s['surface']):>7s}{str(s['gros mauvais']) + ' / ' + str(s['gros']):>24s}{str(s['pt bitume juste']) + '/' + str(s['pt bitume']):>12s}{str(s['pt souple en bitume']) + '/' + str(s['pt souple']):>18s}{pc(s['pt dur juste'], s['pt']):>14s}{str(s['oeil goudron en bitume']) + '/' + str(s['oeil goudron']):>13s}{str(s['oeil souple en bitume']) + '/' + str(s['oeil souple']):>10s}{s['bassins']:9d}{s['bassins faux']:6d}{s['voitures']:10d}{s['arbres']:8d}{s['arbres faux']:14d}{s['poids'] / 1e6 / s['blocs']:9.2f}")
