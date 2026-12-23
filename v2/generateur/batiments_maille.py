"""Maillage des bâtiments : accumulation des triangles et codage de uv et sty.

sty (1 octet) = type + 32 x matière. Types : voir T ; matières : batiments_styles.MUR pour un mur, TOIT pour un toit.
uv d'un mur (valeurs du fichier, au 1/64) :
  u = 32 x (couleur des menuiseries (0..15) + 16 si mélange) + 2 + abscisse en travées (29 au plus) - 512
  v = 8 x drapeau (0..127) + 2 + hauteur en étages - 512, drapeau = nombre de travées (0..31) + 32 si soubassement peint + 64 si encadrements clairs
  mélange : le jeu choisit lui-même l'ouverture de chaque travée (voir programme() dans batiments_facades.py et ouverture() dans batiments_fs.glsl),
  ce qui permet de dessiner toute une façade avec deux triangles.
  Une travée fait environ 3 m, un étage environ 2,9 m. Hors des travées 0..n et sous l'étage 0, le mur est aveugle.
uv d'un toit, d'une génoise, d'un garde-corps ou d'une surface unie : mètres.
Mur aveugle (type 0) : v = hauteur au-dessus du sol / 2,9, même en pente : le jeu y pose la salissure du pied de mur et le soubassement.
Couleur : la carte graphique lit la teinte du bâtiment au 3e sommet de chaque triangle. Sur un mur abrité par un débord, le vert des sommets du bas
est abaissé de (hauteur du rectangle) / 29 : l'écart entre les deux donne au jeu la distance au toit, donc l'ombre douce sous le débord.
Près d'un angle rentrant, le rouge des sommets du coin est abaissé de COIN : l'ombre se referme vers le coin."""
import numpy as np

T = dict(AVEUGLE=0, FVB=1, PFV=2, FVR=3, BAIE=4, PETITE=5, PORTE_A=6, PORTE_M=7, GARAGE=8, COCHERE=9, VITRINE=10, IMM=11, LOGGIA=12, HALL=13, ECOLE=14, VITRAIL=15, PORTAIL=16,
         GRANGE=17, PIERRE=18, INDUS=19, RUE=20, MEURTRIERE=21, SERRE=22, COUR=23, OCULUS=24, GENOISE=25, GARDE=26, GARDE_VERRE=27, UNI=28, ONDE=29, MIROIR=30, TOIT=31)
CEL, ETAGE = 3.0, 2.9
COIN = 0.16                                                    # abaissement du rouge dans un angle rentrant (même valeur dans batiments_fs.glsl)


class Maille:
    """Triangles d'un bâtiment, par couche."""

    def __init__(self):
        self.d = {}
        self.marque, self.compte = "", {}                       # nombre de triangles par ouvrage, pour le journal

    def tri(self, couche, P, uv, col, sty):
        """P (n, 3, 3), uv (n, 3, 2), une couleur (ou une par sommet, (n, 3, 3)) et un style pour tout le lot."""
        P = np.asarray(P, float).reshape(-1, 3, 3)
        if len(P):
            d = self.d.setdefault(couche, ([], [], [], []))
            self.compte[self.marque] = self.compte.get(self.marque, 0) + len(P)
            d[0].append(P)
            d[1].append(np.asarray(uv, float).reshape(-1, 3, 2))
            d[2].append(np.broadcast_to(np.asarray(col, float), (len(P), 3, 3)))
            d[3].append(np.full(len(P), sty, np.uint8))

    def quad(self, couche, a, b, c, d, ua, ub, uc, ud, col, sty, bas=None, coin=""):
        """Quadrilatère a, b (bas), c, d (haut). bas : couleur codée des sommets a et b. coin : « g » ou « d » si ce côté touche un angle rentrant.
        Le dernier sommet de chaque triangle porte toujours la vraie teinte."""
        if bas is None and not coin:
            self.tri(couche, [[a, b, c], [a, c, d]], [[ua, ub, uc], [ua, uc, ud]], col, sty)
            return
        ca = cb = np.asarray(col if bas is None else bas, float)
        cc = cd = np.asarray(col, float)
        sombre = lambda k: np.array([max(0.0, k[0] - COIN), k[1], k[2]])
        if coin == "d":                                          # côté b-c dans le coin : la teinte se lit en d
            cb, cc = sombre(cb), sombre(cc)
            self.tri(couche, [[b, c, d], [a, b, d]], [[ub, uc, ud], [ua, ub, ud]], [[cb, cc, cd], [ca, cb, cd]], sty)
            return
        if coin == "g":                                          # côté a-d dans le coin : la teinte se lit en c
            ca, cd = sombre(ca), sombre(cd)
        self.tri(couche, [[a, b, c], [d, a, c]], [[ua, ub, uc], [ud, ua, uc]], [[ca, cb, cc], [cd, ca, cc]], sty)

    def boite(self, couche, c, s, cap, col, sty, faces=10, haut=False):
        """Boîte centrée en c (x, y, z du centre), dimensions s, tournée de cap, en style uni.
        faces : 8 triangles = côtés seuls, 10 = avec le dessus, 12 = avec le dessous. haut : v compté depuis le sommet, négatif (couronnement de cheminée)."""
        from contexte import boite
        P = boite(c, s, cap)[:faces]
        n = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0])
        ca, sa = np.cos(cap), np.sin(cap)
        x, y = P[..., 0] * ca + P[..., 1] * sa, -P[..., 0] * sa + P[..., 1] * ca
        plat = np.abs(n[:, 2]) > 0.7 * np.linalg.norm(n, axis=1)
        fx = np.abs(n[:, 0] * ca + n[:, 1] * sa) > np.abs(-n[:, 0] * sa + n[:, 1] * ca)
        o = np.array([x.min(), y.min(), P[..., 2].min()])
        u = np.where((fx & ~plat)[:, None], y - o[1], x - o[0])
        v = np.where(plat[:, None], y - o[1], P[..., 2] - o[2])
        if haut:
            v = np.where(plat[:, None], -0.01, P[..., 2] - P[..., 2].max() - 0.01)
        self.tri(couche, P, np.stack([u, v], -1), col, sty)

    def rendu(self):
        return {k: tuple(np.concatenate(v) for v in d) for k, d in self.d.items()}


def uv_mur(u, v, n=31, volets=0, socle=False, cadres=False, melange=False):
    """Codage d'un point de mur : u en travées (>= -2), v en étages (-2..5,9)."""
    return (u + 2 + 32 * (volets + 16 * bool(melange)) - 512, min(max(v, -1.98), 5.97) + 2 + 8 * (min(n, 31) + 32 * bool(socle) + 64 * bool(cadres)) - 512)
