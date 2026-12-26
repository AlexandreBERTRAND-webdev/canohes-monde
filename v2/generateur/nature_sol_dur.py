"""Sols durs lus pour de vrai, 2 m par pixel : bitume, sol clair maçonné, gravier, terre, végétal.

Chaque pixel est mesuré sur l'orthophoto IGN à 50 cm (couleurs et infrarouge) et sur le laser (hauteur, grain), puis comparé au bitume des routes voisines,
car la lumière change d'un secteur à l'autre. Un petit réseau appris une fois pour toutes (nature_sol_modele.npz, écrit par v2/essais/mesures/sols_apprend.py
sur des blocs des neuf territoires) donne une probabilité à chaque matière. L'OCS GE 2024 et les parkings relevés (communs/) pèsent ensuite dans la balance.
Toutes les plaques vont de -MARGE à COTE + MARGE, ligne 0 = nord, comme dans nature_outils."""
import json, os
import numpy as np
import shapely
import shapely.geometry
from scipy import ndimage as ndi
from contexte import COTE, MARGE
import nature_sol_surfaces as F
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


def _autour(ctx, nom, loin=6000):
    """Couche commune, sans déplier les objets du département entier : on regarde d'abord où est leur premier point."""
    cle = (nom, "autour")
    if cle not in ctx._couches:
        f = os.path.join(ctx.COM, nom + ".geojson"); r = []; cx, cy = ctx.XO + COTE / 2, ctx.YO + COTE / 2
        for o in json.load(open(f))["features"] if os.path.exists(f) else ():
            c = (o.get("geometry") or {}).get("coordinates")
            while c and isinstance(c[0], list):
                c = c[0]
            if not c or abs(c[0] - cx) > loin or abs(c[1] - cy) > loin:
                continue
            g = shapely.transform(shapely.force_2d(shapely.geometry.shape(o["geometry"])), lambda q: q - np.array([ctx.XO, ctx.YO]))
            if not g.is_empty and g.intersects(ctx.cadre_m):
                r.append((g, o["properties"]))
        ctx._couches[cle] = r
    return ctx._couches[cle]


def osm(ctx):
    """Objets OpenStreetMap qui décrivent un sol (communs/osm_sols.geojson)."""
    return _autour(ctx, "osm_sols")


def parkings(ctx):
    """Parkings relevés qui touchent le bloc : [(géométrie locale, propriétés)], voir v2/departement/parkings.py."""
    return _autour(ctx, "parkings")


def ombrieres(ctx):
    """Ombrières solaires lues sur la photo (communs/parkings_ombrieres.json, posées après le relevé laser) : { id du parking : [(centre, moitié de la longueur, moitié de la largeur, contour)] }."""
    if not hasattr(ctx, "_ombrieres"):
        f = os.path.join(ctx.COM, "parkings_ombrieres.json"); ctx._ombrieres = {}; T = []
        for i, L in (json.load(open(f)) if os.path.exists(f) else {}).items():
            for x, y, a, lo, la in L:
                c = np.array([x - ctx.XO, y - ctx.YO])
                if (np.abs(c - ctx.COTE / 2) < ctx.COTE / 2 + 100).all():
                    u, v = np.array([np.cos(a), np.sin(a)]) * lo / 2, np.array([-np.sin(a), np.cos(a)]) * la / 2; g = shapely.Polygon([c - u - v, c + u - v, c + u + v, c - u + v])
                    ctx._ombrieres.setdefault(i, []).append((c, u, v, g)); T.append(g)
        if T:                                                    # la BD TOPO en dessine certaines comme des bâtiments : ce ne sont pas des murs, l'ombrière les remplace
            U = shapely.union_all(T).buffer(1.5); shapely.prepare(U); B = ctx.couche("batiment"); garde = [o for o in B if not U.intersects(o[0]) or U.intersection(shapely.force_2d(o[0])).area < 0.7 * o[0].area]
            if len(garde) < len(B):
                ctx.journal("bâtiments remplacés par une ombrière :", len(B) - len(garde)); B[:] = garde
    return ctx._ombrieres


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


# ---------------------------------------------------------------- carte

# part attendue de (bitume, clair maçonné, gravier, terre, végétal) selon la couverture OCS GE : la photo tranche, l'OCS GE arbitre
AVANT = {"CS1.1.1.1": (.28, .22, .18, .06, .26), "CS1.1.1.2": (.62, .15, .12, .04, .07), "CS1.1.2.1": (.12, .12, .34, .27, .15), "CS1.1.2.2": (.09, .08, .18, .35, .30), "CS1.2.1": (.03, .05, .15, .57, .20),
         "CS2.1.1.1": (.03, .03, .04, .07, .83), "CS2.1.1.2": (.03, .03, .04, .07, .83), "CS2.1.1.3": (.03, .03, .04, .07, .83), "CS2.1.2": (.02, .02, .05, .13, .78), "CS2.1.3": (.015, .015, .03, .69, .25),
         "CS2.2.1": (.05, .05, .10, .28, .52), "CS2.2.2": (.02, .02, .04, .10, .82)}
SERRE = 0.25                                                     # part de bâti, à 40 m à la ronde, d'un centre-ville ou d'un coeur de village
SANS_AVIS = (.10, .10, .14, .26, .40)
BORD, DOUX, COUPE, BORD_DUR, LOIN, DLOIN = 0, 0, 0, 0, 30.0, 15.0             # ESSAI
PARKING = np.array([[5, .8, .8, .5, .55], [.5, 5, .8, .4, .5], [.35, .5, 4, 1.4, .5], [.3, .4, 1.5, 4, .6], [.4, .4, .8, 1, 4]], np.float32)      # une fois la matière du parking connue


class Lecture:
    """Matière de chaque pixel (k), et ce qui a servi à la lire."""


def lecture(ctx):
    """Lit le bloc une fois (préparation des parkings, puis carte du sol)."""
    if hasattr(ctx, "_sol_dur"):
        return ctx._sol_dur
    from nature_outils import valeurs
    ombrieres(ctx); e = Lecture(); X, e.hm, e.nd, e.cl = mesures(ctx); e.pk = parkings(ctx); e.ids = valeurs([(g, i + 1) for i, (g, _) in enumerate(e.pk)]); P = probabilites(X); del X
    e.o, e.cles = ocsge(ctx); couv = [c.split("|")[0] for c in e.cles]
    e.bati = plaque([g for g, _ in ctx.couche("batiment")]); rue = (valeurs([(g, 1) for g, _ in ctx.couche("cadastre")]) == 0) & (ndi.uniform_filter(e.bati.astype(np.float32), 41) > SERRE)
    A = np.array([AVANT.get(c, SANS_AVIS) for c in couv], np.float32)[e.o]; bord = bords(ctx, e, couv, rue); A[bord] = ((SANS_AVIS, (.20, .10, .14, .20, .36), (.31, .08, .06, .17, .38), (.28, .11, .09, .16, .36), (.38, .09, .07, .14, .32), (.24, .06, .05, .20, .45))[int(DOUX)]); A[rue] = AVANT["CS1.1.1.2"]; P = P * A; P /= P.sum(-1, keepdims=True); del A
    # rue ou place d'un centre serré (domaine public, sans parcelle) : les platanes y poussent dans un sol revêtu, l'OCS GE ne voit que leur feuillage
    e.dur = rue | np.isin(e.o, [i for i, c in enumerate(couv) if c == "CS1.1.1.2"]); e.art = rue | np.isin(e.o, [i for i, c in enumerate(couv) if c.startswith("CS1.1")])
    e.bord = bord
    if BORD_DUR != 1:
        e.dur &= ~(bord & (e.dbat > (DLOIN if BORD_DUR == 2 else -1)))
    for g, p in osm(ctx):                                         # revêtement noté dans OpenStreetMap, hors parkings : il l'emporte
        s = SURFACES.get(p.get("surface"))
        if s is not None and p.get("genre") == "surface" and p.get("amenity") not in ("parking", "parking_space") and p.get("building") in (None, "no") and p.get("leisure") != "swimming_pool" and p.get("natural") is None:
            q = plaque([g]); P[q] *= np.where(np.arange(NB) == s, 12.0, 0.6)
    rou = plaque([g.buffer(max(float(p.get("largeur_de_chaussee") or 0), 3.5) / 2) for g, p in ctx.couche("troncon_de_route") if p.get("nature") in GOUDRON and niveau(p) == 0])
    ref = e.cl[rou & (e.hm < 0.6) & (e.cl > 0.24)]; ref = float(np.median(ref)) if len(ref) > 300 else 0.56; e.ref = ref
    e.matiere, e.age, e.sur = np.zeros(len(e.pk), np.int8), np.full(len(e.pk), 0.5), np.zeros(len(e.pk))
    (connus, zones), e.zones = matieres_connues(), {}; f = os.path.join(ctx.COM, "parkings_places.json"); lu = json.load(open(f)) if e.pk and os.path.exists(f) else {}
    for i, b in enumerate(ndi.find_objects(e.ids, max_label=len(e.pk))):
        p = e.pk[i][1]; s = SURFACES.get(p.get("surface")); e.matiere[i] = connus.get(p["id"], BIT if s is None else s); e.sur[i] = s is not None or p["id"] in connus
        if b is None:
            continue
        ici = e.ids[b] == i + 1; vu = ici & (e.hm[b] < 0.7) & (e.cl[b] > 0.25) & ~rou[b] & ~e.bati[b]
        if vu.sum() < 3 or (vu & (e.nd[b] < 0.12)).sum() < 0.12 * ici.sum() and (e.hm[b] > 1.5)[ici].mean() > 0.5:      # sous les platanes, le sol ne se voit pas : un parking est goudronné, sauf avis contraire d'OpenStreetMap
            P[b] = np.where(ici[..., None], P[b] * PARKING[e.matiere[i]], P[b]); continue
        e.age[i] = np.clip(0.45 + (float(np.median(e.cl[b][vu])) - ref) * 1.6, 0.12, 0.95)
        q = P[b][vu].mean(0); e.sur[i] = q.max(); q = q + q[CLA] * np.array([.35, -.7, .35, 0, 0])      # un parking de béton est rare : ce qui est clair est un vieil enrobé ou de la grave
        if s is None and p["id"] not in connus:
            # des places peintes serrées sur la photo : on ne peint que sur du dur. Des rangées clairsemées ne prouvent rien : des voitures bien rangées sur du sable en donnent autant
            dens = sum(len(r[6]) for r in (lu.get(p["id"]) or {}).get("r", []) if r[7] == "p") * 12.5 / max(e.pk[i][0].area, 1.0); peint = 2.5 * float(np.clip((dens - 0.28) / 0.2, 0, 1)); e.matiere[i] = int((q * (1.9 + peint, 1 + peint / 3, 1, .8, .45)).argmax())
        P[b] = np.where((e.ids[b] == i + 1)[..., None], P[b] * PARKING[e.matiere[i]], P[b])
    e.votes = None
    # un arbre, une ombrière ou une voiture cache le sol : on lit celui d'autour, et l'arbre reste un arbre posé dessus
    cache = ((e.hm > 1.5) | (e.cl < 0.22)) & ((e.ids > 0) | e.dur)
    poids = ndi.uniform_filter((~cache).astype(np.float32), 9)
    S = np.stack([ndi.uniform_filter(np.where(cache, 0, P[..., k]), 9) for k in range(NB)], -1) / np.maximum(poids, 0.02)[..., None]
    P = np.where(cache[..., None], S, P); m = cache & (e.ids > 0); P[m] = (P[m] + 0.02) * PARKING[e.matiere[e.ids[m].astype(int) - 1]]; P /= P.sum(-1, keepdims=True) + 1e-9
    P = np.stack([ndi.gaussian_filter(P[..., k], 0.8) for k in range(NB)], -1)
    k = P.argmax(-1).astype(np.int8); fort = P.max(-1)
    for i, b in enumerate(ndi.find_objects(e.ids, max_label=len(e.pk))):      # dans un parking, seules de vraies plages d'une autre matière restent
        if b is not None:
            m = e.ids[b] == i + 1; p = e.pk[i][1]; k[b] = np.where(m, _plages(k[b], m, e.matiere[i], p["id"] in connus or p.get("surface") in SURFACES), k[b])
    for i, (_, p) in enumerate(e.pk):                             # un parking à moitié goudronné : zones dessinées à l'oeil
        for m, r in zones.get(p["id"], ()):
            z = shapely.Polygon(np.array(r) - (ctx.XO, ctx.YO)); e.zones.setdefault(i, []).append((m, z)); q = plaque([z]) & (e.ids == i + 1) & (k != VEG); k[q] = m
    e.k = k; pk = e.ids > 0; Q = F.accorde(ctx, e, P, pk | rou)    # hors des parkings, déjà décidés d'un seul tenant : une matière par surface, pas par pixel
    q = Q.argmax(0).astype(np.int8); f = Q.max(0); q[(q == BIT) & (f < 0.42)] = GRA; q = F.cours(e, P, q); k = np.where(pk, k, q); fort = np.where(pk, fort, f); k[rou & ~pk] = BIT
    libre = ~pk & ~rou & ~e.bati; k[e.bati & ~pk] = F.MUR; o = dict(garde=lambda k: prouve(e, k), change=libre, durs=(BIT, CLA, GRA), sur=P[..., :3].sum(-1), voie=rou, coupe=(None, rou & (e.dbat > LOIN), rou, rou & ndi.binary_dilation(bord, iterations=3))[int(COUPE)])
    k = F.sans_ilots(k, **o); k = np.where(libre, F.droit(k), k); k = F.sous_les_murs(F.sans_ilots(k, **o), k == F.MUR)
    e.k, e.P = k, fort; ctx._sol_dur = e
    return e


def bords(ctx, e, couv, rue):
    """ESSAI : pixels de sol imperméable de l'OCS GE où l'on ne sait pas : bords de route."""
    from nature_outils import valeurs
    us = [c.split("|")[-1] for c in e.cles]; m = np.isin(e.o, [i for i, c in enumerate(couv) if c == "CS1.1.1.2"]) & ~rue & (e.ids == 0); e.dbat = ndi.distance_transform_edt(~e.bati) * 2
    e.public = valeurs([(g, 1) for g, _ in ctx.couche("cadastre")]) == 0; e.route = np.isin(e.o, [i for i, u in enumerate(us) if u.startswith("US4.1.1")]); loin = e.dbat > LOIN
    return m & {0: False, 1: e.public, 2: loin, 3: e.public | loin, 4: e.route, 5: e.route & (e.public | loin), 6: e.route | loin, 7: e.route | e.public | loin}[int(BORD)]


def plante(e):
    """Vert au soleil dans l'infrarouge ; un arbre au-dessus d'un sol imperméable (OCS GE) ne prouve pas de terre à son pied."""
    return (e.nd > 0.2) & (e.cl > 0.3 * e.ref) & ~(e.dur & (e.hm > 1.5))


def prouve(e, k):
    """Pixels d'un massif, d'une haie ou d'un arbre que l'infrarouge montre au soleil : un petit îlot vert qui en est fait reste."""
    vert = (k == VEG) & plante(e); lab, n = ndi.label(vert, F.HUIT)
    return (np.bincount(lab.ravel(), minlength=n + 1) >= F.MASSIF)[lab] & vert


def _plages(k, m, s, connu=False):
    """Dans le parking m de matière s : garde les îlots plantés d'au moins 16 m2 et les plages d'un autre sol d'au moins 160 m2 ; 600 m2 si la matière du parking est
    connue (des bus blancs ou des camions passent pour du gravier)."""
    r = np.full(k.shape, s, np.int8)
    for v in range(NB):
        if v == s:
            continue
        q = ndi.binary_opening(m & (k == v), np.ones((2, 2))); lab, n = ndi.label(q)
        if n:
            r[(np.bincount(lab.ravel()) >= (4 if v == VEG else 150 if connu else 40))[lab] & q] = v
    return r


_CONNUS = None


def matieres_connues():
    """({ parking : matière }, { parking : [(matière, contour)] }), décidées une fois pour tout le département (donnees66/parkings_matiere.json, écrit par v2/essais/mesures/sols_parkings.py)."""
    global _CONNUS
    if _CONNUS is None:
        f = os.path.join(ICI, "donnees66", "parkings_matiere.json"); d = json.load(open(f)) if os.path.exists(f) else {}; _CONNUS = d.get("matiere", {}), d.get("zones", {})
    return _CONNUS


def clair(ctx, e, dense):
    """Un sol clair maçonné est-il un dallage (19) ou du béton (18) ? Places, centres serrés et abords des maisons : dallage ; zones d'activité, dépôts, écoles : béton."""
    us = [c.split("|")[-1] for c in e.cles]; r = np.full(e.k.shape, 19, np.uint8)
    r[np.isin(e.o, [i for i, u in enumerate(us) if u.startswith(("US2", "US3", "US4", "US1", "US5"))]) & (dense < 0.36)] = 18
    r[plaque([g for g, p in osm(ctx) if p.get("genre") == "surface" and (p.get("highway") == "pedestrian" or p.get("place") == "square" or p.get("surface") in ("paving_stones", "sett", "cobblestone", "tiles", "stone", "bricks"))])] = 19
    r[plaque([g for g, p in osm(ctx) if p.get("genre") == "surface" and str(p.get("surface")).startswith("concrete")])] = 18
    return r


def carte(ctx, a, libre):
    """Pose les sols lus sur la carte des natures `a` (numéros du jeu), là où `libre` : jamais sur l'eau, une culture ou un bois."""
    e = lecture(ctx); k = e.k; pk = e.ids > 0
    pres = ndi.distance_transform_edt(~(e.bati | goudron(ctx, 2.5))) * 2
    zone = libre & (e.art | pk | (pres < 9))
    a[zone & (k == BIT)] = 10
    c = clair(ctx, e, ctx._nature_dense); q = zone & (k == CLA); a[q] = c[q]
    a[zone & (k == GRA)] = 9
    a[zone & (k == TER) & ~np.isin(a, (2, 3, 4, 7, 8, 11))] = 16
    a[zone & (k == VEG) & np.isin(a, (2, 8, 9, 10, 16, 18, 19))] = 15
    a[pk & libre & (k == VEG) & ~np.isin(a, (0, 1, 12, 15))] = 15
    return a
