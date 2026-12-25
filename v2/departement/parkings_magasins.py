"""Parkings de magasins qu'aucune source ne connaît (ni l'IGN, ni OpenStreetMap, ni la BD TOPO) : le goudron qui touche le magasin, lu sur l'orthophoto et l'infrarouge à 20 cm, dans les parcelles du cadastre.
Usage : python v2/departement/parkings_magasins.py <communs> <sortie.geojson> [identifiants de magasins...]     cherche les magasins sans place devant eux, trace leur parking, lit ses places
        python v2/departement/parkings_magasins.py <communs> <sortie.geojson> --planche <image.jpg> [début [nombre]]   photo, contour et places lues, pour contrôle à l'oeil
Livré, une fois relu à l'oeil, en departement/parkings_magasins.geojson (propriétés d'un parking, plus « places » : même format que parkings_places.json) ; parkings.py le réunit aux autres.
        python v2/departement/parkings_magasins.py <communs> <sortie.geojson> --complete <existant.geojson>   seulement les magasins dont les places connues sont de l'autre côté d'une rue ; l'existant est gardé tel quel, les nouveaux suivent
        python v2/departement/parkings_magasins.py <communs> <sortie.geojson> --epure <entree.geojson>   refait la seule épuration (rail, eau, jardins, refus) d'un tracé déjà calculé
FAUX : contours refusés à l'oeil. LIMITE : distance à la ligne d'entrée (m) au-delà de laquelle le contour n'est plus le parking. BORNE : polygone tracé à la main (Lambert-93) hors duquel c'est le terrain du voisin."""
import json, math, os, re, sys, time
import numpy as np
import shapely
from scipy import ndimage as ndi
from shapely.geometry import LineString, Point, Polygon, shape
from shapely.strtree import STRtree

import magasins as MA
import parkings_places as PP

FAUX = set("""n7274007834 w62514637 n8919757404 n7784225585 n6513607685 n8203170795 n1620222640 w1040002373 n14365214586 n13149247301 n3073334436 n14119496999 n13794583577 n8186416173 n7711664992 n10699400100
              n6387891749 n5001013100 n13081629112 n8094754135 n14041728001 w132967709 n5038684422 n12994923180 w78430925 n13295438409 w81548783 n3373436555 n13520400202
              w81694098 w550416894 w120237875 n13522795060 n8890907221 n9519463575 w64656425 w424863837 n8839219308 n13625809573 n6427610086 n9700684506""".split())        # relus un par un sur la photo : chantier, cimetière, champ, jardins, aire de jeux, pépinière, dépôt de ferraille ; seconde ligne, relue le 25/12 : terrasses, arbres, cour d'une autre entreprise, rue
LIMITE = {"n13733281077": 30, "w764534307": 38, "w81672148": 30, "n6522230539": 45, "n13352089571": 25, "w78430526": 40, "w63342608": 34, "n3024929235": 16, "n5200242021": 28, "w64068475": 22, "w81555679": 16, "n9093489021": 30, "w62975564": 36, "w62427309": 48}
BORNE = {"w62871847": [(700561, 6162188), (700611, 6162188), (700611, 6162121), (700561, 6162121)], "n2825137664": [(691607, 6174425), (691636, 6174450), (691671, 6174403), (691629, 6174361), (691604, 6174365), (691582, 6174403)],
         "w625079209": [(701428, 6178494), (701463, 6178515), (701483, 6178501), (701430, 6178411), (701340, 6178431), (701340, 6178447), (701409, 6178429)], "w52132358": [(653559, 6169200), (653602, 6169219), (653608, 6169205), (653593, 6169162), (653576, 6169154)],
         "w81556663": [(691382, 6175820), (691475, 6175820), (691475, 6175747), (691382, 6175747)], "n11772484299": [(701870, 6177920), (701907, 6177920), (701907, 6177817), (701870, 6177817)]}
LOGES = set()
PORTEE, PAS = 85.0, 0.4                                            # distance au magasin, et taille d'un pixel de travail (m)
LARGE = {"trunk": 10, "primary": 9, "secondary": 8, "tertiary": 7, "unclassified": 6, "residential": 6, "living_street": 5}


def lis(com, f):
    p = os.path.join(com, f)
    return json.load(open(p)) if os.path.exists(p) else {}


def places(P, livrees=False):
    """Milieu de chaque place et de chaque voiture lue : [(x, y)]."""
    V = []
    for q in (q for k, q in P.items() if livrees or k[0] != "m"):  # sans celles que ce programme a déjà livrées
        for x, y, cr, cp, l, L, s, _ in q.get("r", []):
            k = np.arange(sum(not c.isdigit() for c in s)); V.append(np.column_stack([x + math.cos(cr) * l * k + math.cos(cp) * L / 2, y + math.sin(cr) * l * k + math.sin(cp) * L / 2]))
        V += [np.array([w[:2]]) for w in q.get("v", [])]
    return np.concatenate(V) if V else np.zeros((0, 2))


def a_chercher(com, rues=None):
    """Grandes enseignes de plus de 350 m2 et autres magasins de plus de 500 m2, dans un bâtiment à eux, qui n'ont pas quatre places connues à moins de 70 m devant l'entrée (ou autour, si l'entrée n'est pas sûre).
    rues : on ne compte que les places à moins de 60 m qu'aucune rue ne sépare de l'entrée, parkings déjà livrés compris."""
    V = places(lis(com, "parkings_places.json"), rues is not None); out = []
    vus = set()
    for m in sorted(lis(com, "magasins.json")["magasins"], key=lambda m: (not m["enseigne"], -m["aire"])):
        if m["nature"] != "magasin" or m["aire"] < (350 if m["enseigne"] else 500) or m["forme"] not in ("boite", "cellule") or not m["batiments"]:
            continue
        c, n = np.array([m["x"], m["y"]]), None
        if m["entree"]:
            a, b = np.array(m["entree"][:2]), np.array(m["entree"][2:]); t = (b - a) / math.dist(a, b); c = (a + b) / 2
            n = np.array([t[1], -t[0]]) if m["sur"] in ("main", "porte", "parking") else None
        d = V - c; k = np.hypot(*d.T) < 70
        if n is not None:
            k &= d @ n > 0
        if rues is not None:
            i = np.flatnonzero(k & (np.hypot(*d.T) < 60)); k = np.zeros(len(V), bool)
            if len(i):
                k[i] = ~np.isin(np.arange(len(i)), rues.query([LineString([c, v]) for v in V[i]], predicate="intersects")[0])
        cle = (m["batiments"][0], None if n is None else round(math.atan2(n[1], n[0]) * 2))
        if k.sum() < 4 and cle not in vus:                         # les boutiques d'un même bâtiment, tournées du même côté, ont le même parking
            out.append((m, c, n)); vus.add(cle)
    return out


def sol_dur(x0, y0, w, h):
    """Pixels de 40 cm d'enrobé ou de béton sur la photo, voitures comprises : ni plante, ni terre, ni gravier ocre."""
    k = int(PAS / PP.R); a = PP.image(x0, y0, w, h).astype(np.float32); i = PP.image(x0, y0, w, h, "ORTHOIMAGERY.ORTHOPHOTOS.IRC")[..., 0].astype(np.float32)
    moy = lambda q: q[: q.shape[0] // k * k, : q.shape[1] // k * k].reshape(q.shape[0] // k, k, q.shape[1] // k, k).mean((1, 3))
    r, g, b, i = moy(a[..., 0]), moy(a[..., 1]), moy(a[..., 2]), moy(i)
    nd, oc = (i - r) / (i + r + 1), (r - b) / (r + g + b + 1); plante = ndi.uniform_filter(nd, 3) > 0.1
    oc = ndi.uniform_filter(oc, 5); terre = ndi.binary_opening((oc > 0.045) | (oc > 0.032) & (ndi.uniform_filter(nd, 5) > -0.16), iterations=4)       # mesuré sur 13 sols : enrobé et béton sous -0,20 d'infrarouge et 0,03 d'ocre, terre et herbe sèche au-dessus ; une voiture rouge est plus petite qu'un terrain
    return ndi.binary_closing(~(plante | terre), iterations=3)


def contour(com, m, c, n, bati, rues, autres):
    """Contour du parking d'un magasin, ou None."""
    from rasterio import features
    from rasterio.transform import from_origin
    x0, y0 = math.floor(c[0] - PORTEE), math.floor(c[1] - PORTEE); L = 2 * int(PORTEE) + 2; y1 = y0 + L; cadre = shapely.box(x0, y0, x0 + L, y1); T = from_origin(x0, y1, PAS, PAS)
    B = [(g, i) for g, i in bati if g.intersects(cadre)]; siens = [g for g, i in B if i in m["batiments"]]
    if not siens:
        return None
    PA = [g for g, _ in PP._wfs("CADASTRALPARCELS.PARCELLAIRE_EXPRESS:parcelle", cadre.bounds)]; maisons = [g.representative_point() for g, i in B if i in LOGES and i not in m["batiments"]]
    PA = [g for g in PA if g.area > 4000 or not any(g.contains(q) for q in maisons)]                              # le jardin d'une maison voisine n'est pas un parking
    parc = shapely.union_all(PA or [Polygon()]).buffer(0.2)
    ru = shapely.union_all([g for g in rues if g.intersects(cadre)] or [Polygon()]); pris = shapely.union_all([g.buffer(0.4) for g, _ in B] + [g for g in autres if g.intersects(cadre)])
    zone = shapely.union_all([parc, cadre.difference(ru.buffer(1.5))]).difference(ru).difference(pris).intersection(cadre)
    H = sol_dur(x0, y0, L, L); forme = H.shape; ras = lambda g: features.rasterize([(g, 1)], out_shape=forme, transform=T, fill=0, dtype="uint8") > 0 if not g.is_empty else np.zeros(forme, bool)
    U = shapely.union_all(siens); S = H & ras(zone.intersection(U.buffer(PORTEE - 15 if n is not None else 45)))
    if n is not None:                                              # entrée connue : devant la ligne de façade, et un peu sur les côtés
        t = np.array([-n[1], n[0]]); S &= ras(Polygon([c + t * s * 80 + n * d for s, d in ((-1, -6), (1, -6), (1, 90), (-1, 90))]))
    S = ndi.binary_opening(np.pad(S, 6), iterations=5)[6:-6, 6:-6]                                                 # rien de plus étroit que 4 m
    lab, k = ndi.label(S)
    if not k:
        return None
    pres = lab[ras(U.buffer(9)) & S]; bons = [j for j in np.unique(pres) if (pres == j).sum() * PAS * PAS > 12]
    G = [shape(g) for g, v in features.shapes(np.isin(lab, bons).astype(np.uint8), mask=np.isin(lab, bons), transform=T)] if bons else []
    G = [shapely.Polygon(g.exterior, [q for q in g.interiors if Polygon(q).area > 25]) for g in G]
    g = shapely.union_all(G).simplify(0.7).buffer(0.6, join_style="mitre").intersection(zone).buffer(-1.0, join_style="mitre").buffer(1.0, join_style="mitre").simplify(0.4)
    P = [q for q in getattr(g, "geoms", [g]) if q.geom_type == "Polygon" and q.area > 90]
    return shapely.union_all(P) if P else None


def nettes(r):
    """Rangées d'au moins quatre places, ou de deux avec une voiture : une rangée plus courte et vide est un reflet, une ombre ou une bordure."""
    return {**r, "r": [q for q in r.get("r", []) if (k := PP.compte([q]))[0] > 3 or k[1] and k[0] > 1]}


def epure(F, com, B):
    """Relecture : enlève du contour la voie ferrée, l'eau, les abords des maisons voisines et ce qui est refusé à l'oeil, puis les places tombées dehors ; un contour de moins de quatre places n'est pas livré."""
    M = {m["id"]: m for m in lis(com, "magasins.json")["magasins"]}; F = [f for f in F if f["properties"]["magasin"] not in FAUX and f["properties"]["magasin"] in M]; A = STRtree([shape(f["geometry"]) for f in F])
    lis_g = lambda f, r: [g for q in lis(com, f).get("features", []) if q["geometry"] for g in [shape(q["geometry"])] if len(A.query(g.buffer(r)))]
    rail = STRtree([g.buffer(8) for g in lis_g("troncon_de_voie_ferree.geojson", 8)]); eau = STRtree([g.buffer(1.5) for g in lis_g("surface_hydrographique.geojson", 2)])
    B = [(shape(b["g"]).buffer(0), b["id"], b.get("usage_1")) for b in B if len(A.query(Point(shapely.get_coordinates(shape(b["g"]))[0]).buffer(40)))]; TB = STRtree([g for g, *_ in B]); out = []
    for f in F:
        g, p, m = shape(f["geometry"]), f["properties"], M[f["properties"]["magasin"]]; V = [B[i] for i in TB.query(g.buffer(30))]
        sien = shapely.union_all([b for b, i, _ in V if i in m["batiments"]] or [Point(m["x"], m["y"])])
        g = shapely.difference(g, shapely.union_all([t.geometries[i] for t in (rail, eau) for i in t.query(g)] + [b.buffer(8).difference(sien.buffer(12)) for b, i, u in V if u == "Résidentiel" and b.area < 260 and i not in m["batiments"]] or [Polygon()]))
        if m["id"] in LIMITE and m["entree"]:
            g = g.intersection(LineString([m["entree"][:2], m["entree"][2:]]).buffer(LIMITE[m["id"]]))
        if m["id"] in BORNE:
            g = g.intersection(Polygon(BORNE[m["id"]]))
        P = p["places"]; g = g.buffer(-1.2, join_style="mitre").buffer(1.2, join_style="mitre").simplify(0.4); nb = lambda q, h: sum(shapely.contains_xy(h, *places({"x": {"r": [q]}}).T)); R = [q for q in P.get("r", []) if nb(q, g) >= 0.9 * PP.compte([q])[0]]
        G = [h for h in getattr(g, "geoms", [g]) if h.geom_type == "Polygon" and h.area > 90 and (h.distance(sien) < 12 or sum(nb(q, h) for q in R) > 5)]; g = shapely.union_all(G) if G else Polygon(); shapely.prepare(g)
        R = [q for q in R if nb(q, g) >= 0.9 * PP.compte([q])[0]]; v = [q for q in P.get("v", []) if g.contains(Point(q[:2]))]
        if PP.compte(R)[0] > 3:
            out.append(feature(g, m, dict(r=R, v=v)))
    return out


def feature(g, m, r):
    c = g.representative_point()
    return {"type": "Feature", "geometry": json.loads(shapely.to_geojson(shapely.set_precision(g, 0.05, mode="pointwise"))),
            "properties": dict(id=f"m{c.x:.0f}_{c.y:.0f}", source="photo", surface=None, capacite=None, pmr=None, nom=None, acces=None, genre=None, aire=round(g.area), magasin=m["id"], enseigne=m["nom"], places={k: r[k] for k in "rv" if r.get(k)})}


def main():
    com, sortie, ids = sys.argv[1], sys.argv[2], sys.argv[3:]
    if ids[:1] == ["--planche"]:
        return planche(com, sortie, ids[1], *map(int, ids[2:]))
    f = os.path.join(com, "bat.json.gz"); B = MA.lis(f if os.path.exists(f) else os.path.join(com, "bdtopo_magasins.json.gz")); B = B["batiments"] if isinstance(B, dict) else B
    if ids[:1] == ["--epure"]:
        return ecrit(epure(json.load(open(ids[1]))["features"], com, B), sortie)
    deja = []
    if ids[:1] == ["--complete"]:
        deja, ids = json.load(open(ids[1]))["features"], ids[2:]; vus = {f["properties"]["magasin"] for f in deja}
        L = [q for q in a_chercher(com, STRtree([LineString(l) for h, l in MA.routes_l93(tuple(LARGE))])) if q[0]["id"] not in vus | FAUX and (not ids or q[0]["id"] in ids)]
    else:
        L = [q for q in a_chercher(com) if not ids or q[0]["id"] in ids]
    print(len(L), "magasins sans place devant eux", flush=True)
    A = STRtree([Point(q[1]) for q in L]); LOGES.update(b["id"] for b in B if b.get("usage_1") == "Résidentiel"); brut = B; B = [(shape(b["g"]).buffer(0), b["id"]) for b in B if len(A.query(Point(shapely.get_coordinates(shape(b["g"]))[0]).buffer(180)))]
    MA.RANG.update({h + "_link": 1 for h in ("trunk", "primary", "secondary", "tertiary")}); LARGE.update({h: 6 for h in MA.RANG if h.endswith("_link")})
    RU = [LineString(l).buffer(LARGE[h] / 2, cap_style="flat") for h, l in MA.routes_l93(tuple(LARGE)) if len(A.query(LineString(l).buffer(120)))]
    pk = [shape(f["geometry"]).buffer(0.3) for f in lis(com, "parkings.geojson")["features"] if f["properties"]["source"] != "photo"]
    al = [LineString(l) for l in (q["geometry"]["coordinates"] for q in lis(com, "osm_sols.geojson").get("features", []) if q["properties"].get("service") == "parking_aisle" and q["geometry"]["type"] == "LineString")]; TA = STRtree(al)
    F, faits, t0 = [], [shape(f["geometry"]) for f in deja], time.time()
    for j, (m, c, n) in enumerate(L):
        if m["id"] in FAUX:
            continue
        try:
            g = contour(com, m, c, n, [q for q in B if q[0].distance(Point(c)) < 130], [r for r in RU if r.distance(Point(c)) < 130], [q for q in pk if q.distance(Point(c)) < 130])
            if g is not None and faits:                            # deux magasins sur le même parking : un seul contour
                g = g.difference(shapely.union_all([q for q in faits if q.distance(g) < 5]).buffer(0.3)); g = shapely.union_all([q for q in getattr(g, "geoms", [g]) if q.geom_type == "Polygon" and q.area > 90 and q.buffer(-1.5).area > 20] or [Polygon()])
            if g is None or g.is_empty:
                print("  rien :", m["id"], m["nom"], m["aire"], round(m["x"]), round(m["y"]), flush=True); continue
            f = feature(g, m, {}); f = feature(g, m, nettes(PP.traite(g, f["properties"], al, TA))); faits.append(g); F.append(f)
        except Exception as e:
            print("  raté :", m["id"], m["nom"], repr(e), flush=True)
        if j % 25 == 24:
            print(j + 1, f"{time.time() - t0:.0f} s", flush=True)
    ecrit(deja + epure(F, com, brut), sortie)


def ecrit(F, sortie):
    json.dump({"type": "FeatureCollection", "features": F}, open(sortie, "w"), ensure_ascii=False, separators=(",", ":"))
    N = [PP.compte(f["properties"]["places"].get("r", [])) for f in F]; print(len(F), "parkings tracés,", round(sum(f["properties"]["aire"] for f in F)), "m2,", sum(a for a, *_ in N), "places,", sum(b for _, b, _ in N) + sum(len(f["properties"]["places"].get("v", [])) for f in F), "voitures", os.path.getsize(sortie) // 1024, "Ko")


def planche(com, geo, sortie, debut=0, nombre=12):
    from PIL import Image, ImageDraw
    M = {m["id"]: m for m in lis(com, "magasins.json")["magasins"]}; F = json.load(open(geo))["features"][debut:debut + nombre]; c = 520; col = 4; W = []
    for f in F:
        p = f["properties"]; g = shape(f["geometry"]); im = PP.dessine(g, dict(p), dict(r=p["places"].get("r", []), v=p["places"].get("v", [])), cote=c); im = im.crop((c + 5, 0, 2 * c + 5, c)); d = ImageDraw.Draw(im); m = M.get(p["magasin"])
        if m and m["entree"]:
            x0, y0, x1, y1 = g.bounds; x0, y0, x1, y1 = math.floor(x0 - 8), math.floor(y0 - 8), math.ceil(x1 + 8), math.ceil(y1 + 8); z = c / max((x1 - x0) / PP.R, (y1 - y0) / PP.R) / PP.R
            d.line([((m["entree"][k] - x0) * z, (y1 - m["entree"][k + 1]) * z) for k in (0, 2)], fill=(255, 0, 255), width=5)
        d.rectangle([0, 0, c, 13], fill="white"); d.text((2, 1), f"{debut + len(W)} {p['magasin']} {p['enseigne'][:22]} {p['aire']} m2 {PP.compte(p['places'].get('r', []))} v{len(p['places'].get('v', []))} {m and m['sur']}", fill="black"); W.append(im)
    o = Image.new("RGB", (col * (c + 4), -(-len(W) // col) * (c + 4)), "white")
    for k, w in enumerate(W):
        o.paste(w, (k % col * (c + 4), k // col * (c + 4)))
    o.save(sortie, quality=85)


if __name__ == "__main__":
    main()
