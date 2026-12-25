"""Ce qu'une réunion de branches a changé aux bâtiments : même bloc, mêmes données, code d'avant et code d'après (relevés de reunion_batiments.sh).
Usage : python v2/essais/mesures/reunion_batiments.py <dossier des relevés d'avant> <dossier des relevés d'après> [--liste]
Pour chaque bâtiment : type, matière des murs, nombre de fenêtres, de portes, de balcons ; et pour les toits : bâtiment devenu plat ou en pente, matière, couleur."""
import collections, csv, glob, gzip, json, os, sys

F = lambda r, k: float(r.get(k) or 0)
liste, A = "--liste" in sys.argv, [a for a in sys.argv[1:] if a[:2] != "--"]


def murs(f):
    B = {}
    for r in csv.DictReader(open(f)):
        b = B.setdefault(r["cleabs"], dict(type=r["type"], public=r["public"], aire=0.0, x=F(r, "x"), y=F(r, "y"), h=F(r, "h"), usage=r["usage"], nature=r["nature"], mur=collections.Counter(), **{k: 0.0 for k in ("vraies", "petites", "porte", "garage", "pfv_etage", "balcon", "loggia", "grande")}))
        b["aire"] = max(b["aire"], F(r, "aire")); b["mur"][r["mur"]] += F(r, "long")
        for k in ("vraies", "petites", "porte", "garage", "pfv_etage", "balcon", "loggia", "grande"):
            b[k] += F(r, k)
    return B


def toits(f):
    return {b["id"]: b for b in json.load(gzip.open(f))["batiments"]}


T, cas = collections.Counter(), collections.defaultdict(list)
for f in sorted(glob.glob(os.path.join(A[1], "murs_*.csv"))):
    g = os.path.join(A[0], os.path.basename(f))
    if not os.path.exists(g):
        continue
    bloc, a, b = os.path.basename(f)[5:-4], murs(g), murs(f)
    T["bâtiments"] += len(b); T["disparus"] += len(set(a) - set(b)); T["apparus"] += len(set(b) - set(a))
    cas["disparus"] += [(bloc, c, a[c]["type"], a[c]["aire"], a[c]["x"], a[c]["y"]) for c in set(a) - set(b)]
    for c in set(a) & set(b):
        p, q = a[c], b[c]; ma, mb = p["mur"].most_common(1)[0][0], q["mur"].most_common(1)[0][0]
        if p["type"] != q["type"]:
            T[f"type {p['type']} -> {q['type']}"] += 1; cas["type"].append((bloc, c, p["type"], q["type"], q["usage"], q["nature"], round(q["aire"]), q["h"], q["x"], q["y"]))
        elif ma != mb:
            T[f"mur {q['type']} {ma} -> {mb}"] += 1; cas["mur"].append((bloc, c, q["type"], ma, mb, round(q["aire"]), q["x"], q["y"]))
        for k in ("vraies", "petites", "porte", "garage", "pfv_etage", "balcon", "loggia"):
            T[k + " avant"] += int(p[k]); T[k + " après"] += int(q[k])
for f in sorted(glob.glob(os.path.join(A[1], "toits_*.json.gz"))):
    g = os.path.join(A[0], os.path.basename(f))
    if not os.path.exists(g):
        continue
    bloc, a, b = os.path.basename(f)[6:-8], toits(g), toits(f)
    for c in set(a) & set(b):
        p, q = a[c], b[c]
        T["toits"] += 1
        if p["plat"] != q["plat"]:
            T["toit " + ("plat -> pente" if p["plat"] else "pente -> plat")] += 1; cas["plat"].append((bloc, c, q["type"], p["plat"], q["plat"], q["aire"], q["x"], q["y"]))
        if p["toit"] != q["toit"]:
            T[f"couverture {p['toit']} -> {q['toit']}"] += 1; cas["couverture"].append((bloc, c, q["type"], p["toit"], q["toit"], q["aire"], q["x"], q["y"]))
        elif max(abs(u - v) for u, v in zip(p["col"], q["col"])) > 0.04:
            T["couleur de toit changée"] += 1
        if max(abs(u - v) for u, v in zip(p["mur"], q["mur"])) > 0.04:
            T["couleur de mur changée"] += 1; T[f"couleur de mur changée, {q['type']}"] += 1
        if abs(p["h"] - q["h"]) > 0.5:
            T["hauteur changée"] += 1; cas["hauteur"].append((bloc, c, q["type"], p["h"], q["h"], q["aire"], q["x"], q["y"]))
for k, v in sorted(T.items()):
    print(f"{v:8d}  {k}")
if liste:
    for k, v in cas.items():
        print("==", k, len(v))
        for c in sorted(v, key=lambda c: tuple(map(str, c))):
            print("  ", *c)
