"""Reposer les clôtures d'un bloc en quelques secondes, sur n'importe quelle machine : l'état du générateur est gardé juste avant decor_jardins.

1. Sur GitHub, à la place de bloc.py (mêmes arguments) : le bloc est calculé comme d'habitude, et l'état des blocs nommés dans ETATS va dans $ETAT_DOSSIER/<bloc>.etat.gz.
   gh workflow run blocs.yml ... -f commande='ETATS="343_3086 311_3082" bash v2/essais/mesures/clotures_etat.sh'
2. En local : D = lis("<bloc>.etat.gz") rend le décor prêt pour decor_jardins.jardins(D) ; pose(D) rend les clôtures posées, au format de clotures_jeu.mjs.
   python clotures_etat.py --pose <sortie> <états> ...      écrit <bloc>.json (note : clotures_note.py --jeu) et <bloc>_clot.json (compteur : CLOT=<sortie> murs_sur_route.mjs)."""
import gzip
import json
import os
import pickle
import sys
import types

import numpy as np

ICI = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(ICI, "..", "..", "generateur"), os.path.join(ICI, "..", "..", "departement")]
SANS = ("acc", "leger", "binaires", "photo", "mns", "mnh", "mnt_s", "_nature_ind", "_teintes_vues", "_reels", "rng")
BATI = ("g", "x", "y", "h", "haut", "z0", "num", "type", "epoque", "annee", "reel", "mur", "mur2", "col", "col2", "pays", "public", "mags", "poses", "parc", "graine", "vu", "coul")
VIDE = lambda *a, **k: None


class Garde(pickle.Pickler):
    """Laisse dehors ce qui est lourd ou ne se range pas (images, maillages, fonctions locales) ; les bâtiments partent allégés."""

    def __init__(self, f, ctx, D, bati):
        super().__init__(f, protocol=5)
        self.uns = {id(ctx): "ctx", id(D): "D", id(D.B): "B"}; self.bati = {id(b): i for i, b in enumerate(bati)}

    def persistent_id(self, o):
        if id(o) in self.uns:
            return self.uns[id(o)]
        if id(o) in self.bati:
            return ("bati", self.bati[id(o)])
        if isinstance(o, np.ndarray) and o.nbytes > 3e7:
            return ("gros", o.shape)
        if isinstance(o, types.ModuleType):
            return ("module", o.__name__)
        if isinstance(o, (types.FunctionType, types.MethodType, types.GeneratorType)) and ("<" in getattr(o, "__qualname__", "<") or isinstance(o, types.MethodType)):
            return ("fonction", getattr(o, "__qualname__", "?"))
        return None


def garde(D, f):
    ctx = D.ctx; bati = list(getattr(ctx, "_bati", []))
    for nom, commun in (("cadastre", False), ("batiment", False), ("cimetiere", True), ("equipement_de_transport", True), ("parkings", True), ("construction_lineaire", True)):
        ctx.couche(nom, commun)
    leger = [{k: getattr(b, k) for k in BATI if hasattr(b, k)} for b in bati]
    c = {k: v for k, v in ctx.__dict__.items() if k not in SANS and k not in ("_bati", "_couches")}
    c["_couches"] = {k: v for k, v in ctx._couches.items() if k[0] in ("cadastre", "batiment", "cimetiere", "equipement_de_transport", "parkings", "construction_lineaire")}
    c["mnt"] = np.round(ctx.mnt * 50).astype(np.int32).astype(np.float32) / 50      # au deux centimètres : se compresse
    c["hautes"] = np.minimum(np.round(ctx.mnh * 10), 255).astype(np.uint8)                # sursol au décimètre
    with gzip.open(f, "wb", compresslevel=5) as s:
        Garde(s, ctx, D, bati).dump(dict(ctx=c, bati=leger, B=dict(D.B.__dict__), D={k: v for k, v in D.__dict__.items() if k not in ("ctx", "B")}))
    ctx.journal("état gardé :", f, round(os.path.getsize(f) / 1e6, 1), "Mo")


class Relit(pickle.Unpickler):
    def __init__(self, f, uns, bati):
        super().__init__(f); self.uns, self.bati = uns, bati

    def persistent_load(self, k):
        if isinstance(k, str):
            return self.uns[k]
        if k[0] == "bati":
            return self.bati.setdefault(k[1], types.SimpleNamespace())
        return VIDE if k[0] == "fonction" else sys.modules.get(k[1]) if k[0] == "module" else None


def lis(f):
    """Le décor tel qu'il était juste avant les clôtures."""
    import contexte
    import decor
    import panneaux
    ctx, D, B = contexte.Ctx.__new__(contexte.Ctx), decor.Decor.__new__(decor.Decor), panneaux.Bords.__new__(panneaux.Bords); bati = {}
    with gzip.open(f, "rb") as s:
        e = Relit(s, dict(ctx=ctx, D=D, B=B), bati).load()
    for i, q in enumerate(e["bati"]):
        bati.setdefault(i, types.SimpleNamespace()).__dict__.update(q)
    ctx.__dict__.update(e["ctx"]); ctx._bati = [bati[i] for i in range(len(e["bati"]))]; ctx.COM = os.environ.get("COMMUNS", ctx.COM); ctx.journal = lambda *a: print(*a, flush=True)
    B.__dict__.update(e["B"]); D.__dict__.update(e["D"]); D.ctx, D.B = ctx, B
    return D


def pose(D):
    import decor_commerces
    import decor_jardins
    decor_jardins.jardins(D); decor_commerces.degage(D)
    S = np.reshape(D.clot, (-1, 4)); G = np.reshape(D.clot_g, (-1, 4)).astype(int)
    return dict(s=S.round(2).tolist(), g=G[:, 0].tolist(), h=(G[:, 1] / 20).tolist(), t=G[:, 2].tolist(), q=G[:, 3].tolist(), portails=D.o.get("portail", []) + D.o.get("piliers", []))


def principal():
    if sys.argv[1] == "--pose":
        os.makedirs(sys.argv[2], exist_ok=True)
        for f in sys.argv[3:]:
            b = os.path.basename(f).split(".")[0]; r = pose(lis(f)); json.dump(r, open(os.path.join(sys.argv[2], b + ".json"), "w"))
            json.dump(dict(p=[v for s in r["s"] for v in s], g=r["g"]), open(os.path.join(sys.argv[2], b + "_clot.json"), "w")); print(b, len(r["g"]), "morceaux")
        return
    import bloc
    import decor_jardins
    b = "_".join([v for v in sys.argv[1:] if not v.startswith("--")][3:5]); avant = decor_jardins.ETAPES[0]

    def jardins(D):
        if b in os.environ.get("ETATS", "").split():
            try:
                os.makedirs(os.environ["ETAT_DOSSIER"], exist_ok=True); garde(D, os.path.join(os.environ["ETAT_DOSSIER"], b + ".etat.gz"))
            except Exception as e:                              # un état raté ne prive pas du bloc
                D.ctx.journal("état non gardé :", type(e).__name__, str(e)[:300])
        avant(D)
    decor_jardins.ETAPES[0] = jardins
    bloc.main()


if __name__ == "__main__":
    principal()
