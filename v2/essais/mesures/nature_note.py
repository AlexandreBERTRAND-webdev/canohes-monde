"""Passe les règles du moment (arbres, piscines) sur des blocs rangés par nature_base.py, sans recalculer le reste : une minute par bloc.
  python -I nature_note.py passe <dossier des .ctx> <communs> <sortie.json> [ix_iy ...]     même forme que nature_lu.mjs, plus les compteurs
  python -I nature_note.py note <sortie.json> [-v]                                          contre les couronnes et les bassins vus à l'oeil (nature_yeux.json)"""
import glob, json, os, sys, time
import numpy as np

ICI = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, ICI)
YEUX = os.path.join(ICI, "nature_yeux.json")


def passe(dossier, com, sortie, blocs):
    from nature_essai import charge
    import nature_arbres, nature_eau
    out = json.load(open(sortie)) if os.path.exists(sortie) else {}
    from pyproj import Transformer
    pts = [q for q in json.load(open(os.path.join(com, "osm_points.json"))) if q[2].get("natural") == "tree"]      # longitude, latitude, étiquettes
    pts = list(zip(*Transformer.from_crs(4326, 2154, always_xy=True).transform([q[0] for q in pts], [q[1] for q in pts]), [q[2] for q in pts]))
    for b in blocs or sorted(os.path.basename(f)[:-4] for f in glob.glob(os.path.join(dossier, "*.ctx"))):
        c = charge(dossier, b, com); f = os.path.join(c.D, "osm.json")
        if not os.path.exists(f):
            json.dump([[round(x - c.XO, 2), round(y - c.YO, 2), t] for x, y, t in pts if -150 < x - c.XO < 2150 and -150 < y - c.YO < 2150], open(f, "w"))
        t0 = time.time(); nature_eau.piscines(c); t1 = time.time(); nature_arbres.construire(c); t2 = time.time()
        a = c.meta["arbres"]; A = [c.XO + a["x"] / 8.0, c.YO + a["y"] / 8.0, a["h"] / 5.0, a["l"] / 10.0, a["e"].astype(int)] if a["n"] else [np.zeros(0)] * 5
        out[b] = dict(arbres=np.round(np.column_stack(A), 2).tolist(), bassins=[[round(g.centroid.x + c.XO, 1), round(g.centroid.y + c.YO, 1), round(g.area, 1)] for g in c.bassins if c.dedans(g.centroid.x, g.centroid.y)], temps=[round(t1 - t0, 1), round(t2 - t1, 1)])
        print(b, a["n"], "arbres", len(out[b]["bassins"]), "piscines", out[b]["temps"], "s", flush=True)
        json.dump(out, open(sortie, "w"))


def arbres(J, L, detail=False):
    """Une couronne vue est retrouvée si un arbre du jeu a son pied à moins de son rayon et d'un mètre (2,5 m au moins) ; un pour un, les plus grandes d'abord. « Hors parcelle » : dans la rue ou un parking relevé, d'après le cadastre. En trop : un arbre du jeu loin de toute couronne vue."""
    R = {}
    for i, (x, y, s, b, C) in enumerate(L):
        if b not in J or C is None:
            continue
        A = np.array([q[:5] for q in J[b]["arbres"]], float).reshape(-1, 5); A = A[(abs(A[:, 0] - x) < 36) & (abs(A[:, 1] - y) < 36) & (A[:, 2] >= 2.4)]; pris = np.zeros(len(A), bool)
        for a, c, d, public in sorted(C, key=lambda q: -q[2]):
            X, Y = x - 30 + a, y + 30 - c; e = np.hypot(A[:, 0] - X, A[:, 1] - Y); ok = (e < max(2.5, d / 2 + 1)) & ~pris; t = "grand" if d >= 5 else "petit"; r = [R.setdefault((g, t), [0, 0, 0, 0]) for g in [s] + ["hors parcelle"] * public]; juste = 0
            if ok.any():
                k = np.flatnonzero(ok)[np.argmin(e[ok] - A[ok, 3] * 0.1)]; pris[k] = True; juste = A[k, 3] >= 0.6 * d
            for q in r:
                q[0] += ok.any(); q[1] += 1; q[2] += juste
            if ok.any():
                continue
            if detail:
                print("manque", i, s, b, round(X), round(Y), d)
        for k in np.flatnonzero((abs(A[:, 0] - x) < 30) & (abs(A[:, 1] - y) < 30) & ~pris):
            if not any(np.hypot(A[k, 0] - (x - 30 + a), A[k, 1] - (y + 30 - c)) < d / 2 + 1.5 for a, c, d, _ in C):
                R.setdefault((s, "grand" if A[k, 3] >= 5 else "petit"), [0, 0, 0, 0])[3] += 1
                if detail and A[k, 3] >= 5:
                    print("en trop", i, s, b, A[k].round(1))
    return R


def bassins(J, L, detail=False, rayon=5.0):
    vues = manquees = trop = 0
    for i, (x, y, b, S, D) in enumerate(L):
        if b not in J:
            continue
        P = np.array([q[:2] for q in J[b]["bassins"]], float).reshape(-1, 2); loc = lambda q: np.array([(x - 60 + a, y + 60 - c) for a, c in q]).reshape(-1, 2); S, D = loc(S), loc(D)
        for a in S:
            v = len(P) and np.hypot(*(P - a).T).min() < rayon; vues += bool(v); manquees += not v
            if detail and not v:
                print("piscine manquée", i, b, a.round())
        T = np.concatenate([S, D])
        for a in P[(np.abs(P - [x, y]) < 58).all(1)]:
            if not len(T) or np.hypot(*(T - a).T).min() >= rayon + 1:
                trop += 1
                if detail:
                    print("piscine en trop", i, b, a.round())
    return vues, manquees, trop


if __name__ == "__main__":
    if sys.argv[1] == "passe":
        passe(*sys.argv[2:5], sys.argv[5:])
    else:
        J, Y, v = json.load(open(sys.argv[2])), json.load(open(YEUX)), "-v" in sys.argv; T = {}
        for (s, g), r in sorted(arbres(J, Y["arbres"], v).items()):
            print(f"{s:13s} {g} : retrouvés {r[0]}/{r[1]}, à la bonne taille {r[2]}, en trop {r[3]}"); T[g] = np.add(T.get(g, 0), r) if s != "hors parcelle" else T.get(g, np.zeros(4, int))
        for g, r in T.items():
            print(f"TOTAL {g} : retrouvés {r[0]}/{r[1]} = {r[0] / max(1, r[1]):.0%}, à la bonne taille {r[2] / max(1, r[1]):.0%}, en trop {r[3]}")
        print("PISCINES : vues {}, manquées {}, en trop {}".format(*bassins(J, Y["piscines"], v)))
