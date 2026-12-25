"""Étape 1 du relevé des clôtures : lit le nuage LiDAR HD classé (jusqu'à 50 points par m2) le long des lignes où une clôture peut exister.
Appelé par clotures.py. Une dalle du nuage pèse 150 à 250 Mo : un seul téléchargement à la fois par machine, chaque dalle est effacée après lecture.

<bloc>.npz : a, b (n, 2) bouts des lignes dans le repère du bloc ; src 0 cadastre, 1 BD TOPO, 2 OpenStreetMap ; nat, code dans NATURES ; pg, pd parcelles à gauche et à droite
(-1 : domaine public) ; nc cases par ligne ; puis par case de 50 cm et par bande de 20 cm (31 bandes, de -3,1 à 3,1 m, positives à gauche) :
N (8 tranches de hauteur ETAGES), hm hauteur maximale entre 0,35 et 3,3 m (cm / 2), veg, dur (classe 64 sursol pérenne), mul (échos multiples), it (somme d'intensité / 64) ;
par case : rel profil du terrain (7 écarts, dm), nd infrarouge (8 écarts, centièmes), nu et al (gauche, droite) part du sol nu et part du sol nu et minéral sur 5 m,
fac distance de la première façade (dm, 255 : aucune à moins de 25 m)."""
import io
import json
import math
import os
import subprocess
import sys
import threading
import time
import traceback
import urllib.parse

import numpy as np

ICI = os.path.dirname(os.path.abspath(__file__))
RACINE = os.path.dirname(os.path.dirname(ICI))
sys.path[:0] = [ICI, RACINE]
WFS, WMSR = "https://data.geopf.fr/wfs/ows", "https://data.geopf.fr/wms-r"
C = 2000
CASE, BANDE, NB, BORD = 0.5, 0.2, 31, 3.1
ETAGES = (0.35, 0.7, 1.1, 1.5, 1.9, 2.5, 3.3, 8.0)              # sol, puis six tranches de clôture, puis arbre
NATURES = ("limite", "Mur de pierres sèches", "Mur", "Rempart", "Mur de soutènement", "Culture en terrasse", "Clôture", "Mur anti-bruit", "wall", "fence", "hedge", "retaining_wall", "city_wall")
LONG = 24.0                                                     # au-delà, une limite est lue par morceaux : le genre peut changer en route


def curl(u, f=None):
    """Le service de téléchargement de l'IGN refuse le client Python par défaut, pas curl."""
    for k in range(6):
        r = subprocess.run(["curl", "-fsS", "--max-time", "900", "-o", f or "-", u], capture_output=True)
        if r.returncode == 0:
            return f or r.stdout
        print("nouvel essai", k, r.stderr.decode(errors="replace")[:200].strip(), flush=True); time.sleep(6 * 2 ** k)
    raise RuntimeError(u)


def couche(nom, bb):
    import shapely
    from shapely.geometry import shape
    q, deb = [], 0
    while True:
        p = dict(SERVICE="WFS", VERSION="2.0.0", REQUEST="GetFeature", TYPENAMES=nom, OUTPUTFORMAT="application/json", SRSNAME="EPSG:2154", COUNT=5000, STARTINDEX=deb, BBOX=",".join(map(str, bb)) + ",EPSG:2154")
        f = json.loads(curl(WFS + "?" + urllib.parse.urlencode(p)))["features"]
        q += [(shapely.force_2d(shape(o["geometry"])), o["properties"]) for o in f if o.get("geometry")]
        if len(f) < 5000:
            return q
        deb += 5000


def image(nom, bb, n, fmt):
    p = dict(SERVICE="WMS", VERSION="1.3.0", REQUEST="GetMap", LAYERS=nom, STYLES="", CRS="EPSG:2154", BBOX=",".join(map(str, bb)), WIDTH=n, HEIGHT=n, FORMAT=fmt)
    for k in range(5):
        b = curl(WMSR + "?" + urllib.parse.urlencode(p))
        if fmt[:7] == "image/x":
            if len(b) == 4 * n * n:
                return np.frombuffer(b, "<f4").reshape(n, n)
        else:
            from PIL import Image
            try:
                return np.asarray(Image.open(io.BytesIO(b)).convert("RGB"))
            except Exception:
                pass
        time.sleep(5 * 2 ** k)
    raise RuntimeError(nom)


# ---------------------------------------------------------------- lignes à examiner

def droites(ln, tol=0.35):
    """Segments presque droits d'une ligne, de LONG mètres au plus."""
    c = np.asarray(ln.simplify(tol).coords)[:, :2]; out = []
    for a, b in zip(c[:-1], c[1:]):
        L = math.hypot(*(b - a)); k = max(1, int(math.ceil(L / LONG)))
        if L >= 1.0:
            out += [(a + (b - a) * i / k, a + (b - a) * (i + 1) / k) for i in range(k)]
    return out


def lignes(X, Y, bat, cad, topo, osm):
    """Toutes les lignes où une clôture est possible : [a, b, source, nature, parcelle à gauche, parcelle à droite]."""
    import shapely
    from shapely.geometry import LineString, box
    loc = lambda g: shapely.transform(g, lambda c: c - [X, Y])
    cadre = box(0, 0, C, C)
    B = [q for g, p in bat if p.get("etat_de_l_objet") not in ("Détruit", "En ruine", "En projet") for q in shapely.get_parts(loc(g)) if q.is_valid and q.area > 6]
    ab = shapely.STRtree(B); gros = np.array([q.area >= 20 for q in B], bool)
    P = [q for g, _ in cad for q in shapely.get_parts(loc(g)) if q.geom_type == "Polygon" and q.is_valid and q.area > 8]
    ap = shapely.STRtree(P) if P else None
    aire = np.array([q.area for q in P]); bati = np.zeros(len(P))
    if P and B:
        i, j = ap.query(np.array(B), predicate="intersects")
        np.add.at(bati, j, shapely.area(shapely.intersection(np.array(B)[i], np.array(P)[j])))
    R = []
    if P and B:
        clos = (bati >= 20) & (aire < 25000)
        petit = np.flatnonzero(~clos & (aire < 3500))
        if len(petit):                                          # terrain nu, parking, placette au milieu des maisons
            i, _ = ab.query(np.array(P)[petit], predicate="dwithin", distance=40.0); n = np.bincount(i, minlength=len(petit)); clos[petit[n >= 5]] = True
        choix = np.array(P)[clos]
        bords = shapely.union_all(shapely.boundary(choix), grid_size=0.05) if len(choix) else LineString()
        bords = shapely.line_merge(bords)
        for ln in shapely.get_parts(shapely.intersection(bords, cadre)):
            if ln.geom_type == "LineString":
                R += [(a, b, 0, 0) for a, b in droites(ln)]
        if R:                                                   # dans les grandes parcelles, seulement autour des maisons
            G = shapely.linestrings([[a, b] for a, b, _, _ in R]); i, _ = ab.query(G, predicate="dwithin", distance=50.0); ok = np.zeros(len(R), bool); ok[i] = True
            dans = np.zeros(len(R)); i, j = ab.query(G, predicate="intersects"); np.maximum.at(dans, i, shapely.length(shapely.intersection(G[i], np.array(B)[j])) / shapely.length(G[i]))
            R = [r for r, o, d in zip(R, ok, dans) if o and d < 0.8]        # ni loin des maisons, ni sous une façade
    for src, L in ((1, topo), (2, osm)):
        for g, nat in L:
            for ln in shapely.get_parts(shapely.intersection(loc(g), cadre)):
                if ln.geom_type == "LineString" and ln.length > 1:
                    R += [(a, b, src, nat) for a, b in droites(ln)]
    a, b = np.array([r[0] for r in R]).reshape(-1, 2), np.array([r[1] for r in R]).reshape(-1, 2)
    pg = np.full((len(R), 2), -1, np.int32)
    if P and len(R):
        u = b - a; n = np.column_stack([-u[:, 1], u[:, 0]]) / np.hypot(*u.T)[:, None]; m = (a + b) / 2
        for k, s in ((0, 0.6), (1, -0.6)):
            i, j = ap.query(shapely.points(m + n * s), predicate="intersects"); pg[i, k] = j
    return dict(a=a, b=b, src=np.array([r[2] for r in R], np.uint8), nat=np.array([r[3] for r in R], np.uint8), pg=pg[:, 0], pd=pg[:, 1]), B, dict(aire=aire.astype(np.float32), bati=bati.astype(np.float32))


# ---------------------------------------------------------------- nuage

def compile_():
    from numba import njit

    @njit(cache=False)
    def range_(x, y, h, c, nr, it, pas, nx, deb, lst, ax, ay, ux, uy, L, off, nc, N, hm, veg, dur, mul, its):
        E = np.array(ETAGES, np.float32)
        for i in range(len(x)):
            k = int(y[i] / pas) * nx + int(x[i] / pas)
            for q in range(deb[k], deb[k + 1]):
                j = lst[q]; rx = x[i] - ax[j]; ry = y[i] - ay[j]
                s = rx * ux[j] + ry * uy[j]
                if s < 0 or s >= L[j]:
                    continue
                e = ry * ux[j] - rx * uy[j]
                b = int(np.floor((e + BORD) / BANDE))
                if b < 0 or b >= NB:
                    continue
                m = off[j] + min(nc[j] - 1, int(s / L[j] * nc[j]))
                z = 0
                while z < 7 and h[i] >= E[z]:
                    z += 1
                if N[m, b, z] < 255:
                    N[m, b, z] += 1
                if 1 <= z <= 6:
                    v = min(255, int(h[i] * 50))
                    if v > hm[m, b]:
                        hm[m, b] = v
                    if 3 <= c[i] <= 5 and veg[m, b] < 255:
                        veg[m, b] += 1
                    if c[i] == 64 and dur[m, b] < 255:
                        dur[m, b] += 1
                    if nr[i] > 1 and mul[m, b] < 255:
                        mul[m, b] += 1
                    its[m, b] += it[i] / 64.0
    return range_


def bloc(cle, sortie, range_, osm):
    import laspy
    import shapely
    from rasterio import features
    from rasterio.transform import from_origin
    from scipy import ndimage as ndi
    from shapely.geometry import LineString
    t0 = time.time(); ix, iy = map(int, cle.split("_")); X, Y = ix * C, iy * C; M = 30
    bb = (X - M, Y - M, X + C + M, Y + C + M)
    cad, bat = couche("CADASTRALPARCELS.PARCELLAIRE_EXPRESS:parcelle", bb), couche("BDTOPO_V3:batiment", bb)
    topo = []
    for g, p in couche("BDTOPO_V3:construction_lineaire", bb):
        n = next((v for v in (p.get("nature_detaillee"), p.get("nature")) if v in NATURES), None)
        if n:
            topo.append((g, NATURES.index(n)))
    A = shapely.box(*bb); o = [(LineString(p), NATURES.index(t["barrier"])) for t, p in osm if len(p) > 1 and t["barrier"] in NATURES]
    D, B, parc = lignes(X, Y, bat, cad, topo, [(g, n) for g, n in o if g.intersects(A)])
    n = len(D["a"])
    if not n:
        np.savez_compressed(os.path.join(sortie, cle + ".npz"), **D, nc=np.zeros(0, np.uint16)); return "aucune ligne"
    u = D["b"] - D["a"]; L = np.hypot(*u.T); u /= L[:, None]; nc = np.maximum(1, np.round(L / CASE)).astype(np.int64); off = np.r_[0, np.cumsum(nc)]
    T = int(off[-1]); N = np.zeros((T, NB, 8), np.uint8); hm, veg, dur, mul = (np.zeros((T, NB), np.uint8) for _ in range(4)); its = np.zeros((T, NB), np.float32)
    # lignes proches de chaque case de 4 m
    pas, nx = 4.0, C // 4; K = []
    for f in range(0, int(nc.max()) // 4 + 2):                  # un point tous les 2 m
        m = np.minimum(f * 2.0, L); g = m - 2.0 < L; p = (D["a"] + u * m[:, None])[g]; j = np.flatnonzero(g)
        for dx in (-3.2, 0, 3.2):
            for dy in (-3.2, 0, 3.2):
                q = np.clip(((p + [dx, dy]) / pas).astype(int), 0, nx - 1); K.append(np.column_stack([q[:, 1] * nx + q[:, 0], j]))
    K = np.unique(np.concatenate(K), axis=0); deb = np.searchsorted(K[:, 0], np.arange(nx * nx + 1)); lst = K[:, 1].astype(np.int64)
    pres = np.diff(deb) > 0
    mnt = image("IGNF_LIDAR-HD_MNT_ELEVATION.ELEVATIONGRIDCOVERAGE.LAMB93", (X, Y, X + C, Y + C), C, "image/x-bil;bits=32").copy()
    mnt[~np.isfinite(mnt) | (mnt < -50)] = 0
    alt = lambda P: ndi.map_coordinates(mnt, [np.clip(C - P[..., 1] - 0.5, 0, C - 1), np.clip(P[..., 0] - 0.5, 0, C - 1)], order=1, mode="nearest")
    r = lambda G, n, all_=False: features.rasterize([(g, 1) for g in G], out_shape=(n, n), transform=from_origin(0, C, C / n, C / n), fill=0, dtype="uint8", all_touched=all_) > 0 if G else np.zeros((n, n), bool)
    dans_bati = r([q.buffer(0.45) for q in B], 2 * C)
    irc = np.concatenate([np.concatenate([image("ORTHOIMAGERY.ORTHOPHOTOS.IRC", (X + i * 1000, Y + (1 - j) * 1000, X + (i + 1) * 1000, Y + (2 - j) * 1000), 2500, "image/jpeg") for i in (0, 1)], 1) for j in (0, 1)]).astype(np.float32)
    nd = (irc[..., 0] - irc[..., 1]) / (irc[..., 0] + irc[..., 1] + 1); del irc
    q = dict(SERVICE="WFS", VERSION="2.0.0", REQUEST="GetFeature", TYPENAMES="IGNF_LIDAR-HD_METADONNEE:metadata", SRSNAME="EPSG:2154", BBOX=f"{X + 10},{Y + 10},{X + C - 10},{Y + C - 10},EPSG:2154", OUTPUTFORMAT="application/json")
    dalles = []
    for f in json.loads(curl(WFS + "?" + urllib.parse.urlencode(q)))["features"]:
        x0, y0, x1, y1 = shapely.geometry.shape(f["geometry"]).bounds; x0, x1, y0, y1 = (int(np.clip(v, 0, C)) for v in (x0 - X, x1 - X, y0 - Y, y1 - Y))
        if pres.reshape(nx, nx)[y0 // 4:max(y0 // 4 + 1, y1 // 4), x0 // 4:max(x0 // 4 + 1, x1 // 4)].any():
            dalles.append(f["properties"]["url_npl"])
    dalles = sorted(set(dalles)); t1 = time.time(); obst = np.zeros(4 * C * C, np.uint16); lus = 0; poids = 0; att = 0.0
    prets = {}
    def prend(k):
        prets[k] = curl(dalles[k], os.path.join(sortie, f"dalle{k}.laz"))
    suivant = threading.Thread(target=prend, args=(0,)) if dalles else None
    if suivant:
        suivant.start()
    for k in range(len(dalles)):
        t2 = time.time(); suivant.join(); att += time.time() - t2
        f = prets.get(k)
        if k + 1 < len(dalles):
            suivant = threading.Thread(target=prend, args=(k + 1,)); suivant.start()
        if f is None:
            raise RuntimeError("dalle non reçue : " + dalles[k])
        poids += os.path.getsize(f)
        with laspy.open(f) as las:
            for b in las.chunk_iterator(5_000_000):
                x, y, z = np.asarray(b.x) - X, np.asarray(b.y) - Y, np.asarray(b.z); c = np.asarray(b.classification); lus += len(x)
                g = (x >= 0) & (x < C) & (y >= 0) & (y < C) & ~np.isin(c, (65, 66, 9, 17))
                x, y, z, c = x[g], y[g], z[g], c[g]
                h = z - alt(np.column_stack([x, y]))
                i = np.minimum(((C - y) * 2).astype(np.int64), 2 * C - 1) * 2 * C + (x * 2).astype(np.int64)
                m = (h > 0.4) & (h < 2.6) & (c != 2); np.add.at(obst, i[m], 1) if m.sum() < 1000 else obst.__iadd__(np.bincount(i[m], minlength=len(obst)).astype(np.uint16))
                m = (h > -0.8) & (h < 8) & (c != 6) & pres[(y / pas).astype(np.int64) * nx + (x / pas).astype(np.int64)] & ~dans_bati.ravel()[i]
                nr, it = np.asarray(b.number_of_returns)[g][m], np.asarray(b.intensity)[g][m].astype(np.float32)
                range_(x[m], y[m], h[m].astype(np.float32), c[m].astype(np.int64), nr.astype(np.int64), it, pas, nx, deb, lst, D["a"][:, 0], D["a"][:, 1], u[:, 0], u[:, 1], L, off, nc, N, hm, veg, dur, mul, its)
        os.remove(f)
    # terrain, infrarouge, allées et façades le long des lignes
    qui = np.repeat(np.arange(n), nc); s = (np.arange(T) - off[qui] + 0.5) / nc[qui]
    P = D["a"][qui] + (D["b"] - D["a"])[qui] * s[:, None]; nor = np.column_stack([-u[:, 1], u[:, 0]])[qui]; tan = u[qui]
    e = np.array([-2.4, -1.6, -0.8, 0, 0.8, 1.6, 2.4]); Z = alt(P[:, None] + nor[:, None] * e[None, :, None]); rel = np.clip(np.round((Z - Z[:, 3:4]) * 10), -127, 127).astype(np.int8)
    lis = lambda R, Q, res: R[np.clip(((C - Q[..., 1]) / res).astype(int), 0, R.shape[0] - 1), np.clip((Q[..., 0] / res).astype(int), 0, R.shape[1] - 1)]
    e = (np.arange(8) - 3.5) * 0.8; ndc = np.round(lis(nd, P[:, None] + nor[:, None] * e[None, :, None], 0.4) * 100).astype(np.int8)
    libre = (obst.reshape(2 * C, 2 * C) < 3) & ~r(B, 2 * C); mur = r(B, 2 * C)
    w, d = np.meshgrid(np.arange(-1.2, 1.21, 0.6), np.arange(0.8, 5.4, 0.75)); nu, al, fac = (np.zeros((T, 2), np.uint8) for _ in range(3))
    for k, sg in ((0, 1), (1, -1)):
        Q = P[:, None] + nor[:, None] * (sg * d.ravel())[None, :, None] + tan[:, None] * w.ravel()[None, :, None]
        li, vi = lis(libre, Q, 0.5), lis(nd, Q, 0.4) < 0.06
        nu[:, k], al[:, k] = np.round(li.mean(1) * 100), np.round((li & vi).mean(1) * 100)
        e = np.arange(0.5, 25.1, 0.5); Q = P[:, None] + nor[:, None] * (sg * e)[None, :, None]; m = lis(mur, Q, 0.5); fac[:, k] = np.where(m.any(1), e[m.argmax(1)] * 10, 255)
    its = np.clip(its / np.maximum(N[:, :, 1:7].sum(2), 1), 0, 65535).astype(np.uint16)
    np.savez_compressed(os.path.join(sortie, cle + ".npz"), a=D["a"].astype(np.float32), b=D["b"].astype(np.float32), src=D["src"], nat=D["nat"], pg=D["pg"], pd=D["pd"], nc=nc.astype(np.uint16), aire=parc["aire"], bati=parc["bati"],
                        N=N, hm=hm, veg=veg, dur=dur, mul=mul, it=its, rel=rel, nd=ndc, nu=nu, al=al, fac=fac)
    return (f"{n} lignes, {L.sum() / 1000:.1f} km, {len(dalles)} dalles, {poids / 1e6:.0f} Mo, {lus / 1e6:.0f} M points ; vecteurs et images {t1 - t0:.0f} s, attente du réseau {att:.0f} s, total {time.time() - t0:.0f} s ; "
            f"fichier {os.path.getsize(os.path.join(sortie, cle + '.npz')) / 1e6:.1f} Mo")


def tout(sortie, blocs):
    import gzip
    os.makedirs(sortie, exist_ok=True); range_ = compile_()
    osm = json.loads(gzip.open(os.path.join(ICI, "releves", "osm_barrieres.json.gz")).read())
    for b in blocs:
        if os.path.exists(os.path.join(sortie, b + ".npz")):
            continue
        for essai in (1, 2):
            try:
                print(b, bloc(b, sortie, range_, osm), flush=True)
                break
            except Exception as e:
                print(b, "ECHEC", essai, repr(e)[:300], flush=True); traceback.print_exc()
                for f in os.listdir(sortie):
                    if f.startswith("dalle") or f == b + ".npz":
                        os.remove(os.path.join(sortie, f))
