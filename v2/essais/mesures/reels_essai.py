"""Contrôle de la table des bâtiments réels : python v2/essais/mesures/reels_essai.py <communs> <bati_*.csv ...> [ages_*.csv ...]
Compare avec les relevés de l'enquête (bdnb.py) et, pour les dates de rénovation, avec les photos aériennes de 1950 (ages_photos.py)."""
import collections, csv, os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "generateur"))
import reels

T = reels.Tables(sys.argv[1])
R = {r["cleabs"]: r for f in sys.argv[2:] if "bati_" in f for r in csv.DictReader(open(f))}
A = {r["cleabs"]: r for f in sys.argv[2:] if "ages_" in f for r in csv.DictReader(open(f))}
C, D = collections.Counter(), collections.Counter()
for c, r in R.items():
    if float(r["aire"]) < 40:
        continue
    p = dict(cleabs=c, date_d_apparition=str(int(float(r["a_topo"]))) if r["a_topo"] else "", nombre_de_logements=r["logts"] or 0, materiaux_des_murs=r["mur"])
    q = T.reel(p)
    C["bâtiments"] += 1
    if q is None:
        C["inconnus"] += 1
        continue
    C["année"] += q.annee is not None
    C["année de la BD TOPO"] += q.source == "BD TOPO"
    if r["a_ffo"] and q.source == "fonciers":
        C["année égale à l'enquête" if q.annee_fichier == int(float(r["a_ffo"])) else "année différente"] += 1
    if q.balcon is not None and r["balcon"]:
        C["balcon égal" if q.balcon == (float(r["balcon"]) > 0) else "balcon différent"] += 1
    a = A.get(c)
    if a and q.annee_fichier and q.annee_fichier >= 1949 and r["usage"] == "Résidentiel":
        D[("douteuse" if q.douteuse else "sûre", "déjà là en 1950" if float(a["p50"]) > 0.6 else "absente en 1950", "vieux coeur" if float(a["coeur"]) > 0.5 else "ailleurs")] += 1
print(dict(C))
for k, v in sorted(D.items()):
    print(*k, v)
