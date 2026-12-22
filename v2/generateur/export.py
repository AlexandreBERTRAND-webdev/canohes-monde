"""Écrit d.bin (détail) et l.bin (léger) d'un bloc. Format décrit dans v2/CONTRAT.md."""
import gzip, json, os, struct
import numpy as np

TYPES = {"i1": "i8", "u1": "u8", "i2": "i16", "u2": "u16", "i4": "i32", "u4": "u32", "f4": "f32"}


class Boite:
    def __init__(self):
        self.b = bytearray()

    def range(self, a):
        a = np.ascontiguousarray(a)
        a = a.astype(a.dtype.newbyteorder("<"))
        while len(self.b) % 4:
            self.b.append(0)
        r = [len(self.b), int(a.size), TYPES[a.dtype.str[1:]]]
        self.b += a.tobytes()
        return r


def _range_tout(o, boite):
    """Remplace récursivement chaque tableau numpy par sa référence."""
    if isinstance(o, np.ndarray):
        return boite.range(o)
    if isinstance(o, dict):
        return {k: _range_tout(v, boite) for k, v in o.items()}
    if isinstance(o, (list, tuple)):
        return [_range_tout(v, boite) for v in o]
    if isinstance(o, np.integer):
        return int(o)
    if isinstance(o, np.floating):
        return round(float(o), 3)
    if isinstance(o, np.bool_):
        return bool(o)
    return o


def conteneur(entete, chemin):
    b = Boite()
    j = json.dumps(_range_tout(entete, b), separators=(",", ":"), ensure_ascii=False).encode("utf-8")
    brut = struct.pack("<I", len(j)) + j
    brut += b"\0" * (-len(brut) % 4)
    brut += bytes(b.b)
    with open(chemin, "wb") as f:
        f.write(gzip.compress(brut, 9, mtime=0))
    return len(brut), os.path.getsize(chemin)


def maillage(pos, col=None, uv=None, sty=None):
    """pos (n, 3) sommets en repère three.js local (X = x, Y = altitude, Z = -y)."""
    o = pos.min(0); e = np.maximum(pos.max(0) - o, 1e-3)
    t = dict(pos=np.round((pos - o) / e * 65535).astype("<u2").ravel(), o=[round(float(v), 3) for v in o], e=[round(float(v), 4) for v in e])
    if col is not None:
        t["col"] = np.clip(np.round(np.asarray(col) * 255), 0, 255).astype("u1").ravel()
    if uv is not None:
        t["uv"] = np.clip(np.round(np.asarray(uv) * 64), -32767, 32767).astype("<i2").ravel()
    if sty is not None:
        t["sty"] = np.asarray(sty).astype("u1").ravel()
    return t


def trois(P):
    """(n, 3) local (x, y, z) vers three.js local (x, z, -y)."""
    return np.column_stack([P[:, 0], P[:, 2], -P[:, 1]])


def grille(Z):
    z0, z1 = float(np.floor(Z.min())), float(np.ceil(Z.max()))
    dz = max((z1 - z0) / 65535, 1e-4)
    return dict(z0=z0, dz=dz, h=np.clip(np.round((Z - z0) / dz), 0, 65535).astype("<u2").ravel())


def tuiles(acc):
    """Accumulateurs {couche: {(i, j): listes}} vers le dictionnaire de tuiles. uv et sty gardés seulement si toute la couche en a."""
    res, ntri = {}, {}
    for couche, d in acc.items():
        for (i, j), t in d.items():
            pos = trois(np.concatenate(t["pos"]).reshape(-1, 3))
            col = np.concatenate(t["col"]).reshape(-1, 3)
            uv = np.concatenate(t["uv"]).reshape(-1, 2) if all(u is not None for u in t["uv"]) else None
            sty = np.concatenate(t["sty"]).ravel() if all(s is not None for s in t["sty"]) else None
            res.setdefault(f"{i}_{j}", {})[couche] = maillage(pos, col, uv, sty)
            ntri[couche] = ntri.get(couche, 0) + len(pos) // 3
    return res, ntri


def ecrire(ctx, dest):
    os.makedirs(dest, exist_ok=True)
    tu, ntri = tuiles(ctx.acc)
    ent = dict(v=2, bloc=[ctx.ix, ctx.iy], dep="66", ter=dict(n=ctx.N, pas=ctx.PAS, **grille(ctx.Z)),
               occ=dict(n=ctx.COTE, d=np.packbits(ctx.occ, axis=1).ravel()), sol=dict(n=ctx.COTE // 2, d=ctx.sol.ravel()), tuiles=tu, **ctx.meta)
    for k, a in ctx.binaires.items():
        ent[k] = a
    b, z = conteneur(ent, os.path.join(dest, "d.bin"))
    leg = dict(v=2, bloc=[ctx.ix, ctx.iy], ter=dict(n=101, pas=20, **grille(ctx.Z[::4, ::4])), **ctx.leger)
    _, zl = conteneur(leg, os.path.join(dest, "l.bin"))
    from PIL import Image
    m = ctx.MARGE
    Image.fromarray(ctx.photo[m:m + ctx.COTE, m:m + ctx.COTE]).resize((1024, 1024), Image.LANCZOS).save(os.path.join(dest, "p.jpg"), quality=72, optimize=True, progressive=True)
    zp = os.path.getsize(os.path.join(dest, "p.jpg"))
    ctx.journal(f"bloc {ctx.ix}_{ctx.iy} : {sum(ntri.values())} triangles {ntri} ; brut {b / 1e6:.1f} Mo, d.bin {z / 1e6:.2f} Mo, l.bin {zl / 1e6:.2f} Mo, p.jpg {zp / 1e6:.2f} Mo")
