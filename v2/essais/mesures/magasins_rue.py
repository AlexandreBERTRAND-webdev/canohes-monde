"""Façade d'un magasin vue de la rue (photos libres Panoramax), recadrée sur le mur d'entrée : pour lire la vraie couleur d'une enseigne et la comparer à celle du jeu.
Usage : python -I v2/essais/mesures/magasins_rue.py planche <magasins.json> <sortie.jpg> <identifiants...>       (a,b,c : le premier qui a une photo) une photo recadrée par magasin, et <sortie>.json : photo, date, cadre
        python -I v2/essais/mesures/magasins_rue.py mesure <releves.json> <enseignes.json>                       écart entre la couleur relevée sur la photo et celle du jeu
Rien n'est repris dans le jeu : ni image, ni dessin. Deux secondes entre deux magasins."""
import io, json, math, sys, time, urllib.parse, urllib.request

H = {"User-Agent": "Mozilla/5.0 (script de mesure)"}


def lis(u):
    for k in range(4):
        try:
            return urllib.request.urlopen(urllib.request.Request(u, headers=H), timeout=60).read()
        except Exception as e:
            err = e; time.sleep(4 * 2 ** k)
    raise err


def planche(fiches, sortie, ids):
    from PIL import Image, ImageDraw
    from pyproj import Transformer
    A, B = Transformer.from_crs(2154, 4326, always_xy=True), Transformer.from_crs(4326, 2154, always_xy=True)
    M = {m["id"]: m for m in json.load(open(fiches))["magasins"]}; V, N = [], {}
    for i in (i for q in ids for i in q.split(",")):
        if any(i in q.split(",") and any(j in N for j in q.split(",")) for q in ids):
            continue                                               # « a,b,c » : le premier magasin de cette chaîne qui a une photo
        m = M[i]; e = m["entree"]
        if not e:
            print(i, m["nom"], "sans entrée"); continue
        P = ((e[0], e[1]), (e[2], e[3])); c = ((e[0] + e[2]) / 2, (e[1] + e[3]) / 2); W = math.dist(*P); n = ((e[3] - e[1]) / W, -(e[2] - e[0]) / W); r = 95
        a, b = A.transform(c[0] - r, c[1] - r), A.transform(c[0] + r, c[1] + r); time.sleep(1)
        F = json.loads(lis("https://api.panoramax.xyz/api/search?" + urllib.parse.urlencode({"bbox": f"{a[0]},{a[1]},{b[0]},{b[1]}", "limit": 400})))["features"]; L = []
        for f in F:
            x, y = B.transform(*f["geometry"]["coordinates"][:2]); az, q = f["properties"].get("view:azimuth"), f["properties"].get("pers:interior_orientation") or {}; d = math.dist((x, y), c); devant = ((x - c[0]) * n[0] + (y - c[1]) * n[1]) / max(d, 1)
            if az is None or not 9 < d < 95 or devant < 0.35:
                continue
            fov = q.get("field_of_view") or 70; dev = (math.degrees(math.atan2(c[0] - x, c[1] - y)) - az + 180) % 360 - 180
            if fov > 300 or abs(dev) < fov / 2 - 6:
                L.append((d / 40 + (1 - devant) + 0.15 * max(0, 2025 - int(f["properties"]["datetime"][:4])) - 0.4 * (fov <= 300), d, dev, fov, f, x, y))
        print(i, m["nom"], len(F), "photos,", len(L), "de face", flush=True)
        if not L:
            continue
        _, d, dev, fov, f, x, y = min(L, key=lambda v: v[0]); im = Image.open(io.BytesIO(lis(f["assets"]["hd" if fov > 300 else "sd"]["href"]))).convert("RGB"); w, h = im.size
        demi = min(38, math.degrees(math.atan2(W / 2 + 5, d)) + 4)
        if fov > 300:                                              # équirectangulaire
            j = Image.new("RGB", (2 * w, h)); j.paste(im, (0, 0)); j.paste(im, (w, 0)); u = (dev / 360 + 0.5) % 1 * w; u += w * (u < demi / 360 * w)
            haut = math.degrees(math.atan2(max(m["h"] or 6, 6) + 3, max(d - 4, 5))); cadre = (u - demi / 360 * w, h * (0.5 - min(haut, 50) / 180), u + demi / 360 * w, h * (0.5 + 6 / 180)); im = j.crop(tuple(map(int, cadre)))
        else:
            z = w / 2 / math.tan(math.radians(fov / 2)); u = w / 2 + z * math.tan(math.radians(dev)); k = z * math.tan(math.radians(min(demi, 34))); im = im.crop((int(max(0, u - k)), int(h * 0.12), int(min(w, u + k)), int(h * 0.72)))
        im.thumbnail((640, 330)); N[i] = dict(nom=m["nom"], photo=f["id"], date=f["properties"]["datetime"][:10], distance=round(d), case=len(V)); g = ImageDraw.Draw(im); g.rectangle([0, 0, 640, 13], fill="black"); g.text((2, 1), f"{len(V)} {i} {m['nom'][:30]} {f['properties']['datetime'][:7]} {d:.0f} m", fill="white"); V.append(im)
    I = Image.new("RGB", (3 * 644, max(1, -(-len(V) // 3)) * 334), "white")
    for k, im in enumerate(V):
        I.paste(im, (k % 3 * 644, k // 3 * 334))
    I.save(sortie, quality=92); json.dump(N, open(sortie + ".json", "w"), ensure_ascii=False, indent=1)


if __name__ == "__main__":
    if sys.argv[1] == "planche":
        planche(sys.argv[2], sys.argv[3], sys.argv[4:])
