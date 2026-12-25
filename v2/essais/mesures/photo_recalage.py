"""Rattacher une photo de rue aux volumes de la BD TOPO : murs tournés vers l'objectif, dessin de ces murs dans l'image, recherche de la pose qui fait coïncider les deux.
Partagé par facades_photos.py (ouvertures) et couleurs_photos_a.py et couleurs_photos_b.py (couleurs).
Limite connue : dans une rue de maisons accolées de même hauteur, la silhouette ne dit pas de quelle maison il s'agit ; d'un passage à l'autre, la même clé montre souvent la voisine.
Glisser la pose jusqu'à ce que les limites entre maisons tombent sur les changements de couleur a été essayé (146 photos de maisons vues deux fois) : aucun gain, retiré."""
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
                      nature=v["nature"][k], logements=None if nul(v["nombre_de_logements"][k]) else int(v["nombre_de_logements"][k]), murs=str(v["materiaux_des_murs"][k] or ""), annee=str(v["date_d_apparition"][k] or "")[:4], x=c.x, y=c.y, g=p))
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


NOEUDS = np.arange(-8, 9, 2.0)                                # positions essayées autour du GPS, en mètres (est, nord)


def carte(taille, x, y, cap, plein, vide, B, W, g, champ, p, zc):
    """Recouvrement entre les volumes et l'image à chaque position de NOEUDS x NOEUDS ([nord][est]), le cap remis au mieux à chaque fois, et la correction de cap retenue. p, zc : ce que rend recale() (tangage, hauteur, roulis)."""
    w, h = 192, 192 * taille[0] // taille[1]; plein, vide = (cv2.resize(m.astype(np.uint8), (w, h), interpolation=cv2.INTER_NEAREST) > 0 for m in (plein, vide)); petit = np.zeros((taille[0], taille[1], 3), np.uint8); N, K = np.zeros((len(NOEUDS),) * 2), np.zeros((len(NOEUDS),) * 2); u0 = plein | vide

    def note(dx, dy, dc):
        m = rendu(Photo(petit, x + dx, y + dy, zc + p[4], cap + dc, g, champ, p[3], p[5]), B, W, w, h) > 0; return (m & plein).sum() / max(1, ((m & u0) | plein).sum()) - 0.002 * abs(dc)
    for j, dy in enumerate(NOEUDS):
        for i, dx in enumerate(NOEUDS):
            c = [v for v in dict.fromkeys((float(np.clip(p[2] + d, -10, 10)) for d in (0, -4, 4))) ]; n = [note(dx, dy, v) for v in c]; a = c[int(np.argmax(n))]; b = [a - 2, a + 2]; q = [note(dx, dy, v) for v in b]; k = int(np.argmax(n + q)); N[j, i], K[j, i] = (n + q)[k], (c + b)[k]
    return N, K


def routes(gpkg, x, y, B):
    """Distance (m) de chaque position de NOEUDS x NOEUDS au bord de la chaussée la plus proche (0 : dessus), 99 dans un bâtiment."""
    import pyogrio
    r = 40; m, _, g, v = pyogrio.raw.read(gpkg, layer="troncon_de_route", bbox=(x - r, y - r, x + r, y + r), columns=["largeur_de_chaussee", "nature"]); g = shapely.force_2d(shapely.from_wkb(g)); l = np.array([5.0 if q is None or q != q or q <= 0 else float(q) for q in v[list(m["fields"]).index("largeur_de_chaussee")]])
    X, Y = np.meshgrid(x + NOEUDS, y + NOEUDS); P = shapely.points(X, Y); D = np.full(X.shape, 40.0)
    for a, b in zip(g, l):
        D = np.minimum(D, np.maximum(0, shapely.distance(P, a) - b / 2))
    for q in B:
        D[shapely.contains(q["g"], P)] = 99
    return D
