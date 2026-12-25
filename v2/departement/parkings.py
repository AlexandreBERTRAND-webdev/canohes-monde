"""Tous les parkings du département, une surface par parking. Usage : python v2/departement/parkings.py <communs>
Écrit parkings.geojson (EPSG:2154) : id, source, surface (étiquette OpenStreetMap ou null), capacite, pmr, nom, acces, genre, aire, magasin (null ici : magasins.py donne le lien dans l'autre sens).
Trois sources, sans doublon : parkings de plus de 500 m2 de l'IGN (contour), OpenStreetMap (contour des petits, et étiquettes), BD TOPO (ce qui manque aux deux autres).
Quatrième source : parkings_magasins.geojson, livré avec le code (parkings_magasins.py) : le goudron devant les magasins dont aucune des trois ne connaît le parking, lu sur la photo aérienne.
Écrit aussi parkings_places.json (places peintes, voir parkings_places.py ; celles des parkings de magasins y sont ajoutées).
Un parking couvert, souterrain ou sur un toit n'est pas un sol : il est écarté."""
import collections, gzip, json, os, sys
import shapely
from shapely.geometry import shape
from shapely.strtree import STRtree

ICI = os.path.dirname(os.path.abspath(__file__))
RACINE = os.path.dirname(os.path.dirname(ICI))
DEST = os.path.abspath(sys.argv[1])
VERSION = 5                                                        # à augmenter quand le contenu change : un fichier plus ancien est refait
COUVERT = ("underground", "multi-storey", "rooftop", "garage_boxes", "carports", "sheds")


def lis(f, nature=None):
    r = []
    for o in json.load(open(os.path.join(DEST, f)))["features"]:
        if o.get("geometry") and (nature is None or o["properties"].get("nature") == nature):
            r.append((shapely.force_2d(shape(o["geometry"])), o["properties"]))
    return r


def propre(g):
    """Polygones seulement, valides, sans éclat."""
    g = shapely.make_valid(g)
    p = [q for q in getattr(g, "geoms", [g]) for q in getattr(q, "geoms", [q]) if q.geom_type == "Polygon" and q.area > 12]
    return shapely.unary_union(p) if p else shapely.Polygon()


def places():
    """Places et ombrières lues une fois pour toutes sur la photo aérienne (parkings_places.py, parkings_ombrieres.py) : livrées avec le code, dépliées ici."""
    o = os.path.join(ICI, "parkings_ombrieres.json")
    if os.path.exists(o):
        with open(o, "rb") as q, open(os.path.join(DEST, "parkings_ombrieres.json"), "wb") as s:
            s.write(q.read())
    f = os.path.join(ICI, "parkings_places.json.gz")
    if os.path.exists(f):
        with gzip.open(f) as q:
            P = json.load(q)
        P.update({q["properties"]["id"]: q["properties"]["places"] for q in de_magasins()})
        with open(os.path.join(DEST, "parkings_places.json"), "w") as s:
            json.dump(P, s, separators=(",", ":"))


def de_magasins():
    """Parkings lus sur la photo devant les magasins que les autres sources laissaient sans parking (parkings_magasins.py)."""
    f = os.path.join(ICI, "parkings_magasins.geojson")
    return json.load(open(f))["features"] if os.path.exists(f) else []


def main():
    places(); sortie = os.path.join(DEST, "parkings.geojson")
    if os.path.exists(sortie) and json.load(open(sortie)).get("version") == VERSION:
        return
    if not os.path.exists(os.path.join(DEST, "parkings_ign.geojson")):
        sys.path.insert(0, RACINE); os.environ["DONNEES"] = DEST
        import fetch
        fetch.wfs("PARKING.SUP.500:parkings_sup500m2", bbox=[570000, 6130000, 720000, 6210000], name="parkings_ign")
    dep = shape(json.load(open(os.path.join(RACINE, "dept", "departement66.geojson")))["geometry"]).buffer(300)
    shapely.prepare(dep)
    ici = lambda L: [(g, p) for g, p in L if not g.is_empty and dep.contains(g.representative_point())]
    couvert = lambda p: p.get("parking") in COUVERT or p.get("building") not in (None, "no") or str(p.get("layer", "0")).startswith("-")
    tous = [(propre(g), p) for g, p in lis("osm_sols.geojson") if p.get("amenity") == "parking" and p["genre"] == "surface"]
    toits = [g for g, p in tous if couvert(p) and not g.is_empty]
    osm = ici([(g, p) for g, p in tous if not couvert(p) and g.area > 25])
    ign = ici([(propre(g), p) for g, p in lis("parkings_ign.geojson")])
    if toits:                                                      # un contour IGN posé surtout sur un parking couvert connu n'est pas un sol
        A = STRtree(toits)
        ign = [(g, p) for g, p in ign if sum(toits[i].intersection(g).area for i in A.query(g, predicate="intersects")) < 0.6 * g.area]
    bd = ici([(propre(g), p) for g, p in lis("equipement_de_transport.geojson", "Parking") if p.get("nature_detaillee") not in ("Parking souterrain", "Parking couvert") and (p.get("etat_de_l_objet") or "En service") == "En service"])
    A = STRtree([g for g, _ in osm])
    res = []
    for g, p in ign:                                               # contour IGN, étiquettes du ou des parkings OSM posés dessus, au prorata de la surface commune
        v = sorted(((osm[i][0].intersection(g).area, i) for i in A.query(g, predicate="intersects")), reverse=True)
        e = {}
        for a, i in v:
            if a > 0.3 * min(g.area, osm[i][0].area):
                for k, w in osm[i][1].items():
                    e.setdefault(k, w)
        cap = [int(osm[i][1]["capacity"]) for a, i in v if a > 0.6 * osm[i][0].area and str(osm[i][1].get("capacity", "")).isdigit()]
        res.append((g, {**e, "capacity": str(sum(cap)) if cap else None}, "ign500"))
    for nom, L in (("osm", osm), ("bdtopo", bd)):
        G = [g for g, *_ in res]; ar = STRtree(G); neufs = []
        for g, p in L:
            pris = [G[i] for i in ar.query(g, predicate="intersects")]
            u = shapely.unary_union(pris) if pris else shapely.Polygon()
            if u.intersection(g).area > 0.5 * g.area:
                continue
            q = propre(g.difference(u.buffer(0.3))) if pris else g # le reste d'un parking à moitié connu, sans recouvrement
            if q.area >= 25:
                neufs.append((q, p if nom == "osm" else {"name": p.get("toponyme")}, nom))
        res += neufs
    ent = lambda v: int(v) if str(v or "").isdigit() else None
    F, vus = [], collections.Counter()
    for g, p, s in res:
        c = g.representative_point(); i = f"p{c.x:.0f}_{c.y:.0f}"; vus[i] += 1
        if vus[i] > 1:
            i += f"_{vus[i]}"
        F.append({"type": "Feature", "geometry": json.loads(shapely.to_geojson(shapely.set_precision(g, 0.05, mode="pointwise"))),
                  "properties": dict(id=i, source=s, surface=p.get("surface"), capacite=ent(p.get("capacity")), pmr=ent(p.get("capacity:disabled")), nom=p.get("name") or None, acces=p.get("access"), genre=p.get("parking"), aire=round(g.area), magasin=None)})
    F += [{**o, "properties": {**{k: v for k, v in o["properties"].items() if k not in ("places", "enseigne")}, "magasin": None}} for o in de_magasins()]
    json.dump({"type": "FeatureCollection", "version": VERSION, "features": F}, open(sortie, "w"), ensure_ascii=False)
    P = [f["properties"] for f in F]
    print("parkings :", len(P), dict(collections.Counter(p["source"] for p in P)), f"{sum(p['aire'] for p in P) / 1e4:.0f} ha ; surface notée {sum(bool(p['surface']) for p in P)}, capacité {sum(bool(p['capacite']) for p in P)}", flush=True)


if __name__ == "__main__":
    main()
