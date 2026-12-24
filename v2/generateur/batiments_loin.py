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
from batiments_maille import Maille, T

LOT, TUILE = 125.0, 500.0
GRAND = 420.0                                                  # m2 : au-delà, le vrai volume se voit de loin
DEBORD = 0.3
PERCES = ("village", "ville", "maison", "immeuble", "public", "ecole")          # les autres sont des murs unis de loin


def toujours(b):
    return b.monument or b.g.area > GRAND or b.type in ("fort", "eglise", "serre") or bool(b.passages)


def volumes(b):
    """Corps du bâtiment : [(polygone, altitude moyenne du toit)], les ailes de hauteurs très différentes restent distinctes."""
    vol = {}
    for q, pl, j in b.pans:
        v = vol.setdefault(j, [[], 0.0, 0.0])
        v[0].append(q)
        v[1] += q.area * float(TO.zp(pl, np.asarray(q.centroid.coords[0])))
        v[2] += q.area
    H = [(v[1] / v[2], shapely.union_all(v[0]), v[2]) for v in vol.values() if v[2] > 0]
    if not H:
        return []
    hm = sum(h * a for h, _, a in H) / sum(a for _, _, a in H)
    if len(H) == 1 or max(abs(h - hm) for h, _, a in H if a > 25 or a == H[0][2]) < 1.8:
        return [(b.g, hm)]
    return [(q, h) for h, g, _ in H for q in F.polygones(g, 12)]


def rectangle(q):
    """Rectangle orienté de même surface que q : coins (sens trigonométrique, premier côté le plus long), longueur, largeur."""
    r = q.minimum_rotated_rectangle
    if r.geom_type != "Polygon":
        return None
    P = np.asarray(shapely.geometry.polygon.orient(r).exterior.coords)[:-1, :2]
    a, l = np.linalg.norm(P[1] - P[0]), np.linalg.norm(P[2] - P[1])
    if a < l:
        P, a, l = np.roll(P, -1, 0), l, a
    k = min(1.0, (q.area / max(r.area, 1e-6)) ** 0.5)
    c = np.asarray(q.centroid.coords[0]) if k < 0.93 else P.mean(0)
    return c + (P - P.mean(0)) * k, a * k, l * k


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


def boite(M, b, P, a, l, zh, site):
    """Boîte : quatre murs avec leurs travées de fenêtres, toit à deux pans le long du grand côté (ou plat)."""
    deux = not b.plat and l < 20
    d = l * 0.075 if deux else 0.0
    ze, zf = zh - d, zh + d
    niv = max(1, min(b.niv, int(round((ze - b.z0) / 2.6))))       # une aile basse d'un immeuble n'a pas les étages de l'immeuble
    for i in range(4):
        A, E = P[i], P[(i + 1) % 4]
        L = float(np.hypot(*(E - A)))
        if L < 0.5:
            continue
        t = (E - A) / L
        n = np.array([t[1], -t[0]])
        lab, zv = site.voisin(A + t * (np.array([0.2, 0.5, 0.8]) * L)[:, None] + n * 1.0)
        if ((lab > 0) & (lab != b.num) & (zv > ze - 0.8)).all():
            continue                                            # mur mitoyen, caché par le voisin
        w = FA.Mur(A, t, n, L, [(0, ze), (L, ze)], 0, L)
        w.zb, w.sol, w.pente = b.zbas, (b.z0, b.z0), (b.z0, b.z0)
        nb, cw, marge = FA.travees(b, L)
        garde = b.mur, b.col, b.socle
        w.face, b.mur, b.col = cote(b, A, t, n, L)
        b.socle = b.socle and b.mur in ("enduit", "rustique")
        try:
            if w.face and b.gf in PERCES and 0 < nb <= 26 and ze - b.z0 > 2.0:
                FA.dresse(M, b, w, b.z0, (ze - b.z0) / niv, niv, OU.loin(b, w.face), nb, cw, marge, w.zb)
            else:
                FA.voile(M, b, w, w.zb)
            if deux and i % 2 == 1:                             # pignon
                f = lambda s, z: FA.uv_mur(s / FA.CEL, 5.9, 31, b.volets)
                M.tri("murs", [[w.p(0, ze), w.p(L, ze), w.p(L / 2, zf)]], [[f(0, ze), f(L, ze), f(L / 2, zf)]], b.col, T["AVEUGLE"] + 32 * ST.MUR[b.mur])
        finally:
            b.mur, b.col, b.socle = garde
    toit(M, b, P, a, l, ze, zf, deux)


def toit(M, b, P, a, l, ze, zf, deux):
    sty = T["TOIT"] + 32 * ST.TOIT[b.toit]
    u, v = (P[1] - P[0]) / max(a, 1e-6), (P[3] - P[0]) / max(l, 1e-6)
    q = lambda x, y, z: (*(P[0] + u * x + v * y), z)
    e = DEBORD if deux else 0.0
    zb = ze - e * 0.15
    if not deux:
        M.quad("murs", q(0, 0, ze), q(a, 0, ze), q(a, l, ze), q(0, l, ze), (0, 0), (a, 0), (a, l), (0, l), b.coltoit, sty)
        return
    h = l / 2 + e
    M.quad("murs", q(-e, -e, zb), q(a + e, -e, zb), q(a + e, l / 2, zf), q(-e, l / 2, zf), (0, 0), (a + 2 * e, 0), (a + 2 * e, h), (0, h), b.coltoit, sty)
    M.quad("murs", q(a + e, l + e, zb), q(-e, l + e, zb), q(-e, l / 2, zf), q(a + e, l / 2, zf), (0, 0), (a + 2 * e, 0), (a + 2 * e, h), (0, h), b.coltoit, sty)


def simplifie(b, site):
    """Triangles de la version lointaine d'un bâtiment, au format de Maille.rendu()."""
    M = Maille()
    for q, h in volumes(b):
        if q.area >= 14:
            r = rectangle(q)
            if r:
                boite(M, b, *r, h, site)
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
