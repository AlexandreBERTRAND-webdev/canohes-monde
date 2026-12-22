"""Le lointain : relief et image de tout le département et de ses voisins, pour voir le Canigou depuis Perpignan et la mer depuis les Albères.
Usage : python v2/departement/lointain.py <communs> <sortie>

Deux niveaux emboîtés, en Lambert-93 :
- « pres »  : 196 x 140 km au pas de 100 m, photo à 48 m par pixel (lointain.webp) ;
- « loin »  : 520 x 420 km au pas de 500 m, photo à 256 m par pixel (lointain_loin.webp), pour l'horizon vu d'avion ;
- une photo plus fine, sans relief à elle, pour la plaine et la côte : 49 km de côté à 12 m par pixel (lointain_plaine.webp). On y lit les parcelles.

Sources : RGE ALTI (IGN, licence ouverte Etalab) dans le département et sa bordure ; Copernicus DEM GLO-30 et son masque d'eau ailleurs ;
BD ORTHO (IGN) dans le département ; ailleurs Sentinel-2 cloudless 2016 d'EOX (CC BY 4.0), recalée sur les couleurs de la BD ORTHO.
Les téléchargements sont gardés dans <communs>/lointain/ : une deuxième exécution ne redemande rien."""
import io
import json
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

import numpy as np
from PIL import Image
from scipy import ndimage as ndi

ICI = os.path.dirname(os.path.abspath(__file__))
RACINE = os.path.dirname(os.path.dirname(ICI))
sys.path.insert(0, os.path.join(RACINE, "v2", "generateur"))

PRES = dict(x0=556000, y0=6100000, x1=752000, y1=6240000, pas=100, px=48.0)
LOIN = dict(x0=380000, y0=5960000, x1=900000, y1=6380000, pas=500, px=256.0)
PLAINE = dict(x0=661000, y0=6146000, x1=710152, y1=6195152, px=12.0)
DEP = (590000, 6132000, 720000, 6207000)                        # emprise des données IGN fines
WMS_IGN = "https://data.geopf.fr/wms-r"
WMS_EOX = "https://tiles.maps.eox.at/wms"
COP = "/vsicurl/https://copernicus-dem-30m.s3.amazonaws.com/{n}/{f}"
T0 = time.time()


def journal(*a):
    print(f"[{time.time() - T0:5.0f} s]", *a, flush=True)


# ---- téléchargements ----
def telecharge(url, essais=6, attente=180):
    for i in range(essais):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "jumeau-66/2"})
            with urllib.request.urlopen(req, timeout=attente) as r:
                return r.read()
        except Exception as e:
            print("  nouvel essai", i, type(e).__name__, e, file=sys.stderr, flush=True)
            time.sleep(min(60, 4 * 2 ** i))
    raise RuntimeError("téléchargement impossible : " + url[:200])


def garde(dossier, nom, fabrique):
    """Résultat intermédiaire gardé sur le disque."""
    f = os.path.join(dossier, nom + ".npy")
    if not os.path.exists(f):
        a = fabrique()
        np.save(f, a)
        journal("reçu", nom, a.shape)
    return np.load(f)


def carte_wms(url, couche, bb, w, h, fmt, crs="EPSG:2154", version="1.3.0"):
    p = dict(SERVICE="WMS", VERSION=version, REQUEST="GetMap", LAYERS=couche, STYLES="", BBOX=",".join(f"{v:.3f}" for v in bb), WIDTH=w, HEIGHT=h, FORMAT=fmt)
    p["CRS" if version == "1.3.0" else "SRS"] = crs
    return telecharge(url + "?" + urllib.parse.urlencode(p))


def pave(bb, res, tuile):
    """Découpe une emprise en tuiles : (ligne, colonne, hauteur, largeur, emprise)."""
    L, H = round((bb[2] - bb[0]) / res), round((bb[3] - bb[1]) / res)
    for r in range(0, H, tuile):
        for c in range(0, L, tuile):
            h, w = min(tuile, H - r), min(tuile, L - c)
            yield r, c, h, w, (bb[0] + c * res, bb[3] - (r + h) * res, bb[0] + (c + w) * res, bb[3] - r * res)


def image_ign(bb, res):
    """BD ORTHO. Au-delà de 25 m par pixel le serveur rend une autre mosaïque (satellite) : on demande donc 20 m."""
    im = np.zeros((round((bb[3] - bb[1]) / res), round((bb[2] - bb[0]) / res), 3), np.uint8)
    for r, c, h, w, b in pave(bb, res, 1250):
        d = carte_wms(WMS_IGN, "ORTHOIMAGERY.ORTHOPHOTOS", b, w, h, "image/jpeg")
        im[r:r + h, c:c + w] = np.asarray(Image.open(io.BytesIO(d)).convert("RGB"))
    return im


def relief_ign(bb, res):
    z = np.full((round((bb[3] - bb[1]) / res), round((bb[2] - bb[0]) / res)), np.nan, np.float32)
    for r, c, h, w, b in pave(bb, res, 1300):
        for essai in range(5):
            d = carte_wms(WMS_IGN, "ELEVATION.ELEVATIONGRIDCOVERAGE.HIGHRES", b, w, h, "image/x-bil;bits=32")
            if len(d) == w * h * 4:
                break
            time.sleep(5 * 2 ** essai)
        else:
            raise RuntimeError("relief IGN illisible")
        z[r:r + h, c:c + w] = np.frombuffer(d, "<f4").reshape(h, w)
    z[z < -50] = np.nan
    return z


def image_eox(zone, res):
    """Sentinel-2 cloudless 2016 (EOX, CC BY 4.0), ramenée en Lambert-93."""
    from pyproj import Transformer
    vers = Transformer.from_crs(2154, 3857, always_xy=True)
    t = np.linspace(0, 1, 40)
    xs, ys = zone["x0"] + t * (zone["x1"] - zone["x0"]), zone["y0"] + t * (zone["y1"] - zone["y0"])
    bx, by = vers.transform(np.r_[xs, xs, xs * 0 + zone["x0"], xs * 0 + zone["x1"]], np.r_[ys * 0 + zone["y0"], ys * 0 + zone["y1"], ys, ys])
    rm = res * 1.36                                            # 1 m au sol vaut environ 1,36 m en Mercator à cette latitude
    bb = (bx.min() - 5 * rm, by.min() - 5 * rm)
    L, H = int((bx.max() - bb[0]) / rm) + 6, int((by.max() - bb[1]) / rm) + 6
    bb = bb + (bb[0] + L * rm, bb[1] + H * rm)
    im = np.zeros((H, L, 3), np.uint8)
    for r, c, h, w, b in pave(bb, rm, 1500):
        d = carte_wms(WMS_EOX, "s2cloudless_3857", b, w, h, "image/jpeg", "EPSG:3857", "1.1.1")
        im[r:r + h, c:c + w] = np.asarray(Image.open(io.BytesIO(d)).convert("RGB"))
    gx, gy = centres(zone, res)
    mx, my = vers.transform(gx.ravel(), gy.ravel())
    pos = [((bb[3] - my) / rm - 0.5).reshape(gx.shape), ((mx - bb[0]) / rm - 0.5).reshape(gx.shape)]
    return np.stack([ndi.map_coordinates(im[..., k], pos, order=1, mode="nearest") for k in range(3)], -1)


def copernicus(zone, res, eau=False):
    """Copernicus DEM (moyenne dans la maille) ou son masque d'eau (0 terre, 1 mer, 2 lac, 3 rivière), en Lambert-93, ligne 0 = nord."""
    import rasterio
    from pyproj import Transformer
    from rasterio.enums import Resampling
    from rasterio.transform import from_origin
    from rasterio.warp import reproject
    vers = Transformer.from_crs(2154, 4326, always_xy=True)
    xs, ys = np.linspace(zone["x0"], zone["x1"], 30), np.linspace(zone["y0"], zone["y1"], 30)
    lo, la = vers.transform(*[a.ravel() for a in np.meshgrid(xs, ys)])
    H, L = round((zone["y1"] - zone["y0"]) / res), round((zone["x1"] - zone["x0"]) / res)
    res_z = np.zeros((H, L), np.uint8 if eau else np.float32)
    if eau:
        res_z[:] = 1                                           # pas de dalle : pleine mer
    sortie = from_origin(zone["x0"], zone["y1"], res, res)
    env = dict(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR", CPL_VSIL_CURL_ALLOWED_EXTENSIONS=".tif", GDAL_HTTP_MAX_RETRY="5", GDAL_HTTP_RETRY_DELAY="3")
    with rasterio.Env(**env):
        for a in range(int(np.floor(la.min())), int(np.floor(la.max())) + 1):
            for o in range(int(np.floor(lo.min())), int(np.floor(lo.max())) + 1):
                n = f"Copernicus_DSM_COG_10_N{a:02d}_00_{'E' if o >= 0 else 'W'}{abs(o):03d}_00_DEM"
                f = f"AUXFILES/{n[:-4]}_WBM.tif" if eau else n + ".tif"
                try:
                    src = rasterio.open(COP.format(n=n, f=f))
                except rasterio.errors.RasterioIOError:
                    continue                                   # dalle de pleine mer, absente du catalogue
                with src:
                    k = max(1, int(res / 60))                  # lecture réduite : aperçus du COG
                    b = src.read(1, out_shape=(src.height // k, src.width // k), resampling=Resampling.nearest if eau else Resampling.average)
                    t = src.transform * src.transform.scale(src.width / b.shape[1], src.height / b.shape[0])
                    tmp = np.full((H, L), 255 if eau else np.nan, res_z.dtype)
                    reproject(b, tmp, src_transform=t, src_crs=src.crs, dst_transform=sortie, dst_crs="EPSG:2154", src_nodata=None, dst_nodata=255 if eau else np.nan,
                              resampling=Resampling.nearest if eau else Resampling.average if res > 45 * k else Resampling.bilinear)
                    m = tmp != 255 if eau else np.isfinite(tmp)
                    res_z[m] = tmp[m]
    return res_z


# ---- grilles ----
def centres(zone, res):
    x = np.arange(zone["x0"] + res / 2, zone["x1"], res)
    y = np.arange(zone["y1"] - res / 2, zone["y0"], -res)
    return np.meshgrid(x, y)


def bloc_stat(a, k, f):
    H, L = a.shape[0] // k * k, a.shape[1] // k * k
    return f(a[:H, :L].reshape(H // k, k, L // k, k), axis=(1, 3))


def aux_noeuds(a, k):
    """Raster fin (k mailles par pas, ligne 0 = nord) vers les noeuds de la grille (ligne 0 = sud).
    Les crêtes gardent leur hauteur : moyenne tirée vers le maximum, presque entièrement aux sommets."""
    b = np.pad(a, k // 2, mode="edge")
    moy, haut = bloc_stat(b, k, np.mean), bloc_stat(b, k, np.max)
    pente = np.clip((haut - moy) / 60, 0, 1)
    sommet = moy >= ndi.maximum_filter(moy, 3)
    return (moy + (haut - moy) * np.where(sommet, 0.95, 0.45) * pente)[::-1]


def distance_rive(eau, res):
    """Distance signée à la rive, en m : positive dans l'eau."""
    return ndi.distance_transform_edt(eau) * res - ndi.distance_transform_edt(~eau) * res


def fondu(gx, gy, bb, large):
    """1 à l'intérieur de l'emprise, 0 au bord, en `large` m."""
    d = np.minimum.reduce([gx - bb[0], bb[2] - gx, gy - bb[1], bb[3] - gy])
    t = np.clip(d / large, 0, 1)
    return t * t * (3 - 2 * t)


def relief_pres(dos):
    """Relief au pas de 100 m : IGN dans le département, Copernicus autour ; rive en distance signée."""
    r = 25
    cop = garde(dos, "cop_pres", lambda: copernicus(PRES, 50))
    cop = np.repeat(np.repeat(cop, 2, 0), 2, 1)                # 25 m, comme l'IGN
    ign = garde(dos, "ign_z", lambda: relief_ign(DEP, r))
    gx, gy = centres(PRES, r)
    i, j = round((PRES["y1"] - DEP[3]) / r), round((DEP[0] - PRES["x0"]) / r)
    fen = np.s_[i:i + ign.shape[0], j:j + ign.shape[1]]
    pris = np.isfinite(ign)
    p = fondu(gx[fen], gy[fen], DEP, 3000) * np.clip(ndi.distance_transform_edt(pris) * r / 1500, 0, 1)   # l'Espagne et la mer manquent au relief IGN
    cop[fen] = np.where(pris, np.nan_to_num(ign) * p + cop[fen] * (1 - p), cop[fen])
    eau = garde(dos, "eau_pres", lambda: copernicus(PRES, 50, eau=True))
    grande = (eau == 1) | (eau == 2)
    grande = ndi.binary_opening(grande, iterations=1)
    rive = distance_rive(grande, 50)
    z = np.repeat(np.repeat(grande & (eau == 1), 2, 0), 2, 1)
    cop[z] = np.minimum(cop[z], 0)
    k = PRES["pas"] // r
    return aux_noeuds(cop, k), aux_moyenne(rive, PRES["pas"] // 50)


def aux_moyenne(a, k):
    """Raster fin vers les noeuds, moyenne simple."""
    return bloc_stat(np.pad(a, k // 2, mode="edge"), k, np.mean)[::-1]


def relief_loin(dos):
    z = garde(dos, "cop_loin", lambda: copernicus(LOIN, 125))
    eau = garde(dos, "eau_loin", lambda: copernicus(LOIN, 125, eau=True))
    mer = (eau == 1)
    z[mer] = np.minimum(z[mer], 0)
    k = LOIN["pas"] // 125
    return aux_noeuds(z, k), aux_moyenne(distance_rive(ndi.binary_opening(mer | (eau == 2)), 125), k)


# ---- image du sol ----
def quantiles(a, m):
    return [np.quantile(a[..., c][m], np.linspace(0.005, 0.995, 60)) for c in range(3)]


def accorde(src, m_src, ref, m_ref, img):
    """Donne à `img` (couleurs de la famille de `src`) les couleurs de `ref` : mêmes quantiles par canal, courbe lissée."""
    qs, qr = quantiles(src, m_src), quantiles(ref, m_ref)
    res = np.empty(img.shape, np.float32)
    for c in range(3):
        x, y = np.maximum.accumulate(qs[c]) + np.arange(60) * 1e-3, ndi.gaussian_filter1d(qr[c], 2, mode="nearest")
        res[..., c] = np.interp(img[..., c], np.r_[0, x, 255], np.r_[min(y[0], 6), y, max(y[-1], 250)])
    return res


def flou(a, m, s):
    """Moyenne large d'une image là où le masque est vrai, prolongée ailleurs."""
    p = ndi.gaussian_filter(m.astype(np.float32), s) + 1e-4
    return np.stack([ndi.gaussian_filter(a[..., c] * m, s) / p for c in range(3)], -1)


def image_pres(dos, rive):
    """BD ORTHO du département, prolongée par Sentinel-2 aux mêmes couleurs. L'écart de teinte restant au bord est étalé sur 25 km."""
    res = PRES["px"]
    s2 = garde(dos, "s2_pres", lambda: image_eox(PRES, res)).astype(np.float32)
    fine = garde(dos, "ortho", lambda: image_ign(DEP, 20.0))
    H, L = s2.shape[:2]
    gx, gy = centres(PRES, res)
    gx, gy = gx[:H, :L], gy[:H, :L]
    # réduction propre de 20 m à 48 m : flou puis lecture
    li, co = (DEP[3] - gy) / 20 - 0.5, (gx - DEP[0]) / 20 - 0.5
    ortho = np.stack([ndi.map_coordinates(ndi.gaussian_filter(fine[..., c].astype(np.float32), 0.9), [li, co], order=1, mode="nearest") for c in range(3)], -1)
    dep = departement(gx.shape, res)
    noir = ortho.min(-1) > 250                                  # hors couverture : blanc
    dep &= ~ndi.binary_dilation(noir, iterations=3)
    d = lit_noeuds(rive, PRES, gx, gy)
    terre = d < -100
    base = accorde(s2, dep & terre, ortho, dep & terre, s2)
    ecart = flou(ortho - base, dep & terre, 60)                 # différence de teinte à grande échelle
    loin = np.exp(-ndi.distance_transform_edt(~dep) * res / 12000)[..., None]
    base += np.clip(ecart, -40, 40) * loin
    p = np.clip(ndi.distance_transform_edt(dep) * res / 2500, 0, 1)[..., None]
    im = ortho * p + base * (1 - p)
    return eau_unie(im, d, gx, gy), (s2, dep & terre, ortho)


def eau_unie(im, d, gx, gy):
    """La couleur de l'eau est calculée dans le jeu ; ici un bleu uni évite les reflets et les dalles de la photo et déborde un peu sur la rive."""
    p = np.clip((d + 20) / 90, 0, 1)[..., None]
    return im * (1 - p) + np.array([38, 78, 92], np.float32) * p


def image_loin(dos, rive, ref):
    s2p, m, ortho = ref
    s2 = garde(dos, "s2_loin", lambda: image_eox(LOIN, LOIN["px"])).astype(np.float32)
    gx, gy = centres(LOIN, LOIN["px"])
    gx, gy = gx[:s2.shape[0], :s2.shape[1]], gy[:s2.shape[0], :s2.shape[1]]
    return eau_unie(accorde(s2p, m, ortho, m, s2), lit_noeuds(rive, LOIN, gx, gy) + 60, gx, gy)


def image_plaine(dos, rive, im):
    """BD ORTHO à 12 m par pixel ; fondue dans l'image à 48 m avant le bord du département, donc sans raccord visible en Espagne ni dans l'Aude."""
    z, res = PLAINE, PLAINE["px"]
    fine = garde(dos, f"ortho_plaine_{res:.0f}", lambda: image_ign((z["x0"], z["y0"], z["x1"], z["y1"]), res)).astype(np.float32)
    gx, gy = centres(z, res)
    li, co = (PRES["y1"] - gy) / PRES["px"] - 0.5, (gx - PRES["x0"]) / PRES["px"] - 0.5
    large = np.stack([ndi.map_coordinates(im[..., c], [li, co], order=1, mode="nearest") for c in range(3)], -1)
    dep = departement(gx.shape, res, z) & ~ndi.binary_dilation(fine.min(-1) > 250, iterations=3)
    p = np.clip(ndi.distance_transform_edt(dep) * res / 2500, 0, 1)[..., None]
    return eau_unie(fine * p + large * (1 - p), lit_noeuds(rive, PRES, gx, gy), gx, gy)


def departement(forme, res, zone=PRES):
    from rasterio import features
    from rasterio.transform import from_origin
    from shapely.geometry import shape
    g = shape(json.load(open(os.path.join(RACINE, "dept", "departement66.geojson")))["geometry"]).buffer(4500)
    return features.rasterize([(g, 1)], out_shape=forme, transform=from_origin(zone["x0"], zone["y1"], res, res), fill=0, dtype="uint8") > 0


def lit_noeuds(a, zone, gx, gy):
    return ndi.map_coordinates(a, [(gy - zone["y0"]) / zone["pas"], (gx - zone["x0"]) / zone["pas"]], order=1, mode="nearest")


# ---- grain du sol ----
# trois carrés de 5 km de BD ORTHO : plaine agricole, forêt et maquis, haute montagne
MODELES = [(679500, 6164500), (661000, 6163000), (652000, 6152500)]
COTE_DETAIL = 768                                              # pixels, pour 3 900 m : le motif se répète


def raccorde(a, n):
    """Rend une image répétable : la bande qui dépasse de n pixels est fondue sur le bord opposé."""
    m = a.shape[0] - n
    t = np.linspace(0, 1, m)[:, None]
    t = t * t * (3 - 2 * t)
    b = a[:n].copy()
    b[:m] = a[:m] * t + a[n:n + m] * (1 - t)
    c = b[:, :n].copy()
    c[:, :m] = b[:, :m] * t.T + b[:, n:n + m] * (1 - t.T)
    return c


def grain(dos):
    """Ce que la photo à 48 m par pixel ne montre pas : parcelles, chemins, arbres, éboulis. Écart de clarté par rapport au flou, 128 = aucun."""
    n, res = COTE_DETAIL, 3900 / COTE_DETAIL
    plus = n // 4
    can = []
    for k, (x, y) in enumerate(MODELES):
        bb = (x, y, x + (n + plus) * res, y + (n + plus) * res)
        im = garde(dos, f"grain_{k}_{x}_{y}", lambda: image_ign(bb, res)).astype(np.float32)[:n + plus, :n + plus]
        l = np.maximum(im @ np.array([0.3, 0.59, 0.11], np.float32), 12) / 255
        l = raccorde((l ** 2.2) / ndi.gaussian_filter(l ** 2.2, 48 / res, mode="reflect") - 1, n)
        l = np.clip(l - l.mean(), -1.2, 1.2)
        can.append(l / max(l.std(), 1e-3) * 0.30)              # même contraste pour les trois sols
    return np.stack(can, -1) * 0.5 * 255 + 128


# ---- écriture ----
def code_relief(z, dz):
    """Altitude en pas de dz m, prédite par les trois voisins déjà lus (gauche + bas - diagonale), reste en zigzag, octets faibles puis forts :
    deux fois plus petit que des entiers bruts une fois compressé."""
    q = np.clip(np.round(z / dz), 0, 65535).astype(np.int32)
    p = np.zeros_like(q)
    p[0, 1:] = q[0, :-1]
    p[1:, 0] = q[:-1, 0]
    p[1:, 1:] = q[1:, :-1] + q[:-1, 1:] - q[:-1, :-1]
    r = q - p
    v = ((r << 1) ^ (r >> 31)).astype(np.uint32)
    return np.concatenate([(v & 255).ravel(), (v >> 8).ravel()]).astype(np.uint8)


def allege(z):
    """Hors du département, on ne voit le relief que de loin : un peu lissé, il pèse deux fois moins."""
    dep = departement(z.shape, PRES["pas"])[::-1]
    p = np.clip((ndi.distance_transform_edt(~dep) * PRES["pas"] - 1000) / 5000, 0, 1)
    return z * (1 - p) + ndi.gaussian_filter(z, 1.0) * p


def niveau(zone, z, rive, dz, pas_rive):
    q = np.where(z > 1000, 2.0, np.where(z > 300, 1.0, dz))        # le demi-mètre ne compte que dans la plaine
    lisse = np.round(z / q) * q
    rive = np.clip(rive, -80 * pas_rive, 80 * pas_rive)
    return dict(x0=zone["x0"], y0=zone["y0"], pas=zone["pas"], nx=z.shape[1], ny=z.shape[0], dz=dz, h=code_relief(np.maximum(lisse, 0), dz),
                pas_rive=pas_rive, rive=np.clip(np.round(rive / pas_rive), -127, 127).astype(np.int8).ravel(), image=zone["image"])


def ecrit_image(im, chemin, qualite):
    a = np.clip(im, 0, 255).astype(np.uint8)
    Image.fromarray(a).save(chemin, quality=qualite, method=6)
    journal(os.path.basename(chemin), a.shape, f"{os.path.getsize(chemin) / 1e6:.2f} Mo")


def main():
    communs, sortie = sys.argv[1:3]
    dos = os.path.join(communs, "lointain")
    os.makedirs(dos, exist_ok=True)
    os.makedirs(sortie, exist_ok=True)
    import export
    zp, rp = relief_pres(dos)
    zl, rl = relief_loin(dos)
    journal("relief", zp.shape, round(float(zp.max())), zl.shape, round(float(zl.max())))
    zp = allege(zp)
    PRES["image"], LOIN["image"] = "lointain.webp", "lointain_loin.webp"
    im, ref = image_pres(dos, rp)
    ecrit_image(im, os.path.join(sortie, PRES["image"]), 85)
    PLAINE["image"] = "lointain_plaine.webp"
    ecrit_image(image_plaine(dos, rp, im), os.path.join(sortie, PLAINE["image"]), 52)
    ecrit_image(image_loin(dos, rl, ref), os.path.join(sortie, LOIN["image"]), 80)
    ecrit_image(grain(dos), os.path.join(sortie, "lointain_detail.webp"), 62)
    ent = dict(v=2, detail="lointain_detail.webp", sources="IGN RGE ALTI et BD ORTHO, Copernicus DEM GLO-30, Sentinel-2 cloudless 2016 par EOX (CC BY 4.0)",
               plaine=PLAINE, pres=niveau(PRES, zp, rp, 0.5, 10), loin=niveau(LOIN, zl, rl, 1.0, 50))
    f = os.path.join(sortie, "lointain.bin")
    export.conteneur(ent, f)
    journal("lointain.bin", f"{os.path.getsize(f) / 1e6:.2f} Mo")


if __name__ == "__main__":
    main()
