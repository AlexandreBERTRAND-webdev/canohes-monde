"""Fabrique les objets du décor : v2/jeu/public/decor/objets.bin (trois niveaux de détail, occlusion précalculée).
Usage :
  node v2/jeu/outils/blender/decor_formes.mjs <tmp>/formes.json
  outils-blender/bin/python v2/jeu/outils/blender/decor.py <tmp>/formes.json [--noms a,b,c] [--planche image.png [niveau]] [--sans-export]
Avec --noms, seuls ces objets sont refaits, les autres restent ceux du fichier. Les formes déjà écrites en code (mobilier, jeux, pylônes...) sont reprises de formes.json et reçoivent occlusion et niveaux de détail ; les autres viennent de decor_modeles.py et decor_monuments.py."""
import json, os, sys, time
import numpy as np

ICI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, ICI)
import bpy  # noqa: E402
import decor_outils as O  # noqa: E402
from decor_modeles import MODELES  # noqa: E402
import decor_mer, decor_monuments  # noqa: E402,F401  (ils complètent MODELES)

SORTIE = os.path.join(os.path.dirname(os.path.dirname(ICI)), "public", "decor", "objets.bin")
# formes de code remplacées par un modèle, ou qui n'ont plus d'usage
REMPLACEES = {"lamp_av", "lamp_rue", "piliers", "portail", "terrasse", "terrasse_parasol", "parasol", "serviettes", "barque", "voilier", "vedette", "phare_fut", "phare_carre", "phare_lanterne"}
SANS_SOL = {"lamp_mur", "tete_projecteur", "isolateur", "panneaux_antenne", "bras_cable", "siege", "cabine", "perche", "rotor", "feu_potence"}


class _Brut:
    def __init__(self, o):
        self.o = o

    def octets(self):
        return self.o


def reprend(nom, f):
    """Forme de code (repère du jeu) vers le repère de travail, avec ses normales d'origine."""
    P, N = np.array(f["pos"]).reshape(-1, 3), np.array(f["nor"]).reshape(-1, 3)
    conv = lambda a: np.column_stack([a[:, 0], -a[:, 2], a[:, 1]])
    q = np.column_stack([np.array(f["col"]).reshape(-1, 4)[:, :3], np.array(f["tein"]) * 255, np.array(f["mat"]).reshape(-1, 4)])
    mats, K = np.unique(q, axis=0, return_inverse=True)
    I = np.array(f["idx"]).reshape(-1, 3)
    sol = nom not in SANS_SOL
    m0 = O.fusionne(conv(P)[I].reshape(-1, 3), conv(N)[I].reshape(-1, 3), K.ravel()[I].ravel(), [_Brut([int(v) for v in m]) for m in mats], sol)
    m0["sol"] = sol
    n = len(m0["I"])
    return [m0, O.allege(m0, max(60, int(n * 0.42))), O.allege(m0, max(28, int(n * 0.13)))]


def fabrique(nom):
    f, o = MODELES[nom]
    L = []
    for niv in (0, 1, 2):
        m = O.Modele(niv)
        m.angle = o.get("angle", 42)
        f(m)
        L.append(m.maillage(o.get("sol", True), o.get("portee", 1.6)))
    return L


def main():
    A = sys.argv[1:]
    val = lambda c, d=None: A[A.index(c) + 1] if c in A else d
    formes = json.load(open(A[0])) if A and A[0].endswith(".json") else {}
    noms = val("--noms")
    bpy.ops.wm.read_factory_settings(use_empty=True)
    tous = list(MODELES) + [n for n in formes if n not in REMPLACEES and n not in MODELES]
    if noms:
        tous = [n for n in noms.split(",") if n in tous]
    R, t0 = {}, time.time()
    for n in tous:
        t = time.time()
        R[n] = fabrique(n) if n in MODELES else reprend(n, formes[n])
        print(f"{n:18s}", "triangles", [len(o["I"]) for o in R[n]], "sommets", [len(o["P"]) for o in R[n]], f"{time.time() - t:.1f} s", flush=True)
    if "--sans-export" not in A:
        os.makedirs(os.path.dirname(SORTIE), exist_ok=True)
        O.ecrit(SORTIE, R, complete=bool(noms))
        print("écrit", os.path.getsize(SORTIE) // 1024, "ko,", sum(len(o["P"]) for L in R.values() for o in L), "sommets")
    if val("--planche"):
        i = A.index("--planche")
        O.planche(os.path.abspath(A[i + 1]), R, int(A[i + 2]) if len(A) > i + 2 and A[i + 2].isdigit() else 0)
    print(f"{time.time() - t0:.0f} s")


if __name__ == "__main__":
    main()
