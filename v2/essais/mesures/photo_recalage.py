"""Rattacher une photo de rue aux volumes de la BD TOPO : murs tournés vers l'objectif, dessin de ces murs dans l'image, recherche de la pose qui fait coïncider les deux.
Partagé par facades_photos.py (ouvertures) et couleurs_photos.py (couleurs)."""
import math
import numpy as np
import cv2, shapely
from photo_geometrie import Photo

CHAMPS = ["cleabs", "construction_legere", "hauteur", "altitude_minimale_sol", "altitude_minimale_toit", "altitude_maximale_toit", "nombre_d_etages", "usage_1", "nature", "nombre_de_logements", "materiaux_des_murs", "date_d_apparition"]


def _wfs(b):
    import json, urllib.parse, urllib.request
    q = dict(SERVICE="WFS", VERSION="2.0.0", REQUEST="GetFeature", TYPENAMES="BDTOPO_V3:batiment", SRSNAME="EPSG:2154", OUTPUTFORMAT="application/json", BBOX=",".join(f"{c:.1f}" for c in b) + ",EPSG:2154")
    F = json.loads(urllib.request.urlopen(urllib.request.Request("https://data.geopf.fr/wfs/ows?" + urllib.parse.urlencode(q), headers={"User-Agent": "mesure-batiments/1.0"}), timeout=60).read())["features"]
    return np.array([shapely.geometry.shape(f["geometry"]) for f in F], object), {c: [f["properties"].get(c) for f in F] for c in CHAMPS}


def murs(gpkg, x, y, r=45):
    """Bâtiments proches et façades tournées vers le point : (indice du bâtiment, A, B). gpkg : la BD TOPO du département, ou « wfs » pour un essai sans elle."""
    if gpkg == "wfs":
        g, v = _wfs((x - r, y - r, x + r, y + r))
    else:
        import pyogrio
        m, _, g, v = pyogrio.raw.read(gpkg, layer="batiment", bbox=(x - r, y - r, x + r, y + r), columns=CHAMPS); g = shapely.from_wkb(g); v = dict(zip(list(m["fields"]), v))
    W, B = [], []; nul = lambda q: q is None or q != q
    for k, w in enumerate(shapely.force_2d(g)):
        p = shapely.get_parts(w)[0]; h = v["hauteur"][k]; h = 4.0 if nul(h) or not h else float(h); z = v["altitude_minimale_sol"][k]; z = 0.0 if nul(z) else float(z)
        zt = v["altitude_minimale_toit"][k]; zt = float(zt) if not nul(zt) and 2 < zt - z < 40 else z + h; c = p.centroid
        B.append(dict(cleabs=v["cleabs"][k], h=h, z=z, zt=zt, etages=None if nul(v["nombre_d_etages"][k]) else int(v["nombre_d_etages"][k]), usage=v["usage_1"][k], leger=str(v["construction_legere"][k]) in ("True", "1", "true"), aire=p.area,
                      nature=v["nature"][k], logements=None if nul(v["nombre_de_logements"][k]) else int(v["nombre_de_logements"][k]), murs=str(v["materiaux_des_murs"][k] or ""), annee=str(v["date_d_apparition"][k] or "")[:4], x=c.x, y=c.y))
        co = np.asarray(shapely.geometry.polygon.orient(p.simplify(0.4), 1.0).exterior.coords)
        for a, b in zip(co[:-1], co[1:]):
            n = np.array([b[1] - a[1], a[0] - b[0]])
            if np.hypot(*n) > 0.5 and n @ (np.array([x, y]) - a) > -0.5 * np.hypot(*n):
                W.append((k, a, b))
    return B, W


def rendu(ph, B, W, w, h):
    """Masque des volumes vus par la photo : numéro de façade + 1, la plus proche devant."""
    M = np.zeros((h, w), np.int32); sx, sy = w / ph.W, h / ph.H; O = []
    for i, (k, a, b) in enumerate(W):
        n = max(2, int(np.hypot(*(b - a)) / 1.5)); s = np.linspace(0, 1, n + 1)[:, None]; L = a + (b - a) * s
        P = np.vstack([np.column_stack([L, np.full(n + 1, B[k]["z"] - 0.2)]), np.column_stack([L[::-1], np.full(n + 1, B[k]["zt"])])]); D = P - ph.p; d = np.hypot(D[:, 0], D[:, 1])
        if d.min() > 45:
            continue
        x, y, th = ph.pixel(D)
        if ph.genre == "tour":
            if np.ptp(x) > ph.W / 2:
                x = np.where(x < ph.W / 2, x + ph.W, x)
        elif (th > math.radians(75)).any():
            q = th <= math.radians(75)
            if q.sum() < 3:
                continue
            x, y = x[q], y[q]
        O.append((float(np.median(d)), i, np.column_stack([x * sx, y * sy]).round().astype(np.int32)))
    for d, i, p in sorted(O, key=lambda o: -o[0]):
        cv2.fillPoly(M, [p], i + 1)
        if ph.genre == "tour" and p[:, 0].max() > w:
            cv2.fillPoly(M, [p - [w, 0]], i + 1)
    return M


def recale(taille, x, y, cap, plein, vide, B, W, g, champ):
    """Cherche dx, dy, cap, tangage, hauteur, roulis qui font coïncider volumes et image. plein : masque « bâtiment » (h, w), vide : ciel et sol. taille : (hauteur, largeur) de la photo.
    Rend la correction, l'altitude et le cap de départ, et le recouvrement avant et après."""
    w, h = 192, 192 * taille[0] // taille[1]; plein, vide = (cv2.resize(m.astype(np.uint8), (w, h), interpolation=cv2.INTER_NEAREST) > 0 for m in (plein, vide))
    sol = float(np.median([b["z"] for b in B])); zc = min(B, key=lambda b: abs(b["z"] - sol))["z"] + (2.4 if g == "tour" else 1.5); petit = np.zeros((taille[0], taille[1], 3), np.uint8)

    def note(p):
        ph = Photo(petit, x + p[0], y + p[1], zc + p[4], cap + p[2], g, champ, p[3], p[5]); m = rendu(ph, B, W, w, h) > 0
        i = (m & plein).sum(); u = ((m & (vide | plein)) | plein).sum(); return i / max(1, u) - 0.004 * math.hypot(p[0], p[1]) - 0.002 * abs(p[2]) - 0.01 * abs(p[4]) - 0.002 * abs(p[5])
    t0 = 0.0 if g != "large" else 6.0; best = np.array([0, 0, 0, t0, 0.0, 0.0]); av = note(best); s0 = av
    if g != "tour":                                            # vélo ou téléphone penché : essaie plusieurs roulis avant de chercher le reste
        best = max((best + [0, 0, 0, d, 0, r] for r in (-14, -9, -4, 0, 4, 9, 14) for d in (-4, 0, 4)), key=note); s0 = note(best)
    for pas in ((2.5, 2.5, 4, 3, 0.5, 4), (1.2, 1.2, 2, 1.5, 0.3, 2), (0.5, 0.5, 1, 0.8, 0.15, 1)):
        for tour in range(3):
            mieux = False
            if tour == 0 and pas[0] > 1:                       # d'abord le déplacement, sur une grille
                for a in np.arange(-2, 3) * pas[0]:
                    for b in np.arange(-2, 3) * pas[1]:
                        q = best + [a, b, 0, 0, 0, 0]
                        if math.hypot(q[0], q[1]) <= 6 and (n := note(q)) > s0:
                            s0, prov, mieux = n, q, True
                if mieux:
                    best = prov
            for k in range(6 if g != "tour" else 5):
                for sg in (-1, 1):
                    q = best.copy(); q[k] += sg * pas[k]
                    if math.hypot(q[0], q[1]) <= 6 and abs(q[2]) <= 8 and abs(q[3] - t0) <= 9 and abs(q[4]) <= 1 and abs(q[5]) <= 18 and (n := note(q)) > s0 + 1e-4:
                        s0, best, mieux = n, q, True
            if not mieux:
                break
    return best, zc, float(av), float(s0)


# décalage habituel de la position donnée par l'appareil, le long de sa route (mètres, vers l'avant) : retard du GPS des caméras de vélo, position de l'antenne de la voiture
AVANCE = {"HERO5 Black": -2.0, "HERO13 Black": -2.0, "FDR-X3000": -1.5, None: -2.0, "QooCam 3 Ultra": 1.5}


def affine(image, x, y, cap, route, p, zc, plein, vide, B, W, g, champ, appareil=None):
    """Glisse la pose le long de la rue jusqu'à ce que les limites entre maisons tombent sur les changements de couleur.
    Dans une rue de maisons accolées de même hauteur, les silhouettes (recale) ne disent pas de quelle maison il s'agit ; la couleur, si. route : cap de la route (degrés).
    Rend la pose, le recouvrement, et la part de la variation de couleur expliquée par les bâtiments, avant et après."""
    w, h = 256, 256 * image.shape[0] // image.shape[1]; plein, vide = (cv2.resize(m.astype(np.uint8), (w, h), interpolation=cv2.INTER_NEAREST) > 0 for m in (plein, vide)); petit = np.zeros((image.shape[0], image.shape[1], 3), np.uint8)
    I = cv2.cvtColor(cv2.resize(image, (w, h), interpolation=cv2.INTER_AREA), cv2.COLOR_RGB2LAB).astype(np.float32); X = np.stack([I[..., 0] * 100 / 255 * 0.35, I[..., 1] - 128, I[..., 2] - 128], -1); a = math.radians(route); av = np.array([math.sin(a), math.cos(a)]); qui = np.array([0] + [k + 1 for k, _, _ in W]); mu = AVANCE.get(appareil, 0.0); memo = {}

    def note(q):
        c = tuple(np.round(q, 2))
        if c in memo:
            return memo[c]
        m = qui[rendu(Photo(petit, x + q[0], y + q[1], zc + q[4], cap + q[2], g, champ, q[3], q[5]), B, W, w, h)]; d = m > 0; i, u = (d & plein).sum(), ((d & (vide | plein)) | plein).sum(); iou = i / max(1, u); k = d & plein; v, e = X[k], m[k]; r = 0.0
        if len(v) > 300:
            n, seuil = np.bincount(e), 0.012 * len(v); garde = n[e] >= max(40, seuil); v, e = v[garde], e[garde]; G = np.unique(e)
            if len(G) > 1:
                t = np.abs(v - np.median(v, 0)).sum(); s = sum(np.abs(v[e == b] - np.median(v[e == b], 0)).sum() for b in G); r = 1 - (s / max(1, len(v) - 25 * len(G))) / max(1e-6, t / len(v))
        l = (q[0] * av[0] + q[1] * av[1] - mu) / 3.0; memo[c] = (iou + 0.9 * r - 0.012 * l * l - 0.002 * abs(q[2]) - 0.01 * abs(q[4]), iou, r); return memo[c]
    p = np.array(p, float); n0 = note(p); long = p[0] * av[0] + p[1] * av[1]; tr = p[:2] - long * av; E = []
    for d in np.arange(-7, 7.01, 0.7):
        for c in (-2.0, 0.0, 2.0):
            q = p.copy(); q[:2] = tr + d * av; q[2] = np.clip(p[2] + c, -8, 8); E.append((note(q)[0], tuple(q)))
    best, s = p, n0[0]
    for _, q in sorted(E, reverse=True)[:3]:                   # descente depuis les trois meilleures positions
        q = np.array(q); sq = note(q)[0]
        for pas in ((0.7, 0.7, 1.0, 1.0), (0.35, 0.35, 0.5, 0.5)):
            for _ in range(4):
                mieux = False
                for k in range(4):
                    for sg in (-1, 1):
                        t = q.copy()
                        if k < 2:
                            t[:2] += sg * pas[k] * (av if k == 0 else np.array([av[1], -av[0]]))
                        else:
                            t[k] += sg * pas[k]
                        if math.hypot(t[0], t[1]) <= 8.5 and abs(t[2]) <= 9 and (n := note(t)[0]) > sq + 1e-4:
                            sq, q, mieux = n, t, True
                if not mieux:
                    break
        if sq > s:
            s, best = sq, q
    n1 = note(best); return best, float(n1[1]), (round(float(n0[2]), 3), round(float(n1[2]), 3))
