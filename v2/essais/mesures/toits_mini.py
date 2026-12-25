"""Un coin de bloc, pour essayer une règle de toit en quelques secondes et peu de mémoire (moins de 400 Mo).
Usage : python v2/essais/mesures/toits_mini.py coupe <données d'un bloc> <dossier> X Y COTE        découpe un carré de COTE m (X, Y multiples de COTE, Lambert-93)
        python v2/essais/mesures/toits_mini.py plan <communs> <dossier> <sortie.jpg> [toits|preuves]    photo à 20 cm à gauche, toits du générateur vus de dessus à droite"""
import json, math, os, sys
import numpy as np
import shapely
from PIL import Image, ImageDraw

ICI = os.path.dirname(os.path.abspath(__file__))
GEN = os.path.join(os.path.dirname(os.path.dirname(ICI)), "generateur")
sys.path[:0] = [ICI, GEN]
M = 150


def coupe(D, dest, X, Y, C):
    bb = json.load(open(os.path.join(D, "bloc.json")))["bbox"]
    os.makedirs(os.path.join(dest, "v_photo20"), exist_ok=True)
    x, y = X - bb[0], Y - bb[1]                                  # coin sud-ouest dans le bloc
    for nom, res in (("v_mnt", 1.0), ("v_mns", 0.5), ("v_photo", 1.0)):
        a = np.load(os.path.join(D, nom + ".npy"), mmap_mode="r")
        r0, c0, n = int((2000 - y - C) / res), int(x / res), int((C + 2 * M) / res)
        np.save(os.path.join(dest, nom + ".npy"), np.array(a[r0:r0 + n, c0:c0 + n]))
    import photo20
    n = int((C + 2 * M) / 0.2)
    if os.path.exists(os.path.join(D, "v_photo20", "2_2.jpg")):
        A, _, _ = photo20.Photo(D, 4).fenetre(x - M, y - M, x + C + M - 0.01, y + C + M - 0.01)
        Image.fromarray(A[:n, :n]).save(os.path.join(dest, "v_photo20", "0_0.jpg"), quality=95)
    else:                                                        # données plus anciennes : la photo de ce coin seulement
        photo20.N, photo20.COTE = n, C
        photo20.telecharge(dest, X, Y)
    boite = shapely.box(X - M, Y - M, X + C + M, Y + C + M)
    for f in os.listdir(D):
        if f.endswith(".geojson"):
            d = json.load(open(os.path.join(D, f)))
            d["features"] = [o for o in d["features"] if o.get("geometry") and shapely.geometry.shape(o["geometry"]).intersects(boite)]
            json.dump(d, open(os.path.join(dest, f), "w"))
    osm = json.load(open(os.path.join(D, "osm.json")))
    json.dump([[a - x, b - y, t] for a, b, t in osm if x - M < a < x + C + M and y - M < b < y + C + M], open(os.path.join(dest, "osm.json"), "w"))
    json.dump(dict(bbox=[X, Y, X + C, Y + C], marge=M), open(os.path.join(dest, "bloc.json"), "w"))


def contexte_mini(communs, D):
    """Ctx ordinaire, réglé sur un bloc plus petit."""
    import contexte, photo20
    x, y, x1, _ = json.load(open(os.path.join(D, "bloc.json")))["bbox"]
    C = x1 - x
    contexte.COTE, contexte.N, contexte.TS, photo20.COTE, photo20.N = C, int(C / 5) + 1, C / 4, C, int((C + 2 * M) / 0.2)
    return contexte.Ctx(D, communs, x // C, y // C)


def toits(ctx):
    import batiments_preuves as PR, batiments_releve as R, batiments_styles as ST
    L, lab = R.releve(ctx)
    PR.prouve(ctx, L, lab)
    Z = R.grille_toits(ctx, L, lab)
    R.mesure_erreurs(ctx, L, lab, Z)
    ctx.journal("erreur des toits :", R.bilan(ctx, L))
    R.mitoyennete(ctx, L, lab)
    ST.prepare(ctx, L, lab)
    return L, lab


def dessine(ctx, L, px, zone, mode="toits"):
    """Toits vus de dessus, ombrés selon la pente (soleil au sud-ouest, à 45 degrés). zone : x0, y0, x1, y1 du bloc."""
    x0, y0, x1, y1 = zone
    import batiments_couverture as CO, photo20
    im = Image.new("RGB", (int((x1 - x0) * px), int((y1 - y0) * px)), (96, 104, 92))
    d = ImageDraw.Draw(im)
    s = np.array([-0.5, -0.5, 0.707])
    couleurs = {None: (230, 60, 200), "laser": (70, 130, 255), "photo": (60, 220, 230)}
    for b in L:
        for q, pl, j in b.pans:
            if not q.intersects(shapely.box(*zone)):
                continue
            m = b.modeles[j]
            n = np.array([-pl[0], -pl[1], 1.0])
            k = 0.60 + 0.42 * max(0, float(n @ s) / np.linalg.norm(n))
            c = tuple(int(255 * v) for v in np.clip(photo20.rvb(CO.affiche(photo20.lab([m.col])[0], m.mat)) * k, 0, 1))      # telle que l'écran la montre
            if mode == "preuves" and m.genre == "plat":
                c = couleurs[m.sur]
            d.polygon([((x - x0) * px, (y1 - y) * px) for x, y in q.exterior.coords], fill=c, outline=tuple(int(v * 0.75) for v in c))
        d.line([((x - x0) * px, (y1 - y) * px) for x, y in b.g.exterior.coords], fill=(20, 20, 20), width=1)
    return im


def main():
    if sys.argv[1] == "coupe":
        return coupe(sys.argv[2], sys.argv[3], *(int(v) for v in sys.argv[4:7]))
    import contexte
    ctx = contexte_mini(sys.argv[2], sys.argv[3])
    import photo20
    L, lab = toits(ctx)
    C, px = contexte.COTE, 5
    A = Image.fromarray(photo20.Photo(ctx.D).fenetre(0, 0, C - 0.01, C - 0.01)[0]).resize((C * px, C * px))
    B = dessine(ctx, L, px, (0, 0, C, C), sys.argv[5] if len(sys.argv) > 5 else "toits")
    S = Image.new("RGB", (2 * C * px + 8, C * px))
    S.paste(A, (0, 0)); S.paste(B, (C * px + 8, 0))
    S.save(sys.argv[4], quality=90)


if __name__ == "__main__":
    main()
