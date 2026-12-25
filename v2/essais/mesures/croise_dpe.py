"""Croise le jeu et les diagnostics énergétiques, bâtiment par bâtiment. python v2/essais/mesures/croise_dpe.py <dossier des bati_*.csv> murs_*.csv
Balcon du jeu = porte-fenêtre à garde-corps à l'étage, loggia ou balcon saillant. Balcon du diagnostic = au moins un logement du groupe a un balcon au-dessus d'une baie."""
import collections, csv, glob, json, os, sys
D, B = sys.argv[1], {}
for f in glob.glob(os.path.join(D, "bati_*.csv")):
    for r in csv.DictReader(open(f)):
        if r["dedans"] == "True":
            B[r["bloc"], r["cleabs"]] = r
J = {}
for f in sys.argv[2:]:
    for r in csv.DictReader(open(f)):
        k = r["bloc"], r["cleabs"]
        j = J.setdefault(k, dict(type=r["type"], epoque=r["epoque"], a_topo=r["a_topo"], a_jeu=float(r["a_jeu"]), niv=int(r["niv"]), aire=float(r["aire"]), g=0, l=0, logts=int(r["logts"]), usage=r["usage"]))
        j["g"] += int(r["pfv_etage"]); j["l"] += int(r["loggia"]) + int(r["balcon"])
EP = lambda a: "ancien" if a < 1949 else "moderne" if a < 1990 else "recent" if a < 2012 else "contemporain"
res = {}
C = collections.defaultdict(list)
gr = collections.defaultdict(list)
for k, j in J.items():
    b = B.get(k)
    if not b or j["niv"] < 2 or b["balcon"] == "" or j["aire"] < 35:
        continue
    d = float(b["balcon"])
    fam = "immeuble" if j["type"] in ("immeuble", "hlm") else "maison de village" if j["type"] == "ville_ancien" else "maison" if j["type"] in ("villa", "pavillon", "contemporain") else j["type"]
    C[fam + " " + (j["epoque"] if fam != "maison de village" else "")].append((j["g"] + j["l"] > 0, d > 0))
for f, L in sorted(C.items(), key=lambda t: -len(t[1])):
    if len(L) >= 15:
        res[f] = dict(n=len(L), jeu=round(sum(a for a, _ in L) / len(L), 3), diagnostic=round(sum(b for _, b in L) / len(L), 3), accord=round(sum(a == b for a, b in L) / len(L), 3))
o = dict(balcons=res)
# date manquante dans la BD TOPO mais connue de la BDNB : le jeu a-t-il deviné l'époque ?
S = [(EP(j["a_jeu"]), EP(float(B[k]["a_ffo"])), j["aire"] > 40) for k, j in J.items() if not j["a_topo"] and B.get(k, {}).get("a_ffo")]
G = [s for s in S if s[2]]
o["date retrouvée dans la BDNB"] = dict(n=len(S), epoque_juste=round(sum(a == b for a, b, _ in S) / len(S), 3), plus_de_40m2=len(G), juste_plus_de_40=round(sum(a == b for a, b, _ in G) / len(G), 3), confusions=[[*k, v] for k, v in collections.Counter((a, b) for a, b, _ in G if a != b).most_common(6)])
print(json.dumps(o, ensure_ascii=False, indent=1))
