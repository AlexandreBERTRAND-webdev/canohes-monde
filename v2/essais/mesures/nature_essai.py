"""Relit un bloc rangé par nature_base.py et y passe les règles du moment (arbres, piscines). Voir nature_note.py pour la note contre l'oeil."""
import gzip, io, os, pickle, sys
import numpy as np

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "generateur"))
from contexte import COTE, MARGE, N, PAS, Ctx, journal  # noqa: E402


def charge(dossier, b, com=None):
    o = pickle.load(gzip.open(os.path.join(dossier, b + ".ctx"), "rb")); c = Ctx.__new__(Ctx)
    for k in ("mnh", "mnt_s"):
        o[k] = (o[k].astype(np.float32) - 500) / 10
    o["_sol_dur"].nd = o["_sol_dur"].nd.astype(np.float32); im = o.pop("images")
    c.__dict__.update(o); c.acc, c.binaires, c.journal, c.COM = {}, {}, journal, com or "."
    c.gx, c.gy = np.meshgrid(np.arange(N) * PAS, np.arange(N) * PAS)
    c.D = os.path.join(dossier, "i_" + b); os.makedirs(c.D, exist_ok=True)      # les images reprennent la place qu'elles ont dans les données d'un bloc
    for n, v in im.items():
        f = os.path.join(c.D, f"v_sol_{n}.jpg")
        if not os.path.exists(f):
            open(f, "wb").write(v)
    return c
