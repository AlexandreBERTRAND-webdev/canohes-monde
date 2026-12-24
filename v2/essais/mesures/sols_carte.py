"""Essai d'une carte du sol vraie, 2 m par pixel : photo IGN 50 cm (couleurs et infrarouge), grain du laser, OCS GE 2024, parkings relevés.
Usage : sols_carte.py <dossier cache> <dossier des .sol publiés> <dossier OCS GE> <osm_sols.geojson> <parkings500.json> <images> <sortie> bloc [bloc ...]
        variables : SANS=ocs,parkings,photo pour retirer une source (part de chacune dans le résultat) ; APPREND=bloc,bloc pour n'apprendre que sur ces blocs.
Le modèle n'apprend jamais sur les points vérifiés à l'oeil : ses exemples viennent des routes goudronnées et chemins de la BD TOPO, du RPG, de la végétation BD TOPO et des revêtements notés dans OpenStreetMap."""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sols_outils import *
from rasterio import features
from rasterio.transform import from_origin
from scipy import ndimage as ndi
from sklearn.ensemble import HistGradientBoostingClassifier

C, DSOL, DOCS, FOSM, F500, DIM, SOR, *BLOCS = sys.argv[1:]
SANS = set((os.environ.get("SANS") or "").split(","))
APPREND = (os.environ.get("APPREND") or " ".join(BLOCS)).replace(",", " ").split()
os.makedirs(SOR, exist_ok=True); os.makedirs(DIM, exist_ok=True)
BIT, CLA, TER, VEG = range(4)
M, N = 50, 1000                                                   # marge des images, en m ; pixels de sortie


def pl(G, b, res=2, partout=False):
    ix, iy = map(int, b.split("_")); G = [g for g in G if not g.is_empty]
    n = 2000 // res
    return features.rasterize([(g, 1) for g in G], out_shape=(n, n), transform=from_origin(ix * 2000, iy * 2000 + 2000, res, res), fill=0, dtype="uint8", all_touched=partout) > 0 if G else np.zeros((n, n), bool)


def moy(a, k):
    n, m = a.shape[0] // k, a.shape[1] // k
    return a[:n * k, :m * k].reshape(n, k, m, k, *a.shape[2:]).mean((1, 3))


def coupe(a):
    m = M // 2
    return a[m:m + N, m:m + N]


def photo(b, nom, couche):
    f = os.path.join(DIM, f"{b}_{nom}.jpg"); ix, iy = map(int, b.split("_"))
    if not os.path.exists(f):
        image(ix * 2000 - M, iy * 2000 - M, 2000 + 2 * M, 4 * (1000 + M), couche).save(f, quality=95)
    return np.asarray(Image.open(f))                                           # octets : la conversion se fait par bandes, pour tenir dans peu de mémoire


def par_bandes(f, *A, k=4, l=600):
    """Applique f à des bandes de lignes (l multiple de k, avec 8 lignes de débord) et recolle les résultats réduits de k."""
    R = []
    for r in range(0, A[0].shape[0], l):
        h = min(8, r); v = f(*[np.asarray(a[r - h:r + l + 8]) for a in A])
        R.append([q[h // k:h // k + min(l, A[0].shape[0] - r) // k] for q in v])
    return [np.concatenate(q) for q in zip(*R)]


def mesures(b):
    """Une ligne par pixel de 2 m : couleurs, infrarouge, grain de la photo et du laser, à 2 m et à 6-10 m."""
    def couleurs(p, q):
        p = p.astype(np.float32) / 255; g = p.mean(-1)
        return moy(p, 4), moy(q[..., 0].astype(np.float32) / 255, 4), np.sqrt(np.maximum(moy(g * g, 4) - moy(g, 4) ** 2, 0))      # grain à 50 cm dans le pixel de 2 m
    c, i, e2 = par_bandes(couleurs, photo(b, "rvb", "ORTHOIMAGERY.ORTHOPHOTOS"), photo(b, "irc", "ORTHOIMAGERY.ORTHOPHOTOS.IRC"))
    s = c.sum(-1) + 1e-3; cl = s / 3
    ndvi = (i - c[..., 0]) / (i + c[..., 0] + 1e-3)
    fl = lambda a, k: ndi.uniform_filter(a, k)
    ec = lambda a, k: np.sqrt(np.maximum(fl(a * a, k) - fl(a, k) ** 2, 0))
    F = [cl, (c[..., 0] - c[..., 2]) / s, (2 * c[..., 1] - c[..., 0] - c[..., 2]) / s, ndvi, i, e2, fl(cl, 3), fl(ndvi, 3), fl(cl, 7), fl(ndvi, 7), ec(cl, 5), ec(ndvi, 5), fl(e2, 5)]
    F = [coupe(a) for a in F]
    d = f"{C}/d_{b}/"; mnt, mns = np.load(d + "v_mnt.npy", mmap_mode="r"), np.load(d + "v_mns.npy", mmap_mode="r")
    def laser(z, t):
        h = (z - np.repeat(np.repeat(t[::2, ::2], 2, 0), 2, 1)); n = h.shape[0] // 4
        return np.median(h.reshape(n, 4, N, 4).transpose(0, 2, 1, 3).reshape(n, N, 16), -1), np.minimum(moy(np.abs(z - ndi.uniform_filter(z, 3)), 4), 0.5)   # hauteur ; rugosité : enrobé lisse, herbe et broussaille non
    t2 = np.repeat(np.repeat(np.asarray(mnt[150:2150, 150:2150]), 2, 0), 2, 1)
    hm, r2 = par_bandes(laser, mns[300:4300, 300:4300], t2); del t2
    F += [np.clip(hm, -1, 12), r2, ndi.uniform_filter(r2, 5)]
    # enrobé de référence du quartier : couleur médiane des routes goudronnées à 100 m à la ronde ; chaque pixel est comparé à lui
    rt = pl([g.buffer(1.2) for g, p in geojson(d + "troncon_de_route.geojson") if p["nature"] in ("Route à 1 chaussée", "Rond-point", "Bretelle", "Route à 2 chaussées")], b) & (hm < 0.6) & (F[0] > 0.24)
    po = ndi.gaussian_filter(rt.astype(np.float32), 50) + 1e-6
    for a in (F[0], F[1], F[3]):
        F.append(a - (ndi.gaussian_filter(np.where(rt, a, 0).astype(np.float32), 50) + 1e-6 * np.median(a[rt]) if rt.any() else 0) / po)
    return np.stack(F, -1).astype(np.float32), hm, coupe(c)


def exemples(b, X, hm):
    """Étiquettes sûres sans oeil humain."""
    d = f"{C}/d_{b}/"; y = np.full((N, N), -1, np.int8)
    ombre = (X[..., 0] < 0.24)
    veg = geojson(d + "zone_de_vegetation.geojson"); rpg = geojson(d + "rpg.geojson"); osm = [o for o in OSM if o[0].intersects(cadre(b))]
    y[pl([g.buffer(-3) for g, p in veg if p.get("nature") not in ("Vigne", "Verger")] + [g.buffer(-2) for g, p in osm if p["genre"] == "surface" and (p.get("landuse") in ("grass", "village_green") or p.get("natural") in ("scrub", "grassland", "heath") or p.get("leisure") == "garden" or p.get("surface") == "grass")], b)] = VEG
    y[pl([g.buffer(-4) for g, p in rpg if str(p.get("code_group")) in ("16", "17", "18", "19")], b)] = VEG
    y[pl([g.buffer(-4) for g, p in rpg if str(p.get("code_group")) in ("14", "15", "20", "21", "24", "25")], b)] = TER
    route = geojson(d + "troncon_de_route.geojson")
    y[pl([g.buffer(0.8) for g, p in route if p["nature"] in ("Chemin", "Route empierrée")], b, partout=False) & (hm < 0.6)] = TER
    y[pl([g.buffer(-1) for g, p in osm if p["genre"] == "surface" and p.get("surface") in ("concrete", "paving_stones", "sett", "gravel", "fine_gravel", "compacted", "pebblestone", "concrete:plates", "tiles")]
         + [g.buffer(-3) for g, p in CIM if g.intersects(cadre(b))], b) & (hm < 0.6) & (X[..., 3] < 0.12)] = CLA
    y[(pl([g.buffer(1.2) for g, p in route if p["nature"] in ("Route à 1 chaussée", "Rond-point", "Bretelle", "Route à 2 chaussées") and str(p.get("position_par_rapport_au_sol") or "0") == "0"], b)
       | pl([g.buffer(-2) for g, p in osm if p["genre"] == "surface" and p.get("surface") == "asphalt"], b)) & (hm < 0.6)] = BIT
    y[ombre] = -1
    return y


def cadre(b):
    from shapely.geometry import box
    ix, iy = map(int, b.split("_"))
    return box(ix * 2000, iy * 2000, ix * 2000 + 2000, iy * 2000 + 2000)


# part attendue de (bitume, clair, terre, végétal) selon la couverture OCS GE : la photo tranche, l'OCS GE arbitre
AVANT = {"CS1.1.1.1": (.30, .40, .05, .25), "CS1.1.1.2": (.66, .24, .03, .07), "CS1.1.2.1": (.15, .45, .25, .15), "CS1.1.2.2": (.10, .25, .35, .30), "CS1.2.1": (.03, .17, .60, .20),
         "CS2.1.1.1": (.04, .04, .07, .85), "CS2.1.1.2": (.04, .04, .07, .85), "CS2.1.1.3": (.04, .04, .07, .85), "CS2.1.2": (.03, .04, .13, .80), "CS2.1.3": (.02, .03, .70, .25), "CS2.2.1": (.05, .10, .30, .55), "CS2.2.2": (.02, .03, .10, .85)}


def carte(b, X, hm, modele):
    d = f"{C}/d_{b}/"
    P = np.clip(modele.predict_proba(X.reshape(-1, X.shape[-1])).reshape(N, N, 4), 0.02, 1) if "photo" not in SANS else np.full((N, N, 4), 0.25)
    if "ocs" not in SANS:
        z = np.load(f"{DOCS}/ocsge_{b}.npz"); cles = [k.split("|") for k in z["cles"]]
        T = np.array([(.25,) * 4] + [AVANT.get(cs, (.25,) * 4) for cs, _ in cles]); P = P * T[z["o"]]
        us = np.array([""] + [u for _, u in cles]); dur = np.isin(np.array([""] + [c for c, _ in cles]), ("CS1.1.1.2",))[z["o"]]
    else:
        dur = np.zeros((N, N), bool)
    pk = np.zeros((N, N), bool)
    if "parkings" not in SANS:
        mou = lambda p: p.get("surface") in ("gravel", "fine_gravel", "compacted", "unpaved", "dirt", "ground", "grass", "earth", "pebblestone", "sand")
        A = [g for g, p in P500 if g.intersects(cadre(b))] + [g for g, p in OSM if p.get("amenity") == "parking" and p["genre"] == "surface" and p.get("parking", "surface") not in ("underground", "multi-storey", "rooftop") and g.intersects(cadre(b))]
        gr = pl([g for g, p in OSM if p.get("amenity") == "parking" and p["genre"] == "surface" and mou(p) and g.intersects(cadre(b))], b)
        pk = pl(A, b)
        P[pk & ~gr] *= (6, 2, .5, .5); P[gr] *= (.3, 4, 2, .7)
        P[pk & ~gr & (X[..., 3] < 0.12)] *= (1, 1, .1, .1)             # sans feuille à l'infrarouge, un parking n'est ni pelouse ni terre
    P /= P.sum(-1, keepdims=True)
    # un arbre ou une ombrière cache le sol : on lit celui d'autour, et l'arbre reste un arbre posé dessus
    cache = (hm > 1.8) & (pk | dur)
    vu = np.where(cache[..., None], 0, P); poids = ndi.uniform_filter((~cache).astype(np.float32), 9)
    S = np.stack([ndi.uniform_filter(vu[..., k], 9) for k in range(4)], -1) / np.maximum(poids, 0.02)[..., None]
    P = np.where(cache[..., None], S, P)
    P = np.stack([ndi.gaussian_filter(P[..., k], 0.8) for k in range(4)], -1)
    k = P.argmax(-1)
    for v in range(4):                                             # taches de moins de 5 pixels (20 m2) : avalées par leur voisinage
        lab, n = ndi.label(k == v)
        t = np.bincount(lab.ravel()); pt = (t < 5)[lab] & (k == v)
        if pt.any():
            i = ndi.distance_transform_edt(pt, return_distances=False, return_indices=True); k = np.where(pt, k[i[0], i[1]], k)
    a = np.fromfile(os.path.join(DSOL, b + ".sol"), np.uint8).reshape(N, N).copy()
    nat = np.isin(a, (0, 1, 2, 3, 4, 5, 6, 7, 11, 12, 14, 15, 16))
    fixe = np.isin(a, (13, 14, 17))                                # eau, terrain de sport, voie ferrée : on n'y touche pas
    o = a.copy()
    o[~fixe & (k == BIT)] = 10; o[~fixe & (k == CLA)] = 9
    o[~fixe & (k == TER) & ~np.isin(a, (2, 3, 4, 16))] = 2
    ver = ~fixe & (k == VEG) & np.isin(a, (2, 9, 10, 16)); o[ver] = np.where(X[..., 3] > 0.16, 15, 0)[ver]
    # les voies déjà peintes par Routes et le dessous des bâtiments restent tels quels
    rte = pl([g.buffer((float(p.get("largeur_de_chaussee") or 0) or 4) / 2) for g, p in geojson(d + "troncon_de_route.geojson") if p["nature"] not in ("Sentier", "Escalier")] + [g for g, _ in geojson(d + "batiment.geojson")], b); o[rte] = a[rte]
    return o, P, pk


from shapely.geometry import shape
COM = os.path.join(C, "communs")
OSM = [(shapely_g, p) for shapely_g, p in geojson(FOSM)] if os.path.exists(FOSM) else []
P500 = [(g, p) for g, p in geojson(F500) if p.get("dpt") == "66"]
CIM = geojson(os.path.join(COM, "cimetiere.geojson"))
if __name__ == "__main__":
    XT, YT = [], []
    rng = np.random.default_rng(1)
    for b in APPREND:
        X, hm, _ = mesures(b); y = exemples(b, X, hm)
        for k in range(4):
            i = np.nonzero(y.ravel() == k)[0]; i = rng.choice(i, min(len(i), 9000), replace=False) if len(i) else i
            XT.append(X.reshape(-1, X.shape[-1])[i]); YT.append(np.full(len(i), k))
        print(b, "exemples", np.bincount(y[y >= 0], minlength=4))
    XT, YT = np.concatenate(XT), np.concatenate(YT)
    w = 1 / np.bincount(YT, minlength=4).clip(1)[YT]
    mod = HistGradientBoostingClassifier(max_iter=120, learning_rate=0.1, max_leaf_nodes=15, min_samples_leaf=60, l2_regularization=1.0, random_state=0).fit(XT, YT, sample_weight=w / w.mean())
    q = rng.random(len(YT)) < 0.2
    print("reconnaît ses propres exemples à", round(100 * (mod.predict(XT[q]) == YT[q]).mean()), "%")
    for b in BLOCS:
        X, hm, _ = mesures(b); o, P, pk = carte(b, X, hm, mod)
        o.astype(np.uint8).tofile(os.path.join(SOR, b + ".sol"))
        print(b, "parkings", int(pk.sum() * 4), "m2 ; bitume avant", int((np.fromfile(os.path.join(DSOL, b + '.sol'), np.uint8) == 10).sum() * 4), "m2, après", int((o == 10).sum() * 4), "m2")
