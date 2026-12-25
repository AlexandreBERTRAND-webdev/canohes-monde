"""Poids des blocs d'un calcul comparé au jeu en ligne (d.bin, n.bin, l.bin, p.jpg). Usage : python -I v2/essais/mesures/poids_blocs.py <journaux> [adresse du jeu en ligne]"""
import concurrent.futures as cf, glob, json, os, re, sys, urllib.request

J = sys.argv[1]; URL = sys.argv[2] if len(sys.argv) > 2 else "https://alexandrebertrand-webdev.github.io/canohes-monde-essai/"
Z = json.loads(urllib.request.urlopen(URL + "blocs.json", timeout=60).read())
apres = {}
for f in glob.glob(os.path.join(J, "**", "*.txt"), recursive=True):
    m = re.search(r"d\.bin ([\d.]+) Mo, n\.bin ([\d.]+) Mo, l\.bin ([\d.]+) Mo, p\.jpg ([\d.]+) Mo", open(f, encoding="utf-8", errors="replace").read())
    if m:
        apres[os.path.basename(f)[:-4]] = [float(v) for v in m.groups()]


def poids(b):
    base = urllib.request.urljoin(URL, Z["bases"][Z["blocs"][b]]) if b in Z["blocs"] else None
    return [int(urllib.request.urlopen(urllib.request.Request(f"{base}{b}/{n}", method="HEAD"), timeout=60).headers["Content-Length"]) / 1e6 if base else 0 for n in ("d.bin", "n.bin", "l.bin", "p.jpg")]


with cf.ThreadPoolExecutor(4) as X:
    avant = dict(zip(sorted(apres), X.map(poids, sorted(apres))))
for b in sorted(apres):
    print(b, "avant", [round(v, 2) for v in avant[b]], "après", apres[b], f"{100 * (sum(apres[b]) / max(1e-6, sum(avant[b])) - 1):+.0f} %")
A, B = sum(map(sum, avant.values())), sum(map(sum, apres.values()))
print(len(apres), "blocs :", round(A, 1), "->", round(B, 1), "Mo,", f"{100 * (B / A - 1):+.1f} %")
