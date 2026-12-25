"""Photos de rue libres (Panoramax, CC-BY-SA 4.0) qui regardent chaque grande enseigne : couverture et planche à regarder.
Usage : python -I v2/essais/mesures/magasins_panoramax.py <magasins.json> <sortie.jpg> [aire minimale du bâtiment] [photos au plus sur la planche] [par enseigne : au plus tant de magasins de chaque enseigne]
Les vues à 360 degrés sont recadrées vers le bâtiment."""
import io, json, math, sys, time, urllib.request
from PIL import Image, ImageDraw, ImageFont
from pyproj import Transformer

DE, VERS = Transformer.from_crs(2154, 4326, always_xy=True), Transformer.from_crs(4326, 2154, always_xy=True)
P = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 13)


def lis(u):
    for k in range(4):
        time.sleep(0.35)
        try:
            return urllib.request.urlopen(urllib.request.Request(u, headers={"User-Agent": "Mozilla/5.0"}), timeout=60).read()
        except Exception as e:
            err = e; time.sleep(5 * 2 ** k)
    raise err


M, f, mini, nb = json.load(open(sys.argv[1])), sys.argv[2], float(sys.argv[3]) if len(sys.argv) > 3 else 350, int(sys.argv[4]) if len(sys.argv) > 4 else 32
PAR = int(sys.argv[5]) if len(sys.argv) > 5 else 0
G = [m for m in M if m["nature"] == "magasin" and m["enseigne"] and (m.get("batiment") or {}).get("aire", 0) > mini]
V, couvert, vus, deja = [], 0, 0, {}
for m in G:
    if PAR and deja.get(m["enseigne"], 0) >= PAR:
        continue
    lo0, la0 = DE.transform(m["x"] - 130, m["y"] - 130); lo1, la1 = DE.transform(m["x"] + 130, m["y"] + 130)
    F = json.loads(lis(f"https://api.panoramax.xyz/api/search?bbox={lo0:.6f},{la0:.6f},{lo1:.6f},{la1:.6f}&limit=300"))["features"]
    couvert += bool(F); r = math.sqrt(m["batiment"]["aire"]) / 2; C = []
    for q in F:
        x, y = VERS.transform(*q["geometry"]["coordinates"]); d = math.hypot(m["x"] - x, m["y"] - y)
        az, fov = q["properties"].get("view:azimuth"), (q["properties"].get("pers:interior_orientation") or {}).get("field_of_view") or 70
        if az is None or d < r + 8 or d > r + 110:
            continue
        e = abs((math.degrees(math.atan2(m["x"] - x, m["y"] - y)) - az + 180) % 360 - 180)
        if fov > 300 or e < fov / 2 + 5:
            note = (0 if fov > 300 else e) + abs(d - r - 25) / 2 + 4 * max(0, 2026 - int(q["properties"]["datetime"][:4]))
            C.append((note, q, round(d), q["properties"]["datetime"][:7], fov, (math.degrees(math.atan2(m["x"] - x, m["y"] - y)) - az + 180) % 360 - 180))
    m["photos"] = [len(F), len(C)]; vus += bool(C)
    if C:
        deja[m["enseigne"]] = deja.get(m["enseigne"], 0) + 1
        V.append((m, min(C, key=lambda c: c[0])))
print(len(G), "magasins ; avec une photo à moins de 130 m :", couvert, "; avec une photo qui regarde le bâtiment :", vus)
print([(m["nom"], m["bloc"], *c[2:4], c[1]["id"]) for m, c in V], flush=True)
T = []
for m, c in V[:nb]:
    a = c[1]["assets"]; im = Image.open(io.BytesIO(lis((a.get("sd") or a["thumb"])["href"]))).convert("RGB")
    if c[4] > 300:                                                  # recadre 80 degrés autour de la direction du magasin
        w, h = im.size; g = int(w / 2 + c[5] / 360 * w - w * 0.11); L = Image.new("RGB", (int(w * 0.22), int(h * 0.27)))
        for d in (-w, 0, w):
            L.paste(im, (d - g, -int(h * 0.31)))
        im = L.resize((620, int(620 * L.size[1] / L.size[0])))
    im.thumbnail((620, 420))
    ImageDraw.Draw(im).rectangle([0, 0, 620, 17], fill="black"); ImageDraw.Draw(im).text((3, 1), f"{m['nom'][:30]} {m['bloc']} {c[2]} m {c[3]}", fill="white", font=P); T.append(im)
if T:
    H = 420; I = Image.new("RGB", (3 * 624, -(-len(T) // 3) * H))
    for k, i in enumerate(T):
        I.paste(i, (k % 3 * 624, k // 3 * H))
    I.save(f, quality=80); print(I.size)
