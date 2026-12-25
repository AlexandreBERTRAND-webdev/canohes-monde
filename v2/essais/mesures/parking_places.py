"""Essai : retrouver le plan réel d'un parking (sens des places, rangées, ombrières solaires, arbres) dans la photo aérienne IGN de 20 cm.
Usage : python -I v2/essais/mesures/parking_places.py <sortie.jpg> x y coté   (pour toute la liste des magasins : parkings_plan.py)
Méthode : 1. sens dominant des arêtes de l'image, modulo 90 degrés ; 2. dans chacun des deux sens, force locale du peigne des lignes blanches (un trait tous les 2,3 à 2,7 m) : là où elle est forte il y a
des places ; 3. grandes taches sombres et bleues sur le parking : ombrières solaires."""
import io, json, math, os, sys, urllib.parse, urllib.request
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi

PAS = 0.2


def lis(u):
    for k in range(4):
        try:
            return urllib.request.urlopen(u, timeout=90).read()
        except Exception:
            if k == 3: raise


def couche(nom, b):
    p = dict(SERVICE="WFS", VERSION="2.0.0", REQUEST="GetFeature", TYPENAMES="BDTOPO_V3:" + nom, OUTPUTFORMAT="application/json", SRSNAME="EPSG:2154", COUNT=5000, BBOX=",".join(map(str, b)) + ",EPSG:2154")
    return json.loads(lis("https://data.geopf.fr/wfs/ows?" + urllib.parse.urlencode(p)))["features"]


def sens(gris, zone):
    """Direction dominante des arêtes, en radians modulo 90 degrés (repère monde), et sa netteté (0..1)."""
    g = ndi.gaussian_filter(gris, 0.7)
    gx, gy = ndi.sobel(g, 1), -ndi.sobel(g, 0)
    m, a = np.hypot(gx, gy) * zone, np.arctan2(gy, gx)
    m = np.minimum(m, np.percentile(m[zone], 97)) * (m > np.percentile(m[zone], 60))
    h, _ = np.histogram((np.degrees(a) % 90)[zone], 180, (0, 90), weights=m[zone])
    h = ndi.gaussian_filter1d(h, 2, mode="wrap")
    k = int(h.argmax())
    return math.radians((k + 0.5) / 2), float((h[k] - np.median(h)) / h[k])


def energie(gris, a, zone, periodes=(2.3, 2.4, 2.5, 2.6, 2.7), fen=8.0):
    """Force du peigne des lignes de places le long de la direction a (0 à 1) : traits clairs et fins, longs de 3 m en travers de a, revenant tous les 2,3 à 2,7 m."""
    H, W = gris.shape
    f = np.clip(gris - ndi.grey_opening(gris, size=(5, 5)), 0, 40)                    # ce qui est clair et large de moins de 80 cm
    n = int(3.0 / PAS) | 1
    noy = np.zeros((n, n), np.float32); c = n // 2
    for t in np.linspace(-c, c, 4 * n):
        noy[int(round(c + t * math.cos(a))), int(round(c + t * math.sin(a)))] = 1
    f = ndi.convolve(f, noy / noy.sum(), mode="constant")
    f = np.clip(f - ndi.uniform_filter(f, int(1.2 / PAS)), 0, None) * zone            # le trait dépasse de son entourage
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32) * PAS
    u, sg = xx * math.cos(a) - yy * math.sin(a), fen / PAS / 3.2
    moy = ndi.gaussian_filter(f, sg) + 0.12
    best, per = np.zeros((H, W), np.float32), np.zeros((H, W), np.float32)
    for p in periodes:
        e = np.ones((H, W), np.float32)
        for k in (1, 2):                                                             # un peigne fin a aussi son double rythme, pas une ondulation de voitures ou d'ombres
            w = 2 * math.pi * k / p
            e *= np.hypot(ndi.gaussian_filter(f * np.cos(w * u), sg), ndi.gaussian_filter(f * np.sin(w * u), sg)) / moy
        e = np.sqrt(e)
        q = e > best; best[q] = e[q]; per[q] = p
    return best * zone, per


def composants(m, mini):
    """Garde les taches de plus de mini m2 ; rend le masque et leurs numéros."""
    lab, k = ndi.label(m)
    if not k:
        return m, lab, []
    A = ndi.sum(m, lab, range(1, k + 1)) * PAS * PAS
    ids = [i + 1 for i in range(k) if A[i] > mini]
    return np.isin(lab, ids), lab, ids


def analyse(b, parking=None, seuil=0.30):
    """Plan d'un parking dans la boîte b (Lambert-93). parking : géométrie shapely du parking (OpenStreetMap ou BD TOPO) ; sans elle, tout ce qui ressemble à de l'enrobé."""
    n, m = int(round((b[2] - b[0]) / PAS)), int(round((b[3] - b[1]) / PAS))
    p = dict(SERVICE="WMS", VERSION="1.3.0", REQUEST="GetMap", LAYERS="ORTHOIMAGERY.ORTHOPHOTOS", STYLES="", CRS="EPSG:2154", BBOX=",".join(map(str, b)), WIDTH=n, HEIGHT=m, FORMAT="image/png")
    im = Image.open(io.BytesIO(lis("https://data.geopf.fr/wms-r?" + urllib.parse.urlencode(p)))).convert("RGB")
    rgb = np.asarray(im).astype(np.float32); gris = rgb.mean(2)

    def peint(G):
        i = Image.new("L", (n, m)); d = ImageDraw.Draw(i)
        for P in G:
            d.polygon([((c[0] - b[0]) / PAS, (b[3] - c[1]) / PAS) for c in P], fill=1)
        return np.asarray(i) > 0
    bat = peint([P[0] for f in couche("batiment", b) if not f["properties"].get("construction_legere") for P in (f["geometry"]["coordinates"] if f["geometry"]["type"] == "MultiPolygon" else [f["geometry"]["coordinates"]])])
    libre = ~ndi.binary_dilation(bat, iterations=int(1.5 / PAS))
    vert = (2 * rgb[..., 1] - rgb[..., 0] - rgb[..., 2]) / np.maximum(rgb.sum(2), 1)
    if parking is None:
        sat = (rgb.max(2) - rgb.min(2)) / np.maximum(rgb.max(2), 1)
        zone = libre & (ndi.gaussian_filter(sat, 8) < 0.17) & (ndi.gaussian_filter(vert, 8) < 0.05)
    else:
        zone = libre & peint([list(q.exterior.coords) for q in (parking.geoms if hasattr(parking, "geoms") else [parking]) if q.geom_type == "Polygon"])
    bleu = (rgb[..., 2] - rgb[..., 0] > 6) & (gris < 95) & (vert < 0.03) & zone                                      # panneaux solaires au-dessus des places : sombres et bleus
    bleu = ndi.binary_opening(ndi.uniform_filter(bleu.astype(np.float32), 5) > 0.6, iterations=8)
    pres = ndi.binary_dilation(bat, iterations=int(9 / PAS))                                                        # au ras d'un bâtiment, une tache sombre et bleue est son ombre
    _, lab, ids = composants(bleu, 60)
    omb = np.isin(lab, [i for i in ids if pres[lab == i].mean() < 0.6])
    arbres = ndi.binary_opening(zone & (ndi.gaussian_filter(vert, 2) > 0.045) & ~omb, iterations=4)
    z2 = zone & ~omb & ~arbres
    r = dict(im=im, bat=bat, zone=zone, omb=omb, arbres=arbres, aire=float(zone.sum() * PAS ** 2), aire_ombrieres=float(omb.sum() * PAS ** 2), aire_arbres=float(arbres.sum() * PAS ** 2), places=[], P=np.zeros_like(zone), sens=None)
    if z2.sum() * PAS ** 2 < 100:
        return r
    a, r["nettete"] = sens(gris, z2)
    E = [energie(gris, a + d, z2) for d in (0, math.pi / 2)]
    for k in (0, 1):                                              # chaque rangée garde son propre sens : le long de la façade ou en travers
        m_, lab, ids = composants(ndi.binary_opening((E[k][0] > seuil) & (E[k][0] >= E[1 - k][0]), iterations=5), 40)
        r["P"] |= m_
        for i in ids:
            q = lab == i
            r["places"].append(dict(sens=round(math.degrees(a + k * math.pi / 2) % 180, 1), aire=round(float(q.sum() * PAS ** 2)), pas=round(float(np.median(E[k][1][q])), 2)))
    r["sens"] = round(math.degrees(a), 1); r["gris"], r["z2"] = gris, z2
    r["ciel"] = [float(v) for v in np.median(rgb[z2 & ~r["P"]], 0)] if (z2 & ~r["P"]).any() else None                 # teinte du sol
    return r


def dessin(r, b, traits=()):
    """Photo à gauche ; à droite places en vert, ombrières en orange, arbres en rose, et des traits [(points, couleur, largeur)]."""
    g = np.asarray(r["im"]).astype(np.float32).copy()
    for q, c in ((r["P"], (0, 255, 0)), (r["omb"], (255, 140, 0)), (r["arbres"], (255, 0, 200))):
        g[q] = g[q] * 0.55 + np.array(c) * 0.45
    im = Image.fromarray(g.astype(np.uint8)); d = ImageDraw.Draw(im)
    for pts, c, l in traits:
        d.line([((x - b[0]) / PAS, (b[3] - y) / PAS) for x, y in pts], fill=c, width=l)
    return im


if __name__ == "__main__":
    f, x, y, cote = sys.argv[1], *map(float, sys.argv[2:5])
    b = (x - cote / 2, y - cote / 2, x + cote / 2, y + cote / 2)
    r = analyse(b)
    s = sum(q["aire"] for q in r["places"])
    print(f"sens {r['sens']} degrés, netteté {r['nettete']:.2f} ; places {s} m2 soit environ {s / 12.5:.0f} ; ombrières {r['aire_ombrieres']:.0f} m2 ; arbres {r['aire_arbres']:.0f} m2", r["places"])
    im = dessin(r, b); T = Image.new("RGB", (im.width * 2, im.height)); T.paste(r["im"], (0, 0)); T.paste(im, (im.width, 0)); T.thumbnail((1900, 1000)); T.save(f, quality=85)
