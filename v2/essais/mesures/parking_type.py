"""Plan type d'un parking de magasin, tiré des plans réels : orientation des places par rapport à la façade d'entrée, densité, pas, ombrières, arbres.
Usage : python -I v2/essais/mesures/parking_type.py <magasins.json> <parkings.json>"""
import json, math, statistics as S, sys
M, P = json.load(open(sys.argv[1])), json.load(open(sys.argv[2]))
Mk = {(m["nom"], m["bloc"], round(m["x"])): m for m in M}
q = lambda L, p: sorted(L)[min(len(L) - 1, int(p * len(L)))]
tri = lambda L: f"{q(L, .25):.3g} / {S.median(L):.3g} / {q(L, .75):.3g} (n={len(L)})" if L else "rien"
A, R, D, N, O, T, par, per, G = [], [], [], [], [], [], 0, 0, {}
for p in [p for p in P if "erreur" not in p]:
    m = Mk.get((p["nom"], p["bloc"], round(p["x"])))
    if not m or p["parking"] < 800:
        continue
    G.setdefault("petit" if p["batiment"] < 1000 else "moyen" if p["batiment"] < 3000 else "grand", []).append(p)
    R.append(p["parking"] / p["batiment"]); D.append(1000 * p["places"] / p["parking"]); N.append(p["places"]); T.append(1e4 * p["arbres"] / p["parking"])
    if p["ombrieres"] > 400:
        O.append(p["ombrieres"] / p["parking"])
    if m.get("entree") and p.get("sens") is not None:
        c = math.degrees(m["entree"]["cap"]); A.append(abs((p["sens"] - c + 45) % 90 - 45))
        for s, a in p.get("sens_places", []):                                  # direction des traits blancs : perpendiculaires au mur = voitures de face, allées le long du mur
            e = abs((s - c + 90) % 180 - 90)
            per += a * (e < 25); par += a * (e > 65)
print("parkings gardés :", len(R)); print("m2 de parking par m2 de magasin (quart, milieu, trois quarts) :", tri(R)); print("places pour 1000 m2 :", tri(D)); print("places :", tri(N))
print("angle entre la trame et la façade d'entrée, degrés :", tri(A), "; à moins de 10 degrés :", sum(a < 10 for a in A))
print(f"surface de places dont les traits sont perpendiculaires à la façade : {per / (per + par):.0%} ; parallèles : {par / (per + par):.0%}")
print("ombrières solaires (plus de 400 m2) :", len(O), "parkings, part couverte", tri(O)); print("arbres à l'hectare :", tri(T))
for g, L in G.items():
    print(g, len(L), "parkings ; places", tri([p["places"] for p in L]), "; surface", tri([p["parking"] for p in L]))
pas = [v for p in P if "erreur" not in p for v in p["pas"]]; print("largeur des places :", tri(pas))
