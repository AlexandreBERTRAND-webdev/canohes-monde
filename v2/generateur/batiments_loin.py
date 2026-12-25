"""Niveaux de détail des bâtiments : volumes simplifiés pour voir loin, et rangement des triangles par lots de 125 m.

Dans chaque tuile de 500 m, les triangles de la couche `murs` sont rangés lot par lot (4 x 4 lots, du sud-ouest au nord-est, rangée par rangée),
et dans chaque lot en trois paquets : 0 toujours affiché (monuments, grands bâtiments), 1 de près (vrai volume), 2 de loin (boîte avec façade).
La couche `details` n'a qu'un paquet par lot. Les nombres de triangles sont dans ctx.meta["bati"]["lots"] = { "i_j": { murs: [48 nombres], details: [16 nombres] } } ;
ce qui vient après (coupoles, four solaire) s'affiche toujours. Le choix se fait dans src/rendu/batiments.js."""
import numpy as np
import shapely
import batiments_facades as FA
import batiments_formes as F
import batiments_ouvertures as OU
import batiments_styles as ST
import batiments_toits as TO
import roulable
from batiments_maille import Maille, T

LOT, TUILE = 125.0, 500.0
GRAND = 420.0                                                  # m2 : au-delà, le vrai volume se voit de loin
DEBORD = 0.3
JUSTE = 0.86                                                   # part du rectangle englobant au-dessus de laquelle une boîte tombe juste
PERCES = ("village", "ville", "maison", "immeuble", "public", "ecole")          # les autres sont des murs unis de loin


def toujours(b):
    return b.monument or b.g.area > GRAND or b.type in ("fort", "eglise", "serre") or bool(b.passages) or bool(getattr(b, "mags", None))


class Corps:
    """Un volume vu de loin. q : emprise ; h : altitude moyenne du toit ; genre : plat, pan, deux ou croupe ; pente ; sens : direction de la montée (None : le long du petit côté) ;
    m : son Modele ; pans : ses vrais pans, [(polygone, plan)]."""
    __slots__ = ("q", "h", "aire", "genre", "pente", "sens", "m", "pans")


def _corps(m, P):
    """Corps d'un seul volume d'après ses vrais pans P = [(polygone, plan)]."""
    c, a = Corps(), np.array([q.area for q, _ in P])
    c.aire, c.m, c.q, c.pans = float(a.sum()), m, shapely.union_all([q for q, _ in P]), P
    c.h = float(sum(q.area * float(TO.zp(pl, np.asarray(q.centroid.coords[0]))) for q, pl in P) / c.aire)
    s = np.array([np.hypot(pl[0], pl[1]) for _, pl in P])
    c.pente = float(a @ s / c.aire)
    c.genre = "croupe" if m.genre in ("croupe", "squelette") else m.genre
    c.sens = None
    if c.genre in ("pan", "deux"):
        g = np.asarray(P[int(np.argmax(a * (s > 0.03)))][1][:2], float)
        c.sens = g / max(float(np.hypot(*g)), 1e-6)
        if c.pente < 0.06:
            c.genre = "plat"
        elif c.genre == "deux" and len(P) == 1:                 # l'autre pan a été mangé par le volume voisin
            c.genre = "pan"
    return c


def _semblables(c, d):
    """Deux morceaux d'un même toit : même forme, même faîtage, même hauteur, même couleur, et leur réunion tient encore dans un rectangle."""
    if c.genre != d.genre or c.genre == "croupe" or abs(c.h - d.h) > 0.7 or np.abs(np.asarray(c.m.col) - d.m.col).max() > 0.08:
        return False
    if c.genre != "plat" and (abs(c.pente - d.pente) > 0.12 or (abs(float(c.sens @ d.sens)) if c.genre == "deux" else float(c.sens @ d.sens)) < 0.97):
        return False
    u = shapely.union_all([c.q.buffer(0.05), d.q.buffer(0.05)])
    return u.geom_type == "Polygon" and u.area > JUSTE * u.minimum_rotated_rectangle.area


def corps(b, mini=22.0, part=0.12):
    """Volumes du bâtiment à dessiner de loin, du plus grand au plus petit. Un morceau de moins de `mini` m2 ou de `part` du bâtiment rejoint le corps qu'il touche, s'il est à peu près à sa hauteur."""
    vol = {}
    for q, pl, j in b.pans:
        vol.setdefault(j, []).append((q, pl))
    L = sorted((_corps(b.modeles[j], P) for j, P in vol.items() if sum(q.area for q, _ in P) > 0.5), key=lambda c: -c.aire)
    res = []
    for c in L:
        petit = c.aire < max(mini, part * b.g.area)
        hote = None
        for d in res:
            if c.q.distance(d.q) < 0.1 and (petit and abs(c.h - d.h) < 2.5 or _semblables(c, d)):
                hote = d
                break
        if hote is None:
            res.append(c)
            continue
        hote.q = shapely.union_all([hote.q.buffer(0.03, join_style="mitre"), c.q.buffer(0.03, join_style="mitre")]).buffer(-0.03, join_style="mitre")
        if not petit:
            hote.h = (hote.h * hote.aire + c.h * c.aire) / (hote.aire + c.aire)
        hote.aire, hote.pans = hote.q.area, hote.pans + c.pans
    if len(res) == 1:
        res[0].q = b.g
    return res


def rectangle(q, sens=None):
    """Rectangle orienté de même surface que q : coins (sens trigonométrique), longueur a du premier côté (le faîtage), largeur l, et « juste » si q est déjà presque ce rectangle.
    Sans `sens`, le premier côté est le plus long ; avec, c'est celui qui lui est perpendiculaire, et le toit monte du premier côté vers le troisième."""
    r = q.minimum_rotated_rectangle
    if r.geom_type != "Polygon":
        return None
    P = np.asarray(shapely.geometry.polygon.orient(r).exterior.coords)[:-1, :2]
    if sens is None:
        k = int(np.linalg.norm(P[1] - P[0]) < np.linalg.norm(P[2] - P[1]))
    else:
        k = int(np.argmax([float((P[(i + 3) % 4] - P[i]) @ sens) / max(np.linalg.norm(P[(i + 3) % 4] - P[i]), 1e-6) for i in range(4)]))
    P = np.roll(P, -k, 0)
    a, l = float(np.linalg.norm(P[1] - P[0])), float(np.linalg.norm(P[2] - P[1]))
    plein = q.area / max(r.area, 1e-6)
    k = 1.0 if plein >= JUSTE else plein ** 0.5
    c = P.mean(0) if k == 1.0 else np.asarray(q.centroid.coords[0])
    return c + (P - P.mean(0)) * k, a * k, l * k, plein >= JUSTE


def versants(c, a, l):
    """(altitude des égouts, altitude du faîtage) d'une boîte a x l de même altitude moyenne que le vrai toit."""
    if c.genre == "plat":
        return c.h, c.h
    if c.genre == "pan":
        d = min(c.pente * l / 2, 3.0)
        return c.h - d, c.h + d
    H = min(c.pente * min(l, a if c.genre == "croupe" else l) / 2, 6.0)
    bas = c.h - H * (0.5 - (min(a, l) / (6 * max(a, l)) if c.genre == "croupe" else 0.0))
    return bas, bas + H


def cote(b, A, t, n, L):
    """Ce que sont, vus de près, les murs de ce côté : (face ou None si presque tout est aveugle, matière, couleur). Même mur nu de loin que de près."""
    perce = nu = 0.0
    face, matiere = {}, {}
    for m, nw, lg, f, jour, mur, col in b.poses:
        d = (m[0] - A[0]) * n[0] + (m[1] - A[1]) * n[1]
        s = (m[0] - A[0]) * t[0] + (m[1] - A[1]) * t[1]
        if nw[0] * n[0] + nw[1] * n[1] > 0.75 and -0.5 * L - 4 < d < 3 and -1 < s < L + 1:
            if f == "aveugle" or jour:
                nu += lg
            else:
                perce += lg
                face[f] = face.get(f, 0) + lg
            q = matiere.setdefault(mur, [0, col])
            q[0] += lg
    mur, col = max(((v[0], k, v[1]) for k, v in matiere.items()), key=lambda q: q[0])[1:] if matiere else (b.mur, b.col)
    return ("rue" if "rue" in face else max(face, key=face.get)) if perce > 0.8 * nu and perce else None, mur, col


def boite(M, b, c, P, a, l, site, autres):
    """Boîte : quatre murs avec leurs travées de fenêtres, et le toit du volume (plat, un pan, deux pans ou croupes)."""
    ze, zf = versants(c, a, l)
    for i in range(4):
        A, E = P[i], P[(i + 1) % 4]
        L = float(np.hypot(*(E - A)))
        if L < 0.5:
            continue
        zm = zf if c.genre == "pan" and i == 2 else ze          # sommet du mur droit
        t = (E - A) / L
        n = np.array([t[1], -t[0]])
        X = A + t * (np.array([0.2, 0.5, 0.8]) * L)[:, None] + n * 1.0
        lab, zv = site.voisin(X)
        if ((lab > 0) & (lab != b.num) & (zv > zm - 0.8)).all() or any(d.h > zm - 0.8 and shapely.contains_xy(d.q, X[:, 0], X[:, 1]).all() for d in autres):
            continue                                            # mur mitoyen, caché par le voisin ou par un autre volume
        niv = max(1, min(b.niv, int(round((zm - b.z0) / 2.6))))   # une aile basse d'un immeuble n'a pas les étages de l'immeuble
        w = FA.Mur(A, t, n, L, [(0, zm), (L, zm)], 0, L)
        w.zb, w.sol, w.pente = b.zbas, (b.z0, b.z0), (b.z0, b.z0)
        nb, cw, marge = FA.travees(b, L)
        garde = b.mur, b.col, b.socle
        w.face, b.mur, b.col = cote(b, A, t, n, L)
        b.socle = b.socle and b.mur in ("enduit", "rustique")
        try:
            if w.face and b.gf in PERCES and 0 < nb <= 26 and zm - b.z0 > 2.0:
                FA.dresse(M, b, w, b.z0, (zm - b.z0) / niv, niv, OU.loin(b, w.face), nb, cw, marge, w.zb)
            else:
                FA.voile(M, b, w, w.zb)
            haut = L / 2 if c.genre == "deux" else L if i == 1 else 0.0
            if c.genre in ("pan", "deux") and i % 2 == 1:       # pignon
                f = lambda s, z: FA.uv_mur(s / FA.CEL, 5.9, 31, b.volets)
                M.tri("murs", [[w.p(0, ze), w.p(L, ze), w.p(haut, zf)]], [[f(0, ze), f(L, ze), f(haut, zf)]], b.col, T["AVEUGLE"] + 32 * ST.MUR[b.mur])
        finally:
            b.mur, b.col, b.socle = garde
    toit(M, c, P, a, l, ze, zf)


def toit(M, c, P, a, l, ze, zf):
    col, sty = c.m.col, T["TOIT"] + 32 * ST.TOIT[c.m.mat]
    u, v = (P[1] - P[0]) / max(a, 1e-6), (P[3] - P[0]) / max(l, 1e-6)
    q = lambda x, y, z: (*(P[0] + u * x + v * y), z)
    e = DEBORD if c.genre != "plat" else 0.0
    A, L = a + 2 * e, l + 2 * e
    if c.genre in ("plat", "pan"):
        M.quad("murs", q(-e, -e, ze), q(a + e, -e, ze), q(a + e, l + e, zf), q(-e, l + e, zf), (0, 0), (A, 0), (A, L), (0, L), col, sty)
        return
    zb, h = ze - e * 0.15, L / 2
    if c.genre == "deux":
        M.quad("murs", q(-e, -e, zb), q(a + e, -e, zb), q(a + e, l / 2, zf), q(-e, l / 2, zf), (0, 0), (A, 0), (A, h), (0, h), col, sty)
        M.quad("murs", q(a + e, l + e, zb), q(-e, l + e, zb), q(-e, l / 2, zf), q(a + e, l / 2, zf), (0, 0), (A, 0), (A, h), (0, h), col, sty)
        return
    k = min(l, a) / 2                                            # croupes : faîtage raccourci d'un demi-côté à chaque bout
    f0, f1 = q(k, l / 2, zf), q(a - k, l / 2, zf)
    M.quad("murs", q(-e, -e, zb), q(a + e, -e, zb), f1, f0, (0, 0), (A, 0), (A - k - e, h), (k + e, h), col, sty)
    M.quad("murs", q(a + e, l + e, zb), q(-e, l + e, zb), f0, f1, (0, 0), (A, 0), (A - k - e, h), (k + e, h), col, sty)
    for x, y, f in (((a + e, -e), (a + e, l + e), f1), ((-e, l + e), (-e, -e), f0)):
        M.tri("murs", [[q(*x, zb), q(*y, zb), f]], [[(0, 0), (L, 0), (h, k + e)]], col, sty)


def simplifie(b, site):
    """Triangles de la version lointaine d'un bâtiment, au format de Maille.rendu()."""
    M, C = Maille(), corps(b)
    for c in C:
        if c.aire >= 14:
            r = rectangle(c.q, c.sens)
            if r:
                r = roulable.recule(site.ctx, r)                # la boîte ne déborde pas sur la rue que la vraie maison laisse libre
                boite(M, b, c, *r[:3], site, [d for d in C if d is not c])
    return M.rendu().get("murs")


def range_lots(ctx, pieces):
    """Verse les triangles dans les couches, lot par lot. pieces : [(x, y, {couche: [(paquet, données)]})]. Renvoie les nombres de triangles."""
    bac = {}
    for x, y, d in pieces:
        i, j = (int(min(3, max(0, v // TUILE))) for v in (x, y))
        k = int(min(3, max(0, (x - i * TUILE) // LOT))) + 4 * int(min(3, max(0, (y - j * TUILE) // LOT)))
        for couche, paquets in d.items():
            for p, données in paquets:
                bac.setdefault((couche, i, j), {}).setdefault((k, p), []).append(données)
    lots = {}
    for (couche, i, j), g in sorted(bac.items()):
        np_ = 3 if couche == "murs" else 1
        n = [0] * (16 * np_)
        for (k, p), L in sorted(g.items()):
            P, uv, col, sty = (np.concatenate([a[c] for a in L]) for c in range(4))
            ctx.ajoute(couche, P, col=col, uv=uv, sty=sty, ancre=((i + 0.5) * TUILE, (j + 0.5) * TUILE))
            n[k * np_ + p] = len(P)
        lots.setdefault(f"{i}_{j}", {})[couche] = n
    return lots
