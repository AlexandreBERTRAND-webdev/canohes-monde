"""Note l'essai de pose et le jeu actuel sur les limites relevées à l'oeil : présence (relevé de 62 limites et relevé en aveugle), genre exact, hauteur ; mètres sur goudron.
Usage : python -I pose_score.py <dossier <bloc>_juge.json> <pose> <choix.json> <verite_canohes.csv> <aveugle.json> <verite_aveugle.csv> <avant> <apres>"""
import csv, json, sys
import numpy as np
JU, PO, CH, VE, AV, VA, A0, A1 = sys.argv[1:9]; B = ("343_3086", "343_3087")
T = {b: json.load(open(f"{JU}/{b}_juge.json")) for b in B}; S = {b: json.load(open(f"{PO}/{b}_clot.json")) for b in B}
NOM = ["mur", "muret+grille", "grillage", "haie", "pierre", "palissade", "muret+haie"]
num = {b: {tuple(round(v, 1) for v in (*t["a"], *t["b"])): k for k, t in enumerate(T[b])} for b in B}
V = {int(l.split(",")[0]): l.strip().split(",")[1:] for l in open(VE) if l[0].isdigit()}
R = []
for c in json.load(open(CH)):
    p, g, h = V[c["id"]]; b = c["bloc"]; k = num[b].get(tuple(round(v, 1) for v in c["a"] + c["b"]))
    if p in "01" and k is not None:
        G = S[b]["cote_g"][k]; R.append((c["id"], p == "1", g, h, c["jeu"], G >= 0, NOM[G] if G >= 0 else "rien", S[b]["cote_h"][k], T[b][k]["jeu_h"]))
def pres(l, n):
    vp = sum(v and q for v, q in l); fp = sum(q and not v for v, q in l); fn = sum(v and not q for v, q in l); vn = sum(not v and not q for v, q in l)
    print(f"  {n}: clôtures retrouvées {vp}/{vp + fn}, clôtures en trop {fp}/{fp + vn}, juste {(vp + vn)}/{len(l)}")
print("relevé Canohès"); pres([(r[1], r[4] != "rien") for r in R], "jeu"); pres([(r[1], r[5]) for r in R], "essai")
E = [r for r in R if r[1]]; print("  genre exact : jeu", sum(r[2] == r[4] for r in E), "essai", sum(r[2] == r[6] for r in E), "sur", len(E))
f = [(float(r[3]), r[7], r[8]) for r in E if r[3] and r[5] and r[4] != "rien"]; f = np.array(f); print("  hauteur, écart médian et 80 % : essai", np.round(np.percentile(abs(f[:, 0] - f[:, 1]), [50, 80]), 2), "jeu", np.round(np.percentile(abs(f[:, 0] - f[:, 2]), [50, 80]), 2), "sur", len(f))
A = {int(r["id"]): r["avis"] for r in csv.DictReader(open(VA))}; d = json.load(open(AV)); P = d["P"]; vu, non = d["tot"]; L = []
for k, p in enumerate(P):
    if A[k] == "?":
        continue
    b = f"{p['O'][0] // 2000}_{p['O'][1] // 2000}"; j = num[b][tuple(round(v, 1) for v in (*p["a"], *p["b"]))]; L.append((A[k] == "oui", p["jeu_part"] >= 0.3, S[b]["cote_g"][j] >= 0, p["part"] >= 0.35, k))
print("relevé en aveugle, 20 limites vues par le laser et 20 non vues"); pres([(a, b) for a, b, _, _, _ in L], "jeu"); pres([(a, c) for a, _, c, _, _ in L], "essai")
ppv = np.mean([a for a, _, _, s, _ in L if s]); npv = np.mean([not a for a, _, _, s, _ in L if not s]); vrai = ppv * vu + (1 - npv) * non
print(f"  ramené aux {vu + non} limites des deux blocs : précision {ppv:.0%}, rappel {ppv * vu / vrai:.0%}, limites sans clôture dans la réalité {1 - vrai / (vu + non):.0%}")
for n, q in (("avant", A0), ("après", A1)):
    J = [json.load(open(f"{q}/{b}.json")) for b in B]; t = [x for j in J for x in j["touches"] if x["quoi"] == "clôture"]
    print(n, "clôtures sur une chaussée ou un chemin", len(t), "dont coupent l'axe", sum(x["coupe"] for x in t), "| mètres", round(sum(x["long"] for x in t)), "| en travers du goudron (m)", [round(j["stats"]["bitume_m"]) for j in J], "| km posés", round(sum(sum(j["stats"]["clot_m"].values()) for j in J) / 1000, 1))
