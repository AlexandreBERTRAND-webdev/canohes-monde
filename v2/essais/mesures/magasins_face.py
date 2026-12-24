"""Planche « le jeu / la réalité » : capture du jeu à gauche, photo aérienne IGN du même endroit à droite (cyan : contour BD TOPO, vert : place et regard de la capture).
Usage : python -I v2/essais/mesures/magasins_face.py <dossier des captures> <sortie.jpg>   (le dossier vient de essai.yml ; rapport.txt donne la place de chaque capture)"""
import io, json, math, os, re, sys, urllib.parse, urllib.request
from PIL import Image, ImageDraw, ImageFont
D, sortie = sys.argv[1:3]; F = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 17)
# capture : (titre, x et y du magasin, ce qu'on doit voir)
V = {
    "decathlon": ("Decathlon, Perpignan Sud : dessiné en immeuble d'habitation", None),
    "electro_depot": ("Action et Électro Dépôt, Pollestres : trois étages de fenêtres et de balcons", None),
    "inter_canohes_nord": ("Intermarché, Canohès, côté nord : aucune enseigne, parking en terre", None),
    "inter_canohes_est": ("Intermarché, Canohès, côté est : pelouse et piscine à la place du parking", None),
    "inter_canohes_sud": ("Station Intermarché, Canohès : la boutique est une villa à volets bleus", None),
    "inter_pollestres": ("Intermarché, Pollestres : enseigne sur une maison rose", None),
    "leroy_merlin": ("Leroy Merlin, Perpignan Sud : maisons à volets dans la façade, garrigue devant", None),
    "auchan_nord": ("Auchan, Perpignan Sud : aucune enseigne Auchan, garrigue devant", None),
    "castorama": ("Castorama, Perpignan Sud : enseigne orange de 4,7 m, sol en terre", None),
    "grand_frais": ("Grand Frais, Perpignan Sud : enseigne sur le mur de la route", None),
    "leclerc_parking": ("E.Leclerc, Perpignan Sud, côté parking : mur nu, ni place ni voiture", None),
    "lidl_toulouges": ("Lidl, avenue Julien-Panchot : bonne façade, sol en terre et en herbe", None),
    "mcdo_nord": ("McDonald's Porte d'Espagne : enseigne sur le mur d'un hangar", None),
}
lis = lambda u: urllib.request.urlopen(u, timeout=90).read()
rap = {m[0]: (float(m[1]), float(m[2])) for m in re.findall(r"^(\w+) chargé.*?\"x\":(-?[\d.]+),\"y\":(-?[\d.]+)", open(os.path.join(D, "rapport.txt")).read(), re.M)}
caps = json.load(open(os.path.join(D, "caps.json"))) if os.path.exists(os.path.join(D, "caps.json")) else {}
L = [k for k in V if os.path.exists(os.path.join(D, k + ".png"))]; w, h, c = 760, 428, 190.0
I = Image.new("RGB", (2 * (w + h + 12), -(-len(L) // 2) * (h + 28)), "#101214"); d = ImageDraw.Draw(I)
for n, k in enumerate(L):
    X, Y = n % 2 * (w + h + 12), n // 2 * (h + 28); a = Image.open(os.path.join(D, k + ".png")).convert("RGB").resize((w, h)); I.paste(a, (X, Y + 24)); d.text((X + 6, Y + 2), V[k][0], font=F, fill="white")
    x, y = rap[k]; cap = caps.get(k); u = (math.cos(cap), math.sin(cap)) if cap is not None else (0, 0); cx, cy = x + u[0] * 60, y + u[1] * 60; b = (cx - c / 2, cy - c / 2, cx + c / 2, cy + c / 2)
    o = Image.open(io.BytesIO(lis("https://data.geopf.fr/wms-r?" + urllib.parse.urlencode(dict(SERVICE="WMS", VERSION="1.3.0", REQUEST="GetMap", LAYERS="ORTHOIMAGERY.ORTHOPHOTOS", STYLES="", CRS="EPSG:2154", BBOX=",".join(map(str, b)), WIDTH=h, HEIGHT=h, FORMAT="image/jpeg"))))).convert("RGB"); e = ImageDraw.Draw(o)
    v = lambda p, q: ((p - b[0]) / c * h, (b[3] - q) / c * h)
    for f in json.loads(lis("https://data.geopf.fr/wfs/ows?" + urllib.parse.urlencode(dict(SERVICE="WFS", VERSION="2.0.0", REQUEST="GetFeature", TYPENAMES="BDTOPO_V3:batiment", OUTPUTFORMAT="application/json", SRSNAME="EPSG:2154", COUNT=500, BBOX=",".join(map(str, b)) + ",EPSG:2154"))))["features"]:
        for P in f["geometry"]["coordinates"]:
            e.line([v(q[0], q[1]) for q in P[0]], fill=(0, 255, 255), width=1)
    p = v(x, y); e.ellipse([p[0] - 6, p[1] - 6, p[0] + 6, p[1] + 6], fill=(60, 255, 60), outline="black")
    if cap is not None:
        e.line([p, v(x + 35 * u[0], y + 35 * u[1])], fill=(60, 255, 60), width=4)
    I.paste(o, (X + w + 4, Y + 24))
I.save(sortie, quality=84); print(sortie, I.size)
