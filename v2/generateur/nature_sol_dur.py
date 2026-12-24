"""Sols durs lus pour de vrai, 2 m par pixel : bitume, sol clair maçonné, gravier, terre, végétal.

Chaque pixel est mesuré sur l'orthophoto IGN à 50 cm (couleurs et infrarouge) et sur le laser (hauteur, grain), puis comparé au bitume des routes voisines,
car la lumière change d'un secteur à l'autre. Un petit réseau appris une fois pour toutes (nature_sol_modele.npz, écrit par v2/essais/mesures/sols_apprend.py
sur des blocs des neuf territoires) donne une probabilité à chaque matière. L'OCS GE 2024 et les parkings relevés (communs/) pèsent ensuite dans la balance.
Toutes les plaques vont de -MARGE à COTE + MARGE, ligne 0 = nord, comme dans nature_outils."""
import json, os
import numpy as np
from scipy import ndimage as ndi
from contexte import COTE, MARGE
from nature_outils import L, actif, niveau, plaque

ICI = os.path.dirname(os.path.abspath(__file__))
BIT, CLA, GRA, TER, VEG = range(5)                               # matières du modèle
NB = 5
IMAGES = {"rvb": "ORTHOIMAGERY.ORTHOPHOTOS", "irc": "ORTHOIMAGERY.ORTHOPHOTOS.IRC"}      # 50 cm par pixel, marge comprise
GOUDRON = ("Route à 1 chaussée", "Route à 2 chaussées", "Rond-point", "Bretelle", "Type autoroutier")
# étiquettes « surface » d'OpenStreetMap -> matière
SURFACES = {**dict.fromkeys(("asphalt", "chipseal", "paved", "tarmac"), BIT),
            **dict.fromkeys(("concrete", "concrete:plates", "concrete:lanes", "paving_stones", "sett", "cobblestone", "unhewn_cobblestone", "tiles", "stone", "bricks", "marble"), CLA),
            **dict.fromkeys(("gravel", "fine_gravel", "compacted", "pebblestone", "grass_paver"), GRA),
            **dict.fromkeys(("unpaved", "dirt", "ground", "earth", "sand", "mud", "clay"), TER), **dict.fromkeys(("grass",), VEG)}


# ---------------------------------------------------------------- lecture

def images(D, XO, YO):
    """Télécharge ce qui manque des images à 50 cm du bloc dans le dossier D. Appelé par donnees.py ; ici en secours pour des données plus anciennes."""
    import io, sys, time, urllib.parse
    sys.path.insert(0, os.path.dirname(os.path.dirname(ICI)))
    import fetch
    from PIL import Image
    for nom, couche in IMAGES.items():
        f = os.path.join(D, f"v_sol_{nom}.jpg")
        if os.path.exists(f):
            continue
        p = dict(SERVICE="WMS", VERSION="1.3.0", REQUEST="GetMap", LAYERS=couche, STYLES="", CRS="EPSG:2154", BBOX=f"{XO - MARGE},{YO - MARGE},{XO + COTE + MARGE},{YO + COTE + MARGE}", WIDTH=2 * L, HEIGHT=2 * L, FORMAT="image/jpeg")
        for essai in range(6):
            try:
                o = fetch.get(fetch.WMSR + "?" + urllib.parse.urlencode(p))
                im = Image.open(io.BytesIO(o)); im.load()
                assert im.size == (2 * L, 2 * L)
                break
            except Exception as e:
                print(f"image {nom} : nouvel essai", essai, e, file=sys.stderr); time.sleep(5 * 2 ** essai)
        else:
            raise RuntimeError(f"image {nom} indisponible")
        open(f + ".part", "wb").write(o); os.replace(f + ".part", f)


def _moy(a, k):
    n, m = a.shape[0] // k, a.shape[1] // k
    return a[:n * k, :m * k].reshape(n, k, m, k, *a.shape[2:]).mean((1, 3), dtype=np.float32)


def _bandes(f, *A, k=4, l=800):
    """Applique f à des bandes de lignes (8 lignes de débord) et recolle les résultats réduits de k : peu de mémoire."""
    R = []
    for r in range(0, A[0].shape[0], l):
        h = min(8, r); v = f(*[np.asarray(a[r - h:r + l + 8]) for a in A])
        R.append([q[h // k:h // k + min(l, A[0].shape[0] - r) // k] for q in v])
    return [np.concatenate(q) for q in zip(*R)]


def mesures(ctx):
    """(n, n, F) mesures par pixel de 2 m, hauteur du sursol, indice de végétation (infrarouge), clarté."""
    from PIL import Image
    images(ctx.D, ctx.XO, ctx.YO)
    lis = lambda nom: np.asarray(Image.open(os.path.join(ctx.D, f"v_sol_{nom}.jpg")).convert("RGB"))

    def couleurs(p, q):
        p = p.astype(np.float32) / 255; g = p.mean(-1)
        fin = np.abs(g - ndi.uniform_filter(g, 3))
        return _moy(p, 4), _moy(q[..., 0].astype(np.float32) / 255, 4), np.sqrt(np.maximum(_moy(g * g, 4) - _moy(g, 4) ** 2, 0)), _moy(fin, 4)
    c, i, e2, fin = _bandes(couleurs, lis("rvb"), lis("irc"))
    s = c.sum(-1) + 1e-3; cl = s / 3; nd = (i - c[..., 0]) / (i + c[..., 0] + 1e-3)
    ro, ve = (c[..., 0] - c[..., 2]) / s, (2 * c[..., 1] - c[..., 0] - c[..., 2]) / s
    fl = lambda a, k: ndi.uniform_filter(a, k, mode="nearest")
    ec = lambda a, k: np.sqrt(np.maximum(fl(a * a, k) - fl(a, k) ** 2, 0))

    def laser(m):
        n = m.shape[0] // 4
        return np.median(m.reshape(n, 4, -1, 4).transpose(0, 2, 1, 3).reshape(n, -1, 16), -1), np.minimum(_moy(np.abs(m - ndi.uniform_filter(m, 3)), 4), 0.5)
    hm, r2 = _bandes(laser, ctx.mnh)
    F = [cl, ro, ve, nd, i, e2, fin, fl(cl, 3), fl(nd, 3), fl(ro, 3), fl(cl, 7), fl(nd, 7), ec(cl, 5), ec(nd, 5), fl(e2, 5), fl(fin, 5), np.clip(hm, -1, 6), r2, fl(r2, 5)]
    # bitume de référence du quartier : couleur moyenne des routes goudronnées à 100 m à la ronde, ramenée vers une valeur moyenne là où il n'y en a pas
    rt = goudron(ctx) & (hm < 0.6) & (cl > 0.24) & (nd < 0.12)
    po = ndi.gaussian_filter(rt.astype(np.float32), 50, mode="nearest") + 1e-3
    for a, defaut in ((cl, 0.56), (ro, 0.03), (nd, 0.02)):
        m = float(np.median(a[rt])) if rt.sum() > 400 else defaut
        F.append(a - (ndi.gaussian_filter(np.where(rt, a, 0).astype(np.float32), 50, mode="nearest") + 1e-3 * m) / po)
    return np.stack(F, -1).astype(np.float32), hm, nd, cl


def goudron(ctx, plus=1.2):
    """Milieu des routes goudronnées au sol."""
    return plaque([g.buffer(plus) for g, p in ctx.couche("troncon_de_route") if p.get("nature") in GOUDRON and actif(p) and niveau(p) == 0])


def osm(ctx):
    """Objets OpenStreetMap qui décrivent un sol (communs/osm_sols.geojson)."""
    return ctx.couche("osm_sols", True)


def parkings(ctx):
    """Parkings relevés qui touchent le bloc : [(géométrie locale, propriétés)], voir v2/departement/parkings.py."""
    return ctx.couche("parkings", True)


def ocsge(ctx):
    """Plaque OCS GE 2024 : (rang par pixel, clés « couverture|usage »)."""
    f = os.path.join(ctx.COM, "ocsge_2m.tif"); n = L // 2
    if not os.path.exists(f):
        return np.zeros((n, n), np.uint8), [""]
    import rasterio
    from rasterio.windows import from_bounds
    with rasterio.open(f) as d:
        w = from_bounds(ctx.XO - MARGE, ctx.YO - MARGE, ctx.XO + COTE + MARGE, ctx.YO + COTE + MARGE, d.transform)
        return d.read(1, window=w, boundless=True, fill_value=0, out_shape=(n, n)), json.loads(d.tags()["cles"])


# ---------------------------------------------------------------- modèle

_M = None


def probabilites(X):
    """Réseau à deux couches : mesures (..., F) -> probabilité des cinq matières."""
    global _M
    if _M is None:
        _M = dict(np.load(os.path.join(ICI, "nature_sol_modele.npz")))
    f = X.reshape(-1, X.shape[-1]); R = []
    for a in range(0, len(f), 200000):
        h = np.clip((f[a:a + 200000] - _M["moyenne"]) / _M["ecart"], -6, 6)
        k = 0
        while f"w{k}" in _M:
            h = h @ _M[f"w{k}"] + _M[f"b{k}"]
            if f"w{k + 1}" in _M:
                h = np.maximum(h, 0)
            k += 1
        h -= h.max(1, keepdims=True); e = np.exp(h); R.append((e / e.sum(1, keepdims=True)).astype(np.float32))
    return np.concatenate(R).reshape(*X.shape[:-1], NB)
