"""Écrit d.bin (détail), n.bin (ce qui ne se voit que de près) et l.bin (léger) d'un bloc. Format décrit dans v2/CONTRAT.md."""
import gzip, json, os, struct, zlib
import numpy as np
import compact

TYPES = {"i1": "i8", "u1": "u8", "i2": "i16", "u2": "u16", "i4": "i32", "u4": "u32", "f4": "f32"}


class Boite:
    def __init__(self, serre=False):
        self.b, self.serre = bytearray(), serre

    def range(self, a, larg=0):
        """Range un tableau. Les grands passent d'abord par la transformation qui se compresse le mieux ; son numéro est alors le 4e élément de la référence
        (décodage : jeu/src/noyau/decode.js). larg : largeur d'une ligne, pour une image ou une grille."""
        a = np.ascontiguousarray(a).ravel()
        a = a.astype(a.dtype.newbyteorder("<"))
        brut, forme = a.tobytes(), None
        if self.serre and a.nbytes >= 1500 and (larg or a.dtype.itemsize > 1):
            brut, forme = _serre(a, larg)
        while len(self.b) % 4:
            self.b.append(0)
        r = [len(self.b), int(a.size), TYPES[a.dtype.str[1:]]] + ([forme] if forme else [])
        self.b += brut
        return r


def _plans(a):
    """Octets de même rang mis ensemble."""
    return a.view("u1").reshape(-1, a.dtype.itemsize).T.tobytes()


def _serre(a, larg):
    """Essaie : tel quel ; 1 = octets par rang ; 2 = écart au précédent, puis octets par rang ; [3, l] = écart à la grille (gauche + haut - coin) ; [4, l] = ou exclusif avec la ligne du dessus."""
    E = [(a.tobytes(), None)]
    t = a.dtype.itemsize
    if t > 1:
        E.append((_plans(a), 1))
    if a.dtype.kind in "iu":
        s = a.astype(np.int64)
        E.append((_plans(_zigzag(np.diff(s, prepend=0), t)), 2))
        if larg and a.size % larg == 0:
            G = np.pad(s.reshape(-1, larg), ((1, 0), (1, 0)))
            E.append((_plans(_zigzag((G[1:, 1:] - G[1:, :-1] - G[:-1, 1:] + G[:-1, :-1]).ravel(), t)), [3, larg]))
            if t == 1:
                g = a.reshape(-1, larg)
                E.append((np.concatenate([g[:1], g[1:] ^ g[:-1]]).tobytes(), [4, larg]))
    return min(E, key=lambda e: len(zlib.compress(e[0], 5)))


def _zigzag(e, t):
    """Écart signé, modulo 2^(8t), rangé en non signé : petits écarts, petits nombres."""
    b = 8 * t
    e = ((e + (1 << (b - 1))) & ((1 << b) - 1)) - (1 << (b - 1))
    return (((e << 1) ^ (e >> 63)) & ((1 << b) - 1)).astype(f"<u{t}")


def _range_tout(o, boite):
    """Remplace récursivement chaque tableau numpy par sa référence."""
    if isinstance(o, np.ndarray):
        return boite.range(o)
    if isinstance(o, Grille):
        return boite.range(o.a, o.larg)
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


class Grille:
    """Tableau à deux dimensions : larg valeurs par ligne."""

    def __init__(self, a, larg):
        self.a, self.larg = np.asarray(a).ravel(), larg


def conteneur(entete, chemin, serre=False):
    """serre : tableaux transformés pour mieux se compresser, à lire avec jeu/src/noyau/decode.js."""
    b = Boite(serre)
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


def grille(Z, dz=0.005):
    """Relief au pas de 5 mm, sur le même quadrillage dans tout le département : deux blocs voisins ont exactement les mêmes bords."""
    z0, z1 = float(np.floor(Z.min())), float(np.ceil(Z.max()))
    while (z1 - z0) / dz > 65500:
        dz *= 2
    return dict(z0=z0, dz=dz, h=Grille(np.clip(np.round((Z - z0) / dz), 0, 65535).astype("<u2"), Z.shape[1]))


# Vu seulement de près : écrit dans n.bin, que le jeu ne charge qu'à l'approche du bloc
PRES = ("details", "bordure")


def couches(acc, lots):
    """Accumulateurs {couche: {(i, j): listes}} → descriptions serrées {couche: ...} (voir compact.py) et nombre de triangles. uv et sty gardés seulement si toute la couche en a."""
    res, ntri = {}, {}
    for nom, d in acc.items():
        L = []
        for (i, j), t in sorted(d.items()):
            uv = np.concatenate(t["uv"]).reshape(-1, 2) if all(u is not None for u in t["uv"]) else None
            sty = np.concatenate(t["sty"]).ravel() if all(s is not None for s in t["sty"]) else None
            L.append((i, j, trois(np.concatenate(t["pos"]).reshape(-1, 3)), np.concatenate(t["col"]).reshape(-1, 3), uv, sty, lots.get(f"{i}_{j}", {}).get(nom)))
        if L:
            res[nom], ntri[nom] = compact.couche(nom, L)
    return res, ntri


def serre_routes(R):
    """Tracés des routes en nombres entiers (centimètres), l'écart d'un point au suivant étant rangé par la boîte. Dans chaque route, p et dv deviennent des nombres de points."""
    P = [np.round(np.asarray(r["p"], float).reshape(-1, 3) * 100).astype("<i4") for r in R]
    D = [np.asarray(r["dv"]).astype("<i4") for r in R if r.get("dv") is not None]
    res = [{**r, "p": len(p), **({"dv": len(r["dv"])} if r.get("dv") is not None else {})} for r, p in zip(R, P)]
    A = np.concatenate(P) if P else np.zeros((0, 3), "<i4")
    return res, dict(x=A[:, 0].copy(), y=A[:, 1].copy(), z=A[:, 2].copy(), dv=np.concatenate(D) if D else np.zeros(0, "<i4"))


def ecrire(ctx, dest):
    os.makedirs(dest, exist_ok=True)
    meta = dict(ctx.meta)
    bati = dict(meta.get("bati") or {})
    cou, ntri = couches(ctx.acc, bati.get("lots") or {})
    pres = dict(v=3, bloc=[ctx.ix, ctx.iy], couches=[cou.pop(c) for c in PRES if c in cou], bati={k: bati.pop(k) for k in ("objets", "tuiles") if k in bati})
    if "bati" in meta:
        meta["bati"] = bati
    if "routes" in meta:
        meta["routes"], meta["traces"] = serre_routes(meta["routes"])
    if isinstance((meta.get("sens") or {}).get("d"), np.ndarray):
        meta["sens"] = dict(meta["sens"], d=Grille(meta["sens"]["d"], meta["sens"]["n"]))
    ent = dict(v=3, bloc=[ctx.ix, ctx.iy], dep="66", ter=dict(n=ctx.N, pas=ctx.PAS, **grille(ctx.Z)),
               occ=dict(n=ctx.COTE, d=Grille(np.packbits(ctx.occ, axis=1), ctx.COTE // 8)), sol=dict(n=ctx.COTE // 2, d=Grille(ctx.sol, ctx.COTE // 2)), couches=list(cou.values()), **meta)
    for k, a in ctx.binaires.items():
        ent[k] = a
    b, z = conteneur(ent, os.path.join(dest, "d.bin"), True)
    bn, zn = conteneur(pres, os.path.join(dest, "n.bin"), True)
    leg = dict(v=2, bloc=[ctx.ix, ctx.iy], ter=dict(n=101, pas=20, **grille(getattr(ctx, "Zloin", ctx.Z)[::4, ::4], 0.02)), **ctx.leger)
    _, zl = conteneur(leg, os.path.join(dest, "l.bin"), True)
    from PIL import Image
    m = ctx.MARGE
    Image.fromarray(ctx.photo[m:m + ctx.COTE, m:m + ctx.COTE]).resize((1024, 1024), Image.LANCZOS).save(os.path.join(dest, "p.jpg"), quality=72, optimize=True, progressive=True)
    zp = os.path.getsize(os.path.join(dest, "p.jpg"))
    ctx.journal(f"bloc {ctx.ix}_{ctx.iy} : {sum(ntri.values())} triangles {ntri} ; brut {(b + bn) / 1e6:.1f} Mo, d.bin {z / 1e6:.2f} Mo, n.bin {zn / 1e6:.2f} Mo, l.bin {zl / 1e6:.2f} Mo, p.jpg {zp / 1e6:.2f} Mo")
