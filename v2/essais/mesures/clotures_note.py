"""Note le relevé des clôtures (v2/departement/clotures_juge.py) contre les limites relevées à l'oeil (verite_clotures.csv) : présence, genre, hauteur.
Usage : python clotures_note.py <dossier des relevés <bloc>.npz> [--detail] ; ou python clotures_note.py <dossier de <bloc>.json> --jeu : clôtures dessinées dans le jeu (clotures_jeu.mjs)
Une limite est « posée » si au moins 45 % de sa longueur a une clôture à moins de 2,2 m et à peu près parallèle (le cadastre se décale parfois de 2 m) ; son genre est celui qui la couvre le plus."""
import collections, csv, glob, json, math, os, pickle, sys
import numpy as np
import shapely

ICI = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.join(ICI, "../../departement"))
import clotures_juge as J

# genres du relevé à l'oeil et genres du jeu qui leur ressemblent ; famille : plein, à claire-voie, végétal
EXACT = {"mur": (0, 4), "pierre": (4, 0), "palissade": (5, 0), "muret+grille": (1,), "grillage": (2,), "haie": (3,), "muret+haie": (6, 3)}
STRICT = {"mur": (0,), "pierre": (4,), "palissade": (5,), "muret+grille": (1,), "grillage": (2,), "haie": (3,), "muret+haie": (6,)}
FAM = {"mur": 0, "pierre": 0, "palissade": 0, "muret+grille": 1, "grillage": 1, "haie": 2, "muret+haie": 2}; FJEU = (0, 1, 1, 2, 0, 0, 2, 1)


def verite():
    R = []
    for r in csv.reader(open(ICI + "/verite_clotures.csv")):
        if len(r) > 5 and r[0] != "source" and r[0][0] != "#":
            ix, iy = map(int, r[2].split("_")); c = np.array([float(v) for v in r[3:7]]) - [ix * 2000, iy * 2000] * 2
            R.append(dict(source=r[0], id=r[1], bloc=r[2], a=c[:2], b=c[2:], rue=r[7] == "1", present=r[8], nature=r[9], h=float(r[10]) if r[10] else None))
    return R


def couvert(res, v):
    """Part de la limite couverte, genre et hauteur dominants."""
    S = np.array(res["s"], float).reshape(-1, 4); a, b = v["a"], v["b"]; L = math.dist(a, b); u = (b - a) / L
    if not len(S):
        return 0.0, None, None
    d = S[:, 2:] - S[:, :2]; l = np.maximum(0.01, np.hypot(*d.T)); par = np.abs(d @ u) / l > 0.9
    G = shapely.linestrings(S.reshape(-1, 2, 2)); n = max(2, int(L / 0.5)); P = shapely.points(a + (b - a) * ((np.arange(n) + 0.5) / n)[:, None])
    k = np.flatnonzero(par & (shapely.distance(G, shapely.LineString([a, b])) < 2.2)); c = collections.Counter(); h = collections.defaultdict(list); vu = 0
    for p in P:
        q = k[shapely.distance(G[k], p) < 2.2]
        if len(q):
            i = q[np.argmin(shapely.distance(G[q], p))]; vu += 1; c[res["g"][i] & 15] += 1; h[res["g"][i] & 15].append(res["h"][i])
    if not vu:
        return 0.0, None, None
    g = c.most_common(1)[0][0]
    return vu / n, g, float(np.median(h[g]))


def bilan(R, titre):
    N = [r for r in R if r["present"] in "01"]; oui, non = [r for r in N if r["present"] == "1"], [r for r in N if r["present"] == "0"]
    vus = [r for r in oui if r["pose"]]; g = [r for r in vus if r["nature"]]
    ec = [abs(r["hj"] - r["h"]) for r in g if r["h"]]
    print(f"{titre:22s} retrouvées {len(vus)}/{len(oui)} ({len(vus) / max(1, len(oui)):.0%}), en trop {sum(r['pose'] for r in non)}/{len(non)}, genre exact {sum(r['gj'] in STRICT[r['nature']] for r in g)}/{len([r for r in oui if r['nature']])}"
          f", proche {sum(r['gj'] in EXACT[r['nature']] for r in g)}, famille {sum(FJEU[r['gj']] == FAM[r['nature']] for r in g)}, hauteur : écart médian {np.median(ec) if ec else 0:.2f} m sur {len(ec)}")


def main():
    jeu = "--jeu" in sys.argv; F = {os.path.splitext(os.path.basename(f))[0]: f for f in glob.glob(sys.argv[1] + ("/**/*_*.json" if jeu else "/**/*_*.npz"), recursive=True)}; V = [v for v in verite() if v["bloc"] in F]
    for b in sorted({v["bloc"] for v in V}):
        if jeu:
            res = json.load(open(F[b]))
            for v in V:
                if v["bloc"] == b:
                    v["part"], v["gj"], v["hj"] = couvert(res, v); v["pose"] = v["part"] >= 0.45
            continue
        z = dict(np.load(F[b])); cache = F[b][:-4] + ".traits"      # lecture des lignes gardée d'un essai à l'autre : l'effacer quand trace() change
        if not os.path.exists(cache):
            pickle.dump(J.lignes(z), open(cache, "wb"))
        z["sorte"] = J.sortes(b, z); res, d = J.juge(z, pickle.load(open(cache, "rb"))); print(b, d["st"], flush=True)
        for v in V:
            if v["bloc"] == b:
                v["part"], v["gj"], v["hj"] = couvert(res, v); v["pose"] = v["part"] >= 0.45
    for s in sorted({v["source"] for v in V}):
        bilan([v for v in V if v["source"] == s], s)
    bilan([v for v in V if v["bloc"][:3] != "343"], "hors de Canohès"); bilan(V, "tout")
    if "--detail" in sys.argv:
        for v in V:
            bon = v["present"] not in "01" or v["pose"] == (v["present"] == "1") and (v["present"] == "0" or not v["nature"] or v["gj"] in STRICT[v["nature"]])
            print(" " if bon else "*", v["source"][:4], v["id"], v["bloc"], v["present"], v["nature"], v["h"], "rue" if v["rue"] else "fond", "| part", round(v["part"], 2), "genre", (None if v["gj"] is None else ("mur", "muret+grille", "grillage", "haie", "pierre", "palissade", "muret+haie", "lisses")[v["gj"]]), v["hj"])


if __name__ == "__main__":
    main()
