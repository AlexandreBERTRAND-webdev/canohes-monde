"""Banc d'essai des règles du sol : les refaire en quelques secondes par bloc, sans recalculer le bloc.
releve : sols_banc.py releve <communs> <données> <sortie> ix_iy ...      (sur GitHub, champ commande de blocs.yml) range ce que nature_sol lit : <sortie>/<bloc>.pkl.gz, 15 Mo
essaie : sols_banc.py essaie <communs> <relevés> <sortie> ix_iy ...      refait la nature du sol avec les règles du moment : <sortie>/<bloc>.sol, comme sols_livres.mjs
regle  : REGLAGES="ACCORD=0.6 ALLEE=6,VUE=0.5" sols_banc.py regle <communs> <données> <sortie> ix_iy ...      (sur GitHub) relève, essaie chaque jeu de réglages de nature_sol_surfaces : <sortie>/<réglage>/<bloc>.sol
variantes : REGLAGES="N.BORD=4 N.BORD=4,S.TACHES=1" sols_banc.py variantes <communs> <relevés> <sortie> ix_iy ...      essaie chaque jeu de réglages sur des relevés déjà faits (N : nature_sol_dur, S : nature_sol, F ou rien : nature_sol_surfaces) ; écrit aussi <sortie>/<bloc>.npz, ce qui a servi à lire le sol
Les relevés contiennent des objets Python : n'ouvrir que ceux qu'on a faits."""
import gzip, os, pickle, subprocess, sys, time
import numpy as np
ICI = os.path.dirname(os.path.abspath(__file__)); GEN = os.path.join(ICI, "..", "..", "generateur"); sys.path.insert(0, GEN)
import nature_sol, nature_sol_dur as N
from contexte import Ctx

quoi, COM, DON, SOR, *BLOCS = sys.argv[1:]; os.makedirs(SOR, exist_ok=True)
MESURES, RESEAU = N.mesures, N.probabilites
LOURD = ("mns", "mnh", "mnt", "mnt_s", "photo", "acc", "gx", "gy", "Znaturel", "occ", "_sol_dur", "reseau", "voirie", "parkings", "_roulable_coeurs", "_roulable_cases")


def releve(b):
    import decor, nature_eau, relief, routes
    ix, iy = b.split("_"); D = f"{DON}/d_{b}"; deja = os.path.exists(f"{D}/v_sol_irc.jpg")
    if not deja and subprocess.run([sys.executable, os.path.join(GEN, "donnees.py"), COM, D, ix, iy], timeout=1200).returncode:
        print(b, "données indisponibles"); return
    ctx = Ctx(D, COM, ix, iy); G = {}

    def mesures(c):
        r = MESURES(c); G["mes"] = [np.round(q, 3).astype(np.float16) for q in r[1:]]; return r

    def reseau(X):
        P = RESEAU(X); G["P"] = np.round(P * 250).astype(np.uint8); return P
    N.mesures, N.probabilites = mesures, reseau
    relief.preparer(ctx); nature_eau.preparer(ctx); decor.preparer(ctx); routes.construire(ctx); nature_eau.ruisseaux(ctx)
    I = nature_sol.indices(ctx); ctx._nature_ind = {k: np.round(I[k], 3).astype(np.float16) if I[k].dtype != bool else I[k] for k in ("clarte", "vert", "bleu", "haut", "mnt", "pente", "ombre")}
    for c in ("batiment", "cadastre", "zone_de_vegetation", "rpg", "troncon_de_route"):
        ctx.couche(c)
    for c in ("zone_d_activite_ou_d_interet", "terrain_de_sport", "cimetiere"):
        ctx.couche(c, True)
    N.osm(ctx); vo = ctx.voirie; d = {k: v for k, v in ctx.__dict__.items() if k not in LOURD}; d["eau"] = {k: ctx.eau[k] for k in ("sable", "galets")}
    d["_banc"] = dict(G, voirie={k: getattr(vo, k, None) for k in ("E0", "trottoirs", "bords", "accotements")})
    bon = {}
    for k, v in d.items():
        try:
            pickle.dumps(v, 5); bon[k] = v
        except Exception as x:
            print("  laissé :", k, str(x)[:80])
    with gzip.open(f"{SOR}/{b}.pkl.gz", "wb", compresslevel=6) as f:
        pickle.dump(bon, f, 5)
    if not deja:
        subprocess.run(["rm", "-rf", D])


class Faux:
    journal = staticmethod(lambda *a: None)
    couche, peint_sol, alea, dedans = Ctx.couche, Ctx.peint_sol, Ctx.alea, Ctx.dedans


def charge(b):
    with gzip.open(f"{DON}/{b}.pkl.gz") as f:
        d = pickle.load(f)
    c = Faux(); c.__dict__.update(d); c.COM = COM; g = d["_banc"]; h, nd, cl = (q.astype(np.float32) for q in g["mes"]); c._nature_ind = {k: v.astype(np.float32) if v.dtype != bool else v for k, v in c._nature_ind.items()}; c._nature_ind["sat"] = c._nature_ind["vert"]
    c.voirie = type("V", (), g["voirie"])()
    N.mesures = lambda _: (np.zeros((1, 1)), h, nd, cl); N.probabilites = lambda X: g["P"].astype(np.float32) / 250
    return c


def contexte(c, b):
    """Ce qui sert à juger une carte du sol, réduit au bloc : voirie peinte, OCS GE, parkings, bâtiments, domaine public, verdure et clarté de la photo."""
    from nature_outils import coeur
    e = c._sol_dur; q = lambda a: coeur(a, 2.0); z = {}
    for n, t in (("actifs", ("Zone industrielle", "Centre commercial", "Marché", "Espace public", "Station-service")),):
        z[n] = q(nature_sol.plaque([g for g, p in c.couche("zone_d_activite_ou_d_interet", True) if p.get("nature") in t or p.get("categorie") in ("Industriel et commercial", "Santé", "Science et enseignement")]))
    np.savez_compressed(f"{SOR}/{b}.npz", ocs=q(e.o), cles=np.array(e.cles), parking=q(e.ids).astype(np.uint16), bati=q(e.bati), dbat=np.minimum(q(getattr(e, "dbat", c._nature_dbat)), 250).astype(np.uint8), public=q(nature_sol.valeurs([(g, 1) for g, _ in c.couche("cadastre")]) == 0), nd=np.round(q(e.nd) * 100).astype(np.int8), cl=np.round(q(e.cl) * 200).astype(np.uint8), haut=np.round(np.clip(q(e.hm), 0, 25) * 10).astype(np.uint8), k=q(e.k), art=q(e.art), rpg=q(nature_sol.plaque([g for g, _ in c.couche("rpg")])), taches=np.array(getattr(c, "_taches", []), np.float32), **z)


def variantes(b):
    import nature_sol_surfaces as F
    M = dict(N=N, S=nature_sol, F=F)
    for v in ["base", *os.environ.get("REGLAGES", "").split()]:
        L = [q.split("=") for q in v.split(",") if "=" in q]; L = [(M[n[0]] if n[1:2] == "." else F, n.split(".")[-1], float(x)) for n, x in L]; avant = [(m, n, getattr(m, n)) for m, n, _ in L]; [setattr(m, n, x) for m, n, x in L]
        t = time.time(); c = charge(b); a = c.sol.copy(); nature_sol.construire(c, c.eau); d = f"{SOR}/{v}"; os.makedirs(d, exist_ok=True); c.sol.astype(np.uint8).tofile(f"{d}/{b}.sol"); print("  ", b, v, f"{time.time() - t:.1f} s", flush=True); [setattr(m, n, x) for m, n, x in avant]
        if v == "base":
            contexte(c, b); os.makedirs(f"{SOR}/voirie", exist_ok=True); a.astype(np.uint8).tofile(f"{SOR}/voirie/{b}.sol")
        elif "S.TACHES" in v:
            np.save(f"{SOR}/{v}/{b}_taches.npy", np.array(c._taches, np.float32))


if __name__ == "__main__":
    for b in BLOCS:
        t = time.time()
        if quoi in ("releve", "regle"):
            releve(b)
            if quoi == "regle" and os.path.exists(f"{SOR}/{b}.pkl.gz"):
                import nature_sol_surfaces as F
                DON = SOR
                for v in ["base", *os.environ.get("REGLAGES", "").split()]:
                    avant = {k: getattr(F, k) for k in F.__dict__ if k.isupper()}; [setattr(F, q.split("=")[0], float(q.split("=")[1])) for q in v.split(",") if "=" in q]
                    c = charge(b); nature_sol.construire(c, c.eau); os.makedirs(f"{SOR}/{v}", exist_ok=True); c.sol.astype(np.uint8).tofile(f"{SOR}/{v}/{b}.sol"); [setattr(F, k, x) for k, x in avant.items()]
                os.remove(f"{SOR}/{b}.pkl.gz"); DON = sys.argv[3]; N.mesures, N.probabilites = MESURES, RESEAU
        elif quoi == "variantes":
            variantes(b)
        else:
            c = charge(b); t = time.time(); nature_sol.construire(c, c.eau); c.sol.astype(np.uint8).tofile(f"{SOR}/{b}.sol")
        print(b, f"{time.time() - t:.1f} s", flush=True)
