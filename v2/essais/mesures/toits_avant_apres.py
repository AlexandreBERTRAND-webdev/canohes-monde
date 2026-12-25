"""Planche avant / après la règle : photo IGN 20 cm, toit du jeu aujourd'hui, toit avec la règle, pour des bâtiments tirés au hasard.
Usage : python v2/essais/mesures/toits_avant_apres.py <sortie.jpg> <change|tous> <nombre> <graine> <dossier des toits_<bloc>.json.gz> <ix_iy> [...]
change : bâtiments plats aujourd'hui et en pente avec la règle ; tous : au hasard. Une requête IGN à la fois."""
import math, os, sys
import numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import toits_bilan as TB
import toits_planche as TP


def main():
    sortie, choix, n, graine, dos = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4]), sys.argv[5]
    r = np.random.default_rng(graine)
    V, k = [], 0
    for z in sys.argv[6:]:
        A, D = (TB.charge(f"{dos}/toits_{z}{s}.json.gz")["batiments"] for s in ("", "_apres"))
        D = {b["id"]: b for b in D}
        C = [(a, D[a["id"]]) for a in A if a["aire"] >= 15 and a["id"] in D and (choix == "tous" or (a["plat"] and not D[a["id"]]["plat"]))]
        print(z, len(C), "bâtiments possibles")
        for i in r.permutation(len(C))[: math.ceil(n / len(sys.argv[6:]))]:
            k += 1
            a, d = (dict(b, bloc=z, n=k) for b in C[i])
            va, vd = TP.vignette(a), TP.vignette(d)
            P = TP.PXL
            im = Image.new("RGB", (3 * P + 10, va.size[1]), (20, 20, 20))
            im.paste(va, (0, 0)); im.paste(vd.crop((P + 2, 0, 2 * P + 6, P)), (2 * P + 6, 0))
            V.append(im)
            print(k, z, a["id"], round(a["x"]), round(a["y"]), a["type"], a["toit"], "->", d["toit"], a["mtoit"], a["date"], [v["genre"] for v in d["volumes"]])
    w, h = V[0].size
    nc = 3
    S = Image.new("RGB", (nc * w, math.ceil(len(V) / nc) * h))
    for i, v in enumerate(V):
        S.paste(v, ((i % nc) * w, (i // nc) * h))
    S.save(sortie, quality=88)


if __name__ == "__main__":
    main()
