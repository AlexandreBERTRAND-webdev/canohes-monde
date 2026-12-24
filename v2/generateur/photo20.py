"""Photo aérienne de l'IGN à 20 cm par pixel, gardée le temps du calcul d'un bloc : couleur et matière des toits (batiments_preuves.py). Et les outils de couleur en Lab.
Neuf images JPEG de 800 m au plus dans <données du bloc>/v_photo20/, marge comprise, lues à la demande (deux ouvertes à la fois : 96 Mo)."""
import io, os, sys, time, urllib.parse
from collections import OrderedDict
import numpy as np

PX, COTE, MARGE, T = 0.2, 2000, 150, 4000                      # m par pixel, bloc, marge, côté d'une image en pixels
N = int((COTE + 2 * MARGE) / PX)
COUCHE = "ORTHOIMAGERY.ORTHOPHOTOS"


def _nom(D, r, c):
    return os.path.join(D, "v_photo20", f"{r}_{c}.jpg")


def telecharge(D, XO, YO):
    """Télécharge ce qui manque, une image à la fois. Appelé par donnees.py ; ici en secours pour des données plus anciennes."""
    from PIL import Image
    sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
    import fetch
    os.makedirs(os.path.join(D, "v_photo20"), exist_ok=True)
    for r in range(0, N, T):
        for c in range(0, N, T):
            f, h, l = _nom(D, r // T, c // T), min(T, N - r), min(T, N - c)
            if os.path.exists(f):
                continue
            x0, y1 = XO - MARGE + c * PX, YO + COTE + MARGE - r * PX
            p = dict(SERVICE="WMS", VERSION="1.3.0", REQUEST="GetMap", LAYERS=COUCHE, STYLES="", CRS="EPSG:2154", BBOX=f"{x0:.1f},{y1 - h * PX:.1f},{x0 + l * PX:.1f},{y1:.1f}", WIDTH=l, HEIGHT=h, FORMAT="image/jpeg")
            for essai in range(6):
                try:
                    o = fetch.get(fetch.WMSR + "?" + urllib.parse.urlencode(p))
                    with Image.open(io.BytesIO(o)) as im:
                        im.load()
                        assert im.size == (l, h), im.size
                    break
                except Exception as e:
                    print("photo à 20 cm : nouvel essai", essai, e, file=sys.stderr); time.sleep(5 * 2 ** essai)
            else:
                raise RuntimeError("photo à 20 cm indisponible")
            with open(f + ".part", "wb") as s:
                s.write(o)
            os.replace(f + ".part", f)


class Photo:
    """Lecture par points ou par fenêtre, en coordonnées du bloc."""

    def __init__(self, D, garde=2):
        self.D, self.garde, self.ouvertes = D, garde, OrderedDict()

    def _image(self, k):
        if k not in self.ouvertes:
            from PIL import Image
            with Image.open(_nom(self.D, *k)) as im:
                self.ouvertes[k] = np.asarray(im.convert("RGB"))
            while len(self.ouvertes) > self.garde:
                self.ouvertes.popitem(last=False)
        self.ouvertes.move_to_end(k)
        return self.ouvertes[k]

    def points(self, X, Y):
        """Couleurs (n, 3) en octets aux points donnés."""
        r = np.clip(((COTE + MARGE - np.asarray(Y)) / PX).astype(int), 0, N - 1)
        c = np.clip(((np.asarray(X) + MARGE) / PX).astype(int), 0, N - 1)
        res, k = np.zeros((len(r), 3), np.uint8), (r // T) * 100 + c // T
        for v in np.unique(k):
            m = k == v
            res[m] = self._image((int(v) // 100, int(v) % 100))[r[m] % T, c[m] % T]
        return res

    def fenetre(self, x0, y0, x1, y1):
        """Morceau d'image (h, l, 3) couvrant le rectangle, et coordonnées de son coin nord-ouest."""
        r0, r1 = (int(np.clip(v, 0, N)) for v in ((COTE + MARGE - y1) / PX, (COTE + MARGE - y0) / PX + 1))
        c0, c1 = (int(np.clip(v, 0, N)) for v in ((x0 + MARGE) / PX, (x1 + MARGE) / PX + 1))
        A = np.zeros((max(0, r1 - r0), max(0, c1 - c0), 3), np.uint8)
        if A.size:
            for i in range(r0 // T, (r1 - 1) // T + 1):
                for j in range(c0 // T, (c1 - 1) // T + 1):
                    a, b, d, e = max(r0, i * T), min(r1, i * T + T), max(c0, j * T), min(c1, j * T + T)
                    A[a - r0:b - r0, d - c0:e - c0] = self._image((i, j))[a - i * T:b - i * T, d - j * T:e - j * T]
        return A, c0 * PX - MARGE, COTE + MARGE - r0 * PX


# ---------- couleurs ----------
def lab(rvb):
    """sRGB 0..1 (n, 3) vers Lab D65."""
    c = np.asarray(rvb, float).reshape(-1, 3)
    l = np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
    x = l @ np.array([[0.4124564, 0.2126729, 0.0193339], [0.3575761, 0.7151522, 0.1191920], [0.1804375, 0.0721750, 0.9503041]]) / np.array([0.95047, 1.0, 1.08883])
    f = np.where(x > 0.008856, np.cbrt(x), 7.787 * x + 16 / 116)
    return np.column_stack([116 * f[:, 1] - 16, 500 * (f[:, 0] - f[:, 1]), 200 * (f[:, 1] - f[:, 2])])


def rvb(m):
    """Une couleur Lab vers sRGB 0..1."""
    f = (m[0] + 16) / 116
    f = np.array([f + m[1] / 500, f, f - m[2] / 200])
    x = np.where(f > 6 / 29, f ** 3, 3 * (6 / 29) ** 2 * (f - 4 / 29)) * [0.95047, 1.0, 1.08883]
    l = np.array([[3.2404542, -1.5371385, -0.4985314], [-0.9692660, 1.8760108, 0.0415560], [0.0556434, -0.2040259, 1.0572252]]) @ x
    return np.clip(np.where(l <= 0.0031308, 12.92 * l, 1.055 * np.maximum(l, 1e-9) ** (1 / 2.4) - 0.055), 0, 1)


def francs(A):
    """Pixels Lab ni à l'ombre ni couverts de végétation."""
    return (A[:, 0] > 35) & ~((A[:, 1] < -4) & (A[:, 2] > 4))


def ombre(m, plaine):
    """Dominante corrigée qui n'est que de l'ombre ou un arbre : sombre et bleue. Une tuile à l'ombre garde du rouge ; en montagne, un gris bleu sombre sans rouge est de l'ardoise."""
    return m[0] < 50 and (m[1] > 4 and m[2] < 3 or plaine and m[2] < -4 or m[1] < -4)


def cuites(A):
    """Pixels Lab de tuile ou de carreau de terre cuite."""
    return (A[:, 0] > 35) & (A[:, 1] > 4) & (A[:, 2] > 6) & (np.hypot(A[:, 1], A[:, 2]) > 11)


def ecarts(A, m, clarte=0.5):
    """Distance de chaque pixel à la couleur m, la clarté comptant peu (un même toit a un pan clair et un pan sombre)."""
    return np.sqrt((((A - m) * [clarte, 1, 1]) ** 2).sum(1))


def dominante(A):
    """Couleur dominante (Lab) et nombre de pixels francs, ni à l'ombre ni verts (0 si le toit est presque tout à l'ombre ou sous un arbre) : on écarte l'ombre et le vert,
    puis on garde le paquet le plus serré autour de la médiane."""
    A = np.asarray(A, float).reshape(-1, 3)
    if not len(A):
        return None, 0
    k = francs(A)
    n = int(k.sum())
    if n >= max(8, 0.15 * len(A)):
        A = A[k]
        h = np.percentile(A[:, 0], 85)
        k = A[:, 0] > h - 28                                     # moitié à l'ombre d'un voisin : la partie au soleil fait foi
        if k.sum() >= max(8, 0.2 * len(A)):
            A = A[k]
    else:
        n = 0
    m = np.median(A, 0)
    for _ in range(3):
        d = ecarts(A, m)
        m = np.median(A[d <= max(6, np.percentile(d, 60))], 0)
    return m, n


class Lecture:
    """Ce que la photo dit d'un toit (Lab corrigé). coul : dominante au soleil ; npx : pixels francs, 0 si rien n'est sûr ; moy : moyenne, versants à l'ombre compris, sans la végétation ; bas : clarté du cinquième le plus sombre ;
    part : part du toit qui a la couleur dominante ; cuit, pcuit : dominante des seuls pixels de terre cuite, et leur part ; vert : part de végétation ; uni, puni : médiane de tout, et sa part."""
    __slots__ = ("coul", "npx", "moy", "bas", "part", "cuit", "pcuit", "vert", "uni", "puni", "n")

    def __init__(self, A):
        A = np.asarray(A, float).reshape(-1, 3)
        self.coul, self.npx = dominante(A)
        v = (A[:, 1] < -4) & (A[:, 2] > 4)
        self.n, self.vert, self.uni = len(A), float(v.mean()), np.median(A, 0)
        self.puni = float((ecarts(A, self.uni) < 8).mean())
        B = A[~v] if (~v).sum() >= 8 else A
        self.moy, self.bas, self.part = B.mean(0), float(np.percentile(B[:, 0], 20)), float((ecarts(B, self.coul, 0.3) < 8).mean())
        c = cuites(B)
        self.pcuit = float(c.mean())
        self.cuit = dominante(B[c])[0] if c.sum() >= 8 else None

    @classmethod
    def supposee(cls, m, moy):
        """Lecture d'un toit que la photo ne montre pas, d'après ses voisins."""
        l = cls(np.tile(np.asarray(m, float), (8, 1)))
        l.npx, l.n, l.moy, l.bas = 0, 0, np.asarray(moy, float), float(moy[0])
        return l
