"""Ce qui rend une façade habitée : descentes d'eau, climatiseurs, boîtes aux lettres, jardinières, linge, antennes, paraboles, câbles, pots de fleurs.
Rien n'est maillé ici : on note seulement des emplacements. Le jeu fabrique les objets tout près du joueur (src/rendu/batiments_pres.js).

Export : ctx.meta["bati"]["objets"] = { n, z0, g, x, y, z, c, t, d } avec g = rang dans GENRES, x et y en 1/32 m, z = z0 + valeur / 40,
c = direction vers laquelle regarde l'objet (65536 pas par tour), t = taille en décimètres, d = nuance (0..255) ou, pour un câble de rue, dénivelé.
ctx.meta["bati"]["tuiles"] = { n, z0, x, y, z, c, l, p, k, col } : rangs de tuiles rondes, départ, direction, longueur en 1/50 m, pente en
centièmes (centrée sur 128), k = 0 pour un égout (la pente est celle du toit, à gauche de la direction), 1 pour un faîtage (pente du rang)."""
import math
import numpy as np

GENRES = ["descente", "clim", "boite", "jardiniere", "linge", "parabole", "rateau", "coffret", "cable_mur", "cable_rue", "pot", "applique"]
G = {k: i for i, k in enumerate(GENRES)}
LOGIS = ("ville_ancien", "immeuble", "hlm", "villa", "pavillon", "contemporain", "mas", "montagne_ancien", "montagne_enduit", "chalet")
FENETRES = ("FVB", "FVR", "IMM", "PIERRE")


def alea(b, w, sel):
    return np.random.default_rng([b.graine & 0xFFFFFF, int(abs(w.A[0]) * 10 + w.s0 * 7) & 0xFFFF, int(abs(w.A[1]) * 10) & 0xFFFF, sel])


def note(b, w, genre, s, z, d=0.0, taille=1.0, nuance=0):
    """Objet accroché au mur w, à l'abscisse s et à l'altitude z, d mètres devant le nu du mur."""
    x, y, _ = w.p(s, z)
    b.objets.append((G[genre], x + w.n[0] * d, y + w.n[1] * d, z, math.atan2(w.n[1], w.n[0]), taille, nuance))


def rez(b, w, types, cw, marge, z0, h, site):
    """Autour des portes : boîte aux lettres, coffret électrique, applique, pots de fleurs."""
    if b.type not in LOGIS or w.face != "rue":
        return
    r = alea(b, w, 1)
    for k, t in enumerate(types):
        if t not in ("PORTE_A", "PORTE_M"):
            continue
        s = w.s0 + marge + (k + 0.5) * cw
        cote = 1 if r.random() < 0.5 else -1
        a = s + cote * 0.98 * cw / 3
        if not w.s0 + 0.3 < a < w.s1 - 0.3:
            continue
        zs = z0 - w.hsol(a, z0)
        if r.random() < 0.6:
            note(b, w, "boite", a, max(z0, zs) + 1.25, 0, 0.3, int(r.integers(256)))
        if t == "PORTE_A" and r.random() < 0.45:
            note(b, w, "applique", s, z0 + 2.72 * h / 2.9, 0, 0.3, int(r.integers(256)))
        if r.random() < 0.38 and abs(zs - z0) < 0.5:
            for c in (1, -1)[: 1 + (r.random() < 0.4)]:
                q = s + c * 0.86
                if w.s0 + 0.3 < q < w.s1 - 0.3 and site.libre(np.array(w.p(q, 0))[:2] + w.n * 0.5):
                    note(b, w, "pot", q, zs + 0.02, 0.27, 0.4 + 0.3 * r.random(), int(r.integers(256)))
    s = w.s0 + 0.55 if r.random() < 0.5 else w.s1 - 0.55
    if marge > 0.2 and w.s1 - w.s0 > 5 and r.random() < 0.5:
        note(b, w, "coffret", s, max(z0, z0 - w.hsol(s, z0)) + 0.75, 0, 0.5, int(r.integers(256)))


def etages(b, w, types, cw, marge, z0, h, etages):
    """Aux fenêtres : jardinières fleuries, linge, climatiseurs."""
    if b.type not in LOGIS or w.face == "cote":
        return
    r = alea(b, w, 2)
    # compté sur 34 photos de rue de neuf territoires, environ 250 fenêtres lisibles : 3 climatiseurs, 3 fenêtres fleuries, aucun linge ; un peu plus côté jardin, que la rue ne montre pas
    cour = 2.0 if w.face != "rue" else 1.0
    fleurs = 0.25 if r.random() < 0.12 else 0.01                 # certaines maisons sont fleuries, la plupart ne le sont pas
    clim = cour * dict(ville_ancien=0.015, immeuble=0.03, hlm=0.025, villa=0.02, pavillon=0.02, contemporain=0.015).get(b.type, 0)
    linge = cour * 0.01 if b.type in ("ville_ancien", "hlm", "immeuble") else 0
    for e in range(etages):
        for k, t in enumerate(types):
            s, z, x = w.s0 + marge + (k + 0.5) * cw, z0 + e * h, r.random(3)
            if t in FENETRES:
                appui = z + (1.02 if t == "PIERRE" else 0.93) * h / 2.9
                if x[0] < fleurs:
                    note(b, w, "jardiniere", s, appui, 0.12, (0.62 if t == "PIERRE" else 0.95) * cw / 3, int(r.integers(256)))
                elif x[1] < linge:
                    note(b, w, "linge", s, appui + 0.05, 0.1, 1.5 * cw / 3, int(r.integers(256)))
                if x[2] < clim:
                    note(b, w, "clim", s + (0.25 if k % 2 else -0.25), z + 0.32, 0, 0.8, int(r.integers(256)))
            elif t == "PFV" and x[0] < fleurs * 0.8:
                note(b, w, "jardiniere", s, z + 0.80 * h / 2.9, 0.22, 0.95 * cw / 3, int(r.integers(256)))


def mur(b, w, zt, h, site):
    """Descentes d'eau, câbles en façade et en travers de la rue, paraboles."""
    if b.type not in LOGIS or w.face not in ("rue", "jardin") or w.zb > b.z0 + 0.2:
        return
    r = alea(b, w, 3)
    larg = w.s1 - w.s0
    if larg > 3.5 and not b.plat and w.abri < 1e6 and r.random() < 0.7:
        s = w.s1 - 0.14 if r.random() < 0.5 else w.s0 + 0.14
        z = b.z0 - w.hsol(s, b.z0) - 0.05
        if 2 < zt - z < 25:
            note(b, w, "descente", s, z, 0, zt - z - 0.12, b.graine & 255)
    if b.type == "ville_ancien" and w.face == "rue" and b.niv > 1:
        z = b.z0 + h - 0.13
        if larg > 3 and zt > z + 1 and r.random() < 0.6:
            note(b, w, "cable_mur", w.s0, z, 0.03, larg, int(r.integers(256)))
        if r.random() < 0.18:
            cable_rue(b, w, site, z + 0.5, r)
    if zt - b.z0 > 4.5 and larg > 4 and r.random() < 0.05:
        note(b, w, "parabole", w.s0 + 0.8 if r.random() < 0.5 else w.s1 - 0.8, zt - 1.1, 0, 0.7, int(r.integers(256)))


def cable_rue(b, w, site, z, r):
    """Câble tendu jusqu'à la façade d'en face, si elle est à moins de 11 m et assez haute."""
    s = w.s0 + (w.s1 - w.s0) * r.uniform(0.2, 0.8)
    p = np.array(w.p(s, 0))[:2]
    d = np.arange(3.0, 11.0, 0.5)
    lab, zv = site.voisin(p + w.n * d[:, None])
    k = np.flatnonzero((lab > 0) & (lab != b.num))
    if len(k) and zv[k[0]] > z + 0.6:
        note(b, w, "cable_rue", s, z, 0, float(d[k[0]]), 128 + int(r.integers(-8, 9)))


def toiture(b):
    """Antenne râteau, sur une cheminée si le toit en a une, sinon au point haut."""
    if b.type not in LOGIS or b.g.area < 45 or b.graine % 100 >= 42:
        return
    if b.cheminees:
        x, y, z = b.cheminees[0]
        z = b.z_toit(np.array([[x, y]]))[0] + 0.5
    else:
        c = np.asarray(b.g.representative_point().coords[0])
        x, y = c
        z = b.z_toit(c[None])[0]
    if np.isfinite(z):
        b.objets.append((G["rateau"], x + 0.32, y, z, (b.graine >> 8) % 628 / 100, 1.5 + (b.graine >> 4) % 10 / 10, b.graine & 255))


def rang(b, a, u, L, z, pente, faite, col):
    """Rang de tuiles rondes partant de a dans la direction u (vecteur unitaire)."""
    b.rangs.append((a[0], a[1], z, math.atan2(u[1], u[0]), L, pente, int(faite), *col))


# ---------- export ----------
def _u(v, t, bas=0):
    return np.clip(np.round(v), bas, np.iinfo(t).max).astype(t)


def _angle(c):
    return (np.round(np.asarray(c) / (2 * math.pi) * 65536).astype(np.int64) % 65536).astype("<u2")


def exporte(L):
    """Tableaux des objets et des rangs de tuiles de tous les bâtiments du bloc."""
    res = {}
    for cle, lignes in (("objets", [o for b in L for o in b.objets]), ("tuiles", [o for b in L for o in b.rangs])):
        if not lignes:
            continue
        A = np.array(lignes, float)
        x, y, z = (A[:, 1:4] if cle == "objets" else A[:, 0:3]).T
        z0 = math.floor(z.min())
        d = dict(n=len(A), z0=z0, x=_u(x * 32, "<u2"), y=_u(y * 32, "<u2"), z=_u((z - z0) * 40, "<u2"), c=_angle(A[:, 4 if cle == "objets" else 3]))
        if cle == "objets":
            d |= dict(g=_u(A[:, 0], "u1"), t=_u(A[:, 5] * 10, "u1", 1), d=_u(A[:, 6], "u1"))
        else:
            d |= dict(l=_u(A[:, 4] * 50, "<u2"), p=_u(A[:, 5] * 100 + 128, "u1"), k=_u(A[:, 6], "u1"), col=_u(A[:, 7:10] * 255, "u1").ravel())
        res[cle] = d
    return res
