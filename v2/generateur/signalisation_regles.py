"""Règles de pose des panneaux de police, d'agglomération et de localisation (département entier).
Chaque panneau : [x, y, cap, côté, gamme, [[code, texte...], ...]] ; x, y = point sur l'axe de la route, cap = sens de marche du conducteur visé,
côté 0 = bord droit, 1 = bord gauche ; gamme 0 = petite (ville), 1 = normale, 2 = grande (2 x 2 voies), 3 = autoroute."""
import math
import numpy as np
from scipy import ndimage as ndi
from scipy.spatial import cKDTree
from signalisation_reseau import ecart


class Pose:
    """Liste des panneaux, avec un index pour éviter les répétitions."""

    def __init__(self):
        self.L, self.grille = [], {}

    def ajoute(self, xy, cap, plaques, gamme=1, cote=0, ecart_mini=0.0, famille=None):
        """Ajoute un support. ecart_mini : rien si la même famille existe déjà à moins de cette distance, dans le même sens."""
        x, y = float(xy[0]), float(xy[1])
        fam = famille or plaques[0][0]
        if ecart_mini and self.present(x, y, cap, fam, ecart_mini):
            return False
        self.L.append([round(x, 1), round(y, 1), round(cap, 3), cote, gamme, plaques])
        self.grille.setdefault((fam, int(x // 200), int(y // 200)), []).append((x, y, cap))
        return True

    def present(self, x, y, cap, famille, r):
        n = int(math.ceil(r / 200))
        for i in range(int(x // 200) - n, int(x // 200) + n + 1):
            for j in range(int(y // 200) - n, int(y // 200) + n + 1):
                for q in self.grille.get((famille, i, j), ()):
                    if math.hypot(q[0] - x, q[1] - y) < r and (cap is None or abs(ecart(q[2], cap)) < 1.0):
                        return True
        return False


def gamme(t):
    return 3 if t.nat == 2 and t.num.startswith("A") else 2 if t.nat in (1, 2) and not t.urb else 0 if t.urb else 1


def pose_sur(L, R, r, plaques, g=None, **k):
    """Pose au point r = (tronçon, sens, abscisse)."""
    if r is None or r[0].niv < 0:
        return False
    t, sens, s = r
    return L.ajoute(t.point(s), t.cap(s, sens), plaques, gamme(t) if g is None else g, **k)


# ---------------------------------------------------------------- entrées et sorties d'agglomération

def agglomerations(R, L, lieux):
    """EB10 et EB20 aux changements « non urbain / urbain » qui durent, et entre deux communes qui se touchent."""
    n = 0
    for u, q in enumerate(R.noeuds):
        dedans, dehors = [], []
        for t, s in q:
            if t.nat in (0, 1) and (t.imp <= 4 or t.classee):
                (dedans if t.urb else dehors).append((t, s))
        for t, s in dehors:                                         # t : tronçon de campagne qui part du noeud
            if not dedans or not _dure(R, t, s, False, 180) or not any(_dure(R, a, b, True, 130) for a, b in dedans):
                continue
            a, sa = min(dedans, key=lambda v: abs(ecart(t.cap(0 if s > 0 else t.L, s) + math.pi, v[0].cap(0 if v[1] > 0 else v[0].L, v[1]))))
            m = R.marche(a, sa, 0 if sa > 0 else a.L, 90, permis=False)
            nom, cat = lieux.nom(*(m[0].point(m[2]) if m else a.point(a.L / 2)), a.insee, t)
            if not nom:
                continue
            xy, num = R.xy[u], t.num if t.classee else ""
            dep = min(3.0, t.L / 3)
            ici = t.point(dep if s > 0 else t.L - dep)
            cap = t.cap(dep if s > 0 else t.L - dep, s)
            if t.permis(-s) and L.ajoute(ici, cap + math.pi, [["EB10", nom, cat, num]], 1, ecart_mini=160):
                n += 1
            if t.permis(s):
                L.ajoute(ici, cap, [["EB20", nom, cat, num]], 1, ecart_mini=160)
        # deux communes bâties qui se touchent
        for t, s in dedans:
            for a, sa in dedans:
                if t.id >= a.id or not t.insee or not a.insee or t.insee == a.insee or t.imp > 4 or a.imp > 4:
                    continue
                if abs(ecart(t.cap(0 if s > 0 else t.L, s) + math.pi, a.cap(0 if sa > 0 else a.L, sa))) > 0.7:
                    continue
                for (de, sd), (vers, sv) in (((t, s), (a, sa)), ((a, sa), (t, s))):
                    if not vers.permis(sv) or not de.permis(-sd):
                        continue
                    n1, c1 = lieux.commune(vers.insee)
                    n0, c0 = lieux.commune(de.insee)
                    if n1 and n0:
                        p = min(2.0, vers.L / 3)
                        p = p if sv > 0 else vers.L - p
                        L.ajoute(vers.point(p), vers.cap(p, sv), [["EB20", n0, "", ""], ["EB10", n1, c1, vers.num if vers.classee else ""]], 1, ecart_mini=160, famille="EB10")
    return n


def _dure(R, t, s, urb, d):
    """La nature (urbaine ou non) du tronçon se maintient-elle sur d mètres ?"""
    p = 0.0 if s > 0 else t.L
    for k in range(20, int(d) + 1, 20):
        m = R.marche(t, s, p, k, permis=False)
        if m is None:
            return k > 60
        if m[0].urb != urb and m[0].nat != 4:
            return False
    return True


# ---------------------------------------------------------------- vitesses

def vitesses(R, L, osm):
    """Limitations là où la vitesse OpenStreetMap change le long d'une même route, et entrées de zones 30."""
    noeuds = {}
    for w in osm:
        for bout, sens in ((0, 1), (-1, -1)):
            noeuds.setdefault(w["cles"][bout], []).append((w, sens))
    for q in noeuds.values():
        if len(q) < 2:
            continue
        for w, s in q:                                              # w arrive au noeud (parcours -s)
            if not _permis(w, -s):
                continue
            cap = _cap(w, s) + math.pi
            cand = []
            for v, r in q:
                if v is w or not _permis(v, r):
                    continue
                dev = abs(ecart(cap, _cap(v, r)))
                meme = (w["ref"] and v["ref"] == w["ref"]) or (w["nom"] and v["nom"] == w["nom"])
                if dev < 0.9 and (meme or len(q) == 2):
                    cand.append((dev, id(v), v, r))
            if cand:
                _, _, v, r = min(cand)
                _limite(R, L, w, v, r)
            if w["v"] and w["v"] >= 50 and w["rang"] <= 4:              # rue à 30 qui s'ouvre sur une rue plus rapide
                for v, r in q:
                    if v is not w and v["v"] in (20, 30) and v["rang"] >= 5 and v["L"] > 60 and _permis(v, r) and not (v["nom"] and v["nom"] == w["nom"]):
                        p = _point(v, r, 7)
                        L.ajoute(p, _cap(v, r), [["B30" if v["v"] == 30 else "B52"]], 0, ecart_mini=90, famille="zone")


def _permis(w, sens):
    return w["sens"] == 0 or w["sens"] == sens


def _cap(w, s):
    P = w["P"] if s > 0 else w["P"][::-1]
    i = min(len(P) - 1, 1 if np.hypot(*(P[1] - P[0])) > 4 else 2)
    return math.atan2(P[i][1] - P[0][1], P[i][0] - P[0][0])


def _point(w, s, d):
    P = w["P"] if s > 0 else w["P"][::-1]
    S = np.r_[0, np.cumsum(np.hypot(*np.diff(P, axis=0).T))]
    d = min(d, S[-1] / 2)
    return np.array([np.interp(d, S, P[:, 0]), np.interp(d, S, P[:, 1])])


def _limite(R, L, w, v, r):
    p = _point(v, r, 6)
    q = R.proches(p[0], p[1], 14, lambda t: t.nat < 5)
    if not q:
        return
    t = q[0][1]
    base = 130 if t.num.startswith("A") and t.nat == 2 else 110 if t.nat == 2 else 50 if t.urb else 90 if t.nat == 1 else 80
    a, b = w["v"] or base, v["v"] or base
    if a == b or v["L"] < 25:
        return
    cap = _cap(v, r)
    if b == 50 and t.urb and L.present(p[0], p[1], cap, "EB10", 150):
        return                                                      # le panneau d'entrée de ville suffit
    if b in (80, 90) and L.present(p[0], p[1], cap, "EB20", 150):
        return
    g = gamme(t)
    if b == 30 and t.urb and a >= 40:
        L.ajoute(p, cap, [["B30"]], 0, ecart_mini=120, famille="zone")
    elif b == 20:
        L.ajoute(p, cap, [["B52"]], 0, ecart_mini=120, famille="zone")
    elif a == 30 and b == 50 and t.urb:
        L.ajoute(p, cap, [["B51"]], 0, ecart_mini=120, famille="zone")
    elif not v["v"] and not t.urb:
        L.ajoute(p, cap, [["B33", str(a)]], g, ecart_mini=150, famille="B14")
    elif b >= 30:
        L.ajoute(p, cap, [["B14", str(b)]], g, ecart_mini=120, famille="B14")


# ---------------------------------------------------------------- priorités

def priorites(R, L, noeuds_osm, osm):
    """Stop et cédez-le-passage relevés par OpenStreetMap, giratoires, petites routes débouchant sur une départementale."""
    pts = np.concatenate([w["P"] for w in osm])
    qui = np.concatenate([np.full(len(w["P"]), i) for i, w in enumerate(osm)])
    rang = np.concatenate([np.arange(len(w["P"])) for w in osm])
    arbre = cKDTree(pts)
    n = [0, 0, 0]
    for x, y, tg in noeuds_osm:
        hw = tg.get("highway")
        if hw not in ("stop", "give_way"):
            continue
        c = [i for i in arbre.query_ball_point([x, y], 0.6)]
        if not c:
            continue
        w, k = osm[qui[c[0]]], rang[c[0]]
        S = np.r_[0, np.cumsum(np.hypot(*np.diff(w["P"], axis=0).T))]
        sens = {"forward": 1, "backward": -1}.get(tg.get("direction"), 0) or w["sens"] or (1 if S[-1] - S[k] <= S[k] else -1)
        i, j = (max(0, k - 1), k) if sens > 0 else (min(len(S) - 1, k + 1), k)
        if i == j:
            i, j = (k, min(len(S) - 1, k + 1)) if sens > 0 else (k, max(0, k - 1))
        u = (w["P"][j] - w["P"][i])
        if np.hypot(*u) < 0.2:
            continue
        L.ajoute([x, y], math.atan2(u[1], u[0]), [["AB4" if hw == "stop" else "AB3a"]], 0 if w["rang"] >= 5 else 1, ecart_mini=14, famille="cede")
        n[0] += 1
    for q in R.noeuds:
        rp = [v for v in q if v[0].nat == 4]
        for t, s in q:                                              # t part du noeud ; le conducteur arrive en sens -s
            if t.nat == 4 or not t.permis(-s) or t.nat == 2:
                continue
            p0 = 0.0 if s > 0 else t.L
            cap = t.cap(p0, s) + math.pi
            if rp:
                ray = 1.0 + max(v[0].larg for v in rp) / 2
                m = R.marche(t, s, p0, ray + 1.5, permis=False)
                if m and m[0].nat != 4:
                    pose_sur(L, R, (m[0], -m[1], m[2]), [["AB3a"]], 0 if t.urb else 1, ecart_mini=14, famille="cede")
                    n[1] += 1
                d = 60 if t.urb else 150
                m = R.recule(t, -s, p0, d, arret=lambda e: e.nat == 4) if t.imp <= 4 else None
                if m:
                    pose_sur(L, R, m, [["AB25"]], ecart_mini=80)
            elif len(q) >= 3 and t.imp >= 5 and not t.urb and t.L > 40:
                gros = [v[0] for v in q if v[0].imp <= 3 and v[0].classee and v[0] is not t]
                if len(gros) >= 2:
                    ray = max(v.larg for v in gros) / 2 + 1.5
                    m = R.marche(t, s, p0, ray, permis=False)
                    if m:
                        pose_sur(L, R, (m[0], -m[1], m[2]), [["AB4" if t.id % 3 else "AB3a"]], 1, ecart_mini=25, famille="cede")
                        n[2] += 1
    return n


def sens_uniques(R, L):
    """B1 au débouché des rues à sens unique, C12 à leur entrée."""
    n = 0
    for q in R.noeuds:
        if len(q) < 3:
            continue
        for t, s in q:
            if t.sens == 0 or t.nat not in (0, 1, 3) or t.L < 15 or t.niv:
                continue
            autres = [v for v in q if v[0] is not t]
            if t.nat == 1 and any(v[0].nat == 1 for v in autres):
                continue                                            # chaussées séparées d'une même route
            p0 = 0.0 if s > 0 else t.L
            ray = 1.5 + max(v[0].larg for v in autres) / 2
            m = R.marche(t, s, p0, ray + 1.0, permis=False)
            if m is None or m[0] is not t:
                continue
            if t.permis(-s):                                        # la rue débouche ici : sens interdit pour qui voudrait entrer
                if any(v[0].permis(-v[1]) and v[0].nat != 4 for v in autres) or any(v[0].nat == 4 for v in autres):
                    for cote in (0, 1) if t.nat == 3 else (0,):
                        n += bool(L.ajoute(t.point(m[2]), t.cap(m[2], s), [["B1"]], 0 if t.urb else 1, cote=cote, ecart_mini=8, famille=f"B1{cote}"))
            elif t.nat == 0 and t.urb and t.L > 40 and any(v[0].permis(-v[1]) for v in autres):
                L.ajoute(t.point(m[2]), t.cap(m[2], s), [["C12"]], 0, ecart_mini=30)
    return n


# ---------------------------------------------------------------- tracé : virages et pentes

def routes_numerotees(R):
    """Lignes continues d'un même numéro, hors autoroutes et anneaux : [(numéro, [(tronçon, sens)])]."""
    vus, res = set(), []
    for t in R.T:
        if t.id in vus or not t.classee or t.nat not in (0, 1):
            continue
        file = [(t, 1)]
        vus.add(t.id)
        for cote in (1, -1):
            c, s = t, cote
            while True:
                n = R.suite(c, s, permis=False)
                if n is None or n[0].id in vus or n[0].num != t.num or n[0].nat not in (0, 1):
                    break
                c, s = n
                vus.add(c.id)
                file = file + [(c, s)] if cote > 0 else [(c, -s)] + file
        res.append((t.num, file))
    return res


def profil(file, pas=5.0):
    """Points tous les 5 m d'une file de tronçons : position, altitude, tronçon."""
    P, q = [], []
    for k, (t, s) in enumerate(file):
        A = t.P if s > 0 else t.P[::-1]
        P.append(A if not k else A[1:])
        q.append(np.full(len(A) - bool(k), k))
    P, q = np.concatenate(P), np.concatenate(q)
    S = np.r_[0, np.cumsum(np.hypot(*np.diff(P[:, :2], axis=0).T))]
    u = np.arange(0, S[-1], pas)
    z = P[:, 2]
    ok = np.isfinite(z)
    z = np.interp(S, S[ok], z[ok]) if ok.sum() > 1 else np.zeros(len(S))
    return np.column_stack([np.interp(u, S, P[:, 0]), np.interp(u, S, P[:, 1]), np.interp(u, S, z)]), q[np.minimum(np.searchsorted(S, u), len(q) - 1)]


def virages(P):
    """Virages d'une ligne échantillonnée à 5 m : [(i début, i fin, angle, rayon)]. Angle positif = à gauche."""
    if len(P) < 12:
        return []
    Q = np.column_stack([ndi.gaussian_filter1d(P[:, k], 1.6, mode="nearest") for k in (0, 1)])
    a = np.unwrap(np.arctan2(*np.gradient(Q, axis=0).T[::-1]))
    kap = ndi.gaussian_filter1d(np.gradient(a) / 5.0, 1.2)
    res, i = [], 0
    fort = np.abs(kap) > 1 / 130
    while i < len(kap):
        if not fort[i]:
            i += 1
            continue
        j, sg = i, np.sign(kap[i])
        while j + 1 < len(kap) and fort[j + 1] and np.sign(kap[j + 1]) == sg:
            j += 1
        dev = a[min(j + 1, len(a) - 1)] - a[max(i - 1, 0)]
        if abs(dev) > 0.6:
            res.append((i, j, float(dev), float(1 / np.abs(kap[i:j + 1]).max())))
        i = j + 1
    return res


def trace(R, L):
    """Virages dangereux (A1a à A1d), chevrons J4 dans les plus serrés, descentes (A16)."""
    n = [0, 0, 0]
    for num, file in routes_numerotees(R):
        if sum(t.L for t, _ in file) < 300:
            continue
        P, q = profil(file)
        urb = np.array([file[k][0].urb for k in q])
        imp = np.array([file[k][0].imp for k in q])
        V = [v for v in virages(P) if not urb[(v[0] + v[1]) // 2] and v[3] < 75 and abs(v[2]) > 0.75]
        for sens in (1, -1):
            if any(not t.permis(s * sens) for t, s in file) and sum(t.L for t, s in file if not t.permis(s * sens)) > 0.5 * sum(t.L for t, _ in file):
                continue
            _un_sens(L, P, urb, imp, V, sens, n)
        n[2] += _descentes(L, P, urb, imp)
    return n


def _un_sens(L, P, urb, imp, V, sens, n):
    W = V if sens > 0 else [(v[1], v[0], -v[2], v[3]) for v in reversed(V)]
    cap = lambda i: math.atan2(*(P[min(max(i + sens, 0), len(P) - 1), 1::-1] - P[min(max(i - sens, 0), len(P) - 1), 1::-1]))
    dernier = None                                                  # fin du dernier virage annoncé
    for k, (i0, i1, dev, ray) in enumerate(W):
        droit = 5 * abs(i0 - dernier) if dernier is not None else 1e9
        if ray < 32 and abs(dev) > 1.15 and imp[i0] <= 4:           # épingle ou virage très serré : chevrons à l'extérieur
            m = i0 + sens * max(2, int(0.45 * abs(i1 - i0)))
            c = cap(i0 - 2 * sens)
            n[1] += L.ajoute(P[m, :2], c, [["J4", "d" if dev < 0 else "g"]], 1, cote=1 if dev < 0 else 0, ecart_mini=30)
        dernier = i1
        if droit < 170 or ray > 60:
            continue
        ip = i0 - sens * 22                                         # 110 m avant
        if not 0 <= ip < len(P) or urb[ip]:
            continue
        suivants = [w for w in W[k + 1:k + 5] if 5 * abs(w[0] - i1) < 220]
        if suivants and np.sign(suivants[0][2]) != np.sign(dev):
            pl = [["A1c" if dev < 0 else "A1d"]]
            fin, m = i1, k
            while m + 1 < len(W) and 5 * abs(W[m + 1][0] - fin) < 250:
                m += 1
                fin = W[m][1]
            d = 5 * abs(fin - i0)
            if d > 900:
                pl.append(["M2", f"{round(d / 500) / 2:g} km".replace(".", ",")])
        else:
            pl = [["A1a" if dev < 0 else "A1b"]]
        n[0] += L.ajoute(P[ip, :2], cap(ip), pl, 1, ecart_mini=350, famille="A1")


def _descentes(L, P, urb, imp):
    """A16 en haut des descentes de plus de 8 % sur 350 m."""
    z = ndi.gaussian_filter1d(P[:, 2], 8, mode="nearest")
    n = 0
    for sens in (1, -1):
        Z = z[::sens]
        k = 70
        if len(Z) <= k + 10:
            continue
        p = (Z[:-k] - Z[k:]) / (5.0 * k)                            # pente moyenne descendante sur 350 m
        i = 0
        while i < len(p):
            if p[i] < 0.08:
                i += 1
                continue
            j = i
            while j + 1 < len(p) and p[j + 1] > 0.065:
                j += 1
            r = i if sens > 0 else len(P) - 1 - i
            if not urb[r] and imp[r] <= 4 and 0 < r < len(P) - 1:
                u = (P[r + 1, :2] - P[r - 1, :2]) * sens
                pc = int(round(100 * p[i:j + 1].max()))
                pl = [["A16", f"{min(pc, 18)} %"]]
                if (j - i) * 5 > 1500:
                    pl.append(["M2", f"{round((j - i) * 5 / 1000 + 0.35)} km"])
                n += L.ajoute(P[r, :2], math.atan2(u[1], u[0]), pl, 1, ecart_mini=900)
            i = j + 40
    return n
