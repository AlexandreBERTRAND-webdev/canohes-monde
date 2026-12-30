"""Ce que le réseau du jeu (donnees/reseau.bin) ne dit pas : vitesse moyenne, capacité, et routes voisines hors du département.
Usage : python routes.py <communs> <reseau.bin> <donnees> [extrait.osm.pbf ...]
Écrit <donnees>/routes.bin (conteneur de paquet.py), lu par src/preparees.js. Les tronçons gardent leur numéro dans reseau.bin ; une signature refuse un réseau différent.
- vitesse moyenne : vitesse_moyenne_vl de la BD TOPO (véhicule léger, route libre), « estimé » ;
- capacité : véhicules par heure et par sens, valeurs américaines faute de guide français lisible (etude/routes-trafic.md, 3.2), « supposé » ;
- voisins : France, axes d'importance 1 à 4 de la BD TOPO à 15 km autour ; Espagne et Andorre, OpenStreetMap (ODbL, © contributeurs OpenStreetMap)."""
import json
import math
import os
import sys

import numpy as np
from scipy.spatial import cKDTree
from shapely import contains_xy, prepare
from shapely.geometry import LineString, shape

ICI = os.path.dirname(os.path.abspath(__file__))
RACINE = os.path.dirname(os.path.dirname(os.path.dirname(ICI)))
sys.path[:0] = [ICI, os.path.join(RACINE, "v2", "departement")]
import paquet  # noqa: E402
import reseau  # noqa: E402

BANDE = (580000, 6118000, 728000, 6218000)  # Lambert-93 : Ax-les-Thermes, Quillan, Figueras, Puigcerdà


# ── réseau du jeu ──
def lis_reseau(f):
    T, tab = paquet.ouvre(f)
    pl = lambda r: tab(r["b"]).astype("i8") + tab(r["h"]).astype("i8") * 256 + (tab(r["t"]).astype("i8") * 65536 if "t" in r else 0)
    z = lambda v: np.where(v & 1, -((v + 1) // 2), v // 2)
    X, Y = T["x0"] + np.cumsum(z(pl(T["nx"]))), T["y0"] + np.cumsum(z(pl(T["ny"])))  # décimètres
    A = np.cumsum(pl(T["a"]))
    B = A + z(pl(T["b"]))
    n, px, py = pl(T["np"]), z(pl(T["px"])), z(pl(T["py"]))
    d = np.r_[0, np.cumsum(n)]
    L = np.zeros(T["ne"])
    for e in range(T["ne"]):
        s = slice(d[e], d[e + 1])
        x = np.r_[X[A[e]] / 10, X[A[e]] / 10 + np.cumsum(px[s]) * T["pas"], X[B[e]] / 10]
        y = np.r_[Y[A[e]] / 10, Y[A[e]] / 10 + np.cumsum(py[s]) * T["pas"], Y[B[e]] / 10]
        L[e] = np.hypot(np.diff(x), np.diff(y)).sum()
    return dict(nn=T["nn"], ne=T["ne"], X=X, Y=Y, A=A, B=B, L=L, **{k: tab(T[k]).astype("i4") for k in ("lim", "imp", "nat", "sens", "voies", "niv", "larg", "drap")})


def signature(X, Y, A):
    """Même calcul dans src/preparees.js : un noeud sur 101 en décimètres, une arête sur 101."""
    h = 0x811C9DC5
    for v in np.concatenate([np.column_stack([X[::101], Y[::101]]).ravel(), A[::101]]).tolist():
        h = ((h ^ (v & 0xFFFFFFFF)) * 16777619) & 0xFFFFFFFF
    return h


# ── capacité ──
CLASSES, RANG = [], {}


def classe(nat, sens2, voies, lim, larg, urbain):
    """Numéro de classe. sens2 : double sens ; larg en mètres (0 : inconnue)."""
    v = max(1, voies // 2) if sens2 else max(1, voies)
    if nat == 5: q = ("chemin empierré", 200, 1)
    elif nat == 2: q = ("autoroute", 1900 * v, v)
    elif nat in (3, 4): q = ("bretelle" if nat == 3 else "rond-point", 1200 if v == 1 else 1500, min(v, 2))
    elif nat == 1: q = ("deux chaussées, route", 2140 * v, v) if lim >= 70 else ("deux chaussées, ville", 800 * v, v)
    elif sens2 and (voies == 1 and larg < 4.5 or 0 < larg < 3.5): q = ("voie unique à double sens", 400, 1)
    elif sens2 and lim >= 70 and not urbain: q = ("route à deux voies", 1490, v) if v == 1 else ("route à plusieurs voies", 1490 * v, v)
    else: q = ("rue", 800 * v, v)
    if q not in RANG:
        RANG[q] = len(CLASSES)
        CLASSES.append({"nom": q[0], "cap": q[1], "voies": q[2], "evac": [min(q[1], 1000 * q[2]), min(q[1], 1300 * q[2])]})
    return RANG[q]


DEFAUT = {0: 45, 1: 75, 2: 110, 3: 50, 4: 30, 5: 10}  # vitesse absente de la BD TOPO


def moyenne(p):
    n = reseau.NATURE[p["nature"]]
    v = int(p.get("vitesse_moyenne_vl") or 0)
    return (v if v >= 5 else DEFAUT[n]), v < 5


def urbain(p):
    return bool(p.get("urbain"))


def bdtopo(p):
    n, s = reseau.NATURE[p["nature"]], reseau.SENS.get(p.get("sens_de_circulation"), 0)
    lim = reseau.vitesses(p, {}, 1000)[0]
    return n, s, lim, classe(n, s == 0, int(p.get("nombre_de_voies") or 0) or (2 if s == 0 else 1), lim, float(p.get("largeur_de_chaussee") or 0), urbain(p))


# ── routes voisines ──
OSM = {"motorway": (2, 1, 110), "trunk": (0, 1, 75), "primary": (0, 2, 65), "secondary": (0, 3, 55), "tertiary": (0, 4, 45), "unclassified": (0, 5, 30)}


def osm(fichiers, dept):
    """Routes d'Espagne et d'Andorre : noeuds {id: (x, y)}, arêtes [(a, b, points, nat, imp, lim, vmoy, sens, classe, niv, numéro)]. Coupées à la frontière du département."""
    import osmium
    from pyproj import Transformer

    T = Transformer.from_crs(4326, 2154, always_xy=True)
    W, vus = [], set()

    class H(osmium.SimpleHandler):
        def way(self, w):
            h = w.tags.get("highway", "")
            if h.replace("_link", "") not in OSM or w.id in vus or w.tags.get("access") in ("no", "private") or w.tags.get("area") == "yes":
                return
            try:
                P = [(n.ref, n.lon, n.lat) for n in w.nodes]
            except osmium.InvalidLocationError:
                return
            vus.add(w.id)
            W.append(({k: w.tags.get(k) for k in ("highway", "maxspeed", "lanes", "oneway", "junction", "ref", "bridge", "tunnel") if k in w.tags}, P))

    for f in fichiers:
        H().apply_file(f, locations=True, idx="flex_mem")
    N = {}
    for _, P in W:
        for i, lo, la in P:
            N[i] = (lo, la)
    ids = list(N)
    x, y = T.transform(*np.array([N[i] for i in ids]).T)
    dans = contains_xy(dept, x, y) | (x < BANDE[0]) | (x > BANDE[2]) | (y < BANDE[1]) | (y > BANDE[3])
    XY = dict(zip(ids, zip(x.tolist(), y.tolist())))
    ici = dict(zip(ids, dans.tolist()))
    usage, E = {}, []
    morceaux = []
    for t, P in W:
        L = []
        for i, _, _ in P + [(None, 0, 0)]:
            if i is None or ici[i]:
                if len(L) > 1:
                    morceaux.append((t, L))
                L = []
            else:
                L.append(i)
    for _, L in morceaux:
        for k, i in enumerate(L):
            usage[i] = usage.get(i, 0) + (2 if k in (0, len(L) - 1) else 1)
    for t, L in morceaux:
        h, lien = t["highway"].replace("_link", ""), t["highway"].endswith("_link")
        nat, imp, v = OSM[h]
        rond = t.get("junction") == "roundabout"
        sens = -1 if t.get("oneway") == "-1" else 1 if t.get("oneway") in ("yes", "true", "1") or rond or (h == "motorway" and t.get("oneway") != "no") else 0
        lim = reseau.nombre(t.get("maxspeed"))
        if lien: nat, v = 3, 50
        if rond: nat, v = 4, 30
        v = min(v, round(lim * 0.85)) if lim else v
        lanes = int(t["lanes"]) if t.get("lanes", "").isdigit() else 2 if sens == 0 or h == "motorway" else 1
        if nat == 0 and sens and lanes > 1: nat = 1
        lim = lim or {0: 80, 1: 90, 2: 120, 3: 60, 4: 40}[nat]
        c = classe(nat, sens == 0, lanes, lim, 0, lim <= 50)
        niv = 1 if t.get("bridge", "no") != "no" else 2 if t.get("tunnel", "no") != "no" else 0
        d = 0
        for k in range(1, len(L)):
            if usage[L[k]] > 1 or k == len(L) - 1:
                E.append((L[d], L[k], [XY[i] for i in L[d : k + 1]], nat, imp, lim, v, sens, c, niv, (t.get("ref") or "").split(";")[0].replace(" ", "")))
                d = k
    return E


def principal(communs, f_reseau, donnees, *pbf):
    R = lis_reseau(f_reseau)
    nn, ne = R["nn"], R["ne"]
    cle = lambda i: (math.floor(R["X"][i] / 10 + 0.5), math.floor(R["Y"][i] / 10 + 0.5))
    num = {cle(i): i for i in range(nn)}
    tr = reseau.tronçons(communs)
    # tronçons d'origine rangés par couple de noeuds, puis rapprochés par la longueur
    par = {}
    for q, (_, c, p) in enumerate(tr):
        a, b = num.get(reseau.cle(*c[0, :2])), num.get(reseau.cle(*c[-1, :2]))
        if a is not None and b is not None:
            par.setdefault((a, b), []).append((float(np.hypot(*np.diff(c[:, :2], axis=0).T).sum()), q))
    vm, cap, sans, defaut, ecart = np.zeros(ne, "u1"), np.zeros(ne, "u1"), 0, 0, 0.0
    for e in np.lexsort((R["L"], R["B"], R["A"])).tolist():
        L = par.get((int(R["A"][e]), int(R["B"][e])))
        if not L:
            sans += 1
            vm[e], cap[e] = DEFAUT[int(R["nat"][e])], classe(int(R["nat"][e]), R["sens"][e] == 1, int(R["voies"][e]) or 1, int(R["lim"][e]), R["larg"][e] / 10, bool(R["drap"][e] & 1))
            continue
        k = min(range(len(L)), key=lambda k: abs(L[k][0] - R["L"][e]))
        ecart = max(ecart, abs(L[k][0] - R["L"][e]) if R["nat"][e] != 2 and not R["drap"][e] & 32 else 0)
        p = tr[(L.pop(k) if len(L) > 1 else L[0])[1]][2]
        v, d = moyenne(p)
        defaut += d
        vm[e], cap[e] = min(v, 130), bdtopo(p)[3]
    print(f"réseau du jeu : {ne} tronçons, {sans} sans origine, {defaut} sans vitesse moyenne ; plus grand écart de longueur {ecart:.1f} m ; vitesse moyenne pondérée {np.average(vm, weights=R['L']):.0f} km/h", flush=True)
    assert sans < 0.002 * ne and ecart < 30, "ce réseau ne vient pas de ces tronçons"

    # voisins : France
    pris = {c for c, _, _ in tr}
    del tr, par
    XN, YN, V = [], [], []

    def noeud(x, y):
        k = reseau.cle(x, y)
        if k not in num:
            num[k] = nn + len(XN)
            XN.append(x)
            YN.append(y)
        return num[k]

    for o in reseau.lis(communs, "r_routes.geojson"):
        p = o["properties"]
        if p["cleabs"] in pris or not reseau.carrossable(p):
            continue
        pris.add(p["cleabs"])
        g = shape(o["geometry"])
        for ln in getattr(g, "geoms", [g]):
            c = [(q[0], q[1]) for q in ln.coords]
            if not (BANDE[0] < c[0][0] < BANDE[2] and BANDE[1] < c[0][1] < BANDE[3]):
                continue
            n, s, lim, q = bdtopo(p)
            niv = str(p.get("position_par_rapport_au_sol") or "0")
            V.append((noeud(*c[0]), noeud(*c[-1]), c, n, int(p.get("importance") or 5), lim, moyenne(p)[0], s, q, 0 if niv == "0" else 2 if niv[0] == "-" else 1, p.get("cpx_numero") or "", 0))
    nf = len(V)
    print(f"voisins français : {nf} tronçons, {sum(LineString(v[2]).length for v in V) / 1000:.0f} km", flush=True)

    # voisins : Espagne et Andorre, puis raccords à la frontière
    if pbf:
        dept = shape(json.load(open(os.path.join(RACINE, "dept", "departement66.geojson")))["geometry"])
        prepare(dept)
        E = osm(pbf, dept)
        sortant, entrant = {}, {}  # bouts de route de l'IGN : peut-on y arriver, en repartir ?
        T = [(int(a), int(b), {1: 0, 2: 1, 0: -1}[int(s)]) for a, b, s in zip(R["A"], R["B"], R["sens"])] + [(v[0], v[1], v[7]) for v in V]
        degre = {}
        for a, b, s in T:
            for i, peut_partir, peut_venir in ((a, s >= 0, s <= 0), (b, s <= 0, s >= 0)):
                degre[i] = degre.get(i, 0) + 1
                sortant[i] = sortant.get(i, False) or peut_partir
                entrant[i] = entrant.get(i, False) or peut_venir
        XT, YT = np.r_[R["X"] / 10, XN], np.r_[R["Y"] / 10, YN]
        bouts = np.array([i for i, d in degre.items() if d == 1])
        B, Tous = cKDTree(np.column_stack([XT[bouts], YT[bouts]])), cKDTree(np.column_stack([XT, YT]))
        ido, do, so, eo, xy = {}, {}, {}, {}, {}
        for a, b, P, _nat, imp, _lim, _v, s, _c, _n, ref in E:
            for i, q, part, vient in ((a, P[0], s >= 0, s <= 0), (b, P[-1], s <= 0, s >= 0)):
                do[i] = do.get(i, 0) + 1
                so[i], eo[i], xy[i] = so.get(i, False) or part, eo.get(i, False) or vient, (q, ref, imp)
        for i in do:
            ido[i] = nn + len(XN)
            XN.append(xy[i][0][0])
            YN.append(xy[i][0][1])
        for a, b, P, nat, imp, lim, v, s, c, niv, ref in E:
            V.append((ido[a], ido[b], P, nat, imp, lim, v, s, c, niv, ref, 1))
        raccords = []
        for i, (q, ref, imp) in xy.items():
            d, k = Tous.query(q)
            cible = int(k) if d < 12 else None
            if cible is None and do[i] == 1:
                # bout de route : le bout de l'IGN en face, compatible avec le sens de circulation ; de près seulement pour les petites routes, sinon on inventerait des ponts
                C = sorted((math.hypot(XT[bouts[k]] - q[0], YT[bouts[k]] - q[1]), int(bouts[k])) for k in B.query_ball_point(q, 450 if imp <= 3 else 60))
                C = [(d, n) for d, n in C if (entrant[n] and so[i]) or (sortant[n] and eo[i])]
                if C:
                    d, cible = C[0]
            if cible is None:
                continue
            aller, retour = entrant.get(cible) and so[i], sortant.get(cible) and eo[i]  # France vers voisin, et l'inverse
            if aller or retour:
                s = 0 if aller and retour else 1 if aller else -1
                V.append((cible, ido[i], [(XT[cible], YT[cible]), q], 0, 4, 50, 40, s, classe(0, s == 0, 2 if s == 0 else 1, 50, 0, True), 0, ref, 2))
                if d >= 12:
                    raccords.append(f"{ref or '?'} à {round(q[0])},{round(q[1])} (importance {imp}, {round(d)} m, {'deux sens' if s == 0 else 'sortie' if s > 0 else 'entrée'})")
        print(f"Espagne et Andorre : {len(E)} tronçons, {sum(LineString(e[2]).length for e in E) / 1000:.0f} km ; {sum(v[11] == 2 for v in V)} raccords, dont à la frontière :", " ; ".join(sorted(raccords)), flush=True)

    # écriture
    refs = {"": 0}
    a, b, L, n_pts, pts = [], [], [], [], []
    for v in V:
        l = LineString(v[2])
        q = np.round(np.array(l.simplify(6).coords)[1:-1]).astype("i8").reshape(-1, 2)
        a.append(v[0]), b.append(v[1]), L.append(l.length), n_pts.append(len(q))
        x0 = np.round([(XN[v[0] - nn], YN[v[0] - nn]) if v[0] >= nn else (R["X"][v[0]] / 10, R["Y"][v[0]] / 10)]).astype("i8")
        pts.append(np.diff(np.vstack([x0, q]), axis=0))
    pts = np.concatenate(pts)
    col = lambda k, f=lambda v: v: np.array([f(v[k]) for v in V], "u1")
    tabs = {"vm": vm, "cap": cap, "vvm": col(6), "vcap": col(8), "vlim": col(5), "vnat": col(3), "vimp": col(4), "vsens": col(7, lambda s: s + 1), "vniv": col(9), "vor": col(11), "vnp": np.array(n_pts, "<u2"),
            "vref": np.array([refs.setdefault(v[10], len(refs)) for v in V], "<u2")}
    for nom, v in (("vx", paquet.ecarts(np.round(XN))), ("vy", paquet.ecarts(np.round(YN))), ("va", paquet.ecarts(a)), ("vb", paquet.ecarts(b)), ("vl", np.round(L)), ("vpx", pts[:, 0]), ("vpy", pts[:, 1])):
        tabs |= paquet.plans(nom, v)
    M = json.load(open(f"{ICI}/sources/sources.json"))["bdtopo_campings_casernes.geojson.gz"]["copie_le"]
    entete = {"nn": nn, "ne": ne, "signature": signature(R["X"], R["Y"], R["A"]), "nvn": len(XN), "nve": len(V), "refs": list(refs), "classes": CLASSES,
              "statuts": {"vitesse": "estimé", "capacite": "supposé", "evacuation": "supposé"}, "date": M,
              "sources": {"vitesse": "IGN, BD TOPO, vitesse_moyenne_vl (Licence Ouverte 2.0)", "capacite": "FHWA 2017, méthode simplifiée du Highway Capacity Manual ; SUMO pour les rues ; voie unique, chemin et rond-point : hypothèses du projet",
                          "evacuation": "1 000 à 1 300 véhicules par heure et par voie, relevé américain (feu Kincade, 2019)", "voisins": "IGN, BD TOPO (France) ; © contributeurs OpenStreetMap, ODbL (Espagne, Andorre)"}}
    o = paquet.ecrit(f"{donnees}/routes.bin", entete, tabs)
    print(f"routes.bin : {o / 1e3:.0f} ko ; {len(XN)} noeuds et {len(V)} tronçons voisins ; classes :", [(c["nom"], c["cap"]) for c in CLASSES])


if __name__ == "__main__":
    principal(*sys.argv[1:])
