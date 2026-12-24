"""Essai avant et après de la règle des toits (toits_regle.py), sans toucher au générateur.
Usage : python v2/essais/mesures/toits_essai.py <communs> <sortie> mesure|blocs ix_iy [...]
mesure : écrit toits_<bloc>.json.gz (générateur actuel) et toits_<bloc>_apres.json.gz (règle essayée), à comparer avec toits_bilan.py et toits_juge.py ;
blocs : calcule les blocs du jeu avec la règle essayée (à montrer ensuite par le workflow « Essai du jeu », run_blocs = numéro de ce calcul)."""
import gzip, json, os, subprocess, sys, time, traceback
ICI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, ICI)
import toits_releve as TR  # noqa: E402
import toits_regle as RG  # noqa: E402
from contexte import Ctx  # noqa: E402

com, sortie, mode, blocs = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4:]
os.makedirs(sortie, exist_ok=True)
lire, photo = TR.ortho, {}


def ortho(ctx, couche="ORTHOIMAGERY.ORTHOPHOTOS"):
    k = (ctx.ix, ctx.iy)
    if k not in photo:
        photo.clear()
        photo[k] = lire(ctx, couche)
    return photo[k]


TR.ortho = ortho
mal = 0
R0 = (RG.R.releve, RG.ST.prepare, RG.TO.surface, RG.TO.couvre)
for bl in blocs:
    ix, iy = bl.split("_")
    d, t = os.path.join(os.environ.get("RUNNER_TEMP", sortie), "d_" + bl), time.time()
    for _ in range(3):
        if subprocess.run([sys.executable, os.path.join(TR.GEN, "donnees.py"), com, d, ix, iy]).returncode == 0:
            break
    try:
        for tour in ("", "_apres"):
            RG.R.releve, RG.ST.prepare, RG.TO.surface, RG.TO.couvre = R0
            if tour:
                RG.branche(ortho)
            if mode == "mesure":
                f, lg = TR.fiches(Ctx(d, com, ix, iy))
                with gzip.open(os.path.join(sortie, f"toits_{bl}{tour}.json.gz"), "wt") as s:
                    json.dump(dict(bloc=bl, batiments=f, leger=lg), s, ensure_ascii=False)
            elif tour:
                import bloc
                sys.argv = ["bloc.py", com, d, sortie, ix, iy]
                bloc.main()
        print(bl, "fait en", round(time.time() - t), "s", flush=True)
    except Exception:
        traceback.print_exc(); mal += 1
    subprocess.run(["rm", "-rf", d])
sys.exit(1 if mal else 0)
