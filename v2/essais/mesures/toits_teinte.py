"""Teinte des toits de terre cuite vus en jeu, contre la photo aérienne du même endroit. Sert à régler batiments_couverture.GAIN et toits_bilan.AFFICHAGE.
Capture vue de haut au-dessus d'un village (v2/essais/captures.mjs, action oeil150_-75), en plein soleil.
Usage : python v2/essais/mesures/toits_teinte.py <capture.png> <données d'un bloc> X Y RAYON [da,db]
X, Y : centre de la zone de la photo à comparer (Lambert-93) ; da,db : correction de teinte de la photo, écrite dans le journal du bloc (« photo corrigée de »).
Rend les Lab des pixels de tuiles : 10, 50 et 90 % de chaque côté, au soleil (moitié la plus claire) et tous."""
import json, os, sys
import numpy as np
from PIL import Image

sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), "generateur"))
import photo20  # noqa: E402


def tuiles(A):
    c = np.hypot(A[:, 1], A[:, 2])
    return A[(A[:, 0] > 35) & (c > 12) & (A[:, 1] > 5) & (A[:, 2] > 6) & (A[:, 2] < 3.2 * A[:, 1])]


def dit(nom, A):
    T = tuiles(A)
    S = T[T[:, 0] > np.median(T[:, 0])]
    print(f"{nom:9s} {len(T) / len(A):5.1%} de tuiles ; toutes {np.percentile(T, [10, 50, 90], 0).round(1).tolist()} ; au soleil {np.median(S, 0).round(1).tolist()} ; écarts types {T.std(0).round(1).tolist()}")
    return np.median(T, 0), np.median(S, 0)


def main():
    cap, D, X, Y, R = sys.argv[1], sys.argv[2], *(float(v) for v in sys.argv[3:6])
    blanc = [float(v) for v in sys.argv[6].split(",")] if len(sys.argv) > 6 else [0.0, 3.0]
    im = np.asarray(Image.open(cap).convert("RGB"))
    jeu = photo20.lab(im[::2, ::2].reshape(-1, 3) / 255.0)
    x0, y0 = json.load(open(os.path.join(D, "bloc.json")))["bbox"][:2]
    A = photo20.Photo(D).fenetre(X - x0 - R, Y - y0 - R, X - x0 + R, Y - y0 + R)[0]
    photo = photo20.lab(A[::2, ::2].reshape(-1, 3) / 255.0) + [0, *blanc]
    (_, a), (_, b) = dit("jeu", jeu), dit("photo", photo)
    print("au soleil, jeu moins photo :", (a - b).round(1).tolist())


if __name__ == "__main__":
    main()
