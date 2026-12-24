"""Mesure sur tout le département : que devient chaque parking réel dans le jeu publié, et que vaut l'OCS GE 2024 de l'IGN pour le remplacer.
Usage (GitHub Actions) : python sols_departement.py <communs> <dossier des .sol publiés> <osm.geojson> <ocsge.gpkg> <parkings500.json> <sortie>"""
import collections, glob, json, os, sys
import numpy as np
import pyogrio
import shapely
from rasterio import features
from rasterio.transform import from_origin
from shapely.strtree import STRtree
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sols_outils import NOMS, geojson

com, dsol, fosm, focs, f500, sortie = sys.argv[1:7]
os.makedirs(sortie, exist_ok=True)
BIT, GRA = 10, 9
print("couches OCS GE :", pyogrio.list_layers(focs).tolist())
couche = next(l for l, _ in pyogrio.list_layers(focs) if "OCCUPATION" in l.upper())
print("champs :", list(pyogrio.read_info(focs, layer=couche)["fields"]))

# ---------------------------------------------------------------- parkings réels, trois sources
osm = geojson(fosm)
A = [(shapely.make_valid(g), p) for g, p in osm if p.get("amenity") == "parking" and p["genre"] == "surface"]
pts = [(g, p) for g, p in osm if p.get("amenity") == "parking" and p["genre"] == "point"]
print("OSM : parkings en surface", len(A), "; en point", len(pts), "; places dessinées", sum(p.get("amenity") == "parking_space" for _, p in osm), "; allées parking_aisle", sum(p.get("service") == "parking_aisle" for _, p in osm))
print("OSM parkings, genre :", collections.Counter(p.get("parking", "?") for _, p in A).most_common(12))
print("OSM parkings, revêtement :", collections.Counter(p.get("surface", "?") for _, p in A).most_common(20))
couvert = lambda p: p.get("parking") in ("underground", "multi-storey", "rooftop", "garage_boxes", "carports", "sheds") or p.get("building") not in (None, "no") or str(p.get("layer", "0")).startswith("-")
SRC = {"osm": [(g, p) for g, p in A if not couvert(p) and g.area > 40],
       "ign500": [(shapely.make_valid(g), p) for g, p in geojson(f500) if p.get("dpt") == "66"],
       "bdtopo": [(shapely.make_valid(shapely.force_2d(g)), p) for g, p in geojson(os.path.join(com, "equipement_de_transport.geojson"), "Parking") if p.get("nature_detaillee") not in ("Parking souterrain", "Parking couvert") and (p.get("etat_de_l_objet") or "En service") == "En service"]}
from shapely.geometry import shape
dep = shape(json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../../dept/departement66.geojson")))["geometry"])
SRC = {k: [(g, p) for g, p in v if dep.contains(g.representative_point())] for k, v in SRC.items()}
for k, v in SRC.items():
    s = np.array([g.area for g, _ in v]); print(f"{k:7s} {len(v):5d} parkings dans le 66, {s.sum() / 1e4:.0f} ha, médiane {np.median(s):.0f} m2")
print("IGN 500, typologie :", collections.Counter(p.get("typologie") for _, p in SRC["ign500"]).most_common())
U = shapely.unary_union([g.buffer(0.01) for v in SRC.values() for g, _ in v])
print(f"surface réunie des trois sources : {U.area / 1e4:.0f} ha ; recouvrement OSM/IGN500 : {shapely.unary_union([g for g, _ in SRC['osm']]).intersection(shapely.unary_union([g for g, _ in SRC['ign500']])).area / 1e4:.0f} ha")
# liste sans doublon : IGN 500, puis OSM et BD TOPO quand moins de la moitié est déjà couverte
liste, geos = [], []
for k in ("ign500", "osm", "bdtopo"):
    ar = STRtree(geos) if geos else None
    neufs = []
    for g, p in SRC[k]:
        if ar is not None and sum(geos[i].intersection(g).area for i in ar.query(g, predicate="intersects")) > 0.5 * g.area:
            continue
        neufs.append(g); liste.append((g, p, k))
    geos += neufs
print("liste sans doublon :", len(liste), collections.Counter(k for *_, k in liste))

# ---------------------------------------------------------------- plaques bloc par bloc
par_bloc = collections.defaultdict(list)
for n, (g, p, k) in enumerate(liste):
    b = g.bounds
    for ix in range(int(b[0] // 2000), int(b[2] // 2000) + 1):
        for iy in range(int(b[1] // 2000), int(b[3] // 2000) + 1):
            par_bloc[f"{ix}_{iy}"].append(n)
H = np.zeros((len(liste), 18), np.int64)                          # pixels de 2 m par nature du jeu
HO = collections.defaultdict(collections.Counter)                 # parking -> classes OCS GE
croise = collections.defaultdict(lambda: np.zeros(18, np.int64))  # (couverture, usage) OCS GE -> natures du jeu, tout le département
temoins = set((os.environ.get("TEMOINS") or "343_3086 343_3087 344_3087 345_3088 353_3079 324_3082 310_3078 351_3088 339_3077").split())
for f in sorted(glob.glob(os.path.join(dsol, "*.sol"))):
    nom = os.path.basename(f)[:-4]; ix, iy = map(int, nom.split("_"))
    sol = np.fromfile(f, np.uint8).reshape(1000, 1000)
    tr = from_origin(ix * 2000, iy * 2000 + 2000, 2, 2)
    m, _, wkb, ch = pyogrio.raw.read(focs, layer=couche, columns=["code_cs", "code_us"], bbox=(ix * 2000, iy * 2000, ix * 2000 + 2000, iy * 2000 + 2000))
    if not len(wkb):
        continue
    G = shapely.from_wkb(wkb); cs, us = ch
    cles = sorted(set(zip(cs, us))); num = {c: i + 1 for i, c in enumerate(cles)}
    o = features.rasterize(((g, num[(a, b)]) for g, a, b in zip(G, cs, us)), out_shape=(1000, 1000), transform=tr, fill=0, dtype="uint16")
    t = np.bincount((o.astype(np.int64) * 18 + np.minimum(sol, 17)).ravel(), minlength=(len(cles) + 1) * 18).reshape(-1, 18)
    for c, i in num.items():
        croise[c] += t[i]
    if nom in temoins:
        np.savez_compressed(os.path.join(sortie, f"ocsge_{nom}.npz"), o=o, cles=np.array(["|".join(c) for c in cles]))
    if nom in par_bloc:
        P = features.rasterize([(liste[n][0], i + 1) for i, n in enumerate(par_bloc[nom])], out_shape=(1000, 1000), transform=tr, fill=0, dtype="uint16")
        for i, n in enumerate(par_bloc[nom]):
            q = P == i + 1
            H[n] += np.bincount(np.minimum(sol[q], 17), minlength=18)
            for c, e in zip(*np.unique(o[q], return_counts=True)):
                HO[n][cles[c - 1] if c else ("?", "?")] += int(e)

# ---------------------------------------------------------------- résultats
S = H.sum(1); ok = S >= 10
part = np.where(ok, H[:, BIT] / np.maximum(S, 1), np.nan)
print(f"\nPARKINGS DANS LE JEU : {ok.sum()} mesurés, {S[ok].sum() * 4 / 1e4:.0f} ha")
print("surface totale par nature :", ", ".join(f"{NOMS[i]} {100 * v / H.sum():.1f} %" for i, v in sorted(enumerate(H.sum(0)), key=lambda t: -t[1]) if v))
print(f"part de surface en bitume : moyenne pondérée {100 * H[:, BIT].sum() / H.sum():.1f} %, médiane {100 * np.nanmedian(part):.1f} %")
for s in (0.1, 0.25, 0.5, 0.8):
    print(f"  parkings avec moins de {100 * s:.0f} % de bitume : {(part[ok] < s).sum()} ({100 * (part[ok] < s).mean():.0f} %)")
dom = H.argmax(1)
print("nature dominante :", ", ".join(f"{NOMS[k]} {v}" for k, v in collections.Counter(dom[ok].tolist()).most_common()))
veg = H[:, [0, 1, 2, 3, 4, 5, 6, 7, 11, 12, 14, 15, 16]].sum(1) / np.maximum(S, 1)
print(f"parkings rendus pour plus de moitié en herbe, friche, terre ou bois : {(veg[ok] > 0.5).sum()} ; en gravier : {(H[ok, GRA] / S[ok] > 0.5).sum()}")
for a, b in ((0, 500), (500, 1500), (1500, 5000), (5000, 1e9)):
    q = ok & (S * 4 >= a) & (S * 4 < b)
    if q.any():
        print(f"  de {a:.0f} à {b:.0f} m2 : {q.sum()} parkings, {100 * H[q, BIT].sum() / H[q].sum():.0f} % de bitume, végétal ou terre dominant {(veg[q] > 0.5).sum()}, gravier dominant {(H[q, GRA] / S[q] > 0.5).sum()}")
co = collections.Counter()
for n in HO:
    for (c, u), e in HO[n].items():
        co[c] += e
print("les mêmes parkings dans l'OCS GE 2024 :", ", ".join(f"{c} {100 * e / sum(co.values()):.1f} %" for c, e in co.most_common(10)))
print("\nOCS GE 2024 contre jeu, tout le département (hectares, puis natures du jeu en %)")
T = collections.defaultdict(lambda: np.zeros(18, np.int64))
for (c, u), v in croise.items():
    T[c] += v
for c, v in sorted(T.items(), key=lambda t: -t[1].sum()):
    print(f"{c:12s} {v.sum() * 4 / 1e4:9.0f} ha :", ", ".join(f"{NOMS[i]} {100 * e / v.sum():.0f}" for i, e in sorted(enumerate(v), key=lambda t: -t[1])[:7] if e > 0.01 * v.sum()))
print("\nimperméable non bâti (CS1.1.1.2) par usage")
for (c, u), v in sorted(croise.items(), key=lambda t: -t[1].sum()):
    if c == "CS1.1.1.2" and v.sum() > 2000:
        print(f"  {u:8s} {v.sum() * 4 / 1e4:7.0f} ha :", ", ".join(f"{NOMS[i]} {100 * e / v.sum():.0f}" for i, e in sorted(enumerate(v), key=lambda t: -t[1])[:6] if e > 0.01 * v.sum()))
b = np.array([v[BIT] for v in T.values()])
print("bitume du jeu, vu par l'OCS GE :", ", ".join(f"{c} {100 * v[BIT] / b.sum():.1f} %" for c, v in sorted(T.items(), key=lambda t: -t[1][BIT])[:8]))
json.dump({"type": "FeatureCollection", "features": [{"type": "Feature", "geometry": json.loads(shapely.to_geojson(shapely.set_precision(g, 0.1, mode="pointwise"))),
           "properties": {"source": k, "aire": round(g.area), "bitume": None if not ok[n] else round(float(part[n]), 3), "jeu": {NOMS[i]: int(v) for i, v in enumerate(H[n]) if v}, "surface": p.get("surface"), "acces": p.get("access"), "capacite": p.get("capacity"), "nom": p.get("name") or p.get("toponyme")}}
           for n, (g, p, k) in enumerate(liste)]}, open(os.path.join(sortie, "parkings_66.geojson"), "w"), ensure_ascii=False)
json.dump({f"{c}|{u}": v.tolist() for (c, u), v in croise.items()}, open(os.path.join(sortie, "croise_ocsge.json"), "w"))
