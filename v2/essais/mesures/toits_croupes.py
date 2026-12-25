"""Toits à quatre pans (croupes) dessinés à deux pans : part des pixels laser d'un volume « deux » qui descendent dans le sens du faîtage.
Usage : python v2/essais/mesures/toits_croupes.py <données du bloc> toits_<bloc>.json.gz [nombre]     (lecture par petites fenêtres, peu de mémoire)
Un toit à deux pans en a presque 0 ; une croupe sur un carré 50 %, sur un rectangle deux fois plus long que large 25 %."""
import gzip, json, math, os, sys
import numpy as np
import shapely
from scipy import ndimage as ndi
sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), "generateur"))
import batiments_formes as F  # noqa: E402

D, f = sys.argv[1], sys.argv[2]
mns = np.load(os.path.join(D, "v_mns.npy"), mmap_mode="r")
B = json.load(gzip.open(f))["batiments"]
V = [(b, v, shapely.from_wkt(v["g"])) for b in B for v in b["volumes"] if v["genre"] == "deux" and v["aire"] >= 60]
r = np.random.default_rng(2)
if len(sys.argv) > 3:
    V = [V[k] for k in r.permutation(len(V))[: int(sys.argv[3])]]
P = []
for b, v, q in V:
    if q.geom_type != "Polygon":
        continue
    x0, y0, x1, y1 = q.bounds
    r0, r1, c0, c1 = int((2150 - y1) * 2) - 3, int((2150 - y0) * 2) + 4, int((x0 + 150) * 2) - 3, int((x1 + 150) * 2) + 4
    z = ndi.median_filter(np.asarray(mns[r0:r1, c0:c1], float), 3)
    gy, gx = np.gradient(ndi.uniform_filter(z, 3), 0.5)
    R, C = np.mgrid[r0:r1, c0:c1]
    k = shapely.contains_xy(q.buffer(-1.0), (C + 0.5) / 2 - 150, 2150 - (R + 0.5) / 2)
    if k.sum() < 40:
        continue
    a = F.direction(q)
    u, w = gx[k] * math.cos(a) - gy[k] * math.sin(a), -gx[k] * math.sin(a) - gy[k] * math.cos(a)
    s = np.hypot(u, w)
    ok = (s > 0.15) & (s < 0.9)
    if ok.sum() < 30:
        continue
    pu = float((np.abs(u) > np.abs(w))[ok].mean())
    P.append((min(pu, 1 - pu), b["type"], b["id"], v["aire"]))
p = np.array([t[0] for t in P])
print(os.path.basename(f), len(p), "volumes à deux pans de 60 m2 et plus ; croupe probable (part > 15 %) :", round(float((p > 0.15).mean()), 3), "; nette (> 22 %) :", round(float((p > 0.22).mean()), 3), "déciles", np.percentile(p, [10, 25, 50, 75, 90]).round(2).tolist())
print([(t[2], round(t[0], 2)) for t in sorted(P, reverse=True)[20:28]])
