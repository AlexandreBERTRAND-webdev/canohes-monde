"""Bâtiments publics que la règle batiments_styles.genre() habille en tôle (types « commerce » et « hangar »), dans un rectangle Lambert-93. Lit la BD TOPO par le service WFS public (3 requêtes).
Usage : python publics_en_tole.py [xmin ymin xmax ymax]. La densité et l'époque, connues du générateur seulement, peuvent en faire passer certains en « immeuble » : c'est un maximum."""
import collections, json, sys, time, urllib.parse, urllib.request
from shapely.geometry import shape
R = sys.argv[1:5] if len(sys.argv) > 4 else ["684500", "6171500", "688000", "6176000"]; B = f"BBOX(geometrie,{','.join(R)},'EPSG:2154')"


def lit(couche, filtre):
    p = dict(SERVICE="WFS", VERSION="2.0.0", REQUEST="GetFeature", SRSNAME="EPSG:2154", OUTPUTFORMAT="application/json", TYPENAMES=couche, CQL_FILTER=filtre, COUNT=5000)
    r = json.load(urllib.request.urlopen(urllib.request.Request("https://data.geopf.fr/wfs/ows?" + urllib.parse.urlencode(p), headers={"User-Agent": "mesure-batiments/1.0"}), timeout=90)); time.sleep(1)
    return [(shape(f["geometry"]), f["properties"]) for f in r["features"] if f["geometry"]]


Z = [(g, p) for g, p in lit("BDTOPO_V3:zone_d_activite_ou_d_interet", B) if p["categorie"] not in ("Industriel et commercial", "Gestion des eaux") and p["nature"] not in ("Espace public", "Parc")]
L = [(g, p, "commerce") for g, p in lit("BDTOPO_V3:batiment", f"usage_1='Commercial et services' AND hauteur<11 AND {B}") if g.area > 350]
L += [(g, p, "hangar") for g, p in lit("BDTOPO_V3:batiment", f"usage_1='Indifférencié' AND hauteur<14 AND {B}") if g.area > 550 and p["nature"] != "Industriel, agricole ou commercial"]
C = collections.Counter(); n = 0
for g, p, t in L:
    z = [q for h, q in Z if h.distance(g.centroid) < 1]
    ecole = any(q["categorie"] == "Science et enseignement" for q in z); C[t] += 1
    if z and not ecole:                                         # les écoles ont déjà leur type
        n += 1; print(f"{t:9s} {g.area:5.0f} m2  {p['hauteur']} m  {p['cleabs']}  {z[0]['nature']} : {z[0].get('toponyme')}")
print("candidats", dict(C), "; dans une zone publique (hors écoles)", n)
