"""Bilan des toits : part rendue à plat, preuves contraires (fichiers fonciers, couleur terre cuite de la photo, pente laser), pente, couleur, vues de loin.
Usage : python v2/essais/mesures/toits_bilan.py toits_<bloc>.json.gz [...]   (fichiers de toits_releve.py)
        TOITS_BLANCS=<dossier de relevés plus récents> donne la correction de teinte de la photo aux relevés d'avant le 24/12/2026, qui ne l'ont pas.
Écart de couleur : couleur de base du toit, telle que le jeu l'affiche au soleil (batiments_couverture.affiche, mesuré sur captures), contre la dominante de la photo à 20 cm corrigée sur le bitume
(teinte et clarté en trop, « blancs » et « expo » du relevé) ; ecart_lab_brut : sans retirer la clarté en trop.
loin_plat_a_tort : bâtiments en pente dont la version lointaine montre au moins un quart de toit plat de plus que la version proche (avant le 24/12/2026 au soir, il comptait tout toit mixte).
Terre cuite : saturation > 12, a* > 3 et b* > 4 (Lab, dominante du toit), étalonnée sur 16 418 volumes de tuiles en pente (90 % reconnus) contre 243 toits plats sûrs (6 %)."""
import gzip, json, math, os, sys
import numpy as np
from shapely import Point, STRtree, from_wkt

sys.path.append(os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), "generateur"))
from batiments_couverture import GRISES, TUILES, affiche  # noqa: E402



def lab(rvb):
    """sRGB 0..1 vers Lab D65, sans dépendance."""
    c = np.asarray(rvb, float).reshape(-1, 3)
    l = np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
    x = l @ np.array([[0.4124564, 0.2126729, 0.0193339], [0.3575761, 0.7151522, 0.1191920], [0.1804375, 0.0721750, 0.9503041]]) / np.array([0.95047, 1.0, 1.08883])
    f = np.where(x > 0.008856, np.cbrt(x), 7.787 * x + 16 / 116)
    return np.column_stack([116 * f[:, 1] - 16, 500 * (f[:, 0] - f[:, 1]), 200 * (f[:, 1] - f[:, 2])])


def franche(A):
    """Pixels ni à l'ombre ni couverts de végétation (Lab)."""
    k = (A[:, 0] > 35) & ~((A[:, 1] < -4) & (A[:, 2] > 4))
    return A[k] if k.sum() >= max(8, 0.15 * len(A)) else A


def dominante(A):
    """Couleur dominante (Lab) : on garde les pixels francs, puis le paquet le plus serré autour de la médiane (3 tours)."""
    A = franche(np.asarray(A, float).reshape(-1, 3))
    if not len(A):
        return np.array([60.0, 0, 0])
    m = np.median(A, 0)
    for _ in range(3):
        d = np.sqrt((((A - m) * [0.5, 1, 1]) ** 2).sum(1))
        m = np.median(A[d <= max(6, np.percentile(d, 60))], 0)
    return m


def ecran(V):
    """Couleur Lab de chaque volume (ou bâtiment : (couleur, matière)) telle que l'écran la montre au soleil."""
    C, M = lab([c for c, _ in V]), np.array([m for _, m in V])
    for m in set(M.tolist()):
        C[M == m] = affiche(C[M == m], m)
    return C


def teintes_fausses(V):
    """Défauts de matière ou de teinte relevés par la contre-expertise du 24/12/2026 : tuiles sans couleur de tuile, ardoise rendue en tôle ou blanche."""
    V = [(b, v) for b, v in V if v["genre"] != "plat" and v["aire"] >= 8]
    if not V:
        return {}
    E, t = ecran([(v["col"], v["mat"]) for _, v in V]), np.array([v["mat"] in TUILES for _, v in V])
    haut, tole = np.array([b["sol"] > 850 for b, _ in V]), np.array([v["mat"] == "bac" for _, v in V])
    fic, c = np.array([(b["mtoit"] or "")[:1] == "2" and v["aire"] >= 15 for b, v in V]), np.hypot(E[:, 1], E[:, 2])
    k = lambda m: int(m.sum())
    return dict(tuiles=k(t), tuiles_blanches=k(t & (E[:, 0] > 80) & (c < 10)), tuiles_grises=k(t & (c < 8) & (E[:, 2] >= -3)), tuiles_bleues=k(t & (E[:, 2] < -3)), tuiles_violettes=k(t & (E[:, 1] > 2) & (E[:, 2] < 4)),
                tuiles_vertes=k(t & (E[:, 1] < -4)), tuiles_pales=k(t & (E[:, 0] > 80) & (c < 18)), montagne=k(haut), montagne_tole=k(haut & tole), montagne_grises=k(haut & np.array([v["mat"] in GRISES for _, v in V])), montagne_blancs=k(haut & (E[:, 0] > 80)),
                ardoise_fichiers=k(haut & fic), ardoise_en_tole=k(haut & fic & tole), ardoise_blanche=k(haut & fic & (E[:, 0] > 80)))


def terre_cuite(m):
    return bool(math.hypot(m[1], m[2]) > 12 and m[1] > 3 and m[2] > 4)


def charge(f):
    d = json.load(gzip.open(f))
    if "blancs" not in d:
        g = os.path.join(os.environ.get("TOITS_BLANCS", ""), os.path.basename(f))
        d["blancs"] = json.load(gzip.open(g))["blancs"] if os.path.exists(g) and g != f else [0.0, 3.0]
    for b in d["batiments"]:
        b["lab"] = lab(np.array(b.pop("rvb"), np.uint8).reshape(-1, 3) / 255.0)
        b["coul"] = dominante(b["lab"])
        for v in b["volumes"]:
            v["lab"] = lab(np.array(v.pop("rvb"), np.uint8).reshape(-1, 3) / 255.0)
            v["coul"] = dominante(v["lab"]) if len(v["lab"]) >= 8 else b["coul"]
    return d


def acrotere(b, v, sobre):
    """Même règle que batiments_toits.couvre : volume plat rendu en terrasse à parapet."""
    if v.get("parapet") is not None:
        return v["parapet"]
    petit = b["type"] in ("ville_ancien", "annexe", "abri", "villa", "pavillon", "mas") and v["aire"] < (120 if sobre else 40)
    return v["genre"] == "plat" and b["type"] != "serre" and not petit and v["aire"] > 22


def loin_faux(d):
    """(surface de toit fausse, surface comparée) de la version légère : plat à la place d'un toit en pente ou l'inverse, bâtiment par bâtiment."""
    B = d["batiments"]
    A, S = STRtree([from_wkt(b["g"]) for b in B]), {}
    for x, y, a, k, p, _ in d["leger"]:
        for i in A.query(Point(x, y), predicate="intersects")[:1]:
            t = S.setdefault(int(i), [0.0, 0.0])
            t[bool(p) and k != "extrude"] += a
    faux = tout = 0.0
    for i, (plat, pente) in S.items():
        V = B[i]["volumes"]
        s, vrai = sum(v["aire"] for v in V) or 1.0, sum(v["aire"] for v in V if v["genre"] == "plat")
        faux += abs(plat / (plat + pente) - vrai / s) * s
        tout += s
    return faux, tout


def bilan(d):
    B = [b for b in d["batiments"] if b["aire"] >= 15]
    S = lambda c: sum(b["aire"] for b in B if c(b))
    N = lambda c: sum(bool(c(b)) for b in B)
    n, s, sobre = len(B), S(lambda b: True), len(d["batiments"]) > 6000
    P = [b for b in B if b["plat"]]
    tc = lambda b: terre_cuite(b["coul"])
    tu = lambda b: (b["mtoit"] or "")[:1] == "1"
    pente = lambda b: b["laser"][0] >= 8 and b["laser"][2] > 0.6
    r = dict(bloc=d["bloc"], batiments=n, plats=len(P), part_plats=len(P) / n, surface_plats=S(lambda b: b["plat"]) / s,
             tuiles_foncier=N(tu), tuiles_foncier_plats=N(lambda b: tu(b) and b["plat"]), terre_cuite=N(tc), terre_cuite_plats=N(lambda b: tc(b) and b["plat"]),
             plats_faux=N(lambda b: b["plat"] and (tc(b) or tu(b))), plats_pentus_laser=N(lambda b: b["plat"] and pente(b)),
             pentes_plates_laser=N(lambda b: not b["plat"] and b["laser"][0] >= 12 and b["laser"][3] > 0.6), plats_laser=N(lambda b: b["laser"][0] >= 12 and b["laser"][3] > 0.6))
    # volumes plats à l'intérieur de toits en pente
    V = [(b, v) for b in B for v in b["volumes"]]
    vp = [(b, v) for b, v in V if v["genre"] == "plat"]
    r |= dict(volumes=len(V), volumes_plats=len(vp), volumes_plats_tc=sum(terre_cuite(v["coul"]) for b, v in vp), toits_mixtes=N(lambda b: not b["plat"] and any(v["genre"] == "plat" for v in b["volumes"])))
    A = [(b, v) for b, v in vp if acrotere(b, v, sobre)]
    r |= dict(terrasses=len(A), terrasses_tc=sum(terre_cuite(v["coul"]) or tu(b) and v["laser"][0] >= 8 and v["laser"][2] > 0.6 for b, v in A), batiments_a_terrasse=len({id(b) for b, _ in A}))
    # pourquoi
    c = dict(sans_mesure=0, laser_plat=0, laser_en_pente=0, trop_etroit=0)
    for b in P:
        if not (tc(b) or tu(b)):
            continue
        k = "sans_mesure" if not b["mesure"] else "trop_etroit" if b["laser"][0] < 8 else "laser_en_pente" if b["laser"][2] > 0.5 else "laser_plat"
        c[k] += 1
    r["pourquoi_plats_faux"] = c
    # pente : volumes en pente dessinés contre pente laser médiane
    e = [v["pente"] - v["laser"][1] for b, v in V if v["genre"] in ("pan", "deux", "croupe", "squelette") and v["laser"][0] >= 30 and v["laser"][1] is not None]
    r["erreur_pente_deg"] = [round(float(np.degrees(np.arctan(t))), 1) for t in np.percentile(e, [5, 50, 95])] if e else None
    # version simplifiée (au-delà de 60 à 250 m) et version légère (au-delà du détail)
    petits = [b for b in B if not b["toujours"] and not b["plat"] and b["loin"]]
    part = lambda b: sum(a for a, p in b["loin"] if not p) / sum(a for a, _ in b["loin"]) - sum(v["aire"] for v in b["volumes"] if v["genre"] == "plat") / (sum(v["aire"] for v in b["volumes"]) or 1)
    r["loin_plat_a_tort"] = sum(part(b) > 0.25 for b in petits)
    r["trop_hauts"] = N(lambda b: b["mesure"] and b["hbd"] and b["h"] > b["hbd"] + 4 and b["h"] > 1.7 * b["hbd"])
    r["cabanes_hautes"] = N(lambda b: b["mesure"] and not b["hbd"] and b["aire"] < 40 and b["h"] > 6 and b["laser"][0] < 0.6 * b["aire"])          # cabane sans hauteur connue, haute comme l'arbre qui la couvre
    r["pointes"] = N(lambda b: b["mesure"] and b["hbd"] and b.get("haut", 0) > b["hbd"] + 6 and b["haut"] > 2 * b["hbd"])          # un bout de toit perché sur un arbre ou sur le voisin
    r["terrasses_en_pente"] = sum(v["genre"] != "plat" and v["laser"][0] >= 12 and v["laser"][3] > 0.6 and v["npx"] >= 60 and v["mat"] in TUILES and not terre_cuite(v["coul"] + [0, *d["blancs"]]) for b, v in V)
    r["soucis"] = sum(bool(b["souci"]) for b in B)               # toits retombés sur un seul volume plat après une erreur : doit être nul
    r |= teintes_fausses(V)
    r["loin_surface_fausse"], r["loin_surface"] = (round(v) for v in loin_faux(d))
    r["leger"] = len(d["leger"])
    m = [b["err"] for b in B if b["mesure"]]
    r |= dict(mesures=len(m), sous_40cm=sum(e <= 0.4 for e in m))
    # couleur
    J, R = ecran([(b["col"], b["toit"]) for b in B]), np.array([b["coul"] for b in B]) + [0, *d["blancs"]]
    q = lambda v: [round(float(t), 1) for t in np.percentile(v, [10, 50, 90])]
    vu, k = np.array([b["npx"] > 60 for b in B]), np.array([tc(b) and b["npx"] > 60 for b in B])
    r["ecart_lab_brut"] = q(np.sqrt(((J - R)[vu] ** 2).sum(1))) if vu.any() else None
    r["expo"] = d.get("expo", 0.0)
    R[:, 0] -= r["expo"]
    r["ecart_lab"] = q(np.sqrt(((J - R)[vu] ** 2).sum(1))) if vu.any() else None
    if k.any():
        r |= dict(tc_ecart_lab=q(np.sqrt(((J - R)[k] ** 2).sum(1))), tc_ecart_ab=q(np.hypot(*(J - R)[k][:, 1:].T)), tc_reel=np.median(R[k], 0).round(1).tolist(), tc_jeu=np.median(J[k], 0).round(1).tolist(),
                  tc_ecart_type_a=[round(float(np.std(R[k][:, 1])), 1), round(float(np.std(J[k][:, 1])), 1)], tc_matieres={t: int(sum(b["toit"] == t for b, w in zip(B, k) if w)) for t in {b["toit"] for b in B}})
    return r


if __name__ == "__main__":
    T = {}
    for f in sys.argv[1:]:
        r = bilan(charge(f))
        print(json.dumps(r, ensure_ascii=False))
        for k, v in r.items():
            if isinstance(v, int):
                T[k] = T.get(k, 0) + v
    print("ENSEMBLE", json.dumps(T, ensure_ascii=False))
