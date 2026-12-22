"""Dessine l'atlas de feuillages du jeu (outil lancé une fois, à la main, aucune image extérieure).
Usage : python v2/generateur/nature_feuillage.py
Écrit v2/jeu/public/textures/nature/feuilles.jpg (couleur, débordée sous la transparence) et feuilles_a.png (découpe), 4 x 4 cases de 256 px.
Chaque case est une petite branche vue de face, faite de vraies feuilles dessinées une à une. L'ordre des cases est repris dans arbres_modeles.js."""
import math, os
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi

ICI = os.path.dirname(os.path.abspath(__file__))
DEST = os.path.join(os.path.dirname(ICI), "jeu", "public", "textures", "nature")
CASE, SUR = 256, 4                                             # taille d'une case, suréchantillonnage
T = CASE * SUR


class Toile:
    """Une case dessinée en grand, repère -1..1, y vers le haut."""

    def __init__(self, graine):
        self.im = Image.new("RGBA", (T, T), (0, 0, 0, 0))
        self.d = ImageDraw.Draw(self.im)
        self.r = np.random.default_rng(graine)

    def px(self, P):
        return [((x * 0.5 + 0.5) * T, (0.5 - y * 0.5) * T) for x, y in P]

    def poly(self, P, c):
        self.d.polygon(self.px(P), fill=tuple(int(np.clip(v, 0, 1) * 255) for v in c) + (255,))

    def trait(self, P, c, l):
        self.d.line(self.px(P), fill=tuple(int(np.clip(v, 0, 1) * 255) for v in c) + (255,), width=max(1, int(l * T / 2)), joint="curve")

    def feuille(self, x, y, a, L, w, c, forme="ovale", pli=0.12):
        """Feuille posée en (x, y), direction a, longueur L, largeur w : deux moitiés de clarté différente et une nervure."""
        t = np.linspace(0, 1, 9)
        if forme == "ovale":
            b = np.sin(np.pi * t ** 0.85) ** 0.8
        elif forme == "lance":
            b = np.sin(np.pi * t ** 0.7) ** 1.1
        elif forme == "aiguille":
            b = np.where(t < 0.92, 1.0, 0.3)
        else:                                                  # lobée (platane, vigne) : contour denté
            t = np.linspace(0, 1, 13)
            b = np.array([0.05, 0.75, 0.6, 1.0, 0.72, 1.05, 0.7, 0.8, 0.5, 0.62, 0.3, 0.25, 0.0])
        ca, sa = math.cos(a), math.sin(a)
        courbe = self.r.normal(0, 0.12) * L
        axe = np.column_stack([t * L, courbe * np.sin(np.pi * t)])
        h = np.vstack([axe + np.column_stack([0 * t, b * w / 2]), axe[::-1]]); g = np.vstack([axe - np.column_stack([0 * t, b * w / 2]), axe[::-1]])
        R = np.array([[ca, sa], [-sa, ca]])
        c = np.asarray(c, float); cote = 1 if sa > 0 else -1
        self.poly(h @ R + [x, y], c * (1 + pli * cote)); self.poly(g @ R + [x, y], c * (1 - pli * cote))
        if forme not in ("aiguille",) and w > 0.04:
            self.trait(axe @ R + [x, y], c * 1.22, 0.006)

    def rend(self):
        a = np.asarray(self.im, np.float32) / 255
        a[..., :3] *= a[..., 3:]
        b = a.reshape(CASE, SUR, CASE, SUR, 4).mean((1, 3))
        al = b[..., 3]
        c = b[..., :3] / np.maximum(al[..., None], 1e-4)
        ok = al > 0.35                                         # couleur débordée dans le vide : pas de liseré clair ou noir
        i = ndi.distance_transform_edt(~ok, return_distances=False, return_indices=True)
        c = c[i[0], i[1]]
        moy = c[ok].mean(0)
        flou = np.clip(ndi.distance_transform_edt(~ok) / 14, 0, 1)[..., None]
        return c * (1 - flou) + moy * flou, al


def vert(r, base, var=0.12, jaune=0.08):
    c = np.array(base) * (1 + r.normal(0, var))
    return c * [1 + r.normal(0, jaune), 1, 1 - abs(r.normal(0, jaune))]


def grappe(graine, base, n, L, w, forme="ovale", rayon=0.8, desordre=0.7, rameaux=7, bois=(0.24, 0.18, 0.12), creux=0.0, fruit=None, bas=0.0):
    """Bouquet arrondi : rameaux depuis le centre, feuilles sombres au fond, claires devant."""
    t = Toile(graine); r = t.r
    bouts = []
    for k in range(rameaux):
        a = 2 * math.pi * (k + r.uniform(-0.3, 0.3)) / rameaux; R = rayon * r.uniform(0.75, 1.0)
        P = [(0, 0), (0.5 * R * math.cos(a + 0.2), 0.5 * R * math.sin(a + 0.2)), (R * math.cos(a), R * math.sin(a))]
        t.trait(P, bois, 0.018); bouts.append((a, R))
    for k in range(n):
        q = k / n                                              # 0 au fond, 1 devant
        a0, R = bouts[r.integers(len(bouts))]
        s = r.uniform(creux, 1.0) ** 0.6
        x, y = s * R * math.cos(a0) + r.normal(0, 0.13), s * R * math.sin(a0) + r.normal(0, 0.13)
        m = math.hypot(x, y)
        if m > rayon:
            x, y = x * rayon / m, y * rayon / m
        a = math.atan2(y, x) + r.normal(0, desordre) - bas
        l = L * r.uniform(0.7, 1.15)
        lum = (0.42 + 0.58 * q) * (0.86 + 0.14 * y / rayon)
        k_ = min(1, 0.97 / max(1e-3, math.hypot(x + l * math.cos(a), y + l * math.sin(a))))
        t.feuille(x * k_, y * k_, a, l * k_, w * r.uniform(0.8, 1.15), vert(r, base) * lum, forme)
        if fruit and q > 0.6 and r.random() < fruit[1]:
            t.d.ellipse([*t.px([(x - 0.045, y + 0.045)])[0], *t.px([(x + 0.045, y - 0.045)])[0]], fill=tuple(int(v * 255) for v in fruit[0]) + (255,))
    return t.rend()


def aiguilles(graine, base, touffes, L, n):
    """Pin : bouquets d'aiguilles en étoile au bout des rameaux."""
    t = Toile(graine); r = t.r
    for k in range(touffes):
        q = k / touffes; a = r.uniform(0, 2 * math.pi); m = 0.62 * math.sqrt(r.random())
        x, y = m * math.cos(a), m * math.sin(a)
        t.trait([(0, 0), (x, y)], (0.27, 0.19, 0.13), 0.02)
        a0 = math.atan2(y, x)
        for j in range(n):
            b = a0 + r.normal(0, 0.95); l = L * r.uniform(0.7, 1.1)
            t.feuille(x, y, b, l, 0.013, vert(r, base, 0.16) * (0.45 + 0.6 * q) * (0.9 + 0.2 * math.sin(b)), "aiguille")
    return t.rend()


def sapin(graine, base):
    """Rameau de sapin vu de dessus : axe, rameaux secondaires, aiguilles courtes. Pointe vers +x, attache en x = -1."""
    t = Toile(graine); r = t.r
    for couche in range(2):
        lum = 0.6 if couche == 0 else 1.0
        for k in range(22):
            s = k / 21
            for cote in (-1, 1):
                x0 = -0.96 + 1.75 * s; l = (0.86 * (1 - s) ** 0.75 + 0.1) * r.uniform(0.82, 1.05); a = cote * r.uniform(0.75, 1.0)
                x1, y1 = x0 + l * math.cos(a), l * math.sin(a) + (0.03 if couche else -0.03)
                t.trait([(x0, 0), (x1, y1)], (0.25, 0.2, 0.13), 0.012)
                m = max(4, int(l * 46))
                for j in range(m):
                    u = j / m; x, y = x0 + (x1 - x0) * u, y1 * u
                    for d in (-1, 1):
                        t.feuille(x, y, a + d * r.uniform(0.7, 1.1), 0.075 * r.uniform(0.8, 1.2), 0.016, vert(r, base, 0.1) * lum * (0.75 + 0.35 * u), "aiguille")
    t.trait([(-1, 0), (0.75, 0)], (0.3, 0.22, 0.15), 0.022)
    return t.rend()


def ecailles(graine, base):
    """Cyprès : flammèches verticales serrées."""
    t = Toile(graine); r = t.r
    for k in range(420):
        q = k / 420; x = r.normal(0, 0.36); y = r.uniform(-0.95, 0.72)
        if abs(x) > 0.86 - 0.35 * abs(y):
            x *= 0.6
        for j in range(4):
            t.feuille(x + r.normal(0, 0.02), y + 0.05 * j, math.pi / 2 + r.normal(0, 0.45), 0.13, 0.03, vert(r, base, 0.13) * (0.4 + 0.65 * q), "lance")
    return t.rend()


def palme(graine, base):
    """Palme : axe de gauche à droite, folioles fines qui retombent un peu."""
    t = Toile(graine); r = t.r
    for k in range(64):
        s = k / 63
        for cote in (-1, 1):
            x = -0.8 + 1.65 * s; l = (0.25 + 0.75 * math.sin(math.pi * min(1, s * 0.9 + 0.08))) * 0.78 * r.uniform(0.9, 1.05)
            a = cote * (1.15 - 0.55 * s) + r.normal(0, 0.05)
            t.feuille(x, 0, a, l, 0.034, vert(r, base, 0.12) * (0.75 + 0.3 * r.random()), "lance")
    t.trait([(-1, 0), (0.85, 0)], (0.5, 0.47, 0.26), 0.028)
    return t.rend()


def touffe(graine, bases, n, L, w, plume=None, evas=0.35):
    """Herbes hautes ou cannes : lames qui partent du bas de la case."""
    t = Toile(graine); r = t.r
    for k in range(n):
        q = k / n; x = r.normal(0, 0.3) * (1 if evas < 0.5 else 1.2); a = math.pi / 2 - x * evas * 1.6 + r.normal(0, evas * 0.45); l = L * r.uniform(0.55, 1.0)
        c = vert(r, bases[r.integers(len(bases))], 0.12) * (0.5 + 0.55 * q)
        p = np.array([(x * 0.55, -1.0), (x * 0.55 + 0.5 * l * math.cos(a), -1 + 0.55 * l * math.sin(a)), (x * 0.55 + l * math.cos(a) * 1.25, -1 + l * math.sin(a))])
        s = np.linspace(0, 1, 8)[:, None]; B = (1 - s) ** 2 * p[0] + 2 * s * (1 - s) * p[1] + s ** 2 * p[2]
        B = np.clip(B, -0.98, 0.98); nn = np.gradient(B, axis=0); nn = np.column_stack([-nn[:, 1], nn[:, 0]]) / (np.linalg.norm(nn, axis=1)[:, None] + 1e-6)
        lw = (w * (1 - s) ** 0.6)
        t.poly(np.vstack([B + nn * lw / 2, (B - nn * lw / 2)[::-1]]), c)
        if plume and r.random() < plume[1]:
            for j in range(14):
                t.feuille(B[-1, 0] + r.normal(0, 0.02), B[-1, 1] - j * 0.016, a + r.normal(0, 0.5), 0.09, 0.02, np.array(plume[0]) * r.uniform(0.8, 1.1), "lance")
        if plume and plume[1] > 0.5:                           # canne : feuilles longues en épi le long de la tige
            for j in range(9):
                u = B[min(7, 1 + j * 6 // 8)]
                t.feuille(u[0], u[1], a + (-1) ** j * r.uniform(0.5, 1.0), 0.3, 0.045, c * r.uniform(0.9, 1.2), "lance")
    return t.rend()


def ecorce(graine):
    """Écorce : fibres verticales, se répète en largeur."""
    r = np.random.default_rng(graine)
    b = ndi.gaussian_filter(r.normal(size=(CASE, CASE)), (22, 2.2), mode="wrap"); f = ndi.gaussian_filter(r.normal(size=(CASE, CASE)), (5, 1.0), mode="wrap")
    v = 0.62 + 0.2 * b / b.std() * 0.6 + 0.12 * f / f.std() * 0.5
    return np.clip(v[..., None] * np.array([0.66, 0.56, 0.46]), 0.05, 1), np.ones((CASE, CASE))


def main():
    os.makedirs(DEST, exist_ok=True)
    cases = [
        grappe(1, (0.42, 0.56, 0.21), 760, 0.15, 0.088),                                                  # 0 feuillu clair (chêne pubescent, hêtre, peuplier)
        grappe(2, (0.37, 0.45, 0.24), 620, 0.145, 0.075, rameaux=9),                                      # 1 chêne vert, chêne liège
        grappe(3, (0.44, 0.57, 0.22), 460, 0.2, 0.2, "lobe", rameaux=8),                                  # 2 platane
        grappe(4, (0.52, 0.57, 0.42), 560, 0.21, 0.042, "lance", rameaux=10, desordre=0.8),               # 3 olivier
        aiguilles(5, (0.40, 0.50, 0.22), 34, 0.36, 46),                                                   # 4 pin
        sapin(6, (0.24, 0.35, 0.20)),                                                                     # 5 sapin
        ecailles(7, (0.25, 0.35, 0.19)),                                                                  # 6 cyprès
        palme(8, (0.42, 0.52, 0.24)),                                                                     # 7 palme
        grappe(9, (0.44, 0.58, 0.18), 150, 0.31, 0.30, "lobe", rameaux=8, rayon=0.85),                    # 8 vigne
        grappe(10, (0.47, 0.54, 0.36), 420, 0.3, 0.045, "lance", rameaux=8, bas=0.6),                     # 9 eucalyptus, mimosa
        grappe(11, (0.42, 0.57, 0.23), 360, 0.27, 0.075, "lance", rameaux=8, fruit=((0.93, 0.55, 0.26), 0.05)),  # 10 fruitier
        grappe(12, (0.46, 0.50, 0.30), 780, 0.11, 0.032, "lance", rameaux=14, creux=0.2),                 # 11 buisson de garrigue
        touffe(13, [(0.56, 0.60, 0.27), (0.70, 0.64, 0.36), (0.46, 0.56, 0.22)], 150, 1.75, 0.032),       # 12 herbe haute
        touffe(14, [(0.44, 0.55, 0.27), (0.52, 0.58, 0.30)], 26, 1.85, 0.035, ((0.80, 0.73, 0.55), 0.7), 0.12),  # 13 canne de Provence
        touffe(15, [(0.78, 0.69, 0.42), (0.70, 0.60, 0.36), (0.62, 0.60, 0.32)], 130, 1.7, 0.026, ((0.82, 0.70, 0.45), 0.3)),  # 14 herbe sèche à épis
        ecorce(16)]                                                                                       # 15 écorce
    C = np.zeros((CASE * 4, CASE * 4, 3), np.float32); A = np.zeros((CASE * 4, CASE * 4), np.float32)
    for k, (c, a) in enumerate(cases):
        y, x = (k // 4) * CASE, (k % 4) * CASE
        C[y:y + CASE, x:x + CASE] = c; A[y:y + CASE, x:x + CASE] = a
    Image.fromarray(np.uint8(np.clip(C, 0, 1) * 255)).save(os.path.join(DEST, "feuilles.jpg"), quality=86, optimize=True, subsampling=0)
    Image.fromarray(np.uint8(np.clip(A, 0, 1) * 255)).save(os.path.join(DEST, "feuilles_a.png"), optimize=True)


if __name__ == "__main__":
    main()
