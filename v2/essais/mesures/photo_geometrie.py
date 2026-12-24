"""Optique des photos de rue : passer d'une direction du terrain à un pixel, et redresser une photo en vue droite ou en façade plate à l'échelle.
Repère du terrain : Lambert-93, z en mètres. Cap photo : degrés, 0 = nord, sens des aiguilles (Panoramax).
Trois optiques : « tour » (panorama équirectangulaire), « large » (GoPro grand angle, r = f * angle), « droite » (objectif ordinaire).
La même fonction sert aux photos réelles et aux captures du jeu (objectif « droite »)."""
import math
import numpy as np

# champ horizontal en degrés. HERO5 : 92 (valeur du catalogue), vérifié en superposant les bâtiments de la BD TOPO ; les 122 degrés de la fiche constructeur donnent des façades deux fois trop petites
OPTIQUES = {"HERO5 Black": ("large", 92), "FDR-X3000": ("large", 92), "Max": ("tour", 360), "sogefi": ("droite", 75)}


def optique(appareil, angle, auteur=None):
    if angle == 360:
        return "tour", 360.0
    if auteur == "sogefi sig":
        return OPTIQUES["sogefi"]
    if appareil in OPTIQUES and OPTIQUES[appareil][0] == "large":
        return OPTIQUES[appareil]
    return "droite", float(angle) if angle and angle == angle and angle > 20 else 70.0


def cap_centre(cap, auteur):
    """Cap du milieu de l'image. Les panoramas de la voiture de l'IGN (compte ign_majec) donnent le cap de la route, alors que l'avant de la voiture est à un quart de l'image à droite du milieu."""
    return (cap - 90) % 360 if str(auteur).startswith("ign_majec") else cap


class Photo:
    """Une image et sa pose : x, y, z de l'objectif, cap et tangage (degrés, positif vers le haut), roulis."""

    def __init__(self, img, x, y, z, cap, genre, champ, tangage=0.0, roulis=0.0):
        self.img = np.asarray(img); self.H, self.W = self.img.shape[:2]
        self.p = np.array([x, y, z], float); self.genre, self.champ = genre, math.radians(champ)
        a, t, r = math.radians(cap), math.radians(tangage), math.radians(roulis)
        av = np.array([math.sin(a) * math.cos(t), math.cos(a) * math.cos(t), math.sin(t)]); dr = np.array([math.cos(a), -math.sin(a), 0]); ha = np.cross(dr, av)
        self.R = np.stack([dr * math.cos(r) + ha * math.sin(r), ha * math.cos(r) - dr * math.sin(r), av])         # droite, haut, avant

    def pixel(self, D):
        """Directions (n, 3) du terrain : colonnes, lignes, angle avec l'axe (radians)."""
        c = np.asarray(D, float) @ self.R.T; r, u, f = c[..., 0], c[..., 1], c[..., 2]; h = np.hypot(r, u); th = np.arctan2(h, f)
        if self.genre == "tour":
            return self.W * (0.5 + np.arctan2(r, f) / (2 * math.pi)), self.H * (0.5 - np.arctan2(u, np.hypot(r, f)) / math.pi), np.zeros_like(th)
        if self.genre == "large":
            k = self.W / self.champ * th / np.maximum(h, 1e-9)
        else:
            k = np.where(f > 1e-3, self.W / 2 / math.tan(self.champ / 2) / np.maximum(f, 1e-3), 1e9)
        return self.W / 2 + r * k, self.H / 2 - u * k, th

    def lit(self, D):
        """Couleurs dans les directions D (h, l, 3) ; hors de l'image : noir. Rend aussi le masque des pixels vus."""
        from scipy.ndimage import map_coordinates
        x, y, th = self.pixel(D); ok = (x >= 0) & (x < self.W - 1) & (y >= 0) & (y < self.H - 1) & (th < math.radians(88))
        if self.genre == "tour":
            x = np.mod(x, self.W); ok = (y >= 0) & (y < self.H - 1)
        pas = max(1.0, float(np.median(np.hypot(np.diff(x, axis=1)[:, :], np.diff(y, axis=1)))) if x.shape[1] > 1 else 1.0)
        img = self.img
        if pas > 1.6:                                            # image réduite : moyenne d'abord, sinon les détails scintillent
            from PIL import Image
            q = 1 / min(4.0, pas); img = np.asarray(Image.fromarray(img).resize((int(self.W * q), int(self.H * q)), Image.BOX)); x, y = x * img.shape[1] / self.W, y * img.shape[0] / self.H
        o = np.stack([map_coordinates(img[..., k].astype(np.float32), [y, x], order=1, mode="nearest") for k in range(3)], -1)
        return np.where(ok[..., None], o, 0).clip(0, 255).astype(np.uint8), ok

    def droite(self, cap, champ, l, h, tangage=0.0):
        """Vue droite (perspective ordinaire) de l x h pixels, champ horizontal en degrés."""
        a, t = math.radians(cap), math.radians(tangage); f = l / 2 / math.tan(math.radians(champ) / 2)
        av = np.array([math.sin(a) * math.cos(t), math.cos(a) * math.cos(t), math.sin(t)]); dr = np.array([math.cos(a), -math.sin(a), 0]); ha = np.cross(dr, av)
        i, j = np.meshgrid(np.arange(l) - l / 2 + 0.5, h / 2 - np.arange(h) - 0.5)
        return self.lit(av * f + dr * i[..., None] + ha * j[..., None])

    def facade(self, A, B, z0, z1, ppm=40):
        """Façade plate entre A et B (x, y), de l'altitude z0 à z1, à ppm pixels par mètre."""
        A, B = np.asarray(A, float), np.asarray(B, float); L = float(np.hypot(*(B - A))); n, m = max(2, int(L * ppm)), max(2, int((z1 - z0) * ppm))
        s = (np.arange(n) + 0.5) / n; P = np.zeros((m, n, 3)); P[..., :2] = A + (B - A) * s[None, :, None]; P[..., 2] = (z1 - (np.arange(m) + 0.5) / m * (z1 - z0))[:, None]
        return self.lit(P - self.p)
