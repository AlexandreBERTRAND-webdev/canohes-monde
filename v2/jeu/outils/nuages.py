"""Dessine une fois pour toutes les cumulus du jeu (image v2/jeu/public/ciel/cumulus.webp) : volumes de brouillard calculés en 3D, éclairés de six côtés.
Le jeu mélange les six éclairages selon la direction du soleil : les nuages ont du volume à toute heure pour le prix d'une carte par nuage.
Usage : python v2/jeu/outils/nuages.py   (image originale, aucune source extérieure)
Planche : 3 colonnes x 2 rangées de nuages, répétées dans 3 bandes : [droite, gauche, dessus], [dessous, derrière, devant], [opacité]."""
import os

import numpy as np
from PIL import Image
from scipy import ndimage as ndi

L, H, P = 320, 176, 160                                         # largeur, hauteur, profondeur du volume
ICI = os.path.dirname(os.path.abspath(__file__))


def bruit(rng, base, octaves=5):
    """Somme d'octaves de bruit lissé, ramenée à 0..1, centrée sur 0,5."""
    s, a, tot = np.zeros((H, P, L), np.float32), 1.0, 0.0
    for o in range(octaves):
        pas = base / 2 ** o
        g = rng.random([int(n / pas) + 4 for n in (H, P, L)], dtype=np.float32)
        z = ndi.zoom(g, pas, order=1 if o > 2 else 2)[:H, :P, :L]
        s[:z.shape[0], :z.shape[1], :z.shape[2]] += a * z
        tot += a
        a *= 0.55
    s /= tot
    return np.clip((s - s.mean()) / (s.std() * 5) + 0.5, 0, 1)


def volume(graine, etale):
    """Densité d'un cumulus : grosses boules sur une base plate, bourgeons plus petits au-dessus, bord rongé par le bruit."""
    rng = np.random.default_rng(graine)
    y, z, x = np.mgrid[0:H, 0:P, 0:L].astype(np.float32)
    f = np.full((H, P, L), -9.0, np.float32)
    base = 26
    n = 9
    boules = []
    for k in range(n):
        u = (k + 0.5) / n * 2 - 1 + rng.uniform(-0.1, 0.1)
        r = (0.5 + 0.5 * np.sqrt(max(0, 1 - u * u))) * rng.uniform(26, 44)
        boules.append((L / 2 + u * L * etale, base + r * rng.uniform(0.35, 0.85), P / 2 + rng.uniform(-24, 24), r))
    for cx, cy, cz, r in list(boules):
        for _ in range(5):
            a, b, r2 = rng.uniform(0, 6.28), rng.uniform(0.1, 1.3), r * rng.uniform(0.32, 0.6)
            boules.append((cx + r * 0.85 * np.cos(a) * np.cos(b), cy + r * 0.85 * np.sin(b), cz + r * 0.8 * np.sin(a) * np.cos(b), r2))
    for cx, cy, cz, r in boules:
        i0, i1 = max(0, int(cy - 2 * r)), min(H, int(cy + 2 * r))
        d = 1 - np.sqrt((x[i0:i1] - cx) ** 2 + (y[i0:i1] - cy) ** 2 + (z[i0:i1] - cz) ** 2) / r
        f[i0:i1] = np.maximum(f[i0:i1], d * r / 30)
    f = f + (bruit(rng, 30) - 0.5) * 1.15 + (bruit(rng, 9, 3) - 0.5) * 0.35
    f *= np.clip((y - base + 6) / 10, 0, 1)                      # base plate
    f = np.minimum(f, np.clip((y - base + 8) / 9, -1, 1))
    bord = np.minimum.reduce([x, L - 1 - x, z, P - 1 - z, H - 1 - y]) / 16
    return np.clip(np.minimum(f, bord) * 2.6, 0, 1)


def eclaire(d):
    """Lumière reçue de chaque côté, intégrée le long du regard (axe de profondeur, devant = indice 0)."""
    s = d * 0.105
    vue = np.exp(-(np.cumsum(s, 1) - s / 2))
    alpha = 1 - np.exp(-s.sum(1))
    poids = vue * (1 - np.exp(-s))
    res = []
    for axe, sens in ((2, -1), (2, 1), (0, -1), (0, 1), (1, -1), (1, 1)):   # droite, gauche, dessus, dessous, derrière, devant
        t = np.flip(np.cumsum(np.flip(s, axe), axe), axe) if sens < 0 else np.cumsum(s, axe)
        lum = 0.62 * np.exp(-t) + 0.30 * np.exp(-0.28 * t) + 0.08 * np.exp(-0.05 * t)   # diffusions successives : le coeur reste clair
        res.append((poids * lum).sum(1) / np.maximum(alpha, 1e-3))
    return np.stack(res, -1), alpha


def main():
    A = np.zeros((2 * H, 3 * L, 7), np.float32)
    for k, (g, e) in enumerate(((3, 0.30), (8, 0.24), (14, 0.33), (21, 0.27), (33, 0.20), (47, 0.35))):
        lum, alpha = eclaire(volume(g, e))
        i, j = (k // 3) * H, (k % 3) * L
        A[i:i + H, j:j + L, :6] = lum[::-1]
        A[i:i + H, j:j + L, 6] = alpha[::-1]
        print("nuage", k, "couverture", round(float((alpha > 0.5).mean()), 2), "dessus", round(float(lum[..., 2][alpha > 0.5].mean()), 2), "dessous", round(float(lum[..., 3][alpha > 0.5].mean()), 2))
    # hors du nuage, prolonge la lumière du bord pour éviter un liseré sombre
    plein = A[..., 6] > 0.04
    idx = ndi.distance_transform_edt(~plein, return_distances=False, return_indices=True)
    for c in range(6):
        A[..., c] = A[..., c][idx[0], idx[1]]
    planche = np.concatenate([A[..., :3], A[..., 3:6], np.repeat(A[..., 6:7], 3, -1)])
    f = os.path.join(os.path.dirname(ICI), "public", "ciel", "cumulus.webp")
    os.makedirs(os.path.dirname(f), exist_ok=True)
    Image.fromarray((np.clip(planche, 0, 1) * 255).astype(np.uint8)).save(f, quality=86, method=6)
    print(f, planche.shape, os.path.getsize(f) // 1024, "ko")


if __name__ == "__main__":
    main()
