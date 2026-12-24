"""Quelles façades ont des fenêtres ? Diagnostics énergétiques (surface vitrée au nord, au sud, à l'est, à l'ouest) contre le jeu, maison par maison.
python v2/essais/mesures/orientations.py <dossier des bati_*.csv> murs_*.csv
Maisons d'un seul logement, seul bâtiment de plus de 35 m2 de leur groupe BDNB, avec un diagnostic qui donne la surface vitrée. Sert aussi à vérifier la règle des murs aveugles."""
import collections, csv, glob, json, math, os, statistics as st, sys
from bilan_facades import etat, F
D, B, G = sys.argv[1], {}, collections.Counter()
for f in glob.glob(os.path.join(D, "bati_*.csv")):
    for r in csv.DictReader(open(f)):
        if float(r["aire"]) > 35:
            G[r["bloc"], r["grp"]] += 1
        if r["dedans"] == "True" and r["logts"] == "1" and any(r[k] for k in ("nord", "sud", "ouest", "est")):
            B[r["bloc"], r["cleabs"]] = r
M = collections.defaultdict(list)
for f in sys.argv[2:]:
    for r in csv.DictReader(open(f)):
        k = r["bloc"], r["cleabs"]
        if k in B and G[k[0], B[k]["grp"]] == 1 and r["type"] in ("villa", "pavillon", "contemporain", "ville_ancien", "mas"):
            M[k].append(r)
COTES = ("est", "nord", "ouest", "sud")
SURF = dict(vraies=1.6, petites=0.4, baie_rez=2.6, baie_etage=2.6, pfv_etage=1.0, pfv_rez=1.0)   # m2 de vitrage ; « vraies » compte déjà les baies, on ajoute l'écart
fam = lambda t: "maison de village" if t in ("ville_ancien", "mas") else "maison depuis 1949"
stat, cas = collections.defaultdict(list), collections.defaultdict(list)
for k, L in M.items():
    b = B[k]
    v = {c: float(b[c] or 0) for c in COTES}
    if sum(v.values()) < 2:
        continue
    q = {c: dict(lg=0.0, imp=0.0, fen=0, rue=0) for c in COTES}
    surf = 0
    for r in L:
        c = COTES[int(round(math.atan2(F(r, "ny"), F(r, "nx")) / (math.pi / 2))) % 4]
        lg = F(r, "long")
        if lg < 1.7 or F(r, "haut") < 1.9:
            continue
        q[c]["lg"] += lg; q[c]["fen"] += F(r, "vraies") + F(r, "petites"); q[c]["rue"] += lg * (r["face"] == "rue")
        q[c]["imp"] += lg * (etat(r) != "libre")
        surf += sum(F(r, n) * s for n, s in SURF.items())
    ex = [c for c in COTES if q[c]["lg"] >= 3]
    if len(ex) < 2:
        continue
    f = fam(L[0]["type"])
    stat[f].append((len(ex), sum(v[c] < 0.3 for c in ex), sum(q[c]["fen"] == 0 for c in ex), sum(v.values()), surf, sum(v[c] < 0.3 for c in COTES), sum(q[c]["fen"] == 0 for c in COTES)))
    for c in ex:
        e = "mur interdit" if q[c]["imp"] > 0.7 * q[c]["lg"] else "mur libre, rue" if q[c]["rue"] > 0.5 * q[c]["lg"] else "mur libre, autre" if q[c]["imp"] < 0.3 * q[c]["lg"] else "mêlé"
        cas[f, e].append((v[c] >= 0.3, q[c]["fen"] > 0))
        cas["toutes", e].append((v[c] >= 0.3, q[c]["fen"] > 0))
    for c in COTES:
        if q[c]["lg"] < 1:
            cas["toutes", "aucun mur dehors"].append((v[c] >= 0.3, False))
o = {}
for f, L in stat.items():
    o[f] = dict(maisons=len(L), cotes_exposes=round(st.mean(l[0] for l in L), 2), cotes_sans_fenetre_reel=round(st.mean(l[1] for l in L), 2), cotes_sans_fenetre_jeu=round(st.mean(l[2] for l in L), 2), vitrage_m2_reel=round(st.median(l[3] for l in L), 1), vitrage_m2_jeu=round(st.median(l[4] for l in L), 1))
o["côté par côté"] = {f"{a} / {b}": dict(n=len(L), vitre_reel=round(sum(x for x, _ in L) / len(L), 3), vitre_jeu=round(sum(y for _, y in L) / len(L), 3), accord=round(sum(x == y for x, y in L) / len(L), 3)) for (a, b), L in sorted(cas.items())}
print(json.dumps(o, ensure_ascii=False, indent=1))
