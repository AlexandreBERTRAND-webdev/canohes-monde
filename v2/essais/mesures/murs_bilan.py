"""Bilan des fiches de murs_sur_route.mjs : python murs_bilan.py <dossier de fiches> [nombre de pires lieux]"""
import collections, glob, json, sys
F = [json.load(open(f)) for f in glob.glob(sys.argv[1] + "/*_*.json")]
km = sum(f["stats"]["km"] for f in F); kmc = sum(f["stats"]["kmc"] for f in F)
print(len(F), "blocs,", round(km), "km de routes,", round(kmc), "km de chemins")
C = collections.defaultdict(lambda: [0, 0, 0, 0.0, set()])
sorte = lambda n: "route (n 0 à 2)" if n < 3 else {3: "bretelle", 4: "rond-point", 5: "chemin"}[n]
for f in F:
    for t in f["touches"]:
        k = (t["quoi"] if t["quoi"] != "case" else "case d'obstacle : " + t["genre"].split(" ")[0], sorte(t["route"]["n"]) if t["route"] else "carrefour, raccord")
        c = C[k]; c[0] += 1; c[1] += t["coupe"]; c[2] += t["long"] >= 1; c[3] += t["long"]; c[4].add(f["bloc"])
print(f"{'objet':38s}{'sur':22s}{'endroits':>9s}{'coupent':>9s}{'>= 1 m':>8s}{'mètres':>9s}{'blocs':>7s}")
for k, c in sorted(C.items(), key=lambda q: (q[0][0], -q[1][0])):
    print(f"{k[0]:38s}{k[1]:22s}{c[0]:9d}{c[1]:9d}{c[2]:8d}{c[3]:9.0f}{len(c[4]):7d}")
g = collections.Counter(); m = collections.Counter()
for f in F:
    for a, b in f["stats"]["clot_m"].items():
        m[a] += b
print("clôtures posées, en km :", {a: round(b / 1000) for a, b in m.most_common()}, "total", round(sum(m.values()) / 1000))
print("clôtures en travers d'un bitume (parking, cour) :", round(sum(f["stats"].get("bitume_m", 0) for f in F) / 1000, 1), "km")
print("portails", sum(f["stats"].get("portail", 0) for f in F), "piliers", sum(f["stats"].get("piliers", 0) for f in F))
n = int(sys.argv[2]) if len(sys.argv) > 2 else 12
for quoi in ("clôture", "bâtiment", "ouvrage", "portail", "talus ou trottoir", "muret de bord"):
    for nn, titre in ((lambda r: r["n"] < 5, "enrobé"), (lambda r: r["n"] == 5, "chemin")):
        L = [t for f in F for t in f["touches"] if t["quoi"] == quoi and t["coupe"] and t["route"] and nn(t["route"])]
        L.sort(key=lambda t: (t["route"]["imp"], -t["long"]))
        print(f"\n{quoi} en travers, {titre} : {len(L)}")
        for t in L[:n]:
            print("  ", t["genre"], t["long"], "m", t["x"], t["y"], {k: t["route"][k] for k in ("nom", "num", "n", "imp", "l", "cap")})
