"""Essai d'une règle de décision des toits à partir de toutes les preuves : laser, matière fiscale, année, couleur de la photo à 20 cm, voisins.
Rien n'est changé dans le générateur : `branche(ortho)` remplace, le temps d'un essai, le relevé et l'habillage des toits.

Pour chaque volume « plat » choisi par batiments_formes :
 1. vraiment plat au laser (pente locale < 0,05 sur plus de la moitié des fenêtres de 2,5 m) : il reste plat ; carrelé si la photo est terre cuite, gravier ou dalle sinon ;
 2. sinon le laser est relu en ignorant les murs et les bords (plan ou deux pans soutenus par le plus grand nombre de points à 15 cm près) ;
 3. sinon une lamelle (moins de 2,6 m de large, ou moins de 12 % du bâtiment) est rendue au pan voisin ;
 4. sinon tuiles d'après la photo, les fichiers fonciers ou le quartier : pente du quartier, adossée au mur le plus haut ou de part et d'autre du grand axe ;
 5. sinon toit plat sans parapet (abri, cour couverte).
Couleur : dominante à 20 cm du bâtiment et de chaque volume qui en diffère, ombre et végétation écartées, blancs corrigés sur le bitume des routes du bloc."""
import math, os, sys
import numpy as np
import shapely
from scipy import ndimage as ndi
from scipy.spatial import cKDTree
from shapely.geometry import LineString

ICI = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [ICI, os.path.join(os.path.dirname(os.path.dirname(ICI)), "generateur")]
import batiments_formes as F, batiments_releve as R, batiments_styles as ST, batiments_toits as TO  # noqa: E402
import toits_bilan as TB  # noqa: E402
import toits_releve as TR  # noqa: E402

PX = TR.PX
INTOUCHABLES = ("Serre", "Château", "Fort, blockhaus, casemate", "Tour, donjon", "Tour, donjon, moulin", "Monument", "Arène ou théâtre antique", "Arc de triomphe", "Moulin à vent")
BITUME = np.array([0.0, 1.0])                                  # teinte (a*, b*) d'un enrobé usé, à laquelle on ramène la photo
COMPTE = {}


def compte(k):
    COMPTE[k] = COMPTE.get(k, 0) + 1


def chaude(m):
    """Terre cuite, claire ou vive : 90 % des tuiles sûres, 6 % des toits plats sûrs (teinte brute de la photo)."""
    return bool(m is not None and math.hypot(m[1], m[2]) > 12 and m[1] > 3 and m[2] > 4)


def lab_vers_rvb(m):
    f = (m[0] + 16) / 116
    f = np.array([f + m[1] / 500, f, f - m[2] / 200])
    x = np.where(f > 6 / 29, f ** 3, 3 * (6 / 29) ** 2 * (f - 4 / 29)) * [0.95047, 1.0, 1.08883]
    l = np.array([[3.2404542, -1.5371385, -0.4985314], [-0.9692660, 1.8760108, 0.0415560], [0.0556434, -0.2040259, 1.0572252]]) @ x
    return np.clip(np.where(l <= 0.0031308, 12.92 * l, 1.055 * np.maximum(l, 1e-9) ** (1 / 2.4) - 0.055), 0, 1)


def blancs(ctx, photo):
    """Écart de teinte (a*, b*) de la photo du bloc, lu sur le milieu des chaussées : dominante bleue en plaine, presque nulle en Cerdagne."""
    P = []
    for ln, demi, niv, nat in R.axes_routes(ctx):
        if niv == 0 and nat != 5 and demi >= 2.4:
            s = np.arange(2, ln.length, 4.0)
            P += [np.asarray(q.coords[0]) for q in shapely.line_interpolate_point(ln, s)] if len(s) else []
    if len(P) < 200:
        return np.zeros(2)
    P = np.array(P)
    r, c = ((ctx.COTE + ctx.MARGE - P[:, 1]) / PX).astype(int), ((P[:, 0] + ctx.MARGE) / PX).astype(int)
    k = (r >= 0) & (c >= 0) & (r < photo.shape[0]) & (c < photo.shape[1])
    A = TB.lab(photo[r[k], c[k]] / 255.0)
    A = A[(A[:, 0] > 40) & (np.hypot(A[:, 1], A[:, 2]) < 12)]
    return BITUME - np.median(A[:, 1:], 0) if len(A) > 100 else np.zeros(2)


def couleur(ctx, photo, q, mini=40):
    """(dominante Lab, nombre de pixels) d'un polygone du bloc sur la photo à 20 cm."""
    for d in (0.6, 0.3, 0.0):
        e = q.buffer(-d, join_style="mitre")
        if e.area > mini * PX * PX * 1.5:
            break
    if e.is_empty:
        return None, 0
    x0, y0, x1, y1 = e.bounds
    pas = PX * max(1.0, math.sqrt(e.area / (1500 * PX * PX)))
    X, Y = np.meshgrid(np.arange(x0 + pas / 2, x1, pas), np.arange(y0 + pas / 2, y1, pas))
    k = shapely.contains_xy(e, X.ravel(), Y.ravel())
    r = np.clip(((ctx.COTE + ctx.MARGE - Y.ravel()[k]) / PX).astype(int), 0, photo.shape[0] - 1)
    c = np.clip(((X.ravel()[k] + ctx.MARGE) / PX).astype(int), 0, photo.shape[1] - 1)
    if len(r) < 8:
        return None, 0
    A = TB.lab(photo[r, c] / 255.0)
    return TB.dominante(A), int(((A[:, 0] > 35)).sum())


# ---------- relire le laser ----------
def soutien(r, tol=0.15):
    """Plus grand nombre de points tenant dans une bande de 2 tol, et niveau de cette bande."""
    r = np.sort(r)
    n = np.searchsorted(r, r + 2 * tol, side="right") - np.arange(len(r))
    k = int(np.argmax(n))
    return n[k] / len(r), float(r[k] + tol)


def relit(U, z, prime=0.0):
    """Plan horizontal, un pan ou deux pans : celui que le plus de points soutiennent. prime : avantage donné à la pente. Renvoie (genre, plans, part)."""
    if len(U) > 500:
        k = np.linspace(0, len(U) - 1, 500).astype(int)
        U, z = U[k], z[k]
    p0, z0 = soutien(z)
    mieux = ("plat", [[0, 0, z0]], p0)
    note = p0
    for axe in (0, 1):
        u = U[:, axe]
        a, b = u.min(), u.max()
        if b - a < 1.4:
            continue
        for s in (0.15, 0.22, 0.29, 0.36, 0.45, 0.58):
            for g in (1, -1):
                p, h = soutien(z - g * s * u)
                if p + prime > note + 0.06:
                    pl = [0.0, 0.0, h]
                    pl[axe] = g * s
                    note, mieux = p + prime, ("pan", [pl], p)
            if b - a >= 4:
                for c in np.linspace(a + 0.25 * (b - a), b - 0.25 * (b - a), 7):
                    p, h = soutien(z + s * np.abs(u - c))
                    if p + prime - 0.03 > note + 0.06:
                        q = np.zeros((2, 3))
                        q[0, axe], q[0, 2], q[1, axe], q[1, 2] = s, h - s * c, -s, h + s * c
                        note, mieux = p + prime - 0.03, ("deux", q, p)
    return mieux


def modele(genre, plans, m, n=0):
    r = F.Modele(genre, plans, 0.02, 1)
    r.Q, r.ang, r.n = m.Q, m.ang, n
    return r


def pente_probable(ctx, b, m, lab, s, zm):
    """Toit à la pente du quartier : adossé au mur le plus haut s'il y en a un, sinon deux pans le long du grand axe."""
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
        axe, g = k[0], k[1]                                     # le toit monte vers le mur
    elif min(w, h) < 5 or m.Q.area < 30:
        axe = int(h < w)
        g = 1 if haut[(axe, 1)] >= haut[(axe, -1)] else -1
    else:
        axe = int(h < w)                                       # pente le long du petit côté, faîtage le long du grand
        c = ((x0 + x1) / 2, (y0 + y1) / 2)[axe]
        l = (w, h)[axe]
        q = np.zeros((2, 3))
        z = zm + s * l / 4
        q[0, axe], q[0, 2], q[1, axe], q[1, 2] = s, z - s * c, -s, z + s * c
        return modele("deux", q, m)
    pl = [0.0, 0.0, 0.0]
    pl[axe] = g * s
    pl[2] = zm - g * s * ((x0 + x1) / 2, (y0 + y1) / 2)[axe]
    return modele("pan", [pl], m)


def absorbe(b, i, z_bas):
    """Rend la lamelle i au volume en pente qui la touche le plus. Vrai si c'est fait."""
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
    u = shapely.union_all([g.buffer(0.03, join_style="mitre"), q.buffer(0.03, join_style="mitre")]).buffer(-0.03, join_style="mitre")
    if u.geom_type != "Polygon" or not u.is_valid:
        return False
    n = F.tourne_poly(u, t.ang)
    if t.z(np.asarray(n.exterior.coords)[:, :2]).min() < z_bas:
        return False
    t.Q = n
    return True


# ---------- la décision ----------
def corrige(ctx, L, lab, photo):
    COMPTE.clear()
    P, res, d = TR.pentes_laser(ctx, lab)
    net = R.surface_laser(ctx, lab)
    ctx._blancs = blancs(ctx, photo)
    ctx.journal("teinte de la photo corrigée de (a*, b*) =", ctx._blancs.round(1).tolist())
    # le quartier : pente et part des toits en pente parmi les 12 voisins habituels
    xy = np.array([[b.x, b.y] for b in L]).reshape(-1, 2)
    s0 = np.array([np.average([np.hypot(m.plans[:, 0], m.plans[:, 1]).max() if m.genre != "squelette" else m.aretes[1] for m in b.modeles], weights=[max(m.Q.area, 0.1) for m in b.modeles]) for b in L])
    pentu = np.array([not b.plat for b in L])
    sur = np.array([b.mesure and b.g.area > 40 for b in L])
    T = cKDTree(xy[sur]) if sur.any() else None
    zones = ndi.find_objects(lab, max_label=len(L))
    for i, b in enumerate(L):
        b.coul, b.npx = couleur(ctx, photo, b.g)
        b.coulvol, b.surs = {}, set()
        if b.monument or b.libre or b.p.get("nature") in INTOUCHABLES or b.p.get("cleabs") in ST.S["particuliers"] or b.p.get("cleabs") in ST.S["hauteurs"] or not any(m.genre == "plat" for m in b.modeles):
            continue
        foncier = str(b.p.get("materiaux_de_la_toiture") or "")[:1]
        an = ST.annee(b.p)
        v = T.query(xy[i], k=min(12, int(sur.sum())))[1] if T is not None and sur.sum() > 3 else []
        ks = np.flatnonzero(sur)[np.atleast_1d(v)] if len(np.atleast_1d(v)) else np.array([], int)
        quartier = float(pentu[ks].mean()) if len(ks) else 0.5
        pq = float(np.clip(np.median(s0[ks][pentu[ks]]), 0.24, 0.36)) if len(ks) and pentu[ks].any() else 0.30
        if b.sol > 900 and len(ks) and pentu[ks].any():
            pq = float(np.clip(np.median(s0[ks][pentu[ks]]), 0.3, 0.8))
        sl = zones[i]
        change = False
        aire = b.g.area
        garde = list(b.modeles)
        retire = set()
        seul = all(m.genre == "plat" for m in b.modeles)
        for j in sorted(range(len(garde)), key=lambda k: garde[k].Q.area):
            m = garde[j]
            if m.genre != "plat":
                continue
            q = F.tourne_poly(m.Q, -m.ang)
            coul, npx = couleur(ctx, photo, q)
            ch = chaude(coul) if npx >= 40 else chaude(b.coul)
            x0, y0, x1, y1 = m.Q.bounds
            w = min(x1 - x0, y1 - y0, m.Q.area / max(x1 - x0, y1 - y0))      # largeur moyenne
            nv = pf = 0
            U = z = np.zeros((0, 2))
            if sl is not None:
                X, r, c = R.points(ctx, sl, lab[sl] == i + 1)
                k = shapely.contains_xy(q, X[:, 0], X[:, 1])
                k2 = k & net["dedans"][r, c]
                k = k2 if k2.sum() >= 6 else k
                U, z = F.tourne(X[k], m.ang), net["z"][r[k], c[k]].astype(float)
                e = d[r[k], c[k]] & (res[r[k], c[k]] < 0.12)
                nv = int(e.sum())
                pf = float((P[r[k], c[k]][e] < 0.05).mean()) if nv else 0.0
            vrai = nv >= 12 and pf > 0.5
            neuf = not b.mesure or (seul and abs(float(b.p.get("hauteur") or b.h) - b.h) > 1.6) or (an or 0) >= 2021
            zm = float(np.median(z)) if len(z) >= 6 and b.mesure else float(m.plans[0][2])
            taille = not seul and npx >= 150 and not ch and coul[0] > 60      # morceau éclairé, sans tuiles, dans un toit : terrasse taillée ; le code foncier vaut pour le bâtiment, pas pour elle
            tuiles = ch or (foncier == "1" and not vrai and not taille)
            if vrai and not (seul and ch and (neuf or foncier == "1") and aire < 450):       # tuiles sur la photo, dalle au laser : la maison a été couverte après le relevé
                compte("plat confirmé au laser" + (", carrelé" if ch else ""))
                b.surs.add(id(m))
                continue
            if len(z) >= 10 and b.mesure and float(np.median(z)) > b.sol + 1.9 and not vrai:
                genre, plans, part = relit(U, z, 0.12 if tuiles else -0.04 if npx >= 40 and not ch else 0.04)
                if genre != "plat" and part >= 0.45:
                    n = modele(genre, plans, m, len(z))
                    if n.z(np.asarray(m.Q.exterior.coords)[:, :2]).min() > b.sol + 1.7:
                        garde[j], change = n, True
                        b.modeles = [t for k, t in enumerate(garde) if k not in retire]
                        compte("pente relue au laser")
                        continue
                if genre == "plat" and part >= 0.7 and not tuiles and w >= 2.6:
                    m.plans = np.array([[0.0, 0.0, max(plans[0][2], b.sol + 2.0)]])
                    b.surs.add(id(m))
                    change = True
                    compte("plat confirmé (points)")
                    continue
            b.modeles = [t for k, t in enumerate(garde) if k not in retire]
            if not seul and (w < 2.6 or (m.Q.area < 0.12 * aire and not taille)) and absorbe(b, b.modeles.index(m), b.sol + 1.7):
                retire.add(j)
                change = True
                compte("lamelle rendue au pan voisin")
                continue
            probable = tuiles or (npx < 40 and quartier > 0.6) or (quartier > 0.75 and (an or 2000) < 1950 and (coul is None or coul[0] < 45))
            if probable and m.Q.area < 450:
                garde[j], change = pente_probable(ctx, b, m, lab, pq, max(zm, b.sol + 2.3)), True
                compte("pente du quartier")
                continue
            compte("reste plat sans parapet")
        b.modeles = [t for k, t in enumerate(garde) if k not in retire]
        if change:
            R.pose_pans(b)
            R.resume(ctx, b)
        for j, m in enumerate(b.modeles):                       # un volume franchement différent garde sa propre couleur et sa matière
            if len(b.modeles) > 1 and m.Q.area > 8:
                c, n = couleur(ctx, photo, F.tourne_poly(m.Q, -m.ang))
                if n >= 60 and b.coul is not None and np.hypot(*(c - b.coul)[1:]) > 9:
                    b.coulvol[j] = c
    ctx.journal("décisions :", dict(sorted(COMPTE.items(), key=lambda t: -t[1])))
    return L


# ---------- habillage ----------
def matiere(b, m, plat, foncier, sur):
    """Couverture d'après la couleur dominante m (Lab), la forme et les fichiers fonciers."""
    ch, gris = chaude(m), math.hypot(m[1], m[2]) < 8
    if b.type == "serre":
        return "verre"
    if plat:
        return "dalle" if ch or not sur or b.type in ("ville_ancien", "fort", "eglise") else "gravier"
    if ch:
        return "mecanique" if b.annee > 1960 and b.graine % 100 < (45 if b.annee < 1990 else 65) else "canal"
    if b.alt > 850 and gris:
        return "lauze" if b.type in ("grange", "montagne_ancien", "eglise", "fort") else "ardoise"
    if foncier == "2" and gris:
        return "ardoise"
    if b.type in ("hangar", "commerce", "agricole", "annexe", "abri") and foncier != "1":
        return "bac"
    return "canal" if b.annee < 1960 or b.graine % 100 < 50 else "mecanique"


def teinte(m, blanc, r, gain):
    """Couleur Lab de la photo vers la couleur de base du jeu : blancs corrigés, clarté ramenée à ce que le jeu éclaire ensuite (voir `gain`)."""
    L = float(np.clip(gain[0] * m[0], 34, 92)) * r.uniform(0.98, 1.02)
    return np.clip(lab_vers_rvb(np.array([L, m[1] + blanc[0] + gain[1], m[2] + blanc[1] + gain[2]])), 0.03, 0.97)


# Étalonné sur les captures du jeu en ligne (Canohès et Perpignan vus d'avion) : un toit de couleur de base L 57, a* 13, b* 19 s'affiche L 62, a* 13, b* 23 au soleil.
GAIN = (0.92, 0.0, -4.0)


def branche(ortho=None):
    """Remplace le relevé et l'habillage des toits par ceux de l'essai. À appeler avant bloc.main()."""
    releve0, prepare0, surface0, couvre0 = R.releve, ST.prepare, TO.surface, TO.couvre

    def releve(ctx):
        L, lab = releve0(ctx)
        corrige(ctx, L, lab, (ortho or TR.ortho)(ctx))
        return L, lab

    def prepare(ctx, L, lab):
        prepare0(ctx, L, lab)
        for b in L:
            if b.coul is None:
                b.coul = TB.lab([b.photo])[0]
            r = ctx.alea(b.x, b.y, 7)
            f = str(b.p.get("materiaux_de_la_toiture") or "")[:1]
            sur = any(id(m) in b.surs for m in b.modeles)
            if b.type not in ("fort", "eglise", "serre"):
                b.toit = matiere(b, b.coul, b.plat, f, sur)
                b.coltoit = teinte(b.coul, ctx._blancs, r, GAIN)
            b.vol = {}
            for j, m in enumerate(b.modeles):
                c = b.coulvol.get(j)
                if c is not None or (m.genre == "plat") != b.plat:
                    c = b.coul if c is None else c
                    b.vol[j] = (matiere(b, c, m.genre == "plat", f, id(m) in b.surs), teinte(c, ctx._blancs, r, GAIN))

    def volume_sous(b, q):
        p = q.representative_point()
        return next((j for g, _, j in b.pans if g.contains(p)), None)

    def surface(M, b, q, pl, *a, **k):
        v = getattr(b, "vol", {}).get(volume_sous(b, q)) if getattr(b, "vol", None) else None
        if not v:
            return surface0(M, b, q, pl, *a, **k)
        t, c = b.toit, b.coltoit
        b.toit, b.coltoit = v
        try:
            surface0(M, b, q, pl, *a, **k)
        finally:
            b.toit, b.coltoit = t, c

    def couvre(M, b, site):
        """Parapet seulement sur un toit plat sûr et assez grand : ailleurs, simple dalle avec son petit débord."""
        cache = []
        for m in b.modeles:
            if m.genre == "plat" and not (id(m) in b.surs or b.monument or b.creneaux or b.libre or b.type in ("fort", "eglise")):
                cache.append(m)
                m.genre = "pan"                                # même surface horizontale, traitée comme un toit simple
        try:
            couvre0(M, b, site)
        finally:
            for m in cache:
                m.genre = "plat"

    R.releve, ST.prepare, TO.surface, TO.couvre = releve, prepare, surface, couvre
