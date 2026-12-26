"""Relève les arbres des champs pris au sommet du laser (nature_arbres.brise_vent) avec leur infrarouge et leurs deux largeurs, et dit lesquels sont rangés en brise-vent de cyprès. Sert à vérifier la règle sur la photo aérienne.
Usage (champ « commande » de blocs.yml) : python v2/essais/mesures/haies_champs.py communs sortie $PAQUET      un fichier <bloc>.npy par bloc : x y h nd pir long etroit champ rangee (rangee : aligné, quelle que soit l'essence)"""
import os, shutil, subprocess, sys, time
import numpy as np

ICI = os.path.dirname(os.path.abspath(__file__)); GEN = os.path.join(ICI, "..", "..", "generateur"); sys.path.insert(0, GEN)


def main():
    com, sortie, blocs = sys.argv[1], sys.argv[2], sys.argv[3:]
    from contexte import Ctx
    import nature, nature_arbres as na, nature_eau, nature_sol, relief, routes
    os.makedirs(sortie, exist_ok=True); vrai = na.brise_vent
    for b in blocs:
        t0 = time.time(); D = os.path.join(os.environ.get("RUNNER_TEMP", "."), "d_" + b); ix, iy = b.split("_")

        def espion(ctx, seul, x, y, h, K, z):
            r = vrai(ctx, seul, x, y, h, K, z); k = np.flatnonzero(~seul & (h > 4) & (z < 700)); rang = np.zeros(len(x), bool)
            q, p, _ = na.haies_hautes(x[k], y[k], h[k], K[k, 9], np.ones(len(k), bool)); rang[k] = q
            np.save(os.path.join(sortie, b + ".npy"), np.column_stack([x + ctx.XO, y + ctx.YO, h, K[:, 6:10], r[2], rang])[k].astype(np.float64)); print(b, len(k), "arbres de champ, rangés", int(q.sum()), "cyprès", int(r[2].sum()), flush=True)
            return r
        na.brise_vent = espion
        for k in range(3):
            if subprocess.run([sys.executable, os.path.join(GEN, "donnees.py"), com, D, ix, iy], stdout=subprocess.DEVNULL).returncode == 0:
                break
            time.sleep(20 * (k + 1))
        try:
            ctx = Ctx(D, com, ix, iy); relief.preparer(ctx); nature.preparer(ctx); routes.construire(ctx); nature_eau.ruisseaux(ctx); nature_sol.construire(ctx, ctx.eau); na.construire(ctx)
        except Exception as x:
            print(b, "RATÉ", repr(x), flush=True)
        print(b, round(time.time() - t0), "s", flush=True); shutil.rmtree(D, ignore_errors=True)


if __name__ == "__main__":
    main()
