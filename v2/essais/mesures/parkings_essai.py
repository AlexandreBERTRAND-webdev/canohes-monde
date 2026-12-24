"""Petit essai : places de parking posées seulement avec les allées et le contour d'OpenStreetMap, puis comparées au nombre de places réel (balise capacity).
Chaque allée porte des places de 2,5 x 5 m des deux côtés, à 3 m de son axe, si elles tiennent dans le contour sans toucher une autre allée, un bâtiment ou une place déjà posée.
Usage : python v2/essais/mesures/parkings_essai.py <osm.json.gz> <batiments.json.gz> [sortie.jpg : plans de magasins sur la photo aérienne] [magasins.json] [parkings.json : places vues sur la photo]
Les voies de service sans autre précision qui traversent le parking portent aussi des places."""
import gzip, io, json, math, statistics, sys, urllib.parse, urllib.request
import numpy as np, shapely
from shapely.geometry import LineString, Polygon, shape
from shapely.strtree import STRtree
O = json.load(gzip.open(sys.argv[1], "rt")); BAT = [shapely.make_valid(shapely.force_2d(shape(b["g"]))) for b in json.load(gzip.open(sys.argv[2], "rt"))]; TB = STRtree(BAT)
AL = [LineString(o["l"]) for o in O if o["g"] == "allee" and o["t"].get("service") == "parking_aisle" and len(o.get("l", [])) > 1]; RT = [LineString(o["l"]) for o in O if o["g"] == "allee" and o["t"].get("service") != "parking_aisle" and len(o.get("l", [])) > 1]
TA, TR = STRtree(AL), STRtree(RT) if RT else None
L, P, DEMI = 2.5, 5.0, 3.0


def places(z):
    """z : contour du parking, bâtiments retirés. Rend les rectangles posés."""
    A = [AL[k] for k in TA.query(z, "intersects")]
    for k in (TR.query(z, "intersects") if TR else []):
        for g in shapely.get_parts(shapely.line_merge(RT[k].intersection(z.buffer(-2.5)))):
            if g.geom_type == "LineString" and g.length > 12:
                A.append(g)
    voie = shapely.unary_union([a.buffer(DEMI - 0.1, cap_style="flat") for a in A] + [RT[k].buffer(2.5) for k in (TR.query(z, "intersects") if TR else [])])
    shapely.prepare(voie); zz = z.buffer(1.2); shapely.prepare(zz); R, arbre = [], []
    for a in sorted(A, key=lambda a: -a.length):
        C = np.asarray(a.simplify(0.4).coords)[:, :2]
        for p, q in zip(C, C[1:]):
            l = math.hypot(*(q - p))
            if l < L:
                continue
            u = (q - p) / l; n = np.array([-u[1], u[0]])
            for s in (1, -1):
                for k in range(int(l // L)):
                    o = p + u * (k * L + (l % L) / 2) + n * s * DEMI
                    r = Polygon([o, o + u * L, o + u * L + n * s * P, o + n * s * P])
                    if zz.contains(r) and r.intersection(voie).area < 1.2 and not any(r.distance(t) < 3 and r.intersection(t).area > 0.8 for t in arbre[-900:]):
                        R.append(r); arbre.append(r)
    return R


V = []
for o in O:
    if o["g"] != "parking" or "s" not in o or o["t"].get("amenity") != "parking" or o["t"].get("parking") in ("underground", "multi-storey", "rooftop", "street_side", "lane"):
        continue
    c = str(o["t"].get("capacity") or "")
    if not c.isdigit() or int(c) < 40:
        continue
    z = shapely.make_valid(Polygon(o["s"][0])); k = TB.query(z)
    if len(k):
        z = z.difference(shapely.unary_union([BAT[i] for i in k]))
    al = sum(AL[k].intersection(z).length for k in TA.query(z, "intersects"))
    if al < 40 or z.area < 900:
        continue
    R = places(z); V.append((len(R) / int(c), int(c), len(R), round(z.area), round(z.centroid.x), round(z.centroid.y), o["t"].get("name", ""), z, R))
r = sorted(v[0] for v in V)
print(len(V), "parkings avec allées et capacité d'au moins 40 places ; places posées / réelles : médiane", round(statistics.median(r), 2), "; entre 0,75 et 1,25 :", sum(.75 <= x <= 1.25 for x in r), "; total", sum(v[2] for v in V), "pour", sum(v[1] for v in V))
print([v[:7] for v in sorted(V, key=lambda v: -v[1])[:14]])
if len(sys.argv) > 5:
    from PIL import Image, ImageDraw, ImageFont
    F = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 15); PK = [shapely.make_valid(Polygon(o["s"][0])) for o in O if o["g"] == "parking" and "s" in o and o["t"].get("amenity") == "parking" and o["t"].get("parking") not in ("underground", "multi-storey", "rooftop")]; TP = STRtree(PK)
    vu = {(p["nom"], p["bloc"], round(p["x"])): p["places"] for p in json.load(open(sys.argv[5]))}; X, D = [], {}
    for m in json.load(open(sys.argv[4])):
        if m["nature"] != "magasin" or not m["enseigne"] or (m.get("batiment") or {}).get("aire", 0) <= 350 or not m.get("entree"):
            continue
        g = BAT[TB.nearest(shapely.Point(m["x"], m["y"]))]; ks = [k for k in TP.query(g, "dwithin", 60) if PK[k].area > 25]
        if not ks:
            continue
        z = shapely.unary_union([PK[k] for k in ks]); k = TB.query(z)
        z = z.difference(shapely.unary_union([BAT[i] for i in k])) if len(k) else z; R = places(z); n = vu.get((m["nom"], m["bloc"], round(m["x"])))
        X.append((len(R), n, m["nom"])); D[m["nom"] + "|" + m["bloc"]] = (m, R)
    r = [a / b for a, b, _ in X if b and b > 30]; print(len(X), "magasins ; au moins 10 places posées :", sum(a >= 10 for a, *_ in X), "; places posées", sum(a for a, *_ in X), "; médiane", statistics.median(a for a, *_ in X), "; posées / vues sur la photo : médiane", round(statistics.median(r), 2), "sur", len(r))
    QUI = ["Intermarché|343_3086", "Leroy Merlin|344_3087", "Boulanger|344_3087", "Super U|340_3085", "Castorama|345_3087", "Lidl|340_3085", "Brico Cash|345_3085", "ALDI|343_3088"]; G = [D[q] for q in QUI if q in D]; I = Image.new("RGB", (4 * 604, 2 * 624))
    for n, (m, R) in enumerate(G):
        e = m["entree"]; x, y, b = e["x"] + 45 * math.cos(e["cap"]), e["y"] + 45 * math.sin(e["cap"]), 90; q = dict(SERVICE="WMS", VERSION="1.3.0", REQUEST="GetMap", LAYERS="ORTHOIMAGERY.ORTHOPHOTOS", STYLES="", CRS="EPSG:2154", BBOX=f"{x - b},{y - b},{x + b},{y + b}", WIDTH=600, HEIGHT=600, FORMAT="image/jpeg")
        im = Image.open(io.BytesIO(urllib.request.urlopen("https://data.geopf.fr/wms-r?" + urllib.parse.urlencode(q), timeout=90).read())).convert("RGB"); d = ImageDraw.Draw(im); K = 600 / 2 / b; w = lambda c: [((s - x + b) * K, (y + b - t) * K) for s, t in c]
        for t in R:
            d.line(w(t.exterior.coords), fill=(255, 40, 220), width=2)
        I.paste(im, (n % 4 * 604, n // 4 * 624 + 24)); ImageDraw.Draw(I).text((n % 4 * 604 + 4, n // 4 * 624 + 4), f"{m['nom']} : {len(R)} places posées", font=F, fill="white")
    I.save(sys.argv[3], quality=85); print(I.size)
