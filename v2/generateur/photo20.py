"""Photo aérienne de l'IGN à 20 cm par pixel, gardée le temps du calcul d'un bloc : couleur et matière des toits (batiments_preuves.py).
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
