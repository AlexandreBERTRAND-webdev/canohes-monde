"""Pans de toit très raides (plus de 0,5 m par mètre) que le laser confirme par au moins un plan : combien sont vrais ? Tirage au hasard, photo aérienne à 20 cm et relief laser à 50 cm côte à côte.
Usage : python v2/essais/mesures/pans_raides.py <sortie> <dossier des relevés toits_*.json.gz> [nombre] [graine]
Vignette : photo, photo et volume (blanc) dans sa maison (jaune), relief laser ombré, coupe dans le sens de la pente (points : laser dans le volume ; trait : le plan qui leur va le mieux). Sort aussi raides.json et des comptes."""
import glob, gzip, io, json, math, os, random, sys, time, urllib.parse, urllib.request
import numpy as np
import shapely
from PIL import Image, ImageDraw

C, PX = 26.0, 312
WMS = "https://data.geopf.fr/wms-r?"


def lis(couche, x, y, n, format_):
    p = dict(SERVICE="WMS", VERSION="1.3.0", REQUEST="GetMap", LAYERS=couche, STYLES="", CRS="EPSG:2154", BBOX=f"{x - C / 2},{y - C / 2},{x + C / 2},{y + C / 2}", WIDTH=n, HEIGHT=n, FORMAT=format_)
    for k in range(6):
        try:
            return urllib.request.urlopen(WMS + urllib.parse.urlencode(p), timeout=60).read()
        except Exception:
            time.sleep(3 * 2 ** k)
    raise RuntimeError(couche)


def raides(d):
    S = []
    for f in sorted(glob.glob(os.path.join(d, "**", "toits_*.json.gz"), recursive=True)):
        if os.sep + "avant" + os.sep in f:
            continue
        with gzip.open(f) as s:
            J = json.load(s)
        X, Y = (2000 * int(v) for v in J["bloc"].split("_")); n = 0
        for b in J["batiments"]:
            b.pop("rvb", None)
            for v in b["volumes"]:
                n += 1
                if v["genre"] in ("pan", "deux", "croupe") and v["pente"] > 0.5 and v["n"]:
                    S.append(dict(bloc=J["bloc"], X=X, Y=Y, id=b["id"], type=b["type"], g=v["g"], maison=b["g"], h=b["h"], annee=b["annee"], amaison=b["aire"], nvol=len(b["volumes"]), lmaison=b["laser"], **{k: v[k] for k in ("genre", "aire", "pente", "n", "err", "laser", "sur")},
                                  autres=[w["pente"] for w in b["volumes"] if w["genre"] != "plat" and w is not v]))
        print(J["bloc"], n, "volumes,", sum(s["bloc"] == J["bloc"] for s in S), "raides vus par le laser", flush=True)
    return S


def vignette(r, k):
    q, m = shapely.from_wkt(r["g"]), shapely.from_wkt(r["maison"])
    c = q.centroid; x, y = c.x + r["X"], c.y + r["Y"]
    P = lambda g: [((a - c.x + C / 2) / C * PX, (C / 2 - (b - c.y)) / C * PX) for a, b in g.exterior.coords]
    im = Image.open(io.BytesIO(lis("ORTHOIMAGERY.ORTHOPHOTOS", x, y, 260, "image/jpeg"))).convert("RGB").resize((PX, PX), 3)
    n = int(C * 2); Z = np.frombuffer(lis("IGNF_LIDAR-HD_MNS_ELEVATION.ELEVATIONGRIDCOVERAGE.LAMB93", x, y, n, "image/x-bil;bits=32"), "<f4").reshape(n, n)
    a = (np.arange(n) + 0.5) / 2 - C / 2; XX, YY = np.meshgrid(a + c.x, -a + c.y)
    d = shapely.contains_xy(q.buffer(-0.3), XX, YY) & (Z > -1000)
    gy, gx = np.gradient(Z, 0.5); o = np.clip(150 + 90 * (gx - gy) / np.sqrt(1 + gx ** 2 + gy ** 2), 0, 255).astype(np.uint8)
    relief = Image.fromarray(o).convert("RGB").resize((PX, PX), 0); two = im.copy()
    for i in (two, relief):
        w = ImageDraw.Draw(i)
        for g in getattr(m, "geoms", [m]):
            w.line(P(g), fill=(255, 230, 0), width=1)
        for g in getattr(q, "geoms", [q]):
            w.line(P(g), fill=(255, 255, 255) if i is two else (255, 0, 0), width=2)
    coupe = Image.new("RGB", (PX, PX), "white"); w = ImageDraw.Draw(coupe); mes = None
    if d.sum() >= 6:
        A = np.column_stack([XX[d] - c.x, YY[d] - c.y, np.ones(d.sum())]); z = Z[d].astype(float); poids = np.ones(len(z))
        for _ in range(8):
            s = np.linalg.lstsq(A * poids[:, None], z * poids, rcond=None)[0]; e = z - A @ s; poids = 1 / np.maximum(np.abs(e), 0.08) ** 0.5
        p = math.hypot(*s[:2]); u = s[:2] / max(p, 1e-6); t = A[:, :2] @ u; mes = dict(pente=round(p, 2), ecart=round(float(np.median(np.abs(e))), 2), dz=round(float(z.max() - z.min()), 1), points=int(d.sum()))
        E = max(t.max() - t.min(), z.max() - z.min(), 4) * 1.15; tm, zm = (t.max() + t.min()) / 2, (z.max() + z.min()) / 2; B = lambda a, b: ((a - tm) / E * PX + PX / 2, PX / 2 - (b - zm) / E * PX)
        for a_, b_ in zip(t, z):
            i, j = B(a_, b_); w.ellipse([i - 2, j - 2, i + 2, j + 2], fill=(30, 60, 200))
        w.line([B(t.min(), s[2] + p * t.min()), B(t.max(), s[2] + p * t.max())], fill=(230, 60, 0), width=2)
    O = Image.new("RGB", (4 * PX + 12, PX + 28), "white")
    for i, v in enumerate((im, two, relief, coupe)):
        O.paste(v, (i * (PX + 4), 26))
    w = ImageDraw.Draw(O); w.text((2, 1), f"{k} {r['bloc']} {x:.0f} {y:.0f} {r['type']} {r['annee']} maison {r['amaison']:.0f} m2 en {r['nvol']} volumes ; pente des autres {sorted(r['autres'])[:9]}", fill="black")
    w.text((2, 13), f"volume {r['genre']} {r['aire']:.0f} m2, pente {r['pente']}, {r['n']} plans, erreur {r['err']}, fenetres laser {r['laser']} ; ajuste ici : {mes}", fill=(200, 0, 0))
    r["mesure"] = mes
    return O


def main():
    sortie, d, nb, graine = sys.argv[1], sys.argv[2], int(sys.argv[3]) if len(sys.argv) > 3 else 20, int(sys.argv[4]) if len(sys.argv) > 4 else 1
    os.makedirs(sortie, exist_ok=True)
    S = raides(d); print(len(S), "pans raides vus par le laser")
    for nom, f in dict(aire=lambda r: next((s for s in ("<10", "<20", "<40", "<80") if r["aire"] < int(s[1:])), ">=80"), plans=lambda r: min(r["n"], 5), pente=lambda r: round(min(r["pente"], 2), 1), volumes=lambda r: min(r["nvol"], 6), type=lambda r: r["type"],
                       laser=lambda r: "rien" if not r["laser"][0] else "pente > 0,45" if r["laser"][1] > 0.45 else "0,3 a 0,45" if r["laser"][1] > 0.3 else "moins de 0,3").items():
        c = {}
        for r in S:
            c[f(r)] = c.get(f(r), 0) + 1
        print(nom, dict(sorted(c.items(), key=lambda t: str(t[0]))))
    random.Random(graine).shuffle(S); json.dump(S, open(os.path.join(sortie, "raides.json"), "w")); L = []
    for k, r in enumerate(S[:nb]):
        L.append(vignette(r, k))
        if len(L) == 5 or k == nb - 1:
            O = Image.new("RGB", (L[0].size[0], len(L) * L[0].size[1]), "white")
            for i, v in enumerate(L):
                O.paste(v, (0, i * v.size[1]))
            O.save(os.path.join(sortie, f"raides_{k // 5}.jpg"), quality=88); L = []
    json.dump(S[:nb], open(os.path.join(sortie, "tires.json"), "w"))


if __name__ == "__main__":
    main()
