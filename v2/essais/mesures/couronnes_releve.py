"""Relève chaque couronne découpée d'un bloc (nature_couronnes) avec ce qui peut dire son essence : infrarouge, vert, couleurs de la photo, hauteur, largeur, et l'essence d'OpenStreetMap quand un relevé la donne. Sert à régler
nature_couronnes.resineux (pins, pins parasols et cyprès contre platanes et autres feuillus).
Usage (champ « commande » de blocs.yml) : python v2/essais/mesures/couronnes_releve.py communs sortie $PAQUET      un fichier <bloc>.npy par bloc, colonnes dans COLONNES ; imprime aussi les blocs où OpenStreetMap décrit le plus de résineux"""
import collections, json, os, shutil, subprocess, sys, time
import numpy as np
from scipy import ndimage as ndi

ICI = os.path.dirname(os.path.abspath(__file__)); GEN = os.path.join(ICI, "..", "..", "generateur"); sys.path.insert(0, GEN)
COLONNES = "x y h l nd pir rond essence r v b pir75 pir25 rougeir grain".split()      # pir75 et pir25 : quartiles de l'infrarouge dans la couronne ; grain : écart type de la clarté


def main():
    com, sortie, blocs = sys.argv[1], sys.argv[2], sys.argv[3:]
    from PIL import Image
    from pyproj import Transformer
    from contexte import COTE, MARGE, Ctx
    import nature, nature_couronnes, nature_eau, nature_sol, nature_sol_dur, relief, routes
    from nature_outils import lis
    os.makedirs(sortie, exist_ok=True)
    pts = [q for q in json.load(open(os.path.join(com, "osm_points.json"))) if q[2].get("natural") == "tree"]; t = Transformer.from_crs(4326, 2154, always_xy=True); n = collections.Counter()
    for q in pts:
        s = q[2].get("species") or q[2].get("genus") or q[2].get("taxon") or ""
        if s.split(" ")[0].capitalize() in ("Pinus", "Cupressus", "Cedrus"):
            x, y = t.transform(q[0], q[1]); n[f"{int(x // 2000)}_{int(y // 2000)}"] += 1
    print("résineux décrits :", n.most_common(25), flush=True)
    for b in blocs:
        t0 = time.time(); D = os.path.join(os.environ.get("RUNNER_TEMP", "."), "d_" + b); ix, iy = b.split("_")
        for k in range(3):
            if subprocess.run([sys.executable, os.path.join(GEN, "donnees.py"), com, D, ix, iy], stdout=subprocess.DEVNULL).returncode == 0:
                break
            time.sleep(20 * (k + 1))
        try:
            ctx = Ctx(D, com, ix, iy); relief.preparer(ctx); nature.preparer(ctx); routes.construire(ctx); nature_eau.ruisseaux(ctx); nature_sol.construire(ctx, ctx.eau)
            T, _, _ = nature_couronnes.couronnes(ctx); nature_sol_dur.images(ctx.D, ctx.XO, ctx.YO); A = {}
            for nom in ("rvb", "irc"):
                with Image.open(os.path.join(D, f"v_sol_{nom}.jpg")) as im:
                    A[nom] = np.asarray(im.convert("RGB"))
            N = A["rvb"].shape[0]; O = []
            for q in T:
                c, r, d = (q[0] + MARGE) / 0.5, (COTE + MARGE - q[1]) / 0.5, max(1.5, 0.4 * q[5] / 0.5); r0, r1, c0, c1 = (int(np.clip(v, 0, N)) for v in (r - d, r + d + 1, c - d, c + d + 1))
                g = np.hypot(*np.mgrid[r0 - r:r1 - r, c0 - c:c1 - c][:, :r1 - r0, :c1 - c0]) <= d
                if not g.any():
                    O.append([0] * 7); continue
                p, i = A["rvb"][r0:r1, c0:c1][g].astype(float), A["irc"][r0:r1, c0:c1][g].astype(float)
                O.append([*p.mean(0), np.percentile(i[:, 0], 75), np.percentile(i[:, 0], 25), i[:, 1].mean(), p.mean(1).std()])
            S = np.column_stack([T[:, 0] + ctx.XO, T[:, 1] + ctx.YO, T[:, 4:9], T[:, 10], np.array(O).reshape(-1, 7)]).astype(np.float32)
            np.save(os.path.join(sortie, b + ".npy"), S); print(b, len(S), "couronnes, essence connue", int((S[:, 7] >= 0).sum()), round(time.time() - t0), "s", flush=True)
        except Exception as x:
            print(b, "RATÉ", repr(x), flush=True)
        shutil.rmtree(D, ignore_errors=True)


if __name__ == "__main__":
    main()
