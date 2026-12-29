"""Note une ou plusieurs cartes du sol contre les points vérifiés à l'oeil (sols_verite.json). Usage : sols_note.py <dossier de .sol> [autre dossier ...]
Groupes : bitume ; clair (béton, dallage, gravier : classe 9 du jeu) ; terre (labour, vigne, chemin) ; vegetal (herbe, friche, arbres). Le sol sous un arbre est jugé « vegetal »."""
import collections, json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sols_outils import *
V = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "sols_verite.json")))["points"]
VR = {"bitume": "bitume", "dur clair": "clair", "gravier": "clair", "herbe": "vegetal", "arbre": "vegetal", "terre": "terre"}
JEU = {10: "bitume", 9: "clair", 18: "clair", 19: "clair", 8: "clair", 2: "terre", 3: "terre", 16: "terre", 17: "rail", 13: "eau", 7: "clair"}
G = ["bitume", "clair", "terre", "vegetal"]
for d in sys.argv[1:]:
    B = {b: np.fromfile(os.path.join(d, b + ".sol"), np.uint8).reshape(1000, 1000) for b in sorted({v[0] for v in V}) if os.path.exists(os.path.join(d, b + ".sol"))}
    M = collections.Counter(); par = collections.defaultdict(lambda: [0, 0])
    for b, x, y, genre, e in V:
        if e not in VR or b not in B:
            continue
        ix, iy = map(int, b.split("_")); k = int(B[b][int((iy * 2000 + 2000 - y) // 2), int((x - ix * 2000) // 2)])
        p, v = JEU.get(k, "vegetal"), VR[e]
        M[v, p] += 1
        for c in (("tous", genre), (v, genre), ("tous", b)):
            par[c][0] += p == v; par[c][1] += 1
        if genre == "h":                                          # l'erreur qui se voit : dur pris pour du végétal ou de la terre, ou l'inverse
            par["dur ou non", "h"][0] += (p in G[:2]) == (v in G[:2]); par["dur ou non", "h"][1] += 1
    print(f"\n== {d}")
    print("vrai \\ carte " + "".join(f"{g:>9s}" for g in G + ["autre"]))
    for v in G:
        l = [M[v, p] for p in G]; print(f"{v:12s} " + "".join(f"{n:9d}" for n in l + [sum(n for (a, p), n in M.items() if a == v and p not in G)]))
    for (a, g), (b, n) in sorted(par.items()):
        print(f"  {a:10s} {dict(h='au hasard', p='dans les parkings').get(g, g):18s} {b:3d} / {n:3d} = {100 * b / n:3.0f} %")
