"""Lit une clôture sur le nuage laser classé, le long d'une limite de parcelle : présence, hauteur, nature. Compare au tirage au sort du jeu et au MNS de l'IGN.
Usage : python -I clotures_juge.py <dossier de nuage_clotures.py> <choix.json de verite_choix.py> <verite.csv> [sortie.json]"""
import json, math, sys
import numpy as np

PAS = 0.5                                                      # m, longueur d'une case le long de la limite


def lit(d):
    C = json.load(open(d + "/cotes.json"))
    z = np.load(d + "/nuage.npz"); k = z["cote"]; o = np.argsort(k, kind="stable").astype(np.uint32); k = k[o]
    deb = np.searchsorted(k, np.arange(len(C) + 1)); del k
    N = {q: z[q][o] for q in ("e", "s", "h", "c", "nr")}
    p = np.load(d + "/profils.npz"); P = {k: p[k] for k in p.files}; dp = np.r_[0, np.cumsum(P["n"])]
    return C, N, deb, P, dp


def juge(c, e, s, h, cl, nr, rvb, irc, mnh):
    """e, s, h : écart (m, positif vers l'extérieur), abscisse et hauteur des points à moins de 1,5 m de la limite."""
    L = c["L"]; n = max(1, int(round(L / PAS))); k = np.clip((s / L * n).astype(int), 0, n - 1)
    m = (h > 0.35) & (h < 3.2) & (cl != 6)
    r = dict(sol=round(len(h) / (L * 3), 1))
    # écart de la clôture au trait du cadastre : la bande de 50 cm qui couvre le plus de cases
    best = (0, 0.0)
    pas = np.arange(-1.0, 1.01, 0.1); cv = []
    for d in pas:
        w = m & (np.abs(e - d) < 0.25); q = len(np.unique(k[w])) / n; cv.append(q)
        v = q - 0.04 * abs(d)
        if v > best[0] + 1e-9:
            best = (v, d)
    d = best[1]; w = m & (np.abs(e - d) < 0.3)
    vu = np.zeros(n, bool); vu[np.unique(k[w])] = True
    # une clôture est mince : ce qui dépasse d'un seul trait. Une haie, une voiture ou un arbre remplit toute la bande.
    cv = np.array(cv); r.update(ecart=round(float(d), 1), part=round(float(vu.mean()), 2), fond=round(float(np.median(cv)), 2))
    hm = np.zeros(n); np.maximum.at(hm, k[w], h[w])
    r["h"] = round(float(np.median(hm[vu])), 2) if vu.any() else 0.0
    r["h80"] = round(float(np.percentile(hm[vu], 80)), 2) if vu.any() else 0.0
    r["dens"] = round(float(w.sum() / (L * 0.6)), 1)            # points par m2 dans la bande
    r["multi"] = round(float((nr[w] > 1).mean()), 2) if w.any() else 0.0
    r["veg"] = round(float(np.isin(cl[w], (3, 4, 5)).mean()), 2) if w.any() else 0.0
    r["epais"] = round(float(np.std(e[m & (np.abs(e - d) < 0.8)])), 2) if w.any() else 0.0
    haut = (h > 3.2) & (cl != 6) & (np.abs(e - d) < 0.5); r["couvert"] = round(len(np.unique(k[haut])) / n, 2)
    # couleurs dans la bande : infrarouge (végétation) et clair ou sombre
    j = int(np.clip(round((d + 1.5) / 0.2), 1, 14)); g = irc[:, j - 1:j + 2].reshape(-1, 3).astype(float); v = rvb[:, j - 1:j + 2].reshape(-1, 3).astype(float)
    nd = (g[:, 0] - g[:, 1]) / (g[:, 0] + g[:, 1] + 1); r["ndvi"] = round(float(np.median(nd)), 2)
    lum = rvb.astype(float).mean(2); r["ligne"] = round(float(np.median(np.abs(lum[:, j] - (lum[:, max(0, j - 4)] + lum[:, min(15, j + 4)]) / 2))), 1)
    a = mnh[:, 5:11] / 100.0; hm_ = a.max(1); r["mns"] = round(float(((hm_ > 0.5) & (hm_ < 3.5)).mean()), 2); r["mns_h"] = round(float(np.median(hm_)), 2)
    return r


def nature(r):
    """Règle simple : présence d'après la part du côté où le laser touche quelque chose, puis nature d'après l'infrarouge, les échos multiples et la densité."""
    if r["part"] < 0.5:
        return "rien"
    vert = r["ndvi"] > 0.12
    if (vert and r["multi"] + r["veg"] > 0.55) or (r["veg"] > 0.6 and r["epais"] > 0.3):
        return "haie"
    if r["dens"] < 4 and r["part"] < 0.8:
        return "grillage"
    return "mur" if r["h"] < 2.6 else "mur"


if __name__ == "__main__":
    D, CH, VE = sys.argv[1:4]
    ch = json.load(open(CH)); V = {int(l.split(",")[0]): l.strip().split(",")[1:] for l in open(VE) if l[0].isdigit()}
    R = []
    for bloc in sorted({c["bloc"] for c in ch}):
        C, N, deb, P, dp = lit(f"{D}/{bloc}")
        num = {(round(c["a"][0], 1), round(c["a"][1], 1), round(c["b"][0], 1), round(c["b"][1], 1)): i for i, c in enumerate(C)}
        for c in ch:
            i = num.get(tuple(round(v, 1) for v in c["a"] + c["b"]))
            if c["bloc"] != bloc or i is None:
                continue
            s, q = slice(deb[i], deb[i + 1]), slice(dp[i], dp[i + 1])
            r = juge(C[i], N["e"][s] / 100.0, N["s"][s], N["h"][s] / 100.0, N["c"][s], N["nr"][s], P["rvb"][q], P["irc"][q], P["mnh"][q])
            p, g, h = V[c["id"]]
            R.append(dict(id=c["id"], p=p, vrai=g, hv=h, jeu=c["jeu"], jeu_h=c["jeu_h"], L=c["L"], rue=c["rue"], **r))
        if "--tout" in sys.argv:                                # tous les côtés du bloc
            T = []
            for i, c in enumerate(C):
                s, q = slice(deb[i], deb[i + 1]), slice(dp[i], dp[i + 1])
                T.append(dict(i=i, jeu=c["jeu"], jeu_h=c["jeu_h"], jeu_part=c["jeu_part"], L=c["L"], rue=c["rue"], a=c["a"], b=c["b"], n=c["n"], d=c["d"], nr_=c["nr"], aire=c["aire"],
                              **juge(c, N["e"][s] / 100.0, N["s"][s], N["h"][s] / 100.0, N["c"][s], N["nr"][s], P["rvb"][q], P["irc"][q], P["mnh"][q])))
            json.dump(T, open(f"{D}/{bloc}_juge.json", "w"))
        del N, P
    R.sort(key=lambda r: r["id"])
    for r in R:
        print(f"{r['id']:3d} {r['p']} {r['vrai']:13s} {r['hv']:4s} | jeu {r['jeu']:13s} |", " ".join(f"{k}={v}" for k, v in list(r.items())[8:]), "->", nature(r))
    if len(sys.argv) > 4 and sys.argv[4][0] != "-":
        json.dump(R, open(sys.argv[4], "w"))
