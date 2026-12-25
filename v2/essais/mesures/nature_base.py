"""Prépare des blocs jusqu'à la nature du sol et range ce que lisent les arbres et les piscines : réglage des règles sans tout recalculer.
Usage (champ « commande » de blocs.yml) : python v2/essais/mesures/nature_base.py communs sortie $PAQUET      puis, en local, nature_essai.charge(dossier, bloc)
Un fichier par bloc, <bloc>.ctx (pickle compressé, 30 à 50 Mo) ; hauteurs en décimètres. Les images à 50 cm (couleurs et infrarouge) sont jointes telles quelles."""
import gzip, os, pickle, shutil, subprocess, sys, time
import numpy as np
from types import SimpleNamespace as NS

ICI = os.path.dirname(os.path.abspath(__file__)); GEN = os.path.join(ICI, "..", "..", "generateur"); sys.path.insert(0, GEN)
SANS = ("acc", "journal", "binaires", "reseau", "mns", "mnt", "_reels", "gx", "gy", "D", "COM", "_nature_ind")


def main():
    com, sortie, blocs = sys.argv[1], sys.argv[2], sys.argv[3:]
    from contexte import Ctx
    import nature, nature_eau, nature_sol, relief, routes
    os.makedirs(sortie, exist_ok=True)
    for b in blocs:
        t = time.time(); D = os.path.join(os.environ.get("RUNNER_TEMP", "."), "d_" + b); ix, iy = b.split("_")
        for k in range(3):
            if subprocess.run([sys.executable, os.path.join(GEN, "donnees.py"), com, D, ix, iy], stdout=subprocess.DEVNULL).returncode == 0:
                break
            time.sleep(20 * (k + 1))
        try:
            ctx = Ctx(D, com, ix, iy); relief.preparer(ctx); nature.preparer(ctx); routes.construire(ctx); nature_eau.ruisseaux(ctx); nature_sol.construire(ctx, ctx.eau)
            vo = ctx.voirie; ctx.voirie = NS(**{k: getattr(vo, k) for k in ("contour0", "E0", "trottoirs", "bords", "accotements") if hasattr(vo, k)})
            o = {k: v for k, v in ctx.__dict__.items() if k not in SANS}
            for k in ("mnh", "mnt_s"):
                o[k] = np.round(np.clip(o[k], -50, 3200) * 10 + 500).astype(np.uint16)
            e = o["_sol_dur"]; o["_sol_dur"] = NS(ids=e.ids, nd=e.nd.astype(np.float16), dur=e.dur, k=e.k, bati=e.bati, art=e.art)
            o["images"] = {n: open(os.path.join(D, f"v_sol_{n}.jpg"), "rb").read() for n in ("rvb", "irc")}
            pickle.dump(o, gzip.open(os.path.join(sortie, b + ".ctx"), "wb", compresslevel=4), protocol=5)
            print(b, "rangé", round(time.time() - t), "s", os.path.getsize(os.path.join(sortie, b + ".ctx")) // 10 ** 6, "Mo", flush=True)
        except Exception as x:
            print(b, "RATÉ", repr(x), flush=True)
        shutil.rmtree(D, ignore_errors=True)


if __name__ == "__main__":
    main()
