"""Vues et mesures de tous les parkings du département, pour les relire à l'oeil (GitHub Actions).
Usage : python parkings_vues.py <communs> <sortie> <k>/<n>
Écrit vues_<k>.zip (une vignette de 240 px par parking), mesures_<k>.json (couleurs du sol comparées aux routes voisines, plages de panneaux),
bleus_<k>.npz (vignettes de 12 m autour de chaque place dite handicapée et de chaque tache bleue du sol)."""
import io, json, math, os, sys, time, zipfile
from concurrent.futures import ThreadPoolExecutor
import numpy as np
import shapely
from PIL import Image
from scipy import ndimage as ndi
from shapely.geometry import shape

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "departement"))
from parkings_places import R, Vue, charge  # noqa: E402

com, sortie, q = sys.argv[1:4]
k, n = map(int, q.split("/")); os.makedirs(sortie, exist_ok=True)
pk = charge(com)[0][k::n]; lu = json.load(open(os.path.join(com, "parkings_places.json")))
NAT = ("Route à 1 chaussée", "Route à 2 chaussées", "Rond-point", "Bretelle", "Type autoroutier")
rt = [(shapely.force_2d(shape(o["geometry"])), float(o["properties"].get("largeur_de_chaussee") or 4)) for o in json.load(open(os.path.join(com, "troncons.geojson")))["features"]
      if o.get("geometry") and o["properties"].get("nature") in NAT and str(o["properties"].get("position_par_rapport_au_sol") or "0") == "0"]
A = shapely.STRtree([g for g, _ in rt]); print(len(pk), "parkings,", len(rt), "tronçons", flush=True)
Z = zipfile.ZipFile(os.path.join(sortie, f"vues_{k}.zip"), "w"); M, B, W = {}, [], []


def vignette(V, x, y, c=60):
    i, j = int((x - V.x0) / R) - c // 2, int((V.y1 - y) / R) - c // 2; o = np.zeros((c, c, 3), np.uint8)
    a, b, u, v = max(0, j), min(V.g.shape[0], j + c), max(0, i), min(V.g.shape[1], i + c)
    if b > a and v > u:
        o[a - j:b - j, u - i:v - i] = V.rvb[a:b, u:v]
    return o


def places(p):
    for r in (lu.get(p["id"]) or {}).get("r", []):
        i = -1
        for ch in r[6]:
            if not ch.isdigit():
                i += 1
                yield ch, r[0] + math.cos(r[2]) * r[4] * i + math.cos(r[3]) * r[5] / 2, r[1] + math.sin(r[2]) * r[4] * i + math.sin(r[3]) * r[5] / 2, r[3]


def traite(o):
    g, p = o; V = Vue(g, 14); G = V.masque(g); a = V.rvb.astype(np.float32); s = a.sum(-1) + 1
    ro = [rt[i] for i in A.query(g.buffer(60), predicate="intersects")]; rou = V.masque(shapely.union_all([q.buffer(max(1.2, l / 2 - 0.8), cap_style="flat") for q, l in ro])) if ro else np.zeros(G.shape, bool)
    ch = np.stack([V.g, (a[..., 0] - a[..., 2]) / s * 255, (2 * a[..., 1] - a[..., 0] - a[..., 2]) / s * 255], -1); vv = V.vert | (V.g < 60)
    sol = G & ~vv & ~rou; r2 = rou & ~vv; q = lambda m: [round(float(v), 1) for v in np.percentile(ch[m], (20, 50, 80), axis=0).ravel()] if m.sum() > 200 else None
    fin = np.abs(V.g - ndi.uniform_filter(V.g, 9)); lar = ndi.uniform_filter(V.g, 25)
    # part du sol dont la couleur moyenne à 5 m est plus chaude ou plus claire que la route
    d = dict(aire=round(g.area), sol=q(sol), route=q(r2), grain=[round(float(fin[m].mean()), 1) if m.sum() > 200 else None for m in (sol, r2)], vert=round(float(V.vert[G].mean()), 2) if G.any() else 0,
             ecart=round(float(lar[sol].std()), 1) if sol.sum() > 200 else None, source=p["source"], surface=p["surface"], capacite=p["capacite"])
    m = ndi.uniform_filter(a, (9, 9, 1)); lum = m.mean(-1); br = m[..., 2] / (m[..., 0] + 1); P = V.masque(g.buffer(8)); pan = {}
    for nom, t in (("bleu", (br > 1.2) & (lum < 135)), ("gris", (br > 1.06) & (lum < 125))):
        t = ndi.binary_opening(t & (lum > 45) & P & ~V.vert, iterations=9); lab, nb = ndi.label(t); pan[nom] = [round(float(v * R * R)) for v in sorted(np.bincount(lab.ravel())[1:], reverse=True)[:6]] if nb else []
    d["panneaux"] = pan; b = []
    for c, x, y, cap in places(p):
        if c in "bB":
            b.append(("p" + c, p["id"], round(x, 1), round(y, 1), round(cap, 3), vignette(V, x, y)))
    bl = (a[..., 2] > a[..., 0] * 1.22) & (a[..., 1] > a[..., 0] * 1.06) & (a[..., 2] > 105) & G; bl = ndi.binary_closing(bl, iterations=2); lab, nb = ndi.label(bl)
    if nb:
        t = np.bincount(lab.ravel())[1:] * R * R
        for i in np.flatnonzero((t > 1.2) & (t < 40))[:60]:
            y, x = ndi.center_of_mass(lab == i + 1) if nb < 40 else (np.nonzero(lab == i + 1)[0].mean(), np.nonzero(lab == i + 1)[1].mean()); X, Y = V.x0 + (x + .5) * R, V.y1 - (y + .5) * R
            if all(math.hypot(X - w[2], Y - w[3]) > 2.2 for w in b):
                b.append(("t", p["id"], round(X, 1), round(Y, 1), round(float(t[i]), 1), vignette(V, X, Y)))
    x0, y0, x1, y1 = g.bounds; c = max(x1 - x0, y1 - y0, 36) * 1.16; cx, cy = (x0 + x1) / 2, (y0 + y1) / 2; h = int(c / 2 / R); i, j = int((cx - V.x0) / R), int((V.y1 - cy) / R)
    im = np.zeros((2 * h, 2 * h, 3), np.uint8); a0, b0, u0, v0 = max(0, j - h), min(V.g.shape[0], j + h), max(0, i - h), min(V.g.shape[1], i + h); im[a0 - j + h:b0 - j + h, u0 - i + h:v0 - i + h] = V.rvb[a0:b0, u0:v0]
    f = io.BytesIO(); Image.fromarray(im).resize((240, 240), Image.LANCZOS).save(f, "JPEG", quality=84); d["vue"] = [round(cx, 1), round(cy, 1), round(2 * h * R, 1)]
    return p["id"], d, f.getvalue(), b


t0 = time.time()
with ThreadPoolExecutor(3) as T:
    fait = 0
    for o, f in [(o, T.submit(traite, o)) for o in pk]:
        try:
            i, d, v, b = f.result()
        except Exception as e:
            print("raté", o[1]["id"], repr(e), flush=True); continue
        M[i] = d; Z.writestr(i + ".jpg", v); B += [w[:5] for w in b]; W += [w[5] for w in b]; fait += 1
        if fait % 100 == 0:
            print(fait, f"{time.time() - t0:.0f} s", len(B), "taches bleues", flush=True)
Z.close(); json.dump(dict(parkings=M, bleus=B), open(os.path.join(sortie, f"mesures_{k}.json"), "w"), separators=(",", ":")); np.savez_compressed(os.path.join(sortie, f"bleus_{k}.npz"), v=np.array(W, np.uint8).reshape(-1, 60, 60, 3))
print(len(M), "vus,", len(B), "vignettes bleues")
