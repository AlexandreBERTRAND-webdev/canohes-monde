"""Bilan des grandes enseignes d'un calcul de blocs, lu dans les journaux (ligne « MAGASINS » écrite par batiments_magasins.bilan) : enseigne posée ou non, côté du parking, bâtiments en maison ou en immeuble, couleurs, tailles.
Usage : python -I v2/essais/mesures/magasins_bilan.py <dossier des journaux (gh run download <calcul> -p 'journaux-*')> [magasins.json : ce qui manque au département]
Mêmes définitions que l'enquête d'avant (magasins_croise.py, magasins_type.py) : grande enseigne = marque connue, magasin, bâtiment de plus de 350 m2."""
import glob, json, math, os, sys
from collections import Counter

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from enseignes_essai import E, ecart

MAISON = {"villa", "ville_ancien", "pavillon", "contemporain", "immeuble", "hlm", "mas", "chalet", "montagne_enduit", "montagne_ancien"}
R, echecs, blocs = {}, [], 0
for f in sorted(glob.glob(os.path.join(sys.argv[1], "**", "*.txt"), recursive=True)):
    b = os.path.basename(f)[:-4]; blocs += "_" in b
    for l in open(f, encoding="utf-8", errors="replace"):
        if "ECHEC MODULE" in l or "] décor : " in l and "en échec" in l:
            echecs.append((b, l.strip()[:200]))
        if "] MAGASINS " in l:
            for m in json.loads(l.split("] MAGASINS ", 1)[1]):
                if m["id"] not in R or m["posee"] and not R[m["id"]]["posee"]:
                    R[m["id"]] = dict(m, bloc=b)
M = list(R.values())
print(blocs, "blocs ;", len(M), "magasins et stations ; modules en échec :", len(echecs), *echecs[:5])
G = [m for m in M if m["enseigne"] and m["nature"] == "magasin" and m["aire"] > 350]
D = [m for m in G if m["forme"] != "pied"]
print("grandes enseignes :", len(G), "; en façade de boîte ou de cellule :", len(D), "; au pied d'un immeuble (enseigne de rue) :", len(G) - len(D))
sans = [m for m in D if not m["posee"]]
print("  sans enseigne sur la façade :", len(sans), [(m["nom"], m["bloc"], m["id"]) for m in sans])
P = [m for m in D if m["posee"] and m["parking"]]
tourne = [m for m in P if m["sur"] in ("parking", "main") and abs((m["posee"]["cap"] - m["entree"] + math.pi) % (2 * math.pi) - math.pi) < math.radians(30)]
print("  avec un parking :", len(P), "; enseigne tournée vers lui :", len(tourne), f"soit {100 * len(tourne) / max(1, len(P)):.0f} %", "; entrée décidée par", dict(Counter(m["sur"] for m in P)))
mal = [(m["nom"], m["bloc"], t[0]) for m in D for t in m["types"][:1] if set(t) & MAISON]
print("  bâtiment principal en maison ou en immeuble :", len(mal), mal)
A = [(m, t) for m in D for t in m["types"][1:] if t]
mal = [(m["nom"], m["bloc"], t) for m, t in A if set(t) & MAISON]
print("  annexes collées :", len(A), "; en maison ou en immeuble :", len(mal), mal[:12], "; types", Counter(x for _, t in A for x in t).most_common(8))
H = sorted(m["posee"]["h"] for m in D if m["posee"]); L = sorted(m["posee"]["l"] for m in D if m["posee"])
if H:
    print("  hauteur des lettres : de", H[0], "à", H[-1], "m, médiane", H[len(H) // 2], "; largeur de", L[0], "à", L[-1], "m, médiane", L[len(L) // 2], "; pose", dict(Counter(m["posee"]["pose"] for m in D if m["posee"])))
C = []
for m in D:
    e = E.get(m["enseigne"], {})
    if m["posee"] and "couleurs" in e and not e["origine_couleur"][0].startswith(("valeur", "choisie")):
        p = m["posee"]; d = e["couleurs"]["dominante"]
        C.append((min(ecart(c, d) for c in (p["fond"], p["lettres"], p.get("autour", "")) if c and len(c) == 7), m["nom"]))
if C:
    C.sort(); print(f"  couleur : {len(C)} avec une source ; écart CIEDE2000 médian {C[len(C) // 2][0]:.1f} ; à plus de 10 : {sum(d > 10 for d, _ in C)}", sorted({(round(d), n) for d, n in C if d > 10}, reverse=True)[:15])
O = [m for m in M if m["nature"] == "magasin" and m not in G and m["forme"] in ("boite", "cellule")]
print("autres magasins en boîte ou en cellule :", len(O), "; sans enseigne posée :", sum(not m["posee"] for m in O), "; en maison ou en immeuble :", sum(bool(m["types"] and set(m["types"][0]) & MAISON) for m in O))
S = [m for m in M if m["nature"] == "station"]
print("stations :", len(S), "; auvent à sa vraie place :", sum(m["canopee"] for m in S), "; aux couleurs d'une marque :", sum(m["marque"] for m in S))
if len(sys.argv) > 2:
    T = [m for m in json.load(open(sys.argv[2]))["magasins"] if m["enseigne"] and m["nature"] == "magasin" and m["aire"] > 350]
    print("grandes enseignes du département :", len(T), "; non calculées ici :", sum(m["id"] not in R for m in T))
