"""Couleurs données par le générateur à chaque bâtiment d'un bloc, avant (palettes d'origine) et après (relevé), sans fabriquer les façades.
Usage : python couleurs_dump.py <communs> <données du bloc> <sortie.json> ix iy
Sortie : [[cleabs, x, y, type, classe, matière, sRGB avant, sRGB après, volets avant, volets après, source], ...]"""
import json, os, sys

G = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "generateur"); sys.path.insert(0, G)
import batiments_couleurs as BC, batiments_styles as ST, bloc  # noqa: E402

communs, donnees, sortie, ix, iy = sys.argv[1:6]; vraie, prepare = BC.couleur, ST.prepare


class Assez(Exception):
    pass


def mesure(ctx, L, lab):
    BC.couleur = lambda b, c: None; prepare(ctx, L, lab); A = [(b.col.tolist(), int(b.volets)) for b in L]
    for b in L:
        b.__dict__.pop("_couleur", None)
    BC.couleur = vraie; prepare(ctx, L, lab); a3 = lambda c: [round(float(v), 3) for v in c]
    json.dump([[b.p.get("cleabs"), round(b.x + ctx.XO, 1), round(b.y + ctx.YO, 1), b.type, BC.classe(b), b.mur, a3(c), a3(b.col), v, int(b.volets), getattr(getattr(b, "_couleur", None), "source", None)] for b, (c, v) in zip(L, A) if ctx.dedans(b.x, b.y)], open(sortie, "w"))
    os._exit(0)


ST.prepare = mesure; sys.argv = ["bloc.py", communs, donnees, os.path.dirname(os.path.abspath(sortie)), ix, iy, "--modules=relief,routes,batiments"]; bloc.main()
