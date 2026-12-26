"""Relevé des bâtiments : emprises de la BD TOPO nettoyées, toits ajustés sur le laser, erreurs mesurées."""
import math
import numpy as np
import shapely
import shapely.ops
from scipy import ndimage as ndi
from shapely.geometry import Polygon
from shapely.strtree import STRtree
import batiments_formes as F
import roulable
import batiments_four
import batiments_ornements
import batiments_monuments as M
from batiments_styles import S

PORCHE = 3.0                                                   # hauteur de bâtiment (m) sous laquelle une rue ne passe pas dessous
LIBRE = 2.75                                                   # hauteur laissée sous un toit qui passe au-dessus d'une rue (m)
BORD = 60                                                      # on traite aussi les voisins à moins de 60 m du bloc : façades mitoyennes justes au bord
MONUMENTS = ("Eglise", "Chapelle", "Château", "Fort, blockhaus, casemate", "Tour, donjon", "Tour, donjon, moulin", "Monument", "Arène ou théâtre antique", "Arc de triomphe")


CRENELES = ("Tour, donjon", "Tour, donjon, moulin", "Château")


class Bati:
    """Un bâtiment. g : emprise nette (repère du bloc) ; p : attributs BD TOPO ; ang : direction des murs ; modeles : volumes ;
    pans : [(polygone, plan, volume)] ; sol : altitude du terrain à ses pieds ; err : erreur du toit (m)."""

    def __init__(self, g, p):
        self.g, self.p = g, p
        c = g.representative_point()
        self.x, self.y = c.x, c.y
        self.ang = F.direction(g)
        self.modeles, self.pans, self.err, self.err_brute, self.passages = [], [], None, None, []
        self.monument = p.get("nature") in MONUMENTS
        self.libre = False                                     # volumes de forme libre (voir batiments_monuments.py)

    def z_toit(self, P):
        """Altitude du toit modélisé aux points (n, 2) du repère du bloc (nan hors du bâtiment)."""
        z = np.full(len(P), np.nan)
        for q, pl, _ in self.pans:
            m = np.isnan(z)
            if not m.any():
                break
            d = np.flatnonzero(m)[shapely.contains_xy(q, P[m, 0], P[m, 1])]
            z[d] = P[d] @ pl[:2] + pl[2]
        return z


def nettoie(q):
    """Emprise nette : sommets presque alignés retirés (écart < 20 cm), lamelles retirées, petites cours gardées."""
    q = Polygon(np.asarray(q.exterior.coords)[:, :2], [np.asarray(h.coords)[:, :2] for h in q.interiors if Polygon(h).area > 4])
    if not q.is_valid:
        q = max(F.polygones(q.buffer(0), 0) or [Polygon()], key=lambda s: s.area)
    q = q.simplify(0.2)
    o = q.buffer(-0.25, join_style="mitre").buffer(0.25, join_style="mitre")
    if not o.is_empty and o.symmetric_difference(q).area > 0.4:
        o = max(F.polygones(o, 0) or [q], key=lambda s: s.area).simplify(0.05)
        if o.is_valid and o.area > 0.6 * q.area:
            q = o
    return q


def axes_bd(ctx):
    """Axes des chaussées de la BD TOPO (ligne, demi-largeur, niveau, nature : 5 pour un chemin)."""
    from shapely.geometry import LineString
    res = []
    for g, p in ctx.couche("troncon_de_route"):
        if p.get("nature") in ("Sentier", "Escalier", "Bac ou liaison maritime", "Piste cyclable") or p.get("etat_de_l_objet") != "En service":
            continue
        niv = str(p.get("position_par_rapport_au_sol") or "0")
        for ln in getattr(g, "geoms", [g]):
            res.append((LineString(np.asarray(ln.coords)[:, :2]), max(3.0, float(p.get("largeur_de_chaussee") or 3)) / 2, int(niv) if niv.lstrip("-").isdigit() else 0, 5 if p["nature"] in ("Chemin", "Route empierrée") else 0))
    return res


def axes_routes(ctx):
    """Axes des chaussées : routes déjà construites par le domaine Routes, sinon BD TOPO."""
    from shapely.geometry import LineString
    if getattr(ctx, "_axes", None) is None:
        res = []
        for r in ctx.meta.get("routes") or []:
            p = np.asarray(r["p"], float).reshape(-1, 3)[:, :2]
            if len(p) > 1:
                res.append((LineString(p), float(r["l"]) / 2, int(r.get("niv") or 0), int(r.get("n") or 0)))
        ctx._axes = res if ctx.meta.get("routes") else axes_bd(ctx)
    return ctx._axes


def degage(ctx, g, axes, arbre):
    """Aucun mur sur la chaussée. Le domaine Routes a déjà glissé et serré les rues entre les maisons (roulable.faufile) : ce qui se recouvre encore est
    soit un porche (la rue traverse le bâtiment : passage couvert, ouvert des deux côtés), soit une erreur de fichier (l'emprise est rognée).
    Renvoie ([emprises], [polygones des passages])."""
    E = roulable.surface(ctx, 0.2)
    if E.is_empty or not E.intersects(g):
        return [g], []
    c = g.intersection(E)
    if c.area < 0.1:
        return [g], []
    dedans = max((axes[k][0].intersection(g).length for k in arbre.query(g)), default=0.0)
    reste = [q for q in F.polygones(g.difference(E).buffer(-0.2, join_style="mitre").buffer(0.2, join_style="mitre"), 4)]
    porche = dedans > 2.5 and (len(reste) >= 2 or c.area > 0.5 * g.area or dedans > 0.7 * math.sqrt(g.area))
    if porche and c.area < 260:
        P = F.polygones(c, 1.0)
        h = [ctx.hobj(*q.representative_point().coords[0], 2) for q in P]
        if P and max(h) > PORCHE:                               # assez haut pour rouler dessous
            return [g], P
    out = []
    for q in reste:
        s = q.simplify(0.12)
        q = s if s.is_valid and s.geom_type == "Polygon" and not s.is_empty else q
        if q.area > (6 if len(reste) == 1 else 12):
            out.append(q)
    return out, []


def coupe(ctx, q, p):
    """Deux bâtiments accolés et différents, dessinés d'un seul trait dans la BD TOPO : la fiche « coupe » (deux points Lambert-93, styles/batiments.json) les sépare. À droite de la ligne, la fiche « <cleabs>b »."""
    c = S["particuliers"].get(p.get("cleabs"), {}).get("coupe")
    if not c:
        return [(q, p)]
    a, e = np.asarray(c, float) - [ctx.XO, ctx.YO]
    t, res = e - a, []
    for m in F.polygones(shapely.ops.split(q, shapely.LineString([a - t, e + t])), 6):
        m0 = m.representative_point()
        droite = t[0] * (m0.y - a[1]) - t[1] * (m0.x - a[0]) < 0
        res.append((m, dict(p, cleabs=p["cleabs"] + "b") if droite else p))
    return res


def emprises(ctx):
    res = []
    axes = axes_routes(ctx)
    arbre = STRtree([ln.buffer(d + 0.12) for ln, d, _, _ in axes])
    four = batiments_four.present(ctx)
    for g, p in ctx.couche("batiment"):
        if p.get("etat_de_l_objet") in ("Détruit", "En ruine", "En projet"):
            continue
        for q in getattr(g, "geoms", [g]):
            c = q.centroid
            if not (-BORD <= c.x < ctx.COTE + BORD and -BORD <= c.y < ctx.COTE + BORD):
                continue
            q = nettoie(q)
            if not q.is_valid or q.area < 6:
                continue
            for q, p1 in coupe(ctx, q, p):
                morceaux, pas = degage(ctx, q, axes, arbre)
                for q in morceaux:
                    if four:
                        q = batiments_four.recule(ctx, q, p1)
                    b = Bati(q, p1)
                    b.corridors = pas
                    res.append(b)
    return res


def etiquettes(ctx, L):
    """Numéro (à partir de 1) du bâtiment sous chaque pixel de 0,5 m, marge comprise."""
    from rasterio import features
    from rasterio.transform import from_origin
    if not L:
        return np.zeros(ctx.mns.shape, np.int32)
    return features.rasterize([(b.g, i + 1) for i, b in enumerate(L)], out_shape=ctx.mns.shape,
                              transform=from_origin(-ctx.MARGE, ctx.COTE + ctx.MARGE, 0.5, 0.5), fill=0, dtype="int32")


def points(ctx, sl, m):
    """Coordonnées locales des pixels vrais du masque m découpé dans la tranche sl."""
    r, c = np.nonzero(m)
    r, c = r + sl[0].start, c + sl[1].start
    return np.column_stack([(c + 0.5) * 0.5 - ctx.MARGE, ctx.COTE + ctx.MARGE - (r + 0.5) * 0.5]), r, c


def sans_mesure(ctx, b, impose=None):
    """Hauteur déduite des seuls attributs quand le laser ne voit rien (bâtiment plus récent que le relevé, ou trop petit). La forme reste à décider : voir batiments_preuves."""
    h = impose or float(b.p.get("hauteur") or 0) or S["hauteurs"].get(b.p.get("cleabs")) or (6.0 if b.g.area > 300 else 3.0)
    m = F.Modele("plat", [[0, 0, b.sol + max(2.3, min(h, 30))]], 0, 1)
    m.Q, m.ang = F.tourne_poly(b.g, b.ang), b.ang
    b.mesure = False
    return [m]


def erreur_moyenne(modeles):
    return math.sqrt(sum(m.err * m.n for m in modeles) / max(1, sum(m.n for m in modeles)))


def plus_recent(b, h):
    """Immeuble vu par l'IGN après le passage du laser, qui n'a relevé que le terrain ou la maison d'avant (hauteur h) : on prend la hauteur de la BD TOPO."""
    vu, connue = str(b.p.get("date_de_confirmation") or b.p.get("date_d_apparition") or "")[:4], float(b.p.get("hauteur") or 0)
    return b.g.area > 60 and vu >= "2020" and connue > 1.8 * h and connue - h > 3


def ajuste(ctx, b, sl, lab, i, net):
    """Trouve les volumes et les pans du bâtiment b. net : surface laser adoucie, bords retirés."""
    b.mesure = True
    b.sol = float(np.median(ctx.zsol(np.asarray(b.g.exterior.coords)[:, :2])))
    F.regle(b.monument, b.sol > 900)
    m = lab[sl] == i
    v = m & net["dedans"][sl]
    if v.sum() < 12:
        v = m
    P, r, c = points(ctx, sl, v)
    impose = S["particuliers"].get(b.p.get("cleabs"), {}).get("hauteur")
    if len(P) < 5 or impose:
        b.modeles = sans_mesure(ctx, b, impose)
    else:
        z = net["z"][r, c].astype(float)
        h = float(np.median(z)) - b.sol
        if h < 1.2 or (h < 1.9 and b.g.area > 60) or plus_recent(b, h):
            b.modeles = sans_mesure(ctx, b)
        else:
            z = np.maximum(z, b.sol + 1.2)
            peu = S["particuliers"].get(b.p.get("cleabs"), {}).get("volumes")      # fiche : nombre de volumes vu sur photo
            b.modeles = F.decoupe(P, z, b.g, peu or int(min(max(24, b.g.area / 150), 1 + b.g.area / 35)))
            e = erreur_moyenne(b.modeles)
            if b.monument or (e > 0.3 and b.g.area > 200 and not peu):       # monument ou bâtiment biscornu : volumes de forme libre s'ils collent mieux
                libres = M.volumes(ctx, b, sl, m, np.maximum(net["z"][sl], b.sol + 1.2))
                if libres and (b.monument or erreur_moyenne(libres) < 0.8 * e):
                    b.modeles, b.libre = libres, True
            if b.p.get("nature") in CRENELES:
                terrasses(b)
            assagit(b)
            redresse(b)
            batiments_ornements.ecrete(ctx, b, F.tourne_poly)
            for q in b.modeles:                                  # garde-fou : pas de pan sous le terrain ni de pointe absurde
                if q.genre == "plat":
                    q.plans[0, 2] = max(q.plans[0, 2], b.sol + 2.0)
    forme(ctx, b)


def forme(ctx, b):
    """À appeler dès qu'un volume a changé de hauteur ou de forme : passages couverts dégagés, pans du toit posés, mesures refaites."""
    hausse(ctx, b)
    pose_pans(b)
    resume(ctx, b)


def _sommets(g):
    """Sommets d'une emprise, un tous les 2 m au plus."""
    return np.concatenate([np.zeros((0, 2))] + [np.asarray(shapely.segmentize(p, 2.0).exterior.coords)[:, :2] for p in shapely.get_parts(g) if p.geom_type == "Polygon" and p.area > 0.05])


def _rue_haute(ctx, c):
    """Altitude du point le plus haut de la rue dans un passage couvert : son plafond est plat, il se compte de là."""
    return float(roulable.altitude(ctx, np.asarray(shapely.segmentize(c, 2.0).exterior.coords)[:, :2]).max())


def hausse(ctx, b):
    """Au-dessus d'un passage couvert, un volume lu au ras de la rue (le laser a vu la chaussée au bord du porche, ou la BD TOPO ne donne que la hauteur d'une annexe) barrerait la voie : il monte au plafond."""
    for c in b.corridors:
        haut = _rue_haute(ctx, c)
        for q in b.modeles:
            P = _sommets(F.tourne_poly(q.Q, -q.ang).intersection(c))
            if not len(P):
                continue
            toit = float(q.aretes[0]) if q.genre == "squelette" else float(q.z(F.tourne(P, q.ang)).min())
            if toit < haut + LIBRE:
                q.plans = q.plans + np.array([0.0, 0.0, haut + 4.8 - toit])
                if q.genre == "squelette":
                    q.aretes = (haut + 4.8, *q.aretes[1:])


def terrasses(b):
    """Château ou tour : un pan presque horizontal est une terrasse, qui recevra ses créneaux."""
    for m in b.modeles:
        if m.genre == "pan" and math.hypot(*m.plans[0][:2]) < 0.16:
            (pa, pb, pc), c = m.plans[0], m.Q.centroid
            m.genre, m.plans = "plat", np.array([[0.0, 0.0, float(pa * c.x + pb * c.y + pc)]])


def assagit(b):
    """Le laser d'une petite construction accrochée à une façade voit souvent le toit du voisin : pente ou hauteur absurdes, on ne garde que la hauteur (forme : batiments_preuves)."""
    if b.monument or b.g.area > 70:
        return
    pente = max(float(np.hypot(p[0], p[1])) for m in b.modeles for p in m.plans)
    c = np.asarray(b.g.exterior.coords)[:-1, :2]
    pose_pans(b)
    z = b.z_toit(c + (np.array([b.x, b.y]) - c) * 0.05)
    h = float(np.nanmedian(z)) - b.sol if np.isfinite(z).any() else 3.0
    leger = bool(b.p.get("construction_legere"))
    connue = float(b.p.get("hauteur") or 0)
    if pente < 1.1 and not (leger and h > 3.8 and h > connue + 1.0):
        return
    m = F.Modele("plat", [[0, 0, b.sol + float(np.clip(connue or h, 2.4, 3.2 if leger else 30))]], 0, 1)
    m.Q, m.ang = F.tourne_poly(b.g, b.ang), b.ang
    b.modeles = [m]


def redresse(b):
    """Maison ou hangar : un toit très raide, ou un pan qui plonge jusqu'au sol, est adouci autour de sa hauteur moyenne (sinon des tuiles couvrent la façade)."""
    if b.monument:
        return
    for m in b.modeles:
        if m.genre == "plat":
            continue
        droit = m.genre == "squelette"
        pente = m.aretes[1] if droit else float(np.hypot(m.plans[:, 0], m.plans[:, 1]).max())
        c = np.asarray(m.Q.exterior.coords)[:-1, :2]
        bas = m.aretes[0] if droit else float(m.z(c).min())
        seul = m.genre == "pan"
        chalet = b.sol > 900 and m.genre == "deux"               # en montagne, deux grands pans qui descendent très bas existent
        if not (pente > (F.RAIDE if seul else F.FLANCS) or (not chalet and bas < b.sol + 1.8 and pente > 0.55)):
            continue
        k = (0.32 if seul else 0.6) / pente
        x0, y0, x1, y1 = m.Q.bounds
        g = np.stack(np.meshgrid(np.linspace(x0, x1, 12), np.linspace(y0, y1, 12)), -1).reshape(-1, 2)
        g = g[shapely.contains_xy(m.Q, g[:, 0], g[:, 1])]
        if not len(g):
            g = c
        zm = float(np.mean(m.aretes[0] + m.aretes[1] * shapely.distance(m.Q.exterior, shapely.points(g)) if droit else m.z(g)))
        zm = max(zm, b.sol + 2.4)
        if droit:
            m.aretes = (zm + k * (m.aretes[0] - zm), k * m.aretes[1])
            m.plans = np.array([[0.0, 0.0, m.aretes[0]]])
        else:
            m.plans = m.plans * k + np.array([0.0, 0.0, (1 - k) * zm])


def resume(ctx, b):
    """Mesures utiles à la suite : toit plat ou non, hauteur d'égout, passages couverts praticables."""
    a = sum(m.Q.area for m in b.modeles) or 1
    b.plat = sum(m.Q.area for m in b.modeles if m.genre == "plat") / a > 0.6
    c = np.asarray(b.g.exterior.segmentize(2.0).coords)[:, :2]
    z = b.z_toit(c + (np.array([b.x, b.y]) - c) * 0.03)
    z = z[np.isfinite(z)]
    b.egout = float(np.median(z)) if len(z) else b.sol + 3
    if not b.plat and len(z):
        b.egout = float(np.percentile(z, 30))
    b.h = b.egout - b.sol
    b.passages = []
    for q in b.corridors:                                        # assez haut pour une voiture : hausse() y a veillé
        zr = _rue_haute(ctx, q)
        Z = [float((P @ pl[:2] + pl[2]).min()) for P, pl in ((_sommets(p.buffer(0).intersection(q)), pl) for p, pl, _ in b.pans) if len(P)]
        b.passages.append(dict(poly=q, z=zr + max(2.4, min(4.4, min(Z, default=b.egout) - zr - 1.0))))      # sous le plus bas des toits qui le couvrent


def mitoyennete(ctx, L, lab):
    """Part du périmètre collée à un voisin, et numéro de chaque bâtiment dans la grille."""
    for i, b in enumerate(L):
        b.num = i + 1
        c, t, n, l = F.aretes(b.g)
        k = np.maximum(1, (l / 1.0).astype(int))
        P = np.concatenate([c[j] + t[j] * ((np.arange(k[j]) + 0.5) * l[j] / k[j])[:, None] - n[j] * 0.5 for j in range(len(c))])
        r = np.clip(((ctx.COTE + ctx.MARGE - P[:, 1]) * 2).astype(int), 0, lab.shape[0] - 1)
        q = np.clip(((P[:, 0] + ctx.MARGE) * 2).astype(int), 0, lab.shape[1] - 1)
        v = lab[r, q]
        b.mitoyen = float(((v > 0) & (v != i + 1)).mean())


def processus():
    import os
    return int(os.environ.get("BATI_PROCESSUS", 0)) or min(4, os.cpu_count() or 1)


def pose_pans(b):
    """Pans du toit dans le repère du bloc, ailes prolongées jusqu'au corps principal. Une noue impossible à couper ne coûte que la noue, jamais le toit."""
    try:
        aj = F.noues(b.modeles) if len(b.modeles) > 1 else []
        b.pans = _pans(b, aj)
    except shapely.errors.GEOSException:
        aj = []
        b.pans = _pans(b, aj)
    b.noues = aj


def _pans(b, aj):
    pans = []
    for j, m in enumerate(b.modeles):
        P = F.pans(m)
        plus = [(w, pa, i) for i, k, w, pa in aj if k == j]
        for w, _, _ in plus:
            P = [(v, pl) for q, pl in P for q2 in F.polygones(q.difference(w), 0.05) for v in F.valides(q2)]
        pans += [(q, pl, j) for q, pl in P] + [(w, pa, i) for w, pa, i in plus]
    return pans


def surface_laser(ctx, lab):
    """Surface adoucie (médiane 3 x 3, qui ôte cheminées fines et antennes) et pixels à l'intérieur des bâtiments."""
    d = lab > 0
    for ax in (0, 1):
        for s in (1, -1):
            d &= np.roll(lab, s, ax) == lab
    return dict(z=ndi.median_filter(ctx.mns, 3), dedans=d)


def _travail(a):
    """Un paquet de bâtiments, dans un processus fils."""
    global _G
    ctx, L, lab, obj, net = _G
    res = []
    for i in range(*a):
        b = L[i]
        try:
            if obj[i] is None:
                raise ValueError("emprise vide")
            for pas in (0, 0.05, 0.2, 0.4):                       # deux arêtes presque confondues : la même emprise, sur une grille de plus en plus large
                try:
                    if pas:
                        b.g = max(F.polygones(shapely.set_precision(b.g, pas), 1), key=lambda q: q.area)
                    ajuste(ctx, b, obj[i], lab, i + 1, net)
                    break
                except shapely.errors.GEOSException:
                    if pas == 0.4:
                        raise
        except Exception as e:                                   # un cas tordu ne doit pas priver le bloc de ses bâtiments
            b.sol = float(np.median(ctx.zsol(np.asarray(b.g.exterior.coords)[:, :2])))
            b.modeles = sans_mesure(ctx, b)
            forme(ctx, b)
            b.souci = repr(e)
        res.append(b)
    return res


def releve(ctx):
    """Tous les bâtiments du bloc et de sa bordure, avec leurs toits."""
    global _G
    L = emprises(ctx)
    lab = etiquettes(ctx, L)
    obj = ndi.find_objects(lab, max_label=len(L))
    _G = (ctx, L, lab, obj, surface_laser(ctx, lab))
    n = processus()
    paquets = [(k, min(k + 60, len(L))) for k in range(0, len(L), 60)]
    if n > 1 and len(L) > 150:
        import multiprocessing as mp
        with mp.get_context("fork").Pool(n) as p:
            L = [b for r in p.imap(_travail, paquets) for b in r]
    else:
        L = [b for a in paquets for b in _travail(a)]
    _G = None
    return L, lab


def grille_toits(ctx, L, lab):
    """Altitude du toit modélisé sur la grille de 0,5 m (nan ailleurs)."""
    from rasterio import features
    from rasterio.transform import from_origin
    tr = from_origin(-ctx.MARGE, ctx.COTE + ctx.MARGE, 0.5, 0.5)
    pans = [(q, pl) for b in L for q, pl, _ in b.pans]
    if not pans:
        return np.full(ctx.mns.shape, np.nan, np.float32)
    n = features.rasterize([(q, i + 1) for i, (q, _) in enumerate(pans)], out_shape=ctx.mns.shape, transform=tr, fill=0, dtype="int32")
    n[lab == 0] = 0
    A = np.vstack([[np.nan] * 3] + [pl for _, pl in pans])
    r, c = np.nonzero(n)
    Z = np.full(n.shape, np.nan, np.float32)
    a = A[n[r, c]]
    Z[r, c] = a[:, 0] * ((c + 0.5) * 0.5 - ctx.MARGE) + a[:, 1] * (ctx.COTE + ctx.MARGE - (r + 0.5) * 0.5) + a[:, 2]
    return Z


def mesure_erreurs(ctx, L, lab, Z):
    """Erreur de chaque toit face au laser : b.err (écarts écrêtés à 0,7 m, bords exclus) et b.err_brute (sans écrêtage)."""
    d = surface_laser(ctx, lab)["dedans"] & np.isfinite(Z)
    r = np.where(d, ctx.mns - np.nan_to_num(Z), 0)
    ix = np.arange(1, len(L) + 1)
    n = np.maximum(ndi.sum(d, lab, ix), 1)
    e = np.sqrt(ndi.sum(np.minimum(r * r, F.ECRETE ** 2), lab, ix) / n)
    eb = np.sqrt(ndi.sum(r * r, lab, ix) / n)
    for b, x, y, k in zip(L, e, eb, n):
        b.err, b.err_brute, b.pixels = float(x), float(y), int(k)


def bilan(ctx, L):
    """Distribution des erreurs, pour le journal."""
    B = [b for b in L if b.mesure and b.pixels >= 12 and ctx.dedans(b.x, b.y)]
    if not B:
        return {}
    e, a = np.array([b.err for b in B]), np.array([b.g.area for b in B])
    q = lambda v: [round(float(t), 2) for t in np.percentile(v, [10, 25, 50, 75, 90, 95])]
    genres = {}
    for b in B:
        for m in b.modeles:
            genres[m.genre] = genres.get(m.genre, 0) + 1
    return dict(n=len(B), erreur=q(e), grands=q(e[a > 60]) if (a > 60).any() else None, sous_25cm=round(float((e < 0.25).mean()), 3), sous_40cm=round(float((e < 0.4).mean()), 3), genres=genres,
                volumes=round(float(np.mean([len(b.modeles) for b in B])), 2), sans_mesure=sum(not b.mesure for b in L), soucis=sum(hasattr(b, "souci") for b in L))
