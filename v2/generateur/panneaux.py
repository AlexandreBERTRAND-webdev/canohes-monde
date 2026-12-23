"""Panneaux du bloc : supports calculés par signalisation.py calés au bord réel des chaussées, plaques de rue, balises de virage, délinéateurs.

Export : ctx.meta["panneaux"] = {
  "s": [[x, y, z, cap de la face, hauteur du bas, gamme, [[code, ...], ...], {options}], ...]  supports et leurs plaques, de haut en bas ;
  "rues": [[x, y, z, cap de la face, nom, 1 = au mur / 0 = sur poteau], ...] ;
  "j1": [x, y, z, cap, ...] balises de virage ; "j6": [x, y, z, cap, ...] délinéateurs }  (repère du bloc)."""
import gzip, json, math, os
import numpy as np
from panneaux_pose import Bords

ICI = os.path.dirname(os.path.abspath(__file__))
# ordre de pose : ce qui compte le plus choisit sa place en premier
RANG = {"DS": 0, "D42": 1, "D43": 1, "D21": 1, "EB10": 2, "EB20": 2, "AB3a": 3, "AB4": 3, "B1": 4, "D61": 5, "B14": 5, "C20a": 6, "J4": 5, "E31": 3}
_TOUS = None


def _supports(ctx):
    global _TOUS
    if _TOUS is None:
        with gzip.open(os.path.join(ICI, "donnees66", "signalisation.json.gz")) as f:
            _TOUS = json.loads(f.read())
    res = [v for v in _TOUS if ctx.dedans(v[0] - ctx.XO, v[1] - ctx.YO)]
    return sorted(res, key=lambda v: (RANG.get(v[5][0][0], 8), v[0], v[1]))


def bords(ctx):
    if not hasattr(ctx, "bords"):
        ctx.bords = Bords(ctx)
    return ctx.bords


def _ecran(ctx):
    """Fonction qui dit si un panneau se voit à 24 m : aucun tronc ni houppier bas sur la ligne de vue du conducteur, et aucun grand panneau juste derrière qu'il cacherait."""
    a = ctx.meta.get("arbres") or {}
    if not a.get("n"):
        a = dict(x=[-1e6], y=[-1e6], l=[0])
    from scipy.spatial import cKDTree
    X = np.column_stack([a["x"], a["y"]]).astype(float) / 8
    rayon = np.minimum(np.asarray(a["l"], float) / 10 / 2, 4.0)
    arbre = cKDTree(X)

    def vu(x, y, cap):
        u, n = np.array([math.cos(cap), math.sin(cap)]), np.array([-math.sin(cap), math.cos(cap)])
        for gx, gy, c in ctx.bords.grands:                          # grands panneaux déjà posés, qui regardent le même conducteur
            d = np.array([gx - x, gy - y])
            if math.cos(c - cap) > 0.8 and 0 < d @ u < 26 and abs(d @ n) < 2.2:
                return False
        p, o = np.array([x, y]), np.array([x, y]) - u * 24 + n * 2.6        # l'oeil du conducteur, au milieu de sa voie
        for i in arbre.query_ball_point((p + o) / 2, 17):
            v = X[i] - p
            t = float(np.clip(v @ (o - p) / ((o - p) @ (o - p)), 0, 1))
            if math.hypot(*(v - (o - p) * t)) < min(0.35 * rayon[i] + 0.25, 1.3) and v @ (o - p) > -1:
                return False
        return True
    return vu


def construire(ctx):
    B = bords(ctx)
    B.grands, B.vu = [], _ecran(ctx)
    S, rates = [], 0
    for v in _supports(ctx):
        q = pose(ctx, B, v)
        if q:
            S.append(q)
        else:
            rates += 1
    rues = plaques_de_rue(ctx, B)
    j1, j6 = balises(ctx, B)
    ctx.meta["panneaux"] = dict(s=S, rues=rues, j1=np.array(j1, "<f4"), j6=np.array(j6, "<f4"))
    mal = sum(B.sur_enrobe(s[0], s[1]) for s in S)
    ctx.journal(f"panneaux : {len(S)} supports ({rates} sans place, {mal} sur la chaussée), {len(rues)} plaques de rue, {len(j1) // 4} balises, {len(j6) // 4} délinéateurs")


def pose(ctx, B, v):
    """Un support : place libre, hauteur, orientation. None s'il n'y a pas de place."""
    x, y, cap, cote, gamme, plaques = v[0] - ctx.XO, v[1] - ctx.YO, *v[2:]
    code = plaques[0][0]
    if code == "A19":
        if not _versant(ctx, x, y, cap):
            return None
        plaques = [["A19"]]
    grand = code in ("D21", "D42", "D43", "D61", "DS", "EB10", "EB20", "H", "E36")
    if cote == 2:
        p = _ilot(ctx, B, x, y, cap)
        if p is None:
            return None
        px, py, z, c, urb = *p, cap, gamme == 0
        opt = {}
    else:
        ec = (1.7, 2.3, 1.3, 3.0, 0.9) if grand and gamme else (1.3, 1.7, 1.0, 2.2, 0.7) if gamme else (0.45, 0.6, 0.35, 0.85, 1.2, 1.6)      # en ville, près de la bordure : le trottoir reste libre
        gl = (0, -4, -8, 4, -14, 8, 16) if code not in ("AB3a", "AB4", "B1", "C20a", "C12") else (0, -1.5, 1.5, -3, -5, -7, -9)
        q = B.au_bord(x, y, cap, cote, ec, gl, voisin=1.6 if grand else 1.0, vu=B.vu)
        if q is None:
            return None
        px, py, z, c, urb, i, s = q
        if code == "E31" and (urb or gamme == 0):                   # dans une agglomération, le nom du quartier n'est pas annoncé
            return None
        opt = dict(l=round(B.R[i]["l"], 1)) if code == "DS" else {}
        if code == "PR":                                            # borne : au ras de l'herbe, face à la route
            z = ctx.z1(px, py)
            c = c + (math.pi / 2 if cote == 0 else -math.pi / 2)
    B.occupe(px, py)
    if grand:
        B.grands.append((px, py, c))
    sol = ctx.z1(px, py)
    bas = 0.0 if code == "PR" else 2.2 if urb and not grand else 1.6 if grand and gamme <= 1 else 1.05 if gamme == 1 else 1.5
    z0 = max(sol, z - 0.6)
    return [round(px, 2), round(py, 2), round(min(z0, z + 1.2), 2), round(_tour(c + math.pi), 3), round(bas + max(0.0, z - z0), 2), gamme, plaques] + ([opt] if opt else [])


def _tour(a):
    return math.atan2(math.sin(a), math.cos(a))


def _versant(ctx, x, y, cap):
    """Vrai si un talus raide domine la route (chutes de pierres)."""
    n = np.array([math.sin(cap), -math.cos(cap)])
    P = np.array([[x, y] + n * d * s for s in (1, -1) for d in (4, 14)])
    z = ctx.zsol(P)
    return max((z[1] - z[0]) / 10, (z[3] - z[2]) / 10) > 0.75


def _ilot(ctx, B, x, y, cap):
    """Support hors du bord droit (îlot de giratoire, fond de carrefour) : place libre la plus proche du point visé."""
    n = np.array([math.sin(cap), -math.cos(cap)])
    t = np.array([math.cos(cap), math.sin(cap)])
    for d, e in ((0, 0), (1.2, 0), (0, 1.2), (0, -1.2), (2.5, 0), (2, 1.5), (0, 2.5), (4, 0), (4, 2), (2, 4), (6, 0), (6, 3), (0, 5), (-2, 2)):
        p = np.array([x, y]) + t * d + n * e
        if B.libre(p[0], p[1], marge=0.5, voisin=1.6):
            q = B.route(p[0], p[1], r=14)
            return float(p[0]), float(p[1]), B.zroute(q[0], q[1]) if q else ctx.z1(*p)
    return None


# ---------------------------------------------------------------- plaques de rue

def plaques_de_rue(ctx, B):
    """Plaques bleues au premier mur de chaque rue, à chaque carrefour ; sur un petit poteau s'il n'y a pas de mur."""
    bouts = {}
    for i, r in enumerate(B.R):
        if r["n"] in (0, 1) and r["niv"] == 0:
            for cle, fin in ((r["a"], False), (r["b"], True)):
                p = B.P[i][-1 if fin else 0]
                if abs(p[0] + ctx.XO - float(cle.split(",")[0])) < 12 and abs(p[1] + ctx.YO - float(cle.split(",")[1])) < 12:
                    bouts.setdefault(cle, []).append((i, fin))
    res, faits = [], {}
    for cle in sorted(bouts):
        q = bouts[cle]
        if len({B.R[i]["nom"] for i, _ in q}) < 2:
            continue
        for i, fin in q:
            r = B.R[i]
            nom = r["nom"].strip()
            if not nom or not r["urb"] or len(nom) < 4 or B.lignes[i].length < 14:
                continue
            x, y = B.P[i][-1 if fin else 0][:2]
            if any(math.hypot(x - a, y - b) < 70 for a, b in faits.get(nom, ())):
                continue
            p = _plaque(ctx, B, i, fin, nom)
            if p:
                faits.setdefault(nom, []).append((x, y))
                res.append(p)
    return res


def _plaque(ctx, B, i, fin, nom):
    ln, r = B.lignes[i], B.R[i]
    for d in (7, 10, 13, 17):
        if d > ln.length - 2:
            break
        s = ln.length - d if fin else d
        a, c = ln.interpolate(s), B.cap(i, s)
        for cote in (1, -1):
            n = np.array([math.sin(c), -math.cos(c)]) * cote
            m = B.mur(a.x, a.y, *n, portee=r["l"] / 2 + 6.5)
            if m and abs(m[1] @ n) > 0.8 and m[2] > 1.2:
                p = m[0] + m[1] * 0.05
                if ctx.dedans(*p):
                    return [round(float(p[0]), 2), round(float(p[1]), 2), round(max(ctx.z1(*(m[0] + m[1])), B.zroute(i, s)) + 2.55, 2), round(math.atan2(m[1][1], m[1][0]), 3), nom, 1]
    s = ln.length - 6 if fin else 6
    a, c = ln.interpolate(s), B.cap(i, s)
    q = B.au_bord(a.x, a.y, c, 0, (0.45, 0.7, 1.0), (0, 2, 4))
    if q:
        B.occupe(q[0], q[1])
        n = np.array([-math.sin(q[3]), math.cos(q[3])])
        return [round(q[0], 2), round(q[1], 2), round(q[2], 2), round(math.atan2(n[1], n[0]), 3), nom, 0]
    return None


# ---------------------------------------------------------------- balises

def balises(ctx, B):
    """J1 à l'extérieur des virages serrés, J6 au bord des grandes routes de campagne."""
    j1, j6 = [], []
    for i, r in enumerate(B.R):
        if r["urb"] or r["niv"] != 0 or r["imp"] > 4 or r["n"] > 2 or B.lignes[i].length < 25:
            continue
        P = B.P[i]
        ln = B.lignes[i]
        u = np.arange(4.0, ln.length - 3, 4.0)
        if len(u) < 4:
            continue
        Q = np.array([ln.interpolate(s).coords[0] for s in u])
        a = np.unwrap(np.arctan2(*np.gradient(Q, axis=0).T[::-1]))
        k = np.convolve(np.gradient(a) / 4.0, np.ones(3) / 3, mode="same")
        prochain = 0.0
        for s, kap, cap, p in zip(u, k, a, Q):
            if s < prochain:
                continue
            serre = abs(kap) > 1 / 130
            if serre:
                cote, pas = (1 if kap > 0 else -1), float(np.clip(0.22 / abs(kap), 5, 18))
            elif r["imp"] <= 2:
                cote, pas = 1, 50.0
            else:
                continue
            n = np.array([math.sin(cap), -math.cos(cap)]) * cote    # à droite pour un virage à gauche : l'extérieur
            q = p + n * (r["l"] / 2 + (1.35 if serre else 1.0))
            if B.libre(q[0], q[1], voisin=1.5):
                (j1 if serre else j6).extend([q[0], q[1], ctx.z1(*q), _tour(cap + math.pi)])
                prochain = s + pas
                if not serre and not r["s"]:
                    q = p - n * (r["l"] / 2 + 1.0)
                    if B.libre(q[0], q[1], voisin=1.5):
                        j6.extend([q[0], q[1], ctx.z1(*q), _tour(cap)])
    return j1, j6
