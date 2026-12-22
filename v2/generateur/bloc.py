"""Construit un bloc de 2 km. Usage : python v2/generateur/bloc.py <communs> <données du bloc> <sortie> ix iy [--modules relief,routes,...]
Les données du bloc sont téléchargées par v2/generateur/donnees.py. Un module qui échoue est signalé ; le bloc sort quand même sans lui, sauf avec STRICT=1."""
import importlib, os, sys, traceback
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from contexte import Ctx, journal
import export

MODULES = ["relief", "routes", "nature", "batiments", "panneaux", "decor", "leger"]


def main():
    a = [v for v in sys.argv[1:] if not v.startswith("--")]
    communs, donnees, sortie, ix, iy = a[:5]
    choix = next((v.split("=", 1)[1].split(",") for v in sys.argv if v.startswith("--modules=")), MODULES)
    ctx = Ctx(donnees, communs, ix, iy)
    journal("relief", round(float(ctx.Z.min()), 1), round(float(ctx.Z.max()), 1))
    mods, rates = [], []
    for nom in MODULES:
        if nom in choix and os.path.exists(os.path.join(os.path.dirname(os.path.abspath(__file__)), nom + ".py")):
            mods.append((nom, importlib.import_module(nom)))
    for etape in ("preparer", "construire"):
        for nom, m in mods:
            f = getattr(m, etape, None)
            if not f:
                continue
            try:
                f(ctx)
                journal(nom, etape, "fait")
            except Exception:
                rates.append(f"{nom}.{etape}")
                print(f"ECHEC MODULE {nom}.{etape}", file=sys.stderr)
                traceback.print_exc()
                if os.environ.get("STRICT") == "1":
                    raise
    if rates:
        ctx.meta["rates"] = rates
    export.ecrire(ctx, os.path.join(sortie, f"{ix}_{iy}"))
    if rates:
        journal("modules en échec :", rates)


if __name__ == "__main__":
    main()
