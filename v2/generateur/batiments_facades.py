"""Façades : pour chaque pan de mur, étages et travées réguliers, porte côté rue, garage, vitrines, murs mitoyens aveugles.
Une bande = un ou plusieurs étages identiques sur la longueur du mur ; ses travées consécutives de même type forment un seul rectangle."""
import math
import numpy as np
import batiments_vie
from batiments_maille import T, CEL, ETAGE, uv_mur
from batiments_releve import CRENELES
from batiments_styles import MUR

PAS_TRAVEE = dict(immeuble=3.1, hlm=3.3, ecole=3.5, hangar=3.6, commerce=3.4, agricole=3.8, eglise=4.4, fort=5.5, serre=2.0, contemporain=3.6, grange=4.2, grange_plaine=4.0, mas=3.8, annexe=2.7, abri=2.0)
DEBORD = dict(hangar=0.1, commerce=0.1, serre=0, annexe=0.2, abri=0.2)                   # débords trop courts pour abriter le mur
SANS_FENETRE = ("hangar", "agricole", "commerce", "annexe", "abri", "grange", "grange_plaine", "fort", "eglise")


class Mur:
    """Morceau de mur extérieur vertical entre A et B (l'intérieur est à gauche). s0..s1 : abscisses utiles ; profil : [(s, z)] du sommet."""
    __slots__ = ("A", "t", "L", "n", "profil", "s0", "s1", "zb", "sol", "face", "abri", "coins", "pente")

    def __init__(self, A, t, n, L, profil, s0, s1):
        self.A, self.t, self.n, self.L, self.profil, self.s0, self.s1 = A, t, n, L, profil, s0, s1
        self.abri = math.inf                                     # altitude du débord de toit qui abrite le mur, si le mur est droit
        self.coins = ""                                          # « g », « d » ou « gd » : bouts du mur qui touchent un angle rentrant
        self.pente = None                                        # altitude du sol au pied du mur en s0 et en s1

    def p(self, s, z):
        return (self.A[0] + self.t[0] * s, self.A[1] + self.t[1] * s, z)

    def hsol(self, s, z):
        """Hauteur du point (s, z) au-dessus du sol, comptée le long de la pente de la rue."""
        a, e = self.pente or (self.zb, self.zb)
        return z - a - (e - a) * (s - self.s0) / max(0.01, self.s1 - self.s0)

    def haut(self, s):
        return float(np.interp(s, [q[0] for q in self.profil], [q[1] for q in self.profil]))


BANDE_COIN = 0.95                                              # largeur (m) de l'ombre portée par un angle rentrant


def coupes_coin(w, sa, sb):
    """Découpe (sa, sb) pour isoler l'ombre d'un angle rentrant : [(s, s', côté sombre)]."""
    g = "g" in w.coins and sa < w.s0 + 0.01
    d = "d" in w.coins and sb > w.s1 - 0.01
    if not (g or d) or sb - sa < (2.4 if g and d else 1.5):
        return [(sa, sb, "")]
    a, e = sa + BANDE_COIN * g, sb - BANDE_COIN * d
    return ([(sa, a, "g")] if g else []) + [(a, e, "")] + ([(e, sb, "d")] if d else [])


def rect(M, b, w, sa, sb, za, zb, ua, ub, va, vb, typ, n, mat=None, col=None, pied=False, melange=False):
    """Rectangle de mur ; (ua..ub) travées et (va..vb) étages. pied : touche le sol, donc soubassement peint possible."""
    if sb - sa < 0.02 or zb - za < 0.02:
        return
    f = lambda u, v: uv_mur(u, v, n, b.volets, b.socle and pied and va < 0.5, b.cadres, melange)
    if typ == "AVEUGLE":                                         # pas d'ouverture à placer : v suit la pente du sol
        f = lambda u, v: uv_mur(u, w.hsol(sa + (u - ua) * (sb - sa) / (ub - ua), za if v == va else zb) / ETAGE, n, b.volets, b.socle and pied, b.cadres)
    M.marque = "aveugle" if typ == "AVEUGLE" else "facade"
    col = b.col if col is None else col
    bas = None
    if zb > w.abri - 0.3:
        bas = np.array(col, float)
        bas[1] = max(0.0, bas[1] - (zb - za) / 29)
    for s, e, coin in coupes_coin(w, sa, sb):
        us, ue = (ua + (ub - ua) * (x - sa) / (sb - sa) for x in (s, e))
        M.quad("murs", w.p(s, za), w.p(e, za), w.p(e, zb), w.p(s, zb), f(us, va), f(ue, va), f(ue, vb), f(us, vb), col, T[typ] + 32 * MUR[mat or b.mur], bas, coin)


def aveugle(M, b, w, sa, sb, za, zb, mat=None, col=None):
    """Mur sans ouverture, coupé en morceaux pour rester dans le codage de u et de v."""
    for s in np.arange(sa, sb - 0.02, 27 * CEL):
        s2 = min(sb, s + 27 * CEL)
        pas = 5 * ETAGE                                          # coupes à des altitudes communes à tous les murs : pas de jour entre deux murs voisins
        cotes = [za] + [k * pas for k in range(math.ceil(za / pas), math.ceil(zb / pas)) if za + 0.3 < k * pas < zb - 0.3] + [zb]
        for z, z2 in zip(cotes[:-1], cotes[1:]):
            rect(M, b, w, s, s2, z, z2, 0, (s2 - s) / CEL, 0, (z2 - z) / ETAGE, "AVEUGLE", 31, mat, col, True)


def pignon(M, b, w, z0, mat=None, col=None):
    """Partie du mur comprise entre l'horizontale z0 et le profil du toit."""
    pts = [(w.s0, w.haut(w.s0))] + [q for q in w.profil if w.s0 + 0.01 < q[0] < w.s1 - 0.01] + [(w.s1, w.haut(w.s1))]
    f = lambda s, z: uv_mur((s - w.s0) / CEL, w.hsol(s, z) / ETAGE, 31, b.volets, False, b.cadres)
    sty = T["AVEUGLE"] + 32 * MUR[mat or b.mur]
    M.marque = "pignon"
    for (sa, za), (sb, zb) in zip(pts[:-1], pts[1:]):
        za, zb = max(za, z0), max(zb, z0)
        if sb - sa < 0.01 or max(za, zb) - z0 < 0.03:
            continue
        P = [(sa, z0), (sb, z0), (sb, zb), (sa, za)]
        for i, j, k in ((0, 1, 2), (0, 2, 3)):
            q = [P[i], P[j], P[k]]
            if abs((q[1][0] - q[0][0]) * (q[2][1] - q[0][1]) - (q[1][1] - q[0][1]) * (q[2][0] - q[0][0])) > 0.01:
                M.tri("murs", [[w.p(*v) for v in q]], [[f(*v) for v in q]], b.col if col is None else col, sty)


def voile(M, b, w, z0, mat=None, col=None):
    """Mur aveugle d'un seul tenant, de l'horizontale z0 jusqu'au profil du toit : deux triangles par segment du profil."""
    pts = [(w.s0, w.haut(w.s0))] + [q for q in w.profil if w.s0 + 0.01 < q[0] < w.s1 - 0.01] + [(w.s1, w.haut(w.s1))]
    col = b.col if col is None else col
    M.marque = "aveugle"
    for (sa, za), (sb, zb) in zip(pts[:-1], pts[1:]):
        for s in np.arange(sa, sb - 0.01, 24 * CEL):             # le codage de u ne va pas au-delà de 29 travées
            e = min(sb, s + 24 * CEL)
            ha, he = (max(z0, za + (zb - za) * (x - sa) / (sb - sa)) for x in (s, e))
            if max(ha, he) - z0 < 0.03:
                continue
            bas = None
            if min(ha, he) > w.abri - 0.3:
                bas = np.array(col, float)
                bas[1] = max(0.0, bas[1] - (min(ha, he) - z0) / 29)
            g = lambda x, z: uv_mur((x - s) / CEL, w.hsol(x, z) / ETAGE, 31, b.volets, b.socle)
            for x, y, coin in coupes_coin(w, s, e):
                hx, hy = (ha + (he - ha) * (k - s) / (e - s) for k in (x, y))
                M.quad("murs", w.p(x, z0), w.p(y, z0), w.p(y, hy), w.p(x, hx), g(x, z0), g(y, z0), g(y, hy), g(x, hx), col, T["AVEUGLE"] + 32 * MUR[mat or b.mur], bas, coin)


def groupes(types):
    """[(type, début, fin)] des travées consécutives identiques."""
    res = []
    for k, t in enumerate(types):
        if res and res[-1][0] == t:
            res[-1][2] = k + 1
        else:
            res.append([t, k, k + 1])
    return res


def bande(M, b, w, z0, hf, etages, types, cw, marge, zbas=None, v0=0, mat=None, col=None):
    """Bande de `etages` étages identiques à partir de z0. zbas : pied réel du mur (soubassement compris)."""
    n = len(types)
    zh = z0 + etages * hf
    while etages > 4:                                            # le codage de v ne tient que quelques étages par rectangle
        bande(M, b, w, z0, hf, 4, types, cw, marge, zbas, v0, mat, col)
        z0, etages, zbas, v0 = z0 + 4 * hf, etages - 4, None, 1
    for t, i, j in groupes(types):
        sa = w.s0 if i == 0 else w.s0 + marge + i * cw
        sb = w.s1 if j == n else w.s0 + marge + j * cw
        ua = -marge / cw if i == 0 else 0
        ub = (j - i) + (marge / cw if j == n else 0)
        za, va = (z0, v0) if zbas is None else (zbas, v0 + (zbas - z0) / hf)
        if va < -1.9:
            aveugle(M, b, w, sa, sb, za, z0 - 1.5 * hf, mat, col)
            za, va = z0 - 1.5 * hf, v0 - 1.5
        k = i
        while j - k > 26:                                        # au-delà de 26 travées, un rectangle de plus
            s2 = w.s0 + marge + (k + 26) * cw
            rect(M, b, w, sa, s2, za, zh, ua, 26, va, v0 + etages, t, 26, mat, col, zbas is not None)
            sa, k, ua = s2, k + 26, 0
            ub = (j - k) + (marge / cw if j == n else 0)
        rect(M, b, w, sa, sb, za, zh, ua, ub, va, v0 + etages, t, j - k, mat, col, zbas is not None)


def dresse(M, b, w, z0, h, k0, k1, prog, n, cw, marge, zbas=None, mat=None, col=None):
    """Étages k0 à k1 d'une façade d'un seul tenant : le jeu choisit l'ouverture de chaque travée d'après le programme (type, mélange)."""
    typ, mel = prog
    f = marge / cw
    k = k0
    aval = k0 == 0 and zbas is not None and en_aval(w, z0)
    if aval:                                                     # le sol est bien plus bas : pied de mur aveugle, puis des fenêtres et pas de porte
        aveugle(M, b, w, w.s0, w.s1, zbas, z0, mat, col)
        zbas = None
    while k < k1:
        v0 = 0 if k == 0 and not en_aval(w, z0) else 1
        fin = min(k1, 5) if v0 == 0 else min(k1, k + 4)
        za, va = z0 + k * h, v0
        if k == k0 and zbas is not None:
            if (zbas - za) / h < -1.9:
                aveugle(M, b, w, w.s0, w.s1, zbas, za - 1.5 * h, mat, col)
                za, va = za - 1.5 * h, v0 - 1.5
            else:
                za, va = zbas, v0 + (zbas - za) / h
        rect(M, b, w, w.s0, w.s1, za, z0 + fin * h, -f, n + f, va, v0 + fin - k, typ, n, mat, col, k == k0 and zbas is not None, mel)
        k = fin


def en_aval(w, z0):
    """Façade de côté ou de jardin dont le sol est nettement sous le plancher (rue en pente)."""
    return w.face != "rue" and w.hsol((w.s0 + w.s1) / 2, z0) > 0.9


def seuil(w, z0):
    """Altitude du rez-de-chaussée de ce mur : celle du plancher, ou celle du trottoir si la rue passe nettement plus bas (sans loger un étage de plus)."""
    if w.face != "rue" or z0 - w.sol[1] > 2.3:
        return z0
    sol = float(np.mean(w.pente if w.sol[1] - w.sol[0] > 0.5 else w.sol))
    if z0 - sol < 0.9:
        return z0
    if w.sol[1] - w.sol[0] <= 0.5:
        w.pente = (sol, sol)                                     # pied de mur réel, pour les salissures et les seuils
    return sol + 0.12


PORTES = ("PORTE_A", "PORTE_M", "HALL", "COCHERE", "GARAGE", "VITRINE", "PFV", "BAIE")


def travees(b, larg):
    """Nombre de travées, largeur et marge de chaque côté."""
    pas = PAS_TRAVEE.get(b.type, CEL)
    n = max(int(larg / pas + 0.12), int(larg > 2.1 and b.type not in SANS_FENETRE))
    if n < 1:
        return 0, 0, 0
    cw = min(larg / n, pas * 1.1)
    return n, cw, (larg - n * cw) / 2


# ---------- choix des ouvertures ----------
ANCIENS, MODERNES = ("ville_ancien", "mas"), ("villa", "pavillon", "montagne_enduit", "chalet")


def signature(b):
    """Nombre tiré de la couleur du bâtiment, calculé de la même façon par le jeu (batiments_fs.glsl)."""
    c = np.clip(np.round(b.col * 255), 0, 255).astype(int)
    return int(c[0]) * 73 + int(c[1]) * 151 + int(c[2]) * 199


def programme(b, n, face):
    """(type, mélange) qui décrit toute la façade, étages compris, ou None s'il faut la composer travée par travée."""
    if not 0 < n <= 26:
        return None
    if b.type in ANCIENS + MODERNES:
        if face == "cote":
            return b.fenetre, True
        return "RUE" if face == "rue" else "COUR", b.type in MODERNES
    if b.type in ("immeuble", "hlm"):
        if b.epoque == "ancien":
            return ("FVB", True) if face == "cote" and n <= 4 else ("PFV" if face == "rue" and b.graine % 2 else "FVB", False)
        return ("PETITE", True) if face == "cote" and n <= 4 else ("IMM" if b.loggias else "BAIE", True)
    if b.type == "annexe" and face != "rue" and n <= 2:           # garage ou remise : une petite fenêtre par travée plutôt qu'un grand mur nu, et un seul rectangle
        return "PETITE", False
    if b.type in ("montagne_ancien", "contemporain", "grange", "grange_plaine") and face == "cote":
        return b.fenetre if b.type == "contemporain" else "PIERRE", True
    return None


def ouvertures(b, n, face, k):
    """Types des travées de l'étage k d'une façade RUE ou COUR : même calcul que ouverture() dans batiments_fs.glsl."""
    s, mod = b.sig, b.type in MODERNES
    fen = b.fenetre if mod else "FVB"
    grande = [(i + s // 17) % 3 == 0 for i in range(n)]
    if face != "rue":
        if k == 0:
            return [("BAIE" if mod else "PFV") if (i + s) % 3 == 0 or (n < 3 and i == 0) else fen for i in range(n)]
        return ["PFV" if mod and grande[i] else fen for i in range(n)]
    if k > 0:
        g = s // 11 % 5
        return ["PFV" if (grande[i] if mod else g < 2 or (g == 2 and i == s // 13 % n)) else fen for i in range(n)]
    t = [fen] * n
    p = s // 7 % n
    if not mod and n > 3 and s % 2 == 0:
        t[(p + 2) % n] = "PORTE_A"
    if n > 1 and s // 3 % 10 < (5 if mod else 2):
        t[(p + 1) % n] = "GARAGE"
    t[p] = "PORTE_M" if mod else "COCHERE" if n > 2 and s % 9 == 0 else "PORTE_A"
    return t


def melange(b, n, courant, sel, blanc=0.0, petite=0.0):
    """n travées du type courant, dont quelques-unes aveugles ou réduites à une petite fenêtre ; au moins une vraie fenêtre dès deux travées."""
    r = np.random.default_rng([b.graine & 0xFFFF, sel])
    x = r.random(n)
    if n > 1 and x.max() < blanc + petite:
        x[int(r.integers(n))] = 1.0
    return ["AVEUGLE" if v < blanc else "PETITE" if v < blanc + petite else courant for v in x]


def rez(b, n, w, face):
    """Types des travées du rez-de-chaussée. face : rue, jardin ou cote."""
    r = np.random.default_rng([b.graine & 0xFFFF, 11, int(w.A[0] * 3) & 0xFFFF])
    ty = b.type
    if ty == "serre":
        return ["SERRE"] * n
    if ty in ("hangar", "agricole"):
        t = ["AVEUGLE"] * n
        if face == "rue" or (face == "jardin" and r.random() < 0.3):
            for k in range(n):
                if (k + b.graine) % (3 if ty == "hangar" else 4) == 1:
                    t[k] = "INDUS" if ty == "hangar" or b.graine % 3 else "GRANGE"
            if n > 2 and "INDUS" in t:
                t[(t.index("INDUS") + 1) % n] = "PORTE_M"
            if n == 1:
                t = ["INDUS"]
        return t
    if ty == "commerce":
        t = ["AVEUGLE"] * n
        if face == "rue":
            a, e = int(n * 0.2), max(1, int(round(n * 0.6)))
            for k in range(a, min(n, a + e)):
                t[k] = "VITRINE"
        elif n > 3 and r.random() < 0.5:
            t[int(r.integers(n))] = "INDUS"
        return t
    if ty == "eglise":
        t = ["AVEUGLE"] * n
        if face == "rue":
            t[n // 2] = "PORTAIL"
        return t
    if ty == "fort":
        return ["AVEUGLE"] * n
    if ty in ("annexe", "abri"):
        t = ["AVEUGLE"] * n
        if face == "rue":
            large = w.s1 - w.s0
            if ty == "annexe" and b.g.area > 13 and large > 2.4:
                t = ["GARAGE"] * min(n, 2) + ["AVEUGLE"] * max(0, n - 2)
            else:
                t[n // 2] = "PORTE_M" if ty == "annexe" else "PORTE_A"
        elif w.s1 - w.s0 > 3.2 and (face == "jardin" or r.random() < 0.9):       # jamais de grand mur nu : petites fenêtres, parfois une porte
            for k in range(int(r.integers(2)) if n > 1 else 0, n, 2):
                t[k] = "PETITE"
            if n > 2 and ty == "annexe" and r.random() < 0.4:
                t[int(r.integers(n))] = "PORTE_M"
        return t
    if ty in ("grange", "grange_plaine"):
        t = melange(b, n, "PIERRE", 3 + int(w.A[1]) % 97, 0.7)
        if face == "rue":
            t[n // 2] = "GRANGE"
            if n > 2:
                t[(n // 2 + 1) % n] = "PORTE_A"
        return t
    if ty == "ecole":
        t = ["ECOLE"] * n
        if face == "rue":
            t[n // 2] = "HALL"
        return t
    if ty in ("immeuble", "hlm"):
        if face == "rue" and b.commerces:
            t = ["VITRINE"] * n
            t[int(r.integers(n))] = "HALL"
            return t
        t = melange(b, n, "IMM" if ty == "immeuble" and b.epoque != "ancien" else "FVR", 5, 0.12)
        if face == "rue":
            for k in range(n // 2 if n < 8 else 3, n, 7):
                t[k] = "HALL"
            if b.graine % 3 == 0 and n > 3:
                t[0] = "GARAGE"
        return t
    # maisons
    if face == "rue" and b.commerces:
        t = ["VITRINE"] * n
        if n > 2:
            t[0 if b.graine % 2 else n - 1] = "PORTE_A"
        return t
    if face == "cote":
        return melange(b, n, b.fenetre, 7 + int(w.A[0]) % 89, 0.32, 0.22)
    if ty in ANCIENS + MODERNES:
        return ouvertures(b, n, face, 0)
    t = [b.fenetre] * n                                          # montagne ancienne, maison contemporaine
    if face == "rue":
        k = int(r.integers(n))
        t[k] = "PORTE_A" if ty == "montagne_ancien" else "PORTE_M"
        if n >= 2 and b.garage:
            t[(k + 1) % n] = "GARAGE"
    elif ty == "contemporain":
        t = ["BAIE" if (k + b.graine) % 3 == 0 or (n <= 2 and k == 0) else b.fenetre for k in range(n)]
    return t


def etage(b, n, w, face):
    """Types des travées des étages courants."""
    ty = b.type
    if ty in ("immeuble", "hlm"):
        if b.epoque == "ancien":
            return ["PFV" if face == "rue" and b.graine % 2 else "FVB"] * n
        if face == "cote" and n <= 4:
            return melange(b, n, "IMM", 13, 0.55, 0.3)
        pas = 2 + b.sig // 7 % 3
        return [("LOGGIA" if b.loggias else "BAIE") if (k + b.sig) % pas == 0 else "IMM" for k in range(n)]
    if ty == "ecole":
        return ["ECOLE"] * n
    if ty in ("grange", "grange_plaine"):
        return melange(b, n, "PIERRE", 31 + int(w.A[0]) % 97, 0.6)
    if ty == "annexe":                                           # étage d'une dépendance : petites fenêtres, une travée sur deux
        return [b.fenetre if face == "rue" else "PETITE" if n == 1 or (k + b.graine) % 2 == 0 else "AVEUGLE" for k in range(n)]
    if ty in SANS_FENETRE:
        return ["AVEUGLE"] * n
    if face == "cote":
        return melange(b, n, b.fenetre, 17 + int(w.A[1]) % 83, 0.32, 0.2)
    if ty in ANCIENS + MODERNES:
        return ouvertures(b, n, face, 1)
    if ty == "contemporain":
        return ["BAIE" if (k + b.graine // 3) % 3 == 0 else b.fenetre for k in range(n)]
    return [b.fenetre] * n


def reglages(b):
    """Choix valables pour tout le bâtiment : type de fenêtre, garage, loggias, créneaux."""
    g = b.graine
    b.sig = signature(b)
    b.fenetre = {"montagne_ancien": "PIERRE", "contemporain": "FVR"}.get(b.type, "FVB")
    if b.type in MODERNES:
        b.fenetre = "FVB" if b.sig // 5 % 5 < 3 else "FVR"
    elif b.type in ("immeuble", "hlm") and b.epoque != "ancien":
        b.fenetre = "IMM"
    b.garage = b.type == "contemporain" and g % 10 < 5
    b.loggias = g % 3 != 0
    b.boisage = np.array([[0.50, 0.36, 0.25], [0.42, 0.29, 0.20], [0.56, 0.43, 0.31], [0.38, 0.30, 0.24], [0.54, 0.37, 0.23]][g % 5])   # bardage des chalets
    b.creneaux = b.type == "fort" and b.p.get("nature") in CRENELES
    if not hasattr(b, "socle"):
        b.socle = b.cadres = False


# ---------- un mur complet ----------
def facade(M, b, w, site, details):
    """Habille le mur w (entre s0 et s1, au-dessus de w.zb, sous w.profil)."""
    larg = w.s1 - w.s0
    hts = [w.haut(w.s0), w.haut(w.s1)] + [q[1] for q in w.profil if w.s0 < q[0] < w.s1]
    zt = min(hts)                                                # ligne d'égout : au-dessus, c'est un pignon
    if max(hts) - zt < 0.35 and not b.plat and DEBORD.get(b.type, 0.4) > 0.25:
        w.abri = zt
    z0, hf = b.z0, b.hf
    if zt - w.zb < 0.05:
        pignon(M, b, w, w.zb)
        return
    n, cw, marge = travees(b, larg)
    if b.type == "serre":
        n, cw, marge = max(1, n), larg / max(1, n), 0
    if n == 0 or zt - max(w.zb, z0) < 1.9 or w.face == "aveugle":
        voile(M, b, w, w.zb)
        return
    if b.type in ("hangar", "agricole", "commerce", "eglise", "fort", "serre"):
        grand_volume(M, b, w, zt, n, cw, marge)
        pignon(M, b, w, zt)
        return
    k0 = max(0, int(math.ceil((w.zb - z0) / hf - 0.12)))         # premier étage visible (mur au-dessus d'un voisin plus bas)
    ne = max(1, int(round((zt - w.zb) / hf)))
    entier = w.s0 - w.profil[0][0] < 0.1 and w.profil[-1][0] - w.s1 < 0.1
    if k0 > 0 and entier and 2.2 <= (zt - w.zb) / ne <= 1.3 * hf:
        h = (zt - w.zb) / ne                                     # tout le mur dépasse d'un voisin : ses étages partent du toit de celui-ci
        z0, k0, k1 = w.zb - h, 1, 1 + ne
    else:
        k1 = max(k0, int((zt - z0) / hf + 0.22))
        if k1 <= k0:
            voile(M, b, w, w.zb)
            return
        h = (zt - z0) / k1
        if abs(h - hf) > 0.22 * hf:
            h = hf
    zfin = z0 + k1 * h
    bas = w.zb if k0 == 0 else None
    if k0 > 0 and z0 + k0 * h - w.zb > 0.03:
        aveugle(M, b, w, w.s0, w.s1, w.zb, z0 + k0 * h)
    boisage = "bois" if b.type == "chalet" and k1 > 1 else None
    teinte = b.boisage if boisage else None
    prog = programme(b, n, w.face)
    if k0 == 0:
        types = etage(b, n, w, w.face) if en_aval(w, z0) else rez(b, n, w, w.face)
        zr = seuil(w, z0)                                        # rue en pente : la porte et la vitrine de ce mur s'ouvrent au ras de son trottoir
        sols = [w.s0 + marge + (k + 0.5) * cw for k in range(n)]
        bas_ = [-w.hsol(s, zr) > (0.35 if t in PORTES else 0.75) for s, t in zip(sols, types)]     # terrain plus haut que l'appui ou le seuil
        enterre = any(bas_)
        if enterre:
            types = ["AVEUGLE" if v else t for v, t in zip(bas_, types)]
        sous = z0 - w.sol[1] > 2.3 and b.type not in ("annexe", "abri")
        if sous:                                                 # façade aval d'une maison en pente : un niveau de plus sous la rue
            ts = ["GARAGE" if (k + b.graine) % 4 == 0 and w.sol[1] - w.sol[0] < 0.6 else b.fenetre for k in range(n)]
            nb = max(1, int((z0 - w.sol[1]) / 2.75))
            bande(M, b, w, z0 - nb * 2.75, 2.75, nb, ts, cw, marge, w.zb)
            bas = None
        abords(b, w, types, cw, marge, zr, h, details)
        batiments_vie.rez(b, w, types, cw, marge, zr, h, site)
        tout = prog and zr == z0 and not enterre and not (w.face == "rue" and (b.commerces or b.type in ("immeuble", "hlm")))
        if tout:                                                 # rez-de-chaussée et étages d'un seul tenant
            dresse(M, b, w, z0, h, 0, 1 if boisage else k1, prog, n, cw, marge, bas)
        else:
            if en_aval(w, z0) and bas is not None:
                aveugle(M, b, w, w.s0, w.s1, bas, z0)
                bas = None
            bande(M, b, w, zr, h, 1, types, cw, marge, bas, int(en_aval(w, z0)))
            if zr < z0:
                aveugle(M, b, w, w.s0, w.s1, zr + h, z0 + h)
        k0 = 1
        if tout and not boisage:
            types = etage(b, n, w, w.face)
            balcons(b, w, types, cw, marge, z0 + h, h, k1 - 1, details)
            batiments_vie.etages(b, w, types, cw, marge, z0 + h, h, k1 - 1)
            k0 = k1
    if k1 > k0:
        types = etage(b, n, w, w.face)
        if prog:
            dresse(M, b, w, z0, h, k0, k1, prog, n, cw, marge, None, boisage, teinte)
        else:
            bande(M, b, w, z0 + k0 * h, h, k1 - k0, types, cw, marge, None, 1, boisage, teinte)
        balcons(b, w, types, cw, marge, z0 + k0 * h, h, k1 - k0, details)
        batiments_vie.etages(b, w, types, cw, marge, z0 + k0 * h, h, k1 - k0)
    batiments_vie.mur(b, w, zt, h, site)
    if zt - zfin > 0.04:
        aveugle(M, b, w, w.s0, w.s1, zfin, zt, boisage, teinte)
    elif zfin - zt > 0.04:
        pass                                                     # le haut du dernier étage passe sous le toit
    pignon(M, b, w, max(zt, zfin), boisage, teinte)
    if b.type in ("villa", "mas", "ville_ancien", "chalet", "montagne_enduit") and max(hts) - zt > 2.0 and larg > 5 and w.face != "aveugle":
        s = w.profil[int(np.argmax([q[1] for q in w.profil]))][0]
        if w.s0 + 1.6 < s < w.s1 - 1.6:                          # petite ouverture de comble dans le pignon
            f = lambda u, v: uv_mur(u, v, 1, b.volets, False, b.cadres)
            o = np.array([w.n[0], w.n[1], 0]) * 0.02
            q = [np.array(w.p(s + a, zt + c)) + o for a, c in ((-0.75, -0.1), (0.75, -0.1), (0.75, 1.45), (-0.75, 1.45))]
            M.quad("details", *q, f(0.2, 1.2), f(0.8, 1.2), f(0.8, 1.9), f(0.2, 1.9), b.boisage if boisage else b.col, T["PETITE"] + 32 * MUR[boisage or b.mur])


def grand_volume(M, b, w, zt, n, cw, marge):
    """Hangars, commerces, églises, forts, serres : un seul grand niveau."""
    z0, h = b.z0, zt - b.z0
    if b.type == "serre":
        ns = max(1, int(round(h / 2.4)))
        bande(M, b, w, z0, h / ns, ns, ["SERRE"] * n, cw, marge, w.zb)
        return
    if w.zb > z0 + 0.3:
        aveugle(M, b, w, w.s0, w.s1, w.zb, zt)
        return
    hb = min(h, dict(hangar=4.4, agricole=4.2, commerce=3.6, eglise=4.8, fort=4.0)[b.type])
    bande(M, b, w, z0, hb, 1, rez(b, n, w, w.face), cw, marge, w.zb)
    z = z0 + hb
    if b.type == "eglise" and h > 6.5 and w.s1 - w.s0 > 4:
        hv = min(5.0, h - hb - 0.4)
        if hv > 1.8:
            t = ["VITRAIL" if (k + n) % 2 == 0 or n == 1 else "AVEUGLE" for k in range(n)]
            if w.face == "rue" and n % 2:
                t = ["AVEUGLE"] * n
                t[n // 2] = "OCULUS"
            bande(M, b, w, z, hv, 1, t, cw, marge)
            z += hv
    if b.type == "fort" and h > 7:
        hv = 3.2
        t = ["MEURTRIERE" if (k + b.graine) % 2 == 0 else "AVEUGLE" for k in range(n)]
        bande(M, b, w, z, hv, 1, t, cw, marge)
        z += hv
        if b.machicoulis and zt - z > 5:                         # logis des derniers étages : petites fenêtres grillées à encadrement clair
            t = ["PETITE" if (k + b.graine) % 3 != 1 else "AVEUGLE" for k in range(n)]
            bande(M, b, w, z, hv, 2 if zt - z > 9.5 else 1, t, cw, marge)
            z += hv * (2 if zt - z > 9.5 else 1)
    if b.type == "commerce" and h > 4.6 and w.face != "aveugle":  # bandeau de couleur en tête de façade
        from contexte import hexa
        pal = ["#d6202a", "#1e5bc6", "#f0a400", "#00915a", "#8f979c", "#f4f4f2", "#2f3438", "#e2e4e5"]
        zb = max(z, zt - 1.3)
        aveugle(M, b, w, w.s0, w.s1, z, zb)
        aveugle(M, b, w, w.s0, w.s1, zb, zt, "enduit", hexa(pal[b.graine % len(pal)]))
        return
    aveugle(M, b, w, w.s0, w.s1, z, zt)


def abords(b, w, types, cw, marge, z0, h, details):
    """Seuils et marches devant les portes, repères de vitrines, stores."""
    for k, t in enumerate(types):
        s = w.s0 + marge + (k + 0.5) * cw
        if t in ("PORTE_A", "PORTE_M", "HALL", "COCHERE"):
            details.append(("seuil", w, s, z0, 1.25 if t != "COCHERE" else 2.5))
    for t, i, j in groupes(types):
        if t == "VITRINE":
            s0, s1 = w.s0 + marge + i * cw, w.s0 + marge + j * cw
            details.append(("vitrine", w, s0, s1, z0, h))


def balcons(b, w, types, cw, marge, z0, h, etages, details):
    """Balcons saillants des immeubles et des chalets."""
    if w.face == "cote":
        return
    if b.type in ("immeuble", "hlm") and b.epoque != "ancien" and not b.loggias or b.type == "chalet":
        if b.type == "chalet":
            G = [("PFV", 0, len(types))]
        else:
            G = [g for g in groupes(types) if g[0] == "BAIE"]
        for t, i, j in G:
            s0, s1 = w.s0 + marge + i * cw - 0.15, w.s0 + marge + j * cw + 0.15
            for k in range(etages):
                details.append(("balcon", w, max(w.s0, s0), min(w.s1, s1), z0 + k * h))
