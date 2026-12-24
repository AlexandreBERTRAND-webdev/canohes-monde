"""Choisit au hasard des limites de parcelle à relever à l'oeil, et prépare une planche par limite : orthophoto 20 cm, laser (hauteur du sursol) et photo de rue Panoramax.
Usage : python -I verite_choix.py <cache> <photos Panoramax .json> <dossier jeu_<bloc>.json> <sortie> [nombre sur rue] [nombre de fond]"""
import io, json, math, os, sys, time, urllib.request
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from limites import cotes, jeu
from PIL import Image, ImageDraw
from pyproj import Transformer

CACHE, PANO, JEU, OUT = sys.argv[1:5]
NR, NF = int(sys.argv[5]) if len(sys.argv) > 5 else 40, int(sys.argv[6]) if len(sys.argv) > 6 else 20
os.makedirs(OUT, exist_ok=True)
T = Transformer.from_crs(4326, 2154, always_xy=True)
vues = []
for f in json.load(open(PANO))["features"]:
    x, y = T.transform(*f["geometry"]["coordinates"])
    vues.append((x, y, math.radians(90 - f["properties"]["view:azimuth"]), f["assets"]["sd"]["href"], f["id"]))
V = np.array([v[:3] for v in vues])


def lis(u):
    for k in range(4):
        try:
            return urllib.request.urlopen(urllib.request.Request(u, headers={"User-Agent": "Mozilla/5.0"}), timeout=60).read()
        except Exception as e:
            time.sleep(2 * 2 ** k)
    raise RuntimeError(u)


rng = np.random.default_rng(66)
tous = []
for ix, iy in ((343, 3086), (343, 3087)):
    d = json.load(open(f"{JEU}/jeu_{ix}_{iy}.json"))
    C = jeu(cotes(f"{CACHE}/d_{ix}_{iy}", ix, iy, d["routes"]), d["clot"])
    for c in C:
        c["bloc"] = f"{ix}_{iy}"
        c["m"] = [ix * 2000 + (c["a"][0] + c["b"][0]) / 2, iy * 2000 + (c["a"][1] + c["b"][1]) / 2]
        c["O"] = [ix * 2000, iy * 2000]
    tous += C
print(len(tous), "côtés,", sum(c["rue"] for c in tous), "sur rue ; jeu présent sur", np.mean([c["jeu_part"] > 0.5 for c in tous]).round(3))
json.dump(tous, open(f"{OUT}/cotes.json", "w"))
choix = []
for k in rng.permutation(len(tous)):
    c = tous[k]
    if min((math.dist(c["m"], o["m"]) for o in choix), default=99) < 18:
        continue
    d = V[:, :2] - c["m"]
    r = np.hypot(*d.T)
    if c["rue"] and sum(o["rue"] for o in choix) < NR:
        dev = np.degrees((np.arctan2(-d[:, 1], -d[:, 0]) - V[:, 2] + np.pi) % (2 * np.pi) - np.pi)
        ok = np.flatnonzero((r > 3.5) & (r < 16) & (np.abs(dev) > 9) & (np.abs(dev) < 52) & (np.sum(-d * c["n"], 1) < -1.5))
        if len(ok):
            i = ok[np.argmin(np.abs(np.abs(dev[ok]) - 33) + np.abs(r[ok] - 9) * 2)]
            choix.append(dict(c, vue=int(i)))
    elif not c["rue"] and r.min() < 60 and sum(not o["rue"] for o in choix) < NF:
        choix.append(c)
    if len(choix) >= NR + NF:
        break
choix.sort(key=lambda c: not c["rue"])
mns = {b: np.load(f"{CACHE}/d_{b}/v_mns.npy", mmap_mode="r") for b in ("343_3086", "343_3087")}
mnt = {b: np.load(f"{CACHE}/d_{b}/v_mnt.npy", mmap_mode="r") for b in ("343_3086", "343_3087")}
for n, c in enumerate(choix):
    c["id"] = n
    x, y = c["m"]
    R, W = (16, 640) if c["rue"] else (18, 640)
    im = Image.open(io.BytesIO(lis(f"https://data.geopf.fr/wms-r?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=HR.ORTHOIMAGERY.ORTHOPHOTOS&STYLES=&CRS=EPSG:2154&BBOX={x-R},{y-R},{x+R},{y+R}&WIDTH={W}&HEIGHT={W}&FORMAT=image/jpeg"))).convert("RGB")
    px = lambda p: ((p[0] - x + R) / (2 * R) * W, (y + R - p[1]) / (2 * R) * W)
    lx, ly = x - c["O"][0], y - c["O"][1]
    r0, c0 = int((2150 - ly - R) * 2), int((lx + 150 - R) * 2)
    s = np.array(mns[c["bloc"]][r0:r0 + 4 * R, c0:c0 + 4 * R]); t = np.array(mnt[c["bloc"]][r0 // 2:r0 // 2 + 2 * R + 1, c0 // 2:c0 // 2 + 2 * R + 1])
    t = np.repeat(np.repeat(t, 2, 0), 2, 1)[r0 % 2:, c0 % 2:][:4 * R, :4 * R]
    h = np.clip(s - t, 0, 3) / 3
    las = Image.fromarray((np.dstack([h ** 0.6, np.clip(h * 1.2, 0, 1), 1 - h]) * 255).astype("u1")).resize((W, W), Image.NEAREST)
    a, b = np.array(c["a"]) + c["O"], np.array(c["b"]) + c["O"]
    N = np.array(c["n"])
    for q in (im, las):
        dr = ImageDraw.Draw(q)
        for e in (a, b):                                        # deux repères hors de la ligne, pour ne pas cacher ce qu'on cherche
            for sg in (1.2, -1.2):
                p0, p1 = px(e + N * sg), px(e + N * sg * 1.9)
                dr.line([p0, p1], fill=(255, 0, 0), width=4)
        if "vue" in c:
            v = vues[c["vue"]]
            p0, p1 = px(v[:2]), px((v[0] + 3 * math.cos(v[2]), v[1] + 3 * math.sin(v[2])))
            dr.line([p0, p1], fill=(255, 255, 0), width=4); dr.ellipse([p0[0] - 6, p0[1] - 6, p0[0] + 6, p0[1] + 6], fill=(255, 255, 0))
    pl = Image.new("RGB", (W * 2 + (1000 if "vue" in c else 0), W))
    pl.paste(im, (0, 0)); pl.paste(las, (W, 0))
    if "vue" in c:
        v = vues[c["vue"]]
        ph = Image.open(io.BytesIO(lis(v[3]))).convert("RGB")
        ph = ph.resize((1000, int(1000 * ph.height / ph.width)))
        dr = ImageDraw.Draw(ph)
        for e, col in ((a, (255, 0, 0)), (b, (0, 255, 255))):
            t_ = (math.atan2(e[1] - v[1], e[0] - v[0]) - v[2] + math.pi) % (2 * math.pi) - math.pi
            xx = 500 - math.degrees(t_) / 60 * 500             # environ 120 degrés de champ
            if 0 <= xx < 1000:
                dr.line([(xx, 0), (xx, 40)], fill=col, width=6)
        pl.paste(ph.crop((0, max(0, ph.height // 2 - W // 2), 1000, ph.height // 2 + W // 2)), (2 * W, 0))
    ImageDraw.Draw(pl).text((8, 6), f"{n} {'RUE' if c['rue'] else 'FOND'} L={c['L']} jeu={c['jeu']}" if False else f"{n} {'RUE' if c['rue'] else 'FOND'} L={c['L']}", fill=(255, 255, 0), font_size=26)
    pl.save(f"{OUT}/v{n:02d}.jpg", quality=80)
json.dump(choix, open(f"{OUT}/choix.json", "w"))
print(len(choix), "limites choisies")
