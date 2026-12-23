"""Assemble l'atlas des feuillages : rameaux rendus par arbres_rameaux.py et écorces CC0 de Poly Haven.
Usage : python arbres_atlas.py <dossier des cases> <dossier des écorces> <dossier de sortie>
Les écorces (bark_brown_02, bark_platanus, pine_bark, palm_bark) se reprennent sur polyhaven.com, licence CC0 ; les rameaux se recalculent avec arbres_rameaux.py.
Écrit feuilles.webp (couleur, débordée sous la transparence) et feuilles_a.webp (découpe) : 8 x 4 cases de 384 px."""
import os, sys
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

CASE, COL, LIG = 384, 8, 4
# clarté moyenne visée par case, en lumière linéaire (réflectance de la canopée, avant l'ombrage propre de l'arbre)
CLARTE = {0: .150, 1: .150, 2: .118, 3: .118, 4: .170, 5: .170, 6: .200, 7: .200, 8: .140, 9: .140, 10: .092, 11: .098, 12: .150, 13: .170, 14: .165, 15: .155, 16: .150, 17: .130,
          18: .190, 19: .150, 20: .180, 21: .165, 22: .160, 23: .250, 24: .245, 25: .185, 26: .108, 27: .165}
CHROMA = 0.86                                                  # part de la saturation gardée : verts du Roussillon, jamais fluo
ECORCES = {28: ("bark_brown_02", .135), 29: ("bark_platanus", .33), 30: ("pine_bark", .15), 31: ("palm_bark", .17)}
lin = lambda c: np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
srvb = lambda c: np.where(c <= 0.0031308, c * 12.92, 1.055 * np.maximum(c, 0) ** (1 / 2.4) - 0.055)
GRIS = np.array([0.3, 0.59, 0.11])


def ton(c, w, clarte, chroma=1.0):
    """Ramène la clarté moyenne à la valeur visée et retient une part de la saturation."""
    g = (c @ GRIS)[..., None]; c = g + (c - g) * chroma
    return c * clarte / max(1e-4, (c @ GRIS * w).sum() / max(w.sum(), 1e-3))


def rameau(f, k):
    a = np.asarray(Image.open(f).convert("RGBA"), np.float32) / 255; n = a.shape[0] // CASE; c = lin(a[..., :3]) * a[..., 3:]
    r = lambda x: x.reshape(CASE, n, CASE, n, -1).mean((1, 3))
    al = r(a[..., 3:])[..., 0]; c = r(c) / np.maximum(al[..., None], 1e-4); c = ton(c, al, CLARTE[k], CHROMA)
    ok = al > 0.35; i = ndi.distance_transform_edt(~ok, return_distances=False, return_indices=True); d = ndi.distance_transform_edt(~ok); c = c[i[0], i[1]]
    f = np.clip(d / 12, 0, 1)[..., None]; return c * (1 - f) + c[ok].mean(0) * f, np.clip(al * 1.15, 0, 1)


def ecorce(f, clarte):
    """Écorce qui se répète en largeur : bande centrale de l'image, contraste gardé, clarté ramenée à la valeur visée."""
    a = lin(np.asarray(Image.open(f).convert("RGB").resize((CASE, CASE), Image.LANCZOS), np.float32) / 255); return np.clip(ton(a, np.ones(a.shape[:2]), clarte, 0.85), 0, 1), np.ones((CASE, CASE))


def main():
    cases, ecorces, but = sys.argv[1:4]; C = np.zeros((CASE * LIG, CASE * COL, 3), np.float32); A = np.zeros((CASE * LIG, CASE * COL), np.float32)
    for k in range(32):
        f = os.path.join(cases, f"case_{k:02d}.png")
        if k in ECORCES: c, a = ecorce(os.path.join(ecorces, ECORCES[k][0] + ".jpg"), ECORCES[k][1])
        elif os.path.exists(f): c, a = rameau(f, k)
        else: print("case absente", k); continue
        y, x = (k // COL) * CASE, (k % COL) * CASE; C[y:y + CASE, x:x + CASE] = srvb(np.clip(c, 0, 1)); A[y:y + CASE, x:x + CASE] = a
    os.makedirs(but, exist_ok=True)
    for nom, im, q in (("feuilles.webp", C, 80), ("feuilles_a.webp", np.repeat(A[..., None], 3, 2), 72)):
        Image.fromarray(np.uint8(np.clip(im, 0, 1) * 255 + 0.5)).save(os.path.join(but, nom), quality=q, method=6); print(nom, os.path.getsize(os.path.join(but, nom)) // 1024, "Ko")


if __name__ == "__main__":
    main()
