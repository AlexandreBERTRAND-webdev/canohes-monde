"""Écrit v2/generateur/donnees66/parkings_matiere.json : la matière du sol de chaque parking, décidée une fois pour tout le département.

parkings_matiere_yeux.json : ce qui a été jugé à l'oeil sur l'orthophoto à 20 cm (912 parkings de plus de 400 m2, les plus douteux selon un petit modèle de couleur et de grain,
et une centaine tirés au sort dans les blocs de contrôle). « souple » = grave, terre ou herbe ; « dur » = enrobé ; « mixte » = les deux, chaque zone dessinée à l'oeil ; « doute » = rien, le bloc décide.
Les autres : sans étiquette de surface souple dans OpenStreetMap et avec un modèle confiant (probabilité d'être souple sous 0,35, ou plus de 400 m2), de l'enrobé.
Usage : sols_parkings.py <mesures_0.json> ... (sorties de parkings_vues.py)"""
import collections, json, os, sys
ICI = os.path.dirname(os.path.abspath(__file__)); BIT, CLA, GRA, TER, VEG = range(5)
SOUPLES = {"gravel": GRA, "fine_gravel": GRA, "compacted": GRA, "pebblestone": GRA, "grass_paver": GRA, "unpaved": TER, "dirt": TER, "ground": TER, "earth": TER, "sand": TER, "mud": TER, "grass": VEG}
DURS = ("concrete", "concrete:plates", "paving_stones", "sett", "cobblestone", "tiles", "stone", "bricks")

M = {}
for f in sys.argv[1:]:
    M.update(json.load(open(f))["parkings"])
Y = json.load(open(os.path.join(ICI, "parkings_matiere_yeux.json"))); oeil = {i: k for k in ("souple", "dur", "mixte", "doute") for i in Y[k]}; P = Y["modele"]
R, n = {}, collections.Counter()
for i, m in M.items():
    o, s, p = oeil.get(i), m.get("surface"), P.get(i, 0.3); c = (m.get("sol") or [0] * 9)[3:6]
    if o == "souple":                                            # grave grise ou blanche, terre ocre, herbe : la couleur médiane du sol dégagé suffit
        r = SOUPLES.get(s, VEG if c[2] > 9 and c[0] < 170 else TER if c[1] > 6 else GRA)
    elif o == "dur":
        r = CLA if s in DURS else BIT
    elif o == "mixte":
        r = Y["mixte"][i]["sol"]
    elif o == "doute" or s in SOUPLES or s in DURS:
        r = None
    else:
        r = BIT if m["aire"] > 400 or p < 0.35 else None
    n[o or "non vu", r] += 1
    if r is not None:
        R[i] = r
json.dump({"_": "0 enrobé, 1 clair maçonné, 2 grave, 3 terre, 4 herbe ; zones : endroits d'un autre sol, en Lambert-93 ; écrit par v2/essais/mesures/sols_parkings.py", "matiere": dict(sorted(R.items())), "zones": {i: v["zones"] for i, v in Y["mixte"].items()}}, open(os.path.join(ICI, "../../generateur/donnees66/parkings_matiere.json"), "w"), ensure_ascii=False, separators=(",", ":"))
print(len(R), "parkings décidés"); print(sorted(n.items(), key=str))
