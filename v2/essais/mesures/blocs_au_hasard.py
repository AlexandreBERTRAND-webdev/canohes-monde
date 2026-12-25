"""Blocs tirés au hasard pour noter les couleurs sur des maisons que personne n'a choisies.
Usage : python blocs_au_hasard.py <graine, par exemple le numéro du commit> <nombre> [bâtiments mis de côté au moins, 8 par défaut]
Tire parmi les blocs qui ont assez de bâtiments photographiés et mis de côté par HORS=1 (couleurs_murs.hors), blocs de contrôle exclus (territoires.json : ils ont servi au réglage). Même graine, même liste.
Ensuite : hors_lot.sh 1 sur ces blocs, puis compare_lot.sh ; seule compte la part « hors » du résultat."""
import collections, hashlib, json, os, sys

ICI = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.join(ICI, "..", "..", "departement"))
import couleurs_murs as C  # noqa: E402

graine, n = sys.argv[1], int(sys.argv[2]); mini = int(sys.argv[3]) if len(sys.argv) > 3 else 8; X = C.Releve(); X.etalonne(None); N = collections.Counter(f"{int(r[1] // 2000)}_{int(r[2] // 2000)}" for r in X.batiments() if r[9] > 0.2 and C.hors(r[0]))
T = {b["bloc"] for v in json.load(open(os.path.join(ICI, "..", "territoires.json"), encoding="utf-8"))["territoires"].values() for b in v}; L = [b for b, k in N.items() if k >= mini and b not in T]
print(len(L), "blocs possibles", file=sys.stderr); print(" ".join(sorted(sorted(L, key=lambda b: hashlib.md5((graine + b).encode()).hexdigest())[:n])))
