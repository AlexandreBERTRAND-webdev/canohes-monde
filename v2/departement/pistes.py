"""Revêtement et couleur des pistes cyclables et voies vertes du département, là où OpenStreetMap le dit. Usage : python v2/departement/pistes.py [réponse Overpass.json]
Écrit v2/generateur/donnees66/pistes_cyclables.json : [[revêtement, points en Lambert-93], ...] ; revêtement : rouge, vert, bleu, beton, grave, terre, dalles.
Les pistes en enrobé ordinaire, de loin les plus nombreuses, n'y sont pas : le jeu les peint en enrobé gris à ligne blanche. © contributeurs OpenStreetMap, ODbL. À relancer à la main, une fois par an."""
import collections, json, os, sys, urllib.parse, urllib.request
import numpy as np
from pyproj import Transformer
from shapely.geometry import LineString

ICI = os.path.dirname(os.path.abspath(__file__)); B = "(42.33,1.72,42.92,3.18)"
Q = f'[out:json][timeout:90];(way["highway"="cycleway"]{B};way["highway"~"^(path|footway|track|pedestrian)$"]["bicycle"="designated"]{B};way["surface:colour"]{B};);out tags geom;'
SURF = {**dict.fromkeys(("concrete", "concrete:plates", "concrete:lanes"), "beton"), **dict.fromkeys(("compacted", "gravel", "fine_gravel", "pebblestone"), "grave"), **dict.fromkeys(("ground", "dirt", "earth", "unpaved", "grass", "sand"), "terre"),
        **dict.fromkeys(("paving_stones", "sett", "cobblestone"), "dalles")}
TEINTE = {"red": "rouge", "green": "vert", "blue": "bleu"}

if __name__ == "__main__":
    d = open(sys.argv[1], "rb").read() if len(sys.argv) > 1 else urllib.request.urlopen(urllib.request.Request("https://overpass-api.de/api/interpreter", data=urllib.parse.urlencode({"data": Q}).encode(), headers={"User-Agent": "mesure/1.0"}), timeout=120).read()
    T = Transformer.from_crs(4326, 2154, always_xy=True); S = []
    for e in json.loads(d)["elements"]:
        t = e["tags"]; r = TEINTE.get(t.get("surface:colour") or t.get("colour")) or SURF.get(t.get("surface"))
        if not r or t.get("highway") in ("motorway", "primary", "secondary", "tertiary", "residential", "unclassified", "service") or len(e.get("geometry", [])) < 2:
            continue
        x, y = T.transform([p["lon"] for p in e["geometry"]], [p["lat"] for p in e["geometry"]]); g = LineString(np.column_stack([x, y])).simplify(1.0)
        S.append([r, [[round(a, 1), round(b, 1)] for a, b in g.coords]])
    f = os.path.join(ICI, "..", "generateur", "donnees66", "pistes_cyclables.json"); open(f, "w").write("[\n" + ",\n".join(json.dumps(s, separators=(",", ":")) for s in S) + "\n]\n"); print(collections.Counter(s[0] for s in S), os.path.getsize(f), "octets")
