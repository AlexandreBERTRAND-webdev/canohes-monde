"""Clôtures, murs et haies relevés sur le nuage LiDAR HD de l'IGN, pour tout le département. Trois étapes, du plus lourd au plus léger :

1. python v2/departement/clotures.py releve <sortie> ix_iy ...      (GitHub Actions, numba et laspy : v2/departement/clotures_releve.py)
   Le long de chaque limite de parcelle près d'une maison, de chaque mur de la BD TOPO et de chaque barrière d'OpenStreetMap : points laser par case
   de 50 cm, par écart au trait et par hauteur. <sortie>/<bloc>.npz, relu par l'étape 2. Reprise par bloc.
2. python v2/departement/clotures.py juge <relevés> <sortie> ix_iy ...   (v2/departement/clotures_juge.py)
   Présence, vraie place, genre, hauteur, ouvertures et portails. <sortie>/<bloc>.json
3. python v2/departement/clotures.py assemble <jugés> [<jugés> ...]
   Un seul fichier compact, v2/departement/releves/clotures.npz, versionné : personne n'a besoin de relire le laser.

communs.py lance `python v2/departement/clotures.py <communs>`, qui pose communs/clotures.npz ; decor_jardins.py le lit avec `lis(communs, ix, iy)`, d'abord dans le dépôt.

Format de clotures.npz : blocs (n, 2) i16, puis par bloc une tranche (`deb_s`, `deb_p`) de
- s : segments (x0, y0, x1, y1) u16 en 1/30 m, décalés de 20 m comme decor.clot ; g : genre (GENRES) + 16 * preuve (PREUVES) ; h : hauteur u8 en 1/20 m ; r : 1 côté rue ;
- p : portails (x, y) u16 mêmes unités, cap u8 (tour / 256, vers la rue), largeur u8 en 1/20 m, sorte (0 portail, 1 passage ouvert entre deux piliers)."""
import os
import shutil
import sys

import numpy as np

ICI = os.path.dirname(os.path.abspath(__file__))
COMPACT = os.path.join(ICI, "releves", "clotures.npz")
GENRES = ("mur enduit", "muret et grille", "grillage", "haie", "mur de pierre", "palissade", "muret et haie", "lisses de bois")
PREUVES = ("voisines", "laser", "BD TOPO", "OpenStreetMap")
_lu = {}


def prepare(communs):
    """Pose le relevé dans les données communes (rien à télécharger : il est dans le dépôt)."""
    if os.path.exists(COMPACT):
        shutil.copyfile(COMPACT, os.path.join(communs, "clotures.npz"))
        print("clôtures relevées :", round(os.path.getsize(COMPACT) / 1e6, 1), "Mo")


def lis(communs, ix, iy):
    """Clôtures et portails relevés d'un bloc, en mètres dans le repère du bloc ; None si le bloc n'a pas été relevé.
    {segments (n, 4), genre, preuve, hauteur, rue, portails (m, 5) : x, y, cap, largeur, sorte}"""
    for f in (COMPACT, os.path.join(communs, "clotures.npz")):       # le dépôt d'abord : les données communes peuvent venir d'un vieux calcul
        if os.path.exists(f):
            if f not in _lu:
                with np.load(f) as z:
                    _lu[f] = {k: z[k] for k in z.files}
            z = _lu[f]
            break
    else:
        return None
    k = np.flatnonzero((z["blocs"] == [int(ix), int(iy)]).all(1))
    if not len(k):
        return None
    k = int(k[0]); a, b, c, d = z["deb_s"][k], z["deb_s"][k + 1], z["deb_p"][k], z["deb_p"][k + 1]
    p = z["p"][c:d]
    return dict(segments=z["s"][a:b] / 30.0 - 20.0, genre=z["g"][a:b] & 15, preuve=z["g"][a:b] >> 4, hauteur=z["h"][a:b] / 20.0, rue=z["r"][a:b] > 0,
                portails=np.column_stack([p / 30.0 - 20.0, z["pc"][c:d] / 256.0 * 2 * np.pi, z["pl"][c:d] / 20.0, z["po"][c:d]]) if d > c else np.zeros((0, 5)))


def assemble(dossiers):
    import glob
    import json
    F = {}
    for d in dossiers:                                          # le dernier dossier l'emporte
        for f in glob.glob(os.path.join(d, "**", "*_*.json"), recursive=True):
            F[os.path.basename(f)[:-5]] = f
    blocs, S, G, H, R, P, C, L, O, ds, dp = [], [], [], [], [], [], [], [], [], [0], [0]
    for b in sorted(F):
        j = json.load(open(F[b]))
        blocs.append([int(v) for v in b.split("_")])
        S += j["s"]; G += j["g"]; H += j["h"]; R += j["r"]; ds.append(len(S))
        for x, y, cap, larg, sorte in j["p"]:
            P.append([x, y]); C.append(int(round(cap / (2 * np.pi) * 256)) % 256); L.append(min(255, int(larg * 20))); O.append(sorte)
        dp.append(len(P))
    u = lambda A: np.round((np.array(A, float).reshape(len(A), -1) + 20) * 30).clip(0, 65535).astype("<u2")
    os.makedirs(os.path.dirname(COMPACT), exist_ok=True)
    np.savez_compressed(COMPACT, blocs=np.array(blocs, "<i2"), deb_s=np.array(ds, "<u4"), deb_p=np.array(dp, "<u4"), s=u(S), g=np.array(G, "u1"), h=np.array(np.round(np.array(H) * 20).clip(1, 255), "u1"),
                        r=np.array(R, "u1"), p=u(P) if P else np.zeros((0, 2), "<u2"), pc=np.array(C, "u1"), pl=np.array(L, "u1"), po=np.array(O, "u1"))
    lon = np.hypot(*(np.array(S)[:, 2:] - np.array(S)[:, :2]).T)
    print(len(blocs), "blocs,", len(S), "clôtures,", round(lon.sum() / 1000), "km,", len(P), "portails,", round(os.path.getsize(COMPACT) / 1e6, 2), "Mo")
    for k, n in enumerate(GENRES):
        print(f"  {n} : {lon[(np.array(G) & 15) == k].sum() / 1000:.0f} km")


if __name__ == "__main__":
    quoi, reste = sys.argv[1], sys.argv[2:]
    if not reste and os.path.isdir(quoi):
        prepare(quoi)
    elif quoi == "releve":
        import clotures_releve
        clotures_releve.tout(reste[0], reste[1:])
    elif quoi == "juge":
        import clotures_juge
        clotures_juge.tout(reste[0], reste[1], reste[2:])
    elif quoi == "assemble":
        assemble(reste)
    else:
        sys.exit(__doc__)
