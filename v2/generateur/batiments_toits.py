"""Toits vus de près : débords, rives, gouttières, génoises, faîtages, acrotères, cheminées, créneaux."""
import math
import numpy as np
import shapely
from shapely.geometry import Polygon
import batiments_formes as F
import batiments_vie
import roulable
from batiments_maille import T
from batiments_styles import TOIT, MUR
from contexte import triangule

TUILES = ("canal", "mecanique")
EP = 0.16                                                      # épaisseur visible de la couverture


def debord(b):
    """Débord du toit (m) : (égout, rive)."""
    return {"ville_ancien": (0.38, 0.10), "mas": (0.38, 0.12), "villa": (0.50, 0.30), "pavillon": (0.42, 0.22), "contemporain": (0.40, 0.25), "chalet": (0.95, 0.80), "montagne_enduit": (0.65, 0.45),
            "montagne_ancien": (0.45, 0.25), "grange": (0.40, 0.20), "grange_plaine": (0.32, 0.10), "eglise": (0.30, 0.08), "ecole": (0.45, 0.20), "immeuble": (0.40, 0.15), "hlm": (0.35, 0.15),
            "hangar": (0.12, 0.08), "commerce": (0.10, 0.08), "agricole": (0.30, 0.20), "serre": (0.05, 0.05)}.get(b.type, (0.22, 0.14))


def elargit(Q, d):
    """Emprise Q (anneau extérieur, sens trigonométrique) dont chaque arête k est poussée de d[k] vers l'extérieur."""
    c, t, n, l = F.aretes(Q)
    m = len(c)
    P = c - n * np.asarray(d)[:, None]
    S = []
    for k in range(m):
        j = (k - 1) % m
        x = t[j][0] * t[k][1] - t[j][1] * t[k][0]
        if abs(x) < 0.12:                                      # arêtes presque alignées : petit décrochement au lieu d'une pointe
            S += [P[j] + t[j] * l[j], P[k]]
            continue
        w = P[k] - P[j]
        S.append(P[j] + t[j] * ((w[0] * t[k][1] - w[1] * t[k][0]) / x))
    R = Polygon(np.round(S, 6), [np.asarray(h.coords) for h in Q.interiors])
    return R if R.is_valid and R.area >= Q.area * 0.98 and R.area < Q.area + 3.2 * max(d) * Q.length + 1 else None


def pente(pl):
    return math.hypot(pl[0], pl[1])


def zp(pl, p):
    return p[..., 0] * pl[0] + p[..., 1] * pl[1] + pl[2]


def surface(M, b, q, pl, m, couche="murs", dz=0.0):
    """Pan de toit triangulé du volume m, uv en mètres : u le long de l'égout, v en remontant la pente."""
    t = triangule(q)
    if not len(t):
        return
    s = pente(pl)
    e = np.array(pl[:2]) / s if s > 0.02 else np.array([-math.sin(b.ang), math.cos(b.ang)])
    v = (t @ e) * math.sqrt(1 + s * s)
    u = t @ np.array([e[1], -e[0]])
    P = np.dstack([t, zp(pl, t) + dz])
    M.marque = "pan"
    M.tri(couche, P, np.dstack([u - math.floor(u.min()), v - v.min()]), m.col, T["TOIT"] + 32 * TOIT[m.mat])


def aretes_libres(b, m, site):
    """Pour chaque arête du volume m : vrai si rien n'y est accolé à la même hauteur (on peut donc y déborder)."""
    c, t, n, l = F.aretes(m.Q); d = max(debord(b)) + 0.15       # avec la gouttière
    res = []
    for k in range(len(c)):
        s = np.array([0.2, 0.5, 0.8]) * l[k]
        P = F.tourne(c[k] + t[k] * s[:, None] - n[k] * 0.45, -m.ang)
        z = zp(F.vers_local(m.plans[0], m.ang), P) if m.genre != "squelette" else np.full(3, m.aretes[0])
        if m.genre in ("deux", "croupe"):
            z = np.min([zp(F.vers_local(p, m.ang), P) for p in m.plans], axis=0)
        lab, zt = site.voisin(P)
        res.append(bool(l[k] > 0.7 and ((lab == 0) | (zt < z - 1.2)).all() and not (lab == b.num).any() and not _sur_rue(site.ctx, c[k] - n[k] * d - t[k] * d, t[k] * (l[k] + 2 * d), m.ang, float(z.min()))))
    return res


def _sur_rue(ctx, a, v, ang, z):
    """Un débord bas au-dessus d'une rue plus haute que la maison (rue en pente) : une voiture le prendrait dans le pare-brise."""
    P = F.tourne(a + v * np.linspace(0, 1, max(12, int(2 * np.hypot(*v))))[:, None], -ang); P = P[roulable.sur_axe(ctx, P, 1.25)]      # toute la largeur où roule une voiture ; plus au bord, il ne gêne personne
    return bool(len(P) and roulable.barre(ctx, P, z - 0.4, z).any())


def terrasse(b, m, sobre):
    """Volume plat bordé d'un parapet. Un parapet ne se suppose pas : le toit plat doit être prouvé."""
    petit = b.type in ("ville_ancien", "annexe", "abri", "villa", "pavillon", "mas") and m.Q.area < (120 if sobre else 40)
    prouve = m.sur or b.monument or getattr(b, "creneaux", False) or b.type in ("fort", "eglise")
    return m.genre == "plat" and prouve and b.type != "serre" and not petit and (m.Q.area > 22 or b.libre)


def couvre(M, b, site):
    """Tous les toits d'un bâtiment. Renvoie la surélévation (acrotère) de chaque volume."""
    egout, rive = debord(b)
    acro = []
    deja = {}
    for j, m in enumerate(b.modeles):
        libre = aretes_libres(b, m, site)
        if terrasse(b, m, site.sobre):
            acro.append(getattr(b, "parapet", 0) or 0.55 if b.type in ("immeuble", "hlm", "hangar", "commerce", "ecole") else 0.9 if b.creneaux else 0.4)
            continue
        acro.append(0.0)
        if b.libre and m.Q.area < 12 or not any(libre):
            continue
        c, t, n, l = F.aretes(m.Q)
        if site.sobre and b.type in ("ville_ancien", "annexe"):  # centre très dense : débords côté rue seulement
            P = F.tourne(c + t * l[:, None] / 2, -m.ang)
            libre = [v and site.vers_rue(p)[0] < 13 for v, p in zip(libre, P)]
            if not any(libre):
                continue
        d = []
        for k in range(len(c)):                                # rive si la pente court le long de l'arête, égout sinon
            pl = m.plans[int(np.argmin([zp(p, c[k] + t[k] * l[k] / 2) for p in m.plans]))] if m.genre != "squelette" else None
            en_rive = pl is not None and abs(pl[0] * t[k][0] + pl[1] * t[k][1]) > 0.6 * pente(pl) and pente(pl) > 0.05
            d.append((rive if en_rive else egout) if libre[k] else 0.0)
        Q2 = elargit(m.Q, d)
        if Q2 is not None:
            deja[j] = (Q2, d)
    b.acro = acro
    faitages = {}
    for j, m in enumerate(b.modeles):
        if acro[j]:
            toit_plat(M, b, m, acro[j], site)
            continue
        Q2, d = deja.get(j, (None, None))
        P = F.pans(m, Q2) if Q2 is not None else [(q, pl) for q, pl, i in b.pans if i == j and not any(q is w for _, _, w, _ in b.noues)]
        plus = [(w, pa) for i, k, w, pa in b.noues if k == j]
        if Q2 is not None:
            for w, _ in plus:
                P = [(q2, pl) for q, pl in P for q2 in F.polygones(q.difference(w), 0.05)]
        for q, pl in P + plus:
            surface(M, b, q, pl, m)
            if m.mat in TUILES:
                note_faitages(faitages, q, pl, m.col)
        if d is not None:
            bordure(M, b, m, P, d, egout)
    pose_faitages(b, faitages)
    for x, y, z in b.cheminees:
        cheminee(M, b, x, y, z, b.type == "ville_ancien" or site.sobre)


def toit_plat(M, b, m, h, site):
    """Terrasse : dalle, acrotère (dessus et face intérieure)."""
    z = float(m.plans[0][2])
    pl = np.array([0.0, 0.0, z])
    q = F.tourne_poly(m.Q, -m.ang)
    surface(M, b, q, pl, m)
    if b.creneaux:                                               # une tourelle au milieu de la terrasse n'empêche pas de créneler le pourtour
        q = Polygon(q.exterior)
    ep = 0.22 if not b.creneaux else 0.7
    i = q.buffer(-ep, join_style="mitre")
    if i.geom_type != "Polygon" or i.is_empty or i.interiors or q.interiors or q.area < 14:
        return
    M.marque = "terrasse"
    e = Polygon(q.exterior)
    if b.machicoulis:
        e = machicoulis(M, b, e, z, z + h)
    haut = shapely.difference(e, i)
    t = triangule(haut)
    gris = np.clip(b.col * 0.55 + 0.38, 0, 1) if not b.creneaux else b.col
    uni = T["UNI"] + 32 * MUR["beton" if not b.creneaux else b.mur]
    M.tri("details", np.dstack([t, np.full(t.shape[:2], z + h)]), t - np.floor(t.min((0, 1))), gris, uni)
    c = np.asarray(shapely.geometry.polygon.orient(i, 1.0).exterior.coords)[:, :2]
    for a, d in zip(c[:-1], c[1:]):
        L = float(np.hypot(*(d - a)))
        M.quad("details", [*d, z], [*a, z], [*a, z + h], [*d, z + h], (0, 0), (L, 0), (L, h), (0, h), b.col, uni)
    if b.creneaux:
        creneaux(M, b, e, z + h)


def machicoulis(M, b, q, z, zt):
    """Parapet en encorbellement porté par des consoles, avec le vide sombre des mâchicoulis entre elles. Renvoie le contour élargi."""
    s, zb, sty = b.machicoulis, z - 0.45, T["UNI"] + 32 * MUR[b.mur]
    grand = Polygon(q.buffer(s, join_style="mitre", mitre_limit=1.8).exterior)
    c, t, n, l = F.aretes(grand)
    for k in range(len(c)):
        a, d = c[k], c[k] + t[k] * l[k]
        M.quad("murs", [*a, zb], [*d, zb], [*d, zt], [*a, zt], (0, 0), (l[k], 0), (l[k], zt - zb), (0, zt - zb), b.col, sty)
    dessous = triangule(shapely.difference(grand, q))[:, ::-1]
    M.tri("murs", np.dstack([dessous, np.full(dessous.shape[:2], zb)]), dessous - np.floor(dessous.min((0, 1))), b.col * 0.30, sty)
    c, t, n, l = F.aretes(q)
    for k in range(len(c)):
        nb = int(l[k] // 0.85)
        cap = math.atan2(t[k][1], t[k][0])
        for i in range(nb):
            p = c[k] + t[k] * (i + 0.5) * l[k] / nb
            for part, bas, haut in ((1.0, 0.0, 0.42), (0.55, 0.42, 0.85)):
                m = p - n[k] * s * part / 2                        # n regarde vers l'intérieur
                M.boite("murs", (m[0], m[1], zb - (bas + haut) / 2), (0.34, s * part, haut - bas), cap, b.col * 1.04, sty, 12)
    return grand


def creneaux(M, b, q, z):
    """Merlons au sommet des tours et des châteaux."""
    c, t, n, l = F.aretes(q)
    for k in range(len(c)):
        nb = int(l[k] // 1.7)
        for i in range(nb):
            p = c[k] + t[k] * (i + 0.5) * l[k] / nb + n[k] * 0.3
            M.boite("murs", (p[0], p[1], z + 0.45), (0.95, 0.6, 0.9), math.atan2(t[k][1], t[k][0]), b.col, T["UNI"] + 32 * MUR[b.mur])


def bordure(M, b, m, P, d, egout):
    """Rives, gouttières et dessous de toit le long des arêtes qui débordent."""
    c, t, n, l = F.aretes(m.Q)
    c, t, n = F.tourne(c, -m.ang), F.tourne(t, -m.ang), F.tourne(n, -m.ang)
    M.marque = "debord"
    genoise = b.type in ("ville_ancien", "mas", "grange_plaine", "ecole") and m.mat == "canal"
    zinc = {"villa": [0.86, 0.85, 0.82], "pavillon": [0.88, 0.87, 0.84], "contemporain": [0.30, 0.31, 0.33]}.get(b.type, [0.60, 0.62, 0.62])
    dessous = [0.36, 0.25, 0.17] if b.type in ("chalet", "montagne_ancien", "montagne_enduit", "grange") else np.clip(b.col * 0.5 + 0.45, 0, 1)
    for q, pl in P:
        r = np.asarray(shapely.geometry.polygon.orient(q, 1.0).exterior.coords)[:, :2]
        for a, e in zip(r[:-1], r[1:]):
            L = float(np.hypot(*(e - a)))
            if L < 0.4:
                continue
            u = (e - a) / L
            for k in range(len(c)):
                if d[k] <= 0 or u @ t[k] < 0.999 or abs((a - c[k]) @ n[k] + d[k]) > 0.02 or abs((e - c[k]) @ n[k] + d[k]) > 0.02:
                    continue
                za, ze = float(zp(pl, a)), float(zp(pl, e))
                plat = abs(za - ze) < 0.06 * L
                ga = genoise and plat
                bas = EP if not ga else 0.11
                col = np.array(zinc) if plat and not genoise else m.col * 0.86
                if b.type in ("annexe", "abri", "hangar", "commerce") or d[k] < 0.12:      # petit débord : la rive suffit
                    bas = 0.14
                    if m.mat in TUILES:
                        col = m.col * 0.8
                if plat and m.mat in TUILES and m.genre != "plat":
                    haut = float(pl[0] * n[k][0] + pl[1] * n[k][1]) < -0.02       # bord haut d'un toit à une pente : le toit descend vers l'intérieur, des tuiles d'égout y pointeraient vers le ciel
                    batiments_vie.rang(b, a, u, L, za, 0.0 if haut else pente(pl), haut, m.col)
                bout = "ONDE" if ga else "UNI"                   # bouts de tuiles visibles le long de l'égout des toits canal
                M.quad("details", [*a, za - bas], [*e, ze - bas], [*e, ze], [*a, za], (0, 0), (L, 0), (L, bas), (0, bas), col, T[bout] + 32 * MUR["enduit"])
                if bas == 0.14:
                    break
                ia, ie = a + n[k] * d[k], e + n[k] * d[k]
                creux = 0.34 if ga else 0.0
                zia, zie = float(zp(pl, ia)) - bas - creux, float(zp(pl, ie)) - bas - creux
                if ga:
                    zia, zie = za - bas - creux, ze - bas - creux
                M.quad("details", [*ia, zia], [*ie, zie], [*e, ze - bas], [*a, za - bas], (0, 0), (L, 0), (L, 1), (0, 1), b.col if ga else dessous, T["GENOISE" if ga else "UNI"] + 32 * MUR["enduit" if b.type != "chalet" else "bois"])
                break


def note_faitages(F_, q, pl, col):
    """Repère les arêtes communes à deux pans."""
    r = np.asarray(shapely.geometry.polygon.orient(q, 1.0).exterior.coords)[:, :2]
    for a, e in zip(r[:-1], r[1:]):
        if np.hypot(*(e - a)) > 0.6:
            cle = tuple(np.round((a + e) / 2, 1)) + (round(float(np.hypot(*(e - a))), 1),)
            F_.setdefault(cle, []).append((a, e, pl, col))


def pose_faitages(b, faitages, mini=0.8):
    """Rangs de tuiles faîtières sur les faîtages et les arêtiers (dessinés de près seulement)."""
    for v in faitages.values():
        if len(v) != 2:
            continue
        a, e, p1, col = v[0]
        p2 = v[1][2]
        L = float(np.hypot(*(e - a)))
        if L < mini:
            continue
        g = np.array([-(e - a)[1], (e - a)[0]]) / L
        mil = (a + e) / 2
        if abs(float(zp(p1, mil)) - float(zp(p2, mil))) > 0.05:
            continue
        # p1 est à gauche de a -> e : le faîtage est saillant si p1 descend en s'éloignant de p2
        if float((p1[:2] - p2[:2]) @ g) > -0.08:
            continue
        za, ze = float(zp(p1, a)), float(zp(p1, e))
        batiments_vie.rang(b, a, (e - a) / L, L, za, (ze - za) / L, True, col)


def cheminee(M, b, x, y, z, simple=False):
    """Souche, couronnement et mitron. z : sommet mesuré au laser. simple : couronnement dessiné par le matériau (v négatif), pour les centres denses."""
    zt = b.z_toit(np.array([[x, y]]))[0]
    if not np.isfinite(zt):
        return
    M.marque = "cheminee"
    h = float(np.clip(z - zt, 0.6, 1.25))
    g = b.graine + int(x * 7)
    lx, ly = (0.55, 0.45) if g % 3 else (0.85, 0.45)
    brique = b.type in ("ville_ancien", "mas", "grange_plaine") and g % 3 == 0
    col = np.array([0.66, 0.42, 0.31]) if brique else b.col
    if simple:
        M.boite("details", (x, y, zt + (h - 0.6) / 2), (lx, ly, h + 0.6), b.ang, col, T["UNI"] + 32 * MUR["brique" if brique else "enduit"], 10, haut=True)
        return
    M.boite("details", (x, y, zt + (h - 0.6) / 2), (lx, ly, h + 0.6), b.ang, col, T["UNI"] + 32 * MUR["brique" if brique else "enduit"], 8)
    M.boite("details", (x, y, zt + h + 0.04), (lx + 0.14, ly + 0.14, 0.09), b.ang, np.clip(col * 0.85, 0, 1), T["UNI"] + 32 * MUR["beton"])
    if g % 5 == 0:
        M.boite("details", (x, y, zt + h + 0.2), (0.24, 0.24, 0.26), b.ang, [0.62, 0.36, 0.25], T["UNI"] + 32 * MUR["enduit"])
