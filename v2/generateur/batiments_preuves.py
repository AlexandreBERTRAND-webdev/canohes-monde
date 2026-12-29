"""Forme des toits d'après toutes les preuves. Un toit plat n'est plus le choix par défaut : il lui faut des preuves, comme à un toit en pente.

batiments_releve ajuste des volumes sur le laser. Là où il ne trouve pas de pente (lamelle, maison couverte après le vol, toit du voisin vu à la place), il laisse un volume
« plat » qui n'est qu'une absence de réponse. Ce module relit chacun de ces volumes et compare, en logarithme de vraisemblance (positif : en pente, négatif : plat) :
 1. le laser : part des fenêtres de 2,5 m vraiment horizontales, et plan soutenu par le plus de points ;
 2. la photo à 20 cm : sa couleur ressemble-t-elle aux toits en pente du quartier (tuiles en plaine, lauze ou ardoise en montagne) ou à une dalle, un gravier, une membrane ?
 3. les fichiers : couverture des fichiers fonciers, combles ou terrasse des diagnostics, année ;
 4. le quartier : part des toits en pente parmi les voisins mesurés.
Puis la géométrie : pente relue au laser si elle y est, sinon lamelle rendue au pan voisin, sinon pente du quartier. Un toit plat gardé dit s'il est prouvé (Modele.sur) :
seul un plat prouvé reçoit un parapet (batiments_toits).

Pose aussi sur chaque bâtiment et chaque volume ce que la photo en montre (lu : photo20.Lecture, et ses raccourcis coul et npx), ctx.blancs, l'écart de teinte de la photo du bloc lu sur le bitume
des routes, et ctx.expo, sa clarté en trop."""
import math, os
import numpy as np
import shapely
from scipy import ndimage as ndi
from scipy.spatial import cKDTree
from types import SimpleNamespace
import batiments_formes as F, batiments_releve as R
import photo20
from batiments_couverture import ARDOISES, terre_cuite
from batiments_styles import S, annee

INTOUCHABLES = ("Serre", "Château", "Fort, blockhaus, casemate", "Tour, donjon", "Tour, donjon, moulin", "Monument", "Arène ou théâtre antique", "Arc de triomphe", "Moulin à vent")
BITUME = np.array([0.0, 1.0])                                  # teinte (a*, b*) d'un enrobé usé, à laquelle on ramène la photo
ROUTE = 60                                                     # clarté d'un enrobé usé sur une photo bien exposée : au-delà, toute la photo est trop claire (toits de tuiles à 66 de clarté à Perpignan, route à 55 ; à 82 à Banyuls, route à 75)
ARDOISE = 350                                                  # m : plus bas, un toit gris bleu très sombre est un toit à l'ombre
RAIDE = 0.5                                                    # pente : une tuile canal glisse au-delà de 0,4
LAMELLE = 2.6                                                  # m : plus étroit, un volume plat est un reste de découpe
# couleurs des vrais toits plats (Lab corrigé) : poids, centre, écarts types. Mesurées sur 717 volumes plats au laser, dans 19 blocs : dalle ou gravier clair, membrane blanche, béton rosé, étanchéité grise, carrelage ou enduit ocre, étanchéité sombre
PLATS = [(0.43, (79, 0, 6), (7.5, 2.5, 3.2)), (0.19, (92, 1, 7), (4.5, 2.5, 3.8)), (0.13, (64, 6, 8), (5.5, 4.8, 4.2)), (0.11, (60, 0, 2), (8.5, 2.5, 5.7)), (0.10, (80, 9, 17), (5.5, 4.2, 6.0)), (0.04, (45, 0, 0), (8.0, 3.0, 5.0))]
_G = None


# ---------- lecture de la photo ----------
def blancs(ctx, photo):
    """(correction de teinte (a*, b*), clarté en trop) de la photo du bloc, lues sur le milieu des chaussées de la BD TOPO (jamais les routes construites : un bloc et sa mesure doivent lire pareil) : dominante bleue en plaine, presque nulle en Cerdagne ; photo pâle sur la côte sud."""
    P = []
    for ln, demi, niv, nat in R.axes_bd(ctx):
        if niv == 0 and nat != 5 and demi >= 2.4:
            s = np.arange(2, ln.length, 4.0)
            P += [np.asarray(q.coords[0]) for q in shapely.line_interpolate_point(ln, s)] if len(s) else []
    if len(P) >= 60:
        P = np.array(P)
        A = photo20.lab(photo.points(P[:, 0], P[:, 1]) / 255.0)
        A = A[(A[:, 0] > 40) & (np.hypot(A[:, 1], A[:, 2]) < 12)]
        if len(A) > 40:
            return np.clip(BITUME - np.median(A[:, 1:], 0), [-3, -3], [3, 8]), float(np.clip(0.4 * (np.median(A[:, 0]) - ROUTE), 0, 6))
    return np.array([0.0, 3.0]), 0.0                             # presque pas de route : correction moyenne du département


def couleur(photo, q, blanc, plaine, mini=40, lisse=False):
    """photo20.Lecture d'un polygone du bloc sur la photo à 20 cm (npx nul si le toit est à l'ombre ou sous un arbre), None s'il est trop petit.
    lisse : le laser y a vu un toit net. Une surface unie, même verte ou bleue, y est alors le toit lui-même (hangar vert, panneaux solaires), pas un arbre. « neuf » : grand bâtiment plus récent que le laser."""
    px = photo20.PX
    for d in (0.6, 0.3, 0.0):
        e = q.buffer(-d, join_style="mitre")
        if e.area > mini * px * px * 1.5:
            break
    if e.is_empty:
        return None
    x0, y0, x1, y1 = e.bounds
    pas = px * max(1.0, math.sqrt(e.area / (1500 * px * px)))
    X, Y = (a.ravel() for a in np.meshgrid(np.arange(x0 + pas / 2, x1, pas), np.arange(y0 + pas / 2, y1, pas)))
    k = shapely.contains_xy(e, X, Y)
    if k.sum() < 8:
        return None
    A = photo20.lab(photo.points(X[k], Y[k]) / 255.0)
    A[:, 1:] += blanc
    l = photo20.Lecture(A)
    if l.npx < 40 or photo20.ombre(l.coul, plaine):
        if lisse and l.puni > 0.7 and l.uni[0] > 38 and not (lisse == "neuf" and l.uni[1] < -5 and l.uni[2] > 6):          # pré ou jardin : la photo est d'avant le bâtiment
            l.coul, l.moy, l.npx, l.part = l.uni, l.uni, l.n, l.puni
        else:
            l.npx = 0 if photo20.ombre(l.coul, plaine) else l.npx
    return l


def pentes_laser(ctx, lab, k=2):
    """Pente locale (plan ajusté sur 2,5 m x 2,5 m), et fenêtres planes tenant dans un seul bâtiment."""
    z = ctx.mns - ctx.mns.mean()
    n = 2 * k + 1
    x = (np.arange(n) - k) * 0.5
    un, vx = np.ones(n), x / (x ** 2).sum() / n
    gx = ndi.correlate1d(ndi.correlate1d(z, vx, 1), un, 0)
    gy = ndi.correlate1d(ndi.correlate1d(z, vx, 0), un, 1)
    m = ndi.uniform_filter(z, n)
    p2 = gx ** 2 + gy ** 2
    v = ndi.uniform_filter(z * z, n) - m * m - p2 * (x ** 2).mean()
    d = (ndi.minimum_filter(lab, n) == ndi.maximum_filter(lab, n)) & (lab > 0) & (v < 0.12 ** 2)
    return np.sqrt(p2), d


# ---------- relire le laser ----------
def soutien(r, tol=0.15):
    """Part des points tenant dans la bande de 2 tol la plus peuplée, et niveau de cette bande."""
    r = np.sort(r)
    n = np.searchsorted(r, r + 2 * tol, side="right") - np.arange(len(r))
    k = int(np.argmax(n))
    return n[k] / len(r), float(r[k] + tol)


def relit(U, z):
    """(part soutenue par un plan horizontal, son niveau), (part soutenue par le meilleur toit en pente, genre, plans)."""
    if len(U) > 400:
        k = np.linspace(0, len(U) - 1, 400).astype(int)
        U, z = U[k], z[k]
    plat, mieux = soutien(z), (0.0, None, None)
    for axe in (0, 1):
        u = U[:, axe]
        a, b = u.min(), u.max()
        if b - a < 1.4:
            continue
        for s in (0.15, 0.22, 0.29, 0.36, 0.45, 0.58):
            for g in (1, -1):
                p, h = soutien(z - g * s * u)
                if p > mieux[0]:
                    pl = [0.0, 0.0, h]
                    pl[axe] = g * s
                    mieux = (p, "pan", [pl])
            if b - a >= 4:
                for c in np.linspace(a + 0.25 * (b - a), b - 0.25 * (b - a), 7):
                    p, h = soutien(z + s * np.abs(u - c))
                    if p - 0.03 > mieux[0]:
                        q = np.zeros((2, 3))
                        q[0, axe], q[0, 2], q[1, axe], q[1, 2] = s, h - s * c, -s, h + s * c
                        mieux = (p - 0.03, "deux", q)
    return plat, mieux


# ---------- géométries de remplacement ----------
def modele(genre, plans, m, n=0):
    r = F.Modele(genre, plans, 0.02, 1)
    r.Q, r.ang, r.n, r.coul, r.npx, r.lu = m.Q, m.ang, n, m.coul, m.npx, m.lu
    return r


def faitage(photo, m):
    """Axe (0 ou 1) de la pente lu sur la photo : les deux moitiés d'un toit à deux pans ne reçoivent pas le même soleil. None si rien de net."""
    x0, y0, x1, y1 = m.Q.bounds
    n = 14
    X, Y = (a.ravel() for a in np.meshgrid(x0 + (np.arange(n) + 0.5) / n * (x1 - x0), y0 + (np.arange(n) + 0.5) / n * (y1 - y0)))
    k = shapely.contains_xy(m.Q, X, Y)
    if k.sum() < 60:
        return None
    P = F.tourne(np.column_stack([X, Y]), -m.ang)
    L = photo20.lab(photo.points(P[:, 0], P[:, 1]) / 255.0)[:, 0]
    e = []
    for v, a, b in ((X, x0, x1), (Y, y0, y1)):
        g, d = k & (v < (a + b) / 2 - 0.08 * (b - a)), k & (v > (a + b) / 2 + 0.08 * (b - a))
        e.append(abs(np.median(L[g]) - np.median(L[d])) if min(g.sum(), d.sum()) > 15 else 0.0)
    j = int(np.argmax(e))
    return j if e[j] > 5 and e[j] > 1.8 * e[1 - j] else None


def pente_probable(ctx, photo, m, lab, s, zm, croupes):
    """Toit à la pente s du quartier : adossé au mur le plus haut s'il y en a un, sinon à deux ou à quatre pans le long du grand axe."""
    x0, y0, x1, y1 = m.Q.bounds
    w, h = x1 - x0, y1 - y0
    t = np.linspace(0.15, 0.85, 8)
    cotes = {(0, -1): np.column_stack([np.full(8, x0 - 1.2), y0 + t * h]), (0, 1): np.column_stack([np.full(8, x1 + 1.2), y0 + t * h]),
             (1, -1): np.column_stack([x0 + t * w, np.full(8, y0 - 1.2)]), (1, 1): np.column_stack([x0 + t * w, np.full(8, y1 + 1.2)])}
    haut = {}
    for k, P in cotes.items():
        P = F.tourne(P, -m.ang)
        r = np.clip(((ctx.COTE + ctx.MARGE - P[:, 1]) * 2).astype(int), 0, lab.shape[0] - 1)
        c = np.clip(((P[:, 0] + ctx.MARGE) * 2).astype(int), 0, lab.shape[1] - 1)
        haut[k] = float(((lab[r, c] > 0) & (ctx.mns[r, c] > zm + 0.7)).mean())
    k, v = max(haut.items(), key=lambda t: t[1])
    if v >= 0.5 and (w, h)[k[0]] < 8:
        axe, g = k                                               # le toit monte vers le mur
    elif min(w, h) < 5 or m.Q.area < 30:
        axe = int(h < w)
        g = 1 if haut[(axe, 1)] >= haut[(axe, -1)] else -1
    else:
        axe = faitage(photo, m)
        axe = int(h < w) if axe is None or max(w, h) > 1.6 * min(w, h) else axe          # sinon pente le long du petit côté, faîtage le long du grand
        l = (w, h)[axe]
        z = zm + s * l / 4
        if croupes and v < 0.3 and F.presque_rectangle(m.Q) and (w, h)[1 - axe] >= l:
            c, _, n, _ = F.aretes(shapely.box(x0, y0, x1, y1))
            zb = zm - s * l / 6
            return modele("croupe", [[s * n[k][0], s * n[k][1], zb - s * float(c[k] @ n[k])] for k in range(4)], m)
        c = ((x0 + x1) / 2, (y0 + y1) / 2)[axe]
        q = np.zeros((2, 3))
        q[0, axe], q[0, 2], q[1, axe], q[1, 2] = s, z - s * c, -s, z + s * c
        return modele("deux", q, m)
    pl = [0.0, 0.0, 0.0]
    pl[axe] = g * s
    pl[2] = zm - g * s * ((x0 + x1) / 2, (y0 + y1) / 2)[axe]
    return modele("pan", [pl], m)


def cale(modeles, U, z, z_bas):
    """Met chaque toit proposé à la hauteur du laser. Renvoie le plus proche des points et son écart (moyenne quadratique écrêtée) ; le premier, le plus probable, a 5 cm d'avance."""
    res = []
    for k, m in enumerate(modeles):
        d = float(np.median(z - m.z(U)))
        m.plans = m.plans + [0.0, 0.0, max(d, z_bas - float(m.z(np.asarray(m.Q.exterior.coords)[:, :2]).min()))]
        res.append((ecart(m, U, z) + 0.05 * (k > 0), k, m))
    e, k, m = min(res, key=lambda t: t[:2])
    return m, e - 0.05 * (k > 0)


def ecart(m, U, z):
    return float(np.sqrt(np.mean(np.minimum((z - m.z(U)) ** 2, F.ECRETE ** 2))))


def absorbe(b, i, z_bas, U, z):
    """Rend la lamelle i au volume en pente qui la touche le plus ; si le laser (points U, z) la voit nettement plus haut ou plus bas,
    elle garde sa hauteur et prend sa pente. Renvoie Vrai si elle est rendue, son nouveau toit si elle reste à part, Faux si rien ne convient."""
    m = b.modeles[i]
    q = F.tourne_poly(m.Q, -m.ang)
    mieux = None
    for j, t in enumerate(b.modeles):
        if j == i or t.genre in ("plat", "squelette"):
            continue
        g = F.tourne_poly(t.Q, -t.ang)
        l = q.buffer(0.05).intersection(g.boundary).length
        if l > 1.0 and (mieux is None or l > mieux[0]):
            mieux = (l, t, g)
    if mieux is None:
        return False
    _, t, g = mieux
    if len(z) >= 6:
        L = t.dans(m.ang)[0]
        pl = L[int(np.argmin(L[:, :2] @ np.asarray(m.Q.centroid.coords[0]) + L[:, 2]))]
        r = z - (U @ pl[:2] + pl[2])
        if abs(np.median(r)) > 0.35:
            return modele("pan", [pl + [0.0, 0.0, float(np.median(r))]], m, len(z))
    u = shapely.union_all([g.buffer(0.03, join_style="mitre"), q.buffer(0.03, join_style="mitre")]).buffer(-0.03, join_style="mitre")
    if u.geom_type != "Polygon" or not u.is_valid:
        return False
    n = F.tourne_poly(u, t.ang)
    if t.z(np.asarray(n.exterior.coords)[:, :2]).min() < z_bas:
        return False
    t.Q = n
    return True


# ---------- les preuves, en logarithme de vraisemblance (positif : en pente) ----------
def _melange(m, L):
    """Densité de la couleur m dans un mélange de gaussiennes [(poids, centre, écarts)]."""
    return sum(p / (e[0] * e[1] * e[2]) * math.exp(-0.5 * sum(((m[k] - c[k]) / e[k]) ** 2 for k in range(3))) for p, c, e in L)


def preuve_photo(m, npx, voisines):
    """Ressemble aux toits en pente du quartier, ou à un toit plat ? voisines : couleurs Lab des toits en pente mesurés alentour."""
    if m is None or npx < 25:
        return 0.0
    fond = 0.02 / (12 * 6 * 7)                                   # une couleur que rien n'explique ne prouve rien
    if len(voisines):
        d = (voisines - m) / [10.0, 4.5, 5.0]
        pente = float(np.exp(-0.5 * (d * d).sum(1)).mean()) / (10 * 4.5 * 5)
    else:
        pente = _melange(m, [(0.8, (71, 15, 21), (9, 5, 6)), (0.2, (60, 2, 2), (10, 4, 5))])
    return float(np.clip(math.log((0.95 * pente + fond) / (_melange(m, PLATS) + fond)), -3.0, 3.0)) * min(1.0, npx / 90)


def tuiles_franches(l):
    """Couleur que seules des tuiles ont : plus jaune que rouge, et vive. Une étanchéité brique, un carrelage de terrasse ou un gravier rose sont plus rouges que jaunes, ou pâles (43 toits plats suspects
    regardés un par un : 17 sur 18 au-dessus de ce seuil sont de vrais toits de tuiles, 5 sur 25 au-dessous)."""
    return l is not None and l.coul[2] >= 18 and l.coul[2] - l.coul[1] >= 4 and l.pcuit > 0.6 and l.part > 0.5


def preuve_fichiers(ctx, b, seul):
    """Couverture, combles et année des fichiers. Ils parlent du bâtiment entier : presque rien sur un morceau, qui peut être une terrasse taillée dans les tuiles."""
    r, s = ctx.reel(b.p), 0.0
    code = str(b.p.get("materiaux_de_la_toiture") or "")[:1]
    toit = {"1": "tuiles", "2": "ardoises", "3": "zinc", "4": "beton"}.get(code) or (r.toit if r else None)
    if toit in ("tuiles", "ardoises"):
        s += 1.3 if seul else 0.3
    elif toit == "beton":
        s -= 1.5 if seul else 0.5
    if r and r.terrasse is not None and seul:
        s += -1.5 if r.terrasse else 0.8
    a = annee(b.p) or (r.annee if r else None)
    if a:
        s += 0.4 if a < 1949 else -0.7 if a >= 2013 else 0.0
    return s, a


def decide(i):
    """Relit les volumes plats du bâtiment i. Renvoie (modeles, décisions) ou None si rien ne change."""
    ctx, L, lab, photo, net, pentes, plan, zones, Q = _G
    b = L[i]
    if b.monument or b.p.get("nature") in INTOUCHABLES or b.p.get("cleabs") in S["particuliers"] or b.p.get("cleabs") in S["hauteurs"] or not any(m.genre == "plat" for m in b.modeles):
        return None
    part, pente, voisines, croupes = Q.autour(i)
    sl, aire = zones[i], b.g.area
    if (not b.mesure or b.modeles[0].genre == "plat" and tuiles_franches(b.lu)) and len(b.modeles) == 1 and aire > 250 and terre_cuite(b.coul) and b.sol < ARDOISES:          # résidence plus récente que le laser, ou couverte de tuiles après le vol : un toit par aile
        b.modeles = [modele("plat", b.modeles[0].plans, SimpleNamespace(Q=q, ang=b.modeles[0].ang, coul=b.coul, npx=b.npx, lu=b.lu)) for q in F.ailes(b.modeles[0].Q)]
    garde, retire, notes, zeros = list(b.modeles), set(), [], np.zeros(0)
    seul = all(m.genre == "plat" for m in garde)
    pf_, an = preuve_fichiers(ctx, b, seul)
    connue = float(b.p.get("hauteur") or 0)
    neuf = not b.mesure or (seul and connue - b.h > 1.6 and b.h < 2.4) or (an or 0) >= 2022          # le laser a vu le terrain, ou la maison d'avant
    atelier = b.p.get("usage_1") in ("Agricole", "Industriel") or b.p.get("nature") == "Industriel, agricole ou commercial"
    for j in sorted(range(len(garde)), key=lambda k: garde[k].Q.area):
        m = garde[j]
        if m.genre != "plat":
            continue
        q = F.tourne_poly(m.Q, -m.ang)
        x0, y0, x1, y1 = m.Q.bounds
        w = min(x1 - x0, y1 - y0, m.Q.area / max(x1 - x0, y1 - y0))      # largeur moyenne
        coul, npx = (m.coul, m.npx) if m.npx >= 40 else (b.coul, b.npx // 2) if seul else (None, 0)
        # 1. laser
        nv, hz, U, z = 0, 0.0, np.zeros((0, 2)), np.zeros(0)
        flou = m.sur == "flou"                                   # le laser n'y a vu aucun plan (adoucis) : il ne donne que la hauteur
        if sl is not None and not (m.n == 0 and b.mesure):
            X, r, c = R.points(ctx, sl, lab[sl] == i + 1)
            k = shapely.contains_xy(q, X[:, 0], X[:, 1])
            k2 = k & net["dedans"][r, c]
            k = k2 if k2.sum() >= 6 else k
            U, z = F.tourne(X[k], m.ang), net["z"][r[k], c[k]].astype(float)
            e = plan[r[k], c[k]] & (not flou)
            nv = int(e.sum())
            hz = float((pentes[r[k], c[k]][e] < 0.05).mean()) if nv else 0.0
        zm = float(np.median(z)) if len(z) >= 6 and b.mesure else float(m.plans[0][2])
        laser, relu = 0.0, None
        if len(z) >= 10 and zm > b.sol + 1.9 and not flou:
            (p0, z0), relu = relit(U, z)
            laser = float(np.clip((relu[0] - p0) * 8, -2.5, 3.0)) * min(1.0, len(z) / 25)
        if nv >= 8:
            laser += (-6.0 * (hz - 0.5) if hz > 0.5 else 2.0 * (1 - hz / 0.2) if hz < 0.2 else 0.0) * min(1.0, nv / 14)
        horizontal = nv >= 12 and hz > 0.5
        aveugle = flou or m.n == 0 or neuf and not (horizontal and zm > b.sol + 1.9)          # toit posé après le vol, ou hauteur prise dans les fichiers
        # 2 à 4. photo, fichiers, quartier
        photo_ = preuve_photo(coul, npx, voisines)
        quartier = float(np.clip(0.7 * math.log((part + 0.05) / (1.05 - part)), -1.2, 1.6))
        # le laser n'a vu que le terrain, plat bien sûr : il ne dit rien du toit. Mais un toit neuf ni couleur de tuile ni hangar est le plus souvent une terrasse ou un abri plat (planche de 32 photos)
        sol_vu = aveugle and len(z) and float(np.median(z)) < b.sol + 1.9 and (atelier or coul is not None and coul[1] > 2.5 and coul[2] > 4)
        s = laser * (0.0 if sol_vu else 0.25 if aveugle else 1.0) + photo_ + pf_ + quartier - (0.0 if seul else 0.6)
        notes.append((round(laser, 1), round(photo_, 1), round(pf_, 1), round(quartier, 1), round(s, 1)))
        b.modeles = [t for k, t in enumerate(garde) if k not in retire]
        taille = not seul and photo_ < -1.0 and npx >= 100 and coul[0] > 58 and m.Q.area > 6              # morceau clair et sans tuiles : terrasse taillée dans le toit
        if not seul and not taille and not horizontal and s > -1.5 and (w < LAMELLE or m.Q.area < 0.12 * aire):
            fait = absorbe(b, b.modeles.index(m), b.sol + 1.7, U, zeros if aveugle and not flou else z)
            if fait is True:
                retire.add(j)
            elif fait:
                garde[j], _ = cale([fait] + ([modele(relu[1], relu[2], m, len(z))] if relu and relu[1] else []), U, z, b.sol + 1.7)
            if fait:
                notes[-1] += ("lamelle",)
                continue
        tuiles = b.sol < ARDOISES and npx >= 90 and (seul or m.Q.area > 0.4 * aire) and m.Q.area > 30 and w > 3.5 and tuiles_franches(m.lu if m.npx >= 40 else b.lu)
        if tuiles:                                               # le laser a vu la dalle, la photo, plus récente, voit les tuiles posées depuis
            s, aveugle = max(s, 2.1), aveugle or horizontal
        terrasse = horizontal and not aveugle and laser < -3.3 and zm > b.sol + 4 and s < 3.0          # le laser l'a vue horizontale, en hauteur : carrelage rouge ou étanchéité brique, pas des tuiles
        l = m.lu if m.npx >= 40 else b.lu
        if horizontal and not aveugle and b.sol < ARDOISES and npx >= 60 and not terre_cuite(coul) and l.pcuit < 0.35:
            terrasse = True                                      # petite terrasse : horizontale au laser et sans une tuile sur la photo
        if s > 0 and not terrasse and (m.Q.area < 900 or tuiles):
            probable, bas = pente_probable(ctx, photo, m, lab, pente, max(zm, b.sol + 2.3), croupes), b.sol + 1.8
            if aveugle or len(z) < 10:
                garde[j] = probable
                notes[-1] += ("pente du quartier",)
                continue
            choix = [modele(relu[1], relu[2], m, len(z)), probable] if relu and relu[0] >= 0.45 else [probable] + ([modele(relu[1], relu[2], m, len(z))] if relu and relu[1] else [])
            n, e = cale(choix, U, z, bas)
            if s > 2.0 or e < max(0.3, ecart(m, U, z) + 0.06):   # preuves minces et laser qui dit non : on garde le plat, sans parapet
                garde[j] = n
                notes[-1] += ("pente du quartier" if n is probable else "pente relue",)
                continue
        if len(z) >= 10 and relu and p0 >= 0.6 and not aveugle:
            m.plans = np.array([[0.0, 0.0, max(z0, b.sol + 2.0)]])
        m.sur = "laser" if not aveugle and (horizontal or laser < -1.5) else "photo" if photo_ < -1.5 and npx >= 100 else None
        notes[-1] += ("plat " + (m.sur or "supposé"),)
    b.modeles = [t for k, t in enumerate(garde) if k not in retire]
    return b.modeles, notes


def essaie(i):
    """decide(i), sans qu'un bâtiment à la géométrie tordue prive le bloc des autres : il garde alors sa forme d'avant."""
    b = _G[1][i]
    avant = b.modeles
    try:
        return decide(i)
    except (ValueError, IndexError, np.linalg.LinAlgError, shapely.errors.GEOSException) as e:
        if os.environ.get("BATI_STRICT"):
            raise
        print("toit laissé tel quel :", b.p.get("cleabs"), repr(e), flush=True)
        b.modeles = avant


# ---------- le quartier ----------
class Quartier:
    """Habitudes autour de chaque bâtiment, d'après les toits que le laser a bien vus."""

    def __init__(self, L):
        a = [np.array([max(m.Q.area, 0.1) for m in b.modeles]) for b in L]
        pentes = [np.array([m.aretes[1] if m.genre == "squelette" else float(np.hypot(m.plans[:, 0], m.plans[:, 1]).max()) for m in b.modeles]) for b in L]
        self.pente = np.array([float(p @ w / w.sum()) for p, w in zip(pentes, a)])
        self.pentu = np.array([not b.plat for b in L])
        self.croupe = np.array([sum(m.Q.area for m in b.modeles if m.genre in ("croupe", "squelette")) > 0.5 * b.g.area for b in L])
        self.coul = np.array([b.coul if b.coul is not None else (np.nan,) * 3 for b in L], float).reshape(-1, 3)
        self.xy = np.array([[b.x, b.y] for b in L]).reshape(-1, 2)
        self.sur = np.flatnonzero([b.mesure and b.g.area > 40 and not b.monument for b in L])
        self.vu = np.flatnonzero([b.mesure and b.npx >= 60 and not b.plat and not b.monument and b.g.area > 25 for b in L])          # toits en pente à la couleur connue
        self.T = cKDTree(self.xy[self.sur]) if len(self.sur) else None
        self.C = cKDTree(self.xy[self.vu]) if len(self.vu) else None
        self.montagne = np.array([b.sol > 900 for b in L])

    def proches(self, arbre, liste, i, n, rayon):
        if arbre is None:
            return np.zeros(0, int)
        d, k = arbre.query(self.xy[i], k=min(n + 1, len(liste)), distance_upper_bound=rayon)
        d, k = np.atleast_1d(d), np.atleast_1d(k)
        k = liste[k[np.isfinite(d)]]
        return k[k != i][:n]

    def autour(self, i):
        """(part des toits en pente, pente habituelle, couleurs des toits en pente, vrai si les croupes dominent)."""
        k = self.proches(self.T, self.sur, i, 24, 400)
        p = self.pentu[k]
        part = float((p.sum() + 3 * 0.85) / (len(k) + 3))        # peu de voisins : habitude du département
        bas, haut = (0.30, 0.80) if self.montagne[i] else (0.24, 0.36)
        pente = float(np.clip(np.median(self.pente[k][p]), bas, haut)) if p.any() else (0.45 if self.montagne[i] else 0.30)
        c = self.coul[self.proches(self.C, self.vu, i, 40, 400)]
        return part, pente, c, bool(p.sum() >= 6 and self.croupe[k][p].mean() > 0.5)


# ---------- tout le bloc ----------
def _paquet(a):
    quoi, rangs = a
    ctx, L, lab, photo = _G[:4]
    if quoi == "decide":
        return [(i, essaie(i)) for i in rangs]
    res = []
    for i in rangs:
        b = L[i]
        net = b.g.area > 60 and R.erreur_moyenne(b.modeles) < 0.25 if b.mesure else "neuf" if b.g.area > 100 else False
        c = couleur(photo, b.g, ctx.blancs, b.sol < ARDOISE, lisse=net)
        res.append((i, c, [couleur(photo, F.tourne_poly(m.Q, -m.ang), ctx.blancs, b.sol < ARDOISE, lisse=net and m.Q.area > 40) if len(b.modeles) > 1 else c for m in b.modeles]))
    return res


def _partout(quoi, rangs):
    n = R.processus()
    paquets = [(quoi, rangs[k:k + 60]) for k in range(0, len(rangs), 60)]
    if n > 1 and len(rangs) > 150:
        import multiprocessing as mp
        with mp.get_context("fork").Pool(n) as p:
            return [r for x in p.imap_unordered(_paquet, paquets) for r in x]
    return [r for a in paquets for r in _paquet(a)]


def colore(ctx, L, rangs):
    """Couleur dominante de chaque bâtiment et de chaque volume."""
    for i, c, V in _partout("couleur", rangs):
        for o, l in [(L[i], c), *zip(L[i].modeles, V)]:
            o.lu, o.coul, o.npx = l, l.coul if l else None, l.npx if l else 0


def rabaisse(ctx, L, lab, zones, net, plan):
    """Remise sous un arbre, ou au pied d'une tour : le laser a mesuré le feuillage ou le voisin. Bien plus haut que la BD TOPO et sans aucun plan net, le bâtiment reprend la hauteur de la BD TOPO ;
    sa forme et sa couleur viennent alors du quartier. De même pour un seul de ses volumes (local en longueur dont un bout est sous les arbres). Un toit, même encombré, laisse au laser des fenêtres planes
    (plan, de pentes_laser) ; un feuillage n'en laisse pas : qui en a garde sa hauteur mesurée. Renvoie le nombre de bâtiments corrigés."""
    n = 0
    trop = lambda z, h: z > h + 2.5 and z > 1.6 * h
    for i, b in enumerate(L):
        connue = float(b.p.get("hauteur") or 0)
        h = connue or (3.4 if b.g.area < 300 else 6.0)           # cabane sans hauteur dans les fichiers : une hauteur d'appentis
        if not b.mesure or b.monument or not connue and b.p.get("nature") in INTOUCHABLES or b.p.get("cleabs") in S["particuliers"] or b.p.get("cleabs") in S["hauteurs"] or zones[i] is None:
            continue
        hauts = [float(m.aretes[0] if m.genre == "squelette" else m.z(np.array([m.Q.centroid.coords[0]]))[0]) - b.sol for m in b.modeles]
        if not trop(b.h, h) and not any(trop(z, h) for z in hauts):
            continue
        X, r, c = R.points(ctx, zones[i], lab[zones[i]] == i + 1)
        d = net["z"][r, c] - b.z_toit(X)
        vu = np.isfinite(d)
        lisse = plan[r, c]
        toit = lambda k, part: k.any() and lisse[k].mean() >= part
        flou = lambda k, z: not k.any() or math.sqrt(np.mean(np.minimum(d[k] ** 2, F.ECRETE ** 2))) >= (0.33 if z > h + 4 else 0.45)          # sinon toit net : c'est la BD TOPO qui se trompe
        cabane = b.g.area < 40 and b.h > h + (6 if connue else 0)          # trop peu de points pour juger du flou : une cabane de 19 m est un arbre
        if trop(b.h, h) and (cabane or flou(vu, b.h)) and not toit(vu, 0.15):
            b.modeles, b.libre = R.sans_mesure(ctx, b), False
            if b.lu is None or b.lu.vert > 0.3 or not terre_cuite(b.coul):
                b.lu, b.coul, b.npx = None, None, 0
            b.modeles[0].lu, b.modeles[0].coul, b.modeles[0].npx = b.lu, b.coul, b.npx
        elif not connue:
            continue
        else:
            dans = [vu & shapely.contains_xy(F.tourne_poly(m.Q, -m.ang), X[:, 0], X[:, 1]) for m in b.modeles]
            petit = lambda m: m.Q.area < 20 and m.lu is not None and m.lu.uni[0] > 50 and m.lu.vert < 0.25          # cage d'escalier au soleil : trop petite pour une fenêtre plane
            faux = [k for k, (m, z) in enumerate(zip(b.modeles, hauts)) if trop(z, h) and flou(dans[k], z) and not toit(dans[k], 0.15 if z > h + 6 else 0.04) and not (z < h + 4 and petit(m))]          # perché à plus de 6 m : arbre ou tour voisine, sauf vrai plan
            if not faux:
                continue
            for k in faux:
                b.modeles[k] = modele("plat", [[0.0, 0.0, b.sol + h]], b.modeles[k])
        R.forme(ctx, b)
        n += 1
    return n


def adoucis(ctx, L, lab, zones, net, plan):
    """Pan très raide là où le laser n'a vu aucun plan : arbre au-dessus du toit, mur du voisin au bord, terrasse entre deux murs, maison bâtie après le vol. Sur 48 de ces pans regardés sur la photo, un seul est raide en
    vrai ; ils font 4 % des volumes en pente, et hérissent les villages. Le volume garde sa hauteur médiane et redevient « sans réponse » (Modele.sur « flou ») : decide lui trouve sa forme avec les autres preuves. Si toute la maison est ainsi, elle n'a plus qu'un toit par aile, à la hauteur de la BD TOPO.
    Pas au-dessus de 850 m, où l'ardoise est raide, ni sur une église, ni sur un petit toit entier bien suivi par le laser (pavillon en pointe). Renvoie le nombre de volumes."""
    n = 0
    for i, b in enumerate(L):
        if not b.mesure or b.monument or b.sol > ARDOISES or zones[i] is None or b.p.get("nature") in INTOUCHABLES + ("Eglise", "Chapelle") or b.p.get("cleabs") in S["particuliers"] or b.p.get("cleabs") in S["hauteurs"]:
            continue
        raides = [k for k, m in enumerate(b.modeles) if m.genre in ("pan", "deux", "croupe") and m.n and np.hypot(m.plans[:, 0], m.plans[:, 1]).max() > RAIDE]
        if not raides:
            continue
        X, r, c = R.points(ctx, zones[i], lab[zones[i]] == i + 1)
        avant, change = list(b.modeles), 0
        for k in raides:
            m = b.modeles[k]
            d = shapely.contains_xy(F.tourne_poly(m.Q, -m.ang), X[:, 0], X[:, 1])
            if d.sum() < 6 or plan[r[d], c[d]].mean() >= 0.04:
                continue
            z = net["z"][r[d], c[d]].astype(float)
            if len(b.modeles) == 1 and ecart(m, F.tourne(X[d], m.ang), z) <= 0.3:
                continue
            b.modeles[k] = modele("plat", [[0.0, 0.0, max(float(np.median(z)), b.sol + 1.8)]], m, int(d.sum()))
            b.modeles[k].sur = "flou"
            change += 1
        if change and len(avant) > 1 and b.g.area > 45 and plan[r, c].mean() < 0.04:          # pas un plan sur toute la maison : son découpage en volumes est du bruit aussi (villa en marches d'escalier, bloc 346_3081). Un seul toit par aile
            h = float(b.p.get("hauteur") or 0)
            z = b.sol + max(2.3, min(h if h > 2.3 else float(np.median(net["z"][r, c])) - b.sol, 30.0))
            b.modeles = [modele("plat", [[0.0, 0.0, z]], SimpleNamespace(Q=q, ang=b.ang, coul=b.coul, npx=b.npx, lu=b.lu)) for q in F.ailes(F.tourne_poly(b.g, b.ang))]
        if change:
            try:
                R.forme(ctx, b)
                n += change
            except (ValueError, shapely.errors.GEOSException):
                b.modeles = avant
                R.forme(ctx, b)
    return n


def tient(m, U, z):
    """Part des points du laser à moins de 25 cm du toit m."""
    return float((np.abs(z - m.z(U)) < 0.25).mean())


def confronte(ctx, L, lab, zones, net, plan, pentes):
    """Pan très raide que le laser dément : une marche entre deux toits, le bord d'une terrasse ou le mur d'un voisin, pris pour une pente. Sur 30 pans raides tirés au hasard et regardés sur la photo et le relief laser, 21 sont
    faux et 8 vrais ; la pente médiane des fenêtres planes du laser (pentes_laser) les sépare : elle vaut plus de 0,75 fois la pente du pan quand il est vrai. Le pan démenti prend cette pente-là (celle de la maison s'il n'a
    pas de fenêtre plane) : un pan ou deux, dans le sens et à la hauteur qui collent au plus de points. Renvoie (volumes changés, part des points à moins de 25 cm du toit avant, après)."""
    n, part = 0, np.zeros(2)
    for i, b in enumerate(L):
        if not b.mesure or b.monument or zones[i] is None or b.p.get("nature") in INTOUCHABLES + ("Eglise", "Chapelle") or b.p.get("cleabs") in S["particuliers"] or b.p.get("cleabs") in S["hauteurs"]:
            continue
        raides = [(k, float(np.hypot(m.plans[:, 0], m.plans[:, 1]).max())) for k, m in enumerate(b.modeles) if m.genre in ("pan", "deux", "croupe") and m.n]
        raides = [(k, s) for k, s in raides if s > RAIDE]
        if not raides:
            continue
        X, r, c = R.points(ctx, zones[i], (lab[zones[i]] == i + 1) & net["dedans"][zones[i]])
        if len(X) < 8:
            continue
        v, p, zl = plan[r, c], pentes[r, c], net["z"][r, c].astype(float)
        maison = float(np.clip(np.median(p[v]), 0.1, 0.45)) if v.sum() >= 12 else 0.32
        avant, change, note = list(b.modeles), 0, []
        for k, s in raides:
            m = b.modeles[k]
            d = shapely.contains_xy(F.tourne_poly(m.Q, -m.ang), X[:, 0], X[:, 1])
            if d.sum() < 8:
                continue
            f = p[d & v]
            if len(f) >= 4 and np.median(f) >= 0.75 * s:
                continue
            U, z = F.tourne(X[d], m.ang), zl[d]
            t = float(np.clip(np.median(f), 0.05, RAIDE)) if len(f) >= 4 else maison
            mieux, a0 = None, tient(m, U, z)
            for axe in (0, 1):
                u = U[:, axe]
                e = [0.0, 0.0]
                for q in (t, -t):
                    e[axe] = q
                    mieux = max(mieux or (-1,), (soutien(z - q * u, 0.25)[0], "pan", [[*e, soutien(z - q * u)[1]]]))
                for u0 in np.quantile(u, (0.25, 0.375, 0.5, 0.625, 0.75)):
                    h = z + t * np.abs(u - u0)
                    g = soutien(h, 0.25)[0] - 0.05               # deux pans plutôt qu'un seul : il faut que cela serve
                    if g > mieux[0]:
                        z0, e = soutien(h)[1], [0.0, 0.0]
                        e[axe] = t
                        mieux = (g, "deux", [[*e, z0 - t * u0], [-e[0], -e[1], z0 + t * u0]])
            q = modele(mieux[1], mieux[2], m, int(d.sum()))
            q.plans[:, 2] += max(0.0, b.sol + 1.8 - float(q.z(np.asarray(m.Q.exterior.coords)[:-1, :2]).min()))
            a1 = tient(q, U, z)
            if a1 < a0 - 0.02:
                continue
            q.err = ecart(q, U, z) ** 2
            b.modeles[k] = q
            note.append((d.sum() * a0, d.sum() * a1, d.sum()))
        if note:
            try:
                R.forme(ctx, b)
                n += len(note)
                part += np.sum(note, 0)[:2]
                change = sum(v[2] for v in note)
            except (ValueError, shapely.errors.GEOSException):
                b.modeles = avant
                R.forme(ctx, b)
        ctx._raides = getattr(ctx, "_raides", 0) + change
    return n, *(part / max(1, getattr(ctx, "_raides", 0))).round(2).tolist()


def prouve(ctx, L, lab):
    """Couleurs, puis forme de tous les toits du bloc. Appelé juste après batiments_releve.releve."""
    global _G
    for b in L:
        b.lu, b.coul, b.npx = None, None, 0
    ctx.blancs, ctx.expo = np.zeros(2), 0.0
    if not L:
        return
    photo20.telecharge(ctx.D, ctx.XO, ctx.YO)
    photo = photo20.Photo(ctx.D)
    ctx.blancs, ctx.expo = blancs(ctx, photo)
    ctx.reel({})                                                 # tables communes lues une fois, avant les processus fils
    t = lambda v: ((v + ctx.MARGE) / (photo20.T * photo20.PX)).astype(int)
    xy = np.array([[b.x, b.y] for b in L])
    ordre = np.lexsort((np.arange(len(L)), t(xy[:, 0]), t(-xy[:, 1] + ctx.COTE)))          # image par image : chacune n'est ouverte qu'une fois
    _G = (ctx, L, lab, photo)
    colore(ctx, L, ordre)
    pentes, plan = pentes_laser(ctx, lab)
    zones, net = ndi.find_objects(lab, max_label=len(L)), R.surface_laser(ctx, lab)
    bas = rabaisse(ctx, L, lab, zones, net, plan)
    Q = Quartier(L)
    flous = adoucis(ctx, L, lab, zones, net, plan)
    dementis = confronte(ctx, L, lab, zones, net, plan, pentes)
    _G = (ctx, L, lab, photo, net, pentes, plan, zones, Q)
    compte, change = {}, []
    for i, r in _partout("decide", [i for i in ordre if any(m.genre == "plat" for m in L[i].modeles)]):
        if r is None:
            continue
        b, avant = L[i], L[i].modeles
        b.modeles, b.notes = r
        R.hausse(ctx, b)                                         # une hauteur relue ne redescend pas dans un passage couvert
        try:
            R.pose_pans(b)
        except (ValueError, shapely.errors.GEOSException) as e:  # un cas tordu garde sa forme d'avant
            b.modeles, b.souci = avant, repr(e)
            R.pose_pans(b)
        R.resume(ctx, b)
        for n in r[1]:
            compte[n[5]] = compte.get(n[5], 0) + 1
        change.append(i)
    for m in (m for b in L for m in b.modeles if m.sur == "flou"):
        m.sur = None                                             # bâtiment que decide a laissé tel quel
    _G = (ctx, L, lab, photo)
    colore(ctx, L, [i for i in change if len(L[i].modeles) > 1])          # un volume agrandi d'une lamelle a changé d'emprise
    _G = None
    ctx.journal("toits : photo corrigée de (a*, b*) =", ctx.blancs.round(1).tolist(), "; clarté en trop :", round(ctx.expo, 1), "; hauteurs ramenées à la BD TOPO :", bas, "; pans raides sans preuve :", flous, "; démentis par le laser (volumes, part des points à moins de 25 cm du toit avant et après) :", dementis, "; décisions :", dict(sorted(compte.items(), key=lambda t: -t[1])))
