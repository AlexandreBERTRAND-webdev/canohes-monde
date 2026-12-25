"""Extrait du nuage LiDAR HD classé (10 points par m2) et des photos à 20 cm ce qui se trouve le long des limites de parcelle.
Usage (GitHub Actions) : python v2/essais/mesures/nuage_clotures.py <communs> <sortie> <dossier des jeu_<bloc>.json> ix_iy ...
Sort par bloc : cotes.json (côtés de parcelle), nuage.npz (points à moins de 1,5 m d'un côté : côté, abscisse, écart, hauteur, classe, retours, intensité), ras.npz (rasters 0,5 m du bloc)."""
import io, json, os, subprocess, sys, time, urllib.parse, urllib.request
import numpy as np
ICI = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [ICI, os.path.join(ICI, "../../..")]
import laspy
import shapely
from PIL import Image
from scipy import ndimage as ndi
from limites import cotes, jeu

COM, OUT, JEU = sys.argv[1:4]
Image.MAX_IMAGE_PIXELS = None


def charge(u, f=None):
    for k in range(6):
        try:
            if f:
                subprocess.run(["curl", "-fsS", "--retry", "3", "-o", f, u], check=True); return f   # le service de téléchargement de l'IGN refuse le client Python par défaut, pas curl
            return urllib.request.urlopen(u, timeout=180).read()
        except Exception as e:
            print("nouvel essai", e, flush=True); time.sleep(5 * 2 ** k)
    raise RuntimeError(u)


def photo(couche, x0, y0, res=0.2, T=2000):
    """Image RVB du bloc à `res` m, demandée par carrés de 2 000 pixels."""
    n = int(round(2000 / res)); A = np.zeros((n, n, 3), np.uint8); c = T * res
    for j in range(0, n, T):
        for i in range(0, n, T):
            bb = (x0 + i * res, y0 + 2000 - (j + T) * res, x0 + (i + T) * res, y0 + 2000 - j * res)
            q = dict(SERVICE="WMS", VERSION="1.3.0", REQUEST="GetMap", LAYERS=couche, STYLES="", CRS="EPSG:2154", BBOX=",".join(map(str, bb)), WIDTH=T, HEIGHT=T, FORMAT="image/jpeg")
            A[j:j + T, i:i + T] = np.asarray(Image.open(io.BytesIO(charge("https://data.geopf.fr/wms-r?" + urllib.parse.urlencode(q)))).convert("RGB"))
    return A


def bloc(cle):
    t0 = time.time(); ix, iy = map(int, cle.split("_")); X, Y = ix * 2000, iy * 2000
    D = f"d_{cle}"; S = os.path.join(OUT, cle); os.makedirs(S, exist_ok=True)
    subprocess.run([sys.executable, os.path.join(ICI, "../../generateur/donnees.py"), COM, D, str(ix), str(iy)], check=True)
    d = json.load(open(f"{JEU}/jeu_{cle}.json"))
    C = jeu(cotes(D, ix, iy, d["routes"]), d["clot"])
    mnt = np.load(D + "/v_mnt.npy")
    ln = shapely.linestrings([[c["a"], c["b"]] for c in C]); arbre = shapely.STRtree(ln)
    pres = np.zeros((2000, 2000), bool)                         # pixels de 1 m à moins de 1,5 m d'une limite
    P = np.concatenate([np.linspace(c["a"], c["b"], max(2, int(c["L"] * 2))) for c in C])
    pres[np.clip(1999 - P[:, 1].astype(int), 0, 1999), np.clip(P[:, 0].astype(int), 0, 1999)] = True
    pres = ndi.binary_dilation(pres, iterations=2)
    u = "https://data.geopf.fr/wfs/ows?" + urllib.parse.urlencode(dict(SERVICE="WFS", VERSION="2.0.0", REQUEST="GetFeature", TYPENAMES="IGNF_LIDAR-HD_METADONNEE:metadata", SRSNAME="EPSG:2154",
        BBOX=f"{X+10},{Y+10},{X+1990},{Y+1990},EPSG:2154", OUTPUTFORMAT="application/json"))
    dalles = [f["properties"] for f in json.loads(charge(u))["features"]]
    print(cle, "dalles", [(q["url_npl"].split("/")[-1], q["nombre_points"], q["date_debut_acquisition"], q["procede_classement"]) for q in dalles], flush=True)
    n = 4000; ras = {k: np.zeros(n * n, np.uint16) for k in ("sol", "h03", "h06", "h12", "h20", "h30")}; hmax = np.zeros(n * n, np.float32)
    pts, cl = [], {}
    for q in dalles:
        t1 = time.time(); f = charge(q["url_npl"], "dalle.laz"); taille = os.path.getsize(f); t2 = time.time(); total = 0
        with laspy.open(f) as L:
            for B in L.chunk_iterator(4_000_000):
                x, y, z = np.asarray(B.x) - X, np.asarray(B.y) - Y, np.asarray(B.z); total += len(x)
                k = (x >= 0) & (x < 2000) & (y >= 0) & (y < 2000)
                c = np.asarray(B.classification)
                for a, b in zip(*np.unique(c, return_counts=True)):
                    cl[int(a)] = cl.get(int(a), 0) + int(b)
                k &= ~np.isin(c, (65, 66)); x, y, z, c = x[k], y[k], z[k], c[k]
                h = z - ndi.map_coordinates(mnt, [2150 - y - 0.5, x + 150 - 0.5], order=1, mode="nearest")
                i = np.minimum(((2000 - y) * 2).astype(int), n - 1) * n + (x * 2).astype(int)
                for nom, a, b in (("h03", 0.3, 0.6), ("h06", 0.6, 1.2), ("h12", 1.2, 2.0), ("h20", 2.0, 3.0), ("h30", 3.0, 99)):
                    ras[nom] += np.bincount(i[(h >= a) & (h < b)], minlength=n * n).astype(np.uint16)
                ras["sol"] += np.bincount(i[h < 0.3], minlength=n * n).astype(np.uint16)
                m = (h < 3.0) & (c != 6); np.maximum.at(hmax, i[m], h[m])
                g = pres[np.minimum((2000 - y).astype(int), 1999), x.astype(int)] & (h > -0.6) & (h < 6)
                pts.append(np.column_stack([x[g], y[g], h[g], c[g], np.asarray(B.number_of_returns)[k][g], np.asarray(B.return_number)[k][g], np.asarray(B.intensity)[k][g]]).astype(np.float32))
        print(f"  {q['url_npl'].split('/')[-1]} : {taille / 1e6:.0f} Mo, {total / 1e6:.0f} M points, téléchargé en {t2 - t1:.0f} s, lu en {time.time() - t2:.0f} s", flush=True)
        os.remove(f)
    print("classes", {k: v for k, v in sorted(cl.items())}, flush=True)
    p = np.concatenate(pts)
    ii, jj = arbre.query(shapely.points(p[:, :2].astype(float)), predicate="dwithin", distance=1.5)
    A = np.array([c["a"] for c in C]); Bb = np.array([c["b"] for c in C]); Lg = np.hypot(*(Bb - A).T); N = np.array([c["n"] for c in C])
    r = p[ii, :2] - A[jj]; s = np.sum(r * (Bb - A)[jj], 1) / Lg[jj]; e = np.sum(r * N[jj], 1)
    g = (s > 0) & (s < Lg[jj]); ii, jj, s, e = ii[g], jj[g], s[g], e[g]
    np.savez_compressed(S + "/nuage.npz", cote=jj.astype(np.uint16), s=s.astype(np.float32), e=np.round(e * 100).astype(np.int16), h=np.round(p[ii, 2] * 100).astype(np.int16), c=p[ii, 3].astype(np.uint8),
                        nr=p[ii, 4].astype(np.uint8), rn=p[ii, 5].astype(np.uint8), it=np.clip(p[ii, 6] / 16, 0, 65535).astype(np.uint16))
    # hauteur du MNS moins MNT de l'IGN le long de chaque côté, et couleurs (visible et infrarouge)
    mns = np.load(D + "/v_mns.npy")
    rvb, irc = photo("HR.ORTHOIMAGERY.ORTHOPHOTOS", X, Y), photo("ORTHOIMAGERY.ORTHOPHOTOS.IRC", X, Y)
    prof = []
    for c, a, b, l, m in zip(C, A, Bb, Lg, N):
        k = max(4, int(l * 2)); t = (np.arange(k) + 0.5) / k; Q = a + (b - a) * t[:, None]
        w = np.arange(-1.5, 1.51, 0.2)
        G = Q[:, None] + m * w[None, :, None]
        rr, cc = np.clip(((2000 - G[..., 1]) / 0.2).astype(int), 0, 9999), np.clip((G[..., 0] / 0.2).astype(int), 0, 9999)
        H = ndi.map_coordinates(mns, [(2150 - G[..., 1]) * 2 - 0.5, (G[..., 0] + 150) * 2 - 0.5], order=0) - ndi.map_coordinates(mnt, [2150 - G[..., 1] - 0.5, G[..., 0] + 150 - 0.5], order=1)
        prof.append((rvb[rr, cc], irc[rr, cc], np.round(np.clip(H, -1, 20) * 100).astype(np.int16)))
    np.savez_compressed(S + "/profils.npz", n=np.array([len(q[0]) for q in prof], np.int32), rvb=np.concatenate([q[0] for q in prof]), irc=np.concatenate([q[1] for q in prof]), mnh=np.concatenate([q[2] for q in prof]))
    np.savez_compressed(S + "/ras.npz", **{k: np.minimum(v, 255).astype(np.uint8).reshape(n, n) for k, v in ras.items()}, hmax=np.round(hmax * 50).astype(np.uint8).reshape(n, n))
    json.dump(C, open(S + "/cotes.json", "w"))
    print(cle, len(C), "côtés,", len(ii), "points retenus,", f"{time.time() - t0:.0f} s", flush=True)


for cle in sys.argv[4:]:
    bloc(cle)
