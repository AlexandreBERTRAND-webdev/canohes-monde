"""Planches de façades redressées à regarder à l'oeil : vérifier la teinte lue, compter les volets, juger la matière.
Usage : python couleurs_planche.py <sortie.jpg> <dossier du relevé> [<dossier> ...] [--par 24] [--page 0] [--territoire T] [--min 0.4] [--liste choix.json] [--corrige table.json]
Chaque case : façade, numéro, territoire, année ; pastilles : teintes dominantes lues (et, avec --corrige, la teinte corrigée du bâtiment, en grand)."""
import argparse, glob, hashlib, json, os
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from skimage.color import lab2rgb

rgb = lambda c: tuple(int(round(v * 255)) for v in lab2rgb(np.array(c[:3], float)[None, None])[0, 0].clip(0, 1))


def lit(dossiers):
    for d in dossiers:
        for f in glob.glob(os.path.join(d, "**", "facades_*.jsonl"), recursive=True):
            for l in open(f):
                r = json.loads(l)
                for q in r["facades"]:
                    yield {**{k: r.get(k) for k in ("photo", "territoire", "appareil", "auteur", "date", "accord", "route")}, **q, "image": os.path.join(os.path.dirname(f), "vues", f"{r['photo']}_{q['n']}.jpg")}


def planche(L, sortie, col=6, l=310, h=230, corrige=None):
    F = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", 12); W = Image.new("RGB", (col * l, -(-len(L) // col) * h), "#222"); d = ImageDraw.Draw(W)
    for k, q in enumerate(L):
        x, y = k % col * l, k // col * h
        if os.path.exists(q["image"]):
            im = Image.open(q["image"]).convert("RGB"); e = min((l - 34) / im.width, (h - 20) / im.height); W.paste(im.resize((max(1, int(im.width * e)), max(1, int(im.height * e))), Image.LANCZOS), (x + 30, y + 17))
        d.text((x + 3, y + 1), f"{k} {q['territoire'][:9]} {q['annee'] or '-'} {(q['usage'] or '')[:5]} d{q['dist']:.0f} p{q['part']:.2f} a{q['accord'][1]:.2f} g{q['grain']}", fill="white", font=F)
        for j, t in enumerate(q["teintes"][:3]):
            d.rectangle([x + 2, y + 18 + j * 34, x + 27, y + 18 + j * 34 + int(6 + 26 * min(1, t[3] * 1.5))], fill=rgb(t))
        if corrige and q["cleabs"] in corrige:
            d.rectangle([x + 2, y + 130, x + 27, y + 200], fill=rgb(corrige[q["cleabs"]]), outline="yellow")
    W.save(sortie, quality=85)


if __name__ == "__main__":
    a = argparse.ArgumentParser(); a.add_argument("sortie"); a.add_argument("dossiers", nargs="+"); a.add_argument("--par", type=int, default=24); a.add_argument("--page", type=int, default=0); a.add_argument("--territoire"); a.add_argument("--min", type=float, default=0.0); a.add_argument("--volets", action="store_true", help="seulement des façades de logement entières, nettes et vues de face, une par bâtiment"); a.add_argument("--liste"); a.add_argument("--corrige"); a = a.parse_args()
    L = [q for q in lit(a.dossiers) if q["part"] >= a.min and (not a.territoire or q["territoire"] == a.territoire)];
    if a.volets:
        vus = set(); L = [q for q in L if q["part"] >= 0.58 and q["longueur"] >= 4.5 and q["hauteur"] >= 3 and q["accord"][1] >= 0.66 and q["incidence"] <= 48 and q["dist"] >= 5.5 and q["aire"] >= 40 and (q["usage"] or "") in ("Résidentiel", "Indifférencié", "Commercial et services") and q["clot"] < 0.5 and max(t[0] for t in q["teintes"]) > 26 and not (q["cleabs"] in vus or vus.add(q["cleabs"]))]
    L.sort(key=lambda q: hashlib.md5((q["photo"] + str(q["n"])).encode()).hexdigest()); L = L[a.page * a.par:(a.page + 1) * a.par]
    planche(L, a.sortie, corrige=json.load(open(a.corrige)) if a.corrige else None)
    if a.liste:
        json.dump([[k, q["photo"], q["n"], q["cleabs"], q["territoire"], q["annee"]] for k, q in enumerate(L)], open(a.liste, "w"))
