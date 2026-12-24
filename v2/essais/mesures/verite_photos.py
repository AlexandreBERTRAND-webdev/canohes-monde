"""Planches de relevé à l'oeil, hors de Canohès : limites tirées au hasard dans les lignes du relevé laser, sans rien montrer de ce que le laser y voit.
À gauche l'orthophoto IGN à 20 cm (repères rouges aux deux bouts, point jaune : appareil photo), à droite la photo de rue Panoramax recadrée sur la limite.
Usage : python -I verite_photos.py <dossier des <bloc>.npz> <pano_<bloc>.json> <sortie> <graine> <bloc>:<rue>:<fond> ...
Écrit choix.json et planche_XX.jpg (deux limites par image)."""
import io, json, math, os, sys, time, urllib.request
import numpy as np
from PIL import Image, ImageDraw
from pyproj import Transformer

REL, PANO, OUT, GR = sys.argv[1:5]
os.makedirs(OUT, exist_ok=True); T = Transformer.from_crs(4326, 2154, always_xy=True); rng = np.random.default_rng(int(GR))


def lis(u):
    for k in range(4):
        try:
            return urllib.request.urlopen(u, timeout=60).read()
        except Exception:
            time.sleep(2 * 2 ** k)
    raise RuntimeError(u)


def photos(b):
    f = f"{PANO}/pano_{b}.json"; R = []
    for q in json.load(open(f)) if os.path.exists(f) else []:
        p = q["properties"]; x, y = T.transform(*q["geometry"]["coordinates"]); az = p.get("view:azimuth")
        if az is None:
            continue
        fov = (p.get("pers:interior_orientation") or {}).get("field_of_view") or 90
        R.append((x, y, math.radians(90 - az), fov, q["assets"].get("sd", q["assets"].get("hd"))["href"]))
    return R


choix = []
for spec in sys.argv[5:]:
    b, nr, nf = spec.split(":"); nr, nf = int(nr), int(nf); ix, iy = map(int, b.split("_")); O = np.array([ix * 2000, iy * 2000])
    z = np.load(f"{REL}/{b}.npz"); A, B, src, pg, pd = z["a"], z["b"], z["src"], z["pg"], z["pd"]; L = np.hypot(*(B - A).T); V = photos(b); P = np.array([v[:2] for v in V]).reshape(-1, 2)
    fac = z["fac"]; off = np.r_[0, np.cumsum(z["nc"].astype(int))]; pris, n = [], [0, 0]
    for k in rng.permutation(len(A)):
        if src[k] or L[k] < 5:
            continue
        rue = (pg[k] < 0) != (pd[k] < 0); a, c = A[k] + O, B[k] + O; m = (a + c) / 2
        if n[0] >= nr and n[1] >= nf or n[0 if rue else 1] >= (nr if rue else nf) or min((math.dist(m, q) for q in pris), default=99) < 25 or fac[off[k]:off[k + 1]].min() > 250:
            continue
        u = (c - a) / L[k]; w = np.array([-u[1], u[0]]) * (1 if pg[k] < 0 else -1)      # w regarde la rue
        vue = None
        if rue and len(V):
            d = P - m; r = np.hypot(*d.T); ok = np.flatnonzero((r > 3) & (r < 22) & (d @ w > 1.5)); best = 1e9
            for i in ok:
                dev = abs((math.atan2(-d[i][1], -d[i][0]) - V[i][2] + math.pi) % (2 * math.pi) - math.pi); demi = math.radians(V[i][3] / 2)
                if V[i][3] < 350 and dev > demi * 0.75:
                    continue
                cout = abs(r[i] - 9) + (0 if V[i][3] > 350 else 6 * dev) + 8 * abs((d[i] / r[i]) @ u)
                if cout < best:
                    best, vue = cout, i
        if rue and vue is None and len(V) > 100:
            continue
        pris.append(m); n[0 if rue else 1] += 1
        choix.append(dict(id=len(choix), bloc=b, a=a.tolist(), b=c.tolist(), L=round(float(L[k]), 1), rue=bool(rue), v=V[vue] if vue is not None else None))
print(len(choix), "limites")
W = 620; R = 15
def tuile(c):
    a, b = np.array(c["a"]), np.array(c["b"]); m = (a + b) / 2; pl = Image.new("RGB", (W + 1000, W))
    im = Image.open(io.BytesIO(lis(f"https://data.geopf.fr/wms-r?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=HR.ORTHOIMAGERY.ORTHOPHOTOS&STYLES=&CRS=EPSG:2154&BBOX={m[0]-R},{m[1]-R},{m[0]+R},{m[1]+R}&WIDTH={W}&HEIGHT={W}&FORMAT=image/jpeg"))).convert("RGB")
    px = lambda p: ((p[0] - m[0] + R) / (2 * R) * W, (m[1] + R - p[1]) / (2 * R) * W); d = ImageDraw.Draw(im); u = (b - a) / np.hypot(*(b - a)); n = np.array([-u[1], u[0]])
    for e in (a, b):
        for s in (1, -1):
            d.line([px(e + n * s * 0.9), px(e + n * s * 1.9)], fill=(255, 0, 0), width=4)
    if c["v"]:
        v = c["v"]; p = px(v[:2]); q = np.array(v[:2]) - m; p = px(m + q * min(1, 14 / max(1, np.abs(q).max()))); d.ellipse([p[0] - 7, p[1] - 7, p[0] + 7, p[1] + 7], fill=(255, 255, 0))
    pl.paste(im, (0, 0))
    if c["v"]:
        x, y, cap, fov, href = c["v"]; ph = Image.open(io.BytesIO(lis(href))).convert("RGB"); w, h = ph.size
        dev = lambda p: (cap - math.atan2(p[1] - y, p[0] - x) + math.pi) % (2 * math.pi) - math.pi
        if fov > 350:
            c0 = w / 2 + dev(m) / (2 * math.pi) * w; lw = w * 100 / 360; q = Image.new("RGB", (w * 2, h)); q.paste(ph, (0, 0)); q.paste(ph, (w, 0)); c0 = c0 % w
            c0 = c0 + w if c0 < lw / 2 else c0; ph = q.crop((int(c0 - lw / 2), int(h * 0.32), int(c0 + lw / 2), int(h * 0.32 + lw * W / 1000))); X = lambda p: 500 + ((dev(p) - dev(m) + math.pi) % (2 * math.pi) - math.pi) / math.radians(100) * 1000
        else:
            f = 0.5 / math.tan(math.radians(fov / 2)); s = min(1.0, h * 1000 / W / w); ph = ph.crop((0, int(max(0, h / 2 - w * W / 2000)), w, int(min(h, h / 2 + w * W / 2000)))); X = lambda p: (0.5 + f * math.tan(max(-1.3, min(1.3, dev(p))))) * 1000
        ph = ph.resize((1000, min(W, int(1000 * ph.height / ph.width)))); d = ImageDraw.Draw(ph)
        for e, col in ((a, (255, 0, 0)), (b, (0, 255, 255))):
            xx = X(e); d.line([(xx, 0), (xx, 60)], fill=col, width=7)
        pl.paste(ph, (W, 0))
    ImageDraw.Draw(pl).text((8, 6), f"{c['id']} {'RUE' if c['rue'] else 'FOND'} {c['L']} m  {c['bloc']}", fill=(255, 255, 0), font_size=28)
    return pl
for k in range(0, len(choix), 2):
    pl = Image.new("RGB", (W + 1000, 2 * W + 6))
    for i, c in enumerate(choix[k:k + 2]):
        pl.paste(tuile(c), (0, i * (W + 6)))
    pl.save(f"{OUT}/planche_{k // 2:02d}.jpg", quality=82)
json.dump(choix, open(f"{OUT}/choix.json", "w"))
