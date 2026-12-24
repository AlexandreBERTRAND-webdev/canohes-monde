"""Rues qui entrent dans les maisons : surface d'enrobé commune avec les bâtiments, avant et après roulable.faufile. Relief ignoré (rapide, peu de mémoire).
Usage : python v2/essais/mesures/rues_maisons.py <dossier de données d'un bloc> <communs> ix iy"""
import json, os, sys, time
import numpy as np, shapely
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../generateur"))
import contexte, roulable, routes_reseau, routes_surface
D, COM, ix, iy = sys.argv[1:5]


class Leger(contexte.Ctx):
    def _charge_rasters(self):
        self.Z = np.zeros((contexte.N,) * 2)
    def zsol(self, P):
        return np.zeros(len(P))
    zsurf = zsol
    def couche(self, nom, commun=False):
        return [] if commun else super().couche(nom)


def essai(actif):
    f = roulable.faufile, roulable.hors_maisons
    if not actif:
        roulable.faufile, roulable.hors_maisons = (lambda r: np.full(r.M, np.inf)), (lambda c, g: g)
    t = time.time(); ctx = Leger(D, COM, ix, iy); ctx.reseau = routes_reseau.Reseau(ctx); t1 = time.time(); ctx.voirie = routes_surface.Surfaces(ctx, ctx.reseau); t2 = time.time()
    roulable.faufile, roulable.hors_maisons = f
    G, arbre = roulable.maisons(ctx); E = ctx.voirie.E0; I = shapely.intersection(np.array(G), E); a = shapely.area(I)
    axes = [v for v in ctx.voirie.voies if v.niv == 0]
    ax = shapely.union_all([shapely.LineString(v.P).buffer(1.0, cap_style="flat") for v in axes]); c = shapely.area(shapely.intersection(np.array(G), ax))
    print(f"{'après' if actif else 'avant'} : enrobé {E.area:.0f} m2, bâtiments sur l'enrobé {(a > 0.15).sum()} ({a.sum():.0f} m2), à moins d'un mètre de l'axe {(c > 0.15).sum()} ({c.sum():.0f} m2) ; réseau {t1 - t:.1f} s, surfaces {t2 - t1:.1f} s")
    return ctx


if __name__ == "__main__":
    a = essai(False); b = essai(True)
    A = {(v.a, v.b): v for v in a.voirie.voies}; L = []
    for v in b.voirie.voies:
        w = A.get((v.a, v.b))
        if w is not None and v.niv == 0 and w.hw.min() - v.hw.min() > 0.05:
            L.append((round(2 * float(w.hw.min()), 1), round(2 * float(v.hw.min()), 1)))
    print(len(L), "tronçons serrés sur", len(A), ":", sorted(L, key=lambda q: q[1] - q[0])[:12])
    G, _ = roulable.maisons(b); I = shapely.intersection(np.array(G), b.voirie.E0); r = np.argsort(-shapely.area(I))[:12]
    for k in r:
        p = I[k].representative_point(); print(f"  {shapely.area(I[k]):.1f} m2 sur {G[k].area:.0f} en {p.x + b.XO:.1f} {p.y + b.YO:.1f}")
