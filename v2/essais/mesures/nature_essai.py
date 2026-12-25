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
    if "photo" not in o:                                                         # bloc allégé : la photo à 1 m se refait avec celle à 50 cm
        from PIL import Image
        with Image.open(io.BytesIO(im["rvb"])) as p:
            o["photo"] = np.asarray(p.convert("RGB").reduce(2))
    for k in ("_nature_dbat", "_nature_dense"):
        o[k] = o[k].astype(np.float32)
    o.setdefault("occ", np.zeros((COTE, COTE), bool)); o["eau"] = {k: v.astype(np.float32) if getattr(v, "dtype", None) == np.float16 else v for k, v in o["eau"].items()}
    c.__dict__.update(o); c.acc, c.binaires, c.journal, c.COM = {}, {}, journal, com or "."
    c.gx, c.gy = np.meshgrid(np.arange(N) * PAS, np.arange(N) * PAS)
    c.D = os.path.join(dossier, "i_" + b); os.makedirs(c.D, exist_ok=True)      # les images reprennent la place qu'elles ont dans les données d'un bloc
    for n, v in im.items():
        f = os.path.join(c.D, f"v_sol_{n}.jpg")
        if not os.path.exists(f):
            open(f, "wb").write(v)
    return c
