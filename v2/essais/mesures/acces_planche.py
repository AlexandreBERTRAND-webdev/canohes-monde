"""Entrées ajoutées entre deux calculs, tirées au hasard et mises à côté du réel : photo aérienne de l'IGN, la même avec les clôtures du jeu, et la photo de rue libre (Panoramax) la plus proche s'il y en a une.
Usage : python -I v2/essais/mesures/acces_planche.py <avant> <après> <sortie.jpg> [--n 12] [--graine 1] [--genre portail|portillon] [--retires] [--murees] [--rue] [--cache dossier] [ix_iy ...]
avant, après : dossiers écrits par acces.mjs --sortie. --retires : au lieu des entrées ajoutées, celles qui ont disparu. --murees : les garages (ou les portes, avec --genre portillon) du côté de la rue qui restent fermés par une clôture.
--rue : seulement celles qu'une photo de rue montre de face (cherchées parmi les 15 x n premières tirées)."""
import argparse, glob, io, json, math, os, random, time, urllib.parse, urllib.request
import numpy as np
from PIL import Image, ImageDraw
UA = {"User-Agent": "mesure-batiments/1.0"}
TEINTES = {0: (255, 60, 60), 1: (255, 160, 40), 2: (120, 120, 255), 3: (40, 220, 60), 4: (255, 0, 200), 5: (190, 120, 40), 6: (160, 255, 60), 7: (200, 180, 120)}


def lis(u, essais=4):
    for k in range(essais):
        try:
            time.sleep(0.5); return urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=60).read()
        except Exception as e:
            faute = e; time.sleep(3 * 2 ** k)
    print("sans réponse :", str(faute)[:100]); return b""


def garde(cache, nom, u):
    f = os.path.join(cache, nom)
    if not os.path.exists(f):
        r = lis(u)
        if r[:2] != b"\xff\xd8":
            return None
        open(f, "wb").write(r)
    im = Image.open(f); im.draft("RGB", (2800, 1400))          # une photo à 360 degrés dépliée en entier prend plusieurs centaines de Mo
    return im.convert("RGB")


def ortho(cache, x, y, L, n):
    p = dict(SERVICE="WMS", VERSION="1.3.0", REQUEST="GetMap", LAYERS="HR.ORTHOIMAGERY.ORTHOPHOTOS", STYLES="", CRS="EPSG:2154", BBOX=f"{x - L / 2},{y - L / 2},{x + L / 2},{y + L / 2}", WIDTH=n, HEIGHT=n, FORMAT="image/jpeg")
    return garde(cache, f"o_{x:.0f}_{y:.0f}_{L}_{n}.jpg", "https://data.geopf.fr/wms-r?" + urllib.parse.urlencode(p)) or Image.new("RGB", (n, n), (90, 90, 90))


def rue(cache, x, y, cap, W, H, loin=16):
    """Photo de rue prise devant l'entrée, tournée vers elle ; None si personne n'est passé par là."""
    from pyproj import Transformer
    A, R = Transformer.from_crs(2154, 4326, always_xy=True), Transformer.from_crs(4326, 2154, always_xy=True); a, b = A.transform(x - loin, y - loin), A.transform(x + loin, y + loin); L = []
    r = lis("https://api.panoramax.xyz/api/search?" + urllib.parse.urlencode(dict(bbox=f"{a[0]:.6f},{a[1]:.6f},{b[0]:.6f},{b[1]:.6f}", limit=60)))
    for f in json.loads(r or b'{"features": []}')["features"]:
        X, Y = R.transform(*f["geometry"]["coordinates"]); p = f["properties"]; az, champ = p.get("view:azimuth"), (p.get("pers:interior_orientation") or {}).get("field_of_view"); d = math.hypot(X - x, Y - y)
        if az is None or d < 2 or ((X - x) * math.cos(cap) + (Y - y) * math.sin(cap)) / d < 0.6:
            continue                                            # la photo doit être prise de la rue, en face
        # photos à 360 degrés des voitures de relevé : l'azimut est le cap de la voiture, le milieu de l'image est sa gauche (vérifié sur trois rues)
        e = (math.degrees(math.atan2(x - X, y - Y)) - az + (90 if champ == 360 else 0) + 180) % 360 - 180
        if champ == 360 or abs(e) < 30:
            L.append((d, e, champ == 360, f["id"], f["assets"]["hd" if champ == 360 else "sd"]["href"], p.get("datetime", "")[:7]))
    for d, e, tour, i, u, t in sorted(L)[:2]:
        im = garde(cache, f"r_{i}.jpg", u)
        if im is None:
            continue
        if tour:
            I = np.asarray(im); h, w = I.shape[:2]; f = W / 2 / math.tan(math.radians(45)); g, v = np.meshgrid(np.arange(W) - W / 2, np.arange(H) - H / 2); q = np.hypot(g, f)
            im = Image.fromarray(I[np.clip(((0.5 + np.arctan2(v, q) / math.pi) * h).astype(int), 0, h - 1), ((np.arctan2(g, f) + math.radians(e)) / (2 * math.pi) * w + w / 2).astype(int) % w])
        else:
            im.thumbnail((W, H))
        return im, t
    return None


def vignette(cache, q, J, r, L=44, n=400):
    x, y = q["x"], q["y"]; im = ortho(cache, x, y, L, n); im2 = im.copy(); d = ImageDraw.Draw(im2); s = n / L; px = lambda X, Y: ((X - x + L / 2) * s, n - (Y - y + L / 2) * s)
    for c in J["C"]:
        if abs((c[0] + c[2]) / 2 - x) < L and abs((c[1] + c[3]) / 2 - y) < L:
            d.line([px(*c[:2]), px(*c[2:4])], fill=TEINTES[c[4]], width=3)
    for o in J["O"]:
        if abs(o["x"] - x) < L / 2 and abs(o["y"] - y) < L / 2:
            a, b = px(o["x"], o["y"]); d.line([a, b, a + o["nx"] * 14, b - o["ny"] * 14], fill=(255, 255, 255), width=3); d.ellipse([a - 5, b - 5, a + 5, b + 5], fill=(255, 220, 0) if o["t"] in (8, 9) else (0, 160, 255), outline=(0, 0, 0))
    for p in J["P"]:
        if abs(p["x"] - x) < L / 2 and abs(p["y"] - y) < L / 2:
            m = 0.6 if p["t"] == "portillon" else 1.7; t = (-math.sin(p["cap"]) * m, math.cos(p["cap"]) * m); d.line([px(p["x"] - t[0], p["y"] - t[1]), px(p["x"] + t[0], p["y"] + t[1])], fill=(0, 255, 255), width=6)
    for z in (im, im2):
        e = ImageDraw.Draw(z); c = n / 2
        for a in ((c - 22, c, c - 10, c), (c + 10, c, c + 22, c), (c, c - 22, c, c - 10), (c, c + 10, c, c + 22)):
            e.line(a, fill=(255, 0, 0), width=2)
    w = int(n * 1.5); out = Image.new("RGB", (2 * n + w + 8, n + 16), (255, 255, 255)); out.paste(im, (0, 16)); out.paste(im2, (n + 4, 16)); e = ImageDraw.Draw(out)
    if r:
        out.paste(r[0], (2 * n + 8, 16))
    e.text((4, 2), f"{q['bloc']}  {q['t']}  {x:.0f} {y:.0f}    (jaune : garage, bleu : porte, cyan : entrée du jeu)    " + (f"photo de rue {r[1]}" if r else "pas de photo de rue"), fill=(0, 0, 0))
    return out


if __name__ == "__main__":
    P = argparse.ArgumentParser(); P.add_argument("avant"); P.add_argument("apres"); P.add_argument("sortie"); P.add_argument("blocs", nargs="*"); P.add_argument("--n", type=int, default=12); P.add_argument("--graine", type=int, default=1)
    P.add_argument("--genre", default="portail"); P.add_argument("--retires", action="store_true"); P.add_argument("--murees", action="store_true"); P.add_argument("--rue", action="store_true"); P.add_argument("--cache", default="v2/essais/tmp/cache_planche"); a = P.parse_args(); os.makedirs(a.cache, exist_ok=True); Q, T = [], {}
    genres = ("portillon",) if a.genre == "portillon" else ("portail", "piliers")
    for f in sorted(glob.glob(os.path.join(a.apres, "*_*.json"))):
        b = os.path.basename(f)[:-5]; g = os.path.join(a.avant, b + ".json")
        if a.blocs and b not in a.blocs or not os.path.exists(g):
            continue
        J, K = json.load(open(f)), json.load(open(g))
        if a.murees:
            T[b] = J; Q += [{**o, "bloc": b, "t": f"{'porte' if a.genre == 'portillon' else 'garage'}, clôture {o.get('g')} de {o.get('h')} m à {o.get('e')} m, chaussée à {o.get('d')} m,", "cap": math.atan2(o["ny"], o["nx"])} for o in J["O"] if o["clot"] and o["rue"] and (o["t"] in (8, 9)) == (a.genre != "portillon")]; continue
        u, v = (K, J) if a.retires else (J, K); V = np.array([[p["x"], p["y"]] for p in v["P"]] or [[0, 0]]); T[b] = J
        Q += [{**p, "bloc": b} for p in u["P"] if p["t"] in genres and np.hypot(*(V - [p["x"], p["y"]]).T).min() > 1.8]
    print(len(Q), "entrées", "encore murées" if a.murees else "retirées" if a.retires else "ajoutées"); random.Random(a.graine).shuffle(Q); I = []
    for q in Q[:a.n * (15 if a.rue else 1)]:
        r = rue(a.cache, q["x"], q["y"], q["cap"], 600, 400)
        if len(I) < a.n and (r or not a.rue):
            I.append(vignette(a.cache, q, T[q["bloc"]], r))
    if I:
        w, h = I[0].size; out = Image.new("RGB", (w, h * len(I)), (255, 255, 255))
        for k, i in enumerate(I):
            out.paste(i, (0, k * h))
        out.save(a.sortie, quality=86)
