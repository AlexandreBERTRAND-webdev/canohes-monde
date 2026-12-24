"""Plan réel des parkings des grandes enseignes : sens des rangées, nombre de places, ombrières, arbres, comparés à ce que dit OpenStreetMap (allées, capacité). Planches à regarder.
Usage : python v2/essais/mesures/parkings_plan.py <magasins.json> <osm.json.gz> <communs> <sortie> [nombre de magasins au plus]"""
import gzip, json, math, os, sys
from concurrent.futures import ProcessPoolExecutor
import numpy as np
import shapely
from shapely.geometry import LineString, Point, Polygon, box, shape
from shapely.strtree import STRtree
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import parking_places as PP  # noqa: E402
from PIL import Image, ImageDraw, ImageFont  # noqa: E402

M, OSM, COM, S = json.load(open(sys.argv[1])), json.load(gzip.open(sys.argv[2], "rt")), sys.argv[3], sys.argv[4]
NB = int(sys.argv[5]) if len(sys.argv) > 5 else 400
PK = []
for o in OSM:
    if o["g"] == "parking" and "s" in o and o["t"].get("amenity") == "parking" and o["t"].get("parking") not in ("underground", "multi-storey", "rooftop"):
        PK.append((shapely.unary_union([Polygon(r).buffer(0) for r in o["s"] if len(r) > 3]), "osm", o["t"]))
for q in json.load(open(os.path.join(COM, "equipement_de_transport.geojson")))["features"]:
    if q["properties"].get("nature") == "Parking" and q["geometry"]["type"].endswith("Polygon") and "souterrain" not in str(q["properties"].get("nature_detaillee")):
        PK.append((shapely.make_valid(shapely.force_2d(shape(q["geometry"]))), "bdtopo", {}))
T = STRtree([q[0] for q in PK])
AL = [LineString(o["l"]) for o in OSM if o["g"] == "allee" and o["t"].get("service") == "parking_aisle" and len(o["l"]) > 1]; TA = STRtree(AL)
PL = [Point(*o["p"]) for o in OSM if o["g"] == "parking" and o["t"].get("amenity") == "parking_space"]
police = ImageFont.load_default()


def un(m):
    try:
        e, bt = m.get("entree"), m["batiment"]
        r = max(25.0, math.sqrt(bt["aire"]) * 0.75)
        ks = [k for k in T.query(Point(m["x"], m["y"]).buffer(r + 60)) if PK[k][0].distance(Point(m["x"], m["y"])) < r + 45]
        g = shapely.unary_union([PK[k][0] for k in ks])
        x0, y0, x1, y1 = g.union(Point(m["x"], m["y"]).buffer(r)).bounds
        x0, y0, x1, y1 = max(x0, m["x"] - 170), max(y0, m["y"] - 170), min(x1, m["x"] + 170), min(y1, m["y"] + 170)
        b = tuple(round(v) for v in (x0 - 5, y0 - 5, x1 + 5, y1 + 5)); g = g.intersection(box(*b))
        q = PP.analyse(b, g)
        surf = sum(p["aire"] for p in q["places"])
        fiche = dict(nom=m["nom"], enseigne=m["enseigne"], bloc=m["bloc"], x=m["x"], y=m["y"], batiment=bt["aire"], parking=round(q["aire"]), sens=q["sens"], nettete=round(q.get("nettete", 0), 2), places_m2=surf, places=round(surf / 12.5),
                     ombrieres=round(q["aire_ombrieres"]), arbres=round(q["aire_arbres"]), sol=q.get("ciel"), pas=[p["pas"] for p in q["places"]], sens_places=[(p["sens"], p["aire"]) for p in q["places"]])
        # contrôle 1 : allées d'OpenStreetMap ; contrôle 2 : capacité déclarée, seulement si le parking entier est dans l'image
        A = [AL[k].intersection(g) for k in TA.query(g)]
        ec, lo = [], []
        for a in A:
            for l in (a.geoms if hasattr(a, "geoms") else [a]):
                if l.geom_type == "LineString" and l.length > 12 and q["sens"] is not None:
                    C = np.asarray(l.coords); d = (math.degrees(math.atan2(*(C[-1] - C[0])[::-1])) - q["sens"]) % 90
                    ec.append(min(d, 90 - d)); lo.append(l.length)
        fiche["allees_osm"] = round(sum(lo)); fiche["ecart_allees"] = round(float(np.average(ec, weights=lo)), 1) if lo else None
        caps = [(int(PK[k][2]["capacity"]), PK[k][0]) for k in ks if str(PK[k][2].get("capacity", "")).isdigit()]
        if caps and all(c[1].within(box(*b)) for c in caps) and len([k for k in ks if PK[k][1] == "osm"]) == len(caps):
            fiche["capacite_osm"] = sum(c[0] for c in caps)
        traits = [(list(l.coords), (255, 255, 0), 2) for a in A for l in (a.geoms if hasattr(a, "geoms") else [a]) if l.geom_type == "LineString"]
        if e:
            u = (-math.sin(e["cap"]) * e["l"] / 2, math.cos(e["cap"]) * e["l"] / 2)
            traits += [([(e["x"] - u[0], e["y"] - u[1]), (e["x"] + u[0], e["y"] + u[1])], (0, 255, 255), 9), ([(e["x"], e["y"]), (e["x"] + 12 * math.cos(e["cap"]), e["y"] + 12 * math.sin(e["cap"]))], (0, 255, 255), 5)]
        j = m.get("jeu")
        if j and j["l"]:
            u = (-math.sin(j["cap"]) * j["l"] / 2, math.cos(j["cap"]) * j["l"] / 2)
            traits += [([(j["x"] - u[0], j["y"] - u[1]), (j["x"] + u[0], j["y"] + u[1])], (255, 0, 255), 9), ([(j["x"], j["y"]), (j["x"] + 14 * math.cos(j["cap"]), j["y"] + 14 * math.sin(j["cap"]))], (255, 0, 255), 5)]
        im = PP.dessin(q, b, traits); im.thumbnail((470, 440))
        V = Image.new("RGB", (474, 460), "black"); V.paste(im, (0, 16)); ImageDraw.Draw(V).text((3, 2), f"{m['nom'][:26]} {m['bloc']} {round(m['x'])} {round(m['y'])} p{fiche['places']} o{fiche['ombrieres']} e{fiche['ecart_allees']}", fill="white", font=police)
        return fiche, V
    except Exception as ex:
        return dict(nom=m["nom"], bloc=m["bloc"], erreur=repr(ex)), None


if __name__ == "__main__":
    G = [m for m in M if m["nature"] == "magasin" and m["enseigne"] and (m.get("batiment") or {}).get("aire", 0) > 350 and (m.get("parking") or {}).get("aire", 0) > 200]
    G.sort(key=lambda m: math.hypot(m["x"] - 687000, m["y"] - 6174000)); G = G[:NB]
    with ProcessPoolExecutor(4) as X:
        R = list(X.map(un, G))
    json.dump([r[0] for r in R], open(os.path.join(S, "parkings.json"), "w"), ensure_ascii=False)
    V = [r[1] for r in R if r[1]]
    for k in range(0, len(V), 12):
        P = Image.new("RGB", (4 * 474, 3 * 460))
        for i, v in enumerate(V[k:k + 12]):
            P.paste(v, (i % 4 * 474, i // 4 * 460))
        P.save(os.path.join(S, f"planche_{k // 12:02d}.jpg"), quality=78)
    F = [r[0] for r in R if "erreur" not in r[0]]
    print(len(G), "parkings,", len(F), "analysés ; erreurs", [r[0] for r in R if "erreur" in r[0]][:5])
    E = [f["ecart_allees"] for f in F if f["ecart_allees"] is not None]
    print("écart entre le sens trouvé et les allées d'OpenStreetMap : médiane", np.median(E), "degrés ; moins de 5 degrés :", sum(e < 5 for e in E), "sur", len(E))
    C = [(f["capacite_osm"], f["places"], f["ombrieres"]) for f in F if f.get("capacite_osm", 0) > 15]
    print("places trouvées contre capacité OpenStreetMap :", C); print("rapport médian", np.median([(p + o / 12.5) / c for c, p, o in C]) if C else None)
    print("ombrières solaires :", sum(f["ombrieres"] > 150 for f in F), "parkings sur", len(F), [(f["nom"], f["bloc"], f["ombrieres"]) for f in F if f["ombrieres"] > 150])
    print("arbres : part médiane de la surface", np.median([f["arbres"] / max(1, f["parking"]) for f in F])); print("parking par m2 de magasin : médiane", np.median([f["parking"] / f["batiment"] for f in F]))
    print("teinte médiane du sol des parkings (rouge, vert, bleu) :", np.median([f["sol"] for f in F if f["sol"]], 0))
