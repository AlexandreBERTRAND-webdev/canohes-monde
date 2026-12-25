"""Ombrières solaires des parkings, lues sur l'orthophoto à 20 cm : la plupart ont été posées après le relevé laser, qui ne les voit donc pas.
Usage : python v2/departement/parkings_ombrieres.py <communs> <sortie.json> [<k>/<n> | vus]    lit les parkings de plus de 900 m2 ; vus : seulement ceux relus à l'oeil
        python v2/departement/parkings_ombrieres.py --reunit <sortie.json> <morceau.json> ...
        python v2/departement/parkings_ombrieres.py --planche <communs> <lu.json> <image.jpg> [graine]    dessine ce qui est lu, pour contrôle à l'oeil

Un toit de panneaux est un rectangle bleu nuit, uni, de plus de 90 m2. Une ombre portée est plus sombre, plus tachée, et a rarement quatre bords droits ; ce qui restait de faux a été écarté à l'oeil (FAUX).
Résultat : { id du parking : [[x, y, cap de la longueur, longueur, largeur], ...] } en Lambert-93, (x, y) = centre. Livré en departement/parkings_ombrieres.json, posé par decor_parkings.ombrieres."""
import json, math, os, sys, time
import numpy as np
import shapely
from scipy import ndimage as ndi
from shapely.geometry import shape

from parkings_places import R, image

AIRE = 900


def charge(com):
    L = [(shapely.make_valid(shapely.force_2d(shape(f["geometry"]))), f["properties"]) for f in json.load(open(com + "/parkings.geojson"))["features"]]
    return sorted((q for q in L if q[0].area > AIRE or q[1]["id"] in TRACES), key=lambda q: q[1]["id"])


# relus à l'oeil le 24/12/2026 : ombres de bâtiments ou d'arbres, toits
FAUX = set("p680326_6170106 p680435_6170286 p686724_6158986 p688923_6151285 p698697_6185463 p701865_6163562 p703633_6161554 p703853_6161061 p703894_6160062 p704494_6159800 p680206_6155733 p702741_6171215 p661535_6172092 p669119_6174835 p686860_6186353 p689569_6175685".split())
# vraies ombrières : on y lit aussi les panneaux gris et ceux dont la trame blanche éclaircit la couleur
VRAIS = set("p615522_6156239 p668475_6174333 p670067_6175211 p678366_6176070 p687310_6173753 p688296_6174561 p689158_6182480 p690440_6176339 p690703_6181776 p690756_6188710 p691158_6182268 p691902_6178714 p693025_6186174 p693483_6176955 p693735_6167647 p694180_6181705 p694234_6181155 p700052_6167832 p701057_6178057 p701198_6178023".split())

# trame blanche trop large pour être lue : tracées à la main sur la même photo
TRACES = {"p678366_6176070": [[678375.0, 6176091.1, 2.739, 38.0, 11.1], [678369.2, 6176074.2, 2.732, 35.0, 11.5], [678362.8, 6176057.8, 2.735, 30.0, 11.5], [678357.1, 6176041.1, 2.736, 26.7, 11.6]],
          "p615522_6156239": [[615522.5, 6156239.0, 3.12, 22.1, 8.4]]}
# relevé du 25/12/2026 : toutes les vignettes de parkings de plus de 650 m2 regardées une à une ; ce que la lecture manquait ou prenait avec son ombre est tracé à l'oeil
TRACES.update(json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "parkings_ombrieres_yeux.json"))))


def panneaux(g, sur=False):
    """Rectangles de panneaux dans l'emprise d'un parking. sur : le parking en porte, relu à l'oeil ; on ajoute alors ceux de teinte plus pâle, s'ils sont bien rectangulaires et ne recouvrent rien."""
    out = lit(g, False)
    if sur:
        for o in sorted(lit(g, True), key=lambda o: -o[3] * o[4]):
            q = shapely.Polygon(rectangle(o))
            if all(q.intersection(shapely.Polygon(rectangle(p))).area < 0.2 * q.area for p in out):
                out.append(o)
    return out


def lit(g, sur):
    """Une lecture, sévère ou large (débord de 10 m : une ombrière dépasse souvent le contour)."""
    from rasterio import features
    from rasterio.transform import from_origin
    x0, y0, x1, y1 = g.bounds; x0, y0 = math.floor(x0 - 10), math.floor(y0 - 10); w, h = math.ceil(x1 + 10) - x0, math.ceil(y1 + 10) - y0; y1 = y0 + h
    if max(w, h) > 900:
        return []
    s = ndi.uniform_filter(image(x0, y0, w, h).astype(np.float32), (9, 9, 1)); lum = s.mean(-1); br = s[..., 2] / (s[..., 0] + 1)      # moyenne sur 1,8 m : la trame blanche des panneaux se fond
    m = (br > (1.17 if sur else 1.28)) & (s[..., 2] > s[..., 1] * (1.05 if sur else 1.09)) & (lum < (140 if sur else 125)) & (lum > 62)
    m = ndi.binary_opening(ndi.binary_closing(m, iterations=2), iterations=8); lab, n = ndi.label(m); out = []
    for i in range(1, n + 1):
        q = lab == i
        if q.sum() * R * R < 55:
            continue
        t = max((shape(o) for o, _ in features.shapes(q.astype(np.uint8), mask=q, transform=from_origin(x0, y1, R, R))), key=lambda o: o.area)
        r = shapely.minimum_rotated_rectangle(t.simplify(0.5)); K = shapely.get_coordinates(r)[:4]; u, v = K[1] - K[0], K[3] - K[0]
        if np.hypot(*u) < np.hypot(*v):
            u, v = v, u
        Lo, La = float(np.hypot(*u)), float(np.hypot(*v)); part = t.area / r.area
        if part < (0.84 if sur else 0.68) or t.area < (60 if sur else 90) or La < 4.2 or Lo < 10 or lum[q].std() > (20 if sur else 13) or br[q].mean() < (1.2 if sur else 1.36) or r.intersection(g).area < 0.5 * r.area:
            continue
        c = r.centroid; La = max(4.5, La - (1.5 if part < 0.85 else 0.3)); out.append([round(c.x, 1), round(c.y, 1), round(math.atan2(u[1], u[0]) % math.pi, 3), round(Lo, 1), round(La, 1)])
    return out


def rectangle(o):
    x, y, a, L, l = o; u, v = np.array([math.cos(a), math.sin(a)]) * L / 2, np.array([-math.sin(a), math.cos(a)]) * l / 2; c = np.array([x, y])
    return np.array([c - u - v, c + u - v, c + u + v, c - u + v, c - u - v])


def planche(com, lu, sortie, graine=0):
    import random
    from PIL import Image, ImageDraw
    P = {p["id"]: g for g, p in charge(com)}; Lu = json.load(open(lu)); ids = [i for i in Lu if i in P]; random.Random(int(graine)).shuffle(ids); W = []
    for i in ids[:30]:
        x0, y0, x1, y1 = P[i].bounds; x0, y0, x1, y1 = x0 - 10, y0 - 10, x1 + 10, y1 + 10; w, h = x1 - x0, y1 - y0; im = Image.fromarray(image(x0, y0, w, h)); z = 396 / max(im.size)
        im = im.resize((max(1, round(im.size[0] * z)), max(1, round(im.size[1] * z)))); d = ImageDraw.Draw(im)
        for o in Lu[i]:
            d.line([((x - x0) / R * z, (y1 - y) / R * z) for x, y in rectangle(o)], fill=(255, 40, 40), width=2)
        o = Image.new("RGB", (400, 414), "white"); o.paste(im, (0, 14)); ImageDraw.Draw(o).text((2, 1), f"{i} {P[i].area:.0f} m2", fill="black"); W.append(o)
    o = Image.new("RGB", (400 * 5, 414 * -(-len(W) // 5)), "white")
    for k, q in enumerate(W):
        o.paste(q, (k % 5 * 400, k // 5 * 414))
    o.save(sortie, quality=85)


def main():
    if sys.argv[1] == "--planche":
        return planche(*sys.argv[2:])
    if sys.argv[1] == "--reunit":
        T = {}
        for f in sys.argv[3:]:
            T.update(json.load(open(f)))
        json.dump(dict(sorted(T.items())), open(sys.argv[2], "w"), separators=(",", ":")); print(len(T), "parkings,", sum(map(len, T.values())), "ombrières,", round(sum(o[3] * o[4] for q in T.values() for o in q)), "m2"); return
    q = sys.argv[3] if len(sys.argv) > 3 else "0/1"; L = charge(sys.argv[1]); T, t0 = {}, time.time()
    L = [w for w in L if w[1]["id"] in VRAIS | set(TRACES)] if q == "vus" else L[int(q.split("/")[0])::int(q.split("/")[1])]
    for j, (g, p) in enumerate(L):
        try:
            o = [] if p["id"] in FAUX else TRACES.get(p["id"]) or panneaux(g, p["id"] in VRAIS)
        except Exception as e:
            print("raté", p["id"], repr(e), flush=True); continue
        if o:
            T[p["id"]] = o
        if j % 100 == 99:
            print(j + 1, "sur", len(L), f"{time.time() - t0:.0f} s,", len(T), "avec ombrières", flush=True)
    json.dump(T, open(sys.argv[2], "w"), separators=(",", ":")); print(len(L), "parkings lus,", len(T), "avec ombrières")


if __name__ == "__main__":
    main()
