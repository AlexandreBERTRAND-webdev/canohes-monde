"""Façades : maillage de chaque pan de mur, étages et travées réguliers. Les ouvertures sont choisies par batiments_ouvertures.py, les murs sans fenêtre par batiments_limites.py.
Une bande = un ou plusieurs étages identiques sur la longueur du mur ; ses travées consécutives de même type forment un seul rectangle."""
import copy, math
import numpy as np
import batiments_limites as LI
import batiments_ouvertures as OU
import batiments_vie
from batiments_maille import T, CEL, ETAGE, uv_mur
from batiments_releve import CRENELES
from batiments_styles import MUR

PAS_TRAVEE = dict(immeuble=3.1, hlm=3.3, ecole=3.5, hangar=3.6, commerce=3.4, agricole=3.8, eglise=4.4, fort=5.5, serre=2.0, contemporain=3.6, grange=4.2, grange_plaine=4.0, mas=3.8, annexe=2.7, abri=2.0, public=3.2, ville_ancien=3.1, montagne_ancien=3.2)          # vieux murs : une ouverture pour 4,2 m sur les photos de rue, il en faut donc deux de 6 à 9 m et trois au-delà
DEBORD = dict(hangar=0.1, commerce=0.1, serre=0, annexe=0.2, abri=0.2)                   # débords trop courts pour abriter le mur
SANS_FENETRE = ("hangar", "agricole", "commerce", "annexe", "abri", "grange", "grange_plaine", "fort", "eglise")               # pas de travée forcée sur un mur étroit


class Mur:
    """Morceau de mur extérieur vertical entre A et B (l'intérieur est à gauche). s0..s1 : abscisses utiles ; profil : [(s, z)] du sommet."""
    __slots__ = ("A", "t", "L", "n", "profil", "s0", "s1", "zb", "sol", "face", "abri", "coins", "pente", "jour", "libre", "seconde", "decale", "repli", "vu", "balcons", "acces", "boutiques")

    def __init__(self, A, t, n, L, profil, s0, s1):
        self.A, self.t, self.n, self.L, self.profil, self.s0, self.s1 = A, t, n, L, profil, s0, s1
        self.abri = math.inf                                     # altitude du débord de toit qui abrite le mur, si le mur est droit
        self.coins = ""                                          # « g », « d » ou « gd » : bouts du mur qui touchent un angle rentrant
        self.boutiques = ()                                      # abscisses des commerces qui donnent sur ce mur (batiments_magasins.devantures)
        self.pente = None                                        # altitude du sol au pied du mur en s0 et en s1
        self.jour = self.libre = self.seconde = self.decale = self.repli = self.vu = self.balcons = self.acces = False       # petits jours seulement ; nu par choix ; pas l'entrée ; étages comptés depuis le toit d'un voisin ; caché de la rue ; visible d'une rue ; reçoit les balcons d'un immeuble ; porte l'entrée d'un hangar

    def p(self, s, z):
        return (self.A[0] + self.t[0] * s, self.A[1] + self.t[1] * s, z)

    def hsol(self, s, z):
        """Hauteur du point (s, z) au-dessus du sol, comptée le long de la pente de la rue."""
        a, e = self.pente or (self.zb, self.zb)
        return z - a - (e - a) * (s - self.s0) / max(0.01, self.s1 - self.s0)

    def haut(self, s):
        return float(np.interp(s, [q[0] for q in self.profil], [q[1] for q in self.profil]))


RECOUVRE = 0.02                                                # m : chaque étage descend un peu devant celui du dessous


def bout(w, s):
    """Bout droit d'un morceau de mur : s'il touche le morceau suivant du même mur, il passe un peu devant lui. Leurs étages n'ont pas les mêmes coupes : sans cela, des points de ciel le long du joint."""
    return s + RECOUVRE if s > w.s1 - 0.005 and w.s1 < w.L - 0.05 else s


BANDE_COIN = 0.95                                              # largeur (m) de l'ombre portée par un angle rentrant


def coupes_coin(w, sa, sb):
    """Découpe (sa, sb) pour isoler l'ombre d'un angle rentrant : [(s, s', côté sombre)]."""
    g = "g" in w.coins and sa < w.s0 + 0.01
    d = "d" in w.coins and sb > w.s1 - 0.01
    if not (g or d) or sb - sa < (2.4 if g and d else 1.5):
        return [(sa, sb, "")]
    a, e = sa + BANDE_COIN * g, sb - BANDE_COIN * d
    return ([(sa, a, "g")] if g else []) + [(a, e, "")] + ([(e, sb, "d")] if d else [])


def rect(M, b, w, sa, sb, za, zb, ua, ub, va, vb, typ, n, mat=None, col=None, pied=False, melange=False, rang=False):
    """Rectangle de mur ; (ua..ub) travées et (va..vb) étages. pied : touche le sol, donc soubassement peint possible. rang : travée nue entre des travées percées, comptée du même plancher qu'elles."""
    if sb - sa < 0.02 or zb - za < 0.02:
        return
    f = lambda u, v: uv_mur(u, v, n, b.volets, b.socle and pied and va < 0.5, b.cadres, melange)
    if typ == "AVEUGLE" and not rang:                            # pas d'ouverture à placer : v suit la pente du sol
        f = lambda u, v: uv_mur(u, w.hsol(sa + (u - ua) * (sb - sa) / (ub - ua), za if v == va else zb) / ETAGE, n, b.volets, b.socle and pied, b.cadres)
    if typ == "PFB":                                             # porte-fenêtre devant un vrai balcon : même dessin, sans le garde-corps peint contre elle (type 2 marqué « mélange »)
        typ, melange = "PFV", True
        f = lambda u, v: uv_mur(u, v, n, b.volets, b.socle and pied and va < 0.5, b.cadres, True)
    M.marque = "aveugle" if typ == "AVEUGLE" else "facade"
    col = b.col if col is None else col
    bas = None
    if zb > w.abri - 0.3:
        bas = np.array(col, float)
        bas[1] = max(0.0, bas[1] - (zb - za) / 29)
    if za > w.zb + 0.05:                                         # deux étages n'ont pas les mêmes coupes et les positions du fichier sont arrondies : sans ce recouvrement, le ciel passe en pointillé entre eux.
        za -= RECOUVRE                                           # Par le bas, pour que toutes les travées d'un étage aient les mêmes bouts : par le haut, une seule de deux voisines montait, et le jour passait entre elles
    for s, e, coin in coupes_coin(w, sa, sb):
        us, ue = (ua + (ub - ua) * (x - sa) / (sb - sa) for x in (s, e))
        e = bout(w, e)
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
    pts = [(w.s0, w.haut(w.s0))] + [q for q in w.profil if w.s0 + 0.01 < q[0] < w.s1 - 0.01] + [(bout(w, w.s1), w.haut(w.s1))]
    f = lambda s, z: uv_mur((s - w.s0) / CEL, w.hsol(s, z) / ETAGE, 31, b.volets, False, b.cadres)
    sty = T["AVEUGLE"] + 32 * MUR[mat or b.mur]
    M.marque = "pignon"
    for (sa, za), (sb, zb) in zip(pts[:-1], pts[1:]):
        za, zb = max(za, z0), max(zb, z0)
        if sb - sa < 0.01 or max(za, zb) - z0 < 0.03:
            continue
        P = [(sa, z0 - RECOUVRE * (za > z0 + 0.01)), (sb, z0 - RECOUVRE * (zb > z0 + 0.01)), (sb, zb), (sa, za)]
        for i, j, k in ((0, 1, 2), (0, 2, 3)):
            q = [P[i], P[j], P[k]]
            if abs((q[1][0] - q[0][0]) * (q[2][1] - q[0][1]) - (q[1][1] - q[0][1]) * (q[2][0] - q[0][0])) > 0.01:
                M.tri("murs", [[w.p(*v) for v in q]], [[f(*v) for v in q]], b.col if col is None else col, sty)


def voile(M, b, w, z0, mat=None, col=None):
    """Mur aveugle d'un seul tenant, de l'horizontale z0 jusqu'au profil du toit : deux triangles par segment du profil."""
    pts = [(w.s0, w.haut(w.s0))] + [q for q in w.profil if w.s0 + 0.01 < q[0] < w.s1 - 0.01] + [(bout(w, w.s1), w.haut(w.s1))]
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
    n, rang = len(types), any(t != "AVEUGLE" for t in types)      # rang : le soubassement et la salissure du pied de mur passent d'une travée à l'autre sans marche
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
            rect(M, b, w, sa, s2, za, zh, ua, 26, va, v0 + etages, t, 26, mat, col, zbas is not None, rang=rang)
            sa, k, ua = s2, k + 26, 0
            ub = (j - k) + (marge / cw if j == n else 0)
        rect(M, b, w, sa, sb, za, zh, ua, ub, va, v0 + etages, t, j - k, mat, col, zbas is not None, rang=rang)


def dresse(M, b, w, z0, h, etages, prog, n, cw, marge, zbas):
    """Façade d'un seul tenant pour la version lointaine : la même ouverture à toutes les travées, ou un mélange fait par le jeu. prog : (type, mélange)."""
    typ, mel = prog
    f = marge / cw
    k = 0
    while k < etages:
        fin = min(etages, k + (5 if k == 0 else 4))
        v0 = int(k > 0)
        za, va = (zbas, v0 + (zbas - z0) / h) if k == 0 else (z0 + k * h, v0)
        if va < -1.9:
            aveugle(M, b, w, w.s0, w.s1, zbas, z0 - 1.5 * h)
            za, va = z0 - 1.5 * h, -1.5
        rect(M, b, w, w.s0, w.s1, za, z0 + fin * h, -f, n + f, va, v0 + fin - k, typ, n, None, None, k == 0, mel)
        k = fin


def en_aval(w, z0):
    """Façade de côté ou de jardin dont le sol est nettement sous le plancher (rue en pente)."""
    return w.face != "rue" and (w.hsol((w.s0 + w.s1) / 2, z0) > 0.9 or z0 - w.sol[1] > 2.3)


def seuil(w, z0, mini=0.9):
    """Altitude du rez-de-chaussée de ce mur : celle du plancher, ou celle du trottoir si la rue passe nettement plus bas (sans loger un étage de plus). mini : écart à partir duquel on descend ; moins pour
    un garage, une voiture ne monte pas de marche, et aussi sur un mur de côté qui se montre de la rue."""
    if w.face != "rue" and not (mini < 0.9 and w.vu) or z0 - w.sol[1] > 2.3:
        return z0
    sol = float(np.mean(w.pente if w.sol[1] - w.sol[0] > 0.5 else w.sol))
    if z0 - sol < mini:
        return z0
    if w.sol[1] - w.sol[0] <= 0.5:
        w.pente = (sol, sol)                                     # pied de mur réel, pour les salissures et les seuils
    return sol + 0.12


def au_sol(b, t, h, aval):
    """Ouverture t d'un rez-de-chaussée dont le plancher est à h au-dessus du terrain (négatif : enterré). Terrain plus haut que le seuil ou que l'appui : une fenêtre, puis un petit jour, puis rien ;
    pas de porte dans le vide, pas de garage perché, pas de garde-corps au ras du sol."""
    if t == "AVEUGLE" or h < -1.15:
        return "AVEUGLE"
    if h < -0.75:
        return "PETITE"
    if t in PORTES and t != "VITRINE" and (h < -0.35 or h > 2.2 and not aval) or t == "VITRINE" and h < -0.35:
        return "PETITE" if b.gf in ("annexe", "abri") else b.fenetre
    if t in VOITURES and h > 0.5 and not aval and b.gf not in ("annexe", "abri"):
        return b.fenetre                                         # rue en pente : la voiture entre par la travée où le sol arrive au seuil
    return "BAIE" if t in ("PFV", "PFB") and not aval else t


def hautes(w, z):
    """Plus longue partie du mur dont le sommet reste au-dessus de z : (début, fin), ou rien."""
    x = np.linspace(w.s0, w.s1, max(5, int((w.s1 - w.s0) / 0.2)))
    o, mieux, i = [w.haut(v) >= z for v in x], None, 0
    while i < len(x):
        j = i
        while j < len(x) and o[j]:
            j += 1
        if j - i > 1 and (mieux is None or x[j - 1] - x[i] > mieux[1] - mieux[0]):
            mieux = float(x[i]), float(x[j - 1])
        i = max(j, i + 1)
    return mieux


def morceau(w, s0, s1):
    """Le même mur, entre s0 et s1 seulement."""
    m = copy.copy(w)
    m.coins = ("g" if "g" in w.coins and s0 <= w.s0 + 0.01 else "") + ("d" if "d" in w.coins and s1 >= w.s1 - 0.01 else "")
    if w.pente:
        a, e = w.pente
        m.pente = tuple(a + (e - a) * (s - w.s0) / (w.s1 - w.s0) for s in (s0, s1))
    m.s0, m.s1 = s0, s1
    return m


ENTREES = ("PORTE_A", "PORTE_M", "HALL", "COCHERE", "GARAGE")
VOITURES = {"COCHERE", "GARAGE"}
PORTES = ("PORTE_A", "PORTE_M", "HALL", "COCHERE", "GARAGE", "VITRINE", "PFV", "PFB", "BAIE")


def travees(b, larg):
    """Nombre de travées, largeur et marge de chaque côté."""
    pas = getattr(b, "pas", None) or PAS_TRAVEE.get(b.type, CEL)      # b.pas : relevé sur photo (fiche de styles/batiments.json)
    n = max(int(larg / pas + 0.12), int(larg > 2.1 and b.type not in SANS_FENETRE))
    if n < 1:
        return 0, 0, 0
    cw = min(larg / n, pas * 1.1)
    return n, cw, (larg - n * cw) / 2


# ---------- choix des ouvertures ----------
def rez(b, n, w, face):
    """Rez-de-chaussée des grands volumes sans logement (voir grand_volume). Le reste est dans batiments_ouvertures.py."""
    r = np.random.default_rng([b.graine & 0xFFFF, 11, int(w.A[0] * 3) & 0xFFFF])
    ty = b.type
    if ty == "serre":
        return ["SERRE"] * n
    t = ["AVEUGLE"] * n
    if ty in ("hangar", "agricole"):
        if face == "rue" or (face == "jardin" and r.random() < 0.3):
            for k in range(n):
                if (k + b.graine) % (3 if ty == "hangar" else 4) == 1:
                    t[k] = "INDUS" if ty == "hangar" or b.graine % 3 else "GRANGE"
            if n > 2 and "INDUS" in t:
                t[(t.index("INDUS") + 1) % n] = "PORTE_M"
            if n == 1:
                t = ["INDUS"]
        if w.acces and not {"INDUS", "GRANGE"} & set(t):         # un hangar a toujours une porte par où entrer (un sur deux n'en avait pas quand sa façade ne tenait que deux travées)
            t[n // 2] = "INDUS" if ty == "hangar" or b.graine % 3 else "GRANGE"
    elif ty == "eglise" and face == "rue":
        t[n // 2] = "PORTAIL"
    return t


def reglages(b):
    """Choix valables pour tout le bâtiment : fenêtres, balcons, garage, bois des chalets, créneaux."""
    OU.reglages(b)
    b.boisage = np.array([[0.50, 0.36, 0.25], [0.42, 0.29, 0.20], [0.56, 0.43, 0.31], [0.38, 0.30, 0.24], [0.54, 0.37, 0.23]][b.graine % 5])   # bardage des chalets
    b.creneaux = b.type == "fort" and b.p.get("nature") in CRENELES
    if not hasattr(b, "socle"):
        b.socle = b.cadres = False


# ---------- un mur complet ----------
def facade(M, b, w, site, details):
    """Habille le mur w (entre s0 et s1, au-dessus de w.zb, sous w.profil). Pignons et arrières ont leur propre matière (b.mur2) : souvent la pierre ou la brique laissée nue."""
    from batiments_magasins import au_pied, en_pente
    if getattr(b, "pied", 0) and b.type == "immeuble" and b.g.area > 1000 or en_pente(b, w):       # immeuble à boutiques de l'inventaire des magasins, ou boutiques dont le trottoir n'est pas au niveau du plancher
        return au_pied(M, b, w, site, details)
    if w.face == "rue" or w.vu or getattr(b, "mur2", None) in (None, b.mur):
        _facade(M, b, w, site, details)
        return
    garde = b.mur, b.col, b.socle, b.cadres
    b.mur, b.col, b.socle, b.cadres = b.mur2, b.col2, b.socle and b.mur2 in ("enduit", "rustique"), False
    try:
        _facade(M, b, w, site, details)
    finally:
        b.mur, b.col, b.socle, b.cadres = garde


def _facade(M, b, w, site, details, entiere=True):
    larg = w.s1 - w.s0
    hts = [w.haut(w.s0), w.haut(w.s1)] + [q[1] for q in w.profil if w.s0 < q[0] < w.s1]
    zt = min(hts)                                                # ligne d'égout : au-dessus, c'est un pignon
    if max(hts) - zt < 0.35 and not b.plat and DEBORD.get(b.type, 0.4) > 0.25:
        w.abri = zt
    z0, hf = b.z0, b.hf
    if zt - w.zb < 0.05:
        pignon(M, b, w, w.zb)
        return
    if b.type == "commerce":                                     # façades de magasin : domaine à part
        from batiments_magasins import fronton, mur, tranches
        for v in tranches(b, w):
            zt = min(v.haut(s) for s in (v.s0 + 0.005, v.s1 - 0.005, *(q[0] for q in v.profil if v.s0 < q[0] < v.s1)))
            if zt - v.zb > 0.05:
                mur(M, b, v, zt)
            fronton(M, b, v, max(zt, v.zb))
        details += b.libres
        b.libres = []
        return
    n, cw, marge = travees(b, larg)
    if b.type == "serre":
        n, cw, marge = max(1, n), larg / max(1, n), 0
    if entiere and n and w.face != "aveugle" and zt - max(w.zb, z0) < 1.9 and max(hts) - max(w.zb, z0) > 2.5:       # toit qui descend très bas d'un côté : on perce la partie haute
        q = hautes(w, max(w.zb, z0) + 2.4)
        if q and q[1] - q[0] > 2.1:
            for s0, s1 in ((w.s0, q[0]), (q[1], w.s1)):
                if s1 - s0 > 0.02:
                    voile(M, b, morceau(w, s0, s1), w.zb)
            _facade(M, b, morceau(w, *q), site, details, False)
            return
    if n and w.face in ("rue", "jardin") and zt - max(w.zb, z0) < 1.9 and zt - w.sol[1] > 2.15:       # côté bas d'une maison en pente, sous un toit qui descend : ce niveau s'ouvre au ras de son sol
        z0, hf = max(w.sol[1] + 0.1, zt - 2.9), min(2.9, zt - w.sol[1] - 0.1)
    if n == 0 or zt - max(w.zb, z0) < 1.9 or w.face == "aveugle":
        voile(M, b, w, w.zb)
        return
    if b.type in ("hangar", "agricole", "eglise", "fort", "serre"):
        grand_volume(M, b, w, zt, n, cw, marge)
        pignon(M, b, w, zt)
        return
    k0 = max(0, int(math.ceil((w.zb - z0) / hf - 0.12)))         # premier étage visible (mur au-dessus d'un voisin plus bas)
    ne = max(1, int(round((zt - w.zb) / hf)))
    entier = w.s0 - w.profil[0][0] < 0.1 and w.profil[-1][0] - w.s1 < 0.1
    if k0 > 0 and entier and 2.2 <= (zt - w.zb) / ne <= 1.3 * hf:
        h = (zt - w.zb) / ne                                     # tout le mur dépasse d'un voisin : ses étages partent du toit de celui-ci
        z0, k0, k1, w.decale = w.zb - h, 1, 1 + ne, True
    else:
        k1 = max(k0, int((zt - z0) / hf + 0.22))
        bas_seul = k0 == k1 == 0                                 # égout de ce mur plus bas que celui du bâtiment : un rez-de-chaussée moins haut, pas un mur nu
        k1 += bas_seul
        if k1 <= k0:
            voile(M, b, w, w.zb)
            return
        h = (zt - z0) / k1
        if abs(h - hf) > 0.22 * hf and not bas_seul:
            h = hf
        if k0 == 0 and (w.face in ("rue", "jardin") or w.vu) and b.gf in OU.HABITE and zt - z0 - k1 * h > 1.1 and (zt - z0) / (k1 + 1) >= 2.4:
            k1 += 1                                              # aile moins haute que le corps principal : elle a ses propres étages, pas une bande nue de 2 m sous le toit
            h = (zt - z0) / k1
    zfin = z0 + k1 * h
    bas = w.zb if k0 == 0 else None
    if k0 > 0 and z0 + k0 * h - w.zb > 0.03:
        aveugle(M, b, w, w.s0, w.s1, w.zb, z0 + k0 * h)
    boisage = "bois" if b.bardage_bois and k1 > 1 else None
    teinte = b.boisage if boisage else None
    voisin = LI.bouchees(b, w, cw, marge, n, site)
    libre = (lambda t, z: LI.degage(t, voisin, z, ENTREES)) if voisin.max() > -900 else lambda t, z: t       # rien de percé contre le mur d'un voisin
    rangs = {k: libre(OU.rangee(b, w, n, k, k1), z0 + (k + 0.5) * h) for k in range(k0, k1)}
    if k0 == 0:
        aval = en_aval(w, z0)
        types = libre(OU.rangee(b, w, n, 1, max(2, k1)), z0 + 0.5 * h) if aval else rangs[0]
        zr = seuil(w, z0, 0.45 if VOITURES & set(types) else 0.9)                                        # rue en pente : la porte et la vitrine de ce mur s'ouvrent au ras de son trottoir
        if z0 - w.sol[1] > 2.3 and b.type not in ("annexe", "abri"):        # façade aval d'une maison en pente : la rue passe un niveau plus bas
            if w.face == "rue":
                dessous, types = types, libre(OU.rangee(b, w, n, 1, max(2, k1)), z0 + 0.5 * h)
            else:
                dessous = ["AVEUGLE" if t == "BAIE" and k % 2 else b.fenetre if t in PORTES else t for k, t in enumerate(types)]
            nb = max(1, int((z0 - w.sol[1]) / 2.45))
            hb = min(3.1, (z0 - w.sol[1]) / nb)
            dessous = libre(dessous, w.sol[1] + 0.5 * hb)
            bande(M, b, w, w.sol[1], hb, 1, dessous, cw, marge, w.zb)
            abords(b, w, dessous, cw, marge, w.sol[1] + 0.05, hb, details)
            batiments_vie.rez(b, w, dessous, cw, marge, w.sol[1], hb, site)
            if nb > 1:
                bande(M, b, w, w.sol[1] + hb, hb, nb - 1, [b.fenetre if t in PORTES else t for t in dessous], cw, marge, None, 1)
            if z0 - w.sol[1] - nb * hb > 0.03:
                aveugle(M, b, w, w.s0, w.s1, w.sol[1] + nb * hb, z0)
            bas, aval = None, True
        else:
            sols = [w.s0 + marge + (k + 0.5) * cw for k in range(n)]
            types = [au_sol(b, t, w.hsol(s, zr), aval) for s, t in zip(sols, types)]
            abords(b, w, types, cw, marge, zr, h, details)
            batiments_vie.rez(b, w, types, cw, marge, zr, h, site)
        if aval and bas is not None:
            aveugle(M, b, w, w.s0, w.s1, bas, z0)
            bas = None
        k = 1
        if zr == z0 and not boisage and not aval:                # étages identiques au rez-de-chaussée : un seul tenant
            while k < min(k1, 4) and rangs[k] == types:
                k += 1
        bande(M, b, w, zr, h, k, types, cw, marge, bas, int(aval))
        if aval:
            balcons(b, w, types, cw, marge, zr, h, 1, details)
        batiments_vie.etages(b, w, types, cw, marge, z0 + h, h, k - 1)
        if zr < z0:
            aveugle(M, b, w, w.s0, w.s1, zr + h, z0 + h)
        k0 = k
    while k0 < k1:                                               # étages courants, réunis tant qu'ils se ressemblent
        k = k0 + 1
        while k < k1 and rangs[k] == rangs[k0]:
            k += 1
        bande(M, b, w, z0 + k0 * h, h, k - k0, rangs[k0], cw, marge, None, 1, boisage, teinte)
        balcons(b, w, rangs[k0], cw, marge, z0 + k0 * h, h, k - k0, details)
        batiments_vie.etages(b, w, rangs[k0], cw, marge, z0 + k0 * h, h, k - k0)
        k0 = k
    batiments_vie.mur(b, w, zt, h, site)
    if zt - zfin > 0.04:
        aveugle(M, b, w, w.s0, w.s1, zfin, zt, boisage, teinte)
    if combles(M, b, w, max(zt, zfin), h, k1, site, boisage, teinte):
        return
    pignon(M, b, w, max(zt, zfin), boisage, teinte)
    if b.gf in ("village", "maison") and max(hts) - zt > 2.0 and larg > 5:
        s = w.profil[int(np.argmax([q[1] for q in w.profil]))][0]
        if w.s0 + 1.6 < s < w.s1 - 1.6:                          # petite ouverture de comble dans le pignon
            f = lambda u, v: uv_mur(u, v, 1, b.volets, False, b.cadres)
            o = np.array([w.n[0], w.n[1], 0]) * 0.02
            q = [np.array(w.p(s + a, zt + c)) + o for a, c in ((-0.75, -0.1), (0.75, -0.1), (0.75, 1.45), (-0.75, 1.45))]
            M.quad("details", *q, f(0.2, 1.2), f(0.8, 1.2), f(0.8, 1.9), f(0.2, 1.9), b.boisage if boisage else b.col, T["PETITE"] + 32 * MUR[boisage or b.mur])


def combles(M, b, w, z, h, k, site, boisage, teinte):
    """Mur visible d'une rue qui monte encore d'un étage entier au-dessus de son égout le plus bas z (grand pignon, toit d'un seul pan) : cet étage a ses fenêtres là où il tient. Rend faux s'il n'y en a pas."""
    q = hautes(w, z + 0.8 * h) if b.gf in OU.HABITE and (w.face == "rue" or w.vu) and not w.jour else None
    if not q or q[1] - q[0] < 2.4:
        return False
    m = morceau(w, *q)
    n, cw, marge = travees(b, q[1] - q[0])
    e = min(h, min([m.haut(m.s0), m.haut(m.s1)] + [v for s, v in m.profil if m.s0 < s < m.s1]) - z)
    if n < 1 or e < 2.0:
        return False
    t = LI.degage([b.fenetre if v in PORTES or v == "LOGGIA" else v for v in OU.rangee(b, m, n, k, k + 1)], LI.bouchees(b, m, cw, marge, n, site), z + 0.5 * e, ENTREES)
    bande(M, b, m, z, e, 1, t, cw, marge, None, 1, boisage, teinte)
    pignon(M, b, m, z + e, boisage, teinte)
    for s0, s1 in ((w.s0, q[0]), (q[1], w.s1)):
        if s1 - s0 > 0.02:
            pignon(M, b, morceau(w, s0, s1), z, boisage, teinte)
    return True


def grand_volume(M, b, w, zt, n, cw, marge):
    """Hangars, églises, forts, serres : un seul grand niveau. Les commerces sont dans batiments_magasins.py."""
    z0, h = b.z0, zt - b.z0
    if b.type == "serre":
        ns = max(1, int(round(h / 2.4)))
        bande(M, b, w, z0, h / ns, ns, ["SERRE"] * n, cw, marge, w.zb)
        return
    if w.zb > z0 + 0.3:
        aveugle(M, b, w, w.s0, w.s1, w.zb, zt)
        return
    types = rez(b, n, w, w.face)
    if b.type in ("hangar", "agricole") and set(types) != {"AVEUGLE"}:       # les portes s'ouvrent au ras du sol de ce mur-là, pas à la hauteur du plancher : terrain en pente
        if w.sol[1] - w.sol[0] <= 0.5 and abs(z0 - 0.12 - np.mean(w.sol)) > 0.4:
            w.pente = (float(np.mean(w.sol)),) * 2               # pied de mur réel, comme dans seuil()
        pied = [w.hsol(w.s0 + marge + (k + 0.5) * cw, z0) for k in range(n)]
        bas = z0 + 0.12 - float(np.median([p for p, t in zip(pied, types) if t != "AVEUGLE"]))
        if abs(bas - z0) > 0.4 and zt - bas > 2.6 and bas > w.zb:
            pied, z0, h = [p + bas - z0 for p in pied], bas, zt - bas
        types = ["AVEUGLE" if t != "AVEUGLE" and not -0.6 < p < 1.0 else t for p, t in zip(pied, types)]
    hb = min(h, dict(hangar=4.4, agricole=4.2, eglise=4.8, fort=4.0)[b.type])
    bande(M, b, w, z0, hb, 1, types, cw, marge, w.zb)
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
    if getattr(b, "cave", False) and h - hb > 1.9 and w.face != "aveugle":       # cave coopérative : de petites fenêtres hautes, une travée sur deux
        hv = min(3.0, h - hb)
        bande(M, b, w, z, hv, 1, ["PETITE" if k % 2 == n // 2 % 2 else "AVEUGLE" for k in range(n)], cw, marge)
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
    aveugle(M, b, w, w.s0, w.s1, z, zt)


def abords(b, w, types, cw, marge, z0, h, details):
    """Seuils et marches devant les portes, repères de vitrines, stores."""
    for k, t in enumerate(types):
        s = w.s0 + marge + (k + 0.5) * cw
        if t in ENTREES:
            b.abords.append((*map(float, w.p(s, 0)[:2]), float(w.n[0]), float(w.n[1]), t in VOITURES, w.face == "rue" or bool(w.vu)))       # relu par decor_acces : chaque entrée doit être accessible
        if t in ("PORTE_A", "PORTE_M", "HALL", "COCHERE"):
            details.append(("seuil", w, s, z0, 1.25 if t != "COCHERE" else 2.5))
    for t, i, j in groupes(types):
        if t == "VITRINE":
            s0, s1 = w.s0 + marge + i * cw, w.s0 + marge + j * cw
            details.append(("vitrine", w, s0, s1, z0, h))


def balcons(b, w, types, cw, marge, z0, h, etages, details):
    """Balcons saillants des immeubles et des chalets qui en ont ; petits balcons de fer des vieilles rues et balcons déclarés des maisons, un par porte-fenêtre « PFB »."""
    for i, t in enumerate(types):
        if t == "PFB":
            s, d = w.s0 + marge + (i + 0.5) * cw, 0.29 * cw
            for k in range(etages):
                details.append(("balcon", w, max(w.s0 + 0.05, s - d), min(w.s1 - 0.05, s + d), z0 + k * h, 0.6 if b.gf != "maison" else 0.95))
    if not b.balcon or (not w.balcons if b.gf == "immeuble" else w.face == "cote" or w.seconde or w.decale):
        return
    if b.type == "chalet":
        G = [("BAIE", 0, len(types))] if b.gf == "immeuble" or b.face_balcon == w.face else []
    elif b.gf == "immeuble" and not b.loggias:
        G = [g for g in groupes(types) if g[0] == "BAIE"]
    else:
        return
    for t, i, j in G:
        s0, s1 = w.s0 + marge + i * cw - 0.15, w.s0 + marge + j * cw + 0.15
        for k in range(etages):
            details.append(("balcon", w, max(w.s0, s0), min(w.s1, s1), z0 + k * h))
